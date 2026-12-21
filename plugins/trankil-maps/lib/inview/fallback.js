import { config, geocoderBase } from "../config.js";
import { searchBox } from "../geocode.js";
import { humanize, label } from "../place/facts.js";
import { cellRange, rectBox } from "./overpass.js";
import { parseSpec } from "./words.js";

// When Overpass cannot answer (full, paused, timed out, broken), places in view come from the place search service
// instead: fewer of them (FALLBACK_LIMIT), through geocode.js's throttle and User-Agent, cached for an hour per filter
// set and box snapped to the grid, so Overpass's own data takes over again once it is back.

export const FALLBACK_TTL_MS = 60 * 60 * 1000;
export const FALLBACK_LIMIT = 40;
const MAX_PHOTON_TAGS = 2;
const CACHE_VERSION = "f1";
const ATTRIBUTION = Object.freeze({
  nominatim: { text: "Nominatim · © OpenStreetMap contributors", href: "https://nominatim.org/" },
  photon: { text: "Photon · © OpenStreetMap contributors", href: "https://photon.komoot.io/" },
});

export const fallbackAttribution = (source) => ({ ...ATTRIBUTION[source] });

const _fail = (code, message = code) => Object.assign(new Error(message), { code });

// The filter set's main tags as [key, value] pairs ("" for a bare key), its leading one first.
export const mainTags = (filters) => {
  const pairs = [];
  for (const [first] of parseSpec(filters?.key) || []) {
    if (first.op === "=") for (const v of first.v) pairs.push([first.k, v]);
    else if (first.op === "has") pairs.push([first.k, ""]);
  }
  const [k, v] = filters?.main || [];
  const lead = pairs.findIndex((p) => p[0] === k && p[1] === v);
  if (lead > 0) pairs.unshift(...pairs.splice(lead, 1));
  return pairs;
};

// The kind's name in the visitor's language, which Nominatim reads as a category ("Boulangerie" → shop=bakery).
export const searchWord = (t, locale, [k, v]) =>
  v ? label(t, locale, `types.${v}`, label(t, locale, `inview.kinds.${v}`, humanize(v))) : label(t, locale, `types.${k}`, humanize(k));

// The geocoder only knows a place's main tag and its cuisine: keep what fits a clause's main tag, and drop a place
// whose cuisine is known and is not one asked for.
const _fits = (clauses) => (p) =>
  clauses.some(([first, ...rest]) => {
    const own = first.op === "=" ? first.k === p.cat && first.v.includes(p.type) : first.op === "has" ? first.k === p.cat : true;
    if (!own) return false;
    const dish = rest.find((c) => c.k === "cuisine" && c.op === "~");
    const have = String(p.cuisine || "").toLowerCase();
    return !dish || !have || dish.v.some((v) => have.includes(v));
  });

const _record = (p) => ({
  osm: p.osm,
  name: p.name,
  lat: p.lat,
  lon: p.lon,
  icon: p.icon,
  group: p.group,
  tags: {
    ...(p.cat && p.type ? { [p.cat]: p.type } : {}),
    ...(p.hours ? { opening_hours: p.hours } : {}),
    ...(p.cuisine ? { cuisine: p.cuisine } : {}),
    ...(p.cc ? { "addr:country": p.cc } : {}),
  },
});

export const fallbackSource = () => (config.geocoder === "photon" ? "photon" : "nominatim");

// Records in the same shape as Overpass's (osm, name, lat, lon, tags), plus the geocoder's icon and group.
export const fallbackPlaces = async (env, filters, box, { t = null, locale = "en-US", lang = "en" } = {}) => {
  const range = cellRange(box);
  const clauses = parseSpec(filters?.key);
  const tags = mainTags(filters);
  if (!range || !clauses || !tags.length) throw _fail("upstream", "no fallback for this filter set");
  const snap = rectBox(range);
  const source = fallbackSource();
  const key = `${CACHE_VERSION}|${source}|${geocoderBase()}|${filters.key}|${lang}|${[snap.west, snap.south, snap.east, snap.north].join(",")}`;
  const hit = await env.cache?.get(key);
  if (Array.isArray(hit)) return { source, records: hit };
  const geo = { fetch: env.fetch, cache: env.cache };
  const ask = ([k, v], tag) => searchBox(geo, searchWord(t, locale, [k, v]), snap, { limit: FALLBACK_LIMIT, lang, tag });
  const jobs = source === "photon" ? tags.slice(0, MAX_PHOTON_TAGS).map(([k, v]) => ask([k, v], v ? `${k}:${v}` : k)) : [ask(tags[0], "")];
  const settled = await Promise.allSettled(jobs);
  const answers = settled.filter((s) => s.status === "fulfilled").map((s) => s.value);
  if (!answers.length) throw settled[0].reason;
  const seen = new Set();
  const records = answers
    .flat()
    .filter(_fits(clauses))
    .filter((p) => !seen.has(p.osm) && seen.add(p.osm))
    .map(_record);
  await env.cache?.set(key, records, FALLBACK_TTL_MS);
  return { source, records };
};
