import { formatNumber } from "../_kit/kit.js";
import { condition } from "./icons.js";

const NS = "trankil-weather-slot";
const SITE = "https://open-meteo.com/";
const MAX_PLACE = 60;

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const text = slot.t?.(full, vars, locale);
  return typeof text === "string" && text !== full ? text : "";
};

const _placeArg = (args) => String(args?.place ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_PLACE);

const _deg = (celsius, unit) => Math.round(unit === "f" ? (celsius * 9) / 5 + 32 : celsius);

const _temp = (celsius, unit) => `${_deg(celsius, unit)} °${unit === "f" ? "F" : "C"}`;

const _english = (slot, code) => {
  const key = condition(code);
  return (_say(slot, `conditions.${key}`, {}, "en") || key).toLowerCase();
};

const _weekday = (iso) => new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(Date.parse(`${iso}T12:00:00Z`));

const _now = (slot, data, unit) => {
  const c = data.current;
  const feels = Number.isFinite(c.apparent_temperature) ? `, feels like ${_temp(c.apparent_temperature, unit)}` : "";
  return `Now (${String(c.time).replace("T", " ")}): ${_temp(c.temperature_2m, unit)}${feels}, ${_english(slot, c.weather_code)}.`;
};

const _hours = (slot, data, unit) => {
  const h = data.hourly || {};
  const items = (h.time || [])
    .map((iso, i) => ({ iso, t: h.temperature_2m?.[i], rain: Number(h.precipitation_probability?.[i]), code: h.weather_code?.[i] }))
    .filter((hour) => Number.isFinite(hour.t))
    .map((hour) => `${String(hour.iso).slice(11, 16)} ${_temp(hour.t, unit)}, ${_english(slot, hour.code)}${Number.isFinite(hour.rain) ? `, ${Math.round(hour.rain)}% chance of rain` : ""}`);
  return items.length ? `Next hours: ${items.join("; ")}.` : "";
};

const _days = (slot, data, unit) => {
  const d = data.daily;
  return d.time
    .map((iso, i) => {
      const lo = d.temperature_2m_min?.[i];
      const hi = d.temperature_2m_max?.[i];
      if (!Number.isFinite(lo) || !Number.isFinite(hi)) return "";
      const rain = Number(d.precipitation_probability_max?.[i]);
      return `- ${_weekday(iso)} ${iso}: ${_temp(lo, unit)} to ${_temp(hi, unit)}, ${_english(slot, d.weather_code?.[i])}${Number.isFinite(rain) ? `, ${Math.round(rain)}% chance of rain` : ""}`;
    })
    .filter(Boolean)
    .join("\n");
};

const _text = (slot, place, data, unit) => {
  const where = [place.name, place.admin1, place.country].filter((v, i, all) => v && all.indexOf(v) === i).join(", ");
  const days = _days(slot, data, unit);
  return [
    `Weather for ${where}, from Open-Meteo. Times are local (time zone ${data.timezone || place.tz || "UTC"}), temperatures in °${unit === "f" ? "F" : "C"}.`,
    _now(slot, data, unit),
    _hours(slot, data, unit),
    days ? `Next days:\n${days}` : "",
  ]
    .filter(Boolean)
    .join("\n");
};

const _summary = (slot, place, data, unit, locale) => {
  const temp = `${formatNumber(_deg(data.current.temperature_2m, unit), locale)} °${unit === "f" ? "F" : "C"}`;
  const cond = _say(slot, `conditions.${condition(data.current.weather_code)}`, {}, locale).toLocaleLowerCase(locale);
  return _say(slot, "ai.summary", { temp, cond, place: place.name }, locale);
};

export const toolsFor = (slot, { place, forecast, unit } = {}) => [
  {
    name: "weather",
    group: "weather",
    use: "the weather now and the forecast for a place: next hours and the next 7 days",
    description:
      "Current weather, the next 12 hours and the next 7 days for a place, from Open-Meteo: temperature, feels-like, conditions, chance of rain, daily lows and highs. Leave place empty for this instance's default place.",
    parameters: {
      type: "object",
      properties: { place: { type: "string", description: "A city, optionally with its country: Lyon, Paris, FR, Portland, US." } },
    },
    call: (args) => {
      const name = _placeArg(args);
      return name ? `weather("${name}")` : "weather()";
    },
    run: async (args, ctx) => {
      const locale = ctx?.locale;
      const asked = _placeArg(args);
      const where = await place(asked, locale);
      if (!where) {
        return asked
          ? { text: `No place called "${asked}" was found, so there is no forecast.`, summary: _say(slot, "ai.notFound", { place: asked }, locale) }
          : { text: "No place was given and this instance has no default place: ask which place.", summary: _say(slot, "ai.noPlace", {}, locale) };
      }
      const data = await forecast(where);
      const u = unit(locale);
      return {
        text: _text(slot, where, data, u),
        summary: _summary(slot, where, data, u, locale),
        sources: [{ title: `Open-Meteo forecast for ${where.name}`, url: SITE, snippet: _now(slot, data, u), name: "Open-Meteo" }],
      };
    },
  },
];
