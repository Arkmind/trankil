import {
  BLOCKED_RESOURCES,
  NAV_DOM_GRACE_MS,
  NAV_POLL_MS,
  NAV_SETTLE_MS,
  REDIRECT_MEMORY_MAX,
  REDIRECT_MEMORY_MS,
  REDIRECT_STATUSES,
} from "./const.js";
import { DOC_SCRIPT, HTML_SCRIPT, fetchScript, probeScript } from "./page-scripts.js";
import { VERDICT, judge } from "./verdict.js";

const WORLD_NAME = "trankil-warm-tab";

const PAUSE_PATTERNS = [
  ...BLOCKED_RESOURCES.map((resourceType) => ({ urlPattern: "*", resourceType, requestStage: "Request" })),
  { urlPattern: "*", resourceType: "Fetch", requestStage: "Response" },
];

const _sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const _header = (headers, name) =>
  (headers || []).find((h) => h.name.toLowerCase() === name)?.value || "";

const _redirectKey = (url) => {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    return parsed.href;
  } catch {
    return String(url);
  }
};

const _isContextGone = (err) =>
  /context|Cannot find|destroyed|Inspected target navigated/i.test(String(err?.message || err));

export const openTab = async (cdp, { browserContextId, userAgent } = {}) => {
  const { targetId } = await cdp.send("Target.createTarget", {
    url: "about:blank",
    ...(browserContextId ? { browserContextId } : {}),
  });
  let tab = null;
  try {
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    tab = createTab(cdp, { targetId, sessionId });
    await tab.setup(userAgent);
    return tab;
  } catch (err) {
    if (tab) tab.close();
    else cdp.send("Target.closeTarget", { targetId }).catch(() => {});
    throw err;
  }
};

export const createTab = (cdp, { targetId, sessionId }) => {
  const redirects = new Map();
  let worldId = 0;
  let closed = false;

  const send = (method, params = {}, timeoutMs) => cdp.send(method, params, sessionId, timeoutMs);

  function _remember(url, status, location) {
    if (redirects.size >= REDIRECT_MEMORY_MAX) redirects.delete(redirects.keys().next().value);
    redirects.set(_redirectKey(url), { status, location, at: Date.now() });
  }

  function _onPaused(params) {
    const { requestId, request, responseStatusCode, responseHeaders } = params;
    if (responseStatusCode === undefined && params.responseErrorReason === undefined) {
      send("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" }).catch(() => {});
      return;
    }
    if (REDIRECT_STATUSES.includes(responseStatusCode)) {
      const location = _header(responseHeaders, "location");
      if (location) _remember(request.url, responseStatusCode, location);
    }
    send("Fetch.continueRequest", { requestId }).catch(() => {});
  }

  const unsubscribe = cdp.on((message) => {
    if (message.method === "Target.detachedFromTarget" && message.params?.sessionId === sessionId) closed = true;
    if (message.sessionId !== sessionId) return;
    if (message.method === "Inspector.targetCrashed") closed = true;
    if (message.method === "Fetch.requestPaused") _onPaused(message.params);
  });

  const setup = async (userAgent) => {
    await send("Fetch.enable", { patterns: PAUSE_PATTERNS });
    if (userAgent) await send("Emulation.setUserAgentOverride", userAgent);
  };

  const _evaluate = async (expression, { contextId, timeoutMs } = {}) => {
    const reply = await send(
      "Runtime.evaluate",
      {
        expression,
        awaitPromise: true,
        returnByValue: true,
        ...(contextId ? { contextId } : {}),
      },
      timeoutMs,
    );
    if (reply.exceptionDetails) {
      throw new Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text || "page script failed");
    }
    return reply.result?.value;
  };

  const _world = async () => {
    if (worldId) return worldId;
    const { executionContextId } = await send("Page.createIsolatedWorld", {
      frameId: targetId,
      worldName: WORLD_NAME,
    });
    worldId = executionContextId;
    return worldId;
  };

  const fetchInPage = async (args, timeoutMs) => {
    const expression = fetchScript(args);
    try {
      return await _evaluate(expression, { contextId: await _world(), timeoutMs });
    } catch (err) {
      if (!_isContextGone(err)) throw err;
      worldId = 0;
      return _evaluate(expression, { contextId: await _world(), timeoutMs });
    }
  };

  const takeRedirect = (url) => {
    const key = _redirectKey(url);
    const hit = redirects.get(key);
    if (!hit) return null;
    redirects.delete(key);
    return Date.now() - hit.at <= REDIRECT_MEMORY_MS ? hit : null;
  };

  const _probe = (domMatch) => _evaluate(probeScript(domMatch), { timeoutMs: 2000 }).catch(() => null);

  const _settled = (state, match, completeSince) => {
    const verdict = judge({ status: 200, url: state.url, body: state.head }, match);
    if (verdict !== VERDICT.OK) return verdict === VERDICT.CAPTCHA ? verdict : null;
    if (state.domHit) return verdict;
    if (!completeSince) return null;
    const grace = match?.domMatch ? NAV_DOM_GRACE_MS : NAV_SETTLE_MS;
    return Date.now() - completeSince >= grace ? verdict : null;
  };

  const navigate = async (url, match, timeoutMs) => {
    const deadline = Date.now() + timeoutMs;
    const before = await _evaluate(DOC_SCRIPT, { timeoutMs: 2000 }).catch(() => null);
    worldId = 0;
    const nav = await send("Page.navigate", { url }, timeoutMs);
    if (nav.errorText) return { verdict: VERDICT.WALL, error: nav.errorText };
    let verdict = null;
    let doc = null;
    let completeSince = 0;
    while (!verdict && Date.now() < deadline) {
      await _sleep(NAV_POLL_MS);
      const state = await _probe(match?.domMatch);
      if (!state || state.doc === before) continue;
      if (state.doc !== doc) {
        doc = state.doc;
        completeSince = 0;
      }
      if (state.ready === "complete" && !completeSince) completeSince = Date.now();
      verdict = _settled(state, match, completeSince);
    }
    if (!verdict) return { verdict: VERDICT.WALL, error: "page never settled" };
    worldId = 0;
    const page = await _evaluate(HTML_SCRIPT, { timeoutMs: 5000 });
    return { verdict, url: page.url, html: page.html };
  };

  const close = async () => {
    closed = true;
    unsubscribe();
    await cdp.send("Target.closeTarget", { targetId }).catch(() => {});
  };

  return {
    targetId,
    sessionId,
    setup,
    fetchInPage,
    takeRedirect,
    navigate,
    close,
    isClosed: () => closed || cdp.isClosed(),
  };
};
