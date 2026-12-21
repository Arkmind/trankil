import { SAMPLES, niceStep, runs, sample, valueAt, yRange } from "./plot.js";

const REFINE = 60;
const LOCATE = 50;
const TABLE_TARGET = 10;
const MAX_TABLE = 25;
const FLAT = 1e-12;
const TOUCH = 1e-9;
const STEEP = 1e3;
const GROWTH = 10;
const SNAP = 1e-7;

const _finite = Number.isFinite;

export const round = (v) => (!_finite(v) ? v : Math.abs(v) < 1e-12 ? 0 : Number(v.toPrecision(6)));

const _bisectZero = (f, from, to) => {
  let a = from;
  let b = to;
  let fa = f(a);
  for (let i = 0; i < REFINE; i++) {
    const m = (a + b) / 2;
    const fm = f(m);
    if (fm === 0 || !_finite(fm)) return m;
    if (Math.sign(fm) === Math.sign(fa)) {
      a = m;
      fa = fm;
    } else {
      b = m;
    }
  }
  return (a + b) / 2;
};

const _best = (g, from, to) => {
  let a = from;
  let b = to;
  for (let i = 0; i < REFINE; i++) {
    const m1 = a + (b - a) / 3;
    const m2 = b - (b - a) / 3;
    if (g(m1) > g(m2)) b = m2;
    else a = m1;
  }
  return (a + b) / 2;
};

const _locateJump = (f, from, to) => {
  let a = from;
  let b = to;
  for (let i = 0; i < LOCATE; i++) {
    const m = (a + b) / 2;
    const fm = f(m);
    if (!_finite(fm)) return m;
    if (Math.abs(fm - f(a)) >= Math.abs(f(b) - fm)) b = m;
    else a = m;
  }
  return (a + b) / 2;
};

const _classify = (f, x, span) => {
  const h = Math.max(Math.abs(x), 1) * 1e-6;
  const [l1, r1, left, right] = [f(x - h), f(x + h), f(x - h / 1000), f(x + h / 1000)];
  if (![l1, r1, left, right].every(_finite)) return { kind: "asymptote" };
  const near = Math.max(Math.abs(left), Math.abs(right));
  if (near > STEEP * span || near > GROWTH * Math.max(Math.abs(l1), Math.abs(r1))) return { kind: "asymptote" };
  const gap = Math.abs(right - left);
  return gap > FLAT * span && gap > Math.abs(r1 - l1) / 2 ? { kind: "jump", left, right } : null;
};

const _score = (g) => (x) => {
  const v = g(x);
  return _finite(v) ? v : -Infinity;
};

const _zeros = (f, xs, ys, run, tol, step) => {
  const out = [];
  let flat = null;
  const push = (item) => {
    const last = out[out.length - 1];
    const x = item.x ?? item.from;
    if (last && Math.abs(x - (last.x ?? last.to)) < step / 2) return;
    out.push(item);
  };
  for (let k = 0; k < run.length; k++) {
    const i = run[k];
    if (ys[i] === 0) {
      flat = flat ? { from: flat.from, to: xs[i] } : { from: xs[i], to: xs[i] };
      continue;
    }
    if (flat) push(flat.from === flat.to ? { x: flat.from } : flat);
    flat = null;
    if (k > 0 && ys[run[k - 1]] !== 0 && Math.sign(ys[run[k - 1]]) !== Math.sign(ys[i])) push({ x: _bisectZero(f, xs[run[k - 1]], xs[i]) });
    else if (k > 0 && k < run.length - 1) {
      const [l, r] = [Math.abs(ys[run[k - 1]]), Math.abs(ys[run[k + 1]])];
      const here = Math.abs(ys[i]);
      if (here < l && here <= r && Math.sign(ys[run[k - 1]]) === Math.sign(ys[run[k + 1]])) {
        const x = _best(_score((t) => -Math.abs(f(t))), xs[run[k - 1]], xs[run[k + 1]]);
        if (Math.abs(f(x)) <= tol) push({ x });
      }
    }
  }
  if (flat) push(flat.from === flat.to ? { x: flat.from } : flat);
  return out;
};

const _turns = (f, xs, ys, run, flat) => {
  const out = [];
  let sign = 0;
  let at = run[0];
  for (let k = 1; k < run.length; k++) {
    const d = ys[run[k]] - ys[run[k - 1]];
    const s = Math.abs(d) <= flat ? 0 : Math.sign(d);
    if (!s) continue;
    if (sign && s !== sign) {
      const kind = sign > 0 ? "max" : "min";
      const g = kind === "max" ? f : (t) => -f(t);
      const x = _best(_score(g), xs[Math.max(run[0], at - 1)], xs[run[k]]);
      out.push({ kind, x, y: f(x) });
    }
    sign = s;
    at = run[k];
  }
  return out;
};

const _table = (f, from, to, step) => {
  const tick = niceStep(to - from, TABLE_TARGET);
  const xs = [from];
  for (let j = Math.ceil(from / tick); j * tick < to - tick / 1e6 && xs.length < MAX_TABLE - 1; j++) if (j * tick - from > tick / 1e6) xs.push(j * tick);
  xs.push(to);
  return xs.map((x) => ({ x, y: valueAt(f, x, step) }));
};

export const study = (fn, from, to) => {
  const { f, xs, ys } = sample(fn, from, to);
  const range = yRange(ys);
  if (!range) return null;
  const step = (to - from) / (SAMPLES - 1);
  const span = Math.max(1, range[1] - range[0]);
  const snap = (x) => (Math.abs(x) < (to - from) * SNAP ? 0 : x);
  const pieces = runs(f, xs, ys, range);
  const zeros = pieces.flatMap((run) => _zeros(f, xs, ys, run, TOUCH * span, step)).map((z) => (z.x === undefined ? z : { x: snap(z.x) }));
  const turns = pieces.flatMap((run) => _turns(f, xs, ys, run, FLAT * span)).map((t) => ({ ...t, x: snap(t.x) }));
  const breaks = [];
  const gaps = [];
  for (let n = 0; n < pieces.length; n++) {
    const first = pieces[n][0];
    const prev = n > 0 ? pieces[n - 1][pieces[n - 1].length - 1] : -1;
    if (prev >= 0 && first === prev + 1) {
      const x = _locateJump(f, xs[prev], xs[first]);
      const found = _classify(f, x, span);
      if (found) breaks.push({ ...found, x: snap(x) });
    } else if (first > 0) {
      gaps.push({ from: prev >= 0 ? xs[prev] : from, to: xs[first] });
    }
  }
  const last = pieces[pieces.length - 1];
  if (last[last.length - 1] < xs.length - 1) gaps.push({ from: xs[last[last.length - 1]], to });
  let lo = -1;
  let hi = -1;
  for (const run of pieces) for (const i of run) {
    if (lo < 0 || ys[i] < ys[lo]) lo = i;
    if (hi < 0 || ys[i] > ys[hi]) hi = i;
  }
  const refine = (i, g) => {
    const run = pieces.find((r) => r.includes(i));
    const k = run.indexOf(i);
    if (k <= 0 || k >= run.length - 1) {
      const next = run.length > 1 ? ys[run[k === 0 ? 1 : k - 1]] : NaN;
      return { x: xs[i], y: ys[i], edge: i > 0 && i < xs.length - 1 && next !== ys[i] };
    }
    const x = _best(_score(g), xs[run[k - 1]], xs[run[k + 1]]);
    return { x: snap(x), y: f(x), edge: false };
  };
  const min = refine(lo, (t) => -f(t));
  const max = refine(hi, f);
  return {
    from,
    to,
    table: _table(f, from, to, step),
    zeros,
    turns,
    breaks,
    gaps,
    min,
    max,
    constant: !breaks.length && !gaps.length && max.y - min.y <= FLAT * Math.max(1, Math.abs(max.y)),
    yAxis: from <= 0 && to >= 0 ? valueAt(f, 0, step) : NaN,
  };
};
