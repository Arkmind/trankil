const _search = (base) => (name) => `${base}${encodeURIComponent(name)}`;
const _liquipedia = (wiki) => _search(`https://liquipedia.net/${wiki}/index.php?search=`);

export const GAMES = Object.freeze({
  cs2: {
    id: "cs2",
    badge: "CS2",
    name: "CS2",
    full: "Counter-Strike 2",
    prefix: "csgo",
    slug: "cs-go",
    unit: "map",
    wiki: "counterstrike",
    stats: _search("https://www.hltv.org/search?query="),
    aliases: ["cs2", "cs 2", "cs", "csgo", "cs go", "cs:go", "counter-strike", "counter strike", "counterstrike", "counter-strike 2", "counter strike 2"],
  },
  valorant: {
    id: "valorant",
    badge: "VAL",
    name: "Valorant",
    full: "Valorant",
    prefix: "valorant",
    slug: "valorant",
    unit: "map",
    wiki: "valorant",
    stats: _search("https://www.vlr.gg/search/?q="),
    aliases: ["valorant", "valo"],
  },
  rl: {
    id: "rl",
    badge: "RL",
    name: "Rocket League",
    full: "Rocket League",
    prefix: "rl",
    slug: "rl",
    unit: "game",
    wiki: "rocketleague",
    stats: _liquipedia("rocketleague"),
    aliases: ["rocket league", "rl"],
  },
  lol: {
    id: "lol",
    badge: "LoL",
    name: "LoL",
    full: "League of Legends",
    prefix: "lol",
    slug: "league-of-legends",
    unit: "game",
    wiki: "leagueoflegends",
    stats: _liquipedia("leagueoflegends"),
    aliases: ["lol", "league of legends"],
  },
  dota2: {
    id: "dota2",
    badge: "D2",
    name: "Dota 2",
    full: "Dota 2",
    prefix: "dota2",
    slug: "dota-2",
    unit: "game",
    wiki: "dota2",
    stats: _liquipedia("dota2"),
    aliases: ["dota 2", "dota2", "dota"],
  },
});

export const GAME_IDS = Object.keys(GAMES);

const BY_SLUG = new Map(Object.values(GAMES).map((g) => [g.slug, g.id]));

export const gameOfSlug = (slug) => BY_SLUG.get(String(slug || "")) || null;

const _escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const ALIAS_LIST = Object.values(GAMES)
  .flatMap((g) => g.aliases.map((a) => [a, g.id]))
  .sort((a, b) => b[0].length - a[0].length);

export const GAME_ALIAS = new Map(ALIAS_LIST);

export const GAME_RE = ALIAS_LIST.map(([a]) => _escapeRe(a)).join("|");

export const liquipediaSearch = (game, name) => _liquipedia(GAMES[game]?.wiki || "commons")(name);
