const CARD = '.tk-w[data-tk="random"]';
const STORE_PREFIX = "trankil-random:";
const SPIN_MS = 450;
const MODES = ["coin", "dice", "number"];

const _memory = new Map();

const _randomBelow = (n) => {
  const limit = 2 ** 32 - (2 ** 32 % n);
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % n;
};

const _randomInt = (min, max) => min + _randomBelow(max - min + 1);

const _bump = (mode) => {
  const key = `${STORE_PREFIX}${mode}`;
  let n = (_memory.get(key) || 0) + 1;
  try {
    n = Number(sessionStorage.getItem(key) || 0) + 1;
    sessionStorage.setItem(key, String(n));
  } catch {}
  _memory.set(key, n);
  return n;
};

const _key = (prefix, name, suffix = "") => `${prefix}${name[0].toUpperCase()}${name.slice(1)}${suffix}`;

const _fmt = (n, card) => new Intl.NumberFormat(card?.dataset.locale || document.documentElement.lang || undefined).format(n);

const _diceLabel = (count, sides, mod) => `${count > 1 ? count : ""}d${sides}${mod ? (mod > 0 ? `+${mod}` : mod) : ""}`;

const _roll = (card) => {
  const strings = card.querySelector(".tk-rnd-main").dataset;
  const mode = card.dataset.mode;
  if (mode === "coin") {
    const face = _randomBelow(2) === 0 ? strings.heads : strings.tails;
    return { face, result: face };
  }
  if (mode === "dice") {
    const count = Number(card.dataset.dice);
    const sides = Number(card.dataset.sides);
    const mod = Number(card.dataset.mod) || 0;
    const rolls = Array.from({ length: count }, () => 1 + _randomBelow(sides));
    const total = rolls.reduce((a, b) => a + b, 0) + mod;
    const parts = rolls.map((r) => _fmt(r, card)).join(" + ") + (mod ? ` ${mod > 0 ? "+" : "−"} ${Math.abs(mod)}` : "");
    return { face: _fmt(total, card), result: count > 1 || mod ? `${_diceLabel(count, sides, mod)} · ${parts}` : _diceLabel(count, sides, mod) };
  }
  const min = Number(card.dataset.min);
  const max = Number(card.dataset.max);
  const value = _randomInt(min, max);
  return { face: _fmt(value, card), result: (strings.between || "{min} – {max}").replace("{min}", _fmt(min, card)).replace("{max}", _fmt(max, card)) };
};

function _draw(card) {
  const strings = card.querySelector(".tk-rnd-main").dataset;
  const mode = MODES.includes(card.dataset.mode) ? card.dataset.mode : "coin";
  const { face, result } = _roll(card);
  const coin = card.querySelector(".tk-rnd-coin");
  coin.querySelector(".tk-rnd-face").textContent = face;
  coin.dataset.size = mode === "coin" ? "" : face.length > 7 ? "s" : face.length > 4 ? "m" : "";
  card.querySelector(".tk-rnd-result").textContent = result;
  card.querySelector(".tk-rnd-say").textContent = face === result ? face : `${face} · ${result}`;
  const n = _bump(mode);
  const tpl = strings[_key("count", mode, n === 1 ? "One" : "Other")] || "{n}";
  card.querySelector(".tk-rnd-count").textContent = tpl.replace("{n}", _fmt(n, card));
  coin.classList.remove("tk-rnd-spin");
  void coin.offsetWidth;
  coin.classList.add("tk-rnd-spin");
  setTimeout(() => coin.classList.remove("tk-rnd-spin"), SPIN_MS);
}

function _setMode(card, mode) {
  if (!MODES.includes(mode)) return;
  card.dataset.mode = mode;
  const strings = card.querySelector(".tk-rnd-main").dataset;
  card.querySelector("[data-rnd-go]").textContent = strings[_key("again", mode)] || "";
  for (const chip of card.querySelectorAll("[data-rnd-mode]")) chip.hidden = chip.dataset.rndMode === mode;
  _draw(card);
}

document.addEventListener("click", (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const card = target?.closest(CARD);
  if (!card) return;
  const chip = target.closest("[data-rnd-mode]");
  if (chip) _setMode(card, chip.dataset.rndMode);
  else if (target.closest("[data-rnd-go]")) _draw(card);
});

function _scan(root) {
  const cards = root instanceof Element && root.matches(CARD) ? [root] : [...(root.querySelectorAll?.(CARD) ?? [])];
  for (const card of cards) {
    if (card.dataset.ready) continue;
    card.dataset.ready = "1";
    _draw(card);
  }
}

new MutationObserver((mutations) => {
  for (const m of mutations) for (const node of m.addedNodes) if (node instanceof Element) _scan(node);
}).observe(document.documentElement, { childList: true, subtree: true });

_scan(document);
