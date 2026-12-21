import { SLOT_POSITIONS, json, localize, makeT, offerAiTools, queryLocale, safeLocale } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { GAME_IDS } from "./lib/games.js";
import { mapPool } from "./lib/liquipedia.js";
import { detail, preloadLive, setLiveModule, supportAsync } from "./lib/livefeed.js";
import { buildIndex, findTeams, indexStale, refreshIndex, resetIndex, setIndex, warmIndex } from "./lib/names.js";
import { NS } from "./lib/ns.js";
import { resetRateLimit } from "./lib/pandascore.js";
import { parseQuery } from "./lib/query.js";
import * as store from "./lib/store.js";
import { dayStart, validZone } from "./lib/ui.js";
import { renderBracket } from "./widgets/bracket.js";
import { renderFeed, renderNoFeed } from "./widgets/feed.js";
import { followRows, renderFollowShell } from "./widgets/follow.js";
import { renderGroups } from "./widgets/groups.js";
import { renderMaps } from "./widgets/maps.js";
import { renderMatch } from "./widgets/match.js";
import { renderPlayer } from "./widgets/player.js";
import { renderTeam } from "./widgets/team.js";
import { pickDay, renderToday } from "./widgets/today.js";
import { collectStreams, renderWatch } from "./widgets/watch.js";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const SOON_MS = 12 * HOUR;
const INDEX_EVERY_MS = 6 * HOUR;
const TIER = { s: 0, a: 1, b: 2, c: 3, d: 4 };
const VIEWS_ROUTE = new Set(["match", "feed", "nofeed"]);
const LANGS = new Set(["", "en", "fr"]);
const LOCALE_PARAM = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;

let _keys = { steam: "", grid: "", riot: "" };
let _currentKey = "";
let _signer = null;
let _timeZone = "";
let _liquipedia = false;
let _timer = null;

const _zone = () => _timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

const _scope = (self, context, lang, locale) => ({
  tr: makeT(self, NS),
  locale: locale || queryLocale(lang, context?.locale),
  lang: lang || "",
  tz: _zone(),
  now: Date.now(),
  context,
});

const _deps = (doFetch) => ({ fetch: doFetch, cache: store.cacheFor("live"), keys: { ..._keys } });

const _tier = (t) => TIER[t?.tier] ?? 9;

const _hasTeam = (m, id) => m.teams.some((t) => t.id === id);

const _pickTeam = async (doFetch, candidates, game, signal) => {
  const list = candidates.filter((t) => !game || t.game === game);
  if (list.length <= 1) return list[0] || null;
  for (const t of list) {
    const live = await store.running(doFetch, t.game, signal).catch(() => null);
    if (live?.list.some((m) => _hasTeam(m, t.id))) return t;
  }
  return [...list].sort((a, b) => _tier(a) - _tier(b) || (b.seen || 0) - (a.seen || 0))[0];
};

const _pickPair = (as, bs, game) => {
  const pairs = [];
  for (const a of as) for (const b of bs) if (a.id !== b.id && a.game === b.game && (!game || a.game === game)) pairs.push([a, b]);
  return pairs.sort((x, y) => _tier(x[0]) + _tier(x[1]) - _tier(y[0]) - _tier(y[1]))[0] || null;
};

const _choose = (live, next, last, want, now) => {
  if (want === "last") return last[0] || live[0] || next[0] || null;
  if (want === "next" || want === "live") return live[0] || next[0] || last[0] || null;
  const soon = next[0] && next[0].beginAt && next[0].beginAt - now < SOON_MS ? next[0] : null;
  return live[0] || soon || last[0] || next[0] || null;
};

const _findMatch = async (doFetch, parsed, now, signal) => {
  let team;
  let versus = null;
  if (parsed.teams.length === 2) {
    const pair = _pickPair(parsed.teams[0], parsed.teams[1], parsed.game);
    if (!pair) return null;
    [team, versus] = pair;
  } else {
    team = await _pickTeam(doFetch, parsed.teams[0], parsed.game, signal);
  }
  if (!team) return null;
  const sched = await store.teamMatches(doFetch, team, signal);
  const only = (list) => (versus ? list.filter((m) => _hasTeam(m, versus.id)) : list);
  const match = _choose(only(sched.live), only(sched.next), only(sched.last), parsed.want, now);
  return match ? { match, at: sched.at } : null;
};

const _aiCandidates = async (doFetch, name, game) => {
  if (indexStale()) await warmIndex(doFetch).catch(() => false);
  const known = findTeams(name, game)?.items;
  return known?.length ? known : store.searchTeams(doFetch, name, game);
};

const _aiTeam = async (name, { versus = "", game = null, now = Date.now() } = {}) => {
  const doFetch = store.routeFetch();
  const as = await _aiCandidates(doFetch, name, game);
  if (!as.length) return null;
  const bs = versus ? await _aiCandidates(doFetch, versus, game) : [];
  const pair = bs.length ? _pickPair(as, bs, game) : null;
  const team = pair ? pair[0] : await _pickTeam(doFetch, as, game);
  if (!team) return null;
  const sched = await store.teamMatches(doFetch, team);
  const only = (list) => (pair ? list.filter((m) => _hasTeam(m, pair[1].id)) : list);
  const [live, next, last] = [only(sched.live), only(sched.next), only(sched.last)];
  return { team, versus: pair?.[1] ?? null, live, next, last, main: _choose(live, next, last, "", now) };
};

const _aiGame = async (game) => {
  const doFetch = store.routeFetch();
  const [live, next, last] = await Promise.all([store.running(doFetch, game), store.upcoming(doFetch, game), store.past(doFetch, game)]);
  return { live: live.list, next: next.list, last: last.list };
};

const _liveDetail = async (doFetch, match, support) => {
  if (!support || support.kind === "none") return null;
  return detail(_deps(doFetch), match);
};

const _matchCard = async (s, doFetch, match, at) => {
  const support = match.status === "live" ? await supportAsync(match.game, _keys) : null;
  const d = match.status === "live" ? await _liveDetail(doFetch, match, support) : null;
  return renderMatch(s, match, { detail: d, at, support });
};

const _feedCard = async (s, doFetch, match, mode, at) => {
  const support = await supportAsync(match.game, _keys);
  if (support?.kind === "none") return renderNoFeed(s, match, support, { at });
  const d = await detail(_deps(doFetch), match);
  const html = d ? renderFeed(s, match, d, { mode, at, support }) : "";
  return html || renderNoFeed(s, match, support ? { ...support, reason: null } : null, { at });
};

const _event = (parsed) => parsed.event;

const _tournamentFor = (event, test, now) => {
  const list = event.tournaments.filter(test);
  const running = list.filter((t) => t.beginAt && t.beginAt <= now && (!t.endAt || t.endAt >= now));
  if (running.length) return running;
  const begun = list.filter((t) => t.beginAt && t.beginAt <= now).sort((a, b) => b.beginAt - a.beginAt);
  if (begun.length) return begun;
  return list.sort((a, b) => (a.beginAt ?? Infinity) - (b.beginAt ?? Infinity));
};

const GROUPISH = /\b(?:groups?|groupe|poule|swiss|stage|season|saison|league|regular|round robin)\b/i;
const BRACKETISH = /\b(?:playoffs?|final|finals|bracket|knockout|elimination|top \d+)\b/i;

const VIEWS = {
  follow: async (s) => renderFollowShell(s),

  today: async (s, parsed, doFetch) => {
    const start = dayStart(s.now, s.tz) + (parsed.day === "tomorrow" ? DAY : 0);
    const lists = await Promise.all(
      GAME_IDS.flatMap((g) => [
        store.running(doFetch, g).then((x) => x.list).catch(() => []),
        store.upcoming(doFetch, g).then((x) => x.list).catch(() => []),
        store.past(doFetch, g).then((x) => x.list).catch(() => []),
      ]),
    );
    const matches = pickDay(parsed.day === "tomorrow" ? lists.map((l) => l.filter((m) => m.status !== "live")) : lists, start, start + DAY);
    return renderToday(s, matches, { game: parsed.game, day: parsed.day, start });
  },

  match: async (s, parsed, doFetch) => {
    const found = await _findMatch(doFetch, parsed, s.now);
    return found ? _matchCard(s, doFetch, found.match, found.at) : "";
  },

  feed: async (s, parsed, doFetch) => {
    const found = await _findMatch(doFetch, { ...parsed, want: parsed.want || "live" }, s.now);
    return found ? _feedCard(s, doFetch, found.match, parsed.mode, found.at) : "";
  },

  team: async (s, parsed, doFetch) => {
    const picked = await _pickTeam(doFetch, parsed.team, parsed.game);
    if (!picked) return "";
    const [full, sched] = await Promise.all([store.team(doFetch, picked.id).catch(() => null), store.teamMatches(doFetch, picked)]);
    const team = { ...picked, ...(full || {}), game: full?.game || picked.game, players: full?.players || [] };
    return renderTeam(s, team, sched);
  },

  player: async (s, parsed, doFetch) => {
    const list = parsed.player.filter((p) => !parsed.game || p.game === parsed.game);
    const pick = list[0];
    if (!pick) return "";
    const player = await store.player(doFetch, pick.id);
    if (!player) return "";
    const game = player.game || pick.game;
    const sched = player.team?.id ? await store.teamMatches(doFetch, { id: player.team.id, game }).catch(() => null) : null;
    return renderPlayer(s, { ...player, game }, sched);
  },

  bracket: async (s, parsed, doFetch) => {
    const event = _event(parsed);
    const list = _tournamentFor(event, (t) => t.hasBracket, s.now);
    const tournament = list[0] || _tournamentFor(event, (t) => BRACKETISH.test(t.name), s.now)[0];
    if (!tournament) return "";
    const data = await store.brackets(doFetch, { id: tournament.id, game: event.game });
    return renderBracket(s, event, tournament, data.list);
  },

  groups: async (s, parsed, doFetch) => {
    const event = _event(parsed);
    const groups = event.tournaments.filter((t) => !t.hasBracket || GROUPISH.test(t.name)).sort((a, b) => a.name.localeCompare(b.name));
    const letter = parsed.group ? new RegExp(`\\b(?:group|groupe|poule)\\s+${parsed.group}\\b|\\s${parsed.group}$`, "i") : null;
    const tournament = (letter && groups.find((t) => letter.test(t.name))) || _tournamentFor({ tournaments: groups }, () => true, s.now)[0];
    if (!tournament) return "";
    const data = await store.standings(doFetch, tournament.id);
    const rows = data.list.filter((r) => r.group);
    return renderGroups(s, event, tournament, rows, groups);
  },

  watch: async (s, parsed, doFetch) => {
    if (parsed.event) {
      const event = parsed.event;
      const data = await store.serieMatches(doFetch, event.serieId);
      return renderWatch(s, { title: event.name, game: event.game, streams: collectStreams(data.list), site: event.league?.url || "" });
    }
    const found = await _findMatch(doFetch, { ...parsed, want: "next" }, s.now);
    if (!found) return "";
    const m = found.match;
    return renderWatch(s, { title: `${m.teams[0].name || "?"} – ${m.teams[1].name || "?"}`, game: m.game, streams: m.streams, site: m.league.url });
  },

  maps: async (s, parsed, doFetch) => {
    if (!_liquipedia) return "";
    const pool = await mapPool(doFetch, store.cacheFor("maps"), parsed.game);
    return pool ? renderMaps(s, parsed.game, pool) : "";
  },
};

export const slot = {
  name: "Trankil · Esports",
  description: "Esports for CS2, Valorant, Rocket League, League of Legends and Dota 2: live scores, killfeeds where a feed exists, brackets, groups, where to watch and the teams you follow, with a spoiler-free mode.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,
  timeoutMs: 15000,

  settingsSchema: [
    {
      key: "apiKey",
      label: "PandaScore API key",
      type: "password",
      secret: true,
      description:
        "Your PandaScore access token (free plan at app.pandascore.co: 1,000 requests an hour). The esports cards stay hidden until it is set. Matches, teams, rosters, brackets, standings and streams all come from it.",
    },
    {
      key: "steamKey",
      label: "Steam Web API key",
      type: "password",
      secret: true,
      description: "Optional, free (steamcommunity.com/dev/apikey). Lets the live card follow Dota 2 games from Steam's live league data.",
    },
    {
      key: "gridKey",
      label: "GRID Open Access key",
      type: "password",
      secret: true,
      description: "Optional, free for non-commercial use (GRID Open Access, grid.gg). Adds round-by-round data for the CS2 events GRID covers, and Valorant when no Riot key is set.",
    },
    {
      key: "riotKey",
      label: "Riot Games Open Access key",
      type: "password",
      secret: true,
      description: "Optional, free for non-commercial use (Riot's Open Access programme, run with GRID). Adds round-by-round Valorant data, five minutes behind the broadcast. Used ahead of the GRID key for Valorant.",
    },
    {
      key: "timeZone",
      label: "Time zone",
      type: "text",
      placeholder: "Europe/Paris",
      description: "Time zone for \"today\" and for start times before the visitor's browser shows them in its own zone, as an IANA name. Defaults to the server's.",
    },
    {
      key: "liquipedia",
      label: "Map pools from Liquipedia",
      type: "toggle",
      default: "false",
      description: "Answer \"cs2 map pool\" and \"valorant map pool\" from Liquipedia (one request per game a day, credited under CC BY-SA). Off by default: Liquipedia's API terms reserve its MediaWiki API for editing and point data users to LiquipediaDB.",
    },
  ],

  configure(settings = {}) {
    const key = String(settings.apiKey ?? "").trim();
    const changed = key !== _currentKey;
    _currentKey = key;
    store.setKey(key);
    _keys = { steam: String(settings.steamKey ?? "").trim(), grid: String(settings.gridKey ?? "").trim(), riot: String(settings.riotKey ?? "").trim() };
    _timeZone = validZone(String(settings.timeZone ?? "").trim());
    _liquipedia = String(settings.liquipedia ?? "false") === "true";
    if (!changed) return;
    resetRateLimit();
    resetIndex();
    if (key) warmIndex(store.routeFetch()).catch(() => {});
  },

  init(ctx) {
    store.setupStore({ fetch: ctx?.fetch, useCache: ctx?.useCache });
    _signer = typeof ctx?.signProxyUrl === "function" ? ctx.signProxyUrl : null;
    preloadLive();
    if (_timer) clearInterval(_timer);
    _timer = setInterval(() => {
      if (store.hasKey()) refreshIndex(store.routeFetch()).catch(() => {});
    }, INDEX_EVERY_MS);
    _timer.unref?.();
    offerAiTools(slot, { tools: toolsFor(slot, { ready: store.hasKey, zone: _zone, team: _aiTeam, game: _aiGame }) });
  },

  trigger(query) {
    if (!store.hasKey()) return false;
    if (indexStale()) refreshIndex(store.routeFetch()).catch(() => {});
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    if (!store.hasKey()) return { html: "" };
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const s = _scope(this, context, parsed.lang);
    try {
      const html = await VIEWS[parsed.view](s, parsed, context?.fetch || store.routeFetch());
      return { html: html ? localize(this, html, s.locale) : "" };
    } catch (err) {
      console.debug(`[${NS}] ${parsed.view}: ${err?.message || err}`);
      return { html: "" };
    }
  },
};

const _routeLocale = (params) => {
  const raw = String(params.get("locale") || "");
  return LOCALE_PARAM.test(raw) ? safeLocale(raw) : null;
};

const _routeFetch = (req) => {
  const doFetch = store.routeFetch();
  return { doFetch, signal: req?.signal };
};

export const routes = [
  {
    method: "get",
    path: "/card",
    rateLimit: true,
    handler: async (req) => {
      const params = new URL(req.url).searchParams;
      const id = String(params.get("id") || "");
      const view = String(params.get("view") || "match");
      const lang = String(params.get("lang") || "");
      const mode = String(params.get("mode") || "kills");
      const locale = _routeLocale(params);
      if (!/^\d{1,9}$/.test(id) || !VIEWS_ROUTE.has(view) || !LANGS.has(lang) || !locale || !["kills", "rounds"].includes(mode)) {
        return json({ ok: false, error: "bad-request" }, 400);
      }
      if (!store.hasKey()) return json({ ok: false, error: "disabled" }, 404);
      const { doFetch, signal } = _routeFetch(req);
      try {
        const { match, at } = await store.matchById(doFetch, Number(id), signal);
        if (!match) return json({ ok: false, error: "not-found" }, 404);
        const s = _scope(slot, _proxyContext(), lang, locale);
        const html = view === "match" ? await _matchCard(s, doFetch, match, at) : await _feedCard(s, doFetch, match, mode, at);
        return json({ ok: true, live: match.status === "live", html: localize(slot, html, locale) });
      } catch (err) {
        if (signal?.aborted) return json({ ok: false, error: "aborted" }, 499);
        console.debug(`[${NS}] card: ${err?.message || err}`);
        return json({ ok: false, error: "upstream" }, 502);
      }
    },
  },
  {
    method: "get",
    path: "/teams",
    rateLimit: true,
    handler: async (req) => {
      const params = new URL(req.url).searchParams;
      const ids = store.cleanIds(params.get("ids"));
      const lang = String(params.get("lang") || "");
      const locale = _routeLocale(params);
      if (!ids || !LANGS.has(lang) || !locale) return json({ ok: false, error: "bad-request" }, 400);
      if (!store.hasKey()) return json({ ok: false, error: "disabled" }, 404);
      const { doFetch, signal } = _routeFetch(req);
      try {
        const data = await store.follows(doFetch, ids, signal);
        const s = _scope(slot, _proxyContext(), lang, locale);
        const out = followRows(s, data, ids);
        return json({ ok: true, count: out.count, html: localize(slot, out.html, locale), next: localize(slot, out.next, locale) });
      } catch (err) {
        if (signal?.aborted) return json({ ok: false, error: "aborted" }, 499);
        console.debug(`[${NS}] teams: ${err?.message || err}`);
        return json({ ok: false, error: "upstream" }, 502);
      }
    },
  },
];

const _proxyContext = () => ({ signProxyUrl: _signer });

export const _setLive = (mod) => setLiveModule(mod);

export const _setIndex = (data) => setIndex(data ? buildIndex(data) : null);

export const _reset = () => {
  resetIndex();
  resetRateLimit();
};

export default { slot, routes };
