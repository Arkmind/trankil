import { SLOT_POSITIONS, chip, esc, fold, formatNumber, link, localize, makeT, proxyImage, queryLocale, source, tKey, widget } from "./_kit/kit.js";
import { findEvidence, isBareTitle, norm, titleMatches } from "./lib/match.js";
import { searchBooks, workDescription, workDoc, workFromEdition } from "./lib/openlibrary.js";

const NS = "trankil-book-slot";
const KIND = "book";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_TERM = 60;
const MIN_EDITIONS = 3;
const MIN_READERS = 25;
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

const LEADING_ARTICLE = /^(?:the|a|an|le|la|les|l|un|une) /;

const EVIDENCE = [
  ["work", /openlibrary\.org\/works\/(OL\d+W)/],
  ["edition", /openlibrary\.org\/books\/(OL\d+M)/],
  ["page", /(goodreads\.com\/(?:[a-z]{2}\/)?book\/show\/\d+)/],
  ["page", /(babelio\.com\/livres\/)/],
  ["page", /(senscritique\.com\/livre\/)/],
  ["page", /(thestorygraph\.com\/books\/)/],
  ["page", /(wikipedia\.org\/wiki\/[^?#]*_(?:\(|%28)(?:novel|novella|book|roman|livre)(?:\)|%29))/i],
];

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

let _cache = null;

const _cut = (raw, folded, [from, to]) => (raw.length === folded.length ? raw.slice(from, to) : folded.slice(from, to)).trim();

const _valid = (term, author) => term.length <= MAX_TERM && isBareTitle(term) && (!author || isBareTitle(author));

const _article = (of) => ARTICLE_OF.find(([pattern]) => pattern.test(of))?.[1] ?? "";

const _withAuthor = (rest, q, lang) => {
  const by = rest.match(BY_AUTHOR) || rest.match(BY_DE);
  const term = by ? by.groups.title.trim() : rest;
  const author = by ? by.groups.author.trim() : "";
  if (by && _valid(term, author)) return { term, author, query: q === rest ? rest : q, search: rest, hint: true, lang };
  return _valid(rest, "") ? { term: rest, author: "", query: q === rest ? rest : q, search: rest, hint: true, lang } : null;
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
    if (!_valid(term, author)) return null;
    const fr = FR_KEYWORD.test(fold(match.groups.kw));
    const search = fr && !/^(?:le|la|les|l'|un|une|des)$/i.test(term) ? [term, author].filter(Boolean).join(" ") : q;
    return { term, author, query: q, search, hint: true, lang: fr ? "fr" : "" };
  }
  if (!isBareTitle(q)) return null;
  const by = q.match(BY_AUTHOR);
  if (by) return { term: by.groups.title.trim(), author: by.groups.author.trim(), query: q, search: q, hint: false, lang: /\spar\s/i.test(q) ? "fr" : "" };
  const de = q.match(BY_DE);
  return de
    ? { term: de.groups.title.trim(), author: de.groups.author.trim(), query: q, search: q, hint: false, lang: "" }
    : { term: q, author: "", query: q, search: q, hint: false, lang: "" };
};

const _authorMatches = (doc, author) => !author || doc.authors.some((name) => norm(name).includes(norm(author)) || norm(author).includes(norm(name)));

const _titles = (doc) => [doc.title, doc.edition?.title].filter(Boolean);

const _plain = (title) => norm(title).replace(LEADING_ARTICLE, "");

const _exact = (title, term) => Boolean(title) && _plain(title) === _plain(term);

const _matches = (doc, parsed) =>
  titleMatches(parsed.query, _titles(doc)) || (titleMatches(parsed.term, _titles(doc)) && _authorMatches(doc, parsed.author));

const _notable = (doc) => doc.editions >= MIN_EDITIONS || doc.readers >= MIN_READERS;

const _rank = (doc, parsed) =>
  [titleMatches(parsed.query, _titles(doc)), _exact(doc.title, parsed.term), _exact(doc.edition?.title, parsed.term)].map(Number);

const _byRank = (parsed) => (a, b) => {
  const ra = _rank(a, parsed);
  const rb = _rank(b, parsed);
  return rb[0] - ra[0] || rb[1] - ra[1] || rb[2] - ra[2] || b.editions - a.editions;
};

const _best = (docs, parsed, strong) => docs.filter((d) => _matches(d, parsed) && (strong || _notable(d))).sort(_byRank(parsed))[0] || null;

const _resolve = async (context, parsed, ev, lang) => {
  if (ev?.type === "work" || ev?.type === "edition") {
    const id = ev.type === "work" ? ev.id : await workFromEdition(context, _cache, ev.id);
    const doc = id ? await workDoc(context, _cache, id, lang) : null;
    return doc && _matches(doc, parsed) ? doc : null;
  }
  return _best(await searchBooks(context, _cache, parsed.search, lang), parsed, Boolean(ev));
};

const _genre = (tr, subjects, locale) => {
  for (const subject of subjects) {
    const hit = GENRES.find(([, pattern]) => pattern.test(subject));
    if (hit) return tr(hit[0], undefined, locale);
  }
  return "";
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
    ${description ? `<p class="tk-p">${esc(description)}</p>` : ""}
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
    _cache = ctx?.useCache?.(`ext:${ctx.pluginId || "trankil-book"}:ol`, CACHE_TTL_MS) ?? null;
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const ev = findEvidence(context?.results, EVIDENCE);
    if (!ev && !parsed.hint) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      const doc = await _resolve(context, parsed, ev, locale.split("-")[0]);
      if (!doc) return { html: "" };
      const description = await workDescription(context, _cache, doc.id).catch(() => "");
      return { html: localize(this, _render(makeT(this, NS), context, doc, description, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
