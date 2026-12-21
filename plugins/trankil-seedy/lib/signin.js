import { safeUrl } from "../_kit/kit.js";
import { normalizeId } from "./config.js";
import { NS } from "./ns.js";

const CLIENT = "Trankil for degoog";
const DEVICE = "degoog";
const VERSION = "0.2.0";
const TIMEOUT_MS = 8000;
const CODE_TTL_MS = 9 * 60 * 1000;
const SECRET_PATTERN = /^[A-Za-z0-9._~+/=-]{8,256}$/;

const TEXT = {
  needServer: "Fill in the server URL first.",
  needUser: "Pick the Jellyfin user first.",
  noSeedy: "Seedy isn't installed on this server: this sign-in isn't needed.",
  off: "Quick Connect is turned off on this server. Turn it on in Jellyfin's dashboard, or paste an access token instead.",
  code: "In Seedy, open Settings > Sign in a TV with a code and type {code}. Then click this button again.",
  waiting: "Still waiting for {code} to be typed in Seedy. Click again once it's done.",
  signedIn: "Signed in to Seedy as {name}. Save to keep it.",
  otherUser: "That code signed in {name}, not the user picked above. Pick that user or sign in again as them.",
  failed: "Couldn't reach the server. Check the URL and try again.",
  notNeeded: "The API key above is already a Seedy personal API key: this field isn't needed.",
  keyUser: "This is a Seedy personal API key of {name}: the widgets show {name}'s library, progress and requests.",
  keyOtherUser: "This key belongs to {name}, not to the user saved before. {name} is picked now: save to keep it, or use a key of the other user.",
};

let _pending = null;

const _base = (value) => {
  const url = safeUrl(String(value ?? "").trim());
  return url ? url.replace(/\/+$/, "") : "";
};

const _identity = (userId) =>
  `MediaBrowser Client="${CLIENT}", Device="${DEVICE}", DeviceId="trankil-degoog-${userId}", Version="${VERSION}"`;

const _send = async (doFetch, url, userId, { method = "GET", body } = {}) => {
  const res = await doFetch(url, {
    method,
    headers: {
      Accept: "application/json",
      Authorization: _identity(userId),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
};

export const say = (t, key, vars = {}) => {
  const full = `${NS}.signin.${key}`;
  const out = typeof t === "function" ? t(full, vars) : null;
  if (typeof out === "string" && out && out !== full) return out;
  return TEXT[key].replace(/\{(\w+)\}/g, (m, name) => (vars[name] !== undefined ? String(vars[name]) : m));
};

export function forgetSignIn() {
  _pending = null;
}

const _start = async (doFetch, base, userId, tell) => {
  const seedy = await doFetch(`${base}/Seedy/Client`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!seedy.ok) return { options: [], notice: tell("noSeedy") };
  const enabled = await _send(doFetch, `${base}/QuickConnect/Enabled`, userId).catch(() => false);
  if (enabled !== true) return { options: [], notice: tell("off") };
  const started = await _send(doFetch, `${base}/QuickConnect/Initiate`, userId, { method: "POST" });
  const code = String(started?.Code || "").replace(/\D/g, "").slice(0, 8);
  const secret = String(started?.Secret || "");
  if (!code || !SECRET_PATTERN.test(secret)) throw new Error("Quick Connect gave no code");
  _pending = { base, userId, code, secret, until: Date.now() + CODE_TTL_MS };
  return { options: [], notice: tell("code", { code }) };
};

const _finish = async (doFetch, pending, tell) => {
  const state = await _send(doFetch, `${pending.base}/QuickConnect/Connect?secret=${encodeURIComponent(pending.secret)}`, pending.userId).catch((err) => {
    if (err?.status === 404) return null;
    throw err;
  });
  if (state === null) return null;
  if (state?.Authenticated !== true) return { options: [], notice: tell("waiting", { code: pending.code }) };
  _pending = null;
  const auth = await _send(doFetch, `${pending.base}/Users/AuthenticateWithQuickConnect`, pending.userId, { method: "POST", body: { Secret: pending.secret } });
  const name = String(auth?.User?.Name || "").slice(0, 80);
  if (normalizeId(auth?.User?.Id) !== pending.userId) return { options: [], notice: tell("otherUser", { name }) };
  const token = String(auth?.AccessToken || "");
  if (!SECRET_PATTERN.test(token)) throw new Error("Quick Connect gave no token");
  return { options: [], value: token, notice: tell("signedIn", { name }) };
};

export const quickConnect = async (doFetch, values = {}, t) => {
  const tell = (key, vars) => say(t, key, vars);
  const base = _base(values.serverUrl);
  const userId = normalizeId(values.userId);
  if (!base || typeof doFetch !== "function") return { options: [], notice: tell("needServer") };
  if (!userId) return { options: [], notice: tell("needUser") };
  try {
    const pending = _pending;
    if (pending && pending.base === base && pending.userId === userId && pending.until > Date.now()) {
      const done = await _finish(doFetch, pending, tell);
      if (done) return done;
    }
    return await _start(doFetch, base, userId, tell);
  } catch (err) {
    console.debug(`[${NS}] Quick Connect failed: ${err?.message || err}`);
    return { options: [], notice: tell("failed") };
  }
};
