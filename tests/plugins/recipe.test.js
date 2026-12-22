import { beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";
import { cleanText, isPrivateIp, resolver } from "../../plugins/trankil-recipe/lib/jsonld.js";
import { recipeFirst } from "../../plugins/trankil-recipe/lib/recipes.js";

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
    ["how to make pancakes", "pancakes"],
    ["how to cook rice", "rice"],
  ])("%s", (query, dish) => {
    expect(parseQuery(query)).toEqual({ dish, lang: "en" });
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
    ["pâte à crêpes", "pâte à crêpes"],
    ["pate a crepe", "pate a crepe"],
    ["pâte à pizza", "pâte à pizza"],
    ["pâte brisée", "pâte brisée"],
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
    "how to make money",
    "how to make friends",
    "pâte à modeler",
    "pâte à sel",
    "pâtes",
    "idée recette",
    "idées recettes",
    "recette du bonheur",
    "recette pour 4 personnes",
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
    expect(html).toContain("20\u00a0min · 4.8\u00a0★");
    expect(html).toContain("Brioche pain perdu with salted caramel &amp; apples");
    expect(html).toContain("1\u00a0h\u00a05\u00a0min · 4.7\u00a0★");
    expect(html).toContain("Savoury pain perdu, with comté");
    expect(html).toContain(">30\u00a0min</span>");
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

  test("relevant recipes come first, in the query's language, extra ones start hidden", async () => {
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
    expect(items[0]).toContain("example-food.com");
    expect(items[1]).toContain("marmiton.org");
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
      expect(html2).toContain("1\u00a0h\u00a015\u00a0min · 4\u00a0personnes · 4,6\u00a0★");
      expect(html2).toContain("40\u00a0min · 1\u00a0personne");
      expect(html2).toContain("Sites de recettes, lus via schema.org");
      expect(html2).toContain("Aucune recette ici ne correspond à ces filtres.");
      const items = [...html2.matchAll(/<a class="tk-rcp-item" href="([^"]+)"/g)].map((m) => m[1]);
      expect(items).toEqual(["https://www.marmiton.org/recettes/quiche", "https://cuisine.example.com/quiche-fr", "https://www.allrecipes-like.com/quiche"]);
      expect(html2).not.toContain("Recipes from your results");
    } finally {
      slot.t = english;
    }
  });

  test("an English query on a French page answers in English and puts English recipes first", async () => {
    const english = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const quiche = (name, extra) => page({ "@context": "https://schema.org", "@type": "Recipe", name, ...extra });
      const results = [
        { url: "https://www.marmiton.org/recettes/quiche" },
        { url: "https://www.allrecipes-like.com/quiche" },
      ];
      const fetch = fakeFetch([
        ["marmiton.org", html(quiche("Quiche lorraine", { totalTime: "PT1H15M", recipeYield: "4 personnes", recipeInstructions: "Préchauffer le four. Étaler la pâte dans le moule et verser les œufs battus avec la crème." }))],
        ["allrecipes-like.com", html(quiche("Classic quiche", { totalTime: "PT55M", recipeYield: "6", recipeInstructions: "Preheat the oven and bake the crust, then pour the filling and bake until set." }))],
      ]);
      const out = (await slot.execute("quiche recipe", fakeContext({ fetch, results, locale: "fr-FR" }))).html;
      expect(out).toContain('<h2 class="tk-h">Recipes</h2>');
      expect(out).toContain("55\u00a0min · 6\u00a0servings");
      expect(out).toContain("1\u00a0h\u00a015\u00a0min · 4\u00a0servings");
      const items = [...out.matchAll(/<a class="tk-rcp-item" href="([^"]+)"/g)].map((m) => m[1]);
      expect(items).toEqual(["https://www.allrecipes-like.com/quiche", "https://www.marmiton.org/recettes/quiche"]);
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

describe("trankil-recipe: the read_recipe tool for AI mode", () => {
  const CREPES_URL = "https://www.crepes-maison.fr/recette-crepes";
  const CREPES = page({
    "@context": "https://schema.org",
    "@type": "Recipe",
    name: "Crêpes : la recette facile",
    inLanguage: "fr",
    prepTime: "PT15M",
    cookTime: "PT50M",
    recipeYield: "4 personnes",
    recipeIngredient: ["250 g de farine", "4 oeufs", "50 cl de lait", "1 pincée de sel"],
    recipeInstructions: [
      { "@type": "HowToStep", text: "Mélanger la farine et les oeufs." },
      { "@type": "HowToStep", text: "Ajouter le lait petit à petit, laisser reposer 1 h." },
      { "@type": "HowToStep", text: "Cuire les crêpes dans une poêle chaude." },
    ],
    aggregateRating: { "@type": "AggregateRating", ratingValue: 4.6, reviewCount: 120 },
  });
  const PAGE_RESULTS = RESULTS.map(({ title, url }, i) => ({ n: i + 1, title, url }));
  const toolWith = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.read_recipe;

  test("offers read_recipe in the recipes group, always available", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["read_recipe"]);
    expect(tools.read_recipe.group).toBe("recipes");
    expect(tools.read_recipe.available).toBeUndefined();
    expect(tools.read_recipe.call({ url: CREPES_URL })).toBe(`recipe("${CREPES_URL}")`);
    expect(tools.read_recipe.call({ dish: "pain perdu" })).toBe('recipe("pain perdu")');
  });

  test("reads ingredients, steps, times and servings from the URL the model gives", async () => {
    const fetch = fakeFetch([["crepes-maison.fr", () => html(CREPES)]]);
    const out = await (await toolWith(fetch)).run({ url: CREPES_URL }, aiContext());
    expect(fetch.calls.map((c) => c.url)).toEqual([CREPES_URL]);
    expect(out.text).toBe(
      [
        `Crêpes, from crepes-maison.fr: ${CREPES_URL}`,
        "Time: 1 h 5 min in all (prep 15 min, cook 50 min). Serves 4. Rated 4.6/5.",
        "Ingredients:",
        "- 250 g de farine",
        "- 4 oeufs",
        "- 50 cl de lait",
        "- 1 pincée de sel",
        "Steps:",
        "1. Mélanger la farine et les oeufs.",
        "2. Ajouter le lait petit à petit, laisser reposer 1 h.",
        "3. Cuire les crêpes dans une poêle chaude.",
      ].join("\n"),
    );
    expect(out.summary).toBe("Crêpes · 1\u00a0h\u00a05\u00a0min · 4\u00a0servings");
    expect(out.sources).toEqual([
      { title: "Crêpes", url: CREPES_URL, snippet: "Time: 1 h 5 min in all (prep 15 min, cook 50 min). Serves 4. Rated 4.6/5.", name: "crepes-maison.fr" },
    ]);
  });

  test("a very long recipe is cut to a few thousand characters, keeping whole lines", async () => {
    const LONG = page({
      "@context": "https://schema.org",
      "@type": "Recipe",
      name: "Cassoulet",
      recipeIngredient: Array.from({ length: 60 }, (_, i) => `${i + 1} ingredient with a long description ${"x".repeat(100)}`),
      recipeInstructions: Array.from({ length: 40 }, (_, i) => ({ "@type": "HowToStep", text: `Step ${i + 1} ${"y".repeat(500)}` })),
    });
    const out = await (await toolWith(fakeFetch([["cassoulet.example-food.com", () => html(LONG)]]))).run({ url: "https://cassoulet.example-food.com/r" }, aiContext());
    expect(out.text.length).toBeLessThanOrEqual(4600);
    expect(out.text.endsWith("\n… (the rest is on the page)")).toBe(true);
    expect(out.text.split("\n").at(-2)).toMatch(/^- \d+ ingredient with a long description x{100}$/);
  });

  test("without a URL, reads the recipe pages among the results, best match for the dish and the conversation's language first", async () => {
    const fetch = pages();
    const tool = await toolWith(fetch);
    const english = await tool.run({ dish: "pain perdu" }, aiContext({ results: PAGE_RESULTS }));
    expect(english.text.startsWith("Brioche pain perdu with salted caramel & apples, from cooking.example-food.com:")).toBe(true);
    const out = await tool.run({ dish: "pain perdu" }, aiContext({ lang: "fr", results: PAGE_RESULTS }));
    expect(fetch.calls.some((c) => /wikipedia|youtube|127\.0\.0\.1|router\.local/.test(c.url))).toBe(false);
    expect(out.text.startsWith("Pain perdu, from marmiton.org: https://www.marmiton.org/recettes/recette_pain-perdu_11549.aspx\n")).toBe(true);
    expect(out.text).toContain("Time: 20 min in all (prep 10 min, cook 10 min). Rated 4.8/5. Vegetarian.");
    expect(out.text).toContain("Ingredients: not listed in the page's schema.org data.");
    expect(out.text).toContain("1. Battre les oeufs avec le lait et le sucre.");
    expect(out.text).toContain(
      "\n\nOther recipes among the results:\nSavoury pain perdu, with comté (30 min, blog.cuisine-du-jour.fr) https://blog.cuisine-du-jour.fr/pain-perdu-sale-comte\nBrioche pain perdu with salted caramel & apples (1 h 5 min, cooking.example-food.com) https://cooking.example-food.com/brioche-pain-perdu",
    );
    expect(out.summary).toBe("Pain perdu · 20\u00a0min");
    expect(out.sources.map((source) => source.name)).toEqual(["marmiton.org", "blog.cuisine-du-jour.fr", "cooking.example-food.com"]);
  });

  test("a French conversation gets a French summary", async () => {
    const english = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const tool = await toolWith(fakeFetch([["crepes-maison.fr", () => html(CREPES)], ["histoire-food.fr", () => html(NOT_A_RECIPE)]]));
      const ctx = aiContext({ locale: "fr-FR", lang: "fr" });
      expect((await tool.run({ url: CREPES_URL }, ctx)).summary).toBe("Crêpes · 1\u00a0h\u00a05\u00a0min · 4\u00a0personnes");
      expect((await tool.run({ url: "https://www.histoire-food.fr/pain-perdu" }, ctx)).summary).toBe("Aucune recette trouvée");
    } finally {
      slot.t = english;
    }
  });

  test("says plainly when there is no recipe, no match, or nothing to read", async () => {
    const tool = await toolWith(pages());
    const article = await tool.run({ url: "https://www.histoire-food.fr/pain-perdu" }, aiContext());
    expect(article).toEqual({
      text: "No recipe could be read from https://www.histoire-food.fr/pain-perdu: the page is out of reach or has no schema.org recipe.",
      summary: "No recipe found",
    });
    const other = await tool.run({ dish: "ratatouille" }, aiContext({ results: PAGE_RESULTS }));
    expect(other.text).toBe('None of the recipes found is for "ratatouille". Found: Brioche pain perdu with salted caramel & apples; Pain perdu; Savoury pain perdu, with comté.');
    expect((await tool.run({}, aiContext())).text).toBe("There are no recipe pages to read: search for the dish first, then pass a recipe page URL.");
  });

  test("refuses private hosts in the model's URL, redirects and DNS included", async () => {
    const fetch = fakeFetch([
      ["crepes-maison.fr", () => html(CREPES)],
      ["bad-redirect.fr", () => new Response(null, { status: 302, headers: { location: "http://192.168.1.1/recette" } })],
    ]);
    const tool = await toolWith(fetch);
    for (const url of ["http://192.168.1.1/recette", "https://router.local/recette", "http://127.0.0.1:8080/admin", "https://[::1]/x", "https://www.crepes-maison.fr:8443/x", "file:///etc/passwd"]) {
      expect((await tool.run({ url }, aiContext())).summary).toBe("No recipe found");
    }
    expect(fetch.calls).toHaveLength(0);
    await tool.run({ url: "https://bad-redirect.fr/recette" }, aiContext());
    expect(fetch.calls.map((c) => c.url)).toEqual(["https://bad-redirect.fr/recette"]);
    resolver.lookup = async () => [{ address: "10.1.2.3", family: 4 }];
    expect((await tool.run({ url: CREPES_URL }, aiContext())).summary).toBe("No recipe found");
    expect(fetch.calls).toHaveLength(1);
  });

  test("a page that fails reads as no recipe, and parsed pages share the widget's cache", async () => {
    const down = await toolWith(fakeFetch([["crepes-maison.fr", () => html("Unavailable", 503)]]));
    expect((await down.run({ url: CREPES_URL }, aiContext())).summary).toBe("No recipe found");
    const fetch = fakeFetch([["crepes-maison.fr", () => html(CREPES)]]);
    const tool = await toolWith(fetch);
    await tool.run({ url: CREPES_URL }, aiContext());
    await tool.run({ url: CREPES_URL }, aiContext());
    expect(fetch.calls).toHaveLength(1);
  });
});

describe("trankil-recipe page order", () => {
  test("recipe pages come before the rest, and site home pages are dropped", () => {
    const urls = [
      "https://www.make.com",
      "https://www.allrecipes.com/recipe/21014/good-old-fashioned-pancakes",
      "https://www.make.com/login",
      "https://us1.make.com/",
      "https://www.bbc.co.uk/food/recipes/how_to_make_pancakes_02824",
      "https://www.marmiton.org/recettes/recette_pate-a-crepes_12372.aspx",
    ];
    expect(recipeFirst(urls.map((url) => ({ url }))).map((r) => r.url)).toEqual([
      "https://www.allrecipes.com/recipe/21014/good-old-fashioned-pancakes",
      "https://www.bbc.co.uk/food/recipes/how_to_make_pancakes_02824",
      "https://www.marmiton.org/recettes/recette_pate-a-crepes_12372.aspx",
      "https://www.make.com/login",
    ]);
  });

  test("odd entries are ignored", () => {
    expect(recipeFirst(null)).toEqual([]);
    expect(recipeFirst([{ url: "not a url" }, {}, { url: "https://example.com/blog/pancakes" }]).map((r) => r.url)).toEqual(["https://example.com/blog/pancakes"]);
  });
});

describe("trankil-recipe text from JSON-LD", () => {
  test("decodes the named HTML entities sites leave in their JSON-LD", () => {
    expect(cleanText("Recette inratable des crêpes moelleuses d&rsquo;Hervé Cuisine")).toBe("Recette inratable des crêpes moelleuses d’Hervé Cuisine");
    expect(cleanText("Cr&egrave;me br&ucirc;l&eacute;e &laquo; maison &raquo; &ndash; 4&nbsp;pers.")).toBe("Crème brûlée « maison » – 4 pers.");
    expect(cleanText("&Eacute;clair &amp; caf&eacute; &#8217; &#x2019; &unknown;")).toBe("Éclair & café ’ ’ &unknown;");
  });
});

describe("trankil-recipe client", () => {
  test("a photo that fails to load becomes the placeholder", async () => {
    const saved = { document: globalThis.document, Element: globalThis.Element, HTMLImageElement: globalThis.HTMLImageElement };
    const listeners = {};
    class FakeElement {
      constructor(tag) {
        this.tagName = tag.toUpperCase();
        this.attrs = {};
        this.className = "";
      }
      setAttribute(name, value) {
        this.attrs[name] = value;
      }
    }
    class FakeImage extends FakeElement {
      constructor(inCard) {
        super("img");
        this.inCard = inCard;
        this.replaced = null;
      }
      closest(selector) {
        return this.inCard && selector === '.tk-w[data-tk="recipe"] .tk-rcp-item' ? {} : null;
      }
      replaceWith(node) {
        this.replaced = node;
      }
    }
    globalThis.Element = FakeElement;
    globalThis.HTMLImageElement = FakeImage;
    globalThis.document = {
      addEventListener: (type, fn, capture) => (listeners[type] ??= []).push({ fn, capture }),
      createElement: (tag) => new FakeElement(tag),
    };
    try {
      const code = await Bun.file(new URL("../../plugins/trankil-recipe/script.js", import.meta.url)).text();
      new Function("__PLUGIN_ID__", code)("trankil-recipe");
      expect(listeners.error?.[0]?.capture).toBe(true);
      const broken = new FakeImage(true);
      const elsewhere = new FakeImage(false);
      for (const { fn } of listeners.error) {
        fn({ target: broken });
        fn({ target: elsewhere });
      }
      expect(broken.replaced?.className).toBe("tk-rcp-ph");
      expect(broken.replaced?.attrs["aria-hidden"]).toBe("true");
      expect(elsewhere.replaced).toBeNull();
    } finally {
      Object.assign(globalThis, saved);
    }
  });
});
