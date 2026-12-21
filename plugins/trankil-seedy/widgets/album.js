import { esc, tKey, widget } from "../_kit/kit.js";
import { NS } from "../lib/ns.js";
import { getItem, getItems } from "../lib/jellyfin.js";
import { clock, plural, seconds } from "../lib/format.js";
import { PLAY_ICON, footer, frame, go, primaryArt, seedyName } from "../lib/ui.js";
import { seedyMusicArtist } from "../lib/seedy-api.js";

const TRACKS = 3;

const _missing = async (ctx, seedy, album) => {
  const mbid = album?.ProviderIds?.MusicBrainzAlbumArtist || album?.ProviderIds?.MusicBrainzArtist;
  if (!mbid || !(await seedy())?.session?.music) return 0;
  const artist = await seedyMusicArtist(ctx, String(mbid).split("/")[0]).catch(() => null);
  return (artist?.releases || []).filter((r) => r?.type === "album" && r.status === "none" && !r.upcoming && !(r.secondary || []).length).length;
};

const _track = (t, i) =>
  `<div class="tk-row tk-sd-track"><span class="tk-m tk-sd-num">${esc(t.IndexNumber ?? i + 1)}</span><span class="tk-sd-grow">${esc(t.Name)}</span><span class="tk-m">${t.RunTimeTicks ? clock(seconds(t.RunTimeTicks)) : ""}</span></div>`;

export const renderAlbum = async ({ ctx, tr, locale, match, seedy = async () => null }) => {
  const album = await getItem(ctx, match.item.id, "ProductionYear,ChildCount,Genres,ProviderIds");
  if (!album?.Id) return "";
  const artist = album.AlbumArtists?.[0] || null;
  const [tracks, others, missing] = await Promise.all([
    getItems(ctx, { parentId: album.Id, includeItemTypes: "Audio", sortBy: "ParentIndexNumber,IndexNumber,SortName", enableImages: false }),
    artist?.Id
      ? getItems(ctx, { albumArtistIds: artist.Id, includeItemTypes: "MusicAlbum", recursive: true, limit: 0, enableTotalRecordCount: true, enableImages: false }).catch(() => null)
      : null,
    _missing(ctx, seedy, album).catch(() => 0),
  ]);
  const list = (tracks?.Items || []).filter((t) => t?.Name);
  const count = list.length || Number(album.ChildCount) || 0;
  const meta = [esc(album.AlbumArtist || artist?.Name || ""), album.ProductionYear ? esc(album.ProductionYear) : "", count ? plural(tr, "album.tracks", count, {}, locale) : ""]
    .filter(Boolean)
    .join(" · ");
  const buttons = [go(`/play/${album.Id}`, `${PLAY_ICON}${tKey(NS, "play")}`, "tk-btn tk-sd-short"), go(`/details/${album.Id}`, tKey(NS, "album.open"), "tk-chip tk-sd-short")]
    .filter(Boolean)
    .join("");
  const total = Number(others?.TotalRecordCount) || 0;
  const credit = missing
    ? plural(tr, "album.missing", missing, {}, locale)
    : artist && total > 1
      ? plural(tr, "album.byArtist", total, { artist: artist.Name }, locale)
      : "";

  const body = `<div class="tk-row tk-sd-mid">${frame("tk-tile tk-sd-cover", { art: primaryArt(album), width: 240, label: album.Name })}<div class="tk-sd-col"><h2 class="tk-h">${esc(album.Name)}</h2><p class="tk-m">${meta}</p>${buttons ? `<div class="tk-row tk-sd-buttons">${buttons}</div>` : ""}</div></div>
${list.length ? `<div class="tk-sd-tracks">${list.slice(0, TRACKS).map(_track).join("")}</div>` : ""}`;

  return widget({
    kind: "seedy-album",
    label: tKey(NS, "album.label"),
    body,
    src: footer([credit ? tKey(NS, "brand") : seedyName(tr, locale), credit], artist?.Id ? tKey(NS, "album.artist") : "", artist?.Id ? `/details/${artist.Id}` : ""),
  });
};
