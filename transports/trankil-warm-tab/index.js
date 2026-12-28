import {
  CAPTCHA_STATUS,
  DEFAULT_COOLDOWN_MIN,
  DEFAULT_MAX_TABS,
  DEFAULT_TAB_TTL_MIN,
  DEFAULT_TIMEOUT_MS,
  FORWARDED_HEADERS,
  LOG_TAG,
  MS_PER_MINUTE,
  RETIRE_GRACE_MS,
  UNREACHABLE_STATUS,
} from "./lib/const.js";
import { createBrowser } from "./lib/browser.js";
import { takeOver } from "./lib/takeover.js";
import { VERDICT, judge } from "./lib/verdict.js";

const TIMEOUT_STATUS = 504;
const BAD_GATEWAY_STATUS = 502;
const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);
const DROPPED_HEADERS = new Set(["content-encoding", "content-length", "transfer-encoding", "set-cookie"]);

const _originOf = (url) => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.origin : "";
  } catch {
    return "";
  }
};

const _isGet = (options) => !options.method || options.method.toUpperCase() === "GET";

const _number = (value, fallback, min, max) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.max(min, Math.min(max, parsed)) : fallback;
};

const _lines = (value) =>
  String(value || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => _originOf(line));

const _forwardHeaders = (headers = {}) => {
  const kept = {};
  for (const [name, value] of Object.entries(headers)) {
    if (FORWARDED_HEADERS.includes(name.toLowerCase()) && typeof value === "string") kept[name] = value;
  }
  return kept;
};

const _bodyText = (body) => {
  if (body === undefined || body === null) return null;
  return typeof body === "string" ? body : new TextDecoder().decode(body);
};

const _empty = (status) => new Response("", { status });

const _html = (html, status = 200) =>
  new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });

const _toResponse = (result) => {
  const status = result.status >= 200 && result.status <= 599 ? result.status : BAD_GATEWAY_STATUS;
  const headers = new Headers();
  for (const [name, value] of result.headers || []) {
    if (!DROPPED_HEADERS.has(name.toLowerCase())) headers.append(name, value);
  }
  return new Response(NULL_BODY_STATUSES.has(status) ? null : result.body, { status, headers });
};

const _abortError = (signal) =>
  signal.reason instanceof Error ? signal.reason : new DOMException("The operation was aborted.", "AbortError");

const _withDeadline = (work, timeoutMs, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(_abortError(signal));
    const timer = setTimeout(() => resolve(_empty(TIMEOUT_STATUS)), timeoutMs);
    const onAbort = () => {
      clearTimeout(timer);
      reject(_abortError(signal));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    work().then(resolve, reject).finally(() => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    });
  });

export default class WarmTabTransport {
  isClientExposed = false;
  name = "trankil-warm-tab";
  displayName = "Trankil · Warm tab";
  description =
    "Keeps one tab per site open in a Chrome you run (over the DevTools protocol) and sends each request as a fetch() from inside that tab, so a site's bot check runs once instead of on every request. Google's results page comes back in 0.3 to 0.7 s once its tab is warm.";
  handlesChallenges = true;
  usesContextProxy = false;

  settingsSchema = [
    {
      key: "endpoint",
      label: "Chrome DevTools endpoint",
      type: "url",
      required: true,
      placeholder: "http://127.0.0.1:9222",
      description:
        "Where your Chrome (or CloakBrowser, or any Chromium) listens for the DevTools protocol: `http://host:9222`, or a `ws://` URL such as browserless's. Anyone who can reach it controls that browser, so keep it on a private network. See the transport's README for a docker compose file.",
    },
    {
      key: "warmUrls",
      label: "Warm up at start",
      type: "textarea",
      default: "https://www.google.com/search?q=weather",
      placeholder: "https://www.google.com/search?q=weather",
      description:
        "Pages to open when degoog starts or reconnects to Chrome, one per line, so the first real search does not pay for the site's bot check. Leave empty to warm each site on its first search.",
    },
    {
      key: "timeout",
      label: "Timeout (ms)",
      type: "number",
      placeholder: String(DEFAULT_TIMEOUT_MS),
      description: "Longest wait for one request, bot check included, 2000 to 60000 ms.",
    },
    {
      key: "tabTtl",
      label: "Tab lifetime (minutes)",
      type: "number",
      placeholder: String(DEFAULT_TAB_TTL_MIN),
      description:
        "After this long, a site's tab is replaced by a fresh one, opened in the background so no search waits for it. Cookies stay until degoog disconnects.",
    },
    {
      key: "cooldown",
      label: "CAPTCHA cooldown (minutes)",
      type: "number",
      placeholder: String(DEFAULT_COOLDOWN_MIN),
      description:
        "When a site answers with a CAPTCHA, requests to it fail fast for this long instead of digging the hole deeper.",
    },
  ];

  timeoutMs = DEFAULT_TIMEOUT_MS;
  _endpoint = "";
  _warmUrls = [];
  _tabTtlMs = DEFAULT_TAB_TTL_MIN * MS_PER_MINUTE;
  _cooldownMs = DEFAULT_COOLDOWN_MIN * MS_PER_MINUTE;
  _cooling = new Map();
  _browser = null;
  _browserFactory = createBrowser;
  _retireGraceMs = RETIRE_GRACE_MS;

  configure(settings) {
    takeOver(this.name, this, () => this._retire());
    const endpoint = String(settings.endpoint || "").trim();
    this.timeoutMs = _number(settings.timeout, DEFAULT_TIMEOUT_MS, 2000, 60000);
    this._tabTtlMs = _number(settings.tabTtl, DEFAULT_TAB_TTL_MIN, 1, 24 * 60) * MS_PER_MINUTE;
    this._cooldownMs = _number(settings.cooldown, DEFAULT_COOLDOWN_MIN, 1, 24 * 60) * MS_PER_MINUTE;
    this._warmUrls = _lines(settings.warmUrls ?? "https://www.google.com/search?q=weather");
    if (endpoint !== this._endpoint) {
      this._browser?.close();
      this._browser = null;
      this._endpoint = endpoint;
    }
    this._cooling.clear();
    this.warmUp();
  }

  _retire() {
    setTimeout(() => {
      this._endpoint = "";
      this._browser?.close();
      this._browser = null;
    }, this._retireGraceMs);
  }

  available() {
    return this._endpoint.length > 0;
  }

  warmUp() {
    if (!this._endpoint) return Promise.resolve([]);
    return Promise.all(
      this._warmUrls.map((url) =>
        this.fetch(url, {}).then(
          (res) => res.status,
          (err) => {
            console.debug(`${LOG_TAG} warmup of ${_originOf(url)} failed: ${err?.message || err}`);
            return 0;
          },
        ),
      ),
    );
  }

  _getBrowser() {
    if (!this._browser) {
      this._browser = this._browserFactory({
        endpoint: this._endpoint,
        maxTabs: DEFAULT_MAX_TABS,
        tabTtlMs: this._tabTtlMs,
      });
    }
    return this._browser;
  }

  _isCooling(origin) {
    const until = this._cooling.get(origin) || 0;
    if (until > Date.now()) return true;
    this._cooling.delete(origin);
    return false;
  }

  _captcha(origin, html = "") {
    this._cooling.set(origin, Date.now() + this._cooldownMs);
    console.warn(`${LOG_TAG} ${origin} answered with a CAPTCHA, pausing it for ${Math.round(this._cooldownMs / MS_PER_MINUTE)} min`);
    return _html(html, CAPTCHA_STATUS);
  }

  async fetch(url, options = {}) {
    const origin = _originOf(url);
    if (!origin || !this._endpoint) return _empty(UNREACHABLE_STATUS);
    if (this._isCooling(origin)) return _empty(CAPTCHA_STATUS);
    return _withDeadline(() => this._send(origin, url, options), this.timeoutMs, options.signal);
  }

  async _send(origin, url, options) {
    const browser = this._getBrowser();
    let entry;
    try {
      entry = await browser.entryFor(origin);
    } catch (err) {
      console.warn(`${LOG_TAG} could not reach Chrome at ${this._endpoint}: ${err?.message || err}`);
      return _empty(UNREACHABLE_STATUS);
    }
    const navigable = _isGet(options) && options.redirect !== "manual";
    if (entry.warm && navigable && browser.isStale(entry)) {
      browser.refresh(entry, url, options.match, this.timeoutMs);
    }
    if (!entry.warm) {
      if (entry.nav) await entry.nav.catch(() => {});
      else if (navigable) return this._navigate(entry, url, options.match);
      else await this._navigate(entry, `${origin}/`, null);
    }
    return this._inPage(entry, url, options, navigable);
  }

  async _navigate(entry, url, match) {
    if (entry.nav) {
      await entry.nav.catch(() => {});
      return null;
    }
    entry.nav = entry.live.navigate(url, match, this.timeoutMs);
    try {
      const page = await entry.nav;
      if (page.verdict === VERDICT.CAPTCHA) return this._captcha(entry.origin, page.html);
      if (page.verdict !== VERDICT.OK) {
        console.debug(`${LOG_TAG} ${entry.origin} did not settle: ${page.error || "blocked"}`);
        return _empty(UNREACHABLE_STATUS);
      }
      entry.warm = true;
      return _html(page.html);
    } catch (err) {
      console.debug(`${LOG_TAG} navigation in ${entry.origin} failed: ${err?.message || err}`);
      return _empty(UNREACHABLE_STATUS);
    } finally {
      entry.nav = null;
    }
  }

  async _pageFetch(entry, url, options) {
    const tab = await entry.tab;
    const args = {
      url,
      method: (options.method || "GET").toUpperCase(),
      headers: _forwardHeaders(options.headers),
      body: _bodyText(options.body),
      redirect: options.redirect || "follow",
    };
    try {
      return await tab.fetchInPage(args, this.timeoutMs);
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  }

  async _inPage(entry, url, options, navigable) {
    let result = await this._pageFetch(entry, url, options);
    if (!result.ok && entry.nav) {
      await entry.nav.catch(() => {});
      result = await this._pageFetch(entry, url, options);
    }
    if (!result.ok) {
      if (navigable) return (await this._navigate(entry, url, options.match)) ?? this._inPage(entry, url, options, false);
      console.debug(`${LOG_TAG} in-page fetch in ${entry.origin} failed: ${result.error}`);
      return _empty(BAD_GATEWAY_STATUS);
    }
    if (result.type === "opaqueredirect") return this._redirect(entry, url);
    const verdict = judge(result, options.match);
    if (verdict === VERDICT.CAPTCHA) return this._captcha(entry.origin, result.body);
    if (verdict === VERDICT.WALL && navigable) {
      entry.warm = false;
      return (await this._navigate(entry, url, options.match)) ?? this._inPage(entry, url, options, false);
    }
    return _toResponse(result);
  }

  async _redirect(entry, url) {
    const tab = await entry.tab;
    const hit = tab.takeRedirect(url);
    if (!hit) return _empty(BAD_GATEWAY_STATUS);
    return new Response(null, { status: hit.status, headers: { Location: hit.location } });
  }
}
