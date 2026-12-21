import { CATEGORIES, TEMPERATURE_FORMULAS, UNITS, convert, factor, formatValue, isExact, unitOf } from "./units.js";

const NS = "trankil-units-slot";
const MAX_AMOUNT = 1e15;
const MAX_TOKEN = 40;

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const text = slot.t?.(full, vars, locale);
  return typeof text === "string" && text !== full ? text : "";
};

const _token = (raw) => String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TOKEN);

const _unit = (raw) => {
  const token = _token(raw);
  return UNITS[token.toLowerCase()] ? token.toLowerCase() : unitOf(token);
};

const _sym = (slot, id, locale) => _say(slot, `units.${id}.sym`, {}, locale) || id;

const _machine = (n) => String(Number(n.toPrecision(12)));

const KNOWN = Object.entries(CATEGORIES)
  .map(([cat, { units }]) => `${cat}: ${units.join(", ")}`)
  .join("; ");

const _how = (slot, from, to) => {
  if (UNITS[from].cat === "temperature") return TEMPERATURE_FORMULAS[`${from}>${to}`].replace("{k}", "273.15");
  const f = factor(from, to);
  return `1 ${_sym(slot, from, "en")} ${isExact(f) ? "=" : "≈"} ${_machine(f)} ${_sym(slot, to, "en")}${isExact(f) ? " exactly" : ""}`;
};

export const toolsFor = (slot) => [
  {
    name: "convert_units",
    group: "convert",
    use: "convert a length, weight, temperature, speed, data size or volume exactly",
    description:
      "Convert a value between units of the same kind: length (mm, cm, m, km, in, ft, yd, mi, nmi), weight (mg, g, kg, t, oz, lb, st, short ton), temperature (°C, °F, K), speed (km/h, mph, m/s, knots, ft/s), data (bit, B, kB, MB, GB, TB, KiB, MiB, GiB, Mbit…) and volume (ml, cl, l, m3, tsp, tbsp, fl oz, cup, pint, quart, US and imperial gallons). Not for currencies.",
    parameters: {
      type: "object",
      properties: {
        value: { type: "number", description: "The value to convert." },
        from: { type: "string", description: "The unit to convert from, a symbol or a name: mi, kg, °F, km/h, GB, cup…" },
        to: { type: "string", description: "The unit to convert to." },
      },
      required: ["value", "from", "to"],
    },
    call: (args) => `units(${_token(args?.value) || "?"}, "${_token(args?.from)}", "${_token(args?.to)}")`,
    run: async (args, ctx) => {
      const locale = ctx?.locale;
      const failed = _say(slot, "ai.failed", {}, locale);
      const value = Number(args?.value);
      const from = _unit(args?.from);
      const to = _unit(args?.to);
      if (!Number.isFinite(value) || Math.abs(value) > MAX_AMOUNT) return { text: `"${_token(args?.value)}" is not a value the converter can use.`, summary: failed };
      const unknown = [[from, args?.from], [to, args?.to]].find(([id]) => !id);
      if (unknown) return { text: `"${_token(unknown[1])}" is not a unit the converter knows. It knows ${KNOWN}.`, summary: failed };
      if (UNITS[from].cat !== UNITS[to].cat) return { text: `${from} (${UNITS[from].cat}) cannot be converted to ${to} (${UNITS[to].cat}).`, summary: failed };
      const result = convert(value, from, to);
      if (result === null) return { text: `${value} ${from} cannot be converted to ${to}.`, summary: failed };
      return {
        text: `${_machine(value)} ${_sym(slot, from, "en")} = ${_machine(result)} ${_sym(slot, to, "en")} (${_how(slot, from, to)}).`,
        summary: `${formatValue(value, locale)} ${_sym(slot, from, locale)} = ${formatValue(result, locale)} ${_sym(slot, to, locale)}`,
      };
    },
  },
];
