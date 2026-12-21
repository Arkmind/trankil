import { esc, link, source, tKey, widget } from "../_kit/kit.js";
import { KIND, NS } from "../lib/ns.js";
import { badge } from "../lib/ui.js";

export const renderMaps = (s, game, pool) => {
  const { tr, locale } = s;
  if (!pool?.maps?.length) return "";
  const cells = pool.maps.map((m) => `<span class="tk-panel tk-es-map">${esc(m)}</span>`).join("");
  const body = `<div class="tk-row tk-es-head"><h2 class="tk-h">${tKey(NS, game === "cs2" ? "mapsCs2" : "mapsValorant")}</h2>${badge(game)}</div>
<div class="tk-es-maps">${cells}</div>`;
  return widget({
    kind: KIND,
    label: tr("mapsLabel", { n: pool.maps.length }, locale),
    data: { view: "maps", locale, lang: s.lang || null, game },
    body,
    src: source({ names: ["Liquipedia", "CC BY-SA 3.0"], actionHtml: link(pool.page, tKey(NS, "poolHistory")) }),
  });
};
