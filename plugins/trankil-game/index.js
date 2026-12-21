import { SLOT_POSITIONS, chip, esc, fold, link, localize, makeT, offerAiTools, proxyImage, queryLocale, source, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { applySettings, config, setRuntime } from "./lib/config.js";
import { findEvidence, isBareTitle, titleMatches } from "./lib/match.js";
import { STORE, appDetails, discountOf, fromSearch, gameExtras, money, playable, steamPrice, storeRegion } from "./lib/steam.js";

export { storeRegion } from "./lib/steam.js";

const NS = "trankil-game-slot";
const KIND = "game";
const MAX_DEVELOPERS = 2;
const MAX_GENRES = 3;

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

const _resolve = async (context, parsed, results, region) => {
  const ev = findEvidence(results, PATTERNS);
  if (ev?.type === "steam") {
    const app = await appDetails(context, ev.id, region);
    if (playable(app) && titleMatches(parsed.term, [app.name])) return app;
  }
  if (!parsed.keyword && ev?.type !== "search") return null;
  return fromSearch(context, parsed, region);
};

const _priceCell = (tr, { final, base, currency }, locale) => {
  const off = discountOf({ final, base });
  const deal = off > 0 ? `<span class="tk-tag tk-warm">${tr("discount", { percent: off }, locale)}</span><s class="tk-m">${esc(money(base, currency, locale))}</s>` : "";
  return `<span class="tk-game-price">${deal}<span>${esc(money(final, currency, locale))}</span></span>`;
};

const _steamPrice = (tr, app, locale) => {
  if (app.is_free) return `<span class="tk-game-price">${tr("free", {}, locale)}</span>`;
  const price = steamPrice(app);
  if (price) return _priceCell(tr, price, locale);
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
    applySettings(settings);
  },

  init(ctx) {
    setRuntime(ctx);
    offerAiTools(slot, { tools: toolsFor(slot) });
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    const region = storeRegion(locale, config().country);
    try {
      const app = await _resolve(context, parsed, context?.results, region);
      if (!app) return { html: "" };
      const extras = await gameExtras(context, app, region);
      return { html: localize(this, _render(makeT(this, NS), app, extras, context, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
