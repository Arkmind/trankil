import { SLOT_POSITIONS, esc, fetchJson, fold, localize, makeT, queryLocale, source, tKey, widget } from "./_kit/kit.js";
import { AMBIGUOUS, ELEMENTS, EXTRA_NAMES, WIKI_TITLES, position } from "./lib/elements.js";
import { USER_AGENT, fetchSummary, lead, sentences } from "./lib/wiki.js";

const NS = "trankil-element-slot";
const KIND = "element";
const TABLE_URL = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/JSON";
const ELEMENT_URL = "https://pubchem.ncbi.nlm.nih.gov/element/";
const PTABLE_URL = "https://pubchem.ncbi.nlm.nih.gov/ptable/";
const TABLE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SUMMARY_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const KELVIN = 273.15;
const MAX_DESCRIPTION = 220;
const MAX_LEAD = 300;

const BLOCKS = {
  "Noble gas": "nobleGas",
  "Alkali metal": "alkali",
  "Alkaline earth metal": "alkalineEarth",
  "Transition metal": "transition",
  "Post-transition metal": "postTransition",
  Metalloid: "metalloid",
  Nonmetal: "nonmetal",
  Halogen: "halogen",
  Lanthanide: "lanthanide",
  Actinide: "actinide",
};

const STATES = {
  gas: "gas",
  liquid: "liquid",
  solid: "solid",
  "expected to be a gas": "expectedGas",
  "expected to be a solid": "expectedSolid",
  "expected to be a liquid": "expectedLiquid",
};

const _norm = (s) => fold(s).replace(/[’`´]/g, "'");

const _escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const BY_NAME = new Map([
  ...ELEMENTS.flatMap((el) => [[_norm(el.en), el.z], [_norm(el.fr), el.z]]),
  ...Object.entries(EXTRA_NAMES),
]);
const BY_SYMBOL = new Map(ELEMENTS.map((el) => [el.symbol.toLowerCase(), el.z]));
const FRENCH_ONLY = new Set(ELEMENTS.filter((el) => _norm(el.fr) !== _norm(el.en) && !EXTRA_NAMES[_norm(el.fr)]).map((el) => _norm(el.fr)));
const ENGLISH_ONLY = new Set(ELEMENTS.filter((el) => _norm(el.fr) !== _norm(el.en)).map((el) => _norm(el.en)));
const FRENCH_ACCENTED = new Map(
  ELEMENTS.filter((el) => _norm(el.fr) === _norm(el.en) && el.fr.toLowerCase() !== _norm(el.fr)).map((el) => [_norm(el.fr), el.fr.toLowerCase()]),
);

const NAME = [...BY_NAME.keys()].sort((a, b) => b.length - a.length).map(_escapeRe).join("|");
const TOKEN = `(?:${NAME}|[a-z]{1,2}|\\d{1,3})`;
const PROPS = [
  "atomic number", "atomic mass", "atomic weight", "boiling point", "melting point", "density",
  "electron configuration", "electronic configuration", "chemical symbol", "symbol", "properties", "facts",
  "electronegativity", "numero atomique", "nombre atomique", "masse atomique", "masse molaire", "poids atomique",
  "point d'ebullition", "temperature d'ebullition", "point de fusion", "temperature de fusion", "densite",
  "masse volumique", "configuration electronique", "symbole chimique", "symbole", "proprietes", "caracteristiques",
  "electronegativite",
].map(_escapeRe).join("|");
const DE = "(?:du\\s+|de\\s+la\\s+|de\\s+l(?:'\\s*|\\s+)|des\\s+|de\\s+|d'\\s*|of\\s+(?:the\\s+)?)?";
const ASK = "(?:(?:quel(?:le)?\\s+est|c'est\\s+quoi|what\\s+is|what's)\\s+)?(?:(?:the|le|la|l')\\s*)?";
const ART = "(?:(?:the|le|la|l')\\s*)?";
const TABLE = "(?:tableau\\s+periodique(?:\\s+des\\s+elements)?|tableau\\s+de\\s+mendeleiev|classification\\s+periodique|periodic\\s+table)";
const ENGLISH_WORDS = /(?:^|\s)(?:atomic|number|mass|weight|boiling|melting|density|symbol|properties|electron|electrons|chemical|chemistry|atom|which|what|what's|the|of|has|periodic)(?=$|\s)/;
const FRENCH_WORDS = /(?:^|[\s'])(?:chimique|numero|nombre|masse|poids|temperature|densite|volumique|molaire|configuration|electronique|symbole|proprietes|caracteristiques|electronegativite|tableau|periodique|mendeleiev|classification|chimie|atome|quel|quelle|est|quoi|du|de|des|d|le|la|l|a)(?=$|[\s'])/;

const QUALIFIED = [
  new RegExp(`^(?:the\\s+|l'\\s*)?(?:chemical\\s+)?elements?\\s+(?:chimique\\s+)?(?:number\\s+|numero\\s+|n°\\s*|no\\.?\\s*)?(?<t>${TOKEN})$`),
  new RegExp(`^(?<t>${TOKEN})\\s+\\(?(?:chemical\\s+)?element(?:\\s+chimique)?\\)?$`),
  new RegExp(`^(?:quel(?:le)?\\s+est\\s+l'\\s*element\\s+(?:de\\s+|du\\s+)?|quel\\s+element\\s+a\\s+(?:le\\s+|un\\s+)?|which\\s+element\\s+has\\s+(?:the\\s+|an\\s+)?|(?:l'\\s*)?element\\s+(?:de\\s+|du\\s+)?)?(?:atomic\\s+number|numero\\s+atomique|nombre\\s+atomique)\\s+(?:de\\s+)?(?<t>\\d{1,3})$`),
  new RegExp(`^${ASK}(?:${PROPS})\\s+${DE}(?<t>${NAME})$`),
  new RegExp(`^${ART}(?<t>${NAME})\\s+(?:${PROPS})$`),
  new RegExp(`^${ART}(?<t>${NAME})\\s+(?:(?:dans|in)\\s+(?:le\\s+|la\\s+|the\\s+)?)?${TABLE}$`),
  new RegExp(`^${TABLE}\\s+${DE}(?<t>${NAME})$`),
  new RegExp(`^${ART}(?<t>${NAME})\\s+(?:chimie|chemistry|atome|atom)$`),
  new RegExp(`^(?:un\\s+|l'\\s*)?(?:atome|atom)\\s+(?:du\\s+|de\\s+l'\\s*|d'\\s*|de\\s+|of\\s+)(?<t>${NAME})$`),
];
const BARE = new RegExp(`^(?:the\\s+|l'\\s*|le\\s+|la\\s+)?(?<t>${NAME})$`);

const _resolve = (token) => {
  if (/^\d+$/.test(token)) {
    const z = Number(token);
    return z >= 1 && z <= ELEMENTS.length ? z : null;
  }
  return BY_NAME.get(token) ?? BY_SYMBOL.get(token) ?? null;
};

const _lang = (raw, q, token) => {
  const rest = ` ${q.replace(token, " ")} `.replace(/\s+/g, " ");
  const lower = String(raw).normalize("NFC").toLowerCase();
  if (FRENCH_WORDS.test(rest) || FRENCH_ONLY.has(token) || /élément/.test(lower)) return "fr";
  if (FRENCH_ACCENTED.has(token) && lower.includes(FRENCH_ACCENTED.get(token))) return "fr";
  return ENGLISH_WORDS.test(rest) || ENGLISH_ONLY.has(token) ? "en" : undefined;
};

export const parseQuery = (query) => {
  const q = _norm(query);
  if (!q || q.length > 60) return null;
  for (const re of QUALIFIED) {
    const m = q.match(re);
    if (!m) continue;
    const z = _resolve(m.groups.t);
    if (z) return { z, lang: _lang(query, q, m.groups.t) };
  }
  const bare = q.match(BARE);
  if (bare && !AMBIGUOUS.has(bare.groups.t)) {
    const z = BY_NAME.get(bare.groups.t);
    if (z) return { z, lang: _lang(query, q, bare.groups.t) };
  }
  return null;
};

let _tableCache = null;
let _summaryCache = null;

const _cell = (columns, cells, name) => {
  const i = columns.indexOf(name);
  return i === -1 ? "" : String(cells[i] ?? "").trim();
};

const _loadTable = async (context) => {
  const cached = await _tableCache?.get("table");
  if (cached) return cached;
  const data = await fetchJson(context, TABLE_URL, { headers: { "User-Agent": USER_AGENT } });
  const columns = data?.Table?.Columns?.Column;
  const rows = data?.Table?.Row;
  if (!Array.isArray(columns) || !Array.isArray(rows) || !rows.length) throw new Error("Unexpected PubChem table");
  const table = {};
  for (const row of rows) {
    const cells = row?.Cell || [];
    const z = Number(_cell(columns, cells, "AtomicNumber"));
    if (!Number.isInteger(z)) continue;
    table[z] = {
      mass: _cell(columns, cells, "AtomicWeight") || _cell(columns, cells, "AtomicMass"),
      state: _cell(columns, cells, "StandardState"),
      melt: _cell(columns, cells, "MeltingPoint"),
      boil: _cell(columns, cells, "BoilingPoint"),
      block: _cell(columns, cells, "GroupBlock"),
      year: _cell(columns, cells, "YearDiscovered"),
    };
  }
  await _tableCache?.set("table", table);
  return table;
};

const _afterSymbol = (extract, symbol) => {
  const end = new RegExp(`(?:^|[\\s(])${symbol}\\)?\\.\\s+(?=[\\p{Lu}\\p{N}"“«(])`, "u").exec(extract.slice(0, MAX_LEAD));
  if (end) return extract.slice(end.index + end[0].length);
  const list = sentences(extract);
  return list.length > 1 && list[0].includes(symbol) ? list.slice(1).join(" ") : "";
};

const _description = async (context, lang, el) => {
  const key = `${lang}:${el.z}`;
  const cached = await _summaryCache?.get(key);
  if (cached) return cached.text;
  let text = "";
  try {
    const title = WIKI_TITLES[lang]?.[el.z] || (lang === "fr" ? el.fr : el.en);
    const summary = await fetchSummary(context, lang, title);
    const rest = _afterSymbol(String(summary?.extract ?? ""), el.symbol);
    if (rest) text = lead(rest, { count: 2, max: MAX_DESCRIPTION });
  } catch (err) {
    console.debug(`[${NS}] summary: ${err?.message || err}`);
    return "";
  }
  await _summaryCache?.set(key, { text });
  return text;
};

const _num = (value, locale, opts) => {
  const n = Number(value);
  return value !== "" && Number.isFinite(n) ? new Intl.NumberFormat(locale, opts).format(n).replace(/^-/, "\u2212") : "";
};

const _celsius = (kelvin, locale) => {
  const text = _num(kelvin === "" ? "" : Number(kelvin) - KELVIN, locale, { maximumFractionDigits: 1 });
  return text ? `${text} °C` : "";
};

const _raw = (slot, locale) => (key, vars) =>
  typeof slot?.t === "function" ? slot.t(`${NS}.${key}`, vars, locale) : key;

const _fact = (label, value) =>
  value ? `<div class="tk-panel"><div class="tk-m">${label}</div><div class="tk-el-v">${esc(value)}</div></div>` : "";

const _year = (raw, value) => {
  if (/^\d{3,4}$/.test(value)) return value;
  return value.toLowerCase() === "ancient" ? raw("ancient") : "";
};

const _render = (slot, el, row, description, locale) => {
  const tr = makeT(slot, NS);
  const raw = _raw(slot, locale);
  const name = locale.startsWith("fr") ? el.fr : el.en;
  const { period, group } = position(el.z);
  const blockKey = BLOCKS[row.block];
  const category = blockKey ? raw(`blocks.${blockKey}`) : row.block;
  const sub = group ? tr("position", { category, period, group }, locale) : tr("positionF", { category, period }, locale);
  const stateKey = STATES[row.state.toLowerCase()];
  const facts = [
    _fact(tKey(NS, "boiling"), _celsius(row.boil, locale)),
    _fact(tKey(NS, "state"), stateKey ? raw(`states.${stateKey}`) : ""),
    _fact(tKey(NS, "melting"), _celsius(row.melt, locale)),
    _fact(tKey(NS, "discovered"), _year(raw, row.year)),
  ].join("");
  const body = `<div class="tk-row tk-el-head">
  <a class="tk-el-tile" href="${esc(`${ELEMENT_URL}${el.z}`)}" target="_blank" rel="noopener noreferrer" aria-label="${tr("tileLabel", { name }, locale)}">
    <span class="tk-el-z">${el.z}</span>
    <span class="tk-el-sym">${esc(el.symbol)}</span>
    <span class="tk-el-mass">${esc(_num(row.mass, locale, { maximumSignificantDigits: 5 }))}</span>
  </a>
  <div class="tk-el-text"><h2 class="tk-h">${esc(name)}</h2><p class="tk-m tk-el-sub">${sub}</p>${description ? `<p class="tk-p tk-el-desc">${esc(description)}</p>` : ""}</div>
</div>
${facts ? `<div class="tk-el-facts">${facts}</div>` : ""}`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: { z: el.z },
    body,
    src: source({
      names: description ? ["PubChem", tKey(NS, "wikipedia")] : ["PubChem"],
      action: tKey(NS, "table"),
      href: PTABLE_URL,
    }),
  });
};

export const slot = {
  name: "Trankil · Elements",
  description: "Chemical element facts from PubChem: atomic number, mass, group, boiling and melting points.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  init(ctx) {
    const folder = ctx.pluginId || "trankil-element";
    _tableCache = ctx.useCache?.(`ext:${folder}:table`, TABLE_TTL_MS) ?? null;
    _summaryCache = ctx.useCache?.(`ext:${folder}:summary`, SUMMARY_TTL_MS) ?? null;
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    const el = ELEMENTS[parsed.z - 1];
    try {
      const table = await _loadTable(context);
      const row = table[el.z];
      if (!row) return { html: "" };
      const description = await _description(context, locale.startsWith("fr") ? "fr" : "en", el);
      return { html: localize(this, _render(this, el, row, description, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
