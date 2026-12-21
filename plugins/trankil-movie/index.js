import { SLOT_POSITIONS, chip, esc, fold, link, localize, makeT, proxyImage, queryLocale, safeUrl, tKey, widget } from "./_kit/kit.js";
import { findEvidence, isBareTitle, norm, titleMatches } from "./lib/match.js";
import { DE, GENERIC_INTENTS, exactTitle, rivalPopularity, stripWords } from "./lib/query.js";
import {
  TITLE_EVIDENCE,
  cached,
  formatDay,
  initials,
  posterStyle,
  resolveTitleEvidence,
  tmdb,
  tmdbImage,
  tmdbLocale,
  tmdbSite,
  yearOf,
} from "./lib/tmdb.js";

const NS = "trankil-movie-slot";
const KIND = "movie";
const FOLDER = "trankil-movie";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const POSTER_SIZE = "w342";
const PROFILE_SIZE = "w185";
const MAX_CAST = 4;
const MAX_CAST_ASKED = 8;
const MAX_PROVIDERS = 4;
const MAX_GENRES = 2;
const MAX_DIRECTORS = 2;
const MIN_VOTES_KEYWORD = 5;
const MIN_VOTES_EVIDENCE = 10;
const MIN_VOTES_TV_RIVAL = 20;
const MIN_SCORE_VOTES = 10;
const RING_LENGTH = 2 * Math.PI * 19;
const FIRST_FILM_YEAR = 1888;
const YOUTUBE_KEY = /^[\w-]{6,20}$/;
const REGION_SETTING = /^[A-Za-z]{2}$/;
const LOWERCASE_GENRES = new Set(["en", "fr", "es", "it", "pt"]);
const THEATRICAL = new Set([2, 3]);
const FRENCH_TERM = /(?:^|\s)(?:partie|chapitre|volet)(?:\s|$)/;
const RETRY_TERM = /(?:^|\s)(?:partie|part|chapitre|chapter|vol|volume|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|two|three|four|five|ii|iii|iv|vi|vii|viii)(?:\s|$)/;

const FILM = "(?:le\\s+film\\s+)?";
const _year = (m) => {
  const year = Number(m[2]);
  return year >= FIRST_FILM_YEAR && year <= new Date().getUTCFullYear() + 5 ? { year } : null;
};

const RULES = [
  { re: new RegExp(`^(?:la\\s+|les\\s+)?bandes?[\\s-]annonces?\\s+(?:officielles?\\s+|vf\\s+|vostfr\\s+)?${DE}`), intent: "trailer", specific: true, lang: true },
  { re: new RegExp(`^(?:le\\s+|la\\s+|les\\s+)?(?:casting|distribution|acteurs?(?:\\s+et\\s+actrices)?|actrices?|comediens)\\s+(?:principaux\\s+|complet\\s+)?${DE}${FILM}`), intent: "cast", lang: true },
  { re: new RegExp(`^qui\\s+(?:sont\\s+les\\s+acteurs\\s+${DE}|(?:joue(?:nt)?|jouait|jouaient|a\\s+joue|ont\\s+joue)\\s+dans\\s+)${FILM}`), intent: "cast", lang: true },
  { re: /^(?:the\s+)?cast\s+of\s+(?:the\s+movie\s+)?/, intent: "cast" },
  { re: new RegExp(`^(?:ou|sur\\s+quelle\\s+plateforme)\\s+(?:regarder|voir|streamer|trouver)\\s+${FILM}`), intent: "watch", lang: true },
  { re: /^regarder\s+(?:le\s+film\s+)?/, intent: "watch", lang: true },
  { re: /^where\s+(?:to|can\s+i)\s+(?:watch|stream)\s+(?:the\s+movie\s+)?/, intent: "watch" },
  { re: new RegExp(`^(?:la\\s+)?date\\s+de\\s+sortie\\s+(?:au\\s+cinema\\s+|en\\s+salles?\\s+)?${DE}${FILM}`), intent: "release", lang: true },
  { re: /^(?:la\s+)?sortie\s+(?:au\s+cinema\s+|en\s+salles?\s+)?du\s+film\s+/, intent: "release", specific: true, lang: true },
  { re: /^quand\s+(?:sort|sortira|sortent|est\s+sorti|est\s+sortie)\s+(?:le\s+film\s+)?/, intent: "release", lang: true },
  { re: /^release\s+date\s+(?:of\s+|for\s+)?(?:the\s+movie\s+)?/, intent: "release" },
  { re: /^(?:le\s+)?resume\s+(?:du\s+film\s+|des\s+|du\s+|de\s+la\s+|de\s+(?=l')|de\s+|d')/, intent: "summary", lang: true },
  { re: new RegExp(`^(?:le\\s+)?synopsis\\s+${DE}`), intent: "summary", lang: (m) => /\s/.test(m[0].trim()) },
  { re: /\s+bandes?[\s-]annonces?(?:\s+(?:vf|vostfr|officielle))?$/, intent: "trailer", specific: true, lang: true, suffix: true },
  { re: /\s+(?:official\s+)?(?:trailers?|teaser)$/, intent: "trailer", specific: true, suffix: true },
  { re: /\s+(?:casting|acteurs|actrices|distribution)$/, intent: "cast", lang: true, suffix: true },
  { re: /\s+cast$/, intent: "cast", suffix: true },
  { re: /\s+(?:au\s+cinema|en\s+salles?)$/, intent: "release", specific: true, lang: true, suffix: true },
  { re: /\s+(?:(?:la\s+)?date\s+de\s+sortie|sortie)(?:\s+(?:en\s+france|france|vod|dvd))?$/, intent: "release", lang: true, suffix: true },
  { re: /\s+release\s+date$/, intent: "release", suffix: true },
  { re: /\s+(?:ou\s+regarder|en\s+streaming|streaming\s+vf|en\s+vf|en\s+vostfr)$/, intent: "watch", lang: true, suffix: true },
  { re: /\s+streaming$/, intent: "watch", suffix: true },
  { re: /\s+synopsis$/, intent: "summary", suffix: true },
  { re: /\s+resume$/, when: (raw) => /résumé$/i.test(raw), intent: "summary", lang: true, suffix: true },
  { re: /\s+le\s+film$/, specific: true, lang: true, suffix: true },
  { re: /\s+(?:\(?(?:the\s+)?movie\)?|\(?film\)?)$/, specific: true, suffix: true },
  { re: /^(?:le\s+)?film\s+/, specific: true, lang: true },
  { re: /^(?:the\s+)?movie\s+/, specific: true },
  { re: /\s+\(?(?:(de|en|sorti\s+en)\s+)?((?:18|19|20)\d{2})\)?$/, suffix: true, keyword: false, read: _year, lang: (m) => Boolean(m[1]) },
];

let _apiKey = "";
let _region = "";
let _cache = null;

export const parseQuery = (query) => {
  const raw = String(query || "").trim().replace(/\s+/g, " ");
  const found = stripWords(raw, RULES);
  const term = found.term;
  if (!term) return null;
  const looksLikeTitle = found.keyword ? isBareTitle(term) || /^\d{1,4}$/.test(term) : isBareTitle(raw);
  if (!looksLikeTitle) return null;
  const lang = found.lang || (FRENCH_TERM.test(fold(term)) ? "fr" : null);
  const generic = Boolean(found.intent && GENERIC_INTENTS.has(found.intent) && !found.specific);
  return { term, keyword: found.keyword, year: found.fields.year ?? null, intent: found.intent, generic, lang };
};

const _today = () => new Date().toISOString().slice(0, 10);

const _search = async (context, parsed, loc, minVotes, term = parsed.term) => {
  const data = await tmdb(context, _apiKey, "search/movie", {
    query: term,
    language: loc.language,
    include_adult: "false",
    primary_release_year: parsed.year ?? "",
  });
  const today = _today();
  const titles = (r) => [r.title, r.original_title];
  const fits = parsed.generic ? (r) => exactTitle(parsed.term, titles(r)) : (r) => titleMatches(parsed.term, titles(r));
  const exact = (r) => titles(r).some((t) => norm(t) === norm(parsed.term));
  const hits = (data?.results || [])
    .filter((r) => r?.id && fits(r))
    .filter((r) => (r.vote_count || 0) >= minVotes || (r.release_date || "") > today)
    .sort((a, b) => exact(b) - exact(a) || (b.popularity || 0) - (a.popularity || 0));
  return hits[0] ?? null;
};

const _find = async (context, parsed, loc, minVotes) => {
  const hit = await _search(context, parsed, loc, minVotes);
  if (hit || !RETRY_TERM.test(fold(parsed.term))) return hit;
  return _search(context, parsed, loc, minVotes, norm(parsed.term));
};

const _resolve = async (context, parsed, loc) => {
  const evidence = findEvidence(context?.results, TITLE_EVIDENCE);
  const target = evidence
    ? await cached(_cache, `find:${evidence.type}:${evidence.id}`, () => resolveTitleEvidence(context, _apiKey, evidence, loc.language))
    : null;
  if (target?.kind === "movie" && target.id) return target.id;
  if (target?.kind === "movie") return (await _find(context, parsed, loc, MIN_VOTES_EVIDENCE))?.id ?? null;
  if (!parsed.keyword || (target?.kind === "tv" && parsed.generic)) return null;
  const hit = await _find(context, parsed, loc, MIN_VOTES_KEYWORD);
  if (!hit || !parsed.generic || target) return hit?.id ?? null;
  const rival = await rivalPopularity(context, _apiKey, _cache, "tv", parsed.term, loc.language, MIN_VOTES_TV_RIVAL);
  return rival > (Number(hit.popularity) || 0) ? null : hit.id;
};

const _release = (raw, region) => {
  const dates = (raw.release_dates?.results || [])
    .find((r) => r.iso_3166_1 === region)
    ?.release_dates?.filter((d) => THEATRICAL.has(Number(d.type)) && /^\d{4}-\d{2}-\d{2}/.test(String(d.release_date || "")))
    .map((d) => String(d.release_date).slice(0, 10))
    .sort();
  return dates?.[0] || String(raw.release_date || "").slice(0, 10);
};

const _certification = (results, region) => {
  const of = (country) =>
    (results || [])
      .find((r) => r.iso_3166_1 === country)
      ?.release_dates?.map((d) => String(d.certification || "").trim())
      .find(Boolean) || "";
  return of(region) || of("US");
};

const _providers = (entry) => {
  if (!entry) return null;
  const seen = new Set();
  const take = (list, mode) =>
    (Array.isArray(list) ? list : [])
      .filter((p) => p?.provider_name && !seen.has(p.provider_id) && seen.add(p.provider_id))
      .map((p) => ({ name: String(p.provider_name), mode }));
  const items = [
    ...take(entry.flatrate, "stream"),
    ...take(entry.free, "free"),
    ...take(entry.ads, "ads"),
    ...take(entry.rent, "rent"),
    ...take(entry.buy, "buy"),
  ].slice(0, MAX_PROVIDERS);
  const href = safeUrl(entry.link);
  return items.length && href ? { href, items } : null;
};

const _trailer = (videos, lang) => {
  const youtube = (Array.isArray(videos) ? videos : []).filter((v) => v?.site === "YouTube" && YOUTUBE_KEY.test(v.key || ""));
  const rank = (v) => (v.type === "Trailer" ? 4 : v.type === "Teaser" ? 1 : -10) + (v.iso_639_1 === lang ? 2 : 0) + (v.official ? 1 : 0);
  const best = youtube.filter((v) => rank(v) > 0).sort((a, b) => rank(b) - rank(a))[0];
  return best ? `https://www.youtube.com/watch?v=${best.key}` : "";
};

const _model = (raw, overview, loc) => ({
  id: raw.id,
  release: _release(raw, loc.region),
  title: raw.title || raw.original_title || "",
  originalTitle: raw.original_title || "",
  year: yearOf(raw.release_date),
  genres: (raw.genres || []).map((g) => g?.name).filter(Boolean).slice(0, MAX_GENRES),
  runtime: Number(raw.runtime) || 0,
  certification: _certification(raw.release_dates?.results, loc.region),
  score: (raw.vote_count || 0) >= MIN_SCORE_VOTES ? Math.round((Number(raw.vote_average) || 0) * 10) : null,
  directors: [...new Set((raw.credits?.crew || []).filter((c) => c?.job === "Director").map((c) => c.name))].slice(0, MAX_DIRECTORS),
  overview: String(overview.text || "").trim(),
  overviewLang: overview.lang,
  poster: tmdbImage(raw.poster_path, POSTER_SIZE),
  cast: (raw.credits?.cast || [])
    .filter((c) => c?.name)
    .slice(0, MAX_CAST_ASKED)
    .map((c) => ({ name: c.name, character: c.character || "", photo: tmdbImage(c.profile_path, PROFILE_SIZE) })),
  providers: _providers(raw["watch/providers"]?.results?.[loc.region]),
  trailer: _trailer(raw.videos?.results, loc.lang),
});

const _englishOverview = async (context, id) =>
  (await tmdb(context, _apiKey, `movie/${id}`, { language: "en-US" }).catch(() => null))?.overview || "";

const _movie = (context, id, loc) =>
  cached(_cache, `movie2:${id}:${loc.language}:${loc.region}`, async () => {
    const raw = await tmdb(context, _apiKey, `movie/${id}`, {
      language: loc.language,
      append_to_response: "credits,release_dates,videos,watch/providers",
      include_video_language: `${[...new Set([loc.lang, "en"])].join(",")},null`,
    });
    if (!raw?.id) return null;
    const overview = (raw.overview || loc.lang === "en")
      ? { text: raw.overview, lang: loc.lang }
      : { text: await _englishOverview(context, id), lang: "en" };
    return _model(raw, overview, loc);
  });

const _accept = (parsed, movie) =>
  titleMatches(parsed.term, [movie.title, movie.originalTitle]) &&
  (parsed.year === null || (movie.year !== null && Math.abs(movie.year - parsed.year) <= 1));

const _genres = (genres, loc) =>
  genres.map((g, i) => (i && LOWERCASE_GENRES.has(loc.lang) ? g.toLocaleLowerCase(loc.tag) : g)).join(", ");

const _runtime = (tr, minutes, locale) => {
  if (!minutes) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return tr("runtime.m", { m }, locale);
  return m ? tr("runtime.hm", { h, m }, locale) : tr("runtime.h", { h }, locale);
};

const _ring = (tr, score, locale) => {
  const arc = ((Math.min(Math.max(score, 0), 100) / 100) * RING_LENGTH).toFixed(1);
  return `<div class="tk-row tk-mv-score">
      <svg class="tk-mv-ring" width="46" height="46" viewBox="0 0 46 46" role="img" aria-label="${tr("scoreAria", { score }, locale)}"><circle class="tk-mv-track" cx="23" cy="23" r="19"/><circle class="tk-mv-arc" cx="23" cy="23" r="19" transform="rotate(-90 23 23)" stroke-dasharray="${arc} 120"/><text x="23" y="28" text-anchor="middle">${esc(score)}</text></svg>
      <span class="tk-m">${tKey(NS, "score")}</span>
    </div>`;
};

const _person = (context, person) => {
  const photo = proxyImage(context, person.photo);
  const img = photo ? `<img src="${esc(photo)}" alt="" loading="lazy">` : "";
  const role = person.character ? `<span>${esc(person.character)}</span>` : "";
  return `<a class="tk-row tk-mv-person" href="?q=${encodeURIComponent(person.name)}"><span class="tk-av" aria-hidden="true">${esc(initials(person.name))}${img}</span><span class="tk-mv-who"><b>${esc(person.name)}</b>${role}</span></a>`;
};

const _providerLabel = (tr, item, locale) =>
  item.mode === "stream" ? esc(item.name) : tr(`providers.${item.mode}`, { name: item.name }, locale);

const _country = (region, locale) => {
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(region) || region;
  } catch {
    return region;
  }
};

const _releaseLine = (tr, movie, parsed, locale) => {
  const upcoming = movie.release > _today();
  const date = formatDay(movie.release, locale);
  if (!date || !(upcoming || parsed.intent === "release")) return "";
  return `<p class="tk-m tk-mv-release">${tr(upcoming ? "release.future" : "release.past", { date }, locale)}</p>`;
};

const _render = (tr, context, movie, loc, parsed) => {
  const locale = loc.tag;
  const meta = [
    movie.year ? esc(movie.year) : "",
    esc(_genres(movie.genres, loc)),
    _runtime(tr, movie.runtime, locale),
    esc(movie.certification),
  ].filter(Boolean);
  const poster = proxyImage(context, movie.poster);
  const posterImg = poster ? `<img src="${esc(poster)}" alt="" loading="lazy">` : "";
  const directors = movie.directors.length
    ? `<p class="tk-m">${tr("directedBy", { names: movie.directors.join(", ") }, locale)}</p>`
    : "";
  const people = movie.cast.slice(0, parsed.intent === "cast" ? MAX_CAST_ASKED : MAX_CAST);
  const cast = people.length ? `<div class="tk-mv-cast">${people.map((p) => _person(context, p)).join("")}</div>` : "";
  const providers = movie.providers
    ? `<p class="tk-lab">${tKey(NS, "whereToWatch")}</p>
<div class="tk-wrap">${movie.providers.items.map((item) => chip(_providerLabel(tr, item, locale), { href: movie.providers.href })).join("")}</div>`
    : parsed.intent === "watch"
      ? `<p class="tk-lab">${tKey(NS, "whereToWatch")}</p>
<p class="tk-m">${tr("noProviders", { country: _country(loc.region, locale) }, locale)}</p>`
      : "";
  const overviewLang = movie.overviewLang && movie.overviewLang !== loc.lang ? ` lang="${esc(movie.overviewLang)}"` : "";
  const tmdbHref = tmdbSite(`movie/${movie.id}`);
  const sources = [link(tmdbHref, "TMDB"), movie.providers ? link(movie.providers.href, `JustWatch ${esc(loc.region)}`) : ""]
    .filter(Boolean)
    .join(" · ");
  const action = movie.trailer ? link(movie.trailer, tKey(NS, "trailer")) : link(tmdbHref, tKey(NS, "more"));
  const body = `<div class="tk-row tk-mv-head">
  <div class="tk-tile tk-mv-poster" style="${posterStyle(movie.title)}" aria-hidden="true">${esc(movie.title)}${posterImg}</div>
  <div class="tk-mv-info">
    <h2 class="tk-h">${esc(movie.title)}</h2>
    ${meta.length ? `<p class="tk-m">${meta.join(" · ")}</p>` : ""}
    ${movie.score !== null ? _ring(tr, movie.score, locale) : ""}
    ${directors}
    ${_releaseLine(tr, movie, parsed, locale)}
  </div>
</div>
${movie.overview ? `<p class="tk-p"${overviewLang}>${esc(movie.overview)}</p>` : ""}
${cast}
${providers}`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: { id: movie.id },
    body,
    src: `<div class="tk-src"><span>${sources}</span>${action}</div>`,
  });
};

export const slot = {
  name: "Trankil · Movie",
  description: "A movie card for \"stardust 2007\" or \"dune movie\": poster, TMDB score, cast and where to watch.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,
  waitForResults: true,

  settingsSchema: [
    {
      key: "apiKey",
      label: "TMDB API key",
      type: "password",
      secret: true,
      required: true,
      placeholder: "API key (v3) or read access token (v4)",
      description: "Free at https://www.themoviedb.org/settings/api. The card stays hidden until a key is set.",
    },
    {
      key: "region",
      label: "Watch region",
      type: "text",
      placeholder: "FR",
      description: "Two-letter country code for age ratings and where to watch. Empty: taken from the visitor's browser language.",
    },
  ],

  configure(settings) {
    _apiKey = String(settings?.apiKey ?? "").trim();
    const region = String(settings?.region ?? "").trim();
    _region = REGION_SETTING.test(region) ? region.toUpperCase() : "";
  },

  init(ctx) {
    _cache = ctx?.useCache?.(`ext:${ctx.pluginId || FOLDER}:details`, CACHE_TTL_MS) ?? null;
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed || !_apiKey) return { html: "" };
    try {
      const loc = tmdbLocale(queryLocale(parsed.lang, context?.locale), _region);
      const id = await _resolve(context, parsed, loc);
      if (!id) return { html: "" };
      const movie = await _movie(context, id, loc);
      if (!movie || !_accept(parsed, movie)) return { html: "" };
      return { html: localize(this, _render(makeT(this, NS), context, movie, loc, parsed), loc.tag) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
