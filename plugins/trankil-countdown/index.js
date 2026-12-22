import { SLOT_POSITIONS, esc, fold, json, localize, makeT, queryLocale, tKey, widget } from "./_kit/kit.js";
import { EVENTS, EVENT_NAMES, daysBetween, inRange, isoDay, lastOccurrence, localDay, nextOccurrence, parseDate, validDate } from "./lib/dates.js";

const NS = "trankil-countdown-slot";
const KIND = "countdown";
const HOUR_MS = 60 * 60 * 1000;
const MAX_SEGMENTS = 12;
const MAX_TITLE = 80;
const MIN_YEAR = 1900;
const MAX_YEAR = 2200;
const TITLE_PATTERN = /^[\p{L}\p{N}\p{Zs}'’.,!?&():-]+$/u;

const HOW_MANY_FR = "(?:il\\s+(?:reste|y\\s+a)\\s+)?(?:combien|nombre|nb)\\s+(?:de\\s+|d')?(?:jours?|dodos|nuits|semaines|temps|heures)";
const LEFT_FR = "(?:\\s+(?:reste-t-il|reste\\s+t\\s+il|il\\s+reste|restent|restants?|reste|encore|en\\s+tout))?";
const UNTIL_FR = "(?:jusqu'(?:aux|au|a)|jusqu\\s+(?:au|a)|d'ici(?:\\s+(?:au|a|la))?)";
const TO_FR = `(?:avant|${UNTIL_FR}|pour|entre\\s+(?:aujourd'hui|maintenant|ce\\s+jour)\\s+et)`;
const IN_HOW_MANY_FR = "dans\\s+combien\\s+(?:de\\s+)?(?:jours|temps|dodos|semaines)";
const COUNTDOWN_FR = "(?:compte\\s+a\\s+rebours|decompte)";
const WHEN_FR = "(?:c'est\\s+quand|quand\\s+(?:est|tombe|sera|c'est|a\\s+lieu|arrive)|quand\\s+est-ce\\s+que?\\s+(?:c'est|tombe|arrive)?|quelle\\s+(?:est\\s+la\\s+)?date\\s+(?:de\\s+la|de\\s+l'|de|du|des|d')|date\\s+(?:de\\s+la|de\\s+l'|de|du|des|d')|quel\\s+jour\\s+(?:est|tombe|sera|c'est))";

// [pattern, direction, language]: "until" counts to the next occurrence, "since" back to the last one, "event" only
// accepts a named event (so "date de naissance" or "c'est quand la rentrée" stay unanswered).
const PATTERNS = [
  [/^(?:how many (?:more )?days (?:are )?(?:left )?(?:until|till|til|to|before)|days (?:left )?(?:until|till|til|to|before)|countdown (?:to|until|till)|how long (?:is it )?(?:until|till|til|to|before)|time (?:left )?(?:until|till|til))\s+(.+)$/, "until", ""],
  [/^(?:how many days (?:has it been )?since|days since|how long (?:has it been )?since)\s+(.+)$/, "since", ""],
  [/^(?:when is|what day is|when does)\s+(.+?)(?:\s+(?:fall|start|this year))?$/, "event", ""],
  [new RegExp(`^${HOW_MANY_FR}${LEFT_FR}\\s+${TO_FR}\\s+(.+)$`), "until", "fr"],
  [new RegExp(`^${HOW_MANY_FR}\\s+(?:depuis|se\\s+sont\\s+ecoules\\s+depuis)\\s+(.+)$`), "since", "fr"],
  [/^(?:il\s+y\s+a\s+combien\s+de\s+jours|ca\s+fait\s+combien\s+de\s+jours)\s+(?:depuis\s+)?(.+)$/, "since", "fr"],
  [/^jours?\s+(?:ecoules\s+)?depuis\s+(.+)$/, "since", "fr"],
  [new RegExp(`^${IN_HOW_MANY_FR}(?:\\s+(?:est|sera|c'est|tombe|arrive|on\\s+est|on\\s+sera|sommes-nous|aura\\s+lieu))?\\s+(.+)$`), "until", "fr"],
  [new RegExp(`^(.+?)\\s+(?:c'est\\s+|est\\s+|tombe\\s+|arrive\\s+)?${IN_HOW_MANY_FR}$`), "until", "fr"],
  [new RegExp(`^(?:jours?|j)\\s+(?:restants?\\s+)?(?:avant|${UNTIL_FR})\\s+(.+)$`), "until", "fr"],
  [new RegExp(`^${COUNTDOWN_FR}(?:\\s+(?:avant|${UNTIL_FR}|pour|de|du))?\\s+(.+)$`), "until", "fr"],
  [new RegExp(`^${WHEN_FR}\\s*(.+)$`), "event", "fr"],
];

const SUFFIXES = [
  [/^(.+?)\s+(?:countdown|date|when)$/, ""],
  [new RegExp(`^(.+?)\\s+(?:${COUNTDOWN_FR}|c'est\\s+quand|tombe\\s+quand|quand|tombe\\s+quel\\s+jour|c'est\\s+quel\\s+jour|quel\\s+jour|date)$`), "fr"],
];

const FRENCH_TARGET = /\b(?:noel|paques|nouvel|nouvelle|jour\s+de\s+l'an|reveillon|saint|sainte|fete|toussaint|chandeleur|epiphanie|pentecote|cendres|vendredi|lundi|jeudi|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|janv|fevr|avr|juil|1er|assomption|victoire|annee|printemps|ete|automne|hiver|solstice|equinoxe)\b/;

const WITH_YEAR = /^\D+\s\d{4}$/;

let _apiBase = "/api/plugin/trankil-countdown";

const _normalize = (value) => fold(value).replace(/\s*[?!.]+$/g, "").trim();

const _clean = (target) =>
  target
    .replace(/^(?:the next |the |this |next |le prochain |la prochaine |le |la |les |l'|ce |cette )/, "")
    .replace(/^premier\s+/, "1 ")
    .replace(/\s+(?:prochain|prochaine|this year|cette annee|cette annee-ci)$/, "")
    .trim();

const _event = (text, today, since) => {
  const id = EVENT_NAMES[text];
  if (id) return { id, date: (since ? lastOccurrence : nextOccurrence)(EVENTS[id], today), explicit: false };
  const withYear = text.match(/^(.+?)\s+(\d{4})$/);
  const yearId = withYear && EVENT_NAMES[_clean(withYear[1])];
  if (!yearId) return null;
  const y = Number(withYear[2]);
  const [m, d] = EVENTS[yearId](y);
  return validDate(y, m, d) && inRange(y, today) ? { id: yearId, date: { y, m, d }, explicit: true } : null;
};

const _target = (raw, today, direction, lang = "") => {
  const text = _clean(raw);
  if (!text) return null;
  const since = direction === "since";
  const event = _event(text, today, since);
  if (event) return event.date ? event : null;
  if (direction === "event" && !/\d/.test(text)) return null;
  const parsed = parseDate(text, lang);
  if (!parsed) return null;
  if (parsed.explicit) return inRange(parsed.y, today) ? { id: null, date: parsed, explicit: true } : null;
  const date = (since ? lastOccurrence : nextOccurrence)(() => [parsed.m, parsed.d], today);
  return date ? { id: null, date, explicit: false } : null;
};

const _lang = (lang, target) => lang || (FRENCH_TARGET.test(target) ? "fr" : "");

export const parseQuery = (query, now = new Date()) => {
  const q = _normalize(query);
  if (!q || q.length > 90) return null;
  const today = localDay(now);
  for (const [pattern, direction, lang] of PATTERNS) {
    const match = q.match(pattern);
    if (!match) continue;
    const found = _target(match[1].trim(), today, direction, lang);
    if (found) return { ...found, lang };
  }
  for (const [pattern, lang] of SUFFIXES) {
    const match = q.match(pattern);
    const found = match && _target(match[1].trim(), today, "event");
    if (found?.id) return { ...found, lang: _lang(lang, match[1]) };
  }
  const dated = WITH_YEAR.test(q) && _event(_clean(q), today, false);
  return dated?.date ? { ...dated, lang: _lang("", q) } : null;
};

const _raw = (slot, key, locale) => {
  const full = `${NS}.${key}`;
  return typeof slot?.t === "function" ? String(slot.t(full, undefined, locale)) : full;
};

const _fmtDate = ({ y, m, d }, locale) =>
  new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .formatToParts(Date.UTC(y, m - 1, d))
    .map(({ type, value }) => (type === "day" && value === "1" && /^fr\b/i.test(locale) ? "1er" : value))
    .join("");

export const segments = (days) => {
  const n = Math.min(Math.max(Math.abs(days), 1), MAX_SEGMENTS);
  if (n === 1) return ["day"];
  const ends = days > 0 ? ["now", "day"] : ["day", "now"];
  return [ends[0], ...Array(n - 2).fill(""), ends[1]];
};

const _bar = (days) =>
  `<div class="tk-cd-bar" aria-hidden="true">${segments(days)
    .map((s) => (s ? `<span class="tk-cd-${s}"></span>` : "<span></span>"))
    .join("")}</div>`;

const _label = (tr, days, locale) => {
  if (days === 0) return tr("today", {}, locale);
  if (days > 0) return days === 1 ? tr("dayToGo", {}, locale) : tr("daysToGo", {}, locale);
  return days === -1 ? tr("dayAgo", {}, locale) : tr("daysAgo", {}, locale);
};

export const render = (tr, { name, title, date }, locale, now, apiBase) => {
  const days = daysBetween(localDay(now), date);
  const midnight = new Date(date.y, date.m - 1, date.d).getTime();
  const hours = Math.floor(Math.abs(midnight - now.getTime()) / HOUR_MS);
  const nf = new Intl.NumberFormat(locale);
  const iso = isoDay(date);
  const ics = `${apiBase}/ics?date=${iso}&title=${encodeURIComponent(title)}`;
  const hoursText = hours === 1 ? tr("hour", { n: nf.format(hours) }, locale) : tr("hours", { n: nf.format(hours) }, locale);
  const body = `<div class="tk-row tk-cd-head">
  <p class="tk-big tk-cd-num"${days === 0 ? " hidden" : ""}>${esc(nf.format(Math.abs(days)))}</p>
  <div><div class="tk-cd-label" data-one="${tr("dayToGo", {}, locale)}" data-many="${tr("daysToGo", {}, locale)}" data-today="${tr("today", {}, locale)}" data-ago-one="${tr("dayAgo", {}, locale)}" data-ago-many="${tr("daysAgo", {}, locale)}">${_label(tr, days, locale)}</div><p class="tk-m">${esc(_fmtDate(date, locale))}</p></div>
</div>
${_bar(days)}
<p class="tk-m tk-cd-more"><span class="tk-cd-hours" data-one="${tr("hour", { n: "{n}" }, locale)}" data-many="${tr("hours", { n: "{n}" }, locale)}"${days === 0 ? " hidden" : ""}>${hoursText} </span><a href="${esc(ics)}" download>${tKey(NS, "calendar")}</a> · <button type="button" class="tk-cd-share" data-title="${esc(title)}" data-copied="${tr("copied", {}, locale)}">${tKey(NS, "share")}</button></p>`;
  return widget({
    kind: KIND,
    label: tr("aria", { event: name }, locale),
    data: { target: iso, locale },
    body,
  });
};

const _ics = (date, title, stamp) => {
  const [y, m, d] = date.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  const end = next.toISOString().slice(0, 10).replace(/-/g, "");
  const summary = title.replace(/\\/g, "\\\\").replace(/[,;]/g, (c) => `\\${c}`);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Trankil//Countdown//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${date.replace(/-/g, "")}-${encodeURIComponent(title).slice(0, 40).replace(/%/g, "")}@trankil`,
    `DTSTAMP:${stamp.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
    `DTSTART;VALUE=DATE:${date.replace(/-/g, "")}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${summary}`,
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
};

export const slot = {
  name: "Trankil · Countdown",
  description: "Counts the days left until a holiday or a date.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  init(ctx) {
    if (typeof ctx?.apiBase === "string" && ctx.apiBase) _apiBase = ctx.apiBase;
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    try {
      const now = new Date();
      const parsed = parseQuery(query, now);
      if (!parsed) return { html: "" };
      const locale = queryLocale(parsed.lang, context?.locale);
      const name = parsed.id ? _raw(this, `events.${parsed.id}`, locale) : _fmtDate(parsed.date, locale);
      const title = parsed.id ? name : _raw(this, "defaultTitle", locale);
      return { html: localize(this, render(makeT(this, NS), { name, title, date: parsed.date }, locale, now, _apiBase), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export const routes = [
  {
    method: "get",
    path: "/ics",
    handler: async (req) => {
      const params = new URL(req.url).searchParams;
      const date = String(params.get("date") || "");
      const title = String(params.get("title") || "").trim() || "Countdown";
      const match = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const [y, m, d] = match ? match.slice(1).map(Number) : [];
      if (!match || !validDate(y, m, d) || y < MIN_YEAR || y > MAX_YEAR || title.length > MAX_TITLE || !TITLE_PATTERN.test(title)) {
        return json({ ok: false, error: "bad-request" }, 400);
      }
      return new Response(_ics(date, title, new Date()), {
        status: 200,
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Content-Disposition": `attachment; filename="countdown-${date}.ics"`,
          "Cache-Control": "no-store",
        },
      });
    },
  },
];

export default { slot, routes };
