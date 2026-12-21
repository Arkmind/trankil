import { SLOT_POSITIONS, chip, esc, fetchJson, fold, link, localize, makeT, proxyImage, queryLocale, safeUrl, source, tKey, widget } from "./_kit/kit.js";
import { findEvidence, isBareTitle, norm, titleMatches } from "./lib/match.js";

const NS = "trankil-game-slot";
const KIND = "game";
const STORE = "https://store.steampowered.com";
const GOG_CATALOG = "https://catalog.gog.com/v1/catalog";
const APP_TTL_MS = 60 * 60 * 1000;
const EXTRA_TTL_MS = 24 * 60 * 60 * 1000;
const EXTRA_TIMEOUT_MS = 3000;
const MAX_CANDIDATES = 2;
const MAX_DEVELOPERS = 2;
const MAX_GENRES = 3;
const ADULT_DESCRIPTORS = new Set([3, 4]);
const MIN_REVIEWS = { strong: 100, weak: 1000, release: 1000, bare: 100 };
const DECK = { 3: "verified", 2: "playable", 1: "unsupported" };

const STRONG =
  "video ?games?|games?|(?:le |un )?jeux? videos?|(?:le |un )?jeux?|pc game|jeux? (?:sur |pour )?pc|on steam|sur steam|steam deck|steam|" +
  "(?:la )?config(?:uration)? (?:requise|minimale|recommandee|mini|pc)|system requirements|soluce|solution|guide|trophees|succes";
const WEAK = "price|prices|(?:le |au )?prix|(?:le )?moins cher|pc|switch ?2?|ps5|ps4|playstation ?[45]?|xbox(?: series [xs])?|xbox one";
const RELEASE = "release date|(?:la )?date de sortie|(?:la )?sortie|sort quand|(?:c'est )?quand (?:sort|est-ce qu'il sort)";
const SUFFIX = new RegExp(`^(?<term>.+?) (?:(?<strong>${STRONG})|(?<weak>${WEAK})|(?<release>${RELEASE}))$`, "d");
const PREFIX = new RegExp(
  "^(?:(?<strong>(?:le |un )?jeux? videos? |(?:la )?config(?:uration)? (?:requise|minimale|recommandee|mini) (?:de |du |d'|pour )?(?:jeu )?|soluce (?:de |du |d')?)|" +
    "(?<jeu>(?:le |un )?jeu )|(?<steam>steam )|" +
    "(?<weak>(?:le )?prix (?:de |du |d')?(?:(?:le |du )?jeu )?)|" +
    "(?<release>(?:la )?date de sortie (?:de |du |d')?(?:(?:le |du )?jeu )?|(?:la )?sortie (?:de |du |d')?(?:(?:le |du )?jeu )?|quand sort (?:le jeu )?))(?<term>.+)$",
  "d",
);
const NOT_A_GAME = /^(?:de|du|des|d'|a|au|aux|en|pour|sur|avec|jeux?|games?|olympiques?|gratuits?|concours|societe|mots?|roles?|cartes?|des?|enfants?|ligne|plateau|video|videos|pc|console|switch|ps[45]|xbox|steam)(?: |$)/;
const GENERIC = /^(?:les |des |le |un |mon |meilleurs? )?jeux? (?:de |du |des |d'|a |au |aux |en |pour |sur |avec |olympiques|gratuits?|concours)/;
const FRENCH_WORDS = /\b(?:jeux?|vid[ée]os?|prix|sur steam|sortie|sort|quand|config|configuration|requise|minimale|recommand[ée]e|soluce|solution|troph[ée]es|succ[eè]s|moins cher|le|la|un|du|de|d')(?:\s|$|')/iu;

const PATTERNS = [
  ["steam", /store\.steampowered\.com\/(?:agecheck\/)?app\/(\d+)/i],
  ["steam", /steamcommunity\.com\/app\/(\d+)/i],
  ["steam", /steamdb\.info\/app\/(\d+)/i],
  ["steam", /protondb\.com\/app\/(\d+)/i],
  ["search", /gog\.com\/(?:[a-z]{2}\/)?game\/([\w-]+)/i],
  ["search", /igdb\.com\/games\/([\w-]+)/i],
  ["search", /metacritic\.com\/game\/([\w-]+)/i],
  ["search", /howlongtobeat\.com\/game\/(\d+)/i],
  ["search", /pcgamingwiki\.com\/wiki\/([^/?#]+)/i],
  ["search", /store\.epicgames\.com\/(?:[a-z-]+\/)?p\/([\w-]+)/i],
  ["search", /nintendo\.com\/(?:[a-z-]+\/)?store\/products\/([\w-]+)/i],
  ["search", /store\.playstation\.com\/(?:[a-z-]+\/)?(?:product|concept)\/([\w-]+)/i],
  ["search", /xbox\.com\/(?:[a-z-]+\/)?games\/store\/[\w-]+\/(\w+)/i],
];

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

let _appCache = null;
let _extraCache = null;
let _country = "";
let _gog = true;
let _deck = true;

const _cut = (raw, folded, [from, to]) => (raw.length === folded.length ? raw.slice(from, to) : folded.slice(from, to)).trim();

const _strength = (groups) => (groups.strong ? "strong" : groups.release ? "release" : groups.weak ? "weak" : groups.jeu || groups.steam ? "weak" : "");

const _keyword = (raw, folded, match) => {
  const [from, to] = match.indices.groups.term;
  const term = _cut(raw, folded, [from, to]);
  if (!term || NOT_A_GAME.test(fold(term)) || !(isBareTitle(term) || /^\d{1,4}$/.test(term))) return null;
  const words = raw.slice(0, from) + raw.slice(to);
  return { term, keyword: true, strength: _strength(match.groups), lang: FRENCH_WORDS.test(words) ? "fr" : "" };
};

export const parseQuery = (query) => {
  const raw = String(query || "").trim().replace(/\s+/g, " ").replace(/[’‘`´]/g, "'");
  const folded = fold(raw);
  if (GENERIC.test(folded)) return null;
  const suffix = folded.match(SUFFIX);
  if (suffix) return _keyword(raw, folded, suffix);
  const prefix = folded.match(PREFIX);
  if (prefix) return _keyword(raw, folded, prefix);
  return isBareTitle(raw) ? { term: raw, keyword: false, strength: "bare", lang: "" } : null;
};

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

const _details = (context, id, region) =>
  _cached(_appCache, `app:${id}:${region.cc}:${region.lang}`, async () => {
    const data = await fetchJson(context, `${STORE}/api/appdetails?appids=${encodeURIComponent(id)}&cc=${region.cc}&l=${region.lang}`);
    const entry = data?.[String(id)];
    return entry?.success ? entry.data : null;
  });

const _search = (context, term, region) =>
  _cached(_appCache, `search:${region.cc}:${norm(term)}`, async () => {
    const data = await fetchJson(context, `${STORE}/api/storesearch/?term=${encodeURIComponent(term)}&cc=${region.cc}&l=${region.lang}`);
    return (data?.items || []).filter((i) => i?.type === "app" && i.id && i.name).map((i) => ({ id: i.id, name: i.name }));
  });

const _deckStatus = (context, id) =>
  _cached(_extraCache, `deck:${id}`, async () => {
    const data = await fetchJson(context, `${STORE}/saleaction/ajaxgetdeckappcompatibilityreport?nAppID=${encodeURIComponent(id)}&l=english`, {
      signal: AbortSignal.timeout(EXTRA_TIMEOUT_MS),
    });
    return DECK[data?.results?.resolved_category] || "";
  }).catch(() => "");

const _gogOffer = (context, name, region, currency) =>
  _cached(_extraCache, `gog:${region.cc}:${currency}:${region.lang}:${norm(name)}`, async () => {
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

const _isAdult = (app) => (app?.content_descriptors?.ids || []).some((id) => ADULT_DESCRIPTORS.has(Number(id)));

const _playable = (app) => app && app.type === "game" && app.name && !_isAdult(app);

const _reviews = (app) => Number(app?.recommendations?.total) || 0;

const _exact = (term, name) => norm(term) === norm(name);

const _fromSearch = async (context, parsed, region) => {
  const items = await _search(context, parsed.term, region);
  const exact = items.filter((i) => _exact(parsed.term, i.name));
  const loose = parsed.strength === "strong" ? items.filter((i) => !exact.includes(i) && titleMatches(parsed.term, [i.name])) : [];
  for (const item of [...exact, ...loose].slice(0, MAX_CANDIDATES)) {
    const app = await _details(context, item.id, region);
    if (!_playable(app)) continue;
    if (_reviews(app) >= MIN_REVIEWS[parsed.strength]) return app;
    if (app.release_date?.coming_soon && parsed.strength !== "weak") return app;
  }
  return null;
};

const _resolve = async (context, parsed, results, region) => {
  const ev = findEvidence(results, PATTERNS);
  if (ev?.type === "steam") {
    const app = await _details(context, ev.id, region);
    if (_playable(app) && titleMatches(parsed.term, [app.name])) return app;
  }
  if (!parsed.keyword && ev?.type !== "search") return null;
  return _fromSearch(context, parsed, region);
};

const _money = (amount, currency, locale) => {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
};

const _priceCell = (tr, { final, base, currency }, locale) => {
  const off = base > final ? Math.round((1 - final / base) * 100) : 0;
  const deal = off > 0 ? `<span class="tk-tag tk-warm">${tr("discount", { percent: off }, locale)}</span><s class="tk-m">${esc(_money(base, currency, locale))}</s>` : "";
  return `<span class="tk-game-price">${deal}<span>${esc(_money(final, currency, locale))}</span></span>`;
};

const _steamPrice = (tr, app, locale) => {
  if (app.is_free) return `<span class="tk-game-price">${tr("free", {}, locale)}</span>`;
  const p = app.price_overview;
  if (p?.currency && Number.isFinite(p.final)) {
    return _priceCell(tr, { final: p.final / 100, base: (p.initial || p.final) / 100, currency: p.currency }, locale);
  }
  return `<span class="tk-game-price tk-m">${tr(app.release_date?.coming_soon ? "notYet" : "unavailable", {}, locale)}</span>`;
};

const _storeRow = (href, label, price) =>
  link(href, `<span class="tk-game-store-name">${label}</span>${price}`, "tk-row tk-game-store");

const HILLS = `<svg class="tk-game-hills" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 120 L0 80 Q60 60 110 82 T220 74 T330 86 T400 70 L400 120 Z"/><path d="M0 120 L0 98 Q80 84 160 100 T300 96 T400 92 L400 120 Z"/></svg>`;

const _render = (tr, app, extras, context, locale) => {
  const id = app.steam_appid;
  const storeHref = `${STORE}/app/${encodeURIComponent(id)}/`;
  const art = proxyImage(context, app.header_image);
  const developers = (app.developers || []).slice(0, MAX_DEVELOPERS).join(", ");
  const date = String(app.release_date?.date || "").trim();
  const when = app.release_date?.coming_soon
    ? tr("upcoming", { date: date || tr("tba", {}, locale) }, locale)
    : date
      ? tr("released", { date }, locale)
      : "";
  const genres = (app.genres || []).slice(0, MAX_GENRES).map((g) => g?.description).filter(Boolean).join(", ");
  const meta = [esc(developers), when, esc(genres)].filter(Boolean).join(" · ");
  const platforms = [
    app.platforms?.windows ? chip(tKey(NS, "platforms.windows"), { button: false }) : "",
    app.platforms?.mac ? chip(tKey(NS, "platforms.mac"), { button: false }) : "",
    app.platforms?.linux ? chip(tKey(NS, "platforms.linux"), { button: false }) : "",
    extras.deck ? chip(tKey(NS, `deck.${extras.deck}`), { button: false }) : "",
  ].join("");
  const currency = app.price_overview?.currency;
  const rows = [
    _storeRow(storeHref, "Steam", _steamPrice(tr, app, locale)),
    extras.gog && currency
      ? _storeRow(extras.gog.href, `GOG <span class="tk-m">· ${tKey(NS, "drmFree")}</span>`, _priceCell(tr, { ...extras.gog, currency }, locale))
      : "",
  ].join("");
  const body = `<div class="tk-game-banner${art ? " tk-game-art" : ""}">${HILLS}${art ? `<img src="${esc(art)}" alt="" loading="lazy">` : ""}<h2 class="tk-game-name">${esc(app.name)}</h2></div>
${meta ? `<p class="tk-m">${meta}</p>` : ""}
${platforms ? `<div class="tk-wrap tk-game-platforms">${platforms}</div>` : ""}
<div class="tk-game-stores">${rows}</div>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: { app: id },
    body,
    src: source({
      names: ["Steam", extras.gog && currency ? "GOG" : ""],
      action: tKey(NS, "history"),
      href: `https://steamdb.info/app/${encodeURIComponent(id)}/`,
    }),
  });
};

export const slot = {
  name: "Trankil · Video game",
  description: "\"hollow knight silksong\" shows the game: studio, release date, platforms, Steam Deck status and Steam and GOG prices.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,
  waitForResults: true,

  settingsSchema: [
    {
      key: "country",
      label: "Store country",
      type: "text",
      placeholder: "FR",
      description: "Two-letter country used for prices and currency. Empty: taken from the visitor's browser language.",
    },
    {
      key: "gog",
      label: "Compare with GOG",
      type: "toggle",
      default: "true",
      description: "Add the GOG price (DRM-free) when GOG sells the same game. One extra request to GOG's catalog.",
    },
    {
      key: "deck",
      label: "Show Steam Deck status",
      type: "toggle",
      default: "true",
      description: "Add the Steam Deck compatibility rating from the Steam store.",
    },
  ],

  configure(settings) {
    const country = String(settings?.country ?? "").trim();
    _country = /^[A-Za-z]{2}$/.test(country) ? country.toUpperCase() : "";
    _gog = String(settings?.gog ?? "true") === "true";
    _deck = String(settings?.deck ?? "true") === "true";
  },

  init(ctx) {
    const id = ctx?.pluginId || "trankil-game";
    _appCache = ctx?.useCache?.(`ext:${id}:apps`, APP_TTL_MS) ?? null;
    _extraCache = ctx?.useCache?.(`ext:${id}:extras`, EXTRA_TTL_MS) ?? null;
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    const region = storeRegion(locale, _country);
    try {
      const app = await _resolve(context, parsed, context?.results, region);
      if (!app) return { html: "" };
      const currency = app.price_overview?.currency;
      const hasPc = app.platforms?.windows || app.platforms?.linux;
      const [deck, gog] = await Promise.all([
        _deck && hasPc ? _deckStatus(context, app.steam_appid) : "",
        _gog && currency ? _gogOffer(context, app.name, region, currency) : null,
      ]);
      return { html: localize(this, _render(makeT(this, NS), app, { deck, gog }, context, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
