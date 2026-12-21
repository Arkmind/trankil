export const WORD_COUNT = 7772;
export const SEPARATOR = "-";
const SPAN = 2 ** 32;
const MAX_TRIES = 50;

export const POOL = {
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lower: "abcdefghijklmnopqrstuvwxyz",
  digits: "0123456789",
  symbols: "!#$%&*+-=?@^_",
};

export const LENGTHS = {
  passphrase: { min: 3, max: 10, initial: 5 },
  random: { min: 8, max: 64, initial: 20 },
  pin: { min: 4, max: 12, initial: 6 },
};

export const entropyBits = (mode, length, words = WORD_COUNT) => {
  const size = mode === "passphrase" ? words : mode === "pin" ? POOL.digits.length : Object.values(POOL).join("").length;
  return length * Math.log2(size);
};

export const strengthOf = (bits) => (bits < 45 ? "weak" : bits < 60 ? "fair" : bits < 80 ? "strong" : "great");

const _randomIndex = (n) => {
  const limit = SPAN - (SPAN % n);
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % n;
};

const _pick = (pool, length) => Array.from({ length }, () => pool[_randomIndex(pool.length)]).join("");

const _randomPassword = (length) => {
  const classes = Object.values(POOL);
  const pool = classes.join("");
  for (let i = 0; i < MAX_TRIES; i++) {
    const out = _pick(pool, length);
    if (classes.every((set) => [...out].some((ch) => set.includes(ch)))) return out;
  }
  return _pick(pool, length);
};

export const generate = (mode, length, words = []) => {
  if (mode === "pin") return _pick(POOL.digits, length);
  if (mode === "random") return _randomPassword(length);
  if (!words.length) throw new Error("The wordlist is missing");
  return Array.from({ length }, () => words[_randomIndex(words.length)]).join(SEPARATOR);
};
