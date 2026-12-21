import { MAX_PAGE_CHARS, fetchHtml, pageText, publicUrl } from "../page.js";
import { cleanSearchQuery, runSearch } from "../search.js";
import { fn, hostOf, quote, text } from "./util.js";

const SEARCH_TYPES = ["web", "news", "videos"];
const TIME_FILTERS = ["any", "day", "week", "month", "year"];

const _number = (args) => Number.parseInt(args.source ?? args.n, 10);

const search = {
  name: "search",
  group: "web",
  use: "search when no result covers the question",
  definition: ({ types = ["web"] }) => {
    const offered = SEARCH_TYPES.filter((type) => types.includes(type));
    return fn(
      "search",
      "Run a web search with this search engine when the numbered results do not answer the question. Returns more numbered results that continue the list.",
      {
        query: { type: "string", description: "A short search query: a few precise keywords." },
        ...(offered.length > 1 ? { type: { type: "string", enum: offered, description: "What to search: web pages (default), news or videos." } } : {}),
        time: { type: "string", enum: TIME_FILTERS, description: "Only results from the past day, week, month or year, for recent events. Default: any." },
      },
      ["query"],
    );
  },
  call: (args) => {
    const extra = [SEARCH_TYPES.includes(args.type) && args.type !== "web" ? `type: "${args.type}"` : "", TIME_FILTERS.includes(args.time) && args.time !== "any" ? `time: "${args.time}"` : ""];
    return `search(${[quote(cleanSearchQuery(args.query ?? args.q)), ...extra].filter(Boolean).join(", ")})`;
  },
  run: async (args, deps) => {
    const query = cleanSearchQuery(args.query ?? args.q);
    if (!query) return { content: "Call search with a query." };
    const type = SEARCH_TYPES.includes(args.type) && deps.types.includes(args.type) ? args.type : "web";
    const time = TIME_FILTERS.includes(args.time) ? args.time : "any";
    const found = await runSearch(query, { auth: deps.auth, forwardedFor: deps.forwardedFor, signal: deps.signal, skip: deps.seen, fetchFn: deps.searchFetch, type, time });
    const from = deps.next();
    return {
      rows: found.rows,
      label: query,
      empty: `No new results for "${query}".`,
      intro: `Results for "${query}":`,
      info: { query, engines: found.engines, links: found.links, fresh: found.rows.map((row, i) => ({ n: from + i, host: hostOf(row[1]) })) },
    };
  },
};

const readPage = {
  name: "read_page",
  group: "read",
  use: "read a result whose snippet is too short",
  definition: () =>
    fn(
      "read_page",
      "Read the text of one numbered result when its snippet is too short to answer. Returns the start of the page's main text, to cite with the same number.",
      { source: { type: "integer", description: "The number of the result to read, as in [3]." } },
      ["source"],
    ),
  call: (args) => `read(${_number(args) || "?"})`,
  run: async (args, deps) => {
    const n = _number(args);
    const row = Number.isInteger(n) ? deps.source(n) : null;
    if (!row) return { content: `There is no result [${text(args.source, 12)}]. Read one of the numbered results.`, info: { n: Number.isInteger(n) ? n : 0, failed: true } };
    const url = publicUrl(row[1]);
    const where = { n, site: deps.nameOf(n) || hostOf(row[1]), url: row[1], page: n <= deps.pageCount };
    if (!url) return { content: `Result [${n}] cannot be read from here.`, info: { ...where, failed: true } };
    const html = await fetchHtml({ fetch: deps.fetch }, url.href, deps.signal);
    const { text: body } = pageText(html, MAX_PAGE_CHARS);
    if (!body) return { content: `Result [${n}] could not be read (blocked, empty or not a web page). Use its snippet.`, info: { ...where, failed: true } };
    return { content: `Text of result [${n}] (${row[0]}):\n\n${body}`, info: where };
  },
};

export const WEB_TOOLS = [search, readPage];
