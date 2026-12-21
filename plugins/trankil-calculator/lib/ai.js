import { MAX_LENGTH, evaluate, format, machine, pretty } from "./expr.js";

const NS = "trankil-calculator-slot";

const _say = (slot, key, locale) => {
  const text = slot.t?.(`${NS}.${key}`, {}, locale);
  return typeof text === "string" && text !== `${NS}.${key}` ? text : "";
};

export const toolsFor = (slot) => [
  {
    name: "calculate",
    group: "calc",
    use: "work out maths exactly instead of in your head",
    description:
      "Work out a maths expression exactly: arithmetic, percentages (20% of 150), powers, roots (sqrt), factorials, logarithms (ln, log), trigonometry in degrees (sin(30°)) or radians, and constants pi and e.",
    parameters: {
      type: "object",
      properties: { expression: { type: "string", description: "The expression, like (1450 * 1.2) / 7 or sqrt(2)*pi." } },
      required: ["expression"],
    },
    call: (args) => String(args?.expression ?? "").replace(/\s+/g, " ").trim().slice(0, 120),
    run: async (args, ctx) => {
      const expr = String(args?.expression ?? "").trim().slice(0, MAX_LENGTH);
      const value = expr ? evaluate(expr) : null;
      if (value === null) return { text: `"${expr}" is not an expression the calculator can work out.`, summary: _say(slot, "ai.failed", ctx?.locale) };
      return { text: `${expr} = ${machine(value)}`, summary: `${pretty(expr)} = ${format(value, ctx?.locale)}` };
    },
  },
];
