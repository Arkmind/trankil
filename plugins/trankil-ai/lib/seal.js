import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const CONTEXT_TTL_MS = 2 * 60 * 60 * 1000;
export const MAX_TOKEN_CHARS = 200_000;

const TOKEN_PATTERN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/;

let _secret = null;

export function newSecret() {
  _secret = randomBytes(32);
}

const _key = () => {
  if (!_secret) newSecret();
  return _secret;
};

const _mac = (body) => createHmac("sha256", _key()).update(body).digest();

export const seal = (payload) => {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${body}.${_mac(body).toString("base64url")}`;
};

const _rows = (rows) => Array.isArray(rows) && rows.every((row) => Array.isArray(row) && row.length === 3 && row.every((cell) => typeof cell === "string"));

const _shape = (payload) =>
  payload &&
  typeof payload === "object" &&
  payload.v === 1 &&
  payload.k === undefined &&
  typeof payload.q === "string" &&
  typeof payload.l === "string" &&
  typeof payload.p === "string" &&
  Number.isFinite(payload.exp) &&
  _rows(payload.r);

const _extraShape = (payload) =>
  payload && typeof payload === "object" && payload.v === 1 && payload.k === "x" && typeof payload.q === "string" && Number.isFinite(payload.exp) && _rows(payload.r);

const _open = (token, now, shape) => {
  if (typeof token !== "string" || token.length > MAX_TOKEN_CHARS || !TOKEN_PATTERN.test(token)) return { error: "bad-context" };
  const [body, sig] = token.split(".");
  const given = Buffer.from(sig, "base64url");
  const wanted = _mac(body);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return { error: "bad-signature" };
  let payload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return { error: "bad-context" };
  }
  if (!shape(payload)) return { error: "bad-context" };
  if (payload.exp <= now) return { error: "expired" };
  return { payload };
};

export const unseal = (token, now = Date.now()) => _open(token, now, _shape);

export const sealExtra = (query, rows, now = Date.now()) => seal({ v: 1, k: "x", q: query, exp: now + CONTEXT_TTL_MS, r: rows });

export const unsealExtra = (token, now = Date.now()) => _open(token, now, _extraShape);
