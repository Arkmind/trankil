const NAMES = {
  en: ["english", "anglais"],
  fr: ["french", "français", "francais"],
  es: ["spanish", "espagnol", "castilian"],
  de: ["german", "allemand"],
  it: ["italian", "italien"],
  pt: ["portuguese", "portugais"],
  nl: ["dutch", "néerlandais", "neerlandais", "hollandais"],
  ru: ["russian", "russe"],
  zh: ["chinese", "mandarin", "chinois"],
  ja: ["japanese", "japonais"],
  ko: ["korean", "coréen", "coreen"],
  ar: ["arabic", "arabe"],
  pl: ["polish", "polonais"],
  tr: ["turkish", "turc"],
  sv: ["swedish", "suédois", "suedois"],
  da: ["danish", "danois"],
  nb: ["norwegian", "norvégien", "norvegien"],
  fi: ["finnish", "finnois"],
  el: ["greek", "grec"],
  cs: ["czech", "tchèque", "tcheque"],
  uk: ["ukrainian", "ukrainien"],
  hi: ["hindi"],
  he: ["hebrew", "hébreu", "hebreu"],
  id: ["indonesian", "indonésien", "indonesien"],
  vi: ["vietnamese", "vietnamien"],
  th: ["thai", "thaï"],
  ro: ["romanian", "roumain"],
  hu: ["hungarian", "hongrois"],
  ca: ["catalan"],
  ga: ["irish", "irlandais", "gaelic", "gaélique"],
  fa: ["persian", "farsi", "persan"],
  bn: ["bengali"],
  ms: ["malay", "malais"],
  eo: ["esperanto", "espéranto"],
  bg: ["bulgarian", "bulgare"],
  sk: ["slovak", "slovaque"],
  sl: ["slovenian", "slovene", "slovène"],
  et: ["estonian", "estonien"],
  lv: ["latvian", "letton"],
  lt: ["lithuanian", "lituanien"],
  az: ["azerbaijani", "azéri", "azeri"],
  sq: ["albanian", "albanais"],
  eu: ["basque"],
  gl: ["galician", "galicien"],
  ur: ["urdu", "ourdou"],
  tl: ["tagalog", "filipino"],
};

const BY_NAME = new Map();
for (const [code, names] of Object.entries(NAMES)) for (const name of names) BY_NAME.set(name, code);
export const KNOWN_CODES = new Set(Object.keys(NAMES));

const _escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const _flatName = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const _alt = (list) => [...new Set(list.map(_flatName))].sort((a, b) => b.length - a.length).map(_escRe).join("|");
const NAMES_ONLY = _alt([...BY_NAME.keys()]);
const FRENCH_NAMES = _alt([...Object.values(NAMES).flatMap((names) => names.slice(1)), "hindi", "catalan", "basque", "bengali"]);
const LANG = _alt([...BY_NAME.keys(), ...KNOWN_CODES]);
const MAX_TEXT = 200;
const MAX_LOOSE_WORDS = 4;

const PREFIX = "(?:translate|traduire|traduis|traduisez|traduction(?:\\s+(?:de|du|des)\\b|\\s+d')?)(?:[\\s-]+(?:moi|nous)\\b)?";
const FROM = "(?:from|de|depuis|du)\\s+(?:l'\\s*)?";
const TO = "(?:to|into|in|en|vers|a|au)\\s+(?:l'\\s*)?";
const SAY = "(?:dit-on|dit\\s+on|dire|on\\s+dit|se\\s+dit|ecrire|on\\s+ecrit|ecrit-on|est-ce\\s+qu'on\\s+dit|tu\\s+dis|vous\\s+dites|on\\s+traduit|traduit-on|traduire)";

const PATTERNS = [
  [new RegExp(`^${PREFIX}\\s+(?<text>.+?)\\s+${FROM}(?<from>${LANG})\\s+${TO}(?<to>${LANG})$`, "iud")],
  [new RegExp(`^${PREFIX}\\s+${FROM}(?<from>${LANG})\\s+${TO}(?<to>${LANG})\\s*:?\\s+(?<text>.+)$`, "iud")],
  [new RegExp(`^${PREFIX}\\s+${TO}(?<to>${LANG})\\s*:?\\s+(?<text>.+)$`, "iud")],
  [new RegExp(`^${PREFIX}\\s+(?<text>.+?)\\s+${TO}(?<to>${LANG})$`, "iud")],
  [new RegExp(`^${PREFIX}\\s+(?<text>.+?)\\s+${FROM}(?<from>${LANG})$`, "iud")],
  [new RegExp(`^${PREFIX}\\s+(?<from>${NAMES_ONLY})\\s*(?:-|->|→|vers|en|a|to)?\\s*(?<to>${NAMES_ONLY})\\s*:?\\s+(?<text>.+)$`, "iud")],
  [new RegExp(`^${PREFIX}\\s*:?\\s+(?<text>.+)$`, "iud")],
  [new RegExp(`^how\\s+(?:do\\s+(?:you|i)|to|does\\s+one)\\s+say\\s+(?<text>.+?)\\s+in\\s+(?<to>${LANG})$`, "iud")],
  [new RegExp(`^comment\\s+${SAY}\\s+(?<text>.+?)\\s+(?:en|a)\\s+(?:l'\\s*)?(?<to>${LANG})$`, "iud"), "fr"],
  [new RegExp(`^comment\\s+${SAY}\\s+en\\s+(?<to>${LANG})\\s*:?\\s+(?<text>.+)$`, "iud"), "fr"],
  [new RegExp(`^(?:que\\s+veut\\s+dire|que\\s+signifie|(?:ca|cela)\\s+veut\\s+dire\\s+quoi)\\s+(?<text>.+?)\\s+en\\s+(?<to>${FRENCH_NAMES})$`, "iud"), "fr"],
  [new RegExp(`^(?<text>.+?)\\s+(?:traduction|traduire|trad)(?:\\s+(?:en\\s+|vers\\s+(?:l'\\s*)?)?(?<to>${LANG}))?$`, "iud"), "fr", true],
  [new RegExp(`^(?<text>.+?)\\s+en\\s+(?<to>${FRENCH_NAMES})$`, "iud"), "fr", true],
];
const ONLY_LANGS = new RegExp(`^(?:(?:${LANG}|to|into|in|en|vers|from|de|depuis|du|l'|->|→|-)\\s*)+$`, "iu");
const LOOSE_FIRST = new Set([
  "google", "deepl", "reverso", "bing", "yandex", "systran", "linguee", "libre", "appli", "application", "logiciel",
  "agence", "outil", "site", "service", "services", "cabinet", "bureau", "master", "licence", "ecole", "cours", "metier",
  "emploi", "offre", "tarif", "tarifs", "prix", "devis", "formation", "stage", "job", "film", "films", "serie", "series",
  "musique", "chanson", "chansons", "podcast", "podcasts", "video", "videos", "emission", "emissions", "radio", "chaine",
  "chaines", "journal", "journaux", "actualites", "info", "infos", "roman", "romans", "lecture", "lire", "apprendre",
  "parler", "test", "examen", "niveau", "certificat", "diplome", "etudes", "etudier", "travailler", "vivre", "dessin",
  "dessins", "sous-titres", "version", "doublage", "documentaire", "documentaires", "histoire", "histoires", "conte",
  "contes", "jeu", "jeux", "quiz", "exercice", "exercices", "livres", "dictionnaire", "traducteur", "traductrice", "ecrire", "rediger", "presenter", "comment",
]);
const TOOLS = new Set(["google", "deepl", "reverso", "bing", "yandex", "systran", "linguee", "libretranslate"]);
const LOOSE_LAST = new Set(["de", "d'", "du", "des", "la", "le", "les", "l'", "en", "un", "une", "pour", "et", "ou", "a", "sans", "avec"]);

export const langCode = (token) => {
  const key = String(token || "").toLowerCase().trim();
  return BY_NAME.get(key) || BY_NAME.get(_flatName(key)) || (KNOWN_CODES.has(key) ? key : null);
};

const _flat = (text) =>
  [...text]
    .map((ch) => {
      const base = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return base.length === ch.length ? base : ch;
    })
    .join("");

const _unquote = (text) => text.trim().replace(/^["“«'‘]\s*(.+?)\s*["”»'’]$/u, "$1").trim();

const _looseOk = (text) => {
  const words = _flat(text).toLowerCase().split(" ");
  if (words.length > MAX_LOOSE_WORDS) return false;
  return !LOOSE_FIRST.has(words[0]) && !LOOSE_LAST.has(words[words.length - 1]) && !/^\d+$/.test(words.join(""));
};

export const parseQuery = (query) => {
  const q = String(query || "")
    .normalize("NFC")
    .trim()
    .replace(/[’‘`´]/g, "'")
    .replace(/\s*\?+$/, "")
    .replace(/\s+/g, " ");
  if (!q) return null;
  const flat = _flat(q);
  for (const [pattern, hint, loose] of PATTERNS) {
    const match = pattern.exec(flat);
    if (!match) continue;
    const at = match.indices.groups;
    const text = at.text ? q.slice(at.text[0], at.text[1]) : "";
    const { from, to } = match.groups;
    const clean = _unquote(text);
    if (!clean || clean.length > MAX_TEXT || ONLY_LANGS.test(_flat(clean))) return null;
    if (loose && !_looseOk(clean)) return null;
    if (TOOLS.has(_flat(clean).toLowerCase().split(" ")[0])) return null;
    const lang = hint || (/^trad/i.test(flat) ? "fr" : undefined);
    return { text: clean, source: from ? langCode(from) : null, target: to ? langCode(to) : null, lang };
  }
  return null;
};
