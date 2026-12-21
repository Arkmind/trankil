import { userAgent } from "../config.js";
import { env } from "./env.js";
import { allowedImage, knownPhoto } from "./images.js";

const ID_PATTERN = /^[a-f0-9]{32}$/;
const MAX_BYTES = 4 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const MAX_AGE_S = 7 * 24 * 60 * 60;
const MAX_HOPS = 3;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

// Panoramax instances often redirect a picture to their storage (IGN → OVH S3). Each hop is checked again like the
// original URL (https, public host name, no credentials or port) before it is followed.
const _fetchPicture = async (url, signal) => {
  let current = url;
  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    const res = await env.fetch(current, { headers: { "User-Agent": userAgent(), Accept: "image/*" }, redirect: "manual", signal });
    const location = res?.headers?.get("location");
    if (!REDIRECTS.has(res?.status) || !location) return res;
    await res.body?.cancel?.().catch(() => {});
    let next = "";
    try {
      next = allowedImage(new URL(location, current).href, "panoramax");
    } catch {
      next = "";
    }
    if (!next) return null;
    current = next;
  }
  return null;
};

// The file's first bytes, not its label: JPEG, PNG or WebP only.
export const sniffImage = (bytes) => {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  return "";
};

const _plain = (status) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

export const servePhoto = async (req) => {
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!ID_PATTERN.test(id)) return _plain(400);
  const url = await knownPhoto(id);
  if (!url || typeof env.fetch !== "function") return _plain(404);
  let res;
  try {
    res = await _fetchPicture(url, AbortSignal.timeout(TIMEOUT_MS));
  } catch {
    return _plain(502);
  }
  if (!res?.ok) return _plain(502);
  if (Number(res.headers.get("content-length") || 0) > MAX_BYTES) return _plain(502);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > MAX_BYTES) return _plain(502);
  const type = sniffImage(bytes);
  if (!type) return _plain(502);
  return new Response(bytes, {
    status: 200,
    headers: { "Content-Type": type, "Cache-Control": `public, max-age=${MAX_AGE_S}`, "X-Content-Type-Options": "nosniff" },
  });
};
