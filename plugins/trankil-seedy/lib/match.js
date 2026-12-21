import { isConfigured } from "./config.js";
import { canRequestTitles } from "./seedy.js";
import { findAlbum, findPerson, findTitle, normalize } from "./library.js";

const MAX_QUERY = 120;
const SEEDY_SUFFIX = /\s+(?:on|in|sur|dans) seedy$/;
const VIDEO = ["Movie", "Series"];
const TITLED = ["Movie", "Series", "Book", "AudioBook"];
const BOOKS = new Set(["Book", "AudioBook"]);
const DECEMBER = 11;

const PHRASES = {
  continue: [
    "continue watching", "keep watching", "resume watching", "seedy continue",
    "continuer a regarder", "continuer le visionnage", "continuer ma serie", "continuer sur seedy", "seedy continuer",
    "reprendre la lecture", "reprendre le visionnage", "reprendre ma serie", "reprendre mes series", "reprendre mon film",
    "reprendre ou jen etais", "reprendre sur seedy", "reprendre seedy", "seedy reprendre", "en cours de visionnage",
    "mes series en cours", "mes films en cours",
  ],
  requests: [
    "my requests", "my seerr requests", "seedy requests",
    "mes demandes", "mes requetes", "mes demandes seedy", "mes demandes seerr", "demandes seedy", "seedy demandes", "mes requetes seerr",
  ],
  watchlist: [
    "my watchlist", "seedy watchlist",
    "ma watchlist", "ma liste", "ma liste seedy", "seedy ma liste", "ma liste a regarder", "a regarder plus tard", "mes favoris seedy",
  ],
  latest: [
    "new on seedy", "whats new on seedy", "recently added", "seedy new", "seedy latest",
    "nouveautes seedy", "nouveautes sur seedy", "nouveau sur seedy", "quoi de neuf sur seedy", "quoi de neuf seedy", "ajouts recents",
    "derniers ajouts", "ajoutes recemment", "ajoute recemment",
  ],
  status: [
    "seedy status", "seedy server", "seedy server status", "is seedy down", "is seedy up",
    "statut seedy", "seedy statut", "statut du serveur seedy", "etat seedy", "etat du serveur seedy", "serveur seedy",
    "seedy en panne", "seedy est il en panne", "est ce que seedy marche", "seedy marche",
  ],
  wrapped: [
    "seedy wrapped", "my seedy wrapped", "seedy recap", "my year on seedy",
    "mon annee seedy", "mon annee sur seedy", "mon annee avec seedy", "seedy bilan", "bilan seedy", "mon bilan seedy",
    "recap seedy", "bilan de lannee seedy", "mon annee en series",
  ],
};

// The English phrases of each list; every other phrase is French, and the card answers in French for it.
const ENGLISH = new Set([
  "continue watching", "keep watching", "resume watching", "seedy continue",
  "my requests", "my seerr requests", "seedy requests",
  "my watchlist", "seedy watchlist",
  "new on seedy", "whats new on seedy", "recently added", "seedy new", "seedy latest",
  "seedy status", "seedy server", "seedy server status", "is seedy down", "is seedy up",
  "seedy wrapped", "my seedy wrapped", "seedy recap", "my year on seedy",
]);

const FIXED = new Map(Object.entries(PHRASES).flatMap(([view, list]) => list.map((p) => [p, view])));

const FRENCH_WORDS = /(?:^| )(?:prochain|episode suivant|la suite|comme|similaires?|semblables?|meme genre|meme style|si jai aime|demander|dautres)(?: |$)/;
const ENGLISH_WORDS = /(?:^| )(?:next episode|next ep|up next|whats next|like|similar to|request)(?: |$)/;

const _phraseLang = (q) => {
  const phrase = FIXED.has(q) ? q : q.replace(SEEDY_SUFFIX, "");
  return ENGLISH.has(phrase) ? "en" : "fr";
};

const _titleLang = (q) => (FRENCH_WORDS.test(q) ? "fr" : ENGLISH_WORDS.test(q) ? "en" : "");

const NEXT = [
  /^(?:the |le |l)?(?:next episode|next ep|prochain episode|prochain ep|episode suivant)(?: of| for| de| du| des| d)? (.+)$/,
  /^(.+?) (?:next episode|next ep|up next|whats next|prochain episode|prochain ep|episode suivant|la suite)$/,
];

const SIMILAR = [
  /^(?:something|anything|movies|films|shows|series|more) like (.+)$/,
  /^similar to (.+)$/,
  /^(?:des films|des series|films|series|quelque chose|un film|une serie|dautres films|dautres series|plus de films) comme (.+)$/,
  /^(?:similaire|similaires|semblable|semblables) a (.+)$/,
  /^dans le (?:meme genre|meme style|style) que (.+)$/,
  /^si jai aime (.+)$/,
];

const REQUEST = /^(?:request|seerr|demander) (.+)$/;
const WITH_YEAR = /^(.+) ((?:19|20)\d\d)$/;
const NOT_A_TITLE = new Set([
  "best", "top", "calendar", "calendrier", "schedule", "tax", "taxes", "impots", "election", "elections", "olympics",
  "results", "resultats", "price", "prices", "prix", "news", "holidays", "vacances", "iphone", "ipad", "windows",
  "version", "update", "budget", "salary", "salaire", "weather", "meteo", "events", "festival", "league", "nfl", "nba",
  "f1", "ranking", "classement", "list", "liste", "review", "reviews", "release", "sortie", "jours", "feries", "cup",
  "coupe", "census", "season", "saison", "tournament", "draft", "playoffs", "championship", "ballon", "budget",
]);

const _plausibleYear = (year, now) => year >= 1900 && year <= now.getFullYear() + 3;

const _titleWords = (title) => {
  const words = title.split(" ");
  return words.length <= 8 && !words.some((w) => NOT_A_TITLE.has(w) || /^\d+$/.test(w));
};

const _viewFor = (entry) => (BOOKS.has(entry.type) ? "book" : "title");

const _fixed = (q) => FIXED.get(q) || FIXED.get(q.replace(SEEDY_SUFFIX, "")) || null;

const _routeTitles = (q, now) => {
  for (const re of NEXT) {
    const m = q.match(re);
    const item = m && findTitle(m[1], { types: ["Series"] });
    if (item) return { view: "next", item };
  }

  for (const re of SIMILAR) {
    const m = q.match(re);
    const item = m && findTitle(m[1], { types: VIDEO });
    if (item) return { view: "similar", item };
  }

  const album = findAlbum(q);
  if (album) return { view: "album", item: album };

  const dated = q.match(WITH_YEAR);
  const year = dated ? Number(dated[2]) : null;
  if (dated && _plausibleYear(year, now)) {
    const item = findTitle(dated[1], { types: TITLED, year });
    if (item) return { view: _viewFor(item), item };
  }

  const item = findTitle(q, { types: TITLED });
  if (item) return { view: _viewFor(item), item };

  if (!canRequestTitles()) return null;
  const asked = q.match(REQUEST);
  if (asked) {
    const inner = asked[1].match(WITH_YEAR);
    const innerYear = inner ? Number(inner[2]) : null;
    const withYear = inner && _plausibleYear(innerYear, now);
    return { view: "request", title: withYear ? inner[1] : asked[1], year: withYear ? innerYear : null };
  }
  if (dated && _plausibleYear(year, now) && _titleWords(dated[1])) return { view: "request", title: dated[1], year };
  return null;
};

export const routeQuery = (query, { now = new Date() } = {}) => {
  if (!isConfigured()) return null;
  const q = normalize(query);
  if (!q || q.length > MAX_QUERY) return null;

  const fixed = _fixed(q);
  if (fixed) return fixed === "wrapped" && now.getMonth() !== DECEMBER ? null : { view: fixed, lang: _phraseLang(q) };
  const routed = _routeTitles(q.replace(SEEDY_SUFFIX, ""), now);
  return routed ? { ...routed, lang: _titleLang(q) } : null;
};

export const routePerson = (query) => {
  if (!isConfigured()) return null;
  const q = normalize(query);
  if (!q || q.length > MAX_QUERY) return null;
  return findPerson(q);
};
