import { PUBLIC_MIN_INTERVAL_MS, PUBLIC_ROUTING_HOST, config } from "../config.js";
import { maneuverOf, stepText } from "./instructions.js";
import { bboxOf, decodePolyline, roundPoint, simplify } from "./polyline.js";
import { coordKey, fail, getJson, makeThrottle, once } from "./queue.js";

export const ROUTE_TTL_MS = 60 * 60 * 1000;
export const MODES = Object.freeze(["car", "bike", "foot"]);
const PROFILES = { car: "driving", bike: "bike", foot: "foot" };
const MAX_ROUTES = 3;
const MAX_POINTS = 1500;
const MAX_QUEUE_MS = 3000;
const FETCH_TIMEOUT_MS = 10000;
const MAX_STEPS = 400;
const MAX_NAME = 160;
const NO_ROUTE = new Set(["NoRoute", "NoSegment", "NoMatch", "NoTrips"]);
const FOSSGIS = { text: "OSRM · FOSSGIS", href: "https://routing.openstreetmap.de/about.html" };
const OSRM = { text: "OSRM", href: "https://project-osrm.org/" };
const FIX_THE_MAP = "https://www.openstreetmap.org/fixthemap";

const _throttle = makeThrottle(MAX_QUEUE_MS);
const _once = once();

export const resetRouting = () => {
  _throttle.reset();
  _once.reset();
};

const _base = (mode) => config.routingUrl.replace("{profile}", mode);

const _isPublic = (mode) => new URL(_base(mode)).hostname === PUBLIC_ROUTING_HOST;

export const routingAttribution = () => ({ ...(_isPublic("car") ? FOSSGIS : OSRM), fix: FIX_THE_MAP });

export const routeUrl = (mode, from, to) => {
  const coords = [from, to].map(([lat, lon]) => `${lon.toFixed(5)},${lat.toFixed(5)}`).join(";");
  const params = new URLSearchParams({ overview: "full", geometries: "polyline6", steps: "true" });
  if (mode === "car") params.set("alternatives", "true");
  return `${_base(mode)}/route/v1/${PROFILES[mode]}/${coords}?${params}`;
};

const _str = (v) => (typeof v === "string" ? v.trim().slice(0, MAX_NAME) : "");

const _num = (v) => (Number.isFinite(v) ? v : 0);

const _point = (loc) => (Array.isArray(loc) && Number.isFinite(loc[0]) && Number.isFinite(loc[1]) ? roundPoint([loc[1], loc[0]]) : null);

const _step = (s) => ({
  type: _str(s?.maneuver?.type),
  modifier: _str(s?.maneuver?.modifier),
  exit: Number.isInteger(s?.maneuver?.exit) && s.maneuver.exit > 0 && s.maneuver.exit < 20 ? s.maneuver.exit : 0,
  bearing: _num(s?.maneuver?.bearing_after),
  name: _str(s?.name),
  ref: _str(s?.ref),
  destinations: _str(s?.destinations),
  mode: _str(s?.mode),
  distance: Math.round(_num(s?.distance)),
  duration: Math.round(_num(s?.duration)),
  at: _point(s?.maneuver?.location),
});

const _route = (r) => {
  const line = decodePolyline(r?.geometry, 6);
  if (line.length < 2) return null;
  const legs = Array.isArray(r.legs) ? r.legs : [];
  const steps = legs.flatMap((leg) => (Array.isArray(leg?.steps) ? leg.steps : [])).slice(0, MAX_STEPS).map(_step).filter((s) => s.at && s.type);
  return {
    distance: Math.round(_num(r.distance)),
    duration: Math.round(_num(r.duration)),
    summary: legs.map((leg) => _str(leg?.summary)).filter(Boolean).join(", "),
    geometry: simplify(line, MAX_POINTS).map(roundPoint),
    bbox: bboxOf(line),
    steps,
  };
};

const _download = async (env, mode, from, to) => {
  await _throttle(_isPublic(mode) ? PUBLIC_MIN_INTERVAL_MS : 0);
  const { status, ok, body } = await getJson(env, routeUrl(mode, from, to), FETCH_TIMEOUT_MS);
  if (NO_ROUTE.has(body?.code)) throw fail("not-found", `no route (${body.code})`);
  if (!ok || body?.code !== "Ok") throw fail("upstream", `HTTP ${status} ${body?.code || ""}`.trim());
  const routes = (Array.isArray(body.routes) ? body.routes : [])
    .slice(0, mode === "car" ? MAX_ROUTES : 1)
    .map(_route)
    .filter(Boolean);
  if (!routes.length) throw fail("not-found", "no route");
  return routes;
};

// Routes from OSRM with raw steps (cached for an hour on coordinates rounded to ~10 m), localised per request.
export const getRoutes = async (env, { mode, from, to }) => {
  const key = `${config.routingUrl}|${mode}|${coordKey(from)}|${coordKey(to)}`;
  const cached = await env.cache?.get(key);
  if (cached) return cached;
  return _once(key, async () => {
    const routes = await _download(env, mode, from, to);
    await env.cache?.set(key, routes);
    return routes;
  });
};

export const localizeRoutes = (routes, tr, lang) =>
  routes.map((r) => ({
    ...r,
    steps: r.steps.map((s) => ({ text: stepText(s, tr, lang), distance: s.distance, duration: s.duration, at: s.at, maneuver: maneuverOf(s) })),
  }));
