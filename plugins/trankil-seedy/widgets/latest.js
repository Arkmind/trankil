import { esc, tKey, widget } from "../_kit/kit.js";
import { NS } from "../lib/ns.js";
import { getLatest } from "../lib/jellyfin.js";
import { list, plural } from "../lib/format.js";
import { footer, frame, goRow, wideArt } from "../lib/ui.js";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const TILES = 3;
const VIDEO = new Set(["Movie", "Series", "Season", "Episode", "Video"]);
const MUSIC = new Set(["MusicAlbum", "Audio", "MusicArtist"]);
const BOOKS = new Set(["Book", "AudioBook"]);

const _season = (item) => (item.Type === "Season" ? item.IndexNumber : item.Type === "Episode" ? item.ParentIndexNumber : null);

const _name = (item) => (item.Type === "Season" || item.Type === "Episode" ? item.SeriesName || item.Name : item.Name);

const _tile = (tr, item, locale) => {
  const season = _season(item);
  const badge = season != null ? tr("latest.seasonTag", { n: season }, locale) : tKey(NS, "latest.new");
  const name = _name(item);
  const caption = season != null ? tr("latest.seasonCaption", { name, n: season }, locale) : esc(name);
  const id = item.Type === "Episode" && item.SeriesId ? item.SeriesId : item.Id;
  return goRow(
    `/details/${id}`,
    `${frame("tk-th", { art: wideArt(item), width: 320, label: name, extra: `<span class="tk-tag tk-sd-badge">${badge}</span>` })}<div class="tk-sd-cap">${caption}</div>`,
    "tk-sd-tile",
  );
};

export const renderLatest = async ({ ctx, tr, locale, now }) => {
  const items = ((await getLatest(ctx, 24)) || []).filter((i) => i?.Id);
  if (!items.length) return "";
  const since = now.getTime() - WEEK_MS;
  const fresh = items.filter((i) => Date.parse(i.DateCreated) >= since);
  const pool = fresh.length ? fresh : items;
  const video = pool.filter((i) => VIDEO.has(i.Type)).slice(0, TILES);
  const music = pool.filter((i) => MUSIC.has(i.Type)).length;
  const books = pool.filter((i) => BOOKS.has(i.Type)).length;
  const otherKinds = [music ? tKey(NS, "latest.music") : "", books ? tKey(NS, "latest.books") : ""].filter(Boolean);
  const more = music + books ? plural(tr, "latest.more", music + books, { kinds: list(otherKinds, locale) }, locale) : "";
  const tiles = video.length ? video : pool.slice(0, TILES);

  const heading = fresh.length ? tKey(NS, "latest.week") : tKey(NS, "latest.recent");
  return widget({
    kind: "seedy-latest",
    label: tKey(NS, "latest.label"),
    body: `<div class="tk-row tk-sd-split"><h2 class="tk-h">${heading}</h2>${fresh.length ? `<span class="tk-m">${plural(tr, "latest.count", fresh.length, {}, locale)}</span>` : ""}</div><div class="tk-sd-grid tk-sd-grid3">${tiles.map((i) => _tile(tr, i, locale)).join("")}</div>`,
    src: footer([tKey(NS, "brand"), video.length ? more : ""], tKey(NS, "latest.all"), "/"),
  });
};
