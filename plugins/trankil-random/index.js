import { SLOT_POSITIONS, fold, localize, makeT, queryLocale, tKey, widget } from "./_kit/kit.js";

const NS = "trankil-random-slot";
const KIND = "random";
const MODES = ["coin", "dice", "number"];
const MAX_DICE = 20;
const MAX_SIDES = 1000;
const MAX_MOD = 999;
const MAX_ABS = 1e9;
export const DEFAULTS = { dice: { count: 2, sides: 6, mod: 0 }, number: { min: 1, max: 100 } };

const COUNT_WORDS = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10 };
const COUNT = `(?<count>\\d{1,2}|${Object.keys(COUNT_WORDS).join("|")})`;
const RANGE = "(?<a>-?\\d{1,10})\\s*(?:-|–|to|\\.\\.)\\s*(?<b>-?\\d{1,10})";
const RANGE_WORDS = "(?<a>-?\\d{1,10})\\s*(?:and|to|-|–)\\s*(?<b>-?\\d{1,10})";
const FR_RANGE = "(?:\\s+(?:compris\\s+)?(?:entre|de)\\s+(?<a>-?\\d{1,10})\\s*(?:et|a|-|–)\\s*(?<b>-?\\d{1,10}))";
const FR_THROW = "(?:lancer|lance|lancez|jeter|jette|jetez|tirer|tire|tirez|rouler)";

const COIN = [
  { re: /^(?:flip|toss)\s+(?:a\s+|the\s+)?coin$/ },
  { re: /^coin\s+(?:flip|toss)$/ },
  { re: /^heads\s+or\s+tails$/ },
  { re: /^(?:(?:on\s+)?(?:jouer|joue|tirer|tire)\s+(?:a\s+)?)?(?:pile\s*(?:ou|\/|-)?\s*face|face\s+ou\s+pile)(?:\s+(?:en\s+ligne|virtuel))?$/, fr: true },
  { re: new RegExp(`^${FR_THROW}\\s+(?:une|la)\\s+piece(?:\\s+de\\s+monnaie)?$`), fr: true },
  { re: /^(?:lancer|lancement|lance|jet|tirage)\s+(?:de|d'une)\s+(?:piece|pile\s+ou\s+face)$/, fr: true },
];

const DICE_NOTATION = new RegExp(`^(?:(?<verb>roll|throw|${FR_THROW.slice(3, -1)})\\s+(?:(?:un|une|a)\\s+)?)?(?<count>\\d{1,2})?d(?<sides>\\d{1,4})(?:\\s*(?<sign>[+-])\\s*(?<mod>\\d{1,3}))?$`);
const SIDES = "(?:\\s+(?:a\\s+)?(?<sides>\\d{1,4})(?:\\s+faces)?)?";
const DICE_WORDS = [
  { re: /^(?:roll|throw)\s+(?:(?<one>a|an|one)\s+)?(?:(?<count>\d{1,2})\s+)?(?:die|dice)$/ },
  { re: /^roll\s+the\s+dice$/ },
  { re: /^dice\s+roll$/ },
  { re: new RegExp(`^${FR_THROW}\\s+(?:(?<one>un)\\s+|(?<art>les|des)\\s+|${COUNT}\\s+)?(?<die>des?)${SIDES}$`), fr: true, accent: true },
  { re: new RegExp(`^(?:lancer|lancement|lance|jet|jets|tirage)\\s+(?:de|du|des)\\s+(?:${COUNT}\\s+)?(?<die>des?)${SIDES}$`), fr: true },
  { re: /^(?:lanceur\s+de\s+(?<die>des?)|simulateur\s+de\s+(?<die2>des?)|(?<die3>des?)\s+virtuels?|(?<die4>des?)\s+en\s+ligne)$/, fr: true },
];

const NUMBER = [
  { re: new RegExp(`^(?:random|rng)\\s+${RANGE}$`) },
  { re: new RegExp(`^(?:random|rng)\\s+number(?:\\s+generator)?(?:\\s+(?:between\\s+|from\\s+)?${RANGE_WORDS})?$`) },
  { re: new RegExp(`^pick\\s+a\\s+(?:random\\s+)?number(?:\\s+(?:between\\s+|from\\s+)?${RANGE_WORDS})?$`) },
  {
    re: new RegExp(
      `^(?:(?:tirer|tire|tirez|choisir|choisis|choisissez|donne|donnez|donne-moi|donne\\s+moi|generer|genere|piocher|pioche|trouver|trouve|prendre|prends)\\s+)?(?:(?:un|une)\\s+)?(?:nombre|chiffre|numero)s?\\s+(?:aleatoires?|au\\s+hasard)${FR_RANGE}?$`,
    ),
    fr: true,
  },
  {
    re: new RegExp(
      `^(?:tirer|tire|tirez|choisir|choisis|choisissez|donne|donnez|donne-moi|donne\\s+moi|generer|genere|piocher|pioche|trouver|trouve|prendre|prends)\\s+(?:(?:un|une)\\s+)?(?:nombre|chiffre|numero)${FR_RANGE}?(?:\\s+(?:aleatoire|au\\s+hasard))?$`,
    ),
    fr: true,
  },
  { re: new RegExp(`^(?:(?:un|une)\\s+)?(?:nombre|chiffre|numero)${FR_RANGE}$`), fr: true },
  { re: new RegExp(`^(?:aleatoire|au\\s+hasard|hasard)\\s+(?:entre\\s+)?(?<a>-?\\d{1,10})\\s*(?:-|–|a|et|\\.\\.)\\s*(?<b>-?\\d{1,10})$`), fr: true },
  { re: /^generateur\s+(?:de\s+)?(?:(?:nombres?|chiffres?|numeros?)\s+)?(?:aleatoires?|au\s+hasard)$/, fr: true },
  {
    re: new RegExp(`^(?:faire\\s+un\\s+)?(?:tirer|tirage)\\s+(?:au\\s+sort|aleatoire)(?:\\s+en\\s+ligne)?(?:\\s+(?:d'un|un)\\s+(?:nombre|chiffre|numero))?${FR_RANGE}?$`),
    fr: true,
  },
];

const _dice = (count, sides, mod) =>
  count >= 1 && count <= MAX_DICE && sides >= 2 && sides <= MAX_SIDES && Math.abs(mod) <= MAX_MOD ? { mode: "dice", count, sides, mod } : null;

const _count = (raw) => (raw === undefined ? undefined : COUNT_WORDS[raw] ?? Number(raw));

const _lang = (spec, fr) => (spec && fr ? { ...spec, lang: "fr" } : spec);

export const parseQuery = (query) => {
  const q = fold(query).replace(/\s*[?!]+$/, "");
  if (!q || q.length > 80) return null;
  const coin = COIN.find(({ re }) => re.test(q));
  if (coin) return _lang({ mode: "coin" }, coin.fr);
  const notation = q.match(DICE_NOTATION);
  if (notation) {
    const { verb, count, sides, sign, mod } = notation.groups;
    if (!verb && !count) return null;
    return _lang(_dice(count ? Number(count) : 1, Number(sides), mod ? Number(`${sign}${mod}`) : 0), verb && !/^(?:roll|throw)$/.test(verb));
  }
  for (const { re, fr, accent } of DICE_WORDS) {
    const m = q.match(re);
    if (!m) continue;
    const { one, art, count, sides, die, die2, die3, die4 } = m.groups || {};
    if (accent && !one && !art && !count && !/(?:^|\s)dés?(?=\s|$)/i.test(String(query).normalize("NFC"))) return null;
    const single = [die, die2, die3, die4].find(Boolean) === "de";
    const n = _count(count) ?? (one || single ? 1 : DEFAULTS.dice.count);
    return _lang(_dice(n, sides ? Number(sides) : DEFAULTS.dice.sides, 0), fr);
  }
  for (const { re, fr } of NUMBER) {
    const m = q.match(re);
    if (!m) continue;
    const { a, b } = m.groups || {};
    if (a === undefined) return _lang({ mode: "number", ...DEFAULTS.number }, fr);
    const min = Math.min(Number(a), Number(b));
    const max = Math.max(Number(a), Number(b));
    if (min === max || Math.abs(min) > MAX_ABS || Math.abs(max) > MAX_ABS) return null;
    return _lang({ mode: "number", min, max }, fr);
  }
  return null;
};

const MODE_LABELS = {
  coin: () => tKey(NS, "modes.coin"),
  dice: () => tKey(NS, "modes.dice"),
  number: () => tKey(NS, "modes.number"),
};

const AGAIN = {
  coin: () => tKey(NS, "again.coin"),
  dice: () => tKey(NS, "again.dice"),
  number: () => tKey(NS, "again.number"),
};

const _strings = (tr, locale) =>
  [
    ["heads", tr("heads", {}, locale)],
    ["tails", tr("tails", {}, locale)],
    ["again-coin", tr("again.coin", {}, locale)],
    ["again-dice", tr("again.dice", {}, locale)],
    ["again-number", tr("again.number", {}, locale)],
    ["count-coin-one", tr("count.coin.one", { n: "{n}" }, locale)],
    ["count-coin-other", tr("count.coin.other", { n: "{n}" }, locale)],
    ["count-dice-one", tr("count.dice.one", { n: "{n}" }, locale)],
    ["count-dice-other", tr("count.dice.other", { n: "{n}" }, locale)],
    ["count-number-one", tr("count.number.one", { n: "{n}" }, locale)],
    ["count-number-other", tr("count.number.other", { n: "{n}" }, locale)],
    ["between", tr("between", { min: "{min}", max: "{max}" }, locale)],
  ]
    .map(([k, v]) => ` data-${k}="${v}"`)
    .join("");

const _render = (tr, spec, locale) => {
  const dice = spec.mode === "dice" ? spec : DEFAULTS.dice;
  const range = spec.mode === "number" ? spec : DEFAULTS.number;
  const chips = MODES.map(
    (m) => `<button type="button" class="tk-chip tk-rnd-mode" data-rnd-mode="${m}"${m === spec.mode ? " hidden" : ""}>${MODE_LABELS[m]()}</button>`,
  ).join("");
  const body = `<div class="tk-row tk-rnd-main"${_strings(tr, locale)}>
  <div class="tk-rnd-coin" aria-hidden="true"><span class="tk-rnd-face">?</span></div>
  <div class="tk-rnd-text"><div class="tk-rnd-result">…</div><p class="tk-m tk-rnd-count"></p><span class="tk-sr tk-rnd-say" aria-live="polite"></span></div>
</div>
<div class="tk-row tk-rnd-actions"><button type="button" class="tk-btn tk-rnd-go" data-rnd-go>${AGAIN[spec.mode]()}</button>${chips}</div>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    body,
    data: { mode: spec.mode, dice: dice.count, sides: dice.sides, mod: dice.mod, min: range.min, max: range.max, locale },
  });
};

export const slot = {
  name: "Trankil · Coin, dice & numbers",
  description: "Flip a coin, roll dice or draw a random number, in your browser.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const spec = parseQuery(query);
    if (!spec) return { html: "" };
    const locale = queryLocale(spec.lang, context?.locale);
    try {
      return { html: localize(this, _render(makeT(this, NS), spec, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
