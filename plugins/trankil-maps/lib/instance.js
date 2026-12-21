import { fetchJson } from "../_kit/kit.js";
import { userAgent } from "./config.js";

// Where this server is, from its public IP (ipinfo.io, as the weather widgets do), at most once a day. Used only as the
// default area for a search that names a kind of place and no place ("restaurant"), when the visitor's browser has no
// map view to search in yet. Nothing about the visitor is sent: the request comes from the server, about the server.
const INSTANCE_GEO_API = "https://ipinfo.io/json";
const DAY_MS = 24 * 60 * 60 * 1000;
const FAIL_RETRY_MS = 10 * 60 * 1000;

let _memo = { at: 0, place: null, failedAt: 0 };

export const resetInstancePlace = () => {
  _memo = { at: 0, place: null, failedAt: 0 };
};

export const instancePlace = async ({ fetch, cache } = {}) => {
  const now = Date.now();
  if (_memo.place && now - _memo.at < DAY_MS) return _memo.place;
  if (_memo.failedAt && now - _memo.failedAt < FAIL_RETRY_MS) return null;
  const key = `instance:${new Date(now).toISOString().slice(0, 10)}`;
  const hit = await cache?.get(key);
  if (hit && Number.isFinite(hit.lat) && Number.isFinite(hit.lon)) {
    _memo = { at: now, place: hit, failedAt: 0 };
    return hit;
  }
  try {
    const data = await fetchJson({ fetch }, INSTANCE_GEO_API, { headers: { "User-Agent": userAgent() } });
    const [lat, lon] = String(data?.loc ?? "").split(",").map(Number);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Error("no location");
    const place = { lat, lon, name: String(data?.city || "") };
    await cache?.set(key, place, DAY_MS);
    _memo = { at: now, place, failedAt: 0 };
    return place;
  } catch (err) {
    console.debug(`[trankil-maps] server location unavailable: ${err?.message || err}`);
    _memo = { ..._memo, failedAt: now };
    return null;
  }
};
