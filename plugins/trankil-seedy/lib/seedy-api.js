import { config, normalizeId } from "./config.js";
import { CARD_FIELDS } from "./jellyfin.js";
import { seedyAdmin, seedyUser } from "./seedy.js";

const MEMO_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_MEMO = 200;
const PLAYLOG_TIMEOUT_MS = 30000;
const MBID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ZONE_PATTERN = /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/;

const _memo = new Map();

const _remember = async (key, load) => {
  const hit = _memo.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = await load();
  if (_memo.size >= MAX_MEMO) _memo.delete(_memo.keys().next().value);
  _memo.set(key, { value, until: Date.now() + MEMO_TTL_MS });
  return value;
};

export function forgetSeedyData() {
  _memo.clear();
}

const _id = (value) => {
  const id = normalizeId(value);
  if (!id) throw new Error("bad item id");
  return id;
};

const _type = (mediaType) => (mediaType === "tv" ? "tv" : "movie");

export const seedyContinue = (ctx, limit) => seedyUser(ctx, "/Seedy/Home/Continue", { params: { limit, fields: CARD_FIELDS } });

export const seedyReading = (ctx, id) => seedyUser(ctx, `/Seedy/Reading/${_id(id)}`);

export const seedyAudiobook = (ctx, id) => seedyUser(ctx, `/Seedy/Audiobooks/${_id(id)}`);

export const seedyMyRequests = (ctx) => seedyUser(ctx, "/Seedy/Requests/Mine");

export const seedyMediaRequests = (ctx) => seedyUser(ctx, "/Seedy/MediaRequests", { params: { scope: "mine" } });

export const seedyRequestSummary = (ctx) => seedyUser(ctx, "/Seedy/Requests/Summary");

export const seedyMediaSummary = (ctx) => seedyUser(ctx, "/Seedy/MediaRequests/Summary");

export const seedySearch = (ctx, query) => seedyUser(ctx, "/Seedy/Requests/Search", { params: { query: String(query).slice(0, 120), page: 1 } });

export const seedyDetails = (ctx, mediaType, tmdbId) => seedyUser(ctx, `/Seedy/Requests/Media/${_type(mediaType)}/${Number(tmdbId)}`);

export const seedyOptions = (ctx, mediaType) => seedyUser(ctx, `/Seedy/Requests/Options/${_type(mediaType)}`);

export const seedyRequest = async (ctx, { mediaType, tmdbId, is4k }) => {
  const out = await seedyUser(ctx, "/Seedy/Requests", { method: "POST", body: { mediaType: _type(mediaType), tmdbId: Number(tmdbId), is4k: is4k === true } });
  return out?.status === "processing" || out?.status === "available" ? "processing" : "pending";
};

export const seedyMusicArtist = (ctx, mbid) => {
  if (!MBID_PATTERN.test(String(mbid || ""))) return Promise.resolve(null);
  return _remember(`artist:${String(mbid).toLowerCase()}`, () => seedyUser(ctx, `/Seedy/MediaRequests/Music/Artists/${String(mbid).toLowerCase()}`));
};

export const seedyStatus = (ctx) => seedyAdmin(ctx, "/Seedy/Admin/Status");

export const localZone = () => {
  try {
    const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    return ZONE_PATTERN.test(String(zone || "")) ? zone : "UTC";
  } catch {
    return "UTC";
  }
};

export const seedyPlayLog = (ctx, zone = localZone()) =>
  _remember(`plays:${config().userId}:${zone}`, () =>
    seedyAdmin(ctx, "/Seedy/Admin/Stats/Export", {
      params: { range: "12m", tz: zone, userId: config().userId },
      text: true,
      timeout: PLAYLOG_TIMEOUT_MS,
    }),
  );
