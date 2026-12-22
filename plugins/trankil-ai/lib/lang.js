import { fold } from "../_kit/kit.js";

const FRENCH_STRONG = new Set([
  "les", "une", "des", "du", "aux", "et", "est", "sont", "quel", "quelle", "quels", "quelles", "comment", "pourquoi",
  "quand", "combien", "qui", "que", "quoi", "avec", "sans", "pour", "dans", "chez", "entre", "mes", "tes", "ses", "notre",
  "votre", "vos", "nos", "leur", "leurs", "cette", "ces", "il", "elle", "ils", "elles", "je", "tu", "nous", "vous", "pas",
  "tres", "faire", "meilleur", "meilleure", "meilleurs", "meilleures", "recette", "lequel", "laquelle", "lesquels",
  "depuis", "pendant", "apres", "selon", "aujourd", "demain", "hier", "serie", "quelqu", "ou", "meteo", "heure",
  "jour", "jours", "ferie", "feries", "prochain", "prochaine", "prochains", "horaire", "horaires", "semaine", "soir",
  "matin", "temps", "pluie", "neige", "acteur", "acteurs", "actrice", "actrices", "realisateur", "chanson", "chansons",
  "livres", "saison", "sortie", "annonce", "taux", "gare", "trajet", "itineraire", "colis", "suivi", "traduction",
  "traduire", "synonyme", "decalage", "fuseau", "voiture", "anniversaire",
]);

const FRENCH_WEAK = new Set(["le", "la", "de", "un", "en", "ce", "cet", "sur", "par", "au", "mon", "ton", "son", "prix", "avant"]);

const ENGLISH = new Set([
  "the", "an", "of", "and", "is", "are", "was", "were", "what", "which", "who", "whom", "how", "why", "when", "where",
  "with", "without", "for", "from", "by", "my", "your", "our", "their", "best", "does", "do", "did", "can", "should",
  "near", "i", "it", "its", "this", "that", "these", "those", "movies", "movie", "show", "shows", "recipe", "price",
  "today", "tomorrow", "yesterday", "about", "between", "after", "before", "during", "into", "vs", "versus", "than",
]);

const CONTRACTION = /(?:^|[^a-z])(?:c|qu|l|d|j|n|s|m|t|jusqu|lorsqu|puisqu)'[a-z]/g;
const FRENCH_LETTERS = /[àâçèêëîïôûùœ]/i;

export const queryLang = (query) => {
  const raw = String(query ?? "");
  const folded = fold(raw);
  const words = new Set(folded.split(/[^a-z0-9]+/).filter(Boolean));
  let fr = 2 * (folded.match(CONTRACTION)?.length ?? 0);
  let en = 0;
  for (const word of words) {
    if (FRENCH_STRONG.has(word)) fr += 2;
    else if (FRENCH_WEAK.has(word)) fr += 1;
    if (ENGLISH.has(word)) en += 1;
  }
  if (fr >= 2 && fr > 2 * en) return "fr";
  if (en > 0 && en >= fr) return "en";
  if (!fr && !en && FRENCH_LETTERS.test(raw)) return "fr";
  return "";
};

export const languageName = (code) => {
  const base = String(code || "").toLowerCase().split("-")[0];
  if (!/^[a-z]{2,3}$/.test(base)) return "";
  try {
    const name = new Intl.DisplayNames(["en"], { type: "language", fallback: "none" }).of(base);
    return name && name.toLowerCase() !== base ? name : "";
  } catch {
    return "";
  }
};
