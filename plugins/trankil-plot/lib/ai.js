import { formatNumber } from "../_kit/kit.js";
import { MAX_LENGTH, compile, constantOf } from "./expr.js";
import { DEFAULT_RANGE, MAX_ABS, MIN_SPAN, SAMPLES, validRange } from "./plot.js";
import { round, study } from "./study.js";

const NS = "trankil-plot-slot";
const EQUATION = /^(?:y|f\s*\(\s*x\s*\))\s*=\s*/i;
const MAX_LISTED = 12;

const _tr = (slot, locale) => (key, vars = {}) => {
  const full = `${NS}.${key}`;
  const out = slot?.t?.(full, vars, locale);
  return typeof out === "string" && out !== full ? out : "";
};

const _expr = (args) => String(args?.expression ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().replace(EQUATION, "");

const _bound = (value, fallback) => {
  if (value === undefined || value === null || value === "") return fallback;
  return typeof value === "number" ? value : constantOf(String(value).slice(0, 40));
};

const _compile = (source) => {
  if (!source || source.length > MAX_LENGTH) return null;
  try {
    return compile(source);
  } catch {
    return null;
  }
};

const _v = (v) => (Number.isFinite(v) ? String(round(v)) : "undefined");

const _list = (items, show) => {
  const shown = items.slice(0, MAX_LISTED).map(show).join(", ");
  return items.length > MAX_LISTED ? `${shown} and ${items.length - MAX_LISTED} more` : shown;
};

const _extreme = (p) => `${_v(p.y)} at x ≈ ${_v(p.x)}${p.edge ? " (next to a break or a stretch with no real value, so it may go further there)" : ""}`;

const _lines = (expr, s) => {
  const lines = [`f(x) = ${expr} for x from ${_v(s.from)} to ${_v(s.to)}, studied numerically from ${SAMPLES} samples (the plot widget's own sampler). No graph is drawn in the chat: these are numbers to describe it with.`];
  lines.push(`Values: ${s.table.map((p) => `f(${_v(p.x)}) = ${_v(p.y)}`).join("; ")}`);
  lines.push(s.zeros.length ? `Zeros (f(x) = 0): ${_list(s.zeros, (z) => (z.x !== undefined ? `x ≈ ${_v(z.x)}` : `every x from ${_v(z.from)} to ${_v(z.to)}`))}` : "Zeros: none on this range.");
  if (Number.isFinite(s.yAxis)) lines.push(`Crosses the y axis at f(0) = ${_v(s.yAxis)}.`);
  if (s.turns.length) lines.push(`Turning points: ${_list(s.turns, (t) => `local ${t.kind === "max" ? "maximum" : "minimum"} ${_v(t.y)} at x ≈ ${_v(t.x)}`)}`);
  const asymptotes = s.breaks.filter((b) => b.kind === "asymptote");
  const jumps = s.breaks.filter((b) => b.kind === "jump");
  if (asymptotes.length) {
    lines.push(`Vertical asymptotes: ${_list(asymptotes, (b) => `x ≈ ${_v(b.x)}`)}`);
    lines.push(`Unbounded near the asymptotes; smallest sampled value ${_v(s.min.y)} at x ≈ ${_v(s.min.x)}, largest ${_v(s.max.y)} at x ≈ ${_v(s.max.x)}.`);
  } else if (s.constant) {
    lines.push(`Constant: f(x) = ${_v(s.max.y)} all along the range.`);
  } else {
    lines.push(`Minimum on the range: ${_extreme(s.min)}. Maximum on the range: ${_extreme(s.max)}.`);
  }
  if (jumps.length) lines.push(`Jumps: ${_list(jumps, (b) => `at x ≈ ${_v(b.x)} from ${_v(b.left)} to ${_v(b.right)}`)}`);
  if (s.gaps.length) lines.push(`No real value: ${_list(s.gaps, (g) => `between x ≈ ${_v(g.from)} and ${_v(g.to)}`)}`);
  return lines;
};

export const toolsFor = (slot) => [
  {
    name: "study_function",
    group: "charts",
    use: "read what the graph of a function of x looks like: values, zeros, minimum and maximum, asymptotes",
    description: `Study a function of x over a range, as its graph would show it: a table of values, zeros, where it crosses the y axis, turning points, the minimum and maximum, vertical asymptotes, jumps and stretches with no real value. It returns numbers as text and does not draw anything in the chat. Supports + - * / ^, sqrt, cbrt, abs, exp, ln, log, sin, cos, tan and their inverses, sinh, cosh, tanh, floor, ceil, round, sign, pi and e.`,
    parameters: {
      type: "object",
      properties: {
        expression: { type: "string", description: "The function of x, like sin(x)/x, x^3 - 2x or 1/(x-1)." },
        from: { type: "number", description: `Start of the x range. Default ${DEFAULT_RANGE[0]}.` },
        to: { type: "number", description: `End of the x range. Default ${DEFAULT_RANGE[1]}.` },
      },
      required: ["expression"],
    },
    call: (args) => `study_function(${JSON.stringify(_expr(args).slice(0, 80))}, ${_v(_bound(args?.from, DEFAULT_RANGE[0]))}..${_v(_bound(args?.to, DEFAULT_RANGE[1]))})`,
    run: async (args, ctx) => {
      const tr = _tr(slot, ctx?.locale);
      const source = _expr(args);
      const a = _bound(args?.from, DEFAULT_RANGE[0]);
      const b = _bound(args?.to, DEFAULT_RANGE[1]);
      const [from, to] = a <= b ? [a, b] : [b, a];
      if (!validRange(from, to)) {
        return { text: `The range must be two numbers within ±${MAX_ABS} at least ${MIN_SPAN} apart; got ${args?.from ?? DEFAULT_RANGE[0]} to ${args?.to ?? DEFAULT_RANGE[1]}. Nothing was studied.`, summary: tr("ai.refused") };
      }
      const compiled = _compile(source);
      if (!compiled?.usesX) {
        return { text: `"${source.slice(0, MAX_LENGTH)}" is not a function of x the plotter can read (at most ${MAX_LENGTH} characters, with x in it). Nothing was studied.`, summary: tr("ai.refused") };
      }
      const result = study(compiled.fn, from, to);
      const locale = ctx?.locale;
      const summary = tr("ai.summary", { expr: compiled.text, from: formatNumber(round(from), locale), to: formatNumber(round(to), locale) });
      if (!result) return { text: `f(x) = ${compiled.text} has no real value anywhere from ${_v(from)} to ${_v(to)}: nothing to describe.`, summary };
      return { text: _lines(compiled.text, result).join("\n"), summary };
    },
  },
];
