const CARD = '.tk-w[data-tk="metronome"]';
const BPM = `${CARD} .tk-met-bpm`;
const MARK = `${CARD} .tk-met-mark`;
const GO = `${CARD} [data-met-toggle]`;
const SIG = `${CARD} [data-met-sig]`;
const TAP = `${CARD} [data-met-tap]`;
const SLIDER = `${CARD} .tk-met-slider`;

const lit = (page) => page.eval(`[...document.querySelectorAll('${CARD} .tk-met-dot')].findIndex((d) => d.classList.contains("tk-on"))`);

export default [
  {
    name: "start, the beat moves round the dots, stop",
    q: "metronome",
    kind: "metronome",
    has: ["92", "BPM · Andante", "Start", "4 / 4", "Tap tempo"],
    act: async (page, { expect }) => {
      expect((await page.count(`${CARD} .tk-met-dot`)) === 4, "4 dots for 4/4");
      await page.click(GO);
      await page.sleep(200);
      expect((await page.text(GO)) === "Stop" && (await page.attr(GO, "aria-pressed")) === "true", `start button now says ${await page.text(GO)}`);
      const seen = new Set();
      for (let i = 0; i < 16; i++) {
        seen.add(await lit(page));
        await page.sleep(160);
      }
      expect(seen.size >= 3, `the lit dot visited ${[...seen].join(",")} in 2.5 s at 92 BPM`);
      await page.click(GO);
      await page.sleep(150);
      expect((await page.text(GO)) === "Start" && (await lit(page)) === 0, "stop should reset to the first dot");
      const still = await lit(page);
      await page.sleep(900);
      expect((await lit(page)) === still, "dots kept moving after stop");
    },
  },
  {
    name: "the slider and the keyboard change the tempo and its marking",
    q: "métronome 120 bpm",
    kind: "metronome",
    has: ["120", "BPM · Allegro", "Démarrer", "Taper le tempo"],
    act: async (page, { expect }) => {
      await page.focus(SLIDER);
      for (let i = 0; i < 5; i++) await page.key("ArrowLeft");
      expect((await page.text(BPM)) === "115" && (await page.text(MARK)) === "BPM · Moderato", `after 5 × ← : ${await page.text(BPM)} ${await page.text(MARK)}`);
      await page.eval(`(() => { const s = document.querySelector('${SLIDER}'); s.value = "200"; s.dispatchEvent(new Event("input", { bubbles: true })); })()`);
      expect((await page.text(BPM)) === "200" && (await page.text(MARK)) === "BPM · Prestissimo", `at 200: ${await page.text(MARK)}`);
      const fill = await page.eval(`document.querySelector('${SLIDER}').style.getPropertyValue("--tk-met-fill")`);
      expect(fill === "90.0%", `slider fill ${fill}`);
    },
  },
  {
    name: "the signature chip cycles and redraws the dots",
    q: "metronome 3/4",
    kind: "metronome",
    has: "3 / 4",
    act: async (page, { expect }) => {
      expect((await page.count(`${CARD} .tk-met-dot`)) === 3, "3 dots for 3/4");
      await page.click(SIG);
      expect((await page.text(SIG)) === "4 / 4" && (await page.count(`${CARD} .tk-met-dot`)) === 4, `after one click: ${await page.text(SIG)}`);
      await page.click(SIG);
      await page.click(SIG);
      expect((await page.text(SIG)) === "6 / 8" && (await page.count(`${CARD} .tk-met-dot`)) === 6, `after three clicks: ${await page.text(SIG)}`);
    },
  },
  {
    name: "tap tempo",
    q: "tap tempo",
    kind: "metronome",
    act: async (page, { expect }) => {
      for (let i = 0; i < 5; i++) {
        await page.click(TAP);
        await page.sleep(500 - 230);
      }
      const bpm = Number(await page.text(BPM));
      expect(bpm >= 105 && bpm <= 135, `five taps 0.5 s apart gave ${bpm} BPM`);
    },
  },
  { q: "métronome valse", kind: "metronome", has: ["3 / 4", "Démarrer"] },
  { q: "metronome 6/8 90", kind: "metronome", has: ["90", "6 / 8"] },
  { q: "metronome allegro", kind: "metronome", has: ["132", "Allegro"] },
  { q: "métronome à 60", kind: "metronome", has: ["60", "Larghetto"] },
  { q: "metronome for piano", kind: "metronome", has: "92" },
  { q: "metronome 300", none: "metronome" },
  { q: "120 bpm", none: "metronome" },
  { q: "metronomy band", none: "metronome" },
  { q: "métronome mécanique prix", none: "metronome" },
];
