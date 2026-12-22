import { fold } from "../_kit/kit.js";

const EU = { open: "09:00", close: "17:30" };
const US = { tz: "America/New_York", open: "09:30", close: "16:00" };

export const INDICES = {
  cac40: { name: "CAC 40", symbol: "^FCHI", exchange: "Euronext Paris", tz: "Europe/Paris", ...EU, aliases: ["cac 40", "cac40", "cac"] },
  dax: { name: "DAX", symbol: "^GDAXI", exchange: "Xetra", tz: "Europe/Berlin", ...EU, aliases: ["dax", "dax 40", "dax40"] },
  stoxx50: {
    name: "Euro Stoxx 50",
    symbol: "^STOXX50E",
    exchange: "STOXX",
    tz: "Europe/Zurich",
    ...EU,
    aliases: ["euro stoxx 50", "euro stoxx", "stoxx 50", "sx5e"],
  },
  ftse100: {
    name: "FTSE 100",
    symbol: "^FTSE",
    exchange: "London Stock Exchange",
    tz: "Europe/London",
    open: "08:00",
    close: "16:30",
    aliases: ["ftse 100", "ftse100", "ftse", "footsie"],
  },
  spx: { name: "S&P 500", symbol: "^GSPC", exchange: "NYSE", ...US, aliases: ["s&p 500", "s&p500", "s&p", "sp500", "sp 500", "s and p 500", "spx"] },
  nasdaq: { name: "Nasdaq Composite", symbol: "^IXIC", exchange: "Nasdaq", ...US, aliases: ["nasdaq", "nasdaq composite"] },
  ndx: { name: "Nasdaq 100", symbol: "^NDX", exchange: "Nasdaq", ...US, aliases: ["nasdaq 100", "nasdaq100"] },
  dji: { name: "Dow Jones", symbol: "^DJI", exchange: "NYSE", ...US, aliases: ["dow jones", "dow jones industrial average", "dow", "djia"] },
  nikkei: {
    name: "Nikkei 225",
    symbol: "^N225",
    exchange: "Tokyo Stock Exchange",
    tz: "Asia/Tokyo",
    open: "09:00",
    close: "15:30",
    aliases: ["nikkei 225", "nikkei225", "nikkei"],
  },
  hsi: {
    name: "Hang Seng",
    symbol: "^HSI",
    exchange: "Hong Kong Exchanges",
    tz: "Asia/Hong_Kong",
    open: "09:30",
    close: "16:00",
    aliases: ["hang seng"],
  },
  ibex: { name: "IBEX 35", symbol: "^IBEX", exchange: "Bolsa de Madrid", tz: "Europe/Madrid", ...EU, aliases: ["ibex 35", "ibex35", "ibex"] },
  smi: { name: "SMI", symbol: "^SSMI", exchange: "SIX Swiss Exchange", tz: "Europe/Zurich", ...EU, aliases: ["swiss market index"] },
  aex: { name: "AEX", symbol: "^AEX", exchange: "Euronext Amsterdam", tz: "Europe/Amsterdam", ...EU, aliases: ["aex"] },
  bel20: { name: "BEL 20", symbol: "^BFX", exchange: "Euronext Brussels", tz: "Europe/Brussels", ...EU, aliases: ["bel 20", "bel20"] },
  ftsemib: { name: "FTSE MIB", symbol: "FTSEMIB.MI", exchange: "Borsa Italiana", tz: "Europe/Rome", ...EU, aliases: ["ftse mib", "ftsemib"] },
  tsx: {
    name: "S&P/TSX Composite",
    symbol: "^GSPTSE",
    exchange: "Toronto Stock Exchange",
    tz: "America/Toronto",
    open: "09:30",
    close: "16:00",
    aliases: ["s&p/tsx", "tsx"],
  },
};

const STRICT = { smi: ["smi"], hsi: ["hsi"], ndx: ["ndx"] };

const CITIES = {
  paris: "cac40",
  francfort: "dax",
  frankfurt: "dax",
  londres: "ftse100",
  "new york": "dji",
  "wall street": "dji",
  tokyo: "nikkei",
  "hong kong": "hsi",
  madrid: "ibex",
  milan: "ftsemib",
  zurich: "smi",
  amsterdam: "aex",
  bruxelles: "bel20",
  toronto: "tsx",
};

const QUALIFIED = { bourse: "cac40", "la bourse": "cac40", "wall street": "dji" };

const _key = (s) => s.replace(/\s+/g, "");

const LOOKUP = new Map(Object.entries(INDICES).flatMap(([id, i]) => i.aliases.map((a) => [_key(a), id])));
const STRICT_LOOKUP = new Map(Object.entries(STRICT).flatMap(([id, aliases]) => aliases.map((a) => [_key(a), id])));

const FR_SUFFIX =
  /\s+(?:aujourd'?hui|en direct|en temps reel|en ce moment|maintenant|actuel(?:le)?|ce matin|ce soir|a la (?:cloture|ouverture)|(?:a la |en )?cloture|(?:a l')?ouverture|en bourse|bourse|indice|cours(?: actuel)?|cotation|du jour)$/;
const EN_SUFFIX = /\s+(?:index|today|right now|now|live|quote|price|level|points|real time)$/;
const INDEXY = /^(?:index|indice|cours(?: actuel)?|cotation|quote|price|level|points)$/;
const QUESTION = /^(?:ou en est|comment va|comment se porte|comment evolue|quel est|quelle est|a combien est|combien vaut)\s+/;
const ARTICLE = /^(?:le |la |les |l' ?)/;
const LEAD =
  /^(?:(?:dernier|derniere)\s+)?(?<lead>cours|indice|bourse|niveau|valeur|cotation|cote|evolution|performance|tendance)(?:\s+(?:du|de la|des|de)\s+|\s+(?:de l'|d')\s*|\s+)(?=\S)/;
const INDEXY_LEAD = new Set(["cours", "indice", "niveau", "valeur", "cotation", "cote"]);

const _suffixes = (text, state) => {
  let q = text;
  for (let i = 0; i < 3; i++) {
    const fr = q.match(FR_SUFFIX);
    const en = fr ? null : q.match(EN_SUFFIX);
    const m = fr || en;
    if (!m || /(?:^|\s)(?:de|du|des|la|le|les|l'|d'|a|en)$/.test(q.slice(0, m.index))) break;
    const word = m[0].trim();
    if (fr) state.fr = true;
    else state.en = true;
    state.qualified = true;
    if (INDEXY.test(word)) state.indexy = true;
    q = q.slice(0, m.index);
  }
  return q;
};

const _leads = (text, state) => {
  let q = text;
  const question = q.match(QUESTION);
  if (question) {
    state.fr = state.qualified = true;
    q = q.slice(question[0].length);
  }
  for (let i = 0; i < 2; i++) {
    const article = q.match(ARTICLE);
    if (article) {
      state.fr = true;
      q = q.slice(article[0].length);
    } else if (/^the\s+/.test(q)) {
      state.en = true;
      q = q.replace(/^the\s+/, "");
    }
    const lead = q.match(LEAD);
    if (!lead) break;
    state.fr = state.qualified = true;
    state.lead = lead.groups.lead;
    if (INDEXY_LEAD.has(state.lead)) state.indexy = true;
    q = q.slice(lead[0].length);
  }
  return q;
};

export const parseIndexQuery = (query) => {
  const text = fold(query).replace(/^[\s"«»]+|[\s?!.,;:"«»]+$/g, "");
  if (!text || text.length > 60) return null;
  const state = { fr: false, en: false, qualified: false, indexy: false, lead: "" };
  const core = _leads(_suffixes(text, state), state).trim();
  const key = _key(core);
  let id = LOOKUP.get(key) || (state.indexy ? STRICT_LOOKUP.get(key) : undefined);
  if (!id && state.lead === "bourse" && CITIES[core]) id = CITIES[core];
  if (!id && state.qualified && QUALIFIED[core]) id = QUALIFIED[core];
  if (!id) return null;
  if (core === "bourse" || CITIES[core]) state.fr = state.fr || core !== "wall street";
  if (state.fr) return { id, lang: "fr" };
  return state.en ? { id, lang: "en" } : { id };
};
