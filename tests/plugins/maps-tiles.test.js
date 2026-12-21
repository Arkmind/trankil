import { afterAll, afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { fakeFetch, fakePluginContext, loadPlugin } from "../helpers.js";
import { resetConfig } from "../../plugins/trankil-maps/lib/config.js";
import { parseTemplate, parseTileParams, refererFor, resetTiles } from "../../plugins/trankil-maps/lib/tiles.js";

const { slot, routes, mod } = await loadPlugin("trankil-maps");
const { tab } = mod;
const tileRoute = routes.find((r) => r.method === "get" && r.path === "/tile");

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
const UA = /^Trankil-degoog\/\d+\.\d+\.\d+ \(\+https:\/\/github\.com\/degoog-org\/degoog\)$/;
const DAY = 24 * 60 * 60 * 1000;

const png = (headers = {}) => new Response(PNG, { status: 200, headers: { "Content-Type": "image/png", ETag: '"abc"', ...headers } });

const getTile = async (query, headers = {}) => {
  const res = await tileRoute.handler(new Request(`http://localhost/api/plugin/test/tile?${new URLSearchParams(query)}`, { headers }));
  const body = res.headers.get("content-type")?.startsWith("image/") ? new Uint8Array(await res.arrayBuffer()) : await res.json();
  return { status: res.status, headers: res.headers, body };
};

const useFetch = (routes) => {
  const fetch = fakeFetch(routes);
  slot.init(fakePluginContext({ fetch }));
  return fetch;
};

beforeEach(() => {
  resetTiles();
  tab.configure({});
});

afterEach(() => {
  setSystemTime();
});

afterAll(() => {
  resetConfig();
  resetTiles();
});

describe("trankil-maps tile parameters", () => {
  test.each([
    [{ z: "0", x: "0", y: "0" }, { z: 0, x: 0, y: 0 }],
    [{ z: "15", x: "16823", y: "11687" }, { z: 15, x: 16823, y: 11687 }],
    [{ z: "19", x: "524287", y: "0" }, { z: 19, x: 524287, y: 0 }],
  ])("accepts %p", (query, expected) => {
    expect(parseTileParams(new URLSearchParams(query))).toEqual(expected);
  });

  test.each([
    {},
    { z: "1", x: "0" },
    { z: "1", x: "2", y: "0" },
    { z: "1", x: "0", y: "2" },
    { z: "20", x: "0", y: "0" },
    { z: "-1", x: "0", y: "0" },
    { z: "01", x: "0", y: "0" },
    { z: "1", x: "1.0", y: "0" },
    { z: "1", x: "1e0", y: "0" },
    { z: "1", x: " 1", y: "0" },
    { z: "1", x: "0x1", y: "0" },
    { z: "abc", x: "0", y: "0" },
    { z: "1", x: "../0", y: "0" },
  ])("refuses %p", (query) => {
    expect(parseTileParams(new URLSearchParams(query))).toBe(null);
  });

  test("the zoom ceiling follows the admin setting", () => {
    tab.configure({ tileMaxZoom: "17" });
    expect(parseTileParams(new URLSearchParams({ z: "18", x: "0", y: "0" }))).toBe(null);
    expect(parseTileParams(new URLSearchParams({ z: "17", x: "0", y: "0" }))).toEqual({ z: 17, x: 0, y: 0 });
  });
});

describe("trankil-maps tile URL allowlist", () => {
  const hosts = ["tile.openstreetmap.org", "tiles.example.org", "*.tile.example.net"];

  test.each([
    "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    "https://tiles.example.org/styles/light/{z}/{x}/{y}@2x.png?key={key}",
    "https://a.tile.example.net/{z}/{y}/{x}.jpg",
  ])("accepts %s", (template) => {
    expect(parseTemplate(template, hosts)?.template).toBe(template);
  });

  test.each([
    "",
    "https://tile.openstreetmap.org/{z}/{x}.png",
    "https://evil.example.com/{z}/{x}/{y}.png",
    "https://tile.example.net/{z}/{x}/{y}.png",
    "https://tile.openstreetmap.org.evil.com/{z}/{x}/{y}.png",
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    "https://{z}.example.org/{z}/{x}/{y}.png",
    "https://user:pass@tile.openstreetmap.org/{z}/{x}/{y}.png",
    "ftp://tile.openstreetmap.org/{z}/{x}/{y}.png",
    "javascript:alert(1)//{z}{x}{y}",
    "https://tile.openstreetmap.org/{z}/{x}/{y}.png{",
    "https://tile.openstreetmap.org/{z}/{x}/{y}.png?r={r}",
  ])("refuses %p", (template) => {
    expect(parseTemplate(template, hosts)).toBe(null);
  });
});

describe("trankil-maps /tile route", () => {
  test("rejects bad coordinates without contacting anyone", async () => {
    const fetch = useFetch([]);
    const res = await getTile({ z: "1", x: "5", y: "0" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ ok: false, error: "bad-request" });
    expect(fetch.calls).toHaveLength(0);
  });

  test("downloads once with a proper User-Agent and Referer, then serves from the cache", async () => {
    const fetch = useFetch([[/^https:\/\/tile\.openstreetmap\.org\/15\/16823\/11687\.png$/, () => png({ "Cache-Control": "max-age=3600" })]]);
    const first = await getTile({ z: "15", x: "16823", y: "11687" }, { "x-forwarded-host": "search.example.org", "x-forwarded-proto": "https" });
    expect(first.status).toBe(200);
    expect(first.headers.get("content-type")).toBe("image/png");
    expect(first.headers.get("cache-control")).toBe("public, max-age=86400");
    expect(first.headers.get("x-content-type-options")).toBe("nosniff");
    expect(first.body).toEqual(PNG);
    const sent = fetch.calls[0].init.headers;
    expect(sent["User-Agent"]).toMatch(UA);
    expect(sent.Referer).toBe("https://search.example.org/");
    expect(sent["Cache-Control"]).toBeUndefined();
    expect(sent.Pragma).toBeUndefined();
    const second = await getTile({ z: "15", x: "16823", y: "11687" });
    expect(second.status).toBe(200);
    expect(second.body).toEqual(PNG);
    expect(fetch.calls).toHaveLength(1);
  });

  test("keeps tiles at least 7 days, then revalidates with If-None-Match", async () => {
    const now = Date.UTC(2026, 11, 18, 9);
    setSystemTime(new Date(now));
    const fetch = useFetch([
      [/\/3\/4\/2\.png$/, (url, init) => (init.headers["If-None-Match"] === '"abc"' ? new Response(null, { status: 304 }) : png({ "Cache-Control": "max-age=60" }))],
    ]);
    await getTile({ z: "3", x: "4", y: "2" });
    setSystemTime(new Date(now + 6 * DAY));
    await getTile({ z: "3", x: "4", y: "2" });
    expect(fetch.calls).toHaveLength(1);
    setSystemTime(new Date(now + 8 * DAY));
    const res = await getTile({ z: "3", x: "4", y: "2" });
    expect(fetch.calls).toHaveLength(2);
    expect(fetch.calls[1].init.headers["If-None-Match"]).toBe('"abc"');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(PNG);
  });

  test("shares one download between concurrent requests for the same tile", async () => {
    const fetch = useFetch([[/\/2\/1\/1\.png$/, async () => (await Bun.sleep(5), png())]]);
    const all = await Promise.all([1, 2, 3].map(() => getTile({ z: "2", x: "1", y: "1" })));
    expect(all.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(fetch.calls).toHaveLength(1);
  });

  test("refuses anything that is not an image", async () => {
    useFetch([[/\/1\/0\/0\.png$/, () => new Response("<html>blocked</html>", { headers: { "Content-Type": "text/html" } })]]);
    const res = await getTile({ z: "1", x: "0", y: "0" });
    expect(res.status).toBe(502);
    expect(res.body).toEqual({ ok: false, error: "upstream" });
  });

  test("serves a stale tile when the tile server fails", async () => {
    const now = Date.UTC(2026, 11, 18, 9);
    setSystemTime(new Date(now));
    let up = true;
    useFetch([[/\/4\/8\/5\.png$/, () => (up ? png() : new Response("down", { status: 503 }))]]);
    await getTile({ z: "4", x: "8", y: "5" });
    up = false;
    setSystemTime(new Date(now + 10 * DAY));
    const res = await getTile({ z: "4", x: "8", y: "5" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(PNG);
  });

  test("caps new downloads per minute for the whole instance", async () => {
    tab.configure({ tileBudget: "2" });
    const fetch = useFetch([[/tile\.openstreetmap\.org/, () => png()]]);
    expect((await getTile({ z: "5", x: "1", y: "1" })).status).toBe(200);
    expect((await getTile({ z: "5", x: "1", y: "2" })).status).toBe(200);
    const third = await getTile({ z: "5", x: "1", y: "3" });
    expect(third.status).toBe(503);
    expect(third.body).toEqual({ ok: false, error: "busy" });
    expect((await getTile({ z: "5", x: "1", y: "1" })).status).toBe(200);
    expect(fetch.calls).toHaveLength(2);
  });

  test("refills the download budget continuously: a tile just past it waits for the next token", async () => {
    tab.configure({ tileBudget: "120" });
    const fetch = useFetch([[/tile\.openstreetmap\.org/, () => png()]]);
    for (let i = 0; i < 120; i++) expect((await getTile({ z: "9", x: String(i), y: "7" })).status).toBe(200);
    const t0 = Date.now();
    expect((await getTile({ z: "9", x: "200", y: "7" })).status).toBe(200);
    expect(Date.now() - t0).toBeGreaterThanOrEqual(300);
    expect(fetch.calls).toHaveLength(121);
  });

  // A tile server that answers only when the test says so: keeps download slots busy on purpose.
  const heldServer = () => {
    const held = [];
    const fetch = useFetch([
      [
        /tile\.openstreetmap\.org/,
        (url) =>
          new Promise((resolve) => {
            held.push({ url, resolve: () => resolve(png()) });
          }),
      ],
    ]);
    return { fetch, held };
  };
  const tileReq = (query, signal) =>
    tileRoute.handler(new Request(`http://localhost/api/plugin/test/tile?${new URLSearchParams(query)}`, { signal }));
  const until = async (check) => {
    for (let i = 0; i < 100 && !check(); i++) await new Promise((r) => setTimeout(r, 2));
  };

  test("a tile cancelled while it waits for a download slot is never downloaded", async () => {
    const { fetch, held } = heldServer();
    const busy = Array.from({ length: 8 }, (_, i) => tileReq({ z: "12", x: String(i), y: "1" }));
    await until(() => held.length === 8);
    const controller = new AbortController();
    const waiting = tileReq({ z: "12", x: "99", y: "1" }, controller.signal);
    await new Promise((r) => setTimeout(r, 5));
    controller.abort();
    expect((await waiting).status).toBe(204);
    for (const h of held) h.resolve();
    await Promise.all(busy);
    expect(fetch.calls.some((c) => c.url.includes("/12/99/1"))).toBe(false);
  });

  test("the newest waiting tile gets the next free download slot", async () => {
    const { held } = heldServer();
    const busy = Array.from({ length: 8 }, (_, i) => tileReq({ z: "12", x: String(i), y: "2" }));
    await until(() => held.length === 8);
    const older = tileReq({ z: "12", x: "50", y: "2" });
    await new Promise((r) => setTimeout(r, 2));
    const newer = tileReq({ z: "12", x: "60", y: "2" });
    await new Promise((r) => setTimeout(r, 2));
    held[0].resolve();
    await until(() => held.length === 9);
    expect(held[8].url).toContain("/12/60/2");
    for (const h of held.slice(1)) h.resolve();
    await until(() => held.length === 10);
    held[9].resolve();
    await Promise.all([...busy, older, newer]);
  });

  test("a download two visitors share goes on when only one of them leaves", async () => {
    const { fetch, held } = heldServer();
    const controller = new AbortController();
    const first = tileReq({ z: "12", x: "7", y: "3" }, controller.signal);
    const second = tileReq({ z: "12", x: "7", y: "3" });
    await until(() => held.length === 1);
    controller.abort();
    expect((await first).status).toBe(204);
    held[0].resolve();
    const res = await second;
    expect(res.status).toBe(200);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PNG);
    expect(fetch.calls).toHaveLength(1);
  });

  test("a tile URL outside the allowlist disables tiles", async () => {
    tab.configure({ tileUrl: "https://tiles.example.org/{z}/{x}/{y}.png" });
    const fetch = useFetch([[/example\.org/, () => png()]]);
    const res = await getTile({ z: "1", x: "0", y: "0" });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ ok: false, error: "disabled" });
    expect(fetch.calls).toHaveLength(0);
  });

  test("an allowed custom server gets its API key, which never reaches the page", async () => {
    tab.configure({ tileUrl: "https://tiles.example.org/{z}/{x}/{y}.png?api_key={key}", tileHosts: "tiles.example.org", tileKey: "s3cr&t" });
    const fetch = useFetch([[/^https:\/\/tiles\.example\.org\/1\/0\/1\.png\?api_key=s3cr%26t$/, () => png({ "Content-Type": "image/jpeg" })]]);
    const res = await getTile({ z: "1", x: "0", y: "1" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(fetch.calls).toHaveLength(1);
  });

  test("the Referer falls back to the request origin and never carries a path or query", () => {
    expect(refererFor(new Request("http://localhost:4444/api/plugin/x/tile?z=1&x=0&y=0"))).toBe("http://localhost:4444/");
    expect(refererFor(new Request("http://localhost/", { headers: { "x-forwarded-host": "bad host/../x" } }))).toBe("http://localhost/");
  });
});
