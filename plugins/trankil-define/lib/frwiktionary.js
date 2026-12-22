const I_OPEN = "\u0001";
const I_CLOSE = "\u0002";
const MAX_ETYMOLOGY = 260;
const MAX_SYNONYMS = 6;
const LANG_HEAD = /^==\s*\{\{langue\|([a-z-]{2,12})\}\}\s*==\s*$/;
const POS_HEAD = /^===+\s*\{\{S\|([^|}]+)\|([a-z-]{2,12})(?:\|[^}]*)?\}\}\s*===+\s*$/;
const SECTION_HEAD = /^===+\s*\{\{S\|([^|}]+)(?:\|[^}]*)?\}\}\s*===+\s*$/;

export const POS = {
  nom: "noun", "nom commun": "noun", substantif: "noun", adjectif: "adjective", adj: "adjective", verbe: "verb",
  adverbe: "adverb", adv: "adverb", "nom propre": "proper_noun", pronom: "pronoun", préposition: "preposition",
  conjonction: "conjunction", "conjonction de coordination": "conjunction", interjection: "interjection",
  onomatopée: "interjection", article: "article", "article défini": "article", "article indéfini": "article",
  déterminant: "determiner", "adjectif démonstratif": "determiner", "adjectif possessif": "determiner",
  "adjectif numéral": "numeral", numéral: "numeral", particule: "particle", locution: "phrase",
  "locution-phrase": "phrase", "locution phrase": "phrase", "locution nominale": "phrase",
  "locution verbale": "phrase", "locution adjectivale": "phrase", "locution adverbiale": "phrase",
  "locution prépositive": "prepositional_phrase", proverbe: "proverb", préfixe: "prefix", suffixe: "suffix",
  abréviation: "abbreviation", sigle: "initialism", acronyme: "acronym", symbole: "symbol", lettre: "letter",
};

const DROP = new Set([
  "date", "siècle", "siècle2", "réf", "réf ?", "référence nécessaire", "ébauche-déf", "ébauche-exe", "ébauche-étym",
  "ébauche-pron", "ébauche", "cf", "voir", "note", "m", "f", "n", "mf", "mf ?", "pron", "phon", "conj", "i", "t",
  "invar", "sp", "p", "s", "nobr", "lien web", "ouvrage", "périodique", "source", "citation",
  "ex", "exemple", "r", "réf-", "refnec", "lien brisé", "trad", "ws", "w2", "nom w", "(", ")", "-", "doute",
]);

const SUPERSCRIPTS = new Set(["e", "er", "re", "ers", "res", "nd", "nde"]);
const LABELS = {
  trans: "Transitif", intrans: "Intransitif", intr: "Intransitif", pronl: "Pronominal", prnl: "Pronominal",
  réfl: "Réfléchi", impers: "Impersonnel", absol: "Absolument", fam: "Familier", vulg: "Vulgaire", pop: "Populaire",
  péj: "Péjoratif", vx: "Vieilli", litt: "Littéraire", fig: "Figuré", sout: "Soutenu",
};

const _split = (inner) => {
  const parts = inner.split("|");
  const name = parts.shift().trim();
  const positional = [];
  const named = {};
  for (const part of parts) {
    const eq = part.indexOf("=");
    if (eq > 0 && /^[\p{L}\d _-]+$/u.test(part.slice(0, eq).trim())) named[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
    else positional.push(part.trim());
  }
  return { name, positional, named };
};

const _langName = (code) => {
  try {
    return new Intl.DisplayNames("fr", { type: "language", fallback: "none" }).of(code) || "";
  } catch {
    return "";
  }
};

const _cap = (s) => (s ? s[0].toLocaleUpperCase("fr") + s.slice(1) : "");

const _isLang = (s) => /^[a-z]{2,3}(?:-[a-z]{2,4})?$/.test(s);

const _italic = (s) => (s ? `${I_OPEN}${s}${I_CLOSE}` : "");

const _template = (inner) => {
  const { name, positional: p, named: n } = _split(inner);
  const key = name.toLowerCase();
  if (DROP.has(key) || key.startsWith("citation/") || key.startsWith("réf")) return "";
  if (SUPERSCRIPTS.has(key) && !p.length) return key;
  if (LABELS[key] && p.every((x) => !x || _isLang(x))) return `(${LABELS[key]})`;
  if (key === "étyl" || key === "etyl") {
    const lang = _langName(p[0]);
    const word = n.dif || p[3] || n.mot || p[2] || "";
    const shown = p[3] && p[2] && !n.dif ? `${_italic(p[2])}, ${_italic(p[3])}` : _italic(word);
    const sense = n.sens || p[4] || "";
    return [lang, shown, sense ? `(« ${sense} »)` : ""].filter(Boolean).join(" ");
  }
  if (key === "composé de") {
    const parts = p.filter((x) => x && !_isLang(x));
    if (parts.length < 2) return "";
    const head = n.m === "1" || n.m === "oui" ? "Composé de" : "composé de";
    return `${head} ${parts.map(_italic).join(" et de ")}`;
  }
  if (key === "lexique") {
    const labels = p.filter((x) => x && !_isLang(x));
    return labels.length ? `(${labels.map(_cap).join(", ")})` : "";
  }
  if (key === "term" || key === "terme" || key === "info lex" || key === "sens") return p[0] ? `(${_cap(p[0])})` : "";
  if (key === "w") return p[1] || p[0] || "";
  if (key === "lien" || key === "l") return n.dif || p[0] || "";
  if (key === "lang") return p[1] || "";
  if (key === "nom w pc" || key === "pc" || key === "smcp" || key === "petites capitales") return p.filter(Boolean).join(" ");
  if (key === "polytonique" || key === "polytonique2") return p[0] || "";
  if (key === "recons") return p[0] ? `*${p[0]}` : "";
  if (key === "variante de" || key === "variante orthographique de") return p[0] ? `Variante de ${p[0]}` : "";
  if (key === "par extension") return "(Par extension)";
  if (key === "en particulier") return "(En particulier)";
  if (/^[\p{Ll}][\p{Ll} ’'-]{2,30}$/u.test(name) && p.every((x) => !x || _isLang(x))) return `(${_cap(name)})`;
  if (/^\p{Lu}[\p{Ll}’'-]{2,30}$/u.test(name) && p.length <= 1 && p.every((x) => !x || _isLang(x)) && !Object.keys(n).length && !/wiki|commons/i.test(name)) return `(${name})`;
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
    .replace(/\[https?:\/\/\S+\s+([^\]]*)\]/g, "$1")
    .replace(/'''(.*?)'''/g, "$1")
    .replace(/''(.*?)''/g, `${I_OPEN}$1${I_CLOSE}`);

const _strip = (text) =>
  String(text)
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[\s\S]*?<\/ref>/g, "")
    .replace(/<\/?nowiki>/g, "");

const _plain = (text) =>
  _links(_expand(_links(_strip(text).replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, "$1"))))
    .replace(/<[^>]*>/g, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .trim();

const _noMarks = (s) => s.replace(/[\u0001\u0002]/g, "");

export const isRedirect = (wikitext) => String(wikitext || "").match(/^#REDIRECT(?:ION)?\s*\[\[([^\]|#]+)/i)?.[1]?.trim() || "";

export const languageSections = (wikitext) => {
  const lines = String(wikitext || "").split("\n");
  const out = [];
  let current = null;
  for (const line of lines) {
    const head = line.match(LANG_HEAD);
    if (head) {
      current = { code: head[1], lines: [] };
      out.push(current);
      continue;
    }
    if (current && /^==[^=]/.test(line)) current = null;
    if (current) current.lines.push(line);
  }
  return out;
};

const _joinTemplate = (lines, start) => {
  let text = lines[start];
  let depth = (text.match(/\{\{/g) || []).length - (text.match(/\}\}/g) || []).length;
  for (let i = start + 1; depth > 0 && i < lines.length && i < start + 12; i += 1) {
    text += ` ${lines[i].trim()}`;
    depth = (text.match(/\{\{/g) || []).length - (text.match(/\}\}/g) || []).length;
  }
  return text;
};

const _example = (line) => {
  const body = _links(_strip(line.replace(/^#\*\s*/, "")).replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, "$1"));
  const tpl = body.match(/^\{\{\s*exemple\s*\|([\s\S]*)\}\}\s*$/i);
  let text = body;
  if (tpl) {
    let inner = tpl[1];
    for (let i = 0; i < 8; i += 1) {
      const next = inner.replace(/\{\{([^{}]*)\}\}/g, (_, x) => _template(x));
      if (next === inner) break;
      inner = next;
    }
    text = _split(`exemple|${inner}`).positional[0] || "";
  } else if (/\{\{/.test(body)) {
    text = _expand(body);
  }
  return _noMarks(text).replace(/\s+/g, " ").trim();
};

const _parts = (lines) => {
  const parts = [];
  let part = null;
  let last = null;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const pos = line.match(POS_HEAD);
    if (pos) {
      part = { pos: pos[1].trim(), flexion: /\|flexion\b/.test(line), defs: [] };
      parts.push(part);
      last = null;
      continue;
    }
    if (SECTION_HEAD.test(line) || /^=+[^=]/.test(line)) {
      part = null;
      continue;
    }
    if (!part) continue;
    if (/^#(?![*:#])/.test(line)) {
      const text = _noMarks(_plain(line.replace(/^#\s*/, "")));
      last = /\p{L}/u.test(text.replace(/^\([^)]*\)\s*/, "")) ? { text, example: "" } : null;
      if (last) part.defs.push(last);
      continue;
    }
    if (last && !last.example && /^#\*/.test(line)) last.example = _example(_joinTemplate(lines, i)) || "";
  }
  const kept = parts.filter((p) => p.defs.length);
  return [...kept.filter((p) => !p.flexion), ...kept.filter((p) => p.flexion)].map(({ pos, defs }) => ({ pos, defs }));
};

const _ipa = (lines) => {
  for (const line of lines) {
    for (const [, inner] of line.matchAll(/\{\{pron\|([^{}|]+)\|[a-z-]+\}\}/g)) {
      const value = inner.trim();
      if (value && value !== " ") return `\\${value}\\`;
    }
  }
  return "";
};

const _synonyms = (lines) => {
  const found = [];
  let inside = false;
  for (const line of lines) {
    const head = line.match(/^=+\s*\{\{S\|([^|}]+)/);
    if (head || /^=/.test(line)) {
      if (found.length) break;
      inside = Boolean(head) && /^synonymes$/i.test(head[1].trim());
      continue;
    }
    if (!inside || !line.startsWith("*")) continue;
    for (const [, target, label] of line.matchAll(/\[\[([^\]|:]+)(?:\|([^\]]*))?\]\]/g)) {
      const word = (label || target).trim();
      if (word && !found.includes(word)) found.push(word);
      break;
    }
  }
  return found.slice(0, MAX_SYNONYMS);
};

const _etymology = (lines) => {
  const start = lines.findIndex((line) => /^===+\s*\{\{S\|étymologie\}\}\s*===+\s*$/i.test(line));
  if (start === -1) return [];
  const first = lines.slice(start + 1).find((line) => line.startsWith(":") || /^=/.test(line));
  if (!first || /^=/.test(first)) return [];
  const text = _plain(first.replace(/^:+\s*/, ""))
    .replace(/^[\s,;:.]+/, "")
    .trim();
  const sentence = (text.match(/^.*?[.!?](?=\s+\p{Lu}|$)/u) || [text])[0].trim();
  if (!sentence || sentence.length > MAX_ETYMOLOGY || !/\p{L}{3}/u.test(_noMarks(sentence))) return [];
  const done = _cap(/[.!?]$/.test(sentence) ? sentence : `${sentence}.`);
  return done
    .split(new RegExp(`(${I_OPEN}[^${I_CLOSE}]*${I_CLOSE})`))
    .filter(Boolean)
    .map((part) => (part.startsWith(I_OPEN) ? { i: part.slice(1, -1) } : { t: _noMarks(part) }))
    .filter((part) => part.i || part.t);
};

export const languageLabel = (code) => _cap(_langName(code) || code);

export const parseEntry = (wikitext, preferred = "fr") => {
  const sections = languageSections(wikitext);
  const order = [...sections.filter((s) => s.code === preferred), ...sections.filter((s) => s.code !== preferred)];
  for (const section of order) {
    const parts = _parts(section.lines);
    if (!parts.length) continue;
    return {
      code: section.code,
      language: languageLabel(section.code),
      parts,
      ipa: _ipa(section.lines),
      synonyms: _synonyms(section.lines),
      etymology: _etymology(section.lines),
    };
  }
  return null;
};
