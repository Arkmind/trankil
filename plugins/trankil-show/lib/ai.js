import { config, toolContext } from "./config.js";
import { countryName, findSeries, pluralLabel, seriesDetails } from "./series.js";
import { formatDay, tmdbLocale, tmdbSite } from "./tmdb.js";

const SUMMARY_OFFERS = 3;
const NS = "trankil-show-slot";
const MIN_VOTES = 5;
const MAX_TITLE = 120;
const MAX_OVERVIEW = 900;
const MAX_SNIPPET = 300;
const COUNTRY = /^[A-Za-z]{2}$/;
const MODES = [
  ["stream", "Streaming with a subscription"],
  ["free", "Free"],
  ["ads", "Free with ads"],
  ["rent", "Rent"],
  ["buy", "Buy"],
];
const SERIES_PARAMS = {
  title: { type: "string", description: "The series' title, as the user wrote it or its original title." },
  year: { type: "integer", description: "The year it first aired, when known, to pick the right one among remakes." },
};

const _text = (value, max = MAX_TITLE) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

const _year = (value) => {
  const year = Number(value);
  return Number.isInteger(year) && year >= 1920 && year <= 2100 ? year : null;
};

const _country = (value) => (COUNTRY.test(String(value ?? "").trim()) ? String(value).trim().toUpperCase() : "");

const _say = (slot, key, vars, locale) => {
  const text = slot.t?.(`${NS}.${key}`, vars, locale);
  return typeof text === "string" && text !== `${NS}.${key}` ? text : "";
};

const _clip = (text, max) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

const _call = (name, args, extra = "") => `${name}(${JSON.stringify(_text(args?.title))}${_year(args?.year) ? `, ${_year(args.year)}` : ""}${extra})`;

const _years = (show) => {
  if (!show.firstYear) return "";
  if (show.ongoing) return `${show.firstYear}-`;
  return show.lastYear && show.lastYear !== show.firstYear ? `${show.firstYear}-${show.lastYear}` : String(show.firstYear);
};

const _named = (show) => `${show.name}${_years(show) ? ` (${_years(show)})` : ""}`;

const _locales = (loc) => (loc.lang === "en" ? [loc] : [loc, tmdbLocale("en-US", loc.region)]);

const _series = async (args, ctx, region, intent) => {
  if (!config().apiKey) throw new Error("TMDB API key is not set");
  const title = _text(args?.title);
  const loc = tmdbLocale(ctx?.locale, region);
  if (!title) return { title, loc, show: null };
  const context = toolContext(ctx?.signal);
  const parsed = { term: title, year: _year(args?.year), generic: false, intent: null };
  for (const attempt of _locales(loc)) {
    const hit = await findSeries(context, parsed, attempt, MIN_VOTES);
    if (hit) return { title, loc, show: await seriesDetails(context, hit.id, loc, intent) };
  }
  return { title, loc, show: null };
};

const _notFound = (slot, title, args, ctx) => ({
  text: `TMDB has no series called "${title}"${_year(args?.year) ? ` that started around ${_year(args.year)}` : ""}.`,
  summary: _say(slot, "ai.noSeries", { title }, ctx?.locale),
});

const _code = (ref) => `S${ref.s}E${ref.e}`;

const _episode = (ref) => `${_code(ref)}${ref.name ? ` "${ref.name}"` : ""}`;

const _count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

const _infoText = (show) =>
  [
    `${_named(show)}, series, TMDB id ${show.id}.`,
    show.originalName && show.originalName !== show.name ? `Original title: ${show.originalName}.` : "",
    show.status ? `Status: ${show.status}.` : "",
    show.network ? `Network: ${show.network}.` : "",
    show.creators.length ? `Created by ${show.creators.join(", ")}.` : "",
    show.genres.length ? `Genres: ${show.genres.join(", ")}.` : "",
    `${_count(show.seasonCount, "season")}, ${_count(show.episodeCount, "episode")}.`,
    show.seasonInfo.length ? `Seasons: ${show.seasonInfo.map((s) => `season ${s.n}, ${_count(s.episodes, "episode")}${s.year ? ` (${s.year})` : ""}`).join("; ")}.` : "",
    show.runtime ? `Episodes run about ${show.runtime} minutes.` : "",
    show.next ? `Next episode: ${_episode(show.next)}, ${show.next.airDate ? `airs ${show.next.airDate}` : "date not announced"}.` : "",
    show.last ? `Latest episode: ${_episode(show.last)}${show.last.airDate ? `, aired ${show.last.airDate}` : ""}.` : "",
    show.cast.length ? `Cast: ${show.cast.map((c) => (c.character ? `${c.name} (${c.character})` : c.name)).join(", ")}.` : "",
    show.overview ? `Overview: ${_clip(show.overview, MAX_OVERVIEW)}` : "",
  ]
    .filter(Boolean)
    .join("\n");

const _status = (slot, show, locale) => {
  if (show.next) {
    const date = formatDay(show.next.airDate, locale);
    return [_say(slot, "next", { code: _code(show.next) }, locale), date ? _say(slot, "airs", { date }, locale) : ""].filter(Boolean).join(" · ");
  }
  return show.ongoing ? "" : _say(slot, show.canceled ? "canceled" : "ended", {}, locale);
};

const _infoSummary = (slot, show, locale) => {
  const tr = (key, vars, at) => _say(slot, key, vars, at);
  return [show.name, pluralLabel(tr, "seasons", show.seasonCount, locale), pluralLabel(tr, "episodes", show.episodeCount, locale), _status(slot, show, locale)]
    .filter(Boolean)
    .join(" · ");
};

const _page = (show) => ({
  title: `${_named(show)} - TMDB`,
  url: tmdbSite(`tv/${show.id}`),
  snippet: _clip(show.overview, MAX_SNIPPET),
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
  const { title, loc, show } = await _series(args, ctx, _country(args?.country) || config().region, "watch");
  if (!show) return _notFound(slot, title, args, ctx);
  const country = countryName(loc.region, ctx?.locale);
  if (!show.providers) {
    return {
      text: `TMDB lists no streaming, rental or purchase offer for ${_named(show)} in ${loc.region} right now.`,
      summary: `${show.name} · ${_say(slot, "noProviders", { country }, ctx?.locale)}`,
      sources: [_page(show)],
    };
  }
  const offers = _offers(show.providers);
  return {
    text: [`Where to watch ${_named(show)} in ${loc.region} (TMDB, data from JustWatch):`, ...offers, `Watch page: ${show.providers.href}`].join("\n"),
    summary: _say(slot, "ai.watch", { title: show.name, country, list: _offerList(slot, show.providers.items, ctx?.locale) }, ctx?.locale),
    sources: [{ title: `${_named(show)} - where to watch in ${loc.region}`, url: show.providers.href, snippet: offers.join(". "), name: "JustWatch" }],
  };
};

export const toolsFor = (slot) => [
  {
    name: "series_info",
    group: "tmdb",
    use: "look up a TV series: seasons, episodes, status, network, next episode, creators, cast",
    description:
      "Details of one TV series from TMDB: status (returning, ended, canceled), network, creators, genres, the number of seasons and episodes with each season's episode count, episode length, the next and latest episodes with their air dates, main cast and overview. For series only: films have their own tool.",
    parameters: { type: "object", properties: SERIES_PARAMS, required: ["title"] },
    call: (args) => _call("tmdb.tv", args),
    available: () => Boolean(config().apiKey),
    run: async (args, ctx) => {
      const { title, show } = await _series(args, ctx, config().region, "cast");
      if (!show) return _notFound(slot, title, args, ctx);
      return { text: _infoText(show), summary: _infoSummary(slot, show, ctx?.locale), sources: [_page(show)] };
    },
  },
  {
    name: "series_watch",
    group: "watch",
    use: "find where a TV series streams, or can be bought, in the user's country",
    description:
      "Where one TV series can be watched right now in a country, from TMDB's JustWatch data: streaming subscriptions, free and ad-supported services, rental and purchase. Uses the user's country unless another is given.",
    parameters: {
      type: "object",
      properties: {
        ...SERIES_PARAMS,
        country: { type: "string", description: "Two-letter country code (FR, US, GB...), only when the user asks about another country than theirs." },
      },
      required: ["title"],
    },
    call: (args) => _call("tmdb.tv_watch_providers", args, _country(args?.country) ? `, ${_country(args.country)}` : ""),
    available: () => Boolean(config().apiKey),
    run: (args, ctx) => _watch(slot, args, ctx),
  },
];
