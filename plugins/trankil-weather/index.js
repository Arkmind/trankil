import { SLOT_POSITIONS, esc, fetchJson, link, localize, makeT, offerAiTools, queryLocale, safeLocale, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { bigIcon, condition, isWet, smallIcon } from "./lib/icons.js";
import { dayIndex, parseQuery } from "./lib/parse.js";
import { geoLang, AUTO_PLACE, locationSetting, resolvePlace } from "./lib/place.js";

export { parseQuery } from "./lib/parse.js";

const NS = "trankil-weather-slot";
const KIND = "weather";
const API = "https://api.open-meteo.com/v1/forecast";
const SITE = "https://open-meteo.com/";
const FORECAST_TTL_MS = 10 * 60 * 1000;
const GEO_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const HOUR_TILES = 6;
const HOUR_STEP = 2;
const WET_PROBABILITY = 50;
const HOUR_RAIN_SHOWN = 20;
const DAY_RAIN_SHOWN = 10;
const FAHRENHEIT_REGIONS = new Set(["US", "LR", "MM", "BS", "BZ", "KY", "PW"]);
const UNITS = ["auto", "celsius", "fahrenheit"];
const MARK = "\u0001";

let _location = AUTO_PLACE;
let _units = "auto";
let _forecasts = null;
let _places = null;
let _ctx = null;

const _plain = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  return typeof slot?.t === "function" ? slot.t(full, vars, locale) : full;
};

const _unitFor = (locale) => {
  if (_units === "celsius") return "c";
  if (_units === "fahrenheit") return "f";
  const region = locale.split("-").find((part, i) => i > 0 && /^[A-Z]{2}$/.test(part));
  return region && FAHRENHEIT_REGIONS.has(region) ? "f" : "c";
};

const _deg = (celsius, unit) => {
  const v = Math.round(unit === "f" ? (celsius * 9) / 5 + 32 : celsius);
  return `${Object.is(v, -0) ? 0 : v}°`;
};

const _temp = (celsius, unit) => `<span data-c="${esc(Math.round(celsius * 10) / 10)}">${esc(_deg(celsius, unit))}</span>`;

const _forecast = async (context, place) => {
  const lat = place.lat.toFixed(2);
  const lon = place.lon.toFixed(2);
  const key = `${lat},${lon}`;
  const hit = await _forecasts?.get(key);
  if (hit) return hit;
  const url = `${API}?latitude=${lat}&longitude=${lon}`
    + "&current=temperature_2m,apparent_temperature,weather_code,is_day"
    + "&hourly=temperature_2m,precipitation_probability,weather_code"
    + "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max"
    + "&timezone=auto&forecast_days=7&forecast_hours=12";
  const data = await fetchJson(context, url);
  if (!Number.isFinite(data?.current?.temperature_2m) || !Array.isArray(data?.daily?.time) || !data.daily.time.length) {
    throw new Error("Incomplete forecast");
  }
  await _forecasts?.set(key, data);
  return data;
};

const _period = (localIso, nowIso) => {
  const hour = Number(String(localIso).slice(11, 13));
  const nextDay = String(localIso).slice(0, 10) !== String(nowIso).slice(0, 10);
  if (hour >= 22 || hour < 5) return "night";
  if (nextDay || hour < 12) return "morning";
  if (hour < 14) return "midday";
  if (hour < 18) return "afternoon";
  return "evening";
};

export const outlook = (data) => {
  const times = data.hourly?.time || [];
  const probs = data.hourly?.precipitation_probability || [];
  const codes = data.hourly?.weather_code || [];
  const wet = (i) => Number(probs[i]) >= WET_PROBABILITY || (isWet(codes[i]) && Number(probs[i]) >= 30);
  const nowWet = isWet(data.current.weather_code) || wet(0);
  for (let i = 1; i < times.length; i++) {
    if (wet(i) !== nowWet) return `${nowWet ? "clearing" : "dryUntil"}.${_period(times[i], times[0])}`;
  }
  return nowWet ? "wetAll" : "dryAll";
};

const _hourLabel = (localIso, locale) => {
  const hour = Number(String(localIso).slice(11, 13));
  const label = new Intl.DateTimeFormat(locale, { hour: "numeric", timeZone: "UTC" }).format(Date.UTC(2000, 0, 1, hour));
  return /^\d+$/.test(label) ? `${label}:00` : label;
};

const _dayLabel = (tr, iso, i, locale) =>
  i === 0
    ? tr("today", {}, locale)
    : esc(new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(Date.parse(`${iso}T12:00:00Z`)));

const _updated = (slot, data, locale) => {
  const local = Date.parse(`${data.current.time}:00Z`);
  if (!Number.isFinite(local)) return "";
  const at = local - Number(data.utc_offset_seconds || 0) * 1000;
  const minutes = Math.max(0, Math.round((Date.now() - at) / 60000));
  if (minutes < 1) return _plain(slot, "updatedNow", {}, locale);
  const ago = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" }).format(-minutes, "minute");
  return _plain(slot, "updated", { ago }, locale);
};

const _hours = (data, unit, locale) => {
  const h = data.hourly || {};
  const tiles = [];
  for (let i = 0; i < HOUR_TILES; i++) {
    const at = i * HOUR_STEP;
    if (!h.time?.[at] || !Number.isFinite(h.temperature_2m?.[at])) break;
    const rain = Number(h.precipitation_probability?.[at]);
    tiles.push(`<li class="tk-we-hour"><span class="tk-m">${esc(_hourLabel(h.time[at], locale))}</span><span class="tk-we-hour-t">${_temp(h.temperature_2m[at], unit)}</span><span class="tk-we-rain">${rain >= HOUR_RAIN_SHOWN ? `${esc(Math.round(rain))}%` : "·"}</span></li>`);
  }
  return tiles.length ? `<ol class="tk-we-hours">${tiles.join("")}</ol>` : "";
};

const _days = (tr, data, unit, focus, locale) => {
  const d = data.daily;
  const rows = d.time
    .map((iso, i) => ({ iso, i, lo: Number(d.temperature_2m_min?.[i]), hi: Number(d.temperature_2m_max?.[i]) }))
    .filter((r) => Number.isFinite(r.lo) && Number.isFinite(r.hi));
  if (!rows.length) return "";
  const min = Math.min(...rows.map((r) => r.lo));
  const max = Math.max(...rows.map((r) => r.hi));
  const span = max - min || 1;
  const items = rows.map(({ iso, i, lo, hi }) => {
    const rain = Number(d.precipitation_probability_max?.[i]);
    const left = Math.round(((lo - min) / span) * 100);
    const width = Math.min(100 - left, Math.max(4, Math.round(((hi - lo) / span) * 100)));
    const label = tr(`conditions.${condition(d.weather_code?.[i])}`, {}, locale);
    const on = i === focus;
    return `<li class="tk-row tk-we-day${on ? " tk-on" : ""}"${on ? ' aria-current="date"' : ""}>
  <span class="tk-we-dname">${_dayLabel(tr, iso, i, locale)}</span>
  <span class="tk-we-dicon" title="${label}"><span class="tk-sr">${label}</span>${smallIcon(d.weather_code?.[i])}</span>
  <span class="tk-we-rain tk-we-drain">${rain >= DAY_RAIN_SHOWN ? `${esc(Math.round(rain))}%` : ""}</span>
  <span class="tk-m tk-we-lo">${_temp(lo, unit)}</span>
  <span class="tk-we-range" aria-hidden="true"><span style="left:${left}%;width:${width}%"></span></span>
  <span class="tk-we-hi">${_temp(hi, unit)}</span>
</li>`;
  });
  return `<ol class="tk-we-days">${items.join("")}</ol>`;
};

const _footer = (slot, data, unit, locale) => {
  const updated = _updated(slot, data, locale);
  const label = (u) => esc(_plain(slot, u === "c" ? "unitC" : "unitF", {}, locale));
  return `<div class="tk-src"><span>${link(SITE, "Open-Meteo")}${updated ? ` · ${esc(updated)}` : ""}</span><button type="button" class="tk-src-action" data-tk-unit="${unit}" data-label-c="${label("c")}" data-label-f="${label("f")}">${label(unit)}</button></div>`;
};

const _render = (slot, place, data, parsed, locale) => {
  const tr = makeT(slot, NS);
  const unit = _unitFor(locale);
  const current = data.current;
  const [y, m, d] = String(data.daily.time[0]).split("-").map(Number);
  const index = dayIndex(parsed.day, { y, m, d });
  const focus = index >= 0 && index < data.daily.time.length ? index : -1;
  const cond = _plain(slot, `conditions.${condition(current.weather_code)}`, {}, locale);
  const summary = tr("summary", { cond, outlook: _plain(slot, outlook(data), {}, locale) }, locale);
  const feels = Number.isFinite(current.apparent_temperature)
    ? ` ${tr("feels", { t: MARK }, locale).replace(MARK, _temp(current.apparent_temperature, unit))}`
    : "";
  const where = [place.admin1, place.country].filter((v) => v && v !== place.name).join(", ");
  const body = `<div class="tk-row tk-we-head">
  <div>
    <p class="tk-m"${where ? ` title="${esc(where)}"` : ""}>${tr("placeNow", { place: place.name }, locale)}</p>
    <p class="tk-big tk-we-now">${_temp(current.temperature_2m, unit)}</p>
    <p class="tk-p">${summary}${feels}</p>
  </div>
  ${bigIcon(current.weather_code, current.is_day !== 0)}
</div>
${_hours(data, unit, locale)}
${_days(tr, data, unit, focus, locale)}`;
  return widget({
    kind: KIND,
    label: tr("label", { place: place.name }, locale),
    data: { unit },
    body,
    src: _footer(slot, data, unit, locale),
  });
};

export const slot = {
  name: "Trankil · Weather",
  description: "Weather now, the next hours and the week for a place, from Open-Meteo.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  settingsSchema: [
    {
      key: "location",
      label: "Default place",
      type: "text",
      placeholder: "Lyon",
      description: "Used when the search names no place (\"weather tomorrow\"). A city, optionally with its country: \"Lyon\", \"Paris, FR\". Leave empty to use this instance's own location, looked up from its public address once a day; the visitor's location is never looked up. Type \"off\" to answer only searches that name a place.",
    },
    {
      key: "units",
      label: "Temperature unit",
      type: "select",
      options: UNITS,
      optionLabels: ["From the visitor's language (°F for en-US)", "Celsius", "Fahrenheit"],
      default: "auto",
      description: "Visitors can still switch on the card.",
    },
  ],

  configure(settings) {
    _location = locationSetting(settings?.location);
    _units = UNITS.includes(settings?.units) ? settings.units : "auto";
  },

  init(ctx) {
    _forecasts = ctx.useCache?.("ext:trankil-weather:forecast", FORECAST_TTL_MS) ?? null;
    _places = ctx.useCache?.("ext:trankil-weather:places", GEO_TTL_MS) ?? null;
    _ctx = ctx;
    offerAiTools(slot, {
      tools: toolsFor(slot, {
        place: (name, locale) => resolvePlace(_ctx, { place: name, strict: false }, _location, { lang: geoLang(locale), cache: _places }),
        forecast: (place) => _forecast(_ctx, place),
        unit: (locale) => _unitFor(safeLocale(locale)),
      }),
    });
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
      const data = await _forecast(context, place);
      return { html: localize(this, _render(this, place, data, parsed, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
