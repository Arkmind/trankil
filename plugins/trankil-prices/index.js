import { SLOT_POSITIONS, esc, fold, localize, makeT, offerAiTools, proxyImage, queryLocale, source, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { normTokens } from "./lib/jsonld.js";
import { MIN_SHOPS, compareRows, initOffers, matchesProduct, money, readOffers } from "./lib/offers.js";

export { compareRows, matchesProduct };

const NS = "trankil-prices-slot";
const KIND = "prices";

const OF = "(?:(?:pour|du|des|de\\s+la|de|sur)\\s+|(?:de\\s+l|d)'\\s*)?";
const PATTERNS = [
  { lang: "fr", re: new RegExp(`^(?:(?:le|au)\\s+)?(?:meilleurs?\\s+prix|prix\\s+le\\s+plus\\s+bas|(?:le\\s+)?moins\\s+cher)\\s+${OF}(?<product>.+)$`, "d") },
  { lang: "fr", re: new RegExp(`^(?:comparer|comparez|comparaison|comparateur|comparatif)\\s+(?:(?:de|des)\\s+)?(?:(?:les|le)\\s+)?prix\\s+${OF}(?<product>.+)$`, "d") },
  { lang: "fr", re: /^(?:ou\s+(?:acheter|trouver)|acheter)\s+(?<product>.+)$/d },
  { lang: "fr", re: /^combien\s+(?:coute|coutent|vaut|valent)\s+(?<product>.+)$/d },
  { lang: "fr", re: new RegExp(`^(?:quel\\s+est\\s+le\\s+|quel\\s+)?prix\\s+${OF}(?<product>.+)$`, "d") },
  { lang: "fr", re: new RegExp(`^(?:tarifs?|promos?|promotions?|soldes?)\\s+${OF}(?<product>.+)$`, "d") },
  {
    lang: "fr",
    re: /^(?<product>.+?)\s+(?:(?:au\s+)?meilleurs?\s+prix|(?:le\s+)?moins\s+cher|pas\s+cher(?:e|s|es)?|prix(?:\s+le\s+plus\s+bas|\s+neuf)?|tarifs?|en\s+promo(?:tion)?|promos?|soldes?|combien\s+(?:ca\s+)?coute|comparer\s+(?:les\s+)?prix|comparateur(?:\s+de)?\s+prix|ou\s+(?:l'\s*)?acheter)$/d,
  },
  {
    lang: "en",
    re: /^(?:prices?(?:\s+(?:of|for))?|cheapest|buy|where\s+to\s+buy|compare\s+prices?(?:\s+(?:of|for|on))?|price\s+comparison(?:\s+(?:of|for))?|best\s+price\s+(?:for|on)|deals?\s+(?:on|for))\s+(?<product>.+)$/d,
  },
  { lang: "en", re: /^(?<product>.+?)\s+(?:best\s+price|lowest\s+price|cheapest|prices?|pricing|price\s+comparison|deals?|for\s+sale|on\s+sale)$/d },
];
const LEADING_ARTICLE = /^(?:(?:an?|the|un|une|le|la|les|des|du)\s+|l'\s*)/;

const PHRASE_STOPS = [
  /\bgrand\s+prix\b/,
  /\bprix\s+(?:nobel|goncourt|renaudot|femina|medicis|interallie|litteraire|cesar|lumiere|pulitzer)\b/,
  /\bprice\s+is\s+right\b/,
  /\bjuste\s+prix\b/,
  /\bcartes?\s+grises?\b/,
  /\belasticit/,
  /\bprix\s+de\s+revient\b/,
  /\bprice\s+index\b/,
  /\bindice\s+des\s+prix\b/,
  /\bcodes?\s+promo/,
  /\bpromo\s+codes?\b/,
  /\bcoupons?\b/,
];
const HARD_STOPS = new Set([
  "bitcoin", "btc", "eth", "ethereum", "crypto", "cryptos", "solana", "dogecoin", "xrp", "stock", "stocks", "share",
  "shares", "action", "actions", "bourse", "nasdaq", "cac", "dow", "ticker", "essence", "gasoil", "gazole", "diesel",
  "carburant", "carburants", "fuel", "petrol", "gas", "gaz", "electricite", "electricity", "kwh", "immobilier", "m2",
  "loyer", "loyers", "rent", "maison", "maisons", "appartement", "appartements", "house", "houses", "apartment",
  "terrain", "nobel", "goncourt", "elasticity", "inflation", "index", "indice", "barrel", "baril",
  "assurance", "assurances", "mutuelle", "insurance", "credit", "pret", "loan", "mortgage", "hypotheque", "billet", "billets",
  "vol", "vols", "flight", "flights", "avion", "hotel", "hotels", "nuit", "nuits", "train", "trains", "sncf", "vie",
  "mariage", "wedding", "permis", "salaire", "salary", "smic", "loyer", "location", "parking", "peage",
  "passeport", "passport", "amende", "amendes", "fourriere", "taxe", "taxes", "tax", "impot", "impots", "navigo", "metro",
]);
const SOFT_STOPS = new Set([
  "oil", "crude", "brent", "wti", "gold", "or", "silver", "argent", "copper", "cuivre", "platinum", "platine",
  "palladium", "wheat", "ble", "corn", "mais", "coffee", "cafe", "cocoa", "cacao", "sugar", "sucre", "lithium",
  "uranium", "ounce", "once", "oz", "gram", "gramme", "kilo", "kg", "today", "live", "spot", "per", "par", "the", "of",
  "de", "du", "la", "le", "l", "aujourd", "hui", "now", "current", "actuel", "cours", "comparateur", "comparer", "comparatif",
  "comparaison", "compare", "meilleur", "meilleurs", "best", "quel", "quels", "acheter", "promo", "promos", "soldes", "tarif",
  "tarifs", "moins", "plus", "bas", "cher", "cheap", "neuf", "occasion", "prix", "price", "prices",
]);

const NOTES = {
  free: tKey(NS, "notes.free"),
  used: tKey(NS, "notes.used"),
  refurbished: tKey(NS, "notes.refurbished"),
  preorder: tKey(NS, "notes.preorder"),
};

const KEYS_ART = `<span class="tk-prc-keys" aria-hidden="true">${"<span></span>".repeat(12)}</span>`;

const _foldChars = (raw) => {
  let folded = "";
  const at = [];
  for (const ch of raw) {
    at.push(folded.length);
    folded += ch
      .toLowerCase()
      .replace(/œ/g, "oe")
      .replace(/æ/g, "ae")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[’‘`´]/g, "'");
  }
  return { folded, chars: [...raw], at };
};

const _slice = (map, start, end) => {
  const from = map.at.findIndex((pos) => pos >= start);
  const to = map.at.findIndex((pos) => pos >= end);
  return map.chars.slice(from, to < 0 ? undefined : to).join("");
};

export const parseQuery = (query) => {
  const raw = String(query || "").trim().replace(/\s+/g, " ").replace(/[?!.]+$/, "").trim();
  const q = fold(raw);
  if (q.length < 4 || q.length > 80 || PHRASE_STOPS.some((re) => re.test(q))) return null;
  const map = _foldChars(raw);
  for (const { lang, re } of PATTERNS) {
    const match = q.match(re);
    if (!match) continue;
    const group = match.groups.product;
    const rest = group.slice(group.match(LEADING_ARTICLE)?.[0].length ?? 0);
    const bare = rest.trim();
    const start = match.indices.groups.product[0] + (group.length - rest.length) + (rest.length - rest.trimStart().length);
    const product = map.folded === q ? _slice(map, start, start + bare.length) : bare;
    const tokens = normTokens(product);
    if (!tokens.length || tokens.length > 6 || !/\p{L}/u.test(product)) return null;
    if (!tokens.some((t) => t.length >= 2)) return null;
    if (tokens.some((t) => HARD_STOPS.has(t)) || tokens.every((t) => SOFT_STOPS.has(t))) return null;
    return { product, tokens, lang };
  }
  return null;
};

const _rowHtml = (row, highlighted, locale) => {
  const notes = [
    row.free && NOTES.free,
    row.condition !== "new" && NOTES[row.condition],
    row.preorder && NOTES.preorder,
  ].filter(Boolean);
  const note = notes.length ? `<span class="tk-prc-note"> · ${notes.join(" · ")}</span>` : "";
  return `<a class="tk-panel${highlighted ? " tk-on" : ""} tk-row tk-prc-row" href="${esc(row.url)}" target="_blank" rel="noopener noreferrer">
<span class="tk-prc-shop">${esc(row.shop)}${note}</span><span class="tk-prc-price">${esc(money(row.price, row.currency, locale))}</span>
</a>`;
};

const _render = (tr, rows, context, locale) => {
  const byRank = [...rows].sort((a, b) => a.rank - b.rank);
  const lead = byRank[0];
  const image = proxyImage(context, byRank.find((r) => r.image)?.image);
  const sub = [...new Set([lead.brand, lead.category].filter(Boolean))].join(" · ");
  const highlight = rows.find((r) => r.condition === "new");
  const body = `<div class="tk-row tk-prc-head">
<span class="tk-prc-thumb">${image ? `<img src="${esc(image)}" alt="" loading="lazy" decoding="async">` : KEYS_ART}</span>
<div class="tk-prc-title"><h2 class="tk-h">${esc(lead.name)}</h2>${sub ? `<p class="tk-m">${esc(sub)}</p>` : ""}</div>
</div>
<div class="tk-prc-rows">${rows.map((r) => _rowHtml(r, r === highlight, locale)).join("")}</div>
<p class="tk-m">${tr("summary", { count: rows.length }, locale)}</p>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    body,
    src: source({ names: [tKey(NS, "source")], action: tKey(NS, "check") }),
  });
};

export const slot = {
  name: "Trankil · Prices",
  description: "Compares a product's price across the shop pages in your results, read from their schema.org data.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,
  waitForResults: true,

  init(ctx) {
    initOffers(ctx);
    offerAiTools(slot, { tools: toolsFor(slot) });
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    const results = context?.results;
    if (!parsed || !Array.isArray(results) || !results.length) return { html: "" };
    const locale = queryLocale(parsed.lang === "fr" ? "fr" : "", context?.locale);
    try {
      const found = await readOffers(results, context);
      const rows = compareRows(found, parsed.tokens, locale);
      if (rows.length < MIN_SHOPS) return { html: "" };
      return { html: localize(this, _render(makeT(this, NS), rows, context, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
