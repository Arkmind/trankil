import { fetchJson, safeUrl } from "../_kit/kit.js";
import { keywords } from "./parse.js";

const USER_AGENT = "Trankil-degoog/0.1 (+https://github.com/degoog-org/degoog)";
const TIMEOUT_MS = 4000;
const MIN_COMMENTS = 5;
const PER_SOURCE = 3;
const REDDIT_THREAD = /^https?:\/\/(?:(?:www|old|np|new|m)\.)?reddit\.com\/r\/([A-Za-z0-9_]{2,21})\/comments\/([a-z0-9]{3,12})(?:\/([A-Za-z0-9_%-]{0,200}))?\/?(?:[?#].*)?$/;
const HN_SEARCH = "https://hn.algolia.com/api/v1/search";
const JOKE_COMMUNITY = /memes?|humou?r|funny|shitpost|jokes?|comics?|circlejerk/i;

export const instanceUrl = (value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const href = safeUrl(raw);
  if (!href) return null;
  const url = new URL(href);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null;
  if (url.pathname !== "/" || !url.hostname.includes(".") || /^[\d.]+$/.test(url.hostname)) return null;
  return url.origin;
};

export const isRedditThread = (url) => REDDIT_THREAD.test(String(url ?? ""));

const _get = (context, url) =>
  fetchJson(context, url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) });

const _matches = (title, words) => {
  const tokens = new Set(keywords(title));
  const squashed = String(title || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "");
  const hits = words.filter((w) => tokens.has(w) || (w.length >= 5 && squashed.includes(w))).length;
  return hits >= Math.min(2, words.length);
};

const _redditTitle = (title) =>
  String(title || "")
    .replace(/^r\/\w+\s+on\s+reddit:\s*/i, "")
    .replace(/\s*[:\-–|]\s*r\/\w+\s*$/i, "")
    .replace(/\s*[-–|]\s*reddit\s*$/i, "")
    .replace(/\s*:\s*r\/\w+\s*$/i, "")
    .trim();

export const redditThreads = (results, redlib) => {
  const seen = new Set();
  const out = [];
  for (const r of Array.isArray(results) ? results : []) {
    const match = String(r?.url || "").match(REDDIT_THREAD);
    if (!match) continue;
    const [, sub, id, slug = ""] = match;
    const title = _redditTitle(r.title);
    if (!title || seen.has(id)) continue;
    seen.add(id);
    const path = `/r/${sub}/comments/${id}/${slug}`.replace(/\/$/, "");
    out.push({ source: "reddit", title, sub, href: `${redlib || "https://www.reddit.com"}${path}` });
    if (out.length >= PER_SOURCE) break;
  }
  return out;
};

export const lemmyPosts = async (context, base, term) => {
  const params = new URLSearchParams({ q: term, type_: "Posts", sort: "TopAll", listing_type: "All", limit: "25" });
  const data = await _get(context, `${base}/api/v3/search?${params}`);
  const words = keywords(term);
  return (Array.isArray(data?.posts) ? data.posts : [])
    .filter((p) => p?.post?.id && p.post.name && !p.post.deleted && !p.post.removed && !p.post.nsfw && !JOKE_COMMUNITY.test(String(p.community?.name || "")))
    .filter((p) => Number(p?.counts?.comments) >= MIN_COMMENTS && _matches(p.post.name, words))
    .slice(0, PER_SOURCE)
    .map((p) => ({
      source: "lemmy",
      title: String(p.post.name),
      community: String(p.community?.name || ""),
      comments: Number(p.counts.comments),
      href: `${base}/post/${Number(p.post.id)}`,
    }));
};

export const hnStories = async (context, term) => {
  const params = new URLSearchParams({
    query: term,
    tags: "story",
    numericFilters: `num_comments>=${MIN_COMMENTS}`,
    hitsPerPage: "20",
  });
  const data = await _get(context, `${HN_SEARCH}?${params}`);
  const words = keywords(term);
  return (Array.isArray(data?.hits) ? data.hits : [])
    .filter((h) => /^\d+$/.test(String(h?.objectID || "")) && h.title)
    .filter((h) => Number(h.num_comments) >= MIN_COMMENTS && _matches(h.title, words))
    .slice(0, PER_SOURCE)
    .map((h) => ({
      source: "hn",
      title: String(h.title),
      comments: Number(h.num_comments),
      href: `https://news.ycombinator.com/item?id=${h.objectID}`,
    }));
};

export const interleave = (lists, max) => {
  const out = [];
  const queues = lists.map((l) => [...l]);
  while (out.length < max && queues.some((q) => q.length)) {
    for (const q of queues) {
      if (q.length && out.length < max) out.push(q.shift());
    }
  }
  return out;
};
