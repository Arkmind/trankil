import { aiService, safeUrl } from "../../_kit/kit.js";
import { MAX_CARDS, MAX_HEADING, fn, fold, text, titleList } from "./util.js";

const TAG = Object.freeze({ SERVER: "server", REQUEST: "request", TMDB: "tmdb" });
const KINDS = new Set(["movie", "tv"]);
const LOCAL_IMAGE = /^\/(?!\/)[\w./?=&%-]+$/;

const _localImage = (value) => (typeof value === "string" && LOCAL_IMAGE.test(value) ? value : "");

const _found = (hit) => {
  if (!hit || !KINDS.has(hit.kind) || !Number.isInteger(hit.id) || hit.id <= 0) return null;
  return { kind: hit.kind, id: hit.id, year: Number.isInteger(hit.year) ? hit.year : 0, img: _localImage(hit.poster), href: safeUrl(hit.href) };
};

const _card = async (entry, owned, deps) => {
  if (owned) return { ...entry, year: entry.year || owned.year, tag: TAG.SERVER, href: safeUrl(owned.href), img: _localImage(owned.img) };
  const find = aiService("tmdb.find");
  const hit = find ? _found(await Promise.resolve(find({ title: entry.title, year: entry.year }, { locale: deps.locale, signal: deps.signal })).catch(() => null)) : null;
  if (!hit) return { ...entry, tag: "", href: "", img: "" };
  const card = { ...entry, year: entry.year || hit.year, href: hit.href, img: hit.img };
  return deps.canRequest ? { ...card, tag: TAG.REQUEST, req: { t: hit.kind, id: hit.id } } : { ...card, tag: TAG.TMDB };
};

export const SHOW_TOOL = {
  name: "show_titles",
  group: "show",
  use: "show the films or series you recommend or list as cards",
  definition: () =>
    fn(
      "show_titles",
      `Show up to ${MAX_CARDS} films or series as cards under your answer, with their poster and whether they are on the user's server: the ${MAX_CARDS} best picks or most relevant titles, never more. Your written answer still comes with them: it answers the question in a few sentences and may name other titles in passing.`,
      {
        heading: { type: "string", description: "A short heading in the answer's language, like Where to start or Films." },
        items: {
          type: "array",
          maxItems: MAX_CARDS,
          items: {
            type: "object",
            properties: { title: { type: "string" }, year: { type: "integer" }, why: { type: "string", description: "One short line: why this one, or the role." } },
            required: ["title"],
          },
        },
      },
      ["items"],
    ),
  call: (args) => `show(${titleList(args.items, MAX_CARDS).length})`,
  run: async (args, deps) => {
    const items = titleList(args.items, MAX_CARDS);
    if (!items.length) return { content: "Call show_titles with items." };
    const found = deps.library ? await deps.library.lookup({}, { titles: items }).catch(() => null) : null;
    const owned = (entry) =>
      (found?.items || []).find((item) => fold(item.name) === fold(entry.title) && (!entry.year || !item.year || Math.abs(item.year - entry.year) <= 1)) || null;
    const cards = await Promise.all(items.map((entry) => _card(entry, owned(entry), deps)));
    const status = cards.map((c) => `${c.title}${c.year ? ` (${c.year})` : ""}: ${c.tag === TAG.SERVER ? "on the user's server" : deps.library ? "not on the user's server" : "shown"}`);
    return {
      cards: { heading: text(args.heading, MAX_HEADING), items: cards.map(({ title, year: y, why, tag, href, img, req }) => ({ title, year: y, why: why || "", tag, href, img, ...(req ? { req } : {}) })) },
      content: `Shown as cards under your answer. ${status.join("; ")}. Do not repeat the list in your text.`,
      info: { count: cards.length },
    };
  },
};
