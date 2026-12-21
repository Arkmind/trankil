import { describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-knowledge");
const { parseQuery } = mod;
const frBank = await readLocale("trankil-knowledge", "fr");

const SEARCH_PDG = {"pages": [{"id": 198030, "key": "Pont_du_Gard", "title": "Pont du Gard", "matched_title": null, "description": "Ancient Roman aqueduct bridge"}, {"id": 33498314, "key": "Le_Pont_du_Nord", "title": "Le Pont du Nord", "matched_title": null, "description": "1981 French film"}, {"id": 15559972, "key": "Pont_du_Garigliano", "title": "Pont du Garigliano", "matched_title": null, "description": "Bridge in Paris, France"}]};

const SEARCH_CC = {"pages": [{"id": 4322284, "key": "Charlie_Cox", "title": "Charlie Cox", "matched_title": null, "description": "British actor (born 1982)"}, {"id": 4693093, "key": "Charlie_Cox_(racing_driver)", "title": "Charlie Cox (racing driver)", "matched_title": null, "description": "Australian racing driver and commentator (born 1958)"}, {"id": 30837941, "key": "Charlie_Cox_(footballer,_born_1926)", "title": "Charlie Cox (footballer, born 1926)", "matched_title": null, "description": "Scottish footballer"}]};

const SUMMARY_PDG = {"type": "standard", "title": "Pont du Gard", "wikibase_item": "Q189764", "pageid": 198030, "thumbnail": {"source": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/42/Pont_du_Gard_BLS.jpg/330px-Pont_du_Gard_BLS.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail", "width": 330, "height": 127}, "originalimage": {"source": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/42/Pont_du_Gard_BLS.jpg/3840px-Pont_du_Gard_BLS.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail", "width": 12648, "height": 4882}, "description": "Ancient Roman aqueduct bridge", "coordinates": {"lat": 43.94722222, "lon": 4.53555556}, "extract": "The Pont du Gard is an ancient Roman aqueduct bridge built in the first century AD to carry water over 50 km (31 mi) to the Roman colony of Nemausus (Nîmes). It crosses the river Gardon near the town of Vers-Pont-du-Gard in southern France. The Pont du Gard is one of the best preserved Roman aqueduct bridges. It was added to UNESCO's list of World Heritage sites in 1985 because of its exceptional preservation, historical importance, and architectural ingenuity.", "content_urls": {"desktop": {"page": "https://en.wikipedia.org/wiki/Pont_du_Gard"}}};

const SUMMARY_CC = {"type": "standard", "title": "Charlie Cox", "wikibase_item": "Q454231", "pageid": 4322284, "thumbnail": {"source": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/06/Charlie_Cox_at_MCM_Brum_26_04.jpg/330px-Charlie_Cox_at_MCM_Brum_26_04.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail", "width": 330, "height": 495}, "originalimage": {"source": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/06/Charlie_Cox_at_MCM_Brum_26_04.jpg/3840px-Charlie_Cox_at_MCM_Brum_26_04.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail", "width": 4640, "height": 6960}, "description": "British actor (born 1982)", "extract": "Charles Thomas Cox is an English actor. He is known for portraying Matt Murdock / Daredevil in the Marvel Cinematic Universe since 2015, including in the television series Daredevil (2015–2018) and Daredevil: Born Again (2025–present).", "content_urls": {"desktop": {"page": "https://en.wikipedia.org/wiki/Charlie_Cox"}}};

const ENTITY_PDG = {"entities": {"Q189764": {"id": "Q189764", "claims": {"P31": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q158438"}}}}, {"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q3397526"}}}}, {"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q13218676"}}}}, {"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q1223230"}}}}, {"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q14752696"}}}}], "P625": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"latitude": 43.9473, "longitude": 4.5355, "precision": 0.00027777777777778}}}}], "P856": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": "https://www.pontdugard.fr"}}}], "P373": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": "Pont du Gard"}}}], "P2048": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"amount": "+48", "unit": "http://www.wikidata.org/entity/Q11573"}}}}, {"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"amount": "+160", "unit": "http://www.wikidata.org/entity/Q3710"}}}}], "P571": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"time": "+0050-00-00T00:00:00Z", "precision": 7}}}}], "P2046": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"amount": "+0.3257", "unit": "http://www.wikidata.org/entity/Q35852"}}}}, {"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"amount": "+691", "unit": "http://www.wikidata.org/entity/Q35852"}}}}], "P1435": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q10387684"}}}, "qualifiers": {"P580": [{"datavalue": {"value": {"time": "+1840-00-00T00:00:00Z", "precision": 9}, "type": "time"}}]}}, {"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q1154112"}}}, "qualifiers": {"P580": [{"datavalue": {"value": {"time": "+2004-00-00T00:00:00Z", "precision": 9}, "type": "time"}}]}}, {"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q9259"}}}, "qualifiers": {"P580": [{"datavalue": {"value": {"time": "+1985-00-00T00:00:00Z", "precision": 9}, "type": "time"}}]}}, {"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q10387575"}}}, "qualifiers": {"P580": [{"datavalue": {"value": {"time": "+1987-02-05T00:00:00Z", "precision": 11}, "type": "time"}}]}}, {"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q10387575"}}}, "qualifiers": {"P580": [{"datavalue": {"value": {"time": "+1997-12-31T00:00:00Z", "precision": 11}, "type": "time"}}]}}], "P131": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q379644"}}}}], "P17": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q142"}}}}]}}}};

const ENTITY_CC = {"entities": {"Q454231": {"id": "Q454231", "claims": {"P31": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q5"}}}}], "P569": [{"rank": "preferred", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"time": "+1982-12-15T00:00:00Z", "precision": 11}}}}, {"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"time": "+1982-01-01T00:00:00Z", "precision": 9}}}}], "P19": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q189960"}}}}], "P2031": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"time": "+2002-00-00T00:00:00Z", "precision": 9}}}}], "P4985": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": "23458"}}}], "P345": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": "nm1214435"}}}], "P856": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": "https://www.unitedagents.co.uk/charlie-cox"}}}], "P373": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": "Charlie Cox"}}}], "P26": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q65045311"}}}, "qualifiers": {"P580": [{"datavalue": {"value": {"time": "+2018-00-00T00:00:00Z", "precision": 9}, "type": "time"}}]}}], "P800": [{"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q18393735"}}}}, {"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q217823"}}}}, {"rank": "normal", "mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": "Q1124186"}}}}]}}}};

const LABELS = {
  entities: {
    Q379644: { id: "Q379644", labels: { en: { language: "en", value: "Vers-Pont-du-Gard" } } },
    Q142: { id: "Q142", labels: { en: { language: "en", value: "France" } } },
    Q189960: { id: "Q189960", labels: { en: { language: "en", value: "Westminster" } } },
    Q65045311: { id: "Q65045311", labels: { en: { language: "en", value: "Samantha Thomas" } } },
    Q18393735: { id: "Q18393735", labels: { en: { language: "en", value: "Daredevil" } } },
    Q217823: { id: "Q217823", labels: { en: { language: "en", value: "Stardust" } } },
    Q1124186: { id: "Q1124186", labels: { en: { language: "en", value: "Boardwalk Empire" } } },
  },
};

const CONCEPT = { entities: { Q114106: { id: "Q114106", claims: { P31: [{ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value: { id: "Q1668024" } } } }] } } } };
const ELEMENT = { entities: { Q560: { id: "Q560", claims: { P31: [{ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value: { id: "Q11344" } } } }] } } } };

const WIKI = "https://en.wikipedia.org";
const routes = (extra = []) => [
  ...extra,
  [`${WIKI}/w/rest.php/v1/search/title?q=pont%20du%20gard`, SEARCH_PDG],
  [`${WIKI}/w/rest.php/v1/search/title?q=charlie%20cox`, SEARCH_CC],
  [`${WIKI}/w/rest.php/v1/search/title?q=Charlie%20Cox`, SEARCH_CC],
  [`${WIKI}/api/rest_v1/page/summary/Pont_du_Gard`, SUMMARY_PDG],
  [`${WIKI}/api/rest_v1/page/summary/Charlie_Cox`, SUMMARY_CC],
  ["action=wbgetentities&ids=Q189764&props=claims", ENTITY_PDG],
  ["action=wbgetentities&ids=Q454231&props=claims", ENTITY_CC],
  ["props=labels", LABELS],
];

const _age = () => {
  const now = new Date();
  const m = now.getUTCMonth() + 1;
  return now.getUTCFullYear() - 1982 - (m < 12 || (m === 12 && now.getUTCDate() < 15) ? 1 : 0);
};

const run = async (query, fetch, locale = "en-US") => {
  const out = await slot.execute(query, fakeContext({ fetch, locale }));
  return resolveTemplates(out.html, bank);
};

describe("trankil-knowledge triggers", () => {
  test.each([
    ["pont du gard", "pont du gard"],
    ["Charlie Cox", "Charlie Cox"],
    ["movies with charlie cox", "charlie cox"],
    ["charlie cox wife", "charlie cox"],
    ["charlie cox age", "charlie cox"],
    ["how old is charlie cox", "charlie cox"],
    ["tour eiffel", "tour eiffel"],
    ["victor hugo", "victor hugo"],
    ["mont saint-michel", "mont saint-michel"],
    ["lyon population", "lyon"],
    ["apollo 11", "apollo 11"],
    ["J. R. R. Tolkien", "J. R. R. Tolkien"],
    ["Paris, Texas", "Paris, Texas"],
  ])("%s", (query, subject) => {
    expect(parseQuery(query)).toEqual({ subject });
  });

  test.each([
    ["films avec Charlie Cox", "Charlie Cox"],
    ["séries avec charlie cox", "charlie cox"],
    ["series avec charlie cox", "charlie cox"],
    ["charlie cox filmographie", "charlie cox"],
    ["victor hugo biographie", "victor hugo"],
    ["victor hugo âge", "victor hugo"],
    ["quel âge a Charlie Cox ?", "Charlie Cox"],
    ["quel age a charlie cox", "charlie cox"],
    ["charlie cox épouse", "charlie cox"],
    ["charlie cox epouse", "charlie cox"],
    ["victor hugo date de naissance", "victor hugo"],
    ["victor hugo décès", "victor hugo"],
    ["victor hugo mort", "victor hugo"],
    ["victor hugo œuvres", "victor hugo"],
    ["wikipédia pont du gard", "pont du gard"],
    ["pont du gard wikipédia", "pont du gard"],
    ["pont du gard hauteur", "pont du gard"],
    ["tour eiffel taille", "tour eiffel"],
    ["lyon histoire", "lyon"],
    ["apple fondateur", "apple"],
  ])("French: %s", (query, subject) => {
    expect(parseQuery(query)).toEqual({ subject, lang: "fr" });
  });

  test.each([
    "what is a metasearch engine",
    "who is charlie cox",
    "how to tie a tie",
    "pain perdu recipe",
    "calories in an apple",
    "calmboard 75 price",
    "best self hosted search engine",
    "weather tomorrow",
    "12 € in yen",
    "5 km in miles",
    "github.com",
    "degoog github",
    "npm zod",
    "is it going to rain?",
    "site:example.com tea",
    "a very long query with far too many words to be a name",
    "x",
    "searxng vs degoog",
    "time in tokyo",
    "qui est victor hugo",
    "qui était Victor Hugo ?",
    "c'est quoi le pont du gard",
    "c’est quoi le pont du gard",
    "qu'est-ce que le pont du gard",
    "pourquoi le ciel est bleu",
    "combien de temps pour cuire un oeuf",
    "définition sérendipité",
    "synonyme de rapide",
    "traduire bonjour en anglais",
    "recette crêpes",
    "météo lyon",
    "météo demain",
    "couché de soleil ce soir",
    "temps de cuisson",
    "meilleur moteur de recherche",
    "avis degoog",
    "la mort",
    "le mari",
    "quel âge",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-knowledge rendering", () => {
  test("place panel: photo, summary, Wikidata facts, directions, sources", async () => {
    const fetch = fakeFetch(routes());
    const html = await run("pont du gard", fetch);
    expect(html).toContain('data-tk="knowledge"');
    expect(html).toContain('data-variant="place"');
    expect(html).toContain('data-qid="Q189764"');
    expect(html).toContain(">Pont du Gard</a></h2>");
    expect(html).toContain("Ancient Roman aqueduct bridge · Vers-Pont-du-Gard, France");
    expect(html).toContain("The Pont du Gard is an ancient Roman aqueduct bridge built in the first century AD");
    expect(html).toContain("<dt>Height</dt><dd>48 m</dd>");
    expect(html).toContain("<dt>Built</dt><dd>1st century AD</dd>");
    expect(html).toContain("<dt>UNESCO</dt><dd>World Heritage Site since 1985</dd>");
    expect(html).not.toContain("<dt>Area</dt>");
    expect(html).toContain('class="tk-kn-hero tk-kn-wide"');
    expect(html).toContain("/api/proxy/image?url=");
    expect(html).toContain(encodeURIComponent("/960px-Pont_du_Gard_BLS.jpg"));
    expect(html).not.toMatch(/<img src="https?:/);
    expect(html).toContain('href="https://www.openstreetmap.org/directions?route=%3B43.94722%2C4.53556"');
    expect(html).toContain(">Directions</a>");
    expect(html).toContain('href="https://www.pontdugard.fr/"');
    expect(html).toContain('href="https://commons.wikimedia.org/wiki/Category:Pont_du_Gard"');
    expect(html).toContain("Wikipedia · Wikidata · OpenStreetMap");
    expect(html).toContain('href="https://www.wikidata.org/wiki/Q189764"');
    expect(html).toContain("Edit on Wikidata");
    expect(fetch.calls.every((c) => c.init.headers["User-Agent"].startsWith("Trankil-degoog/"))).toBe(true);
  });

  test("person panel: avatar, pills, born with age, spouse, known for, active", async () => {
    const html = await run("movies with charlie cox", fakeFetch(routes()));
    expect(html).toContain('data-variant="person"');
    expect(html).toContain("British actor</p>");
    expect(html).toContain('class="tk-kn-av"><img src="/api/proxy/image?url=');
    expect(html).toContain('<a class="tk-chip tk-on" href="?q=movies%20with%20Charlie%20Cox">Filmography</a>');
    expect(html).toContain('href="https://en.wikipedia.org/wiki/Charlie_Cox"');
    expect(html).toContain('href="https://www.themoviedb.org/person/23458"');
    expect(html).toContain(`<dt>Born</dt><dd>December 15, 1982 (age ${_age()}), Westminster</dd>`);
    expect(html).toContain("<dt>Spouse</dt><dd>Samantha Thomas (m. 2018)</dd>");
    expect(html).toContain("<dt>Known for</dt><dd>Daredevil, Stardust, Boardwalk Empire</dd>");
    expect(html).toContain("<dt>Active</dt><dd>2002 to now</dd>");
    expect(html).toContain("Charles Thomas Cox is an English actor.");
    expect(html).toContain("Wikipedia · Wikidata</span>");
    expect(html).not.toContain("OpenStreetMap");
  });

  test("dates follow the locale", async () => {
    const html = await run("Charlie Cox", fakeFetch(routes()), "en-GB");
    expect(html).toContain("15 December 1982");
  });

  test("French readers get French dates, centuries, labels and the French filmography search", async () => {
    const fr = fakeFetch(
      routes().map(([match, reply]) => [typeof match === "string" ? match.replace("https://en.", "https://fr.") : match, reply]),
    );
    const t = slot.t;
    slot.t = makeTranslate(frBank);
    try {
      const place = resolveTemplates((await slot.execute("pont du gard", fakeContext({ fetch: fr, locale: "fr-FR" }))).html, frBank);
      expect(place).toContain("<dt>Construction</dt><dd>Ier siècle apr. J.-C.</dd>");
      expect(place).toContain("<dt>UNESCO</dt><dd>Patrimoine mondial depuis 1985</dd>");
      expect(place).toContain(">Itinéraire</a>");
      expect(place).toContain("Modifier sur Wikidata");
      const person = resolveTemplates((await slot.execute("Charlie Cox", fakeContext({ fetch: fr, locale: "fr-FR" }))).html, frBank);
      expect(person).toContain(`<dt>Naissance</dt><dd>15 décembre 1982 (${_age()} ans), Westminster</dd>`);
      expect(person).toContain("<dt>En activité</dt><dd>depuis 2002</dd>");
      expect(person).toContain('href="?q=films%20avec%20Charlie%20Cox">Filmographie</a>');
      expect(fr.calls.every((c) => !c.url.includes("en.wikipedia.org"))).toBe(true);
      expect(fr.calls.find((c) => c.url.includes("props=labels")).url).toContain("languages=fr|en");
    } finally {
      slot.t = t;
    }
  });

  test("French wording on an English page reads the French Wikipedia and answers in French", async () => {
    const fr = fakeFetch(
      routes().map(([match, reply]) => [typeof match === "string" ? match.replace("https://en.", "https://fr.") : match, reply]),
    );
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: frBank });
    try {
      const person = (await slot.execute("Charlie Cox biographie", fakeContext({ fetch: fr, locale: "en-US" }))).html;
      expect(person).not.toContain("{{ t:");
      expect(fr.calls[0].url).toBe("https://fr.wikipedia.org/w/rest.php/v1/search/title?q=Charlie%20Cox&limit=5");
      expect(fr.calls.every((c) => !c.url.includes("en.wikipedia.org"))).toBe(true);
      expect(fr.calls.find((c) => c.url.includes("props=labels")).url).toContain("languages=fr|en");
      expect(person).toContain('aria-label="Fiche"');
      expect(person).toContain(`<dt>Naissance</dt><dd>15 décembre 1982 (${_age()} ans), Westminster</dd>`);
      expect(person).toContain('href="?q=films%20avec%20Charlie%20Cox">Filmographie</a>');
      expect(person).toContain("Modifier sur Wikidata");
      const place = (await slot.execute("pont du gard", fakeContext({ fetch: fakeFetch(routes()), locale: "en-US" }))).html;
      expect(place).toContain("<dt>Height</dt><dd>48 m</dd>");
    } finally {
      slot.t = t;
    }
  });

  test("thing panel: logo tile, founded, founders, headquarters; taxa get their scientific name", async () => {
    const st = (value, extra = {}) => ({ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value } }, ...extra });
    const company = {
      entities: {
        Q95: {
          id: "Q95",
          claims: {
            P31: [st({ id: "Q4830453" })],
            P571: [st({ time: "+1998-09-04T00:00:00Z", precision: 11 })],
            P112: [st({ id: "Q2283" }), st({ id: "Q4934" })],
            P159: [st({ id: "Q486860" })],
            P856: [st("https://about.google/")],
          },
        },
      },
    };
    const fox = { entities: { Q8332: { id: "Q8332", claims: { P31: [st({ id: "Q16521" })], P225: [st("Vulpes vulpes")], P141: [st({ id: "Q211005" })] } } } };
    const labels = {
      entities: {
        Q2283: { labels: { en: { value: "Larry Page" } } },
        Q4934: { labels: { en: { value: "Sergey Brin" } } },
        Q486860: { labels: { en: { value: "Mountain View" } } },
        Q211005: { labels: { en: { value: "least concern" } } },
      },
    };
    const fetch = fakeFetch([
      [`${WIKI}/w/rest.php/v1/search/title?q=google`, { pages: [{ id: 1, key: "Google", title: "Google", matched_title: null }] }],
      [`${WIKI}/w/rest.php/v1/search/title?q=red%20fox`, { pages: [{ id: 2, key: "Red_fox", title: "Red fox", matched_title: null }] }],
      [`${WIKI}/api/rest_v1/page/summary/Google`, {
        type: "standard", title: "Google", wikibase_item: "Q95", description: "American multinational technology company",
        thumbnail: { source: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2f/Google_2015_logo.svg/330px-Google_2015_logo.svg.png", width: 330, height: 112 },
        content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Google" } },
        extract: "Google LLC is an American multinational technology company.",
      }],
      [`${WIKI}/api/rest_v1/page/summary/Red_fox`, {
        type: "standard", title: "Red fox", wikibase_item: "Q8332", description: "Species of mammal",
        content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Red_fox" } },
        extract: "The red fox (Vulpes vulpes) is the largest of the true foxes.",
      }],
      ["ids=Q95&props=claims", company],
      ["ids=Q8332&props=claims", fox],
      ["props=labels", labels],
    ]);
    const google = await run("google", fetch);
    expect(google).toContain('data-variant="thing"');
    expect(google).toContain('class="tk-kn-av tk-kn-logo"><img src="/api/proxy/image?url=');
    expect(google).toContain("<dt>Founded</dt><dd>September 4, 1998</dd>");
    expect(google).toContain("<dt>Founders</dt><dd>Larry Page, Sergey Brin</dd>");
    expect(google).toContain("<dt>Headquarters</dt><dd>Mountain View</dd>");
    expect(google).toContain('<a class="tk-chip tk-on" href="https://en.wikipedia.org/wiki/Google"');
    expect(google).toContain('href="https://about.google/"');
    const redFox = await run("red fox", fetch);
    expect(redFox).toContain('<div class="tk-kn-av" aria-hidden="true">RF</div>');
    expect(redFox).toContain("<dt>Scientific name</dt><dd>Vulpes vulpes</dd>");
    expect(redFox).toContain("<dt>Conservation status</dt><dd>Least concern</dd>");
  });

  test("no panel for concepts, chemical elements, disambiguation pages or weak matches", async () => {
    const concept = fakeFetch([
      [`${WIKI}/w/rest.php/v1/search/title`, { pages: [{ id: 1, key: "Metasearch_engine", title: "Metasearch engine", matched_title: null }] }],
      [`${WIKI}/api/rest_v1/page/summary/Metasearch_engine`, { type: "standard", title: "Metasearch engine", wikibase_item: "Q114106", extract: "A metasearch engine is a tool." }],
      ["ids=Q114106", CONCEPT],
    ]);
    expect(await run("metasearch engine", concept)).toBe("");

    const element = fakeFetch([
      [`${WIKI}/w/rest.php/v1/search/title`, { pages: [{ id: 2, key: "Helium", title: "Helium", matched_title: null }] }],
      [`${WIKI}/api/rest_v1/page/summary/Helium`, { type: "standard", title: "Helium", wikibase_item: "Q560", extract: "Helium is a chemical element." }],
      ["ids=Q560", ELEMENT],
    ]);
    expect(await run("helium", element)).toBe("");

    const disambiguation = fakeFetch([
      [`${WIKI}/w/rest.php/v1/search/title`, { pages: [{ id: 3, key: "Mercury", title: "Mercury", matched_title: null }] }],
      [`${WIKI}/api/rest_v1/page/summary/Mercury`, { type: "disambiguation", title: "Mercury", extract: "Mercury may refer to:" }],
    ]);
    expect(await run("mercury", disambiguation)).toBe("");

    const weak = fakeFetch([
      [`${WIKI}/w/rest.php/v1/search/title`, { pages: [{ id: 4, key: "Pont_du_Gard", title: "Pont du Gard", matched_title: null }] }],
    ]);
    expect(await run("pont du", weak)).toBe("");
    expect(weak.calls).toHaveLength(1);

    const twoVariants = fakeFetch([
      [`${WIKI}/w/rest.php/v1/search/title`, {
        pages: [
          { id: 5, key: "Kin_(2018_film)", title: "Kin (2018 film)", matched_title: null },
          { id: 6, key: "Kin_(TV_series)", title: "Kin (TV series)", matched_title: null },
        ],
      }],
    ]);
    expect(await run("kin", twoVariants)).toBe("");
  });

  test("redirect matches count as confident", async () => {
    const fetch = fakeFetch([
      [`${WIKI}/w/rest.php/v1/search/title`, { pages: [{ id: 198030, key: "Pont_du_Gard", title: "Pont du Gard", matched_title: "Pont-du-Gard aqueduct" }] }],
      ...routes(),
    ]);
    expect(await run("pont-du-gard aqueduct", fetch)).toContain('data-variant="place"');
  });

  test("asks the Wikipedia of the reader's language", async () => {
    const fetch = fakeFetch([[/fr\.wikipedia\.org\/w\/rest\.php\/v1\/search\/title/, { pages: [] }]]);
    expect(await run("pont du gard", fetch, "fr-FR")).toBe("");
    expect(fetch.calls[0].url.startsWith("https://fr.wikipedia.org/")).toBe(true);
  });

  test("renders nothing when Wikipedia or Wikidata fails", async () => {
    const down = fakeFetch([[/wikipedia\.org/, new Response("nope", { status: 503 })]]);
    expect(await run("pont du gard", down)).toBe("");
    const wikidataDown = fakeFetch([[/wikidata\.org/, new Response("nope", { status: 500 })], ...routes()]);
    expect(await run("pont du gard", wikidataDown)).toBe("");
  });

  test("a single failed lookup is retried once, so a slow first search still gets its panel", async () => {
    slot.init(fakePluginContext());
    const ok = fakeFetch(routes());
    let failed = 0;
    const flaky = async (url, init) => {
      if (String(url).includes("wikidata.org") && !String(url).includes("props=labels") && failed === 0) {
        failed += 1;
        throw new Error("The operation timed out.");
      }
      return ok(url, init);
    };
    const html = await run("pont du gard", flaky);
    expect(failed).toBe(1);
    expect(html).toContain('data-variant="place"');
    expect(slot.timeoutMs).toBeGreaterThan(10_000);
    slot.init(fakePluginContext());
  });

  test("still renders when only the label lookup fails", async () => {
    const fetch = fakeFetch([["props=labels", new Response("nope", { status: 500 })], ...routes()]);
    const html = await run("pont du gard", fetch);
    expect(html).toContain("Ancient Roman aqueduct bridge</p>");
    expect(html).toContain("<dt>Height</dt><dd>48 m</dd>");
  });

  test("caches entities by page, not by query", async () => {
    slot.init(fakePluginContext());
    const fetch = fakeFetch(routes());
    await run("pont du gard", fetch);
    const first = fetch.calls.length;
    const sameKey = fakeFetch([[`${WIKI}/w/rest.php/v1/search/title?q=Pont%20du%20Gard`, SEARCH_PDG]]);
    expect(await run("Pont du Gard", sameKey)).toContain('data-variant="place"');
    expect(sameKey.calls).toHaveLength(1);
    const again = fakeFetch(routes());
    const html = await run("pont du gard", again);
    expect(html).toContain('data-variant="place"');
    expect(first).toBe(4);
    expect(again.calls).toHaveLength(1);
    expect(again.calls[0].url).toContain("/search/title");
  });
});

describe("trankil-knowledge tools for AI mode", () => {
  const tools = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools;

  test("offers wikidata in the wiki group", async () => {
    const offered = await tools(fakeFetch(routes()));
    expect(Object.keys(offered)).toEqual(["wikidata"]);
    expect(offered.wikidata.group).toBe("wiki");
    expect(offered.wikidata.available).toBeUndefined();
    expect(offered.wikidata.call({ name: "Pont du Gard" })).toBe('wikidata("Pont du Gard")');
    expect(offered.wikidata.call({ name: "Lyon", lang: "fr" })).toBe('wikidata("Lyon", lang: "fr")');
  });

  test("gives a place's facts in English, with the Wikipedia and Wikidata pages as sources", async () => {
    const { wikidata } = await tools(fakeFetch(routes()));
    const out = await wikidata.run({ name: "pont du gard" }, aiContext());
    expect(out.text.split("\n").slice(0, 7)).toEqual([
      "Pont du Gard (place): Ancient Roman aqueduct bridge · Vers-Pont-du-Gard, France",
      "Height: 48 m",
      "Built: 1st century AD",
      "UNESCO: World Heritage Site since 1985",
      "Coordinates: 43.94722, 4.53556",
      "Official site: https://www.pontdugard.fr/",
      "Wikidata item: Q189764",
    ]);
    expect(out.text).toContain("From Wikipedia: The Pont du Gard is an ancient Roman aqueduct bridge");
    expect(out.summary).toBe("Pont du Gard: Height 48 m");
    expect(out.sources.map((s) => [s.title, s.url, s.name])).toEqual([
      ["Pont du Gard - Wikipedia", "https://en.wikipedia.org/wiki/Pont_du_Gard", "Wikipedia"],
      ["Pont du Gard - Wikidata", "https://www.wikidata.org/wiki/Q189764", "Wikidata"],
    ]);
  });

  test("a person's age is taken on the day AI mode asks, and a French question reads the French Wikipedia and sums up in French", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: frBank });
    try {
      const fetch = fakeFetch([
        [/fr\.wikipedia\.org\/w\/rest\.php\/v1\/search\/title\?q=Charlie%20Cox/, SEARCH_CC],
        [/fr\.wikipedia\.org\/api\/rest_v1\/page\/summary\/Charlie_Cox/, SUMMARY_CC],
        ["action=wbgetentities&ids=Q454231&props=claims", ENTITY_CC],
        ["props=labels", LABELS],
      ]);
      const { wikidata } = await tools(fetch);
      const out = await wikidata.run({ name: "Charlie Cox" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(fetch.calls[0].url).toStartWith("https://fr.wikipedia.org/");
      expect(fetch.calls.find((c) => c.url.includes("props=labels")).url).toContain("languages=fr|en");
      expect(out.text).toContain("Charlie Cox (person): British actor");
      expect(out.text).toContain("Born: December 15, 1982 (age 44), Westminster");
      expect(out.text).toContain("Spouse: Samantha Thomas (m. 2018)");
      expect(out.summary).toBe("Charlie Cox : Naissance 15 décembre 1982 (44 ans), Westminster");
    } finally {
      slot.t = t;
    }
  });

  test("takes the first hit when no title matches exactly, and says plainly when there is nothing", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: frBank });
    try {
      const fetch = fakeFetch([
        [`${WIKI}/w/rest.php/v1/search/title?q=nobody%20atall`, { pages: [] }],
        [`${WIKI}/w/rest.php/v1/search/title?q=the%20pont%20du%20gard`, SEARCH_PDG],
        [`${WIKI}/w/rest.php/v1/search/title?q=metasearch`, { pages: [{ id: 1, key: "Metasearch_engine", title: "Metasearch engine" }] }],
        [`${WIKI}/api/rest_v1/page/summary/Metasearch_engine`, { type: "standard", title: "Metasearch engine", wikibase_item: "Q114106", extract: "A metasearch engine is a tool." }],
        ["ids=Q114106", CONCEPT],
        ...routes(),
      ]);
      const { wikidata } = await tools(fetch);
      expect((await wikidata.run({ name: "the pont du gard" }, aiContext())).text).toStartWith("Pont du Gard (place)");
      const none = await wikidata.run({ name: "nobody atall" }, aiContext({ locale: "fr-FR", lang: "en" }));
      expect(none.text).toBe('Wikidata has no person, place or thing called "nobody atall" (looked up through Wikipedia, en).');
      expect(none.summary).toBe("Rien sur Wikidata pour « nobody atall »");
      expect(none.sources).toBeUndefined();
      expect((await wikidata.run({ name: "metasearch" }, aiContext())).text).toContain("has no person, place or thing");
      expect((await wikidata.run({}, aiContext())).text).toBe("Call wikidata with a name.");
    } finally {
      slot.t = t;
    }
  });

  test("throws when Wikipedia or Wikidata fails", async () => {
    const { wikidata } = await tools(fakeFetch([[/wikidata\.org/, new Response("nope", { status: 500 })], ...routes()]));
    await expect(wikidata.run({ name: "pont du gard" }, aiContext())).rejects.toThrow();
  });
});
