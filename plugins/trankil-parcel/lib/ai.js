import { safeLocale } from "../_kit/kit.js";
import { STEPS, summarize, trackingUrl } from "./laposte.js";
import { parseQuery } from "./parse.js";

const NS = "trankil-parcel-slot";
const TZ = "Europe/Paris";
const MAX_ARG = 40;
const MAX_EVENTS = 8;

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const text = slot.t?.(full, vars, locale);
  return typeof text === "string" && text !== full ? text : "";
};

const _compact = (raw) => String(raw ?? "").slice(0, MAX_ARG).replace(/[^A-Za-z0-9]+/g, "");

const _id = (raw) => {
  const compact = _compact(raw);
  return compact ? parseQuery(`tracking ${compact}`)?.id || "" : "";
};

const _masked = (raw) => {
  const id = _compact(raw).toUpperCase();
  return id.length > 4 ? `${id.slice(0, 2)}…${id.slice(-2)}` : id ? "…" : "";
};

const _at = (ms) =>
  new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ })
    .format(ms)
    .replace(",", "");

const _dayKey = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(ms);

const _status = (slot, info, locale) =>
  (info.status && _say(slot, `status.${info.status}`, {}, locale)) ||
  (info.step >= 0 && _say(slot, `steps.${STEPS[info.step]}`, {}, locale)) ||
  _say(slot, "status.unknown", {}, locale);

const _delivered = (info) => info.delivered !== null && info.step >= STEPS.length - 1;

const _progress = (slot, info) =>
  STEPS.map((key, i) => {
    const label = (_say(slot, `steps.${key}`, {}, "en") || key).toLowerCase();
    const reached = i <= info.step;
    const when = reached && info.dates[i] !== null ? ` ${_at(info.dates[i])}` : "";
    const now = i === info.step && i < STEPS.length - 1 ? " (current step)" : "";
    return `${label}${reached ? `${when}${now}` : ": not yet"}`;
  }).join("; ");

const _text = (slot, info) => {
  const product = info.product ? `${info.product[0].toUpperCase()}${info.product.slice(1)}` : "";
  const when = _delivered(info) ? `Delivered: ${_at(info.delivered)}.` : info.expected !== null ? `Expected delivery: ${_dayKey(info.expected)}.` : "";
  const status = (info.status && _say(slot, `status.${info.status}`, {}, "en")) || info.statusLabel || "Tracking found";
  const events = info.events.slice(0, MAX_EVENTS).map((e) => `- ${e.at !== null ? `${_at(e.at)} ` : ""}${e.label || e.code}`);
  return [
    `Parcel tracking from the La Poste API. Times are in time zone ${TZ}.`,
    `Status: ${status}.${product ? ` Product: ${product}.` : ""}${when ? ` ${when}` : ""}`,
    `Progress: ${_progress(slot, info)}.`,
    events.length ? `Latest events, newest first:\n${events.join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
};

const _day = (ms, locale) => new Intl.DateTimeFormat(safeLocale(locale), { weekday: "short", day: "numeric", month: "short", timeZone: TZ }).format(ms);

const _time = (ms, locale) => new Intl.DateTimeFormat(safeLocale(locale), { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ }).format(ms);

const _summary = (slot, info, now, locale) => {
  const today = (ms) => _dayKey(ms) === _dayKey(now);
  if (_delivered(info)) {
    const text = today(info.delivered)
      ? _say(slot, "deliveredToday", { time: _time(info.delivered, locale) }, locale)
      : _say(slot, "deliveredOn", { date: _day(info.delivered, locale) }, locale);
    return text ? `${text[0].toLocaleUpperCase(locale)}${text.slice(1)}` : _status(slot, info, locale);
  }
  const status = _status(slot, info, locale);
  if (info.expected === null) return status;
  const eta = today(info.expected) ? _say(slot, "expectedToday", {}, locale) : _say(slot, "expectedOn", { date: _day(info.expected, locale) }, locale);
  return _say(slot, "ai.summary", { status, eta }, locale);
};

export const toolsFor = (slot, { configured, shipment } = {}) => [
  {
    name: "track_parcel",
    group: "parcels",
    use: "where a Colissimo, Chronopost or La Poste tracked parcel or letter is, from its tracking number",
    description:
      "Tracking status of a Colissimo, Chronopost or La Poste tracked letter or parcel from its 13-character tracking number, from the La Poste API: current status, expected or actual delivery, progress and the latest events. The number is sent to La Poste only, never stored, cached or logged by this server.",
    parameters: {
      type: "object",
      properties: { number: { type: "string", description: "The tracking number, like 6A12345678901 or XS123456785FR." } },
      required: ["number"],
    },
    call: (args) => `track_parcel("${_masked(args?.number)}")`,
    available: () => configured?.() === true,
    run: async (args, ctx) => {
      const locale = ctx?.locale;
      const id = _id(args?.number);
      if (!id) {
        return {
          text: "That is not a La Poste, Colissimo or Chronopost tracking number: these have 13 characters, like 6A12345678901 or XS123456785FR.",
          summary: _say(slot, "ai.badNumber", {}, locale),
        };
      }
      let found;
      try {
        found = await shipment(id);
      } catch (err) {
        throw new Error(String(err?.message || err).replaceAll(id, "…"));
      }
      if (!found) {
        return { text: "La Poste has no tracking for this number: it may be mistyped, too recent, or from another carrier.", summary: _say(slot, "ai.notFound", {}, locale) };
      }
      const info = summarize(found);
      return {
        text: _text(slot, info),
        summary: _summary(slot, info, ctx?.now ?? Date.now(), locale),
        sources: [{ title: "Parcel tracking on laposte.fr", url: trackingUrl(info, id), snippet: `Status: ${_status(slot, info, "en")}`, name: "La Poste" }],
      };
    },
  },
];
