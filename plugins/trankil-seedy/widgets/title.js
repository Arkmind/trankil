import { chip, esc, tKey, widget } from "../_kit/kit.js";
import { NS } from "../lib/ns.js";
import { getItem, getNextUp } from "../lib/jellyfin.js";
import { audioLabel, clock, lang, plural, progress, seconds, span, videoLabel } from "../lib/format.js";
import { BOOKMARK_ICON, PLAY_ICON, bar, footer, frame, go, seedyName, wideArt } from "../lib/ui.js";

const MAX_SUBS = 2;

const _streams = (item) => item?.MediaSources?.[0]?.MediaStreams || item?.MediaStreams || [];

const _chips = (tr, item, locale) => {
  const streams = _streams(item);
  const video = streams.find((s) => s.Type === "Video");
  const audio = streams.find((s) => s.Type === "Audio" && s.IsDefault) || streams.find((s) => s.Type === "Audio");
  const subs = [...new Set(streams.filter((s) => s.Type === "Subtitle").map((s) => lang(s.Language)).filter(Boolean))].slice(0, MAX_SUBS);
  const labels = [esc(videoLabel(video)), esc(audioLabel(audio)), ...subs.map((code) => tr("chips.subs", { lang: code }, locale))].filter(Boolean);
  return labels.length ? `<div class="tk-wrap">${labels.map((l) => chip(l, { button: false })).join("")}</div>` : "";
};

const _favorite = (item, auth) => {
  if (!auth) return "";
  const on = Boolean(item?.UserData?.IsFavorite);
  return `<button type="button" class="tk-chip tk-sd-tall tk-sd-square${on ? " tk-on" : ""}" data-sd-fav data-id="${esc(item.Id)}" aria-pressed="${on}" aria-label="${on ? tKey(NS, "watchlist.remove") : tKey(NS, "watchlist.add")}" data-label-on="${tKey(NS, "watchlist.remove")}" data-label-off="${tKey(NS, "watchlist.add")}">${BOOKMARK_ICON}</button>`;
};

const _meta = (tr, item, locale) => {
  const parts = [];
  if (item.ProductionYear) parts.push(esc(item.ProductionYear));
  if (item.Type === "Series" && item.ChildCount) parts.push(plural(tr, "seasons", item.ChildCount, {}, locale));
  else if (item.RunTimeTicks) parts.push(span(tr, seconds(item.RunTimeTicks), locale));
  if (item.Genres?.[0]) parts.push(esc(item.Genres[0]));
  parts.push(tr("onServer", {}, locale));
  return parts.join(" · ");
};

const _episodeLabel = (tr, ep, locale) =>
  ep?.ParentIndexNumber != null && ep?.IndexNumber != null ? tr("episodeCode", { s: ep.ParentIndexNumber, e: ep.IndexNumber }, locale) : esc(ep?.Name || "");

export const renderTitle = async ({ ctx, tr, locale, auth, match }) => {
  const item = await getItem(ctx, match.item.id);
  if (!item?.Id) return "";
  const target = item.Type === "Series" ? (await getNextUp(ctx, item.Id).catch(() => null))?.Items?.[0] || null : item;
  const state = target ? progress(target) : null;
  const code = target && target !== item ? _episodeLabel(tr, target, locale) : "";

  const progressBlock = state
    ? `<div><div class="tk-row tk-sd-split tk-sd-small"><span>${code ? `${code} · ` : ""}${tr("pausedAt", { time: clock(state.position) }, locale)}</span><span class="tk-m">${tr("left", { time: span(tr, state.left, locale) }, locale)}</span></div>${bar(state.fraction, "tk-sd-gap")}</div>`
    : code
      ? `<p class="tk-sd-small">${tr("upNextCode", { code }, locale)}</p>`
      : "";

  const playLabel = state ? tKey(NS, "resume") : code ? tr("playCode", { code }, locale) : tKey(NS, "play");
  const playId = target?.Id || item.Id;
  const play = go(`/play/${playId}`, `${PLAY_ICON}${playLabel}`, "tk-btn tk-sd-grow");
  const restart = state ? go(`/play/${playId}?restart=1`, tKey(NS, "startOver"), "tk-chip tk-sd-tall") : "";
  const actions = [play, restart, _favorite(item, auth)].filter(Boolean).join("");

  const body = `${frame("tk-th tk-sd-hero", { art: wideArt(item), width: 960, label: item.Name })}
<div><h2 class="tk-h">${esc(item.Name)}</h2><p class="tk-m tk-sd-sub">${_meta(tr, item, locale)}</p></div>
${progressBlock}
${actions ? `<div class="tk-row tk-sd-actions">${actions}</div>` : ""}
${item.Type === "Movie" ? _chips(tr, item, locale) : ""}`;

  return widget({
    kind: "seedy-title",
    label: tKey(NS, "labels.title"),
    body,
    src: footer([seedyName(tr, locale)], tKey(NS, "openInSeedy"), `/details/${item.Id}`),
  });
};
