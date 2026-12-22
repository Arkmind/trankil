const DAY_MS = 24 * 60 * 60 * 1000;
const YEAR_SPAN = 100;

export const MONTHS = {
  january: 1, jan: 1, janvier: 1, janv: 1,
  february: 2, feb: 2, fevrier: 2, fevr: 2, fev: 2,
  march: 3, mar: 3, mars: 3,
  april: 4, apr: 4, avril: 4, avr: 4,
  may: 5, mai: 5,
  june: 6, jun: 6, juin: 6,
  july: 7, jul: 7, juillet: 7, juil: 7,
  august: 8, aug: 8, aout: 8,
  september: 9, sep: 9, sept: 9, septembre: 9,
  october: 10, oct: 10, octobre: 10,
  november: 11, nov: 11, novembre: 11,
  december: 12, dec: 12, decembre: 12,
};

const _easter = (year) => {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month, day];
};

const _thanksgiving = (year) => {
  const first = new Date(Date.UTC(year, 10, 1)).getUTCDay();
  return [11, 1 + ((4 - first + 7) % 7) + 21];
};

const _fixed = (month, day) => () => [month, day];

const _easterPlus = (days) => (year) => {
  const [m, d] = _easter(year);
  const t = new Date(Date.UTC(year, m - 1, d + days));
  return [t.getUTCMonth() + 1, t.getUTCDate()];
};

const _nthSunday = (month, n) => (year) => {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return [month, 1 + ((7 - first) % 7) + (n - 1) * 7];
};

const _lastSunday = (month) => (year) => {
  const last = new Date(Date.UTC(year, month, 0));
  return [month, last.getUTCDate() - last.getUTCDay()];
};

const _blackFriday = (year) => {
  const [m, d] = _thanksgiving(year);
  return [m, d + 1];
};

const SEASONS = {
  spring: [2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057],
  summer: [2451716.56767, 365241.62603, 0.00325, 0.00888, -0.0003],
  autumn: [2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078],
  winter: [2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032],
};
const UNIX_EPOCH_JD = 2440587.5;

const _season = (name) => (year) => {
  const y = (year - 2000) / 1000;
  const jde = SEASONS[name].reduce((sum, c, i) => sum + c * y ** i, 0);
  const t = new Date((jde - UNIX_EPOCH_JD) * DAY_MS);
  return [t.getUTCMonth() + 1, t.getUTCDate()];
};

const _mothersDayFr = (year) => {
  const [m, d] = _lastSunday(5)(year);
  const [pm, pd] = _easterPlus(49)(year);
  return m === pm && d === pd ? _nthSunday(6, 1)(year) : [m, d];
};

export const EVENTS = {
  newYear: _fixed(1, 1),
  newYearsEve: _fixed(12, 31),
  christmas: _fixed(12, 25),
  christmasEve: _fixed(12, 24),
  halloween: _fixed(10, 31),
  valentines: _fixed(2, 14),
  easter: _easter,
  thanksgiving: _thanksgiving,
  bastille: _fixed(7, 14),
  allSaints: _fixed(11, 1),
  armistice: _fixed(11, 11),
  mayDay: _fixed(5, 1),
  musicDay: _fixed(6, 21),
  epiphany: _fixed(1, 6),
  candlemas: _fixed(2, 2),
  mardiGras: _easterPlus(-47),
  ashWednesday: _easterPlus(-46),
  goodFriday: _easterPlus(-2),
  easterMonday: _easterPlus(1),
  ascension: _easterPlus(39),
  pentecost: _easterPlus(49),
  whitMonday: _easterPlus(50),
  mothersDayFr: _mothersDayFr,
  mothersDayUs: _nthSunday(5, 2),
  fathersDay: _nthSunday(6, 3),
  stPatrick: _fixed(3, 17),
  victory: _fixed(5, 8),
  assumption: _fixed(8, 15),
  boxingDay: _fixed(12, 26),
  independenceDay: _fixed(7, 4),
  blackFriday: _blackFriday,
  spring: _season("spring"),
  summer: _season("summer"),
  autumn: _season("autumn"),
  winter: _season("winter"),
};

export const EVENT_NAMES = {
  "new year": "newYear",
  "new years": "newYear",
  "new year's": "newYear",
  "new year's day": "newYear",
  "new years day": "newYear",
  "nouvel an": "newYear",
  "jour de l'an": "newYear",
  "new year's eve": "newYearsEve",
  "new years eve": "newYearsEve",
  nye: "newYearsEve",
  reveillon: "newYearsEve",
  "reveillon du nouvel an": "newYearsEve",
  "reveillon du jour de l'an": "newYearsEve",
  "saint-sylvestre": "newYearsEve",
  "saint sylvestre": "newYearsEve",
  christmas: "christmas",
  "christmas day": "christmas",
  xmas: "christmas",
  noel: "christmas",
  "christmas eve": "christmasEve",
  "reveillon de noel": "christmasEve",
  "veille de noel": "christmasEve",
  halloween: "halloween",
  "valentine's day": "valentines",
  "valentines day": "valentines",
  "valentine's": "valentines",
  valentines: "valentines",
  "saint-valentin": "valentines",
  "saint valentin": "valentines",
  easter: "easter",
  "easter sunday": "easter",
  paques: "easter",
  thanksgiving: "thanksgiving",
  "bastille day": "bastille",
  "fete nationale": "bastille",
  "quatorze juillet": "bastille",
  "14 juillet": "bastille",
  "1er mai": "mayDay",
  "11 novembre": "armistice",
  toussaint: "allSaints",
  "all saints day": "allSaints",
  "all saints' day": "allSaints",
  armistice: "armistice",
  "armistice day": "armistice",
  "remembrance day": "armistice",
  "may day": "mayDay",
  "fete du travail": "mayDay",
  "fete de la musique": "musicDay",
  "jour de noel": "christmas",
  "nuit de noel": "christmasEve",
  "soir de noel": "christmasEve",
  "nouvelle annee": "newYear",
  "la nouvelle annee": "newYear",
  "jour de la nouvelle annee": "newYear",
  "fin de l'annee": "newYearsEve",
  "fin d'annee": "newYearsEve",
  "31 decembre": "newYearsEve",
  "25 decembre": "christmas",
  "24 decembre": "christmasEve",
  "1er janvier": "newYear",
  "1 janvier": "newYear",
  "fete des amoureux": "valentines",
  "dimanche de paques": "easter",
  "fete de paques": "easter",
  "fete des rois": "epiphany",
  "jour des rois": "epiphany",
  epiphanie: "epiphany",
  epiphany: "epiphany",
  chandeleur: "candlemas",
  candlemas: "candlemas",
  "mardi gras": "mardiGras",
  "mercredi des cendres": "ashWednesday",
  "ash wednesday": "ashWednesday",
  "vendredi saint": "goodFriday",
  "good friday": "goodFriday",
  "lundi de paques": "easterMonday",
  "easter monday": "easterMonday",
  ascension: "ascension",
  "jeudi de l'ascension": "ascension",
  "ascension day": "ascension",
  pentecote: "pentecost",
  pentecost: "pentecost",
  whitsun: "pentecost",
  "lundi de pentecote": "whitMonday",
  "whit monday": "whitMonday",
  "fete des meres": "mothersDayFr",
  "fete des mamans": "mothersDayFr",
  "mother's day": "mothersDayUs",
  "mothers day": "mothersDayUs",
  "fete des peres": "fathersDay",
  "fete des papas": "fathersDay",
  "father's day": "fathersDay",
  "fathers day": "fathersDay",
  "saint patrick": "stPatrick",
  "saint-patrick": "stPatrick",
  "st patrick": "stPatrick",
  "st patrick's day": "stPatrick",
  "saint patrick's day": "stPatrick",
  "st. patrick's day": "stPatrick",
  "8 mai": "victory",
  "victoire 1945": "victory",
  "ve day": "victory",
  "15 aout": "assumption",
  assomption: "assumption",
  assumption: "assumption",
  "boxing day": "boxingDay",
  "independence day": "independenceDay",
  "fourth of july": "independenceDay",
  "4th of july": "independenceDay",
  "black friday": "blackFriday",
  spring: "spring",
  "first day of spring": "spring",
  "spring equinox": "spring",
  "march equinox": "spring",
  printemps: "spring",
  "premier jour du printemps": "spring",
  "equinoxe de printemps": "spring",
  summer: "summer",
  "first day of summer": "summer",
  "summer solstice": "summer",
  "june solstice": "summer",
  ete: "summer",
  "premier jour de l'ete": "summer",
  "solstice d'ete": "summer",
  autumn: "autumn",
  fall: "autumn",
  "first day of autumn": "autumn",
  "first day of fall": "autumn",
  "autumn equinox": "autumn",
  "autumnal equinox": "autumn",
  "fall equinox": "autumn",
  "september equinox": "autumn",
  automne: "autumn",
  "premier jour de l'automne": "autumn",
  "equinoxe d'automne": "autumn",
  winter: "winter",
  "first day of winter": "winter",
  "winter solstice": "winter",
  "december solstice": "winter",
  hiver: "winter",
  "premier jour de l'hiver": "winter",
  "solstice d'hiver": "winter",
};

export const isoDay = ({ y, m, d }) => `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export const validDate = (y, m, d) => {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

export const daysBetween = (from, to) => Math.round((Date.UTC(to.y, to.m - 1, to.d) - Date.UTC(from.y, from.m - 1, from.d)) / DAY_MS);

export const localDay = (now) => ({ y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() });

export const inRange = (year, today) => Math.abs(year - today.y) <= YEAR_SPAN;

const LOOKAHEAD_YEARS = 8;

export const nextOccurrence = (monthDay, today) => {
  for (let y = today.y; y <= today.y + LOOKAHEAD_YEARS; y += 1) {
    const [m, d] = monthDay(y);
    if (validDate(y, m, d) && daysBetween(today, { y, m, d }) >= 0) return { y, m, d };
  }
  return null;
};

export const lastOccurrence = (monthDay, today) => {
  for (let y = today.y; y >= today.y - LOOKAHEAD_YEARS; y -= 1) {
    const [m, d] = monthDay(y);
    if (validDate(y, m, d) && daysBetween(today, { y, m, d }) <= 0) return { y, m, d };
  }
  return null;
};

const _numeric = (text, lang) => {
  const match = text.match(/^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}))?$/);
  if (!match) return null;
  const [a, b] = [Number(match[1]), Number(match[2])];
  const dayFirst = a > 12 || (b <= 12 && lang === "fr");
  if (!dayFirst && !(b > 12 && a <= 12)) return null;
  const [d, m] = dayFirst ? [a, b] : [b, a];
  if (match[3]) {
    const y = Number(match[3]);
    return validDate(y, m, d) ? { y, m, d, explicit: true } : null;
  }
  return validDate(2000, m, d) ? { m, d, explicit: false } : null;
};

export const parseDate = (text, lang = "") => {
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const [y, m, d] = iso.slice(1).map(Number);
    return validDate(y, m, d) ? { y, m, d, explicit: true } : null;
  }
  if (/^\d{1,2}[/.]\d/.test(text)) return _numeric(text, lang);
  const dayFirst = text.match(/^(\d{1,2})(?:st|nd|rd|th|er)?\s+(?:of\s+)?(\p{L}+)\.?(?:,?\s+(\d{4}))?$/u);
  const monthFirst = text.match(/^(\p{L}+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/u);
  const parts = dayFirst
    ? { d: Number(dayFirst[1]), month: dayFirst[2], y: dayFirst[3] }
    : monthFirst
      ? { d: Number(monthFirst[2]), month: monthFirst[1], y: monthFirst[3] }
      : null;
  const m = parts && MONTHS[parts.month];
  if (!m) return null;
  if (parts.y) {
    const y = Number(parts.y);
    return validDate(y, m, parts.d) ? { y, m, d: parts.d, explicit: true } : null;
  }
  return validDate(2000, m, parts.d) ? { m, d: parts.d, explicit: false } : null;
};
