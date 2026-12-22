import { describe, expect, test } from "bun:test";
import { fakeContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-color");
const { parseQuery } = mod;
const C = await import("../../plugins/trankil-color/lib/color.js");

const _render = async (query) => resolveTemplates((await slot.execute(query, fakeContext())).html, bank);

describe("trankil-color parsing", () => {
  test.each([
    ["#5b8a72", { r: 91, g: 138, b: 114, a: 1 }],
    ["#5B8A72", { r: 91, g: 138, b: 114, a: 1 }],
    ["#fff", { r: 255, g: 255, b: 255, a: 1 }],
    ["#123", { r: 17, g: 34, b: 51, a: 1 }],
    ["#5b8a7280", { r: 91, g: 138, b: 114, a: 0.502 }],
    ["color 5b8a72", { r: 91, g: 138, b: 114, a: 1 }],
    ["couleur #3d6b55", { r: 61, g: 107, b: 85, a: 1, lang: "fr" }],
    ["hex 00ff00", { r: 0, g: 255, b: 0, a: 1 }],
    ["colour teal", { r: 0, g: 128, b: 128, a: 1 }],
    ["rgb(91, 138, 114)", { r: 91, g: 138, b: 114, a: 1 }],
    ["rgb(91 138 114 / 50%)", { r: 91, g: 138, b: 114, a: 0.5 }],
    ["rgba(0,0,0,.25)", { r: 0, g: 0, b: 0, a: 0.25 }],
    ["rgb(100%, 0%, 50%)", { r: 255, g: 0, b: 128, a: 1 }],
    ["hsl(149, 21%, 45%)", { r: 91, g: 139, b: 114, a: 1 }],
    ["hsl(0deg 100% 50%)", { r: 255, g: 0, b: 0, a: 1 }],
    ["rgb 91 138 114", { r: 91, g: 138, b: 114, a: 1 }],
    ["hsl 149 21 45", { r: 91, g: 139, b: 114, a: 1 }],
    ["hsl 0, 100%, 50%", { r: 255, g: 0, b: 0, a: 1 }],
    ["0xff5733", { r: 255, g: 87, b: 51, a: 1 }],
    ["hex to rgb #5b8a72", { r: 91, g: 138, b: 114, a: 1 }],
    ["rgb to hex rgb(91, 138, 114)", { r: 91, g: 138, b: 114, a: 1 }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    "#cafe",
    "#face",
    "#decade",
    "#hashtag",
    "#2024",
    "#19841984",
    "#12",
    "teal",
    "color picker",
    "colour blindness",
    "colour fade",
    "5b8a72",
    "rgb 300 0 0",
    "rgb led strip",
    "hsl color model",
    "hsl 400 50 50",
    "hex to rgb",
    "0x1234",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-color in French", () => {
  const RED = { r: 255, g: 0, b: 0, a: 1 };
  const BLUE = { r: 0, g: 0, b: 255, a: 1 };
  const ORANGE_RED = { r: 255, g: 87, b: 51, a: 1 };

  test.each([
    ["#ff5733 couleur", ORANGE_RED],
    ["couleur #ff5733", ORANGE_RED],
    ["code couleur #ff5733", ORANGE_RED],
    ["#ff5733 en rgb", ORANGE_RED],
    ["ff5733 en rgb", ORANGE_RED],
    ["convertir #ff5733 en rgb", ORANGE_RED],
    ["convertir rgb(255, 0, 0)", RED],
    ["rgb(255,0,0) en hex", RED],
    ["rgb 255 0 0 en hexa", RED],
    ["hsl(0, 100%, 50%) en rgb", RED],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual({ ...expected, lang: "fr" });
  });

  test.each([
    ["code couleur bleu", BLUE, "Bleu"],
    ["Code Couleur Bleu", BLUE, "Bleu"],
    ["couleur bleue", BLUE, "Bleu"],
    ["code hexa bleu", BLUE, "Bleu"],
    ["bleu en hexa", BLUE, "Bleu"],
    ["quel est le code couleur du bleu", BLUE, "Bleu"],
    ["c’est quoi le code couleur du rouge", RED, "Rouge"],
    ["rouge en rgb", RED, "Rouge"],
    ["code couleur bleu marine", { r: 0, g: 0, b: 128, a: 1 }, "Bleu marine"],
    ["bleu marine code couleur", { r: 0, g: 0, b: 128, a: 1 }, "Bleu marine"],
    ["code couleur vert foncé", { r: 0, g: 100, b: 0, a: 1 }, "Vert foncé"],
    ["code couleur vert fonce", { r: 0, g: 100, b: 0, a: 1 }, "Vert foncé"],
    ["couleur gris clair", { r: 211, g: 211, b: 211, a: 1 }, "Gris clair"],
    ["code couleur du violet", { r: 148, g: 0, b: 211, a: 1 }, "Violet"],
    ["orange couleur", { r: 255, g: 165, b: 0, a: 1 }, "Orange"],
    ["code couleur bleu canard", { r: 4, g: 139, b: 154, a: 1 }, "Bleu canard"],
    ["couleur bleu pétrole", { r: 29, g: 72, b: 81, a: 1 }, "Bleu pétrole"],
    ["couleur vert d'eau", { r: 176, g: 242, b: 182, a: 1 }, "Vert d'eau"],
    ["couleur vert d’eau", { r: 176, g: 242, b: 182, a: 1 }, "Vert d'eau"],
    ["couleur taupe", { r: 70, g: 63, b: 50, a: 1 }, "Taupe"],
    ["code hexa vert émeraude", { r: 1, g: 215, b: 88, a: 1 }, "Vert émeraude"],
    ["hex en rgb #ff0000", RED, undefined],
  ])("%s", (query, expected, name) => {
    const parsed = parseQuery(query);
    expect(parsed).toMatchObject({ ...expected, lang: "fr" });
    if (parsed.name) expect(parsed.name).toBe(name);
  });

  test.each(["#ff5733", "hex 00ff00", "colour teal", "color violet", "teal in hex"])("%s keeps the page language", (query) => {
    expect(parseQuery(query).lang).toBeUndefined();
  });

  test.each([
    "couleur des yeux",
    "couleur de la mer",
    "couleur cheveux",
    "couleur bleu schtroumpf",
    "couleur noir et blanc",
    "couleur",
    "code couleur",
    "rouge à lèvres",
    "couleur primaire",
    "couleur pantone",
    "sélecteur de couleur",
    "couleur cafe",
    "cafe en rgb",
    "colorado",
    "hexagon",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("answers in French on an English page, with the French name and decimal commas", async () => {
    const fr = await readLocale("trankil-color", "fr");
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const out = await slot.execute("code couleur bleu", fakeContext({ locale: "en-US" }));
      expect(out.html).toContain('aria-label="Couleur #0000FF"');
      expect(out.html).toContain(">Nom</dt><dd>Bleu</dd>");
      expect(out.html).toContain("Texte blanc dessus : 8,5 : 1, parfait pour tout texte");
      expect(out.html).toContain("Texte noir dessus : 2,4 : 1, trop pâle pour du texte");
      expect(out.html).toContain(">Copier le code</button>");
      expect(out.html).toContain('data-done="Copié"');
      expect(out.html).toContain("Noms :");
      expect(out.html).not.toContain("{{ t:");
      const hex = await slot.execute("#5b8a72 couleur", fakeContext({ locale: "en-US" }));
      expect(hex.html).toContain("<dd>Clouded Pine, à peu de chose près</dd>");
      const neutral = await slot.execute("#5b8a72", fakeContext({ locale: "en-US" }));
      expect(neutral.html).toContain("White text on it: 3.9 : 1");
    } finally {
      slot.t = saved;
    }
  });
});

describe("trankil-color maths", () => {
  test("formats", () => {
    const c = C.fromHex("5b8a72");
    expect(C.toHex(c)).toBe("#5B8A72");
    expect(C.toHsl(c)).toEqual({ h: 149, s: 21, l: 45 });
    expect(C.toHex({ r: 0, g: 0, b: 0, a: 0.5 })).toBe("#00000080");
    expect(C.hueOf({ r: 10, g: 10, b: 10 })).toBe(null);
  });

  test("WCAG contrast", () => {
    expect(C.contrast({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 })).toBeCloseTo(21, 5);
    expect(C.contrast(C.fromHex("5b8a72"), { r: 255, g: 255, b: 255 })).toBeCloseTo(3.946, 2);
    expect(C.contrast(C.fromHex("777777"), { r: 255, g: 255, b: 255 })).toBeCloseTo(4.48, 2);
  });

  test("shades darken and lighten around the colour, which stays in the middle", () => {
    const list = C.shades(C.fromHex("5b8a72")).map(C.toHex);
    expect(list).toHaveLength(7);
    expect(list[3]).toBe("#5B8A72");
    expect(list[0]).toBe("#1E2E26");
    expect(list[6]).toBe("#D3DFD9");
    const lum = C.shades(C.fromHex("5b8a72")).map(C.luminance);
    expect([...lum].sort((a, b) => a - b)).toEqual(lum);
  });

  test("nearest names", () => {
    expect(C.nearestName(C.fromHex("ff0000"))).toEqual({ name: "Red", hex: "#FF0000", distance: 0 });
    const near = C.nearestName(C.fromHex("5b8a72"));
    expect(near.name).toBe("Clouded Pine");
    expect(near.distance).toBeGreaterThan(2.3);
  });
});

describe("trankil-color rendering", () => {
  test("shows the board's card for #5b8a72", async () => {
    const html = await _render("#5b8a72");
    expect(html).toContain('data-tk="color"');
    expect(html).toContain('style="background: #5B8A72"><span class="tk-mono tk-col-hex">#5B8A72</span>');
    expect(html).toContain('style="left: 41.5%; background: #5B8A72"');
    expect(html).toContain('<dd class="tk-mono">91, 138, 114</dd>');
    expect(html).toContain('<dd class="tk-mono">149°, 21%, 45%</dd>');
    expect(html).toContain("<dd>Clouded Pine, close enough</dd>");
    expect(html.match(/class="tk-col-shade"/g)).toHaveLength(7);
    expect(html).toContain('href="?q=%235B8A72" style="background: #5B8A72" title="#5B8A72" aria-label="#5B8A72" aria-current="true"');
    expect(html).toContain("White text on it: 3.9 : 1, large text only");
    expect(html).toContain("Black text on it: 5.3 : 1, fine for body text");
    expect(html).toContain('href="https://github.com/meodai/color-name-list"');
    expect(html).toContain('data-copy="#5B8A72"');
  });

  test("exact names drop the 'close enough'", async () => {
    expect(await _render("#ff0000")).toContain("<dd>Red</dd>");
  });

  test("a CSS colour far from any listed name keeps its CSS name", async () => {
    expect(await _render("tomato color")).toContain("<dd>tomato</dd>");
    expect(await _render("#ff6347")).toContain("<dd>tomato</dd>");
    expect(await _render("#5b8a72")).toContain("<dd>Clouded Pine, close enough</dd>");
  });

  test("greys have no hue marker and transparent colours show their alpha", async () => {
    expect(await _render("#808080")).not.toContain("tk-col-knob");
    const html = await _render("rgba(91, 138, 114, 0.5)");
    expect(html).toContain("91, 138, 114 · 50%");
    expect(html).toContain("repeating-conic-gradient");
    expect(html).toContain("#5B8A7280");
  });

  test("speaks French on a French page", async () => {
    const fr = (await import("../../plugins/trankil-color/locales/fr.json")).default;
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const out = await slot.execute("#5b8a72", fakeContext({ locale: "fr-FR" }));
      const html = resolveTemplates(out.html, fr);
      expect(html).toContain(">Nom<");
      expect(html).toContain("Texte blanc dessus : 3,9 : 1");
    } finally {
      slot.t = saved;
    }
  });
});
