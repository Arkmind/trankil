import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PLUGINS_DIR } from "../../scripts/sync-kit.mjs";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-units");
const { parseQuery, parseAmount } = mod;
const lib = await import(join(PLUGINS_DIR, "trankil-units", "lib", "units.js"));
const NS = "trankil-units-slot";

const _unescape = (s) => s.replace(/&quot;/g, '"').replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&#39;/g, "'").replace(/&amp;/g, "&");

describe("trankil-units parsing", () => {
  test.each([
    ["5 miles in km", { amount: 5, from: "mi", to: "km", cat: "length" }],
    ["5 ft 10 in cm", { amount: 70, from: "in", to: "cm", cat: "length" }],
    ["5'10\" in cm", { amount: 70, from: "in", to: "cm", cat: "length" }],
    ["6’2 to m", { amount: 74, from: "in", to: "m", cat: "length" }],
    ["5 feet 10 inches in cm", { amount: 70, from: "in", to: "cm", cat: "length" }],
    ["5 pieds 10 en cm", { amount: 70, from: "in", to: "cm", cat: "length", lang: "fr" }],
    ["5mi to km", { amount: 5, from: "mi", to: "km", cat: "length" }],
    ["100 °F to c", { amount: 100, from: "f", to: "c", cat: "temperature" }],
    ["100°f in celsius", { amount: 100, from: "f", to: "c", cat: "temperature" }],
    ["-40 c to f", { amount: -40, from: "c", to: "f", cat: "temperature" }],
    ["0 c in k", { amount: 0, from: "c", to: "k", cat: "temperature" }],
    ["how many ounces in a pound", { amount: 1, from: "lb", to: "oz", cat: "weight" }],
    ["how many km in 5 miles?", { amount: 5, from: "mi", to: "km", cat: "length" }],
    ["combien de km dans 5 miles", { amount: 5, from: "mi", to: "km", cat: "length", lang: "fr" }],
    ["2 Go en Mo", { amount: 2, from: "gb", to: "mb", cat: "data", lang: "fr" }],
    ["1 gib in mb", { amount: 1, from: "gib", to: "mb", cat: "data" }],
    ["km to miles", { amount: 1, from: "km", to: "mi", cat: "length" }],
    ["celsius to fahrenheit", { amount: 1, from: "c", to: "f", cat: "temperature" }],
    ["1,5 kg en livres", { amount: 1.5, from: "kg", to: "lb", cat: "weight", lang: "fr" }],
    ["convert 10 m/s to km/h", { amount: 10, from: "ms", to: "kmh", cat: "speed" }],
    ["10 fl oz to ml", { amount: 10, from: "floz", to: "ml", cat: "volume" }],
    ["5 in in cm", { amount: 5, from: "in", to: "cm", cat: "length" }],
    ["1 000 metres in feet", { amount: 1000, from: "m", to: "ft", cat: "length" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    "12 € in yen",
    "5 pounds in euros",
    "5 guys in paris",
    "1 cup in grams",
    "5 km in kg",
    "5 ft 13 in cm",
    "5'10 in kg",
    "time in tokyo",
    "c to f",
    "m to ft",
    "in to cm",
    "go to mo",
    "-5 km in m",
    "5 km in km",
    "translate tranquille",
    "timer 25 min",
    "days until new year",
    "km",
    "5 km",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("amounts", () => {
    expect(parseAmount("1,5")).toBe(1.5);
    expect(parseAmount("1,000")).toBe(1000);
    expect(parseAmount("−3")).toBe(-3);
    expect(parseAmount("1.2.3")).toBe(null);
  });
});

describe("trankil-units in French", () => {
  const fr = (amount, from, to, cat) => ({ amount, from, to, cat, lang: "fr" });

  test.each([
    ["5 km en miles", fr(5, "km", "mi", "length")],
    ["5 kilomètres en miles", fr(5, "km", "mi", "length")],
    ["5 kilometres en miles", fr(5, "km", "mi", "length")],
    ["convertir 10 livres en kg", fr(10, "lb", "kg", "weight")],
    ["Convertir 10 Livres en KG", fr(10, "lb", "kg", "weight")],
    ["100 °F en celsius", fr(100, "f", "c", "temperature")],
    ["30 degrés fahrenheit en celsius", fr(30, "f", "c", "temperature")],
    ["30 degres fahrenheit en celsius", fr(30, "f", "c", "temperature")],
    ["30 degrés en fahrenheit", fr(30, "c", "f", "temperature")],
    ["moins 5 degrés en fahrenheit", fr(-5, "c", "f", "temperature")],
    ["-5 °C en °F", fr(-5, "c", "f", "temperature")],
    ["fahrenheit en celsius", fr(1, "f", "c", "temperature")],
    ["1 pouce en cm", fr(1, "in", "cm", "length")],
    ["un pied en cm", fr(1, "ft", "cm", "length")],
    ["une livre en grammes", fr(1, "lb", "g", "weight")],
    ["combien de cm dans un pied", fr(1, "ft", "cm", "length")],
    ["combien de pouces dans un mètre", fr(1, "m", "in", "length")],
    ["combien y a-t-il de grammes dans une livre ?", fr(1, "lb", "g", "weight")],
    ["combien de grammes y a-t-il dans une livre", fr(1, "lb", "g", "weight")],
    ["combien de miles font 5 km", fr(5, "km", "mi", "length")],
    ["combien font 5 km en miles", fr(5, "km", "mi", "length")],
    ["5 km ça fait combien de miles", fr(5, "km", "mi", "length")],
    ["5 miles ça fait combien de km", fr(5, "mi", "km", "length")],
    ["37 degrés en fahrenheit", fr(37, "c", "f", "temperature")],
    ["5 km c’est combien en miles", fr(5, "km", "mi", "length")],
    ["5 km = combien de miles", fr(5, "km", "mi", "length")],
    ["conversion pouce cm", fr(1, "in", "cm", "length")],
    ["conversion livre kg", fr(1, "lb", "kg", "weight")],
    ["comment convertir des km en miles", fr(1, "km", "mi", "length")],
    ["quelle est la conversion de 5 km en miles", fr(5, "km", "mi", "length")],
    ["1,5 km en mètres", fr(1.5, "km", "m", "length")],
    ["1,500 km en m", fr(1.5, "km", "m", "length")],
    ["1 000 m en km", fr(1000, "m", "km", "length")],
    ["100 km/h en miles à l'heure", fr(100, "kmh", "mph", "speed")],
    ["10 nœuds en km/h", fr(10, "kn", "kmh", "speed")],
    ["10 noeuds en km/h", fr(10, "kn", "kmh", "speed")],
    ["1 mile marin en km", fr(1, "nmi", "km", "length")],
    ["3 miles nautiques en km", fr(3, "nmi", "km", "length")],
    ["1 to en go", fr(1, "tb", "gb", "data")],
    ["500 Mo en Go", fr(500, "mb", "gb", "data")],
    ["3 c. à s. en ml", fr(3, "tbsp", "ml", "volume")],
    ["combien de ml dans une cuillère à café", fr(1, "tsp", "ml", "volume")],
    ["1 tasse en ml", fr(1, "cup", "ml", "volume")],
    ["1 gallon impérial en litres", fr(1, "galimp", "l", "volume")],
    ["1 metre cube en litres", fr(1, "m3", "l", "volume")],
    ["10 kg en livres", fr(10, "kg", "lb", "weight")],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    ["5 km in miles", 5],
    ["1,000 m in km", 1000],
    ["100°f in celsius", 100],
    ["conversion km miles", 1],
  ])("%s keeps the page language", (query, amount) => {
    const parsed = parseQuery(query);
    expect(parsed.amount).toBe(amount);
    expect(parsed.lang).toBeUndefined();
  });

  test.each([
    "50 livres en euros",
    "20 euros en dollars",
    "temps de cuisson",
    "livre en anglais",
    "pied en cap",
    "go en mo",
    "c en f",
    "en miles",
    "convertisseur",
    "5 km en kg",
    "des km en miles",
    "cac 40",
    "lancer de poids",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("answers in French on an English page: labels, decimal comma, French note", async () => {
    const en = bank;
    const frBank = await readLocale("trankil-units", "fr");
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en, fr: frBank });
    try {
      const out = await slot.execute("5 km en miles", fakeContext({ fetch: fakeFetch([]), locale: "en-US" }));
      expect(out.html).toContain('data-locale="fr-FR"');
      expect(out.html).toContain(">Longueur</button>");
      expect(out.html).toContain('<option value="km" selected>Kilomètres</option>');
      expect(out.html).toContain('<option value="mi" selected>Miles</option>');
      expect(out.html).toContain(">3,10686</output>");
      expect(out.html).toContain("1 kilomètre ≈ 0,621371 mi");
      expect(out.html).toContain(`aria-label="Conversion d'unités"`);
      expect(out.html).not.toContain("{{ t:");
      const temp = await slot.execute("30 degrés en fahrenheit", fakeContext({ locale: "en-US" }));
      expect(temp.html).toContain(">86</output>");
      expect(temp.html).toContain(">Température</button>");
      const english = await slot.execute("5 km in miles", fakeContext({ locale: "en-US" }));
      expect(english.html).toContain(">3.10686</output>");
      expect(english.html).toContain('data-locale="en-US"');
    } finally {
      slot.t = saved;
    }
  });
});

describe("trankil-units maths", () => {
  test.each([
    [5, "mi", "km", 8.04672],
    [100, "f", "c", 37.77777777777778],
    [-40, "c", "f", -40],
    [0, "c", "k", 273.15],
    [1, "lb", "oz", 16],
    [1, "gib", "mb", 1073.741824],
    [100, "kmh", "mph", 62.13711922373339],
    [1, "gal", "l", 3.785411784],
    [1, "kn", "kmh", 1.852],
  ])("%d %s in %s", (value, from, to, expected) => {
    expect(lib.convert(value, from, to)).toBeCloseTo(expected, 9);
  });

  test("shows six significant digits without dropping the exact decimals", () => {
    expect(lib.formatValue(8.04672, "en-US")).toBe("8.04672");
    expect(lib.formatValue(1609.344, "en-US")).toBe("1,609.344");
    expect(lib.formatValue(0.45359237, "fr-FR")).toBe("0,453592");
    expect(lib.formatValue(62.13711922373339, "en-US")).toBe("62.1371");
  });

  test("refuses mixed categories", () => {
    expect(lib.convert(1, "kg", "km")).toBe(null);
  });

  test("exact factors", () => {
    expect(lib.isExact(lib.factor("mi", "km"))).toBe(true);
    expect(lib.isExact(lib.factor("ft", "in"))).toBe(true);
    expect(lib.isExact(lib.factor("km", "mi"))).toBe(false);
  });
});

describe("trankil-units rendering", () => {
  test("matches the board: category chips, two fields, the exact factor, no request", async () => {
    const fetch = fakeFetch([]);
    const out = await slot.execute("5 miles in km", fakeContext({ fetch }));
    const html = resolveTemplates(out.html, bank);
    expect(fetch.calls).toHaveLength(0);
    expect(html).toContain('data-tk="units"');
    expect(html).toContain('data-cat="length"');
    expect(html).toMatch(/class="tk-chip tk-on" aria-pressed="true" data-cat="length">Length</);
    for (const c of ["Weight", "Temperature", "Speed", "Data", "Volume"]) expect(html).toContain(`>${c}</button>`);
    expect(html).toContain('<option value="mi" selected>Miles</option>');
    expect(html).toContain('<option value="km" selected>Kilometres</option>');
    expect(html).toContain('value="5"');
    expect(html).toContain(">8.04672</output>");
    expect(html).toContain("1 mile = 1.609344 km exactly");
    expect(html).not.toContain("{{ t:");
  });

  test("approximate factors and temperature formulas", async () => {
    const approx = await slot.execute("3 km in miles", fakeContext());
    expect(approx.html).toContain("1 kilometre ≈ 0.621371 mi");
    const temp = await slot.execute("100 f to c", fakeContext());
    expect(temp.html).toContain(">37.7778</output>");
    expect(temp.html).toContain("°C = (°F − 32) × 5/9");
    const kelvin = await slot.execute("20 c in k", fakeContext());
    expect(kelvin.html).toContain("K = °C + 273.15");
  });

  test("ships every category to the client with translated labels", async () => {
    const out = await slot.execute("5 miles in km", fakeContext());
    const raw = out.html.match(/data-units="([^"]*)"/)[1];
    const units = JSON.parse(_unescape(raw));
    expect(Object.keys(units)).toEqual(Object.keys(lib.CATEGORIES));
    expect(units.weight.def).toEqual(["kg", "lb"]);
    expect(units.length.units.find((u) => u[0] === "mi")).toEqual(["mi", "Miles", "mile", "mi", 1609.344, 0]);
    expect(units.temperature.formulas["c>f"]).toBe("°F = °C × 9/5 + 32");
    expect(out.html).toContain('data-tpl-exact="1 {one} = {factor} {sym} exactly"');
  });

  test("locale formatting", async () => {
    const out = await slot.execute("1,5 kg en livres", fakeContext({ locale: "fr-FR" }));
    expect(out.html).toContain('value="1,5"');
    expect(out.html).toContain(">3,30693</output>");
  });

  test("renders nothing for non-conversions", async () => {
    expect((await slot.execute("hello", fakeContext())).html).toBe("");
  });

  test("every unit has a label, a singular and a symbol in en and fr", async () => {
    const fr = await readLocale("trankil-units", "fr");
    for (const id of Object.keys(lib.UNITS)) {
      for (const loc of [bank, fr]) {
        const u = loc[NS].units[id];
        expect(typeof u?.label).toBe("string");
        expect(typeof u?.one).toBe("string");
        expect(typeof u?.sym).toBe("string");
      }
    }
    for (const cat of Object.keys(lib.CATEGORIES)) {
      expect(typeof bank[NS].categories[cat]).toBe("string");
      expect(typeof fr[NS].categories[cat]).toBe("string");
    }
  });

  test("the client script has no module syntax and no outside requests", async () => {
    const script = await readFile(join(PLUGINS_DIR, "trankil-units", "script.js"), "utf-8");
    expect(script).not.toMatch(/^\s*(import|export)\s/m);
    expect(script).not.toMatch(/fetch\(|https?:\/\//);
  });
});

describe("trankil-units: the convert_units tool for AI mode", () => {
  test("offers convert_units in the convert group, always available, and converts with the widget's units", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["convert_units"]);
    const tool = tools.convert_units;
    expect(tool.group).toBe("convert");
    expect(tool.available).toBeUndefined();
    expect(tool.call({ value: 5, from: "mi", to: "km" })).toBe('units(5, "mi", "km")');
    expect(await tool.run({ value: 5, from: "miles", to: "km" }, aiContext())).toEqual({
      text: "5 mi = 8.04672 km (1 mi = 1.609344 km exactly).",
      summary: "5 mi = 8.04672 km",
    });
    expect((await tool.run({ value: 100, from: "°C", to: "fahrenheit" }, aiContext())).text).toBe("100 °C = 212 °F (°F = °C × 9/5 + 32).");
    expect((await tool.run({ value: 1, from: "teaspoon", to: "ml" }, aiContext())).text).toBe("1 tsp = 4.92892159375 ml (1 tsp ≈ 4.92892159375 ml).");
    expect((await tool.run({ value: 3, from: "galimp", to: "l" }, aiContext())).text).toContain("= 13.63827 l");
  });

  test("answers in the conversation's language, with French symbols and a decimal comma", async () => {
    const english = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-units", "fr") });
    try {
      const { tools } = await aiToolsOf(slot);
      const out = await tools.convert_units.run({ value: 1.5, from: "GB", to: "MB" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(out.text).toBe("1.5 GB = 1500 MB (1 GB = 1000 MB exactly).");
      expect(out.summary).toBe("1,5 Go = 1\u202f500 Mo");
      const bad = await tools.convert_units.run({ value: 2, from: "kg", to: "km" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(bad.summary).toBe("Cette conversion n’a pas pu être faite");
    } finally {
      slot.t = english;
    }
  });

  test("says plainly what it cannot convert", async () => {
    const { tools } = await aiToolsOf(slot);
    const run = (args) => tools.convert_units.run(args, aiContext());
    expect((await run({ value: 2, from: "kg", to: "km" })).text).toBe("kg (weight) cannot be converted to km (length).");
    const unknown = await run({ value: 2, from: "furlong", to: "km" });
    expect(unknown.text).toContain('"furlong" is not a unit the converter knows');
    expect(unknown.text).toContain("length: mm, cm");
    expect(unknown.summary).toBe("This conversion could not be done");
    expect((await run({ value: "lots", from: "kg", to: "lb" })).text).toContain("is not a value");
    expect((await run({ value: 1e16, from: "kg", to: "lb" })).text).toContain("is not a value");
  });
});

describe("trankil-units styles", () => {
  test("on a phone the two fields stack so a long result keeps to one line", async () => {
    const css = await readFile(join(PLUGINS_DIR, "trankil-units", "style.css"), "utf-8");
    expect(css).toMatch(/@media \(max-width: 480px\) \{\s*\.tk-w\[data-tk="units"\] \.tk-unit-grid \{\s*grid-template-columns: minmax\(0, 1fr\);/);
  });
});
