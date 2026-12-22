const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const BLOCK = /<pre\b[^>]*>([\s\S]*?)<\/pre>|<(p|h[1-6]|li|blockquote)\b[^>]*>([\s\S]*?)<\/\2>|<hr\b[^>]*>/gi;
const INLINE_CODE = /<code\b[^>]*>([\s\S]*?)<\/code>/gi;

const MAX_BLOCKS = 4;
const MAX_CODE_BLOCKS = 2;
const MAX_CODE_LINES = 12;
const MAX_TEXT = 280;
const MAX_TEXTS_BEFORE = 2;

export const decode = (s) =>
  String(s ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? m;
    const cp = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isInteger(cp) && cp > 0 && cp < 0x110000 ? String.fromCodePoint(cp) : m;
  });

const _strip = (s) => String(s).replace(/<[^>]*>/g, "");

const _unwrapSnippets = (html) =>
  String(html || "")
    .replace(/<\/?div\b[^>]*>/gi, "")
    .replace(/<p\b[^>]*>\s*(?=<pre\b)/gi, "")
    .replace(/(<\/pre>)\s*<\/p>/gi, "$1");

const _code = (html) => {
  const lines = decode(_strip(html)).replace(/\s+$/, "").split("\n");
  return lines.length > MAX_CODE_LINES ? [...lines.slice(0, MAX_CODE_LINES), "…"].join("\n") : lines.join("\n");
};

const _inline = (html) => {
  const parts = [];
  let last = 0;
  for (const m of html.matchAll(INLINE_CODE)) {
    parts.push({ code: false, text: html.slice(last, m.index) }, { code: true, text: m[1] });
    last = m.index + m[0].length;
  }
  parts.push({ code: false, text: html.slice(last) });
  let budget = MAX_TEXT;
  const out = [];
  for (const p of parts) {
    if (budget <= 0) break;
    let text = decode(_strip(p.text)).replace(/\s+/g, " ");
    if (text.length > budget) text = `${text.slice(0, budget).trimEnd()}…`;
    budget -= text.length;
    if (text) out.push({ code: p.code, text });
  }
  if (out.length) {
    out[0].text = out[0].code ? out[0].text : out[0].text.trimStart();
    const end = out[out.length - 1];
    end.text = end.code ? end.text : end.text.trimEnd();
  }
  return out.filter((p) => p.text);
};

export const pickBlocks = (html) => {
  const picked = [];
  let codes = 0;
  let textsBefore = 0;
  let textsAfter = 0;
  for (const m of _unwrapSnippets(html).matchAll(BLOCK)) {
    if (m[1] !== undefined) {
      const code = _code(m[1]);
      if (!code.trim()) continue;
      picked.push({ type: "code", code });
      codes++;
      textsAfter = 0;
    } else if (m[2]) {
      if (/^h\d$/i.test(m[2])) continue;
      if (codes === 0 && textsBefore >= MAX_TEXTS_BEFORE) continue;
      if (codes > 0 && textsAfter >= 1) break;
      const inline = _inline(m[3]);
      if (!inline.length) continue;
      picked.push({ type: "text", inline });
      if (codes === 0) textsBefore++;
      else textsAfter++;
    } else if (codes > 0) {
      break;
    }
    if (codes >= MAX_CODE_BLOCKS || picked.length >= MAX_BLOCKS) break;
  }
  return picked;
};
