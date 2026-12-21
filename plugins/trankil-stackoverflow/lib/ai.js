import { formatNumber, safeLocale } from "../_kit/kit.js";
import { parseQuery } from "./query.js";

const NS = "trankil-stackoverflow-slot";
const PREFIX = "stackoverflow ";
const MAX_QUERY = 140;
const MAX_LANGUAGE = 24;
const MAX_SNIPPET = 300;
const CONTROL = /[\u0000-\u001f\u007f]/g;

const _tr = (slot, locale) => (key, vars = {}) => {
  const full = `${NS}.${key}`;
  const out = slot?.t?.(full, vars, locale);
  return typeof out === "string" && out !== full ? out : "";
};

const _clean = (value, max) => String(value ?? "").replace(CONTROL, " ").replace(/\s+/g, " ").trim().slice(0, max);

const _signal = (a, b) => (a && b ? AbortSignal.any([a, b]) : a || b);

const _context = (fetch, signal) => ({ fetch: (url, init = {}) => fetch(url, { ...init, signal: _signal(init.signal, signal) }) });

const _parse = (question, language) => {
  const lead = `${PREFIX}${language ? `${language} ` : ""}`;
  const room = MAX_QUERY - lead.length;
  const words = question.length > room ? question.slice(0, room + 1).replace(/\s+\S*$/, "") : question;
  return parseQuery(`${lead}${words}`);
};

const _block = (b) => (b.type === "code" ? `\`\`\`\n${b.code}\n\`\`\`` : b.inline.map((p) => (p.code ? `\`${p.text}\`` : p.text)).join(""));

const _plain = (blocks) => blocks.find((b) => b.type === "text")?.inline.map((p) => p.text).join("").slice(0, MAX_SNIPPET) || "";

const _votes = (tr, score, locale) => {
  const count = formatNumber(score, locale);
  return new Intl.PluralRules(safeLocale(locale)).select(score) === "one" ? tr("votesOne", { count }) : tr("votes", { count });
};

export const toolsFor = (slot, { fetch = null, search = null, answer = null, thread = null } = {}) => [
  {
    name: "stackoverflow_answer",
    group: "code",
    use: "the best Stack Overflow answer, with its code, for a programming how-to question",
    description:
      "Find the Stack Overflow question that matches a programming how-to and return its best answer (the accepted one unless the top-voted answer is far ahead): the main explanation and code, the score, the author and the licence. Ask in English key words with the language, like \"python remove duplicates from list\" or \"git undo last commit\". The question page is added as a numbered result to cite.",
    parameters: {
      type: "object",
      properties: {
        question: { type: "string", description: "The how-to question in a few key words, like remove duplicates from array." },
        language: { type: "string", description: "The language or tool, like javascript, python, git or css. Optional when the question names it." },
      },
      required: ["question"],
    },
    call: (args) => `stackoverflow(${JSON.stringify(_clean(args?.question, 80))}${_clean(args?.language, MAX_LANGUAGE) ? `, ${_clean(args?.language, MAX_LANGUAGE)}` : ""})`,
    run: async (args, ctx) => {
      const tr = _tr(slot, ctx?.locale);
      const question = _clean(args?.question, MAX_QUERY);
      const language = _clean(args?.language, MAX_LANGUAGE).replace(/[^\w#+.-]/g, "");
      if (!question) return { text: "Call stackoverflow_answer with a programming question.", summary: "" };
      const parsed = _parse(question, language);
      if (!parsed) {
        return { text: `Could not turn "${question}" into a Stack Overflow search: ask with the language and two to fourteen key words, like "python remove duplicates from list". Nothing was searched.`, summary: tr("ai.none") };
      }
      if (typeof fetch !== "function" || typeof search !== "function" || typeof answer !== "function") throw new Error("Stack Overflow is not reachable from this widget");
      const context = _context(fetch, ctx?.signal);
      const id = await search(context, parsed);
      const found = id ? await answer(context, id) : null;
      if (!found) return { text: `No Stack Overflow question with an answer matched "${parsed.q}"${parsed.tag ? ` in ${parsed.tag}` : ""}: nothing found.`, summary: tr("ai.none") };
      const url = typeof thread === "function" ? thread(found.questionId) : `https://stackoverflow.com/questions/${encodeURIComponent(found.questionId)}`;
      const credit = [found.accepted ? "accepted" : "top-voted, not the accepted one", `${found.score.toLocaleString("en-US")} votes`, found.author ? `by ${found.author}` : "", found.license].filter(Boolean).join(", ");
      const label = tr(found.accepted ? "accepted" : "top");
      return {
        text: `Stack Overflow question: ${found.title || `#${found.questionId}`}\nBest answer (${credit}), shortened to its main explanation and code:\n\n${found.blocks.map(_block).join("\n\n")}`,
        summary: [label, _votes(tr, found.score, ctx?.locale), found.title].filter(Boolean).join(" · "),
        sources: [{ title: found.title || "Stack Overflow answer", url, snippet: _plain(found.blocks), name: "Stack Overflow" }],
      };
    },
  },
];
