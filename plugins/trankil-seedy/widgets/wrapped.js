import { esc, formatNumber, tKey, widget } from "../_kit/kit.js";
import { NS } from "../lib/ns.js";
import { getItems } from "../lib/jellyfin.js";
import { plural, seconds } from "../lib/format.js";
import { go } from "../lib/ui.js";
import { parseCsv, yearInSeedy } from "../lib/playlog.js";
import { seedyPlayLog } from "../lib/seedy-api.js";
import { adminKey } from "../lib/config.js";

const MAX_PLAYED = 3000;

const _day = (iso) => String(iso || "").slice(0, 10);

export const yearInReview = (items, year) => {
  const played = (items || []).filter((i) => String(i?.UserData?.LastPlayedDate || "").startsWith(String(year)));
  if (!played.length) return null;
  const hours = Math.round(played.reduce((n, i) => n + seconds(i.RunTimeTicks), 0) / 3600);
  const shows = new Map();
  const binges = new Map();
  for (const item of played) {
    if (item.Type !== "Episode" || !item.SeriesName) continue;
    shows.set(item.SeriesName, (shows.get(item.SeriesName) || 0) + 1);
    const key = `${item.SeriesName}|${_day(item.UserData.LastPlayedDate)}`;
    binges.set(key, (binges.get(key) || 0) + 1);
  }
  const top = [...shows.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  const binge = Math.max(0, ...binges.values());
  return { hours, top, binge, titles: played.length };
};

const _fromSeedy = async (ctx, year) => {
  try {
    const rows = parseCsv(await seedyPlayLog(ctx));
    return rows.length ? yearInSeedy(rows, year) : undefined;
  } catch (err) {
    console.debug(`[${NS}] Seedy play log failed, estimating from Jellyfin: ${err?.message || err}`);
    return undefined;
  }
};

const _fromJellyfin = async (ctx, year) => {
  const data = await getItems(ctx, {
    recursive: true,
    includeItemTypes: ["Movie", "Episode"],
    isPlayed: true,
    sortBy: "DatePlayed",
    sortOrder: "Descending",
    limit: MAX_PLAYED,
    enableImages: false,
    enableUserData: true,
  });
  return yearInReview(data?.Items, year);
};

export const renderWrapped = async ({ ctx, tr, locale, now, seedy = async () => null }) => {
  const year = now.getFullYear();
  const logged = (await seedy())?.present && adminKey() ? await _fromSeedy(ctx, year) : undefined;
  const review = logged === undefined ? await _fromJellyfin(ctx, year) : logged;
  if (!review || !review.hours) return "";
  const hours = formatNumber(review.hours, locale);
  const tiles = [
    review.top ? `<div class="tk-panel"><div class="tk-m">${tKey(NS, "wrapped.topShow")}</div><div class="tk-sd-name">${esc(review.top)}</div></div>` : "",
    review.binge > 1 ? `<div class="tk-panel"><div class="tk-m">${tKey(NS, "wrapped.binge")}</div><div class="tk-sd-name">${plural(tr, "wrapped.episodes", review.binge, {}, locale)}</div></div>` : "",
  ].filter(Boolean);
  const share = tr(review.top ? "wrapped.shareTop" : "wrapped.share", { year, hours, top: review.top }, locale);
  const body = `<p class="tk-lab">${tr("wrapped.heading", { year }, locale)}</p>
<div class="tk-row tk-sd-baseline"><span class="tk-sd-hours">${tr("wrapped.hours", { hours }, locale)}</span><span class="tk-m">${tKey(NS, "wrapped.watched")}</span></div>
${tiles.length ? `<div class="tk-sd-grid tk-sd-grid2">${tiles.join("")}</div>` : ""}
${go("/history", tKey(NS, "wrapped.open"), "tk-btn")}`;
  return widget({
    kind: "seedy-wrapped",
    label: tr("wrapped.heading", { year }, locale),
    body,
    src: `<div class="tk-src"><span>${tKey(NS, "brand")} · ${logged === undefined ? tKey(NS, "wrapped.estimate") : tKey(NS, "wrapped.fromLog")}</span><button type="button" class="tk-src-action" data-sd-share data-text="${share}">${tKey(NS, "wrapped.shareLabel")}</button></div>`,
  });
};
