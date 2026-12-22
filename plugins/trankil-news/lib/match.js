import { fold } from "../_kit/kit.js";

const NEWS_WORD = "news|actus?|actualites?|infos";
const LATEST = /^(?:(?:latest|today's|todays|top|my|mes|toutes les|toute l'|tous les|les dernieres|les derniers|dernieres?|derniers?|les|la|l') ?)+/;
const LATEST_TAIL = /\s+(?:today|right now|now|(?:d')?aujourd'?hui|du jour|de la semaine|cette semaine|ce matin|ce soir|en ce moment|en continu|en direct)$/;
const ALONE =
  /^(?:news|actus?|actualites?|infos|nouvelles|my feeds|mes flux|from my feeds|headlines|gros titres|titres du jour|les titres|a la une|flash infos?|journal|revue de presse)$/;
const ALONE_FR = /^(?:actus?|actualites?|infos|nouvelles|mes flux|gros titres|titres du jour|les titres|a la une|flash infos?|journal|revue de presse)$/;
const ALONE_NEEDS_LATEST = /^(?:nouvelles|journal|titres)$/;
const LINKS = [
  "about ", "about the ", "on ", "on the ", "sur ", "sur le ", "sur la ", "sur les ", "sur l' ?", "de ", "du ", "des ", "d' ?", "de la ", "de l' ?", "en ",
  "a propos de ", "a propos du ", "a propos des ", "au sujet de ", "au sujet du ", "au sujet des ", "concernant ", "autour de ",
  "autour du ", "dans ", "chez ", "cote ",
];
const LINK = `(?:${[...LINKS].sort((a, b) => b.length - a.length).join("|")})?`;
const NOT_NEWS = new Set([
  "pratiques", "pratique", "utiles", "utile", "contact", "legales", "personnelles", "perso", "techniques", "nutritionnelles",
  "bancaires",
]);
const HEAD = new RegExp(`^(?<word>${NEWS_WORD}|nouvelles|info) ${LINK}(?<topic>\\S.*)$`, "d");
const TAIL = new RegExp(`^(?<topic>.+?) (?<word>${NEWS_WORD})$`, "d");
const WORLD = /^(?:le )?monde$/;
const WHATS_NEW = /^quoi de neuf (?:sur |chez |dans |dans le |dans la |en |cote |du cote de |pour )(?<topic>\S.*)$/d;
const MAX_TOPIC_WORDS = 5;
const MAX_TOPIC_LENGTH = 60;
const FRENCH_WORD = /^(?:actus?|actualites?|infos?|nouvelles)$/;
const ENGLISH_TEXT = /(?:^|\s)(?:latest|today's|todays|top|my|today|right now|now)(?=\s|$)/;
const ALONE_EN = /^(?:headlines|my feeds|from my feeds)$/;
const EN_LINK = / (?:about|on)(?: the)? $/;
const FRENCH_TEXT = /(?:^|\s)(?:les|la|l'|le|mes|toutes|toute|tous|dernieres?|derniers?|sur|de|du|des|d'|en|dans|chez|cote|a propos|au sujet|concernant|autour|aujourd'?hui|du jour|cette semaine|ce matin|ce soir|en ce moment|quoi de neuf)(?=\s|$|')/;
const OUTLETS = new Set([
  "fox", "sky", "bbc", "cnn", "abc", "cbs", "nbc", "msnbc", "google", "yahoo", "msn", "apple", "hacker",
  "euronews", "france", "franceinfo", "bfm", "lci", "cnews", "tf1", "reuters", "bloomberg", "fake", "good",
  "breaking", "channel", "the",
]);

const STOP = new Set([
  "the", "a", "an", "of", "and", "on", "about", "in", "for", "le", "la", "les", "de", "des", "du", "et", "sur",
  "en", "au", "aux", "un", "une", "d", "l", "dans", "chez", "pour", "par", "avec", "propos", "sujet", "concernant",
]);

const _words = (s) => fold(s).split(/[^a-z0-9]+/).filter(Boolean);

const _foldMap = (text) => {
  const src = String(text ?? "").replace(/\s+/g, " ").trim();
  let out = "";
  const from = [];
  const to = [];
  for (let i = 0; i < src.length; ) {
    const ch = String.fromCodePoint(src.codePointAt(i));
    const piece = ch === " " ? " " : fold(ch);
    for (let k = 0; k < piece.length; k++) {
      from.push(i);
      to.push(i + ch.length);
    }
    out += piece;
    i += ch.length;
  }
  return { out, slice: (s, e) => (e > s ? src.slice(from[s], to[e - 1]) : "") };
};

const _stem = (w) => (w.length > 5 ? w.replace(/(?:ing|ed|es|s|er)$/, "") : w.length > 3 ? w.replace(/s$/, "") : w);

const QUESTION = /^(?:what|how|why|when|where|who|is|are|qu'est-ce|c'est|pourquoi|comment|quand|qui|que|quoi)$/;

const _cleanTopic = (raw, outlets) => {
  const topic = String(raw || "").replace(/\s+/g, " ").trim();
  if (!topic || topic.length > MAX_TOPIC_LENGTH || /[?!=<>{}[\]|\\]/.test(topic)) return null;
  const words = topic.split(" ");
  if (words.length > MAX_TOPIC_WORDS || /^\d+$/.test(topic)) return null;
  const first = fold(words[0]);
  if ((outlets && OUTLETS.has(first) && words.length <= 2) || NOT_NEWS.has(first) || QUESTION.test(first)) return null;
  return topic;
};

const _result = (topic, french, english = false) => {
  if (french) return { topic, lang: "fr" };
  return english ? { topic, lang: "en" } : { topic };
};

export const parseNewsQuery = (query) => {
  const map = _foldMap(query);
  const q = map.out.replace(/[\s?!.]+$/, "");
  if (!q || q.length > 80) return null;
  const lead = q.match(LATEST)?.[0] ?? "";
  const tail = q.slice(lead.length).match(LATEST_TAIL)?.[0] ?? "";
  const start = lead.length;
  const end = q.length - tail.length;
  const bare = q.slice(start, end);
  const french = (word) => FRENCH_TEXT.test(`${lead} ${tail}`.replace(/\s+/g, " ")) || FRENCH_WORD.test(word || "");
  const english = ENGLISH_TEXT.test(`${lead} ${tail}`.replace(/\s+/g, " "));
  if (ALONE.test(q) && !ALONE_NEEDS_LATEST.test(q)) return _result("", ALONE_FR.test(q), ALONE_EN.test(q));
  if (ALONE.test(bare) && (!ALONE_NEEDS_LATEST.test(bare) || lead || tail)) {
    return _result("", ALONE_FR.test(bare) || french(""), ALONE_EN.test(bare) || english);
  }
  for (const pattern of [WHATS_NEW, HEAD, TAIL]) {
    const m = pattern.exec(bare);
    if (!m || (m.groups.word === "nouvelles" && !/dernier/.test(lead))) continue;
    const [s, e] = m.indices.groups.topic;
    if (m.groups.word === "info" && / (?:about|on)\b/.test(bare.slice(0, s))) return null;
    const topic = _cleanTopic(map.slice(start + s, start + e), pattern === TAIL);
    if (!topic) return null;
    const fr = pattern === WHATS_NEW || french(m.groups.word) || FRENCH_TEXT.test(bare.slice(0, s));
    if (pattern === WHATS_NEW && WORLD.test(fold(topic))) return _result("", true);
    return _result(topic, fr, english || EN_LINK.test(bare.slice(0, s)));
  }
  return null;
};

export const topicMatcher = (topic) => {
  const stems = _words(topic).filter((w) => !STOP.has(w)).map(_stem).filter(Boolean);
  if (!stems.length) return () => true;
  const joined = stems.join("");
  return (item) => {
    const words = _words(`${item.title} ${item.summary}`);
    if (stems.every((s) => words.some((w) => (s.length <= 3 ? w === s : w.startsWith(s))))) return true;
    return stems.length > 1 && words.join(" ").replace(/ /g, "").includes(joined);
  };
};
