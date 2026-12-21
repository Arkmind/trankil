import { esc, link } from "../_kit/kit.js";
import { config, normalizeId, seedyHost, seedyLink } from "./config.js";

export const IMAGE_KINDS = Object.freeze({ p: "Primary", b: "Backdrop", t: "Thumb" });
export const IMAGE_WIDTHS = Object.freeze([96, 160, 240, 320, 480, 640, 960]);
const TAG_PATTERN = /^[0-9a-f]{32}$/i;

export const PLAY_ICON = '<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z" fill="currentColor"/></svg>';
export const BOOKMARK_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';

const _art = (id, kind, tag) => (id && tag ? { id, kind, tag } : null);

export const primaryArt = (item) =>
  _art(item?.Id, "p", item?.ImageTags?.Primary) ||
  _art(item?.SeriesId, "p", item?.SeriesPrimaryImageTag) ||
  _art(item?.AlbumId, "p", item?.AlbumPrimaryImageTag);

export const wideArt = (item, { still = false } = {}) =>
  (still && item?.Type === "Episode" ? _art(item.Id, "p", item?.ImageTags?.Primary) : null) ||
  _art(item?.Id, "t", item?.ImageTags?.Thumb) ||
  _art(item?.ParentThumbItemId, "t", item?.ParentThumbImageTag) ||
  _art(item?.SeriesId, "t", item?.SeriesThumbImageTag) ||
  _art(item?.Id, "b", item?.BackdropImageTags?.[0]) ||
  _art(item?.ParentBackdropItemId, "b", item?.ParentBackdropImageTags?.[0]) ||
  (item?.Type === "Episode" ? _art(item.Id, "p", item?.ImageTags?.Primary) : null);

export const imageUrl = (art, width) => {
  const id = normalizeId(art?.id);
  if (!id || !IMAGE_KINDS[art?.kind]) return "";
  const w = IMAGE_WIDTHS.find((n) => n >= width) || IMAGE_WIDTHS[IMAGE_WIDTHS.length - 1];
  const tag = String(art.tag || "");
  return `${config().apiBase}/img?id=${id}&k=${art.kind}&w=${w}${TAG_PATTERN.test(tag) ? `&v=${tag.toLowerCase()}` : ""}`;
};

export const frame = (cls, { art = null, src = "", width = 320, label = "", extra = "" } = {}) => {
  const url = src || (art ? imageUrl(art, width) : "");
  const img = url ? `<img src="${esc(url)}" alt="" loading="lazy" decoding="async">` : "";
  const text = !url && label ? `<span class="tk-sd-art-name">${esc(label)}</span>` : "";
  return `<div class="${cls}">${img}${text}${extra}</div>`;
};

export const bar = (fraction, cls = "") => {
  const pct = Math.max(0, Math.min(100, Math.round((Number(fraction) || 0) * 100)));
  return `<div class="tk-bar${cls ? ` ${cls}` : ""}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width: ${pct}%"></span></div>`;
};

export const go = (path, label, cls = "") => (seedyLink(path) ? link(seedyLink(path), label, cls) : "");

export const goRow = (path, inner, cls) => {
  const href = seedyLink(path);
  return href
    ? `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>`
    : `<div class="${cls}">${inner}</div>`;
};

export const footer = (parts, action = "", path = "") => {
  const right = action && path && seedyLink(path) ? link(seedyLink(path), action) : "";
  return `<div class="tk-src"><span>${parts.filter(Boolean).join(" · ")}</span>${right}</div>`;
};

export const seedyName = (tr, locale) => [tr("brand", {}, locale), esc(seedyHost())].filter(Boolean).join(" · ");

const TONES = { warm: "tk-warm", plain: "tk-sd-plain" };

export const tag = (label, tone = "") => `<span class="tk-tag${TONES[tone] ? ` ${TONES[tone]}` : ""}">${label}</span>`;
