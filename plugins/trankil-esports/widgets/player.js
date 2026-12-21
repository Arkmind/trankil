import { esc, formatNumber, link, proxyImage, source, tKey, widget } from "../_kit/kit.js";
import { GAMES } from "../lib/games.js";
import { KIND, NS } from "../lib/ns.js";
import { badge, countryName, initials } from "../lib/ui.js";
import { nextLine } from "./team.js";

export const renderPlayer = (s, player, sched) => {
  const { tr, locale } = s;
  const game = GAMES[player.game];
  const src = player.image ? proxyImage(s.context, player.image) : "";
  const avatar = src
    ? `<span class="tk-av tk-es-pav" aria-hidden="true"><img src="${esc(src)}" alt="" loading="lazy" decoding="async"></span>`
    : `<span class="tk-av tk-es-pav" aria-hidden="true">${esc(initials(player.name).slice(0, 2))}</span>`;
  const country = player.nationality ? countryName(player.nationality, locale) : "";
  const sub = [player.team?.name ? esc(player.team.name) : "", player.role ? esc(player.role) : "", country ? esc(country) : ""].filter(Boolean).join(" · ");
  const real = [player.first, player.last].filter(Boolean).join(" ");
  const cells = [
    real && ["realName", esc(real)],
    player.team?.name && ["team", esc(player.team.name)],
    player.role && ["role", esc(player.role)],
    country && ["nationality", esc(country)],
    player.age !== null && player.age > 0 && ["age", esc(formatNumber(Math.floor(player.age), locale))],
    game && ["game", badge(player.game)],
  ]
    .filter(Boolean)
    .map(([key, value]) => `<div class="tk-panel tk-es-pcell"><div class="tk-m">${tKey(NS, `player.${key}`)}</div><div class="tk-es-pval">${value}</div></div>`)
    .join("");
  const next = sched && player.team ? `<div class="tk-panel tk-row tk-es-tnext">${nextLine(s, player.team, sched)}</div>` : "";
  const body = `<div class="tk-row tk-es-thead">${avatar}<div><h2 class="tk-h">${esc(player.name)}</h2>${sub ? `<p class="tk-m">${sub}</p>` : ""}</div></div>
${cells ? `<div class="tk-es-pgrid">${cells}</div>` : ""}${next}`;
  return widget({
    kind: KIND,
    label: tr("playerLabel", { player: player.name }, locale),
    data: { view: "player", locale, lang: s.lang || null, game: player.game },
    body,
    src: source({ names: ["PandaScore"], actionHtml: game ? link(game.stats(player.name), tKey(NS, "moreStats")) : "" }),
  });
};
