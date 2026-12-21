import { COMMON_NOT_A_PLACE, COMMON_NOT_ALONE, dayPhrases, daysAhead, placeQuery } from "./place.js";

const WILL = "(?:est-ce\\s+qu'|est\\s+ce\\s+qu')?(?:il\\s+va|va-t-il|va\\s+t\\s+il|il\\s+fera|fera-t-il|fera\\s+t\\s+il|y\\s+aura-t-il|y\\s+aura\\s+t\\s+il|il\\s+y\\s+aura|fait-il|fait\\s+il)";
const IS_IT = "(?:il\\s+fait|il\\s+pleut|il\\s+neige|pleut-il|neige-t-il)";
const WHAT = "(?:faire\\s+)?(?:pleuvoir|neiger|beau|chaud|froid|mauvais|soleil|de\\s+la\\s+pluie|de\\s+la\\s+neige|du\\s+soleil|des\\s+orages?|un\\s+orage|des\\s+averses|du\\s+vent)";

const STRONG = [
  "(?:bulletin\\s+|la\\s+)?meteo(?:\\s+du\\s+jour|\\s+locale|\\s+detaillee)?",
  "(?:les\\s+)?previsions?\\s+(?:meteo(?:rologiques?)?|du\\s+temps)",
  "quel\\s+temps(?:\\s+(?:(?:fait|fera|va|faisait)(?:-t-il|-il|\\s+t\\s+il|\\s+il)?|il\\s+(?:fait|fera|va))(?:\\s+faire)?)?",
  "il\\s+(?:fait|fera|va\\s+faire)\\s+quel\\s+temps",
  "(?:le\\s+)?temps\\s+qu'il\\s+(?:fait|fera|va\\s+faire)",
  "(?:il\\s+fait|il\\s+fera)\\s+combien(?:\\s+de\\s+degres)?",
  "combien\\s+(?:il\\s+fait|fait-il|fait\\s+il|il\\s+fera|fera-t-il)(?:\\s+de\\s+degres)?",
  "combien\\s+de\\s+degres\\s+(?:il\\s+fait|fait-il|fait\\s+il|il\\s+fera|fera-t-il|il\\s+va\\s+faire)",
  "(?:quelle\\s+)?temperatures?\\s+(?:fait-il|fait\\s+il|fera-t-il|il\\s+fait|il\\s+fera|il\\s+va\\s+faire|exterieure|dehors|actuelle)",
  "quelle\\s+temperature",
  `${WILL}\\s+${WHAT}`,
  "weather(?:\\s+forecast|\\s+report)?",
  "forecast",
  "(?:will|is)\\s+it\\s+(?:going\\s+to\\s+)?(?:rain|snow|be\\s+(?:sunny|hot|cold|warm))(?:ing)?",
  "is\\s+it\\s+(?:raining|snowing)",
  "how\\s+(?:hot|cold|warm)\\s+is\\s+it",
];

const WEAK = [
  `${IS_IT}(?:\\s+${WHAT})?`,
  "(?:le\\s+)?temps",
  "(?:la\\s+|les\\s+)?temperatures?",
  "combien\\s+de\\s+degres",
  "(?:les\\s+)?previsions?",
  "(?:risques?\\s+(?:de\\s+|d')?)?(?:pluie|neige|orages?|averses?|grele|soleil)",
  "temperature",
  "rain",
  "snow",
];

const KEYWORD = [...STRONG, ...WEAK].join("|");
const WEAK_KEYWORD = new RegExp(`^(?:${WEAK.join("|")})$`);
const FRENCH = /meteo|temps|quel|prevision|pluie|pleu|neige|orage|soleil|averse|grele|degres|\bil\b|beau|chaud|froid|combien|exterieure|dehors|actuelle/;
const PLACE_FIRST_KEYWORD = /^(?:weather|meteo)$/;

const DAY_WORDS = dayPhrases({ today: "today", now: "today", tomorrow: "tomorrow", after: "after", weekend: "weekend", week: "week", weekday: true });

const NOT_A_PLACE = new Set([
  ...COMMON_NOT_A_PLACE,
  "radar", "channel", "chaine", "station", "stations", "underground", "symbol", "symbols", "icone", "icones", "alert",
  "alerts", "alerte", "alertes", "vigilance", "warning", "warnings", "girl", "man", "stormy", "cold", "hot",
  "bad", "good", "beau", "mauvais", "model", "models", "modele", "modeles", "satellite", "cam", "webcam", "webcams",
  "archive", "archives", "sweater", "balloon", "vane", "instrument", "instruments", "front", "fronts", "system",
  "systems", "service", "services", "network", "extension", "plugin", "theme", "codes", "sales", "demand", "budget",
  "revenue", "cash", "financial", "economic", "business", "stock", "market", "marine", "agricole", "agriculture", "ski",
  "surf", "pollen", "pollution", "temperature", "rain", "pluie", "snow", "neige", "wind", "vent", "dark", "light",
  "par", "heure", "hourly", "daily", "monthly", "mensuelle", "annual", "yearly", "weather", "meteo", "forecast",
  "previsions", "prevision", "temps", "hier", "yesterday", "cuisson", "trajet", "vol", "attente", "partiel", "plein",
  "reel", "libre", "passe", "present", "futur", "seconde", "secondes", "minute", "minutes", "heures", "jours", "mm",
  "hiver", "ete", "automne", "printemps", "winter", "summer", "spring", "autumn", "corps", "corporelle", "eau",
  "piscine", "four", "frigo", "refrigerateur", "congelateur", "cpu", "processeur", "bebe", "chambre", "maison",
  "ideal", "ideale", "normale", "moyenne", "record", "records", "acide", "meteores", "etoiles", "filantes",
  "carbonique", "artificielle", "fondue", "degres", "celsius", "fahrenheit", "kelvin", "conversion", "convertir",
  "convert", "body", "oven", "water", "room", "fridge", "freezer", "tennis", "foot", "football", "rugby", "match",
  "course", "marathon", "plage", "beach", "mer", "sea", "ocean", "lac", "lake",
]);

const NOT_ALONE = new Set(COMMON_NOT_ALONE);
const ENGLISH_ADJECTIVES = new Set(["nice"]);

export const parseQuery = (query) => {
  const found = placeQuery(query, {
    keyword: KEYWORD,
    placeFirst: PLACE_FIRST_KEYWORD,
    days: DAY_WORDS,
    dates: true,
    notAPlace: NOT_A_PLACE,
    notAlone: NOT_ALONE,
    french: FRENCH,
    weak: WEAK_KEYWORD,
  });
  if (!found) return null;
  if (found.kw === "forecast" && !found.place && !found.day) return null;
  if (ENGLISH_ADJECTIVES.has(found.place) && found.strict && !found.lang) return null;
  return { place: found.place, strict: found.strict, day: found.day || "today", lang: found.lang };
};

export const dayIndex = (day, today) => daysAhead(day, today);
