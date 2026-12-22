import { SLOT_POSITIONS, chip, esc, fold, link, localize, makeT, offerAiTools, proxyImage, queryLocale, safeUrl, source, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { displayTitle, listEntry, mediaById, mediaByMal, mediaTitles, pickMedia, searchMedia, seasonOf, sequelOf, studioName, summary } from "./lib/anilist.js";
import { applySettings, config, setRuntime } from "./lib/config.js";
import { findEvidence, isBareTitle, titleMatches } from "./lib/match.js";

export { studioName, summary } from "./lib/anilist.js";

const NS = "trankil-anime-slot";
const KIND = "anime";
const MAX_GENRES = 3;

const KEYWORD_SUFFIX = /^(?<term>.+?) (?<kw>anime series|anime tv|series? animees?|dessins? animes?|(?:l')?animes?|ova|ona|oav)$/d;
const KEYWORD_PREFIX = /^(?<art>l'|(?:un|une|le|la|les) )?(?<kw>animes?|series? animees?|dessins? animes?) (?<term>.+)$/d;
const WATCH_PREFIX = /^(?:ou |comment )?(?:regarder|voir|streamer|telecharger) (?:l'anime |l'integrale de |la saison \d{1,2} de )?(?<term>.+)$/d;
const WATCH_SUFFIX = /^(?<term>.+?) (?<kw>(?:en )?(?:vostfr|vf)|(?:en )?streaming|(?:ou|comment) (?:le |la )?regarder)$/d;
const SEASON_SUFFIX = /^(?<term>.+?) (?:(?<kw>saison|season|s) ?(?<n>\d{1,2})|(?<n2>\d{1,2}) ?(?:e|eme|nd|rd|th|st)? (?<kw2>saison|season))$/d;
const EPISODE_SUFFIX = /^(?<term>.+?) (?<kw>episodes?|ep) ?\d{1,4}$/d;
const NOT_ANIME = /(?:^|\s)(?:manga|mangas|scans?|webtoons?|light novels?|tome \d+|chapitre \d+|chapter \d+)(?:\s|$)|^(?:lire|lecture) /;
const FRENCH_ARTICLE = /^(?:l'|les? |la |une? |des )/;
const FRENCH_WORDS = /animé|s[ée]ries? anim|dessins? anim|saison|épisode|vostfr|\bvf\b|en streaming|regarder|streamer|t[ée]l[ée]charger|int[ée]grale|^(?:l'|un |une |le |la |les )|(?:^|\s)(?:ou|où|comment|voir) /iu;

const PATTERNS = [
  ["anilist", /anilist\.co\/anime\/(\d+)/i],
  ["mal", /myanimelist\.net\/anime\/(\d+)/i],
  ["search", /livechart\.me\/anime\/(\d+)/i],
  ["search", /anidb\.net\/(?:anime\/|perl-bin\/animedb\.pl\?show=anime&aid=)(\d+)/i],
  ["search", /kitsu\.(?:app|io)\/anime\/([\w-]+)/i],
  ["search", /crunchyroll\.com\/(?:[a-z-]{2,5}\/)?series\/([\w-]+)/i],
  ["search", /nautiljon\.com\/animes\/([^/?#]+)\.html/i],
  ["search", /animationdigitalnetwork\.(?:fr|com)\/video\/(\d+)/i],
];

const FORMATS = new Set(["TV", "TV_SHORT", "MOVIE", "SPECIAL", "OVA", "ONA", "MUSIC"]);
const LIST_STATUSES = new Set(["CURRENT", "PLANNING", "COMPLETED", "DROPPED", "PAUSED", "REPEATING"]);
const SEQUEL_KEYS = { RELEASING: "sequelAiring", FINISHED: "sequelOut", NOT_YET_RELEASED: "sequelAnnounced" };
const GENRES = {
  Action: "action", Adventure: "adventure", Comedy: "comedy", Drama: "drama", Ecchi: "ecchi",
  Fantasy: "fantasy", Horror: "horror", "Mahou Shoujo": "mahou-shoujo", Mecha: "mecha", Music: "music",
  Mystery: "mystery", Psychological: "psychological", Romance: "romance", "Sci-Fi": "sci-fi",
  "Slice of Life": "slice-of-life", Sports: "sports", Supernatural: "supernatural", Thriller: "thriller",
};

const _cut = (raw, folded, [from, to]) => (raw.length === folded.length ? raw.slice(from, to) : folded.slice(from, to)).trim();

const _peel = (state, pattern, apply) => {
  const match = state.folded.match(pattern);
  if (!match) return null;
  const [from, to] = match.indices.groups.term;
  const raw = _cut(state.raw, state.folded, [from, to]);
  const words = state.raw.slice(0, from) + state.raw.slice(to);
  return { ...state, ...apply(match.groups), raw, folded: fold(raw), lang: state.lang || (FRENCH_WORDS.test(words) ? "fr" : "") };
};

const _step = (state) =>
  (!state.keyword && (_peel(state, KEYWORD_SUFFIX, () => ({ keyword: true })) || _peel(state, KEYWORD_PREFIX, () => ({ keyword: true })))) ||
  (state.season === null && _peel(state, SEASON_SUFFIX, (g) => ({ season: Number(g.n || g.n2) }))) ||
  (!state.watch && (_peel(state, WATCH_SUFFIX, () => ({ watch: true })) || _peel(state, WATCH_PREFIX, () => ({ watch: true })))) ||
  (!state.episode && _peel(state, EPISODE_SUFFIX, () => ({ episode: true }))) ||
  null;

export const parseQuery = (query) => {
  const raw = String(query || "").trim().replace(/\s+/g, " ").replace(/[’‘`´]/g, "'");
  const folded = fold(raw);
  if (!folded || NOT_ANIME.test(folded)) return null;
  let state = { raw, folded, keyword: false, season: null, watch: false, episode: false, lang: "" };
  for (let next = _step(state); next; next = _step(state)) state = next;
  const term = state.raw;
  const stripped = term !== raw;
  if (!term || !(stripped ? isBareTitle(term) || /^\d{1,4}$/.test(term) : isBareTitle(raw))) return null;
  return { term, keyword: state.keyword, season: state.season, lang: state.lang || (FRENCH_ARTICLE.test(state.folded) ? "fr" : "") };
};

const _resolve = async (context, parsed, results) => {
  const ev = findEvidence(results, PATTERNS);
  if (ev?.type === "anilist" || ev?.type === "mal") {
    const media = ev.type === "anilist" ? await mediaById(context, ev.id) : await mediaByMal(context, ev.id);
    if (media && !media.isAdult && titleMatches(parsed.term, mediaTitles(media))) {
      if (!parsed.season || seasonOf(media) === parsed.season) return media;
      const other = pickMedia(parsed.term, await searchMedia(context, parsed.term).catch(() => []), parsed.season);
      return other && seasonOf(other) === parsed.season ? other : media;
    }
  }
  if (!parsed.keyword && ev?.type !== "search") return null;
  return pickMedia(parsed.term, await searchMedia(context, parsed.term), parsed.season);
};

const _lang = (locale) => String(locale).split("-")[0];

const _tileText = (title) => title.split(/[:：]/)[0].trim();

const _date = (d, locale) => {
  if (!d?.year) return "";
  if (!d.month) return String(d.year);
  const opts = d.day ? { day: "numeric", month: "long", year: "numeric" } : { month: "long", year: "numeric" };
  return new Intl.DateTimeFormat(locale, { ...opts, timeZone: "UTC" }).format(Date.UTC(d.year, d.month - 1, d.day || 1));
};

const _episodes = (tr, count, locale) => (count === 1 ? tr("episodeOne", {}, locale) : tr("episodeMany", { count }, locale));

const _seasonLabel = (tr, title, locale) => {
  const m = String(title || "").match(/(?:season|saison)\s*(\d+)|(\d+)(?:st|nd|rd|th)\s+season/i);
  return m ? tr("seasonN", { n: m[1] || m[2] }, locale) : tr("theSequel", {}, locale);
};

const _status = (tr, media, locale) => {
  const next = media.nextAiringEpisode;
  if (next?.episode && next?.airingAt) {
    const date = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short" }).format(next.airingAt * 1000);
    return { head: tr("nextEpisode", { episode: next.episode, date }, locale), sub: tr("airingNow", {}, locale) };
  }
  const sequel = sequelOf(media);
  if (sequel && SEQUEL_KEYS[sequel.status]) {
    const sequelTitle = sequel.title?.english || sequel.title?.romaji || "";
    const label = _seasonLabel(tr, sequelTitle, locale);
    return { head: tr(SEQUEL_KEYS[sequel.status], { title: label }, locale), sub: esc(sequelTitle), href: sequel.siteUrl };
  }
  const start = media.startDate?.year;
  const end = media.endDate?.year;
  if (media.status === "FINISHED") {
    const sub =
      start && end && end !== start
        ? tr("airedYears", { from: start, to: end }, locale)
        : start
          ? tr("airedYear", { year: start }, locale)
          : "";
    return { head: tr("finished", {}, locale), sub };
  }
  if (media.status === "NOT_YET_RELEASED") {
    const date = _date(media.startDate, locale);
    return { head: tr("notYet", {}, locale), sub: date ? tr("starts", { date }, locale) : "" };
  }
  if (media.status === "HIATUS") return { head: tr("hiatus", {}, locale), sub: "" };
  if (media.status === "CANCELLED") return { head: tr("cancelled", {}, locale), sub: "" };
  return { head: tr("airingNow", {}, locale), sub: "" };
};

const _tracking = (tr, entry, media, locale) => {
  if (!entry || !LIST_STATUSES.has(entry.status)) return "";
  const status = tr(`list.${entry.status}`, {}, locale);
  const total = media.episodes || 0;
  if (entry.progress > 0 && total > 0) return tr("trackedProgress", { status, progress: entry.progress, total }, locale);
  return tr("tracked", { status }, locale);
};

const _genre = (tr, name, locale) => (GENRES[name] ? tr(`genres.${GENRES[name]}`, {}, locale) : esc(name));

const _render = (tr, media, entry, context, locale) => {
  const title = displayTitle(media);
  const studio = media.studios?.nodes?.[0]?.name;
  const year = media.seasonYear || media.startDate?.year;
  const meta = [
    FORMATS.has(media.format) ? tr(`formats.${media.format}`, {}, locale) : "",
    year ? esc(year) : "",
    studio ? esc(studioName(studio)) : "",
    media.episodes && media.format !== "MOVIE" ? _episodes(tr, media.episodes, locale) : "",
  ].filter(Boolean);
  const cover = proxyImage(context, media.coverImage?.large);
  const genres = (media.genres || [])
    .slice(0, MAX_GENRES)
    .map((g) => chip(_genre(tr, g, locale), { button: false }))
    .join("");
  const text = summary(media.description);
  const status = _status(tr, media, locale);
  const tracked = _tracking(tr, entry, media, locale);
  const action = tracked
    ? chip(tKey(NS, "openList"), { on: true, href: `https://anilist.co/user/${encodeURIComponent(config().user)}/animelist` })
    : status.href
      ? chip(tKey(NS, "openSequel"), { on: true, href: status.href })
      : "";
  const sub = tracked || status.sub;
  const page = safeUrl(media.siteUrl) || `https://anilist.co/anime/${encodeURIComponent(media.id)}`;
  const body = `<div class="tk-row tk-ani-head">
  <div class="tk-tile tk-ani-cover" aria-hidden="true"><span>${esc(_tileText(title))}</span>${cover ? `<img src="${esc(cover)}" alt="" loading="lazy">` : ""}</div>
  <div class="tk-ani-info">
    <h2 class="tk-h">${link(page, esc(title), "tk-ani-title")}</h2>
    ${meta.length ? `<p class="tk-m tk-ani-meta">${meta.join(" · ")}</p>` : ""}
    ${genres ? `<div class="tk-wrap tk-ani-genres">${genres}</div>` : ""}
  </div>
</div>
${text ? `<p class="tk-p"${_lang(locale) === "en" ? "" : ' lang="en"'}>${esc(text)}</p>` : ""}
<div class="tk-row tk-ani-status">
  <div class="tk-ani-status-text"><p class="tk-ani-status-head">${status.head}</p>${sub ? `<p class="tk-m">${sub}</p>` : ""}</div>
  ${action}
</div>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: { id: media.id },
    body,
    src: source({ names: ["AniList"], action: tKey(NS, "stream"), href: page }),
  });
};

export const slot = {
  name: "Trankil · Anime",
  description: "\"frieren anime\" shows the AniList card: cover, studio, episodes, genres, summary and what airs next.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,
  waitForResults: true,

  settingsSchema: [
    {
      key: "anilistUser",
      label: "AniList username",
      type: "text",
      placeholder: "Optional",
      description: "Show where each anime stands on this public AniList list (status, episodes seen). Leave empty to skip.",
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
    if (!parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      const media = await _resolve(context, parsed, context?.results);
      if (!media) return { html: "" };
      const entry = await listEntry(context, media.id);
      return { html: localize(this, _render(makeT(this, NS), media, entry, context, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
