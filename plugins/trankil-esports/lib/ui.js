import { esc, proxyImage, safeLocale, tKey } from "../_kit/kit.js";
import { GAMES } from "./games.js";
import { NS } from "./ns.js";
import { currentGame } from "./livefeed.js";

const PALETTE_SIZE = 8;
const IMAGE_FILE = /^https:\/\/[^/]+\//;

export const sp = (html, alt = "") =>
  `<span class="tk-es-sp">${html}</span><span class="tk-es-hid">${alt || tKey(NS, "hidden")}</span>`;

export const joinParts = (parts) =>
  parts
    .filter((p) => p && p.html)
    .map((p, i) => {
      const sep = i ? " · " : "";
      return p.hide ? `<span class="tk-es-sp">${sep}${p.html}</span>` : `${sep}${p.html}`;
    })
    .join("");

export const veil = () =>
  `<div class="tk-panel tk-row tk-es-veil"><span class="tk-m">${tKey(NS, "veil")}</span><button type="button" class="tk-chip" data-es-reveal>${tKey(NS, "reveal")}</button></div>`;

export const badge = (game) =>
  GAMES[game] ? `<span class="tk-es-gb tk-es-gb-${esc(game)}">${esc(GAMES[game].badge)}</span>` : "";

export const palette = (id) => {
  const s = String(id ?? "");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % PALETTE_SIZE;
};

export const pairPalette = (a, b) => {
  const pa = palette(a?.id || a?.name);
  let pb = palette(b?.id || b?.name);
  if (pb === pa) pb = (pb + 1) % PALETTE_SIZE;
  return [pa, pb];
};

export const initials = (name) => {
  const parts = String(name || "")
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  const meaningful = parts.filter((p) => !/^(?:team|esports?|gaming|club|the|fc)$/i.test(p));
  const use = meaningful.length ? meaningful : parts;
  return (use.length === 1 ? use[0].slice(0, 3) : use.slice(0, 3).map((p) => p[0]).join("")).toUpperCase();
};

export const acronym = (team) => (team?.acronym || initials(team?.name) || "").slice(0, 5);

export const teamName = (team) => (team?.name ? esc(team.name) : tKey(NS, "tbd"));

export const teamShort = (team) => (team?.id ? esc(acronym(team)) : tKey(NS, "tbd"));

export const tile = (context, team, pal, cls = "") => {
  const src = team?.image && IMAGE_FILE.test(team.image) ? proxyImage(context, team.image) : "";
  const extra = cls ? ` ${cls}` : "";
  if (src) return `<span class="tk-es-tile tk-es-logo${extra}" aria-hidden="true"><img src="${esc(src)}" alt="" loading="lazy" decoding="async"></span>`;
  const text = team?.id ? esc(acronym(team)) : "?";
  return `<span class="tk-es-tile tk-es-p${pal}${extra}" aria-hidden="true">${text}</span>`;
};

export const validZone = (tz) => {
  if (!tz) return "";
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return "";
  }
};

const _dayKey = (ms, tz) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);

export const sameDay = (a, b, tz) => _dayKey(a, tz) === _dayKey(b, tz);

export const dayStart = (ms, tz) => {
  const [y, m, d] = _dayKey(ms, tz).split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d);
  const offset = (t) => {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(t);
    const get = (type) => Number(parts.find((p) => p.type === type)?.value);
    return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute")) - t;
  };
  return guess - offset(guess);
};

const FORMATS = {
  t: { hour: "2-digit", minute: "2-digit" },
  dt: { weekday: "short", hour: "2-digit", minute: "2-digit" },
  dmt: { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" },
  d: { weekday: "long", day: "numeric", month: "short" },
};

export const fmtTime = (ms, locale, tz, f) => new Intl.DateTimeFormat(safeLocale(locale), { timeZone: tz, ...FORMATS[f] }).format(ms);

export const timeTag = (ms, locale, tz, f = "auto", now = Date.now()) => {
  if (!Number.isFinite(ms)) return "";
  const kind = f === "auto" ? (sameDay(ms, now, tz) ? "t" : Math.abs(ms - now) < 6 * 864e5 ? "dt" : "dmt") : f;
  return `<time class="tk-es-t" datetime="${new Date(ms).toISOString()}" data-f="${esc(f)}">${esc(fmtTime(ms, locale, tz, kind))}</time>`;
};

export const unitKey = (game, plural = false) => (GAMES[game]?.unit === "map" ? (plural ? "unitMaps" : "mapN") : plural ? "unitGames" : "gameN");

export const boLabel = (tr, match, locale) => {
  const n = match.bestOf;
  if (!n || n < 2) return n === 1 ? tr("bestOf", { n }, locale) : "";
  if (match.matchType === "first_to") return tr("firstTo", { n }, locale);
  if (match.matchType === "all_games_played") return tr("allGames", { n }, locale);
  return tr("bestOf", { n }, locale);
};

export const metaLine = (tr, match, locale) =>
  [esc(match.event || match.league?.name || ""), esc(match.stage || ""), boLabel(tr, match, locale)].filter(Boolean).join(" · ");

export const statusTag = (tr, match, { locale, tz, now, detail } = {}) => {
  if (match.status === "live") {
    const n = currentGame(match);
    const clock = typeof detail?.clock === "string" && detail.clock ? detail.clock : "";
    let text = tKey(NS, "live");
    if (n && match.bestOf > 1) text = clock ? tr(`${unitKey(match.game)}Clock`, { n, clock }, locale) : tr(unitKey(match.game), { n }, locale);
    else if (clock) text = tr("liveClock", { clock }, locale);
    return `<span class="tk-tag tk-warm tk-es-live">${text}</span>`;
  }
  if (match.status === "finished") return `<span class="tk-tag tk-es-final">${tKey(NS, "final")}</span>`;
  if (match.status === "canceled") return `<span class="tk-tag tk-warm">${tKey(NS, "canceled")}</span>`;
  if (match.status === "postponed") return `<span class="tk-tag tk-warm">${tKey(NS, "postponed")}</span>`;
  return `<span class="tk-tag">${match.beginAt ? timeTag(match.beginAt, locale, tz, "auto", now) : tKey(NS, "tbd")}</span>`;
};

export const seriesScore = (match) => {
  const [a, b] = match.scores;
  if (match.status === "upcoming" || (a === null && b === null)) return null;
  return `${a ?? 0} – ${b ?? 0}`;
};

export const updated = (tr, at, locale, now = Date.now()) => {
  const secs = Math.max(0, Math.round((now - (at || now)) / 1000));
  if (secs < 5) return tKey(NS, "updatedNow");
  const rtf = new Intl.RelativeTimeFormat(safeLocale(locale), { numeric: "always", style: "narrow" });
  const ago = secs < 60 ? rtf.format(-secs, "second") : rtf.format(-Math.round(secs / 60), "minute");
  return tr("updated", { ago }, locale);
};

export const ordinal = (tr, n, locale) => {
  const kind = new Intl.PluralRules(safeLocale(locale), { type: "ordinal" }).select(n);
  const key = ["one", "two", "few"].includes(kind) ? kind : "other";
  return tr(`ordinal.${key}`, { n }, locale);
};

export const countryName = (code, locale) => {
  const c = String(code || "").trim();
  if (!/^[A-Za-z]{2}$/.test(c)) return c;
  try {
    return new Intl.DisplayNames([safeLocale(locale)], { type: "region" }).of(c.toUpperCase()) || c;
  } catch {
    return c;
  }
};

export const queryHref = (q) => `?q=${encodeURIComponent(q)}`;

export const queryLink = (q, label, cls = "") => `<a${cls ? ` class="${esc(cls)}"` : ""} href="${esc(queryHref(q))}">${label}</a>`;

export const matchQuery = (match, lang, suffix = "") => {
  const [a, b] = match.teams;
  const base = `${a.name || a.acronym} ${lang === "fr" ? "contre" : "vs"} ${b.name || b.acronym}`;
  return suffix ? `${base} ${suffix}` : base;
};

export const mainStream = (match) =>
  match.streams.find((s) => s.main && s.official) || match.streams.find((s) => s.official) || match.streams.find((s) => s.main) || match.streams[0] || null;

const PLATFORMS = [
  [/(?:^|\.)twitch\.tv$/, "Twitch"],
  [/(?:^|\.)(?:youtube\.com|youtu\.be)$/, "YouTube"],
  [/(?:^|\.)kick\.com$/, "Kick"],
  [/(?:^|\.)(?:afreecatv\.com|sooplive\.co\.kr|sooplive\.com)$/, "SOOP"],
  [/(?:^|\.)huya\.com$/, "Huya"],
  [/(?:^|\.)douyu\.com$/, "Douyu"],
  [/(?:^|\.)bilibili\.com$/, "Bilibili"],
  [/(?:^|\.)tiktok\.com$/, "TikTok"],
  [/(?:^|\.)facebook\.com$/, "Facebook"],
  [/(?:^|\.)(?:x\.com|twitter\.com)$/, "X"],
  [/(?:^|\.)trovo\.live$/, "Trovo"],
];

export const platform = (url) => {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return PLATFORMS.find(([re]) => re.test(host))?.[1] || host.replace(/^www\./, "");
  } catch {
    return "";
  }
};

export const vodUrl = (url) => {
  try {
    const u = new URL(url);
    if (/(?:^|\.)twitch\.tv$/.test(u.hostname)) {
      const channel = u.pathname.split("/").filter(Boolean)[0];
      if (channel && /^\w{2,25}$/.test(channel)) return `https://www.twitch.tv/${channel}/videos?filter=archives`;
    }
  } catch {}
  return "";
};

export const icon = {
  info: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" class="tk-es-ico"><circle cx="12" cy="12" r="9"></circle><path d="M12 8v5M12 16.5v.5"></path></svg>`,
  bell: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" class="tk-es-ico tk-es-ico-acc"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"></path></svg>`,
  headshot: (label) =>
    `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" role="img" aria-label="${label}" class="tk-es-hs"><circle cx="12" cy="12" r="7"></circle><path d="M12 2v5M12 17v5M2 12h5M17 12h5"></path></svg>`,
};
