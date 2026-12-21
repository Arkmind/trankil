import { formatNumber, safeUrl } from "../_kit/kit.js";
import { libraryLookup, requestList } from "./assistant.js";
import { canSee, config, isConfigured } from "./config.js";
import { clock, plural } from "./format.js";
import { normalize } from "./library.js";
import { NS } from "./ns.js";
import { canRequestTitles } from "./seedy.js";

const CONTROL = /[\u0000-\u001f\u007f]/g;
const MAX_ARG = 120;
const MAX_TITLES = 12;
const MAX_REQUESTS = 20;
const MAX_SOURCES = 8;
const MAX_CALL_TITLE = 80;
const TITLE_LIST = {
  type: "array",
  maxItems: MAX_TITLES,
  items: { type: "object", properties: { title: { type: "string" }, year: { type: "integer" } }, required: ["title"] },
};

const _text = (value, max = MAX_ARG) => String(value ?? "").replace(CONTROL, " ").replace(/\s+/g, " ").trim().slice(0, max);

const _year = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 1870 && n < 2100 ? n : 0;
};

const _titles = (list) =>
  (Array.isArray(list) ? list : [])
    .slice(0, MAX_TITLES)
    .map((entry) => (typeof entry === "string" ? { title: _text(entry), year: 0 } : { title: _text(entry?.title), year: _year(entry?.year) }))
    .filter((entry) => entry.title);

const _titlesCall = (titles) => `[${titles.map((t) => JSON.stringify(_text(t.title, MAX_CALL_TITLE))).join(", ")}]`;

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const out = slot?.t?.(full, vars, locale);
  return typeof out === "string" && out !== full ? out : "";
};

const _count = (slot, key, count, vars, locale) => plural((k, v, l) => _say(slot, k, v, l), key, count, { ...vars, count: formatNumber(count, locale) }, locale);

const _length = (seconds) => {
  const minutes = Math.round(seconds / 60);
  if (!minutes) return "";
  const h = Math.floor(minutes / 60);
  return h ? `${h} h ${String(minutes % 60).padStart(2, "0")}` : `${minutes} min`;
};

const _line = (item) => {
  const series = item.type === "series";
  const parts = [`${item.name}${item.year ? ` (${item.year})` : ""}`, series ? `series${item.seasons ? `, ${item.seasons} season${item.seasons > 1 ? "s" : ""}` : ""}` : "film"];
  if (item.runtime) parts.push(series ? `about ${_length(item.runtime)} an episode` : _length(item.runtime));
  if (item.position) parts.push(`stopped at ${clock(item.position)}`);
  else if (item.played) parts.push("already watched");
  else if (!series) parts.push("not watched yet");
  return `- ${parts.join(", ")}`;
};

const _source = (item) => {
  const url = safeUrl(item.href);
  return url ? { title: `${item.name}${item.year ? ` (${item.year})` : ""} - Seedy`, url, snippet: _line(item).slice(2), name: "Seedy" } : null;
};

const _librarySummary = (slot, found, person, locale) => {
  if (person) {
    if (found.personMissing) return _say(slot, "ai.noPerson", { name: person }, locale);
    return _count(slot, "ai.person", found.items.length, { name: found.person || person }, locale);
  }
  if (!found.items.length) return _say(slot, "ai.none", {}, locale);
  const missing = found.missing.length ? _count(slot, "ai.missing", found.missing.length, {}, locale) : "";
  return [_count(slot, "ai.found", found.items.length, {}, locale), missing].filter(Boolean).join(" · ");
};

const _visible = (authenticated) => isConfigured() && canSee(authenticated === true);

const _requestLine = (r) => `- ${r.title} (${r.type === "series" ? "series" : "film"}): ${r.status}${r.requestedAt ? `, requested ${r.requestedAt.slice(0, 10)}` : ""}`;

export const toolsFor = (slot) => [
  {
    name: "my_library",
    group: "seedy",
    use: 'the user\'s own media server: "my server", "I have", "on Seedy", "where I stopped", "have I watched"',
    description:
      "Check the user's own media server (Seedy, on Jellyfin): which films and series they have, how long each is, how many seasons, where they stopped watching and whether they watched it. Give titles to check, or a person to list what the server has with them. Use it whenever the question says my server, I have, on Seedy, or where I stopped.",
    parameters: {
      type: "object",
      properties: {
        titles: { ...TITLE_LIST, description: "Films or series to look for, with their year when known." },
        person: { type: "string", description: "An actor or director: lists what the server has with them." },
      },
      required: [],
    },
    call: (args) => (_text(args?.person) ? `seedy.search(person: ${JSON.stringify(_text(args.person))})` : `seedy.search(titles: ${_titlesCall(_titles(args?.titles))})`),
    available: ({ authenticated } = {}) => _visible(authenticated),
    run: async (args, ctx) => {
      const titles = _titles(args?.titles);
      const person = _text(args?.person);
      if (!titles.length && !person) return { text: "Call my_library with titles or a person.", summary: "" };
      const found = await libraryLookup({ fetch: config().fetch }, { titles, person });
      const head = person ? (found.personMissing ? `Nobody called ${person} on the user's server.` : `On the user's server with ${found.person || person}:`) : "On the user's server:";
      const lines = [head, ...(found.items.length ? found.items.map(_line) : found.personMissing ? [] : ["- nothing"])];
      if (found.missing.length) lines.push(`Not on the server: ${found.missing.join(", ")}.`);
      const sources = found.items.map(_source).filter(Boolean).slice(0, MAX_SOURCES);
      if (!sources.length) lines.push("(From the user's own server, Seedy: no page to cite.)");
      return { text: lines.join("\n"), summary: _librarySummary(slot, found, person, ctx?.locale), ...(sources.length ? { sources } : {}) };
    },
  },
  {
    name: "my_requests",
    group: "seerr",
    use: 'the user\'s own Seerr requests and where each stands: "requested", "asked for", "on its way"',
    description:
      "The user's requests in Seerr (films and series they asked their server to get) and where each stands: pending (waiting for approval), approved, processing (approved and downloading), available (on the server), declined or failed. Give titles to check only those, or nothing for the latest requests. Use it whenever the question says requested, asked for, or on its way.",
    parameters: {
      type: "object",
      properties: { titles: { ...TITLE_LIST, description: "Films or series to check, when the question is about some." } },
      required: [],
    },
    call: (args) => {
      const titles = _titles(args?.titles);
      return titles.length ? `seerr.requests(titles: ${_titlesCall(titles)})` : "seerr.requests()";
    },
    available: ({ authenticated } = {}) => authenticated === true && _visible(authenticated) && canRequestTitles(),
    run: async (args, ctx) => {
      const titles = _titles(args?.titles);
      const all = await requestList({ fetch: config().fetch }, { take: MAX_REQUESTS });
      const wanted = new Set(titles.map((t) => normalize(t.title)));
      const list = wanted.size ? all.filter((r) => wanted.has(normalize(r.title))) : all;
      const locale = ctx?.locale;
      if (!list.length) {
        return {
          text: titles.length ? `None of ${titles.map((t) => t.title).join(", ")} is requested in Seerr.` : "The user has no requests in Seerr.",
          summary: _say(slot, titles.length ? "ai.notRequested" : "ai.noRequests", {}, locale),
        };
      }
      const missing = titles.filter((t) => !list.some((r) => normalize(r.title) === normalize(t.title))).map((t) => t.title);
      const pending = list.filter((r) => r.status === "pending").length;
      return {
        text: [
          "The user's requests in Seerr:",
          ...list.map(_requestLine),
          missing.length ? `Not requested: ${missing.join(", ")}.` : "",
          "(From the user's own requests: no page to cite.)",
        ]
          .filter(Boolean)
          .join("\n"),
        summary: [_count(slot, "ai.requests", list.length, {}, locale), pending ? _say(slot, "ai.pending", { count: formatNumber(pending, locale) }, locale) : ""].filter(Boolean).join(" · "),
      };
    },
  },
];
