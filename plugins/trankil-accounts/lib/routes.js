import { json } from "../_kit/kit.js";
import { checkPassword, goodPassword, hashPassword } from "./passwords.js";
import { clearedCookie, sessionCookie, tokenOf, whoIs } from "./session.js";
import { config, signUpOpen } from "./settings.js";
import { addAccount, cleanName, closeSession, listAccounts, openSession, passwordOf, removeAccount, setPassword } from "./store.js";
import { countTry, forgetTries, waitSeconds } from "./throttle.js";

const NS = "trankil-accounts-slot";
const MAX_BODY = 4096;

const STATUS = Object.freeze({
  "bad-credentials": 401,
  "bad-name": 400,
  "bad-password": 400,
  closed: 403,
  full: 409,
  "name-taken": 409,
  "no-account": 404,
  "sign-in": 401,
});

const _fail = (error, status = STATUS[error] ?? 400, extra = {}) => json({ ok: false, error, ...extra }, status);

const _done = (body = {}, cookie = "") => {
  const res = json({ ok: true, ...body });
  if (cookie) res.headers.append("Set-Cookie", cookie);
  return res;
};

const _answer = (result, cookie) => (result.error ? _fail(result.error) : _done({}, cookie));

const _crossSite = (req) => {
  const site = req.headers.get("sec-fetch-site");
  return Boolean(site) && site !== "same-origin";
};

const _bodyOf = async (req) => {
  if (!String(req.headers.get("content-type") || "").toLowerCase().startsWith("application/json")) return null;
  if (Number(req.headers.get("content-length")) > MAX_BODY) return null;
  try {
    const text = await req.text();
    const body = text.length <= MAX_BODY ? JSON.parse(text) : null;
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
};

const _safely = (handler) => async (req, auth) => {
  try {
    return await handler(req, auth);
  } catch (err) {
    if (err?.message === "busy") return _fail("busy", 503);
    console.debug(`[${NS}] ${err?.message || err}`);
    return _fail("failed", 500);
  }
};

const _post = (path, run, { admin = false } = {}) => ({
  method: "post",
  path,
  rateLimit: true,
  ...(admin ? { auth: true } : {}),
  handler: _safely(async (req, auth) => {
    if (_crossSite(req)) return _fail("forbidden", 403);
    if (admin && auth?.authenticated !== true) return _fail("sign-in");
    const body = await _bodyOf(req);
    return body ? run(req, body) : _fail("bad-request");
  }),
});

const _tooMany = (name) => {
  const seconds = waitSeconds(name);
  if (!seconds) return null;
  const res = _fail("too-many", 429, { minutes: Math.ceil(seconds / 60) });
  res.headers.set("Retry-After", String(seconds));
  return res;
};

const _enter = async (req, name, hash) => {
  const { sessionDays } = config();
  const opened = await openSession(name, hash, sessionDays);
  return opened.error ? _fail(opened.error) : _done({ user: { name } }, sessionCookie(req, opened.token, sessionDays));
};

const _signIn = async (req, body) => {
  const name = cleanName(body.name);
  if (!name) return _fail("bad-credentials");
  const wait = _tooMany(name);
  if (wait) return wait;
  countTry(name);
  const hash = await passwordOf(name);
  if (!(await checkPassword(body.password, hash))) return _fail("bad-credentials");
  forgetTries(name);
  return _enter(req, name, hash);
};

const _create = async (body, options) => {
  const name = cleanName(body.name);
  if (!name) return { error: "bad-name" };
  if (!goodPassword(body.password)) return { error: "bad-password" };
  const hash = await hashPassword(body.password);
  const added = await addAccount(name, hash, options);
  return added.error ? added : { name, hash };
};

const _signUp = async (req, body) => {
  if (!signUpOpen()) return _fail("closed");
  const made = await _create(body, { byVisitor: true });
  return made.error ? _fail(made.error) : _enter(req, made.name, made.hash);
};

const _signOut = async (req, body) => {
  const token = tokenOf(req);
  if (token) await closeSession(token, { everywhere: body.everywhere === true });
  return _done({}, clearedCookie(req));
};

const _changePassword = async (req, body) => {
  const account = await whoIs(req);
  if (!account) return _fail("sign-in");
  const wait = _tooMany(account.name);
  if (wait) return wait;
  if (!goodPassword(body.next)) return _fail("bad-password");
  countTry(account.name);
  if (!(await checkPassword(body.current, await passwordOf(account.name)))) return _fail("bad-credentials", 403);
  forgetTries(account.name);
  const hash = await hashPassword(body.next);
  const changed = await setPassword(account.name, hash);
  return changed.error ? _fail(changed.error) : _enter(req, account.name, hash);
};

const _me = async (req, auth) => {
  const user = await whoIs(req);
  return _done({ user, admin: auth?.authenticated === true, signUp: signUpOpen() });
};

const _list = async (_req, auth) => (auth?.authenticated === true ? _done({ accounts: await listAccounts() }) : _fail("sign-in"));

const _add = async (_req, body) => {
  const made = await _create(body);
  return made.error ? _fail(made.error) : _done({ name: made.name });
};

const _reset = async (_req, body) => {
  if (!goodPassword(body.password)) return _fail("bad-password");
  const name = cleanName(body.name);
  if (!name) return _fail("no-account");
  const result = await setPassword(name, await hashPassword(body.password));
  forgetTries(name);
  return _answer(result);
};

const _delete = async (_req, body) => _answer(await removeAccount(cleanName(body.name)));

export const routes = [
  { method: "get", path: "/me", handler: _safely(_me) },
  _post("/sign-in", _signIn),
  _post("/sign-up", _signUp),
  _post("/sign-out", _signOut),
  _post("/password", _changePassword),
  { method: "get", path: "/accounts", auth: true, handler: _safely(_list) },
  _post("/accounts", _add, { admin: true }),
  _post("/accounts/password", _reset, { admin: true }),
  _post("/accounts/delete", _delete, { admin: true }),
];
