import { proxyImage } from "../_kit/kit.js";
import { config, toolContext } from "./config.js";
import { countryName, filmDetails, findFilm, runtimeLabel } from "./film.js";
import { tmdb, tmdbImage, tmdbLocale, tmdbSite, yearOf } from "./tmdb.js";

const SUMMARY_OFFERS = 3;
const NS = "trankil-movie-slot";
const MIN_VOTES = 5;
const MAX_TITLE = 120;
const MAX_OVERVIEW = 900;
const MAX_SNIPPET = 300;
const CARD_POSTER = "w92";
const COUNTRY = /^[A-Za-z]{2}$/;
const CARD_KINDS = new Set(["movie", "tv"]);
const MODES = [
  ["stream", "Streaming with a subscription"],
  ["free", "Free"],
  ["ads", "Free with ads"],
  ["rent", "Rent"],
  ["buy", "Buy"],
];
const FILM_PARAMS = {
  title: { type: "string", description: "The film's title, as the user wrote it or its original title." },
  year: { type: "integer", description: "Its release year, when known, to pick the right one among remakes." },
};

const _text = (value, max = MAX_TITLE) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

const _year = (value) => {
  const year = Number(value);
  return Number.isInteger(year) && year >= 1870 && year <= 2100 ? year : null;
};

const _country = (value) => (COUNTRY.test(String(value ?? "").trim()) ? String(value).trim().toUpperCase() : "");

const _say = (slot, key, vars, locale) => {
  const text = slot.t?.(`${NS}.${key}`, vars, locale);
  return typeof text === "string" && text !== `${NS}.${key}` ? text : "";
};

const _clip = (text, max) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

const _call = (name, args, extra = "") => `${name}(${JSON.stringify(_text(args?.title))}${_year(args?.year) ? `, ${_year(args.year)}` : ""}${extra})`;

const _named = (movie) => `${movie.title}${movie.year ? ` (${movie.year})` : ""}`;

const _locales = (loc) => (loc.lang === "en" ? [loc] : [loc, tmdbLocale("en-US", loc.region)]);

const _film = async (args, ctx, region) => {
  if (!config().apiKey) throw new Error("TMDB API key is not set");
  const title = _text(args?.title);
  const loc = tmdbLocale(ctx?.locale, region);
  if (!title) return { title, loc, movie: null };
  const context = toolContext(ctx?.signal);
  const parsed = { term: title, year: _year(args?.year), generic: false };
  for (const attempt of _locales(loc)) {
    const hit = await findFilm(context, parsed, attempt, MIN_VOTES);
    if (hit) return { title, loc, movie: await filmDetails(context, hit.id, loc) };
  }
  return { title, loc, movie: null };
};

const _notFound = (slot, title, args, ctx) => ({
  text: `TMDB has no film called "${title}"${_year(args?.year) ? ` from around ${_year(args.year)}` : ""}.`,
  summary: _say(slot, "ai.noFilm", { title }, ctx?.locale),
});

const _infoText = (movie) =>
  [
    `${_named(movie)}, film, TMDB id ${movie.id}.`,
    movie.originalTitle && movie.originalTitle !== movie.title ? `Original title: ${movie.originalTitle}.` : "",
    movie.release ? `Release date: ${movie.release}.` : "",
    movie.runtime ? `Runtime: ${movie.runtime} minutes.` : "",
    movie.genres.length ? `Genres: ${movie.genres.join(", ")}.` : "",
    movie.directors.length ? `Directed by ${movie.directors.join(", ")}.` : "",
    movie.cast.length ? `Cast: ${movie.cast.map((c) => (c.character ? `${c.name} (${c.character})` : c.name)).join(", ")}.` : "",
    movie.certification ? `Age rating: ${movie.certification}.` : "",
    movie.score !== null ? `TMDB user score: ${movie.score}/100 from ${movie.votes} votes.` : "",
    movie.trailer ? `Trailer: ${movie.trailer}` : "",
    movie.overview ? `Overview: ${_clip(movie.overview, MAX_OVERVIEW)}` : "",
  ]
    .filter(Boolean)
    .join("\n");

const _infoSummary = (slot, movie, locale) => {
  const tr = (key, vars, at) => _say(slot, key, vars, at);
  return [
    _named(movie),
    runtimeLabel(tr, movie.runtime, locale),
    movie.directors.length ? _say(slot, "directedBy", { names: movie.directors.join(", ") }, locale) : "",
  ]
    .filter(Boolean)
    .join(" · ");
};

const _page = (movie) => ({
  title: `${_named(movie)} - TMDB`,
  url: tmdbSite(`movie/${movie.id}`),
  snippet: _clip(movie.overview, MAX_SNIPPET),
  name: "TMDB",
});

const _offers = (providers) =>
  MODES.map(([mode, label]) => [label, providers.items.filter((item) => item.mode === mode).map((item) => item.name)])
    .filter(([, names]) => names.length)
    .map(([label, names]) => `${label}: ${names.join(", ")}`);

const _offerLabel = (slot, item, locale) => (item.mode === "stream" ? item.name : _say(slot, `providers.${item.mode}`, { name: item.name }, locale) || item.name);

const _offerList = (slot, items, locale) => {
  const shown = items.slice(0, SUMMARY_OFFERS).map((item) => _offerLabel(slot, item, locale)).join(", ");
  return items.length > SUMMARY_OFFERS ? `${shown} +${items.length - SUMMARY_OFFERS}` : shown;
};

const _watch = async (slot, args, ctx) => {
  const { title, loc, movie } = await _film(args, ctx, _country(args?.country) || config().region);
  if (!movie) return _notFound(slot, title, args, ctx);
  const country = countryName(loc.region, ctx?.locale);
  if (!movie.providers) {
    return {
      text: `TMDB lists no streaming, rental or purchase offer for ${_named(movie)} in ${loc.region} right now.`,
      summary: `${movie.title} · ${_say(slot, "noProviders", { country }, ctx?.locale)}`,
      sources: [_page(movie)],
    };
  }
  const offers = _offers(movie.providers);
  return {
    text: [`Where to watch ${_named(movie)} in ${loc.region} (TMDB, data from JustWatch):`, ...offers, `Watch page: ${movie.providers.href}`].join("\n"),
    summary: _say(slot, "ai.watch", { title: movie.title, country, list: _offerList(slot, movie.providers.items, ctx?.locale) }, ctx?.locale),
    sources: [{ title: `${_named(movie)} - where to watch in ${loc.region}`, url: movie.providers.href, snippet: offers.join(". "), name: "JustWatch" }],
  };
};

export const findTitle = async (query, options) => {
  const { apiKey, signProxyUrl } = config();
  const title = _text(query?.title);
  if (!apiKey || !title) return null;
  try {
    const loc = tmdbLocale(options?.locale);
    const data = await tmdb(toolContext(options?.signal), apiKey, "search/multi", { query: title, language: loc.language, include_adult: "false" });
    const wanted = _year(query?.year);
    const near = (r) => !wanted || Math.abs((yearOf(r.release_date || r.first_air_date) ?? 0) - wanted) <= 1;
    const hit = (data?.results || []).find((r) => CARD_KINDS.has(r?.media_type) && Number.isInteger(r.id) && r.id > 0 && near(r));
    if (!hit) return null;
    return {
      kind: hit.media_type,
      id: hit.id,
      year: yearOf(hit.release_date || hit.first_air_date) ?? 0,
      poster: proxyImage({ signProxyUrl }, tmdbImage(hit.poster_path, CARD_POSTER)),
      href: tmdbSite(`${hit.media_type}/${hit.id}`),
    };
  } catch (err) {
    console.debug(`[${NS}] ${err?.message || err}`);
    return null;
  }
};

export const toolsFor = (slot) => [
  {
    name: "film_info",
    group: "tmdb",
    use: "look up a film's details: runtime, release date, director, cast, genres, rating, plot",
    description:
      "Details of one film from TMDB: release date, runtime, genres, director, main cast with their roles, age rating, TMDB user score, trailer and plot overview. For films only: series have their own tool.",
    parameters: { type: "object", properties: FILM_PARAMS, required: ["title"] },
    call: (args) => _call("tmdb.movie", args),
    available: () => Boolean(config().apiKey),
    run: async (args, ctx) => {
      const { title, movie } = await _film(args, ctx, config().region);
      if (!movie) return _notFound(slot, title, args, ctx);
      return { text: _infoText(movie), summary: _infoSummary(slot, movie, ctx?.locale), sources: [_page(movie)] };
    },
  },
  {
    name: "film_watch",
    group: "watch",
    use: "find where a film streams, or can be rented or bought, in the user's country",
    description:
      "Where one film can be watched right now in a country, from TMDB's JustWatch data: streaming subscriptions, free and ad-supported services, rental and purchase. Uses the user's country unless another is given.",
    parameters: {
      type: "object",
      properties: {
        ...FILM_PARAMS,
        country: { type: "string", description: "Two-letter country code (FR, US, GB...), only when the user asks about another country than theirs." },
      },
      required: ["title"],
    },
    call: (args) => _call("tmdb.watch_providers", args, _country(args?.country) ? `, ${_country(args.country)}` : ""),
    available: () => Boolean(config().apiKey),
    run: (args, ctx) => _watch(slot, args, ctx),
  },
];
