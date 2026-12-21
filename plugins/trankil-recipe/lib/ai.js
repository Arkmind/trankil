import { readRecipes, relevant } from "./recipes.js";

const NS = "trankil-recipe-slot";
const MAX_DISH = 120;
const MAX_URL = 2000;
const MAX_OTHERS = 3;
const MAX_TEXT = 4500;

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const text = slot.t?.(full, vars, locale);
  return typeof text === "string" && text !== full ? text : "";
};

const _dish = (raw) => String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_DISH);

const _url = (raw) => (typeof raw === "string" && raw.length <= MAX_URL ? raw.trim() : "");

const _hm = (minutes) => ({ h: Math.floor(minutes / 60), m: minutes % 60 });

const _english = (minutes) => {
  const { h, m } = _hm(minutes);
  return [h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ");
};

const _time = (slot, minutes, locale) => {
  const { h, m } = _hm(minutes);
  return _say(slot, !h ? "time.minutes" : m ? "time.hoursMinutes" : "time.hours", { h, m }, locale);
};

const _servings = (slot, count, locale) =>
  _say(slot, `servings.${new Intl.PluralRules(locale).select(count) === "one" ? "one" : "other"}`, { count }, locale);

const _facts = (r) => {
  const parts = [r.prep ? `prep ${_english(r.prep)}` : "", r.cook ? `cook ${_english(r.cook)}` : ""].filter(Boolean);
  return [
    r.minutes ? `Time: ${_english(r.minutes)} in all${parts.length ? ` (${parts.join(", ")})` : ""}.` : "",
    r.servings ? `Serves ${r.servings}.` : "",
    r.rating ? `Rated ${r.rating}/5.` : "",
    r.veg ? "Vegetarian." : "",
  ]
    .filter(Boolean)
    .join(" ");
};

const _details = (r) => {
  const ingredients = Array.isArray(r.ingredients) ? r.ingredients : [];
  const steps = Array.isArray(r.instructions) ? r.instructions : [];
  return [
    `${r.name}, from ${r.host}: ${r.url}`,
    _facts(r),
    ingredients.length ? `Ingredients:\n${ingredients.map((item) => `- ${item}`).join("\n")}` : "Ingredients: not listed in the page's schema.org data.",
    steps.length ? `Steps:\n${steps.map((step, i) => `${i + 1}. ${step}`).join("\n")}` : "Steps: not listed in the page's schema.org data.",
  ]
    .filter(Boolean)
    .join("\n");
};

const _fit = (text) => (text.length <= MAX_TEXT ? text : `${text.slice(0, MAX_TEXT).replace(/\n[^\n]*$/, "")}\n… (the rest is on the page)`);

const _other = (r) => `${r.name} (${[r.minutes ? _english(r.minutes) : "", r.host].filter(Boolean).join(", ")}) ${r.url}`;

const _source = (r) => ({ title: r.name, url: r.url, snippet: _facts(r) || `Recipe on ${r.host}`, name: r.host });

const _ranked = (found, dish, lang) =>
  found
    .map((r) => ({ ...r, match: relevant(r, dish), own: Boolean(lang) && r.lang === lang }))
    .sort((a, b) => Number(b.match) - Number(a.match) || Number(b.own) - Number(a.own) || a.rank - b.rank);

export const toolsFor = (slot) => [
  {
    name: "read_recipe",
    group: "recipes",
    use: "read a recipe's ingredients, steps, times and servings from a recipe page",
    description:
      "Read a recipe from the schema.org data of a recipe page: ingredients, steps, preparation and cooking times, servings and rating. Give the recipe page's URL (for example a numbered result from your searches), or leave it out to read the recipe pages among the page's own results, best match for `dish` first. The recipe page is added as a numbered result.",
    parameters: {
      type: "object",
      properties: {
        url: { type: "string", description: "Optional: the recipe page to read." },
        dish: { type: "string", description: "Optional: the dish wanted, like pain perdu, to pick among the results' recipes." },
      },
      required: [],
    },
    call: (args) => {
      const url = _url(args?.url);
      return `recipe(${url ? JSON.stringify(url.slice(0, 120)) : JSON.stringify(_dish(args?.dish))})`;
    },
    run: async (args, ctx) => {
      const locale = ctx?.locale;
      const url = _url(args?.url);
      const dish = _dish(args?.dish);
      const none = _say(slot, "ai.none", {}, locale);
      const pages = url ? [{ url }] : Array.isArray(ctx?.results) ? ctx.results : [];
      if (!pages.length) return { text: "There are no recipe pages to read: search for the dish first, then pass a recipe page URL.", summary: none };
      const found = _ranked(await readRecipes(pages, url ? { max: 1, perHost: 1 } : undefined), dish, ctx?.lang);
      if (!found.length) {
        return { text: url ? `No recipe could be read from ${url}: the page is out of reach or has no schema.org recipe.` : "None of the result pages has a schema.org recipe.", summary: none };
      }
      const [best, ...others] = found;
      if (dish && !best.match) {
        return { text: `None of the recipes found is for "${dish}". Found: ${found.map((r) => r.name).join("; ")}.`, summary: none };
      }
      const rest = others.slice(0, MAX_OTHERS);
      return {
        text: _fit([_details(best), rest.length ? `Other recipes among the results:\n${rest.map(_other).join("\n")}` : ""].filter(Boolean).join("\n\n")),
        summary: [best.name, best.minutes ? _time(slot, best.minutes, locale) : "", best.servings ? _servings(slot, best.servings, locale) : ""].filter(Boolean).join(" · "),
        sources: [best, ...rest].map(_source),
      };
    },
  },
];
