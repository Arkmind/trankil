import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { PLUGINS_DIR } from "../../scripts/sync-kit.mjs";
import { aiToolsOf, fakeContext, fakePluginContext, loadPlugin, readLocale } from "../helpers.js";

const FOLDER = "trankil-accounts";
const NS = "trankil-accounts-slot";
const DIR = join(PLUGINS_DIR, FOLDER);
const { slot, routes } = await loadPlugin(FOLDER);
const _lib = (name) => import(pathToFileURL(join(DIR, "lib", name)).href);
const store = await _lib("store.js");
const { MAX_TRIES, forgetTries, waitSeconds, countTry } = await _lib("throttle.js");
const { hashPassword, checkPassword } = await _lib("passwords.js");
const { tokenOf } = await _lib("session.js");

const DAY_MS = 24 * 60 * 60 * 1000;
const GOOD = "correct horse";
const ORIGINAL_DIR = process.env.DEGOOG_DATA_DIR;
let dir = "";

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "trankil-accounts-"));
  process.env.DEGOOG_DATA_DIR = dir;
});

afterAll(async () => {
  if (ORIGINAL_DIR === undefined) delete process.env.DEGOOG_DATA_DIR;
  else process.env.DEGOOG_DATA_DIR = ORIGINAL_DIR;
  await rm(dir, { recursive: true, force: true });
});

beforeEach(async () => {
  await rm(store.storePath(), { force: true });
  forgetTries();
  slot.configure({ signUp: "closed" });
});

const _route = (method, path) => routes.find((route) => route.method === method && route.path === path);

const call = async (method, path, body, { admin = false, cookie = "", headers = {}, raw, gate } = {}) => {
  const req = new Request(`http://localhost/api/plugin/${FOLDER}${path}`, {
    method: method.toUpperCase(),
    headers: { ...(method === "post" ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
    body: method === "post" ? (raw ?? JSON.stringify(body ?? {})) : undefined,
  });
  const res = await _route(method, path).handler(req, gate === undefined ? { authenticated: admin } : gate);
  const set = res.headers.get("set-cookie") || "";
  return { status: res.status, body: await res.json(), set, cookie: set.split(";")[0], headers: res.headers };
};

const post = (path, body, options) => call("post", path, body, options);
const get = (path, options) => call("get", path, undefined, options);
const add = (name, password = GOOD) => post("/accounts", { name, password }, { admin: true });
const signIn = (name, password = GOOD, options) => post("/sign-in", { name, password }, options);
const meWith = async (cookie) => (await get("/me", { cookie })).body.user;

describe("trankil-accounts: accounts made by the admin", () => {
  test("adds one, which can then sign in and out", async () => {
    expect((await add("Alice")).body).toEqual({ ok: true, name: "alice" });
    const entered = await signIn(" ALICE ");
    expect(entered.status).toBe(200);
    expect(entered.body.user).toEqual({ name: "alice" });
    expect(await meWith(entered.cookie)).toEqual({ name: "alice" });
    const left = await post("/sign-out", {}, { cookie: entered.cookie });
    expect(left.set).toContain("Max-Age=0");
    expect(await meWith(entered.cookie)).toBeNull();
  });

  test("every admin route refuses visitors and account holders, and fails closed on an older degoog", async () => {
    await add("alice");
    const { cookie } = await signIn("alice");
    for (const path of ["/accounts", "/accounts/password", "/accounts/delete"]) {
      expect(_route("post", path).auth).toBe(true);
      for (const options of [{}, { cookie }, { cookie, gate: null }]) {
        const res = await post(path, { name: "alice", password: "another password" }, options);
        expect(res.status).toBe(401);
      }
    }
    expect(_route("get", "/accounts").auth).toBe(true);
    expect((await get("/accounts", { cookie })).status).toBe(401);
    expect((await signIn("alice")).status).toBe(200);
  });

  test("lists names and dates, never hashes", async () => {
    await add("bob");
    await add("alice");
    const { body } = await get("/accounts", { admin: true });
    expect(body.accounts.map(({ name }) => name)).toEqual(["alice", "bob"]);
    expect(Object.keys(body.accounts[0]).sort()).toEqual(["created", "name"]);
  });

  test("a new password signs the person out everywhere and replaces the old one", async () => {
    await add("alice");
    const { cookie } = await signIn("alice");
    expect((await post("/accounts/password", { name: "alice", password: "brand new one" }, { admin: true })).status).toBe(200);
    expect(await meWith(cookie)).toBeNull();
    expect((await signIn("alice")).status).toBe(401);
    expect((await signIn("alice", "brand new one")).status).toBe(200);
    expect((await post("/accounts/password", { name: "nobody", password: "brand new one" }, { admin: true })).body.error).toBe("no-account");
  });

  test("deleting ends the sessions, and a visitor can't take the name back", async () => {
    slot.configure({ signUp: "open" });
    await add("alice");
    const { cookie } = await signIn("alice");
    expect((await post("/accounts/delete", { name: "alice" }, { admin: true })).status).toBe(200);
    expect(await meWith(cookie)).toBeNull();
    expect((await signIn("alice")).status).toBe(401);
    expect((await post("/sign-up", { name: "alice", password: GOOD })).body.error).toBe("name-taken");
    expect((await add("alice")).status).toBe(200);
    expect(await meWith(cookie)).toBeNull();
    expect((await post("/accounts/delete", { name: "nobody" }, { admin: true })).status).toBe(404);
  });

  test("names and passwords that won't do", async () => {
    for (const name of ["", "a", "-ab", "ab-", "al ice", "alice!", "élise", "a".repeat(33), "__proto__", null, 12, ["alice"]]) {
      expect((await add(name)).body.error).toBe("bad-name");
    }
    for (const password of ["", "short", "x".repeat(257), null, 12345678]) expect((await add("alice", password)).body.error).toBe("bad-password");
    expect((await add("constructor")).status).toBe(200);
    expect((await add("al")).status).toBe(200);
    expect((await add("al")).body.error).toBe("name-taken");
  });
});

describe("trankil-accounts: visitors", () => {
  test("can't sign up unless the setting allows it", async () => {
    expect((await get("/me")).body).toEqual({ ok: true, user: null, admin: false, signUp: false });
    const refused = await post("/sign-up", { name: "carol", password: GOOD });
    expect([refused.status, refused.body.error]).toEqual([403, "closed"]);
    slot.configure({ signUp: "open" });
    expect((await get("/me")).body.signUp).toBe(true);
    const made = await post("/sign-up", { name: "Carol", password: GOOD });
    expect(made.status).toBe(200);
    expect(await meWith(made.cookie)).toEqual({ name: "carol" });
    expect((await post("/sign-up", { name: "carol", password: "someone else's" })).status).toBe(409);
  });

  test("two people asking for one name at once: only one gets it", async () => {
    slot.configure({ signUp: "open" });
    const both = await Promise.all([post("/sign-up", { name: "dave", password: "first password" }), post("/sign-up", { name: "dave", password: "second password" })]);
    expect(both.map((res) => res.status).sort()).toEqual([200, 409]);
  });

  test("a wrong password and an unknown name get the same answer", async () => {
    await add("alice");
    const wrong = await signIn("alice", "wrong password");
    const unknown = await signIn("nobody", "wrong password");
    expect([wrong.status, wrong.body, wrong.set]).toEqual([unknown.status, unknown.body, unknown.set]);
    expect(wrong.body).toEqual({ ok: false, error: "bad-credentials" });
  });

  test("tries are limited per name, known or not, and a success clears them", async () => {
    await add("alice");
    await add("bob");
    for (const name of ["alice", "nobody"]) {
      for (let i = 0; i < MAX_TRIES; i++) countTry(name);
      const res = await signIn(name);
      expect([res.status, res.body.error]).toEqual([429, "too-many"]);
      expect(res.body.minutes).toBeGreaterThan(0);
      expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    }
    for (let i = 0; i < MAX_TRIES - 1; i++) countTry("bob");
    expect((await signIn("bob")).status).toBe(200);
    expect(waitSeconds("bob")).toBe(0);
    expect(waitSeconds("alice", Date.now() + 16 * 60 * 1000)).toBe(0);
  });

  test("changing the password needs the current one and ends the other sessions", async () => {
    await add("alice");
    const phone = await signIn("alice");
    const laptop = await signIn("alice");
    expect((await post("/password", { current: GOOD, next: "a new password" })).status).toBe(401);
    expect((await post("/password", { current: "wrong password", next: "a new password" }, { cookie: laptop.cookie })).body.error).toBe("bad-credentials");
    expect((await post("/password", { current: GOOD, next: "short" }, { cookie: laptop.cookie })).body.error).toBe("bad-password");
    const changed = await post("/password", { current: GOOD, next: "a new password" }, { cookie: laptop.cookie });
    expect(changed.status).toBe(200);
    expect(await meWith(changed.cookie)).toEqual({ name: "alice" });
    expect(await meWith(phone.cookie)).toBeNull();
    expect(await meWith(laptop.cookie)).toBeNull();
    expect((await signIn("alice")).status).toBe(401);
  });

  test("signing out leaves the other devices alone, unless asked", async () => {
    await add("alice");
    await add("bob");
    const [one, two, three, bob] = [await signIn("alice"), await signIn("alice"), await signIn("alice"), await signIn("bob")];
    await post("/sign-out", {}, { cookie: one.cookie });
    expect(await meWith(two.cookie)).toEqual({ name: "alice" });
    await post("/sign-out", { everywhere: true }, { cookie: two.cookie });
    expect(await meWith(three.cookie)).toBeNull();
    expect(await meWith(bob.cookie)).toEqual({ name: "bob" });
    expect((await post("/sign-out")).status).toBe(200);
  });
});

describe("trankil-accounts: sessions and storage", () => {
  test("the cookie is HttpOnly, same-site, lasts as set, and Secure over https", async () => {
    slot.configure({ signUp: "closed", sessionDays: "7" });
    await add("alice");
    const { set } = await signIn("alice");
    for (const part of ["HttpOnly", "SameSite=Strict", "Path=/", `Max-Age=${7 * 24 * 60 * 60}`]) expect(set).toContain(part);
    expect(set).not.toContain("Secure");
    expect((await signIn("alice", GOOD, { headers: { Origin: "https://search.example" } })).set).toContain("Secure");
    slot.configure({ sessionDays: "9999" });
    expect((await signIn("alice")).set).toContain(`Max-Age=${365 * 24 * 60 * 60}`);
  });

  test("sessions expire on the server too", async () => {
    const hash = await hashPassword(GOOD);
    await store.addAccount("alice", hash);
    const { token } = await store.openSession("alice", hash, 1);
    expect(await store.accountOf(token)).toEqual({ name: "alice" });
    expect(await store.accountOf(token, Date.now() + DAY_MS + 1)).toBeNull();
  });

  test("no session for a password that changed while it was being checked", async () => {
    const old = await hashPassword(GOOD);
    await store.addAccount("alice", old);
    await store.setPassword("alice", await hashPassword("a new password"));
    expect(await store.openSession("alice", old, 1)).toEqual({ error: "bad-credentials" });
  });

  test("made-up, malformed and other cookies are nobody", async () => {
    for (const cookie of ["trankil-account=", `trankil-account=${"A".repeat(43)}`, "trankil-account=../../etc", "settings-token=abc", "trankil-account"]) {
      expect(await meWith(cookie)).toBeNull();
    }
    const token = "b".repeat(43);
    expect(tokenOf(new Request("http://localhost/", { headers: { Cookie: `a=1; trankil-account=${token}; c=3` } }))).toBe(token);
  });

  test("the file holds no password and no usable cookie, and only its owner reads it", async () => {
    await add("alice");
    const { cookie } = await signIn("alice");
    const text = await readFile(store.storePath(), "utf-8");
    expect(text).not.toContain(GOOD);
    expect(text).not.toContain(cookie.split("=")[1]);
    expect(text).toContain("$argon2id$");
    expect((await stat(store.storePath())).mode & 0o777).toBe(0o600);
    expect(store.storePath().startsWith(DIR)).toBe(false);
  });

  test("accounts and sessions are read back from the file, edits by another process included", async () => {
    await add("alice");
    const { cookie } = await signIn("alice");
    const data = JSON.parse(await readFile(store.storePath(), "utf-8"));
    await writeFile(store.storePath(), JSON.stringify({ ...data, sessions: [], accounts: [...data.accounts, { ...data.accounts[0], name: "erin" }] }));
    expect(await meWith(cookie)).toBeNull();
    expect((await signIn("erin")).status).toBe(200);
  });

  test("a damaged file lets nobody in and is never overwritten", async () => {
    for (const text of ["{not json", "[]", '{"version":2}']) {
      await writeFile(store.storePath(), text);
      expect((await add("alice")).status).toBe(500);
      expect((await signIn("alice")).status).toBe(500);
      expect(await readFile(store.storePath(), "utf-8")).toBe(text);
    }
  });

  test("accents typed two ways are one password", async () => {
    expect(await checkPassword("mot de passé".normalize("NFD"), await hashPassword("mot de passé".normalize("NFC")))).toBe(true);
    expect(await checkPassword(GOOD, "")).toBe(false);
  });
});

describe("trankil-accounts: requests", () => {
  test("cross-site and non-JSON posts are refused, and every post is rate limited", async () => {
    await add("alice");
    for (const site of ["cross-site", "same-site"]) expect((await signIn("alice", GOOD, { headers: { "Sec-Fetch-Site": site } })).status).toBe(403);
    expect((await signIn("alice", GOOD, { headers: { "Sec-Fetch-Site": "same-origin" } })).status).toBe(200);
    expect((await post("/sign-in", null, { headers: { "Content-Type": "text/plain" }, raw: JSON.stringify({ name: "alice", password: GOOD }) })).status).toBe(400);
    for (const raw of ["", "null", "[1]", "{nope", JSON.stringify({ name: "alice", password: GOOD, pad: "x".repeat(5000) })]) {
      expect((await post("/sign-in", null, { raw })).body.error).toBe("bad-request");
    }
    for (const route of routes.filter(({ method }) => method === "post")) expect(route.rateLimit).toBe(true);
  });

  test("answers are never cached", async () => {
    expect((await get("/me")).headers.get("cache-control")).toBe("no-store");
  });
});

describe("trankil-accounts: other plugins and the page", () => {
  test("tells other plugins who a request comes from, and nothing once uninstalled", async () => {
    await add("alice");
    const { cookie } = await signIn("alice");
    const req = new Request("http://localhost/", { headers: { Cookie: cookie } });
    const { services, tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual([]);
    expect(await services["accounts.whoami"](req)).toEqual({ name: "alice" });
    expect(await services["accounts.whoami"](new Request("http://localhost/"))).toBeNull();
    expect(await services["accounts.names"]()).toEqual(["alice"]);
    const gone = await aiToolsOf(slot, { ...fakePluginContext(), dir: join(dir, "not-there") });
    expect(await gone.services["accounts.whoami"](req)).toBeNull();
    expect(await gone.services["accounts.names"]()).toEqual([]);
  });

  test("shows no card", async () => {
    expect(slot.trigger("my account")).toBe(false);
    expect(await slot.execute("my account", fakeContext())).toEqual({ html: "" });
  });

  test("every string the client uses exists in English and French, with the same variables", async () => {
    const code = await readFile(join(DIR, "script.js"), "utf-8");
    const errors = [...code.match(/const ERRORS = new Set\(\[(.+?)\]\)/)[1].matchAll(/"([^"]+)"/g)].map(([, name]) => `error.${name}`);
    const keys = [...code.matchAll(/_s\("([^"]+)"/g)].map(([, key]) => key);
    const _at = (bank, key) => key.split(".").reduce((node, part) => node?.[part], bank[NS].client);
    const [en, fr] = [await readLocale(FOLDER, "en"), await readLocale(FOLDER, "fr")];
    const _vars = (text) => (text.match(/\{\w+\}/g) || []).sort();
    expect(keys.length).toBeGreaterThan(30);
    for (const key of new Set([...keys, ...errors, "error.failed"])) {
      expect([key, typeof _at(en, key), typeof _at(fr, key)]).toEqual([key, "string", "string"]);
      expect([key, _vars(_at(fr, key))]).toEqual([key, _vars(_at(en, key))]);
    }
  });
});
