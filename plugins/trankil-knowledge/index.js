import { SLOT_POSITIONS, fold, localize, offerAiTools, queryLocale, safeUrl } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { NS, currentCapital, labelIds, renderPanel, variantOf } from "./lib/panel.js";
import { confidentMatch, displayTitle, fetchSummary, lead, normalize, pageUrl, searchTitles, stripParen, wikiLang } from "./lib/wiki.js";
import { fetchClaims, fetchLabels, fetchSitelink, first, isQid, slimClaims } from "./lib/wikidata.js";

const ENTITY_TTL_MS = 12 * 60 * 60 * 1000;
const EXECUTE_BUDGET_MS = 20_000;
const RETRY_DELAY_MS = 400;
const MAX_WORDS = 5;
const MAX_EXTRACT = 380;
const THUMB_WIDTH = 330;
const HERO_WIDTH = 960;
const PROPS = [
  "P31", "P625", "P569", "P570", "P19", "P20", "P26", "P800", "P2031", "P2032", "P4985", "P345", "P856",
  "P373", "P2048", "P2044", "P571", "P1082", "P2046", "P1435", "P131", "P17", "P112", "P159", "P577", "P57",
  "P50", "P178", "P170", "P4947", "P4983", "P225", "P141", "P36", "P106", "P18", "P585", "P580", "P582", "P619",
];
const ALT_LANG = { en: "fr", fr: "en" };
const DOUBTFUL_REDIRECTS = new Set(["en"]);
const RASTER = /\.(?:jpe?g|png|webp)$/i;

const QUESTION = /^(?:what|what's|whats|who|who's|whos|whom|whose|how|why|when|where|which|is|are|was|were|do|does|did|can|could|should|would|will|define|definition|meaning|qui|que|quoi|quel|quelle|quels|quelles|comment|pourquoi|quand|où|est-ce|qu['’]est|c['’]est|combien|translate|traduire|traduction|convert|convertir)(?=[\s'’-]|$)/iu;
const PREFIX = /^(?:(?:movies|films|shows|series|tv shows)\s+(?:with|starring|featuring)|(?:films|séries|series)\s+avec|wiki|wikipedia|wikipédia)\s+/iu;
const SUFFIX = /\s+(?<f>movies|films|filmography|filmographie|wiki|wikipedia|wikipédia|biography|biographie|bio|age|âge|height|taille|hauteur|wife|husband|spouse|épouse|epouse|mari|birthday|anniversaire|date\s+de\s+naissance|naissance|date\s+de\s+d[ée]c[eè]s|d[ée]c[eè]s|mort|nationalit[ée]|[œo]e?uvres|histoire|population|superficie|altitude|elevation|founders?|fondateurs?|si[eè]ge)$/iu;
const FRENCH_AFFIX = /^(?:(?:films|séries|series)\s+avec|wikipédia)\s+|\s+(?:filmographie|wikipédia|biographie|âge|taille|hauteur|épouse|epouse|mari|anniversaire|date\s+de\s+naissance|naissance|date\s+de\s+d[ée]c[eè]s|d[ée]c[eè]s|mort|nationalit[ée]|[œo]e?uvres|histoire|superficie|fondateurs?|si[eè]ge)$/iu;
const AGE_QUESTION = /^(?:(?<fr>quel\s+[âa]ge\s+(?:a|à|as)\s+)|how\s+old\s+is\s+)(?<s>.+)$/iu;
const DE = "(?:de\\s+la\\s+|de\\s+l['’]\\s*|du\\s+|des\\s+|de\\s+|d['’]\\s*)";
const FR_LEAD = "^(?:(?:quel(?:le)?\\s+(?:est|sont)\\s+)?(?:la|le|les|l['’])\\s*)?";
const FR_FACTS = [
  ["height", "taille|hauteur"],
  ["elevation", "altitude"],
  ["population", "population|nombre\\s+d['’]\\s*habitants"],
  ["area", "superficie"],
  ["born", "date\\s+de\\s+naissance"],
  ["died", "date\\s+de\\s+(?:d[ée]c[eè]s|la\\s+mort)"],
  ["founders", "fondateurs?|fondatrices?"],
  ["spouse", "[ée]pouse|mari|conjointe?"],
  ["", "biographie|filmographie|nationalit[ée]"],
];
const FACT_QUESTIONS = [
  ...FR_FACTS.map(([focus, words]) => [new RegExp(`${FR_LEAD}(?:${words})\\s+${DE}(?<s>.+)$`, "iu"), focus, "fr"]),
  [/^combien\s+(?:d['’]\s*|de\s+)habitants?\s+(?:y\s+a[\s-]t[\s-]il\s+)?(?:à|a|en|au|aux|dans|sur|pour)\s+(?:la\s+|le\s+|les\s+|l['’]\s*)?(?<s>.+)$/iu, "population", "fr"],
  [/^combien\s+mesure\s+(?:la\s+|le\s+|les\s+|l['’]\s*)?(?<s>.+)$/iu, "height", "fr"],
  [/^(?:quand|o[uù])\s+est\s+n[ée]e?\s+(?<s>.+)$/iu, "born", "fr"],
  [/^quand\s+est\s+morte?\s+(?<s>.+)$/iu, "died", "fr"],
  [/^(?:(?:what\s+is|what['’]s|whats)\s+)?(?:the\s+)?(?<f>height|population|area|elevation|altitude|birthday|date\s+of\s+birth|founders?|wife|husband|spouse|biography|filmography)\s+of\s+(?:the\s+)?(?<s>.+)$/iu, "", "en"],
  [/^how\s+(?:tall|high)\s+is\s+(?:the\s+)?(?<s>.+)$/iu, "height", "en"],
  [/^how\s+many\s+people\s+live\s+in\s+(?:the\s+)?(?<s>.+)$/iu, "population", "en"],
  [/^(?:when|where)\s+was\s+(?<s>.+?)\s+born$/iu, "born", "en"],
  [/^when\s+did\s+(?<s>.+?)\s+die$/iu, "died", "en"],
];
const CAPITAL_QUESTIONS = [
  [new RegExp(`^(?:(?:quelle\\s+est\\s+)?la\\s+)?capitale\\s+(?:${DE})?(?<s>.+)$`, "iu"), "fr"],
  [/^(?:(?:what\s+is|what['’]s|whats)\s+)?(?:the\s+)?capital(?:\s+city)?\s+of\s+(?:the\s+)?(?<s>.+)$/iu, "en"],
];
const FOCUS_WORDS = [
  ["height", /^(?:height|taille|hauteur|how tall|how high)$/],
  ["elevation", /^(?:elevation|altitude)$/],
  ["population", /^(?:population|nombre d'habitants)$/],
  ["area", /^(?:area|superficie)$/],
  ["born", /^(?:age|birthday|date of birth|anniversaire|date de naissance|naissance)$/],
  ["died", /^(?:deces|mort|date de deces)$/],
  ["spouse", /^(?:wife|husband|spouse|epouse|mari)$/],
  ["founders", /^(?:founders?|fondateurs?)$/],
];
const LEFTOVER = new Set(["le", "la", "les", "l", "un", "une", "des", "du", "de", "the", "a", "an"]);
const BAD_CHARS = /[?!:/\\=+*"<>@#%&|;{}[\]~^$€£¥]/u;
const DOMAIN = /\.(?:com|org|net|fr|io|de|co|uk|be|ch|ca|app|dev|info|gov|edu|eu|me|tv)$/iu;
const CONVERSION = /\b(?:in|to|en|into|vers)\b/;

const NON_ENTITY = new Set([
  "recipe", "recipes", "recette", "recettes", "price", "prices", "prix", "cost", "cheap", "cheapest", "buy",
  "acheter", "deal", "deals", "promo", "coupon", "calories", "calorie", "kcal", "nutrition", "weather", "meteo",
  "forecast", "temperature", "vs", "versus", "best", "top", "meilleur", "meilleure", "meilleurs", "meilleures",
  "near", "nearby", "login", "signin", "download", "telecharger", "install", "installer", "tutorial", "tuto",
  "error", "erreur", "reddit", "github", "npm", "cron", "lyrics", "paroles", "torrent", "apk", "crack", "free",
  "gratuit", "review", "reviews", "avis", "translate", "traduction", "definition", "meaning", "synonym",
  "synonyme", "conjugaison", "conjugation", "horaires", "hours", "schedule", "tickets", "billets", "streaming",
  "stream", "trailer", "news", "actualites", "score", "scores", "results", "resultats", "time", "heure",
  "today", "tomorrow", "demain", "aujourd'hui", "how", "comment", "pdf", "jobs", "emploi", "salary", "salaire",
  "soir", "matin", "weekend", "week", "tonight", "synonymes", "traduire", "meteo", "cuisson",
]);

const _focusOf = (word) => {
  const folded = fold(word ?? "");
  return FOCUS_WORDS.find(([, re]) => re.test(folded))?.[0] || "";
};

const _question = (q) => {
  const age = q.match(AGE_QUESTION);
  if (age) return { q: age.groups.s.trim(), lang: age.groups.fr ? "fr" : "en", focus: "born", asked: true };
  for (const [re, lang] of CAPITAL_QUESTIONS) {
    const m = q.match(re);
    if (m) return { q: m.groups.s.trim(), lang, capital: true, asked: true };
  }
  for (const [re, focus, lang] of FACT_QUESTIONS) {
    const m = q.match(re);
    if (m) return { q: m.groups.s.trim(), lang, focus: focus || _focusOf(m.groups.f), asked: true };
  }
  return { q };
};

export const parseQuery = (query) => {
  const asked = _question(String(query ?? "").replace(/\s+/g, " ").trim().replace(/\s*\?$/, ""));
  let { q } = asked;
  if (q.length < 2 || q.length > 64 || BAD_CHARS.test(q) || DOMAIN.test(q) || QUESTION.test(q)) return null;
  if (asked.asked && /^(?:an?|une?|des|ces|mon|ma|mes|my|your|this|that)\s/i.test(q)) return null;
  const lang = asked.asked ? asked.lang : FRENCH_AFFIX.test(q) ? "fr" : undefined;
  const suffix = asked.asked ? null : q.match(SUFFIX);
  q = asked.asked ? q : q.replace(PREFIX, "").replace(SUFFIX, "").trim();
  const norm = normalize(q);
  const words = norm.split(" ").filter(Boolean);
  if (!words.length || words.length > MAX_WORDS || !/\p{L}{2}/u.test(norm) || LEFTOVER.has(norm)) return null;
  if (words.some((w) => NON_ENTITY.has(w))) return null;
  if (/\d/.test(norm) && CONVERSION.test(norm)) return null;
  const focus = asked.focus || _focusOf(suffix?.groups?.f);
  return { subject: q, lang, ...(focus ? { focus } : {}), ...(asked.capital ? { capital: true } : {}) };
};

let _cache = null;

const _coords = (summary, claims) => {
  const lat = Number(summary?.coordinates?.lat ?? first(claims, "P625")?.latitude);
  const lon = Number(summary?.coordinates?.lon ?? first(claims, "P625")?.longitude);
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
};

const _commons = (file, width) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file.replace(/ /g, "_"))}?width=${width}`;

const _image = (summary, claims, variant) => {
  const thumb = safeUrl(summary?.thumbnail?.source);
  const photo = first(claims, "P18");
  if (variant === "place" && typeof photo === "string" && RASTER.test(photo) && (!thumb || /\.svg/i.test(thumb))) {
    return { thumb: _commons(photo, THUMB_WIDTH), hero: _commons(photo, HERO_WIDTH), width: 0, height: 0 };
  }
  if (!thumb) return null;
  const original = summary.originalimage;
  const width = Number(original?.width) || Number(summary.thumbnail.width) || 0;
  const height = Number(original?.height) || Number(summary.thumbnail.height) || 0;
  const sized = (w) =>
    /\/\d+px-/.test(thumb) && (!width || width > w) ? thumb.replace(/\/\d+px-/, `/${w}px-`) : safeUrl(original?.source) || thumb;
  return { thumb: sized(THUMB_WIDTH), hero: sized(HERO_WIDTH), width, height };
};

const _retryOnce = async (label, load) => {
  try {
    return await load();
  } catch (err) {
    console.debug(`[${NS}] ${label} failed once, retrying: ${err?.message || err}`);
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    return load();
  }
};

const _load = async (context, lang, key) => {
  const cacheKey = `${lang}:${key}`;
  const cached = await _cache?.get(cacheKey);
  if (cached) return cached.skip ? null : cached;
  const summary = await _retryOnce("summary", () => fetchSummary(context, lang, key));
  const qid = summary?.wikibase_item;
  if (!summary || !isQid(qid)) return null;
  const claims = slimClaims(await _retryOnce("facts", () => fetchClaims(context, qid)), PROPS);
  const variant = variantOf(claims);
  if (!variant) {
    await _cache?.set(cacheKey, { skip: true });
    return null;
  }
  const labels = await fetchLabels(context, labelIds(variant, claims), lang).catch((err) => {
    console.debug(`[${NS}] labels: ${err?.message || err}`);
    return {};
  });
  const data = {
    variant,
    qid,
    title: displayTitle(summary),
    description: summary.description || "",
    extract: lead(summary.extract, { count: 3, max: MAX_EXTRACT }),
    url: pageUrl(summary, lang),
    coords: variant === "place" ? _coords(summary, claims) : null,
    image: _image(summary, claims, variant),
    claims,
    labels,
  };
  await _cache?.set(cacheKey, data);
  return data;
};

const _redirected = (page, subject) => {
  const want = normalize(subject);
  return normalize(page.title) !== want && normalize(stripParen(page.title)) !== want;
};

const _otherLanguage = async (context, lang, subject) => {
  const alt = ALT_LANG[lang];
  if (!alt) return null;
  const pages = await searchTitles(context, alt, subject, 5).catch(() => []);
  const page = pages.find((p) => p.key && !p.matched_title && normalize(p.title) === normalize(subject));
  const data = page ? await _load(context, alt, page.key).catch(() => null) : null;
  return data ? { ...data, lang: alt } : null;
};

const _entity = async (context, lang, subject, loose = false) => {
  const pages = await _retryOnce("search", () => searchTitles(context, lang, subject, 5));
  const match = confidentMatch(pages, subject) || (loose ? pages[0] : null);
  if (!match?.key) return loose ? null : _otherLanguage(context, lang, subject);
  if (!loose && DOUBTFUL_REDIRECTS.has(lang) && _redirected(match, subject)) {
    const other = await _otherLanguage(context, lang, subject);
    if (other) return other;
  }
  const data = await _load(context, lang, match.key);
  return data ? { ...data, lang } : null;
};

const _capital = async (context, lang, subject) => {
  const pages = await _retryOnce("search", () => searchTitles(context, lang, subject, 5));
  const match = confidentMatch(pages, subject);
  if (!match?.key) return null;
  const summary = await _retryOnce("summary", () => fetchSummary(context, lang, match.key));
  if (!isQid(summary?.wikibase_item)) return null;
  const capital = currentCapital(slimClaims(await _retryOnce("facts", () => fetchClaims(context, summary.wikibase_item)), ["P36"]));
  const key = capital ? await _retryOnce("capital", () => fetchSitelink(context, capital, lang)) : "";
  const data = key ? await _load(context, lang, key) : null;
  return data ? { ...data, lang } : null;
};

const _raw = (slot, locale) => (key, vars) => (typeof slot?.t === "function" ? slot.t(`${NS}.${key}`, vars, locale) : key);

export const slot = {
  name: "Trankil · Knowledge panel",
  description: "A panel for people, places and things: summary from Wikipedia, key facts from Wikidata, links out.",
  position: SLOT_POSITIONS.KNOWLEDGE_PANEL,
  slotPositions: [SLOT_POSITIONS.KNOWLEDGE_PANEL, SLOT_POSITIONS.ABOVE_SIDEBAR, SLOT_POSITIONS.BELOW_SIDEBAR],
  timeoutMs: EXECUTE_BUDGET_MS,

  init(ctx) {
    _cache = ctx.useCache?.(`ext:${ctx.pluginId || "trankil-knowledge"}:entity`, ENTITY_TTL_MS) ?? null;
    offerAiTools(slot, { tools: toolsFor(slot, { context: { fetch: ctx.fetch }, find: (context, lang, name) => _entity(context, lang, name, true) }) });
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const asked = queryLocale(parsed.lang, context?.locale);
    const lang = wikiLang(asked);
    try {
      const data = parsed.capital ? await _capital(context, lang, parsed.subject) : await _entity(context, lang, parsed.subject);
      if (!data) return { html: "" };
      const locale = data.lang === lang ? asked : queryLocale(data.lang, context?.locale);
      const html = renderPanel(data, { raw: _raw(this, locale), locale, context, now: Date.now(), focus: parsed.focus });
      return { html: localize(this, html, locale) };
    } catch (err) {
      console.debug(`[${NS}] no panel: ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
