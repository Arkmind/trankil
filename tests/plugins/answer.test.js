import { describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-answer");
const { parseQuery } = mod;

const SEARCH_META = { pages: [{ id: 548297, key: "Metasearch_engine", title: "Metasearch engine", matched_title: null, description: "Online information retrieval tool" }] };
const SUMMARY_META = {
  type: "standard",
  title: "Metasearch engine",
  wikibase_item: "Q114106",
  description: "Online information retrieval tool",
  content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Metasearch_engine" } },
  extract:
    "A metasearch engine is an online information retrieval tool that uses the data of one or more web search engines to produce its own results. Metasearch engines take input from a user and immediately query search engines for results. Sufficient data is gathered, ranked, and presented to the users.",
};
const SEARCH_COX = {
  pages: [
    { id: 4322284, key: "Charlie_Cox", title: "Charlie Cox", matched_title: null, description: "British actor (born 1982)" },
    { id: 4693093, key: "Charlie_Cox_(racing_driver)", title: "Charlie Cox (racing driver)", matched_title: null, description: "Australian racing driver and commentator (born 1958)" },
  ],
};
const SUMMARY_COX = {
  type: "standard",
  title: "Charlie Cox",
  wikibase_item: "Q454231",
  content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Charlie_Cox" } },
  extract:
    "Charles Thomas Cox is an English actor. He is known for portraying Matt Murdock / Daredevil in the Marvel Cinematic Universe since 2015, including in the television series Daredevil (2015–2018) and Daredevil: Born Again (2025–present).",
};
const SEARCH_AQUEDUC = {
  pages: [
    { id: 53609, key: "Aqueduc", title: "Aqueduc", matched_title: null, description: "ouvrage destiné à l'adduction d'eau pour la consommation d'une ville" },
    { id: 372583, key: "Aqueduc_du_Gier", title: "Aqueduc du Gier", matched_title: null, description: "ancien aqueduc qui alimentait en eau Lugdunum" },
  ],
};
const SUMMARY_AQUEDUC = {
  type: "standard",
  title: "Aqueduc",
  wikibase_item: "Q474",
  content_urls: { desktop: { page: "https://fr.wikipedia.org/wiki/Aqueduc" } },
  extract:
    "Un aqueduc est un canal artificiel, cheminant en souterrain, à même le sol ou en aérien, ouvert ou fermé, destiné au transport de l’eau pour l’approvisionnement d’une population, l’irrigation ou autres usages, industriels notamment.",
};

const EN = "https://en.wikipedia.org";
const routes = () => [
  [`${EN}/w/rest.php/v1/search/title?q=metasearch%20engine&`, SEARCH_META],
  [`${EN}/w/rest.php/v1/search/title?q=metasearch%20engines&`, SEARCH_META],
  [`${EN}/w/rest.php/v1/search/title?q=charlie%20cox&`, SEARCH_COX],
  [`${EN}/api/rest_v1/page/summary/Metasearch_engine`, SUMMARY_META],
  [`${EN}/api/rest_v1/page/summary/Charlie_Cox`, SUMMARY_COX],
  ["https://fr.wikipedia.org/w/rest.php/v1/search/title?q=aqueduc&", SEARCH_AQUEDUC],
  ["https://fr.wikipedia.org/api/rest_v1/page/summary/Aqueduc", SUMMARY_AQUEDUC],
];

const run = async (query, fetch, locale = "en-US") => {
  const out = await slot.execute(query, fakeContext({ fetch, locale }));
  return resolveTemplates(out.html, bank);
};

describe("trankil-answer triggers", () => {
  test.each([
    ["what is a metasearch engine", "metasearch engine"],
    ["What is a metasearch engine?", "metasearch engine"],
    ["whats an aqueduct", "aqueduct"],
    ["what are metasearch engines", "metasearch engines"],
    ["who is charlie cox", "charlie cox"],
    ["who was Ada Lovelace", "Ada Lovelace"],
    ["what is apollo 11", "apollo 11"],
    ["how does a metasearch engine work", "metasearch engine"],
  ])("%s", (query, subject) => {
    expect(parseQuery(query)).toEqual({ subject, lang: "en" });
  });

  test.each([
    ["qu’est-ce qu’un aqueduc", "aqueduc"],
    ["qu'est-ce que la photosynthèse ?", "photosynthèse"],
    ["qu'est ce que la photosynthèse", "photosynthèse"],
    ["quest ce que la photosynthese", "photosynthese"],
    ["qu est ce qu un aqueduc", "aqueduc"],
    ["qu'est-ce que c'est qu'un aqueduc", "aqueduc"],
    ["c’est quoi un métamoteur", "métamoteur"],
    ["c'est quoi le pont du gard", "pont du gard"],
    ["cest quoi un metamoteur", "metamoteur"],
    ["c quoi un métamoteur", "métamoteur"],
    ["qui est Charlie Cox", "Charlie Cox"],
    ["qui est victor hugo", "victor hugo"],
    ["qui était Victor Hugo ?", "Victor Hugo"],
    ["c'est qui omar sy", "omar sy"],
    ["que sont les trous noirs", "trous noirs"],
    ["à quoi sert la rate", "rate"],
    ["a quoi servent les reins", "reins"],
    ["comment fonctionne un moteur", "moteur"],
  ])("French: %s", (query, subject) => {
    expect(parseQuery(query)).toEqual({ subject, lang: "fr" });
  });

  test.each([
    ["pourquoi le ciel est bleu", ["ciel", "bleu"], "fr"],
    ["Pourquoi le ciel est bleu ?", ["ciel", "bleu"], "fr"],
    ["pourquoi les feuilles tombent en automne", ["feuilles", "tombent", "automne"], "fr"],
    ["why is the sky blue", ["sky", "blue"], "en"],
  ])("why: %s", (query, terms, lang) => {
    const parsed = parseQuery(query);
    expect(parsed.kind).toBe("why");
    expect(parsed.terms).toEqual(terms);
    expect(parsed.lang).toBe(lang);
  });

  test.each([
    "metasearch engine",
    "what is the time",
    "what is the time in tokyo",
    "what time is it",
    "what is my ip",
    "what is the weather",
    "what is 2+2",
    "what is 5 km in miles",
    "what is the meaning of life",
    "what is the definition of serendipity",
    "what does serendipity mean",
    "who is calling",
    "what is the best search engine",
    "quelle heure est-il",
    "qui est-ce",
    "what is a very long subject with way too many words here",
    "12 € in yen",
    "weather tomorrow",
    "c'est quoi la date",
    "c'est quoi le temps",
    "c'est quoi ton nom",
    "c'est quoi ce bruit",
    "qui est il",
    "pourquoi",
    "pourquoi pas",
    "pourquoi moi",
    "pourquoi mon chat vomit",
    "why is my code slow",
    "quel temps fait-il à lyon",
    "définition sérendipité",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-answer rendering", () => {
  test("quick answer from the matching article", async () => {
    const fetch = fakeFetch(routes());
    const html = await run("what is a metasearch engine", fetch);
    expect(fetch.calls).toHaveLength(2);
    expect(html).toContain('data-tk="answer"');
    expect(html).toContain('<p class="tk-lab">Quick answer</p>');
    expect(html).toContain(
      '<p class="tk-ans-first">A metasearch engine is an online information retrieval tool that uses the data of one or more web search engines to produce its own results.</p>',
    );
    expect(html).toContain('<p class="tk-p">Metasearch engines take input from a user and immediately query search engines for results. Sufficient data is gathered, ranked, and presented to the users.</p>');
    expect(html).toContain("Wikipedia · “Metasearch engine”");
    expect(html).toContain('href="https://en.wikipedia.org/wiki/Metasearch_engine"');
    expect(html).toContain("Read more");
    expect(fetch.calls[0].init.headers["User-Agent"]).toStartWith("Trankil-degoog/");
  });

  test("plural questions match the singular title without a second search", async () => {
    const fetch = fakeFetch(routes());
    expect(await run("what are metasearch engines", fetch)).toContain("Wikipedia · “Metasearch engine”");
    expect(fetch.calls).toHaveLength(2);
  });

  test("who is: picks the exact title over the parenthesised namesakes", async () => {
    const html = await run("who is charlie cox", fakeFetch(routes()));
    expect(html).toContain('<p class="tk-ans-first">Charles Thomas Cox is an English actor.</p>');
    expect(html).toContain("Wikipedia · “Charlie Cox”");
  });

  test("French questions read the French Wikipedia", async () => {
    const fetch = fakeFetch(routes());
    const out = await slot.execute("qu’est-ce qu’un aqueduc", fakeContext({ fetch, locale: "fr-FR" }));
    expect(fetch.calls[0].url).toStartWith("https://fr.wikipedia.org/");
    expect(out.html).toContain("Un aqueduc est un canal artificiel");
    expect(out.html).toContain('href="https://fr.wikipedia.org/wiki/Aqueduc"');
  });

  test("an English question on a French page reads the English Wikipedia and answers in English", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-answer", "fr") });
    try {
      const fetch = fakeFetch(routes());
      const out = await slot.execute("who is charlie cox", fakeContext({ fetch, locale: "fr-FR" }));
      expect(fetch.calls[0].url).toStartWith("https://en.wikipedia.org/");
      expect(out.html).not.toContain("{{ t:");
      expect(out.html).toContain("Charles Thomas Cox is an English actor.");
      expect(out.html).toContain("<span>Wikipedia · “Charlie Cox”</span>");
      expect(out.html).not.toContain("Réponse rapide");
    } finally {
      slot.t = t;
    }
  });

  test("a French question on an English page reads the French Wikipedia and answers in French", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-answer", "fr") });
    try {
      const fetch = fakeFetch(routes());
      const out = await slot.execute("c'est quoi un aqueduc", fakeContext({ fetch, locale: "en-US" }));
      expect(fetch.calls[0].url).toStartWith("https://fr.wikipedia.org/w/rest.php/v1/search/title?q=aqueduc&");
      expect(out.html).not.toContain("{{ t:");
      expect(out.html).toContain('aria-label="Réponse rapide"');
      expect(out.html).toContain('<p class="tk-lab">Réponse rapide</p>');
      expect(out.html).toContain("Un aqueduc est un canal artificiel");
      expect(out.html).toContain(">Lire la suite</a>");
      expect(out.html).toContain("<span>Wikipédia · « Aqueduc »</span>");
      expect(out.html).not.toContain("Wikipedia ·");
    } finally {
      slot.t = t;
    }
  });

  test("the source names the article by its display title, not the capitalised page key", async () => {
    const fetch = fakeFetch([
      [`${EN}/w/rest.php/v1/search/title?q=iphone%2015%20pro&`, { pages: [{ id: 7, key: "IPhone_15_Pro", title: "IPhone 15 Pro", matched_title: null }] }],
      [`${EN}/api/rest_v1/page/summary/IPhone_15_Pro`, {
        type: "standard",
        title: "IPhone 15 Pro",
        displaytitle: '<span class="mw-page-title-main">iPhone 15 Pro</span>',
        content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/IPhone_15_Pro" } },
        extract: "The iPhone 15 Pro and iPhone 15 Pro Max are smartphones developed and marketed by Apple.",
      }],
    ]);
    const html = await run("what is the iphone 15 pro", fetch);
    expect(html).toContain("Wikipedia · “iPhone 15 Pro”");
    expect(html).not.toContain("“IPhone");
  });

  test("why questions take the first full-text hit whose title and excerpt carry the question's words", async () => {
    slot.init(fakePluginContext());
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-answer", "fr") });
    try {
      const fetch = fakeFetch([
        [
          "https://fr.wikipedia.org/w/rest.php/v1/search/page?q=pourquoi%20le%20ciel%20est%20bleu&",
          {
            pages: [
              { key: "Christian_Signol", title: "Christian Signol", excerpt: '<span class="searchmatch">Pourquoi</span> le <span class="searchmatch">ciel</span> est <span class="searchmatch">bleu</span>, roman' },
              { key: "Couleur_du_ciel", title: "Couleur du ciel", excerpt: 'dans la vision humaine : <span class="searchmatch">le</span> <span class="searchmatch">ciel</span> est <span class="searchmatch">bleu</span>' },
            ],
          },
        ],
        [
          "https://fr.wikipedia.org/api/rest_v1/page/summary/Couleur_du_ciel",
          {
            type: "standard",
            title: "Couleur du ciel",
            content_urls: { desktop: { page: "https://fr.wikipedia.org/wiki/Couleur_du_ciel" } },
            extract: "La couleur du ciel résulte de l'interaction entre la lumière du Soleil et l'atmosphère terrestre.",
          },
        ],
      ]);
      const out = await slot.execute("pourquoi le ciel est bleu", fakeContext({ fetch, locale: "en-US" }));
      expect(out.html).toContain("La couleur du ciel résulte de l&#39;interaction");
      expect(out.html).toContain("Wikipédia · « Couleur du ciel »");
      expect(out.html).toContain('<p class="tk-lab">Réponse rapide</p>');
      const none = fakeFetch([[/search\/page/, { pages: [{ key: "Christian_Signol", title: "Christian Signol", excerpt: "ciel bleu" }] }]]);
      expect((await slot.execute("pourquoi le ciel est bleu", fakeContext({ fetch: none }))).html).toBe("");
      expect(none.calls).toHaveLength(1);
    } finally {
      slot.t = t;
    }
  });

  test("why questions skip articles about a named thing: the Dead Sea does not answer why the sea is salty", async () => {
    const fetch = fakeFetch([
      [
        /search\/page\?q=pourquoi%20la%20mer%20est%20sal%C3%A9e&limit=5$/,
        {
          pages: [
            { key: "Sébastien_Lecornu", title: "Sébastien Lecornu", excerpt: "ministre de la Transition écologique" },
            { key: "Chlorure_de_sodium", title: "Chlorure de sodium", excerpt: "salé (mer salée)" },
            { key: "Mer_Morte", title: "Mer Morte", excerpt: "autour de la mer Morte, sur Sciences et Avenir. « Pourquoi la mer Morte est-elle si salée »" },
          ],
        },
      ],
    ]);
    expect((await slot.execute("pourquoi la mer est salée", fakeContext({ fetch }))).html).toBe("");
    expect(fetch.calls).toHaveLength(1);
  });

  test("no answer when no title matches the question", async () => {
    const fetch = fakeFetch([
      [`${EN}/w/rest.php/v1/search/title?q=degoog&`, { pages: [{ id: 9, key: "Dego", title: "Dego", matched_title: null }] }],
    ]);
    expect(await run("what is degoog", fetch)).toBe("");
    expect(fetch.calls).toHaveLength(1);
  });

  test("no answer for disambiguation pages", async () => {
    const fetch = fakeFetch([
      [`${EN}/w/rest.php/v1/search/title`, { pages: [{ id: 1, key: "Mercury", title: "Mercury", matched_title: null }] }],
      [`${EN}/api/rest_v1/page/summary/Mercury`, { type: "disambiguation", title: "Mercury", extract: "Mercury may refer to:" }],
    ]);
    expect(await run("what is mercury", fetch)).toBe("");
  });

  test("renders nothing when Wikipedia fails", async () => {
    const fetch = fakeFetch([[/wikipedia\.org/, new Response("nope", { status: 503 })]]);
    expect(await run("what is a metasearch engine", fetch)).toBe("");
  });

  test("caches the summary by article", async () => {
    slot.init(fakePluginContext());
    await run("what is a metasearch engine", fakeFetch(routes()));
    const again = fakeFetch(routes());
    expect(await run("what is a metasearch engine", again)).toContain("Quick answer");
    expect(again.calls).toHaveLength(1);
  });
});

describe("trankil-answer tools for AI mode", () => {
  const tools = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools;

  test("offers wikipedia in the wiki group", async () => {
    const offered = await tools(fakeFetch(routes()));
    expect(Object.keys(offered)).toEqual(["wikipedia"]);
    expect(offered.wikipedia.group).toBe("wiki");
    expect(offered.wikipedia.available).toBeUndefined();
    expect(offered.wikipedia.call({ topic: "Marie Curie", lang: "fr" })).toBe('wikipedia("Marie Curie", lang: "fr")');
    expect(offered.wikipedia.call({})).toBe('wikipedia("")');
  });

  test("returns the opening of the article in the question's language, with the article as a source", async () => {
    const fetch = fakeFetch(routes());
    const { wikipedia } = await tools(fetch);
    const out = await wikipedia.run({ topic: "metasearch engine" }, aiContext());
    expect(fetch.calls[0].url).toStartWith(`${EN}/w/rest.php/v1/search/title?q=metasearch%20engine&`);
    expect(out.text).toStartWith('Wikipedia (en), article "Metasearch engine":');
    expect(out.text).toContain("Sufficient data is gathered, ranked, and presented to the users.");
    expect(out.summary).toBe("Wikipedia: Metasearch engine");
    expect(out.sources).toEqual([
      { title: "Metasearch engine - Wikipedia", url: "https://en.wikipedia.org/wiki/Metasearch_engine", snippet: expect.stringContaining("A metasearch engine is"), name: "Wikipedia" },
    ]);
  });

  test("reads the French Wikipedia for a French question, or when asked, and sums up in French", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-answer", "fr") });
    try {
      const fetch = fakeFetch(routes());
      const { wikipedia } = await tools(fetch);
      const out = await wikipedia.run({ topic: "aqueduc" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(fetch.calls[0].url).toStartWith("https://fr.wikipedia.org/");
      expect(out.text).toContain("Un aqueduc est un canal artificiel");
      expect(out.summary).toBe("Wikipédia : Aqueduc");
      expect(out.sources[0].url).toBe("https://fr.wikipedia.org/wiki/Aqueduc");
      const asked = await wikipedia.run({ topic: "aqueduc", lang: "fr" }, aiContext());
      expect(asked.summary).toBe("Wikipedia: Aqueduc");
      expect(fetch.calls.at(-1).url).toStartWith("https://fr.wikipedia.org/");
    } finally {
      slot.t = t;
    }
  });

  test("says plainly when there is no article, or only a disambiguation page", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-answer", "fr") });
    try {
      const { wikipedia } = await tools(
        fakeFetch([
          [`${EN}/w/rest.php/v1/search/title?q=degoog&`, { pages: [] }],
          [`${EN}/w/rest.php/v1/search/title?q=mercury&`, { pages: [{ id: 1, key: "Mercury", title: "Mercury" }] }],
          [`${EN}/api/rest_v1/page/summary/Mercury`, { type: "disambiguation", title: "Mercury", extract: "Mercury may refer to:" }],
        ]),
      );
      const none = await wikipedia.run({ topic: "degoog" }, aiContext({ locale: "fr-FR" }));
      expect(none.text).toBe('Wikipedia (en) has no article for "degoog".');
      expect(none.summary).toBe("Aucun article Wikipédia pour « degoog »");
      expect(none.sources).toBeUndefined();
      const list = await wikipedia.run({ topic: "mercury" }, aiContext());
      expect(list.text).toContain("is not an article");
      expect(list.sources).toBeUndefined();
      expect((await wikipedia.run({}, aiContext())).text).toBe("Call wikipedia with a topic.");
    } finally {
      slot.t = t;
    }
  });

  test("throws when Wikipedia fails, so AI mode says the tool failed", async () => {
    const { wikipedia } = await tools(fakeFetch([[/wikipedia\.org/, new Response("nope", { status: 503 })]]));
    await expect(wikipedia.run({ topic: "metasearch engine" }, aiContext())).rejects.toThrow();
  });
});
