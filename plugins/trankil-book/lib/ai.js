import { formatNumber } from "../_kit/kit.js";
import { config, toolContext } from "./config.js";
import { searchBooks, workDescription } from "./openlibrary.js";
import { bestBook } from "./pick.js";

const NS = "trankil-book-slot";
const OL_SITE = "https://openlibrary.org";
const MAX_TITLE = 120;
const MAX_AUTHORS = 4;
const MAX_SUBJECTS = 10;
const LANG = /^[a-z]{2}$/;

const _text = (value, max = MAX_TITLE) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

const _say = (slot, key, vars, locale) => {
  const text = slot.t?.(`${NS}.${key}`, vars, locale);
  return typeof text === "string" && text !== `${NS}.${key}` ? text : "";
};

const _lang = (ctx) => {
  const lang = String(ctx?.lang || ctx?.locale || "").slice(0, 2).toLowerCase();
  return LANG.test(lang) ? lang : "";
};

const _language = (lang) => {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(lang) || lang;
  } catch {
    return lang;
  }
};

const _access = (doc) => {
  const where = doc.lending ? `${OL_SITE}/books/${doc.lending}` : `${OL_SITE}/works/${doc.id}`;
  if (doc.access === "public") return `Free to read on Open Library: ${where}`;
  return doc.access === "borrowable" ? `Can be borrowed on Open Library: ${where}` : "";
};

const _bookText = (doc, description, lang) =>
  [
    `${doc.title}${doc.authors.length ? ` by ${doc.authors.slice(0, MAX_AUTHORS).join(", ")}` : ""}${doc.year ? `, first published in ${doc.year}` : ""}. Open Library work ${doc.id}.`,
    doc.edition?.title && doc.edition.title !== doc.title ? `${_language(lang)} edition title: ${doc.edition.title}.` : "",
    `Editions: ${doc.editions || "unknown"}, listed at ${OL_SITE}/works/${doc.id}/editions`,
    _access(doc),
    doc.subjects.length ? `Subjects: ${doc.subjects.slice(0, MAX_SUBJECTS).join(", ")}.` : "",
    doc.place ? `Set in: ${doc.place}.` : "",
    description ? `Summary: ${description}` : "",
  ]
    .filter(Boolean)
    .join("\n");

const _editions = (slot, count, locale) => {
  if (!count) return "";
  return count === 1 ? _say(slot, "editionsOne", {}, locale) : _say(slot, "editions", { count: formatNumber(count, locale) }, locale);
};

const _summary = (slot, doc, locale) =>
  [doc.edition?.title || doc.title, doc.authors[0] || "", doc.year ? String(doc.year) : "", _editions(slot, doc.editions, locale)].filter(Boolean).join(" · ");

const _run = async (slot, args, ctx) => {
  const title = _text(args?.title);
  const author = _text(args?.author);
  if (!title) return { text: "Call book_info with a title.", summary: "" };
  const context = toolContext(ctx?.signal);
  const { cache } = config();
  const lang = _lang(ctx);
  const search = [title, author].filter(Boolean).join(" ");
  const doc = bestBook(await searchBooks(context, cache, search, lang), { term: title, author, query: search }, true);
  if (!doc) {
    return { text: `Open Library has no book called "${title}"${author ? ` by ${author}` : ""}.`, summary: _say(slot, "ai.noBook", { title }, ctx?.locale) };
  }
  const description = await workDescription(context, cache, doc.id).catch(() => "");
  return {
    text: _bookText(doc, description, lang),
    summary: _summary(slot, doc, ctx?.locale),
    sources: [{ title: `${doc.title} - Open Library`, url: `${OL_SITE}/works/${doc.id}`, snippet: description, name: "Open Library" }],
  };
};

export const toolsFor = (slot) => [
  {
    name: "book_info",
    group: "books",
    use: "look up a book: author, first publication, summary, editions",
    description:
      "One book from Open Library: its author, the year it was first published, a short summary, its subjects and setting, how many editions exist (with the edition title in the user's language when there is one), and whether it can be read or borrowed free on Open Library.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "The book's title, in the user's language or the original." },
        author: { type: "string", description: "The author's name, when known, to pick the right book." },
      },
      required: ["title"],
    },
    call: (args) => `openlibrary.search(${JSON.stringify(_text(args?.title))}${_text(args?.author) ? `, author: ${JSON.stringify(_text(args.author))}` : ""})`,
    run: (args, ctx) => _run(slot, args, ctx),
  },
];
