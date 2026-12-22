import { beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-news");
const { parseNewsQuery, topicMatcher } = await import("../../plugins/trankil-news/lib/match.js");
const { parseFeed, decodeEntities } = await import("../../plugins/trankil-news/lib/feed.js");

const fr = await readLocale("trankil-news", "fr");
const HOUR = 60 * 60 * 1000;
const now = Date.now();
const rfc = (ms) => new Date(ms).toUTCString();
const iso = (ms) => new Date(ms).toISOString();

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:media="http://search.yahoo.com/mrss/" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom" version="2.0">
  <channel>
    <title><![CDATA[ selfh.st ]]></title>
    <link>https://selfh.st</link>
    <atom:link href="https://selfh.st/rss" rel="self" type="application/xml"/>
    <image><url>https://selfh.st/favicon.png</url><title>selfh.st</title></image>
    <item>
      <title><![CDATA[ Self-Host Weekly: search aggregators are having a moment ]]></title>
      <description><![CDATA[ Participation trophies for everyone ]]></description>
      <link>https://selfh.st/weekly/2026-12-18/</link>
      <guid isPermaLink="false">6b1d8acb7c93c80012276839</guid>
      <pubDate>${rfc(now - 2 * HOUR)}</pubDate>
      <media:content url="https://selfh.st/content/images/2026/12/featured.png" medium="image"/>
    </item>
    <item>
      <title>Gardening &amp; composting tips</title>
      <description>Nothing to do with servers</description>
      <link>https://selfh.st/garden/</link>
      <pubDate>${rfc(now - 1 * HOUR)}</pubDate>
    </item>
    <item>
      <title>Five small servers that pay for themselves</title>
      <description>&lt;p&gt;Why people self-host &lt;img src=&quot;https://selfh.st/img/servers.jpg&quot;&gt;&lt;/p&gt;</description>
      <link>https://selfh.st/servers/</link>
      <pubDate>${rfc(now - 30 * HOUR)}</pubDate>
    </item>
  </channel>
</rss>`;

const ATOM = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
  <id>tag:example.org,2026:feed</id>
  <link type="text/html" rel="alternate" href="https://journal.example.org/"/>
  <link type="application/atom+xml" rel="self" href="https://journal.example.org/feed.atom"/>
  <title>Le Journal du Libre</title>
  <entry>
    <id>tag:example.org,2026:1</id>
    <updated>${iso(now - 5 * HOUR)}</updated>
    <link rel="alternate" type="text/html" href="/2026/quieter-web"/>
    <title type="html">A quieter web: why people host their own tools</title>
    <summary>Self-hosted search &amp;amp; more</summary>
    <media:thumbnail url="https://journal.example.org/thumb.jpg" width="60" height="60"/>
  </entry>
</feed>`;

const FEEDS = ["https://selfh.st/rss/", "https://journal.example.org/feed.atom"];

const feedsFetch = () =>
  fakeFetch([
    ["selfh.st/rss", RSS],
    ["journal.example.org/feed.atom", ATOM],
  ]);

beforeEach(() => {
  slot.configure({ feeds: FEEDS });
  slot.init(fakePluginContext());
});

describe("trankil-news queries", () => {
  test.each([
    ["self-hosting news", "self-hosting"],
    ["news self-hosting", "self-hosting"],
    ["news", ""],
  ])("%s", (query, topic) => {
    expect(parseNewsQuery(query)).toEqual({ topic });
    expect(slot.trigger(query)).toBe(true);
  });

  test.each([
    ["news about linux", "linux"],
    ["latest homelab news", "homelab"],
    ["news today", ""],
    ["top news", ""],
    ["my feeds", ""],
    ["headlines", ""],
    ["news about apple", "apple"],
    ["news about the election", "election"],
    ["news on google", "google"],
    ["linux news today", "linux"],
  ])("English: %s", (query, topic) => {
    expect(parseNewsQuery(query)).toEqual({ topic, lang: "en" });
    expect(slot.trigger(query)).toBe(true);
  });

  test.each([
    ["actualités", ""],
    ["actualites", ""],
    ["actualité", ""],
    ["actu", ""],
    ["actus", ""],
    ["l'actu", ""],
    ["l’actualité", ""],
    ["les actualités", ""],
    ["toute l'actualité", ""],
    ["infos", ""],
    ["les infos", ""],
    ["infos du jour", ""],
    ["actualités du jour", ""],
    ["actus du jour", ""],
    ["dernières nouvelles", ""],
    ["dernieres nouvelles", ""],
    ["les dernières actus", ""],
    ["dernières actualités", ""],
    ["dernières infos", ""],
    ["les nouvelles", ""],
    ["news du jour", ""],
    ["gros titres", ""],
    ["à la une", ""],
    ["flash info", ""],
    ["revue de presse", ""],
    ["mes flux", ""],
    ["actualités linux", "linux"],
    ["actualités Linux", "Linux"],
    ["actualités du libre", "libre"],
    ["libre actu", "libre"],
    ["actu linux", "linux"],
    ["infos linux", "linux"],
    ["actus auto-hébergement", "auto-hébergement"],
    ["actualités de l'auto-hébergement", "auto-hébergement"],
    ["actualités d’Apple", "Apple"],
    ["actualité sur linux", "linux"],
    ["actualités à propos de Linux", "Linux"],
    ["actualités au sujet du nucléaire", "nucléaire"],
    ["linux actualités", "linux"],
    ["linux actus", "linux"],
    ["les actus linux", "linux"],
    ["actualités linux aujourd'hui", "linux"],
    ["dernières nouvelles de linux", "linux"],
    ["dernières nouvelles linux", "linux"],
    ["quoi de neuf sur linux ?", "linux"],
    ["quoi de neuf chez Proxmox", "Proxmox"],
    ["actualités électricité", "électricité"],
    ["actu apple", "apple"],
    ["actualités Google", "Google"],
    ["info ukraine", "ukraine"],
    ["info sur l'ukraine", "ukraine"],
    ["les dernières actus sur l'IA", "IA"],
    ["les infos d'aujourd'hui", ""],
    ["quoi de neuf dans le monde", ""],
  ])("French: %s", (query, topic) => {
    expect(parseNewsQuery(query)).toEqual({ topic, lang: "fr" });
    expect(slot.trigger(query)).toBe(true);
  });

  test.each([
    "fox news",
    "bbc news",
    "hacker news",
    "newsletter",
    "news.ycombinator.com",
    "what is fake news?",
    "weather tomorrow",
    "newspaper",
    "self hosting",
    "2026 news",
    "nouvelles",
    "les nouvelles de maupassant",
    "journal",
    "journal intime",
    "france info",
    "france infos",
    "bfm actu",
    "google actualités",
    "infos pratiques",
    "infos pratiques mairie",
    "infos utiles",
    "info",
    "quoi de neuf",
    "quoi de neuf docteur",
    "actualisation",
    "actuellement",
    "apple news",
    "google news",
    "info about apple",
    "info on taxes",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("does not trigger without feeds", () => {
    slot.configure({ feeds: [] });
    expect(slot.trigger("self-hosting news")).toBe(false);
  });

  test("feed list accepts arrays, JSON and drops unsafe URLs", () => {
    expect(mod.parseFeedList(JSON.stringify(["https://a.example/feed", "javascript:alert(1)", "https://a.example/feed"]))).toEqual([
      "https://a.example/feed",
    ]);
    expect(mod.parseFeedList("https://a.example/rss\nhttps://b.example/atom")).toHaveLength(2);
  });

  test("topic matching is accent-insensitive and stems words", () => {
    const match = topicMatcher("self-hosting");
    expect(match({ title: "Why people self-host", summary: "" })).toBe(true);
    expect(match({ title: "Selfhosted apps", summary: "" })).toBe(true);
    expect(match({ title: "Composting", summary: "" })).toBe(false);
    expect(topicMatcher("électricité")({ title: "Prix de l'electricite", summary: "" })).toBe(true);
  });
});

describe("trankil-news parsing", () => {
  test("RSS with CDATA, media:content and escaped HTML images", () => {
    const feed = parseFeed(RSS, FEEDS[0]);
    expect(feed.title).toBe("selfh.st");
    expect(feed.items).toHaveLength(3);
    expect(feed.items[0].title).toBe("Self-Host Weekly: search aggregators are having a moment");
    expect(feed.items[0].image).toBe("https://selfh.st/content/images/2026/12/featured.png");
    expect(feed.items[1].title).toBe("Gardening & composting tips");
    expect(feed.items[2].image).toBe("https://selfh.st/img/servers.jpg");
    expect(feed.items[2].summary).toBe("Why people self-host");
  });

  test("Atom with relative links and media:thumbnail", () => {
    const feed = parseFeed(ATOM, FEEDS[1]);
    expect(feed.title).toBe("Le Journal du Libre");
    expect(feed.items[0].url).toBe("https://journal.example.org/2026/quieter-web");
    expect(feed.items[0].image).toBe("https://journal.example.org/thumb.jpg");
    expect(feed.items[0].summary).toBe("Self-hosted search & more");
  });

  test("keeps the site's name from a long feed title", () => {
    const rss = (title) => `<rss><channel><title>${title}</title><item><title>A</title><link>https://a.example/1</link></item></channel></rss>`;
    expect(parseFeed(rss("Le Monde.fr - Actualités et Infos en France et dans le monde"), FEEDS[0]).title).toBe("Le Monde.fr");
    expect(parseFeed(rss("franceinfo - Les Titres"), FEEDS[0]).title).toBe("franceinfo");
    expect(parseFeed(rss("Ars Technica | All content"), FEEDS[0]).title).toBe("Ars Technica");
    expect(parseFeed(rss("Self-Host Weekly"), FEEDS[0]).title).toBe("Self-Host Weekly");
    expect(parseFeed(rss("Hacker News: Front Page"), FEEDS[0]).title).toBe("Hacker News: Front Page");
  });

  test("rejects non-feeds and decodes entities", () => {
    expect(parseFeed("<html><body>hi</body></html>", FEEDS[0])).toBe(null);
    expect(decodeEntities("&eacute;t&#233; &#x2014; &amp;")).toBe("été — &");
  });
});

describe("trankil-news rendering", () => {
  test("lists matching headlines, newest first, with thumbnails and the source", async () => {
    const fetch = feedsFetch();
    const out = await slot.execute("self-hosting news", fakeContext({ fetch }));
    const html = resolveTemplates(out.html, bank);
    expect(fetch.calls).toHaveLength(2);
    expect(html).toContain('data-tk="news"');
    expect(html).toContain("From your feeds");
    expect(html).not.toContain("Gardening");
    const first = html.indexOf("search aggregators");
    const second = html.indexOf("A quieter web");
    const third = html.indexOf("Five small servers");
    expect(first).toBeGreaterThan(-1);
    expect(second).toBeGreaterThan(first);
    expect(third).toBeGreaterThan(second);
    expect(html).toContain("selfh.st · 2 h");
    expect(html).toContain("Le Journal du Libre · 5 h");
    expect(html).toContain("selfh.st · yesterday");
    expect(html).toContain(`/api/proxy/image?url=${encodeURIComponent("https://selfh.st/content/images/2026/12/featured.png")}`);
    expect(html).toContain('href="https://selfh.st/weekly/2026-12-18/" target="_blank" rel="noopener noreferrer"');
    expect(html).toContain("2 feeds you follow");
    expect(html).toContain('href="?q=self-hosting&amp;type=news"');
    expect(html).toContain("Full coverage");
  });

  test("a French query answers in French on an English page", async () => {
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const html = (await slot.execute("actualités self-hosting", fakeContext({ fetch: feedsFetch(), locale: "en-US" }))).html;
      expect(html).toContain('<h2 class="tk-h">Dans vos flux</h2>');
      expect(html).toContain('aria-label="Dans vos flux"');
      expect(html).toContain("selfh.st · 2 h");
      expect(html).toContain("selfh.st · hier");
      expect(html).toContain("2 flux suivis");
      expect(html).toContain('href="?q=self-hosting&amp;type=news">Toute l’actualité</a>');
      expect(html).not.toContain("{{ t:");
      const latest = (await slot.execute("infos du jour", fakeContext({ fetch: feedsFetch(), locale: "en-US" }))).html;
      expect(latest).toContain("Dans vos flux");
      expect(latest).not.toContain("Toute l’actualité");
      const english = (await slot.execute("news", fakeContext({ fetch: feedsFetch(), locale: "en-US" }))).html;
      expect(english).toContain("From your feeds");
    } finally {
      slot.t = original;
    }
  });

  test("an English query answers in English on a French page", async () => {
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const html = (await slot.execute("latest self-hosting news", fakeContext({ fetch: feedsFetch(), locale: "fr-FR" }))).html;
      expect(html).toContain('<h2 class="tk-h">From your feeds</h2>');
      expect(html).toContain("2 feeds you follow");
      expect(html).toContain("Full coverage");
      const plain = (await slot.execute("news", fakeContext({ fetch: feedsFetch(), locale: "fr-FR" }))).html;
      expect(plain).toContain("Dans vos flux");
    } finally {
      slot.t = original;
    }
  });

  test("a French topic matches French headlines, accents or not", async () => {
    const FRENCH_RSS = `<rss version="2.0"><channel><title>Le Journal du Libre</title>
      <item><title>Auto-hébergement : cinq services pour commencer</title><link>https://journal.example.org/auto</link><pubDate>${rfc(now - HOUR)}</pubDate></item>
      <item><title>Recette de la tarte</title><link>https://journal.example.org/tarte</link><pubDate>${rfc(now - HOUR)}</pubDate></item>
    </channel></rss>`;
    slot.configure({ feeds: ["https://journal.example.org/rss"] });
    const fetch = fakeFetch([["journal.example.org/rss", FRENCH_RSS]]);
    const html = resolveTemplates((await slot.execute("actus auto-hebergement", fakeContext({ fetch }))).html, bank);
    expect(html).toContain("cinq services pour commencer");
    expect(html).not.toContain("tarte");
  });

  test("plain news shows the latest items and honours the count and title", async () => {
    slot.configure({ feeds: JSON.stringify(FEEDS), count: "4", title: "Homelab <wire>" });
    const out = await slot.execute("news", fakeContext({ fetch: feedsFetch() }));
    const html = resolveTemplates(out.html, bank);
    expect(html).toContain("Homelab &lt;wire&gt;");
    expect(html.match(/class="tk-news-item"/g)).toHaveLength(4);
    expect(html.indexOf("Gardening")).toBeLessThan(html.indexOf("search aggregators"));
    expect(html).not.toContain("Full coverage");
  });

  test("feeds are cached between searches", async () => {
    const fetch = feedsFetch();
    await slot.execute("news", fakeContext({ fetch }));
    await slot.execute("linux news", fakeContext({ fetch }));
    expect(fetch.calls).toHaveLength(2);
  });

  test("a failing feed is skipped", async () => {
    const fetch = fakeFetch([
      ["selfh.st/rss", new Response("down", { status: 503 })],
      ["journal.example.org/feed.atom", ATOM],
    ]);
    const html = resolveTemplates((await slot.execute("news", fakeContext({ fetch }))).html, bank);
    expect(html).toContain("A quieter web");
    expect(html).not.toContain("search aggregators");
  });

  test("renders nothing when nothing matches, when every feed fails, or without feeds", async () => {
    expect((await slot.execute("kubernetes news", fakeContext({ fetch: feedsFetch() }))).html).toBe("");
    slot.init(fakePluginContext());
    const broken = fakeFetch([[/./, new Response("nope", { status: 500 })]]);
    expect((await slot.execute("news", fakeContext({ fetch: broken }))).html).toBe("");
    slot.configure({});
    expect((await slot.execute("news", fakeContext({ fetch: feedsFetch() }))).html).toBe("");
  });
});

describe("trankil-news tools for AI mode", () => {
  const tools = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools;

  test("offers feed_headlines in the feeds group, only once a feed is set", async () => {
    const offered = await tools(feedsFetch());
    expect(Object.keys(offered)).toEqual(["feed_headlines"]);
    expect(offered.feed_headlines.group).toBe("feeds");
    expect(offered.feed_headlines.available({ authenticated: false })).toBe(true);
    expect(offered.feed_headlines.call({ topic: "self-hosting" })).toBe('feeds.headlines("self-hosting")');
    expect(offered.feed_headlines.call({})).toBe("feeds.headlines()");
    slot.configure({});
    expect(offered.feed_headlines.available({ authenticated: true })).toBe(false);
  });

  test("lists the matching headlines, newest first, with each article as a source", async () => {
    const fetch = feedsFetch();
    const { feed_headlines } = await tools(fetch);
    const out = await feed_headlines.run({ topic: "self-hosting" }, aiContext());
    expect(fetch.calls).toHaveLength(2);
    const lines = out.text.split("\n");
    expect(lines[0]).toBe('Headlines from the user\'s feeds about "self-hosting", newest first:');
    expect(lines[1]).toMatch(/^- Self-Host Weekly: search aggregators are having a moment \(selfh\.st, \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC\): Participation trophies for everyone$/);
    expect(lines[2]).toStartWith("- A quieter web: why people host their own tools (Le Journal du Libre, ");
    expect(lines[3]).toStartWith("- Five small servers that pay for themselves (selfh.st, ");
    expect(out.text).not.toContain("Gardening");
    expect(out.summary).toBe("3 headlines about self-hosting");
    expect(out.sources[0]).toEqual({ title: "Self-Host Weekly: search aggregators are having a moment", url: "https://selfh.st/weekly/2026-12-18/", snippet: "Participation trophies for everyone", name: "selfh.st" });
    expect(out.sources[1].url).toBe("https://journal.example.org/2026/quieter-web");
    const latest = await feed_headlines.run({}, aiContext());
    expect(latest.sources.map((s) => s.title)[0]).toBe("Gardening & composting tips");
    expect(latest.summary).toBe("4 headlines from your feeds");
  });

  test("sums up in French on a French page, and says plainly when nothing matches", async () => {
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const { feed_headlines } = await tools(feedsFetch());
      expect((await feed_headlines.run({ topic: "jardinage" }, aiContext({ locale: "fr-FR", lang: "fr" }))).summary).toBe("Rien sur jardinage dans vos flux");
      const none = await feed_headlines.run({ topic: "kubernetes" }, aiContext());
      expect(none.text).toBe('Nothing about "kubernetes" in the user\'s feeds.');
      expect(none.sources).toBeUndefined();
      expect((await feed_headlines.run({ topic: "self-hosting" }, aiContext({ locale: "fr-FR" }))).summary).toBe("3 titres sur self-hosting");
      expect((await feed_headlines.run({}, aiContext({ locale: "fr-FR" }))).summary).toBe("4 titres de vos flux");
    } finally {
      slot.t = original;
    }
  });

  test("says when some feeds could not be read, and throws when none could", async () => {
    const half = fakeFetch([
      ["selfh.st/rss", new Response("down", { status: 503 })],
      ["journal.example.org/feed.atom", ATOM],
    ]);
    const { feed_headlines } = await tools(half);
    const out = await feed_headlines.run({}, aiContext());
    expect(out.text).toContain("1 of the 2 feeds could not be read.");
    expect(out.sources).toHaveLength(1);
    const broken = await tools(fakeFetch([[/./, new Response("nope", { status: 500 })]]));
    await expect(broken.feed_headlines.run({}, aiContext())).rejects.toThrow();
  });
});
