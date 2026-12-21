import { beforeEach, describe, expect, test } from "bun:test";
import { fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-github");
const { parseQuery } = mod;

const DEGOOG = {
  name: "degoog",
  full_name: "degoog-org/degoog",
  html_url: "https://github.com/degoog-org/degoog",
  description: "Search engine aggregator with a comprehensive plugin/extension system",
  language: "TypeScript",
  stargazers_count: 2699,
  forks_count: 128,
  archived: false,
  license: { key: "agpl-3.0", name: "GNU Affero General Public License v3.0", spdx_id: "AGPL-3.0" },
};

const SEARCH = {
  total_count: 304,
  incomplete_results: false,
  items: [
    {
      name: "degoogle",
      full_name: "tycrek/degoogle",
      html_url: "https://github.com/tycrek/degoogle",
      description: "A huge list of alternatives to Google products. Privacy tips, tricks, and links.",
      language: null,
      stargazers_count: 8480,
      forks_count: 388,
      archived: true,
      license: null,
    },
    DEGOOG,
    { name: "degoogle", full_name: "deepseagirl/degoogle", html_url: "https://github.com/deepseagirl/degoogle", stargazers_count: 508, forks_count: 119 },
  ],
};

const RELEASE = {
  tag_name: "1.3.0",
  name: "[Stable Mosquito] 1.3.0",
  published_at: "2026-12-12T21:01:11Z",
  html_url: "https://github.com/degoog-org/degoog/releases/tag/1.3.0",
  prerelease: false,
  draft: false,
};

const github = (overrides = []) =>
  fakeFetch([
    ...overrides,
    [/api\.github\.com\/search\/repositories\?q=degoog%20in%3Aname&sort=stars/, SEARCH],
    [/api\.github\.com\/repos\/degoog-org\/degoog\/releases\/latest$/, RELEASE],
    [/api\.github\.com\/repos\/degoog-org\/degoog$/, DEGOOG],
  ]);

beforeEach(() => {
  slot.configure({});
  slot.init(fakePluginContext());
});

describe("trankil-github triggers", () => {
  test.each([
    ["degoog github", { name: "degoog" }],
    ["Degoog GitHub", { name: "Degoog" }],
    ["degoog on github", { name: "degoog" }],
    ["degoog github repo", { name: "degoog" }],
    ["next.js github", { name: "next.js" }],
    ["github repo degoog", { name: "degoog" }],
    ["degoog-org/degoog github", { owner: "degoog-org", repo: "degoog" }],
    ["github degoog-org/degoog", { owner: "degoog-org", repo: "degoog" }],
    ["gh degoog-org/degoog", { owner: "degoog-org", repo: "degoog" }],
    ["https://github.com/degoog-org/degoog", { owner: "degoog-org", repo: "degoog" }],
    ["github.com/degoog-org/degoog.git", { owner: "degoog-org", repo: "degoog" }],
    ["repo github degoog-org/degoog", { owner: "degoog-org", repo: "degoog" }],
    ["repository github degoog", { name: "degoog" }],
    ["repo degoog github", { name: "degoog" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    ["dépôt github fccview/degoog", { owner: "fccview", repo: "degoog" }],
    ["depot github fccview/degoog", { owner: "fccview", repo: "degoog" }],
    ["fccview/degoog sur github", { owner: "fccview", repo: "degoog" }],
    ["dépôt github degoog", { name: "degoog" }],
    ["Dépôt GitHub de degoog", { name: "degoog" }],
    ["le dépôt github du projet degoog", { name: "degoog" }],
    ["dépôt degoog github", { name: "degoog" }],
    ["dépôt degoog sur github", { name: "degoog" }],
    ["degoog dépôt github", { name: "degoog" }],
    ["degoog sur github", { name: "degoog" }],
    ["Degoog sur GitHub", { name: "Degoog" }],
    ["projet github degoog", { name: "degoog" }],
    ["code source github degoog", { name: "degoog" }],
    ["github du projet degoog", { name: "degoog" }],
    ["github dépôt degoog", { name: "degoog" }],
  ])("French: %s", (query, expected) => {
    expect(parseQuery(query)).toEqual({ ...expected, lang: "fr" });
  });

  test.each([
    "github",
    "github degoog",
    "dépôt github",
    "projet github",
    "github connexion",
    "connexion github",
    "compte github",
    "github tarif",
    "dépôt github login",
    "dépôt github pages",
    "dépôt de garantie",
    "dépôt de bilan",
    "projet de loi",
    "sur github",
    "github login",
    "login github",
    "github copilot",
    "copilot github",
    "github pricing",
    "what is github",
    "how to use github",
    "my github",
    "github vs gitlab",
    "github actions tutorial",
    "actions github",
    "the github",
    "2fa github",
    "gitlab degoog",
    "degoog gitlab",
    "degoog",
    "github.com",
    "github.com/degoog-org",
    "github.com/explore/topics",
    "best github repos",
    "npm zod",
    "weather tomorrow",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-github rendering", () => {
  test("a name search picks the exact repository, with its latest release", async () => {
    const fetch = github();
    const out = await slot.execute("degoog github", fakeContext({ fetch }));
    const html = resolveTemplates(out.html, bank);
    expect(fetch.calls.map((c) => new URL(c.url).pathname)).toEqual(["/search/repositories", "/repos/degoog-org/degoog/releases/latest"]);
    expect(fetch.calls[0].init.headers["User-Agent"]).toBe("trankil-degoog");
    expect(fetch.calls[0].init.headers.Authorization).toBeUndefined();
    expect(html).toContain('data-tk="github"');
    expect(html).toContain('href="https://github.com/degoog-org/degoog"');
    expect(html).toContain(">degoog-org/degoog</a>");
    expect(html).not.toContain("tycrek");
    expect(html).toContain("Search engine aggregator with a comprehensive plugin/extension system");
    expect(html).toContain('style="background:#3178c6"></span>TypeScript');
    expect(html).toContain("★ 2.7K");
    expect(html).toContain('title="2,699 stars"');
    expect(html).toContain("128 forks");
    expect(html).toContain("AGPL-3.0");
    expect(html).toContain(">Latest</span>");
    expect(html).toContain("1.3.0 · Stable Mosquito");
    expect(html).toContain("Dec 12, 2026");
    expect(html).toContain('<pre class="tk-code">git clone https://github.com/degoog-org/degoog</pre>');
    expect(html).toContain("GitHub API");
    expect(html).toContain('href="https://github.com/degoog-org/degoog/issues"');
    expect(html).toContain('href="https://github.com/degoog-org/degoog/releases"');
  });

  test("a French query on an English page answers in French", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-github", "fr") });
    try {
      const fetch = github();
      const html = (await slot.execute("dépôt github degoog-org/degoog", fakeContext({ fetch, locale: "en-US" }))).html;
      expect(fetch.calls.map((c) => new URL(c.url).pathname)).toEqual(["/repos/degoog-org/degoog", "/repos/degoog-org/degoog/releases/latest"]);
      expect(html).not.toContain("{{ t:");
      expect(html).toContain('aria-label="Dépôt GitHub"');
      expect(html).toContain('title="2\u202f699 étoiles"');
      expect(html).toContain("★ 2,7\u00a0k");
      expect(html).toContain("128 forks");
      expect(html).toContain(">Dernière</span>");
      expect(html).toContain("12 déc. 2026");
      expect(html).toContain("API GitHub");
      expect(html).toContain(">Tickets</a>");
      expect(html).toContain(">Versions</a>");
    } finally {
      slot.t = t;
    }
  });

  test("owner/repo goes straight to the repository and caches it", async () => {
    const fetch = github();
    await slot.execute("github degoog-org/degoog", fakeContext({ fetch }));
    const out = await slot.execute("github degoog-org/degoog", fakeContext({ fetch }));
    expect(fetch.calls.map((c) => new URL(c.url).pathname)).toEqual(["/repos/degoog-org/degoog", "/repos/degoog-org/degoog/releases/latest"]);
    expect(out.html).toContain("degoog-org/degoog");
  });

  test("sends the token when one is set", async () => {
    slot.configure({ token: " ghp_test " });
    const fetch = github();
    await slot.execute("degoog github", fakeContext({ fetch }));
    expect(fetch.calls[0].init.headers.Authorization).toBe("Bearer ghp_test");
  });

  test("no release: the card still shows, without the release row", async () => {
    const fetch = github([[/releases\/latest$/, new Response('{"message":"Not Found"}', { status: 404 })]]);
    const html = resolveTemplates((await slot.execute("degoog github", fakeContext({ fetch }))).html, bank);
    expect(html).toContain("degoog-org/degoog");
    expect(html).not.toContain("tk-gh-release");
  });

  test("escapes repository text", async () => {
    const evil = { ...DEGOOG, description: '<img src=x onerror=alert(1)> {{ t:x.y }}', language: '"><script>' };
    const fetch = github([[/repos\/degoog-org\/degoog$/, evil]]);
    const out = await slot.execute("github degoog-org/degoog", fakeContext({ fetch }));
    expect(out.html).not.toContain("<img");
    expect(out.html).not.toContain("<script>");
    expect(out.html).not.toContain("{{ t:x.y }}");
    expect(out.html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });

  test("renders nothing without an exact name match", async () => {
    const fetch = fakeFetch([[/search\/repositories/, { total_count: 1, items: [SEARCH.items[0]] }]]);
    expect((await slot.execute("degoog github", fakeContext({ fetch }))).html).toBe("");
  });

  test("renders nothing when rate limited or missing", async () => {
    const limited = fakeFetch([[/api\.github\.com/, new Response('{"message":"API rate limit exceeded"}', { status: 403 })]]);
    expect((await slot.execute("degoog github", fakeContext({ fetch: limited }))).html).toBe("");
    const missing = fakeFetch([[/api\.github\.com/, new Response('{"message":"Not Found"}', { status: 404 })]]);
    expect((await slot.execute("github nobody/nothing", fakeContext({ fetch: missing }))).html).toBe("");
  });

  test("exposes an optional secret token setting", () => {
    const field = slot.settingsSchema.find((f) => f.key === "token");
    expect(field.type).toBe("password");
    expect(field.secret).toBe(true);
    expect(field.required).toBeFalsy();
    expect(bank["trankil-github-slot"].settings.token.label).toBeTruthy();
  });
});
