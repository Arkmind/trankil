import { esc, proxyImage, tKey, widget } from "../_kit/kit.js";
import { NS } from "../lib/ns.js";
import { CARD_FIELDS, getItems, jf } from "../lib/jellyfin.js";
import { config, hasSeerr } from "../lib/config.js";
import { canRequestTitles } from "../lib/seedy.js";
import { normalize } from "../lib/library.js";
import { mediaState, seerrCredits, seerrSearch, tmdbPoster } from "../lib/seerr.js";
import { footer, frame, goRow, primaryArt, wideArt } from "../lib/ui.js";
import { plural } from "../lib/format.js";
import { requestChip, seedyState } from "./request.js";
import { seedySearch } from "../lib/seedy-api.js";

const LIBRARY_MAX = 6;
const MISSING_MAX = 4;
const TYPES = ["Movie", "Series", "MusicAlbum", "Book", "AudioBook"];
const WIDE = new Set(["Movie", "Series"]);

const _caption = (tr, item, locale) => {
  if (item.Type === "Series" && item.ChildCount) return `${esc(item.Name)} · ${plural(tr, "seasons", item.ChildCount, {}, locale)}`;
  if (item.Type === "MusicAlbum" && item.AlbumArtist) return `${esc(item.Name)} · ${esc(item.AlbumArtist)}`;
  return esc(item.Name);
};

const _library = async (ctx, term) => {
  const [found, people] = await Promise.all([
    getItems(ctx, { searchTerm: term, recursive: true, includeItemTypes: TYPES, limit: 12, fields: CARD_FIELDS }),
    jf(ctx, "/Persons", { userId: config().userId, searchTerm: term, limit: 3, enableImages: false }).catch(() => ({ Items: [] })),
  ]);
  const ids = (people?.Items || []).map((p) => p?.Id).filter(Boolean);
  const credited = ids.length
    ? (await getItems(ctx, { personIds: ids, recursive: true, includeItemTypes: ["Movie", "Series"], limit: 12, fields: CARD_FIELDS, sortBy: "ProductionYear", sortOrder: "Descending" }).catch(() => null))?.Items || []
    : [];
  const want = normalize(term);
  const seen = new Set();
  const all = [...(found?.Items || []), ...credited].filter((i) => i?.Id && !seen.has(i.Id) && seen.add(i.Id));
  return [...all.filter((i) => normalize(i.Name) === want), ...all.filter((i) => normalize(i.Name) !== want)];
};

const _tmdbIds = (items) => new Set(items.map((i) => String(i?.ProviderIds?.Tmdb || "")).filter(Boolean));

const _fromSeerr = async (ctx, term, lang) => {
  const data = await seerrSearch(ctx, term, lang);
  const results = data?.results || [];
  const person = results.find((r) => r?.mediaType === "person" && normalize(r.name) === normalize(term));
  let pool = results.filter((r) => r?.mediaType === "movie" || r?.mediaType === "tv");
  if (person?.id) {
    const credits = await seerrCredits(ctx, person.id, lang).catch(() => null);
    pool = [...(credits?.cast || [])]
      .filter((r) => r?.mediaType === "movie" || r?.mediaType === "tv")
      .sort((a, b) => (Number(b.popularity) || 0) - (Number(a.popularity) || 0));
  }
  return pool.map((r) => ({ id: Number(r.id), mediaType: r.mediaType, name: r.title || r.name || "", posterPath: r.posterPath, state: mediaState(r.mediaInfo) }));
};

const _fromSeedy = async (ctx, term) =>
  ((await seedySearch(ctx, term))?.results || [])
    .filter((r) => r?.mediaType === "movie" || r?.mediaType === "tv")
    .map((r) => ({ id: Number(r.tmdbId), mediaType: r.mediaType, name: r.title || "", posterPath: r.posterPath, state: seedyState(r.status) }));

const _missing = async (ctx, term, lang, owned, session) => {
  const pool = hasSeerr() ? await _fromSeerr(ctx, term, lang) : session?.canRequest ? await _fromSeedy(ctx, term) : [];
  const seen = new Set();
  return pool
    .filter((r) => r.id > 0 && !owned.has(String(r.id)) && !seen.has(r.id) && seen.add(r.id))
    .filter((r) => !["available", "partial"].includes(r.state))
    .slice(0, MISSING_MAX);
};

const _libraryTile = (tr, item, locale) => {
  const art = WIDE.has(item.Type) ? wideArt(item) : primaryArt(item);
  return goRow(`/details/${item.Id}`, `${frame("tk-th", { art, width: 320, label: item.Name })}<div class="tk-sd-cap">${_caption(tr, item, locale)}</div>`, "tk-sd-tile");
};

const _missingTile = (context, tr, r, locale) => {
  const src = proxyImage(context, tmdbPoster(r.posterPath, "w185"));
  return `<div class="tk-sd-tile">${frame("tk-po", { src, label: r.name })}${requestChip(tr, { mediaType: r.mediaType, tmdbId: r.id, state: r.state, name: r.name }, locale)}</div>`;
};

export const renderSearch = async ({ ctx, context, tr, locale, auth, lang, term, seedy = async () => null }) => {
  const items = await _library(ctx, term);
  const shown = items.slice(0, LIBRARY_MAX);
  const session = auth ? (await seedy())?.session : null;
  const missing = auth && canRequestTitles(session) ? await _missing(ctx, term, lang, _tmdbIds(items), session).catch(() => []) : [];

  const library = shown.length
    ? `<p class="tk-lab">${tr("search.onServer", { count: items.length }, locale)}</p><div class="tk-sd-grid tk-sd-grid3">${shown.map((i) => _libraryTile(tr, i, locale)).join("")}</div>`
    : `<p class="tk-m">${tr("search.none", { term }, locale)}</p>`;
  const notHere = missing.length
    ? `<p class="tk-lab">${tKey(NS, "search.notOnServer")}</p><div class="tk-sd-grid tk-sd-grid4">${missing.map((r) => _missingTile(context, tr, r, locale)).join("")}</div>`
    : "";

  return widget({
    kind: "seedy-search",
    label: tKey(NS, "search.title"),
    body: `<h2 class="tk-h">${tKey(NS, "search.title")}</h2>${library}${notHere}`,
    src: footer([`${tKey(NS, "brand")} · ${tKey(NS, "search.hintBefore")} <b class="tk-sd-bang">!sd</b> ${tKey(NS, "search.hintAfter")}`], tKey(NS, "openInSeedy"), `/search?q=${encodeURIComponent(term)}`),
  });
};
