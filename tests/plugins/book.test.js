import { beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-book");
const { parseQuery } = mod;

const HOBBIT = {
  key: "/works/OL27482W",
  title: "The Hobbit",
  author_name: ["J.R.R. Tolkien"],
  first_publish_year: 1937,
  cover_i: 14627509,
  edition_count: 483,
  ebook_access: "borrowable",
  lending_edition_s: "OL18291983M",
  readinglog_count: 5549,
  subject: ["Fantasy", "Arkenstone", "Battle of Five Armies", "Fantasy fiction", "Juvenile fiction", "Fiction"],
  place: ["Middle-earth", "Lonely Mountain", "Rivendell"],
};

const HOBBIT_COMIC = {
  key: "/works/OL219602W",
  title: "The Hobbit",
  author_name: ["Charles Dixon", "Sean Deming", "J.R.R. Tolkien"],
  first_publish_year: 1990,
  cover_i: 8406766,
  edition_count: 10,
  ebook_access: "printdisabled",
  readinglog_count: 150,
  subject: ["Middle Earth (Imaginary place)", "Comic books, strips"],
};

const ACTIVITY = {
  key: "/works/OL99999W",
  title: "The Hobbit. An Unexpected Journey. Activity Book",
  author_name: ["Warner Bros Entertainment"],
  edition_count: 1,
  readinglog_count: 12,
};

const SEARCH = { numFound: 230, docs: [HOBBIT, HOBBIT_COMIC, ACTIVITY] };

const WORK = {
  key: "/works/OL27482W",
  title: "The Hobbit",
  description: {
    type: "/type/text",
    value:
      "The Hobbit is a tale of high adventure, undertaken by a company of dwarves in search of dragon-guarded gold. A reluctant partner in this perilous quest is Bilbo Baggins, a comfort-loving unambitious hobbit, who surprises even himself by his resourcefulness and skill as a burglar.\r\n\r\nEncounters with trolls, goblins, dwarves, elves, and giant spiders are just some of the adventures that befall Bilbo.",
  },
};

const routes = (extra = []) => [
  ...extra,
  [/openlibrary\.org\/search\.json\?q=key%3A%2Fworks%2FOL27482W/, { numFound: 1, docs: [HOBBIT] }],
  [/openlibrary\.org\/search\.json\?q=/, SEARCH],
  ["openlibrary.org/works/OL27482W.json", WORK],
  ["openlibrary.org/books/OL18291983M.json", { key: "/books/OL18291983M", title: "The Hobbit", works: [{ key: "/works/OL27482W" }] }],
];

const result = (url, title = "") => ({ url, title, snippet: "", source: "" });

beforeEach(() => slot.init(fakePluginContext()));

describe("trankil-book parsing", () => {
  test.each([
    ["the hobbit book", { term: "the hobbit", author: "", query: "the hobbit book", search: "the hobbit book", hint: true, lang: "" }],
    ["dune novel", { term: "dune", author: "", query: "dune novel", search: "dune novel", hint: true, lang: "" }],
    ["le petit prince livre", { term: "le petit prince", author: "", query: "le petit prince livre", search: "le petit prince", hint: true, lang: "fr" }],
    ["the hobbit book by tolkien", { term: "the hobbit", author: "tolkien", query: "the hobbit book by tolkien", search: "the hobbit book by tolkien", hint: true, lang: "" }],
    ["the hobbit", { term: "the hobbit", author: "", query: "the hobbit", search: "the hobbit", hint: false, lang: "" }],
    ["the hobbit by tolkien", { term: "the hobbit", author: "tolkien", query: "the hobbit by tolkien", search: "the hobbit by tolkien", hint: false, lang: "" }],
    ["le hobbit de tolkien", { term: "le hobbit", author: "tolkien", query: "le hobbit de tolkien", search: "le hobbit de tolkien", hint: false, lang: "fr" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    ["livre le hobbit", "le hobbit", ""],
    ["Livre Le Hobbit", "Le Hobbit", ""],
    ["le livre le hobbit", "le hobbit", ""],
    ["bouquin le hobbit", "le hobbit", ""],
    ["roman le seigneur des anneaux", "le seigneur des anneaux", ""],
    ["livre audio le petit prince", "le petit prince", ""],
    ["BD Astérix le Gaulois", "Astérix le Gaulois", ""],
    ["livre le hobbit de tolkien", "le hobbit", "tolkien"],
    ["livre le hobbit par tolkien", "le hobbit", "tolkien"],
    ["le hobbit livre", "le hobbit", ""],
    ["le hobbit auteur", "le hobbit", ""],
    ["auteur du hobbit", "le hobbit", ""],
    ["l’auteur du petit prince", "le petit prince", ""],
    ["qui a écrit le hobbit", "le hobbit", ""],
    ["qui a ecrit le hobbit", "le hobbit", ""],
    ["qui est l'auteur des misérables", "les misérables", ""],
    ["résumé le petit prince", "le petit prince", ""],
    ["resume du petit prince", "le petit prince", ""],
    ["le petit prince résumé", "le petit prince", ""],
    ["le petit prince resume", "le petit prince", ""],
  ])("French: %s", (query, term, author) => {
    expect(slot.trigger(query)).toBe(true);
    expect(parseQuery(query)).toMatchObject({ term, author, hint: true, lang: "fr" });
  });

  test.each(["harry potter resume", "software engineer resume", "livre de cuisine", "livres de tolkien"])("not a French book question: %s", (query) => {
    expect(parseQuery(query)?.hint).toBe(false);
  });

  test.each([
    "how many pages is the hobbit book",
    "what is the best fantasy novel",
    "2+2",
    "https://openlibrary.org/works/OL27482W",
    "where can i find a cheap second hand copy of the hobbit book in paris",
    "",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-book rendering", () => {
  test("keyword query searches Open Library and renders the card", async () => {
    const fetch = fakeFetch(routes());
    const out = await slot.execute("the hobbit book", fakeContext({ fetch }));
    const html = resolveTemplates(out.html, bank);
    expect(html).toContain('data-tk="book"');
    expect(html).toContain('data-work="OL27482W"');
    expect(html).toContain('<h2 class="tk-h">The Hobbit</h2>');
    expect(html).toContain("J.R.R. Tolkien · 1937 · Fantasy");
    expect(html).toContain("A reluctant partner in this perilous quest is Bilbo Baggins");
    expect(html).not.toContain("giant spiders");
    expect(html).toContain(encodeURIComponent("https://covers.openlibrary.org/b/id/14627509-M.jpg"));
    const chips = [...html.matchAll(/class="(tk-chip[^"]*)" href="([^"]+)"[^>]*>([^<]+)</g)].map((m) => [m[1], m[2], m[3]]);
    expect(chips).toEqual([
      ["tk-chip tk-on", "https://openlibrary.org/books/OL18291983M", "Borrow"],
      ["tk-chip", "https://search.worldcat.org/search?q=The%20Hobbit%20J.R.R.%20Tolkien", "Find a library"],
      ["tk-chip", "https://openlibrary.org/works/OL27482W/editions", "483 editions"],
    ]);
    expect(html).toContain("Open Library · WorldCat");
    expect(html).toContain('href="https://openlibrary.org/subjects/place:middle-earth"');
    expect(html).toContain(">Set in Middle-earth</a>");
    for (const call of fetch.calls) expect(call.init.headers["User-Agent"]).toContain("Trankil-degoog");
  });

  test("French visitors get translated labels", async () => {
    const fr = await readLocale("trankil-book", "fr");
    const t = slot.t;
    slot.t = makeTranslate(fr);
    const fetch = fakeFetch(routes());
    const html = resolveTemplates((await slot.execute("the hobbit livre", fakeContext({ fetch, locale: "fr-FR" }))).html, fr);
    slot.t = t;
    expect(html).toContain(">Emprunter<");
    expect(html).toContain(">Trouver en bibliothèque<");
    expect(html).toContain(">Cadre : Middle-earth<");
    expect(html).toContain(">483 éditions<");
  });

  test("an Open Library work link in the results is used directly", async () => {
    const fetch = fakeFetch(routes());
    const results = [result("https://en.wikipedia.org/wiki/The_Hobbit"), result("https://openlibrary.org/works/OL27482W/The_Hobbit")];
    const out = await slot.execute("the hobbit", fakeContext({ fetch, results }));
    expect(out.html).toContain('data-work="OL27482W"');
    expect(fetch.calls[0].url).toContain("q=key%3A%2Fworks%2FOL27482W");
  });

  test("an Open Library edition link resolves to its work", async () => {
    const fetch = fakeFetch(routes());
    const results = [result("https://openlibrary.org/books/OL18291983M/The_Hobbit")];
    const out = await slot.execute("The Hobbit", fakeContext({ fetch, results }));
    expect(out.html).toContain('data-work="OL27482W"');
  });

  test("a Goodreads book page confirms a bare title", async () => {
    const fetch = fakeFetch(routes());
    const results = [result("https://www.goodreads.com/book/show/5907.The_Hobbit")];
    const out = await slot.execute("the hobbit by tolkien", fakeContext({ fetch, results }));
    expect(out.html).toContain('data-work="OL27482W"');
  });

  test("a bare query without evidence renders nothing and makes no request", async () => {
    const fetch = fakeFetch(routes());
    const results = [result("https://en.wikipedia.org/wiki/The_Hobbit"), result("https://www.imdb.com/title/tt0903624/")];
    const out = await slot.execute("the hobbit", fakeContext({ fetch, results }));
    expect(out.html).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });

  test("a title followed by its author's name is that book", async () => {
    const fetch = fakeFetch(routes());
    const results = [result("https://en.wikipedia.org/wiki/The_Hobbit_(Tolkien_novel)")];
    const out = await slot.execute("the hobbit tolkien", fakeContext({ fetch, results }));
    expect(out.html).toContain('data-work="OL27482W"');
    const full = await slot.execute("the hobbit j.r.r. tolkien", fakeContext({ fetch: fakeFetch(routes()), results }));
    expect(full.html).toContain('data-work="OL27482W"');
    expect((await slot.execute("the hobbit jackson", fakeContext({ fetch: fakeFetch(routes()), results }))).html).toBe("");
  });

  test("a Wikipedia page titled like the book backs a title-and-author query", async () => {
    const fetch = fakeFetch(routes());
    const results = [result("https://fr.wikipedia.org/wiki/The_Hobbit")];
    const out = await slot.execute("the hobbit de tolkien", fakeContext({ fetch, results }));
    expect(out.html).toContain('data-work="OL27482W"');
    const other = await slot.execute("the hobbit de tolkien", fakeContext({ fetch: fakeFetch(routes()), results: [result("https://fr.wikipedia.org/wiki/Tolkien")] }));
    expect(other.html).toBe("");
  });

  test("a title and author query prefers that author's book over a book titled like the whole query", async () => {
    const adaptation = { key: "/works/OL5W", title: "Les misérables de Victor Hugo", author_name: ["Edmond Benoit-Lévy"], edition_count: 3, readinglog_count: 1 };
    const novel = { key: "/works/OL6W", title: "Les Misérables", author_name: ["Victor Hugo"], first_publish_year: 1862, edition_count: 2400 };
    const fetch = fakeFetch([[/search\.json/, { numFound: 2, docs: [adaptation, novel] }], [/works\/OL6W\.json/, { key: "/works/OL6W" }]]);
    const results = [result("https://en.wikipedia.org/wiki/Les_Mis%C3%A9rables")];
    const out = await slot.execute("les misérables de victor hugo", fakeContext({ fetch, results }));
    expect(out.html).toContain('data-work="OL6W"');
  });

  test("a year-like title with a book word is a title", () => {
    expect(parseQuery("1984 livre")).toMatchObject({ term: "1984", hint: true, lang: "fr" });
    expect(parseQuery("1984 novel")).toMatchObject({ term: "1984", hint: true });
    expect(parseQuery("1984")).toBe(null);
  });

  test("a description in another language than the card is marked with its language", async () => {
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-book", "fr") });
    try {
      const out = await slot.execute("le livre the hobbit", fakeContext({ fetch: fakeFetch(routes()), locale: "en-US" }));
      expect(out.html).toContain('<p class="tk-p" lang="en">The Hobbit is a tale');
      const en = await slot.execute("the hobbit book", fakeContext({ fetch: fakeFetch(routes()), locale: "en-US" }));
      expect(en.html).toContain('<p class="tk-p">The Hobbit is a tale');
    } finally {
      slot.t = saved;
    }
  });

  test("evidence for another book does not render a card", async () => {
    const fetch = fakeFetch(routes());
    const results = [result("https://openlibrary.org/works/OL27482W")];
    const out = await slot.execute("the silmarillion", fakeContext({ fetch, results }));
    expect(out.html).toBe("");
  });

  test("keyword query for an obscure title renders nothing", async () => {
    const fetch = fakeFetch(routes([[/search\.json\?q=phone/, { numFound: 1, docs: [{ key: "/works/OL1W", title: "The phone book", edition_count: 1, readinglog_count: 12 }] }]]));
    const out = await slot.execute("phone book", fakeContext({ fetch }));
    expect(out.html).toBe("");
  });

  test("the full query wins when it is itself a title", async () => {
    const fetch = fakeFetch([
      [/search\.json\?q=jungle/, { numFound: 2, docs: [{ key: "/works/OL2W", title: "The Jungle", author_name: ["Upton Sinclair"], edition_count: 673 }, { key: "/works/OL3W", title: "The Jungle Book", author_name: ["Rudyard Kipling"], edition_count: 542 }] }],
      [/works\/OL3W\.json/, { key: "/works/OL3W", title: "The Jungle Book" }],
    ]);
    const html = resolveTemplates((await slot.execute("jungle book", fakeContext({ fetch }))).html, bank);
    expect(html).toContain('data-work="OL3W"');
    expect(html).toContain(">On Open Library</a>");
    expect(html).toContain(">Find a library<");
    expect(html).not.toContain(">Borrow<");
  });

  test("renders nothing when Open Library fails", async () => {
    const fetch = fakeFetch([[/openlibrary/, new Response("down", { status: 502 })]]);
    const out = await slot.execute("the hobbit book", fakeContext({ fetch }));
    expect(out.html).toBe("");
  });

  test("still renders when only the description request fails", async () => {
    const fetch = fakeFetch([[/works\/OL27482W\.json/, new Response("down", { status: 502 })], ...routes()]);
    const html = resolveTemplates((await slot.execute("the hobbit book", fakeContext({ fetch }))).html, bank);
    expect(html).toContain('<h2 class="tk-h">The Hobbit</h2>');
    expect(html).not.toContain('class="tk-p"');
  });
});

describe("trankil-book in French", () => {
  const HOBBIT_FR = { ...HOBBIT, editions: { numFound: 483, docs: [{ key: "/books/OL31900393M", title: "Bilbo le Hobbit", cover_i: 10584480, language: ["fre"] }] } };
  const LOTR = { key: "/works/OL27448W", title: "The Lord of the Rings", author_name: ["J.R.R. Tolkien"], first_publish_year: 1954, edition_count: 253, editions: { docs: [{ title: "Le Seigneur des anneaux", cover_i: 980909, language: ["fre"] }] } };
  const FELLOWSHIP = { key: "/works/OL27513W", title: "The Fellowship of the Ring", author_name: ["J.R.R. Tolkien"], first_publish_year: 1954, edition_count: 319, editions: { docs: [{ title: "Le Seigneur des anneaux (The Lord of the Rings).", language: ["fre"] }] } };

  const withFrench = async (run) => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-book", "fr") });
    try {
      await run();
    } finally {
      slot.t = t;
    }
  };

  test("a French question answers in French with the French edition on an English page", () =>
    withFrench(async () => {
      const fetch = fakeFetch([
        [/search\.json\?q=le%20hobbit&limit=6&lang=fr&fields=.*editions\.title/, { numFound: 26, docs: [HOBBIT_FR, HOBBIT_COMIC] }],
        ["openlibrary.org/works/OL27482W.json", WORK],
      ]);
      const html = (await slot.execute("qui a écrit le hobbit", fakeContext({ fetch, locale: "en-US" }))).html;
      expect(html).toContain('aria-label="Livre"');
      expect(html).toContain('<h2 class="tk-h">Bilbo le Hobbit</h2>');
      expect(html).toContain("Titre original : The Hobbit");
      expect(html).toContain("J.R.R. Tolkien · 1937 · Fantasy");
      expect(html).toContain(encodeURIComponent("https://covers.openlibrary.org/b/id/10584480-M.jpg"));
      expect(html).toContain(">Emprunter<");
      expect(html).toContain(">Trouver en bibliothèque<");
      expect(html).toContain("q=Bilbo%20le%20Hobbit%20J.R.R.%20Tolkien");
      expect(html).toContain(">483 éditions<");
      expect(html).toContain(">Cadre : Middle-earth<");
      expect(html).not.toContain("{{ t:");
    }));

  test("French numbers use French grouping", () =>
    withFrench(async () => {
      const big = { ...HOBBIT_FR, edition_count: 1483 };
      const fetch = fakeFetch([[/search\.json/, { numFound: 1, docs: [big] }], [/works\/OL27482W\.json/, WORK]]);
      const html = (await slot.execute("livre le hobbit", fakeContext({ fetch, locale: "en-US" }))).html;
      expect(html).toContain(">1\u202f483 éditions<");
    }));

  test("French edition titles are matched and cleaned, and a work titled in French wins", () =>
    withFrench(async () => {
      const french = { key: "/works/OL1000W", title: "Le Seigneur des Anneaux", author_name: ["J.R.R. Tolkien"], edition_count: 12, editions: { docs: [{ title: "Le Seigneur des anneaux", language: ["fre"] }] } };
      const works = [[/works\/OL\d+W\.json/, { key: "/works/OL1W" }]];
      const volume = fakeFetch([[/search\.json/, { numFound: 1, docs: [FELLOWSHIP] }], ...works]);
      const one = (await slot.execute("roman le seigneur des anneaux", fakeContext({ fetch: volume, locale: "en-US" }))).html;
      expect(one).toContain('<h2 class="tk-h">Le Seigneur des anneaux</h2>');
      expect(one).toContain("Titre original : The Fellowship of the Ring");
      slot.init(fakePluginContext());
      const both = fakeFetch([[/search\.json/, { numFound: 3, docs: [FELLOWSHIP, LOTR, french] }], ...works]);
      const two = (await slot.execute("roman le seigneur des anneaux", fakeContext({ fetch: both, locale: "en-US" }))).html;
      expect(two).toContain('data-work="OL1000W"');
      expect(two).not.toContain("Titre original");
    }));

  test("an English query keeps the English title and asks no French edition", async () => {
    const fetch = fakeFetch(routes());
    const html = resolveTemplates((await slot.execute("the hobbit book", fakeContext({ fetch, locale: "en-US" }))).html, bank);
    expect(html).toContain('<h2 class="tk-h">The Hobbit</h2>');
    expect(fetch.calls[0].url).not.toContain("lang=");
  });

  test("a work link in the results asks for the French edition of that work", () =>
    withFrench(async () => {
      const fetch = fakeFetch([
        [/search\.json\?q=key%3A%2Fworks%2FOL27482W&limit=6&lang=fr/, { numFound: 1, docs: [HOBBIT_FR] }],
        ["openlibrary.org/works/OL27482W.json", WORK],
      ]);
      const results = [result("https://openlibrary.org/works/OL27482W/The_Hobbit")];
      const html = (await slot.execute("le hobbit livre", fakeContext({ fetch, results, locale: "en-US" }))).html;
      expect(html).toContain('<h2 class="tk-h">Bilbo le Hobbit</h2>');
    }));
});

describe("trankil-book: the book_info tool for AI mode", () => {
  const tool = async (fetch = fakeFetch(routes())) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.book_info;

  test("offers book_info in the books group, with no key to set", async () => {
    const { tools } = await aiToolsOf(slot, fakePluginContext());
    expect(Object.keys(tools)).toEqual(["book_info"]);
    expect(tools.book_info.group).toBe("books");
    expect(tools.book_info.available).toBeUndefined();
    expect(tools.book_info.call({ title: "Dune", author: "Frank Herbert" })).toBe('openlibrary.search("Dune", author: "Frank Herbert")');
  });

  test("reads the book's author, first publication, editions and summary from Open Library", async () => {
    const fetch = fakeFetch(routes());
    const out = await (await tool(fetch)).run({ title: "The Hobbit" }, aiContext());
    expect(fetch.calls[0].url).not.toContain("lang=");
    expect(out.text).toBe(
      [
        "The Hobbit by J.R.R. Tolkien, first published in 1937. Open Library work OL27482W.",
        "Editions: 483, listed at https://openlibrary.org/works/OL27482W/editions",
        "Can be borrowed on Open Library: https://openlibrary.org/books/OL18291983M",
        "Subjects: Fantasy, Arkenstone, Battle of Five Armies, Fantasy fiction, Juvenile fiction, Fiction.",
        "Set in: Middle-earth.",
        "Summary: The Hobbit is a tale of high adventure, undertaken by a company of dwarves in search of dragon-guarded gold. A reluctant partner in this perilous quest is Bilbo Baggins, a comfort-loving unambitious hobbit, who surprises even himself by his resourcefulness and skill as a burglar.",
      ].join("\n"),
    );
    expect(out.summary).toBe("The Hobbit · J.R.R. Tolkien · 1937 · 483 editions");
    expect(out.sources).toEqual([{ title: "The Hobbit - Open Library", url: "https://openlibrary.org/works/OL27482W", snippet: expect.stringContaining("tale of high adventure"), name: "Open Library" }]);
  });

  test("the author picks the right book among same-titled ones", async () => {
    const out = await (await tool()).run({ title: "The Hobbit", author: "Charles Dixon" }, aiContext());
    expect(out.text).toContain("The Hobbit by Charles Dixon, Sean Deming, J.R.R. Tolkien, first published in 1990. Open Library work OL219602W.");
    expect(out.text).not.toContain("Summary:");
  });

  test("answers in French with the French edition on a French conversation", async () => {
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-book", "fr") });
    try {
      const french = { ...HOBBIT, editions: { numFound: 483, docs: [{ key: "/books/OL31900393M", title: "Bilbo le Hobbit", language: ["fre"] }] } };
      const fetch = fakeFetch([
        [/search\.json\?q=le%20hobbit&limit=6&lang=fr&fields=.*editions\.title/, { numFound: 1, docs: [french] }],
        ["openlibrary.org/works/OL27482W.json", WORK],
      ]);
      const out = await (await tool(fetch)).run({ title: "le hobbit" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(out.text).toContain("French edition title: Bilbo le Hobbit.");
      expect(out.summary).toBe("Bilbo le Hobbit · J.R.R. Tolkien · 1937 · 483 éditions");
      const none = await (await tool(fakeFetch([[/search\.json/, { numFound: 0, docs: [] }]]))).run({ title: "Rien" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(none.summary).toBe("Aucun livre « Rien » sur Open Library");
    } finally {
      slot.t = saved;
    }
  });

  test("says plainly when Open Library has no such book", async () => {
    const out = await (await tool(fakeFetch([[/search\.json/, { numFound: 0, docs: [] }]]))).run({ title: "Nothing Like It", author: "Nobody" }, aiContext());
    expect(out.text).toBe('Open Library has no book called "Nothing Like It" by Nobody.');
    expect(out.summary).toBe("No book called “Nothing Like It” on Open Library");
  });

  test("throws when Open Library fails", async () => {
    const run = await tool(fakeFetch([[/openlibrary\.org/, new Response("{}", { status: 503 })]]));
    await expect(run.run({ title: "The Hobbit" }, aiContext())).rejects.toThrow("HTTP 503");
  });
});
