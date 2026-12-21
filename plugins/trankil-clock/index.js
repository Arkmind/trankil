import { SLOT_POSITIONS, esc, fetchJson, fold, localize, makeT, queryLocale, safeUrl, tKey, widget } from "./_kit/kit.js";
import { CITIES, COUNTRIES, FR_NAMES, STOP_WORDS, ZONE_WORDS } from "./lib/places.js";

const NS = "trankil-clock-slot";
const KIND = "clock";
const GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";
const GEOCODE_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_PLACE_LENGTH = 60;
const MAX_PLACE_WORDS = 5;
const MAX_REF_NAMES = 6;
const MAX_REFS = 3;
const VISIBLE_REFS = 2;
const DEFAULT_CITIES = "New York, London, Tokyo";
const IANA_URL = "https://www.iana.org/time-zones";
const OPEN_METEO_URL = "https://open-meteo.com/";

const NOW = "(?:\\s+(?:actuelle|locale|exacte|local|current|now|right\\s+now))*";
const WHAT_TIME_FR = `(?:quelle\\s+heure\\s+(?:est[- ]il|est\\s+t\\s+il|il\\s+est|fait-il)|il\\s+est\\s+quelle\\s+heure|quelle\\s+heure|(?:l'|l\\s)?heure\\s+qu'il\\s+est|(?:l'|l\\s)?heure)${NOW}`;
const WHAT_TIME_EN = `(?:what(?:'s| is) the (?:local |current )?time|what time is it|(?:current|local) time|the time|time(?: now)?)${NOW}`;
const ZONE_FR = "(?:(?:le\\s+|quel\\s+)?fuseaux?\\s+horaires?|(?:le\\s+)?decalage\\s+horaire|(?:la\\s+)?difference\\s+d'heure)";
const ZONE_EN = "(?:time\\s*zone|time\\s+difference)";

// [pattern, how the place may be found, language]: "loose" accepts any acceptable place (geocoded if unknown),
// "known" only places from the built-in lists, so "heure de pointe" or "heure d'été" never match.
const PATTERNS = [
  [new RegExp(`^${WHAT_TIME_EN}\\s+(?:in|at|for)\\s+(?<place>.+)$`), "loose", ""],
  [new RegExp(`^${WHAT_TIME_FR}\\s+(?:a|au|aux|en|sur)\\s+(?<place>.+)$`), "loose", "fr"],
  [new RegExp(`^${WHAT_TIME_FR}\\s+(?:de|du|des|d'|pour)\\s*(?<place>.+)$`), "known", "fr"],
  [new RegExp(`^${WHAT_TIME_FR}\\s+(?<place>.+)$`), "known", "fr"],
  [new RegExp(`^${ZONE_FR}\\s+(?:(?:de|du|des|a|au|aux|en|pour|avec|sur)\\s+|d')?(?<place>.+)$`), "loose", "fr"],
  [new RegExp(`^${ZONE_EN}(?:\\s+(?:in|of|for|with|at))?\\s+(?<place>.+)$`), "loose", ""],
  [/^(?<place>.+?)\s+(?:local\s+|current\s+)?(?:time(?:\s*zone)?|time\s+difference)(?:\s+now)?$/, "known", ""],
  [/^(?<place>.+?)\s+(?:heure|fuseau\s+horaire|decalage\s+horaire)(?:\s+(?:actuelle|locale|exacte))?$/, "known", "fr"],
];

let _places = null;
let _refNames = DEFAULT_CITIES;

export const normalize = (value) => fold(value).replace(/[?!.,;:]+$/g, "").trim();

const _stripArticle = (place) => place.replace(/^(?:the\s+|le\s+|la\s+|les\s+|l')/, "").trim();

const _bare = (place) => _stripArticle(place.replace(/^(?:(?:a|au|aux|en|de|du|des|in|at|of|for|with|avec|et|and|vs|-)\s+|d')/, "").trim());

const _known = (key) => Boolean(CITIES[key] || COUNTRIES[key] || ZONE_WORDS[key]);

const _acceptable = (place) => {
  if (!place || place.length > MAX_PLACE_LENGTH || place.split(" ").length > MAX_PLACE_WORDS) return false;
  if (/\d/.test(place) || /^(?:a|an|un|une)\s/.test(place)) return false;
  const bare = _stripArticle(place);
  return Boolean(bare) && !STOP_WORDS.has(bare) && !STOP_WORDS.has(bare.split(" ")[0]);
};

const _knownPlace = (raw) => {
  const place = raw.trim();
  if (_known(_stripArticle(place)) || _known(_bare(place))) return place;
  const words = place.replace(/^(?:entre|between)\s+/, "").split(" ");
  for (let i = 1; i < words.length; i++) {
    const [a, b] = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    if (_known(_bare(a)) && _known(_bare(b))) return _bare(b);
  }
  return "";
};

export const parseQuery = (query) => {
  const q = normalize(query).replace(/\s+(?:right now|now|maintenant|en ce moment|actuellement)$/, "");
  if (!q || q.length > 90) return null;
  for (const [pattern, mode, lang] of PATTERNS) {
    const raw = q.match(pattern)?.groups?.place?.trim();
    if (!raw) continue;
    const known = _knownPlace(raw);
    if (known) return { place: known, lang };
    if (mode === "loose" && _acceptable(raw) && !/\s(?:et|and)\s/.test(raw)) return { place: raw, lang };
  }
  return null;
};

const _canonicalZone = (tz) => {
  if (typeof tz !== "string" || !tz) return null;
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: tz }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
};

const _titleCase = (key) => key.replace(/(^|[\s-])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase());

const _region = (code, locale) => {
  if (!code) return "";
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) || "";
  } catch {
    return "";
  }
};

const _fromMap = (key, locale) => {
  if (ZONE_WORDS[key]) return { tz: ZONE_WORDS[key], name: "UTC", country: "" };
  const city = CITIES[key];
  const french = locale.toLowerCase().startsWith("fr");
  if (city) return { tz: city[0], name: (french && FR_NAMES[key]) || city[2] || _titleCase(key), country: _region(city[1], locale) };
  const country = COUNTRIES[key];
  if (country) return { tz: country[0], name: _region(country[1], locale) || _titleCase(key), country: "" };
  return null;
};

const _fromIana = (place) => {
  if (!place.includes("/")) return null;
  const tz = _canonicalZone(place.replace(/\s+/g, "_"));
  return tz ? { tz, name: tz.split("/").pop().replace(/_/g, " "), country: "" } : null;
};

const _matches = (hitName, place) => {
  const name = normalize(hitName);
  return name === place || (place.length >= 4 && name.startsWith(place));
};

const _geocode = async (context, place, lang) => {
  const key = `${lang}:${place}`;
  const cached = await _places?.get(key);
  if (cached) return cached.tz ? cached : null;
  const url = `${GEOCODE_URL}?name=${encodeURIComponent(place)}&count=1&language=${lang}&format=json`;
  const data = await fetchJson(context, url);
  const hit = Array.isArray(data?.results) ? data.results[0] : null;
  const tz = hit && _matches(hit.name, place) ? _canonicalZone(hit.timezone) : null;
  const country = String(hit?.country || "");
  const entry = tz
    ? { tz, name: String(hit.name), country: normalize(country) === normalize(hit.name) ? "" : country, geocoded: true }
    : { tz: "" };
  await _places?.set(key, entry);
  return entry.tz ? entry : null;
};

export const resolvePlace = async (context, raw, locale) => {
  const place = normalize(raw);
  const bare = _bare(place);
  const known = _fromMap(place, locale) || _fromMap(bare, locale) || _fromIana(place);
  if (known) return known;
  if (!_acceptable(place)) return null;
  return _geocode(context, bare, locale.split("-")[0].toLowerCase());
};

const _parts = (tz, date) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );

export const offsetMinutes = (tz, date) => {
  const p = _parts(tz, date);
  const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour) % 24, Number(p.minute));
  return Math.round((asUtc - Math.floor(date.getTime() / 60000) * 60000) / 60000);
};

export const utcLabel = (tz, date) => {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "shortOffset" })
    .formatToParts(date)
    .find((p) => p.type === "timeZoneName");
  const label = String(part?.value || "GMT").replace(/^GMT/, "UTC");
  return /^UTC[+-]0$/.test(label) ? "UTC" : label;
};

const _hour = (locale) => (new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions().hour12 ? "numeric" : "2-digit");

const _time = (tz, date, locale) =>
  new Intl.DateTimeFormat(locale, { timeZone: tz, hour: _hour(locale), minute: "2-digit" }).format(date);

const _date = (tz, date, locale) =>
  new Intl.DateTimeFormat(locale, { timeZone: tz, weekday: "long", day: "numeric", month: "long" }).format(date);

const _link = (href, label) => {
  const url = safeUrl(href);
  return url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>` : label;
};

const _footer = (geocoded) => {
  const names = [_link(IANA_URL, tKey(NS, "sources.iana")), geocoded ? _link(OPEN_METEO_URL, "Open-Meteo") : ""];
  return `<div class="tk-src"><span>${names.filter(Boolean).join(" · ")}</span></div>`;
};

const _refPanel = (ref, now, locale, hidden) =>
  `<div class="tk-panel tk-clock-ref" data-tz="${esc(ref.tz)}"${hidden ? " hidden" : ""}><div class="tk-m">${esc(ref.name)}</div><div class="tk-clock-t" data-tz="${esc(ref.tz)}" data-clock="time">${esc(_time(ref.tz, now, locale))}</div></div>`;

export const render = (tr, target, refs, locale, now) => {
  const place = target.country ? `${target.name}, ${target.country}` : target.name;
  const panels = refs.map((ref, i) => _refPanel(ref, now, locale, i >= VISIBLE_REFS)).join("");
  const body = `<div>
  <p class="tk-m">${tr("zone", { place, offset: utcLabel(target.tz, now) }, locale)}</p>
  <p class="tk-big tk-clock-main" data-tz="${esc(target.tz)}" data-clock="time">${esc(_time(target.tz, now, locale))}</p>
  <p class="tk-m"><span data-tz="${esc(target.tz)}" data-clock="date">${esc(_date(target.tz, now, locale))}</span><span class="tk-clock-rel" hidden data-ahead="${tr("ahead", { d: "{d}" }, locale)}" data-behind="${tr("behind", { d: "{d}" }, locale)}" data-same="${tr("same", {}, locale)}"></span></p>
</div>
<div class="tk-clock-grid">${panels}<div class="tk-panel tk-on tk-clock-you" hidden><div class="tk-clock-you-label">${tKey(NS, "you")}</div><div class="tk-clock-t" data-clock="you"></div></div></div>
<p class="tk-m tk-clock-call" hidden data-tpl="${tr("call", { from: "{from}", to: "{to}" }, locale)}" data-none="${tr("noCall", {}, locale)}"></p>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: { tz: target.tz, locale },
    body,
    src: _footer(Boolean(target.geocoded || refs.some((r) => r.geocoded))),
  });
};

const _refs = async (context, target, locale, now) => {
  const names = _refNames
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_REF_NAMES);
  const found = await Promise.all(names.map((name) => resolvePlace(context, name, locale).catch(() => null)));
  const seen = new Set([offsetMinutes(target.tz, now)]);
  const out = [];
  for (const ref of found) {
    if (!ref || out.length === MAX_REFS) continue;
    const off = offsetMinutes(ref.tz, now);
    if (seen.has(off)) continue;
    seen.add(off);
    out.push(ref);
  }
  return out;
};

export const slot = {
  name: "Trankil · World clock",
  description: "Shows the time in a city or time zone, compared with yours.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  settingsSchema: [
    {
      key: "cities",
      label: "Reference cities",
      type: "text",
      default: DEFAULT_CITIES,
      placeholder: DEFAULT_CITIES,
      description:
        "Comma-separated cities or IANA zones shown under the clock. The first two that differ from the searched place and from the visitor's own zone are shown.",
    },
  ],

  configure(settings) {
    const raw = typeof settings?.cities === "string" ? settings.cities.trim() : "";
    _refNames = raw || DEFAULT_CITIES;
  },

  init(ctx) {
    _places = ctx.useCache?.(`ext:${ctx.pluginId || "trankil-clock"}:places`, GEOCODE_TTL_MS) ?? null;
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      const target = await resolvePlace(context, parsed.place, locale);
      if (!target) return { html: "" };
      const now = new Date();
      const refs = await _refs(context, target, locale, now);
      return { html: localize(this, render(makeT(this, NS), target, refs, locale, now), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
