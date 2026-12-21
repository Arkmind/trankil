import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export const WHERE = Object.freeze({ SERVER: "server", NETWORK: "network", REMOTE: "remote" });

const LOOKUP_TIMEOUT_MS = 1500;
const SAME_MACHINE_NAMES = new Set(["localhost", "host.docker.internal", "host.containers.internal", "gateway.docker.internal"]);
const SAME_MACHINE_SUFFIX = /\.localhost$/;
const LAN_SUFFIX = /\.(?:local|lan|home|internal|intranet|localdomain|home\.arpa)$/;

export const resolver = { lookup: (host) => lookup(host, { all: true }) };

const _v4 = (ip) => ip.split(".").map(Number);

const _loopback = (ip) => {
  const value = ip.toLowerCase();
  if (value === "::1") return true;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(value);
  const v4 = mapped ? mapped[1] : value;
  return isIP(v4) === 4 && _v4(v4)[0] === 127;
};

const _private = (ip) => {
  const value = ip.toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(value);
  const v4 = mapped ? mapped[1] : isIP(value) === 4 ? value : "";
  if (v4) {
    const [a, b] = _v4(v4);
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  return /^f[cd]/.test(value) || /^fe[89ab]/.test(value);
};

export const classifyAddress = (ip) => (_loopback(ip) ? WHERE.SERVER : _private(ip) ? WHERE.NETWORK : WHERE.REMOTE);

export const classifyName = (hostname) => {
  const host = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!host) return WHERE.REMOTE;
  if (isIP(host)) return classifyAddress(host);
  if (SAME_MACHINE_NAMES.has(host) || SAME_MACHINE_SUFFIX.test(host)) return WHERE.SERVER;
  if (!host.includes(".") || LAN_SUFFIX.test(host)) return WHERE.NETWORK;
  return null;
};

const _resolve = async (host) => {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve([]), LOOKUP_TIMEOUT_MS);
  });
  try {
    const found = await Promise.race([resolver.lookup(host), timeout]);
    return Array.isArray(found) ? found.map((entry) => String(entry?.address || "")).filter(Boolean) : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
};

const _cache = new Map();

export const forgetWhere = () => _cache.clear();

export const whereIs = (baseUrl) => {
  let url;
  try {
    url = new URL(baseUrl);
  } catch {
    return Promise.resolve({ where: WHERE.REMOTE, host: "" });
  }
  const host = url.host;
  if (_cache.has(host)) return _cache.get(host);
  const job = (async () => {
    const named = classifyName(url.hostname);
    if (named) return { where: named, host };
    const addresses = await _resolve(url.hostname);
    if (!addresses.length) return { where: WHERE.REMOTE, host };
    const kinds = new Set(addresses.map(classifyAddress));
    if (kinds.size === 1 && !kinds.has(WHERE.REMOTE)) return { where: [...kinds][0], host };
    if (!kinds.has(WHERE.REMOTE)) return { where: WHERE.NETWORK, host };
    return { where: WHERE.REMOTE, host };
  })();
  _cache.set(host, job);
  return job;
};
