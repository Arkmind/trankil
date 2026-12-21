import { esc, proxyImage, tKey, widget } from "../_kit/kit.js";
import { NS } from "../lib/ns.js";
import { CARD_FIELDS, getItems } from "../lib/jellyfin.js";
import { hasSeerr } from "../lib/config.js";
import { monthLabel, plural, progress, yearOf } from "../lib/format.js";
import { mediaState, seerrTitle, seerrWatchlist, tmdbPoster } from "../lib/seerr.js";
import { footer, frame, seedyName, tag, wideArt } from "../lib/ui.js";

const ROWS = 5;
const SEERR_MAX = 8;

const _libraryRow = (tr, item, locale) => {
  const meta = progress(item)
    ? tKey(NS, "watchlist.inProgress")
    : item.Type === "Series"
      ? `${tKey(NS, "kinds.series")}${item.ChildCount ? ` · ${plural(tr, "seasons", item.ChildCount, {}, locale)}` : ""}`
      : `${tKey(NS, "kinds.movie")}${item.ProductionYear ? ` · ${esc(item.ProductionYear)}` : ""}`;
  return { key: String(item.ProviderIds?.Tmdb || item.Id), name: item.Name, art: wideArt(item), meta, tag: tag(tKey(NS, "watchlist.onServer")) };
};

const _seerrRow = async (ctx, context, tr, entry, lang, locale, now) => {
  const mediaType = entry?.mediaType === "tv" ? "tv" : "movie";
  const tmdbId = Number(entry?.tmdbId);
  if (!tmdbId) return null;
  const details = await seerrTitle(ctx, mediaType, tmdbId, lang).catch(() => null);
  const name = details?.title || details?.name || entry.title || "";
  if (!name) return null;
  const state = mediaState(details?.mediaInfo);
  const release = details?.releaseDate || details?.firstAirDate || "";
  const kind = mediaType === "tv" ? tKey(NS, "kinds.series") : tKey(NS, "kinds.movie");
  const src = proxyImage(context, tmdbPoster(details?.backdropPath, "w300"));
  const base = { key: String(tmdbId), name, src };
  if (state === "available" || state === "partial") return { ...base, meta: kind, tag: tag(tKey(NS, "watchlist.onServer")) };
  if (state === "pending" || state === "processing") return { ...base, meta: kind, tag: tag(tKey(NS, "watchlist.requested"), "warm") };
  const at = Date.parse(release);
  if (Number.isFinite(at) && at > now) {
    const sameYear = yearOf(release) === new Date(now).getFullYear() || at - now < 300 * 24 * 3600 * 1000;
    const when = sameYear ? tr("watchlist.outIn", { month: monthLabel(release, locale) }, locale) : tr("watchlist.outYear", { year: yearOf(release) }, locale);
    return { ...base, meta: when, tag: tag(tKey(NS, "watchlist.upcoming"), "plain") };
  }
  return { ...base, meta: `${kind} · ${tKey(NS, "watchlist.notOnServer")}`, tag: "" };
};

const _row = (r) =>
  `<div class="tk-row">${frame("tk-th tk-sd-wl", { art: r.art, src: r.src, width: 160 })}<div class="tk-sd-grow"><div class="tk-sd-name">${esc(r.name)}</div><div class="tk-m">${r.meta}</div></div>${r.tag}</div>`;

export const renderWatchlist = async ({ ctx, context, tr, locale, lang, now }) => {
  const [favorites, seerr] = await Promise.all([
    getItems(ctx, { isFavorite: true, recursive: true, includeItemTypes: ["Movie", "Series"], sortBy: "DatePlayed,DateCreated", sortOrder: "Descending", limit: 20, fields: CARD_FIELDS, enableUserData: true }),
    hasSeerr() ? seerrWatchlist(ctx).catch(() => null) : null,
  ]);
  const rows = (favorites?.Items || []).filter((i) => i?.Id).map((i) => _libraryRow(tr, i, locale));
  const seen = new Set(rows.map((r) => r.key));
  const extra = (seerr?.results || []).filter((e) => e?.tmdbId && !seen.has(String(e.tmdbId))).slice(0, SEERR_MAX);
  const fromSeerr = (await Promise.all(extra.map((e) => _seerrRow(ctx, context, tr, e, lang, locale, now.getTime())))).filter(Boolean);
  const all = [...rows, ...fromSeerr];
  const body = all.length ? `<div class="tk-sd-rows tk-sd-rows-s">${all.slice(0, ROWS).map(_row).join("")}</div>` : `<p class="tk-m">${tKey(NS, "watchlist.empty")}</p>`;
  return widget({
    kind: "seedy-watchlist",
    label: tKey(NS, "watchlist.title"),
    body: `<div class="tk-row tk-sd-split"><h2 class="tk-h">${tKey(NS, "watchlist.title")}</h2>${all.length ? `<span class="tk-m">${plural(tr, "watchlist.count", all.length, {}, locale)}</span>` : ""}</div>${body}`,
    src: footer([seedyName(tr, locale)], tKey(NS, "watchlist.open"), "/favorites"),
  });
};
