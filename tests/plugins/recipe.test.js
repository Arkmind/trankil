import { beforeEach, describe, expect, test } from "bun:test";
import { fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";
import { isPrivateIp, resolver } from "../../plugins/trankil-recipe/lib/jsonld.js";

const PUBLIC_LOOKUP = async () => [{ address: "93.184.216.34", family: 4 }];

const { slot, bank, mod } = await loadPlugin("trankil-recipe");
const { parseQuery, durationMinutes } = mod;
const fr = await readLocale("trankil-recipe", "fr");

const page = (...blocks) =>
  `<!doctype html><html><head><title>Recipe</title>${blocks
    .map((b) => `<script type="application/ld+json">${typeof b === "string" ? b : JSON.stringify(b)}</script>`)
    .join("")}</head><body><p>Lots of text and ads</p></body></html>`;

const html = (body, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });

const MARMITON = page({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": "https://www.marmiton.org/#website",
      name: "Marmiton",
      potentialAction: {
        "@type": "SearchAction",
        target: "https://www.marmiton.org/recettes/recherche.aspx?aqt={search_term_string}",
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "Recipe",
      name: "Pain perdu : la meilleure recette",
      recipeCategory: "Dessert",
      image: [
        "https://assets.afcdn.com/recipe/20100120/pain_w1024h1024.jpg",
        "https://assets.afcdn.com/recipe/20100120/pain_w1024h768.jpg",
      ],
      prepTime: "PT10M",
      cookTime: "PT10M",
      totalTime: "PT20M",
      recipeInstructions: [
        { "@type": "HowToStep", text: "Battre les oeufs avec le lait et le sucre." },
        { "@type": "HowToStep", text: "Tremper le pain puis le dorer à la poêle dans le beurre." },
      ],
      keywords: "pain perdu, brioche, dessert, Facile",
      aggregateRating: { "@type": "AggregateRating", reviewCount: 412, ratingValue: 4.8, bestRating: 5 },
      suitableForDiet: ["https://schema.org/VegetarianDiet"],
    },
  ],
});

const BRIOCHE = page({
  "@context": "https://schema.org",
  "@type": "Recipe",
  name: "Brioche pain perdu with salted caramel &amp; apples",
  image: { "@type": "ImageObject", url: "/images/brioche.jpg" },
  totalTime: "PT1H5M",
  recipeInstructions: "Preheat the oven to 180°C. Soak the brioche, then bake for 25 minutes and pour over the caramel.",
  aggregateRating: { "@type": "AggregateRating", ratingValue: "9.4", bestRating: "10", ratingCount: "87" },
});

const SAVOURY = page(
  "{ invalid json",
  `{"@context":"https://schema.org","@type":["Recipe","NewsArticle"],"name":"Savoury pain perdu, with comté","totalTime":"PT30M","recipeInstructions":[{"@type":"HowToSection","name":"Toast","itemListElement":[{"@type":"HowToStep","text":"Whisk the eggs with the milk and grated comté."},{"@type":"HowToStep","text":"Fry the slices in a pan until golden."}]}],"keywords":"vegetarian, savoury"}`,
);

const NOT_A_RECIPE = page({ "@context": "https://schema.org", "@type": "Article", headline: "The history of pain perdu" });

const RESULTS = [
  { url: "https://www.marmiton.org/recettes/recette_pain-perdu_11549.aspx", title: "Pain perdu", snippet: "", source: "Brave", sources: ["Brave"], score: 9 },
  { url: "https://en.wikipedia.org/wiki/French_toast", title: "French toast", snippet: "", source: "Brave", sources: ["Brave"], score: 8 },
  { url: "https://cooking.example-food.com/brioche-pain-perdu", title: "Brioche pain perdu", snippet: "", source: "Brave", sources: ["Brave"], score: 7 },
  { url: "https://www.youtube.com/watch?v=abc", title: "Video", snippet: "", source: "Brave", sources: ["Brave"], score: 6 },
  { url: "https://blog.cuisine-du-jour.fr/pain-perdu-sale-comte", title: "Pain perdu salé", snippet: "", source: "Brave", sources: ["Brave"], score: 5 },
  { url: "https://www.histoire-food.fr/pain-perdu", title: "Histoire", snippet: "", source: "Brave", sources: ["Brave"], score: 4 },
  { url: "http://127.0.0.1:8080/admin", title: "Internal", snippet: "", source: "Brave", sources: ["Brave"], score: 3 },
  { url: "https://router.local/recipe", title: "Local", snippet: "", source: "Brave", sources: ["Brave"], score: 2 },
];

const pages = () =>
  fakeFetch([
    ["marmiton.org", () => html(MARMITON)],
    ["example-food.com", () => html(BRIOCHE)],
    ["cuisine-du-jour.fr", () => html(SAVOURY)],
    ["histoire-food.fr", () => html(NOT_A_RECIPE)],
  ]);

beforeEach(() => {
  resolver.lookup = PUBLIC_LOOKUP;
  slot.init(fakePluginContext());
});

describe("trankil-recipe page fetch safety", () => {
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
    const fetch = pages();
    const out = await slot.execute("pain perdu recipe", fakeContext({ fetch, results: RESULTS }));
    expect(fetch.calls.length).toBe(0);
    expect(out?.html ?? "").toBe("");
  });

  test("never fetches when the host does not resolve", async () => {
    resolver.lookup = async () => {
      throw new Error("ENOTFOUND");
    };
    const fetch = pages();
    await slot.execute("pain perdu recipe", fakeContext({ fetch, results: RESULTS }));
    expect(fetch.calls.length).toBe(0);
  });
});

describe("trankil-recipe triggers", () => {
  test.each([
    ["pain perdu recipe", "pain perdu"],
    ["Pain perdu recipes", "Pain perdu"],
    ["recipe for banana bread", "banana bread"],
    ["recipes of a tarte tatin", "tarte tatin"],
    ["how to make french toast", "french toast"],
  ])("%s", (query, dish) => {
    expect(parseQuery(query)).toEqual({ dish, lang: "" });
    expect(slot.trigger(query)).toBe(true);
  });

  test.each([
    ["recette pain perdu", "pain perdu"],
    ["recette du pain perdu", "pain perdu"],
    ["recette de la blanquette", "blanquette"],
    ["recette d'un gâteau au yaourt", "gâteau au yaourt"],
    ["recette d’un gâteau au yaourt", "gâteau au yaourt"],
    ["crêpes recette", "crêpes"],
    ["pain perdu recette", "pain perdu"],
    ["recette de la quiche lorraine", "quiche lorraine"],
    ["recette crepe", "crepe"],
    ["RECETTE CRÊPES", "CRÊPES"],
    ["recette facile de crêpes", "crêpes"],
    ["crêpes recette facile", "crêpes"],
    ["recettes de cookies", "cookies"],
    ["idée recette poulet", "poulet"],
    ["idees de recettes avec du poulet", "poulet"],
    ["recette vegetarienne de lasagnes", "lasagnes"],
    ["recette sans gluten gateau", "gateau"],
    ["comment faire une quiche", "quiche"],
    ["comment faire des crêpes", "crêpes"],
    ["Comment faire des crepes ?", "crepes"],
    ["comment préparer un risotto", "risotto"],
    ["comment preparer un risotto", "risotto"],
    ["comment cuisiner les poireaux", "poireaux"],
    ["comment cuire le riz", "riz"],
    ["comment on fait une pâte à pizza", "pâte à pizza"],
    ["comment fait-on la mayonnaise", "mayonnaise"],
    ["comment réussir une pâte à choux", "pâte à choux"],
    ["préparation pâte à crêpes", "pâte à crêpes"],
    ["preparation pate a crepes", "pate a crepes"],
    ["faire un gâteau au chocolat", "gâteau au chocolat"],
    ["recette de grand-mère pot au feu", "pot au feu"],
  ])("French: %s", (query, dish) => {
    expect(parseQuery(query)).toEqual({ dish, lang: "fr" });
    expect(slot.trigger(query)).toBe(true);
  });

  test.each([
    "recipe",
    "recipes",
    "recette",
    "recipe for disaster",
    "recipe app",
    "best recipe app",
    "easy recipes",
    "recettes fiscales",
    "recette fiscale",
    "recettes de l'état",
    "recette informatique",
    "cahier de recette",
    "environnement de recette",
    "comment faire un cv",
    "comment faire une capture d'écran",
    "comment faire une capture d’ecran",
    "comment faire un noeud de cravate",
    "comment faire un nœud de cravate",
    "comment préparer un entretien d'embauche",
    "comment faire un virement",
    "faire une demande de passeport",
    "comment faire du vélo",
    "comment faire de la pâte à modeler",
    "comment faire de la crème solaire",
    "faire un masque au miel",
    "temps de cuisson",
    "recette de",
    "comment faire",
    "weather tomorrow",
    "12 € in yen",
    "pont du gard",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("ISO 8601 durations", () => {
    expect(durationMinutes("PT20M")).toBe(20);
    expect(durationMinutes("PT1H10M")).toBe(70);
    expect(durationMinutes("P0DT0H45M")).toBe(45);
    expect(durationMinutes("20 min")).toBe(0);
    expect(durationMinutes("P")).toBe(0);
  });
});

describe("trankil-recipe rendering", () => {
  test("reads schema.org recipes from the result pages", async () => {
    const fetch = pages();
    const out = await slot.execute("pain perdu recipe", fakeContext({ fetch, results: RESULTS }));
    const html = resolveTemplates(out.html, bank);
    const fetched = fetch.calls.map((c) => new URL(c.url).hostname);
    expect(fetched.sort()).toEqual(["blog.cuisine-du-jour.fr", "cooking.example-food.com", "www.histoire-food.fr", "www.marmiton.org"]);
    expect(fetch.calls[0].init.headers["User-Agent"]).toContain("Trankil-degoog");
    expect(fetch.calls[0].init.redirect).toBe("manual");

    expect(html).toContain('data-tk="recipe"');
    expect(html).toContain('<h2 class="tk-h">Recipes</h2>');
    expect(html).toContain(">Pain perdu</span>");
    expect(html).not.toContain("meilleure recette");
    expect(html).toContain("20 min · 4.8 ★");
    expect(html).toContain("Brioche pain perdu with salted caramel &amp; apples");
    expect(html).toContain("1 h 5 min · 4.7 ★");
    expect(html).toContain("Savoury pain perdu, with comté");
    expect(html).toContain(">30 min</span>");
    expect(html).toContain("marmiton.org");
    expect(html).toContain("cuisine-du-jour.fr");

    expect(html).toContain(`/api/proxy/image?url=${encodeURIComponent("https://assets.afcdn.com/recipe/20100120/pain_w1024h1024.jpg")}`);
    expect(html).toContain(`/api/proxy/image?url=${encodeURIComponent("https://cooking.example-food.com/images/brioche.jpg")}`);
    expect(html).toContain('class="tk-rcp-ph"');
    expect(html).not.toMatch(/src="https?:/);

    expect(html).toContain('href="https://www.marmiton.org/recettes/recette_pain-perdu_11549.aspx" target="_blank" rel="noopener noreferrer"');
    expect(html).toContain('data-min="20" data-veg="1" data-oven="0"');
    expect(html).toContain('data-min="65" data-veg="0" data-oven="1"');
    expect(html).toContain('data-min="30" data-veg="1" data-oven="0"');

    expect(html).toContain('data-filter="quick"');
    expect(html).toContain('data-filter="veg"');
    expect(html).toContain('data-filter="nooven"');
    expect(html).toContain("Under 30 min");
    expect(html).toContain("No recipe here matches those filters.");

    expect(html).toContain("Recipe sites, read from schema.org");
    expect(html).toContain('href="https://www.marmiton.org/recettes/recherche.aspx?aqt=pain%20perdu"');
    expect(html).toContain("More on marmiton.org");
  });

  test("hides filter chips that would not change anything", async () => {
    const fetch = fakeFetch([
      ["marmiton.org", html(MARMITON)],
      ["cuisine-du-jour.fr", html(SAVOURY)],
    ]);
    const out = await slot.execute("pain perdu recipe", fakeContext({ fetch, results: RESULTS }));
    const html2 = resolveTemplates(out.html, bank);
    expect(html2).toContain("Savoury pain perdu");
    expect(html2).not.toContain('data-filter="veg"');
    expect(html2).not.toContain('data-filter="nooven"');
    expect(html2).not.toContain('data-filter="quick"');
  });

  test("relevant recipes come first, extra ones start hidden", async () => {
    const other = page({ "@context": "https://schema.org", "@type": "Recipe", name: "Cake aux olives", totalTime: "PT1H" });
    const results = [
      { url: "https://a-cuisine.fr/cake" },
      { url: "https://www.marmiton.org/recettes/pain-perdu" },
      { url: "https://cooking.example-food.com/brioche" },
      { url: "https://blog.cuisine-du-jour.fr/sale" },
    ];
    const fetch = fakeFetch([
      ["a-cuisine.fr", html(other)],
      ["marmiton.org", html(MARMITON)],
      ["example-food.com", html(BRIOCHE)],
      ["cuisine-du-jour.fr", html(SAVOURY)],
    ]);
    const out = await slot.execute("pain perdu recipe", fakeContext({ fetch, results }));
    const items = [...out.html.matchAll(/<a class="tk-rcp-item"[^>]*>/g)].map((m) => m[0]);
    expect(items).toHaveLength(4);
    expect(items[0]).toContain("marmiton.org");
    expect(items[3]).toContain("a-cuisine.fr");
    expect(items[3]).toContain(" hidden");
    expect(items[2]).not.toContain(" hidden");
  });

  test("the same recipe syndicated twice is shown once", async () => {
    const fetch = fakeFetch([
      ["marmiton.org", html(MARMITON)],
      ["marmiton-mirror.fr", html(MARMITON)],
      ["cuisine-du-jour.fr", html(SAVOURY)],
    ]);
    const results = [{ url: "https://www.marmiton.org/a" }, { url: "https://marmiton-mirror.fr/a" }, { url: "https://blog.cuisine-du-jour.fr/b" }];
    const out = await slot.execute("pain perdu recipe", fakeContext({ fetch, results }));
    expect(out.html.match(/class="tk-rcp-item"/g)).toHaveLength(2);
    expect(out.html).toContain("https://www.marmiton.org/a");
    expect(out.html).not.toContain("marmiton-mirror.fr");
  });

  test("follows a redirect to a public host but never to a private one", async () => {
    const fetch = fakeFetch([
      ["https://old.example-food.com/", new Response(null, { status: 301, headers: { location: "https://cooking.example-food.com/brioche" } })],
      ["https://cooking.example-food.com/brioche", html(BRIOCHE)],
      ["https://www.marmiton.org/", html(MARMITON)],
      ["https://bad-redirect.fr/", new Response(null, { status: 302, headers: { location: "http://192.168.1.1/" } })],
    ]);
    const results = [
      { url: "https://old.example-food.com/brioche" },
      { url: "https://www.marmiton.org/recette" },
      { url: "https://bad-redirect.fr/recette" },
    ];
    const out = await slot.execute("pain perdu recipe", fakeContext({ fetch, results }));
    expect(out.html).toContain("Brioche pain perdu");
    expect(fetch.calls.some((c) => c.url.includes("192.168"))).toBe(false);
  });

  test("skips pages that fail, and renders nothing with fewer than two recipes", async () => {
    const fetch = fakeFetch([
      ["marmiton.org", html(MARMITON)],
      ["example-food.com", html("Forbidden", 403)],
      ["cuisine-du-jour.fr", () => Promise.reject(new DOMException("The operation timed out.", "TimeoutError"))],
      ["histoire-food.fr", html(page("{ not json"))],
    ]);
    const out = await slot.execute("pain perdu recipe", fakeContext({ fetch, results: RESULTS }));
    expect(out.html).toBe("");
  });

  test("no results means no request and no card", async () => {
    const fetch = pages();
    expect((await slot.execute("pain perdu recipe", fakeContext({ fetch, results: [] }))).html).toBe("");
    expect((await slot.execute("pain perdu recipe", { fetch })).html).toBe("");
    expect((await slot.execute("weather tomorrow", fakeContext({ fetch, results: RESULTS }))).html).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });

  test("a French query on an English page answers in French and puts French recipes first", async () => {
    const english = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const quiche = (name, extra) => page({ "@context": "https://schema.org", "@type": "Recipe", name, ...extra });
      const results = [
        { url: "https://www.allrecipes-like.com/quiche" },
        { url: "https://www.marmiton.org/recettes/quiche" },
        { url: "https://cuisine.example.com/quiche-fr" },
      ];
      const fetch = fakeFetch([
        ["allrecipes-like.com", html(quiche("Classic quiche", { totalTime: "PT55M", recipeInstructions: "Preheat the oven and bake the crust, then pour the filling and bake until set." }))],
        ["marmiton.org", html(quiche("Quiche lorraine", { totalTime: "PT1H15M", recipeYield: "4 personnes", aggregateRating: { ratingValue: 4.6, reviewCount: 120 }, recipeInstructions: "Préchauffer le four. Étaler la pâte dans le moule et verser les œufs battus avec la crème." }))],
        ["cuisine.example.com", html(quiche("Quiche aux poireaux", { inLanguage: "fr-FR", totalTime: "PT40M", recipeYield: 1 }))],
      ]);
      const out = await slot.execute("comment faire une quiche", fakeContext({ fetch, results, locale: "en-US" }));
      const html2 = resolveTemplates(out.html, bank);
      expect(html2).toContain('aria-label="Recettes de vos résultats"');
      expect(html2).toContain('<h2 class="tk-h">Recettes</h2>');
      expect(html2).toContain("1 h 15 min · 4 personnes · 4,6 ★");
      expect(html2).toContain("40 min · 1 personne");
      expect(html2).toContain("Sites de recettes, lus via schema.org");
      expect(html2).toContain("Aucune recette ici ne correspond à ces filtres.");
      const items = [...html2.matchAll(/<a class="tk-rcp-item" href="([^"]+)"/g)].map((m) => m[1]);
      expect(items).toEqual(["https://www.marmiton.org/recettes/quiche", "https://cuisine.example.com/quiche-fr", "https://www.allrecipes-like.com/quiche"]);
      expect(html2).not.toContain("Recipes from your results");
    } finally {
      slot.t = english;
    }
  });

  test("parsed pages are cached by URL", async () => {
    const fetch = pages();
    await slot.execute("pain perdu recipe", fakeContext({ fetch, results: RESULTS }));
    const first = fetch.calls.length;
    const out = await slot.execute("recette pain perdu", fakeContext({ fetch, results: RESULTS, locale: "fr-FR" }));
    expect(fetch.calls.length).toBe(first);
    expect(out.html).toContain("data-tk=\"recipe\"");
  });
});
