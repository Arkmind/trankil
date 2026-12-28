import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import "../helpers.js";
import Transport from "../../transports/trankil-warm-tab/index.js";
import { resolveSocketUrl } from "../../transports/trankil-warm-tab/lib/cdp.js";
import { userAgentOverride } from "../../transports/trankil-warm-tab/lib/browser.js";
import { VERDICT, judge } from "../../transports/trankil-warm-tab/lib/verdict.js";
import { googleLikeSite, startFakeCdp } from "../fake-cdp.js";

const GOOGLE = "https://www.google.com";
const MATCH = { domMatch: "#search h3, #rso h3", failUrlMatch: "/sorry/" };

const _until = async (check) => {
  for (let i = 0; i < 100 && !check(); i++) await Bun.sleep(10);
  return check();
};

describe("resolveSocketUrl", () => {
  test("asks /json/version and keeps the endpoint's host", async () => {
    const asked = [];
    const doFetch = async (url) => {
      asked.push(url);
      return Response.json({ webSocketDebuggerUrl: "ws://localhost:9222/devtools/browser/abc" });
    };
    expect(await resolveSocketUrl("http://127.0.0.1:9333", doFetch)).toBe("ws://127.0.0.1:9333/devtools/browser/abc");
    expect(asked).toEqual(["http://127.0.0.1:9333/json/version"]);
  });

  test("uses a ws:// endpoint as given", async () => {
    const doFetch = () => {
      throw new Error("must not fetch");
    };
    expect(await resolveSocketUrl("ws://127.0.0.1:3000/?token=x", doFetch)).toBe("ws://127.0.0.1:3000/?token=x");
  });

  test("refuses other schemes and endpoints without a socket", async () => {
    await expect(resolveSocketUrl("file:///etc/passwd")).rejects.toThrow("unsupported");
    await expect(resolveSocketUrl("http://127.0.0.1:9222", async () => Response.json({}))).rejects.toThrow("webSocketDebuggerUrl");
    await expect(resolveSocketUrl("http://127.0.0.1:9222", async () => new Response("", { status: 500 }))).rejects.toThrow("500");
  });
});

describe("userAgentOverride", () => {
  test("drops HeadlessChrome and fills matching client hints", () => {
    const ua = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.8127.36 Safari/537.36";
    const override = userAgentOverride(ua);
    expect(override.userAgent).toBe(ua.replace("HeadlessChrome", "Chrome"));
    expect(override.userAgentMetadata.platform).toBe("Linux");
    expect(override.userAgentMetadata.brands).toContainEqual({ brand: "Google Chrome", version: "158" });
    expect(override.userAgentMetadata.fullVersion).toBe("158.0.8127.36");
  });

  test("leaves a headful browser alone", () => {
    expect(userAgentOverride("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/158.0.0.0 Safari/537.36")).toBeNull();
  });
});

describe("judge", () => {
  test("spots the JS wall, CAPTCHAs and blocking statuses", () => {
    expect(judge({ status: 200, url: `${GOOGLE}/search`, body: '<meta content="0;url=/httpservice/retry/enablejs?sei=x">' })).toBe(VERDICT.WALL);
    expect(judge({ status: 200, url: `${GOOGLE}/sorry/index?continue=x`, body: "" })).toBe(VERDICT.CAPTCHA);
    expect(judge({ status: 200, url: "https://x.example/check", body: "" }, { failUrlMatch: "/check" })).toBe(VERDICT.CAPTCHA);
    expect(judge({ status: 200, url: `${GOOGLE}/search`, body: '<form id="captcha-form">' })).toBe(VERDICT.CAPTCHA);
    expect(judge({ status: 403, url: `${GOOGLE}/search`, body: "" })).toBe(VERDICT.WALL);
  });

  test("passes a results page that mentions the wall deep in its scripts", () => {
    const body = `<html><head>${"x".repeat(5000)}/httpservice/retry/enablejs</head><body><h3>a</h3></body></html>`;
    expect(judge({ status: 200, url: `${GOOGLE}/search`, body }, MATCH)).toBe(VERDICT.OK);
  });
});

describe("warm tab transport", () => {
  let site;
  let cdp;
  let transport;

  beforeEach(() => {
    site = googleLikeSite();
    cdp = startFakeCdp(site);
    transport = new Transport();
    transport.configure({ endpoint: cdp.endpoint, warmUrls: "", timeout: "3000" });
  });

  afterEach(() => {
    transport._browser?.close();
    cdp.stop();
  });

  test("is unavailable until it has an endpoint", () => {
    const blank = new Transport();
    blank.configure({ endpoint: "", warmUrls: "" });
    expect(blank.available()).toBe(false);
    expect(transport.available()).toBe(true);
  });

  test("passes the wall once by navigating, then fetches inside the tab", async () => {
    const cold = await transport.fetch(`${GOOGLE}/search?q=alpha`, { match: MATCH }, {});
    expect(cold.status).toBe(200);
    expect(await cold.text()).toContain("alpha one");
    expect(site.navigations).toEqual([`${GOOGLE}/search?q=alpha`]);

    const warm = await transport.fetch(
      `${GOOGLE}/search?q=beta`,
      { match: MATCH, headers: { "Accept-Language": "fr-FR", Cookie: "CONSENT=YES+", "User-Agent": "bot" } },
      {},
    );
    expect(warm.status).toBe(200);
    expect(warm.headers.get("content-encoding")).toBeNull();
    expect(await warm.text()).toContain("beta one");
    expect(site.navigations).toHaveLength(1);
    expect(site.pageFetches.at(-1).headers).toEqual({ "Accept-Language": "fr-FR" });
  });

  test("opens one browser context, sets Google's consent cookie and hides headless", async () => {
    await transport.fetch(`${GOOGLE}/search?q=alpha`, { match: MATCH }, {});
    expect(cdp.count("Target.createBrowserContext")).toBe(1);
    const cookies = cdp.calls.find((c) => c.method === "Storage.setCookies").params;
    expect(cookies.browserContextId).toBe("ctx-1");
    expect(cookies.cookies[0]).toMatchObject({ name: "SOCS", domain: ".google.com" });
    const ua = cdp.calls.find((c) => c.method === "Emulation.setUserAgentOverride").params;
    expect(ua.userAgent).not.toContain("Headless");
    expect(cdp.calls.find((c) => c.method === "Fetch.enable").params.patterns).toContainEqual({
      urlPattern: "*",
      resourceType: "Fetch",
      requestStage: "Response",
    });
  });

  test("answers a manual redirect with the Location the tab saw", async () => {
    await transport.fetch(`${GOOGLE}/search?q=alpha`, { match: MATCH }, {});
    const res = await transport.fetch(`${GOOGLE}/goto?url=t1`, { redirect: "manual" }, {});
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://target.example/t1");
    expect(cdp.count("Fetch.continueRequest")).toBe(1);
  });

  test("warms a cold origin on its home page before a manual redirect", async () => {
    const res = await transport.fetch(`${GOOGLE}/goto?url=t9`, { redirect: "manual" }, {});
    expect(site.navigations).toEqual([`${GOOGLE}/`]);
    expect(res.headers.get("location")).toBe("https://target.example/t9");
  });

  test("navigates again when the wall comes back", async () => {
    await transport.fetch(`${GOOGLE}/search?q=alpha`, { match: MATCH }, {});
    site.passed = false;
    const res = await transport.fetch(`${GOOGLE}/search?q=gamma`, { match: MATCH }, {});
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("gamma one");
    expect(site.navigations).toEqual([`${GOOGLE}/search?q=alpha`, `${GOOGLE}/search?q=gamma`]);
  });

  test("shares one navigation between concurrent cold requests", async () => {
    const replies = await Promise.all(
      ["a", "b", "c"].map((q) => transport.fetch(`${GOOGLE}/search?q=${q}`, { match: MATCH }, {})),
    );
    expect(replies.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(site.navigations).toHaveLength(1);
    expect(cdp.count("Target.createTarget")).toBe(1);
  });

  test("answers 429 on a CAPTCHA and stays away during the cooldown", async () => {
    await transport.fetch(`${GOOGLE}/search?q=alpha`, { match: MATCH }, {});
    const captcha = await transport.fetch(`${GOOGLE}/captcha`, { match: MATCH }, {});
    expect(captcha.status).toBe(429);
    const before = cdp.calls.length;
    const cooling = await transport.fetch(`${GOOGLE}/search?q=beta`, { match: MATCH }, {});
    expect(cooling.status).toBe(429);
    expect(cdp.calls.length).toBe(before);
  });

  test("answers 503 when Chrome cannot be reached", async () => {
    const lost = new Transport();
    lost.configure({ endpoint: "ws://127.0.0.1:1/devtools/browser/x", warmUrls: "" });
    expect((await lost.fetch(`${GOOGLE}/search?q=a`, {}, {})).status).toBe(503);
  });

  test("refuses URLs that are not http(s)", async () => {
    expect((await transport.fetch("file:///etc/passwd", {}, {})).status).toBe(503);
    expect(cdp.calls).toHaveLength(0);
  });

  test("gives up with 504 at its timeout and throws on abort", async () => {
    transport.configure({ endpoint: cdp.endpoint, warmUrls: "", timeout: "2000" });
    await transport.fetch(`${GOOGLE}/search?q=alpha`, { match: MATCH }, {});
    site.hang.add(`${GOOGLE}/search?q=slow`);
    const started = Date.now();
    expect((await transport.fetch(`${GOOGLE}/search?q=slow`, { match: MATCH }, {})).status).toBe(504);
    expect(Date.now() - started).toBeLessThan(3000);

    const controller = new AbortController();
    const pending = transport.fetch(`${GOOGLE}/search?q=slow`, { match: MATCH, signal: controller.signal }, {});
    controller.abort();
    await expect(pending).rejects.toThrow();
  });

  test("replaces an old tab in the background without making the search wait", async () => {
    transport._tabTtlMs = 0;
    await transport.fetch(`${GOOGLE}/search?q=alpha`, { match: MATCH }, {});
    const warm = await transport.fetch(`${GOOGLE}/search?q=beta`, { match: MATCH }, {});
    expect(await warm.text()).toContain("beta one");
    const entry = await transport._browser.entryFor(GOOGLE);
    await entry.refreshing;
    expect(cdp.count("Target.createTarget")).toBe(2);
    expect(site.navigations).toEqual([`${GOOGLE}/search?q=alpha`, `${GOOGLE}/search?q=beta`]);
    expect(entry.live.targetId).toBe("T2");
  });

  test("leaves no tab behind when degoog disconnects without closing anything", async () => {
    await transport.fetch(`${GOOGLE}/search?q=alpha`, { match: MATCH }, {});
    expect(cdp.openTargets()).toEqual(["T1"]);
    const { live } = await transport._browser.entryFor(GOOGLE);
    cdp.dropConnections();
    expect(await _until(() => live.isClosed())).toBe(true);
    expect(await _until(() => cdp.openTargets().length === 0)).toBe(true);

    const again = await transport.fetch(`${GOOGLE}/search?q=beta`, { match: MATCH }, {});
    expect(again.status).toBe(200);
    expect(cdp.openTargets()).toEqual(["T2"]);
  });

  test("closes the tabs of the instance a reload replaces, after a grace period", async () => {
    transport._retireGraceMs = 50;
    await transport.fetch(`${GOOGLE}/search?q=alpha`, { match: MATCH }, {});
    const reloaded = new Transport();
    reloaded.configure({ endpoint: cdp.endpoint, warmUrls: "", timeout: "3000" });
    expect((await reloaded.fetch(`${GOOGLE}/search?q=beta`, { match: MATCH }, {})).status).toBe(200);
    expect(await _until(() => !cdp.openTargets().includes("T1"))).toBe(true);
    expect(cdp.openTargets()).toEqual(["T2"]);
    expect(transport.available()).toBe(false);
    expect((await reloaded.fetch(`${GOOGLE}/search?q=gamma`, { match: MATCH }, {})).status).toBe(200);
    reloaded._browser.close();
  });

  test("keeps its tabs when its own settings are saved again", async () => {
    transport._retireGraceMs = 0;
    await transport.fetch(`${GOOGLE}/search?q=alpha`, { match: MATCH }, {});
    transport.configure({ endpoint: cdp.endpoint, warmUrls: "", timeout: "3000" });
    await Bun.sleep(30);
    expect(transport.available()).toBe(true);
    expect(cdp.openTargets()).toEqual(["T1"]);
  });

  test("leaves an instance installed under another name alone", async () => {
    transport._retireGraceMs = 0;
    const other = new Transport();
    other.name = "another-warm-tab";
    other.configure({ endpoint: cdp.endpoint, warmUrls: "" });
    await Bun.sleep(30);
    expect(transport.available()).toBe(true);
  });

  test("closes a tab it could not set up", async () => {
    for (const method of ["Target.attachToTarget", "Fetch.enable"]) {
      cdp.failing.add(method);
      expect((await transport.fetch(`${GOOGLE}/search?q=alpha`, { match: MATCH }, {})).status).toBe(503);
      expect(await _until(() => cdp.openTargets().length === 0)).toBe(true);
      cdp.failing.delete(method);
    }
  });

  test("replaces a tab whose process was killed", async () => {
    await transport.fetch(`${GOOGLE}/search?q=alpha`, { match: MATCH }, {});
    const { live } = await transport._browser.entryFor(GOOGLE);
    cdp.crash("T1");
    expect(await _until(() => live.isClosed())).toBe(true);
    expect((await transport.fetch(`${GOOGLE}/search?q=beta`, { match: MATCH }, {})).status).toBe(200);
    expect(await _until(() => !cdp.openTargets().includes("T1"))).toBe(true);
    expect(cdp.openTargets()).toEqual(["T2"]);
  });

  test("warms the configured pages at start", async () => {
    transport.configure({ endpoint: cdp.endpoint, warmUrls: `${GOOGLE}/search?q=weather\nnot a url`, timeout: "3000" });
    expect(await transport.warmUp()).toEqual([200]);
    expect(site.navigations).toContain(`${GOOGLE}/search?q=weather`);
  });
});
