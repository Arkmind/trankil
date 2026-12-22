import { SLOT_POSITIONS, esc, fetchJson, json, link, localize, makeT, offerAiTools, queryLocale, safeUrl, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { htmlToText } from "./lib/text.js";
import { parseQuery } from "./lib/query.js";

const NS = "trankil-translate-slot";
const KIND = "translate";
const WIKI = "https://en.wiktionary.org/wiki/";
const WIKTIONARY_API = "https://en.wiktionary.org/api/rest_v1/page/definition/";
const WIKI_HEADERS = { "Api-User-Agent": "Trankil degoog widget" };
const LANG_TTL_MS = 24 * 60 * 60 * 1000;
const CODE_PATTERN = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;
const MAX_ROUTE_TEXT = 500;
const MAX_ALSO = 5;
const MAX_GLOSS = 40;
const SHORT_WORDS = 3;
// A cold LibreTranslate (first use of a language pair, a restarted worker) can take seconds. Past SLOW_MS the card
// shows anyway and the browser finishes the translation through the plugin's route, which may wait ROUTE_TIMEOUT_MS.
export const timing = { slowMs: 3000, routeTimeoutMs: 20000, glossMs: 1200 };
const SLOW = Symbol("slow");
// Below this detection confidence (LibreTranslate says 45 for "calme", 90 to 100 for clear words) the guess is a
// coin toss: a visitor whose language isn't English most likely typed a word of their own language.
const UNSURE_CONFIDENCE = 50;
const FORM_OF = /^(?:inflection|plural|feminine|masculine|singular|past|present|alternative|obsolete|archaic|form|misspelling|abbreviation|apocopic|diminutive)\b.*\bof\b/i;

let _url = "";
let _apiKey = "";
let _fallback = "";
let _routeFetch = null;
let _langCache = null;

const _settings = (settings = {}) => {
  _url = (safeUrl(String(settings.url || "").trim()) || "").replace(/\/+$/, "");
  _apiKey = String(settings.apiKey || "").trim();
  const fallback = String(settings.fallbackLanguage || "").trim().toLowerCase();
  _fallback = CODE_PATTERN.test(fallback) ? fallback : "";
};

const _languages = async (context) => {
  const cached = await _langCache?.get(_url);
  if (cached) return cached;
  const data = await fetchJson(context, `${_url}/languages`);
  const list = (Array.isArray(data) ? data : [])
    .filter((l) => typeof l?.code === "string" && CODE_PATTERN.test(l.code))
    .map((l) => ({ code: l.code, name: String(l.name || l.code) }));
  if (!list.length) throw new Error("LibreTranslate returned no languages");
  await _langCache?.set(_url, list);
  return list;
};

const _translate = async (context, q, source, target, alternatives = 0, signal = undefined) => {
  const body = { q, source, target, format: "text", ...(alternatives ? { alternatives } : {}), ...(_apiKey ? { api_key: _apiKey } : {}) };
  const data = await fetchJson(context, `${_url}/translate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  });
  const text = typeof data?.translatedText === "string" ? data.translatedText.trim() : "";
  const detected = typeof data?.detectedLanguage?.language === "string" ? data.detectedLanguage.language : "";
  const confidence = Number(data?.detectedLanguage?.confidence);
  const alts = (Array.isArray(data?.alternatives) ? data.alternatives : []).filter((a) => typeof a === "string");
  return {
    text,
    detected: CODE_PATTERN.test(detected) ? detected : "",
    confidence: Number.isFinite(confidence) ? confidence : null,
    alternatives: alts,
  };
};

// The text's language after an "auto" translation into the visitor's language `own`: LibreTranslate's guess,
// unless that guess is unsure and the visitor's language isn't English, then the visitor's language.
const _sourceOf = (result, own) =>
  result.detected && result.detected !== own && own !== "en" && result.confidence !== null && result.confidence < UNSURE_CONFIDENCE
    ? own
    : result.detected;

const _glosses = async (context, text) => {
  const title = text.toLowerCase().replace(/ /g, "_");
  const data = await fetchJson(context, `${WIKTIONARY_API}${encodeURIComponent(title)}`, { headers: WIKI_HEADERS });
  return { title, data };
};

const _wiktionaryAlso = (wiki, lang) => {
  const parts = Array.isArray(wiki?.data?.[lang?.split("-")[0]]) ? wiki.data[lang.split("-")[0]] : [];
  const out = [];
  for (const part of parts.slice(0, 2)) {
    for (const def of part?.definitions || []) {
      const text = htmlToText(def?.definition).replace(/\([^)]*\)/g, " ");
      if (!text || FORM_OF.test(text)) continue;
      for (const piece of text.split(/[,;]/)) {
        const gloss = piece.replace(/\s+/g, " ").replace(/[.]$/, "").trim();
        if (gloss && gloss.length <= MAX_GLOSS) out.push(gloss);
      }
    }
  }
  return { list: out, language: String(parts[0]?.language || "") };
};

const _words = (text) => text.trim().split(/\s+/).length;

const _within = (promise, ms) => {
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};

const _also = (translation, original, candidates) => {
  const seen = new Set(
    [translation, original, ...translation.split(/[,;]/)].map((s) => s.trim().toLowerCase()).filter(Boolean),
  );
  const out = [];
  for (const c of candidates) {
    const key = c.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(c.trim());
    if (out.length >= MAX_ALSO) break;
  }
  return out;
};

const _displayName = (code, locale, fallback) => {
  let name = "";
  try {
    name = new Intl.DisplayNames(locale, { type: "language", fallback: "none" }).of(code) || "";
  } catch {
    name = "";
  }
  const shown = name || fallback || code;
  return shown.charAt(0).toLocaleUpperCase(locale) + shown.slice(1);
};

const _options = (langs, selected, locale, extra = []) => {
  const map = new Map((langs || []).map((l) => [l.code, l.name]));
  if (selected && selected !== "auto" && !map.has(selected)) map.set(selected, selected);
  const items = [...map].map(([code, name]) => ({ code, label: _displayName(code, locale, name) }));
  items.sort((a, b) => a.label.localeCompare(b.label, locale));
  return [...extra, ...items]
    .map((o) => `<option value="${esc(o.code)}"${o.code === selected ? " selected" : ""}>${esc(o.label)}</option>`)
    .join("");
};

const CARET = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
const SWAP = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7h12l-3-3M17 17H5l3 3"/></svg>`;

const _picker = (role, label, options) =>
  `<label class="tk-chip tk-on tk-tr-pick"><span class="tk-sr">${label}</span><select data-role="${role}">${options}</select>${CARET}</label>`;

const _render = (tr, view, locale) => {
  const sourceOptions = _options(view.langs, view.from, locale, view.from === "auto" ? [{ code: "auto", label: tKey(NS, "detect") }] : []);
  const targetOptions = _options(view.langs, view.target, locale);
  const fromLang = view.from !== "auto" ? ` lang="${esc(view.from)}"` : "";
  const body = `<div class="tk-row tk-tr-langs">
  ${_picker("source", tKey(NS, "from"), sourceOptions)}
  <button type="button" class="tk-ib tk-tr-swap" data-swap aria-label="${tKey(NS, "swap")}">${SWAP}</button>
  ${_picker("target", tKey(NS, "to"), targetOptions)}
</div>
<div class="tk-tr-panes">
  <div class="tk-tr-pane" data-role="text"${fromLang}>${esc(view.text)}</div>
  <div class="tk-tr-pane tk-on${view.pending ? " tk-tr-wait" : ""}" data-role="result" lang="${esc(view.target)}" aria-live="polite">${view.pending ? tKey(NS, "translating") : esc(view.result)}</div>
</div>
${view.also.length ? `<p class="tk-p tk-tr-also">${tr("also", { list: view.also.join(", ") }, locale)}</p>` : ""}`;
  const names = [tKey(NS, "yours")];
  if (view.wiki) names.push(link(`${WIKI}${encodeURIComponent(view.wiki.title)}${view.wiki.language ? `#${encodeURIComponent(view.wiki.language.replace(/ /g, "_"))}` : ""}`, "Wiktionary"));
  const src = `<div class="tk-src"><span>${names.join(" · ")}</span><button type="button" class="tk-src-action" data-listen>${tKey(NS, "listen")}</button></div>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: {
      q: view.text,
      source: view.from,
      target: view.target,
      pending: view.pending || undefined,
      alt: view.pending ? view.alt : undefined,
      failed: view.pending ? tKey(NS, "failed") : undefined,
    },
    body,
    src,
  });
};

const _aiLanguages = () => _languages({ fetch: _routeFetch });

const _aiSignal = (signal) => (signal ? AbortSignal.any([signal, AbortSignal.timeout(timing.routeTimeoutMs)]) : AbortSignal.timeout(timing.routeTimeoutMs));

const _aiTranslate = (q, source, target, signal) => _translate({ fetch: _routeFetch }, q, source, target, 0, _aiSignal(signal));

const _otherLanguage = (target, codes) => {
  const pick = _fallback && _fallback !== target ? _fallback : target === "en" ? "fr" : "en";
  return !codes || codes.has(pick) ? pick : [...codes].find((c) => c !== target) || pick;
};

export const slot = {
  name: "Trankil · Translate",
  description: "Translates words and short phrases with your own LibreTranslate, with extra meanings from Wiktionary.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  settingsSchema: [
    {
      key: "url",
      label: "LibreTranslate URL",
      type: "url",
      required: true,
      placeholder: "http://libretranslate:5000",
      description: "Base URL of your LibreTranslate instance, as the degoog server reaches it. The card stays hidden until it is set.",
    },
    {
      key: "apiKey",
      label: "API key",
      type: "password",
      secret: true,
      description: "Only if your instance requires one. It never leaves the server.",
    },
    {
      key: "fallbackLanguage",
      label: "Second language",
      type: "text",
      placeholder: "en",
      description: "Language code to translate into when the text is already in the visitor's language. Empty means English, or French for English speakers.",
      advanced: true,
    },
  ],

  configure(settings) {
    _settings(settings);
  },

  init(ctx) {
    _routeFetch = ctx.fetch;
    _langCache = ctx.useCache?.(`ext:${ctx.pluginId || "trankil-translate"}:languages`, LANG_TTL_MS) ?? null;
    offerAiTools(slot, { tools: toolsFor(slot, { ready: () => Boolean(_url), languages: _aiLanguages, translate: _aiTranslate, displayName: _displayName }) });
  },

  trigger(query) {
    return Boolean(_url) && parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!_url || !parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    const userLang = locale.split("-")[0].toLowerCase();
    const tr = makeT(this, NS);
    const job = _view(context, parsed, userLang);
    let timer;
    const slow = new Promise((resolve) => {
      timer = setTimeout(() => resolve(SLOW), timing.slowMs);
    });
    try {
      let view = await Promise.race([job, slow]);
      if (view === SLOW) {
        job.catch((err) => console.debug(`[${NS}] ${err?.message || err}`));
        view = await _pendingView(parsed, userLang);
      }
      return view ? { html: localize(this, _render(tr, view, locale), locale) } : { html: "" };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    } finally {
      clearTimeout(timer);
    }
  },
};

const _supported = (codes) => (code) => Boolean(code) && (!codes || codes.has(code));

const _firstTarget = (parsed, userLang, supported) => parsed.target || (supported(userLang) ? userLang : "en");

// The whole card: languages, translation (twice when the text is already in the visitor's language), meanings.
const _view = async (context, parsed, userLang) => {
  const langs = await _languages(context).catch((err) => {
    console.debug(`[${NS}] languages: ${err?.message || err}`);
    return null;
  });
  const codes = langs ? new Set(langs.map((l) => l.code)) : null;
  const supported = _supported(codes);
  if ((parsed.target && !supported(parsed.target)) || (parsed.source && !supported(parsed.source))) return null;
  const short = _words(parsed.text) <= SHORT_WORDS;
  const alternatives = short ? 3 : 0;
  let target = _firstTarget(parsed, userLang, supported);
  let wiki = target === "en" && short ? _glosses(context, parsed.text).catch(() => null) : null;
  let result = await _translate(context, parsed.text, parsed.source || "auto", target, alternatives);
  const from = parsed.source || (parsed.target ? result.detected : _sourceOf(result, target)) || "auto";
  if (!parsed.target && from === target) {
    target = _otherLanguage(target, codes);
    if (!wiki && target === "en" && short) wiki = _glosses(context, parsed.text).catch(() => null);
    result = await _translate(context, parsed.text, from, target, alternatives);
  }
  if (!result.text) return null;
  const glossed = wiki && from !== "auto" ? _wiktionaryAlso(await _within(wiki, timing.glossMs), from) : { list: [], language: "" };
  const also = _also(result.text, parsed.text, [...result.alternatives, ...glossed.list]);
  const usedWiki = glossed.list.length && also.some((a) => glossed.list.includes(a));
  return {
    langs,
    from,
    target,
    text: parsed.text,
    result: result.text,
    also,
    wiki: usedWiki ? { title: parsed.text.toLowerCase().replace(/ /g, "_"), language: glossed.language } : null,
  };
};

// The card shown while LibreTranslate is slow: the text, the languages, and "Translating…" for the browser to fill.
const _pendingView = async (parsed, userLang) => {
  const langs = (await _langCache?.get(_url).catch(() => null)) || null;
  const codes = langs ? new Set(langs.map((l) => l.code)) : null;
  const supported = _supported(codes);
  if ((parsed.target && !supported(parsed.target)) || (parsed.source && !supported(parsed.source))) return null;
  const target = _firstTarget(parsed, userLang, supported);
  return {
    langs,
    from: parsed.source || "auto",
    target,
    text: parsed.text,
    result: "",
    also: [],
    wiki: null,
    pending: true,
    alt: parsed.target ? undefined : _otherLanguage(target, codes),
  };
};

export const routes = [
  {
    method: "get",
    path: "/translate",
    rateLimit: true,
    handler: async (req) => {
      if (!_url) return json({ ok: false, error: "not-configured" }, 503);
      const params = new URL(req.url).searchParams;
      const q = String(params.get("q") || "").trim();
      const source = String(params.get("source") || "auto");
      const target = String(params.get("target") || "");
      const alt = String(params.get("alt") || "");
      if (!q || q.length > MAX_ROUTE_TEXT) return json({ ok: false, error: "bad-request" }, 400);
      const context = { fetch: _routeFetch };
      const langs = await _languages(context).catch(() => null);
      const valid = (code) => CODE_PATTERN.test(code) && (!langs || langs.some((l) => l.code === code));
      if ((source !== "auto" && !valid(source)) || !valid(target) || (alt && !valid(alt))) return json({ ok: false, error: "bad-request" }, 400);
      if (source === target && !alt) return json({ ok: true, text: q, source, target });
      const signal = AbortSignal.timeout(timing.routeTimeoutMs);
      try {
        let to = target;
        let result = source === target ? { text: q, detected: source } : await _translate(context, q, source, target, 0, signal);
        // With "alt", the target is the visitor's own language: an unsure guess means the text is in it.
        const from = source === "auto" ? (alt ? _sourceOf(result, target) : result.detected) || "auto" : source;
        // "alt": the second language, when the text turns out to be in the target language already.
        if (alt && alt !== target && from === target) {
          to = alt;
          result = await _translate(context, q, from, alt, 0, signal);
        }
        if (!result.text) throw new Error("empty translation");
        return json({ ok: true, text: result.text, source: from, target: to });
      } catch (err) {
        console.debug(`[${NS}] ${err?.message || err}`);
        return json({ ok: false, error: "upstream" }, 502);
      }
    },
  },
];

export default { slot, routes };
