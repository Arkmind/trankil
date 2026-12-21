import { fetchJson } from "../../_kit/kit.js";
import { userAgent } from "../config.js";
import { PLACES_TTL_MS, lookupArea as areaSearch, lookupOsm as osmLookup, outlineOsm } from "../geocode.js";

const FOLDER = "trankil-maps";
const FETCH_TIMEOUT_MS = 6000;
const MAX_PARALLEL = 4;
const MAX_WAITING = 24;

export const PLACE_TTL_MS = 60 * 60 * 1000;
export const WIKI_TTL_MS = 24 * 60 * 60 * 1000;
export const PHOTOS_TTL_MS = 24 * 60 * 60 * 1000;
export const REVIEWS_TTL_MS = 10 * 60 * 1000;
export const SUBJECTS_TTL_MS = 24 * 60 * 60 * 1000;

export const env = { fetch: null, sign: null, place: null, wiki: null, photos: null, reviews: null, subjects: null, lookup: null, photoIds: null, photoBase: "/api/plugin/trankil-maps/photo" };

const _memory = (ttl) => {
  const store = new Map();
  return {
    get: async (key) => {
      const hit = store.get(key);
      if (!hit || hit.until < Date.now()) return null;
      return hit.value;
    },
    set: async (key, value) => void store.set(key, { value, until: Date.now() + ttl }),
    delete: async (key) => void store.delete(key),
  };
};

// Called from index.js's init with degoog's plugin context: keeps its fetch, image signer and caches.
export function initPlace(ctx) {
  if (!ctx) return;
  const folder = ctx.pluginId || ctx.id || FOLDER;
  const cache = (what, ttl) => ctx.useCache?.(`ext:${folder}:${what}`, ttl) ?? env[what] ?? _memory(ttl);
  env.fetch = typeof ctx.fetch === "function" ? ctx.fetch : env.fetch;
  env.sign = typeof ctx.signProxyUrl === "function" ? ctx.signProxyUrl : null;
  env.place = cache("place", PLACE_TTL_MS);
  env.photoIds = cache("photo-ids", 2 * PHOTOS_TTL_MS);
  env.photoBase = ctx.routeUrl?.("photo") ?? `/api/plugin/${folder}/photo`;
  env.wiki = cache("wiki", WIKI_TTL_MS);
  env.photos = cache("photos", PHOTOS_TTL_MS);
  env.reviews = cache("reviews", REVIEWS_TTL_MS);
  env.subjects = cache("subjects", SUBJECTS_TTL_MS);
  env.lookup = cache("lookup", PLACES_TTL_MS);
}

export const failure = (message, status) => Object.assign(new Error(message), { status });

const _gates = new Map();

const _acquire = (name) => {
  const gate = _gates.get(name) ?? { active: 0, waiting: [] };
  _gates.set(name, gate);
  if (gate.active < MAX_PARALLEL) {
    gate.active++;
    return Promise.resolve(gate);
  }
  if (gate.waiting.length >= MAX_WAITING) return Promise.reject(failure(`${name} is busy`, 429));
  return new Promise((resolve) => gate.waiting.push(() => resolve(gate)));
};

function _release(gate) {
  const next = gate.waiting.shift();
  if (next) next();
  else gate.active--;
}

export const gated = async (name, run) => {
  const gate = await _acquire(name);
  try {
    return await run();
  } finally {
    _release(gate);
  }
};

export const resetPlace = () => {
  _gates.clear();
  _inflight.clear();
};

// A JSON GET to a public service: degoog's fetch, our User-Agent, a timeout and at most a few at once per service.
export const getJson = (service, url, { timeoutMs = FETCH_TIMEOUT_MS } = {}) => {
  if (typeof env.fetch !== "function") return Promise.reject(failure("No fetch from init", 502));
  return gated(service, () =>
    fetchJson(env, url, { headers: { "User-Agent": userAgent() }, signal: AbortSignal.timeout(timeoutMs) }),
  );
};

const _inflight = new Map();

// Cached and de-duplicated: one upstream call per key while it runs, then the cache answers.
export const remember = async (cache, key, run) => {
  const hit = await cache?.get(key);
  if (hit !== null && hit !== undefined) return hit;
  const tag = `${key}`;
  if (_inflight.has(tag)) return _inflight.get(tag);
  const job = (async () => {
    const value = await run();
    if (value !== undefined) await cache?.set(key, value);
    return value;
  })();
  _inflight.set(tag, job);
  try {
    return await job;
  } finally {
    _inflight.delete(tag);
  }
};

export const lookupOsm = (osm, lang) =>
  typeof env.fetch === "function" ? osmLookup(osm, { fetch: env.fetch, cache: env.place, lang }) : Promise.reject(failure("No fetch from init", 502));

export const lookupArea = (what, box, ref) => areaSearch({ fetch: env.fetch, cache: env.lookup }, what, box, ref, "");

// Same-origin URL for a picture: degoog's signed image proxy, only for URLs the caller has allowlisted.
export const signImage = (url) => (typeof env.sign === "function" && url ? env.sign(url) : "");

export const outlineOf = (osm, bbox) =>
  typeof env.fetch === "function" ? outlineOsm(osm, { fetch: env.fetch, cache: env.lookup, bbox }) : Promise.reject(failure("No fetch from init", 502));
