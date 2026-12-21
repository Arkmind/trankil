import { config, isConfigured, routeContext } from "./config.js";
import { jf } from "./jellyfin.js";

const TITLES_TTL_MS = 15 * 60 * 1000;
const PEOPLE_TTL_MS = 6 * 60 * 60 * 1000;
const RETRY_MIN_MS = 60 * 1000;
const RETRY_MAX_MS = 30 * 60 * 1000;
const INDEX_TIMEOUT_MS = 30000;
const PERSONS_TIMEOUT_MS = 90000;
const TITLES_PAGE = 1000;
const PEOPLE_PAGE = 2000;
const MAX_ITEMS = 60000;
const MAX_PEOPLE = 150000;
const MIN_TITLE_LENGTH = 4;
const TITLE_TYPES = ["Movie", "Series", "MusicAlbum", "Book", "AudioBook"];
const ARTICLES = /^(the|a|an|le|la|les|l|un|une|des)\s+/;
const STOP_TITLES = new Set([
  "home", "news", "maps", "mail", "meteo", "weather", "music", "movies", "films", "games", "shop", "store", "help",
  "time", "love", "life", "google", "youtube", "amazon", "netflix", "wikipedia", "translate", "calculator", "today",
  "tomorrow", "search", "images", "videos", "login", "settings", "email", "facebook", "twitter", "reddit",
]);

let _titles = new Map();
let _albums = new Map();
let _people = new Map();
let _loading = null;
let _generation = 0;
let _loadingGeneration = -1;

const _job = (ttl) => ({ ttl, at: 0, failures: 0, retryAt: 0 });
const _jobs = { titles: _job(TITLES_TTL_MS), people: _job(PEOPLE_TTL_MS) };

const _backoff = (failures) => Math.min(RETRY_MAX_MS, RETRY_MIN_MS * 2 ** Math.max(0, failures - 1));

const _due = (job, now) => now - job.at > job.ttl && now >= job.retryAt;

export function resetLibrary() {
  _generation += 1;
  _titles = new Map();
  _albums = new Map();
  _people = new Map();
  for (const job of Object.values(_jobs)) Object.assign(job, { at: 0, failures: 0, retryAt: 0 });
}

export const normalize = (value) =>
  String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’`´]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");

const _spaced = (value) => normalize(String(value ?? "").replace(/['’`´]/g, " "));

const _keys = (name) => {
  const out = new Set();
  for (const base of [normalize(name), _spaced(name)]) {
    if (!base) continue;
    out.add(base);
    const bare = base.replace(ARTICLES, "");
    if (bare && bare !== base) out.add(bare);
  }
  return [...out];
};

const _add = (map, key, entry) => {
  if (!key) return;
  const list = map.get(key);
  if (!list) map.set(key, [entry]);
  else if (!list.some((e) => e.id === entry.id)) list.push(entry);
};

const _entry = (item) => ({
  id: String(item.Id || ""),
  type: String(item.Type || ""),
  name: String(item.Name || ""),
  year: Number(item.ProductionYear) || null,
  artist: String(item.AlbumArtist || ""),
});

const _titleIndex = (items) => {
  const titles = new Map();
  const albums = new Map();
  for (const item of items || []) {
    const entry = _entry(item);
    if (!entry.id || !entry.name) continue;
    if (entry.type === "MusicAlbum") {
      if (!entry.artist) continue;
      for (const album of _keys(entry.name)) {
        for (const artist of _keys(entry.artist)) {
          _add(albums, `${artist} ${album}`, entry);
          _add(albums, `${album} ${artist}`, entry);
          _add(albums, `${album} by ${artist}`, entry);
        }
      }
      continue;
    }
    const names = new Set([entry.name, item.OriginalTitle].filter(Boolean));
    for (const name of names) for (const key of _keys(name)) _add(titles, key, entry);
  }
  return { titles, albums };
};

const _peopleIndex = (people) => {
  const map = new Map();
  for (const person of people || []) {
    const name = String(person?.Name || "");
    const key = normalize(name);
    if (!person?.Id || key.split(" ").length < 2) continue;
    if (!map.has(key)) map.set(key, { id: String(person.Id), name });
  }
  return map;
};

const _page = (ctx, params, timeout = INDEX_TIMEOUT_MS) => jf(ctx, "/Items", params, { signal: AbortSignal.timeout(timeout) });

const _paged = async (ctx, params, size, max) => {
  const out = [];
  for (let start = 0; start < max; start += size) {
    const data = await _page(ctx, { ...params, startIndex: start, limit: Math.min(size, max - start) });
    const items = Array.isArray(data?.Items) ? data.Items : [];
    out.push(...items);
    if (items.length < size) break;
  }
  return out;
};

const _loadTitles = async (ctx) => {
  const items = await _paged(
    ctx,
    {
      userId: config().userId,
      recursive: true,
      includeItemTypes: TITLE_TYPES,
      fields: "OriginalTitle",
      sortBy: "SortName",
      sortOrder: "Ascending",
      enableImages: false,
      enableUserData: false,
      enableTotalRecordCount: false,
    },
    TITLES_PAGE,
    MAX_ITEMS,
  );
  return _titleIndex(items);
};

const _allPersons = async (ctx) => {
  const data = await jf(
    ctx,
    "/Persons",
    { userId: config().userId, personTypes: "Actor,Director,GuestStar", enableImages: false, enableUserData: false, limit: MAX_PEOPLE },
    { signal: AbortSignal.timeout(PERSONS_TIMEOUT_MS) },
  );
  return data?.Items || [];
};

const _loadPeople = async (ctx) => {
  const params = {
    userId: config().userId,
    recursive: true,
    includeItemTypes: "Person",
    sortBy: "SortName",
    sortOrder: "Ascending",
    enableImages: false,
    enableUserData: false,
    enableTotalRecordCount: false,
  };
  const people = await _paged(ctx, params, PEOPLE_PAGE, MAX_PEOPLE).catch((err) => {
    if (!/^HTTP 4\d\d/.test(String(err?.message))) throw err;
    return _allPersons(ctx);
  });
  return { people: _peopleIndex(people) };
};

const LOADERS = { titles: _loadTitles, people: _loadPeople };

const APPLY = {
  titles: ({ titles, albums }) => {
    _titles = titles;
    _albums = albums;
  },
  people: ({ people }) => {
    _people = people;
  },
};

export const refreshLibrary = (ctx = routeContext(), { force = false } = {}) => {
  if (!isConfigured() || typeof ctx?.fetch !== "function") return Promise.resolve(false);
  if (_loading) return _loadingGeneration === _generation ? _loading : _loading.then(() => refreshLibrary(ctx, { force }));
  const now = Date.now();
  const due = Object.keys(_jobs).filter((name) => force || _due(_jobs[name], now));
  if (!due.length) return Promise.resolve(true);
  const generation = _generation;
  _loadingGeneration = generation;
  _loading = (async () => {
    let ok = true;
    for (const name of due) {
      const job = _jobs[name];
      try {
        const index = await LOADERS[name](ctx);
        if (generation !== _generation) return false;
        APPLY[name](index);
        Object.assign(job, { at: Date.now(), failures: 0, retryAt: 0 });
      } catch (err) {
        if (generation !== _generation) return false;
        ok = false;
        job.failures += 1;
        const wait = _backoff(job.failures);
        job.retryAt = Date.now() + wait;
        console.debug(`[trankil-seedy] ${name} index failed: ${err?.message || err} (next try in ${Math.round(wait / 60000)} min)`);
      }
    }
    return ok;
  })().finally(() => {
    _loading = null;
  });
  return _loading;
};

export const ensureFresh = () => {
  if (_loading) return;
  const now = Date.now();
  if (Object.values(_jobs).some((job) => _due(job, now))) refreshLibrary().catch(() => {});
};

const _pick = (list, { types, year } = {}) => {
  const pool = (list || []).filter((e) => !types || types.includes(e.type));
  if (!pool.length) return null;
  if (year) return pool.find((e) => e.year && Math.abs(e.year - year) <= 1) || null;
  return pool.find((e) => e.type === "Movie" || e.type === "Series") || pool[0];
};

export const findTitle = (text, { types, year } = {}) => {
  const key = normalize(text);
  if (!key) return null;
  if (!year && (key.length < MIN_TITLE_LENGTH || STOP_TITLES.has(key))) return null;
  return _pick(_titles.get(key), { types, year });
};

export const titleEntries = (text, types) => (_titles.get(normalize(text)) || []).filter((e) => !types || types.includes(e.type));

export const findAlbum = (text) => _albums.get(normalize(text))?.[0] || null;

export const findPerson = (text) => _people.get(normalize(text)) || null;

export const libraryReady = () => _jobs.titles.at > 0;

