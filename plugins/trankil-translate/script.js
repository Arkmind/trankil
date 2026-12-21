const API = `/api/plugin/${__PLUGIN_ID__}/translate`;
const CARD = '.tk-w[data-tk="translate"]';

const _el = (card, role) => card.querySelector(`[data-role="${role}"]`);

const _select = (card, role, value) => {
  const select = _el(card, role);
  if (!select || !value) return;
  if (![...select.options].some((o) => o.value === value)) select.add(new Option(value, value));
  select.value = value;
};

const _restore = (card) => {
  _select(card, "source", card.dataset.source);
  _select(card, "target", card.dataset.target);
};

// A card the server rendered while LibreTranslate was slow: its translation is still to come.
const _settle = (card, ok) => {
  if (!("pending" in card.dataset)) return;
  delete card.dataset.pending;
  const result = _el(card, "result");
  result?.classList.remove("tk-tr-wait");
  if (!ok && result) result.textContent = card.dataset.failed || "";
};

const _run = async (card, q, source, target, alt = "") => {
  if (card.getAttribute("aria-busy") === "true") return _restore(card);
  if (!q || !target) {
    _restore(card);
    return _settle(card, false);
  }
  card.setAttribute("aria-busy", "true");
  let ok = false;
  try {
    const params = new URLSearchParams({ q, source, target });
    if (alt) params.set("alt", alt);
    const res = await fetch(`${API}?${params}`, { cache: "no-store" });
    const data = res.ok ? await res.json() : null;
    if (!data?.ok) return _restore(card);
    const text = _el(card, "text");
    const result = _el(card, "result");
    const from = data.source && data.source !== "auto" ? data.source : source;
    const to = data.target || target;
    text.textContent = q;
    if (from && from !== "auto") text.lang = from;
    result.textContent = data.text;
    result.lang = to;
    card.dataset.q = q;
    card.dataset.source = from;
    card.dataset.target = to;
    ok = true;
    _restore(card);
    card.querySelector(".tk-tr-also")?.setAttribute("hidden", "");
  } catch (err) {
    console.debug("[trankil-translate] request failed", err);
    _restore(card);
  } finally {
    card.removeAttribute("aria-busy");
    _settle(card, ok);
  }
};

const _swap = (card) => {
  const result = _el(card, "result");
  const text = _el(card, "text");
  const source = _el(card, "source")?.value;
  const from = source && source !== "auto" ? source : text?.lang;
  if (!from) return;
  _run(card, result?.textContent.trim() || "", card.dataset.target, from);
};

const _listen = (card, button) => {
  const synth = window.speechSynthesis;
  const result = _el(card, "result");
  if (!synth || typeof SpeechSynthesisUtterance !== "function" || !result) return;
  const utterance = new SpeechSynthesisUtterance(result.textContent.trim());
  if (result.lang) utterance.lang = result.lang;
  const done = () => button.setAttribute("aria-pressed", "false");
  utterance.onend = done;
  utterance.onerror = done;
  synth.cancel();
  button.setAttribute("aria-pressed", "true");
  synth.speak(utterance);
};

document.addEventListener("click", (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const card = target?.closest(CARD);
  if (!card) return;
  if (target.closest("[data-swap]")) _swap(card);
  const listen = target.closest("[data-listen]");
  if (listen) _listen(card, listen);
});

document.addEventListener("change", (event) => {
  const select = event.target instanceof Element ? event.target.closest(`${CARD} select[data-role]`) : null;
  if (!select) return;
  const card = select.closest(CARD);
  _run(card, card.dataset.q || "", _el(card, "source")?.value || "auto", _el(card, "target")?.value || "");
});

const _fill = () => {
  for (const card of document.querySelectorAll(`${CARD}[data-pending]:not([aria-busy])`)) {
    _run(card, card.dataset.q || "", card.dataset.source || "auto", card.dataset.target || "", card.dataset.alt || "");
  }
};

new MutationObserver(_fill).observe(document.documentElement, { childList: true, subtree: true });
_fill();
