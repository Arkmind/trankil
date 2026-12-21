import { esc, link, source, tKey, widget } from "../_kit/kit.js";
import { liquipediaSearch } from "../lib/games.js";
import { KIND, NS } from "../lib/ns.js";
import { acronym, badge, timeTag, veil } from "../lib/ui.js";

const LEVELS = 3;
const MAX_NAME = 12;
const DEPTH_KEYS = ["final", "semis", "quarters"];

const _stageName = (m) => String(m.stage || "").replace(/\s*\d+$/, "").trim();

const _depthOf = (byId) => {
  const memo = new Map();
  const depth = (m, seen = new Set()) => {
    if (memo.has(m.id)) return memo.get(m.id);
    if (seen.has(m.id)) return 0;
    seen.add(m.id);
    const prev = m.previous.map((p) => byId.get(p.id)).filter(Boolean);
    const d = prev.length ? 1 + Math.max(...prev.map((p) => depth(p, seen))) : 0;
    memo.set(m.id, d);
    return d;
  };
  return depth;
};

export const bracketColumns = (list) => {
  if (!list.length) return [];
  const byId = new Map(list.map((m) => [m.id, m]));
  const linked = list.some((m) => m.previous.some((p) => byId.has(p.id)));
  if (linked) {
    const referenced = new Set(list.flatMap((m) => m.previous.filter((p) => p.type === "winner").map((p) => p.id)));
    const depth = _depthOf(byId);
    const final = list
      .filter((m) => !referenced.has(m.id))
      .sort((a, b) => Number(/grand final/i.test(b.stage)) - Number(/grand final/i.test(a.stage)) || depth(b) - depth(a) || (b.beginAt ?? 0) - (a.beginAt ?? 0))[0];
    const columns = [[final]];
    for (let level = 1; level < LEVELS; level++) {
      const next = columns[level - 1].flatMap((m) => m.previous.filter((p) => p.type === "winner").map((p) => byId.get(p.id)).filter(Boolean));
      if (!next.length) break;
      columns.push(next);
    }
    return columns.reverse().map((matches, i, all) => ({ matches, depth: all.length - 1 - i }));
  }
  const groups = new Map();
  for (const m of [...list].sort((a, b) => (a.beginAt ?? 0) - (b.beginAt ?? 0))) {
    const key = _stageName(m) || "?";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }
  const cols = [...groups.values()].slice(-LEVELS);
  return cols.map((matches, i) => ({ matches: matches.slice(0, 4), depth: cols.length - 1 - i }));
};

const _label = (col) => {
  const names = [...new Set(col.matches.map(_stageName).filter(Boolean))];
  if (names.length === 1) return esc(names[0]);
  return DEPTH_KEYS[col.depth] ? tKey(NS, `depth.${DEPTH_KEYS[col.depth]}`) : "";
};

const _name = (t) => (!t.id ? tKey(NS, "tbd") : esc(t.name && t.name.length <= MAX_NAME ? t.name : acronym(t)));

const _box = (s, m) => {
  const { locale, tz, now } = s;
  const tbd = !m.teams[0].id && !m.teams[1].id;
  if (tbd && m.status === "upcoming") {
    return `<div class="tk-es-bx tk-es-bx-tbd">${m.beginAt ? timeTag(m.beginAt, locale, tz, "dmt", now) : tKey(NS, "tbd")}</div>`;
  }
  const row = (i) => {
    const t = m.teams[i];
    const decided = m.status === "finished" && m.winnerId;
    const cls = decided ? (t.id === m.winnerId ? " tk-es-win" : " tk-es-lose") : "";
    const score = m.status === "upcoming" || m.scores[i] === null ? `<span class="tk-m">–</span>` : esc(m.scores[i]);
    return `<div class="tk-row tk-es-bt${cls}"><span>${_name(t)}</span><span>${score}</span></div>`;
  };
  const foot =
    m.status === "live"
      ? `<div class="tk-es-bf tk-es-bf-live">${tKey(NS, "live")}</div>`
      : m.status === "upcoming" && m.beginAt
        ? `<div class="tk-es-bf">${timeTag(m.beginAt, locale, tz, "dt", now)}</div>`
        : "";
  return `<div class="tk-es-bx${m.status === "live" ? " tk-es-bx-live" : ""}">${row(0)}${row(1)}${foot}</div>`;
};

export const renderBracket = (s, event, tournament, list) => {
  const { tr, locale } = s;
  const cols = bracketColumns(list);
  if (!cols.length) return "";
  const grid = cols
    .map((col) => `<div class="tk-es-bcol"><p class="tk-lab tk-es-blab">${_label(col)}</p><div class="tk-es-bboxes">${col.matches.map((m) => _box(s, m)).join("")}</div></div>`)
    .join("");
  const body = `<div class="tk-row tk-es-head"><h2 class="tk-h">${esc(tournament.name) || tKey(NS, "playoffs")}</h2>${badge(event.game)}</div>
<p class="tk-m">${esc(event.name)}</p>
<div class="tk-es-sp"><div class="tk-es-bracket" style="--tk-es-cols:${cols.length}">${grid}</div></div><div class="tk-es-hidb tk-panel tk-m">${tKey(NS, "bracketHidden")}</div>${veil()}`;
  return widget({
    kind: KIND,
    label: tr("bracketLabel", { event: event.name }, locale),
    data: { view: "bracket", locale, lang: s.lang || null, game: event.game },
    body,
    src: source({ names: ["PandaScore"], actionHtml: link(liquipediaSearch(event.game, event.name), tKey(NS, "fullBracket")) }),
  });
};
