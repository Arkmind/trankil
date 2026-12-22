const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const PRE = /<pre\b[^>]*class="([^"]*)"[^>]*>([\s\S]*?)<\/pre>/gi;
const BRUSH = /\bbrush:\s*(js|javascript|ts|typescript|css|html|json|sh|bash)\b/i;
const MAX_CODE_LINES = 10;
const MAX_SUMMARY = 360;
const FORMATTING = /<\/?(?:a|abbr|b|br|code|em|i|kbd|p|samp|span|strong|sub|sup|var)\b[^>]*>/gi;

export const decode = (s) =>
  String(s ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? m;
    const cp = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isInteger(cp) && cp > 0 && cp < 0x110000 ? String.fromCodePoint(cp) : m;
  });

const _strip = (s) => String(s).replace(/<[^>]*>/g, "");

const _stripFormatting = (s) => String(s).replace(FORMATTING, "");

const _lines = (html) =>
  decode(_strip(html))
    .split("\n")
    .map((l) => l.replace(/\s+$/, ""))
    .filter((l) => l.trim());

const _cap = (lines) => (lines.length > MAX_CODE_LINES ? [...lines.slice(0, MAX_CODE_LINES), "…"] : lines).join("\n");

export const pickCode = (body) => {
  const blocks = [];
  for (const section of Array.isArray(body) ? body : []) {
    if (section?.type !== "prose" || typeof section.value?.content !== "string") continue;
    for (const m of section.value.content.matchAll(PRE)) {
      if (!BRUSH.test(m[1])) continue;
      const lines = _lines(m[2]);
      if (lines.length) blocks.push({ lines, interactive: /\binteractive-example\b/.test(m[1]) });
    }
  }
  const pick = blocks.find((b) => b.interactive) || blocks.find((b) => b.lines.length <= MAX_CODE_LINES) || blocks[0];
  return pick ? _cap(pick.lines) : "";
};

const _summary = (s, strip = _stripFormatting) => {
  const text = decode(strip(s)).replace(/\s+/g, " ").trim();
  if (text.length <= MAX_SUMMARY) return text;
  const cut = text.slice(0, MAX_SUMMARY);
  const stop = cut.lastIndexOf(". ");
  return stop > MAX_SUMMARY / 2 ? cut.slice(0, stop + 1) : `${cut.trimEnd()}…`;
};

const _section = (body, id) =>
  (Array.isArray(body) ? body : []).find((s) => s?.type === "prose" && s.value?.id === id && typeof s.value.content === "string")?.value.content || "";

const _syntax = (body) => {
  const m = _section(body, "syntax").match(/<pre\b[^>]*>([\s\S]*?)<\/pre>/i);
  return m ? _cap(_lines(m[1])) : "";
};

const _baseline = (doc) => {
  const level = doc?.baseline?.baseline ?? doc?.status?.baseline;
  if (level === "high" || level === "low") return level;
  return level === false ? "limited" : "";
};

export const extractDoc = (doc) => ({
  title: decode(_stripFormatting(doc?.title || "")),
  summary: _summary(doc?.summary || ""),
  baseline: _baseline(doc),
  compat: Array.isArray(doc?.browserCompat) && doc.browserCompat.length > 0,
  code: pickCode(doc?.body),
  syntax: _syntax(doc?.body),
  returns: _summary(_section(doc?.body, "return_value"), _strip),
  path: String(doc?.mdn_url || ""),
});
