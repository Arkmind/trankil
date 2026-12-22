import { fold, safeUrl } from "../_kit/kit.js";
import { config } from "./config.js";
import { norm, titleMatches } from "./match.js";
import { exactTitle } from "./query.js";
import { cached, tmdb, tmdbImage, yearOf } from "./tmdb.js";

const POSTER_SIZE = "w342";
const PROFILE_SIZE = "w185";
const MAX_CAST = 8;
const MAX_DIRECTORS = 2;
const MIN_SCORE_VOTES = 10;
const YOUTUBE_KEY = /^[\w-]{6,20}$/;
const THEATRICAL = new Set([2, 3]);
const RETRY_TERM = /(?:^|\s)(?:partie|part|chapitre|chapter|vol|volume|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|two|three|four|five|ii|iii|iv|vi|vii|viii)(?:\s|$)/;
const PROVIDER_MODES = [["flatrate", "stream"], ["free", "free"], ["ads", "ads"], ["rent", "rent"], ["buy", "buy"]];

export const today = () => new Date().toISOString().slice(0, 10);

const _search = async (context, parsed, loc, minVotes, term = parsed.term) => {
  const data = await tmdb(context, config().apiKey, "search/movie", {
    query: term,
    language: loc.language,
    include_adult: "false",
    primary_release_year: parsed.year ?? "",
  });
  const now = today();
  const titles = (r) => [r.title, r.original_title];
  const fits = parsed.generic || parsed.exact ? (r) => exactTitle(parsed.term, titles(r)) : (r) => titleMatches(parsed.term, titles(r));
  const exact = (r) => titles(r).some((t) => norm(t) === norm(parsed.term));
  const hits = (data?.results || [])
    .filter((r) => r?.id && fits(r))
    .filter((r) => (r.vote_count || 0) >= minVotes || (r.release_date || "") > now)
    .sort((a, b) => exact(b) - exact(a) || (b.popularity || 0) - (a.popularity || 0));
  return hits[0] ?? null;
};

export const findFilm = async (context, parsed, loc, minVotes) => {
  const hit = await _search(context, parsed, loc, minVotes);
  if (hit || !RETRY_TERM.test(fold(parsed.term))) return hit;
  return _search(context, parsed, loc, minVotes, norm(parsed.term));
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
  const items = PROVIDER_MODES.flatMap(([field, mode]) => take(entry[field], mode));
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
  genres: (raw.genres || []).map((g) => g?.name).filter(Boolean),
  runtime: Number(raw.runtime) || 0,
  certification: _certification(raw.release_dates?.results, loc.region),
  score: (raw.vote_count || 0) >= MIN_SCORE_VOTES ? Math.round((Number(raw.vote_average) || 0) * 10) : null,
  votes: Number(raw.vote_count) || 0,
  directors: [...new Set((raw.credits?.crew || []).filter((c) => c?.job === "Director").map((c) => c.name))].slice(0, MAX_DIRECTORS),
  overview: String(overview.text || "").trim(),
  overviewLang: overview.lang,
  poster: tmdbImage(raw.poster_path, POSTER_SIZE),
  cast: (raw.credits?.cast || [])
    .filter((c) => c?.name)
    .slice(0, MAX_CAST)
    .map((c) => ({ name: c.name, character: c.character || "", photo: tmdbImage(c.profile_path, PROFILE_SIZE) })),
  providers: _providers(raw["watch/providers"]?.results?.[loc.region]),
  trailer: _trailer(raw.videos?.results, loc.lang),
});

const _englishOverview = async (context, id) =>
  (await tmdb(context, config().apiKey, `movie/${id}`, { language: "en-US" }).catch(() => null))?.overview || "";

export const filmDetails = (context, id, loc) =>
  cached(config().cache, `movie3:${id}:${loc.language}:${loc.region}`, async () => {
    const raw = await tmdb(context, config().apiKey, `movie/${id}`, {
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

export const runtimeLabel = (tr, minutes, locale) => {
  if (!minutes) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return tr("runtime.m", { m }, locale);
  return m ? tr("runtime.hm", { h, m }, locale) : tr("runtime.h", { h }, locale);
};

export const countryName = (region, locale) => {
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(region) || region;
  } catch {
    return region;
  }
};
