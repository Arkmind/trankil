import { appendFileSync } from "node:fs";

const PORT = Number(process.env.FAKE_PORT || 4497);
const LOG = process.env.FAKE_LOG || "";
const DELAY = Number(process.env.FAKE_DELAY || 25);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let hits = 0;

const lastUserIndex = (messages) => messages.findLastIndex((m) => m.role === "user");

const question = (messages) => {
  const m = messages[lastUserIndex(messages)];
  const text = String(m?.content || "");
  const sq = /^Search query: (.*)$/m.exec(text);
  return sq && text.includes("Answer the search query") ? sq[1] : text;
};

const isFrench = (messages) => /Write (?:them )?in French/.test(String(messages[0]?.content || ""));
const followUpFrench = (q) => /[àâçèéêëîïôûù]|\b(quel|quelle|quels|combien|est|les|des|du|quand|pour|avec|à|météo|heure|fériés?)\b/i.test(q);

const pickCity = (q, fallback) => {
  const m = /(?:\bin|\bà|\ba|\bat|\bpour)\s+([A-ZÀ-Ý][\p{L}-]+(?:\s+[A-ZÀ-Ý][\p{L}-]+)?)/u.exec(q);
  return m ? m[1] : fallback;
};

const has = (tools, name) => tools.some((t) => t.function?.name === name);

const planTools = (q, tools) => {
  const calls = [];
  const lower = q.toLowerCase();
  const explicit = /tool:(\w+)\s*(\{.*\})?/.exec(q);
  if (explicit && has(tools, explicit[1])) return [{ name: explicit[1], args: explicit[2] || "{}" }];
  if (/weather|météo|meteo|quel temps/.test(lower) && has(tools, "weather")) calls.push({ name: "weather", args: JSON.stringify({ place: pickCity(q, "Lyon") }) });
  const money = /(\d+(?:[.,]\d+)?)\s*(?:\$|dollars?|usd)\s*(?:in|en|to|vers)\s*(yen|jpy|euros?|eur|livres?|gbp)/i.exec(q);
  if (money && has(tools, "convert_currency")) {
    const to = /yen|jpy/i.test(money[2]) ? "JPY" : /livre|gbp/i.test(money[2]) ? "GBP" : "EUR";
    calls.push({ name: "convert_currency", args: JSON.stringify({ amount: Number(money[1].replace(",", ".")), from: "USD", to }) });
  }
  if (/what time|time in|quelle heure|heure est-il/.test(lower) && has(tools, "current_time")) calls.push({ name: "current_time", args: JSON.stringify({ place: pickCity(q, "Tokyo"), compare: "Paris" }) });
  if (/holiday|férié|ferie|jours? fériés/.test(lower) && has(tools, "public_holidays")) calls.push({ name: "public_holidays", args: JSON.stringify({ country: /germany|allemagne/.test(lower) ? "Germany" : "France" }) });
  if (/films?|movies?|filmograph|series|séries/.test(lower) && has(tools, "filmography")) {
    const who = /(?:of|with|de|avec|starring)\s+([A-Z][\p{L}-]+\s+[A-Z][\p{L}-]+)/u.exec(q)?.[1] || "Charlie Cox";
    calls.push({ name: "filmography", args: JSON.stringify({ person: who }) });
  }
  if (!money && /calculate|calcule|combien font/.test(lower) && has(tools, "calculate")) calls.push({ name: "calculate", args: JSON.stringify({ expression: q.replace(/^.*?(?:calculate|calcule|combien font)\s*/i, "") }) });
  const read = /(?:read|open|lis|ouvre)\s+(?:result|le résultat)\s+(\d+)/i.exec(q);
  if (read && has(tools, "read_page")) calls.push({ name: "read_page", args: JSON.stringify({ source: Number(read[1]) }) });
  const look = /(?:search the web for|cherche sur le web)\s+(.+)$/i.exec(q);
  if (look && has(tools, "search")) calls.push({ name: "search", args: JSON.stringify({ query: look[1] }) });
  return calls;
};

const numbersIn = (text) => [...new Set([...String(text).matchAll(/^\[(\d{1,3})\]/gm)].map((m) => Number(m[1])))];

const answer = (messages, fr) => {
  const at = lastUserIndex(messages);
  const toolMsgs = messages.slice(at + 1).filter((m) => m.role === "tool");
  const q = question(messages);
  const firstUser = String(messages.find((m) => m.role === "user")?.content || "");
  const titles = [...firstUser.matchAll(/^\[(\d+)\] (.+)$/gm)].map((m) => [Number(m[1]), m[2]]);
  if (toolMsgs.length) {
    const added = toolMsgs.flatMap((m) => numbersIn(m.content));
    const lines = toolMsgs.map((m) => String(m.content).split("\n").find((l) => l.trim() && !/^Results for|^Found:|^\[\d+\]/.test(l)) || "").filter(Boolean);
    const gist = lines.join(" ").slice(0, 260);
    const cite = added.length ? added.map((n) => `[${n}]`).join("") : "";
    if (/Shown as cards/.test(toolMsgs.map((m) => m.content).join(" "))) {
      return fr
        ? `Voici trois titres pour commencer, en cartes ci-dessous ${cite}. **Daredevil** reste son rôle le plus connu [1], et ses films plus anciens valent aussi le détour.`
        : `Here are three titles to start with, shown as cards below ${cite}. **Daredevil** remains his best-known part [1], and his older films are worth a look too.`;
    }
    return fr ? `D'après les outils : ${gist} ${cite}\n\nLa page de résultats le confirme aussi [1].` : `From the tools: ${gist} ${cite}\n\nThe results page backs this up too [1].`;
  }
  const [a, b] = titles;
  if (!a) return fr ? "Les résultats ne disent rien à ce sujet." : "The results don't say.";
  return fr
    ? `D'après **${a[1]}** [${a[0]}], voici l'essentiel sur « ${q} ».${b ? ` *${b[1]}* le complète [${b[0]}][${a[0]}].` : ""}\n\n- Premier point, tiré des résultats [${a[0]}]\n- Second point, avec \`du code\`${b ? ` [${b[0]}]` : ""}`
    : `According to **${a[1]}** [${a[0]}], here is the gist of "${q}".${b ? ` *${b[1]}* adds to it [${b[0]}][${a[0]}].` : ""}\n\n- First point, from the results [${a[0]}]\n- Second point, with \`some code\`${b ? ` [${b[0]}]` : ""}`;
};

const suggestions = (messages, fr) =>
  fr ? "Quel temps fait-il à Lyon demain ?\nCombien font 100 dollars en yen ?\nQuels sont les jours fériés en France ?" : "What's the weather in Lyon tomorrow?\nHow much is 100 dollars in yen?\nWhat are the public holidays in France?";

const sse = (obj) => `data: ${JSON.stringify(obj)}\n\n`;

const streamText = async function* (text, delay = DELAY) {
  yield sse({ choices: [{ index: 0, delta: { role: "assistant", content: "<think>pondering the results" } }] });
  yield sse({ choices: [{ index: 0, delta: { content: "…</think>" } }] });
  for (let i = 0; i < text.length; i += 6) {
    await sleep(delay);
    yield sse({ choices: [{ index: 0, delta: { content: text.slice(i, i + 6) } }] });
  }
  yield sse({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] });
  yield "data: [DONE]\n\n";
};

const streamCalls = async function* (calls) {
  for (const [index, call] of calls.entries()) {
    const id = `call_${Date.now().toString(36)}_${index}`;
    yield sse({ choices: [{ index: 0, delta: { tool_calls: [{ index, id, type: "function", function: { name: call.name, arguments: "" } }] } }] });
    for (let i = 0; i < call.args.length; i += 8) {
      await sleep(5);
      yield sse({ choices: [{ index: 0, delta: { tool_calls: [{ index, function: { arguments: call.args.slice(i, i + 8) } }] } }] });
    }
  }
  yield sse({ choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] });
  yield "data: [DONE]\n\n";
};

const log = (entry) => {
  if (LOG) appendFileSync(LOG, `${JSON.stringify(entry)}\n`);
};

Bun.serve({
  port: PORT,
  hostname: "127.0.0.1",
  idleTimeout: 120,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/hits") return Response.json({ hits });
    if (url.pathname.endsWith("/models")) return Response.json({ data: [{ id: "trankil-fake" }] });
    if (!url.pathname.endsWith("/chat/completions") || req.method !== "POST") return new Response("not found", { status: 404 });
    hits += 1;
    const body = await req.json();
    const messages = body.messages || [];
    const tools = body.tools || [];
    const q = question(messages);
    const fr = isFrench(messages) ? !/^[\x00-\x7f]*$/.test(q) || followUpFrench(q) || lastUserIndex(messages) === 1 : followUpFrench(q);
    const sinceUser = messages.slice(lastUserIndex(messages) + 1);
    const usedTools = sinceUser.some((m) => m.role === "tool");
    const plan = tools.length && body.tool_choice !== "none" && !usedTools ? planTools(q, tools) : [];
    log({ at: Date.now(), stream: body.stream, q, fr, tools: tools.map((t) => t.function?.name), choice: body.tool_choice, plan: plan.map((c) => c.name), toolsBack: sinceUser.filter((m) => m.role === "tool").length });
    if (/boom500/.test(q)) return new Response("{}", { status: 500 });
    if (!body.stream) {
      const content = /follow-up questions/.test(String(messages[0]?.content || "")) ? suggestions(messages, isFrench(messages)) : answer(messages, fr);
      return Response.json({ choices: [{ index: 0, message: { role: "assistant", content } }] });
    }
    let calls = plan;
    if (calls.some((c) => c.name === "filmography") && has(tools, "show_titles")) {
      calls = [...calls, { name: "show_titles", args: JSON.stringify({ heading: fr ? "Par où commencer" : "Where to start", items: [{ title: "Daredevil: Born Again", year: 2025, why: fr ? "Matt Murdock, son rôle phare" : "Matt Murdock, his best-known part" }, { title: "Stardust", year: 2007, why: "Tristan" }, { title: "The Theory of Everything", year: 2014, why: "Jonathan Hellyer Jones" }] }) }];
    }
    const gen = calls.length ? streamCalls(calls) : streamText(answer(messages, fr), /slowly|lentement/.test(q) ? 250 : DELAY);
    const stream = new ReadableStream({
      async pull(controller) {
        const { value, done } = await gen.next();
        if (done) controller.close();
        else controller.enqueue(new TextEncoder().encode(value));
      },
    });
    return new Response(stream, { headers: { "Content-Type": "text/event-stream" } });
  },
});
console.log(`fake model on http://127.0.0.1:${PORT}/v1`);
