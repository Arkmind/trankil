import { fold } from "../_kit/kit.js";

const MAX_WORD = 60;
const WORD = "[\\p{L}\\p{M}'-]+(?:\\s+[\\p{L}\\p{M}'-]+){0,2}";
const WORD_LAZY = "[\\p{L}\\p{M}'-]+(?:\\s+[\\p{L}\\p{M}'-]+){0,2}?";
const SINGLE = "[\\p{L}\\p{M}'-]+";
const DE = "(?:de\\s+la\\s+|de\\s+l'\\s*|du\\s+|des\\s+|de\\s+|d'\\s*)";
const MOT = "(?:(?:le|la|l')\\s*)?(?:(?:mot|terme|expression|verbe|adjectif|nom|locution)\\s+)";
const SYN = "(?:synonymes?|sinonymes?|synonimes?)";
const DEF = "(?:definitions?|defintion|definiton)";
const FRENCH_MARKS = /[àâäçéèêëîïôöùûüÿœæ]/i;

const LANGUAGE_NAMES = new Set([
  "anglais", "francais", "espagnol", "allemand", "italien", "portugais", "neerlandais", "russe", "chinois", "japonais",
  "arabe", "coreen", "grec", "latin", "polonais", "turc", "suedois", "breton", "english", "french", "spanish", "german",
]);
const SKIP_FIRST = new Set([
  "prenom", "nom", "reve", "reves", "couleur", "couleurs", "chiffre", "chiffres", "nombre", "nombres", "tatouage",
  "emoji", "emojis", "symbole", "panneau", "carte", "cartes", "tarot", "fleur", "fleurs", "numero", "ange",
]);

const PATTERNS = [
  [new RegExp(`^define(?::\\s*|\\s+)(?<w>${WORD})$`, "iud"), "en"],
  [new RegExp(`^(?:definition|meaning)\\s+of\\s+(?<w>${WORD})$`, "iud"), "en"],
  [new RegExp(`^what\\s+is\\s+the\\s+(?:meaning|definition)\\s+of\\s+(?<w>${WORD})$`, "iud"), "en"],
  [new RegExp(`^what\\s+does\\s+(?<w>${WORD})\\s+mean$`, "iud"), "en"],
  [new RegExp(`^(?<w>${SINGLE})\\s+meaning$`, "iud"), "en"],
  [new RegExp(`^(?:quelle\\s+est\\s+la\\s+|c'est\\s+quoi\\s+la\\s+)(?:definition|signification)\\s+${DE}${MOT}?(?<w>${WORD})$`, "iud"), "fr"],
  [new RegExp(`^definir(?::\\s*|\\s+)(?:${DE}|${MOT})?(?<w>${WORD})$`, "iud"), "fr"],
  [new RegExp(`^${DEF}\\s+(?:${DE}${MOT}?|${MOT})(?<w>${WORD})$`, "iud"), "fr"],
  [new RegExp(`^signification\\s+(?!des\\s)(?:${DE}${MOT}?|${MOT})?(?<w>${WORD})$`, "iud"), "fr"],
  [new RegExp(`^sens\\s+(?:d'\\s*|du\\s+(?=(?:mot|terme)\\s)|de\\s+l'(?=expression\\s)|de\\s+(?!la\\s|l'))${MOT}?(?<w>${WORD})$`, "iud"), "fr"],
  [new RegExp(`^(?:etymologie|prononciation)\\s+${DE}${MOT}?(?<w>${WORD})$`, "iud"), "fr"],
  [new RegExp(`^origine\\s+${DE}${MOT}(?<w>${WORD})$`, "iud"), "fr"],
  [new RegExp(`^${SYN}\\s+(?:${DE}${MOT}?|${MOT})?(?<w>${WORD})$`, "iud"), "fr"],
  [new RegExp(`^(?<w>${SINGLE})\\s+(?:${SYN}|signification|etymologie)$`, "iud"), "fr"],
  [new RegExp(`^(?:que|qu'est[\\s-]ce\\s+que?)\\s+(?:veut\\s+dire|signifie)\\s+${MOT}?(?<w>${WORD})$`, "iud"), "fr"],
  [new RegExp(`^(?:(?:ca|cela)\\s+)?(?:veut\\s+dire|signifie)\\s+quoi\\s+${MOT}?(?<w>${WORD})$`, "iud"), "fr"],
  [new RegExp(`^${MOT}?(?<w>${WORD_LAZY})\\s+(?:(?:ca|cela)\\s+)?(?:veut\\s+dire\\s+quoi|signifie\\s+quoi)$`, "iud"), "fr"],
  [new RegExp(`^(?:comment\\s+(?:on\\s+)?(?:se\\s+)?prononcer?|prononcer)\\s+${MOT}?(?<w>${WORD})$`, "iud"), "fr"],
  [new RegExp(`^definition\\s+(?<w>${WORD})$`, "iud"), ""],
  [new RegExp(`^(?<w>${SINGLE})\\s+definition$`, "iud"), ""],
];

const _flat = (text) =>
  [...text].map((ch) => {
    const base = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return base.length === ch.length ? base : ch;
  }).join("");

const _clean = (query) =>
  String(query || "")
    .normalize("NFC")
    .trim()
    .replace(/[’‘`´]/g, "'")
    .replace(/["“”«»]/g, "")
    .replace(/\s*\?+$/, "")
    .replace(/\s+/g, " ")
    .trim();

export const parseQuery = (query) => {
  const src = _clean(query);
  if (!src || src.length > MAX_WORD + 40) return null;
  const flat = _flat(src);
  for (const [pattern, hint] of PATTERNS) {
    const match = pattern.exec(flat);
    if (!match) continue;
    const [from, to] = match.indices.groups.w;
    let word = src.slice(from, to).trim();
    const lang = hint || (FRENCH_MARKS.test(src) ? "fr" : "");
    if (lang === "fr") word = word.replace(/^(?:(?:le|la|les|un|une|des)\s+|l'\s*)(?=\S)/i, "");
    const folded = fold(word);
    const words = folded.split(" ");
    if (word.length > MAX_WORD || /^[-']|[-']$/.test(word)) return null;
    if (words.length > 1 && /^(?:en|in)$/.test(words[words.length - 2]) && LANGUAGE_NAMES.has(words[words.length - 1])) return null;
    if (lang === "fr" && SKIP_FIRST.has(words[0]) && words.length > 1) return null;
    if (/^prononciation|prononcer|prononce/.test(fold(src)) && LANGUAGE_NAMES.has(folded)) return null;
    return { word, lang };
  }
  return null;
};
