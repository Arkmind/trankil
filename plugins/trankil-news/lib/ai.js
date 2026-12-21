import { formatNumber } from "../_kit/kit.js";

const NS = "trankil-news-slot";
const CONTROL = /[\u0000-\u001f\u007f]/g;
const MAX_TOPIC = 60;
const MAX_ITEMS = 8;
const MAX_LINE_SUMMARY = 240;
const MAX_SNIPPET = 300;

const _text = (value, max = MAX_TOPIC) => String(value ?? "").replace(CONTROL, " ").replace(/\s+/g, " ").trim().slice(0, max);

const _clip = (value, max) => {
  const s = _text(value, Infinity);
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
};

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const out = slot?.t?.(full, vars, locale);
  return typeof out === "string" && out !== full ? out : "";
};

const _rule = (count, locale) => {
  try {
    return new Intl.PluralRules(locale || "en").select(count) === "one" ? "one" : "other";
  } catch {
    return count === 1 ? "one" : "other";
  }
};

const _when = (ms) => (Number.isFinite(ms) && ms > 0 ? `${new Date(ms).toISOString().slice(0, 16).replace("T", " ")} UTC` : "");

const _line = (item) => {
  const meta = [item.feed, _when(item.date)].filter(Boolean).join(", ");
  const summary = _clip(item.summary, MAX_LINE_SUMMARY);
  return `- ${item.title}${meta ? ` (${meta})` : ""}${summary ? `: ${summary}` : ""}`;
};

export const toolsFor = (slot, { context = null, feedCount = () => 0, headlines = null } = {}) => [
  {
    name: "feed_headlines",
    group: "feeds",
    use: "headlines from the RSS and Atom feeds the user follows, for news on a topic",
    description:
      "Latest headlines from the RSS and Atom feeds the user follows on this search engine, newest first, optionally only those about a topic. Each article is added as a numbered result to cite, with its feed and date.",
    parameters: {
      type: "object",
      properties: { topic: { type: "string", description: "A topic to keep, like Proxmox or elections. Leave it out for the latest headlines." } },
      required: [],
    },
    call: (args) => {
      const topic = _text(args?.topic);
      return topic ? `feeds.headlines(${JSON.stringify(topic)})` : "feeds.headlines()";
    },
    available: () => feedCount() > 0,
    run: async (args, ctx) => {
      const topic = _text(args?.topic);
      const total = feedCount();
      const { items, read } = await headlines(context, topic);
      if (!read) throw new Error("no feed could be read");
      const unread = total - read;
      const note = unread > 0 ? `${unread} of the ${total} feeds could not be read.` : "";
      const list = items.slice(0, MAX_ITEMS);
      const locale = ctx?.locale;
      if (!list.length) {
        return {
          text: [topic ? `Nothing about "${topic}" in the user's feeds.` : "The user's feeds have no headlines.", note].filter(Boolean).join("\n"),
          summary: topic ? _say(slot, "ai.none", { topic }, locale) : _say(slot, "ai.empty", {}, locale),
        };
      }
      const count = formatNumber(list.length, locale);
      const rule = _rule(list.length, locale);
      return {
        text: [`Headlines from the user's feeds${topic ? ` about "${topic}"` : ""}, newest first:`, ...list.map(_line), note].filter(Boolean).join("\n"),
        summary: topic ? _say(slot, `ai.about.${rule}`, { count, topic }, locale) : _say(slot, `ai.latest.${rule}`, { count }, locale),
        sources: list.map((item) => ({ title: item.title, url: item.url, snippet: _clip(item.summary, MAX_SNIPPET), name: item.feed })),
      };
    },
  },
];
