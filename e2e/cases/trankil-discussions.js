const CARD = '.tk-w[data-tk="discussions"]';
const T = 25000;

const _rows = async (page, { expect }) => {
  const links = await page.eval(`[...document.querySelectorAll('${CARD} a.tk-disc-row')].map((a) => a.getAttribute("href"))`);
  expect(links.length >= 1 && links.length <= 5, `expected 1 to 5 threads, saw ${links.length}`);
  const bad = links.filter((href) => !/^https:\/\/(?:www\.reddit\.com\/r\/\w+\/comments\/|lemmy\.world\/post\/\d+$|news\.ycombinator\.com\/item\?id=\d+$)/.test(href));
  expect(bad.length === 0, `unexpected thread links ${bad.join(", ")}`);
  const more = await page.attr(`${CARD} .tk-src a`, "href");
  expect(Boolean(more), "no More link");
  return links.join(" ");
};

const _rowsIn = (label) => async (page, ctx) => {
  const out = await _rows(page, ctx);
  const text = await page.text(`${CARD} .tk-src a`);
  ctx.expect(text === label, `the footer link says "${text}", expected "${label}"`);
  return out;
};

export default [
  { q: "best laptop for programming", kind: "discussions", has: ["Discussions"], timeout: T, act: _rows },
  { q: "best laptop reddit", kind: "discussions", has: ["Discussions"], timeout: T, act: _rows },
  { q: "best self hosted search engine", kind: "discussions", has: ["Discussions"], timeout: T, act: _rowsIn("More") },
  { q: "proxmox vs truenas", kind: "discussions", has: ["Discussions"], timeout: T, act: _rows },
  { q: "vim vs emacs", kind: "discussions", has: ["Discussions"], timeout: T, act: _rows },
  { q: "alternative to notion", kind: "discussions", has: ["Discussions"], timeout: T, act: _rows },
  { q: "meilleure distribution linux", kind: "discussions", has: ["Discussions"], not: [" comments", " on Lemmy"], timeout: T, act: _rowsIn("Plus") },
  { q: "quelle est la meilleure distribution linux ?", kind: "discussions", has: ["Plus"], timeout: T },
  { q: "alternatives à google photos", kind: "discussions", has: ["Discussions", "Google Photos"], not: [" on Lemmy"], timeout: T, act: _rowsIn("Plus") },
  { q: "jellyfin sur reddit", kind: "discussions", has: ["Plus"], timeout: T, act: _rows },
  { q: "vim ou emacs lequel choisir", kind: "discussions", has: ["Plus"], timeout: T },
  { q: "best vpn", kind: "discussions", has: ["Discussions", "r/"], timeout: T, act: _rows },
  { q: "best friend", none: "discussions" },
  { q: "meilleur ami", none: "discussions" },
  { q: "best buy", none: "discussions" },
  { q: "avis de décès", none: "discussions" },
  { q: "psg vs om", none: "discussions" },
  { q: "recette crêpes", none: "discussions" },
];
