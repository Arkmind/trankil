import {
  SLOT_POSITIONS,
  chip,
  esc,
  fetchJson,
  fold,
  json,
  localize,
  makeT,
  queryLocale,
  source,
  sparkPath,
  sparkline,
  tKey,
  widget,
} from "./_kit/kit.js";

const NS = "trankil-currency-slot";
const KIND = "currency";
const API = "https://api.frankfurter.dev/v1";
const CACHE_TTL_MS = 60 * 60 * 1000;
const MAX_POINTS = 160;
const MAX_AMOUNT = 1e12;
const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_RANGE = "1m";
const RANGES = { "7d": 7, "1m": 30, "1y": 365, "5y": 5 * 365 };

export const CURRENCIES = new Set([
  "AUD", "BGN", "BRL", "CAD", "CHF", "CNY", "CZK", "DKK", "EUR", "GBP", "HKD",
  "HUF", "IDR", "ILS", "INR", "ISK", "JPY", "KRW", "MXN", "MYR", "NOK", "NZD",
  "PHP", "PLN", "RON", "SEK", "SGD", "THB", "TRY", "USD", "ZAR",
]);

const ALIASES = {
  "€": "EUR", euro: "EUR", euros: "EUR",
  $: "USD", "us$": "USD", dollar: "USD", dollars: "USD", "us dollar": "USD", "us dollars": "USD",
  "dollar us": "USD", "dollars us": "USD", "dollar americain": "USD", "dollars americains": "USD", "dollar des etats-unis": "USD",
  "£": "GBP", pound: "GBP", pounds: "GBP", sterling: "GBP", "pound sterling": "GBP", "pounds sterling": "GBP",
  livre: "GBP", livres: "GBP", "livre sterling": "GBP", "livres sterling": "GBP", "livre anglaise": "GBP", "livres anglaises": "GBP",
  "livre britannique": "GBP", "livres britanniques": "GBP",
  "¥": "JPY", yen: "JPY", yens: "JPY", "yen japonais": "JPY", "yens japonais": "JPY",
  yuan: "CNY", yuans: "CNY", renminbi: "CNY", rmb: "CNY", "yuan chinois": "CNY", "yuans chinois": "CNY",
  "₹": "INR", rupee: "INR", rupees: "INR", roupie: "INR", roupies: "INR", "roupie indienne": "INR", "roupies indiennes": "INR",
  "roupie indonesienne": "IDR", "roupies indonesiennes": "IDR", rupiah: "IDR", rupiahs: "IDR",
  "₩": "KRW", won: "KRW", wons: "KRW", "won coreen": "KRW", "wons coreens": "KRW",
  "₺": "TRY", lira: "TRY", "livre turque": "TRY", "livres turques": "TRY", "lire turque": "TRY", "lires turques": "TRY",
  "₪": "ILS", shekel: "ILS", shekels: "ILS", sheqel: "ILS", sheqels: "ILS",
  "r$": "BRL", real: "BRL", reais: "BRL", reals: "BRL", "real bresilien": "BRL", "reals bresiliens": "BRL",
  "c$": "CAD", "canadian dollar": "CAD", "canadian dollars": "CAD", "dollar canadien": "CAD", "dollars canadiens": "CAD",
  "a$": "AUD", "australian dollar": "AUD", "australian dollars": "AUD", "dollar australien": "AUD", "dollars australiens": "AUD",
  "dollar neo-zelandais": "NZD", "dollars neo-zelandais": "NZD", "dollar neozelandais": "NZD",
  "dollar de hong kong": "HKD", "dollars de hong kong": "HKD", "dollar hongkongais": "HKD", "dollars hongkongais": "HKD",
  "dollar de singapour": "SGD", "dollars de singapour": "SGD", "dollar singapourien": "SGD", "dollars singapouriens": "SGD",
  "swiss franc": "CHF", "swiss francs": "CHF", "franc suisse": "CHF", "francs suisses": "CHF",
  "zł": "PLN", zloty: "PLN", zlotys: "PLN", "zloty polonais": "PLN", "zlotys polonais": "PLN",
  rand: "ZAR", rands: "ZAR", "rand sud-africain": "ZAR", "rands sud-africains": "ZAR",
  peso: "MXN", pesos: "MXN", "peso mexicain": "MXN", "pesos mexicains": "MXN", "peso philippin": "PHP", "pesos philippins": "PHP",
  "couronne suedoise": "SEK", "couronnes suedoises": "SEK", "couronne norvegienne": "NOK", "couronnes norvegiennes": "NOK",
  "couronne danoise": "DKK", "couronnes danoises": "DKK", "couronne tcheque": "CZK", "couronnes tcheques": "CZK",
  "couronne islandaise": "ISK", "couronnes islandaises": "ISK",
  forint: "HUF", forints: "HUF", leu: "RON", lei: "RON", "leu roumain": "RON", lev: "BGN", leva: "BGN", "lev bulgare": "BGN",
  ringgit: "MYR", ringgits: "MYR", baht: "THB", bahts: "THB",
};

const FRENCH_NAMES = /(?:^|\s)(?:livres?|roupies?|couronnes?|reais|americains?|canadiens?|australiens?|japonais|chinois|indiennes?|indonesiennes?|coreens?|turques?|bresiliens?|suisses?|polonais|sud-africains?|mexicains?|philippins?|suedoises?|norvegiennes?|danoises?|tcheques?|islandaises?|roumain|bulgare|anglaises?|britanniques?|singapour(?:iens?)?|hongkongais|neo-?zelandais|etats-unis|lires?)$/;

const _escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const CURRENCY_TOKEN = [...Object.keys(ALIASES), ...[...CURRENCIES].map((c) => c.toLowerCase())]
  .sort((a, b) => b.length - a.length)
  .map((t) => _escapeRe(t).replace(/ /g, "\\s+"))
  .join("|");

const AMOUNT = "(?:\\d[\\d\\s.,']*|une?)";
const CONVERT = `(?<pre>${AMOUNT})?\\s*(?<from>${CURRENCY_TOKEN})\\s*(?<post>${AMOUNT})?`;
const QUERY_PATTERNS = [
  {
    re: new RegExp(
      `^(?:combien\\s+(?:font|fait|vaut|valent|donne|donnent|ca\\s+fait|egale?)\\s+)?${CONVERT}\\s+(?<sep>in|to|into|en|vers|=|->|→)\\s+(?<to>${CURRENCY_TOKEN})$`,
      "u",
    ),
  },
  {
    re: new RegExp(`^${CONVERT}\\s+(?:ca\\s+fait\\s+|c'est\\s+|=\\s*|font\\s+|fait\\s+|vaut\\s+|en\\s+)?combien\\s+(?:de\\s+|d'\\s*|en\\s+)(?<to>${CURRENCY_TOKEN})$`, "u"),
    fr: true,
  },
  {
    re: new RegExp(
      `^combien\\s+(?:de\\s+|d'\\s*)(?<to>${CURRENCY_TOKEN})\\s+(?:pour|dans|font|fait|vaut|valent|contre|avec)\\s+${CONVERT}$`,
      "u",
    ),
    fr: true,
  },
  {
    re: new RegExp(`^${CONVERT}(?:\\s*(?<sep>in|to|into|en|vers|contre|\\/|-|=|->|→)\\s*|\\s+)(?<to>${CURRENCY_TOKEN})$`, "u"),
    keyed: true,
  },
];

const PREFIX =
  /^(?:(?<fr>convertir|convertis|convertissez|convertisseur(?:\s+de\s+devises?)?|convertion|taux\s+de\s+change|taux|cours|prix)|convert|conversion|change|exchange\s+rate|rate)\s+(?:(?:des|de|du|les|la|le)\s+|(?:d|l)'\s*)?/;

const _code = (token) => {
  const key = String(token || "").replace(/\s+/g, " ").trim();
  const code = ALIASES[key] || key.toUpperCase();
  return CURRENCIES.has(code) ? code : null;
};

export const parseAmount = (raw, lang) => {
  if (!raw) return 1;
  if (/^une?$/i.test(String(raw).trim())) return 1;
  let s = String(raw).replace(/[\s'\u00a0\u202f]/g, "");
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot !== -1 && lastComma !== -1) {
    const dec = lastDot > lastComma ? "." : ",";
    const thousands = dec === "." ? "," : ".";
    s = s.split(thousands).join("").replace(dec, ".");
  } else if (lastComma !== -1) {
    const grouped = /^\d{1,3}(,\d{3})+$/.test(s) && !(lang === "fr" && s.indexOf(",") === lastComma);
    s = grouped ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3}){2,}$/.test(s)) {
    s = s.replace(/\./g, "");
  }
  const n = Number(s);
  return Number.isFinite(n) && n > 0 && n <= MAX_AMOUNT ? n : null;
};

const _isFrench = (raw, q, { pattern, sep, prefix, from, to }) =>
  Boolean(pattern.fr || prefix || sep === "en" || sep === "vers" || sep === "contre") ||
  /^(?:combien|une?\s)/.test(q) ||
  /[àâçéèêëîïôûù]/i.test(raw) ||
  [from, to].some((t) => FRENCH_NAMES.test(t.replace(/\s+/g, " ")));

export const parseQuery = (query) => {
  const raw = String(query || "").trim();
  let q = fold(raw).replace(/\s*\?+$/, "");
  const prefix = q.match(PREFIX);
  if (prefix) q = q.slice(prefix[0].length);
  if (!q || q.length > 80) return null;
  for (const pattern of QUERY_PATTERNS) {
    if (pattern.keyed && !prefix) continue;
    const match = q.match(pattern.re);
    if (!match) continue;
    const { pre, from, post, to, sep } = match.groups;
    if (pre && post) return null;
    const fromCode = _code(from);
    const toCode = _code(to);
    if (!fromCode || !toCode || fromCode === toCode) return null;
    const lang = _isFrench(raw, q, { pattern, sep, prefix: prefix?.groups.fr, from, to }) ? "fr" : undefined;
    const amount = parseAmount(pre || post, lang);
    if (amount === null) return null;
    return { amount, from: fromCode, to: toCode, lang };
  }
  return null;
};

const _isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

const _downsample = (values) => {
  if (values.length <= MAX_POINTS) return values;
  const step = (values.length - 1) / (MAX_POINTS - 1);
  return Array.from({ length: MAX_POINTS }, (_, i) => values[Math.round(i * step)]);
};

let _cache = null;
let _routeFetch = null;

const _series = async (context, from, to, range) => {
  const key = `${from}:${to}:${range}`;
  const cached = await _cache?.get(key);
  if (cached) return cached;
  const start = _isoDay(Date.now() - RANGES[range] * DAY_MS);
  const data = await fetchJson(context, `${API}/${start}..?base=${from}&symbols=${to}`);
  const days = Object.keys(data?.rates || {}).sort();
  const points = days.map((d) => Number(data.rates[d]?.[to])).filter(Number.isFinite);
  if (!points.length) throw new Error(`No ${from}/${to} rates`);
  const series = { date: days[days.length - 1], rate: points[points.length - 1], values: _downsample(points) };
  await _cache?.set(key, series);
  return series;
};

const _rateDigits = (n) => (Math.abs(n) < 1 ? 4 : 2);

const _fmtRate = (n, locale) =>
  new Intl.NumberFormat(locale, { maximumFractionDigits: _rateDigits(n), minimumFractionDigits: _rateDigits(n) }).format(n);

const _fmtMoney = (n, currency, locale, display = "symbol") =>
  new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    currencyDisplay: display,
    ...(Number.isInteger(n) && display === "name" ? { minimumFractionDigits: 0 } : {}),
  }).format(n);

const _fmtDay = (iso, locale) =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(Date.parse(iso));

const _render = (tr, { amount, from, to, lang }, series, locale) => {
  const min = Math.min(...series.values);
  const max = Math.max(...series.values);
  const converted = amount * series.rate;
  const swapQuery = `${amount} ${to} ${lang === "fr" ? "en" : "in"} ${from}`;
  const ranges = Object.keys(RANGES)
    .map((r) => chip(tKey(NS, `ranges.${r}`), { on: r === DEFAULT_RANGE, data: { range: r } }))
    .join("");
  const body = `<div>
  <p class="tk-m">${tr("equals", { amount: _fmtMoney(amount, from, locale, "name") }, locale)}</p>
  <p class="tk-big">${esc(_fmtMoney(converted, to, locale, "narrowSymbol"))} <small>${esc(to)}</small></p>
  <p class="tk-m tk-cur-rate">${tr("rate", { from, to, rate: _fmtRate(series.rate, locale), date: _fmtDay(series.date, locale) }, locale)}</p>
</div>
${sparkline(series.values, { label: tr("trend", { from, to }, locale) })}
<div class="tk-wrap tk-cur-ranges">${ranges}<span class="tk-m tk-cur-span" data-tpl="${tr("span", { min: "{min}", max: "{max}" }, locale)}">${tr("span", { min: _fmtRate(min, locale), max: _fmtRate(max, locale) }, locale)}</span></div>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: { from, to, locale },
    body,
    src: source({
      names: ["Frankfurter", tKey(NS, "ecb")],
      actionHtml: `<a href="?q=${encodeURIComponent(swapQuery)}">${tKey(NS, "swap")}</a>`,
    }),
  });
};

export const slot = {
  name: "Trankil · Currency",
  description: "Converts amounts between currencies with ECB reference rates, with a trend line.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  init(ctx) {
    _routeFetch = ctx.fetch;
    _cache = ctx.useCache?.(`ext:${ctx.pluginId || "trankil-currency"}:series`, CACHE_TTL_MS) ?? null;
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      const series = await _series(context, parsed.from, parsed.to, DEFAULT_RANGE);
      return { html: localize(this, _render(makeT(this, NS), parsed, series, locale), locale) };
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
      const from = String(params.get("from") || "").toUpperCase();
      const to = String(params.get("to") || "").toUpperCase();
      const range = String(params.get("range") || DEFAULT_RANGE);
      if (!CURRENCIES.has(from) || !CURRENCIES.has(to) || !RANGES[range]) {
        return json({ ok: false, error: "bad-request" }, 400);
      }
      try {
        const series = await _series({ fetch: _routeFetch }, from, to, range);
        return json({
          ok: true,
          d: sparkPath(series.values),
          min: Math.min(...series.values),
          max: Math.max(...series.values),
        });
      } catch (err) {
        console.debug(`[${NS}] ${err?.message || err}`);
        return json({ ok: false, error: "upstream" }, 502);
      }
    },
  },
];

export default { slot, routes };
