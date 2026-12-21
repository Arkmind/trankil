import { fold } from "../_kit/kit.js";
import { GAME_IDS } from "./games.js";
import { cacheFor, hasKey, past, rosters, tournaments, upcoming } from "./store.js";

const HOUR = 60 * 60 * 1000;
const REFRESH_MS = 6 * HOUR;
const RETRY_MS = 10 * 60 * 1000;
const ROSTER_TIERS = new Set(["s", "a"]);
const BARE_TIERS = new Set(["s", "a"]);
const TIER_RANK = { s: 0, a: 1, b: 2, c: 3, d: 4 };
const MAX_ROSTER_TEAMS = 400;

const COMMON = new Set(
  `liquid heroic vitality nova spirit falcons secret complexity sentinels envy oxygen loud big saw wildcard imperial
  legacy rebels rogue excel giants fire aurora talon quest og cream monte eternal alliance evil empire entity tundra
  virtus heretics eagles dragons tigers lions wolves kings titans phoenix legends united global dynasty karma fury
  furious ninjas pirates vikings warriors knights spartans samurai shadow shadows ghost ghosts storm thunder
  lightning blaze flash rush force power energy origin genesis zero one infinity elite prime apex alpha omega delta
  sigma echo nexus vertex pulse wave ocean river forest mountain sky star stars sun moon galaxy cosmos orbit lunar
  solar comet meteor rocket rockets falcon eagle hawk hawks raven ravens crow wolf bear bears lion tiger shark sharks
  whale cobra viper vipers python snake dragon unicorn griffin hydra kraken titan giant king queen prince royal
  royals crown legion army squad crew gang mafia family house home club team teams gaming esports esport games game
  play player players pro pros academy school university college red blue green black white gold silver orange
  purple pink yellow grey gray crimson scarlet azure jade ruby monkey monkeys tempo flow chill vibe vibes hype hero
  heroes villain villains magic mystic spark sparks pain gods god angels demons beast beasts bulls bull riot clutch
  ace aces mvp boom bang chaos order unity harmony freedom liberty victory triumph glory honor pride
  equipe equipes jeu jeux joueur joueurs ecole maison famille roi reine etoile soleil lune feu glace loup tigre aigle
  faucon renard ours requin vipere fantome tempete eclair foudre puissance energie origine infini legende legendes
  guerriers chevaliers samourai ninja blanc noir rouge bleu vert or argent violet rose jaune gris`.split(/\s+/).filter(Boolean),
);

const SPORT_CLUBS = new Set([
  "flamengo", "corinthians", "santos", "gremio", "palmeiras", "fluminense", "vasco", "vasco da gama", "galatasaray",
  "fenerbahce", "besiktas", "schalke", "schalke 04", "fc schalke 04", "wolfsburg", "vfl wolfsburg", "psg",
  "paris saint germain", "monaco", "as monaco", "barcelona", "fc barcelona", "barca", "real madrid", "manchester city",
  "celtic", "rangers", "benfica", "porto", "fc porto", "sporting", "sporting cp", "ajax", "psv", "feyenoord", "bayern",
  "juventus", "inter", "milan", "ac milan", "roma", "as roma", "lazio", "napoli", "valencia", "sevilla", "betis",
  "atletico", "atletico madrid", "boca juniors", "river plate", "olympique lyonnais", "lyon", "marseille", "om", "ol",
]);

const STRIP = /^(?:team |the )|(?: esport| gaming| gg| club| clan)$/;
const STOP = new Set(["the", "le", "la", "les", "l", "de", "du", "des", "d", "of", "for", "a", "au", "aux", "en"]);

const EVENT_ALIASES = [
  [/\bworld championship\b|\bworlds\b/, ["worlds", "mondial", "mondiaux"]],
  [/\bmid season invitational\b/, ["msi"]],
  [/\bthe international\b/, ["ti"]],
  [/\biem\b|\bintel extreme masters\b/, ["iem", "intel", "extreme", "masters"]],
  [/\bmajor\b/, ["major"]],
  [/\bvct\b|\bvalorant champions tour\b/, ["vct"]],
  [/\brlcs\b|\brocket league championship series\b/, ["rlcs"]],
  [/\besl pro league\b/, ["epl"]],
];

export const norm = (s) =>
  fold(s)
    .replace(/[-'’]/g, " ")
    .replace(/\be ?sports?\b/g, "esport")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const _empty = () => ({ teams: new Map(), teamKeys: new Map(), players: new Map(), playerKeys: new Map(), events: [], pairs: new Set(), at: 0 });

const _pair = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`);

let _index = _empty();
let _loading = null;
let _lastTry = 0;

const _single = (key) => !key.includes(" ");

const _bareOk = (key) => {
  if (!key || /^\d+$/.test(key) || COMMON.has(key) || SPORT_CLUBS.has(key)) return false;
  if (!_single(key)) return true;
  return key.length >= 4 || (key.length === 3 && /\d/.test(key) && /[a-z]/.test(key));
};

const _addKey = (map, key, id, bare) => {
  if (!key || key.length < 2) return;
  const entry = map.get(key) || { ids: new Set(), bare: true };
  entry.ids.add(id);
  entry.bare = entry.bare && bare;
  map.set(key, entry);
};

const _teamKeys = (team) => {
  const full = norm(team.name);
  const out = [];
  if (full) {
    out.push([full, _bareOk(full)]);
    const squashed = full.replace(/ /g, "");
    if (squashed !== full && /[^a-z0-9 ]/i.test(team.name)) out.push([squashed, _bareOk(squashed) && !/\s/.test(team.name)]);
    let stripped = full;
    for (let i = 0; i < 2; i++) stripped = stripped.replace(STRIP, "").trim();
    if (stripped && stripped !== full) out.push([stripped, _bareOk(stripped)]);
  }
  const acr = norm(team.acronym);
  if (acr && acr !== full) out.push([acr, acr.length >= 4 && _bareOk(acr)]);
  const slug = norm(team.slug).replace(/\b(?:cs go|csgo|cs2|valorant|lol|dota 2|dota2|rl)\b/g, "").trim();
  if (slug && slug !== full) out.push([slug, false]);
  return out;
};

const _clubOnly = (key) => SPORT_CLUBS.has(key);

const _better = (a, b) => (TIER_RANK[a] ?? 9) < (TIER_RANK[b] ?? 9);

export const buildIndex = ({ teams = [], players = [], events = [], pairs = [], at = Date.now() } = {}) => {
  const idx = _empty();
  idx.at = at;
  for (const p of pairs) if (typeof p === "string") idx.pairs.add(p);
  for (const t of teams) {
    if (!t?.id || !t.name || !t.game) continue;
    const prev = idx.teams.get(t.id);
    const team = { id: t.id, name: t.name, acronym: t.acronym || "", slug: t.slug || "", game: t.game, image: t.image || "", tier: t.tier || "", seen: t.seen || 0 };
    if (prev) {
      team.tier = _better(prev.tier, team.tier) ? prev.tier : team.tier;
      team.seen = Math.max(prev.seen, team.seen);
    }
    idx.teams.set(t.id, team);
  }
  for (const team of idx.teams.values()) {
    const top = BARE_TIERS.has(team.tier);
    for (const [key, bare] of _teamKeys(team)) _addKey(idx.teamKeys, key, team.id, bare && (top || !_single(key)));
  }
  for (const p of players) {
    if (!p?.id || !p.name || !p.game) continue;
    idx.players.set(p.id, { id: p.id, name: p.name, teamId: p.teamId || null, game: p.game });
    _addKey(idx.playerKeys, norm(p.name), p.id, false);
  }
  const series = new Map();
  for (const e of events) {
    if (!e?.serie?.id || !e.game) continue;
    const s = series.get(e.serie.id) || {
      serieId: e.serie.id,
      game: e.game,
      name: e.event || e.league?.name || "",
      league: e.league || {},
      year: e.serie.year || null,
      tier: e.tier || "",
      beginAt: e.beginAt ?? null,
      endAt: e.endAt ?? null,
      tournaments: [],
    };
    if (_better(e.tier, s.tier)) s.tier = e.tier;
    if (e.beginAt && (!s.beginAt || e.beginAt < s.beginAt)) s.beginAt = e.beginAt;
    if (e.endAt && (!s.endAt || e.endAt > s.endAt)) s.endAt = e.endAt;
    if (e.id && !s.tournaments.some((t) => t.id === e.id)) {
      s.tournaments.push({ id: e.id, name: e.name || "", hasBracket: Boolean(e.hasBracket), beginAt: e.beginAt ?? null, endAt: e.endAt ?? null, status: e.status || "" });
    }
    series.set(e.serie.id, s);
  }
  for (const s of series.values()) {
    const leagueText = norm(`${s.league.name || ""} ${String(s.league.slug || "").replace(/-/g, " ")}`);
    const leagueWords = new Set(leagueText.split(" ").filter(Boolean));
    for (const [re, extra] of EVENT_ALIASES) if (re.test(leagueText) || re.test(norm(s.name))) extra.forEach((w) => leagueWords.add(w));
    const words = new Set([...leagueWords, ...norm(s.name).split(" ").filter(Boolean)]);
    if (s.year) words.add(String(s.year));
    idx.events.push({ ...s, words: [...words], leagueWords: [...leagueWords] });
  }
  return idx;
};

export const setIndex = (idx) => {
  _index = idx && idx.teams instanceof Map ? idx : buildIndex(idx || {});
};

const _lookup = (map, text, game, getter) => {
  const key = norm(text);
  const entry = key ? map.get(key) : null;
  if (!entry) return null;
  const items = [...entry.ids].map(getter).filter((x) => x && (!game || x.game === game));
  if (!items.length) return null;
  return { items, bare: entry.bare, club: _clubOnly(key), key };
};

export const findTeams = (text, game = null) => _lookup(_index.teamKeys, text, game, (id) => _index.teams.get(id));

export const findPlayers = (text, game = null) => _lookup(_index.playerKeys, text, game, (id) => _index.players.get(id));

export const knownPair = (as, bs) => as.some((a) => bs.some((b) => _index.pairs.has(_pair(a.id, b.id))));

const _eventScore = (e, now) => {
  const running = e.beginAt && e.beginAt <= now && (!e.endAt || e.endAt >= now) ? 0 : 1;
  const distance = Math.min(Math.abs((e.beginAt ?? now) - now), Math.abs((e.endAt ?? e.beginAt ?? now) - now));
  return [running, TIER_RANK[e.tier] ?? 9, distance];
};

const _cmp = (a, b) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
};

export const findEvents = (text, game = null, now = Date.now()) => {
  const want = norm(text)
    .split(" ")
    .filter((w) => w && !STOP.has(w));
  if (!want.length || want.join("").length < 2) return [];
  return _index.events
    .filter((e) => (!game || e.game === game) && want.every((w) => e.words.includes(w)) && want.some((w) => e.leagueWords.includes(w)))
    .map((e) => ({ e, score: _eventScore(e, now) }))
    .sort((a, b) => _cmp(a.score, b.score))
    .map((x) => x.e);
};

const _collect = (acc, game, list, seen) => {
  for (const m of list) {
    if (m.teams[0].id && m.teams[1].id) acc.pairs.add(_pair(m.teams[0].id, m.teams[1].id));
    for (const t of m.teams) {
      if (!t.id || !t.name) continue;
      const prev = acc.teams.get(t.id);
      if (!prev || _better(m.tier, prev.tier)) acc.teams.set(t.id, { ...t, game, tier: m.tier, seen: Math.max(prev?.seen || 0, seen) });
    }
    if (m.serie?.id && m.tournament?.id) {
      acc.events.push({
        id: m.tournament.id,
        name: m.tournament.name,
        hasBracket: m.tournament.hasBracket,
        tier: m.tier,
        game,
        league: m.league,
        serie: m.serie,
        event: m.event,
        beginAt: m.beginAt,
        endAt: m.beginAt,
        status: "",
      });
    }
  }
};

export const refreshIndex = async (doFetch, { force = false, signal } = {}) => {
  if (!hasKey()) return false;
  if (_loading) return _loading;
  if (!force && Date.now() - _lastTry < RETRY_MS) return false;
  _lastTry = Date.now();
  _loading = (async () => {
    const acc = { teams: new Map(), events: [], players: [], pairs: new Set() };
    for (const game of GAME_IDS) {
      const [tours, next, last] = await Promise.all([
        tournaments(doFetch, game, signal).catch(() => []),
        upcoming(doFetch, game, signal).catch(() => ({ list: [] })),
        past(doFetch, game, signal).catch(() => ({ list: [] })),
      ]);
      for (const t of tours) {
        acc.events.push(t);
        for (const team of t.teams) {
          const prev = acc.teams.get(team.id);
          if (!prev || _better(t.tier, prev.tier)) acc.teams.set(team.id, { ...team, game, tier: t.tier, seen: t.beginAt || 0 });
        }
      }
      _collect(acc, game, next.list, Date.now());
      _collect(acc, game, last.list, Date.now());
    }
    const rosterIds = [...acc.teams.values()]
      .filter((t) => ROSTER_TIERS.has(t.tier))
      .map((t) => t.id)
      .slice(0, MAX_ROSTER_TEAMS);
    const full = rosterIds.length ? await rosters(doFetch, rosterIds, signal).catch(() => []) : [];
    for (const team of full) {
      for (const p of team.players) if (p.active) acc.players.push({ id: p.id, name: p.name, teamId: team.id, game: team.game || acc.teams.get(team.id)?.game });
    }
    if (!acc.teams.size && !acc.events.length) return false;
    const snapshot = { teams: [...acc.teams.values()], players: acc.players, events: acc.events, pairs: [...acc.pairs], at: Date.now() };
    setIndex(buildIndex(snapshot));
    await cacheFor("index")?.set("snapshot", snapshot);
    return true;
  })()
    .catch((err) => {
      console.debug(`[trankil-esports-slot] index refresh failed: ${err?.message || err}`);
      return false;
    })
    .finally(() => {
      _loading = null;
    });
  return _loading;
};

export const warmIndex = async (doFetch) => {
  if (!hasKey()) return false;
  if (!_index.at) {
    const snap = await cacheFor("index")?.get("snapshot").catch(() => null);
    if (snap?.at) setIndex(buildIndex(snap));
  }
  if (Date.now() - _index.at > REFRESH_MS) return refreshIndex(doFetch);
  return true;
};

export const indexStale = () => Date.now() - _index.at > REFRESH_MS;

export const resetIndex = () => {
  _index = _empty();
  _loading = null;
  _lastTry = 0;
};
