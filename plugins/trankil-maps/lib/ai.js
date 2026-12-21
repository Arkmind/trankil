import { MODES } from "./directions/osrm.js";
import { findPlaces, routeBetween } from "./directions/routes.js";
import { formatDistance } from "./render.js";

const NS = "trankil-maps-slot";
const OSM = "https://www.openstreetmap.org";
const OSM_TYPE = /^(?:node|way|relation)\/\d+$/;
const ROUTE_ENGINE = { car: "fossgis_osrm_car", bike: "fossgis_osrm_bike", foot: "fossgis_osrm_foot" };
const HOW = { car: "By car", bike: "By bike", foot: "On foot" };
const MAX_TEXT = 120;
const MAX_PLACES = 3;

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const text = slot.t?.(full, vars, locale);
  return typeof text === "string" && text !== full ? text : "";
};

const _text = (raw) => String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);

const _quote = (raw) => JSON.stringify(_text(raw));

const _mode = (raw) => (MODES.includes(raw) ? raw : "car");

const _osm = (place) => (OSM_TYPE.test(String(place?.osm || "")) ? `${OSM}/${place.osm}` : "");

const _where = (p) => [...new Set([p.name, ...String(p.addr || "").split(", ")].filter(Boolean))].join(", ");

const _line = (p) => `${_where(p)} (${[p.cat, p.type].filter(Boolean).join(" ") || "place"}; ${p.lat.toFixed(5)}, ${p.lon.toFixed(5)})`;

const _clock = (seconds) => {
  const total = Math.max(1, Math.round(seconds / 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return { h, m };
};

const _english = (seconds) => {
  const { h, m } = _clock(seconds);
  return [h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ");
};

const _duration = (slot, seconds, locale) => {
  const { h, m } = _clock(seconds);
  return _say(slot, !h ? "app.dur.m" : m ? "app.dur.hm" : "app.dur.h", { h, m }, locale);
};

const _directions = (mode, from, to) =>
  `${OSM}/directions?engine=${ROUTE_ENGINE[mode]}&route=${from.lat.toFixed(5)}%2C${from.lon.toFixed(5)}%3B${to.lat.toFixed(5)}%2C${to.lon.toFixed(5)}`;

const _route = async (args) => {
  try {
    return await routeBetween(args);
  } catch (err) {
    if (err?.code === "not-found") return { failed: true };
    throw err;
  }
};

const _placeTool = (slot) => ({
  name: "find_place",
  group: "maps",
  use: "find where a place or an address is: its full address, kind and coordinates",
  description:
    "Find a place, a business or an address on OpenStreetMap: its name, full address, kind and coordinates, best match first (up to three). The OpenStreetMap pages are added as new numbered results.",
  parameters: {
    type: "object",
    properties: { query: { type: "string", description: "The place, with its town when you know it, like Musée d'Orsay Paris or 10 rue de Rivoli, Paris." } },
    required: ["query"],
  },
  call: (args) => `maps.place(${_quote(args?.query)})`,
  run: async (args, ctx) => {
    const locale = ctx?.locale;
    const query = _text(args?.query);
    if (query.length < 2) return { text: "Call find_place with a place or an address." };
    const places = (await findPlaces(query, { lang: ctx?.lang, limit: MAX_PLACES })).filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon));
    if (!places.length) return { text: `OpenStreetMap has no place matching "${query}".`, summary: _say(slot, "ai.noPlace", { place: query }, locale) };
    const sources = places
      .filter((p) => _osm(p))
      .map((p) => ({ title: `${p.name || p.addr} - OpenStreetMap`, url: _osm(p), snippet: _line(p), name: "OpenStreetMap" }));
    return { text: `On OpenStreetMap:\n${places.map(_line).join("\n")}`, summary: _where(places[0]), sources };
  },
});

const _routeTool = (slot) => ({
  name: "route",
  group: "maps",
  use: "distance and travel time between two places by car, bike or on foot",
  description:
    "Distance and travel time between two places by car, bike or on foot, from OpenStreetMap routing, with the main roads taken. The OpenStreetMap directions page is added as a new numbered result.",
  parameters: {
    type: "object",
    properties: {
      from: { type: "string", description: "Where to start: a place or an address, with its town." },
      to: { type: "string", description: "Where to go." },
      mode: { type: "string", enum: MODES, description: "car (default), bike or foot." },
    },
    required: ["from", "to"],
  },
  call: (args) => `maps.route(${_quote(args?.from)}, ${_quote(args?.to)}${_mode(args?.mode) !== "car" ? `, "${args.mode}"` : ""})`,
  run: async (args, ctx) => {
    const locale = ctx?.locale;
    const from = _text(args?.from);
    const to = _text(args?.to);
    const mode = _mode(args?.mode);
    if (from.length < 2 || to.length < 2) return { text: "Call route with a start and a destination." };
    const found = await _route({ from, to, mode, lang: ctx?.lang });
    const lost = found.failed ? "" : !found.from ? from : !found.to ? to : "";
    if (lost) return { text: `OpenStreetMap could not find "${lost}".`, summary: _say(slot, "ai.noPlace", { place: lost }, locale) };
    if (found.failed || !found.route) return { text: `There is no ${mode} route between "${from}" and "${to}".`, summary: _say(slot, "ai.noRoute", {}, locale) };
    const { distance, duration, summary } = found.route;
    const km = Math.round(distance / 100) / 10;
    const line = `${HOW[mode]} from ${_where(found.from)} to ${_where(found.to)}: ${km} km, about ${_english(duration)}${summary ? `, via ${summary}` : ""}.`;
    const vars = { from: found.from.name, to: found.to.name, distance: formatDistance(distance, locale), mode: _say(slot, `ai.modes.${mode}`, {}, locale), time: _duration(slot, duration, locale) };
    return {
      text: line,
      summary: _say(slot, "ai.route", vars, locale),
      sources: [{ title: `${found.from.name} → ${found.to.name} - OpenStreetMap`, url: _directions(mode, found.from, found.to), snippet: line, name: "OpenStreetMap" }],
    };
  },
});

export const toolsFor = (slot) => [_placeTool(slot), _routeTool(slot)];
