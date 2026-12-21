import { formatNumber } from "../_kit/kit.js";
import { hnStories, interleave, isRedditThread, lemmyPosts } from "./sources.js";

const NS = "trankil-discussions-slot";
const CONTROL = /[\u0000-\u001f\u007f]/g;
const MAX_TOPIC = 100;
const MAX_THREADS = 8;
const NAMES = { lemmy: "Lemmy", hn: "Hacker News" };

const _text = (value, max = MAX_TOPIC) => String(value ?? "").replace(CONTROL, " ").replace(/\s+/g, " ").trim().slice(0, max);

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

const _where = (item) => (item.source === "lemmy" ? `Lemmy !${item.community}` : NAMES.hn);

const _line = (item) => `- ${item.title} (${_where(item)}, ${item.comments} comments)`;

const _source = (item) => ({ title: item.title, url: item.href, snippet: `${_where(item)} · ${item.comments} comments`, name: NAMES[item.source] });

const _reddit = (results) => {
  const numbers = (Array.isArray(results) ? results : []).filter((r) => Number.isInteger(r?.n) && isRedditThread(r.url)).map((r) => `[${r.n}]`);
  return numbers.length ? `Reddit threads already among the numbered results: ${numbers.join(", ")}.` : "";
};

export const toolsFor = (slot, { context = null, cached = (key, load) => load(), lemmy = () => "" } = {}) => [
  {
    name: "forum_threads",
    group: "forums",
    use: "what people say on forums: opinions, experiences, recommendations, X vs Y",
    description:
      "Find forum discussions about a topic on Lemmy and Hacker News (threads with at least a few comments): opinions, experiences, recommendations and comparisons. Each thread is added as a numbered result to cite, with its comment count.",
    parameters: {
      type: "object",
      properties: { topic: { type: "string", description: "A few keywords, like self-hosted search engine or framework laptop." } },
      required: ["topic"],
    },
    call: (args) => `forums.search(${JSON.stringify(_text(args?.topic ?? args?.query))})`,
    run: async (args, ctx) => {
      const topic = _text(args?.topic ?? args?.query);
      if (!topic) return { text: "Call forum_threads with a topic.", summary: "" };
      const base = lemmy();
      const jobs = [
        base ? ["lemmy", cached(`lemmy:${base}:${topic}`, () => lemmyPosts(context, base, topic))] : null,
        ["hn", cached(`hn:${topic}`, () => hnStories(context, topic))],
      ].filter(Boolean);
      const settled = await Promise.allSettled(jobs.map(([, job]) => job));
      const failed = settled.find((s) => s.status === "rejected");
      if (failed && settled.every((s) => s.status === "rejected")) throw failed.reason;
      const threads = interleave(settled.map((s) => (s.status === "fulfilled" ? s.value : [])), MAX_THREADS);
      const down = jobs.filter((_, i) => settled[i].status === "rejected").map(([source]) => `${NAMES[source]} could not be reached.`);
      const searched = base ? "Lemmy or Hacker News" : "Hacker News";
      const reddit = _reddit(ctx?.results);
      if (!threads.length) {
        return {
          text: [`No forum threads about "${topic}" on ${searched}.`, ...down, reddit].filter(Boolean).join("\n"),
          summary: _say(slot, "ai.none", { topic }, ctx?.locale),
        };
      }
      const count = threads.length;
      return {
        text: [`Forum threads about "${topic}":`, ...threads.map(_line), ...down, reddit].filter(Boolean).join("\n"),
        summary: _say(slot, `ai.found.${_rule(count, ctx?.locale)}`, { count: formatNumber(count, ctx?.locale), topic }, ctx?.locale),
        sources: threads.map(_source),
      };
    },
  },
];
