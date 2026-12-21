import { COMMON_NOT_A_PLACE, COMMON_NOT_ALONE, dayPhrases, daysAhead, placeQuery } from "./place.js";

const SET_FR = "(?:coucher|couche|couchee|couches|couchers)";
const RISE_FR = "(?:lever|leve|levee|leves|levers)";
const SET_OR_RISE_FR = `(?:${SET_FR}|${RISE_FR})`;
const SOLEIL = "(?:(?:du|de|d')\\s*)?soleil";
const AT_WHAT_TIME = "(?:a\\s+)?(?:quelle?s?|quel)\\s+heures?";
const ASK_FR = `(?:${AT_WHAT_TIME}\\s+(?:est|sera)\\s+(?:le\\s+|l'|les\\s+)?|${AT_WHAT_TIME}\\s+(?:le\\s+|l'|les\\s+)?|quand\\s+(?:est|sera)\\s+(?:le\\s+|l')?|(?:l'|les\\s+)?(?:heures?|horaires?)\\s+(?:du\\s+|de\\s+|d'|des\\s+)?)`;
const ASK_EN = "(?:(?:what\\s+time\\s+is|when\\s+is|time\\s+of|times\\s+of)\\s+)?(?:the\\s+)?";
const SUN_VERB_FR = "se\\s+(?:couche|leve)(?:-t-il|\\s+t\\s+il)?";

const KEYWORD = [
  `${ASK_FR}?${SET_OR_RISE_FR}(?:\\s*(?:et|ou|/|&)\\s*(?:(?:le|du)\\s+)?${SET_OR_RISE_FR})?\\s+${SOLEIL}`,
  `${AT_WHAT_TIME}\\s+(?:est-ce\\s+que\\s+|est\\s+ce\\s+que\\s+)?(?:se\\s+(?:couche|leve)\\s+le\\s+soleil|le\\s+soleil\\s+${SUN_VERB_FR})`,
  `quand\\s+(?:est-ce\\s+que\\s+|est\\s+ce\\s+que\\s+)?(?:se\\s+(?:couche|leve)\\s+le\\s+soleil|le\\s+soleil\\s+${SUN_VERB_FR})`,
  "(?:le\\s+)?soleil\\s+se\\s+(?:couche|leve)(?:\\s+a)?\\s+(?:quelle?\\s+heure|quand)",
  `${AT_WHAT_TIME}\\s+(?:il\\s+fait|fait-il|fait\\s+il|fera-t-il|il\\s+fera)\\s+(?:nuit|jour)`,
  "il\\s+fait\\s+(?:nuit|jour)\\s+a\\s+quelle\\s+heure",
  `${ASK_FR}lever\\s+du\\s+jour`,
  `${ASK_FR}crepuscule`,
  "(?:l')?heures?\\s+dorees?",
  "(?:la\\s+)?(?:duree|longueur)\\s+(?:du\\s+jour|des\\s+jours|de\\s+la\\s+journee)",
  "(?:combien|nombre)\\s+d'heures\\s+de\\s+(?:jour|soleil|lumiere)",
  `${ASK_EN}sun\\s?(?:set|rise)(?:\\s*(?:and|or|/|&)\\s*sun\\s?(?:set|rise))?(?:\\s+times?)?`,
  "(?:what\\s+time|when)\\s+(?:does|will)\\s+the\\s+sun\\s+(?:set|rise|go\\s+down|come\\s+up)",
  "golden\\s+hour",
  "day\\s+length",
  "length\\s+of\\s+(?:the\\s+)?day",
  "(?:hours\\s+of\\s+)?daylight(?:\\s+hours)?",
  "sun\\s+times",
].join("|");

const FRENCH = /soleil|heures?\s+doree|duree|longueur|crepuscule|jour|nuit|heures?\s+de/;

const PLACE_FIRST_KEYWORD = /^(?:sun\s?set|sun\s?rise|couche|leve|golden|(?:l')?heures?\s+doree|day\s+length|daylight|duree|sun\s+times|(?:l'|les\s+)?(?:heures?|horaires?)\s+(?:du\s+|de\s+|d'|des\s+)?(?:couche|leve))/;

const DAY_WORDS = dayPhrases({ today: "today", now: "today", week: "today", tomorrow: "tomorrow", after: "after", yesterday: "yesterday", weekend: "weekend", weekday: true });

const NOT_A_PLACE = new Set([
  ...COMMON_NOT_A_PLACE,
  "boulevard", "blvd", "strip", "clause", "provision", "provisions", "policy", "yellow", "orange", "red", "pink", "purple",
  "colors", "colours", "couleurs", "photography", "painting", "paintings", "peinture", "peintures", "lyrics", "shimmer",
  "overdrive", "riders", "sarsaparilla", "avenue", "kingdom", "tequila", "cocktail", "drink", "movie", "film", "series",
  "serie", "netflix", "show", "hotel", "resort", "cafe", "restaurant", "bar", "villa", "apartments", "senior", "living",
  "healthcare", "medical", "bank", "mall", "park", "alarm", "lamp", "lampe", "clock", "reveil", "simulator",
  "simulateur", "yoga", "sunset", "sunrise", "manga", "anime", "studio", "studios", "records", "label", "tattoo",
  "tatouage", "quote", "quotes", "caption", "captions", "aesthetic", "vector", "clipart", "calculator", "calculateur",
  "calcul", "app", "time", "times", "zone", "edition", "mode", "theme", "filter", "filtre", "preset", "presets", "lens",
  "beach", "plage", "mars", "venus", "jupiter", "saturn", "saturne", "mercury", "mercure", "earth", "terre", "moon",
  "lune", "planet", "planete", "aquarelle", "watercolor", "acrylique", "toile", "canvas", "pastel", "romantique",
  "romantic", "texte", "poeme", "chanson", "rideau", "rideaux", "lit", "bebe", "bebes", "enfant", "chien", "chat",
  "position", "positions", "camping", "spot", "spots", "rando", "randonnee", "meteo", "weather", "mer", "ocean",
  "montagne", "montagnes", "lac", "desert", "foret", "campagne", "savane", "sea", "mountain", "mountains", "lake", "forest",
]);

const NOT_ALONE = new Set(COMMON_NOT_ALONE);

const _mode = (kw) => {
  const rise = /sun\s?rise|lever|leve|come\s+up|fait-il\s+jour|fait\s+il\s+jour|fait\s+jour|fera-t-il\s+jour|fera\s+jour/.test(kw);
  const set = /sun\s?set|couche|go\s+down|nuit|crepuscule|\bset\b/.test(kw);
  if (/golden|doree/.test(kw)) return "golden";
  if ((rise && set) || /length|daylight|duree|longueur|sun\s+times|d'heures/.test(kw)) return "day";
  if (rise) return "rise";
  return "set";
};

export const parseQuery = (query) => {
  const found = placeQuery(query, {
    keyword: KEYWORD,
    placeFirst: PLACE_FIRST_KEYWORD,
    days: DAY_WORDS,
    dates: true,
    notAPlace: NOT_A_PLACE,
    notAlone: NOT_ALONE,
    french: FRENCH,
  });
  if (!found) return null;
  return { place: found.place, strict: found.strict, day: found.day || "today", mode: _mode(found.kw), lang: found.lang };
};

export const dayOffset = (day, today) => daysAhead(day, today);
