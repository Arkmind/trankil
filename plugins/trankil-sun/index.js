import { SLOT_POSITIONS, esc, link, localize, makeT, queryLocale, widget } from "./_kit/kit.js";
import { dayOffset, parseQuery } from "./lib/parse.js";
import { geoLang, AUTO_PLACE, locationSetting, resolvePlace } from "./lib/place.js";
import { GOLDEN, HORIZON, dayLength, localDate, solarNoonOf, sunTimes } from "./lib/sun.js";

export { parseQuery } from "./lib/parse.js";

const NS = "trankil-sun-slot";
const KIND = "sun";
const NOAA = "https://gml.noaa.gov/grad/solcalc/";
const GEO_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const EXTREMUM_WINDOW = 7;
const ARC = [[40, 110], [100, 10], [260, 10], [320, 110]];

let _location = AUTO_PLACE;
let _places = null;

const _plain = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  return typeof slot?.t === "function" ? slot.t(full, vars, locale) : full;
};

const _lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const _pt = (p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;

export const splitArc = (t) => {
  const [p0, p1, p2, p3] = ARC;
  const p01 = _lerp(p0, p1, t);
  const p12 = _lerp(p1, p2, t);
  const p23 = _lerp(p2, p3, t);
  const p012 = _lerp(p01, p12, t);
  const p123 = _lerp(p12, p23, t);
  const at = _lerp(p012, p123, t);
  return { at, d: `M${_pt(p0)} C${_pt(p01)} ${_pt(p012)} ${_pt(at)}` };
};

const _phase = (t) => {
  if (t < 0) return "beforeSunrise";
  if (t > 1) return "afterSunset";
  if (t < 0.4) return "morning";
  if (t < 0.6) return "midday";
  return "afternoon";
};

const _hour = (locale) => (new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions().hour12 ? "numeric" : "2-digit");

const _time = (ms, place, locale) =>
  ms === null ? "–" : new Intl.DateTimeFormat(locale, { hour: _hour(locale), minute: "2-digit", timeZone: place.tz }).format(Math.round(ms / MINUTE_MS) * MINUTE_MS);

const _duration = (tr, ms, locale) => {
  let h = Math.floor(ms / HOUR_MS);
  let m = Math.round((ms - h * HOUR_MS) / MINUTE_MS);
  if (m === 60) {
    h += 1;
    m = 0;
  }
  return tr("duration", { h, m: String(m).padStart(2, "0") }, locale);
};

const _when = (slot, k, today, locale) => {
  if (k === 0) return _plain(slot, "when.today", {}, locale);
  if (k === 1) return _plain(slot, "when.tomorrow", {}, locale);
  if (k === -1) return _plain(slot, "when.yesterday", {}, locale);
  const ms = Date.UTC(today.y, today.m - 1, today.d + k, 12);
  if (k > 1 && k < 7) return new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(ms);
  const year = new Date(ms).getUTCFullYear() !== today.y ? { year: "numeric" } : {};
  return new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", ...year, timeZone: "UTC" }).format(ms);
};

const _dayName = (slot, offset, today, target, targetMs, locale) => {
  if (offset >= -1 && offset <= 1) return _when(slot, offset, today, locale);
  const year = target.y !== today.y ? { year: "numeric" } : {};
  return new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", ...year, timeZone: "UTC" }).format(targetMs);
};

export const seasonNote = (place, today, offset = 0) => {
  const lengths = [];
  for (let k = -1; k <= EXTREMUM_WINDOW + 1; k++) lengths.push(dayLength(solarNoonOf(today, place.lon, offset + k), place.lat, place.lon));
  for (let k = 0; k < EXTREMUM_WINDOW; k++) {
    const [prev, cur, next] = [lengths[k], lengths[k + 1], lengths[k + 2]];
    if (cur > 0 && cur < 24 * HOUR_MS && cur <= prev && cur < next) return { kind: "shortest", k };
    if (cur > 0 && cur < 24 * HOUR_MS && cur >= prev && cur > next) return { kind: "longest", k };
  }
  const delta = (lengths[2] - lengths[1]) / MINUTE_MS;
  if (!Number.isFinite(delta) || lengths[1] === 0 || lengths[1] >= 24 * HOUR_MS) return null;
  return { kind: delta > 0 ? "longer" : "shorter", minutes: Math.round(Math.abs(delta)) };
};

const _svg = (tr, slot, times, isToday, now, place, locale) => {
  const sun = times[HORIZON];
  const rise = _time(sun.rise, place, locale);
  const set = _time(sun.set, place, locale);
  const base = '<path class="tk-sun-horizon" d="M20 110 H340"/><path class="tk-sun-arc" d="M40 110 C 100 10, 260 10, 320 110"/>';
  let label = sun.always
    ? _plain(slot, sun.always === "up" ? "pathUp" : "pathDown", {}, locale)
    : _plain(slot, "path", { rise, set }, locale);
  let marks = "";
  if (sun.always === "up") marks = `<circle class="tk-sun-disc" cx="180" cy="35" r="11"/>`;
  else if (!sun.always && isToday) {
    const t = (now - sun.rise) / (sun.set - sun.rise);
    label = `${label} ${_plain(slot, `now.${_phase(t)}`, {}, locale)}`;
    if (t <= 0) marks = '<circle class="tk-sun-disc tk-sun-low" cx="40" cy="110" r="8"/>';
    else if (t >= 1) marks = `<path class="tk-sun-done" d="M40 110 C 100 10, 260 10, 320 110"/><circle class="tk-sun-disc tk-sun-low" cx="320" cy="110" r="8"/>`;
    else {
      const { at, d } = splitArc(t);
      marks = `<path class="tk-sun-done" d="${d}"/><circle class="tk-sun-disc" cx="${at[0].toFixed(1)}" cy="${at[1].toFixed(1)}" r="11"/>`;
    }
  } else if (!sun.always) marks = '<circle class="tk-sun-disc tk-sun-low" cx="180" cy="35" r="11"/>';
  return `<svg class="tk-sun-path" viewBox="0 0 360 130" role="img" aria-label="${esc(label)}">${base}${marks}</svg>`;
};

const _note = (tr, slot, mode, times, today, offset, place, locale) => {
  const sun = times[HORIZON];
  const golden = times[GOLDEN];
  const parts = [];
  if (sun.always) parts.push(tr(sun.always === "up" ? "noSet" : "noRise", {}, locale));
  else {
    const season = seasonNote(place, today, offset);
    if (season?.kind === "shortest" || season?.kind === "longest") {
      parts.push(tr(season.kind, { when: _when(slot, offset + season.k, today, locale) }, locale));
    } else if (season) {
      parts.push(season.minutes < 1 ? tr(`${season.kind}Little`, {}, locale) : tr(season.kind, { min: season.minutes }, locale));
    }
    if (golden.always === "down") parts.push(tr("lowSun", {}, locale));
    else if (!golden.always) {
      const morning = _time(golden.rise, place, locale);
      const evening = _time(golden.set, place, locale);
      if (mode === "rise") parts.push(tr("goldenMorning", { time: morning }, locale));
      else if (mode === "golden") parts.push(tr("goldenBoth", { morning, evening }, locale));
      else parts.push(tr("goldenEvening", { time: evening }, locale));
    }
  }
  return parts.length ? `<p class="tk-m">${parts.join(" ")}</p>` : "";
};

const _sunCalcUrl = (place, target) =>
  `https://www.suncalc.org/#/${place.lat.toFixed(4)},${place.lon.toFixed(4)},10/${target.y}.${String(target.m).padStart(2, "0")}.${String(target.d).padStart(2, "0")}/12:00/1/3`;

export const render = (slot, place, parsed, locale, now = Date.now()) => {
  const tr = makeT(slot, NS);
  const today = localDate(now, place.tz);
  const offset = dayOffset(parsed.day, today);
  const noon = solarNoonOf(today, place.lon, offset);
  const targetMs = Date.UTC(today.y, today.m - 1, today.d + offset, 12);
  const target = localDate(targetMs, "UTC");
  const times = sunTimes(noon, place.lat, place.lon, [HORIZON, GOLDEN]);
  const sun = times[HORIZON];
  const length = sun.always ? (sun.always === "up" ? 24 * HOUR_MS : 0) : sun.set - sun.rise;
  const dayName = _dayName(slot, offset, today, target, targetMs, locale);
  const where = [place.admin1, place.country].filter((v) => v && v !== place.name).join(", ");
  const tile = (key, value) => `<div><div class="tk-m">${tr(key, {}, locale)}</div><div class="tk-sun-v">${value}</div></div>`;
  const body = `<p class="tk-m"${where ? ` title="${esc(where)}"` : ""}>${tr("placeDay", { place: place.name, day: dayName }, locale)}</p>
${_svg(tr, slot, times, offset === 0, now, place, locale)}
<div class="tk-sun-tiles">${tile("sunrise", esc(_time(sun.rise, place, locale)))}${tile("dayLength", _duration(tr, length, locale))}${tile("sunset", esc(_time(sun.set, place, locale)))}</div>
${_note(tr, slot, parsed.mode, times, today, offset, place, locale)}`;
  const src = `<div class="tk-src"><span>${tr("computed", {}, locale)} · ${link(NOAA, "NOAA")}</span>${link(_sunCalcUrl(place, target), tr("more", {}, locale))}</div>`;
  return widget({ kind: KIND, label: tr("label", { place: place.name }, locale), data: { mode: parsed.mode }, body, src });
};

export const slot = {
  name: "Trankil · Sunrise & sunset",
  description: "Sunrise, sunset, day length and golden hour for a place, computed on the instance.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  settingsSchema: [
    {
      key: "location",
      label: "Default place",
      type: "text",
      placeholder: "Lyon",
      description: "Used when the search names no place (\"sunset today\"). A city, optionally with its country: \"Lyon\", \"Paris, FR\". Leave empty to use this instance's own location, looked up from its public address once a day; the visitor's location is never looked up. Type \"off\" to answer only searches that name a place.",
    },
  ],

  configure(settings) {
    _location = locationSetting(settings?.location);
  },

  init(ctx) {
    _places = ctx.useCache?.("ext:trankil-sun:places", GEO_TTL_MS) ?? null;
  },

  trigger(query) {
    const parsed = parseQuery(query);
    return Boolean(parsed && (parsed.place || _location));
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed || !(parsed.place || _location)) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      const place = await resolvePlace(context, parsed, _location, { lang: geoLang(locale), cache: _places });
      if (!place) return { html: "" };
      return { html: localize(this, render(this, place, parsed, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
