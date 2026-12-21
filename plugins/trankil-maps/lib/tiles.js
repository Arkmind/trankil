import { config, tileHostList, userAgent } from "./config.js";

export const TILE_STORE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const TILE_MIN_FRESH_MS = 7 * 24 * 60 * 60 * 1000;
export const BROWSER_MAX_AGE_S = 24 * 60 * 60;
const MAX_TILE_BYTES = 512 * 1024;
const FETCH_TIMEOUT_MS = 8000;
const MAX_PARALLEL = 8;
const WINDOW_MS = 60 * 1000;
const MAX_WAIT_MS = 4000;
const PLACEHOLDER = /\{([a-z]+)\}/g;
const KNOWN_PLACEHOLDERS = new Set(["z", "x", "y", "key"]);
const TILE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

const _hostMatches = (host, pattern) =>
  pattern.startsWith("*.") ? host.endsWith(pattern.slice(1)) && host.length > pattern.length - 1 : host === pattern;

export const parseTemplate = (raw, hosts = tileHostList()) => {
  const template = String(raw ?? "").trim();
  if (!template || template.length > 500) return null;
  const names = [...template.matchAll(PLACEHOLDER)].map((m) => m[1]);
  if (!["z", "x", "y"].every((n) => names.includes(n)) || !names.every((n) => KNOWN_PLACEHOLDERS.has(n))) return null;
  if (/[{}]/.test(template.replace(PLACEHOLDER, ""))) return null;
  try {
    const a = new URL(template.replace(PLACEHOLDER, "0"));
    const b = new URL(template.replace(PLACEHOLDER, "1"));
    if (a.host !== b.host || (a.protocol !== "https:" && a.protocol !== "http:") || a.username || a.password) return null;
    const host = a.hostname.toLowerCase();
    return hosts.some((p) => _hostMatches(host, p)) ? { template, host } : null;
  } catch {
    return null;
  }
};

const _int = (value, max) => (typeof value === "string" && /^(0|[1-9]\d{0,6})$/.test(value) && Number(value) <= max ? Number(value) : null);

export const parseTileParams = (params, maxZoom = config.tileMaxZoom) => {
  const z = _int(params.get("z"), maxZoom);
  if (z === null) return null;
  const n = 2 ** z;
  const x = _int(params.get("x"), n - 1);
  const y = _int(params.get("y"), n - 1);
  return x === null || y === null ? null : { z, x, y };
};

const _hash = (text) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
};

const _maxAgeMs = (headers) => {
  const cc = headers.get("cache-control") || "";
  const m = cc.match(/(?:^|,)\s*(?:s-maxage|max-age)\s*=\s*(\d+)/i);
  if (m) return Number(m[1]) * 1000;
  const expires = Date.parse(headers.get("expires") || "");
  return Number.isFinite(expires) ? Math.max(0, expires - Date.now()) : 0;
};

let _active = 0;
const _waiting = [];
// A token bucket: `tileBudget` downloads per minute, refilled continuously, so a visitor who zooms a few times in a row
// never empties it for a whole minute. Cached tiles never take a token.
let _bucket = { tokens: null, at: 0 };
const _inflight = new Map();

export const resetTiles = () => {
  _active = 0;
  _waiting.length = 0;
  _bucket = { tokens: null, at: 0 };
  _inflight.clear();
};

const _refill = () => {
  const now = Date.now();
  const cap = config.tileBudget;
  const rate = cap / WINDOW_MS;
  _bucket.tokens = _bucket.tokens === null ? cap : Math.min(cap, _bucket.tokens + (now - _bucket.at) * rate);
  _bucket.at = now;
  return rate;
};

// Takes a token, waiting a moment when the next one is close; false when the wait would be too long.
const _takeBudget = async (signal) => {
  const rate = _refill();
  if (_bucket.tokens < 1) {
    const wait = (1 - _bucket.tokens) / rate;
    if (wait > MAX_WAIT_MS) return false;
    await new Promise((resolve) => setTimeout(resolve, Math.ceil(wait)));
    if (signal?.aborted) throw _aborted();
    _refill();
    if (_bucket.tokens < 1) return false;
  }
  _bucket.tokens -= 1;
  return true;
};

const _aborted = () => Object.assign(new Error("Request cancelled"), { status: 499, aborted: true });

// Newest first: when a visitor zooms or pans, the tiles of the view they are looking at now jump ahead of the ones
// they already left. A request whose visitor went away leaves the queue without downloading anything.
const _acquire = (signal) => {
  if (signal?.aborted) return Promise.reject(_aborted());
  if (_active < MAX_PARALLEL) {
    _active++;
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const entry = { resolve, reject: null };
    const onAbort = () => {
      const i = _waiting.indexOf(entry);
      if (i >= 0) _waiting.splice(i, 1);
      reject(_aborted());
    };
    entry.resolve = () => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    _waiting.push(entry);
  });
};

function _release() {
  const next = _waiting.pop();
  if (next) next.resolve();
  else _active--;
}

export const tileUrl = (template, { z, x, y }) =>
  template.replace(PLACEHOLDER, (m, name) => (name === "key" ? encodeURIComponent(config.tileKey) : String({ z, x, y }[name])));

// A download slot first, then a token: a tile that waited in the queue and was cancelled costs nothing.
const _download = async (env, url, cached, referer, signal) => {
  const headers = { "User-Agent": userAgent(), Accept: "image/png,image/webp,image/jpeg;q=0.9,image/*;q=0.5" };
  if (referer) headers.Referer = referer;
  if (cached?.etag) headers["If-None-Match"] = cached.etag;
  if (cached?.lastModified) headers["If-Modified-Since"] = cached.lastModified;
  await _acquire(signal);
  try {
    if (!(await _takeBudget(signal))) return null;
    const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    const res = await env.fetch(url, { headers, signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    // Read the body inside the slot, so the next download starts only once this one is really done.
    const body = res.status === 304 ? null : new Uint8Array(await res.arrayBuffer());
    return { status: res.status, ok: res.ok, headers: res.headers, body };
  } catch (err) {
    if (signal?.aborted) throw _aborted();
    throw err;
  } finally {
    _release();
  }
};

const _fresh = (res) => Date.now() + Math.max(_maxAgeMs(res.headers), TILE_MIN_FRESH_MS);

const _fetchTile = async (env, key, url, cached, referer, signal) => {
  const res = await _download(env, url, cached, referer, signal);
  if (!res) {
    if (cached) return cached;
    throw Object.assign(new Error("Tile budget reached"), { status: 503 });
  }
  if (res.status === 304 && cached) {
    const entry = { ...cached, fresh: _fresh(res) };
    await env.cache?.set(key, entry, TILE_STORE_TTL_MS);
    return entry;
  }
  const type = String(res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!res.ok || !TILE_TYPES.has(type)) {
    if (cached) return cached;
    throw Object.assign(new Error(`Tile server answered ${res.status} ${type}`), { status: 502 });
  }
  const bytes = res.body ?? new Uint8Array();
  if (!bytes.length || bytes.length > MAX_TILE_BYTES) throw Object.assign(new Error("Tile size out of range"), { status: 502 });
  const entry = {
    b64: Buffer.from(bytes).toString("base64"),
    type,
    etag: res.headers.get("etag") || "",
    lastModified: res.headers.get("last-modified") || "",
    fresh: _fresh(res),
  };
  await env.cache?.set(key, entry, TILE_STORE_TTL_MS);
  return entry;
};

// Waits for `promise`, or rejects as soon as this caller's own request is cancelled.
const _untilAborted = (promise, signal) =>
  !signal
    ? promise
    : new Promise((resolve, reject) => {
        if (signal.aborted) return reject(_aborted());
        const onAbort = () => reject(_aborted());
        signal.addEventListener("abort", onAbort, { once: true });
        promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
      });

// Two visitors asking for the same tile share one download, which is cancelled only when every one of them has left.
export const getTile = async (env, tile, referer = "", signal = undefined) => {
  const parsed = parseTemplate(config.tileUrl);
  if (!parsed) throw Object.assign(new Error("Tile URL is not allowed"), { status: 404 });
  const key = `${_hash(parsed.template)}:${tile.z}/${tile.x}/${tile.y}`;
  const cached = await env.cache?.get(key);
  if (cached && cached.fresh > Date.now()) return cached;
  let shared = _inflight.get(key);
  if (!shared) {
    const controller = new AbortController();
    shared = { controller, waiters: 0, run: null };
    shared.run = _fetchTile(env, key, tileUrl(parsed.template, tile), cached, referer, controller.signal).finally(() => {
      if (_inflight.get(key) === shared) _inflight.delete(key);
    });
    shared.run.catch(() => {});
    _inflight.set(key, shared);
  }
  shared.waiters++;
  const leave = () => {
    shared.waiters--;
    if (shared.waiters <= 0) shared.controller.abort();
  };
  signal?.addEventListener("abort", leave, { once: true });
  try {
    return await _untilAborted(shared.run, signal);
  } finally {
    signal?.removeEventListener("abort", leave);
    if (!signal?.aborted) shared.waiters--;
  }
};

export const tileResponse = (entry) =>
  new Response(Buffer.from(entry.b64, "base64"), {
    status: 200,
    headers: {
      "Content-Type": entry.type,
      "Cache-Control": `public, max-age=${BROWSER_MAX_AGE_S}`,
      "X-Content-Type-Options": "nosniff",
    },
  });

const HOST_PATTERN = /^[a-z0-9.-]+(:\d{1,5})?$/i;

export const refererFor = (req) => {
  const base = String(process.env.DEGOOG_BASE_URL || "").trim();
  if (/^https?:\/\//i.test(base)) {
    try {
      const url = new URL(base);
      return `${url.origin}${url.pathname.replace(/\/*$/, "/")}`;
    } catch {}
  }
  try {
    const url = new URL(req.url);
    const host = String(req.headers.get("x-forwarded-host") || "").split(",")[0].trim();
    const proto = String(req.headers.get("x-forwarded-proto") || "").split(",")[0].trim().toLowerCase();
    const origin = HOST_PATTERN.test(host) ? `${proto === "http" || proto === "https" ? proto : url.protocol.slice(0, -1)}://${host}` : url.origin;
    return `${origin}/`;
  } catch {
    return "";
  }
};
