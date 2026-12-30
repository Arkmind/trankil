const WINDOW_MS = 15 * 60 * 1000;
const MAX_NAMES = 10_000;

export const MAX_TRIES = 10;

const _tries = new Map();

export const waitSeconds = (name, now = Date.now()) => {
  const seen = _tries.get(name);
  return seen && seen.until > now && seen.count >= MAX_TRIES ? Math.ceil((seen.until - now) / 1000) : 0;
};

export function countTry(name, now = Date.now()) {
  const seen = _tries.get(name);
  if (seen && seen.until > now) {
    seen.count += 1;
    return;
  }
  _tries.delete(name);
  if (_tries.size >= MAX_NAMES) _tries.delete(_tries.keys().next().value);
  _tries.set(name, { count: 1, until: now + WINDOW_MS });
}

export function forgetTries(name) {
  if (name === undefined) _tries.clear();
  else _tries.delete(name);
}
