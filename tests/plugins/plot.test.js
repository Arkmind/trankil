import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PLUGINS_DIR } from "../../scripts/sync-kit.mjs";
import { callRoute, fakeContext, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, routes, bank, mod } = await loadPlugin("trankil-plot");
const { parseQuery } = mod;
const { compile, parse } = await import("../../plugins/trankil-plot/lib/expr.js");
const { plotModel, renderInner, yRange, niceStep, fmt } = await import("../../plugins/trankil-plot/lib/plot.js");

const _render = async (query) => resolveTemplates((await slot.execute(query, fakeContext())).html, bank);
const _readOwn = (name) => readFile(join(PLUGINS_DIR, "trankil-plot", name), "utf-8");

describe("trankil-plot expression parser", () => {
  test.each([
    ["sin(x)/x", 2, Math.sin(2) / 2],
    ["2x^2 - 3x + 1", 2, 3],
    ["-x^2", 3, -9],
    ["2^-x", 1, 0.5],
    ["e^-x^2", 0, 1],
    ["sin x cos x", 1, Math.sin(1) * Math.cos(1)],
    ["|x - 3|", 1, 2],
    ["log2(x) + log(100) + ln(e)", 8, 6],
    ["√x + 1", 4, 3],
    ["x² + 3x³", 2, 28],
    ["(x+1)(x-1)", 3, 8],
    ["2pi x", 1, 2 * Math.PI],
    ["3 × x ÷ 2 − 1", 2, 2],
    ["x**2", 4, 16],
    ["0,5x", 4, 2],
    ["sinh(x) - cosh(x) + tanh(0)", 0, -1],
  ])("%s at x=%d", (source, x, expected) => {
    expect(compile(source).fn(x)).toBeCloseTo(expected, 10);
  });

  test("normalises the expression so it parses back to the same thing", () => {
    for (const source of ["sin(x)/x", "-x^2", "(-x)^2", "2*-x", "1/(x+1)", "x/(2*3)", "e^-x^2", "2^3^x"]) {
      const { text, fn } = compile(source);
      const again = compile(text);
      expect(again.text).toBe(text);
      for (const x of [-1.5, 0.5, 2]) {
        const a = fn(x);
        const b = again.fn(x);
        if (Number.isNaN(a)) expect(Number.isNaN(b)).toBe(true);
        else expect(b).toBeCloseTo(a, 10);
      }
    }
  });

  test.each(["twist", "theory", "x +", "sin(", "x)", "2..3", "eval(x)", "constructor", "__proto__", "x; alert(1)", "`x`", "x[0]", "Math.sin(x)", "y"])(
    "rejects %s",
    (source) => {
      expect(() => parse(source)).toThrow(SyntaxError);
    },
  );

  test("refuses oversized and deeply nested input", () => {
    expect(() => parse(`${"x+".repeat(100)}x`)).toThrow();
    expect(() => parse(`${"(".repeat(60)}x${")".repeat(60)}`)).toThrow();
  });
});

describe("trankil-plot query parsing", () => {
  test.each([
    ["plot sin(x)/x", { expr: "sin(x)/x", text: "sin(x)/x", from: -10, to: 10 }],
    ["plot sin(x)/x from -15 to 15", { expr: "sin(x)/x", text: "sin(x)/x", from: -15, to: 15 }],
    ["graph x^2 for x in [-3, 3]", { expr: "x^2", text: "x^2", from: -3, to: 3 }],
    ["plot tan x, x=-pi..pi", { expr: "tan x", text: "tan(x)", from: -Math.PI, to: Math.PI }],
    ["tracer la fonction cos(x) de 0 à 2pi", { expr: "cos(x)", text: "cos(x)", from: 0, to: 2 * Math.PI, lang: "fr" }],
    ["plot y = 2x + 1", { expr: "2x + 1", text: "2*x+1", from: -10, to: 10 }],
    ["y = x^3 - x", { expr: "x^3 - x", text: "x^3-x", from: -10, to: 10 }],
    ["f(x) = 1/x", { expr: "1/x", text: "1/x", from: -10, to: 10 }],
    ["plot the graph of e^-x^2 on [-4, 4]", { expr: "e^-x^2", text: "e^(-x^2)", from: -4, to: 4 }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    "plot twist",
    "graph theory",
    "plot armor",
    "draw a cat",
    "plot 5",
    "plot pi",
    "graph paper",
    "y = mx + b",
    "sin(x)/x",
    "x^2",
    "plot x from 5 to 1",
    "plot x from -1e9 to 1e9",
    "plotting in python",
    "trace route",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-plot in French", () => {
  const fr = (expr, text, from = -10, to = 10) => ({ expr, text, from, to, lang: "fr" });

  test.each([
    ["graphique x^2", fr("x^2", "x^2")],
    ["graphe de x^2", fr("x^2", "x^2")],
    ["représentation graphique de sin(x)", fr("sin(x)", "sin(x)")],
    ["representation graphique de la fonction x^2", fr("x^2", "x^2")],
    ["courbe représentative de la fonction ln(x)", fr("ln(x)", "ln(x)")],
    ["courbe de x^2", fr("x^2", "x^2")],
    ["courbe x^2", fr("x^2", "x^2")],
    ["tracer sin(x)", fr("sin(x)", "sin(x)")],
    ["trace x^2", fr("x^2", "x^2")],
    ["tracé de x^2", fr("x^2", "x^2")],
    ["dessine la courbe de x^2", fr("x^2", "x^2")],
    ["Tracer la Courbe de x^2", fr("x^2", "x^2")],
    ["tracer la courbe de f(x) = x^2", fr("x^2", "x^2")],
    ["tracer y = 2x+1", fr("2x+1", "2*x+1")],
    ["graphique de la fonction sin(x)", fr("sin(x)", "sin(x)")],
    ["tracer x² + 1", fr("x² + 1", "x^2+1")],
    ["tracer racine carrée de x", fr("sqrt x", "sqrt(x)")],
    ["tracer x au carré", fr("x^2", "x^2")],
    ["tracer sinus de x", fr("sin x", "sin(x)")],
    ["tracer 1 sur x", fr("1 / x", "1/x")],
    ["tracer exponentielle de x", fr("exp x", "exp(x)")],
    ["tracer sin(x) entre 0 et pi", fr("sin(x)", "sin(x)", 0, Math.PI)],
    ["tracer x^2 de -3 à 3", fr("x^2", "x^2", -3, 3)],
    ["tracer x^2 de -1,5 à 1,5", fr("x^2", "x^2", -1.5, 1.5)],
    ["tracer x^2 sur [-3 ; 3]", fr("x^2", "x^2", -3, 3)],
    ["tracer x^2 sur l'intervalle [-3 ; 3]", fr("x^2", "x^2", -3, 3)],
    ["courbe de sin x sur ]0 ; 10[", fr("sin x", "sin(x)", 0, 10)],
    ["tracer x^2 pour x entre -3 et 3", fr("x^2", "x^2", -3, 3)],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    "trace route",
    "tracer un itinéraire",
    "tracé gps",
    "courbe de croissance",
    "courbe de poids bébé",
    "courbe des taux",
    "courbe de taux",
    "graphique excel",
    "graphique 5",
    "dessiner un chat",
    "représentation graphique",
    "tracer",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("a French request gets a French card with French number notation on an English page", async () => {
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-plot", "fr") });
    try {
      const out = await slot.execute("tracer sin(x)/x de -2,5 à 15", fakeContext({ locale: "en-US" }));
      expect(out.html).toContain('aria-label="Courbe de fonction"');
      expect(out.html).toContain('aria-label="Courbe de sin(x)/x pour x de −2,5 à 15"');
      expect(out.html).toContain("x ∈ [−2,5 ; 15]");
      expect(out.html).toContain(">(0 ; 1)</text>");
      expect(out.html).toContain("Glissez pour déplacer · molette pour zoomer");
      expect(out.html).toContain('data-decimal=","');
      expect(out.html).not.toContain("{{ t:");
      const english = await slot.execute("plot sin(x)/x from -2.5 to 15", fakeContext({ locale: "en-US" }));
      expect(english.html).toContain("x ∈ [−2.5, 15]");
      expect(english.html).toContain('data-decimal="."');
    } finally {
      slot.t = saved;
    }
  });
});

describe("trankil-plot sampling", () => {
  test("sin(x)/x is continuous through its removable singularity and marks (0, 1)", () => {
    const m = plotModel(compile("sin(x)/x").fn, -15, 15);
    expect(m.segments).toHaveLength(1);
    expect(m.marker.label).toBe("(0, 1)");
    expect(m.ticks).toHaveLength(4);
    expect(m.yMin).toBeLessThan(-0.217);
    expect(m.yMax).toBeGreaterThan(1);
  });

  test("tan breaks at each asymptote and keeps a readable vertical range", () => {
    const m = plotModel(compile("tan(x)").fn, -10, 10);
    const visible = m.segments.filter((s) => s.length > 1);
    expect(visible.length).toBe(7);
    expect(m.yMax).toBeLessThan(30);
    expect(m.yMin).toBeGreaterThan(-30);
  });

  test("1/x splits in two, without a marker at 0", () => {
    const m = plotModel(compile("1/x").fn, -10, 10);
    expect(m.segments).toHaveLength(2);
    expect(m.marker).toBe(null);
  });

  test("floor(x) is drawn as steps, not as a staircase", () => {
    const m = plotModel(compile("floor(x)").fn, -5, 5);
    expect(m.segments.filter((s) => s.length > 1).length).toBe(10);
  });

  test("functions undefined on the whole range draw nothing", () => {
    expect(renderInner("sqrt(-1-x^2)", -10, 10)).toBe(null);
    expect(yRange([NaN, Infinity])).toBe(null);
  });

  test("axis helpers", () => {
    expect(niceStep(30)).toBe(5);
    expect(niceStep(20)).toBe(5);
    expect(niceStep(2)).toBeCloseTo(0.5);
    expect(fmt(-15)).toBe("−15");
    expect(fmt(1 / 3)).toBe("0.3333");
    expect(fmt(-1 / 3, true)).toBe("−0,3333");
    expect(yRange([2, 2])).toEqual([1, 3]);
  });
});

describe("trankil-plot rendering", () => {
  test("draws the board's sin(x)/x card", async () => {
    const html = await _render("plot sin(x)/x from -15 to 15");
    expect(html).toContain('data-tk="plot"');
    expect(html).toContain('viewBox="0 0 360 160"');
    expect(html).toContain('aria-label="Graph of sin(x)/x for x from −15 to 15"');
    expect(html).toContain('class="tk-plot-curve"');
    expect(html).toContain('class="tk-plot-grid" d="M66.7 10 V150 M123.3 10 V150 M236.7 10 V150 M293.3 10 V150"');
    expect(html).toContain('class="tk-plot-dot" cx="180"');
    expect(html).toContain(">(0, 1)</text>");
    expect(html).toContain("x ∈ [−15, 15]");
    expect(html).toContain("Drag to pan · scroll to zoom");
    expect(html).toContain('data-expr="sin(x)/x"');
    expect(html).toContain('data-aria-tpl="Graph of sin(x)/x for x from {from} to {to}"');
  });

  test("refuses characters outside the grammar instead of echoing them", async () => {
    expect((await slot.execute("plot x<2", fakeContext())).html).toBe("");
    expect((await slot.execute('plot x" onload="alert(1)', fakeContext())).html).toBe("");
  });

  test("renders nothing when the function has no real values", async () => {
    expect((await slot.execute("plot sqrt(-1-x^2)", fakeContext())).html).toBe("");
  });
});

describe("trankil-plot library routes", () => {
  test("serve the parser and the sampler to the page", async () => {
    slot.init({ ...fakePluginContext(), readFile: _readOwn });
    for (const path of ["/plot.js", "/expr.js"]) {
      const route = routes.find((r) => r.path === path);
      const res = await route.handler(new Request(`http://localhost/api/plugin/test${path}`));
      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toContain("javascript");
      const code = await res.text();
      expect(code).not.toMatch(/from "\.\/_kit|from "\.\.\//);
    }
  });

  test("answer 404 when the files cannot be read", async () => {
    slot.init({ ...fakePluginContext(), readFile: async () => "" });
    expect((await callRoute(routes, "get", "/plot.js")).status).toBe(404);
  });
});
