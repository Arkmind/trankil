import { safeUrl } from "../_kit/kit.js";
import { words } from "./query.js";

const V1 = "https://www.thesportsdb.com/api/v1/json";
const V2 = "https://www.thesportsdb.com/api/v2/json";
const SITE = "https://www.thesportsdb.com";
const FETCH_TIMEOUT_MS = 6000;
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const ESPORTS = /^e-?sports?$/i;

const LIVE = new Set(["1H", "2H", "HT", "ET", "BT", "P", "LIVE", "INT", "Q1", "Q2", "Q3", "Q4", "OT", "IN PLAY", "IN PROGRESS"]);
const DONE = new Set(["FT", "AET", "PEN", "AP", "FT_PEN", "AOT", "MATCH FINISHED", "FINISHED", "AWD", "WO"]);
const OFF = new Set(["PST", "CANC", "ABD", "SUSP", "POSTPONED", "CANCELLED", "ABANDONED"]);
const MAX_ROUND = 99;
const STAGES = { 125: "quarter", 150: "semi", 160: "playoff", 170: "playoff", 180: "playoff", 200: "final" };

export const pages = {
  event: (id) => `${SITE}/event/${encodeURIComponent(id)}`,
  team: (id) => `${SITE}/team/${encodeURIComponent(id)}`,
  league: (id) => `${SITE}/league/${encodeURIComponent(id)}`,
};

export const getJson = async (doFetch, url, headers = {}) => {
  if (typeof doFetch !== "function") throw new Error("fetch is missing");
  const res = await doFetch(url, { headers: { Accept: "application/json", ...headers }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from thesportsdb.com`);
  return res.json();
};

export const searchTerm = (name) => String(name ?? "").trim().replace(/[\s_-]+/g, "_");

export const v1 = (key, path, params) => `${V1}/${encodeURIComponent(key)}/${path}?${new URLSearchParams(params)}`;
export const v2Live = (leagueId) => `${V2}/livescore/${encodeURIComponent(leagueId)}`;

const _hex = (v) => (HEX.test(String(v || "").trim()) ? String(v).trim() : "");

const _initials = (name) => {
  const parts = String(name || "").replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter(Boolean);
  const meaningful = parts.filter((p) => !/^(fc|cf|ac|as|sc|afc|ssc|rc|cd|club|de|the)$/i.test(p));
  const use = meaningful.length ? meaningful : parts;
  return (use.length === 1 ? use[0].slice(0, 3) : use.slice(0, 3).map((p) => p[0]).join("")).toUpperCase();
};

export const pickTeam = (teams, search) => {
  const want = words(search);
  if (!want.length || !Array.isArray(teams)) return null;
  const names = (t) => [t.strTeam, t.strTeamShort, ...String(t.strTeamAlternate || t.strAlternate || "").split(",")].map((n) => String(n ?? "").trim()).filter(Boolean);
  const exact = (t) => names(t).some((n) => words(n).join(" ") === want.join(" "));
  const covers = (t) => names(t).some((n) => {
    const have = words(n);
    return want.every((w) => have.some((h) => h.startsWith(w)));
  });
  const male = (t) => !/female|women/i.test(`${t.strGender || ""} ${t.strTeam || ""}`);
  const soccer = (t) => /^soccer$/i.test(String(t.strSport || "").trim());
  const ranked = teams.filter((t) => t?.idTeam && !ESPORTS.test(String(t.strSport || "").trim()) && covers(t));
  const team =
    ranked.find((t) => exact(t) && male(t) && soccer(t)) ||
    ranked.find((t) => exact(t) && male(t)) ||
    ranked.find(exact) ||
    ranked.find((t) => male(t) && soccer(t)) ||
    ranked.find(male) ||
    ranked[0];
  if (!team) return null;
  return {
    id: String(team.idTeam),
    name: String(team.strTeam || ""),
    short: String(team.strTeamShort || "").trim() || _initials(team.strTeam),
    sport: String(team.strSport || ""),
    leagueId: String(team.idLeague || ""),
    badge: safeUrl(team.strBadge || team.strTeamBadge || ""),
    colors: [_hex(team.strColour1), _hex(team.strColour2)],
  };
};

const _status = (raw) => {
  const s = String(raw || "").trim().toUpperCase();
  if (LIVE.has(s)) return s === "HT" ? "ht" : "live";
  if (DONE.has(s)) return "ft";
  if (OFF.has(s)) return "off";
  return "ns";
};

const _score = (v) => (v === null || v === undefined || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

const _ts = (e) => {
  const raw = e.strTimestamp || (e.dateEvent && e.strTime ? `${e.dateEvent}T${e.strTime}` : e.dateEvent);
  if (!raw) return null;
  const ms = Date.parse(/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw) ? raw : `${raw}${String(raw).includes("T") ? "" : "T00:00:00"}Z`);
  return Number.isFinite(ms) ? ms : null;
};

export const normalizeEvent = (e) => {
  if (!e?.idEvent) return null;
  return {
    id: String(e.idEvent),
    league: String(e.strLeague || ""),
    leagueId: String(e.idLeague || ""),
    season: String(e.strSeason || ""),
    round: Number(e.intRound) > 0 && Number(e.intRound) <= MAX_ROUND ? Number(e.intRound) : null,
    stage: STAGES[Number(e.intRound)] || "",
    sport: String(e.strSport || ""),
    status: _status(e.strStatus),
    minute: String(e.strProgress || "").replace(/[^\d+]/g, "").slice(0, 6),
    ts: _ts(e),
    home: { id: String(e.idHomeTeam || ""), name: String(e.strHomeTeam || ""), badge: safeUrl(e.strHomeTeamBadge || ""), score: _score(e.intHomeScore) },
    away: { id: String(e.idAwayTeam || ""), name: String(e.strAwayTeam || ""), badge: safeUrl(e.strAwayTeamBadge || ""), score: _score(e.intAwayScore) },
  };
};

export const firstList = (data) => {
  if (!data || typeof data !== "object") return [];
  const list = Object.values(data).find(Array.isArray);
  return list || [];
};

export const goals = (timeline, event) =>
  (Array.isArray(timeline) ? timeline : [])
    .filter((t) => /^goal$/i.test(String(t?.strTimeline || "").trim()))
    .map((t) => {
      const detail = String(t.strTimelineDetail || "");
      const side = /^yes$/i.test(String(t.strHome || "")) ? "home" : "away";
      return {
        minute: String(t.intTime || "").replace(/[^\d+]/g, ""),
        player: String(t.strPlayer || "").trim(),
        side,
        team: event[side].name,
        kind: /own/i.test(detail) ? "own" : /pen/i.test(detail) ? "pen" : "goal",
      };
    })
    .filter((g) => g.player)
    .sort((a, b) => parseInt(a.minute, 10) - parseInt(b.minute, 10));

export const tableSlice = (rows, teamId, size = 3) => {
  const list = (Array.isArray(rows) ? rows : [])
    .map((r) => ({
      rank: Number(r.intRank),
      id: String(r.idTeam || ""),
      name: String(r.strTeam || ""),
      played: Number(r.intPlayed),
      points: Number(r.intPoints),
    }))
    .filter((r) => Number.isFinite(r.rank) && r.name)
    .sort((a, b) => a.rank - b.rank);
  const at = list.findIndex((r) => r.id === teamId);
  if (at === -1) return [];
  const start = Math.max(0, Math.min(at - Math.floor(size / 2), list.length - size));
  return list.slice(start, start + size);
};

export const initials = _initials;
