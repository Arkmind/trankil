import { beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-stackoverflow");
const { parseQuery, renderAnswer } = mod;
const { pickBlocks, decode } = await import("../../plugins/trankil-stackoverflow/lib/answer.js");

const TITLE = "Remove duplicate values from a JavaScript array";

const ANSWERS = {
  items: [
    {
      owner: { display_name: "georg", link: "https://stackoverflow.com/users/989121/georg" },
      is_accepted: false,
      score: 6307,
      answer_id: 9229821,
      question_id: 9229645,
      content_license: "CC BY-SA 4.0",
      title: TITLE,
      link: "https://stackoverflow.com/questions/9229645/remove-duplicate-values-from-a-javascript-array/9229821#9229821",
      body: `<h2>TL;DR</h2>
<p>Using the <a href="https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Set" rel="noreferrer">Set</a> constructor and the <a href="https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Spread_syntax" rel="noreferrer">spread syntax</a>:</p>
<pre><code>uniq = [...new Set(array)];
</code></pre>
<p><em>( Note that var <code>uniq</code> will be an array...  <code>new Set()</code> turns it into a set, but [... ] turns it back into an array again )</em></p>
<hr />
<h2>&quot;Smart&quot; but naïve way</h2>
<pre><code>uniqueArray = a.filter(function(item, pos) {
    return a.indexOf(item) == pos;
})
</code></pre>`,
    },
    {
      owner: { display_name: "Roman Bataev", link: "https://stackoverflow.com/users/73432/roman-bataev" },
      is_accepted: true,
      score: 518,
      answer_id: 9229932,
      question_id: 9229645,
      content_license: "CC BY-SA 3.0",
      title: TITLE,
      body: `<p>Quick and dirty using jQuery:</p>\n\n<pre><code>var names = ["Mike","Matt","Nancy"];\nvar uniqueNames = [];\n</code></pre>`,
    },
  ],
  has_more: true,
  quota_max: 300,
  quota_remaining: 298,
};

const GIT_ANSWERS = {
  items: [
    {
      owner: { display_name: "Esko Luontola", link: "https://stackoverflow.com/users/62130/esko-luontola" },
      is_accepted: true,
      score: 30185,
      answer_id: 927386,
      question_id: 927358,
      content_license: "CC BY-SA 4.0",
      title: "How do I undo the most recent local commits in Git?",
      body: `<h2>Undo a commit &amp; redo</h2>
<pre class="lang-bash prettyprint-override"><code>$ git commit -m &quot;Something terribly misguided&quot; # (0: Your Accident)
$ git reset HEAD~                              # (1)
</code></pre>
<ol>
<li><a href="https://git-scm.com/docs/git-reset" rel="noreferrer"><code>git reset</code></a> is the command responsible for the <strong>undo</strong>.</li>
<li>Make corrections to working tree files.</li>
</ol>`,
    },
  ],
  quota_remaining: 290,
};

const SEARCH = {
  items: [
    { question_id: 1, title: "Unrelated &quot;thing&quot; about arrays", accepted_answer_id: 2, score: 3 },
    { question_id: 9229645, title: TITLE, accepted_answer_id: 9229932, score: 2550 },
  ],
  quota_remaining: 299,
};

const RESULTS = [
  { title: "Some blog", url: "https://example.com/js-dedupe", snippet: "", source: "x", score: 9, sources: [] },
  { title: "javascript - Remove duplicate values from a JS array - Stack Overflow", url: "https://stackoverflow.com/questions/9229645/remove-duplicate-values-from-a-javascript-array", snippet: "", source: "x", score: 8, sources: [] },
];

const se = (extra = []) =>
  fakeFetch([
    ...extra,
    [/api\.stackexchange\.com\/2\.3\/questions\/9229645\/answers\?/, ANSWERS],
    [/api\.stackexchange\.com\/2\.3\/questions\/927358\/answers\?/, GIT_ANSWERS],
    [/api\.stackexchange\.com\/2\.3\/search\/advanced\?/, SEARCH],
  ]);

beforeEach(() => {
  slot.configure({});
  slot.init(fakePluginContext());
});

describe("trankil-stackoverflow triggers", () => {
  test.each([
    ["js remove duplicates array", "javascript", "remove duplicates array"],
    ["how to reverse a string in python", "python", "reverse string"],
    ["python sort dict by value", "python", "sort dict value"],
    ["how to center a div css", "css", "center div"],
    ["git undo last commit", "git", "undo last commit"],
    ["c# convert string to int", "c#", "convert string int"],
    ["sql select duplicate rows", "sql", "select duplicate rows"],
    ["pandas drop column by name", "pandas", "drop column name"],
    ["docker remove all stopped containers", "docker", "remove all stopped containers"],
    ["How do I parse JSON in Rust?", "rust", "parse JSON"],
    ["typescript get keys of an object", "typescript", "get keys object"],
    ["react call useEffect once", "reactjs", "call useEffect once"],
    ["how to center a div", "css", "center div"],
    ["how to vertically center a div", "css", "vertically center div"],
    ["how to squash commits", "git", "squash commits"],
    ["undo last commit", "git", "undo last commit"],
    ["how to rename a column in a dataframe", "pandas", "rename column dataframe"],
  ])("%s", (query, tag, q) => {
    const parsed = parseQuery(query);
    expect(parsed?.tag).toBe(tag);
    expect(parsed?.q).toBe(q);
  });

  test.each([
    "javascript tutorial",
    "sql server download",
    "learn python",
    "python download",
    "python snake size",
    "how to remove ruby stain",
    "java coffee how to make",
    "best javascript framework",
    "rust game server hosting",
    "javascript vs typescript",
    "python developer salary",
    "how to install python on windows",
    "remove duplicates from array",
    "how to sort laundry",
    "how to go to paris",
    "css meaning",
    "react native",
    "java island map",
    "swift concert tickets price",
    "array.prototype.at",
    "npm zod",
    "degoog github",
    "cron 0 9 * * 1-5",
    "weather tomorrow",
    "js",
    "https://stackoverflow.com/questions/9229645",
    "how to calculate profit margin",
    "how to open a branch",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test.each([
    ["comment supprimer les doublons d'un tableau en javascript", "javascript", "remove duplicates array"],
    ["javascript supprimer doublons tableau", "javascript", "remove duplicates array"],
    ["Comment inverser une chaîne en Python ?", "python", "reverse string"],
    ["comment inverser une chaine en python", "python", "reverse string"],
    ["python trier un dictionnaire par valeur", "python", "sort dictionary value"],
    ["git annuler le dernier commit", "git", "undo last commit"],
    ["css centrer une div", "css", "center div"],
    ["convertir string en int c#", "c#", "convert string int"],
    ["python lire un fichier csv", "python", "read file csv"],
    ["erreur cors fetch javascript", "javascript", "error cors fetch"],
    ["comment mettre à jour une branche git", "git", "update branch"],
    ["python mettre en majuscule une chaîne de caractères", "python", "uppercase string"],
    ["docker supprimer tous les conteneurs arrêtés", "docker", "remove container stopped"],
    ["react appeler useEffect une seule fois", "reactjs", "call useEffect once"],
    ["typescript récupérer les clés d’un objet", "typescript", "get key object"],
    ["git supprimer une branche distante", "git", "remove branch remote"],
    ["comment centrer une div", "css", "center div"],
    ["comment annuler le dernier commit", "git", "undo last commit"],
  ])("French: %s", (query, tag, q) => {
    expect(parseQuery(query)).toEqual({ tag, terms: q.split(" "), q, lang: "fr" });
  });

  test.each([
    ["stackoverflow erreur cors", "error cors", "fr"],
    ["erreur cors stackoverflow", "error cors", "fr"],
    ["erreur cors sur stack overflow", "error cors", "fr"],
    ["cors error stackoverflow", "cors error", undefined],
  ])("explicit: %s", (query, q, lang) => {
    const parsed = parseQuery(query);
    expect(parsed.q).toBe(q);
    expect(parsed.tag).toBeUndefined();
    expect(parsed.lang).toBe(lang);
  });

  test("English how-tos keep the page language", () => {
    expect(parseQuery("how to reverse a string in python").lang).toBeUndefined();
    expect(parseQuery("python sort dict by value").lang).toBeUndefined();
  });

  test.each([
    "stackoverflow",
    "stack overflow jobs",
    "stackoverflow login",
    "stack overflow survey 2025",
    "stack overflow error java",
    "stackoverflow python",
    "stackoverflow en panne",
    "cours python",
    "apprendre javascript",
    "python salaire développeur",
    "comment installer python sur windows",
    "supprimer les doublons d'un tableau",
    "recette python au four",
    "javascript l'objet",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("waits for results so it can reuse the engines' Stack Overflow hit", () => {
    expect(slot.waitForResults).toBe(true);
  });
});

describe("trankil-stackoverflow answer extraction", () => {
  test("keeps a short intro, the first code block and one note, stops at the rule", () => {
    const blocks = pickBlocks(ANSWERS.items[0].body);
    expect(blocks.map((b) => b.type)).toEqual(["text", "code", "text"]);
    expect(blocks[1].code).toBe("uniq = [...new Set(array)];");
    expect(blocks[2].inline.some((p) => p.code && p.text === "uniq")).toBe(true);
  });

  test("Stack Snippets wrapped in a paragraph come out as code blocks, not inline code", () => {
    const body = [
      "<p>Below is the best all-around solution.</p>",
      '<p><div class="snippet" data-lang="js" data-hide="false">',
      '<div class="snippet-code">',
      '<pre class="snippet-code-css lang-css prettyprint-override"><code>.outer {\n  display: table;\n}</code></pre>',
      '<pre class="snippet-code-html lang-html prettyprint-override"><code>&lt;div class="outer"&gt;&lt;/div&gt;</code></pre>',
      "</div>",
      "</div>",
      "</p>",
      "<p>It should work well for overlays.</p>",
    ].join("\n");
    const blocks = pickBlocks(body);
    expect(blocks.map((b) => b.type)).toEqual(["text", "code", "code"]);
    expect(blocks[1].code).toBe(".outer {\n  display: table;\n}");
    expect(blocks[2].code).toBe('<div class="outer"></div>');
  });

  test("decodes entities once", () => {
    expect(decode("a &lt;b&gt; &amp;lt; &#39;x&#x27; &quot;")).toBe("a <b> &lt; 'x' \"");
  });

  test("caps long code", () => {
    const long = `<pre><code>${Array.from({ length: 30 }, (_, i) => `line ${i}`).join("\n")}</code></pre>`;
    const [block] = pickBlocks(long);
    expect(block.code.split("\n")).toHaveLength(13);
    expect(block.code.endsWith("…")).toBe(true);
  });
});

describe("trankil-stackoverflow rendering", () => {
  test("uses the Stack Overflow link from the results and picks the far-ahead top answer", async () => {
    const fetch = se();
    const out = await slot.execute("js remove duplicates array", fakeContext({ fetch, results: RESULTS }));
    const html = resolveTemplates(out.html, bank);
    expect(fetch.calls).toHaveLength(1);
    const url = new URL(fetch.calls[0].url);
    expect(url.pathname).toBe("/2.3/questions/9229645/answers");
    expect(url.searchParams.get("sort")).toBe("votes");
    expect(url.searchParams.get("site")).toBe("stackoverflow");
    expect(url.searchParams.get("filter")).toBe("!)RL-JogHwoZuazxH)kDUxLEa");
    expect(html).toContain('data-tk="stackoverflow"');
    expect(html).toContain('<span class="tk-tag">Top answer</span>');
    expect(html).toContain("<span class=\"tk-m\">Stack Overflow</span>");
    expect(html).toContain(`>${TITLE}</a>`);
    expect(html).toContain('<pre class="tk-code"><code>uniq = [...new Set(array)];</code></pre>');
    expect(html).toContain('<code class="tk-so-ic">new Set()</code>');
    expect(html).not.toContain("uniqueArray");
    expect(html).toContain("data-so-copy");
    expect(html).toContain('data-done="Copied"');
    expect(html).toContain("6,307 votes");
    expect(html).toContain('href="https://stackoverflow.com/users/989121/georg"');
    expect(html).toContain("CC BY-SA 4.0 · Stack Exchange API");
    expect(html).toContain('href="https://stackoverflow.com/questions/9229645"');
    expect(html).toContain("Full thread");
  });

  test("falls back to the Stack Exchange search, keeping only a title that matches", async () => {
    const fetch = se();
    const html = resolveTemplates((await slot.execute("js remove duplicates array", fakeContext({ fetch, results: [] }))).html, bank);
    const search = new URL(fetch.calls[0].url);
    expect(search.pathname).toBe("/2.3/search/advanced");
    expect(search.searchParams.get("tagged")).toBe("javascript");
    expect(search.searchParams.get("q")).toBe("remove duplicates array");
    expect(search.searchParams.get("accepted")).toBe("True");
    expect(new URL(fetch.calls[1].url).pathname).toBe("/2.3/questions/9229645/answers");
    expect(html).toContain("uniq = [...new Set(array)];");
  });

  test("among matching titles the search takes the closest one, then the most voted, not just the first", async () => {
    const fetch = se([
      [/api\.stackexchange\.com\/2\.3\/search\/advanced\?/, {
        items: [
          { question_id: 1459150, score: 2062, title: "How to undo &quot;git commit --amend&quot; done instead of &quot;git commit&quot;" },
          { question_id: 692246, score: 2131, title: "Undo working copy modifications of one file in Git" },
          { question_id: 111, score: 90, title: "Undo the last commit in git" },
          { question_id: 927358, score: 187, title: "How to undo last commit" },
        ],
      }],
    ]);
    await slot.execute("git undo last commit", fakeContext({ fetch, results: [] }));
    expect(new URL(fetch.calls[1].url).pathname).toBe("/2.3/questions/927358/answers");
  });

  test("a French question on an English page searches in English and answers in French", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-stackoverflow", "fr") });
    try {
      const fetch = se();
      const html = (await slot.execute("comment supprimer les doublons d'un tableau en javascript", fakeContext({ fetch, results: [], locale: "en-US" }))).html;
      const search = new URL(fetch.calls[0].url);
      expect(search.searchParams.get("tagged")).toBe("javascript");
      expect(search.searchParams.get("q")).toBe("remove duplicates array");
      expect(html).not.toContain("{{ t:");
      expect(html).toContain('aria-label="Réponse de Stack Overflow"');
      expect(html).toContain('<span class="tk-tag">Réponse la mieux notée</span>');
      expect(html).toContain('data-done="Copié"');
      expect(html).toContain(">Copier</button>");
      expect(html).toContain("6\u202f307 votes");
      expect(html).toContain("API Stack Exchange");
      expect(html).toContain(">Fil complet</a>");
    } finally {
      slot.t = t;
    }
  });

  test("an explicit Stack Overflow search without a language searches untagged", async () => {
    const fetch = fakeFetch([
      [/search\/advanced\?/, { items: [{ question_id: 9229645, title: "CORS error when calling fetch", score: 10 }] }],
      [/questions\/9229645\/answers\?/, ANSWERS],
    ]);
    const html = (await slot.execute("stackoverflow erreur cors", fakeContext({ fetch, results: [] }))).html;
    const search = new URL(fetch.calls[0].url);
    expect(search.searchParams.get("q")).toBe("error cors");
    expect(search.searchParams.has("tagged")).toBe(false);
    expect(html).toContain("uniq = [...new Set(array)];");
  });

  test("labels the accepted answer and escapes code", async () => {
    const fetch = se();
    const results = [{ url: "https://stackoverflow.com/questions/927358/how-do-i-undo", title: "", snippet: "", source: "x", score: 1, sources: [] }];
    const html = resolveTemplates((await slot.execute("git undo last commit", fakeContext({ fetch, results }))).html, bank);
    expect(html).toContain('<span class="tk-tag">Accepted answer</span>');
    expect(html).toContain("$ git commit -m &quot;Something terribly misguided&quot;");
    expect(html).toContain('<code class="tk-so-ic">git reset</code> is the command responsible for the undo.');
    expect(html).not.toContain("Make corrections");
  });

  test("never lets answer text inject markup or templates", () => {
    const html = renderAnswer(slot, {
      questionId: "1",
      title: "<img src=x onerror=alert(1)>",
      accepted: true,
      score: 1,
      author: "{{ t:x.y }}",
      authorLink: "",
      license: "CC BY-SA 4.0",
      blocks: [{ type: "code", code: "</code></pre><script>alert(1)</script>" }, { type: "text", inline: [{ code: false, text: "<b>hi</b>" }] }],
    }, "en-US");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>");
    expect(html).not.toContain("{{ t:x.y }}");
    expect(resolveTemplates(html, bank)).toContain("1 vote");
  });

  test("links threads to the configured frontend", async () => {
    slot.configure({ frontend: "https://overflow.example.org/", apiKey: "k3y" });
    const fetch = se();
    const html = resolveTemplates((await slot.execute("js remove duplicates array", fakeContext({ fetch, results: RESULTS }))).html, bank);
    expect(new URL(fetch.calls[0].url).searchParams.get("key")).toBe("k3y");
    expect(html).toContain('href="https://overflow.example.org/questions/9229645"');
    expect(html).toContain("Stack Overflow, via overflow.example.org");
  });

  test("ignores a frontend that is not http(s)", () => {
    slot.configure({ frontend: "javascript:alert(1)" });
    const html = renderAnswer(slot, { questionId: "5", title: "t", accepted: true, score: 2, author: "", authorLink: "", license: "CC BY-SA 4.0", blocks: [{ type: "code", code: "x" }] }, "en-US");
    expect(html).toContain('href="https://stackoverflow.com/questions/5"');
  });

  test("renders nothing when the search has no matching title, or the API fails", async () => {
    const miss = fakeFetch([[/search\/advanced/, { items: [{ question_id: 1, title: "Completely different subject" }] }]]);
    expect((await slot.execute("js remove duplicates array", fakeContext({ fetch: miss }))).html).toBe("");
    const down = fakeFetch([[/api\.stackexchange\.com/, new Response('{"error_id":502}', { status: 502 })]]);
    expect((await slot.execute("python reverse a string", fakeContext({ fetch: down, results: RESULTS }))).html).toBe("");
  });
});

describe("trankil-stackoverflow: the stackoverflow_answer tool for AI mode", () => {
  const _tool = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.stackoverflow_answer;
  const GIT_SEARCH = { items: [{ question_id: 927358, title: "How do I undo the most recent local commits in Git?", score: 30000 }] };

  test("offers stackoverflow_answer in the code group", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["stackoverflow_answer"]);
    expect(tools.stackoverflow_answer.group).toBe("code");
    expect(tools.stackoverflow_answer.available).toBeUndefined();
    expect(tools.stackoverflow_answer.call({ question: "remove duplicates array", language: "javascript" })).toBe('stackoverflow("remove duplicates array", javascript)');
  });

  test("searches Stack Exchange and returns the best answer's text and code, with the question to cite", async () => {
    const fetch = se();
    const out = await (await _tool(fetch)).run({ question: "remove duplicates array", language: "javascript" }, aiContext());
    const search = new URL(fetch.calls[0].url);
    expect(search.pathname).toBe("/2.3/search/advanced");
    expect(search.searchParams.get("tagged")).toBe("javascript");
    expect(search.searchParams.get("q")).toBe("remove duplicates array");
    expect(new URL(fetch.calls[1].url).pathname).toBe("/2.3/questions/9229645/answers");
    expect(out.text).toContain(`Stack Overflow question: ${TITLE}`);
    expect(out.text).toContain("Best answer (top-voted, not the accepted one, 6,307 votes, by georg, CC BY-SA 4.0)");
    expect(out.text).toContain("```\nuniq = [...new Set(array)];\n```");
    expect(out.text).toContain("`new Set()`");
    expect(out.text).not.toContain("uniqueArray");
    expect(out.summary).toBe(`Top answer · 6,307 votes · ${TITLE}`);
    expect(out.sources).toHaveLength(1);
    expect(out.sources[0]).toMatchObject({ title: TITLE, url: "https://stackoverflow.com/questions/9229645", name: "Stack Overflow" });
    expect(out.sources[0].snippet).toStartWith("Using the Set constructor and the spread syntax:");
  });

  test("an accepted answer, the language read from the question, in French, through the frontend", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-stackoverflow", "fr") });
    slot.configure({ frontend: "https://overflow.example.org" });
    const fetch = se([[/search\/advanced\?/, GIT_SEARCH]]);
    const out = await (await _tool(fetch)).run({ question: "git undo last commit?" }, aiContext({ locale: "fr-FR", lang: "fr" }));
    expect(new URL(fetch.calls[0].url).searchParams.get("tagged")).toBe("git");
    expect(out.text).toContain("Best answer (accepted, 30,185 votes, by Esko Luontola, CC BY-SA 4.0)");
    expect(out.summary).toBe("Réponse acceptée · 30\u202f185 votes · How do I undo the most recent local commits in Git?");
    expect(out.sources[0].url).toBe("https://overflow.example.org/questions/927358");
  });

  test("keeps the search within the widget's length, cutting at a word", async () => {
    const fetch = se();
    await (await _tool(fetch)).run({ question: `javascript remove duplicates array ${"x".repeat(300)}` }, aiContext());
    expect(new URL(fetch.calls[0].url).searchParams.get("q")).toBe("remove duplicates array");
  });

  test("says plainly when nothing matches or the question is too vague", async () => {
    const miss = fakeFetch([[/search\/advanced/, { items: [{ question_id: 1, title: "Completely different subject" }] }]]);
    const out = await (await _tool(miss)).run({ question: "remove duplicates array", language: "javascript" }, aiContext());
    expect(out.text).toBe('No Stack Overflow question with an answer matched "remove duplicates array" in javascript: nothing found.');
    expect(out.summary).toBe("No matching Stack Overflow answer");
    expect(out.sources).toBeUndefined();
    const none = fakeFetch([]);
    const vague = await (await _tool(none)).run({ question: "hello" }, aiContext());
    expect(vague.text).toContain('Could not turn "hello" into a Stack Overflow search');
    expect(none.calls).toHaveLength(0);
    expect((await (await _tool(none)).run({ question: "  " }, aiContext())).text).toContain("Call stackoverflow_answer");
  });

  test("throws when the Stack Exchange API fails", async () => {
    const down = fakeFetch([[/api\.stackexchange\.com/, new Response('{"error_id":502}', { status: 502 })]]);
    await expect((await _tool(down)).run({ question: "python reverse a string" }, aiContext())).rejects.toThrow("HTTP 502");
  });
});
