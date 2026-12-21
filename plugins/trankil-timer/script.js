const CARD = '.tk-w[data-tk="timer"]';
const TICK_MS = 100;
const CHIME = [
  [0, 659.25],
  [0.42, 880],
  [0.84, 987.77],
];

let _ticker = null;
let _audio = null;
let _title = null;

const _lang = (card) => card?.dataset.locale || document.documentElement.lang || undefined;
const _now = () => Date.now();
const _num = (v, fallback = 0) => (Number.isFinite(Number(v)) && v !== "" && v !== undefined ? Number(v) : fallback);
const _fill = (tpl, vars) => String(tpl || "").replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));

const _clock = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
};

const _hhmm = (card, ms) => new Intl.DateTimeFormat(_lang(card), { hour: "2-digit", minute: "2-digit" }).format(new Date(ms));

const _audioCtx = () => {
  if (_audio) return _audio;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  try {
    _audio = Ctx ? new Ctx() : null;
  } catch {
    _audio = null;
  }
  return _audio;
};

const _unlock = (force = false) => {
  if (!force && !document.querySelector(`${CARD}[data-state="running"]`)) return;
  const ctx = _audioCtx();
  if (ctx?.state === "suspended") ctx.resume().catch(() => {});
};

const _chime = () => {
  const ctx = _audioCtx();
  if (!ctx) return;
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  const start = ctx.currentTime + 0.05;
  for (const [offset, freq] of CHIME) {
    const t = start + offset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.16, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 1.5);
  }
};

const _flagTitle = (text) => {
  _title ??= document.title;
  document.title = `${text} · ${_title}`;
};

const _restoreTitle = () => {
  if (_title === null) return;
  document.title = _title;
  _title = null;
};

const _phaseTotal = (card) => {
  const d = card.dataset;
  if (d.mode === "stopwatch") return 0;
  if (d.mode === "pomodoro") return _num(d[d.phase] ?? d.focus, 1500);
  return _num(d.timer, 300);
};

const _remaining = (card) => {
  const d = card.dataset;
  if (d.state === "running") return Math.max(0, _num(d.end) - _now());
  if (d.state === "paused") return _num(d.left);
  if (d.state === "done") return 0;
  return _num(d.total) * 1000;
};

const _elapsed = (card) => {
  const d = card.dataset;
  if (d.state === "running") return _now() - _num(d.since);
  return _num(d.elapsed);
};

const _phaseLabel = (card) => {
  const d = card.dataset;
  if (d.phase === "short") return d.tShort;
  if (d.phase === "long") return d.tLong;
  return _fill(d.tFocus, { n: d.round, rounds: d.rounds });
};

const _sub = (card) => {
  const d = card.dataset;
  if (d.mode === "stopwatch") {
    if (d.state === "running" || (d.state === "paused" && d.started)) {
      return d.state === "paused" ? d.tPaused : _fill(d.tStarted, { time: _hhmm(card, _num(d.started)) });
    }
    return d.tReady;
  }
  const status =
    d.state === "running" ? _fill(d.tRings, { time: _hhmm(card, _num(d.end)) }) : d.state === "paused" ? d.tPaused : d.state === "done" ? d.tDone : "";
  if (d.mode === "pomodoro") return status ? `${_phaseLabel(card)} · ${status}` : _phaseLabel(card);
  return status || d.tReady;
};

const _button = (card) => {
  const d = card.dataset;
  if (d.state === "running") return d.lPause;
  if (d.state === "paused") return d.lResume;
  if (d.state === "done") return d.lRestart;
  return d.lStart;
};

const _render = (card) => {
  const d = card.dataset;
  const time = card.querySelector(".tk-timer-time");
  const sub = card.querySelector(".tk-timer-sub");
  const arc = card.querySelector(".tk-timer-arc");
  const ring = card.querySelector(".tk-timer-ring");
  const btn = card.querySelector('[data-act="toggle"]');
  const circumference = 2 * Math.PI * _num(arc?.getAttribute("r"), 52);
  let fraction;
  let percent;
  if (d.mode === "stopwatch") {
    const ms = _elapsed(card);
    const small = document.createElement("small");
    small.textContent = `.${Math.floor((ms % 1000) / 100)}`;
    time?.replaceChildren(document.createTextNode(_clock(ms / 1000)), small);
    fraction = (ms % 60000) / 60000;
    ring?.setAttribute("aria-label", _fill(d.tAriaSw, { time: _clock(ms / 1000) }));
  } else {
    const total = Math.max(1, _num(d.total) * 1000);
    const rem = _remaining(card);
    if (time) time.textContent = _clock(Math.ceil(rem / 1000));
    fraction = rem / total;
    percent = Math.round((1 - fraction) * 100);
    const mode = d.mode === "pomodoro" ? d.mPomodoro : d.mTimer;
    ring?.setAttribute("aria-label", _fill(d.tAria, { mode, percent }));
  }
  if (arc) {
    arc.setAttribute("stroke-dasharray", `${(fraction * circumference).toFixed(2)} ${circumference.toFixed(2)}`);
    arc.style.opacity = fraction > 0 ? "1" : "0";
  }
  const text = _sub(card);
  if (sub && sub.textContent !== text) sub.textContent = text;
  if (btn && btn.textContent !== _button(card)) btn.textContent = _button(card);
};

const _ensureTicker = () => {
  if (_ticker || !document.querySelector(`${CARD}[data-state="running"]`)) return;
  _ticker = setInterval(_tick, TICK_MS);
};

const _run = (card) => {
  const d = card.dataset;
  const now = _now();
  if (d.mode === "stopwatch") {
    d.since = String(now - _num(d.elapsed));
    if (!d.started) d.started = String(now);
  } else {
    const left = d.state === "paused" ? _num(d.left) : _num(d.total) * 1000;
    d.end = String(now + left);
  }
  d.state = "running";
  _ensureTicker();
  _render(card);
};

const _pause = (card) => {
  const d = card.dataset;
  if (d.mode === "stopwatch") d.elapsed = String(_now() - _num(d.since));
  else d.left = String(Math.max(0, _num(d.end) - _now()));
  d.state = "paused";
  _render(card);
};

const _reset = (card, mode = card.dataset.mode) => {
  const d = card.dataset;
  d.mode = mode;
  d.state = "idle";
  d.phase = "focus";
  d.round = "1";
  for (const key of ["end", "left", "since", "elapsed", "started"]) delete d[key];
  d.total = String(_phaseTotal(card));
  _restoreTitle();
  _render(card);
};

const _advance = (card) => {
  const d = card.dataset;
  const rounds = _num(d.rounds, 4);
  const round = _num(d.round, 1);
  if (d.phase === "focus") {
    d.phase = round % rounds === 0 ? "long" : "short";
  } else {
    d.round = String(d.phase === "long" ? 1 : round + 1);
    d.phase = "focus";
  }
  d.total = String(_phaseTotal(card));
  d.state = "idle";
  _run(card);
};

const _finish = (card) => {
  _chime();
  if (card.dataset.mode === "pomodoro") {
    _advance(card);
    return;
  }
  card.dataset.state = "done";
  card.dataset.left = "0";
  _flagTitle(card.dataset.tDone);
  _render(card);
};

function _tick() {
  const running = document.querySelectorAll(`${CARD}[data-state="running"]`);
  if (!running.length) {
    clearInterval(_ticker);
    _ticker = null;
    return;
  }
  for (const card of running) {
    if (card.dataset.mode !== "stopwatch" && _num(card.dataset.end) <= _now()) _finish(card);
    else _render(card);
  }
}

const _init = (card) => {
  card.dataset.ready = "1";
  if (card.dataset.auto === "1") _run(card);
  else _render(card);
};

const _scan = () => {
  for (const card of document.querySelectorAll(`${CARD}:not([data-ready])`)) _init(card);
};

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const card = event.target.closest(CARD);
  if (!card) return;
  _unlock(true);
  const chip = event.target.closest(".tk-chip[data-mode]");
  if (chip) {
    if (chip.classList.contains("tk-on")) return;
    for (const c of card.querySelectorAll(".tk-chip[data-mode]")) {
      const on = c === chip;
      c.classList.toggle("tk-on", on);
      c.setAttribute("aria-pressed", on ? "true" : "false");
    }
    _reset(card, chip.dataset.mode);
    return;
  }
  const act = event.target.closest("[data-act]")?.dataset.act;
  if (act === "reset") _reset(card);
  else if (act === "toggle") {
    const state = card.dataset.state;
    if (state === "running") _pause(card);
    else if (state === "done") {
      _reset(card);
      _run(card);
    } else _run(card);
  }
});

document.addEventListener("pointerdown", () => _unlock(), { passive: true });
document.addEventListener("keydown", () => _unlock());

const _hasCard = (node) => node.nodeType === 1 && (node.matches(CARD) || node.querySelector(CARD) !== null);

new MutationObserver((records) => {
  if (records.some((r) => [...r.addedNodes].some(_hasCard))) _scan();
}).observe(document.documentElement, { childList: true, subtree: true });

_scan();
