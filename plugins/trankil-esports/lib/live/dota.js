import { cached, clock, count, getJson, nowOf, pair, readState, safeMessage, writeState } from "./http.js";
import { findBest } from "./match.js";
import { DOTA_HEROES } from "./data/dota-heroes.js";

const STEAM_URL = "https://api.steampowered.com/IDOTA2Match_570/GetLiveLeagueGames/v1/";
const OPENDOTA_URL = "https://api.opendota.com/api/live";
const STEAM_TTL_MS = 15_000;
const OPENDOTA_TTL_MS = 30_000;
const OPENDOTA_STALE_MS = 10 * 60 * 1000;
const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_GAP_S = 90;
const FEED_MAX = 20;
const MAX_STEP = 5;
const TOWERS = 11;
const BARRACKS = 6;
const AEGIS = 117;
const ITEM_SLOTS = ["item0", "item1", "item2", "item3", "item4", "item5"];
const SIDES = ["radiant", "dire"];

export const STEAM_SOURCES = Object.freeze(["Steam Web API"]);
export const OPENDOTA_SOURCES = Object.freeze(["OpenDota"]);

const _bits = (value) => {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0) return null;
  let n = num;
  let total = 0;
  while (n) {
    total += n & 1;
    n >>>= 1;
  }
  return total;
};

const _side = (raw) => ({
  score: count(raw?.score),
  towers: _bits(raw?.tower_state),
  barracks: _bits(raw?.barracks_state),
  players: (raw?.players || []).map((p) => ({
    id: String(p?.account_id ?? ""),
    hero: count(p?.hero_id),
    kills: count(p?.kills) ?? 0,
    deaths: count(p?.death) ?? 0,
    assists: count(p?.assists) ?? 0,
    worth: count(p?.net_worth),
    dead: (count(p?.respawn_timer) ?? 0) > 0,
    aegis: ITEM_SLOTS.some((slot) => Number(p?.[slot]) === AEGIS),
  })),
});

const _compactSteam = (game) => {
  const id = String(game?.match_id ?? "");
  if (!/^\d+$/.test(id)) return null;
  const board = game.scoreboard;
  const wins = [count(game.radiant_series_wins), count(game.dire_series_wins)];
  return {
    id,
    teams: [{ name: game.radiant_team?.team_name ?? "" }, { name: game.dire_team?.team_name ?? "" }],
    delay: count(game.stream_delay_s),
    gameNumber: wins.every(Number.isFinite) ? wins[0] + wins[1] + 1 : null,
    names: Object.fromEntries((game.players || []).map((p) => [String(p?.account_id ?? ""), String(p?.name ?? "")])),
    board: board?.radiant && board?.dire ? { duration: count(board.duration), roshan: count(board.roshan_respawn_timer), sides: [_side(board.radiant), _side(board.dire)] } : null,
  };
};

const _steamGames = (deps) =>
  cached(deps, "dota:steam:live", STEAM_TTL_MS, async () => {
    const body = await getJson(deps, `${STEAM_URL}?key=${encodeURIComponent(deps.keys.steam)}`);
    return (body?.result?.games || []).map(_compactSteam).filter(Boolean);
  });

const _snapshot = (game) => {
  const players = {};
  game.board.sides.forEach((side, index) => {
    for (const p of side.players) if (p.id) players[p.id] = [index, p.hero, p.kills, p.deaths, p.assists, p.aegis ? 1 : 0];
  });
  return {
    d: game.board.duration,
    roshan: game.board.roshan,
    towers: game.board.sides.map((side) => side.towers),
    barracks: game.board.sides.map((side) => side.barracks),
    players,
  };
};

const _nameOf = (names, id, hero) => DOTA_HEROES[hero] ?? (names[id] || null);

const _kills = (prev, next, side, names, t) => {
  const killers = [];
  const victims = [];
  const helpers = [];
  for (const [id, now] of Object.entries(next.players)) {
    const before = prev.players[id];
    if (!before) continue;
    if (now[0] === side) {
      for (let i = before[2]; i < Math.min(now[2], before[2] + MAX_STEP); i += 1) killers.push(id);
      if (now[4] > before[4]) helpers.push([id, now[4] - before[4]]);
    } else {
      for (let i = before[3]; i < Math.min(now[3], before[3] + MAX_STEP); i += 1) victims.push(id);
    }
  }
  const assists = killers.length ? helpers.filter(([, gain]) => gain >= killers.length).map(([id]) => id) : [];
  const hero = (id) => _nameOf(names, id, next.players[id][1]);
  return killers.slice(0, victims.length).map((killer, i) => ({
    t,
    kind: "kill",
    side,
    killer: hero(killer),
    victim: hero(victims[i]),
    assists: assists.filter((id) => id !== killer).map(hero).filter(Boolean),
    weapon: null,
    headshot: false,
  }));
};

const _structures = (prev, next, side, t) => {
  const enemy = 1 - side;
  const out = [];
  const lost = (field) => (Number.isFinite(prev[field][enemy]) && Number.isFinite(next[field][enemy]) ? prev[field][enemy] - next[field][enemy] : 0);
  for (let i = lost("towers"); i > 0; i -= 1) out.push({ t, kind: "objective", side, what: "tower", detail: null, count: TOWERS - next.towers[enemy] - i + 1 });
  for (let i = lost("barracks"); i > 0; i -= 1) out.push({ t, kind: "objective", side, what: "other", detail: "barracks", count: BARRACKS - next.barracks[enemy] - i + 1 });
  return out;
};

const _roshan = (prev, next, t) => {
  if (!(prev.roshan === 0 && next.roshan > 0)) return [];
  const taker = Object.entries(next.players).find(([id, p]) => p[5] === 1 && prev.players[id]?.[5] === 0);
  return taker ? [{ t, kind: "objective", side: taker[1][0], what: "roshan", detail: null, count: null }] : [];
};

const _diff = (prev, next, names) => {
  const t = clock(next.d);
  return [
    ...[0, 1].flatMap((side) => [..._kills(prev, next, side, names, t), ..._structures(prev, next, side, t)]),
    ..._roshan(prev, next, t),
  ];
};

const _feed = async (deps, game) => {
  const key = `dota:state:${game.id}`;
  const state = await readState(deps, key);
  const feed = Array.isArray(state?.feed) ? state.feed : [];
  if (!game.board || !Number.isFinite(game.board.duration)) return feed;
  const next = _snapshot(game);
  const prev = state?.last;
  if (prev && Number.isFinite(prev.d) && next.d <= prev.d) return feed;
  const events = prev && next.d - prev.d <= MAX_GAP_S ? _diff(prev, next, game.names) : [];
  const merged = [...events.reverse(), ...feed].slice(0, FEED_MAX);
  await writeState(deps, key, { last: next, feed: merged }, STATE_TTL_MS);
  return merged;
};

const _steamDetail = async (deps, found) => {
  const game = found.item;
  const src = (i) => (found.flip ? 1 - i : i);
  const feed = await _feed(deps, game);
  const sides = game.board?.sides;
  const ours = sides ? [sides[src(0)], sides[src(1)]] : null;
  const score = ours ? ours.map((side) => side.score) : null;
  const gold = ours ? ours.map((side) => (side.players.length ? side.players.reduce((sum, p) => sum + (p.worth ?? 0), 0) : null)) : [null, null];
  const towers = ours ? [0, 1].map((i) => (Number.isFinite(ours[1 - i].towers) ? TOWERS - ours[1 - i].towers : null)) : null;
  return {
    game: "dota2",
    exact: false,
    delayMs: (game.delay ?? 0) * 1000,
    sources: [...STEAM_SOURCES],
    href: `https://www.opendota.com/matches/${game.id}`,
    clock: game.board ? clock(game.board.duration) : null,
    gameNumber: game.gameNumber,
    map: null,
    side: pair(found.flip, SIDES[0], SIDES[1]),
    alive: ours && ours.every((side) => side.players.length) ? ours.map((side) => side.players.filter((p) => !p.dead).length) : [null, null],
    score: score && score.every(Number.isFinite) ? score : null,
    stats: ours
      ? {
          gold: gold.every(Number.isFinite) ? gold : null,
          kills: score.every(Number.isFinite) ? score : null,
          towers: towers.every(Number.isFinite) ? towers : null,
          dragons: null,
          barons: null,
          netWorthLead: gold.every(Number.isFinite) ? gold[0] - gold[1] : null,
        }
      : null,
    rounds: [],
    feed: feed.map((event) => {
      const team = src(event.side);
      return event.kind === "kill"
        ? { t: event.t, kind: "kill", team, killer: event.killer, victim: event.victim, assists: event.assists || [], weapon: null, headshot: false }
        : { t: event.t, kind: "objective", team, what: event.what, detail: event.detail ?? null, count: event.count ?? null };
    }),
  };
};

const _tag = (game, team) => {
  const id = Number(team === 0 ? game.team_id_radiant : game.team_id_dire);
  if (!id) return "";
  return (game.players || []).find((p) => p?.team === team && Number(p?.team_id) === id && p?.team_tag)?.team_tag ?? "";
};

const _openDotaGames = (deps) =>
  cached(deps, "dota:opendota:live", OPENDOTA_TTL_MS, async () => {
    const body = await getJson(deps, OPENDOTA_URL);
    return (Array.isArray(body) ? body : [])
      .filter((game) => game && /^\d+$/.test(String(game.match_id ?? "")) && (game.team_name_radiant || game.team_name_dire))
      .map((game) => ({
        id: String(game.match_id),
        teams: [
          { name: game.team_name_radiant ?? "", acronym: _tag(game, 0) },
          { name: game.team_name_dire ?? "", acronym: _tag(game, 1) },
        ],
        time: count(game.game_time),
        lead: count(game.radiant_lead),
        score: [count(game.radiant_score), count(game.dire_score)],
        delay: count(game.delay),
        endsAt: (count(game.deactivate_time) ?? 0) * 1000,
        updatedAt: (count(game.last_update_time) ?? 0) * 1000,
      }));
  });

const _openDotaDetail = (found) => {
  const game = found.item;
  const score = pair(found.flip, game.score[0], game.score[1]);
  const known = score.every(Number.isFinite);
  return {
    game: "dota2",
    exact: true,
    delayMs: (game.delay ?? 0) * 1000,
    sources: [...OPENDOTA_SOURCES],
    href: `https://www.opendota.com/matches/${game.id}`,
    clock: clock(game.time),
    gameNumber: null,
    map: null,
    side: pair(found.flip, SIDES[0], SIDES[1]),
    alive: [null, null],
    score: known ? score : null,
    stats: {
      gold: null,
      kills: known ? score : null,
      towers: null,
      dragons: null,
      barons: null,
      netWorthLead: Number.isFinite(game.lead) ? (found.flip ? -game.lead : game.lead) : null,
    },
    rounds: [],
    feed: [],
  };
};

const _viaSteam = async (deps, match) => {
  try {
    const found = findBest(match, await _steamGames(deps), (game) => game.teams);
    return found ? await _steamDetail(deps, found) : null;
  } catch (err) {
    console.debug(`[trankil-esports-slot] steam live: ${safeMessage(err)}`);
    return null;
  }
};

export const dotaDetail = async (deps, match) => {
  if (match.status !== "live") return null;
  if (deps.keys?.steam) {
    const steam = await _viaSteam(deps, match);
    if (steam) return steam;
  }
  const now = nowOf(deps);
  const fresh = (await _openDotaGames(deps)).filter((game) => !(game.endsAt > 0 && game.endsAt <= now) && !(game.updatedAt > 0 && now - game.updatedAt > OPENDOTA_STALE_MS));
  const found = findBest(match, fresh, (game) => game.teams);
  return found ? _openDotaDetail(found) : null;
};
