import { fold } from "../_kit/kit.js";

export const MAX_QUERY = 200;
const MODES = new Set(["car", "foot", "bike"]);

const MIN_PLACE = 2;
const ARTICLE = "(?:(?:un|une|des|le|la|les|du)\\s+|l'\\s*)";
const PREP_DE = "(?:(?:de|du|des)\\s+|d'\\s*)";

const PLACE_NOUNS = new Set([
  "gare", "tour", "mairie", "hotel", "musee", "cathedrale", "eglise", "basilique", "chapelle", "abbaye", "place", "rue",
  "avenue", "boulevard", "quai", "pont", "parc", "jardin", "jardins", "chateau", "plage", "piscine", "prefecture", "hopital",
  "clinique", "aeroport", "universite", "faculte", "fac", "lycee", "college", "ecole", "bibliotheque", "mediatheque", "arc",
  "statue", "porte", "fontaine", "stade", "cinema", "theatre", "opera", "marche", "colline", "montagne", "mont", "foret",
  "lac", "ile", "baie", "dune", "citadelle", "palais", "cite", "grotte", "phare", "port", "centre", "zoo", "aquarium",
  "campus", "cimetiere", "commissariat", "gendarmerie", "station", "arret", "residence", "salle", "halle", "pyramide",
]);
const LANDMARKS = new Set(["louvre", "pantheon", "trocadero", "sacre-coeur", "colisee", "futuroscope", "mont-saint-michel"]);

const COMPOUND_START = new Set([
  ...PLACE_NOUNS, "saint", "sainte", "st", "ste", "san", "santa", "santo", "sao", "notre", "val", "le", "la", "les", "l",
  "new", "los", "las", "el", "al", "fort", "cap", "golfe", "grand", "grande", "petit", "petite", "vieux", "vieille", "haut",
  "haute", "bas", "basse", "iles", "puy", "cote", "pays", "massif", "vallee", "gorges", "mer", "pic", "col", "pointe", "bois",
  "buenos", "hong", "tel", "sri", "costa", "puerto", "rio", "abu", "kuala", "baton", "salt", "the",
]);
const CITY_ARTICLES = new Set(["le", "la", "les"]);
const PLACE_SUFFIX_EN = new Set([
  "tower", "bridge", "museum", "station", "airport", "park", "square", "street", "castle", "cathedral", "church", "beach",
  "hall", "center", "centre", "palace", "gardens", "garden", "market", "stadium", "zoo", "library", "university",
]);

const CAT_FR = [
  "boulangeries?", "patisseries?", "pharmacies?", "boucheries?", "charcuteries?", "fromageries?", "poissonneries?", "epiceries?",
  "superettes?", "supermarches?", "hypermarches?", "librairies?", "papeteries?", "quincailleries?", "laveries?", "pressings?",
  "coiffeu(?:rs?|ses?)", "fleuristes?", "opticiens?", "banques?", "distributeurs?", "bureaux?\\s+de\\s+poste", "ecoles?",
  "lycees?", "colleges?", "creches?", "piscines?", "gymnases?", "salles?\\s+de\\s+sport", "stades?", "musees?", "eglises?",
  "cathedrales?", "mosquees?", "synagogues?", "cimetieres?", "plages?", "gares?", "aeroports?", "stations?[\\s-]service",
  "stations?\\s+essence", "bornes?(?:\\s+de\\s+recharge)?", "parkings?", "toilettes", "parcs?", "jardins?", "aires?\\s+de\\s+jeux",
  "campings?", "auberges?(?:\\s+de\\s+jeunesse)?", "gites?", "chambres?\\s+d'hotes?", "hotels?", "restaurants?", "restos?",
  "brasseries?", "bistrots?", "bistros?", "creperies?", "pizzerias?", "pizzas?", "cafes?", "bars?", "pubs?", "glaciers?",
  "traiteurs?", "kebabs?", "sushis?", "burgers?", "tabacs?", "marches?", "magasins?", "boutiques?", "centres?\\s+commerciaux",
  "centre\\s+commercial", "cinemas?", "theatres?", "bibliotheques?", "mediatheques?", "hopita(?:l|ux)", "cliniques?",
  "medecins?", "dentistes?", "veterinaires?", "urgences", "commissariats?", "gendarmeries?", "garages?", "laboratoires?",
  "kines?", "infirmi(?:ers?|eres?)", "notaires?", "mairies?", "salons?\\s+de\\s+the", "caves?(?:\\s+a\\s+vins?)?", "fast[\\s-]?foods?",
  "mcdo", "macdo", "locations?\\s+de\\s+velos?", "velos?\\s+en\\s+libre[\\s-]service",
];
const CAT_SHARED = new Set([
  "restaurant", "hotel", "bar", "pub", "cafe", "pizza", "pizzeria", "sushi", "kebab", "burger", "parking", "cinema", "camping",
  "garage", "theatre", "boutique", "fast food", "fast-food", "fastfood",
]);
const CAT_EN = [
  "restaurants?", "bakery", "bakeries", "pharmacy", "pharmacies", "drugstores?", "cafes?", "coffee\\s+shops?", "bars?", "pubs?",
  "hotels?", "hostels?", "supermarkets?", "grocery\\s+stores?", "groceries", "museums?", "parks?", "parking", "car\\s+parks?",
  "gas\\s+stations?", "petrol\\s+stations?", "atms?", "banks?", "hospitals?", "schools?", "library", "libraries", "cinemas?",
  "movie\\s+theaters?", "gyms?", "beach", "beaches", "campsites?", "pizza", "pizzerias?", "sushi", "burgers?", "dentists?",
  "doctors?", "post\\s+offices?", "train\\s+stations?", "bus\\s+stops?", "toilets?", "church", "churches", "shops?", "stores?",
  "charging\\s+stations?", "ev\\s+chargers?",
];

const NOT_NEAR =
  "(?:emporter|volonte|domicile|pied|velo|la\\s+carte|bois|feu|vapeur|l'ancienne|vins?|bieres?|cocktails?|huitres?|tapas|chats?|terrasse|ville|centre[\\s-]ville|famille|ligne|groupe|proximite|cote|face|livraison|lait|le\\s+toit|l'eau)\\b|place$";

const FR_IN = new RegExp(
  `^${ARTICLE}?(?<what>(?:${CAT_FR.join("|")})\\b(?:\\s+\\S+){0,3}?)\\s+(?:a|en|dans|sur|vers)\\s+(?!${NOT_NEAR})(?<near>\\S.*)$`,
  "d",
);
const EN_IN = new RegExp(`^(?:(?:the|a|an)\\s+)?(?<what>(?:${CAT_EN.join("|")})\\b(?:\\s+\\S+){0,2}?)\\s+in\\s+(?<near>\\S.*)$`, "d");
const ANY_CATEGORY = new RegExp(`^${ARTICLE}?(?:${[...CAT_FR, ...CAT_EN, "coffee", "pizzas?", "sushis?", "burgers?", "kebabs?", "tacos"].join("|")})(?:\\s|$)`);
const FR_CATEGORY = new RegExp(`^${ARTICLE}?(?<cat>${CAT_FR.join("|")})(?:\\s|$)`);

const NEAR = new RegExp(
  "^(?<what>.+?)\\s+(?:(?<en>near|around|close\\s+to|next\\s+to)\\s+|(?<fr>(?:(?:tout\\s+)?pres|proches?|a\\s+cote|en\\s+face|a\\s+proximite|autour|aux\\s+alentours|non\\s+loin|pas\\s+loin|(?:la|le|les)\\s+plus\\s+proches?)\\s+" +
    PREP_DE +
    "))(?<near>\\S.*)$",
  "d",
);
const ME = /^(?:me|moi|here|ici|my\s+location|ma\s+position|chez\s+moi|nous|chez\s+nous)$/;
const NEAR_ME = new RegExp(
  "^(?<what>.+?)\\s+(?:(?<en>nearby|near\\s+me|around\\s+me|close\\s+to\\s+me|near\\s+here|around\\s+here)|(?<fr>autour\\s+de\\s+(?:moi|nous)|(?:tout\\s+)?pres\\s+de\\s+(?:chez\\s+)?(?:moi|nous)|(?:tout\\s+)?pres\\s+d'ici|pas\\s+loin(?:\\s+d'ici|\\s+de\\s+(?:chez\\s+)?moi)?|a\\s+proximite|a\\s+cote|dans\\s+le\\s+coin|dans\\s+mon\\s+quartier|(?:la|le|les)\\s+plus\\s+proches?))$",
  "d",
);
const NEAREST = /^(?:the\s+)?(?:nearest|closest)\s+(?<what>.+)$/d;

const WORDING = [
  [/^(?:c'est\s+ou|ou\s+(?:se\s+(?:trouve(?:nt)?|situe(?:nt)?)|est(?:\s+situee?s?)?|sont|trouver))\s+(?<rest>.+)$/d, "fr"],
  [/^(?<rest>.+?)\s+(?:c'est\s+ou|se\s+trouve\s+ou|est\s+ou|ou\s+(?:ca|c'est))$/d, "fr"],
  [/^(?:la\s+|une\s+)?(?:carte|plan)\s+(?:(?:de|du|des)\s+|d'\s*)?(?<rest>.+)$/d, "fr"],
  [/^(?<rest>.+?)\s+(?:carte|plan|sur\s+(?:la|une)\s+carte)$/d, "fr"],
  [/^(?:l'|une\s+|son\s+)?adresse\s+(?:(?:de|du|des)\s+|d'\s*)?(?<rest>.+)$/d, "fr"],
  [/^(?<rest>.+?)\s+adresse$/d, "fr"],
  [/^(?:where\s+is|where\s+are|where's|wheres|location\s+of|map\s+of|maps?|address\s+of)\s+(?<rest>.+)$/d, ""],
  [/^(?<rest>.+?)\s+(?:map|address|location|on\s+(?:the|a)\s+map)$/d, ""],
];

const ROUTE_FR =
  /^(?:(?:l')?itineraires?|trajets?|parcours|comment\s+(?:(?:on\s+)?(?:aller|se\s+rendre|venir|rejoindre)|y\s+aller|faire\s+pour\s+aller)|(?:aller|se\s+rendre|rejoindre)(?=\s+(?:a|au|aux|de|du|des|depuis|jusqu'a|jusqu'au|vers|en)\s|\s+d'))\s+(?<rest>.+)$/d;
const ROUTE_EN =
  /^(?:directions|route|itinerary|how\s+(?:to|do\s+i|can\s+i)\s+get|(?:get|driving|walking|cycling)\s+directions)\s+(?<rest>(?:from|to)\s+.+)$/d;
const ROUTE_BARE_FR = /^(?<rest>(?:de|depuis)\s+.+?\s+(?:a|jusqu'a|jusqu'au)\s+.+)$/d;
const ROUTE_BARE_EN = /^(?<rest>from\s+.+?\s+to\s+.+)$/d;
const ROUTE_ARROW = /^(?<rest>.+?\s*(?:->|→|=>)\s*.+)$/d;

const MODE_SUFFIX = new RegExp(
  "^(?<rest>.+?)\\s+(?:(?<car>en\\s+voiture|en\\s+auto|par\\s+la\\s+route|by\\s+car|driving)|(?<foot>a\\s+pied|on\\s+foot|by\\s+foot|walking)|(?<bike>(?:a|en|par)\\s+velo|by\\s+bike|by\\s+bicycle|cycling)|(?<transit>en\\s+(?:transports?(?:\\s+en\\s+commun)?|train|bus|metro|tram|tgv|car)|by\\s+(?:train|bus|transit)|public\\s+transport))$",
  "d",
);
const FR_MODE = /^(?:en|a|par)\s/;
const TO_FIRST =
  /^(?:pour\s+(?:aller\s+)?)?(?<sep>a|au|aux|jusqu'a|jusqu'au|jusqu'aux|vers|pour|en|to)\s+(?<to>.+?)(?:\s+(?:depuis|en\s+partant\s+d(?:e\s+|')|from)\s*(?<from>\S.*))?$/d;
const FROM_LEAD = /^(?:(?:de|du|des|depuis|from)\s+|d'\s*)/;
const LONE_PREP = /^(?:(?:de|du|des|depuis|from|a|au|aux|vers|pour|to|en|jusqu'a|jusqu'au)\s+|d'\s*)/;
const SEPARATOR = /\s+(a|au|aux|jusqu'a|jusqu'au|jusqu'aux|vers|to|-|–)\s+|\s*(->|→|=>|>)\s*/g;
const FR_SEP = new Set(["a", "au", "aux", "jusqu'a", "jusqu'au", "jusqu'aux", "vers", "pour", "en"]);

const _clean = (text) =>
  String(text ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const _span = (raw) => {
  let text = "";
  const map = [];
  for (let i = 0; i < raw.length; ) {
    const ch = String.fromCodePoint(raw.codePointAt(i));
    const folded = /\s/.test(ch) ? " " : fold(ch);
    for (let k = 0; k < folded.length; k++) map.push(i);
    text += folded;
    i += ch.length;
  }
  map.push(raw.length);
  return { raw, text, map };
};

const _match = (span, pattern) => {
  const m = pattern.exec(span.text);
  if (!m) return null;
  const out = { $: m.groups || {} };
  for (const [name, at] of Object.entries(m.indices?.groups || {})) {
    out[name] = at ? _span(span.raw.slice(span.map[at[0]], span.map[at[1]]).trim()) : null;
  }
  return out;
};

const _valid = (span) => Boolean(span) && span.text.replace(/[^\p{L}\p{N}]/gu, "").length >= MIN_PLACE && !/^(?:le|la|les|l'|un|une|des|du|de|the|a|an)$/.test(span.text);

const _bare = (span) => {
  const m = span.text.match(/^(?:(?:le|la|les)\s+|l')(?<next>[^\s]+)/);
  const next = m?.groups.next.replace(/s$/, "");
  if (!m || !(PLACE_NOUNS.has(next) || LANDMARKS.has(next))) return span;
  const rest = _span(span.raw.slice(span.map[m[0].length - m.groups.next.length]).trim());
  return _valid(rest) ? rest : span;
};

const _thing = (span) => {
  const m = span.text.match(new RegExp(`^${ARTICLE}`));
  const rest = m ? _sub(span, m[0].length) : span;
  return _valid(rest) ? rest.raw : span.raw;
};

const _result = (span, fields) => ({ q: span.raw, what: span.raw, near: "", nearMe: false, lang: "", route: false, from: "", mode: "", intent: "", ...fields });

const _sub = (span, start, end = span.text.length) => _span(span.raw.slice(span.map[start], span.map[end]).trim());

const _split = (span, start) => {
  for (const m of span.text.slice(start).matchAll(SEPARATOR)) {
    const from = _sub(span, start, start + m.index);
    const to = _sub(span, start + m.index + m[0].length);
    if (!_valid(from) || !_valid(to)) continue;
    if (!from.text.includes(" ") && COMPOUND_START.has(from.text)) continue;
    return { from, to, sep: m[1] || m[2] };
  }
  return null;
};

const _endpoints = (rest) => {
  let span = rest;
  let mode = "";
  let fr = false;
  const m = _match(span, MODE_SUFFIX);
  if (m && _valid(m.rest)) {
    const key = ["car", "foot", "bike", "transit"].find((k) => m.$[k]);
    mode = MODES.has(key) ? key : "";
    fr = FR_MODE.test(m.$[key] || "");
    span = m.rest;
  }
  const lead = span.text.match(FROM_LEAD);
  const first = lead && _split(span, lead[0].length);
  if (first) return { from: first.from, to: first.to, mode, fr: fr || !lead[0].startsWith("from") || FR_SEP.has(first.sep) };
  const toFirst = _match(span, TO_FIRST);
  if (toFirst && _valid(toFirst.to)) {
    return { from: toFirst.from && _valid(toFirst.from) ? toFirst.from : null, to: toFirst.to, mode, fr: fr || toFirst.$.sep !== "to" };
  }
  const separated = _split(span, 0);
  if (separated) return { from: separated.from, to: separated.to, mode, fr: fr || FR_SEP.has(separated.sep) };
  const lone = span.text.match(LONE_PREP);
  if (lone && _valid(_sub(span, lone[0].length))) return { from: null, to: _sub(span, lone[0].length), mode, fr: fr || !/^(?:from|to)\s/.test(lone[0]) };
  const words = span.text.split(" ");
  const cut = (n) => ({ from: _sub(span, 0, words.slice(0, n).join(" ").length), to: _sub(span, words.slice(0, n).join(" ").length + 1), mode, fr });
  if (words.length === 2 && !COMPOUND_START.has(words[0]) && !PLACE_SUFFIX_EN.has(words[1])) return cut(1);
  if (words.length === 3 && CITY_ARTICLES.has(words[0]) && !PLACE_NOUNS.has(words[1])) return cut(2);
  if (words.length === 3 && CITY_ARTICLES.has(words[1]) && !COMPOUND_START.has(words[0]) && !PLACE_NOUNS.has(words[2])) return cut(1);
  return { from: null, to: span, mode, fr };
};

const _route = (span) => {
  const patterns = [
    [ROUTE_FR, "fr"],
    [ROUTE_EN, ""],
    [ROUTE_BARE_FR, "fr"],
    [ROUTE_BARE_EN, ""],
    [ROUTE_ARROW, ""],
  ];
  for (const [pattern, lang] of patterns) {
    const m = _match(span, pattern);
    if (!m || !_valid(m.rest)) continue;
    const ends = _endpoints(m.rest);
    const to = _bare(ends.to);
    const from = ends.from && !ME.test(ends.from.text) ? _bare(ends.from) : null;
    if (!_valid(to)) return null;
    return _result(to, { route: true, from: from ? from.raw : "", mode: ends.mode, lang: lang || (ends.fr ? "fr" : ""), intent: "route" });
  }
  return null;
};

const _unworded = (span) => {
  let current = span;
  let lang = "";
  for (let round = 0; round < 3; round++) {
    const hit = WORDING.map(([pattern, l]) => [_match(current, pattern), l]).find(([m]) => m && _valid(m.rest));
    if (!hit) break;
    current = hit[0].rest;
    lang = lang || hit[1];
  }
  return { span: current, lang, worded: current !== span };
};

const _place = (span) => {
  const { span: rest, lang: wordLang, worded } = _unworded(span);
  const mapped = worded ? "map" : "";
  const nearMe = _match(rest, NEAR_ME) || _match(rest, NEAREST);
  if (nearMe && _valid(nearMe.what)) {
    const intent = ANY_CATEGORY.test(nearMe.what.text) || worded ? "near" : "";
    return _result(rest, { what: _thing(nearMe.what), nearMe: true, lang: wordLang || (nearMe.$.fr ? "fr" : ""), intent });
  }
  const near = _match(rest, NEAR);
  if (near && _valid(near.what) && _valid(near.near)) {
    const lang = wordLang || (near.$.fr ? "fr" : "");
    if (ME.test(near.near.text)) return _result(rest, { what: _thing(near.what), nearMe: true, lang, intent: "near" });
    return _result(rest, { what: _thing(near.what), near: near.near.raw, lang, intent: "near" });
  }
  const frIn = _match(rest, FR_IN);
  if (frIn && _valid(frIn.what) && _valid(frIn.near)) {
    if (ME.test(frIn.near.text)) return _result(rest, { what: frIn.what.raw, nearMe: true, lang: "fr", intent: "near" });
    return _result(rest, { what: frIn.what.raw, near: _bare(frIn.near).raw, lang: "fr", intent: "near" });
  }
  const enIn = _match(rest, EN_IN);
  if (enIn && _valid(enIn.what) && _valid(enIn.near)) return _result(rest, { what: enIn.what.raw, near: enIn.near.raw, lang: wordLang, intent: "near" });
  const cat = rest.text.match(FR_CATEGORY);
  const plain = _bare(rest);
  return _result(plain, { lang: wordLang || (cat && !CAT_SHARED.has(cat.groups.cat.replace(/s$/, "")) ? "fr" : ""), intent: mapped });
};

export const parseQuery = (query) => {
  const q = _clean(query);
  if (q.length < 2 || q.length > MAX_QUERY || q.startsWith("!")) return null;
  const span = _span(q.replace(/\s*[?!.]+$/, "") || q);
  if (!_valid(span)) return null;
  return _route(span) || _place(span);
};

// Whether a search is plainly about a map (a route, "carte de…", "map of…", or a kind of place near somewhere), as
// opposed to a bare name the Maps tab would also look up: the map card on the All tab only answers the first kind.
export const mapIntent = (parsed) => Boolean(parsed?.intent);
