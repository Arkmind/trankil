import { safeUrl } from "../_kit/kit.js";
import { config } from "./config.js";
import { norm, titleMatches } from "./match.js";
import { exactTitle } from "./query.js";
import { cached, tmdb, tmdbImage, yearOf } from "./tmdb.js";

const POSTER_SIZE = "w185";
const PROFILE_SIZE = "w185";
const MAX_CAST = 8;
const ONGOING = new Set(["Returning Series", "In Production", "Planned", "Pilot"]);
const PROVIDER_MODES = [["flatrate", "stream"], ["free", "free"], ["ads", "ads"], ["rent", "rent"], ["buy", "buy"]];
const EXTRAS = { cast: "credits", watch: "watch/providers" };

export const today = () => new Date().toISOString().slice(0, 10);

export const findSeries = async (context, parsed, loc, minVotes) => {
  const data = await tmdb(context, config().apiKey, "search/tv", {
    query: parsed.term,
    language: loc.language,
    include_adult: "false",
    first_air_date_year: parsed.year ?? "",
  });
  const now = today();
  const titles = (r) => [r.name, r.original_name];
  const fits = parsed.generic || parsed.exact || parsed.intent === "count" ? (r) => exactTitle(parsed.term, titles(r)) : (r) => titleMatches(parsed.term, titles(r));
  const exact = (r) => titles(r).some((t) => norm(t) === norm(parsed.term));
  const hits = (data?.results || [])
    .filter((r) => r?.id && fits(r))
    .filter((r) => (r.vote_count || 0) >= minVotes || (r.first_air_date || "") > now)
    .sort((a, b) => exact(b) - exact(a) || (b.popularity || 0) - (a.popularity || 0));
  return hits[0] ?? null;
};

const _episodeRef = (ep) =>
  ep?.season_number > 0 && ep?.episode_number > 0
    ? { s: ep.season_number, e: ep.episode_number, airDate: ep.air_date || "", name: ep.name || "" }
    : null;

const _providers = (entry) => {
  if (!entry) return null;
  const seen = new Set();
  const take = (list, mode) =>
    (Array.isArray(list) ? list : [])
      .filter((p) => p?.provider_name && !seen.has(p.provider_id) && seen.add(p.provider_id))
      .map((p) => ({ name: String(p.provider_name), mode }));
  const items = PROVIDER_MODES.flatMap(([field, mode]) => take(entry[field], mode));
  const href = safeUrl(entry.link);
  return items.length && href ? { href, items } : null;
};

const _seasons = (raw) =>
  (raw.seasons || [])
    .filter((s) => s?.season_number > 0 && (s.episode_count > 0 || s.air_date))
    .map((s) => ({ n: s.season_number, episodes: Number(s.episode_count) || 0, year: yearOf(s.air_date) }))
    .sort((a, b) => a.n - b.n);

const _showModel = (raw, loc) => {
  const seasons = _seasons(raw);
  return {
    id: raw.id,
    name: raw.name || raw.original_name || "",
    originalName: raw.original_name || "",
    overview: String(raw.overview || "").trim(),
    firstYear: yearOf(raw.first_air_date),
    lastYear: yearOf(raw.last_air_date),
    status: String(raw.status || ""),
    ongoing: ONGOING.has(raw.status),
    canceled: raw.status === "Canceled",
    network: raw.networks?.[0]?.name || "",
    creators: (raw.created_by || []).map((p) => p?.name).filter(Boolean),
    genres: (raw.genres || []).map((g) => g?.name).filter(Boolean),
    runtime: Number(raw.episode_run_time?.[0]) || Number(raw.last_episode_to_air?.runtime) || 0,
    poster: tmdbImage(raw.poster_path, POSTER_SIZE),
    seasons: seasons.map((s) => s.n),
    seasonInfo: seasons,
    seasonCount: Number(raw.number_of_seasons) || 0,
    episodeCount: Number(raw.number_of_episodes) || 0,
    next: _episodeRef(raw.next_episode_to_air),
    last: _episodeRef(raw.last_episode_to_air),
    cast: (raw.credits?.cast || [])
      .filter((c) => c?.name)
      .slice(0, MAX_CAST)
      .map((c) => ({ name: c.name, character: c.character || "", photo: tmdbImage(c.profile_path, PROFILE_SIZE) })),
    providers: raw["watch/providers"] ? _providers(raw["watch/providers"].results?.[loc.region]) : null,
  };
};

export const seriesDetails = (context, id, loc, intent) => {
  const extra = EXTRAS[intent] || "";
  return cached(config().showCache, `show3:${id}:${loc.language}:${extra && loc.region}:${extra}`, async () => {
    const raw = await tmdb(context, config().apiKey, `tv/${id}`, { language: loc.language, append_to_response: extra });
    return raw?.id ? _showModel(raw, loc) : null;
  });
};

export const seasonDetails = (context, id, n, loc) =>
  cached(config().seasonCache, `season2:${id}:${n}:${loc.language}`, async () => {
    const raw = await tmdb(context, config().apiKey, `tv/${id}/season/${n}`, { language: loc.language });
    const episodes = (raw?.episodes || [])
      .filter((ep) => ep?.episode_number > 0)
      .map((ep) => ({ e: ep.episode_number, name: ep.name || "", airDate: ep.air_date || "", overview: String(ep.overview || "").trim() }))
      .sort((a, b) => a.e - b.e);
    return episodes.length
      ? { n, year: yearOf(raw.air_date || episodes[0].airDate), overview: String(raw.overview || "").trim(), episodes }
      : null;
  });

export const pluralLabel = (tr, key, count, locale) =>
  tr(`${key}.${new Intl.PluralRules(locale).select(count) === "one" ? "one" : "other"}`, { count }, locale);

export const episodeCode = (ref) => `S${ref.s} · E${ref.e}`;

export const countryName = (region, locale) => {
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(region) || region;
  } catch {
    return region;
  }
};
