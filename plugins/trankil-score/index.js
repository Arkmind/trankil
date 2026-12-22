import { SLOT_POSITIONS, esc, fold, localize, makeT, offerAiTools, proxyImage, queryLocale, source, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { ALIASES, parseScoreQuery, words } from "./lib/query.js";
import {
  firstList,
  getJson,
  goals,
  initials,
  normalizeEvent,
  pages,
  pickTeam,
  searchTerm,
  tableSlice,
  v1,
  v2Live,
} from "./lib/sportsdb.js";

const NS = "trankil-score-slot";
const KIND = "score";
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const TEAM_TTL_MS = 24 * HOUR_MS;
const NO_TEAM_TTL_MS = 6 * HOUR_MS;
const EVENTS_TTL_MS = 5 * MINUTE_MS;
const LIVE_TTL_MS = MINUTE_MS;
const DONE_TTL_MS = 24 * HOUR_MS;
const TABLE_TTL_MS = HOUR_MS;
const UPCOMING_MS = 18 * HOUR_MS;
const MAX_GOALS = 10;
const IMAGE_FILE = /\.(?:png|jpe?g|webp)$/i;
const AI_TABLE_ROWS = 5;

let _apiKey = "";
let _timeZone = "";
let _cache = null;
let _fetch = null;

const _validZone = (tz) => {
  if (!tz) return "";
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return "";
  }
};

const _zone = () => _timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

const _cached = async (key, ttl, load) => {
  const hit = await _cache?.get(key);
  if (hit) return hit;
  const value = await load();
  await _cache?.set(key, value, typeof ttl === "function" ? ttl(value) : ttl);
  return value;
};

const _team = (doFetch, search) =>
  _cached(
    `team:${words(search).join(" ")}`,
    (v) => (v.none ? NO_TEAM_TTL_MS : TEAM_TTL_MS),
    async () => {
      const data = await getJson(doFetch, v1(_apiKey, "searchteams.php", { t: searchTerm(search) }));
      return pickTeam(data?.teams, search) || { none: true };
    },
  );

const _list = (doFetch, team, path, order) =>
  _cached(`${path}:${team.id}`, EVENTS_TTL_MS, async () => {
    const data = await getJson(doFetch, v1(_apiKey, path, { id: team.id }));
    return firstList(data)
      .map(normalizeEvent)
      .filter(Boolean)
      .sort((a, b) => order * ((a.ts ?? 0) - (b.ts ?? 0)));
  });

const _live = async (doFetch, team) => {
  if (!team.leagueId) return null;
  const list = await _cached(`live:${team.leagueId}`, LIVE_TTL_MS, () =>
    getJson(doFetch, v2Live(team.leagueId), { "X-API-KEY": _apiKey })
      .then(firstList)
      .catch((err) => {
        console.debug(`[${NS}] livescore: ${err?.message || err}`);
        return [];
      }),
  );
  const entry = list.find((e) => String(e?.idHomeTeam) === team.id || String(e?.idAwayTeam) === team.id);
  return entry ? normalizeEvent(entry) : null;
};

const _events = (doFetch, team, soft) => {
  const keep = (promise) => (soft ? promise.catch(() => []) : promise);
  return Promise.all([
    keep(_list(doFetch, team, "eventslast.php", -1)),
    keep(_list(doFetch, team, "eventsnext.php", 1)),
    _live(doFetch, team).catch(() => null),
  ]);
};

const _merge = (live, known) => {
  const base = known.find((e) => e.id === live.id);
  if (!base) return live;
  return {
    ...base,
    status: live.status,
    minute: live.minute,
    home: { ...base.home, score: live.home.score ?? base.home.score },
    away: { ...base.away, score: live.away.score ?? base.away.score },
  };
};

export const pickEvent = (last, next, live, now = Date.now(), want = "") => {
  if (live) return _merge(live, [...last, ...next]);
  const recent = last[0];
  const coming = next[0];
  const playing = [coming, recent].find((e) => e && (e.status === "live" || e.status === "ht"));
  if (playing) return playing;
  if (want === "next") return coming || recent || null;
  if (want === "last") return recent || coming || null;
  if (coming?.ts && coming.ts - now < UPCOMING_MS) return coming;
  return recent || coming || null;
};

const _covers = (name, search) => {
  const want = words(search);
  const have = words(name);
  return want.length > 0 && want.every((w) => have.some((h) => h.startsWith(w)));
};

const _against = (versus, team) => (event) =>
  Boolean(event) && [event.home, event.away].some((side) => side.id !== team.id && _covers(side.name, versus));

const _pickTeam = async (doFetch, parsed) => {
  const team = await _team(doFetch, parsed.search);
  if (!team.none || !parsed.guess) return { team, versus: parsed.versus };
  return { team: await _team(doFetch, parsed.guess.search), versus: parsed.guess.versus };
};

const _timeline = async (doFetch, event) => {
  if (event.status === "ns" || event.status === "off") return [];
  const ttl = event.status === "ft" ? DONE_TTL_MS : LIVE_TTL_MS;
  const data = await _cached(`timeline:${event.id}:${event.status}`, ttl, () =>
    getJson(doFetch, v1(_apiKey, "lookuptimeline.php", { id: event.id })),
  );
  return goals(firstList(data), event);
};

const _table = async (doFetch, event, team, size = 3) => {
  if (!event.leagueId || !event.season) return [];
  const data = await _cached(`table:${event.leagueId}:${event.season}`, TABLE_TTL_MS, () =>
    getJson(doFetch, v1(_apiKey, "lookuptable.php", { l: event.leagueId, s: event.season })),
  );
  return tableSlice(firstList(data), team.id, size);
};

const _short = (team, side) => (side.id === team.id ? team.short : initials(side.name));

const _crest = (context, team, side) => {
  const badge = side.badge && IMAGE_FILE.test(side.badge) ? `${side.badge}/small` : side.badge;
  const src = proxyImage(context, badge);
  const colors =
    side.id === team.id && team.colors[0] ? ` style="--tk-sc-bg:${team.colors[0]};--tk-sc-fg:${team.colors[1] || "#ffffff"}"` : "";
  const inner = src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">` : esc(_short(team, side));
  return `<span class="tk-sc-crest${src ? " tk-sc-img" : ""}"${colors} aria-hidden="true">${inner}</span>`;
};

const _dayKey = (ms, tz) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);

const _tag = (tr, event, locale, tz, now) => {
  if (event.status === "live") {
    const text = event.minute ? tr("live", { minute: event.minute }, locale) : tKey(NS, "liveNow");
    return `<span class="tk-tag tk-warm">${text}</span>`;
  }
  if (event.status === "ht") return `<span class="tk-tag tk-warm">${tKey(NS, "halftime")}</span>`;
  if (event.status === "ft") return `<span class="tk-tag">${tKey(NS, "fulltime")}</span>`;
  if (event.status === "off") return `<span class="tk-tag tk-warm">${tKey(NS, "postponed")}</span>`;
  if (!event.ts) return `<span class="tk-tag">${tKey(NS, "upcoming")}</span>`;
  const day =
    _dayKey(event.ts, tz) === _dayKey(now, tz)
      ? tKey(NS, "today")
      : esc(new Intl.DateTimeFormat(locale, { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(event.ts));
  return `<span class="tk-tag">${day}</span>`;
};

const _middle = (event, locale, tz) => {
  if (event.status === "ns") {
    return event.ts ? esc(new Intl.DateTimeFormat(locale, { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(event.ts)) : "–";
  }
  if (event.status === "off") return "–";
  return `${event.home.score ?? 0} – ${event.away.score ?? 0}`;
};

const _goalText = (tr, goal, label, locale) => {
  if (goal.kind === "own") return tr("ownGoal", { player: goal.player, team: label }, locale);
  if (goal.kind === "pen") return tr("penalty", { player: goal.player, team: label }, locale);
  return tr("goal", { player: goal.player, team: label }, locale);
};

const _goals = (tr, team, event, list, locale) => {
  if (!list.length) return "";
  const items = list
    .slice(0, MAX_GOALS)
    .map((g) => {
      const minute = g.minute ? `${esc(g.minute)}′` : "";
      return `<li class="tk-row"><span class="tk-mono tk-sc-min">${minute}</span><span>${_goalText(tr, g, _short(team, event[g.side]), locale)}</span></li>`;
    })
    .join("");
  return `<ol class="tk-sc-goals">${items}</ol>`;
};

const _tableHtml = (team, rows, locale) => {
  if (!rows.length) return "";
  const n = (v) => (Number.isFinite(v) ? esc(new Intl.NumberFormat(locale).format(v)) : "");
  const body = rows
    .map(
      (r) =>
        `<tr${r.id === team.id ? ' class="tk-sc-us"' : ""}><td>${n(r.rank)}</td><th scope="row">${esc(r.name)}</th><td class="tk-num">${n(r.played)}</td><td class="tk-num tk-sc-pts">${n(r.points)}</td></tr>`,
    )
    .join("");
  return `<table class="tk-t tk-sc-table"><thead><tr><th scope="col" class="tk-sc-rank">#</th><th scope="col">${tKey(NS, "team")}</th><th scope="col" class="tk-num">${tKey(NS, "played")}</th><th scope="col" class="tk-num">${tKey(NS, "points")}</th></tr></thead><tbody>${body}</tbody></table>`;
};

const _render = (slot, context, team, event, goalList, rows, locale) => {
  const tr = makeT(slot, NS);
  const tz = _zone();
  const now = Date.now();
  const round = event.round
    ? tr(/soccer/i.test(event.sport || team.sport) ? "matchday" : "round", { n: event.round }, locale)
    : event.stage
      ? tKey(NS, `stage.${event.stage}`)
      : "";
  const meta = [esc(event.league), round].filter(Boolean).join(" · ");
  const side = (s) =>
    `<div class="tk-sc-side">${_crest(context, team, s)}<div class="tk-sc-name${s.id === team.id ? " tk-sc-us" : ""}">${esc(s.name)}</div></div>`;
  const body = `<div class="tk-row tk-sc-head">${_tag(tr, event, locale, tz, now)}<span class="tk-m">${meta}</span></div>
<div class="tk-sc-board">${side(event.home)}<div class="tk-big tk-sc-score">${_middle(event, locale, tz)}</div>${side(event.away)}</div>
${_goals(tr, team, event, goalList, locale)}${_tableHtml(team, rows, locale)}`;
  return widget({
    kind: KIND,
    label: tr("label", { home: event.home.name, away: event.away.name }, locale),
    data: { status: event.status },
    body,
    src: source({
      names: ["TheSportsDB"],
      action: tKey(NS, rows.length ? "fullTable" : "matchPage"),
      href: rows.length ? pages.league(event.leagueId) : pages.event(event.id),
    }),
  });
};

const _aiMatch = async (search, { versus = "", want = "", now = Date.now() } = {}) => {
  const team = await _team(_fetch, ALIASES[fold(search)] || search);
  if (team.none) return null;
  const [allLast, allNext, rawLive] = await _events(_fetch, team, false);
  const only = versus ? _against(ALIASES[fold(versus)] || versus, team) : () => true;
  const last = allLast.filter(only);
  const next = allNext.filter(only);
  const live = only(rawLive) ? rawLive : null;
  const event = pickEvent(last, next, live, now, want);
  if (!event) return { team, last, next, live, event: null, goals: [], table: [] };
  const [goalList, table] = await Promise.all([
    _timeline(_fetch, event).catch(() => []),
    _table(_fetch, event, team, AI_TABLE_ROWS).catch(() => []),
  ]);
  return { team, last, next, live, event, goals: goalList, table };
};

export const slot = {
  name: "Trankil · Score",
  description: "A team's live, latest or next match from TheSportsDB: score, goals and a slice of the league table.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  settingsSchema: [
    {
      key: "apiKey",
      label: "TheSportsDB API key",
      type: "password",
      secret: true,
      description:
        "Your TheSportsDB Premium key (shown on your profile once subscribed). The shared free key (123) only lists a team's last home game and the top five of a table, so the card stays hidden until a key is set. Live minutes come from the v2 livescore feed included with Premium.",
    },
    {
      key: "timeZone",
      label: "Time zone",
      type: "text",
      placeholder: "Europe/Paris",
      description: "Time zone for kick-off times, as an IANA name. Defaults to the server's time zone.",
    },
  ],

  configure(settings = {}) {
    _apiKey = String(settings.apiKey ?? "").trim();
    _timeZone = _validZone(String(settings.timeZone ?? "").trim());
  },

  init(ctx) {
    _cache = ctx.useCache?.(`ext:${ctx.pluginId || "trankil-score"}:sportsdb`, EVENTS_TTL_MS) ?? null;
    _fetch = ctx.fetch;
    offerAiTools(slot, { tools: toolsFor(slot, { ready: () => Boolean(_apiKey), zone: _zone, match: _aiMatch }) });
  },

  trigger(query) {
    return Boolean(_apiKey) && parseScoreQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseScoreQuery(query);
    if (!parsed || !_apiKey) return { html: "" };
    const doFetch = context?.fetch;
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      const { team, versus } = await _pickTeam(doFetch, parsed);
      if (team.none) return { html: "" };
      const [last, next, live] = await _events(doFetch, team, true);
      const only = versus ? _against(versus, team) : () => true;
      const event = pickEvent(last.filter(only), next.filter(only), only(live) ? live : null, Date.now(), parsed.want);
      if (!event) return { html: "" };
      const [goalList, rows] = await Promise.all([
        _timeline(doFetch, event).catch(() => []),
        _table(doFetch, event, team).catch(() => []),
      ]);
      return { html: localize(this, _render(this, context, team, event, goalList, rows, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
