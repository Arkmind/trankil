import { SLOT_POSITIONS, json, localize, makeT, offerAiTools, queryLocale, safeLocale } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { GEOCODERS, SETTINGS_SCHEMA, config, configure } from "./lib/config.js";
import { MAX_QUERY, PLACES_TTL_MS, fitBounds, geoLang, lookup, lookupArea, parseQuery } from "./lib/geocode.js";
import { mapIntent } from "./lib/parse.js";
import { boxAround, isLatLon } from "./lib/geo.js";
import { NS, renderFragments, renderHint, renderWidget, tabResults } from "./lib/render.js";
import { TILE_STORE_TTL_MS, getTile, parseTileParams, refererFor, tileResponse } from "./lib/tiles.js";
import { directionRoutes, initDirections } from "./lib/directions/routes.js";
import { initPlace } from "./lib/place/env.js";
import { placeRoutes } from "./lib/place/routes.js";
import { categoryOf, initInview, inviewRoutes } from "./lib/inview/routes.js";
import { instancePlace } from "./lib/instance.js";
import { areaBounds, areaFocus } from "./lib/area.js";

const FOLDER = "trankil-maps";
const MAX_AREA_DEG = 0.5;
const MAX_HAS_QUERY = 1000;

const _env = { fetch: null, cache: null, tiles: null, folder: FOLDER, tileBase: `/api/plugin/${FOLDER}/tile` };

function _init(ctx) {
  if (!ctx) return;
  _env.folder = ctx.pluginId || ctx.id || FOLDER;
  _env.fetch = ctx.fetch ?? _env.fetch;
  _env.tileBase = ctx.routeUrl?.("tile") ?? `/api/plugin/${_env.folder}/tile`;
  _env.cache = ctx.useCache?.(`ext:${_env.folder}:places`, PLACES_TTL_MS) ?? _env.cache;
  _env.tiles = ctx.useCache?.(`ext:${_env.folder}:tiles`, TILE_STORE_TTL_MS) ?? _env.tiles;
  initDirections(ctx);
  initPlace(ctx);
  initInview(ctx);
}

const _provider = () => GEOCODERS[config.geocoder].label;

const _places = (fetch) => ({ fetch: fetch ?? _env.fetch, cache: _env.cache });

export const tab = {
  name: "Maps",
  settingsSchema: SETTINGS_SCHEMA,
  configure,

  init(ctx) {
    _init(ctx);
  },

  async executeSearch(query, page = 1) {
    const parsed = parseQuery(query);
    if (!parsed || parsed.nearMe || page > 1) return { results: [], totalPages: 1 };
    try {
      const result = await lookup(_places(), parsed);
      const places = areaFocus(parsed, result.places)?.places ?? result.places;
      const locale = queryLocale(parsed.lang, this.t?.defaultLocale || "en");
      const ctx = { tr: makeT(this, NS), t: this.t, locale, ref: result.ref, now: Date.now(), route: Boolean(parsed.route), mode: parsed.mode };
      return { results: tabResults(ctx, places), totalPages: 1 };
    } catch (err) {
      console.debug(`[${NS}] tab search failed: ${err?.message || err}`);
      return { results: [], totalPages: 1 };
    }
  },
};

export const slot = {
  name: "Trankil · Maps",
  description: "The map of the Maps tab: places, pins and opening hours from OpenStreetMap. Its settings are on the Maps tab.",
  position: SLOT_POSITIONS.FULL_WIDTH_ABOVE_RESULTS,
  slotPositions: [SLOT_POSITIONS.FULL_WIDTH_ABOVE_RESULTS, SLOT_POSITIONS.ABOVE_RESULTS],
  supportsNojs: true,

  get searchTypes() {
    const id = tab.id || `${_env.folder}-tab`;
    return [`tab:${id}`, id];
  },

  init(ctx) {
    _init(ctx);
    offerAiTools(slot, { tools: toolsFor(slot) });
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    return { html: await renderMap(this, query, context, { view: "tab" }) };
  },
};

const _tabId = () => tab.id || `${_env.folder}-tab`;

// The Maps tab's own address for a search, which the map card on the All tab links to.
export const mapsTabUrl = (query) => `/search?${new URLSearchParams({ q: String(query || "").trim(), type: `tab:${_tabId()}` })}`;

// The map for a search: full screen on the Maps tab (view "tab"), or the compact card on the All tab (view "card"),
// which only answers searches plainly about a map. Labels are resolved here, in the query's language, so the card
// reads the same whichever plugin returns it.
// A search for a kind of place with no place named ("restaurant", "boulangeries") looks around the server's own
// location instead of worldwide, and tells the browser (data-area-q) so it can search the map view it remembers.
const AREA_RADII_M = [3000, 12000];

const _areaLookup = async (env, parsed) => {
  const home = await instancePlace(env);
  if (!home) return null;
  const ref = { name: home.name, lat: home.lat, lon: home.lon };
  for (const radius of AREA_RADII_M) {
    const result = await lookupArea(env, parsed.what, boxAround(ref, radius), ref, parsed.lang);
    if (result.places.length) return result;
  }
  return null;
};

export const areaSearch = (parsed, view) => view === "tab" && !parsed.near && !parsed.route && !parsed.nearMe && Boolean(categoryOf(parsed.what));

export const hasMap = async (query, fetch) => {
  const parsed = parseQuery(query);
  if (!parsed) return false;
  if (parsed.nearMe || areaSearch(parsed, "tab")) return true;
  const result = await lookup(_places(fetch), parsed);
  return result.places.length > 0 || Boolean(result.ref);
};

export const renderMap = async (self, query, context, { view }) => {
  const parsed = parseQuery(query);
  if (!parsed || (view === "card" && !mapIntent(parsed))) return "";
  const locale = queryLocale(parsed.lang, context?.locale);
  const tr = makeT(self, NS);
  if (parsed.nearMe) return localize(self, renderHint({ tr, locale, parsed, view }), locale);
  try {
    const env = _places(context?.fetch);
    const bare = areaSearch(parsed, view);
    let result = bare ? await _areaLookup(env, parsed) : null;
    if (result) result.area = { q: parsed.what, source: "instance" };
    else {
      result = await lookup(env, parsed);
      if (bare) result.area = { q: parsed.what, source: "none" };
    }
    if (!result.places.length && !result.ref) return "";
    // A search for a kind of place ("restaurant", "boulangerie à lyon"): the map shows the others in view, so it has
    // no use for its "Search this area" button.
    if (!parsed.route && categoryOf(parsed.what)) result.category = true;
    const focus = areaFocus(parsed, result.places);
    if (focus) {
      result.places = focus.places;
      result.focus = focus.place;
      result.category = true;
    }
    const html = renderWidget({
      tr,
      t: self.t,
      locale,
      parsed,
      result,
      bounds: (result.focus && areaBounds(result.focus)) || fitBounds(result),
      provider: _provider(),
      attribution: config.tileAttribution,
      tileBase: _env.tileBase,
      nojs: context?.nojs === true,
      maxZoom: config.tileMaxZoom,
      view,
      mapsUrl: view === "card" ? mapsTabUrl(query) : "",
    });
    return localize(self, html, locale);
  } catch (err) {
    console.debug(`[${NS}] ${err?.message || err}`);
    return "";
  }
};

// trankil-map-card (the map card on the All tab) has no settings of its own: it uses this plugin's places, tiles and
// settings through this bridge, the way trankil-seedy-sidebar uses trankil-seedy.
const BRIDGE_KEY = Symbol.for("trankil.maps.bridge");
globalThis[BRIDGE_KEY] = {
  matches: (query) => {
    const parsed = parseQuery(query);
    return Boolean(parsed && mapIntent(parsed));
  },
  card: (query, context) => renderMap(slot, query, context, { view: "card" }),
};

const _bbox = (raw) => {
  const parts = String(raw || "").split(",").map(Number);
  if (parts.length !== 4 || !parts.every(Number.isFinite)) return null;
  const [west, south, east, north] = parts;
  if (!isLatLon(south, west) || !isLatLon(north, east) || west >= east || south >= north) return null;
  return east - west > MAX_AREA_DEG || north - south > MAX_AREA_DEG ? null : { west, south, east, north };
};

const _ref = (raw) => {
  if (!raw) return null;
  const [lat, lon] = String(raw).split(",").map(Number);
  return isLatLon(lat, lon) ? { lat, lon } : undefined;
};

const _tileError = (err) => {
  // The visitor already left (they zoomed or panned on): nobody reads this answer.
  if (err?.aborted) return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  const status = [404, 503].includes(err?.status) ? err.status : 502;
  return json({ ok: false, error: status === 404 ? "disabled" : status === 503 ? "busy" : "upstream" }, status);
};

export const routes = [
  {
    method: "get",
    path: "/has",
    rateLimit: true,
    handler: async (req) => {
      const q = String(new URL(req.url).searchParams.get("q") || "");
      if (!q.trim() || q.length > MAX_HAS_QUERY) return json({ ok: false, error: "bad-request" }, 400);
      if (!config.hideEmptyTab) return json({ ok: true, has: true, always: true });
      try {
        return json({ ok: true, has: await hasMap(q) });
      } catch (err) {
        console.debug(`[${NS}] tab check failed: ${err?.message || err}`);
        const busy = err?.code === "busy";
        return json({ ok: false, error: busy ? "busy" : "upstream" }, busy ? 503 : 502);
      }
    },
  },
  {
    method: "get",
    path: "/tile",
    handler: async (req) => {
      const tile = parseTileParams(new URL(req.url).searchParams);
      if (!tile) return json({ ok: false, error: "bad-request" }, 400);
      try {
        return tileResponse(await getTile({ fetch: _env.fetch, cache: _env.tiles }, tile, refererFor(req), req.signal));
      } catch (err) {
        console.debug(`[${NS}] tile ${tile.z}/${tile.x}/${tile.y}: ${err?.message || err}`);
        return _tileError(err);
      }
    },
  },
  {
    method: "get",
    path: "/places",
    rateLimit: true,
    handler: async (req) => {
      const params = new URL(req.url).searchParams;
      const what = String(params.get("q") || "").replace(/\s+/g, " ").trim();
      const box = _bbox(params.get("bbox"));
      const ref = _ref(params.get("ref"));
      if (what.length < 2 || what.length > MAX_QUERY || !box || ref === undefined) {
        return json({ ok: false, error: "bad-request" }, 400);
      }
      const locale = safeLocale(params.get("lang"));
      const lang = geoLang(String(params.get("geo") || ""));
      const holder = tab.t ? tab : slot;
      try {
        const result = await lookupArea(_places(), what, box, ref, lang);
        const ctx = { tr: makeT(holder, NS), t: holder.t, locale, ref, now: Date.now(), nojs: false };
        return json({ ok: true, ...renderFragments(ctx, result.places) });
      } catch (err) {
        console.debug(`[${NS}] area search failed: ${err?.message || err}`);
        return json({ ok: false, error: "upstream" }, 502);
      }
    },
  },
  ...directionRoutes,
  ...placeRoutes,
  ...inviewRoutes,
];

export default { tab, slot, routes };
