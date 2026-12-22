import { beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-mdn");
const { parseQuery, mdnLocale, renderDoc } = mod;
const { extractDoc, pickCode } = await import("../../plugins/trankil-mdn/lib/doc.js");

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

  test.each([
    ["css grid", "CSS grid", undefined],
    ["grid css", "CSS grid", undefined],
    ["css flexbox", "CSS flexbox", undefined],
    ["flex-direction css", "CSS flex-direction", undefined],
    ["css box-shadow property", "CSS box-shadow", undefined],
    ["grille css", "CSS grid", "fr"],
    ["propriété css grid", "CSS grid", "fr"],
    ["couleur css", "CSS color", "fr"],
  ])("CSS: %s", (query, q, lang) => {
    const parsed = parseQuery(query);
    expect(parsed).toMatchObject({ kind: "css", q });
    expect(parsed.lang).toBe(lang);
  });

  test.each(["css", "css tricks", "css framework", "html css", "css zen garden", "css generator", "css tutorial", "cours css"])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("css with mdn stays an explicit MDN search", () => {
    expect(parseQuery("css grid mdn")).toMatchObject({ kind: "free", q: "css grid" });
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

  test("css queries open the CSS page whose name carries the term, never another section", async () => {
    const grid = {
      doc: {
        title: "CSS grid layout",
        mdn_url: "/en-US/docs/Web/CSS/CSS_grid_layout",
        summary: "The CSS grid layout module excels at dividing a page into major regions.",
        browserCompat: [],
        body: [{ type: "prose", value: { id: "x", content: '<pre class="brush: css notranslate">.wrapper {\n  display: grid;\n}</pre>' } }],
      },
    };
    const fetch = fakeFetch([
      [/api\/v1\/search\?q=CSS\+grid&locale=en-US/, {
        documents: [
          _doc("/en-US/docs/Web/HTML/Element/table", "<table>", "web/html/element/table"),
          _doc("/en-US/docs/Web/CSS/CSS_grid_layout", "CSS grid layout", "web/css/css_grid_layout"),
        ],
      }],
      [/\/en-US\/docs\/Web\/CSS\/CSS_grid_layout\/index\.json$/, grid],
    ]);
    const html = resolveTemplates((await slot.execute("css grid", fakeContext({ fetch }))).html, bank);
    expect(html).toContain(">CSS grid layout</a>");
    expect(html).toContain("display: grid;");
    const none = fakeFetch([[/api\/v1\/search/, { documents: [_doc("/en-US/docs/Web/CSS/color", "color", "web/css/color")] }]]);
    expect((await slot.execute("css flexbox", fakeContext({ fetch: none }))).html).toBe("");
  });

  test("element pages keep their tag name in the title and summary, which MDN sends as plain text", () => {
    const doc = extractDoc({
      title: "<dialog> HTML dialog element",
      summary: "The <dialog> HTML element represents a modal or non-modal dialog box.",
      mdn_url: "/en-US/docs/Web/HTML/Reference/Elements/dialog",
    });
    expect(doc.title).toBe("<dialog> HTML dialog element");
    expect(doc.summary).toBe("The <dialog> HTML element represents a modal or non-modal dialog box.");
    expect(extractDoc({ title: "x", summary: "The <strong><code>at()</code></strong> method &amp; more." }).summary).toBe("The at() method & more.");
    const html = renderDoc(slot, { ...doc, baseline: "", compat: false, code: "", path: doc.path });
    expect(html).toContain(">&lt;dialog&gt; HTML dialog element</a>");
    expect(html).toContain("The &lt;dialog&gt; HTML element represents");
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

describe("trankil-mdn: the mdn_reference tool for AI mode", () => {
  const _tool = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.mdn_reference;
  const RETURNS = { type: "prose", value: { id: "return_value", title: "Return value", content: "<p>The element in the array matching the given index. Always returns <code>undefined</code> if <code>index &lt; -array.length</code>.</p>" } };
  const OBSERVER = [
    [/api\/v1\/search\?q=IntersectionObserver&locale=en-US/, { documents: [_doc("/en-US/docs/Web/API/IntersectionObserver", "IntersectionObserver", "web/api/intersectionobserver")] }],
    [/\/en-US\/docs\/Web\/API\/IntersectionObserver\/index\.json$/, { doc: { title: "IntersectionObserver", mdn_url: "/en-US/docs/Web/API/IntersectionObserver", summary: "The IntersectionObserver interface observes changes in the intersection of a target element.", baseline: { baseline: "low" }, browserCompat: ["api.IntersectionObserver"], body: [] } }],
  ];

  test("offers mdn_reference in the code group", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["mdn_reference"]);
    expect(tools.mdn_reference.group).toBe("code");
    expect(tools.mdn_reference.call({ name: "Array.prototype.at" })).toBe('mdn("Array.prototype.at")');
  });

  test("reads the English MDN page: summary, syntax, return value, support and example, with the page to cite", async () => {
    const fetch = mdn([[/\/en-US\/docs\/Web\/JavaScript\/Reference\/Global_Objects\/Array\/at\/index\.json$/, { doc: { ...AT.doc, body: [...AT.doc.body, RETURNS] } }]]);
    const out = await (await _tool(fetch)).run({ name: "Array.prototype.at" }, aiContext());
    expect(new URL(fetch.calls[0].url).searchParams.get("locale")).toBe("en-US");
    expect(out.text.split("\n")[0]).toBe("Array.prototype.at() (MDN Web Docs)");
    expect(out.text).toContain("Negative integers count back from the last item in the array.");
    expect(out.text).toContain("Syntax:\nat(index)\n");
    expect(out.text).toContain("Return value: The element in the array matching the given index. Always returns undefined if index < -array.length.");
    expect(out.text).toContain("Browser support: Baseline widely available");
    expect(out.text).toContain("Details: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/at#browser_compatibility");
    expect(out.text).toContain("Example:\nconst array = [5, 12, 8, 130, 44];");
    expect(out.summary).toBe("Array.prototype.at() · Baseline · widely available");
    expect(out.sources).toEqual([{ title: "Array.prototype.at() - MDN", url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/at", snippet: AT.doc.summary, name: "MDN" }]);
  });

  test("reads English MDN in a French conversation, and sums up in French", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-mdn", "fr") });
    const fetch = mdn(OBSERVER);
    const out = await (await _tool(fetch)).run({ name: "IntersectionObserver" }, aiContext({ locale: "fr-FR", lang: "fr" }));
    expect(fetch.calls.every((c) => !c.url.includes("/fr/") && !c.url.includes("locale=fr"))).toBe(true);
    expect(out.text).toContain("Browser support: Baseline newly available");
    expect(out.summary).toBe("IntersectionObserver · Baseline · nouvellement disponible");
  });

  test("an API overview without support data or code says only what MDN has", async () => {
    const out = await (await _tool(mdn())).run({ name: "fetch API" }, aiContext());
    expect(out.text).toBe("Fetch API (MDN Web Docs)\nThe Fetch API provides an interface for fetching resources (including across the network). It is a more powerful and flexible replacement for XMLHttpRequest.");
    expect(out.summary).toBe("Fetch API");
  });

  test("says plainly when MDN has no page", async () => {
    const wrong = fakeFetch([[/api\/v1\/search/, { documents: [_doc("/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map", "Map", "web/javascript/reference/global_objects/map")] }]]);
    const out = await (await _tool(wrong)).run({ name: "Map.prototype.nothing" }, aiContext());
    expect(out.text).toBe('MDN has no page for "Map.prototype.nothing": nothing found.');
    expect(out.summary).toBe("Nothing on MDN for Map.prototype.nothing");
    expect(out.sources).toBeUndefined();
    const none = fakeFetch([]);
    expect((await (await _tool(none)).run({ name: "1234" }, aiContext())).text).toContain("is not something to look up on MDN");
    expect((await (await _tool(none)).run({}, aiContext())).text).toBe("Call mdn_reference with a name.");
    expect(none.calls).toHaveLength(0);
  });

  test("throws when MDN fails, and caps the name it sends", async () => {
    const down = fakeFetch([[/developer\.mozilla\.org/, new Response("nope", { status: 503 })]]);
    await expect((await _tool(down)).run({ name: "JSON.parse" }, aiContext())).rejects.toThrow("HTTP 503");
    const empty = fakeFetch([[/api\/v1\/search/, { documents: [] }]]);
    await (await _tool(empty)).run({ name: "a".repeat(200) }, aiContext());
    expect(new URL(empty.calls[0].url).searchParams.get("q")).toHaveLength(60);
  });
});
