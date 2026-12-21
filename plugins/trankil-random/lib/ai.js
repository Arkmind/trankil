import { formatNumber } from "../_kit/kit.js";
import { DEFAULTS, MAX_ABS, MAX_COINS, MAX_DICE, MAX_MOD, MAX_SIDES, diceLabel, randomBelow, randomInt, validDice } from "./draw.js";

const NS = "trankil-random-slot";
const NOTATION = /^(\d{1,4})?\s*d\s*(\d{1,6})(?:\s*([+-])\s*(\d{1,6}))?$/i;
const FAIR = "with the server's cryptographic random generator";

const _tr = (slot, locale) => (key, vars = {}) => {
  const full = `${NS}.${key}`;
  const out = slot?.t?.(full, vars, locale);
  return typeof out === "string" && out !== full ? out : "";
};

const _int = (value, fallback) => {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  return Number.isInteger(n) ? n : NaN;
};

const _notation = (args) => String(args?.dice ?? args?.notation ?? "").replace(/\s+/g, "").slice(0, 24);

const _parseDice = (text) => {
  const m = text.match(NOTATION);
  if (!m) return null;
  return { count: m[1] ? Number(m[1]) : 1, sides: Number(m[2]), mod: m[4] ? Number(`${m[3]}${m[4]}`) : 0 };
};

const _n = (value, locale) => formatNumber(value, locale);

const COIN = {
  name: "flip_coin",
  description: `Flip one or more fair coins ${FAIR}. Gives each result (heads or tails) and the totals. At most ${MAX_COINS} coins at once.`,
  parameters: {
    type: "object",
    properties: { count: { type: "integer", minimum: 1, maximum: MAX_COINS, description: "How many coins to flip. Default 1." } },
  },
};

const DICE = {
  name: "roll_dice",
  description: `Roll dice ${FAIR}, in dice notation NdM+K: N dice (1 to ${MAX_DICE}) of M sides (2 to ${MAX_SIDES}) plus an optional modifier K (up to ±${MAX_MOD}). Gives each die and the total.`,
  parameters: {
    type: "object",
    properties: { dice: { type: "string", description: "Dice notation, like d20, 2d6 or 3d8+2." } },
    required: ["dice"],
  },
};

const NUMBER = {
  name: "random_number",
  description: `Draw a whole number at random between min and max, both included, ${FAIR}. Each number has the same chance. Bounds up to ±${MAX_ABS.toLocaleString("en-US")}.`,
  parameters: {
    type: "object",
    properties: {
      min: { type: "integer", description: `Lowest number. Default ${DEFAULTS.number.min}.` },
      max: { type: "integer", description: `Highest number. Default ${DEFAULTS.number.max}.` },
    },
  },
};

export const toolsFor = (slot) => [
  {
    ...COIN,
    group: "random",
    use: "flip a coin (heads or tails) instead of making one up",
    call: (args) => `flip_coin(${Number.isInteger(Number(args?.count)) && Number(args.count) > 1 ? Number(args.count) : ""})`,
    run: async (args, ctx) => {
      const tr = _tr(slot, ctx?.locale);
      const count = _int(args?.count, 1);
      if (!(count >= 1 && count <= MAX_COINS)) {
        return { text: `Cannot flip ${args?.count} coins: the coin flipper does 1 to ${MAX_COINS} coins at once. Nothing was flipped.`, summary: tr("ai.refused") };
      }
      const faces = Array.from({ length: count }, () => (randomBelow(2) === 0 ? "heads" : "tails"));
      const heads = faces.filter((f) => f === "heads").length;
      const tails = count - heads;
      if (count === 1) return { text: `Flipped one coin ${FAIR}: ${faces[0]}.`, summary: tr(faces[0]) };
      return {
        text: `Flipped ${count} coins ${FAIR}: ${faces.join(", ")}. Totals: ${heads} heads, ${tails} tails.`,
        summary: tr("ai.coins", { count: _n(count, ctx?.locale), heads: _n(heads, ctx?.locale), tails: _n(tails, ctx?.locale) }),
      };
    },
  },
  {
    ...DICE,
    group: "random",
    use: "roll dice (d6, 2d6, d20+3) instead of making the numbers up",
    call: (args) => `roll_dice(${_notation(args) || "?"})`,
    run: async (args, ctx) => {
      const tr = _tr(slot, ctx?.locale);
      const asked = _notation(args);
      const spec = _parseDice(asked);
      if (!spec || !validDice(spec.count, spec.sides, spec.mod)) {
        return {
          text: `"${asked}" is not a roll the dice roller does: it takes NdM+K with 1 to ${MAX_DICE} dice, 2 to ${MAX_SIDES} sides and a modifier up to ±${MAX_MOD}, like 2d6 or d20+3. Nothing was rolled.`,
          summary: tr("ai.refused"),
        };
      }
      const { count, sides, mod } = spec;
      const rolls = Array.from({ length: count }, () => 1 + randomBelow(sides));
      const total = rolls.reduce((a, b) => a + b, 0) + mod;
      const label = diceLabel(count, sides, mod);
      const locale = ctx?.locale;
      const sum = (fmt, minus) => `${rolls.map(fmt).join(" + ")}${mod ? ` ${mod > 0 ? "+" : minus} ${fmt(Math.abs(mod))}` : ""}`;
      if (count === 1 && !mod) return { text: `Rolled ${label} ${FAIR}: ${total}.`, summary: `${label} · ${_n(total, locale)}` };
      return {
        text: `Rolled ${label} ${FAIR}: ${sum(String, "-")} = ${total}.`,
        summary: `${label} · ${sum((v) => _n(v, locale), "−")} = ${_n(total, locale)}`,
      };
    },
  },
  {
    ...NUMBER,
    group: "random",
    use: "pick a random number in a range instead of making one up",
    call: (args) => `random_number(${_int(args?.min, DEFAULTS.number.min)}, ${_int(args?.max, DEFAULTS.number.max)})`,
    run: async (args, ctx) => {
      const tr = _tr(slot, ctx?.locale);
      const a = _int(args?.min, DEFAULTS.number.min);
      const b = _int(args?.max, DEFAULTS.number.max);
      const min = Math.min(a, b);
      const max = Math.max(a, b);
      if (!Number.isInteger(min) || !Number.isInteger(max) || min === max || Math.abs(min) > MAX_ABS || Math.abs(max) > MAX_ABS) {
        return {
          text: `Cannot draw between ${args?.min ?? DEFAULTS.number.min} and ${args?.max ?? DEFAULTS.number.max}: give two different whole numbers within ±${MAX_ABS}. Nothing was drawn.`,
          summary: tr("ai.refused"),
        };
      }
      const value = randomInt(min, max);
      const locale = ctx?.locale;
      return {
        text: `Drew ${value} at random between ${min} and ${max} (both included) ${FAIR}.`,
        summary: tr("ai.number", { value: _n(value, locale), min: _n(min, locale), max: _n(max, locale) }),
      };
    },
  },
];
