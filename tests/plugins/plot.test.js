import { afterAll, describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PLUGINS_DIR } from "../../scripts/sync-kit.mjs";
import { aiContext, aiToolsOf, callRoute, fakeContext, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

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

const _saved = { document: globalThis.document, Element: globalThis.Element, raf: globalThis.requestAnimationFrame };

afterAll(() => {
  Object.assign(globalThis, { document: _saved.document, Element: _saved.Element, requestAnimationFrame: _saved.raf });
});

const _mountScript = async () => {
  const listeners = {};
  class El {
    closest(sel) {
      return sel.endsWith(".tk-plot") ? svg : card;
    }
  }
  const range = { textContent: "x ∈ [−4, 4]" };
  const svg = Object.assign(new El(), {
    dataset: { ariaTpl: "Graph of x^2 for x from {from} to {to}" },
    innerHTML: "",
    attrs: {},
    setAttribute(name, value) {
      this.attrs[name] = value;
    },
  });
  const card = Object.assign(new El(), {
    dataset: { expr: "x^2", from: "-4", to: "4", decimal: "." },
    querySelector: (sel) => (sel === ".tk-plot" ? svg : sel === ".tk-plot-range" ? range : null),
  });
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  globalThis.document = { addEventListener: (type, fn) => (listeners[type] ??= []).push(fn) };
  globalThis.Element = El;
  globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);
  globalThis.__plotLib = () => gate.then(() => import("../../plugins/trankil-plot/lib/plot.js"));
  const code = (await _readOwn("script.js")).replace("import(LIB_URL)", "globalThis.__plotLib(LIB_URL)");
  new Function("__PLUGIN_ID__", code)("trankil-plot");
  const fire = (type, event) => (listeners[type] || []).forEach((fn) => fn({ target: svg, preventDefault() {}, ...event }));
  return { fire, release, range, svg };
};

describe("trankil-plot client script", () => {
  test("keys pressed while the library is still loading all count", async () => {
    const page = await _mountScript();
    page.fire("keydown", { key: "ArrowRight" });
    page.fire("keydown", { key: "ArrowRight" });
    page.fire("keydown", { key: "+" });
    page.release();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(page.range.textContent).toBe("x ∈ [−1.6, 4.8]");
    expect(page.svg.attrs["aria-label"]).toBe("Graph of x^2 for x from −1.6 to 4.8");
    expect(page.svg.innerHTML).toContain('class="tk-plot-curve"');
    page.fire("keydown", { key: "0" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(page.range.textContent).toBe("x ∈ [−4, 4]");
  });

  test("focusing or hovering the graph starts loading the library", async () => {
    const code = await _readOwn("script.js");
    expect(code).toMatch(/addEventListener\("focusin", _warm\)/);
    expect(code).toMatch(/addEventListener\("pointerover", _warm\)/);
  });
});

describe("trankil-plot styles", () => {
  test("the point label keeps a halo so the curve never runs through its text", async () => {
    const css = await _readOwn("style.css");
    expect(css).toMatch(/\.tk-plot-label \{[^}]*paint-order: stroke;[^}]*stroke: var\(--tk-raised\);/);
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

describe("trankil-plot: the study_function tool for AI mode", () => {
  const _tool = async () => (await aiToolsOf(slot)).tools.study_function;

  test("offers study_function in the charts group", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["study_function"]);
    expect(tools.study_function.group).toBe("charts");
    expect(tools.study_function.description).toContain("does not draw anything in the chat");
    expect(tools.study_function.call({ expression: "sin(x)/x", from: -15, to: 15 })).toBe('study_function("sin(x)/x", -15..15)');
    expect(tools.study_function.call({ expression: "x^2" })).toBe('study_function("x^2", -10..10)');
  });

  test("reads what the board's sin(x)/x graph shows, and says it draws nothing", async () => {
    const out = await (await _tool()).run({ expression: "sin(x)/x", from: -15, to: 15 }, aiContext());
    expect(out.text).toContain("f(x) = sin(x)/x for x from -15 to 15, studied numerically from 420 samples");
    expect(out.text).toContain("No graph is drawn in the chat");
    expect(out.text).toContain("Values: f(-15) = 0.0433525; f(-14) = 0.0707577;");
    expect(out.text).toContain("f(0) = 1; f(2) = 0.454649;");
    expect(out.text).toContain("Zeros (f(x) = 0): x ≈ -12.5664, x ≈ -9.42478, x ≈ -6.28319, x ≈ -3.14159, x ≈ 3.14159, x ≈ 6.28319, x ≈ 9.42478, x ≈ 12.5664");
    expect(out.text).toContain("Crosses the y axis at f(0) = 1.");
    expect(out.text).toContain("local maximum 1 at x ≈ 0, local minimum -0.217234 at x ≈ 4.49341");
    expect(out.text).toContain("Minimum on the range: -0.217234 at x ≈ -4.49341. Maximum on the range: 1 at x ≈ 0.");
    expect(out.text).not.toContain("asymptote");
    expect(out.summary).toBe("sin(x)/x for x from -15 to 15");
    expect(out.sources).toBeUndefined();
  });

  test("finds asymptotes, jumps and stretches with no real value", async () => {
    const tool = await _tool();
    const tan = await tool.run({ expression: "tan(x)" }, aiContext());
    expect(tan.text).toContain("Vertical asymptotes: x ≈ -7.85398, x ≈ -4.71239, x ≈ -1.5708, x ≈ 1.5708, x ≈ 4.71239, x ≈ 7.85398");
    expect(tan.text).toContain("Unbounded near the asymptotes");
    expect(tan.text).not.toContain("Jumps");
    const inverse = await tool.run({ expression: "y = 1/(x-1)", from: -3, to: 3 }, aiContext());
    expect(inverse.text).toContain("f(x) = 1/(x-1) for x from -3 to 3");
    expect(inverse.text).toContain("Vertical asymptotes: x ≈ 1\n");
    expect(inverse.text).toContain("f(1) = undefined");
    expect(inverse.text).toContain("Zeros: none on this range.");
    const floor = await tool.run({ expression: "floor(x)", from: -5, to: 5 }, aiContext());
    expect(floor.text).toContain("Jumps: at x ≈ -4 from -5 to -4, at x ≈ -3 from -4 to -3");
    expect(floor.text).toContain("Zeros (f(x) = 0): every x from 0.0119332 to 0.990453");
    const ln = await tool.run({ expression: "ln(x)" }, aiContext());
    expect(ln.text).toContain("No real value: between x ≈ -10 and 0.0238663");
    expect(ln.text).toContain("Zeros (f(x) = 0): x ≈ 1\n");
    expect(ln.text).toContain("so it may go further there");
    const square = await tool.run({ expression: "f(x) = x^2" }, aiContext());
    expect(square.text).toContain("Zeros (f(x) = 0): x ≈ 0\n");
    expect(square.text).toContain("Turning points: local minimum 0 at x ≈ 0");
    expect((await tool.run({ expression: "sin(x)^2+cos(x)^2" }, aiContext())).text).toContain("Constant: f(x) = 1 all along the range.");
  });

  test("takes ranges as numbers or constants, in either order", async () => {
    const tool = await _tool();
    expect((await tool.run({ expression: "sin(x)", from: "2*pi", to: "-pi" }, aiContext())).text).toContain("for x from -3.14159 to 6.28319");
    expect((await tool.run({ expression: "x", from: 5, to: -5 }, aiContext())).summary).toBe("x for x from -5 to 5");
  });

  test("sums up in the conversation's language", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-plot", "fr") });
    const out = await (await _tool()).run({ expression: "x^2 - 1", from: -2.5, to: 1000000 }, aiContext({ locale: "fr-FR", lang: "fr" }));
    expect(out.summary).toBe("x^2-1 pour x de -2,5 à 1\u202f000\u202f000");
    expect(out.text).toContain("f(x) = x^2-1 for x from -2.5 to 1000000");
  });

  test("refuses what the plotter cannot read, and says when nothing is real", async () => {
    const tool = await _tool();
    for (const args of [{ expression: "x<2" }, { expression: "2+3" }, { expression: "" }, { expression: `x+${"1+".repeat(80)}1` }]) {
      const out = await tool.run(args, aiContext());
      expect(out.text).toContain("is not a function of x the plotter can read");
      expect(out.summary).toBe("Not something the plotter can study");
    }
    for (const args of [{ expression: "x", from: 5, to: 5 }, { expression: "x", from: -2e6, to: 0 }, { expression: "x", from: "banana" }]) {
      const out = await tool.run(args, aiContext());
      expect(out.text).toContain("The range must be two numbers within ±1000000");
      expect(out.summary).toBe("Not something the plotter can study");
    }
    const none = await tool.run({ expression: "sqrt(-1-x^2)" }, aiContext());
    expect(none.text).toBe("f(x) = sqrt(-1-x^2) has no real value anywhere from -10 to 10: nothing to describe.");
    expect(none.summary).toBe("sqrt(-1-x^2) for x from -10 to 10");
  });
});
