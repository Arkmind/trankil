import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-nutrition");
const { localFood, localTable } = await import("../../plugins/trankil-nutrition/lib/local.js");
const { parseQuery, sanitizeKey } = mod;
const fr = await readLocale("trankil-nutrition", "fr");

const _n = (nutrientId, nutrientNumber, nutrientName, unitName, value) => ({
  nutrientId,
  nutrientName,
  nutrientNumber,
  unitName,
  derivationCode: "A",
  value,
});

const APPLE_RAW = {
  fdcId: 171688,
  description: "Apples, raw, with skin (Includes foods for USDA's Food Distribution Program)",
  dataType: "SR Legacy",
  publishedDate: "2019-04-01",
  ndbNumber: "9003",
  foodCategory: "Fruits and Fruit Juices",
  foodMeasures: [],
  foodNutrients: [
    _n(1003, "203", "Protein", "G", 0.26),
    _n(1004, "204", "Total lipid (fat)", "G", 0.17),
    _n(1005, "205", "Carbohydrate, by difference", "G", 13.8),
    _n(1008, "208", "Energy", "KCAL", 52),
    _n(2000, "269", "Sugars, total including NLEA", "G", 10.4),
    _n(1079, "291", "Fiber, total dietary", "G", 2.4),
    _n(1258, "606", "Fatty acids, total saturated", "G", 0.028),
  ],
  score: 512.3,
};

const APPLE_JUICE = {
  fdcId: 173933,
  description: "Apple juice, canned or bottled, unsweetened, without added ascorbic acid",
  dataType: "SR Legacy",
  foodMeasures: [],
  foodNutrients: [_n(1008, "208", "Energy", "KCAL", 46), _n(1005, "205", "Carbohydrate, by difference", "G", 11.3)],
  score: 498.1,
};

const CROISSANT = {
  fdcId: 172756,
  description: "Croissants, apple",
  dataType: "SR Legacy",
  foodMeasures: [],
  foodNutrients: [_n(1008, "208", "Energy", "KCAL", 254)],
  score: 401.2,
};

const FUJI = {
  fdcId: 1750340,
  description: "Apples, fuji, with skin, raw",
  dataType: "Foundation",
  foodNutrients: [
    _n(2047, "957", "Energy (Atwater General Factors)", "KCAL", 63),
    _n(1003, "203", "Protein", "G", 0.15),
    _n(1004, "204", "Total lipid (fat)", "G", 0.16),
    _n(1005, "205", "Carbohydrate, by difference", "G", 15.7),
  ],
  score: 470.4,
};

const SEARCH = { totalHits: 4, currentPage: 1, totalPages: 1, foods: [APPLE_JUICE, CROISSANT, FUJI, APPLE_RAW] };

const _portion = (id, gramWeight, modifier) => ({
  id,
  amount: 1,
  gramWeight,
  sequenceNumber: id,
  modifier,
  measureUnit: { id: 9999, name: "undetermined", abbreviation: "undetermined" },
});

const DETAIL = {
  fdcId: 171688,
  description: APPLE_RAW.description,
  dataType: "SR Legacy",
  foodNutrients: [
    { type: "FoodNutrient", id: 1, nutrient: { id: 1008, number: "208", name: "Energy", unitName: "kcal" }, amount: 52 },
  ],
  foodPortions: [
    _portion(1, 125, "cup, quartered or chopped"),
    _portion(2, 109, "cup slices"),
    _portion(3, 223, 'large (3-1/4" dia)'),
    _portion(4, 182, 'medium (3" dia)'),
    _portion(5, 149, 'small (2-3/4" dia)'),
  ],
};

const usda = (search = SEARCH, detail = DETAIL) =>
  fakeFetch([
    [/api\.nal\.usda\.gov\/fdc\/v1\/foods\/search\?/, search],
    [/api\.nal\.usda\.gov\/fdc\/v1\/food\/171688$/, detail],
  ]);

describe("trankil-nutrition parsing", () => {
  test.each([
    ["calories in an apple", "apple"],
    ["Calories in a banana?", "banana"],
    ["how many calories in an avocado", "avocado"],
    ["how many calories are in a boiled egg", "boiled egg"],
    ["apple calories", "apple"],
    ["banana kcal", "banana"],
    ["avocado nutrition facts", "avocado"],
    ["nutrition facts for brown rice", "brown rice"],
    ["protein in eggs", "egg whole"],
    ["calories in 2 eggs", "egg whole"],
  ])("%s", (query, term) => {
    expect(slot.trigger(query)).toBe(true);
    expect(parseQuery(query).term).toBe(term);
    expect(parseQuery(query).lang).toBe("");
  });

  test.each([
    ["calories dans une pomme", "pomme", "apples with skin"],
    ["combien de calories dans une banane", "banane", "bananas"],
    ["pomme de terre valeurs nutritionnelles", "pomme de terre", "potatoes flesh and skin"],
    ["valeurs nutritionnelles de la pomme", "pomme", "apples with skin"],
    ["protéines dans un oeuf", "œuf", "egg whole"],
    ["Protéines dans un œuf ?", "œuf", "egg whole"],
    ["proteines oeuf", "œuf", "egg whole"],
    ["œuf protéines", "œuf", "egg whole"],
    ["glucides dans le riz", "riz", "rice white long-grain"],
    ["lipides avocat", "avocat", "avocados"],
    ["teneur en fibres des lentilles", "lentilles", "lentils"],
    ["taux de sucre dans une banane", "banane", "bananas"],
    ["kcal pomme", "pomme", "apples with skin"],
    ["calorie banane", "banane", "bananas"],
    ["CALORIES BANANE", "banane", "bananas"],
    ["banane calories", "banane", "bananas"],
    ["apport calorique d'une pomme", "pomme", "apples with skin"],
    ["apport calorique d’une pomme", "pomme", "apples with skin"],
    ["valeur nutritive du saumon", "saumon", "fish salmon atlantic farmed"],
    ["valeur energetique des peches", "pêches", "peaches"],
    ["combien de calories dans un œuf", "œuf", "egg whole"],
    ["combien de calories y a-t-il dans une pomme", "pomme", "apples with skin"],
    ["combien de calories contient une banane", "banane", "bananas"],
    ["banane combien de calories", "banane", "bananas"],
    ["nombre de calories dans une pomme", "pomme", "apples with skin"],
    ["calories d'une pomme", "pomme", "apples with skin"],
    ["calories dans des haricots verts", "haricots verts", "beans snap green"],
    ["calories oeufs durs", "œufs durs", "egg whole hard-boiled"],
    ["valeurs nutritionnelles du blanc de poulet", "blanc de poulet", "chicken broilers or fryers breast meat only"],
    ["calories dans un kiwi", "kiwi", "kiwifruit green"],
    ["combien de kcal dans un croissant", "croissant", "croissants butter"],
  ])("French: %s", (query, name, term) => {
    expect(slot.trigger(query)).toBe(true);
    expect(parseQuery(query, "en-US")).toMatchObject({ lang: "fr", name, term });
  });

  test.each([
    ["combien de calories dans 2 oeufs", { count: 2 }],
    ["combien de protéines dans 100 g de poulet", { grams: 100 }],
    ["calories 150 g de riz", { grams: 150 }],
    ["calories dans 150g de riz", { grams: 150 }],
    ["calories dans 1,5 kg de pommes de terre", { grams: 1500 }],
    ["calories dans 25 cl de jus d'orange", { grams: 250 }],
    ["calories dans deux oeufs", { count: 2 }],
    ["calories dans une demi baguette", { count: 0.5 }],
    ["calories dans un verre de lait", { count: 1, measure: "glass" }],
    ["calories dans 2 tranches de pain complet", { count: 2, measure: "slice" }],
    ["calories d'une cuillère à soupe d'huile d'olive", { count: 1, measure: "tbsp" }],
    ["calories in 2 eggs", { count: 2 }],
    ["calories in 100g of rice", { grams: 100 }],
    ["calories dans un oeuf", null],
  ])("quantity: %s", (query, quantity) => {
    expect(parseQuery(query).quantity).toEqual(quantity);
  });

  test("bare food names: French words make a French query on any page, shared words follow the page", () => {
    expect(parseQuery("calories pomme", "en-US")).toMatchObject({ lang: "fr", term: "apples with skin" });
    expect(parseQuery("calories raisin", "en-US")).toMatchObject({ lang: "", term: "raisin" });
    expect(parseQuery("calories raisin", "fr-FR")).toMatchObject({ lang: "fr", term: "grapes red or green european type" });
    expect(parseQuery("calories in a raisin", "fr-FR")).toMatchObject({ lang: "", term: "raisin" });
    expect(parseQuery("apple calories", "fr-FR")).toMatchObject({ term: "apple", name: "" });
  });

  test.each([
    "calories",
    "calories burned running",
    "calories per day",
    "how many calories should i eat",
    "calorie calculator",
    "calories brûlées vélo",
    "calorie deficit",
    "nutrition facts",
    "calories in eggs and toast with butter and jam",
    "calories in 200 eggs",
    "calories brûlées en courant",
    "calories brulees en marchant",
    "combien de calories par jour",
    "combien de calories brûle-t-on en marchant",
    "calories pour maigrir",
    "besoin en protéines",
    "protéines définition",
    "proteines vegetales",
    "glucides lents",
    "fibre optique",
    "fibre orange",
    "orange fibre",
    "prix nobel",
    "temps de cuisson riz",
    "recette pain perdu",
    "weather tomorrow",
    "12 € in yen",
    "pain perdu recipe",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-nutrition bundled food table", () => {
  beforeEach(() => {
    slot.init(fakePluginContext());
    slot.configure({});
  });

  test("answers everyday foods from the bundled USDA table with no request", async () => {
    const fetch = fakeFetch([]);
    const out = await slot.execute("calories in a banana", fakeContext({ fetch }));
    const html = resolveTemplates(out.html, bank);
    expect(fetch.calls).toHaveLength(0);
    expect(html).toContain('<h2 class="tk-h">Bananas, raw</h2>');
    expect(html).toContain('<option value="118" selected>1 medium (118 g)</option>');
    expect(html).toContain('<span class="tk-nut-big" data-per100="89" data-kind="kcal">105</span>');
    expect(html).toContain('href="https://fdc.nal.usda.gov/food-details/173944/nutrients"');
  });

  test("French queries reach the same table", async () => {
    const english = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const fetch = fakeFetch([]);
      const out = await slot.execute("calories dans une pomme", fakeContext({ fetch, locale: "fr-FR" }));
      const html = resolveTemplates(out.html, fr);
      expect(fetch.calls).toHaveLength(0);
      expect(html).toContain("Apples, raw, with skin");
      expect(html).toContain("dont sucres");
    } finally {
      slot.t = english;
    }
  });

  test("a French query on an English page answers in French, with the French name and the USDA one", async () => {
    const english = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const fetch = fakeFetch([]);
      const out = await slot.execute("protéines dans un oeuf", fakeContext({ fetch, locale: "en-US" }));
      const html = resolveTemplates(out.html, bank);
      expect(fetch.calls).toHaveLength(0);
      expect(html).toContain('aria-label="Valeurs nutritionnelles"');
      expect(html).toContain('data-lang="fr-FR"');
      expect(html).toContain('<h2 class="tk-h">Œuf</h2>');
      expect(html).toContain("Fiche USDA : Egg, whole, raw, fresh");
      expect(html).toContain('<option value="44" selected>1 moyen (44 g)</option>');
      expect(html).toContain('<option value="50">1 gros (50 g)</option>');
      expect(html).toContain('<option value="243">1 tasse (243 g)</option>');
      expect(html).toContain(">Protéines</th>");
      expect(html).toContain(">dont sucres</th>");
      expect(html).toContain('data-per100="12.6" data-kind="g">5,5</span> g');
      expect(html).toContain("Voir sur FoodData Central");
      expect(html).not.toContain("Nutrition facts");
    } finally {
      slot.t = english;
    }
  });

  test("French quantities pick the portion: two eggs, a glass of milk, 150 g, 1,5 kg", async () => {
    const english = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const run = async (q) => resolveTemplates((await slot.execute(q, fakeContext({ fetch: fakeFetch([]), locale: "en-US" }))).html, bank);
      const eggs = await run("combien de calories dans 2 oeufs");
      expect(eggs).toContain('<h2 class="tk-h">Œufs</h2>');
      expect(eggs).toContain('<option value="88" selected>2 × moyen (88 g)</option>');
      expect(eggs).toContain('data-kind="kcal">126</span>');
      const milk = await run("calories dans un verre de lait");
      expect(milk).toContain('<option value="200" selected>1 verre (200 g)</option>');
      expect(milk).toContain('data-kind="kcal">122</span>');
      const rice = await run("calories 150 g de riz");
      expect(rice).toContain('<option value="150" selected>150 g</option>');
      const potatoes = await run("calories dans 1,5 kg de pommes de terre");
      expect(potatoes).toContain('<h2 class="tk-h">Pommes de terre</h2>');
      expect(potatoes).toContain('<option value="1500" selected>1\u202f500 g</option>');
    } finally {
      slot.t = english;
    }
  });

  test("English and language-neutral queries keep the page language", async () => {
    const english = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const out = await slot.execute("calories in 2 eggs", fakeContext({ fetch: fakeFetch([]), locale: "en-US" }));
      const html = resolveTemplates(out.html, bank);
      expect(html).toContain('<h2 class="tk-h">Egg, whole, raw</h2>');
      expect(html).toContain('<option value="88" selected>2 × medium (88 g)</option>');
      expect(html).toContain('data-lang="en-US"');
      expect(html).not.toContain("USDA:");
    } finally {
      slot.t = english;
    }
  });

  test.each([
    ["apple", "Apples, raw, with skin"],
    ["egg", "Egg, whole, raw"],
    ["avocado", "Avocados, raw, all commercial varieties"],
    ["croissant", "Croissants, butter"],
    ["brown rice", "Rice, brown, long-grain"],
  ])("finds %s", async (term, description) => {
    expect((await localFood(term))?.description).toStartWith(description);
  });

  test("USDA's survey notes are left out of portion labels, and the avocado portion reads in French", async () => {
    const { portions } = await import("../../plugins/trankil-nutrition/lib/usda.js");
    expect(portions({ foodPortions: [{ portionDescription: "1 avocado, NS as to Florida or California", gramWeight: 201 }] })).toEqual([{ label: "1 avocado", grams: 201 }]);
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-nutrition", "fr") });
    try {
      const html = (await slot.execute("combien de calories dans un avocat", fakeContext({ locale: "en-US" }))).html;
      expect(html).toContain("1 avocat (201 g)");
      expect(html).not.toContain("NS as to");
    } finally {
      slot.t = t;
    }
  });

  test.each([
    ["how many calories in a slice of bread", "Bread, white wheat"],
    ["calories milk", "Milk, whole, 3.25% milkfat"],
    ["calories butter", "Butter, salted"],
    ["calories sugar", "Sugars, granulated"],
    ["calories cookies", "Cookies, chocolate chip"],
    ["calories bacon", "Pork, cured, bacon"],
    ["kcal in 100g rice", "Rice, white, long-grain, regular, raw"],
  ])("everyday English words get the everyday food: %s", async (query, description) => {
    expect((await localFood(parseQuery(query).term))?.description).toStartWith(description);
  });

  test("bare English food words get the same food in English as in French", async () => {
    for (const [query, french] of [["kcal in 100g rice", "calories riz"], ["calories pasta", "calories pâtes"], ["calories in bread", "calories pain"], ["beef calories", "calories bœuf"]]) {
      const en = parseQuery(query);
      const fr = parseQuery(french);
      expect((await localFood(en.term))?.description).toBe((await localFood(fr.term))?.description);
    }
  });

  test("without a key, a food missing from the table shows nothing and sends nothing", async () => {
    const fetch = fakeFetch([]);
    const out = await slot.execute("calories in a zorblax", fakeContext({ fetch }));
    expect(out.html).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });

  test("with a key, a food missing from the table is asked from the API", async () => {
    slot.configure({ apiKey: "abcDEF123456" });
    const fetch = fakeFetch([[/foods\/search/, { foods: [] }]]);
    await slot.execute("calories in a zorblax", fakeContext({ fetch }));
    expect(fetch.calls).toHaveLength(1);
    expect(fetch.calls[0].init.headers["X-Api-Key"]).toBe("abcDEF123456");
    slot.configure({});
  });
});

describe("trankil-nutrition API fallback (key set, food not in the table)", () => {
  const realLookup = localTable.lookup;

  beforeEach(() => {
    localTable.lookup = async () => null;
    slot.configure({ apiKey: "abcDEF123456" });
  });

  afterEach(() => {
    localTable.lookup = realLookup;
    slot.configure({});
  });

  test("picks the raw food, defaults to the medium portion and keeps per-100 g values for the client", async () => {
    slot.init(fakePluginContext());
    const fetch = usda();
    const out = await slot.execute("calories in an apple", fakeContext({ fetch }));
    const html = resolveTemplates(out.html, bank);
    expect(fetch.calls).toHaveLength(2);
    expect(fetch.calls[0].url).toContain("query=apple");
    expect(fetch.calls[0].url).toContain("dataType=Foundation%2CSR%20Legacy");
    expect(fetch.calls[0].url).not.toContain("api_key");
    expect(fetch.calls[0].init.headers["X-Api-Key"]).toBe("abcDEF123456");
    expect(html).toContain('data-tk="nutrition"');
    expect(html).toContain('<h2 class="tk-h">Apples, raw, with skin</h2>');
    expect(html).toContain('<option value="182" selected>1 medium (182 g)</option>');
    expect(html).toContain('<option value="100">100 g</option>');
    expect(html).toContain('<span class="tk-nut-big" data-per100="52" data-kind="kcal">95</span>');
    expect(html).toContain('data-per100="13.8" data-kind="g">25</span> g');
    expect(html).toContain('data-per100="10.4" data-kind="g">19</span> g');
    expect(html).toContain('data-per100="2.4" data-kind="g">4.4</span> g');
    expect(html).toContain('data-per100="0.26" data-kind="g">0.5</span> g');
    expect(html).toContain('data-per100="0.17" data-kind="g">0.3</span> g');
    expect(html).toContain("of which sugars");
    expect(html).toContain('class="tk-nut-sub"');
    expect(html).toContain("USDA FoodData Central");
    expect(html).toContain('href="https://fdc.nal.usda.gov/food-details/171688/nutrients"');
  });

  test("serves the second search from the cache", async () => {
    slot.init(fakePluginContext());
    const fetch = usda();
    await slot.execute("apple calories", fakeContext({ fetch }));
    await slot.execute("calories in an apple", fakeContext({ fetch }));
    expect(fetch.calls).toHaveLength(2);
  });

  test("uses portions from the search hit and falls back to 100 g without a medium or single portion", async () => {
    slot.init(fakePluginContext());
    const measures = [
      { disseminationText: "100 grams", gramWeight: 100, rank: 1 },
      { disseminationText: "cup, sliced", gramWeight: 110, rank: 2 },
    ];
    const fetch = usda({ foods: [{ ...APPLE_RAW, foodMeasures: measures }] });
    const out = await slot.execute("apple nutrition", fakeContext({ fetch }));
    expect(fetch.calls).toHaveLength(1);
    expect(out.html).toContain('<option value="100" selected>');
    expect(out.html).toContain('data-kind="kcal">52</span>');
  });

  test("French labels and a configured API key", async () => {
    const english = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      slot.init(fakePluginContext());
      const fetch = usda();
      const out = await slot.execute("calories dans une pomme", fakeContext({ fetch, locale: "fr-FR" }));
      const html = resolveTemplates(out.html, fr);
      expect(fetch.calls[0].init.headers["X-Api-Key"]).toBe("abcDEF123456");
      expect(html).toContain("dont sucres");
      expect(html).toContain('data-kind="g">4,4</span> g');
      expect(html).toContain('<option value="182" selected>1 moyen (182 g)</option>');
    } finally {
      slot.t = english;
    }
  });

  test("renders nothing when nothing matches, or when USDA fails", async () => {
    slot.init(fakePluginContext());
    expect((await slot.execute("calories in an apple", fakeContext({ fetch: usda({ foods: [CROISSANT] }) }))).html).toBe("");
    slot.init(fakePluginContext());
    const down = fakeFetch([[/api\.nal\.usda\.gov/, new Response('{"error":"Bad Request"}', { status: 400 })]]);
    expect((await slot.execute("calories in an apple", fakeContext({ fetch: down }))).html).toBe("");
  });

  test("still renders per 100 g when the detail request fails", async () => {
    slot.init(fakePluginContext());
    const fetch = fakeFetch([
      [/foods\/search/, SEARCH],
      [/food\/171688/, new Response("nope", { status: 503 })],
    ]);
    const out = await slot.execute("calories in an apple", fakeContext({ fetch }));
    expect(out.html).toContain('<option value="100" selected>');
  });
});

describe("trankil-nutrition settings", () => {
  test("only well-formed keys are kept", () => {
    expect(sanitizeKey("  abcDEF123456 ")).toBe("abcDEF123456");
    expect(sanitizeKey("short")).toBe("");
    expect(sanitizeKey("bad key with spaces")).toBe("");
    expect(sanitizeKey("x".repeat(65))).toBe("");
    expect(sanitizeKey(undefined)).toBe("");
  });
});

describe("trankil-nutrition: the nutrition_facts tool for AI mode", () => {
  const toolWith = async (fetch = fakeFetch([])) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.nutrition_facts;

  beforeEach(() => slot.configure({}));
  afterEach(() => slot.configure({}));

  test("offers nutrition_facts in the nutrition group, always available, answered from the bundled table", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["nutrition_facts"]);
    expect(tools.nutrition_facts.group).toBe("nutrition");
    expect(tools.nutrition_facts.available).toBeUndefined();
    expect(tools.nutrition_facts.call({ food: "banana" })).toBe('usda.food("banana")');
    expect(tools.nutrition_facts.call({ food: "banana", grams: 150 })).toBe('usda.food("banana", 150 g)');

    const fetch = fakeFetch([]);
    const out = await (await toolWith(fetch)).run({ food: "Banana" }, aiContext());
    expect(fetch.calls).toHaveLength(0);
    const lines = out.text.split("\n");
    expect(lines[0]).toBe('USDA FoodData Central, "Bananas, raw" (FDC 173944).');
    expect(lines[1]).toBe("Per 100 g: 89 kcal, carbohydrates 22.8 g, of which sugars 12.2 g, fibre 2.6 g, protein 1.1 g, fat 0.3 g, of which saturated fat 0.1 g.");
    expect(lines[2]).toBe("Per 1 medium (118 g): 105 kcal, carbohydrates 26.9 g, of which sugars 14.4 g, fibre 3.1 g, protein 1.3 g, fat 0.35 g, of which saturated fat 0.12 g.");
    expect(lines[3]).toContain("1 medium (118 g)");
    expect(out.summary).toBe("Bananas, raw: 105 kcal per 1 medium (118 g)");
    expect(out.sources).toEqual([
      { title: "Bananas, raw - USDA FoodData Central", url: "https://fdc.nal.usda.gov/food-details/173944/nutrients", snippet: `${lines[1]}`, name: "USDA" },
    ]);
  });

  test("gives the values for the grams asked", async () => {
    const out = await (await toolWith()).run({ food: "banana", grams: 150 }, aiContext());
    expect(out.text).toContain("Per 150 g: 134 kcal");
    expect(out.summary).toBe("Bananas, raw: 134 kcal per 150 g");
  });

  test("plain English food words get the everyday food, as on the card", async () => {
    const out = await (await toolWith()).run({ food: "bread" }, aiContext());
    expect(out.text).toContain("Bread, white wheat");
    expect(out.text).not.toContain("salvadoran");
  });

  test("a French food in a French conversation gets its French name and French portions", async () => {
    const english = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const out = await (await toolWith()).run({ food: "oeuf" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(out.text).toContain('"Egg, whole, raw, fresh"');
      expect(out.summary).toBe("Œuf : 63 kcal pour 1 moyen (44 g)");
      const none = await (await toolWith()).run({ food: "unobtainium" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(none.summary).toBe("Aucun aliment trouvé pour « unobtainium »");
    } finally {
      slot.t = english;
    }
  });

  test("says plainly when the food is not found, and asks nothing without a key", async () => {
    const fetch = fakeFetch([]);
    const out = await (await toolWith(fetch)).run({ food: "unobtainium" }, aiContext());
    expect(out.text).toBe('USDA FoodData Central has no food matching "unobtainium" in its bundled table of about 6,800 everyday foods. Try the plain English name of a basic food, like apple, raw.');
    expect(out.summary).toBe("No food found for “unobtainium”");
    expect(fetch.calls).toHaveLength(0);
    expect((await (await toolWith(fetch)).run({ food: " " }, aiContext())).text).toBe("Call nutrition_facts with a food.");
  });

  describe("with an API key, for foods missing from the table", () => {
    const realLookup = localTable.lookup;
    beforeEach(() => {
      localTable.lookup = async () => null;
    });
    afterEach(() => {
      localTable.lookup = realLookup;
    });

    test("asks FoodData Central with the key", async () => {
      const fetch = usda();
      const tool = await toolWith(fetch);
      slot.configure({ apiKey: "abcDEF123456" });
      const out = await tool.run({ food: "apple" }, aiContext());
      expect(fetch.calls[0].init.headers["X-Api-Key"]).toBe("abcDEF123456");
      expect(out.text).toContain('"Apples, raw, with skin" (FDC 171688)');
      expect(out.text).toContain("Per 1 medium (182 g): 95 kcal");
      expect(out.summary).toBe("Apples, raw, with skin: 95 kcal per 1 medium (182 g)");
      const miss = await (await toolWith(usda({ foods: [CROISSANT] }))).run({ food: "apple" }, aiContext());
      expect(miss.text).toBe('USDA FoodData Central has no food matching "apple". Try the plain English name of a basic food, like apple, raw.');
    });

    test("throws when FoodData Central fails", async () => {
      const tool = await toolWith(fakeFetch([[/api\.nal\.usda\.gov/, new Response("nope", { status: 503 })]]));
      slot.configure({ apiKey: "abcDEF123456" });
      await expect(tool.run({ food: "apple" }, aiContext())).rejects.toThrow("HTTP 503");
    });
  });
});
