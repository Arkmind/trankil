import { SLOT_POSITIONS, esc, fold, formatNumber, localize, makeT, proxyImage, queryLocale, source, tKey, widget } from "./_kit/kit.js";
import { cleanText, collect, imageUrl, isType, nameOf, normTokens, numberOf, siteHost } from "./lib/jsonld.js";

const NS = "trankil-prices-slot";
const KIND = "prices";
const CACHE_TTL_MS = 60 * 60 * 1000;
const MAX_PAGES = 8;
const MIN_SHOPS = 2;
const MAX_ROWS = 5;
const MAX_PRICE = 1e7;
const OUTLIER_RATIO = 4;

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
    re: /^(?:prices?\s+(?:of|for)|cheapest|buy|where\s+to\s+buy|compare\s+prices?(?:\s+(?:of|for|on))?|price\s+comparison(?:\s+(?:of|for))?|best\s+price\s+(?:for|on)|deals?\s+(?:on|for))\s+(?<product>.+)$/d,
  },
  { lang: "en", re: /^(?<product>.+?)\s+(?:best\s+price|lowest\s+price|cheapest|prices?|pricing|price\s+comparison|deals?|for\s+sale|on\s+sale)$/d },
];
const LEADING_ARTICLE = /^(?:(?:an?|the|un|une|le|la|les|des|du)\s+|l'\s*)/;

const PHRASE_STOPS = [
  /\bgrand\s+prix\b/,
  /\bprix\s+(?:nobel|goncourt|renaudot|femina|medicis|interallie|litteraire|cesar|lumiere|pulitzer)\b/,
  /\bprice\s+is\s+right\b/,
  /\bjuste\s+prix\b/,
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
]);
const SOFT_STOPS = new Set([
  "oil", "crude", "brent", "wti", "gold", "or", "silver", "argent", "copper", "cuivre", "platinum", "platine",
  "palladium", "wheat", "ble", "corn", "mais", "coffee", "cafe", "cocoa", "cacao", "sugar", "sucre", "lithium",
  "uranium", "ounce", "once", "oz", "gram", "gramme", "kilo", "kg", "today", "live", "spot", "per", "par", "the", "of",
  "de", "du", "la", "le", "l", "aujourd", "hui", "now", "current", "actuel", "cours", "comparateur", "comparer", "comparatif",
  "comparaison", "compare", "meilleur", "meilleurs", "best", "quel", "quels", "acheter", "promo", "promos", "soldes", "tarif",
  "tarifs", "moins", "plus", "bas", "cher", "cheap", "neuf", "occasion", "prix", "price", "prices",
]);
const FILLER = new Set(["the", "a", "an", "of", "for", "de", "du", "la", "le", "les", "l", "un", "une", "new", "neuf", "pour", "with", "avec"]);

const PRODUCT_TYPES = ["Product", "ProductGroup", "IndividualProduct", "ProductModel", "SomeProducts", "Vehicle", "Car"];
const STORE_TYPES = ["OnlineStore", "Store", "OnlineBusiness", "Organization", "Corporation", "LocalBusiness"];
const OUT_OF_STOCK = /OutOfStock|SoldOut|Discontinued/i;
const PRE_ORDER = /PreOrder|PreSale|BackOrder/i;
const EURO = new Set(["AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK"]);
const REGION_CURRENCY = { US: "USD", GB: "GBP", CH: "CHF", CA: "CAD", AU: "AUD", NZ: "NZD", JP: "JPY", SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN", CZ: "CZK", BR: "BRL", IN: "INR", MX: "MXN" };

const NOTES = {
  free: tKey(NS, "notes.free"),
  used: tKey(NS, "notes.used"),
  refurbished: tKey(NS, "notes.refurbished"),
  preorder: tKey(NS, "notes.preorder"),
};

const KEYS_ART = `<span class="tk-prc-keys" aria-hidden="true">${"<span></span>".repeat(12)}</span>`;

let _cache = null;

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

const _clip = (name) => cleanText(String(name || "").split(/\s+[|–—]\s+|\s+-\s+/)[0], 40);

const _siteName = (nodes, host) => {
  const site = nodes.find((n) => isType(n, ["WebSite"]) && typeof n.name === "string");
  if (site) return _clip(site.name);
  for (const node of nodes) {
    if (!isType(node, STORE_TYPES) || typeof node.name !== "string" || typeof node.url !== "string") continue;
    try {
      if (siteHost(new URL(node.url).hostname) === host) return _clip(node.name);
    } catch {
      continue;
    }
  }
  return "";
};

const _category = (value) => {
  const first = [].concat(value ?? []).find((v) => typeof v === "string") || "";
  return cleanText(first.split(/\s*[>/|]\s*/).filter(Boolean).pop(), 40);
};

const _offerNodes = (value, resolve, depth = 0) => {
  const node = resolve(value);
  if (!node || depth > 3) return [];
  if (Array.isArray(node)) return node.flatMap((v) => _offerNodes(v, resolve, depth + 1));
  if (typeof node !== "object") return [];
  return isType(node, ["AggregateOffer"]) && node.offers ? [..._offerNodes(node.offers, resolve, depth + 1), node] : [node];
};

const _freeShipping = (value, resolve) =>
  [].concat(value ?? []).some((detail) => {
    const rate = resolve(resolve(detail)?.shippingRate);
    return numberOf(rate?.value ?? rate?.price) === 0;
  });

const _offer = (node, resolve) => {
  const spec = resolve([].concat(node.priceSpecification ?? [])[0]);
  const price = numberOf(node.price ?? node.lowPrice ?? spec?.price);
  const currency = String(node.priceCurrency ?? spec?.priceCurrency ?? "").trim().toUpperCase();
  if (!Number.isFinite(price) || price <= 0 || price > MAX_PRICE || !/^[A-Z]{3}$/.test(currency)) return null;
  const availability = String(node.availability ?? "");
  if (OUT_OF_STOCK.test(availability)) return null;
  const condition = String(node.itemCondition ?? "");
  return {
    price,
    currency,
    condition: /Used|Damaged/i.test(condition) ? "used" : /Refurbished/i.test(condition) ? "refurbished" : "new",
    preorder: PRE_ORDER.test(availability),
    free: _freeShipping(node.shippingDetails, resolve),
  };
};

const _cheapest = (offers, resolve) =>
  offers
    .map((o) => _offer(o, resolve))
    .filter(Boolean)
    .sort((a, b) => a.price - b.price)[0] ?? null;

const _row = (page, nodes, item, best) => ({
  name: cleanText(item.name, 120),
  brand: nameOf(item.brand, page.resolve, 40),
  category: _category(item.category),
  image: imageUrl(item.image, page.url, page.resolve),
  shop: _siteName(nodes, page.host) || page.host,
  url: page.url,
  host: page.host,
  ...best,
});

const _pick = (nodes, page) => {
  for (const node of nodes) {
    if (!isType(node, PRODUCT_TYPES) || !cleanText(node.name)) continue;
    const offers = _offerNodes(node.offers, page.resolve);
    for (const variant of [].concat(node.hasVariant ?? [])) offers.push(..._offerNodes(page.resolve(variant)?.offers, page.resolve));
    const best = _cheapest(offers, page.resolve);
    if (best) return _row(page, nodes, node, best);
  }
  for (const node of nodes) {
    if (!isType(node, ["Offer", "AggregateOffer"])) continue;
    const item = page.resolve(node.itemOffered);
    const named = item && typeof item === "object" ? item : { name: node.name };
    const best = cleanText(named.name) ? _cheapest(_offerNodes(node, page.resolve), page.resolve) : null;
    if (best) return _row(page, nodes, named, best);
  }
  return null;
};

export const matchesProduct = (name, tokens) => {
  const words = normTokens(name);
  const compact = words.join("");
  const model = tokens.filter((t) => /\d/.test(t));
  const plain = tokens.filter((t) => !/\d/.test(t) && t.length >= 2 && !FILLER.has(t));
  if (!model.every((t) => new RegExp(`(?<![0-9])${t}(?![0-9])`).test(compact))) return false;
  const hits = plain.filter((t) => words.includes(t) || (t.length >= 4 && compact.includes(t))).length;
  return hits >= Math.ceil(plain.length / 2);
};

const _localeCurrency = (locale) => {
  try {
    const region = new Intl.Locale(locale).maximize().region;
    return EURO.has(region) ? "EUR" : REGION_CURRENCY[region] || "";
  } catch {
    return "";
  }
};

const _currency = (rows, locale) => {
  const counts = new Map();
  for (const row of rows) counts.set(row.currency, (counts.get(row.currency) || 0) + 1);
  const top = Math.max(...counts.values());
  const tied = [...counts.keys()].filter((c) => counts.get(c) === top);
  const preferred = _localeCurrency(locale);
  return tied.includes(preferred) ? preferred : [...rows].sort((a, b) => a.rank - b.rank).find((r) => tied.includes(r.currency)).currency;
};

const _median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

export const compareRows = (found, tokens, locale) => {
  const matching = found.filter((row) => matchesProduct(row.name, tokens));
  if (matching.length < MIN_SHOPS) return [];
  const currency = _currency(matching, locale);
  let rows = matching.filter((row) => row.currency === currency);
  if (rows.length >= 3) {
    const floor = _median(rows.map((r) => r.price)) / OUTLIER_RATIO;
    rows = rows.filter((r) => r.price >= floor);
  }
  return rows.sort((a, b) => a.price - b.price || a.rank - b.rank).slice(0, MAX_ROWS);
};

const _money = (value, currency, locale) => {
  const whole = Number.isInteger(value) ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {};
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency, ...whole }).format(value);
  } catch {
    return `${formatNumber(value, locale)} ${currency}`;
  }
};

const _rowHtml = (row, highlighted, locale) => {
  const notes = [
    row.free && NOTES.free,
    row.condition !== "new" && NOTES[row.condition],
    row.preorder && NOTES.preorder,
  ].filter(Boolean);
  const note = notes.length ? `<span class="tk-prc-note"> · ${notes.join(" · ")}</span>` : "";
  return `<a class="tk-panel${highlighted ? " tk-on" : ""} tk-row tk-prc-row" href="${esc(row.url)}" target="_blank" rel="noopener noreferrer">
<span class="tk-prc-shop">${esc(row.shop)}${note}</span><span class="tk-prc-price">${esc(_money(row.price, row.currency, locale))}</span>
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
    _cache = ctx.useCache?.(`ext:${ctx.pluginId || "trankil-prices"}:pages`, CACHE_TTL_MS) ?? null;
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
      const found = await collect(context, results, { cache: _cache, pick: _pick, max: MAX_PAGES, perHost: 1, ns: NS });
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
