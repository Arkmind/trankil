import { config } from "../config.js";
import { bboxOf, decodePolyline, lengthM, roundPoint, simplify } from "./polyline.js";
import { coordKey, fail, getJson, makeThrottle, once } from "./queue.js";

export const TRANSIT_TTL_MS = 2 * 60 * 1000;
export const QUOTA_TTL_MS = 2 * 24 * 60 * 60 * 1000;
export const DAILY_QUOTA = 600;
const ASK_ITINERARIES = 3;
const MAX_ITINERARIES = 5;
const MAX_LEGS = 20;
const MAX_LEG_POINTS = 400;
const MAX_ALERTS = 3;
const MAX_ALERT_TEXT = 600;
const MAX_NAME = 120;
const INTERVAL_MS = 1000;
const MAX_QUEUE_MS = 3000;
const FETCH_TIMEOUT_MS = 12000;
const MODE = /^[A-Z][A-Z_]{1,23}$/;
const HEX = /^#?([0-9a-f]{6})$/i;
const TZ = /^[A-Za-z]+(?:\/[A-Za-z0-9_+-]+){0,2}$/;
const TRANSITOUS = { text: "Transitous", href: "https://transitous.org/sources/" };
const MOTIS = { text: "MOTIS", href: "https://github.com/motis-project/motis" };

const _throttle = makeThrottle(MAX_QUEUE_MS);
const _once = once();
let _day = { key: "", count: 0 };

export const resetTransit = () => {
  _throttle.reset();
  _once.reset();
  _day = { key: "", count: 0 };
};

const _isTransitous = () => /(^|\.)transitous\.org$/.test(new URL(config.transitUrl).hostname);

export const transitAttribution = () => ({ ...(_isTransitous() ? TRANSITOUS : MOTIS) });

const _today = () => new Date().toISOString().slice(0, 10);

const _quotaLeft = async (env) => {
  if (!_isTransitous()) return true;
  const key = _today();
  if (_day.key !== key) _day = { key, count: Number(await env.quota?.get(key)) || 0 };
  return _day.count < DAILY_QUOTA;
};

const _useQuota = async (env) => {
  if (!_isTransitous()) return;
  _day.count++;
  await env.quota?.set(_day.key, _day.count, QUOTA_TTL_MS);
};

export const planUrl = ({ from, to, time, arriveBy, lang }) => {
  const params = new URLSearchParams({
    fromPlace: `${from[0].toFixed(5)},${from[1].toFixed(5)}`,
    toPlace: `${to[0].toFixed(5)},${to[1].toFixed(5)}`,
    numItineraries: String(ASK_ITINERARIES),
    language: lang,
  });
  if (time) params.set("time", time);
  if (arriveBy) params.set("arriveBy", "true");
  return `${config.transitUrl}/api/v6/plan?${params}`;
};

const _str = (v, max = MAX_NAME) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

const _num = (v) => (Number.isFinite(v) ? v : 0);

const _iso = (v) => {
  const ms = Date.parse(typeof v === "string" ? v : "");
  return Number.isFinite(ms) ? new Date(ms).toISOString() : "";
};

const _color = (v) => {
  const m = HEX.exec(typeof v === "string" ? v.trim() : "");
  return m ? `#${m[1].toLowerCase()}` : "";
};

const _at = (p) => (Number.isFinite(p?.lat) && Number.isFinite(p?.lon) ? roundPoint([p.lat, p.lon]) : null);

const _name = (p, names) => {
  if (p?.vertexType === "NORMAL" && p?.name === "START") return names.start;
  if (p?.vertexType === "NORMAL" && p?.name === "END") return names.end;
  return _str(p?.name);
};

const _endpoint = (p, which, fallback, names) => ({
  name: _name(p, names),
  time: _iso(which === "start" ? p?.departure : p?.arrival) || fallback.time,
  scheduled: _iso(which === "start" ? p?.scheduledDeparture : p?.scheduledArrival) || fallback.scheduled,
  at: _at(p),
});

const _alerts = (list) => {
  const seen = new Set();
  const out = [];
  for (const a of Array.isArray(list) ? list : []) {
    const title = _str(a?.headerText, MAX_NAME);
    const text = _str(a?.descriptionText, MAX_ALERT_TEXT);
    const id = `${title}|${text}`;
    if ((!title && !text) || seen.has(id)) continue;
    seen.add(id);
    out.push({ title, text });
    if (out.length >= MAX_ALERTS) break;
  }
  return out;
};

const _distance = (line, l) => {
  if (line.length > 1) return lengthM(line);
  const a = _at(l?.from);
  const b = _at(l?.to);
  return a && b ? lengthM([a, b]) : 0;
};

const _leg = (l, names) => {
  const mode = MODE.test(String(l?.mode || "")) ? l.mode : "OTHER";
  const precision = Number.isInteger(l?.legGeometry?.precision) ? l.legGeometry.precision : 6;
  const line = decodePolyline(l?.legGeometry?.points, precision);
  const walk = mode === "WALK";
  const leg = {
    mode,
    line: walk ? "" : _str(l?.routeShortName) || _str(l?.displayName) || _str(l?.routeLongName),
    color: walk ? "" : _color(l?.routeColor),
    textColor: walk ? "" : _color(l?.routeTextColor),
    headsign: walk ? "" : _str(l?.headsign),
    agency: walk ? "" : _str(l?.agencyName),
    from: _endpoint(l?.from, "start", { time: _iso(l?.startTime), scheduled: _iso(l?.scheduledStartTime) }, names),
    to: _endpoint(l?.to, "end", { time: _iso(l?.endTime), scheduled: _iso(l?.scheduledEndTime) }, names),
    duration: Math.round(_num(l?.duration)),
    distance: Math.round(Number.isFinite(l?.distance) ? l.distance : _distance(line, l)),
    stops: Array.isArray(l?.intermediateStops) ? l.intermediateStops.length : 0,
    realtime: l?.realTime === true,
    geometry: simplify(line, MAX_LEG_POINTS).map(roundPoint),
  };
  if (!walk && l?.cancelled === true) leg.cancelled = true;
  const alerts = walk ? [] : _alerts(l?.alerts);
  if (alerts.length) leg.alerts = alerts;
  return leg;
};

const _itinerary = (it, names) => {
  const legs = (Array.isArray(it?.legs) ? it.legs : []).slice(0, MAX_LEGS).map((l) => _leg(l, names));
  if (!legs.length) return null;
  const tz = [it.legs[0]?.from?.tz, it.legs[0]?.to?.tz].find((z) => typeof z === "string" && TZ.test(z)) || "";
  const points = legs.flatMap((l) => l.geometry);
  return {
    duration: Math.round(_num(it.duration)),
    start: _iso(it.startTime) || legs[0].from.time,
    end: _iso(it.endTime) || legs[legs.length - 1].to.time,
    transfers: Number.isInteger(it.transfers) ? it.transfers : Math.max(0, legs.filter((l) => l.mode !== "WALK").length - 1),
    walk: legs.filter((l) => l.mode === "WALK").reduce((sum, l) => sum + l.distance, 0),
    tz,
    bbox: bboxOf(points),
    legs,
  };
};

const _slim = (list, names, max) =>
  (Array.isArray(list) ? list : [])
    .map((it) => _itinerary(it, names))
    .filter(Boolean)
    .slice(0, max);

export const slimPlan = (body, names) => [..._slim(body?.itineraries, names, MAX_ITINERARIES), ..._slim(body?.direct, names, 1)];

// Journeys from MOTIS (Transitous by default): cached two minutes, at most DAILY_QUOTA upstream requests a day on Transitous.
export const getTransit = async (env, query, names) => {
  const key = `${config.transitUrl}|${coordKey(query.from)}|${coordKey(query.to)}|${query.time || "now"}|${query.arriveBy ? 1 : 0}|${query.lang}`;
  const cached = await env.cache?.get(key);
  if (cached) return cached;
  return _once(key, async () => {
    if (!(await _quotaLeft(env))) throw fail("quota", "daily transit quota reached");
    await _throttle(_isTransitous() ? INTERVAL_MS : 0);
    if (!(await _quotaLeft(env))) throw fail("quota", "daily transit quota reached");
    await _useQuota(env);
    const { status, ok, body } = await getJson(env, planUrl(query), FETCH_TIMEOUT_MS);
    if (!ok || !body || typeof body !== "object") throw fail("upstream", `HTTP ${status}`);
    const itineraries = slimPlan(body, names);
    await env.cache?.set(key, itineraries);
    return itineraries;
  });
};
