const CARD = '.tk-w[data-tk="plot"]';
const SVG = `${CARD} .tk-plot`;
const LIB_URL = `/api/plugin/${__PLUGIN_ID__}/plot.js`;
const ZOOM_PER_PIXEL = 0.0015;
const LINE_PX = 16;
const KEY_PAN = 0.1;
const KEY_ZOOM = 1.25;
const VIEW_WIDTH = 360;
const PAD = 10;
const PLOT_WIDTH = VIEW_WIDTH - PAD * 2;

const _states = new WeakMap();
let _lib = null;

const _load = () => {
  _lib ??= import(LIB_URL).catch((err) => {
    _lib = null;
    throw err;
  });
  return _lib;
};

const _state = (card) => {
  let s = _states.get(card);
  if (!s) {
    const from = Number(card.dataset.from);
    const to = Number(card.dataset.to);
    s = { from, to, home: [from, to], drag: null, wanted: null, pending: null, frame: 0 };
    _states.set(card, s);
  }
  return s;
};

function _paint(card) {
  const s = _state(card);
  s.frame = 0;
  if (!s.pending || !s.lib) return;
  const [from, to] = s.pending;
  s.pending = null;
  let inner = null;
  try {
    inner = s.lib.renderInner(card.dataset.expr, from, to, card.dataset.decimal === ",");
  } catch (err) {
    console.debug("[trankil-plot] render failed", err);
  }
  if (!inner) return;
  s.from = from;
  s.to = to;
  const svg = card.querySelector(".tk-plot");
  svg.innerHTML = inner;
  const label = svg.dataset.ariaTpl;
  const comma = card.dataset.decimal === ",";
  if (label) svg.setAttribute("aria-label", label.replace("{from}", s.lib.fmt(from, comma)).replace("{to}", s.lib.fmt(to, comma)));
  const range = card.querySelector(".tk-plot-range");
  if (range) range.textContent = s.lib.rangeText(from, to, comma);
}

async function _show(card, from, to) {
  const s = _state(card);
  const wanted = [from, to];
  s.wanted = wanted;
  try {
    s.lib ??= await _load();
  } catch (err) {
    console.debug("[trankil-plot] library unavailable", err);
    if (s.wanted === wanted) s.wanted = null;
    return;
  }
  if (s.wanted !== wanted) return;
  s.wanted = null;
  if (!s.lib.validRange(from, to)) return;
  s.pending = wanted;
  if (!s.frame) s.frame = requestAnimationFrame(() => _paint(card));
}

const _viewX = (svg, clientX) => {
  const rect = svg.getBoundingClientRect();
  return ((clientX - rect.left) / rect.width) * VIEW_WIDTH;
};

const _current = (card) => {
  const s = _state(card);
  return s.wanted ?? s.pending ?? [s.from, s.to];
};

const _zoom = (card, factor, anchorFrac = 0.5) => {
  const [from, to] = _current(card);
  const anchor = from + anchorFrac * (to - from);
  _show(card, anchor - (anchor - from) * factor, anchor + (to - anchor) * factor);
};

const _pan = (card, frac) => {
  const [from, to] = _current(card);
  const d = (to - from) * frac;
  _show(card, from + d, to + d);
};

const _svgFrom = (event) => (event.target instanceof Element ? event.target.closest(SVG) : null);

document.addEventListener("pointerdown", (event) => {
  const svg = _svgFrom(event);
  if (!svg || event.button !== 0) return;
  const card = svg.closest(CARD);
  const s = _state(card);
  _load().catch(() => {});
  s.drag = { id: event.pointerId, x: event.clientX, from: s.from, to: s.to, width: svg.getBoundingClientRect().width };
  svg.setPointerCapture?.(event.pointerId);
  card.dataset.dragging = "";
});

document.addEventListener("pointermove", (event) => {
  const svg = _svgFrom(event);
  if (!svg) return;
  const card = svg.closest(CARD);
  const drag = _state(card).drag;
  if (!drag || drag.id !== event.pointerId) return;
  const span = drag.to - drag.from;
  const shift = (((event.clientX - drag.x) / drag.width) * VIEW_WIDTH / PLOT_WIDTH) * span;
  _show(card, drag.from - shift, drag.to - shift);
});

function _endDrag(event) {
  const svg = _svgFrom(event);
  if (!svg) return;
  const card = svg.closest(CARD);
  _state(card).drag = null;
  delete card.dataset.dragging;
}

function _warm(event) {
  if (_svgFrom(event)) _load().catch(() => {});
}

document.addEventListener("pointerover", _warm);
document.addEventListener("focusin", _warm);
document.addEventListener("pointerup", _endDrag);
document.addEventListener("pointercancel", _endDrag);

document.addEventListener(
  "wheel",
  (event) => {
    const svg = _svgFrom(event);
    if (!svg) return;
    event.preventDefault();
    const card = svg.closest(CARD);
    const delta = event.deltaMode === 1 ? event.deltaY * LINE_PX : event.deltaY;
    const x = _viewX(svg, event.clientX);
    const frac = Number.isFinite(x) ? Math.min(1, Math.max(0, (x - PAD) / PLOT_WIDTH)) : 0.5;
    _zoom(card, Math.exp(delta * ZOOM_PER_PIXEL), frac);
  },
  { passive: false },
);

document.addEventListener("dblclick", (event) => {
  const svg = _svgFrom(event);
  if (!svg) return;
  const card = svg.closest(CARD);
  const [from, to] = _state(card).home;
  _show(card, from, to);
});

document.addEventListener("keydown", (event) => {
  const svg = _svgFrom(event);
  if (!svg || event.altKey || event.ctrlKey || event.metaKey) return;
  const card = svg.closest(CARD);
  const actions = {
    ArrowLeft: () => _pan(card, -KEY_PAN),
    ArrowRight: () => _pan(card, KEY_PAN),
    "+": () => _zoom(card, 1 / KEY_ZOOM),
    "=": () => _zoom(card, 1 / KEY_ZOOM),
    "-": () => _zoom(card, KEY_ZOOM),
    0: () => _show(card, ..._state(card).home),
  };
  const run = actions[event.key];
  if (!run) return;
  event.preventDefault();
  run();
});
