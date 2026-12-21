import { fold, formatNumber } from "../_kit/kit.js";
import { INDICES, parseIndexQuery } from "./indices.js";
import { quotePage } from "./yahoo.js";

const NS = "trankil-markets-slot";
const TREND_RANGES = ["5d", "1m", "1y", "max"];
const RANGE_NAMES = { "5d": "5 days", "1m": "1 month", "1y": "1 year", max: "the full history" };
const MAX_TREND_POINTS = 24;
const MAX_NAME = 60;

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const text = slot.t?.(full, vars, locale);
  return typeof text === "string" && text !== full ? text : "";
};

const _nameArg = (args) => String(args?.index ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_NAME);

const _rangeArg = (args) => (TREND_RANGES.includes(args?.range) ? args.range : "1m");

const _find = (name) => {
  const id = parseIndexQuery(name)?.id;
  if (id) return id;
  const want = fold(name);
  return Object.keys(INDICES).find((key) => fold(INDICES[key].symbol) === want || fold(INDICES[key].name) === want || key === want) || "";
};

const _fixed = (n) => (Math.round(n * 100) / 100).toFixed(2);

const _signed = (n) => `${n > 0 ? "+" : ""}${_fixed(n)}`;

const _day = (idx, seconds) => new Intl.DateTimeFormat("en-CA", { timeZone: idx.tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(seconds * 1000);

const _stamp = (idx, seconds, range) =>
  range === "5d"
    ? new Intl.DateTimeFormat("en-CA", { timeZone: idx.tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(seconds * 1000).replace(",", "")
    : _day(idx, seconds);

const _sample = (points) => {
  if (points.length <= MAX_TREND_POINTS) return points;
  const step = (points.length - 1) / (MAX_TREND_POINTS - 1);
  return Array.from({ length: MAX_TREND_POINTS }, (_, i) => points[Math.round(i * step)]);
};

const _trend = (idx, chart, range) => {
  const points = chart?.points || [];
  if (points.length < 2) return `No trend data over ${RANGE_NAMES[range]}.`;
  const [first, last] = [points[0], points[points.length - 1]];
  const low = points.reduce((a, b) => (b[1] < a[1] ? b : a));
  const high = points.reduce((a, b) => (b[1] > a[1] ? b : a));
  const pct = ((last[1] - first[1]) / first[1]) * 100;
  return [
    `Trend over ${RANGE_NAMES[range]}: from ${_fixed(first[1])} (${_stamp(idx, first[0], range)}) to ${_fixed(last[1])} (${_stamp(idx, last[0], range)}), ${_signed(pct)}%; low ${_fixed(low[1])} (${_stamp(idx, low[0], range)}), high ${_fixed(high[1])} (${_stamp(idx, high[0], range)}).`,
    `Points: ${_sample(points).map(([t, v]) => `${_stamp(idx, t, range)} ${_fixed(v)}`).join("; ")}.`,
  ].join("\n");
};

const _quoteLine = (idx, quote, open) =>
  `${idx.name} (${idx.symbol}, ${idx.exchange}): ${_fixed(quote.value)}, ${_signed(quote.change)} (${_signed(quote.pct)}%) against the previous close. ${open ? `Trading now (session of ${quote.date})` : `Market closed; last session ${quote.date}`}, dates in the exchange's time zone ${idx.tz}, regular hours ${idx.open}-${idx.close}.`;

const _summary = (slot, idx, quote, open, locale) => {
  const value = formatNumber(quote.value, locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const change = formatNumber(quote.pct / 100, locale, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" });
  return _say(slot, "ai.summary", { name: idx.name, value, change, state: _say(slot, open ? "open" : "closed", {}, locale) }, locale);
};

export const toolsFor = (slot, { latest, chart, open } = {}) => [
  {
    name: "market_index",
    group: "markets",
    use: "a stock index's last value, day change and trend (CAC 40, S&P 500, DAX…)",
    description: `A major stock index's last value and day change, whether its market is open, and its trend over a range, from Yahoo Finance (delayed data). Covered indices: ${Object.values(INDICES).map((idx) => idx.name).join(", ")}.`,
    parameters: {
      type: "object",
      properties: {
        index: { type: "string", description: "The index name or Yahoo symbol, like CAC 40, S&P 500, Dow Jones, ^FCHI." },
        range: { type: "string", enum: TREND_RANGES, description: "The trend range: 5d, 1m (default), 1y or max." },
      },
      required: ["index"],
    },
    call: (args) => {
      const range = _rangeArg(args);
      return `market_index("${_nameArg(args)}"${range === "1m" ? "" : `, range: ${range}`})`;
    },
    run: async (args, ctx) => {
      const locale = ctx?.locale;
      const asked = _nameArg(args);
      const id = asked ? _find(asked) : "";
      if (!id) {
        return {
          text: `"${asked}" is not an index this tool covers. Covered indices: ${Object.values(INDICES).map((idx) => idx.name).join(", ")}.`,
          summary: _say(slot, "ai.notFound", { name: asked }, locale),
        };
      }
      const idx = INDICES[id];
      const range = _rangeArg(args);
      const { quote } = await latest(idx);
      const trend = await chart(idx, range).catch(() => null);
      const isOpen = open(idx, quote, Number.isFinite(ctx?.now) ? ctx.now : Date.now());
      return {
        text: [_quoteLine(idx, quote, isOpen), _trend(idx, trend, range), "Source: Yahoo Finance, delayed data. Not financial advice."].join("\n"),
        summary: _summary(slot, idx, quote, isOpen, locale),
        sources: [{ title: `${idx.name} (${idx.symbol}) on Yahoo Finance`, url: quotePage(idx.symbol), snippet: _quoteLine(idx, quote, isOpen), name: "Yahoo Finance" }],
      };
    },
  },
];
