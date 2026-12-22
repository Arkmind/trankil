import { SLOT_POSITIONS, fold, json, link, localize, makeT, offerAiTools, queryLocale, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { LENGTHS, POOL, entropyBits, strengthOf } from "./lib/generate.js";

export { LENGTHS, POOL, entropyBits, strengthOf };

const NS = "trankil-password-slot";
const KIND = "password";
const WORDLIST_FILE = "lib/eff-large-wordlist.txt";
const WORDLIST_URL = "https://www.eff.org/dice";
const BAR_FULL_BITS = 104;

const MODES = Object.keys(LENGTHS);

const EN = new RegExp(
  [
    "^(?:(?<q1>random|strong|secure|safe|new)\\s+)?",
    "(?:(?<verb>generate|create|make)\\s+(?:an?\\s+)?(?:(?<q2>random|strong|secure|safe|new)\\s+)?)?",
    "(?:(?<n2>\\d{1,3})\\s*-?\\s*(?<unit2>characters?|chars?|letters?|words?|digits?)\\s+(?:(?<q3>random|strong|secure|safe|new)\\s+)?)?",
    "(?<subject>password|passphrase|pass\\s+phrase|pin(?:\\s+code)?)",
    "(?:\\s+(?<gen>generator|gen|maker))?",
    "(?:\\s+(?:of\\s+|with\\s+)?(?<n>\\d{1,3})(?:\\s*(?<unit>characters?|chars?|letters?|words?|digits?))?)?$",
  ].join(""),
  "iu",
);

const FR_QUALIFIER =
  "(?:aleatoires?|au\\s+hasard|forts?|fortes?|securises?|securisees?|solides?|robustes?|complexes?|surs?|sures?|incassables?|uniques?|costauds?)";
const FR = new RegExp(
  [
    "^(?:(?<gen>generateurs?|generer|generes?|generez|genere|creer|crees?|creez|creation|fabriquer|fabriques?|faire|fais|donne|donnez|propose|proposer|trouver|trouve|nouveau|nouvelle|obtenir)",
    "(?:\\s*-?\\s*moi)?\\s+(?:(?:de|des|du|un|une|mon|ma|le|la)\\s+|d'\\s*)*)?",
    "(?:(?:un|une|des)\\s+)?",
    "(?<subject>mots?\\s+de\\s+passe|mdp|phrases?\\s+de\\s+passe|phrases?\\s+secretes?|passphrase|codes?\\s+pin|pin|codes?\\s+secrets?)",
    `(?:\\s+(?<q1>${FR_QUALIFIER}))?`,
    "(?:\\s+(?:en\\s+ligne|gratuit|gratuitement))?",
    "(?:\\s+(?:de\\s+|avec\\s+|a\\s+)?(?<n>\\d{1,3})(?:\\s*(?<unit>caracteres?|lettres?|signes?|mots?|chiffres?))?)?",
    `(?:\\s+(?<q2>${FR_QUALIFIER}))?$`,
  ].join(""),
  "u",
);

const _modeFor = (subject, qualifier, unit, n) => {
  const s = fold(subject);
  const u = fold(unit);
  if (/^(?:pin|codes?\s)/.test(s) || /^(?:digit|chiffre)/.test(u)) return "pin";
  if (/^(?:pass\s*phrase|phrases?\s)/.test(s) || /^(?:word|mot)/.test(u)) return "passphrase";
  if (/^(?:char|caract|letter|lettre|signe)/.test(u) || /^(?:random|aleatoire|au\s+hasard)/.test(fold(qualifier))) return "random";
  return n && !u && Number(n) > LENGTHS.passphrase.max ? "random" : "passphrase";
};

const _length = (mode, n) => {
  const { min, max, initial } = LENGTHS[mode];
  const length = n ? Number(n) : initial;
  return length < min || length > max ? null : length;
};

export const parseQuery = (query) => {
  const q = String(query || "").trim().replace(/\s+/g, " ");
  if (!q || q.length > 80) return null;
  const en = q.match(EN);
  if (en) {
    const { q1, q2, q3, verb, gen, subject, n2, unit2 } = en.groups;
    const n = en.groups.n ?? n2;
    const unit = en.groups.unit ?? unit2;
    const qualifier = q1 || q2 || q3;
    if (!qualifier && !verb && !gen && !(n && unit)) return null;
    const mode = _modeFor(subject, qualifier, unit, n);
    const length = _length(mode, n);
    return length === null ? null : { mode, length };
  }
  const fr = fold(q).match(FR);
  if (!fr) return null;
  const { gen, subject, q1, q2, n, unit } = fr.groups;
  const qualifier = q1 || q2;
  if (!gen && !qualifier && !(n && unit)) return null;
  const mode = _modeFor(subject, qualifier, unit, n);
  const length = _length(mode, n);
  return length === null ? null : { mode, length, lang: "fr" };
};

const STRENGTH = {
  weak: (tr, locale) => tr("strength.weak", {}, locale),
  fair: (tr, locale) => tr("strength.fair", {}, locale),
  strong: (tr, locale) => tr("strength.strong", {}, locale),
  great: (tr, locale) => tr("strength.great", {}, locale),
};

const UNITS = {
  passphrase: (tr, n, locale) => (n === 1 ? tr("units.passphrase.one", { n }, locale) : tr("units.passphrase.other", { n }, locale)),
  random: (tr, n, locale) => (n === 1 ? tr("units.random.one", { n }, locale) : tr("units.random.other", { n }, locale)),
  pin: (tr, n, locale) => (n === 1 ? tr("units.pin.one", { n }, locale) : tr("units.pin.other", { n }, locale)),
};

const ICON_COPY =
  '<svg class="tk-pw-icon-copy" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>';
const ICON_DONE =
  '<svg class="tk-pw-icon-done" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const ICON_NEW =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/></svg>';

const _strings = (tr, locale) => {
  const attrs = {
    "unit-passphrase-one": tr("units.passphrase.one", { n: "{n}" }, locale),
    "unit-passphrase-other": tr("units.passphrase.other", { n: "{n}" }, locale),
    "unit-random-one": tr("units.random.one", { n: "{n}" }, locale),
    "unit-random-other": tr("units.random.other", { n: "{n}" }, locale),
    "unit-pin-one": tr("units.pin.one", { n: "{n}" }, locale),
    "unit-pin-other": tr("units.pin.other", { n: "{n}" }, locale),
    "strength-weak": STRENGTH.weak(tr, locale),
    "strength-fair": STRENGTH.fair(tr, locale),
    "strength-strong": STRENGTH.strong(tr, locale),
    "strength-great": STRENGTH.great(tr, locale),
    bits: tr("bits", { strength: "{strength}", bits: "{bits}" }, locale),
  };
  return Object.entries(attrs).map(([k, v]) => ` data-${k}="${v}"`).join("");
};

const _render = (tr, { mode, length }, locale) => {
  const bits = entropyBits(mode, length);
  const chips = MODES.map((m) => {
    const on = m === mode;
    const label = m === "passphrase" ? tKey(NS, "modes.passphrase") : m === "random" ? tKey(NS, "modes.random") : tKey(NS, "modes.pin");
    return `<button type="button" class="tk-chip${on ? " tk-on" : ""}" data-pw-mode="${m}" aria-pressed="${on}">${label}</button>`;
  }).join("");
  const lengths = MODES.map((m) => ` data-len-${m}="${m === mode ? length : LENGTHS[m].initial}"`).join("");
  const body = `<div class="tk-row tk-pw-out">
  <span class="tk-mono tk-pw-value" aria-live="polite">${tKey(NS, "pending")}</span>
  <button type="button" class="tk-ib tk-pw-ib" data-pw-new aria-label="${tr("again", {}, locale)}" title="${tr("again", {}, locale)}">${ICON_NEW}</button>
  <button type="button" class="tk-ib tk-pw-ib" data-pw-copy aria-label="${tr("copy", {}, locale)}" title="${tr("copy", {}, locale)}" data-done="${tr("copied", {}, locale)}" disabled>${ICON_COPY}${ICON_DONE}</button>
</div>
<div class="tk-wrap" role="group" aria-label="${tr("kind", {}, locale)}">${chips}</div>
<div class="tk-pw-meta"${lengths}${_strings(tr, locale)}>
  <div class="tk-row tk-pw-line">
    <span class="tk-row tk-pw-len">
      <button type="button" class="tk-pw-step" data-pw-step="-1" aria-label="${tr("shorter", {}, locale)}">−</button>
      <span class="tk-pw-count">${UNITS[mode](tr, length, locale)}</span>
      <button type="button" class="tk-pw-step" data-pw-step="1" aria-label="${tr("longer", {}, locale)}">+</button>
    </span>
    <span class="tk-m tk-pw-strength">${tr("bits", { strength: STRENGTH[strengthOf(bits)](tr, locale), bits: Math.floor(bits) }, locale)}</span>
  </div>
  <div class="tk-bar tk-pw-bar"><span style="width: ${Math.min(100, Math.round((bits / BAR_FULL_BITS) * 100))}%"></span></div>
</div>`;
  const src = `<div class="tk-src"><span>${tKey(NS, "private")}</span>${link(WORDLIST_URL, tKey(NS, "wordlist"))}</div>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    body,
    src,
    data: { mode, locale, pool: Object.values(POOL).join(" ") },
  });
};

let _readFile = null;
let _words = null;

const _wordsText = async () => (_words ??= _readFile ? await _readFile(WORDLIST_FILE) : null);

const _wordList = async () => String((await _wordsText()) || "").split("\n").map((w) => w.trim()).filter(Boolean);

export const slot = {
  name: "Trankil · Password generator",
  description: "Passphrases, random passwords and PINs, made in your browser.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  init(ctx) {
    _readFile = typeof ctx?.readFile === "function" ? ctx.readFile : null;
    _words = null;
    offerAiTools(slot, { tools: toolsFor(slot, { words: _wordList }) });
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

export const routes = [
  {
    method: "get",
    path: "/words",
    handler: async () => {
      try {
        const words = await _wordsText();
        if (!words) return json({ ok: false, error: "unavailable" }, 404);
        return new Response(words, {
          headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" },
        });
      } catch (err) {
        console.debug(`[${NS}] ${err?.message || err}`);
        _words = null;
        return json({ ok: false, error: "unavailable" }, 404);
      }
    },
  },
];

export default { slot, routes };
