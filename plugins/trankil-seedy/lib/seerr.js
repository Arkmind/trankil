import { fetchJson } from "../_kit/kit.js";
import { config, normalizeId } from "./config.js";

const USER_TTL_MS = 60 * 60 * 1000;
const DETAIL_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_MEMO = 400;
const LANGS = new Set(["en", "fr", "de", "es", "it", "nl", "pt", "sv", "da", "nb", "pl", "ja", "ko", "zh"]);

export const MEDIA_STATUS = { UNKNOWN: 1, PENDING: 2, PROCESSING: 3, PARTIAL: 4, AVAILABLE: 5 };
export const REQUEST_STATUS = { PENDING: 1, APPROVED: 2, DECLINED: 3, FAILED: 4, COMPLETED: 5 };

const _memo = new Map();

const _remember = async (key, ttl, load) => {
  const hit = _memo.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = await load();
  if (_memo.size >= MAX_MEMO) _memo.delete(_memo.keys().next().value);
  _memo.set(key, { value, until: Date.now() + ttl });
  return value;
};

export const forgetSeerr = () => _memo.clear();

const _encode = (value) =>
  encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export const seerrLang = (locale) => {
  const lang = String(locale || "en").slice(0, 2).toLowerCase();
  return LANGS.has(lang) ? lang : "en";
};

export const seerr = (ctx, path, { method = "GET", body, asUser } = {}) =>
  fetchJson(ctx, `${config().seerrUrl}/api/v1${path}`, {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
    headers: {
      "X-Api-Key": config().seerrKey,
      ...(asUser ? { "X-Api-User": String(asUser) } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
  });

const _me = (ctx) =>
  _remember(`me:${config().userId}`, USER_TTL_MS, async () => {
    const users = await seerr(ctx, "/user?take=1000&skip=0&sort=displayname");
    const mine = (users?.results || []).find((u) => normalizeId(u?.jellyfinUserId) === config().userId);
    if (mine?.id) return Number(mine.id);
    const me = await seerr(ctx, "/auth/me");
    return Number(me?.id) || null;
  });

export const seerrSearch = (ctx, query, lang) => seerr(ctx, `/search?query=${_encode(query)}&page=1&language=${lang}`);

export const seerrTitle = (ctx, mediaType, tmdbId, lang) =>
  _remember(`${mediaType}:${tmdbId}:${lang}`, DETAIL_TTL_MS, () =>
    seerr(ctx, `/${mediaType === "tv" ? "tv" : "movie"}/${Number(tmdbId)}?language=${lang}`),
  );

export const seerrCredits = (ctx, personId, lang) =>
  _remember(`credits:${personId}:${lang}`, DETAIL_TTL_MS, () => seerr(ctx, `/person/${Number(personId)}/combined_credits?language=${lang}`));

export const seerrRequests = async (ctx, take) => {
  const me = await _me(ctx);
  const mine = me ? `&requestedBy=${me}` : "";
  return seerr(ctx, `/request?take=${take}&skip=0&filter=all&sort=added${mine}`, { asUser: me });
};

export const seerrCount = (ctx) => seerr(ctx, "/request/count");

export const seerrWatchlist = async (ctx) => {
  const me = await _me(ctx);
  return seerr(ctx, "/discover/watchlist?page=1", { asUser: me });
};

export const seerrHas4k = (ctx, mediaType) =>
  _remember(`4k:${mediaType}`, USER_TTL_MS, async () => {
    const servers = await seerr(ctx, `/settings/${mediaType === "tv" ? "sonarr" : "radarr"}`);
    return Array.isArray(servers) && servers.some((s) => s?.is4k);
  });

export const seerrRequest = async (ctx, { mediaType, tmdbId, is4k }) => {
  const me = await _me(ctx);
  const body = { mediaType, mediaId: tmdbId, is4k: Boolean(is4k), ...(mediaType === "tv" ? { seasons: "all" } : {}) };
  const out = await seerr(ctx, "/request", { method: "POST", body, asUser: me });
  for (const key of [..._memo.keys()]) if (key.startsWith(`${mediaType}:${tmdbId}:`)) _memo.delete(key);
  return out?.status === REQUEST_STATUS.APPROVED ? "processing" : "pending";
};

export const tmdbPoster = (path, size = "w185") =>
  typeof path === "string" && /^\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(path) ? `https://image.tmdb.org/t/p/${size}${path}` : "";

export const mediaState = (mediaInfo, is4k = false) => {
  const status = Number(is4k ? mediaInfo?.status4k : mediaInfo?.status) || MEDIA_STATUS.UNKNOWN;
  if (status === MEDIA_STATUS.AVAILABLE) return "available";
  if (status === MEDIA_STATUS.PARTIAL) return "partial";
  if (status === MEDIA_STATUS.PROCESSING) return "processing";
  if (status === MEDIA_STATUS.PENDING) return "pending";
  return "none";
};
