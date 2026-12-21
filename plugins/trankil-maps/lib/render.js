import { chip, esc, safeUrl, source, tKey, widget } from "../_kit/kit.js";
import { config } from "./config.js";
import { FIT_MAX_ZOOM, distanceM, fitView, offsetOf, scaleBar, tilesFor } from "./geo.js";
import { hoursStatus, parseHours } from "./hours.js";
import { GROUPS, ICONS, placeIcon } from "./icons.js";
import { localClock, timeZoneFor } from "./tz.js";
import { AREA_CATS, isArea } from "./area.js";

export const NS = "trankil-maps-slot";
export const KIND = "maps";
export const OSM = "https://www.openstreetmap.org";

const VIEW = { width: 1200, height: 600, offsetLeft: 424 };
const NOJS_TILES = { width: 1344, height: 680 };
const DAY_MIN = 1440;
const DETOUR = 1.3;
const WALK_M_PER_MIN = 80;
const BIKE_M_PER_MIN = 250;
const MAX_TRAVEL_M = 30000;
const WALK_ROUTE_M = 2500;
const ENGINES = { car: "fossgis_osrm_car", bike: "fossgis_osrm_bike", foot: "fossgis_osrm_foot" };
const PIN_PATH = "M15 39C15 39 2 23.5 2 14a13 13 0 0 1 26 0c0 9.5-13 25-13 25z";
const AREA_SOURCES = new Set(["instance", "none"]);
const ICON_SET = new Set(ICONS);
const GROUP_SET = new Set(GROUPS);
const NEW_TAB = 'target="_blank" rel="noopener noreferrer"';

// The category glyphs, drawn for this plugin on a 24 × 24 grid to read at 14 px: white on the group's colour. Strokes
// come from the .tk-ic rule (2.2 wide, round); a part that sets its own fill or stroke width keeps it.
const DOT = (cx, cy, r = 1.3) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="currentColor" stroke="none"/>`;

export const GLYPHS = Object.freeze({
  restaurant: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2 0-3.5 2.5-3.5 6.5V13H17"/>',
  fastfood: '<path d="M4 10.5a8 6 0 0 1 16 0zM3.5 14h17M5 17.5h14v.5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/>',
  cafe: '<path d="M4 9h12v4.5a5.5 5.5 0 0 1-5.5 5.5h-1A5.5 5.5 0 0 1 4 13.5zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5c-1 1 1 2 0 3.2M12 3.5c-1 1 1 2 0 3.2"/>',
  bar: '<path d="M4.5 4h15L12 12.5zM12 12.5V20M8 20h8"/>',
  bakery: '<path d="M5.6 18.4a2.6 2.6 0 0 1 0-3.7l9.1-9.1a2.6 2.6 0 0 1 3.7 3.7l-9.1 9.1a2.6 2.6 0 0 1-3.7 0zM8.4 14.4l1.2 1.2M11.4 11.4l1.2 1.2M14.4 8.4l1.2 1.2"/>',
  icecream: '<path d="M7.5 10.5L12 21l4.5-10.5M7 10.5a5 5 0 0 1 10 0z"/>',
  hotel: `<path d="M3 18.5V6M3 14.5h18v4M21 14.5V12a2.5 2.5 0 0 0-2.5-2.5H11v5"/>${DOT(7, 11.5, 1.9)}`,
  shop: '<path d="M5 8h14l-1.2 12H6.2zM9 10V7a3 3 0 0 1 6 0v3"/>',
  supermarket: '<path d="M3 4h2.5l2.3 11h10l2.2-7.5H6.4"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>',
  clothes: '<path d="M8.5 4L3.5 7l2 4 2.5-1.2V20h8V9.8l2.5 1.2 2-4-5-3a3.5 3.5 0 0 1-7 0z"/>',
  books: '<path d="M12 6.5C10 5 7 4.5 3.5 5v13.5C7 18 10 18.5 12 20c2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5V20"/>',
  pharmacy: '<path d="M12 5v14M5 12h14" stroke-width="4.2"/>',
  hospital: '<path d="M7 5v14M17 5v14M7 12h10" stroke-width="3"/>',
  doctor: '<path d="M6 3.5V8a4 4 0 0 0 8 0V3.5M10 12v2.5a4.5 4.5 0 0 0 9 0V13"/><circle cx="19" cy="11" r="2"/>',
  dentist:
    '<path d="M8 4C5.2 4 4 6.3 4.5 9c.4 2.2 1.6 3.3 2 5.5.5 2.8 1 5.5 2.6 5.5 1.5 0 1.3-4.5 2.9-4.5s1.4 4.5 2.9 4.5c1.6 0 2.1-2.7 2.6-5.5.4-2.2 1.6-3.3 2-5.5.5-2.7-.7-5-3.5-5-1.8 0-2.6 1-4 1s-2.2-1-4-1z"/>',
  parking: '<path d="M8 20V4h5a4.5 4.5 0 0 1 0 9H8" stroke-width="3"/>',
  fuel: '<path d="M5 20V5.5A1.5 1.5 0 0 1 6.5 4h6A1.5 1.5 0 0 1 14 5.5V20M3.5 20h12M5 10h9M14 9l3 2.5v6a1.5 1.5 0 0 0 3 0V8.5l-2.5-3"/>',
  charging: '<path d="M13.5 2.5L5 13.5h6l-1.5 8 8.5-11h-6z" fill="currentColor" stroke-width="1.2"/>',
  bus: `<rect x="5" y="3" width="14" height="15" rx="2.5"/><path d="M5 11h14M8 18v2.5M16 18v2.5M8.5 7h7"/>${DOT(8.5, 14.5)}${DOT(15.5, 14.5)}`,
  tram: '<rect x="6" y="6.5" width="12" height="12" rx="2.5"/><path d="M8.5 3h7M12 3v3.5M6 12.5h12M9 21l1.2-2.5M15 21l-1.2-2.5"/>',
  metro: '<path d="M5 19V5l7 8.5L19 5v14" stroke-width="2.8"/>',
  train: `<path d="M8 3h8a3 3 0 0 1 3 3v8.5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 14.5V6a3 3 0 0 1 3-3zM5 10h14M8.5 17L6 21M15.5 17l2.5 4M7.2 19.5h9.6"/>${DOT(9, 13.5)}${DOT(15, 13.5)}`,
  bicycle: '<circle cx="5.5" cy="16" r="3.5"/><circle cx="18.5" cy="16" r="3.5"/><path d="M5.5 16l4-7.5h5.5l3.5 7.5M9.5 8.5L8.5 6H6.5M15 8.5L12 16"/>',
  car: `<path d="M5 17v-4.5L7 7h10l2 5.5V17zM5 17v2.5M19 17v2.5M5 12.5h14"/>${DOT(8.5, 14.8, 1.2)}${DOT(15.5, 14.8, 1.2)}`,
  museum: '<path d="M3.5 9L12 4l8.5 5zM5 20h14M6.5 11.5v6M10 11.5v6M14 11.5v6M17.5 11.5v6"/>',
  attraction: '<path d="M12 3.2l2.7 5.5 6 .9-4.4 4.2 1.1 6-5.4-2.8-5.4 2.8 1.1-6L3.3 9.6l6-.9z" fill="currentColor" stroke-width="1.2"/>',
  viewpoint: '<circle cx="7" cy="15.5" r="3.5"/><circle cx="17" cy="15.5" r="3.5"/><path d="M10.5 15.5h3M4.5 13l2-7.5H9l1 7M19.5 13l-2-7.5H15l-1 7"/>',
  monument: '<path d="M9 20l1.5-13L12 4l1.5 3L15 20zM5.5 20.5h13"/>',
  park: '<path d="M12 3L6.5 11H10l-4 6h12l-4-6h3.5zM12 17v4"/>',
  playground: '<path d="M3.5 20L7 4h10l3.5 16M10 4v10.5M14 4v10.5M8.5 14.5h7"/>',
  school: '<path d="M7 9a5 5 0 0 1 10 0v9.5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 18.5zM10 4.3v-.8a2 2 0 0 1 4 0v.8M9.5 13h5v3.5h-5z"/>',
  university: '<path d="M2.5 9L12 4.5 21.5 9 12 13.5zM6.5 11v5c3 2.5 8 2.5 11 0v-5M21.5 9v5"/>',
  library: '<path d="M5 4h3v16H5zM10.5 6h3v14h-3zM15.6 6.8l2.9-.8 3.3 13.4-2.9.8zM3 20h17"/>',
  bank: '<circle cx="12" cy="12" r="8.5"/><path d="M15 8.8a4 4 0 1 0 0 6.4M7.5 11h5.5M7.5 13.5h5.5"/>',
  atm: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5v5M18 9.5v5"/>',
  post: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  police:
    '<path d="M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6z"/><path d="M12 8l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z" fill="currentColor" stroke="none"/>',
  townhall: '<path d="M3.5 20h17M5 20v-8.5h14V20M3.5 11.5L12 6.5l8.5 5M12 6.5v-4l3.5 1.2L12 5M10 20v-4h4v4"/>',
  worship: '<path d="M5 20.5V12a7 7 0 0 1 14 0v8.5zM3.5 20.5h17M12 5V2.5M10 20.5v-4a2 2 0 0 1 4 0v4"/>',
  cinema: '<rect x="3.5" y="9.5" width="17" height="10.5" rx="1.5"/><path d="M3.8 9.3l15.3-4.6.6 2.3M8.6 7.8l2.3 2.6M13.6 6.3l2.3 2.6"/>',
  theatre: '<path d="M5 4.5h14V11a7 7 0 0 1-14 0zM8.5 9.5H10M14 9.5h1.5M9 14a3.5 3.5 0 0 0 6 0"/>',
  nightclub: `<path d="M9 18V5.5L20 3v13"/>${DOT(6.5, 18, 2.6)}${DOT(17.5, 16, 2.6)}`,
  sport: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M3.5 12h17M6 6a9 9 0 0 1 0 12M18 6a9 9 0 0 0 0 12"/>',
  swimming:
    '<path d="M3 15c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0M3 19.5c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0M6 11.5l4-4 4 3"/><circle cx="17" cy="8" r="2"/>',
  gym: '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11" stroke-width="3"/>',
  toilets: `${DOT(7, 4.5, 1.8)}${DOT(17, 4.5, 1.8)}<path d="M5 8h4v6.5H8V20H6v-5.5H5zM15 8h4l2 7h-2.2v5h-3.6v-5H13z" fill="currentColor" stroke="none"/><path d="M12 3v18" stroke-width="1.4"/>`,
  hairdresser: '<circle cx="6.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/><path d="M8.3 15.7L18 4M15.7 15.7L6 4"/>',
  laundry: `<rect x="4.5" y="3" width="15" height="18" rx="2"/><circle cx="12" cy="13.5" r="4"/><path d="M4.5 7.5h15"/>${DOT(8, 5.3, 0.9)}`,
  place: DOT(12, 12, 4.5),
});

// One sprite per widget: every marker and row points at its symbol with <use>, and it shows without script too.
export const glyphSprite = () =>
  `<svg class="tk-map-sprite" aria-hidden="true" focusable="false">${ICONS.map((key) => `<symbol id="tk-ic-${key}" viewBox="0 0 24 24">${GLYPHS[key] || GLYPHS.place}</symbol>`).join("")}</svg>`;

export const iconOf = (place) => {
  if (ICON_SET.has(place?.icon)) return { icon: place.icon, group: GROUP_SET.has(place.group) ? place.group : "generic" };
  const found = placeIcon({ cat: place?.cat, type: place?.type });
  return { icon: ICON_SET.has(found.icon) ? found.icon : "place", group: GROUP_SET.has(found.group) ? found.group : "generic" };
};

const _glyph = (icon) => `<svg class="tk-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#tk-ic-${esc(icon)}"/></svg>`;

const _marker = (icon) =>
  `<span class="tk-map-mk" aria-hidden="true"><svg class="tk-map-drop" viewBox="0 0 30 40" aria-hidden="true" focusable="false"><path d="${PIN_PATH}"/></svg>${_glyph(icon)}</span>`;

const _lookup = (bank, key) => key.split(".").reduce((n, p) => (n == null ? undefined : n[p]), bank);

const bankText = (t, locale, key) => {
  const banks = t?.translations || {};
  const lang = String(locale || "").toLowerCase();
  for (const code of [lang, lang.split("-")[0], t?.defaultLocale, "en"]) {
    const value = code ? _lookup(banks[code], key) : undefined;
    if (typeof value === "string") return value;
  }
  return null;
};

const _humanize = (raw) => {
  const text = String(raw || "").replace(/[_:]+/g, " ").trim();
  return text ? text[0].toUpperCase() + text.slice(1) : "";
};

const _cap = (text) => (text ? text[0].toLocaleUpperCase() + text.slice(1) : "");

export const categoryLabel = (t, locale, place) => {
  const type = AREA_CATS.has(place.cat) && place.kind ? place.kind : place.type && place.type !== "yes" ? place.type : place.cat;
  return bankText(t, locale, `${NS}.types.${type}`) ?? _humanize(type);
};

const _fmtTime = (minute, locale) =>
  new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(
    Date.UTC(2024, 0, 1, Math.floor(minute / 60), minute % 60),
  );

const _fmtDay = (day, locale) => new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(Date.UTC(2024, 0, 1 + day));

export const formatDistance = (m, locale) =>
  m < 1000
    ? new Intl.NumberFormat(locale, { style: "unit", unit: "meter", maximumFractionDigits: 0 }).format(Math.max(10, Math.round(m / 10) * 10))
    : new Intl.NumberFormat(locale, { style: "unit", unit: "kilometer", maximumFractionDigits: m < 10000 ? 1 : 0 }).format(m / 1000);

export const placeStatus = (tr, locale, place, now = Date.now()) => {
  const schedule = parseHours(place.hours);
  if (!schedule) return null;
  const clock = localClock(timeZoneFor(place.cc, place.lat, place.lon), now);
  const st = hoursStatus(schedule, clock);
  if (!st) return null;
  if (st.always) return { open: true, text: tr("status.always", undefined, locale) };
  if (st.at === undefined) return { open: false, text: tr("status.closed", undefined, locale) };
  const abs = clock.minute + st.at;
  const time = _fmtTime(abs % DAY_MIN, locale);
  const day = _fmtDay((clock.day + Math.floor(abs / DAY_MIN)) % 7, locale);
  if (st.open) return { open: true, text: st.at < DAY_MIN ? tr("status.closes", { time }, locale) : tr("status.closesDay", { time, day }, locale) };
  return { open: false, text: st.at < DAY_MIN ? tr("status.opens", { time }, locale) : tr("status.opensDay", { time, day }, locale) };
};

const _minutes = (m, perMin) => Math.max(1, Math.round((m * DETOUR) / perMin));

const _phone = (raw) => {
  const first = String(raw || "").split(";")[0].replace(/[^\d+]/g, "");
  return /^\+?\d{6,15}$/.test(first) ? `tel:${first}` : "";
};

const _website = (raw) => {
  const first = String(raw || "").split(";")[0].trim();
  if (/^https?:\/\//i.test(first)) return safeUrl(first);
  return /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(first) ? safeUrl(`https://${first}`) : "";
};

const _coord = (n) => Number(n).toFixed(6);

export const osmUrl = (place) => `${OSM}/${place.osmType}/${place.osmId}`;

export const osmKey = (place) => place.osm || `${place.osmType}/${place.osmId}`;

const _engine = (place, ref, { mode = "", route = false } = {}) => {
  if (ENGINES[mode]) return ENGINES[mode];
  if (!ref) return "";
  const dist = Number.isFinite(place.dist) ? place.dist : distanceM(ref, place);
  return dist <= (route ? WALK_ROUTE_M : MAX_TRAVEL_M) ? ENGINES.foot : ENGINES.car;
};

export const directionsUrl = (place, ref, opts = {}) => {
  const route = `${ref ? `${_coord(ref.lat)},${_coord(ref.lon)}` : ""};${_coord(place.lat)},${_coord(place.lon)}`;
  const engine = _engine(place, ref, opts);
  const params = new URLSearchParams(engine ? { engine, route } : { route });
  return `${OSM}/directions?${params}`;
};

const _note = (t, locale, place) => {
  if (place.note) return place.note;
  return place.cuisine
    .split(";")
    .map((c) => bankText(t, locale, `${NS}.cuisines.${c.trim()}`) ?? _humanize(c))
    .filter(Boolean)
    .join(", ");
};

export const decorate = (ctx, places) =>
  places.map((place, i) => {
    const status = placeStatus(ctx.tr, ctx.locale, place, ctx.now);
    const travel = Number.isFinite(place.dist) && place.dist <= MAX_TRAVEL_M;
    return {
      ...place,
      ...iconOf(place),
      i,
      label: categoryLabel(ctx.t, ctx.locale, place),
      status,
      distText: Number.isFinite(place.dist) ? formatDistance(place.dist, ctx.locale) : "",
      walk: travel ? _minutes(place.dist, WALK_M_PER_MIN) : null,
      bike: travel ? _minutes(place.dist, BIKE_M_PER_MIN) : null,
    };
  });

const _pos = (view, lat, lon) => {
  if (!view) return "";
  const { dx, dy } = offsetOf(view, lat, lon);
  return ` style="left:calc(50% + ${dx}px);top:calc(50% + ${dy}px)"`;
};

const _where = (p) => (isArea(p) && !p.distText ? [p.state, p.country].filter((v) => v && v !== p.name).join(", ") : "");

const _rowInner = (p) => {
  const meta = [esc(p.label), esc(_where(p)), esc(p.distText)].filter(Boolean).join(" · ");
  const status = p.status ? `<span class="tk-map-status" data-state="${p.status.open ? "open" : "closed"}">${p.status.text}</span>` : "";
  return `<span class="tk-map-ic" data-g="${esc(p.group)}" aria-hidden="true">${_glyph(p.icon)}</span><span class="tk-map-txt"><span class="tk-map-name">${esc(p.name)}</span>${meta ? `<span class="tk-map-meta">${meta}</span>` : ""}${status}</span>`;
};

const _itemData = (p) =>
  ` data-i="${p.i}" data-open="${p.status ? (p.status.open ? "1" : "0") : ""}"${p.walk !== null ? ` data-walk="${p.walk}"` : ""} data-osm="${esc(osmKey(p))}" data-icon="${esc(p.icon)}" data-g="${esc(p.group)}"`;

export const renderRows = (ctx, items) => {
  if (!items.length) return `<li class="tk-map-empty tk-m">${ctx.tr("empty", undefined, ctx.locale)}</li>`;
  return items
    .map((p) => {
      const on = p.i === 0;
      const row = ctx.nojs
        ? `<a class="tk-map-row${on ? " tk-on" : ""}" href="${esc(osmUrl(p))}" ${NEW_TAB}>${_rowInner(p)}</a>`
        : `<button type="button" class="tk-map-row${on ? " tk-on" : ""}" data-i="${p.i}" aria-pressed="${on}">${_rowInner(p)}</button>`;
      return `<li class="tk-map-item"${_itemData(p)}>${row}</li>`;
    })
    .join("");
};

export const renderPins = (ctx, items, view = null) =>
  items
    .map((p) => {
      const on = p.i === 0;
      const attrs = `class="tk-map-pin${on ? " tk-on" : ""}"${_itemData(p)} data-lat="${_coord(p.lat)}" data-lon="${_coord(p.lon)}"${_pos(view, p.lat, p.lon)}`;
      const inner = `${_marker(p.icon)}<span class="tk-map-label">${esc(p.name)}</span>`;
      return ctx.nojs
        ? `<span ${attrs} title="${esc(p.name)}">${inner}</span>`
        : `<button type="button" ${attrs} tabindex="-1" aria-label="${esc(p.name)}" aria-pressed="${on}">${inner}</button>`;
    })
    .join("");

const _travel = (ctx, p) => {
  if (p.walk === null) return "";
  const box = (min, mode, on) =>
    `<span class="tk-map-mode${on ? " tk-on" : ""}"><b>${ctx.tr("travel.minutes", { n: min }, ctx.locale)}</b>${ctx.tr(`travel.${mode}`, undefined, ctx.locale)}</span>`;
  return `<div class="tk-map-travel" role="group" aria-label="${ctx.tr("travel.label", undefined, ctx.locale)}">${box(p.walk, "walk", true)}${box(p.bike, "bike", false)}</div>`;
};

const _action = (href, label, cls = "tk-map-act") => (href ? `<a class="${cls}" href="${esc(href)}" ${NEW_TAB}>${label}</a>` : "");

export const renderDetails = (ctx, items) =>
  items
    .map((p) => {
      const note = _note(ctx.t, ctx.locale, p);
      const hours = p.hours ? `<p class="tk-m tk-map-hours">${ctx.tr("hours", { hours: p.hours }, ctx.locale)}</p>` : "";
      const tel = _phone(p.phone);
      const go = ctx.tr("actions.directions", undefined, ctx.locale);
      const acts = [
        ctx.nojs
          ? _action(directionsUrl(p, ctx.ref, ctx), go, "tk-btn tk-map-go")
          : `<button type="button" class="tk-btn tk-map-go" data-app-act="dir-to" data-i="${p.i}">${go}</button>`,
        tel ? `<a class="tk-map-act" href="${esc(tel)}">${ctx.tr("actions.call", undefined, ctx.locale)}</a>` : "",
        _action(_website(p.website), ctx.tr("actions.website", undefined, ctx.locale)),
      ].join("");
      return `<div class="tk-map-detail" data-i="${p.i}"${p.i === 0 ? "" : " hidden"}>
<div class="tk-map-dhead"><h3 class="tk-map-dname">${esc(p.name)}</h3>${p.addr ? `<span class="tk-m">${esc(p.addr)}</span>` : ""}</div>
${note ? `<p class="tk-p">${esc(note)}</p>` : ""}${hours}${_travel(ctx, p)}
<div class="tk-map-acts">${acts}</div>
</div>`;
    })
    .join("");

const _tiles = (view, tileBase) =>
  tilesFor(view, NOJS_TILES)
    .map(
      (tile) =>
        `<img src="${esc(`${tileBase}?z=${tile.z}&x=${tile.x}&y=${tile.y}`)}" alt="" width="256" height="256" loading="lazy" decoding="async" style="left:calc(50% + ${tile.dx}px);top:calc(50% + ${tile.dy}px)">`,
    )
    .join("");

const _icon = (path) =>
  `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false">${path}</svg>`;

const UI_ICONS = {
  back: '<path d="M15 18l-6-6 6-6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  share: '<circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 13.3l7.4 4.4M15.7 6.3l-7.4 4.4"/>',
  directions: '<path d="M12 2.5l9.5 9.5-9.5 9.5L2.5 12z"/><path d="M9 14.5V12a1 1 0 0 1 1-1h5M13 8.5l2 2.5-2 2.5"/>',
  saved: '<path d="M6.5 3.5h11v17l-5.5-4-5.5 4z"/>',
};

const _appShell = () => `<div class="tk-map-app" hidden>
<div class="tk-map-bar"><button type="button" class="tk-map-tool tk-map-back" data-app-act="back" aria-label="${tKey(NS, "app.back")}" title="${tKey(NS, "app.back")}">${_icon(UI_ICONS.back)}</button><h2 class="tk-map-apptitle" tabindex="-1"></h2><button type="button" class="tk-map-tool" data-app-act="share" aria-label="${tKey(NS, "app.share")}" title="${tKey(NS, "app.share")}" hidden>${_icon(UI_ICONS.share)}</button><button type="button" class="tk-map-tool" data-app-act="close" aria-label="${tKey(NS, "app.close")}" title="${tKey(NS, "app.close")}">${_icon(UI_ICONS.close)}</button></div>
<div class="tk-map-appbody"></div>
</div>
<p class="tk-map-live tk-sr" aria-live="polite"></p>`;

const _headActs = () =>
  `<div class="tk-map-headacts"><button type="button" class="tk-chip" data-app-act="dir">${_icon(UI_ICONS.directions)}${tKey(NS, "app.directions")}</button><button type="button" class="tk-chip" data-app-act="saved">${_icon(UI_ICONS.saved)}${tKey(NS, "app.savedList")}<span class="tk-map-count" hidden></span></button></div>`;

const _flatten = (node, prefix = "", out = {}) => {
  for (const [key, value] of Object.entries(node || {})) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") out[path] = value;
    else if (value && typeof value === "object") _flatten(value, path, out);
  }
  return out;
};

export const appStrings = (t, locale) => {
  const banks = t?.translations || {};
  const base = _lookup(banks.en || banks[t?.defaultLocale] || {}, `${NS}.app`);
  const out = {};
  for (const key of Object.keys(_flatten(base))) {
    const value = bankText(t, locale, `${NS}.app.${key}`);
    if (typeof value === "string") out[key] = value;
  }
  return out;
};

const _features = () => [config.transit && "transit", config.reviews && "reviews", config.photos && "photos", config.inview && "inview"].filter(Boolean).join(" ");

// The kind of the first result ("amenity:restaurant"), for the places in view around a place that was searched by name.
const _kindOf = (p) => {
  const kind = p && !AREA_CATS.has(p.cat) && p.group !== "generic" ? `${p.cat}:${p.type}` : "";
  return /^[a-z_]{1,32}:[a-z0-9_]{1,48}$/.test(kind) ? kind : undefined;
};

// A bare kind of place ("restaurant") searched with no place named: the browser looks for it where its map was left.
const _areaData = (area) => {
  const q = typeof area?.q === "string" ? area.q.replace(/\s+/g, " ").trim().slice(0, 200) : "";
  return q && AREA_SOURCES.has(area.source) ? { "area-q": q, "area-source": area.source } : {};
};

const _routeMode = (place, ref, mode) => {
  if (ENGINES[mode]) return mode;
  if (!ref) return "";
  const dist = Number.isFinite(place.dist) ? place.dist : distanceM(ref, place);
  return dist <= WALK_ROUTE_M ? "foot" : "car";
};

const _routeData = (parsed, items, ref) => {
  const to = items[0];
  if (!parsed.route || !to) return {};
  return {
    "route-to": `${_coord(to.lat)},${_coord(to.lon)}`,
    "route-to-name": to.name,
    "route-to-osm": osmKey(to),
    "route-from": ref ? `${_coord(ref.lat)},${_coord(ref.lon)}` : undefined,
    "route-from-name": ref ? ref.name : undefined,
    "route-mode": _routeMode(to, ref, parsed.mode) || undefined,
  };
};

const _editUrl = (view) => `${OSM}/edit#map=${view.zoom}/${view.lat.toFixed(5)}/${view.lon.toFixed(5)}`;

const _controls = () => `<button type="button" class="tk-map-area" hidden>${tKey(NS, "controls.area")}</button>
<div class="tk-map-tools"><button type="button" class="tk-map-tool" data-act="locate" aria-label="${tKey(NS, "controls.locate")}" title="${tKey(NS, "controls.locate")}">${_icon('<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>')}</button></div>
<div class="tk-map-zoom"><button type="button" class="tk-map-tool" data-act="in" aria-label="${tKey(NS, "controls.in")}">+</button><button type="button" class="tk-map-tool" data-act="out" aria-label="${tKey(NS, "controls.out")}">−</button></div>`;

const _fit = (b) => (b ? [b.south, b.west, b.north, b.east].map(_coord).join(",") : "");

const _title = (tr, locale, parsed, ref, first) => {
  if (parsed.route && first) {
    return ref ? tr("route.title", { from: ref.name, to: first.name }, locale) : tr("route.to", { place: first.name }, locale);
  }
  return ref ? tr("near", { what: _cap(parsed.what), place: ref.name }, locale) : esc(_cap(parsed.q));
};

export const renderWidget = (opts) => {
  const { tr, locale, parsed, result, bounds, provider, attribution, tileBase, nojs, maxZoom, view: shape = "tab", mapsUrl = "" } = opts;
  const route = Boolean(parsed.route);
  const ctx = { tr, t: opts.t, locale, ref: result.ref, now: opts.now ?? Date.now(), nojs, route, mode: parsed.mode || "" };
  const items = decorate(ctx, result.places);
  const view = fitView(bounds, { ...VIEW, maxZoom: Math.min(FIT_MAX_ZOOM, maxZoom) });
  if (!view) return "";
  const ref = result.ref;
  const title = _title(tr, locale, parsed, ref, items[0]);
  const chips = nojs || route
    ? ""
    : [
        items.some((p) => p.status) ? chip(tKey(NS, "filters.open"), { data: { filter: "open" } }) : "",
        items.some((p) => p.walk !== null) ? chip(tKey(NS, "filters.walk"), { data: { filter: "walk" } }) : "",
      ].join("");
  const scale = scaleBar(view.lat, view.zoom);
  const app = shape === "tab" && !nojs;
  const refMark = ref
    ? `<span class="tk-map-ref" data-lat="${_coord(ref.lat)}" data-lon="${_coord(ref.lon)}"${_pos(view, ref.lat, ref.lon)} role="img" aria-label="${esc(ref.name)}"><span class="tk-map-reflabel">${esc(ref.name)}</span></span>`
    : "";
  const body = `<div class="tk-map-wrap">${glyphSprite()}
<div class="tk-map-canvas" data-lat="${_coord(view.lat)}" data-lon="${_coord(view.lon)}" data-zoom="${view.zoom}" data-max-zoom="${maxZoom}" data-fit="${_fit(bounds)}" data-you="${tKey(NS, "controls.you")}" role="group" aria-label="${tKey(NS, "map")}"${nojs ? "" : ' tabindex="0"'}>
<div class="tk-map-tiles" aria-hidden="true">${nojs ? _tiles(view, tileBase) : ""}</div>
<div class="tk-map-marks">${refMark}</div>
<div class="tk-map-pins">${renderPins(ctx, items, view)}</div>
${nojs ? "" : _controls()}
<div class="tk-map-scale" aria-hidden="true"><span class="tk-map-scalebar" style="width:${scale.px}px"></span><span class="tk-map-scaletxt">${esc(formatDistance(scale.meters, locale))}</span></div>
<div class="tk-map-attr"><a href="${OSM}/copyright" ${NEW_TAB}>${esc(attribution)}</a></div>
</div>
<div class="tk-map-panel" role="region" aria-label="${tKey(NS, "places")}"${app ? ` data-i18n="${esc(JSON.stringify(appStrings(opts.t, locale)))}"` : ""}>
<div class="tk-map-head"><h2 class="tk-h">${title}</h2>${app ? _headActs() : ""}${chips ? `<div class="tk-wrap tk-map-filters">${chips}</div>` : ""}</div>
<ol class="tk-map-list">${renderRows(ctx, items)}</ol>
<div class="tk-map-details" aria-live="polite">${renderDetails(ctx, items)}</div>
${app ? _appShell() : ""}</div>
</div>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: {
      q: route ? undefined : parsed.what,
      ref: ref ? `${_coord(ref.lat)},${_coord(ref.lon)}` : undefined,
      lang: locale,
      geo: parsed.lang || undefined,
      kind: app && !route ? _kindOf(items[0]) : undefined,
      cat: result.category === true && !route ? "1" : undefined,
      place: app && result.focus ? osmKey(result.focus) : undefined,
      mode: nojs ? "static" : "live",
      view: shape,
      features: app ? _features() : undefined,
      ...(shape === "tab" ? _routeData(parsed, items, ref) : {}),
      ...(shape === "tab" && !route ? _areaData(result.area) : {}),
    },
    body,
    src: source({
      names: ["OpenStreetMap", provider],
      actionHtml:
        shape === "card" && mapsUrl
          ? `<a href="${esc(mapsUrl)}" data-maps-link>${tKey(NS, "openMaps")}</a>`
          : `<a href="${esc(_editUrl(view))}" ${NEW_TAB} data-osm-link>${tKey(NS, "app.edit")}</a>`,
    }),
  });
};

export const renderHint = ({ tr, locale, parsed, view = "tab" }) =>
  widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: { mode: "hint", view },
    body: `<div class="tk-map-hint"><h2 class="tk-h">${esc(_cap(parsed.what))}</h2><p class="tk-p">${tr("nearMe", undefined, locale)}</p></div>`,
    src: source({ names: ["OpenStreetMap"] }),
  });

export const renderFragments = (ctx, places) => {
  const items = decorate(ctx, places);
  return { rows: renderRows(ctx, items), pins: renderPins(ctx, items), details: renderDetails(ctx, items), count: items.length };
};

export const tabResults = (ctx, places) =>
  decorate(ctx, places).map((p) => ({
    title: p.name,
    url: osmUrl(p),
    snippet: [p.label, [p.addr, p.city].filter(Boolean).join(", "), p.status?.text ? _unescape(p.status.text) : "", p.distText]
      .filter(Boolean)
      .join(" · "),
    source: "OpenStreetMap",
  }));

const _unescape = (html) =>
  String(html).replace(/&(amp|lt|gt|quot|#39);/g, (m, code) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[code]);
