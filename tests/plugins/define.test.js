import { describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-define");
const { parseQuery } = mod;

const SERENE_DEF = {
  en: [
    {
      partOfSpeech: "Adjective",
      language: "English",
      definitions: [
        {
          definition:
            '<a rel="mw:WikiLink" href="/wiki/calm#Adjective" title="calm">Calm</a>, <a rel="mw:WikiLink" href="/wiki/peaceful" title="peaceful">peaceful</a>, <a rel="mw:WikiLink" href="/wiki/unruffled" title="unruffled">unruffled</a>.',
          parsedExamples: [{ example: "She looked at her students with joviality and a <b>serene</b> mentality." }],
          examples: ["She looked at her students with joviality and a <b>serene</b> mentality."],
        },
        {
          definition:
            'Without <a rel="mw:WikiLink" href="/wiki/worry" title="worry">worry</a> or <a rel="mw:WikiLink" href="/wiki/anxiety" title="anxiety">anxiety</a>; <a rel="mw:WikiLink" href="/wiki/unaffected" title="unaffected">unaffected</a> by <a rel="mw:WikiLink" href="/wiki/disturbance" title="disturbance">disturbance</a>.',
        },
        {
          definition:
            '<span class="usage-label-sense" about="#mwt17" typeof="mw:Transclusion"></span> <a rel="mw:WikiLink" href="/wiki/fair#Adjective" title="fair">Fair</a> and <a rel="mw:WikiLink" href="/wiki/unclouded" title="unclouded">unclouded</a> (as of the <a rel="mw:WikiLink" href="/wiki/sky#Noun" title="sky">sky</a>); <a rel="mw:WikiLink" href="/wiki/clear#Adjective" title="clear">clear</a>.',
        },
        {
          definition:
            '<span class="use-with-mention" about="#mwt21" typeof="mw:Transclusion">Used as part of certain titles, originally to indicate sovereignty or independence.</span>',
          examples: ["Her <b>Serene</b> Highness"],
        },
      ],
    },
    { partOfSpeech: "Noun", language: "English", definitions: [{ definition: "" }] },
    {
      partOfSpeech: "Verb",
      language: "English",
      definitions: [
        {
          definition:
            '<span class="usage-label-sense" about="#mwt141" typeof="mw:Transclusion"></span> To <a rel="mw:WikiLink" href="/wiki/make#Verb" title="make">make</a> <a rel="mw:WikiLink" href="/wiki/serene#Adjective" class="mw-selflink-fragment">serene</a>.',
        },
      ],
    },
    { partOfSpeech: "Noun", language: "English", definitions: [{ definition: "Serenity; clearness; calmness." }] },
  ],
  nl: [{ partOfSpeech: "Adjective", language: "Dutch", definitions: [{ definition: "inflection of sereen" }] }],
};

const SERENE_WIKI = `{{also|Serene|serené}}
==English==

===Pronunciation===
* {{IPA|en|/səˈɹiːn/|a=RP,AU,NZ}}
* {{IPA|en|/səˈɹin/|a=GA}}
** {{audio|en|en-us-serene.ogg|a=US}}

===Etymology 1===
From {{inh|en|enm|-}}, borrowed from {{der|en|la|serēnus||clear, cloudless, untroubled}}. More text that is not shown.

====Adjective====
{{en-adj|more,er}}

# [[calm#Adjective|Calm]], [[peaceful]], [[unruffled]].
#: {{syn|en|cool-headed|placid<q:formal>|Thesaurus:calm}}
#: {{ux|en|She looked at her students with joviality and a '''serene''' mentality.}}
# Without [[worry]] or [[anxiety]]; [[unaffected]] by [[disturbance]].
#: {{syn|en|easygoing|unconcerned|Thesaurus:carefree}}

=====Synonyms=====
* {{l|en|tranquil}}, [[composed]]

==Dutch==

===Pronunciation===
* {{IPA|nl|/seːˈreːnə/}}
#: {{syn|nl|kalm}}
`;

const TRANQUILLE_DEF = {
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
  la: [{ partOfSpeech: "Adverb", language: "Latin", definitions: [{ definition: "calmly, quietly" }] }],
};

const RAPIDE_FR = `== {{langue|fr}} ==
=== {{S|étymologie}} ===
:{{date|lang=fr}} Du {{étyl|la|fr|mot=rapidus|sens=[[violent]]}}.

=== {{S|adjectif|fr}} ===
{{fr-rég|ʁa.pid|mf=1}}
'''rapide''' {{pron|ʁa.pid|fr}} {{mf}}
# Qui se [[mouvoir|meut]] avec [[vitesse]].
#* {{exemple | lang=fr | Une marche '''rapide'''.}}
# {{par extension}} Qui se fait avec vitesse.
# {{figuré|fr}} [[animé|Animé]], [[vif]], [[entrainant]].
#* {{exemple | lang=fr
 | Un style '''rapide'''.
 | source={{w|Quelqu’un}}}}

==== {{S|synonymes}} ====
{{(}}
* [[bref]]
* [[prompt]]
* [[véloce]]
{{)}}

==== {{S|traductions}} ====
* {{T|en}} : {{trad+|en|fast}}

=== {{S|nom|fr}} ===
'''rapide''' {{pron|ʁa.pid|fr}} {{m}}
# {{lexique|géographie|fr}} Partie d’un [[cours d’eau]] qui descend très vite.

== {{langue|it}} ==
=== {{S|adjectif|it}} ===
# [[rapide#fr|Rapide]].
`;

const RAISON_FR = `== {{langue|fr}} ==
=== {{S|étymologie}} ===
: Composé de ''[[raison]]'' et de ''[[être]]''.

=== {{S|nom|fr}} ===
'''raison d’être''' {{pron|ʁɛ.zɔ̃ d‿ɛtʁ|fr}} {{f}}
# [[raison|Raison]] pour laquelle une [[personne]] ou un objet [[vivre|vit]], ou [[exister|existe]].<ref>Une note.</ref>
`;

const SERENDIPITY_FR = `== {{langue|en}} ==
=== {{S|nom|en}} ===
'''serendipity''' {{pron|ˌsɛɹ.ənˈdɪp.ɪ.ti|en}}
# [[sérendipité|Sérendipité]].
`;

const FR_RAW = /fr\.wiktionary\.org\/w\/index\.php\?title=/;
const REST = /en\.wiktionary\.org\/api\/rest_v1\/page\/definition\//;
const RAW = /en\.wiktionary\.org\/w\/index\.php\?title=/;
const FR_SEARCH = /fr\.wiktionary\.org\/w\/api\.php\?action=query&list=search/;

const _fresh = () => slot.init(fakePluginContext());

describe("trankil-define parsing", () => {
  test.each([
    ["define serene", { word: "serene", lang: "en" }],
    ["Define: serene", { word: "serene", lang: "en" }],
    ["define ad hoc", { word: "ad hoc", lang: "en" }],
    ["definition of serene", { word: "serene", lang: "en" }],
    ["meaning of serendipity?", { word: "serendipity", lang: "en" }],
    ["what does serene mean?", { word: "serene", lang: "en" }],
    ["what is the meaning of quixotic", { word: "quixotic", lang: "en" }],
    ["serene meaning", { word: "serene", lang: "en" }],
    ["define \u201cserene\u201d", { word: "serene", lang: "en" }],
    ["définition serein", { word: "serein", lang: "fr" }],
    ["définition de tranquille", { word: "tranquille", lang: "fr" }],
    ["définir flâner", { word: "flâner", lang: "fr" }],
    ["sens d'éphémère", { word: "éphémère", lang: "fr" }],
    ["que veut dire trankil", { word: "trankil", lang: "fr" }],
    ["signification de raison d'être", { word: "raison d'être", lang: "fr" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    ["synonyme de rapide", "rapide"],
    ["synonymes rapide", "rapide"],
    ["Synonyme du mot rapide", "rapide"],
    ["rapide synonyme", "rapide"],
    ["sinonyme rapide", "rapide"],
    ["synonime de rapide", "rapide"],
    ["définition sérendipité", "sérendipité"],
    ["DÉFINITION ÉPHÉMÈRE", "ÉPHÉMÈRE"],
    ["définition de la procrastination", "procrastination"],
    ["definition du mot procrastiner", "procrastiner"],
    ["définir éphémère", "éphémère"],
    ["definir ephemere", "ephemere"],
    ["que veut dire procrastiner", "procrastiner"],
    ["que veut dire le mot ubuesque ?", "ubuesque"],
    ["que signifie ubuesque", "ubuesque"],
    ["qu’est-ce que veut dire ubuesque", "ubuesque"],
    ["ça veut dire quoi ubuesque", "ubuesque"],
    ["ca veut dire quoi ubuesque", "ubuesque"],
    ["ubuesque ça veut dire quoi", "ubuesque"],
    ["procrastiner veut dire quoi", "procrastiner"],
    ["sens du mot ubuesque", "ubuesque"],
    ["signification de ubuesque", "ubuesque"],
    ["signification ubuesque", "ubuesque"],
    ["ubuesque signification", "ubuesque"],
    ["quelle est la définition de ubuesque", "ubuesque"],
    ["c'est quoi la signification d'éphémère", "éphémère"],
    ["comment prononcer ubuesque", "ubuesque"],
    ["comment se prononce ubuesque", "ubuesque"],
    ["prononciation de ubuesque", "ubuesque"],
    ["étymologie de sérendipité", "sérendipité"],
    ["etymologie de serendipite", "serendipite"],
    ["origine du mot sérendipité", "sérendipité"],
  ])("French: %s", (query, word) => {
    expect(parseQuery(query)).toEqual({ word, lang: "fr" });
  });

  test.each(["definition ephemere", "serene definition", "definition serene"])("%s takes the page's dictionary", (query) => {
    expect(parseQuery(query).lang).toBe("");
  });

  test.each([
    "define",
    "define:",
    "defined benefit plan",
    "definitely maybe",
    "define 404 error",
    "define the problem statement clearly",
    "meaning of life the universe and everything",
    "what does the fox say",
    "sens unique",
    "translation agency",
    "serene hotel booking",
    "weather tomorrow",
    "!define serene",
    "synonyme",
    "définition",
    "sens interdit",
    "sens de la vie",
    "le sens de la vie",
    "sens de l'humour",
    "signification des rêves",
    "signification prénom lucas",
    "signification couleur rouge",
    "origine de la vie",
    "prononciation anglaise",
    "prononciation de l'anglais",
    "que veut dire hello en anglais",
    "que signifie bonjour en espagnol",
    "dictionnaire larousse",
    "conjugaison être",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-define rendering", () => {
  test("an English word asked in English on a French page reads in English", async () => {
    _fresh();
    const fetch = fakeFetch([
      [REST, SERENE_DEF],
      [RAW, SERENE_WIKI],
    ]);
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-define", "fr") });
    try {
      const out = await slot.execute("define serene", fakeContext({ fetch, locale: "fr-FR" }));
      expect(out.html).not.toContain("{{ t:");
      expect(out.html).toContain('aria-label="Definition of serene"');
      expect(out.html).toContain("Wiktionary");
      expect(out.html).not.toContain("Wiktionnaire");
    } finally {
      slot.t = t;
    }
  });

  test("shows the word, IPA, meanings, synonyms, etymology and links to Wiktionary", async () => {
    _fresh();
    const fetch = fakeFetch([
      [REST, SERENE_DEF],
      [RAW, SERENE_WIKI],
    ]);
    const out = await slot.execute("define serene", fakeContext({ fetch }));
    const html = resolveTemplates(out.html, bank);
    expect(fetch.calls).toHaveLength(2);
    expect(fetch.calls[0].init.headers["Api-User-Agent"]).toBeTruthy();
    expect(html).toContain('data-tk="define"');
    expect(html).toContain('aria-label="Definition of serene"');
    expect(html).toContain('<h2 class="tk-h tk-def-word" lang="en">serene</h2>');
    expect(html).toContain("/səˈɹiːn/");
    expect(html).toContain('data-say="serene" data-lang="en"');
    expect(html).toContain('<p class="tk-lab">Adjective</p>');
    expect(html).toContain(
      '<li>Calm, peaceful, unruffled. <span class="tk-def-ex">“She looked at her students with joviality and a serene mentality.”</span></li>',
    );
    expect(html).toContain("<li>Fair and unclouded (as of the sky); clear.</li>");
    expect(html).not.toContain("sovereignty");
    expect(html).toContain('<p class="tk-lab">Verb</p>');
    expect(html).not.toContain("Serenity");
    expect(html).not.toContain("Dutch");
    expect(html).toContain('<a class="tk-chip" href="?q=define%20cool-headed">cool-headed</a>');
    expect(html).toContain(">placid</a>");
    expect(html).toContain(">composed</a>");
    expect(html).not.toContain("Thesaurus");
    expect(html).not.toContain("kalm");
    expect(html).toContain("From Middle English, borrowed from Latin <i>serēnus</i> (“clear, cloudless, untroubled”).</p>");
    expect(html).not.toContain("More text");
    expect(html).toContain('href="https://en.wiktionary.org/wiki/serene" target="_blank" rel="noopener noreferrer">Wiktionary</a>');
    expect(html).toContain(
      'href="https://en.wiktionary.org/wiki/serene#English" target="_blank" rel="noopener noreferrer">More meanings</a>',
    );
  });

  test("French phrasing falls back to the English Wiktionary's French entry when the French one fails", async () => {
    _fresh();
    const fetch = fakeFetch([
      [FR_RAW, new Response("nope", { status: 503 })],
      [REST, TRANQUILLE_DEF],
      [RAW, new Response("nope", { status: 503 })],
    ]);
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-define", "fr") });
    const out = await slot.execute("définition tranquille", fakeContext({ fetch, locale: "en-US" })).finally(() => {
      slot.t = t;
    });
    const html = out.html;
    expect(fetch.calls[0].url).toContain("fr.wiktionary.org");
    expect(html).toContain('lang="fr">tranquille</h2>');
    expect(html).toContain('<p class="tk-lab">Adjectif</p>');
    expect(html).toContain("<li>calm, quiet, tranquil, still, peaceful, serene</li>");
    expect(html).toContain("wiki/tranquille#French");
    expect(html).toContain("Plus de sens");
    expect(html).not.toContain("tk-def-ipa");
    expect(html).not.toContain("tk-def-ety");
    expect(html).not.toContain("tk-def-syn");
    expect(html).not.toContain("calmly");
  });

  test("a French query on an English page reads the French Wiktionary and answers in French", async () => {
    _fresh();
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-define", "fr") });
    try {
      const fetch = fakeFetch([[FR_RAW, RAPIDE_FR]]);
      const out = await slot.execute("synonyme de rapide", fakeContext({ fetch, locale: "en-US" }));
      const html = out.html;
      expect(fetch.calls.map((c) => c.url)).toEqual(["https://fr.wiktionary.org/w/index.php?title=rapide&action=raw"]);
      expect(html).not.toContain("{{ t:");
      expect(html).toContain('aria-label="Définition de rapide"');
      expect(html).toContain('<h2 class="tk-h tk-def-word" lang="fr">rapide</h2>');
      expect(html).toContain("\\ʁa.pid\\");
      expect(html).toContain('data-say="rapide" data-lang="fr"');
      expect(html).toContain('aria-label="Écouter la prononciation de rapide"');
      expect(html).toContain('<p class="tk-lab">Adjectif</p>');
      expect(html).toContain('<li>Qui se meut avec vitesse. <span class="tk-def-ex">“Une marche rapide.”</span></li>');
      expect(html).toContain("<li>(Par extension) Qui se fait avec vitesse.</li>");
      expect(html).toContain("<li>(Figuré) Animé, vif, entrainant.</li>");
      expect(html).toContain('<p class="tk-lab">Nom</p>');
      expect(html).toContain("<li>(Géographie) Partie d’un cours d’eau qui descend très vite.</li>");
      expect(html).not.toContain("fast");
      expect(html).toContain('role="group" aria-label="Synonymes"');
      expect(html).toContain('<a class="tk-chip" href="?q=d%C3%A9finir%20bref">bref</a>');
      expect(html).toContain(">véloce</a>");
      expect(html).toContain("Du latin <i>rapidus</i> (« violent »).</p>");
      expect(html).toContain('href="https://fr.wiktionary.org/wiki/rapide" target="_blank" rel="noopener noreferrer">Wiktionnaire</a>');
      expect(html).toContain('href="https://fr.wiktionary.org/wiki/rapide#Fran%C3%A7ais" target="_blank" rel="noopener noreferrer">Plus de sens</a>');
    } finally {
      slot.t = t;
    }
  });

  test("follows French Wiktionary redirects (straight apostrophes) and drops footnotes", async () => {
    _fresh();
    const fetch = fakeFetch([
      [/title=raison_d'%C3%AAtre&/, "#REDIRECT [[raison d’être]]\n"],
      [/title=raison_d%E2%80%99%C3%AAtre&/, RAISON_FR],
    ]);
    const out = await slot.execute("signification de raison d'être", fakeContext({ fetch }));
    expect(fetch.calls).toHaveLength(2);
    expect(out.html).toContain(">raison d’être</h2>");
    expect(out.html).toContain("<li>Raison pour laquelle une personne ou un objet vit, ou existe.</li>");
    expect(out.html).not.toContain("Une note");
    expect(out.html).toContain("Composé de <i>raison</i> et de <i>être</i>.");
  });

  test("an English word asked in French gets its French Wiktionary entry", async () => {
    _fresh();
    const fetch = fakeFetch([[FR_RAW, SERENDIPITY_FR]]);
    const out = await slot.execute("que veut dire serendipity", fakeContext({ fetch }));
    expect(out.html).toContain('lang="en">serendipity</h2>');
    expect(out.html).toContain("<li>Sérendipité.</li>");
    expect(out.html).toContain("wiki/serendipity#Anglais");
  });

  test("English wording keeps the English Wiktionary, an accentless query falls back to the French one", async () => {
    _fresh();
    const english = fakeFetch([
      [REST, TRANQUILLE_DEF],
      [RAW, ""],
    ]);
    expect((await slot.execute("define tranquille", fakeContext({ fetch: english }))).html).toContain("tranquil");
    expect(english.calls.every((c) => c.url.startsWith("https://en.wiktionary.org/"))).toBe(true);
    _fresh();
    const accentless = fakeFetch([
      [REST, new Response("{}", { status: 404 })],
      [RAW, new Response("", { status: 404 })],
      [FR_RAW, RAPIDE_FR.replace(/rapide/g, "ephemere")],
    ]);
    const out = await slot.execute("definition ephemere", fakeContext({ fetch: accentless }));
    expect(out.html).toContain('lang="fr">ephemere</h2>');
    expect(out.html).toContain("https://fr.wiktionary.org/wiki/ephemere");
  });

  test("an English word whose entry opens with a Translingual symbol shows its English meanings", async () => {
    _fresh();
    const fetch = fakeFetch([
      [REST, {
        en: [
          { partOfSpeech: "Symbol", language: "Translingual", definitions: [{ definition: "ISO 639-2 &amp; ISO 639-3 language code for Kirundi." }] },
          {
            partOfSpeech: "Verb",
            language: "English",
            definitions: [
              { definition: "To move swiftly.\n<ol><li>To move forward quickly upon two feet.", examples: ["Run, and you might still catch the train!"] },
              { definition: "To move forward quickly upon two feet.", examples: ["Run, and you might still catch the train!"] },
              { definition: "To move forward quickly upon two feet." },
            ],
          },
          { partOfSpeech: "Noun", language: "English", definitions: [{ definition: "Act or instance of running." }] },
        ],
      }],
      [RAW, ""],
    ]);
    const html = resolveTemplates((await slot.execute("define run", fakeContext({ fetch }))).html, bank);
    expect(html).toContain('<p class="tk-lab">Verb</p>');
    expect(html).toContain("<li>To move swiftly.</li>");
    expect(html).toContain('<li>To move forward quickly upon two feet. <span class="tk-def-ex">“Run, and you might still catch the train!”</span></li>');
    expect(html.match(/To move forward quickly/g)).toHaveLength(1);
    expect(html).toContain('<p class="tk-lab">Noun</p>');
    expect(html).not.toContain("Kirundi");
    expect(html).toContain("#English");
  });

  test("a French word typed without its accents finds the accented entry", async () => {
    _fresh();
    const fetch = fakeFetch([
      [/title=flaner&/, new Response("", { status: 404 })],
      [FR_SEARCH, { query: { search: [{ title: "flaner" }, { title: "Flâner" }, { title: "flâner" }, { title: "flânerie" }] } }],
      [/title=fl%C3%A2ner&/, RAPIDE_FR.replace(/rapide/g, "flâner")],
    ]);
    const out = await slot.execute("definition de flaner", fakeContext({ fetch }));
    expect(out.html).toContain('lang="fr">flâner</h2>');
    expect(out.html).toContain("https://fr.wiktionary.org/wiki/fl%C3%A2ner");
    expect(fetch.calls.find((c) => FR_SEARCH.test(c.url)).url).toEndWith("&srsearch=flaner");
    _fresh();
    const german = "== {{langue|de}} ==\n=== {{S|adjectif|de}} ===\n'''ephemere''' {{pron|ˌefeˈmeːʁə|de}}\n# ''Accusatif féminin singulier de'' [[ephemer]].\n";
    const notFrench = fakeFetch([
      [/title=ephemere&/, german],
      [FR_SEARCH, { query: { search: [{ title: "ephemere" }, { title: "éphémère" }, { title: "éphémères" }] } }],
      [/title=%C3%A9ph%C3%A9m%C3%A8re&/, RAPIDE_FR.replace(/rapide/g, "éphémère")],
    ]);
    const shown = (await slot.execute("que veut dire ephemere", fakeContext({ fetch: notFrench }))).html;
    expect(shown).toContain('lang="fr">éphémère</h2>');
    expect(shown).not.toContain("Accusatif");
    _fresh();
    const accented = fakeFetch([[/title=%C3%A9ph%C3%A9m%C3%A8re&/, RAPIDE_FR.replace(/rapide/g, "éphémère")]]);
    expect((await slot.execute("définition de éphémère", fakeContext({ fetch: accented }))).html).toContain(">éphémère</h2>");
    expect(accented.calls).toHaveLength(1);
  });

  test("French Wiktionary usage labels, regions and ordinal suffixes read as words", async () => {
    const { parseEntry } = await import("../../plugins/trankil-define/lib/frwiktionary.js");
    const entry = parseEntry(
      [
        "== {{langue|fr}} ==",
        "=== {{S|étymologie}} ===",
        ": Du verbe normand flaner, passé en français au <small>XIX{{e}}</small> siècle.",
        "",
        "=== {{S|verbe|fr}} ===",
        "'''flâner''' {{pron|flɑ.ne|fr}} {{i|fr}}",
        "# Se [[promener]] sans [[but]].",
        "# {{trans|fr}} {{Suisse|fr}} Donner, appliquer, sangler, flanquer.",
        "# {{pronl|fr}} {{Wikipédia}} Se donner.",
        "",
      ].join("\n"),
      "fr",
    );
    const texts = entry.parts[0].defs.map((d) => d.text);
    expect(texts).toContain("(Transitif) (Suisse) Donner, appliquer, sangler, flanquer.");
    expect(texts).toContain("(Pronominal) Se donner.");
    expect(entry.etymology.map((p) => p.t ?? p.i).join("")).toContain("au XIXe siècle");
  });

  test("falls back to the lowercase title and caches the entry", async () => {
    _fresh();
    const fetch = fakeFetch([
      [/definition\/Serene$/, new Response("{}", { status: 404 })],
      [/title=Serene&/, new Response("", { status: 404 })],
      [REST, SERENE_DEF],
      [RAW, SERENE_WIKI],
    ]);
    const first = await slot.execute("define Serene", fakeContext({ fetch }));
    expect(first.html).toContain(">serene</h2>");
    expect(fetch.calls).toHaveLength(4);
    await slot.execute("define Serene", fakeContext({ fetch }));
    expect(fetch.calls).toHaveLength(4);
  });

  test("renders nothing when Wiktionary has no entry or fails", async () => {
    _fresh();
    const missing = fakeFetch([
      [REST, new Response('{"type":"not_found"}', { status: 404 })],
      [RAW, new Response("", { status: 404 })],
    ]);
    expect((await slot.execute("define zzzqqq", fakeContext({ fetch: missing }))).html).toBe("");
    const empty = fakeFetch([
      [REST, { en: [{ partOfSpeech: "Noun", language: "English", definitions: [{ definition: "" }] }] }],
      [RAW, ""],
    ]);
    expect((await slot.execute("define blank", fakeContext({ fetch: empty }))).html).toBe("");
    const broken = fakeFetch([
      [
        /wiktionary/,
        () => {
          throw new Error("offline");
        },
      ],
    ]);
    expect((await slot.execute("define offline", fakeContext({ fetch: broken }))).html).toBe("");
  });

  test("every part-of-speech label exists in both locales", async () => {
    const fr = await readLocale("trankil-define", "fr");
    expect(Object.keys(fr["trankil-define-slot"].pos).sort()).toEqual(Object.keys(bank["trankil-define-slot"].pos).sort());
  });
});

describe("trankil-define: the define_word tool for AI mode", () => {
  const _tool = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.define_word;

  test("offers define_word in the dict group", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["define_word"]);
    expect(tools.define_word.group).toBe("dict");
    expect(tools.define_word.call({ word: "serene" })).toBe('define("serene")');
    expect(tools.define_word.call({ word: "rapide", dictionary: "fr" })).toBe('define("rapide", fr)');
    expect(tools.define_word.call({ word: "x", dictionary: "de" })).toBe('define("x")');
  });

  test("reads the English Wiktionary: meanings, pronunciation, synonyms, etymology and the page to cite", async () => {
    const fetch = fakeFetch([
      [REST, SERENE_DEF],
      [RAW, SERENE_WIKI],
    ]);
    const out = await (await _tool(fetch)).run({ word: "serene" }, aiContext());
    expect(fetch.calls.every((c) => c.url.startsWith("https://en.wiktionary.org/"))).toBe(true);
    expect(out.text.split("\n")[0]).toBe("serene (English)");
    expect(out.text).toContain("Pronunciation: /səˈɹiːn/");
    expect(out.text).toContain('Adjective\n  1. Calm, peaceful, unruffled. Example: "She looked at her students with joviality and a serene mentality."');
    expect(out.text).toContain("  3. Fair and unclouded (as of the sky); clear.");
    expect(out.text).toContain("Verb\n  1. To make serene.");
    expect(out.text).toContain("Synonyms: cool-headed, placid, easygoing, unconcerned, tranquil, composed");
    expect(out.text).toContain("Etymology: From Middle English, borrowed from Latin serēnus");
    expect(out.text).toContain("From the English Wiktionary");
    expect(out.summary).toBe("Definition of serene · Adjective, Verb");
    expect(out.sources).toEqual([{ title: "serene - Wiktionary", url: "https://en.wiktionary.org/wiki/serene", snippet: "Calm, peaceful, unruffled.", name: "Wiktionary" }]);
  });

  test("a French conversation reads the French Wiktionary first and sums up in French", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-define", "fr") });
    const fetch = fakeFetch([[FR_RAW, RAPIDE_FR]]);
    const out = await (await _tool(fetch)).run({ word: "rapide" }, aiContext({ locale: "fr-FR", lang: "fr" }));
    expect(fetch.calls.map((c) => c.url)).toEqual(["https://fr.wiktionary.org/w/index.php?title=rapide&action=raw"]);
    expect(out.summary).toBe("Définition de rapide · Adjectif, Nom");
    expect(out.text).toContain("Adjective\n  1. Qui se meut avec vitesse.");
    expect(out.text).toContain("Synonyms: bref, prompt, véloce");
    expect(out.text).toContain("French Wiktionary (written in French)");
    expect(out.sources[0]).toMatchObject({ url: "https://fr.wiktionary.org/wiki/rapide", name: "Wiktionnaire" });
  });

  test("an explicit dictionary reads only that one", async () => {
    const fetch = fakeFetch([
      [REST, TRANQUILLE_DEF],
      [RAW, ""],
    ]);
    const out = await (await _tool(fetch)).run({ word: "tranquille", dictionary: "en" }, aiContext({ locale: "fr-FR", lang: "fr" }));
    expect(fetch.calls.every((c) => c.url.startsWith("https://en.wiktionary.org/"))).toBe(true);
    expect(out.text).toContain("tranquille (French)");
    expect(out.text).toContain("1. calm, quiet, tranquil, still, peaceful, serene");
  });

  test("says plainly when neither Wiktionary has the word", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-define", "fr") });
    const fetch = fakeFetch([
      [REST, new Response('{"type":"not_found"}', { status: 404 })],
      [RAW, new Response("", { status: 404 })],
      [FR_RAW, new Response("", { status: 404 })],
      [FR_SEARCH, { query: { search: [] } }],
    ]);
    const tool = await _tool(fetch);
    const out = await tool.run({ word: "zzzqqq" }, aiContext());
    expect(out.text).toBe('No entry for "zzzqqq" in the English or the French Wiktionary: nothing found.');
    expect(out.summary).toBe("No dictionary entry for zzzqqq");
    expect(out.sources).toBeUndefined();
    expect((await tool.run({ word: "zzzqqq" }, aiContext({ locale: "fr-FR", lang: "fr" }))).summary).toBe("Aucune entrée de dictionnaire pour zzzqqq");
    expect((await tool.run({ word: "  12 " }, aiContext())).text).toContain("Call define_word with a word");
  });

  test("throws when Wiktionary fails, so AI mode reports the tool failed", async () => {
    const offline = fakeFetch([
      [
        /wiktionary/,
        () => {
          throw new Error("offline");
        },
      ],
    ]);
    await expect((await _tool(offline)).run({ word: "serene" }, aiContext())).rejects.toThrow();
    const down = fakeFetch([[/wiktionary/, new Response("busy", { status: 503 })]]);
    await expect((await _tool(down)).run({ word: "serene" }, aiContext())).rejects.toThrow("Wiktionary did not answer");
  });

  test("caps the word it sends", async () => {
    const fetch = fakeFetch([
      [REST, new Response("{}", { status: 404 })],
      [RAW, new Response("", { status: 404 })],
      [FR_RAW, new Response("", { status: 404 })],
      [FR_SEARCH, { query: { search: [] } }],
    ]);
    await (await _tool(fetch)).run({ word: "a".repeat(500) }, aiContext());
    expect(fetch.calls.every((c) => !c.url.includes("a".repeat(61)))).toBe(true);
  });
});
