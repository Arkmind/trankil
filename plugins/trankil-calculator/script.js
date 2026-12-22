const LIB_URL = `/api/plugin/${__PLUGIN_ID__}/expr.js`;
const CARD = '.tk-w[data-tk="calculator"]';

let _lib = null;

const _loadLib = () => {
  _lib ??= import(LIB_URL).catch((err) => {
    _lib = null;
    throw err;
  });
  return _lib;
};

const _lang = (card) => card.dataset.locale || document.documentElement.lang || undefined;

const _parts = (card) => ({
  input: card.querySelector(".tk-calc-expr"),
  output: card.querySelector(".tk-calc-result"),
});

const _refresh = async (card) => {
  const { input, output } = _parts(card);
  if (!input || !output) return;
  const expr = input.value.trim();
  if (!expr) {
    output.textContent = "0";
    return;
  }
  try {
    const lib = await _loadLib();
    if (input.value.trim() !== expr) return;
    const { value, error } = lib.outcome(expr);
    output.textContent = value !== undefined ? lib.format(value, _lang(card)) : error ? card.dataset.error || "…" : "…";
  } catch (err) {
    console.debug("[trankil-calculator] evaluation unavailable", err);
  }
};

const _insert = (input, text) => {
  const focused = document.activeElement === input;
  const start = focused ? input.selectionStart ?? input.value.length : input.value.length;
  const end = focused ? input.selectionEnd ?? start : start;
  input.value = input.value.slice(0, start) + text + input.value.slice(end);
  if (focused) input.setSelectionRange(start + text.length, start + text.length);
};

const _back = (input) => {
  const focused = document.activeElement === input;
  const end = focused ? input.selectionEnd ?? input.value.length : input.value.length;
  const start = focused ? input.selectionStart ?? end : end;
  const cut = start === end ? Math.max(0, start - 1) : start;
  input.value = input.value.slice(0, cut) + input.value.slice(end);
  if (focused) input.setSelectionRange(cut, cut);
};

const _equals = async (card) => {
  const { input } = _parts(card);
  if (!input?.value.trim()) return;
  try {
    const lib = await _loadLib();
    const value = lib.evaluate(input.value);
    if (value !== null) input.value = lib.machine(value);
  } catch (err) {
    console.debug("[trankil-calculator] evaluation unavailable", err);
  }
  _refresh(card);
};

document.addEventListener("click", (event) => {
  const key = event.target instanceof Element ? event.target.closest(`${CARD} button[data-insert], ${CARD} button[data-act]`) : null;
  if (!key) return;
  const card = key.closest(CARD);
  const { input } = _parts(card);
  if (!input) return;
  const act = key.dataset.act;
  if (act === "eq") {
    _equals(card);
    return;
  }
  if (act === "clear") input.value = "";
  else if (act === "back") _back(input);
  else _insert(input, key.dataset.insert || "");
  _refresh(card);
});

document.addEventListener("input", (event) => {
  const input = event.target instanceof Element ? event.target.closest(`${CARD} .tk-calc-expr`) : null;
  if (input) _refresh(input.closest(CARD));
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  const input = event.target instanceof Element ? event.target.closest(`${CARD} .tk-calc-expr`) : null;
  if (!input) return;
  event.preventDefault();
  _equals(input.closest(CARD));
});
