import { safeUrl } from "../_kit/kit.js";
import { gameOfSlug } from "./games.js";

export const API = "https://api.pandascore.co";
const FETCH_TIMEOUT_MS = 5000;
const RETRY_DELAY_MS = 300;
const MAX_STREAMS = 12;
const STATUS = { running: "live", finished: "finished", not_started: "upcoming", canceled: "canceled", postponed: "postponed" };
const GAME_STATUS = { running: "live", finished: "finished", not_started: "upcoming", not_played: "skipped" };

let _blockedUntil = 0;

export const apiUrl = (path, params = {}) => {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    qs.set(k, Array.isArray(v) ? v.join(",") : String(v));
  }
  const tail = qs.toString();
  return `${API}${path}${tail ? `?${tail}` : ""}`;
};

const _signal = (signal) => {
  const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  return signal && typeof AbortSignal.any === "function" ? AbortSignal.any([signal, timeout]) : timeout;
};

const _wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const _once = async (doFetch, key, url, signal) => {
  const res = await doFetch(url, {
    headers: { Accept: "application/json", Authorization: `Bearer ${key}` },
    signal: _signal(signal),
  });
  if (res.status === 429) {
    const wait = Number(res.headers?.get?.("retry-after"));
    _blockedUntil = Date.now() + (Number.isFinite(wait) && wait > 0 ? Math.min(wait, 3600) * 1000 : 60 * 1000);
  }
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} from api.pandascore.co`);
    err.status = res.status;
    throw err;
  }
  return res.json();
};

export const getJson = async (doFetch, key, url, { signal } = {}) => {
  if (typeof doFetch !== "function") throw new Error("fetch is missing");
  if (!key) throw new Error("no PandaScore key");
  if (Date.now() < _blockedUntil) throw new Error("PandaScore rate limit, waiting");
  try {
    return await _once(doFetch, key, url, signal);
  } catch (err) {
    const retry = !signal?.aborted && (err?.status === undefined || err.status >= 500) && err?.name !== "AbortError";
    if (!retry) throw err;
    await _wait(RETRY_DELAY_MS);
    return _once(doFetch, key, url, signal);
  }
};

export const resetRateLimit = () => {
  _blockedUntil = 0;
};

const _ms = (v) => {
  const t = Date.parse(String(v || ""));
  return Number.isFinite(t) ? t : null;
};

const _int = (v) => (Number.isInteger(Number(v)) && v !== null && v !== "" ? Number(v) : null);

const _str = (v) => (typeof v === "string" ? v.trim() : "");

export const normalizeTeam = (t) => {
  if (!t || !Number.isInteger(Number(t.id))) return null;
  return {
    id: Number(t.id),
    name: _str(t.name),
    acronym: _str(t.acronym),
    slug: _str(t.slug),
    image: safeUrl(t.image_url || ""),
    location: _str(t.location),
  };
};

export const normalizePlayer = (p) => {
  if (!p || !Number.isInteger(Number(p.id))) return null;
  return {
    id: Number(p.id),
    name: _str(p.name),
    first: _str(p.first_name),
    last: _str(p.last_name),
    slug: _str(p.slug),
    active: p.active !== false,
    role: _str(p.role),
    nationality: _str(p.nationality),
    age: Number.isFinite(Number(p.age)) && p.age !== null ? Number(p.age) : null,
    image: safeUrl(p.image_url || ""),
    team: normalizeTeam(p.current_team),
    game: gameOfSlug(p.current_videogame?.slug),
  };
};

export const normalizeFullTeam = (t) => {
  const base = normalizeTeam(t);
  if (!base) return null;
  return {
    ...base,
    game: gameOfSlug(t.current_videogame?.slug),
    players: (Array.isArray(t.players) ? t.players : []).map(normalizePlayer).filter((p) => p && p.name),
  };
};

const _stage = (name, tournament) => {
  const m = _str(name).match(/^([^:]{2,60}):\s/);
  return m ? m[1].trim() : _str(tournament);
};

export const eventName = (league, serie) => {
  const l = _str(league?.name);
  const s = _str(serie?.full_name) || _str(serie?.name);
  if (!s) return l;
  if (!l || s.toLowerCase().includes(l.toLowerCase())) return s;
  return `${l} ${s}`;
};

const _streams = (list) => {
  const seen = new Set();
  const out = [];
  for (const s of Array.isArray(list) ? list : []) {
    const url = safeUrl(s?.raw_url || "");
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({ url, lang: /^[a-z]{2,3}$/i.test(String(s.language || "")) ? String(s.language).toLowerCase() : "", main: s.main === true, official: s.official === true });
    if (out.length >= MAX_STREAMS) break;
  }
  return out;
};

const TBD = { id: 0, name: "", acronym: "", slug: "", image: "", location: "" };

export const normalizeMatch = (m, fallbackGame = null) => {
  if (!m || !Number.isInteger(Number(m.id))) return null;
  const game = gameOfSlug(m.videogame?.slug) || fallbackGame;
  if (!game) return null;
  const teams = (Array.isArray(m.opponents) ? m.opponents : [])
    .filter((o) => o?.type === "Team")
    .map((o) => normalizeTeam(o.opponent))
    .filter(Boolean)
    .slice(0, 2);
  while (teams.length < 2) teams.push({ ...TBD });
  const results = Array.isArray(m.results) ? m.results : [];
  const score = (team) => {
    const r = results.find((x) => Number(x?.team_id) === team.id && team.id);
    return r && Number.isFinite(Number(r.score)) ? Number(r.score) : null;
  };
  const tournament = m.tournament || {};
  return {
    id: Number(m.id),
    game,
    status: STATUS[m.status] || "upcoming",
    beginAt: _ms(m.begin_at) ?? _ms(m.scheduled_at),
    endAt: _ms(m.end_at),
    name: _str(m.name),
    stage: _stage(m.name, tournament.name),
    bestOf: _int(m.number_of_games),
    matchType: _str(m.match_type),
    tier: _str(tournament.tier).toLowerCase(),
    league: { id: _int(m.league?.id), name: _str(m.league?.name), slug: _str(m.league?.slug), url: safeUrl(m.league?.url || "") },
    serie: { id: _int(m.serie?.id), name: _str(m.serie?.full_name) || _str(m.serie?.name), year: _int(m.serie?.year) },
    tournament: { id: _int(tournament.id), name: _str(tournament.name), hasBracket: tournament.has_bracket === true },
    event: eventName(m.league, m.serie),
    teams,
    scores: teams.map(score),
    winnerId: _int(m.winner_id),
    draw: m.draw === true,
    forfeit: m.forfeit === true,
    games: (Array.isArray(m.games) ? m.games : [])
      .map((g) => ({ position: _int(g?.position), status: GAME_STATUS[g?.status] || "upcoming", winnerId: _int(g?.winner?.id) }))
      .filter((g) => g.position !== null)
      .sort((a, b) => a.position - b.position),
    streams: _streams(m.streams_list),
  };
};

export const normalizeTournament = (t, status) => {
  if (!t || !Number.isInteger(Number(t.id))) return null;
  const game = gameOfSlug(t.videogame?.slug);
  if (!game) return null;
  return {
    id: Number(t.id),
    game,
    status,
    name: _str(t.name),
    hasBracket: t.has_bracket === true,
    tier: _str(t.tier).toLowerCase(),
    beginAt: _ms(t.begin_at),
    endAt: _ms(t.end_at),
    league: { id: _int(t.league?.id), name: _str(t.league?.name), slug: _str(t.league?.slug), url: safeUrl(t.league?.url || "") },
    serie: { id: _int(t.serie?.id ?? t.serie_id), name: _str(t.serie?.full_name) || _str(t.serie?.name), year: _int(t.serie?.year) },
    event: eventName(t.league, t.serie),
    teams: (Array.isArray(t.teams) ? t.teams : []).map(normalizeTeam).filter(Boolean),
  };
};

export const normalizeBracket = (list, game) =>
  (Array.isArray(list) ? list : [])
    .map((m) => {
      const base = normalizeMatch(m, game);
      if (!base) return null;
      return {
        ...base,
        previous: (Array.isArray(m.previous_matches) ? m.previous_matches : [])
          .map((p) => ({ id: _int(p?.match_id), type: p?.type === "loser" ? "loser" : "winner" }))
          .filter((p) => p.id !== null),
      };
    })
    .filter(Boolean);

export const normalizeStandings = (list) =>
  (Array.isArray(list) ? list : [])
    .map((s) => {
      const team = normalizeTeam(s?.team);
      if (!team) return null;
      return {
        rank: _int(s.rank),
        team,
        wins: _int(s.wins),
        losses: _int(s.losses),
        ties: _int(s.ties),
        gameWins: _int(s.game_wins),
        gameLosses: _int(s.game_losses),
        group: s.wins !== undefined || s.game_wins !== undefined,
      };
    })
    .filter(Boolean)
    .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
