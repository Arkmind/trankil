import { fetchJson } from "../_kit/kit.js";
import { norm, titleMatches } from "./match.js";

const API = "https://musicbrainz.org/ws/2";
const USER_AGENT = "Trankil-degoog/0.1 (+https://github.com/degoog-org/degoog)";
const DEFAULT_GAP_MS = 1100;
const RETRY_GAPS = 2;
const MIN_SCORE = 90;
const MAX_ALBUMS = 60;
const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const QID = /wikidata\.org\/wiki\/(Q\d+)/;

const SERVICES = [
  ["Spotify", /^https:\/\/open\.spotify\.com\/artist\//],
  ["Deezer", /^https?:\/\/(?:www\.)?deezer\.com\/(?:[a-z]{2}\/)?artist\//],
  ["Apple Music", /^https:\/\/music\.apple\.com\//],
  ["Qobuz", /^https:\/\/(?:open|www)\.qobuz\.com\//],
  ["Tidal", /^https:\/\/(?:listen\.)?tidal\.com\//],
  ["YouTube Music", /^https:\/\/music\.youtube\.com\//],
  ["Bandcamp", /^https:\/\/[a-z0-9-]+\.bandcamp\.com\/?/],
  ["SoundCloud", /^https:\/\/soundcloud\.com\//],
];

const CANONICAL = [
  [/open\.spotify\.com\/(?:intl-[a-z]+\/)?artist\/([A-Za-z0-9]{22})/, (id) => `https://open.spotify.com/artist/${id}`],
  [/deezer\.com\/(?:[a-z]{2}\/)?artist\/(\d+)/, (id) => `https://www.deezer.com/artist/${id}`],
  [/discogs\.com\/(?:[a-z]{2}\/)?artist\/(\d+)/, (id) => `https://www.discogs.com/artist/${id}`],
];

let _gapMs = DEFAULT_GAP_MS;
let _last = 0;
let _queue = Promise.resolve();

export const setMusicBrainzGap = (ms) => {
  _gapMs = Math.max(0, Number(ms) || 0);
  _last = 0;
};

export const isMbid = (value) => MBID.test(String(value || ""));

const _sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const _paced = async (context, path) => {
  const wait = _last + _gapMs - Date.now();
  if (wait > 0) await _sleep(wait);
  _last = Date.now();
  return fetchJson(context, `${API}${path}`, { headers: { "User-Agent": USER_AGENT } });
};

const _get = (context, path) => {
  const run = _queue.then(() =>
    _paced(context, path).catch((err) => {
      if (!/HTTP 5\d\d/.test(String(err?.message))) throw err;
      return _sleep(_gapMs * RETRY_GAPS).then(() => _paced(context, path));
    }),
  );
  _queue = run.catch(() => null);
  return run;
};

const _cached = async (cache, key, load) => {
  const hit = await cache?.get(key);
  if (hit) return hit.value;
  const value = await load();
  await cache?.set(key, { value });
  return value;
};

export const canonicalUrl = (url) => {
  for (const [pattern, build] of CANONICAL) {
    const match = String(url || "").match(pattern);
    if (match) return build(match[1]);
  }
  return "";
};

export const idFromUrl = (context, cache, url) =>
  _cached(cache, `url:${url}`, async () => {
    try {
      const data = await _get(context, `/url?resource=${encodeURIComponent(url)}&inc=artist-rels&fmt=json`);
      const rel = (data?.relations || []).find((r) => r?.["target-type"] === "artist" && isMbid(r?.artist?.id));
      return rel ? { id: rel.artist.id, name: String(rel.artist.name || "") } : null;
    } catch (err) {
      if (!/HTTP 404/.test(String(err?.message))) throw err;
      return null;
    }
  });

const _lucene = (term) => term.replace(/[\\"]/g, "\\$&");

export const idFromName = (context, cache, term) =>
  _cached(cache, `name:${norm(term)}`, async () => {
    const data = await _get(context, `/artist/?query=${encodeURIComponent(`artist:"${_lucene(term)}"`)}&limit=5&fmt=json`);
    const hit = (data?.artists || []).find(
      (a) => (a?.score ?? 0) >= MIN_SCORE && isMbid(a?.id) && titleMatches(term, [a.name, ...(a.aliases || []).map((x) => x?.name)]),
    );
    return hit ? hit.id : null;
  });

const _year = (date) => {
  const match = String(date || "").match(/^(\d{4})/);
  return match ? match[1] : "";
};

const _albums = (groups) =>
  (groups || [])
    .filter((g) => g?.["primary-type"] === "Album" && !(g?.["secondary-types"] || []).length && isMbid(g?.id))
    .map((g) => ({ id: g.id, title: String(g.title || ""), year: _year(g["first-release-date"]) }))
    .sort((a, b) => (a.year || "9999").localeCompare(b.year || "9999"))
    .slice(0, MAX_ALBUMS);

const _listen = (relations) => {
  const urls = (relations || []).map((r) => String(r?.url?.resource || "")).filter(Boolean);
  return SERVICES.map(([name, pattern]) => ({ name, url: urls.find((u) => pattern.test(u)) })).filter((s) => s.url);
};

const _wikidata = (relations) => {
  const rel = (relations || []).find((r) => r?.type === "wikidata");
  const match = String(rel?.url?.resource || "").match(QID);
  return match ? match[1] : "";
};

export const lookupArtist = (context, cache, mbid) =>
  _cached(cache, `artist:${mbid}`, async () => {
    const a = await _get(context, `/artist/${mbid}?inc=url-rels+release-groups+aliases&type=album&fmt=json`);
    if (!a?.id || !a?.name) return null;
    return {
      id: a.id,
      name: String(a.name),
      aliases: (a.aliases || []).map((x) => String(x?.name || "")).filter(Boolean),
      type: String(a.type || ""),
      gender: String(a.gender || ""),
      country: /^[A-Z]{2}$/.test(a.country || "") ? a.country : "",
      begin: _year(a["life-span"]?.begin),
      end: _year(a["life-span"]?.end),
      ended: Boolean(a["life-span"]?.ended),
      disambiguation: String(a.disambiguation || ""),
      albums: _albums(a["release-groups"]),
      listen: _listen(a.relations),
      wikidata: _wikidata(a.relations),
    };
  });

export const lifeSpan = (tr, artist, locale) => {
  if (!artist.begin) return "";
  if (artist.end) return tr("span", { from: artist.begin, to: artist.end }, locale);
  if (artist.ended) return "";
  if (artist.type !== "Person") return tr("since", { from: artist.begin }, locale);
  if (artist.gender === "Female") return tr("bornFemale", { year: artist.begin }, locale);
  if (artist.gender === "Male") return tr("bornMale", { year: artist.begin }, locale);
  return tr("born", { year: artist.begin }, locale);
};
