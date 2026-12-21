import { esc, safeLocale, source, tKey, widget } from "../_kit/kit.js";
import { GAMES } from "../lib/games.js";
import { KIND, NS } from "../lib/ns.js";
import { icon, palette, sameDay, sp, teamName, tile, timeTag, veil } from "../lib/ui.js";

const DAY = 24 * 60 * 60 * 1000;

export const renderFollowShell = (s) => {
  const { tr, locale, lang } = s;
  const body = `<div class="tk-row tk-es-head"><h2 class="tk-h">${tKey(NS, "followTitle")}</h2><button type="button" class="tk-chip" data-es-spoil aria-pressed="false" data-on="${tr("scoresHidden", undefined, locale)}" data-off="${tr("hideScores", undefined, locale)}">${tKey(NS, "hideScores")}</button></div>
<div class="tk-es-follows" aria-live="polite"><p class="tk-m tk-es-fload">${tKey(NS, "loading")}</p></div>
<p class="tk-m tk-es-fempty" hidden>${tKey(NS, "followEmpty")}</p>
<p class="tk-m tk-es-ferr" hidden>${tKey(NS, "followError")}</p>
<div class="tk-panel tk-row tk-es-next" hidden>${icon.bell}<span class="tk-es-nextt"></span></div>${veil()}`;
  return widget({
    kind: KIND,
    label: tKey(NS, "followTitle"),
    data: { view: "follow", locale, lang: lang || null },
    body,
    src: source({
      names: ["PandaScore", tKey(NS, "storedHere")],
      actionHtml: `<button type="button" class="tk-src-action" data-es-edit data-on="${tr("editDone", undefined, locale)}" data-off="${tr("editTeams", undefined, locale)}">${tKey(NS, "editTeams")}</button>`,
    }),
  });
};

const _dayWord = (tr, ms, locale, tz, now) => {
  if (sameDay(ms, now, tz)) return tr("today", undefined, locale);
  if (sameDay(ms, now - DAY, tz)) return tr("yesterday", undefined, locale);
  if (sameDay(ms, now + DAY, tz)) return tr("tomorrow", undefined, locale);
  const word = new Intl.DateTimeFormat(safeLocale(locale), { timeZone: tz, ...(Math.abs(ms - now) < 6 * DAY ? { weekday: "long" } : { day: "numeric", month: "short" }) }).format(ms);
  return esc(word.charAt(0).toUpperCase() + word.slice(1));
};

const _opponent = (m, id) => m.teams.find((t) => t.id !== id) || m.teams[1];

const _result = (tr, m, id, locale) => {
  const mine = m.teams.findIndex((t) => t.id === id);
  if (mine < 0) return null;
  const a = m.scores[mine] ?? 0;
  const b = m.scores[1 - mine] ?? 0;
  const score = `${a}–${b}`;
  if (m.draw || (m.winnerId === null && a === b)) return { cls: "tk-es-final", text: tr("drew", { score }, locale) };
  return m.winnerId === id ? { cls: "", text: tr("won", { score }, locale) } : { cls: "tk-warm", text: tr("lost", { score }, locale) };
};

export const followRows = (s, data, ids) => {
  const { tr, locale, tz, now } = s;
  const teams = ids.map((id) => {
    const known = data.teams.find((t) => t.id === id);
    const seen = [...data.live, ...data.next, ...data.last].flatMap((m) => m.teams).find((t) => t.id === id);
    const game = known?.game || [...data.live, ...data.next, ...data.last].find((m) => m.teams.some((t) => t.id === id))?.game || null;
    return known || seen ? { ...(seen || {}), ...(known || {}), id, game } : null;
  });
  const rows = teams
    .filter(Boolean)
    .map((team) => {
      const has = (m) => m.teams.some((t) => t.id === team.id);
      const live = data.live.find(has);
      const last = data.last.find((m) => has(m) && m.status === "finished");
      const game = GAMES[team.game]?.name || "";
      let line = tKey(NS, "noRecent");
      let tag = "";
      if (live) {
        line = tr("liveVs", { team: _opponent(live, team.id).name || "?" }, locale);
        tag = `<span class="tk-tag tk-warm tk-es-live">${tKey(NS, "live")}</span>`;
      } else if (last) {
        line = tr("lastLine", { day: _dayWord(tr, last.beginAt ?? now, locale, tz, now), team: _opponent(last, team.id).name || "?" }, locale);
        const r = _result(tr, last, team.id, locale);
        if (r) tag = sp(`<span class="tk-tag ${r.cls}">${r.text}</span>`, `<span class="tk-tag tk-es-final">${tKey(NS, "hidden")}</span>`);
      }
      return `<div class="tk-row tk-es-frow" data-id="${team.id}">${tile(s.context, team, palette(team.id), "tk-es-tile-s")}<div class="tk-es-fmain"><div class="tk-es-fname">${teamName(team)}${game ? ` <span class="tk-m">· ${esc(game)}</span>` : ""}</div><div class="tk-m">${line}</div></div>${tag}<button type="button" class="tk-ib tk-es-unf" data-es-unfollow="${team.id}" aria-label="${tr("unfollow", { team: team.name || "" }, locale)}">×</button></div>`;
    })
    .join("");
  const next = data.next
    .filter((m) => m.beginAt && m.status === "upcoming" && m.teams.some((t) => ids.includes(t.id)))
    .sort((a, b) => a.beginAt - b.beginAt)[0];
  const nextHtml = next ? tr("nextLine", { a: next.teams[0].name || "?", b: next.teams[1].name || "?", time: "\u0000" }, locale).replace("\u0000", timeTag(next.beginAt, locale, tz, "auto", now)) : "";
  return { html: rows, next: nextHtml, count: teams.filter(Boolean).length };
};
