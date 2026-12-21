import { safeLocale } from "../_kit/kit.js";
import { MODES, meaningfulTokens } from "./parse.js";

const NS = "trankil-trains-slot";
const MAX_STATION = 60;
const SNCF_TZ = "Europe/Paris";

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const text = slot.t?.(full, vars, locale);
  return typeof text === "string" && text !== full ? text : "";
};

const _stationArg = (args) => String(args?.station ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_STATION);

const _modeArg = (args) => (args?.mode === MODES.ARRIVALS ? MODES.ARRIVALS : MODES.DEPARTURES);

const _iso = (ms) => new Date(ms).toISOString().slice(0, 16).replace("T", " ");

const _clock = (ms, locale) =>
  new Intl.DateTimeFormat(safeLocale(locale), { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" }).format(ms);

const _state = (row) => {
  if (row.status === "cancelled") return "cancelled";
  if (row.status === "late") return `${row.delay} min late (expected ${_iso(row.time + row.delay * 60000).slice(11)})`;
  if (row.status === "ontime") return "on time";
  return "timetable only, no real-time data";
};

const _line = (row, mode, today) => {
  const at = _iso(row.time);
  const when = at.slice(0, 10) === today ? at.slice(11) : at;
  const where = `${mode === MODES.ARRIVALS ? "from" : "to"} ${row.place}`;
  return `- ${when} ${[where, row.service, row.platform ? `platform ${row.platform}` : "", _state(row)].filter(Boolean).join(", ")}`;
};

const _text = (station, mode, board, sncf) => {
  const word = mode === MODES.ARRIVALS ? "Arrivals" : "Departures";
  const tz = board.timezone || (sncf ? SNCF_TZ : "");
  const asOf = board.now !== null ? `; board as of ${_iso(board.now)}` : "";
  const head = `${word} at ${station.name} station, from ${sncf ? "SNCF real-time data (Navitia)" : "Navitia"}. Times are local (${tz ? `time zone ${tz}` : "the network's time zone"})${asOf}.`;
  if (!board.rows.length) return `${head}\nNo ${word.toLowerCase()} in the next few hours.`;
  const today = board.now !== null ? _iso(board.now).slice(0, 10) : "";
  return [head, ...board.rows.map((row) => _line(row, mode, today))].join("\n");
};

const _summary = (slot, station, mode, board, locale) => {
  const arrivals = mode === MODES.ARRIVALS;
  const next = board.rows.find((row) => row.status !== "cancelled");
  if (!next) return _say(slot, arrivals ? "ai.noArrivals" : "ai.noDepartures", { station: station.name }, locale);
  return _say(slot, arrivals ? "ai.arrivals" : "ai.departures", { station: station.name, time: _clock(next.time, locale), place: next.place }, locale);
};

export const toolsFor = (slot, { configured, station, board, sncf } = {}) => [
  {
    name: "train_board",
    group: "trains",
    use: "the next train departures or arrivals at a French station, with real-time delays and cancellations",
    description:
      "The next train departures or arrivals at a French railway station from the SNCF API (Navitia), with real-time delays, cancellations and platforms. Times are the station's local time.",
    parameters: {
      type: "object",
      properties: {
        station: { type: "string", description: "The station name, like Lyon Part-Dieu, Paris Gare de Lyon or Bordeaux Saint-Jean." },
        mode: { type: "string", enum: [MODES.DEPARTURES, MODES.ARRIVALS], description: "departures (default) or arrivals." },
      },
      required: ["station"],
    },
    call: (args) => `train_board("${_stationArg(args)}"${_modeArg(args) === MODES.ARRIVALS ? ", arrivals" : ""})`,
    available: () => configured?.() === true,
    run: async (args, ctx) => {
      const locale = ctx?.locale;
      const asked = _stationArg(args);
      const mode = _modeArg(args);
      const found = asked && meaningfulTokens(asked).length ? await station(asked) : null;
      if (!found) return { text: `No station matching "${asked}" was found.`, summary: _say(slot, "ai.notFound", { station: asked }, locale) };
      const rows = await board(found, mode);
      return { text: _text(found, mode, rows, sncf?.() === true), summary: _summary(slot, found, mode, rows, locale) };
    },
  },
];
