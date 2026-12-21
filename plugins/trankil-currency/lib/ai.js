import { CURRENCIES, DEFAULT_RANGE, ECB_PAGE, MAX_AMOUNT, fmtDay, fmtMoney, rateSeries } from "./rates.js";

const NS = "trankil-currency-slot";
const CODE = /^[A-Z]{3}$/;

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const text = slot.t?.(full, vars, locale);
  return typeof text === "string" && text !== full ? text : "";
};

const _code = (raw) => String(raw ?? "").trim().toUpperCase().slice(0, 8);

const _machine = (n) => String(Number(n.toPrecision(10)));

const _money = (n, currency, locale) => {
  try {
    return fmtMoney(n, currency, locale);
  } catch {
    return `${_machine(n)} ${currency}`;
  }
};

export const toolsFor = (slot) => [
  {
    name: "convert_currency",
    group: "convert",
    use: "convert money between currencies at the latest ECB reference rate",
    description:
      "Convert an amount between two currencies at the latest European Central Bank reference rate, with the rate's date and its range over the last month. About 30 major currencies (EUR, USD, GBP, JPY, CHF, CAD, CNY…), no crypto. The ECB page is added as a new numbered result.",
    parameters: {
      type: "object",
      properties: {
        amount: { type: "number", description: "The amount to convert." },
        from: { type: "string", description: "ISO currency code to convert from, like EUR." },
        to: { type: "string", description: "ISO currency code to convert to, like JPY." },
      },
      required: ["amount", "from", "to"],
    },
    call: (args) => `ecb.convert(${String(args?.amount ?? "?").slice(0, 24)}, "${_code(args?.from)}", "${_code(args?.to)}")`,
    run: async (args, ctx) => {
      const locale = ctx?.locale;
      const amount = Number(args?.amount ?? 1);
      const from = _code(args?.from);
      const to = _code(args?.to);
      if (!Number.isFinite(amount) || Math.abs(amount) > MAX_AMOUNT || !CODE.test(from) || !CODE.test(to)) {
        return { text: "Call convert_currency with an amount and two three-letter currency codes, like 12, EUR, JPY.", summary: _say(slot, "ai.failed", {}, locale) };
      }
      const missing = [from, to].find((code) => !CURRENCIES.has(code));
      if (missing) {
        return {
          text: `The ECB publishes no reference rate for ${missing}. It has rates for ${[...CURRENCIES].join(", ")}.`,
          summary: _say(slot, "ai.unknown", { code: missing }, locale),
        };
      }
      if (from === to) return { text: `${_machine(amount)} ${from} = ${_machine(amount)} ${to}.`, summary: `${_money(amount, from, locale)} = ${_money(amount, to, locale)}` };
      const series = await rateSeries(from, to, DEFAULT_RANGE);
      const value = amount * series.rate;
      const line = `${_machine(amount)} ${from} = ${_machine(value)} ${to} at the ECB reference rate of ${series.date} (1 ${from} = ${_machine(series.rate)} ${to})`;
      const range = `Over the last month, 1 ${from} was worth between ${_machine(Math.min(...series.values))} and ${_machine(Math.max(...series.values))} ${to}.`;
      return {
        text: `${line}. ${range}`,
        summary: _say(slot, "ai.summary", { amount: _money(amount, from, locale), value: _money(value, to, locale), date: fmtDay(series.date, locale) }, locale),
        sources: [{ title: `ECB euro reference rates: ${from} to ${to}, ${series.date}`, url: ECB_PAGE, snippet: `${line}.`, name: "ECB" }],
      };
    },
  },
];
