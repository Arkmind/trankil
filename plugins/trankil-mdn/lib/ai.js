import { parseQuery } from "./query.js";

const NS = "trankil-mdn-slot";
const MDN = "https://developer.mozilla.org";
const LOCALE = "en-US";
const MAX_NAME = 60;
const CONTROL = /[\u0000-\u001f\u007f]/g;

const SUPPORT = {
  high: "Baseline widely available: it has worked across the major browsers for a long time.",
  low: "Baseline newly available: it works in the latest version of every major browser, older versions may lack it.",
  limited: "Limited availability: not supported in every major browser yet.",
};

const BADGE = { high: "baselineHigh", low: "baselineLow", limited: "limited" };

const _tr = (slot, locale) => (key, vars = {}) => {
  const full = `${NS}.${key}`;
  const out = slot?.t?.(full, vars, locale);
  return typeof out === "string" && out !== full ? out : "";
};

const _name = (args) => String(args?.name ?? "").replace(CONTROL, " ").replace(/\s+/g, " ").trim().slice(0, MAX_NAME);

const _target = (name) => parseQuery(name) || parseQuery(`mdn ${name}`);

const _signal = (a, b) => (a && b ? AbortSignal.any([a, b]) : a || b);

const _context = (fetch, signal) => ({ fetch: (url, init = {}) => fetch(url, { ...init, signal: _signal(init.signal, signal) }) });

const _text = (doc, url) => {
  const support = SUPPORT[doc.baseline] || (doc.compat ? "See the browser compatibility table on the page." : "");
  return [
    `${doc.title} (MDN Web Docs)`,
    doc.summary,
    doc.syntax ? `Syntax:\n${doc.syntax}` : "",
    doc.returns ? `Return value: ${doc.returns}` : "",
    support ? `Browser support: ${support}${doc.compat ? ` Details: ${url}#browser_compatibility` : ""}` : "",
    doc.code && doc.code !== doc.syntax ? `Example:\n${doc.code}` : "",
  ]
    .filter(Boolean)
    .join("\n");
};

export const toolsFor = (slot, { fetch = null, load = null } = {}) => [
  {
    name: "mdn_reference",
    group: "code",
    use: "what a JavaScript, Web API, HTML or CSS name does, its syntax and browser support",
    description:
      "Read the MDN Web Docs page for a JavaScript or Web platform name: its summary, syntax, return value, an example and Baseline browser support. Takes identifiers like Array.prototype.at, Promise.all, IntersectionObserver, \"fetch API\" or <dialog>, or a few words like css grid gap. The MDN page is added as a numbered result to cite.",
    parameters: {
      type: "object",
      properties: { name: { type: "string", description: "The identifier or topic, like Array.prototype.flat, structuredClone, <dialog> or web share API." } },
      required: ["name"],
    },
    call: (args) => `mdn(${JSON.stringify(_name(args))})`,
    run: async (args, ctx) => {
      const tr = _tr(slot, ctx?.locale);
      const name = _name(args);
      const parsed = name ? _target(name) : null;
      if (!parsed) return { text: name ? `"${name}" is not something to look up on MDN: give an identifier like Array.prototype.at or a short topic. Nothing was searched.` : "Call mdn_reference with a name.", summary: name ? tr("ai.none", { name }) : "" };
      if (typeof fetch !== "function" || typeof load !== "function") throw new Error("MDN is not reachable from this widget");
      const doc = await load(_context(fetch, ctx?.signal), parsed, LOCALE);
      if (!doc) return { text: `MDN has no page for "${name}": nothing found.`, summary: tr("ai.none", { name }) };
      const url = `${MDN}${doc.path}`;
      return {
        text: _text(doc, url),
        summary: [doc.title, BADGE[doc.baseline] ? tr(BADGE[doc.baseline]) : ""].filter(Boolean).join(" · "),
        sources: [{ title: `${doc.title} - MDN`, url, snippet: doc.summary, name: "MDN" }],
      };
    },
  },
];
