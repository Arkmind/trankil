import { formatNumber } from "../_kit/kit.js";
import { cleanText, collect, imageUrl, isType, nameOf, normTokens, numberOf, publicUrl, siteHost } from "./jsonld.js";

const NS = "trankil-prices-slot";
const CACHE_TTL_MS = 60 * 60 * 1000;
const MAX_PAGES = 10;
const MAX_ROWS = 5;
const MAX_PRICE = 1e7;
const OUTLIER_RATIO = 4;
export const MIN_SHOPS = 2;
const FILLER = new Set(["the", "a", "an", "of", "for", "de", "du", "la", "le", "les", "l", "un", "une", "new", "neuf", "pour", "with", "avec"]);

const PRODUCT_TYPES = ["Product", "ProductGroup", "IndividualProduct", "ProductModel", "SomeProducts", "Vehicle", "Car"];
const LISTING_TYPES = ["CollectionPage", "SearchResultsPage", "ItemList"];
const VARIANTS = new Set(["pro", "max", "plus", "ultra", "mini", "lite", "se", "fe"]);
const UNITS = new Set(["go", "gb", "to", "tb", "mo", "mb", "mm", "cm", "m", "hz", "w", "v", "l", "g", "kg", "ml", "mp", "k", "p", "h", "x"]);
const LISTING_PATH = /\/(?:cat|c|r|ck|nav|search|recherche|s\d+)\/|\/l-\d+\.html$/i;
const STORE_TYPES = ["OnlineStore", "Store", "OnlineBusiness", "Organization", "Corporation", "LocalBusiness"];
const OUT_OF_STOCK = /OutOfStock|SoldOut|Discontinued/i;
const PRE_ORDER = /PreOrder|PreSale|BackOrder/i;
const EURO = new Set(["AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK"]);
const REGION_CURRENCY = { US: "USD", GB: "GBP", CH: "CHF", CA: "CAD", AU: "AUD", NZ: "NZD", JP: "JPY", SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN", CZ: "CZK", BR: "BRL", IN: "INR", MX: "MXN" };

const _env = { fetch: null, cache: null };

export function initOffers(ctx) {
  _env.fetch = ctx?.fetch ?? _env.fetch;
  _env.cache = ctx?.useCache?.(`ext:${ctx.pluginId || "trankil-prices"}:pages`, CACHE_TTL_MS) ?? null;
}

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
    aggregate: isType(node, ["AggregateOffer"]),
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

const _row = (page, nodes, item, { aggregate, ...best }) => ({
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
  const listing = nodes.some((n) => isType(n, LISTING_TYPES));
  const usable = (best) => best && !(listing && best.aggregate);
  for (const node of nodes) {
    if (!isType(node, PRODUCT_TYPES) || !cleanText(node.name)) continue;
    const offers = _offerNodes(node.offers, page.resolve);
    for (const variant of [].concat(node.hasVariant ?? [])) offers.push(..._offerNodes(page.resolve(variant)?.offers, page.resolve));
    const best = _cheapest(offers, page.resolve);
    if (usable(best)) return _row(page, nodes, node, best);
  }
  for (const node of nodes) {
    if (!isType(node, ["Offer", "AggregateOffer"])) continue;
    const item = page.resolve(node.itemOffered);
    const named = item && typeof item === "object" ? item : { name: node.name };
    const best = cleanText(named.name) ? _cheapest(_offerNodes(node, page.resolve), page.resolve) : null;
    if (usable(best)) return _row(page, nodes, named, best);
  }
  return null;
};

const _suffix = (rest) => /^[a-z]{1,2}$/.test(rest) && !UNITS.has(rest);

export const matchesProduct = (name, tokens) => {
  const words = normTokens(name);
  const compact = words.reduce((acc, w, i) => `${acc}${i && /\d/.test(words[i - 1]) && /^\d/.test(w) ? " " : ""}${w}`, "");
  const model = tokens.filter((t) => /\d/.test(t));
  const plain = tokens.filter((t) => !/\d/.test(t) && t.length >= 2 && !FILLER.has(t));
  if (!model.every((t) => new RegExp(`(?<![0-9])${t}(?![0-9])`).test(compact))) return false;
  if (words.some((w) => VARIANTS.has(w) && !tokens.includes(w))) return false;
  if (model.some((t) => t.length >= 2 && words.some((w) => w.startsWith(t) && _suffix(w.slice(t.length)) && !tokens.includes(w)))) return false;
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

export const compareRows = (found, tokens, locale, min = MIN_SHOPS) => {
  const matching = found.filter((row) => matchesProduct(row.name, tokens));
  if (matching.length < min) return [];
  const currency = _currency(matching, locale);
  const same = matching.filter((row) => row.currency === currency);
  const prices = same.map((r) => r.price);
  const floor = (same.length >= 3 ? _median(prices) : Math.max(...prices)) / OUTLIER_RATIO;
  const rows = same.filter((r) => r.price >= floor);
  if (rows.length < min) return [];
  return rows.sort((a, b) => a.price - b.price || a.rank - b.rank).slice(0, MAX_ROWS);
};

export const money = (value, currency, locale) => {
  const whole = Number.isInteger(value) ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {};
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency, ...whole }).format(value);
  } catch {
    return `${formatNumber(value, locale)} ${currency}`;
  }
};

const _page = (result) => {
  const url = publicUrl(result?.url);
  return url ? { host: siteHost(url.hostname), listing: LISTING_PATH.test(url.pathname) } : { host: "", listing: false };
};

export const productPagesFirst = (results) => {
  const list = (Array.isArray(results) ? results : []).map((result) => ({ result, ..._page(result) }));
  const products = new Set(list.filter((p) => p.host && !p.listing).map((p) => p.host));
  const kept = list.filter((p) => !p.listing || !products.has(p.host));
  return [...kept.filter((p) => !p.listing), ...kept.filter((p) => p.listing)].map((p) => p.result);
};

export const readOffers = (results, context = _env) =>
  collect(context, productPagesFirst(results), { cache: _env.cache, pick: _pick, max: MAX_PAGES, perHost: 1, ns: NS });
