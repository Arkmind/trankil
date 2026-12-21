import { config, userAgent } from "../config.js";
import { boxAround, distanceM } from "../geo.js";
import { env, failure, lookupArea, lookupOsm } from "./env.js";
import { forgetReviews, knownPlace, nameKey, parseSubject, reviewSubject } from "./reviews.js";

export const MAX_BODY_BYTES = 8 * 1024;
export const MAX_SKEW_S = 60 * 60;
export const MATCH_RADIUS_M = 100;
const MAX_OPINION = 1000;
const MAX_NICKNAME = 60;
const MAX_CLIENT_ID = 300;
const SUBMIT_TIMEOUT_MS = 10000;
const SUBMIT_WINDOW_MS = 10 * 60 * 1000;
const SUBMIT_BUDGET = 60;
const B64URL = /^[A-Za-z0-9_-]+$/;
const HEADER_KEYS = new Set(["alg", "typ", "kid", "jwk", "enc"]);
const JWK_KEYS = new Set(["kty", "crv", "x", "y", "ext", "key_ops", "alg"]);
const PAYLOAD_KEYS = new Set(["iat", "sub", "rating", "opinion", "metadata"]);
const METADATA_KEYS = new Set(["nickname", "client_id", "osm_id", "language", "is_personal_experience"]);
const PEM = /^-----BEGIN PUBLIC KEY-----([A-Za-z0-9+/=\s]{80,200})-----END PUBLIC KEY-----$/;
const OSM_ID = /^(node|way|relation)\/([1-9]\d{0,14})(\/\d{1,6})?$/;
const LANGUAGE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}$/;

const _reject = (reason) => failure(reason, 400);

const _b64 = (part) => {
  const text = part.replace(/-/g, "+").replace(/_/g, "/");
  return new Uint8Array(Buffer.from(text + "=".repeat((4 - (text.length % 4)) % 4), "base64"));
};

const _object = (part, reason) => {
  try {
    const value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(_b64(part)));
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch {}
  throw _reject(reason);
};

const _jwk = (raw) => {
  let jwk = raw;
  if (typeof raw === "string") {
    if (raw.length > 400) throw _reject("header");
    try {
      jwk = JSON.parse(raw);
    } catch {
      throw _reject("header");
    }
  }
  if (!jwk || typeof jwk !== "object" || Array.isArray(jwk)) throw _reject("header");
  if (Object.keys(jwk).some((k) => !JWK_KEYS.has(k))) throw _reject("header");
  if (jwk.kty !== "EC" || jwk.crv !== "P-256") throw _reject("header");
  if (typeof jwk.x !== "string" || typeof jwk.y !== "string" || !B64URL.test(jwk.x) || !B64URL.test(jwk.y)) throw _reject("header");
  if (_b64(jwk.x).length !== 32 || _b64(jwk.y).length !== 32) throw _reject("header");
  if (jwk.alg !== undefined && jwk.alg !== "ES256") throw _reject("header");
  if (jwk.ext !== undefined && typeof jwk.ext !== "boolean") throw _reject("header");
  if (jwk.key_ops !== undefined && !(Array.isArray(jwk.key_ops) && jwk.key_ops.length === 1 && jwk.key_ops[0] === "verify")) {
    throw _reject("header");
  }
  return { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y };
};

const _spki = (kid) => {
  const m = typeof kid === "string" && kid.length <= 400 ? kid.trim().match(PEM) : null;
  if (!m) throw _reject("header");
  const body = m[1].replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(body)) throw _reject("header");
  return new Uint8Array(Buffer.from(body, "base64"));
};

const _header = async (h) => {
  if (Object.keys(h).some((k) => !HEADER_KEYS.has(k))) throw _reject("header");
  if (h.alg !== "ES256") throw _reject("header");
  if (h.typ !== undefined && h.typ !== "JWT") throw _reject("header");
  if (h.enc !== undefined && h.enc !== "utf-8") throw _reject("header");
  const jwk = _jwk(h.jwk);
  let fromKid;
  try {
    const key = await crypto.subtle.importKey("spki", _spki(h.kid), { name: "ECDSA", namedCurve: "P-256" }, true, ["verify"]);
    fromKid = await crypto.subtle.exportKey("jwk", key);
  } catch (err) {
    if (err?.status) throw err;
    throw _reject("header");
  }
  if (fromKid.x !== jwk.x || fromKid.y !== jwk.y) throw _reject("header");
  return crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
};

const _metadata = (meta) => {
  if (meta === undefined) return {};
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) throw _reject("payload");
  for (const [key, value] of Object.entries(meta)) {
    if (!METADATA_KEYS.has(key)) throw _reject("payload");
    if (key === "is_personal_experience" && typeof value !== "boolean") throw _reject("payload");
    if (key !== "is_personal_experience" && typeof value !== "string") throw _reject("payload");
  }
  const nick = meta.nickname;
  if (nick !== undefined && (!nick.trim() || [...nick].length > MAX_NICKNAME || /[\u0000-\u001f\u007f]/.test(nick))) throw _reject("payload");
  if (meta.client_id !== undefined) {
    let ok = meta.client_id.length <= MAX_CLIENT_ID;
    try {
      const url = new URL(meta.client_id);
      ok = ok && (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
    } catch {
      ok = false;
    }
    if (!ok) throw _reject("payload");
  }
  if (meta.language !== undefined && !LANGUAGE.test(meta.language)) throw _reject("payload");
  if (meta.osm_id !== undefined && !OSM_ID.test(meta.osm_id)) throw _reject("payload");
  return meta;
};

const _payload = (p, now) => {
  if (Object.keys(p).some((k) => !PAYLOAD_KEYS.has(k))) throw _reject("payload");
  if (!Number.isInteger(p.iat) || Math.abs(p.iat - now) > MAX_SKEW_S) throw _reject("iat");
  if (!Number.isInteger(p.rating) || p.rating < 0 || p.rating > 100) throw _reject("rating");
  if (p.opinion !== undefined && (typeof p.opinion !== "string" || [...p.opinion].length > MAX_OPINION)) throw _reject("opinion");
  const subject = typeof p.sub === "string" ? parseSubject(p.sub) : null;
  if (!subject) throw _reject("subject");
  return { subject, metadata: _metadata(p.metadata) };
};

const _matches = (place, subject) =>
  Boolean(place) &&
  [place.tags?.name, place.namedetails?.name, place.name].some((n) => n && nameKey(n) === nameKey(subject.name)) &&
  distanceM({ lat: Number(place.lat), lon: Number(place.lon) }, subject) <= MATCH_RADIUS_M;

const _upstream = (err) =>
  err?.status === 429 || err?.code === "busy" || /busy/i.test(String(err?.message)) ? failure("busy", 429) : failure("upstream", 502);

const _byOsm = async (osm, subject) => {
  try {
    const place = await lookupOsm(osm, "");
    return _matches(place, subject) ? place : null;
  } catch (err) {
    throw _upstream(err);
  }
};

// The subject must name a real place: the one its osm_id names, the one a place page served it for, or one the place
// search finds under that name within 100 m.
export const findPlace = async (sub, subject, metadata = {}) => {
  if (metadata.osm_id) return _byOsm(metadata.osm_id.replace(OSM_ID, "$1/$2"), subject);
  const known = await knownPlace(sub);
  if (_matches(known, subject)) return known;
  try {
    const found = await lookupArea(subject.name, boxAround(subject, MATCH_RADIUS_M * 1.5), { lat: subject.lat, lon: subject.lon });
    return (found?.places || []).find((p) => _matches(p, subject)) || null;
  } catch (err) {
    throw _upstream(err);
  }
};

// Checks a signed review the browser built (compact JWS, ES256) and returns what to forward. Throws a 400 with the
// reason otherwise; nothing else ever reaches Mangrove.
export const checkReview = async (jwt, now = Math.floor(Date.now() / 1000)) => {
  const parts = jwt.split(".");
  if (parts.length !== 3 || !parts.every((p) => p && B64URL.test(p))) throw _reject("format");
  const header = _object(parts[0], "header");
  const payload = _object(parts[1], "payload");
  const key = await _header(header);
  const signature = _b64(parts[2]);
  if (signature.length !== 64) throw _reject("signature");
  const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const valid = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, signature, signed).catch(() => false);
  if (!valid) throw _reject("signature");
  const { subject, metadata } = _payload(payload, now);
  return { sub: payload.sub, subject, metadata };
};

let _window = { start: 0, count: 0 };

export const resetSubmit = () => {
  _window = { start: 0, count: 0 };
};

const _takeBudget = () => {
  const now = Date.now();
  if (now - _window.start >= SUBMIT_WINDOW_MS) _window = { start: now, count: 0 };
  if (_window.count >= SUBMIT_BUDGET) return false;
  _window.count++;
  return true;
};

export const forwardReview = async (jwt, place) => {
  if (typeof env.fetch !== "function") throw failure("upstream", 502);
  if (!_takeBudget()) throw failure("busy", 429);
  let res;
  try {
    res = await env.fetch(`${config.reviewsUrl}/submit`, {
      method: "POST",
      headers: { "Content-Type": "text/plain; charset=utf-8", "User-Agent": userAgent(), Accept: "application/json, text/plain" },
      body: jwt,
      signal: AbortSignal.timeout(SUBMIT_TIMEOUT_MS),
    });
  } catch {
    throw failure("upstream", 502);
  }
  await res.body?.cancel?.().catch(() => {});
  if (res.ok) {
    const own = reviewSubject(place);
    if (own) await forgetReviews(own);
    return true;
  }
  console.debug(`[trankil-maps] review refused by Mangrove: ${res.status}`);
  if (res.status === 429) throw failure("busy", 429);
  if (res.status >= 400 && res.status < 500) throw failure("rejected", 400);
  throw failure("upstream", 502);
};
