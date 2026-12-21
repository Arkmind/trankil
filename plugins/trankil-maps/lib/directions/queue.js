import { userAgent } from "../config.js";

const MAX_BODY_BYTES = 4 * 1024 * 1024;

export const fail = (code, message = code) => Object.assign(new Error(message), { code });

const _sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const makeThrottle = (maxQueueMs) => {
  let next = 0;
  const take = async (intervalMs) => {
    const now = Date.now();
    const at = Math.max(now, next);
    if (at - now > maxQueueMs) throw fail("busy");
    next = at + intervalMs;
    if (at > now) await _sleep(at - now);
  };
  take.reset = () => {
    next = 0;
  };
  return take;
};

export const once = () => {
  const inflight = new Map();
  const run = async (key, task) => {
    if (inflight.has(key)) return inflight.get(key);
    const promise = task();
    inflight.set(key, promise);
    try {
      return await promise;
    } finally {
      inflight.delete(key);
    }
  };
  run.reset = () => inflight.clear();
  return run;
};

export const getJson = async (env, url, timeoutMs) => {
  if (typeof env?.fetch !== "function") throw fail("upstream", "fetch is missing");
  let res;
  try {
    res = await env.fetch(url, {
      headers: { Accept: "application/json", "User-Agent": userAgent() },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw fail("upstream", err?.message || "fetch failed");
  }
  if (res.status === 429) {
    await res.body?.cancel().catch(() => {});
    throw fail("busy", `HTTP 429 from ${new URL(url).host}`);
  }
  const size = Number(res.headers.get("content-length"));
  if (size > MAX_BODY_BYTES) {
    await res.body?.cancel().catch(() => {});
    throw fail("upstream", "response too large");
  }
  const text = await res.text();
  if (text.length > MAX_BODY_BYTES) throw fail("upstream", "response too large");
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  return { status: res.status, ok: res.ok, body };
};

export const coordKey = ([lat, lon], decimals = 4) => `${lat.toFixed(decimals)},${lon.toFixed(decimals)}`;

export const roundCoord = ([lat, lon], decimals = 4) => [Number(lat.toFixed(decimals)), Number(lon.toFixed(decimals))];
