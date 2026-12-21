const THINK_OPEN = "<think>";
const THINK_CLOSE = "</think>";
const MAX_LINE_CHARS = 1_000_000;
const MAX_CALLS = 4;
const MAX_CALL_ARGS = 4000;

const _partialTail = (text) => {
  const at = text.lastIndexOf("<");
  if (at < 0) return "";
  const tail = text.slice(at);
  return THINK_OPEN.startsWith(tail) || THINK_CLOSE.startsWith(tail) ? tail : "";
};

export const thinkSplitter = () => {
  let inThink = false;
  let carry = "";
  let emitted = false;
  const feed = (raw) => {
    let work = carry + raw;
    carry = "";
    const out = [];
    let text = "";
    while (work) {
      if (inThink) {
        const close = work.indexOf(THINK_CLOSE);
        if (close < 0) {
          carry = _partialTail(work);
          break;
        }
        work = work.slice(close + THINK_CLOSE.length);
        inThink = false;
        continue;
      }
      const open = work.indexOf(THINK_OPEN);
      const close = work.indexOf(THINK_CLOSE);
      if (close >= 0 && (open < 0 || close < open)) {
        text = "";
        if (emitted) out.push({ reset: true });
        emitted = false;
        work = work.slice(close + THINK_CLOSE.length);
        continue;
      }
      if (open >= 0) {
        text += work.slice(0, open);
        work = work.slice(open + THINK_OPEN.length);
        inThink = true;
        continue;
      }
      carry = _partialTail(work);
      text += work.slice(0, work.length - carry.length);
      break;
    }
    if (text) {
      out.push({ text });
      emitted = true;
    }
    return out;
  };
  feed.flush = () => {
    const rest = inThink ? "" : carry;
    carry = "";
    return rest;
  };
  return feed;
};

export const stripThink = (text) => {
  const value = String(text ?? "").replace(/<think>[\s\S]*?(?:<\/think>|$)/g, "");
  const orphan = value.lastIndexOf(THINK_CLOSE);
  return (orphan >= 0 ? value.slice(orphan + THINK_CLOSE.length) : value).trim();
};

export async function* readSse(body) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let data = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).replace(/\r$/, "");
        buffer = buffer.slice(nl + 1);
        if (!line) {
          if (data.length) yield data.join("\n");
          data = [];
        } else if (line.startsWith("data:")) {
          data.push(line.slice(5).replace(/^ /, ""));
        }
      }
      if (buffer.length > MAX_LINE_CHARS) throw new Error("Oversized line from the model");
    }
    const last = buffer.replace(/\r$/, "");
    if (last.startsWith("data:")) data.push(last.slice(5).replace(/^ /, ""));
    if (data.length) yield data.join("\n");
  } finally {
    reader.cancel().catch(() => {});
  }
}

const _headers = (cfg, stream) => ({
  "Content-Type": "application/json",
  Accept: stream ? "text/event-stream" : "application/json",
  ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
});

export const requestBody = (cfg, messages, { stream, maxTokens, tools, toolChoice }) => ({
  model: cfg.model,
  messages,
  stream,
  max_tokens: maxTokens,
  ...(tools?.length ? { tools, tool_choice: toolChoice || "auto" } : {}),
  ...(cfg.noThinking ? { chat_template_kwargs: { enable_thinking: false } } : {}),
});

const _call = async (fetchFn, cfg, messages, { stream, maxTokens, signal, tools, toolChoice }) => {
  if (typeof fetchFn !== "function") throw new Error("No fetch for the model");
  const res = await fetchFn(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: _headers(cfg, stream),
    body: JSON.stringify(requestBody(cfg, messages, { stream, maxTokens, tools, toolChoice })),
    signal,
  });
  if (!res.ok) {
    res.body?.cancel?.().catch?.(() => {});
    const err = new Error(`HTTP ${res.status} from the model`);
    err.status = res.status;
    throw err;
  }
  return res;
};

export const addToolCalls = (acc, list) => {
  for (const item of Array.isArray(list) ? list : []) {
    const index = Number.isInteger(item?.index) && item.index >= 0 && item.index < MAX_CALLS ? item.index : acc.length;
    if (index >= MAX_CALLS) continue;
    const call = acc[index] || (acc[index] = { id: "", name: "", args: "" });
    if (typeof item?.id === "string" && item.id) call.id = item.id;
    const fn = item?.function;
    if (typeof fn?.name === "string" && fn.name && call.name !== fn.name) call.name += fn.name;
    if (typeof fn?.arguments === "string") call.args = (call.args + fn.arguments).slice(0, MAX_CALL_ARGS);
    else if (fn?.arguments && typeof fn.arguments === "object") call.args = JSON.stringify(fn.arguments).slice(0, MAX_CALL_ARGS);
  }
  return acc;
};

const _finishCalls = (acc) =>
  acc.filter((call) => call && call.name).map((call, i) => ({ ...call, id: call.id || `call_${i + 1}` }));

const _content = (payload) => {
  const choice = payload?.choices?.[0];
  const value = choice?.delta?.content ?? choice?.message?.content ?? choice?.text;
  return typeof value === "string" ? value : "";
};

export async function* streamChat(fetchFn, cfg, messages, { maxTokens, signal, tools, toolChoice }) {
  const res = await _call(fetchFn, cfg, messages, { stream: true, maxTokens, signal, tools, toolChoice });
  const split = thinkSplitter();
  const calls = [];
  const type = String(res.headers.get("content-type") || "").toLowerCase();
  if (!type.includes("event-stream") && type.includes("json")) {
    const payload = await res.json();
    const text = stripThink(_content(payload));
    if (text) yield { text };
    const found = _finishCalls(addToolCalls(calls, payload?.choices?.[0]?.message?.tool_calls));
    if (found.length) yield { calls: found };
    return;
  }
  if (!res.body) throw new Error("Empty answer from the model");
  for await (const data of readSse(res.body)) {
    if (data.trim() === "[DONE]") break;
    let payload;
    try {
      payload = JSON.parse(data);
    } catch {
      continue;
    }
    if (payload?.error) throw new Error("The model sent an error");
    const piece = _content(payload);
    if (piece) yield* split(piece);
    addToolCalls(calls, payload?.choices?.[0]?.delta?.tool_calls);
  }
  const tail = split.flush();
  if (tail) yield { text: tail };
  const found = _finishCalls(calls);
  if (found.length) yield { calls: found };
}

export const completeChat = async (fetchFn, cfg, messages, { maxTokens, signal }) => {
  const res = await _call(fetchFn, cfg, messages, { stream: false, maxTokens, signal });
  return stripThink(_content(await res.json()));
};
