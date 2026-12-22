import { SLOT_POSITIONS, chip, esc, fold, formatNumber, link, localize, makeT, offerAiTools, proxyImage, queryLocale, source, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { config, setRuntime } from "./lib/config.js";
import { findEvidence, isBareTitle, norm } from "./lib/match.js";
import { searchBooks, workDescription, workDoc, workFromEdition } from "./lib/openlibrary.js";
import { bestBook, bookMatches } from "./lib/pick.js";

const NS = "trankil-book-slot";
const KIND = "book";
const MAX_TERM = 60;
const OL_SITE = "https://openlibrary.org";
const COVERS = "https://covers.openlibrary.org/b/id";
const WORLDCAT = "https://search.worldcat.org/search";

const KEYWORD = /^(?<term>.+?)\s+(?<kw>book|novel|novella|ebook|e-book|paperback|audiobook|livre|roman|bouquin)(?:\s+(?:by|par|de|d['\u2019])\s*(?<author>.+))?$/iu;
const BY_AUTHOR = /^(?<title>.+?)\s+(?:by|par)\s+(?<author>.+)$/iu;
const BY_DE = /^(?<title>.+)\s+(?:de\s+|d['\u2019]\s*)(?<author>.+)$/iu;
const FR_KEYWORD = /^(?:livre|roman|bouquin|livre audio|bd|bande dessinee|resume|resume du livre|auteur|auteur du livre|ecrivain)$/;
const FR_SUFFIX = /^(?<rest>.+?) (?<kw>livre audio|bande dessinee|resume du livre|resume|auteur du livre|auteur|ecrivain|bd)$/d;
const FR_PREFIX = new RegExp(
  "^(?:" +
    "(?<kind>(?:le |un |une |la )?(?:livre audio|livre|roman|bouquin|bd|bande dessinee|ebook|novel|book)) |" +
    "(?<ask>qui (?:a|à) ecrit |qui est l'auteur |(?:l')?auteur |(?:l')?ecrivain |(?:le )?resume )(?:(?:du |le |de |d'un )(?:livre|roman|bd) )?(?<of>de la |de l'|du |des |de |d')?" +
    ")(?<rest>.+)$",
  "d",
);
const ARTICLE_OF = [
  [/^du $/, "le "],
  [/^des $/, "les "],
  [/^de la $/, "la "],
  [/^de l'$/, "l'"],
];

const EVIDENCE = [
  ["work", /openlibrary\.org\/works\/(OL\d+W)/],
  ["edition", /openlibrary\.org\/books\/(OL\d+M)/],
  ["page", /(goodreads\.com\/(?:[a-z]{2}\/)?book\/show\/\d+)/],
  ["page", /(babelio\.com\/livres\/)/],
  ["page", /(senscritique\.com\/livre\/)/],
  ["page", /(thestorygraph\.com\/books\/)/],
  ["page", /(wikipedia\.org\/wiki\/[^?#]*_(?:\(|%28)(?:[^?#()]*_)?(?:novel|novella|book|roman|livre)(?:\)|%29))/i],
];
const WIKI_PAGE = /^https?:\/\/[a-z]{2,3}\.(?:m\.)?wikipedia\.org\/wiki\/([^?#:]+)$/i;
const TOP_RESULTS = 8;

const GENRES = [
  ["genres.sciencefiction", /^science fiction\b/i],
  ["genres.fantasy", /^fantasy\b/i],
  ["genres.mystery", /^(?:detective and mystery|mystery|crime)\b/i],
  ["genres.thriller", /^(?:thriller|suspense)/i],
  ["genres.horror", /^horror\b/i],
  ["genres.romance", /^(?:romance|love stories)\b/i],
  ["genres.historical", /^historical fiction\b/i],
  ["genres.poetry", /^(?:poetry|poems)\b/i],
  ["genres.comics", /^(?:comic books|graphic novels|comics)\b/i],
  ["genres.biography", /^(?:biography|autobiography)\b/i],
  ["genres.children", /^(?:children's fiction|children's stories|juvenile fiction)\b/i],
  ["genres.drama", /^(?:drama|plays)\b/i],
];

const _cut = (raw, folded, [from, to]) => (raw.length === folded.length ? raw.slice(from, to) : folded.slice(from, to)).trim();

const _valid = (term, author, named = false) =>
  term.length <= MAX_TERM && (isBareTitle(term) || (named && /^\d{1,4}$/.test(term))) && (!author || isBareTitle(author));

const _article = (of) => ARTICLE_OF.find(([pattern]) => pattern.test(of))?.[1] ?? "";

const _withAuthor = (rest, q, lang) => {
  const by = rest.match(BY_AUTHOR) || rest.match(BY_DE);
  const term = by ? by.groups.title.trim() : rest;
  const author = by ? by.groups.author.trim() : "";
  if (by && _valid(term, author, true)) return { term, author, query: q === rest ? rest : q, search: rest, hint: true, lang };
  return _valid(rest, "", true) ? { term: rest, author: "", query: q === rest ? rest : q, search: rest, hint: true, lang } : null;
};

const _french = (raw) => {
  const folded = fold(raw);
  const prefix = folded.match(FR_PREFIX);
  if (prefix) {
    const [from, to] = prefix.indices.groups.rest;
    const rest = `${_article(prefix.groups.of || "")}${_cut(raw, folded, [from, to])}`;
    if (prefix.groups.kind && /^(?:de |du |des |d')/.test(fold(rest))) return undefined;
    const lang = /^(?:(?:le |un |une |la )?(?:ebook|novel|book) )/.test(folded) ? "" : "fr";
    return _withAuthor(rest, rest, lang);
  }
  const suffix = folded.match(FR_SUFFIX);
  if (suffix) {
    if (suffix.groups.kw === "resume" && !/résumé|resume du/i.test(raw) && !/^(?:le|la|les|l'|un|une)\b/.test(folded)) return undefined;
    const [from, to] = suffix.indices.groups.rest;
    return _withAuthor(_cut(raw, folded, [from, to]), raw, "fr");
  }
  return undefined;
};

export const parseQuery = (query) => {
  const q = String(query || "").trim().replace(/\s+/g, " ").replace(/[\u2019\u2018`´]/g, "'");
  const french = _french(q);
  if (french !== undefined) return french;
  const match = q.match(KEYWORD);
  if (match) {
    const term = match.groups.term.trim();
    const author = (match.groups.author || "").trim();
    if (!_valid(term, author, true)) return null;
    const fr = FR_KEYWORD.test(fold(match.groups.kw));
    const search = fr && !/^(?:le|la|les|l'|un|une|des)$/i.test(term) ? [term, author].filter(Boolean).join(" ") : q;
    return { term, author, query: q, search, hint: true, lang: fr ? "fr" : "" };
  }
  if (!isBareTitle(q)) return null;
  const by = q.match(BY_AUTHOR);
  if (by) return { term: by.groups.title.trim(), author: by.groups.author.trim(), query: q, search: q, hint: false, lang: /\spar\s/i.test(q) ? "fr" : "" };
  const de = q.match(BY_DE);
  return de
    ? { term: de.groups.title.trim(), author: de.groups.author.trim(), query: q, search: q, hint: false, lang: "fr" }
    : { term: q, author: "", query: q, search: q, hint: false, lang: "" };
};

const _wikiTitle = (url) => {
  const m = String(url || "").match(WIKI_PAGE);
  if (!m) return "";
  try {
    return decodeURIComponent(m[1]).replace(/_/g, " ").replace(/\s*\([^)]*\)$/, "");
  } catch {
    return "";
  }
};

const _titlePage = (results, parsed) => {
  if (!parsed.author) return null;
  const wanted = norm(parsed.term);
  const hit = (Array.isArray(results) ? results : []).slice(0, TOP_RESULTS).find((r) => wanted && norm(_wikiTitle(r?.url)) === wanted);
  return hit ? { type: "page", id: hit.url, url: hit.url } : null;
};

const _resolve = async (context, parsed, ev, lang) => {
  const { cache } = config();
  if (ev?.type === "work" || ev?.type === "edition") {
    const id = ev.type === "work" ? ev.id : await workFromEdition(context, cache, ev.id);
    const doc = id ? await workDoc(context, cache, id, lang) : null;
    return doc && bookMatches(doc, parsed) ? doc : null;
  }
  return bestBook(await searchBooks(context, cache, parsed.search, lang), parsed, Boolean(ev));
};

const _genre = (tr, subjects, locale) => {
  for (const subject of subjects) {
    const hit = GENRES.find(([, pattern]) => pattern.test(subject));
    if (hit) return tr(hit[0], undefined, locale);
  }
  return "";
};

const ENGLISH_WORDS = /\b(?:the|and|of|is|was|with|his|her|their|to|in|a|an)\b/gi;
const FRENCH_TEXT = /\b(?:le|la|les|et|des|est|une|du|dans|qui|sur|au|aux|un|il|elle)\b/gi;

const _textLang = (text) => {
  const en = (String(text).match(ENGLISH_WORDS) || []).length;
  const fr = (String(text).match(FRENCH_TEXT) || []).length;
  return en > fr * 2 ? "en" : fr > en * 2 ? "fr" : "";
};

const _placeSlug = (place) => place.toLowerCase().replace(/\s+/g, "_");

const _shownTitle = (doc) => doc.edition?.title || doc.title;

const _chips = (tr, doc, locale) => {
  const work = `${OL_SITE}/works/${doc.id}`;
  const read = doc.access === "borrowable" || doc.access === "public";
  const library = `${WORLDCAT}?q=${encodeURIComponent([_shownTitle(doc), doc.authors[0]].filter(Boolean).join(" "))}`;
  const editions = doc.editions === 1
    ? tKey(NS, "editionsOne")
    : doc.editions > 1
      ? tr("editions", { count: formatNumber(doc.editions, locale) }, locale)
      : tKey(NS, "editionsNone");
  const list = [
    read && [doc.access === "public" ? tKey(NS, "read") : tKey(NS, "borrow"), doc.lending ? `${OL_SITE}/books/${doc.lending}` : work],
    [tKey(NS, "library"), library],
    [editions, `${work}/editions`],
  ].filter(Boolean);
  return list.map(([label, href], i) => chip(label, { href, on: i === 0 })).join("");
};

const _descriptionLang = (text, locale) => {
  const lang = _textLang(text);
  return lang && lang !== locale.split("-")[0] ? ` lang="${lang}"` : "";
};

const _render = (tr, context, doc, description, locale) => {
  const coverId = doc.edition?.cover || doc.cover;
  const cover = coverId ? proxyImage(context, `${COVERS}/${coverId}-M.jpg`) : "";
  const title = _shownTitle(doc);
  const original = norm(title) !== norm(doc.title) ? `<p class="tk-m">${tr("originalTitle", { title: doc.title }, locale)}</p>` : "";
  const meta = [doc.authors.slice(0, 2).map(esc).join(", "), doc.year ? esc(doc.year) : "", _genre(tr, doc.subjects, locale)]
    .filter(Boolean)
    .join(" · ");
  const body = `<div class="tk-row tk-book-head">
  <span class="tk-tile tk-book-cover"><span>${esc(title)}</span>${cover ? `<img src="${esc(cover)}" alt="" loading="lazy">` : ""}</span>
  <div class="tk-book-text">
    <h2 class="tk-h">${esc(title)}</h2>
    ${original}
    ${meta ? `<p class="tk-m">${meta}</p>` : ""}
    ${description ? `<p class="tk-p"${_descriptionLang(description, locale)}>${esc(description)}</p>` : ""}
  </div>
</div>
<div class="tk-book-actions">${_chips(tr, doc, locale)}</div>`;
  const right = doc.place
    ? link(`${OL_SITE}/subjects/place:${encodeURIComponent(_placeSlug(doc.place))}`, tr("setIn", { place: doc.place }, locale))
    : link(`${OL_SITE}/works/${doc.id}`, tKey(NS, "openLibrary"));
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: { work: doc.id },
    body,
    src: source({ names: ["Open Library", "WorldCat"], actionHtml: right }),
  });
};

export const slot = {
  name: "Trankil · Book",
  description: "Shows a book card when you search for one: cover, author, year, summary and links to borrow it, find it in a library or browse editions.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,
  waitForResults: true,

  init(ctx) {
    setRuntime(ctx);
    offerAiTools(slot, { tools: toolsFor(slot) });
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const ev = findEvidence(context?.results, EVIDENCE) || _titlePage(context?.results, parsed);
    if (!ev && !parsed.hint) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      const doc = await _resolve(context, parsed, ev, locale.split("-")[0]);
      if (!doc) return { html: "" };
      const description = await workDescription(context, config().cache, doc.id).catch(() => "");
      return { html: localize(this, _render(makeT(this, NS), context, doc, description, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
