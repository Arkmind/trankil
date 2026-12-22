const CARD = '.tk-w[data-tk="prices"]';
const T = 30000;
const EUR = /\d[\d\u202f\u00a0 ]*(?:,\d{2})?\s?€/;
const USD = /\$\d[\d,]*(?:\.\d{2})?/;

const _rows = async (page, { expect }) => {
  const rows = await page.eval(`[...document.querySelectorAll('${CARD} a.tk-prc-row')].map((a) => [a.getAttribute("href"), a.querySelector(".tk-prc-shop")?.textContent.trim(), a.querySelector(".tk-prc-price")?.textContent.trim()])`);
  expect(rows.length >= 2 && rows.length <= 5, `expected 2 to 5 shops, saw ${rows.length}`);
  expect(rows.every(([href, shop, price]) => /^https?:\/\//.test(href) && shop && /\d/.test(price)), `odd rows ${JSON.stringify(rows)}`);
  const prices = rows.map(([, , p]) => Number(p.replace(/[^\d,.]/g, "").replace(/[\u202f\u00a0 ]/g, "").replace(/,(\d{2})$/, ".$1").replace(/,/g, "")));
  expect(prices.every((p, i) => i === 0 || p >= prices[i - 1]), `prices not ascending ${prices.join(" ")}`);
  const hosts = new Set(rows.map(([href]) => new URL(href).hostname.replace(/^www\./, "")));
  expect(hosts.size === rows.length, "two rows from the same shop");
  return rows.map((r) => r.slice(1).join(" ")).join(" | ");
};

export default [
  { q: "prix iphone 16", kind: "prices", has: [EUR, "pages marchandes", "Pages marchandes, lues via schema.org"], not: ["shop pages"], timeout: T, act: _rows },
  { q: "iphone 16 prix", kind: "prices", has: [EUR], timeout: T, act: _rows },
  { q: "prix ps5 pro", kind: "prices", has: [EUR], timeout: T, act: _rows },
  { q: "prix nintendo switch 2", kind: "prices", has: [EUR], timeout: T, act: _rows },
  { q: "prix immobilier paris", none: "prices" },
  { q: "le juste prix", none: "prices" },
  { q: "prix carte grise", none: "prices" },
  { q: "prix de l'or", none: "prices" },
  { q: "prix essence", none: "prices" },
  { q: "prix nobel", none: "prices" },
  { q: "grand prix de monaco", none: "prices" },
  { q: "bitcoin price", none: "prices" },
  { q: "iphone 16", none: "prices" },
];
