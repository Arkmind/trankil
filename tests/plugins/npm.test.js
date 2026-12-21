import { beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-npm");
const { parseQuery, renderPackage } = mod;

const ZOD = {
  name: "zod",
  version: "4.6.7",
  description: "TypeScript-first schema declaration and validation library with static type inference",
  types: "./index.d.cts",
  license: "MIT",
  homepage: "https://zod.dev",
  repository: { url: "git+https://github.com/colinhacks/zod.git", type: "git" },
  scripts: { test: "vitest run", build: "zshy", prepublishOnly: "check-versions" },
  exports: { ".": { types: "./index.d.cts", import: "./index.js", require: "./index.cjs" } },
  dist: {
    tarball: "https://registry.npmjs.org/zod/-/zod-4.6.7.tgz",
    attestations: { url: "https://registry.npmjs.org/-/npm/v1/attestations/zod@4.6.7", provenance: { predicateType: "https://slsa.dev/provenance/v1" } },
  },
};

const REQUEST = {
  name: "request",
  version: "2.88.2",
  description: "Simplified HTTP request client.",
  deprecated: "request has been deprecated, see https://github.com/request/request/issues/3142",
  repository: { url: "git+https://github.com/request/request.git", type: "git" },
  scripts: { test: "npm run lint", postinstall: "node scripts/check.js" },
  dependencies: { qs: "~6.5.2", aws4: "^1.8.0", uuid: "^3.3.2" },
  dist: { tarball: "https://registry.npmjs.org/request/-/request-2.88.2.tgz" },
};

const DOWNLOADS = { downloads: 523844903, start: "2026-12-13", end: "2026-12-19", package: "zod" };

const registry = (extra = []) =>
  fakeFetch([
    ...extra,
    [/registry\.npmjs\.org\/zod\/latest$/, ZOD],
    [/api\.npmjs\.org\/downloads\/point\/last-week\/zod$/, DOWNLOADS],
    [/registry\.npmjs\.org\/request\/latest$/, REQUEST],
    [/api\.npmjs\.org\/downloads\/point\/last-week\/request$/, { downloads: 15234567, package: "request" }],
    [/registry\.npmjs\.org\/@types%2frequest\/latest$/, { name: "@types/request", version: "2.48.12" }],
  ]);

beforeEach(() => {
  slot.configure({});
  slot.init(fakePluginContext());
});

describe("trankil-npm triggers", () => {
  test.each([
    ["npm zod", "zod"],
    ["NPM Zod", "zod"],
    ["zod npm", "zod"],
    ["zod on npm", "zod"],
    ["zod npm package", "zod"],
    ["npm i zod", "zod"],
    ["npm install zod@latest", "zod"],
    ["npm install express", "express"],
    ["pnpm add @tanstack/react-query", "@tanstack/react-query"],
    ["npm @types/node", "@types/node"],
    ["npm package lodash.debounce", "lodash.debounce"],
    ["https://www.npmjs.com/package/zod", "zod"],
    ["npm i init", "init"],
  ])("%s", (query, name) => {
    expect(parseQuery(query)).toEqual({ name });
  });

  test.each([
    ["paquet npm lodash", "lodash"],
    ["Paquet NPM lodash", "lodash"],
    ["paquets npm lodash", "lodash"],
    ["librairie npm lodash", "lodash"],
    ["bibliothèque npm lodash", "lodash"],
    ["bibliotheque npm @tanstack/react-query", "@tanstack/react-query"],
    ["paquet lodash npm", "lodash"],
    ["paquet lodash sur npm", "lodash"],
    ["lodash paquet npm", "lodash"],
    ["lodash sur npm", "lodash"],
    ["lodash sur npmjs", "lodash"],
    ["installer lodash avec npm", "lodash"],
    ["comment installer lodash avec npm", "lodash"],
    ["installer zod via pnpm", "zod"],
  ])("French: %s", (query, name) => {
    expect(parseQuery(query)).toEqual({ name, lang: "fr" });
  });

  test.each([
    ["package npm lodash", "lodash"],
    ["module npm lodash", "lodash"],
  ])("%s keeps the page language", (query, name) => {
    expect(parseQuery(query)).toEqual({ name });
  });

  test.each([
    "npm",
    "npm install",
    "paquet npm",
    "npm installer",
    "npm erreur",
    "npm mettre à jour",
    "installer npm",
    "installer npm sur windows",
    "commande npm",
    "sur npm",
    "npm run build",
    "npm run",
    "npm ci",
    "npm audit",
    "npm audit fix",
    "npm login",
    "npm publish",
    "npm init",
    "npm vs yarn",
    "npm error ERESOLVE",
    "npm err code eresolve",
    "what is npm",
    "how npm works",
    "npm update",
    "npm token",
    "install npm",
    "node npm",
    "yarn npm",
    "npm zod schema",
    "npmzod",
    "zod",
    "github zod",
    "weather tomorrow",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-npm rendering", () => {
  test("shows the package, the install chips, the stats and the trust row", async () => {
    const fetch = registry();
    const out = await slot.execute("npm zod", fakeContext({ fetch }));
    const html = resolveTemplates(out.html, bank);
    expect(fetch.calls.map((c) => new URL(c.url).host)).toEqual(["registry.npmjs.org", "api.npmjs.org"]);
    expect(html).toContain('data-tk="npm"');
    expect(html).toContain('href="https://www.npmjs.com/package/zod"');
    expect(html).toContain("TypeScript-first schema declaration and validation library");
    expect(html).toContain(">v4.6.7</span>");
    expect(html).toContain('data-pm="npm" data-cmd="npm i zod"');
    expect(html).toContain('data-pm="bun" data-cmd="bun add zod"');
    expect(html).toContain('data-pm="deno" data-cmd="deno add npm:zod"');
    expect(html).toMatch(/class="tk-chip tk-on" aria-pressed="true" data-pm="npm"/);
    expect(html).toContain('<pre class="tk-code tk-npm-cmd">npm i zod</pre>');
    expect(html).toContain("Weekly</div><div class=\"tk-npm-val\">524M");
    expect(html).toContain("Deps</div><div class=\"tk-npm-val\">0");
    expect(html).toContain("Types</div><div class=\"tk-npm-val\">Built in");
    expect(html).toContain("No install scripts · published with provenance");
    expect(html).not.toContain("tk-npm-warn");
    expect(html).toContain("npm registry");
    expect(html).toContain('href="https://github.com/colinhacks/zod/releases"');
  });

  test("a French query on an English page answers in French", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-npm", "fr") });
    try {
      const html = (await slot.execute("paquet npm zod", fakeContext({ fetch: registry(), locale: "en-US" }))).html;
      expect(html).not.toContain("{{ t:");
      expect(html).toContain('aria-label="Paquet npm"');
      expect(html).toContain('aria-label="Gestionnaire de paquets"');
      expect(html).toContain('Par semaine</div><div class="tk-npm-val">524\u00a0M');
      expect(html).toContain('Dépendances</div><div class="tk-npm-val">0');
      expect(html).toContain('Types</div><div class="tk-npm-val">Intégrés');
      expect(html).toContain("Aucun script d’installation · publié avec provenance");
      expect(html).toContain("Registre npm");
      expect(html).toContain(">Journal des versions</a>");
    } finally {
      slot.t = t;
    }
  });

  test("the default manager follows the setting", async () => {
    slot.configure({ manager: "bun" });
    const html = (await slot.execute("npm zod", fakeContext({ fetch: registry() }))).html;
    expect(html).toContain('<pre class="tk-code tk-npm-cmd">bun add zod</pre>');
    expect(html).toMatch(/class="tk-chip tk-on" aria-pressed="true" data-pm="bun"/);
    slot.configure({ manager: "<script>" });
    expect((await slot.execute("npm zod", fakeContext({ fetch: registry() }))).html).toContain("npm i zod</pre>");
  });

  test("flags deprecation, install scripts, missing provenance and DefinitelyTyped types", async () => {
    const fetch = registry();
    const html = resolveTemplates((await slot.execute("request npm", fakeContext({ fetch }))).html, bank);
    expect(fetch.calls.map((c) => c.url)).toContain("https://registry.npmjs.org/@types%2frequest/latest");
    expect(html).toContain('<span class="tk-tag tk-warm">Deprecated</span>');
    expect(html).toContain("request has been deprecated");
    expect(html).toContain("Runs install scripts (postinstall) · no provenance statement");
    expect(html).toContain("tk-npm-warn");
    expect(html).toContain("@types/request");
    expect(html).toContain("Deps</div><div class=\"tk-npm-val\">3");
  });

  test("no types anywhere, no downloads: still renders", async () => {
    const bare = { name: "left-pad", version: "1.3.0", dist: {} };
    const fetch = fakeFetch([
      [/registry\.npmjs\.org\/left-pad\/latest$/, bare],
      [/downloads/, new Response("{}", { status: 500 })],
      [/@types%2fleft-pad/, new Response('"Not Found"', { status: 404 })],
    ]);
    const html = resolveTemplates((await slot.execute("npm left-pad", fakeContext({ fetch }))).html, bank);
    expect(html).toContain("Types</div><div class=\"tk-npm-val\">None");
    expect(html).toContain("Weekly</div><div class=\"tk-npm-val\">—");
    expect(html).toContain('href="https://www.npmjs.com/package/left-pad?activeTab=versions"');
  });

  test("scoped packages use the encoded registry path", async () => {
    const fetch = fakeFetch([
      [/registry\.npmjs\.org\/@tanstack%2freact-query\/latest$/, { name: "@tanstack/react-query", version: "5.0.0", types: "x.d.ts", dist: {} }],
      [/last-week\/@tanstack\/react-query$/, { downloads: 1000 }],
    ]);
    const html = (await slot.execute("npm @tanstack/react-query", fakeContext({ fetch }))).html;
    expect(html).toContain("@tanstack/react-query");
    expect(html).toContain("bun add @tanstack/react-query");
  });

  test("escapes registry text", () => {
    const html = renderPackage(slot, {
      name: "x",
      version: '1"><b>',
      description: "<script>alert(1)</script> {{ t:a.b }}",
      deprecated: "",
      deps: 0,
      downloads: 1,
      types: "none",
      installScripts: [],
      provenance: false,
      changelog: "javascript:alert(1)",
    }, "en-US");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>");
    expect(html).not.toContain("{{ t:a.b }}");
    expect(html).not.toContain("javascript:");
  });

  test("renders nothing for unknown packages, and remembers it", async () => {
    const fetch = fakeFetch([
      [/registry\.npmjs\.org/, new Response('"Not Found"', { status: 404 })],
      [/downloads/, new Response('{"error":"not found"}', { status: 404 })],
    ]);
    expect((await slot.execute("npm no-such-pkg-xyz", fakeContext({ fetch }))).html).toBe("");
    expect((await slot.execute("npm no-such-pkg-xyz", fakeContext({ fetch }))).html).toBe("");
    expect(fetch.calls).toHaveLength(2);
  });

  test("French copy exists for every key", async () => {
    const fr = await readLocale("trankil-npm", "fr");
    expect(Object.keys(fr["trankil-npm-slot"]).sort()).toEqual(Object.keys(bank["trankil-npm-slot"]).sort());
  });
});

describe("trankil-npm: the npm_package tool for AI mode", () => {
  const _tool = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.npm_package;

  test("offers npm_package in the gh group", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["npm_package"]);
    expect(tools.npm_package.group).toBe("gh");
    expect(tools.npm_package.available).toBeUndefined();
    expect(tools.npm_package.call({ name: "zod" })).toBe('npm("zod")');
  });

  test("reads the registry: version, weekly downloads, licence and trust signals, with the npm page to cite", async () => {
    const fetch = registry();
    const out = await (await _tool(fetch)).run({ name: "zod" }, aiContext());
    expect(fetch.calls.map((c) => new URL(c.url).host)).toEqual(["registry.npmjs.org", "api.npmjs.org"]);
    expect(out.text).toBe(
      [
        "zod 4.6.7 (npm package, latest version): TypeScript-first schema declaration and validation library with static type inference",
        "Weekly downloads: 523,844,903. Licence: MIT. Dependencies: 0. TypeScript types: built in.",
        "Install: npm i zod",
        "Install scripts: none. Provenance: published with a provenance statement.",
        "Page: https://www.npmjs.com/package/zod",
      ].join("\n"),
    );
    expect(out.summary).toBe("zod 4.6.7 · 524M downloads a week · MIT");
    expect(out.sources).toEqual([{ title: "zod - npm", url: "https://www.npmjs.com/package/zod", snippet: ZOD.description, name: "npm" }]);
  });

  test("flags deprecation and install scripts, and sums up in French", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-npm", "fr") });
    const out = await (await _tool(registry())).run({ name: "Request@2.88.2" }, aiContext({ locale: "fr-FR", lang: "fr" }));
    expect(out.text).toContain("Deprecated: request has been deprecated");
    expect(out.text).toContain("Licence: none stated.");
    expect(out.text).toContain("TypeScript types: from DefinitelyTyped");
    expect(out.text).toContain("Install scripts: runs postinstall. Provenance: no provenance statement.");
    expect(out.summary).toBe("request 2.88.2 · 15,2\u00a0M téléchargements par semaine · Obsolète");
  });

  test("takes an npm link or a scoped name", async () => {
    const fetch = fakeFetch([
      [/registry\.npmjs\.org\/@tanstack%2freact-query\/latest$/, { name: "@tanstack/react-query", version: "5.0.0", license: { type: "MIT" }, types: "x.d.ts", dist: {} }],
      [/last-week\/@tanstack\/react-query$/, { downloads: 1000 }],
    ]);
    const tool = await _tool(fetch);
    const out = await tool.run({ name: "https://www.npmjs.com/package/@tanstack/react-query" }, aiContext());
    expect(out.summary).toBe("@tanstack/react-query 5.0.0 · 1K downloads a week · MIT");
    expect(out.sources[0].url).toBe("https://www.npmjs.com/package/@tanstack/react-query");
  });

  test("says plainly when the package does not exist, and remembers it", async () => {
    const fetch = fakeFetch([
      [/registry\.npmjs\.org/, new Response('"Not Found"', { status: 404 })],
      [/downloads/, new Response('{"error":"not found"}', { status: 404 })],
    ]);
    const tool = await _tool(fetch);
    const out = await tool.run({ name: "no-such-pkg-xyz" }, aiContext());
    expect(out.text).toBe("The npm registry has no package named no-such-pkg-xyz: nothing found.");
    expect(out.summary).toBe("No npm package no-such-pkg-xyz");
    expect(out.sources).toBeUndefined();
    await tool.run({ name: "no-such-pkg-xyz" }, aiContext());
    expect(fetch.calls).toHaveLength(2);
    const none = fakeFetch([]);
    expect((await (await _tool(none)).run({ name: "what is zod" }, aiContext())).text).toBe('"what is zod" is not an npm package name. Nothing was searched.');
    expect((await (await _tool(none)).run({ name: "x".repeat(300) }, aiContext())).text).toContain("is not an npm package name");
    expect(none.calls).toHaveLength(0);
  });

  test("throws when the registry fails", async () => {
    const down = fakeFetch([[/npmjs\.org/, new Response("busy", { status: 503 })]]);
    await expect((await _tool(down)).run({ name: "zod" }, aiContext())).rejects.toThrow("HTTP 503");
  });
});
