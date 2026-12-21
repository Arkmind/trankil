import { SLOT_POSITIONS, localize, offerAiTools, queryLocale, safeUrl } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { NS, labelIds, renderPanel, variantOf } from "./lib/panel.js";
import { confidentMatch, fetchSummary, lead, normalize, pageUrl, searchTitles, wikiLang } from "./lib/wiki.js";
import { fetchClaims, fetchLabels, first, isQid, slimClaims } from "./lib/wikidata.js";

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
  "P50", "P178", "P170", "P4947", "P4983", "P225", "P141",
];

const QUESTION = /^(?:what|what's|whats|who|who's|whos|whom|whose|how|why|when|where|which|is|are|was|were|do|does|did|can|could|should|would|will|define|definition|meaning|qui|que|quoi|quel|quelle|quels|quelles|comment|pourquoi|quand|où|est-ce|qu['’]est|c['’]est|combien|translate|traduire|traduction|convert|convertir)(?=[\s'’-]|$)/iu;
const PREFIX = /^(?:(?:movies|films|shows|series|tv shows)\s+(?:with|starring|featuring)|(?:films|séries|series)\s+avec|wiki|wikipedia|wikipédia)\s+/iu;
const SUFFIX = /\s+(?:movies|films|filmography|filmographie|wiki|wikipedia|wikipédia|biography|biographie|bio|age|âge|height|taille|hauteur|wife|husband|spouse|épouse|epouse|mari|birthday|anniversaire|date\s+de\s+naissance|naissance|date\s+de\s+d[ée]c[eè]s|d[ée]c[eè]s|mort|nationalit[ée]|[œo]e?uvres|histoire|population|superficie|altitude|elevation|founders?|fondateurs?|si[eè]ge)$/iu;
const FRENCH_AFFIX = /^(?:(?:films|séries|series)\s+avec|wikipédia)\s+|\s+(?:filmographie|wikipédia|biographie|âge|taille|hauteur|épouse|epouse|mari|anniversaire|date\s+de\s+naissance|naissance|date\s+de\s+d[ée]c[eè]s|d[ée]c[eè]s|mort|nationalit[ée]|[œo]e?uvres|histoire|superficie|fondateurs?|si[eè]ge)$/iu;
const AGE_QUESTION = /^(?:quel\s+[âa]ge\s+(?:a|à|as)\s+|how\s+old\s+is\s+)(?<s>.+)$/iu;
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

export const parseQuery = (query) => {
  let q = String(query ?? "").replace(/\s+/g, " ").trim().replace(/\s*\?$/, "");
  const age = q.match(AGE_QUESTION);
  if (age) q = age.groups.s.trim();
  if (q.length < 2 || q.length > 64 || BAD_CHARS.test(q) || DOMAIN.test(q) || QUESTION.test(q)) return null;
  const lang = age ? (/^quel/i.test(age[0]) ? "fr" : undefined) : FRENCH_AFFIX.test(q) ? "fr" : undefined;
  q = q.replace(PREFIX, "").replace(SUFFIX, "").trim();
  const norm = normalize(q);
  const words = norm.split(" ").filter(Boolean);
  if (!words.length || words.length > MAX_WORDS || !/\p{L}{2}/u.test(norm) || LEFTOVER.has(norm)) return null;
  if (words.some((w) => NON_ENTITY.has(w))) return null;
  if (/\d/.test(norm) && CONVERSION.test(norm)) return null;
  return { subject: q, lang };
};

let _cache = null;

const _coords = (summary, claims) => {
  const lat = Number(summary?.coordinates?.lat ?? first(claims, "P625")?.latitude);
  const lon = Number(summary?.coordinates?.lon ?? first(claims, "P625")?.longitude);
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
};

const _image = (summary) => {
  const thumb = safeUrl(summary?.thumbnail?.source);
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
    title: summary.title,
    description: summary.description || "",
    extract: lead(summary.extract, { count: 3, max: MAX_EXTRACT }),
    url: pageUrl(summary, lang),
    coords: variant === "place" ? _coords(summary, claims) : null,
    image: _image(summary),
    claims,
    labels,
  };
  await _cache?.set(cacheKey, data);
  return data;
};

const _entity = async (context, lang, subject, loose = false) => {
  const pages = await _retryOnce("search", () => searchTitles(context, lang, subject, 5));
  const match = confidentMatch(pages, subject) || (loose ? pages[0] : null);
  return match?.key ? _load(context, lang, match.key) : null;
};

const _raw = (slot, locale) => (key, vars) => (typeof slot?.t === "function" ? slot.t(`${NS}.${key}`, vars, locale) : key);

export const slot = {
  name: "Trankil · Knowledge panel",
  description: "A panel for people, places and things: summary from Wikipedia, key facts from Wikidata, links out.",
  position: SLOT_POSITIONS.KNOWLEDGE_PANEL,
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
    const locale = queryLocale(parsed.lang, context?.locale);
    const lang = wikiLang(locale);
    try {
      const data = await _entity(context, lang, parsed.subject);
      if (!data) return { html: "" };
      return { html: localize(this, renderPanel(data, { raw: _raw(this, locale), locale, context, now: Date.now() }), locale) };
    } catch (err) {
      console.warn(`[${NS}] no panel for "${parsed.subject}": ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
