export const MAX_LENGTH = 200;
const MAX_DEPTH = 40;
const MAX_FACTORIAL = 170;
const TRIG_EPSILON = 1e-15;
const SIGNIFICANT_DIGITS = 10;
const MAX_DIGITS = 15;
const SUPERSCRIPT = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹", "-": "⁻", "−": "⁻" };

const _trig = (fn) => (x) => {
  const v = fn(x);
  return Math.abs(v) < TRIG_EPSILON ? 0 : v;
};

const _factorial = (n) => {
  if (!Number.isInteger(n) || n < 0 || n > MAX_FACTORIAL) return NaN;
  let out = 1;
  for (let i = 2; i <= n; i++) out *= i;
  return out;
};

const _root = (x, n = 2) => (x < 0 && Number.isInteger(n) && n % 2 === 1 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n));

export const CONSTANTS = Object.freeze({
  pi: Math.PI,
  e: Math.E,
  tau: 2 * Math.PI,
  phi: (1 + Math.sqrt(5)) / 2,
});

export const FUNCTIONS = Object.freeze({
  sqrt: [Math.sqrt, 1, 1],
  cbrt: [Math.cbrt, 1, 1],
  root: [_root, 1, 2],
  abs: [Math.abs, 1, 1],
  sin: [_trig(Math.sin), 1, 1],
  cos: [_trig(Math.cos), 1, 1],
  tan: [_trig(Math.tan), 1, 1],
  asin: [Math.asin, 1, 1],
  acos: [Math.acos, 1, 1],
  atan: [Math.atan, 1, 1],
  sinh: [Math.sinh, 1, 1],
  cosh: [Math.cosh, 1, 1],
  tanh: [Math.tanh, 1, 1],
  ln: [Math.log, 1, 1],
  log: [(x, base) => (base === undefined ? Math.log10(x) : Math.log(x) / Math.log(base)), 1, 2],
  log10: [Math.log10, 1, 1],
  log2: [Math.log2, 1, 1],
  exp: [Math.exp, 1, 1],
  round: [Math.round, 1, 1],
  floor: [Math.floor, 1, 1],
  ceil: [Math.ceil, 1, 1],
  min: [Math.min, 1, 20],
  max: [Math.max, 1, 20],
  pow: [Math.pow, 2, 2],
  hypot: [Math.hypot, 1, 20],
  fact: [_factorial, 1, 1],
  factorial: [_factorial, 1, 1],
});

const WORDS = { of: "*", de: "*", mod: "mod", x: "*" };
const KNOWN = new Set([...Object.keys(FUNCTIONS), ...Object.keys(CONSTANTS), ...Object.keys(WORDS)]);
const SPLITTABLE = [...Object.keys(FUNCTIONS), "x"].sort((a, b) => b.length - a.length);

const SYMBOLS = [
  [/\*\*/g, "^"],
  [/[×·⋅✕]/g, "*"],
  [/[÷∶]/g, "/"],
  [/[−–—]/g, "-"],
  [/√/g, " sqrt "],
  [/∛/g, " cbrt "],
  [/π/g, " pi "],
  [/τ/g, " tau "],
  [/φ/g, " phi "],
  [/²/g, "^2"],
  [/³/g, "^3"],
  [/[[{]/g, "("],
  [/[\]}]/g, ")"],
];

export const normalize = (input) => {
  let s = String(input ?? "").toLowerCase();
  for (const [re, to] of SYMBOLS) s = s.replace(re, to);
  return s.trim();
};

const _isDigit = (c) => c >= "0" && c <= "9";
const _isLetter = (c) => (c >= "a" && c <= "z") || c === "_";

const _number = (s, i, inArgs) => {
  let j = i;
  while (j < s.length && _isDigit(s[j])) j++;
  if (!inArgs && s[j] === "," && _isDigit(s[j + 1] || "")) {
    const thousands = s.slice(i).match(/^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?(?!\d)/);
    if (thousands && !/^,\d/.test(s.slice(i + thousands[0].length))) {
      return [Number(thousands[0].replace(/,/g, "")), i + thousands[0].length];
    }
    let k = j + 1;
    while (k < s.length && _isDigit(s[k])) k++;
    return [Number(`${s.slice(i, j)}.${s.slice(j + 1, k)}`), k];
  }
  if (s[j] === ".") {
    j++;
    while (j < s.length && _isDigit(s[j])) j++;
  }
  const exp = s.slice(j).match(/^e[+-]?\d+/);
  if (exp) j += exp[0].length;
  const raw = s.slice(i, j);
  if (raw === ".") throw new SyntaxError("Lonely dot");
  return [Number(raw), j];
};

export const tokenize = (input) => {
  const s = normalize(input);
  if (!s || s.length > MAX_LENGTH) throw new SyntaxError("Bad length");
  const tokens = [];
  const parens = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === " " || c === "\t" || c === "\n") {
      i++;
    } else if (_isDigit(c) || (c === "." && _isDigit(s[i + 1] || ""))) {
      const [value, next] = _number(s, i, parens[parens.length - 1] === "fn");
      if (!Number.isFinite(value)) throw new SyntaxError("Bad number");
      tokens.push({ type: "num", value });
      i = next;
    } else if (_isLetter(c)) {
      let j = i;
      while (j < s.length && (_isLetter(s[j]) || _isDigit(s[j]))) j++;
      let word = s.slice(i, j);
      if (!KNOWN.has(word)) {
        const prefix = SPLITTABLE.find((name) => word.startsWith(name) && /^\d+$/.test(word.slice(name.length)));
        if (!prefix) throw new SyntaxError(`Unknown word ${word}`);
        word = prefix;
        j = i + prefix.length;
      }
      const prev = tokens[tokens.length - 1];
      if (word === "e" && prev?.type === "num" && !prev.constant && _isDigit(s[i - 1] || "")) throw new SyntaxError("Ordinal");
      if (word in FUNCTIONS) tokens.push({ type: "fn", value: word });
      else if (word in CONSTANTS) tokens.push({ type: "num", value: CONSTANTS[word], constant: word });
      else if ((word === "of" || word === "de") && !(prev?.type === "op" && prev.value === "%")) throw new SyntaxError("Lonely of");
      else if (word === "x" && !(prev?.type === "num" || prev?.type === ")" || (prev?.type === "op" && "%!°".includes(prev.value)))) {
        throw new SyntaxError("Lonely x");
      } else tokens.push({ type: "op", value: WORDS[word] });
      i = j;
    } else if (c === "(") {
      parens.push(tokens[tokens.length - 1]?.type === "fn" ? "fn" : "group");
      tokens.push({ type: "(" });
      i++;
    } else if (c === ")") {
      parens.pop();
      tokens.push({ type: ")" });
      i++;
    } else if (c === "," || c === ";") {
      tokens.push({ type: "," });
      i++;
    } else if ("+-*/^%!°".includes(c)) {
      tokens.push({ type: "op", value: c });
      i++;
    } else {
      throw new SyntaxError(`Unexpected ${c}`);
    }
  }
  return tokens;
};

const _starts = (tok) => tok && (tok.type === "num" || tok.type === "fn" || tok.type === "(");

export const parse = (input) => {
  const tokens = tokenize(input);
  let pos = 0;
  let depth = 0;
  const stats = { ops: 0, fns: 0, post: 0 };
  const peek = () => tokens[pos];
  const isOp = (v) => peek()?.type === "op" && peek().value === v;

  const enter = () => {
    if (++depth > MAX_DEPTH) throw new SyntaxError("Too deep");
  };

  const closeParen = () => {
    if (peek()?.type === ")") pos++;
    else if (pos < tokens.length) throw new SyntaxError("Expected )");
  };

  const args = (name) => {
    const [fn, min, max] = FUNCTIONS[name];
    const list = [];
    if (peek()?.type === "(") {
      pos++;
      if (peek()?.type !== ")" && pos < tokens.length) {
        list.push(expression().value);
        while (peek()?.type === ",") {
          pos++;
          list.push(expression().value);
        }
      }
      closeParen();
    } else {
      list.push(postfix(primary()));
    }
    if (list.length < min || list.length > max) throw new SyntaxError(`Bad arity for ${name}`);
    stats.fns++;
    return fn(...list);
  };

  const primary = () => {
    enter();
    const tok = peek();
    let value;
    if (!tok) throw new SyntaxError("Unexpected end");
    if (tok.type === "num") {
      pos++;
      value = tok.value;
    } else if (tok.type === "fn") {
      pos++;
      value = args(tok.value);
    } else if (tok.type === "(") {
      pos++;
      value = expression().value;
      closeParen();
    } else {
      throw new SyntaxError("Unexpected token");
    }
    depth--;
    return value;
  };

  const postfix = (value) => {
    let out = value;
    let percent = false;
    while (peek()?.type === "op" && "%!°".includes(peek().value)) {
      if (peek().value === "%" && _starts(tokens[pos + 1])) break;
      const op = tokens[pos++].value;
      if (op === "!") stats.ops++;
      else stats.post++;
      if (op === "%") {
        out /= 100;
        percent = true;
      } else if (op === "!") out = _factorial(out);
      else out = (out * Math.PI) / 180;
    }
    return percent ? Object.assign(new Number(out), { percent: true }) : out;
  };

  const power = () => {
    const base = postfix(primary());
    if (isOp("^")) {
      pos++;
      stats.ops++;
      return Math.pow(Number(base), unary());
    }
    return base;
  };

  const unary = () => {
    if (isOp("-")) {
      pos++;
      return -unary();
    }
    if (isOp("+")) {
      pos++;
      return Number(unary());
    }
    return power();
  };

  const term = () => {
    let left = unary();
    let count = 0;
    for (;;) {
      const tok = peek();
      if (tok?.type === "op" && (tok.value === "*" || tok.value === "/" || tok.value === "mod" || tok.value === "%")) {
        pos++;
        stats.ops++;
        const right = Number(unary());
        left = tok.value === "*" ? Number(left) * right : tok.value === "/" ? Number(left) / right : Number(left) % right;
      } else if (_starts(tok) && !(tok.type === "num" && tokens[pos - 1]?.type === "num" && !tok.constant && !tokens[pos - 1].constant)) {
        stats.ops++;
        left = Number(left) * Number(unary());
      } else {
        break;
      }
      count++;
    }
    return count ? Number(left) : left;
  };

  const expression = () => {
    enter();
    let left = term();
    while (isOp("+") || isOp("-")) {
      const sign = tokens[pos++].value === "+" ? 1 : -1;
      stats.ops++;
      const right = term();
      left = right?.percent ? Number(left) * (1 + sign * Number(right)) : Number(left) + sign * Number(right);
    }
    depth--;
    return { value: Number(left) };
  };

  const { value } = expression();
  if (pos < tokens.length) throw new SyntaxError("Trailing input");
  return { value, ...stats, tokens: tokens.length };
};

export const outcome = (input) => {
  try {
    const { value } = parse(input);
    return Number.isNaN(value) ? { error: true } : { value };
  } catch {
    return {};
  }
};

export const evaluate = (input) => {
  const { value } = outcome(input);
  return Number.isFinite(value) ? value : null;
};

export const isCalculation = (input) => {
  try {
    const { value, ops, fns } = parse(input);
    if (!fns && !/\d/.test(normalize(input))) return false;
    return !Number.isNaN(value) && ops + fns > 0;
  } catch {
    return false;
  }
};

const _digits = (abs) => Math.min(MAX_DIGITS, Math.max(SIGNIFICANT_DIGITS, Math.floor(Math.log10(abs)) + 1));

const _round = (value) => (value === 0 ? 0 : Number(value.toPrecision(_digits(Math.abs(value)))));

const _superscript = (text) => [...text].map((c) => SUPERSCRIPT[c] ?? c).join("");

export const machine = (value) => (Number.isFinite(value) ? String(_round(value)) : "");

export const format = (value, locale) => {
  if (typeof value !== "number" || Number.isNaN(value)) return "";
  if (!Number.isFinite(value)) return value > 0 ? "∞" : "−∞";
  const abs = Math.abs(value);
  const scientific = abs !== 0 && (abs >= 1e15 || abs < 1e-9);
  try {
    const parts = new Intl.NumberFormat(locale, {
      maximumSignificantDigits: scientific ? SIGNIFICANT_DIGITS : _digits(abs),
      ...(scientific ? { notation: "scientific" } : {}),
    }).formatToParts(_round(value));
    return parts
      .map((part) =>
        part.type === "exponentSeparator" ? " × 10" : part.type === "exponentInteger" || part.type === "exponentMinusSign" ? _superscript(part.value) : part.value,
      )
      .join("");
  } catch {
    return machine(value);
  }
};

const PRETTY = [
  [/\s*([-+*/^(),;])\s*/g, "$1"],
  [/\s+([%!°])/g, "$1"],
  [/(?<![a-z])sqrt(?![a-z])/g, "√"],
  [/(?<![a-z])cbrt(?![a-z])/g, "∛"],
  [/(?<![a-z])pi(?![a-z])/g, "π"],
  [/([\d)%!°π])\s*x\s*(?=[\d(.π√])/g, "$1×"],
  [/\*/g, "×"],
  [/\//g, "÷"],
  [/-/g, "−"],
];

export const pretty = (input) => {
  let s = normalize(input).replace(/\s+/g, " ");
  for (const [re, to] of PRETTY) s = s.replace(re, to);
  return s.trim();
};
