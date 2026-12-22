import { describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-discussions");
const { parseQuery, instanceUrl } = mod;
const fr = await readLocale("trankil-discussions", "fr");

const _lemmy = (id, name, community, comments, extra = {}) => ({
  post: { id, name, url: null, ap_id: `https://lemmy.world/post/${id}`, nsfw: false, deleted: false, removed: false, published: "2023-11-05T17:45:56.904902Z", local: true, ...extra },
  community: { id: 116, name: community, title: community, actor_id: `https://lemmy.world/c/${community}`, local: true },
  counts: { post_id: id, comments, score: 400, upvotes: 410, downvotes: 10 },
});

const LEMMY = {
  type_: "Posts",
  comments: [],
  communities: [],
  users: [],
  posts: [
    _lemmy(6301281, "Introducing Bitmagnet: A self-hosted BitTorrent indexer, DHT crawler and torrent search engine", "selfhosted", 65),
    _lemmy(54688166, "[AIP] Almost two years of happily delivering open source software", "selfhosted", 39),
    _lemmy(7835458, "Smokey's Simple Guide To Search Engine Alternatives", "technology", 28),
    _lemmy(38179845, "Immich 2.2 Released with OCR Search, Faster Web Layouts", "opensource", 0),
    _lemmy(99, "Self hosted search engine, removed", "selfhosted", 50, { removed: true }),
  ],
};

const _hit = (objectID, title, num_comments) => ({
  objectID: String(objectID),
  title,
  num_comments,
  points: 100,
  author: "someone",
  created_at: "2017-01-28T06:25:13Z",
  url: "https://example.org/",
  _tags: ["story", `story_${objectID}`],
});

const HN = {
  hits: [
    _hit(13505226, "Show HN: Magnetissimo – Self-hosted torrent search engine written in Elixir", 107),
    _hit(14018877, "Show HN: Magnetico – self-hosted BitTorrent DHT search engine suite", 37),
    _hit(17940957, "Is there something like Google I can pay for with money instead of privacy?", 12),
  ],
  nbHits: 3,
  page: 0,
  hitsPerPage: 20,
};

const RESULTS = [
  { title: "SearXNG or degoog in 2026? : r/selfhosted", url: "https://www.reddit.com/r/selfhosted/comments/1abcd2e/searxng_or_degoog_in_2026/", snippet: "", source: "Brave", score: 9, sources: ["Brave"] },
  { title: "r/selfhosted", url: "https://www.reddit.com/r/selfhosted/", snippet: "", source: "Brave", score: 8, sources: ["Brave"] },
  { title: "SearXNG", url: "https://docs.searxng.org/", snippet: "", source: "Brave", score: 7, sources: ["Brave"] },
  { title: "r/selfhosted on Reddit: What does your search stack look like?", url: "https://old.reddit.com/r/selfhosted/comments/zz9y8x/what_does_your_search_stack_look_like", snippet: "", source: "Mojeek", score: 6, sources: ["Mojeek"] },
];

const upstream = () =>
  fakeFetch([
    [/^https:\/\/lemmy\.world\/api\/v3\/search\?/, LEMMY],
    [/^https:\/\/hn\.algolia\.com\/api\/v1\/search\?/, HN],
  ]);

describe("trankil-discussions parsing", () => {
  test.each([
    ["best self hosted search engine", "best", "self hosted search engine"],
    ["best budget mechanical keyboard", "best", "budget mechanical keyboard"],
    ["meilleur moteur de recherche", "best", "moteur de recherche"],
    ["proxmox backup reddit", "site", "proxmox backup"],
    ["jellyfin hacker news", "site", "jellyfin"],
    ["searxng vs degoog", "vs", "searxng vs degoog"],
    ["plex alternatives", "alt", "plex"],
    ["alternative to notion", "alt", "notion"],
    ["alternatives à notion", "alt", "notion"],
    ["nas recommendations", "rec", "nas"],
  ])("%s", (query, kind, subject) => {
    expect(slot.trigger(query)).toBe(true);
    expect(parseQuery(query)).toMatchObject({ kind, subject });
  });

  test.each([
    ["avis meilleur moteur de recherche auto-hébergé", "best", "moteur de recherche auto-hébergé"],
    ["meilleur moteur de recherche auto-hebergé", "best", "moteur de recherche auto-hebergé"],
    ["le meilleur moteur de recherche auto-hébergé", "best", "moteur de recherche auto-hébergé"],
    ["Meilleurs logiciels de montage vidéo", "best", "logiciels de montage vidéo"],
    ["quel est le meilleur moteur de recherche", "best", "moteur de recherche"],
    ["quelle est la meilleure distribution linux ?", "best", "distribution linux"],
    ["quels sont les meilleurs claviers mécaniques", "best", "claviers mécaniques"],
    ["avis sur degoog", "rec", "degoog"],
    ["votre avis sur searxng", "rec", "searxng"],
    ["avis degoog", "rec", "degoog"],
    ["degoog avis", "rec", "degoog"],
    ["quel vpn choisir", "rec", "vpn"],
    ["quelle distribution linux choisir", "rec", "distribution linux"],
    ["quel ordinateur portable acheter", "rec", "ordinateur portable"],
    ["comment choisir son vpn", "rec", "vpn"],
    ["comparatif vpn", "rec", "vpn"],
    ["vpn comparatif", "rec", "vpn"],
    ["comparatif des aspirateurs robots", "rec", "aspirateurs robots"],
    ["recommandations de livres de science-fiction", "rec", "livres de science-fiction"],
    ["recommandation nas", "rec", "nas"],
    ["retour d'expérience proxmox", "rec", "proxmox"],
    ["proxmox retour d’expérience", "rec", "proxmox"],
    ["alternative à google photos", "alt", "google photos"],
    ["alternative a google photos", "alt", "google photos"],
    ["alternatives libres à notion", "alt", "notion"],
    ["alternative open source à slack", "alt", "slack"],
    ["équivalent libre de photoshop", "alt", "photoshop"],
    ["searxng ou degoog lequel choisir", "vs", "searxng vs degoog"],
    ["nextcloud ou seafile, que choisir ?", "vs", "nextcloud vs seafile"],
    ["degoog sur reddit", "site", "degoog"],
  ])("French: %s", (query, kind, subject) => {
    expect(slot.trigger(query)).toBe(true);
    expect(parseQuery(query)).toMatchObject({ kind, subject, lang: "fr" });
  });

  test("English wording answers in English, a bare versus keeps the page language", () => {
    expect(parseQuery("best self hosted search engine").lang).toBe("en");
    expect(parseQuery("plex alternatives").lang).toBe("en");
    expect(parseQuery("alternative to notion").lang).toBe("en");
    expect(parseQuery("nas recommendations").lang).toBe("en");
    expect(parseQuery("searxng vs degoog").lang).toBeUndefined();
    expect(parseQuery("jellyfin reddit").lang).toBeUndefined();
  });

  test.each([
    "avis de décès",
    "avis d'imposition",
    "avis de passage",
    "meilleurs voeux 2026",
    "meilleurs vœux",
    "meilleur ami",
    "meilleure amie",
    "meilleur buteur ligue 1",
    "pile ou face",
    "vrai ou faux",
    "vaccin contre la grippe",
    "avis",
    "comparatif",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test.each(["best buy", "best western", "best friend", "best of", "best", "top gun", "reddit", "vs", "weather tomorrow", "12 € in yen", "best buy laptops", "calories in an apple"])(
    "ignores %s",
    (query) => {
      expect(slot.trigger(query)).toBe(false);
    },
  );

  test("vs searches look up both sides without the vs", () => {
    expect(parseQuery("searxng vs degoog").term).toBe("searxng degoog");
    expect(parseQuery("alternatives à google photos").term).toBe("google photos alternative");
    expect(parseQuery("notion alternatives").term).toBe("notion alternative");
  });
});

describe("trankil-discussions rendering", () => {
  test("interleaves Reddit threads from the results, Lemmy posts and HN stories", async () => {
    slot.init(fakePluginContext());
    slot.configure({});
    const fetch = upstream();
    const out = await slot.execute("best self hosted search engine", fakeContext({ fetch, results: RESULTS }));
    const html = resolveTemplates(out.html, bank);
    expect(fetch.calls.map((c) => new URL(c.url).host).sort()).toEqual(["hn.algolia.com", "lemmy.world"]);
    expect(fetch.calls.some((c) => c.url.includes("reddit"))).toBe(false);
    expect(fetch.calls.find((c) => c.url.includes("algolia")).url).toContain("numericFilters=num_comments%3E%3D5");
    expect(fetch.calls[0].init.headers["User-Agent"]).toContain("Trankil-degoog");
    expect(html).toContain('data-tk="discussions"');
    expect(html).toContain('<h2 class="tk-h">Discussions</h2>');
    const rows = [...html.matchAll(/class="tk-disc-row" href="([^"]+)"/g)].map((m) => m[1]);
    expect(rows).toEqual([
      "https://www.reddit.com/r/selfhosted/comments/1abcd2e/searxng_or_degoog_in_2026",
      "https://lemmy.world/post/6301281",
      "https://news.ycombinator.com/item?id=13505226",
      "https://www.reddit.com/r/selfhosted/comments/zz9y8x/what_does_your_search_stack_look_like",
      "https://lemmy.world/post/7835458",
    ]);
    expect(html).toContain("SearXNG or degoog in 2026?</span><span class=\"tk-m\">r/selfhosted</span>");
    expect(html).toContain("What does your search stack look like?</span>");
    expect(html).toContain("!selfhosted on Lemmy · 65 comments");
    expect(html).toContain("Hacker News · 107 comments");
    expect(html).not.toContain("Almost two years");
    expect(html).not.toContain("Immich");
    expect(html).not.toContain("removed");
    expect(html).toContain("<span>Reddit · Lemmy · Hacker News</span>");
    expect(html).toContain('href="?q=self%20hosted%20search%20engine%20reddit"');
  });

  test("opens Reddit threads on the configured Redlib instance", async () => {
    slot.init(fakePluginContext());
    slot.configure({ redlibUrl: "https://redlib.example.org/" });
    const out = await slot.execute("best self hosted search engine", fakeContext({ fetch: upstream(), results: RESULTS }));
    const html = resolveTemplates(out.html, bank);
    expect(html).toContain('href="https://redlib.example.org/r/selfhosted/comments/1abcd2e/searxng_or_degoog_in_2026"');
    expect(html).not.toContain("www.reddit.com");
    expect(html).toContain("Reddit via Redlib");
    slot.configure({});
  });

  test("uses the configured Lemmy instance, or none when it is invalid", async () => {
    slot.init(fakePluginContext());
    slot.configure({ lemmyUrl: "https://sh.itjust.works" });
    const fetch = fakeFetch([
      [/^https:\/\/sh\.itjust\.works\/api\/v3\/search\?/, LEMMY],
      [/hn\.algolia\.com/, { hits: [] }],
    ]);
    const out = await slot.execute("best self hosted search engine", fakeContext({ fetch }));
    expect(out.html).toContain('href="https://sh.itjust.works/post/6301281"');

    slot.init(fakePluginContext());
    slot.configure({ lemmyUrl: "javascript:alert(1)" });
    const hnOnly = fakeFetch([[/hn\.algolia\.com/, HN]]);
    const html = resolveTemplates((await slot.execute("best self hosted search engine", fakeContext({ fetch: hnOnly }))).html, bank);
    expect(hnOnly.calls).toHaveLength(1);
    expect(html).toContain("<span>Hacker News</span>");
    slot.configure({});
  });

  test("one source failing still renders the others; all failing renders nothing", async () => {
    slot.init(fakePluginContext());
    const halfDown = fakeFetch([
      [/lemmy\.world/, new Response("busy", { status: 503 })],
      [/hn\.algolia\.com/, HN],
    ]);
    const out = await slot.execute("best self hosted search engine", fakeContext({ fetch: halfDown }));
    expect(out.html).toContain("news.ycombinator.com/item?id=13505226");

    slot.init(fakePluginContext());
    const down = fakeFetch([[/./, new Response("nope", { status: 500 })]]);
    expect((await slot.execute("best self hosted search engine", fakeContext({ fetch: down }))).html).toBe("");
  });

  test("a one-word \"best\" needs a Reddit thread in the results, unless the query names the forum", async () => {
    expect(parseQuery("meilleur vpn")).toEqual({ kind: "best", subject: "vpn", term: "vpn", lang: "fr", loose: true });
    expect(parseQuery("what is the best laptop")).toEqual({ kind: "best", subject: "laptop", term: "laptop", lang: "en", loose: true });
    expect(slot.trigger("best laptop")).toBe(true);
    expect(parseQuery("best laptop reddit")).toEqual({ kind: "best", subject: "laptop", term: "laptop", lang: "en" });
    expect(parseQuery("meilleur nas sur reddit")).toEqual({ kind: "best", subject: "nas", term: "nas", lang: "fr" });
    expect(parseQuery("vim vs emacs reddit")).toEqual({ kind: "vs", subject: "vim vs emacs", term: "vim emacs" });
    expect(parseQuery("jellyfin reddit")).toEqual({ kind: "site", subject: "jellyfin", term: "jellyfin" });

    slot.init(fakePluginContext());
    const engine = [{ title: "Best search engine?", url: "https://www.reddit.com/r/selfhosted/comments/1q2w3e/best_search_engine/" }];
    const fetch = upstream();
    expect((await slot.execute("best engine", fakeContext({ fetch, results: RESULTS.slice(2, 3) }))).html).toBe("");
    expect(fetch.calls).toHaveLength(0);
    const html = (await slot.execute("best engine", fakeContext({ fetch: upstream(), results: engine }))).html;
    expect(html).toContain("https://www.reddit.com/r/selfhosted/comments/1q2w3e/best_search_engine");
    slot.init(fakePluginContext());
    const named = (await slot.execute("best search engine reddit", fakeContext({ fetch: upstream(), results: [] }))).html;
    expect(named).toContain("lemmy.world/post/6301281");
  });

  test("leaves out Lemmy's meme and humour communities", async () => {
    slot.init(fakePluginContext());
    const memes = {
      ...LEMMY,
      posts: [
        _lemmy(27673625, "micro within emacs within vim within emacs", "linuxmemes", 16),
        _lemmy(27673626, "Vim vs Emacs, the eternal war", "programmerhumor", 40),
        _lemmy(27673627, "Switched from Vim to Emacs after ten years", "linux", 30),
      ],
    };
    const fetch = fakeFetch([
      [/^https:\/\/lemmy\.world\/api\/v3\/search\?/, memes],
      [/hn\.algolia\.com/, { hits: [] }],
    ]);
    const html = (await slot.execute("vim vs emacs", fakeContext({ fetch }))).html;
    expect(html).toContain("lemmy.world/post/27673627");
    expect(html).not.toContain("27673625");
    expect(html).not.toContain("27673626");
  });

  test("nothing relevant renders nothing", async () => {
    slot.init(fakePluginContext());
    const fetch = upstream();
    expect((await slot.execute("best sourdough starter flour", fakeContext({ fetch }))).html).toBe("");
  });

  test("French copy", async () => {
    slot.init(fakePluginContext());
    const t = slot.t;
    slot.t = makeTranslate(fr);
    const out = await slot.execute("self hosted search engine reddit", fakeContext({ fetch: upstream(), locale: "fr-FR" }));
    slot.t = t;
    const html = resolveTemplates(out.html, fr);
    expect(html).toContain("!selfhosted sur Lemmy · 65 commentaires");
    expect(html).toContain(">Plus</a>");
  });
});

describe("trankil-discussions in English", () => {
  test("an English query on a French page answers in English", async () => {
    slot.init(fakePluginContext());
    slot.configure({});
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const html = (await slot.execute("best self hosted search engine", fakeContext({ fetch: upstream(), results: RESULTS, locale: "fr-FR" }))).html;
      expect(html).toContain("!selfhosted on Lemmy · 65 comments");
      expect(html).toContain(">More</a>");
    } finally {
      slot.t = t;
    }
  });
});

describe("trankil-discussions in French", () => {
  test("a French query on an English page answers in French", async () => {
    slot.init(fakePluginContext());
    slot.configure({});
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const fetch = fakeFetch([
        [/lemmy\.world/, { posts: [] }],
        [/hn\.algolia\.com/, { hits: [_hit(1, "Mon moteur de recherche auto-hébergé", 1234)] }],
      ]);
      const out = await slot.execute("avis meilleur moteur de recherche auto-hébergé", fakeContext({ fetch, results: RESULTS, locale: "en-US" }));
      const html = out.html;
      expect(new URL(fetch.calls.find((c) => c.url.includes("algolia")).url).searchParams.get("query")).toBe("moteur de recherche auto-hébergé");
      expect(html).not.toContain("{{ t:");
      expect(html).toContain('aria-label="Discussions"');
      expect(html).toContain("SearXNG or degoog in 2026?</span><span class=\"tk-m\">r/selfhosted</span>");
      expect(html).toContain("Hacker News · 1\u202f234 commentaires");
      expect(html).toContain(">Plus</a>");
      expect(html).toContain('href="?q=moteur%20de%20recherche%20auto-h%C3%A9berg%C3%A9%20reddit"');
    } finally {
      slot.t = t;
    }
  });
});

describe("trankil-discussions settings", () => {
  test("instance URLs must be plain https origins", () => {
    expect(instanceUrl("https://redlib.example.org/")).toBe("https://redlib.example.org");
    expect(instanceUrl("")).toBe("");
    expect(instanceUrl("http://redlib.example.org")).toBe(null);
    expect(instanceUrl("https://redlib.example.org/r/../admin")).toBe(null);
    expect(instanceUrl("https://user:pw@redlib.example.org")).toBe(null);
    expect(instanceUrl("https://redlib.example.org/?x=1")).toBe(null);
    expect(instanceUrl("https://localhost")).toBe(null);
    expect(instanceUrl("https://10.0.0.2")).toBe(null);
    expect(instanceUrl("javascript:alert(1)")).toBe(null);
  });
});

describe("trankil-discussions tools for AI mode", () => {
  const tools = async (fetch, settings = {}) => {
    const { tools: offered } = await aiToolsOf(slot, fakePluginContext({ fetch }));
    slot.configure(settings);
    return offered;
  };

  test("offers forum_threads in the forums group", async () => {
    const offered = await tools(upstream());
    expect(Object.keys(offered)).toEqual(["forum_threads"]);
    expect(offered.forum_threads.group).toBe("forums");
    expect(offered.forum_threads.available).toBeUndefined();
    expect(offered.forum_threads.call({ topic: "self hosted search engine" })).toBe('forums.search("self hosted search engine")');
  });

  test("finds Lemmy and Hacker News threads, as sources, and points at Reddit threads already in the results", async () => {
    const fetch = upstream();
    const { forum_threads } = await tools(fetch);
    const results = RESULTS.map((r, i) => ({ n: i + 1, title: r.title, url: r.url }));
    const out = await forum_threads.run({ topic: "self hosted search engine" }, aiContext({ results }));
    expect(fetch.calls.map((c) => new URL(c.url).host).sort()).toEqual(["hn.algolia.com", "lemmy.world"]);
    expect(out.text).toBe(
      [
        'Forum threads about "self hosted search engine":',
        "- Introducing Bitmagnet: A self-hosted BitTorrent indexer, DHT crawler and torrent search engine (Lemmy !selfhosted, 65 comments)",
        "- Show HN: Magnetissimo – Self-hosted torrent search engine written in Elixir (Hacker News, 107 comments)",
        "- Smokey's Simple Guide To Search Engine Alternatives (Lemmy !technology, 28 comments)",
        "- Show HN: Magnetico – self-hosted BitTorrent DHT search engine suite (Hacker News, 37 comments)",
        "Reddit threads already among the numbered results: [1], [4].",
      ].join("\n"),
    );
    expect(out.summary).toBe("4 threads about self hosted search engine");
    expect(out.sources[0]).toEqual({
      title: "Introducing Bitmagnet: A self-hosted BitTorrent indexer, DHT crawler and torrent search engine",
      url: "https://lemmy.world/post/6301281",
      snippet: "Lemmy !selfhosted · 65 comments",
      name: "Lemmy",
    });
    expect(out.sources[1]).toMatchObject({ url: "https://news.ycombinator.com/item?id=13505226", name: "Hacker News" });
    expect(out.sources).toHaveLength(4);
  });

  test("sums up in French on a French page, and says plainly when nothing matches", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const { forum_threads } = await tools(upstream());
      expect((await forum_threads.run({ topic: "self hosted search engine" }, aiContext({ locale: "fr-FR", lang: "fr" }))).summary).toBe("4 fils sur self hosted search engine");
      const none = await forum_threads.run({ topic: "zzz qqq" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(none.text).toBe('No forum threads about "zzz qqq" on Lemmy or Hacker News.');
      expect(none.summary).toBe("Aucun fil sur zzz qqq");
      expect(none.sources).toBeUndefined();
      expect((await forum_threads.run({}, aiContext())).text).toBe("Call forum_threads with a topic.");
    } finally {
      slot.t = t;
    }
  });

  test("uses the configured Lemmy instance, and Hacker News alone when Lemmy is off", async () => {
    const fetch = fakeFetch([
      [/^https:\/\/sh\.itjust\.works\/api\/v3\/search\?/, LEMMY],
      [/^https:\/\/hn\.algolia\.com\/api\/v1\/search\?/, HN],
    ]);
    const { forum_threads } = await tools(fetch, { lemmyUrl: "https://sh.itjust.works" });
    expect((await forum_threads.run({ topic: "self hosted search engine" }, aiContext())).sources[0].url).toBe("https://sh.itjust.works/post/6301281");
    slot.configure({ lemmyUrl: "javascript:alert(1)" });
    const only = await forum_threads.run({ topic: "torrent search engine" }, aiContext());
    expect(only.sources.every((s) => s.name === "Hacker News")).toBe(true);
    slot.configure({});
  });

  test("says which site failed when one does, and throws when all of them fail", async () => {
    const half = fakeFetch([
      [/lemmy\.world/, new Response("nope", { status: 503 })],
      [/^https:\/\/hn\.algolia\.com\/api\/v1\/search\?/, HN],
    ]);
    const { forum_threads } = await tools(half);
    const out = await forum_threads.run({ topic: "self hosted search engine" }, aiContext());
    expect(out.text).toContain("Lemmy could not be reached.");
    expect(out.sources).toHaveLength(2);
    const down = await tools(fakeFetch([[/./, new Response("nope", { status: 500 })]]));
    await expect(down.forum_threads.run({ topic: "self hosted search engine" }, aiContext())).rejects.toThrow();
  });
});
