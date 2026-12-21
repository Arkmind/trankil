import { fetchJson } from "../_kit/kit.js";

const API = "https://query1.finance.yahoo.com/v8/finance/chart/";
const USER_AGENT = "Mozilla/5.0";

export const RANGE_PARAMS = Object.freeze({
  "1d": { range: "1d", interval: "5m" },
  "5d": { range: "5d", interval: "15m" },
  "1m": { range: "1mo", interval: "1d" },
  "1y": { range: "1y", interval: "1d" },
  max: { range: "max", interval: "1mo" },
});

export const quotePage = (symbol) => `https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}/`;

export const chartUrl = (symbol, range) => `${API}${encodeURIComponent(symbol)}?${new URLSearchParams(RANGE_PARAMS[range])}`;

const _finite = (v) => (v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

const _period = (p) => {
  const start = _finite(p?.start);
  const end = _finite(p?.end);
  return start !== null && end !== null && end > start ? { start, end } : null;
};

export const parseChart = (data) => {
  const error = data?.chart?.error;
  if (error) throw new Error(`Yahoo answered ${error.code || "an error"}`);
  const result = data?.chart?.result?.[0];
  const meta = result?.meta;
  if (!meta || typeof meta !== "object") throw new Error("Yahoo returned no chart");
  const times = Array.isArray(result.timestamp) ? result.timestamp : [];
  const closes = result.indicators?.quote?.[0]?.close;
  const points = [];
  times.forEach((t, i) => {
    const time = _finite(t);
    const close = _finite(Array.isArray(closes) ? closes[i] : null);
    if (time !== null && close !== null) points.push([time, close]);
  });
  return {
    price: _finite(meta.regularMarketPrice),
    previousClose: _finite(meta.previousClose),
    chartPreviousClose: _finite(meta.chartPreviousClose),
    time: _finite(meta.regularMarketTime),
    period: _period(meta.currentTradingPeriod?.regular),
    points,
  };
};

export const fetchChart = async (doFetch, symbol, range) =>
  parseChart(await fetchJson({ fetch: doFetch }, chartUrl(symbol, range), { headers: { "User-Agent": USER_AGENT } }));
