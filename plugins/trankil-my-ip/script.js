const CARD = '.tk-w[data-tk="my-ip"]';
const API = `/api/plugin/${__PLUGIN_ID__}`;
const PINGS = 6;
const DOWN_STEPS = [1, 5, 25];
const UP_STEPS = [1, 5, 10];
const LONG_ENOUGH_MS = 1500;
const MB = 1024 * 1024;

const _now = () => performance.now();

const _mbps = (bytes, ms) => (bytes * 8) / (ms / 1000) / 1e6;

const _fmt = (card, n) => {
  const lang = card?.dataset.locale || document.documentElement.lang || undefined;
  return new Intl.NumberFormat(lang, { maximumFractionDigits: n < 10 ? 1 : 0 }).format(n);
};

const _set = (card, key, text) => {
  const el = card.querySelector(`[data-ip-${key}]`);
  if (el) el.textContent = text;
};

const _ping = async () => {
  const times = [];
  for (let i = 0; i < PINGS; i++) {
    const t0 = _now();
    const res = await fetch(`${API}/ping?n=${i}-${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`ping ${res.status}`);
    times.push(_now() - t0);
  }
  return Math.min(...times.slice(1));
};

const _down = async () => {
  let speed = 0;
  for (const mb of DOWN_STEPS) {
    const t0 = _now();
    const res = await fetch(`${API}/down?mb=${mb}&t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok || !res.body) throw new Error(`down ${res.status}`);
    const reader = res.body.getReader();
    let bytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
    }
    const ms = _now() - t0;
    speed = _mbps(bytes, ms);
    if (ms > LONG_ENOUGH_MS) break;
  }
  return speed;
};

const _payload = (mb) => {
  const data = new Uint8Array(mb * MB);
  for (let i = 0; i < data.length; i += 65536) crypto.getRandomValues(data.subarray(i, i + 65536));
  return data;
};

const _up = async () => {
  let speed = 0;
  for (const mb of UP_STEPS) {
    const body = _payload(mb);
    const t0 = _now();
    const res = await fetch(`${API}/up?t=${Date.now()}`, { method: "POST", body, cache: "no-store", headers: { "Content-Type": "application/octet-stream" } });
    if (!res.ok) throw new Error(`up ${res.status}`);
    await res.json();
    const ms = _now() - t0;
    speed = _mbps(body.byteLength, ms);
    if (ms > LONG_ENOUGH_MS) break;
  }
  return speed;
};

async function _run(card, button) {
  if (card.dataset.running) return;
  card.dataset.running = "1";
  card.setAttribute("aria-busy", "true");
  button.textContent = button.dataset.labelRunning;
  button.disabled = true;
  for (const key of ["down", "up", "ping"]) _set(card, key, "…");
  try {
    _set(card, "ping", _fmt(card, await _ping()));
    _set(card, "down", _fmt(card, await _down()));
    _set(card, "up", _fmt(card, await _up()));
    button.textContent = button.dataset.labelAgain;
  } catch (err) {
    console.debug("[trankil-my-ip] speed test failed", err);
    for (const key of ["down", "up", "ping"]) {
      const el = card.querySelector(`[data-ip-${key}]`);
      if (el?.textContent === "…") el.textContent = "–";
    }
    button.textContent = button.dataset.labelFailed;
  } finally {
    delete card.dataset.running;
    card.removeAttribute("aria-busy");
    button.disabled = false;
  }
}

document.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest(`${CARD} [data-tk-speed]`) : null;
  if (button) _run(button.closest(CARD), button);
});

function _autorun(root) {
  const buttons = root.querySelectorAll ? root.querySelectorAll(`${CARD} [data-tk-speed][data-autorun]`) : [];
  for (const button of buttons) {
    button.removeAttribute("data-autorun");
    _run(button.closest(CARD), button);
  }
}

new MutationObserver((records) => {
  for (const record of records) for (const node of record.addedNodes) if (node instanceof Element) _autorun(node);
}).observe(document.documentElement, { childList: true, subtree: true });

_autorun(document);
