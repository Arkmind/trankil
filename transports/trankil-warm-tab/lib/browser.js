import { CONSENT_COOKIES, HEADLESS_MARK, LOG_TAG, RETIRE_GRACE_MS } from "./const.js";
import { openCdp, resolveSocketUrl } from "./cdp.js";
import { openTab } from "./tab.js";
import { VERDICT } from "./verdict.js";

const _platform = (ua) => {
  if (/Windows/.test(ua)) return "Windows";
  if (/Mac OS X/.test(ua)) return "macOS";
  if (/Android/.test(ua)) return "Android";
  return "Linux";
};

export const userAgentOverride = (browserUa) => {
  if (!browserUa || !browserUa.includes(HEADLESS_MARK)) return null;
  const userAgent = browserUa.replace(HEADLESS_MARK, "Chrome");
  const full = userAgent.match(/Chrome\/([\d.]+)/)?.[1] || "";
  const major = full.split(".")[0] || "";
  const brand = (version) => [
    { brand: "Chromium", version },
    { brand: "Google Chrome", version },
    { brand: "Not_A Brand", version: major ? "99" : "" },
  ];
  return {
    userAgent,
    userAgentMetadata: {
      brands: brand(major),
      fullVersionList: brand(full),
      fullVersion: full,
      platform: _platform(userAgent),
      platformVersion: "",
      architecture: "x86",
      bitness: "64",
      model: "",
      mobile: false,
    },
  };
};

const _consentCookies = (origin) => {
  const host = new URL(origin).hostname;
  return CONSENT_COOKIES.filter((cookie) => cookie.host.test(host)).map((cookie) => ({
    name: cookie.name,
    value: cookie.value,
    domain: `.${host.replace(/^www\./, "")}`,
    path: "/",
    secure: true,
  }));
};

export const createBrowser = ({ endpoint, maxTabs, tabTtlMs, doFetch = fetch }) => {
  const entries = new Map();
  let session = null;

  const _connect = async () => {
    const cdp = await openCdp(await resolveSocketUrl(endpoint, doFetch));
    try {
      const { browserContextId } = await cdp.send("Target.createBrowserContext", { disposeOnDetach: true });
      const version = await cdp.send("Browser.getVersion");
      cdp.onClose(() => {
        if (session?.cdp === cdp) session = null;
        entries.clear();
      });
      return { cdp, browserContextId, userAgent: userAgentOverride(version.userAgent) };
    } catch (err) {
      cdp.close();
      throw err;
    }
  };

  const _session = () => {
    if (session && !session.cdp?.isClosed?.()) return session.ready;
    const ready = _connect().catch((err) => {
      session = null;
      throw err;
    });
    session = { ready };
    ready.then((live) => {
      if (session?.ready === ready) Object.assign(session, live);
    }, () => {});
    return ready;
  };

  const _openFor = async (origin) => {
    const live = await _session();
    const cookies = _consentCookies(origin);
    if (cookies.length) {
      await live.cdp
        .send("Storage.setCookies", { cookies, browserContextId: live.browserContextId })
        .catch((err) => console.debug(`${LOG_TAG} consent cookie not set: ${err?.message || err}`));
    }
    return openTab(live.cdp, { browserContextId: live.browserContextId, userAgent: live.userAgent });
  };

  function _drop(origin, entry) {
    if (entries.get(origin) === entry) entries.delete(origin);
    entry.tab.then((tab) => tab.close(), () => {});
  }

  function _evict() {
    if (entries.size < maxTabs) return;
    const [origin, entry] = [...entries].sort((a, b) => a[1].lastUsed - b[1].lastUsed)[0];
    _drop(origin, entry);
  }

  const isStale = (entry) => Date.now() - entry.createdAt > tabTtlMs;

  function refresh(entry, url, match, timeoutMs) {
    if (entry.refreshing || entries.get(entry.origin) !== entry) return;
    entry.refreshing = _openFor(entry.origin)
      .then(async (tab) => {
        const page = await tab.navigate(url, match, timeoutMs).catch(() => null);
        if (page?.verdict !== VERDICT.OK || entries.get(entry.origin) !== entry) {
          await tab.close();
          return;
        }
        const retired = entry.live;
        entry.live = tab;
        entry.tab = Promise.resolve(tab);
        entry.createdAt = Date.now();
        entry.warm = true;
        setTimeout(() => retired?.close(), RETIRE_GRACE_MS);
      })
      .catch((err) => console.debug(`${LOG_TAG} refresh of ${entry.origin} failed: ${err?.message || err}`))
      .finally(() => {
        entry.refreshing = null;
      });
  }

  const entryFor = async (origin) => {
    const now = Date.now();
    const known = entries.get(origin);
    if (known && !known.nav && known.live?.isClosed()) _drop(origin, known);
    let entry = entries.get(origin);
    if (!entry) {
      _evict();
      entry = { origin, createdAt: now, lastUsed: now, warm: false, nav: null, live: null, refreshing: null };
      entry.tab = _openFor(origin).then((tab) => {
        entry.live = tab;
        return tab;
      });
      entry.tab.catch(() => {
        if (entries.get(origin) === entry) entries.delete(origin);
      });
      entries.set(origin, entry);
    }
    entry.lastUsed = now;
    await entry.tab;
    return entry;
  };

  function close() {
    for (const [origin, entry] of [...entries]) _drop(origin, entry);
    const current = session;
    session = null;
    current?.ready?.then((live) => live.cdp.close(), () => {});
  }

  return { entryFor, isStale, refresh, close };
};
