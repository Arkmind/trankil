import { chip, esc, formatNumber, source, tKey, widget } from "../_kit/kit.js";
import { GAMES } from "../lib/games.js";
import { KIND, NS } from "../lib/ns.js";
import { badge, queryHref, veil } from "../lib/ui.js";

const _signed = (n, locale) => (n > 0 ? `+${formatNumber(n, locale)}` : n < 0 ? `−${formatNumber(-n, locale)}` : formatNumber(0, locale));

const _letter = (name) => String(name || "").match(/\b(?:group|groupe|poule)\s+([a-h])\b/i)?.[1]?.toLowerCase() || "";

export const renderGroups = (s, event, tournament, rows, others = []) => {
  const { tr, locale, lang } = s;
  if (!rows.length) return "";
  const unit = GAMES[event.game]?.unit === "map" ? "colMaps" : "colGames";
  const body = rows
    .map((r) => {
      const wl = r.ties ? `${r.wins ?? 0}–${r.ties}–${r.losses ?? 0}` : `${r.wins ?? 0}–${r.losses ?? 0}`;
      const games = r.gameWins !== null && r.gameLosses !== null ? `${r.gameWins}–${r.gameLosses}` : "–";
      const diff = r.gameWins !== null && r.gameLosses !== null ? r.gameWins - r.gameLosses : null;
      const cls = diff > 0 ? " tk-es-plus" : "";
      return `<tr><th scope="row">${esc(r.team.name)}</th><td class="tk-num">${esc(wl)}</td><td class="tk-num">${esc(games)}</td><td class="tk-num${cls}">${diff === null ? "–" : esc(_signed(diff, locale))}</td></tr>`;
    })
    .join("");
  const table = `<table class="tk-t tk-es-table"><thead><tr><th scope="col">${tKey(NS, "colTeam")}</th><th scope="col" class="tk-num">${tKey(NS, "colWL")}</th><th scope="col" class="tk-num">${tKey(NS, unit)}</th><th scope="col" class="tk-num">${tKey(NS, "colDiff")}</th></tr></thead><tbody>${body}</tbody></table>`;
  const tabs =
    others.length > 1
      ? `<div class="tk-wrap tk-es-groups" role="group" aria-label="${tKey(NS, "otherGroups")}">${others
          .map((t) => {
            const letter = _letter(t.name);
            const q = letter ? `${event.name} ${lang === "fr" ? "groupe" : "group"} ${letter}` : `${event.name} ${t.name}`;
            return t.id === tournament.id ? chip(esc(t.name), { on: true, button: false }) : `<a class="tk-chip" href="${esc(queryHref(q))}">${esc(t.name)}</a>`;
          })
          .join("")}</div>`
      : "";
  const html = `<div class="tk-row tk-es-head"><h2 class="tk-h">${esc(tournament.name) || tKey(NS, "standings")}</h2>${badge(event.game)}</div>
<p class="tk-m">${esc(event.name)}</p>
<div class="tk-es-sp">${table}</div><div class="tk-es-hidb tk-panel tk-m">${tKey(NS, "standingsHidden")}</div>${tabs}${veil()}`;
  return widget({
    kind: KIND,
    label: tr("groupsLabel", { event: event.name, group: tournament.name }, locale),
    data: { view: "groups", locale, lang: lang || null, game: event.game },
    body: html,
    src: source({ names: ["PandaScore"] }),
  });
};
