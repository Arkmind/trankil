import { json, safeLocale } from "../../_kit/kit.js";
import { config } from "../config.js";
import { distanceM, isLatLon } from "../geo.js";
import { placeIcon } from "../icons.js";
import { cuisines, label } from "../place/facts.js";
import { NS, categoryLabel, placeStatus } from "../render.js";
import { FALLBACK_LIMIT, FALLBACK_TTL_MS, fallbackAttribution, fallbackPlaces } from "./fallback.js";
import { CELL_TTL_MS, QUOTA_TTL_MS, cellRange, overpassAttribution, placesIn, resetOverpass } from "./overpass.js";
import { MAX_Q, filtersFor, validKind } from "./words.js";

// Places of the searched kind in the visible map (GET /inview), for the markers around the results.

export { categoryOf } from "./words.js";

const FOLDER = "trankil-maps";
export const MAX_SPAN_DEG = 0.3;
export const MAX_PLACES = 300;
// How long Overpass has before the place search is asked too; Overpass may still finish later and fill its cells.
export const SOFT_DEADLINE_MS = 3000;
const MAX_CUISINES = 3;
const MEMORY_ENTRIES = 1000;
const FALLBACK_ON = new Set(["busy", "upstream"]);
const STATUS = Object.freeze({ "bad-request": 400, "too-large": 400, disabled: 404, busy: 429, quota: 503, upstream: 502 });
const NUMBER = /^\s*-?\d{1,3}(?:\.\d{1,12})?\s*$/;
const LANG = /^[a-z]{2,3}(?:[-_][A-Za-z0-9]{2,8})?$/i;
const PRIMARY = ["amenity", "shop", "tourism", "leisure", "railway", "public_transport", "highway", "historic", "office", "craft", "healthcare", "aeroway", "natural", "landuse"];

const _memory = (ttl) => {
  const store = new Map();
  return {
    get: async (key) => {
      const hit = store.get(key);
      return hit && hit.until > Date.now() ? hit.value : null;
    },
    set: async (key, value, ttlMs = ttl) => {
      store.delete(key);
      if (store.size >= MEMORY_ENTRIES) store.delete(store.keys().next().value);
      store.set(key, { value, until: Date.now() + ttlMs });
    },
  };
};

const _env = { fetch: null, cells: _memory(CELL_TTL_MS), quota: _memory(QUOTA_TTL_MS), fallback: _memory(FALLBACK_TTL_MS), softDeadlineMs: SOFT_DEADLINE_MS };

// Called from index.js's init with degoog's plugin context: keeps its fetch and the caches. Tests may shorten the
// soft deadline.
export function initInview(ctx, { softDeadlineMs } = {}) {
  if (!ctx) return;
  _env.softDeadlineMs = Number.isFinite(softDeadlineMs) && softDeadlineMs >= 0 ? softDeadlineMs : SOFT_DEADLINE_MS;
  const folder = ctx.pluginId || ctx.id || FOLDER;
  _env.fetch = typeof ctx.fetch === "function" ? ctx.fetch : _env.fetch;
  _env.cells = ctx.useCache?.(`ext:${folder}:inview`, CELL_TTL_MS) ?? _env.cells;
  _env.quota = ctx.useCache?.(`ext:${folder}:overpass-quota`, QUOTA_TTL_MS) ?? _env.quota;
  _env.fallback = ctx.useCache?.(`ext:${folder}:inview-fallback`, FALLBACK_TTL_MS) ?? _env.fallback;
}

export const resetInview = () => resetOverpass();

const _bbox = (raw) => {
  const parts = String(raw ?? "").slice(0, 120).split(",");
  if (parts.length !== 4 || !parts.every((p) => NUMBER.test(p))) return null;
  const [west, south, east, north] = parts.map(Number);
  if (!isLatLon(south, west) || !isLatLon(north, east) || west >= east || south >= north) return null;
  return { west, south, east, north };
};

const _text = (raw) =>
  String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const _locale = (raw) => {
  const text = String(raw ?? "").trim();
  const lang = LANG.test(text) && text.slice(0, 2).toLowerCase() === "fr" ? "fr" : "en";
  const fallback = lang === "fr" ? "fr-FR" : "en-US";
  const locale = LANG.test(text) ? safeLocale(text.replace("_", "-"), fallback) : fallback;
  return { lang, locale: locale.toLowerCase().startsWith(`${lang}-`) ? locale : fallback };
};

const _rawTr = (t) => (key, vars, locale) => (typeof t === "function" ? String(t(`${NS}.${key}`, vars, locale)) : key);

const _primary = (tags) => {
  const cat = PRIMARY.find((k) => tags[k]);
  return cat ? { cat, type: tags[cat] } : { cat: "", type: "" };
};

const _cc = (tags) => {
  const raw = String(tags["addr:country"] || "").trim();
  return /^[A-Za-z]{2}$/.test(raw) ? raw.toLowerCase() : "";
};

// Overpass gives no country: the place's own addr:country, else the most common one in view, else a rough guess for
// the time zones around France (elsewhere tz.js falls back to the longitude).
const _guessCc = (lat, lon) => {
  if (lat > 49.9 && lat < 61 && lon > -10.7 && lon < 1.8 && (lon < 0.9 || lat > 50.95)) return "gb";
  if (lat > 36.9 && lat < 42.2 && lon > -9.6 && lon < -6.2) return "pt";
  if (lat > 35.9 && lat < 43.8 && lon > -9.4 && lon < 3.4) return "es";
  if (lat > 41 && lat < 51.5 && lon > -5.5 && lon < 10) return "fr";
  return "";
};

const _commonCc = (records) => {
  const counts = new Map();
  for (const r of records) {
    const cc = _cc(r.tags || {});
    if (cc) counts.set(cc, (counts.get(cc) || 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
};

const KIND_KEY = /^[a-z0-9_]{1,40}$/;

// The kind's name: this route's own words first (inview.kinds: metro stations, kinds the types table lacks), then
// the shared types table.
const _kind = (ctx, cat, type, tags) => {
  const key = cat === "railway" && tags.station === "subway" ? "subway" : type && type !== "yes" ? type : cat;
  const shared = categoryLabel(ctx.t, ctx.locale, { cat, type, kind: "" });
  return KIND_KEY.test(key) ? label(ctx.t, ctx.locale, `inview.kinds.${key}`, shared) : shared;
};

const _place = (rec, ctx) => {
  const tags = rec.tags || {};
  const { cat, type } = _primary(tags);
  const cc = _cc(tags) || ctx.cc || _guessCc(rec.lat, rec.lon);
  const status = tags.opening_hours ? placeStatus(ctx.tr, ctx.locale, { hours: tags.opening_hours, cc, lat: rec.lat, lon: rec.lon }, ctx.now) : null;
  return {
    osm: rec.osm,
    name: (ctx.lang === "fr" && tags["name:fr"]) || rec.name,
    at: [Number(rec.lat.toFixed(6)), Number(rec.lon.toFixed(6))],
    ...placeIcon({ cat, type, tags }),
    kind: _kind(ctx, cat, type, tags),
    cuisine: cuisines(ctx.t, ctx.locale, tags.cuisine).slice(0, MAX_CUISINES),
    ...(status ? { status } : {}),
  };
};

const _inBox = (box) => (r) => r.lat >= box.south && r.lat <= box.north && r.lon >= box.west && r.lon <= box.east;

// Records in the box, one per OSM object, nearest to the box's centre first, shaped for the client.
const _shape = (records, box, { t = null, locale = "en-US", lang = "en", now = Date.now() }, max) => {
  const center = { lat: (box.south + box.north) / 2, lon: (box.west + box.east) / 2 };
  const seen = new Set();
  const inView = records
    .filter(_inBox(box))
    .filter((r) => !seen.has(r.osm) && seen.add(r.osm))
    .map((r) => ({ r, d: distanceM(center, r) }))
    .sort((a, b) => a.d - b.d)
    .map(({ r }) => r);
  const shown = inView.slice(0, max);
  const ctx = { t, tr: _rawTr(t), locale, lang, now, cc: _commonCc(inView) };
  return { places: shown.map((r) => _place(r, ctx)), truncated: inView.length > shown.length };
};

// The places of a filter set in a box, from the Overpass cells.
export const placesInView = async (key, box, opts = {}) => {
  const range = cellRange(box);
  if (!range) throw Object.assign(new Error("too many cells"), { code: "too-large" });
  const records = await placesIn({ fetch: _env.fetch, cells: _env.cells, quota: _env.quota }, key, range, opts.signal ?? null);
  return { ..._shape(records, box, opts, MAX_PLACES), source: "overpass", attribution: overpassAttribution() };
};

// The same from the place search service, when Overpass cannot answer: fewer places, marked partial.
export const fallbackInView = async (filters, box, opts = {}) => {
  const { source, records } = await fallbackPlaces({ fetch: _env.fetch, cache: _env.fallback }, filters, box, opts);
  return { ..._shape(records, box, opts, FALLBACK_LIMIT), source, partial: true, attribution: fallbackAttribution(source) };
};

const _error = (code) => json({ ok: false, error: code }, STATUS[code]);

const GONE = Symbol("gone");
const LATE = Symbol("late");

const _settle = (job, who) => job.then((value) => ({ who, value }), (error) => ({ who, error }));

const _code = (err) => (STATUS[err?.code] || err?.code === "aborted" ? err.code : "upstream");

// Overpass first. When it fails, or has not answered by the soft deadline, the place search is asked too and the
// first good answer wins; the other keeps running in the background and fills its cache. Both failing gives
// Overpass's error. A visitor who leaves gets nothing more: { gone: true }.
const _resolve = async (filters, box, opts) => {
  let unhook = () => {};
  const gone = new Promise((resolve) => {
    const signal = opts.signal;
    if (signal?.aborted) return resolve(GONE);
    const leave = () => resolve(GONE);
    signal?.addEventListener?.("abort", leave, { once: true });
    unhook = () => signal?.removeEventListener?.("abort", leave);
  });
  let timer;
  const late = new Promise((resolve) => (timer = setTimeout(() => resolve(LATE), _env.softDeadlineMs)));
  const overpass = _settle(placesInView(filters.key, box, opts), "overpass");
  let fallback = null;
  const backup = () => (fallback ??= _settle(fallbackInView(filters, box, opts), "fallback"));
  try {
    const first = await Promise.race([overpass, late, gone]);
    if (first === GONE) return { gone: true };
    if (first !== LATE) {
      if (!first.error || !FALLBACK_ON.has(_code(first.error))) return first;
      const second = await Promise.race([backup(), gone]);
      if (second === GONE) return { gone: true };
      return second.error ? first : second;
    }
    const next = await Promise.race([overpass, backup(), gone]);
    if (next === GONE) return { gone: true };
    if (!next.error) return next;
    const other = await Promise.race([next.who === "overpass" ? fallback : overpass, gone]);
    if (other === GONE) return { gone: true };
    if (!other.error) return other;
    return next.who === "overpass" ? next : other;
  } finally {
    clearTimeout(timer);
    unhook();
  }
};

export const inviewRoutes = [
  {
    method: "get",
    path: "/inview",
    rateLimit: true,
    async handler(req) {
      if (!config.inview) return _error("disabled");
      const params = new URL(req.url).searchParams;
      const box = _bbox(params.get("bbox"));
      const q = _text(params.get("q"));
      const kind = _text(params.get("kind"));
      if (!box || q.length > MAX_Q || (kind && !validKind(kind))) return _error("bad-request");
      const filters = filtersFor({ q, kind });
      if (!filters) return json({ ok: true, places: [], unsupported: true });
      if (box.east - box.west > MAX_SPAN_DEG + 1e-9 || box.north - box.south > MAX_SPAN_DEG + 1e-9) return _error("too-large");
      const { lang, locale } = _locale(params.get("lang"));
      // Our own signal: it follows the visitor until we answer, so work still running after that is not cancelled.
      const mine = new AbortController();
      const leave = () => mine.abort();
      req.signal?.addEventListener?.("abort", leave, { once: true });
      if (req.signal?.aborted) mine.abort();
      const opts = { t: typeof this?.t === "function" ? this.t : null, locale, lang, now: Date.now(), signal: mine.signal };
      const out = await _resolve(filters, box, opts);
      req.signal?.removeEventListener?.("abort", leave);
      const code = out.error ? _code(out.error) : "";
      if (out.gone || code === "aborted") return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
      if (!code) return json({ ok: true, ...out.value });
      console.debug(`[${NS}] inview: ${out.error?.message || out.error}`);
      return _error(code);
    },
  },
];
