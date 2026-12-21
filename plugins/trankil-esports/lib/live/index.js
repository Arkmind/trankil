import { LOL_LAG_MS, LOL_SOURCES, lolDetail } from "./lol.js";
import { OPENDOTA_SOURCES, STEAM_SOURCES, dotaDetail } from "./dota.js";
import { GRID_TITLES, gridDetail, gridKey } from "./grid.js";
import { validTeams } from "./match.js";
import { safeMessage } from "./http.js";

const NS = "trankil-esports-slot";
const GAMES = new Set(["cs2", "valorant", "lol", "dota2", "rl"]);
const STATUSES = new Set(["live", "finished", "upcoming"]);

const _support = (kind, exact, delayMs, sources, reason) => ({ kind, exact, delayMs, sources: [...sources], reason });

export const feedSupport = (game, keys = {}) => {
  switch (game) {
    case "cs2":
      return gridKey("cs2", keys)
        ? _support("rounds", true, GRID_TITLES.cs2.delayMs, GRID_TITLES.cs2.sources, null)
        : _support("none", false, 0, ["PandaScore Pro Live"], "paid");
    case "valorant":
      return gridKey("valorant", keys)
        ? _support("rounds", true, GRID_TITLES.valorant.delayMs, GRID_TITLES.valorant.sources, null)
        : _support("none", false, GRID_TITLES.valorant.delayMs, GRID_TITLES.valorant.sources, "needs-key");
    case "lol":
      return _support("killfeed", false, LOL_LAG_MS, LOL_SOURCES, null);
    case "dota2":
      return keys?.steam ? _support("killfeed", false, 0, STEAM_SOURCES, null) : _support("stats", true, 0, OPENDOTA_SOURCES, "needs-key");
    case "rl":
      return _support("none", false, 0, ["Rocket League Stats API"], "local-only");
    default:
      return _support("none", false, 0, [], null);
  }
};

const _match = (match) =>
  match && GAMES.has(match.game) && STATUSES.has(match.status) && validTeams(match.teams)
    ? {
        ...match,
        gameNumber: Number.isFinite(match.gameNumber) ? match.gameNumber : null,
        beginAt: Number.isFinite(match.beginAt) ? match.beginAt : null,
      }
    : null;

export const liveDetail = async (deps, match) => {
  const clean = _match(match);
  if (!clean || typeof deps?.fetch !== "function") return null;
  const ready = { ...deps, keys: deps.keys && typeof deps.keys === "object" ? deps.keys : {} };
  try {
    if (clean.game === "lol") return await lolDetail(ready, clean);
    if (clean.game === "dota2") return await dotaDetail(ready, clean);
    if (clean.game === "cs2" || clean.game === "valorant") return await gridDetail(ready, clean);
    return null;
  } catch (err) {
    console.debug(`[${NS}] live ${clean.game}: ${safeMessage(err)}`);
    return null;
  }
};
