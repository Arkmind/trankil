import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, callRoute, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale } from "../helpers.js";
import {
  BRACKET,
  CS2_MAPS_WIKITEXT,
  CS_LIVE,
  CS_NEXT,
  CS_PAST,
  DOTA_LIVE,
  FULL_VITALITY,
  HOUR,
  INDEX,
  LOL_LIVE,
  RL_LIVE,
  STANDINGS,
  TEAMS,
  VALORANT_MAPS_WIKITEXT,
  VAL_FINAL,
  ZYWOO,
  psMatch,
  psTeam,
  wikiReply,
} from "./esports-fixtures.js";

const { slot, mod, routes, bank } = await loadPlugin("trankil-esports");
const { parseQuery } = await import("../../plugins/trankil-esports/lib/query.js");
const { parseMapPool } = await import("../../plugins/trankil-esports/lib/liquipedia.js");
const { refreshIndex } = await import("../../plugins/trankil-esports/lib/names.js");
const { bracketColumns } = await import("../../plugins/trankil-esports/widgets/bracket.js");
const { normalizeBracket, normalizeMatch } = await import("../../plugins/trankil-esports/lib/pandascore.js");

const en = await readLocale("trankil-esports", "en");
const fr = await readLocale("trankil-esports", "fr");
const NOPE = async () => {
  throw new Error("offline");
};

slot.configure({ apiKey: "test-key", timeZone: "UTC" });

const PS = (path) => new RegExp(`^https://api\\.pandascore\\.co${path.replace(/[[\]]/g, (c) => (c === "[" ? "%5B" : "%5D"))}`);

const teamRoutes = (id, prefix, { live = [], next = [], last = [] } = {}) => [
  [PS(`/${prefix}/matches/upcoming\\?filter[opponent_id]=${id}&`), next],
  [PS(`/${prefix}/matches/past\\?filter[opponent_id]=${id}&`), last],
  [PS(`/${prefix}/matches/running\\?per_page=100`), live],
];

const LIVE_SUPPORT = {
  cs2: { kind: "rounds", exact: true, delayMs: 0, sources: ["GRID Open Access"], reason: null },
  valorant: { kind: "rounds", exact: true, delayMs: 300000, sources: ["Riot Games Open Access, powered by GRID"], reason: null },
  lol: { kind: "killfeed", exact: false, delayMs: 60000, sources: ["lolesports"], reason: null },
  dota2: { kind: "stats", exact: true, delayMs: 0, sources: ["OpenDota"], reason: "needs-key" },
  rl: { kind: "none", exact: false, delayMs: 0, sources: ["Rocket League Stats API"], reason: "local-only" },
};

const CS_DETAIL = {
  game: "cs2",
  exact: true,
  delayMs: 0,
  sources: ["GRID Open Access"],
  href: "https://grid.gg/open-access/",
  clock: "1:12",
  gameNumber: 2,
  map: "Mirage",
  side: ["CT", "T"],
  alive: [3, 2],
  score: [8, 11],
  stats: null,
  rounds: [
    { n: 19, winner: 1, how: "defuse", firstKill: "donk", multi: "3K", clutch: null },
    { n: 18, winner: 0, how: "elimination", firstKill: "ZywOo", multi: null, clutch: "1v2" },
  ],
  feed: [],
};

const LOL_DETAIL = {
  game: "lol",
  exact: false,
  delayMs: 60000,
  sources: ["lolesports"],
  href: "https://lolesports.com/live/worlds",
  clock: "24:10",
  gameNumber: 3,
  map: null,
  side: ["blue", "red"],
  alive: [5, 4],
  score: [9, 5],
  stats: { gold: [45200, 42800], kills: [9, 5], towers: [5, 2], dragons: [2, 1], barons: [0, 0], inhibitors: [0, 0], dragonTypes: [["infernal", "ocean"], ["cloud"]], netWorthLead: 2400 },
  rounds: [],
  feed: [
    { t: "24:02", kind: "kill", team: 0, killer: "Ahri", victim: "Jinx", assists: ["Vi", "Thresh"], weapon: null, headshot: false },
    { t: "23:40", kind: "objective", team: 0, what: "dragon", detail: "infernal", count: 2 },
    { t: null, kind: "kill", team: 1, killer: "Orianna", victim: "Kai'Sa", assists: ["Sejuani"], weapon: null, headshot: false },
    { t: "21:30", kind: "objective", team: 0, what: "tower", detail: null, count: null },
  ],
};

const DOTA_DETAIL = {
  game: "dota2",
  exact: true,
  delayMs: 900000,
  sources: ["OpenDota"],
  href: "https://www.opendota.com/matches/1",
  clock: "31:20",
  gameNumber: null,
  map: null,
  side: ["radiant", "dire"],
  alive: [null, null],
  score: [18, 12],
  stats: { gold: null, kills: [18, 12], towers: null, dragons: null, barons: null, netWorthLead: 5400 },
  rounds: [],
  feed: [],
};

const fakeLive = (details = {}) => ({
  feedSupport: (game) => LIVE_SUPPORT[game],
  liveDetail: async (deps, match) => {
    expect(typeof deps.fetch).toBe("function");
    expect(Object.keys(deps.keys).sort()).toEqual(["grid", "riot", "steam"]);
    expect(match.teams.length).toBe(2);
    return details[match.game] ?? null;
  },
});

const setup = (routes = []) => {
  const fetch = fakeFetch(routes);
  slot.init(fakePluginContext({ fetch }));
  return { fetch, context: fakeContext({ fetch }) };
};

const run = async (query, routes = [], { locale = "en-US" } = {}) => {
  const { fetch } = setup(routes);
  const out = await slot.execute(query, fakeContext({ fetch, locale }));
  return { html: out.html, fetch };
};

beforeEach(() => {
  slot.t = makeTranslate(bank);
  mod._setIndex(INDEX);
  mod._setLive(fakeLive({ cs2: CS_DETAIL, lol: LOL_DETAIL, dota2: DOTA_DETAIL }));
});

afterAll(() => {
  mod._setLive(undefined);
});

describe("trankil-esports triggers", () => {
  test("stays hidden without a PandaScore key", () => {
    slot.init(fakePluginContext({ fetch: NOPE }));
    slot.configure({ apiKey: "" });
    expect(slot.trigger("esports today")).toBe(false);
    expect(slot.trigger("my teams")).toBe(false);
    slot.configure({ apiKey: "test-key", timeZone: "UTC" });
    mod._setIndex(INDEX);
    expect(slot.trigger("esports today")).toBe(true);
  });

  const cases = [
    ["esports today", "today", "en"],
    ["Esports matches today", "today", "en"],
    ["today's esports matches", "today", "en"],
    ["esport schedule", "today", "en"],
    ["cs2 matches today", "today", "en"],
    ["dota 2 matches tomorrow", "today", "en"],
    ["matchs esport aujourd'hui", "today", "fr"],
    ["matchs e-sport du jour", "today", "fr"],
    ["quels matchs esport ce soir", "today", "fr"],
    ["my teams", "follow", "en"],
    ["mes équipes", "follow", "fr"],
    ["mes equipes", "follow", "fr"],
    ["mode sans spoiler", "follow", "fr"],
    ["cs2 map pool", "maps", "en"],
    ["valorant map pool", "maps", "en"],
    ["pool de maps cs2", "maps", "fr"],
    ["active duty maps", "maps", "en"],
    ["team vitality", "team", ""],
    ["Team Vitality", "team", ""],
    ["fnatic", "team", ""],
    ["roster vitality", "team", ""],
    ["équipe karmine corp", "team", "fr"],
    ["vitality score", "match", ""],
    ["score de vitality", "match", "fr"],
    ["Score de Vitality ?", "match", "fr"],
    ["résultat karmine corp", "match", "fr"],
    ["resultat karmine corp", "match", "fr"],
    ["match kc ce soir", "match", "fr"],
    ["prochain match de vitality", "match", "fr"],
    ["vitality next match", "match", "en"],
    ["vitality vs spirit", "match", ""],
    ["vitality spirit", "match", ""],
    ["qui a gagné vitality contre spirit", "match", "fr"],
    ["c'est quand le match de kc", "match", "fr"],
    ["vitality killfeed", "feed", ""],
    ["killfeed de vitality", "feed", "fr"],
    ["vitality rounds", "feed", "en"],
    ["manches de vitality", "feed", "fr"],
    ["zywoo cs2", "player", ""],
    ["joueur zywoo", "player", "fr"],
    ["zywoo stats", "player", ""],
    ["iem katowice bracket", "bracket", ""],
    ["tableau des playoffs iem katowice", "bracket", "fr"],
    ["worlds bracket", "bracket", ""],
    ["vct masters santiago group b", "groups", "en"],
    ["classement du groupe a vct masters santiago", "groups", "fr"],
    ["where to watch iem katowice", "watch", "en"],
    ["où regarder les worlds", "watch", "fr"],
    ["ou regarder les worlds", "watch", "fr"],
    ["where to watch vitality", "watch", "en"],
  ];

  for (const [query, view, lang] of cases) {
    test(`"${query}" opens the ${view} card`, () => {
      expect(slot.trigger(query)).toBe(true);
      const parsed = parseQuery(query);
      expect(parsed.view).toBe(view);
      expect(parsed.lang).toBe(lang);
    });
  }

  const negatives = [
    "", "esports", "esport", "cs2", "valorant", "lol", "dota 2", "match", "score", "today's matches", "match today",
    "liquid", "heroic", "team building", "vitality", "falcons", "tundra", "kc", "g2", "team", "kills", "killfeed",
    "rounds", "bracket", "group a", "brackets", "maps", "google maps", "lol maps", "flamengo", "flamengo score",
    "score de flamengo", "where to watch the office", "watch dogs", "esports betting", "esport definition",
    "map pool", "my team", "teams", "ligue 1 score", "psg score", "liquid soap", "heroic fantasy",
    "a".repeat(90),
  ];
  for (const query of negatives) {
    test(`"${query.slice(0, 30)}" does not trigger`, () => {
      expect(slot.trigger(query)).toBe(false);
    });
  }

  test("a football club that runs an esports team needs a game in the query", () => {
    expect(parseQuery("flamengo lol")?.view).toBe("team");
    expect(slot.trigger("flamengo")).toBe(false);
  });

  test("today keeps the game and the day", () => {
    expect(parseQuery("cs2 matches today")).toMatchObject({ view: "today", game: "cs2", day: "today" });
    expect(parseQuery("matchs esport demain")).toMatchObject({ view: "today", day: "tomorrow", lang: "fr" });
  });

  test("groups keep the letter and match keywords set what the card looks for", () => {
    expect(parseQuery("vct masters santiago group b").group).toBe("b");
    expect(parseQuery("résultat karmine corp").want).toBe("last");
    expect(parseQuery("prochain match de vitality").want).toBe("next");
    expect(parseQuery("vitality rounds").mode).toBe("rounds");
  });

  test("nothing but the fixed phrases triggers before the name index is loaded", () => {
    mod._setIndex({ teams: [], events: [], players: [] });
    expect(slot.trigger("team vitality")).toBe(false);
    expect(slot.trigger("esports today")).toBe(true);
    expect(slot.trigger("mes équipes")).toBe(true);
  });
});

describe("trankil-esports match card", () => {
  const csRoutes = teamRoutes(TEAMS.vitality.id, "csgo", { live: [CS_LIVE], next: [CS_NEXT], last: [CS_PAST] });

  test("a live CS2 series with the current map from the live feed", async () => {
    const { html } = await run("vitality score", csRoutes);
    expect(html).toContain('data-tk="esports"');
    expect(html).toContain('data-view="match"');
    expect(html).toContain('data-live="1"');
    expect(html).toContain(`data-id="${CS_LIVE.id}"`);
    expect(html).toContain("Team Vitality");
    expect(html).toContain("Team Spirit");
    expect(html).toContain("IEM Katowice 2027 · Semifinal · Bo3");
    expect(html).toContain("1 – 0");
    expect(html).toContain("Map 1");
    expect(html).toContain('Mirage<span class="tk-es-sp"> · round 20</span> · VIT on CT');
    expect(html).toContain("8 – 11");
    expect(html).toContain("if needed");
    expect(html).toContain('href="https://www.twitch.tv/eslcs"');
    expect(html).toContain("Watch live");
    expect(html).toContain("?q=Team%20Vitality%20vs%20Team%20Spirit%20rounds");
    expect(html).toContain("/api/proxy/image?url=");
    expect(html).toContain("PandaScore · GRID Open Access");
    expect(html).toContain("tk-es-sp");
    expect(html).toContain("data-es-reveal");
    expect(html).toContain("Updated just now");
    expect(html).not.toContain("{{ t:");
  });

  test("a finished Valorant Bo5 shows the maps as tiles and links the VOD", async () => {
    const { html } = await run("karmine corp vs team bds", teamRoutes(TEAMS.kcval.id, "valorant", { last: [VAL_FINAL] }));
    expect(html).toContain("Final");
    expect(html).toContain("3 – 2");
    expect(html).toContain("tk-es-gtiles");
    expect(html).toContain("Map 5");
    expect(html).toContain("tk-es-won");
    expect(html).toContain("Watch VOD");
    expect(html).toContain("https://www.twitch.tv/eslcs/videos?filter=archives");
    expect(html).not.toContain('data-live="1"');
  });

  test("a live LoL game shows the gold lead and the objective grid", async () => {
    const { html } = await run("karmine corp vs g2 esports", teamRoutes(TEAMS.kc.id, "lol", { live: [LOL_LIVE] }));
    expect(html).toContain("Game 3 · 24:10");
    expect(html).toContain("Gold lead");
    expect(html).toContain("KC +2.4K");
    expect(html).toContain("Towers");
    expect(html).toContain("Inhibitors");
    expect(html).toContain("5 – 2");
    expect(html).toContain("Infernal Drake, Ocean Drake");
    expect(html).toContain("?q=Karmine%20Corp%20vs%20G2%20Esports%20killfeed");
    expect(html).toContain("lolesports");
  });

  test("the next match when the team plays soon, the last result when asked for it", async () => {
    const quiet = teamRoutes(TEAMS.vitality.id, "csgo", { next: [CS_NEXT], last: [CS_PAST] });
    const soon = await run("vitality score", quiet);
    expect(soon.html).toContain("Team Falcons");
    expect(soon.html).toContain("<time");
    expect(soon.html).toContain("Grand final · Bo5");
    const last = await run("vitality result", quiet);
    expect(last.html).toContain("Team Liquid");
    expect(last.html).toContain("2 – 1");
  });

  test("a French query on an English page answers in French", async () => {
    slot.t = makeLocaleTranslate({ en, fr });
    const { html } = await run("score de vitality", csRoutes);
    expect(html).toContain("Regarder en direct");
    expect(html).toContain("Le mode sans spoiler est activé.");
    expect(html).toContain('data-locale="fr-FR"');
    expect(html).toContain("BO3");
    expect(html).not.toContain("Watch live");
  });

  test("returns nothing when PandaScore fails or the team has no match", async () => {
    expect((await run("vitality score", [[/pandascore/, () => new Response("{}", { status: 500 })]])).html).toBe("");
    expect((await run("vitality score", teamRoutes(TEAMS.vitality.id, "csgo"))).html).toBe("");
    const { fetch } = setup([]);
    expect((await slot.execute("vitality score", fakeContext({ fetch: NOPE }))).html).toBe("");
    expect(fetch.calls.length).toBe(0);
  });

  test("the card still renders when the live layer is missing", async () => {
    mod._setLive(false);
    const { html } = await run("vitality score", csRoutes);
    expect(html).toContain("1 – 0");
    expect(html).not.toContain("Mirage");
    expect(html).not.toContain("rounds");
  });
});

describe("trankil-esports feed card", () => {
  test("CS2 rounds from GRID", async () => {
    const { html } = await run("vitality rounds", teamRoutes(TEAMS.vitality.id, "csgo", { live: [CS_LIVE] }));
    expect(html).toContain('data-view="feed"');
    expect(html).toContain('data-mode="rounds"');
    expect(html).toContain('Mirage<span class="tk-es-sp"> · round 20</span>');
    expect(html).toContain("Real time");
    expect(html).toContain("R19");
    expect(html).toContain("Bomb defused · first blood donk");
    expect(html).toContain("3K");
    expect(html).toContain("Clutch 1v2");
    expect(html).toContain("3 alive");
    expect(html).toContain("This feed sends rounds, not single kills.");
    expect(html).not.toContain("Close, not exact");
  });

  test("LoL killfeed with assists, objectives, a missing time and the not-exact note", async () => {
    const { html } = await run("kc killfeed", [
      ...teamRoutes(TEAMS.kc.id, "lol", { live: [LOL_LIVE] }),
      [PS("/valorant/matches/running"), []],
    ]);
    expect(html).toContain("All kills");
    expect(html).toContain('data-es-team="0"');
    expect(html).toContain("<b>Ahri</b>");
    expect(html).toContain("assists Vi, Thresh");
    expect(html).toContain("assist Sejuani");
    expect(html).toContain("Kai&#39;Sa");
    expect(html).toContain("KC took the Infernal Drake, their 2nd");
    expect(html).toContain("KC destroyed a tower");
    expect(html).toContain('<span class="tk-mono tk-es-kt"></span>');
    expect(html).toContain("Close, not exact");
    expect(html).toContain("1 min behind");
    expect(html).toContain("tk-es-legend");
  });

  test("Dota 2 without a Steam key: scoreboard and net worth, and how far behind it runs", async () => {
    const { html } = await run("tundra killfeed", teamRoutes(TEAMS.tundra.id, "dota2", { live: [DOTA_LIVE] }));
    expect(html).toContain("15 min behind");
    expect(html).toContain("Net worth lead");
    expect(html).toContain("TUN +5.4K");
    expect(html).toContain("18 – 12");
    expect(html).toContain("Radiant");
    expect(html).toContain("Steam Web API key");
    expect(html).toContain("OpenDota");
  });

  test("Dota 2 with a Steam key: hero kills, barracks and Roshan", async () => {
    const steam = {
      ...DOTA_DETAIL,
      exact: false,
      delayMs: 120000,
      sources: ["Steam Web API"],
      feed: [
        { t: "31:08", kind: "kill", team: 0, killer: "Storm Spirit", victim: "Crystal Maiden", assists: [], weapon: null, headshot: false },
        { t: "30:40", kind: "objective", team: 0, what: "other", detail: "barracks", count: 2 },
        { t: "29:10", kind: "objective", team: 1, what: "roshan", detail: null, count: null },
      ],
    };
    mod._setLive({ feedSupport: () => ({ kind: "killfeed", exact: false, delayMs: 0, sources: ["Steam Web API"], reason: null }), liveDetail: async () => steam });
    const { html } = await run("tundra killfeed", teamRoutes(TEAMS.tundra.id, "dota2", { live: [DOTA_LIVE] }));
    expect(html).toContain("<b>Storm Spirit</b>");
    expect(html).toContain("Crystal Maiden");
    expect(html).toContain("TUN destroyed barracks, their 2nd");
    expect(html).toContain("TL killed Roshan");
    expect(html).toContain("2 min behind");
    expect(html).toContain("Close, not exact");
  });

  test("Rocket League has no remote feed: the real live layer says so and the card keeps the score", async () => {
    mod._setLive(undefined);
    const { html } = await run("falcons vs furia killfeed", teamRoutes(TEAMS.falconsRl.id, "rl", { live: [RL_LIVE] }));
    expect(html).toContain('data-view="nofeed"');
    expect(html).toContain("Score only");
    expect(html).toContain("3 – 2");
    expect(html).toContain("Game 6");
    expect(html).toContain("only runs on the PC of a player or a broadcaster");
    expect(html).toContain('href="https://www.twitch.tv/rocketleague"');
  });

  test("no feed covering the match: the score-only card with the generic reason", async () => {
    mod._setLive(fakeLive({}));
    const { html } = await run("vitality killfeed", teamRoutes(TEAMS.vitality.id, "csgo", { live: [CS_LIVE] }));
    expect(html).toContain('data-view="nofeed"');
    expect(html).toContain("No live feed covers this match right now.");
  });
});

describe("trankil-esports other cards", () => {
  const dayRoutes = () => {
    const now = Date.now();
    const live = { ...CS_LIVE };
    const soon = psMatch({ id: 1700001, game: "valorant", status: "not_started", teams: [TEAMS.kcval, TEAMS.bds], begin: now + 60_000, league: { id: 1, name: "VCT", slug: "vct", url: null }, name: "Upper final: KC vs BDS" });
    const done = psMatch({ id: 1700002, game: "lol", status: "finished", teams: [TEAMS.kc, TEAMS.g2lol], scores: [2, 0], begin: now - 60_000, winner: TEAMS.kc.id, name: "Final: KC vs G2" });
    const lists = { csgo: { running: [live], upcoming: [], past: [] }, valorant: { running: [], upcoming: [soon], past: [] }, lol: { running: [], upcoming: [], past: [done] } };
    return [[/^https:\/\/api\.pandascore\.co\/(csgo|valorant|rl|lol|dota2)\/matches\/(running|upcoming|past)\?/, (href) => {
      const [, game, kind] = href.match(/\.co\/(\w+)\/matches\/(\w+)/);
      return lists[game]?.[kind] ?? [];
    }]];
  };

  test("today's matches with game chips, status tags and local times", async () => {
    const { html } = await run("esports today", dayRoutes());
    expect(html).toContain('data-view="today"');
    expect(html).toContain("Today’s matches");
    expect(html).toContain('data-es-game="all"');
    expect(html).toContain('data-es-game="cs2"');
    expect(html).toContain('data-es-game="lol"');
    expect(html).toContain('data-game="valorant"');
    expect(html).toContain("tk-es-live");
    expect(html).toContain("Final");
    expect(html).toContain("<time");
    expect(html).toContain("times in your zone");
    expect(html).toContain("?q=esports%20tomorrow");
    expect(html).toContain("?q=Team%20Vitality%20vs%20Team%20Spirit");
  });

  test("today in French, filtered on one game", async () => {
    slot.t = makeLocaleTranslate({ en, fr });
    const { html } = await run("matchs lol aujourd'hui", dayRoutes());
    expect(html).toContain("Les matchs du jour");
    expect(html).toContain('data-game="lol"');
    expect(html).toContain('hidden class="tk-row tk-es-trow"');
    expect(html).toContain("?q=matchs%20esport%20demain");
  });

  test("my teams is a shell the browser fills: no request, nothing stored on the server", async () => {
    const { html, fetch } = await run("my teams");
    expect(fetch.calls.length).toBe(0);
    expect(html).toContain('data-view="follow"');
    expect(html).toContain("Teams you follow");
    expect(html).toContain("data-es-spoil");
    expect(html).toContain('data-on="Scores hidden"');
    expect(html).toContain("stored in this browser");
    expect(html).toContain("Edit teams");
    expect(html).not.toContain("nudge");
  });

  test("the team card: form, roster, live match and the Follow button", async () => {
    const { html } = await run("team vitality", [
      [PS("/teams/3455"), FULL_VITALITY],
      ...teamRoutes(TEAMS.vitality.id, "csgo", { live: [CS_LIVE], next: [CS_NEXT], last: [CS_PAST] }),
    ]);
    expect(html).toContain('data-view="team"');
    expect(html).toContain("Team Vitality");
    expect(html).toContain("France");
    expect(html).toContain("Form");
    expect(html).toContain(">W<");
    expect(html).toContain("ZywOo");
    expect(html).toContain("apEX");
    expect(html).not.toContain("benched");
    expect(html).toContain("vs Team Spirit · Map 2");
    expect(html).toContain('data-es-follow="3455"');
    expect(html).toContain('data-on="Following"');
    expect(html).toContain("https://www.hltv.org/search?query=Team%20Vitality");
  });

  test("the player card shows what PandaScore has, nothing invented", async () => {
    const { html } = await run("zywoo cs2", [[PS("/players/17500"), ZYWOO], ...teamRoutes(TEAMS.vitality.id, "csgo", { live: [CS_LIVE] })]);
    expect(html).toContain('data-view="player"');
    expect(html).toContain("ZywOo");
    expect(html).toContain("Mathieu Herbaut");
    expect(html).toContain("Team Vitality");
    expect(html).toContain("France");
    expect(html).not.toContain("Rating");
    expect(html).not.toContain("ADR");
    expect(html).toContain("https://www.hltv.org/search?query=ZywOo");
  });

  test("the playoff bracket follows previous_matches back from the final", async () => {
    const { html } = await run("iem katowice bracket", [[PS("/tournaments/20001/brackets"), BRACKET]]);
    expect(html).toContain('data-view="bracket"');
    expect(html).toContain("Quarterfinal");
    expect(html).toContain("Semifinal");
    expect(html).toContain("Grand final");
    expect(html).toContain("tk-es-bx-live");
    expect(html).toContain("tk-es-bx-tbd");
    expect(html).toContain("tk-es-win");
    expect(html).toContain("Bracket hidden in spoiler-free mode.");
    expect(html).toContain("liquipedia.net/counterstrike/index.php?search=IEM%20Katowice%202027");
  });

  test("bracket columns keep the tree order", () => {
    const cols = bracketColumns(normalizeBracket(BRACKET, "cs2"));
    expect(cols.map((c) => c.matches.length)).toEqual([4, 2, 1]);
    expect(cols[0].matches.map((m) => m.id)).toEqual([1600001, 1600002, 1600003, 1600004]);
  });

  test("group standings with the other groups as links", async () => {
    const { html } = await run("vct masters santiago group b", [[PS("/tournaments/20211/standings"), STANDINGS]]);
    expect(html).toContain('data-view="groups"');
    expect(html).toContain("Group B");
    expect(html).toContain("W–L");
    expect(html).toContain("3–0");
    expect(html).toContain("6–1");
    expect(html).toContain("+5");
    expect(html).toContain("−5");
    expect(html).toContain("?q=VCT%20Masters%20Santiago%202027%20group%20a");
  });

  test("where to watch an event, grouped by language", async () => {
    const { html } = await run("where to watch iem katowice", [
      [PS("/matches/running\\?filter[serie_id]=9001"), [CS_LIVE]],
      [PS("/matches/upcoming\\?filter[serie_id]=9001"), [CS_NEXT]],
    ]);
    expect(html).toContain('data-view="watch"');
    expect(html).toContain("Where to watch");
    expect(html).toContain("Official broadcast");
    expect(html).toContain("Official stream");
    expect(html).toContain("Co-stream");
    expect(html).toContain("Twitch");
    expect(html).toContain("YouTube");
    expect(html).toContain('href="https://www.twitch.tv/eslcs"');
    expect(html).toContain("Official site");
  });

  test("où regarder les worlds, in French", async () => {
    slot.t = makeLocaleTranslate({ en, fr });
    const { html } = await run("où regarder les worlds", [
      [PS("/matches/running\\?filter[serie_id]=9100"), [LOL_LIVE]],
      [PS("/matches/upcoming\\?filter[serie_id]=9100"), []],
    ]);
    expect(html).toContain("Où regarder");
    expect(html).toContain("Diffusion officielle");
  });

  test("the CS2 map pool from Liquipedia's API, credited, with an identifying User-Agent", async () => {
    slot.configure({ apiKey: "test-key", timeZone: "UTC", liquipedia: "true" });
    const { html, fetch } = await run("cs2 map pool", [[/^https:\/\/liquipedia\.net\/counterstrike\/api\.php\?/, wikiReply("Portal:Maps/CS2", CS2_MAPS_WIKITEXT)]]);
    expect(html).toContain('data-view="maps"');
    expect(html).toContain("Active duty maps");
    expect(html).toContain("Dust II");
    expect(html).toContain("Nuke");
    expect(html).not.toContain("Overpass");
    expect(html).toContain("Liquipedia · CC BY-SA 3.0");
    expect(html).toContain("https://liquipedia.net/counterstrike/Portal:Maps/CS2");
    const call = fetch.calls[0];
    expect(call.url).toContain("action=query");
    expect(call.url).toContain("titles=Portal%3AMaps%2FCS2");
    expect(call.init.headers["User-Agent"]).toContain("Trankil degoog plugin");
    expect(call.init.headers["Accept-Encoding"]).toBe("gzip");
  });

  test("pool de maps valorant, in French", async () => {
    slot.configure({ apiKey: "test-key", timeZone: "UTC", liquipedia: "true" });
    slot.t = makeLocaleTranslate({ en, fr });
    const { html } = await run("pool de maps valorant", [[/^https:\/\/liquipedia\.net\/valorant\/api\.php\?/, wikiReply("Portal:Maps", VALORANT_MAPS_WIKITEXT)]]);
    expect(html).toContain("Pool de maps compétitif");
    expect(html).toContain("Summit");
    expect(html).not.toContain("Ascent");
  });

  test("map pool parsing and the Liquipedia switch", async () => {
    expect(parseMapPool("cs2", CS2_MAPS_WIKITEXT)).toEqual(["Ancient", "Anubis", "Cache", "Dust II", "Inferno", "Mirage", "Nuke"]);
    expect(parseMapPool("valorant", VALORANT_MAPS_WIKITEXT)).toEqual(["Abyss", "Bind", "Corrode", "Haven", "Lotus", "Summit", "Sunset"]);
    expect(parseMapPool("lol", CS2_MAPS_WIKITEXT)).toEqual([]);
    slot.configure({ apiKey: "test-key", timeZone: "UTC" });
    const off = await run("cs2 map pool");
    expect(off.html).toBe("");
    expect(off.fetch.calls.length).toBe(0);
    slot.configure({ apiKey: "test-key", timeZone: "UTC", liquipedia: "false" });
    const { html, fetch } = await run("cs2 map pool");
    expect(html).toBe("");
    expect(fetch.calls.length).toBe(0);
  });

  test("a failing bracket or standings request shows nothing", async () => {
    expect((await run("iem katowice bracket", [[/pandascore/, () => new Response("{}", { status: 404 })]])).html).toBe("");
    expect((await run("vct masters santiago group b", [[/pandascore/, () => new Response("[]")]])).html).toBe("");
  });
});

describe("trankil-esports routes", () => {
  test("/card validates every parameter", async () => {
    setup([]);
    for (const query of [
      { id: "abc", locale: "en-US" },
      { id: "1;2", locale: "en-US" },
      { id: "", locale: "en-US" },
      { id: "12345678901", locale: "en-US" },
      { id: "1", view: "admin", locale: "en-US" },
      { id: "1", locale: "../etc" },
      { id: "1", locale: "en-US", lang: "de" },
      { id: "1", locale: "en-US", mode: "all" },
    ]) {
      expect((await callRoute(routes, "get", "/card", query)).status).toBe(400);
    }
  });

  test("/card returns a fresh match card", async () => {
    setup([[PS("/matches\\?filter[id]=1100001"), [CS_LIVE]]]);
    const { status, body } = await callRoute(routes, "get", "/card", { id: String(CS_LIVE.id), view: "match", locale: "en-US" });
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.live).toBe(true);
    expect(body.html).toContain('data-view="match"');
    expect(body.html).toContain("8 – 11");
    expect(body.html).not.toContain("{{ t:");
  });

  test("/card passes the visitor's abort signal on and answers 502 when PandaScore fails", async () => {
    const { fetch } = setup([[/pandascore/, () => new Response("{}", { status: 503 })]]);
    const { status } = await callRoute(routes, "get", "/card", { id: "77", view: "feed", locale: "fr-FR" });
    expect(status).toBe(502);
    expect(fetch.calls[0].init.signal).toBeDefined();
  });

  test("/teams only takes a short list of numeric ids", async () => {
    setup([]);
    for (const ids of ["", "abc", "1,a", "1,,2", "-1", "1.5", Array.from({ length: 13 }, (_, i) => i + 1).join(",")]) {
      expect((await callRoute(routes, "get", "/teams", { ids, locale: "en-US" })).status).toBe(400);
    }
    expect((await callRoute(routes, "get", "/teams", { ids: "1", locale: "x" })).status).toBe(400);
  });

  test("/teams renders the followed teams with results and the next match", async () => {
    const heroicLoss = psMatch({ id: 1800000, status: "finished", teams: [TEAMS.heroic, TEAMS.liquid], scores: [0, 2], winner: TEAMS.liquid.id, begin: Date.now() - 26 * HOUR });
    setup([
      [PS("/teams\\?filter[id]=3455%2C3246"), [FULL_VITALITY, { ...TEAMS.heroic, current_videogame: { id: 3, name: "Counter-Strike", slug: "cs-go" }, players: [] }]],
      [PS("/matches/running\\?filter[opponent_id]=3455%2C3246"), [CS_LIVE]],
      [PS("/matches/upcoming\\?filter[opponent_id]=3455%2C3246"), [CS_NEXT]],
      [PS("/matches/past\\?filter[opponent_id]=3455%2C3246"), [CS_PAST, heroicLoss]],
    ]);
    const { status, body } = await callRoute(routes, "get", "/teams", { ids: "3455,3246", locale: "en-US" });
    expect(status).toBe(200);
    expect(body.count).toBe(2);
    expect(body.html).toContain('data-id="3455"');
    expect(body.html).toContain("Live now vs Team Spirit");
    expect(body.html).toContain("Lost 0–2");
    expect(body.html).toContain("Heroic");
    expect(body.html).toContain('data-es-unfollow="3246"');
    expect(body.next).toContain("Next: Team Vitality vs Team Falcons");
    expect(body.next).toContain("<time");
  });
});

describe("trankil-esports name index", () => {
  test("refreshes from PandaScore tournaments, schedules and rosters", async () => {
    const tour = {
      id: 20999,
      name: "Playoffs",
      has_bracket: true,
      tier: "s",
      begin_at: new Date(Date.now() - HOUR).toISOString(),
      end_at: new Date(Date.now() + 48 * HOUR).toISOString(),
      league: { id: 1, name: "BLAST Premier", slug: "cs-go-blast-premier", url: null },
      serie: { id: 777, full_name: "World Final 2026", name: "World Final", year: 2026 },
      serie_id: 777,
      videogame: { id: 3, name: "Counter-Strike", slug: "cs-go" },
      teams: [psTeam(555, "Natus Vincere", "NAVI", "UA")],
      matches: [],
    };
    const fetch = fakeFetch([
      [/\/csgo\/tournaments\/running\?filter%5Btier%5D=s%2Ca%2Cb/, [tour]],
      [/\/tournaments\/(running|upcoming|past)/, []],
      [/\/matches\/(upcoming|past)/, []],
      [PS("/teams\\?filter[id]=555"), [{ ...psTeam(555, "Natus Vincere", "NAVI", "UA"), current_videogame: { id: 3, name: "Counter-Strike", slug: "cs-go" }, players: [{ id: 9, name: "b1t", active: true }] }]],
    ]);
    slot.init(fakePluginContext({ fetch }));
    expect(await refreshIndex(fetch, { force: true })).toBe(true);
    expect(parseQuery("natus vincere")?.view).toBe("team");
    expect(parseQuery("navi score")?.view).toBe("match");
    expect(parseQuery("blast world final bracket")?.view).toBe("bracket");
    expect(parseQuery("b1t cs2")?.view).toBe("player");
    expect(fetch.calls.every((c) => c.init.headers.Authorization === "Bearer test-key")).toBe(true);
  });

  test("a lower-tier team answers its bare single-word name only with a keyword", () => {
    mod._setIndex({
      teams: [
        { id: 8801, name: "Sinners", acronym: "SIN", slug: "sinners", game: "cs2", tier: "c" },
        { id: 8802, name: "Party Astronauts", acronym: "PA", slug: "party-astronauts", game: "cs2", tier: "c" },
        { id: 8803, name: "Astralis", acronym: "AST", slug: "astralis", game: "cs2", tier: "a" },
      ],
      events: [],
      players: [],
    });
    expect(parseQuery("sinners")).toBe(null);
    expect(parseQuery("sinners score")?.view).toBe("match");
    expect(parseQuery("team sinners")?.view).toBe("team");
    expect(parseQuery("party astronauts")?.view).toBe("team");
    expect(parseQuery("astralis")?.view).toBe("team");
    mod._setIndex(INDEX);
  });

  test("PandaScore records normalise without throwing on gaps", () => {
    expect(normalizeMatch(null)).toBe(null);
    expect(normalizeMatch({ id: 1, videogame: { slug: "ow" } })).toBe(null);
    const tbd = normalizeMatch({ id: 2, videogame: { slug: "cs-go" }, opponents: [], status: "not_started" });
    expect(tbd.teams.length).toBe(2);
    expect(tbd.status).toBe("upcoming");
    expect(normalizeMatch(CS_LIVE).streams[0]).toEqual({ url: "https://www.twitch.tv/eslcs", lang: "en", main: true, official: true });
  });
});

const SCRIPT = await Bun.file(new URL("../../plugins/trankil-esports/script.js", import.meta.url)).text();

describe("trankil-esports script.js", () => {
  const SRC = SCRIPT;

  const boot = (stored = {}) => {
    const attrs = {};
    const listeners = {};
    const store = { ...stored };
    const root = { lang: "en", setAttribute: (k, v) => (attrs[k] = v), removeAttribute: (k) => delete attrs[k] };
    const document = { documentElement: root, hidden: false, querySelectorAll: () => [], addEventListener: (type, fn) => (listeners[type] = fn) };
    const localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = String(v)), removeItem: (k) => delete store[k] };
    class MutationObserver {
      observe() {}
    }
    const window = { addEventListener: () => {} };
    const scoped = `(function(t){const __PLUGIN_ID__="trankil-esports";${SRC}\n})`;
    const wrapped = new Function("document", "localStorage", "MutationObserver", "window", "fetch", `return ${scoped};`);
    wrapped(document, localStorage, MutationObserver, window, NOPE)(() => "");
    return { attrs, listeners, store };
  };

  test("compiles inside degoog's wrapper, without import or export", () => {
    expect(SRC).not.toMatch(/^\s*(import|export)\s/m);
    expect(SRC).toContain("/api/plugin/${__PLUGIN_ID__}");
  });

  test("spoiler-free mode is set on the page before any card arrives", () => {
    expect(boot({ "trankil.esports.spoilers": "hide" }).attrs).toHaveProperty("data-tk-es-spoil");
    expect(boot().attrs).not.toHaveProperty("data-tk-es-spoil");
    expect(typeof boot().listeners.click).toBe("function");
  });
});

describe("trankil-esports: the esports_matches tool for AI mode", () => {
  const csRoutes = teamRoutes(TEAMS.vitality.id, "csgo", { live: [CS_LIVE], next: [CS_NEXT], last: [CS_PAST] });
  const toolWith = async (routes) => (await aiToolsOf(slot, fakePluginContext({ fetch: fakeFetch(routes) }))).tools.esports_matches;

  test("offers esports_matches in the esports group, only with a PandaScore key", async () => {
    const { tools } = await aiToolsOf(slot, fakePluginContext({ fetch: NOPE }));
    expect(Object.keys(tools)).toEqual(["esports_matches"]);
    const tool = tools.esports_matches;
    expect(tool.group).toBe("esports");
    expect(tool.call({ team: "Vitality", versus: "Spirit", game: "cs2" })).toBe('esports_matches("Vitality", versus: "Spirit", game: cs2)');
    expect(tool.available({ authenticated: false })).toBe(true);
    slot.configure({ apiKey: "" });
    expect(tool.available({ authenticated: true })).toBe(false);
    slot.configure({ apiKey: "test-key", timeZone: "UTC" });
    mod._setIndex(INDEX);
    expect(tool.available({ authenticated: true })).toBe(true);
  });

  test("a team's live series, next match and results, with the stream and Liquipedia", async () => {
    const out = await (await toolWith(csRoutes)).run({ team: "Vitality" }, aiContext({ now: Date.now() }));
    expect(out.text).toContain("Team Vitality (Counter-Strike 2), esports matches from PandaScore. Times are in UTC.");
    expect(out.text).toContain("Live now:\n- Team Vitality 1 – 0 Team Spirit, live, map 2 in progress");
    expect(out.text).toContain("IEM Katowice 2027, Semifinal, best of 3), stream https://www.twitch.tv/eslcs");
    expect(out.text).toContain("Upcoming:\n- Team Vitality vs Team Falcons");
    expect(out.text).toContain("Grand final, best of 5");
    expect(out.text).toContain("Recent results:\n- Team Vitality 2 – 1 Team Liquid, final, Team Vitality won");
    expect(out.summary).toBe("Team Vitality 1 – 0 Team Spirit · Live");
    expect(out.sources.map((s) => s.url)).toEqual([
      "https://www.twitch.tv/eslcs",
      "https://pro.eslgaming.com/tour/cs/",
      "https://liquipedia.net/counterstrike/index.php?search=Team%20Vitality",
    ]);
    expect(out.sources[0].name).toBe("Twitch");
  });

  test("a head-to-head in French, and a whole game's schedule", async () => {
    slot.t = makeLocaleTranslate({ en, fr });
    const tool = await toolWith([
      ...csRoutes,
      [PS("/csgo/matches/upcoming\\?sort=begin_at"), [CS_NEXT]],
      [PS("/csgo/matches/past\\?sort=-begin_at"), [CS_PAST]],
    ]);
    const h2h = await tool.run({ team: "Vitality", versus: "Liquid" }, aiContext({ locale: "fr-FR", lang: "fr", now: Date.now() }));
    expect(h2h.text).toContain("against Team Liquid");
    expect(h2h.text).not.toContain("Team Spirit");
    expect(h2h.summary).toBe("Team Vitality 2 – 1 Team Liquid · Terminé");
    const game = await tool.run({ game: "cs2" }, aiContext({ locale: "fr-FR", lang: "fr" }));
    expect(game.text).toContain("Counter-Strike 2 esports matches from PandaScore, top tiers first.");
    expect(game.text).toContain("Live now:\n- Team Vitality 1 – 0 Team Spirit");
    expect(game.text).toContain("Upcoming:\n- Team Vitality vs Team Falcons");
    expect(game.summary).toBe("CS2 : 1 en direct, 1 à venir");
  });

  test("says when the team, the game or the matches are not found", async () => {
    slot.t = makeLocaleTranslate({ en, fr });
    const tool = await toolWith([
      [PS("/teams\\?search[name]=Nobody"), []],
      ...teamRoutes(TEAMS.heroic.id, "csgo"),
    ]);
    const none = await tool.run({ team: "Nobody" }, aiContext({ locale: "fr-FR" }));
    expect(none.text).toContain('no esports team called "Nobody"');
    expect(none.summary).toBe("Aucune équipe trouvée pour Nobody");
    const idle = await tool.run({ team: "Heroic" }, aiContext());
    expect(idle.text).toContain("PandaScore lists no live, upcoming or recent match for Heroic.");
    expect(idle.summary).toBe("No match found for Heroic");
    expect((await tool.run({ game: "overwatch" }, aiContext())).summary).toBe("Game not covered: overwatch");
    expect((await tool.run({}, aiContext())).text).toContain("Give a team or a game");
  });

  test("throws when PandaScore fails", async () => {
    const tool = await toolWith([
      [PS(`/csgo/matches/upcoming\\?filter[opponent_id]=${TEAMS.vitality.id}&`), new Response("no", { status: 403 })],
      [PS(`/csgo/matches/past\\?filter[opponent_id]=${TEAMS.vitality.id}&`), []],
      [PS("/csgo/matches/running\\?per_page=100"), []],
    ]);
    await expect(tool.run({ team: "Vitality" }, aiContext())).rejects.toThrow("HTTP 403");
  });
});
