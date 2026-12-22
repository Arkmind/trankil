import { beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, callRoute, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, routes, bank, mod } = await loadPlugin("trankil-markets");
const { parseIndexQuery, INDICES } = await import("../../plugins/trankil-markets/lib/indices.js");
const { parseChart, chartUrl, quotePage } = await import("../../plugins/trankil-markets/lib/yahoo.js");
const fr = await readLocale("trankil-markets", "fr");

const DAY = 24 * 60 * 60 * 1000;
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const LAST_DATE = isoDay(Date.now() - 2 * DAY);
const OPEN_S = Date.parse(`${LAST_DATE}T08:00:00Z`) / 1000;
const CLOSE_S = OPEN_S + 8.5 * 3600;

const weekdaysUntil = (endMs, count) => {
  const out = [];
  for (let ms = endMs; out.length < count; ms -= DAY) {
    const d = new Date(ms).getUTCDay();
    if (ms === endMs || (d !== 0 && d !== 6)) out.unshift(Math.floor(ms / 1000));
  }
  return out;
};

const SESSION_CLOSES = [
  8069.87, 8071.25, 8061.06, 8070.81, 8073.24, 8075.54, 8082.4, 8090.16, 8091.38, 8091.02, 8092.06, 8088.27, 8085.63, 8084.93, 8094.36, 8093.85,
  8102.95, 8110.2, 8108, 8108.48, 8109.05, 8104.82, 8110.21, 8114.05, 8112.83, 8108.61, 8103.54, 8101.97, 8101.8, 8103.35, 8106.3, 8108.68,
  8110.44, 8110.46, 8103.07, 8106.69, 8105.6, 8109.58, 8115.6, 8116.12, 8116.41, 8119.01, 8124.02, 8127.02, 8121.58, 8122.89, 8124.28, 8125.84,
  8124.29, 8126.2, 8121.68, 8126.03, 8123.9, 8124.92, 8132.27, 8130.42, 8126.48, 8123.89, 8121.11, 8120.6, 8116.21, 8111.02, 8105.16, 8103.24,
  8105.6, 8105.67, 8098.88, 8100.73, 8102.9, 8107.73, 8105.71, 8107.97, 8102.93, 8102.94, 8108.9, 8112.66, 8114.03, 8120.62, 8124.17, 8132.04,
  8151.06, 8154.27, 8153.19, 8148.36, 8146.23, 8152.78, 8146.65, 8144.75, 8146.37, 8149.83, 8144.36, 8150.27, 8151.48, 8155.99, 8150.43, 8154.04,
  8157.29, 8159.5, 8161.51, 8158.19, 8159.76, 8167.53, 8154.31,
];
SESSION_CLOSES[40] = null;

const DAILY_CLOSES = [
  8146.83, 8080.74, 7927.75, 8044.84, 8040.49, 7980.57, 8108.74, 8156.09, 8150.11, 8217.69, 8359.09, 8365.59, 8347.4, 8346.75, 8310.46, 8375.78,
  8260.81, 8230.29, 8216.08, 8124.02, 8012.95, 8074.45, 8154.31,
];

const DAILY_TIMES = weekdaysUntil(OPEN_S * 1000, DAILY_CLOSES.length);
const WEEK_TIMES = DAILY_TIMES.slice(-5).flatMap((t) => Array.from({ length: 34 }, (_, i) => t + i * 900));
const WEEK_CLOSES = WEEK_TIMES.map((_, i) => 8250 - i * 0.6);

const period = (start, end) => ({ timezone: "CET", start, end, gmtoffset: 3600 });

const meta = (over = {}) => ({
  currency: "EUR",
  symbol: "^FCHI",
  exchangeName: "PAR",
  fullExchangeName: "Paris",
  instrumentType: "INDEX",
  firstTradeDate: 636278400,
  regularMarketTime: CLOSE_S + 2102,
  hasPrePostMarketData: false,
  gmtoffset: 3600,
  timezone: "CET",
  exchangeTimezoneName: "Europe/Paris",
  regularMarketPrice: 8154.31,
  fiftyTwoWeekHigh: 8755.03,
  fiftyTwoWeekLow: 7505.27,
  regularMarketDayHigh: 8168.9,
  regularMarketDayLow: 8057.04,
  regularMarketVolume: 0,
  longName: "CAC 40",
  shortName: "CAC 40",
  chartPreviousClose: 8074.45,
  previousClose: 8074.45,
  scale: 3,
  priceHint: 2,
  currentTradingPeriod: { pre: period(OPEN_S, OPEN_S), regular: period(OPEN_S, CLOSE_S), post: period(CLOSE_S, CLOSE_S) },
  dataGranularity: "5m",
  range: "1d",
  ...over,
});

const chartJson = (m, timestamps, closes) => ({
  chart: {
    result: [
      {
        meta: m,
        ...(timestamps.length ? { timestamp: timestamps } : {}),
        indicators: {
          quote: [timestamps.length ? { open: closes, high: closes, low: closes, close: closes, volume: closes.map(() => 0) } : {}],
        },
      },
    ],
    error: null,
  },
});

const SESSION = chartJson(
  meta(),
  SESSION_CLOSES.map((_, i) => OPEN_S + i * 300),
  SESSION_CLOSES,
);
const PRE_OPEN = chartJson(meta({ previousClose: 8154.31, chartPreviousClose: 8154.31 }), [], []);
const WEEK = chartJson(meta({ dataGranularity: "15m", range: "5d", chartPreviousClose: 8216.08 }), WEEK_TIMES, WEEK_CLOSES);
const MONTH = chartJson(meta({ dataGranularity: "1d", range: "1mo", chartPreviousClose: 8146.83, previousClose: undefined }), DAILY_TIMES, DAILY_CLOSES);
const LONG = chartJson(
  meta({ dataGranularity: "1d", range: "1y", previousClose: undefined }),
  Array.from({ length: 250 }, (_, i) => OPEN_S - (249 - i) * 86400),
  Array.from({ length: 250 }, (_, i) => 7600 + i * 2),
);
const NOT_FOUND = { chart: { result: null, error: { code: "Not Found", description: "No data found, symbol may be delisted" } } };

const yahoo = ({ day = SESSION, week = WEEK, month = MONTH, long = LONG } = {}) =>
  fakeFetch([
    [/^https:\/\/query1\.finance\.yahoo\.com\/v8\/finance\/chart\/%5E[A-Z0-9]+\?range=1d&interval=5m$/, day],
    [/^https:\/\/query1\.finance\.yahoo\.com\/v8\/finance\/chart\/%5E[A-Z0-9]+\?range=5d&interval=15m$/, week],
    [/^https:\/\/query1\.finance\.yahoo\.com\/v8\/finance\/chart\/%5E[A-Z0-9]+\?range=1mo&interval=1d$/, month],
    [/^https:\/\/query1\.finance\.yahoo\.com\/v8\/finance\/chart\/%5E[A-Z0-9]+\?range=(?:1y&interval=1d|max&interval=1mo)$/, long],
  ]);

beforeEach(() => {
  slot.init(fakePluginContext({ fetch: yahoo() }));
});

describe("trankil-markets queries", () => {
  test.each([
    ["cac 40", "cac40"],
    ["CAC40", "cac40"],
    ["cac", "cac40"],
    ["cours du cac 40", "cac40"],
    ["indice cac 40", "cac40"],
    ["cac 40 aujourd'hui", "cac40"],
    ["s&p 500", "spx"],
    ["sp500 index", "spx"],
    ["spx", "spx"],
    ["SPX today", "spx"],
    ["dow jones today", "dji"],
    ["the dow", "dji"],
    ["nasdaq", "nasdaq"],
    ["nasdaq 100", "ndx"],
    ["ftse 100", "ftse100"],
    ["dax", "dax"],
    ["nikkei 225", "nikkei"],
    ["hang seng", "hsi"],
    ["smi index", "smi"],
    ["ftse mib", "ftsemib"],
    ["euro stoxx 50", "stoxx50"],
    ["Eurostoxx 50", "stoxx50"],
    ["euro stoxx", "stoxx50"],
    ["sx5e", "stoxx50"],
    ["cours de l'Euro Stoxx 50", "stoxx50"],
  ])("%s", (query, id) => {
    expect(parseIndexQuery(query)?.id).toBe(id);
    expect(slot.trigger(query)).toBe(true);
  });

  test.each([
    "dow chemical",
    "nasdaq jobs",
    "cac 40 companies list",
    "dax programming",
    "dax formula power bi",
    "smi",
    "s&p 500 etf",
    "stoxx 600",
    "euro stoxx 50 etf",
    "weather tomorrow",
    "cactus",
    "12 € in yen",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test.each([
    ["bourse de paris", "cac40"],
    ["Bourse de Paris", "cac40"],
    ["la bourse de paris aujourd'hui", "cac40"],
    ["cours de la bourse de paris", "cac40"],
    ["cours de la bourse", "cac40"],
    ["la bourse aujourd’hui", "cac40"],
    ["cours du cac 40", "cac40"],
    ["cours du CAC40", "cac40"],
    ["dernier cours du cac 40", "cac40"],
    ["cac 40 aujourd'hui", "cac40"],
    ["cac 40 aujourdhui", "cac40"],
    ["cac 40 en direct", "cac40"],
    ["cac 40 en temps réel", "cac40"],
    ["cac 40 en temps reel", "cac40"],
    ["cac40 maintenant", "cac40"],
    ["cac 40 clôture", "cac40"],
    ["cac 40 à la clôture", "cac40"],
    ["cac 40 ce soir", "cac40"],
    ["cac 40 cours", "cac40"],
    ["cac 40 en bourse", "cac40"],
    ["le cac 40", "cac40"],
    ["où en est le cac 40 ?", "cac40"],
    ["ou en est le cac 40", "cac40"],
    ["comment va le CAC 40 aujourd'hui", "cac40"],
    ["valeur du cac 40", "cac40"],
    ["niveau du cac 40", "cac40"],
    ["évolution du cac 40", "cac40"],
    ["evolution du cac", "cac40"],
    ["indice dow jones", "dji"],
    ["le dow jones ce soir", "dji"],
    ["Dow Jones en direct", "dji"],
    ["wall street aujourd'hui", "dji"],
    ["bourse de new york", "dji"],
    ["bourse new york", "dji"],
    ["le nasdaq aujourd'hui", "nasdaq"],
    ["S&P 500 en direct", "spx"],
    ["l'euro stoxx 50", "stoxx50"],
    ["l’Euro Stoxx 50 aujourd’hui", "stoxx50"],
    ["indice smi", "smi"],
    ["indice hang seng", "hsi"],
    ["bourse de hong kong", "hsi"],
    ["indice nikkei", "nikkei"],
    ["bourse de tokyo", "nikkei"],
    ["indice de la bourse de tokyo", "nikkei"],
    ["bourse de francfort", "dax"],
    ["le dax", "dax"],
    ["dax 40 cours", "dax"],
    ["bourse de londres", "ftse100"],
    ["bourse de madrid", "ibex"],
    ["bourse de milan", "ftsemib"],
    ["bourse de zurich", "smi"],
    ["bourse d'amsterdam", "aex"],
    ["bourse de bruxelles", "bel20"],
    ["bourse de toronto", "tsx"],
  ])("French: %s", (query, id) => {
    expect(parseIndexQuery(query)).toEqual({ id, lang: "fr" });
    expect(slot.trigger(query)).toBe(true);
  });

  test.each(["cac 40", "CAC40", "nikkei", "spx"])("%s is in no particular language", (query) => {
    expect(parseIndexQuery(query).lang).toBeUndefined();
  });

  test.each(["dow jones today", "sp500 index", "the dow", "smi index", "nasdaq right now", "ftse 100 quote"])("%s is English", (query) => {
    expect(parseIndexQuery(query).lang).toBe("en");
  });

  test.each([
    "bourse",
    "la bourse",
    "bourse crous",
    "bourse étudiante",
    "bourse etudiante",
    "bourse au mérite",
    "bourse aux vêtements",
    "bourse de l'emploi",
    "bourse de commerce",
    "bourse de paris adresse",
    "la bourse ou la vie",
    "paris",
    "tokyo",
    "wall street",
    "le loup de wall street",
    "cours de piano",
    "cours de l'or",
    "cours du bitcoin",
    "cours de l'euro",
    "indice de masse corporelle",
    "indice uv",
    "indice de réparabilité",
    "cac 40 composition",
    "cac 40 entreprises",
    "smi aujourd'hui",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("needs no setting", () => {
    expect(slot.settingsSchema).toBeUndefined();
  });

  test("every index has a Yahoo symbol and trading hours", () => {
    for (const idx of Object.values(INDICES)) {
      expect(idx.symbol).toMatch(/^\^?[A-Z0-9]+(\.[A-Z]+)?$/);
      expect(idx.open).toMatch(/^\d{2}:\d{2}$/);
      expect(() => new Intl.DateTimeFormat("en", { timeZone: idx.tz })).not.toThrow();
    }
    expect(INDICES.stoxx50.symbol).toBe("^STOXX50E");
  });
});

describe("trankil-markets data", () => {
  test("builds chart URLs and quote pages", () => {
    expect(chartUrl("^FCHI", "1d")).toBe("https://query1.finance.yahoo.com/v8/finance/chart/%5EFCHI?range=1d&interval=5m");
    expect(chartUrl("^GSPC", "max")).toBe("https://query1.finance.yahoo.com/v8/finance/chart/%5EGSPC?range=max&interval=1mo");
    expect(chartUrl("FTSEMIB.MI", "1m")).toBe("https://query1.finance.yahoo.com/v8/finance/chart/FTSEMIB.MI?range=1mo&interval=1d");
    expect(quotePage("^FCHI")).toBe("https://finance.yahoo.com/quote/%5EFCHI/");
  });

  test("parses a chart, skips empty points and refuses errors", () => {
    const chart = parseChart(SESSION);
    expect(chart.price).toBe(8154.31);
    expect(chart.previousClose).toBe(8074.45);
    expect(chart.time).toBe(CLOSE_S + 2102);
    expect(chart.period).toEqual({ start: OPEN_S, end: CLOSE_S });
    expect(chart.points.length).toBe(SESSION_CLOSES.length - 1);
    expect(chart.points[0]).toEqual([OPEN_S, 8069.87]);
    expect(parseChart(PRE_OPEN).points).toEqual([]);
    expect(parseChart(MONTH).previousClose).toBeNull();
    expect(() => parseChart(NOT_FOUND)).toThrow();
    expect(() => parseChart({})).toThrow();
    expect(() => parseChart("<html></html>")).toThrow();
  });

  test("market hours follow the exchange's time zone and Yahoo's session", () => {
    const cac = INDICES.cac40;
    expect(mod.isOpen(cac, "2026-12-18", Date.parse("2026-12-18T10:00:00Z"))).toBe(true);
    expect(mod.isOpen(cac, "2026-12-18", Date.parse("2026-12-18T17:00:00Z"))).toBe(false);
    expect(mod.isOpen(cac, "2026-12-17", Date.parse("2026-12-18T10:00:00Z"))).toBe(false);
    expect(mod.isOpen(cac, "2026-12-19", Date.parse("2026-12-19T10:00:00Z"))).toBe(false);
    expect(mod.isOpen(INDICES.spx, "2026-12-18", Date.parse("2026-12-18T15:00:00Z"))).toBe(true);
    const halfDay = { start: Date.parse("2026-12-24T08:00:00Z") / 1000, end: Date.parse("2026-12-24T13:05:00Z") / 1000 };
    expect(mod.isOpen(cac, "2026-12-24", Date.parse("2026-12-24T12:00:00Z"), halfDay)).toBe(true);
    expect(mod.isOpen(cac, "2026-12-24", Date.parse("2026-12-24T14:00:00Z"), halfDay)).toBe(false);
  });

  test("the day change comes from the previous close, the 5 D reference from the close before the window", () => {
    const cac = INDICES.cac40;
    const quote = mod.sessionQuote(cac, parseChart(SESSION));
    expect(quote.date).toBe(LAST_DATE);
    expect(quote.value).toBe(8154.31);
    expect(quote.change).toBeCloseTo(79.86, 2);
    expect(mod.dailyQuote(cac, parseChart(MONTH)).change).toBeCloseTo(79.86, 2);
    expect(mod.seriesOf(parseChart(SESSION), "1d").base).toBe(8074.45);
    expect(mod.seriesOf(parseChart(MONTH), "1m").base).toBe(8146.83);
    expect(mod.closeBefore(cac, parseChart(MONTH), WEEK_TIMES[0])).toBe(8230.29);
    expect(mod.seriesOf(parseChart(LONG), "1y").values.length).toBe(160);
  });

  test("chart paths include the reference level", () => {
    const paths = mod.chartPaths({ values: [10, 12, 11], base: 9 });
    expect(paths.line.startsWith("M4.0 ")).toBe(true);
    expect(paths.base).toBe("M4 86.0 H316");
    expect(paths.dir).toBe("up");
    expect(mod.chartPaths({ values: [10, 8], base: 9 }).dir).toBe("down");
  });
});

describe("trankil-markets rendering", () => {
  test("shows the value, the day change, the session state and the 1 D trend", async () => {
    const fetch = yahoo();
    const out = await slot.execute("cac 40", fakeContext({ fetch }));
    const html = resolveTemplates(out.html, bank);
    const weekday = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(Date.parse(`${LAST_DATE}T12:00:00Z`));
    expect(html).toContain('data-tk="markets"');
    expect(html).toContain('data-id="cac40"');
    expect(html).toContain("CAC 40 · Euronext Paris · closed");
    expect(html).toContain('<p class="tk-big">8,154.31</p>');
    expect(html).toContain('<span class="tk-mk-change" data-dir="up">+79.86 (+0.99%)</span>');
    expect(html).toContain(`${weekday} close · delayed data`);
    expect(html).toMatch(/<svg class="tk-mk-chart" data-dir="up"[^>]*><path class="tk-mk-base" d="M4 [\d.]+ H316"\/><path class="tk-mk-line" d="M4\.0 /);
    expect(html).toContain('aria-pressed="true" data-range="1d"');
    expect(html).toContain("Yahoo Finance · Not financial advice");
    expect(html).toContain('href="https://finance.yahoo.com/quote/%5EFCHI/"');
    expect(html).toContain("Open on Yahoo Finance");
    expect(fetch.calls.map((c) => c.url).sort()).toEqual([
      "https://query1.finance.yahoo.com/v8/finance/chart/%5EFCHI?range=1d&interval=5m",
      "https://query1.finance.yahoo.com/v8/finance/chart/%5EFCHI?range=1mo&interval=1d",
    ]);
    expect(fetch.calls[0].init.headers["User-Agent"]).toBeTruthy();
    expect(fetch.calls[0].init.signal).toBeInstanceOf(AbortSignal);
  });

  test("caches the session for the next search", async () => {
    const fetch = yahoo();
    await slot.execute("cac 40", fakeContext({ fetch }));
    expect((await slot.execute("cours du cac 40", fakeContext({ fetch }))).html).toContain("8\u202f154,31");
    expect(fetch.calls.length).toBe(2);
  });

  test("the day change counts from the last daily close when Yahoo's previous close is stale", async () => {
    const stale = chartJson(meta({ previousClose: 8012.95, chartPreviousClose: 8012.95 }), SESSION_CLOSES.map((_, i) => OPEN_S + i * 300), SESSION_CLOSES);
    const html = resolveTemplates((await slot.execute("cac 40", fakeContext({ fetch: yahoo({ day: stale }) }))).html, bank);
    expect(html).toContain('<span class="tk-mk-change" data-dir="up">+79.86 (+0.99%)</span>');
    slot.init(fakePluginContext({ fetch: yahoo({ day: stale }) }));
    const { status, body } = await callRoute(routes, "get", "/series", { id: "cac40", range: "1d" });
    expect(status).toBe(200);
    slot.init(fakePluginContext({ fetch: yahoo() }));
    const fresh = await callRoute(routes, "get", "/series", { id: "cac40", range: "1d" });
    expect(body.base).toBe(fresh.body.base);
    slot.init(fakePluginContext({ fetch: yahoo({ day: stale, month: NOT_FOUND }) }));
    const fallback = resolveTemplates((await slot.execute("cac 40", fakeContext({ fetch: yahoo({ day: stale, month: NOT_FOUND }) }))).html, bank);
    expect(fallback).toContain("+141.36 (+1.76%)");
  });

  test("French formatting", async () => {
    const html = resolveTemplates((await slot.execute("cac 40", fakeContext({ fetch: yahoo(), locale: "fr-FR" }))).html, bank);
    expect(html).toContain("8\u202f154,31");
    expect(html).toContain("+0,99\u00a0%");
  });

  test("a French query answers in French on an English page", async () => {
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const html = (await slot.execute("cours du cac 40", fakeContext({ fetch: yahoo(), locale: "en-US" }))).html;
      const weekday = new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "UTC" }).format(Date.parse(`${LAST_DATE}T12:00:00Z`));
      expect(html).toContain("CAC 40 · Euronext Paris · fermé");
      expect(html).toContain('<p class="tk-big">8\u202f154,31</p>');
      expect(html).toContain("+79,86 (+0,99\u00a0%)");
      expect(html).toContain(`Clôture de ${weekday} · cours différés`);
      expect(html).toContain("Yahoo Finance · Pas un conseil financier");
      expect(html).toContain("Voir sur Yahoo Finance");
      expect(html).toContain(">1 J<");
      expect(html).toContain('aria-label="Indice CAC 40"');
      expect(html).not.toContain("{{ t:");
      const tokyo = (await slot.execute("bourse de tokyo", fakeContext({ fetch: yahoo(), locale: "en-US" }))).html;
      expect(tokyo).toContain("Nikkei 225 · Bourse de Tokyo");
      const plain = (await slot.execute("cac 40", fakeContext({ fetch: yahoo(), locale: "en-US" }))).html;
      expect(plain).toContain("8,154.31");
      expect(plain).toContain("CAC 40 · Euronext Paris · closed");
      expect(plain).toContain("Not financial advice");
    } finally {
      slot.t = original;
    }
  });

  test("an English query answers in English on a French page", async () => {
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const html = (await slot.execute("cac 40 index", fakeContext({ fetch: yahoo(), locale: "fr-FR" }))).html;
      expect(html).toContain("CAC 40 · Euronext Paris · closed");
      expect(html).toContain('<p class="tk-big">8,154.31</p>');
      expect(html).toContain("Not financial advice");
      const plain = (await slot.execute("cac 40", fakeContext({ fetch: yahoo(), locale: "fr-FR" }))).html;
      expect(plain).toContain("CAC 40 · Euronext Paris · fermé");
    } finally {
      slot.t = original;
    }
  });

  test("falls back to the 1 M trend and the daily closes before the session opens", async () => {
    const out = await slot.execute("cac 40", fakeContext({ fetch: yahoo({ day: PRE_OPEN }) }));
    expect(out.html).toContain('aria-pressed="true" data-range="1m"');
    expect(out.html).toContain('<p class="tk-big">8,154.31</p>');
    expect(out.html).toContain("+79.86 (+0.99%)");
  });

  test("renders nothing when Yahoo has no data, answers an error or is down", async () => {
    const empty = yahoo({ day: PRE_OPEN, month: chartJson(meta(), [], []) });
    expect((await slot.execute("cac 40", fakeContext({ fetch: empty }))).html).toBe("");
    const missing = fakeFetch([[/yahoo/, NOT_FOUND]]);
    expect((await slot.execute("dax", fakeContext({ fetch: missing }))).html).toBe("");
    const notFound = fakeFetch([[/yahoo/, new Response(JSON.stringify(NOT_FOUND), { status: 404 })]]);
    expect((await slot.execute("dax", fakeContext({ fetch: notFound }))).html).toBe("");
    const broken = fakeFetch([[/yahoo/, "<!DOCTYPE html><html><body>Oops</body></html>"]]);
    expect((await slot.execute("dax", fakeContext({ fetch: broken }))).html).toBe("");
    const throws = async () => {
      throw new Error("socket hang up");
    };
    expect((await slot.execute("dax", fakeContext({ fetch: throws }))).html).toBe("");
  });

  test("backs off for a while after Yahoo asks to slow down", async () => {
    const limited = fakeFetch([[/yahoo/, new Response("Too Many Requests", { status: 429 })]]);
    expect((await slot.execute("dax", fakeContext({ fetch: limited }))).html).toBe("");
    const fetch = yahoo();
    expect((await slot.execute("cac 40", fakeContext({ fetch }))).html).toBe("");
    expect(fetch.calls.length).toBe(0);
    slot.init(fakePluginContext({ fetch: yahoo() }));
    expect((await slot.execute("cac 40", fakeContext({ fetch }))).html).toContain("8,154.31");
  });

  test("series route validates input and returns chart paths", async () => {
    expect((await callRoute(routes, "get", "/series", { id: "nope", range: "1y" })).status).toBe(400);
    expect((await callRoute(routes, "get", "/series", { id: "cac40", range: "10y" })).status).toBe(400);
    expect((await callRoute(routes, "get", "/series", { id: "__proto__", range: "1y" })).status).toBe(400);
    for (const range of ["1d", "5d", "1m", "1y", "max"]) {
      const { status, body } = await callRoute(routes, "get", "/series", { id: "cac40", range });
      expect(status).toBe(200);
      expect(body.ok).toBe(true);
      expect(body.line.startsWith("M")).toBe(true);
      expect(body.base.startsWith("M4 ")).toBe(true);
      expect(["up", "down"]).toContain(body.dir);
    }
    slot.init(fakePluginContext({ fetch: fakeFetch([[/yahoo/, NOT_FOUND]]) }));
    expect((await callRoute(routes, "get", "/series", { id: "dax", range: "1y" })).status).toBe(502);
  });

  test("the 5 D route still draws when the daily closes are missing", async () => {
    const fetch = yahoo({ month: new Response("nope", { status: 503 }) });
    slot.init(fakePluginContext({ fetch }));
    const { status, body } = await callRoute(routes, "get", "/series", { id: "spx", range: "5d" });
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    expect(fetch.calls.map((c) => c.url)).toContain("https://query1.finance.yahoo.com/v8/finance/chart/%5EGSPC?range=5d&interval=15m");
  });
});

describe("trankil-markets: the market_index tool for AI mode", () => {
  const toolWith = async (fetch = yahoo()) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.market_index;
  const now = () => aiContext({ now: Date.now() });

  test("offers market_index in the markets group, with the quote, the session and the 1 M trend", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["market_index"]);
    expect(tools.market_index.group).toBe("markets");
    expect(tools.market_index.call({ index: "CAC 40" })).toBe('market_index("CAC 40")');
    expect(tools.market_index.call({ index: "dax", range: "1y" })).toBe('market_index("dax", range: 1y)');
    const fetch = yahoo();
    const out = await (await toolWith(fetch)).run({ index: "CAC 40" }, now());
    expect(out.text).toContain("CAC 40 (^FCHI, Euronext Paris): 8154.31, +79.86 (+0.99%) against the previous close.");
    expect(out.text).toContain(`Market closed; last session ${LAST_DATE}, dates in the exchange's time zone Europe/Paris`);
    expect(out.text).toContain("Trend over 1 month: from 8146.83");
    expect(out.text).toContain("to 8154.31");
    expect(out.text).toContain("+0.09%; low 7927.75");
    expect(out.text).toContain("high 8375.78");
    expect(out.text).toContain("Not financial advice.");
    expect(out.summary).toBe("CAC 40: 8,154.31 (+0.99%), closed");
    expect(out.sources).toEqual([expect.objectContaining({ url: "https://finance.yahoo.com/quote/%5EFCHI/", name: "Yahoo Finance" })]);
    expect(fetch.calls.map((c) => new URL(c.url).searchParams.get("range"))).toEqual(["1d", "1mo"]);
  });

  test("finds indices by name, alias or symbol, samples long trends and answers in French", async () => {
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const tool = await toolWith();
      const year = await tool.run({ index: "^GSPC", range: "1y" }, now());
      expect(year.text).toContain("S&P 500 (^GSPC, NYSE)");
      expect(year.text).toContain("Trend over 1 year:");
      expect(year.text.split("Points: ")[1].split("; ")).toHaveLength(24);
      const fr = await tool.run({ index: "cac" }, aiContext({ locale: "fr-FR", lang: "fr", now: Date.now() }));
      expect(fr.summary).toBe("CAC 40 : 8\u202f154,31 (+0,99\u00a0%), fermé");
    } finally {
      slot.t = original;
    }
  });

  test("says which indices it covers when it does not know the one asked", async () => {
    const fetch = yahoo();
    const out = await (await toolWith(fetch)).run({ index: "Bitcoin" }, now());
    expect(out.text).toContain('"Bitcoin" is not an index this tool covers. Covered indices: CAC 40, DAX,');
    expect(out.summary).toBe("Bitcoin is not a covered index");
    expect(fetch.calls).toHaveLength(0);
  });

  test("throws when Yahoo fails", async () => {
    const tool = await toolWith(fakeFetch([[/yahoo/, new Response("down", { status: 503 })]]));
    await expect(tool.run({ index: "DAX" }, now())).rejects.toThrow();
  });
});
