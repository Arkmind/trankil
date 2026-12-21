import { SLOT_POSITIONS, chip, esc, fold, formatNumber, link, localize, makeT, proxyImage, queryLocale, safeUrl, source, tKey, widget } from "./_kit/kit.js";
import { isCulinary } from "./lib/cuisine.js";
import { cleanText, collect, imageUrl, isType, normTokens, numberOf, siteHost } from "./lib/jsonld.js";

const NS = "trankil-recipe-slot";
const KIND = "recipe";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_PAGES = 6;
const PER_HOST = 2;
const SHOWN = 3;
const MIN_RECIPES = 2;
const MAX_MINUTES = 7 * 24 * 60;
const QUICK_MINUTES = 30;
const MIN_STEPS_CHARS = 40;

const ADJ =
  "(?:\\s+(?:faciles?|rapides?|simples?|maison|traditionnelles?|originales?|legeres?|express|inratables?|healthy|gourmandes?|economiques?|classiques?|authentiques?|familiales?|vegetariennes?|veganes?|du\\s+chef|de\\s+grand[\\s-]mere|au\\s+thermomix|au\\s+cookeo|thermomix|cookeo|sans\\s+(?:gluten|lactose|oeufs?|beurre|sucre|four|cuisson|lait)))*";
const LINK = "(?:(?:de\\s+la|du|des|de|a\\s+la|au|aux|pour|avec)\\s+|(?:de\\s+l|d)'\\s*|a\\s+base\\s+(?:de\\s+|d'\\s*))";
const ASK_VERBS = "faire|preparer|realiser|reussir|confectionner";
const COOK_VERBS = "cuisiner|cuire|accommoder|mijoter|griller|rotir|poeler|frire|mariner";
const PATTERNS = [
  { lang: "", re: /^recipes?\s+(?:for|of)\s+(?:an?\s+|the\s+)?(?<dish>.+)$/d },
  { lang: "", re: /^how\s+to\s+(?:make|cook|bake)\s+(?:an?\s+|the\s+|some\s+)?(?<dish>.+)$/d },
  { lang: "fr", re: new RegExp(`^(?:idees?\\s+(?:de\\s+)?)?recettes?${ADJ}(?:\\s+${LINK}|\\s+)(?<dish>.+)$`, "d") },
  { lang: "fr", re: new RegExp(`^(?<dish>.+?)\\s+recettes?${ADJ}$`, "d") },
  { lang: "", re: /^(?<dish>.+?)\s+recipes?$/d },
  { lang: "fr", food: true, re: new RegExp(`^comment\\s+(?:on\\s+fait|fait[\\s-]on|(?:${ASK_VERBS}))\\s+(?<dish>.+)$`, "d") },
  { lang: "fr", re: new RegExp(`^comment\\s+(?:${COOK_VERBS})\\s+(?<dish>.+)$`, "d") },
  { lang: "fr", food: true, re: new RegExp(`^(?:${ASK_VERBS}|preparation)\\s+(?<dish>.+)$`, "d") },
  { lang: "fr", re: new RegExp(`^(?:${COOK_VERBS})\\s+(?<dish>.+)$`, "d") },
];
const LEADING = new RegExp(`^(?:${LINK}|(?:un|une|le|la|les|des|du)\\s+|l'\\s*)`);

const STOP_WORDS = new Set([
  "disaster", "success", "failure", "happiness", "life", "love", "app", "apps", "application", "software", "logiciel",
  "book", "books", "card", "cards", "website", "site", "blog", "generator", "template", "manager", "organizer",
  "fiscal", "fiscale", "fiscales", "fiscaux", "publicitaire", "publicitaires", "informatique", "budget", "budgetaire",
  "budgetaires", "etat", "impot", "impots", "tva", "douane", "douanes", "douaniere", "douanieres", "guichet",
  "office", "film", "films", "test", "tests", "cahier", "environnement", "serveur", "recette", "recettes", "recipe",
  "recipes", "commerciale", "commerciales", "totale", "totales", "nette", "nettes", "brute", "brutes", "publique",
  "publiques", "annuelle", "annuelles", "mensuelle", "mensuelles",
]);
const FILLER_WORDS = new Set([
  "easy", "quick", "simple", "best", "good", "great", "new", "healthy", "free", "top", "my", "our", "your", "popular",
  "facile", "faciles", "rapide", "rapides", "simples", "meilleure", "meilleures", "bonne", "bonnes", "nouvelle",
  "saine", "saines", "gratuite", "gratuites", "ma", "mes", "nos", "vos", "some", "all", "toutes", "les",
]);
const TRAILING_LINKS = new Set(["de", "du", "des", "d", "la", "le", "les", "l", "a", "au", "aux", "en", "of", "for", "the", "an", "and", "et"]);

const VEG = /\b(?:vegetarian|vegan|veggie|v[ée]g[ée]tarien(?:ne)?s?|v[ée]g[ée]talien(?:ne)?s?|v[ée]ganes?)\b/iu;
const OVEN = /\boven\b|\bpre-?heat|\bbake[sd]?\b|\bbaking\b|\b(?:au|le|du|un|ce|votre)\s+four\b|\bfour\s+(?:à|a|chaud)\b|pr[ée]chauff|enfourn|thermostat/iu;
const NO_BAKE = /\bno[-\s]?bake\b|\bsans\s+cuisson\b/giu;
const DURATION = /^P(?:(\d+(?:[.,]\d+)?)D)?(?:T(?:(\d+(?:[.,]\d+)?)H)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)S)?)?$/i;
const NAME_TAILS = [
  /\s*[:|–—-]\s*(?:la\s+)?(?:meilleure\s+)?recette(?:\s+(?:facile|rapide|traditionnelle|express))*\s*$/iu,
  /\s*[:|–—-]\s*(?:the\s+)?(?:best\s+|easy\s+)?recipe\s*$/iu,
  /\s+recipe$/iu,
];
const PLACEHOLDER = /\{[\w-]+\}/;
const MAX_SERVINGS = 100;
const FR_HOSTS =
  /(?:^|\.)(?:marmiton\.org|cuisineaz\.com|750g\.com|journaldesfemmes\.fr|ricardocuisine\.com|chefsimon\.com|cuisineactuelle\.fr|femmeactuelle\.fr|ptitchef\.com|hervecuisine\.com|regal\.fr|papillesetpupilles\.fr|lesfoodies\.com|recettes\.de|cuisine-libre\.org|meilleurduchef\.com|atelierdeschefs\.fr|jow\.fr|chefclub\.tv|aufeminin\.com|cuisinez\.ca|[a-z0-9-]+\.fr)$/;
const FR_WORDS = /\b(?:le|la|les|des|du|et|dans|avec|une|pour|puis|ajouter|ajoutez|faire|faites|cuire|laisser|verser|versez|minutes|jusqu)\b/g;
const EN_WORDS = /\b(?:the|and|with|into|add|until|for|then|bake|stir|pour|minutes|place|heat)\b/g;

const FILTERS = [
  { key: "quick", label: tKey(NS, "filters.quick"), test: (r) => r.minutes > 0 && r.minutes <= QUICK_MINUTES },
  { key: "veg", label: tKey(NS, "filters.veg"), test: (r) => r.veg },
  { key: "nooven", label: tKey(NS, "filters.nooven"), test: (r) => r.oven === 0 },
];

let _cache = null;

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

const _pick = (nodes, page) => {
  const node = nodes.find((n) => isType(n, ["Recipe"]));
  if (!node) return null;
  const name = _cleanName(cleanText(node.name || node.headline, 120));
  if (!name) return null;
  const total = durationMinutes(node.totalTime) || durationMinutes(node.prepTime) + durationMinutes(node.cookTime);
  const steps = _steps(node.recipeInstructions, page.resolve).join(" ").replace(NO_BAKE, " ").trim();
  const tags = cleanText([node.keywords, node.recipeCategory, node.recipeCuisine].flat().filter((v) => typeof v === "string").join(", "), 300);
  const diet = [].concat(node.suitableForDiet ?? []).map((d) => (typeof d === "string" ? d : d?.["@id"] || "")).join(" ");
  return {
    name,
    url: page.url,
    host: page.host,
    image: imageUrl(node.image || node.thumbnailUrl, page.url, page.resolve),
    minutes: total > 0 && total <= MAX_MINUTES ? Math.round(total) : 0,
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

const _relevant = (recipe, dish) => {
  const wanted = normTokens(dish).filter((w) => w.length >= 3 && !FILLER_WORDS.has(w)).map(_stem);
  if (!wanted.length) return true;
  const have = new Set(normTokens(`${recipe.name} ${recipe.tags}`).map(_stem));
  return wanted.some((w) => have.has(w));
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
    _cache = ctx.useCache?.(`ext:${ctx.pluginId || "trankil-recipe"}:pages`, CACHE_TTL_MS) ?? null;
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
      const found = await collect(context, results, { cache: _cache, pick: _pick, max: MAX_PAGES, perHost: PER_HOST, ns: NS });
      const recipes = _unique(found)
        .map((r) => ({ ...r, match: _relevant(r, parsed.dish), own: parsed.lang !== "" && r.lang === parsed.lang }))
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
