import { fold } from "../../_kit/kit.js";

const STOP_WORDS = new Set(["team", "esports", "esport", "e", "sports", "gaming", "club", "the"]);
const MAX_START_GAP_MS = 12 * 60 * 60 * 1000;

const _tokens = (value) =>
  fold(value)
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);

const _core = (value) => {
  const all = _tokens(value);
  const kept = all.filter((token) => !STOP_WORDS.has(token));
  return kept.length ? kept : all;
};

const _flat = (value) => _tokens(value).join("");

const _contains = (big, small) => {
  const needle = small.join(" ");
  return needle.length >= 3 && ` ${big.join(" ")} `.includes(` ${needle} `);
};

const _score = (ours, theirs) => {
  const ourName = _core(ours?.name);
  const theirName = _core(theirs?.name);
  const ourTag = _flat(ours?.acronym);
  const theirTag = _flat(theirs?.acronym);
  if (ourName.length && ourName.join("") === theirName.join("")) return 4;
  if (ourTag && theirTag && ourTag === theirTag) return 3;
  if ((ourTag && ourTag === theirName.join("")) || (theirTag && theirTag === ourName.join(""))) return 3;
  if (ourName.length && theirName.length && (_contains(ourName, theirName) || _contains(theirName, ourName))) return 2;
  return 0;
};

export const pairTeams = (ours, theirs) => {
  if (!Array.isArray(ours) || !Array.isArray(theirs) || ours.length < 2 || theirs.length < 2) return null;
  const score = (i, j) => _score(ours[i], theirs[j]);
  const straight = [score(0, 0), score(1, 1)];
  const crossed = [score(0, 1), score(1, 0)];
  const ok = (pair) => pair[0] > 0 && pair[1] > 0;
  const sum = (pair) => pair[0] + pair[1];
  if (ok(straight) && (!ok(crossed) || sum(straight) > sum(crossed))) return { flip: false, score: sum(straight) };
  if (ok(crossed) && (!ok(straight) || sum(crossed) > sum(straight))) return { flip: true, score: sum(crossed) };
  return null;
};

export const findBest = (match, items, teamsOf, startOf = () => null) => {
  const begin = Number(match?.beginAt);
  let best = null;
  for (const item of items || []) {
    const pair = pairTeams(match?.teams, teamsOf(item));
    if (!pair) continue;
    const start = Number(startOf(item));
    const known = Number.isFinite(begin) && begin > 0 && Number.isFinite(start) && start > 0;
    const gap = known ? Math.abs(start - begin) : Number.POSITIVE_INFINITY;
    if (known && gap > MAX_START_GAP_MS) continue;
    if (!best || pair.score > best.score || (pair.score === best.score && gap < best.gap)) best = { item, flip: pair.flip, score: pair.score, gap };
  }
  return best ? { item: best.item, flip: best.flip } : null;
};

export const validTeams = (teams) =>
  Array.isArray(teams) && teams.length === 2 && teams.every((team) => team && (_flat(team.name) || _flat(team.acronym)));
