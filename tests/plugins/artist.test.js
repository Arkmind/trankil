import { beforeEach, describe, expect, test } from "bun:test";
import { fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-artist");
const { parseQuery, setMusicBrainzGap } = mod;

const MBID = "056e4f3e-d505-4dad-8ec1-d04f521cbb56";
const UA = "Trankil-degoog/0.1 (+https://github.com/degoog-org/degoog)";

const SEARCH = {
  created: "2026-12-20T10:16:26.442Z",
  count: 3,
  artists: [
    { id: MBID, type: "Group", score: 100, name: "Daft Punk", "sort-name": "Daft Punk", country: "FR", disambiguation: "French electronic duo", aliases: [{ name: "DaftPunk" }] },
    { id: "80846e42-6bba-4fed-9d08-f095b15f28ec", score: 66, name: "Daft Punk NFT", "sort-name": "Daft Punk NFT" },
  ],
};

const LOOKUP = {
  id: MBID,
  name: "Daft Punk",
  "sort-name": "Daft Punk",
  type: "Group",
  gender: null,
  country: "FR",
  disambiguation: "French electronic duo",
  "life-span": { begin: "1993", end: "2021-02-22", ended: true },
  aliases: [{ name: "Da Funk" }, { name: "DaftPunk" }],
  relations: [
    { type: "discogs", "target-type": "url", url: { resource: "https://www.discogs.com/artist/1289" } },
    { type: "free streaming", "target-type": "url", url: { resource: "https://open.spotify.com/artist/4tZwfgrHOc3mvqYlEYSvVi" } },
    { type: "free streaming", "target-type": "url", url: { resource: "https://www.deezer.com/artist/27" } },
    { type: "purchase for download", "target-type": "url", url: { resource: "https://www.qobuz.com/fr-fr/interpreter/daft-punk/36819" } },
    { type: "streaming", "target-type": "url", url: { resource: "https://music.apple.com/fr/artist/5468295" } },
    { type: "streaming", "target-type": "url", url: { resource: "https://tidal.com/artist/8847" } },
    { type: "youtube music", "target-type": "url", url: { resource: "https://music.youtube.com/channel/UCRr1xG_2WIDs18a6cIiCxeA" } },
    { type: "wikidata", "target-type": "url", url: { resource: "https://www.wikidata.org/wiki/Q185828" } },
  ],
  "release-groups": [
    { id: "aa997ea0-2936-40bd-884d-3af8a0e064dc", title: "Random Access Memories", "primary-type": "Album", "secondary-types": [], "first-release-date": "2013-05-17" },
    { id: "00054665-89fa-33d5-a8f0-1728ea8c32c3", title: "Homework", "primary-type": "Album", "secondary-types": [], "first-release-date": "1997-01-20" },
    { id: "48117b90-a16e-34ca-a514-19c702df1158", title: "Discovery", "primary-type": "Album", "secondary-types": [], "first-release-date": "2001-02-26" },
    { id: "f9e8042a-674e-3f01-80ec-7f0ab1c537df", title: "Human After All", "primary-type": "Album", "secondary-types": [], "first-release-date": "2005-03-01" },
    { id: "1fd2e0fe-90f6-35ca-92c0-d816ab3bb79c", title: "Daft Club", "primary-type": "Album", "secondary-types": ["Remix"], "first-release-date": "2003-11-27" },
    { id: "4bac3d70-deea-3d80-85c4-8be9f90558e6", title: "Alive 2007", "primary-type": "Album", "secondary-types": ["Live"], "first-release-date": "2007-11-14" },
  ],
};

const URL_LOOKUP = {
  id: "9b4cdcd8-4c9d-4b7e-8b1e-6d1b33f3a8a1",
  resource: "https://open.spotify.com/artist/4tZwfgrHOc3mvqYlEYSvVi",
  relations: [
    { type: "free streaming", "target-type": "artist", direction: "backward", artist: { id: MBID, name: "Daft Punk", "sort-name": "Daft Punk", disambiguation: "French electronic duo" } },
  ],
};

const SITELINKS = {
  entities: {
    Q185828: {
      type: "item",
      id: "Q185828",
      sitelinks: {
        enwiki: { site: "enwiki", title: "Daft Punk" },
        frwiki: { site: "frwiki", title: "Daft Punk" },
        dewiki: { site: "dewiki", title: "Daft Punk" },
        commonswiki: { site: "commonswiki", title: "Category:Daft Punk" },
      },
    },
  },
  success: 1,
};

const SUMMARY_EN = {
  type: "standard",
  title: "Daft Punk",
  description: "French electronic music duo (1993–2021)",
  extract:
    "Daft Punk were a French electronic music duo formed in 1993 in Paris by Thomas Bangalter and Guy-Manuel de Homem-Christo. They achieved popularity in the late 1990s as part of the French house movement, combining elements of house, funk, disco, techno and rock. They are regarded as one of the most influential acts in electronic dance music (EDM).",
  thumbnail: { source: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/68/Daft_Punk_in_2013_2-_centered.jpg/330px-Daft_Punk_in_2013_2-_centered.jpg" },
  content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Daft_Punk" } },
};

const SUMMARY_FR = {
  type: "standard",
  title: "Daft Punk",
  description: "groupe de musique électronique français",
  extract:
    "Daft Punk est un groupe français de musique électronique, originaire de Paris. Composé de Thomas Bangalter et Guy-Manuel de Homem-Christo, le groupe est actif entre 1993 et 2021. Le duo fait partie des artistes français s'exportant le mieux.",
  content_urls: { desktop: { page: "https://fr.wikipedia.org/wiki/Daft_Punk" } },
};

const routes = (extra = []) => [
  ...extra,
  [/musicbrainz\.org\/ws\/2\/url\?resource=/, URL_LOOKUP],
  [/musicbrainz\.org\/ws\/2\/artist\/\?query=/, SEARCH],
  [`musicbrainz.org/ws/2/artist/${MBID}?inc=url-rels+release-groups+aliases&type=album&fmt=json`, LOOKUP],
  [/wikidata\.org\/w\/api\.php\?action=wbgetentities&ids=Q185828/, SITELINKS],
  [/en\.wikipedia\.org\/api\/rest_v1\/page\/summary\/Daft_Punk/, SUMMARY_EN],
  [/fr\.wikipedia\.org\/api\/rest_v1\/page\/summary\/Daft_Punk/, SUMMARY_FR],
];

const result = (url, title = "") => ({ url, title, snippet: "", source: "" });

beforeEach(() => {
  setMusicBrainzGap(0);
  slot.init(fakePluginContext());
});

describe("trankil-artist parsing", () => {
  test.each([
    ["daft punk", { term: "daft punk", hint: false, latest: false, lang: "" }],
    ["daft punk discography", { term: "daft punk", hint: true, latest: false, lang: "" }],
    ["radiohead band", { term: "radiohead", hint: true, latest: false, lang: "" }],
    ["albums by radiohead", { term: "radiohead", hint: true, latest: false, lang: "" }],
    ["latest album by radiohead", { term: "radiohead", hint: true, latest: true, lang: "" }],
    ["discographie de daft punk", { term: "daft punk", hint: true, latest: false, lang: "fr" }],
    ["chansons d'Angèle", { term: "Angèle", hint: true, latest: false, lang: "fr" }],
    ["stromae chanteur", { term: "stromae", hint: true, latest: false, lang: "fr" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    ["albums de daft punk", "daft punk", false],
    ["les albums de daft punk", "daft punk", false],
    ["Albums De Daft Punk", "Daft Punk", false],
    ["chansons de stromae", "stromae", false],
    ["chansons d’angele", "angele", false],
    ["titres de stromae", "stromae", false],
    ["morceaux de stromae", "stromae", false],
    ["musique de stromae", "stromae", false],
    ["meilleures chansons de stromae", "stromae", false],
    ["discographie de stromae", "stromae", false],
    ["stromae discographie", "stromae", false],
    ["stromae chansons", "stromae", false],
    ["groupe daft punk", "daft punk", false],
    ["le groupe daft punk", "daft punk", false],
    ["la chanteuse angèle", "angèle", false],
    ["rappeur orelsan", "orelsan", false],
    ["dernier album de stromae", "stromae", true],
    ["le dernier album de stromae", "stromae", true],
    ["nouvel album de stromae", "stromae", true],
    ["stromae dernier album", "stromae", true],
  ])("French: %s", (query, term, latest) => {
    expect(slot.trigger(query)).toBe(true);
    expect(parseQuery(query)).toEqual({ term, hint: true, latest, lang: "fr" });
  });

  test.each([
    "chansons de noël",
    "chansons de noel",
    "chansons d'amour",
    "chansons pour enfants",
    "albums photo",
    "groupe sanguin",
    "groupe de travail",
    "musique classique",
    "musique de film",
    "musique de relaxation",
    "musique du monde",
  ])("French generic searches are not an artist: %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test.each([
    "how old is daft punk",
    "what is the best daft punk album",
    "2+2",
    "https://daftpunk.com",
    "daftpunk.com/tour",
    "where can i buy tickets for the daft punk tribute concert in paris next year",
    "",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-artist rendering", () => {
  test("keyword query searches MusicBrainz and renders the card", async () => {
    const fetch = fakeFetch(routes());
    const out = await slot.execute("daft punk discography", fakeContext({ fetch }));
    const html = resolveTemplates(out.html, bank);
    expect(html).toContain('data-tk="artist"');
    expect(html).toContain('<h2 class="tk-h">Daft Punk</h2>');
    expect(html).toContain("French electronic music duo · 1993 to 2021");
    expect(html).toContain("Daft Punk were a French electronic music duo formed in 1993 in Paris");
    expect(html).not.toContain("most influential acts");
    expect(html).toContain(">DP<img");
    expect(html).toContain("/api/proxy/image?url=https%3A%2F%2Fthumb.wikimedia.org");
    const albums = [...html.matchAll(/<span class="tk-tile tk-art-cover"><span>([^<]+)<\/span>/g)].map((m) => m[1]);
    expect(albums).toEqual(["Homework", "Discovery", "Human After All", "Random Access Memories"]);
    expect(html).toContain(encodeURIComponent("https://coverartarchive.org/release-group/00054665-89fa-33d5-a8f0-1728ea8c32c3/front-250"));
    expect(html).toContain('<span class="tk-m">1997</span>');
    expect(html).toContain('href="https://musicbrainz.org/release-group/00054665-89fa-33d5-a8f0-1728ea8c32c3"');
    const chips = [...html.matchAll(/class="tk-chip"[^>]*>([^<]+)</g)].map((m) => m[1]);
    expect(chips).toEqual(["Spotify", "Deezer", "Apple Music", "Qobuz", "Tidal"]);
    expect(html).toContain("MusicBrainz · Wikipedia");
    expect(html).toContain(`href="https://musicbrainz.org/artist/${MBID}"`);
    expect(html).toContain(">Discography</a>");
    for (const call of fetch.calls.filter((c) => c.url.includes("musicbrainz.org"))) {
      expect(call.init.headers["User-Agent"]).toBe(UA);
      expect(call.url).toContain("fmt=json");
    }
  });

  test("uses the French Wikipedia summary for a French visitor", async () => {
    const fr = await readLocale("trankil-artist", "fr");
    const t = slot.t;
    slot.t = makeTranslate(fr);
    const fetch = fakeFetch(routes());
    const out = await slot.execute("daft punk groupe", fakeContext({ fetch, locale: "fr-FR" }));
    slot.t = t;
    expect(resolveTemplates(out.html, fr)).toContain("Groupe de musique électronique français · de 1993 à 2021");
    expect(resolveTemplates(out.html, fr)).toContain(">Discographie</a>");
    expect(out.html).toContain("Daft Punk est un groupe français de musique électronique");
    expect(fetch.calls.some((c) => c.url.includes("fr.wikipedia.org"))).toBe(true);
  });

  test("a Spotify artist page in the results resolves the exact MusicBrainz artist", async () => {
    const fetch = fakeFetch(routes());
    const results = [result("https://en.wikipedia.org/wiki/Daft_Punk"), result("https://open.spotify.com/intl-fr/artist/4tZwfgrHOc3mvqYlEYSvVi")];
    const out = await slot.execute("daft punk", fakeContext({ fetch, results }));
    expect(out.html).toContain('data-tk="artist"');
    expect(fetch.calls[0].url).toContain(encodeURIComponent("https://open.spotify.com/artist/4tZwfgrHOc3mvqYlEYSvVi"));
    expect(fetch.calls.some((c) => c.url.includes("/artist/?query="))).toBe(false);
  });

  test("a MusicBrainz link in the results is used directly", async () => {
    const fetch = fakeFetch(routes());
    const results = [result(`https://musicbrainz.org/artist/${MBID}`)];
    const out = await slot.execute("Daft Punk", fakeContext({ fetch, results }));
    expect(out.html).toContain('data-tk="artist"');
    expect(fetch.calls[0].url).toContain(`/ws/2/artist/${MBID}?`);
  });

  test("a bare query without evidence in the results renders nothing and makes no request", async () => {
    const fetch = fakeFetch(routes());
    const results = [result("https://en.wikipedia.org/wiki/Daft_Punk"), result("https://www.youtube.com/watch?v=abc")];
    const out = await slot.execute("daft punk", fakeContext({ fetch, results }));
    expect(out.html).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });

  test("evidence for another artist does not render a card", async () => {
    const fetch = fakeFetch(routes());
    const results = [result("https://open.spotify.com/artist/4tZwfgrHOc3mvqYlEYSvVi")];
    const out = await slot.execute("get lucky", fakeContext({ fetch, results }));
    expect(out.html).toBe("");
    expect(fetch.calls.some((c) => c.url.includes(`/ws/2/artist/${MBID}`))).toBe(false);
  });

  test("keyword query for an obscure name (few Wikipedia pages) renders nothing", async () => {
    const fetch = fakeFetch(
      routes([[/wikidata\.org/, { entities: { Q185828: { id: "Q185828", sitelinks: { enwiki: { title: "Daft Punk" } } } } }]]),
    );
    const out = await slot.execute("daft punk band", fakeContext({ fetch }));
    expect(out.html).toBe("");
  });

  test("no matching artist renders nothing", async () => {
    const fetch = fakeFetch(routes([[/artist\/\?query=/, { count: 0, artists: [] }]]));
    const out = await slot.execute("wedding band", fakeContext({ fetch }));
    expect(out.html).toBe("");
  });

  test("renders nothing when MusicBrainz stays busy, after one retry", async () => {
    const fetch = fakeFetch([[/musicbrainz/, () => new Response('{"error":"busy"}', { status: 503 })]]);
    const out = await slot.execute("daft punk discography", fakeContext({ fetch }));
    expect(out.html).toBe("");
    expect(fetch.calls).toHaveLength(2);
  });

  test("retries once when MusicBrainz answers busy", async () => {
    let busy = true;
    const flaky = () => {
      if (!busy) return SEARCH;
      busy = false;
      return new Response('{"error":"busy"}', { status: 503 });
    };
    const fetch = fakeFetch(routes([[/artist\/\?query=/, flaky]]));
    const out = await slot.execute("daft punk discography", fakeContext({ fetch }));
    expect(out.html).toContain('data-tk="artist"');
  });

  test("still renders without Wikipedia, from MusicBrainz alone", async () => {
    const fetch = fakeFetch([[/wikidata/, new Response("nope", { status: 500 })], ...routes()]);
    const results = [result(`https://musicbrainz.org/artist/${MBID}`)];
    const html = resolveTemplates((await slot.execute("daft punk", fakeContext({ fetch, results }))).html, bank);
    expect(html).toContain("French electronic duo · 1993 to 2021");
    expect(html).toContain(">DP</span>");
    expect(html).not.toContain("Wikipedia");
  });

  test("throttles MusicBrainz requests", async () => {
    setMusicBrainzGap(60);
    const fetch = fakeFetch(routes());
    const started = Date.now();
    await slot.execute("daft punk discography", fakeContext({ fetch }));
    expect(Date.now() - started).toBeGreaterThanOrEqual(55);
  });
});

describe("trankil-artist in French", () => {
  test("a French query answers in French with the French Wikipedia on an English page", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-artist", "fr") });
    try {
      const fetch = fakeFetch(routes());
      const html = (await slot.execute("les albums de daft punk", fakeContext({ fetch, locale: "en-US" }))).html;
      expect(html).toContain('aria-label="Artiste musical"');
      expect(html).toContain("Groupe de musique électronique français · de 1993 à 2021");
      expect(html).toContain("Daft Punk est un groupe français de musique électronique");
      expect(html).toContain(">Albums<");
      expect(html).toContain(">Écouter<");
      expect(html).toContain(">Discographie</a>");
      expect(html).not.toContain("{{ t:");
      expect(fetch.calls.some((c) => c.url.includes("fr.wikipedia.org"))).toBe(true);
      expect(fetch.calls.some((c) => c.url.includes("en.wikipedia.org"))).toBe(false);
    } finally {
      slot.t = t;
    }
  });

  test("without Wikipedia, the French card names the country in French", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-artist", "fr") });
    try {
      const fetch = fakeFetch([[/wikidata/, new Response("nope", { status: 500 })], ...routes()]);
      const results = [result(`https://musicbrainz.org/artist/${MBID}`)];
      const html = (await slot.execute("groupe daft punk", fakeContext({ fetch, results, locale: "en-US" }))).html;
      expect(html).toContain("Groupe · France · de 1993 à 2021");
    } finally {
      slot.t = t;
    }
  });

  test("the latest album question shows the newest albums first", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-artist", "fr") });
    try {
      const fetch = fakeFetch(routes());
      const html = (await slot.execute("dernier album de daft punk", fakeContext({ fetch, locale: "en-US" }))).html;
      const albums = [...html.matchAll(/<span class="tk-tile tk-art-cover"><span>([^<]+)<\/span>/g)].map((m) => m[1]);
      expect(albums).toEqual(["Random Access Memories", "Human After All", "Discovery", "Homework"]);
      expect(html).toContain(">Derniers albums<");
    } finally {
      slot.t = t;
    }
  });

  test("a neutral query on an English page stays in English", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-artist", "fr") });
    try {
      const fetch = fakeFetch(routes());
      const html = (await slot.execute("daft punk discography", fakeContext({ fetch, locale: "en-US" }))).html;
      expect(html).toContain("French electronic music duo · 1993 to 2021");
      expect(html).toContain(">Listen<");
    } finally {
      slot.t = t;
    }
  });
});
