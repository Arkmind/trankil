import { esc, tKey, widget } from "../_kit/kit.js";
import { NS } from "../lib/ns.js";
import { getItem, getSimilar } from "../lib/jellyfin.js";
import { footer, frame, goRow, wideArt } from "../lib/ui.js";
import { plural } from "../lib/format.js";

const COUNT = 4;

const _tile = (item) => {
  const caption = item.ProductionYear ? `${esc(item.Name)} · ${esc(item.ProductionYear)}` : esc(item.Name);
  return goRow(`/details/${item.Id}`, `${frame("tk-th", { art: wideArt(item), width: 480, label: item.Name })}<div class="tk-sd-cap tk-sd-cap-l">${caption}</div>`, "tk-sd-tile");
};

export const renderSimilar = async ({ ctx, tr, locale, match }) => {
  const [seed, similar] = await Promise.all([getItem(ctx, match.item.id, "ProductionYear"), getSimilar(ctx, match.item.id, COUNT)]);
  const items = (similar?.Items || []).filter((i) => i?.Id).slice(0, COUNT);
  if (!seed?.Id || !items.length) return "";
  const watched = Boolean(seed.UserData?.Played || seed.UserData?.PlaybackPositionTicks > 0 || seed.UserData?.PlayCount > 0);
  const heading = watched ? tr("similar.because", { title: seed.Name }, locale) : tr("similar.like", { title: seed.Name }, locale);
  return widget({
    kind: "seedy-similar",
    label: tKey(NS, "similar.label"),
    body: `<h2 class="tk-h">${heading}</h2><div class="tk-sd-grid tk-sd-grid2">${items.map(_tile).join("")}</div>`,
    src: footer([tKey(NS, "brand"), plural(tr, "similar.all", items.length, {}, locale)], tKey(NS, "similar.more"), `/list/similar?seed=${seed.Id}&name=${encodeURIComponent(seed.Name || "")}`),
  });
};
