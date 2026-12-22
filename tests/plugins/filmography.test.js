import { beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-filmography");
const fr = await readLocale("trankil-filmography", "fr");
const { parseQuery } = mod;

const PEOPLE = {
  results: [
    { id: 99, name: "Charlie Coxon", known_for_department: "Acting", popularity: 1 },
    { id: 17052, name: "Charlie Cox", known_for_department: "Acting", popularity: 30 },
  ],
};

const CREDITS = {
  cast: [
    { media_type: "movie", id: 4, title: "Casanova", release_date: "2005-09-03", character: "Giovanni Bruni", poster_path: null, vote_count: 400 },
    { media_type: "tv", id: 202555, name: "Daredevil: Born Again", first_air_date: "2025-03-04", character: "Matt Murdock / Daredevil", poster_path: "/dd.jpg", genre_ids: [80], vote_count: 900 },
    { media_type: "tv", id: 202555, name: "Daredevil: Born Again", first_air_date: "2025-03-04", character: "Matt Murdock", poster_path: "/dd.jpg", vote_count: 900 },
    { media_type: "movie", id: 2270, title: "Stardust", release_date: "2007-08-09", character: "Tristan Thorn", poster_path: "/stardust.jpg", vote_count: 4205 },
    { media_type: "movie", id: 634649, title: "Spider-Man: No Way Home", release_date: "2021-12-15", character: "Matt Murdock (uncredited)", poster_path: "/nwh.jpg", vote_count: 20000 },
    { media_type: "tv", id: 1220, name: "The Graham Norton Show", first_air_date: "2007-02-22", character: "Self - Guest", genre_ids: [10767], vote_count: 300 },
    { media_type: "movie", id: 2, title: "Obscure Short", release_date: "2003-01-01", character: "Boy", poster_path: null, vote_count: 0 },
    { media_type: "movie", id: 3, title: "Untitled Project", release_date: "", character: "Lead", vote_count: 0 },
  ],
  crew: [{ media_type: "movie", id: 5, title: "Some Film", release_date: "2010-01-01", department: "Production", job: "Producer", poster_path: "/x.jpg" }],
};

const DIRECTOR = {
  results: [{ id: 45400, name: "Greta Gerwig", known_for_department: "Directing", popularity: 12 }],
};

const DIRECTOR_CREDITS = {
  cast: [{ media_type: "movie", id: 7, title: "Frances Ha", release_date: "2012-09-01", character: "Frances", poster_path: "/fh.jpg", vote_count: 2000 }],
  crew: [
    { media_type: "movie", id: 346648, title: "Barbie", release_date: "2023-07-19", department: "Directing", job: "Director", poster_path: "/b.jpg", vote_count: 9000 },
    { media_type: "movie", id: 346648, title: "Barbie", release_date: "2023-07-19", department: "Writing", job: "Screenplay", poster_path: "/b.jpg", vote_count: 9000 },
    { media_type: "movie", id: 391713, title: "Lady Bird", release_date: "2017-09-08", department: "Directing", job: "Director", poster_path: "/lb.jpg", vote_count: 9000 },
    { media_type: "movie", id: 8, title: "Second Unit", release_date: "2015-01-01", department: "Directing", job: "Assistant Director", poster_path: "/su.jpg", vote_count: 90 },
  ],
};

const tmdbFetch = (overrides = []) =>
  fakeFetch([
    ...overrides,
    [/\/3\/search\/person\?.*query=charlie\+cox/i, PEOPLE],
    [/\/3\/person\/17052\/combined_credits\?/, CREDITS],
    [/\/3\/search\/person\?.*query=greta\+gerwig/i, DIRECTOR],
    [/\/3\/person\/45400\/combined_credits\?/, DIRECTOR_CREDITS],
  ]);

const render = async (query, { fetch = tmdbFetch(), locale = "en-US" } = {}) => {
  const out = await slot.execute(query, fakeContext({ fetch, locale }));
  return { html: resolveTemplates(out.html, bank), fetch };
};

beforeEach(() => {
  slot.configure({ apiKey: "test-key" });
  slot.init({});
});

describe("trankil-filmography parsing", () => {
  test.each([
    ["movies with charlie cox", { name: "charlie cox", role: "cast", filter: "all" }],
    ["Charlie Cox movies", { name: "Charlie Cox", role: "auto", filter: "all" }],
    ["charlie cox filmography", { name: "charlie cox", role: "auto", filter: "all" }],
    ["zendaya filmography", { name: "zendaya", role: "auto", filter: "all" }],
    ["filmographie de charlie cox", { name: "charlie cox", role: "auto", filter: "all" }],
    ["films avec charlie cox", { name: "charlie cox", role: "cast", filter: "all" }],
    ["séries avec charlie cox", { name: "charlie cox", role: "cast", filter: "tv" }],
    ["charlie cox tv shows", { name: "charlie cox", role: "auto", filter: "tv" }],
    ["tom hanks movies and shows", { name: "tom hanks", role: "auto", filter: "all" }],
    ["movies directed by greta gerwig", { name: "greta gerwig", role: "crew", filter: "all" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toMatchObject(expected);
  });

  test.each([
    "horror movies",
    "best horror movies",
    "new movies",
    "netflix shows",
    "films d'horreur",
    "films de 2024",
    "movies with a twist",
    "films dennis",
    "stardust movie",
    "charlie cox",
    "weather tomorrow",
    "",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-filmography rendering", () => {
  test("renders the credits row newest first, without talk shows or duplicates", async () => {
    const { html, fetch } = await render("movies with charlie cox");
    expect(fetch.calls.map((c) => new URL(c.url).pathname)).toEqual(["/3/search/person", "/3/person/17052/combined_credits"]);
    expect(html).toContain('data-tk="filmography"');
    expect(html).toContain('<h2 class="tk-h">Charlie Cox · Movies &amp; shows</h2>');
    expect(html).toContain("Newest first · from TMDB");
    const titles = [...html.matchAll(/<span class="tk-fm-t">([^<]+)<\/span>/g)].map((m) => m[1]);
    expect(titles).toEqual(["Daredevil: Born Again", "Spider-Man: No Way Home", "Stardust", "Casanova"]);
    expect(html).toContain("Show · Matt Murdock / Daredevil");
    expect(html).toContain("Movie · Matt Murdock</span>");
    expect(html).toContain('<span class="tk-fm-year">2007</span>');
    expect(html).toContain(">All</button>");
    expect(html).toContain('aria-pressed="true" data-filter="all"');
    expect(html).toContain(">Movies</button>");
    expect(html).toContain(">Shows</button>");
    expect(html).not.toContain(" hidden");
    expect(html).toContain(">4 credits</span>");
    expect(html).toContain('data-other="{count} credits"');
    expect(html).toContain('href="https://www.themoviedb.org/person/17052"');
    expect(html).toContain("See all credits");
    expect(html).toContain('href="?q=Stardust%20(2007)"');
    expect(html).toContain(`/api/proxy/image?url=${encodeURIComponent("https://image.tmdb.org/t/p/w342/stardust.jpg")}`);
    expect(html).not.toContain("Graham Norton");
    expect(html).not.toContain("Obscure Short");
    expect(html).not.toContain("Untitled Project");
    expect(html).not.toContain("Seedy");
    expect(html).not.toContain("In my library");
  });

  test("a shows query opens on the Shows filter", async () => {
    const { html } = await render("séries avec charlie cox");
    expect(html).toContain('aria-pressed="true" data-filter="tv"');
    expect(html.match(/data-kind="movie" hidden/g)).toHaveLength(3);
    expect(html).toContain(">1 credit</span>");
  });

  test("a director's filmography lists the films they directed", async () => {
    const { html } = await render("movies directed by greta gerwig");
    const titles = [...html.matchAll(/<span class="tk-fm-t">([^<]+)<\/span>/g)].map((m) => m[1]);
    expect(titles).toEqual(["Barbie", "Lady Bird"]);
    expect(html).toContain("Movie · Director");
    expect(html).toContain("As director · newest first · from TMDB");
    expect(html).not.toContain("tk-fm-filters");
  });

  test("a suffix query for a director picks their department", async () => {
    const { html } = await render("greta gerwig filmography");
    expect(html).toContain("Lady Bird");
    expect(html).not.toContain("Frances Ha");
  });

  test("renders nothing when no person has that exact name", async () => {
    const fetch = tmdbFetch([[/search\/person/, { results: [{ id: 99, name: "Charlie Coxon", popularity: 1 }] }]]);
    expect((await render("movies with charlie cox", { fetch })).html).toBe("");
  });

  test("a surname alone finds the clearly most famous person of that name", async () => {
    const people = {
      results: [
        { id: 138, name: "Quentin Tarantino", known_for_department: "Directing", popularity: 6.1 },
        { id: 7, name: "Paul Tarantino", known_for_department: "Writing", popularity: 0.3 },
        { id: 8, name: "Tarantino Smith", known_for_department: "Acting", popularity: 9 },
      ],
    };
    const fetch = tmdbFetch([[/search\/person\?.*query=tarantino/, people], [/person\/138\/combined_credits/, DIRECTOR_CREDITS]]);
    const { html } = await render("films de tarantino", { fetch });
    expect(html).toContain("Quentin Tarantino · Movies &amp; shows");
    expect(html).toContain("Barbie");
  });

  test("a surname shared by people of similar fame, or by nobody known, renders nothing", async () => {
    const close = { results: [{ id: 1, name: "Anna Nolan", popularity: 3 }, { id: 2, name: "Bob Nolan", popularity: 2 }] };
    expect((await render("films de nolan", { fetch: tmdbFetch([[/search\/person/, close]]) })).html).toBe("");
    const obscure = { results: [{ id: 1, name: "Steve Requin", popularity: 0.1 }] };
    expect((await render("films de requin", { fetch: tmdbFetch([[/search\/person/, obscure]]) })).html).toBe("");
  });

  test("the count is the whole filmography and each kind keeps its own newest 40", async () => {
    const movies = Array.from({ length: 50 }, (_, i) => ({ media_type: "movie", id: 1000 + i, title: `Film ${i}`, release_date: `${2025 - i}-01-01`, character: "Role", poster_path: "/p.jpg", vote_count: 50 }));
    const shows = [{ media_type: "tv", id: 9, name: "Old Show", first_air_date: "1960-01-01", character: "Lead", poster_path: "/s.jpg", vote_count: 50 }];
    const fetch = tmdbFetch([[/person\/17052\/combined_credits/, { cast: [...movies, ...shows], crew: [] }]]);
    const { html } = await render("séries avec charlie cox", { fetch });
    expect(html).toContain("Old Show");
    expect((html.match(/data-kind="movie"/g) || []).length).toBe(40);
    expect(html).toContain('data-total-all="51" data-total-movie="50" data-total-tv="1"');
    expect(html).toContain(">1 credit</span>");
    const all = await render("movies with charlie cox", { fetch: tmdbFetch([[/person\/17052\/combined_credits/, { cast: [...movies, ...shows], crew: [] }]]) });
    expect(all.html).toContain(">51 credits</span>");
  });

  test("renders nothing without a key or when TMDB fails", async () => {
    slot.configure({});
    const quiet = tmdbFetch();
    expect((await render("movies with charlie cox", { fetch: quiet })).html).toBe("");
    expect(quiet.calls).toHaveLength(0);
    slot.configure({ apiKey: "test-key" });
    const fetch = fakeFetch([[/themoviedb/, new Response("{}", { status: 503 })]]);
    expect((await render("movies with charlie cox", { fetch })).html).toBe("");
  });

  test("caches credits per person", async () => {
    slot.init(fakePluginContext());
    await render("movies with charlie cox");
    const { html, fetch } = await render("charlie cox movies");
    expect(html).toContain("Stardust");
    expect(fetch.calls.map((c) => new URL(c.url).pathname)).toEqual(["/3/search/person"]);
  });
});

describe("trankil-filmography in French", () => {
  const french = async (query, { fetch = tmdbFetch() } = {}) => {
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const out = await slot.execute(query, fakeContext({ fetch, locale: "en-US" }));
      return { html: out.html, fetch };
    } finally {
      slot.t = saved;
    }
  };

  test.each([
    ["films avec charlie cox", { name: "charlie cox", role: "cast", filter: "all" }],
    ["Films avec Charlie Cox", { name: "Charlie Cox", role: "cast" }],
    ["séries avec charlie cox", { name: "charlie cox", role: "cast", filter: "tv" }],
    ["series avec charlie cox", { name: "charlie cox", role: "cast", filter: "tv" }],
    ["films et séries avec omar sy", { name: "omar sy", role: "cast", filter: "all" }],
    ["films où joue charlie cox", { name: "charlie cox", role: "cast" }],
    ["films ou joue charlie cox", { name: "charlie cox", role: "cast" }],
    ["dans quels films joue charlie cox", { name: "charlie cox", role: "cast" }],
    ["dans quel film a joué Charlie Cox ?", { name: "Charlie Cox", role: "cast" }],
    ["quels films avec charlie cox", { name: "charlie cox", role: "cast" }],
    ["filmographie de charlie cox", { name: "charlie cox", role: "auto" }],
    ["filmographie complète d’Omar Sy", { name: "Omar Sy", role: "auto" }],
    ["la filmographie de tom hanks", { name: "tom hanks", role: "auto" }],
    ["charlie cox filmographie", { name: "charlie cox", role: "auto" }],
    ["charlie cox séries", { name: "charlie cox", filter: "tv" }],
    ["les films de tom hanks", { name: "tom hanks", role: "auto" }],
    ["tous les films de tom hanks", { name: "tom hanks", role: "auto" }],
    ["les meilleurs films de spielberg", { name: "spielberg", role: "auto" }],
    ["films d'almodóvar", { name: "almodóvar", role: "auto" }],
    ["films d’almodovar", { name: "almodovar", role: "auto" }],
    ["films réalisés par greta gerwig", { name: "greta gerwig", role: "crew" }],
    ["films realises par greta gerwig", { name: "greta gerwig", role: "crew" }],
  ])("parses %s", (query, expected) => {
    expect(parseQuery(query)).toMatchObject({ ...expected, lang: "fr" });
  });

  test.each(["movies with charlie cox", "charlie cox movies", "charlie cox films", "charlie cox series", "charlie cox filmography"])(
    "%s is not French wording",
    (query) => {
      expect(parseQuery(query)).toMatchObject({ lang: null });
    },
  );

  test.each(["films de noël", "films de guerre", "les films de la semaine", "films avec de la neige", "films avec mon chien", "séries netflix", "meilleurs films", "films de super héros", "quels films regarder ce soir"])(
    "ignores %s",
    (query) => {
      expect(slot.trigger(query)).toBe(false);
    },
  );

  test("a French query on an English page asks TMDB in French and labels the card in French", async () => {
    const { html, fetch } = await french("films avec charlie cox");
    expect(fetch.calls.map((c) => new URL(c.url).searchParams.get("language"))).toEqual(["fr-FR", "fr-FR"]);
    expect(html).toContain('<h2 class="tk-h">Charlie Cox · Films et séries</h2>');
    expect(html).toContain("Du plus récent au plus ancien · d’après TMDB");
    expect(html).toContain(">Tout</button>");
    expect(html).toContain(">Séries</button>");
    expect(html).toContain("Série · Matt Murdock / Daredevil");
    expect(html).toContain(">4 titres</span>");
    expect(html).toContain('data-other="{count} titres"');
    expect(html).toContain("Toute la filmographie");
    expect(html).toContain('data-lang="fr-FR"');
    expect(html).not.toContain("{{ t:");
  });

  test("a crew job is translated in a French card, and an unknown job is left out rather than shown in English", async () => {
    const { html } = await french("films réalisés par greta gerwig");
    expect(html).toContain("Film · Réalisation</span>");
    expect(html).not.toContain("Director");
    const odd = { ...DIRECTOR_CREDITS, crew: [{ ...DIRECTOR_CREDITS.crew[0], job: "Second Unit Director" }] };
    const other = await french("films réalisés par greta gerwig", { fetch: tmdbFetch([[/person\/45400\/combined_credits/, odd]]) });
    expect(other.html).not.toContain("Second Unit Director");
  });

  test("a crew member's department is translated", async () => {
    const writer = { results: [{ id: 45400, name: "Greta Gerwig", known_for_department: "Writing", popularity: 12 }] };
    const { html } = await french("filmographie de greta gerwig", { fetch: tmdbFetch([[/\/3\/search\/person\?/, writer]]) });
    expect(html).toContain("Scénario · du plus récent au plus ancien · d’après TMDB");
    expect(html).toContain("Barbie");
  });

  test("“films de” follows the person's department", async () => {
    const { html } = await french("les films de greta gerwig");
    expect(html).toContain("À la réalisation · du plus récent au plus ancien");
    expect((await french("les films de charlie cox")).html).toContain("Stardust");
  });

  test("an English query keeps the page language", async () => {
    const { html, fetch } = await french("charlie cox movies");
    expect(fetch.calls.map((c) => new URL(c.url).searchParams.get("language"))).toEqual(["en-US", "en-US"]);
    expect(html).toContain("Charlie Cox · Movies &amp; shows");
  });
});

describe("trankil-filmography: the filmography tool for AI mode", () => {
  const tool = async (fetch = tmdbFetch()) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.filmography;

  test("offers filmography in the tmdb group", async () => {
    const { tools } = await aiToolsOf(slot, fakePluginContext());
    expect(Object.keys(tools)).toEqual(["filmography"]);
    expect(tools.filmography.group).toBe("tmdb");
    expect(tools.filmography.call({ person: "Charlie Cox", type: "tv" })).toBe('tmdb.person_credits("Charlie Cox", type: "tv")');
    expect(tools.filmography.call({ person: "Greta Gerwig", as: "director", type: "bogus" })).toBe('tmdb.person_credits("Greta Gerwig", as: "director")');
  });

  test("lists the person's credits newest first with their roles, without talk shows", async () => {
    const out = await (await tool()).run({ person: "Charlie Cox" }, aiContext());
    expect(out.text).toBe(
      [
        "Charlie Cox on TMDB as an actor, newest first: 4 credits in all. Talk shows and appearances as themselves are left out.",
        "2025 · Daredevil: Born Again · series · Matt Murdock / Daredevil",
        "2021 · Spider-Man: No Way Home · film · Matt Murdock",
        "2007 · Stardust · film · Tristan Thorn",
        "2005 · Casanova · film · Giovanni Bruni",
      ].join("\n"),
    );
    expect(out.summary).toBe("Charlie Cox · 4 credits · 2005–2025");
    expect(out.sources).toHaveLength(1);
    expect(out.sources[0]).toMatchObject({ title: "Charlie Cox - TMDB", url: "https://www.themoviedb.org/person/17052", name: "TMDB" });
  });

  test("filters films or series, and picks the director's credits", async () => {
    const run = await tool();
    const series = await run.run({ person: "Charlie Cox", type: "tv" }, aiContext());
    expect(series.text).toContain(", series only.");
    expect(series.text).not.toContain("Stardust");
    expect(series.summary).toBe("Charlie Cox · Shows · 1 credit · 2025");
    const directed = await run.run({ person: "Greta Gerwig" }, aiContext());
    expect(directed.text).toContain("Greta Gerwig on TMDB as director, newest first: 2 credits in all.");
    expect(directed.text).toContain("2023 · Barbie · film · Director\n2017 · Lady Bird · film · Director");
    expect(directed.text).not.toContain("Second Unit");
    const acted = await run.run({ person: "Greta Gerwig", as: "actor" }, aiContext());
    expect(acted.text).toContain("2012 · Frances Ha · film · Frances");
    const none = await run.run({ person: "Greta Gerwig", type: "tv" }, aiContext());
    expect(none.text).toBe("TMDB lists no series for Greta Gerwig as director among their 2 latest credits.");
  });

  test("answers in French on a French conversation", async () => {
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const fetch = tmdbFetch();
      const run = await tool(fetch);
      const out = await run.run({ person: "Charlie Cox", type: "movie" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(fetch.calls.map((c) => new URL(c.url).searchParams.get("language"))).toEqual(["fr-FR", "fr-FR"]);
      expect(out.summary).toBe("Charlie Cox · Films · 3 titres · 2005–2021");
      expect((await run.run({ person: "Charlie Coxx" }, aiContext({ locale: "fr-FR" }))).summary).toBe("Personne du nom de « Charlie Coxx » sur TMDB");
    } finally {
      slot.t = saved;
    }
  });

  test("says plainly when TMDB has nobody of that name", async () => {
    const out = await (await tool()).run({ person: "Charlie Coxx" }, aiContext());
    expect(out.text).toBe("TMDB has nobody called Charlie Coxx.");
    expect(out.summary).toBe("Nobody called “Charlie Coxx” on TMDB");
  });

  test("throws when TMDB fails, and hides without a key", async () => {
    const run = await tool(fakeFetch([[/themoviedb/, new Response("{}", { status: 500 })]]));
    await expect(run.run({ person: "Charlie Cox" }, aiContext())).rejects.toThrow("HTTP 500");
    expect(run.available({ authenticated: false })).toBe(true);
    slot.configure({});
    expect(run.available({ authenticated: true })).toBe(false);
    await expect(run.run({ person: "Charlie Cox" }, aiContext())).rejects.toThrow("TMDB API key");
  });
});
