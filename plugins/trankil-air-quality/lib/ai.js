import { formatNumber } from "../_kit/kit.js";
import { POLLENS, SCALES, band } from "./levels.js";

const NS = "trankil-air-quality-slot";
const SITE = "https://open-meteo.com/en/docs/air-quality-api";
const MAX_PLACE = 60;
const INDEX_NAMES = { european: "European AQI (EEA)", us: "US AQI (EPA)" };

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const text = slot.t?.(full, vars, locale);
  return typeof text === "string" && text !== full ? text : "";
};

const _placeArg = (args) => String(args?.place ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_PLACE);

const _english = (slot, key) => (_say(slot, `levels.${key}`, {}, "en") || key).toLowerCase();

const _num = (value) => Math.round(Number(value) * 10) / 10;

const _bands = (slot, scale) =>
  SCALES[scale].bands.map(([key, lo, hi], i, all) => `${_english(slot, key)} ${lo}${i === all.length - 1 ? "+" : `-${hi}`}`).join(", ");

const _index = (slot, scale, current) => {
  const value = Number(current[SCALES[scale].field]);
  if (!Number.isFinite(value)) return "";
  const level = band(scale, Math.round(value));
  return `${INDEX_NAMES[scale]}: ${Math.round(value)}, ${_english(slot, level.key)} (bands: ${_bands(slot, scale)}).`;
};

const _pollen = (current) => {
  const known = POLLENS.filter(([name]) => Number.isFinite(Number(current[`${name}_pollen`] ?? NaN)));
  if (!known.length) return "Pollen: no data for this place (the model covers Europe only).";
  const items = known.map(([name, moderate, high]) => {
    const v = Number(current[`${name}_pollen`]);
    const level = v >= high ? "high" : v >= moderate ? "moderate" : v >= 1 ? "low" : "none";
    return `${name} ${_num(v)} (${level})`;
  });
  return `Pollen in grains/m³: ${items.join(", ")}.`;
};

const _text = (slot, place, data, scale) => {
  const c = data.current;
  const where = [place.name, place.admin1, place.country].filter((v, i, all) => v && all.indexOf(v) === i).join(", ");
  const other = scale === "us" ? "european" : "us";
  const value = Number(c[SCALES[scale].field]);
  const advice = Number.isFinite(value) ? _say(slot, `advice.${Math.min(band(scale, Math.round(value)).index, 5)}`, {}, "en") : "";
  const particles = [["pm2_5", "PM2.5"], ["pm10", "PM10"], ["ozone", "ozone"]]
    .filter(([field]) => Number.isFinite(Number(c[field] ?? NaN)))
    .map(([field, name]) => `${name} ${_num(c[field])} µg/m³`);
  return [
    `Air quality for ${where}, from Open-Meteo (Copernicus CAMS model). Reading for ${String(c.time).replace("T", " ")} local time (time zone ${data.timezone || place.tz || "UTC"}).`,
    _index(slot, scale, c),
    _index(slot, other, c),
    particles.length ? `${particles.join(", ")}.` : "",
    _pollen(c),
    advice ? `Advice: ${advice}` : "",
  ]
    .filter(Boolean)
    .join("\n");
};

const _summary = (slot, place, data, scale, locale) => {
  const value = Math.round(Number(data.current[SCALES[scale].field]));
  const level = _say(slot, `levels.${band(scale, value).key}`, {}, locale).toLocaleLowerCase(locale);
  const index = _say(slot, scale === "us" ? "ai.us" : "ai.eu", {}, locale);
  return _say(slot, "ai.summary", { place: place.name, index, value: formatNumber(value, locale), level }, locale);
};

export const toolsFor = (slot, { place, readings, scale } = {}) => [
  {
    name: "air_quality",
    group: "weather",
    use: "the air quality now for a place: index, fine particles, ozone and pollen",
    description:
      "Current air quality for a place, from Open-Meteo (Copernicus CAMS): the European (EEA) and US (EPA) air quality indexes with their bands, PM2.5, PM10 and ozone in µg/m³, and pollen counts in Europe. Leave place empty for this instance's default place.",
    parameters: {
      type: "object",
      properties: { place: { type: "string", description: "A city, optionally with its country: Lyon, Paris, FR, Delhi, IN." } },
    },
    call: (args) => {
      const name = _placeArg(args);
      return name ? `air_quality("${name}")` : "air_quality()";
    },
    run: async (args, ctx) => {
      const locale = ctx?.locale;
      const asked = _placeArg(args);
      const where = await place(asked, locale);
      if (!where) {
        return asked
          ? { text: `No place called "${asked}" was found, so there is no air quality reading.`, summary: _say(slot, "ai.notFound", { place: asked }, locale) }
          : { text: "No place was given and this instance has no default place: ask which place.", summary: _say(slot, "ai.noPlace", {}, locale) };
      }
      const data = await readings(where);
      const shown = scale() === "us" && Number.isFinite(Number(data.current.us_aqi ?? NaN)) ? "us" : "european";
      return {
        text: _text(slot, where, data, shown),
        summary: _summary(slot, where, data, shown, locale),
        sources: [{ title: `Air quality in ${where.name} (Open-Meteo, Copernicus CAMS)`, url: SITE, snippet: _index(slot, shown, data.current), name: "Open-Meteo" }],
      };
    },
  },
];
