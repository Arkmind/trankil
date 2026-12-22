import { SLOT_POSITIONS, esc, fold, link, localize, makeT, queryLocale, tKey, widget } from "./_kit/kit.js";
import { NAMED, contrast, flatten, hueOf, nearestName, parseColor, shades, toHex, toHsl } from "./lib/color.js";
import { frenchColor, frenchNameFor } from "./lib/french.js";

const NS = "trankil-color-slot";
const KIND = "color";
const NAMES_URL = "https://github.com/meodai/color-name-list";
const EXACT_DELTA = 2.3;
const WHITE = { r: 255, g: 255, b: 255 };
const BLACK = { r: 0, g: 0, b: 0 };

const HASH_HEX = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const BARE_HEX = /^#?([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNCTIONAL = /^(?:rgba?|hsla?)\s*\(.*\)$/i;
const RGB_WORDS = /^rgb\s+(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})$/i;
const HSL_WORDS = /^hsl\s+(\d{1,3})(?:°|deg)?[\s,]+(\d{1,3})%?[\s,]+(\d{1,3})%?$/i;
const ZERO_X = /^0x([0-9a-f]{6}|[0-9a-f]{8})$/i;
const NAME = /^[a-z][a-z' -]{1,30}$/;
const ASK = /^(?:(?<fr>c'est\s+quoi|quel(?:le)?\s+est|donne(?:\s*-?\s*moi)?|trouver?)|what(?:'s|\s+is))\s+(?:(?:la|le|the)\s+|l'\s*)?/;
const VERB = /^(?:(?:(?<fr>convertir|convertis|conversion|convertisseur|traduire|traduis)|convert|conversion)\s+(?:(?:la|le|une|un|the|a)\s+)?(?:(?<frc>couleur)\s+|colou?r\s+)?|(?:hexa?|rgba?|hsla?)\s+(?:to|(?<frt>en|vers))\s+(?:hexa?|rgba?|hsla?)\s+)/;
const TARGET = /\s+(?:(?<fr>en|vers)|in|to|into|as)\s+(?:code\s+)?(?:hex(?:a(?:decimal)?)?|rgba?|hsla?|css)(?:\s+code)?$/;
const LEAD = /^(?:(?<fr>code\s+couleur|code\s+hex(?:a(?:decimal)?)?|code\s+rgb|couleur)|colou?r(?:\s+code)?|hex(?:a)?|hexadecimal|rgb\s+code)(?:\s*:\s*|\s+|(?=#))(?:(?<frd>(?:de\s+la|du|de|des)\s+(?:couleur\s+)?|d'\s*)|of\s+(?:the\s+)?(?:colou?r\s+)?)?/;
const TAIL = /\s+(?:(?<fr>en\s+code\s+couleur|code\s+couleur|couleur|en\s+hexa?)|colou?r(?:\s+code)?|hex(?:a)?(?:\s+code)?)$/;
const WORDS = new Set([
  "ace", "add", "bad", "bed", "bee", "cab", "dab", "dad", "ebb", "fab", "fad", "fed", "fee",
  "abbe", "babe", "bade", "bead", "beef", "cafe", "dace", "dead", "deaf", "deed", "face", "fade", "feed",
  "accede", "beaded", "bedded", "beefed", "dabbed", "decade", "deface", "efface", "facade",
]);

const VERDICTS = {
  aaa: (tr, locale) => tr("verdict.aaa", {}, locale),
  aa: (tr, locale) => tr("verdict.aa", {}, locale),
  large: (tr, locale) => tr("verdict.large", {}, locale),
  none: (tr, locale) => tr("verdict.none", {}, locale),
};

const _verdict = (ratio) => (ratio >= 7 ? "aaa" : ratio >= 4.5 ? "aa" : ratio >= 3 ? "large" : "none");

const _hex = (value) => {
  const h = value.toLowerCase();
  if (WORDS.has(h)) return null;
  if ((h.length === 4 || h.length === 8) && /^\d+$/.test(h)) return null;
  return parseColor(h);
};

const _strip = (text, re) => {
  const m = text.match(re);
  return m ? { text: text.slice(0, m.index) + text.slice(m.index + m[0].length), m } : { text, m: null };
};

export const parseQuery = (query) => {
  const raw = String(query || "").trim();
  if (!raw || raw.length > 64) return null;
  const hash = raw.match(HASH_HEX) || raw.match(ZERO_X);
  if (hash) {
    const color = _hex(hash[1]);
    return color && { ...color, lang: undefined };
  }
  let q = fold(raw);
  let keyed = false;
  let french = false;
  for (const re of [ASK, VERB, TARGET, LEAD, TAIL]) {
    const { text, m } = _strip(q, re);
    if (!m) continue;
    q = text.trim();
    keyed = keyed || re !== ASK;
    french = french || Boolean(m.groups?.fr || m.groups?.frc || m.groups?.frd || m.groups?.frt);
  }
  const lang = french ? "fr" : undefined;
  if (!q) return null;
  const withLang = (color, extra = {}) => (color ? { ...color, lang, ...extra } : null);
  if (FUNCTIONAL.test(q)) return withLang(parseColor(q));
  const words = q.match(RGB_WORDS);
  if (words) return words.slice(1).every((v) => Number(v) <= 255) ? withLang(parseColor(`rgb(${words[1]}, ${words[2]}, ${words[3]})`)) : null;
  const hsl = q.match(HSL_WORDS);
  if (hsl) return Number(hsl[1]) <= 360 && Number(hsl[2]) <= 100 && Number(hsl[3]) <= 100 ? withLang(parseColor(`hsl(${hsl[1]}, ${hsl[2]}%, ${hsl[3]}%)`)) : null;
  if (!keyed) return null;
  const bare = q.match(BARE_HEX);
  if (bare) return withLang(_hex(bare[1]));
  if (!NAME.test(q)) return null;
  const fr = frenchColor(q);
  const css = q.replace(/[\s-]/g, "");
  if (NAMED.has(css) && !(fr && french)) return withLang(parseColor(css));
  return fr ? { ...parseColor(fr.css), lang: "fr", name: fr.name } : null;
};

const _frenchName = (color) => {
  const hex = toHex(flatten(color)).slice(1).toLowerCase();
  for (const [css, value] of NAMED) if (value === hex && frenchNameFor(css)) return frenchNameFor(css);
  return "";
};

const _cssName = (color) => {
  if (color.a < 1) return "";
  const hex = toHex(color).slice(1).toLowerCase();
  for (const [css, value] of NAMED) if (value === hex) return css;
  return "";
};

const _name = (color, locale) => {
  const french = locale.toLowerCase().startsWith("fr") ? color.name || _frenchName(color) : "";
  if (french) return { name: french, distance: 0 };
  const near = nearestName(color);
  if (near && near.distance < EXACT_DELTA) return near;
  const css = _cssName(color);
  return css ? { name: css, distance: 0 } : near;
};

const _ratio = (n, locale) =>
  new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Math.floor(n * 10) / 10);

const _alphaPct = (a, locale) => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(a);

const _swatchStyle = (c) => {
  const solid = `rgb(${c.r} ${c.g} ${c.b} / ${c.a})`;
  return c.a < 1
    ? `background: linear-gradient(${solid}, ${solid}), repeating-conic-gradient(#d9d9d9 0 25%, #ffffff 0 50%) 0 0 / 16px 16px`
    : `background: ${toHex(c)}`;
};

const _render = (tr, color, locale) => {
  const hex = toHex(color);
  const solid = flatten(color);
  const hsl = toHsl(color);
  const hue = hueOf(color);
  const named = _name(color, locale);
  const rgbText = `${color.r}, ${color.g}, ${color.b}${color.a < 1 ? ` · ${_alphaPct(color.a, locale)}` : ""}`;
  const nameText = named
    ? named.distance < EXACT_DELTA
      ? tr("named.exact", { name: named.name }, locale)
      : tr("named.close", { name: named.name }, locale)
    : "";
  const list = shades(color);
  const shadeLinks = list
    .map((c, i) => {
      const h = toHex(c);
      const current = i === 3;
      return `<a class="tk-col-shade" href="?q=${encodeURIComponent(h)}" style="background: ${h}" title="${h}" aria-label="${h}"${current ? ' aria-current="true"' : ""}></a>`;
    })
    .join("");
  const white = contrast(solid, WHITE);
  const black = contrast(solid, BLACK);
  const knob = hue === null ? "" : `<span class="tk-col-knob" style="left: ${((hue / 360) * 100).toFixed(1)}%; background: ${toHex(solid)}"></span>`;
  const body = `<div class="tk-col-swatch" style="${_swatchStyle(color)}"><span class="tk-mono tk-col-hex">${esc(hex)}</span></div>
<div class="tk-col-hue" role="img" aria-label="${tr("hue", { hue: hsl.h }, locale)}">${knob}</div>
<dl class="tk-col-grid">
  <dt class="tk-m">RGB</dt><dd class="tk-mono">${esc(rgbText)}</dd>
  <dt class="tk-m">HSL</dt><dd class="tk-mono">${hsl.h}°, ${hsl.s}%, ${hsl.l}%</dd>
  ${nameText ? `<dt class="tk-m">${tKey(NS, "name_label")}</dt><dd>${nameText}</dd>` : ""}
</dl>
<nav class="tk-col-shades" aria-label="${tr("shades", {}, locale)}">${shadeLinks}</nav>
<div class="tk-col-contrast">
  <p class="tk-m">${tr("contrast.white", { ratio: _ratio(white, locale), verdict: VERDICTS[_verdict(white)](tr, locale) }, locale)}</p>
  <p class="tk-m">${tr("contrast.black", { ratio: _ratio(black, locale), verdict: VERDICTS[_verdict(black)](tr, locale) }, locale)}</p>
</div>`;
  const src = `<div class="tk-src"><span>${tKey(NS, "source")} ${link(NAMES_URL, "Color Name List")}</span><button type="button" class="tk-src-action" data-copy="${esc(hex)}" data-done="${tr("copied", {}, locale)}">${tKey(NS, "copy")}</button></div>`;
  return widget({ kind: KIND, label: tr("aria", { hex }, locale), body, src, data: { hex } });
};

export const slot = {
  name: "Trankil · Colour",
  description: "Colour codes in every format, with contrast and shades.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const color = parseQuery(query);
    if (!color) return { html: "" };
    const locale = queryLocale(color.lang, context?.locale);
    try {
      return { html: localize(this, _render(makeT(this, NS), color, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
