import { insideArea } from "../area.js";
import { distanceM, isLatLon } from "../geo.js";
import { env, getJson, remember } from "./env.js";
import { commonsPhotos } from "./photos.js";

const WIKIDATA = "https://www.wikidata.org/w/api.php";
const QID = /^Q[1-9]\d{0,11}$/;
const KINDS = [
  "Q570116", "Q33506", "Q207694", "Q2319498", "Q22698", "Q1107656", "Q16970", "Q2977", "Q163687", "Q4989906", "Q12518",
  "Q16560", "Q23413", "Q39614",
];
const SEARCH_LIMIT = 100;
const MAX_SIGHTS = 10;
const MIN_LINKS = 5;
const MIN_RADIUS_KM = 1;
const MAX_RADIUS_KM = 40;
const MAX_TEXT = 160;
const CACHE_VERSION = "s1";
const ICONS = [
  [/(mus[eé]e|museum|galler|galerie|pinacot)/i, "museum", "culture"],
  [/(cath[eé]dral|church|[eé]glise|basilic|chapel|chapelle|abbey|abbaye|mosque|mosqu[eé]e|synagogue|temple|\bminster\b)/i, "worship", "culture"],
  [/(park|parc|garden|jardin|cemetery|cimeti[eè]re|forest|for[eê]t|\bbois\b|zoo)/i, "park", "nature"],
  [/(tower|\btour\b|monument|memorial|m[eé]morial|\barch\b|\barc\b|column|colonne|statue|obelisk|ob[eé]lisque|castle|ch[aâ]teau|palace|palais|fort)/i, "monument", "culture"],
];

const _cap = (text) => (text ? text[0].toLocaleUpperCase() + text.slice(1) : "");

const _text = (raw) => String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);

const _first = (list) => (Array.isArray(list) ? _text(list[0]) : "");

const _iconOf = (name, desc) => {
  const text = `${name} ${desc}`;
  const hit = ICONS.find(([re]) => re.test(text));
  return hit ? { icon: hit[1], group: hit[2] } : { icon: "attraction", group: "culture" };
};

const _centre = (bbox) => ({ lat: (bbox.south + bbox.north) / 2, lon: (bbox.west + bbox.east) / 2 });

const _radiusKm = (bbox) => {
  const half = distanceM({ lat: bbox.south, lon: bbox.west }, { lat: bbox.north, lon: bbox.east }) / 2000;
  return Math.min(MAX_RADIUS_KM, Math.max(MIN_RADIUS_KM, Math.ceil(half)));
};

export const sightsQuery = (bbox) => {
  const c = _centre(bbox);
  const kinds = [...KINDS.map((q) => `P31=${q}`), "P1435"].join("|");
  return `nearcoord:${_radiusKm(bbox)}km,${c.lat.toFixed(4)},${c.lon.toFixed(4)} haswbstatement:${kinds} -haswbstatement:P1082 -haswbstatement:P576`;
};

const _candidate = (page, area, own) => {
  const qid = String(page?.title || "");
  if (!QID.test(qid) || qid === own) return null;
  const coord = Array.isArray(page.coordinates) ? page.coordinates[0] : null;
  const lat = Number(coord?.lat);
  const lon = Number(coord?.lon);
  if (!isLatLon(lat, lon) || !insideArea(area, lat, lon)) return null;
  const links = Number(page.pageprops?.["wb-sitelinks"]) || 0;
  const name = _cap(_first(page.entityterms?.label));
  if (links < MIN_LINKS || !name) return null;
  const desc = _cap(_first(page.entityterms?.description));
  return {
    qid,
    name,
    desc,
    at: [Number(lat.toFixed(6)), Number(lon.toFixed(6))],
    links,
    image: _text(page.pageprops?.page_image_free),
    ..._iconOf(name, desc),
  };
};

const _search = async (area, lang, own) => {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    generator: "search",
    gsrsearch: sightsQuery(area.bbox),
    gsrlimit: String(SEARCH_LIMIT),
    gsrnamespace: "0",
    prop: "pageprops|coordinates|entityterms",
    ppprop: "wb-sitelinks|page_image_free",
    colimit: "max",
    wbetterms: "label|description",
    wbetlanguage: lang,
  });
  const data = await getJson("wikidata", `${WIKIDATA}?${params}`);
  const pages = Array.isArray(data?.query?.pages) ? data.query.pages : [];
  const seen = new Set();
  return pages
    .map((p) => _candidate(p, area, own))
    .filter((s) => s && !seen.has(s.qid) && seen.add(s.qid))
    .sort((a, b) => b.links - a.links || a.name.localeCompare(b.name))
    .slice(0, MAX_SIGHTS);
};

const _photos = async (sights) => {
  try {
    return await commonsPhotos(sights.map((s) => s.image).filter(Boolean));
  } catch (err) {
    console.debug(`[trankil-maps] sights photos: ${err?.message || err}`);
    return new Map();
  }
};

export const sightsFor = (area, lang) =>
  remember(env.wiki, `${CACHE_VERSION}|sights|${area.osm}|${lang}`, async () => {
    const own = QID.test(area.qid || "") ? area.qid : "";
    const found = await _search(area, lang, own);
    const photos = await _photos(found);
    return found.map(({ image, links, ...s }) => ({ ...s, photo: photos.get(image) || null, href: `https://www.wikidata.org/wiki/${s.qid}` }));
  });
