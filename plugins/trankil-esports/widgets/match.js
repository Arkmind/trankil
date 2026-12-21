import { esc, formatNumber, link, source, tKey, widget } from "../_kit/kit.js";
import { GAMES } from "../lib/games.js";
import { currentGame } from "../lib/livefeed.js";
import { KIND, NS } from "../lib/ns.js";
import {
  acronym,
  badge,
  joinParts,
  mainStream,
  matchQuery,
  metaLine,
  pairPalette,
  platform,
  queryLink,
  seriesScore,
  sp,
  statusTag,
  teamName,
  teamShort,
  tile,
  timeTag,
  unitKey,
  updated,
  veil,
  vodUrl,
} from "../lib/ui.js";

const SIDES = new Set(["CT", "T", "attack", "defense", "radiant", "dire", "blue", "red"]);
const FEED_LABEL = { killfeed: "killfeed", rounds: "rounds", stats: "liveStats" };
const MAX_GOLD = 10000;

export const pair = (v) => (Array.isArray(v) && v.length === 2 && v.every((x) => Number.isFinite(Number(x)) && x !== null) ? v.map(Number) : null);

export const usable = (detail, match) => (detail && typeof detail === "object" && (!detail.game || detail.game === match.game) ? detail : null);

export const sideLabel = (tr, side, locale) => (SIDES.has(side) ? tr(`sides.${side}`, undefined, locale) : "");

export const detailSources = (detail) =>
  Array.isArray(detail?.sources) ? detail.sources.filter((x) => typeof x === "string" && x && x.length <= 80).slice(0, 3) : [];

export const roundNumber = (detail) => {
  const score = pair(detail?.score);
  return score ? score[0] + score[1] + 1 : null;
};

const _currentInfo = (s, match, detail) => {
  const { tr, locale } = s;
  const parts = [];
  if (typeof detail.map === "string" && detail.map) parts.push({ html: esc(detail.map) });
  const map = GAMES[match.game]?.unit === "map";
  const round = map ? roundNumber(detail) : null;
  if (round) parts.push({ html: tr("roundN", { n: round }, locale), hide: true });
  const side = Array.isArray(detail.side) ? detail.side : [];
  const ours = side[0] ? sideLabel(tr, side[0], locale) : "";
  if (map && ours) parts.push({ html: tr("sideLine", { team: acronym(match.teams[0]), side: ours }, locale) });
  return joinParts(parts);
};

const _gameRows = (s, match, detail) => {
  const { tr, locale } = s;
  if (!(match.bestOf > 1) || !match.games.length || match.status === "upcoming") return "";
  const live = currentGame(match);
  const unit = unitKey(match.game);
  const map = GAMES[match.game]?.unit === "map";
  const items = match.games
    .filter((g) => g.status !== "skipped" && !(match.status === "finished" && g.status === "upcoming"))
    .map((g) => {
      const label = tr(unit, { n: g.position }, locale);
      if (g.status === "finished") {
        const w = match.teams.find((t) => t.id && t.id === g.winnerId);
        return { label, value: w ? sp(teamShort(w)) : "–", cls: w && match.status === "finished" && w.id === match.winnerId ? "tk-es-won" : "" };
      }
      if (g.position === live) {
        const score = pair(detail?.score);
        const info = detail && map ? _currentInfo(s, match, detail) : "";
        return { label, info, value: score ? sp(`${score[0]} – ${score[1]}`) : tKey(NS, "liveShort"), cls: "tk-es-now" };
      }
      return { label, value: `<span class="tk-m">${tKey(NS, "ifNeeded")}</span>`, cls: "tk-es-later" };
    });
  if (!items.length) return "";
  if (match.bestOf >= 4) {
    const cells = items
      .map((i) => `<div class="tk-panel tk-es-gtile ${i.cls}"><div class="tk-es-glab">${i.label}</div><b>${i.value}</b></div>`)
      .join("");
    return `<div class="tk-es-gtiles" style="--tk-es-n:${Math.min(match.bestOf, 7)}">${cells}</div>`;
  }
  const rows = items
    .map(
      (i) =>
        `<div class="tk-panel tk-row tk-es-grow ${i.cls}"><span>${i.label}${i.info ? ` <span class="tk-m tk-es-ginfo">· ${i.info}</span>` : ""}</span><b>${i.value}</b></div>`,
    )
    .join("");
  return `<div class="tk-es-grows">${rows}</div>`;
};

const _current = (s, match, detail, hasRows) => {
  const score = pair(detail?.score);
  if (!score || match.status !== "live") return "";
  if (hasRows && GAMES[match.game]?.unit === "map") return "";
  if ((match.game === "lol" || match.game === "dota2") && detail.stats && typeof detail.stats === "object") return "";
  const { tr, locale } = s;
  const n = currentGame(match);
  const clock = typeof detail.clock === "string" && detail.clock ? esc(detail.clock) : "";
  const label = [n && match.bestOf > 1 ? tr(unitKey(match.game), { n }, locale) : "", GAMES[match.game]?.unit === "map" ? _currentInfo(s, match, detail) : "", clock]
    .filter(Boolean)
    .join(" · ");
  return `<div class="tk-panel tk-es-cur"><div class="tk-m">${label || tKey(NS, "liveShort")}</div><div class="tk-big tk-es-curscore">${sp(`${score[0]} – ${score[1]}`)}</div></div>`;
};

const _compact = (n, locale) => formatNumber(n, locale, { notation: "compact", maximumFractionDigits: 1 });

export const statsBlock = (s, match, detail) => {
  const stats = detail?.stats;
  if (!stats || typeof stats !== "object") return "";
  const { tr, locale } = s;
  const gold = pair(stats.gold);
  const lead = Number.isFinite(Number(stats.netWorthLead)) && stats.netWorthLead !== null ? Number(stats.netWorthLead) : gold ? gold[0] - gold[1] : null;
  let bar = "";
  if (lead !== null) {
    const team = lead > 0 ? match.teams[0] : match.teams[1];
    const text = lead === 0 ? tKey(NS, "even") : tr("lead", { team: acronym(team) || team.name, gold: _compact(Math.abs(lead), locale) }, locale);
    const width = 50 + Math.max(-45, Math.min(45, (lead / MAX_GOLD) * 50));
    bar = `<div class="tk-es-goldb"><div class="tk-row tk-es-goldh"><span>${tKey(NS, match.game === "dota2" ? "netWorth" : "goldLead")}</span><b class="tk-es-goldv">${text}</b></div><div class="tk-es-gold" role="img" aria-label="${text}"><span style="width:${width.toFixed(1)}%"></span><i></i></div></div>`;
  }
  const cells = [
    ["kills", stats.kills],
    ["towers", stats.towers],
    ["inhibitors", stats.inhibitors],
    ["dragons", stats.dragons],
    ["barons", stats.barons],
  ]
    .map(([key, v]) => [key, pair(v)])
    .filter(([, v]) => v)
    .map(([key, v]) => `<div class="tk-panel tk-es-stat"><div class="tk-m">${tKey(NS, `stats.${key}`)}</div><b>${v[0]} – ${v[1]}</b></div>`)
    .join("");
  if (!bar && !cells) return "";
  return `<div class="tk-es-sp tk-es-statblk">${bar}${cells ? `<div class="tk-es-stats">${cells}</div>` : ""}${_dragonLine(s, match, stats.dragonTypes)}</div><div class="tk-es-hidb tk-panel tk-m">${tKey(NS, "statsHidden")}</div>`;
};

export const DRAGONS = new Set(["infernal", "mountain", "ocean", "cloud", "hextech", "chemtech", "elder"]);

export const dragonName = (tr, raw, locale) => {
  const name = String(raw || "").trim().slice(0, 30);
  const type = name.toLowerCase().replace(/\s*(?:drake|dragon)$/, "");
  return DRAGONS.has(type) ? tr(`dragons.${type}`, undefined, locale) : esc(name);
};

const _dragonLine = (s, match, types) => {
  if (!Array.isArray(types) || types.length !== 2 || !types.some((l) => Array.isArray(l) && l.length)) return "";
  const { tr, locale } = s;
  const parts = [0, 1]
    .filter((i) => Array.isArray(types[i]) && types[i].length)
    .map((i) => tr("dragonList", { team: acronym(match.teams[i]) || match.teams[i].name, list: "\u0000" }, locale).replace("\u0000", types[i].slice(0, 6).map((t) => dragonName(tr, t, locale)).join(", ")));
  return `<p class="tk-m tk-es-drakes">${parts.join(" · ")}</p>`;
};

const _actions = (s, match, support) => {
  const { tr, locale, lang } = s;
  const stream = mainStream(match);
  const out = [];
  if (match.status === "live" && stream) out.push(link(stream.url, tKey(NS, "watchLive"), "tk-btn tk-es-wide"));
  if (match.status === "finished" && stream) {
    const vod = vodUrl(stream.url);
    if (vod) out.push(link(vod, tKey(NS, "watchVod"), "tk-btn tk-es-wide"));
  }
  if (match.status === "upcoming" && stream) out.push(link(stream.url, tr("watchOn", { platform: platform(stream.url) }, locale), "tk-btn tk-es-wide"));
  const kind = support?.kind;
  if (match.status === "live" && FEED_LABEL[kind]) {
    const suffix = kind === "rounds" ? (lang === "fr" ? "manches" : "rounds") : "killfeed";
    out.push(queryLink(matchQuery(match, lang, suffix), tKey(NS, FEED_LABEL[kind]), "tk-chip tk-es-tall"));
  }
  return out.length ? `<div class="tk-row tk-es-acts">${out.join("")}</div>` : "";
};

export const renderMatch = (s, match, { detail = null, at = Date.now(), support = null } = {}) => {
  const { tr, locale, tz, now } = s;
  const d = usable(detail, match);
  const [a, b] = match.teams;
  const [pa, pb] = pairPalette(a, b);
  const score = seriesScore(match);
  const middle = score
    ? `<div class="tk-big tk-es-score">${sp(score)}</div><div class="tk-m">${tKey(NS, unitKey(match.game, true))}</div>`
    : `<div class="tk-big tk-es-score tk-es-vs">${tKey(NS, "vs")}</div>${match.beginAt ? `<div class="tk-m">${timeTag(match.beginAt, locale, tz, "auto", now)}</div>` : ""}`;
  const side = (team, pal) => `<div class="tk-es-side">${tile(s.context, team, pal)}<div class="tk-es-name">${teamName(team)}</div></div>`;
  const rows = _gameRows(s, match, d);
  const spoilers = Boolean(score || rows);
  const body = `<div class="tk-row tk-es-head"><span class="tk-row tk-es-meta">${badge(match.game)}<span class="tk-m">${metaLine(tr, match, locale)}</span></span>${statusTag(tr, match, { locale, tz, now, detail: d })}</div>
<div class="tk-es-board">${side(a, pa)}<div class="tk-es-mid">${middle}</div>${side(b, pb)}</div>
${_current(s, match, d, Boolean(rows))}${rows}${match.status === "live" && (match.game === "lol" || match.game === "dota2") ? statsBlock(s, match, d) : ""}${_actions(s, match, support)}${spoilers ? veil() : ""}`;
  return widget({
    kind: KIND,
    label: tr("matchLabel", { a: a.name || "?", b: b.name || "?" }, locale),
    data: { view: "match", id: match.id, live: match.status === "live" ? "1" : null, locale, lang: s.lang || null, game: match.game },
    body,
    src: source({ names: ["PandaScore", ...detailSources(d)], actionHtml: `<span class="tk-es-upd">${updated(tr, at, locale, now)}</span>` }),
  });
};
