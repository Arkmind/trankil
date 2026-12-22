import { fold } from "../_kit/kit.js";
import { englishTerm } from "./foods-en.js";
import { translate } from "./foods-fr.js";

const ART_EN = "(?:an?\\s+|the\\s+|some\\s+)?";
const ART_FR = "(?:une\\s+|un\\s+|la\\s+|le\\s+|les\\s+|des\\s+|du\\s+|de\\s+la\\s+|de\\s+l'\\s*|l'\\s*|d'\\s*|de\\s+)?";
const OF_FR = "(?:du\\s+|des\\s+|de\\s+la\\s+|de\\s+l'\\s*|de\\s+|d'\\s*)";
const NUTR_EN = "(?:protein|proteins|carbs|carbohydrates?|sugars?|fats?|fiber|fibers|fibre|fibres|saturated\\s+fat)";
const NUTR_FR =
  "(?:calories|calorie|kcal|kilocalories|proteines?|glucides?|lipides?|graisses?|matieres?\\s+grasses?|sucres?|fibres?|acides?\\s+gras(?:\\s+satures)?)";
const NUTR_FR_ONLY = "(?:proteines?|glucides?|lipides?)";
const NUTRITION_EN = "(?:nutrition(?:al)?(?:\\s+(?:facts|value|values|information|info|data))?)";
const NUTRITION_FR =
  "(?:(?:valeurs?|apports?|informations?|composition|qualites?)\\s+(?:nutritionnel(?:le)?s?|nutritives?|energetiques?|caloriques?)|tableau\\s+nutritionnel|teneur\\s+(?:en\\s+)?calorique|nombre\\s+de\\s+calories)";
const LEAD_FR = "(?:combien\\s+(?:de\\s+|d'\\s*)|quantite\\s+(?:de\\s+|d'\\s*)|nombre\\s+(?:de\\s+|d'\\s*)|teneur\\s+en\\s+|taux\\s+(?:de\\s+|d'\\s*)|apport\\s+en\\s+)?";
const ASK_FR = "(?:\\s+(?:y\\s+a\\s*-?\\s*t\\s*-?\\s*il|il\\s+y\\s+a|contenues?|presentes?))?";
const HAS_FR = "(?:contient|contiennent|apporte|apportent|a|ont|fait|font)";

const PATTERNS = [
  { lang: "fr", re: new RegExp(`^${LEAD_FR}${NUTR_FR}${ASK_FR}\\s+(?:dans|pour|par)\\s+${ART_FR}(?<food>.+)$`) },
  { lang: "fr", re: new RegExp(`^combien\\s+(?:de\\s+|d'\\s*)${NUTR_FR}\\s+${HAS_FR}\\s+${ART_FR}(?<food>.+)$`) },
  { lang: "fr", re: new RegExp(`^${LEAD_FR}${NUTR_FR}${ASK_FR}\\s+${OF_FR}${ART_FR}(?<food>.+)$`) },
  { lang: "fr", re: new RegExp(`^${NUTRITION_FR}\\s+(?:(?:pour|dans)\\s+|${OF_FR})?${ART_FR}(?<food>.+)$`) },
  { lang: "fr", re: new RegExp(`^${ART_FR}(?<food>.+?)\\s+(?:${NUTRITION_FR}|${NUTR_FR_ONLY}|combien\\s+de\\s+calories)$`) },
  { lang: "fr", re: new RegExp(`^${NUTR_FR_ONLY}\\s+${ART_FR}(?<food>.+)$`) },
  { lang: "en", re: new RegExp(`^(?:how\\s+many\\s+)?(?:calories|kcal)(?:\\s+(?:are|is))?\\s+(?:in|for)\\s+${ART_EN}(?<food>.+)$`) },
  { lang: "en", re: new RegExp(`^(?:how\\s+much\\s+)?${NUTR_EN}(?:\\s+(?:are|is))?\\s+in\\s+${ART_EN}(?<food>.+)$`) },
  { lang: "en", re: new RegExp(`^${NUTRITION_EN}\\s+(?:of|for|in)\\s+${ART_EN}(?<food>.+)$`) },
  { lang: "any", re: new RegExp(`^${NUTRITION_EN}\\s+(?<food>.+)$`) },
  { lang: "any", re: new RegExp(`^(?<food>.+?)\\s+(?:calories|calorie|kcal|${NUTRITION_EN})$`) },
  { lang: "any", re: /^(?:calories|calorie|kcal)\s+(?<food>.+)$/ },
];

const STOP = new Set([
  "burn", "burned", "burnt", "burning", "burns", "brule", "brulee", "brulees", "brules", "bruler", "depense", "depensees", "depenser",
  "per", "par", "day", "days", "jour", "jours", "journee", "daily", "week", "semaine", "hour", "heure", "heures", "minute", "minutes",
  "should", "need", "needed", "needs", "eat", "eating", "faut", "manger", "intake", "besoin", "besoins", "journaliers", "quotidien",
  "calculator", "calculate", "calcul", "calculer", "calculateur", "calculatrice", "counter", "compteur", "app", "application", "tracker",
  "deficit", "surplus", "maintenance", "lose", "losing", "perdre", "weight", "poids", "maigrir", "mincir", "regime", "diet", "prise", "masse",
  "workout", "exercise", "running", "run", "walking", "walk", "steps", "pas", "sport", "velo", "course", "courant", "courir", "marche", "marcher",
  "natation", "nager", "swimming", "cycling", "yoga", "sex", "musculation", "muscu", "dormir", "sommeil",
  "my", "mon", "ma", "mes", "i", "je", "how", "combien", "much", "many", "what", "is", "are", "you", "vs", "and", "with", "or",
  "et", "avec", "ou", "contre", "versus",
  "calorie", "calories", "kcal", "nutrition", "definition", "meaning", "chart", "table", "tableau", "list", "liste",
  "facts", "fact", "info", "information", "value", "values", "label", "labels", "count", "counting", "compter",
  "low", "high", "zero", "empty", "vides", "negative", "negatives", "hidden", "best", "food", "foods", "aliment", "aliments",
  "snack", "snacks", "meal", "meals", "repas", "recipe", "recipes", "recette", "recettes", "riche", "riches", "pauvre", "pauvres",
  "base", "reference", "role", "fonction", "utilite", "vegetale", "vegetales", "vegetal", "animale", "animales", "animal",
  "lents", "lent", "rapides", "rapide", "complexes", "complexe", "simples", "simple", "sanguin", "sanguins", "optique", "optiques",
  "whey", "poudre", "powder", "shaker", "supplement", "complement", "complements", "barre", "barres", "humain", "corps",
]);

const NUMBER_WORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, half: 0.5,
  deux: 2, trois: 3, quatre: 4, cinq: 5, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, demi: 0.5, demie: 0.5,
};
const UNITS = {
  g: 1, gr: 1, gramme: 1, grammes: 1, gram: 1, grams: 1, kg: 1000, kilo: 1000, kilos: 1000, kilogramme: 1000, kilogrammes: 1000,
  kilogram: 1000, kilograms: 1000, ml: 1, cl: 10, dl: 100, l: 1000, litre: 1000, litres: 1000, liter: 1000, liters: 1000,
  oz: 28.35, once: 28.35, onces: 28.35, ounce: 28.35, ounces: 28.35, lb: 453.6, lbs: 453.6, pound: 453.6, pounds: 453.6,
};
const QUANTITY = new RegExp(
  `^(?<num>\\d+(?:[.,]\\d+)?|(?:${Object.keys(NUMBER_WORDS).join("|")})\\b)(?:\\s*(?<unit>${Object.keys(UNITS).join("|")})\\b)?\\s*(?:(?:de|of)\\s+|d'\\s*)?(?<rest>.+)$`,
);

const MEASURES = [
  ["glass", "verres?|glass(?:es)?"],
  ["cup", "tasses?|cups?"],
  ["tbsp", "cuilleres?\\s+a\\s+soupe|c\\.?\\s*a\\.?\\s*s\\.?|cas|tablespoons?|tbsp"],
  ["tsp", "cuilleres?\\s+a\\s+cafe|c\\.?\\s*a\\.?\\s*c\\.?|cac|teaspoons?|tsp"],
  ["slice", "tranches?|slices?"],
  ["serving", "parts?|portions?|servings?"],
  ["piece", "morceaux?|pieces?"],
  ["handful", "poignees?|handfuls?"],
  ["container", "pots?|containers?"],
];
const MEASURE = new RegExp(`^(?:${MEASURES.map(([id, re]) => `(?<${id}>${re})`).join("|")})\\s+(?:de\\s+|d'\\s*|of\\s+)?(?<rest>.+)$`);

const MAX_WORDS = 6;
const MAX_COUNT = 24;
const MAX_GRAMS = 5000;
const FOOD_PATTERN = /^\p{L}[\p{L}' -]*$/u;

const _cleanFood = (raw) =>
  String(raw || "")
    .replace(/^(?:(?:an?|the|some|une|un|la|le|les|des|du|de\s+la|de)\s+|de\s+l'\s*|l'\s*)/u, "")
    .trim();

const _measure = (food, count) => {
  const match = food.match(MEASURE);
  if (!match) return { food, quantity: count === 1 ? null : { count } };
  const measure = MEASURES.find(([id]) => match.groups[id])[0];
  const rest = _cleanFood(match.groups.rest);
  return rest ? { food: rest, quantity: { count, measure } } : null;
};

const _quantity = (food) => {
  const match = food.match(QUANTITY);
  if (!match) return _measure(food, 1);
  const num = NUMBER_WORDS[match.groups.num] ?? Number(match.groups.num.replace(",", "."));
  const rest = _cleanFood(match.groups.rest);
  if (!Number.isFinite(num) || num <= 0 || !rest) return null;
  if (match.groups.unit) {
    const grams = Math.round(num * UNITS[match.groups.unit] * 10) / 10;
    return grams >= 1 && grams <= MAX_GRAMS ? { food: rest, quantity: { grams } } : null;
  }
  return num > MAX_COUNT ? null : _measure(rest, num);
};

export const parseQuery = (query, locale = "") => {
  const raw = String(query || "").replace(/\s+/g, " ").trim().replace(/[?!.]+$/u, "").trim();
  const q = fold(raw);
  if (q.length < 4 || q.length > 80) return null;
  for (const { lang, re } of PATTERNS) {
    const match = q.match(re);
    if (!match) continue;
    const amount = _quantity(_cleanFood(match.groups.food));
    if (!amount) return null;
    const food = amount.food;
    const words = food.split(" ").filter(Boolean);
    if (!words.length || words.length > MAX_WORDS || !FOOD_PATTERN.test(food)) return null;
    if (words.some((w) => STOP.has(w.replace(/'/g, "")))) return null;
    const fr = translate(food, raw);
    const french = lang === "fr" || (lang === "any" && (fr.french || /^fr\b/i.test(String(locale))));
    const term = (french ? fr.en : englishTerm(food) || food).trim();
    if (!term) return null;
    const name = french && (lang === "fr" || fr.hits) ? fr.fr : "";
    return { food, term, lang: french ? "fr" : "", name, quantity: amount.quantity };
  }
  return null;
};
