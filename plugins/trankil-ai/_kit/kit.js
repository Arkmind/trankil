export const SLOT_POSITIONS = Object.freeze({
  ABOVE_RESULTS: "above-results",
  BELOW_RESULTS: "below-results",
  FULL_WIDTH_ABOVE_RESULTS: "full-width-above-results",
  ABOVE_SIDEBAR: "above-sidebar",
  BELOW_SIDEBAR: "below-sidebar",
  KNOWLEDGE_PANEL: "knowledge-panel",
  AT_A_GLANCE: "at-a-glance",
});

const DEFAULT_LOCALE = "en-US";
const LOCALE_PATTERN = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const FETCH_TIMEOUT_MS = 8000;

export const esc = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const safeUrl = (value) => {
  try {
    const url = new URL(String(value ?? ""));
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
};

export const tKey = (namespace, key) => `{{ t:${namespace}.${key} }}`;

export const translator = (namespace) => (key) => tKey(namespace, key);

export const makeT = (slot, namespace) => (key, vars, locale) => {
  const full = `${namespace}.${key}`;
  return esc(typeof slot?.t === "function" ? slot.t(full, vars, locale) : full);
};

export const safeLocale = (locale, fallback = DEFAULT_LOCALE) => {
  if (typeof locale !== "string" || !LOCALE_PATTERN.test(locale)) return fallback;
  try {
    return Intl.getCanonicalLocales(locale)[0] || fallback;
  } catch {
    return fallback;
  }
};

// Lower case, no accents, straight apostrophes, single spaces: "Couché de soleil à l’Île" -> "couche de soleil a l'ile".
export const fold = (text) =>
  String(text ?? "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘`´]/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const QUERY_REGIONS = { fr: "FR", en: "GB", de: "DE", es: "ES", it: "IT", nl: "NL", pt: "PT" };

// The locale a card answers in: the query's own language when the widget recognised one (a French search gets a
// French card on an English page), else the page's. Keeps the page's region when it shares the language.
export const queryLocale = (lang, locale) => {
  const page = safeLocale(locale);
  const want = typeof lang === "string" ? lang.toLowerCase() : "";
  if (!/^[a-z]{2}$/.test(want) || page.toLowerCase().split("-")[0] === want) return page;
  return safeLocale(QUERY_REGIONS[want] ? `${want}-${QUERY_REGIONS[want]}` : want, page);
};

// Resolves the card's own {{ t:key }} labels in a given locale, the way degoog does with the page's, so a card can
// answer in the query's language. Keys with variables and keys with no translation are left for degoog.
export const localize = (slot, html, locale) => {
  if (typeof slot?.t !== "function" || typeof html !== "string") return html;
  const blocks = [];
  const kept = html.replace(/<(script|style|code|pre)[\s\S]*?<\/\1>/gi, (match) => {
    blocks.push(match);
    return `\u0000${blocks.length - 1}\u0000`;
  });
  const done = kept.replace(/\{\{\s*t:([^},]+?)\s*\}\}/g, (match, key) => {
    const value = slot.t(key.trim(), undefined, locale);
    return typeof value === "string" && value && value !== key.trim() ? value : match;
  });
  return done.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[Number(i)]);
};

export const formatNumber = (value, locale, options) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return "";
  return new Intl.NumberFormat(safeLocale(locale), options).format(num);
};

export const proxyImage = (context, url) => {
  const clean = safeUrl(url);
  if (!clean || typeof context?.signProxyUrl !== "function") return "";
  return context.signProxyUrl(clean);
};

export const fetchJson = async (context, url, init = {}) => {
  const doFetch = context?.fetch;
  if (typeof doFetch !== "function") throw new Error("context.fetch is missing");
  const res = await doFetch(url, {
    ...init,
    headers: { Accept: "application/json", ...(init.headers || {}) },
    signal: init.signal ?? AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return res.json();
};

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const _attrs = (data = {}) =>
  Object.entries(data)
    .filter(([, v]) => v !== undefined && v !== null && v !== false)
    .map(([k, v]) => (v === true ? ` data-${esc(k)}` : ` data-${esc(k)}="${esc(v)}"`))
    .join("");

export const link = (href, label, className = "") => {
  const url = safeUrl(href);
  const cls = className ? ` class="${esc(className)}"` : "";
  if (!url) return `<span${cls}>${label}</span>`;
  return `<a${cls} href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
};

export const chip = (label, { on = false, href = "", data = {}, button = true } = {}) => {
  const cls = `tk-chip${on ? " tk-on" : ""}`;
  if (href) return link(href, label, cls);
  if (!button) return `<span class="${cls}"${_attrs(data)}>${label}</span>`;
  return `<button type="button" class="${cls}" aria-pressed="${on ? "true" : "false"}"${_attrs(data)}>${label}</button>`;
};

export const source = ({ names = [], action = "", href = "", actionData, actionHtml = "" } = {}) => {
  const list = (Array.isArray(names) ? names : [names]).filter(Boolean).map(esc);
  if (!list.length) return "";
  const right = actionHtml
    ? actionHtml
    : !action
    ? ""
    : href
      ? link(href, action)
      : actionData
        ? `<button type="button" class="tk-src-action"${_attrs(actionData)}>${action}</button>`
        : `<span>${action}</span>`;
  return `<div class="tk-src"><span>${list.join(" · ")}</span>${right}</div>`;
};

export const widget = ({ kind, label = "", body = "", src = "", data = {} }) => {
  const aria = label ? ` aria-label="${label}"` : "";
  return `<section class="tk-w" data-tk="${esc(kind)}"${aria}${_attrs(data)}>${body}${src}</section>`;
};

export const sparkPath = (values, { width = 320, height = 68, pad = 4 } = {}) => {
  const pts = (values || []).map(Number).filter(Number.isFinite);
  if (pts.length < 2) return "";
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const stepX = (width - pad * 2) / (pts.length - 1);
  return pts
    .map((v, i) => {
      const x = pad + i * stepX;
      const y = pad + (1 - (v - min) / span) * (height - pad * 2);
      return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
};

export const sparkline = (values, { width = 320, height = 68, pad = 4, label = "" } = {}) => {
  const d = sparkPath(values, { width, height, pad });
  if (!d) return "";
  const aria = label ? ` role="img" aria-label="${label}"` : ` aria-hidden="true"`;
  return `<svg class="tk-spark" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none"${aria}><path d="${d}"/></svg>`;
};

const AI_REGISTRY = Symbol.for("trankil.ai.tools");
const AI_BASE_CONFIGURE = Symbol.for("trankil.ai.configure");
const AI_TOOL_NAME = /^[a-z][a-z0-9_]{1,39}$/;
const AI_GROUP = /^[a-z][a-z0-9-]{1,29}$/;

const _aiRegistry = () => {
  const found = globalThis[AI_REGISTRY];
  if (found?.version === 1) return found;
  const registry = { version: 1, tools: new Map(), services: new Map() };
  globalThis[AI_REGISTRY] = registry;
  return registry;
};

const _aiOff = (settings) => settings?.disabled === true || settings?.disabled === "true";

const _aiTool = (tool) =>
  Boolean(tool) &&
  AI_TOOL_NAME.test(String(tool.name)) &&
  AI_GROUP.test(String(tool.group)) &&
  typeof tool.description === "string" &&
  typeof tool.run === "function";

export function offerAiTools(slot, { tools = [], services = {} } = {}) {
  const registry = _aiRegistry();
  const owner = { on: true };
  for (const tool of tools) if (_aiTool(tool)) registry.tools.set(tool.name, { ...tool, owner });
  for (const [name, fn] of Object.entries(services)) if (typeof fn === "function") registry.services.set(name, { fn, owner });
  if (!slot || typeof slot !== "object") return;
  if (!Object.hasOwn(slot, AI_BASE_CONFIGURE)) slot[AI_BASE_CONFIGURE] = typeof slot.configure === "function" ? slot.configure : null;
  const base = slot[AI_BASE_CONFIGURE];
  slot.configure = function (settings) {
    owner.on = !_aiOff(settings);
    return base?.call(this, settings);
  };
}

export const aiTools = () => [..._aiRegistry().tools.values()].filter((tool) => tool.owner.on);

export const aiService = (name) => {
  const found = _aiRegistry().services.get(name);
  return found?.owner.on ? found.fn : null;
};
