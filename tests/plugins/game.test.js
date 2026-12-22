import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-game");
const { parseQuery, storeRegion } = mod;

const HEADER = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1030300/825cc71ed73a41c2c172be2ed8c4d970838a4720/header.jpg?t=1797001238";

const SILKSONG = {
  type: "game",
  name: "Hollow Knight: Silksong",
  steam_appid: 1030300,
  is_free: false,
  developers: ["Team Cherry"],
  price_overview: { currency: "USD", initial: 1999, final: 1499, discount_percent: 25, initial_formatted: "$19.99", final_formatted: "$14.99" },
  platforms: { windows: true, mac: true, linux: true },
  release_date: { coming_soon: false, date: "Sep 4, 2025" },
  genres: [
    { id: "1", description: "Action" },
    { id: "25", description: "Adventure" },
    { id: "23", description: "Indie" },
    { id: "3", description: "RPG" },
  ],
  header_image: HEADER,
  recommendations: { total: 412116 },
  content_descriptors: { ids: [], notes: null },
};

const CELESTE = {
  ...SILKSONG,
  name: "Celeste",
  steam_appid: 504230,
  developers: ["Maddy Makes Games Inc."],
  price_overview: { currency: "USD", initial: 1999, final: 1999, discount_percent: 0 },
  release_date: { coming_soon: false, date: "Jan 25, 2018" },
  recommendations: { total: 80000 },
};

const APP = (app) => ({ [String(app.steam_appid)]: { success: true, data: app } });

const SEARCH_CELESTE = {
  total: 2,
  items: [
    { type: "app", name: "Celeste", id: 504230, price: { currency: "USD", initial: 1999, final: 1999 } },
    { type: "app", name: "Celeste Soundtrack", id: 1092840, price: { currency: "USD", initial: 899, final: 224 } },
  ],
};

const DECK_VERIFIED = { success: 1, results: { appid: 1030300, resolved_category: 3, resolved_items: [] } };

const GOG = {
  products: [
    {
      id: "1558393671",
      slug: "hollow_knight_silksong",
      title: "Hollow Knight: Silksong",
      productType: "game",
      storeLink: "https://www.gog.com/en/game/hollow_knight_silksong",
      price: {
        final: "$14.99",
        base: "$19.99",
        discount: "-25%",
        finalMoney: { amount: "14.99", currency: "USD", discount: "5.00" },
        baseMoney: { amount: "19.99", currency: "USD" },
      },
    },
  ],
};

const steam = (extra = []) =>
  fakeFetch([
    [/appdetails\?appids=1030300&cc=US&l=english/, APP(SILKSONG)],
    [/appdetails\?appids=504230&cc=US&l=english/, APP(CELESTE)],
    [/storesearch\/\?term=celeste&cc=US&l=english/, SEARCH_CELESTE],
    [/ajaxgetdeckappcompatibilityreport\?nAppID=1030300/, DECK_VERIFIED],
    [/ajaxgetdeckappcompatibilityreport/, { success: 1, results: { resolved_category: 0 } }],
    [/catalog\.gog\.com\/v1\/catalog\?.*query=like%3Ahollow%20knight%20silksong.*countryCode=US.*currencyCode=USD/, GOG],
    [/catalog\.gog\.com/, { products: [] }],
    ...extra,
  ]);

const STEAM_RESULT = [
  { url: "https://en.wikipedia.org/wiki/Hollow_Knight:_Silksong", title: "Hollow Knight: Silksong - Wikipedia", snippet: "", source: "" },
  { url: "https://store.steampowered.com/app/1030300/Hollow_Knight_Silksong/", title: "Hollow Knight: Silksong on Steam", snippet: "", source: "" },
];

const html = async (query, ctx) => resolveTemplates((await slot.execute(query, fakeContext(ctx))).html, bank);

afterEach(() => slot.configure({}));

describe("trankil-game parsing", () => {
  test.each([
    ["hollow knight silksong", { term: "hollow knight silksong", keyword: false, strength: "bare", lang: "" }],
    ["celeste game", { term: "celeste", keyword: true, strength: "strong", lang: "" }],
    ["elden ring jeu vidéo", { term: "elden ring", keyword: true, strength: "strong", lang: "fr" }],
    ["hollow knight silksong steam deck", { term: "hollow knight silksong", keyword: true, strength: "strong", lang: "" }],
    ["hades prix", { term: "hades", keyword: true, strength: "weak", lang: "fr" }],
    ["hades switch", { term: "hades", keyword: true, strength: "weak", lang: "" }],
    ["jeu hades", { term: "hades", keyword: true, strength: "weak", lang: "fr" }],
    ["elden ring release date", { term: "elden ring", keyword: true, strength: "release", lang: "" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    ["jeu elden ring", "elden ring", "weak"],
    ["Jeu Elden Ring", "Elden Ring", "weak"],
    ["le jeu elden ring", "elden ring", "weak"],
    ["jeu vidéo elden ring", "elden ring", "strong"],
    ["jeu video elden ring", "elden ring", "strong"],
    ["elden ring jeu", "elden ring", "strong"],
    ["elden ring jeux video", "elden ring", "strong"],
    ["elden ring sur steam", "elden ring", "strong"],
    ["elden ring configuration requise", "elden ring", "strong"],
    ["config requise elden ring", "elden ring", "strong"],
    ["elden ring soluce", "elden ring", "strong"],
    ["elden ring prix", "elden ring", "weak"],
    ["prix elden ring", "elden ring", "weak"],
    ["prix du jeu elden ring", "elden ring", "weak"],
    ["prix d’elden ring", "elden ring", "weak"],
    ["elden ring moins cher", "elden ring", "weak"],
    ["elden ring date de sortie", "elden ring", "release"],
    ["date de sortie elden ring", "elden ring", "release"],
    ["sortie elden ring", "elden ring", "release"],
    ["quand sort elden ring", "elden ring", "release"],
  ])("French: %s", (query, term, strength) => {
    expect(slot.trigger(query)).toBe(true);
    expect(parseQuery(query)).toEqual({ term, keyword: true, strength, lang: "fr" });
  });

  test.each(["jeux de fromsoftware", "jeu de société", "jeu de societe", "jeu de mots", "jeux olympiques", "jeu de rôle", "jeux gratuits", "jeux vidéo gratuits", "jeu concours", "jeu pc", "les jeux en ligne"])(
    "French generic searches are not a game: %s",
    (query) => {
      expect(slot.trigger(query)).toBe(false);
    },
  );

  test.each([
    "weather tomorrow",
    "how old is charlie cox",
    "what is the best game of 2025",
    "2+2",
    "https://store.steampowered.com/app/1030300/",
    "steampowered.com",
    "where can i buy a nintendo switch 2 near me tonight",
    "",
  ])("does not trigger on %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("store region follows the locale, or the setting", () => {
    expect(storeRegion("fr-FR")).toEqual({ cc: "FR", lang: "french" });
    expect(storeRegion("fr")).toEqual({ cc: "FR", lang: "french" });
    expect(storeRegion("pt-BR")).toEqual({ cc: "BR", lang: "brazilian" });
    expect(storeRegion("de-AT", "CH")).toEqual({ cc: "CH", lang: "german" });
  });
});

describe("trankil-game rendering", () => {
  test("a Steam result resolves a bare title by app id", async () => {
    const fetch = steam();
    const out = await html("hollow knight silksong", { fetch, results: STEAM_RESULT });
    expect(fetch.calls.map((c) => new URL(c.url).host).sort()).toEqual(["catalog.gog.com", "store.steampowered.com", "store.steampowered.com"]);
    expect(out).toContain('data-tk="game"');
    expect(out).toContain('<h2 class="tk-game-name">Hollow Knight: Silksong</h2>');
    expect(out).toContain(`/api/proxy/image?url=${encodeURIComponent(HEADER)}`);
    expect(out).toContain("Team Cherry · Released Sep 4, 2025 · Action, Adventure, Indie");
    expect(out).not.toContain("RPG");
    expect(out).toContain(">Windows<");
    expect(out).toContain(">macOS<");
    expect(out).toContain(">Linux<");
    expect(out).toContain(">Steam Deck verified<");
    expect(out).toContain('href="https://store.steampowered.com/app/1030300/"');
    expect(out).toContain("−25%");
    expect(out).toContain("<s class=\"tk-m\">$19.99</s>");
    expect(out).toContain("$14.99");
    expect(out).toContain("DRM-free");
    expect(out).toContain('href="https://www.gog.com/en/game/hollow_knight_silksong"');
    expect(out).toContain("<span>Steam · GOG</span>");
    expect(out).toContain('href="https://steamdb.info/app/1030300/"');
    expect(out).toContain("Price history");
  });

  test("a keyword query searches the Steam store and keeps the exact title", async () => {
    const fetch = steam();
    const out = await html("celeste game", { fetch });
    expect(out).toContain('<h2 class="tk-game-name">Celeste</h2>');
    expect(out).toContain("$19.99");
    expect(out).not.toContain("−");
    expect(out).not.toContain("Steam Deck");
    expect(out).not.toContain("GOG");
    expect(out).toContain("<span>Steam</span>");
  });

  test("a bare query without game results renders nothing and calls nothing", async () => {
    const fetch = steam();
    const results = [{ url: "https://en.wikipedia.org/wiki/Celeste", title: "Celeste", snippet: "", source: "" }];
    expect(await html("celeste", { fetch, results })).toBe("");
    expect(await html("celeste", { fetch })).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });

  test("a non-Steam game page makes the bare title search Steam", async () => {
    const fetch = steam();
    const results = [{ url: "https://www.metacritic.com/game/celeste/", title: "Celeste", snippet: "", source: "" }];
    expect(await html("celeste", { fetch, results })).toContain('<h2 class="tk-game-name">Celeste</h2>');
  });

  test("a title that does not match renders nothing", async () => {
    const fetch = steam([[/storesearch\/\?term=light/, { total: 0, items: [] }]]);
    expect(await html("silksong review", { fetch, results: STEAM_RESULT.slice(1) })).toBe("");
    expect(fetch.calls.map((c) => c.url)).toEqual([expect.stringContaining("appdetails?appids=1030300")]);
    expect(await html("light switch", { fetch })).toBe("");
  });

  test("weak keywords need a well-known game", async () => {
    const obscure = { ...CELESTE, recommendations: { total: 40 } };
    const fetch = fakeFetch([
      [/storesearch/, SEARCH_CELESTE],
      [/appdetails/, APP(obscure)],
      [/ajaxgetdeck|catalog\.gog/, {}],
    ]);
    expect(await html("celeste switch", { fetch })).toBe("");
    expect(await html("celeste game", { fetch })).toBe("");
  });

  test("a looser title is taken only as a sequel number or a subtitle", async () => {
    const store = (name, id) => fakeFetch([
      [/storesearch/, { total: 1, items: [{ type: "app", name, id }] }],
      [/appdetails/, APP({ ...CELESTE, steam_appid: id, name })],
      [/ajaxgetdeck|catalog\.gog/, {}],
    ]);
    expect(await html("minecraft jeu", { fetch: store("Minecraft Dungeons", 1672970) })).toBe("");
    expect(await html("stardew jeu", { fetch: store("Stardew Valley", 413150) })).toBe("");
    expect(await html("cyberpunk jeu", { fetch: store("Cyberpunk 2077", 1091500) })).toContain("Cyberpunk 2077");
    expect(await html("the witcher 3 game", { fetch: store("The Witcher 3: Wild Hunt", 292030) })).toContain("The Witcher 3: Wild Hunt");
    expect(await html("hades game", { fetch: store("Hades II", 1145350) })).toContain("Hades II");
  });

  test("skips DLC, soundtracks and adult-only games", async () => {
    const results = STEAM_RESULT.slice(1);
    const dlc = fakeFetch([[/appdetails/, APP({ ...SILKSONG, type: "dlc" })]]);
    expect(await html("hollow knight silksong", { fetch: dlc, results })).toBe("");
    const adult = fakeFetch([[/appdetails/, APP({ ...SILKSONG, content_descriptors: { ids: [1, 3] } })]]);
    expect(await html("hollow knight silksong", { fetch: adult, results })).toBe("");
  });

  test("free and upcoming games say so", async () => {
    const results = STEAM_RESULT.slice(1);
    const free = { ...SILKSONG, is_free: true, price_overview: undefined };
    const out = await html("hollow knight silksong", { fetch: fakeFetch([[/appdetails/, APP(free)], [/ajaxgetdeck/, {}]]), results });
    expect(out).toContain("Free to play");
    expect(out).not.toContain("GOG");
    const soon = { ...SILKSONG, price_overview: undefined, release_date: { coming_soon: true, date: "Coming soon" } };
    const next = await html("hollow knight silksong", { fetch: fakeFetch([[/appdetails/, APP(soon)], [/ajaxgetdeck/, {}]]), results });
    expect(next).toContain("Release: Coming soon");
    expect(next).toContain("Not on sale yet");
  });

  test("extras that fail or are switched off leave the card intact", async () => {
    const results = STEAM_RESULT.slice(1);
    const broken = fakeFetch([
      [/appdetails/, APP(SILKSONG)],
      [/ajaxgetdeck/, new Response("nope", { status: 500 })],
      [/catalog\.gog/, new Response("nope", { status: 503 })],
    ]);
    const out = await html("hollow knight silksong", { fetch: broken, results });
    expect(out).toContain("$14.99");
    expect(out).not.toContain("Steam Deck");
    expect(out).not.toContain("GOG");
    slot.configure({ gog: "false", deck: "false" });
    const fetch = steam();
    await html("hollow knight silksong", { fetch, results });
    expect(fetch.calls).toHaveLength(1);
  });

  test("the store country setting drives prices", async () => {
    slot.configure({ country: "fr", gog: "false", deck: "false" });
    const fr = { ...SILKSONG, price_overview: { currency: "EUR", initial: 1950, final: 1950, discount_percent: 0 } };
    const fetch = fakeFetch([[/appdetails\?appids=1030300&cc=FR&l=english/, APP(fr)]]);
    const out = await html("hollow knight silksong", { fetch, results: STEAM_RESULT.slice(1) });
    expect(out).toContain("€19.50");
  });

  test("upstream failures render nothing", async () => {
    const fetch = fakeFetch([[/steampowered/, new Response("nope", { status: 502 })]]);
    expect(await html("hollow knight silksong", { fetch, results: STEAM_RESULT })).toBe("");
    expect(await html("celeste game", { fetch })).toBe("");
    const missing = fakeFetch([[/appdetails/, { 1030300: { success: false } }]]);
    expect(await html("hollow knight silksong", { fetch: missing, results: STEAM_RESULT })).toBe("");
  });

  test("caches store answers once initialised", async () => {
    slot.init(fakePluginContext());
    const fetch = steam();
    await html("hollow knight silksong", { fetch, results: STEAM_RESULT });
    await html("hollow knight silksong", { fetch, results: STEAM_RESULT });
    expect(fetch.calls).toHaveLength(3);
  });
});

describe("trankil-game in French", () => {
  const original = slot.t;
  beforeEach(() => slot.init({}));
  afterEach(() => {
    slot.t = original;
  });

  const SILKSONG_FR = {
    ...SILKSONG,
    price_overview: { currency: "EUR", initial: 1950, final: 1462, discount_percent: 25 },
    release_date: { coming_soon: false, date: "4 sept. 2025" },
    genres: [
      { id: "1", description: "Action" },
      { id: "25", description: "Aventure" },
      { id: "23", description: "Indépendant" },
    ],
  };
  const GOG_FR = {
    products: [
      {
        ...GOG.products[0],
        storeLink: "https://www.gog.com/fr/game/hollow_knight_silksong",
        price: { finalMoney: { amount: "14.62", currency: "EUR" }, baseMoney: { amount: "19.50", currency: "EUR" } },
      },
    ],
  };

  test("a French query answers in French with French Steam data on an English page", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-game", "fr") });
    const fetch = fakeFetch([
      [/storesearch\/\?term=hollow%20knight%20silksong&cc=FR&l=french/, { items: [{ type: "app", name: "Hollow Knight: Silksong", id: 1030300 }] }],
      [/appdetails\?appids=1030300&cc=FR&l=french/, APP(SILKSONG_FR)],
      [/ajaxgetdeckappcompatibilityreport/, DECK_VERIFIED],
      [/catalog\.gog\.com\/v1\/catalog\?.*countryCode=FR&locale=fr-FR&currencyCode=EUR/, GOG_FR],
    ]);
    const out = (await slot.execute("jeu vidéo hollow knight silksong", fakeContext({ fetch, locale: "en-US" }))).html;
    expect(out).toContain('aria-label="Jeu vidéo"');
    expect(out).toContain("Team Cherry · Sorti le 4 sept. 2025 · Action, Aventure, Indépendant");
    expect(out).toContain("−25 %");
    expect(out).toContain("14,62\u00a0€");
    expect(out).toContain("<s class=\"tk-m\">19,50\u00a0€</s>");
    expect(out).toContain(">Vérifié Steam Deck<");
    expect(out).toContain("sans DRM");
    expect(out).toContain('href="https://www.gog.com/fr/game/hollow_knight_silksong"');
    expect(out).toContain(">Historique des prix<");
    expect(out).not.toContain("{{ t:");
  });

  test("the store country setting still wins over the query language", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-game", "fr") });
    slot.configure({ country: "be", gog: "false", deck: "false" });
    const fetch = fakeFetch([[/appdetails\?appids=1030300&cc=BE&l=french/, APP(SILKSONG_FR)]]);
    const out = (await slot.execute("hollow knight silksong prix", fakeContext({ fetch, locale: "en-US", results: STEAM_RESULT }))).html;
    expect(out).toContain("14,62\u00a0€");
    expect(out).toContain("Sorti le 4 sept. 2025");
  });

  test("an upcoming game answers a French release date question", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-game", "fr") });
    slot.configure({ gog: "false", deck: "false" });
    const soon = { ...SILKSONG_FR, price_overview: undefined, recommendations: undefined, release_date: { coming_soon: true, date: "Bientôt disponible" } };
    const fetch = fakeFetch([
      [/storesearch/, { items: [{ type: "app", name: "Hollow Knight: Silksong", id: 1030300 }] }],
      [/appdetails/, APP(soon)],
    ]);
    const out = (await slot.execute("date de sortie hollow knight silksong", fakeContext({ fetch, locale: "en-US" }))).html;
    expect(out).toContain("Sortie : Bientôt disponible");
    expect(out).toContain("Pas encore en vente");
  });

  test("a French developer search renders nothing", async () => {
    const fetch = steam();
    expect((await slot.execute("jeux de fromsoftware", fakeContext({ fetch, results: STEAM_RESULT }))).html).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });
});

describe("trankil-game: the game_info tool for AI mode", () => {
  const SEARCH_SILKSONG = [/storesearch\/\?term=Hollow%20Knight%3A%20Silksong&cc=US&l=english/, { items: [{ type: "app", name: "Hollow Knight: Silksong", id: 1030300 }] }];
  const tool = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.game_info;
  beforeEach(() => slot.configure({}));

  test("offers game_info in the games group, with no key to set", async () => {
    const { tools } = await aiToolsOf(slot, fakePluginContext());
    expect(Object.keys(tools)).toEqual(["game_info"]);
    expect(tools.game_info.group).toBe("games");
    expect(tools.game_info.available).toBeUndefined();
    expect(tools.game_info.call({ title: "Celeste", country: "be" })).toBe('steam.app("Celeste", BE)');
  });

  test("reads the studio, release date, platforms and Steam price from the store", async () => {
    const fetch = steam([[/storesearch\/\?term=Celeste&cc=US&l=english/, SEARCH_CELESTE]]);
    const out = await (await tool(fetch)).run({ title: "Celeste" }, aiContext());
    expect(out.text).toBe(
      [
        "Celeste, video game on Steam (app 504230).",
        "Developer: Maddy Makes Games Inc.",
        "Released: Jan 25, 2018.",
        "Genres: Action, Adventure, Indie, RPG.",
        "Platforms: Windows, macOS, Linux.",
        "Steam price in US: $19.99.",
        "Steam recommendations: 80000.",
        "Store page: https://store.steampowered.com/app/504230/",
      ].join("\n"),
    );
    expect(out.summary).toBe("Celeste · Maddy Makes Games Inc. · $19.99");
    expect(out.sources).toEqual([{ title: "Celeste on Steam", url: "https://store.steampowered.com/app/504230/", snippet: "", name: "Steam" }]);
  });

  test("adds the discount, the Steam Deck rating and the GOG price, citing GOG too", async () => {
    const app = { ...SILKSONG, publishers: ["Team Cherry"], short_description: "Discover a vast, haunted kingdom &amp; sing your way to the top." };
    const fetch = fakeFetch([SEARCH_SILKSONG, [/appdetails\?appids=1030300/, APP(app)], [/ajaxgetdeck/, DECK_VERIFIED], [/catalog\.gog\.com/, GOG]]);
    const out = await (await tool(fetch)).run({ title: "Hollow Knight: Silksong" }, aiContext());
    expect(out.text).toContain("Platforms: Windows, macOS, Linux. Steam Deck: verified.");
    expect(out.text).toContain("Steam price in US: $14.99 (25% off, normally $19.99).");
    expect(out.text).toContain("GOG price (DRM-free): $14.99, https://www.gog.com/en/game/hollow_knight_silksong");
    expect(out.text).toContain("About: Discover a vast, haunted kingdom & sing your way to the top.");
    expect(out.summary).toBe("Hollow Knight: Silksong · Team Cherry · $14.99 (−25%)");
    expect(out.sources.map((s) => s.name)).toEqual(["Steam", "GOG"]);
  });

  test("answers in French with French prices, or in another country when asked", async () => {
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-game", "fr") });
    try {
      const french = { ...SILKSONG, price_overview: { currency: "EUR", initial: 1950, final: 1462, discount_percent: 25 } };
      const fetch = fakeFetch([
        [/storesearch\/\?term=Hollow%20Knight%3A%20Silksong&cc=(?:FR|BE)&l=french/, { items: [{ type: "app", name: "Hollow Knight: Silksong", id: 1030300 }] }],
        [/appdetails\?appids=1030300&cc=(?:FR|BE)&l=french/, APP(french)],
        [/ajaxgetdeck/, DECK_VERIFIED],
        [/catalog\.gog\.com/, { products: [] }],
      ]);
      const run = await tool(fetch);
      const out = await run.run({ title: "Hollow Knight: Silksong" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(out.summary).toBe("Hollow Knight: Silksong · Team Cherry · 14,62\u00a0€ (−25 %)");
      expect(out.text).toContain("Steam price in FR: €14.62 (25% off, normally €19.50).");
      const belgium = await run.run({ title: "Hollow Knight: Silksong", country: "be" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(belgium.text).toContain("Steam price in BE:");
      const free = fakeFetch([[/storesearch/, { items: [{ type: "app", name: "Hollow Knight: Silksong", id: 1030300 }] }], [/appdetails/, APP({ ...french, is_free: true })], [/ajaxgetdeck|gog/, { products: [] }]]);
      expect((await (await tool(free)).run({ title: "Hollow Knight: Silksong" }, aiContext({ locale: "fr-FR" }))).summary).toBe("Hollow Knight: Silksong · Team Cherry · Gratuit");
      const none = fakeFetch([[/storesearch/, { items: [] }]]);
      expect((await (await tool(none)).run({ title: "Rien" }, aiContext({ locale: "fr-FR" }))).summary).toBe("Aucun jeu « Rien » sur Steam");
    } finally {
      slot.t = saved;
    }
  });

  test("the store settings switch the extras off", async () => {
    slot.configure({ gog: "false", deck: "false", country: "de" });
    const fetch = fakeFetch([
      [/storesearch\/\?term=Celeste&cc=DE&l=english/, SEARCH_CELESTE],
      [/appdetails\?appids=504230&cc=DE&l=english/, APP(CELESTE)],
    ]);
    const out = await (await tool(fetch)).run({ title: "Celeste" }, aiContext());
    expect(out.text).toContain("Steam price in DE:");
    expect(fetch.calls).toHaveLength(2);
  });

  test("says plainly when Steam has no such game", async () => {
    const out = await (await tool(steam([[/storesearch/, SEARCH_CELESTE]]))).run({ title: "Celeste Soundtrack Deluxe" }, aiContext());
    expect(out.text).toBe('The Steam store has no well-known game called "Celeste Soundtrack Deluxe".');
    expect(out.summary).toBe("No game called “Celeste Soundtrack Deluxe” on Steam");
  });

  test("throws when the Steam store fails", async () => {
    const run = await tool(fakeFetch([[/steampowered/, new Response("nope", { status: 502 })]]));
    await expect(run.run({ title: "Celeste" }, aiContext())).rejects.toThrow("HTTP 502");
  });
});
