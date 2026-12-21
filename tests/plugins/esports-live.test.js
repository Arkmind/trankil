import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { fakeFetch, memoryCache } from "../helpers.js";
import { feedSupport, liveDetail } from "../../plugins/trankil-esports/lib/live/index.js";
import { findBest, pairTeams } from "../../plugins/trankil-esports/lib/live/match.js";
import { championName } from "../../plugins/trankil-esports/lib/live/champions.js";

const FIXTURES = new URL("../fixtures/esports-live/", import.meta.url);
const fixture = async (name) => JSON.parse(await readFile(new URL(name, FIXTURES), "utf-8"));
const clone = (value) => JSON.parse(JSON.stringify(value));
const at = (iso) => Date.parse(iso);

const deps = ({ fetch, cache = memoryCache(), keys = {}, now }) => ({ fetch, cache, keys, now: () => now.value });

const LOL_GAME = "115660540726095042";
const LYON = { name: "LYON", acronym: "LYON" };
const GEN = { name: "Gen.G", acronym: "GEN" };
const lolMatch = (teams, extra = {}) => ({ game: "lol", status: "live", teams, gameNumber: null, beginAt: at("2026-10-25T21:00:00Z"), league: "Worlds", ...extra });

const lolFixtures = async () => {
  const event = await fixture("lol-event.json");
  const live = clone(event);
  live.data.event.match.games[0].state = "inProgress";
  live.data.event.match.games[1].state = "unstarted";
  live.data.event.match.games[2].state = "unstarted";
  return {
    live: await fixture("lol-live.json"),
    schedule: await fixture("lol-schedule.json"),
    eventLive: live,
    eventDone: event,
    first: await fixture("lol-window-first.json"),
    w1: await fixture("lol-window-212210.json"),
    w2: await fixture("lol-window-212250.json"),
    w3: await fixture("lol-window-212330.json"),
    end: await fixture("lol-window-end.json"),
  };
};

const lolFetch = (f) =>
  fakeFetch([
    ["/persisted/gw/getLive", f.live],
    ["/persisted/gw/getSchedule", f.schedule],
    ["/persisted/gw/getEventDetails", f.eventLive],
    [new RegExp(`/window/${LOL_GAME}$`), f.first],
    [`/window/${LOL_GAME}?startingTime=2026-10-25T21:22:10.000Z`, f.w1],
    [`/window/${LOL_GAME}?startingTime=2026-10-25T21:22:50.000Z`, f.w2],
    [`/window/${LOL_GAME}?startingTime=2026-10-25T21:23:30.000Z`, f.w3],
  ]);

describe("feedSupport", () => {
  test("CS2: rounds with a GRID key, paid feeds otherwise", () => {
    expect(feedSupport("cs2", { grid: "k" })).toEqual({ kind: "rounds", exact: true, delayMs: 0, sources: ["GRID Open Access"], reason: null });
    expect(feedSupport("cs2", { grid: "" })).toMatchObject({ kind: "none", reason: "paid" });
    expect(feedSupport("cs2")).toMatchObject({ kind: "none", reason: "paid" });
  });

  test("Valorant: rounds five minutes late with a key, needs a key otherwise", () => {
    expect(feedSupport("valorant", { grid: "k" })).toEqual({
      kind: "rounds",
      exact: true,
      delayMs: 300000,
      sources: ["Riot Games Open Access, powered by GRID"],
      reason: null,
    });
    expect(feedSupport("valorant", { riot: "k" }).kind).toBe("rounds");
    expect(feedSupport("valorant", {})).toMatchObject({ kind: "none", reason: "needs-key", delayMs: 300000 });
  });

  test("LoL: a derived killfeed from lolesports, no key", () => {
    expect(feedSupport("lol", {})).toEqual({ kind: "killfeed", exact: false, delayMs: 60000, sources: ["lolesports"], reason: null });
    expect(feedSupport("lol", { steam: "x", grid: "y" }).kind).toBe("killfeed");
  });

  test("Dota 2: a close killfeed with a Steam key, OpenDota stats otherwise", () => {
    expect(feedSupport("dota2", { steam: "s" })).toEqual({ kind: "killfeed", exact: false, delayMs: 0, sources: ["Steam Web API"], reason: null });
    expect(feedSupport("dota2", { steam: "" })).toEqual({ kind: "stats", exact: true, delayMs: 0, sources: ["OpenDota"], reason: "needs-key" });
  });

  test("Rocket League: local only, with or without keys", () => {
    const expected = { kind: "none", exact: false, delayMs: 0, sources: ["Rocket League Stats API"], reason: "local-only" };
    expect(feedSupport("rl")).toEqual(expected);
    expect(feedSupport("rl", { steam: "s", grid: "g" })).toEqual(expected);
  });

  test("unknown game", () => {
    expect(feedSupport("chess", {})).toEqual({ kind: "none", exact: false, delayMs: 0, sources: [], reason: null });
  });

  test("returns fresh arrays", () => {
    feedSupport("lol").sources.push("oops");
    expect(feedSupport("lol").sources).toEqual(["lolesports"]);
  });
});

describe("team matching", () => {
  test("by name, acronym or core name, either order", () => {
    const ours = [GEN, LYON];
    expect(pairTeams(ours, [{ name: "Gen.G Esports", acronym: "GEN" }, { name: "LYON", acronym: "LYON" }])).toMatchObject({ flip: false });
    expect(pairTeams(ours, [{ name: "LYON" }, { name: "Gen.G Esports" }])).toMatchObject({ flip: true });
    expect(pairTeams([{ name: "Team Liquid", acronym: "TL" }, { name: "Natus Vincere", acronym: "NAVI" }], [{ name: "NaVi", acronym: "NAVI" }, { name: "Liquid" }])).toMatchObject({ flip: true });
    expect(pairTeams([{ name: "Équipe Été" }, { name: "Borealis" }], [{ name: "equipe ete" }, { name: "BOREALIS" }])).toMatchObject({ flip: false });
  });

  test("refuses when one team is missing or unknown", () => {
    expect(pairTeams([GEN, LYON], [{ name: "Gen.G Esports" }, { name: "Fnatic" }])).toBeNull();
    expect(pairTeams([GEN, LYON], [{ name: "Gen.G Esports" }])).toBeNull();
    expect(pairTeams([GEN, LYON], [{ name: "" }, { name: "" }])).toBeNull();
  });

  test("picks the candidate closest to the scheduled start", () => {
    const match = { teams: [GEN, LYON], beginAt: at("2026-10-25T21:00:00Z") };
    const items = [
      { id: "far", teams: [GEN, LYON], start: at("2026-10-26T15:00:00Z") },
      { id: "near", teams: [LYON, GEN], start: at("2026-10-25T21:30:00Z") },
      { id: "other", teams: [{ name: "T1" }, { name: "DK" }], start: at("2026-10-25T21:00:00Z") },
    ];
    expect(findBest(match, items, (i) => i.teams, (i) => i.start)).toEqual({ item: items[1], flip: true });
  });

  test("champion names from Data Dragon ids", () => {
    expect(championName("XinZhao")).toBe("Xin Zhao");
    expect(championName("Kaisa")).toBe("Kai'Sa");
    expect(championName("MonkeyKing")).toBe("Wukong");
    expect(championName("Renata")).toBe("Renata Glasc");
    expect(championName("Ahri")).toBe("Ahri");
    expect(championName("")).toBeNull();
  });
});

describe("League of Legends (lolesports)", () => {
  test("builds stats and a feed across polls, team order as given", async () => {
    const f = await lolFixtures();
    const fetch = lolFetch(f);
    const now = { value: at("2026-10-25T21:23:15Z") };
    const d = deps({ fetch, now });
    const match = lolMatch([LYON, GEN]);

    const first = await liveDetail(d, match);
    expect(first).toMatchObject({
      game: "lol",
      exact: false,
      sources: ["lolesports"],
      href: "https://lolesports.com/live/worlds",
      clock: "22:45",
      gameNumber: 1,
      map: null,
      side: ["blue", "red"],
      alive: [5, 3],
      score: [4, 2],
      rounds: [],
    });
    expect(first.delayMs).toBe(now.value - at("2026-10-25T21:22:19.388Z"));
    expect(first.stats).toEqual({
      gold: [40386, 39882],
      kills: [4, 2],
      towers: [3, 2],
      dragons: [2, 1],
      barons: [1, 0],
      inhibitors: [0, 0],
      dragonTypes: [["hextech", "chemtech"], ["infernal"]],
      netWorthLead: 504,
    });
    expect(first.feed).toEqual([
      { t: "22:39", kind: "kill", team: 0, killer: "Ahri", victim: "Qiyana", assists: ["Olaf", "Xin Zhao", "Kalista", "Renata Glasc"], weapon: null, headshot: false },
      { t: "22:36", kind: "kill", team: 0, killer: "Olaf", victim: "Alistar", assists: ["Xin Zhao", "Ahri", "Kalista", "Renata Glasc"], weapon: null, headshot: false },
    ]);

    now.value = at("2026-10-25T21:23:55Z");
    const second = await liveDetail(d, match);
    expect(second.feed[0]).toEqual({ t: "23:16", kind: "objective", team: 0, what: "dragon", detail: "chemtech", count: 3 });
    expect(second.feed).toHaveLength(3);
    expect(second.stats.dragons).toEqual([3, 1]);

    now.value = at("2026-10-25T21:24:35Z");
    const third = await liveDetail(d, match);
    expect(third.feed.map((e) => [e.t, e.kind, e.team, e.what ?? e.killer])).toEqual([
      ["24:01", "objective", 1, "tower"],
      ["23:16", "objective", 0, "dragon"],
      ["22:39", "kill", 0, "Ahri"],
      ["22:36", "kill", 0, "Olaf"],
    ]);
    expect(third.feed[0].count).toBe(3);
    expect(third.stats.towers).toEqual([3, 3]);
    expect(third.clock).toBe("24:05");

    const windows = fetch.calls.filter((c) => c.url.includes("/window/")).map((c) => c.url.split("/window/")[1]);
    expect(windows.sort()).toEqual([
      LOL_GAME,
      `${LOL_GAME}?startingTime=2026-10-25T21:22:10.000Z`,
      `${LOL_GAME}?startingTime=2026-10-25T21:22:50.000Z`,
      `${LOL_GAME}?startingTime=2026-10-25T21:23:30.000Z`,
    ]);
    const api = fetch.calls.find((c) => c.url.includes("getLive"));
    expect(api.init.headers["x-api-key"]).toBe("0TvQnueqKa5mxJntVWt0w4LpLfEkrV1Ta8rQBb9Z");
    expect(api.init.headers["User-Agent"]).toContain("Trankil");
    expect(api.init.signal).toBeDefined();
  });

  test("maps everything onto the match's team order when it is reversed", async () => {
    const f = await lolFixtures();
    const now = { value: at("2026-10-25T21:23:15Z") };
    const d = deps({ fetch: lolFetch(f), now });
    const match = lolMatch([GEN, LYON]);
    await liveDetail(d, match);
    now.value = at("2026-10-25T21:23:55Z");
    await liveDetail(d, match);
    now.value = at("2026-10-25T21:24:35Z");
    const detail = await liveDetail(d, match);
    expect(detail.side).toEqual(["red", "blue"]);
    expect(detail.score).toEqual([2, 4]);
    expect(detail.alive).toEqual([5, 5]);
    expect(detail.stats.netWorthLead).toBe(42100 - 42290);
    expect(detail.stats.dragonTypes).toEqual([["infernal"], ["hextech", "chemtech", "chemtech"]]);
    expect(detail.feed.map((e) => e.team)).toEqual([0, 1, 1, 1]);
  });

  test("no clock until the game's first frame is known, then it catches up", async () => {
    const f = await lolFixtures();
    let started = false;
    const fetch = fakeFetch([
      ["/persisted/gw/getLive", f.live],
      ["/persisted/gw/getEventDetails", f.eventLive],
      [new RegExp(`/window/${LOL_GAME}$`), () => (started ? f.first : new Response(null, { status: 204 }))],
      [`/window/${LOL_GAME}?startingTime=2026-10-25T21:22:10.000Z`, f.w1],
      [`/window/${LOL_GAME}?startingTime=2026-10-25T21:22:50.000Z`, f.w2],
    ]);
    const now = { value: at("2026-10-25T21:23:15Z") };
    const d = deps({ fetch, now });
    const early = await liveDetail(d, lolMatch([LYON, GEN]));
    expect(early.clock).toBeNull();
    expect(early.feed.map((e) => e.t)).toEqual([null, null]);
    started = true;
    now.value = at("2026-10-25T21:23:55Z");
    const later = await liveDetail(d, lolMatch([LYON, GEN]));
    expect(later.clock).toBe("23:25");
    expect(later.feed[0].t).toBe("23:16");
  });

  test("serves repeated polls from the cache", async () => {
    const f = await lolFixtures();
    const fetch = lolFetch(f);
    const now = { value: at("2026-10-25T21:23:15Z") };
    const d = deps({ fetch, now });
    const one = await liveDetail(d, lolMatch([LYON, GEN]));
    const calls = fetch.calls.length;
    now.value += 4000;
    const two = await liveDetail(d, lolMatch([GEN, LYON]));
    expect(fetch.calls.length).toBe(calls);
    expect(two.score).toEqual([one.score[1], one.score[0]]);
  });

  test("a finished match reads the final frames from the schedule", async () => {
    const f = await lolFixtures();
    const fetch = fakeFetch([
      ["/persisted/gw/getSchedule", f.schedule],
      ["/persisted/gw/getEventDetails", f.eventDone],
      [new RegExp(`/window/${LOL_GAME}$`), f.first],
      [new RegExp(`/window/${LOL_GAME}\\?startingTime=`), f.end],
    ]);
    const now = { value: at("2026-12-21T10:00:00Z") };
    const detail = await liveDetail(deps({ fetch, now }), lolMatch([GEN, LYON], { status: "finished", gameNumber: 1 }));
    expect(detail).toMatchObject({ delayMs: 0, clock: "35:49", score: [4, 10], side: ["red", "blue"], alive: [4, 5], feed: [] });
    expect(detail.stats).toMatchObject({ towers: [3, 9], dragons: [2, 3], barons: [0, 2], inhibitors: [0, 1], netWorthLead: 59753 - 66695 });
    expect(fetch.calls.some((c) => c.url.includes("getLive"))).toBe(false);
  });

  test("null when the teams are not live, unknown or upcoming", async () => {
    const f = await lolFixtures();
    const now = { value: at("2026-10-25T21:23:15Z") };
    const fetch = lolFetch(f);
    expect(await liveDetail(deps({ fetch, now }), lolMatch([LYON, { name: "Fnatic", acronym: "FNC" }]))).toBeNull();
    expect(fetch.calls.some((c) => c.url.includes("getEventDetails"))).toBe(false);
    expect(await liveDetail(deps({ fetch, now }), lolMatch([LYON, GEN], { status: "upcoming" }))).toBeNull();
    const empty = fakeFetch([["/persisted/gw/getLive", { data: { schedule: { events: null } } }]]);
    expect(await liveDetail(deps({ fetch: empty, now }), lolMatch([LYON, GEN]))).toBeNull();
  });

  test("null on upstream failures, and the failure is cached briefly", async () => {
    const now = { value: at("2026-10-25T21:23:15Z") };
    const fetch = fakeFetch([["/persisted/gw/getLive", new Response("nope", { status: 500 })]]);
    const d = deps({ fetch, now });
    expect(await liveDetail(d, lolMatch([LYON, GEN]))).toBeNull();
    expect(await liveDetail(d, lolMatch([LYON, GEN]))).toBeNull();
    expect(fetch.calls).toHaveLength(1);

    const f = await lolFixtures();
    const noFrames = fakeFetch([
      ["/persisted/gw/getLive", f.live],
      ["/persisted/gw/getEventDetails", f.eventLive],
      [/\/window\//, () => new Response(null, { status: 204 })],
    ]);
    expect(await liveDetail(deps({ fetch: noFrames, now }), lolMatch([LYON, GEN]))).toBeNull();
    expect(noFrames.calls.filter((c) => c.url.includes("startingTime="))).toHaveLength(2);
  });
});

const AURORA = { name: "Aurora Five", acronym: "AUR" };
const SALT = { name: "Saltmarsh", acronym: "SLT" };
const dotaMatch = (teams, extra = {}) => ({ game: "dota2", status: "live", teams, gameNumber: null, beginAt: null, league: "Aurora League", ...extra });

const sequence = (bodies) => {
  let i = 0;
  return () => bodies[Math.min(i++, bodies.length - 1)];
};

describe("Dota 2 (Steam Web API)", () => {
  test("pairs deaths with kills between snapshots and reads the scoreboard", async () => {
    const a = await fixture("dota-steam-a.json");
    const b = await fixture("dota-steam-b.json");
    const fetch = fakeFetch([[/IDOTA2Match_570\/GetLiveLeagueGames\/v1\/\?key=steam-key$/, sequence([a, b])]]);
    const now = { value: at("2026-12-20T20:00:00Z") };
    const d = deps({ fetch, now, keys: { steam: "steam-key", grid: "" } });
    const match = dotaMatch([AURORA, SALT]);

    const first = await liveDetail(d, match);
    expect(first).toMatchObject({
      game: "dota2",
      exact: false,
      delayMs: 120000,
      sources: ["Steam Web API"],
      href: "https://www.opendota.com/matches/8123456789",
      clock: "30:55",
      gameNumber: 2,
      side: ["radiant", "dire"],
      alive: [5, 5],
      score: [21, 15],
      feed: [],
      rounds: [],
    });

    now.value += 20000;
    const second = await liveDetail(d, match);
    expect(second.clock).toBe("31:08");
    expect(second.alive).toEqual([4, 4]);
    expect(second.score).toEqual([22, 16]);
    expect(second.stats).toEqual({ gold: [56400, 53300], kills: [22, 16], towers: [6, 3], dragons: null, barons: null, netWorthLead: 3100 });
    expect(second.feed).toEqual([
      { t: "31:08", kind: "objective", team: 1, what: "roshan", detail: null, count: null },
      { t: "31:08", kind: "kill", team: 1, killer: "Mars", victim: "Rubick", assists: ["Pudge"], weapon: null, headshot: false },
      { t: "31:08", kind: "objective", team: 0, what: "tower", detail: null, count: 6 },
      { t: "31:08", kind: "kill", team: 0, killer: "Storm Spirit", victim: "Crystal Maiden", assists: ["Puck", "Lion"], weapon: null, headshot: false },
    ]);

    now.value += 20000;
    const third = await liveDetail(d, match);
    expect(third.feed).toHaveLength(4);
    expect(fetch.calls).toHaveLength(3);
  });

  test("flips everything when the match lists Dire first", async () => {
    const a = await fixture("dota-steam-a.json");
    const b = await fixture("dota-steam-b.json");
    const now = { value: at("2026-12-20T20:00:00Z") };
    const d = deps({ fetch: fakeFetch([[/GetLiveLeagueGames/, sequence([a, b])]]), now, keys: { steam: "k" } });
    const match = dotaMatch([SALT, AURORA]);
    await liveDetail(d, match);
    now.value += 20000;
    const detail = await liveDetail(d, match);
    expect(detail.side).toEqual(["dire", "radiant"]);
    expect(detail.score).toEqual([16, 22]);
    expect(detail.stats.netWorthLead).toBe(-3100);
    expect(detail.stats.towers).toEqual([3, 6]);
    expect(detail.feed.map((e) => e.team)).toEqual([0, 0, 1, 1]);
  });

  test("no kill from a death nobody was credited for, nothing across a long gap", async () => {
    const a = await fixture("dota-steam-a.json");
    const deny = clone(a);
    const game = deny.result.games[1];
    game.scoreboard.duration += 10;
    game.scoreboard.dire.players.find((p) => p.hero_id === 8).death += 1;
    const late = clone(await fixture("dota-steam-b.json"));
    late.result.games[1].scoreboard.duration += 400;
    const now = { value: at("2026-12-20T20:00:00Z") };
    const d = deps({ fetch: fakeFetch([[/GetLiveLeagueGames/, sequence([a, deny, late])]]), now, keys: { steam: "k" } });
    await liveDetail(d, dotaMatch([AURORA, SALT]));
    now.value += 20000;
    expect((await liveDetail(d, dotaMatch([AURORA, SALT]))).feed).toEqual([]);
    now.value += 20000;
    const after = await liveDetail(d, dotaMatch([AURORA, SALT]));
    expect(after.feed).toEqual([]);
    expect(after.clock).toBe("37:48");
  });

  test("falls back to OpenDota when Steam fails or has no such game", async () => {
    const od = await fixture("dota-opendota-live.json");
    const now = { value: at("2026-12-21T12:46:30Z") };
    const fetch = fakeFetch([
      [/GetLiveLeagueGames/, new Response("Forbidden", { status: 403 })],
      ["api.opendota.com/api/live", od],
    ]);
    const detail = await liveDetail(deps({ fetch, now, keys: { steam: "bad" } }), dotaMatch([{ name: "MODUS" }, { name: "Legends Gaming", acronym: "LG" }]));
    expect(detail).toEqual({
      game: "dota2",
      exact: true,
      delayMs: 900000,
      sources: ["OpenDota"],
      href: "https://www.opendota.com/matches/9159197929",
      clock: "23:00",
      gameNumber: null,
      map: null,
      side: ["dire", "radiant"],
      alive: [null, null],
      score: [9, 13],
      stats: { gold: null, kills: [9, 13], towers: null, dragons: null, barons: null, netWorthLead: -40 },
      rounds: [],
      feed: [],
    });
  });
});

describe("Dota 2 (OpenDota, no key)", () => {
  test("score, clock and net worth lead from /api/live, matched by team tag too", async () => {
    const od = await fixture("dota-opendota-live.json");
    const fetch = fakeFetch([["https://api.opendota.com/api/live", od]]);
    const match = dotaMatch([{ name: "Team V", acronym: "V" }, { name: "CyberHero", acronym: "CH" }]);
    const detail = await liveDetail(deps({ fetch, now: { value: at("2026-12-21T12:10:00Z") } }), match);
    expect(detail).toMatchObject({ score: [25, 33], clock: "32:56", side: ["radiant", "dire"], feed: [] });
    expect(detail.stats.netWorthLead).toBe(-23264);
    expect(fetch.calls.some((c) => c.url.includes("steampowered"))).toBe(false);
  });

  test("skips games OpenDota still lists after they ended", async () => {
    const od = await fixture("dota-opendota-live.json");
    const fetch = fakeFetch([["https://api.opendota.com/api/live", od]]);
    const match = dotaMatch([{ name: "Team V", acronym: "V" }, { name: "CyberHero", acronym: "CH" }]);
    expect(await liveDetail(deps({ fetch, now: { value: at("2026-12-21T12:46:30Z") } }), match)).toBeNull();
  });

  test("null when no live game has both teams, or the match is not live", async () => {
    const od = await fixture("dota-opendota-live.json");
    const now = { value: at("2026-12-21T12:46:30Z") };
    const fetch = fakeFetch([["api.opendota.com/api/live", od]]);
    expect(await liveDetail(deps({ fetch, now }), dotaMatch([{ name: "MODUS" }, { name: "Tundra Esports" }]))).toBeNull();
    expect(await liveDetail(deps({ fetch, now }), dotaMatch([{ name: "MODUS" }, { name: "Legends Gaming" }], { status: "finished" }))).toBeNull();
    const broken = fakeFetch([["api.opendota.com/api/live", new Response("rate limited", { status: 429 })]]);
    expect(await liveDetail(deps({ fetch: broken, now }), dotaMatch([{ name: "MODUS" }, { name: "Legends Gaming" }]))).toBeNull();
  });
});

const NOVA = { name: "Team Nova", acronym: "NOV" };
const BOREALIS = { name: "Borealis", acronym: "BOR" };
const gridFetch = (central, state) =>
  fakeFetch([
    ["https://api-op.grid.gg/central-data/graphql", central],
    ["https://api-op.grid.gg/live-data-feed/series-state/graphql", state],
  ]);
const csMatch = (teams, extra = {}) => ({ game: "cs2", status: "live", teams, gameNumber: 2, beginAt: at("2026-12-20T17:00:00Z"), league: "Horizon Masters", ...extra });

describe("CS2 (GRID Open Access)", () => {
  test("rounds, score, sides and players alive on the current map", async () => {
    const fetch = gridFetch(await fixture("grid-central-cs2.json"), await fixture("grid-state-cs2.json"));
    const now = { value: at("2026-12-20T18:30:00Z") };
    const detail = await liveDetail(deps({ fetch, now, keys: { grid: "grid-key" } }), csMatch([NOVA, BOREALIS]));
    expect(detail).toEqual({
      game: "cs2",
      exact: true,
      delayMs: 0,
      sources: ["GRID Open Access"],
      href: "https://grid.gg/open-access/",
      clock: "1:14",
      gameNumber: 2,
      map: "Mirage",
      side: ["CT", "T"],
      alive: [3, 2],
      score: [8, 11],
      stats: null,
      rounds: [
        { n: 19, winner: 0, how: "defuse", firstKill: "zephyr", multi: "3K", clutch: null },
        { n: 18, winner: 1, how: "detonate", firstKill: "Kestrel", multi: null, clutch: null },
        { n: 17, winner: 1, how: "elimination", firstKill: "Lyra", multi: null, clutch: null },
      ],
      feed: [],
    });
    expect(fetch.calls).toHaveLength(2);
    for (const call of fetch.calls) {
      expect(call.init.method).toBe("POST");
      expect(call.init.headers["x-api-key"]).toBe("grid-key");
    }
    const central = JSON.parse(fetch.calls[0].init.body);
    expect(central.variables.titles).toEqual(["28"]);
    expect(JSON.parse(fetch.calls[1].init.body)).toMatchObject({ variables: { id: "2900001" } });
    expect(JSON.parse(fetch.calls[1].init.body).query).toContain("... on SegmentTeamStateCs2 { winType }");
  });

  test("team order follows the match", async () => {
    const fetch = gridFetch(await fixture("grid-central-cs2.json"), await fixture("grid-state-cs2.json"));
    const now = { value: at("2026-12-20T18:30:00Z") };
    const detail = await liveDetail(deps({ fetch, now, keys: { grid: "k" } }), csMatch([BOREALIS, NOVA]));
    expect(detail.side).toEqual(["T", "CT"]);
    expect(detail.score).toEqual([11, 8]);
    expect(detail.alive).toEqual([2, 3]);
    expect(detail.rounds.map((r) => r.winner)).toEqual([1, 0, 0]);
  });

  test("no key, no request; GraphQL errors and unstarted series give null", async () => {
    const now = { value: at("2026-12-20T18:30:00Z") };
    const none = fakeFetch([]);
    expect(await liveDetail(deps({ fetch: none, now, keys: { grid: "" } }), csMatch([NOVA, BOREALIS]))).toBeNull();
    expect(none.calls).toHaveLength(0);

    const denied = fakeFetch([[/grid\.gg/, { errors: [{ message: "Requester unauthorized to make query", extensions: { errorType: "UNAUTHENTICATED" } }], data: null }]]);
    expect(await liveDetail(deps({ fetch: denied, now, keys: { grid: "bad" } }), csMatch([NOVA, BOREALIS]))).toBeNull();

    const waiting = await fixture("grid-state-cs2.json");
    waiting.data.seriesState.started = false;
    const fetch = gridFetch(await fixture("grid-central-cs2.json"), waiting);
    expect(await liveDetail(deps({ fetch, now, keys: { grid: "k" } }), csMatch([NOVA, BOREALIS]))).toBeNull();
    expect(await liveDetail(deps({ fetch, now, keys: { grid: "k" } }), csMatch([NOVA, BOREALIS], { status: "upcoming" }))).toBeNull();
    expect(await liveDetail(deps({ fetch, now, keys: { grid: "k" } }), csMatch([NOVA, { name: "Drift" }]))).toBeNull();
  });
});

describe("Valorant (Riot Games Open Access, powered by GRID)", () => {
  test("rounds with spike outcomes, five minutes late, using the Riot key when given", async () => {
    const fetch = gridFetch(await fixture("grid-central-valorant.json"), await fixture("grid-state-valorant.json"));
    const now = { value: at("2026-12-20T20:30:00Z") };
    const detail = await liveDetail(
      deps({ fetch, now, keys: { grid: "", riot: "riot-key" } }),
      { game: "valorant", status: "live", teams: [{ name: "Mistral", acronym: "MIS" }, { name: "Okapi", acronym: "OKP" }], gameNumber: null, beginAt: null, league: "Solstice" },
    );
    expect(detail).toMatchObject({
      game: "valorant",
      exact: true,
      delayMs: 300000,
      sources: ["Riot Games Open Access, powered by GRID"],
      clock: "0:41",
      gameNumber: 3,
      map: "Haven",
      side: ["defense", "attack"],
      alive: [4, 3],
      score: [10, 8],
      feed: [],
    });
    expect(detail.rounds).toEqual([
      { n: 18, winner: 0, how: "defuse", firstKill: "hush", multi: "3K", clutch: null },
      { n: 17, winner: 1, how: "elimination", firstKill: "Quill", multi: null, clutch: null },
      { n: 16, winner: 0, how: "elimination", firstKill: "Rook", multi: null, clutch: null },
      { n: 15, winner: 1, how: "detonate", firstKill: "Ivy", multi: null, clutch: null },
    ]);
    expect(fetch.calls[0].init.headers["x-api-key"]).toBe("riot-key");
    expect(JSON.parse(fetch.calls[0].init.body).variables.titles).toEqual(["6"]);
  });
});

describe("liveDetail guards", () => {
  test("Rocket League never has a remote feed", async () => {
    const fetch = fakeFetch([]);
    const now = { value: Date.now() };
    expect(await liveDetail(deps({ fetch, now }), { game: "rl", status: "live", teams: [{ name: "Tidal" }, { name: "Ember" }], gameNumber: 6, beginAt: null, league: "Coastline" })).toBeNull();
    expect(fetch.calls).toHaveLength(0);
  });

  test("bad input and throwing fetches give null, never an exception", async () => {
    const now = { value: at("2026-10-25T21:23:15Z") };
    const thrower = () => {
      throw new Error("boom");
    };
    expect(await liveDetail(deps({ fetch: thrower, now }), lolMatch([LYON, GEN]))).toBeNull();
    expect(await liveDetail({ cache: memoryCache() }, lolMatch([LYON, GEN]))).toBeNull();
    expect(await liveDetail(null, lolMatch([LYON, GEN]))).toBeNull();
    expect(await liveDetail(deps({ fetch: thrower, now }), null)).toBeNull();
    expect(await liveDetail(deps({ fetch: thrower, now }), { game: "lol", status: "live", teams: [LYON] })).toBeNull();
    expect(await liveDetail(deps({ fetch: thrower, now }), { game: "chess", status: "live", teams: [LYON, GEN] })).toBeNull();
    expect(await liveDetail(deps({ fetch: thrower, now }), { game: "lol", status: "soon", teams: [LYON, GEN] })).toBeNull();
    const garbage = fakeFetch([[/./, "<html>not json</html>"]]);
    expect(await liveDetail(deps({ fetch: garbage, now }), lolMatch([LYON, GEN]))).toBeNull();
  });

  test("works without a cache", async () => {
    const f = await lolFixtures();
    const now = { value: at("2026-10-25T21:23:15Z") };
    const detail = await liveDetail({ fetch: lolFetch(f), keys: {}, now: () => now.value }, lolMatch([LYON, GEN]));
    expect(detail.score).toEqual([4, 2]);
  });
});
