import { fetchJson } from "../_kit/kit.js";

const API = "https://api.frankfurter.dev/v1";
const CACHE_TTL_MS = 60 * 60 * 1000;
const MAX_POINTS = 160;
const DAY_MS = 24 * 60 * 60 * 1000;

export const MAX_AMOUNT = 1e12;
export const DEFAULT_RANGE = "1m";
export const RANGES = { "7d": 7, "1m": 30, "1y": 365, "5y": 5 * 365 };
export const ECB_PAGE = "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html";

export const CURRENCIES = new Set([
  "AUD", "BGN", "BRL", "CAD", "CHF", "CNY", "CZK", "DKK", "EUR", "GBP", "HKD",
  "HUF", "IDR", "ILS", "INR", "ISK", "JPY", "KRW", "MXN", "MYR", "NOK", "NZD",
  "PHP", "PLN", "RON", "SEK", "SGD", "THB", "TRY", "USD", "ZAR",
]);

const _env = { fetch: null, cache: null };

export function initRates(ctx) {
  _env.fetch = ctx?.fetch ?? _env.fetch;
  _env.cache = ctx?.useCache?.(`ext:${ctx.pluginId || "trankil-currency"}:series`, CACHE_TTL_MS) ?? null;
}

const _isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

const _downsample = (values) => {
  if (values.length <= MAX_POINTS) return values;
  const step = (values.length - 1) / (MAX_POINTS - 1);
  return Array.from({ length: MAX_POINTS }, (_, i) => values[Math.round(i * step)]);
};

export const rateSeries = async (from, to, range = DEFAULT_RANGE, context = _env) => {
  const key = `${from}:${to}:${range}`;
  const cached = await _env.cache?.get(key);
  if (cached) return cached;
  const start = _isoDay(Date.now() - RANGES[range] * DAY_MS);
  const data = await fetchJson(context, `${API}/${start}..?base=${from}&symbols=${to}`);
  const days = Object.keys(data?.rates || {}).sort();
  const points = days.map((d) => Number(data.rates[d]?.[to])).filter(Number.isFinite);
  if (!points.length) throw new Error(`No ${from}/${to} rates`);
  const series = { date: days[days.length - 1], rate: points[points.length - 1], values: _downsample(points) };
  await _env.cache?.set(key, series);
  return series;
};

const RATE_DIGITS = 5;

const _rateDecimals = (n) => Math.min(8, Math.max(0, RATE_DIGITS - 1 - Math.floor(Math.log10(Math.abs(n) || 1))));

export const fmtRate = (n, locale) =>
  new Intl.NumberFormat(locale, { minimumFractionDigits: _rateDecimals(n), maximumFractionDigits: _rateDecimals(n) }).format(n);

export const fmtMoney = (n, currency, locale, display = "symbol") =>
  new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    currencyDisplay: display,
    ...(Number.isInteger(n) && display === "name" ? { minimumFractionDigits: 0 } : {}),
  }).format(n);

export const fmtDay = (iso, locale) =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(Date.parse(iso));
