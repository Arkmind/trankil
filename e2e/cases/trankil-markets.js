const CARD = '.tk-w[data-tk="markets"]';
const NUMBER_EN = /\d{1,3}(?:,\d{3})*\.\d{2}/;
const NUMBER_FR = /\d{1,3}(?:[\u202f\u00a0 ]\d{3})*,\d{2}/;
const PAGE_FR = Bun.argv.some((arg) => /^fr(?:-|$)/i.test(arg));
const PAGE = PAGE_FR
  ? { open: "ouvert", closed: "fermé", trading: "Séance en cours", number: NUMBER_FR, advice: "Pas un conseil financier" }
  : { open: "open", closed: "closed", trading: "Trading now", number: NUMBER_EN, advice: "Not financial advice" };

const _range = (label, range) => async (page, { expect }) => {
  const before = await page.attr(`${CARD} .tk-mk-line`, "d");
  await page.click(`${CARD} [data-range="${range}"]`);
  await page.waitFor(`document.querySelector('${CARD} [data-range="${range}"]').classList.contains("tk-on")`, { timeout: 8000 });
  const after = await page.attr(`${CARD} .tk-mk-line`, "d");
  const on = await page.attr(`${CARD} [data-range="${range}"]`, "aria-pressed");
  expect(on === "true", `${label}: chip not pressed`);
  expect(after && after !== before && /^M[\d.]+ [\d.]+ L/.test(after), `${label}: chart line did not change`);
  const pts = (after || "").split("L").length;
  return `${label}: ${pts} points`;
};

export default [
  { q: "cac 40", kind: "markets", has: ["CAC 40", "Euronext Paris", PAGE.open, PAGE.trading, PAGE.number, "Yahoo Finance", PAGE.advice] },
  { q: "CAC40", kind: "markets", has: ["CAC 40"] },
  { q: "cac 40 aujourd'hui", kind: "markets", has: ["CAC 40", "Euronext Paris", "ouvert", "Séance en cours", NUMBER_FR, "Pas un conseil"], not: ["Trading now", "delayed"] },
  { q: "où en est le cac 40 ?", kind: "markets", has: ["CAC 40", "ouvert"] },
  { q: "cours du cac 40", kind: "markets", has: ["CAC 40", NUMBER_FR] },
  { q: "comment va la bourse", kind: "markets", has: ["CAC 40"] },
  { q: "bourse de tokyo", kind: "markets", has: ["Nikkei 225", "fermé"] },
  { q: "nasdaq", kind: "markets", has: ["Nasdaq Composite", PAGE.closed, PAGE.number] },
  { q: "dow jones today", kind: "markets", has: ["Dow Jones", "NYSE", "closed", NUMBER_EN, "Not financial advice"] },
  { q: "s&p 500", kind: "markets", has: ["S&P 500"], not: ["&amp;"] },
  { q: "le dow jones", kind: "markets", has: ["Dow Jones", "fermé"] },
  { q: "wall street aujourd'hui", kind: "markets", has: ["Dow Jones"] },
  { q: "dax", kind: "markets", has: ["DAX", "Xetra", PAGE.open] },
  { q: "ftse 100", kind: "markets", has: ["FTSE 100", PAGE_FR ? "Bourse de Londres" : "London Stock Exchange"] },
  { q: "nikkei", kind: "markets", has: ["Nikkei 225", PAGE_FR ? "Bourse de Tokyo" : "Tokyo Stock Exchange", PAGE.closed] },
  { q: "ftse 100 quote", kind: "markets", has: ["FTSE 100", "London Stock Exchange", "open", "Trading now"] },
  { q: "spx", kind: "markets", has: ["S&P 500"] },
  { q: "euro stoxx 50", kind: "markets", has: ["Euro Stoxx 50"] },
  { q: "cac 40", name: "cac 40 range 5 D", kind: "markets", act: _range("5 D", "5d") },
  { q: "cac 40", name: "cac 40 range 1 Y", kind: "markets", act: _range("1 Y", "1y") },
  { q: "nasdaq", name: "nasdaq range Max", kind: "markets", act: _range("Max", "max") },
  { q: "cac 40 aujourd'hui", name: "cac 40 range 1 M (fr)", kind: "markets", act: _range("1 M", "1m") },
  { q: "cours apple", none: "markets" },
  { q: "AAPL", none: "markets" },
  { q: "bitcoin", none: "markets" },
  { q: "cac 40 composition", none: "markets" },
  { q: "dow chemical", none: "markets" },
  { q: "cac 40 news", none: "markets" },
  { q: "wall street", none: "markets" },
];
