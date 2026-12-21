import { SLOT_POSITIONS, chip, esc, json, link, localize, makeT, proxyImage, queryLocale, safeLocale, safeUrl, tKey, widget } from "./_kit/kit.js";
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

const NS = "trankil-show-slot";
const KIND = "show";
const FOLDER = "trankil-show";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const POSTER_SIZE = "w185";
const PROFILE_SIZE = "w185";
const MAX_GENRES = 2;
const MAX_CAST = 8;
const MAX_PROVIDERS = 4;
const MIN_VOTES_KEYWORD = 20;
const MIN_VOTES_EVIDENCE = 10;
const MIN_VOTES_MOVIE_RIVAL = 5;
const MAX_COLUMNS = 10;
const FIRST_TV_YEAR = 1928;
const ID_PATTERN = /^\d{1,9}$/;
const SEASON_PATTERN = /^\d{1,3}$/;
const LANG_PARAM = /^[a-z]{2}(?:-[A-Z]{2})?$/;
const REGION_SETTING = /^[A-Za-z]{2}$/;
const ONGOING = new Set(["Returning Series", "In Production", "Planned", "Pilot"]);
const LOWERCASE_GENRES = new Set(["en", "fr", "es", "it", "pt"]);

const SERIES = "(?:la\\s+serie\\s+)?";
const OF = "(?:de\\s+la\\s+serie\\s+|des\\s+|du\\s+|de\\s+(?=l')|de\\s+|d')?";
const EP = "(?:episode|ep\\.?|e)";
const SEASON_WORD = "(?:saison|season|staffel|temporada|stagione|s)";
const _num = (value) => Number(value);
const _se = (s, e) => (Number(s) > 0 && Number(e) > 0 ? { season: _num(s), episode: _num(e) } : null);
const _frWord = (m, raw) => /saison|épisode/i.test(raw.slice(-m[0].length - 2)) || /saison/.test(m[0]);
const _year = (m) => {
  const year = Number(m[1]);
  return year >= FIRST_TV_YEAR && year <= new Date().getUTCFullYear() + 5 ? { year } : null;
};

const RULES = [
  { re: new RegExp(`^(?:l')?episode\\s+(\\d{1,3})\\s+(?:de\\s+la\\s+)?saison\\s+(\\d{1,2})\\s+${OF}${SERIES}`), read: (m) => _se(m[2], m[1]), specific: true, lang: true },
  { re: new RegExp(`^(?:la\\s+)?saison\\s+(\\d{1,2})\\s+${OF}${SERIES}`), read: (m) => ({ season: _num(m[1]) }), specific: true, lang: true },
  { re: new RegExp(`^(?:la\\s+)?(\\d{1,2})\\s*(?:e|eme|ieme|er|re)\\s+saison\\s+${OF}${SERIES}`), read: (m) => ({ season: _num(m[1]) }), specific: true, lang: true },
  { re: new RegExp(`^(?:le\\s+)?(?:prochain|dernier|nouvel)\\s+episode\\s+${OF}${SERIES}`), intent: "next", specific: true, lang: true },
  { re: new RegExp(`^(?:la\\s+)?(?:nouvelle|derniere|prochaine)\\s+saison\\s+${OF}${SERIES}`), intent: "next", specific: true, lang: true },
  { re: new RegExp(`^(?:combien|nombre)\\s+(?:de\\s+saisons|d'episodes)\\s+(?:(?:y\\s+a-t-il\\s+dans|a|compte|pour|dans)\\s+)?${OF}${SERIES}`), intent: "count", specific: true, lang: true },
  { re: new RegExp(`^(?:le\\s+|la\\s+|les\\s+)?(?:casting|distribution|acteurs?(?:\\s+et\\s+actrices)?|actrices?|comediens)\\s+(?:principaux\\s+)?${DE}${SERIES}`), intent: "cast", lang: true },
  { re: new RegExp(`^qui\\s+(?:sont\\s+les\\s+acteurs\\s+${DE}|(?:joue(?:nt)?|jouait|jouaient|a\\s+joue|ont\\s+joue)\\s+dans\\s+)${SERIES}`), intent: "cast", lang: true },
  { re: /^(?:the\s+)?cast\s+of\s+(?:the\s+(?:tv\s+)?(?:show|series)\s+)?/, intent: "cast" },
  { re: new RegExp(`^(?:ou|sur\\s+quelle\\s+plateforme)\\s+(?:regarder|voir|streamer|trouver)\\s+${SERIES}`), intent: "watch", lang: true },
  { re: /^regarder\s+(?:la\s+serie\s+)?/, intent: "watch", lang: true },
  { re: /^where\s+(?:to|can\s+i)\s+(?:watch|stream)\s+(?:the\s+(?:tv\s+)?(?:show|series)\s+)?/, intent: "watch" },
  { re: new RegExp(`^(?:la\\s+)?date\\s+de\\s+sortie\\s+${DE}${SERIES}`), intent: "release", lang: true },
  { re: /^quand\s+(?:sort|sortira|sortent|commence|reprend|revient|est\s+sortie?)\s+(?:la\s+serie\s+)?/, intent: "release", lang: true },
  { re: /^release\s+date\s+(?:of\s+|for\s+)?/, intent: "release" },
  { re: new RegExp(`^(?:le\\s+)?resume\\s+(?:de\\s+la\\s+serie\\s+|des\\s+|du\\s+|de\\s+la\\s+|de\\s+(?=l')|de\\s+|d')`), intent: "summary", lang: true },
  { re: new RegExp(`^(?:le\\s+)?synopsis\\s+${DE}`), intent: "summary", lang: (m) => /\s/.test(m[0].trim()) },
  { re: /^(?:la\s+)?s[ée]rie\s+(?:tele(?:visee)?\s+)?/, keyword: true, specific: true, lang: true },
  { re: /^(?:tv\s+show|tv\s+series)\s+/, specific: true },
  { re: new RegExp(`\\s+${SEASON_WORD}\\s*(\\d{1,2})\\s*,?\\s*${EP}\\s*(\\d{1,3})$`), read: (m) => _se(m[1], m[2]), specific: true, suffix: true, lang: _frWord },
  { re: /\s+(\d{1,2})x(\d{1,3})$/, read: (m) => _se(m[1], m[2]), specific: true, suffix: true },
  { re: new RegExp(`\\s+${EP}\\s*(\\d{1,3})\\s+(?:de\\s+la\\s+|of\\s+)?${SEASON_WORD}\\s*(\\d{1,2})$`), read: (m) => _se(m[2], m[1]), specific: true, suffix: true, lang: _frWord },
  { re: /\s+(?:saison|season|staffel|temporada|stagione)\s+(\d{1,2})$/, read: (m) => ({ season: _num(m[1]) }), specific: true, suffix: true, lang: (m) => /saison/.test(m[0]) },
  { re: /\s+(?:episode|ep)\s*(\d{1,3})$/, read: (m) => ({ episode: _num(m[1]) }), specific: true, suffix: true, lang: (m, raw) => /épisode\s*\d+$/i.test(raw) },
  { re: /\s+(?:prochain|dernier|nouvel)\s+episode$/, intent: "next", specific: true, lang: true, suffix: true },
  { re: /\s+(?:nouvelle|derniere|prochaine)\s+saison$/, intent: "next", specific: true, lang: true, suffix: true },
  { re: /\s+next\s+episode$/, intent: "next", specific: true, suffix: true },
  { re: /\s+(?:combien\s+de\s+saisons|nombre\s+de\s+saisons|combien\s+d'episodes|nombre\s+d'episodes)$/, intent: "count", specific: true, lang: true, suffix: true },
  { re: /\s+(?:casting|acteurs|actrices|distribution)$/, intent: "cast", lang: true, suffix: true },
  { re: /\s+cast$/, intent: "cast", suffix: true },
  { re: /\s+(?:(?:la\s+)?date\s+de\s+sortie|sortie)$/, intent: "release", lang: true, suffix: true },
  { re: /\s+release\s+date$/, intent: "release", suffix: true },
  { re: /\s+(?:ou\s+regarder|en\s+streaming|streaming\s+vf|en\s+vf|en\s+vostfr)$/, intent: "watch", lang: true, suffix: true },
  { re: /\s+streaming$/, intent: "watch", suffix: true },
  { re: /\s+synopsis$/, intent: "summary", suffix: true },
  { re: /\s+resume$/, when: (raw) => /résumé$/i.test(raw), intent: "summary", lang: true, suffix: true },
  { re: /\s+(?:s[ée]rie(?:\s+tele(?:visee)?)?|episodes)$/, specific: true, suffix: true, lang: (m, raw) => /s[ée]rie|épisodes/i.test(raw.slice(-m[0].length)) || /serie/.test(m[0]) },
  { re: /\s+(?:tv\s+show|tv\s+series|tv\s+serie|series|episode\s+guide)$/, specific: true, suffix: true },
  { re: /\s+\(?((?:19|20)\d{2})\)?$/, suffix: true, keyword: false, read: _year },
];

let _apiKey = "";
let _region = "";
let _showCache = null;
let _seasonCache = null;
let _routeFetch = null;

export const parseQuery = (query) => {
  const raw = String(query || "").trim().replace(/\s+/g, " ");
  const found = stripWords(raw, RULES);
  const term = found.term;
  if (!term) return null;
  const looksLikeTitle = found.keyword ? isBareTitle(term) || /^\d{1,4}$/.test(term) : isBareTitle(raw);
  if (!looksLikeTitle) return null;
  const { season = null, episode = null, year = null } = found.fields;
  const generic = Boolean(found.intent && GENERIC_INTENTS.has(found.intent) && !found.specific);
  return { term, raw, keyword: found.keyword, season, episode, year, intent: found.intent, generic, lang: found.lang };
};

const _today = () => new Date().toISOString().slice(0, 10);

const _search = async (context, parsed, loc, minVotes) => {
  const data = await tmdb(context, _apiKey, "search/tv", {
    query: parsed.term,
    language: loc.language,
    include_adult: "false",
    first_air_date_year: parsed.year ?? "",
  });
  const today = _today();
  const titles = (r) => [r.name, r.original_name];
  const fits = parsed.generic || parsed.intent === "count" ? (r) => exactTitle(parsed.term, titles(r)) : (r) => titleMatches(parsed.term, titles(r));
  const exact = (r) => titles(r).some((t) => norm(t) === norm(parsed.term));
  const hits = (data?.results || [])
    .filter((r) => r?.id && fits(r))
    .filter((r) => (r.vote_count || 0) >= minVotes || (r.first_air_date || "") > today)
    .sort((a, b) => exact(b) - exact(a) || (b.popularity || 0) - (a.popularity || 0));
  return hits[0] ?? null;
};

const _resolve = async (context, parsed, loc) => {
  const evidence = findEvidence(context?.results, TITLE_EVIDENCE);
  const target = evidence
    ? await cached(_showCache, `find:${evidence.type}:${evidence.id}`, () => resolveTitleEvidence(context, _apiKey, evidence, loc.language))
    : null;
  if (target?.kind === "tv" && target.id) return target.id;
  if (target?.kind === "tv") return (await _search(context, parsed, loc, MIN_VOTES_EVIDENCE))?.id ?? null;
  if (!parsed.keyword || (target?.kind === "movie" && parsed.generic)) return null;
  const hit = await _search(context, parsed, loc, MIN_VOTES_KEYWORD);
  if (!hit || !parsed.generic || target) return hit?.id ?? null;
  const rival = await rivalPopularity(context, _apiKey, _showCache, "movie", parsed.term, loc.language, MIN_VOTES_MOVIE_RIVAL);
  return rival >= (Number(hit.popularity) || 0) ? null : hit.id;
};

const _episodeRef = (ep) =>
  ep?.season_number > 0 && ep?.episode_number > 0
    ? { s: ep.season_number, e: ep.episode_number, airDate: ep.air_date || "" }
    : null;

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

const _showModel = (raw, loc) => ({
  id: raw.id,
  name: raw.name || raw.original_name || "",
  originalName: raw.original_name || "",
  overview: String(raw.overview || "").trim(),
  firstYear: yearOf(raw.first_air_date),
  lastYear: yearOf(raw.last_air_date),
  ongoing: ONGOING.has(raw.status),
  canceled: raw.status === "Canceled",
  network: raw.networks?.[0]?.name || "",
  genres: (raw.genres || []).map((g) => g?.name).filter(Boolean).slice(0, MAX_GENRES),
  poster: tmdbImage(raw.poster_path, POSTER_SIZE),
  seasons: (raw.seasons || [])
    .filter((s) => s?.season_number > 0 && (s.episode_count > 0 || s.air_date))
    .map((s) => s.season_number)
    .sort((a, b) => a - b),
  seasonCount: Number(raw.number_of_seasons) || 0,
  episodeCount: Number(raw.number_of_episodes) || 0,
  next: _episodeRef(raw.next_episode_to_air),
  last: _episodeRef(raw.last_episode_to_air),
  cast: (raw.credits?.cast || [])
    .filter((c) => c?.name)
    .slice(0, MAX_CAST)
    .map((c) => ({ name: c.name, character: c.character || "", photo: tmdbImage(c.profile_path, PROFILE_SIZE) })),
  providers: raw["watch/providers"] ? _providers(raw["watch/providers"].results?.[loc.region]) : null,
});

const EXTRAS = { cast: "credits", watch: "watch/providers" };

const _show = (context, id, loc, intent) => {
  const extra = EXTRAS[intent] || "";
  return cached(_showCache, `show2:${id}:${loc.language}:${extra && loc.region}:${extra}`, async () => {
    const raw = await tmdb(context, _apiKey, `tv/${id}`, { language: loc.language, append_to_response: extra });
    return raw?.id ? _showModel(raw, loc) : null;
  });
};

const _season = (context, id, n, loc) =>
  cached(_seasonCache, `season2:${id}:${n}:${loc.language}`, async () => {
    const raw = await tmdb(context, _apiKey, `tv/${id}/season/${n}`, { language: loc.language });
    const episodes = (raw?.episodes || [])
      .filter((ep) => ep?.episode_number > 0)
      .map((ep) => ({ e: ep.episode_number, name: ep.name || "", airDate: ep.air_date || "", overview: String(ep.overview || "").trim() }))
      .sort((a, b) => a.e - b.e);
    return episodes.length
      ? { n, year: yearOf(raw.air_date || episodes[0].airDate), overview: String(raw.overview || "").trim(), episodes }
      : null;
  });

const _accept = (parsed, show) => {
  const titles = [show.name, show.originalName];
  if (!titleMatches(parsed.term, titles) && !titleMatches(parsed.raw, titles)) return false;
  if (parsed.year === null) return true;
  const from = show.firstYear ?? Infinity;
  const to = show.ongoing ? Infinity : show.lastYear ?? from;
  return parsed.year >= from - 1 && parsed.year <= to + 1;
};

const _defaultSeason = (parsed, show) => {
  if (parsed.season !== null && show.seasons.includes(parsed.season)) return parsed.season;
  if (show.next && show.seasons.includes(show.next.s)) return show.next.s;
  if (show.last && show.seasons.includes(show.last.s)) return show.last.s;
  return show.seasons[show.seasons.length - 1] ?? null;
};

const _plural = (tr, key, count, locale) =>
  tr(`${key}.${new Intl.PluralRules(locale).select(count) === "one" ? "one" : "other"}`, { count }, locale);

const _tba = (locale) => (typeof slot.t === "function" ? slot.t(`${NS}.tba`, {}, locale) : "");

const _code = (ref) => `S${ref.s} · E${ref.e}`;

const _columns = (count) => {
  if (count <= MAX_COLUMNS) return Math.max(count, 1);
  return Math.ceil(count / Math.ceil(count / MAX_COLUMNS));
};

const _seasonBlock = (tr, id, season, locale, pick = null) => {
  const today = _today();
  const aired = season.episodes.filter((ep) => ep.airDate && ep.airDate <= today).length;
  const nextIndex = season.episodes.findIndex((ep) => !(ep.airDate && ep.airDate <= today));
  const total = season.episodes.length;
  const count =
    aired === total
      ? _plural(tr, "allAired", total, locale)
      : aired === 0
        ? _plural(tr, "noneAired", total, locale)
        : tr("airedOf", { aired, total }, locale);
  const cells = season.episodes
    .map((ep, i) => {
      const state = ep.airDate && ep.airDate <= today ? "tk-sh-aired" : i === nextIndex && ep.airDate ? "tk-sh-next" : "tk-sh-later";
      const when = (ep.airDate && formatDay(ep.airDate, locale)) || _tba(locale);
      const label = ep.name
        ? tr("episodeLabel", { e: ep.e, name: ep.name, date: when }, locale)
        : tr("episodeLabelShort", { e: ep.e, date: when }, locale);
      const href = tmdbSite(`tv/${id}/season/${season.n}/episode/${ep.e}`);
      const picked = ep.e === pick;
      return `<a class="tk-sh-ep ${state}${picked ? " tk-sh-pick" : ""}" href="${esc(href)}" target="_blank" rel="noopener noreferrer" title="${label}" aria-label="${label}"${picked ? ' aria-current="true"' : ""}>${esc(ep.e)}</a>`;
    })
    .join("");
  return `<div class="tk-row tk-sh-count"><b>${count}</b>${season.year ? `<span class="tk-m">${esc(season.year)}</span>` : ""}</div>
<div class="tk-sh-grid" style="--tk-sh-cols:${_columns(total)}">${cells}</div>`;
};

const _years = (tr, show, locale) => {
  if (!show.firstYear) return "";
  if (show.ongoing) return tr("since", { year: show.firstYear }, locale);
  if (show.lastYear && show.lastYear !== show.firstYear) return tr("range", { from: show.firstYear, to: show.lastYear }, locale);
  return esc(show.firstYear);
};

const _genres = (genres, loc) =>
  genres.map((g, i) => (i && LOWERCASE_GENRES.has(loc.lang) ? g.toLocaleLowerCase(loc.tag) : g)).join(", ");

const _status = (tr, show, locale) => {
  if (show.next) {
    const date = formatDay(show.next.airDate, locale);
    return { ref: show.next, title: tr("next", { code: _code(show.next) }, locale), sub: date ? tr("airs", { date }, locale) : tr("tba", {}, locale) };
  }
  const totals = [_plural(tr, "seasons", show.seasonCount, locale), _plural(tr, "episodes", show.episodeCount, locale)].join(" · ");
  if (!show.ongoing) return { ref: show.last, title: tr(show.canceled ? "canceled" : "ended", {}, locale), sub: totals };
  if (show.last) {
    const date = formatDay(show.last.airDate, locale);
    return { ref: show.last, title: tr("latest", { code: _code(show.last) }, locale), sub: date ? tr("airedOn", { date }, locale) : totals };
  }
  return null;
};

const ARROW = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>`;

const _panelBox = (tr, { title, sub, href }, locale) => `<div class="tk-row tk-sh-panel">
  <div class="tk-sh-status"><b>${title}</b><span class="tk-m">${sub}</span></div>
  <a class="tk-ib tk-sh-go" href="${esc(href)}" target="_blank" rel="noopener noreferrer" aria-label="${tr("openEpisode", {}, locale)}">${ARROW}</a>
</div>`;

const _panel = (tr, show, locale) => {
  const status = _status(tr, show, locale);
  if (!status) return "";
  const href = status.ref ? tmdbSite(`tv/${show.id}/season/${status.ref.s}/episode/${status.ref.e}`) : tmdbSite(`tv/${show.id}`);
  return _panelBox(tr, { ...status, href }, locale);
};

const _episodePanel = (tr, show, season, ep, locale) => {
  const code = _code({ s: season.n, e: ep.e });
  const date = formatDay(ep.airDate, locale);
  return _panelBox(
    tr,
    {
      title: ep.name ? tr("episodeTitle", { code, name: ep.name }, locale) : esc(code),
      sub: date ? tr(ep.airDate <= _today() ? "airedOn" : "airs", { date }, locale) : tr("tba", {}, locale),
      href: tmdbSite(`tv/${show.id}/season/${season.n}/episode/${ep.e}`),
    },
    locale,
  );
};

const _person = (context, person) => {
  const photo = proxyImage(context, person.photo);
  const img = photo ? `<img src="${esc(photo)}" alt="" loading="lazy">` : "";
  const role = person.character ? `<span>${esc(person.character)}</span>` : "";
  return `<a class="tk-row tk-sh-person" href="?q=${encodeURIComponent(person.name)}"><span class="tk-av" aria-hidden="true">${esc(initials(person.name))}${img}</span><span class="tk-sh-who"><b>${esc(person.name)}</b>${role}</span></a>`;
};

const _country = (region, locale) => {
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(region) || region;
  } catch {
    return region;
  }
};

const _providerLabel = (tr, item, locale) =>
  item.mode === "stream" ? esc(item.name) : tr(`providers.${item.mode}`, { name: item.name }, locale);

const _extras = (tr, context, show, loc, intent) => {
  const locale = loc.tag;
  if (intent === "cast" && show.cast.length) {
    return `<p class="tk-lab">${tKey(NS, "cast")}</p>
<div class="tk-sh-cast">${show.cast.map((p) => _person(context, p)).join("")}</div>`;
  }
  if (intent !== "watch") return "";
  const list = show.providers
    ? `<div class="tk-wrap">${show.providers.items.map((item) => chip(_providerLabel(tr, item, locale), { href: show.providers.href })).join("")}</div>`
    : `<p class="tk-m">${tr("noProviders", { country: _country(loc.region, locale) }, locale)}</p>`;
  return `<p class="tk-lab">${tKey(NS, "whereToWatch")}</p>
${list}`;
};

const _summary = (show, season, ep, parsed) => {
  if (ep?.overview) return ep.overview;
  if (parsed.intent !== "summary" || ep) return "";
  return (parsed.season !== null && season?.n === parsed.season && season.overview) || show.overview;
};

const _render = (tr, context, show, season, loc, parsed) => {
  const locale = loc.tag;
  const totals = parsed.intent === "count" ? [_plural(tr, "seasons", show.seasonCount, locale), _plural(tr, "episodes", show.episodeCount, locale)] : [];
  const meta = [tr("kind", {}, locale), _years(tr, show, locale), esc(show.network), esc(_genres(show.genres, loc)), ...totals].filter(Boolean);
  const poster = proxyImage(context, show.poster);
  const posterImg = poster ? `<img src="${esc(poster)}" alt="" loading="lazy">` : "";
  const chips =
    show.seasons.length > 1
      ? `<div class="tk-wrap" role="group" aria-label="${tr("seasonsLabel", {}, locale)}">${show.seasons
          .map((n) => chip(tr("season", { n }, locale), { on: n === season?.n, data: { season: n } }))
          .join("")}</div>`
      : "";
  const ep = parsed.episode !== null ? season?.episodes.find((x) => x.e === parsed.episode) ?? null : null;
  const text = _summary(show, season, ep, parsed);
  const body = `<div class="tk-row tk-sh-head">
  <div class="tk-tile tk-sh-poster" style="${posterStyle(show.name)}" aria-hidden="true">${esc(show.name)}${posterImg}</div>
  <div class="tk-sh-info">
    <h2 class="tk-h">${esc(show.name)}</h2>
    <p class="tk-m">${meta.join(" · ")}</p>
  </div>
</div>
${chips}
${season ? `<div class="tk-sh-season" aria-live="polite">${_seasonBlock(tr, show.id, season, locale, ep?.e ?? null)}</div>` : ""}
${ep ? _episodePanel(tr, show, season, ep, locale) : _panel(tr, show, locale)}
${text ? `<p class="tk-p">${esc(text)}</p>` : ""}
${_extras(tr, context, show, loc, parsed.intent)}`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: { id: show.id, lang: locale },
    body,
    src: `<div class="tk-src"><span>${link(tmdbSite(`tv/${show.id}`), "TMDB")}</span>${link(tmdbSite(`tv/${show.id}/seasons`), tKey(NS, "guide"))}</div>`,
  });
};

export const slot = {
  name: "Trankil · TV show",
  description: "A series card for \"daredevil born again\" or \"severance season 2\": seasons, episodes aired and the next air date.",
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
      label: "Region",
      type: "text",
      placeholder: "FR",
      description: "Two-letter country code used for titles and dates. Empty: taken from the visitor's browser language.",
    },
  ],

  configure(settings) {
    _apiKey = String(settings?.apiKey ?? "").trim();
    const region = String(settings?.region ?? "").trim();
    _region = REGION_SETTING.test(region) ? region.toUpperCase() : "";
  },

  init(ctx) {
    _routeFetch = ctx?.fetch ?? null;
    _showCache = ctx?.useCache?.(`ext:${ctx.pluginId || FOLDER}:shows`, CACHE_TTL_MS) ?? null;
    _seasonCache = ctx?.useCache?.(`ext:${ctx.pluginId || FOLDER}:seasons`, CACHE_TTL_MS) ?? null;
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
      const show = await _show(context, id, loc, parsed.intent);
      if (!show || !_accept(parsed, show)) return { html: "" };
      const n = _defaultSeason(parsed, show);
      const season = n === null ? null : await _season(context, id, n, loc).catch(() => null);
      return { html: localize(this, _render(makeT(this, NS), context, show, season, loc, parsed), loc.tag) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

const _requestLocale = (req) => safeLocale(String(req.headers.get("accept-language") || "").split(",")[0].split(";")[0].trim());

export const routes = [
  {
    method: "get",
    path: "/season",
    handler: async (req) => {
      const params = new URL(req.url).searchParams;
      const id = String(params.get("id") || "");
      const n = String(params.get("n") || "");
      const lang = String(params.get("lang") || "");
      if (!ID_PATTERN.test(id) || !SEASON_PATTERN.test(n) || Number(n) < 1) return json({ ok: false, error: "bad-request" }, 400);
      if (!_apiKey || !_routeFetch) return json({ ok: false, error: "not-configured" }, 503);
      const loc = tmdbLocale(LANG_PARAM.test(lang) ? safeLocale(lang) : _requestLocale(req), _region);
      try {
        const season = await _season({ fetch: _routeFetch }, Number(id), Number(n), loc);
        if (!season) return json({ ok: false, error: "not-found" }, 404);
        return json({ ok: true, html: _seasonBlock(makeT(slot, NS), Number(id), season, loc.tag) });
      } catch (err) {
        console.debug(`[${NS}] ${err?.message || err}`);
        return json({ ok: false, error: "upstream" }, 502);
      }
    },
  },
];

export default { slot, routes };
