import { pages } from "./sportsdb.js";

const NS = "trankil-score-slot";
const MAX_NAME = 60;
const MAX_LIST = 5;
const WANTS = ["auto", "live", "next", "last"];
const STATUS_WORDS = { live: "live now", ht: "half-time", ft: "full time", off: "postponed or cancelled", ns: "not started" };
const STATUS_KEYS = { ht: "halftime", ft: "fulltime", off: "postponed" };
const HEADINGS = { live: "Live now", ht: "Live now", ns: "Next match", ft: "Latest result", off: "Postponed match" };

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const text = slot.t?.(full, vars, locale);
  return typeof text === "string" && text !== full ? text : "";
};

const _name = (value) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_NAME);

const _when = (ts, tz, locale = "en-GB") =>
  ts
    ? new Intl.DateTimeFormat(locale, { timeZone: tz, weekday: "short", day: "numeric", month: "short", year: locale === "en-GB" ? "numeric" : undefined, hour: "2-digit", minute: "2-digit" }).format(ts)
    : "";

const _score = (e) => `${e.home.score ?? 0} – ${e.away.score ?? 0}`;

const STAGE_NAMES = { quarter: "quarter-final", semi: "semi-final", playoff: "play-off", final: "final" };

const _where = (e) => [e.league, e.round ? `round ${e.round}` : STAGE_NAMES[e.stage] || ""].filter(Boolean).join(", ");

const _line = (e, tz) => {
  const when = _when(e.ts, tz) || "date unknown";
  const where = _where(e);
  if (e.status === "ns") return `${e.home.name} vs ${e.away.name}, ${when}${where ? ` (${where})` : ""}`;
  const minute = e.status === "live" && e.minute ? ` (${e.minute}')` : "";
  const score = e.status === "off" ? "" : ` ${_score(e)}`;
  return `${e.home.name}${score} ${e.away.name}, ${STATUS_WORDS[e.status]}${minute}, ${when}${where ? ` (${where})` : ""}`;
};

const _goal = (g, e) => {
  const kind = g.kind === "own" ? ", own goal" : g.kind === "pen" ? ", penalty" : "";
  return `${g.minute ? `${g.minute}' ` : ""}${g.player} (${e[g.side].name}${kind})`;
};

const _text = (found, tz) => {
  const { team, event, last, next, goals, table } = found;
  const lines = [`${team.name}${team.sport ? ` (${team.sport})` : ""}, from TheSportsDB. Times are in ${tz}.`, `${HEADINGS[event.status]}: ${_line(event, tz)}`];
  if (goals.length) lines.push(`Goals in ${event.home.name} vs ${event.away.name}: ${goals.map((g) => _goal(g, event)).join("; ")}`);
  if (last.length) lines.push(`Latest results:\n${last.slice(0, MAX_LIST).map((e) => `- ${_line(e, tz)}`).join("\n")}`);
  if (next.length) lines.push(`Next matches:\n${next.slice(0, MAX_LIST).map((e) => `- ${_line(e, tz)}`).join("\n")}`);
  if (table.length) lines.push(`Table${event?.league ? ` (${event.league}${event.season ? ` ${event.season}` : ""})` : ""}: ${table.map((r) => `${r.rank}. ${r.name} ${r.points} pts (${r.played} played)`).join("; ")}`);
  return lines.join("\n");
};

const _status = (slot, e, locale) => {
  if (e.status === "live") return e.minute ? _say(slot, "live", { minute: e.minute }, locale) : _say(slot, "liveNow", {}, locale);
  return _say(slot, STATUS_KEYS[e.status], {}, locale);
};

const _summary = (slot, e, tz, locale) => {
  const match = _say(slot, "label", { home: e.home.name, away: e.away.name }, locale);
  if (e.status === "ns") return _say(slot, "ai.upcoming", { match, when: _when(e.ts, tz, locale) || _say(slot, "upcoming", {}, locale) }, locale);
  if (e.status === "off") return _say(slot, "ai.upcoming", { match, when: _say(slot, "postponed", {}, locale) }, locale);
  return _say(slot, "ai.score", { home: e.home.name, score: _score(e), away: e.away.name, status: _status(slot, e, locale) }, locale);
};

const _sources = (found) => {
  const { team, event, table } = found;
  const list = [];
  if (event) list.push({ title: `${event.home.name} vs ${event.away.name}`, url: pages.event(event.id), snippet: [event.league, event.season].filter(Boolean).join(" "), name: "TheSportsDB" });
  if (event?.leagueId && table.length) list.push({ title: `${event.league} table`, url: pages.league(event.leagueId), snippet: "", name: "TheSportsDB" });
  list.push({ title: team.name, url: pages.team(team.id), snippet: [team.sport].filter(Boolean).join(""), name: "TheSportsDB" });
  return list;
};

export const toolsFor = (slot, { ready, zone, match } = {}) => [
  {
    name: "sports_match",
    group: "sports",
    use: "a sports team's live score, latest results, next fixtures and league table",
    description:
      "A sports team's live match, latest results, next fixtures (with kick-off times), the goals of the most relevant match and the league table around the team, from TheSportsDB. Football, rugby, basketball and other team sports. Give versus to only see matches against that opponent.",
    parameters: {
      type: "object",
      properties: {
        team: { type: "string", description: "The team, like Arsenal, PSG, Olympique Lyonnais or Los Angeles Lakers." },
        versus: { type: "string", description: "Optional opponent, to only keep their matches against each other." },
        which: { type: "string", enum: WANTS, description: "Which match matters most: live, next, last, or auto (live, else one starting soon, else the latest result)." },
      },
      required: ["team"],
    },
    call: (args) => {
      const team = _name(args?.team);
      const versus = _name(args?.versus);
      return `sports_match("${team}"${versus ? `, versus: "${versus}"` : ""})`;
    },
    available: () => ready?.() === true,
    run: async (args, ctx) => {
      const locale = ctx?.locale;
      const team = _name(args?.team);
      if (!team) return { text: "No team was given: ask which team.", summary: _say(slot, "ai.notFound", { team: "?" }, locale) };
      const which = WANTS.includes(args?.which) ? args.which : "auto";
      const want = which === "next" || which === "last" ? which : "";
      const found = await match(team, { versus: _name(args?.versus), want, now: ctx?.now ?? Date.now() });
      if (!found) return { text: `TheSportsDB has no team called "${team}".`, summary: _say(slot, "ai.notFound", { team }, locale) };
      const tz = zone();
      if (!found.event) {
        return {
          text: `${found.team.name}: TheSportsDB lists no recent or upcoming match${args?.versus ? ` against ${_name(args.versus)}` : ""}.`,
          summary: _say(slot, "ai.noMatch", { team: found.team.name }, locale),
          sources: _sources(found),
        };
      }
      return { text: _text(found, tz), summary: _summary(slot, found.event, tz, locale), sources: _sources(found) };
    },
  },
];
