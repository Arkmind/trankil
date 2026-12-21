import { createHash } from "node:crypto";
import { fold } from "../../_kit/kit.js";
import { config } from "../config.js";
import { env, getJson } from "./env.js";
import { proxied } from "./images.js";

export const DEFAULT_UNCERTAINTY_M = 30;
export const MAX_UNCERTAINTY_M = 10000;
export const PAGE = 10;
export const REVIEWS_LICENSE = "CC BY 4.0";
export const REVIEWS_CREDIT = "https://mangrove.reviews/";
const FETCH_LIMIT = 100;
const MAX_NAME = 200;
const MAX_SUBJECT = 500;
const MAX_IMAGES = 4;
const MAX_NICKNAME = 60;
const MAX_IAT = 4102444800;
const COORD = /^-?\d{1,3}(\.\d{1,15})?$/;

const _coord = (n) => String(Number(Number(n).toFixed(7)));

// The OSM name tag, not the name in the visitor's language: every Mangrove client reviews "Kölner Dom", not its
// French or English name.
export const canonicalName = (place) =>
  String(place?.tags?.name || place?.namedetails?.name || place?.names?.name || place?.name || "")
    .replace(/\s+/g, " ")
    .trim();

// The geo URI Mangrove files a place's reviews under, written the way its own clients write it:
// geo:45.7710918,4.8679589?q=Al%20Forno&u=30.
export const reviewSubject = (place, { u = DEFAULT_UNCERTAINTY_M } = {}) => {
  const name = canonicalName(place);
  const lat = Number(place?.lat ?? place?.at?.[0]);
  const lon = Number(place?.lon ?? place?.at?.[1]);
  if (!name || name.length > MAX_NAME || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const radius = Number.isInteger(u) && u >= 1 && u <= MAX_UNCERTAINTY_M ? u : DEFAULT_UNCERTAINTY_M;
  return `geo:${_coord(lat)},${_coord(lon)}?q=${encodeURIComponent(name)}&u=${radius}`;
};

// Names compared the way Mangrove compares them: no case, accents or punctuation.
export const nameKey = (name) =>
  fold(name)
    .replace(/[^\p{L}\p{N}\s]+/gu, "")
    .replace(/\s+/g, " ")
    .trim();

export const parseSubject = (sub) => {
  const text = String(sub ?? "");
  if (text.length > MAX_SUBJECT) return null;
  const m = text.match(/^geo:([^,?;]+),([^,?;]+)\?([^#]+)$/);
  if (!m || !COORD.test(m[1]) || !COORD.test(m[2])) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const params = {};
  for (const pair of m[3].split("&")) {
    const at = pair.indexOf("=");
    const key = at < 0 ? pair : pair.slice(0, at);
    if ((key !== "q" && key !== "u") || key in params || at < 0) return null;
    try {
      params[key] = decodeURIComponent(pair.slice(at + 1));
    } catch {
      return null;
    }
  }
  const name = String(params.q ?? "").trim();
  if (!name || name.length > MAX_NAME || /[\u0000-\u001f\u007f]/.test(name)) return null;
  if (!/^\d{1,5}$/.test(String(params.u ?? ""))) return null;
  const u = Number(params.u);
  return u <= MAX_UNCERTAINTY_M ? { lat, lon, name, u } : null;
};

const _shortKey = (kid) => `#${createHash("sha256").update(String(kid)).digest("hex").slice(0, 8)}`;

const _nickname = (meta) => {
  const text = String(meta?.nickname ?? "").replace(/\s+/g, " ").trim();
  return text && !/[\u0000-\u001f\u007f]/.test(text) ? text.slice(0, MAX_NICKNAME) : "";
};

const _rating = (v) => (Number.isInteger(v) && v >= 0 && v <= 100 ? v : null);

const _review = (r) => {
  const p = r?.payload;
  if (!p || typeof p !== "object" || !Number.isInteger(p.iat) || p.iat < 0 || p.iat > MAX_IAT) return null;
  const edit = p.action === "edit";
  if (p.action && !edit) return null;
  const sub = String(p.sub || "");
  if (!edit && !sub.startsWith("geo:")) return null;
  const rating = _rating(p.rating);
  const opinion = typeof p.opinion === "string" ? p.opinion.trim().slice(0, 1000) : "";
  if (rating === null && !opinion) return null;
  const images = (Array.isArray(p.images) ? p.images : [])
    .map((img) => String(img?.src || ""))
    .filter(Boolean)
    .slice(0, MAX_IMAGES);
  return {
    key: edit && sub.startsWith("urn:maresi:") ? sub.slice(11) : String(r.signature || ""),
    id: String(r.signature || "").slice(0, 16),
    rating,
    opinion,
    date: new Date(p.iat * 1000).toISOString(),
    iat: p.iat,
    author: _nickname(p.metadata) || _shortKey(r.kid),
    images,
  };
};

const _latest = (items) => {
  const byKey = new Map();
  for (const item of items) {
    const seen = byKey.get(item.key);
    if (!seen || item.iat > seen.iat) byKey.set(item.key, item);
  }
  return [...byKey.values()].sort((a, b) => b.iat - a.iat);
};

const _summary = (items) => {
  const rated = items.map((i) => i.rating).filter((r) => r !== null);
  return { count: items.length, rating: rated.length ? Math.round(rated.reduce((a, b) => a + b, 0) / rated.length) : null };
};

// Mangrove matches a geo subject itself: within both uncertainties, same name without case, accents or punctuation.
export const fetchReviews = async (subject) => {
  const key = `reviews|${config.reviewsUrl}|${subject}`;
  const hit = await env.reviews?.get(key);
  if (hit) return hit;
  const params = new URLSearchParams({ sub: subject, limit: String(FETCH_LIMIT) });
  const data = await getJson("mangrove", `${config.reviewsUrl}/reviews?${params}`, { timeoutMs: 8000 });
  const items = _latest((Array.isArray(data?.reviews) ? data.reviews : []).map(_review).filter(Boolean));
  const list = { ..._summary(items), items };
  await env.reviews?.set(key, list);
  return list;
};

// The subjects place pages handed out, so a review of one needs no new place lookup and a page of reviews no new
// subject: osm id -> subject, subject -> the place's OSM name and position.
export const rememberSubject = async (place) => {
  const sub = reviewSubject(place);
  if (!sub || !place?.osm) return sub;
  const name = canonicalName(place);
  await env.subjects?.set(`sub|${sub}`, { osm: place.osm, name, tags: { name }, lat: Number(place.lat), lon: Number(place.lon) });
  await env.subjects?.set(`osm|${place.osm}`, sub);
  return sub;
};

export const knownPlace = async (sub) => (await env.subjects?.get(`sub|${sub}`)) || null;

export const knownSubject = async (osm) => (await env.subjects?.get(`osm|${osm}`)) || null;

export const forgetReviews = async (subject) => env.reviews?.delete?.(`reviews|${config.reviewsUrl}|${subject}`);

const _out = (item) => ({
  id: item.id,
  rating: item.rating,
  opinion: item.opinion,
  date: item.date,
  author: item.author,
  images: item.images
    .map((src) => proxied(src, "mangrove"))
    .filter(Boolean)
    .map((url) => ({ thumb: url, full: url })),
});

export const reviewPage = (list, offset = 0) => list.items.slice(offset, offset + PAGE).map(_out);

export const reviewsBlock = (subject, list, error = "") => ({
  count: list?.count ?? 0,
  rating: list?.rating ?? null,
  items: list ? reviewPage(list) : [],
  subject,
  license: REVIEWS_LICENSE,
  credit: REVIEWS_CREDIT,
  ...(error ? { error } : {}),
});
