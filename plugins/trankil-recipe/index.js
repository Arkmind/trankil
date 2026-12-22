import { SLOT_POSITIONS, chip, esc, fold, formatNumber, link, localize, makeT, offerAiTools, proxyImage, queryLocale, safeUrl, source, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { isCulinary } from "./lib/cuisine.js";
import { normTokens } from "./lib/jsonld.js";
import { FILLER_WORDS, PLACEHOLDER, durationMinutes, initRecipes, readRecipes, relevant } from "./lib/recipes.js";

export { durationMinutes };

const NS = "trankil-recipe-slot";
const KIND = "recipe";
const SHOWN = 3;
const MIN_RECIPES = 2;
const QUICK_MINUTES = 30;

const ADJ =
  "(?:\\s+(?:faciles?|rapides?|simples?|maison|traditionnelles?|originales?|legeres?|express|inratables?|healthy|gourmandes?|economiques?|classiques?|authentiques?|familiales?|vegetariennes?|veganes?|du\\s+chef|de\\s+grand[\\s-]mere|au\\s+thermomix|au\\s+cookeo|thermomix|cookeo|sans\\s+(?:gluten|lactose|oeufs?|beurre|sucre|four|cuisson|lait)))*";
const LINK = "(?:(?:de\\s+la|du|des|de|a\\s+la|au|aux|pour|avec)\\s+|(?:de\\s+l|d)'\\s*|a\\s+base\\s+(?:de\\s+|d'\\s*))";
const ASK_VERBS = "faire|preparer|realiser|reussir|confectionner";
const COOK_VERBS = "cuisiner|cuire|accommoder|mijoter|griller|rotir|poeler|frire|mariner";
const PATTERNS = [
  { lang: "en", re: /^recipes?\s+(?:for|of)\s+(?:an?\s+|the\s+)?(?<dish>.+)$/d },
  { lang: "en", re: /^how\s+to\s+(?:cook|bake)\s+(?:an?\s+|the\s+|some\s+)?(?<dish>.+)$/d },
  { lang: "en", food: true, re: /^how\s+to\s+make\s+(?:an?\s+|the\s+|some\s+)?(?<dish>.+)$/d },
  { lang: "fr", re: new RegExp(`^(?:idees?\\s+(?:de\\s+)?)?recettes?${ADJ}(?:\\s+${LINK}|\\s+)(?<dish>.+)$`, "d") },
  { lang: "fr", re: new RegExp(`^(?<dish>.+?)\\s+recettes?${ADJ}$`, "d") },
  { lang: "en", re: /^(?<dish>.+?)\s+recipes?$/d },
  { lang: "fr", food: true, re: new RegExp(`^comment\\s+(?:on\\s+fait|fait[\\s-]on|(?:${ASK_VERBS}))\\s+(?<dish>.+)$`, "d") },
  { lang: "fr", re: new RegExp(`^comment\\s+(?:${COOK_VERBS})\\s+(?<dish>.+)$`, "d") },
  { lang: "fr", food: true, re: new RegExp(`^(?:${ASK_VERBS}|preparation)\\s+(?<dish>.+)$`, "d") },
  { lang: "fr", re: new RegExp(`^(?:${COOK_VERBS})\\s+(?<dish>.+)$`, "d") },
  { lang: "fr", food: true, re: /^(?<dish>pates?\s+(?:a|au|aux|brisee|feuilletee|sablee|levee)\s+.+|pates?\s+(?:brisee|feuilletee|sablee|levee))$/d },
];
const LEADING = new RegExp(`^(?:${LINK}|(?:un|une|le|la|les|des|du)\\s+|l'\\s*)`);

const STOP_WORDS = new Set([
  "disaster", "success", "failure", "happiness", "life", "love", "app", "apps", "application", "software", "logiciel",
  "book", "books", "card", "cards", "website", "site", "blog", "generator", "template", "manager", "organizer",
  "fiscal", "fiscale", "fiscales", "fiscaux", "publicitaire", "publicitaires", "informatique", "budget", "budgetaire",
  "budgetaires", "etat", "impot", "impots", "tva", "douane", "douanes", "douaniere", "douanieres", "guichet",
  "office", "film", "films", "test", "tests", "cahier", "environnement", "serveur", "recette", "recettes", "recipe",
  "recipes", "commerciale", "commerciales", "totale", "totales", "nette", "nettes", "brute", "brutes", "publique",
  "publiques", "annuelle", "annuelles", "mensuelle", "mensuelles", "bonheur", "succes", "reussite", "android", "excel",
  "ligne", "personne", "personnes", "money", "argent",
]);
const TRAILING_LINKS = new Set(["de", "du", "des", "d", "la", "le", "les", "l", "a", "au", "aux", "en", "of", "for", "the", "an", "and", "et"]);

const FILTERS = [
  { key: "quick", label: tKey(NS, "filters.quick"), test: (r) => r.minutes > 0 && r.minutes <= QUICK_MINUTES },
  { key: "veg", label: tKey(NS, "filters.veg"), test: (r) => r.veg },
  { key: "nooven", label: tKey(NS, "filters.nooven"), test: (r) => r.oven === 0 },
];

const _foldChars = (raw) => {
  let folded = "";
  const at = [];
  for (const ch of raw) {
    at.push(folded.length);
    folded += ch
      .toLowerCase()
      .replace(/œ/g, "oe")
      .replace(/æ/g, "ae")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[’‘`´]/g, "'");
  }
  return { folded, chars: [...raw], at };
};

const _slice = (map, start, end) => {
  const from = map.at.findIndex((pos) => pos >= start);
  const to = map.at.findIndex((pos) => pos >= end);
  return map.chars.slice(from, to < 0 ? undefined : to).join("");
};

const _strip = (text) => {
  let rest = text;
  for (let next = rest.replace(LEADING, ""); next !== rest; next = rest.replace(LEADING, "")) rest = next;
  return rest;
};

export const parseQuery = (query) => {
  const raw = String(query || "").trim().replace(/\s+/g, " ").replace(/[?!.]+$/, "").trim();
  const q = fold(raw);
  if (q.length < 4 || q.length > 80) return null;
  const map = _foldChars(raw);
  for (const { lang, food, re } of PATTERNS) {
    const match = q.match(re);
    if (!match) continue;
    const group = match.groups.dish;
    const rest = _strip(group).trim();
    const start = match.indices.groups.dish[0] + group.indexOf(rest);
    const dish = map.folded === q ? _slice(map, start, start + rest.length) : rest;
    const words = normTokens(dish);
    if (!words.length || words.length > 6 || !/\p{L}/u.test(dish)) return null;
    if (words.some((w) => STOP_WORDS.has(w))) return null;
    if (words.every((w) => FILLER_WORDS.has(w))) return null;
    if (TRAILING_LINKS.has(words[words.length - 1]) || /['’]$/.test(dish)) return null;
    if (food && !isCulinary(dish)) return null;
    return { dish, lang };
  }
  return null;
};

const _unique = (recipes) => {
  const seen = new Set();
  return [...recipes]
    .sort((a, b) => a.rank - b.rank)
    .filter((r) => {
      const key = normTokens(r.name).join(" ");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
};

const _duration = (tr, total, locale) => {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return tr("time.minutes", { m }, locale);
  return m ? tr("time.hoursMinutes", { h, m }, locale) : tr("time.hours", { h }, locale);
};

const _tile = (tr, recipe, index, context, locale) => {
  const img = proxyImage(context, recipe.image);
  const art = img
    ? `<img src="${esc(img)}" alt="" loading="lazy" decoding="async">`
    : `<span class="tk-rcp-ph" aria-hidden="true"></span>`;
  const rating = recipe.rating
    ? tr("rating", { value: formatNumber(recipe.rating, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) }, locale)
    : "";
  const servings = recipe.servings
    ? tr(`servings.${new Intl.PluralRules(locale).select(recipe.servings) === "one" ? "one" : "other"}`, { count: recipe.servings }, locale)
    : "";
  const meta = [recipe.minutes ? _duration(tr, recipe.minutes, locale) : "", servings, rating].filter(Boolean).join(" · ");
  return `<a class="tk-rcp-item" href="${esc(recipe.url)}" target="_blank" rel="noopener noreferrer" data-min="${recipe.minutes}" data-veg="${recipe.veg ? 1 : 0}" data-oven="${recipe.oven}"${index >= SHOWN ? " hidden" : ""}>
<span class="tk-tile tk-rcp-art">${art}</span>
<span class="tk-rcp-name">${esc(recipe.name)}</span>
${meta ? `<span class="tk-m">${meta}</span>` : ""}<span class="tk-m tk-rcp-host">${esc(recipe.host)}</span>
</a>`;
};

const _more = (tr, recipes, dish, locale) => {
  const first = recipes.slice(0, SHOWN).find((r) => r.search);
  if (!first) return "";
  const href = safeUrl(first.search.replace(PLACEHOLDER, encodeURIComponent(dish)));
  return href ? link(href, tr("more", { host: first.host }, locale)) : "";
};

const _render = (tr, recipes, dish, context, locale) => {
  const chips = FILTERS.filter((f) => {
    const n = recipes.filter(f.test).length;
    return n > 0 && n < recipes.length;
  })
    .map((f) => chip(f.label, { data: { filter: f.key } }))
    .join("");
  const body = `<h2 class="tk-h">${tKey(NS, "title")}</h2>
<div class="tk-rcp-grid">${recipes.map((r, i) => _tile(tr, r, i, context, locale)).join("")}</div>
<p class="tk-m tk-rcp-empty" hidden>${tKey(NS, "empty")}</p>
${chips ? `<div class="tk-wrap" role="group" aria-label="${tKey(NS, "filtersLabel")}">${chips}</div>` : ""}`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: { shown: SHOWN },
    body,
    src: source({ names: [tKey(NS, "source")], actionHtml: _more(tr, recipes, dish, locale) }),
  });
};

export const slot = {
  name: "Trankil · Recipes",
  description: "Recipe cards read from the schema.org data of the recipe pages in your results.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,
  waitForResults: true,

  init(ctx) {
    initRecipes(ctx);
    offerAiTools(slot, { tools: toolsFor(slot) });
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    const results = context?.results;
    if (!parsed || !Array.isArray(results) || !results.length) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      const found = await readRecipes(results, { context });
      const recipes = _unique(found)
        .map((r) => ({ ...r, match: relevant(r, parsed.dish), own: parsed.lang !== "" && r.lang === parsed.lang }))
        .sort((a, b) => Number(b.match) - Number(a.match) || Number(b.own) - Number(a.own) || a.rank - b.rank);
      if (recipes.length < MIN_RECIPES) return { html: "" };
      return { html: localize(this, _render(makeT(this, NS), recipes, parsed.dish, context, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
