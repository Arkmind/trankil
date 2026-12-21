import { SLOT_POSITIONS, chip, esc, fetchJson, fold, link, localize, makeT, proxyImage, queryLocale, safeUrl, source, tKey, widget } from "./_kit/kit.js";
import { findEvidence, isBareTitle, norm, titleMatches } from "./lib/match.js";

const NS = "trankil-anime-slot";
const KIND = "anime";
const API = "https://graphql.anilist.co";
const MEDIA_TTL_MS = 6 * 60 * 60 * 1000;
const LIST_TTL_MS = 10 * 60 * 1000;
const MAX_GENRES = 3;
const MAX_SUMMARY = 320;
const SEARCH_SIZE = 6;
const USER_PATTERN = /^[A-Za-z0-9_-]{2,20}$/;

const KEYWORD_SUFFIX = /^(?<term>.+?) (?<kw>anime series|anime tv|series? animees?|dessins? animes?|(?:l')?animes?|ova|ona|oav)$/d;
const KEYWORD_PREFIX = /^(?<art>l'|(?:un|une|le|la|les) )?(?<kw>animes?|series? animees?|dessins? animes?) (?<term>.+)$/d;
const WATCH_PREFIX = /^(?:ou |comment )?(?:regarder|voir|streamer|telecharger) (?:l'anime |l'integrale de |la saison \d{1,2} de )?(?<term>.+)$/d;
const WATCH_SUFFIX = /^(?<term>.+?) (?<kw>(?:en )?(?:vostfr|vf)|(?:en )?streaming|(?:ou|comment) (?:le |la )?regarder)$/d;
const SEASON_SUFFIX = /^(?<term>.+?) (?:(?<kw>saison|season|s) ?(?<n>\d{1,2})|(?<n2>\d{1,2}) ?(?:e|eme|nd|rd|th|st)? (?<kw2>saison|season))$/d;
const EPISODE_SUFFIX = /^(?<term>.+?) (?<kw>episodes?|ep) ?\d{1,4}$/d;
const NOT_ANIME = /(?:^|\s)(?:manga|mangas|scans?|webtoons?|light novels?|tome \d+|chapitre \d+|chapter \d+)(?:\s|$)|^(?:lire|lecture) /;
const FRENCH_WORDS = /animé|s[ée]ries? anim|dessins? anim|saison|épisode|vostfr|\bvf\b|en streaming|regarder|streamer|t[ée]l[ée]charger|int[ée]grale|^(?:l'|un |une |le |la |les )|(?:^|\s)(?:ou|où|comment|voir) /iu;
const SEASON_IN_TITLE = /(?:season|saison|part)\s*(\d{1,2})\b|\b(\d{1,2})(?:st|nd|rd|th)\s+season|第\s*(\d{1,2})\s*期/i;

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

const FIELDS = `id idMal isAdult siteUrl format status episodes seasonYear
  title { romaji english native } synonyms
  startDate { year month day } endDate { year month day }
  genres description(asHtml: false)
  coverImage { large }
  studios(isMain: true) { nodes { name } }
  nextAiringEpisode { episode airingAt }
  relations { edges { relationType node { id type status siteUrl title { romaji english } } } }`;

const BY_ID = `query ($id: Int) { Media(id: $id, type: ANIME) { ${FIELDS} } }`;
const BY_MAL = `query ($mal: Int) { Media(idMal: $mal, type: ANIME) { ${FIELDS} } }`;
const SEARCH = `query ($search: String) { Page(perPage: ${SEARCH_SIZE}) { media(search: $search, type: ANIME, sort: SEARCH_MATCH, isAdult: false) { ${FIELDS} } } }`;
const LIST = `query ($user: String, $id: Int) { MediaList(userName: $user, mediaId: $id, type: ANIME) { status progress } }`;

let _mediaCache = null;
let _listCache = null;
let _user = "";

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
  return { term, keyword: state.keyword, season: state.season, lang: state.lang };
};

const _gql = async (context, query, variables) => {
  const data = await fetchJson(context, API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (data?.errors?.length) throw new Error(`AniList: ${data.errors[0]?.message || "error"}`);
  return data?.data;
};

const _cached = async (cache, key, load) => {
  const hit = await cache?.get(key);
  if (hit) return hit;
  const value = await load();
  if (value) await cache?.set(key, value);
  return value;
};

const _byId = (context, id) =>
  _cached(_mediaCache, `id:${id}`, async () => (await _gql(context, BY_ID, { id: Number(id) }))?.Media ?? null);

const _byMal = (context, mal) =>
  _cached(_mediaCache, `mal:${mal}`, async () => (await _gql(context, BY_MAL, { mal: Number(mal) }))?.Media ?? null);

const _search = (context, term) =>
  _cached(_mediaCache, `q:${norm(term)}`, async () => (await _gql(context, SEARCH, { search: term }))?.Page?.media ?? []);

const _titles = (media) =>
  [media?.title?.english, media?.title?.romaji, media?.title?.native, ...(media?.synonyms || [])].filter(Boolean);

const _exact = (term, media) => _titles(media).some((t) => norm(t) === norm(term));

const _seasonOf = (media) => {
  for (const title of _titles(media)) {
    const m = String(title).match(SEASON_IN_TITLE);
    if (m) return Number(m[1] || m[2] || m[3]);
  }
  return 1;
};

const _sameSeries = (base, media) =>
  _titles(base).some((b) => {
    const root = norm(b);
    return root.length >= 3 && _titles(media).some((t) => norm(t).startsWith(`${root} `));
  });

const _pick = (term, list, season = null) => {
  const usable = (list || []).filter((m) => m && !m.isAdult && m.format !== "MUSIC");
  const candidates = usable.filter((m) => titleMatches(term, _titles(m)));
  const base = candidates.find((m) => _exact(term, m)) || candidates[0] || null;
  if (!season || !base || _seasonOf(base) === season) return base;
  const inSeason = usable.filter(
    (m) => m.format !== "MOVIE" && _seasonOf(m) === season && (titleMatches(term, _titles(m)) || _sameSeries(base, m)),
  );
  return inSeason[0] || base;
};

const _resolve = async (context, parsed, results) => {
  const ev = findEvidence(results, PATTERNS);
  if (ev?.type === "anilist" || ev?.type === "mal") {
    const media = ev.type === "anilist" ? await _byId(context, ev.id) : await _byMal(context, ev.id);
    if (media && !media.isAdult && titleMatches(parsed.term, _titles(media))) {
      if (!parsed.season || _seasonOf(media) === parsed.season) return media;
      const other = _pick(parsed.term, await _search(context, parsed.term).catch(() => []), parsed.season);
      return other && _seasonOf(other) === parsed.season ? other : media;
    }
  }
  if (!parsed.keyword && ev?.type !== "search") return null;
  return _pick(parsed.term, await _search(context, parsed.term), parsed.season);
};

const _listEntry = async (context, mediaId) => {
  if (!_user) return null;
  const key = `${_user.toLowerCase()}:${mediaId}`;
  const hit = await _listCache?.get(key);
  if (hit) return hit.entry;
  const entry = await _gql(context, LIST, { user: _user, id: mediaId })
    .then((d) => d?.MediaList ?? null)
    .catch(() => null);
  await _listCache?.set(key, { entry });
  return entry;
};

const _decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");

export const summary = (html) => {
  const text =
    _decode(String(html || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""))
      .replace(/\((?:source|sources)\s*:[^)]*\)/gi, "")
      .replace(/\[(?:written by|source)[^\]]*\]/gi, "")
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean)[0] || "";
  if (text.length <= MAX_SUMMARY) return text;
  let out = "";
  for (const sentence of text.match(/[^.!?…]+[.!?…]+["'”’)]*\s*/g) || []) {
    if ((out + sentence).length > MAX_SUMMARY) break;
    out += sentence;
  }
  return (out || `${text.slice(0, MAX_SUMMARY - 1).replace(/\s+\S*$/, "")}…`).trim();
};

export const studioName = (name) =>
  String(name || "")
    .split(" ")
    .map((w) => (w.length >= 6 && w === w.toUpperCase() && /[A-Z]/.test(w) ? w[0] + w.slice(1).toLowerCase() : w))
    .join(" ");

const _lang = (locale) => String(locale).split("-")[0];

const _displayTitle = (media) => media.title?.english || media.title?.romaji || media.title?.native || "";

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

const _sequel = (media) =>
  (media.relations?.edges || []).find((e) => e?.relationType === "SEQUEL" && e.node?.type === "ANIME")?.node || null;

const _status = (tr, media, locale) => {
  const next = media.nextAiringEpisode;
  if (next?.episode && next?.airingAt) {
    const date = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short" }).format(next.airingAt * 1000);
    return { head: tr("nextEpisode", { episode: next.episode, date }, locale), sub: tr("airingNow", {}, locale) };
  }
  const sequel = _sequel(media);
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
  const title = _displayTitle(media);
  const studio = media.studios?.nodes?.[0]?.name;
  const year = media.seasonYear || media.startDate?.year;
  const meta = [
    FORMATS.has(media.format) ? tr(`formats.${media.format}`, {}, locale) : "",
    year ? esc(year) : "",
    studio ? esc(studioName(studio)) : "",
    media.episodes ? _episodes(tr, media.episodes, locale) : "",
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
    ? chip(tKey(NS, "openList"), { on: true, href: `https://anilist.co/user/${encodeURIComponent(_user)}/animelist` })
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
    const raw = String(settings?.anilistUser ?? "").trim();
    _user = USER_PATTERN.test(raw) ? raw : "";
  },

  init(ctx) {
    const id = ctx?.pluginId || "trankil-anime";
    _mediaCache = ctx?.useCache?.(`ext:${id}:media`, MEDIA_TTL_MS) ?? null;
    _listCache = ctx?.useCache?.(`ext:${id}:list`, LIST_TTL_MS) ?? null;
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
      const entry = await _listEntry(context, media.id);
      return { html: localize(this, _render(makeT(this, NS), media, entry, context, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
