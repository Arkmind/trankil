import { lookup } from "node:dns/promises";

export const USER_AGENT = "Trankil-degoog/0.1 (+https://github.com/degoog-org/degoog)";
export const MAX_PAGE_CHARS = 6000;

const PAGE_TIMEOUT_MS = 8000;
const MAX_BYTES = 1_500_000;
const MAX_REDIRECTS = 3;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const PRIVATE_HOST = /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|arpa|test|invalid|example|onion)$/i;
const BINARY_TYPE = /^(image|video|audio|font)\/|^application\/(pdf|zip|gzip|octet-stream|json)/i;
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const DROP_BLOCKS = /<(script|style|noscript|template|svg|nav|header|footer|aside|form|iframe|button|select)\b[\s\S]*?<\/\1\s*>/gi;
const BLOCK_TAG = /<\/?(?:p|div|section|article|main|li|ul|ol|h[1-6]|br|tr|td|th|table|blockquote|pre|dd|dt)\b[^>]*>/gi;
const MAIN_PART = /<(article|main)\b[^>]*>([\s\S]*?)<\/\1\s*>/i;
const TITLE = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i;

const _privateV4 = (ip) => {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19))
  );
};

export const isPrivateIp = (ip) => {
  const value = String(ip || "").toLowerCase();
  if (!value.includes(":")) return _privateV4(value);
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(value);
  if (mapped) return _privateV4(mapped[1]);
  return value === "::" || value === "::1" || /^f[cd]/.test(value) || /^fe[89ab]/.test(value);
};

export const resolver = { lookup: (host) => lookup(host, { all: true }) };

const _resolvesPublic = async (host) => {
  try {
    const addresses = await resolver.lookup(host);
    return addresses.length > 0 && !addresses.some((entry) => isPrivateIp(entry.address));
  } catch {
    return false;
  }
};

export const publicUrl = (raw) => {
  let url;
  try {
    url = new URL(String(raw ?? ""));
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== "80" && url.port !== "443") return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host.includes(".") || PRIVATE_HOST.test(host)) return null;
  if (/^[\d.]+$/.test(host) || host.includes(":") || host.startsWith("[")) return null;
  url.hash = "";
  return url;
};

const _charset = (type) => {
  const match = /charset\s*=\s*["']?([\w-]+)/i.exec(type || "");
  return match ? match[1].toLowerCase() : "utf-8";
};

const _decoder = (charset) => {
  try {
    return new TextDecoder(charset);
  } catch {
    return new TextDecoder("utf-8");
  }
};

const _readText = async (res, charset) => {
  const decoder = _decoder(charset);
  if (!res.body?.getReader) return decoder.decode(new Uint8Array(await res.arrayBuffer()).slice(0, MAX_BYTES));
  const reader = res.body.getReader();
  let text = "";
  let bytes = 0;
  try {
    while (bytes < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  return text + decoder.decode();
};

export const fetchHtml = async (context, href, outer) => {
  const doFetch = context?.fetch;
  if (typeof doFetch !== "function") return "";
  const timeout = AbortSignal.timeout(PAGE_TIMEOUT_MS);
  const signal = outer ? AbortSignal.any([outer, timeout]) : timeout;
  let current = href;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (!(await _resolvesPublic(new URL(current).hostname))) return "";
    const res = await doFetch(current, {
      redirect: "manual",
      signal,
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5" },
    });
    if (REDIRECTS.has(res.status)) {
      const location = res.headers.get("location");
      let next = null;
      try {
        next = location ? publicUrl(new URL(location, current).href) : null;
      } catch {
        next = null;
      }
      if (!next) return "";
      current = next.href;
      continue;
    }
    if (!res.ok) return "";
    const type = res.headers.get("content-type") || "";
    if (BINARY_TYPE.test(type)) return "";
    return _readText(res, _charset(type));
  }
  return "";
};

const _entities = (text) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : " ";
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });

const _plain = (html) =>
  _entities(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(DROP_BLOCKS, " ")
      .replace(BLOCK_TAG, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ *\n[ \n]*/g, "\n")
    .trim();

export const pageText = (html, max = MAX_PAGE_CHARS) => {
  const source = String(html ?? "");
  const title = _plain(TITLE.exec(source)?.[1] ?? "").replace(/\s+/g, " ");
  const main = MAIN_PART.exec(source)?.[2];
  const body = _plain(main && _plain(main).length > 400 ? main : source.replace(/<head\b[\s\S]*?<\/head\s*>/i, " "));
  const text = body.length > max ? `${body.slice(0, max).replace(/\s+\S*$/, "")}…` : body;
  return { title, text };
};
