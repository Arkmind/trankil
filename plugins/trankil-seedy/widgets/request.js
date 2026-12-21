import { esc, proxyImage, tKey, widget } from "../_kit/kit.js";
import { NS } from "../lib/ns.js";
import { normalize } from "../lib/library.js";
import { plural, span, yearOf } from "../lib/format.js";
import { mediaState, seerrHas4k, seerrSearch, seerrTitle, tmdbPoster } from "../lib/seerr.js";
import { seedyDetails, seedyOptions, seedySearch } from "../lib/seedy-api.js";
import { footer, frame, go } from "../lib/ui.js";
import { hasSeerr, normalizeId } from "../lib/config.js";
import { SeedyAuthError } from "../lib/seedy.js";

const CAST = 2;
const WAITING = new Set(["pending", "processing"]);
const SHOWN = new Set(["available", "partial", "pending", "processing"]);

const _year = (r) => yearOf(r?.releaseDate || r?.firstAirDate);

const _names = (r) => [r?.title, r?.originalTitle, r?.name, r?.originalName].filter(Boolean).map(normalize);

const _closest = (pool, yearOfItem, year) =>
  pool.find((r) => yearOfItem(r) === year) || pool.find((r) => yearOfItem(r) && Math.abs(yearOfItem(r) - year) <= 1) || null;

export const pickResult = (results, title, year) => {
  const want = normalize(title);
  const pool = (results || []).filter((r) => r?.id && (r.mediaType === "movie" || r.mediaType === "tv"));
  const exact = pool.filter((r) => _names(r).includes(want));
  return year ? _closest(exact, _year, year) : exact[0] || null;
};

const _seedyYear = (r) => Number(String(r?.year || "").slice(0, 4)) || _year(r);

export const pickSeedy = (results, title, year) => {
  const want = normalize(title);
  const exact = (results || []).filter((r) => Number(r?.tmdbId) > 0 && (r.mediaType === "movie" || r.mediaType === "tv") && normalize(r.title) === want);
  return year ? _closest(exact, _seedyYear, year) : exact[0] || null;
};

export const seedyState = (status) => (SHOWN.has(status) ? status : "none");

const _requestData = ({ mediaType, tmdbId }) =>
  `data-sd-request data-media-type="${mediaType === "tv" ? "tv" : "movie"}" data-tmdb-id="${Number(tmdbId)}" data-is4k="false" data-done="${tKey(NS, "request.requested")}" data-fail="${tKey(NS, "request.failed")}"`;

export const requestChip = (tr, { mediaType, tmdbId, state, name }, locale) =>
  WAITING.has(state)
    ? `<span class="tk-chip tk-sd-mini tk-sd-muted">${tKey(NS, "request.requested")}</span>`
    : `<button type="button" class="tk-chip tk-on tk-sd-mini" ${_requestData({ mediaType, tmdbId })} aria-label="${tr("request.titled", { title: name }, locale)}">${tKey(NS, "request.short")}</button>`;

const _fromSeerr = async (ctx, match, lang) => {
  const found = pickResult((await seerrSearch(ctx, match.title, lang))?.results, match.title, match.year);
  if (!found) return null;
  const mediaType = found.mediaType;
  const details = await seerrTitle(ctx, mediaType, found.id, lang).catch(() => found);
  const tv = mediaType === "tv";
  return {
    mediaType,
    tmdbId: Number(found.id),
    name: details?.title || details?.name || found.title || found.name || "",
    year: _year(details) || _year(found),
    runtime: tv ? 0 : Number(details?.runtime) || 0,
    seasons: tv ? Number(details?.numberOfSeasons) || 0 : 0,
    byline: tv ? details?.createdBy?.[0]?.name || details?.networks?.[0]?.name || "" : (details?.credits?.crew || []).find((c) => c?.job === "Director")?.name || "",
    cast: (details?.credits?.cast || []).slice(0, CAST).map((c) => c?.name).filter(Boolean),
    posterPath: details?.posterPath || found.posterPath,
    state: mediaState(details?.mediaInfo || found.mediaInfo),
    jellyfinId: normalizeId(details?.mediaInfo?.jellyfinMediaId),
    has4k: () => seerrHas4k(ctx, mediaType),
  };
};

const _fromSeedy = async (ctx, match) => {
  const found = pickSeedy((await seedySearch(ctx, match.title))?.results, match.title, match.year);
  if (!found) return null;
  const mediaType = found.mediaType;
  const details = await seedyDetails(ctx, mediaType, found.tmdbId).catch((err) => {
    if (err instanceof SeedyAuthError) throw err;
    return found;
  });
  const tv = mediaType === "tv";
  const crew = details?.crew || [];
  return {
    mediaType,
    tmdbId: Number(found.tmdbId),
    name: details?.title || found.title || "",
    year: _year(details) || _seedyYear(found),
    runtime: tv ? 0 : Number(details?.runtime) || 0,
    seasons: tv ? Number(details?.numberOfSeasons) || 0 : 0,
    byline: (tv ? crew.find((c) => c?.job === "Creator")?.name || details?.networks?.[0] : crew.find((c) => c?.job === "Director")?.name) || "",
    cast: (details?.cast || []).slice(0, CAST).map((c) => c?.name).filter(Boolean),
    posterPath: details?.posterPath || found.posterPath,
    state: seedyState(details?.status || found.status),
    jellyfinId: normalizeId(details?.jellyfinItemId || found.jellyfinItemId),
    has4k: async () => (await seedyOptions(ctx, mediaType))?.can4k === true,
  };
};

const _status = (title) => {
  if (title.state === "available" || title.state === "partial") {
    return { line: tKey(NS, "request.onServer"), action: title.jellyfinId ? go(`/details/${title.jellyfinId}`, tKey(NS, "openInSeedy"), "tk-btn") : "" };
  }
  if (title.state === "pending") return { line: tKey(NS, "request.pending"), action: "" };
  if (title.state === "processing") return { line: tKey(NS, "request.processing"), action: "" };
  return null;
};

const _title = async (ctx, match, lang, session) => {
  if (session?.canRequest) {
    try {
      return await _fromSeedy(ctx, match);
    } catch (err) {
      console.debug(`[${NS}] Seedy request lookup failed: ${err?.message || err}`);
      if (!hasSeerr()) return null;
    }
  }
  return hasSeerr() ? _fromSeerr(ctx, match, lang) : null;
};

export const renderRequest = async ({ ctx, context, tr, locale, auth, lang, match, seedy = async () => null }) => {
  if (!auth) return "";
  const title = await _title(ctx, match, lang, (await seedy())?.session);
  if (!title) return "";
  const { mediaType, tmdbId, name } = title;
  const runtime = mediaType === "tv" ? (title.seasons ? plural(tr, "seasons", title.seasons, {}, locale) : "") : title.runtime ? span(tr, title.runtime * 60, locale) : "";
  const meta = [title.year ? esc(title.year) : "", runtime, esc(title.byline)].filter(Boolean).join(" · ");
  const src = proxyImage(context, tmdbPoster(title.posterPath, "w342"));
  const status = _status(title);

  const blurb = status
    ? status.line
    : `${tKey(NS, "request.notOnServer")}${title.cast.length ? ` ${tr("request.with", { names: title.cast.join(", ") }, locale)}` : ""}`;

  let controls = "";
  if (status) {
    controls = status.action;
  } else {
    const has4k = await title.has4k().catch(() => false);
    const quality = has4k
      ? `<div class="tk-row tk-sd-quality"><span class="tk-m">${tKey(NS, "request.quality")}</span><button type="button" class="tk-chip tk-on" data-sd-quality="false" aria-pressed="true">1080p</button><button type="button" class="tk-chip" data-sd-quality="true" aria-pressed="false">4K</button></div>`
      : "";
    controls = `${quality}<button type="button" class="tk-btn" ${_requestData({ mediaType, tmdbId })}>${tr("request.titled", { title: name }, locale)}</button><p class="tk-m" data-sd-note>${tKey(NS, "request.note")}</p>`;
  }

  const body = `<div class="tk-row tk-sd-top">${frame("tk-po tk-sd-poster", { src, label: name })}<div class="tk-sd-col"><h2 class="tk-h">${esc(name)}</h2>${meta ? `<p class="tk-m">${meta}</p>` : ""}<p class="tk-m tk-sd-ink">${blurb}</p></div></div>${controls}`;

  return widget({
    kind: "seedy-request",
    label: tKey(NS, "request.label"),
    body,
    src: footer([tKey(NS, "request.source")], tKey(NS, "details"), `/request/${mediaType}/${tmdbId}`),
  });
};
