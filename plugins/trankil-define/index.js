import { SLOT_POSITIONS, esc, fetchJson, fold, link, localize, makeT, offerAiTools, queryLocale, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { POS as FR_POS, isRedirect, parseEntry } from "./lib/frwiktionary.js";
import { parseQuery } from "./lib/query.js";
import { htmlToText } from "./lib/text.js";
import { etymology, ipa, languageSection, synonyms } from "./lib/wikitext.js";

export { parseQuery };

const NS = "trankil-define-slot";
const KIND = "define";
const WIKI = "https://en.wiktionary.org/wiki/";
const REST_API = "https://en.wiktionary.org/api/rest_v1/page/definition/";
const RAW_API = "https://en.wiktionary.org/w/index.php";
const FR_WIKI = "https://fr.wiktionary.org/wiki/";
const FR_RAW_API = "https://fr.wiktionary.org/w/index.php";
const FR_SEARCH_API = "https://fr.wiktionary.org/w/api.php?action=query&list=search&srnamespace=0&srlimit=8&srprop=&format=json&srsearch=";
const PLAIN_WORD = /^[a-z' -]+$/i;
const HEADERS = { "Api-User-Agent": "Trankil degoog widget" };
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8000;
const MAX_PARTS = 2;
const MAX_DEFS = 3;
const MAX_EXAMPLE = 90;
const MAX_WORD = 60;

const POS_KEYS = new Set([
  "adjective", "adverb", "noun", "proper_noun", "verb", "pronoun", "preposition", "conjunction", "interjection",
  "determiner", "article", "numeral", "particle", "phrase", "prepositional_phrase", "proverb", "idiom", "prefix",
  "suffix", "abbreviation", "initialism", "acronym", "contraction", "letter", "symbol",
]);

const CHIP_PREFIX = { en: "define", fr: "définir" };
const TRANSLINGUAL = "Translingual";
const NESTED_LIST = /<(?:ol|ul|dl)\b/i;

const _title = (word) => word.replace(/ /g, "_");

let _cache = null;

const _raw = async (context, title) => {
  const url = `${RAW_API}?title=${encodeURIComponent(title)}&action=raw`;
  const res = await context.fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from en.wiktionary.org (raw)`);
  return res.text();
};

const _frRaw = async (context, title) => {
  const url = `${FR_RAW_API}?title=${encodeURIComponent(title)}&action=raw`;
  const res = await context.fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (res.status === 404) return "";
  if (!res.ok) throw new Error(`HTTP ${res.status} from fr.wiktionary.org`);
  return res.text();
};

const _usableParts = (parts) =>
  (Array.isArray(parts) ? parts : [])
    .map((part) => {
      const seen = new Set();
      const defs = (part?.definitions || [])
        .map((d) => {
          const html = String(d?.definition ?? "");
          const nested = html.search(NESTED_LIST);
          return {
            text: htmlToText(nested === -1 ? html : html.slice(0, nested)),
            example: nested === -1 ? htmlToText(d?.examples?.[0] ?? d?.parsedExamples?.[0]?.example ?? "") : "",
          };
        })
        .filter((d) => d.text && !seen.has(d.text) && seen.add(d.text));
      return { pos: String(part?.partOfSpeech || ""), language: String(part?.language || ""), defs };
    })
    .filter((part) => part.defs.length);

const _pickLanguage = (data, preferred) => {
  const order = [...new Set([preferred, "en", ...Object.keys(data || {})])];
  for (const code of order) {
    const parts = _usableParts(data?.[code]);
    if (!parts.length) continue;
    const language = parts.find((p) => p.language !== TRANSLINGUAL)?.language || parts[0].language;
    return { code: code === "other" ? "" : code, language, parts: parts.filter((p) => p.language === language) };
  }
  return null;
};

const _shape = (picked) =>
  picked.parts.slice(0, MAX_PARTS).map((part) => {
    let shown = false;
    const defs = part.defs.slice(0, MAX_DEFS).map((d) => {
      const example = !shown && d.example && d.example.length <= MAX_EXAMPLE ? d.example : "";
      if (example) shown = true;
      return { text: d.text, example };
    });
    return { pos: part.pos, defs };
  });

const _candidates = (word) => {
  const lower = word.toLowerCase();
  return word === lower ? [word] : [word, lower];
};

const _lookup = async (context, { word, lang }) => {
  const key = `${lang}:${word}`;
  const cached = await _cache?.get(key);
  if (cached) return cached;
  for (const candidate of _candidates(word)) {
    const title = _title(candidate);
    const [defs, wiki] = await Promise.allSettled([
      fetchJson(context, `${REST_API}${encodeURIComponent(title)}`, { headers: HEADERS }),
      _raw(context, title),
    ]);
    if (defs.status !== "fulfilled") continue;
    const picked = _pickLanguage(defs.value, lang);
    if (!picked) continue;
    const section = wiki.status === "fulfilled" ? languageSection(wiki.value, picked.language) : "";
    const lower = candidate.toLowerCase();
    const entry = {
      word: candidate,
      title,
      code: picked.code,
      language: picked.language,
      parts: _shape(picked),
      ipa: section ? ipa(section) : "",
      synonyms: section && picked.code ? synonyms(section, picked.code).filter((s) => s.toLowerCase() !== lower) : [],
      etymology: section ? etymology(section) : [],
    };
    await _cache?.set(key, entry);
    return entry;
  }
  return null;
};

const _lookupFr = async (context, word) => {
  const key = `frwikt:${word}`;
  const cached = await _cache?.get(key);
  if (cached) return cached;
  for (const candidate of _candidates(word)) {
    let title = _title(candidate);
    let text = await _frRaw(context, title);
    const target = isRedirect(text);
    if (target) {
      title = _title(target);
      text = await _frRaw(context, title);
    }
    const parsed = text ? parseEntry(text, "fr") : null;
    if (!parsed) continue;
    const shown = title.replace(/_/g, " ");
    const lower = shown.toLowerCase();
    const entry = {
      wiki: "fr",
      word: shown,
      title,
      code: parsed.code,
      language: parsed.language,
      parts: _shape(parsed),
      ipa: parsed.ipa,
      synonyms: parsed.synonyms.filter((s) => s.toLowerCase() !== lower),
      etymology: parsed.etymology,
    };
    await _cache?.set(key, entry);
    return entry;
  }
  return null;
};

const _accented = async (context, word) => {
  if (!PLAIN_WORD.test(word)) return "";
  const data = await fetchJson(context, `${FR_SEARCH_API}${encodeURIComponent(word)}`, { headers: HEADERS });
  const want = fold(word);
  const titles = (data?.query?.search || [])
    .map((page) => String(page?.title ?? ""))
    .filter((title) => title.toLowerCase() !== word.toLowerCase() && fold(title) === want);
  return titles.find((title) => title === title.toLowerCase()) || titles[0] || "";
};

const _lookupFrAnyAccent = async (context, word) => {
  const found = await _lookupFr(context, word);
  if (found?.code === "fr") return found;
  const accented = await _accented(context, word).catch((err) => {
    console.debug(`[${NS}] fr.wiktionary search: ${err?.message || err}`);
    return "";
  });
  const better = accented ? await _lookupFr(context, accented) : null;
  return better?.code === "fr" ? better : found || better;
};

const _find = async (context, word, dict) => {
  if (dict !== "fr") return _lookup(context, { word, lang: "en" });
  const french = await _lookupFrAnyAccent(context, word).catch((err) => {
    console.debug(`[${NS}] fr.wiktionary: ${err?.message || err}`);
    return null;
  });
  return french || _lookup(context, { word, lang: "fr" });
};

const _pos = (pos) => {
  const raw = pos.toLowerCase().trim();
  const key = (FR_POS[raw] || raw).replace(/\s+/g, "_");
  if (POS_KEYS.has(key)) return tKey(NS, `pos.${key}`);
  return esc(raw ? raw[0].toLocaleUpperCase() + raw.slice(1) : raw);
};

const SPEAKER = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6"/></svg>`;

const _footer = (left, right) => `<div class="tk-src"><span>${left}</span>${right}</div>`;

const _render = (tr, entry, dict, locale) => {
  const lang = entry.code ? ` lang="${esc(entry.code)}"` : "";
  const head = `<div class="tk-row tk-def-head">
  <h2 class="tk-h tk-def-word"${lang}>${esc(entry.word)}</h2>
  ${entry.ipa ? `<span class="tk-mono tk-def-ipa">${esc(entry.ipa)}</span>` : ""}
  <button type="button" class="tk-ib tk-def-say" aria-pressed="false" aria-label="${tr("play", { word: entry.word }, locale)}" data-say="${esc(entry.word)}" data-lang="${esc(entry.code)}">${SPEAKER}</button>
</div>`;
  const parts = entry.parts
    .map((part) => {
      const items = part.defs
        .map((d) => `<li>${esc(d.text)}${d.example ? ` <span class="tk-def-ex">“${esc(d.example)}”</span>` : ""}</li>`)
        .join("");
      return `<p class="tk-lab">${_pos(part.pos)}</p>\n<ol class="tk-def-list">${items}</ol>`;
    })
    .join("\n");
  const prefix = CHIP_PREFIX[dict] || CHIP_PREFIX.en;
  const chips = entry.synonyms.length
    ? `<div class="tk-wrap tk-def-syn" role="group" aria-label="${tKey(NS, "synonyms")}">${entry.synonyms
        .map((s) => `<a class="tk-chip" href="?q=${encodeURIComponent(`${prefix} ${s}`)}">${esc(s)}</a>`)
        .join("")}</div>`
    : "";
  const ety = entry.etymology.length
    ? `<p class="tk-m tk-def-ety">${entry.etymology.map((p) => (p.i ? `<i>${esc(p.i)}</i>` : esc(p.t))).join("")}</p>`
    : "";
  const page = `${entry.wiki === "fr" ? FR_WIKI : WIKI}${encodeURIComponent(entry.title)}`;
  const more = `${page}#${encodeURIComponent(entry.language.replace(/ /g, "_"))}`;
  return widget({
    kind: KIND,
    label: tr("label", { word: entry.word }, locale),
    body: [head, parts, chips, ety].filter(Boolean).join("\n"),
    src: _footer(link(page, tKey(NS, "source")), link(more, tKey(NS, "more"))),
  });
};

export const slot = {
  name: "Trankil · Define",
  description: "Definitions, pronunciation, synonyms and etymology from Wiktionary, in French from the French Wiktionary.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  init(ctx) {
    _cache = ctx.useCache?.(`ext:${ctx.pluginId || "trankil-define"}:entries`, CACHE_TTL_MS) ?? null;
    offerAiTools(slot, { tools: toolsFor(slot, { fetch: ctx.fetch, find: _find }) });
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const page = queryLocale(undefined, context?.locale);
    const pageDict = page.startsWith("fr") ? "fr" : "en";
    const dicts = parsed.lang ? [parsed.lang] : [pageDict, pageDict === "fr" ? "en" : "fr"];
    try {
      for (const dict of dicts) {
        const entry = await _find(context, parsed.word, dict);
        if (!entry) continue;
        const locale = queryLocale(dict, page);
        return { html: localize(this, _render(makeT(this, NS), entry, dict, locale), locale) };
      }
      return { html: "" };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
