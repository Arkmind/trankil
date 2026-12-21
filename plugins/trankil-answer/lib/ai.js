import { clip, confidentMatch, searchTitles, wikiLang } from "./wiki.js";

const NS = "trankil-answer-slot";
const LANG = /^[a-z]{2,3}$/;
const CONTROL = /[\u0000-\u001f\u007f]/g;
const MAX_TOPIC = 200;
const MAX_EXTRACT = 3000;
const MAX_SNIPPET = 400;
const MAX_CALL = 120;

const _text = (value, max = MAX_TOPIC) => String(value ?? "").replace(CONTROL, " ").replace(/\s+/g, " ").trim().slice(0, max);

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const out = slot?.t?.(full, vars, locale);
  return typeof out === "string" && out !== full ? out : "";
};

const _lang = (args, ctx) => (LANG.test(String(args?.lang ?? "")) ? args.lang : wikiLang(ctx?.lang || ctx?.locale));

export const toolsFor = (slot, { context = null, loadSummary = null } = {}) => [
  {
    name: "wikipedia",
    group: "wiki",
    use: "background facts, definitions, people, places and dates from Wikipedia",
    description:
      "Look up a topic on Wikipedia and get the opening of its article: good for definitions, people, places, dates and background facts. The article is added as a numbered result to cite.",
    parameters: {
      type: "object",
      properties: {
        topic: { type: "string", description: "The article to look up: a name or a term, like Marie Curie or photosynthesis." },
        lang: { type: "string", description: "Wikipedia language code such as en or fr. Default: the language of the question." },
      },
      required: ["topic"],
    },
    call: (args) => {
      const lang = LANG.test(String(args?.lang ?? "")) ? `, lang: "${args.lang}"` : "";
      return `wikipedia(${JSON.stringify(_text(args?.topic ?? args?.query, MAX_CALL))}${lang})`;
    },
    run: async (args, ctx) => {
      const topic = _text(args?.topic ?? args?.query);
      if (!topic) return { text: "Call wikipedia with a topic.", summary: "" };
      const lang = _lang(args, ctx);
      const pages = await searchTitles(context, lang, topic, 5);
      const page = confidentMatch(pages, topic) || pages[0];
      const none = { text: `Wikipedia (${lang}) has no article for "${topic}".`, summary: _say(slot, "ai.none", { topic }, ctx?.locale) };
      if (!page?.key) return none;
      const found = await loadSummary(context, lang, page.key);
      if (!found?.extract) return { ...none, text: `Wikipedia (${lang}) has no summary for "${topic}": the closest page, "${_text(page.title)}", is not an article.` };
      const title = _text(found.title || page.title);
      return {
        text: `Wikipedia (${lang}), article "${title}":\n\n${clip(found.extract, MAX_EXTRACT)}`,
        summary: _say(slot, "ai.found", { title }, ctx?.locale),
        sources: [{ title: `${title} - Wikipedia`, url: found.url, snippet: clip(found.extract, MAX_SNIPPET), name: "Wikipedia" }],
      };
    },
  },
];
