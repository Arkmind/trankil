import { fetchJson, fold } from "../_kit/kit.js";

export { fold };

const GEO_API = "https://geocoding-api.open-meteo.com/v1/search";
const USABLE = /^(?:PPL|PCLI)/;
const MAX_PLACE_LENGTH = 60;
const MAX_PLACE_WORDS = 5;
const PLACE_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M}\s'’.,-]*$/u;
const LANG_PATTERN = /^[a-z]{2}$/;
const STRICT_MIN_POPULATION = 1000;
const HOME_COUNTRIES = { fr: ["FR"] };
const HOME_MIN_POPULATION = 5000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const PREPOSITIONS = ["in", "at", "for", "near", "à", "a", "au", "aux", "en", "de", "du", "des", "d'", "pour", "sur", "dans", "vers"];

const FRENCH_PREPOSITIONS = new Set(["a", "au", "aux", "en", "de", "du", "des", "d'", "pour", "sur", "dans", "vers"]);
const WEAK_PREPOSITIONS = new Set(["a", "au", "aux", "en", "sur", "in", "at"]);
const TRAILING_PREPOSITION = /\s+(?:a|au|aux|en|de|du|des|pour|sur|dans|in|at|for|on|of)$/;

const LEAD_FILLERS = new Set([
  "la", "le", "les", "l'", "the", "quel", "quelle", "quels", "quelles", "est", "sont", "sera", "c'est", "c'", "quoi",
  "c", "donne", "dis", "montre", "donne-moi", "dis-moi", "montre-moi", "moi", "je", "veux", "voudrais", "et", "alors",
  "what's", "whats", "what", "is", "how's", "hows", "how", "show", "me", "tell", "check", "and",
]);

const FRENCH_FILLERS = new Set([
  "la", "le", "les", "l'", "quel", "quelle", "quels", "quelles", "est", "sont", "sera", "c'est", "c'", "quoi", "c",
  "donne", "dis", "montre", "donne-moi", "dis-moi", "montre-moi", "moi", "je", "veux", "voudrais", "et", "alors",
]);

const FRENCH_DAY_WORD = /(?:^|[\s'-])(?:aujourd'?hui|auj|demain|apres|hier|soir|matin|midi|nuit|ce|cet|cette|semaine|jours?|prochaine?s?|maintenant|moment|actuellement|suite|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|dans|d'ici|janvier|fevrier|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|janv|fevr|avr|juil|le|du|de|pour|sur)(?=$|[\s'-])/;

const MONTHS = {
  janvier: 1, janv: 1, fevrier: 2, fevr: 2, fev: 2, mars: 3, avril: 4, avr: 4, mai: 5, juin: 6, juillet: 7, juil: 7,
  aout: 8, septembre: 9, sept: 9, octobre: 10, oct: 10, novembre: 11, nov: 11, decembre: 12, dec: 12,
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4, may: 5, june: 6, jun: 6, july: 7,
  jul: 7, august: 8, aug: 8, september: 9, sep: 9, october: 10, november: 11, december: 12,
};

const WEEKDAYS = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
  dimanche: 0, lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6,
};

const MONTH_WORDS = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");
const WEEKDAY_WORDS = Object.keys(WEEKDAYS).join("|");
const DATE_DAY_FIRST = `(?:(?:le|on|the|ce)\\s+)?(?:(?:${WEEKDAY_WORDS})\\s+)?(?:le\\s+|the\\s+)?(?<d1>\\d{1,2})(?:er|st|nd|rd|th)?\\s+(?:of\\s+)?(?<m1>${MONTH_WORDS})\\.?(?:\\s+(?<y1>\\d{4}))?`;
const DATE_MONTH_FIRST = `(?:on\\s+)?(?:(?:${WEEKDAY_WORDS}),?\\s+)?(?<m2>${MONTH_WORDS})\\.?\\s+(?<d2>\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(?<y2>\\d{4}))?`;
const IN_DAYS = "(?:dans|d'ici|in)\\s+(?<n>\\d{1,2})\\s+(?:jours?|days?)";
const SPAN = "(?<span>(?:sur\\s+|a\\s+|les\\s+|the\\s+next\\s+|next\\s+)?\\d{1,2}\\s+(?:prochains\\s+)?(?:jours|days))";
const DYNAMIC = `(?:${IN_DAYS}|${SPAN}|${DATE_DAY_FIRST}|${DATE_MONTH_FIRST})`;
const DYNAMIC_HEAD = new RegExp(`^${DYNAMIC}(?:\\s+(?<rest>.+))?$`);
const DYNAMIC_TAIL = new RegExp(`^(?:(?<rest>.+?)\\s+)??${DYNAMIC}$`);

const _phrases = () => {
  const list = [
    ["today", "today"], ["tonight", "today"], ["this evening", "today"], ["this morning", "today"],
    ["this afternoon", "today"], ["right now", "now"], ["now", "now"], ["currently", "now"],
    ["aujourd'hui", "today"], ["aujourdhui", "today"], ["d'aujourd'hui", "today"], ["du jour", "today"],
    ["ce soir", "today"], ["ce matin", "today"], ["ce midi", "today"], ["cet apres-midi", "today"],
    ["cet apres midi", "today"], ["cette apres-midi", "today"], ["cette nuit", "today"], ["maintenant", "now"],
    ["en ce moment", "now"], ["actuellement", "now"], ["tout de suite", "now"], ["dehors", "now"], ["outside", "now"],
    ["tomorrow", "tomorrow"], ["tomorrow morning", "tomorrow"], ["tomorrow afternoon", "tomorrow"],
    ["tomorrow evening", "tomorrow"], ["tomorrow night", "tomorrow"], ["demain", "tomorrow"],
    ["demain matin", "tomorrow"], ["demain midi", "tomorrow"], ["demain soir", "tomorrow"],
    ["demain apres-midi", "tomorrow"], ["demain apres midi", "tomorrow"], ["de demain", "tomorrow"],
    ["day after tomorrow", "after"], ["the day after tomorrow", "after"], ["apres-demain", "after"],
    ["apres demain", "after"], ["d'apres-demain", "after"], ["yesterday", "yesterday"], ["hier", "yesterday"],
    ["hier soir", "yesterday"], ["hier matin", "yesterday"],
    ["this weekend", "weekend"], ["the weekend", "weekend"], ["weekend", "weekend"], ["ce week-end", "weekend"],
    ["ce weekend", "weekend"], ["ce week end", "weekend"], ["ce we", "weekend"], ["le week-end", "weekend"],
    ["le weekend", "weekend"], ["du week-end", "weekend"], ["du weekend", "weekend"], ["week-end", "weekend"],
    ["week end", "weekend"],
    ["this week", "week"], ["next 7 days", "week"], ["the next 7 days", "week"], ["7 days", "week"],
    ["cette semaine", "week"], ["la semaine", "week"], ["de la semaine", "week"], ["7 jours", "week"],
    ["sur 7 jours", "week"], ["a 7 jours", "week"], ["les 7 prochains jours", "week"], ["7 prochains jours", "week"],
    ["prochains jours", "week"], ["les prochains jours", "week"], ["next few days", "week"],
  ];
  for (const [name, n] of Object.entries(WEEKDAYS)) {
    const code = `wd${n}`;
    if (name.endsWith("day")) list.push([name, code], [`on ${name}`, code], [`next ${name}`, code], [`this ${name}`, code]);
    else {
      list.push([name, code], [`ce ${name}`, code], [`${name} prochain`, code]);
      for (const part of ["matin", "soir", "midi", "apres-midi"]) list.push([`${name} ${part}`, code], [`ce ${name} ${part}`, code]);
    }
  }
  return list;
};

const COMMON_DAYS = _phrases();

// The shared day phrases a widget understands, mapped to its own codes ({ tomorrow: "tomorrow", now: "now" ... }),
// longest first so "demain matin" wins over "demain".
export const dayPhrases = (codes) =>
  COMMON_DAYS.filter(([, code]) => codes[code.startsWith("wd") ? "weekday" : code])
    .map(([phrase, code]) => [phrase, code.startsWith("wd") ? code : codes[code]])
    .sort((a, b) => b[0].length - a[0].length);

export const cleanPlace = (raw) => {
  const place = String(raw ?? "").replace(/\s+/g, " ").replace(/^[\s,]+|[\s,?!.]+$/g, "").trim();
  if (!place || place.length > MAX_PLACE_LENGTH || !PLACE_PATTERN.test(place)) return "";
  if (place.split(/[\s,]+/).length > MAX_PLACE_WORDS) return "";
  return place;
};

const _strip = (raw) => {
  let text = ` ${String(raw ?? "").trim()} `;
  const preps = [];
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of PREPOSITIONS) {
      const head = p.endsWith("'") ? ` ${p}` : ` ${p} `;
      if (text.toLowerCase().startsWith(head)) {
        text = ` ${text.slice(head.length).trimStart()}`;
        preps.push(fold(p));
        changed = true;
      }
    }
  }
  return { text: text.trim(), preps };
};

export const stripPrepositions = (raw) => _strip(raw).text;

export const geoLang = (locale) => {
  const lang = String(locale || "en").slice(0, 2).toLowerCase();
  return LANG_PATTERN.test(lang) ? lang : "en";
};

const REGIONS = {
  bretagne: "Rennes", brittany: "Rennes", normandie: "Rouen", normandy: "Rouen", alsace: "Strasbourg",
  lorraine: "Nancy", provence: "Aix-en-Provence", "cote d'azur": "Nice", "french riviera": "Nice", corse: "Ajaccio",
  corsica: "Ajaccio", "pays basque": "Bayonne", "cote basque": "Biarritz", bourgogne: "Dijon", burgundy: "Dijon",
  "ile-de-france": "Paris", "ile de france": "Paris", auvergne: "Clermont-Ferrand", savoie: "Chambéry",
  "haute-savoie": "Annecy", "haute savoie": "Annecy", vendee: "La Roche-sur-Yon", dordogne: "Périgueux",
  perigord: "Périgueux", camargue: "Arles", ardeche: "Aubenas", "cote d'opale": "Boulogne-sur-Mer",
  occitanie: "Toulouse", aquitaine: "Bordeaux", "nouvelle-aquitaine": "Bordeaux", picardie: "Amiens",
  champagne: "Reims", "franche-comte": "Besançon", "franche comte": "Besançon", limousin: "Limoges",
  "val de loire": "Tours", "vallee de la loire": "Tours", "loire valley": "Tours", languedoc: "Montpellier",
  roussillon: "Perpignan", "pays de la loire": "Nantes", "hauts-de-france": "Lille", "hauts de france": "Lille",
  "grand est": "Strasbourg", "centre-val de loire": "Orléans", "auvergne-rhone-alpes": "Lyon",
  "provence-alpes-cote d'azur": "Marseille", paca: "Marseille", martinique: "Fort-de-France, MQ",
  guadeloupe: "Pointe-à-Pitre, GP", "la reunion": "Saint-Denis, RE", reunion: "Saint-Denis, RE",
  guyane: "Cayenne, GF", "french guiana": "Cayenne, GF", mayotte: "Mamoudzou, YT", "nouvelle-caledonie": "Nouméa, NC",
  "nouvelle caledonie": "Nouméa, NC", tahiti: "Papeete, PF", wallonie: "Namur", flandre: "Gand",
};

const _usable = (r) => USABLE.test(r?.feature_code || "") && Number.isFinite(r?.latitude) && Number.isFinite(r?.longitude);

const _pick = (results, { country = "", strict = false, home = [] } = {}) => {
  let list = results.filter(_usable);
  if (country) {
    const want = fold(country);
    list = list.filter((r) => [r.country_code, r.country, r.admin1].some((v) => v && fold(v) === want));
  }
  const local = !country && list.find((r) => home.includes(r.country_code) && Number(r.population) >= HOME_MIN_POPULATION);
  if (local) return local;
  if (strict) return list.find((r) => Number(r.population) >= STRICT_MIN_POPULATION) || null;
  return list.find((r) => Number(r.population) > 0) || list[0] || null;
};

const _toPlace = (r) => ({
  name: String(r.name || ""),
  admin1: String(r.admin1 || ""),
  country: String(r.country || ""),
  countryCode: String(r.country_code || ""),
  lat: Number(r.latitude),
  lon: Number(r.longitude),
  tz: String(r.timezone || "UTC"),
});

const _search = async (context, name, lang) => {
  const url = `${GEO_API}?name=${encodeURIComponent(name)}&count=10&language=${lang}&format=json`;
  const data = await fetchJson(context, url);
  return Array.isArray(data?.results) ? data.results : [];
};

export const geocode = async (context, raw, { lang = "en", strict = false, cache = null } = {}) => {
  const asked = cleanPlace(raw);
  if (!asked) return null;
  const key = `${lang}:${strict ? 1 : 0}:${fold(asked)}`;
  const hit = await cache?.get(key);
  if (hit?.name) return hit;
  const name = REGIONS[fold(asked)] || asked;
  const [head, ...rest] = name.split(",").map((s) => s.trim()).filter(Boolean);
  let found = null;
  if (rest.length) {
    found = _pick(await _search(context, head, lang), { country: rest.join(" "), strict: false });
  } else {
    found = _pick(await _search(context, name, lang), { strict: strict && name === asked, home: HOME_COUNTRIES[lang] || [] });
    const words = name.split(" ");
    if (!found && words.length > 1) {
      const country = words.pop();
      found = _pick(await _search(context, words.join(" "), lang), { country, strict: false });
    }
  }
  if (!found) return null;
  const place = _toPlace(found);
  await cache?.set(key, place);
  return place;
};

const INSTANCE_GEO_API = "https://ipinfo.io/json";
const OFF_WORDS = new Set(["off", "none", "no", "non", "aucun", "aucune"]);

export const AUTO_PLACE = "__instance__";

export const locationSetting = (raw) => {
  const value = String(raw ?? "").trim();
  if (OFF_WORDS.has(value.toLowerCase())) return "";
  return value || AUTO_PLACE;
};

const _countryName = (code, lang) => {
  try {
    return new Intl.DisplayNames([lang], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
};

export const instancePlace = async (context, { lang = "en", cache = null } = {}) => {
  const key = `instance:${lang}:${new Date().toISOString().slice(0, 10)}`;
  const hit = await cache?.get(key);
  if (hit?.name) return hit;
  const data = await fetchJson(context, INSTANCE_GEO_API, { headers: { Accept: "application/json" } });
  const [lat, lon] = String(data?.loc ?? "").split(",").map(Number);
  const code = /^[A-Z]{2}$/.test(String(data?.country ?? "")) ? data.country : "";
  if (!data?.city || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const place = {
    name: String(data.city),
    admin1: String(data.region || ""),
    country: code ? _countryName(code, lang) : "",
    countryCode: code,
    lat,
    lon,
    tz: String(data.timezone || "UTC"),
  };
  await cache?.set(key, place);
  return place;
};

export const resolvePlace = (context, parsed, location, { lang = "en", cache = null } = {}) =>
  parsed.place || location !== AUTO_PLACE
    ? geocode(context, parsed.place || location, { lang, strict: parsed.place ? parsed.strict : false, cache })
    : instancePlace(context, { lang, cache });

export const COMMON_NOT_A_PLACE = [
  "app", "apps", "application", "map", "maps", "carte", "cartes", "widget", "api", "icon", "icons", "news", "live",
  "data", "history", "historique", "definition", "meaning", "signification", "vs", "versus", "game", "games", "jeu",
  "wallpaper", "the", "lyrics", "paroles", "song", "chanson", "code", "python", "javascript", "github", "online",
  "gratuit", "free", "best", "meilleur", "meilleure", "site", "sites", "website", "photo", "photos", "image",
  "images", "picture", "pictures", "drawing", "dessin", "color", "colour", "couleur", "emoji", "gif", "png", "svg",
  "chart", "graph", "report", "rapport", "today", "tomorrow", "aujourd'hui", "demain", "fond", "ecran", "tableau",
  "poster", "affiche", "citation", "citations", "proverbe", "poeme", "poesie", "livre", "film", "serie", "musique",
  "music", "album", "dictee", "exercice", "exercices", "anglais", "english", "traduction", "translate",
  "translation", "synonyme", "synonym", "conjugaison", "verbe", "expression", "wikipedia", "wiki", "pdf", "ligne",
  "telechargement", "download", "logiciel", "software", "enfant", "enfants", "maternelle", "lycee", "symbole",
];

export const COMMON_NOT_ALONE = ["france", "uk", "usa", "us", "europe", "world", "monde", "suisse", "belgique", "canada"];

const _dynamic = (text) => {
  for (const re of [DYNAMIC_HEAD, DYNAMIC_TAIL]) {
    const g = text.match(re)?.groups;
    if (!g) continue;
    const rest = (g.rest || "").trim();
    const phrase = (rest ? (re === DYNAMIC_HEAD ? text.slice(0, -rest.length) : text.slice(rest.length)) : text).trim();
    if (g.n !== undefined) return { day: `in${Number(g.n)}`, rest, phrase };
    if (g.span !== undefined) return { day: "week", rest, phrase };
    const d = Number(g.d1 ?? g.d2);
    const m = MONTHS[g.m1 ?? g.m2];
    const y = g.y1 ?? g.y2 ?? "";
    const check = new Date(Date.UTC(Number(y || 2000), m - 1, d));
    if (!m || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) continue;
    return { day: `d${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`, rest, phrase };
  }
  return null;
};

const _day = (text, days, dates) => {
  const dynamic = dates ? _dynamic(text) : null;
  if (dynamic) return dynamic;
  for (const [word, day] of days) {
    if (text === word) return { day, rest: "", phrase: word };
    if (text.startsWith(`${word} `)) return { day, rest: text.slice(word.length + 1), phrase: word };
    if (text.endsWith(` ${word}`)) return { day, rest: text.slice(0, -word.length - 1), phrase: word };
  }
  return { day: "", rest: text, phrase: "" };
};

const _notAPlace = (place, notAPlace, notAlone) =>
  notAlone.has(place) || notAPlace.has(place) || place.split(/[\s,'-]+/).some((w) => notAPlace.has(w));

const _place = (text, notAPlace, notAlone) => {
  const { text: stripped, preps } = _strip(text);
  const place = cleanPlace(stripped);
  if (!place || _notAPlace(place, notAPlace, notAlone)) return null;
  return { place, strict: stripped === text.trim(), preps };
};

const _words = (text) => text.replace(/\b([lcd])'/g, "$1' ").split(" ").filter(Boolean);

const _section = (text, { days, dates, notAPlace, notAlone }) => {
  let rest = String(text || "").trim();
  const out = { day: "", phrase: "", place: "", strict: false, preps: [], dayPreps: [] };
  if (!rest) return out;
  let found = _day(rest, days, dates);
  if (!found.day) {
    const bare = _strip(rest);
    const again = bare.text !== rest ? _day(bare.text, days, dates) : found;
    if (again.day && bare.text.startsWith(again.phrase)) {
      found = again;
      out.dayPreps = bare.preps;
    }
  }
  if (found.day) {
    out.day = found.day;
    out.phrase = found.phrase;
    rest = found.rest.replace(TRAILING_PREPOSITION, "").trim();
  }
  if (!stripPrepositions(rest)) return out;
  const place = _place(rest, notAPlace, notAlone);
  return place ? { ...out, ...place } : null;
};

const _french = (section) =>
  section.preps.some((p) => FRENCH_PREPOSITIONS.has(p)) ||
  section.dayPreps.some((p) => FRENCH_PREPOSITIONS.has(p)) ||
  (Boolean(section.phrase) && FRENCH_DAY_WORD.test(section.phrase));

// keyword: regex source of the request words; french: which of them are French wording. weak: keywords too common
// to stand alone ("temps", "pollen"): they need a day or a place, never a place brought by "de", and a bare place
// only with weakBare or a day.
export const placeQuery = (query, {
  keyword,
  placeFirst = null,
  days = [],
  dates = false,
  notAPlace = new Set(),
  notAlone = new Set(),
  french = null,
  weak = null,
  weakBare = false,
  maxLength = 90,
}) => {
  const text = fold(query).replace(/[?!.]+$/, "").replace(/\s*[?!]\s*/g, " ").trim();
  if (!text || text.length > maxLength) return null;
  const match = text.match(new RegExp(`^(?:(?<pre>.+?)\\s+)??(?<kw>${keyword})(?:\\s+(?<post>.+?))?$`));
  if (!match) return null;
  const { kw, post = "" } = match.groups;
  let pre = match.groups.pre || "";
  let filler = false;
  if (pre && _words(pre).every((w) => LEAD_FILLERS.has(w))) {
    filler = _words(pre).some((w) => FRENCH_FILLERS.has(w));
    pre = "";
  }
  const opts = { days, dates, notAPlace, notAlone };
  const before = _section(pre, opts);
  const after = _section(post, opts);
  if (!before || !after) return null;
  if (before.place && after.place) return null;
  if (before.place && !(placeFirst && placeFirst.test(kw))) return null;
  if (before.day && after.day && before.day !== after.day) return null;
  const from = before.place ? before : after;
  const day = before.day || after.day || "";
  if (weak && weak.test(kw)) {
    if (!from.place && !day) return null;
    if (from.place && from.preps.some((p) => !WEAK_PREPOSITIONS.has(p))) return null;
    if (from.place && !from.preps.length && !weakBare && !day) return null;
  }
  const lang = filler || (french && french.test(kw)) || _french(before) || _french(after) ? "fr" : "";
  return { kw, place: from.place || "", strict: Boolean(before.place) || Boolean(from.strict), day, lang };
};

const _between = (from, to) => Math.round((Date.UTC(to.y, to.m - 1, to.d) - Date.UTC(from.y, from.m - 1, from.d)) / DAY_MS);

// Days from today ({ y, m, d }, the place's own date) to a parsed day code; a date without a year is the next one.
export const daysAhead = (day, today) => {
  const weekday = new Date(Date.UTC(today.y, today.m - 1, today.d)).getUTCDay();
  if (!day || day === "today" || day === "now" || day === "week") return 0;
  if (day === "tomorrow") return 1;
  if (day === "after") return 2;
  if (day === "yesterday") return -1;
  if (day === "weekend") return weekday === 0 ? 0 : 6 - weekday;
  if (day.startsWith("wd")) return (Number(day.slice(2)) - weekday + 7) % 7;
  if (day.startsWith("in")) return Number(day.slice(2));
  const date = day.match(/^d(\d{4})?-(\d{2})-(\d{2})$/);
  if (!date) return 0;
  const [m, d] = [Number(date[2]), Number(date[3])];
  if (date[1]) return _between(today, { y: Number(date[1]), m, d });
  const ahead = _between(today, { y: today.y, m, d });
  return ahead >= 0 ? ahead : _between(today, { y: today.y + 1, m, d });
};
