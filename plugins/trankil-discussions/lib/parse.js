const STOP = new Set([
  "the", "and", "for", "with", "from", "that", "this", "what", "which", "who", "how", "are", "was", "your", "you",
  "best", "top", "good", "great", "vs", "versus", "alternative", "alternatives", "recommendation", "recommendations",
  "reddit", "lemmy", "hacker", "news", "les", "des", "une", "pour", "avec", "meilleur", "meilleure", "meilleurs",
  "meilleures", "quel", "quelle", "quels", "quelles", "2024", "2025", "2026", "2027", "avis", "votre", "vos", "sur",
  "choisir", "lequel", "laquelle", "lesquels", "comparatif", "comparaison", "retour", "retours", "experience",
  "recommandation", "recommandations", "equivalent", "libre", "gratuit", "gratuite", "entre", "comme", "dans", "plus",
  "acheter", "prendre", "utiliser",
]);

const BEST_BLOCK = new Set([
  "buy", "western", "of", "friend", "friends", "picture", "actor", "actress", "director", "song", "album", "man",
  "ami", "amie", "amis", "amies", "film", "acteur", "actrice", "voeux", "vœux", "souhaits", "buteur", "buteurs",
  "patissier", "pâtissier", "ouvrier", "ennemi", "ennemis", "moment", "moments", "copain", "copine", "pote", "potes",
  "chose", "choses", "chanson", "de", "du", "des",
]);

const ART = "(?:(?:le|la|les)\\s+|l'\\s*)?";
const PATTERNS = [
  { kind: "best", lang: "en", re: /^(?:what(?:'s| is| are)\s+the\s+)?best\s+(?<subject>.+)$/iu },
  {
    kind: "best",
    lang: "fr",
    re: new RegExp(`^(?:quel(?:le)?s?\\s+(?:est|sont)\\s+${ART}|${ART})meilleure?s?\\s+(?<subject>.+)$`, "iu"),
  },
  { kind: "site", lang: "fr", re: /^(?<subject>.+?)\s+sur\s+(?:reddit|hacker\s*news|lemmy)$/iu },
  { kind: "site", re: /^(?<subject>.+?)\s+(?:reddit|hacker\s*news|lemmy)$/iu },
  { kind: "vs", re: /^(?<a>.+?)\s+(?:vs\.?|versus)\s+(?<b>.+)$/iu },
  { kind: "vs", lang: "fr", re: /^(?<a>.+?)\s+ou\s+(?<b>.+?)\s*,?\s+(?:lequel|laquelle|lesquels|que|quoi)\s+(?:choisir|prendre)$/iu },
  {
    kind: "alt",
    lang: "fr",
    re: /^(?:alternatives?|equivalents?)(?:\s+(?:libres?|gratuites?|gratuits?|open\s*source|opensource|auto-hebergee?s?|auto-heberges?))?\s+(?:a|au|aux|de|du|d')\s*(?<subject>.+)$/iu,
  },
  { kind: "alt", lang: "en", re: /^alternatives?(?:\s+(?:free|open\s*source|self-hosted))?\s+(?:to|for)\s+(?<subject>.+)$/iu },
  { kind: "alt", lang: "en", re: /^(?<subject>.+?)\s+alternatives?$/iu },
  { kind: "rec", lang: "en", re: /^recommendations?\s+(?:for|on)\s+(?<subject>.+)$/iu },
  { kind: "rec", lang: "en", re: /^(?<subject>.+?)\s+recommendations?$/iu },
  { kind: "rec", lang: "fr", re: /^recommandations?\s+(?:de\s+|pour\s+|d'\s*)?(?<subject>.+)$/iu },
  { kind: "rec", lang: "fr", re: /^(?<subject>.+?)\s+(?:recommandations?|comparatif|avis)$/iu },
  { kind: "rec", lang: "fr", re: /^(?:comparatif|comparaison)\s+(?:des\s+|de\s+|du\s+|d'\s*)?(?<subject>.+)$/iu },
  { kind: "rec", lang: "fr", re: /^quel(?:le)?s?\s+(?<subject>.+?)\s+(?:choisir|acheter|prendre|utiliser)$/iu },
  { kind: "rec", lang: "fr", re: /^(?:comment\s+choisir|que\s+choisir\s+comme)\s+(?:son\s+|sa\s+|ses\s+|un\s+|une\s+|le\s+|la\s+|les\s+|l'\s*)?(?<subject>.+)$/iu },
  { kind: "rec", lang: "fr", re: /^retours?\s+d'experiences?\s+(?:sur\s+|de\s+|du\s+|d'\s*)?(?<subject>.+)$/iu },
  { kind: "rec", lang: "fr", re: /^(?<subject>.+?)\s+retours?\s+d'experiences?$/iu },
];
const SITE_TAIL = /\s+(?:sur\s+|on\s+)?(?:reddit|hacker\s*news|lemmy)$/iu;
const OPINION = /^(?:(?:votre|vos)\s+)?avis\s+(?!de\s|d'|du\s|des\s)(?:sur\s+(?:le\s+|la\s+|les\s+|l'\s*)?)?/iu;

const MAX_LEN = 90;
const MAX_WORDS = 9;
const SUBJECT = /^[\p{L}\p{N}][\p{L}\p{N}'’.+#&\- ]*$/u;

export const stem = (w) => w.replace(/ies$/, "y").replace(/([^s])s$/, "$1");

export const keywords = (text) =>
  String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9+#]+/)
    .filter((w) => w.length >= 3 && !STOP.has(w))
    .map(stem);

const _clean = (s) => String(s || "").replace(/[?!]+$/u, "").replace(/\s+/g, " ").trim();

const _valid = (s) => s && s.length <= MAX_LEN && s.split(" ").length <= MAX_WORDS && SUBJECT.test(s);

const _flat = (text) =>
  [...text]
    .map((ch) => {
      const base = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return base.length === ch.length ? base : ch;
    })
    .join("")
    .replace(/[’‘]/g, "'");

const _group = (q, flat, re, name) => {
  const m = new RegExp(re.source, `${re.flags.replace("d", "")}d`).exec(flat);
  const at = m?.indices?.groups?.[name];
  return at ? q.slice(at[0], at[1]) : "";
};

const _match = (q) => {
  const flat = _flat(q);
  for (const { kind, re, lang } of PATTERNS) {
    if (!re.test(flat)) continue;
    if (kind === "vs") {
      const a = _clean(_group(q, flat, re, "a"));
      const b = _clean(_group(q, flat, re, "b"));
      if (!_valid(a) || !_valid(b) || !keywords(a).length || !keywords(b).length) return null;
      return { kind, subject: `${a} vs ${b}`, term: `${a} ${b}`, lang };
    }
    const subject = _clean(_group(q, flat, re, "subject"));
    if (!_valid(subject)) return null;
    const words = subject.split(" ");
    if (kind === "best" && BEST_BLOCK.has(words[0].toLowerCase())) return null;
    if (!keywords(subject).length) return null;
    const term = kind === "alt" ? `${subject} alternative` : subject;
    return kind === "best" && words.length < 2 ? { kind, subject, term, lang, loose: true } : { kind, subject, term, lang };
  }
  return null;
};

const _site = (q) => {
  const m = _flat(q).match(SITE_TAIL);
  if (!m) return null;
  const inner = _match(q.slice(0, m.index).trim());
  return inner && inner.kind !== "site" ? { ...inner, loose: false } : null;
};

export const parseQuery = (query) => {
  const q = _clean(query);
  if (q.length < 5 || q.length > MAX_LEN) return null;
  const opinion = _flat(q).match(OPINION);
  if (opinion) {
    const rest = q.slice(opinion[0].length).trim();
    if (rest.length < 3) return null;
    const inner = _match(rest);
    if (inner) return { ...inner, lang: "fr" };
    const subject = _clean(rest);
    if (!_valid(subject) || !keywords(subject).length) return null;
    return { kind: "rec", subject, term: subject, lang: "fr" };
  }
  const found = _site(q) || _match(q);
  if (!found) return null;
  const { lang, loose, ...rest } = found;
  return { ...rest, ...(lang ? { lang } : {}), ...(loose ? { loose } : {}) };
};
