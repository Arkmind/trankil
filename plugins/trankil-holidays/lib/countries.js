export const COUNTRY_CODES = Object.freeze(
  ("AD AG AI AL AM AO AR AT AU AW AX BA BB BD BE BF BG BH BI BJ BL BM BO BQ BR BS BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GW GY HK HN HR HT HU ID IE IM IQ IS IT JE JM JP KE KH KI KM KN KR KY KZ LC LI LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MN MP MQ MR MS MT MW MX MZ NA NC NE NF NG NI NL NO NR NU NZ PA PE PF PG PH PL PM PN PR PT PW PY RO RS RU RW SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TK TN TO TR TT TV TZ UA UG US UY VA VC VE VG VI VN VU WF WS YE ZA ZM ZW").split(" "),
);

export const COUNTRIES = new Set(COUNTRY_CODES);

const ALIASES = {
  uk: "GB", "u.k.": "GB", britain: "GB", "great britain": "GB", england: "GB", scotland: "GB", wales: "GB",
  angleterre: "GB", "grande-bretagne": "GB", "grande bretagne": "GB", ecosse: "GB",
  us: "US", usa: "US", "u.s.": "US", "u.s.a.": "US", america: "US", "united states of america": "US", amerique: "US",
  "etats unis": "US", "the netherlands": "NL", holland: "NL", hollande: "NL", "pays bas": "NL",
  "south korea": "KR", korea: "KR", "coree du sud": "KR", coree: "KR", czechia: "CZ", "czech republic": "CZ",
  "republique tcheque": "CZ", tchequie: "CZ", "the philippines": "PH", russia: "RU", "ivory coast": "CI",
  "cote d'ivoire": "CI", "dr congo": "CD", "rd congo": "CD", "republic of the congo": "CG", vatican: "VA",
  "vatican city": "VA", macedonia: "MK", "north macedonia": "MK", "hong kong": "HK", swaziland: "SZ", eswatini: "SZ",
  "nouvelle zelande": "NZ", "afrique du sud": "ZA", "the bahamas": "BS", bahamas: "BS", "the gambia": "GM",
  "cabo verde": "CV", "cape verde": "CV", "sao tome": "ST", "st lucia": "LC", "saint lucia": "LC",
  alsace: "FR", "alsace-moselle": "FR", moselle: "FR", "metropole": "FR", quebec: "CA", ontario: "CA", vaud: "CH", "canton de vaud": "CH", "canton de geneve": "CH", geneva: "CH", wallonie: "BE",
  flandre: "BE", bruxelles: "BE", geneve: "CH", "suisse romande": "CH", romandie: "CH", "pays de galles": "GB",
  "irlande du nord": "GB", "northern ireland": "GB", "etats-unis": "US", "royaume-uni": "GB", "royaume uni": "GB",
};

const DEMONYMS = {
  french: "FR", francais: "FR", francaise: "FR", british: "GB", english: "GB", britannique: "GB",
  anglais: "GB", german: "DE", allemand: "DE", allemands: "DE", spanish: "ES", espagnol: "ES", espagnols: "ES",
  italian: "IT", italien: "IT", italiens: "IT", belgian: "BE", belge: "BE", belges: "BE", swiss: "CH", suisse: "CH",
  suisses: "CH", dutch: "NL", neerlandais: "NL", american: "US", americain: "US", americains: "US", canadian: "CA",
  canadien: "CA", canadiens: "CA", irish: "IE", irlandais: "IE", portuguese: "PT", portugais: "PT", austrian: "AT",
  autrichien: "AT", autrichiens: "AT", polish: "PL", polonais: "PL", swedish: "SE", suedois: "SE", danish: "DK",
  danois: "DK", norwegian: "NO", norvegien: "NO", norvegiens: "NO", finnish: "FI", finlandais: "FI", greek: "GR",
  grec: "GR", grecs: "GR", japanese: "JP", japonais: "JP", australian: "AU", australien: "AU", australiens: "AU",
  luxembourgish: "LU", luxembourgeois: "LU", monegasque: "MC", monegasques: "MC", moroccan: "MA", marocain: "MA",
  marocains: "MA", tunisian: "TN", tunisien: "TN", tunisiens: "TN", algerian: "DZ", algerien: "DZ", algeriens: "DZ",
  mexican: "MX", mexicain: "MX", mexicains: "MX", brazilian: "BR", bresilien: "BR", bresiliens: "BR",
};

const _fold = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[’`]/g, "'")
    .toLowerCase()
    .replace(/[-–]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const _names = () => {
  const map = new Map();
  for (const lang of ["en", "fr", "de", "es", "it", "nl"]) {
    let names = null;
    try {
      names = new Intl.DisplayNames([lang], { type: "region" });
    } catch {
      continue;
    }
    for (const code of COUNTRY_CODES) {
      const name = names.of(code);
      if (!name || name === code) continue;
      const folded = _fold(name);
      if (!map.has(folded)) map.set(folded, code);
      const short = folded.replace(/\s*\(.*\)$/, "").replace(/^(the|la|le|les|l') /, "");
      if (!map.has(short)) map.set(short, code);
    }
  }
  for (const [alias, code] of Object.entries(ALIASES)) map.set(_fold(alias), code);
  for (const [name, code] of Object.entries(DEMONYMS)) map.set(_fold(name), code);
  for (const code of COUNTRY_CODES) map.set(code.toLowerCase(), code);
  for (const word of ["in", "it", "is", "to", "at", "be", "by", "no", "me", "my", "so", "do", "am", "an", "as", "pe", "ne", "la", "le", "de", "et", "il", "ma", "mo"]) {
    map.delete(word);
  }
  return map;
};

const NAMES = _names();

export const countryCode = (raw) => NAMES.get(_fold(raw)) || null;

export const REGIONS = {
  "GB-ENG": { en: "England", fr: "Angleterre" },
  "GB-SCT": { en: "Scotland", fr: "Écosse" },
  "GB-WLS": { en: "Wales", fr: "Pays de Galles" },
  "GB-NIR": { en: "Northern Ireland", fr: "Irlande du Nord" },
  "CA-QC": { en: "Quebec", fr: "Québec", lang: "fr" },
  "CA-ON": { en: "Ontario", fr: "Ontario" },
  "CH-GE": { en: "Geneva", fr: "Genève", lang: "fr" },
  "CH-VD": { en: "Vaud", fr: "Vaud", lang: "fr" },
};

const REGION_ALIASES = {
  england: "GB-ENG", angleterre: "GB-ENG", scotland: "GB-SCT", ecosse: "GB-SCT", wales: "GB-WLS",
  "pays de galles": "GB-WLS", "northern ireland": "GB-NIR", "irlande du nord": "GB-NIR", quebec: "CA-QC",
  ontario: "CA-ON", geneve: "CH-GE", geneva: "CH-GE", "canton de geneve": "CH-GE", vaud: "CH-VD", "canton de vaud": "CH-VD",
};

export const regionCode = (raw) => REGION_ALIASES[_fold(raw)] || null;

export const regionName = (code, locale) => REGIONS[code]?.[String(locale).toLowerCase().startsWith("fr") ? "fr" : "en"] || "";

export const namedIn = (counties, lang) => Array.isArray(counties) && counties.length > 0 && counties.every((c) => REGIONS[c]?.lang === lang);

const NATIONS = { GB: ["GB-ENG", "GB-NIR", "GB-SCT", "GB-WLS"] };

export const nationwide = (country, counties) => Boolean(NATIONS[country] && Array.isArray(counties) && NATIONS[country].every((c) => counties.includes(c)));
