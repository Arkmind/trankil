import { fetchJson } from "../_kit/kit.js";

const API = "https://openlibrary.org";
const USER_AGENT = "Trankil-degoog/0.1 (+https://github.com/degoog-org/degoog)";
const FIELDS = "key,title,author_name,first_publish_year,cover_i,edition_count,ebook_access,lending_edition_s,subject,place,readinglog_count";
const EDITION_FIELDS = "editions,editions.key,editions.title,editions.language,editions.cover_i";
const OL_LANGUAGES = { fr: "fre", en: "eng", de: "ger", es: "spa", it: "ita", pt: "por", nl: "dut" };
const LANG = /^[a-z]{2}$/;
const SEARCH_LIMIT = 6;
const MAX_SUBJECTS = 40;
const MAX_SENTENCES = 2;
const MAX_DESCRIPTION = 320;
const WORK_ID = /^OL\d+W$/;
const EDITION_ID = /^OL\d+M$/;

const _headers = { "User-Agent": USER_AGENT };

const _cached = async (cache, key, load) => {
  const hit = await cache?.get(key);
  if (hit) return hit.value;
  const value = await load();
  await cache?.set(key, { value });
  return value;
};

const _editionTitle = (title) =>
  String(title || "")
    .replace(/^["«“\s]+|["»”.\s]+$/g, "")
    .replace(/\s*\([^)]*\)$/, "")
    .replace(/[.\s]+$/, "")
    .trim();

const _edition = (d, lang) => {
  const e = d?.editions?.docs?.[0];
  const code = OL_LANGUAGES[lang];
  if (!e || !code || !(e.language || []).includes(code)) return null;
  const title = _editionTitle(e.title);
  return title ? { title, cover: Number.isInteger(e.cover_i) && e.cover_i > 0 ? e.cover_i : null } : null;
};

const _doc = (d, lang) => ({
  id: String(d.key || "").replace(/^\/works\//, ""),
  title: String(d.title || ""),
  authors: (d.author_name || []).map(String).filter(Boolean),
  year: Number.isInteger(d.first_publish_year) ? d.first_publish_year : null,
  cover: Number.isInteger(d.cover_i) && d.cover_i > 0 ? d.cover_i : null,
  editions: Number(d.edition_count) || 0,
  readers: Number(d.readinglog_count) || 0,
  access: String(d.ebook_access || ""),
  lending: EDITION_ID.test(d.lending_edition_s || "") ? d.lending_edition_s : "",
  subjects: (d.subject || []).slice(0, MAX_SUBJECTS).map(String),
  place: String((d.place || [])[0] || ""),
  edition: _edition(d, lang),
});

const _lang = (lang) => (LANG.test(lang || "") && OL_LANGUAGES[lang] && lang !== "en" ? lang : "");

const _search = async (context, params, lang) => {
  const extra = lang ? `&lang=${lang}&fields=${FIELDS},${EDITION_FIELDS}` : `&fields=${FIELDS}`;
  const data = await fetchJson(context, `${API}/search.json?${params}&limit=${SEARCH_LIMIT}${extra}`, { headers: _headers });
  return (data?.docs || []).map((d) => _doc(d, lang)).filter((d) => WORK_ID.test(d.id) && d.title);
};

export const searchBooks = (context, cache, query, lang = "") => {
  const want = _lang(lang);
  return _cached(cache, `q:${want}:${query.toLowerCase()}`, () => _search(context, `q=${encodeURIComponent(query)}`, want));
};

export const workDoc = (context, cache, id, lang = "") => {
  const want = _lang(lang);
  return WORK_ID.test(id)
    ? _cached(cache, `doc:${want}:${id}`, async () => (await _search(context, `q=${encodeURIComponent(`key:/works/${id}`)}`, want))[0] || null)
    : Promise.resolve(null);
};

export const workFromEdition = (context, cache, id) =>
  EDITION_ID.test(id)
    ? _cached(cache, `edition:${id}`, async () => {
        const data = await fetchJson(context, `${API}/books/${id}.json`, { headers: _headers });
        const key = String(data?.works?.[0]?.key || "").replace(/^\/works\//, "");
        return WORK_ID.test(key) ? key : null;
      })
    : Promise.resolve(null);

const _clean = (raw) =>
  String(raw || "")
    .replace(/\r/g, "")
    .split(/\n\s*\n|\n-{3,}/)[0]
    .replace(/\[([^\]]+)\]\((?:[^)]+)\)/g, "$1")
    .replace(/\(\[[^\]]*\]\[\d+\]\)/g, "")
    .replace(/\[[^\]]*\]\[\d+\]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const _sentences = (text) => {
  if (!text) return "";
  const parts =
    typeof Intl.Segmenter === "function"
      ? [...new Intl.Segmenter("en", { granularity: "sentence" }).segment(text)].map((s) => s.segment)
      : text.split(/(?<=[.!?])\s+/);
  let out = "";
  for (const part of parts.slice(0, MAX_SENTENCES)) {
    if (out && (out + part).length > MAX_DESCRIPTION) break;
    out += part;
  }
  out = out.trim() || text;
  return out.length > MAX_DESCRIPTION ? `${out.slice(0, MAX_DESCRIPTION - 1).trimEnd()}…` : out;
};

export const workDescription = (context, cache, id) =>
  WORK_ID.test(id)
    ? _cached(cache, `work:${id}`, async () => {
        const data = await fetchJson(context, `${API}/works/${id}.json`, { headers: _headers });
        const raw = typeof data?.description === "string" ? data.description : data?.description?.value;
        return _sentences(_clean(raw));
      })
    : Promise.resolve("");
