import { norm, titleMatches } from "./match.js";

const MIN_EDITIONS = 3;
const MIN_READERS = 25;
const LEADING_ARTICLE = /^(?:the|a|an|le|la|les|l|un|une) /;

const _authorMatches = (doc, author) => !author || doc.authors.some((name) => norm(name).includes(norm(author)) || norm(author).includes(norm(name)));

const _titles = (doc) => [doc.title, doc.edition?.title].filter(Boolean);

const _plain = (title) => norm(title).replace(LEADING_ARTICLE, "");

const _exact = (title, term) => Boolean(title) && _plain(title) === _plain(term);

export const bookMatches = (doc, parsed) =>
  titleMatches(parsed.query, _titles(doc)) || (titleMatches(parsed.term, _titles(doc)) && _authorMatches(doc, parsed.author));

const _notable = (doc) => doc.editions >= MIN_EDITIONS || doc.readers >= MIN_READERS;

const _rank = (doc, parsed) =>
  [titleMatches(parsed.query, _titles(doc)), _exact(doc.title, parsed.term), _exact(doc.edition?.title, parsed.term)].map(Number);

const _byRank = (parsed) => (a, b) => {
  const ra = _rank(a, parsed);
  const rb = _rank(b, parsed);
  return rb[0] - ra[0] || rb[1] - ra[1] || rb[2] - ra[2] || b.editions - a.editions;
};

export const bestBook = (docs, parsed, strong) => docs.filter((d) => bookMatches(d, parsed) && (strong || _notable(d))).sort(_byRank(parsed))[0] || null;
