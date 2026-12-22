import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { PLUGINS_DIR } from "../../scripts/sync-kit.mjs";
import { aiContext, aiToolsOf, callRoute, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, routes, bank, mod } = await loadPlugin("trankil-currency");
const { parseQuery, parseAmount } = mod;
const rates = await import(join(PLUGINS_DIR, "trankil-currency", "lib", "rates.js"));

const SERIES = {
  amount: 1,
  base: "EUR",
  start_date: "2026-11-20",
  end_date: "2026-12-18",
  rates: {
    "2026-11-20": { JPY: 159.58 },
    "2026-12-01": { JPY: 162.71 },
    "2026-12-18": { JPY: 161.08 },
  },
};

const frankfurter = () => fakeFetch([[/api\.frankfurter\.dev\/v1\/\d{4}-\d{2}-\d{2}\.\.\?base=EUR&symbols=JPY/, SERIES]]);

describe("trankil-currency parsing", () => {
  test.each([
    ["12 € in yen", { amount: 12, from: "EUR", to: "JPY" }],
    ["12€ to jpy", { amount: 12, from: "EUR", to: "JPY" }],
    ["$100 in eur", { amount: 100, from: "USD", to: "EUR" }],
    ["100 usd en euros", { amount: 100, from: "USD", to: "EUR", lang: "fr" }],
    ["1 000,50 eur to chf", { amount: 1000.5, from: "EUR", to: "CHF" }],
    ["1,250 gbp in usd", { amount: 1250, from: "GBP", to: "USD" }],
    ["eur to usd", { amount: 1, from: "EUR", to: "USD" }],
    ["20 swiss francs in euros", { amount: 20, from: "CHF", to: "EUR" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each(["5 miles in km", "10 kgs to lbs", "eur in eur", "12 € 5 in yen", "weather tomorrow", "100 xyz in eur"])(
    "ignores %s",
    (query) => {
      expect(slot.trigger(query)).toBe(false);
    },
  );

  test("rates keep five significant digits, as the ECB publishes them", () => {
    expect(rates.fmtRate(1.1941, "en-US")).toBe("1.1941");
    expect(rates.fmtRate(1.07, "fr-FR")).toBe("1,0700");
    expect(rates.fmtRate(1.099, "en-US")).toBe("1.0990");
    expect(rates.fmtRate(25.123, "en-US")).toBe("25.123");
    expect(rates.fmtRate(161.08, "en-US")).toBe("161.08");
    expect(rates.fmtRate(1 / 173.05, "en-US")).toBe("0.0057787");
    expect(rates.fmtRate(17452.31, "en-US")).toBe("17,452");
  });

  test("amount parsing", () => {
    expect(parseAmount("12,5")).toBe(12.5);
    expect(parseAmount("1.234.567")).toBe(1234567);
    expect(parseAmount("0")).toBe(null);
  });
});

describe("trankil-currency in French", () => {
  const fr = (amount, from, to) => ({ amount, from, to, lang: "fr" });

  test.each([
    ["12 € en yen", fr(12, "EUR", "JPY")],
    ["100 dollars en euros", fr(100, "USD", "EUR")],
    ["50 eur en usd", fr(50, "EUR", "USD")],
    ["convertir 50 livres en euros", fr(50, "GBP", "EUR")],
    ["50 livres en euros", fr(50, "GBP", "EUR")],
    ["12,5 € en livres", fr(12.5, "EUR", "GBP")],
    ["100 € en livres sterling", fr(100, "EUR", "GBP")],
    ["10 livres turques en euros", fr(10, "TRY", "EUR")],
    ["taux de change euro dollar", fr(1, "EUR", "USD")],
    ["taux de change eur/usd", fr(1, "EUR", "USD")],
    ["taux euro dollar", fr(1, "EUR", "USD")],
    ["cours du dollar en euro", fr(1, "USD", "EUR")],
    ["convertisseur euro dollar", fr(1, "EUR", "USD")],
    ["combien font 20 euros en dollars", fr(20, "EUR", "USD")],
    ["Combien fait 20 € en $ ?", fr(20, "EUR", "USD")],
    ["20 euros ça fait combien en dollars", fr(20, "EUR", "USD")],
    ["20 euros c’est combien en dollars", fr(20, "EUR", "USD")],
    ["20 euros = combien de dollars", fr(20, "EUR", "USD")],
    ["combien de dollars pour 20 euros", fr(20, "EUR", "USD")],
    ["combien de yens pour 100 euros", fr(100, "EUR", "JPY")],
    ["un euro en dollar", fr(1, "EUR", "USD")],
    ["euro en dollar", fr(1, "EUR", "USD")],
    ["1 000 euros en dollars", fr(1000, "EUR", "USD")],
    ["1 000,50 € en $", fr(1000.5, "EUR", "USD")],
    ["1,500 euros en dollars", fr(1.5, "EUR", "USD")],
    ["100 dollars canadiens en euros", fr(100, "CAD", "EUR")],
    ["100 dollars américains en euros", fr(100, "USD", "EUR")],
    ["50 francs suisses en euros", fr(50, "CHF", "EUR")],
    ["100 couronnes suédoises en euros", fr(100, "SEK", "EUR")],
    ["100 reais en euros", fr(100, "BRL", "EUR")],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    ["12 € in yen", 12],
    ["conversion euro dollar", 1],
    ["1,500 eur to usd", 1500],
  ])("%s keeps the page language", (query, amount) => {
    const parsed = parseQuery(query);
    expect(parsed.amount).toBe(amount);
    expect(parsed.lang).toBeUndefined();
  });

  test.each([
    ["euro dollar", { amount: 1, from: "EUR", to: "USD" }],
    ["eur/usd", { amount: 1, from: "EUR", to: "USD" }],
    ["eur usd", { amount: 1, from: "EUR", to: "USD" }],
    ["eurusd", { amount: 1, from: "EUR", to: "USD" }],
    ["GBPUSD", { amount: 1, from: "GBP", to: "USD" }],
    ["100 eur usd", { amount: 100, from: "EUR", to: "USD" }],
    ["dollar exchange rate", { amount: 1, from: "USD", to: "EUR" }],
    ["euro to dollar rate", { amount: 1, from: "EUR", to: "USD" }],
    ["livre euro", fr(1, "GBP", "EUR")],
    ["cours du dollar", fr(1, "USD", "EUR")],
    ["cours de l'euro", fr(1, "EUR", "USD")],
    ["cours de l'euro en dollar", fr(1, "EUR", "USD")],
    ["taux de change du yen", fr(1, "JPY", "EUR")],
    ["prix de la livre sterling", fr(1, "GBP", "EUR")],
  ])("a bare pair, a ticker or one currency's rate: %s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each(["10 livres en kg", "livres en anglais", "taux de change", "1 bitcoin en euros", "taux d'intérêt", "cours d'anglais en ligne", "php try", "try php", "real madrid", "won dollar", "euro", "dollars", "ilseur", "eureka", "cadeur"])(
    "ignores %s",
    (query) => {
      expect(slot.trigger(query)).toBe(false);
    },
  );

  test("answers in French on an English page, with French amounts and the swap link in French", async () => {
    const frBank = await readLocale("trankil-currency", "fr");
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: frBank });
    try {
      const fetch = frankfurter();
      const out = await slot.execute("12 € en yen", fakeContext({ fetch, locale: "en-US" }));
      expect(out.html).toContain("12 euros, ça fait");
      expect(out.html).toContain("1\u202f933\u00a0¥");
      expect(out.html).toContain("1 EUR = 161,08 JPY · taux BCE du 18 déc.");
      expect(out.html).toContain("Entre 159,58 et 162,71");
      expect(out.html).toContain("Banque centrale européenne");
      expect(out.html).toContain(">Inverser les devises</a>");
      expect(out.html).toContain('href="?q=12%20JPY%20en%20EUR"');
      expect(out.html).toContain('data-locale="fr-FR"');
      expect(out.html).toContain(">7 J<");
      expect(out.html).not.toContain("{{ t:");
    } finally {
      slot.t = saved;
    }
  });
});

describe("trankil-currency rendering", () => {
  test("shows the converted amount, the ECB rate, the trend and the source", async () => {
    const fetch = frankfurter();
    const out = await slot.execute("12 € in yen", fakeContext({ fetch }));
    const html = resolveTemplates(out.html, bank);
    expect(fetch.calls).toHaveLength(1);
    expect(html).toContain('data-tk="currency"');
    expect(html).toContain("12 euros equals");
    expect(html).toContain("¥1,933");
    expect(html).toContain("1 EUR = 161.08 JPY · ECB rate, Dec 18");
    expect(html).toContain("Range 159.58 to 162.71");
    expect(html).toContain('class="tk-spark"');
    expect(html).toContain("Frankfurter · European Central Bank");
    expect(html).toContain('href="?q=12%20JPY%20in%20EUR"');
    expect(html).toContain('data-range="1m"');
  });

  test("renders nothing when the rate service fails", async () => {
    const fetch = fakeFetch([[/frankfurter/, new Response("nope", { status: 503 })]]);
    const out = await slot.execute("12 € in yen", fakeContext({ fetch }));
    expect(out.html).toBe("");
  });

  test("series route validates input and returns a path", async () => {
    slot.init(fakePluginContext({ fetch: frankfurter() }));
    expect((await callRoute(routes, "get", "/series", { from: "EUR", to: "XXX" })).status).toBe(400);
    const { status, body } = await callRoute(routes, "get", "/series", { from: "EUR", to: "JPY", range: "1y" });
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.d.startsWith("M")).toBe(true);
    expect(body.min).toBe(159.58);
    expect(body.max).toBe(162.71);
  });
});

describe("trankil-currency: the convert_currency tool for AI mode", () => {
  const ECB = "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html";
  const toolWith = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.convert_currency;

  test("offers convert_currency in the convert group and converts at the ECB rate, with the ECB page as source", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["convert_currency"]);
    expect(tools.convert_currency.group).toBe("convert");
    expect(tools.convert_currency.available).toBeUndefined();
    expect(tools.convert_currency.call({ amount: 12, from: "eur", to: "jpy" })).toBe('ecb.convert(12, "EUR", "JPY")');

    const fetch = frankfurter();
    const out = await (await toolWith(fetch)).run({ amount: 12, from: "eur", to: "JPY" }, aiContext());
    expect(fetch.calls).toHaveLength(1);
    expect(out.text).toBe(
      "12 EUR = 1932.96 JPY at the ECB reference rate of 2026-12-18 (1 EUR = 161.08 JPY). Over the last month, 1 EUR was worth between 159.58 and 162.71 JPY.",
    );
    expect(out.summary).toBe("€12.00 = ¥1,933 (ECB, Dec 18)");
    expect(out.sources).toEqual([
      { title: "ECB euro reference rates: EUR to JPY, 2026-12-18", url: ECB, snippet: "12 EUR = 1932.96 JPY at the ECB reference rate of 2026-12-18 (1 EUR = 161.08 JPY).", name: "ECB" },
    ]);
  });

  test("shares the widget's series cache", async () => {
    const fetch = frankfurter();
    const tool = await toolWith(fetch);
    await tool.run({ amount: 1, from: "EUR", to: "JPY" }, aiContext());
    await tool.run({ amount: 50, from: "EUR", to: "JPY" }, aiContext());
    expect(fetch.calls).toHaveLength(1);
  });

  test("a French conversation gets a French summary", async () => {
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-currency", "fr") });
    try {
      const tool = await toolWith(frankfurter());
      const out = await tool.run({ amount: 12, from: "EUR", to: "JPY" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(out.summary).toBe("12,00\u00a0€ = 1\u202f933\u00a0JPY (BCE, 18 déc.)");
      expect((await tool.run({ amount: 1, from: "EUR", to: "BTC" }, aiContext({ locale: "fr-FR", lang: "fr" }))).summary).toBe("Pas de taux BCE pour BTC");
    } finally {
      slot.t = saved;
    }
  });

  test("unknown currencies and bad amounts are explained without a request", async () => {
    const fetch = frankfurter();
    const tool = await toolWith(fetch);
    const btc = await tool.run({ amount: 1, from: "BTC", to: "EUR" }, aiContext());
    expect(btc.text).toContain("The ECB publishes no reference rate for BTC. It has rates for AUD, BGN");
    expect(btc.summary).toBe("No ECB rate for BTC");
    expect((await tool.run({ amount: "lots", from: "EUR", to: "USD" }, aiContext())).text).toContain("two three-letter currency codes");
    expect((await tool.run({ amount: 1, from: "euro", to: "USD" }, aiContext())).text).toContain("two three-letter currency codes");
    expect(await tool.run({ amount: 5, from: "EUR", to: "EUR" }, aiContext())).toEqual({ text: "5 EUR = 5 EUR.", summary: "€5.00 = €5.00" });
    expect(fetch.calls).toHaveLength(0);
  });

  test("throws when the rate service fails", async () => {
    const tool = await toolWith(fakeFetch([[/frankfurter/, new Response("nope", { status: 503 })]]));
    await expect(tool.run({ amount: 12, from: "EUR", to: "JPY" }, aiContext())).rejects.toThrow("HTTP 503");
  });
});
