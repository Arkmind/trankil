const DETAIL_TIMEOUT_MS = 4000;
const STATUS = { live: "live", finished: "finished" };

let _mod = null;
let _loading = null;
let _override;

export const setLiveModule = (mod) => {
  _override = mod;
};

const _load = async () => {
  if (_override !== undefined) return _override || null;
  if (_mod) return _mod;
  _loading ||= import("./live/index.js")
    .then((mod) => (_mod = mod))
    .catch((err) => {
      console.debug(`[trankil-esports-slot] live feed unavailable: ${err?.message || err}`);
      return null;
    });
  return _loading;
};

export const preloadLive = () => _load();

export const currentGame = (match) => {
  if (match.status !== "live") return null;
  const running = match.games.find((g) => g.status === "live");
  if (running) return running.position;
  const done = match.games.filter((g) => g.status === "finished").length;
  return match.bestOf ? Math.min(done + 1, match.bestOf) : done + 1;
};

export const liveMatch = (match) => ({
  game: match.game,
  status: STATUS[match.status] || "upcoming",
  teams: match.teams.map((t) => ({ name: t.name, acronym: t.acronym })),
  gameNumber: currentGame(match),
  beginAt: match.beginAt ?? null,
  league: match.league?.name || "",
});

export const support = (game, keys) => {
  const mod = _override !== undefined ? _override : _mod;
  if (typeof mod?.feedSupport !== "function") return null;
  try {
    const out = mod.feedSupport(game, keys);
    return out && typeof out === "object" ? out : null;
  } catch (err) {
    console.debug(`[trankil-esports-slot] feedSupport failed: ${err?.message || err}`);
    return null;
  }
};

export const supportAsync = async (game, keys) => {
  await _load();
  return support(game, keys);
};

export const detail = async (deps, match, timeoutMs = DETAIL_TIMEOUT_MS) => {
  const mod = await _load();
  if (typeof mod?.liveDetail !== "function") return null;
  let timer = null;
  try {
    const out = await Promise.race([
      Promise.resolve(mod.liveDetail(deps, liveMatch(match))),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);
    return out && typeof out === "object" ? out : null;
  } catch (err) {
    console.debug(`[trankil-esports-slot] liveDetail failed: ${err?.message || err}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
};
