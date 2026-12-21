import { esc, tKey, widget } from "../_kit/kit.js";
import { NS } from "../lib/ns.js";
import { resumeItems } from "../lib/resume.js";
import { progress, span } from "../lib/format.js";
import { bar, footer, frame, goRow, wideArt } from "../lib/ui.js";

const ROWS = 3;

const _meta = (tr, item, state, locale) => {
  const parts = [];
  if (item.Type === "Episode" && item.ParentIndexNumber != null && item.IndexNumber != null) {
    parts.push(tr("episodeCode", { s: item.ParentIndexNumber, e: item.IndexNumber }, locale));
  }
  if (state) parts.push(tr("left", { time: span(tr, state.left, locale) }, locale));
  return parts.join(" · ");
};

const _row = (tr, item, locale) => {
  const state = progress(item);
  const name = item.Type === "Episode" && item.SeriesName ? item.SeriesName : item.Name;
  const inner = `${frame("tk-th tk-sd-thumb", { art: wideArt(item), width: 240, label: name })}<div class="tk-sd-grow"><div class="tk-sd-name">${esc(name)}</div><div class="tk-m">${_meta(tr, item, state, locale)}</div>${state ? bar(state.fraction, "tk-sd-gap") : ""}</div>`;
  return goRow(`/play/${item.Id}`, inner, "tk-row tk-sd-link");
};

export const renderContinue = async ({ ctx, tr, locale, seedy = async () => null }) => {
  const data = await resumeItems(ctx, await seedy(), ROWS);
  const items = (data?.Items || []).filter((i) => i?.Id).slice(0, ROWS);
  const body = items.length
    ? `<div class="tk-sd-rows">${items.map((item) => _row(tr, item, locale)).join("")}</div>`
    : `<p class="tk-m">${tKey(NS, "continue.empty")}</p>`;
  return widget({
    kind: "seedy-continue",
    label: tKey(NS, "continue.title"),
    body: `<h2 class="tk-h">${tKey(NS, "continue.title")}</h2>${body}`,
    src: footer([tKey(NS, "brand"), tKey(NS, "continue.anyDevice")], tKey(NS, "seeAll"), "/list/continue"),
  });
};
