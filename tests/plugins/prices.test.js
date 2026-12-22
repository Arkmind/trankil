import { beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";
import { cleanText, isPrivateIp, resolver } from "../../plugins/trankil-prices/lib/jsonld.js";
import { compareRows, productPagesFirst } from "../../plugins/trankil-prices/lib/offers.js";

const PUBLIC_LOOKUP = async () => [{ address: "93.184.216.34", family: 4 }];

const { slot, bank, mod } = await loadPlugin("trankil-prices");
const { parseQuery, matchesProduct } = mod;
const fr = await readLocale("trankil-prices", "fr");

const page = (...blocks) =>
  `<!doctype html><html><head>${blocks
    .map((b) => `<script type="application/ld+json">${typeof b === "string" ? b : JSON.stringify(b)}</script>`)
    .join("\n")}</head><body>Shop</body></html>`;

const html = (body, status = 200) => () =>
  new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });

const CLAVIER = page(
  { "@context": "https://schema.org", "@type": "WebSite", name: "Clavier & Co - Claviers mécaniques", url: "https://www.clavier-co.fr/" },
  {
    "@context": "https://schema.org",
    "@type": "Product",
    name: "Calmboard 75 Wireless Mechanical Keyboard",
    image: ["https://cdn.clavier-co.fr/img/calmboard-75.jpg"],
    brand: { "@type": "Brand", name: "Calm" },
    category: "Informatique > Claviers > Mécaniques",
    offers: {
      "@type": "Offer",
      url: "https://www.clavier-co.fr/calmboard-75",
      priceCurrency: "EUR",
      price: "119.00",
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: "Clavier & Co" },
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingRate: { "@type": "MonetaryAmount", value: 0, currency: "EUR" },
      },
    },
  },
);

const KBD = page({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": "#org", name: "Kbd Shop", url: "https://kbdshop.eu/" },
    {
      "@type": "Product",
      name: "Calmboard 75 (ISO FR)",
      offers: [
        { "@type": "Offer", price: "131,90", priceCurrency: "EUR", availability: "https://schema.org/InStock" },
        { "@type": "Offer", price: "124", priceCurrency: "EUR", availability: "InStock" },
        { "@type": "Offer", price: "99", priceCurrency: "EUR", availability: "https://schema.org/OutOfStock" },
      ],
    },
  ],
});

const BON_MATOS = page({
  "@context": "https://schema.org",
  "@type": "Product",
  name: "Clavier Calmboard 75 d'occasion",
  offers: {
    "@type": "AggregateOffer",
    lowPrice: 92,
    highPrice: 110,
    priceCurrency: "EUR",
    offers: [{ "@type": "Offer", price: 92, priceCurrency: "EUR", itemCondition: "https://schema.org/UsedCondition" }],
  },
});

const US_SHOP = page({
  "@context": "https://schema.org",
  "@type": "Product",
  name: "Calmboard 75",
  offers: { "@type": "Offer", price: "129.99", priceCurrency: "USD" },
});

const WRONG_MODEL = page({
  "@context": "https://schema.org",
  "@type": "Product",
  name: "Calmboard 65 Compact",
  offers: { "@type": "Offer", price: "89", priceCurrency: "EUR" },
});

const ARTICLE = page({ "@context": "https://schema.org", "@type": "NewsArticle", headline: "Calmboard 75 review" });

const RESULTS = [
  { url: "https://www.clavier-co.fr/calmboard-75", title: "Calmboard 75", snippet: "", source: "Brave", sources: ["Brave"], score: 9 },
  { url: "https://www.reddit.com/r/MechanicalKeyboards/comments/x", title: "Thread", snippet: "", source: "Brave", sources: ["Brave"], score: 8 },
  { url: "https://kbdshop.eu/products/calmboard-75", title: "Calmboard 75 ISO", snippet: "", source: "Brave", sources: ["Brave"], score: 7 },
  { url: "https://www.lebonmatos.fr/calmboard-75-occasion", title: "Occasion", snippet: "", source: "Brave", sources: ["Brave"], score: 6 },
  { url: "https://www.clavier-co.fr/calmboard-75-black", title: "Same shop again", snippet: "", source: "Brave", sources: ["Brave"], score: 5 },
  { url: "https://us-keys.com/calmboard-75", title: "US shop", snippet: "", source: "Brave", sources: ["Brave"], score: 4 },
  { url: "https://compact-keys.fr/calmboard-65", title: "65", snippet: "", source: "Brave", sources: ["Brave"], score: 3 },
  { url: "https://news.example-tech.com/calmboard-75-review", title: "Review", snippet: "", source: "Brave", sources: ["Brave"], score: 2 },
  { url: "http://10.0.0.5/calmboard", title: "Internal", snippet: "", source: "Brave", sources: ["Brave"], score: 1 },
];

const shops = () =>
  fakeFetch([
    ["clavier-co.fr", html(CLAVIER)],
    ["kbdshop.eu", html(KBD)],
    ["lebonmatos.fr", html(BON_MATOS)],
    ["us-keys.com", html(US_SHOP)],
    ["compact-keys.fr", html(WRONG_MODEL)],
    ["example-tech.com", html(ARTICLE)],
  ]);

beforeEach(() => {
  resolver.lookup = PUBLIC_LOOKUP;
  slot.init(fakePluginContext());
});

describe("trankil-prices category pages", () => {
  test("a listing page's price range is not the product's price", async () => {
    const LISTING = page(
      { "@context": "http://schema.org", "@type": "ItemList", name: "Calmboard 75", numberOfItems: "77", itemListElement: [{ "@type": "ListItem", position: 1, name: "Calmboard 65 Compact" }] },
      { "@context": "http://schema.org", "@type": "Product", name: "Calmboard 75", url: "https://www.grande-surface.fr/c/calmboard-75", offers: { "@type": "AggregateOffer", offerCount: 77, priceCurrency: "EUR", lowPrice: "39", highPrice: "1436" } },
    );
    const results = [RESULTS[0], RESULTS[2], { url: "https://www.grande-surface.fr/c/calmboard-75", title: "Calmboard 75", snippet: "", source: "Brave", sources: ["Brave"], score: 5 }];
    const fetch = fakeFetch([
      ["clavier-co.fr", html(CLAVIER)],
      ["kbdshop.eu", html(KBD)],
      ["grande-surface.fr", html(LISTING)],
    ]);
    const out = resolveTemplates((await slot.execute("calmboard 75 price", fakeContext({ fetch, results }))).html, bank);
    expect(fetch.calls.some((c) => c.url.includes("grande-surface.fr"))).toBe(true);
    expect(out).not.toContain("39");
    expect(out).not.toContain("grande-surface");
    expect(out).toContain("Clavier &amp; Co");
  });
});

describe("trankil-prices one page per shop", () => {
  test("a shop's product page takes its slot before its category page", async () => {
    const PRODUCT = page({
      "@context": "https://schema.org",
      "@type": "Product",
      name: "Calmboard 75",
      offers: { "@type": "Offer", price: "131.90", priceCurrency: "EUR", availability: "https://schema.org/InStock" },
    });
    const results = [
      { url: "https://www.grande-surface.fr/cat/claviers", title: "Claviers", snippet: "" },
      RESULTS[0],
      { url: "https://www.grande-surface.fr/fp/calmboard-75-0045", title: "Calmboard 75", snippet: "" },
    ];
    const fetch = fakeFetch([
      ["clavier-co.fr", html(CLAVIER)],
      ["grande-surface.fr/fp/", html(PRODUCT)],
      ["grande-surface.fr/cat/", html(page({ "@type": "ItemList", itemListElement: [] }))],
    ]);
    const out = resolveTemplates((await slot.execute("calmboard 75 price", fakeContext({ fetch, results }))).html, bank);
    expect(fetch.calls.some((c) => c.url.includes("/cat/"))).toBe(false);
    expect(out).toContain("grande-surface.fr");
    expect(out).toContain("131.90");
  });

  test("category pages are read last, and only for shops without a product page in the results", () => {
    const list = [
      { url: "https://www.cdiscount.com/jeux/l-1032810.html" },
      { url: "https://www.fnac.com/s565723/Switch-2" },
      { url: "https://www.boulanger.com/c/iphone-16" },
      { url: "https://www.fnac.com/a20901133/console" },
      { url: "https://www.sfr.fr/apple-iphone16" },
    ];
    expect(productPagesFirst(list)).toEqual([list[3], list[4], list[0], list[2]]);
  });
});

describe("trankil-prices outliers", () => {
  const row = (shop, price, rank) => ({ name: "Apple iPhone 16 Noir 128 Go", shop, price, currency: "EUR", rank });

  test("a price far below the only other shop's (a phone sold with a plan) is dropped, and one shop is not a comparison", () => {
    expect(compareRows([row("bouyguestelecom.fr", 149.9, 0), row("apple.com", 1019, 1)], ["iphone", "16"], "fr-FR")).toEqual([]);
  });

  test("two close prices are kept, cheapest first", () => {
    expect(compareRows([row("apple.com", 1019, 0), row("sfr.fr", 979, 1)], ["iphone", "16"], "fr-FR").map((r) => r.shop)).toEqual(["sfr.fr", "apple.com"]);
  });

  test("from three shops on, the median sets the floor", () => {
    const rows = compareRows([row("bouyguestelecom.fr", 149.9, 0), row("apple.com", 1019, 1), row("sfr.fr", 979, 2), row("mobile.free.fr", 1059, 3)], ["iphone", "16"], "fr-FR");
    expect(rows.map((r) => r.shop)).toEqual(["sfr.fr", "apple.com", "mobile.free.fr"]);
  });
});

describe("trankil-prices schema types", () => {
  test("a product typed in lower case still counts", async () => {
    const LOWER = page({
      "@context": "https://schema.org/",
      "@type": "product",
      name: "Calmboard 75",
      offers: { "@type": "offer", price: 127.5, priceCurrency: "EUR", availability: "https://schema.org/InStock" },
    });
    const results = [RESULTS[0], { url: "https://www.grande-surface.fr/f-1035001-calmboard75.html", title: "Calmboard 75", snippet: "" }];
    const fetch = fakeFetch([
      ["clavier-co.fr", html(CLAVIER)],
      ["grande-surface.fr", html(LOWER)],
    ]);
    const out = resolveTemplates((await slot.execute("calmboard 75 price", fakeContext({ fetch, results }))).html, bank);
    expect(out).toContain("grande-surface.fr");
    expect(out).toContain("127.50");
  });
});

describe("trankil-prices page fetch safety", () => {
  test.each([
    ["10.0.0.4", true],
    ["192.168.1.10", true],
    ["172.20.3.1", true],
    ["127.0.0.1", true],
    ["169.254.169.254", true],
    ["100.100.1.1", true],
    ["::1", true],
    ["fd12:3456::1", true],
    ["fe80::1", true],
    ["::ffff:192.168.0.2", true],
    ["93.184.216.34", false],
    ["2606:4700::6810:84e5", false],
  ])("isPrivateIp(%p) is %p", (ip, expected) => {
    expect(isPrivateIp(ip)).toBe(expected);
  });

  test("never fetches a page whose host resolves to a private address", async () => {
    resolver.lookup = async () => [{ address: "192.168.1.10", family: 4 }];
    const fetch = shops();
    const out = await slot.execute("calmboard 75 price", fakeContext({ fetch, results: RESULTS }));
    expect(fetch.calls.length).toBe(0);
    expect(out?.html ?? "").toBe("");
  });

  test("never fetches when the host does not resolve", async () => {
    resolver.lookup = async () => {
      throw new Error("ENOTFOUND");
    };
    const fetch = shops();
    await slot.execute("calmboard 75 price", fakeContext({ fetch, results: RESULTS }));
    expect(fetch.calls.length).toBe(0);
  });
});

describe("trankil-prices triggers", () => {
  test.each([
    ["calmboard 75 price", "calmboard 75"],
    ["Calmboard 75 prices", "Calmboard 75"],
    ["price of the calmboard 75", "calmboard 75"],
    ["calmboard 75 prix", "calmboard 75"],
    ["prix calmboard 75", "calmboard 75"],
    ["prix du calmboard 75", "calmboard 75"],
    ["prix de l'iphone 15", "iphone 15"],
    ["buy sony wh-1000xm5", "sony wh-1000xm5"],
    ["acheter calmboard 75", "calmboard 75"],
    ["calmboard 75 meilleur prix", "calmboard 75"],
    ["calmboard 75 best price", "calmboard 75"],
    ["where to buy a steam deck", "steam deck"],
    ["compare prices calmboard 75", "calmboard 75"],
    ["price calmboard 75", "calmboard 75"],
    ["prices iphone 16", "iphone 16"],
  ])("%s", (query, product) => {
    expect(parseQuery(query)?.product).toBe(product);
    expect(slot.trigger(query)).toBe(true);
  });

  test.each([
    ["meilleur prix calmboard 75", "calmboard 75"],
    ["Meilleur prix pour le Calmboard 75", "Calmboard 75"],
    ["comparer prix calmboard 75", "calmboard 75"],
    ["comparer les prix du calmboard 75", "calmboard 75"],
    ["comparateur de prix calmboard 75", "calmboard 75"],
    ["comparateur prix calmboard 75", "calmboard 75"],
    ["prix calmboard 75", "calmboard 75"],
    ["calmboard 75 prix", "calmboard 75"],
    ["calmboard 75 pas cher", "calmboard 75"],
    ["calmboard 75 moins cher", "calmboard 75"],
    ["calmboard 75 au meilleur prix", "calmboard 75"],
    ["calmboard 75 en promo", "calmboard 75"],
    ["acheter calmboard 75", "calmboard 75"],
    ["où acheter calmboard 75", "calmboard 75"],
    ["ou acheter le calmboard 75", "calmboard 75"],
    ["combien coûte calmboard 75", "calmboard 75"],
    ["combien coute le Calmboard 75 ?", "Calmboard 75"],
    ["quel est le prix du calmboard 75", "calmboard 75"],
    ["Prix de l’iPhone 15", "iPhone 15"],
    ["PRIX DE L'IPHONE 15", "IPHONE 15"],
    ["Écouteurs Sony WF-1000XM5 prix", "Écouteurs Sony WF-1000XM5"],
  ])("French: %s", (query, product) => {
    expect(parseQuery(query)).toMatchObject({ product, lang: "fr" });
    expect(slot.trigger(query)).toBe(true);
  });

  test.each([
    "price",
    "prix",
    "prices",
    "price is right",
    "the price is right",
    "oil price",
    "gold price",
    "prix de l'or",
    "bitcoin price",
    "tesla stock price",
    "prix essence",
    "prix du m²",
    "prix immobilier paris",
    "prix carte grise",
    "carte grise prix",
    "prix passeport",
    "prix navigo",
    "prix ticket metro paris",
    "prix amende stationnement",
    "prix taxe foncière",
    "nobel prize",
    "prix nobel",
    "prix goncourt",
    "grand prix",
    "monaco grand prix",
    "price elasticity",
    "grand prix de monaco",
    "prix de l'essence",
    "prix de l’électricité",
    "prix du gazole",
    "code promo amazon",
    "prix billet avion paris new york",
    "comparateur assurance auto",
    "combien coûte un mariage",
    "comparateur de prix",
    "meilleur prix",
    "cheapest flights to paris",
    "temps de cuisson",
    "weather tomorrow",
    "12 € in yen",
    "pain perdu recipe",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("product matching keeps the model number strict", () => {
    const tokens = parseQuery("calmboard 75 price").tokens;
    expect(matchesProduct("Calmboard 75 Wireless", tokens)).toBe(true);
    expect(matchesProduct("CALMBOARD75 ISO", tokens)).toBe(true);
    expect(matchesProduct("Calmboard 65", tokens)).toBe(false);
    expect(matchesProduct("Calmboard 750", tokens)).toBe(false);
    expect(matchesProduct("Keycaps 75 set", tokens)).toBe(false);
  });

  test("another model of the same line is not the product asked for", () => {
    const iphone = ["iphone", "16"];
    expect(matchesProduct("Apple iPhone 16 128 Go Noir", iphone)).toBe(true);
    expect(matchesProduct("Smartphone APPLE iPhone 16E 5G 128Go Noir", iphone)).toBe(false);
    expect(matchesProduct("iPhone 16 Pro Max Titane Sable 256Go Reconditionné", iphone)).toBe(false);
    expect(matchesProduct("iPhone 16 Plus 128 Go", iphone)).toBe(false);
    expect(matchesProduct("iPhone 16 Pro 256 Go", ["iphone", "16", "pro"])).toBe(true);
    expect(matchesProduct("Smartphone APPLE iPhone 16E 128Go", ["iphone", "16e"])).toBe(true);
    expect(matchesProduct("Console PS5 Pro 2 To", ["ps5"])).toBe(false);
    expect(matchesProduct("Apple AirPods Pro 2e génération", ["airpods", "pro", "2"])).toBe(true);
    expect(matchesProduct("Samsung Galaxy S25 Ultra 256 Go", ["galaxy", "s25"])).toBe(false);
    expect(matchesProduct("Barrette RAM 16Go DDR5", ["ram", "16"])).toBe(true);
  });
});

describe("trankil-prices rendering", () => {
  test("lists the shops from the results, cheapest first, read from schema.org", async () => {
    const fetch = shops();
    const out = await slot.execute("calmboard 75 price", fakeContext({ fetch, results: RESULTS, locale: "fr-FR" }));
    const html = resolveTemplates(out.html, bank);
    const fetched = fetch.calls.map((c) => new URL(c.url).hostname).sort();
    expect(fetched).toEqual(["compact-keys.fr", "kbdshop.eu", "news.example-tech.com", "us-keys.com", "www.clavier-co.fr", "www.lebonmatos.fr"]);
    expect(fetch.calls.every((c) => c.init.headers["User-Agent"].startsWith("Trankil-degoog"))).toBe(true);

    expect(html).toContain('data-tk="prices"');
    expect(html).toContain('<h2 class="tk-h">Calmboard 75 Wireless Mechanical Keyboard</h2>');
    expect(html).toContain("Calm · Mécaniques");
    expect(html).toContain(`/api/proxy/image?url=${encodeURIComponent("https://cdn.clavier-co.fr/img/calmboard-75.jpg")}`);

    const rows = [...html.matchAll(/<a class="tk-panel([^"]*)" href="([^"]+)"[^>]*>\s*<span class="tk-prc-shop">(.*?)<\/span><span class="tk-prc-price">([^<]+)<\/span>/gs)].map(
      (m) => ({ cls: m[1], href: m[2], shop: m[3], price: m[4].replace(/\s/g, " ") }),
    );
    expect(rows.map((r) => r.href)).toEqual([
      "https://www.lebonmatos.fr/calmboard-75-occasion",
      "https://www.clavier-co.fr/calmboard-75",
      "https://kbdshop.eu/products/calmboard-75",
    ]);
    expect(rows[0].shop).toBe('lebonmatos.fr<span class="tk-prc-note"> · used</span>');
    expect(rows[0].price).toBe("92 €");
    expect(rows[0].cls).not.toContain("tk-on");
    expect(rows[1].shop).toBe('Clavier &amp; Co<span class="tk-prc-note"> · free delivery</span>');
    expect(rows[1].price).toBe("119 €");
    expect(rows[1].cls).toContain("tk-on");
    expect(rows[2].shop).toBe("Kbd Shop");
    expect(rows[2].price).toBe("124 €");

    expect(html).not.toContain("us-keys.com");
    expect(html).not.toContain("Calmboard 65");
    expect(html).not.toContain("131,90");
    expect(html).toContain("Prices read from 3 shop pages in your results. No sponsored rows, ever.");
    expect(html).toContain("Shop pages, read from schema.org");
    expect(html).not.toMatch(/90 days|Price alert/i);
    expect(html).toContain('target="_blank" rel="noopener noreferrer"');
  });

  test("falls back to the key drawing without a product image", async () => {
    const fetch = fakeFetch([
      ["kbdshop.eu", html(KBD)],
      ["lebonmatos.fr", html(BON_MATOS)],
    ]);
    const out = await slot.execute("calmboard 75 price", fakeContext({ fetch, results: RESULTS, locale: "en-US" }));
    expect(out.html).toContain('class="tk-prc-keys"');
    expect(out.html).toContain("€92");
    expect(out.html).not.toContain("/api/proxy/image");
  });

  test("a French query on an English page answers in French, in euros", async () => {
    const english = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const fetch = shops();
      const out = await slot.execute("meilleur prix calmboard 75", fakeContext({ fetch, results: RESULTS, locale: "en-US" }));
      const html = resolveTemplates(out.html, bank);
      expect(html).toContain('aria-label="Prix dans vos résultats"');
      expect(html).toContain('lebonmatos.fr<span class="tk-prc-note"> · occasion</span>');
      expect(html).toContain('Clavier &amp; Co<span class="tk-prc-note"> · livraison offerte</span>');
      expect(html).toMatch(/<span class="tk-prc-price">92\u00a0€<\/span>/);
      expect(html).toMatch(/<span class="tk-prc-price">119\u00a0€<\/span>/);
      expect(html).toContain("Prix lus sur 3 pages marchandes de vos résultats. Jamais de ligne sponsorisée.");
      expect(html).toContain("Pages marchandes, lues via schema.org");
      expect(html).toContain("Les prix bougent, vérifiez sur le site");
      expect(html).not.toContain("free delivery");
      expect(html).not.toContain("€92");
    } finally {
      slot.t = english;
    }
  });

  test("a French query prefers euros on a tie, even on an English page", async () => {
    const usSecond = page({ "@context": "https://schema.org", "@type": "Product", name: "Calmboard 75 ANSI", offers: { "@type": "Offer", price: "119.5", priceCurrency: "USD" } });
    const fetch = fakeFetch([
      ["us-keys.com", html(US_SHOP)],
      ["ansi-keys.com", html(usSecond)],
      ["kbdshop.eu", html(KBD)],
      ["lebonmatos.fr", html(BON_MATOS)],
    ]);
    const results = [{ url: "https://us-keys.com/a" }, { url: "https://ansi-keys.com/b" }, { url: "https://kbdshop.eu/c" }, { url: "https://www.lebonmatos.fr/d" }];
    const out = await slot.execute("calmboard 75 pas cher", fakeContext({ fetch, results, locale: "en-US" }));
    expect(out.html).toMatch(/92\s€/);
    expect(out.html).not.toContain("$");
  });

  test("compares one currency only, preferring the visitor's on a tie", async () => {
    const usSecond = page({ "@context": "https://schema.org", "@type": "Product", name: "Calmboard 75 ANSI", offers: { "@type": "Offer", price: "119.5", priceCurrency: "USD" } });
    const fetch = fakeFetch([
      ["us-keys.com", html(US_SHOP)],
      ["ansi-keys.com", html(usSecond)],
      ["kbdshop.eu", html(KBD)],
      ["lebonmatos.fr", html(BON_MATOS)],
    ]);
    const results = [{ url: "https://us-keys.com/a" }, { url: "https://ansi-keys.com/b" }, { url: "https://kbdshop.eu/c" }, { url: "https://www.lebonmatos.fr/d" }];
    const us = await slot.execute("calmboard 75 price", fakeContext({ fetch, results, locale: "en-US" }));
    expect(us.html).toContain("$119.50");
    expect(us.html).toContain("$129.99");
    expect(us.html).not.toContain("€");
    slot.init(fakePluginContext());
    const fr = await slot.execute("calmboard 75 price", fakeContext({ fetch, results, locale: "fr-FR" }));
    expect(fr.html).toMatch(/92\s€/);
    expect(fr.html).not.toContain("$");
  });

  test("a single priced shop, failures and bad JSON render nothing", async () => {
    const fetch = fakeFetch([
      ["clavier-co.fr", html(CLAVIER)],
      ["kbdshop.eu", html("Access denied", 403)],
      ["lebonmatos.fr", () => Promise.reject(new DOMException("The operation timed out.", "TimeoutError"))],
      ["us-keys.com", html(page("{ broken"))],
      ["compact-keys.fr", html(WRONG_MODEL)],
      ["example-tech.com", html(ARTICLE)],
    ]);
    const out = await slot.execute("calmboard 75 price", fakeContext({ fetch, results: RESULTS }));
    expect(out.html).toBe("");
    expect(fetch.calls.some((c) => c.url.includes("10.0.0.5"))).toBe(false);
  });

  test("no results means no request and no card", async () => {
    const fetch = shops();
    expect((await slot.execute("calmboard 75 price", fakeContext({ fetch, results: [] }))).html).toBe("");
    expect((await slot.execute("calmboard 75 price", { fetch })).html).toBe("");
    expect((await slot.execute("gold price", fakeContext({ fetch, results: RESULTS }))).html).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });

  test("only http(s) links and public hosts are used", async () => {
    const fetch = shops();
    const results = [
      { url: "javascript:alert(1)" },
      { url: "ftp://files.example.org/x" },
      { url: "https://localhost/shop" },
      { url: "https://[::1]/shop" },
      { url: "https://intranet/shop" },
      { url: "https://shop.example.com:8443/x" },
      ...RESULTS,
    ];
    const out = await slot.execute("calmboard 75 price", fakeContext({ fetch, results }));
    expect(out.html).toContain('data-tk="prices"');
    expect(fetch.calls.every((c) => /^https:\/\/[a-z0-9.-]+\.[a-z]+\//.test(c.url))).toBe(true);
    expect(out.html).not.toMatch(/href="(?!https?:)/);
  });
});

describe("trankil-prices: the compare_prices tool for AI mode", () => {
  const PAGE_RESULTS = RESULTS.map(({ title, url }, i) => ({ n: i + 1, title, url }));
  const toolWith = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.compare_prices;

  test("offers compare_prices in the prices group, always available", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["compare_prices"]);
    expect(tools.compare_prices.group).toBe("prices");
    expect(tools.compare_prices.available).toBeUndefined();
    expect(tools.compare_prices.call({ product: "Calmboard 75" })).toBe('prices("Calmboard 75")');
    expect(tools.compare_prices.call({ product: "Calmboard 75", urls: ["https://a.example/x", 4] })).toBe('prices("Calmboard 75", 1 page)');
  });

  test("reads the shop pages among the page's results with the widget's extraction, cheapest first, shops as sources", async () => {
    const fetch = shops();
    const out = await (await toolWith(fetch)).run({ product: "Calmboard 75" }, aiContext({ results: PAGE_RESULTS }));
    const hosts = fetch.calls.map((c) => new URL(c.url).hostname).sort();
    expect(hosts).toEqual(["compact-keys.fr", "kbdshop.eu", "news.example-tech.com", "us-keys.com", "www.clavier-co.fr", "www.lebonmatos.fr"]);
    expect(out.text.split("\n")).toEqual([
      'Prices for "Calmboard 75" read from the shop pages\' schema.org data, cheapest first:',
      '1. lebonmatos.fr: 92 EUR, used - "Clavier Calmboard 75 d\'occasion" https://www.lebonmatos.fr/calmboard-75-occasion',
      '2. Clavier & Co: 119 EUR, free delivery - "Calmboard 75 Wireless Mechanical Keyboard" https://www.clavier-co.fr/calmboard-75',
      '3. Kbd Shop: 124 EUR - "Calmboard 75 (ISO FR)" https://kbdshop.eu/products/calmboard-75',
      "Prices change: tell the user to check the shop.",
    ]);
    expect(out.summary).toBe("From €92 at lebonmatos.fr, 3 shops");
    expect(out.sources).toEqual([
      { title: "Clavier Calmboard 75 d'occasion - lebonmatos.fr", url: "https://www.lebonmatos.fr/calmboard-75-occasion", snippet: "92 EUR, used at lebonmatos.fr", name: "lebonmatos.fr" },
      { title: "Calmboard 75 Wireless Mechanical Keyboard - Clavier & Co", url: "https://www.clavier-co.fr/calmboard-75", snippet: "119 EUR, free delivery at Clavier & Co", name: "Clavier & Co" },
      { title: "Calmboard 75 (ISO FR) - Kbd Shop", url: "https://kbdshop.eu/products/calmboard-75", snippet: "124 EUR at Kbd Shop", name: "Kbd Shop" },
    ]);
  });

  test("a French conversation gets a French summary, in euros", async () => {
    const english = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const tool = await toolWith(shops());
      const out = await tool.run({ product: "Calmboard 75" }, aiContext({ locale: "fr-FR", lang: "fr", results: PAGE_RESULTS }));
      expect(out.summary).toBe("Dès 92\u00a0€ chez lebonmatos.fr, 3 boutiques");
      const none = await tool.run({ product: "Calmboard 99" }, aiContext({ locale: "fr-FR", lang: "fr", results: PAGE_RESULTS }));
      expect(none.summary).toBe("Aucun prix trouvé pour « Calmboard 99 »");
    } finally {
      slot.t = english;
    }
  });

  test("reads the URLs the model gives instead of the page's results", async () => {
    const fetch = shops();
    const out = await (await toolWith(fetch)).run({ product: "Calmboard 75", urls: ["https://kbdshop.eu/products/calmboard-75"] }, aiContext({ results: PAGE_RESULTS }));
    expect(fetch.calls.map((c) => c.url)).toEqual(["https://kbdshop.eu/products/calmboard-75"]);
    expect(out.summary).toBe("€124 at Kbd Shop");
    expect(out.sources).toHaveLength(1);
  });

  test("refuses private hosts in the model's URLs, redirects and DNS included", async () => {
    const fetch = shops();
    const tool = await toolWith(fetch);
    const urls = ["http://192.168.1.1/shop", "https://router.local/calmboard", "http://127.0.0.1:8080/admin", "https://[::1]/x", "https://shop.example.com:8443/x", "file:///etc/passwd"];
    const out = await tool.run({ product: "Calmboard 75", urls }, aiContext());
    expect(fetch.calls).toHaveLength(0);
    expect(out.text).toBe('None of the shop pages read had a price for "Calmboard 75" in their schema.org data.');
    resolver.lookup = async () => [{ address: "10.0.0.4", family: 4 }];
    await tool.run({ product: "Calmboard 75", urls: ["https://kbdshop.eu/products/calmboard-75"] }, aiContext());
    expect(fetch.calls).toHaveLength(0);

    resolver.lookup = PUBLIC_LOOKUP;
    const hop = fakeFetch([["shop-redirect.example-store.com", () => new Response(null, { status: 302, headers: { location: "http://10.0.0.5/calmboard" } })]]);
    const redirected = await (await toolWith(hop)).run({ product: "Calmboard 75", urls: ["https://shop-redirect.example-store.com/calmboard"] }, aiContext());
    expect(hop.calls.map((c) => c.url)).toEqual(["https://shop-redirect.example-store.com/calmboard"]);
    expect(redirected.text).toContain("None of the shop pages read had a price");
  });

  test("says plainly when nothing is found, and when there is nothing to read", async () => {
    const tool = await toolWith(shops());
    const miss = await tool.run({ product: "Calmboard 99" }, aiContext({ results: PAGE_RESULTS }));
    expect(miss.text).toContain('None of the shop pages read had a price for "Calmboard 99" in their schema.org data. Prices were found for other products only: ');
    expect(miss.summary).toBe("No price found for “Calmboard 99”");
    const empty = await tool.run({ product: "Calmboard 75" }, aiContext());
    expect(empty.text).toBe("There are no shop pages to read: search for the product first, then pass the shop page URLs.");
    expect((await tool.run({ product: "  " }, aiContext())).text).toContain("Call compare_prices with a product name");
  });

  test("shop pages that fail are skipped, and all failing reads as nothing found", async () => {
    const tool = await toolWith(fakeFetch([[/./, () => new Response("down", { status: 503 })]]));
    const out = await tool.run({ product: "Calmboard 75" }, aiContext({ results: PAGE_RESULTS }));
    expect(out.text).toBe('None of the shop pages read had a price for "Calmboard 75" in their schema.org data.');
  });
});

describe("trankil-prices text from JSON-LD", () => {
  test("decodes the named HTML entities sites leave in their JSON-LD", () => {
    expect(cleanText("Recette inratable des crêpes moelleuses d&rsquo;Hervé Cuisine")).toBe("Recette inratable des crêpes moelleuses d’Hervé Cuisine");
    expect(cleanText("Cr&egrave;me br&ucirc;l&eacute;e &laquo; maison &raquo; &ndash; 4&nbsp;pers.")).toBe("Crème brûlée « maison » – 4 pers.");
    expect(cleanText("&Eacute;clair &amp; caf&eacute; &#8217; &#x2019; &unknown;")).toBe("Éclair & café ’ ’ &unknown;");
  });
});
