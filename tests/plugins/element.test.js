import { describe, expect, test } from "bun:test";
import { fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-element");
const { parseQuery } = mod;
const frBank = await readLocale("trankil-element", "fr");

const TABLE = {"Table": {"Columns": {"Column": ["AtomicNumber", "Symbol", "Name", "AtomicWeight", "CPKHexColor", "ElectronConfiguration", "Electronegativity", "AtomicRadius", "IonizationEnergy", "ElectronAffinity", "OxidationStates", "StandardState", "MeltingPoint", "BoilingPoint", "Density", "GroupBlock", "YearDiscovered"]}, "Row": [{"Cell": ["1", "H", "Hydrogen", "1.0080", "FFFFFF", "1s1", "2.2", "120", "13.598", "0.754", "+1, -1", "Gas", "13.81", "20.28", "0.00008988", "Nonmetal", "1766"]}, {"Cell": ["2", "He", "Helium", "4.00260", "D9FFFF", "1s2", "", "140", "24.587", "", "0", "Gas", "0.95", "4.22", "0.0001785", "Noble gas", "1868"]}, {"Cell": ["26", "Fe", "Iron", "55.84", "E06633", "[Ar]4s2 3d6", "1.83", "194", "7.902", "0.163", "+3, +2", "Solid", "1811", "3134", "7.874", "Transition metal", "Ancient"]}, {"Cell": ["58", "Ce", "Cerium", "140.116", "FFFFC7", "[Xe]6s2 4f1 5d1", "1.12", "235", "5.539", "0.5", "+4, +3", "Solid", "1071", "3697", "6.770", "Lanthanide", "1803"]}, {"Cell": ["80", "Hg", "Mercury", "200.59", "B8B8D0", "[Xe]6s2 4f14 5d10", "2", "209", "10.438", "", "+2, +1", "Liquid", "234.32", "629.88", "13.5336", "Transition metal", "Ancient"]}, {"Cell": ["118", "Og", "Oganesson", "295.216", "", "[Rn]7s2 7p6 5f14 6d10 (predicted)", "", "", "", "", "+6, +4, +2, +1, 0, -1", "Expected to be a Gas", "", "", "", "Noble gas", "2006"]}]}};

const HELIUM_EN = {
  type: "standard",
  title: "Helium",
  wikibase_item: "Q560",
  content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Helium" } },
  extract:
    "Helium is a chemical element; it has symbol He and atomic number 2. It is a colorless, odorless, non-toxic, inert, monatomic gas and the first in the noble gas group in the periodic table. Its boiling point is the lowest among all the elements, and it does not have a melting point at standard pressures. It is the second-lightest and second-most abundant element in the observable universe, after hydrogen.",
};
const HELIUM_FR = {
  type: "standard",
  title: "Hélium",
  wikibase_item: "Q560",
  content_urls: { desktop: { page: "https://fr.wikipedia.org/wiki/H%C3%A9lium" } },
  extract:
    "L’hélium est l'élément chimique de numéro atomique 2, de symbole He. Pratiquement inerte, c'est le premier de la famille des gaz nobles dans le tableau périodique des éléments. Son point d'ébullition est le plus bas parmi les corps connus, et il n'existe sous forme solide que s'il est soumis à une pression supérieure à 25 atmosphères.",
};
const MERCURY_EN = {
  type: "standard",
  title: "Mercury (element)",
  extract: "Mercury is a chemical element; it has symbol Hg and atomic number 80. It is commonly known as quicksilver. A heavy, silvery d-block element, mercury is the only metallic element that is known to be liquid at standard temperature and pressure.",
};

const PUBCHEM = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/JSON";
const routes = (extra = []) => [
  ...extra,
  [PUBCHEM, TABLE],
  ["https://en.wikipedia.org/api/rest_v1/page/summary/Helium", HELIUM_EN],
  ["https://fr.wikipedia.org/api/rest_v1/page/summary/H%C3%A9lium", HELIUM_FR],
  ["https://en.wikipedia.org/api/rest_v1/page/summary/Mercury%20(element)", MERCURY_EN],
  [/wikipedia\.org\/api\/rest_v1\/page\/summary\//, { type: "standard", title: "x", extract: "Short." }],
];

const run = async (query, fetch, locale = "en-US", tbank = bank) => {
  const out = await slot.execute(query, fakeContext({ fetch, locale }));
  return resolveTemplates(out.html, tbank);
};

describe("trankil-element triggers", () => {
  test.each([
    ["helium", 2],
    ["uranium", 92],
    ["Aluminium", 13],
    ["sulphur", 16],
    ["element 26", 26],
    ["fe element", 26],
    ["element fe", 26],
    ["he element", 2],
  ])("%s", (query, z) => {
    expect(parseQuery(query)).toEqual({ z });
  });

  test.each([
    ["hydrogen", 1],
    ["atomic number 79", 79],
    ["boiling point of mercury", 80],
    ["mercury element", 80],
    ["carbon boiling point", 6],
    ["the boiling point of mercury", 80],
    ["carbon atom", 6],
    ["which element has atomic number 26", 26],
  ])("English: %s", (query, z) => {
    expect(parseQuery(query)).toEqual({ z, lang: "en" });
  });

  test.each([
    ["Hélium", 2],
    ["hélium", 2],
    ["point d’ébullition de l’hélium", 2],
    ["masse atomique du fer", 26],
    ["numero atomique de l or", 79],
    ["or élément chimique", 79],
    ["fer tableau périodique", 26],
    ["fer tableau periodique", 26],
    ["Fer Tableau Périodique", 26],
    ["tableau périodique fer", 26],
    ["le fer dans le tableau périodique", 26],
    ["mercure tableau de mendeleiev", 80],
    ["élément fer", 26],
    ["element fer", 26],
    ["élément fe", 26],
    ["élément 26", 26],
    ["élément numéro 26", 26],
    ["élément n° 26", 26],
    ["numéro atomique 79", 79],
    ["numero atomique du carbone", 6],
    ["masse atomique de l'or", 79],
    ["quelle est la masse atomique de l’or", 79],
    ["quel est le numéro atomique du fer", 26],
    ["quel élément a le numéro atomique 26", 26],
    ["c'est quoi le symbole du sodium", 11],
    ["symbole chimique du sodium", 11],
    ["fer point de fusion", 26],
    ["point de fusion fer", 26],
    ["température de fusion du plomb", 82],
    ["électronégativité du fluor", 9],
    ["fer chimie", 26],
    ["atome de carbone", 6],
    ["atome d’hydrogène", 1],
    ["hydrogène", 1],
    ["hydrogene", 1],
    ["azote", 7],
    ["l'azote", 7],
  ])("French: %s", (query, z) => {
    expect(parseQuery(query)).toEqual({ z, lang: "fr" });
  });

  test.each([
    "iron",
    "gold",
    "mercury",
    "chrome",
    "or",
    "argent",
    "fer",
    "iron man",
    "lead singer",
    "gold price",
    "he",
    "neon genesis evangelion",
    "helium 10",
    "helium balloons",
    "element",
    "fifth element",
    "the element of surprise",
    "element 119",
    "element 0",
    "weather tomorrow",
    "12 € in yen",
    "le fer",
    "l'or",
    "prix du cuivre",
    "cours de l'or",
    "fer à repasser",
    "fer a cheveux",
    "fer de lance",
    "bilan carbone",
    "empreinte carbone",
    "carbone 14",
    "google chrome",
    "chrome tableau de bord",
    "mercure planète",
    "plomb dans l'eau",
    "tableau périodique",
    "élément de langage",
    "éléments de preuve",
    "azote liquide",
    "noces d'argent",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-element rendering", () => {
  test("helium: tile, family, period and group, facts, sources", async () => {
    const fetch = fakeFetch(routes());
    const html = await run("helium", fetch);
    expect(html).toContain('data-tk="element"');
    expect(html).toContain('data-z="2"');
    expect(html).toContain('<span class="tk-el-z">2</span>');
    expect(html).toContain('<span class="tk-el-sym">He</span>');
    expect(html).toContain('<span class="tk-el-mass">4.0026</span>');
    expect(html).toContain('href="https://pubchem.ncbi.nlm.nih.gov/element/2"');
    expect(html).toContain('<h2 class="tk-h">Helium</h2>');
    expect(html).toContain("Noble gas · period 1, group 18");
    expect(html).toContain("It is a colorless, odorless, non-toxic, inert, monatomic gas and the first in the noble gas group in the periodic table.");
    expect(html).not.toContain("it has symbol He and atomic number 2");
    expect(html).toContain('<div class="tk-m">Boiling point</div><div class="tk-el-v">−268.9 °C</div>');
    expect(html).toContain('<div class="tk-m">State at room temperature</div><div class="tk-el-v">Gas</div>');
    expect(html).toContain('<div class="tk-m">Melting point</div><div class="tk-el-v">−272.2 °C</div>');
    expect(html).toContain('<div class="tk-m">Discovered</div><div class="tk-el-v">1868</div>');
    expect(html).toContain("PubChem · Wikipedia");
    expect(html).toContain('href="https://pubchem.ncbi.nlm.nih.gov/ptable/"');
    expect(html).toContain("Periodic table");
    expect(fetch.calls.map((c) => c.url)).toEqual([PUBCHEM, "https://en.wikipedia.org/api/rest_v1/page/summary/Helium"]);
  });

  test("French locale: French name, French Wikipedia, French labels", async () => {
    const t = slot.t;
    slot.t = makeTranslate(frBank);
    const html = await run("hélium", fakeFetch(routes()), "fr-FR", frBank).finally(() => {
      slot.t = t;
    });
    expect(html).toContain('<h2 class="tk-h">Hélium</h2>');
    expect(html).toContain("Gaz noble · période 1, groupe 18");
    expect(html).toContain("Pratiquement inerte, c&#39;est le premier de la famille des gaz nobles");
    expect(html).toContain("−268,9 °C");
    expect(html).toContain("Tableau périodique");
  });

  test("a French query on an English page answers in French, from the French Wikipedia", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: frBank });
    try {
      const fetch = fakeFetch(routes());
      const out = await slot.execute("fer tableau périodique", fakeContext({ fetch, locale: "en-US" }));
      const html = out.html;
      expect(html).not.toContain("{{ t:");
      expect(fetch.calls.map((c) => c.url)).toEqual([PUBCHEM, "https://fr.wikipedia.org/api/rest_v1/page/summary/Fer"]);
      expect(html).toContain('aria-label="Élément chimique"');
      expect(html).toContain('<h2 class="tk-h">Fer</h2>');
      expect(html).toContain('aria-label="Fer sur PubChem"');
      expect(html).toContain('<span class="tk-el-mass">55,84</span>');
      expect(html).toContain("Métal de transition · période 4, groupe 8");
      expect(html).toContain('<div class="tk-m">Point d’ébullition</div><div class="tk-el-v">2\u202f860,9 °C</div>');
      expect(html).toContain('<div class="tk-m">État à température ambiante</div><div class="tk-el-v">Solide</div>');
      expect(html).toContain('<div class="tk-m">Découverte</div><div class="tk-el-v">Connu depuis l’Antiquité</div>');
      expect(html).toContain("Tableau périodique");
      const helium = (await slot.execute("helium", fakeContext({ fetch: fakeFetch(routes()), locale: "en-US" }))).html;
      expect(helium).toContain('<h2 class="tk-h">Helium</h2>');
      expect(helium).toContain("−268.9 °C");
    } finally {
      slot.t = t;
    }
  });

  test("an English question on a French page answers in English, from the English Wikipedia", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: frBank });
    try {
      const fetch = fakeFetch(routes());
      const html = (await slot.execute("boiling point of mercury", fakeContext({ fetch, locale: "fr-FR" }))).html;
      expect(fetch.calls.map((c) => c.url)).toContain("https://en.wikipedia.org/api/rest_v1/page/summary/Mercury%20(element)");
      expect(html).toContain('<h2 class="tk-h">Mercury</h2>');
      expect(html).toContain("Transition metal · period 6, group 12");
      expect(html).not.toContain("Mercure");
    } finally {
      slot.t = t;
    }
  });

  test("ancient metals, liquids and the Wikipedia title override", async () => {
    const fetch = fakeFetch(routes());
    const html = await run("mercury element", fetch);
    expect(html).toContain("Transition metal · period 6, group 12");
    expect(html).toContain('<div class="tk-el-v">Liquid</div>');
    expect(html).toContain('<div class="tk-el-v">Known since antiquity</div>');
    expect(html).toContain("It is commonly known as quicksilver.");
    expect(fetch.calls[1].url).toBe("https://en.wikipedia.org/api/rest_v1/page/summary/Mercury%20(element)");
  });

  test("a one-letter symbol ending the French opening sentence still leaves the rest as the description", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: frBank });
    try {
      const fetch = fakeFetch(routes([
        [/fr\.wikipedia\.org\/api\/rest_v1\/page\/summary\/Hydrog/, {
          type: "standard",
          title: "Hydrogène",
          extract: "L'hydrogène est l'élément chimique de numéro atomique 1, de symbole H. C'est l'élément le plus simple et le plus léger du tableau périodique.",
        }],
      ]));
      const html = (await slot.execute("masse atomique de l'hydrogène", fakeContext({ fetch, locale: "en-US" }))).html;
      expect(html).toContain('<p class="tk-p tk-el-desc">C&#39;est l&#39;élément le plus simple et le plus léger du tableau périodique.</p>');
      expect(html).not.toContain("numéro atomique 1, de symbole");
      expect(html).toContain("PubChem · Wikipédia");
    } finally {
      slot.t = t;
    }
  });

  test("f-block elements and predicted states, missing temperatures are left out", async () => {
    expect(await run("cerium", fakeFetch(routes()))).toContain("Lanthanide · period 6, f-block");
    const og = await run("oganesson", fakeFetch(routes()));
    expect(og).toContain("Gas (predicted)");
    expect(og).not.toContain("Boiling point");
    expect(og).toContain('<span class="tk-el-mass">295.22</span>');
  });

  test("still renders from PubChem when Wikipedia fails, without claiming Wikipedia", async () => {
    const fetch = fakeFetch(routes([[/wikipedia\.org/, new Response("nope", { status: 503 })]]));
    const html = await run("helium", fetch);
    expect(html).toContain("−268.9 °C");
    expect(html).not.toContain("tk-el-desc");
    expect(html).toContain("<span>PubChem</span>");
  });

  test("renders nothing when PubChem fails or answers garbage", async () => {
    expect(await run("helium", fakeFetch([[PUBCHEM, new Response("nope", { status: 500 })]]))).toBe("");
    expect(await run("helium", fakeFetch([[PUBCHEM, { Table: {} }]]))).toBe("");
  });

  test("the periodic table is fetched once and cached", async () => {
    slot.init(fakePluginContext());
    await run("helium", fakeFetch(routes()));
    const again = fakeFetch(routes());
    expect(await run("helium", again)).toContain("−268.9 °C");
    expect(again.calls).toHaveLength(0);
    const iron = fakeFetch(routes());
    expect(await run("element 26", iron)).toContain("Transition metal · period 4, group 8");
    expect(iron.calls.map((c) => c.url)).toEqual(["https://en.wikipedia.org/api/rest_v1/page/summary/Iron"]);
  });
});
