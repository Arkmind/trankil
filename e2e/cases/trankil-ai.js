const CARD = '.tk-w[data-tk="ai"]';
const PILL = "#results-meta .tk-ai-pill";
const INPUT = `${CARD} .tk-ai-input`;
const POP = `${CARD} .tk-ai-pop`;
const ON = { "trankil-ai-mode": "on" };
const ANSWER_MS = 45000;
const allow = ["trankil-maps/has", "/api/proxy/image"];

const WORDS = {
  en: {
    pill: "AI mode",
    title: "Ask trankil",
    answered: /^Answered from this page · \d+\.\d s$/,
    read: /^Read this page · \d+ results, used \d/,
    wrote: /^Wrote the answer · \d+ sources?\s*\d+\.\d s$/,
    copied: "Copied",
    stop: "Stop",
    working: "Working… you can stop it",
    stopped: /^Stopped at step \d/,
    failed: "Your model didn’t answer. Try again in a moment.",
    narrow: "Back to the normal size",
    toolsSub: /^(\d+) of (\d+) on · /,
    allOff: "Turn all off",
    placeholder: "Ask a follow-up…",
  },
  fr: {
    pill: "Mode IA",
    title: "Demander à trankil",
    answered: /^Réponse tirée de cette page · \d+,\d s$/,
    read: /^Page lue · \d+ résultats, \d+ utilisés?/,
    wrote: /^Réponse rédigée · \d+ sources?\s*\d+,\d s$/,
    copied: "Copié",
    stop: "Arrêter",
    working: "En cours… vous pouvez l’arrêter",
    stopped: /^Arrêté à l’étape \d/,
    failed: "Votre modèle n’a pas répondu. Réessayez dans un instant.",
    narrow: "Revenir à la taille normale",
    toolsSub: /^(\d+) sur (\d+) activés? · /,
    allOff: "Tout désactiver",
    placeholder: "Une autre question…",
  },
};

const _js = (value) => JSON.stringify(value);

const words = async (page) => WORDS[(await page.eval(`document.documentElement.lang`)).toLowerCase().startsWith("fr") ? "fr" : "en"];

const settled = (page, n = 1, timeout = ANSWER_MS) =>
  page.waitFor(
    `(() => { const all = document.querySelectorAll(${_js(`${CARD} .tk-ai-a`)}); return all.length >= ${n} && ["done", "stopped", "error"].includes(all[all.length - 1].dataset.state); })()`,
    { timeout },
  );

const lastState = (page) => page.eval(`[...document.querySelectorAll(${_js(`${CARD} .tk-ai-a`)})].pop()?.dataset.state ?? null`);

const lastText = (page, sel) =>
  page.eval(`(() => { const turn = [...document.querySelectorAll(${_js(`${CARD} .tk-ai-turn`)})].pop(); const el = turn?.querySelector(${_js(sel)}); return el ? el.textContent.replace(/\\s+/g, " ").trim() : ""; })()`);

const stepRows = (page) =>
  page.eval(`(() => { const turn = [...document.querySelectorAll(${_js(`${CARD} .tk-ai-turn`)})].pop(); return [...(turn?.querySelectorAll(".tk-ai-st-head") || [])].map((el) => el.textContent.replace(/\\s+/g, " ").trim()); })()`);

const ask = async (page, text) => {
  await page.type(INPUT, text);
  await page.key("Enter");
};

const watchChat = (page) => {
  const seen = [];
  const off = page.cdp.on("Network.requestWillBeSent", (p) => {
    if (/\/api\/plugin\/trankil-ai\/(chat|suggest)/.test(p.request.url)) seen.push(p.request.url.split("/").pop());
  });
  return { seen, off };
};

const reload = async (page) => {
  await page.eval("location.reload()");
  await page.sleep(500);
  await page.waitFor(`document.readyState === "complete"`, { timeout: 20000 });
};

const citesMatchResults = (page) =>
  page.eval(`(() => {
    const bad = [];
    const cites = [...document.querySelectorAll(${_js(`${CARD} a.tk-ai-cite`)})];
    const rows = [...document.querySelectorAll("#results-list .tk-ai-rn")].map((b) => [Number(b.dataset.n), b.closest(".result-item, .degoog-result")?.querySelector("a.result-title, a.degoog-result--title, h3 a, a[href]")?.href]);
    const byN = new Map(rows);
    for (const a of cites) {
      const n = Number(a.textContent);
      if (byN.has(n) && byN.get(n) !== a.href) bad.push(n + " -> " + a.href + " vs " + byN.get(n));
    }
    return { count: cites.length, badges: rows.length, bad };
  })()`);

const shiftEnter = async (page) => {
  const key = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, modifiers: 8 };
  await page.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", ...key, text: "\r" });
  await page.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
  await page.sleep(80);
};

const snap = async (page, name) => {
  const dir = process.env.E2E_SNAPS;
  if (dir) await page.screenshot(null, `${dir}/${name}.png`);
};

const box = (page, sel) => page.eval(`(() => { const r = document.querySelector(${_js(sel)})?.getBoundingClientRect(); return r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null; })()`);

export default [
  {
    name: "AI mode is off by default: the pill is there, the chat hidden, nothing asked",
    q: "charlie cox",
    allow,
    act: async (page, { expect }) => {
      const net = watchChat(page);
      expect(await page.waitFor(`document.querySelector(${_js(PILL)})`, { timeout: 15000 }), "no AI mode pill next to the results count");
      expect((await page.attr(PILL, "aria-pressed")) === "false", "pill says on");
      const W = await words(page);
      expect((await page.text(PILL)) === W.pill, `pill text ${await page.text(PILL)}`);
      expect(await page.eval(`document.querySelector(${_js(CARD)})?.hidden !== false`), "chat card visible while off");
      await page.sleep(1500);
      expect(net.seen.length === 0, `asked the model while off: ${net.seen}`);
      await page.click(PILL);
      expect((await page.attr(PILL, "aria-pressed")) === "true", "pill did not turn on");
      expect(await page.eval(`localStorage.getItem("trankil-ai-mode") === "on"`), "the choice is not saved");
      expect(await settled(page), "no answer after turning it on");
      expect((await lastState(page)) === "done", `answer state ${await lastState(page)}`);
      await page.click(PILL);
      expect(await page.eval(`document.querySelector(${_js(CARD)}).hidden`), "chat still visible after turning off");
      expect(await page.eval(`localStorage.getItem("trankil-ai-mode") === "off"`), "turning off is not saved");
      net.off();
      return `requests: ${net.seen.join(",")}`;
    },
  },
  {
    name: "first answer: streamed, cited, steps, sources, suggestions, copy",
    q: "charlie cox",
    kind: "ai",
    storage: ON,
    allow,
    has: ["charlie cox"],
    act: async (page, { expect }) => {
      const W = await words(page);
      expect((await page.text(`${CARD} .tk-ai-title h2`)) === W.title, `title ${await page.text(`${CARD} .tk-ai-title h2`)}`);
      expect(await settled(page), "the answer did not finish");
      await snap(page, "first-answer");
      const text = await lastText(page, ".tk-ai-body");
      expect(/According to/.test(text), `answer text: ${text.slice(0, 120)}`);
      expect(!/pondering|think>/.test(text), "the model's thinking leaked into the answer");
      expect(await page.exists(`${CARD} .tk-ai-body strong`), "bold not rendered");
      expect(await page.exists(`${CARD} .tk-ai-body ul li`), "list not rendered");
      expect(await page.exists(`${CARD} .tk-ai-body code`), "inline code not rendered");
      const cites = await citesMatchResults(page);
      expect(cites.count >= 2, `only ${cites.count} citations`);
      expect(cites.badges >= 2, `results carry ${cites.badges} number badges`);
      expect(cites.bad.length === 0, `citations point elsewhere than their result: ${cites.bad.join("; ")}`);
      expect((await page.count(`${CARD} .tk-ai-srcs a.tk-ai-src`)) >= 1, "no sources row");
      const head = await lastText(page, ".tk-ai-run-head");
      expect(W.answered.test(head), `steps title: ${head}`);
      expect((await page.attr(`${CARD} .tk-ai-run-head`, "aria-expanded")) === "true", "the latest steps block is folded");
      const rows = await stepRows(page);
      expect(W.read.test(rows[0] || ""), `steps: ${rows}`);
      expect(W.wrote.test(rows[rows.length - 1] || ""), `steps: ${rows}`);
      await page.click(`${CARD} .tk-ai-run-head`);
      expect((await page.attr(`${CARD} .tk-ai-run-head`, "aria-expanded")) === "false", "the steps block does not fold");
      expect(await page.waitFor(`document.querySelectorAll(${_js(`${CARD} .tk-ai-suggest .tk-ai-chip`)}).length === 3`, { timeout: 15000 }), "no follow-up suggestions");
      expect(await page.exists(`${CARD} .tk-ai-tools [data-act="retry"]:not([hidden])`), "no retry button");
      await page.cdp.send("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"], origin: new URL(page.base).origin }).catch(() => {});
      await page.click(`${CARD} .tk-ai-tools [data-act="copy"]`);
      await page.sleep(200);
      expect((await page.attr(`${CARD} .tk-ai-tools [data-act="copy"]`, "aria-label")) === W.copied, "copy gives no feedback");
      return `${head} | ${rows.join(" / ")}`;
    },
  },
  {
    name: "follow-ups with widget tools: weather, currency, time, holidays",
    q: "lyon",
    kind: "ai",
    storage: ON,
    allow,
    timeout: 20000,
    act: async (page, { expect }) => {
      expect(await settled(page), "the first answer did not finish");
      const out = [];
      const checks = [
        ["What's the weather in Lyon tomorrow?", /^Weather & air · -?\d+ °[FC], .+ in Lyon/, "weather"],
        ["How much is 100 dollars in yen?", /^Units & currency · (US)?\$100\.00 = (JP)?¥[\d,]+ \(ECB, (\w{3} \d{1,2}|\d{1,2} \w{3})\)/, "convert"],
        ["What time is it in Tokyo?", /^Time zones · Tokyo: \d{1,2}:\d\d( [AP]M)?, \w+day,? (\w+ \d{1,2}|\d{1,2} \w+) · \d+ hours ahead of Paris/, "clock"],
        ["What are the public holidays in France?", /^Holidays · Next holiday \(France\): .+, \w{3},? (\w{3} \d{1,2}|\d{1,2} \w{3})/, "holidays"],
      ];
      for (const [i, [question, step, tool]] of checks.entries()) {
        await ask(page, question);
        expect(await settled(page, i + 2), `no answer to ${question}`);
        expect((await lastState(page)) === "done", `${question}: ${await lastState(page)}`);
        const rows = await stepRows(page);
        expect(rows.some((row) => step.test(row)), `${question}: steps ${rows.join(" / ")}`);
        const icons = await page.eval(`[...document.querySelectorAll(${_js(`${CARD} .tk-ai-turn`)})].pop().querySelectorAll(".tk-ai-run-used span").length`);
        expect(icons === 1, `${tool}: ${icons} tool icons in the steps title`);
        const head = await lastText(page, ".tk-ai-run-head");
        expect(/Used 1 tool · \d+\.\d s/.test(head), `${tool}: title ${head}`);
        const older = await page.eval(`[...document.querySelectorAll(${_js(`${CARD} .tk-ai-run-head`)})].slice(0, -1).every((el) => el.getAttribute("aria-expanded") === "false")`);
        expect(older, "older steps blocks stay open");
        out.push(rows.join(" / "));
      }
      const cites = await citesMatchResults(page);
      expect(cites.bad.length === 0, `citations: ${cites.bad.join("; ")}`);
      const added = await page.eval(`[...document.querySelectorAll(${_js(`${CARD} .tk-ai-srcs a.tk-ai-src b`)})].map((b) => Number(b.textContent)).filter((n) => n > 20).length`);
      expect(added >= 2, `tool sources are not numbered after the page's results (${added})`);
      return out.join(" || ");
    },
  },
  {
    name: "TMDB filmography and title cards with posters",
    q: "movies with charlie cox",
    kind: "ai",
    storage: ON,
    allow,
    act: async (page, { expect }) => {
      expect(await settled(page), "no answer");
      const rows = await stepRows(page);
      expect(rows.some((row) => /^TMDB · /.test(row)), `steps: ${rows.join(" / ")}`);
      const cards = await page.count(`${CARD} .tk-ai-recs .tk-ai-rec`);
      expect(cards === 3, `${cards} title cards`);
      const heading = await lastText(page, ".tk-ai-recs-h");
      expect(heading === "Where to start", `cards heading ${heading}`);
      const posters = await page.eval(`(async () => { const imgs = [...document.querySelectorAll(${_js(`${CARD} .tk-ai-poster img`)})]; imgs.forEach((i) => { i.loading = "eager"; i.scrollIntoView(); }); const end = Date.now() + 8000; while (Date.now() < end && imgs.some((i) => !i.complete)) await new Promise((r) => setTimeout(r, 150)); return imgs.map((i) => [i.getAttribute("src").slice(0, 40), i.naturalWidth]); })()`);
      expect(posters.length === 3 && posters.every(([, w]) => w > 0), `posters: ${JSON.stringify(posters)}`);
      const tags = await page.eval(`[...document.querySelectorAll(${_js(`${CARD} .tk-ai-rec .tk-ai-tag`)})].map((t) => t.textContent)`);
      expect(tags.length === 3, `tags: ${tags}`);
      const links = await page.eval(`[...document.querySelectorAll(${_js(`${CARD} a.tk-ai-rec-main`)})].map((a) => a.href)`);
      expect(links.length === 3 && links.every((href) => /^https:\/\/www\.themoviedb\.org\//.test(href)), `links: ${links}`);
      const text = await lastText(page, ".tk-ai-body");
      expect(/three titles/.test(text), `answer: ${text}`);
      return `${rows.join(" / ")} | ${tags} | ${JSON.stringify(posters)}`;
    },
  },
  {
    name: "Tools menu: count, search, sections, turn all, saved choice, Escape",
    q: "paris",
    kind: "ai",
    storage: ON,
    allow,
    act: async (page, { expect }) => {
      expect(await settled(page), "no answer");
      const badge = Number(await page.text(`${CARD} .tk-ai-tb-n`));
      expect(badge > 0, `count badge ${badge}`);
      await page.click(`${CARD} [data-act="tools"]`);
      expect(await page.eval(`!document.querySelector(${_js(POP)}).hidden`), "the Tools menu did not open");
      expect((await page.attr(`${CARD} [data-act="tools"]`, "aria-expanded")) === "true", "aria-expanded not set");
      const sub = await page.text(`${POP} .tk-ai-pop-sub`);
      const W = await words(page);
      const m = W.toolsSub.exec(sub || "");
      expect(m && Number(m[1]) === badge, `sub line ${sub} vs badge ${badge}`);
      const focused = await page.eval(`(() => { const fine = matchMedia("(pointer: fine)").matches; const el = document.activeElement; return fine ? el?.classList.contains("tk-ai-find-input") : Boolean(el?.dataset.group); })()`);
      expect(focused, "focus did not move into the Tools menu");
      await snap(page, "tools-menu");
      const sections = await page.eval(`[...document.querySelectorAll(${_js(`${POP} .tk-ai-sec:not([hidden]) .tk-ai-sec-title`)})].map((e) => e.textContent)`);
      expect(sections.length >= 4, `sections: ${sections}`);
      await page.type(`${POP} .tk-ai-find-input`, "meteo");
      const found = await page.eval(`[...document.querySelectorAll(${_js(`${POP} [data-group]:not([hidden])`)})].map((e) => e.dataset.group)`);
      expect(found.length >= 1 && found.includes("weather"), `"meteo" finds ${found}`);
      await page.type(`${POP} .tk-ai-find-input`, "zzzz");
      expect(await page.eval(`!document.querySelector(${_js(`${POP} .tk-ai-pop-empty`)}).hidden`), "no empty message");
      await page.type(`${POP} .tk-ai-find-input`, "");
      const everyday = `${POP} .tk-ai-sec[data-section="everyday"]`;
      const before = await page.text(`${everyday} .tk-ai-sec-all`);
      await page.click(`${everyday} .tk-ai-sec-all`);
      const offAll = await page.eval(`[...document.querySelectorAll(${_js(`${everyday} [data-group]`)})].map((e) => e.getAttribute("aria-checked"))`);
      const label = await page.text(`${everyday} .tk-ai-sec-all`);
      expect(before === W.allOff ? offAll.every((v) => v === "false") : offAll.every((v) => v === "true"), `after ${before}: ${offAll}`);
      expect(label !== before, `turn-all label stays ${label}`);
      await page.click(`${everyday} .tk-ai-sec-all`);
      await page.click(`${POP} [data-group="weather"]`);
      expect((await page.attr(`${POP} [data-group="weather"]`, "aria-checked")) === "false", "weather did not switch off");
      const stored = await page.eval(`JSON.parse(localStorage.getItem("trankil-ai-tools") || "{}")`);
      expect(stored.weather === false, `stored ${JSON.stringify(stored)}`);
      const after = Number(await page.text(`${CARD} .tk-ai-tb-n`));
      expect(after === badge - 1, `badge ${after}, was ${badge}`);
      await page.key("Escape");
      expect(await page.eval(`document.querySelector(${_js(POP)}).hidden`), "Escape did not close the menu");
      expect(await page.eval(`document.activeElement === document.querySelector(${_js(`${CARD} [data-act="tools"]`)})`), "focus did not go back to the Tools button");
      await reload(page);
      expect(await page.waitFor(`document.querySelector(${_js(`${CARD} .tk-ai-tb-n`)})`, { timeout: 15000 }), "no Tools button after reload");
      await page.click(`${CARD} [data-act="tools"]`);
      expect((await page.attr(`${POP} [data-group="weather"]`, "aria-checked")) === "false", "the choice was not kept");
      await page.click(`${POP} [data-act="tools-done"]`);
      expect(await page.eval(`document.querySelector(${_js(POP)}).hidden`), "Done did not close the menu");
      await page.click(`${CARD} [data-act="tools"]`);
      await page.eval(`document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }))`);
      expect(await page.eval(`document.querySelector(${_js(POP)}).hidden`), "a click outside did not close the menu");
      return `badge ${badge} -> ${after}; sections ${sections.join(", ")}`;
    },
  },
  {
    name: "a tool switched off is not offered, and the answer says so",
    q: "lyon",
    kind: "ai",
    storage: { ...ON, "trankil-ai-tools": JSON.stringify({ weather: false }) },
    allow,
    act: async (page, { expect }) => {
      expect(await settled(page), "no answer");
      await ask(page, "What's the weather in Lyon tomorrow?");
      expect(await settled(page, 2), "no answer to the follow-up");
      const rows = await stepRows(page);
      expect(!rows.some((row) => /Weather/.test(row)), `weather ran while off: ${rows.join(" / ")}`);
      return rows.join(" / ");
    },
  },
  {
    name: "composer: Shift+Enter makes a line, the field grows, Enter sends",
    q: "charlie cox",
    kind: "ai",
    storage: ON,
    allow,
    act: async (page, { expect }) => {
      expect(await settled(page), "no answer");
      const h0 = (await box(page, INPUT)).h;
      await page.focus(INPUT);
      const slash = { key: "/", code: "Slash", windowsVirtualKeyCode: 191 };
      await page.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", ...slash, text: "/" });
      await page.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...slash });
      await page.sleep(100);
      expect((await page.value(INPUT)) === "/" && (await page.eval(`document.activeElement === document.querySelector(${_js(INPUT)})`)), "the / shortcut steals the chat's field");
      await page.type(INPUT, "line one");
      await shiftEnter(page);
      await page.cdp.send("Input.insertText", { text: "line two" });
      await shiftEnter(page);
      await page.cdp.send("Input.insertText", { text: "line three" });
      await page.sleep(150);
      const value = await page.value(INPUT);
      expect(value === "line one\nline two\nline three", `value ${JSON.stringify(value)}`);
      const h1 = (await box(page, INPUT)).h;
      expect(h1 > h0 + 20, `the field did not grow: ${h0} -> ${h1}`);
      expect((await page.count(`${CARD} .tk-ai-turn`)) === 1, "Shift+Enter sent the question");
      await page.cdp.send("Input.insertText", { text: "\n".repeat(12) + "end" });
      await page.sleep(150);
      const h2 = (await box(page, INPUT)).h;
      expect(h2 <= 150, `the field grows without limit: ${h2}`);
      await page.key("Enter");
      expect(await settled(page, 2), "Enter did not send");
      expect((await page.value(INPUT)) === "", "the field was not emptied");
      const q = await page.eval(`[...document.querySelectorAll(${_js(`${CARD} .tk-ai-q`)})].pop().textContent`);
      expect(q.startsWith("line one line two line three"), `question shown as ${JSON.stringify(q.slice(0, 60))}`);
      const h3 = (await box(page, INPUT)).h;
      expect(h3 <= h0 + 2, `the field did not shrink back: ${h3} vs ${h0}`);
      return `heights ${h0} ${h1} ${h2} ${h3}`;
    },
  },
  {
    name: "stop while it writes, then run again",
    q: "charlie cox",
    kind: "ai",
    storage: ON,
    allow,
    act: async (page, { expect }) => {
      expect(await settled(page), "no answer");
      await ask(page, "tell me slowly about his career");
      expect(await page.waitFor(`[...document.querySelectorAll(${_js(`${CARD} .tk-ai-a`)})].pop().dataset.state === "stream"`, { timeout: 15000 }), "the follow-up never streamed");
      expect(await page.eval(`document.querySelector(${_js(CARD)}).hasAttribute("data-busy")`), "not busy while streaming");
      const W = await words(page);
      expect((await page.attr(`${CARD} .tk-ai-send`, "aria-label")) === W.stop, "the send button is not a stop button while it streams");
      expect((await page.attr(INPUT, "placeholder")) === W.working, `placeholder ${await page.attr(INPUT, "placeholder")}`);
      await page.click(`${CARD} .tk-ai-send`);
      expect(await settled(page, 2, 5000), "stop did not stop");
      expect((await lastState(page)) === "stopped", `state ${await lastState(page)}`);
      const head = await lastText(page, ".tk-ai-run-head");
      expect(WORDS.en.stopped.test(head), `steps title of an English follow-up: ${head}`);
      await page.click(`${CARD} .tk-ai-turn:last-child [data-act="retry"]`);
      expect(await settled(page, 2, 60000), "retry did not finish");
      expect((await page.count(`${CARD} .tk-ai-turn`)) === 2, "retry added a turn instead of replacing the last one");
      return head;
    },
  },
  {
    name: "a model error shows a plain message and a retry",
    q: "charlie cox",
    kind: "ai",
    storage: ON,
    allow,
    act: async (page, { expect }) => {
      expect(await settled(page), "no answer");
      await ask(page, "boom500 please");
      expect(await settled(page, 2), "the failing follow-up never settled");
      expect((await lastState(page)) === "error", `state ${await lastState(page)}`);
      const meta = await lastText(page, ".tk-ai-meta");
      expect(meta === (await words(page)).failed, `message ${meta}`);
      expect(await page.exists(`${CARD} .tk-ai-turn:last-child [data-act="retry"]:not([hidden])`), "no retry after an error");
      return meta;
    },
  },
  {
    name: "expand docks the chat, Escape brings it back",
    q: "charlie cox",
    kind: "ai",
    storage: ON,
    allow,
    act: async (page, { expect }) => {
      expect(await settled(page), "no answer");
      const before = await box(page, CARD);
      await page.click(`${CARD} [data-act="wide"]`);
      expect(await page.eval(`document.documentElement.classList.contains("tk-ai-wide")`), "no wide class");
      expect((await page.attr(`${CARD} [data-act="wide"]`, "aria-pressed")) === "true", "button not pressed");
      expect((await page.attr(`${CARD} [data-act="wide"]`, "aria-label")) === (await words(page)).narrow, "button label");
      await snap(page, "docked");
      const wide = await box(page, CARD);
      const view = await page.eval(`({ w: document.documentElement.clientWidth, h: window.innerHeight })`);
      if (view.w < 768) expect(wide.x === 0 && wide.y === 0 && wide.w === view.w && wide.h === view.h, `on a phone the expanded chat is not full screen: ${JSON.stringify(wide)}`);
      else {
        expect(wide.w > before.w + 100 && wide.y <= 1, `docked box ${JSON.stringify(wide)} vs ${JSON.stringify(before)}`);
        const main = await box(page, "#results-main");
        expect(main && main.x + main.w <= wide.x + 2, `results under the docked chat: ${JSON.stringify(main)} / ${JSON.stringify(wide)}`);
      }
      expect(await page.eval(`localStorage.getItem("trankil-ai-wide") === "on"`), "wide is not saved");
      await page.key("Escape");
      expect(!(await page.eval(`document.documentElement.classList.contains("tk-ai-wide")`)), "Escape did not undock");
      const back = await box(page, CARD);
      expect(Math.abs(back.w - before.w) < 4, `back to ${back.w}, was ${before.w}`);
      expect(await page.eval(`localStorage.getItem("trankil-ai-wide") === "off"`), "narrow is not saved");
      return `${before.w} -> ${wide.w} -> ${back.w}`;
    },
  },
  {
    name: "the conversation comes back on reload without asking again",
    q: "charlie cox",
    kind: "ai",
    storage: ON,
    allow,
    act: async (page, { expect }) => {
      expect(await settled(page), "no answer");
      await ask(page, "What time is it in Tokyo?");
      expect(await settled(page, 2), "no answer to the follow-up");
      await page.waitFor(`document.querySelectorAll(${_js(`${CARD} .tk-ai-suggest .tk-ai-chip`)}).length > 0`, { timeout: 10000 });
      const before = await page.text(`${CARD} .tk-ai-list`);
      const net = watchChat(page);
      await reload(page);
      expect(await page.waitFor(`document.querySelectorAll(${_js(`${CARD} .tk-ai-turn`)}).length === 2`, { timeout: 15000 }), "the conversation did not come back");
      await page.sleep(2500);
      net.off();
      expect(net.seen.length === 0, `asked the model again on reload: ${net.seen}`);
      const after = await page.text(`${CARD} .tk-ai-list`);
      const strip = (t) => t.replace(/\d+\.\d s/g, "");
      expect(strip(after).includes("What time is it in Tokyo?") && strip(after).includes("According to"), `after reload: ${after.slice(0, 200)}`);
      expect((await page.count(`${CARD} .tk-ai-suggest .tk-ai-chip`)) > 0, "suggestions not restored");
      const cites = await citesMatchResults(page);
      expect(cites.count >= 2 && cites.bad.length === 0, `citations after reload: ${JSON.stringify(cites)}`);
      return `before ${before.length} chars, after ${after.length}`;
    },
  },
  {
    name: "side panels move under the results while the chat is open",
    q: "eiffel tower",
    kind: "ai",
    storage: ON,
    allow,
    act: async (page, { expect }) => {
      expect(await settled(page), "no answer");
      const where = () => page.eval(`document.getElementById("results-sidebar")?.parentElement?.id ?? null`);
      if (await page.eval(`document.documentElement.clientWidth < 768`)) {
        expect((await where()) === "sidebar-col", `on a phone the panels moved to ${await where()}`);
        return "phone: panels stay in place";
      }
      const panels = await page.eval(`[...document.querySelectorAll("#results-sidebar > *")].filter((e) => !e.hidden && e.offsetHeight > 0).length`);
      expect((await where()) === "results-main", `sidebar is in ${await where()}`);
      await page.eval(`document.getElementById("results-sidebar").scrollIntoView({ block: "center" })`);
      await snap(page, "panels-under-results");
      await page.click(`${CARD} [data-act="close"]`);
      expect((await where()) === "sidebar-col", `after closing, the sidebar is in ${await where()}`);
      expect((await page.attr(PILL, "aria-pressed")) === "false", "close did not turn the pill off");
      await page.click(PILL);
      expect((await where()) === "results-main", `after reopening, the sidebar is in ${await where()}`);
      return `${panels} visible panels`;
    },
  },
  {
    name: "URL ai=full opens the chat docked, and the URL keeps it",
    q: "charlie cox",
    kind: "ai",
    params: { ai: "full" },
    allow,
    act: async (page, { expect }) => {
      expect(await page.waitFor(`document.documentElement.classList.contains("tk-ai-wide")`, { timeout: 5000 }), "ai=full is not docked");
      expect(await settled(page), "no answer");
      expect(new URL(await page.eval("location.href")).searchParams.get("ai") === "full", "the parameter was dropped");
      expect(await page.eval(`localStorage.getItem("trankil-ai-mode") === null`), "the URL changed the saved choice");
      await page.key("Escape");
      expect(!(await page.eval(`document.documentElement.classList.contains("tk-ai-wide")`)), "Escape did not undock");
      expect(!new URL(await page.eval("location.href")).searchParams.has("ai"), "the parameter stays after the visitor chose");
      expect(!(await page.eval(`document.querySelector(${_js(CARD)}).hidden`)), "undocking closed the chat");
      expect(await page.eval(`localStorage.getItem("trankil-ai-mode") === "on"`), "undocking did not save the chat as open");
    },
  },
  {
    name: "URL ai=side opens it in the column even when the visitor saved docked",
    q: "charlie cox",
    kind: "ai",
    params: { ai: "side" },
    storage: { "trankil-ai-wide": "on" },
    allow,
    act: async (page, { expect }) => {
      expect(!(await page.eval(`document.documentElement.classList.contains("tk-ai-wide")`)), "ai=side is docked");
      expect(await settled(page), "no answer");
    },
  },
  {
    name: "URL ai=off keeps it closed for a visitor who left it on",
    q: "charlie cox",
    params: { ai: "off" },
    storage: ON,
    allow,
    act: async (page, { expect }) => {
      const net = watchChat(page);
      expect(await page.waitFor(`document.querySelector(${_js(PILL)})`, { timeout: 15000 }), "no pill");
      await page.sleep(1500);
      expect((await page.attr(PILL, "aria-pressed")) === "false", "pill on with ai=off");
      expect(await page.eval(`document.querySelector(${_js(CARD)})?.hidden !== false`), "chat visible with ai=off");
      net.off();
      expect(net.seen.length === 0, `asked the model with ai=off: ${net.seen}`);
      expect(await page.eval(`localStorage.getItem("trankil-ai-mode") === "on"`), "ai=off changed the saved choice");
    },
  },
  {
    name: "French search on an English browser: French answer, steps and units",
    q: "quel temps fait-il à Lyon demain",
    kind: "ai",
    storage: ON,
    allow,
    has: ["Demander à trankil"],
    act: async (page, { expect }) => {
      expect(await settled(page), "no answer");
      await snap(page, "french");
      const rows = await stepRows(page);
      expect(rows.some((row) => /^Météo et air · -?\d+ °C, .+ à Lyon/.test(row)), `steps: ${rows.join(" / ")}`);
      expect(rows.some((row) => /^Page lue · \d+ résultats/.test(row)), `steps: ${rows.join(" / ")}`);
      const head = await lastText(page, ".tk-ai-run-head");
      expect(/^1 outil utilisé · \d+,\d s/.test(head), `title ${head}`);
      const text = await lastText(page, ".tk-ai-body");
      expect(/D'après/.test(text), `answer ${text}`);
      expect((await page.attr(INPUT, "placeholder")) === "Une autre question…", "placeholder not French");
      expect((await page.text(PILL)) === "Mode IA", `pill ${await page.text(PILL)}`);
      await page.click(`${CARD} [data-act="tools"]`);
      const sub = await page.text(`${POP} .tk-ai-pop-sub`);
      expect(/^\d+ sur \d+ activés · /.test(sub), `tools sub ${sub}`);
      await page.key("Escape");
      return `${head} | ${rows.join(" / ")}`;
    },
  },
  {
    name: "French follow-ups: currency and holidays answer in French",
    q: "jours fériés",
    kind: "ai",
    storage: ON,
    allow,
    act: async (page, { expect }) => {
      expect(await settled(page), "no answer");
      await ask(page, "combien font 100 dollars en yen ?");
      expect(await settled(page, 2), "no answer");
      let rows = await stepRows(page);
      expect(rows.some((row) => /^Unités et devises · 100,00 \$US = [\d\u202f\u00a0 ]+ JPY \(BCE, \d{1,2} \S+\)/.test(row)), `steps: ${rows.join(" / ")}`);
      expect(rows.some((row) => /^Page lue · \d+ résultats/.test(row)) && rows.some((row) => /^Réponse rédigée/.test(row)), `steps not in French: ${rows.join(" / ")}`);
      await ask(page, "Quels sont les jours fériés en France ?");
      expect(await settled(page, 3), "no answer");
      rows = await stepRows(page);
      expect(rows.some((row) => /^Jours fériés · .+(janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/.test(row)), `steps: ${rows.join(" / ")}`);
      expect((await page.attr(INPUT, "placeholder")) === "Une autre question…", "the card is not in French");
      return rows.join(" / ");
    },
  },
  {
    name: "a French follow-up after a search in no particular language: its steps in French, the next English one in English",
    q: "lyon",
    kind: "ai",
    storage: ON,
    allow,
    act: async (page, { expect }) => {
      expect(await settled(page), "no answer");
      expect((await page.attr(INPUT, "placeholder")) === (await words(page)).placeholder, "the card is not in the page's language");
      await ask(page, "Quel temps fait-il à Lyon demain ?");
      expect(await settled(page, 2), "no answer");
      let rows = await stepRows(page);
      expect(rows.some((row) => /^Météo et air · -?\d+ °C, .+ à Lyon/.test(row)), `French steps: ${rows.join(" / ")}`);
      expect(rows.some((row) => /^Page lue · /.test(row)) && rows.some((row) => /^Réponse rédigée · /.test(row)), `French steps: ${rows.join(" / ")}`);
      const head = await lastText(page, ".tk-ai-run-head");
      expect(/^1 outil utilisé · \d+,\d s/.test(head), `French title ${head}`);
      await ask(page, "What time is it in Tokyo?");
      expect(await settled(page, 3), "no answer");
      rows = await stepRows(page);
      expect(rows.some((row) => /^Time zones · Tokyo/.test(row)) && rows.some((row) => /^Read this page · /.test(row)), `English steps: ${rows.join(" / ")}`);
      const first = await page.eval(`[...document.querySelectorAll(${_js(`${CARD} .tk-ai-run-head`)})][1].textContent`);
      expect(/outil utilisé/.test(first), `the French turn changed language: ${first}`);
      await reload(page);
      expect(await page.waitFor(`document.querySelectorAll(${_js(`${CARD} .tk-ai-turn`)}).length === 3`, { timeout: 15000 }), "the conversation did not come back");
      const heads = await page.eval(`[...document.querySelectorAll(${_js(`${CARD} .tk-ai-run-head`)})].map((h) => h.textContent.replace(/\\s+/g, " ").trim())`);
      expect(/outil utilisé/.test(heads[1]) && /^Used 1 tool/.test(heads[2]), `after reload: ${heads.join(" / ")}`);
      return heads.join(" / ");
    },
  },
  {
    name: "no chat on page 2",
    q: "charlie cox",
    params: { page: "2" },
    storage: ON,
    allow,
    act: async (page, { expect }) => {
      await page.sleep(3000);
      expect(await page.eval(`!document.querySelector(${_js(`${CARD}:not([hidden])`)})`), "chat shown on page 2");
    },
  },
];
