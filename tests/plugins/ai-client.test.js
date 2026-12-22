import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { PLUGINS_DIR } from "../../scripts/sync-kit.mjs";
import { loadPlugin, readLocale } from "../helpers.js";

const FOLDER = "trankil-ai";
const DIR = join(PLUGINS_DIR, FOLDER);
const { mod } = await loadPlugin(FOLDER);
const en = await readLocale(FOLDER, "en");
const fr = await readLocale(FOLDER, "fr");
const groups = await import(pathToFileURL(join(DIR, "lib/groups.js")).href);
const code = await readFile(join(DIR, "script.js"), "utf-8");
const client = new Function(
  "__PLUGIN_ID__",
  "t",
  `${code}\nreturn { SECTION_IDS, ICON_PATHS, _rows, _timeline, _readGroups, _readSections, _readLabels, _toolChoice, _enabledTools, _storeChoice, _turnAll, _sectionsOf, _menu, _fold, _toolName, _enterSends, _chatBody, _readStep, _endStep, _addSources, _crumbs, _plural, _chatKey, _packChat, _unpackChat, _keepChats, _urlMode, _readLangs, _voice };`,
)(FOLDER, () => "");

const _at = (node, key) => key.split(".").reduce((value, part) => value?.[part], node);
const _strings = (bank) => Object.fromEntries(Object.keys(mod.CLIENT_KEYS).map((key) => [key, _at(bank["trankil-ai-slot"].client, key)]));
const EN = { S: _strings(en), locale: "en-US" };
const FR = { S: _strings(fr), locale: "fr-FR" };

const done = (i, tool, call, info, ms = 100) => ({ i, tool, call, st: "done", ms, info, at: 0 });
const failed = (i, tool, call, ms = 100) => ({ i, tool, call, st: "failed", ms, info: {}, at: 0 });
const running = (i, tool, call) => ({ i, tool, call, st: "run", ms: 0, info: null, at: 0 });
const turnOf = (over = {}) => ({ status: "done", ms: 2400, pageN: 41, pageMs: 120, steps: [], write: { at: 0, ms: 400 }, stepOpen: {}, runOpen: undefined, ...over });
const rowOf = (model, tool) => model.rows.find((row) => row.tool === tool);
const num = (locale, value, options) => new Intl.NumberFormat(locale, options).format(value);

const SAMPLE = [
  done(0, "tmdb", 'tmdb.person_credits("Charlie Cox")', { summary: "14 credits, from 2004 to 2025" }, 300),
  done(1, "web", 'search("charlie cox best known role")', { query: "charlie cox best known role", engines: ["Google", "Brave"], links: 20, fresh: [] }, 500),
  done(2, "web", 'search("charlie cox first lead")', { query: "charlie cox first lead", engines: ["Brave", "DuckDuckGo", "Mojeek"], links: 16, fresh: [{ n: 42, host: "imdb.com" }] }, 400),
  done(3, "show", "show_titles(3)", { count: 3 }, 5),
  done(4, "read", "read(1)", { n: 1, site: "Wikipedia", url: "https://en.wikipedia.org/wiki/Charlie_Cox", page: true }, 350),
  done(5, "read", "read(42)", { n: 42, site: "IMDb", url: "https://www.imdb.com/name/nm1782299/", page: false }, 250),
  done(6, "seedy", 'seedy.search(person: "Charlie Cox")', { summary: "3 on your server · 11 missing · Stardust paused at 47:12" }, 100),
];

describe("trankil-ai client: steps", () => {
  test("consecutive web searches and opened pages merge into one row, show_titles is left out", () => {
    const rows = client._rows(SAMPLE);
    expect(rows.map((row) => [row.key, row.steps.length])).toEqual([["tmdb:0", 1], ["web:1", 2], ["read:4", 2], ["seedy:6", 1]]);
    const apart = client._rows([done(0, "web", "", {}), done(1, "tmdb", "", {}), done(2, "web", "", {}), done(3, "calc", "", {}), done(4, "calc", "", {})]);
    expect(apart.map((row) => row.key)).toEqual(["web:0", "tmdb:1", "web:2", "calc:3", "calc:4"]);
  });

  test("a finished answer, in English", () => {
    const model = client._timeline(EN, turnOf({ steps: SAMPLE }), { cited: [1, 2, 4, 42], latest: true, results: [] });
    expect(model.hidden).toBe(false);
    expect(model.state).toBe("done");
    expect(model.title).toBe("Used 4 tools · 2.4 s");
    expect(model.used).toEqual(["tmdb", "web", "read", "seedy"]);
    expect(model.open).toBe(true);
    expect(model.rows.map((row) => row.tool)).toEqual(["page", "tmdb", "web", "read", "seedy", "write"]);
    expect(rowOf(model, "page")).toMatchObject({ st: "done", label: "Read this page", detail: "41 results, used 3", time: "", body: null });
    expect(rowOf(model, "tmdb")).toMatchObject({
      label: "TMDB",
      detail: "14 credits, from 2004 to 2025",
      time: "0.3 s",
      open: false,
      body: { type: "call", call: 'tmdb.person_credits("Charlie Cox")', result: "14 credits, from 2004 to 2025" },
    });
    expect(rowOf(model, "web")).toMatchObject({
      label: "Searched the web",
      detail: "2 queries",
      time: "0.9 s",
      open: true,
      body: { type: "web", queries: ["charlie cox best known role", "charlie cox first lead"], engines: "Sent through Google · Brave · DuckDuckGo · Mojeek", result: "36 links, 1 new: imdb.com" },
    });
    expect(rowOf(model, "read")).toMatchObject({ label: "Opened 2 pages", detail: "Wikipedia, IMDb", time: "0.6 s", open: false });
    expect(rowOf(model, "read").body.pages.map(({ l, url, tag }) => ({ l, url, tag }))).toEqual([
      { l: "W", url: "en.wikipedia.org › wiki › Charlie_Cox", tag: "Result 1" },
      { l: "I", url: "imdb.com › name › nm1782299", tag: "New · 42" },
    ]);
    expect(rowOf(model, "seedy")).toMatchObject({
      label: "Seedy library",
      detail: "3 on your server · 11 missing · Stardust paused at 47:12",
      open: true,
      body: { type: "call", result: "3 on your server · 11 missing · Stardust paused at 47:12" },
    });
    expect(rowOf(model, "write")).toMatchObject({ st: "done", label: "Wrote the answer", detail: "4 sources", time: "0.4 s" });
  });

  test("the same answer in French", () => {
    const model = client._timeline(FR, turnOf({ steps: SAMPLE }), { cited: [1, 2, 4, 42], latest: true, results: [] });
    expect(model.title).toBe("4 outils utilisés · 2,4 s");
    expect(rowOf(model, "page")).toMatchObject({ label: "Page lue", detail: "41 résultats, 3 utilisés", time: "" });
    expect(rowOf(model, "tmdb")).toMatchObject({ label: "TMDB", detail: "14 credits, from 2004 to 2025" });
    expect(rowOf(model, "web")).toMatchObject({
      label: "Recherche web effectuée",
      detail: "2 requêtes",
      body: { engines: "Via Google · Brave · DuckDuckGo · Mojeek", result: "36 liens, 1 nouveau : imdb.com" },
    });
    expect(rowOf(model, "read")).toMatchObject({ label: "2 pages ouvertes", detail: "Wikipedia, IMDb" });
    expect(rowOf(model, "read").body.pages.map((page) => page.tag)).toEqual(["Résultat 1", "Nouveau · 42"]);
    expect(rowOf(model, "seedy")).toMatchObject({ label: "Bibliothèque Seedy", body: { type: "call", call: 'seedy.search(person: "Charlie Cox")' } });
    expect(rowOf(model, "write")).toMatchObject({ label: "Réponse rédigée", detail: "4 sources", time: "0,4 s" });
  });

  test("an answer without tools, and the singular forms", () => {
    const one = client._timeline(EN, turnOf({ pageN: 1, ms: 1200 }), { cited: [1], latest: true });
    expect(one.title).toBe("Answered from this page · 1.2 s");
    expect(one.used).toEqual([]);
    expect(rowOf(one, "page").detail).toBe("1 result, used 1");
    expect(rowOf(one, "write").detail).toBe("1 source");
    const single = client._timeline(EN, turnOf({ steps: [done(0, "read", "read(3)", { n: 3, site: "Letterboxd", url: "https://letterboxd.com/actor/charlie-cox/", page: true })] }), { cited: [] });
    expect(single.title).toBe("Used 1 tool · 2.4 s");
    expect(rowOf(single, "read")).toMatchObject({ label: "Opened a page", detail: "Letterboxd" });
    expect(rowOf(single, "write").detail).toBe("");
    expect(rowOf(single, "page").detail).toBe("41 results");
    expect(client._timeline(FR, turnOf({ steps: [done(0, "read", "", { n: 3, site: "Letterboxd", page: true })] }), {}).rows[1].label).toBe("Une page ouverte");
  });

  test("while it works: spinner rows, no times, always open", () => {
    const waiting = client._timeline(EN, turnOf({ status: "wait", pageMs: null, write: null }), { latest: false });
    expect(waiting).toMatchObject({ state: "run", title: "Working · step 1", open: true });
    expect(waiting.rows).toEqual([{ key: "page", tool: "page", st: "run", label: "Reading this page…", detail: "", time: "", body: null, open: false }]);
    const busy = client._timeline(EN, turnOf({ status: "wait", write: null, steps: [done(0, "web", 's("a")', { query: "a", links: 3 }), running(1, "tmdb", "tmdb.title_info()")] }), { latest: false });
    expect(busy.title).toBe("Working · step 3");
    expect(busy.used).toEqual(["web"]);
    expect(rowOf(busy, "page")).toMatchObject({ detail: "41 results", time: "" });
    expect(rowOf(busy, "tmdb")).toMatchObject({ st: "run", label: "TMDB…", detail: "", time: "", body: null });
    const reading = client._timeline(EN, turnOf({ status: "wait", write: null, steps: [done(0, "read", "", { n: 1, page: true }), running(1, "read", "")] }), {});
    expect(rowOf(reading, "read")).toMatchObject({ st: "run", label: "Opening 2 pages…" });
    const writing = client._timeline(FR, turnOf({ status: "stream", write: { at: 0, ms: null } }), {});
    expect(writing.title).toBe("En cours · étape 2");
    expect(rowOf(writing, "write")).toMatchObject({ st: "run", label: "Rédaction de la réponse…", time: "" });
    const between = client._timeline(EN, turnOf({ status: "wait", write: null, steps: [done(0, "calc", "1+1", { what: "math", expr: "1+1", value: 2 }), running(1, "show", "show_titles()")] }), {});
    expect(between.title).toBe("Working · step 3");
    expect(between.rows.map((row) => row.tool)).toEqual(["page", "calc"]);
  });

  test("older turns fold once done, unless the visitor opened them", () => {
    expect(client._timeline(EN, turnOf(), { latest: false }).open).toBe(false);
    expect(client._timeline(EN, turnOf({ runOpen: true }), { latest: false }).open).toBe(true);
    expect(client._timeline(EN, turnOf({ runOpen: false }), { latest: true }).open).toBe(false);
    const steps = [done(0, "web", "s()", { query: "q", links: 1 }), done(1, "tmdb", "t()", { what: "credits", count: 2 })];
    const model = client._timeline(EN, turnOf({ steps, stepOpen: { "web:0": false, "tmdb:1": true } }), {});
    expect([rowOf(model, "web").open, rowOf(model, "tmdb").open]).toEqual([false, true]);
  });

  test("stopped: the running step says so, and the title names the step", () => {
    const early = client._timeline(EN, turnOf({ status: "stopped", pageMs: null, write: null }), {});
    expect(early).toMatchObject({ state: "stopped", title: "Stopped at step 1" });
    expect(early.rows[0]).toMatchObject({ st: "cut", label: "Read this page", detail: "stopped", time: "" });
    const mid = client._timeline(EN, turnOf({ status: "stopped", write: null, steps: [done(0, "tmdb", "t()", { what: "credits", count: 14 }), { ...running(1, "web", 's("x")'), st: "cut" }] }), {});
    expect(mid.title).toBe("Stopped at step 3");
    expect(rowOf(mid, "web")).toMatchObject({ st: "cut", label: "Searched the web", detail: "stopped", body: null, time: "" });
    const writing = client._timeline(FR, turnOf({ status: "stopped", write: { at: 0, ms: 300 } }), {});
    expect(writing.title).toBe("Arrêté à l’étape 2");
    expect(rowOf(writing, "write")).toMatchObject({ st: "cut", label: "Réponse rédigée", detail: "arrêt demandé" });
  });

  test("failed steps and failed turns", () => {
    const model = client._timeline(EN, turnOf({ steps: [failed(0, "web", 's("x")', 800), done(1, "read", "read(9)", { n: 9, failed: true })] }), {});
    expect(rowOf(model, "web")).toMatchObject({ st: "failed", label: "Searched the web", detail: "failed", time: "0.8 s", body: null });
    expect(rowOf(model, "read")).toMatchObject({ st: "failed", detail: "failed", body: null });
    expect(model.used).toEqual(["web", "read"]);
    const mixed = client._timeline(EN, turnOf({ steps: [done(0, "read", "", { n: 1, site: "Wikipedia", page: true }), done(1, "read", "", { n: 9, failed: true })] }), { results: [] });
    expect(rowOf(mixed, "read")).toMatchObject({ st: "done", label: "Opened a page", detail: "Wikipedia" });
    expect(rowOf(mixed, "read").body.pages.map((page) => [page.tag, page.failed])).toEqual([["Result 1", false], ["Could not open", true]]);
    expect(client._timeline(EN, turnOf({ status: "error", pageMs: null, write: null }), {})).toEqual({ hidden: true });
    const broken = client._timeline(FR, turnOf({ status: "error", write: null, steps: [{ ...running(0, "seedy", "seedy.search()"), st: "cut" }] }), {});
    expect(broken).toMatchObject({ state: "failed", title: "Échec à l’étape 2" });
    expect(rowOf(broken, "seedy").detail).toBe("échec");
  });

  test("read pages fall back on the numbered results for their address", () => {
    const results = [{ n: 1, title: "Kin", url: "https://www.rte.ie/kin/cast/", site: "rte.ie" }];
    const model = client._timeline(EN, turnOf({ steps: [done(0, "read", "read(1)", { n: 1, page: true })] }), { results });
    expect(rowOf(model, "read").body.pages[0]).toMatchObject({ l: "R", url: "rte.ie › kin › cast", tag: "Result 1", title: "https://www.rte.ie/kin/cast/" });
    expect(client._crumbs("https://example.org/a%20b/c")).toBe("example.org › a b › c");
    expect(client._crumbs("not a url")).toBe("");
  });
});

describe("trankil-ai client: widget steps", () => {
  const one = (L, step, over = {}) => client._timeline(L, turnOf({ steps: [step], ...over }), {}).rows[1];
  const texts = (value) => (typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(texts) : []);
  const SHELVES = { ...EN, tools: { labels: { shelves: { name: "My shelves", desc: "Books on my shelves" } } } };

  test("a widget's step shows its tool name, its call and the widget's own summary", () => {
    expect(one(EN, done(0, "weather", 'weather("Lyon")', { summary: "12 °C, light rain in Lyon" }, 640))).toEqual({
      key: "weather:0",
      tool: "weather",
      st: "done",
      label: "Weather & air",
      detail: "12 °C, light rain in Lyon",
      time: "0.6 s",
      body: { type: "call", call: 'weather("Lyon")', result: "12 °C, light rain in Lyon" },
      open: false,
    });
    expect(one(FR, done(0, "weather", 'weather("Lyon")', { summary: "12 °C, pluie légère à Lyon" }))).toMatchObject({ label: "Météo et air", detail: "12 °C, pluie légère à Lyon" });
    expect(one(FR, running(0, "trains", 'trains("Lyon Part-Dieu")'))).toMatchObject({ st: "run", label: "Trains…", detail: "", body: null });
    expect(one(EN, running(0, "wiki", "w()")).label).toBe("Wikipedia & Wikidata…");
  });

  test("without a summary the call stands alone, and without either there is nothing to open", () => {
    expect(one(EN, done(0, "calc", "2+2", {}))).toMatchObject({ label: "Calculator", detail: "", body: { type: "call", call: "2+2", result: "" } });
    expect(one(EN, done(0, "calc", "", { summary: "  4\n " }))).toMatchObject({ detail: "4", body: { type: "call", call: "", result: "4" } });
    expect(one(EN, done(0, "calc", "", {}))).toMatchObject({ detail: "", body: null, open: false });
    expect(one(EN, done(0, "calc", "", { summary: "x".repeat(400) })).detail).toHaveLength(200);
  });

  test("a failed or stopped widget step keeps its name", () => {
    expect(one(EN, failed(0, "markets", 'market("CAC 40")', 900))).toMatchObject({ st: "failed", label: "Markets", detail: "failed", time: "0.9 s", body: null });
    expect(one(FR, failed(0, "markets", "m()"))).toMatchObject({ label: "Marchés", detail: "échec" });
    expect(one(EN, { ...running(0, "flights", "f()"), st: "cut" }, { status: "stopped", write: null })).toMatchObject({ st: "cut", label: "Flights", detail: "stopped", body: null });
  });

  test("a group outside the catalogue takes the widget's own label, or its id", () => {
    expect(one(SHELVES, done(0, "shelves", 'shelf("dune")', { summary: "On the second shelf" }))).toMatchObject({ label: "My shelves", detail: "On the second shelf" });
    expect(one(SHELVES, running(0, "shelves", "")).label).toBe("My shelves…");
    expect(one(EN, done(0, "shelves", "", { summary: "x" })).label).toBe("shelves");
    expect(client._toolName(SHELVES, "weather")).toBe("Weather & air");
    expect(client._toolName({ ...EN, tools: { labels: { constructor: { name: "Hijack" } } } }, "constructor")).toBe("Hijack");
    expect(client._toolName(EN, "constructor")).toBe("constructor");
  });

  test("odd or missing info never leaks placeholders or raw values", () => {
    const infos = [{}, { summary: 5 }, { summary: { a: 1 } }, { summary: ["x"] }, { summary: null }, { query: 5, engines: "Google", links: -3, fresh: "x" }, { n: "3", site: 4, url: "javascript:alert(1)" }];
    for (const L of [EN, FR, SHELVES]) {
      for (const tool of ["web", "read", "wiki", "tmdb", "seedy", "weather", "shelves", "page", "write"]) {
        for (const info of infos) {
          for (const row of client._timeline(L, turnOf({ steps: [done(0, tool, "x()", info), done(1, tool, "y()", info)] }), { cited: [1] }).rows) {
            for (const text of texts(row)) {
              expect(text).not.toContain("{");
              expect(text).not.toMatch(/undefined|null|NaN|javascript:|\[object/);
            }
            expect(typeof row.label).toBe("string");
            expect(row.label.length).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  test("every group has its icon, and the numbers follow the language", () => {
    for (const group of [...groups.CATALOG, "page", "write"]) expect(Object.hasOwn(client.ICON_PATHS, group)).toBe(true);
    expect(client._plural(FR, "n.results", 1234)).toBe(`${num("fr-FR", 1234)} résultats`);
  });
});

describe("trankil-ai client: the server's events", () => {
  test("steps are validated when they start and when they end", () => {
    expect(client._readStep({ i: 2, tool: "web", call: "x".repeat(400) }, 10)).toEqual({ i: 2, tool: "web", call: "x".repeat(300), st: "run", ms: 0, info: null, at: 10 });
    expect(client._readStep({ i: 0, tool: "show" }, 0)).toMatchObject({ tool: "show", call: "" });
    expect(client._readStep({ i: -1, tool: "web" }, 0)).toBe(null);
    expect(client._readStep({ i: 1.5, tool: "web" }, 0)).toBe(null);
    expect(client._readStep({ i: 1, tool: "weather", call: 'weather("Lyon")' }, 0)).toMatchObject({ tool: "weather", call: 'weather("Lyon")' });
    expect(client._readStep({ i: 1, tool: "my-shelves" }, 0)).toMatchObject({ tool: "my-shelves" });
    for (const tool of ["Web", "x", "__proto__", "../x", "a b", "a".repeat(31), 5, null]) expect(client._readStep({ i: 1, tool }, 0)).toBe(null);
    const turn = { steps: [client._readStep({ i: 0, tool: "web", call: "s()" }, 100), client._readStep({ i: 1, tool: "read", call: "r()" }, 200)] };
    expect(client._endStep(turn, { i: 0, ok: true, ms: 870, info: { query: "q" } }, 999)).toBe(true);
    expect(turn.steps[0]).toMatchObject({ st: "done", ms: 870, info: { query: "q" } });
    expect(client._endStep(turn, { i: 0, ok: false, ms: 5 }, 999)).toBe(false);
    expect(client._endStep(turn, { i: 1, ok: false, ms: "slow", info: { n: 1 } }, 650)).toBe(true);
    expect(turn.steps[1]).toMatchObject({ st: "failed", ms: 450, info: {} });
    expect(client._endStep(turn, { i: 7, ok: true }, 0)).toBe(false);
    const odd = { steps: [client._readStep({ i: 0, tool: "calc" }, 0)] };
    client._endStep(odd, { i: 0, ok: true, ms: 1, info: ["x"] }, 0);
    expect(odd.steps[0].info).toEqual({});
  });

  test("results found by the model's own web search are marked", () => {
    const state = { results: [{ n: 1, title: "A", url: "https://a.example/", site: "a.example" }], extras: [] };
    client._addSources(state, { from: 2, rows: [["IMDb page", "https://www.imdb.com/name/nm1/", "IMDb"]], x: "sealed", tool: "web" });
    client._addSources(state, { from: 3, rows: [["Wiki", "https://en.wikipedia.org/wiki/X", ""]], x: "sealed2", tool: "wiki" });
    expect(state.results.slice(1)).toEqual([
      { n: 2, title: "IMDb page", url: "https://www.imdb.com/name/nm1/", site: "IMDb", found: true },
      { n: 3, title: "Wiki", url: "https://en.wikipedia.org/wiki/X", site: "en.wikipedia.org", found: false },
    ]);
    expect(state.extras).toEqual(["sealed", "sealed2"]);
  });
});

describe("trankil-ai client: the Tools choice", () => {
  const AVAILABLE = ["web", "read", "wiki", "weather", "trains", "markets", "calc", "shelves"];
  const SECTIONS = { web: "search", read: "search", wiki: "search", weather: "live", trains: "live", markets: "live", calc: "everyday", shelves: "more" };
  const LABELS = { shelves: { name: "My shelves", desc: "Books on my shelves" } };
  const menuOf = (L, choice = {}, over = {}) => {
    const tools = { available: AVAILABLE, off: ["markets"], sections: SECTIONS, labels: LABELS, ...over };
    return { ...L, pageCount: 41, tools: { ...tools, choice: client._toolChoice(tools.available, tools.off, choice) } };
  };
  const visible = (model) => model.sections.flatMap((section) => section.items.map((item) => item.group));

  test("the card's groups are any widget's group ids, deduplicated, in the server's order", () => {
    expect(client._readGroups('["web","read","weather","web","shelves","my-shelves"]')).toEqual(["web", "read", "weather", "shelves", "my-shelves"]);
    expect(client._readGroups('["Web","x","__proto__","../x",5,null,"a b","ok"]')).toEqual(["ok"]);
    expect(client._readGroups(JSON.stringify(Array.from({ length: 100 }, (_, i) => `g${i}`)))).toHaveLength(64);
    expect(client._readGroups("[]")).toEqual([]);
    expect(client._readGroups('{"web":true}')).toEqual([]);
    expect(client._readGroups("not json")).toEqual([]);
    expect(client._readGroups(undefined)).toEqual([]);
  });

  test("sections and labels are read for the available groups only", () => {
    const sections = client._readSections('{"web":"search","weather":"live","odd":"live","shelves":"nowhere","calc":5,"__proto__":"code"}', ["web", "weather", "shelves", "calc", "trains"]);
    expect(sections).toEqual({ web: "search", weather: "live", shelves: "more", calc: "more", trains: "more" });
    expect(client._readSections("junk", ["web"])).toEqual({ web: "more" });
    const labels = client._readLabels(
      JSON.stringify({ shelves: { name: "  My   shelves ", desc: "Books\non my shelves" }, nameless: { desc: "x" }, gone: { name: "Gone" }, long: { name: "n".repeat(200), desc: { x: 1 } } }),
      ["shelves", "nameless", "long"],
    );
    expect(labels).toEqual({ shelves: { name: "My shelves", desc: "Books on my shelves" }, long: { name: "n".repeat(80), desc: "" } });
    expect(client._readLabels("[1]", ["shelves"])).toEqual({});
    expect(client._sectionsOf({ available: AVAILABLE, sections: SECTIONS })).toEqual([
      { id: "search", groups: ["web", "read", "wiki"] },
      { id: "live", groups: ["weather", "trains", "markets"] },
      { id: "everyday", groups: ["calc"] },
      { id: "more", groups: ["shelves"] },
    ]);
  });

  test("defaults, the stored choice, and groups this page does not offer", () => {
    const available = ["web", "read", "tmdb", "markets"];
    expect(client._toolChoice(available, ["markets"], {})).toEqual({ web: true, read: true, tmdb: true, markets: false });
    expect(client._toolChoice(available, ["markets"], null)).toEqual({ web: true, read: true, tmdb: true, markets: false });
    expect(client._toolChoice(available, ["markets"], ["web"])).toEqual({ web: true, read: true, tmdb: true, markets: false });
    const stored = { markets: true, web: false, read: "yes", seerr: true, bogus: true };
    const choice = client._toolChoice(available, ["markets"], stored);
    expect(choice).toEqual({ web: false, read: true, tmdb: true, markets: true });
    expect(client._enabledTools(available, choice)).toEqual(["read", "tmdb", "markets"]);
    expect(client._enabledTools([], choice)).toEqual([]);
    expect(client._toolChoice(["constructor"], [], {})).toEqual({ constructor: true });
  });

  test("storing keeps every known choice, even for widgets this page does not offer, and drops the rest", () => {
    expect(client._storeChoice({ web: false, seerr: true, "Bad key": true, read: "x" }, { markets: true })).toEqual({ web: false, seerr: true, markets: true });
    expect(client._storeChoice({ web: false }, { web: true })).toEqual({ web: true });
    expect(client._storeChoice("junk", { calc: false })).toEqual({ calc: false });
    expect(client._storeChoice({}, { "evil key": true, __proto__: true })).toEqual({});
    expect(client._storeChoice({ trains: true }, { weather: false, markets: 1 })).toEqual({ trains: true, weather: false, markets: false });
    expect(client._turnAll({ web: true, weather: false, trains: true }, ["weather", "trains", "markets"], true)).toEqual({ web: true, weather: true, trains: true, markets: true });
  });

  test("the menu: one block per section, with its count and a turn-all action", () => {
    const model = client._menu(menuOf(EN, { wiki: false }));
    expect(model).toMatchObject({ on: 6, total: 8, sub: "6 of 8 on · each one your model uses shows above its answer", page: true, empty: false });
    expect(model.sections.map(({ id, name, count, next, all }) => ({ id, name, count, next, all }))).toEqual([
      { id: "search", name: "Search and read", count: "2 of 3 on", next: true, all: "Turn all on" },
      { id: "live", name: "Live", count: "2 of 3 on", next: true, all: "Turn all on" },
      { id: "everyday", name: "Maths and everyday", count: "1 of 1 on", next: false, all: "Turn all off" },
      { id: "more", name: "More", count: "1 of 1 on", next: false, all: "Turn all off" },
    ]);
    expect(model.sections[1].items).toEqual([
      { group: "weather", name: "Weather & air", desc: "Forecasts and air quality from Open-Meteo", on: true },
      { group: "trains", name: "Trains", desc: "French station departures from the SNCF API", on: true },
      { group: "markets", name: "Markets", desc: "Delayed prices from Yahoo Finance", on: false },
    ]);
    expect(model.sections[3].items).toEqual([{ group: "shelves", name: "My shelves", desc: "Books on my shelves", on: true }]);
    const fr = client._menu(menuOf(FR, { web: false, read: false, wiki: false, calc: false }));
    expect(fr.sub).toBe("3 sur 8 activés · chaque outil utilisé s’affiche au-dessus de la réponse");
    expect(fr.sections.map((section) => [section.name, section.count, section.all])).toEqual([
      ["Chercher et lire", "0 sur 3 activé", "Tout activer"],
      ["En direct", "2 sur 3 activés", "Tout activer"],
      ["Calculs et quotidien", "0 sur 1 activé", "Tout activer"],
      ["Autres", "1 sur 1 activé", "Tout désactiver"],
    ]);
  });

  test("finding a tool: by section, name or description, without accents or case, word by word", () => {
    const L = menuOf(EN);
    expect(visible(client._menu(L, "weather"))).toEqual(["weather"]);
    expect(visible(client._menu(L, "  LIVE "))).toEqual(["weather", "trains", "markets"]);
    expect(visible(client._menu(L, "yahoo"))).toEqual(["markets"]);
    expect(visible(client._menu(L, "station sncf"))).toEqual(["trains"]);
    expect(visible(client._menu(L, "shelves"))).toEqual(["shelves"]);
    expect(visible(client._menu(L, "wiki"))).toEqual(["wiki"]);
    const filtered = client._menu(L, "trains");
    expect(filtered.sections).toHaveLength(1);
    expect(filtered.sections[0]).toMatchObject({ id: "live", count: "2 of 3 on", groups: ["weather", "trains", "markets"] });
    expect(filtered.page).toBe(false);
    expect(client._menu(L, "results")).toMatchObject({ page: true, sections: [], empty: false });
    expect(client._menu(L, "this page").page).toBe(true);
    expect(client._menu(L, "zzz")).toMatchObject({ page: false, sections: [], empty: true, on: 7, total: 8 });
    const fr = menuOf(FR);
    expect(visible(client._menu(fr, "meteo"))).toEqual(["weather"]);
    expect(visible(client._menu(fr, "MÉTÉO"))).toEqual(["weather"]);
    expect(visible(client._menu(fr, "en direct"))).toEqual(["weather", "trains", "markets"]);
    expect(visible(client._menu(fr, "l'air"))).toEqual(["weather"]);
    expect(client._menu(fr, "résultats").page).toBe(true);
    expect(client._fold("  Qualité de l’Air ")).toBe("qualite de l'air");
  });

  test("no tool menu without groups, and a menu of the core tools alone", () => {
    const core = client._menu(menuOf(EN, {}, { available: ["web", "read"], off: [], sections: { web: "search", read: "search" }, labels: {} }));
    expect(core).toMatchObject({ on: 2, total: 2, empty: false });
    expect(core.sections.map((section) => section.id)).toEqual(["search"]);
  });

  test("Enter sends, Shift+Enter makes a new line, and a composition is never cut short", () => {
    expect(client._enterSends({ key: "Enter" })).toBe(true);
    expect(client._enterSends({ key: "Enter", shiftKey: true })).toBe(false);
    expect(client._enterSends({ key: "Enter", isComposing: true })).toBe(false);
    expect(client._enterSends({ key: "Enter", keyCode: 229 })).toBe(false);
    expect(client._enterSends({ key: "a" })).toBe(false);
  });

  test("every request carries the groups that are on", () => {
    const state = {
      ctx: "token",
      extras: ["x1"],
      turns: [{ q: null, text: "Start here [1]." }, { q: "Which ones are on my server?" }],
      tools: { available: ["web", "read", "seedy", "shelves"], choice: { web: true, read: false, seedy: true, shelves: true } },
    };
    expect(client._chatBody(state, 1, null)).toEqual({
      ctx: "token",
      messages: [{ role: "assistant", content: "Start here [1]." }, { role: "user", content: "Which ones are on my server?" }],
      extra: ["x1"],
      auth: null,
      tools: ["web", "seedy", "shelves"],
    });
    expect(client._chatBody({ ...state, tools: { available: [], choice: {} } }, 0, { n: "a", s: "b" })).toMatchObject({ messages: [], auth: { n: "a", s: "b" }, tools: [] });
  });
});

describe("trankil-ai client: strings", () => {
  test("every client key exists in both languages, with the variables it is given", () => {
    for (const [key, vars] of Object.entries(mod.CLIENT_KEYS)) {
      for (const L of [EN, FR]) {
        expect(typeof L.S[key]).toBe("string");
        const used = [...L.S[key].matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
        for (const name of used) expect(Object.keys(vars ?? {})).toContain(name);
      }
    }
    for (const gone of ["thinking", "writing", "meta", "metaNone", "doing.search", "done.search", "step.tmdb.run", "step.wiki.done", "step.calc.money", "seedy.none", "seerr.status.pending", "calc.rate", "maps.mode.car", "dur.m", "tmdb.span", "n.credits.one", "tools.sub"]) {
      expect(mod.CLIENT_KEYS).not.toHaveProperty([gone]);
    }
    expect(EN.S.retry).toBe("Run again");
    expect(EN.S.working).toBe("Working… you can stop it");
    expect(client._plural(EN, "tools.on", 6)).toBe("Tools, 6 on");
    expect(client._plural(FR, "tools.on", 1)).toBe("Outils, 1 activé");
    expect(client._plural(FR, "tools.pageDesc", 41)).toBe("Les 41 résultats à gauche");
  });

  test("every group and section of the catalogue has its name, in both languages", () => {
    const sections = groups.SECTIONS.map(([id]) => id);
    expect(client.SECTION_IDS).toEqual([...sections, "more"]);
    for (const L of [EN, FR]) {
      for (const id of client.SECTION_IDS) expect(L.S[`section.${id}`]).toBeTruthy();
      for (const group of groups.CATALOG) {
        expect(L.S[`tool.${group}.name`]).toBeTruthy();
        expect(L.S[`tool.${group}.desc`]).toBeTruthy();
      }
    }
    expect(EN.S["tool.markets.desc"]).toBe("Delayed prices from Yahoo Finance");
    expect(EN.S["tool.web.desc"]).not.toMatch(/\d/);
  });
});

describe("trankil-ai client: each answer in its question's language", () => {
  const LANGS = JSON.stringify({ fr: { locale: "fr-FR", strings: FR.S } });
  const stateOf = () => ({ ...EN, langs: client._readLangs(LANGS, EN.S), voices: null, results: [{ n: 1, url: "https://example.org/", site: "example.org" }], tools: { labels: {} } });

  test("the card's other language is read for the known keys only, and anything odd is dropped", () => {
    const langs = client._readLangs(LANGS, EN.S);
    expect(Object.keys(langs)).toEqual(["fr"]);
    expect(langs.fr.locale).toBe("fr-FR");
    expect(langs.fr.strings["step.page.done"]).toBe("Page lue");
    expect(Object.keys(langs.fr.strings)).toEqual(Object.keys(EN.S).filter((key) => typeof FR.S[key] === "string"));
    const odd = client._readLangs(
      JSON.stringify({
        de: { locale: "fr-FR", strings: { copy: "x" } },
        "FR!": { locale: "fr-FR", strings: { copy: "x" } },
        es: { locale: "es-ES", strings: { copy: 4, retry: "x".repeat(401), stop: "Parar", evil: "<b>" } },
        it: { locale: "it IT", strings: { copy: "Copia" } },
        pt: "nope",
      }).replace(/^\{/, '{"__proto__":{"locale":"en-US","strings":{"copy":"x"}},'),
      EN.S,
    );
    expect(odd).toEqual({ es: { locale: "es-ES", strings: { stop: "Parar" } } });
    expect(client._readLangs("not json", EN.S)).toEqual({});
    expect(client._readLangs("[1,2]", EN.S)).toEqual({});
  });

  test("a French follow-up in an English card gets French step lines and French numbers", () => {
    const state = stateOf();
    const turn = turnOf({ locale: "fr-FR", steps: [done(0, "weather", 'weather("Lyon")', { summary: "8 °C, pluie à Lyon" }, 812)] });
    const voice = client._voice(state, turn);
    expect(voice).not.toBe(state);
    expect(voice.locale).toBe("fr-FR");
    expect(voice.results).toBe(state.results);
    expect(client._voice(state, turn)).toBe(voice);
    const model = client._timeline(voice, turn, { cited: [1], latest: true, results: state.results });
    expect(model.title).toBe(`1 outil utilisé · ${num("fr-FR", 2.4, { minimumFractionDigits: 1 })} s`);
    expect(rowOf(model, "page")).toMatchObject({ label: "Page lue" });
    expect(rowOf(model, "weather")).toMatchObject({ label: "Météo et air", detail: "8 °C, pluie à Lyon", time: `${num("fr-FR", 0.8, { minimumFractionDigits: 1 })} s` });
    expect(rowOf(model, "write")).toMatchObject({ label: "Réponse rédigée" });
    expect(state.S["step.page.done"]).toBe("Read this page");
  });

  test("an answer in the card's own language, or in one the card has no strings for, stays as it is", () => {
    const state = stateOf();
    expect(client._voice(state, turnOf({ locale: "en-GB" }))).toBe(state);
    expect(client._voice(state, turnOf({ locale: "de-DE" }))).toBe(state);
    expect(client._voice(state, turnOf({ locale: "" }))).toBe(state);
    expect(client._voice(state, turnOf({}))).toBe(state);
    expect(client._voice({ ...state, langs: {} }, turnOf({ locale: "fr-FR" })).locale).toBe("en-US");
  });
});

describe("trankil-ai client: the conversation cache", () => {
  const NOW = 1_800_000_000_000;
  const turn = (over = {}) => ({
    q: null,
    text: "Charlie Cox plays Daredevil [1], and [21] lists his films.",
    status: "done",
    error: "",
    ms: 4210.7,
    t0: 99,
    view: { wrap: {} },
    cited: [1, 21],
    pageN: 20,
    pageMs: 812.2,
    write: { at: 5, ms: 950.4 },
    steps: [
      done(0, "web", 'search("charlie cox films")', { query: "charlie cox films", engines: ["Bing"], links: 30, fresh: [{ n: 21, host: "imdb.com" }] }, 731.6),
      failed(1, "read", "read(3)"),
      done(2, "seedy", 'seedy.search(person: "Charlie Cox")', { summary: "3 on your server" }, 88.2),
      done(3, "show", "show_titles(1)", {}, 2),
    ],
    cards: { heading: "His films", rq: "/api/plugin/trankil-seedy/request", items: [{ title: "Stardust", year: 2007, why: "", tag: "request", href: "https://www.themoviedb.org/movie/2270", img: "/api/proxy/image?url=x&sig=y", req: { t: "movie", id: 2270 }, sent: true }] },
    runOpen: undefined,
    stepOpen: {},
    ...over,
  });
  const page = Array.from({ length: 20 }, (_, i) => ({ n: i + 1, title: `Result ${i + 1}`, url: `https://example.org/${i + 1}`, site: "example.org" }));
  const stateOf = (over = {}) => ({
    key: '["charlie cox","en","en-US","",""]',
    savedAt: 0,
    ctx: "abc.def",
    pageCount: 20,
    results: [...page, { n: 21, title: "Charlie Cox films", url: "https://www.imdb.com/name/nm1214435/", site: "imdb.com", found: true }],
    extras: ["x.sealed"],
    suggestions: ["Which ones are on my server?"],
    asked: new Set(["Only his films"]),
    turns: [turn(), turn({ q: "Only his films", text: "Stardust (2007) [21].", steps: [], cards: null })],
    ...over,
  });
  const roundTrip = (state, now = NOW) => client._unpackChat(JSON.parse(JSON.stringify(client._packChat(state, now))), now);

  test("a finished conversation comes back whole: turns, steps, cards, sources, suggestions", () => {
    const saved = roundTrip(stateOf());
    expect(saved.turns).toHaveLength(2);
    const [first, second] = saved.turns;
    expect(first).toMatchObject({ q: null, status: "done", ms: 4211, pageN: 20, pageMs: 812, write: { at: 0, ms: 950 }, view: null, error: "" });
    expect(first.steps).toEqual([
      { i: 0, tool: "web", call: 'search("charlie cox films")', st: "done", ms: 732, info: { query: "charlie cox films", engines: ["Bing"], links: 30, fresh: [{ n: 21, host: "imdb.com" }] }, at: 0 },
      { i: 1, tool: "read", call: "read(3)", st: "failed", ms: 100, info: {}, at: 0 },
      { i: 2, tool: "seedy", call: 'seedy.search(person: "Charlie Cox")', st: "done", ms: 88, info: { summary: "3 on your server" }, at: 0 },
      { i: 3, tool: "show", call: "show_titles(1)", st: "done", ms: 2, info: {}, at: 0 },
    ]);
    const restored = client._timeline(EN, first, { cited: [1, 21], latest: true, results: saved.results });
    expect(restored.used).toEqual(["web", "read", "seedy"]);
    expect(rowOf(restored, "seedy")).toMatchObject({ st: "done", label: "Seedy library", detail: "3 on your server", time: "0.1 s", body: { type: "call", result: "3 on your server" } });
    expect(first.cards.items[0]).toMatchObject({ title: "Stardust", tag: "request", req: { t: "movie", id: 2270 }, sent: true });
    expect(first.cards.rq).toBe("/api/plugin/trankil-seedy/request");
    expect(second).toMatchObject({ q: "Only his films", text: "Stardust (2007) [21].", cards: null });
    expect(saved.results).toHaveLength(21);
    expect(saved.results[20]).toEqual({ n: 21, title: "Charlie Cox films", url: "https://www.imdb.com/name/nm1214435/", site: "imdb.com", found: true });
    expect(saved).toMatchObject({ at: NOW, ctx: "abc.def", pageCount: 20, extras: ["x.sealed"], suggestions: ["Which ones are on my server?"], asked: ["Only his films"] });
  });

  test("each turn keeps its language, checked again when it comes back", () => {
    const state = stateOf({ turns: [turn({ locale: "en-US" }), turn({ q: "Et en français ?", locale: "fr-FR", text: "Oui [1].", steps: [], cards: null })] });
    expect(roundTrip(state).turns.map((t) => t.locale)).toEqual(["en-US", "fr-FR"]);
    const entry = JSON.parse(JSON.stringify(client._packChat(state, NOW)));
    entry.turns[1].locale = '"><img src=x>';
    expect(client._unpackChat(entry, NOW).turns[1].locale).toBe("");
    expect(roundTrip(stateOf()).turns.map((t) => t.locale)).toEqual(["", ""]);
  });

  test("failed and running turns are left out, and nothing is kept when the first answer failed", () => {
    const state = stateOf();
    state.turns.push(turn({ q: "And then?", text: "", status: "error", error: "failed" }), turn({ q: "Still there?", text: "Half an ans", status: "stream" }));
    expect(roundTrip(state).turns.map((t) => t.q)).toEqual([null, "Only his films"]);
    expect(client._packChat(stateOf({ turns: [turn({ text: "", status: "error" })] }), NOW)).toBe(null);
    expect(client._packChat(stateOf({ turns: [turn({ text: "", status: "stopped" })] }), NOW)).toBe(null);
    expect(roundTrip(stateOf({ turns: [turn({ status: "stopped" })] })).turns[0].status).toBe("stopped");
  });

  test("it keeps the time of its first save, and lapses with its results", () => {
    expect(client._packChat(stateOf({ savedAt: NOW - 5000 }), NOW).at).toBe(NOW - 5000);
    const entry = JSON.parse(JSON.stringify(client._packChat(stateOf(), NOW)));
    expect(client._unpackChat(entry, NOW + 109 * 60 * 1000)).not.toBe(null);
    expect(client._unpackChat(entry, NOW + 111 * 60 * 1000)).toBe(null);
    expect(client._unpackChat({ ...entry, at: NOW + 10 * 60 * 1000 }, NOW)).toBe(null);
  });

  test("whatever is stored is checked again before it is drawn", () => {
    const entry = JSON.parse(JSON.stringify(client._packChat(stateOf(), NOW)));
    const bad = (change) => client._unpackChat(change(structuredClone(entry)), NOW);
    expect(bad((e) => ((e.turns[0].status = "error"), e))).toBe(null);
    expect(bad((e) => ((e.turns[0].q = "not the first"), e))).toBe(null);
    expect(bad((e) => ((e.turns[1].q = null), e))).toBe(null);
    expect(bad((e) => ((e.pageCount = 50), e))).toBe(null);
    expect(bad(() => "nope")).toBe(null);
    const odd = bad((e) => {
      e.results[0].url = "javascript:alert(1)";
      e.turns[0].steps.push({ i: 4, tool: "Shell!", call: "rm -rf /", st: "done", ms: 1, info: {} }, { i: 5, tool: "web", call: "x", st: "run", ms: -4, info: { a: 1 } }, { i: 6, tool: "weather", call: "w()", st: "done", ms: 5, info: "12 °C" });
      e.turns[0].cards.items[0].img = "https://tracker.example/pixel.gif";
      e.turns[0].cards.rq = "https://evil.example/request";
      e.extras.push(42, "y".repeat(300_000));
      e.suggestions.push("z".repeat(500));
      return e;
    });
    expect(odd.results[0].url).toBe("");
    expect(odd.turns[0].steps.map((s) => [s.tool, s.st, s.ms, s.info])).toEqual([
      ["web", "done", 732, expect.any(Object)],
      ["read", "failed", 100, {}],
      ["seedy", "done", 88, { summary: "3 on your server" }],
      ["show", "done", 2, {}],
      ["web", "cut", 0, {}],
      ["weather", "done", 5, {}],
    ]);
    expect(odd.turns[0].cards.items[0].img).toBe("");
    expect(odd.turns[0].cards.rq).toBe("");
    expect(odd.extras).toEqual(["x.sealed"]);
    expect(odd.suggestions).toEqual(["Which ones are on my server?"]);
  });

  test("the cache keeps the newest conversations, one per search, and drops lapsed ones", () => {
    const old = { key: "a", at: NOW - 3 * 60 * 60 * 1000 };
    const list = [{ key: "b", at: NOW - 1000 }, old, { key: "k", at: NOW - 50 }, "junk"];
    expect(client._keepChats(list, "k", { key: "k", at: NOW }, NOW).map((c) => c.key)).toEqual(["k", "b"]);
    expect(client._keepChats(list, "k", null, NOW).map((c) => c.key)).toEqual(["b"]);
    const many = Array.from({ length: 20 }, (_, i) => ({ key: `q${i}`, at: NOW - i }));
    expect(client._keepChats(many, "new", { key: "new", at: NOW }, NOW)).toHaveLength(12);
    expect(client._keepChats("broken", "k", null, NOW)).toEqual([]);
  });

  test("one entry per search: the query, its language and the page's filters", () => {
    const ctx = { q: "charlie cox", l: "en", p: "en-US" };
    expect(client._chatKey(ctx, "?q=charlie+cox")).toBe('["charlie cox","en","en-US","",""]');
    expect(client._chatKey(ctx, "?q=charlie+cox&time=week")).not.toBe(client._chatKey(ctx, "?q=charlie+cox"));
    expect(client._chatKey({ ...ctx, p: "fr-FR" }, "")).not.toBe(client._chatKey(ctx, ""));
  });
});


const clientAt = (href, saved = {}) => {
  const store = new Map(Object.entries(saved));
  const localStorage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)) };
  const location = new URL(href);
  const history = {
    state: { degoog: true, query: "lyon" },
    calls: 0,
    replaceState(state, _title, url) {
      this.calls += 1;
      this.state = state;
      location.href = new URL(url, location.href).href;
    },
  };
  const api = new Function("__PLUGIN_ID__", "t", "location", "localStorage", "history", `${code}\nreturn { _isOn, _isWide, _setOn, _storeWide, _syncUrl };`)(FOLDER, () => "", location, localStorage, history);
  return { ...api, store, location, history };
};

describe("trankil-ai client: opening AI mode from the URL", () => {
  test("reads ai=full, on, side and off, with their aliases, and ignores anything else", () => {
    const mode = (search) => client._urlMode(search);
    for (const value of ["full", "fullscreen", "WIDE", "dock", " full "]) expect(mode(`?q=lyon&ai=${encodeURIComponent(value)}`)).toMatchObject({ name: "full", on: true, wide: true });
    for (const value of ["on", "1", "true"]) expect(mode(`?q=lyon&ai=${value}`)).toMatchObject({ name: "on", on: true, wide: null });
    expect(mode("?ai=side")).toMatchObject({ name: "side", on: true, wide: false });
    for (const value of ["off", "0", "false"]) expect(mode(`?ai=${value}`)).toMatchObject({ name: "off", on: false });
    for (const search of ["?q=lyon", "?ai=", "?ai=maybe", "?ai=__proto__", "?ai=constructor", ""]) expect(mode(search)).toBe(null);
    expect(mode("?ai=fullscreen")).toBe(mode("?ai=full"));
  });

  test("the URL wins over the visitor's saved choice without changing it", () => {
    const full = clientAt("https://search.example/search?q=lyon&ai=full", { "trankil-ai-mode": "off", "trankil-ai-wide": "off" });
    expect([full._isOn(), full._isWide()]).toEqual([true, true]);
    expect(Object.fromEntries(full.store)).toEqual({ "trankil-ai-mode": "off", "trankil-ai-wide": "off" });
    const on = clientAt("https://search.example/search?q=lyon&ai=on", { "trankil-ai-wide": "on" });
    expect([on._isOn(), on._isWide()]).toEqual([true, true]);
    expect(clientAt("https://search.example/search?q=lyon&ai=side", { "trankil-ai-wide": "on" })._isWide()).toBe(false);
    expect(clientAt("https://search.example/search?q=lyon&ai=off", { "trankil-ai-mode": "on" })._isOn()).toBe(false);
    const none = clientAt("https://search.example/search?q=lyon", { "trankil-ai-mode": "on" });
    expect([none._isOn(), none._isWide()]).toEqual([true, false]);
  });

  test("leaving the docked view keeps the chat open and becomes the saved choice; closing only turns it off", () => {
    const undock = clientAt("https://search.example/search?q=lyon&ai=full", { "trankil-ai-mode": "off" });
    undock._storeWide(false);
    expect([undock._isOn(), undock._isWide()]).toEqual([true, false]);
    expect(Object.fromEntries(undock.store)).toEqual({ "trankil-ai-mode": "on", "trankil-ai-wide": "off" });
    expect(undock.location.search).toBe("?q=lyon");
    expect(undock.history.state).toEqual({ degoog: true, query: "lyon" });
    const close = clientAt("https://search.example/search?q=lyon&ai=full", { "trankil-ai-mode": "on", "trankil-ai-wide": "off" });
    close._setOn(false);
    expect([close._isOn(), close._isWide()]).toEqual([false, false]);
    expect(Object.fromEntries(close.store)).toEqual({ "trankil-ai-mode": "off", "trankil-ai-wide": "off" });
    expect(close.location.search).toBe("?q=lyon");
    const plain = clientAt("https://search.example/search?q=lyon");
    plain._setOn(true);
    plain._storeWide(true);
    expect(plain.history.calls).toBe(0);
  });

  test("puts the parameter back when degoog rewrites the address, and leaves other URLs alone", () => {
    const page = clientAt("https://search.example/search?q=lyon&ai=fullscreen");
    page._syncUrl();
    expect(page.history.calls).toBe(0);
    page.location.href = "https://search.example/search?q=lyon&page=2";
    page._syncUrl();
    expect(page.location.search).toBe("?q=lyon&page=2&ai=full");
    expect(page.history.state).toEqual({ degoog: true, query: "lyon" });
    page._syncUrl();
    expect(page.history.calls).toBe(1);
    for (const href of ["https://search.example/search?q=lyon", "https://search.example/search?q=lyon&ai=maybe"]) {
      const other = clientAt(href);
      other._syncUrl();
      expect([other.history.calls, other.location.href]).toEqual([0, href]);
    }
  });
});
