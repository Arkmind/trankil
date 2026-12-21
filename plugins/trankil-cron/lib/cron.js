const MONTH_NAMES = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAY_NAMES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export const FIELDS = [
  { key: "minute", min: 0, max: 59 },
  { key: "hour", min: 0, max: 23 },
  { key: "dom", min: 1, max: 31, any: true },
  { key: "month", min: 1, max: 12, names: MONTH_NAMES, base: 1 },
  { key: "dow", min: 0, max: 7, names: DAY_NAMES, base: 0, any: true },
];

export const MACROS = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

const MAX_EXPR_LENGTH = 120;
const MAX_LOOKAHEAD_DAYS = 366 * 8;
const DAY_MS = 24 * 60 * 60 * 1000;
const FIELD_TOKEN = /^[\d*?a-z,\-/]+$/i;

const _int = (raw, field) => {
  const s = String(raw).toLowerCase();
  if (/^\d{1,2}$/.test(s)) return Number(s);
  const i = field.names ? field.names.indexOf(s) : -1;
  return i === -1 ? null : i + field.base;
};

const _term = (part, field) => {
  const [rangeRaw, stepRaw, extra] = part.split("/");
  if (extra !== undefined || rangeRaw === "") return null;
  const step = stepRaw === undefined ? 1 : /^\d{1,2}$/.test(stepRaw) ? Number(stepRaw) : null;
  if (!step) return null;
  if (rangeRaw === "*" || (rangeRaw === "?" && field.any)) {
    return { type: step === 1 ? "all" : "step", from: field.min, to: field.max, step };
  }
  const [a, b, more] = rangeRaw.split("-");
  if (more !== undefined) return null;
  const from = _int(a, field);
  const to = b === undefined ? (stepRaw === undefined ? from : field.max) : _int(b, field);
  if (from === null || to === null || from < field.min || to > field.max || from > to) return null;
  if (b === undefined && stepRaw === undefined) return { type: "value", from, to: from, step: 1 };
  return { type: step === 1 ? "range" : "step", from, to, step };
};

const _values = (terms, field) => {
  const set = new Set();
  for (const t of terms) for (let v = t.from; v <= t.to; v += t.step) set.add(field.key === "dow" && v === 7 ? 0 : v);
  return [...set].sort((x, y) => x - y);
};

const _field = (raw, field) => {
  if (!FIELD_TOKEN.test(raw)) return null;
  const terms = raw.split(",").map((p) => _term(p, field));
  if (!terms.length || terms.some((t) => !t)) return null;
  return {
    raw,
    terms,
    values: _values(terms, field),
    star: terms.length === 1 && terms[0].type === "all",
    starLike: raw.startsWith("*") || raw.startsWith("?"),
  };
};

export const parseCron = (input) => {
  const text = String(input || "").trim().replace(/\s+/g, " ");
  if (!text || text.length > MAX_EXPR_LENGTH) return null;
  const lower = text.toLowerCase();
  const macro = MACROS[lower] ? lower : null;
  const parts = (macro ? MACROS[macro] : text).split(" ");
  if (parts.length !== FIELDS.length) return null;
  const fields = {};
  for (const [i, field] of FIELDS.entries()) {
    const parsed = _field(parts[i], field);
    if (!parsed) return null;
    fields[field.key] = parsed;
  }
  if (fields.minute.raw === "?" || fields.hour.raw === "?") return null;
  return { expr: macro || text, macro, fields };
};

const _dayMatches = (fields, dom, dow) => {
  const domOk = fields.dom.values.includes(dom);
  const dowOk = fields.dow.values.includes(dow);
  if (fields.dom.starLike || fields.dow.starLike) return domOk && dowOk;
  return domOk || dowOk;
};

export const nextRuns = (parsed, from = new Date(), count = 3) => {
  const { fields } = parsed;
  const start = new Date(Math.floor(from.getTime() / 60000) * 60000 + 60000);
  const runs = [];
  let day = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  for (let i = 0; i < MAX_LOOKAHEAD_DAYS && runs.length < count; i++, day += DAY_MS) {
    const d = new Date(day);
    if (!fields.month.values.includes(d.getUTCMonth() + 1) || !_dayMatches(fields, d.getUTCDate(), d.getUTCDay())) continue;
    for (const h of fields.hour.values) {
      for (const m of fields.minute.values) {
        const at = day + (h * 60 + m) * 60000;
        if (at < start.getTime()) continue;
        runs.push(new Date(at));
        if (runs.length === count) return runs;
      }
    }
  }
  return runs;
};
