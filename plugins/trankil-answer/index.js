import { SLOT_POSITIONS, esc, localize, offerAiTools, queryLocale, source, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { clip, confidentMatch, displayTitle, fetchSummary, lead, normalize, pageUrl, searchPages, searchTitles, sentences, wikiLang } from "./lib/wiki.js";

const NS = "trankil-answer-slot";
const KIND = "answer";
const SUMMARY_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_WORDS = 6;
const MAX_FIRST = 260;
const MAX_REST = 320;

const ART = "(?:(?:un|une|le|la|les|des|du)\\s+|l['’]\\s*)?";
const PATTERNS = [
  [/^(?:what|who)(?:\s+(?:is|are|was|were)|['’]s|s)\s+(?:(?:an?|the)\s+)?(?<s>.+?)\s*\??$/iu, "en"],
  [/^how\s+(?:does|do)\s+(?:(?:an?|the)\s+)?(?<s>.+?)\s+work\s*\??$/iu, "en"],
  [new RegExp(`^(?:qu['’ ]?\\s?est[\\s-]?ce\\s+(?:que\\s+c['’]est\\s+)?qu(?:e\\s+|['’]\\s*|\\s+)|kesako\\s+|késako\\s+)${ART}(?<s>.+?)\\s*\\??$`, "iu"), "fr"],
  [new RegExp(`^(?:c['’]?\\s?est|c)\\s+quoi\\s+${ART}(?<s>.+?)\\s*\\??$`, "iu"), "fr"],
  [new RegExp(`^que\\s+sont\\s+${ART}(?<s>.+?)\\s*\\??$`, "iu"), "fr"],
  [new RegExp(`^(?:à|a)\\s+quoi\\s+serv?(?:en)?t\\s+${ART}(?<s>.+?)\\s*\\??$`, "iu"), "fr"],
  [new RegExp(`^comment\\s+fonctionnen?t?\\s+${ART}(?<s>.+?)\\s*\\??$`, "iu"), "fr"],
  [/^qui\s+(?:est|était|etait|sont|étaient|etaient|fut)\s+(?<s>.+?)\s*\??$/iu, "fr"],
  [/^(?:c['’]?\s?est|c)\s+qui\s+(?<s>.+?)\s*\??$/iu, "fr"],
];
const WHY = /^(?:pourquoi|why)\s+(?<q>.+?)\s*\??$/iu;

const STOP_START = new RegExp(
  `^(?:${[
    "time", "the time", "date", "the date", "today", "tomorrow", "day", "weather", "the weather",
    "temperature", "my", "your", "you", "u", "it", "this", "that", "these", "those", "there", "here",
    "going on", "happening", "calling", "texting", "up", "wrong", "the meaning", "meaning", "the definition", "definition",
    "the difference", "difference", "the best", "best", "the score", "score", "the price", "price",
    "heure", "l'heure", "meteo", "la meteo", "mon", "ma", "mes", "ton", "ta", "tes", "ca", "cela",
    "le sens", "la definition", "definition", "la difference", "le meilleur", "la meilleure", "le prix",
    "la date", "date", "temps", "le jour", "jour", "aujourd'hui", "demain", "le temps", "il", "elle", "on", "nous", "vous", "ce",
    "c'est", "quoi", "le score", "le resultat", "la temperature", "temperature", "ton nom", "votre", "vos",
  ].join("|")})(?:\\s|$)`,
);
const MATH = /[+*/^=%<>]|\d\s*-|\b(?:in|to|en|of|plus|minus|times|divided|x|into)\b/;
const PERSONAL = /(?:^|\s)(?:je|j|me|m|mon|ma|mes|tu|t|ton|ta|tes|i|my|me|you|your|we|our|nous|notre|nos|vous|votre|vos)(?:\s|'|$)/;
const WHY_STOP = new Set([
  "pourquoi", "why", "est", "sont", "les", "des", "une", "the", "are", "is", "does", "do", "did", "was", "were", "who",
  "que", "qui", "quoi", "dans", "pour", "par", "avec", "sur", "pas", "plus", "aussi", "fait", "font", "elle", "elles",
  "ils", "il", "and", "for", "with", "from", "that", "this", "not", "they", "there", "have", "has", "its", "into", "ont",
  "est-ce", "qu'on", "peut", "peuvent", "can", "will", "would", "should", "son", "ses", "leur", "leurs", "aux",
]);
const MIN_WHY_WORDS = 2;
const MAX_WHY_WORDS = 12;
const WHY_CANDIDATES = 5;

const _keywords = (text) =>
  normalize(text)
    .replace(/\b[a-z]'/g, "")
    .split(" ")
    .filter((w) => w.length >= 3 && !WHY_STOP.has(w));

const _parseWhy = (q) => {
  const m = q.match(WHY);
  if (!m) return null;
  const question = m.groups.q.trim();
  const words = normalize(question).split(" ").filter(Boolean);
  if (words.length < MIN_WHY_WORDS || words.length > MAX_WHY_WORDS || PERSONAL.test(` ${normalize(question)} `)) return null;
  if (/^(?:pas|not|moi|me)\b/.test(words[0]) || /[:/\\@#{}[\]|]/.test(question)) return null;
  const terms = _keywords(question);
  if (terms.length < 2) return null;
  return { kind: "why", question: m[0].replace(/\s*\?$/, ""), terms, lang: /^pourquoi/i.test(q) ? "fr" : "en" };
};

export const parseQuery = (query) => {
  const q = String(query ?? "").replace(/\s+/g, " ").trim();
  if (q.length < 6 || q.length > 90) return null;
  const why = _parseWhy(q);
  if (why) return why;
  for (const [re, lang] of PATTERNS) {
    const m = q.match(re);
    if (!m) continue;
    const subject = m.groups.s.replace(/^["“«]\s*|\s*["”»]$/g, "").trim();
    const norm = normalize(subject);
    const words = norm.split(" ").filter(Boolean);
    if (!words.length || words.length > MAX_WORDS) return null;
    if (!/\p{L}{2}/u.test(norm) || STOP_START.test(norm)) return null;
    if (/\d/.test(norm) && MATH.test(subject.toLowerCase())) return null;
    if (/[:/\\@#{}[\]|]/.test(subject)) return null;
    return lang ? { subject, lang } : { subject };
  }
  return null;
};

const _singulars = (subject) => {
  const s = subject.trim();
  if (!/[sx]$/i.test(s) || s.length < 4) return [];
  const out = [];
  if (/ies$/i.test(s)) out.push(`${s.slice(0, -3)}y`);
  if (/s$/i.test(s)) out.push(s.slice(0, -1));
  const each = s.split(" ").map((w) => w.replace(/(?<=\p{L}{3})[sx]$/iu, "")).join(" ");
  if (each !== s && !out.includes(each)) out.push(each);
  return out;
};

let _cache = null;

const _stem = (w) => w.slice(0, 5);

const _hasTerm = (words, term) => words.some((w) => w.startsWith(_stem(term)) || (w.length >= 4 && term.startsWith(_stem(w))));

const _namesSomethingElse = (title, question) => {
  const asked = new Set(normalize(question).split(" "));
  return String(title)
    .replace(/\s*\([^)]*\)\s*$/, "")
    .split(/\s+/)
    .slice(1)
    .some((word) => /^\p{Lu}/u.test(word) && !asked.has(normalize(word)));
};

const _matchWhy = async (context, lang, parsed) => {
  const pages = await searchPages(context, lang, parsed.question, WHY_CANDIDATES);
  const need = parsed.terms.length <= 2 ? parsed.terms.length : Math.ceil(parsed.terms.length * 0.66);
  for (const page of pages.slice(0, WHY_CANDIDATES)) {
    const title = normalize(page.title).split(" ");
    const excerpt = normalize(String(page.excerpt || "").replace(/<[^>]*>/g, "").replace(/&#0?39;|&apos;/g, "'")).split(" ");
    const inTitle = parsed.terms.some((t) => _hasTerm(title, t));
    const found = parsed.terms.filter((t) => _hasTerm(excerpt, t) || _hasTerm(title, t)).length;
    if (page.key && inTitle && found >= need && !_namesSomethingElse(page.title, parsed.question)) return page;
  }
  return null;
};

const _match = async (context, lang, subject) => {
  const forms = [subject, ..._singulars(subject)];
  const pages = await searchTitles(context, lang, subject, 5);
  const direct = forms.map((f) => confidentMatch(pages, f)).find((m) => m?.key);
  if (direct) return direct;
  for (const form of forms.slice(1)) {
    const match = confidentMatch(await searchTitles(context, lang, form, 5), form);
    if (match?.key) return match;
  }
  return null;
};

const _summary = async (context, lang, key) => {
  const cacheKey = `${lang}:${key}`;
  const cached = await _cache?.get(cacheKey);
  if (cached) return cached;
  const summary = await fetchSummary(context, lang, key);
  if (!summary) return null;
  const slim = { title: displayTitle(summary), extract: summary.extract, url: pageUrl(summary, lang) };
  await _cache?.set(cacheKey, slim);
  return slim;
};

const _quoted = (slot, title, locale) => {
  const out = typeof slot?.t === "function" ? slot.t(`${NS}.quoted`, { title }, locale) : "";
  return typeof out === "string" && out && out !== `${NS}.quoted` ? out : `“${title}”`;
};

const _render = (summary, quoted) => {
  const [first = "", ...rest] = sentences(summary.extract);
  const more = lead(rest.join(" "), { count: 2, max: MAX_REST });
  const body = `<p class="tk-lab">${tKey(NS, "quick")}</p>
<p class="tk-ans-first">${esc(clip(first, MAX_FIRST))}</p>
${more ? `<p class="tk-p">${esc(more)}</p>` : ""}`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    body,
    src: source({ names: [tKey(NS, "wikipedia"), quoted], action: tKey(NS, "more"), href: summary.url }),
  });
};

export const slot = {
  name: "Trankil · Quick answer",
  description: "Answers “what is”, “who is” and “why” questions with the opening lines of the matching Wikipedia article.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  init(ctx) {
    _cache = ctx.useCache?.(`ext:${ctx.pluginId || "trankil-answer"}:summary`, SUMMARY_TTL_MS) ?? null;
    offerAiTools(slot, { tools: toolsFor(slot, { context: { fetch: ctx.fetch }, loadSummary: _summary }) });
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
      const match = parsed.kind === "why" ? await _matchWhy(context, lang, parsed) : await _match(context, lang, parsed.subject);
      if (!match) return { html: "" };
      const summary = await _summary(context, lang, match.key);
      return { html: summary ? localize(this, _render(summary, _quoted(this, summary.title, locale)), locale) : "" };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
