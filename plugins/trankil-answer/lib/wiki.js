import { fetchJson, safeLocale, safeUrl } from "../_kit/kit.js";

export const USER_AGENT = "Trankil-degoog/0.1 (+https://github.com/degoog-org/degoog)";

const HEADERS = { "User-Agent": USER_AGENT, "Api-User-Agent": USER_AGENT };
const WIKI_LANGS = new Set([
  "en", "fr", "de", "es", "it", "pt", "nl", "pl", "sv", "ca", "cs", "da", "fi", "no", "ro",
  "hu", "tr", "ru", "uk", "ja", "zh", "ko", "ar", "he", "el", "id", "vi",
]);
const ABBR_END = /(?:^|[\s(])(?:\p{Lu}|St|Mr|Mrs|Ms|Dr|Jr|Sr|Prof|Inc|Ltd|Co|Corp|Mt|No|vs|ca|approx|e\.g|i\.e|U\.S|U\.K|av|apr|J\.-C|Mme|Mgr|env|cf)\.$/u;
const SENTENCE_SPLIT = /(?<=[.!?])\s+(?=[\p{Lu}\p{N}"“«(])/u;
const THUMB_WIDTH = /\/(\d+)px-/;
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };

export const wikiLang = (locale) => {
  const lang = safeLocale(locale).split("-")[0].toLowerCase();
  return WIKI_LANGS.has(lang) ? lang : "en";
};

export const wikiJson = (context, url) => fetchJson(context, url, { headers: HEADERS });

export const normalize = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’`´]/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, " ")
    .trim();

export const stripParen = (title) => String(title ?? "").replace(/\s*\([^)]*\)\s*$/, "");

export const searchTitles = async (context, lang, query, limit = 5) => {
  const data = await wikiJson(
    context,
    `https://${lang}.wikipedia.org/w/rest.php/v1/search/title?q=${encodeURIComponent(query)}&limit=${limit}`,
  );
  return Array.isArray(data?.pages) ? data.pages : [];
};

export const searchPages = async (context, lang, query, limit = 5) => {
  const data = await wikiJson(
    context,
    `https://${lang}.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(query)}&limit=${limit}`,
  );
  return Array.isArray(data?.pages) ? data.pages : [];
};

export const confidentMatch = (pages, subject) => {
  const want = normalize(subject);
  if (!want) return null;
  const exact = pages.find((p) => normalize(p.title) === want || (p.matched_title && normalize(p.matched_title) === want));
  if (exact) return exact;
  const variants = pages.filter((p) => normalize(stripParen(p.title)) === want);
  return variants.length === 1 ? variants[0] : null;
};

export const fetchSummary = async (context, lang, key) => {
  const data = await wikiJson(context, `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(key)}`);
  return data && data.type === "standard" && data.extract ? data : null;
};

export const displayTitle = (summary) => {
  const title = String(summary?.title ?? "");
  const shown = String(summary?.displaytitle ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, name) => ENTITIES[name])
    .replace(/\s+/g, " ")
    .trim();
  return shown && normalize(shown) === normalize(title) ? shown : title;
};

export const pageUrl = (summary, lang) =>
  safeUrl(summary?.content_urls?.desktop?.page) ||
  `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(String(summary?.titles?.canonical || summary?.title || "").replace(/ /g, "_"))}`;

export const sentences = (text) => {
  const parts = String(text ?? "").replace(/\s+/g, " ").trim().split(SENTENCE_SPLIT);
  const out = [];
  for (const part of parts) {
    if (!part) continue;
    if (out.length && ABBR_END.test(out[out.length - 1])) out[out.length - 1] += ` ${part}`;
    else out.push(part);
  }
  return out;
};

export const clip = (text, max) => {
  const s = String(text ?? "").trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:–-]+$/, "")}…`;
};

export const lead = (text, { count = 2, max = 360 } = {}) => {
  const list = sentences(text);
  let out = "";
  for (const s of list.slice(0, count)) {
    if (out && out.length + s.length + 1 > max) break;
    out = out ? `${out} ${s}` : s;
  }
  return clip(out, max);
};

export const thumbAt = (image, width) => {
  const src = safeUrl(image?.source);
  if (!src) return "";
  return THUMB_WIDTH.test(src) ? src.replace(THUMB_WIDTH, `/${width}px-`) : src;
};
