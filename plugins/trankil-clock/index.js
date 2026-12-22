import { SLOT_POSITIONS, esc, localize, makeT, offerAiTools, queryLocale, safeUrl, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { acceptable, bare, dateText, initZones, known, normalize, offsetMinutes, resolvePlace, stripArticle, timeText, utcLabel } from "./lib/zones.js";

export { normalize, offsetMinutes, resolvePlace, utcLabel };

const NS = "trankil-clock-slot";
const KIND = "clock";
const MAX_REF_NAMES = 6;
const MAX_REFS = 3;
const VISIBLE_REFS = 2;
const DEFAULT_CITIES = "New York, London, Tokyo";
const IANA_URL = "https://www.iana.org/time-zones";
const OPEN_METEO_URL = "https://open-meteo.com/";

const NOW = "(?:\\s+(?:actuelle|locale|exacte|local|current|now|right\\s+now))*";
const WHAT_TIME_FR = `(?:quelle\\s+heure\\s+(?:est[- ]il|est\\s+t\\s+il|il\\s+est|fait-il)|il\\s+est\\s+quelle\\s+heure|quelle\\s+heure|(?:l'|l\\s)?heure\\s+qu'il\\s+est|(?:l'|l\\s)?heure)${NOW}`;
const WHAT_TIME_EN = `(?:what(?:'s| is) the (?:local |current )?time|what time is it|(?:current|local) time|the time|time(?: now)?)${NOW}`;
const ZONE_FR = "(?:(?:le\\s+|quel\\s+)?fuseaux?\\s+horaires?|(?:le\\s+)?decalage\\s+horaire|(?:la\\s+)?difference\\s+d'heure)";
const ZONE_EN = "(?:time\\s*zone|time\\s+difference)";

// [pattern, how the place may be found, language]: "loose" accepts any acceptable place (geocoded if unknown),
// "known" only places from the built-in lists, so "heure de pointe" or "heure d'été" never match.
const PATTERNS = [
  [new RegExp(`^${WHAT_TIME_EN}\\s+(?:in|at|for)\\s+(?<place>.+)$`), "loose", "en"],
  [new RegExp(`^${WHAT_TIME_FR}\\s+(?:a|au|aux|en|sur)\\s+(?<place>.+)$`), "loose", "fr"],
  [new RegExp(`^${WHAT_TIME_FR}\\s+(?:de|du|des|d'|pour)\\s*(?<place>.+)$`), "known", "fr"],
  [new RegExp(`^${WHAT_TIME_FR}\\s+(?<place>.+)$`), "known", "fr"],
  [new RegExp(`^${ZONE_FR}\\s+(?:(?:de|du|des|a|au|aux|en|pour|avec|sur)\\s+|d')?(?<place>.+)$`), "loose", "fr"],
  [new RegExp(`^${ZONE_EN}(?:\\s+(?:in|of|for|with|at))?\\s+(?<place>.+)$`), "loose", "en"],
  [/^(?<place>.+?)\s+(?:local\s+|current\s+)?(?:time(?:\s*zone)?|time\s+difference)(?:\s+now)?$/, "known", "en"],
  [/^(?<place>.+?)\s+(?:heure|fuseau\s+horaire|decalage\s+horaire)(?:\s+(?:actuelle|locale|exacte))?$/, "known", "fr"],
];

let _refNames = DEFAULT_CITIES;

const _knownPlace = (raw) => {
  const place = raw.trim();
  if (known(stripArticle(place)) || known(bare(place))) return place;
  const words = place.replace(/^(?:entre|between)\s+/, "").split(" ");
  for (let i = 1; i < words.length; i++) {
    const [a, b] = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    if (known(bare(a)) && known(bare(b))) return bare(b);
  }
  return "";
};

export const parseQuery = (query) => {
  const q = normalize(query).replace(/\s+(?:right now|now|maintenant|en ce moment|actuellement)$/, "");
  if (!q || q.length > 90) return null;
  for (const [pattern, mode, lang] of PATTERNS) {
    const raw = q.match(pattern)?.groups?.place?.trim();
    if (!raw) continue;
    const hit = _knownPlace(raw);
    if (hit) return { place: hit, lang };
    if (mode === "loose" && acceptable(raw) && !/\s(?:et|and)\s/.test(raw)) return { place: raw, lang };
  }
  return null;
};

const _link = (href, label) => {
  const url = safeUrl(href);
  return url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>` : label;
};

const _footer = (geocoded) => {
  const names = [_link(IANA_URL, tKey(NS, "sources.iana")), geocoded ? _link(OPEN_METEO_URL, "Open-Meteo") : ""];
  return `<div class="tk-src"><span>${names.filter(Boolean).join(" · ")}</span></div>`;
};

const _refPanel = (ref, now, locale, hidden) =>
  `<div class="tk-panel tk-clock-ref" data-tz="${esc(ref.tz)}"${hidden ? " hidden" : ""}><div class="tk-m">${esc(ref.name)}</div><div class="tk-clock-t" data-tz="${esc(ref.tz)}" data-clock="time">${esc(timeText(ref.tz, now, locale))}</div></div>`;

export const render = (tr, target, refs, locale, now) => {
  const place = target.country ? `${target.name}, ${target.country}` : target.name;
  const panels = refs.map((ref, i) => _refPanel(ref, now, locale, i >= VISIBLE_REFS)).join("");
  const body = `<div>
  <p class="tk-m">${tr("zone", { place, offset: utcLabel(target.tz, now) }, locale)}</p>
  <p class="tk-big tk-clock-main" data-tz="${esc(target.tz)}" data-clock="time">${esc(timeText(target.tz, now, locale))}</p>
  <p class="tk-m"><span data-tz="${esc(target.tz)}" data-clock="date">${esc(dateText(target.tz, now, locale))}</span><span class="tk-clock-rel" hidden data-ahead="${tr("ahead", { d: "{d}" }, locale)}" data-behind="${tr("behind", { d: "{d}" }, locale)}" data-same="${tr("same", {}, locale)}"></span></p>
</div>
<div class="tk-clock-grid">${panels}<div class="tk-panel tk-on tk-clock-you" hidden><div class="tk-clock-you-label">${tKey(NS, "you")}</div><div class="tk-clock-t" data-clock="you"></div></div></div>
<p class="tk-m tk-clock-call" hidden data-tpl="${tr("call", { from: "{from}", to: "{to}" }, locale)}" data-none="${tr("noCall", {}, locale)}"></p>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: { tz: target.tz, locale },
    body,
    src: _footer(Boolean(target.geocoded || refs.some((r) => r.geocoded))),
  });
};

const _refs = async (context, target, locale, now) => {
  const names = _refNames
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_REF_NAMES);
  const found = await Promise.all(names.map((name) => resolvePlace(context, name, locale).catch(() => null)));
  const seen = new Set([offsetMinutes(target.tz, now)]);
  const out = [];
  for (const ref of found) {
    if (!ref || out.length === MAX_REFS) continue;
    const off = offsetMinutes(ref.tz, now);
    if (seen.has(off)) continue;
    seen.add(off);
    out.push(ref);
  }
  return out;
};

export const slot = {
  name: "Trankil · World clock",
  description: "Shows the time in a city or time zone, compared with yours.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  settingsSchema: [
    {
      key: "cities",
      label: "Reference cities",
      type: "text",
      default: DEFAULT_CITIES,
      placeholder: DEFAULT_CITIES,
      description:
        "Comma-separated cities or IANA zones shown under the clock. The first two that differ from the searched place and from the visitor's own zone are shown.",
    },
  ],

  configure(settings) {
    const raw = typeof settings?.cities === "string" ? settings.cities.trim() : "";
    _refNames = raw || DEFAULT_CITIES;
  },

  init(ctx) {
    initZones(ctx);
    offerAiTools(slot, { tools: toolsFor(slot) });
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      const target = await resolvePlace(context, parsed.place, locale);
      if (!target) return { html: "" };
      const now = new Date();
      const refs = await _refs(context, target, locale, now);
      return { html: localize(this, render(makeT(this, NS), target, refs, locale, now), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
