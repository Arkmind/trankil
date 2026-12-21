import { config, hasServer, keyKind, keyMismatch, normalizeId, setKey } from "./config.js";
import { NS } from "./ns.js";

const KEY_TTL_MS = 15 * 60 * 1000;
const RETRY_MIN_MS = 60 * 1000;
const RETRY_MAX_MS = 15 * 60 * 1000;
const KEY_TIMEOUT_MS = 6000;

const _fresh = () => ({ until: 0, failures: 0, pending: null, key: "" });

let _state = _fresh();

const _backoff = (failures) => Math.min(RETRY_MAX_MS, RETRY_MIN_MS * 2 ** Math.max(0, failures - 1));

const _access = () => `${config().serverUrl}|${config().apiKey}`;

export function forgetKeyCheck() {
  _state = _fresh();
}

export const whoIs = async (doFetch, base, key) => {
  const res = await doFetch(`${base}/Users/Me`, {
    headers: { Accept: "application/json", Authorization: `MediaBrowser Token="${key}"`, "X-Emby-Token": key },
    signal: AbortSignal.timeout(KEY_TIMEOUT_MS),
  });
  if (res.ok) {
    const me = await res.json().catch(() => null);
    const owner = normalizeId(me?.Id);
    if (owner) return { kind: "personal", owner, name: String(me?.Name || "").slice(0, 80) };
  }
  if (res.status >= 500) throw new Error(`HTTP ${res.status} from /Users/Me`);
  return { kind: "server" };
};

export const keyStale = () => Date.now() >= _state.until || _state.key !== _access();

export const keyTried = () => _state.until > 0 && _state.key === _access();

export const checkKey = (ctx) => {
  if (!hasServer() || typeof ctx?.fetch !== "function") return Promise.resolve(keyKind());
  if (_state.pending) return _state.pending;
  const state = _state;
  const access = _access();
  state.key = access;
  state.pending = (async () => {
    try {
      const found = await whoIs(ctx.fetch, config().serverUrl, config().apiKey);
      if (state === _state && access === _access()) {
        setKey(found);
        Object.assign(state, { failures: 0, until: Date.now() + KEY_TTL_MS });
        if (keyMismatch()) console.debug(`[${NS}] the API key belongs to another user than the one picked in the settings: nothing is shown until they match`);
      }
    } catch (err) {
      state.failures += 1;
      state.until = Date.now() + _backoff(state.failures);
      console.debug(`[${NS}] API key check failed: ${err?.message || err}`);
    } finally {
      state.pending = null;
    }
    return keyKind();
  })();
  return state.pending;
};
