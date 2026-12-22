import { SLOT_POSITIONS, chip, esc, formatNumber, link, localize, makeT, offerAiTools, proxyImage, queryLocale, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { applySettings, config, setRuntime } from "./lib/config.js";
import { creditRole, filmography, findPerson } from "./lib/credits.js";
import { norm } from "./lib/match.js";
import { folded } from "./lib/query.js";
import { posterStyle, tmdbLocale, tmdbSite } from "./lib/tmdb.js";

const NS = "trankil-filmography-slot";
const KIND = "filmography";
const MAX_NAME_WORDS = 5;
const NAME = /^[\p{L}][\p{L}\p{M}'’.\- ]{1,60}$/u;

const CAST_EN = "with|starring|featuring";
const CAST_FR = "avec|ou\\s+(?:joue|a\\s+joue|apparait)|dans\\s+lesquel(?:le)?s\\s+(?:joue|a\\s+joue)";
const CREW_EN = "directed\\s+by|by";
const CREW_FR = "realise(?:e)?s?\\s+par|tourne(?:e)?s?\\s+par";
const AUTO_FR = "de\\s+|du\\s+|d'";
const WHAT =
  "movies?|films?|tv\\s+shows?|shows?|series|movies\\s+and\\s+(?:tv\\s+)?shows|films?\\s+et\\s+series|films?\\s+ou\\s+series";
const LEAD = "(?:(?:tous\\s+)?les\\s+|(?:les\\s+)?(?:meilleur(?:e)?s|derniers|dernieres|principaux)\\s+)?";
const PREFIX = new RegExp(
  `^${LEAD}(?<what>${WHAT})\\s+(?:(?<cast>${CAST_EN}|${CAST_FR})\\s+|(?<crew>${CREW_EN}|${CREW_FR})\\s+|(?<auto>${AUTO_FR}))(?<name>.+)$`,
  "d",
);
const QUESTION = new RegExp(
  `^(?:dans\\s+quel(?:le)?s?\\s+(?<what>${WHAT})\\s+(?:a\\s+)?(?:joue|jouait|apparait)(?:-t-(?:il|elle))?|quel(?:le)?s?\\s+(?:sont\\s+les\\s+)?(?<what2>${WHAT})\\s+(?:avec|ou\\s+joue))\\s+(?<name>.+)$`,
  "d",
);
const SUFFIX = new RegExp(
  `^(?<name>.+?)\\s+(?<what>movies|films|filmography|filmographie|tv\\s+shows|shows|series|movies\\s+and\\s+(?:tv\\s+)?shows|films\\s+et\\s+series)$`,
  "d",
);
const FILMOGRAPHY_PREFIX = /^(?:la\s+)?(?<what>filmograph(?:y|ie))\s+(?:complete\s+)?(?:of\s+|de\s+|du\s+|d')?(?<name>.+)$/d;
const FRENCH_WHAT = /^(?:filmographie|films?\s+(?:et|ou)\s+series)$/;
const FRENCH_TAIL = /^(?:series|filmographie|films\s+et\s+series)$/;
const TV_WHAT = /^(?:tv\s+shows?|shows?|series)$/;
const STRONG_WHAT = /^filmograph/;
const NOT_A_NAME = new Set([
  "a", "an", "the", "my", "your", "best", "good", "great", "new", "old", "top", "free", "funny", "sad", "scary", "no", "some",
  "un", "une", "des", "du", "de", "d", "la", "le", "les", "l", "mon", "ma", "mes", "ton", "ta", "tes", "son", "sa", "ses",
  "notre", "nos", "leur", "leurs", "cette", "ce", "ces", "meilleurs", "meilleures", "bons", "nouveaux", "vieux",
  "horror", "horreur", "war", "guerre", "christmas", "noel", "halloween", "action", "animation", "adventure", "aventure",
  "comedy", "comedie", "family", "famille", "kids", "enfants", "romance", "amour", "science", "space", "espace", "sport",
  "sports", "western", "westerns", "zombie", "zombies", "vampire", "vampires", "pirate", "pirates", "superhero", "super",
  "fantasy", "fantastique", "thriller", "espionnage", "spy", "gangster", "gangsters", "crime", "disney", "netflix", "marvel",
]);
const KINDS = ["all", "movie", "tv"];
const DEPARTMENTS = {
  Acting: "acting", Directing: "directing", Writing: "writing", Production: "production", Sound: "sound", Camera: "camera",
  Editing: "editing", Art: "art", "Costume & Make-Up": "costume", "Visual Effects": "effects", Crew: "crew", Lighting: "lighting",
  Creator: "creator",
};

const JOBS = {
  Director: "director", "Co-Director": "director", Screenplay: "screenplay", Writer: "writer", Story: "story", Novel: "novel",
  Teleplay: "screenplay", Characters: "characters", Producer: "producer", "Executive Producer": "executiveProducer",
  "Original Music Composer": "composer", Music: "composer", "Director of Photography": "photography", Editor: "editor", Creator: "creator",
};

const _cleanName = (name) => String(name || "").trim().replace(/\s+/g, " ");

const _lang = (kind, m, q) => {
  const what = m.groups.what || m.groups.what2 || "";
  if (kind === "question" || FRENCH_WHAT.test(what)) return "fr";
  if (kind === "prefix") return m.groups.auto || (m.groups.cast && !/^(?:with|starring|featuring)$/.test(m.groups.cast)) || (m.groups.crew && !/^(?:directed\s+by|by)$/.test(m.groups.crew)) ? "fr" : null;
  if (kind === "filmography") return what === "filmographie" ? "fr" : null;
  return FRENCH_TAIL.test(what) && (what !== "series" || /séries$/i.test(q)) ? "fr" : null;
};

export const parseQuery = (query) => {
  const q = String(query || "").trim().replace(/\s+/g, " ").replace(/\s*\?+$/, "");
  const f = folded(q);
  const tries = [["question", QUESTION], ["prefix", PREFIX], ["filmography", FILMOGRAPHY_PREFIX], ["suffix", SUFFIX]];
  for (const [kind, pattern] of tries) {
    const m = f.text.match(pattern);
    if (!m) continue;
    const [start, end] = m.indices.groups.name;
    const name = _cleanName(q.slice(f.at[start], f.at[end]));
    const words = name.split(" ");
    const what = m.groups.what || m.groups.what2 || "";
    const strong = kind === "prefix" || kind === "question" || STRONG_WHAT.test(what);
    if (!NAME.test(name) || words.length > MAX_NAME_WORDS || (!strong && words.length < 2)) return null;
    if (NOT_A_NAME.has(norm(words[0]))) return null;
    const role = kind === "question" || m.groups.cast ? "cast" : m.groups.crew ? "crew" : "auto";
    return { name, role, filter: TV_WHAT.test(what) ? "tv" : "all", lang: _lang(kind, m, q) };
  }
  return null;
};

const CLAPPER = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18M7 5l2 4M12 5l2 4M17 5l2 4"/></svg>`;

const _plural = (locale, count) => (new Intl.PluralRules(locale).select(count) === "one" ? "one" : "other");

const _credit = (tr, context, credit, filter, locale) => {
  const poster = proxyImage(context, credit.poster);
  const img = poster ? `<img src="${esc(poster)}" alt="" loading="lazy">` : "";
  const kind = tr(credit.kind === "movie" ? "kind.movie" : "kind.tv", {}, locale);
  const role = credit.job ? _job(credit.role, locale) : esc(credit.role);
  const meta = role ? `${kind} · ${role}` : kind;
  const hidden = filter !== "all" && filter !== credit.kind ? " hidden" : "";
  const q = credit.year ? `${credit.title} (${credit.year})` : credit.title;
  return `<a class="tk-fm-credit" role="listitem" href="?q=${encodeURIComponent(q)}" data-kind="${credit.kind}"${hidden}>
  <span class="tk-fm-poster" style="${posterStyle(credit.title)}" aria-hidden="true"><span class="tk-fm-ring"></span><span class="tk-fm-year">${esc(credit.year ?? "")}</span><span class="tk-fm-name">${esc(credit.title)}</span>${img}</span>
  <span class="tk-fm-t">${esc(credit.title)}</span>
  <span class="tk-fm-r">${meta}</span>
</a>`;
};

const _job = (job, locale) => {
  const key = JOBS[job];
  const text = key && typeof slot.t === "function" ? slot.t(`${NS}.jobs.${key}`, undefined, locale) : "";
  if (text && !text.startsWith(NS)) return esc(text);
  return String(locale).toLowerCase().startsWith("en") ? esc(job) : "";
};

const _department = (name, locale) => {
  const key = DEPARTMENTS[name];
  const text = key && typeof slot.t === "function" ? slot.t(`${NS}.departments.${key}`, undefined, locale) : "";
  return text && !text.startsWith(NS) ? text : String(name || "");
};

const _render = (tr, context, person, role, data, filter, loc) => {
  const locale = loc.tag;
  const kinds = new Set(data.credits.map((c) => c.kind));
  const active = kinds.has(filter) ? filter : "all";
  const totals = data.totals || { all: data.credits.length };
  const shown = totals[active] ?? data.credits.filter((c) => active === "all" || c.kind === active).length;
  const filters =
    kinds.size > 1
      ? `<div class="tk-wrap tk-fm-filters" role="group" aria-label="${tr("filterLabel", {}, locale)}">${KINDS.map((k) =>
          chip(tKey(NS, `filters.${k}`), { on: k === active, data: { filter: k } }),
        ).join("")}</div>`
      : "";
  const subtitle =
    role.mode === "cast"
      ? tr("subtitle", {}, locale)
      : role.department === "Directing"
        ? tr("subtitleDirected", {}, locale)
        : tr("subtitleCrew", { department: _department(person.known_for_department, locale) }, locale);
  const totalsData = KINDS.filter((k) => Number.isInteger(totals[k])).map((k) => ` data-total-${k}="${totals[k]}"`).join("");
  const count = `<span class="tk-fm-count" data-one="${tr("count.one", { count: "{count}" }, locale)}" data-other="${tr("count.other", { count: "{count}" }, locale)}"${totalsData}>${tr(`count.${_plural(locale, shown)}`, { count: formatNumber(shown, locale) }, locale)}</span>`;
  const personHref = tmdbSite(`person/${person.id}`);
  const body = `<div class="tk-fm-head">
  <div class="tk-row tk-fm-title">
    <span class="tk-icon">${CLAPPER}</span>
    <div><h2 class="tk-h">${tr("title", { name: person.name }, locale)}</h2><p class="tk-m">${subtitle}</p></div>
  </div>
  ${filters}
</div>
<div class="tk-scroller tk-fm-row" role="list">${data.credits.map((c) => _credit(tr, context, c, active, locale)).join("")}</div>`;
  return widget({
    kind: KIND,
    label: tr("title", { name: person.name }, locale),
    data: { filter: active, lang: locale },
    body,
    src: `<div class="tk-src tk-fm-foot"><span>${count} · ${link(personHref, "TMDB")}</span>${link(personHref, tKey(NS, "seeAll"))}</div>`,
  });
};

export const slot = {
  name: "Trankil · Filmography",
  description: "\"movies with charlie cox\" or \"tom hanks filmography\" shows the person's movies and shows from TMDB, newest first.",
  position: SLOT_POSITIONS.FULL_WIDTH_ABOVE_RESULTS,

  settingsSchema: [
    {
      key: "apiKey",
      label: "TMDB API key",
      type: "password",
      secret: true,
      required: true,
      placeholder: "API key (v3) or read access token (v4)",
      description: "Free at https://www.themoviedb.org/settings/api. The card stays hidden until a key is set.",
    },
  ],

  configure(settings) {
    applySettings(settings);
  },

  init(ctx) {
    setRuntime(ctx);
    offerAiTools(slot, { tools: toolsFor(slot) });
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed || !config().apiKey) return { html: "" };
    try {
      const loc = tmdbLocale(queryLocale(parsed.lang, context?.locale));
      const person = await findPerson(context, parsed, loc);
      if (!person) return { html: "" };
      const role = creditRole(person, parsed);
      const data = await filmography(context, person, role, loc);
      if (!data) return { html: "" };
      return { html: localize(this, _render(makeT(this, NS), context, person, role, data, parsed.filter, loc), loc.tag) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
