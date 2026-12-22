import { beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-movie");
const fr = await readLocale("trankil-movie", "fr");
const { parseQuery } = mod;

const SEARCH = {
  page: 1,
  results: [
    { id: 30000, title: "Stardust Memories", original_title: "Stardust Memories", release_date: "1980-09-26", vote_count: 420, popularity: 9 },
    { id: 2270, title: "Stardust", original_title: "Stardust", release_date: "2007-08-09", vote_count: 4205, popularity: 31.2 },
    { id: 40000, title: "Stardust", original_title: "Stardust", release_date: "2020-11-25", vote_count: 3, popularity: 2 },
  ],
};

const DETAILS = {
  id: 2270,
  title: "Stardust",
  original_title: "Stardust",
  release_date: "2007-08-09",
  runtime: 127,
  genres: [{ id: 14, name: "Fantasy" }, { id: 12, name: "Adventure" }, { id: 10749, name: "Romance" }],
  vote_average: 7.083,
  vote_count: 4205,
  overview: "A young man crosses the wall around his village to bring back a fallen star.",
  poster_path: "/7zbFmxy3DqKYL2M8Hop6uylp2Uy.jpg",
  credits: {
    cast: [
      { id: 17052, name: "Charlie Cox", character: "Tristan", profile_path: "/9sbq3vUvXkqGN3Iq2XZ7xO2lGzv.jpg" },
      { id: 6194, name: "Claire Danes", character: "Yvaine", profile_path: null },
      { id: 1160, name: "Michelle Pfeiffer", character: "Lamia" },
      { id: 380, name: "Robert De Niro", character: "Captain Shakespeare" },
      { id: 5472, name: "Mark Strong", character: "Septimus" },
    ],
    crew: [
      { job: "Director", name: "Matthew Vaughn" },
      { job: "Screenplay", name: "Jane Goldman" },
    ],
  },
  release_dates: {
    results: [
      { iso_3166_1: "FR", release_dates: [{ certification: "", type: 3 }] },
      { iso_3166_1: "US", release_dates: [{ certification: "PG-13", type: 3 }] },
    ],
  },
  videos: {
    results: [
      { site: "YouTube", key: "clip_123456", type: "Clip", official: true, iso_639_1: "en" },
      { site: "YouTube", key: "m3N4Ve0SD-k", type: "Trailer", official: true, iso_639_1: "en" },
    ],
  },
  "watch/providers": {
    results: {
      FR: {
        link: "https://www.themoviedb.org/movie/2270-stardust/watch?locale=FR",
        flatrate: [{ provider_id: 531, provider_name: "Paramount Plus" }],
        rent: [{ provider_id: 2, provider_name: "Apple TV" }],
        buy: [{ provider_id: 2, provider_name: "Apple TV" }],
      },
    },
  },
};

const FIND = { movie_results: [{ id: 2270, title: "Stardust" }], tv_results: [], tv_episode_results: [] };

const tmdbFetch = (overrides = []) =>
  fakeFetch([
    ...overrides,
    [/\/3\/search\/movie\?/, SEARCH],
    [/\/3\/find\/tt0486655\?/, FIND],
    [/\/3\/movie\/2270\?/, DETAILS],
  ]);

const render = async (query, { fetch = tmdbFetch(), locale = "en-US", results = [] } = {}) => {
  const out = await slot.execute(query, fakeContext({ fetch, locale, results }));
  return { html: resolveTemplates(out.html, bank), fetch };
};

beforeEach(() => {
  slot.configure({ apiKey: "test-key", region: "FR" });
});

describe("trankil-movie parsing", () => {
  test.each([
    ["stardust 2007", { term: "stardust", year: 2007, keyword: false }],
    ["Stardust (2007)", { term: "Stardust", year: 2007, keyword: false }],
    ["stardust movie", { term: "stardust", year: null, keyword: true }],
    ["stardust 2007 film", { term: "stardust", year: 2007, keyword: true }],
    ["stardust film 2007", { term: "stardust", year: 2007, keyword: true }],
    ["dune trailer", { term: "dune", year: null, keyword: true }],
    ["1917 movie", { term: "1917", year: null, keyword: true }],
    ["daredevil born again", { term: "daredevil born again", year: null, keyword: false }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toMatchObject({ ...expected, lang: null });
  });

  test.each([
    "how old is charlie cox",
    "what is the best movie of 2007",
    "weather tomorrow",
    "2+2",
    "1917",
    "https://www.imdb.com/title/tt0486655/",
    "best fantasy movies of the decade according to critics",
    "how long is the stardust movie",
    "",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-movie rendering", () => {
  test("an explicit movie query renders the board's card from TMDB", async () => {
    const { html, fetch } = await render("stardust movie");
    expect(fetch.calls.map((c) => new URL(c.url).pathname)).toEqual(["/3/search/movie", "/3/movie/2270"]);
    const details = new URL(fetch.calls[1].url);
    expect(details.searchParams.get("append_to_response")).toBe("credits,release_dates,videos,watch/providers");
    expect(details.searchParams.get("api_key")).toBe("test-key");
    expect(html).toContain('data-tk="movie"');
    expect(html).toContain('<h2 class="tk-h">Stardust</h2>');
    expect(html).toContain("2007 · Fantasy, adventure · 2 h 7 min · PG-13");
    expect(html).toContain('aria-label="User score 71 percent"');
    expect(html).toContain(">71</text>");
    expect(html).toContain("TMDB user score");
    expect(html).toContain("Directed by Matthew Vaughn");
    expect(html).toContain("A young man crosses the wall");
    for (const name of ["Charlie Cox", "Claire Danes", "Michelle Pfeiffer", "Robert De Niro"]) expect(html).toContain(`<b>${name}</b>`);
    expect(html).not.toContain("Mark Strong");
    expect(html).toContain('href="?q=Charlie%20Cox"');
    expect(html).toContain("Where to watch");
    expect(html).toContain(">Paramount Plus</a>");
    expect(html).toContain(">Rent · Apple TV</a>");
    expect(html).not.toContain("Buy · Apple TV");
    expect(html).toContain("JustWatch FR");
    expect(html).toContain('href="https://www.youtube.com/watch?v=m3N4Ve0SD-k"');
    expect(html).toContain("Watch trailer");
    expect(html).toContain(`/api/proxy/image?url=${encodeURIComponent("https://image.tmdb.org/t/p/w342/7zbFmxy3DqKYL2M8Hop6uylp2Uy.jpg")}`);
    expect(html).toContain('href="https://www.themoviedb.org/movie/2270"');
    expect(html).not.toContain("Seedy");
    expect(html).not.toMatch(/src="https?:/);
  });

  test("a bare title renders when a top result points to the film on IMDb", async () => {
    const results = [{ url: "https://en.wikipedia.org/wiki/Stardust" }, { url: "https://www.imdb.com/title/tt0486655/" }];
    const { html, fetch } = await render("stardust 2007", { results });
    expect(fetch.calls.map((c) => new URL(c.url).pathname)).toEqual(["/3/find/tt0486655", "/3/movie/2270"]);
    expect(html).toContain('<h2 class="tk-h">Stardust</h2>');
  });

  test("a Wikipedia film page leads to a title search filtered by year", async () => {
    const results = [{ url: "https://en.wikipedia.org/wiki/Stardust_(2007_film)" }];
    const { html, fetch } = await render("stardust 2007", { results });
    expect(new URL(fetch.calls[0].url).searchParams.get("primary_release_year")).toBe("2007");
    expect(html).toContain("Directed by Matthew Vaughn");
  });

  test("a bare query without evidence renders nothing and sends nothing", async () => {
    const { html, fetch } = await render("stardust 2007", { results: [{ url: "https://en.wikipedia.org/wiki/Stardust" }] });
    expect(html).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });

  test("a show in the results is left to the show widget", async () => {
    const results = [{ url: "https://www.themoviedb.org/tv/202555-daredevil-born-again" }];
    const { html, fetch } = await render("daredevil born again", { results });
    expect(html).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });

  test("evidence whose title or year does not match renders nothing", async () => {
    const results = [{ url: "https://www.imdb.com/title/tt0486655/" }];
    expect((await render("charlie cox", { results })).html).toBe("");
    expect((await render("stardust 1980", { results })).html).toBe("");
  });

  test("obscure keyword matches stay hidden", async () => {
    const fetch = tmdbFetch([[/\/3\/search\/movie\?/, { results: [SEARCH.results[2]] }]]);
    expect((await render("stardust film", { fetch })).html).toBe("");
  });

  test("falls back to the English overview when the visitor's language has none", async () => {
    const fetch = tmdbFetch([
      [/\/3\/movie\/2270\?.*language=en-US/, { id: 2270, overview: "English overview." }],
      [/\/3\/movie\/2270\?.*language=fr-FR/, { ...DETAILS, overview: "" }],
    ]);
    const { html } = await render("stardust film", { fetch, locale: "fr-FR" });
    expect(html).toContain("English overview.");
    expect(fetch.calls.some((c) => new URL(c.url).searchParams.get("language") === "fr-FR")).toBe(true);
  });

  test("a v4 read access token is sent as a bearer header", async () => {
    slot.configure({ apiKey: "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJ4In0.c2lnbmF0dXJl" });
    const { html, fetch } = await render("stardust movie");
    expect(html).toContain("Stardust");
    expect(fetch.calls[0].init.headers.Authorization).toBe("Bearer eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJ4In0.c2lnbmF0dXJl");
    expect(new URL(fetch.calls[0].url).searchParams.has("api_key")).toBe(false);
  });

  test("renders nothing without an API key", async () => {
    slot.configure({});
    const { html, fetch } = await render("stardust movie");
    expect(html).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });

  test("renders nothing when TMDB fails", async () => {
    const fetch = fakeFetch([[/themoviedb/, new Response("{}", { status: 401 })]]);
    expect((await render("stardust movie", { fetch })).html).toBe("");
  });

  test("caches the card by TMDB id", async () => {
    slot.init(fakePluginContext());
    const results = [{ url: "https://www.imdb.com/title/tt0486655/" }];
    await render("stardust", { results });
    const { html, fetch } = await render("stardust", { results });
    expect(html).toContain("Stardust");
    expect(fetch.calls).toHaveLength(0);
    slot.init({});
  });
});

describe("trankil-movie in French", () => {
  const french = async (query, { fetch = tmdbFetch(), results = [] } = {}) => {
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const out = await slot.execute(query, fakeContext({ fetch, locale: "en-US", results }));
      return { html: out.html, fetch };
    } finally {
      slot.t = saved;
    }
  };
  const languages = (fetch) => fetch.calls.map((c) => new URL(c.url).searchParams.get("language"));
  const NO_TV = [/\/3\/search\/tv\?/, { results: [] }];

  test.each([
    ["film dune", { term: "dune", keyword: true, intent: null }],
    ["Film Dune", { term: "Dune", keyword: true, intent: null }],
    ["le film amélie", { term: "amélie", keyword: true, intent: null }],
    ["dune le film", { term: "dune", keyword: true, intent: null }],
    ["dune partie 2 film", { term: "dune partie 2", keyword: true, intent: null }],
    ["film dune de 2021", { term: "dune", year: 2021, keyword: true }],
    ["bande-annonce dune", { term: "dune", intent: "trailer", generic: false }],
    ["Bande annonce de Dune", { term: "Dune", intent: "trailer" }],
    ["bande-annonce du film l’odyssée", { term: "l’odyssée", intent: "trailer" }],
    ["dune bande annonce vf", { term: "dune", intent: "trailer" }],
    ["casting de dune", { term: "dune", intent: "cast", generic: true }],
    ["casting dune", { term: "dune", intent: "cast" }],
    ["dune casting", { term: "dune", intent: "cast" }],
    ["qui joue dans dune", { term: "dune", intent: "cast" }],
    ["qui joue dans le film dune ?", { term: "dune", intent: "cast" }],
    ["qui sont les acteurs de dune", { term: "dune", intent: "cast" }],
    ["acteurs de the rookie", { term: "the rookie", intent: "cast" }],
    ["les acteurs du seigneur des anneaux", { term: "seigneur des anneaux", intent: "cast" }],
    ["dune 2 sortie", { term: "dune 2", intent: "release" }],
    ["dune 2 date de sortie", { term: "dune 2", intent: "release" }],
    ["date de sortie de dune 3", { term: "dune 3", intent: "release" }],
    ["quand sort dune 3", { term: "dune 3", intent: "release" }],
    ["dune 3 au cinéma", { term: "dune 3", intent: "release", generic: false }],
    ["où regarder dune", { term: "dune", intent: "watch" }],
    ["ou regarder le film dune ?", { term: "dune", intent: "watch" }],
    ["dune en streaming", { term: "dune", intent: "watch" }],
    ["dune résumé", { term: "dune", intent: "summary" }],
    ["résumé de dune", { term: "dune", intent: "summary" }],
    ["resume du film dune", { term: "dune", intent: "summary" }],
  ])("parses %s", (query, expected) => {
    expect(parseQuery(query)).toMatchObject({ ...expected, lang: "fr" });
  });

  test.each([
    ["dune cast", { intent: "cast" }],
    ["cast of dune", { intent: "cast" }],
    ["where to watch dune", { intent: "watch" }],
    ["dune release date", { intent: "release" }],
    ["dune film", { intent: null }],
  ])("%s is not French wording", (query, expected) => {
    expect(parseQuery(query)).toMatchObject({ term: "dune", ...expected, lang: null });
  });

  test.each(["qui joue ce soir", "qui a gagné le match", "combien de films a fait spielberg", "quel film regarder ce soir"])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test.each(["sortie de secours", "temps de cuisson", "dune resume", "lever de rideau", "date de naissance"])("%s carries no movie wording", (query) => {
    expect(parseQuery(query)?.keyword ?? false).toBe(false);
  });

  test("a French query on an English page asks TMDB in French for France and labels the card in French", async () => {
    const { html, fetch } = await french("film stardust");
    expect(languages(fetch)).toEqual(["fr-FR", "fr-FR"]);
    expect(new URL(fetch.calls[1].url).searchParams.get("include_video_language")).toBe("fr,en,null");
    expect(html).toContain("Réalisé par Matthew Vaughn");
    expect(html).toContain("Note des spectateurs TMDB");
    expect(html).toContain('aria-label="Note des spectateurs : 71 sur 100"');
    expect(html).toContain("2007 · Fantasy, adventure · 2 h 7 min · PG-13");
    expect(html).toContain("Où regarder");
    expect(html).toContain(">Location · Apple TV</a>");
    expect(html).toContain("JustWatch FR");
    expect(html).toContain("Voir la bande-annonce");
    expect(html).not.toContain("{{ t:");
  });

  test("the same title without French wording keeps the page language", async () => {
    const { html, fetch } = await french("stardust movie");
    expect(languages(fetch)).toEqual(["en-US", "en-US"]);
    expect(html).toContain("Directed by Matthew Vaughn");
  });

  test("a cast question lists more of the cast once no series is more popular", async () => {
    const { html, fetch } = await french("qui joue dans stardust", { fetch: tmdbFetch([NO_TV]) });
    expect(fetch.calls.map((c) => new URL(c.url).pathname)).toEqual(["/3/search/movie", "/3/search/tv", "/3/movie/2270"]);
    expect(html).toContain("<b>Mark Strong</b>");
    expect(html).toContain("Réalisé par");
  });

  test("a cast question is left to the show widget when a series of that exact name is more popular", async () => {
    const tv = [/\/3\/search\/tv\?/, { results: [{ id: 9, name: "Stardust", original_name: "Stardust", vote_count: 400, popularity: 80 }] }];
    expect((await french("acteurs de stardust", { fetch: tmdbFetch([tv]) })).html).toBe("");
    const weak = [/\/3\/search\/tv\?/, { results: [{ id: 9, name: "Stardust", original_name: "Stardust", vote_count: 400, popularity: 3 }] }];
    expect((await french("acteurs de stardust", { fetch: tmdbFetch([weak]) })).html).toContain("Stardust");
  });

  test("a cast question with a series in the results stays out", async () => {
    const results = [{ url: "https://www.themoviedb.org/tv/202555-daredevil-born-again" }];
    const { html, fetch } = await french("casting de daredevil born again", { results });
    expect(html).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });

  test("a generic question needs the exact title", async () => {
    const fetch = tmdbFetch([NO_TV, [/\/3\/search\/movie\?/, { results: [SEARCH.results[0]] }]]);
    expect((await french("casting de stardust", { fetch })).html).toBe("");
  });

  test("a release question shows the French release date", async () => {
    const details = {
      ...DETAILS,
      release_dates: { results: [{ iso_3166_1: "FR", release_dates: [{ certification: "", type: 3, release_date: "2007-10-24T00:00:00.000Z" }] }] },
    };
    const { html } = await french("date de sortie de stardust", { fetch: tmdbFetch([NO_TV, [/\/3\/movie\/2270\?/, details]]) });
    expect(html).toContain("Sorti le 24 octobre 2007");
  });

  test("a where-to-watch question says when nothing streams in France", async () => {
    const details = { ...DETAILS, "watch/providers": { results: {} } };
    const { html } = await french("où regarder stardust", { fetch: tmdbFetch([NO_TV, [/\/3\/movie\/2270\?/, details]]) });
    expect(html).toContain("Où regarder");
    expect(html).toContain("Pas disponible en streaming pour le moment (France)");
  });

  test("a French overview falls back to English, marked as such", async () => {
    const fetch = tmdbFetch([
      [/\/3\/movie\/2270\?.*language=en-US/, { id: 2270, overview: "English overview." }],
      [/\/3\/movie\/2270\?.*language=fr-FR/, { ...DETAILS, overview: "" }],
    ]);
    const { html } = await french("le film stardust", { fetch });
    expect(html).toContain('<p class="tk-p" lang="en">English overview.</p>');
  });

  test("a French title on an English page is found in French and answered in French", async () => {
    const lion = { id: 8587, title: "Le Roi lion", original_title: "The Lion King", release_date: "1994-06-23", vote_count: 18000, popularity: 30 };
    const fetch = tmdbFetch([
      [/\/3\/search\/movie\?.*language=en-US/, { results: [{ ...lion, title: "The Lion King" }] }],
      [/\/3\/search\/movie\?.*language=fr-FR/, { results: [lion] }],
      [/\/3\/movie\/8587\?/, { ...DETAILS, id: 8587, title: "Le Roi lion", original_title: "The Lion King", release_date: "1994-06-23" }],
    ]);
    const { html } = await french("le roi lion film", { fetch });
    expect(languages(fetch)).toEqual(["en-US", "fr-FR", "fr-FR"]);
    expect(html).toContain('<h2 class="tk-h">Le Roi lion</h2>');
    expect(html).toContain("Réalisé par");
  });

  test("an English title on a French page is found in English", async () => {
    const spirited = { id: 129, title: "Spirited Away", original_title: "千と千尋の神隠し", release_date: "2001-07-20", vote_count: 17000, popularity: 20 };
    const fetch = tmdbFetch([
      [/\/3\/search\/movie\?.*language=fr-FR/, { results: [{ ...spirited, title: "Le Voyage de Chihiro" }] }],
      [/\/3\/search\/movie\?.*language=en-US/, { results: [spirited] }],
      [/\/3\/movie\/129\?/, { ...DETAILS, id: 129, title: "Spirited Away", original_title: "千と千尋の神隠し", release_date: "2001-07-20" }],
    ]);
    const { html } = await render("spirited away movie", { fetch, locale: "fr-FR" });
    expect(fetch.calls.map((c) => new URL(c.url).searchParams.get("language"))).toEqual(["fr-FR", "en-US", "en-US"]);
    expect(html).toContain('<h2 class="tk-h">Spirited Away</h2>');
  });

  test("a bare French title with an IMDb result is checked against the French title too", async () => {
    const results = [{ url: "https://www.imdb.com/title/tt0486655/" }];
    const fetch = tmdbFetch([
      [/\/3\/movie\/2270\?.*language=en-US/, { ...DETAILS, title: "The Star", original_title: "The Star" }],
      [/\/3\/movie\/2270\?.*language=fr-FR/, { ...DETAILS, title: "L'Étoile", original_title: "The Star" }],
    ]);
    const { html } = await french("l'étoile", { fetch, results });
    expect(html).toContain("<h2 class=\"tk-h\">L&#39;Étoile</h2>");
    expect(html).toContain("Réalisé par");
  });

  test("a bare query with a film page in the results needs the exact title, not a longer one", async () => {
    const results = [{ url: "https://en.wikipedia.org/wiki/Varanasi_(film)" }];
    const fetch = tmdbFetch([[/\/3\/search\/movie\?/, { results: [{ id: 2270, title: "Stardust Memories", original_title: "Stardust Memories", release_date: "1980-09-26", vote_count: 420, popularity: 9 }] }]]);
    expect((await render("stardust", { fetch, results })).html).toBe("");
    expect((await render("stardust", { results })).html).toContain("Stardust");
  });

  test.each(["film", "films", "movie", "le film", "série", "bande annonce", "netflix"])("a generic word alone (%s) is not a title", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test.each([
    ["how to train your dragon movie", "how to train your dragon"],
    ["quand harry rencontre sally film", "quand harry rencontre sally"],
    ["le seigneur des anneaux la communauté de l'anneau film", "le seigneur des anneaux la communauté de l'anneau"],
  ])("a named film may be long or start with a question word: %s", (query, term) => {
    expect(parseQuery(query)).toMatchObject({ term, keyword: true });
  });

  test("a French part number is retried as a digit when TMDB finds nothing", async () => {
    const part = { results: [{ id: 2270, title: "Stardust : Deuxième partie", original_title: "Stardust: Part Two", release_date: "2007-08-09", vote_count: 900, popularity: 9 }] };
    const fetch = tmdbFetch([
      [/\/3\/search\/movie\?.*query=stardust\+partie/, { results: [] }],
      [/\/3\/search\/movie\?.*query=stardust\+2/, part],
      [/\/3\/movie\/2270\?/, { ...DETAILS, title: "Stardust : Deuxième partie", original_title: "Stardust: Part Two" }],
    ]);
    const { html } = await french("stardust partie 2 film", { fetch });
    expect(fetch.calls.map((c) => new URL(c.url).searchParams.get("query")).filter(Boolean)).toEqual(["stardust partie 2", "stardust 2"]);
    expect(html).toContain("Stardust : Deuxième partie");
  });
});

describe("trankil-movie: tools for AI mode", () => {
  const MULTI = {
    results: [
      { id: 287, media_type: "person", name: "Dune Fan" },
      { id: 438631, media_type: "movie", title: "Dune", release_date: "2021-09-15", poster_path: "/d5NXSklXo0qyIYkgV94XAgMIckC.jpg" },
      { id: 841, media_type: "movie", title: "Dune", release_date: "1984-12-14", poster_path: "/a3nDwAnKAl0jsSmsGaen2fsbYL0.jpg" },
      { id: 90228, media_type: "tv", name: "Dune: Prophecy", first_air_date: "2024-11-17", poster_path: null },
    ],
  };
  const tools = async (fetch = tmdbFetch()) => aiToolsOf(slot, fakePluginContext({ fetch }));
  const inFrench = async (run) => {
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      return await run();
    } finally {
      slot.t = saved;
    }
  };

  test("offers film_info in tmdb, film_watch in watch, and the tmdb.find service", async () => {
    const { tools: found, services } = await tools();
    expect(Object.keys(found)).toEqual(["film_info", "film_watch"]);
    expect(found.film_info.group).toBe("tmdb");
    expect(found.film_watch.group).toBe("watch");
    expect(typeof services["tmdb.find"]).toBe("function");
    expect(found.film_info.call({ title: "Stardust", year: 2007 })).toBe('tmdb.movie("Stardust", 2007)');
    expect(found.film_watch.call({ title: "Stardust", country: "us" })).toBe('tmdb.watch_providers("Stardust", US)');
  });

  test("film_info reads the film from TMDB, with its page as the source", async () => {
    const fetch = tmdbFetch();
    const { tools: found } = await tools(fetch);
    const out = await found.film_info.run({ title: "Stardust", year: 2007 }, aiContext());
    expect(new URL(fetch.calls[0].url).searchParams.get("primary_release_year")).toBe("2007");
    expect(out.text).toContain("Stardust (2007), film, TMDB id 2270.");
    expect(out.text).toContain("Runtime: 127 minutes.");
    expect(out.text).toContain("Genres: Fantasy, Adventure, Romance.");
    expect(out.text).toContain("Directed by Matthew Vaughn.");
    expect(out.text).toContain("Charlie Cox (Tristan), Claire Danes (Yvaine)");
    expect(out.text).toContain("Mark Strong (Septimus)");
    expect(out.text).toContain("TMDB user score: 71/100 from 4205 votes.");
    expect(out.text).toContain("Trailer: https://www.youtube.com/watch?v=m3N4Ve0SD-k");
    expect(out.text).toContain("Overview: A young man crosses the wall");
    expect(out.summary).toBe("Stardust (2007) · 2 h 7 min · Directed by Matthew Vaughn");
    expect(out.sources).toEqual([
      { title: "Stardust (2007) - TMDB", url: "https://www.themoviedb.org/movie/2270", snippet: DETAILS.overview, name: "TMDB" },
    ]);
  });

  test("film_info answers in French on a French conversation, matching an English title too", async () => {
    const fetch = tmdbFetch([
      [/\/3\/search\/movie\?.*language=fr-FR/, { results: [] }],
      [/\/3\/movie\/2270\?.*language=fr-FR/, { ...DETAILS, title: "Stardust, le mystère de l'étoile" }],
    ]);
    const { tools: found } = await tools(fetch);
    const out = await inFrench(() => found.film_info.run({ title: "Stardust" }, aiContext({ locale: "fr-FR", lang: "fr" })));
    expect(fetch.calls.map((c) => new URL(c.url).searchParams.get("language"))).toEqual(["fr-FR", "en-US", "fr-FR"]);
    expect(out.summary).toBe("Stardust, le mystère de l'étoile (2007) · 2 h 7 min · Réalisé par Matthew Vaughn");
    expect(out.text).toContain("Stardust, le mystère de l'étoile (2007), film");
    expect(out.text).toContain("Original title: Stardust.");
  });

  test("film_info says plainly when TMDB has no such film", async () => {
    const fetch = tmdbFetch([[/\/3\/search\/movie\?/, { results: [] }]]);
    const { tools: found } = await tools(fetch);
    const out = await found.film_info.run({ title: "Nothing Like It", year: 1999 }, aiContext());
    expect(out.text).toBe('TMDB has no film called "Nothing Like It" from around 1999.');
    expect(out.summary).toBe("No film called “Nothing Like It” on TMDB");
    expect(out.sources).toBeUndefined();
    const french = await inFrench(() => found.film_info.run({ title: "Rien" }, aiContext({ locale: "fr-FR", lang: "fr" })));
    expect(french.summary).toBe("Aucun film « Rien » sur TMDB");
  });

  test("the tools throw when TMDB fails, and hide without a key", async () => {
    const { tools: found } = await tools(fakeFetch([[/themoviedb/, new Response("{}", { status: 401 })]]));
    await expect(found.film_info.run({ title: "Stardust" }, aiContext())).rejects.toThrow("HTTP 401");
    await expect(found.film_watch.run({ title: "Stardust" }, aiContext())).rejects.toThrow("HTTP 401");
    expect(found.film_info.available({ authenticated: false })).toBe(true);
    slot.configure({});
    expect(found.film_info.available({ authenticated: true })).toBe(false);
    expect(found.film_watch.available({ authenticated: true })).toBe(false);
    await expect(found.film_info.run({ title: "Stardust" }, aiContext())).rejects.toThrow("TMDB API key");
  });

  test("film_watch lists every offer in the configured country, JustWatch's page as the source", async () => {
    const { tools: found } = await tools();
    const out = await found.film_watch.run({ title: "Stardust", year: 2007 }, aiContext());
    expect(out.text).toBe(
      [
        "Where to watch Stardust (2007) in FR (TMDB, data from JustWatch):",
        "Streaming with a subscription: Paramount Plus",
        "Rent: Apple TV",
        "Watch page: https://www.themoviedb.org/movie/2270-stardust/watch?locale=FR",
      ].join("\n"),
    );
    expect(out.summary).toBe("Stardust · France: Paramount Plus, Rent · Apple TV");
    expect(out.sources[0]).toMatchObject({ url: "https://www.themoviedb.org/movie/2270-stardust/watch?locale=FR", name: "JustWatch" });
    const french = await inFrench(() => found.film_watch.run({ title: "Stardust" }, aiContext({ locale: "fr-FR", lang: "fr" })));
    expect(french.summary).toBe("Stardust · France : Paramount Plus, Location · Apple TV");
  });

  test("film_watch asks for another country when given, and says when nothing is offered there", async () => {
    const fetch = tmdbFetch();
    const { tools: found } = await tools(fetch);
    const out = await found.film_watch.run({ title: "Stardust", country: "us" }, aiContext());
    expect(out.text).toBe("TMDB lists no streaming, rental or purchase offer for Stardust (2007) in US right now.");
    expect(out.summary).toBe("Stardust · Not available to stream in United States right now");
    expect(out.sources[0].url).toBe("https://www.themoviedb.org/movie/2270");
    slot.configure({ apiKey: "test-key" });
    const derived = await found.film_watch.run({ title: "Stardust" }, aiContext({ locale: "fr-FR", lang: "fr" }));
    expect(derived.text).toContain("in FR");
  });

  test("tmdb.find gives AI mode's cards a TMDB id, a proxied poster and the page", async () => {
    const fetch = fakeFetch([[/\/3\/search\/multi\?/, MULTI]]);
    const { services } = await tools(fetch);
    const find = services["tmdb.find"];
    expect(await find({ title: "Dune" }, { locale: "fr-FR" })).toEqual({
      kind: "movie",
      id: 438631,
      year: 2021,
      poster: `/api/proxy/image?url=${encodeURIComponent("https://image.tmdb.org/t/p/w92/d5NXSklXo0qyIYkgV94XAgMIckC.jpg")}&sig=test`,
      href: "https://www.themoviedb.org/movie/438631",
    });
    expect(new URL(fetch.calls[0].url).searchParams.get("language")).toBe("fr-FR");
    expect((await find({ title: "Dune", year: 1984 }, {})).id).toBe(841);
    expect(await find({ title: "Dune: Prophecy", year: 2024 }, {})).toMatchObject({ kind: "tv", id: 90228, poster: "", href: "https://www.themoviedb.org/tv/90228" });
    expect(await find({ title: "Dune", year: 1950 }, {})).toBeNull();
  });

  test("tmdb.find returns null without a key, without a title or when TMDB fails, and never throws", async () => {
    const { services } = await tools(fakeFetch([[/themoviedb/, new Response("{}", { status: 500 })]]));
    const find = services["tmdb.find"];
    expect(await find({ title: "Dune" }, {})).toBeNull();
    expect(await find(null, null)).toBeNull();
    expect(await find({}, undefined)).toBeNull();
    slot.configure({});
    const calls = fakeFetch([[/\/3\/search\/multi\?/, MULTI]]);
    const { services: keyless } = await tools(calls);
    expect(await keyless["tmdb.find"]({ title: "Dune" }, {})).toBeNull();
    expect(calls.calls).toHaveLength(0);
  });

  test("tmdb.find leaves the poster out when the instance cannot sign image URLs", async () => {
    const { services } = await aiToolsOf(slot, { ...fakePluginContext({ fetch: fakeFetch([[/\/3\/search\/multi\?/, MULTI]]) }), signProxyUrl: undefined });
    expect((await services["tmdb.find"]({ title: "Dune" }, {})).poster).toBe("");
  });
});
