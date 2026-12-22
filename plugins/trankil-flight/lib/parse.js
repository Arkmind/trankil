import { fold } from "../_kit/kit.js";

export const IATA = new Set([
  "AF", "KL", "LH", "BA", "U2", "FR", "IB", "VY", "TO", "HV", "SN", "LX", "OS", "AZ", "TP", "SK", "AY", "EI", "LO",
  "A3", "W6", "EW", "DE", "UX", "V7", "XK", "BF", "SS", "TX", "DY", "D8", "TK", "PC", "EK", "EY", "QR", "LY", "AT",
  "TU", "AH", "MS", "DL", "AA", "UA", "AC", "TS", "B6", "WN", "AS", "NH", "JL", "SQ", "CX", "KE", "CA", "MU", "CZ",
  "QF", "NZ", "ET", "KQ", "SA", "LA", "AV", "CM", "AM", "AI", "6E", "TG", "VN", "MH", "BR", "CI", "OZ", "VS", "LS",
  "X3", "BT", "OU", "JU", "RO", "FB", "SU", "WY", "GF", "SV", "RJ", "ME", "UU", "MK", "TN", "ZI",
]);

export const ICAO = {
  AFR: "AF", KLM: "KL", DLH: "LH", BAW: "BA", EZY: "U2", EJU: "U2", RYR: "FR", IBE: "IB", VLG: "VY", TVF: "TO",
  TRA: "HV", BEL: "SN", SWR: "LX", AUA: "OS", ITY: "AZ", EIN: "EI", WZZ: "W6", EWG: "EW", UAE: "EK", ETD: "EY",
  QTR: "QR", THY: "TK", AAL: "AA", UAL: "UA", ACA: "AC", CRL: "SS", FBU: "BF", CCM: "XK", VOE: "V7",
  NAX: "DY", RAM: "AT", ELY: "LY", SIA: "SQ", CPA: "CX", JAL: "JL", ANA: "NH", QFA: "QF",
};

export const AMBIGUOUS = new Set([
  "U2", "TO", "SS", "MS", "AI", "LA", "TU", "CA", "QR", "SA", "CM", "AM", "AV", "AC", "AS", "AT", "AH",
  "DE", "UX", "BF", "LS", "PC", "TS", "VS", "ET", "ME", "RO", "SU",
]);

export const AIRLINES = {
  "air france": "AF", klm: "KL", lufthansa: "LH", "british airways": "BA", easyjet: "U2", ryanair: "FR", iberia: "IB",
  vueling: "VY", transavia: "TO", "brussels airlines": "SN", swiss: "LX", "austrian airlines": "OS", "ita airways": "AZ",
  "tap air portugal": "TP", tap: "TP", sas: "SK", finnair: "AY", "aer lingus": "EI", lot: "LO", aegean: "A3",
  "wizz air": "W6", wizzair: "W6", eurowings: "EW", volotea: "V7", "air corsica": "XK", "french bee": "BF", corsair: "SS",
  "air caraibes": "TX", norwegian: "DY", "turkish airlines": "TK", pegasus: "PC", emirates: "EK", etihad: "EY",
  "qatar airways": "QR", "el al": "LY", "royal air maroc": "AT", tunisair: "TU", "air algerie": "AH", egyptair: "MS",
  delta: "DL", "american airlines": "AA", united: "UA", "united airlines": "UA", "air canada": "AC", "air transat": "TS",
  jetblue: "B6", southwest: "WN", "alaska airlines": "AS", ana: "NH", "japan airlines": "JL", "singapore airlines": "SQ",
  "cathay pacific": "CX", "korean air": "KE", "air china": "CA", "china eastern": "MU", "china southern": "CZ",
  qantas: "QF", "air new zealand": "NZ", "ethiopian airlines": "ET", "kenya airways": "KQ", "south african airways": "SA",
  latam: "LA", avianca: "AV", "copa airlines": "CM", aeromexico: "AM", "air india": "AI", indigo: "6E", "thai airways": "TG",
  "vietnam airlines": "VN", "malaysia airlines": "MH", "eva air": "BR", "china airlines": "CI", "asiana airlines": "OZ",
  "virgin atlantic": "VS", "air europa": "UX", "air austral": "UU", "air mauritius": "MK", "air tahiti nui": "TN",
  saudia: "SV", "oman air": "WY", "gulf air": "GF", "middle east airlines": "ME", aeroflot: "SU",
};

const WORD_AIRLINES = new Set(["swiss", "tap", "sas", "lot", "delta", "united", "ana", "indigo", "southwest", "corsair", "latam", "emirates", "norwegian", "pegasus"]);
const AIRLINE_NAMES = Object.keys(AIRLINES).sort((a, b) => b.length - a.length).join("|");
const AIRLINE = new RegExp(`(^| )(?:la compagnie |avec |chez )?(${AIRLINE_NAMES}) ?(?=\\d)`);
const AIRLINE_THEN_CODE = new RegExp(`(^| )(?:la compagnie |avec |chez )?(?:${AIRLINE_NAMES}) (?=[a-z0-9]{2,3} ?\\d)`);

const ASK = "(?:(?:ou en est|ou est|quel est|quelle est|c'est quoi) )?";
const ARTICLE = "(?:(?:le|la|mon|du|l') ?)?";
const TOPIC =
  "(?:(?:flight status|track flight|track|tracking|status|statut|etat|suivi|suivre|retard|arrivee|depart|horaires?|heure d'arrivee|heure de depart|heure d'atterrissage|atterrissage|decollage|infos?|informations?)(?: (?:du|de|le|mon))? )?";
const FLIGHT = "(?:(?:(?:numero|n°|no) (?:de |du )?vol|(?:vol|flight)(?: (?:n°|n°|numero|no|nr|number|#))?) ?)?";
const AFTER =
  "est-il a l'heure|est il a l'heure|a l'heure|en retard|flight|status|statut|vol|today|tonight|tomorrow|yesterday|aujourd'?hui|ce soir|demain|hier|retard|arrivee|depart|horaires?|suivi|infos?";
const PATTERN = new RegExp(
  `^(?<pre>${ASK}${ARTICLE}${TOPIC}${FLIGHT})(?<code>[a-z]{3}|[a-z][a-z0-9]|[0-9][a-z]) ?(?<num>\\d{1,4})(?<post>(?: (?:${AFTER}))*)$`,
);
const AFTER_WORD = new RegExp(` (${AFTER})`, "g");
const TIME_ONLY = /^(?:today|tonight|tomorrow|yesterday|aujourd'?hui|ce soir|demain|hier)$/;
const FRENCH = /\b(?:vol|statut|etat|suivi|suivre|retard|arrivee|depart|horaires?|heure|atterrissage|decollage|infos?|informations?|ou|quel|quelle|mon|du|le|la|aujourd'?hui|ce soir|demain|hier|a l'heure|numero)\b|l'/;
const DAY_OFFSETS = { tomorrow: 1, demain: 1, yesterday: -1, hier: -1 };

const _airline = (text) => {
  const m = text.match(AIRLINE);
  if (!m || !IATA.has(AIRLINES[m[2]])) return null;
  return { text: `${text.slice(0, m.index)}${m[1]}${AIRLINES[m[2]].toLowerCase()} ${text.slice(m.index + m[0].length)}`, word: WORD_AIRLINES.has(m[2]) };
};

export const parseQuery = (query) => {
  const raw = fold(query).replace(/[\s?!.]+$/, "");
  if (!raw || raw.length > 60) return null;
  const named = _airline(raw);
  const text = named ? named.text : raw.replace(AIRLINE_THEN_CODE, "$1");
  const match = text.match(PATTERN);
  if (!match) return null;
  const { pre, code, num, post } = match.groups;
  const upper = code.toUpperCase();
  const iata = upper.length === 3 ? ICAO[upper] : IATA.has(upper) ? upper : null;
  if (!iata || !/[A-Z]/.test(upper)) return null;
  const after = [...post.matchAll(AFTER_WORD)].map((m) => m[1]);
  const words = [pre.trim(), ...after].filter(Boolean);
  const keyword = Boolean(pre.trim().replace(/^(?:le|la|mon|du|l')\s*/, "")) || after.some((w) => !TIME_ONLY.test(w));
  const number = Number.parseInt(num, 10);
  if (!number) return null;
  if (named && !keyword && (num.length < 3 || named.word)) return null;
  if (!named && !keyword && (num.length < 3 || (upper.length === 2 && AMBIGUOUS.has(iata)))) return null;
  const out = { iata, number: String(number) };
  const day = after.map((w) => DAY_OFFSETS[w]).find((d) => d !== undefined);
  if (day !== undefined) out.day = day;
  if (words.some((w) => FRENCH.test(w))) out.lang = "fr";
  return out;
};
