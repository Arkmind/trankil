const TIMEOUT_MS = 8000;
const LANDED_GRACE_MS = 30 * 60 * 1000;

export const GATEWAYS = {
  rapidapi: {
    base: "https://aerodatabox.p.rapidapi.com",
    headers: (key) => ({ "X-RapidAPI-Key": key, "X-RapidAPI-Host": "aerodatabox.p.rapidapi.com" }),
  },
  apimarket: {
    base: "https://prod.api.market/api/v1/aedbx/aerodatabox",
    headers: (key) => ({ "x-api-market-key": key }),
  },
  direct: {
    base: "https://api.aerodatabox.com",
    headers: (key) => ({ "X-Api-Key": key }),
  },
};

export const DEFAULT_GATEWAY = "rapidapi";

export const timeMs = (t) => {
  const raw = typeof t === "string" ? t : t?.utc;
  if (!raw) return null;
  const ms = Date.parse(String(raw).trim().replace(" ", "T"));
  return Number.isFinite(ms) ? ms : null;
};

const _localClock = (t) => String(t?.local || "").match(/[ T](\d{2}:\d{2})/)?.[1] || "";

const _validZone = (tz) => {
  if (!tz) return "";
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return "";
  }
};

const _end = (move, isArrival) => {
  const best = move?.runwayTime || move?.revisedTime || (isArrival ? move?.predictedTime : null) || move?.scheduledTime;
  const airport = move?.airport || {};
  return {
    code: String(airport.iata || airport.icao || "").toUpperCase(),
    name: String(airport.shortName || airport.name || ""),
    city: String(airport.municipalityName || ""),
    tz: _validZone(airport.timeZone),
    at: timeMs(best),
    scheduled: timeMs(move?.scheduledTime),
    clock: _localClock(best),
    scheduledClock: _localClock(move?.scheduledTime),
    terminal: String(move?.terminal || "").trim(),
    gate: String(move?.gate || "").trim(),
    belt: String(move?.baggageBelt || "").trim(),
    live: Array.isArray(move?.quality) && move.quality.includes("Live"),
  };
};

export const normalize = (leg) => ({
  number: String(leg?.number || "").trim(),
  airline: String(leg?.airline?.name || "").trim(),
  aircraft: String(leg?.aircraft?.model || "").trim(),
  status: String(leg?.status || "Unknown"),
  codeshare: leg?.codeshareStatus === "IsCodeshared",
  updated: timeMs(leg?.lastUpdatedUtc),
  dep: _end(leg?.departure, false),
  arr: _end(leg?.arrival, true),
});

export const pickLeg = (legs, now) => {
  const usable = legs.filter((l) => l.dep.code && l.arr.code && l.dep.at !== null).sort((a, b) => a.dep.at - b.dep.at);
  if (!usable.length) return null;
  const current = usable.find((l) => l.dep.at <= now && (l.arr.at ?? l.dep.at) + LANDED_GRACE_MS >= now);
  return current || usable.find((l) => l.dep.at > now) || usable[usable.length - 1];
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const fetchFlights = async (context, gatewayName, apiKey, flightId, date = "") => {
  const gateway = GATEWAYS[gatewayName] || GATEWAYS[DEFAULT_GATEWAY];
  const day = DATE.test(date) ? `/${date}` : "";
  const url = `${gateway.base}/flights/number/${encodeURIComponent(flightId)}${day}?withAircraftImage=false&withLocation=false`;
  const res = await context.fetch(url, {
    headers: { Accept: "application/json", ...gateway.headers(apiKey) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 204) return [];
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  const data = await res.json();
  return (Array.isArray(data) ? data : []).map(normalize);
};
