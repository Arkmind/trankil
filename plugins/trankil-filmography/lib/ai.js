import { formatNumber } from "../_kit/kit.js";
import { config, toolContext } from "./config.js";
import { creditRole, filmography, findPerson } from "./credits.js";
import { tmdbLocale, tmdbSite } from "./tmdb.js";

const NS = "trankil-filmography-slot";
const MAX_NAME = 80;
const KINDS = ["all", "movie", "tv"];
const ROLES = { actor: "cast", director: "crew" };
const KIND_WORDS = { movie: "films", tv: "series" };

const _text = (value, max = MAX_NAME) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

const _say = (slot, key, vars, locale) => {
  const text = slot.t?.(`${NS}.${key}`, vars, locale);
  return typeof text === "string" && text !== `${NS}.${key}` ? text : "";
};

const _kind = (value) => (KINDS.includes(value) ? value : "all");

const _role = (person, as) => (as === "director" ? { mode: "crew", department: "Directing" } : creditRole(person, { role: ROLES[as] || "auto" }));

const _roleText = (role) => (role.mode === "cast" ? "as an actor" : role.department === "Directing" ? "as director" : `in ${role.department.toLowerCase()}`);

const _line = (credit) => [credit.year || "?", credit.title, credit.kind === "tv" ? "series" : "film", credit.role].filter(Boolean).join(" · ");

const _years = (credits) => {
  const years = credits.map((c) => c.year).filter(Boolean);
  if (!years.length) return "";
  const [from, to] = [Math.min(...years), Math.max(...years)];
  return from === to ? String(from) : `${from}–${to}`;
};

const _summary = (slot, person, kind, shown, locale) => {
  const plural = new Intl.PluralRules(locale).select(shown.length) === "one" ? "one" : "other";
  return [
    person.name,
    kind === "all" ? "" : _say(slot, `filters.${kind}`, {}, locale),
    _say(slot, `count.${plural}`, { count: formatNumber(shown.length, locale) }, locale),
    _years(shown),
  ]
    .filter(Boolean)
    .join(" · ");
};

const _run = async (slot, args, ctx) => {
  if (!config().apiKey) throw new Error("TMDB API key is not set");
  const name = _text(args?.person);
  const locale = ctx?.locale;
  if (!name) return { text: "Call filmography with a person's name.", summary: "" };
  const context = toolContext(ctx?.signal);
  const loc = tmdbLocale(locale);
  const person = await findPerson(context, { name }, loc);
  if (!person) return { text: `TMDB has nobody called ${name}.`, summary: _say(slot, "ai.noPerson", { name }, locale) };
  const role = _role(person, args?.as);
  const kind = _kind(args?.type);
  const data = await filmography(context, person, role, loc);
  const shown = (data?.credits || []).filter((c) => kind === "all" || c.kind === kind);
  const page = { title: `${person.name} - TMDB`, url: tmdbSite(`person/${Number(person.id)}`), name: "TMDB" };
  const what = kind === "all" ? "films or series" : KIND_WORDS[kind];
  if (!shown.length) {
    return {
      text: `TMDB lists no ${what} for ${person.name} ${_roleText(role)}${data && kind !== "all" ? ` among their ${data.credits.length} latest credits` : ""}.`,
      summary: _summary(slot, person, kind, shown, locale),
      sources: [{ ...page, snippet: "" }],
    };
  }
  const listed = data.total > data.credits.length ? `, the ${data.credits.length} newest listed` : "";
  const only = kind === "all" ? "" : `, ${KIND_WORDS[kind]} only`;
  const head = `${person.name} on TMDB ${_roleText(role)}, newest first: ${data.total} credits in all${listed}${only}. Talk shows and appearances as themselves are left out.`;
  const lines = shown.map(_line);
  return {
    text: [head, ...lines].join("\n"),
    summary: _summary(slot, person, kind, shown, locale),
    sources: [{ ...page, snippet: lines.slice(0, 5).join("; ") }],
  };
};

export const toolsFor = (slot) => [
  {
    name: "filmography",
    group: "tmdb",
    use: "list a person's films and series by year, with their roles",
    description:
      "A person's films and series from TMDB, newest first, with the year, whether it is a film or a series, and their role (the character, or their job behind the camera). Talk shows and appearances as themselves are left out. Picks acting or their main job behind the camera unless told which.",
    parameters: {
      type: "object",
      properties: {
        person: { type: "string", description: "The person's full name, like Charlie Cox or Greta Gerwig." },
        type: { type: "string", enum: KINDS, description: "Only films (movie), only series (tv), or all (default)." },
        as: { type: "string", enum: Object.keys(ROLES), description: "Their credits as an actor or as director, when the question says which." },
      },
      required: ["person"],
    },
    call: (args) => `tmdb.person_credits(${JSON.stringify(_text(args?.person))}${_kind(args?.type) === "all" ? "" : `, type: "${_kind(args.type)}"`}${ROLES[args?.as] ? `, as: "${args.as}"` : ""})`,
    available: () => Boolean(config().apiKey),
    run: (args, ctx) => _run(slot, args, ctx),
  },
];
