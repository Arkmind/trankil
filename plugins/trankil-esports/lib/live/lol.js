import { cached, clock, count, getJson, nowOf, pair, readState, writeState } from "./http.js";
import { findBest, pairTeams } from "./match.js";
import { championName } from "./champions.js";

const API = "https://esports-api.lolesports.com/persisted/gw";
const FEED = "https://feed.lolesports.com/livestats/v1";
const API_KEY = "0TvQnueqKa5mxJntVWt0w4LpLfEkrV1Ta8rQBb9Z";
const LIVE_TTL_MS = 10_000;
const SCHEDULE_TTL_MS = 60_000;
const EVENT_TTL_MS = 10_000;
const DETAIL_TTL_MS = 10_000;
const START_TTL_MS = 6 * 60 * 60 * 1000;
const STATE_TTL_MS = 15 * 60 * 1000;
const WINDOW_MS = 10_000;
const MAX_GAP_MS = 60_000;
const FEED_MAX = 20;
const MAX_STEP = 5;
const OBJECTIVES = [
  ["towers", "tower"],
  ["inhibitors", "inhibitor"],
  ["barons", "baron"],
];

export const LOL_LAG_MS = 60_000;
export const LOL_SOURCES = Object.freeze(["lolesports"]);

const _api = (deps, path, params = {}) => {
  const url = new URL(`${API}/${path}`);
  url.searchParams.set("hl", "en-US");
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return getJson(deps, url.href, { headers: { "x-api-key": API_KEY } });
};

const _compactEvent = (event) => {
  const teams = event?.match?.teams;
  if (event?.type !== "match" || !Array.isArray(teams) || teams.length < 2) return null;
  const matchId = String(event.match.id ?? event.id ?? "");
  if (!/^\d+$/.test(matchId)) return null;
  return {
    matchId,
    start: Date.parse(event.startTime) || null,
    league: typeof event.league?.slug === "string" ? event.league.slug : null,
    teams: teams.map((team) => ({ name: team?.name ?? "", acronym: team?.code ?? "" })),
  };
};

const _eventsFrom = (body) => (body?.data?.schedule?.events || []).map(_compactEvent).filter(Boolean);

const _events = (deps, status) =>
  status === "live"
    ? cached(deps, "lol:live", LIVE_TTL_MS, async () => _eventsFrom(await _api(deps, "getLive")))
    : cached(deps, "lol:schedule", SCHEDULE_TTL_MS, async () => _eventsFrom(await _api(deps, "getSchedule")));

const _eventDetails = (deps, matchId) =>
  cached(deps, `lol:event:${matchId}`, EVENT_TTL_MS, async () => {
    const found = (await _api(deps, "getEventDetails", { id: matchId }))?.data?.event?.match;
    return {
      teams: (found?.teams || []).map((team) => ({ id: String(team?.id ?? ""), name: team?.name ?? "", acronym: team?.code ?? "" })),
      games: (found?.games || [])
        .map((game) => ({
          id: String(game?.id ?? ""),
          number: count(game?.number),
          state: game?.state ?? null,
          sides: (game?.teams || []).map((team) => ({ id: String(team?.id ?? ""), side: team?.side ?? null })),
        }))
        .filter((game) => /^\d+$/.test(game.id)),
    };
  });

const _pickGame = (games, match) => {
  const played = games.filter((game) => game.state === "inProgress" || game.state === "completed");
  const wanted = Number.isFinite(match.gameNumber) ? played.find((game) => game.number === match.gameNumber) : null;
  if (wanted) return wanted;
  const live = played.find((game) => game.state === "inProgress");
  if (live) return live;
  return played.sort((a, b) => (b.number ?? 0) - (a.number ?? 0))[0] || null;
};

const _window = (deps, gameId, startingMs) => {
  const query = Number.isFinite(startingMs) ? `?startingTime=${new Date(startingMs).toISOString()}` : "";
  return getJson(deps, `${FEED}/window/${gameId}${query}`);
};

const _startOf = (deps, gameId) =>
  cached(deps, `lol:start:${gameId}`, START_TTL_MS, async () => {
    const first = Date.parse((await _window(deps, gameId, null))?.frames?.[0]?.rfc460Timestamp);
    if (!Number.isFinite(first)) throw new Error("no first frame yet");
    return first;
  });

const _team = (raw) => ({
  gold: count(raw.totalGold),
  kills: count(raw.totalKills),
  towers: count(raw.towers),
  inhibitors: count(raw.inhibitors),
  barons: count(raw.barons),
  dragons: Array.isArray(raw.dragons) ? raw.dragons.map((type) => String(type)) : [],
});

const _frame = (raw) => {
  const ts = Date.parse(raw?.rfc460Timestamp);
  if (!Number.isFinite(ts) || !raw.blueTeam || !raw.redTeam) return null;
  const players = {};
  [raw.blueTeam, raw.redTeam].forEach((team, side) => {
    for (const p of team.participants || []) {
      players[p.participantId] = [side, count(p.kills) ?? 0, count(p.deaths) ?? 0, count(p.assists) ?? 0, count(p.currentHealth) ?? 0, count(p.maxHealth) ?? 0];
    }
  });
  return { ts, state: raw.gameState ?? null, teams: [_team(raw.blueTeam), _team(raw.redTeam)], players };
};

const _kills = (prev, next, side, names, t) => {
  const killers = [];
  const victims = [];
  const helpers = [];
  for (const [id, now] of Object.entries(next.players)) {
    const before = prev.players[id];
    if (!before) continue;
    if (now[0] === side) {
      for (let i = before[1]; i < Math.min(now[1], before[1] + MAX_STEP); i += 1) killers.push(id);
      if (now[3] > before[3]) helpers.push([id, now[3] - before[3]]);
    } else {
      for (let i = before[2]; i < Math.min(now[2], before[2] + MAX_STEP); i += 1) victims.push(id);
    }
  }
  const assists = killers.length ? helpers.filter(([, gain]) => gain >= killers.length).map(([id]) => id) : [];
  return killers.slice(0, victims.length).map((killer, i) => ({
    t,
    kind: "kill",
    side,
    killer: names[killer] ?? null,
    victim: names[victims[i]] ?? null,
    assists: assists.filter((id) => id !== killer).map((id) => names[id]).filter(Boolean),
    weapon: null,
    headshot: false,
  }));
};

const _objectives = (prev, next, side, t) => {
  const before = prev.teams[side];
  const after = next.teams[side];
  const out = after.dragons.slice(before.dragons.length).map((type, i) => ({
    t,
    kind: "objective",
    side,
    what: "dragon",
    detail: type || null,
    count: before.dragons.length + i + 1,
  }));
  for (const [field, what] of OBJECTIVES) {
    for (let n = (before[field] ?? 0) + 1; n <= Math.min(after[field] ?? 0, (before[field] ?? 0) + MAX_STEP); n += 1) out.push({ t, kind: "objective", side, what, detail: null, count: n });
  }
  return out;
};

const _diff = (prev, next, names, startTs) => {
  const t = startTs ? clock((next.ts - startTs) / 1000) : null;
  return [0, 1].flatMap((side) => [..._kills(prev, next, side, names, t), ..._objectives(prev, next, side, t)]);
};

const _advance = (state, frames, names, startTs) => {
  const cut = state?.last?.ts ?? Number.NEGATIVE_INFINITY;
  let last = state?.last ?? null;
  const events = [];
  for (const frame of frames) {
    if (frame.ts <= cut) continue;
    if (last && frame.ts - last.ts <= MAX_GAP_MS) events.push(..._diff(last, frame, names, startTs));
    last = frame;
  }
  return { last, events };
};

const _names = (meta) => {
  const names = {};
  for (const team of [meta?.blueTeamMetadata, meta?.redTeamMetadata]) {
    for (const p of team?.participantMetadata || []) names[p.participantId] = championName(p.championId);
  }
  return names;
};

const _gameState = (deps, gameId) =>
  cached(deps, `lol:detail:${gameId}`, DETAIL_TTL_MS, async () => {
    const at = Math.floor((nowOf(deps) - LOL_LAG_MS) / WINDOW_MS) * WINDOW_MS;
    const [startTs, recent] = await Promise.all([_startOf(deps, gameId).catch(() => null), _window(deps, gameId, at)]);
    let win = recent;
    if (!win?.frames?.length) win = await _window(deps, gameId, at - LOL_LAG_MS);
    const frames = (win?.frames || []).map(_frame).filter(Boolean).sort((a, b) => a.ts - b.ts);
    if (!frames.length) return null;
    const key = `lol:state:${gameId}`;
    const state = await readState(deps, key);
    const { last, events } = _advance(state?.last ? state : null, frames, _names(win.gameMetadata), startTs);
    const feed = [...events.reverse(), ...(Array.isArray(state?.feed) ? state.feed : [])].slice(0, FEED_MAX);
    await writeState(deps, key, { last, feed }, STATE_TTL_MS);
    return {
      blueId: String(win.gameMetadata?.blueTeamMetadata?.esportsTeamId ?? ""),
      redId: String(win.gameMetadata?.redTeamMetadata?.esportsTeamId ?? ""),
      startTs,
      last,
      feed,
    };
  });

const _blueFirst = (ids, base, game) => {
  if (base.blueId && ids.includes(base.blueId)) return ids[0] === base.blueId;
  if (base.redId && ids.includes(base.redId)) return ids[1] === base.redId;
  const side = game.sides.find((entry) => entry.id === ids[0])?.side;
  return side === "blue" ? true : side === "red" ? false : null;
};

const _feedFor = (feed, sideOf) =>
  feed.map((event) =>
    event.kind === "kill"
      ? { t: event.t, kind: "kill", team: sideOf(event.side), killer: event.killer, victim: event.victim, assists: event.assists || [], weapon: null, headshot: false }
      : { t: event.t, kind: "objective", team: sideOf(event.side), what: event.what, detail: event.detail ?? null, count: event.count ?? null },
  );

const _build = (base, blueFirst, game, league, now) => {
  const src = (i) => (blueFirst ? i : 1 - i);
  const { last } = base;
  const both = (field) => [last.teams[src(0)][field], last.teams[src(1)][field]];
  const gold = both("gold");
  const kills = both("kills");
  const players = Object.values(last.players);
  const known = players.some((p) => p[5] > 0);
  const alive = known ? [0, 1].map((i) => players.filter((p) => p[0] === src(i) && p[5] > 0 && p[4] > 0).length) : [null, null];
  const finished = last.state === "finished";
  return {
    game: "lol",
    exact: false,
    delayMs: finished ? 0 : Math.max(0, now - last.ts),
    sources: [...LOL_SOURCES],
    href: league ? `https://lolesports.com/live/${encodeURIComponent(league)}` : "https://lolesports.com/",
    clock: base.startTs ? clock((last.ts - base.startTs) / 1000) : null,
    gameNumber: game.number,
    map: null,
    side: blueFirst ? ["blue", "red"] : ["red", "blue"],
    alive,
    score: kills.every(Number.isFinite) ? kills : null,
    stats: {
      gold: gold.every(Number.isFinite) ? gold : null,
      kills: kills.every(Number.isFinite) ? kills : null,
      towers: both("towers"),
      dragons: [last.teams[src(0)].dragons.length, last.teams[src(1)].dragons.length],
      barons: both("barons"),
      inhibitors: both("inhibitors"),
      dragonTypes: [last.teams[src(0)].dragons, last.teams[src(1)].dragons],
      netWorthLead: gold.every(Number.isFinite) ? gold[0] - gold[1] : null,
    },
    rounds: [],
    feed: _feedFor(base.feed, src),
  };
};

export const lolDetail = async (deps, match) => {
  if (match.status !== "live" && match.status !== "finished") return null;
  const found = findBest(match, await _events(deps, match.status), (event) => event.teams, (event) => event.start);
  if (!found) return null;
  const details = await _eventDetails(deps, found.item.matchId);
  const pairing = pairTeams(match.teams, details.teams);
  if (!pairing) return null;
  const ids = pair(pairing.flip, details.teams[0].id, details.teams[1].id);
  const game = _pickGame(details.games, match);
  if (!game) return null;
  const base = await _gameState(deps, game.id);
  if (!base?.last) return null;
  const blueFirst = _blueFirst(ids, base, game);
  if (blueFirst === null) return null;
  return _build(base, blueFirst, game, found.item.league, nowOf(deps));
};
