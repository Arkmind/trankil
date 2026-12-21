import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { CDP_CALL_TIMEOUT_MS } from "./const.js";

const VERSION_PATH = "/json/version";
const PLAIN_SCHEMES = new Set(["http:", "ws:"]);

const _bare = (hostname) => hostname.replace(/^\[|\]$/g, "");

const _ipHost = async (hostname) => {
  const bare = _bare(hostname);
  if (isIP(bare) || bare === "localhost") return hostname;
  const { address, family } = await lookup(bare);
  return family === 6 ? `[${address}]` : address;
};

const _withIpHost = async (url) => {
  if (!PLAIN_SCHEMES.has(url.protocol)) return url;
  const next = new URL(url.href);
  next.hostname = await _ipHost(url.hostname);
  return next;
};

export const resolveSocketUrl = async (endpoint, doFetch = fetch, signal) => {
  const given = new URL(endpoint);
  if (given.protocol === "ws:" || given.protocol === "wss:") {
    return (await _withIpHost(given)).href;
  }
  if (given.protocol !== "http:" && given.protocol !== "https:") {
    throw new Error(`unsupported CDP endpoint scheme ${given.protocol}`);
  }
  const base = await _withIpHost(given);
  const res = await doFetch(new URL(VERSION_PATH, base).href, { signal });
  if (!res.ok) throw new Error(`CDP endpoint answered ${res.status}`);
  const info = await res.json();
  if (!info?.webSocketDebuggerUrl) throw new Error("CDP endpoint gave no webSocketDebuggerUrl");
  const socket = new URL(info.webSocketDebuggerUrl);
  socket.protocol = base.protocol === "https:" ? "wss:" : "ws:";
  socket.host = base.host;
  return socket.href;
};

const _closedError = () => new Error("CDP connection closed");

export const openCdp = (socketUrl, { callTimeoutMs = CDP_CALL_TIMEOUT_MS } = {}) =>
  new Promise((resolve, reject) => {
    const ws = new WebSocket(socketUrl);
    const pending = new Map();
    const listeners = new Set();
    const closeListeners = new Set();
    let nextId = 0;
    let open = false;
    let closed = false;

    function _fail(err) {
      for (const call of pending.values()) {
        clearTimeout(call.timer);
        call.reject(err);
      }
      pending.clear();
    }

    function _shutdown(err) {
      if (closed) return;
      closed = true;
      _fail(err);
      for (const listener of closeListeners) listener(err);
      if (!open) reject(err);
    }

    const send = (method, params = {}, sessionId, timeoutMs = callTimeoutMs) =>
      new Promise((done, failed) => {
        if (closed) return failed(_closedError());
        const id = ++nextId;
        const timer = setTimeout(() => {
          pending.delete(id);
          failed(new Error(`CDP ${method} timed out`));
        }, timeoutMs);
        pending.set(id, { resolve: done, reject: failed, timer });
        const message = { id, method, params };
        if (sessionId) message.sessionId = sessionId;
        ws.send(JSON.stringify(message));
      });

    const on = (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    };

    const onClose = (listener) => {
      closeListeners.add(listener);
      return () => closeListeners.delete(listener);
    };

    function close() {
      _shutdown(_closedError());
      try {
        ws.close();
      } catch {}
    }

    const client = { send, on, onClose, close, isClosed: () => closed };

    ws.onopen = () => {
      open = true;
      resolve(client);
    };
    ws.onmessage = (event) => {
      let message;
      try {
        message = JSON.parse(typeof event.data === "string" ? event.data : String(event.data));
      } catch {
        return;
      }
      if (message.id) {
        const call = pending.get(message.id);
        if (!call) return;
        pending.delete(message.id);
        clearTimeout(call.timer);
        if (message.error) call.reject(new Error(message.error.message || "CDP error"));
        else call.resolve(message.result ?? {});
        return;
      }
      for (const listener of listeners) {
        try {
          listener(message);
        } catch {}
      }
    };
    ws.onerror = () => _shutdown(new Error(`CDP socket error at ${new URL(socketUrl).host}`));
    ws.onclose = () => _shutdown(_closedError());
  });
