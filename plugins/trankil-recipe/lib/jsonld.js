import { lookup } from "node:dns/promises";
import { safeUrl } from "../_kit/kit.js";

export const USER_AGENT = "Trankil-degoog/0.1 (+https://github.com/degoog-org/degoog)";

const PAGE_TIMEOUT_MS = 4000;
const MAX_BYTES = 1_500_000;
const MAX_REDIRECTS = 3;
const MAX_DEPTH = 6;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const PRIVATE_HOST = /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|arpa|test|invalid|example|onion)$/i;
const SKIP_HOST = /(^|\.)(youtube\.com|youtu\.be|wikipedia\.org|wikimedia\.org|wiktionary\.org|reddit\.com|facebook\.com|instagram\.com|tiktok\.com|twitter\.com|x\.com|linkedin\.com|quora\.com|pinterest\.[a-z.]+)$/i;
const SKIP_PATH = /\.(pdf|jpe?g|png|gif|webp|avif|svg|mp4|webm|mp3|zip|gz|docx?|xlsx?|pptx?|json|xml|txt)$/i;
const BINARY_TYPE = /^(image|video|audio|font)\/|^application\/(pdf|zip|gzip|octet-stream|json)/i;
const LD_SCRIPT = /<script\b[^>]*\btype\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script\s*>/gi;
const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", shy: "", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“",
  laquo: "«", raquo: "»", hellip: "…", ndash: "–", mdash: "—", middot: "·", bull: "•", deg: "°", euro: "€", copy: "©",
  reg: "®", trade: "™", times: "×", frac12: "½", frac14: "¼", frac34: "¾", eacute: "é", Eacute: "É", egrave: "è",
  Egrave: "È", ecirc: "ê", Ecirc: "Ê", euml: "ë", agrave: "à", Agrave: "À", acirc: "â", Acirc: "Â", auml: "ä", aring: "å",
  ccedil: "ç", Ccedil: "Ç", icirc: "î", iuml: "ï", ocirc: "ô", Ocirc: "Ô", ouml: "ö", oslash: "ø", ugrave: "ù", ucirc: "û",
  uuml: "ü", ntilde: "ñ", oelig: "œ", OElig: "Œ", aelig: "æ", szlig: "ß", iexcl: "¡", iquest: "¿",
};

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

export const siteHost = (hostname) => String(hostname || "").toLowerCase().replace(/\.$/, "").replace(/^www\d?\./, "");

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

export const candidates = (results, { max = 6, perHost = 1 } = {}) => {
  const out = [];
  const seen = new Set();
  const perSite = new Map();
  for (const result of Array.isArray(results) ? results : []) {
    const url = publicUrl(result?.url);
    if (!url || SKIP_PATH.test(url.pathname)) continue;
    const host = siteHost(url.hostname);
    if (SKIP_HOST.test(host) || seen.has(url.href) || (perSite.get(host) || 0) >= perHost) continue;
    seen.add(url.href);
    perSite.set(host, (perSite.get(host) || 0) + 1);
    out.push({ url: url.href, host, rank: out.length });
    if (out.length >= max) break;
  }
  return out;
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

export const fetchHtml = async (context, href) => {
  const doFetch = context?.fetch;
  if (typeof doFetch !== "function") return "";
  const signal = AbortSignal.timeout(PAGE_TIMEOUT_MS);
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

const _parse = (raw) => {
  const text = String(raw)
    .trim()
    .replace(/^<!--/, "")
    .replace(/-->$/, "")
    .replace(/^\s*(?:\/\/\s*)?<!\[CDATA\[/, "")
    .replace(/(?:\/\/\s*)?\]\]>\s*$/, "")
    .trim();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    try {
      return JSON.parse(text.replace(/[\u0000-\u001f]+/g, " "));
    } catch {
      return null;
    }
  }
};

export const jsonLdNodes = (html) => {
  const nodes = [];
  const walk = (value, depth) => {
    if (depth > MAX_DEPTH || value == null || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (const item of value) walk(item, depth + 1);
      return;
    }
    if (value["@type"]) nodes.push(value);
    if (value["@graph"]) walk(value["@graph"], depth + 1);
    if (value.mainEntity && typeof value.mainEntity === "object") walk(value.mainEntity, depth + 1);
  };
  for (const match of String(html || "").matchAll(LD_SCRIPT)) walk(_parse(match[1]), 0);
  return nodes;
};

export const typesOf = (node) =>
  [].concat(node?.["@type"] ?? []).map((t) => String(t).replace(/^.*[/:#]/, ""));

export const isType = (node, types) => typesOf(node).some((t) => types.some((type) => type.toLowerCase() === t.toLowerCase()));

export const makeResolver = (nodes) => {
  const byId = new Map();
  for (const node of nodes) if (typeof node?.["@id"] === "string") byId.set(node["@id"], node);
  return (value) => {
    if (value && typeof value === "object" && !Array.isArray(value) && typeof value["@id"] === "string" && !value["@type"]) {
      return byId.get(value["@id"]) ?? value;
    }
    return value;
  };
};

export const cleanText = (value, max = 200) => {
  if (value == null || typeof value === "object") return "";
  const text = String(value)
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
      if (entity[0] === "#") {
        const code = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
      }
      return ENTITIES[entity] ?? ENTITIES[entity.toLowerCase()] ?? match;
    })
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
};

export const nameOf = (value, resolve = (v) => v, max = 80) => {
  const node = resolve(Array.isArray(value) ? value[0] : value);
  return cleanText(node && typeof node === "object" ? node.name : node, max);
};

export const imageUrl = (value, base, resolve = (v) => v) => {
  let node = resolve(Array.isArray(value) ? value[0] : value);
  if (node && typeof node === "object") node = node.url || node.contentUrl || node["@id"];
  if (typeof node !== "string" || !node.trim()) return "";
  try {
    return safeUrl(new URL(node.trim(), base).href);
  } catch {
    return "";
  }
};

export const numberOf = (value) => {
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
  if (typeof value !== "string") return NaN;
  let s = value.replace(/[^\d.,-]/g, "");
  const dot = s.lastIndexOf(".");
  const comma = s.lastIndexOf(",");
  if (dot !== -1 && comma !== -1) {
    const dec = dot > comma ? "." : ",";
    s = s.split(dec === "." ? "," : ".").join("").replace(dec, ".");
  } else if (comma !== -1) {
    s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  }
  return s ? Number(s) : NaN;
};

export const normTokens = (text) =>
  String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

export const collect = async (context, results, { cache, pick, max = 6, perHost = 1, ns = "trankil" }) => {
  const list = candidates(results, { max, perHost });
  const items = await Promise.all(
    list.map(async (page) => {
      try {
        const hit = await cache?.get(page.url);
        if (hit) return hit.item ? { ...hit.item, rank: page.rank } : null;
        const html = await fetchHtml(context, page.url);
        if (!html) return null;
        const nodes = jsonLdNodes(html);
        const item = nodes.length ? pick(nodes, { ...page, resolve: makeResolver(nodes) }) : null;
        await cache?.set(page.url, { item: item ?? null });
        return item ? { ...item, rank: page.rank } : null;
      } catch (err) {
        console.debug(`[${ns}] page skipped: ${err?.name || "error"}`);
        return null;
      }
    }),
  );
  return items.filter(Boolean);
};
