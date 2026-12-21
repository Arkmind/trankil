import { env, getJson, remember } from "./env.js";

const WIKIDATA = "https://www.wikidata.org/w/api.php";
const QID = /^Q[1-9]\d{0,11}$/;
const WIKI_LANG = /^[a-z]{2,3}(-[a-z]{2,8})?$/;
const MAX_TITLE = 255;
const MAX_EXTRACT = 1200;
const LANGS = ["fr", "en"];

const _title = (raw) => {
  const text = String(raw ?? "").replace(/_/g, " ").replace(/\s+/g, " ").trim();
  return text && text.length <= MAX_TITLE && !/[#<>[\]{}|]/.test(text) ? text : "";
};

export const wikidataId = (tags = {}) => {
  const id = String(tags.wikidata || "").split(";")[0].trim();
  return QID.test(id) ? id : "";
};

const _tagArticle = (raw) => {
  const m = String(raw ?? "").match(/^([a-z]{2,3}(?:-[a-z]{2,8})?):(.+)$/);
  const title = m ? _title(m[2]) : "";
  return title ? { lang: m[1], title } : null;
};

// Wikidata facts a place page uses: Wikipedia titles, a short description and the P18 picture.
export const wikidata = (qid) =>
  !QID.test(qid)
    ? Promise.resolve(null)
    : remember(env.wiki, `wd|${qid}`, async () => {
        const entity = new URLSearchParams({
          action: "wbgetentities",
          ids: qid,
          props: "sitelinks|descriptions",
          languages: LANGS.join("|"),
          sitefilter: LANGS.map((l) => `${l}wiki`).join("|"),
          format: "json",
        });
        const claims = new URLSearchParams({ action: "wbgetclaims", entity: qid, property: "P18", format: "json" });
        const [e, c] = await Promise.all([getJson("wikidata", `${WIKIDATA}?${entity}`), getJson("wikidata", `${WIKIDATA}?${claims}`)]);
        const item = e?.entities?.[qid] || {};
        const links = {};
        const descriptions = {};
        for (const lang of LANGS) {
          const title = _title(item.sitelinks?.[`${lang}wiki`]?.title);
          if (title) links[lang] = title;
          const text = String(item.descriptions?.[lang]?.value || "").trim();
          if (text) descriptions[lang] = text.slice(0, 300);
        }
        const images = (Array.isArray(c?.claims?.P18) ? c.claims.P18 : [])
          .filter((s) => s?.rank !== "deprecated")
          .map((s) => s?.mainsnak?.datavalue?.value)
          .filter((v) => typeof v === "string" && v)
          .slice(0, 2);
        return { links, descriptions, images };
      });

const _summary = (lang, title) =>
  remember(env.wiki, `wp|${lang}|${title}`, async () => {
    const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`;
    const data = await getJson("wikipedia", url);
    if (data?.type === "disambiguation" || typeof data?.extract !== "string") return { none: true };
    const extract = data.extract.replace(/\s+/g, " ").trim();
    const href = String(data.content_urls?.desktop?.page || "");
    return {
      title: String(data.title || title),
      extract: extract.length > MAX_EXTRACT ? `${extract.slice(0, MAX_EXTRACT - 1).replace(/\s+\S*$/, "")}…` : extract,
      href: href.startsWith(`https://${lang}.wikipedia.org/`) ? href : `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`,
      lang,
    };
  });

// The article in the query's language when OSM or Wikidata names one, else the one the OSM tag names.
export const wikipediaFor = async (tags = {}, lang, wd) => {
  const own = _tagArticle(tags[`wikipedia:${lang}`] ? `${lang}:${tags[`wikipedia:${lang}`]}` : "");
  const tagged = _tagArticle(String(tags.wikipedia || "").split(";")[0]);
  const choices = [
    own,
    wd?.links?.[lang] ? { lang, title: wd.links[lang] } : null,
    tagged?.lang === lang ? tagged : null,
    tagged,
  ].filter((c) => c && WIKI_LANG.test(c.lang));
  const seen = new Set();
  for (const choice of choices) {
    const key = `${choice.lang}|${choice.title}`;
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      const summary = await _summary(choice.lang, choice.title);
      if (!summary.none && summary.extract) return summary;
    } catch (err) {
      console.debug(`[trankil-maps] wikipedia ${choice.lang}: ${err?.message || err}`);
    }
  }
  return null;
};
