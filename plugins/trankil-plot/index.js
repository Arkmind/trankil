import { SLOT_POSITIONS, fold, json, localize, makeT, queryLocale, tKey, widget } from "./_kit/kit.js";
import { compile } from "./lib/expr.js";
import { HEIGHT, WIDTH, fmt, rangeText, renderInner, validRange } from "./lib/plot.js";

const NS = "trankil-plot-slot";
const KIND = "plot";
const DEFAULT_RANGE = [-10, 10];
const MAX_QUERY = 200;
const LIB_FILES = { "/plot.js": "lib/plot.js", "/expr.js": "lib/expr.js" };

const VERB =
  /^(?:(?:plot|graph|grapher|draw)|(?<fr>graphe|graphique|tracer|tracez|trace|traces|dessiner|dessine|dessinez|courbe(?:\s+representative)?|representation\s+graphique|representer|represente|afficher|affiche|visualiser|visualise))(?:\s*-?\s*moi)?\s+/;
const LEADS = [
  /^(?:the|a)\s+/,
  /^(?<fr>la|le|les|une|un)\s+|^(?<fre>l)'\s*/,
  /^(?:graph|function|curve|plot)\s+/,
  /^(?<fr>graphe|graphique|fonction|courbe(?:\s+representative)?|representation\s+graphique|trace)\s+/,
  /^of\s+/,
  /^(?<fr>de|du)\s+|^(?<fre>d)'\s*/,
];
const EQUATION = /^(?:y|f\s*\(\s*x\s*\))\s*=\s*(.+)$/iu;
const RANGES = [
  /^(.*?)\s*,?\s+(?:(?:for|pour|with|avec)\s+)?x\s*(?:∈|in|dans|=)\s*[[\]]\s*(.+?)\s*[,;]\s*(.+?)\s*[[\]]$/iu,
  /^(.*?)\s*,?\s+(?:(?:for|pour)\s+)?x\s*=\s*(.+?)\s*(?:\.\.|…)\s*(.+?)$/iu,
  /^(.*?)\s*,?\s+(?:(?:for|pour)\s+)?(?:x\s+)?(?:allant\s+)?(?:from|de|between|entre)\s+(.+?)\s+(?:to|à|a|and|et|jusqu['’]à)\s+(.+?)$/iu,
  /^(.*?)\s+(?:on|sur|over)\s+(?:l['’]\s*intervalle\s+|the\s+interval\s+)?[[\]]\s*(.+?)\s*[,;]\s*(.+?)\s*[[\]]$/iu,
  /^(.*?)\s*[[\]]\s*(.+?)\s*[,;]\s*(.+?)\s*[[\]]$/u,
];
const LONE_WORD = /^(?:a?sin|a?cos|a?tan|arc(?:sin|cos|tan)|sinh|cosh|tanh|sqrt|cbrt|exp|ln|log|abs)?x$/i;
const FRENCH_RANGE = /\s(?:pour|dans|entre|de|à|allant|sur|jusqu['’]à)\s|intervalle/iu;
const FRENCH_MATH = [
  [/\bracine\s+carree\b|\bracine\b/g, " sqrt "],
  [/\bracine\s+cubique\b/g, " cbrt "],
  [/\bcosinus\b/g, " cos "],
  [/\bsinus\b/g, " sin "],
  [/\btangente\b/g, " tan "],
  [/\bexponentielle\b/g, " exp "],
  [/\blogarithme\s+(?:neperien|naturel)\b/g, " ln "],
  [/\blogarithme(?:\s+decimal)?\b/g, " log "],
  [/\bvaleur\s+absolue\b/g, " abs "],
  [/\s+au\s+carre\b/g, "^2"],
  [/\s+au\s+cube\b/g, "^3"],
  [/\b(?:a\s+la\s+)?puissance\b/g, "^"],
  [/\bfois\b/g, "*"],
  [/\b(?:divise|divisee)\s+par\b|\bsur\b/g, "/"],
  [/\bplus\b/g, "+"],
  [/\bmoins\b/g, "-"],
  [/\b(sqrt|cbrt|cos|sin|tan|exp|ln|log|abs)\s+(?:de|du|d')\s*/g, "$1 "],
];

const _french = (source) => {
  const folded = fold(source.replace(/²/g, "^2").replace(/³/g, "^3"));
  const out = FRENCH_MATH.reduce((s, [re, to]) => s.replace(re, to), folded).replace(/\s+/g, " ").trim();
  return out === folded ? null : out;
};

const _constant = (source) => {
  try {
    const c = compile(source);
    if (c.usesX) return NaN;
    const v = c.fn(0);
    return Number.isFinite(v) ? v : NaN;
  } catch {
    return NaN;
  }
};

const _split = (rest) => {
  for (const pattern of RANGES) {
    const m = rest.match(pattern);
    if (!m) continue;
    const from = _constant(m[2]);
    const to = _constant(m[3]);
    if (Number.isFinite(from) && Number.isFinite(to)) return { source: m[1], from, to };
  }
  return { source: rest, from: DEFAULT_RANGE[0], to: DEFAULT_RANGE[1] };
};

const _lead = (raw) => {
  const words = raw.split(" ");
  const folded = fold(raw);
  if (folded.split(" ").length !== words.length) return null;
  const verb = folded.match(VERB);
  if (!verb) return null;
  let rest = folded.slice(verb[0].length);
  let french = Boolean(verb.groups.fr);
  for (let i = 0; i < 6; i++) {
    const hit = LEADS.map((re) => rest.match(re)).find(Boolean);
    if (!hit) break;
    rest = rest.slice(hit[0].length);
    french = french || Boolean(hit.groups?.fr || hit.groups?.fre);
  }
  const head = folded.slice(0, folded.length - rest.length);
  const consumed = head.split(" ").length - 1;
  const partial = head.slice(head.lastIndexOf(" ") + 1);
  const body = [words[consumed]?.slice(partial.length), ...words.slice(consumed + 1)].filter(Boolean).join(" ");
  return { body, french };
};

export const parseQuery = (query) => {
  const q = String(query || "").trim().replace(/\s+/g, " ");
  if (!q || q.length > MAX_QUERY) return null;
  const lead = _lead(q);
  const body = lead ? lead.body : q.match(EQUATION) ? q : null;
  if (!body) return null;
  const { source, from, to } = _split(body);
  const raw = source.replace(EQUATION, "$1").trim();
  const translated = _french(raw);
  const expr = translated ?? raw;
  const lang = lead?.french || translated || (source !== body && FRENCH_RANGE.test(body.slice(source.length))) ? "fr" : undefined;
  if (!expr || !validRange(from, to) || (/^[\p{L}]+$/u.test(expr) && !LONE_WORD.test(expr))) return null;
  try {
    const compiled = compile(expr);
    if (!compiled.usesX) return null;
    return { expr, text: compiled.text, from, to, lang };
  } catch {
    return null;
  }
};

const _render = (tr, parsed, locale) => {
  const comma = new Intl.NumberFormat(locale).format(1.5).includes(",");
  const inner = renderInner(parsed.text, parsed.from, parsed.to, comma);
  if (!inner) return "";
  const label = tr("aria", { expr: parsed.expr, from: fmt(parsed.from, comma), to: fmt(parsed.to, comma) }, locale);
  const template = tr("aria", { expr: parsed.expr, from: "{from}", to: "{to}" }, locale);
  const body = `<svg class="tk-plot" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${label}" data-aria-tpl="${template}" tabindex="0">${inner}</svg>
<div class="tk-row tk-plot-foot"><span class="tk-mono tk-plot-range">${rangeText(parsed.from, parsed.to, comma)}</span><span class="tk-m">${tKey(NS, "hint")}</span></div>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    body,
    data: { expr: parsed.text, from: parsed.from, to: parsed.to, decimal: comma ? "," : "." },
  });
};

let _readFile = null;
const _sources = new Map();

const _libRoute = (path, file) => ({
  method: "get",
  path,
  handler: async () => {
    try {
      if (!_sources.has(file)) _sources.set(file, _readFile ? await _readFile(file) : "");
      const code = _sources.get(file);
      if (!code) return json({ ok: false, error: "unavailable" }, 404);
      return new Response(code, {
        headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "public, max-age=3600" },
      });
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return json({ ok: false, error: "unavailable" }, 404);
    }
  },
});

export const slot = {
  name: "Trankil · Plot",
  description: "Graphs a function of x, with pan and zoom.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  init(ctx) {
    _readFile = typeof ctx?.readFile === "function" ? ctx.readFile : null;
    _sources.clear();
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      return { html: localize(this, _render(makeT(this, NS), parsed, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export const routes = Object.entries(LIB_FILES).map(([path, file]) => _libRoute(path, file));

export default { slot, routes };
