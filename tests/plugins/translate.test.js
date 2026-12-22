import { describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, callRoute, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, routes, bank, mod } = await loadPlugin("trankil-translate");
const { parseQuery } = await import("../../plugins/trankil-translate/lib/query.js");

const URL_SETTING = "http://lt.local:5000/";
const LANGUAGES = [
  { code: "en", name: "English", targets: ["fr", "es", "de", "ja"] },
  { code: "fr", name: "French", targets: ["en", "es", "de", "ja"] },
  { code: "es", name: "Spanish", targets: ["en", "fr", "de", "ja"] },
  { code: "de", name: "German", targets: ["en", "fr", "es", "ja"] },
  { code: "ja", name: "Japanese", targets: ["en", "fr", "es", "de"] },
];

const TRANQUILLE_WIKI = {
  fr: [
    {
      partOfSpeech: "Adjective",
      language: "French",
      definitions: [
        {
          definition:
            '<a rel="mw:WikiLink" href="/wiki/calm" title="calm">calm</a>, <a rel="mw:WikiLink" href="/wiki/quiet" title="quiet">quiet</a>, <a rel="mw:WikiLink" href="/wiki/tranquil" title="tranquil">tranquil</a>, <a rel="mw:WikiLink" href="/wiki/still" title="still">still</a>, <a rel="mw:WikiLink" href="/wiki/peaceful" title="peaceful">peaceful</a>, <a rel="mw:WikiLink" href="/wiki/serene" title="serene">serene</a>',
        },
      ],
    },
  ],
  it: [{ partOfSpeech: "Adjective", language: "Italian", definitions: [{ definition: "feminine plural of tranquillo" }] }],
};

const _body = (init) => JSON.parse(init.body);

const libre = (translate, extra = []) =>
  fakeFetch([
    ["lt.local:5000/languages", LANGUAGES],
    ["lt.local:5000/translate", (url, init) => translate(_body(init))],
    ...extra,
  ]);

const FR_TO_EN = (body) =>
  body.target === "en"
    ? { translatedText: "calm", detectedLanguage: { language: "fr", confidence: 92 }, alternatives: ["quiet", "Calm"] }
    : { translatedText: "tranquille", detectedLanguage: { language: "fr", confidence: 92 }, alternatives: [] };

const _setup = (settings = { url: URL_SETTING, apiKey: "secret-key" }, fetch) => {
  slot.configure(settings);
  slot.init(fakePluginContext({ fetch }));
};

describe("trankil-translate parsing", () => {
  test.each([
    ["translate tranquille", { text: "tranquille", source: null, target: null }],
    ["translate tranquille to english", { text: "tranquille", source: null, target: "en" }],
    ["translate hello into Spanish", { text: "hello", source: null, target: "es" }],
    ["translate bonjour from french to german", { text: "bonjour", source: "fr", target: "de" }],
    ["translate to japanese: good morning", { text: "good morning", source: null, target: "ja" }],
    ["traduire merci en anglais", { text: "merci", source: null, target: "en", lang: "fr" }],
    ["traduction de tranquille", { text: "tranquille", source: null, target: null, lang: "fr" }],
    ['traduis "bonne nuit"', { text: "bonne nuit", source: null, target: null, lang: "fr" }],
    ["how do you say thank you in japanese?", { text: "thank you", source: null, target: "ja" }],
    ["comment dit-on merci en allemand", { text: "merci", source: null, target: "de", lang: "fr" }],
    ["translate hola to fr", { text: "hola", source: null, target: "fr" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    ["traduire bonjour en anglais", "bonjour", null, "en"],
    ["Traduire Bonjour en Anglais", "Bonjour", null, "en"],
    ["traduction hello", "hello", null, null],
    ["traduire hello", "hello", null, null],
    ["Traduction : bonjour", "bonjour", null, null],
    ["traduire bonjour du français à l’anglais", "bonjour", "fr", "en"],
    ["traduire bonjour du francais a l'anglais", "bonjour", "fr", "en"],
    ["traduire bonjour de l'anglais vers l'espagnol", "bonjour", "en", "es"],
    ["traduction français anglais bonjour", "bonjour", "fr", "en"],
    ["traduction anglais-français hello", "hello", "en", "fr"],
    ["traduis-moi bonne nuit en japonais", "bonne nuit", null, "ja"],
    ["traduire en anglais : bonne nuit", "bonne nuit", null, "en"],
    ["traduire « bonne nuit » en allemand", "bonne nuit", null, "de"],
    ["traduction de bonjour en anglais", "bonjour", null, "en"],
    ["comment dit-on merci en espagnol", "merci", null, "es"],
    ["comment dit on merci en espagnol", "merci", null, "es"],
    ["comment on dit merci en japonais", "merci", null, "ja"],
    ["comment dire merci en japonais", "merci", null, "ja"],
    ["comment se dit merci en japonais", "merci", null, "ja"],
    ["comment écrire merci en arabe", "merci", null, "ar"],
    ["comment ecrire merci en arabe", "merci", null, "ar"],
    ["comment on dit en anglais bonne nuit", "bonne nuit", null, "en"],
    ["comment dit-on 'merci' en néerlandais ?", "merci", null, "nl"],
    ["comment dit-on merci en neerlandais", "merci", null, "nl"],
    ["que veut dire hello en français", "hello", null, "fr"],
    ["que signifie danke en francais", "danke", null, "fr"],
    ["bonjour en anglais", "bonjour", null, "en"],
    ["Bonjour en Anglais ?", "Bonjour", null, "en"],
    ["merci beaucoup en espagnol", "merci beaucoup", null, "es"],
    ["je t’aime en italien", "je t'aime", null, "it"],
    ["hello en français", "hello", null, "fr"],
    ["hello traduction", "hello", null, null],
    ["thank you traduction", "thank you", null, null],
    ["merci traduction anglais", "merci", null, "en"],
    ["merci traduction en espagnol", "merci", null, "es"],
  ])("French: %s", (query, text, source, target) => {
    expect(parseQuery(query)).toEqual({ text, source, target, lang: "fr" });
  });

  test("English wording keeps the page language", () => {
    expect(parseQuery("translate hello into Spanish").lang).toBeUndefined();
    expect(parseQuery("how do you say thank you in japanese").lang).toBeUndefined();
  });

  test("never triggers without a LibreTranslate URL", () => {
    _setup({});
    expect(slot.trigger("translate tranquille")).toBe(false);
  });

  test.each([
    "translate",
    "translation agency",
    "translator jobs",
    "google translate",
    "translate.google.com",
    "tranquille in english",
    "translate english to french",
    "traduction anglais français",
    "how do you say",
    "weather tomorrow",
    "traduction",
    "traduire",
    "traduction en anglais",
    "comment dit-on",
    "agence de traduction",
    "logiciel de traduction",
    "google traduction",
    "traduction google",
    "deepl traduction",
    "master traduction",
    "cours en anglais",
    "films en anglais",
    "série en anglais",
    "apprendre en anglais",
    "parler en anglais",
    "écrire une lettre en anglais",
    "vivre en espagne",
    "voyage en grèce",
    "1 2 3 en anglais",
    "la vie en rose",
  ])("ignores %s", (query) => {
    _setup();
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-translate rendering", () => {
  test("renders nothing until the URL is set", async () => {
    _setup({});
    const fetch = libre(FR_TO_EN);
    expect((await slot.execute("translate tranquille", fakeContext({ fetch }))).html).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });

  test("detects the language, translates to the visitor's language and adds Wiktionary meanings", async () => {
    _setup();
    const fetch = libre(FR_TO_EN, [[/en\.wiktionary\.org\/api\/rest_v1\/page\/definition\/tranquille$/, TRANQUILLE_WIKI]]);
    expect(slot.trigger("translate tranquille")).toBe(true);
    const out = await slot.execute("translate tranquille", fakeContext({ fetch }));
    const html = resolveTemplates(out.html, bank);
    const call = fetch.calls.find((c) => c.url.endsWith("/translate"));
    expect(call.url).toBe("http://lt.local:5000/translate");
    expect(call.init.method).toBe("POST");
    expect(_body(call.init)).toEqual({ q: "tranquille", source: "auto", target: "en", format: "text", alternatives: 3, api_key: "secret-key" });
    expect(html).not.toContain("secret-key");
    expect(html).toContain('data-tk="translate"');
    expect(html).toContain('data-q="tranquille" data-source="fr" data-target="en"');
    expect(html).toContain('<option value="fr" selected>French</option>');
    expect(html).toContain('<option value="en" selected>English</option>');
    expect(html).toContain('<option value="ja">Japanese</option>');
    expect(html).not.toContain('value="auto"');
    expect(html).toContain('<div class="tk-tr-pane" data-role="text" lang="fr">tranquille</div>');
    expect(html).toContain('<div class="tk-tr-pane tk-on" data-role="result" lang="en" aria-live="polite">calm</div>');
    expect(html).toContain('<p class="tk-p tk-tr-also">Also: quiet, tranquil, still, peaceful, serene.</p>');
    expect(html).toContain('aria-label="Swap languages"');
    expect(html).toContain('Your LibreTranslate · <a href="https://en.wiktionary.org/wiki/tranquille#French"');
    expect(html).toContain('<button type="button" class="tk-src-action" data-listen>Listen</button>');
  });

  test("switches to the second language when the text is already in the visitor's language", async () => {
    _setup();
    const fetch = libre(FR_TO_EN, [[/wiktionary/, TRANQUILLE_WIKI]]);
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-translate", "fr") });
    const out = await slot.execute("translate tranquille", fakeContext({ fetch, locale: "fr-FR" })).finally(() => {
      slot.t = t;
    });
    const html = out.html;
    const bodies = fetch.calls.filter((c) => c.url.endsWith("/translate")).map((c) => _body(c.init));
    expect(bodies.map((b) => [b.source, b.target])).toEqual([
      ["auto", "fr"],
      ["fr", "en"],
    ]);
    expect(html).toContain('<option value="fr" selected>Français</option>');
    expect(html).toContain('<option value="en" selected>Anglais</option>');
    expect(html).toContain(">calm</div>");
    expect(html).toContain("quiet, tranquil, still, peaceful, serene.</p>");
    expect(html).toContain("Votre LibreTranslate");
    expect(html).toContain("Écouter");
  });

  test("a French query on an English page translates into French and answers in French", async () => {
    _setup();
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-translate", "fr") });
    try {
      const fetch = libre((body) => ({ translatedText: body.target === "fr" ? "bonjour" : "hello", detectedLanguage: { language: "en", confidence: 90 } }));
      const out = await slot.execute("traduire hello", fakeContext({ fetch, locale: "en-US" }));
      const html = out.html;
      expect(_body(fetch.calls.find((c) => c.url.endsWith("/translate")).init)).toMatchObject({ q: "hello", source: "auto", target: "fr" });
      expect(html).not.toContain("{{ t:");
      expect(html).toContain('data-q="hello" data-source="en" data-target="fr"');
      expect(html).toContain('aria-label="Traduction"');
      expect(html).toContain('<span class="tk-sr">Traduire depuis</span>');
      expect(html).toContain('<option value="en" selected>Anglais</option>');
      expect(html).toContain('<option value="fr" selected>Français</option>');
      expect(html).toContain('<option value="ja">Japonais</option>');
      expect(html).toContain('aria-label="Inverser les langues"');
      expect(html).toContain('lang="fr" aria-live="polite">bonjour</div>');
      expect(html).toContain("Votre LibreTranslate");
      expect(html).toContain(">Écouter</button>");
    } finally {
      slot.t = t;
    }
  });

  test("\"bonjour en anglais\" translates to English with French labels and Wiktionary meanings", async () => {
    _setup();
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-translate", "fr") });
    try {
      const fetch = libre(FR_TO_EN, [[/en\.wiktionary\.org\/api\/rest_v1\/page\/definition\/bonjour$/, TRANQUILLE_WIKI]]);
      expect(slot.trigger("bonjour en anglais")).toBe(true);
      const html = (await slot.execute("bonjour en anglais", fakeContext({ fetch, locale: "en-US" }))).html;
      const bodies = fetch.calls.filter((c) => c.url.endsWith("/translate")).map((c) => _body(c.init));
      expect(bodies.map((b) => [b.q, b.source, b.target])).toEqual([["bonjour", "auto", "en"]]);
      expect(html).toContain('<option value="fr" selected>Français</option>');
      expect(html).toContain('<option value="en" selected>Anglais</option>');
      expect(html).toContain('<p class="tk-p tk-tr-also">Aussi : quiet, tranquil, still, peaceful, serene.</p>');
    } finally {
      slot.t = t;
    }
  });

  test("an explicit target skips Wiktionary and the second language", async () => {
    _setup({ url: URL_SETTING });
    const fetch = libre(() => ({ translatedText: "hola", detectedLanguage: { language: "en", confidence: 80 } }));
    const out = await slot.execute("translate hello into Spanish", fakeContext({ fetch }));
    const html = resolveTemplates(out.html, bank);
    expect(fetch.calls.some((c) => c.url.includes("wiktionary"))).toBe(false);
    expect(_body(fetch.calls.find((c) => c.url.endsWith("/translate")).init)).toEqual({
      q: "hello",
      source: "auto",
      target: "es",
      format: "text",
      alternatives: 3,
    });
    expect(html).toContain('lang="es" aria-live="polite">hola</div>');
    expect(html).not.toContain("tk-tr-also");
    expect(html).not.toContain("Wiktionary");
  });

  test("a slow Wiktionary does not hold back a translation LibreTranslate already gave", async () => {
    const before = { ...mod.timing };
    mod.timing.glossMs = 30;
    let release;
    const held = new Promise((resolve) => {
      release = resolve;
    });
    const fetch = libre(FR_TO_EN, [[/en\.wiktionary\.org/, async () => {
      await held;
      return TRANQUILLE_WIKI;
    }]]);
    _setup(undefined, fetch);
    try {
      const started = Date.now();
      const html = resolveTemplates((await slot.execute("translate tranquille to english", fakeContext({ fetch }))).html, bank);
      expect(Date.now() - started).toBeLessThan(1000);
      expect(html).toContain('aria-live="polite">calm</div>');
      expect(html).not.toContain("data-pending");
      expect(html).toContain("quiet");
      expect(html).not.toContain("Wiktionary");
    } finally {
      release();
      Object.assign(mod.timing, before);
    }
  });

  test("shows the card while a slow LibreTranslate works, for the browser to finish", async () => {
    const before = mod.timing.slowMs;
    mod.timing.slowMs = 20;
    let release;
    const held = new Promise((resolve) => {
      release = resolve;
    });
    const fetch = libre(async (body) => {
      await held;
      return FR_TO_EN(body);
    });
    _setup(undefined, fetch);
    await slot.execute("translate tranquille to english", fakeContext({ fetch })); // fills the language cache
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-translate", "fr") });
    const started = Date.now();
    const pending = slot.execute("translate tranquille", fakeContext({ fetch, locale: "fr-FR" }));
    const out = await pending.finally(() => {
      slot.t = t;
      mod.timing.slowMs = before;
    });
    release();
    expect(Date.now() - started).toBeLessThan(1000);
    const html = out.html;
    expect(html).toContain('data-q="tranquille"');
    expect(html).toContain('data-source="auto"');
    expect(html).toContain('data-target="fr"');
    expect(html).toContain("data-pending");
    expect(html).toContain('data-alt="en"');
    expect(html).toContain('data-failed="La traduction n\'est pas disponible pour le moment."');
    expect(html).toContain('class="tk-tr-pane tk-on tk-tr-wait"');
    expect(html).toContain("Traduction…</div>");
    expect(html).toContain('<option value="auto" selected>Détecter la langue</option>');
  }, 4000);

  test("an unsure guess means the visitor's own language, unless that is English", async () => {
    // LibreTranslate guesses Spanish for "calme" at 45 %, and translates it as Spanish.
    const CALME = (body) =>
      body.source === "auto"
        ? { translatedText: body.target === "en" ? "calm down" : "calme-toi", detectedLanguage: { language: "es", confidence: 45 }, alternatives: [] }
        : { translatedText: body.target === "en" ? "calm" : "calme", alternatives: [] };
    const fr = libre(CALME, [[/wiktionary/, {}]]);
    _setup(undefined, fr);
    const out = await slot.execute("translate calme", fakeContext({ fetch: fr, locale: "fr-FR" }));
    expect(fr.calls.filter((c) => c.url.endsWith("/translate")).map((c) => [_body(c.init).source, _body(c.init).target])).toEqual([
      ["auto", "fr"],
      ["fr", "en"],
    ]);
    expect(out.html).toContain(">calm</div>");
    expect(out.html).toContain('data-source="fr"');

    const en = libre(CALME, [[/wiktionary/, {}]]);
    _setup(undefined, en);
    const english = await slot.execute("translate calme", fakeContext({ fetch: en, locale: "en-US" }));
    expect(en.calls.filter((c) => c.url.endsWith("/translate")).length).toBe(1);
    expect(english.html).toContain(">calm down</div>");
    expect(english.html).toContain('data-source="es"');

    const sure = libre((body) => ({ translatedText: "gracias", detectedLanguage: { language: "es", confidence: 90 }, alternatives: [] }));
    _setup(undefined, sure);
    const confident = await slot.execute("translate gracias", fakeContext({ fetch: sure, locale: "fr-FR" }));
    expect(sure.calls.filter((c) => c.url.endsWith("/translate")).length).toBe(1);
    expect(confident.html).toContain('data-source="es"');
  });

  test("a quick LibreTranslate never leaves a pending card", async () => {
    const fetch = libre(FR_TO_EN);
    _setup(undefined, fetch);
    const out = await slot.execute("translate tranquille", fakeContext({ fetch }));
    expect(out.html).not.toContain("data-pending");
    expect(out.html).toContain(">calm</div>");
  });

  test("renders nothing for a language the instance does not offer, or when LibreTranslate fails", async () => {
    _setup();
    const fetch = libre(() => ({ translatedText: "x" }));
    expect((await slot.execute("translate hello into esperanto", fakeContext({ fetch }))).html).toBe("");
    _setup();
    const failing = libre(() => new Response('{"error":"Invalid API key"}', { status: 403 }));
    expect((await slot.execute("translate hello into german", fakeContext({ fetch: failing }))).html).toBe("");
  });

  test("still renders when the language list is unavailable", async () => {
    _setup();
    const fetch = fakeFetch([
      ["lt.local:5000/languages", new Response("down", { status: 500 })],
      ["lt.local:5000/translate", { translatedText: "Guten Morgen", detectedLanguage: { language: "en", confidence: 90 } }],
    ]);
    const out = await slot.execute("translate good morning to german", fakeContext({ fetch }));
    const html = resolveTemplates(out.html, bank);
    expect(html).toContain('<option value="en" selected>English</option>');
    expect(html).toContain('<option value="de" selected>German</option>');
    expect(html).toContain(">Guten Morgen</div>");
  });
});

describe("trankil-translate route", () => {
  test("is unavailable until configured", async () => {
    _setup({}, libre(FR_TO_EN));
    expect((await callRoute(routes, "get", "/translate", { q: "hello", target: "fr" })).status).toBe(503);
  });

  test("validates its input", async () => {
    _setup(undefined, libre(FR_TO_EN));
    expect((await callRoute(routes, "get", "/translate", { q: "", target: "fr" })).status).toBe(400);
    expect((await callRoute(routes, "get", "/translate", { q: "x".repeat(501), target: "fr" })).status).toBe(400);
    expect((await callRoute(routes, "get", "/translate", { q: "hello", target: "../etc" })).status).toBe(400);
    expect((await callRoute(routes, "get", "/translate", { q: "hello", target: "eo" })).status).toBe(400);
    expect((await callRoute(routes, "get", "/translate", { q: "hello", source: "xx", target: "fr" })).status).toBe(400);
  });

  test("translates through the server and never exposes the key", async () => {
    const fetch = libre(FR_TO_EN);
    _setup(undefined, fetch);
    const { status, body } = await callRoute(routes, "get", "/translate", { q: "tranquille", source: "fr", target: "en" });
    expect(status).toBe(200);
    expect(body).toEqual({ ok: true, text: "calm", source: "fr", target: "en" });
    expect(_body(fetch.calls.find((c) => c.url.endsWith("/translate")).init).api_key).toBe("secret-key");
    const same = await callRoute(routes, "get", "/translate", { q: "hello", source: "en", target: "en" });
    expect(same.body).toEqual({ ok: true, text: "hello", source: "en", target: "en" });
  });

  test("switches to the second language when the text is already in the target language", async () => {
    const fetch = libre(FR_TO_EN);
    _setup(undefined, fetch);
    const { status, body } = await callRoute(routes, "get", "/translate", { q: "tranquille", source: "auto", target: "fr", alt: "en" });
    expect(status).toBe(200);
    expect(body).toEqual({ ok: true, text: "calm", source: "fr", target: "en" });
    const bodies = fetch.calls.filter((c) => c.url.endsWith("/translate")).map((c) => _body(c.init));
    expect(bodies.map((b) => [b.source, b.target])).toEqual([
      ["auto", "fr"],
      ["fr", "en"],
    ]);
    const direct = await callRoute(routes, "get", "/translate", { q: "tranquille", source: "fr", target: "en", alt: "de" });
    expect(direct.body).toEqual({ ok: true, text: "calm", source: "fr", target: "en" });
    expect((await callRoute(routes, "get", "/translate", { q: "tranquille", target: "en", alt: "../x" })).status).toBe(400);
  });

  test("treats an unsure guess as the visitor's language when given a second language", async () => {
    const fetch = libre((body) =>
      body.source === "auto"
        ? { translatedText: "calme-toi", detectedLanguage: { language: "es", confidence: 45 } }
        : { translatedText: "calm" },
    );
    _setup(undefined, fetch);
    const { body } = await callRoute(routes, "get", "/translate", { q: "calme", source: "auto", target: "fr", alt: "en" });
    expect(body).toEqual({ ok: true, text: "calm", source: "fr", target: "en" });
    const plain = await callRoute(routes, "get", "/translate", { q: "calme", source: "auto", target: "fr" });
    expect(plain.body).toEqual({ ok: true, text: "calme-toi", source: "es", target: "fr" });
  });

  test("reports upstream failures", async () => {
    _setup(undefined, libre(() => new Response("boom", { status: 500 })));
    expect((await callRoute(routes, "get", "/translate", { q: "hello", target: "fr" })).status).toBe(502);
  });

  test("routes are rate limited", () => {
    expect(routes.every((r) => r.rateLimit === true)).toBe(true);
    expect(mod.slot.settingsSchema.find((f) => f.key === "apiKey").secret).toBe(true);
  });
});

describe("trankil-translate tools for AI mode", () => {
  const tools = async (fetch, settings = { url: URL_SETTING, apiKey: "secret-key" }) => {
    slot.configure(settings);
    return (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools;
  };

  test("offers translate in the translate group, only once a LibreTranslate is set", async () => {
    const offered = await tools(libre(FR_TO_EN));
    expect(Object.keys(offered)).toEqual(["translate"]);
    expect(offered.translate.group).toBe("translate");
    expect(offered.translate.available({ authenticated: false })).toBe(true);
    expect(offered.translate.call({ text: "tranquille", target: "en" })).toBe('translate("tranquille", to: "en")');
    expect(offered.translate.call({ text: "tranquille", target: "en", source: "fr" })).toBe('translate("tranquille", to: "en", from: "fr")');
    slot.configure({});
    expect(offered.translate.available({ authenticated: true })).toBe(false);
  });

  test("translates through the configured server, detecting the source, and keeps the key on the server", async () => {
    const fetch = libre(FR_TO_EN);
    const { translate } = await tools(fetch);
    const out = await translate.run({ text: "tranquille", target: "en" }, aiContext());
    const call = fetch.calls.find((c) => c.url.endsWith("/translate"));
    expect(call.url).toBe("http://lt.local:5000/translate");
    expect(_body(call.init)).toEqual({ q: "tranquille", source: "auto", target: "en", format: "text", api_key: "secret-key" });
    expect(out.text).toBe("Translated from French (fr) into English (en) by the user's LibreTranslate:\ncalm");
    expect(out.summary).toBe("French → English: calm");
    expect(out.sources).toBeUndefined();
    expect(JSON.stringify(out)).not.toContain("secret-key");
  });

  test("takes language names as well as codes, sums up in French, and says plainly when a language is not offered", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-translate", "fr") });
    try {
      const fetch = libre(FR_TO_EN);
      const { translate } = await tools(fetch);
      const out = await translate.run({ text: "calm", target: "French", source: "English" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(_body(fetch.calls.find((c) => c.url.endsWith("/translate")).init)).toMatchObject({ source: "en", target: "fr" });
      expect(out.summary).toBe("Anglais → Français : tranquille");
      const none = await translate.run({ text: "hello", target: "eo" }, aiContext({ locale: "fr-FR" }));
      expect(none.text).toBe('The user\'s LibreTranslate does not offer the language "eo". It offers: en (English), fr (French), es (Spanish), de (German), ja (Japanese).');
      expect(none.summary).toBe("Pas de traduction vers « eo »");
      expect((await translate.run({ text: "hello", target: "en", source: "en" }, aiContext())).text).toBe("The text is already in English (en): nothing to translate.");
      expect((await translate.run({ target: "en" }, aiContext())).text).toBe("Call translate with the text to translate.");
      expect(fetch.calls.filter((c) => c.url.endsWith("/translate"))).toHaveLength(1);
    } finally {
      slot.t = t;
    }
  });

  test("passes AI mode's cancellation on to the server request", async () => {
    let seen = null;
    const fetch = fakeFetch([
      ["lt.local:5000/languages", LANGUAGES],
      ["lt.local:5000/translate", (url, init) => ((seen = init.signal), FR_TO_EN(_body(init)))],
    ]);
    const offered = await tools(fetch);
    const stop = new AbortController();
    const run = offered.translate.run({ text: "tranquille", target: "en" }, aiContext({ signal: stop.signal }));
    stop.abort();
    await run;
    expect(seen.aborted).toBe(true);
  });

  test("throws when the server fails or answers nothing", async () => {
    const { translate } = await tools(libre(() => new Response("down", { status: 502 })));
    await expect(translate.run({ text: "tranquille", target: "en" }, aiContext())).rejects.toThrow();
    const empty = await tools(libre(() => ({ translatedText: "" })));
    await expect(empty.translate.run({ text: "tranquille", target: "en" }, aiContext())).rejects.toThrow();
  });
});
