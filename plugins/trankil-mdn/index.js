import { SLOT_POSITIONS, esc, fetchJson, localize, offerAiTools, queryLocale, source, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { extractDoc } from "./lib/doc.js";
import { matches, parseQuery } from "./lib/query.js";

export { parseQuery };

const NS = "trankil-mdn-slot";
const KIND = "mdn";
const MDN = "https://developer.mozilla.org";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const SEARCH_SIZE = "10";
const LOCALIZED = new Set(["de", "es", "fr", "ja", "ko", "ru"]);
const DOC_PATH = /^\/[A-Za-z]{2}(?:-[A-Za-z]{2})?\/docs\/[\w\-.:/%()~*@]+$/;
const IDENTIFIER = /^[\w$]+(?:\.[\w$]+)*(?:\(\))?$/;

let _cache = null;

export const mdnLocale = (locale) => {
  const l = String(locale || "").toLowerCase();
  if (l.startsWith("pt")) return "pt-BR";
  if (l.startsWith("zh")) return /-(tw|hk|mo|hant)/.test(l) ? "zh-TW" : "zh-CN";
  const base = l.split("-")[0];
  return LOCALIZED.has(base) ? base : "en-US";
};

const _validPath = (p) => DOC_PATH.test(p) && !p.includes("..");

const _find = async (context, parsed, locale) => {
  const params = new URLSearchParams({ q: parsed.q, locale, size: SEARCH_SIZE });
  const data = await fetchJson(context, `${MDN}/api/v1/search?${params}`);
  const docs = Array.isArray(data?.documents) ? data.documents : [];
  return docs.find((d) => _validPath(String(d?.mdn_url || "")) && matches(parsed, d.slug)) || null;
};

const _load = async (context, parsed, locale) => {
  const lang = mdnLocale(locale);
  const key = `${lang}:${parsed.kind}:${parsed.q.toLowerCase()}`;
  const cached = await _cache?.get(key);
  if (cached) return cached.missing ? null : cached;
  let hit = await _find(context, parsed, lang);
  if (!hit && lang !== "en-US") hit = await _find(context, parsed, "en-US");
  if (!hit) {
    await _cache?.set(key, { missing: true });
    return null;
  }
  const data = await fetchJson(context, `${MDN}${hit.mdn_url}/index.json`);
  const doc = extractDoc(data?.doc);
  if (!doc.title) return null;
  const out = { ...doc, path: _validPath(doc.path) ? doc.path : hit.mdn_url };
  await _cache?.set(key, out);
  return out;
};

const _text = (s) => esc(s).replace(/\{\{/g, "{&#123;");

const _badge = (baseline) => {
  if (baseline === "high") return `<span class="tk-tag">${tKey(NS, "baselineHigh")}</span>`;
  if (baseline === "low") return `<span class="tk-tag">${tKey(NS, "baselineLow")}</span>`;
  if (baseline === "limited") return `<span class="tk-tag tk-warm">${tKey(NS, "limited")}</span>`;
  return "";
};

export const renderDoc = (slot, doc) => {
  const url = `${MDN}${doc.path}`;
  const mono = IDENTIFIER.test(doc.title) ? " tk-mono" : "";
  const body = `<div class="tk-row tk-mdn-head"><h2 class="tk-h tk-mdn-title${mono}"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${_text(doc.title)}</a></h2>${_badge(doc.baseline)}</div>
${doc.summary ? `<p class="tk-p">${_text(doc.summary)}</p>` : ""}
${doc.code ? `<pre class="tk-code"><code>${esc(doc.code)}</code></pre>` : ""}`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    body,
    src: source({
      names: [tKey(NS, "source"), "CC BY-SA 2.5"],
      action: doc.compat ? tKey(NS, "support") : tKey(NS, "read"),
      href: doc.compat ? `${url}#browser_compatibility` : url,
    }),
  });
};

export const slot = {
  name: "Trankil · MDN",
  description: "MDN Web Docs reference for JavaScript and Web API identifiers, with Baseline support.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  init(ctx) {
    _cache = ctx.useCache?.(`ext:${ctx.pluginId || "trankil-mdn"}:docs`, CACHE_TTL_MS) ?? null;
    offerAiTools(slot, { tools: toolsFor(slot, { fetch: ctx.fetch, load: _load }) });
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      const doc = await _load(context, parsed, locale);
      return { html: doc ? localize(this, renderDoc(this, doc), locale) : "" };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
