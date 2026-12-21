const ETY_NAMES = {
  "LL.": "Late Latin",
  "ML.": "Medieval Latin",
  "NL.": "New Latin",
  "VL.": "Vulgar Latin",
  "la-lat": "Late Latin",
  "la-med": "Medieval Latin",
  "la-new": "New Latin",
  "la-vul": "Vulgar Latin",
  "la-cla": "Classical Latin",
  "gem-pro": "Proto-Germanic",
  "gmw-pro": "Proto-West Germanic",
  "ine-pro": "Proto-Indo-European",
  "itc-pro": "Proto-Italic",
  "grk-pro": "Proto-Hellenic",
  "sla-pro": "Proto-Slavic",
  "cel-pro": "Proto-Celtic",
  "roa-opt": "Old Galician-Portuguese",
  "frk": "Frankish",
};
const PREFIX = {
  "inh+": "Inherited from",
  "bor+": "Borrowed from",
  "der+": "Derived from",
  lbor: "Learned borrowing from",
  slbor: "Semi-learned borrowing from",
  ubor: "Unadapted borrowing from",
  obor: "Orthographic borrowing from",
  cal: "Calque of",
  calque: "Calque of",
  "cal+": "Calque of",
  sl: "Semantic loan from",
  psm: "Phono-semantic matching of",
};
const SOURCE_TEMPLATES = new Set([
  "inh", "der", "bor", "inherited", "derived", "borrowed", "uder", "lbor", "slbor", "ubor", "obor",
  "cal", "calque", "cal+", "sl", "psm", "inh+", "bor+", "der+",
]);
const MENTION_TEMPLATES = new Set(["m", "mention", "m-self", "l", "link", "ll", "l-self"]);
const COGNATE_TEMPLATES = new Set(["cog", "cognate", "noncog", "ncog", "nc"]);
const AFFIX_TEMPLATES = new Set(["af", "affix", "prefix", "pre", "suffix", "suf", "compound", "com", "confix", "con"]);
const GLOSS_TEMPLATES = new Set(["q", "qualifier", "i", "qual", "gloss", "gl"]);
const MAX_ETYMOLOGY = 260;
const MAX_SYNONYMS = 6;
const I_OPEN = "\u0001";
const I_CLOSE = "\u0002";

const _escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const _langName = (code) => {
  if (ETY_NAMES[code]) return ETY_NAMES[code];
  try {
    const name = new Intl.DisplayNames("en", { type: "language", fallback: "none" }).of(code);
    return name || "";
  } catch {
    return "";
  }
};

const _split = (inner) => {
  const parts = inner.split("|");
  const name = parts.shift().trim();
  const positional = [];
  const named = {};
  for (const part of parts) {
    const eq = part.indexOf("=");
    if (eq > 0 && /^[\w-]+$/.test(part.slice(0, eq).trim())) named[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
    else positional.push(part.trim());
  }
  return { name, positional, named };
};

const _clean = (word) => String(word || "").replace(/<[^>]*>/g, "").trim();

const _term = (word, alt, gloss, italic = true) => {
  const shown = _clean(alt) || (_clean(word) === "-" ? "" : _clean(word));
  const term = shown ? (italic ? `${I_OPEN}${shown}${I_CLOSE}` : shown) : "";
  const g = _clean(gloss);
  return [term, g ? `(“${g}”)` : ""].filter(Boolean).join(" ");
};

const _template = (inner) => {
  const { name, positional: p, named: n } = _split(inner);
  const key = name.toLowerCase();
  if (SOURCE_TEMPLATES.has(key)) {
    const lang = _langName(p[1]);
    const body = [lang, _term(p[2], p[3] || n.alt, p[4] || n.t || n.gloss)].filter(Boolean).join(" ");
    const prefix = PREFIX[key] && !n.notext ? PREFIX[key] : "";
    const text = prefix ? `${prefix} ${body}` : body;
    return n.nocap && text ? text[0].toLowerCase() + text.slice(1) : text;
  }
  if (MENTION_TEMPLATES.has(key)) return _term(p[1], p[2] || n.alt, p[3] || n.t || n.gloss, key.startsWith("m"));
  if (COGNATE_TEMPLATES.has(key)) {
    return [_langName(p[0]), _term(p[1], p[2] || n.alt, p[3] || n.t || n.gloss)].filter(Boolean).join(" ");
  }
  if (AFFIX_TEMPLATES.has(key)) {
    return p.slice(1).filter((x) => x && x !== "-").map((x) => `${I_OPEN}${_clean(x)}${I_CLOSE}`).join(" + ");
  }
  if (GLOSS_TEMPLATES.has(key)) return p[0] ? `(${_clean(p[0])})` : "";
  if (key === "w" || key === "pedia" || key === "glossary" || key === "lang" || key === "taxlink") {
    return _clean(key === "lang" ? p[1] : p[1] || p[0]);
  }
  if (key === "etyl") return _langName(p[0]);
  if (key === "doublet") return p[1] ? `Doublet of ${I_OPEN}${_clean(p[1])}${I_CLOSE}` : "";
  if (key === "clipping" || key === "clip") return p[1] ? `Clipping of ${I_OPEN}${_clean(p[1])}${I_CLOSE}` : "";
  if (key === "blend") return p.length > 2 ? `Blend of ${p.slice(1).filter(Boolean).map((x) => `${I_OPEN}${_clean(x)}${I_CLOSE}`).join(" + ")}` : "";
  if (key === "onom" || key === "onomatopoeic") return "Onomatopoeic";
  if (key === "unk" || key === "unknown") return "Unknown";
  if (key === "...") return "…";
  return "";
};

const _expand = (text) => {
  let out = text;
  for (let i = 0; i < 12; i += 1) {
    const next = out.replace(/\{\{([^{}]*)\}\}/g, (_, inner) => _template(inner));
    if (next === out) break;
    out = next;
  }
  return out.replace(/\{\{|\}\}/g, "");
};

const _links = (text) =>
  text
    .replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, "$1")
    .replace(/'''(.*?)'''/g, "$1")
    .replace(/''(.*?)''/g, `${I_OPEN}$1${I_CLOSE}`);

export const languageSection = (wikitext, language) => {
  if (!wikitext || !language) return "";
  const lines = String(wikitext).split("\n");
  const head = new RegExp(`^==\\s*${_escRe(language)}\\s*==\\s*$`);
  const start = lines.findIndex((line) => head.test(line));
  if (start === -1) return "";
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^==[^=].*==\s*$/.test(line));
  return (end === -1 ? rest : rest.slice(0, end)).join("\n");
};

export const ipa = (section) => {
  for (const [, inner] of section.matchAll(/\{\{IPA\|([^{}]*)\}\}/g)) {
    const { positional } = _split(`IPA|${inner}`);
    const value = positional.slice(1).find((x) => /^[/[]/.test(x));
    if (value) return value;
  }
  return "";
};

const _synonymWords = (args) =>
  args
    .map((x) => x.replace(/<[^>]*>/g, "").trim())
    .filter((x) => x && !x.includes(":") && x !== "-");

export const synonyms = (section, code) => {
  const found = [];
  const add = (word) => {
    const w = _clean(_links(word)).replace(/[\u0001\u0002]/g, "");
    if (w && !found.includes(w)) found.push(w);
  };
  const lines = section.split("\n");
  let inSynonyms = false;
  for (const line of lines) {
    const heading = line.match(/^=+\s*([^=]+?)\s*=+\s*$/);
    if (heading) {
      inSynonyms = /^synonyms$/i.test(heading[1]);
      continue;
    }
    for (const [, inner] of line.matchAll(/\{\{(?:syn|synonyms)\|([^{}]*)\}\}/g)) {
      const { positional } = _split(`syn|${inner}`);
      if (positional[0] === code) _synonymWords(positional.slice(1)).forEach(add);
    }
    if (!inSynonyms || !line.startsWith("*")) continue;
    for (const [, inner] of line.matchAll(/\{\{(?:l|col\d?|col-auto)\|([^{}]*)\}\}/g)) {
      const { positional } = _split(`l|${inner}`);
      _synonymWords(positional.slice(1)).forEach(add);
    }
    for (const [, word] of line.matchAll(/\[\[(?:[^\]|:]*\|)?([^\]|:]+)\]\]/g)) add(word);
  }
  return found.slice(0, MAX_SYNONYMS);
};

export const etymology = (section) => {
  const lines = section.split("\n");
  const start = lines.findIndex((line) => /^===+\s*Etymology(?:\s+\d+)?\s*===+\s*$/i.test(line));
  if (start === -1) return [];
  const para = [];
  for (const line of lines.slice(start + 1)) {
    if (/^=/.test(line)) break;
    if (!line.trim()) {
      if (para.length) break;
      continue;
    }
    para.push(line.trim());
  }
  const raw = para
    .join(" ")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[\s\S]*?<\/ref>/g, "");
  const text = _links(_expand(raw))
    .replace(/<[^>]*>/g, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/([,;])(?:\s*[,;])+/g, "$1")
    .replace(/^[\s,;:.]+/, "")
    .trim();
  const first = (text.match(/^.*?[.!?](?=\s+[A-Z]|$)/) || [text])[0].trim();
  if (!first || first.length > MAX_ETYMOLOGY || !/[A-Za-z]/.test(first)) return [];
  const sentence = /[.!?]$/.test(first) ? first : `${first}.`;
  return sentence
    .split(new RegExp(`(${I_OPEN}[^${I_CLOSE}]*${I_CLOSE})`))
    .filter(Boolean)
    .map((part) => (part.startsWith(I_OPEN) ? { i: part.slice(1, -1) } : { t: part.replace(/[\u0001\u0002]/g, "") }));
};
