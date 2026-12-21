const USER_AGENT = "Trankil degoog plugin (+https://github.com/Arkmind/trankil)";
const TIMEOUT_MS = 8000;
const FAIL_TTL_MS = 15_000;

const _inflight = new Map();

export const nowOf = (deps) => {
  const value = typeof deps?.now === "function" ? Number(deps.now()) : Date.now();
  return Number.isFinite(value) ? value : Date.now();
};

export const getJson = async (deps, url, { method = "GET", headers = {}, body } = {}) => {
  const res = await deps.fetch(url, {
    method,
    body,
    headers: { Accept: "application/json", "User-Agent": USER_AGENT, ...headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 204) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
};

export const postGraphql = async (deps, url, key, query, variables) => {
  const body = await getJson(deps, url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": key },
    body: JSON.stringify({ query, variables }),
  });
  if (Array.isArray(body?.errors) && body.errors.length) {
    const first = body.errors[0] || {};
    throw new Error(`GraphQL ${first.extensions?.errorType || "error"} from ${new URL(url).host}`);
  }
  if (!body?.data) throw new Error(`GraphQL without data from ${new URL(url).host}`);
  return body.data;
};

const _cacheGet = async (deps, key) => {
  try {
    return typeof deps?.cache?.get === "function" ? await deps.cache.get(key) : null;
  } catch {
    return null;
  }
};

export const readState = _cacheGet;

export const writeState = async (deps, key, value, ttlMs) => {
  try {
    if (typeof deps?.cache?.set === "function") await deps.cache.set(key, value, ttlMs);
  } catch {}
};

export const cached = async (deps, key, ttlMs, load) => {
  const now = nowOf(deps);
  const hit = await _cacheGet(deps, key);
  if (hit && typeof hit === "object" && Number(hit.exp) > now) {
    if (hit.err) throw new Error(hit.err);
    return hit.v;
  }
  if (_inflight.has(key)) return _inflight.get(key);
  const job = (async () => {
    try {
      const value = await load();
      await writeState(deps, key, { v: value, exp: now + ttlMs }, ttlMs);
      return value;
    } catch (err) {
      const failTtl = Math.min(ttlMs, FAIL_TTL_MS);
      await writeState(deps, key, { err: String(err?.message || err), exp: now + failTtl }, failTtl);
      throw err;
    }
  })().finally(() => _inflight.delete(key));
  _inflight.set(key, job);
  return job;
};

export const count = (value) => {
  if (value === null || value === undefined || value === "" || typeof value === "boolean") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

export const clock = (seconds) => {
  const total = count(seconds);
  if (total === null) return null;
  const whole = Math.max(0, Math.floor(total));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

export const pair = (flip, a, b) => (flip ? [b, a] : [a, b]);

export const safeMessage = (err) => String(err?.message || err).replace(/(key=)[^&\s]+/gi, "$1…").slice(0, 200);
