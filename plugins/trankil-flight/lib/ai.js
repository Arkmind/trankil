import { fold } from "../_kit/kit.js";
import { pickLeg } from "./adb.js";
import { ICAO } from "./parse.js";
import { AIRBORNE, TRACK_URL, statusOf } from "./status.js";

const NS = "trankil-flight-slot";
const FLIGHT = /^([a-z]{3}|[a-z0-9]{2})(\d{1,4})$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ARG = 20;
const MAX_OTHER_LEGS = 4;

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const text = slot.t?.(full, vars, locale);
  return typeof text === "string" && text !== full ? text : "";
};

const _arg = (value) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_ARG);

const _flightId = (raw) => {
  const m = fold(raw).replace(/[\s-]+/g, "").match(FLIGHT);
  if (!m || !/[a-z]/.test(m[1])) return null;
  const number = Number.parseInt(m[2], 10);
  if (!number) return null;
  const code = m[1].toUpperCase();
  return { code: ICAO[code] || code, number: String(number) };
};

const _date = (raw) => {
  const value = _arg(raw);
  return DATE.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) ? value : "";
};

const _at = (ms, tz, clock) =>
  ms !== null && tz
    ? new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: tz })
        .format(ms)
        .replace(",", "")
    : clock;

const _end = (label, end, done) => {
  const place = [end.name, end.city].filter(Boolean).join(", ");
  const scheduled = _at(end.scheduled, end.tz, end.scheduledClock);
  const best = _at(end.at, end.tz, end.clock);
  const times = [scheduled && `scheduled ${scheduled}`, best && best !== scheduled && `${done ? "actual" : "expected"} ${best}`].filter(Boolean).join(", ");
  const extra = [end.terminal && `terminal ${end.terminal}`, end.gate && `gate ${end.gate}`, end.belt && `baggage belt ${end.belt}`].filter(Boolean);
  return `${label}: ${end.code}${place ? ` (${place})` : ""}${times ? `, ${times} local time${end.tz ? ` (${end.tz})` : ""}` : ""}${extra.length ? `, ${extra.join(", ")}` : ""}.`;
};

const _statusText = (slot, leg, locale) => {
  const { key, vars = {} } = statusOf(leg);
  return _say(slot, `status.${key}`, vars, locale) || key;
};

const _text = (slot, leg, legs, number) => {
  const landed = leg.status === "Arrived";
  const notes = [
    leg.codeshare ? "Codeshare, operated by a partner airline." : "",
    !leg.dep.live && !leg.arr.live ? "Timetable only, no live data for these airports." : "",
    leg.updated !== null ? `Last updated ${new Date(leg.updated).toISOString().slice(0, 16).replace("T", " ")} UTC.` : "",
  ].filter(Boolean);
  const others = legs
    .filter((other) => other !== leg && other.dep.code && other.arr.code && other.dep.at !== null)
    .slice(0, MAX_OTHER_LEGS)
    .map((other) => `- ${other.dep.code} to ${other.arr.code}, scheduled ${_at(other.dep.scheduled, other.dep.tz, other.dep.scheduledClock)} local time, ${_statusText(slot, other, "en").toLowerCase()}`);
  return [
    `Flight ${number}${leg.airline ? `, ${leg.airline}` : ""}${leg.aircraft ? `, ${leg.aircraft}` : ""}, from AeroDataBox. Status: ${_statusText(slot, leg, "en")} (raw status ${leg.status}).`,
    _end("Departure", leg.dep, landed || AIRBORNE.has(leg.status)),
    _end("Arrival", leg.arr, landed),
    notes.join(" "),
    others.length ? `Other flights with this number:\n${others.join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
};

export const toolsFor = (slot, { configured, legs } = {}) => [
  {
    name: "flight_status",
    group: "flights",
    use: "a flight's live status by flight number: delays, times, terminals, gates",
    description:
      "Status of a flight by its flight number, from AeroDataBox: departure and arrival airports, scheduled and expected or actual times in each airport's local time, terminals, gates, baggage belt, delay or cancellation. Without a date it gives the flight in progress, else the next one, else the latest.",
    parameters: {
      type: "object",
      properties: {
        flight: { type: "string", description: "The flight number, IATA or ICAO: AF 7644, BA304, EZY1234." },
        date: { type: "string", description: "Optional departure date in the departure airport's local time, YYYY-MM-DD." },
      },
      required: ["flight"],
    },
    call: (args) => {
      const date = _date(args?.date);
      return `flight_status("${_arg(args?.flight)}"${date ? `, ${date}` : ""})`;
    },
    available: () => configured?.() === true,
    run: async (args, ctx) => {
      const locale = ctx?.locale;
      const asked = _arg(args?.flight);
      const id = _flightId(asked);
      if (!id) return { text: `"${asked}" is not a flight number (like AF 7644 or BA304).`, summary: _say(slot, "ai.notFound", { number: asked }, locale) };
      const date = _date(args?.date);
      const list = await legs(`${id.code}${id.number}`, date);
      const leg = pickLeg(list, ctx?.now ?? Date.now());
      const number = leg?.number || `${id.code} ${id.number}`;
      if (!leg) {
        return {
          text: `No flight ${id.code} ${id.number} was found ${date ? `on ${date}` : "around now"}.`,
          summary: _say(slot, "ai.notFound", { number: `${id.code} ${id.number}` }, locale),
        };
      }
      const summary = _say(slot, "ai.summary", { number, status: _statusText(slot, leg, locale), from: leg.dep.code, to: leg.arr.code }, locale);
      const sources = id.code.length === 2
        ? [{ title: `${number} on Flightradar24`, url: `${TRACK_URL}${id.code.toLowerCase()}${id.number}`, snippet: `${leg.dep.code} to ${leg.arr.code}: ${_statusText(slot, leg, "en")}`, name: "Flightradar24" }]
        : [];
      return { text: _text(slot, leg, list, number), summary, sources };
    },
  },
];
