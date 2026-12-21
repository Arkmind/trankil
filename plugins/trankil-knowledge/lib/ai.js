import { safeUrl } from "../_kit/kit.js";
import { NS, factsFor, subtitleFor } from "./panel.js";
import { clip, wikiLang } from "./wiki.js";
import { first } from "./wikidata.js";

const LANG = /^[a-z]{2,3}$/;
const CONTROL = /[\u0000-\u001f\u007f]/g;
const MAX_TOPIC = 120;
const MAX_SNIPPET = 400;
const TEXT_LOCALE = "en-US";

const _text = (value, max = MAX_TOPIC) => String(value ?? "").replace(CONTROL, " ").replace(/\s+/g, " ").trim().slice(0, max);

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const out = slot?.t?.(full, vars, locale);
  return typeof out === "string" && out !== full ? out : "";
};

const _raw = (slot, locale) => (key, vars) => _say(slot, key, vars, locale) || key;

const _lang = (args, ctx) => (LANG.test(String(args?.lang ?? "")) ? args.lang : wikiLang(ctx?.lang || ctx?.locale));

const _lines = (slot, data, now) => {
  const raw = _raw(slot, TEXT_LOCALE);
  const facts = factsFor(data, TEXT_LOCALE, raw, now).map(([key, value]) => `${raw(`facts.${key}`)}: ${value}`);
  const subtitle = subtitleFor(data);
  const site = safeUrl(first(data.claims, "P856"));
  return [
    `${data.title} (${data.variant})${subtitle ? `: ${subtitle}` : ""}`,
    ...facts,
    data.coords ? `Coordinates: ${data.coords.lat.toFixed(5)}, ${data.coords.lon.toFixed(5)}` : "",
    site ? `Official site: ${site}` : "",
    `Wikidata item: ${data.qid}`,
    data.extract ? `\nFrom Wikipedia: ${data.extract}` : "",
  ].filter(Boolean);
};

const _summary = (slot, data, locale, now) => {
  const [fact] = factsFor(data, locale, _raw(slot, locale), now);
  if (!fact) return _say(slot, "ai.plain", { title: data.title }, locale);
  return _say(slot, "ai.fact", { title: data.title, label: _say(slot, `facts.${fact[0]}`, {}, locale), value: fact[1] }, locale);
};

export const toolsFor = (slot, { context = null, find = null } = {}) => [
  {
    name: "wikidata",
    group: "wiki",
    use: "key facts about a person, place or thing: born, died, age, population, area, height, founded, founders, coordinates",
    description:
      "Key facts about one person, place or thing from Wikidata, with the opening of its Wikipedia article: birth and death dates and places, age, spouse, notable works, population, area, height or elevation, founding date, founders, headquarters, director or author, coordinates and official site. The Wikipedia and Wikidata pages are added as numbered results to cite.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "The person, place or thing, by its usual name, like Marie Curie, Lyon or Pont du Gard." },
        lang: { type: "string", description: "Wikipedia language code such as en or fr. Default: the language of the question." },
      },
      required: ["name"],
    },
    call: (args) => `wikidata(${JSON.stringify(_text(args?.name ?? args?.topic))}${LANG.test(String(args?.lang ?? "")) ? `, lang: "${args.lang}"` : ""})`,
    run: async (args, ctx) => {
      const name = _text(args?.name ?? args?.topic);
      if (!name) return { text: "Call wikidata with a name.", summary: "" };
      const lang = _lang(args, ctx);
      const now = Number(ctx?.now) || Date.now();
      const data = await find(context, lang, name);
      if (!data) return { text: `Wikidata has no person, place or thing called "${name}" (looked up through Wikipedia, ${lang}).`, summary: _say(slot, "ai.none", { name }, ctx?.locale) };
      const wikidata = `https://www.wikidata.org/wiki/${data.qid}`;
      return {
        text: _lines(slot, data, now).join("\n"),
        summary: _summary(slot, data, ctx?.locale, now),
        sources: [
          { title: `${data.title} - Wikipedia`, url: data.url, snippet: clip(data.extract, MAX_SNIPPET), name: "Wikipedia" },
          { title: `${data.title} - Wikidata`, url: wikidata, snippet: clip(subtitleFor(data), MAX_SNIPPET), name: "Wikidata" },
        ],
      };
    },
  },
];
