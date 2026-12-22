import { fetchJson, fold } from "../_kit/kit.js";
import { CITIES, COUNTRIES, FR_NAMES, STOP_WORDS, ZONE_WORDS } from "./places.js";

const GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";
const GEOCODE_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_PLACE_LENGTH = 60;
const MAX_PLACE_WORDS = 5;
const GEOCODE_COUNT = 5;

const _env = { fetch: null, places: null };

export function initZones(ctx) {
  _env.fetch = ctx?.fetch ?? _env.fetch;
  _env.places = ctx?.useCache?.(`ext:${ctx.pluginId || "trankil-clock"}:places`, GEOCODE_TTL_MS) ?? null;
}

export const normalize = (value) => fold(value).replace(/[?!.,;:]+$/g, "").trim();

export const stripArticle = (place) => place.replace(/^(?:the\s+|le\s+|la\s+|les\s+|l')/, "").trim();

export const bare = (place) => stripArticle(place.replace(/^(?:(?:a|au|aux|en|de|du|des|in|at|of|for|with|avec|et|and|vs|-)\s+|d')/, "").trim());

export const known = (key) => Boolean(CITIES[key] || COUNTRIES[key] || ZONE_WORDS[key]);

export const acceptable = (place) => {
  if (!place || place.length > MAX_PLACE_LENGTH || place.split(" ").length > MAX_PLACE_WORDS) return false;
  if (/\d/.test(place) || /^(?:a|an|un|une)\s/.test(place)) return false;
  const rest = stripArticle(place);
  return Boolean(rest) && !STOP_WORDS.has(rest) && !STOP_WORDS.has(rest.split(" ")[0]);
};

const _canonicalZone = (tz) => {
  if (typeof tz !== "string" || !tz) return null;
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: tz }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
};

const _titleCase = (key) => key.replace(/(^|[\s-])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase());

const _region = (code, locale) => {
  if (!code) return "";
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) || "";
  } catch {
    return "";
  }
};

const _fromMap = (key, locale) => {
  if (ZONE_WORDS[key]) return { tz: ZONE_WORDS[key], name: "UTC", country: "" };
  const city = CITIES[key];
  const french = locale.toLowerCase().startsWith("fr");
  if (city) return { tz: city[0], name: (french && FR_NAMES[key]) || city[2] || _titleCase(key), country: _region(city[1], locale) };
  const country = COUNTRIES[key];
  if (country) return { tz: country[0], name: _region(country[1], locale) || _titleCase(key), country: "" };
  return null;
};

const _fromIana = (place) => {
  if (!place.includes("/")) return null;
  const tz = _canonicalZone(place.replace(/\s+/g, "_"));
  return tz ? { tz, name: tz.split("/").pop().replace(/_/g, " "), country: "" } : null;
};

const _matches = (hitName, place) => {
  const name = normalize(hitName);
  return name === place || stripArticle(name) === place || (place.length >= 4 && name.startsWith(place));
};

const _geocode = async (context, place, lang) => {
  const key = `${lang}:${place}`;
  const cached = await _env.places?.get(key);
  if (cached) return cached.tz ? cached : null;
  const url = `${GEOCODE_URL}?name=${encodeURIComponent(place)}&count=${GEOCODE_COUNT}&language=${lang}&format=json`;
  const data = await fetchJson(context, url);
  const hit = (Array.isArray(data?.results) ? data.results : []).find((h) => _matches(String(h?.name || ""), place));
  const tz = hit ? _canonicalZone(hit.timezone) : null;
  const country = String(hit?.country || "");
  const entry = tz
    ? { tz, name: String(hit.name), country: normalize(country) === normalize(hit.name) ? "" : country, geocoded: true }
    : { tz: "" };
  await _env.places?.set(key, entry);
  return entry.tz ? entry : null;
};

export const resolvePlace = async (context, raw, locale) => {
  const place = normalize(raw);
  const rest = bare(place);
  const found = _fromMap(place, locale) || _fromMap(rest, locale) || _fromIana(place);
  if (found) return found;
  if (!acceptable(place)) return null;
  return _geocode(context ?? _env, rest, locale.split("-")[0].toLowerCase());
};

const _parts = (tz, date) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );

export const offsetMinutes = (tz, date) => {
  const p = _parts(tz, date);
  const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour) % 24, Number(p.minute));
  return Math.round((asUtc - Math.floor(date.getTime() / 60000) * 60000) / 60000);
};

export const utcLabel = (tz, date) => {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "shortOffset" })
    .formatToParts(date)
    .find((p) => p.type === "timeZoneName");
  const label = String(part?.value || "GMT").replace(/^GMT/, "UTC");
  return /^UTC[+-]0$/.test(label) ? "UTC" : label;
};

const _hour = (locale) => (new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions().hour12 ? "numeric" : "2-digit");

export const timeText = (tz, date, locale) =>
  new Intl.DateTimeFormat(locale, { timeZone: tz, hour: _hour(locale), minute: "2-digit" }).format(date);

export const dateText = (tz, date, locale) =>
  new Intl.DateTimeFormat(locale, { timeZone: tz, weekday: "long", day: "numeric", month: "long" }).format(date);
