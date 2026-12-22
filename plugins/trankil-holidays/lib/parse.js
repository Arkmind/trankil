import { fold } from "../_kit/kit.js";
import { countryCode, regionCode } from "./countries.js";

export const MIN_YEAR = 1975;
export const MAX_YEAR = 2075;

const KEYWORD = "(?:(?<kind>public|bank|national|federal|official|legal|statutory)\\s+holidays?|(?<bare>holidays)|(?<fr>jours?\\s+feries?|feries))";
const LEADING = new RegExp(`^${KEYWORD}(?:\\s+(?<rest>.+))?$`);
const TRAILING = new RegExp(`^(?<rest>.+?)\\s+${KEYWORD}(?:\\s+(?<year>\\d{4}))?$`);
const PREFIX = /^(?:(?:the\s+)?list\s+of|(?:la\s+)?liste(?:\s+des)?|(?:le\s+)?calendrier(?:\s+des)?|calendar\s+of|when\s+are(?:\s+the)?|what\s+are\s+the|(?:quels|quelles)\s+sont\s+les|quand\s+sont\s+les|c'est\s+quand\s+les|(?:les\s+)?dates\s+des|tous\s+les|les)\s+/;
const NEXT_FR = /^(?:(?:quel\s+est|quand\s+est|c'est\s+quand|quand\s+tombe|c'est\s+quoi)\s+)?(?:le\s+)?prochain\s+(?:jour\s+)?ferie(?:\s+(?<rest>.+))?$/;
const NEXT_EN = /^(?:(?:when\s+is|what\s+is|what's)\s+)?(?:the\s+)?next\s+(?:public|bank|national|federal)\s+holiday(?:\s+(?<rest>.+))?$/;
const FILLERS = new Set(["in", "for", "of", "en", "au", "aux", "a", "de", "du", "des", "d'", "d", "pour", "the", "la", "le", "les", "l'", "l", "list", "liste", "calendar", "calendrier", "dates", "cette", "annee", "this", "year", "this year", "ce", "an", "janvier", "fevrier",
  "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre", "january", "february",
  "march", "april", "may", "june", "july", "august", "september", "october", "november", "december", "mois"]);
const FRENCH_WORDS = new Set(["en", "au", "aux", "a", "de", "du", "des", "d'", "pour", "la", "le", "les", "l'", "liste", "calendrier", "cette", "annee", "prochaine"]);

const _trim = (words) => {
  let from = 0;
  let to = words.length;
  while (from < to && FILLERS.has(words[from])) from++;
  while (to > from && FILLERS.has(words[to - 1])) to--;
  return words.slice(from, to);
};

const _year = (raw) => {
  const year = Number(raw);
  return Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR ? year : null;
};

const _rest = (text, thisYear) => {
  const nextYear = /\b(?:l'annee\s+prochaine|annee\s+prochaine)\b/;
  const shifted = nextYear.test(text) ? text.replace(nextYear, String(thisYear + 1)) : text;
  const all = shifted.replace(/([ld])'/g, "$1' ").split(" ").filter(Boolean);
  const french = all.some((w) => FRENCH_WORDS.has(w));
  let year = null;
  const kept = [];
  for (const word of all) {
    if (/^\d{4}$/.test(word)) {
      if (year !== null) return null;
      year = _year(word);
      if (year === null) return null;
    } else kept.push(word);
  }
  const place = kept.filter((w) => !FILLERS.has(w)).join(" ");
  if (!place) return { country: null, year, french };
  const phrase = _trim(kept).join(" ").replace(/([ld])' /g, "$1'");
  const country = countryCode(phrase) || countryCode(place);
  const region = regionCode(phrase) || regionCode(place);
  return country ? { country, region, year, french } : null;
};

const _done = ({ country, region, year, french }, { next = false, fr = false } = {}) => ({
  country,
  ...(region ? { region } : {}),
  year,
  next,
  lang: fr || french ? "fr" : "",
});

export const parseQuery = (query, now = new Date()) => {
  const text = fold(query).replace(/\s*[?!.]+$/, "").trim().replace(PREFIX, "");
  if (!text || text.length > 60) return null;
  const thisYear = now.getUTCFullYear();
  const next = text.match(NEXT_FR) || text.match(NEXT_EN);
  if (next) {
    const parsed = _rest(next.groups.rest || "", thisYear);
    return parsed && parsed.year === null ? _done(parsed, { next: true, fr: NEXT_FR.test(text) }) : null;
  }
  const leading = text.match(LEADING);
  if (leading) {
    const parsed = _rest(leading.groups.rest || "", thisYear);
    if (!parsed) return null;
    if (leading.groups.bare && parsed.year === null) return null;
    return _done(parsed, { fr: Boolean(leading.groups.fr) });
  }
  const trailing = text.match(TRAILING);
  if (trailing) {
    const parsed = _rest(trailing.groups.rest, thisYear);
    if (!parsed?.country || (parsed.year !== null && trailing.groups.year)) return null;
    const year = trailing.groups.year ? _year(trailing.groups.year) : parsed.year;
    if (trailing.groups.year && year === null) return null;
    if (trailing.groups.bare && year === null) return null;
    return _done({ ...parsed, year }, { fr: Boolean(trailing.groups.fr) });
  }
  return null;
};
