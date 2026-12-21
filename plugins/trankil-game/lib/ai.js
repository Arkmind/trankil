import { config, toolContext } from "./config.js";
import { STORE, discountOf, fromSearch, gameExtras, money, steamPrice, storeRegion } from "./steam.js";

const NS = "trankil-game-slot";
const MAX_TITLE = 120;
const MAX_ABOUT = 600;
const COUNTRY = /^[A-Za-z]{2}$/;
const PLATFORMS = [["windows", "Windows"], ["mac", "macOS"], ["linux", "Linux"]];
const ENTITIES = { "&amp;": "&", "&quot;": '"', "&#39;": "'", "&apos;": "'", "&lt;": "<", "&gt;": ">", "&nbsp;": " " };

const _text = (value, max = MAX_TITLE) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

const _dot = (line) => (/[.!?…]$/.test(line) ? line : `${line}.`);

const _country = (value) => (COUNTRY.test(String(value ?? "").trim()) ? String(value).trim().toUpperCase() : "");

const _say = (slot, key, vars, locale) => {
  const text = slot.t?.(`${NS}.${key}`, vars, locale);
  return typeof text === "string" && text !== `${NS}.${key}` ? text : "";
};

const _plain = (html) =>
  _text(String(html ?? "").replace(/<[^>]+>/g, " ").replace(/&(?:amp|quot|#39|apos|lt|gt|nbsp);/g, (m) => ENTITIES[m]), MAX_ABOUT);

const _priceText = (app, region) => {
  if (app.is_free) return "Free to play on Steam.";
  const price = steamPrice(app);
  if (!price) return app.release_date?.coming_soon ? "Not on sale on Steam yet." : `Not sold on Steam in ${region.cc}.`;
  const off = discountOf(price);
  return `Steam price in ${region.cc}: ${money(price.final, price.currency, "en-US")}${off ? ` (${off}% off, normally ${money(price.base, price.currency, "en-US")})` : ""}.`;
};

const _gameText = (app, extras, region) => {
  const date = _text(app.release_date?.date);
  const platforms = PLATFORMS.filter(([key]) => app.platforms?.[key]).map(([, name]) => name);
  const gog = extras.gog && steamPrice(app) ? `GOG price (DRM-free): ${money(extras.gog.final, steamPrice(app).currency, "en-US")}, ${extras.gog.href}` : "";
  return [
    `${app.name}, video game on Steam (app ${app.steam_appid}).`,
    app.developers?.length ? _dot(`Developer: ${app.developers.join(", ")}`) : "",
    app.publishers?.length ? _dot(`Publisher: ${app.publishers.join(", ")}`) : "",
    app.release_date?.coming_soon ? `Not released yet: ${date || "date to be announced"}.` : date ? `Released: ${date}.` : "",
    app.genres?.length ? `Genres: ${app.genres.map((g) => g?.description).filter(Boolean).join(", ")}.` : "",
    platforms.length ? `Platforms: ${platforms.join(", ")}.${extras.deck ? ` Steam Deck: ${extras.deck}.` : ""}` : "",
    _priceText(app, region),
    gog,
    app.recommendations?.total ? `Steam recommendations: ${app.recommendations.total}.` : "",
    app.metacritic?.score ? `Metacritic score: ${app.metacritic.score}.` : "",
    app.short_description ? `About: ${_plain(app.short_description)}` : "",
    `Store page: ${STORE}/app/${app.steam_appid}/`,
  ]
    .filter(Boolean)
    .join("\n");
};

const _priceSummary = (slot, app, locale) => {
  if (app.is_free) return _say(slot, "free", {}, locale);
  const price = steamPrice(app);
  if (!price) return _say(slot, app.release_date?.coming_soon ? "notYet" : "unavailable", {}, locale);
  const off = discountOf(price);
  return `${money(price.final, price.currency, locale)}${off ? ` (${_say(slot, "discount", { percent: off }, locale)})` : ""}`;
};

const _summary = (slot, app, locale) => [app.name, app.developers?.[0] || "", _priceSummary(slot, app, locale)].filter(Boolean).join(" · ");

const _sources = (app, extras) => [
  { title: `${app.name} on Steam`, url: `${STORE}/app/${app.steam_appid}/`, snippet: _plain(app.short_description), name: "Steam" },
  ...(extras.gog ? [{ title: `${app.name} on GOG`, url: extras.gog.href, snippet: "", name: "GOG" }] : []),
];

const _run = async (slot, args, ctx) => {
  const title = _text(args?.title);
  if (!title) return { text: "Call game_info with a title.", summary: "" };
  const context = toolContext(ctx?.signal);
  const region = storeRegion(ctx?.locale, _country(args?.country) || config().country);
  const app = await fromSearch(context, { term: title, strength: "strong" }, region);
  if (!app) return { text: `The Steam store has no well-known game called "${title}".`, summary: _say(slot, "ai.noGame", { title }, ctx?.locale) };
  const extras = await gameExtras(context, app, region);
  return { text: _gameText(app, extras, region), summary: _summary(slot, app, ctx?.locale), sources: _sources(app, extras) };
};

export const toolsFor = (slot) => [
  {
    name: "game_info",
    group: "games",
    use: "look up a video game: studio, release date, platforms, Steam and GOG price",
    description:
      "One video game from the Steam store: developer and publisher, release date (or that it is not out yet), genres, platforms and Steam Deck rating, the current Steam price in the user's country with any discount, the GOG price when GOG sells it, and a short description. Steam only: console-only games are not there.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "The game's title, like Hollow Knight: Silksong." },
        country: { type: "string", description: "Two-letter country code for prices (FR, US...), only when the user asks about another country than theirs." },
      },
      required: ["title"],
    },
    call: (args) => `steam.app(${JSON.stringify(_text(args?.title))}${_country(args?.country) ? `, ${_country(args.country)}` : ""})`,
    run: (args, ctx) => _run(slot, args, ctx),
  },
];
