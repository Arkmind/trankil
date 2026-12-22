const CARD = '.tk-w[data-tk="password"]';
const WORDS_URL = `/api/plugin/${__PLUGIN_ID__}/words`;
const LENGTHS = {
  passphrase: { min: 3, max: 10 },
  random: { min: 8, max: 64 },
  pin: { min: 4, max: 12 },
};
const BAR_FULL_BITS = 104;
const COPIED_MS = 1600;
const SEPARATOR = "-";
const MAX_TRIES = 50;

let _words = null;
let _list = null;
const _timers = new WeakMap();
const _tokens = new WeakMap();

const _key = (prefix, name, suffix = "") => `${prefix}${name[0].toUpperCase()}${name.slice(1)}${suffix}`;

const _loadWords = () => {
  _words ??= fetch(WORDS_URL, { credentials: "same-origin" })
    .then((res) => (res.ok ? res.text() : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then((text) => (_list = text.split("\n").map((w) => w.trim()).filter(Boolean)))
    .catch((err) => {
      _words = null;
      throw err;
    });
  return _words;
};

const _randomIndex = (n) => {
  const limit = 2 ** 32 - (2 ** 32 % n);
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % n;
};

const _pick = (pool, length) => Array.from({ length }, () => pool[_randomIndex(pool.length)]).join("");

const _randomPassword = (classes, length) => {
  const pool = classes.join("");
  for (let i = 0; i < MAX_TRIES; i++) {
    const out = _pick(pool, length);
    if (classes.every((set) => [...out].some((ch) => set.includes(ch)))) return out;
  }
  return _pick(pool, length);
};

const _plural = (meta, mode, n) => {
  const rule = new Intl.PluralRules(meta.closest("[data-locale]")?.dataset.locale || document.documentElement.lang || undefined).select(n);
  const tpl = meta.dataset[_key("unit", mode, rule === "one" ? "One" : "Other")];
  return (tpl || "{n}").replace("{n}", String(n));
};

const _strength = (bits) => (bits < 45 ? "weak" : bits < 60 ? "fair" : bits < 80 ? "strong" : "great");

const _parts = (card) => ({
  value: card.querySelector(".tk-pw-value"),
  copy: card.querySelector("[data-pw-copy]"),
  meta: card.querySelector(".tk-pw-meta"),
  count: card.querySelector(".tk-pw-count"),
  strength: card.querySelector(".tk-pw-strength"),
  bar: card.querySelector(".tk-pw-bar"),
});

const _length = (meta, mode) => Number(meta.dataset[_key("len", mode)]);

function _showMeta(card, mode, length, poolSize) {
  const { meta, count, strength, bar } = _parts(card);
  const bits = length * Math.log2(poolSize);
  const level = _strength(bits);
  const label = meta.dataset[_key("strength", level)] || level;
  count.textContent = _plural(meta, mode, length);
  strength.textContent = (meta.dataset.bits || "{strength} · {bits}").replace("{strength}", label).replace("{bits}", String(Math.floor(bits)));
  bar.dataset.strength = level;
  bar.firstElementChild.style.width = `${Math.min(100, Math.round((bits / BAR_FULL_BITS) * 100))}%`;
  for (const step of card.querySelectorAll("[data-pw-step]")) {
    const dir = Number(step.dataset.pwStep);
    step.disabled = dir < 0 ? length <= LENGTHS[mode].min : length >= LENGTHS[mode].max;
  }
}

async function _generate(card) {
  const { value, copy, meta } = _parts(card);
  const mode = card.dataset.mode in LENGTHS ? card.dataset.mode : "passphrase";
  const length = _length(meta, mode);
  const classes = String(card.dataset.pool || "").split(" ").filter(Boolean);
  const token = (_tokens.get(card) || 0) + 1;
  _tokens.set(card, token);
  let out = "";
  let poolSize = 1;
  if (mode === "passphrase") {
    if (!_list) {
      value.textContent = "…";
      copy.disabled = true;
    }
    let words;
    try {
      words = await _loadWords();
    } catch (err) {
      console.debug("[trankil-password] wordlist unavailable", err);
      return;
    }
    if (token !== _tokens.get(card)) return;
    out = Array.from({ length }, () => words[_randomIndex(words.length)]).join(SEPARATOR);
    poolSize = words.length;
  } else if (mode === "pin") {
    out = _pick("0123456789", length);
    poolSize = 10;
  } else {
    out = _randomPassword(classes, length);
    poolSize = classes.join("").length;
  }
  value.textContent = out;
  copy.disabled = false;
  _showMeta(card, mode, length, poolSize);
}

function _setMode(card, mode) {
  card.dataset.mode = mode;
  for (const chip of card.querySelectorAll("[data-pw-mode]")) {
    const on = chip.dataset.pwMode === mode;
    chip.classList.toggle("tk-on", on);
    chip.setAttribute("aria-pressed", String(on));
  }
  _generate(card);
}

function _step(card, dir) {
  const { meta } = _parts(card);
  const mode = card.dataset.mode;
  const { min, max } = LENGTHS[mode];
  meta.dataset[_key("len", mode)] = String(Math.min(max, Math.max(min, _length(meta, mode) + dir)));
  _generate(card);
}

async function _copy(card) {
  const { value, copy } = _parts(card);
  if (copy.disabled || !navigator.clipboard) return;
  try {
    await navigator.clipboard.writeText(value.textContent);
  } catch (err) {
    console.debug("[trankil-password] copy failed", err);
    return;
  }
  copy.dataset.label ??= copy.getAttribute("aria-label") || "";
  copy.classList.add("tk-on");
  copy.setAttribute("aria-label", copy.dataset.done || copy.dataset.label);
  clearTimeout(_timers.get(copy));
  _timers.set(
    copy,
    setTimeout(() => {
      copy.classList.remove("tk-on");
      copy.setAttribute("aria-label", copy.dataset.label);
    }, COPIED_MS),
  );
}

document.addEventListener("click", (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const card = target?.closest(CARD);
  if (!card) return;
  const mode = target.closest("[data-pw-mode]");
  const step = target.closest("[data-pw-step]");
  if (mode) _setMode(card, mode.dataset.pwMode);
  else if (step) _step(card, Number(step.dataset.pwStep));
  else if (target.closest("[data-pw-new]")) _generate(card);
  else if (target.closest("[data-pw-copy]")) _copy(card);
});

function _scan(root) {
  const cards = root instanceof Element && root.matches(CARD) ? [root] : [...(root.querySelectorAll?.(CARD) ?? [])];
  for (const card of cards) {
    if (card.dataset.ready) continue;
    card.dataset.ready = "1";
    _generate(card);
  }
}

new MutationObserver((mutations) => {
  for (const m of mutations) for (const node of m.addedNodes) if (node instanceof Element) _scan(node);
}).observe(document.documentElement, { childList: true, subtree: true });

_scan(document);
