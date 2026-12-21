import { formatNumber } from "../_kit/kit.js";
import { GAMES, GAME_ALIAS, GAME_IDS, liquipediaSearch } from "./games.js";
import { currentGame } from "./livefeed.js";
import { NS } from "./ns.js";
import { mainStream, platform } from "./ui.js";

const MAX_NAME = 60;
const MAX_LIVE = 6;
const MAX_NEXT = 8;
const MAX_LAST = 5;
const TOP_TIERS = new Set(["s", "a", "b"]);
const STATUS_KEYS = { live: "live", finished: "final", canceled: "canceled", postponed: "postponed" };
const GAME_LIST = GAME_IDS.map((id) => GAMES[id].full).join(", ");

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const text = slot.t?.(full, vars, locale);
  return typeof text === "string" && text !== full ? text : "";
};

const _arg = (value) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_NAME);

const _gameOf = (value) => GAME_ALIAS.get(_arg(value).toLowerCase()) || null;

const _when = (ms, tz, locale = "en-GB") =>
  Number.isFinite(ms)
    ? new Intl.DateTimeFormat(locale, { timeZone: tz, weekday: "short", day: "numeric", month: "short", year: locale === "en-GB" ? "numeric" : undefined, hour: "2-digit", minute: "2-digit" }).format(ms)
    : "";

const _name = (team) => team?.name || team?.acronym || "TBD";

const _bo = (m) => {
  if (!m.bestOf) return "";
  if (m.matchType === "first_to") return `first to ${m.bestOf}`;
  return `best of ${m.bestOf}`;
};

const _score = (m) => `${m.scores[0] ?? 0} – ${m.scores[1] ?? 0}`;

const _line = (m, tz) => {
  const [a, b] = m.teams;
  const about = [GAMES[m.game]?.full, m.event || m.league?.name, m.stage, _bo(m)].filter(Boolean).join(", ");
  const when = _when(m.beginAt, tz) || "time to be decided";
  if (m.status === "upcoming") return `${_name(a)} vs ${_name(b)}, ${when} (${about})`;
  if (m.status === "live") {
    const n = currentGame(m);
    const stream = mainStream(m)?.url;
    return `${_name(a)} ${_score(m)} ${_name(b)}, live${n ? `, ${GAMES[m.game]?.unit || "game"} ${n} in progress` : ""}, started ${when} (${about})${stream ? `, stream ${stream}` : ""}`;
  }
  if (m.status === "finished") {
    const winner = m.teams.find((t) => t.id && t.id === m.winnerId);
    const result = winner ? `, ${_name(winner)} won${m.forfeit ? " by forfeit" : ""}` : m.draw ? ", draw" : "";
    return `${_name(a)} ${_score(m)} ${_name(b)}, final${result}, ${when} (${about})`;
  }
  return `${_name(a)} vs ${_name(b)}, ${m.status}, was set for ${when} (${about})`;
};

const _block = (title, list, tz) => (list.length ? `${title}:\n${list.map((m) => `- ${_line(m, tz)}`).join("\n")}` : "");

const _top = (list, n) => {
  const best = list.filter((m) => TOP_TIERS.has(m.tier));
  return (best.length ? best : list).slice(0, n);
};

const _summary = (slot, m, tz, locale) => {
  const match = _say(slot, "matchLabel", { a: _name(m.teams[0]), b: _name(m.teams[1]) }, locale);
  if (m.status === "upcoming") return _say(slot, "ai.upcoming", { match, when: _when(m.beginAt, tz, locale) || _say(slot, "tbd", {}, locale) }, locale);
  const status = _say(slot, STATUS_KEYS[m.status], {}, locale);
  if (m.status === "live" || m.status === "finished") return _say(slot, "ai.score", { a: _name(m.teams[0]), score: _score(m), b: _name(m.teams[1]), status }, locale);
  return _say(slot, "ai.upcoming", { match, when: status }, locale);
};

const _matchSources = (list) => {
  const out = [];
  const seen = new Set();
  const add = (source) => {
    if (!source.url || seen.has(source.url)) return;
    seen.add(source.url);
    out.push(source);
  };
  for (const m of list) {
    const title = `${_name(m.teams[0])} vs ${_name(m.teams[1])}`;
    const stream = m.status === "live" ? mainStream(m) : null;
    if (stream) add({ title: `Watch ${title} live`, url: stream.url, snippet: m.event || "", name: platform(stream.url) || "Stream" });
    if (m.league?.url) add({ title: m.event || m.league.name, url: m.league.url, snippet: title, name: m.league.name || "League" });
  }
  return out;
};

const _teamResult = (slot, found, tz, locale, versusAsked) => {
  const { team, versus, live, next, last, main } = found;
  const game = GAMES[team.game]?.full || "";
  const head = `${team.name}${game ? ` (${game})` : ""}, esports matches from PandaScore${versus ? ` against ${versus.name}` : ""}. Times are in ${tz}.`;
  const missing = versusAsked && !versus ? `No ${game || "esports"} team called "${versusAsked}" was found, so these are all of ${team.name}'s matches.` : "";
  const blocks = [_block("Live now", live, tz), _block("Upcoming", next.slice(0, MAX_NEXT), tz), _block("Recent results", last.slice(0, MAX_LAST), tz)].filter(Boolean);
  const sources = [
    ..._matchSources(main ? [main] : []),
    { title: `${team.name} on Liquipedia`, url: liquipediaSearch(team.game, team.name), snippet: game, name: "Liquipedia" },
  ];
  if (!blocks.length) {
    return {
      text: [head, missing, `PandaScore lists no live, upcoming or recent match for ${team.name}${versus ? ` against ${versus.name}` : ""}.`].filter(Boolean).join("\n"),
      summary: _say(slot, "ai.noMatch", { team: team.name }, locale),
      sources,
    };
  }
  return { text: [head, missing, ...blocks].filter(Boolean).join("\n"), summary: _summary(slot, main, tz, locale), sources };
};

const _gameResult = (slot, id, lists, tz, locale) => {
  const live = _top(lists.live, MAX_LIVE);
  const next = _top(lists.next, MAX_NEXT);
  const last = _top(lists.last, MAX_LAST);
  const head = `${GAMES[id].full} esports matches from PandaScore, top tiers first. Times are in ${tz}.`;
  const blocks = [_block("Live now", live, tz), _block("Upcoming", next, tz), _block("Recent results", last, tz)].filter(Boolean);
  return {
    text: blocks.length ? [head, ...blocks].join("\n") : `${head}\nPandaScore lists no live, upcoming or recent ${GAMES[id].full} match.`,
    summary: _say(slot, "ai.game", { game: GAMES[id].name, live: formatNumber(lists.live.length, locale), next: formatNumber(lists.next.length, locale) }, locale),
    sources: _matchSources([...live, ...next]).slice(0, 4),
  };
};

export const toolsFor = (slot, { ready, zone, team, game } = {}) => [
  {
    name: "esports_matches",
    group: "esports",
    use: "esports scores and schedules: a team's live, upcoming and recent matches, or a game's",
    description: `Esports matches from PandaScore for ${GAME_LIST}. With a team: its live match (series score, map or game in progress, stream), upcoming matches with start times and recent results; add versus to keep their head-to-head. With only a game: the live, upcoming and recent matches of that game, top tournaments first.`,
    parameters: {
      type: "object",
      properties: {
        team: { type: "string", description: "The team, like Team Vitality, Karmine Corp or G2 Esports. Leave empty to list a whole game." },
        versus: { type: "string", description: "Optional opponent, to keep only the matches between the two teams." },
        game: { type: "string", enum: GAME_IDS, description: "cs2, valorant, lol (League of Legends), dota2 or rl (Rocket League). Needed when no team is given; narrows the team search otherwise." },
      },
    },
    call: (args) => {
      const parts = [_arg(args?.team) && `"${_arg(args.team)}"`, _arg(args?.versus) && `versus: "${_arg(args.versus)}"`, _arg(args?.game) && `game: ${_arg(args.game)}`].filter(Boolean);
      return `esports_matches(${parts.join(", ")})`;
    },
    available: () => ready?.() === true,
    run: async (args, ctx) => {
      const locale = ctx?.locale;
      const name = _arg(args?.team);
      const asked = _arg(args?.game);
      const id = _gameOf(asked);
      const tz = zone();
      if (asked && !id) {
        return { text: `PandaScore data here covers ${GAME_LIST}; "${asked}" is not one of them.`, summary: _say(slot, "ai.unknownGame", { game: asked }, locale) };
      }
      if (!name) {
        if (!id) return { text: `Give a team or a game (${GAME_LIST}).`, summary: _say(slot, "ai.noTeam", {}, locale) };
        return _gameResult(slot, id, await game(id), tz, locale);
      }
      const versus = _arg(args?.versus);
      const found = await team(name, { versus, game: id, now: ctx?.now ?? Date.now() });
      if (!found) return { text: `PandaScore has no ${id ? `${GAMES[id].full} ` : ""}esports team called "${name}".`, summary: _say(slot, "ai.notFound", { team: name }, locale) };
      return _teamResult(slot, found, tz, locale, versus);
    },
  },
];
