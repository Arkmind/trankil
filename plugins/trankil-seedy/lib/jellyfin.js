import { fetchJson } from "../_kit/kit.js";
import { config } from "./config.js";

const IMAGE_TIMEOUT_MS = 10000;

export const CARD_FIELDS = "ProductionYear,Genres,ChildCount,DateCreated,ProviderIds";
const DETAIL_FIELDS = `${CARD_FIELDS},MediaSources,MediaStreams,People,Path,Chapters,OriginalTitle`;

const _auth = () => {
  const key = config().apiKey;
  return { Authorization: `MediaBrowser Token="${key}"`, "X-Emby-Token": key };
};

const _url = (path, params = {}) => {
  const url = new URL(`${config().serverUrl}${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    url.searchParams.set(key, Array.isArray(value) ? value.join(",") : String(value));
  }
  return url.href;
};

export const jf = (ctx, path, params = {}, init = {}) =>
  fetchJson(ctx, _url(path, params), { ...init, headers: { ..._auth(), ...(init.headers || {}) } });

const _user = (params = {}) => ({ userId: config().userId, ...params });

export const getItem = (ctx, id, fields = DETAIL_FIELDS) => jf(ctx, `/Items/${id}`, _user({ fields }));

export const getItems = (ctx, params) => jf(ctx, "/Items", _user({ enableTotalRecordCount: false, ...params }));

export const getResume = (ctx, limit) =>
  jf(ctx, "/UserItems/Resume", _user({ limit, mediaTypes: "Video", enableUserData: true, enableTotalRecordCount: false, fields: CARD_FIELDS }));

export const getNextUp = (ctx, seriesId) =>
  jf(ctx, "/Shows/NextUp", _user({ seriesId, limit: 1, enableUserData: true, disableFirstEpisode: false, enableResumable: true, enableRewatching: false, fields: CARD_FIELDS }));

export const getEpisodes = (ctx, seriesId, seasonId) =>
  jf(ctx, `/Shows/${seriesId}/Episodes`, _user({ seasonId, enableUserData: true, fields: "ProductionYear" }));

export const getSimilar = (ctx, id, limit) => jf(ctx, `/Items/${id}/Similar`, _user({ limit, fields: CARD_FIELDS }));

export const getLatest = (ctx, limit) =>
  jf(ctx, "/Items/Latest", _user({ limit, groupItems: true, enableUserData: false, fields: CARD_FIELDS }));

export const getSessions = (ctx) => jf(ctx, "/Sessions", { activeWithinSeconds: 960 });

export const getSystemInfo = (ctx) => jf(ctx, "/System/Info");

export const getPublicInfo = (ctx) => jf(ctx, "/System/Info/Public");

export const getStorage = (ctx) => jf(ctx, "/System/Info/Storage");

export const getTasks = (ctx) => jf(ctx, "/ScheduledTasks", { isHidden: false });

export const setFavorite = (ctx, id, on) =>
  jf(ctx, `/UserFavoriteItems/${id}`, _user(), { method: on ? "POST" : "DELETE" });

export const fetchImage = (ctx, id, kind, width, tag) =>
  ctx.fetch(_url(`/Items/${id}/Images/${kind}`, { fillWidth: width, quality: 85, tag }), {
    headers: { ..._auth(), Accept: "image/*" },
    signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
  });
