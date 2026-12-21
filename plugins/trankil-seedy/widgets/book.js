import { esc, tKey, widget } from "../_kit/kit.js";
import { NS } from "../lib/ns.js";
import { getItem } from "../lib/jellyfin.js";
import { titleEntries } from "../lib/library.js";
import { list, progress, seconds } from "../lib/format.js";
import { bar, footer, frame, go, primaryArt, seedyName } from "../lib/ui.js";
import { seedyAudiobook, seedyReading } from "../lib/seedy-api.js";

const BOOK_FIELDS = "People,Path,Chapters,ProductionYear,Genres";
const EBOOK_FORMATS = { epub: "EPUB", pdf: "PDF", cbz: "CBZ", cbr: "CBR", mobi: "MOBI", azw3: "AZW3" };

const _author = (item) => {
  const people = item?.People || [];
  const authors = people.filter((p) => p?.Type === "Author");
  const pool = authors.length ? authors : people.filter((p) => p?.Type === "Writer");
  if (pool.length) return pool.map((p) => p.Name).filter(Boolean);
  if (item?.AlbumArtist) return [item.AlbumArtist];
  return (item?.Artists || []).filter(Boolean);
};

const _format = (item) => {
  const path = String(item?.Path || item?.MediaSources?.[0]?.Path || "");
  const ext = (/\.([a-z0-9]+)$/i.exec(path)?.[1] || String(item?.Container || "")).toLowerCase();
  return EBOOK_FORMATS[ext] || "";
};

const _chapter = (item, position) => {
  const chapters = (item?.Chapters || []).filter((c) => Number.isFinite(Number(c?.StartPositionTicks)));
  if (chapters.length < 2) return 0;
  let index = 0;
  chapters.forEach((c, i) => {
    if (seconds(c.StartPositionTicks) <= position) index = i;
  });
  return index + 1;
};

const _place = (ebook, audio) => {
  const listened = audio ? progress(audio) : null;
  if (listened) return { fraction: listened.fraction, chapter: _chapter(audio, listened.position) };
  const pct = Number(ebook?.UserData?.PlayedPercentage ?? audio?.UserData?.PlayedPercentage);
  if (Number.isFinite(pct) && pct > 0 && pct < 100) return { fraction: pct / 100, chapter: 0 };
  return null;
};

const _when = (iso) => {
  const at = Date.parse(iso || "");
  return Number.isFinite(at) ? at : 0;
};

const _readPlace = (reading) => {
  const pct = Number(reading?.Percent);
  if (!reading || reading.Finished === true || !Number.isFinite(pct) || pct <= 0 || pct >= 100) return null;
  const chapter = Number(reading.ChapterIndex);
  return { fraction: pct / 100, chapter: Number.isInteger(chapter) && chapter > 0 ? chapter : 0, at: _when(reading.UpdatedAt) };
};

const _listenPlace = (book) => {
  const listened = book && !book.UserData?.Played ? progress(book) : null;
  return listened ? { fraction: listened.fraction, chapter: _chapter(book, listened.position), at: _when(book.UserData?.LastPlayedDate) } : null;
};

const _seedyState = async (ctx, ebook, audio) => {
  const [reading, grouped] = await Promise.all([
    ebook?.Id ? seedyReading(ctx, ebook.Id).catch(() => undefined) : null,
    audio?.Id ? seedyAudiobook(ctx, audio.Id).catch(() => undefined) : null,
  ]);
  if (reading === undefined && grouped === undefined) return null;
  const book = grouped?.Item?.UserData ? grouped.Item : audio;
  const places = [_readPlace(reading), _listenPlace(book)].filter(Boolean).sort((a, b) => b.at - a.at);
  const finished = ebook?.Id ? reading?.Finished === true || Boolean(ebook.UserData?.Played) : Boolean(book?.UserData?.Played);
  return { place: finished ? null : places[0] || null, finished };
};

export const renderBook = async ({ ctx, tr, locale, match, seedy = async () => null }) => {
  const siblings = titleEntries(match.item.name, ["Book", "AudioBook"]);
  const ebookEntry = siblings.find((e) => e.type === "Book") || (match.item.type === "Book" ? match.item : null);
  const audioEntry = siblings.find((e) => e.type === "AudioBook") || (match.item.type === "AudioBook" ? match.item : null);
  const [ebook, audio] = await Promise.all([
    ebookEntry ? getItem(ctx, ebookEntry.id, BOOK_FIELDS).catch(() => null) : null,
    audioEntry ? getItem(ctx, audioEntry.id, BOOK_FIELDS).catch(() => null) : null,
  ]);
  const main = ebook?.Id ? ebook : audio;
  if (!main?.Id) return "";

  const formats = [ebook?.Id ? esc(_format(ebook) || "") || tKey(NS, "book.ebook") : "", audio?.Id ? tKey(NS, "book.audiobook") : ""].filter(Boolean);
  const authors = _author(main);
  const meta = [esc(list(authors, locale)), formats.length ? list(formats, locale) : ""].filter(Boolean).join(" · ");
  const fromSeedy = (await seedy())?.session ? await _seedyState(ctx, ebook?.Id ? ebook : null, audio?.Id ? audio : null) : null;
  const finished = fromSeedy ? fromSeedy.finished : Boolean(main.UserData?.Played);
  const place = finished ? null : fromSeedy ? fromSeedy.place : _place(ebook, audio);
  const placeBlock = place
    ? `<div><div class="tk-row tk-sd-split tk-sd-small"><span>${place.chapter ? tr("book.chapter", { n: place.chapter }, locale) : tKey(NS, "book.inProgress")}</span><span class="tk-m">${Math.round(place.fraction * 100)}%</span></div>${bar(place.fraction, "tk-sd-gap")}</div>`
    : finished
      ? `<p class="tk-m">${tKey(NS, "book.finished")}</p>`
      : "";

  const read = ebook?.Id ? go(`/read/${ebook.Id}`, place ? tKey(NS, "book.continue") : tKey(NS, "book.read"), "tk-btn tk-sd-grow") : "";
  const listen = audio?.Id ? go(`/play/${audio.Id}`, tKey(NS, "book.listen"), ebook?.Id ? "tk-chip tk-sd-tall" : "tk-btn tk-sd-grow") : "";
  const actions = [read, listen].filter(Boolean).join("");

  const body = `<div class="tk-row tk-sd-top">${frame("tk-po tk-sd-book", { art: primaryArt(main), width: 240, label: main.Name })}<div class="tk-sd-col"><h2 class="tk-h">${esc(main.Name)}</h2>${meta ? `<p class="tk-m">${meta}</p>` : ""}${placeBlock}</div></div>
${actions ? `<div class="tk-row tk-sd-actions">${actions}</div>` : ""}`;

  return widget({
    kind: "seedy-book",
    label: tKey(NS, "book.label"),
    body,
    src: footer([seedyName(tr, locale)], tKey(NS, "book.details"), `/details/${main.Id}`),
  });
};
