import { COLOR_NAMES } from "./names.js";

const CSS_COLORS = "aliceblue:f0f8ff antiquewhite:faebd7 aqua:00ffff aquamarine:7fffd4 azure:f0ffff beige:f5f5dc bisque:ffe4c4 black:000000 blanchedalmond:ffebcd blue:0000ff blueviolet:8a2be2 brown:a52a2a burlywood:deb887 cadetblue:5f9ea0 chartreuse:7fff00 chocolate:d2691e coral:ff7f50 cornflowerblue:6495ed cornsilk:fff8dc crimson:dc143c cyan:00ffff darkblue:00008b darkcyan:008b8b darkgoldenrod:b8860b darkgray:a9a9a9 darkgreen:006400 darkgrey:a9a9a9 darkkhaki:bdb76b darkmagenta:8b008b darkolivegreen:556b2f darkorange:ff8c00 darkorchid:9932cc darkred:8b0000 darksalmon:e9967a darkseagreen:8fbc8f darkslateblue:483d8b darkslategray:2f4f4f darkslategrey:2f4f4f darkturquoise:00ced1 darkviolet:9400d3 deeppink:ff1493 deepskyblue:00bfff dimgray:696969 dimgrey:696969 dodgerblue:1e90ff firebrick:b22222 floralwhite:fffaf0 forestgreen:228b22 fuchsia:ff00ff gainsboro:dcdcdc ghostwhite:f8f8ff gold:ffd700 goldenrod:daa520 gray:808080 green:008000 greenyellow:adff2f grey:808080 honeydew:f0fff0 hotpink:ff69b4 indianred:cd5c5c indigo:4b0082 ivory:fffff0 khaki:f0e68c lavender:e6e6fa lavenderblush:fff0f5 lawngreen:7cfc00 lemonchiffon:fffacd lightblue:add8e6 lightcoral:f08080 lightcyan:e0ffff lightgoldenrodyellow:fafad2 lightgray:d3d3d3 lightgreen:90ee90 lightgrey:d3d3d3 lightpink:ffb6c1 lightsalmon:ffa07a lightseagreen:20b2aa lightskyblue:87cefa lightslategray:778899 lightslategrey:778899 lightsteelblue:b0c4de lightyellow:ffffe0 lime:00ff00 limegreen:32cd32 linen:faf0e6 magenta:ff00ff maroon:800000 mediumaquamarine:66cdaa mediumblue:0000cd mediumorchid:ba55d3 mediumpurple:9370db mediumseagreen:3cb371 mediumslateblue:7b68ee mediumspringgreen:00fa9a mediumturquoise:48d1cc mediumvioletred:c71585 midnightblue:191970 mintcream:f5fffa mistyrose:ffe4e1 moccasin:ffe4b5 navajowhite:ffdead navy:000080 oldlace:fdf5e6 olive:808000 olivedrab:6b8e23 orange:ffa500 orangered:ff4500 orchid:da70d6 palegoldenrod:eee8aa palegreen:98fb98 paleturquoise:afeeee palevioletred:db7093 papayawhip:ffefd5 peachpuff:ffdab9 peru:cd853f pink:ffc0cb plum:dda0dd powderblue:b0e0e6 purple:800080 rebeccapurple:663399 red:ff0000 rosybrown:bc8f8f royalblue:4169e1 saddlebrown:8b4513 salmon:fa8072 sandybrown:f4a460 seagreen:2e8b57 seashell:fff5ee sienna:a0522d silver:c0c0c0 skyblue:87ceeb slateblue:6a5acd slategray:708090 slategrey:708090 snow:fffafa springgreen:00ff7f steelblue:4682b4 tan:d2b48c teal:008080 thistle:d8bfd8 tomato:ff6347 turquoise:40e0d0 violet:ee82ee wheat:f5deb3 white:ffffff whitesmoke:f5f5f5 yellow:ffff00 yellowgreen:9acd32";

export const NAMED = new Map(CSS_COLORS.split(" ").map((pair) => pair.split(":")));

const NUM = "([+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+))";
const SEP = "\\s*[,\\s]\\s*";
const ALPHA = `(?:\\s*[,/]\\s*${NUM}(%?))?`;
const RGB = new RegExp(`^rgba?\\(\\s*${NUM}(%?)${SEP}${NUM}(%?)${SEP}${NUM}(%?)${ALPHA}\\s*\\)$`, "i");
const HSL = new RegExp(`^hsla?\\(\\s*${NUM}(?:deg|°)?${SEP}${NUM}%?${SEP}${NUM}%?${ALPHA}\\s*\\)$`, "i");
const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

const _clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const _alpha = (value, pct) => (value === undefined ? 1 : _clamp(pct ? Number(value) / 100 : Number(value), 0, 1));

const _channel = (value, pct) => _clamp(Math.round(pct ? (Number(value) * 255) / 100 : Number(value)), 0, 255);

export const fromHex = (input) => {
  const m = String(input).trim().match(HEX);
  if (!m) return null;
  let h = m[1].toLowerCase();
  if (h.length <= 4) h = [...h].map((c) => c + c).join("");
  const n = (i) => parseInt(h.slice(i, i + 2), 16);
  return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? Math.round((n(6) / 255) * 1000) / 1000 : 1 };
};

export const fromHsl = (h, s, l, a = 1) => {
  const hue = (((Number(h) % 360) + 360) % 360) / 360;
  const sat = _clamp(Number(s), 0, 100) / 100;
  const lig = _clamp(Number(l), 0, 100) / 100;
  const k = (n) => (n + hue * 12) % 12;
  const f = (n) => lig - sat * Math.min(lig, 1 - lig) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return { r: Math.round(f(0) * 255), g: Math.round(f(8) * 255), b: Math.round(f(4) * 255), a };
};

export const parseColor = (input) => {
  const text = String(input || "").trim();
  if (!text) return null;
  const rgb = text.match(RGB);
  if (rgb) {
    return { r: _channel(rgb[1], rgb[2]), g: _channel(rgb[3], rgb[4]), b: _channel(rgb[5], rgb[6]), a: _alpha(rgb[7], rgb[8]) };
  }
  const hsl = text.match(HSL);
  if (hsl) return fromHsl(hsl[1], hsl[2], hsl[3], _alpha(hsl[4], hsl[5]));
  const named = NAMED.get(text.toLowerCase());
  if (named) return fromHex(named);
  return fromHex(text);
};

const _hex2 = (v) => v.toString(16).padStart(2, "0").toUpperCase();

export const toHex = ({ r, g, b, a = 1 }) => `#${_hex2(r)}${_hex2(g)}${_hex2(b)}${a < 1 ? _hex2(Math.round(a * 255)) : ""}`;

export const toHsl = ({ r, g, b }) => {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: Math.round(l * 100) };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  return { h: Math.round(h * 60) % 360, s: Math.round(s * 100), l: Math.round(l * 100) };
};

export const hueOf = ({ r, g, b }) => {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return null;
  const d = max - min;
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return h * 60;
};

const _linear = (c) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

export const luminance = ({ r, g, b }) => 0.2126 * _linear(r) + 0.7152 * _linear(g) + 0.0722 * _linear(b);

export const contrast = (c1, c2) => {
  const [hi, lo] = [luminance(c1), luminance(c2)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

export const flatten = (c, under = { r: 255, g: 255, b: 255 }) =>
  c.a >= 1
    ? { ...c, a: 1 }
    : {
        r: Math.round(c.r * c.a + under.r * (1 - c.a)),
        g: Math.round(c.g * c.a + under.g * (1 - c.a)),
        b: Math.round(c.b * c.a + under.b * (1 - c.a)),
        a: 1,
      };

export const mix = (c, target, t) => ({
  r: Math.round(c.r + (target.r - c.r) * t),
  g: Math.round(c.g + (target.g - c.g) * t),
  b: Math.round(c.b + (target.b - c.b) * t),
  a: 1,
});

const BLACK = { r: 0, g: 0, b: 0 };
const WHITE = { r: 255, g: 255, b: 255 };
const DARKER = [0.67, 0.49, 0.31];
const LIGHTER = [0.22, 0.47, 0.73];

export const shades = (c) => {
  const base = flatten(c);
  return [...DARKER.map((t) => mix(base, BLACK, t)), base, ...LIGHTER.map((t) => mix(base, WHITE, t))];
};

export const toLab = (c) => {
  const [r, g, b] = [_linear(c.r), _linear(c.g), _linear(c.b)];
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
};

let _palette = null;

const _names = () => {
  _palette ??= COLOR_NAMES.split("|").map((entry) => {
    const color = fromHex(entry.slice(0, 6));
    return { name: entry.slice(6), hex: `#${entry.slice(0, 6).toUpperCase()}`, lab: toLab(color) };
  });
  return _palette;
};

export const nearestName = (c) => {
  const lab = toLab(flatten(c));
  let best = null;
  for (const entry of _names()) {
    const d = (entry.lab[0] - lab[0]) ** 2 + (entry.lab[1] - lab[1]) ** 2 + (entry.lab[2] - lab[2]) ** 2;
    if (!best || d < best.d) best = { ...entry, d };
  }
  return best ? { name: best.name, hex: best.hex, distance: Math.sqrt(best.d) } : null;
};
