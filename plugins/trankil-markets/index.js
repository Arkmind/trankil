import { SLOT_POSITIONS, chip, esc, json, link, localize, makeT, offerAiTools, queryLocale, source, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { INDICES, parseIndexQuery } from "./lib/indices.js";
import { fetchChart, quotePage } from "./lib/yahoo.js";

const NS = "trankil-markets-slot";
const KIND = "markets";
const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_DAYS = 6;
const MAX_POINTS = 160;
const CHART = { width: 320, height: 90, pad: 4 };
const RANGES = ["1d", "5d", "1m", "1y", "max"];
const TTL_MS = { "1d": 60 * 1000, "5d": 5 * 60 * 1000, "1m": 15 * 60 * 1000, "1y": 60 * 60 * 1000, max: 6 * 60 * 60 * 1000 };
const COOLDOWN_MS = 60 * 1000;

let _cache = null;
let _routeFetch = null;
let _coolUntil = 0;

const _downsample = (values) => {
  if (values.length <= MAX_POINTS) return values;
  const step = (values.length - 1) / (MAX_POINTS - 1);
  return Array.from({ length: MAX_POINTS }, (_, i) => values[Math.round(i * step)]);
};

const _chart = async (doFetch, idx, range) => {
  const key = `${range}:${idx.symbol}`;
  const hit = await _cache?.get(key);
  if (hit) return hit;
  if (Date.now() < _coolUntil) throw new Error("Yahoo asked to slow down");
  try {
    const chart = await fetchChart(doFetch, idx.symbol, range);
    await _cache?.set(key, chart, TTL_MS[range]);
    return chart;
  } catch (err) {
    if (/\bHTTP 429\b/.test(err?.message || "")) _coolUntil = Date.now() + COOLDOWN_MS;
    throw err;
  }
};

export const seriesOf = (chart, range, ref = null) => {
  const values = (chart?.points || []).map(([, close]) => close);
  if (values.length < 2) return null;
  const base = range === "1d" ? chart.previousClose ?? chart.chartPreviousClose : ref;
  return { values: _downsample(values), base: Number.isFinite(base) ? base : values[0] };
};

const _series = async (doFetch, idx, range) => {
  let series;
  if (range === "5d") {
    const [week, daily] = await Promise.all([_chart(doFetch, idx, "5d"), _chart(doFetch, idx, "1m").catch(() => null)]);
    series = seriesOf(week, range, closeBefore(idx, daily, week.points[0]?.[0]));
  } else if (range === "1d") {
    const [day, daily] = await Promise.all([_chart(doFetch, idx, "1d"), _chart(doFetch, idx, "1m").catch(() => null)]);
    series = seriesOf(withDailyClose(idx, day, daily), range);
  } else {
    series = seriesOf(await _chart(doFetch, idx, range), range);
  }
  if (!series) throw new Error(`Not enough ${range} data`);
  return series;
};

const _y = (v, min, span) => CHART.pad + (1 - (v - min) / span) * (CHART.height - CHART.pad * 2);

export const chartPaths = ({ values, base }) => {
  const pts = values.filter(Number.isFinite);
  if (pts.length < 2) return null;
  const min = Math.min(...pts, base);
  const span = Math.max(...pts, base) - min || 1;
  const stepX = (CHART.width - CHART.pad * 2) / (pts.length - 1);
  const line = pts.map((v, i) => `${i ? "L" : "M"}${(CHART.pad + i * stepX).toFixed(1)} ${_y(v, min, span).toFixed(1)}`).join(" ");
  const baseY = _y(base, min, span).toFixed(1);
  return { line, base: `M${CHART.pad} ${baseY} H${CHART.width - CHART.pad}`, dir: pts[pts.length - 1] >= base ? "up" : "down" };
};

const _local = (tz, ms) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
      hourCycle: "h23",
    })
      .formatToParts(ms)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute), weekday: parts.weekday };
};

export const closeBefore = (idx, daily, time) => {
  if (!daily?.points?.length || !Number.isFinite(time)) return null;
  const day = _local(idx.tz, time * 1000).date;
  for (let i = daily.points.length - 1; i >= 0; i--) {
    if (_local(idx.tz, daily.points[i][0] * 1000).date < day) return daily.points[i][1];
  }
  return null;
};

export const withDailyClose = (idx, day, daily) => {
  const prev = closeBefore(idx, daily, day?.points?.[0]?.[0] ?? day?.time);
  return day && Number.isFinite(prev) ? { ...day, previousClose: prev } : day;
};

const _minutes = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export const isOpen = (idx, lastDate, now = Date.now(), period = null) => {
  const local = _local(idx.tz, now);
  if (local.weekday === "Sat" || local.weekday === "Sun" || local.date !== lastDate) return false;
  if (period) return now >= period.start * 1000 && now < period.end * 1000;
  return local.minutes >= _minutes(idx.open) && local.minutes < _minutes(idx.close);
};

const _quote = (idx, value, prev, ms, period) => {
  if (![value, prev, ms].every(Number.isFinite) || prev === 0) return null;
  return { date: _local(idx.tz, ms).date, value, change: value - prev, pct: ((value - prev) / prev) * 100, period };
};

export const sessionQuote = (idx, chart) => {
  const last = chart?.points?.at(-1);
  const value = chart?.price ?? last?.[1];
  const time = chart?.time ?? last?.[0];
  return _quote(idx, value, chart?.previousClose ?? chart?.chartPreviousClose, time * 1000, chart?.period ?? null);
};

export const dailyQuote = (idx, chart) => {
  const points = chart?.points || [];
  if (points.length < 2) return null;
  const [time, value] = points[points.length - 1];
  return _quote(idx, value, points[points.length - 2][1], time * 1000, chart?.period ?? null);
};

const _latest = async (doFetch, idx) => {
  const [raw, daily] = await Promise.all([
    _chart(doFetch, idx, "1d").catch((err) => {
      console.debug(`[${NS}] 1d: ${err?.message || err}`);
      return null;
    }),
    _chart(doFetch, idx, "1m").catch(() => null),
  ]);
  const day = withDailyClose(idx, raw, daily);
  const series = seriesOf(day, "1d");
  const quote = series ? sessionQuote(idx, day) : null;
  if (series && quote) return { quote, series, range: "1d" };
  const month = daily ?? (await _chart(doFetch, idx, "1m"));
  const monthly = { quote: dailyQuote(idx, month), series: seriesOf(month, "1m"), range: "1m" };
  if (!monthly.series || !monthly.quote) throw new Error("Not enough data");
  return monthly;
};

const _num = (n, locale, opts = {}) =>
  new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, ...opts }).format(n);

const _closeLabel = (tr, date, locale, now) => {
  const ms = Date.parse(`${date}T12:00:00Z`);
  if (now - ms < RECENT_DAYS * DAY_MS) {
    return tr("closeDay", { day: new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(ms) }, locale);
  }
  return tr("closeDate", { date: new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(ms) }, locale);
};

const _plain = (slot, key, locale) => {
  const full = `${NS}.${key}`;
  return typeof slot?.t === "function" ? slot.t(full, {}, locale) : full;
};

const _exchange = (slot, id, idx, locale) => {
  const name = _plain(slot, `exchange.${id}`, locale);
  return name && name !== `${NS}.exchange.${id}` ? name : idx.exchange;
};

const _render = (slot, id, idx, quote, series, range, locale) => {
  const tr = makeT(slot, NS);
  const now = Date.now();
  const open = isOpen(idx, quote.date, now, quote.period);
  const paths = chartPaths(series) || { line: "", base: "", dir: "up" };
  const dayDir = quote.change >= 0 ? "up" : "down";
  const change = `${_num(quote.change, locale, { signDisplay: "exceptZero" })} (${_num(quote.pct / 100, locale, { style: "percent", signDisplay: "exceptZero" })})`;
  const chips = RANGES.map((r) => chip(tKey(NS, `ranges.${r}`), { on: r === range, data: { range: r } })).join("");
  const when = open ? tKey(NS, "trading") : _closeLabel(tr, quote.date, locale, now);
  const body = `<div>
  <p class="tk-m">${esc(idx.name)} · ${esc(_exchange(slot, id, idx, locale))} · ${tKey(NS, open ? "open" : "closed")}</p>
  <div class="tk-row tk-mk-quote"><p class="tk-big">${esc(_num(quote.value, locale))}</p><span class="tk-mk-change" data-dir="${dayDir}">${esc(change)}</span></div>
  <p class="tk-m">${when} · ${tKey(NS, "delayed")}</p>
</div>
<svg class="tk-mk-chart" data-dir="${paths.dir}" viewBox="0 0 ${CHART.width} ${CHART.height}" preserveAspectRatio="none" role="img" aria-label="${tr("trend", { name: idx.name }, locale)}"><path class="tk-mk-base" d="${paths.base}"/><path class="tk-mk-line" d="${paths.line}"/></svg>
<div class="tk-wrap tk-mk-ranges">${chips}</div>`;
  return widget({
    kind: KIND,
    label: tr("label", { name: idx.name }, locale),
    data: { id },
    body,
    src: source({ names: ["Yahoo Finance", _plain(slot, "advice", locale)], actionHtml: link(quotePage(idx.symbol), tKey(NS, "openOn")) }),
  });
};

export const slot = {
  name: "Trankil · Markets",
  description: "Major stock indices from Yahoo Finance: last value, day change and a trend from one day to the full history.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  init(ctx) {
    _routeFetch = ctx.fetch;
    _coolUntil = 0;
    _cache = ctx.useCache?.(`ext:${ctx.pluginId || "trankil-markets"}:yahoo`, TTL_MS["1d"]) ?? null;
    offerAiTools(slot, {
      tools: toolsFor(slot, {
        latest: (idx) => _latest(_routeFetch, idx),
        chart: (idx, range) => _chart(_routeFetch, idx, range),
        open: (idx, quote, now) => isOpen(idx, quote.date, now, quote.period),
      }),
    });
  },

  trigger(query) {
    return parseIndexQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseIndexQuery(query);
    if (!parsed) return { html: "" };
    const idx = INDICES[parsed.id];
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      const { quote, series, range } = await _latest(context?.fetch, idx);
      return { html: localize(this, _render(this, parsed.id, idx, quote, series, range, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export const routes = [
  {
    method: "get",
    path: "/series",
    handler: async (req) => {
      const params = new URL(req.url).searchParams;
      const id = String(params.get("id") || "");
      const range = String(params.get("range") || "");
      if (!Object.hasOwn(INDICES, id) || !RANGES.includes(range)) return json({ ok: false, error: "bad-request" }, 400);
      try {
        const paths = chartPaths(await _series(_routeFetch, INDICES[id], range));
        if (!paths) throw new Error("Not enough data");
        return json({ ok: true, ...paths });
      } catch (err) {
        console.debug(`[${NS}] ${err?.message || err}`);
        return json({ ok: false, error: "upstream" }, 502);
      }
    },
  },
];

export default { slot, routes };
