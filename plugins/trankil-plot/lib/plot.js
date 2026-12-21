import { compile } from "./expr.js";

export const WIDTH = 360;
export const HEIGHT = 160;
export const PAD = 10;
export const SAMPLES = 420;
export const MAX_ABS = 1e6;
export const MIN_SPAN = 1e-6;
export const DEFAULT_RANGE = [-10, 10];

const Y_PAD = 0.12;
const TRIM = 0.03;
const TRIM_RATIO = 4;
const JUMP = 0.02;
const MAX_BISECT = 12;
const BISECT_BUDGET = 30000;
const LIMIT_EPS = 1e-7;
const TICK_TARGET = 6;

const _esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const _finite = Number.isFinite;

const _safe = (fn) => (x) => {
  try {
    const y = fn(x);
    return typeof y === "number" ? y : NaN;
  } catch {
    return NaN;
  }
};

export const valueAt = (fn, x, scale = 1) => {
  const y = fn(x);
  if (_finite(y)) return y;
  const h = Math.max(Math.abs(x), scale) * LIMIT_EPS;
  const l = fn(x - h);
  const r = fn(x + h);
  if (!_finite(l) || !_finite(r)) return NaN;
  return Math.abs(l - r) <= 1e-5 * Math.max(1, Math.abs(l)) ? (l + r) / 2 : NaN;
};

const _quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];

export const yRange = (ys) => {
  const sorted = ys.filter(_finite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  let lo = sorted[0];
  let hi = sorted[sorted.length - 1];
  const tLo = _quantile(sorted, TRIM);
  const tHi = _quantile(sorted, 1 - TRIM);
  if (tHi > tLo && hi - lo > TRIM_RATIO * (tHi - tLo)) {
    lo = tLo;
    hi = tHi;
  }
  if (hi - lo < 1e-12 * Math.max(1, Math.abs(hi))) {
    const d = Math.max(1, Math.abs(hi) * 0.5);
    return [lo - d, hi + d];
  }
  const pad = (hi - lo) * Y_PAD;
  return [lo - pad, hi + pad];
};

const _broken = (fn, x0, y0, x1, y1, limit, budget, depth = 0) => {
  if (!_finite(y0) || !_finite(y1)) return true;
  if (Math.abs(y1 - y0) <= limit) return false;
  if (depth >= MAX_BISECT) return true;
  if (budget.left-- <= 0) return false;
  const xm = (x0 + x1) / 2;
  const ym = fn(xm);
  if (!_finite(ym)) return true;
  return _broken(fn, x0, y0, xm, ym, limit, budget, depth + 1) || _broken(fn, xm, ym, x1, y1, limit, budget, depth + 1);
};

export const niceStep = (span, target = TICK_TARGET) => {
  const raw = span / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n <= 1.5 ? 1 : n <= 3 ? 2 : n <= 7 ? 5 : 10) * mag;
};

export const fmt = (v, comma = false) => {
  if (!_finite(v)) return "";
  const r = Math.abs(v) < 1e-10 ? 0 : Number(v.toPrecision(4));
  const s = (Math.abs(r) >= 1e5 || (Math.abs(r) < 1e-3 && r !== 0) ? r.toExponential(2) : String(r)).replace(/^-/, "−");
  return comma ? s.replace(".", ",") : s;
};

const _point = (x, y, comma) => (comma ? `(${fmt(x, true)} ; ${fmt(y, true)})` : `(${fmt(x)}, ${fmt(y)})`);

export const sample = (fn, from, to, n = SAMPLES) => {
  const f = _safe(fn);
  const step = (to - from) / (n - 1);
  const xs = Array.from({ length: n }, (_, i) => from + i * step);
  const ys = xs.map((x) => valueAt(f, x, step));
  return { f, xs, ys };
};

export const runs = (f, xs, ys, [yMin, yMax]) => {
  const limit = (yMax - yMin) * JUMP;
  const budget = { left: BISECT_BUDGET };
  const out = [];
  let current = [];
  for (let i = 0; i < xs.length; i++) {
    if (!_finite(ys[i])) {
      if (current.length) out.push(current);
      current = [];
      continue;
    }
    if (current.length && _broken(f, xs[i - 1], ys[i - 1], xs[i], ys[i], limit, budget)) {
      out.push(current);
      current = [];
    }
    current.push(i);
  }
  if (current.length) out.push(current);
  return out;
};

export const plotModel = (fn, from, to, comma = false) => {
  const { f, xs, ys } = sample(fn, from, to);
  const range = yRange(ys);
  if (!range) return null;
  const [yMin, yMax] = range;
  const w = WIDTH - PAD * 2;
  const h = HEIGHT - PAD * 2;
  const px = (x) => PAD + ((x - from) / (to - from)) * w;
  const py = (y) => PAD + ((yMax - y) / (yMax - yMin)) * h;
  const clampY = (y) => Math.min(HEIGHT * 3, Math.max(-HEIGHT * 2, py(y)));
  const segments = runs(f, xs, ys, range).map((run) => run.map((i) => [px(xs[i]), clampY(ys[i])]));
  const step = niceStep(to - from);
  const ticks = [];
  for (let t = Math.ceil(from / step) * step; t <= to; t += step) {
    const x = px(t);
    if (Math.abs(t) > step / 1e6 && x > PAD + 4 && x < WIDTH - PAD - 4) ticks.push(x);
  }
  const zero = from <= 0 && to >= 0 ? valueAt(f, 0, (to - from) / SAMPLES) : NaN;
  return {
    from,
    to,
    yMin,
    yMax,
    segments,
    ticks,
    xAxis: yMin <= 0 && yMax >= 0 ? py(0) : null,
    yAxis: from <= 0 && to >= 0 ? px(0) : null,
    marker: _finite(zero) && zero >= yMin && zero <= yMax ? { x: px(0), y: py(zero), label: _point(0, zero, comma) } : null,
  };
};

const _n = (v) => Math.round(v * 10) / 10;

const _path = (segments) =>
  segments
    .filter((s) => s.length > 1)
    .map((s) => s.map(([x, y], i) => `${i ? "L" : "M"}${_n(x)} ${_n(y)}`).join(" "))
    .join(" ");

export const plotInner = (model) => {
  const axes = [
    model.xAxis !== null ? `M${PAD} ${_n(model.xAxis)} H${WIDTH - PAD}` : "",
    model.yAxis !== null ? `M${_n(model.yAxis)} ${PAD} V${HEIGHT - PAD}` : "",
  ].filter(Boolean).join(" ");
  const grid = model.ticks.map((x) => `M${_n(x)} ${PAD} V${HEIGHT - PAD}`).join(" ");
  const curve = _path(model.segments);
  let marker = "";
  if (model.marker) {
    const { x, y, label } = model.marker;
    const right = x > WIDTH - 70;
    const below = y < PAD + 12;
    const tx = right ? x - 8 : x + 8;
    const ty = below ? y + 14 : y + 4;
    marker = `<circle class="tk-plot-dot" cx="${_n(x)}" cy="${_n(y)}" r="4"/><text class="tk-plot-label" x="${_n(tx)}" y="${_n(ty)}"${right ? ' text-anchor="end"' : ""}>${_esc(label)}</text>`;
  }
  return `${grid ? `<path class="tk-plot-grid" d="${grid}"/>` : ""}${axes ? `<path class="tk-plot-axis" d="${axes}"/>` : ""}<svg x="${PAD}" y="${PAD}" width="${WIDTH - PAD * 2}" height="${HEIGHT - PAD * 2}" viewBox="${PAD} ${PAD} ${WIDTH - PAD * 2} ${HEIGHT - PAD * 2}" overflow="hidden">${curve ? `<path class="tk-plot-curve" d="${curve}"/>` : ""}</svg>${marker}`;
};

export const validRange = (from, to) =>
  _finite(from) && _finite(to) && Math.abs(from) <= MAX_ABS && Math.abs(to) <= MAX_ABS && to - from >= MIN_SPAN;

export const renderInner = (source, from, to, comma = false) => {
  if (!validRange(from, to)) return null;
  const { fn, usesX } = compile(source);
  if (!usesX) return null;
  const model = plotModel(fn, from, to, comma);
  return model ? plotInner(model) : null;
};

export const rangeText = (from, to, comma = false) =>
  comma ? `x ∈ [${fmt(from, true)} ; ${fmt(to, true)}]` : `x ∈ [${fmt(from)}, ${fmt(to)}]`;
