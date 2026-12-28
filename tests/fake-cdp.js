const WALL_HTML =
  '<!doctype html><html><head><title>Google Search</title></head><body><noscript><meta content="0;url=/httpservice/retry/enablejs?sei=x" http-equiv="refresh"></noscript></body></html>';
const CAPTCHA_HTML = '<html><body><form id="captcha-form"></form></body></html>';

const _serp = (q) =>
  `<!doctype html><html><body><div id="search"><div data-hveid="1"><a href="/goto?url=t1"><h3>${q} one</h3></a></div><div data-hveid="2"><a href="https://direct.example/"><h3>${q} two</h3></a></div></div></body></html>`;

export const googleLikeSite = () => {
  const site = {
    passed: false,
    navigations: [],
    pageFetches: [],
    hang: new Set(),
    respond(url) {
      const u = new URL(url);
      if (u.pathname.startsWith("/sorry")) return { status: 429, body: CAPTCHA_HTML, url };
      if (u.pathname === "/captcha") {
        const sorry = `${u.origin}/sorry/index?continue=x`;
        return { status: 429, body: CAPTCHA_HTML, url: sorry };
      }
      if (u.pathname === "/goto") {
        return { status: 302, location: `https://target.example/${u.searchParams.get("url")}`, url };
      }
      if (u.pathname === "/search") {
        if (!site.passed) return { status: 200, body: WALL_HTML, url };
        return { status: 200, body: _serp(u.searchParams.get("q")), url };
      }
      return { status: 200, body: "<!doctype html><html><body>home</body></html>", url };
    },
  };
  return site;
};

const _fetchArgs = (expression) => JSON.parse(expression.slice(expression.lastIndexOf("})(") + 3, -1));

const _selector = (expression) => JSON.parse(expression.match(/const sel = (".*?");/)[1]);

export const startFakeCdp = (site) => {
  const calls = [];
  const sockets = new Set();
  let doc = 1;
  let page = { url: "about:blank", html: "<html><body></body></html>" };
  let pendingPass = null;
  let nextRequest = 0;
  const waitingContinue = new Map();
  const failing = new Set();
  const contexts = new Map();
  const targets = new Map();

  function _event(ws, sessionId, method, params) {
    ws.send(JSON.stringify({ method, params, sessionId }));
  }

  const _navigate = (url) => {
    site.navigations.push(url);
    const reply = site.respond(url);
    doc += 1;
    page = { url: reply.url, html: reply.body ?? "" };
    if (page.html.includes("enablejs")) pendingPass = url;
  };

  const _probe = (expression) => {
    const state = { doc, ready: "complete", url: page.url, head: page.html.slice(0, 4000) };
    const sel = _selector(expression);
    state.domHit = sel ? page.html.includes("<h3") : null;
    if (pendingPass) {
      site.passed = true;
      const url = pendingPass;
      pendingPass = null;
      doc += 1;
      page = { url, html: site.respond(url).body };
    }
    return state;
  };

  const _pageFetch = async (ws, sessionId, args) => {
    site.pageFetches.push(args);
    if (site.hang.has(args.url)) return new Promise(() => {});
    const reply = site.respond(args.url);
    if (reply.location && args.redirect === "manual") {
      const requestId = `r${++nextRequest}`;
      const continued = new Promise((resolve) => waitingContinue.set(requestId, resolve));
      _event(ws, sessionId, "Fetch.requestPaused", {
        requestId,
        request: { url: args.url },
        responseStatusCode: reply.status,
        responseHeaders: [{ name: "Location", value: reply.location }],
      });
      await continued;
      return { ok: true, status: 0, type: "opaqueredirect", url: "", headers: [], body: "" };
    }
    if (reply.location) return { ok: false, error: "Failed to fetch" };
    return {
      ok: true,
      status: reply.status,
      type: "basic",
      url: reply.url,
      headers: [["content-type", "text/html; charset=utf-8"], ["content-encoding", "br"]],
      body: reply.body,
    };
  };

  const _evaluate = async (ws, sessionId, { expression }) => {
    if (expression === "performance.timeOrigin") return doc;
    if (expression.includes("document.readyState")) return _probe(expression);
    if (expression.includes("outerHTML")) return { url: page.url, html: page.html };
    if (expression.includes("await fetch(")) return _pageFetch(ws, sessionId, _fetchArgs(expression));
    throw new Error(`fake CDP cannot evaluate ${expression.slice(0, 40)}`);
  };

  const _openTarget = (ws, { browserContextId }) => {
    const targetId = `T${calls.filter((c) => c.method === "Target.createTarget").length}`;
    targets.set(targetId, { ws, browserContextId });
    return { targetId };
  };

  const _openContext = (ws, { disposeOnDetach = false }) => {
    const browserContextId = `ctx-${contexts.size + 1}`;
    contexts.set(browserContextId, { ws, disposeOnDetach });
    return { browserContextId };
  };

  function _detach(ws) {
    for (const [targetId, target] of targets) {
      const context = contexts.get(target.browserContextId);
      if (context?.ws === ws && context.disposeOnDetach) targets.delete(targetId);
    }
  }

  const _answer = async (ws, { method, params, sessionId }) => {
    if (failing.has(method)) throw new Error(`${method} refused`);
    switch (method) {
      case "Target.createBrowserContext":
        return _openContext(ws, params);
      case "Browser.getVersion":
        return {
          userAgent:
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.8127.36 Safari/537.36",
        };
      case "Target.createTarget":
        return _openTarget(ws, params);
      case "Target.closeTarget":
        return { success: targets.delete(params.targetId) };
      case "Target.attachToTarget":
        return { sessionId: `S-${params.targetId}` };
      case "Page.createIsolatedWorld":
        return { executionContextId: 42 };
      case "Page.navigate":
        _navigate(params.url);
        return { frameId: "F" };
      case "Runtime.evaluate":
        return { result: { type: "object", value: await _evaluate(ws, sessionId, params) } };
      case "Fetch.continueRequest":
        waitingContinue.get(params.requestId)?.();
        waitingContinue.delete(params.requestId);
        return {};
      default:
        return {};
    }
  };

  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch(req, srv) {
      if (srv.upgrade(req)) return undefined;
      return new Response("not a websocket", { status: 400 });
    },
    websocket: {
      open(ws) {
        sockets.add(ws);
      },
      close(ws) {
        sockets.delete(ws);
        _detach(ws);
      },
      async message(ws, raw) {
        const message = JSON.parse(String(raw));
        calls.push(message);
        try {
          const result = await _answer(ws, message);
          ws.send(JSON.stringify({ id: message.id, result, ...(message.sessionId ? { sessionId: message.sessionId } : {}) }));
        } catch (err) {
          ws.send(JSON.stringify({ id: message.id, error: { message: err.message } }));
        }
      },
    },
  });

  return {
    endpoint: `ws://127.0.0.1:${server.port}/devtools/browser/fake`,
    calls,
    failing,
    count: (method) => calls.filter((c) => c.method === method).length,
    openTargets: () => [...targets.keys()],
    crash(targetId) {
      _event(targets.get(targetId).ws, `S-${targetId}`, "Inspector.targetCrashed", {});
    },
    dropConnections() {
      for (const ws of sockets) ws.terminate();
    },
    stop() {
      for (const ws of sockets) ws.close();
      server.stop(true);
    },
  };
};
