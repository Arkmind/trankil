import { fetchJson, safeUrl } from "../_kit/kit.js";
import { config } from "./config.js";
import { norm, titleMatches } from "./match.js";

export const STORE = "https://store.steampowered.com";
const GOG_CATALOG = "https://catalog.gog.com/v1/catalog";
const EXTRA_TIMEOUT_MS = 3000;
const MAX_CANDIDATES = 2;
const ADULT_DESCRIPTORS = new Set([3, 4]);
const MIN_REVIEWS = { strong: 100, weak: 1000, release: 1000, bare: 100 };
const DECK = { 3: "verified", 2: "playable", 1: "unsupported" };

const STEAM_LANGUAGES = {
  en: "english", fr: "french", de: "german", es: "spanish", it: "italian", pt: "portuguese", nl: "dutch",
  pl: "polish", ru: "russian", uk: "ukrainian", ja: "japanese", ko: "koreana", zh: "schinese", sv: "swedish",
  da: "danish", fi: "finnish", no: "norwegian", nb: "norwegian", tr: "turkish", cs: "czech", hu: "hungarian",
  el: "greek", ro: "romanian", th: "thai", vi: "vietnamese", bg: "bulgarian",
};
const DEFAULT_COUNTRIES = {
  en: "US", fr: "FR", de: "DE", es: "ES", it: "IT", pt: "PT", nl: "NL", pl: "PL", ru: "RU", uk: "UA", ja: "JP",
  ko: "KR", zh: "CN", sv: "SE", da: "DK", fi: "FI", no: "NO", nb: "NO", tr: "TR", cs: "CZ", hu: "HU", el: "GR",
  ro: "RO", th: "TH", vi: "VN", bg: "BG",
};

const GOG_LOCALES = { french: "fr-FR", german: "de-DE", polish: "pl-PL", russian: "ru-RU", brazilian: "pt-BR" };

export const storeRegion = (locale, override = "") => {
  const [lang, region] = String(locale || "en-US").split("-");
  const key = lang.toLowerCase();
  const country = override || (region && /^[A-Za-z]{2}$/.test(region) ? region : DEFAULT_COUNTRIES[key] || "US");
  const steamLang = key === "pt" && /^br$/i.test(region || "") ? "brazilian" : key === "zh" && /^(tw|hk)$/i.test(region || "") ? "tchinese" : STEAM_LANGUAGES[key] || "english";
  return { cc: country.toUpperCase(), lang: steamLang };
};

const _cached = async (cache, key, load) => {
  const hit = await cache?.get(key);
  if (hit) return hit.value;
  const value = await load();
  await cache?.set(key, { value });
  return value;
};

export const appDetails = (context, id, region) =>
  _cached(config().appCache, `app:${id}:${region.cc}:${region.lang}`, async () => {
    const data = await fetchJson(context, `${STORE}/api/appdetails?appids=${encodeURIComponent(id)}&cc=${region.cc}&l=${region.lang}`);
    const entry = data?.[String(id)];
    return entry?.success ? entry.data : null;
  });

const _search = (context, term, region) =>
  _cached(config().appCache, `search:${region.cc}:${norm(term)}`, async () => {
    const data = await fetchJson(context, `${STORE}/api/storesearch/?term=${encodeURIComponent(term)}&cc=${region.cc}&l=${region.lang}`);
    return (data?.items || []).filter((i) => i?.type === "app" && i.id && i.name).map((i) => ({ id: i.id, name: i.name }));
  });

export const deckStatus = (context, id) =>
  _cached(config().extraCache, `deck:${id}`, async () => {
    const data = await fetchJson(context, `${STORE}/saleaction/ajaxgetdeckappcompatibilityreport?nAppID=${encodeURIComponent(id)}&l=english`, {
      signal: AbortSignal.timeout(EXTRA_TIMEOUT_MS),
    });
    return DECK[data?.results?.resolved_category] || "";
  }).catch(() => "");

export const gogOffer = (context, name, region, currency) =>
  _cached(config().extraCache, `gog:${region.cc}:${currency}:${region.lang}:${norm(name)}`, async () => {
    const locale = GOG_LOCALES[region.lang] || "en-US";
    const params = `limit=5&query=${encodeURIComponent(`like:${norm(name)}`)}&productType=${encodeURIComponent("in:game")}&countryCode=${region.cc}&locale=${locale}&currencyCode=${currency}`;
    const data = await fetchJson(context, `${GOG_CATALOG}?${params}`, { signal: AbortSignal.timeout(EXTRA_TIMEOUT_MS) });
    const product = (data?.products || []).find((p) => norm(p?.title) === norm(name));
    const final = Number(product?.price?.finalMoney?.amount);
    const base = Number(product?.price?.baseMoney?.amount);
    const href = safeUrl(product?.storeLink);
    if (!product || !Number.isFinite(final) || product.price.finalMoney.currency !== currency) return null;
    if (!href || !/^https:\/\/www\.gog\.com\//.test(href)) return null;
    return { final, base: Number.isFinite(base) ? base : final, href };
  }).catch(() => null);

export const gameExtras = async (context, app, region) => {
  const { deck, gog } = config();
  const currency = app.price_overview?.currency;
  const hasPc = app.platforms?.windows || app.platforms?.linux;
  const [status, offer] = await Promise.all([
    deck && hasPc ? deckStatus(context, app.steam_appid) : "",
    gog && currency ? gogOffer(context, app.name, region, currency) : null,
  ]);
  return { deck: status, gog: offer };
};

const _isAdult = (app) => (app?.content_descriptors?.ids || []).some((id) => ADULT_DESCRIPTORS.has(Number(id)));

export const playable = (app) => app && app.type === "game" && app.name && !_isAdult(app);

const _reviews = (app) => Number(app?.recommendations?.total) || 0;

const _exact = (term, name) => norm(term) === norm(name);

const _sequelOrSubtitle = (term, name) => {
  const head = String(name).split(/\s*(?::|\s[-–—]\s)/)[0];
  if (head !== name && norm(head) === norm(term)) return true;
  const rest = norm(name).slice(norm(term).length).trim();
  return norm(name).startsWith(`${norm(term)} `) && /^(?:\d+|[ivx]+)(?: |$)/.test(rest);
};

export const fromSearch = async (context, parsed, region) => {
  const items = await _search(context, parsed.term, region);
  const exact = items.filter((i) => _exact(parsed.term, i.name));
  const loose = parsed.strength === "strong" ? items.filter((i) => !exact.includes(i) && titleMatches(parsed.term, [i.name]) && _sequelOrSubtitle(parsed.term, i.name)) : [];
  for (const item of [...exact, ...loose].slice(0, MAX_CANDIDATES)) {
    const app = await appDetails(context, item.id, region);
    if (!playable(app)) continue;
    if (_reviews(app) >= MIN_REVIEWS[parsed.strength]) return app;
    if (app.release_date?.coming_soon && parsed.strength !== "weak") return app;
  }
  return null;
};

export const money = (amount, currency, locale) => {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
};

export const steamPrice = (app) => {
  const p = app.price_overview;
  return p?.currency && Number.isFinite(p.final) ? { final: p.final / 100, base: (p.initial || p.final) / 100, currency: p.currency } : null;
};

export const discountOf = ({ final, base }) => (base > final ? Math.round((1 - final / base) * 100) : 0);
