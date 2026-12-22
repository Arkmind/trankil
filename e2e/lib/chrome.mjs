import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME_BINS = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"];
const HOSTS = ["127.0.0.1", "[::1]", "localhost"];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const _targets = async (port) => {
  for (const host of HOSTS) {
    try {
      const res = await fetch(`http://${host}:${port}/json/list`);
      if (res.ok) return { host, list: await res.json() };
    } catch {}
  }
  return null;
};

const _freePort = () => {
  const server = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {} } });
  const { port } = server;
  server.stop(true);
  return port;
};

export const launchChrome = async ({ port, bin } = {}) => {
  if (port) return { port, close: async () => {} };
  const chosen = _freePort();
  const profile = await mkdtemp(join(tmpdir(), "trankil-e2e-"));
  const args = ["--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run", "--disable-extensions", `--remote-debugging-port=${chosen}`, `--user-data-dir=${profile}`, "about:blank"];
  let child = null;
  for (const candidate of bin ? [bin] : CHROME_BINS) {
    try {
      child = spawn(candidate, args, { stdio: "ignore" });
      await new Promise((resolve, reject) => {
        child.once("spawn", resolve);
        child.once("error", reject);
      });
      break;
    } catch {
      child = null;
    }
  }
  if (!child) throw new Error("no Chrome found: pass --chrome-bin or --chrome-port");
  for (let i = 0; i < 50 && !(await _targets(chosen)); i++) await sleep(200);
  return {
    port: chosen,
    close: async () => {
      child.kill("SIGTERM");
      await sleep(300);
      await rm(profile, { recursive: true, force: true });
    },
  };
};

export const connect = async (port) => {
  const found = await _targets(port);
  const page = found?.list.find((target) => target.type === "page");
  if (!page) throw new Error(`no page target on Chrome port ${port}`);
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
      else resolve(msg.result);
      return;
    }
    for (const fn of listeners.get(msg.method) || []) fn(msg.params);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const n = ++id;
      pending.set(n, { resolve, reject });
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  const on = (method, fn) => {
    if (!listeners.has(method)) listeners.set(method, new Set());
    listeners.get(method).add(fn);
    return () => listeners.get(method).delete(fn);
  };
  const evaluate = async (expression, { awaitPromise = true } = {}) => {
    const out = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise });
    if (out.exceptionDetails) throw new Error(out.exceptionDetails.exception?.description || out.exceptionDetails.text);
    return out.result?.value;
  };
  return { send, on, evaluate, close: () => ws.close() };
};
