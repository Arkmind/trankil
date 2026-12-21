import { POS as FR_POS } from "./frwiktionary.js";

const NS = "trankil-define-slot";
const MAX_WORD = 60;
const WIKIS = {
  en: { page: "https://en.wiktionary.org/wiki/", name: "Wiktionary", label: "English" },
  fr: { page: "https://fr.wiktionary.org/wiki/", name: "Wiktionnaire", label: "French" },
};

const _tr = (slot, locale) => (key, vars = {}) => {
  const full = `${NS}.${key}`;
  const out = slot?.t?.(full, vars, locale);
  return typeof out === "string" && out !== full ? out : "";
};

const _word = (args) => String(args?.word ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_WORD);

const _dict = (args) => (Object.hasOwn(WIKIS, String(args?.dictionary ?? "")) ? args.dictionary : "");

const _posKey = (pos) => {
  const raw = String(pos || "").toLowerCase().trim();
  return (FR_POS[raw] || raw).replace(/\s+/g, "_");
};

const _cap = (s) => (s ? s[0].toLocaleUpperCase() + s.slice(1) : s);

const _posName = (tr, pos) => tr(`pos.${_posKey(pos)}`) || _cap(String(pos || "").trim());

const _signal = (a, b) => (a && b ? AbortSignal.any([a, b]) : a || b);

const _watch = (fetch, signal, failures) => async (url, init = {}) => {
  try {
    const res = await fetch(url, { ...init, signal: _signal(init.signal, signal) });
    if (!res.ok && res.status !== 404) failures.push(res.status);
    return res;
  } catch (err) {
    failures.push(err);
    throw err;
  }
};

const _etymology = (parts) => (Array.isArray(parts) ? parts.map((p) => p?.i ?? p?.t ?? "").join("").trim() : "");

const _text = (entry, wiki) => {
  const lines = [`${entry.word}${entry.language ? ` (${entry.language})` : ""}`];
  if (entry.ipa) lines.push(`Pronunciation: ${entry.ipa}`);
  for (const part of entry.parts) {
    lines.push(_cap(_posKey(part.pos).replace(/_/g, " ")));
    part.defs.forEach((d, i) => lines.push(`  ${i + 1}. ${d.text}${d.example ? ` Example: "${d.example}"` : ""}`));
  }
  if (entry.synonyms?.length) lines.push(`Synonyms: ${entry.synonyms.join(", ")}`);
  const ety = _etymology(entry.etymology);
  if (ety) lines.push(`Etymology: ${ety}`);
  lines.push(`From the ${WIKIS[wiki].label} Wiktionary${wiki === "fr" ? " (written in French)" : ""}; these are the main meanings, the entry may list more.`);
  return lines.join("\n");
};

const _found = (tr, entry) => {
  const wiki = entry.wiki === "fr" ? "fr" : "en";
  const url = `${WIKIS[wiki].page}${encodeURIComponent(entry.title)}`;
  const parts = [...new Set(entry.parts.map((p) => _posName(tr, p.pos)).filter(Boolean))].join(", ");
  const label = tr("label", { word: entry.word });
  return {
    text: _text(entry, wiki),
    summary: [label, parts].filter(Boolean).join(" · "),
    sources: [{ title: `${entry.word} - ${WIKIS[wiki].name}`, url, snippet: entry.parts[0]?.defs[0]?.text || "", name: WIKIS[wiki].name }],
  };
};

export const toolsFor = (slot, { fetch = null, find = null } = {}) => [
  {
    name: "define_word",
    group: "dict",
    use: "what a word means, how it is pronounced, its synonyms and where it comes from",
    description:
      "Look a word or a short expression up in Wiktionary: its parts of speech with the main meanings and an example, the pronunciation (IPA), synonyms and etymology. The English Wiktionary explains words of any language in English; the French Wiktionary explains them in French. The Wiktionary page is added as a numbered result to cite.",
    parameters: {
      type: "object",
      properties: {
        word: { type: "string", description: "The word or short expression, like serene, raison d'être or ephemeral." },
        dictionary: { type: "string", enum: ["en", "fr"], description: "Which Wiktionary to read: en or fr. Default: the language of the question, then the other one." },
      },
      required: ["word"],
    },
    call: (args) => `define(${JSON.stringify(_word(args))}${_dict(args) ? `, ${_dict(args)}` : ""})`,
    run: async (args, ctx) => {
      const tr = _tr(slot, ctx?.locale);
      const word = _word(args);
      if (!/\p{L}/u.test(word)) return { text: "Call define_word with a word or a short expression.", summary: "" };
      if (typeof find !== "function" || typeof fetch !== "function") throw new Error("Wiktionary is not reachable from this widget");
      const asked = _dict(args);
      const first = String(ctx?.lang || ctx?.locale || "").toLowerCase().startsWith("fr") ? "fr" : "en";
      const dicts = asked ? [asked] : [first, first === "fr" ? "en" : "fr"];
      const failures = [];
      const context = { fetch: _watch(fetch, ctx?.signal, failures) };
      for (const dict of dicts) {
        const entry = await find(context, word, dict);
        if (entry?.parts?.length) return _found(tr, entry);
      }
      if (failures.length) throw new Error("Wiktionary did not answer");
      const where = dicts.map((d) => WIKIS[d].label).join(" or the ");
      return { text: `No entry for "${word}" in the ${where} Wiktionary: nothing found.`, summary: tr("ai.none", { word }) };
    },
  },
];
