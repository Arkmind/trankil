import { safeUrl } from "../_kit/kit.js";

const MAX_ITEMS = 30;
const MAX_TITLE = 300;
const MAX_SUMMARY = 600;
const IMAGE_EXT = /\.(?:jpe?g|png|webp|gif|avif)(?:[?#]|$)/i;

const NAMED = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", middot: "·", bull: "•",
  eacute: "é", egrave: "è", ecirc: "ê", euml: "ë", agrave: "à", acirc: "â", auml: "ä", ccedil: "ç",
  icirc: "î", iuml: "ï", ocirc: "ô", ouml: "ö", ugrave: "ù", ucirc: "û", uuml: "ü", oelig: "œ",
  Eacute: "É", Egrave: "È", Agrave: "À", Ccedil: "Ç", copy: "©", reg: "®", trade: "™", euro: "€",
};

const _escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const _codePoint = (n) => {
  try {
    return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  } catch {
    return "";
  }
};

export const decodeEntities = (s) =>
  String(s ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (match, ref) => {
    if (ref[0] !== "#") return NAMED[ref] ?? NAMED[ref.toLowerCase()] ?? match;
    return _codePoint(ref[1] === "x" || ref[1] === "X" ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10));
  });

const _unwrap = (raw) => {
  const s = String(raw ?? "");
  const cdata = [...s.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>/g)];
  return cdata.length ? cdata.map((m) => m[1]).join("") : decodeEntities(s);
};

const _stripTags = (html) =>
  decodeEntities(
    String(html)
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();

const _clip = (s, max) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

const _elements = (block, name) => {
  const n = _escapeRe(name);
  return [...block.matchAll(new RegExp(`<${n}(?=[\\s/>])([^>]*?)(?:/>|>([\\s\\S]*?)</${n}\\s*>)`, "gi"))].map((m) => ({
    attrs: m[1] || "",
    inner: m[2] ?? "",
  }));
};

const _first = (block, names) => {
  for (const name of names) {
    const el = _elements(block, name).find((e) => e.inner.trim());
    if (el) return el.inner;
  }
  return "";
};

const _attr = (attrs, name) => {
  const m = String(attrs).match(new RegExp(`\\b${_escapeRe(name)}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
  return m ? decodeEntities(m[1] ?? m[2] ?? "").trim() : "";
};

const _abs = (href, base) => {
  try {
    return safeUrl(new URL(href, base).href);
  } catch {
    return "";
  }
};

const _link = (block, base) => {
  for (const el of _elements(block, "link")) {
    const rel = _attr(el.attrs, "rel");
    const href = _attr(el.attrs, "href");
    if (href && (!rel || rel === "alternate")) return _abs(href, base);
    if (!href && el.inner.trim()) return _abs(_unwrap(el.inner).trim(), base);
  }
  const guid = _elements(block, "guid").find((e) => !/ispermalink\s*=\s*["']false/i.test(e.attrs));
  const id = guid ? _unwrap(guid.inner).trim() : _unwrap(_first(block, ["id"])).trim();
  return /^https?:\/\//i.test(id) ? _abs(id, base) : "";
};

const _image = (block, base) => {
  for (const el of _elements(block, "media:thumbnail")) {
    const url = _abs(_attr(el.attrs, "url"), base);
    if (url) return url;
  }
  for (const el of _elements(block, "media:content")) {
    const url = _abs(_attr(el.attrs, "url"), base);
    const medium = _attr(el.attrs, "medium");
    const type = _attr(el.attrs, "type");
    if (url && (medium === "image" || type.startsWith("image/") || (!medium && !type && IMAGE_EXT.test(url)))) return url;
  }
  for (const el of _elements(block, "enclosure")) {
    const url = _abs(_attr(el.attrs, "url"), base);
    if (url && (_attr(el.attrs, "type").startsWith("image/") || IMAGE_EXT.test(url))) return url;
  }
  for (const el of _elements(block, "itunes:image")) {
    const url = _abs(_attr(el.attrs, "href"), base);
    if (url) return url;
  }
  const html = _unwrap(_first(block, ["content:encoded", "content", "description", "summary"]));
  const img = html.match(/<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
  return img ? _abs(decodeEntities(img[1] ?? img[2]), base) : "";
};

const _date = (block) => {
  const raw = _unwrap(_first(block, ["pubDate", "published", "updated", "dc:date", "issued"])).trim();
  const ms = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(ms) ? ms : null;
};

const _item = (block, base) => {
  const title = _clip(_stripTags(_unwrap(_first(block, ["title"]))), MAX_TITLE);
  const url = _link(block, base);
  if (!title || !url) return null;
  const summary = _clip(_stripTags(_unwrap(_first(block, ["description", "summary", "content:encoded", "content"]))), MAX_SUMMARY);
  return { title, url, summary, date: _date(block), image: _image(block, base) };
};

const _siteName = (title) => {
  const short = title.split(/\s+[-–—|]\s+/)[0].trim();
  return short.length >= 2 ? short : title;
};

export const parseFeed = (xml, feedUrl) => {
  const text = String(xml ?? "").replace(/<!--[\s\S]*?-->/g, "");
  if (!/<(rss|feed|rdf:RDF)\b/i.test(text)) return null;
  const blocks = [...text.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)].map((m) => m[2]);
  const headEnd = text.search(/<(item|entry)\b/i);
  const head = headEnd === -1 ? text : text.slice(0, headEnd);
  const title = _siteName(_clip(_stripTags(_unwrap(_first(head, ["title"]))), 120));
  let host = "";
  try {
    host = new URL(feedUrl).hostname.replace(/^www\./, "");
  } catch {}
  const items = blocks
    .slice(0, MAX_ITEMS * 2)
    .map((b) => _item(b, feedUrl))
    .filter(Boolean)
    .slice(0, MAX_ITEMS);
  return { title: title || host, site: _link(head, feedUrl) || "", items };
};
