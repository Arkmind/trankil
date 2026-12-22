import { dateText, offsetMinutes, resolvePlace, timeText, utcLabel } from "./zones.js";

const NS = "trankil-clock-slot";
const MAX_PLACE = 80;

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const text = slot.t?.(full, vars, locale);
  return typeof text === "string" && text !== full ? text : "";
};

const _text = (raw) => String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_PLACE);

const _quote = (raw) => JSON.stringify(_text(raw));

const _label = (place) => (place.country ? `${place.name}, ${place.country}` : place.name);

const _english = (place, now) =>
  `Now in ${_label(place)} (${place.tz}, ${utcLabel(place.tz, now)}): ${new Intl.DateTimeFormat("en-GB", { timeZone: place.tz, dateStyle: "full", timeStyle: "short" }).format(now)}.`;

const _span = (minutes) => {
  const h = Math.floor(Math.abs(minutes) / 60);
  const m = Math.abs(minutes) % 60;
  return [h ? `${h} hour${h === 1 ? "" : "s"}` : "", m ? `${m} minutes` : ""].filter(Boolean).join(" ");
};

const _unit = (value, unit, locale) => new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "long" }).format(value);

const _hours = (minutes, locale) => {
  const h = Math.floor(Math.abs(minutes) / 60);
  const m = Math.abs(minutes) % 60;
  return [h ? _unit(h, "hour", locale) : "", m ? _unit(m, "minute", locale) : ""].filter(Boolean).join(" ");
};

const _gap = (target, other, now) => {
  const diff = offsetMinutes(target.tz, now) - offsetMinutes(other.tz, now);
  if (!diff) return { diff, text: `${target.name} and ${other.name} have the same time.` };
  return { diff, text: `${target.name} is ${_span(diff)} ${diff > 0 ? "ahead of" : "behind"} ${other.name}.` };
};

const _relative = (slot, diff, other, locale) => {
  const key = !diff ? "ai.same" : diff > 0 ? "ai.ahead" : "ai.behind";
  return _say(slot, key, { d: _hours(diff, locale), other: other.name }, locale);
};

export const toolsFor = (slot) => [
  {
    name: "current_time",
    group: "clock",
    use: "the current time and date in a city, country or time zone, and the time difference with another one",
    description:
      "The current date, weekday and time in a city, a country or an IANA time zone, with its UTC offset. Give `compare` to also get the time there and the difference between the two places.",
    parameters: {
      type: "object",
      properties: {
        place: { type: "string", description: "A city, a country or an IANA time zone, like Tokyo, Brazil or America/New_York." },
        compare: { type: "string", description: "Optional: another place to compare with, like Paris." },
      },
      required: ["place"],
    },
    call: (args) => `time(${_quote(args?.place)}${_text(args?.compare) ? `, vs: ${_quote(args.compare)}` : ""})`,
    run: async (args, ctx) => {
      const locale = ctx?.locale || "en-US";
      const asked = _text(args?.place);
      const other = _text(args?.compare);
      if (!asked) return { text: "Call current_time with a place: a city, a country or an IANA time zone." };
      const [target, versus] = await Promise.all([resolvePlace(null, asked, locale), other ? resolvePlace(null, other, locale) : null]);
      const missing = !target ? asked : other && !versus ? other : "";
      if (missing) {
        return {
          text: `No time zone found for "${missing}". Use a city, a country or an IANA time zone such as Europe/Paris.`,
          summary: _say(slot, "ai.notFound", { place: missing }, locale),
        };
      }
      const now = new Date(Number.isFinite(ctx?.now) ? ctx.now : Date.now());
      const here = _say(slot, "ai.time", { time: timeText(target.tz, now, locale), place: target.name, date: dateText(target.tz, now, locale) }, locale);
      if (!versus) return { text: _english(target, now), summary: here };
      const gap = _gap(target, versus, now);
      return {
        text: [_english(target, now), _english(versus, now), gap.text].join("\n"),
        summary: [here, _relative(slot, gap.diff, versus, locale)].filter(Boolean).join(" · "),
      };
    },
  },
];
