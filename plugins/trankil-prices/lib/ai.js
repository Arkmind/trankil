import { normTokens } from "./jsonld.js";
import { compareRows, money, readOffers } from "./offers.js";

const NS = "trankil-prices-slot";
const MAX_PRODUCT = 120;
const MAX_URLS = 8;
const MAX_TOKENS = 8;

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const text = slot.t?.(full, vars, locale);
  return typeof text === "string" && text !== full ? text : "";
};

const _product = (raw) => String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_PRODUCT);

const _urls = (raw) => (Array.isArray(raw) ? raw.filter((url) => typeof url === "string" && url.length <= 2000).slice(0, MAX_URLS) : []);

const _pages = (args, ctx) => {
  const urls = _urls(args?.urls);
  if (urls.length) return urls.map((url) => ({ url }));
  return Array.isArray(ctx?.results) ? ctx.results : [];
};

const _notes = (row) => [row.condition !== "new" ? row.condition : "", row.preorder ? "pre-order" : "", row.free ? "free delivery" : ""].filter(Boolean);

const _offer = (row) => [`${row.price} ${row.currency}`, ..._notes(row)].join(", ");

const _summary = (slot, rows, locale) => {
  const [best] = rows;
  const plural = new Intl.PluralRules(locale).select(rows.length) === "one" ? "one" : "other";
  return _say(slot, `ai.summary.${plural}`, { price: money(best.price, best.currency, locale), shop: best.shop, count: rows.length }, locale);
};

export const toolsFor = (slot) => [
  {
    name: "compare_prices",
    group: "prices",
    use: "the price of a product in the shops among the results, cheapest first",
    description:
      "Read a product's price on shop pages, from their schema.org data: by default the shop pages among the page's own results, or the shop page URLs you give (for example numbered results from your searches). Gives each shop's price, condition and delivery note, cheapest first, in one currency. The shop pages are added as numbered results. Not for stocks, crypto, fuel, rent or travel.",
    parameters: {
      type: "object",
      properties: {
        product: { type: "string", description: "The product, with its brand and model, like Calmboard 75 or iPhone 15 128 GB." },
        urls: { type: "array", items: { type: "string" }, description: "Optional: up to 8 shop page URLs to read instead of the page's results." },
      },
      required: ["product"],
    },
    call: (args) => {
      const urls = _urls(args?.urls).length;
      return `prices(${JSON.stringify(_product(args?.product))}${urls ? `, ${urls} page${urls === 1 ? "" : "s"}` : ""})`;
    },
    run: async (args, ctx) => {
      const locale = ctx?.locale;
      const product = _product(args?.product);
      const tokens = normTokens(product);
      if (!tokens.length || tokens.length > MAX_TOKENS || !/\p{L}/u.test(product)) {
        return { text: "Call compare_prices with a product name, with its brand and model." };
      }
      const none = _say(slot, "ai.none", { product }, locale);
      const pages = _pages(args, ctx);
      if (!pages.length) return { text: "There are no shop pages to read: search for the product first, then pass the shop page URLs.", summary: none };
      const found = await readOffers(pages);
      const rows = compareRows(found, tokens, locale, 1);
      if (!rows.length) {
        const others = found.length ? ` Prices were found for other products only: ${found.slice(0, 3).map((row) => row.name).join("; ")}.` : "";
        return { text: `None of the shop pages read had a price for "${product}" in their schema.org data.${others}`, summary: none };
      }
      const lines = rows.map((row, i) => `${i + 1}. ${row.shop}: ${_offer(row)} - "${row.name}" ${row.url}`);
      return {
        text: [`Prices for "${product}" read from the shop pages' schema.org data, cheapest first:`, ...lines, "Prices change: tell the user to check the shop."].join("\n"),
        summary: _summary(slot, rows, locale),
        sources: rows.map((row) => ({ title: `${row.name} - ${row.shop}`, url: row.url, snippet: `${_offer(row)} at ${row.shop}`, name: row.shop })),
      };
    },
  },
];
