import { fetchJson } from "../_kit/kit.js";
import { MODES, matchesStation } from "./parse.js";

export const DEFAULT_BASE_URL = "https://api.sncf.com/v1/coverage/sncf";
const ID_PATTERN = /^[A-Za-z0-9_:.-]{1,120}$/;
const NAIVE_DT = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?$/;
const PLACES_COUNT = 6;
const BOARD_COUNT = 12;

const _auth = (apiKey) => ({ Authorization: `Basic ${btoa(`${apiKey}:`)}` });

export const naiveMs = (value) => {
  const m = String(value || "").match(NAIVE_DT);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : null;
};

export const findStation = async (context, { baseUrl, apiKey }, station) => {
  const url = `${baseUrl}/places?q=${encodeURIComponent(station)}&type[]=stop_area&count=${PLACES_COUNT}`;
  const data = await fetchJson(context, url, { headers: _auth(apiKey) });
  const place = (data?.places || []).find(
    (p) => p?.embedded_type === "stop_area" && ID_PATTERN.test(p.stop_area?.id || "") && matchesStation(station, p.stop_area),
  );
  if (!place) return null;
  return { id: place.stop_area.id, name: String(place.stop_area.name || place.name || "") };
};

const _cleanPlace = (value) => String(value || "").replace(/\s*\([^)]*\)\s*$/, "").trim();

const _disruptionsFor = (item, byId) =>
  [...(item?.links || []), ...(item?.display_informations?.links || [])]
    .filter((l) => l?.type === "disruption" && l.id)
    .map((l) => byId.get(l.id))
    .filter(Boolean);

const _cancelled = (disruptions, item, mode) => {
  const statusKey = mode === MODES.ARRIVALS ? "arrival_status" : "departure_status";
  const stopId = item?.stop_point?.id;
  return disruptions.some((d) => {
    const stops = (d.impacted_objects || []).flatMap((o) => o?.impacted_stops || []);
    const here = stops.filter((s) => !stopId || s?.stop_point?.id === stopId);
    if (here.some((s) => s?.[statusKey] === "deleted")) return true;
    return d.severity?.effect === "NO_SERVICE" && !here.length;
  });
};

const _row = (item, mode, byId, stationName) => {
  const info = item?.display_informations || {};
  const sdt = item?.stop_date_time || {};
  const kind = mode === MODES.ARRIVALS ? "arrival" : "departure";
  const base = naiveMs(sdt[`base_${kind}_date_time`]) ?? naiveMs(sdt[`${kind}_date_time`]);
  const real = naiveMs(sdt[`${kind}_date_time`]);
  if (base === null) return null;
  const realtime = sdt.data_freshness === "realtime";
  const direction = _cleanPlace(info.direction);
  const place = mode === MODES.ARRIVALS && direction === _cleanPlace(stationName) ? _cleanPlace(info.name) : direction;
  const cancelled = _cancelled(_disruptionsFor(item, byId), item, mode);
  const delay = real !== null ? Math.round((real - base) / 60000) : 0;
  return {
    time: base,
    place: place || direction,
    service: [info.commercial_mode, info.headsign || info.trip_short_name].filter(Boolean).join(" "),
    platform: String(item?.stop_point?.platform_code || "").trim(),
    status: cancelled ? "cancelled" : !realtime ? "scheduled" : delay > 0 ? "late" : "ontime",
    delay,
  };
};

export const fetchBoard = async (context, { baseUrl, apiKey }, stationId, mode, stationName, limit) => {
  const url = `${baseUrl}/stop_areas/${stationId}/${mode}?count=${BOARD_COUNT}&data_freshness=realtime&depth=1`;
  const data = await fetchJson(context, url, { headers: _auth(apiKey) });
  const byId = new Map();
  for (const d of data?.disruptions || []) {
    for (const key of [d?.id, d?.uri, d?.disruption_id]) if (key) byId.set(key, d);
  }
  const items = data?.[mode] || [];
  return {
    now: naiveMs(data?.context?.current_datetime),
    timezone: String(data?.context?.timezone || ""),
    rows: items.map((item) => _row(item, mode, byId, stationName)).filter(Boolean).slice(0, limit),
  };
};
