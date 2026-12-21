import { safeUrl } from "../_kit/kit.js";
import { displayTitle, listEntry, pickMedia, searchMedia, seasonOf, studioName, summary } from "./anilist.js";
import { toolContext } from "./config.js";

const NS = "trankil-anime-slot";
const MAX_TITLE = 120;
const MAX_SEASON = 30;
const FORMAT_KEYS = new Set(["TV", "TV_SHORT", "MOVIE", "SPECIAL", "OVA", "ONA", "MUSIC"]);
const FORMAT_WORDS = { TV: "TV anime", TV_SHORT: "short TV anime", MOVIE: "anime film", SPECIAL: "anime special", OVA: "OVA", ONA: "ONA (web anime)", MUSIC: "music video" };
const STATUS_WORDS = { FINISHED: "finished airing", RELEASING: "airing now", NOT_YET_RELEASED: "not aired yet", CANCELLED: "cancelled", HIATUS: "on hiatus" };
const STATUS_KEYS = { FINISHED: "finished", RELEASING: "airingNow", NOT_YET_RELEASED: "notYet", CANCELLED: "cancelled", HIATUS: "hiatus" };
const LIST_WORDS = { CURRENT: "watching", PLANNING: "planning to watch", COMPLETED: "completed", DROPPED: "dropped", PAUSED: "paused", REPEATING: "rewatching" };
const RELATIONS = { PREQUEL: "Prequel", SEQUEL: "Sequel" };

const _text = (value, max = MAX_TITLE) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

const _season = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= MAX_SEASON ? n : null;
};

const _say = (slot, key, vars, locale) => {
  const text = slot.t?.(`${NS}.${key}`, vars, locale);
  return typeof text === "string" && text !== `${NS}.${key}` ? text : "";
};

const _pad = (n) => String(n).padStart(2, "0");

const _date = (d) => {
  if (!d?.year) return "";
  if (!d.month) return String(d.year);
  return d.day ? `${d.year}-${_pad(d.month)}-${_pad(d.day)}` : `${d.year}-${_pad(d.month)}`;
};

const _page = (media) => safeUrl(media.siteUrl) || `https://anilist.co/anime/${Number(media.id)}`;

const _status = (media) => {
  const next = media.nextAiringEpisode;
  if (next?.episode && next?.airingAt) return `airing now, episode ${next.episode} airs ${new Date(next.airingAt * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC`;
  const from = _date(media.startDate);
  const to = _date(media.endDate);
  const words = STATUS_WORDS[media.status] || String(media.status || "").toLowerCase();
  if (media.status === "FINISHED" && from) return `${words} (${from}${to && to !== from ? ` to ${to}` : ""})`;
  if (media.status === "NOT_YET_RELEASED" && from) return `${words}, starts ${from}`;
  return `${words}${from ? `, started ${from}` : ""}`;
};

const _relations = (media) =>
  (media.relations?.edges || [])
    .filter((e) => RELATIONS[e?.relationType] && e.node?.type === "ANIME")
    .map((e) => `${RELATIONS[e.relationType]}: ${e.node.title?.english || e.node.title?.romaji || "untitled"} (${STATUS_WORDS[e.node.status] || "status unknown"})${safeUrl(e.node.siteUrl) ? `, ${e.node.siteUrl}` : ""}`);

const _tracked = (entry, media) => {
  if (!entry || !LIST_WORDS[entry.status]) return "";
  const progress = entry.progress > 0 ? `, ${entry.progress}${media.episodes ? ` of ${media.episodes}` : ""} episodes seen` : "";
  return `On the instance owner's public AniList list: ${LIST_WORDS[entry.status]}${progress}.`;
};

const _animeText = (media, entry, title, matched) => {
  const name = displayTitle(media);
  const others = [media.title?.romaji, media.title?.native].filter((t) => t && t !== name);
  const studio = media.studios?.nodes?.[0]?.name;
  const year = media.seasonYear || media.startDate?.year;
  const kind = [FORMAT_WORDS[media.format] || "anime", year ? `from ${year}` : "", studio ? `by ${studioName(studio)}` : ""].filter(Boolean).join(" ");
  const about = summary(media.description);
  return [
    matched ? "" : `AniList's closest match for "${title}":`,
    `${name}${others.length ? ` (${others.join("; ")})` : ""}, ${kind}. AniList id ${media.id}.`,
    seasonOf(media) > 1 ? `This entry is season ${seasonOf(media)} of the series.` : "",
    `Status: ${_status(media)}.`,
    media.episodes ? `Episodes: ${media.episodes}.` : "",
    media.genres?.length ? `Genres: ${media.genres.join(", ")}.` : "",
    media.averageScore ? `AniList average score: ${media.averageScore}/100.` : "",
    ..._relations(media),
    _tracked(entry, media),
    about ? `Summary: ${about}` : "",
    `AniList page: ${_page(media)}`,
  ]
    .filter(Boolean)
    .join("\n");
};

const _statusSummary = (slot, media, locale) => {
  const next = media.nextAiringEpisode;
  if (next?.episode && next?.airingAt) {
    const date = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short" }).format(next.airingAt * 1000);
    return _say(slot, "nextEpisode", { episode: next.episode, date }, locale);
  }
  return STATUS_KEYS[media.status] ? _say(slot, STATUS_KEYS[media.status], {}, locale) : "";
};

const _summary = (slot, media, locale) =>
  [
    displayTitle(media),
    FORMAT_KEYS.has(media.format) ? _say(slot, `formats.${media.format}`, {}, locale) : "",
    media.episodes ? (media.episodes === 1 ? _say(slot, "episodeOne", {}, locale) : _say(slot, "episodeMany", { count: media.episodes }, locale)) : "",
    _statusSummary(slot, media, locale),
    media.averageScore ? _say(slot, "ai.score", { score: media.averageScore }, locale) : "",
  ]
    .filter(Boolean)
    .join(" · ");

const _closest = (list) => (list || []).find((m) => m && !m.isAdult && m.format !== "MUSIC") || null;

const _run = async (slot, args, ctx) => {
  const title = _text(args?.title);
  if (!title) return { text: "Call anime_info with a title.", summary: "" };
  const context = toolContext(ctx?.signal);
  const list = await searchMedia(context, title);
  const picked = pickMedia(title, list, _season(args?.season));
  const media = picked || _closest(list);
  if (!media) return { text: `AniList has no anime called "${title}".`, summary: _say(slot, "ai.noAnime", { title }, ctx?.locale) };
  const entry = await listEntry(context, media.id);
  return {
    text: _animeText(media, entry, title, Boolean(picked)),
    summary: _summary(slot, media, ctx?.locale),
    sources: [{ title: `${displayTitle(media)} - AniList`, url: _page(media), snippet: summary(media.description), name: "AniList" }],
  };
};

export const toolsFor = (slot) => [
  {
    name: "anime_info",
    group: "anime",
    use: "look up an anime: format, studio, episodes, airing status, next episode, sequels, score",
    description:
      "One anime from AniList: format (TV, film, OVA...), year, studio, number of episodes, airing status with the next episode's air time, genres, average score, its prequel and sequel seasons, and a short summary. AniList lists each season as its own entry: give the season number to get that one.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "The anime's title, in English, romaji or the user's language." },
        season: { type: "integer", description: "The season number, when the question is about one season." },
      },
      required: ["title"],
    },
    call: (args) => `anilist.anime(${JSON.stringify(_text(args?.title))}${_season(args?.season) ? `, season: ${_season(args.season)}` : ""})`,
    run: (args, ctx) => _run(slot, args, ctx),
  },
];
