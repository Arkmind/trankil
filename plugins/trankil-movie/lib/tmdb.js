import { fetchJson, safeLocale } from "../_kit/kit.js";

const API = "https://api.themoviedb.org/3";
const IMAGE_BASE = "https://image.tmdb.org/t/p";
const SITE = "https://www.themoviedb.org";
const BEARER = /^eyJ[\w-]*\.[\w-]+\.[\w-]+$/;
const REGION = /^[A-Z]{2}$/;
const IMAGE_PATH = /^\/[\w.-]+\.(?:jpe?g|png|webp)$/i;
const DEFAULT_REGIONS = {
  en: "US", fr: "FR", de: "DE", es: "ES", it: "IT", pt: "PT", nl: "NL", ja: "JP", ko: "KR", sv: "SE",
  da: "DK", nb: "NO", nn: "NO", no: "NO", fi: "FI", pl: "PL", tr: "TR", cs: "CZ", ru: "RU", uk: "UA",
  zh: "CN", ar: "SA", he: "IL", hi: "IN", el: "GR", hu: "HU", ro: "RO", ca: "ES", eu: "ES", gl: "ES",
};

export const SEARCH_EVIDENCE = "search";

export const TITLE_EVIDENCE = [
  ["movie", /themoviedb\.org\/movie\/(\d+)/i],
  ["tv", /themoviedb\.org\/tv\/(\d+)/i],
  ["imdb", /imdb\.com\/(?:[a-z]{2}\/)?title\/(tt\d{5,10})/i],
  ["search-movie", /letterboxd\.com\/film\/([\w-]+)/i],
  ["search-movie", /rottentomatoes\.com\/m\/([\w-]+)/i],
  ["search-tv", /rottentomatoes\.com\/tv\/([\w-]+)/i],
  ["search-movie", /allocine\.fr\/film\/fichefilm_gen_cfilm=(\d+)/i],
  ["search-tv", /allocine\.fr\/series\/ficheserie_gen_cserie=(\d+)/i],
  ["search-movie", /trakt\.tv\/movies\/([\w-]+)/i],
  ["search-tv", /trakt\.tv\/shows\/([\w-]+)/i],
  ["search-movie", /senscritique\.com\/film\/([\w-]+)/i],
  ["search-tv", /senscritique\.com\/serie\/([\w-]+)/i],
  ["search-movie", /justwatch\.com\/[a-z]{2}\/(?:movie|film|filme|pelicula)\/([\w-]+)/i],
  ["search-tv", /justwatch\.com\/[a-z]{2}\/(?:tv-show|tv-series|serie|series)\/([\w-]+)/i],
  ["search-movie", /wikipedia\.org\/wiki\/([^?#/]+_\((?:[^)]*_)?film(?:,_\d{4})?\))/i],
  ["search-tv", /wikipedia\.org\/wiki\/([^?#/]+_\([^)]*(?:TV_series|miniseries|s%C3%A9rie_t%C3%A9l%C3%A9vis%C3%A9e|série_télévisée)[^)]*\))/i],
];

export const tmdbSite = (path) => `${SITE}/${path}`;

export const tmdbImage = (path, size) => (typeof path === "string" && IMAGE_PATH.test(path) ? `${IMAGE_BASE}/${size}${path}` : "");

export const tmdbLocale = (locale, regionOverride = "") => {
  const tag = safeLocale(locale);
  const [lang, ...rest] = tag.split("-");
  const tagRegion = rest.find((part) => REGION.test(part));
  const fallback = tagRegion || DEFAULT_REGIONS[lang] || "US";
  const override = String(regionOverride || "").trim().toUpperCase();
  return { tag, lang, language: `${lang}-${fallback}`, region: REGION.test(override) ? override : fallback };
};

export const tmdb = (context, key, path, params = {}) => {
  const url = new URL(`${API}/${path}`);
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(name, String(value));
  }
  const bearer = BEARER.test(key);
  if (!bearer) url.searchParams.set("api_key", key);
  return fetchJson(context, url.href, bearer ? { headers: { Authorization: `Bearer ${key}` } } : {});
};

export const cached = async (cache, key, load) => {
  const hit = await cache?.get(key);
  if (hit) return hit;
  const value = await load();
  if (value) await cache?.set(key, value);
  return value;
};

export const resolveTitleEvidence = async (context, key, evidence, language) => {
  if (!evidence) return null;
  if (evidence.type === "movie" || evidence.type === "tv") return { kind: evidence.type, id: Number(evidence.id) };
  if (evidence.type.startsWith("search-")) return { kind: evidence.type.slice(7), id: null };
  if (evidence.type !== "imdb") return null;
  const found = await tmdb(context, key, `find/${evidence.id}`, { external_source: "imdb_id", language });
  if (found?.movie_results?.[0]?.id) return { kind: "movie", id: found.movie_results[0].id };
  if (found?.tv_results?.[0]?.id) return { kind: "tv", id: found.tv_results[0].id };
  if (found?.tv_episode_results?.[0]?.show_id) return { kind: "tv", id: found.tv_episode_results[0].show_id };
  return null;
};

export const yearOf = (iso) => {
  const year = Number(String(iso || "").slice(0, 4));
  return Number.isInteger(year) && year > 1800 ? year : null;
};

export const formatDay = (iso, locale, month = "long") => {
  const ms = Date.parse(String(iso || ""));
  if (!Number.isFinite(ms)) return "";
  return new Intl.DateTimeFormat(locale, { day: "numeric", month, year: "numeric", timeZone: "UTC" }).format(ms);
};

export const initials = (name) =>
  String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .filter((ch) => /\p{L}/u.test(ch))
    .slice(0, 2)
    .join("")
    .toUpperCase();

const POSTER_COLORS = [
  ["#1F3557", "#F4E3A1"], ["#6E1F24", "#F3D9C9"], ["#3B4A5C", "#E8E2D0"], ["#3F6B3A", "#EAF2DF"],
  ["#2E3440", "#D8DEE9"], ["#2B3A67", "#F2C9C3"], ["#4A3B2E", "#EEDFC8"], ["#6B5A2A", "#F5ECD0"],
  ["#3A2E4D", "#E9DDF5"], ["#8A2A22", "#F6D7C3"], ["#2F5363", "#F1E7D0"], ["#5A4632", "#F2E3C6"],
  ["#7A4B5B", "#F6E1E6"], ["#4E5A3A", "#EFEBD6"],
];

export const posterStyle = (title) => {
  const hash = [...String(title || "")].reduce((h, ch) => (h * 31 + ch.codePointAt(0)) >>> 0, 7);
  const [bg, fg] = POSTER_COLORS[hash % POSTER_COLORS.length];
  return `--tk-poster-bg:${bg};--tk-poster-fg:${fg}`;
};
