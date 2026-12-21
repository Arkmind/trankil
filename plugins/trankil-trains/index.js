import { SLOT_POSITIONS, esc, link, localize, makeT, queryLocale, safeUrl, tKey, widget } from "./_kit/kit.js";
import { DEFAULT_BASE_URL, fetchBoard, findStation } from "./lib/navitia.js";
import { MODES, parseQuery } from "./lib/parse.js";

export { parseQuery, matchesStation } from "./lib/parse.js";

const NS = "trankil-trains-slot";
const KIND = "trains";
const ROWS = 5;
const BOARD_TTL_MS = 60 * 1000;
const STATION_TTL_MS = 24 * 60 * 60 * 1000;
const SNCF_API_PAGE = "https://numerique.sncf.com/startup/api/";
const NAVITIA_PAGE = "https://navitia.io/";

let _apiKey = "";
let _baseUrl = DEFAULT_BASE_URL;
let _boards = null;
let _stations = null;

const _clean = (value) => String(value ?? "").trim();

const _configured = () => Boolean(_apiKey && _baseUrl);

const _cached = async (cache, key, load) => {
  const hit = await cache?.get(key);
  if (hit) return hit;
  const value = await load();
  if (value) await cache?.set(key, value);
  return value;
};

const _fmtTime = (ms, locale) =>
  new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" }).format(ms);

const _tag = (tr, row, locale) => {
  const platform = row.platform ? ` · ${esc(row.platform)}` : "";
  if (row.status === "cancelled") return `<span class="tk-tag tk-warm">${tr("cancelled", {}, locale)}</span>`;
  if (row.status === "late") return `<span class="tk-tag tk-warm">${tr("late", { min: row.delay }, locale)}${platform}</span>`;
  if (row.status === "ontime") return `<span class="tk-tag">${tr("onTime", {}, locale)}${platform}</span>`;
  return `<span class="tk-tag tk-tr-plain">${tr("scheduled", {}, locale)}${platform}</span>`;
};

const _rowHtml = (tr, row, locale) => `<li class="tk-row tk-tr-row${row.status === "cancelled" ? " tk-tr-off" : ""}">
  <span class="tk-mono tk-tr-time">${esc(_fmtTime(row.time, locale))}</span>
  <div class="tk-tr-what"><div class="tk-tr-place">${esc(row.place)}</div>${row.service ? `<div class="tk-m">${esc(row.service)}</div>` : ""}</div>
  ${_tag(tr, row, locale)}
</li>`;

const _footer = (tr, station, mode, locale) => {
  const other = mode === MODES.DEPARTURES ? MODES.ARRIVALS : MODES.DEPARTURES;
  const said = tr(`query.${other}`, {}, locale);
  const word = said.startsWith(`${NS}.`) ? other : said;
  const names = _baseUrl === DEFAULT_BASE_URL
    ? `${link(SNCF_API_PAGE, tKey(NS, "sncf"))} · ${link(NAVITIA_PAGE, "Navitia")}`
    : link(NAVITIA_PAGE, "Navitia");
  const swap = `<a href="?q=${encodeURIComponent(`${word} ${station}`)}">${tKey(NS, other)}</a>`;
  return `<div class="tk-src"><span>${names}</span>${swap}</div>`;
};

const _render = (tr, { mode, station }, board, locale) => {
  const heading = mode === MODES.ARRIVALS ? "headingArrivals" : "headingDepartures";
  const rows = board.rows.length
    ? `<ol class="tk-tr-list">${board.rows.map((r) => _rowHtml(tr, r, locale)).join("")}</ol>`
    : `<p class="tk-m">${tr(mode === MODES.ARRIVALS ? "noArrivals" : "noDepartures", {}, locale)}</p>`;
  const clock = board.now !== null
    ? `<span class="tk-m" title="${tr("updated", {}, locale)}">${esc(_fmtTime(board.now, locale))}</span>`
    : "";
  const body = `<div class="tk-row tk-tr-head"><h2 class="tk-h">${tr(heading, { station }, locale)}</h2>${clock}</div>
${rows}`;
  return widget({
    kind: KIND,
    label: tr(mode === MODES.ARRIVALS ? "labelArrivals" : "labelDepartures", { station }, locale),
    data: { mode },
    body,
    src: _footer(tr, station, mode, locale),
  });
};

export const slot = {
  name: "Trankil · Trains",
  description: "Next departures and arrivals at a French train station, with real-time delays, from the SNCF API.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  settingsSchema: [
    {
      key: "apiKey",
      label: "SNCF API key",
      type: "password",
      secret: true,
      required: true,
      description: "Free key from numerique.sncf.com/startup/api (a Navitia token). The widget stays hidden until it is set.",
    },
    {
      key: "baseUrl",
      label: "Navitia coverage URL",
      type: "url",
      default: DEFAULT_BASE_URL,
      placeholder: DEFAULT_BASE_URL,
      advanced: true,
      description: "Leave as is for SNCF trains. Point it to another Navitia coverage (or your own Navitia) to use that network instead.",
    },
  ],

  configure(settings = {}) {
    _apiKey = _clean(settings.apiKey);
    _baseUrl = (safeUrl(_clean(settings.baseUrl)) || DEFAULT_BASE_URL).replace(/\/+$/, "");
  },

  init(ctx) {
    const id = ctx.pluginId || "trankil-trains";
    _boards = ctx.useCache?.(`ext:${id}:boards`, BOARD_TTL_MS) ?? null;
    _stations = ctx.useCache?.(`ext:${id}:stations`, STATION_TTL_MS) ?? null;
  },

  trigger(query) {
    return _configured() && parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = _configured() ? parseQuery(query) : null;
    if (!parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    const opts = { baseUrl: _baseUrl, apiKey: _apiKey };
    try {
      const station = await _cached(_stations, `${_baseUrl}|${parsed.station.toLowerCase()}`, () =>
        findStation(context, opts, parsed.station),
      );
      if (!station) return { html: "" };
      const board = await _cached(_boards, `${_baseUrl}|${station.id}|${parsed.mode}`, () =>
        fetchBoard(context, opts, station.id, parsed.mode, station.name, ROWS),
      );
      return { html: localize(this, _render(makeT(this, NS), { mode: parsed.mode, station: station.name }, board, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
