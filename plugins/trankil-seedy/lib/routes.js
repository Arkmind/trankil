import { json } from "../_kit/kit.js";
import { canSee, canWrite, hasSeerr, isConfigured, normalizeId, routeContext } from "./config.js";
import { fetchImage, setFavorite } from "./jellyfin.js";
import { seerrRequest } from "./seerr.js";
import { seedyRequest } from "./seedy-api.js";
import { SeedyAuthError, seedyInfo } from "./seedy.js";
import { IMAGE_KINDS, IMAGE_WIDTHS } from "./ui.js";

const NS = "trankil-seedy";
const TAG_PATTERN = /^[0-9a-f]{32}$/;
const MAX_BODY_BYTES = 1024;
const MAX_TMDB_ID = 1e9;
const CACHE_TAGGED = "private, max-age=2592000, immutable";
const CACHE_UNTAGGED = "private, max-age=3600";

const _crossSite = (req) => {
  const site = req.headers.get("sec-fetch-site");
  return Boolean(site) && site !== "same-origin";
};

const _body = async (req) => {
  if (!String(req.headers.get("content-type") || "").toLowerCase().startsWith("application/json")) return null;
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return null;
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
};

const _writeGuard = async (req, auth) => {
  if (!canWrite(auth?.authenticated)) return { error: json({ ok: false, error: "unauthorized" }, 401) };
  if (_crossSite(req)) return { error: json({ ok: false, error: "forbidden" }, 403) };
  if (!isConfigured()) return { error: json({ ok: false, error: "not-configured" }, 404) };
  const body = await _body(req);
  return body ? { body } : { error: json({ ok: false, error: "bad-request" }, 400) };
};

const _image = async (req, auth = {}) => {
  if (!canSee(auth?.authenticated)) return new Response(null, { status: 403 });
  if (!isConfigured()) return new Response(null, { status: 404 });
  const params = new URL(req.url).searchParams;
  const id = normalizeId(params.get("id"));
  const kind = IMAGE_KINDS[String(params.get("k") || "")];
  const width = Number(params.get("w"));
  const tag = String(params.get("v") || "").toLowerCase();
  if (!id || !kind || !IMAGE_WIDTHS.includes(width) || (tag && !TAG_PATTERN.test(tag))) return new Response(null, { status: 400 });
  try {
    const res = await fetchImage(routeContext(), id, kind, width, tag || undefined);
    const type = String(res.headers.get("content-type") || "");
    if (!res.ok || !type.startsWith("image/")) return new Response(null, { status: res.status === 404 ? 404 : 502 });
    return new Response(res.body, {
      status: 200,
      headers: {
        "Content-Type": type,
        "Cache-Control": tag ? CACHE_TAGGED : CACHE_UNTAGGED,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.debug(`[${NS}] image failed: ${err?.message || err}`);
    return new Response(null, { status: 502 });
  }
};

const _send = async (ctx, wanted) => {
  const seedy = await seedyInfo(ctx).catch(() => null);
  if (seedy?.session?.canRequest) {
    try {
      return await seedyRequest(ctx, wanted);
    } catch (err) {
      if (!(err instanceof SeedyAuthError) || !hasSeerr()) throw err;
    }
  }
  return seerrRequest(ctx, wanted);
};

const _canRequest = async (ctx) => hasSeerr() || (await seedyInfo(ctx).catch(() => null))?.session?.canRequest === true;

const _request = async (req, auth = {}) => {
  const { body, error } = await _writeGuard(req, auth);
  if (error) return error;
  if (!(await _canRequest(routeContext()))) return json({ ok: false, error: "no-seerr" }, 404);
  const mediaType = body.mediaType === "tv" ? "tv" : body.mediaType === "movie" ? "movie" : "";
  const tmdbId = Number(body.tmdbId);
  if (!mediaType || !Number.isInteger(tmdbId) || tmdbId <= 0 || tmdbId > MAX_TMDB_ID || typeof (body.is4k ?? false) !== "boolean") {
    return json({ ok: false, error: "bad-request" }, 400);
  }
  try {
    const status = await _send(routeContext(), { mediaType, tmdbId, is4k: body.is4k === true });
    return json({ ok: true, status });
  } catch (err) {
    console.debug(`[${NS}] request failed: ${err?.message || err}`);
    return json({ ok: false, error: "upstream" }, 502);
  }
};

const _favorite = async (req, auth = {}) => {
  const { body, error } = await _writeGuard(req, auth);
  if (error) return error;
  const id = normalizeId(body.id);
  if (!id || typeof body.on !== "boolean") return json({ ok: false, error: "bad-request" }, 400);
  try {
    const data = await setFavorite(routeContext(), id, body.on);
    return json({ ok: true, on: typeof data?.IsFavorite === "boolean" ? data.IsFavorite : body.on });
  } catch (err) {
    console.debug(`[${NS}] favorite failed: ${err?.message || err}`);
    return json({ ok: false, error: "upstream" }, 502);
  }
};

export const routes = [
  { method: "get", path: "/img", handler: _image },
  { method: "post", path: "/request", handler: _request, rateLimit: true },
  { method: "post", path: "/favorite", handler: _favorite, rateLimit: true },
];
