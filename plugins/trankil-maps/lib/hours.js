const DAY_CODES = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const DAY_MIN = 1440;
const WEEK_MIN = 7 * DAY_MIN;
const MAX_LENGTH = 255;
const RULE_PATTERN = /^((?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)(?:\s*[-,]\s*(?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH))*)?\s*(.*)$/;
const SPAN_PATTERN = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/;

const _dayIndex = (code) => DAY_CODES.indexOf(code);

const _days = (selector) => {
  const out = new Set();
  for (const part of selector.split(",")) {
    if (part === "PH" || part === "SH") continue;
    const [from, to] = part.split("-");
    const a = _dayIndex(from);
    const b = to === undefined ? a : _dayIndex(to);
    if (a < 0 || b < 0) return null;
    for (let d = a; ; d = (d + 1) % 7) {
      out.add(d);
      if (d === b) break;
    }
  }
  return [...out];
};

const _span = (text) => {
  const m = text.trim().match(SPAN_PATTERN);
  if (!m) return null;
  const start = Number(m[1]) * 60 + Number(m[2]);
  let end = Number(m[3]) * 60 + Number(m[4]);
  if (Number(m[2]) > 59 || Number(m[4]) > 59 || start >= DAY_MIN || end > 2 * DAY_MIN) return null;
  if (end <= start) end += DAY_MIN;
  return end - start > DAY_MIN ? null : [start, end];
};

const _rule = (text) => {
  const m = text.match(RULE_PATTERN);
  const selector = (m?.[1] || "").replace(/\s+/g, "");
  const rest = (m?.[2] || "").trim();
  if (!selector && !rest) return null;
  const days = selector ? _days(selector) : ALL_DAYS;
  if (!days) return null;
  if (!rest || /^open$/i.test(rest)) return { days, spans: [[0, DAY_MIN]] };
  if (/^(off|closed)$/i.test(rest)) return { days, spans: [] };
  if (rest === "24/7") return { days: ALL_DAYS, spans: [[0, DAY_MIN]] };
  const spans = rest.split(",").map(_span);
  return spans.every(Boolean) ? { days, spans } : null;
};

export const parseHours = (raw) => {
  const text = String(raw ?? "").trim();
  if (!text || text.length > MAX_LENGTH) return null;
  if (text === "24/7") return { always: true };
  const rules = text
    .replace(/"[^"]*"/g, "")
    .replace(/\|\|/g, ";")
    .replace(/(\d)\s*,\s*(?=(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)\b)/g, "$1;")
    .split(";")
    .map((r) => r.trim())
    .filter(Boolean);
  if (!rules.length) return null;
  const week = Array.from({ length: 7 }, () => null);
  for (const text of rules) {
    const rule = _rule(text);
    if (!rule) return null;
    for (const d of rule.days) week[d] = rule.spans;
  }
  if (week.every((d) => d === null)) return null;
  return { week: week.map((d) => d || []) };
};

const _intervals = (week, day) => {
  const list = [];
  for (let k = -1; k <= 7; k++) {
    for (const [s, e] of week[(((day + k) % 7) + 7) % 7]) list.push([k * DAY_MIN + s, k * DAY_MIN + e]);
  }
  list.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const iv of list) {
    const last = merged[merged.length - 1];
    if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
    else merged.push([...iv]);
  }
  return merged;
};

export const hoursStatus = (schedule, { day, minute }) => {
  if (!schedule) return null;
  if (schedule.always) return { open: true, always: true };
  const intervals = _intervals(schedule.week, day);
  const current = intervals.find(([s, e]) => s <= minute && minute < e);
  if (current) return current[1] - minute >= WEEK_MIN ? { open: true, always: true } : { open: true, at: current[1] - minute };
  const next = intervals.find(([s]) => s > minute);
  return next ? { open: false, at: next[0] - minute } : { open: false };
};
