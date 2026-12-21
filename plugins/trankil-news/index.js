import { SLOT_POSITIONS, esc, localize, makeT, offerAiTools, proxyImage, queryLocale, safeUrl, source, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { parseFeed } from "./lib/feed.js";
import { parseNewsQuery, topicMatcher } from "./lib/match.js";

const NS = "trankil-news-slot";
const KIND = "news";
const FEED_TTL_MS = 10 * 60 * 1000;
const FAIL_TTL_MS = 2 * 60 * 1000;
const FEED_TIMEOUT_MS = 6000;
const MAX_FEEDS = 24;
const MAX_CHARS = 2 * 1024 * 1024;
const CONCURRENCY = 6;
const COUNTS = ["3", "4", "5"];
const DEFAULT_COUNT = 3;
const TINTS = 3;
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const ACCEPT = "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.5";

let _feeds = [];
let _title = "";
let _count = DEFAULT_COUNT;
let _cache = null;

const _list = (value) => {
  if (Array.isArray(value)) return value;
  const s = String(value ?? "").trim();
  if (!s) return [];
  if (s.startsWith("[")) {
    try {
      const parsed = JSON.parse(s);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return s.split(/[\n,\s]+/);
};

export const parseFeedList = (value) =>
  [...new Set(_list(value).map((u) => safeUrl(String(u ?? "").trim())).filter(Boolean))].slice(0, MAX_FEEDS);

const _readFeed = async (context, url) => {
  const cached = await _cache?.get(url);
  if (cached) return cached.failed ? null : cached;
  try {
    const res = await context.fetch(url, { headers: { Accept: ACCEPT }, signal: AbortSignal.timeout(FEED_TIMEOUT_MS) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const feed = parseFeed((await res.text()).slice(0, MAX_CHARS), url);
    if (!feed) throw new Error("not a feed");
    await _cache?.set(url, feed, FEED_TTL_MS);
    return feed;
  } catch (err) {
    console.debug(`[${NS}] feed failed: ${err?.message || err}`);
    await _cache?.set(url, { failed: true }, FAIL_TTL_MS);
    return null;
  }
};

const _readAll = async (context, urls) => {
  const out = new Array(urls.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < urls.length) {
      const i = next++;
      out[i] = await _readFeed(context, urls[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, urls.length) }, worker));
  return out;
};

const _merge = (feeds) => {
  const seen = new Set();
  const items = [];
  feeds.forEach((feed, i) => {
    for (const item of feed?.items || []) {
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      items.push({ ...item, feed: feed.title, tint: i % TINTS });
    }
  });
  return items.sort((a, b) => (b.date ?? 0) - (a.date ?? 0));
};

const _headlines = async (context, topic) => {
  const feeds = await _readAll(context, _feeds);
  return { items: _merge(feeds).filter(topicMatcher(topic)), read: feeds.filter(Boolean).length };
};

const _ago = (tr, ms, now, locale) => {
  if (!ms) return "";
  const diff = Math.max(0, now - ms);
  if (diff < HOUR_MS) return tr("ago.min", { n: Math.max(1, Math.round(diff / MINUTE_MS)) }, locale);
  if (diff < DAY_MS) return tr("ago.h", { n: Math.round(diff / HOUR_MS) }, locale);
  if (diff < 2 * DAY_MS) return esc(new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-1, "day"));
  return esc(new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(ms));
};

const _thumb = (context, item) => {
  const src = proxyImage(context, item.image);
  const img = src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : "";
  return `<span class="tk-news-th" data-tint="${item.tint}" aria-hidden="true">${img}</span>`;
};

const _row = (tr, context, item, now, locale) => {
  const meta = [esc(item.feed), _ago(tr, item.date, now, locale)].filter(Boolean).join(" · ");
  return `<a class="tk-news-item" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${_thumb(context, item)}<span class="tk-news-text"><span class="tk-news-title">${esc(item.title)}</span><span class="tk-m">${meta}</span></span></a>`;
};

const _plain = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  return typeof slot?.t === "function" ? slot.t(full, vars, locale) : full;
};

const _render = (slot, context, { topic }, items, feedCount, locale) => {
  const tr = makeT(slot, NS);
  const now = Date.now();
  const heading = _title ? esc(_title) : tKey(NS, "heading");
  const coverage = topic ? `<a href="?q=${encodeURIComponent(topic)}&amp;type=news">${tKey(NS, "coverage")}</a>` : "";
  return widget({
    kind: KIND,
    label: heading,
    body: `<h2 class="tk-h">${heading}</h2>
<div class="tk-news-list">${items.map((item) => _row(tr, context, item, now, locale)).join("")}</div>`,
    src: source({ names: [_plain(slot, feedCount === 1 ? "feedsOne" : "feeds", { n: feedCount }, locale)], actionHtml: coverage }),
  });
};

export const slot = {
  name: "Trankil · News",
  description: "Headlines from the RSS and Atom feeds you configure, filtered by the topic you search.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  settingsSchema: [
    {
      key: "feeds",
      label: "Feed URLs",
      type: "urllist",
      placeholder: "https://example.com/feed.xml",
      description: `RSS or Atom feeds to search, up to ${MAX_FEEDS}. Your instance fetches them, visitors never contact the feed sites. The card stays hidden until at least one feed is set.`,
    },
    {
      key: "title",
      label: "Card title",
      type: "text",
      placeholder: "From your feeds",
      description: "Optional heading for the card.",
    },
    {
      key: "count",
      label: "Headlines",
      type: "select",
      options: COUNTS,
      default: String(DEFAULT_COUNT),
      description: "How many headlines the card shows.",
    },
  ],

  configure(settings = {}) {
    _feeds = parseFeedList(settings.feeds);
    _title = String(settings.title ?? "").trim().slice(0, 80);
    _count = COUNTS.includes(String(settings.count)) ? Number(settings.count) : DEFAULT_COUNT;
  },

  init(ctx) {
    _cache = ctx.useCache?.(`ext:${ctx.pluginId || "trankil-news"}:feeds`, FEED_TTL_MS) ?? null;
    offerAiTools(slot, { tools: toolsFor(slot, { context: { fetch: ctx.fetch }, feedCount: () => _feeds.length, headlines: _headlines }) });
  },

  trigger(query) {
    return _feeds.length > 0 && parseNewsQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseNewsQuery(query);
    if (!parsed || !_feeds.length || typeof context?.fetch !== "function") return { html: "" };
    try {
      const locale = queryLocale(parsed.lang, context.locale);
      const items = (await _headlines(context, parsed.topic)).items.slice(0, _count);
      if (!items.length) return { html: "" };
      return { html: localize(this, _render(this, context, parsed, items, _feeds.length, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
