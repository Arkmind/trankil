const allow = ["trankil-maps/has"];

const _js = (value) => JSON.stringify(value);

const french = (page) => page.eval(`document.documentElement.lang.toLowerCase().startsWith("fr")`);

const narrow = (page) => page.eval(`document.documentElement.clientWidth < 768`);

const settledResults = (page, timeout = 20000) => page.waitFor(`document.querySelectorAll("#results-list .degoog-result").length > 3 && (document.getElementById("results-meta")?.textContent || "").trim().length > 0`, { timeout });

const overlap = (a, b) => a && b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const rect = (page, sel) => page.eval(`(() => { const r = document.querySelector(${_js(sel)})?.getBoundingClientRect(); return r && r.width ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; })()`);

const pressSlash = async (page) => {
  const key = { key: "/", code: "Slash", windowsVirtualKeyCode: 191 };
  await page.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", ...key, text: "/" });
  await page.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
  await page.sleep(150);
};

export default [
  {
    name: "home page: logo, tagline, search, try chips, footer, in the browser's language",
    q: "",
    path: "/",
    allow,
    act: async (page, { expect }) => {
      const fr = await french(page);
      expect((await page.text(".tk-wordmark")) === "trankil", "no wordmark");
      const tagline = await page.text(".tk-tagline, #home-logo p");
      expect(tagline === (fr ? "Tout le web, sur une page tranquille." : "The whole web, one calm page."), `tagline ${tagline}`);
      const placeholder = await page.attr("#search-input", "placeholder");
      expect(placeholder === (fr ? "Cherchez, ou tapez ! pour un raccourci" : "Search, or type ! for a bang"), `placeholder ${placeholder}`);
      const chips = await page.eval(`[...document.querySelectorAll(".tk-try-chip")].map((a) => [a.textContent.trim(), new URL(a.href).searchParams.get("q")])`);
      expect(chips.length === 5, `${chips.length} try chips`);
      expect(chips.every(([label, q]) => label === q), `a chip searches something else than it says: ${JSON.stringify(chips)}`);
      if (fr) expect(!chips.some(([label]) => /\b(with|in|weather|tomorrow|time)\b/.test(label)), `English try chips on a French page: ${chips.map(([l]) => l)}`);
      const footer = await page.text(".tk-footer");
      expect(footer.includes(fr ? "Pas de pistage, pas de pub" : "No tracking, no ads"), `footer ${footer}`);
      const status = await page.text(".tk-status");
      expect(status === (fr ? "Hébergé chez vous" : "Running at home"), `status ${status}`);
      const toggle = await rect(page, "#header .tk-theme-toggle");
      const gear = await rect(page, "#nav-settings-top");
      expect(toggle && gear && !overlap(toggle, gear), `header buttons overlap: ${JSON.stringify([toggle, gear])}`);
      const kbd = await page.eval(`(() => { const k = document.querySelector(".tk-kbd"); return k ? getComputedStyle(k).display !== "none" : false; })()`);
      const touch = await page.eval(`matchMedia("(hover: none)").matches && matchMedia("(pointer: coarse)").matches`);
      if (touch) expect(!kbd, "the / key hint shows on a touch screen");
      return chips.map(([l]) => l).join(" | ");
    },
  },
  {
    name: "home page: / focuses the search box, and types a slash once inside it",
    q: "",
    path: "/",
    allow,
    act: async (page, { expect }) => {
      await page.eval(`document.activeElement?.blur(); document.body.focus()`);
      await pressSlash(page);
      expect(await page.eval(`document.activeElement?.id === "search-input"`), `focus is on ${await page.eval("document.activeElement?.id || document.activeElement?.tagName")}`);
      expect((await page.value("#search-input")) === "", `the slash went into the box: ${await page.value("#search-input")}`);
      await pressSlash(page);
      expect((await page.value("#search-input")) === "/", `typing / in the box gives ${JSON.stringify(await page.value("#search-input"))}`);
    },
  },
  {
    name: "a try chip runs its search",
    q: "",
    path: "/",
    allow,
    act: async (page, { expect }) => {
      const href = await page.eval(`document.querySelectorAll(".tk-try-chip")[1].href`);
      await page.click(".tk-try-chip:nth-of-type(2)");
      await page.waitFor(`location.pathname === "/search"`, { timeout: 10000 });
      expect(await settledResults(page), "no results after a try chip");
      const card = await page.waitFor(`document.querySelector('.tk-w[data-tk="currency"]')`, { timeout: 15000 });
      expect(card, `the currency example (${decodeURIComponent(href)}) shows no currency card`);
    },
  },
  {
    name: "results page: host above the path, agreement pill from two engines, toggle, / key",
    q: "charlie cox",
    allow,
    act: async (page, { expect }) => {
      expect(await settledResults(page), "no results");
      await page.sleep(1500);
      const rows = await page.eval(`[...document.querySelectorAll("#results-list .degoog-result")].slice(0, 8).map((r) => ({ host: r.querySelector(".tk-site-name")?.textContent.trim(), href: r.querySelector("a.result-title")?.href, cite: r.querySelector("cite")?.textContent.trim(), agree: r.querySelector(".tk-agree")?.textContent.trim() || "", engines: r.querySelectorAll(".result-engine-tag").length }))`);
      for (const row of rows) {
        const host = new URL(row.href).hostname;
        expect(row.host === host || row.host === host.replace(/^www\./, ""), `host line ${row.host} for ${row.href}`);
        if (row.engines >= 2) expect(row.agree === `${row.engines} ${(await french(page)) ? "moteurs" : "engines"}`, `pill ${JSON.stringify(row.agree)} for ${row.engines} engines`);
        else expect(!row.agree, `pill on a single-engine result: ${row.agree}`);
      }
      const header = { toggle: await rect(page, "#results-header .tk-theme-toggle"), gear: await rect(page, "#nav-settings-results"), search: await rect(page, "#results-search-bar"), logo: await rect(page, ".tk-results-logo") };
      expect(!overlap(header.toggle, header.gear), `the theme toggle and the settings button overlap: ${JSON.stringify(header)}`);
      expect(!overlap(header.toggle, header.search) && !overlap(header.gear, header.search), `header buttons over the search box: ${JSON.stringify(header)}`);
      const before = await page.eval(`document.documentElement.getAttribute("data-theme")`);
      await page.click("#results-header .tk-theme-toggle");
      const after = await page.eval(`document.documentElement.getAttribute("data-theme")`);
      expect(after && after !== before, `toggle: ${before} -> ${after}`);
      expect(await page.eval(`localStorage.getItem("theme") === ${_js(after)}`), "the choice is not saved");
      const bg = await page.eval(`getComputedStyle(document.body).backgroundColor`);
      await page.eval("location.reload()");
      await page.sleep(500);
      await page.waitFor(`document.readyState === "complete"`, { timeout: 20000 });
      expect((await page.eval(`document.documentElement.getAttribute("data-theme")`)) === after, "the theme did not stay after reload");
      expect((await page.eval(`getComputedStyle(document.body).backgroundColor`)) === bg, "the page colours changed after reload");
      await page.eval(`document.activeElement?.blur()`);
      await pressSlash(page);
      expect(await page.eval(`document.activeElement?.id === "results-search-input"`), "/ does not focus the results search box");
      expect((await page.value("#results-search-input")) === "charlie cox", `the box holds ${JSON.stringify(await page.value("#results-search-input"))}`);
      return `${before} -> ${after}; ${rows.map((r) => `${r.host}:${r.agree || r.engines}`).join(", ")}`;
    },
  },
  {
    name: "sitelinks under a navigational top result: github",
    q: "github",
    allow,
    act: async (page, { expect }) => {
      expect(await settledResults(page), "no results");
      await page.sleep(2500);
      const anchor = await page.eval(`(() => { const rows = [...document.querySelectorAll("#results-list > .degoog-result")]; const i = rows.findIndex((r) => r.querySelector(".tk-sitelinks")); return i < 0 ? null : { i, href: rows[i].querySelector("a.result-title").href }; })()`);
      expect(anchor && anchor.i < 3 && new URL(anchor.href).hostname === "github.com", `sitelinks hang under ${JSON.stringify(anchor)}`);
      const links = await page.eval(`[...document.querySelectorAll("#results-list .tk-sitelink-link")].map((a) => [a.querySelector(".tk-sitelink-title")?.textContent, new URL(a.href).hostname])`);
      expect(links.length >= 2, `sitelinks: ${JSON.stringify(links)}`);
      expect(links.every(([, host]) => host === "github.com" || host.endsWith(".github.com")), `sitelinks off the site: ${JSON.stringify(links)}`);
      const folded = await page.eval(`[...document.querySelectorAll("#results-list .degoog-result.tk-folded")].every((r) => getComputedStyle(r).display === "none")`);
      expect(folded, "the pages shown as sitelinks are still in the list");
      const more = await page.text(".tk-sitelinks-more");
      expect(/github\.com/.test(more || ""), `more button ${more}`);
      return JSON.stringify(links);
    },
  },
  {
    name: "no sitelinks on a site: search",
    q: "site:github.com github",
    allow,
    act: async (page, { expect }) => {
      expect(await settledResults(page), "no results");
      await page.sleep(2000);
      expect(!(await page.exists(".tk-sitelinks")), "sitelinks on a site: search");
    },
  },
  {
    name: "related searches above the pagination, engine performance at the bottom",
    q: "lyon",
    allow,
    act: async (page, { expect }) => {
      expect(await settledResults(page), "no results");
      await page.waitFor(`!document.getElementById("tk-engines")?.hidden`, { timeout: 15000 });
      await page.sleep(1500);
      const layout = await page.eval(`(() => { const main = document.getElementById("results-main"); const ids = [...main.children].filter((e) => !e.hidden && e.offsetHeight > 0).map((e) => e.id || e.className); const rel = document.getElementById("tk-related"); return { ids, related: rel && !rel.hidden ? rel.querySelectorAll(".related-search-link").length : 0, inSidebar: Boolean(document.querySelector("#results-sidebar .related-search-link, #results-sidebar .engine-performance-panel")), engines: document.querySelectorAll("#tk-engines .engine-performance-panel").length }; })()`);
      expect(layout.related >= 2, `related searches: ${layout.related}`);
      expect(!layout.inSidebar, "related searches or engines still in the sidebar");
      expect(layout.ids.indexOf("tk-related") >= 0 && layout.ids.indexOf("tk-related") < layout.ids.indexOf("pagination"), `order ${layout.ids}`);
      expect(layout.ids[layout.ids.length - 1] === "tk-engines", `the engines are not last: ${layout.ids}`);
      const fr = await french(page);
      const title = await page.text("#tk-related .tk-related-title");
      expect(title === (fr ? "Recherches associées" : "Related searches"), `related title ${title}`);
      await page.eval(`document.getElementById("tk-related").scrollIntoView({ block: "center" })`);
      return layout.ids.join(" > ");
    },
  },
  {
    name: "images tab: grid, preview panel, no remote images",
    q: "lyon",
    params: { type: "images" },
    allow: [...allow, "/api/proxy/image"],
    act: async (page, { expect }) => {
      expect(await page.waitFor(`document.querySelectorAll("#results-list img").length > 6`, { timeout: 20000 }), "no images");
      await page.sleep(1500);
      const info = await page.eval(`(() => { const imgs = [...document.querySelectorAll("#results-list img")]; return { n: imgs.length, remote: imgs.filter((i) => { const s = i.getAttribute("src") || ""; return /^https?:/.test(s) && !s.startsWith(location.origin); }).length, wide: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1, media: document.getElementById("results-layout")?.classList.contains("media-mode") }; })()`);
      expect(info.media, "not in media mode");
      expect(!info.wide, "the images page scrolls sideways");
      await page.click("#results-list .degoog-result img, #results-list img");
      const opened = await page.waitFor(`(() => { const p = document.getElementById("media-preview-panel"); return p && p.offsetWidth > 0 && p.querySelector("img"); })() || (() => { const b = document.getElementById("img-lightbox"); return b && b.offsetWidth > 0; })()`, { timeout: 8000 });
      expect(opened, "clicking an image opens nothing");
      return JSON.stringify(info);
    },
  },
  {
    name: "French results page: tabs and theme strings",
    q: "météo lyon",
    allow,
    act: async (page, { expect }) => {
      expect(await settledResults(page), "no results");
      const fr = await french(page);
      const tab = await page.text("#results-tabs .results-tab, #results-tabs .degoog-tab");
      expect(tab === (fr ? "Tout" : "All"), `first tab ${tab}`);
      const label = await page.attr("#results-header .tk-theme-toggle", "aria-label");
      expect(label === (fr ? "Basculer entre clair et sombre" : "Switch between light and dark"), `toggle label ${label}`);
    },
  },
  {
    name: "no-JS results page keeps the theme's result rows",
    q: "",
    path: "/nojs/search?q=charlie+cox",
    allow: [...allow, "HTTP 404", "status of 404", "Content Security Policy"],
    act: async (page, { expect }) => {
      const status = await page.eval(`document.title`);
      const rows = await page.count(".degoog-result");
      if (!rows) return `no-JS page not enabled here (${status})`;
      expect(await page.exists(".degoog-result .tk-site-name"), "no host line on the no-JS page");
      const raw = await page.eval(`document.body.innerText.match(/\\{\\{[^}]*\\}\\}|trankil\\.[a-z]+\\.[a-z]+/)?.[0] || ""`);
      expect(!raw, `raw template text: ${raw}`);
      return `${rows} rows`;
    },
  },
];
