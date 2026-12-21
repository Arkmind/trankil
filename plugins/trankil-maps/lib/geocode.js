import { fetchJson } from "../_kit/kit.js";
import { GEOCODERS, PUBLIC_MIN_INTERVAL_MS, config, geocoderBase, userAgent } from "./config.js";
import { boundsOf, boxAround, distanceM, isLatLon } from "./geo.js";
import { placeIcon } from "./icons.js";

export const PLACES_TTL_MS = 12 * 60 * 60 * 1000;
export const LIMIT = 10;
const FETCH_TIMEOUT_MS = 6000;
const MAX_QUEUE_MS = 5000;
const MIN_RADIUS_M = 1200;
const MAX_RADIUS_M = 5000;
const AREA_RANK = 26;
const NUMBER_FIRST = new Set(["au", "ca", "fr", "gb", "ie", "il", "in", "lu", "my", "nz", "ph", "sg", "th", "us", "za"]);
const OSM_TYPES = { N: "node", W: "way", R: "relation", node: "node", way: "way", relation: "relation" };
const OSM_ID = /^(node|way|relation)\/([1-9]\d{0,14})$/;
const GEO_LANGS = new Set(["fr"]);
const CACHE_VERSION = "v3";
const BIAS_RADIUS_M = 50000;
const MAX_TAG_KEY = 64;
const MAX_TAG_VALUE = 1000;

export { MAX_QUERY, parseQuery } from "./parse.js";

export const geoLang = (lang) => (GEO_LANGS.has(lang) ? lang : "");

const _addrLine = (a, cc) => {
  const road = a.road || a.pedestrian || a.square || a.footway || a.place || "";
  if (!road) return "";
  if (!a.house_number) return road;
  return NUMBER_FIRST.has(cc) ? `${a.house_number} ${road}` : `${road} ${a.house_number}`;
};

const _num = (v) => Number.parseFloat(v);

// The geocoder's own class/type decides first (with station=subway for metro stations); its extra tags only help
// when the class says nothing (a building, a place).
const _icon = (cat, type, extra = {}) => {
  const own = placeIcon({ cat, type, tags: cat && type ? { [cat]: type, station: extra.station } : null });
  return own.icon !== "place" ? own : placeIcon({ cat, type, tags: extra });
};

const _fromNominatim = (r) => {
  const lat = _num(r?.lat);
  const lon = _num(r?.lon);
  const osmType = OSM_TYPES[r?.osm_type];
  if (!isLatLon(lat, lon) || !osmType || !/^\d+$/.test(String(r.osm_id))) return null;
  const a = r.address || {};
  const x = r.extratags || {};
  const cc = String(a.country_code || "").toLowerCase();
  const addr = _addrLine(a, cc);
  const bb = Array.isArray(r.boundingbox) ? r.boundingbox.map(_num) : [];
  return {
    id: `${osmType[0]}${r.osm_id}`,
    osm: `${osmType}/${r.osm_id}`,
    osmType,
    osmId: String(r.osm_id),
    name: String(r.name || "").trim() || addr || String(r.display_name || "").split(",")[0].trim(),
    lat,
    lon,
    cat: String(r.category || r.class || ""),
    type: String(r.type || ""),
    kind: String(r.addresstype || ""),
    addr,
    city: a.city || a.town || a.village || a.municipality || "",
    postcode: String(a.postcode || ""),
    state: String(a.state || ""),
    country: String(a.country || ""),
    cc,
    rank: Number(r.place_rank) || 30,
    bbox: bb.length === 4 && bb.every(Number.isFinite) ? { south: bb[0], north: bb[1], west: bb[2], east: bb[3] } : null,
    hours: String(x.opening_hours || ""),
    phone: String(x.phone || x["contact:phone"] || ""),
    website: String(x.website || x["contact:website"] || ""),
    note: String(x.description || ""),
    cuisine: String(x.cuisine || ""),
    ..._icon(String(r.category || r.class || ""), String(r.type || ""), x),
  };
};

const _fromPhoton = (f) => {
  const p = f?.properties || {};
  const [lon, lat] = Array.isArray(f?.geometry?.coordinates) ? f.geometry.coordinates.map(_num) : [];
  const osmType = OSM_TYPES[p.osm_type];
  if (!isLatLon(lat, lon) || !osmType || !/^\d+$/.test(String(p.osm_id))) return null;
  const cc = String(p.countrycode || "").toLowerCase();
  const addr = _addrLine({ road: p.street, house_number: p.housenumber }, cc);
  const ext = Array.isArray(p.extent) ? p.extent.map(_num) : [];
  return {
    id: `${osmType[0]}${p.osm_id}`,
    osm: `${osmType}/${p.osm_id}`,
    osmType,
    osmId: String(p.osm_id),
    name: String(p.name || "").trim() || addr || String(p.city || ""),
    lat,
    lon,
    cat: String(p.osm_key || ""),
    type: String(p.osm_value || ""),
    kind: String(p.type || ""),
    addr,
    city: String(p.city || p.town || p.village || ""),
    postcode: String(p.postcode || ""),
    state: String(p.state || ""),
    country: String(p.country || ""),
    cc,
    rank: p.type === "house" || p.type === "street" ? 30 : 20,
    bbox: ext.length === 4 && ext.every(Number.isFinite) ? { west: ext[0], north: ext[1], east: ext[2], south: ext[3] } : null,
    hours: "",
    phone: "",
    website: "",
    note: "",
    cuisine: "",
    ..._icon(String(p.osm_key || ""), String(p.osm_value || "")),
  };
};

const _fixed = (n) => Number(n).toFixed(5);

const _viewbox = (box) => [box.west, box.north, box.east, box.south].map(_fixed).join(",");

const _nominatimUrl = (base, q, { box, bias, limit, lang }) => {
  const params = new URLSearchParams({ q, format: "jsonv2", addressdetails: "1", extratags: "1", limit: String(limit) });
  if (geoLang(lang)) params.set("accept-language", geoLang(lang));
  if (box) {
    params.set("viewbox", _viewbox(box));
    params.set("bounded", "1");
  } else if (bias) {
    params.set("viewbox", _viewbox(bias));
  }
  return `${base}/search?${params}`;
};

const _photonUrl = (base, q, { box, bias, limit, lang, tag }) => {
  const params = new URLSearchParams({ q, limit: String(limit) });
  if (tag) params.set("osm_tag", tag);
  if (geoLang(lang)) params.set("lang", geoLang(lang));
  if (box) params.set("bbox", [box.west, box.south, box.east, box.north].map(_fixed).join(","));
  const center = box || bias;
  if (center) {
    params.set("lat", _fixed((center.south + center.north) / 2));
    params.set("lon", _fixed((center.west + center.east) / 2));
  }
  return `${base}/api/?${params}`;
};

const _slots = new Map();
const _inflight = new Map();

const _sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const _intervalFor = (base) => {
  const host = new URL(base).hostname;
  const isPublic = Object.values(GEOCODERS).some((g) => g.publicHost === host);
  return isPublic ? Math.max(PUBLIC_MIN_INTERVAL_MS, config.geocoderIntervalMs) : config.geocoderIntervalMs;
};

const _throttle = async (base) => {
  const host = new URL(base).host;
  const now = Date.now();
  const at = Math.max(now, _slots.get(host) || 0);
  if (at - now > MAX_QUEUE_MS) throw Object.assign(new Error("Place search is busy"), { code: "busy" });
  _slots.set(host, at + _intervalFor(base));
  if (at > now) await _sleep(at - now);
};

export const resetThrottle = () => {
  _slots.clear();
  _inflight.clear();
};

const _cachedFetch = async (env, url, base, parse) => {
  const key = `${CACHE_VERSION}|${config.geocoder}|${url}`;
  const cached = await env.cache?.get(key);
  if (cached) return cached;
  if (_inflight.has(key)) return _inflight.get(key);
  const run = (async () => {
    await _throttle(base);
    const data = await fetchJson(env, url, {
      headers: { "User-Agent": userAgent() },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    const value = parse(data);
    if (value) await env.cache?.set(key, value);
    return value;
  })();
  _inflight.set(key, run);
  try {
    return await run;
  } finally {
    _inflight.delete(key);
  }
};

const _list = (data, photon) =>
  (photon ? (Array.isArray(data?.features) ? data.features : []).map(_fromPhoton) : (Array.isArray(data) ? data : []).map(_fromNominatim)).filter(Boolean);

const _request = (env, q, opts) => {
  const base = geocoderBase();
  const photon = config.geocoder === "photon";
  const url = photon ? _photonUrl(base, q, opts) : _nominatimUrl(base, q, opts);
  return _cachedFetch(env, url, base, (data) => _list(data, photon));
};

const _radius = (ref) => {
  if (!ref.bbox) return MIN_RADIUS_M;
  const half = distanceM({ lat: ref.bbox.south, lon: ref.bbox.west }, { lat: ref.bbox.north, lon: ref.bbox.east }) / 2;
  return Math.min(MAX_RADIUS_M, Math.max(MIN_RADIUS_M, half));
};

const _withDistance = (places, ref) =>
  ref
    ? places.map((p) => ({ ...p, dist: Math.round(distanceM(ref, p)) })).sort((a, b) => a.dist - b.dist)
    : places;

const _refOf = (place) => place && { name: place.name, lat: place.lat, lon: place.lon, bbox: place.bbox };

const _route = async (env, parsed) => {
  const lang = parsed.lang;
  const ref = parsed.from ? _refOf((await _request(env, parsed.from, { limit: 1, lang }))[0]) : null;
  const places = await _request(env, parsed.what, { limit: 1, lang });
  return { places: _withDistance(places, ref), ref: places.length ? ref : null, route: true };
};

export const lookup = async (env, parsed) => {
  if (!parsed || parsed.nearMe) return { places: [], ref: null };
  if (parsed.route) return _route(env, parsed);
  const lang = parsed.lang;
  if (!parsed.near) return { places: await _request(env, parsed.what, { limit: LIMIT, lang }), ref: null };
  const ref = _refOf((await _request(env, parsed.near, { limit: 1, lang }))[0]);
  if (!ref) return { places: await _request(env, parsed.q, { limit: LIMIT, lang }), ref: null };
  const box = boxAround(ref, _radius(ref));
  let places = await _request(env, parsed.what, { box, limit: LIMIT, lang });
  if (!places.length) places = await _request(env, parsed.q, { limit: LIMIT, lang });
  return { places: _withDistance(places, ref), ref };
};

// Places of a kind inside a box, for the places-in-view fallback: Nominatim reads the word as a category ("restaurant",
// "boulangerie"); Photon also narrows to one OSM tag ("amenity:restaurant").
export const searchBox = (env, q, box, { limit = LIMIT, lang = "", tag = "" } = {}) => _request(env, q, { box, limit, lang, tag });

export const lookupArea = async (env, what, box, ref, lang = "") => ({
  places: _withDistance(await _request(env, what, { box, limit: LIMIT, lang }), ref),
  ref,
});

export const fitBounds = ({ places, ref }) => {
  const first = places[0];
  if (!first) return ref ? boundsOf([ref]) : null;
  const near = places.filter((p) => distanceM(first, p) <= 50000);
  const points = [...near, ref].filter(Boolean);
  if (places.length === 1 && first.rank < AREA_RANK && first.bbox) {
    points.push({ lat: first.bbox.south, lon: first.bbox.west }, { lat: first.bbox.north, lon: first.bbox.east });
  }
  return boundsOf(points);
};

// Place search for the directions' From/To fields, biased towards a point when one is given.
export const searchPlaces = (env, q, { near = null, lang = "", limit = 5 } = {}) => {
  const center = near && isLatLon(near.lat, near.lon) ? { lat: Math.round(near.lat * 100) / 100, lon: Math.round(near.lon * 100) / 100 } : null;
  return _request(env, q, { bias: center ? boxAround(center, BIAS_RADIUS_M) : null, limit, lang });
};

// Whether the place search server allows search-as-you-type: the public Nominatim server's policy forbids it.
export const allowsAutocomplete = () => !(config.geocoder === "nominatim" && new URL(geocoderBase()).hostname === GEOCODERS.nominatim.publicHost);

// The address at a point ("what's here?"), from the configured geocoder's reverse endpoint.
export const reverseGeocode = (env, { lat, lon }, lang = "") => {
  if (!isLatLon(lat, lon)) return Promise.resolve(null);
  const base = geocoderBase();
  const photon = config.geocoder === "photon";
  const params = photon
    ? new URLSearchParams({ lat: _fixed(lat), lon: _fixed(lon), limit: "1" })
    : new URLSearchParams({ lat: _fixed(lat), lon: _fixed(lon), format: "jsonv2", addressdetails: "1", extratags: "1", zoom: "18" });
  if (geoLang(lang)) params.set(photon ? "lang" : "accept-language", geoLang(lang));
  const url = `${base}/reverse?${params}`;
  return _cachedFetch(env, url, base, (data) => (photon ? _list(data, true)[0] : _fromNominatim(data)) || null);
};

const _strings = (obj) =>
  Object.entries(obj && typeof obj === "object" ? obj : {}).filter(([k, v]) => typeof v === "string" && k.length <= MAX_TAG_KEY && v);

const _tags = (r) => {
  const tags = Object.fromEntries([..._strings(r.namedetails), ..._strings(r.extratags)].map(([k, v]) => [k, v.slice(0, MAX_TAG_VALUE)]));
  const cat = String(r.category || r.class || "");
  if (cat && r.type && !tags[cat]) tags[cat] = String(r.type);
  return tags;
};

const _detailed = (r) => {
  const place = _fromNominatim(r);
  return place && { ...place, tags: _tags(r), addressParts: Object.fromEntries(_strings(r.address)), display: String(r.display_name || "") };
};

// One OpenStreetMap object ("node/123", "way/…", "relation/…") with all the tags Nominatim knows, for the place page.
// Photon has no lookup, so with Photon this asks the public Nominatim server (same throttle and cache).
export const lookupOsm = (osm, { fetch, cache, lang = "" } = {}) => {
  const m = OSM_ID.exec(String(osm || ""));
  if (!m) return Promise.resolve(null);
  const base = config.geocoder === "nominatim" ? geocoderBase() : GEOCODERS.nominatim.url;
  const params = new URLSearchParams({
    osm_ids: `${m[1][0].toUpperCase()}${m[2]}`,
    format: "jsonv2",
    addressdetails: "1",
    extratags: "1",
    namedetails: "1",
  });
  const gl = geoLang(String(lang || "").slice(0, 2).toLowerCase());
  if (gl) params.set("accept-language", gl);
  const url = `${base}/lookup?${params}`;
  return _cachedFetch({ fetch, cache }, url, base, (data) => (Array.isArray(data) ? _detailed(data[0]) : null) || null);
};

export const isOsmId = (osm) => OSM_ID.test(String(osm || ""));

const OUTLINE_DETAIL = 600;
const OUTLINE_MIN_DEG = 0.00005;
const OUTLINE_MAX_POINTS = 4000;

const _ring = (coords) =>
  (Array.isArray(coords) ? coords : [])
    .map((c) => (Array.isArray(c) ? [Number(Number(c[1]).toFixed(5)), Number(Number(c[0]).toFixed(5))] : null))
    .filter((p) => p && isLatLon(p[0], p[1]));

const _outerRings = (geo) => {
  if (geo?.type === "Polygon") return [_ring(geo.coordinates?.[0])];
  if (geo?.type === "MultiPolygon" && Array.isArray(geo.coordinates)) return geo.coordinates.map((poly) => _ring(poly?.[0]));
  return [];
};

const _thin = (rings) => {
  const kept = rings.filter((r) => r.length > 2);
  const total = kept.reduce((n, r) => n + r.length, 0);
  if (total <= OUTLINE_MAX_POINTS) return kept;
  const step = Math.ceil(total / OUTLINE_MAX_POINTS);
  return kept.map((r) => r.filter((_, i) => i % step === 0 || i === r.length - 1)).filter((r) => r.length > 2);
};

export const outlineOsm = (osm, { fetch, cache, bbox = null } = {}) => {
  const m = OSM_ID.exec(String(osm || ""));
  if (!m || m[1] === "node") return Promise.resolve([]);
  const base = config.geocoder === "nominatim" ? geocoderBase() : GEOCODERS.nominatim.url;
  const diag = bbox ? Math.hypot(bbox.north - bbox.south, bbox.east - bbox.west) : 0.1;
  const params = new URLSearchParams({
    osm_ids: `${m[1][0].toUpperCase()}${m[2]}`,
    format: "jsonv2",
    polygon_geojson: "1",
    polygon_threshold: Math.max(OUTLINE_MIN_DEG, diag / OUTLINE_DETAIL).toFixed(5),
  });
  return _cachedFetch({ fetch, cache }, `${base}/lookup?${params}`, base, (data) => _thin(_outerRings(Array.isArray(data) ? data[0]?.geojson : null)));
};
