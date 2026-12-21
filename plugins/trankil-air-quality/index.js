import { SLOT_POSITIONS, esc, fetchJson, formatNumber, link, localize, makeT, queryLocale, widget } from "./_kit/kit.js";
import { parseQuery } from "./lib/parse.js";
import { geoLang, AUTO_PLACE, locationSetting, resolvePlace } from "./lib/place.js";

export { parseQuery } from "./lib/parse.js";

const NS = "trankil-air-quality-slot";
const KIND = "air-quality";
const API = "https://air-quality-api.open-meteo.com/v1/air-quality";
const SITE = "https://open-meteo.com/en/docs/air-quality-api";
const CAMS = "https://atmosphere.copernicus.eu/";
const AIR_TTL_MS = 30 * 60 * 1000;
const GEO_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const POLLEN_SHOWN = 2;

const SCALES = {
  european: {
    field: "european_aqi",
    about: "https://airindex.eea.europa.eu/AQI/index.html",
    bands: [
      ["good", 0, 20],
      ["fair", 20, 40],
      ["moderate", 40, 60],
      ["poor", 60, 80],
      ["veryPoor", 80, 100],
      ["extremelyPoor", 100, 150],
    ],
  },
  us: {
    field: "us_aqi",
    about: "https://www.airnow.gov/aqi/aqi-basics/",
    bands: [
      ["good", 0, 50],
      ["moderate", 50, 100],
      ["sensitive", 100, 150],
      ["unhealthy", 150, 200],
      ["veryUnhealthy", 200, 300],
      ["hazardous", 300, 500],
    ],
  },
};

const POLLENS = [
  ["grass", 10, 50],
  ["birch", 10, 50],
  ["alder", 10, 50],
  ["olive", 10, 50],
  ["ragweed", 5, 20],
  ["mugwort", 5, 20],
];

const PARTICLES = [
  ["pm2_5", "PM2.5"],
  ["pm10", "PM10"],
  ["ozone", "ozone"],
];

let _location = AUTO_PLACE;
let _scale = "european";
let _readings = null;
let _places = null;

const _plain = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  return typeof slot?.t === "function" ? slot.t(full, vars, locale) : full;
};

const _readingsFor = async (context, place) => {
  const lat = place.lat.toFixed(2);
  const lon = place.lon.toFixed(2);
  const key = `${lat},${lon}`;
  const hit = await _readings?.get(key);
  if (hit) return hit;
  const fields = ["european_aqi", "us_aqi", "pm2_5", "pm10", "ozone", ...POLLENS.map(([p]) => `${p}_pollen`)];
  const data = await fetchJson(context, `${API}?latitude=${lat}&longitude=${lon}&current=${fields.join(",")}&timezone=auto`);
  if (!data?.current || !Number.isFinite(data.current.european_aqi)) throw new Error("No air quality reading");
  await _readings?.set(key, data);
  return data;
};

export const band = (scale, value) => {
  const { bands } = SCALES[scale];
  const index = Math.max(0, bands.findIndex(([, , hi], i) => value < hi || i === bands.length - 1));
  const [key, lo, hi] = bands[index];
  const within = Math.min(1, Math.max(0, (value - lo) / (hi - lo)));
  return { key, index, position: Math.round(((index + within) / bands.length) * 1000) / 10 };
};

export const pollenLevels = (current) => {
  const levels = POLLENS.map(([name, moderate, high]) => {
    const value = current?.[`${name}_pollen`];
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return null;
    const v = Number(value);
    const level = v >= high ? "high" : v >= moderate ? "moderate" : v >= 1 ? "low" : "";
    return { name, level, ratio: v / high };
  });
  if (levels.every((l) => l === null)) return null;
  return levels.filter((l) => l?.level).sort((a, b) => b.ratio - a.ratio).slice(0, POLLEN_SHOWN);
};

const _updated = (slot, data, locale) => {
  const local = Date.parse(`${data.current.time}:00Z`);
  if (!Number.isFinite(local)) return "";
  const at = local - Number(data.utc_offset_seconds || 0) * 1000;
  const minutes = Math.max(0, Math.round((Date.now() - at) / 60000));
  if (minutes < 1) return _plain(slot, "updatedNow", {}, locale);
  const ago = minutes < 120
    ? new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" }).format(-minutes, "minute")
    : new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" }).format(-Math.round(minutes / 60), "hour");
  return _plain(slot, "updated", { ago }, locale);
};

const _gauge = (scale, level, label) => {
  const stops = SCALES[scale].bands
    .map((_, i, all) => `var(--tk-aq-${i}) ${Math.round((i / all.length) * 1000) / 10}% ${Math.round(((i + 1) / all.length) * 1000) / 10}%`)
    .join(", ");
  return `<div class="tk-aq-gauge" role="img" aria-label="${label}" style="background:linear-gradient(90deg, ${stops})"><span style="left:${level.position}%"></span></div>`;
};

const _tiles = (tr, current, locale) =>
  `<div class="tk-aq-tiles">${PARTICLES.map(([field, name]) => {
    const v = Number(current[field]);
    const value = Number.isFinite(v) ? esc(formatNumber(v, locale, { maximumFractionDigits: 0 })) : "–";
    const label = field === "ozone" ? tr("ozone", {}, locale) : field === "pm2_5" ? tr("pm25", {}, locale) : esc(name);
    return `<div class="tk-panel"><div class="tk-m">${label}</div><div class="tk-aq-v">${value} <span class="tk-m">µg/m³</span></div></div>`;
  }).join("")}</div>`;

const _note = (tr, slot, current, level, locale) => {
  const pollen = pollenLevels(current);
  const parts = [];
  if (pollen && !pollen.length) parts.push(tr("pollenNone", {}, locale));
  if (pollen?.length) {
    const list = pollen
      .map((p) => _plain(slot, "pollenItem", { name: _plain(slot, `pollens.${p.name}`, {}, locale), level: _plain(slot, `pollenLevels.${p.level}`, {}, locale) }, locale))
      .join(", ");
    parts.push(tr("pollenSome", { list }, locale));
  }
  parts.push(tr(`advice.${Math.min(level.index, 5)}`, {}, locale));
  return `<p class="tk-m">${parts.join(" ")}</p>`;
};

const _render = (slot, place, data, locale) => {
  const tr = makeT(slot, NS);
  const scale = SCALES[_scale] && Number.isFinite(data.current[SCALES[_scale].field]) ? _scale : "european";
  const value = Math.round(Number(data.current[SCALES[scale].field]));
  const level = band(scale, value);
  const levelLabel = tr(`levels.${level.key}`, {}, locale);
  const updated = _updated(slot, data, locale);
  const where = [place.admin1, place.country].filter((v) => v && v !== place.name).join(", ");
  const body = `<div class="tk-row tk-aq-head">
  <div>
    <p class="tk-m"${where ? ` title="${esc(where)}"` : ""}>${tr(scale === "us" ? "placeUs" : "placeEu", { place: place.name }, locale)}</p>
    <p class="tk-big">${esc(formatNumber(value, locale))}</p>
  </div>
  <span class="tk-tag tk-aq-tag${level.index > 1 ? " tk-warm" : ""}" data-level="${level.index}">${levelLabel}</span>
</div>
${_gauge(scale, level, tr("gauge", { value, level: _plain(slot, `levels.${level.key}`, {}, locale) }, locale))}
${_tiles(tr, data.current, locale)}
${_note(tr, slot, data.current, level, locale)}`;
  const src = `<div class="tk-src"><span>${link(SITE, "Open-Meteo")} · ${link(CAMS, "Copernicus CAMS")}${updated ? ` · ${esc(updated)}` : ""}</span>${link(SCALES[scale].about, tr("about", {}, locale))}</div>`;
  return widget({ kind: KIND, label: tr("label", { place: place.name }, locale), data: { scale }, body, src });
};

export const slot = {
  name: "Trankil · Air quality",
  description: "Air quality index, fine particles, ozone and pollen for a place, from Open-Meteo (Copernicus CAMS).",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  settingsSchema: [
    {
      key: "location",
      label: "Default place",
      type: "text",
      placeholder: "Lyon",
      description: "Used when the search names no place (\"air quality\"). A city, optionally with its country: \"Lyon\", \"Paris, FR\". Leave empty to use this instance's own location, looked up from its public address once a day; the visitor's location is never looked up. Type \"off\" to answer only searches that name a place.",
    },
    {
      key: "scale",
      label: "Index",
      type: "select",
      options: ["european", "us"],
      optionLabels: ["European AQI (EEA)", "US AQI (EPA)"],
      default: "european",
    },
  ],

  configure(settings) {
    _location = locationSetting(settings?.location);
    _scale = settings?.scale === "us" ? "us" : "european";
  },

  init(ctx) {
    _readings = ctx.useCache?.("ext:trankil-air-quality:readings", AIR_TTL_MS) ?? null;
    _places = ctx.useCache?.("ext:trankil-air-quality:places", GEO_TTL_MS) ?? null;
  },

  trigger(query) {
    const parsed = parseQuery(query);
    return Boolean(parsed && (parsed.place || _location));
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed || !(parsed.place || _location)) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      const place = await resolvePlace(context, parsed, _location, { lang: geoLang(locale), cache: _places });
      if (!place) return { html: "" };
      const data = await _readingsFor(context, place);
      return { html: localize(this, _render(this, place, data, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
