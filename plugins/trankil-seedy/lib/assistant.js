import { hasSeerr, seedyLink } from "./config.js";
import { CARD_FIELDS, getItems } from "./jellyfin.js";
import { findPerson, libraryReady, normalize, titleEntries } from "./library.js";
import { progress, seconds } from "./format.js";
import { imageUrl, primaryArt } from "./ui.js";
import { MEDIA_STATUS, REQUEST_STATUS, seerrRequests, seerrTitle } from "./seerr.js";
import { seedyMyRequests } from "./seedy-api.js";
import { seedyInfo } from "./seedy.js";

const MAX_TITLES = 12;
const MAX_PERSON_ITEMS = 40;
const MAX_TEXT = 120;
const VIDEO_TYPES = ["Movie", "Series"];
const POSTER_WIDTH = 96;

const _text = (value) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);

const _year = (value) => {
  const year = Number(value);
  return Number.isInteger(year) && year > 1870 && year < 2100 ? year : 0;
};

const _entry = (text, year) => {
  const pool = titleEntries(text, VIDEO_TYPES);
  return (year ? pool.find((e) => !e.year || Math.abs(e.year - year) <= 1) : pool[0]) || null;
};

const _near = (item, year) => !year || !item?.ProductionYear || Math.abs(item.ProductionYear - year) <= 1;

const _bySearch = async (ctx, text, year) => {
  const data = await getItems(ctx, { searchTerm: text, recursive: true, includeItemTypes: VIDEO_TYPES, fields: CARD_FIELDS, enableUserData: true, limit: 6 });
  const want = normalize(text);
  return (data?.Items || []).find((item) => normalize(item?.Name) === want && _near(item, year)) || null;
};

const _shape = (item) => {
  const series = item.Type === "Series";
  const resume = progress(item);
  return {
    id: String(item.Id),
    name: String(item.Name || ""),
    year: _year(item.ProductionYear),
    type: series ? "series" : "movie",
    runtime: seconds(item.RunTimeTicks),
    position: resume ? resume.position : 0,
    played: item.UserData?.Played === true,
    seasons: series ? Number(item.ChildCount) || 0 : 0,
    href: seedyLink(`/details/${item.Id}`),
    img: imageUrl(primaryArt(item), POSTER_WIDTH),
  };
};

const _wanted = (titles) =>
  (Array.isArray(titles) ? titles : [])
    .slice(0, MAX_TITLES)
    .map((entry) => (typeof entry === "string" ? { title: _text(entry), year: 0 } : { title: _text(entry?.title), year: _year(entry?.year) }))
    .filter((entry) => entry.title);

export const libraryLookup = async (ctx, { titles = [], person = "" } = {}) => {
  const wanted = _wanted(titles);
  const ready = libraryReady();
  const items = new Map();
  const missing = [];
  const ids = [];
  const searched = [];
  for (const entry of wanted) {
    const hit = ready ? _entry(entry.title, entry.year) : null;
    if (hit) ids.push({ id: hit.id, entry });
    else if (ready) missing.push(entry.title);
    else searched.push(entry);
  }
  if (ids.length) {
    const data = await getItems(ctx, { ids: ids.map((hit) => hit.id), fields: CARD_FIELDS, enableUserData: true });
    for (const item of data?.Items || []) if (item?.Id) items.set(item.Id, item);
    for (const hit of ids) if (!items.has(hit.id)) missing.push(hit.entry.title);
  }
  const looked = await Promise.all(searched.map((entry) => _bySearch(ctx, entry.title, entry.year)));
  looked.forEach((item, i) => (item ? items.set(item.Id, item) : missing.push(searched[i].title)));
  const name = _text(person);
  const who = name ? findPerson(name) : null;
  if (who) {
    const data = await getItems(ctx, {
      personIds: who.id,
      recursive: true,
      includeItemTypes: VIDEO_TYPES,
      fields: CARD_FIELDS,
      enableUserData: true,
      sortBy: "ProductionYear,SortName",
      sortOrder: "Ascending",
      limit: MAX_PERSON_ITEMS,
    });
    for (const item of data?.Items || []) if (item?.Id && !items.has(item.Id)) items.set(item.Id, item);
  }
  return {
    person: who ? who.name : "",
    personMissing: Boolean(name) && !who,
    items: [...items.values()].map(_shape),
    missing,
  };
};

const MAX_REQUESTS = 20;

const _seedyStatus = (r) => {
  if (r?.status === "available") return "available";
  if (["pending", "declined", "failed"].includes(r?.requestStatus)) return r.requestStatus;
  if (r?.download || r?.status === "partial" || r?.status === "processing") return "processing";
  return "approved";
};

const _seerrStatus = (r) => {
  const media = Number(r?.is4k ? r?.media?.status4k : r?.media?.status) || MEDIA_STATUS.UNKNOWN;
  if (media === MEDIA_STATUS.AVAILABLE) return "available";
  const status = Number(r?.status);
  if (status === REQUEST_STATUS.PENDING) return "pending";
  if (status === REQUEST_STATUS.DECLINED) return "declined";
  if (status === REQUEST_STATUS.FAILED) return "failed";
  if (media === MEDIA_STATUS.PROCESSING || media === MEDIA_STATUS.PARTIAL) return "processing";
  return "approved";
};

const _viaSeedy = async (ctx) => {
  const data = await seedyMyRequests(ctx);
  return (data?.results || [])
    .filter((r) => r?.title)
    .map((r) => ({ title: _text(r.title), type: r.mediaType === "tv" ? "series" : "movie", status: _seedyStatus(r), requestedAt: String(r.requestedAt || "") }));
};

const _viaSeerr = async (ctx, take) => {
  const data = await seerrRequests(ctx, take);
  const rows = await Promise.all(
    (data?.results || []).slice(0, take).map(async (r) => {
      const tmdbId = Number(r?.media?.tmdbId);
      const kind = r?.type === "tv" ? "tv" : "movie";
      const details = tmdbId ? await seerrTitle(ctx, kind, tmdbId, "en").catch(() => null) : null;
      const title = _text(details?.title || details?.name);
      return title ? { title, type: kind === "tv" ? "series" : "movie", status: _seerrStatus(r), requestedAt: String(r?.createdAt || "") } : null;
    }),
  );
  return rows.filter(Boolean);
};

export const requestList = async (ctx, { take = MAX_REQUESTS } = {}) => {
  const count = Math.min(MAX_REQUESTS, Math.max(1, Number(take) || MAX_REQUESTS));
  const session = (await seedyInfo(ctx).catch(() => null))?.session;
  if (session?.requests) {
    try {
      return (await _viaSeedy(ctx)).slice(0, count);
    } catch (err) {
      if (!hasSeerr()) throw err;
    }
  }
  if (!hasSeerr()) return [];
  return _viaSeerr(ctx, count);
};

