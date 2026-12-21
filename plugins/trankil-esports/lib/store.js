import { FOLDER } from "./ns.js";
import { GAMES } from "./games.js";
import {
  apiUrl,
  getJson,
  normalizeBracket,
  normalizeFullTeam,
  normalizeMatch,
  normalizePlayer,
  normalizeStandings,
  normalizeTournament,
} from "./pandascore.js";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

export const TTL = Object.freeze({
  running: 25 * SECOND,
  live: 30 * SECOND,
  maps: 24 * HOUR,
  schedule: 5 * MINUTE,
  team: 6 * HOUR,
  player: 12 * HOUR,
  bracketLive: 2 * MINUTE,
  bracket: 30 * MINUTE,
  standings: 10 * MINUTE,
  follows: 2 * MINUTE,
  index: 6 * HOUR,
});

const MAX_FOLLOWS = 12;

const _state = { key: "", fetch: null, caches: {}, useCache: null };

const _cache = (what) => {
  if (!_state.caches[what] && typeof _state.useCache === "function") {
    _state.caches[what] = _state.useCache(`ext:${FOLDER}:${what}`, TTL[what] || TTL.schedule) ?? null;
  }
  return _state.caches[what] || null;
};

export const setupStore = ({ fetch, useCache } = {}) => {
  if (typeof fetch === "function") _state.fetch = fetch;
  if (typeof useCache === "function") {
    _state.useCache = useCache;
    _state.caches = {};
  }
};

export const setKey = (key) => {
  _state.key = String(key || "").trim();
};

export const hasKey = () => Boolean(_state.key);

export const routeFetch = () => _state.fetch;

export const cacheFor = (what) => _cache(what);

const _cached = async (what, key, ttl, load) => {
  const cache = _cache(what);
  const hit = await cache?.get(key);
  if (hit) return hit;
  const value = await load();
  await cache?.set(key, value, typeof ttl === "function" ? ttl(value) : ttl);
  return value;
};

const _get = (doFetch, path, params, signal) => getJson(doFetch || _state.fetch, _state.key, apiUrl(path, params), { signal });

const _matches = (data, game) => (Array.isArray(data) ? data : []).map((m) => normalizeMatch(m, game)).filter(Boolean);

const _prefix = (game) => GAMES[game]?.prefix;

export const running = (doFetch, game, signal) =>
  _cached("running", `running:${game}`, TTL.running, async () => ({
    at: Date.now(),
    list: _matches(await _get(doFetch, `/${_prefix(game)}/matches/running`, { per_page: 100 }, signal), game),
  }));

export const upcoming = (doFetch, game, signal) =>
  _cached("schedule", `upcoming:${game}`, TTL.schedule, async () => ({
    at: Date.now(),
    list: _matches(await _get(doFetch, `/${_prefix(game)}/matches/upcoming`, { sort: "begin_at", per_page: 100 }, signal), game),
  }));

export const past = (doFetch, game, signal) =>
  _cached("schedule", `past:${game}`, TTL.schedule, async () => ({
    at: Date.now(),
    list: _matches(await _get(doFetch, `/${_prefix(game)}/matches/past`, { sort: "-begin_at", per_page: 100 }, signal), game),
  }));

export const teamMatches = async (doFetch, team, signal) => {
  const game = team.game;
  const [live, lists] = await Promise.all([
    running(doFetch, game, signal).catch(() => ({ at: Date.now(), list: [] })),
    _cached("schedule", `team:${team.id}`, TTL.schedule, async () => {
      const [next, last] = await Promise.all([
        _get(doFetch, `/${_prefix(game)}/matches/upcoming`, { "filter[opponent_id]": team.id, sort: "begin_at", per_page: 5 }, signal),
        _get(doFetch, `/${_prefix(game)}/matches/past`, { "filter[opponent_id]": team.id, sort: "-begin_at", per_page: 10 }, signal),
      ]);
      return { at: Date.now(), next: _matches(next, game), last: _matches(last, game) };
    }),
  ]);
  const has = (m) => m.teams.some((t) => t.id === team.id);
  return {
    at: Math.min(live.at, lists.at),
    live: live.list.filter(has),
    next: lists.next.filter((m) => has(m) && m.status !== "live"),
    last: lists.last.filter(has),
  };
};

export const matchById = (doFetch, id, signal) =>
  _cached("running", `match:${id}`, TTL.running, async () => {
    const list = _matches(await _get(doFetch, "/matches", { "filter[id]": id, per_page: 1 }, signal));
    return { at: Date.now(), match: list[0] || null };
  });

export const team = (doFetch, id, signal) =>
  _cached("team", `team:${id}`, TTL.team, async () => normalizeFullTeam(await _get(doFetch, `/teams/${Number(id)}`, {}, signal)));

export const searchTeams = (doFetch, name, game, signal) =>
  _cached("team", `search:${game || ""}:${String(name).toLowerCase()}`, TTL.team, async () => {
    const list = await _get(doFetch, game ? `/${_prefix(game)}/teams` : "/teams", { "search[name]": name, per_page: 10 }, signal);
    return (Array.isArray(list) ? list : [])
      .map(normalizeFullTeam)
      .filter((t) => t?.name && GAMES[t.game] && (!game || t.game === game))
      .map(({ players, ...t }) => ({ ...t, tier: "", seen: 0 }));
  });

export const player = (doFetch, id, signal) =>
  _cached("player", `player:${id}`, TTL.player, async () => normalizePlayer(await _get(doFetch, `/players/${Number(id)}`, {}, signal)));

export const brackets = (doFetch, tournament, signal) =>
  _cached(
    "bracket",
    `bracket:${tournament.id}`,
    (v) => (v.list.some((m) => m.status === "live" || m.status === "upcoming") ? TTL.bracketLive : TTL.bracket),
    async () => ({
      at: Date.now(),
      list: normalizeBracket(await _get(doFetch, `/tournaments/${tournament.id}/brackets`, { per_page: 100 }, signal), tournament.game),
    }),
  );

export const standings = (doFetch, tournamentId, signal) =>
  _cached("standings", `standings:${tournamentId}`, TTL.standings, async () => ({
    at: Date.now(),
    list: normalizeStandings(await _get(doFetch, `/tournaments/${tournamentId}/standings`, { per_page: 100 }, signal)),
  }));

export const serieMatches = (doFetch, serieId, signal) =>
  _cached("schedule", `serie:${serieId}`, TTL.schedule, async () => {
    const [live, next] = await Promise.all([
      _get(doFetch, "/matches/running", { "filter[serie_id]": serieId, per_page: 20 }, signal),
      _get(doFetch, "/matches/upcoming", { "filter[serie_id]": serieId, sort: "begin_at", per_page: 20 }, signal),
    ]);
    return { at: Date.now(), list: [..._matches(live), ..._matches(next)] };
  });

export const cleanIds = (raw) => {
  const ids = [];
  for (const part of String(raw || "").split(",")) {
    if (!/^\d{1,9}$/.test(part)) return null;
    const id = Number(part);
    if (id > 0 && !ids.includes(id)) ids.push(id);
  }
  return ids.length && ids.length <= MAX_FOLLOWS ? ids : null;
};

export const follows = (doFetch, ids, signal) =>
  _cached("follows", `follows:${[...ids].sort((a, b) => a - b).join(",")}`, TTL.follows, async () => {
    const opp = { "filter[opponent_id]": ids };
    const [teams, live, next, last] = await Promise.all([
      _get(doFetch, "/teams", { "filter[id]": ids, per_page: MAX_FOLLOWS }, signal),
      _get(doFetch, "/matches/running", { ...opp, per_page: 50 }, signal),
      _get(doFetch, "/matches/upcoming", { ...opp, sort: "begin_at", per_page: 50 }, signal),
      _get(doFetch, "/matches/past", { ...opp, sort: "-begin_at", per_page: 100 }, signal),
    ]);
    return {
      at: Date.now(),
      teams: (Array.isArray(teams) ? teams : []).map(normalizeFullTeam).filter(Boolean).map(({ players, ...t }) => t),
      live: _matches(live),
      next: _matches(next),
      last: _matches(last),
    };
  });

export const tournaments = async (doFetch, game, signal) => {
  const p = _prefix(game);
  const lists = await Promise.all([
    _get(doFetch, `/${p}/tournaments/running`, { "filter[tier]": "s,a,b", per_page: 50 }, signal).then((l) => ["running", l]),
    _get(doFetch, `/${p}/tournaments/upcoming`, { "filter[tier]": "s,a,b", sort: "begin_at", per_page: 50 }, signal).then((l) => ["upcoming", l]),
    _get(doFetch, `/${p}/tournaments/past`, { "filter[tier]": "s,a", sort: "-end_at", per_page: 30 }, signal).then((l) => ["past", l]),
  ]);
  return lists.flatMap(([status, list]) => (Array.isArray(list) ? list : []).map((t) => normalizeTournament(t, status)).filter(Boolean));
};

export const rosters = async (doFetch, ids, signal) => {
  const out = [];
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const list = await _get(doFetch, "/teams", { "filter[id]": chunk, per_page: 100 }, signal);
    out.push(...(Array.isArray(list) ? list : []).map(normalizeFullTeam).filter(Boolean));
  }
  return out;
};
