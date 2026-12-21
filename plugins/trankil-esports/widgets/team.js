import { esc, link, proxyImage, source, tKey, widget } from "../_kit/kit.js";
import { GAMES } from "../lib/games.js";
import { currentGame } from "../lib/livefeed.js";
import { KIND, NS } from "../lib/ns.js";
import { badge, countryName, initials, palette, sp, teamName, tile, timeTag, unitKey, veil } from "../lib/ui.js";

const MAX_FORM = 5;
const MAX_ROSTER = 6;

const _form = (team, last) =>
  last
    .filter((m) => m.status === "finished" && m.teams.some((t) => t.id === team.id))
    .slice(0, MAX_FORM)
    .reverse()
    .map((m) => (m.draw || m.winnerId === null ? "D" : m.winnerId === team.id ? "W" : "L"));

const _avatar = (context, p) => {
  const src = p.image ? proxyImage(context, p.image) : "";
  return src
    ? `<span class="tk-es-ptile tk-es-pimg" aria-hidden="true"><img src="${esc(src)}" alt="" loading="lazy" decoding="async"></span>`
    : `<span class="tk-es-ptile" aria-hidden="true">${esc(initials(p.name).slice(0, 2))}</span>`;
};

const _opp = (m, id) => m.teams.find((t) => t.id !== id) || m.teams[1];

export const nextLine = (s, team, sched) => {
  const { tr, locale, tz, now } = s;
  const live = sched.live[0];
  if (live) {
    const n = currentGame(live);
    const where = n && live.bestOf > 1 ? ` · ${tr(unitKey(live.game), { n }, locale)}` : "";
    return `<span class="tk-tag tk-warm tk-es-live">${tKey(NS, "live")}</span><span class="tk-es-nl">${tr("versus", { team: _opp(live, team.id).name || "?" }, locale)}${where}</span>`;
  }
  const next = sched.next.find((m) => m.status === "upcoming");
  if (next) {
    return `<span class="tk-tag">${next.beginAt ? timeTag(next.beginAt, locale, tz, "auto", now) : tKey(NS, "tbd")}</span><span class="tk-es-nl">${tr("versus", { team: _opp(next, team.id).name || "?" }, locale)}</span>`;
  }
  return `<span class="tk-m tk-es-nl">${tKey(NS, "noNext")}</span>`;
};

export const followButton = (s, team) =>
  `<button type="button" class="tk-chip tk-es-follow" data-es-follow="${team.id}" aria-pressed="false" data-on="${s.tr("following", undefined, s.locale)}" data-off="${s.tr("follow", undefined, s.locale)}">${tKey(NS, "follow")}</button>`;

export const renderTeam = (s, team, sched) => {
  const { tr, locale } = s;
  const form = _form(team, sched.last);
  const formHtml = form.length
    ? `<div class="tk-row tk-es-form"><span class="tk-m">${tKey(NS, "form")}</span>${sp(
        form.map((r) => `<span class="tk-tag${r === "L" ? " tk-warm" : r === "D" ? " tk-es-final" : ""}">${tKey(NS, `formShort.${r}`)}</span>`).join(""),
      )}</div>`
    : "";
  const roster = (team.players || []).filter((p) => p.active).slice(0, MAX_ROSTER);
  const rosterHtml = roster.length
    ? `<div class="tk-es-roster" style="--tk-es-n:${Math.max(roster.length, 4)}">${roster
        .map((p) => `<div class="tk-es-pl">${_avatar(s.context, p)}<div class="tk-es-pn">${esc(p.name)}</div>${p.role ? `<div class="tk-m tk-es-pr">${esc(p.role)}</div>` : p.nationality ? `<div class="tk-m tk-es-pr">${esc(p.nationality)}</div>` : ""}</div>`)
        .join("")}</div>`
    : "";
  const where = [badge(team.game), team.location ? esc(countryName(team.location, locale)) : ""].filter(Boolean).join(" · ");
  const game = GAMES[team.game];
  const body = `<div class="tk-row tk-es-thead">${tile(s.context, team, palette(team.id), "tk-es-tile-l")}<div><h2 class="tk-h tk-es-tname">${teamName(team)}</h2><p class="tk-m tk-es-twhere">${where}</p></div></div>
${formHtml}${rosterHtml}<div class="tk-panel tk-row tk-es-tnext">${nextLine(s, team, sched)}${followButton(s, team)}</div>${form.length ? veil() : ""}`;
  return widget({
    kind: KIND,
    label: tr("teamLabel", { team: team.name }, locale),
    data: { view: "team", "team-id": team.id, locale, lang: s.lang || null, game: team.game },
    body,
    src: source({ names: ["PandaScore"], actionHtml: game ? link(game.stats(team.name), tKey(NS, "history")) : "" }),
  });
};
