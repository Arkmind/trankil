const CARD = '.tk-w[data-tk="timer"]';
const TIME = `${CARD} .tk-timer-time`;
const SUB = `${CARD} .tk-timer-sub`;
const TOGGLE = `${CARD} [data-act="toggle"]`;
const RESET = `${CARD} [data-act="reset"]`;

const seconds = (text) => {
  const parts = String(text).replace(/\.\d$/, "").split(":").map(Number);
  return parts.reduce((total, n) => total * 60 + n, 0);
};

const state = (page) => page.attr(CARD, "data-state");

export default [
  {
    name: "a timer from the query starts on its own and counts down",
    q: "timer 25 min",
    kind: "timer",
    has: ["Timer", "Stopwatch", "Pomodoro", "Rings softly at", "Pause", "Reset"],
    act: async (page, { expect }) => {
      expect((await state(page)) === "running", `state ${await state(page)}`);
      const a = seconds(await page.text(TIME));
      await page.sleep(2200);
      const b = seconds(await page.text(TIME));
      expect(a <= 1500 && a >= 1495 && a - b >= 2 && a - b <= 3, `25:00 went ${a} → ${b} in 2.2 s`);
      const ring = await page.text(SUB);
      const end = new Date(Date.now() + b * 1000);
      const hhmm = new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit" }).format(end);
      expect(ring.includes(hhmm), `"${ring}" should ring at ${hhmm}`);
      const dash = (await page.attr(`${CARD} .tk-timer-arc`, "stroke-dasharray")).split(" ").map(Number);
      expect(dash[0] < dash[1] && dash[0] > dash[1] * 0.99, `ring arc ${dash}`);
    },
  },
  {
    name: "pause, resume and reset",
    q: "minuteur 2 minutes",
    kind: "timer",
    has: ["Minuteur", "Chronomètre", "Sonne doucement à", "Pause", "Remettre à zéro"],
    act: async (page, { expect }) => {
      await page.sleep(1200);
      await page.click(TOGGLE);
      expect((await state(page)) === "paused", "toggle did not pause");
      const frozen = await page.text(TIME);
      expect((await page.text(TOGGLE)) === "Reprendre" && (await page.text(SUB)) === "En pause", `paused labels: ${await page.text(TOGGLE)} / ${await page.text(SUB)}`);
      await page.sleep(1500);
      expect((await page.text(TIME)) === frozen, `paused time moved from ${frozen} to ${await page.text(TIME)}`);
      await page.click(TOGGLE);
      await page.sleep(1300);
      expect((await state(page)) === "running" && seconds(await page.text(TIME)) < seconds(frozen), "resume did not count down");
      await page.click(RESET);
      expect((await state(page)) === "idle" && (await page.text(TIME)) === "02:00", `reset shows ${await page.text(TIME)}`);
      expect((await page.text(TOGGLE)) === "Démarrer" && (await page.text(SUB)) === "Prêt quand vous l'êtes", "reset labels");
    },
  },
  {
    name: "a short timer rings and flags the tab",
    q: "timer 3 seconds",
    kind: "timer",
    timeout: 20000,
    act: async (page, { expect }) => {
      const done = await page.waitFor(`document.querySelector('${CARD}').dataset.state === "done"`, { timeout: 6000 });
      expect(done, `timer did not finish (state ${await state(page)}, ${await page.text(TIME)})`);
      expect((await page.text(TIME)) === "00:00", `finished timer shows ${await page.text(TIME)}`);
      expect((await page.text(SUB)) === "Time's up" && (await page.text(TOGGLE)) === "Restart", `done labels: ${await page.text(SUB)} / ${await page.text(TOGGLE)}`);
      expect(/^Time's up · /.test(await page.eval("document.title")), `tab title ${await page.eval("document.title")}`);
      await page.click(TOGGLE);
      expect((await state(page)) === "running" && seconds(await page.text(TIME)) >= 2, "restart did not run again");
      await page.click(RESET);
      expect(!/^Time's up/.test(await page.eval("document.title")), "reset did not restore the tab title");
    },
  },
  {
    name: "the stopwatch counts up, pauses and resets",
    q: "chronomètre",
    kind: "timer",
    has: ["00:00", "Démarrer"],
    act: async (page, { expect }) => {
      expect((await state(page)) === "idle", "the stopwatch should wait for Start");
      await page.click(TOGGLE);
      await page.sleep(1600);
      const run = await page.text(TIME);
      expect(seconds(run) >= 1 && /\.\d$/.test(run), `stopwatch shows ${run}`);
      expect(/^Lancé à \d{2}:\d{2}$/.test(await page.text(SUB)), `sub ${await page.text(SUB)}`);
      await page.click(TOGGLE);
      const frozen = await page.text(TIME);
      await page.sleep(800);
      expect((await page.text(TIME)) === frozen, "paused stopwatch kept counting");
      await page.click(RESET);
      expect(/^00:00/.test(await page.text(TIME)), `reset shows ${await page.text(TIME)}`);
    },
  },
  {
    name: "mode chips switch between timer, stopwatch and pomodoro",
    q: "timer",
    kind: "timer",
    has: ["05:00", "Ready when you are"],
    act: async (page, { expect }) => {
      await page.click(`${CARD} .tk-chip[data-mode="pomodoro"]`);
      expect((await page.text(TIME)) === "25:00" && (await page.text(SUB)) === "Focus · round 1 of 4", `pomodoro: ${await page.text(TIME)} / ${await page.text(SUB)}`);
      await page.click(TOGGLE);
      await page.sleep(1200);
      expect(/^Focus · round 1 of 4 · Rings softly at/.test(await page.text(SUB)), `running pomodoro sub: ${await page.text(SUB)}`);
      await page.click(`${CARD} .tk-chip[data-mode="stopwatch"]`);
      expect((await state(page)) === "idle" && /^00:00/.test(await page.text(TIME)), "switching mode should reset");
      await page.click(`${CARD} .tk-chip[data-mode="timer"]`);
      expect((await page.text(TIME)) === "05:00", `back to the timer: ${await page.text(TIME)}`);
      const pressed = await page.eval(`[...document.querySelectorAll('${CARD} .tk-chip[aria-pressed="true"]')].map((c) => c.dataset.mode).join(",")`);
      expect(pressed === "timer", `pressed chips ${pressed}`);
    },
  },
  { q: "minuteur 1h30", kind: "timer", has: /1:29:5\d|1:30:00/ },
  { q: "minuteur un quart d'heure", kind: "timer", has: /1[45]:\d\d/ },
  { q: "mets-moi un minuteur de 3 minutes", kind: "timer", has: /0[23]:\d\d/ },
  { q: "réveille-moi dans 20 minutes", kind: "timer", has: /(19|20):\d\d/ },
  { q: "timer 2 and a half minutes", kind: "timer", has: /02:[2-3]\d/ },
  { q: "pomodoro", kind: "timer", has: ["25:00", "Focus · round 1 of 4"] },
  { q: "minuteur 24h", kind: "timer", has: /2[34]:\d\d:\d\d/ },
  { q: "minuteur 25h", none: "timer" },
  { q: "egg timer", none: "timer" },
  { q: "chronopost", none: "timer" },
  { q: "10 minutes", none: "timer" },
  { q: "countdown to christmas", none: "timer" },
];
