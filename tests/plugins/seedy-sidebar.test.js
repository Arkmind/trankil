import { beforeEach, describe, expect, test } from "bun:test";
import { fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const main = await loadPlugin("trankil-seedy");
const { slot, bank } = await loadPlugin("trankil-seedy-sidebar");
const frBank = await readLocale("trankil-seedy-sidebar", "fr");

const JF = "http://192.168.1.10:8096";
const KEY = "jf-secret-key";
const id = (n) => n.toString(16).padStart(32, "0");
const USER = id(0xabc);
const TAG = "0123456789abcdef0123456789abcdef";
const BRIDGE = Symbol.for("trankil.seedy.bridge");
const ticks = (seconds) => seconds * 1e7;

const STARDUST = {
  Id: id(1), Name: "Stardust", Type: "Movie", ProductionYear: 2007, RunTimeTicks: ticks(7620),
  ImageTags: { Primary: TAG, Thumb: TAG }, UserData: { PlaybackPositionTicks: ticks(2832) },
};
const THEORY = { Id: id(3), Name: "The Theory of Everything", Type: "Movie", ProductionYear: 2014, RunTimeTicks: ticks(7380), UserData: {} };
const DAREDEVIL = { Id: id(2), Name: "Daredevil", Type: "Series", ProductionYear: 2015, ChildCount: 3, BackdropImageTags: [TAG], UserData: {} };
const EPISODE = {
  Id: id(24), Name: "Cut Man", Type: "Episode", SeriesName: "Daredevil", SeriesId: id(2), ParentIndexNumber: 1, IndexNumber: 2,
  RunTimeTicks: ticks(3240), UserData: { PlaybackPositionTicks: ticks(1200) },
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const TOKEN = "seedy-user-token-0123456789abcdef";

const _seedy = (url, init, seedyResume) => {
  if (!String(init?.headers?.Authorization || "").includes(`Token="${TOKEN}"`)) return json({}, 401);
  if (url.pathname === "/Users/Me") return { Id: USER, Name: "Sam" };
  if (url.pathname === "/Seedy/Me") return { isAdmin: true, requests: { connected: false }, media: {} };
  if (url.pathname === "/Seedy/Home/Continue") return { Items: seedyResume };
  throw new Error(`Unexpected Seedy call ${url.pathname}`);
};

const server = ({ resume = [STARDUST], credited = [STARDUST, THEORY, DAREDEVIL], down = false, seedy = false, seedyResume = [EPISODE] } = {}) =>
  fakeFetch([
    [
      /^http:\/\/192\.168\.1\.10:8096\//,
      (href, init) => {
        const url = new URL(href);
        const q = url.searchParams;
        if (down) return json({}, 500);
        if (url.pathname === "/Seedy/Client") return seedy ? { name: "Seedy", version: "1.2.0", api: 1 } : json({}, 404);
        if (url.pathname === "/Users/Me" && String(init?.headers?.Authorization || "").includes(KEY)) return json({}, 400);
        if (seedy && (url.pathname.startsWith("/Seedy/") || url.pathname === "/Users/Me")) return _seedy(url, init, seedyResume);
        const auth = String(init?.headers?.Authorization || "");
        if (!auth.includes(KEY) && !auth.includes(TOKEN)) return json({}, 401);
        if (url.pathname === "/Items" && q.get("fields") === "OriginalTitle") return { Items: [STARDUST, THEORY, DAREDEVIL] };
        if (url.pathname === "/Items" && q.get("includeItemTypes") === "Person") {
          return { Items: [{ Id: id(50), Name: "Charlie Cox" }, { Id: id(52), Name: "Zendaya" }].slice(Number(q.get("startIndex")) || 0) };
        }
        if (url.pathname === "/Items" && q.get("personIds") === id(50)) return { Items: credited };
        if (url.pathname === "/UserItems/Resume") return { Items: resume };
        throw new Error(`Unexpected call ${url.pathname}?${q}`);
      },
    ],
  ]);

const configure = async (settings = {}, fetch = server()) => {
  main.slot.init(fakePluginContext({ fetch, pluginId: "trankil-seedy" }));
  main.slot.configure({ serverUrl: JF, apiKey: KEY, userId: USER, publicUrl: "https://seedy.home", showEveryone: "false", ...settings });
  await main.mod.refreshLibrary({ fetch }, { force: true });
};

const render = async (query, { authenticated = true, fetch = server(), translations = bank, locale = "en-US" } = {}) => {
  const out = await slot.execute(query, fakeContext({ fetch, authenticated, locale }));
  return { raw: out.html, html: resolveTemplates(out.html, translations) };
};

beforeEach(async () => {
  await configure();
});

describe("trankil-seedy-sidebar", () => {
  test("sits in the right column, with a choice of above or below", () => {
    expect(slot.position).toBe("above-sidebar");
    expect(slot.slotPositions).toEqual(["above-sidebar", "below-sidebar"]);
    expect(slot.settingsSchema).toBeUndefined();
  });

  test("triggers on people in the library only", () => {
    expect(slot.trigger("charlie cox")).toBe(true);
    expect(slot.trigger("Charlie Cox")).toBe(true);
    for (const query of ["stardust", "charlie", "cox", "zendaya", "charlie cox interview", "weather tomorrow", ""]) {
      expect(slot.trigger(query)).toBe(false);
    }
  });

  test("does nothing without the main Seedy plugin", () => {
    const saved = globalThis[BRIDGE];
    delete globalThis[BRIDGE];
    try {
      expect(slot.trigger("charlie cox")).toBe(false);
    } finally {
      globalThis[BRIDGE] = saved;
    }
  });

  test("shows the title in progress with resume, open and the rest", async () => {
    const { html } = await render("charlie cox");
    expect(html).toContain('data-tk="seedy-panel"');
    expect(html).toContain("On your server");
    expect(html).toContain("Stardust");
    expect(html).toContain("Paused at 47:12 · 1 h 19 min left");
    expect(html).toContain('aria-valuenow="37"');
    expect(html).toContain(`href="https://seedy.home/play/${id(1)}"`);
    expect(html).toContain(">Resume<");
    expect(html).toContain(`href="https://seedy.home/details/${id(1)}"`);
    expect(html).toContain("Also on your server: The Theory of Everything and Daredevil · 3 seasons.");
    expect(html).toContain(`/api/plugin/trankil-seedy/img?id=${id(1)}&amp;k=t&amp;w=240&amp;v=${TAG}`);
    expect(html).toContain("Seedy · seedy.home");
    expect(html).not.toContain("{{ t:");
    expect(html).not.toContain("192.168.1.10");
    expect(html).not.toContain(KEY);
  });

  test("an episode in progress resumes the episode and opens the show", async () => {
    const { html } = await render("charlie cox", { fetch: server({ resume: [EPISODE] }) });
    expect(html).toContain("S1 · E2 · Paused at 20:00 · 34 min left");
    expect(html).toContain(`href="https://seedy.home/play/${id(24)}"`);
    expect(html).toContain(`href="https://seedy.home/details/${id(2)}"`);
    expect(html).toContain("Also on your server: Stardust and The Theory of Everything.");
  });

  test("with Seedy and its sign-in, the title in progress comes from Seedy's continue watching", async () => {
    const fetch = server({ seedy: true });
    await configure({ seedyToken: TOKEN }, fetch);
    const { html } = await render("charlie cox", { fetch });
    expect(html).toContain("S1 · E2 · Paused at 20:00 · 34 min left");
    expect(html).not.toContain(TOKEN);
    expect(fetch.calls.some((c) => c.url.includes("/Seedy/Home/Continue"))).toBe(true);
    expect(fetch.calls.some((c) => c.url.includes("/UserItems/Resume"))).toBe(false);
  });

  test("with a Seedy personal API key as the only key, the user comes from the key", async () => {
    const fetch = server({ seedy: true });
    await configure({ apiKey: TOKEN, userId: "" }, fetch);
    await new Promise((r) => setTimeout(r, 10));
    await main.mod.refreshLibrary({ fetch }, { force: true });
    const { html } = await render("charlie cox", { fetch });
    expect(html).toContain("S1 · E2 · Paused at 20:00 · 34 min left");
    expect(html).not.toContain(TOKEN);
    const credits = fetch.calls.find((c) => c.url.includes(`personIds=${id(50)}`));
    expect(new URL(credits.url).searchParams.get("userId")).toBe(USER);
  });

  test("nothing in progress: play the latest title", async () => {
    const { html } = await render("charlie cox", { fetch: server({ resume: [], credited: [THEORY, DAREDEVIL] }) });
    expect(html).toContain("2014 · 2 h 3 min");
    expect(html).toContain(">Play<");
  });

  test("private by default, open with show to everyone", async () => {
    expect((await render("charlie cox", { authenticated: false })).raw).toBe("");
    await configure({ showEveryone: "true" });
    expect((await render("charlie cox", { authenticated: false })).html).toContain("Stardust");
  });

  test("French", async () => {
    slot.t = makeTranslate(frBank);
    try {
      const { html } = await render("charlie cox", { translations: frBank, locale: "fr-FR" });
      expect(html).toContain("Sur votre serveur");
      expect(html).toContain("En pause à 47:12 · encore 1 h 19 min");
      expect(html).toContain("Aussi sur votre serveur : The Theory of Everything et Daredevil · 3 saisons.");
    } finally {
      slot.t = makeTranslate(bank);
    }
  });

  test("renders nothing when Jellyfin fails", async () => {
    expect((await render("charlie cox", { fetch: server({ down: true }) })).raw).toBe("");
  });
});
