import { esc, proxyImage, safeUrl, tKey, widget } from "../_kit/kit.js";
import { NS } from "../lib/ns.js";
import { dayLabel } from "../lib/format.js";
import { hasSeerr } from "../lib/config.js";
import { MEDIA_STATUS, REQUEST_STATUS, seerrRequests, seerrTitle, tmdbPoster } from "../lib/seerr.js";
import { seedyMediaRequests, seedyMyRequests } from "../lib/seedy-api.js";
import { SeedyAuthError } from "../lib/seedy.js";
import { bar, footer, frame, imageUrl, tag } from "../lib/ui.js";

const ROWS = 4;
const GONE = new Set(["cancelled"]);

const _download = (media, is4k) => {
  const items = (is4k ? media?.downloadStatus4k : media?.downloadStatus) || [];
  let size = 0;
  let left = 0;
  for (const d of items) {
    size += Number(d?.size) || 0;
    left += Number(d?.sizeLeft) || 0;
  }
  return items.length && size > 0 ? Math.max(0, Math.min(1, (size - left) / size)) : null;
};

const _kind = (r) => (r?.type === "tv" || r?.mediaType === "tv" ? tKey(NS, "kinds.series") : tKey(NS, "kinds.movie"));

const _row = ({ name, src, state }) =>
  `<div class="tk-row">${frame("tk-po tk-sd-mini-po", { src })}<div class="tk-sd-grow"><div class="tk-sd-name">${name}</div><div class="tk-m">${state.meta}</div>${state.bar || ""}</div>${state.tag || ""}</div>`;

const _downloading = (tr, fraction, locale) => ({
  meta: tr("requests.downloading", { pct: Math.round(fraction * 100) }, locale),
  bar: bar(fraction, "tk-sd-gap-s"),
});

const _seerrState = (tr, r, locale) => {
  const media = r?.media || {};
  const mediaStatus = Number(r?.is4k ? media.status4k : media.status) || MEDIA_STATUS.UNKNOWN;
  const requested = tr("requests.requested", { when: dayLabel(tr, r?.createdAt, locale) }, locale);
  if (mediaStatus === MEDIA_STATUS.AVAILABLE) return { meta: `${_kind(r)} · ${requested}`, tag: tag(tKey(NS, "requests.ready")) };
  const fraction = _download(media, r?.is4k);
  if (fraction !== null) return _downloading(tr, fraction, locale);
  const status = Number(r?.status);
  if (status === REQUEST_STATUS.PENDING) return { meta: `${_kind(r)} · ${tKey(NS, "requests.waiting")}`, tag: tag(tKey(NS, "requests.pending"), "warm") };
  if (status === REQUEST_STATUS.DECLINED) return { meta: `${_kind(r)} · ${requested}`, tag: tag(tKey(NS, "requests.declined"), "warm") };
  if (status === REQUEST_STATUS.FAILED) return { meta: `${_kind(r)} · ${requested}`, tag: tag(tKey(NS, "requests.failed"), "warm") };
  if (mediaStatus === MEDIA_STATUS.PARTIAL) return { meta: `${_kind(r)} · ${requested}`, tag: tag(tKey(NS, "requests.partial")) };
  return { meta: `${_kind(r)} · ${tKey(NS, "requests.onItsWay")}`, tag: tag(tKey(NS, "requests.approved"), "plain") };
};

const _seerrRow = async (ctx, context, tr, r, lang, locale) => {
  const tmdbId = Number(r?.media?.tmdbId);
  const details = tmdbId ? await seerrTitle(ctx, r.type === "tv" ? "tv" : "movie", tmdbId, lang).catch(() => null) : null;
  const title = details?.title || details?.name || "";
  if (!title) return "";
  const seasons = (r?.seasons || []).map((s) => Number(s?.seasonNumber)).filter((n) => n > 0);
  const name = r.type === "tv" && seasons.length === 1 ? tr("requests.season", { name: title, n: seasons[0] }, locale) : esc(title);
  return _row({ name, src: proxyImage(context, tmdbPoster(details?.posterPath, "w92")), state: _seerrState(tr, r, locale) });
};

const _viaSeerr = async ({ ctx, context, tr, locale, lang }) => {
  const data = await seerrRequests(ctx, ROWS);
  const rows = await Promise.all((data?.results || []).slice(0, ROWS).map((r) => _seerrRow(ctx, context, tr, r, lang, locale)));
  return { rows: rows.filter(Boolean), source: tKey(NS, "request.source") };
};

const _titleState = (tr, r, locale) => {
  const requested = tr("requests.requested", { when: dayLabel(tr, r?.requestedAt, locale) }, locale);
  if (r?.status === "available") return { meta: `${_kind(r)} · ${requested}`, tag: tag(tKey(NS, "requests.ready")) };
  const fraction = Number(r?.download?.fraction);
  if (r?.download && Number.isFinite(fraction)) return _downloading(tr, Math.max(0, Math.min(1, fraction)), locale);
  if (r?.requestStatus === "pending") return { meta: `${_kind(r)} · ${tKey(NS, "requests.waiting")}`, tag: tag(tKey(NS, "requests.pending"), "warm") };
  if (r?.requestStatus === "declined") return { meta: `${_kind(r)} · ${requested}`, tag: tag(tKey(NS, "requests.declined"), "warm") };
  if (r?.requestStatus === "failed") return { meta: `${_kind(r)} · ${requested}`, tag: tag(tKey(NS, "requests.failed"), "warm") };
  if (r?.status === "partial") return { meta: `${_kind(r)} · ${requested}`, tag: tag(tKey(NS, "requests.partial")) };
  return { meta: `${_kind(r)} · ${tKey(NS, "requests.onItsWay")}`, tag: tag(tKey(NS, "requests.approved"), "plain") };
};

const _titleRow = (context, tr, r, locale) => {
  const seasons = (r?.seasons || []).map(Number).filter((n) => n > 0);
  const name = r.mediaType === "tv" && seasons.length === 1 ? tr("requests.season", { name: r.title, n: seasons[0] }, locale) : esc(r.title);
  return { at: Date.parse(r.requestedAt) || 0, html: _row({ name, src: proxyImage(context, tmdbPoster(r.posterPath, "w92")), state: _titleState(tr, r, locale) }) };
};

const _mediaKind = (r) => (r?.kind === "book" ? tKey(NS, "kinds.book") : tKey(NS, "kinds.music"));

const _mediaState = (tr, r, locale) => {
  const requested = tr("requests.requested", { when: dayLabel(tr, r?.requestedAt, locale) }, locale);
  const fraction = Number(r?.progress);
  if (r?.status === "ready") return { meta: `${_mediaKind(r)} · ${requested}`, tag: tag(tKey(NS, "requests.ready")) };
  if (r?.status === "downloading" && Number.isFinite(fraction) && r.progress !== null) return _downloading(tr, Math.max(0, Math.min(1, fraction)), locale);
  if (r?.status === "pending") return { meta: `${_mediaKind(r)} · ${tKey(NS, "requests.waiting")}`, tag: tag(tKey(NS, "requests.pending"), "warm") };
  if (r?.status === "declined") return { meta: `${_mediaKind(r)} · ${requested}`, tag: tag(tKey(NS, "requests.declined"), "warm") };
  if (r?.status === "failed") return { meta: `${_mediaKind(r)} · ${requested}`, tag: tag(tKey(NS, "requests.failed"), "warm") };
  return { meta: `${_mediaKind(r)} · ${tKey(NS, "requests.onItsWay")}`, tag: tag(tKey(NS, "requests.approved"), "plain") };
};

const _mediaCover = (context, r) => {
  const cover = safeUrl(r?.coverUrl || "");
  if (cover) return proxyImage(context, cover);
  return r?.itemId ? imageUrl({ id: r.itemId, kind: "p" }, 96) : "";
};

const _mediaRow = (context, tr, r, locale) => {
  const name = r.subtitle ? `${esc(r.title)} · ${esc(r.subtitle)}` : esc(r.title);
  return { at: Date.parse(r.requestedAt) || 0, html: _row({ name, src: _mediaCover(context, r), state: _mediaState(tr, r, locale) }) };
};

const _names = (session) => [session.requests ? "Seerr" : "", session.music ? "Lidarr" : "", ...(session.books ? session.bookApps : [])].filter(Boolean);

const _soft = (err) => {
  if (err instanceof SeedyAuthError) throw err;
  console.debug(`[${NS}] Seedy requests list failed: ${err?.message || err}`);
  return undefined;
};

const _viaSeedy = async ({ ctx, context, tr, locale }, session) => {
  const [titles, media] = await Promise.all([
    session.requests ? seedyMyRequests(ctx).catch(_soft) : null,
    session.music || session.books ? seedyMediaRequests(ctx).catch(_soft) : null,
  ]);
  if ([titles, media].filter((v) => v !== null).every((v) => v === undefined)) throw new Error("no request list answered");
  const rows = [
    ...(titles?.results || []).filter((r) => r?.title).map((r) => _titleRow(context, tr, r, locale)),
    ...(media?.results || []).filter((r) => r?.title && !GONE.has(r.status)).map((r) => _mediaRow(context, tr, r, locale)),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, ROWS)
    .map((r) => r.html);
  return { rows, source: tr("requests.via", { names: _names(session).join(" · ") }, locale) };
};

const _load = async (scope, session) => {
  if (session?.requests || session?.music || session?.books) {
    try {
      return await _viaSeedy(scope, session);
    } catch (err) {
      console.debug(`[${NS}] Seedy requests failed: ${err?.message || err}`);
      if (!hasSeerr()) throw err;
    }
  }
  return _viaSeerr(scope);
};

export const renderRequests = async (scope) => {
  const { rows, source } = await _load(scope, (await (scope.seedy || (async () => null))())?.session);
  const body = rows.length ? `<div class="tk-sd-rows">${rows.join("")}</div>` : `<p class="tk-m">${tKey(NS, "requests.empty")}</p>`;
  return widget({
    kind: "seedy-requests",
    label: tKey(NS, "requests.title"),
    body: `<h2 class="tk-h">${tKey(NS, "requests.title")}</h2>${body}`,
    src: footer([source], tKey(NS, "requests.all"), "/requests/my"),
  });
};
