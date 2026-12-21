const UNITS = {
  zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
  onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16,
};
const TENS = { vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, septante: 70, huitante: 80, octante: 80, nonante: 90 };
const WORD = [...Object.keys(UNITS), ...Object.keys(TENS), "cents?", "mille"].join("|");
const NUMBER_WORD = new RegExp(`\\b(?:${WORD})(?:[\\s-]+(?:${WORD}))*\\b`, "g");
const TENS_AND = /\b(vingt|trente|quarante|cinquante|soixante)\s+et\s+(un|une|onze)\b/g;

const _words = (phrase) => {
  const parts = phrase.split(/[\s-]+/).filter(Boolean);
  if (!parts.length) return null;
  let total = 0;
  let current = 0;
  for (let i = 0; i < parts.length; i++) {
    const w = parts[i];
    if (w === "quatre" && (parts[i + 1] === "vingt" || parts[i + 1] === "vingts")) continue;
    if (w in UNITS) current += UNITS[w];
    else if ((w === "vingt" || w === "vingts") && parts[i - 1] === "quatre") current += 80;
    else if (w in TENS) current += TENS[w];
    else if (w === "cent" || w === "cents") current = (current || 1) * 100;
    else if (w === "mille") {
      total += (current || 1) * 1000;
      current = 0;
    } else return null;
  }
  return total + current;
};

const _numbers = (text) =>
  text.replace(TENS_AND, "$1-$2").replace(NUMBER_WORD, (match) => {
    const n = _words(match);
    return n === null ? match : String(n);
  });

const FUNCS = "sqrt|cbrt|cos|sin|tan|acos|asin|atan|ln|log|log2|exp|abs|fact|round|floor|ceil";
const OPERAND = "(\\d[\\d.,]*|pi|\\([^()]*\\))";

const PRE = [[/\bpour\s*-?\s*cents?\b|\bpourcents?\b|\bpourcentage\b/g, "% "]];

const FRENCH = [
  [/\bracine\s+carree\b/g, " sqrt "],
  [/\bracine\s+cubique\b/g, " cbrt "],
  [/\bracine\b/g, " sqrt "],
  [/\barc\s*-?\s*cosinus\b/g, " acos "],
  [/\barc\s*-?\s*sinus\b/g, " asin "],
  [/\barc\s*-?\s*tangente\b/g, " atan "],
  [/\bcosinus\b/g, " cos "],
  [/\bsinus\b/g, " sin "],
  [/\btangente\b/g, " tan "],
  [/\blogarithme\s+(?:neperien|naturel)\b|\blog\s+neperien\b/g, " ln "],
  [/\blogarithme(?:\s+decimal)?\b/g, " log "],
  [/\bexponentielle\b/g, " exp "],
  [/\bvaleur\s+absolue\b/g, " abs "],
  [/\bpartie\s+entiere\b/g, " floor "],
  [/\barrondi\b/g, " round "],
  [/\bfactorielle\s+(?:de\s+|du\s+|d')?/g, " fact "],
  [/(\d)\s+factorielle\b/g, "$1!"],
  [new RegExp(`(?:\\b(?:le|la|l')\\s*)?\\bcarre\\s+(?:de\\s+|du\\s+|d')?${OPERAND}`, "g"), "$1^2"],
  [new RegExp(`(?:\\b(?:le|la|l')\\s*)?\\bcube\\s+(?:de\\s+|du\\s+|d')?${OPERAND}`, "g"), "$1^3"],
  [/\s+au\s+carre\b/g, "^2"],
  [/\s+au\s+cube\b/g, "^3"],
  [/(?:\b(?:la|le|l')\s*)?\bmoitie\s+(?:de\s+|du\s+|d')/g, " 0.5*"],
  [/(?:\b(?:la|le|l')\s*)?\bdouble\s+(?:de\s+|du\s+|d')/g, " 2*"],
  [/(?:\b(?:la|le|l')\s*)?\btriple\s+(?:de\s+|du\s+|d')/g, " 3*"],
  [/(?:\b(?:la|le|l')\s*)?\btiers\s+(?:de\s+|du\s+|d')/g, " (1/3)*"],
  [/(?:\b(?:la|le|l')\s*)?\bquart\s+(?:de\s+|du\s+|d')/g, " 0.25*"],
  [/\b(?:a\s+la\s+puissance|puissance|exposant|a\s+l'exposant)\b/g, " ^ "],
  [/\b(?:multiplie[es]?|multiplier)\s+par\b|\bfois\b/g, " * "],
  [/\b(?:divise[es]?|diviser)\s+par\b/g, " / "],
  [/\bmoins\b/g, " - "],
  [/\bmodulo\b/g, " mod "],
  [/(\d)\s+virgule\s+(\d)/g, "$1.$2"],
  [/(\d)\s*degres?\b/g, "$1°"],
  [/%\s*(?:de\s+|du\s+|d'\s*)/g, "% de "],
  [new RegExp(`\\b(${FUNCS})\\s+(?:de\\s+|du\\s+|d'\\s*)`, "g"), "$1 "],
];

const NEUTRAL = [
  [/\bsquare\s+root(?:\s+of)?\b/g, " sqrt "],
  [/\bcube\s+root(?:\s+of)?\b/g, " cbrt "],
  [/\bto\s+the\s+power\s+of\b|\bto\s+the\s+power\b/g, " ^ "],
  [/\s+squared\b/g, "^2"],
  [/\s+cubed\b/g, "^3"],
  [/\b(?:times|multiplied\s+by)\b/g, " * "],
  [/\bdivided\s+by\b/g, " / "],
  [/\bminus\b/g, " - "],
  [/\bplus\b/g, " + "],
  [/\bpercent\b/g, "% "],
  [/(\d)\s+:\s+(?=[\d(])/g, "$1 / "],
  [new RegExp(`\\b(${FUNCS})\\s+of\\s+`, "g"), "$1 "],
];

const AFTER = [
  [/\b(\d{1,3})((?: \d{3})+)\b/g, (_, head, rest) => head + rest.replace(/ /g, "")],
  [new RegExp(`\\b(${FUNCS})\\s+(-?\\d[\\d.,]*|pi)(?![\\d.,]|\\s*[°!%])`, "g"), (_, fn, arg) => `${fn}(${arg.replace(",", ".")})`],
  [/\s+/g, " "],
];

const _apply = (text, rules) => rules.reduce((s, [re, to]) => s.replace(re, to), text);

export const fromWords = (folded) => {
  const pre = _apply(folded, PRE);
  const numbered = _numbers(pre);
  const french = _apply(numbered, FRENCH);
  const isFrench = french !== folded || /%\s*(?:de|du|d')\b/.test(folded);
  const text = _apply(_apply(french, NEUTRAL), AFTER).trim();
  return { text, french: isFrench };
};
