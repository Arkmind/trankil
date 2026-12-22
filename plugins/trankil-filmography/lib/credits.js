import { config } from "./config.js";
import { norm } from "./match.js";
import { cached, tmdb, tmdbImage, yearOf } from "./tmdb.js";

const POSTER_SIZE = "w342";
const MAX_PER_KIND = 40;
const MIN_VOTES = 5;
const MIN_SURNAME_POPULARITY = 1;
const SURNAME_LEAD = 2;
const SELF_GENRES = new Set([10763, 10764, 10767]);
const SELF_ROLE = /^(?:self|himself|herself|themselves|themself|narrator \(voice\)|lui-même|elle-même|host|presenter)\b/i;

const _surname = (people, wanted) => {
  if (wanted.includes(" ")) return null;
  const [best, next] = people.filter((p) => norm(p.name).split(" ").at(-1) === wanted);
  const pop = (p) => Number(p?.popularity) || 0;
  return best && pop(best) >= MIN_SURNAME_POPULARITY && pop(best) >= SURNAME_LEAD * pop(next) ? best : null;
};

export const findPerson = async (context, parsed, loc) => {
  const data = await tmdb(context, config().apiKey, "search/person", { query: parsed.name, language: loc.language, include_adult: "false" });
  const wanted = norm(parsed.name);
  const people = (data?.results || []).filter((p) => p?.id && p.name).sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
  return people.find((p) => norm(p.name) === wanted) ?? _surname(people, wanted);
};

export const creditRole = (person, parsed) => {
  if (parsed.role === "cast") return { mode: "cast" };
  const department = person.known_for_department || "Acting";
  if (parsed.role === "crew" && department === "Acting") return { mode: "crew", department: "Directing" };
  return department === "Acting" ? { mode: "cast" } : { mode: "crew", department };
};

const _dateOf = (c) => c.release_date || c.first_air_date || "";

const _keep = (c, today) =>
  (c?.media_type === "movie" || c?.media_type === "tv") &&
  c.id &&
  (c.title || c.name) &&
  _dateOf(c) &&
  !(c.genre_ids || []).some((g) => SELF_GENRES.has(g)) &&
  !SELF_ROLE.test(String(c.character || "").trim()) &&
  (c.poster_path || (c.vote_count || 0) >= MIN_VOTES || _dateOf(c) > today);

const _credits = (raw, role) => {
  const today = new Date().toISOString().slice(0, 10);
  const list =
    role.mode === "cast"
      ? raw?.cast || []
      : (raw?.crew || []).filter((c) => c?.department === role.department && (role.department !== "Directing" || c.job === "Director"));
  const seen = new Map();
  for (const c of list) {
    if (!_keep(c, today)) continue;
    const key = `${c.media_type}:${c.id}`;
    if (seen.has(key)) continue;
    seen.set(key, {
      id: c.id,
      kind: c.media_type,
      title: c.title || c.name,
      date: _dateOf(c),
      year: yearOf(_dateOf(c)),
      role: role.mode === "cast" ? String(c.character || "").replace(/\s*\((?:voice|uncredited)\)\s*$/i, "").trim() : c.job || "",
      job: role.mode !== "cast",
      poster: tmdbImage(c.poster_path, POSTER_SIZE),
    });
  }
  return [...seen.values()].sort((a, b) => b.date.localeCompare(a.date));
};

export const filmography = (context, person, role, loc) =>
  cached(config().cache, `credits2:${person.id}:${role.mode}:${role.department || ""}:${loc.language}`, async () => {
    const raw = await tmdb(context, config().apiKey, `person/${person.id}/combined_credits`, { language: loc.language });
    const credits = _credits(raw, role);
    if (!credits.length) return null;
    const movies = credits.filter((c) => c.kind === "movie");
    const shows = credits.filter((c) => c.kind === "tv");
    const kept = new Set([...movies.slice(0, MAX_PER_KIND), ...shows.slice(0, MAX_PER_KIND)]);
    return {
      total: credits.length,
      totals: { all: credits.length, movie: movies.length, tv: shows.length },
      credits: credits.filter((c) => kept.has(c)),
    };
  });
