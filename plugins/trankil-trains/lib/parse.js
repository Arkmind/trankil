import { fold } from "../_kit/kit.js";

export const MODES = Object.freeze({ DEPARTURES: "departures", ARRIVALS: "arrivals" });

const CONNECTOR =
  "(?:(?:de la |a la )(?=gare )|(?:from|at|leaving|in|into|de|du|des|depuis|a|au|aux|en gare de|en gare du|en gare) |(?:en gare d'|d'|l') ?)?";
const FR_CONNECTOR = /^(?:trains?|departures|departure board|arrivals) (?:(?:de|du|des|depuis|a|au|aux|en gare) |d'|l')/;
const STATION = "(?<station>\\S.*)";
const TRAINS = "(?:trains?|ter|tgv|ouigo|intercites|rer|transilien)";
const ASK = "(?:(?:a quelle heure (?:part|passe|est)|quand (?:part|passe)|quel est|quels sont|c'est quand) )?";

const _re = (source) => new RegExp(source, "d");

const PATTERNS = [
  [MODES.DEPARTURES, false, _re(`^(?:next )?(?:trains?|departures|departure board) ${CONNECTOR}${STATION}$`)],
  [MODES.ARRIVALS, false, _re(`^(?:next )?arrivals ${CONNECTOR}${STATION}$`)],
  [MODES.DEPARTURES, false, /^(?<station>.+?) (?:departures|departure board)$/d],
  [MODES.ARRIVALS, false, /^(?<station>.+?) arrivals$/d],
  [
    MODES.DEPARTURES,
    true,
    _re(
      `^${ASK}(?:les |le )?(?:(?:prochains? )?(?:trains|departs)|prochains? (?:train|depart)|tableau (?:des )?departs|` +
        `(?:quels )?(?:prochains? )?${TRAINS} (?:qui )?(?:partent|part|au depart|en partance|en depart)|` +
        `horaires? (?:des |de |du )?${TRAINS}|horaires? sncf|departs?(?= (?:en |de la |a la )?gare ))` +
        `(?: (?:au depart|en partance|qui partent))? ${CONNECTOR}${STATION}$`,
    ),
  ],
  [MODES.DEPARTURES, true, /^horaires? (?:de la |en |a la )?(?<station>gare .+)$/d],
  [
    MODES.ARRIVALS,
    true,
    _re(
      `^${ASK}(?:(?:les |la )?(?:prochaines? )?arrivees|(?:la )?prochaine arrivee|tableau (?:des )?arrivees|arrivee(?= (?:en |a la )?gare )|` +
        `(?:quels |les |le )?(?:prochains? )?${TRAINS} (?:qui )?(?:arrivent|arrive|a l'arrivee|en arrivee)|` +
        `(?:a quelle heure|quand) arrive (?:le )?prochain ${TRAINS})` +
        ` ${CONNECTOR}${STATION}$`,
    ),
  ],
  [MODES.DEPARTURES, true, /^(?<station>.+?) (?:les )?(?:prochains? )?(?:departs|prochains trains|horaires (?:des )?trains|horaires sncf)$/d],
  [MODES.DEPARTURES, true, /^(?<station>gare .+?) (?:horaires|depart)$/d],
  [MODES.ARRIVALS, true, /^(?<station>.+?) (?:les )?(?:prochaines )?arrivees$/d],
];

const STATION_CHARS = /^[a-z\d][a-z\d\s'.-]*$/;
const MAX_STATION_LENGTH = 48;
const MAX_STATION_WORDS = 6;

const BAD_START = new Set([
  "de", "du", "des", "l", "au", "aux", "en", "depuis", "prochain", "prochains", "prochaine", "prochaines", "qui",
  "depart", "departs", "arrivee", "arrivees", "partance", "partent", "arrivent", "horaire", "horaires", "tableau",
  "to", "for", "the", "a", "an", "my", "your", "his", "her", "our", "their", "how", "with", "like", "and", "vs",
  "versus", "pour", "vers", "un", "une", "mon", "ma", "mes", "ton", "comment", "avec",
]);

const STOP_WORDS = new Set([
  "pour", "vers", "direction", "destination", "billet", "reservation", "reserver", "abonnement", "carte", "avenir",
  "max", "accident", "perturbation", "perturbations", "travaux", "trafic", "info", "infos", "retard", "retards",
  "remboursement", "objets", "trouves", "parking", "plan", "acces", "boutique", "restaurant", "jouet", "electrique",
  "electriques", "vie", "nuit", "nuits", "luxe", "fret", "marchandises", "atterrissage", "pneus", "enfer", "fantome",
  "mesures", "reforme", "reformes", "miniature", "miniatures", "vapeur", "touristique",
  "meaning", "meanings", "definition", "définition", "ticket", "tickets", "billet", "billets", "price", "prices",
  "prix", "tarif", "tarifs", "cost", "near", "nearby", "me", "moi", "simulator", "simulateur", "game", "games",
  "jeu", "jeux", "toy", "toys", "jouet", "jouets", "lego", "model", "models", "modèle", "maquette", "set", "sets",
  "movie", "film", "films", "strike", "strikes", "grève", "greve", "grèves", "wiki", "wikipedia", "lyrics", "paroles",
  "song", "chanson", "dragon", "busan", "dog", "dogs", "chien", "puppy", "cat", "horse", "cheval", "ai", "ia", "llm",
  "gpt", "chatgpt", "brain", "cerveau", "hard", "abs", "flight", "flights", "vol", "vols", "airport", "aéroport",
  "retraite", "time", "times", "today", "tomorrow", "demain", "schedule", "sncf.com", "app", "application", "vitesse",
].map(fold));

export const FILLER = new Set(["gare", "station", "sncf", "de", "du", "des", "la", "le", "les", "l", "d", "of", "the"]);

export const normalizeTokens = (text) =>
  String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-'’.()&/,]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => (t === "st" ? "saint" : t === "ste" ? "sainte" : t));

export const meaningfulTokens = (text) => normalizeTokens(text).filter((t) => !FILLER.has(t));

const _foldMap = (text) => {
  const src = String(text ?? "").replace(/\s+/g, " ").trim();
  let out = "";
  const from = [];
  const to = [];
  for (let i = 0; i < src.length; ) {
    const ch = String.fromCodePoint(src.codePointAt(i));
    const piece = ch === " " ? " " : fold(ch);
    for (let k = 0; k < piece.length; k++) {
      from.push(i);
      to.push(i + ch.length);
    }
    out += piece;
    i += ch.length;
  }
  return { out, slice: (s, e) => (e > s ? src.slice(from[s], to[e - 1]) : "") };
};

const _validStation = (station) => {
  if (station.length < 2 || station.length > MAX_STATION_LENGTH) return false;
  if (!STATION_CHARS.test(station) || !/[a-z]/.test(station)) return false;
  const words = station.split(" ");
  if (words.length > MAX_STATION_WORDS || BAD_START.has(words[0].replace(/'$/, "")) || BAD_START.has(words[0].replace(/^[ld]'/, ""))) {
    return false;
  }
  if (words.some((w) => STOP_WORDS.has(w))) return false;
  return meaningfulTokens(station).length > 0;
};

export const parseQuery = (query) => {
  const map = _foldMap(String(query || "").normalize("NFC"));
  const text = map.out.replace(/[\s?!.]+$/, "");
  if (!text || text.length > 80) return null;
  for (const [mode, french, pattern] of PATTERNS) {
    const match = pattern.exec(text);
    if (!match) continue;
    const [start, end] = match.indices.groups.station;
    const station = text.slice(start, end).trim();
    if (!_validStation(station)) continue;
    const lang = french || FR_CONNECTOR.test(text) ? "fr" : undefined;
    const out = { mode, station: map.slice(start, start + station.length) };
    return lang ? { ...out, lang } : out;
  }
  return null;
};

export const matchesStation = (query, place) => {
  const wanted = meaningfulTokens(query);
  if (!wanted.length) return false;
  const have = new Set([...meaningfulTokens(place?.name), ...meaningfulTokens(place?.label)]);
  return wanted.every((token, i) => {
    if (have.has(token)) return true;
    const isLast = i === wanted.length - 1;
    return isLast && wanted.length > 1 && token.length >= 3 && [...have].some((h) => h.startsWith(token));
  });
};
