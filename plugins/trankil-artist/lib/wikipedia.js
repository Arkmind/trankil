import { fetchJson } from "../_kit/kit.js";

const WIKIDATA = "https://www.wikidata.org/w/api.php";
const USER_AGENT = "Trankil-degoog/0.1 (+https://github.com/degoog-org/degoog)";
const LANG = /^[a-z]{2,3}$/;
const NOT_WIKIPEDIA = new Set(["commonswiki", "specieswiki", "metawiki", "mediawikiwiki", "wikidatawiki", "sourceswiki", "incubatorwiki", "wikifunctionswiki"]);
const QID = /^Q\d+$/;
const MAX_SENTENCES = 2;
const MAX_BIO = 320;
const TRAILING_DATES = /\s*\([^)]*\d{4}[^)]*\)\s*$/;

const _headers = { "User-Agent": USER_AGENT };

export const wikiLang = (locale) => {
  const lang = String(locale || "").split("-")[0].toLowerCase();
  return LANG.test(lang) ? lang : "en";
};

const _sentences = (text, lang) => {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const parts =
    typeof Intl.Segmenter === "function"
      ? [...new Intl.Segmenter(lang, { granularity: "sentence" }).segment(clean)].map((s) => s.segment)
      : clean.split(/(?<=[.!?])\s+/);
  let out = "";
  for (const part of parts.slice(0, MAX_SENTENCES)) {
    if (out && (out + part).length > MAX_BIO) break;
    out += part;
  }
  out = out.trim() || clean;
  return out.length > MAX_BIO ? `${out.slice(0, MAX_BIO - 1).trimEnd()}…` : out;
};

export const wikiPage = async (context, cache, lang, title) => {
  if (!LANG.test(lang || "") || !title) return null;
  const key = `page:${lang}:${title}`;
  const hit = await cache?.get(key);
  if (hit) return hit.value;
  const summary = await fetchJson(
    context,
    `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`,
    { headers: _headers },
  );
  const value =
    summary && summary.type !== "disambiguation"
      ? { qid: QID.test(summary.wikibase_item || "") ? summary.wikibase_item : "", description: String(summary.description || "") }
      : { qid: "", description: "" };
  await cache?.set(key, { value });
  return value;
};

const _capitalise = (s) => (s ? s[0].toLocaleUpperCase() + s.slice(1) : "");

export const fetchWiki = async (context, cache, qid, locale) => {
  if (!QID.test(qid || "")) return null;
  const lang = wikiLang(locale);
  const key = `wiki:${qid}:${lang}`;
  const hit = await cache?.get(key);
  if (hit) return hit.value;
  const entities = await fetchJson(
    context,
    `${WIKIDATA}?action=wbgetentities&ids=${qid}&props=sitelinks&format=json`,
    { headers: _headers },
  );
  const links = entities?.entities?.[qid]?.sitelinks || {};
  const sitelinks = Object.keys(links).filter((k) => k.endsWith("wiki") && !NOT_WIKIPEDIA.has(k)).length;
  const site = links[`${lang}wiki`] ? lang : links.enwiki ? "en" : "";
  let value = { sitelinks, lang: "", title: "", description: "", bio: "", thumb: "", url: "" };
  if (site) {
    const title = String(links[`${site}wiki`].title || "").replace(/ /g, "_");
    const summary = await fetchJson(
      context,
      `https://${site}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
      { headers: _headers },
    ).catch(() => null);
    if (summary && summary.type !== "disambiguation") {
      value = {
        sitelinks,
        lang: site,
        title: String(summary.title || ""),
        description: _capitalise(String(summary.description || "").replace(TRAILING_DATES, "").trim()),
        bio: _sentences(summary.extract, site),
        thumb: String(summary.thumbnail?.source || ""),
        url: String(summary.content_urls?.desktop?.page || ""),
      };
    }
  }
  await cache?.set(key, { value });
  return value;
};
