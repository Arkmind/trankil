import { PUBLIC_OVERPASS_HOST, config, userAgent } from "../config.js";
import { parseSpec } from "./words.js";

// Places of a filter set in a box, from the Overpass API, cached by grid cells of 0.02° for a day. The public server
// (overpass-api.de) asks for light use: one request at a time from here, a second apart, at most DAILY_QUOTA a day,
// and a pause after it says it is full (429, a 502/503/504 gateway answer, a timeout): 10 s, doubling while it stays
// full (as its 502 page asks), back to nothing after an answer.

export const CELL_DEG = 0.02;
export const CELL_TTL_MS = 24 * 60 * 60 * 1000;
export const QUOTA_TTL_MS = 2 * 24 * 60 * 60 * 1000;
export const DAILY_QUOTA = 5000;
export const MAX_SIDE_CELLS = 16;
export const PUBLIC_INTERVAL_MS = 1000;
export const PAUSE_MS = 10000;
export const MAX_PAUSE_MS = 5 * 60 * 1000;
export const TIMEOUT_MS = 15000;
const PRIVATE_PARALLEL = 4;
const MAX_WAITING = 8;
const MAX_RECTS = 3;
const MAX_BODY_BYTES = 24 * 1024 * 1024;
const MAX_NAME = 120;
const CACHE_VERSION = "o1";
const BUSY_STATUS = new Set([429, 502, 503, 504]);
const KEEP_TAGS = [
  "amenity", "shop", "tourism", "leisure", "railway", "public_transport", "highway", "historic", "office", "craft",
  "healthcare", "aeroway", "natural", "landuse", "station", "subway", "tram", "train", "bus", "religion", "sport",
  "cuisine", "opening_hours", "addr:country", "name:fr",
];
const MAX_TAG = 255;
const OSM_TYPES = new Set(["node", "way", "relation"]);

const fail = (code, message = code) => Object.assign(new Error(message), { code });

const _sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const _state = { active: 0, waiting: [], next: 0, pausedUntil: 0, strikes: 0, day: { key: "", count: 0 } };
const _inflight = new Map();

export const resetOverpass = () => {
  for (const wake of _state.waiting) wake(false);
  Object.assign(_state, { active: 0, waiting: [], next: 0, pausedUntil: 0, strikes: 0, day: { key: "", count: 0 } });
  _inflight.clear();
};

export const isPublicOverpass = () => {
  try {
    return new URL(config.overpassUrl).hostname === PUBLIC_OVERPASS_HOST;
  } catch {
    return false;
  }
};

export const overpassAttribution = () => ({
  text: "Overpass API · © OpenStreetMap contributors",
  href: isPublicOverpass() ? "https://overpass-api.de/" : "https://www.openstreetmap.org/copyright",
});

// ---- Grid

const _idx = (deg) => Math.floor(Math.round((deg / CELL_DEG) * 1e6) / 1e6);
const _edge = (i) => Number((i * CELL_DEG).toFixed(2));

// The grid cells a box touches, as an inclusive index range; null when it spans more than MAX_SIDE_CELLS a side.
export const cellRange = ({ west, south, east, north }) => {
  const x0 = _idx(west);
  const y0 = _idx(south);
  const x1 = Math.max(x0, Math.ceil(Math.round((east / CELL_DEG) * 1e6) / 1e6) - 1);
  const y1 = Math.max(y0, Math.ceil(Math.round((north / CELL_DEG) * 1e6) / 1e6) - 1);
  if (x1 - x0 + 1 > MAX_SIDE_CELLS || y1 - y0 + 1 > MAX_SIDE_CELLS) return null;
  return { x0, y0, x1, y1 };
};

export const cellsOf = ({ x0, y0, x1, y1 }) => {
  const out = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push({ x, y });
  return out;
};

export const rectBox = ({ x0, y0, x1, y1 }) => ({ west: _edge(x0), south: _edge(y0), east: _edge(x1 + 1), north: _edge(y1 + 1) });

// The missing cells as few rectangles: their bounding rectangle when it is mostly missing anyway, else row runs
// stacked into rectangles (at most MAX_RECTS, past which the bounding rectangle is cheaper in requests).
export const planRects = (missing) => {
  if (!missing.length) return [];
  const xs = missing.map((c) => c.x);
  const ys = missing.map((c) => c.y);
  const bound = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  const area = (bound.x1 - bound.x0 + 1) * (bound.y1 - bound.y0 + 1);
  if (area <= 2 * missing.length) return [bound];
  const rows = new Map();
  for (const c of missing) rows.set(c.y, [...(rows.get(c.y) || []), c.x]);
  const rects = [];
  for (const y of [...rows.keys()].sort((a, b) => a - b)) {
    const row = rows.get(y).sort((a, b) => a - b);
    for (let i = 0; i < row.length; ) {
      let j = i;
      while (j + 1 < row.length && row[j + 1] === row[j] + 1) j++;
      const run = { x0: row[i], x1: row[j] };
      const above = rects.find((r) => r.y1 === y - 1 && r.x0 === run.x0 && r.x1 === run.x1);
      if (above) above.y1 = y;
      else rects.push({ ...run, y0: y, y1: y });
      i = j + 1;
    }
  }
  return rects.length > MAX_RECTS ? [bound] : rects;
};

// ---- Query

const _num = (n) => String(Number(n.toFixed(6)));

const _cond = ({ k, op, v }) => {
  if (op === "has") return `["${k}"]`;
  if (op === "!=") return `["${k}"!="${v[0]}"]`;
  if (op === "~") return `["${k}"~"${v.join("|")}",i]`;
  return v.length === 1 ? `["${k}"="${v[0]}"]` : `["${k}"~"^(${v.join("|")})$"]`;
};

export const overpassQuery = (key, box) => {
  const clauses = parseSpec(key);
  if (!clauses) throw fail("bad-request", "bad filter set");
  const area = [box.south, box.west, box.north, box.east].map(_num).join(",");
  return `[out:json][timeout:15];(${clauses.map((c) => `nwr${c.map(_cond).join("")}["name"](${area});`).join("")});out center tags;`;
};

const _tags = (raw) => {
  const out = {};
  for (const k of KEEP_TAGS) if (typeof raw[k] === "string" && raw[k]) out[k] = raw[k].slice(0, MAX_TAG);
  return out;
};

// An Overpass element as the few fields the map needs; null for anything without a name or a position.
export const toRecord = (el) => {
  if (!el || !OSM_TYPES.has(el.type) || !Number.isSafeInteger(el.id) || el.id <= 0) return null;
  const tags = el.tags && typeof el.tags === "object" ? el.tags : {};
  const name = typeof tags.name === "string" ? tags.name.replace(/\s+/g, " ").trim().slice(0, MAX_NAME) : "";
  const lat = Number(el.type === "node" ? el.lat : el.center?.lat);
  const lon = Number(el.type === "node" ? el.lon : el.center?.lon);
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { osm: `${el.type}/${el.id}`, name, lat: Number(lat.toFixed(7)), lon: Number(lon.toFixed(7)), tags: _tags(tags) };
};

// ---- Gate: the public server's limits

const _today = () => new Date().toISOString().slice(0, 10);

const _quotaLeft = async (env) => {
  const key = _today();
  if (_state.day.key !== key) _state.day = { key, count: Number(await env.quota?.get(key)) || 0 };
  return _state.day.count < DAILY_QUOTA;
};

const _useQuota = async (env) => {
  _state.day.count++;
  await env.quota?.set(_state.day.key, _state.day.count, QUOTA_TTL_MS);
};

const _paused = () => Date.now() < _state.pausedUntil;

export const overpassPaused = () => isPublicOverpass() && _paused();

function _strike(pub) {
  if (!pub) return;
  _state.strikes++;
  _state.pausedUntil = Date.now() + Math.min(MAX_PAUSE_MS, PAUSE_MS * 2 ** (_state.strikes - 1));
}

const _acquire = async (pub) => {
  if (pub && _paused()) throw fail("busy", "Overpass paused");
  if (_state.active < (pub ? 1 : PRIVATE_PARALLEL)) _state.active++;
  else {
    if (_state.waiting.length >= MAX_WAITING) throw fail("busy", "Overpass queue full");
    const ok = await new Promise((resolve) => _state.waiting.push(resolve));
    if (!ok) throw fail("busy", "Overpass reset");
  }
  if (!pub) return;
  const wait = _state.next - Date.now();
  if (wait > 0) await _sleep(wait);
  _state.next = Date.now() + PUBLIC_INTERVAL_MS;
};

function _release() {
  const next = _state.waiting.shift();
  if (next) next(true);
  else _state.active = Math.max(0, _state.active - 1);
}

// A timeout counts towards the pause; a download nobody waits for any more (cancel) is just dropped.
const _failed = (err, pub, cancel) => {
  if (cancel?.aborted) return fail("aborted");
  const timeout = err?.name === "TimeoutError";
  if (timeout) _strike(pub);
  return fail(timeout ? "busy" : "upstream", err?.message || "fetch failed");
};

const _download = async (env, query, pub, cancel = null) => {
  if (typeof env?.fetch !== "function") throw fail("upstream", "fetch is missing");
  const url = `${config.overpassUrl}?${new URLSearchParams({ data: query })}`;
  const signal = cancel ? AbortSignal.any([AbortSignal.timeout(TIMEOUT_MS), cancel]) : AbortSignal.timeout(TIMEOUT_MS);
  let res;
  try {
    res = await env.fetch(url, { headers: { Accept: "application/json", "User-Agent": userAgent() }, signal });
  } catch (err) {
    throw _failed(err, pub, cancel);
  }
  if (BUSY_STATUS.has(res.status)) {
    await res.body?.cancel().catch(() => {});
    _strike(pub);
    throw fail("busy", `HTTP ${res.status} from Overpass`);
  }
  if (!res.ok || Number(res.headers.get("content-length")) > MAX_BODY_BYTES) {
    await res.body?.cancel().catch(() => {});
    throw fail("upstream", `HTTP ${res.status} from Overpass`);
  }
  let text;
  try {
    text = await res.text();
  } catch (err) {
    throw _failed(err, pub, cancel);
  }
  if (text.length > MAX_BODY_BYTES) throw fail("upstream", "Overpass answer too large");
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw fail("upstream", "Overpass answer is not JSON");
  }
  if (typeof body?.remark === "string" && /error|timed out|out of memory/i.test(body.remark)) throw fail("upstream", body.remark.slice(0, 120));
  if (!Array.isArray(body?.elements)) throw fail("upstream", "Overpass answer has no elements");
  _state.strikes = 0;
  return body.elements;
};

// One upstream request for one rectangle of cells, once every requester still wants it.
const _fetchRect = async (env, key, rect, job) => {
  const pub = isPublicOverpass();
  await _acquire(pub);
  try {
    if (!job.wanted()) throw fail("aborted");
    if (pub && _paused()) throw fail("busy", "Overpass paused");
    if (pub && !(await _quotaLeft(env))) throw fail("quota");
    if (pub) await _useQuota(env);
    const elements = await _download(env, overpassQuery(key, rectBox(rect)), pub, job.controller.signal);
    const byCell = new Map(cellsOf(rect).map((c) => [`${c.x},${c.y}`, []]));
    const seen = new Set();
    for (const el of elements) {
      const rec = toRecord(el);
      if (!rec || seen.has(rec.osm)) continue;
      seen.add(rec.osm);
      byCell.get(`${_idx(rec.lon)},${_idx(rec.lat)}`)?.push(rec);
    }
    await Promise.all([...byCell].map(([cell, list]) => env.cells?.set(_cacheKey(key, cell), list, CELL_TTL_MS)));
    return byCell;
  } finally {
    _release();
  }
};

const _cacheKey = (key, cell) => `${CACHE_VERSION}|${config.overpassUrl}|${key}|${cell}`;

const _wanted = (signals) => () => !signals.length || signals.some((s) => !s || !s.aborted);

// Each requester's signal joins the job; when the last one still waiting leaves, the download is cancelled.
function _join(job, signal) {
  job.signals.push(signal);
  signal?.addEventListener?.("abort", () => !job.wanted() && job.controller.abort(), { once: true });
}

// Every place of the filter set in the cells of a range: cached cells first, cells another request is already
// fetching shared, the rest fetched in as few requests as planRects allows.
export const placesIn = async (env, key, range, signal = null) => {
  const cells = cellsOf(range);
  const found = new Map();
  const missing = [];
  for (const c of cells) {
    const id = `${c.x},${c.y}`;
    const hit = await env.cells?.get(_cacheKey(key, id));
    if (Array.isArray(hit)) found.set(id, hit);
    else missing.push(c);
  }
  const waits = [];
  const fresh = [];
  for (const c of missing) {
    const id = `${c.x},${c.y}`;
    const shared = _inflight.get(_cacheKey(key, id));
    if (shared) {
      _join(shared.job, signal);
      waits.push(shared.promise.then((list) => found.set(id, list)));
    } else fresh.push(c);
  }
  for (const rect of planRects(fresh)) {
    const job = { signals: [], wanted: null, controller: new AbortController() };
    job.wanted = _wanted(job.signals);
    _join(job, signal);
    const run = _fetchRect(env, key, rect, job);
    const mine = fresh.filter((c) => c.x >= rect.x0 && c.x <= rect.x1 && c.y >= rect.y0 && c.y <= rect.y1);
    for (const c of mine) {
      const id = `${c.x},${c.y}`;
      const ck = _cacheKey(key, id);
      const promise = run.then((byCell) => byCell.get(id) || []);
      promise.catch(() => {});
      _inflight.set(ck, { promise, job });
      waits.push(promise.then((list) => found.set(id, list)));
    }
    run.catch(() => {}).finally(() => {
      for (const c of mine) {
        const ck = _cacheKey(key, `${c.x},${c.y}`);
        if (_inflight.get(ck)?.job === job) _inflight.delete(ck);
      }
    });
  }
  await Promise.all(waits);
  return cells.flatMap((c) => found.get(`${c.x},${c.y}`) || []);
};
