import { esc, tKey, widget } from "../_kit/kit.js";
import { NS } from "../lib/ns.js";
import { getEpisodes, getItem, getNextUp } from "../lib/jellyfin.js";
import { progress, seconds, span } from "../lib/format.js";
import { PLAY_ICON, footer, frame, go, seedyName, tag, wideArt } from "../lib/ui.js";

const FOLLOWING = 2;

const PLAY_DISC =
  '<span class="tk-sd-disc" aria-hidden="true"><span><svg width="18" height="18" viewBox="0 0 24 24"><path d="M7 4v16l13-8z" fill="currentColor"/></svg></span></span>';

const _caughtUp = (tr, series, locale) =>
  widget({
    kind: "seedy-next",
    label: tKey(NS, "next.label"),
    body: `<div class="tk-row tk-sd-split"><div><h2 class="tk-h">${esc(series.Name)}</h2><p class="tk-m">${tKey(NS, "next.caughtUp")}</p></div>${tag(tKey(NS, "next.done"))}</div>`,
    src: footer([seedyName(tr, locale)], tKey(NS, "next.all"), `/details/${series.Id}`),
  });

export const renderNext = async ({ ctx, tr, locale, match }) => {
  const seriesId = match.item.id;
  const next = (await getNextUp(ctx, seriesId))?.Items?.[0];
  if (!next?.Id) {
    const series = await getItem(ctx, seriesId, "ChildCount");
    return series?.Id ? _caughtUp(tr, series, locale) : "";
  }
  const season = next.SeasonId ? (await getEpisodes(ctx, seriesId, next.SeasonId).catch(() => null))?.Items || [] : [];
  const episodes = season.filter((e) => e?.Id && e.LocationType !== "Virtual");
  const watched = episodes.filter((e) => e.UserData?.Played).length;
  const at = episodes.findIndex((e) => e.Id === next.Id);
  const following = at === -1 ? [] : episodes.slice(at + 1, at + 1 + FOLLOWING);
  const code = tr("episodeCode", { s: next.ParentIndexNumber ?? "?", e: next.IndexNumber ?? "?" }, locale);
  const seasonName = next.ParentIndexNumber != null ? tr("next.season", { name: next.SeriesName || "", n: next.ParentIndexNumber }, locale) : esc(next.SeriesName || "");
  const resumed = progress(next);

  const rows = following
    .map((e) => `<div class="tk-panel tk-row tk-sd-split"><span>${tr("next.episode", { n: e.IndexNumber ?? "" }, locale)}</span><span class="tk-m">${e.RunTimeTicks ? span(tr, seconds(e.RunTimeTicks), locale) : ""}</span></div>`)
    .join("");

  const label = resumed ? tr("next.resume", { n: next.IndexNumber ?? "" }, locale) : tr("next.play", { n: next.IndexNumber ?? "" }, locale);
  const body = `${frame("tk-th tk-sd-hero tk-sd-next-art", { art: wideArt(next, { still: true }), width: 960, extra: `<span class="tk-sd-code">${code}</span>${PLAY_DISC}` })}
<div class="tk-row tk-sd-split"><div><h2 class="tk-h">${seasonName}</h2>${episodes.length ? `<p class="tk-m">${tr("next.watched", { n: watched, total: episodes.length }, locale)}</p>` : ""}</div>${tag(tKey(NS, "next.upNext"), "warm")}</div>
${rows ? `<div class="tk-sd-stack">${rows}</div>` : ""}
${go(`/play/${next.Id}`, `${PLAY_ICON}${label}`, "tk-btn")}`;

  return widget({
    kind: "seedy-next",
    label: tKey(NS, "next.label"),
    body,
    src: footer([seedyName(tr, locale)], tKey(NS, "next.all"), `/details/${seriesId}${next.SeasonId ? `?season=${next.SeasonId}` : ""}`),
  });
};
