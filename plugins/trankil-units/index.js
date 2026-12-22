import { SLOT_POSITIONS, chip, esc, fold, localize, offerAiTools, queryLocale, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import {
  CATEGORIES,
  FOLDED_ALIASES,
  TEMPERATURE_FORMULAS,
  UNITS,
  convert,
  factor,
  formatFactor,
  formatValue,
  isExact,
  unitOf,
} from "./lib/units.js";

const NS = "trankil-units-slot";
const KIND = "units";
const MAX_QUERY = 80;
const MAX_AMOUNT = 1e15;
const AMBIGUOUS_ALONE = new Set(["in", "to", "go", "mo", "ko", "pt", "st", "kn", "kt", "qt", "gr", "lt", "ms"]);
const FRENCH_UNIT =
  /^(?:pouces?|pieds?|livres?|onces?|verges?|milles?|noeuds?|o|ko|mo|go|to|kio|mio|gio|tio|degres?|tasses?|pintes?|grammes?|kilogrammes?|milligrammes?|cuilleres?\s.*|cuillerees?\s.*|c\.\s?a.*|.*octets?|.*-heure|.*\s(?:par heure|a l'heure|heure|par seconde|metriques?|cubes?|liquides?|terrestres?|marins?|nautiques?|americains?|imperial|imperiaux|britanniques?|us))$/;
const FRENCH_SEP = new Set(["en", "vers"]);
const ACCENTED = /[àâäçéèêëîïôöùûüÿœæ]/i;

const _escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

const UNIT_TOKEN = Object.keys(FOLDED_ALIASES)
  .sort((a, b) => b.length - a.length)
  .map((alias) => _escapeRe(alias).replace(/ /g, "\\s*"))
  .join("|");

const NUM = "(?:[-−]?\\d[\\d\\s.,']*|une?)";
const SEP = "(?<sep>in|to|into|as|en|vers|=|->|→)";
const ART = "(?:une?\\s+|one\\s+|an?\\s+|le\\s+|la\\s+|l'\\s*)?";
const PATTERNS = [
  { re: new RegExp(`^(?:combien\\s+(?:font|fait|vaut|valent|donne|donnent|egale?|ca\\s+fait)\\s+)?(?<num>${NUM})?\\s*(?<from>${UNIT_TOKEN})\\s+${SEP}\\s+(?<to>${UNIT_TOKEN})$`, "u") },
  { re: new RegExp(`^how\\s+many\\s+(?<to>${UNIT_TOKEN})\\s+(?:are\\s+)?(?:in|per)\\s+${ART}(?<num>${NUM})?\\s*(?<from>${UNIT_TOKEN})$`, "u") },
  {
    re: new RegExp(
      `^combien\\s+(?:y\\s+a[\\s-]*t[\\s-]*il\\s+|il\\s+y\\s+a\\s+)?(?:de\\s+|d'\\s*)(?<to>${UNIT_TOKEN})\\s+(?:y\\s+a[\\s-]*t[\\s-]*il\\s+|il\\s+y\\s+a\\s+)?(?:dans|en|pour|font|fait|par|vaut|valent|equivalent\\s+a)\\s+${ART}(?<num>${NUM})?\\s*(?<from>${UNIT_TOKEN})$`,
      "u",
    ),
    fr: true,
  },
  {
    re: new RegExp(`^(?<num>${NUM})?\\s*(?<from>${UNIT_TOKEN})\\s+(?:ca\\s+fait\\s+|c'est\\s+|=\\s*|font\\s+|fait\\s+|egale?\\s+|vaut\\s+|en\\s+)?combien\\s+(?:de\\s+|d'\\s*|en\\s+)(?<to>${UNIT_TOKEN})$`, "u"),
    fr: true,
  },
  { re: new RegExp(`^(?<num>${NUM})?\\s*(?<from>${UNIT_TOKEN})\\s+(?:${SEP}\\s+)?(?<to>${UNIT_TOKEN})$`, "u"), keyed: true },
];

const HEIGHT = new RegExp(
  `^(?<ft>\\d{1,2})\\s*(?:'|’|ft|feet|foot|pieds?)\\s*(?:(?<inch>\\d{1,2}(?:[.,]\\d+)?)\\s*(?:"|''|”|in|inch(?:es)?|pouces?)?)?\\s+(?<sep>in|to|into|en)\\s+(?<to>${UNIT_TOKEN})$`,
  "u",
);

const PREFIX = /^(?:(?<fr>convertir|convertis|convertissez|convertisseur|convertion|transformer|calculer)|convert|conversion|converter)\s+(?:(?:des|de|du|les|la|le)\s+|(?:d|l)'\s*)?/;
const QUESTION = /^(?:comment|quelle\s+est\s+la|quel\s+est\s+le)\s+(?=conv)/;

export const parseAmount = (raw, lang) => {
  if (raw === undefined || raw === null || raw === "") return 1;
  if (/^une?$/i.test(String(raw).trim())) return 1;
  let s = String(raw).replace(/[\s'\u00a0\u202f]/g, "").replace("−", "-");
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot !== -1 && lastComma !== -1) {
    const dec = lastDot > lastComma ? "." : ",";
    s = s.split(dec === "." ? "," : ".").join("").replace(dec, ".");
  } else if (lastComma !== -1) {
    const thousands = /^-?\d{1,3}(,\d{3})+$/.test(s) && !(lang === "fr" && s.indexOf(",") === lastComma);
    s = thousands ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3}){2,}$/.test(s)) {
    s = s.replace(/\./g, "");
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && Math.abs(n) <= MAX_AMOUNT ? n : null;
};

const _isFrench = (raw, { pattern, sep, prefix, rawFrom, rawTo }) =>
  Boolean(pattern.fr || prefix || FRENCH_SEP.has(sep) || /^combien\b/.test(raw) || /^une?\s/.test(raw)) ||
  [rawFrom, rawTo].some((t) => FRENCH_UNIT.test(fold(t)));

export const parseQuery = (query) => {
  const original = String(query || "").trim();
  let q = fold(original).replace(/\s*\?+$/, "");
  const asked = QUESTION.test(q);
  q = q.replace(QUESTION, "");
  const prefix = q.match(PREFIX);
  if (prefix) q = q.slice(prefix[0].length);
  q = q.replace(/^moins\s+(?=\d)/, "-");
  if (!q || q.length > MAX_QUERY) return null;
  const height = q.match(HEIGHT);
  if (height?.groups.inch !== undefined) {
    const to = unitOf(height.groups.to);
    const inches = Number(height.groups.inch.replace(",", "."));
    if (!to || UNITS[to].cat !== "length" || to === "in" || inches >= 12) return null;
    const french = ACCENTED.test(original) || /pied|pouce/.test(q) || height.groups.sep === "en";
    return { amount: Number(height.groups.ft) * 12 + inches, from: "in", to, cat: "length", lang: french ? "fr" : undefined };
  }
  for (const pattern of PATTERNS) {
    if (pattern.keyed && !prefix) continue;
    const m = q.match(pattern.re);
    if (!m) continue;
    const { num, from: rawFrom, to: rawTo, sep } = m.groups;
    const from = unitOf(rawFrom);
    const to = unitOf(rawTo);
    if (!from || !to || from === to || UNITS[from].cat !== UNITS[to].cat) return null;
    if (!num && [rawFrom, rawTo].some((t) => t.length < 2 || AMBIGUOUS_ALONE.has(t))) return null;
    const french = asked || ACCENTED.test(original) || _isFrench(q, { pattern, sep, prefix: prefix?.groups.fr, rawFrom, rawTo });
    const lang = french ? "fr" : undefined;
    const amount = parseAmount(num?.trim(), lang);
    if (amount === null) return null;
    if (amount < 0 && UNITS[from].cat !== "temperature") return null;
    return { amount, from, to, cat: UNITS[from].cat, lang };
  }
  return null;
};

const _rawT = (slot, locale) => (key, vars) => {
  const full = `${NS}.${key}`;
  return typeof slot?.t === "function" ? String(slot.t(full, vars, locale)) : full;
};

const _note = (tr, from, to, locale) => {
  if (UNITS[from].cat === "temperature") {
    return TEMPERATURE_FORMULAS[`${from}>${to}`].replace("{k}", formatValue(273.15, locale));
  }
  const f = factor(from, to);
  const vars = { one: tr(`units.${from}.one`), factor: formatFactor(f, locale), sym: tr(`units.${to}.sym`) };
  return isExact(f) ? tr("noteExact", vars) : tr("noteApprox", vars);
};

const _catalogue = (tr) =>
  Object.fromEntries(
    Object.entries(CATEGORIES).map(([cat, { def, units }]) => [
      cat,
      {
        def,
        units: units.map((id) => [id, tr(`units.${id}.label`), tr(`units.${id}.one`), tr(`units.${id}.sym`), UNITS[id].a, UNITS[id].b]),
        ...(cat === "temperature" ? { formulas: TEMPERATURE_FORMULAS } : {}),
      },
    ]),
  );

const _plain = (n, locale) => new Intl.NumberFormat(locale, { useGrouping: false, maximumFractionDigits: 10 }).format(n);

const _options = (tr, cat, selected) =>
  CATEGORIES[cat].units
    .map((id) => `<option value="${esc(id)}"${id === selected ? " selected" : ""}>${esc(tr(`units.${id}.label`))}</option>`)
    .join("");

export const render = (tr, { amount, from, to, cat }, locale) => {
  const result = convert(amount, from, to);
  if (result === null) return "";
  const chips = Object.keys(CATEGORIES)
    .map((c) => chip(tKey(NS, `categories.${c}`), { on: c === cat, data: { cat: c } }))
    .join("");
  const body = `<div class="tk-wrap tk-unit-cats" role="group" aria-label="${tKey(NS, "category")}">${chips}</div>
<div class="tk-unit-grid">
  <div class="tk-fld">
    <span class="tk-unit-sel"><select class="tk-m tk-unit-from" aria-label="${tKey(NS, "fromUnit")}">${_options(tr, cat, from)}</select></span>
    <input class="tk-unit-in" type="text" inputmode="decimal" autocomplete="off" value="${esc(_plain(amount, locale))}" aria-label="${tKey(NS, "value")}">
  </div>
  <button type="button" class="tk-unit-eq" aria-label="${tKey(NS, "swap")}" title="${tKey(NS, "swap")}">=</button>
  <div class="tk-fld">
    <span class="tk-unit-sel"><select class="tk-m tk-unit-to" aria-label="${tKey(NS, "toUnit")}">${_options(tr, cat, to)}</select></span>
    <output class="tk-unit-out" aria-live="polite">${esc(formatValue(result, locale))}</output>
  </div>
</div>
<p class="tk-m tk-unit-note">${esc(_note(tr, from, to, locale))}</p>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: {
      cat,
      locale,
      units: JSON.stringify(_catalogue(tr)),
      "tpl-exact": tr("noteExact"),
      "tpl-approx": tr("noteApprox"),
    },
    body,
  });
};

export const slot = {
  name: "Trankil · Units",
  description: "Converts length, weight, temperature, speed, data and volume, and keeps converting as you type.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  init() {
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
      return { html: localize(this, render(_rawT(this, locale), parsed, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
