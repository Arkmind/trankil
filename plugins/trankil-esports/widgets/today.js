import { chip, esc, source, tKey, widget } from "../_kit/kit.js";
import { GAMES, GAME_IDS } from "../lib/games.js";
import { KIND, NS } from "../lib/ns.js";
import { badge, matchQuery, queryHref, seriesScore, sp, statusTag, teamName, timeTag, veil } from "../lib/ui.js";

const MAX_ROWS = 14;
const TIER = { s: 0, a: 1, b: 2, c: 3, d: 4 };
const STATUS = { live: 0, upcoming: 1, finished: 2, postponed: 3, canceled: 4 };

export const pickDay = (lists, start, end) => {
  const seen = new Set();
  const out = [];
  for (const m of lists.flat()) {
    if (seen.has(m.id) || !m.teams[0].id || !m.teams[1].id) continue;
    const inDay = m.beginAt !== null && m.beginAt >= start && m.beginAt < end;
    if (!inDay && m.status !== "live") continue;
    if (m.status === "canceled") continue;
    seen.add(m.id);
    out.push(m);
  }
  return out.sort(
    (a, b) =>
      (STATUS[a.status] ?? 9) - (STATUS[b.status] ?? 9) ||
      (TIER[a.tier] ?? 9) - (TIER[b.tier] ?? 9) ||
      (a.beginAt ?? 0) - (b.beginAt ?? 0),
  );
};

const _trim = (list) => {
  const kept = list.filter((m) => m.status === "live" || (TIER[m.tier] ?? 9) <= 2);
  return (kept.length >= 4 ? kept : list).slice(0, MAX_ROWS);
};

const _row = (s, m, hidden) => {
  const { tr, locale, tz, now, lang } = s;
  const score = seriesScore(m);
  const teams = score
    ? `${teamName(m.teams[0])} <span class="tk-es-tsc">${sp(score, tKey(NS, "vs"))}</span> ${teamName(m.teams[1])}`
    : `${teamName(m.teams[0])} <span class="tk-m">${tKey(NS, "vs")}</span> ${teamName(m.teams[1])}`;
  const event = [esc(m.event || m.league.name), esc(m.stage)].filter(Boolean).join(" · ");
  const tag = m.status === "upcoming" && m.beginAt ? `<span class="tk-tag">${timeTag(m.beginAt, locale, tz, "t", now)}</span>` : statusTag(tr, m, { locale, tz, now });
  return `<a${hidden ? " hidden" : ""} class="tk-row tk-es-trow" href="${esc(queryHref(matchQuery(m, lang)))}" data-game="${esc(m.game)}">${badge(m.game)}<span class="tk-es-tmain"><span class="tk-es-tteams">${teams}</span><span class="tk-m">${event}</span></span>${tag}</a>`;
};

export const renderToday = (s, matches, { game = null, day = "today", start, at } = {}) => {
  const { tr, locale, tz, lang } = s;
  const rows = _trim(matches);
  const present = GAME_IDS.filter((g) => rows.some((m) => m.game === g));
  const pick = game && present.includes(game) ? game : "all";
  const chips =
    present.length > 1
      ? `<div class="tk-wrap tk-es-gfilter" role="group" aria-label="${tKey(NS, "filterGames")}">${[
          chip(tKey(NS, "all"), { on: pick === "all", data: { "es-game": "all" } }),
          ...present.map((g) => chip(esc(GAMES[g].name), { on: pick === g, data: { "es-game": g } })),
        ].join("")}</div>`
      : "";
  const list = rows.length
    ? `<div class="tk-es-tlist">${rows.map((m) => _row(s, m, pick !== "all" && m.game !== pick)).join("")}</div>`
    : `<p class="tk-m">${tKey(NS, day === "tomorrow" ? "emptyTomorrow" : "emptyToday")}</p>`;
  const other = day === "tomorrow" ? (lang === "fr" ? "matchs esport aujourd'hui" : "esports today") : lang === "fr" ? "matchs esport demain" : "esports tomorrow";
  const body = `<div class="tk-row tk-es-head"><h2 class="tk-h">${tKey(NS, day === "tomorrow" ? "titleTomorrow" : "titleToday")}</h2><span class="tk-m">${timeTag(start + 12 * 3600 * 1000, locale, tz, "d")}</span></div>
${chips}${list}${rows.some((m) => seriesScore(m)) ? veil() : ""}`;
  return widget({
    kind: KIND,
    label: tKey(NS, day === "tomorrow" ? "titleTomorrow" : "titleToday"),
    data: { view: "today", locale, lang: lang || null, game: pick === "all" ? null : pick },
    body,
    src: source({
      names: ["PandaScore", tKey(NS, "yourZone")],
      actionHtml: `<a href="${esc(queryHref(other))}">${tKey(NS, day === "tomorrow" ? "todayLink" : "tomorrowLink")}</a>`,
    }),
  });
};
