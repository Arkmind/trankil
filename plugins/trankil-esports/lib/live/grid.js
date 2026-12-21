import { cached, clock, count, nowOf, pair, postGraphql } from "./http.js";
import { findBest, pairTeams } from "./match.js";

const CENTRAL_URL = "https://api-op.grid.gg/central-data/graphql";
const STATE_URL = "https://api-op.grid.gg/live-data-feed/series-state/graphql";
const SERIES_TTL_MS = 5 * 60 * 1000;
const STATE_TTL_MS = 15_000;
const LOOKBACK_MS = 10 * 60 * 60 * 1000;
const LOOKAHEAD_MS = 60 * 60 * 1000;
const SERIES_PAGES = 3;
const ROUNDS_MAX = 40;
const WIN_TYPES = Object.freeze({
  opponentEliminated: "elimination",
  bombDefused: "defuse",
  bombExploded: "detonate",
  timeExpired: "time",
});
const SIDE_NAMES = Object.freeze({
  "counter-terrorists": "CT",
  terrorists: "T",
  attacker: "attack",
  attackers: "attack",
  defender: "defense",
  defenders: "defense",
});

export const GRID_TITLES = Object.freeze({
  cs2: {
    id: "28",
    player: "GamePlayerStateCs2",
    segment: "SegmentTeamStateCs2",
    delayMs: 0,
    sources: ["GRID Open Access"],
    href: "https://grid.gg/open-access/",
  },
  valorant: {
    id: "6",
    player: "GamePlayerStateValorant",
    segment: "SegmentTeamStateValorant",
    delayMs: 5 * 60 * 1000,
    sources: ["Riot Games Open Access, powered by GRID"],
    href: "https://grid.gg/riot-open-access/",
  },
});

export const gridKey = (game, keys) => {
  if (game === "valorant") return String(keys?.riot || keys?.grid || "");
  if (game === "cs2") return String(keys?.grid || "");
  return "";
};

const SERIES_QUERY = `query TrankilSeries($titles: [ID!], $from: String!, $to: String!, $after: String) {
  allSeries(first: 50, after: $after, filter: { titleIds: { in: $titles }, startTimeScheduled: { gte: $from, lte: $to } }, orderBy: StartTimeScheduled, orderDirection: ASC) {
    pageInfo { hasNextPage endCursor }
    edges { node { id startTimeScheduled teams { baseInfo { id name nameShortened } } } }
  }
}`;

const _stateQuery = (title) => `query TrankilSeriesState($id: ID!) {
  seriesState(id: $id) {
    id started finished
    teams { id name score }
    games {
      sequenceNumber started finished
      map { name }
      clock { currentSeconds }
      teams { id name score side players { name ... on ${title.player} { alive } } }
      segments { sequenceNumber type finished teams { id side won ... on ${title.segment} { winType } players { name kills firstKill } } }
    }
  }
}`;

const _node = (node) => ({
  id: String(node.id),
  start: Date.parse(node.startTimeScheduled) || null,
  teams: (node.teams || []).map((team) => ({
    id: String(team?.baseInfo?.id ?? ""),
    name: team?.baseInfo?.name ?? "",
    acronym: team?.baseInfo?.nameShortened ?? "",
  })),
});

const _series = (deps, title, key) => {
  const bucket = Math.floor(nowOf(deps) / SERIES_TTL_MS) * SERIES_TTL_MS;
  return cached(deps, `grid:series:${title.id}:${bucket}`, SERIES_TTL_MS, async () => {
    const vars = {
      titles: [title.id],
      from: new Date(bucket - LOOKBACK_MS).toISOString(),
      to: new Date(bucket + SERIES_TTL_MS + LOOKAHEAD_MS).toISOString(),
      after: null,
    };
    const out = [];
    for (let page = 0; page < SERIES_PAGES; page += 1) {
      const result = (await postGraphql(deps, CENTRAL_URL, key, SERIES_QUERY, vars))?.allSeries;
      for (const edge of result?.edges || []) if (edge?.node && /^\d+$/.test(String(edge.node.id))) out.push(_node(edge.node));
      if (!result?.pageInfo?.hasNextPage || !result.pageInfo.endCursor) break;
      vars.after = result.pageInfo.endCursor;
    }
    return out;
  });
};

const _mapName = (name) => {
  const clean = String(name ?? "").trim().replace(/^de_/i, "");
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : null;
};

const _indexer = (state, ids, match) => {
  const teams = Array.isArray(state.teams) ? state.teams : [];
  if (teams.length === 2 && teams.every((team) => ids.includes(String(team?.id)))) return (id) => ids.indexOf(String(id));
  const found = pairTeams(match.teams, teams.map((team) => ({ name: team?.name ?? "" })));
  if (!found) return null;
  const order = pair(found.flip, String(teams[0].id), String(teams[1].id));
  return (id) => order.indexOf(String(id));
};

const _byTeam = (list, index) => {
  const out = [null, null];
  for (const team of list || []) {
    const i = index(team?.id);
    if (i === 0 || i === 1) out[i] = team;
  }
  return out;
};

const _alive = (team) => {
  const known = (team?.players || []).filter((p) => typeof p?.alive === "boolean");
  return known.length ? known.filter((p) => p.alive).length : null;
};

const _round = (segment, index) => {
  const winner = (segment.teams || []).find((team) => team?.won);
  const side = winner ? index(winner.id) : -1;
  if (side !== 0 && side !== 1) return null;
  const players = (segment.teams || []).flatMap((team) => team?.players || []);
  const first = players.find((p) => p?.firstKill);
  const best = players.reduce((top, p) => ((count(p?.kills) ?? 0) > (count(top?.kills) ?? 0) ? p : top), null);
  const kills = count(best?.kills) ?? 0;
  return {
    n: count(segment.sequenceNumber),
    winner: side,
    how: WIN_TYPES[winner.winType] ?? null,
    firstKill: first?.name || null,
    multi: kills >= 3 ? `${kills}K` : null,
    clutch: null,
  };
};

const _detail = (match, title, state, ids) => {
  const index = _indexer(state, ids, match);
  if (!index) return null;
  const games = (state.games || []).filter((game) => game?.started).sort((a, b) => (a.sequenceNumber ?? 0) - (b.sequenceNumber ?? 0));
  const current = games.find((game) => !game.finished) ?? games[games.length - 1] ?? null;
  const teams = current ? _byTeam(current.teams, index) : [null, null];
  const score = teams.map((team) => count(team?.score));
  const rounds = (current?.segments || [])
    .filter((segment) => segment && (segment.type == null || segment.type === "round") && segment.finished !== false)
    .map((segment) => _round(segment, index))
    .filter(Boolean)
    .sort((a, b) => (b.n ?? 0) - (a.n ?? 0))
    .slice(0, ROUNDS_MAX);
  const live = Boolean(current && !current.finished);
  const seconds = count(current?.clock?.currentSeconds);
  return {
    game: match.game,
    exact: true,
    delayMs: title.delayMs,
    sources: [...title.sources],
    href: title.href,
    clock: live && seconds !== null ? clock(Math.abs(seconds)) : null,
    gameNumber: count(current?.sequenceNumber),
    map: _mapName(current?.map?.name),
    side: teams.map((team) => SIDE_NAMES[String(team?.side ?? "").toLowerCase()] ?? null),
    alive: live ? teams.map(_alive) : [null, null],
    score: score.every(Number.isFinite) ? score : null,
    stats: null,
    rounds,
    feed: [],
  };
};

export const gridDetail = async (deps, match) => {
  const title = GRID_TITLES[match.game];
  const key = gridKey(match.game, deps.keys);
  if (!title || !key || match.status === "upcoming") return null;
  const found = findBest(match, await _series(deps, title, key), (series) => series.teams, (series) => series.start);
  if (!found || found.item.teams.length < 2) return null;
  const ids = pair(found.flip, found.item.teams[0].id, found.item.teams[1].id);
  const state = await cached(deps, `grid:state:${found.item.id}`, STATE_TTL_MS, async () => {
    const data = await postGraphql(deps, STATE_URL, key, _stateQuery(title), { id: found.item.id });
    return data?.seriesState ?? null;
  });
  if (!state?.started) return null;
  return _detail(match, title, state, ids);
};
