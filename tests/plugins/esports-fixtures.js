// PandaScore-shaped records (field for field as in developers.pandascore.co's match, team, player, bracket and standing
// schemas) and Liquipedia wikitext recorded from the two Portal:Maps pages. Scores and timings are test data.

export const HOUR = 60 * 60 * 1000;
const MODIFIED = "2026-12-20T10:00:00Z";
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");

export const VIDEOGAMES = {
  cs2: { id: 3, name: "Counter-Strike", slug: "cs-go" },
  valorant: { id: 26, name: "Valorant", slug: "valorant" },
  lol: { id: 1, name: "LoL", slug: "league-of-legends" },
  dota2: { id: 4, name: "Dota 2", slug: "dota-2" },
  rl: { id: 22, name: "Rocket League", slug: "rl" },
};

export const psTeam = (id, name, acronym, location = "FR") => ({
  acronym,
  dark_mode_image_url: null,
  id,
  image_url: `https://cdn-api.pandascore.co/images/team/image/${id}/${acronym.toLowerCase()}.png`,
  location,
  modified_at: MODIFIED,
  name,
  slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
});

export const psPlayer = (id, name, extra = {}) => ({
  active: true,
  age: null,
  birthday: null,
  first_name: null,
  id,
  image_url: null,
  last_name: null,
  modified_at: MODIFIED,
  name,
  nationality: null,
  role: null,
  slug: name.toLowerCase(),
  ...extra,
});

export const TEAMS = {
  vitality: psTeam(3455, "Team Vitality", "VIT"),
  spirit: psTeam(124530, "Team Spirit", "TS", "RU"),
  liquid: psTeam(3213, "Team Liquid", "TL", "US"),
  heroic: psTeam(3246, "Heroic", "HER", "DK"),
  kc: psTeam(128268, "Karmine Corp", "KC"),
  g2lol: psTeam(88, "G2 Esports", "G2", "DE"),
  fnatic: psTeam(126713, "FNATIC", "FNC", "GB"),
  kcval: psTeam(130221, "Karmine Corp", "KC"),
  falcons: psTeam(133419, "Team Falcons", "FLCN", "SA"),
  falconsRl: psTeam(133420, "Team Falcons", "FLCN", "SA"),
  bds: psTeam(127000, "Team BDS", "BDS", "CH"),
  furia: psTeam(127100, "FURIA", "FUR", "BR"),
  tundra: psTeam(126000, "Tundra Esports", "TUN", "GB"),
  flamengo: psTeam(129000, "Flamengo Esports", "FLA", "BR"),
};

const STREAMS = [
  { embed_url: "https://player.twitch.tv/?channel=eslcs", language: "en", main: true, official: true, raw_url: "https://www.twitch.tv/eslcs" },
  { embed_url: "https://www.youtube.com/embed/live_stream?channel=x", language: "en", main: false, official: true, raw_url: "https://www.youtube.com/@ESLCS/live" },
  { embed_url: "https://player.twitch.tv/?channel=otplol_", language: "fr", main: false, official: false, raw_url: "https://www.twitch.tv/otplol_" },
];

export const LEAGUES = {
  iem: { id: 4562, name: "IEM", slug: "cs-go-iem", url: "https://pro.eslgaming.com/tour/cs/" },
  worlds: { id: 297, name: "World Championship", slug: "league-of-legends-world-championship", url: "https://lolesports.com/" },
  vct: { id: 4531, name: "VCT", slug: "valorant-champions-tour", url: "https://valorantesports.com/" },
  rlcs: { id: 4440, name: "RLCS", slug: "rl-rlcs", url: null },
  dpc: { id: 4664, name: "PGL Wallachia", slug: "dota-2-pgl-wallachia", url: null },
};

export const SERIES = {
  katowice: { id: 9001, full_name: "Katowice 2027", name: "Katowice", year: 2027, season: null },
  worlds: { id: 9100, full_name: "2026", name: "", year: 2026, season: null },
  masters: { id: 9200, full_name: "Masters Santiago 2027", name: "Masters Santiago", year: 2027, season: null },
  rlcs: { id: 9300, full_name: "Major 1 2027", name: "Major 1", year: 2027, season: null },
  wallachia: { id: 9400, full_name: "Season 7 2027", name: "Season 7", year: 2027, season: "7" },
};

export const psMatch = ({
  id,
  game = "cs2",
  status = "running",
  teams,
  scores = [0, 0],
  games = [],
  begin = Date.now() - HOUR,
  name,
  bo = 3,
  tier = "s",
  league = LEAGUES.iem,
  serie = SERIES.katowice,
  tournament = { id: 20001, name: "Playoffs", has_bracket: true },
  streams = STREAMS,
  winner = null,
}) => ({
  begin_at: status === "not_started" ? null : iso(begin),
  detailed_stats: false,
  draw: false,
  end_at: status === "finished" ? iso(begin + 2 * HOUR) : null,
  forfeit: false,
  game_advantage: null,
  games: games.map((g, i) => ({
    begin_at: null,
    complete: g.status === "finished",
    detailed_stats: false,
    end_at: null,
    finished: g.status === "finished",
    forfeit: false,
    id: id * 10 + i,
    length: null,
    match_id: id,
    position: i + 1,
    status: g.status,
    winner: { id: g.winner ?? null, type: "Team" },
    winner_type: "Team",
  })),
  id,
  league: { ...league, image_url: null, modified_at: MODIFIED },
  league_id: league.id,
  live: { opens_at: null, supported: false, url: null },
  match_type: "best_of",
  modified_at: MODIFIED,
  name: name ?? `Semifinal: ${teams[0]?.acronym ?? "TBD"} vs ${teams[1]?.acronym ?? "TBD"}`,
  number_of_games: bo,
  opponents: teams.filter(Boolean).map((t) => ({ opponent: t, type: "Team" })),
  original_scheduled_at: iso(begin),
  rescheduled: false,
  results: teams.filter(Boolean).map((t, i) => ({ score: scores[i], team_id: t.id })),
  scheduled_at: iso(begin),
  serie: { begin_at: null, end_at: null, league_id: league.id, modified_at: MODIFIED, slug: `serie-${serie.id}`, winner_id: null, winner_type: "Team", ...serie },
  serie_id: serie.id,
  slug: `match-${id}`,
  status,
  streams_list: streams,
  tournament: {
    begin_at: null,
    country: null,
    detailed_stats: false,
    end_at: null,
    has_bracket: tournament.has_bracket,
    id: tournament.id,
    league_id: league.id,
    live_supported: false,
    modified_at: MODIFIED,
    name: tournament.name,
    prizepool: null,
    region: "WEU",
    serie_id: serie.id,
    slug: `tournament-${tournament.id}`,
    tier,
    type: "offline",
    winner_id: null,
    winner_type: "Team",
  },
  tournament_id: tournament.id,
  videogame: VIDEOGAMES[game],
  videogame_title: game === "cs2" ? { id: 13, name: "Counter-Strike 2", slug: "cs-2", videogame_id: 3 } : null,
  videogame_version: null,
  winner: winner ? teams.find((t) => t?.id === winner) : null,
  winner_id: winner,
  winner_type: "Team",
});

export const CS_LIVE = psMatch({
  id: 1100001,
  teams: [TEAMS.vitality, TEAMS.spirit],
  scores: [1, 0],
  games: [{ status: "finished", winner: TEAMS.vitality.id }, { status: "running" }, { status: "not_started" }],
});

export const CS_PAST = psMatch({
  id: 1100000,
  status: "finished",
  teams: [TEAMS.vitality, TEAMS.liquid],
  scores: [2, 1],
  begin: Date.now() - 30 * HOUR,
  games: [{ status: "finished", winner: TEAMS.vitality.id }, { status: "finished", winner: TEAMS.liquid.id }, { status: "finished", winner: TEAMS.vitality.id }],
  winner: TEAMS.vitality.id,
  name: "Quarterfinal 2: VIT vs TL",
});

export const CS_NEXT = psMatch({
  id: 1100002,
  status: "not_started",
  teams: [TEAMS.vitality, TEAMS.falcons],
  scores: [0, 0],
  begin: Date.now() + 3 * HOUR,
  name: "Grand final: VIT vs FLCN",
  bo: 5,
});

export const VAL_FINAL = psMatch({
  id: 1200000,
  game: "valorant",
  status: "finished",
  teams: [TEAMS.kcval, TEAMS.bds],
  scores: [3, 2],
  bo: 5,
  begin: Date.now() - 5 * HOUR,
  league: LEAGUES.vct,
  serie: SERIES.masters,
  tournament: { id: 20200, name: "Playoffs", has_bracket: true },
  games: [
    { status: "finished", winner: TEAMS.kcval.id },
    { status: "finished", winner: TEAMS.bds.id },
    { status: "finished", winner: TEAMS.kcval.id },
    { status: "finished", winner: TEAMS.bds.id },
    { status: "finished", winner: TEAMS.kcval.id },
  ],
  winner: TEAMS.kcval.id,
  name: "Grand final: KC vs BDS",
});

export const LOL_LIVE = psMatch({
  id: 1300000,
  game: "lol",
  teams: [TEAMS.kc, TEAMS.g2lol],
  scores: [1, 1],
  bo: 5,
  league: LEAGUES.worlds,
  serie: SERIES.worlds,
  tournament: { id: 20300, name: "Main Event", has_bracket: true },
  games: [{ status: "finished", winner: TEAMS.kc.id }, { status: "finished", winner: TEAMS.g2lol.id }, { status: "running" }, { status: "not_started" }, { status: "not_started" }],
  name: "Final: KC vs G2",
});

export const RL_LIVE = psMatch({
  id: 1400000,
  game: "rl",
  teams: [TEAMS.falconsRl, TEAMS.furia],
  scores: [3, 2],
  bo: 7,
  league: LEAGUES.rlcs,
  serie: SERIES.rlcs,
  tournament: { id: 20400, name: "Playoffs", has_bracket: true },
  games: [
    { status: "finished", winner: TEAMS.falconsRl.id },
    { status: "finished", winner: TEAMS.furia.id },
    { status: "finished", winner: TEAMS.falconsRl.id },
    { status: "finished", winner: TEAMS.furia.id },
    { status: "finished", winner: TEAMS.falconsRl.id },
    { status: "running" },
    { status: "not_started" },
  ],
  streams: [{ embed_url: "https://player.twitch.tv/?channel=rocketleague", language: "en", main: true, official: true, raw_url: "https://www.twitch.tv/rocketleague" }],
});

export const DOTA_LIVE = psMatch({
  id: 1500000,
  game: "dota2",
  teams: [TEAMS.tundra, TEAMS.liquid],
  scores: [0, 0],
  bo: 3,
  league: LEAGUES.dpc,
  serie: SERIES.wallachia,
  tournament: { id: 20500, name: "Group Stage", has_bracket: false },
  games: [{ status: "running" }, { status: "not_started" }, { status: "not_started" }],
});

export const FULL_VITALITY = {
  ...TEAMS.vitality,
  current_videogame: VIDEOGAMES.cs2,
  players: [
    psPlayer(17497, "apEX", { first_name: "Dan", last_name: "Madesclaire", nationality: "FR" }),
    psPlayer(17500, "ZywOo", { first_name: "Mathieu", last_name: "Herbaut", nationality: "FR" }),
    psPlayer(17501, "flameZ", { nationality: "IL" }),
    psPlayer(17502, "mezii", { nationality: "GB" }),
    psPlayer(17503, "ropz", { nationality: "EE" }),
    psPlayer(17504, "benched", { active: false }),
  ],
};

export const ZYWOO = {
  ...psPlayer(17500, "ZywOo", { first_name: "Mathieu", last_name: "Herbaut", nationality: "FR" }),
  current_team: TEAMS.vitality,
  current_videogame: VIDEOGAMES.cs2,
};

export const BRACKET = [
  { id: 1, name: "Quarterfinal 1: VIT vs TL", status: "finished", a: TEAMS.vitality, b: TEAMS.liquid, s: [2, 0], w: TEAMS.vitality.id, prev: [] },
  { id: 2, name: "Quarterfinal 2: TS vs HER", status: "finished", a: TEAMS.spirit, b: TEAMS.heroic, s: [2, 1], w: TEAMS.spirit.id, prev: [] },
  { id: 3, name: "Quarterfinal 3: FLCN vs FUR", status: "finished", a: TEAMS.falcons, b: TEAMS.furia, s: [2, 1], w: TEAMS.falcons.id, prev: [] },
  { id: 4, name: "Quarterfinal 4: BDS vs FNC", status: "finished", a: TEAMS.bds, b: TEAMS.fnatic, s: [0, 2], w: TEAMS.fnatic.id, prev: [] },
  { id: 5, name: "Semifinal 1: VIT vs TS", status: "running", a: TEAMS.vitality, b: TEAMS.spirit, s: [1, 0], w: null, prev: [1, 2] },
  { id: 6, name: "Semifinal 2: FLCN vs FNC", status: "not_started", a: TEAMS.falcons, b: TEAMS.fnatic, s: [0, 0], w: null, prev: [3, 4], at: Date.now() + 20 * HOUR },
  { id: 7, name: "Grand final: TBD vs TBD", status: "not_started", a: null, b: null, s: [], w: null, prev: [5, 6], at: Date.now() + 44 * HOUR },
].map((m) => {
  const base = psMatch({ id: 1600000 + m.id, status: m.status, teams: [m.a, m.b], scores: m.s, winner: m.w, name: m.name, begin: m.at ?? Date.now() - (8 - m.id) * HOUR });
  const { league, league_id, serie, serie_id, tournament, videogame, videogame_title, videogame_version, winner, ...rest } = base;
  return { ...rest, previous_matches: m.prev.map((p) => ({ match_id: 1600000 + p, type: "winner" })) };
});

export const STANDINGS = [
  { rank: 1, team: TEAMS.kcval, wins: 3, losses: 0, total: 3, game_wins: 6, game_losses: 1, game_ties: 0 },
  { rank: 2, team: TEAMS.bds, wins: 2, losses: 1, total: 3, game_wins: 4, game_losses: 3, game_ties: 0 },
  { rank: 3, team: TEAMS.heroic, wins: 1, losses: 2, total: 3, game_wins: 3, game_losses: 4, game_ties: 0 },
  { rank: 4, team: TEAMS.fnatic, wins: 0, losses: 3, total: 3, game_wins: 1, game_losses: 6, game_ties: 0 },
];

export const INDEX = {
  teams: [
    { ...TEAMS.vitality, game: "cs2", tier: "s" },
    { ...TEAMS.spirit, game: "cs2", tier: "s" },
    { ...TEAMS.liquid, game: "cs2", tier: "s" },
    { ...TEAMS.heroic, game: "cs2", tier: "a" },
    { ...TEAMS.falcons, game: "cs2", tier: "s" },
    { ...TEAMS.kc, game: "lol", tier: "s" },
    { ...TEAMS.g2lol, game: "lol", tier: "s" },
    { ...TEAMS.fnatic, game: "lol", tier: "s" },
    { ...TEAMS.kcval, game: "valorant", tier: "s" },
    { ...TEAMS.bds, game: "valorant", tier: "s" },
    { ...TEAMS.furia, game: "rl", tier: "s" },
    { ...TEAMS.tundra, game: "dota2", tier: "s" },
    { ...TEAMS.flamengo, game: "lol", tier: "b" },
    { ...TEAMS.falconsRl, game: "rl", tier: "s" },
  ].map(({ image_url, ...t }) => ({ ...t, image: image_url })),
  players: [
    { id: 17500, name: "ZywOo", teamId: TEAMS.vitality.id, game: "cs2" },
    { id: 17497, name: "apEX", teamId: TEAMS.vitality.id, game: "cs2" },
  ],
  events: [
    { id: 20001, name: "Playoffs", hasBracket: true, tier: "s", game: "cs2", league: LEAGUES.iem, serie: { id: 9001, name: "Katowice 2027", year: 2027 }, event: "IEM Katowice 2027", beginAt: Date.now() - 48 * HOUR, endAt: Date.now() + 48 * HOUR, status: "running" },
    { id: 20002, name: "Group A", hasBracket: false, tier: "s", game: "cs2", league: LEAGUES.iem, serie: { id: 9001, name: "Katowice 2027", year: 2027 }, event: "IEM Katowice 2027", beginAt: Date.now() - 120 * HOUR, endAt: Date.now() - 60 * HOUR, status: "past" },
    { id: 20300, name: "Main Event", hasBracket: true, tier: "s", game: "lol", league: LEAGUES.worlds, serie: { id: 9100, name: "2026", year: 2026 }, event: "World Championship 2026", beginAt: Date.now() - 300 * HOUR, endAt: Date.now() + 24 * HOUR, status: "running" },
    { id: 20210, name: "Group A", hasBracket: false, tier: "s", game: "valorant", league: LEAGUES.vct, serie: { id: 9200, name: "Masters Santiago 2027", year: 2027 }, event: "VCT Masters Santiago 2027", beginAt: Date.now() - 96 * HOUR, endAt: Date.now() - 24 * HOUR, status: "past" },
    { id: 20211, name: "Group B", hasBracket: false, tier: "s", game: "valorant", league: LEAGUES.vct, serie: { id: 9200, name: "Masters Santiago 2027", year: 2027 }, event: "VCT Masters Santiago 2027", beginAt: Date.now() - 96 * HOUR, endAt: Date.now() - 24 * HOUR, status: "past" },
    { id: 20200, name: "Playoffs", hasBracket: true, tier: "s", game: "valorant", league: LEAGUES.vct, serie: { id: 9200, name: "Masters Santiago 2027", year: 2027 }, event: "VCT Masters Santiago 2027", beginAt: Date.now() - 20 * HOUR, endAt: Date.now() + 60 * HOUR, status: "running" },
  ],
  pairs: [`${TEAMS.vitality.id}:${TEAMS.spirit.id}`, `${TEAMS.heroic.id}:${TEAMS.liquid.id}`],
};

export const CS2_MAPS_WIKITEXT = `{{DISPLAYTITLE:Counter-Strike 2 Maps}}
{{Tabs static
|name1=Counter-Strike 2|link1=Portal:Maps/CS2
|This=1
}}

==Active Duty Map Pool==
<gallery mode="packed-overlay" heights="200px" perrow=fluid>
File:CS2 de ancient.png|link=Ancient/cs2|<span style="font-size:150%">Ancient</span>
File:CS2 de anubis.png|link=Anubis/cs2|<span style="font-size:150%">Anubis</span>
File:CS2 de cache.png|link=Cache/cs2|<span style="font-size:150%">Cache</span>
File:CS2 Dust 2 A Site.jpg|link=Dust_2/cs2|<span style="font-size:150%">Dust II</span>
File:CS2 de inferno.png|link=Inferno/cs2|<span style="font-size:150%">Inferno</span>
File:CS2 de mirage.png|link=Mirage/cs2|<span style="font-size:150%">Mirage</span>
File:CS2 de nuke.png|link=Nuke/cs2|<span style="font-size:150%">Nuke</span>
</gallery>

==Reserve Map Pool==
<gallery mode="packed-overlay" heights="200px" perrow=fluid></span>
File:CS2 de overpass.png|link=Overpass/cs2|<span style="font-size:150%">Overpass</span>
File:CS2 de train.png|link=Train/cs2|<span style="font-size:150%">Train</span>
</gallery>
`;

export const VALORANT_MAPS_WIKITEXT = `__TOC__
==Competitive Map Pool History==
{{box|start}}
<div style="width:1000px">{{MapPoolTimeline|height=550
	|map1=Bind
	|map1start=2020-06-23
}}</div>
{{box|break}}<br>
:'''Current Competitive Map Pool:'''
:* [[Abyss]]
:* [[Bind]]
:* [[Corrode]]
:* [[Haven]]
:* [[Lotus]]
:* [[Summit]]
:* [[Sunset]]
{{box|end}}

==All Maps==
<gallery mode="packed-overlay" heights="200px">
File:Ascent Map.png|link=Ascent|<span style="font-size:150%">Ascent</span>
</gallery>
`;

export const wikiReply = (title, content) => ({
  batchcomplete: true,
  query: { pages: [{ pageid: 1066, ns: 134, title, revisions: [{ slots: { main: { contentmodel: "wikitext", contentformat: "text/x-wiki", content } } }] }] },
});
