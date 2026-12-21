import { adminKey, config, hasSeerr, hasServer, keyKind, keyOwner, normalizeId, userToken } from "./config.js";
import { checkKey, keyStale, keyTried } from "./keys.js";
import { NS } from "./ns.js";

const SEEDY_API = 1;
const STATE_TTL_MS = 15 * 60 * 1000;
const RETRY_MIN_MS = 60 * 1000;
const RETRY_MAX_MS = 15 * 60 * 1000;
const DETECT_TIMEOUT_MS = 4000;
const CALL_TIMEOUT_MS = 8000;
const BOOK_APPS = { shelfarr: "Shelfarr", librarr: "Librarr", readarr: "Readarr" };
const NONE = Object.freeze({ present: false, version: "", session: null });

export class SeedyAuthError extends Error {}

export class SeedyAdminError extends Error {}

const _fresh = () => ({ present: false, version: "", until: 0, failures: 0, pending: null });
const _freshSession = () => ({ features: null, until: 0, failures: 0, pending: null });

let _detect = _fresh();
let _session = _freshSession();
let _refreshing = null;

const _backoff = (failures) => Math.min(RETRY_MAX_MS, RETRY_MIN_MS * 2 ** Math.max(0, failures - 1));

export function forgetSeedy() {
  _detect = _fresh();
  _session = _freshSession();
  _refreshing = null;
}

const _url = (path, params = {}) => {
  const url = new URL(`${config().serverUrl}${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    url.searchParams.set(key, String(value));
  }
  return url.href;
};

const _call = async (ctx, path, { token, params, method = "GET", body, timeout = CALL_TIMEOUT_MS, text = false } = {}) => {
  if (typeof ctx?.fetch !== "function") throw new Error("fetch is missing");
  const res = await ctx.fetch(_url(path, params), {
    method,
    headers: {
      Accept: text ? "text/csv, text/plain" : "application/json",
      Authorization: `MediaBrowser Token="${token}"`,
      "X-Emby-Token": token,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(timeout),
  });
  if (res.status === 401) throw new SeedyAuthError("Seedy refused the sign-in");
  if (res.status === 403) throw new SeedyAdminError(`HTTP 403 from Seedy (${path.split("?")[0]})`);
  if (!res.ok) throw new Error(`HTTP ${res.status} from Seedy`);
  if (res.status === 204) return null;
  return text ? res.text() : res.json();
};

function _later(state) {
  state.failures += 1;
  state.until = Date.now() + _backoff(state.failures);
}

function _sessionFailed(err) {
  if (_session.features === null && _session.until > Date.now()) return;
  _later(_session);
  _session.features = null;
  console.debug(`[${NS}] Seedy sign-in not usable, plain Jellyfin for a while: ${err?.message || err}`);
}

export const seedyUser = async (ctx, path, opts = {}) => {
  const token = userToken();
  if (!token) throw new SeedyAuthError("No Seedy sign-in");
  try {
    return await _call(ctx, path, { ...opts, token });
  } catch (err) {
    if (err instanceof SeedyAuthError && token === userToken() && !err.counted) {
      err.counted = true;
      _sessionFailed(err);
    }
    throw err;
  }
};

export const seedyAdmin = async (ctx, path, opts = {}) => {
  const token = adminKey();
  if (!token) throw new SeedyAdminError("a personal API key doesn't reach Seedy's administration");
  return _call(ctx, path, { ...opts, token });
};

const _probe = async (ctx) => {
  const res = await ctx.fetch(_url("/Seedy/Client"), { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(DETECT_TIMEOUT_MS) });
  if (res.status === 404) return { present: false, version: "" };
  if (!res.ok) throw new Error(`HTTP ${res.status} from /Seedy/Client`);
  const type = String(res.headers.get("content-type") || "");
  const data = type.includes("json") ? await res.json().catch(() => null) : null;
  const api = Number(data?.api);
  const present = Number.isInteger(api) && api >= 1 && api <= SEEDY_API;
  return { present, version: present && typeof data?.version === "string" ? data.version.slice(0, 20) : "" };
};

const detect = (ctx) => {
  if (_detect.pending) return _detect.pending;
  const state = _detect;
  state.pending = (async () => {
    try {
      const { present, version } = await _probe(ctx);
      Object.assign(state, { present, version, failures: 0, until: Date.now() + STATE_TTL_MS });
    } catch (err) {
      _later(state);
      console.debug(`[${NS}] Seedy check failed: ${err?.message || err}`);
    } finally {
      state.pending = null;
    }
    return state.present;
  })();
  return state.pending;
};

const _features = (me) => {
  const requests = me?.requests || {};
  const media = me?.media || {};
  const routes = media.bookRoutes && typeof media.bookRoutes === "object" ? Object.values(media.bookRoutes) : [];
  return Object.freeze({
    requests: requests.connected === true,
    canRequest: requests.connected === true && requests.canRequest === true,
    allow4k: requests.allow4k === true,
    music: media.music === true,
    books: media.books === true,
    bookApps: [...new Set(routes.map((r) => BOOK_APPS[r]).filter(Boolean))],
    admin: me?.isAdmin === true,
  });
};

const signIn = (ctx) => {
  if (_session.pending) return _session.pending;
  const state = _session;
  state.pending = (async () => {
    try {
      const known = keyKind() === "personal" ? { Id: keyOwner().id } : null;
      const [user, me] = await Promise.all([known || seedyUser(ctx, "/Users/Me"), seedyUser(ctx, "/Seedy/Me")]);
      if (normalizeId(user?.Id) !== config().userId) throw new SeedyAuthError("the Seedy sign-in belongs to another user");
      Object.assign(state, { features: _features(me), failures: 0, until: Date.now() + STATE_TTL_MS });
    } catch (err) {
      if (state !== _session || err?.counted) return state.features;
      if (err instanceof SeedyAuthError) _sessionFailed(err);
      else {
        _later(state);
        console.debug(`[${NS}] Seedy sign-in check failed: ${err?.message || err}`);
      }
    } finally {
      state.pending = null;
    }
    return state.features;
  })();
  return state.pending;
};

const _tried = (state) => state.until > 0;

const _stale = (state) => Date.now() >= state.until;

const _refresh = async (ctx) => {
  if (keyStale()) await checkKey(ctx);
  const present = _stale(_detect) ? await detect(ctx) : _detect.present;
  if (!present || !userToken() || !config().userId) return;
  if (_stale(_session)) await signIn(ctx);
};

const _due = () => keyStale() || _stale(_detect) || Boolean(userToken() && _detect.present && _stale(_session));

const _firstTime = () => !keyTried() || !_tried(_detect) || Boolean(userToken() && _detect.present && !_tried(_session));

const _refreshOnce = (ctx) => {
  if (_refreshing) return _refreshing;
  const run = _refresh(ctx)
    .catch(() => {})
    .finally(() => {
      if (_refreshing === run) _refreshing = null;
    });
  _refreshing = run;
  return run;
};

export const seedyInfo = async (ctx) => {
  if (!hasServer() || typeof ctx?.fetch !== "function") return NONE;
  if (_firstTime()) await _refreshOnce(ctx);
  else if (_due()) _refreshOnce(ctx);
  return seedyKnown();
};

export const seedyKnown = () =>
  _detect.present ? { present: true, version: _detect.version, session: userToken() ? _session.features : null } : NONE;

export const warmSeedy = (ctx) => {
  if (!hasServer() || typeof ctx?.fetch !== "function") return Promise.resolve();
  if (_refreshing) return _refreshing;
  return _due() ? _refreshOnce(ctx) : Promise.resolve();
};

export const orPlain = async (label, seedyFn, plainFn) => {
  try {
    return await seedyFn();
  } catch (err) {
    console.debug(`[${NS}] Seedy ${label} failed, using Jellyfin: ${err?.message || err}`);
    return plainFn();
  }
};

export const canRequestTitles = (session = seedyKnown().session) => hasSeerr() || session?.canRequest === true;

export const canListRequests = (session = seedyKnown().session) =>
  hasSeerr() || Boolean(session && (session.requests || session.music || session.books));
