import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const FILE = "trankil-accounts.json";
const NAME = /^[a-z0-9][a-z0-9._-]{0,30}[a-z0-9]$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 10;

export const LIMITS = Object.freeze({ accounts: 1000 });

let _cache = { stamp: "", data: null };
let _tail = Promise.resolve();

export const storePath = () => join(process.env.DEGOOG_DATA_DIR ?? join(process.cwd(), "data"), FILE);

export const cleanName = (value) => {
  const name = typeof value === "string" ? value.trim().toLowerCase() : "";
  return NAME.test(name) ? name : "";
};

const _empty = () => ({ version: 1, accounts: [], sessions: [], retired: [] });

const _valid = (data) => data?.version === 1 && [data.accounts, data.sessions, data.retired].every(Array.isArray);

const _read = async () => {
  const path = storePath();
  let info;
  try {
    info = await stat(path);
  } catch (err) {
    if (err?.code === "ENOENT") return _empty();
    throw err;
  }
  const stamp = [path, info.ino, info.mtimeMs, info.size].join(":");
  if (_cache.stamp === stamp) return _cache.data;
  const data = JSON.parse(await readFile(path, "utf-8"));
  if (!_valid(data)) throw new Error("unexpected content in the accounts file");
  _cache = { stamp, data };
  return data;
};

const _write = async (data, now) => {
  const path = storePath();
  const draft = `${path}.${process.pid}.tmp`;
  const live = { ...data, sessions: data.sessions.filter((session) => session.exp > now) };
  await mkdir(dirname(path), { recursive: true });
  await writeFile(draft, JSON.stringify(live), { mode: 0o600 });
  await rename(draft, path);
};

const _change = (edit, now = Date.now()) => {
  const run = _tail.then(async () => {
    const data = structuredClone(await _read());
    const result = edit(data);
    if (!result.error) await _write(data, now);
    return result;
  });
  _tail = run.catch(() => {});
  return run;
};

const _find = (data, name) => data.accounts.find((account) => account.name === name);

const _digest = (token) => createHash("sha256").update(token).digest("base64url");

export const listAccounts = async () =>
  (await _read()).accounts.map(({ name, created }) => ({ name, created })).sort((a, b) => a.name.localeCompare(b.name));

export const passwordOf = async (name) => _find(await _read(), name)?.hash ?? "";

export const addAccount = (name, hash, { byVisitor = false, now = Date.now() } = {}) =>
  _change((data) => {
    if (_find(data, name) || (byVisitor && data.retired.includes(name))) return { error: "name-taken" };
    if (data.accounts.length >= LIMITS.accounts) return { error: "full" };
    data.accounts.push({ name, hash, created: now });
    data.retired = data.retired.filter((old) => old !== name);
    return { ok: true };
  }, now);

export const setPassword = (name, hash) =>
  _change((data) => {
    const account = _find(data, name);
    if (!account) return { error: "no-account" };
    account.hash = hash;
    data.sessions = data.sessions.filter((session) => session.name !== name);
    return { ok: true };
  });

export const removeAccount = (name) =>
  _change((data) => {
    if (!_find(data, name)) return { error: "no-account" };
    data.accounts = data.accounts.filter((account) => account.name !== name);
    data.sessions = data.sessions.filter((session) => session.name !== name);
    data.retired = [...new Set([...data.retired, name])];
    return { ok: true };
  });

export const openSession = (name, hash, days, now = Date.now()) =>
  _change((data) => {
    if (!hash || _find(data, name)?.hash !== hash) return { error: "bad-credentials" };
    const token = randomBytes(32).toString("base64url");
    const mine = data.sessions.filter((session) => session.name === name).slice(-(MAX_SESSIONS - 1));
    const others = data.sessions.filter((session) => session.name !== name);
    data.sessions = [...others, ...mine, { id: _digest(token), name, exp: now + days * DAY_MS }];
    return { token };
  }, now);

export const closeSession = (token, { everywhere = false } = {}) =>
  _change((data) => {
    const id = _digest(token);
    const name = data.sessions.find((session) => session.id === id)?.name;
    if (!name) return { error: "no-session" };
    data.sessions = data.sessions.filter((session) => (everywhere ? session.name !== name : session.id !== id));
    return { ok: true };
  });

export const accountOf = async (token, now = Date.now()) => {
  if (!token) return null;
  const data = await _read();
  const id = _digest(token);
  const session = data.sessions.find((entry) => entry.id === id);
  if (!session || session.exp <= now || !_find(data, session.name)) return null;
  return { name: session.name };
};
