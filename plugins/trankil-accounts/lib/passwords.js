const OPTIONS = Object.freeze({ algorithm: "argon2id", memoryCost: 19456, timeCost: 2 });
const DECOY = "$argon2id$v=19$m=19456,t=2,p=1$vKJM2H1hHqTibiqbzaSn+no5cx02E7NONy/sPuXHn5c$uxCs+bnQrGhRl8D7qbjaTawzxLX1y5HRQpdiMQb6hd8";
const AT_ONCE = 4;
const MAX_WAITING = 32;

export const PASSWORD_LENGTH = Object.freeze({ min: 8, max: 256 });

let _running = 0;
const _waiting = [];

const _inTurn = async (work) => {
  if (_running < AT_ONCE) _running += 1;
  else if (_waiting.length < MAX_WAITING) await new Promise((resolve) => _waiting.push(resolve));
  else throw new Error("busy");
  try {
    return await work();
  } finally {
    const next = _waiting.shift();
    if (next) next();
    else _running -= 1;
  }
};

const _plain = (value) => (typeof value === "string" ? value.normalize("NFC") : "");

export const goodPassword = (value) => {
  const plain = _plain(value);
  return plain.length >= PASSWORD_LENGTH.min && plain.length <= PASSWORD_LENGTH.max;
};

export const hashPassword = (value) => _inTurn(() => Bun.password.hash(_plain(value), OPTIONS));

export const checkPassword = async (value, hash) => {
  if (!goodPassword(value)) return false;
  const same = await _inTurn(() => Bun.password.verify(_plain(value), hash || DECOY));
  return same && Boolean(hash);
};
