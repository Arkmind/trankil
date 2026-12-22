import { SLOT_POSITIONS, esc, formatNumber, link, localize, makeT, offerAiTools, queryLocale, source, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { parseQuery } from "./lib/parse.js";
import { hnStories, instanceUrl, interleave, lemmyPosts, redditThreads } from "./lib/sources.js";

const NS = "trankil-discussions-slot";
const KIND = "discussions";
const DEFAULT_LEMMY = "https://lemmy.world";
const MAX_ROWS = 5;
const CACHE_TTL_MS = 60 * 60 * 1000;

let _redlib = "";
let _lemmy = DEFAULT_LEMMY;
let _cache = null;

export { parseQuery, instanceUrl };

const _cached = async (key, load) => {
  const hit = await _cache?.get(key);
  if (hit) return hit;
  const value = await load();
  await _cache?.set(key, value);
  return value;
};

const _settle = async (label, task) => {
  try {
    return await task();
  } catch (err) {
    console.debug(`[${NS}] ${label} failed: ${err?.message || err}`);
    return [];
  }
};

const _meta = (tr, item, locale) => {
  const comments = item.comments !== undefined ? formatNumber(item.comments, locale) : "";
  if (item.source === "reddit") return tr("metaReddit", { sub: item.sub }, locale);
  if (item.source === "lemmy") return tr("metaLemmy", { community: item.community, count: comments }, locale);
  return tr("metaHn", { count: comments }, locale);
};

const _row = (tr, item, locale) =>
  link(
    item.href,
    `<span class="tk-disc-title">${esc(item.title)}</span><span class="tk-m">${_meta(tr, item, locale)}</span>`,
    "tk-disc-row",
  );

const _moreHref = (parsed) =>
  parsed.kind === "site" && _lemmy
    ? `${_lemmy}/search?q=${encodeURIComponent(parsed.term)}&type=Posts`
    : `?q=${encodeURIComponent(`${parsed.term} reddit`)}`;

const _render = (tr, parsed, rows, locale) => {
  const used = new Set(rows.map((r) => r.source));
  const names = [
    used.has("reddit") && (_redlib ? "Reddit via Redlib" : "Reddit"),
    used.has("lemmy") && "Lemmy",
    used.has("hn") && "Hacker News",
  ].filter(Boolean);
  const href = _moreHref(parsed);
  const more = href.startsWith("?") ? `<a href="${esc(href)}">${tKey(NS, "more")}</a>` : link(href, tKey(NS, "more"));
  const body = `<h2 class="tk-h">${tKey(NS, "title")}</h2>
<div class="tk-disc-list">${rows.map((r) => _row(tr, r, locale)).join("")}</div>`;
  return widget({ kind: KIND, label: tKey(NS, "label"), body, src: source({ names, actionHtml: more }) });
};

export const slot = {
  name: "Trankil · Discussions",
  description: "Forum threads for \"best X\" and \"X vs Y\" searches, from Reddit, Lemmy and Hacker News.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,
  waitForResults: true,

  settingsSchema: [
    {
      key: "redlibUrl",
      label: "Redlib instance",
      type: "text",
      placeholder: "https://redlib.example.org",
      description: "Optional. Reddit threads found in your results open on this Redlib instance instead of reddit.com. An https address with no path.",
    },
    {
      key: "lemmyUrl",
      label: "Lemmy instance",
      type: "text",
      default: DEFAULT_LEMMY,
      placeholder: DEFAULT_LEMMY,
      description: "Lemmy instance searched for posts and opened for links. An https address with no path; an invalid one turns Lemmy off.",
    },
  ],

  init(ctx) {
    _cache = ctx?.useCache?.(`ext:${ctx?.pluginId || "trankil-discussions"}:threads`, CACHE_TTL_MS) ?? null;
    offerAiTools(slot, { tools: toolsFor(slot, { context: { fetch: ctx?.fetch }, cached: _cached, lemmy: () => _lemmy }) });
  },

  configure(settings) {
    _redlib = instanceUrl(settings?.redlibUrl) || "";
    const lemmy = instanceUrl(settings?.lemmyUrl);
    _lemmy = lemmy === "" ? DEFAULT_LEMMY : lemmy || "";
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      const reddit = redditThreads(context?.results, _redlib);
      if (parsed.loose && !reddit.length) return { html: "" };
      const [lemmy, hn] = await Promise.all([
        _lemmy ? _settle("lemmy", () => _cached(`lemmy:${_lemmy}:${parsed.term}`, () => lemmyPosts(context, _lemmy, parsed.term))) : [],
        _settle("hn", () => _cached(`hn:${parsed.term}`, () => hnStories(context, parsed.term))),
      ]);
      const rows = interleave([reddit, lemmy, hn], MAX_ROWS);
      if (!rows.length) return { html: "" };
      return { html: localize(this, _render(makeT(this, NS), parsed, rows, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
