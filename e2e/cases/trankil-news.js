const CARD = '.tk-w[data-tk="news"]';
const AGO_EN = /\b(?:\d+ min|\d+ h|yesterday|\d{1,2} [A-Z][a-z]{2})\b/;
const AGO_FR = /\b(?:\d+ min|\d+ h|hier|\d{1,2} [a-zéû]+\.?)\b/;

const PAGE_FR = Bun.argv.some((arg) => /^fr(?:-|$)/i.test(arg));

const _rows = (min) => async (page, { expect }) => {
  const rows = await page.count(`${CARD} .tk-news-item`);
  expect(rows >= min && rows <= 3, `expected ${min} to 3 headlines, saw ${rows}`);
  const links = await page.eval(`[...document.querySelectorAll('${CARD} .tk-news-item')].map((a) => [a.getAttribute("href"), a.getAttribute("target"), a.getAttribute("rel")])`);
  expect(links.every(([href, target, rel]) => /^https?:\/\//.test(href) && target === "_blank" && /noopener/.test(rel)), `odd headline links ${JSON.stringify(links)}`);
  const empty = await page.eval(`[...document.querySelectorAll('${CARD} .tk-news-title')].filter((t) => !t.textContent.trim()).length`);
  expect(empty === 0, `${empty} empty titles`);
};

export default [
  { q: "news", kind: "news", has: PAGE_FR ? ["Dans vos flux", "6 flux suivis", AGO_FR] : ["From your feeds", "6 feeds you follow", AGO_EN], not: ["Full coverage", "Toute l’actualité"], act: _rows(3) },
  { q: "latest news", kind: "news", has: ["From your feeds", "6 feeds you follow"], not: ["Dans vos flux"] },
  { q: "actus", kind: "news", has: ["Dans vos flux", "6 flux suivis", AGO_FR], not: ["From your feeds", "feeds you follow"], act: _rows(3) },
  { q: "les infos d'aujourd'hui", kind: "news", has: ["Dans vos flux"] },
  { q: "dernières nouvelles", kind: "news", has: ["Dans vos flux"] },
  { q: "à la une", kind: "news", has: ["Dans vos flux"] },
  { q: "actualités france", kind: "news", has: ["Dans vos flux", "France", "Toute l’actualité"], act: _rows(1) },
  { q: "actu ia", kind: "news", has: ["Dans vos flux", "Toute l’actualité"], act: _rows(1) },
  { q: "info france", kind: "news", has: ["Dans vos flux", "France"] },
  { q: "quoi de neuf sur claude", kind: "news", has: ["Claude", "Dans vos flux"] },
  { q: "news about claude", kind: "news", has: ["Claude", "From your feeds", "Full coverage"] },
  { q: "news about zqxjkvw", none: "news" },
  { q: "fox news", none: "news" },
  { q: "apple news", none: "news" },
  { q: "newsletter", none: "news" },
  { q: "journal intime", none: "news" },
  { q: "infos pratiques mairie", none: "news" },
  { q: "france info", none: "news" },
];
