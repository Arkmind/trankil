import { COMMON_NOT_A_PLACE, COMMON_NOT_ALONE, dayPhrases, placeQuery } from "./place.js";

const OF_AIR = "(?:\\s+(?:de\\s+l'\\s?|de\\s+l\\s|d'\\s?|de\\s+|du\\s+)?air)";
const INDEX_FR = "(?:(?:l'|les\\s+)?(?:indices?|niveaux?|taux|mesures?)\\s+(?:de\\s+(?:la\\s+)?|d'|du\\s+)?)";

const STRONG = [
  "air\\s+quality(?:\\s+index)?",
  "aqi",
  "air\\s+pollution(?:\\s+(?:index|level))?",
  `${INDEX_FR}?(?:la\\s+)?qualite${OF_AIR}`,
  `${INDEX_FR}?(?:la\\s+)?pollution${OF_AIR}`,
  `${INDEX_FR}?(?:la\\s+)?pollution\\s+atmospherique`,
  `${INDEX_FR}pollution`,
  "(?:l')?indice\\s+atmo",
  "(?:(?:pics?|alertes?|episodes?)\\s+(?:de\\s+|d')?)(?:pollution|ozone)",
  "(?:taux\\s+(?:de\\s+)?)?particules\\s+fines",
  "pollen\\s+(?:count|forecast|levels?)",
  "(?:niveaux?|risques?|alertes?|bulletins?|indices?|taux|calendrier)\\s+(?:de\\s+|des\\s+|du\\s+|aux\\s+)?pollens?",
  "risque\\s+(?:allergique|pollinique)",
];

const WEAK = ["(?:la\\s+)?pollution", "(?:les\\s+)?pollens?", "atmo", "pm\\s?2[.,]5", "pm\\s?10", "ozone"];

const KEYWORD = [...STRONG, ...WEAK].join("|");
const WEAK_KEYWORD = new RegExp(`^(?:${WEAK.join("|")})$`);
const FRENCH = /qualite|pollution\s|atmospherique|atmo|indice|niveau|taux|mesure|pics?\s|alerte|episode|particules|pollens|risque|bulletin|calendrier|^(?:la|les)\s/;

const PLACE_FIRST_KEYWORD = /^(?:air\s+quality|aqi|air\s+pollution|pollen\s+(?:count|forecast|levels?)|(?:la\s+)?qualite|(?:la\s+)?pollution|(?:les\s+)?pollens?|(?:l')?indice\s+atmo|atmo|pm)/;

const DAY_WORDS = dayPhrases({ now: "now", today: "now" });

const NOT_A_PLACE = new Set([
  ...COMMON_NOT_A_PLACE,
  "monitor", "monitors", "monitoring", "sensor", "sensors", "capteur", "capteurs", "meter", "meters", "detector",
  "detecteur", "purifier", "purifiers", "purificateur", "indoor", "interieur", "interieure", "outdoor", "test",
  "tester", "testing", "standard", "standards", "norme", "normes", "jobs", "job", "engineer", "act", "law", "loi",
  "regulation", "regulations", "management", "control", "controle", "scale", "echelle", "level", "levels", "health",
  "sante", "effect", "effects", "effets", "mask", "masque", "allergy", "allergies", "allergie", "symptoms",
  "symptomes", "index", "indice", "calculation", "calcul", "formula", "formule", "device", "devices", "appareil",
  "kit", "home", "maison", "office", "bureau", "car", "voiture", "plant", "plants", "plante", "plantes", "tomorrow",
  "demain", "hier", "yesterday", "forecast", "previsions", "prevision", "week", "semaine", "history", "trend",
  "trends", "ranking", "classement", "worst", "best", "plastique", "plastic", "sonore", "noise", "lumineuse", "light",
  "numerique", "eau", "water", "mer", "ocean", "oceans", "sol", "sols", "soil", "causes", "cause", "consequences",
  "consequence", "solution", "solutions", "expose", "industrielle", "environnement", "environment", "chimique",
  "agricole", "pesticides", "abeille", "abeilles", "bee", "bees", "fleur", "fleurs", "flower", "miel", "honey",
  "allergique", "allergiques", "antihistaminique", "traitement", "remede", "medicament", "enceinte", "bebe",
  "couche", "trou", "layer", "therapie", "therapy", "generateur", "generator", "ozonateur", "lavage", "spa",
  "piscine", "molecule", "formula", "physique", "chimie", "definition",
]);

const NOT_ALONE = new Set(COMMON_NOT_ALONE);

export const parseQuery = (query) => {
  const found = placeQuery(query, {
    keyword: KEYWORD,
    placeFirst: PLACE_FIRST_KEYWORD,
    days: DAY_WORDS,
    notAPlace: NOT_A_PLACE,
    notAlone: NOT_ALONE,
    french: FRENCH,
    weak: WEAK_KEYWORD,
    weakBare: true,
  });
  return found ? { place: found.place, strict: found.strict, lang: found.lang } : null;
};
