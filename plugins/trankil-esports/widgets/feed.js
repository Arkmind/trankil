import { chip, esc, link, safeUrl, source, tKey, widget } from "../_kit/kit.js";
import { GAMES } from "../lib/games.js";
import { currentGame } from "../lib/livefeed.js";
import { KIND, NS } from "../lib/ns.js";
import {
  acronym,
  badge,
  icon,
  joinParts,
  mainStream,
  matchQuery,
  ordinal,
  pairPalette,
  queryLink,
  seriesScore,
  sp,
  statusTag,
  teamName,
  unitKey,
  updated,
  veil,
} from "../lib/ui.js";
import { detailSources, dragonName, pair, roundNumber, sideLabel, statsBlock, usable } from "./match.js";

const MAX_ROWS = 20;
const MAX_NAME = 40;
const OBJECTIVES = new Set(["dragon", "baron", "herald", "tower", "inhibitor", "roshan", "bomb", "other"]);
const BOMB = { planted: "planted", plant: "planted", defused: "defused", defuse: "defused", exploded: "exploded", detonated: "exploded", detonate: "exploded" };
const HOW = new Set(["elimination", "defuse", "detonate", "time"]);
const REASONS = { "local-only": "reasons.local", "needs-key": "reasons.needsKey", paid: "reasons.paid" };

const _name = (v) => (typeof v === "string" && v.trim() ? v.trim().slice(0, MAX_NAME) : "");

const _team = (v) => (v === 0 || v === 1 ? v : null);

const _clock = (t) => {
  if (typeof t === "string" && t.trim()) return t.trim().slice(0, 8);
  if (Number.isFinite(t) && t >= 0) return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  return "";
};

const _dot = (team) => (team === null ? "" : `<span class="tk-es-dot tk-es-d${team}" aria-hidden="true"></span>`);

const _objective = (s, match, e) => {
  const { tr, locale } = s;
  const team = e.team === null ? "" : acronym(match.teams[e.team]) || match.teams[e.team].name;
  const detail = _name(e.detail);
  let text;
  if (e.what === "dragon") {
    text = detail ? tr("obj.dragonType", { team, type: "\u0000" }, locale).replace("\u0000", dragonName(tr, detail, locale)) : tr("obj.dragon", { team }, locale);
  } else if (e.what === "other" && detail.toLowerCase() === "barracks") {
    text = tr("obj.barracks", { team }, locale);
  } else if (e.what === "bomb") {
    const kind = BOMB[detail.toLowerCase()];
    text = kind ? tr(`obj.bomb.${kind}`, { team }, locale) : detail ? tr("obj.bombAt", { team, detail }, locale) : tr("obj.bomb.other", { team }, locale);
  } else if (e.what === "tower") {
    text = detail ? tr("obj.towerAt", { team, detail }, locale) : tr("obj.tower", { team }, locale);
  } else if (e.what === "other") {
    text = detail ? tr("obj.otherAt", { team, detail }, locale) : tr("obj.other", { team }, locale);
  } else {
    text = tr(`obj.${e.what}`, { team }, locale);
  }
  const count = Number.isInteger(e.count) && e.count > 1 ? e.count : null;
  return count ? tr("obj.count", { text, nth: ordinal(tr, count, locale) }, locale) : text;
};

const _events = (detail) =>
  (Array.isArray(detail?.feed) ? detail.feed : [])
    .filter((e) => e && (e.kind === "kill" || e.kind === "objective"))
    .map((e) =>
      e.kind === "kill"
        ? { kind: "kill", t: _clock(e.t), team: _team(e.team), killer: _name(e.killer), victim: _name(e.victim), weapon: _name(e.weapon), headshot: e.headshot === true, assists: (Array.isArray(e.assists) ? e.assists : []).map(_name).filter(Boolean).slice(0, 4) }
        : { kind: "objective", t: _clock(e.t), team: _team(e.team), what: OBJECTIVES.has(e.what) ? e.what : "other", detail: e.detail, count: Number(e.count) },
    )
    .filter((e) => e.kind === "objective" || (e.killer && e.victim))
    .slice(0, MAX_ROWS);

const _rounds = (detail) =>
  (Array.isArray(detail?.rounds) ? detail.rounds : [])
    .filter((r) => r && Number.isInteger(Number(r.n)) && _team(r.winner) !== null)
    .map((r) => ({ n: Number(r.n), winner: r.winner, how: HOW.has(r.how) ? r.how : null, firstKill: _name(r.firstKill), multi: _name(r.multi).slice(0, 6), clutch: _name(r.clutch).slice(0, 8) }))
    .slice(0, MAX_ROWS);

const _killRow = (s, match, e, first) => {
  const { tr, locale } = s;
  const other = e.team === null ? null : 1 - e.team;
  const cls = `tk-row tk-es-kf${first ? " tk-es-new" : ""}`;
  const team = e.team === null ? "" : ` data-team="${e.team}"`;
  const time = `<span class="tk-mono tk-es-kt">${esc(e.t)}</span>`;
  if (e.kind === "objective") return `<div class="${cls} tk-es-obj"${team}>${time}<span class="tk-es-objt">${_objective(s, match, e)}</span></div>`;
  if (e.weapon) {
    return `<div class="${cls}"${team}>${time}<span class="tk-row tk-es-kl">${_dot(e.team)}<b>${esc(e.killer)}</b><span class="tk-mono tk-es-wpn">${esc(e.weapon)}</span>${e.headshot ? icon.headshot(tKey(NS, "headshot")) : ""}${_dot(other)}<span class="tk-es-victim">${esc(e.victim)}</span></span></div>`;
  }
  const assists = e.assists.length
    ? `<span class="tk-es-assist">${tr(e.assists.length > 1 ? "assists" : "assist", { names: e.assists.join(", ") }, locale)}</span>`
    : "";
  return `<div class="${cls}"${team}>${time}<span class="tk-es-kl2">${_dot(e.team)}<b>${esc(e.killer)}</b> <span class="tk-m">${tKey(NS, "killed")}</span> ${esc(e.victim)}${assists}</span></div>`;
};

const _roundRow = (s, match, r, pals) => {
  const { tr, locale } = s;
  const parts = [];
  if (r.how) parts.push(tKey(NS, `how.${match.game === "valorant" ? "val" : "cs"}.${r.how}`));
  if (r.firstKill) parts.push(tr("firstBlood", { player: r.firstKill }, locale));
  const tags = [r.multi ? `<span class="tk-tag tk-warm">${esc(r.multi)}</span>` : "", r.clutch ? `<span class="tk-tag tk-warm">${tr("clutch", { clutch: r.clutch }, locale)}</span>` : ""].join("");
  const winner = match.teams[r.winner];
  return `<div class="tk-panel tk-row tk-es-rd"><span class="tk-mono tk-es-kt">${tr("roundShort", { n: r.n }, locale)}</span><span class="tk-es-rtag tk-es-p${pals[r.winner]}">${esc(acronym(winner))}</span><span class="tk-es-rtx">${parts.join(" · ")}</span>${tags}</div>`;
};

const _alive = (n) => {
  const count = Number.isInteger(n) ? Math.max(0, Math.min(5, n)) : null;
  if (count === null) return "";
  return `<span class="tk-row tk-es-alive" aria-hidden="true">${Array.from({ length: 5 }, (_, i) => `<i${i < count ? ' class="tk-es-on"' : ""}></i>`).join("")}</span>`;
};

const _scoreboard = (s, match, d) => {
  const { tr, locale } = s;
  const score = pair(d.score);
  const side = Array.isArray(d.side) ? d.side : [];
  const alive = Array.isArray(d.alive) ? d.alive : [];
  if (!score && !side.some(Boolean) && !alive.some(Number.isInteger)) return "";
  const col = (i) => {
    const sl = side[i] && match.game !== "lol" ? sideLabel(tr, side[i], locale) : "";
    const name = `${teamName(match.teams[i])}${sl ? ` <span class="tk-m">${sl}</span>` : ""}`;
    const n = Number.isInteger(alive[i]) ? alive[i] : null;
    return `<div class="tk-es-sbt tk-es-sb${i}"><div class="tk-es-name">${name}</div>${n === null ? "" : `${_alive(n)}<div class="tk-m">${tr("alive", { n }, locale)}</div>`}</div>`;
  };
  return `<div class="tk-es-sb">${col(0)}<div class="tk-big tk-es-sbs">${score ? sp(`${score[0]} – ${score[1]}`) : ""}</div>${col(1)}</div>`;
};

const _headMeta = (s, match, d) => {
  const { tr, locale } = s;
  const n = d?.gameNumber || currentGame(match);
  const clock = typeof d?.clock === "string" && d.clock ? esc(d.clock) : "";
  const parts = [];
  if (GAMES[match.game]?.unit === "map") {
    if (typeof d?.map === "string" && d.map) parts.push({ html: esc(d.map) });
    else if (n && match.bestOf > 1) parts.push({ html: tr("mapN", { n }, locale) });
    const round = roundNumber(d);
    if (round && match.status === "live") parts.push({ html: tr("roundN", { n: round }, locale), hide: true });
  } else {
    if (match.game !== "lol") parts.push({ html: tr("matchLabel", { a: acronym(match.teams[0]) || "?", b: acronym(match.teams[1]) || "?" }, locale) });
    if (n && match.bestOf > 1) parts.push({ html: tr("gameN", { n }, locale) });
    if (clock) parts.push({ html: clock });
  }
  return joinParts(parts);
};

const _tag = (s, match, d) => {
  const { tr, locale } = s;
  const delay = Number(d.delayMs);
  if (Number.isFinite(delay) && delay > 0) return `<span class="tk-tag tk-es-final">${tr("behind", { n: Math.max(1, Math.round(delay / 60000)) }, locale)}</span>`;
  if (match.status === "live") return `<span class="tk-tag tk-warm tk-es-live">${tKey(NS, "realTime")}</span>`;
  return statusTag(tr, match, s);
};

export const renderFeed = (s, match, detail, { mode = "kills", at = Date.now(), support = null } = {}) => {
  const { tr, locale, lang } = s;
  const d = usable(detail, match);
  if (!d) return "";
  const events = _events(d);
  const rounds = _rounds(d);
  const showRounds = rounds.length > 0 && (mode === "rounds" || !events.length);
  const showKills = !showRounds && events.length > 0;
  const stats = statsBlock(s, match, d);
  if (!showRounds && !showKills && !stats && !pair(d.score)) return "";
  const pals = pairPalette(match.teams[0], match.teams[1]);
  const chips = showKills
    ? `<div class="tk-wrap tk-es-kfilter" role="group" aria-label="${tKey(NS, "filterKills")}">${[
        chip(tKey(NS, "allKills"), { on: true, data: { "es-team": "all" } }),
        chip(teamName(match.teams[0]), { data: { "es-team": "0" } }),
        chip(teamName(match.teams[1]), { data: { "es-team": "1" } }),
      ].join("")}</div>`
    : "";
  const list = showKills
    ? `<div class="tk-es-kfl">${events.map((e, i) => _killRow(s, match, e, i === 0)).join("")}</div>`
    : showRounds
      ? `<div class="tk-es-rdl">${rounds.map((r) => _roundRow(s, match, r, pals)).join("")}</div>`
      : "";
  const legend =
    showKills && events.some((e) => e.kind === "kill" && !e.weapon)
      ? `<div class="tk-row tk-es-legend">${[0, 1].map((i) => `<span class="tk-row">${_dot(i)}${teamName(match.teams[i])}</span>`).join("")}</div>`
      : "";
  const notes = [];
  if (d.exact === false) notes.push(`<div class="tk-panel tk-row tk-es-note"><span class="tk-tag tk-es-final tk-es-outline">${tKey(NS, "closeTag")}</span><span class="tk-es-notet">${tKey(NS, "closeText")}</span></div>`);
  const delay = Number(d.delayMs);
  if (Number.isFinite(delay) && delay > 0) notes.push(`<p class="tk-m">${tr("delayText", { n: Math.max(1, Math.round(delay / 60000)) }, locale)}</p>`);
  if (showRounds && !events.length) notes.push(`<p class="tk-m">${tKey(NS, "roundsOnly")}</p>`);
  if (!showKills && !showRounds && support?.reason === "needs-key") notes.push(`<p class="tk-m">${tKey(NS, "statsOnlyKey")}</p>`);
  const other = showRounds && events.length ? "killfeed" : showKills && rounds.length ? (lang === "fr" ? "manches" : "rounds") : "";
  const href = safeUrl(d.href);
  const action = other
    ? queryLink(matchQuery(match, lang, other), tKey(NS, other === "killfeed" ? "killfeed" : "rounds"))
    : href
      ? link(href, tKey(NS, "feedSource"))
      : "";
  const body = `<div class="tk-row tk-es-head"><span class="tk-row tk-es-meta">${badge(match.game)}<span class="tk-m">${_headMeta(s, match, d)}</span></span>${_tag(s, match, d)}</div>
<div class="tk-es-sp tk-es-feedblk">${_scoreboard(s, match, d)}${chips}${list}${showKills || showRounds ? "" : stats}</div><div class="tk-es-hidb tk-panel tk-m">${tKey(NS, "feedHidden")}</div>
${legend}${notes.join("")}${veil()}`;
  return widget({
    kind: KIND,
    label: tr("feedLabel", { a: match.teams[0].name || "?", b: match.teams[1].name || "?" }, locale),
    data: { view: "feed", id: match.id, live: match.status === "live" ? "1" : null, mode, locale, lang: lang || null, game: match.game },
    body,
    src: source({ names: detailSources(d).length ? detailSources(d) : ["PandaScore"], actionHtml: action || `<span class="tk-es-upd">${updated(tr, at, locale, s.now)}</span>` }),
  });
};

export const renderNoFeed = (s, match, support, { at = Date.now() } = {}) => {
  const { tr, locale, tz, now } = s;
  const score = seriesScore(match);
  const n = currentGame(match);
  const meta = [tr("matchLabel", { a: match.teams[0].name || "?", b: match.teams[1].name || "?" }, locale), n && match.bestOf > 1 ? tr(unitKey(match.game), { n }, locale) : ""]
    .filter(Boolean)
    .join(" · ");
  const reason = REASONS[support?.reason] || "reasons.none";
  const stream = mainStream(match);
  const sources = Array.isArray(support?.sources) ? support.sources.filter((x) => typeof x === "string" && x && x.length <= 80).slice(0, 3) : [];
  const line = `<div class="tk-row tk-es-line"><span class="tk-es-lt">${teamName(match.teams[0])}</span><b class="tk-es-ls">${score ? sp(score) : tKey(NS, "vs")}</b><span class="tk-es-lt">${teamName(match.teams[1])}</span>${statusTag(tr, match, { locale, tz, now })}</div>`;
  const body = `<div class="tk-row tk-es-head"><span class="tk-row tk-es-meta">${badge(match.game)}<span class="tk-m">${meta}</span></span><span class="tk-tag tk-es-final">${tKey(NS, "scoreOnly")}</span></div>
${line}<div class="tk-panel tk-row tk-es-note">${icon.info}<span class="tk-es-notet">${tKey(NS, "noFeedText")}</span></div>
<p class="tk-m">${tKey(NS, reason)}</p>${score ? veil() : ""}`;
  return widget({
    kind: KIND,
    label: tr("feedLabel", { a: match.teams[0].name || "?", b: match.teams[1].name || "?" }, locale),
    data: { view: "nofeed", id: match.id, live: match.status === "live" ? "1" : null, locale, lang: s.lang || null, game: match.game },
    body,
    src: source({
      names: ["PandaScore", ...sources],
      actionHtml: stream ? link(stream.url, tKey(NS, match.status === "live" ? "watchLive" : "stream")) : `<span class="tk-es-upd">${updated(tr, at, locale, now)}</span>`,
    }),
  });
};
