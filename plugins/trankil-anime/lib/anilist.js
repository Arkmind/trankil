import { fetchJson } from "../_kit/kit.js";
import { config } from "./config.js";
import { norm, titleMatches } from "./match.js";

const API = "https://graphql.anilist.co";
const MAX_SUMMARY = 320;
const SEARCH_SIZE = 6;
const SEASON_IN_TITLE = /(?:season|saison|part)\s*(\d{1,2})\b|\b(\d{1,2})(?:st|nd|rd|th)\s+season|第\s*(\d{1,2})\s*期/i;

const FIELDS = `id idMal isAdult siteUrl format status episodes seasonYear averageScore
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

export const mediaById = (context, id) =>
  _cached(config().mediaCache, `id:${id}`, async () => (await _gql(context, BY_ID, { id: Number(id) }))?.Media ?? null);

export const mediaByMal = (context, mal) =>
  _cached(config().mediaCache, `mal:${mal}`, async () => (await _gql(context, BY_MAL, { mal: Number(mal) }))?.Media ?? null);

export const searchMedia = (context, term) =>
  _cached(config().mediaCache, `q:${norm(term)}`, async () => (await _gql(context, SEARCH, { search: term }))?.Page?.media ?? []);

export const mediaTitles = (media) =>
  [media?.title?.english, media?.title?.romaji, media?.title?.native, ...(media?.synonyms || [])].filter(Boolean);

const _exact = (term, media) => mediaTitles(media).some((t) => norm(t) === norm(term));

export const seasonOf = (media) => {
  for (const title of mediaTitles(media)) {
    const m = String(title).match(SEASON_IN_TITLE);
    if (m) return Number(m[1] || m[2] || m[3]);
  }
  return 1;
};

const _sameSeries = (base, media) =>
  mediaTitles(base).some((b) => {
    const root = norm(b);
    return root.length >= 3 && mediaTitles(media).some((t) => norm(t).startsWith(`${root} `));
  });

export const pickMedia = (term, list, season = null) => {
  const usable = (list || []).filter((m) => m && !m.isAdult && m.format !== "MUSIC");
  const candidates = usable.filter((m) => titleMatches(term, mediaTitles(m)));
  const base = candidates.find((m) => _exact(term, m)) || candidates[0] || null;
  if (!season || !base || seasonOf(base) === season) return base;
  const inSeason = usable.filter(
    (m) => m.format !== "MOVIE" && seasonOf(m) === season && (titleMatches(term, mediaTitles(m)) || _sameSeries(base, m)),
  );
  return inSeason[0] || base;
};

export const listEntry = async (context, mediaId) => {
  const { user, listCache } = config();
  if (!user) return null;
  const key = `${user.toLowerCase()}:${mediaId}`;
  const hit = await listCache?.get(key);
  if (hit) return hit.entry;
  const entry = await _gql(context, LIST, { user, id: mediaId })
    .then((d) => d?.MediaList ?? null)
    .catch(() => null);
  await listCache?.set(key, { entry });
  return entry;
};

export const sequelOf = (media) =>
  (media.relations?.edges || []).find((e) => e?.relationType === "SEQUEL" && e.node?.type === "ANIME")?.node || null;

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

export const displayTitle = (media) => media.title?.english || media.title?.romaji || media.title?.native || "";
