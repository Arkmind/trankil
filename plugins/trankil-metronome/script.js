const CARD = '.tk-w[data-tk="metronome"]';
const TICK_MS = 25;
const AHEAD_S = 0.12;
const START_DELAY_S = 0.06;
const CLICK_S = 0.05;
const PITCH = { accent: 1568, beat: 1047, half: 1319 };
const VOLUME = { accent: 0.6, beat: 0.35, half: 0.45 };
const TAP_RESET_MS = 2000;
const TAP_KEEP = 6;

const _states = new WeakMap();
let _audio = null;

const _state = (card) => {
  let s = _states.get(card);
  if (!s) {
    s = { running: false, timer: 0, next: 0, beat: 0, taps: [], flashes: [] };
    _states.set(card, s);
  }
  return s;
};

const _parts = (card) => ({
  top: card.querySelector(".tk-met-top"),
  bpm: card.querySelector(".tk-met-bpm"),
  mark: card.querySelector(".tk-met-mark"),
  dots: card.querySelector(".tk-met-dots"),
  slider: card.querySelector(".tk-met-slider"),
  go: card.querySelector("[data-met-toggle]"),
  sig: card.querySelector("[data-met-sig]"),
});

const _beats = (card) => Number(String(card.dataset.signature || "4/4").split("/")[0]) || 4;

const _marking = (top, bpm) => {
  for (const pair of String(top.dataset.marks || "").split(",")) {
    const [limit, name] = pair.split(":");
    if (!limit || bpm < Number(limit)) return name;
  }
  return "";
};

const _kind = (card, beat) => {
  if (beat === 0) return "accent";
  const [num, den] = String(card.dataset.signature).split("/").map(Number);
  return den === 8 && num % 3 === 0 && beat % 3 === 0 ? "half" : "beat";
};

function _setBpm(card, value) {
  const { top, bpm, mark, slider } = _parts(card);
  const min = Number(slider.min);
  const max = Number(slider.max);
  const v = Math.min(max, Math.max(min, Math.round(value)));
  card.dataset.bpm = String(v);
  bpm.textContent = String(v);
  mark.textContent = (top.dataset.markTpl || "{marking}").replace("{marking}", _marking(top, v));
  slider.value = String(v);
  slider.style.setProperty("--tk-met-fill", `${(((v - min) / (max - min)) * 100).toFixed(1)}%`);
}

function _lightDot(card, beat) {
  const dots = _parts(card).dots.children;
  for (let i = 0; i < dots.length; i++) dots[i].classList.toggle("tk-on", i === beat);
}

function _drawDots(card) {
  const { dots } = _parts(card);
  dots.replaceChildren(
    ...Array.from({ length: _beats(card) }, (_, i) => {
      const dot = document.createElement("span");
      dot.className = `tk-met-dot${i === 0 ? " tk-on" : ""}`;
      return dot;
    }),
  );
}

function _click(time, kind) {
  const osc = _audio.createOscillator();
  const gain = _audio.createGain();
  osc.frequency.value = PITCH[kind];
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(VOLUME[kind], time + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + CLICK_S);
  osc.connect(gain).connect(_audio.destination);
  osc.start(time);
  osc.stop(time + CLICK_S + 0.01);
}

function _schedule(card) {
  const s = _state(card);
  if (!card.isConnected) {
    _stop(card);
    return;
  }
  const beats = _beats(card);
  const interval = 60 / Number(card.dataset.bpm || 92);
  while (s.next < _audio.currentTime + AHEAD_S) {
    const beat = s.beat % beats;
    _click(s.next, _kind(card, beat));
    s.flashes.push(setTimeout(() => _lightDot(card, beat), Math.max(0, (s.next - _audio.currentTime) * 1000)));
    s.next += interval;
    s.beat = beat + 1;
  }
  if (s.flashes.length > 32) s.flashes.splice(0, s.flashes.length - 32);
}

async function _start(card) {
  const s = _state(card);
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  _audio ??= new Ctx();
  if (_audio.state === "suspended") await _audio.resume();
  s.running = true;
  s.beat = 0;
  s.next = _audio.currentTime + START_DELAY_S;
  clearInterval(s.timer);
  s.timer = setInterval(() => _schedule(card), TICK_MS);
  _schedule(card);
  const { go, top } = _parts(card);
  go.textContent = top.dataset.stop || go.textContent;
  go.setAttribute("aria-pressed", "true");
}

function _stop(card) {
  const s = _state(card);
  s.running = false;
  clearInterval(s.timer);
  for (const id of s.flashes) clearTimeout(id);
  s.flashes = [];
  const { go, top } = _parts(card);
  go.textContent = top.dataset.start || go.textContent;
  go.setAttribute("aria-pressed", "false");
  _lightDot(card, 0);
}

function _cycleSignature(card) {
  const list = String(card.dataset.signatures || "4/4").split(" ");
  const next = list[(list.indexOf(card.dataset.signature) + 1) % list.length];
  card.dataset.signature = next;
  _parts(card).sig.textContent = next.replace("/", " / ");
  _drawDots(card);
  _state(card).beat = 0;
}

function _tap(card) {
  const s = _state(card);
  const now = performance.now();
  if (s.taps.length && now - s.taps[s.taps.length - 1] > TAP_RESET_MS) s.taps = [];
  s.taps.push(now);
  if (s.taps.length > TAP_KEEP) s.taps.shift();
  if (s.taps.length < 2) return;
  const avg = (s.taps[s.taps.length - 1] - s.taps[0]) / (s.taps.length - 1);
  _setBpm(card, 60000 / avg);
}

document.addEventListener("click", (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const card = target?.closest(CARD);
  if (!card) return;
  if (target.closest("[data-met-toggle]")) {
    if (_state(card).running) _stop(card);
    else _start(card).catch((err) => console.debug("[trankil-metronome] audio unavailable", err));
  } else if (target.closest("[data-met-sig]")) _cycleSignature(card);
  else if (target.closest("[data-met-tap]")) _tap(card);
});

document.addEventListener("input", (event) => {
  const slider = event.target instanceof Element ? event.target.closest(`${CARD} .tk-met-slider`) : null;
  if (slider) _setBpm(slider.closest(CARD), Number(slider.value));
});
