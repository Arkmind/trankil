const CARD = '.tk-w[data-tk="currency"]';

const num = (text, decimal) => Number(String(text).replace(new RegExp(`[^\\d${decimal === "," ? "," : "."}]`, "g"), "").replace(",", "."));

const consistent = (decimal) => async (page, { expect }) => {
  const big = await page.text(`${CARD} .tk-big`);
  const rate = await page.text(`${CARD} .tk-cur-rate`);
  const lead = await page.text(`${CARD} .tk-m`);
  const amount = num(lead.match(/[\d\s.,\u202f]+/)?.[0] || "", decimal);
  const factor = num(rate.split("=")[1].split(/[A-Z]{3}/)[0], decimal);
  const shown = num(big.replace(/\s*[A-Z]{3}$/, ""), decimal);
  const want = amount * factor;
  expect(Math.abs(shown - want) <= Math.max(0.011, want * 0.002), `${lead} × ${factor} should be about ${want.toFixed(2)}, card shows ${big}`);
  expect(/·/.test(rate) && /\d/.test(rate.split("·")[1]), `rate line lacks a date: ${rate}`);
  return `${lead} ${big} · ${rate}`;
};

const rangeSwitch = async (page, { expect }) => {
  const before = await page.attr(`${CARD} .tk-spark path`, "d");
  const spanBefore = await page.text(`${CARD} .tk-cur-span`);
  await page.click(`${CARD} [data-range="1y"]`);
  await page.waitFor(`document.querySelector('${CARD} [data-range="1y"]').classList.contains("tk-on")`, { timeout: 8000 });
  const after = await page.attr(`${CARD} .tk-spark path`, "d");
  const spanAfter = await page.text(`${CARD} .tk-cur-span`);
  expect(after && after !== before, "the 1 Y chip did not redraw the line");
  expect(spanAfter && spanAfter !== spanBefore && !/\{/.test(spanAfter), `range text after 1 Y: ${spanAfter}`);
  const pressed = await page.eval(`[...document.querySelectorAll('${CARD} [data-range][aria-pressed="true"]')].map((c) => c.dataset.range).join(",")`);
  expect(pressed === "1y", `pressed ranges: ${pressed}`);
  await page.click(`${CARD} [data-range="7d"]`);
  await page.waitFor(`document.querySelector('${CARD} [data-range="7d"]').classList.contains("tk-on")`, { timeout: 8000 });
  expect((await page.attr(`${CARD} .tk-spark path`, "d")) !== after, "the 7 D chip did not redraw the line");
};

export default [
  { q: "12 € in yen", kind: "currency", has: ["12 euros equals", "JPY", "ECB rate"], act: consistent(".") },
  { q: "12 € en dollars", kind: "currency", has: ["12 euros, ça fait", "$", "USD", "taux BCE"], act: consistent(",") },
  { q: "combien font 100 livres en euros", kind: "currency", has: ["100 livres sterling", "€", "EUR"], act: consistent(",") },
  { q: "100 £ en €", kind: "currency", has: "EUR", act: consistent(",") },
  { q: "combien de dollars pour 100 euros", kind: "currency", has: "USD", act: consistent(",") },
  { q: "100 euros ça fait combien en dollars", kind: "currency", has: "USD" },
  { q: "1 234,56 € en yens", kind: "currency", has: ["1 234,56 euros", "JPY"], act: consistent(",") },
  { q: "12,50 € en francs suisses", kind: "currency", has: ["12,50 euros", "CHF"], act: consistent(",") },
  { q: "100 usd to eur", kind: "currency", has: ["100 US dollars equals", "€"], act: consistent(".") },
  { q: "100 dollars canadiens en euros", kind: "currency", has: "EUR" },
  { q: "10 000 ¥ en €", kind: "currency", has: "EUR", act: consistent(",") },
  { q: "taux de change euro dollar", kind: "currency", has: ["1 euro", "USD"] },
  { name: "a bare pair of currency names", q: "euro dollar", kind: "currency", has: ["1 euro", "USD"] },
  { name: "a bare pair of ISO codes", q: "eur usd", kind: "currency", has: "USD" },
  { name: "a forex ticker", q: "eurusd", kind: "currency", has: "USD" },
  { name: "the rate of one currency", q: "cours du dollar", kind: "currency", has: ["1 dollar des États-Unis", "EUR"] },
  { q: "cours de l'euro en dollar", kind: "currency", has: "USD" },
  { q: "100 bitcoin en euros", none: "currency" },
  { q: "euro", none: "currency" },
  { q: "100 euros", none: "currency" },
  { q: "php try", none: "currency" },
  { q: "real madrid", none: "currency" },
  { name: "range chips redraw the line", q: "12 € in yen", kind: "currency", act: rangeSwitch },
  {
    name: "the swap link searches the other way round",
    q: "12 € en dollars",
    kind: "currency",
    act: async (page, { expect }) => {
      await page.click(`${CARD} .tk-src a`);
      const ok = await page.waitFor(`document.querySelector('${CARD}[data-from="USD"][data-to="EUR"]')`, { timeout: 15000 });
      expect(ok, `swap did not open USD → EUR (url ${await page.eval("location.search")})`);
      if (ok) expect(/12 dollars des États-Unis, ça fait/.test(await page.text(CARD)), `swapped card: ${await page.text(CARD)}`);
    },
  },
];
