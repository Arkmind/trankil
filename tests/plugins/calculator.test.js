import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PLUGINS_DIR } from "../../scripts/sync-kit.mjs";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, routes, bank, mod } = await loadPlugin("trankil-calculator");
const lib = await import(join(PLUGINS_DIR, "trankil-calculator", "lib", "expr.js"));
const { parseQuery } = mod;

const _lookup = (key) => key.split(".").reduce((n, p) => (n == null ? undefined : n[p]), bank);

describe("trankil-calculator expression parser", () => {
  test.each([
    ["sqrt(2)*pi", Math.SQRT2 * Math.PI],
    ["√(2)×π", Math.SQRT2 * Math.PI],
    ["2+2*3", 8],
    ["(2+2)*3", 12],
    ["-2^2", -4],
    ["2^3^2", 512],
    ["2**8", 256],
    ["2^-1", 0.5],
    ["10 ÷ 4", 2.5],
    ["7 − 10", -3],
    ["20% of 150", 30],
    ["100 + 10%", 110],
    ["100 - 10%", 90],
    ["5!", 120],
    ["sin(pi)", 0],
    ["cos(pi/2)", 0],
    ["log(100)", 2],
    ["log(8, 2)", 3],
    ["ln(e)", 1],
    ["2pi", 2 * Math.PI],
    ["2(3+4)", 14],
    ["(1+2)(3+4)", 21],
    ["1,5*2", 3],
    ["1,000*2", 2000],
    ["max(1, 7, 3)", 7],
    ["√(2", Math.SQRT2],
    ["2x3", 6],
    ["10 mod 3", 1],
    ["3²", 9],
    ["15 % 4", 3],
    ["10%3", 1],
    ["50% x 8", 4],
    ["0,125*8", 1],
    ["1-0.9", 0.1],
  ])("%s", (expr, expected) => {
    expect(lib.evaluate(expr)).toBeCloseTo(expected, 10);
  });

  test("degrees", () => {
    expect(Number(lib.machine(lib.evaluate("sin(30°)")))).toBe(0.5);
  });

  test.each(["", "2 3", "1/0", "0/0", "abc", "x2", "1 of 2", "2 de 3", "de 3", "2+", "alert(1)", "constructor", "__proto__", "Math.PI", "1;2", "a".repeat(300)])(
    "refuses %s",
    (expr) => {
      expect(lib.evaluate(expr)).toBe(null);
    },
  );

  test("nesting is bounded", () => {
    expect(lib.evaluate(`${"(".repeat(60)}1${")".repeat(60)}`)).toBe(null);
  });

  test("formatting", () => {
    expect(lib.format(Math.SQRT2 * Math.PI, "en-US")).toBe("4.442882938");
    expect(lib.format(Math.SQRT2 * Math.PI, "fr-FR")).toBe("4,442882938");
    expect(lib.format(0.1 + 0.2, "en-US")).toBe("0.3");
    expect(lib.format(1e20, "en-US")).toBe("1 × 10²⁰");
    expect(lib.format(2 ** 64, "fr-FR")).toBe("1,844674407 × 10¹⁹");
    expect(lib.format(3e-12, "en-US")).toBe("3 × 10⁻¹²");
    expect(lib.format(2 ** 40, "en-US")).toBe("1,099,511,627,776");
    expect(lib.format(1e14 / 3, "en-US")).toBe("33,333,333,333,333");
    expect(lib.machine(2 ** 40)).toBe("1099511627776");
    expect(lib.format(Infinity, "en-US")).toBe("∞");
    expect(lib.format(-Infinity, "en-US")).toBe("−∞");
    expect(lib.format(NaN, "en-US")).toBe("");
    expect(lib.machine(0.1 + 0.2)).toBe("0.3");
    expect(lib.pretty("sqrt(2)*pi")).toBe("√(2)×π");
    expect(lib.pretty("20 % of 150")).toBe("20% of 150");
    expect(lib.pretty("15 % de 80")).toBe("15% de 80");
  });

  test("outcome tells a division by zero from an unfinished expression", () => {
    expect(lib.outcome("1/0")).toEqual({ value: Infinity });
    expect(lib.outcome("-1/0")).toEqual({ value: -Infinity });
    expect(lib.outcome("0/0")).toEqual({ error: true });
    expect(lib.outcome("sqrt(-1)")).toEqual({ error: true });
    expect(lib.outcome("7*(3+")).toEqual({});
    expect(lib.outcome("2+2")).toEqual({ value: 4 });
  });
});

describe("trankil-calculator triggers", () => {
  test.each([
    ["sqrt(2)*pi", "sqrt(2)*pi"],
    ["2+2", "2+2"],
    ["2 + 2 =", "2 + 2"],
    ["what is 12*7?", "12*7"],
    ["calculate 15% of 80", "15% of 80"],
    ["sin(pi)", "sin(pi)"],
    ["5!", "5!"],
    ["3²", "3^2"],
    ["calculator", ""],
    ["scientific calculator", ""],
    ["square root of 144", "sqrt(144)"],
    ["7 times 8", "7 * 8"],
    ["2 plus 2", "2 + 2"],
    ["3,5 + 2,25", "3,5 + 2,25"],
    ["1 000 + 2 000", "1000 + 2000"],
    ["12 : 4", "12 / 4"],
    ["1982 - 2026", "1982 - 2026"],
    ["2026 - 1982", "2026 - 1982"],
    ["2026 - 1982 =", "2026 - 1982"],
    ["2026-1982=", "2026-1982"],
    ["calculate 2026-1982", "2026-1982"],
    ["what is 555-1234", "555-1234"],
    ["2026-1982", "2026-1982"],
    ["2026-1982 ?", "2026-1982"],
    ["1-0.9", "1-0.9"],
    ["whats 5*5", "5*5"],
    ["15 % 4", "15 % 4"],
    ["1/0", "1/0"],
  ])("%s", (query, expr) => {
    expect(parseQuery(query)).toEqual({ expr });
  });

  test.each([
    ["calculatrice", "", null],
    ["calculette en ligne", "", null],
    ["Calculatrice scientifique", "", null],
    ["combien font 3*4", "3*4", 12],
    ["12 fois 7", "12 * 7", 84],
    ["combien font 12 fois 7", "12 * 7", 84],
    ["calcule 2026-1982", "2026-1982", 44],
    ["combien font 2026 - 1982", "2026 - 1982", 44],
    ["Combien Font 12 Fois 7 ?", "12 * 7", 84],
    ["12 fois 7 ça fait combien", "12 * 7", 84],
    ["12 x 7 = combien", "12 x 7", 84],
    ["12 fois 7 égal", "12 * 7", 84],
    ["quel est le résultat de 12 fois 7", "12 * 7", 84],
    ["12 multiplié par 7", "12 * 7", 84],
    ["12 divisé par 4", "12 / 4", 3],
    ["12 divise par 4", "12 / 4", 3],
    ["3 moins 5", "3 - 5", -2],
    ["15 % de 80", "15 % de 80", 12],
    ["15 pour cent de 80", "15 % de 80", 12],
    ["15 pourcent de 80", "15 % de 80", 12],
    ["calcule 15 % de 80", "15 % de 80", 12],
    ["racine carrée de 144", "sqrt(144)", 12],
    ["racine carree de 144", "sqrt(144)", 12],
    ["quelle est la racine carrée de 144", "sqrt(144)", 12],
    ["racine de 2,25", "sqrt(2.25)", 1.5],
    ["racine cubique de 27", "cbrt(27)", 3],
    ["2 puissance 10", "2 ^ 10", 1024],
    ["2 à la puissance 10", "2 ^ 10", 1024],
    ["2 exposant 10", "2 ^ 10", 1024],
    ["combien vaut 2 puissance 10", "2 ^ 10", 1024],
    ["que vaut 2^10", "2^10", 1024],
    ["carré de 12", "12^2", 144],
    ["le carré de 12", "12^2", 144],
    ["12 au carré", "12^2", 144],
    ["3 au cube", "3^3", 27],
    ["cosinus de 0", "cos(0)", 1],
    ["sinus de pi", "sin(pi)", 0],
    ["logarithme de 100", "log(100)", 2],
    ["ln de 1", "ln(1)", 0],
    ["valeur absolue de -3", "abs(-3)", 3],
    ["5 factorielle", "5!", 120],
    ["factorielle de 5", "fact(5)", 120],
    ["pi fois 2", "pi * 2", 2 * Math.PI],
    ["la moitié de 80", "0.5*80", 40],
    ["le double de 21", "2*21", 42],
    ["10 modulo 3", "10 mod 3", 1],
    ["deux plus deux", "2 + 2", 4],
    ["combien font deux plus deux", "2 + 2", 4],
    ["vingt et un fois deux", "21 * 2", 42],
    ["quatre-vingt-dix-sept moins sept", "97 - 7", 90],
    ["cent divisé par quatre", "100 / 4", 25],
    ["3 virgule 5 fois 2", "3.5 * 2", 7],
  ])("French: %s", (query, expr, value) => {
    expect(parseQuery(query)).toEqual({ expr, lang: "fr" });
    if (value !== null) expect(lib.evaluate(expr)).toBeCloseTo(value, 10);
  });

  test.each([
    "plus belle la vie",
    "moins de 10 euros",
    "1 fois par semaine",
    "2 fois plus",
    "deux fois rien",
    "carré de chocolat",
    "racine de la dent",
    "sinusite",
    "cosinus",
    "les 4 fantastiques",
    "mille et une nuits",
    "cent fois sur le métier",
    "5 sur 5",
    "10 sur 10",
    "neuf",
    "sept 2024",
    "quatre saisons",
    "calculatrice casio",
    "calcul mental",
    "disney plus",
  ])("French: ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test.each([
    "42",
    "-5",
    "pi",
    "50%",
    "covid-19",
    "9/11",
    "24/7",
    "12/25/2024",
    "2024-12-25",
    "555-1234",
    "555-123-4567",
    "978-3-16-148410-0",
    "1939-1945",
    "1939 – 1945",
    "1939–1945",
    "1982-2026",
    "2000-2010",
    "25-12-2024",
    "0/0",
    "192.168.1.1",
    "1.2.3",
    "10:30",
    "1 of 2",
    "plot sin(x)/x",
    "flip a coin",
    "5 miles in km",
    "12 € in yen",
    "#5b8a72",
    "roll 2d6",
    "random 1-100",
    "iphone 15 pro",
    "calculator app",
    "2e",
    "10e",
    "e3",
    "e85",
    "pi2",
    "mp3",
    "log4j",
    "a4",
    "h2o",
    "4k",
    "5g",
    "x1",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-calculator rendering", () => {
  test("shows the pretty expression, the result and both keypads without any request", async () => {
    const fetch = fakeFetch([]);
    const out = await slot.execute("sqrt(2)*pi", fakeContext({ fetch }));
    const html = resolveTemplates(out.html, bank);
    expect(fetch.calls).toHaveLength(0);
    expect(html).toContain('data-tk="calculator"');
    expect(html).toContain('aria-label="Calculator"');
    expect(html).toContain('value="√(2)×π"');
    expect(html).toContain(">4.442882938</output>");
    expect(html.match(/class="tk-calc-sci"/g)).toHaveLength(6);
    expect(html.match(/class="tk-calc-key/g)).toHaveLength(20);
    expect(html).toContain('data-act="eq"');
    expect(html).toContain('data-insert="√("');
    expect(html).not.toContain("{{ t:");
  });

  test("a French question gets a French card on an English page", async () => {
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-calculator", "fr") });
    try {
      const out = await slot.execute("racine carrée de 2", fakeContext({ fetch: fakeFetch([]), locale: "en-US" }));
      expect(out.html).toContain('aria-label="Calculatrice"');
      expect(out.html).toContain('data-locale="fr-FR"');
      expect(out.html).toContain('value="√(2)"');
      expect(out.html).toContain(">1,414213562</output>");
      expect(out.html).toContain('aria-label="Racine carrée"');
      expect(out.html).toContain('aria-label="Virgule"');
      expect(out.html).not.toContain("{{ t:");
      const big = await slot.execute("1 000 fois 3", fakeContext({ locale: "en-US" }));
      expect(big.html).toContain(">3\u202f000</output>");
      const comma = await slot.execute("3,5 + 2,25", fakeContext({ locale: "en-US" }));
      expect(comma.html).toContain(">5,75</output>");
      expect(comma.html).toContain('aria-label="Calculatrice"');
      const thousands = await slot.execute("1,000 + 2,500", fakeContext({ locale: "en-US" }));
      expect(thousands.html).toContain(">3,500</output>");
      expect(thousands.html).toContain('aria-label="Calculator"');
      const german = await slot.execute("3,5 + 2,25", fakeContext({ locale: "de-DE" }));
      expect(german.html).toContain('data-locale="de-DE"');
    } finally {
      slot.t = saved;
    }
  });

  test("formats the result for the visitor's locale", async () => {
    const out = await slot.execute("1234.5*2", fakeContext({ locale: "fr-FR" }));
    expect(out.html).toContain(">2 469</output>".replace(" ", "\u202f"));
  });

  test("a division by zero shows infinity, and the card carries the error text for the keypad", async () => {
    const out = resolveTemplates((await slot.execute("1/0", fakeContext())).html, bank);
    expect(out).toContain(">∞</output>");
    expect(out).toContain('data-error="Error"');
    expect((await slot.execute("0/0", fakeContext())).html).toBe("");
  });

  test("the bare calculator starts at zero", async () => {
    const out = await slot.execute("calculator", fakeContext());
    expect(out.html).toContain('value=""');
    expect(out.html).toContain(">0</output>");
  });

  test("escapes what it echoes and renders nothing for non-math", async () => {
    expect((await slot.execute("hello world", fakeContext())).html).toBe("");
    const out = await slot.execute('2+2 ="', fakeContext());
    expect(out.html).not.toContain('"2+2 ="');
  });

  test("every key label exists in en.json and fr.json", async () => {
    const out = await slot.execute("1+1", fakeContext());
    const keys = [...out.html.matchAll(/\{\{ t:trankil-calculator-slot\.([^ }]+) \}\}/g)].map((m) => m[1]);
    const fr = JSON.parse(await readFile(join(PLUGINS_DIR, "trankil-calculator", "locales", "fr.json"), "utf-8"))["trankil-calculator-slot"];
    for (const key of keys) {
      expect(typeof _lookup(`trankil-calculator-slot.${key}`)).toBe("string");
      expect(typeof key.split(".").reduce((n, p) => n?.[p], fr)).toBe("string");
    }
  });
});

describe("trankil-calculator client module route", () => {
  test("serves the same parser the server uses, as JavaScript", async () => {
    const route = routes.find((r) => r.path === "/expr.js");
    const res = await route.handler(new Request("http://localhost/api/plugin/test/expr.js"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("javascript");
    const body = await res.text();
    expect(body).toBe(await readFile(join(PLUGINS_DIR, "trankil-calculator", "lib", "expr.js"), "utf-8"));
    expect(body).toContain("export const evaluate");
    expect(body).not.toMatch(/\beval\(|new Function|Function\(|fetch\(|import /);
  });

  test("the client script only talks to its own route and has no module syntax", async () => {
    const script = await readFile(join(PLUGINS_DIR, "trankil-calculator", "script.js"), "utf-8");
    expect(script).toContain("/api/plugin/${__PLUGIN_ID__}/expr.js");
    expect(script).not.toMatch(/^\s*(import|export)\s/m);
    expect(script).not.toMatch(/https?:\/\//);
  });
});

describe("trankil-calculator: the calculate tool for AI mode", () => {
  test("offers calculate in the calc group and works the expression out exactly", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["calculate"]);
    const calc = tools.calculate;
    expect(calc.group).toBe("calc");
    expect(calc.call({ expression: "(1450 * 1.2) / 7" })).toBe("(1450 * 1.2) / 7");
    expect(await calc.run({ expression: "(1450 * 1.2) / 7" }, aiContext())).toEqual({ text: "(1450 * 1.2) / 7 = 248.5714286", summary: "(1450×1.2)÷7 = 248.5714286" });
    expect((await calc.run({ expression: "2,5 * 2" }, aiContext({ locale: "fr-FR" }))).summary).toContain("5");
  });

  test("a bad expression says so, in the conversation's language", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-calculator", "fr") });
    const { tools } = await aiToolsOf(slot);
    const out = await tools.calculate.run({ expression: "2 +* banana" }, aiContext({ locale: "fr-FR" }));
    expect(out.text).toContain("not an expression");
    expect(out.summary).toBe("Ce calcul n’a pas pu être fait");
  });
});
