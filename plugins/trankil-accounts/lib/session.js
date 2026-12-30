import { accountOf } from "./store.js";

const COOKIE = "trankil-account";
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const DAY_SECONDS = 24 * 60 * 60;

export const tokenOf = (req) => {
  for (const part of String(req?.headers?.get("cookie") || "").split(";")) {
    const at = part.indexOf("=");
    if (at === -1 || part.slice(0, at).trim() !== COOKIE) continue;
    const value = part.slice(at + 1).trim();
    if (TOKEN.test(value)) return value;
  }
  return "";
};

export const whoIs = (req) => accountOf(tokenOf(req));

const _secure = (req) => /^https:/i.test(req.headers.get("origin") || req.url);

const _cookie = (req, token, seconds) =>
  [`${COOKIE}=${token}`, "Path=/", "HttpOnly", "SameSite=Strict", `Max-Age=${seconds}`, ...(_secure(req) ? ["Secure"] : [])].join("; ");

export const sessionCookie = (req, token, days) => _cookie(req, token, days * DAY_SECONDS);

export const clearedCookie = (req) => _cookie(req, "", 0);
