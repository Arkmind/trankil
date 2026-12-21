import { beforeEach, describe, expect, test } from "bun:test";
import { callRoute, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, routes, bank, mod } = await loadPlugin("trankil-show");
const fr = await readLocale("trankil-show", "fr");
const { parseQuery } = mod;

const SHOW = {
  id: 202555,
  name: "Daredevil: Born Again",
  original_name: "Daredevil: Born Again",
  first_air_date: "2025-03-04",
  last_air_date: "2025-10-22",
  status: "Returning Series",
  networks: [{ id: 2739, name: "Disney+" }],
  genres: [{ name: "Crime" }, { name: "Action & Adventure" }, { name: "Drama" }],
  poster_path: "/sAcDTp3k5WcqyUzCfQMoxBvqTu6.jpg",
  number_of_seasons: 2,
  number_of_episodes: 17,
  seasons: [
    { season_number: 0, episode_count: 2, air_date: "2025-01-01" },
    { season_number: 1, episode_count: 9, air_date: "2025-03-04" },
    { season_number: 2, episode_count: 8, air_date: "2025-10-08" },
  ],
  next_episode_to_air: { season_number: 2, episode_number: 4, air_date: "2099-01-07", name: "Upcoming" },
  last_episode_to_air: { season_number: 2, episode_number: 3, air_date: "2025-10-22", name: "Third" },
};

const SEASON_1 = {
  air_date: "2025-03-04",
  episodes: Array.from({ length: 9 }, (_, i) => ({ episode_number: i + 1, name: `Episode ${i + 1}`, air_date: `2025-03-${String(4 + i).padStart(2, "0")}` })),
};

const SEASON_2 = {
  air_date: "2025-10-08",
  episodes: [
    { episode_number: 1, name: "Opening <Night>", air_date: "2025-10-08" },
    { episode_number: 2, name: "Second", air_date: "2025-10-15" },
    { episode_number: 3, name: "Third", air_date: "2025-10-22" },
    { episode_number: 4, name: "Upcoming", air_date: "2099-01-07" },
    { episode_number: 5, name: "", air_date: "2099-01-14" },
    { episode_number: 6, name: "", air_date: null },
    { episode_number: 7, name: "", air_date: null },
    { episode_number: 8, name: "", air_date: null },
  ],
};

const SEARCH = {
  results: [
    { id: 61889, name: "Marvel's Daredevil", original_name: "Marvel's Daredevil", vote_count: 4000, popularity: 60 },
    { id: 202555, name: "Daredevil: Born Again", original_name: "Daredevil: Born Again", vote_count: 900, popularity: 80 },
  ],
};

const tmdbFetch = (overrides = []) =>
  fakeFetch([
    ...overrides,
    [/\/3\/search\/tv\?/, SEARCH],
    [/\/3\/find\/tt18923754\?/, { movie_results: [], tv_results: [{ id: 202555 }], tv_episode_results: [] }],
    [/\/3\/tv\/202555\/season\/1\?/, SEASON_1],
    [/\/3\/tv\/202555\/season\/2\?/, SEASON_2],
    [/\/3\/tv\/202555\?/, SHOW],
  ]);

const render = async (query, { fetch = tmdbFetch(), locale = "en-US", results = [] } = {}) => {
  const out = await slot.execute(query, fakeContext({ fetch, locale, results }));
  return { html: resolveTemplates(out.html, bank), fetch };
};

beforeEach(() => {
  slot.configure({ apiKey: "test-key" });
  slot.init({});
});

describe("trankil-show parsing", () => {
  test.each([
    ["daredevil born again", { term: "daredevil born again", keyword: false, season: null, year: null }],
    ["daredevil born again series", { term: "daredevil born again", keyword: true, season: null, year: null }],
    ["daredevil born again season 1", { term: "daredevil born again", keyword: true, season: 1, year: null }],
    ["severance saison 2", { term: "severance", keyword: true, season: 2, year: null }],
    ["la série dark", { term: "dark", keyword: true, season: null, year: null }],
    ["the office 2005", { term: "the office", keyword: false, season: null, year: 2005 }],
    ["fargo tv series", { term: "fargo", keyword: true, season: null, year: null }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toMatchObject(expected);
  });

  test.each([
    "how many seasons does daredevil have",
    "what time is it in tokyo",
    "weather tomorrow",
    "3*7",
    "https://www.themoviedb.org/tv/202555",
    "best crime series of the last ten years ranked",
    "",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-show rendering", () => {
  test("a bare title renders the board's card when the results point to the show", async () => {
    const results = [{ url: "https://www.themoviedb.org/tv/202555-daredevil-born-again" }];
    const { html, fetch } = await render("daredevil born again", { results });
    expect(fetch.calls.map((c) => new URL(c.url).pathname)).toEqual(["/3/tv/202555", "/3/tv/202555/season/2"]);
    expect(html).toContain('data-tk="show"');
    expect(html).toContain('data-id="202555"');
    expect(html).toContain('<h2 class="tk-h">Daredevil: Born Again</h2>');
    expect(html).toContain("Series · 2025 to now · Disney+ · Crime, action &amp; adventure");
    expect(html).toContain('data-season="1"');
    expect(html).toContain('aria-pressed="true" data-season="2"');
    expect(html).toContain(">Season 2</button>");
    expect(html).not.toContain(">Season 0</button>");
    expect(html).toContain("3 of 8 episodes aired");
    expect(html.match(/tk-sh-ep tk-sh-aired/g)).toHaveLength(3);
    expect(html.match(/tk-sh-ep tk-sh-next/g)).toHaveLength(1);
    expect(html.match(/tk-sh-ep tk-sh-later/g)).toHaveLength(4);
    expect(html).toContain('aria-label="Episode 1 · Opening &lt;Night&gt; · October 8, 2025"');
    expect(html).toContain('aria-label="Episode 6 · date to be announced"');
    expect(html).toContain("--tk-sh-cols:8");
    expect(html).toContain("Next: S2 · E4");
    expect(html).toContain("Airs January 7, 2099");
    expect(html).toContain('href="https://www.themoviedb.org/tv/202555/season/2/episode/4"');
    expect(html).toContain("Episode guide");
    expect(html).toContain(`/api/proxy/image?url=${encodeURIComponent("https://image.tmdb.org/t/p/w185/sAcDTp3k5WcqyUzCfQMoxBvqTu6.jpg")}`);
    expect(html).not.toContain("Seedy");
  });

  test("an IMDb result is resolved through TMDB find", async () => {
    const results = [{ url: "https://www.imdb.com/title/tt18923754/" }];
    const { html, fetch } = await render("daredevil born again", { results });
    expect(new URL(fetch.calls[0].url).pathname).toBe("/3/find/tt18923754");
    expect(html).toContain("Daredevil: Born Again");
  });

  test("an explicit season opens on that season", async () => {
    const { html, fetch } = await render("daredevil born again season 1");
    expect(new URL(fetch.calls[0].url).pathname).toBe("/3/search/tv");
    expect(html).toContain('aria-pressed="true" data-season="1"');
    expect(html).toContain("All 9 episodes aired");
  });

  test("an ended show says so with its totals", async () => {
    const ended = { ...SHOW, status: "Ended", next_episode_to_air: null, last_air_date: "2025-10-22" };
    const fetch = tmdbFetch([[/\/3\/tv\/202555\?/, ended]]);
    const { html } = await render("daredevil born again series", { fetch });
    expect(html).toContain("Series · 2025 · Disney+");
    expect(html).toContain("<b>Ended</b>");
    expect(html).toContain("2 seasons · 17 episodes");
  });

  test("a bare query without evidence renders nothing and sends nothing", async () => {
    const { html, fetch } = await render("daredevil born again", { results: [{ url: "https://www.marvel.com/tv-shows" }] });
    expect(html).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });

  test("a film in the results is left to the movie widget", async () => {
    const { html, fetch } = await render("stardust", { results: [{ url: "https://www.themoviedb.org/movie/2270-stardust" }] });
    expect(html).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });

  test("evidence for another title or a year outside the run renders nothing", async () => {
    const results = [{ url: "https://www.themoviedb.org/tv/202555" }];
    expect((await render("charlie cox", { results })).html).toBe("");
    expect((await render("daredevil born again 1999", { results })).html).toBe("");
  });

  test("renders nothing without a key or when TMDB fails", async () => {
    slot.configure({});
    expect((await render("daredevil born again series")).html).toBe("");
    slot.configure({ apiKey: "test-key" });
    const fetch = fakeFetch([[/themoviedb/, new Response("{}", { status: 500 })]]);
    expect((await render("daredevil born again series", { fetch })).html).toBe("");
  });
});

describe("trankil-show season route", () => {
  test("validates its parameters", async () => {
    slot.init(fakePluginContext({ fetch: tmdbFetch() }));
    expect((await callRoute(routes, "get", "/season", { id: "abc", n: "1" })).status).toBe(400);
    expect((await callRoute(routes, "get", "/season", { id: "202555", n: "0" })).status).toBe(400);
    expect((await callRoute(routes, "get", "/season", { id: "202555", n: "1;drop" })).status).toBe(400);
  });

  test("returns the season grid", async () => {
    slot.init(fakePluginContext({ fetch: tmdbFetch() }));
    const { status, body } = await callRoute(routes, "get", "/season", { id: "202555", n: "1" });
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.html).toContain("All 9 episodes aired");
    expect(body.html.match(/tk-sh-ep tk-sh-aired/g)).toHaveLength(9);
  });

  test("refuses when no key is set", async () => {
    slot.configure({});
    slot.init(fakePluginContext({ fetch: tmdbFetch() }));
    expect((await callRoute(routes, "get", "/season", { id: "202555", n: "1" })).status).toBe(503);
  });
});

describe("trankil-show in French", () => {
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
  const NO_MOVIE = [/\/3\/search\/movie\?/, { results: [] }];
  const SEASON_2_FR = {
    ...SEASON_2,
    overview: "La saison 2.",
    episodes: SEASON_2.episodes.map((ep) => (ep.episode_number === 2 ? { ...ep, name: "Deuxième", overview: "Matt plaide sa cause." } : ep)),
  };

  test.each([
    ["série the rookie", { term: "the rookie", keyword: true }],
    ["Série The Rookie", { term: "The Rookie", keyword: true }],
    ["the rookie serie", { term: "the rookie", keyword: true }],
    ["la série the rookie", { term: "the rookie", keyword: true }],
    ["the rookie saison 4", { term: "the rookie", season: 4, episode: null }],
    ["saison 4 de the rookie", { term: "the rookie", season: 4 }],
    ["la 2e saison de severance", { term: "severance", season: 2 }],
    ["the rookie saison 4 épisode 2", { term: "the rookie", season: 4, episode: 2 }],
    ["the rookie saison 4 episode 2", { term: "the rookie", season: 4, episode: 2 }],
    ["the rookie saison 4 épisode 2 résumé", { term: "the rookie", season: 4, episode: 2, intent: "summary", generic: false }],
    ["épisode 2 de la saison 4 de the rookie", { term: "the rookie", season: 4, episode: 2 }],
    ["the rookie épisode 3", { term: "the rookie", season: null, episode: 3 }],
    ["the rookie prochain épisode", { term: "the rookie", intent: "next" }],
    ["prochain episode de the rookie", { term: "the rookie", intent: "next" }],
    ["the rookie nouvelle saison", { term: "the rookie", intent: "next" }],
    ["combien de saisons the rookie", { term: "the rookie", intent: "count" }],
    ["combien de saisons a the rookie ?", { term: "the rookie", intent: "count" }],
    ["nombre de saisons de the rookie", { term: "the rookie", intent: "count" }],
    ["acteurs de the rookie", { term: "the rookie", intent: "cast", generic: true }],
    ["qui joue dans the rookie", { term: "the rookie", intent: "cast", generic: true }],
    ["casting de la série the rookie", { term: "the rookie", intent: "cast" }],
    ["où regarder the rookie", { term: "the rookie", intent: "watch", generic: true }],
    ["the rookie en streaming", { term: "the rookie", intent: "watch" }],
    ["quand sort la saison 7 de the rookie", { term: "the rookie", season: 7, intent: "release", generic: false }],
    ["the rookie saison 7 date de sortie", { term: "the rookie", season: 7, intent: "release" }],
    ["the rookie résumé", { term: "the rookie", intent: "summary", generic: true }],
  ])("parses %s", (query, expected) => {
    expect(parseQuery(query)).toMatchObject({ ...expected, lang: "fr" });
  });

  test.each([
    ["the rookie s04e02", { season: 4, episode: 2 }],
    ["the rookie 4x02", { season: 4, episode: 2 }],
    ["the rookie season 4 episode 2", { season: 4, episode: 2 }],
    ["the rookie episode 3", { episode: 3 }],
    ["the rookie series", { keyword: true }],
  ])("%s is not French wording", (query, expected) => {
    expect(parseQuery(query)).toMatchObject({ term: "the rookie", ...expected, lang: null });
  });

  test.each(["quelle série regarder", "qui joue ce soir", "combien de séries netflix"])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test.each(["saison des pluies", "temps de cuisson", "épisode cévenol", "the rookie resume"])("%s carries no series wording", (query) => {
    expect(parseQuery(query)?.keyword ?? false).toBe(false);
  });

  test("a French query on an English page asks TMDB in French and labels the card in French", async () => {
    const { html, fetch } = await french("série daredevil born again");
    expect(fetch.calls.map((c) => new URL(c.url).searchParams.get("language"))).toEqual(["fr-FR", "fr-FR", "fr-FR"]);
    expect(html).toContain("Série · depuis 2025 · Disney+ · Crime, action &amp; adventure");
    expect(html).toContain(">Saison 2</button>");
    expect(html).toContain("3 épisodes diffusés sur 8");
    expect(html).toContain('aria-label="Épisode 1 · Opening &lt;Night&gt; · 8 octobre 2025"');
    expect(html).toContain("Prochain : S2 · E4");
    expect(html).toContain("Diffusion le 7 janvier 2099");
    expect(html).toContain("Guide des épisodes");
    expect(html).toContain('data-lang="fr-FR"');
    expect(html).not.toContain("{{ t:");
  });

  test("a French episode query highlights the episode and shows its summary", async () => {
    const fetch = tmdbFetch([[/\/3\/tv\/202555\/season\/2\?/, SEASON_2_FR]]);
    const { html } = await french("daredevil born again saison 2 épisode 2 résumé", { fetch });
    expect(html).toContain('class="tk-sh-ep tk-sh-aired tk-sh-pick"');
    expect(html).toContain('aria-current="true">2</a>');
    expect(html).toContain("<b>S2 · E2 · Deuxième</b>");
    expect(html).toContain("Diffusé le 15 octobre 2025");
    expect(html).toContain('<p class="tk-p">Matt plaide sa cause.</p>');
    expect(html).not.toContain("Prochain : S2 · E4");
  });

  test("a season summary shows the season overview", async () => {
    const fetch = tmdbFetch([[/\/3\/tv\/202555\/season\/2\?/, SEASON_2_FR]]);
    const { html } = await french("résumé de daredevil born again saison 2", { fetch });
    expect(html).toContain('<p class="tk-p">La saison 2.</p>');
  });

  test("a season count question adds the totals", async () => {
    const { html } = await french("combien de saisons a daredevil born again");
    expect(html).toContain("2 saisons · 17 épisodes");
  });

  test("a cast question appends the credits and lists the cast", async () => {
    const show = { ...SHOW, credits: { cast: [{ name: "Charlie Cox", character: "Matt Murdock", profile_path: "/c.jpg" }, { name: "Vincent D'Onofrio", character: "Wilson Fisk" }] } };
    const fetch = tmdbFetch([NO_MOVIE, [/\/3\/tv\/202555\?/, show]]);
    const { html } = await french("acteurs de daredevil born again", { fetch });
    const details = fetch.calls.find((c) => new URL(c.url).pathname === "/3/tv/202555");
    expect(new URL(details.url).searchParams.get("append_to_response")).toBe("credits");
    expect(fetch.calls.map((c) => new URL(c.url).pathname)).toContain("/3/search/movie");
    expect(html).toContain("Distribution");
    expect(html).toContain("<b>Charlie Cox</b><span>Matt Murdock</span>");
  });

  test("a cast question is left to the movie widget when a film of that exact name is more popular", async () => {
    const movie = [/\/3\/search\/movie\?/, { results: [{ id: 1, title: "Daredevil: Born Again", original_title: "Daredevil: Born Again", vote_count: 50, popularity: 500 }] }];
    expect((await french("acteurs de daredevil born again", { fetch: tmdbFetch([movie]) })).html).toBe("");
  });

  test("a generic or counting question needs the exact series name", async () => {
    expect((await french("qui joue dans daredevil", { fetch: tmdbFetch([NO_MOVIE]) })).html).toBe("");
    const year = [/\/3\/search\/tv\?/, { results: [{ id: 5, name: "Une année au lycée", original_name: "Une année au lycée", vote_count: 90, popularity: 9 }] }];
    expect((await french("combien de saisons dans une année", { fetch: tmdbFetch([year]) })).html).toBe("");
  });

  test("a where-to-watch question lists French providers", async () => {
    const show = {
      ...SHOW,
      "watch/providers": { results: { FR: { link: "https://www.themoviedb.org/tv/202555/watch?locale=FR", flatrate: [{ provider_id: 337, provider_name: "Disney Plus" }], buy: [{ provider_id: 2, provider_name: "Apple TV" }] } } },
    };
    const fetch = tmdbFetch([NO_MOVIE, [/\/3\/tv\/202555\?/, show]]);
    const { html } = await french("où regarder daredevil born again", { fetch });
    expect(html).toContain("Où regarder");
    expect(html).toContain(">Disney Plus</a>");
    expect(html).toContain(">Achat · Apple TV</a>");
    const none = tmdbFetch([NO_MOVIE, [/\/3\/tv\/202555\?/, { ...SHOW, "watch/providers": { results: {} } }]]);
    expect((await french("où regarder daredevil born again", { fetch: none })).html).toContain("Pas disponible en streaming pour le moment (France)");
  });

  test("the season route answers in the card's language", async () => {
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const fetch = tmdbFetch();
      slot.init(fakePluginContext({ fetch }));
      const { body } = await callRoute(routes, "get", "/season", { id: "202555", n: "1", lang: "fr-FR" });
      expect(body.html).toContain("Les 9 épisodes sont diffusés");
      expect(new URL(fetch.calls[0].url).searchParams.get("language")).toBe("fr-FR");
      expect((await callRoute(routes, "get", "/season", { id: "202555", n: "1", lang: "fr;evil" })).body.html).toContain("All 9 episodes aired");
    } finally {
      slot.t = saved;
      slot.init({});
    }
  });
});
