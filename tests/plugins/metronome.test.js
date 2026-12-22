import { describe, expect, test } from "bun:test";
import { fakeContext, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-metronome");
const { parseQuery, markingFor } = mod;

const _render = async (query) => resolveTemplates((await slot.execute(query, fakeContext())).html, bank);

describe("trankil-metronome parsing", () => {
  test.each([
    ["metronome", { bpm: 92, signature: "4/4" }],
    ["Métronome", { bpm: 92, signature: "4/4", lang: "fr" }],
    ["metronome 120", { bpm: 120, signature: "4/4" }],
    ["metronome 120 bpm", { bpm: 120, signature: "4/4" }],
    ["metronome 60bpm", { bpm: 60, signature: "4/4" }],
    ["120 bpm metronome", { bpm: 120, signature: "4/4" }],
    ["metronome 3/4", { bpm: 92, signature: "3/4" }],
    ["metronome 140 6 / 8", { bpm: 140, signature: "6/8" }],
    ["online metronome", { bpm: 92, signature: "4/4" }],
    ["métronome en ligne", { bpm: 92, signature: "4/4", lang: "fr" }],
    ["tap tempo", { bpm: 92, signature: "4/4" }],
    ["metronome allegro", { bpm: 132, signature: "4/4" }],
    ["metronome for piano", { bpm: 92, signature: "4/4" }],
    ["the metronome with 3/4", { bpm: 92, signature: "3/4" }],
    ["métronome 120 noires", { bpm: 120, signature: "4/4", lang: "fr" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual({ lang: "", ...expected });
  });

  test.each([
    "metronome app download",
    "metronome 500",
    "metronome 10",
    "metronome 3/5",
    "metronomy band",
    "120 bpm",
    "bpm",
    "tempo",
    "metronome 120 130",
    "the metronome song",
    "métronome 120 130",
    "métronome hôpital",
    "métronome mécanique prix",
    "taper",
    "tempo 120",
    "battements par minute",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("tempo markings", () => {
    expect(markingFor(92)).toBe("Andante");
    expect(markingFor(30)).toBe("Grave");
    expect(markingFor(120)).toBe("Allegro");
    expect(markingFor(220)).toBe("Prestissimo");
  });
});

describe("trankil-metronome in French", () => {
  test.each([
    ["métronome 120 bpm", { bpm: 120, signature: "4/4" }],
    ["MÉTRONOME", { bpm: 92, signature: "4/4" }],
    ["metronome gratuit", { bpm: 92, signature: "4/4" }],
    ["métronome en ligne gratuit", { bpm: 92, signature: "4/4" }],
    ["métronome à 100", { bpm: 100, signature: "4/4" }],
    ["metronome a 100 bpm", { bpm: 100, signature: "4/4" }],
    ["métronome 90 battements par minute", { bpm: 90, signature: "4/4" }],
    ["métronome pour guitare", { bpm: 92, signature: "4/4" }],
    ["métronome guitare 80", { bpm: 80, signature: "4/4" }],
    ["métronome valse", { bpm: 92, signature: "3/4" }],
    ["métronome 3 temps", { bpm: 92, signature: "3/4" }],
    ["métronome 6/8 à 140", { bpm: 140, signature: "6/8" }],
    ["métronome allegro", { bpm: 132, signature: "4/4" }],
    ["taper le tempo", { bpm: 92, signature: "4/4" }],
    ["trouver le tempo", { bpm: 92, signature: "4/4" }],
    ["compteur bpm", { bpm: 92, signature: "4/4" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual({ lang: "fr", ...expected });
  });

  test("a French search on an English page answers in French", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-metronome", "fr") });
    try {
      const out = await slot.execute("métronome 120", fakeContext({ locale: "en-US" }));
      expect(out.html).not.toContain("{{");
      expect(out.html).toContain('aria-label="Métronome"');
      expect(out.html).toContain(">Démarrer<");
      expect(out.html).toContain('data-stop="Arrêter"');
      expect(out.html).toContain(">Taper le tempo<");
      expect(out.html).toContain('aria-label="Tempo en battements par minute"');
      expect(out.html).toContain('aria-label="Temps par mesure, cliquez pour changer"');
      const english = await slot.execute("metronome 120", fakeContext({ locale: "en-US" }));
      expect(english.html).toContain(">Start<");
    } finally {
      slot.t = makeTranslate(bank);
    }
  });
});

describe("trankil-metronome rendering", () => {
  test("renders the board's card", async () => {
    const html = await _render("metronome");
    expect(html).toContain('data-tk="metronome"');
    expect(html).toContain('<p class="tk-big tk-met-bpm">92</p>');
    expect(html).toContain("BPM · Andante");
    expect(html.match(/class="tk-met-dot/g)).toHaveLength(4);
    expect(html).toContain('class="tk-met-dot tk-on"');
    expect(html).toContain('type="range" class="tk-met-slider" min="20" max="220" step="1" value="92"');
    expect(html).toContain("--tk-met-fill: 36.0%");
    expect(html).toContain(">Start<");
    expect(html).toContain(">4 / 4<");
    expect(html).toContain(">Tap tempo<");
    expect(html).toContain('data-stop="Stop"');
    expect(html).toContain('data-mark-tpl="BPM · {marking}"');
    expect(html).toContain('data-marks="40:Grave,60:Largo,66:Larghetto,76:Adagio,108:Andante,120:Moderato,156:Allegro,176:Vivace,200:Presto,:Prestissimo"');
    expect(html).toContain('data-signatures="2/4 3/4 4/4 5/4 6/8 7/8"');
  });

  test("uses the tempo and signature from the query", async () => {
    const html = await _render("metronome 140 6/8");
    expect(html).toContain('<p class="tk-big tk-met-bpm">140</p>');
    expect(html).toContain("BPM · Allegro");
    expect(html.match(/class="tk-met-dot/g)).toHaveLength(6);
    expect(html).toContain('data-bpm="140" data-signature="6/8"');
  });
});
