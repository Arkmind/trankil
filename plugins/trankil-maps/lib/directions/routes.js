import { json } from "../../_kit/kit.js";
import { config } from "../config.js";
import { isLatLon } from "../geo.js";
import { MAX_QUERY, PLACES_TTL_MS, allowsAutocomplete, reverseGeocode, searchPlaces } from "../geocode.js";
import { placeIcon } from "../icons.js";
import { MODES, ROUTE_TTL_MS, getRoutes, localizeRoutes, resetRouting, routingAttribution } from "./osrm.js";
import { roundCoord } from "./queue.js";
import { QUOTA_TTL_MS, TRANSIT_TTL_MS, getTransit, resetTransit, transitAttribution } from "./transit.js";

const NS = "trankil-maps-slot";
const FOLDER = "trankil-maps";
const STATUS = Object.freeze({ "bad-request": 400, "not-found": 404, disabled: 404, busy: 429, quota: 503, upstream: 502 });
const POINT = /^\s*(-?\d{1,3}(?:\.\d{1,12})?)\s*,\s*(-?\d{1,3}(?:\.\d{1,12})?)\s*$/;
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})$/;
const MAX_PLACES = 5;
const MIN_COMPLETE = 3;
const MAX_PAST_MS = 24 * 60 * 60 * 1000;
const MAX_FUTURE_MS = 90 * 24 * 60 * 60 * 1000;
const AREA_CATS = new Set(["boundary", "place"]);

const _env = { fetch: null, routes: null, transit: null, quota: null, places: null };

export function initDirections(ctx) {
  if (!ctx) return;
  const folder = ctx.pluginId || ctx.id || FOLDER;
  _env.fetch = ctx.fetch ?? _env.fetch;
  _env.routes = ctx.useCache?.(`ext:${folder}:routes`, ROUTE_TTL_MS) ?? _env.routes;
  _env.transit = ctx.useCache?.(`ext:${folder}:transit`, TRANSIT_TTL_MS) ?? _env.transit;
  _env.quota = ctx.useCache?.(`ext:${folder}:transit-quota`, QUOTA_TTL_MS) ?? _env.quota;
  _env.places = ctx.useCache?.(`ext:${folder}:places`, PLACES_TTL_MS) ?? _env.places;
}

export function resetDirections() {
  resetRouting();
  resetTransit();
}

const _point = (raw) => {
  const m = POINT.exec(String(raw ?? "").slice(0, 64));
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  return isLatLon(lat, lon) ? [lat, lon] : null;
};

const _optionalPoint = (raw) => (raw === null || raw === "" ? null : (_point(raw) ?? undefined));

const _lang = (raw) => (/^fr(?:[-_][a-z]{2})?$/i.test(String(raw || "").trim()) ? "fr" : "en");

const _text = (raw) =>
  String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const _time = (raw) => {
  if (raw === null || raw === "") return "";
  const text = String(raw).trim();
  if (text.length > 40 || !ISO_TIME.test(text)) return null;
  const ms = Date.parse(text);
  const now = Date.now();
  if (!Number.isFinite(ms) || ms < now - MAX_PAST_MS || ms > now + MAX_FUTURE_MS) return null;
  return new Date(Math.floor(ms / 60000) * 60000).toISOString();
};

const _flag = (raw) => (raw === null || raw === "" || raw === "0" || raw === "false" ? false : raw === "1" || raw === "true" ? true : null);

const _tr = (self, lang) => (key, vars) => {
  const t = self?.t;
  return typeof t === "function" ? String(t(`${NS}.${key}`, vars, lang)) : `${NS}.${key}`;
};

const _humanize = (raw) => {
  const text = String(raw || "").replace(/[_:]+/g, " ").trim();
  return text ? text[0].toUpperCase() + text.slice(1) : "";
};

const _kind = (tr, place) => {
  const types = [AREA_CATS.has(place.cat) ? place.kind : "", place.type !== "yes" ? place.type : "", place.cat].filter(Boolean);
  for (const type of types) {
    const text = tr(`types.${type}`);
    if (text && text !== `${NS}.types.${type}`) return text;
  }
  return _humanize(types[0]);
};

const _label = (p) =>
  [p.addr, p.city, p.state && (!p.city || p.city === p.name) ? p.state : "", p.country]
    .filter((part, i, all) => part && part !== p.name && all.indexOf(part) === i)
    .join(", ");

const _brief = (tr, p) => ({
  name: p.name,
  label: _label(p),
  at: [Number(p.lat.toFixed(6)), Number(p.lon.toFixed(6))],
  osm: p.osm || `${p.osmType}/${p.osmId}`,
  kind: _kind(tr, p),
  ...(p.icon ? { icon: p.icon, group: p.group } : placeIcon(p)),
});

const _bad = () => json({ ok: false, error: "bad-request" }, 400);

const _error = (err, what) => {
  const code = STATUS[err?.code] ? err.code : "upstream";
  console.debug(`[${NS}] ${what}: ${err?.message || err}`);
  return json({ ok: false, error: code }, STATUS[code]);
};

const _places = () => ({ fetch: _env.fetch, cache: _env.places });

const _spot = (p) => (p ? { name: p.name, addr: [p.addr, p.city, p.country].filter(Boolean).join(", "), lat: p.lat, lon: p.lon, osm: p.osm, cat: p.cat, type: p.type } : null);

export const findPlaces = async (q, { lang = "", limit = 3 } = {}) => {
  const text = _text(q).slice(0, MAX_QUERY);
  if (text.length < 2) return [];
  return (await searchPlaces(_places(), text, { lang: _lang(lang), limit: Math.min(MAX_PLACES, Math.max(1, limit)) })).map(_spot);
};

export const routeBetween = async ({ from, to, mode = "car", lang = "" } = {}) => {
  if (!MODES.includes(mode)) return { from: null, to: null, route: null };
  const [start] = await findPlaces(from, { lang, limit: 1 });
  const [end] = start ? await searchPlaces(_places(), _text(to).slice(0, MAX_QUERY), { near: start, lang: _lang(lang), limit: 1 }).then((list) => list.map(_spot)) : [];
  if (!start || !end) return { from: start || null, to: end || null, route: null };
  const routes = await getRoutes({ fetch: _env.fetch, cache: _env.routes }, { mode, from: roundCoord([start.lat, start.lon]), to: roundCoord([end.lat, end.lon]) });
  const best = routes[0];
  return { from: start, to: end, route: best ? { distance: best.distance, duration: best.duration, summary: best.summary } : null };
};

export const directionRoutes = [
  {
    method: "get",
    path: "/route",
    rateLimit: true,
    async handler(req) {
      const params = new URL(req.url).searchParams;
      const from = _point(params.get("from"));
      const to = _point(params.get("to"));
      const mode = params.get("mode") || "car";
      if (!from || !to || !MODES.includes(mode)) return _bad();
      const lang = _lang(params.get("lang"));
      try {
        const routes = await getRoutes({ fetch: _env.fetch, cache: _env.routes }, { mode, from: roundCoord(from), to: roundCoord(to) });
        return json({ ok: true, mode, routes: localizeRoutes(routes, _tr(this, lang), lang), attribution: routingAttribution() });
      } catch (err) {
        return _error(err, `route (${mode})`);
      }
    },
  },
  {
    method: "get",
    path: "/transit",
    rateLimit: true,
    async handler(req) {
      if (!config.transit) return json({ ok: false, error: "disabled" }, 404);
      const params = new URL(req.url).searchParams;
      const from = _point(params.get("from"));
      const to = _point(params.get("to"));
      const time = _time(params.get("time"));
      const arriveBy = _flag(params.get("arriveBy"));
      if (!from || !to || time === null || arriveBy === null) return _bad();
      const lang = _lang(params.get("lang"));
      const tr = _tr(this, lang);
      const names = { start: tr("directions.start"), end: tr("directions.end") };
      const query = { from: roundCoord(from), to: roundCoord(to), time, arriveBy: Boolean(time) && arriveBy, lang };
      try {
        const itineraries = await getTransit({ fetch: _env.fetch, cache: _env.transit, quota: _env.quota }, query, names);
        if (!itineraries.length) return json({ ok: false, error: "not-found" }, 404);
        return json({ ok: true, itineraries, attribution: transitAttribution() });
      } catch (err) {
        return _error(err, "transit");
      }
    },
  },
  {
    method: "get",
    path: "/geocode",
    rateLimit: true,
    async handler(req) {
      const params = new URL(req.url).searchParams;
      const q = _text(params.get("q"));
      const near = _optionalPoint(params.get("near"));
      const complete = _flag(params.get("complete"));
      if (q.length < 2 || q.length > MAX_QUERY || near === undefined || complete === null) return _bad();
      const lang = _lang(params.get("lang"));
      const autocomplete = allowsAutocomplete();
      if (complete && (!autocomplete || q.length < MIN_COMPLETE)) return json({ ok: true, places: [], autocomplete });
      try {
        const bias = near && { lat: near[0], lon: near[1] };
        const found = await searchPlaces(_places(), q, { near: bias, lang, limit: MAX_PLACES });
        const tr = _tr(this, lang);
        return json({ ok: true, places: found.slice(0, MAX_PLACES).map((p) => _brief(tr, p)), autocomplete });
      } catch (err) {
        return _error(err, "geocode");
      }
    },
  },
  {
    method: "get",
    path: "/reverse",
    rateLimit: true,
    async handler(req) {
      const params = new URL(req.url).searchParams;
      const at = _point(params.get("at"));
      if (!at) return _bad();
      const lang = _lang(params.get("lang"));
      try {
        const place = await reverseGeocode(_places(), { lat: at[0], lon: at[1] }, lang);
        if (!place) return json({ ok: false, error: "not-found" }, 404);
        return json({ ok: true, place: _brief(_tr(this, lang), place) });
      } catch (err) {
        return _error(err, "reverse");
      }
    },
  },
];
