const CARD = '.tk-w[data-tk="qr"]';
const ENCODER_URL = `/api/plugin/${__PLUGIN_ID__}/qr.js`;
const PNG_MODULE_PX = 10;
const PNG_QUIET = 4;
const WIFI_SIZE = 128;
const RENDER_DELAY_MS = 120;

const _saved = new WeakMap();
const _timers = new WeakMap();
let _encoder = null;

const _loadEncoder = () => {
  _encoder ??= import(ENCODER_URL).catch((err) => {
    _encoder = null;
    throw err;
  });
  return _encoder;
};

const _escWifi = (value) => String(value).replace(/([\\;,":])/g, "\\$1");

const _wifiPayload = ({ ssid, password, security }) =>
  security === "nopass"
    ? `WIFI:T:nopass;S:${_escWifi(ssid)};;`
    : `WIFI:T:${security};S:${_escWifi(ssid)};P:${_escWifi(password)};;`;

const _parts = (card) => ({
  strings: card.querySelector(".tk-qr-main")?.dataset ?? {},
  paper: card.querySelector(".tk-qr-paper"),
  text: card.querySelector(".tk-qr-text"),
  hint: card.querySelector(".tk-qr-hint"),
  download: card.querySelector("[data-qr-download]"),
  toggle: card.querySelector("[data-qr-wifi]"),
  form: card.querySelector(".tk-qr-wifi"),
});

function _init(card) {
  card.dataset.ready = "1";
  const content = card.dataset.content;
  if (!content) return;
  try {
    const { hint, strings } = _parts(card);
    if (new URL(content).origin === location.origin && strings.hintSelf) hint.textContent = strings.hintSelf;
  } catch {}
}

function _scan(root) {
  if (root instanceof Element && root.matches(`${CARD}:not([data-ready])`)) _init(root);
  for (const card of root.querySelectorAll?.(`${CARD}:not([data-ready])`) ?? []) _init(card);
}

function _setPaper(card, svg) {
  const { paper, download } = _parts(card);
  paper.innerHTML = svg;
  paper.toggleAttribute("data-empty", !svg);
  download.disabled = !svg;
}

async function _renderWifi(card) {
  const { text, hint, form, strings } = _parts(card);
  const values = Object.fromEntries(new FormData(form));
  const ssid = String(values.ssid || "");
  if (!ssid) {
    _setPaper(card, "");
    text.textContent = strings.wifiEmpty || "";
    return;
  }
  try {
    const { encodeQr, qrSvg } = await _loadEncoder();
    const code = encodeQr(_wifiPayload({ ssid, password: values.password || "", security: values.security || "WPA" }));
    if (!code) return;
    _setPaper(card, qrSvg(code.modules, { size: WIFI_SIZE }));
    const svg = card.querySelector(".tk-qr-paper svg");
    svg?.setAttribute("role", "img");
    svg?.setAttribute("aria-label", (strings.ariaTpl || "{content}").replace("{content}", ssid));
    text.textContent = (strings.wifiLabel || "{ssid}").replace("{ssid}", ssid);
    hint.textContent = strings.hintWifi || "";
  } catch (err) {
    console.debug("[trankil-qr] encoder unavailable", err);
  }
}

function _toggleWifi(card) {
  const parts = _parts(card);
  const on = parts.form.hidden;
  parts.form.hidden = !on;
  parts.toggle.classList.toggle("tk-on", on);
  parts.toggle.setAttribute("aria-pressed", String(on));
  if (on) {
    if (!_saved.has(card)) {
      _saved.set(card, { paper: parts.paper.innerHTML, text: parts.text.textContent, hint: parts.hint.textContent });
    }
    _renderWifi(card);
    parts.form.querySelector("input")?.focus();
    return;
  }
  const saved = _saved.get(card);
  if (!saved) return;
  _setPaper(card, saved.paper);
  parts.text.textContent = saved.text;
  parts.hint.textContent = saved.hint;
}

function _download(card) {
  const svg = card.querySelector(".tk-qr-paper svg");
  const path = svg?.querySelector("path")?.getAttribute("d");
  const n = Number(svg?.getAttribute("viewBox")?.split(/\s+/)[2]);
  if (!path || !Number.isFinite(n) || n <= 0) return;
  const side = (n + PNG_QUIET * 2) * PNG_MODULE_PX;
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const g = canvas.getContext("2d");
  if (!g) return;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, side, side);
  g.fillStyle = "#1f2b25";
  for (const [, x, y, run] of path.matchAll(/M(\d+) (\d+)h(\d+)/g)) {
    g.fillRect((Number(x) + PNG_QUIET) * PNG_MODULE_PX, (Number(y) + PNG_QUIET) * PNG_MODULE_PX, Number(run) * PNG_MODULE_PX, PNG_MODULE_PX);
  }
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "qr-code.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
}

document.addEventListener("click", (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const card = target?.closest(CARD);
  if (!card) return;
  if (target.closest("[data-qr-download]")) _download(card);
  else if (target.closest("[data-qr-wifi]")) _toggleWifi(card);
});

document.addEventListener("input", (event) => {
  const form = event.target instanceof Element ? event.target.closest(`${CARD} .tk-qr-wifi`) : null;
  if (!form) return;
  const card = form.closest(CARD);
  clearTimeout(_timers.get(card));
  _timers.set(card, setTimeout(() => _renderWifi(card), RENDER_DELAY_MS));
});

document.addEventListener("change", (event) => {
  const form = event.target instanceof Element ? event.target.closest(`${CARD} .tk-qr-wifi`) : null;
  if (form) _renderWifi(form.closest(CARD));
});

document.addEventListener("submit", (event) => {
  if (event.target instanceof Element && event.target.closest(`${CARD} .tk-qr-wifi`)) event.preventDefault();
});

new MutationObserver((mutations) => {
  for (const m of mutations) for (const node of m.addedNodes) if (node instanceof Element) _scan(node);
}).observe(document.documentElement, { childList: true, subtree: true });

_scan(document);
