import { SLOT_POSITIONS, esc, localize, makeT, queryLocale, source, widget } from "./_kit/kit.js";
import { DEFAULT_GATEWAY, GATEWAYS, fetchFlights, pickLeg } from "./lib/adb.js";
import { parseQuery } from "./lib/parse.js";

export { parseQuery } from "./lib/parse.js";

const NS = "trankil-flight-slot";
const KIND = "flight";
const CACHE_TTL_MS = 2 * 60 * 1000;
const DELAY_MIN = 5;
const TRACK_URL = "https://www.flightradar24.com/data/flights/";
const PRE_DEPARTURE = new Set(["Unknown", "Expected", "CheckIn", "Boarding", "GateClosed", "Delayed"]);
const AIRBORNE = new Set(["Departed", "EnRoute", "Approaching"]);
const STOPPED = new Set(["Canceled", "CanceledUncertain"]);

let _apiKey = "";
let _gateway = DEFAULT_GATEWAY;
let _cache = null;

const DAY_MS = 24 * 60 * 60 * 1000;

const _configured = () => Boolean(_apiKey);

export const dayFrom = (offset, now = Date.now()) =>
  offset ? new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(now + offset * DAY_MS) : "";

const _minutes = (a, b) => (a !== null && b !== null ? Math.round((a - b) / 60000) : 0);

const _clock = (end, which, locale) => {
  const ms = which === "scheduled" ? end.scheduled : end.at;
  const fallback = which === "scheduled" ? end.scheduledClock : end.clock;
  if (ms === null || !end.tz) return fallback;
  return new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: end.tz }).format(ms);
};

const _status = (tr, leg, locale) => {
  const depDelay = _minutes(leg.dep.at, leg.dep.scheduled);
  const arrDelay = _minutes(leg.arr.at, leg.arr.scheduled);
  const warm = (key, vars) => `<span class="tk-tag tk-warm">${tr(key, vars, locale)}</span>`;
  const calm = (key, vars) => `<span class="tk-tag">${tr(key, vars, locale)}</span>`;
  if (STOPPED.has(leg.status)) return warm("status.cancelled");
  if (leg.status === "Diverted") return warm("status.diverted");
  if (leg.status === "Arrived") return arrDelay >= 15 ? warm("status.landedLate", { min: arrDelay }) : calm("status.landed");
  if (leg.status === "Approaching") return calm("status.approaching");
  if (AIRBORNE.has(leg.status)) return calm("status.inFlight");
  if (depDelay >= DELAY_MIN) return warm("status.delayedBy", { min: depDelay });
  if (leg.status === "Delayed") return warm("status.delayed");
  if (leg.status === "Boarding") return calm("status.boarding");
  if (leg.status === "GateClosed") return calm("status.gateClosed");
  if (leg.status === "CheckIn") return calm("status.checkIn");
  if (leg.dep.live) return calm("status.onTime");
  return `<span class="tk-tag tk-fl-plain">${tr("status.scheduled", {}, locale)}</span>`;
};

const _progress = (leg, now) => {
  if (leg.status === "Arrived") return 1;
  if (!AIRBORNE.has(leg.status) || leg.dep.at === null || leg.arr.at === null || leg.arr.at <= leg.dep.at) return 0;
  return Math.min(0.97, Math.max(0.03, (now - leg.dep.at) / (leg.arr.at - leg.dep.at)));
};

const _terminal = (value) => (/^\d/.test(value) ? `T${value}` : value);

const _end = (end, locale, align) => {
  const moved = end.scheduled !== null && end.at !== null && Math.abs(_minutes(end.at, end.scheduled)) >= DELAY_MIN;
  const time = moved
    ? `<s>${esc(_clock(end, "scheduled", locale))}</s> ${esc(_clock(end, "best", locale))}`
    : esc(_clock(end, "best", locale));
  const extra = [_terminal(end.terminal), end.gate].filter(Boolean).map(esc);
  return `<div class="tk-fl-end${align === "right" ? " tk-fl-right" : ""}">
  <div class="tk-big tk-fl-code" title="${esc([end.name, end.city].filter(Boolean).join(", "))}">${esc(end.code)}</div>
  <div class="tk-m">${[time, ...extra].filter(Boolean).join(" · ")}</div>
</div>`;
};

const _note = (tr, leg, now, locale) => {
  const parts = [];
  if (PRE_DEPARTURE.has(leg.status)) parts.push(tr(leg.dep.gate ? "note.gateMayChange" : "note.noGate", {}, locale));
  if (leg.status === "Arrived" && leg.arr.belt) parts.push(tr("note.belt", { belt: leg.arr.belt }, locale));
  if (leg.codeshare) parts.push(tr("note.codeshare", {}, locale));
  if (!leg.dep.live && !leg.arr.live) parts.push(tr("note.scheduleOnly", {}, locale));
  if (leg.updated !== null) {
    const ago = Math.max(0, Math.round((now - leg.updated) / 60000));
    parts.push(ago < 1 ? tr("note.updatedNow", {}, locale) : tr("note.updatedAgo", { min: ago }, locale));
  }
  return parts.length ? `<p class="tk-m">${parts.join(" ")}</p>` : "";
};

const _render = (tr, parsed, leg, locale, now) => {
  const number = leg.number || `${parsed.iata} ${parsed.number}`;
  const sub = [leg.airline, leg.aircraft].filter(Boolean).map(esc).join(" · ");
  const pct = Math.round(_progress(leg, now) * 1000) / 10;
  const body = `<div class="tk-row tk-fl-head">
  <div><h2 class="tk-h">${esc(number)}</h2>${sub ? `<p class="tk-m">${sub}</p>` : ""}</div>
  ${_status(tr, leg, locale)}
</div>
<div class="tk-fl-route">
  ${_end(leg.dep, locale, "left")}
  <div class="tk-fl-track" style="--tk-fl-p: ${pct}%" role="img" aria-label="${tr("progress", { from: leg.dep.code, to: leg.arr.code, pct: Math.round(pct) }, locale)}">
    <span class="tk-fl-done"></span>
    <svg class="tk-fl-plane" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 13l8-1 5-8h2l-2 8 5 0 2-2h2l-1 3 1 3h-2l-2-2-5 0 2 8h-2l-5-8-8-1z"/></svg>
  </div>
  ${_end(leg.arr, locale, "right")}
</div>
${_note(tr, leg, now, locale)}`;
  return widget({
    kind: KIND,
    label: tr("label", { number }, locale),
    data: { status: leg.status.toLowerCase() },
    body,
    src: source({
      names: ["AeroDataBox"],
      action: tr("track", {}, locale),
      href: `${TRACK_URL}${parsed.iata.toLowerCase()}${parsed.number}`,
    }),
  });
};

export const slot = {
  name: "Trankil · Flight",
  description: "Flight status by flight number: airports, times, terminals, gates and progress, from AeroDataBox.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  settingsSchema: [
    {
      key: "apiKey",
      label: "AeroDataBox API key",
      type: "password",
      secret: true,
      required: true,
      description: "Key from AeroDataBox (RapidAPI has a free plan, API.market and the direct API are paid). The widget stays hidden until it is set.",
    },
    {
      key: "gateway",
      label: "Where the key comes from",
      type: "select",
      options: Object.keys(GATEWAYS),
      optionLabels: ["RapidAPI", "API.market", "AeroDataBox (direct)"],
      default: DEFAULT_GATEWAY,
    },
  ],

  configure(settings = {}) {
    _apiKey = String(settings.apiKey ?? "").trim();
    const gateway = String(settings.gateway ?? "").trim();
    _gateway = GATEWAYS[gateway] ? gateway : DEFAULT_GATEWAY;
  },

  init(ctx) {
    _cache = ctx.useCache?.(`ext:${ctx.pluginId || "trankil-flight"}:flights`, CACHE_TTL_MS) ?? null;
  },

  trigger(query) {
    return _configured() && parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = _configured() ? parseQuery(query) : null;
    if (!parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    const flightId = `${parsed.iata}${parsed.number}`;
    try {
      const date = dayFrom(parsed.day);
      const key = `${_gateway}|${flightId}|${date}`;
      let legs = await _cache?.get(key);
      if (!legs) {
        legs = await fetchFlights(context, _gateway, _apiKey, flightId, date);
        await _cache?.set(key, legs);
      }
      const now = Date.now();
      const leg = pickLeg(legs, now);
      if (!leg) return { html: "" };
      return { html: localize(this, _render(makeT(this, NS), parsed, leg, locale, now), locale) };
    } catch (err) {
      console.debug(`[${NS}] lookup failed: ${String(err?.message || err).replaceAll(flightId, "…")}`);
      return { html: "" };
    }
  },
};

export default { slot };
