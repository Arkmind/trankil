import { fold } from "../_kit/kit.js";
import { norm } from "./match.js";
import { cached, tmdb } from "./tmdb.js";

const ARTICLE = /^(?:the|a|an|le|la|les|l|un|une)\s+/;
const MAX_RIVALS = 20;

export const DE = "(?:du\\s+film\\s+|de\\s+la\\s+serie\\s+|des\\s+|du\\s+|de\\s+la\\s+|de\\s+(?=l')|de\\s+|d')?";
export const GENERIC_INTENTS = new Set(["cast", "watch", "release", "summary"]);

const _bare = (value) => norm(value).replace(ARTICLE, "");

export const exactTitle = (term, titles) => {
  const q = _bare(term);
  return Boolean(q) && titles.some((title) => title && _bare(title) === q);
};

export const folded = (raw) => {
  let text = "";
  const at = [];
  for (let i = 0; i < raw.length; ) {
    const ch = String.fromCodePoint(raw.codePointAt(i));
    const piece = /\s/.test(ch) ? " " : fold(ch);
    for (let k = 0; k < piece.length; k += 1) at.push(i);
    text += piece;
    i += ch.length;
  }
  at.push(raw.length);
  return { text, at };
};

const _cut = (term, rule, f, m) => {
  const rest = rule.suffix ? term.slice(0, f.at[m.index]) : term.slice(f.at[m.index + m[0].length]);
  return rest.replace(/^[\s:,·-]+|[\s:,·?!-]+$/g, "");
};

export const stripWords = (query, rules) => {
  let term = String(query || "").trim().replace(/\s+/g, " ").replace(/[?!]+$/, "").trim();
  const out = { term, keyword: false, specific: false, intent: null, lang: null, fields: {} };
  const used = new Set();
  for (let changed = true; changed; ) {
    changed = false;
    const f = folded(term);
    for (const rule of rules) {
      if (used.has(rule) || (rule.when && !rule.when(term))) continue;
      const m = f.text.match(rule.re);
      if (!m) continue;
      const before = term;
      const rest = _cut(term, rule, f, m);
      const fields = rule.read ? rule.read(m) : {};
      if (!rest || fields === null || Object.keys(fields).some((k) => out.fields[k] !== undefined)) continue;
      used.add(rule);
      term = rest;
      Object.assign(out.fields, fields);
      if (rule.keyword !== false) out.keyword = true;
      if (rule.specific) out.specific = true;
      if (rule.intent && (!out.intent || !GENERIC_INTENTS.has(out.intent))) out.intent = rule.intent;
      if (rule.lang && !(typeof rule.lang === "function" && !rule.lang(m, before))) out.lang = "fr";
      changed = true;
      break;
    }
  }
  out.term = term;
  return out;
};

export const rivalPopularity = (context, key, cache, kind, term, language, minVotes) =>
  cached(cache, `rival:${kind}:${language}:${norm(term)}`, async () => {
    const data = await tmdb(context, key, `search/${kind}`, { query: term, language, include_adult: "false" });
    const best = (data?.results || [])
      .slice(0, MAX_RIVALS)
      .filter((r) => (r?.vote_count || 0) >= minVotes && exactTitle(term, [r.title, r.original_title, r.name, r.original_name]))
      .reduce((top, r) => Math.max(top, Number(r.popularity) || 0), 0);
    return { popularity: best };
  }).then((v) => v?.popularity || 0);
