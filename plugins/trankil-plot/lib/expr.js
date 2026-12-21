export const MAX_LENGTH = 160;
const MAX_NODES = 200;
const MAX_DEPTH = 40;

const _recip = (f) => (v) => 1 / f(v);

export const FUNCTIONS = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  cot: _recip(Math.tan),
  sec: _recip(Math.cos),
  csc: _recip(Math.sin),
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  arcsin: Math.asin,
  arccos: Math.acos,
  arctan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  log10: Math.log10,
  log2: Math.log2,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
  sgn: Math.sign,
};

export const CONSTANTS = { pi: Math.PI, "π": Math.PI, tau: 2 * Math.PI, "τ": 2 * Math.PI, e: Math.E };

const NAMES = [...Object.keys(FUNCTIONS), ...Object.keys(CONSTANTS), "x"].sort((a, b) => b.length - a.length);

const SYMBOLS = {
  "+": "+", "-": "-", "−": "-", "–": "-", "*": "*", "×": "*", "·": "*", "⋅": "*", "/": "/", "÷": "/", "∕": "/",
  "^": "^", "(": "(", ")": ")", "|": "|", "√": "sqrt", "²": "sq", "³": "cube",
};

const _fail = (message) => {
  throw new SyntaxError(message);
};

const _splitName = (word) => {
  const out = [];
  let rest = word.toLowerCase();
  while (rest) {
    const name = NAMES.find((n) => rest.startsWith(n));
    if (!name) return null;
    out.push(name);
    rest = rest.slice(name.length);
  }
  return out;
};

export const tokenize = (source) => {
  const src = String(source).replace(/\*\*/g, "^");
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    const num = src.slice(i).match(/^(?:\d+(?:[.,]\d+)?|\.\d+)(?:e[+-]?\d+(?![.,\d]))?/i);
    if (num) {
      tokens.push({ t: "num", v: Number(num[0].replace(",", ".")) });
      i += num[0].length;
      continue;
    }
    const word = src.slice(i).match(/^[a-zA-Zπτ]+/u);
    if (word) {
      const base = /log$/i.test(word[0]) ? src.slice(i + word[0].length).match(/^(?:10|2)(?![\d.,])/) : null;
      const raw = base ? word[0] + base[0] : word[0];
      const parts = _splitName(raw);
      if (!parts) _fail(`Unknown name "${raw}"`);
      for (const p of parts) {
        if (p === "x") tokens.push({ t: "x" });
        else if (p in CONSTANTS) tokens.push({ t: "num", v: CONSTANTS[p], name: p });
        else tokens.push({ t: "fn", v: p });
      }
      i += raw.length;
      continue;
    }
    const sym = SYMBOLS[ch];
    if (!sym) _fail(`Unexpected "${ch}"`);
    if (sym === "sqrt") tokens.push({ t: "fn", v: "sqrt" });
    else if (sym === "sq" || sym === "cube") tokens.push({ t: "pow", v: sym === "sq" ? 2 : 3 });
    else tokens.push({ t: "op", v: sym });
    i++;
  }
  return tokens;
};

const _startsPrimary = (tok) => tok && (tok.t === "num" || tok.t === "x" || tok.t === "fn" || (tok.t === "op" && tok.v === "("));

export const parse = (source) => {
  if (String(source).length > MAX_LENGTH) _fail("Expression too long");
  const tokens = tokenize(source);
  if (!tokens.length) _fail("Empty expression");
  let pos = 0;
  let nodes = 0;
  let depth = 0;
  const peek = () => tokens[pos];
  const isOp = (v) => peek()?.t === "op" && peek().v === v;
  const node = (n) => {
    if (++nodes > MAX_NODES) _fail("Expression too large");
    return n;
  };
  const expect = (v) => {
    if (!isOp(v)) _fail(`Expected "${v}"`);
    pos++;
  };
  const enter = () => {
    if (++depth > MAX_DEPTH) _fail("Expression too deep");
  };

  const expr = () => {
    enter();
    let left = term();
    while (isOp("+") || isOp("-")) {
      const op = tokens[pos++].v;
      left = node({ t: "bin", op, a: left, b: term() });
    }
    depth--;
    return left;
  };

  const term = () => {
    let left = unary();
    for (;;) {
      if (isOp("*") || isOp("/")) {
        const op = tokens[pos++].v;
        left = node({ t: "bin", op, a: left, b: unary() });
      } else if (_startsPrimary(peek())) {
        left = node({ t: "bin", op: "*", a: left, b: power() });
      } else return left;
    }
  };

  const unary = () => {
    if (isOp("-")) {
      pos++;
      enter();
      const a = unary();
      depth--;
      return node({ t: "neg", a });
    }
    if (isOp("+")) {
      pos++;
      return unary();
    }
    return power();
  };

  const power = () => {
    let base = postfix();
    if (isOp("^")) {
      pos++;
      enter();
      base = node({ t: "bin", op: "^", a: base, b: unary() });
      depth--;
    }
    return base;
  };

  const postfix = () => {
    let base = primary();
    while (peek()?.t === "pow") base = node({ t: "bin", op: "^", a: base, b: node({ t: "num", v: tokens[pos++].v }) });
    return base;
  };

  const primary = () => {
    const tok = peek();
    if (!tok) _fail("Unexpected end");
    if (tok.t === "num") {
      pos++;
      return node({ t: "num", v: tok.v, name: tok.name });
    }
    if (tok.t === "x") {
      pos++;
      return node({ t: "x" });
    }
    if (tok.t === "fn") {
      pos++;
      enter();
      let a;
      if (isOp("(")) {
        pos++;
        a = expr();
        expect(")");
      } else a = unary();
      depth--;
      return node({ t: "fn", f: tok.v, a });
    }
    if (isOp("(")) {
      pos++;
      const inner = expr();
      expect(")");
      return inner;
    }
    if (isOp("|")) {
      pos++;
      const inner = expr();
      expect("|");
      return node({ t: "fn", f: "abs", a: inner });
    }
    return _fail(`Unexpected "${tok.v}"`);
  };

  const tree = expr();
  if (pos < tokens.length) _fail(`Unexpected "${tokens[pos].v ?? tokens[pos].t}"`);
  return tree;
};

const BINARY = {
  "+": (a, b) => a + b,
  "-": (a, b) => a - b,
  "*": (a, b) => a * b,
  "/": (a, b) => a / b,
  "^": (a, b) => Math.pow(a, b),
};

export const usesX = (tree) =>
  tree.t === "x" || (tree.a ? usesX(tree.a) : false) || (tree.b ? usesX(tree.b) : false);

export const toFunction = (tree) => {
  switch (tree.t) {
    case "num": {
      const v = tree.v;
      return () => v;
    }
    case "x":
      return (x) => x;
    case "neg": {
      const a = toFunction(tree.a);
      return (x) => -a(x);
    }
    case "fn": {
      const f = FUNCTIONS[tree.f];
      const a = toFunction(tree.a);
      return (x) => f(a(x));
    }
    default: {
      const op = BINARY[tree.op];
      const a = toFunction(tree.a);
      const b = toFunction(tree.b);
      return (x) => op(a(x), b(x));
    }
  }
};

const PRECEDENCE = { "+": 1, "-": 1, "*": 2, "/": 2, "^": 4 };

const _num = (n) => (n.name ? (n.name === "π" ? "pi" : n.name === "τ" ? "tau" : n.name) : String(n.v));

export const format = (tree, parent = 0, right = false) => {
  switch (tree.t) {
    case "num":
      return _num(tree);
    case "x":
      return "x";
    case "neg": {
      const s = `-${format(tree.a, 3)}`;
      return parent > 3 || (parent === 3 && right) ? `(${s})` : s;
    }
    case "fn":
      return `${tree.f}(${format(tree.a)})`;
    default: {
      const p = PRECEDENCE[tree.op];
      const assocRight = tree.op === "^";
      const s = `${format(tree.a, assocRight ? p + 1 : p)}${tree.op}${format(tree.b, assocRight ? p : p + 1, true)}`;
      return p < parent ? `(${s})` : s;
    }
  }
};

export const compile = (source) => {
  const tree = parse(source);
  return { tree, fn: toFunction(tree), usesX: usesX(tree), text: format(tree) };
};

export const constantOf = (source) => {
  try {
    const c = compile(source);
    if (c.usesX) return NaN;
    const v = c.fn(0);
    return Number.isFinite(v) ? v : NaN;
  } catch {
    return NaN;
  }
};
