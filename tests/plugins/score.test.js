import { beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-score");
const { parseScoreQuery } = await import("../../plugins/trankil-score/lib/query.js");
const { pickTeam, searchTerm, tableSlice } = await import("../../plugins/trankil-score/lib/sportsdb.js");

const fr = await readLocale("trankil-score", "fr");
const HOUR = 60 * 60 * 1000;
const BADGE = "https://r2.thesportsdb.com/images/media/team/badge/uyhbfe1612467038.png";
const tsdb = (ms) => new Date(ms).toISOString().slice(0, 19);

const ARSENAL = {
  idTeam: "133604",
  strTeam: "Arsenal",
  strTeamShort: "ARS",
  strAlternate: "Gunners",
  strSport: "Soccer",
  strLeague: "English Premier League",
  idLeague: "4328",
  strGender: "Male",
  strColour1: "#EF0107",
  strColour2: "#fbffff",
  strBadge: BADGE,
};

const event = (over) => ({
  idEvent: "2494142",
  strTimestamp: tsdb(Date.now() - 7 * 24 * HOUR),
  strEvent: "Arsenal vs Bournemouth",
  strSport: "Soccer",
  idLeague: "4328",
  strLeague: "English Premier League",
  strSeason: "2026-2027",
  strHomeTeam: "Arsenal",
  strAwayTeam: "Bournemouth",
  intHomeScore: "4",
  intAwayScore: "1",
  intRound: "15",
  idHomeTeam: "133604",
  idAwayTeam: "134301",
  strHomeTeamBadge: BADGE,
  strAwayTeamBadge: "https://r2.thesportsdb.com/images/media/team/badge/y08nak1534071116.png",
  strStatus: "FT",
  ...over,
});

const NEXT = event({
  idEvent: "2494152",
  strTimestamp: tsdb(Date.now() + 5 * 24 * HOUR),
  strEvent: "Arsenal vs Manchester United",
  strAwayTeam: "Manchester United",
  idAwayTeam: "133612",
  intHomeScore: null,
  intAwayScore: null,
  intRound: "16",
  strStatus: "NS",
});

const TIMELINE = {
  timeline: [
    { idEvent: "2494142", strTimeline: "Goal", strTimelineDetail: "Normal Goal", strHome: "No", strPlayer: "James Hill", intTime: "32", idTeam: "134301" },
    { idEvent: "2494142", strTimeline: "Goal", strTimelineDetail: "Penalty", strHome: "Yes", strPlayer: "Kai Havertz", intTime: "9", idTeam: "133604" },
    { idEvent: "2494142", strTimeline: "Var", strTimelineDetail: "Penalty confirmed", strHome: "Yes", strPlayer: "Riccardo Calafiori", intTime: "49" },
    { idEvent: "2494142", strTimeline: "Goal", strTimelineDetail: "Own Goal", strHome: "Yes", strPlayer: "Adam Smith", intTime: "71" },
    { idEvent: "2494142", strTimeline: "subst", strTimelineDetail: "", strHome: "No", strPlayer: "Someone", intTime: "60" },
  ],
};

const TABLE = {
  table: [
    { intRank: "1", idTeam: "133604", strTeam: "Arsenal", intPlayed: "15", intPoints: "34" },
    { intRank: "2", idTeam: "133613", strTeam: "Manchester City", intPlayed: "16", intPoints: "31" },
    { intRank: "3", idTeam: "133602", strTeam: "Liverpool", intPlayed: "16", intPoints: "30" },
    { intRank: "4", idTeam: "133610", strTeam: "Chelsea", intPlayed: "16", intPoints: "28" },
    { intRank: "5", idTeam: "134301", strTeam: "Bournemouth", intPlayed: "16", intPoints: "26" },
  ],
};

const V1 = /www\.thesportsdb\.com\/api\/v1\/json\/test-key\//;

const sportsdb = ({ teams = [ARSENAL], last = [event()], next = [NEXT], live = null, timeline = TIMELINE, table = TABLE } = {}) =>
  fakeFetch([
    [/\/searchteams\.php\?t=/, { teams }],
    [/\/eventslast\.php\?id=133604$/, { results: last }],
    [/\/eventsnext\.php\?id=133604$/, { events: next }],
    [/\/lookuptimeline\.php\?id=\d+$/, timeline],
    [/\/lookuptable\.php\?l=4328&s=2026-2027$/, table],
    [/\/api\/v2\/json\/livescore\/4328$/, live ?? new Response('{"message":"unauthorized"}', { status: 401 })],
  ]);

beforeEach(() => {
  slot.configure({ apiKey: "test-key", timeZone: "UTC" });
  slot.init(fakePluginContext());
});

describe("trankil-score queries", () => {
  test.each([
    ["fc lumière score", "fc lumière"],
    ["arsenal score", "arsenal"],
    ["score arsenal", "arsenal"],
    ["arsenal results", "arsenal"],
    ["arsenal match", "arsenal"],
    ["lakers score tonight", "lakers"],
    ["live score arsenal", "arsenal"],
    ["score du PSG", "PSG"],
    ["résultat om", "om"],
    ["résultats de l’OL", "OL"],
  ])("%s", (query, team) => {
    expect(parseScoreQuery(query)?.team).toBe(team);
    expect(slot.trigger(query)).toBe(true);
  });

  test("French nicknames map to TheSportsDB names", () => {
    expect(parseScoreQuery("score om").search).toBe("Marseille");
    expect(parseScoreQuery("psg score").search).toBe("Paris Saint-Germain");
  });

  test.each([
    "score",
    "credit score",
    "sat score",
    "score card",
    "film score",
    "music score",
    "score meaning",
    "high score",
    "perfect match",
    "excel index match",
    "regex match",
    "test match",
    "election results",
    "search results",
    "résultats du bac",
    "match de foot ce soir",
    "2024 results",
    "weather tomorrow",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test.each([
    ["score psg", { team: "psg", search: "Paris Saint-Germain" }],
    ["résultat psg", { team: "psg", search: "Paris Saint-Germain", want: "last", lang: "fr" }],
    ["resultat psg", { team: "psg", search: "Paris Saint-Germain", want: "last", lang: "fr" }],
    ["resulat psg", { team: "psg", search: "Paris Saint-Germain", want: "last", lang: "fr" }],
    ["résultats du Real Madrid", { team: "Real Madrid", search: "Real Madrid", want: "last", lang: "fr" }],
    ["score du match psg", { team: "psg", search: "Paris Saint-Germain", lang: "fr" }],
    ["quel est le score du psg ?", { team: "psg", search: "Paris Saint-Germain", lang: "fr" }],
    ["résultat du match de l'om", { team: "om", search: "Marseille", want: "last", lang: "fr" }],
    ["résultat du match de l’OM", { team: "OM", search: "Marseille", want: "last", lang: "fr" }],
    ["resultat om hier soir", { team: "om", search: "Marseille", want: "last", lang: "fr" }],
    ["psg ce soir", { team: "psg", search: "Paris Saint-Germain", lang: "fr" }],
    ["psg en direct", { team: "psg", search: "Paris Saint-Germain", lang: "fr" }],
    ["match om ce soir", { team: "om", search: "Marseille", lang: "fr" }],
    ["match de l'om ce soir", { team: "om", search: "Marseille", lang: "fr" }],
    ["le match du psg de ce soir", { team: "psg", search: "Paris Saint-Germain", lang: "fr" }],
    ["classement du psg", { team: "psg", search: "Paris Saint-Germain", lang: "fr" }],
    ["psg classement", { team: "psg", search: "Paris Saint-Germain", lang: "fr" }],
    ["prochain match du psg", { team: "psg", search: "Paris Saint-Germain", want: "next", lang: "fr" }],
    ["psg prochain match", { team: "psg", search: "Paris Saint-Germain", want: "next", lang: "fr" }],
    ["le prochain match de l’OM", { team: "OM", search: "Marseille", want: "next", lang: "fr" }],
    ["dernier match de l'om", { team: "om", search: "Marseille", want: "last", lang: "fr" }],
    ["date du prochain match du psg", { team: "psg", search: "Paris Saint-Germain", want: "next", lang: "fr" }],
    ["à quelle heure est le match du psg", { team: "psg", search: "Paris Saint-Germain", want: "next", lang: "fr" }],
    ["a quelle heure est le match du psg", { team: "psg", search: "Paris Saint-Germain", want: "next", lang: "fr" }],
    ["c'est quand le prochain match du psg ?", { team: "psg", search: "Paris Saint-Germain", want: "next", lang: "fr" }],
    ["match du psg ce soir à quelle heure", { team: "psg", search: "Paris Saint-Germain", want: "next", lang: "fr" }],
    ["quand joue le psg", { team: "psg", search: "Paris Saint-Germain", want: "next", lang: "fr" }],
    ["le psg joue quand", { team: "psg", search: "Paris Saint-Germain", want: "next", lang: "fr" }],
    ["psg joue ce soir", { team: "psg", search: "Paris Saint-Germain", want: "next", lang: "fr" }],
    ["contre qui joue l'om", { team: "om", search: "Marseille", want: "next", lang: "fr" }],
    ["psg om", { team: "psg", search: "Paris Saint-Germain", versus: "Marseille" }],
    ["om psg", { team: "om", search: "Marseille", versus: "Paris Saint-Germain" }],
    ["psg - om", { team: "psg", search: "Paris Saint-Germain", versus: "Marseille" }],
    ["om-psg", { team: "om", search: "Marseille", versus: "Paris Saint-Germain" }],
    ["psg vs om", { team: "psg", search: "Paris Saint-Germain", versus: "Marseille" }],
    ["PSG contre l'OM", { team: "PSG", search: "Paris Saint-Germain", versus: "Marseille", lang: "fr" }],
    ["psg contre lens", { team: "psg", search: "Paris Saint-Germain", versus: "lens", lang: "fr" }],
    ["psg om ce soir", { team: "psg", search: "Paris Saint-Germain", versus: "Marseille", lang: "fr" }],
    ["psg om dimanche", { team: "psg", search: "Paris Saint-Germain", versus: "Marseille", want: "next", lang: "fr" }],
    ["psg om d'hier", { team: "psg", search: "Paris Saint-Germain", versus: "Marseille", want: "last", lang: "fr" }],
    ["om psg en direct", { team: "om", search: "Marseille", versus: "Paris Saint-Germain", lang: "fr" }],
    ["psg om score en direct", { team: "psg", search: "Paris Saint-Germain", versus: "Marseille", lang: "fr" }],
    ["score psg-om", { team: "psg", search: "Paris Saint-Germain", versus: "Marseille" }],
    ["qui a gagné psg om", { team: "psg", search: "Paris Saint-Germain", versus: "Marseille", want: "last", lang: "fr" }],
    ["qui a gagne le match psg om", { team: "psg", search: "Paris Saint-Germain", versus: "Marseille", want: "last", lang: "fr" }],
    ["qui a gagné entre le psg et l'om ?", { team: "psg", search: "Paris Saint-Germain", versus: "Marseille", want: "last", lang: "fr" }],
    ["real barca", { team: "real", search: "Real Madrid", versus: "Barcelona" }],
    ["score barcelone", { team: "barcelone", search: "Barcelona" }],
    ["score nantes - rennes", { team: "nantes", search: "nantes", versus: "rennes" }],
    ["score nantes rennes", { team: "nantes rennes", search: "nantes rennes", guess: { search: "nantes", versus: "rennes" } }],
    ["derniers résultats om", { team: "om", search: "Marseille", want: "last", lang: "fr" }],
    ["dernier résultat du psg", { team: "psg", search: "Paris Saint-Germain", want: "last", lang: "fr" }],
    ["score le havre", { team: "le havre", search: "le havre" }],
    ["résultat du Havre", { team: "Havre", search: "Le Havre", want: "last", lang: "fr" }],
    ["score real madrid barcelone", { team: "real madrid", search: "real madrid", versus: "Barcelona" }],
    ["score paris saint-germain", { team: "paris saint-germain", search: "Paris Saint-Germain" }],
  ])("French and two-team forms: %s", (query, expected) => {
    expect(parseScoreQuery(query)).toEqual(expected);
    expect(slot.trigger(query)).toBe(true);
  });

  test.each([
    "psg",
    "om",
    "lyon marseille",
    "paris lyon",
    "nantes rennes",
    "lyon ce soir",
    "marseille ce soir",
    "météo ce soir",
    "concert ce soir",
    "film ce soir",
    "match ce soir",
    "match en direct",
    "le match de ce soir",
    "résultat du match",
    "score du match",
    "prochain match",
    "vaccin contre la grippe",
    "mac contre pc",
    "nantes contre rennes",
    "score de crédit",
    "résultat loto",
    "résultats euromillions",
    "résultats des élections",
    "résultat présidentielle",
    "résultat du vote",
    "résultats bac 2026",
    "score apgar",
    "score de glasgow",
    "classement ligue 1",
    "résultats ligue 1",
    "classement des universités",
    "classement atp",
    "résultat foot",
    "match tinder",
    "résultat analyse de sang",
    "qui a gagné",
    "qui a gagné hier soir",
    "qui a gagné l'eurovision",
    "qui a gagné koh lanta",
    "qui a gagné la coupe du monde",
    "qui a gagné le ballon d'or",
    "quand joue le film",
    "match psg om billets",
    "pronostic psg om",
    "compo psg",
    "om psg streaming",
    "match point",
    "score match",
    "real madrid barcelone",
  ])("ignores French %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("does not trigger without an API key", () => {
    slot.configure({});
    expect(slot.trigger("arsenal score")).toBe(false);
  });
});

describe("trankil-score data", () => {
  test("picks the team that matches the query, not just the first result", () => {
    const women = { ...ARSENAL, idTeam: "1", strTeam: "Arsenal Women", strGender: "Female" };
    expect(pickTeam([women, ARSENAL], "arsenal").id).toBe("133604");
    expect(pickTeam([ARSENAL], "gunners").id).toBe("133604");
    expect(pickTeam([ARSENAL], "lumiere")).toBe(null);
  });

  test("prefers the football club when a name is shared across sports", () => {
    const hockey = { idTeam: "140001", strTeam: "Lille", strSport: "Ice Hockey", strGender: "Male" };
    const losc = { idTeam: "133719", strTeam: "Lille", strTeamShort: "LIL", strSport: "Soccer", strGender: "Male" };
    expect(pickTeam([hockey, losc], "Lille").id).toBe("133719");
    expect(pickTeam([hockey], "Lille").id).toBe("140001");
  });

  test("reads TheSportsDB's alternate names", () => {
    const psg = { idTeam: "133714", strTeam: "Paris Saint-Germain", strTeamShort: "PSG", strTeamAlternate: "Paris Saint-Germain Football Club, PSG, Paris SG", strSport: "Soccer" };
    expect(pickTeam([psg], "Paris SG")?.id).toBe("133714");
    expect(pickTeam([psg], "Paris Saint-Germain")?.id).toBe("133714");
  });

  test("searches with underscores, hyphens included: TheSportsDB finds nothing for Saint-Etienne", () => {
    expect(searchTerm(" Saint-Etienne ")).toBe("Saint_Etienne");
    expect(searchTerm("Paris Saint-Germain")).toBe("Paris_Saint_Germain");
    expect(searchTerm("Real  Madrid")).toBe("Real_Madrid");
  });

  test("leaves esports teams to the esports widget", () => {
    const vitality = { idTeam: "140000", strTeam: "Team Vitality", strTeamShort: "VIT", strSport: "ESports", strLeague: "Counter-Strike" };
    expect(pickTeam([vitality], "vitality")).toBe(null);
    expect(pickTeam([vitality, { ...ARSENAL, idTeam: "1", strTeam: "Vitality FC", strTeamShort: "VFC" }], "vitality").id).toBe("1");
  });

  test("table slice keeps three rows around the team", () => {
    expect(tableSlice(TABLE.table, "133604").map((r) => r.rank)).toEqual([1, 2, 3]);
    expect(tableSlice(TABLE.table, "133610").map((r) => r.rank)).toEqual([3, 4, 5]);
    expect(tableSlice(TABLE.table, "134301").map((r) => r.rank)).toEqual([3, 4, 5]);
    expect(tableSlice(TABLE.table, "999")).toEqual([]);
  });
});

describe("trankil-score rendering", () => {
  test("latest result: full time, crests, goals in order and the table", async () => {
    const fetch = sportsdb();
    const html = resolveTemplates((await slot.execute("arsenal score", fakeContext({ fetch }))).html, bank);
    expect(html).toContain('data-tk="score"');
    expect(html).toContain('<span class="tk-tag">Full time</span>');
    expect(html).toContain("English Premier League · Matchday 15");
    expect(html).toContain('<div class="tk-big tk-sc-score">4 – 1</div>');
    expect(html).toContain(`/api/proxy/image?url=${encodeURIComponent(`${BADGE}/small`)}`);
    const goals = html.slice(html.indexOf("tk-sc-goals"));
    expect(goals.indexOf("Kai Havertz")).toBeLessThan(goals.indexOf("James Hill"));
    expect(html).toContain("Goal · Kai Havertz (ARS), penalty");
    expect(html).toContain("Goal · James Hill (BOU)");
    expect(html).toContain("Own goal · Adam Smith (ARS)");
    expect(html).not.toContain("Calafiori");
    expect(html).toContain('<tr class="tk-sc-us"><td>1</td><th scope="row">Arsenal</th>');
    expect(html).toContain("Manchester City");
    expect(html).not.toContain("Chelsea");
    expect(html).toContain("TheSportsDB");
    expect(html).toContain('href="https://www.thesportsdb.com/league/4328"');
    expect(html).toContain("Full table");
    expect(fetch.calls.every((c) => V1.test(c.url) || c.url.includes("/api/v2/json/livescore/"))).toBe(true);
    const live = fetch.calls.find((c) => c.url.includes("/livescore/"));
    expect(live.init.headers["X-API-KEY"]).toBe("test-key");
  });

  test("a cup final names the stage instead of TheSportsDB's round code", async () => {
    const final = event({ strLeague: "FIFA Intercontinental Cup", idLeague: "5000", intRound: "200" });
    const html = resolveTemplates((await slot.execute("arsenal score", fakeContext({ fetch: sportsdb({ last: [final] }) }))).html, bank);
    expect(html).toContain("FIFA Intercontinental Cup · Final");
    expect(html).not.toContain("200");
    slot.init(fakePluginContext());
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const semi = event({ intRound: "150" });
      const frHtml = (await slot.execute("résultat arsenal", fakeContext({ fetch: sportsdb({ last: [semi] }), locale: "en-US" }))).html;
      expect(frHtml).toContain("English Premier League · Demi-finale");
    } finally {
      slot.t = original;
    }
    slot.init(fakePluginContext());
    const odd = event({ intRound: "500" });
    const oddHtml = resolveTemplates((await slot.execute("arsenal score", fakeContext({ fetch: sportsdb({ last: [odd] }) }))).html, bank);
    expect(oddHtml).toContain('<span class="tk-m">English Premier League</span>');
  });

  test("a match starting soon shows its kick-off time", async () => {
    const soon = Date.now() + 2 * HOUR;
    const fetch = sportsdb({ next: [{ ...NEXT, strTimestamp: tsdb(soon) }] });
    const html = resolveTemplates((await slot.execute("arsenal score", fakeContext({ fetch }))).html, bank);
    const time = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" }).format(soon);
    expect(html).toContain(`<div class="tk-big tk-sc-score">${time}</div>`);
    expect(html).toContain("Matchday 16");
    expect(html).not.toContain("tk-sc-goals");
    expect(fetch.calls.some((c) => c.url.includes("lookuptimeline"))).toBe(false);
  });

  test("a live match from the v2 feed shows the minute and the live score", async () => {
    const live = {
      livescore: [
        { idEvent: "999", idHomeTeam: "1", idAwayTeam: "2", strHomeTeam: "Other", strAwayTeam: "Club", strStatus: "1H", intHomeScore: "0", intAwayScore: "0" },
        {
          idEvent: "2494152",
          idLeague: "4328",
          strLeague: "English Premier League",
          idHomeTeam: "133604",
          idAwayTeam: "133612",
          strHomeTeam: "Arsenal",
          strAwayTeam: "Manchester United",
          intHomeScore: "2",
          intAwayScore: "1",
          strStatus: "2H",
          strProgress: "67",
        },
      ],
    };
    const html = resolveTemplates((await slot.execute("arsenal score", fakeContext({ fetch: sportsdb({ live }) }))).html, bank);
    expect(html).toContain('<span class="tk-tag tk-warm">Live · 67′</span>');
    expect(html).toContain('<div class="tk-big tk-sc-score">2 – 1</div>');
    expect(html).toContain("Manchester United");
    expect(html).toContain("Matchday 16");
    expect(html).toContain('data-status="live"');
  });

  test("French copy", async () => {
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const html = resolveTemplates((await slot.execute("score arsenal", fakeContext({ fetch: sportsdb(), locale: "fr-FR" }))).html, fr);
      expect(html).toContain("Terminé");
      expect(html).toContain("15e journée");
      expect(html).toContain("But · Kai Havertz (ARS), sur penalty");
      expect(html).toContain("Classement complet");
    } finally {
      slot.t = original;
    }
  });

  test("a French query answers in French on an English page, with a 24-hour kick-off", async () => {
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const done = (await slot.execute("résultat d'arsenal", fakeContext({ fetch: sportsdb(), locale: "en-US" }))).html;
      expect(done).toContain('<span class="tk-tag">Terminé</span>');
      expect(done).toContain("English Premier League · 15e journée");
      expect(done).toContain("But · Kai Havertz (ARS), sur penalty");
      expect(done).toContain("But contre son camp · Adam Smith (ARS)");
      expect(done).toContain('<th scope="col">Équipe</th><th scope="col" class="tk-num">J.</th>');
      expect(done).toContain("Classement complet");
      expect(done).toContain('aria-label="Arsenal contre Bournemouth"');
      expect(done).not.toContain("{{ t:");
      const kickoff = Math.ceil(Date.now() / HOUR) * HOUR + 30 * HOUR + 13 * 60 * 1000;
      const clock = new Date(kickoff).toISOString().slice(11, 16);
      slot.init(fakePluginContext());
      const soon = sportsdb({ next: [{ ...NEXT, strTimestamp: tsdb(kickoff) }] });
      const next = (await slot.execute("prochain match d'arsenal", fakeContext({ fetch: soon, locale: "en-US" }))).html;
      expect(next).toContain(`<div class="tk-big tk-sc-score">${clock}</div>`);
      expect(next).toContain("16e journée");
      const english = resolveTemplates((await slot.execute("arsenal score", fakeContext({ fetch: sportsdb(), locale: "en-US" }))).html, bank);
      expect(english).toContain("Full time");
      expect(english).toContain("Matchday 15");
    } finally {
      slot.t = original;
    }
  });

  test.each([
    ["real madrid next match", { team: "real madrid", search: "real madrid", want: "next", lang: "en" }],
    ["next match real madrid", { team: "real madrid", search: "real madrid", want: "next", lang: "en" }],
    ["arsenal next game", { team: "arsenal", search: "arsenal", want: "next", lang: "en" }],
    ["arsenal last match", { team: "arsenal", search: "arsenal", want: "last", lang: "en" }],
    ["arsenal latest result", { team: "arsenal", search: "arsenal", want: "last", lang: "en" }],
    ["when does arsenal play", { team: "arsenal", search: "arsenal", want: "next", lang: "en" }],
    ["what time does psg play tonight", { team: "psg", search: "Paris Saint-Germain", want: "next", lang: "en" }],
  ])("English next and last: %s", (query, expected) => {
    expect(parseScoreQuery(query)).toEqual(expected);
  });

  test.each(["next match", "last game", "when does the film play", "when will arsenal win"])("ignores English %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("an English query on a French page answers in English", async () => {
    expect(parseScoreQuery("arsenal results")).toEqual({ team: "arsenal", search: "arsenal", want: "last", lang: "en" });
    expect(parseScoreQuery("arsenal score yesterday")?.lang).toBe("en");
    expect(parseScoreQuery("arsenal score")?.lang).toBeUndefined();
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const html = (await slot.execute("arsenal results", fakeContext({ fetch: sportsdb(), locale: "fr-FR" }))).html;
      expect(html).toContain('<span class="tk-tag">Full time</span>');
      expect(html).toContain("English Premier League · Matchday 15");
      expect(html).toContain("Goal · Kai Havertz (ARS), penalty");
      slot.init(fakePluginContext());
      const plain = (await slot.execute("arsenal score", fakeContext({ fetch: sportsdb(), locale: "fr-FR" }))).html;
      expect(plain).toContain("Terminé");
    } finally {
      slot.t = original;
    }
  });

  test("works without a table or a timeline and links to the match", async () => {
    const fetch = sportsdb({ table: { table: null }, timeline: new Response("nope", { status: 500 }) });
    const html = resolveTemplates((await slot.execute("arsenal score", fakeContext({ fetch }))).html, bank);
    expect(html).toContain("4 – 1");
    expect(html).not.toContain("tk-sc-table");
    expect(html).toContain('href="https://www.thesportsdb.com/event/2494142"');
    expect(html).toContain("Match details");
  });

  test("renders nothing for an unknown team, a mismatched answer, an API error or without a key", async () => {
    const none = sportsdb({ teams: null });
    expect((await slot.execute("fc lumière score", fakeContext({ fetch: none }))).html).toBe("");
    expect((await slot.execute("fc lumière score", fakeContext({ fetch: none }))).html).toBe("");
    expect(none.calls).toHaveLength(1);
    expect((await slot.execute("lumiere score", fakeContext({ fetch: sportsdb() }))).html).toBe("");
    const down = fakeFetch([[/thesportsdb/, new Response("busy", { status: 429 })]]);
    expect((await slot.execute("chelsea score", fakeContext({ fetch: down }))).html).toBe("");
    expect((await slot.execute("arsenal score", fakeContext({ fetch: sportsdb({ last: [], next: [] }) }))).html).toBe("");
    slot.configure({});
    expect((await slot.execute("arsenal score", fakeContext({ fetch: sportsdb() }))).html).toBe("");
  });

  test("two teams: shows their match, or nothing when they have not met lately", async () => {
    const fetch = sportsdb();
    const html = resolveTemplates((await slot.execute("arsenal - bournemouth", fakeContext({ fetch }))).html, bank);
    expect(html).toContain("4 – 1");
    expect(html).toContain("Bournemouth");
    const next = resolveTemplates((await slot.execute("arsenal contre manchester united", fakeContext({ fetch }))).html, bank);
    expect(next).toContain("Manchester United");
    expect(next).toContain("Matchday 16");
    expect((await slot.execute("arsenal vs chelsea", fakeContext({ fetch }))).html).toBe("");
  });

  test("the next or last match is shown when the query asks for it", async () => {
    const soon = Date.now() + 2 * HOUR;
    const fetch = sportsdb({ next: [{ ...NEXT, strTimestamp: tsdb(soon) }] });
    expect(resolveTemplates((await slot.execute("résultat arsenal", fakeContext({ fetch }))).html, bank)).toContain("4 – 1");
    expect(resolveTemplates((await slot.execute("arsenal score", fakeContext({ fetch }))).html, bank)).toContain("Matchday 16");
    const later = sportsdb();
    expect(resolveTemplates((await slot.execute("prochain match d'arsenal", fakeContext({ fetch: later }))).html, bank)).toContain("Manchester United");
  });

  test("a bare two-word team falls back to the first word against the second", async () => {
    const fetch = fakeFetch([
      [/\/searchteams\.php\?t=arsenal_bournemouth$/, { teams: null }],
      [/\/searchteams\.php\?t=arsenal$/, { teams: [ARSENAL] }],
      [/\/eventslast\.php\?id=133604$/, { results: [event()] }],
      [/\/eventsnext\.php\?id=133604$/, { events: [NEXT] }],
      [/\/lookuptimeline\.php\?id=\d+$/, TIMELINE],
      [/\/lookuptable\.php\?l=4328&s=2026-2027$/, TABLE],
      [/\/api\/v2\/json\/livescore\/4328$/, new Response("{}", { status: 401 })],
    ]);
    const html = resolveTemplates((await slot.execute("score arsenal bournemouth", fakeContext({ fetch }))).html, bank);
    expect(html).toContain("4 – 1");
    expect(fetch.calls.filter((c) => c.url.includes("searchteams")).length).toBe(2);
  });

  test("pickEvent prefers live, then soon, then the latest result", () => {
    const now = Date.now();
    const done = { id: "a", status: "ft", ts: now - 3 * HOUR };
    const later = { id: "b", status: "ns", ts: now + 3 * 24 * HOUR };
    const soon = { id: "c", status: "ns", ts: now + HOUR };
    const playing = { id: "d", status: "ht", ts: now - HOUR };
    expect(mod.pickEvent([done], [later], null, now).id).toBe("a");
    expect(mod.pickEvent([done], [soon], null, now).id).toBe("c");
    expect(mod.pickEvent([playing], [later], null, now).id).toBe("d");
    expect(mod.pickEvent([], [later], null, now).id).toBe("b");
    expect(mod.pickEvent([done], [later], null, now, "next").id).toBe("b");
    expect(mod.pickEvent([done], [soon], null, now, "last").id).toBe("a");
    expect(mod.pickEvent([playing], [later], null, now, "next").id).toBe("d");
  });
});

describe("trankil-score: the sports_match tool for AI mode", () => {
  const toolWith = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.sports_match;

  test("offers sports_match in the sports group, only with an API key", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["sports_match"]);
    expect(tools.sports_match.group).toBe("sports");
    expect(tools.sports_match.call({ team: "Arsenal", versus: "Chelsea" })).toBe('sports_match("Arsenal", versus: "Chelsea")');
    expect(tools.sports_match.available({ authenticated: false })).toBe(true);
    slot.configure({});
    expect(tools.sports_match.available({ authenticated: true })).toBe(false);
  });

  test("gives the latest result with its goals, the next match and the table", async () => {
    const fetch = sportsdb();
    const out = await (await toolWith(fetch)).run({ team: "Arsenal" }, aiContext({ now: Date.now() }));
    expect(out.text).toContain("Arsenal (Soccer), from TheSportsDB. Times are in UTC.");
    expect(out.text).toContain("Latest result: Arsenal 4 – 1 Bournemouth, full time");
    expect(out.text).toContain("9' Kai Havertz (Arsenal, penalty); 32' James Hill (Bournemouth); 71' Adam Smith (Arsenal, own goal)");
    expect(out.text).toContain("Next matches:\n- Arsenal vs Manchester United");
    expect(out.text).toContain("1. Arsenal 34 pts (15 played)");
    expect(out.summary).toBe("Arsenal 4 – 1 Bournemouth · Full time");
    expect(out.sources.map((s) => s.url)).toEqual([
      "https://www.thesportsdb.com/event/2494142",
      "https://www.thesportsdb.com/league/4328",
      "https://www.thesportsdb.com/team/133604",
    ]);
    expect(fetch.calls.some((c) => c.url.includes("searchteams.php?t=Arsenal"))).toBe(true);
  });

  test("the next match on a French conversation, and nicknames", async () => {
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const fetch = sportsdb();
      const out = await (await toolWith(fetch)).run({ team: "Arsenal", which: "next" }, aiContext({ locale: "fr-FR", lang: "fr", now: Date.now() }));
      expect(out.text).toContain("Next match: Arsenal vs Manchester United");
      expect(out.summary).toStartWith("Arsenal contre Manchester United · ");
      const psg = fakeFetch([[/\/searchteams\.php\?t=Paris_Saint_Germain$/, { teams: null }]]);
      const none = await (await toolWith(psg)).run({ team: "PSG" }, aiContext({ locale: "fr-FR" }));
      expect(none.text).toContain('no team called "PSG"');
      expect(none.summary).toBe("Aucune équipe trouvée pour PSG");
    } finally {
      slot.t = original;
    }
  });

  test("says when the teams have not met lately, and throws when TheSportsDB fails", async () => {
    const out = await (await toolWith(sportsdb())).run({ team: "Arsenal", versus: "Chelsea" }, aiContext({ now: Date.now() }));
    expect(out.text).toContain("no recent or upcoming match against Chelsea");
    expect(out.summary).toBe("No recent or upcoming match for Arsenal");
    const down = await toolWith(fakeFetch([[/thesportsdb/, new Response("busy", { status: 429 })]]));
    await expect(down.run({ team: "Chelsea" }, aiContext())).rejects.toThrow();
  });
});
