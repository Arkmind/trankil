const CARD = '.tk-w[data-tk="countdown"]';
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MAX_SEGMENTS = 12;
const COPIED_MS = 2000;

let _timer = null;

const _lang = (card) => card?.dataset.locale || document.documentElement.lang || undefined;

const _target = (card) => {
  const match = String(card.dataset.target || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? { y: +match[1], m: +match[2], d: +match[3] } : null;
};

const _segments = (days) => {
  const n = Math.min(Math.max(Math.abs(days), 1), MAX_SEGMENTS);
  if (n === 1) return ["day"];
  const ends = days > 0 ? ["now", "day"] : ["day", "now"];
  return [ends[0], ...Array(n - 2).fill(""), ends[1]];
};

function _update(card, now = new Date()) {
  const t = _target(card);
  if (!t) return;
  const days = Math.round((Date.UTC(t.y, t.m - 1, t.d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / DAY_MS);
  const hours = Math.floor(Math.abs(new Date(t.y, t.m - 1, t.d).getTime() - now.getTime()) / HOUR_MS);
  const nf = new Intl.NumberFormat(_lang(card));
  const num = card.querySelector(".tk-cd-num");
  if (num) {
    num.textContent = nf.format(Math.abs(days));
    num.hidden = days === 0;
  }
  const label = card.querySelector(".tk-cd-label");
  if (label) {
    const key = days === 0 ? "today" : days > 0 ? (days === 1 ? "one" : "many") : days === -1 ? "agoOne" : "agoMany";
    if (label.dataset[key]) label.textContent = label.dataset[key];
  }
  const bar = card.querySelector(".tk-cd-bar");
  if (bar) {
    bar.replaceChildren(
      ..._segments(days).map((s) => {
        const span = document.createElement("span");
        if (s) span.className = `tk-cd-${s}`;
        return span;
      }),
    );
  }
  const hoursEl = card.querySelector(".tk-cd-hours");
  if (hoursEl) {
    const tpl = hours === 1 ? hoursEl.dataset.one : hoursEl.dataset.many;
    if (tpl) hoursEl.textContent = `${tpl.replace("{n}", nf.format(hours))} `;
    hoursEl.hidden = days === 0;
  }
}

function _schedule() {
  if (_timer) return;
  _timer = setInterval(() => {
    const cards = document.querySelectorAll(CARD);
    if (!cards.length) {
      clearInterval(_timer);
      _timer = null;
      return;
    }
    const now = new Date();
    for (const card of cards) _update(card, now);
  }, 60000);
}

function _scan() {
  for (const card of document.querySelectorAll(`${CARD}:not([data-ready])`)) {
    card.dataset.ready = "1";
    _update(card);
    _schedule();
  }
}

async function _share(button) {
  const url = location.href;
  const title = button.dataset.title || document.title;
  try {
    if (typeof navigator.share === "function") {
      await navigator.share({ title, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    const label = button.textContent;
    button.textContent = button.dataset.copied || label;
    setTimeout(() => {
      button.textContent = label;
    }, COPIED_MS);
  } catch (err) {
    if (err?.name !== "AbortError") console.debug("[trankil-countdown] share failed", err);
  }
}

document.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest(`${CARD} .tk-cd-share`) : null;
  if (button) _share(button);
});

new MutationObserver(_scan).observe(document.documentElement, { childList: true, subtree: true });
_scan();
