import { safeLocale } from "../_kit/kit.js";
import { countryCode } from "./countries.js";
import { MAX_YEAR, MIN_YEAR } from "./parse.js";

const NS = "trankil-holidays-slot";
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_ARG = 60;

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const text = slot.t?.(full, vars, locale);
  return typeof text === "string" && text !== full ? text : "";
};

const _countryArg = (args) => String(args?.country ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_ARG);

const _yearArg = (args) => {
  if (args?.year === undefined || args?.year === null || args?.year === "") return null;
  const year = Number(args.year);
  return Number.isInteger(year) ? year : NaN;
};

const _ms = (iso) => Date.parse(`${iso}T12:00:00Z`);

const _iso = (ms) => new Date(ms).toISOString().slice(0, 10);

const _weekday = (iso) => new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(_ms(iso));

const _day = (iso, locale) => new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(_ms(iso));

const _region = (code, locale) => {
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
};

const _named = (h) => (h.localName && h.localName !== h.name ? `${h.name} (${h.localName})` : h.name);

const _text = (country, year, list, bridges, next, today) => {
  const national = list.filter((h) => h.global);
  const regional = list.filter((h) => !h.global);
  const lines = [`Public holidays in ${_region(country, "en")} (${country}) for ${year}, from Nager.Date. Dates are calendar days in the country.`];
  if (national.length) lines.push(...national.map((h) => `- ${h.date} ${_weekday(h.date)}: ${_named(h)}${h.working ? "" : " (not a day off)"}`));
  else lines.push("No nationwide public holidays are listed for this year.");
  if (regional.length) lines.push(`Regional holidays, only in some regions: ${regional.map((h) => `${h.date} ${_named(h)}`).join("; ")}.`);
  if (bridges.length) lines.push(`Bridge days worth taking off: ${bridges.map((d) => `${d} ${_weekday(d)}`).join(", ")}.`);
  if (next) {
    const days = Math.round((_ms(next.date) - _ms(today)) / DAY_MS);
    lines.push(`Next public holiday from today (${today}, UTC): ${_named(next)} on ${next.date} ${_weekday(next.date)}, ${days === 0 ? "today" : `in ${days} day${days === 1 ? "" : "s"}`}.`);
  }
  return lines.join("\n");
};

export const toolsFor = (slot, { holidays, defaultCountry, nameOf, bridgeDays } = {}) => [
  {
    name: "public_holidays",
    group: "holidays",
    use: "a country's public holidays for a year, the next one and bridge days",
    description:
      "Public holidays of a country for a year, from Nager.Date: dates, English and local names, regional holidays, bridge days next to Tuesday or Thursday holidays, and the next holiday from today. Leave country empty for this instance's default country, year empty for this year (or next year once this year's are over).",
    parameters: {
      type: "object",
      properties: {
        country: { type: "string", description: "The country name or ISO code: France, FR, Germany, United States." },
        year: { type: "integer", description: `The year, ${MIN_YEAR} to ${MAX_YEAR}.` },
      },
    },
    call: (args) => {
      const year = _yearArg(args);
      const parts = [`"${_countryArg(args)}"`, ...(Number.isInteger(year) ? [String(year)] : [])];
      return `public_holidays(${parts.join(", ")})`;
    },
    run: async (args, ctx) => {
      const locale = safeLocale(ctx?.locale);
      const asked = _countryArg(args);
      const country = asked ? countryCode(asked) : defaultCountry(locale);
      if (!country) {
        return asked
          ? { text: `"${asked}" is not a country Nager.Date covers.`, summary: _say(slot, "ai.noCountry", { country: asked }, locale) }
          : { text: "No country was given and none could be guessed: ask which country.", summary: _say(slot, "ai.askCountry", {}, locale) };
      }
      const wanted = _yearArg(args);
      const now = Number.isFinite(ctx?.now) ? ctx.now : Date.now();
      const today = _iso(now);
      const thisYear = new Date(now).getUTCFullYear();
      if (wanted !== null && !(wanted >= MIN_YEAR && wanted <= MAX_YEAR)) {
        return { text: `Nager.Date covers ${MIN_YEAR} to ${MAX_YEAR} only.`, summary: _say(slot, "ai.badYear", { year: String(args?.year).slice(0, 8) }, locale) };
      }
      let year = wanted ?? thisYear;
      let list = await holidays(country, year);
      if (wanted === null && year < MAX_YEAR && !list.some((h) => h.global && h.date >= today)) {
        year += 1;
        list = await holidays(country, year);
      }
      const next = list.find((h) => h.global && h.date >= today) || null;
      const name = _region(country, locale);
      const summary = next
        ? _say(slot, "ai.next", { country: name, name: nameOf(next, country, locale), day: _day(next.date, locale) }, locale)
        : _say(slot, "ai.count", { country: name, year, n: list.filter((h) => h.global).length }, locale);
      return {
        text: _text(country, year, list, bridgeDays(list), next, today),
        summary,
        sources: [{ title: `Public holidays in ${_region(country, "en")}, ${year}`, url: `https://date.nager.at/PublicHoliday/Country/${country}/${year}`, snippet: `${list.filter((h) => h.global).length} public holidays in ${year}`, name: "Nager.Date" }],
      };
    },
  },
];
