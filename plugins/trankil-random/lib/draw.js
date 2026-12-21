export const MAX_DICE = 20;
export const MAX_SIDES = 1000;
export const MAX_MOD = 999;
export const MAX_ABS = 1e9;
export const MAX_COINS = 100;
export const DEFAULTS = { dice: { count: 2, sides: 6, mod: 0 }, number: { min: 1, max: 100 } };

const SPAN = 2 ** 32;

export const randomBelow = (n) => {
  const limit = SPAN - (SPAN % n);
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % n;
};

export const randomInt = (min, max) => min + randomBelow(max - min + 1);

export const validDice = (count, sides, mod) =>
  Number.isInteger(count) && Number.isInteger(sides) && Number.isInteger(mod) && count >= 1 && count <= MAX_DICE && sides >= 2 && sides <= MAX_SIDES && Math.abs(mod) <= MAX_MOD;

export const diceLabel = (count, sides, mod) => `${count > 1 ? count : ""}d${sides}${mod ? (mod > 0 ? `+${mod}` : mod) : ""}`;
