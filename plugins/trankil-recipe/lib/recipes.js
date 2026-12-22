import { fold, safeUrl } from "../_kit/kit.js";
import { cleanText, collect, imageUrl, isType, normTokens, numberOf, siteHost } from "./jsonld.js";

const NS = "trankil-recipe-slot";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_PAGES = 6;
const PER_HOST = 2;
const MAX_MINUTES = 7 * 24 * 60;
const MIN_STEPS_CHARS = 40;
const MAX_INGREDIENTS = 40;
const MAX_INGREDIENT_CHARS = 160;
const MAX_STEPS = 30;
const MAX_STEP_CHARS = 600;
const VEG = /\b(?:vegetarian|vegan|veggie|v[ée]g[ée]tarien(?:ne)?s?|v[ée]g[ée]talien(?:ne)?s?|v[ée]ganes?)\b/iu;
const OVEN = /\boven\b|\bpre-?heat|\bbake[sd]?\b|\bbaking\b|\b(?:au|le|du|un|ce|votre)\s+four\b|\bfour\s+(?:à|a|chaud)\b|pr[ée]chauff|enfourn|thermostat/iu;
const NO_BAKE = /\bno[-\s]?bake\b|\bsans\s+cuisson\b/giu;
const DURATION = /^P(?:(\d+(?:[.,]\d+)?)D)?(?:T(?:(\d+(?:[.,]\d+)?)H)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)S)?)?$/i;
const NAME_TAILS = [
  /\s*[:|–—-]\s*(?:la\s+)?(?:meilleure\s+)?recette(?:\s+(?:facile|rapide|traditionnelle|express))*\s*$/iu,
  /\s*[:|–—-]\s*(?:the\s+)?(?:best\s+|easy\s+)?recipe\s*$/iu,
  /\s+recipe$/iu,
];
export const FILLER_WORDS = new Set([
  "easy", "quick", "simple", "best", "good", "great", "new", "healthy", "free", "top", "my", "our", "your", "popular",
  "facile", "faciles", "rapide", "rapides", "simples", "meilleure", "meilleures", "bonne", "bonnes", "nouvelle",
  "saine", "saines", "gratuite", "gratuites", "ma", "mes", "nos", "vos", "some", "all", "toutes", "les", "idee", "idees",
]);
export const PLACEHOLDER = /\{[\w-]+\}/;
const MAX_SERVINGS = 100;
const FR_HOSTS =
  /(?:^|\.)(?:marmiton\.org|cuisineaz\.com|750g\.com|journaldesfemmes\.fr|ricardocuisine\.com|chefsimon\.com|cuisineactuelle\.fr|femmeactuelle\.fr|ptitchef\.com|hervecuisine\.com|regal\.fr|papillesetpupilles\.fr|lesfoodies\.com|recettes\.de|cuisine-libre\.org|meilleurduchef\.com|atelierdeschefs\.fr|jow\.fr|chefclub\.tv|aufeminin\.com|cuisinez\.ca|[a-z0-9-]+\.fr)$/;
const FR_WORDS = /\b(?:le|la|les|des|du|et|dans|avec|une|pour|puis|ajouter|ajoutez|faire|faites|cuire|laisser|verser|versez|minutes|jusqu)\b/g;
const EN_WORDS = /\b(?:the|and|with|into|add|until|for|then|bake|stir|pour|minutes|place|heat)\b/g;

const _env = { fetch: null, cache: null };

export function initRecipes(ctx) {
  _env.fetch = ctx?.fetch ?? _env.fetch;
  _env.cache = ctx?.useCache?.(`ext:${ctx.pluginId || "trankil-recipe"}:pages`, CACHE_TTL_MS) ?? null;
}

export const durationMinutes = (value) => {
  const match = DURATION.exec(String(value ?? "").trim());
  if (!match || !match.slice(1).some(Boolean)) return 0;
  const [d, h, m, s] = match.slice(1).map((v) => (v ? Number(v.replace(",", ".")) : 0));
  const total = d * 1440 + h * 60 + m + s / 60;
  return Number.isFinite(total) ? total : 0;
};

const _rating = (raw) => {
  if (!raw || typeof raw !== "object") return 0;
  const best = numberOf(raw.bestRating);
  let value = numberOf(raw.ratingValue);
  if (Number.isFinite(best) && best > 0 && best !== 5) value = (value / best) * 5;
  const countRaw = raw.ratingCount ?? raw.reviewCount;
  const count = countRaw === undefined ? null : numberOf(countRaw);
  if (!Number.isFinite(value) || value <= 0 || value > 5 || count === 0) return 0;
  return Math.round(value * 10) / 10;
};

const _steps = (value, resolve, depth = 0, acc = []) => {
  if (depth > 4 || value == null || acc.length > 80) return acc;
  const node = resolve(value);
  if (typeof node === "string") acc.push(cleanText(node, 2000));
  else if (Array.isArray(node)) for (const item of node) _steps(item, resolve, depth + 1, acc);
  else if (node && typeof node === "object") {
    if (node.text) acc.push(cleanText(node.text, 2000));
    else if (node.name) acc.push(cleanText(node.name, 300));
    if (node.itemListElement) _steps(node.itemListElement, resolve, depth + 1, acc);
  }
  return acc;
};

const _cleanName = (name) =>
  NAME_TAILS.reduce((out, tail) => {
    const next = out.replace(tail, "").trim();
    return next || out;
  }, name);

const _siteSearch = (nodes, host) => {
  for (const node of nodes) {
    if (!isType(node, ["WebSite"])) continue;
    for (const action of [].concat(node.potentialAction ?? [])) {
      if (!isType(action, ["SearchAction"])) continue;
      const target = typeof action.target === "string" ? action.target : action.target?.urlTemplate;
      if (typeof target !== "string" || !PLACEHOLDER.test(target)) continue;
      const probe = safeUrl(target.replace(PLACEHOLDER, "x"));
      if (probe && siteHost(new URL(probe).hostname) === host) return target;
    }
  }
  return "";
};

const _servings = (value) => {
  const first = [].concat(value ?? []).find((v) => typeof v === "number" || typeof v === "string");
  const count = Math.round(Number(String(first ?? "").match(/\d+(?:[.,]\d+)?/)?.[0].replace(",", ".")));
  return Number.isFinite(count) && count > 0 && count <= MAX_SERVINGS ? count : 0;
};

const _language = (node, page, text) => {
  const declared = String([].concat(node.inLanguage ?? [])[0] ?? "").toLowerCase();
  if (/^[a-z]{2}\b/.test(declared)) return declared.slice(0, 2);
  if (FR_HOSTS.test(page.host)) return "fr";
  const sample = fold(text).slice(0, 2000);
  const fr = sample.match(FR_WORDS)?.length ?? 0;
  const en = sample.match(EN_WORDS)?.length ?? 0;
  return fr >= 3 && fr > en ? "fr" : en >= 3 && en > fr ? "en" : "";
};

const _minutes = (total) => (total > 0 && total <= MAX_MINUTES ? Math.round(total) : 0);

const _ingredients = (value) =>
  [].concat(value ?? []).map((item) => cleanText(item, MAX_INGREDIENT_CHARS)).filter(Boolean).slice(0, MAX_INGREDIENTS);

const _pick = (nodes, page) => {
  const node = nodes.find((n) => isType(n, ["Recipe"]));
  if (!node) return null;
  const name = _cleanName(cleanText(node.name || node.headline, 120));
  if (!name) return null;
  const prep = durationMinutes(node.prepTime);
  const cook = durationMinutes(node.cookTime);
  const total = durationMinutes(node.totalTime) || prep + cook;
  const list = _steps(node.recipeInstructions, page.resolve).filter(Boolean);
  const steps = list.join(" ").replace(NO_BAKE, " ").trim();
  const tags = cleanText([node.keywords, node.recipeCategory, node.recipeCuisine].flat().filter((v) => typeof v === "string").join(", "), 300);
  const diet = [].concat(node.suitableForDiet ?? []).map((d) => (typeof d === "string" ? d : d?.["@id"] || "")).join(" ");
  return {
    name,
    url: page.url,
    host: page.host,
    image: imageUrl(node.image || node.thumbnailUrl, page.url, page.resolve),
    minutes: _minutes(total),
    prep: _minutes(prep),
    cook: _minutes(cook),
    ingredients: _ingredients(node.recipeIngredient ?? node.ingredients),
    instructions: list.slice(0, MAX_STEPS).map((step) => cleanText(step, MAX_STEP_CHARS)),
    rating: _rating(page.resolve(node.aggregateRating)),
    veg: /Vegetarian|Vegan/i.test(diet) || VEG.test(`${tags} ${name}`),
    oven: steps.length >= MIN_STEPS_CHARS ? (OVEN.test(steps) ? 1 : 0) : -1,
    tags,
    servings: _servings(node.recipeYield),
    lang: _language(node, page, `${name} ${steps}`),
    search: _siteSearch(nodes, page.host),
  };
};

const _stem = (word) => word.replace(/s$/, "");

export const relevant = (recipe, dish) => {
  const wanted = normTokens(dish).filter((w) => w.length >= 3 && !FILLER_WORDS.has(w)).map(_stem);
  if (!wanted.length) return true;
  const have = new Set(normTokens(`${recipe.name} ${recipe.tags}`).map(_stem));
  return wanted.some((w) => have.has(w));
};

const RECIPE_PATH = /recip|recett|rezept|ricett|receta|cook|cuisin|kitchen|food/i;

const _path = (url) => {
  try {
    return new URL(url).pathname;
  } catch {
    return "";
  }
};

export const recipeFirst = (results) => {
  const pages = (Array.isArray(results) ? results : []).filter((r) => _path(r?.url).replace(/\/+$/, "") !== "");
  return [...pages.filter((r) => RECIPE_PATH.test(_path(r.url))), ...pages.filter((r) => !RECIPE_PATH.test(_path(r.url)))];
};

export const readRecipes = (results, { context = _env, max = MAX_PAGES, perHost = PER_HOST } = {}) =>
  collect(context, recipeFirst(results), { cache: _env.cache, pick: _pick, max, perHost, ns: NS });
