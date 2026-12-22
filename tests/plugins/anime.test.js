import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-anime");
const { parseQuery, summary, studioName } = mod;

const FRIEREN = {
  id: 154587,
  idMal: 52991,
  isAdult: false,
  siteUrl: "https://anilist.co/anime/154587",
  format: "TV",
  status: "FINISHED",
  episodes: 28,
  seasonYear: 2023,
  title: { romaji: "Sousou no Frieren", english: "Frieren: Beyond Journey\u2019s End", native: "葬送のフリーレン" },
  synonyms: ["Frieren at the Funeral", "Sōsō no Furīren"],
  startDate: { year: 2023, month: 9, day: 29 },
  endDate: { year: 2024, month: 3, day: 22 },
  genres: ["Adventure", "Drama", "Fantasy", "Slice of Life"],
  description:
    "The adventure is over but life goes on for an elf mage just beginning to learn what living is all about. Elf mage Frieren and her courageous fellow adventurers have defeated the Demon King &amp; brought peace to the land.\n<br><br>\n(Source: Crunchyroll)",
  coverImage: { large: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx154587-qQTzQnEJJ3oB.jpg" },
  studios: { nodes: [{ name: "MADHOUSE" }] },
  nextAiringEpisode: null,
  relations: {
    edges: [
      { relationType: "ADAPTATION", node: { id: 118586, type: "MANGA", status: "RELEASING", siteUrl: "https://anilist.co/manga/118586", title: { romaji: "Sousou no Frieren", english: "Frieren: Beyond Journey\u2019s End" } } },
      { relationType: "SEQUEL", node: { id: 182255, type: "ANIME", status: "FINISHED", siteUrl: "https://anilist.co/anime/182255", title: { romaji: "Sousou no Frieren 2nd Season", english: "Frieren: Beyond Journey\u2019s End Season 2" } } },
    ],
  },
};

const THIRD = {
  ...FRIEREN,
  id: 209939,
  status: "NOT_YET_RELEASED",
  episodes: null,
  title: { romaji: "Sousou no Frieren 3rd Season", english: null, native: "葬送のフリーレン 第3期" },
  synonyms: [],
  relations: { edges: [] },
};

const SEARCH = { data: { Page: { media: [FRIEREN, THIRD] } } };
const MEDIA = (media) => ({ data: { Media: media } });

const anilist = (reply) =>
  fakeFetch([
    [
      /graphql\.anilist\.co/,
      (url, init) => {
        const body = JSON.parse(init.body);
        return reply(body);
      },
    ],
  ]);

const html = async (query, ctx) => resolveTemplates((await slot.execute(query, fakeContext(ctx))).html, bank);

afterEach(() => slot.configure({}));

describe("trankil-anime parsing", () => {
  test.each([
    ["frieren anime", { term: "frieren", keyword: true, season: null, lang: "" }],
    ["Frieren Animé", { term: "Frieren", keyword: true, season: null, lang: "fr" }],
    ["anime frieren", { term: "frieren", keyword: true, season: null, lang: "" }],
    ["mob psycho 100 ova", { term: "mob psycho 100", keyword: true, season: null, lang: "" }],
    ["frieren anime series", { term: "frieren", keyword: true, season: null, lang: "" }],
    ["frieren season 2", { term: "frieren", keyword: false, season: 2, lang: "" }],
    ["frieren", { term: "frieren", keyword: false, season: null, lang: "" }],
    ["sousou no frieren", { term: "sousou no frieren", keyword: false, season: null, lang: "" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    ["animé frieren", { term: "frieren", keyword: true, season: null, lang: "fr" }],
    ["anime frieren saison 2", { term: "frieren", keyword: true, season: 2, lang: "fr" }],
    ["l'anime frieren", { term: "frieren", keyword: true, season: null, lang: "fr" }],
    ["L’anime Frieren", { term: "Frieren", keyword: true, season: null, lang: "fr" }],
    ["frieren série animée", { term: "frieren", keyword: true, season: null, lang: "fr" }],
    ["frieren serie animee", { term: "frieren", keyword: true, season: null, lang: "fr" }],
    ["la série animée frieren", { term: "frieren", keyword: true, season: null, lang: "fr" }],
    ["dessin animé one piece", { term: "one piece", keyword: true, season: null, lang: "fr" }],
    ["frieren saison 2", { term: "frieren", keyword: false, season: 2, lang: "fr" }],
    ["frieren 2e saison", { term: "frieren", keyword: false, season: 2, lang: "fr" }],
    ["frieren épisode 5", { term: "frieren", keyword: false, season: null, lang: "fr" }],
    ["frieren vostfr", { term: "frieren", keyword: false, season: null, lang: "fr" }],
    ["frieren VF", { term: "frieren", keyword: false, season: null, lang: "fr" }],
    ["frieren en streaming", { term: "frieren", keyword: false, season: null, lang: "fr" }],
    ["où regarder frieren", { term: "frieren", keyword: false, season: null, lang: "fr" }],
    ["ou regarder frieren", { term: "frieren", keyword: false, season: null, lang: "fr" }],
    ["anime frieren saison 2 vostfr", { term: "frieren", keyword: true, season: 2, lang: "fr" }],
  ])("French: %s", (query, expected) => {
    expect(slot.trigger(query)).toBe(true);
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each(["manga frieren", "frieren manga", "frieren scan", "frieren tome 3", "lire frieren", "quel anime regarder", "comment dessiner un anime"])(
    "a manga or a question is not this card: %s",
    (query) => {
      expect(slot.trigger(query)).toBe(false);
    },
  );

  test.each([
    "weather tomorrow",
    "how old is charlie cox",
    "what is the best anime of 2023",
    "2+2",
    "https://anilist.co/anime/154587",
    "anilist.co",
    "i would like to watch a calm anime about elves tonight",
    "",
  ])("does not trigger on %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("summary strips markup, entities and source credits", () => {
    expect(summary(FRIEREN.description)).toBe(
      "The adventure is over but life goes on for an elf mage just beginning to learn what living is all about. Elf mage Frieren and her courageous fellow adventurers have defeated the Demon King & brought peace to the land.",
    );
    expect(summary(`${"A sentence that goes on. ".repeat(30)}`).length).toBeLessThanOrEqual(320);
  });

  test("studio names lose shouting but keep acronyms", () => {
    expect(studioName("MADHOUSE")).toBe("Madhouse");
    expect(studioName("MAPPA")).toBe("MAPPA");
    expect(studioName("WIT STUDIO")).toBe("WIT Studio");
    expect(studioName("CloverWorks")).toBe("CloverWorks");
  });
});

describe("trankil-anime rendering", () => {
  test("keyword query searches AniList and renders the card", async () => {
    const fetch = anilist(() => SEARCH);
    const out = await html("frieren anime", { fetch });
    expect(fetch.calls).toHaveLength(1);
    const body = JSON.parse(fetch.calls[0].init.body);
    expect(body.variables).toEqual({ search: "frieren" });
    expect(body.query).toContain("isAdult: false");
    expect(out).toContain('data-tk="anime"');
    expect(out).toContain("Frieren: Beyond Journey’s End");
    expect(out).toContain("TV · 2023 · Madhouse · 28 episodes");
    expect(out).toContain(">Adventure<");
    expect(out).toContain(">Drama<");
    expect(out).toContain(">Fantasy<");
    expect(out).not.toContain("Slice of life");
    expect(out).toContain("Demon King &amp; brought peace");
    expect(out).not.toContain("Crunchyroll");
    expect(out).toContain("Season 2 is out");
    expect(out).toContain("Frieren: Beyond Journey’s End Season 2");
    expect(out).toContain('href="https://anilist.co/anime/182255"');
    expect(out).toContain("See it");
    expect(out).toContain(`/api/proxy/image?url=${encodeURIComponent(FRIEREN.coverImage.large)}`);
    expect(out).toContain('<div class="tk-src"><span>AniList</span>');
    expect(out).toContain('<a href="https://anilist.co/anime/154587" target="_blank" rel="noopener noreferrer">Where to stream</a>');
  });

  test("a MyAnimeList result resolves by id for a bare title", async () => {
    const fetch = anilist((body) => (body.variables.mal === 52991 ? MEDIA(FRIEREN) : null));
    const results = [
      { url: "https://en.wikipedia.org/wiki/Frieren", title: "Frieren - Wikipedia", snippet: "", source: "" },
      { url: "https://myanimelist.net/anime/52991/Sousou_no_Frieren", title: "Sousou no Frieren", snippet: "", source: "" },
    ];
    const out = await html("sousou no frieren", { fetch, results });
    expect(fetch.calls).toHaveLength(1);
    expect(JSON.parse(fetch.calls[0].init.body).query).toContain("idMal: $mal");
    expect(out).toContain("Frieren: Beyond Journey’s End");
  });

  test("an AniList result resolves by id", async () => {
    const fetch = anilist((body) => (body.variables.id === 154587 ? MEDIA(FRIEREN) : null));
    const results = [{ url: "https://anilist.co/anime/154587/Sousou-no-Frieren/", title: "", snippet: "", source: "" }];
    const out = await html("frieren", { fetch, results });
    expect(out).toContain("Season 2 is out");
  });

  test("a bare query without anime results renders nothing and calls nothing", async () => {
    const fetch = anilist(() => SEARCH);
    const results = [{ url: "https://en.wikipedia.org/wiki/Frieren", title: "Frieren", snippet: "", source: "" }];
    expect(await html("frieren", { fetch, results })).toBe("");
    expect(await html("frieren", { fetch })).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });

  test("a title that does not match renders nothing", async () => {
    const fetch = anilist((body) => (body.variables.id ? MEDIA(FRIEREN) : SEARCH));
    const results = [{ url: "https://anilist.co/anime/154587", title: "", snippet: "", source: "" }];
    expect(await html("naruto", { fetch, results })).toBe("");
    expect(fetch.calls).toHaveLength(1);
    expect(await html("naruto anime", { fetch })).toBe("");
  });

  test("adult entries render nothing", async () => {
    const fetch = anilist(() => MEDIA({ ...FRIEREN, isAdult: true }));
    const results = [{ url: "https://anilist.co/anime/154587", title: "", snippet: "", source: "" }];
    expect(await html("frieren", { fetch, results })).toBe("");
  });

  test("upstream failures render nothing", async () => {
    const fetch = fakeFetch([[/anilist/, new Response("{}", { status: 500 })]]);
    expect(await html("frieren anime", { fetch })).toBe("");
    const errors = anilist(() => ({ errors: [{ message: "Too Many Requests", status: 429 }], data: null }));
    expect(await html("frieren anime", { fetch: errors })).toBe("");
  });

  test("an airing show announces its next episode", async () => {
    const airing = { ...FRIEREN, status: "RELEASING", nextAiringEpisode: { episode: 5, airingAt: Date.UTC(2027, 0, 9, 12) / 1000 } };
    const fetch = anilist(() => ({ data: { Page: { media: [airing] } } }));
    const out = await html("frieren anime", { fetch });
    expect(out).toContain("Episode 5 airs Sat, Jan 9");
    expect(out).toContain("Airing now");
  });

  test("a finished show without sequel says when it aired", async () => {
    const done = { ...FRIEREN, relations: { edges: [] } };
    const fetch = anilist(() => ({ data: { Page: { media: [done] } } }));
    const out = await html("frieren anime", { fetch });
    expect(out).toContain("Finished airing");
    expect(out).toContain("Aired from 2023 to 2024");
  });

  test("shows the owner's public AniList progress when a username is set", async () => {
    slot.configure({ anilistUser: "calm_viewer" });
    const fetch = anilist((body) => (body.variables.user ? { data: { MediaList: { status: "CURRENT", progress: 12 } } } : SEARCH));
    const out = await html("frieren anime", { fetch });
    expect(fetch.calls).toHaveLength(2);
    expect(JSON.parse(fetch.calls[1].init.body).variables).toEqual({ user: "calm_viewer", id: 154587 });
    expect(out).toContain("Tracked on your AniList · Watching, 12 of 28");
    expect(out).toContain('href="https://anilist.co/user/calm_viewer/animelist"');
    expect(out).toContain("Open list");
  });

  test("a private or missing list entry still renders the card", async () => {
    slot.configure({ anilistUser: "calm_viewer" });
    const fetch = fakeFetch([
      [/anilist/, (url, init) => (JSON.parse(init.body).variables.user ? new Response("{}", { status: 404 }) : SEARCH)],
    ]);
    const out = await html("frieren anime", { fetch });
    expect(out).toContain("Season 2 is out");
    expect(out).not.toContain("Tracked on your AniList");
  });

  test("ignores an invalid username", async () => {
    slot.configure({ anilistUser: "bad name/../x" });
    const fetch = anilist(() => SEARCH);
    await html("frieren anime", { fetch });
    expect(fetch.calls).toHaveLength(1);
  });

  test("caches AniList answers once initialised", async () => {
    slot.init(fakePluginContext());
    const fetch = anilist(() => SEARCH);
    await html("frieren anime", { fetch });
    await html("Frieren anime", { fetch });
    expect(fetch.calls).toHaveLength(1);
  });
});

describe("trankil-anime in French", () => {
  const original = slot.t;
  beforeEach(() => slot.init({}));
  afterEach(() => {
    slot.t = original;
  });

  test("a French query answers in French on an English page", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-anime", "fr") });
    const airing = { ...FRIEREN, status: "RELEASING", nextAiringEpisode: { episode: 5, airingAt: Date.UTC(2027, 0, 9, 12) / 1000 } };
    const fetch = anilist(() => ({ data: { Page: { media: [airing] } } }));
    const out = (await slot.execute("l’animé frieren", fakeContext({ fetch, locale: "en-US" }))).html;
    expect(out).toContain("Série TV · 2023 · Madhouse · 28 épisodes");
    expect(out).toContain(">Aventure<");
    expect(out).toContain(">Drame<");
    expect(out).toContain("Épisode 5 le sam. 9 janv.");
    expect(out).toContain("En cours de diffusion");
    expect(out).toContain(">Où regarder<");
    expect(out).toContain('<p class="tk-p" lang="en">The adventure is over');
    expect(out).not.toContain("{{ t:");
  });

  test("a neutral query keeps the page language", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-anime", "fr") });
    const fetch = anilist(() => SEARCH);
    const out = (await slot.execute("frieren anime", fakeContext({ fetch, locale: "en-US" }))).html;
    expect(out).toContain("TV · 2023 · Madhouse · 28 episodes");
    expect(out).toContain(">Where to stream<");
    expect(out).not.toContain('lang="en"');
  });

  test("a season number picks that season's entry", async () => {
    const second = {
      ...FRIEREN,
      id: 182255,
      title: { romaji: "Sousou no Frieren 2nd Season", english: "Frieren: Beyond Journey’s End Season 2", native: "葬送のフリーレン 第2期" },
      synonyms: [],
      episodes: 10,
      relations: { edges: [] },
    };
    const fetch = anilist(() => ({ data: { Page: { media: [FRIEREN, second, THIRD] } } }));
    const out = await html("anime frieren saison 2", { fetch });
    expect(out).toContain('data-id="182255"');
    const third = await html("frieren anime season 3", { fetch });
    expect(third).toContain('data-id="209939"');
    const first = await html("frieren anime", { fetch });
    expect(first).toContain('data-id="154587"');
  });

  test("a title starting with a French article answers in French", async () => {
    expect(parseQuery("l'attaque des titans")).toMatchObject({ term: "l'attaque des titans", lang: "fr" });
    expect(parseQuery("le voyage de chihiro anime")).toMatchObject({ term: "le voyage de chihiro", keyword: true, lang: "fr" });
    expect(parseQuery("frieren anime")).toMatchObject({ lang: "" });
  });

  test("a film gets no episode count", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-anime", "fr") });
    const film = { ...FRIEREN, format: "MOVIE", episodes: 1, title: { romaji: "Sen to Chihiro no Kamikakushi", english: "Spirited Away", native: "千と千尋の神隠し" }, synonyms: ["Le Voyage de Chihiro"], relations: { edges: [] } };
    const fetch = anilist(() => ({ data: { Page: { media: [film] } } }));
    const out = (await slot.execute("le voyage de chihiro anime", fakeContext({ fetch, locale: "en-US" }))).html;
    expect(out).toContain("Film · 2023 · Madhouse</p>");
    expect(out).not.toMatch(/1 (?:épisode|episode)/);
  });

  test("a French anime site in the results is evidence for a French bare title", async () => {
    const fetch = anilist(() => SEARCH);
    const results = [{ url: "https://www.nautiljon.com/animes/frieren.html", title: "Frieren", snippet: "", source: "" }];
    const out = await html("frieren vostfr", { fetch, results });
    expect(out).toContain('data-id="154587"');
    expect(JSON.parse(fetch.calls[0].init.body).variables).toEqual({ search: "frieren" });
  });
});

describe("trankil-anime: the anime_info tool for AI mode", () => {
  const SCORED = { ...FRIEREN, averageScore: 89 };
  const tool = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.anime_info;

  test("offers anime_info in the anime group, with no key to set", async () => {
    const { tools } = await aiToolsOf(slot, fakePluginContext());
    expect(Object.keys(tools)).toEqual(["anime_info"]);
    expect(tools.anime_info.group).toBe("anime");
    expect(tools.anime_info.available).toBeUndefined();
    expect(tools.anime_info.call({ title: "Frieren", season: 2 })).toBe('anilist.anime("Frieren", season: 2)');
  });

  test("reads the format, studio, episodes, status, sequel and score from AniList", async () => {
    const fetch = anilist(() => ({ data: { Page: { media: [SCORED, THIRD] } } }));
    const out = await (await tool(fetch)).run({ title: "Frieren" }, aiContext());
    expect(JSON.parse(fetch.calls[0].init.body).query).toContain("averageScore");
    expect(out.text).toBe(
      [
        "Frieren: Beyond Journey’s End (Sousou no Frieren; 葬送のフリーレン), TV anime from 2023 by Madhouse. AniList id 154587.",
        "Status: finished airing (2023-09-29 to 2024-03-22).",
        "Episodes: 28.",
        "Genres: Adventure, Drama, Fantasy, Slice of Life.",
        "AniList average score: 89/100.",
        "Sequel: Frieren: Beyond Journey’s End Season 2 (finished airing), https://anilist.co/anime/182255",
        "Summary: The adventure is over but life goes on for an elf mage just beginning to learn what living is all about. Elf mage Frieren and her courageous fellow adventurers have defeated the Demon King & brought peace to the land.",
        "AniList page: https://anilist.co/anime/154587",
      ].join("\n"),
    );
    expect(out.summary).toBe("Frieren: Beyond Journey’s End · TV · 28 episodes · Finished airing · 89/100 on AniList");
    expect(out.sources).toEqual([{ title: "Frieren: Beyond Journey’s End - AniList", url: "https://anilist.co/anime/154587", snippet: expect.stringContaining("The adventure is over"), name: "AniList" }]);
  });

  test("answers in French on a French conversation, with the next episode", async () => {
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-anime", "fr") });
    try {
      const airing = { ...SCORED, status: "RELEASING", nextAiringEpisode: { episode: 5, airingAt: Date.UTC(2027, 0, 9, 12) / 1000 } };
      const out = await (await tool(anilist(() => ({ data: { Page: { media: [airing] } } })))).run({ title: "Frieren" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(out.summary).toBe("Frieren: Beyond Journey’s End · Série TV · 28 épisodes · Épisode 5 le sam. 9 janv. · 89/100 sur AniList");
      expect(out.text).toContain("Status: airing now, episode 5 airs 2027-01-09 12:00 UTC.");
      const none = await (await tool(anilist(() => ({ data: { Page: { media: [] } } })))).run({ title: "Rien" }, aiContext({ locale: "fr-FR" }));
      expect(none.summary).toBe("Aucun animé « Rien » sur AniList");
    } finally {
      slot.t = saved;
    }
  });

  test("a season number picks that season's entry", async () => {
    const second = {
      ...FRIEREN,
      id: 182255,
      title: { romaji: "Sousou no Frieren 2nd Season", english: "Frieren: Beyond Journey’s End Season 2", native: "葬送のフリーレン 第2期" },
      synonyms: [],
      episodes: 10,
      relations: { edges: [{ relationType: "PREQUEL", node: { id: 154587, type: "ANIME", status: "FINISHED", siteUrl: "https://anilist.co/anime/154587", title: { english: "Frieren: Beyond Journey’s End" } } }] },
    };
    const out = await (await tool(anilist(() => ({ data: { Page: { media: [FRIEREN, second, THIRD] } } })))).run({ title: "Frieren", season: 2 }, aiContext());
    expect(out.text).toContain("AniList id 182255.");
    expect(out.text).toContain("This entry is season 2 of the series.");
    expect(out.text).toContain("Prequel: Frieren: Beyond Journey’s End (finished airing), https://anilist.co/anime/154587");
  });

  test("adds the owner's public list progress when a username is set", async () => {
    slot.configure({ anilistUser: "calm_viewer" });
    const fetch = anilist((body) => (body.variables.user ? { data: { MediaList: { status: "CURRENT", progress: 12 } } } : SEARCH));
    const out = await (await tool(fetch)).run({ title: "Frieren" }, aiContext());
    expect(out.text).toContain("On the instance owner's public AniList list: watching, 12 of 28 episodes seen.");
  });

  test("falls back to AniList's closest match when no title matches, and says so", async () => {
    const titans = { ...FRIEREN, id: 16498, title: { romaji: "Shingeki no Kyojin", english: "Attack on Titan", native: "進撃の巨人" }, synonyms: [], relations: { edges: [] } };
    const out = await (await tool(anilist(() => ({ data: { Page: { media: [titans] } } })))).run({ title: "L'Attaque des Titans" }, aiContext());
    expect(out.text.split("\n")[0]).toBe('AniList\'s closest match for "L\'Attaque des Titans":');
    expect(out.text).toContain("Attack on Titan (Shingeki no Kyojin; 進撃の巨人)");
  });

  test("says plainly when AniList has no such anime", async () => {
    const out = await (await tool(anilist(() => ({ data: { Page: { media: [] } } })))).run({ title: "Nothing Like It" }, aiContext());
    expect(out.text).toBe('AniList has no anime called "Nothing Like It".');
    expect(out.summary).toBe("No anime called “Nothing Like It” on AniList");
  });

  test("throws when AniList fails or answers an error", async () => {
    await expect((await tool(fakeFetch([[/anilist/, new Response("{}", { status: 500 })]]))).run({ title: "Frieren" }, aiContext())).rejects.toThrow("HTTP 500");
    const errors = anilist(() => ({ errors: [{ message: "Too Many Requests", status: 429 }], data: null }));
    await expect((await tool(errors)).run({ title: "Frieren" }, aiContext())).rejects.toThrow("AniList: Too Many Requests");
  });
});
