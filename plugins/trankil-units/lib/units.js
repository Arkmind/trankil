import { fold } from "../_kit/kit.js";

export const CATEGORIES = Object.freeze({
  length: { def: ["mi", "km"], units: ["mm", "cm", "m", "km", "in", "ft", "yd", "mi", "nmi"] },
  weight: { def: ["kg", "lb"], units: ["mg", "g", "kg", "t", "oz", "lb", "st", "ton"] },
  temperature: { def: ["c", "f"], units: ["c", "f", "k"] },
  speed: { def: ["kmh", "mph"], units: ["kmh", "mph", "ms", "kn", "fts"] },
  data: { def: ["gb", "mb"], units: ["bit", "b", "kb", "mb", "gb", "tb", "pb", "kib", "mib", "gib", "tib", "kbit", "mbit", "gbit"] },
  volume: { def: ["l", "gal"], units: ["ml", "cl", "dl", "l", "m3", "tsp", "tbsp", "floz", "cup", "pt", "qt", "gal", "galimp"] },
});

const _u = (cat, a, aliases, b = 0) => ({ cat, a, b, aliases });

export const UNITS = Object.freeze({
  mm: _u("length", 0.001, ["mm", "millimeter", "millimeters", "millimetre", "millimetres", "millimètre", "millimètres"]),
  cm: _u("length", 0.01, ["cm", "centimeter", "centimeters", "centimetre", "centimetres", "centimètre", "centimètres"]),
  m: _u("length", 1, ["m", "meter", "meters", "metre", "metres", "mètre", "mètres"]),
  km: _u("length", 1000, ["km", "kms", "kilometer", "kilometers", "kilometre", "kilometres", "kilomètre", "kilomètres"]),
  in: _u("length", 0.0254, ["in", "inch", "inches", "pouce", "pouces"]),
  ft: _u("length", 0.3048, ["ft", "foot", "feet", "pied", "pieds"]),
  yd: _u("length", 0.9144, ["yd", "yds", "yard", "yards", "verge", "verges"]),
  mi: _u("length", 1609.344, ["mi", "mile", "miles", "mille", "milles", "mile terrestre", "miles terrestres", "mille terrestre", "milles terrestres"]),
  nmi: _u("length", 1852, ["nmi", "nautical mile", "nautical miles", "mille marin", "milles marins", "mille nautique", "milles nautiques", "mile marin", "miles marins", "mile nautique", "miles nautiques"]),

  mg: _u("weight", 0.000001, ["mg", "milligram", "milligrams", "milligramme", "milligrammes"]),
  g: _u("weight", 0.001, ["g", "gr", "gram", "grams", "gramme", "grammes"]),
  kg: _u("weight", 1, ["kg", "kgs", "kilo", "kilos", "kilogram", "kilograms", "kilogramme", "kilogrammes"]),
  t: _u("weight", 1000, ["t", "tonne", "tonnes", "metric ton", "metric tons", "tonne métrique", "tonnes métriques"]),
  oz: _u("weight", 0.028349523125, ["oz", "ounce", "ounces", "once", "onces"]),
  lb: _u("weight", 0.45359237, ["lb", "lbs", "pound", "pounds", "livre", "livres"]),
  st: _u("weight", 6.35029318, ["st", "stone", "stones"]),
  ton: _u("weight", 907.18474, ["ton", "tons", "short ton", "short tons", "us ton", "us tons"]),

  c: _u("temperature", 1, ["c", "°c", "ºc", "celsius", "degree celsius", "degrees celsius", "degré celsius", "degrés celsius", "centigrade", "degré", "degrés", "degré c", "degrés c", "°", "° c", "deg c"], 273.15),
  f: _u("temperature", 5 / 9, ["f", "°f", "ºf", "fahrenheit", "degree fahrenheit", "degrees fahrenheit", "degré fahrenheit", "degrés fahrenheit", "degré f", "degrés f", "° f", "deg f"], 273.15 - 160 / 9),
  k: _u("temperature", 1, ["k", "kelvin", "kelvins"]),

  kmh: _u("speed", 1 / 3.6, ["km/h", "kmh", "kph", "kmph", "km per hour", "kilometers per hour", "kilometres per hour", "kilomètres heure", "kilomètres par heure", "kilomètre par heure", "kilomètre heure", "kilomètre-heure", "kilomètres-heure", "km par heure", "km heure", "km/heure", "km à l'heure", "kilomètres à l'heure", "kilomètre à l'heure"]),
  mph: _u("speed", 0.44704, ["mph", "mi/h", "miles per hour", "miles par heure", "mile par heure", "miles à l'heure", "milles par heure", "mille par heure", "milles à l'heure"]),
  ms: _u("speed", 1, ["m/s", "mps", "meters per second", "metres per second", "mètres par seconde", "mètre par seconde"]),
  kn: _u("speed", 1852 / 3600, ["kn", "kt", "kts", "knot", "knots", "nœud", "nœuds", "noeud", "noeuds"]),
  fts: _u("speed", 0.3048, ["ft/s", "fps", "feet per second", "pieds par seconde", "pied par seconde"]),

  bit: _u("data", 0.125, ["bit", "bits"]),
  b: _u("data", 1, ["b", "byte", "bytes", "o", "octet", "octets"]),
  kb: _u("data", 1e3, ["kb", "kilobyte", "kilobytes", "ko", "kilooctet", "kilooctets", "kilo-octet", "kilo-octets"]),
  mb: _u("data", 1e6, ["mb", "megabyte", "megabytes", "mo", "mégaoctet", "mégaoctets", "megaoctet", "megaoctets", "méga-octet", "méga-octets"]),
  gb: _u("data", 1e9, ["gb", "gigabyte", "gigabytes", "go", "gigaoctet", "gigaoctets", "giga-octet", "giga-octets"]),
  tb: _u("data", 1e12, ["tb", "terabyte", "terabytes", "téraoctet", "téraoctets", "teraoctet", "teraoctets", "téra-octet", "téra-octets", "to"]),
  pb: _u("data", 1e15, ["pb", "petabyte", "petabytes", "pétaoctet", "pétaoctets", "péta-octet", "péta-octets"]),
  kib: _u("data", 1024, ["kib", "kibibyte", "kibibytes", "kio", "kibioctet", "kibioctets"]),
  mib: _u("data", 1024 ** 2, ["mib", "mebibyte", "mebibytes", "mio", "mébioctet", "mébioctets"]),
  gib: _u("data", 1024 ** 3, ["gib", "gibibyte", "gibibytes", "gio", "gibioctet", "gibioctets"]),
  tib: _u("data", 1024 ** 4, ["tib", "tebibyte", "tebibytes", "tio", "tébioctet", "tébioctets"]),
  kbit: _u("data", 125, ["kbit", "kbits", "kilobit", "kilobits"]),
  mbit: _u("data", 125000, ["mbit", "mbits", "megabit", "megabits", "mégabit", "mégabits"]),
  gbit: _u("data", 125000000, ["gbit", "gbits", "gigabit", "gigabits"]),

  ml: _u("volume", 0.001, ["ml", "milliliter", "milliliters", "millilitre", "millilitres"]),
  cl: _u("volume", 0.01, ["cl", "centiliter", "centiliters", "centilitre", "centilitres"]),
  dl: _u("volume", 0.1, ["dl", "deciliter", "deciliters", "decilitre", "decilitres", "décilitre", "décilitres"]),
  l: _u("volume", 1, ["l", "lt", "liter", "liters", "litre", "litres"]),
  m3: _u("volume", 1000, ["m3", "m³", "cubic meter", "cubic meters", "cubic metre", "cubic metres", "mètre cube", "mètres cubes", "mètres cube", "m cube", "m cubes"]),
  tsp: _u("volume", 0.00492892159375, ["tsp", "teaspoon", "teaspoons", "cuillère à café", "cuillères à café", "cuillère à thé", "cuillères à thé", "cuillerée à café", "cuillerées à café", "c. à café", "c. à c.", "c.à.c."]),
  tbsp: _u("volume", 0.01478676478125, ["tbsp", "tablespoon", "tablespoons", "cuillère à soupe", "cuillères à soupe", "cuillerée à soupe", "cuillerées à soupe", "c. à soupe", "c. à s.", "c.à.s."]),
  floz: _u("volume", 0.0295735295625, ["fl oz", "floz", "fluid ounce", "fluid ounces", "once liquide", "onces liquides"]),
  cup: _u("volume", 0.2365882365, ["cup", "cups", "tasse", "tasses"]),
  pt: _u("volume", 0.473176473, ["pt", "pint", "pints", "pinte", "pintes"]),
  qt: _u("volume", 0.946352946, ["qt", "quart", "quarts"]),
  gal: _u("volume", 3.785411784, ["gal", "gallon", "gallons", "us gallon", "us gallons", "gallon us", "gallons us", "gallon américain", "gallons américains"]),
  galimp: _u("volume", 4.54609, ["imperial gallon", "imperial gallons", "uk gallon", "uk gallons", "imp gal", "gallon impérial", "gallons impériaux", "gallon britannique", "gallons britanniques"]),
});

export const TEMPERATURE_FORMULAS = Object.freeze({
  "c>f": "°F = °C × 9/5 + 32",
  "f>c": "°C = (°F − 32) × 5/9",
  "c>k": "K = °C + {k}",
  "k>c": "°C = K − {k}",
  "f>k": "K = (°F − 32) × 5/9 + {k}",
  "k>f": "°F = (K − {k}) × 9/5 + 32",
});

export const ALIASES = Object.freeze(
  Object.fromEntries(Object.entries(UNITS).flatMap(([id, unit]) => unit.aliases.map((alias) => [alias, id]))),
);

export const FOLDED_ALIASES = Object.freeze(Object.fromEntries(Object.entries(ALIASES).map(([alias, id]) => [fold(alias), id])));

export const unitOf = (token) => FOLDED_ALIASES[fold(token)] || null;

export const convert = (value, from, to) => {
  const a = UNITS[from];
  const b = UNITS[to];
  if (!a || !b || a.cat !== b.cat) return null;
  const out = (value * a.a + a.b - b.b) / b.a;
  return Number.isFinite(out) ? out : null;
};

export const factor = (from, to) => (UNITS[from] && UNITS[to] ? UNITS[from].a / UNITS[to].a : null);

export const isExact = (n) => {
  const digits = Number(n).toPrecision(14).replace(/e.*$/, "").replace(/^-?0?\.?0*/, "").replace(/\./, "").replace(/0+$/, "");
  return digits.length <= 11;
};

export const formatValue = (n, locale) => {
  const abs = Math.abs(n);
  const opts =
    abs === 0
      ? {}
      : abs >= 1e15 || abs < 1e-6
        ? { notation: "scientific", maximumSignificantDigits: 6 }
        : abs >= 1
          ? { maximumFractionDigits: 4, maximumSignificantDigits: 6, roundingPriority: "morePrecision" }
          : { maximumSignificantDigits: 6 };
  return new Intl.NumberFormat(locale, opts).format(n);
};

export const formatFactor = (n, locale) =>
  new Intl.NumberFormat(locale, isExact(n) ? { maximumSignificantDigits: 12 } : { maximumSignificantDigits: 6 }).format(n);
