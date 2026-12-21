import { fold } from "../_kit/kit.js";

const NS = "trankil-translate-slot";
const CODE = /^[a-z]{2,3}(-[a-z]{2,4})?$/i;
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/g;
const MAX_INPUT = 2000;
const MAX_ARG = 40;
const MAX_CALL = 60;
const MAX_SUMMARY_TEXT = 80;

const _arg = (value, max = MAX_ARG) => String(value ?? "").replace(CONTROL, " ").replace(/\s+/g, " ").trim().slice(0, max);

const _input = (value) => String(value ?? "").replace(CONTROL, " ").replace(/[ \t]+/g, " ").trim().slice(0, MAX_INPUT);

const _clip = (value, max) => {
  const s = _arg(value, Infinity);
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
};

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const out = slot?.t?.(full, vars, locale);
  return typeof out === "string" && out !== full ? out : "";
};

const _code = (value, langs) => {
  const raw = _arg(value);
  if (!raw) return "";
  const lower = raw.toLowerCase();
  if (!langs) return CODE.test(raw) ? lower : "";
  const found = langs.find((l) => l.code.toLowerCase() === lower) || langs.find((l) => fold(l.name) === fold(raw));
  return found ? found.code : "";
};

const _offered = (langs) => (langs ? ` It offers: ${langs.map((l) => `${l.code} (${l.name})`).join(", ")}.` : "");

export const toolsFor = (slot, { ready = () => false, languages = null, translate = null, displayName = (code) => code } = {}) => [
  {
    name: "translate",
    group: "translate",
    use: "translate a text into another language with the user's own LibreTranslate",
    description:
      "Translate a word, a sentence or a short text into another language with the user's own LibreTranslate server. The source language is detected unless given. Languages are codes such as en, fr, de, es, it, ja or zh.",
    parameters: {
      type: "object",
      properties: {
        text: { type: "string", description: "The text to translate, up to 2000 characters." },
        target: { type: "string", description: "The language to translate into, as a code such as en or fr." },
        source: { type: "string", description: "The text's language, as a code, when known. Default: detected." },
      },
      required: ["text", "target"],
    },
    call: (args) => {
      const source = _arg(args?.source);
      return `translate(${JSON.stringify(_clip(args?.text, MAX_CALL))}, to: "${_arg(args?.target, 10)}"${source && source !== "auto" ? `, from: "${_arg(source, 10)}"` : ""})`;
    },
    available: () => ready(),
    run: async (args, ctx) => {
      const text = _input(args?.text);
      if (!text) return { text: "Call translate with the text to translate.", summary: "" };
      const langs = await languages().catch(() => null);
      const name = (code, locale) => displayName(code, locale, langs?.find((l) => l.code === code)?.name);
      const target = _code(args?.target, langs);
      const asked = _arg(args?.source);
      const source = asked && asked.toLowerCase() !== "auto" ? _code(asked, langs) : "auto";
      if (!target || !source) {
        const wanted = !target ? _arg(args?.target) : asked;
        return {
          text: `The user's LibreTranslate does not offer the language "${wanted}".${_offered(langs)}`,
          summary: _say(slot, "ai.unsupported", { lang: wanted }, ctx?.locale),
        };
      }
      if (source === target) return { text: `The text is already in ${name(target, "en")} (${target}): nothing to translate.`, summary: "" };
      const result = await translate(text, source, target, ctx?.signal);
      if (!result?.text) throw new Error("empty translation");
      const from = source === "auto" ? result.detected : source;
      const into = `${name(target, "en")} (${target})`;
      const vars = { to: name(target, ctx?.locale), text: _clip(result.text, MAX_SUMMARY_TEXT) };
      return {
        text: `Translated ${from ? `from ${name(from, "en")} (${from}) ` : ""}into ${into} by the user's LibreTranslate:\n${result.text}`,
        summary: from ? _say(slot, "ai.done", { ...vars, from: name(from, ctx?.locale) }, ctx?.locale) : _say(slot, "ai.into", vars, ctx?.locale),
      };
    },
  },
];
