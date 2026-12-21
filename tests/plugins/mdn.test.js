import { beforeEach, describe, expect, test } from "bun:test";
import { fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-mdn");
const { parseQuery, mdnLocale, renderDoc } = mod;
const { pickCode } = await import("../../plugins/trankil-mdn/lib/doc.js");

const _doc = (path, title, slug) => ({ mdn_url: path, title, slug, locale: "en-us", summary: "" });

const SEARCH_AT = {
  documents: [
    _doc("/en-US/docs/Web/JavaScript/Reference/Global_Objects/TypedArray/at", "TypedArray.prototype.at()", "web/javascript/reference/global_objects/typedarray/at"),
    _doc("/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/at", "Array.prototype.at()", "web/javascript/reference/global_objects/array/at"),
  ],
};

const AT = {
  doc: {
    title: "Array.prototype.at()",
    mdn_url: "/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/at",
    summary: "The at() method of Array instances takes an integer value and returns the item at that index, allowing for positive and negative integers. Negative integers count back from the last item in the array.",
    baseline: { baseline: "high", baseline_low_date: "2022-03-14", baseline_high_date: "2024-09-14" },
    browserCompat: ["javascript.builtins.Array.at"],
    body: [
      { type: "prose", value: { id: null, content: "<p>The <strong><code>at()</code></strong> method…</p>" } },
      {
        type: "prose",
        value: {
          id: "try_it",
          content: '<interactive-example name="JavaScript Demo: Array.prototype.at()"></interactive-example>\n<div class="code-example"><pre class="brush: js interactive-example notranslate"><code>const array = [5, 12, 8, 130, 44];\n\nlet index = 2;\n\nconsole.log(`An index of ${index} returns ${array.at(index)}`);\n// Expected output: &quot;An index of 2 returns 8&quot;\n</code></pre></div>',
        },
      },
      { type: "prose", value: { id: "syntax", content: '<div class="code-example"><pre class="brush: js notranslate"><code>at(index)\n</code></pre></div>' } },
      { type: "browser_compatibility", value: { id: "browser_compatibility", query: "javascript.builtins.Array.at" } },
    ],
  },
};

const AT_FR = {
  doc: {
    ...AT.doc,
    title: "Array : méthode at()",
    mdn_url: "/fr/docs/Web/JavaScript/Reference/Global_Objects/Array/at",
    summary: "La méthode at() des instances de Array prend une valeur entière et retourne l'élément à cet indice.",
  },
};

const FETCH_SEARCH = {
  documents: [
    _doc("/en-US/docs/Web/API/Fetch_API", "Fetch API", "web/api/fetch_api"),
    _doc("/en-US/docs/Web/API/Fetch_API/Using_Fetch", "Using the Fetch API", "web/api/fetch_api/using_fetch"),
  ],
};

const FETCH = {
  doc: {
    title: "Fetch API",
    mdn_url: "/en-US/docs/Web/API/Fetch_API",
    summary: "The Fetch API provides an interface for fetching resources (including across the network). It is a more powerful and flexible replacement for XMLHttpRequest.",
    browserCompat: [],
    body: [{ type: "prose", value: { id: "concepts_and_usage", content: "<p>The Fetch API uses Request and Response objects.</p>" } }],
  },
};

const mdn = (extra = []) =>
  fakeFetch([
    ...extra,
    [/developer\.mozilla\.org\/api\/v1\/search\?q=Array\.prototype\.at&locale=en-US/i, SEARCH_AT],
    [/developer\.mozilla\.org\/api\/v1\/search\?q=array\.prototype\.at&locale=en-US/i, SEARCH_AT],
    [/\/en-US\/docs\/Web\/JavaScript\/Reference\/Global_Objects\/Array\/at\/index\.json$/, AT],
    [/\/fr\/docs\/Web\/JavaScript\/Reference\/Global_Objects\/Array\/at\/index\.json$/, AT_FR],
    [/api\/v1\/search\?q=fetch\+API&locale=en-US/, FETCH_SEARCH],
    [/\/en-US\/docs\/Web\/API\/Fetch_API\/index\.json$/, FETCH],
  ]);

beforeEach(() => {
  slot.init(fakePluginContext());
});

describe("trankil-mdn triggers", () => {
  test.each([
    ["array.prototype.at", "member"],
    ["Array.prototype.at()", "member"],
    ["String.prototype.replaceAll", "member"],
    ["element.prototype.closest", "member"],
    ["json.parse", "member"],
    ["Object.groupBy()", "member"],
    ["promise.allsettled", "member"],
    ["document.querySelector", "member"],
    ["console.log", "member"],
    ["Response.json()", "member"],
    ["fetch api", "api"],
    ["fetch api mdn", "api"],
    ["intersection observer api", "api"],
    ["web sockets api", "api"],
    ["<dialog>", "element"],
    ["<details> element", "element"],
    ["mdn flexbox", "free"],
    ["css grid mdn", "free"],
  ])("%s", (query, kind) => {
    expect(parseQuery(query)?.kind).toBe(kind);
  });

  test.each([
    ["l'API Fetch", "api", "Fetch API"],
    ["l’api intersection observer mdn", "api", "intersection observer API"],
    ["API Fetch sur MDN", "api", "Fetch API"],
    ["élément <dialog>", "element", "<dialog>"],
    ["balise <dialog>", "element", "<dialog>"],
    ["balise html dialog", "element", "<dialog>"],
    ["balise dialog html", "element", "<dialog>"],
    ["<dialog> balise", "element", "<dialog>"],
    ["l'élément html dialog", "element", "<dialog>"],
    ["flexbox sur mdn", "free", "flexbox"],
    ["flexbox sur la doc mdn", "free", "flexbox"],
    ["la doc mdn de flexbox", "free", "flexbox"],
    ["mdn propriété css grid", "free", "propriété css grid"],
    ["mdn tableau", "free", "tableau"],
    ["centrer une div mdn", "free", "centrer une div"],
  ])("French: %s", (query, kind, q) => {
    expect(parseQuery(query)).toMatchObject({ kind, q, lang: "fr" });
  });

  test.each([
    ["api fetch", "api"],
    ["api web audio", "api"],
    ["element <dialog>", "element"],
    ["doc mdn flexbox", "free"],
    ["flexbox doc mdn", "free"],
    ["mdn flexbox", "free"],
  ])("%s keeps the page language", (query, kind) => {
    const parsed = parseQuery(query);
    expect(parsed.kind).toBe(kind);
    expect(parsed.lang).toBeUndefined();
  });

  test.each([
    "array",
    "prototype",
    "balise gps",
    "balise de détresse",
    "api",
    "l'api",
    "élément",
    "documentation mdn",
    "array.prototype",
    "fetch",
    "fetch dog",
    "fetch api dog",
    "mdn",
    "mdn mdn",
    "map.com",
    "date.fr",
    "url.io",
    "node.js",
    "vue.js",
    "react.dev",
    "file.json",
    "url.json",
    "json parse error",
    "console.log hello world",
    "js remove duplicates array",
    "npm zod",
    "degoog github",
    "weather tomorrow",
    "<b>bold</b>",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("MDN locales", () => {
    expect(mdnLocale("fr-FR")).toBe("fr");
    expect(mdnLocale("pt-PT")).toBe("pt-BR");
    expect(mdnLocale("zh-Hant-TW")).toBe("zh-TW");
    expect(mdnLocale("zh")).toBe("zh-CN");
    expect(mdnLocale("nl-NL")).toBe("en-US");
    expect(mdnLocale(undefined)).toBe("en-US");
  });
});

describe("trankil-mdn rendering", () => {
  test("picks the exact page among search hits, with Baseline, summary and example", async () => {
    const fetch = mdn();
    const out = await slot.execute("array.prototype.at", fakeContext({ fetch }));
    const html = resolveTemplates(out.html, bank);
    expect(fetch.calls.map((c) => new URL(c.url).pathname)).toEqual([
      "/api/v1/search",
      "/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/at/index.json",
    ]);
    expect(html).toContain('data-tk="mdn"');
    expect(html).toContain('class="tk-h tk-mdn-title tk-mono"');
    expect(html).toContain(">Array.prototype.at()</a>");
    expect(html).toContain('<span class="tk-tag">Baseline · widely available</span>');
    expect(html).toContain("Negative integers count back from the last item in the array.");
    expect(html).toContain("const array = [5, 12, 8, 130, 44];\nlet index = 2;");
    expect(html).toContain("// Expected output: &quot;An index of 2 returns 8&quot;");
    expect(html).not.toContain("at(index)\n");
    expect(html).toContain("MDN Web Docs · CC BY-SA 2.5");
    expect(html).toContain('href="https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/at#browser_compatibility"');
    expect(html).toContain("Browser support");
  });

  test("uses the French page when MDN has one", async () => {
    const fetch = mdn([
      [/api\/v1\/search\?q=array\.prototype\.at&locale=fr/, { documents: [_doc("/fr/docs/Web/JavaScript/Reference/Global_Objects/TypedArray/at", "TypedArray.prototype.at()", "web/javascript/reference/global_objects/typedarray/at"), _doc("/fr/docs/Web/JavaScript/Reference/Global_Objects/Array/at", "Array : méthode at()", "web/javascript/reference/global_objects/array/at")] }],
    ]);
    const fr = await readLocale("trankil-mdn", "fr");
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    const html = (await slot.execute("array.prototype.at", fakeContext({ fetch, locale: "fr-FR" })).finally(() => {
      slot.t = t;
    })).html;
    expect(html).toContain(">Array : méthode at()</a>");
    expect(html).not.toContain("tk-mono");
    expect(html).toContain("Baseline · largement disponible");
    expect(html).toContain("Compatibilité navigateurs");
    expect(html).toContain('href="https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Global_Objects/Array/at#browser_compatibility"');
  });

  test("a French query on an English page reads the French MDN and answers in French", async () => {
    const fetch = mdn([
      [/api\/v1\/search\?q=Fetch\+API&locale=fr/, { documents: [_doc("/fr/docs/Web/API/Fetch_API", "API Fetch", "web/api/fetch_api")] }],
      [/\/fr\/docs\/Web\/API\/Fetch_API\/index\.json$/, { doc: { ...FETCH.doc, title: "API Fetch", mdn_url: "/fr/docs/Web/API/Fetch_API", summary: "L'API Fetch fournit une interface pour la récupération de ressources." } }],
    ]);
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-mdn", "fr") });
    try {
      const html = (await slot.execute("l'API Fetch", fakeContext({ fetch, locale: "en-US" }))).html;
      expect(new URL(fetch.calls[0].url).searchParams.get("locale")).toBe("fr");
      expect(html).not.toContain("{{ t:");
      expect(html).toContain('aria-label="Référence MDN"');
      expect(html).toContain(">API Fetch</a>");
      expect(html).toContain("L&#39;API Fetch fournit une interface");
      expect(html).toContain(">Lire sur MDN</a>");
      expect(html).toContain('href="https://developer.mozilla.org/fr/docs/Web/API/Fetch_API"');
    } finally {
      slot.t = t;
    }
  });

  test("falls back to English when the localized search has no exact page", async () => {
    const fetch = mdn([[/api\/v1\/search\?q=array\.prototype\.at&locale=de/, { documents: [] }]]);
    const html = (await slot.execute("array.prototype.at", fakeContext({ fetch, locale: "de-DE" }))).html;
    expect(fetch.calls.map((c) => new URL(c.url).searchParams.get("locale"))).toEqual(["de", "en-US", null]);
    expect(html).toContain("Array.prototype.at()");
  });

  test("an API overview without compat data or code still renders, linking to the page", async () => {
    const html = resolveTemplates((await slot.execute("fetch api mdn", fakeContext({ fetch: mdn() }))).html, bank);
    expect(html).toContain(">Fetch API</a>");
    expect(html).not.toContain("tk-mono");
    expect(html).not.toContain("tk-tag");
    expect(html).not.toContain("tk-code");
    expect(html).toContain('href="https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API"');
    expect(html).toContain("Read on MDN");
  });

  test("limited availability gets the warm tag", () => {
    const html = resolveTemplates(renderDoc(slot, { title: "Foo.bar()", summary: "", baseline: "limited", compat: true, code: "", path: "/en-US/docs/Web/API/Foo/bar" }), bank);
    expect(html).toContain('<span class="tk-tag tk-warm">Limited availability</span>');
  });

  test("escapes page text and code", () => {
    const html = renderDoc(slot, { title: "<img src=x>", summary: "{{ t:x.y }} <b>", baseline: "", compat: false, code: "</code><script>", path: "/en-US/docs/X" });
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>");
    expect(html).not.toContain("{{ t:x.y }}");
  });

  test("renders nothing when no hit matches the identifier, or MDN fails", async () => {
    const wrong = fakeFetch([[/api\/v1\/search/, { documents: [_doc("/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map", "Map", "web/javascript/reference/global_objects/map")] }]]);
    expect((await slot.execute("map.prototype.nothing", fakeContext({ fetch: wrong }))).html).toBe("");
    const unsafe = fakeFetch([[/api\/v1\/search/, { documents: [_doc("https://evil.example/x", "Array.prototype.at()", "web/javascript/reference/global_objects/array/at")] }]]);
    expect((await slot.execute("array.prototype.at", fakeContext({ fetch: unsafe }))).html).toBe("");
    const down = fakeFetch([[/developer\.mozilla\.org/, new Response("nope", { status: 503 })]]);
    expect((await slot.execute("json.parse", fakeContext({ fetch: down }))).html).toBe("");
  });

  test("code picking prefers the interactive example, then a short block", () => {
    const short = [{ type: "prose", value: { content: '<pre class="brush: js notranslate"><code>a\nb</code></pre>' } }];
    expect(pickCode(short)).toBe("a\nb");
    const plain = [{ type: "prose", value: { content: '<pre class="brush: plain notranslate"><code>output</code></pre>' } }];
    expect(pickCode(plain)).toBe("");
    const long = [{ type: "prose", value: { content: `<pre class="brush: css"><code>${Array.from({ length: 20 }, (_, i) => `p${i} {}`).join("\n")}</code></pre>` } }];
    expect(pickCode(long).split("\n")).toHaveLength(11);
  });
});
