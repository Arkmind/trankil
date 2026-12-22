import { SLOT_POSITIONS, link, esc, fetchJson, localize, makeT, offerAiTools, queryLocale, safeUrl, source, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { decode, pickBlocks } from "./lib/answer.js";
import { parseQuery } from "./lib/query.js";

export { parseQuery };

const NS = "trankil-stackoverflow-slot";
const KIND = "stackoverflow";
const API = "https://api.stackexchange.com/2.3";
const SITE = "stackoverflow";
const SO = "https://stackoverflow.com";
const FILTER = "!)RL-JogHwoZuazxH)kDUxLEa";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const QUOTA_PAUSE_MS = 60 * 60 * 1000;
const MIN_TITLE_OVERLAP = 0.6;
const SO_QUESTION = /^https?:\/\/(?:www\.)?stackoverflow\.com\/(?:questions|q)\/(\d{1,12})(?:[/?#]|$)/i;

let _cache = null;
let _apiKey = "";
let _frontend = "";
let _pauseUntil = 0;

const _api = async (context, path, params) => {
  if (Date.now() < _pauseUntil) throw new Error("Stack Exchange asked to back off");
  const qs = new URLSearchParams({ ...params, site: SITE, ...(_apiKey ? { key: _apiKey } : {}) });
  const data = await fetchJson(context, `${API}${path}?${qs}`);
  if (Number(data?.backoff) > 0) _pauseUntil = Date.now() + Number(data.backoff) * 1000;
  if (data?.quota_remaining === 0) _pauseUntil = Date.now() + QUOTA_PAUSE_MS;
  return data;
};

const _fromResults = (results) => {
  for (const r of Array.isArray(results) ? results : []) {
    const m = String(r?.url || "").match(SO_QUESTION);
    if (m) return m[1];
  }
  return null;
};

const _stem = (w) => w.toLowerCase().replace(/(?:ies|es|s|ing|ed)$/, "");

const _overlap = (title, terms) => {
  if (!terms.length) return 0;
  const words = new Set(title.split(/[^\w#+.]+/).filter(Boolean).map(_stem));
  return terms.filter((t) => words.has(_stem(t))).length / terms.length;
};

const _searchQuestion = async (context, parsed) => {
  const key = `q:${parsed.tag || ""}:${parsed.q.toLowerCase()}`;
  const cached = await _cache?.get(key);
  if (cached) return cached.id || null;
  const data = await _api(context, "/search/advanced", {
    order: "desc",
    sort: "relevance",
    q: parsed.q,
    ...(parsed.tag ? { tagged: parsed.tag } : {}),
    accepted: "True",
    pagesize: "5",
  });
  const hit = (data?.items || [])
    .map((q) => ({ q, overlap: _overlap(decode(q.title), parsed.terms) }))
    .filter(({ overlap }) => overlap >= MIN_TITLE_OVERLAP)
    .sort((a, b) => b.overlap - a.overlap || (Number(b.q.score) || 0) - (Number(a.q.score) || 0))[0]?.q;
  const id = hit ? String(hit.question_id) : "";
  await _cache?.set(key, { id });
  return id || null;
};

const _answer = async (context, id) => {
  const key = `a:${id}`;
  const cached = await _cache?.get(key);
  if (cached) return cached.missing ? null : cached;
  const data = await _api(context, `/questions/${id}/answers`, { order: "desc", sort: "votes", pagesize: "5", filter: FILTER });
  const items = Array.isArray(data?.items) ? data.items : [];
  const top = items[0];
  const accepted = items.find((a) => a.is_accepted);
  const pick = accepted && top && accepted.score >= top.score / 2 ? accepted : top;
  const blocks = pick ? pickBlocks(pick.body) : [];
  if (!pick || !blocks.length) {
    await _cache?.set(key, { missing: true });
    return null;
  }
  const out = {
    questionId: id,
    title: decode(pick.title || ""),
    accepted: Boolean(pick.is_accepted),
    score: Number(pick.score) || 0,
    author: decode(pick.owner?.display_name || ""),
    authorLink: safeUrl(pick.owner?.link),
    license: String(pick.content_license || "CC BY-SA"),
    blocks,
  };
  await _cache?.set(key, out);
  return out;
};

const _threadUrl = (id, frontend = _frontend) => `${frontend || SO}/questions/${encodeURIComponent(id)}`;

const _text = (s) => esc(s).replace(/\{\{/g, "{&#123;");

const _block = (b) =>
  b.type === "code"
    ? `<pre class="tk-code"><code>${esc(b.code)}</code></pre>`
    : `<p class="tk-p">${b.inline.map((p) => (p.code ? `<code class="tk-so-ic">${esc(p.text)}</code>` : _text(p.text))).join("")}</p>`;


export const renderAnswer = (slot, a, locale, frontend = _frontend) => {
  const tr = makeT(slot, NS);
  const thread = _threadUrl(a.questionId, frontend);
  const host = frontend ? new URL(frontend).host : "";
  const count = a.score.toLocaleString(locale);
  const votes = new Intl.PluralRules(locale).select(a.score) === "one"
    ? tr("votesOne", { count }, locale)
    : tr("votes", { count }, locale);
  const hasCode = a.blocks.some((b) => b.type === "code");
  const copy = hasCode
    ? `<button type="button" class="tk-chip" data-so-copy data-done="${tr("copied", undefined, locale)}">${tKey(NS, "copy")}</button>`
    : "<span></span>";
  const credit = a.author ? ` · ${link(a.authorLink, _text(a.author))}` : "";
  const body = `<div class="tk-row tk-so-head"><span class="tk-tag">${a.accepted ? tKey(NS, "accepted") : tKey(NS, "top")}</span><span class="tk-m">${host ? tr("via", { host }, locale) : tKey(NS, "site")}</span></div>
${a.title ? `<p class="tk-so-q">${link(thread, _text(a.title))}</p>` : ""}
${a.blocks.map(_block).join("\n")}
<div class="tk-row tk-so-foot">${copy}<span class="tk-m">${votes}${credit}</span></div>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    body,
    src: source({ names: [a.license, tKey(NS, "source")], action: tKey(NS, "thread"), href: thread }),
  });
};

export const slot = {
  name: "Trankil · Stack Overflow",
  description: "Best answer from Stack Overflow for programming how-to queries, with its code.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,
  waitForResults: true,

  settingsSchema: [
    {
      key: "apiKey",
      label: "Stack Exchange API key",
      type: "password",
      secret: true,
      placeholder: "Optional",
      description: "Without a key the instance shares a quota of 300 requests a day. A free key from stackapps.com raises it to 10,000.",
    },
    {
      key: "frontend",
      label: "Privacy frontend",
      type: "url",
      placeholder: "https://overflow.example.org",
      description: "Optional. Open threads on an AnonymousOverflow instance instead of stackoverflow.com.",
    },
  ],

  configure(settings) {
    _apiKey = String(settings?.apiKey || "").trim();
    _frontend = safeUrl(String(settings?.frontend || "").trim()).replace(/\/+$/, "");
  },

  init(ctx) {
    _cache = ctx.useCache?.(`ext:${ctx.pluginId || "trankil-stackoverflow"}:answers`, CACHE_TTL_MS) ?? null;
    offerAiTools(slot, { tools: toolsFor(slot, { fetch: ctx.fetch, search: _searchQuestion, answer: _answer, thread: (id) => _threadUrl(id) }) });
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    try {
      const id = _fromResults(context?.results) || (await _searchQuestion(context, parsed));
      const answer = id ? await _answer(context, id) : null;
      const locale = queryLocale(parsed.lang, context?.locale);
      return { html: answer ? localize(this, renderAnswer(this, answer, locale), locale) : "" };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
