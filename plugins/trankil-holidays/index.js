import { SLOT_POSITIONS, esc, fetchJson, json, link, localize, makeT, offerAiTools, queryLocale, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { COUNTRIES, COUNTRY_CODES, REGIONS, namedIn, nationwide, regionName } from "./lib/countries.js";
import { HOLIDAY_IDS, NAME_LANGS } from "./lib/names.js";
import { MAX_YEAR, MIN_YEAR, parseQuery } from "./lib/parse.js";

export { parseQuery } from "./lib/parse.js";

const NS = "trankil-holidays-slot";
const KIND = "holidays";
const FOLDER = "trankil-holidays";
const API = "https://date.nager.at/api/v3/PublicHolidays";
const HOLIDAYS_TTL_MS = 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WORKING_TYPES = new Set(["Public", "Bank"]);
const NAME_MODES = new Set(["local", "en", "fr"]);
const LANG_COUNTRY = {
  fr: "FR", de: "DE", es: "ES", it: "IT", nl: "NL", pt: "PT", pl: "PL", sv: "SE", da: "DK", fi: "FI", nb: "NO",
  nn: "NO", no: "NO", cs: "CZ", sk: "SK", hu: "HU", ro: "RO", el: "GR", ja: "JP", ko: "KR", uk: "UA", hr: "HR",
  sl: "SI", et: "EE", lv: "LV", lt: "LT", bg: "BG", is: "IS", lb: "LU", mt: "MT", tr: "TR",
};

let _country = "auto";
let _cache = null;
let _routeFetch = null;
let _routeBase = `/api/plugin/${FOLDER}`;

const _plain = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  return typeof slot?.t === "function" ? slot.t(full, vars, locale) : full;
};

const _region = (locale) => locale.split("-").slice(1).find((p) => /^[A-Z]{2}$/.test(p)) || "";

const _localeCountry = (locale) => {
  const region = _region(locale);
  if (COUNTRIES.has(region)) return region;
  const lang = locale.split("-")[0];
  return LANG_COUNTRY[lang] || "";
};

const _countryFor = (parsed, locale) => parsed.country || (COUNTRIES.has(_country) ? _country : _localeCountry(locale));

const _namesFor = (locale, country) => {
  const lang = locale.split("-")[0].toLowerCase();
  const own = NAME_LANGS[country];
  const local = own ? own === lang : _localeCountry(locale) === country || LANG_COUNTRY[lang] === country;
  if (local) return "local";
  return lang === "fr" ? "fr" : "en";
};

const _name = (slot, h, names, locale) => {
  if (names === "local") return h.localName;
  const id = names === "fr" ? HOLIDAY_IDS[h.name] : "";
  const translated = id ? _plain(slot, `holidayNames.${id}`, {}, locale) : "";
  if (translated && !translated.endsWith(`holidayNames.${id}`)) return translated;
  return names === "fr" && namedIn(h.counties, "fr") ? h.localName : h.name;
};

export const fetchHolidays = async (context, country, year) => {
  const key = `${country}:${year}`;
  const hit = await _cache?.get(key);
  if (hit) return hit;
  const data = await fetchJson(context, `${API}/${year}/${country}`);
  if (!Array.isArray(data)) throw new Error("Unexpected holidays payload");
  const list = data
    .filter((h) => /^\d{4}-\d{2}-\d{2}$/.test(h?.date || ""))
    .map((h) => ({
      date: h.date,
      name: String(h.name || h.localName || ""),
      localName: String(h.localName || h.name || ""),
      global: h.global !== false || nationwide(country, h.counties),
      counties: Array.isArray(h.counties) ? h.counties.filter((c) => typeof c === "string") : [],
      working: (h.types || ["Public"]).some((t) => WORKING_TYPES.has(t)),
    }));
  await _cache?.set(key, list);
  return list;
};

const _ms = (iso) => Date.parse(`${iso}T12:00:00Z`);
const _iso = (ms) => new Date(ms).toISOString().slice(0, 10);

export const bridgeDays = (holidays) => {
  const off = new Set(holidays.filter((h) => h.global).map((h) => h.date));
  const bridges = [];
  for (const h of holidays) {
    if (!h.global || !h.working) continue;
    const ms = _ms(h.date);
    const weekday = new Date(ms).getUTCDay();
    const bridge = weekday === 2 ? ms - DAY_MS : weekday === 4 ? ms + DAY_MS : null;
    if (bridge === null) continue;
    const iso = _iso(bridge);
    if (!off.has(iso) && iso.slice(0, 4) === h.date.slice(0, 4) && !bridges.includes(iso)) bridges.push(iso);
  }
  return bridges.sort();
};

const _day = (iso, locale) =>
  new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(_ms(iso));

const _countryName = (country, locale) => {
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(country) || country;
  } catch {
    return country;
  }
};

const _icsUrl = (country, year, names, region) => `${_routeBase}/ics?country=${country}&year=${year}&names=${names}${region ? `&region=${region}` : ""}`;

const _key = (h) => `${h.date}:${h.localName}`;

export const holidaysIn = (holidays, region = "") => {
  const seen = new Set();
  const shown = [];
  for (const h of holidays) {
    if (!h.global && !(region && h.counties?.includes(region))) continue;
    if (seen.has(_key(h))) continue;
    seen.add(_key(h));
    shown.push({ ...h, global: true });
  }
  const regional = new Set(holidays.filter((h) => !seen.has(_key(h))).map((h) => h.localName)).size;
  return { shown, regional };
};

const _placeName = (country, region, locale) => (region ? `${regionName(region, locale)}, ${_countryName(country, locale)}` : _countryName(country, locale));

const _nextLine = (slot, tr, holiday, names, today, locale) => {
  if (!holiday) return "";
  const name = _name(slot, holiday, names, locale);
  const days = Math.round((_ms(holiday.date) - _ms(today)) / DAY_MS);
  if (days === 0) return `<p class="tk-p tk-hol-next">${tr("nextToday", { name }, locale)}</p>`;
  const when = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(days, "day");
  return `<p class="tk-p tk-hol-next">${tr("next", { name, day: _day(holiday.date, locale), when }, locale)}</p>`;
};

const _render = (slot, country, year, holidays, locale, wantsNext = false, region = "") => {
  const tr = makeT(slot, NS);
  const names = _namesFor(locale, country);
  const today = _iso(Date.now());
  const { shown, regional } = holidaysIn(holidays, region);
  const place = _placeName(country, region, locale);
  const next = shown.find((h) => h.date >= today)?.date;
  const rows = shown
    .map((h) => {
      const cls = h.date === next ? " tk-on" : h.date < today ? " tk-hol-past" : "";
      return `<dt class="tk-m${cls}"><time datetime="${h.date}">${esc(_day(h.date, locale))}</time></dt><dd${cls ? ` class="${cls.trim()}"` : ""}>${esc(_name(slot, h, names, locale))}</dd>`;
    })
    .join("");
  const bridges = bridgeDays(shown);
  const notes = [];
  if (bridges.length) notes.push(tr("bridges", { days: bridges.map((d) => _day(d, locale)).join(", ").replace(/\.$/, "") }, locale));
  if (regional) notes.push(tr(regional === 1 ? "regionalOne" : "regional", { n: regional }, locale));
  const body = `<h2 class="tk-h">${tr("heading", { country: place, year }, locale)}</h2>
${wantsNext ? _nextLine(slot, tr, shown.find((h) => h.date >= today), names, today, locale) : ""}
${rows ? `<dl class="tk-hol-list">${rows}</dl>` : `<p class="tk-m">${tr("none", {}, locale)}</p>`}
${notes.length ? `<p class="tk-m">${notes.join(" ")}</p>` : ""}`;
  const src = `<div class="tk-src"><span>${link(`https://date.nager.at/PublicHoliday/Country/${country}/${year}`, "Nager.Date")}</span><a href="${esc(_icsUrl(country, year, names, region))}" download="holidays-${region || country}-${year}.ics">${tr("calendar", {}, locale)}</a></div>`;
  return widget({ kind: KIND, label: tr("label", { country: place, year }, locale), data: { country, year }, body, src });
};

const _icsText = (value) => String(value).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

export const toIcs = (country, year, holidays, names, nameOf = (h) => (names === "local" ? h.localName : h.name), region = "") => {
  const stamp = `${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Trankil//Public holidays//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${_icsText(`${region || country} ${year}`)}`,
  ];
  for (const h of holidaysIn(holidays, region).shown) {
    const start = h.date.replace(/-/g, "");
    const end = _iso(_ms(h.date) + DAY_MS).replace(/-/g, "");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${start}-${country}-${_icsText(h.name).replace(/[^A-Za-z0-9]/g, "").slice(0, 24)}@trankil`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${end}`,
      `SUMMARY:${_icsText(nameOf(h))}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
};

export const slot = {
  name: "Trankil · Public holidays",
  description: "Public holidays for a country and year, with the bridge days worth asking for, from Nager.Date.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  settingsSchema: [
    {
      key: "country",
      label: "Default country",
      type: "select",
      options: ["auto", ...COUNTRY_CODES],
      optionLabels: ["From the visitor's language", ...COUNTRY_CODES.map((c) => _countryName(c, "en"))],
      default: "auto",
      description: "Used when the search names no country (\"jours fériés 2027\").",
    },
  ],

  configure(settings) {
    const value = String(settings?.country ?? "auto").toUpperCase();
    _country = COUNTRIES.has(value) ? value : "auto";
  },

  init(ctx) {
    _routeFetch = ctx.fetch ?? null;
    _cache = ctx.useCache?.(`ext:${FOLDER}:holidays`, HOLIDAYS_TTL_MS) ?? null;
    if (typeof ctx.routeUrl === "function") _routeBase = ctx.routeUrl("").replace(/\/+$/, "");
    offerAiTools(slot, {
      tools: toolsFor(slot, {
        holidays: (country, year) => fetchHolidays({ fetch: _routeFetch }, country, year),
        defaultCountry: (locale) => _countryFor({ country: "" }, locale),
        nameOf: (h, country, locale) => _name(slot, h, _namesFor(locale, country), locale),
        bridgeDays,
      }),
    });
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    const country = _countryFor(parsed, locale);
    if (!country) return { html: "" };
    try {
      let year = parsed.year ?? new Date().getUTCFullYear();
      let holidays = await fetchHolidays(context, country, year);
      const today = _iso(Date.now());
      if (parsed.year === null && year < MAX_YEAR && !holidays.some((h) => h.global && h.date >= today)) {
        year += 1;
        holidays = await fetchHolidays(context, country, year);
      }
      const region = parsed.region && parsed.region.startsWith(`${country}-`) ? parsed.region : "";
      return { html: localize(this, _render(this, country, year, holidays, locale, parsed.next, region), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export const routes = [
  {
    method: "get",
    path: "/ics",
    handler: async (req) => {
      const params = new URL(req.url).searchParams;
      const country = String(params.get("country") || "").toUpperCase();
      const year = Number(params.get("year"));
      const names = String(params.get("names") || "en");
      const region = String(params.get("region") || "").toUpperCase();
      if (!COUNTRIES.has(country) || !Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR || !NAME_MODES.has(names)) {
        return json({ ok: false, error: "bad-request" }, 400);
      }
      if (region && !(REGIONS[region] && region.startsWith(`${country}-`))) {
        return json({ ok: false, error: "bad-request" }, 400);
      }
      try {
        const holidays = await fetchHolidays({ fetch: _routeFetch }, country, year);
        const nameOf = (h) => _name(slot, h, names, names === "fr" ? "fr-FR" : "en");
        return new Response(toIcs(country, year, holidays, names, nameOf, region), {
          status: 200,
          headers: {
            "Content-Type": "text/calendar; charset=utf-8",
            "Content-Disposition": `attachment; filename="holidays-${region || country}-${year}.ics"`,
            "Cache-Control": "public, max-age=86400",
          },
        });
      } catch (err) {
        console.debug(`[${NS}] ${err?.message || err}`);
        return json({ ok: false, error: "upstream" }, 502);
      }
    },
  },
];

export default { slot, routes };
