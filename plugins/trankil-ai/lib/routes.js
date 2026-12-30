import { json, queryLocale } from "../_kit/kit.js";
import { completeChat, streamChat } from "./model.js";
import { chatMessages, parseSuggestions, rowsBlock, suggestMessages } from "./prompt.js";
import { sealExtra, unseal, unsealExtra } from "./seal.js";
import { searchAuth } from "./search.js";
import { canUse } from "./access.js";
import { config, isConfigured } from "./settings.js";
import { availableGroups, enabledGroups, groupLabels, groupName, seedyFor } from "./groups.js";
import { queryLang } from "./lang.js";
import { callOf, offeredTools, parseArgs, toolDefinitions } from "./tools.js";

const NS = "trankil-ai-slot";
const ENCODER = new TextEncoder();
const PING = ENCODER.encode(": ping\n\n");
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const SUGGEST_TOKENS = 600;
const FINAL_NUDGE = "Answer the question now from what you have, without calling any tool.";

export const LIMITS = Object.freeze({ bodyBytes: 256 * 1024, followUps: 8, question: 500, answer: 16_000, extras: 8 });

const REFUSED_TOOLS = new Set([400, 404, 405, 415, 422, 501]);
const MAX_GROUPS = 80;
const GROUP_ID = /^[a-z][a-z0-9-]{1,29}$/;
const TYPES_TTL_MS = 5 * 60 * 1000;

export const timing = { pingMs: 15_000, streamMs: 180_000, suggestMs: 30_000 };

const ERROR_STATUS = { "bad-signature": 403, expired: 410, "bad-context": 400 };

let _fetch = null;
let _signProxyUrl = null;
let _searchFetch = (url, init) => fetch(url, init);
let _searchTypes = null;
let _types = { at: 0, list: ["web"] };
let _toolsRefused = false;

export function setRouteFetch(fetchFn) {
  _fetch = typeof fetchFn === "function" ? fetchFn : null;
}

export function setProxySigner(signFn) {
  _signProxyUrl = typeof signFn === "function" ? signFn : null;
}

export function setSearchFetch(fetchFn) {
  _searchFetch = typeof fetchFn === "function" ? fetchFn : (url, init) => fetch(url, init);
}

export function setSearchTypes(listFn) {
  _searchTypes = typeof listFn === "function" ? listFn : null;
  _types = { at: 0, list: ["web"] };
}

export function forgetTools() {
  _toolsRefused = false;
}

const _availableTypes = async () => {
  if (!_searchTypes || Date.now() - _types.at < TYPES_TTL_MS) return _types.list;
  try {
    const list = await _searchTypes();
    _types = { at: Date.now(), list: Array.isArray(list) ? list.filter((type) => typeof type === "string") : ["web"] };
  } catch {
    _types = { at: Date.now(), list: ["web"] };
  }
  return _types.list;
};

const _fail = (status, error) => json({ ok: false, error }, status);

const _crossSite = (req) => {
  const site = req.headers.get("sec-fetch-site");
  return Boolean(site) && site !== "same-origin";
};

export const readJson = async (req, max = LIMITS.bodyBytes) => {
  if (!String(req.headers.get("content-type") || "").toLowerCase().startsWith("application/json")) return { status: 415, error: "bad-type" };
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > max) return { status: 413, error: "too-large" };
  if (!req.body) return { status: 400, error: "bad-request" };
  const reader = req.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        reader.cancel().catch(() => {});
        return { status: 413, error: "too-large" };
      }
      chunks.push(value);
    }
  } catch {
    return { status: 400, error: "bad-request" };
  }
  try {
    const value = JSON.parse(new TextDecoder().decode(Buffer.concat(chunks)));
    return value && typeof value === "object" && !Array.isArray(value) ? { body: value } : { status: 400, error: "bad-request" };
  } catch {
    return { status: 400, error: "bad-request" };
  }
};

export const checkMessages = (list, last) => {
  if (!Array.isArray(list)) return { error: "bad-messages" };
  if (list.length > LIMITS.followUps * 2) return { error: "too-many" };
  if (last === "assistant" && list.length === 0) return { error: "bad-roles" };
  if (list.length % 2 !== (last === "assistant" ? 1 : 0)) return { error: "bad-roles" };
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const role = i % 2 === 0 ? "assistant" : "user";
    if (!item || typeof item !== "object" || item.role !== role || typeof item.content !== "string") return { error: "bad-roles" };
    const content = item.content.replace(CONTROL, "").trim();
    if (!content) return { error: "empty" };
    if (content.length > (role === "user" ? LIMITS.question : LIMITS.answer)) return { error: "too-long" };
    out.push({ role, content });
  }
  return { messages: out };
};

export const checkExtras = (list) => {
  if (list === undefined || list === null) return { extras: [] };
  if (!Array.isArray(list) || list.length > LIMITS.extras) return { error: "bad-extra" };
  const extras = [];
  for (const token of list) {
    const opened = unsealExtra(token);
    if (opened.error === "expired") return { error: "expired" };
    if (opened.error) return { error: "bad-extra" };
    extras.push({ q: opened.payload.q, r: opened.payload.r });
  }
  return { extras };
};

const _refused = (req) => {
  if (!isConfigured() || !_fetch) return _fail(404, "not-configured");
  return _crossSite(req) ? _fail(403, "forbidden") : null;
};

const _opened = async (req) => {
  const read = await readJson(req);
  if (read.error) return { error: _fail(read.status, read.error) };
  const opened = unseal(read.body.ctx);
  if (opened.error) return { error: _fail(ERROR_STATUS[opened.error] || 400, opened.error) };
  return { body: read.body, payload: opened.payload };
};

const _guard = async (req, auth, last) => {
  const refused = _refused(req);
  if (refused) return { error: refused };
  if (!(await canUse(req, auth?.authenticated))) return { error: _fail(401, "sign-in") };
  const read = await _opened(req);
  if (read.error) return read;
  const checked = checkMessages(read.body.messages ?? [], last);
  if (checked.error) return { error: _fail(400, checked.error) };
  const more = checkExtras(read.body.extra);
  if (more.error) return { error: _fail(more.error === "expired" ? 410 : 400, more.error) };
  const wanted = read.body.tools;
  if (wanted !== undefined && (!Array.isArray(wanted) || wanted.length > MAX_GROUPS || !wanted.every((group) => typeof group === "string" && GROUP_ID.test(group)))) {
    return { error: _fail(400, "bad-tools") };
  }
  return {
    wanted,
    payload: read.payload,
    messages: checked.messages,
    extras: more.extras,
    auth: searchAuth(read.body.auth),
    forwardedFor: String(req.headers.get("x-forwarded-for") || ""),
  };
};

const _event = (name, data) => ENCODER.encode(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);

const _useTool = async (call, ctx, send, abort) => {
  if (ctx.left <= 0) return "No tool calls left for this question: answer from what you have.";
  ctx.left -= 1;
  const runner = ctx.offered.get(call.name);
  if (!runner) return `There is no tool called "${String(call.name).slice(0, 40)}" here.`;
  if (runner.name === "search" && ctx.slots <= 0) return "No more results can be added in this conversation: answer from the numbered results.";
  const args = parseArgs(call.args);
  const i = ctx.step++;
  const tool = runner.group;
  const started = Date.now();
  send(_event("step", { i, tool, call: callOf(runner, args, ctx.deps) }));
  const finish = (ok, info = {}) => send(_event("step-done", { i, ok, ms: Date.now() - started, info }));
  let result;
  try {
    result = await runner.run(args, { ...ctx.deps, signal: abort });
  } catch (err) {
    if (abort.aborted) throw err;
    console.debug(`[${NS}] ${call.name}: ${err?.message || err}`);
    finish(false);
    return `The ${call.name} tool failed. Answer from what you have.`;
  }
  if (result.cards) send(_event("titles", { ...result.cards, rq: ctx.requestPath }));
  const rows = result.rows && ctx.slots > 0 ? result.rows : [];
  const from = ctx.rows.length + 1;
  rows.forEach((row, n) => {
    ctx.rows.push(row);
    ctx.names.push(result.names?.[n] || "");
    ctx.seen.add(row[1]);
  });
  if (rows.length) {
    ctx.slots -= 1;
    send(_event("sources", { from, rows: rows.map(([title, url], n) => [title, url, result.names?.[n] || ""]), x: sealExtra(result.label || call.name, rows), tool }));
  }
  finish(true, result.info || {});
  if (!result.rows) return result.content;
  if (result.rows.length && !rows.length) return result.intro || "No more results can be added in this conversation: answer from the numbered results.";
  return rows.length ? `${result.intro}\n\n${rowsBlock(rows, from)}` : result.empty || "Nothing found.";
};

const _relay = (prompt, signal) => {
  const local = new AbortController();
  const abort = AbortSignal.any([local.signal, AbortSignal.timeout(timing.streamMs), ...(signal ? [signal] : [])]);
  let ping = null;
  const stop = () => {
    clearInterval(ping);
    local.abort();
  };
  return new ReadableStream({
    async start(controller) {
      const send = (chunk) => {
        try {
          controller.enqueue(chunk);
        } catch {
          stop();
        }
      };
      send(PING);
      if (prompt.locale) send(_event("lang", { locale: prompt.locale }));
      ping = setInterval(() => send(PING), timing.pingMs);
      let size = 0;
      try {
        const cfg = config();
        const ctx = { ...prompt.tools, left: prompt.budget };
        const messages = [...prompt.messages];
        let offer = prompt.budget > 0 && prompt.definitions.length > 0 && !_toolsRefused;
        const ask = async (list, tools, toolChoice) => {
          let calls = [];
          let said = "";
          for await (const part of streamChat(_fetch, cfg, list, { maxTokens: cfg.maxTokens, signal: abort, tools, toolChoice })) {
            if (part.calls) {
              calls = part.calls;
              continue;
            }
            if (part.reset) {
              size = 0;
              said = "";
              send(_event("reset", {}));
              continue;
            }
            size += part.text.length;
            said += part.text;
            send(_event("delta", { t: part.text }));
            if (size >= LIMITS.answer) break;
          }
          return { calls, said };
        };
        for (let round = 0; round <= prompt.budget; round++) {
          const tools = offer ? prompt.definitions : undefined;
          let reply;
          try {
            reply = await ask(messages, tools, offer && ctx.left <= 0 ? "none" : "auto");
          } catch (err) {
            if (!tools || size || !REFUSED_TOOLS.has(err?.status)) throw err;
            _toolsRefused = true;
            offer = false;
            round -= 1;
            continue;
          }
          const { calls, said } = reply;
          if (!calls.length || !tools || ctx.left <= 0 || size >= LIMITS.answer) break;
          if (said) {
            size = 0;
            send(_event("reset", {}));
          }
          messages.push({
            role: "assistant",
            content: said || null,
            tool_calls: calls.map((call) => ({ id: call.id, type: "function", function: { name: call.name, arguments: call.args || "{}" } })),
          });
          for (const call of calls) {
            const content = await _useTool(call, ctx, send, abort);
            messages.push({ role: "tool", tool_call_id: call.id, content });
          }
        }
        if (!size && messages.length > prompt.messages.length) {
          await ask([...messages, { role: "user", content: FINAL_NUDGE }], offer ? prompt.definitions : undefined, offer ? "none" : undefined);
        }
        send(_event("done", { cut: size >= LIMITS.answer }));
      } catch (err) {
        if (!signal?.aborted && !local.signal.aborted) {
          console.debug(`[${NS}] chat: ${err?.message || err}`);
          send(_event("error", { error: abort.aborted ? "timeout" : "upstream" }));
        }
      } finally {
        stop();
        try {
          controller.close();
        } catch {}
      }
    },
    cancel() {
      stop();
    },
  });
};

const REQUEST_PATH = /^\/api\/plugin\/[\w.-]+\/request$/;

const _requestPath = (library) => {
  const path = _safely(() => String(library.requestPath?.() || ""));
  return REQUEST_PATH.test(path) ? path : "";
};

const _safely = (fn) => {
  try {
    return fn();
  } catch {
    return false;
  }
};

export const toolBudget = () => {
  const cfg = config();
  return cfg.tools ? cfg.maxTools : 0;
};


const _askedLang = (messages) => {
  const asked = messages.findLast((message) => message.role === "user");
  return asked ? queryLang(asked.content) : "";
};

const _chat = async (req, auth) => {
  const { error, payload, messages, extras, auth: searchToken, forwardedFor, wanted } = await _guard(req, auth, "user");
  if (error) return error;
  const authenticated = auth?.authenticated === true;
  const available = availableGroups(authenticated);
  const groups = enabledGroups(available, wanted);
  const off = available.filter((group) => !groups.includes(group));
  const budget = toolBudget();
  const rows = [...payload.r, ...extras.flatMap((extra) => extra.r)];
  const names = rows.map(() => "");
  const seen = new Set(rows.map((row) => row[1]));
  const types = budget && groups.includes("web") ? await _availableTypes() : ["web"];
  const library = budget ? seedyFor(authenticated) : null;
  const canRequest = Boolean(library) && authenticated && _safely(() => library.canRequest?.() === true);
  const offered = budget ? offeredTools(groups, authenticated) : [];
  const locale = queryLocale(_askedLang(messages) || payload.l, payload.p);
  const labels = groupLabels(authenticated);
  const tools = {
    rows,
    names,
    seen,
    step: 0,
    offered: new Map(offered.map((tool) => [tool.name, tool])),
    slots: Math.max(0, LIMITS.extras - extras.length),
    requestPath: canRequest ? _requestPath(library) : "",
    deps: {
      library,
      canRequest,
      locale,
      pageCount: payload.r.length,
      next: () => rows.length + 1,
      nameOf: (n) => names[n - 1] || "",
      tool: {
        locale,
        lang: locale.slice(0, 2).toLowerCase(),
        authenticated,
        now: Date.now(),
        results: payload.r.map(([title, url], i) => ({ n: i + 1, title, url })),
      },
      signProxyUrl: _signProxyUrl,
      fetch: _fetch,
      searchFetch: _searchFetch,
      auth: searchToken,
      forwardedFor,
      seen,
      types,
      now: () => Date.now(),
      source: (n) => rows[n - 1] || null,
      numberOf: (url) => rows.findIndex((row) => row[1] === url) + 1,
    },
  };
  const definitions = toolDefinitions(offered, { types });
  const prompt = {
    messages: chatMessages(payload, messages, Date.now(), {
      extras,
      tools: offered.length ? budget : 0,
      uses: offered.map((tool) => [tool.name, tool.use || ""]),
      off: budget ? off.map((group) => groupName(group, labels)) : [],
    }),
    budget,
    definitions,
    tools,
    locale,
  };
  return new Response(_relay(prompt, req.signal), {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
      "X-Content-Type-Options": "nosniff",
    },
  });
};

const _suggest = async (req, auth) => {
  const { error, payload, messages, extras } = await _guard(req, auth, "assistant");
  if (error) return error;
  const signal = AbortSignal.any([AbortSignal.timeout(timing.suggestMs), ...(req.signal ? [req.signal] : [])]);
  try {
    const text = await completeChat(_fetch, config(), suggestMessages(payload, messages, extras), { maxTokens: Math.max(SUGGEST_TOKENS, config().maxTokens), signal });
    return json({ ok: true, questions: parseSuggestions(text) });
  } catch (err) {
    console.debug(`[${NS}] suggest: ${err?.message || err}`);
    return _fail(502, "upstream");
  }
};

export const cardRoute = (renderCard) => ({
  method: "post",
  path: "/card",
  handler: async (req, auth) => {
    const refused = _refused(req);
    if (refused) return refused;
    const authenticated = auth?.authenticated === true;
    if (!(await canUse(req, authenticated))) return json({ ok: true, html: "" });
    const { error, body, payload } = await _opened(req);
    if (error) return error;
    const page = typeof body.page === "string" ? body.page : payload.p;
    return json({ ok: true, html: await renderCard({ token: body.ctx, locale: payload.p, page, authenticated }) });
  },
});

export const routes = [
  { method: "post", path: "/chat", rateLimit: true, handler: _chat },
  { method: "post", path: "/suggest", rateLimit: true, handler: _suggest },
];
