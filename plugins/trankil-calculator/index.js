import { readFile } from "node:fs/promises";
import { SLOT_POSITIONS, esc, fold, localize, offerAiTools, queryLocale, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { MAX_LENGTH, format, isCalculation, outcome, pretty } from "./lib/expr.js";
import { fromWords } from "./lib/words.js";

const NS = "trankil-calculator-slot";
const KIND = "calculator";
const LIB_URL = new URL("./lib/expr.js", import.meta.url);

const PREFIX = /^(?:calc(?:ulate)?|compute|eval(?:uate)?|what(?:'?s|\s+is)|how\s+much\s+is)\s*:?\s+/;
const FRENCH_PREFIX =
  /^(?:calcul(?:e|er|ez)?(?:\s*-?\s*moi)?(?:\s+de)?|calculatrice|calculette|combien\s+(?:font|fait|vaut|valent|donne(?:nt)?|egale?|ca\s+fait|fait-il|font-ils)|ca\s+fait\s+combien|c'est\s+combien|que\s+vaut|que\s+font|quel(?:le)?\s+est(?:\s+le\s+resultat\s+de)?|resultat(?:\s+de)?)\s*:?\s+(?:(?:le|la|les)\s+|l'\s*)?/;
const FRENCH_SUFFIX = /(?:\s*=\s*(?:combien|quoi)|\s+(?:egale?|ca\s+fait|ca\s+donne|font|fait|c'est|donne)(?:\s+(?:combien|quoi))?|\s+combien)$/;
const OPEN_ONLY = /^(?:calc|calculator|online\s+calculator|calculator\s+online|scientific\s+calculator)$/;
const OPEN_ONLY_FR = /^(?:(?:une|la|ma)\s+)?(?:calculatrice|calculette)(?:\s+(?:en\s+ligne|scientifique|gratuite|simple))?$/;
const NOT_MATH = [
  /^\d{1,4}([-/.])\d{1,2}\1\d{1,4}$/,
  /^\d+(?:-\d+){2,}$/,
  /^\d{3}-\d{4}$/,
  /^(?:9\/11|24\/7|50\/50|20\/20|4\/20|7\/11|1\/1)$/,
];
const YEAR_RANGE = /^((?:1[0-9]|20)\d{2})(?:-|\s*–\s*)((?:1[0-9]|20)\d{2})$/;
const DECIMAL_COMMA = /(?<![\d,])\d+,(?:\d{1,2}|\d{4,})(?![\d,])|(?<![\d,])0,\d+/;

const SCI_KEYS = [
  ["√", "√(", "sqrt"],
  ["π", "π", "pi"],
  ["sin", "sin(", "sin"],
  ["cos", "cos(", "cos"],
  ["ln", "ln(", "ln"],
  ["xʸ", "^", "pow"],
];

const MAIN_KEYS = [
  ["C", "", "clear", "clear"],
  ["(", "(", "open"],
  [")", ")", "close"],
  ["÷", "÷", "divide", "op"],
  ["7", "7"],
  ["8", "8"],
  ["9", "9"],
  ["×", "×", "multiply", "op"],
  ["4", "4"],
  ["5", "5"],
  ["6", "6"],
  ["−", "−", "minus", "op"],
  ["1", "1"],
  ["2", "2"],
  ["3", "3"],
  ["+", "+", "plus", "op"],
  ["0", "0"],
  [".", ".", "point"],
  ["⌫", "", "back", "back"],
  ["=", "", "equals", "eq"],
];

const _isYearRange = (text) => {
  const m = YEAR_RANGE.exec(text);
  return Boolean(m) && Number(m[1]) < Number(m[2]);
};

const _notMath = (text) => _isYearRange(text) || NOT_MATH.some((re) => re.test(text));

const _pointDecimal = (locale) => {
  try {
    return new Intl.NumberFormat(locale).format(1.5).includes(".");
  } catch {
    return true;
  }
};

export const parseQuery = (query) => {
  const raw = String(query || "").trim();
  if (!raw || raw.length > MAX_LENGTH) return null;
  const q = fold(raw.replace(/²/g, "^2").replace(/³/g, "^3"));
  if (OPEN_ONLY.test(q)) return { expr: "" };
  if (OPEN_ONLY_FR.test(q)) return { expr: "", lang: "fr" };
  const lead = FRENCH_PREFIX.exec(q);
  const stripped = lead ? q.slice(lead[0].length) : q.replace(PREFIX, "");
  const body = stripped.replace(/\s*[=?]+\s*$/, "");
  const tail = FRENCH_SUFFIX.test(body);
  const asked = Boolean(lead) || stripped !== q || tail || /[=?]\s*$/.test(q);
  const { text, french } = fromWords(body.replace(FRENCH_SUFFIX, "").replace(/\s*[=?]+\s*$/, ""));
  if (!text || (!asked && _notMath(text)) || !isCalculation(text)) return null;
  return lead || tail || french ? { expr: text, lang: "fr" } : { expr: text };
};

const _keyLabel = (name) => (name ? ` aria-label="${tKey(NS, `keys.${name}`)}"` : "");

const _sciKeys = () =>
  SCI_KEYS.map(
    ([label, insert, name]) =>
      `<button type="button" class="tk-calc-sci" data-insert="${esc(insert)}"${_keyLabel(name)}>${esc(label)}</button>`,
  ).join("");

const _mainKeys = () =>
  MAIN_KEYS.map(([label, insert, name, role]) => {
    const act = role && role !== "op" ? ` data-act="${role}"` : ` data-insert="${esc(insert)}"`;
    const cls = role ? ` tk-calc-${role}` : "";
    return `<button type="button" class="tk-calc-key${cls}"${act}${_keyLabel(name)}>${esc(label)}</button>`;
  }).join("");

export const render = ({ expr }, locale) => {
  const { value } = expr ? outcome(expr) : {};
  const result = value === undefined ? "0" : format(value, locale);
  const body = `<div class="tk-calc-screen">
  <input class="tk-calc-expr tk-mono" type="text" value="${esc(expr ? pretty(expr) : "")}" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="${tKey(NS, "expression")}">
  <output class="tk-calc-result" aria-live="polite">${esc(result)}</output>
</div>
<div class="tk-calc-sci-grid">${_sciKeys()}</div>
<div class="tk-calc-grid">${_mainKeys()}</div>`;
  return widget({ kind: KIND, label: tKey(NS, "label"), body, data: { locale, error: tKey(NS, "error") } });
};

let _libSource = null;

const _lib = async () => (_libSource ??= await readFile(LIB_URL, "utf-8"));

export const slot = {
  name: "Trankil · Calculator",
  description: "Answers arithmetic and scientific expressions, with a keypad that keeps calculating in your browser.",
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
    const lang = parsed.lang ?? (DECIMAL_COMMA.test(parsed.expr) && _pointDecimal(context?.locale) ? "fr" : undefined);
    const locale = queryLocale(lang, context?.locale);
    try {
      return { html: localize(this, render(parsed, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export const routes = [
  {
    method: "get",
    path: "/expr.js",
    handler: async () => {
      try {
        return new Response(await _lib(), {
          headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "public, max-age=3600" },
        });
      } catch (err) {
        console.debug(`[${NS}] ${err?.message || err}`);
        return new Response("", { status: 500 });
      }
    },
  },
];

export default { slot, routes };
