import { fold } from "../_kit/kit.js";
import { GAME_ALIAS, GAME_RE } from "./games.js";
import { findEvents, findPlayers, findTeams, knownPair } from "./names.js";

const MAX_QUERY = 80;
const LINK = "(?: (?:of|for|de|du|des|d|la|le|les|l))*";

const FIXED_EN = new Set([
  "my teams", "my esport teams", "my followed teams", "followed teams", "teams i follow", "my esport", "esport spoilers",
  "esport spoiler", "esport spoiler free", "spoiler free esport", "esport without spoilers", "esport no spoilers",
  "hide esport scores", "esport spoiler mode", "esport spoiler free mode",
]);
const FIXED_FR = new Set([
  "mes equipes", "mes equipes esport", "mes equipes suivies", "equipes suivies", "les equipes que je suis",
  "mode sans spoiler", "esport sans spoiler", "esport sans spoilers", "esport sans spoil", "sans spoiler esport",
  "cacher les scores esport", "masquer les scores esport", "mode anti spoiler esport", "esport mode sans spoiler",
  "mode sans spoil", "esport anti spoiler",
]);

const DAY_END = / (today|tonight|tomorrow|aujourd hui|aujourdhui|ce soir|cette nuit|demain|du jour|de ce soir|d aujourd hui|de demain)$/;
const DAY_START = /^(today s|todays|today|tonight s|tonights|tonight|tomorrow s|tomorrows|tomorrow) /;
const TOMORROW = /^(?:tomorrow|tomorrow s|tomorrows|demain|de demain)$/;
const DAY_FR = /^(?:aujourd hui|aujourdhui|ce soir|cette nuit|demain|du jour|de ce soir|d aujourd hui|de demain)$/;
const NOUN = /(?:^| )(matches|matchs|match|games|schedule|fixtures|calendar|calendrier|programme|planning|agenda|rencontres)(?= |$)/;
const NOUN_FR = new Set(["matchs", "calendrier", "programme", "rencontres"]);
const NOUN_EN = new Set(["matches", "games", "schedule", "fixtures", "calendar"]);
const LEAD = /^(?:what are the |what are |which |quels sont les |quels sont |quels |quelles |quel est le |show me the |show me |the |les |des |le |la |liste des |la liste des )/;
const LEAD_FR = /^(?:quels|quelles|quel|les|des|le|la|liste)\b/;
const CONNECT = /(?:^| )(?:d|de|du|des|en|in|of|l|on|for|pour|sur)(?= |$)/g;
const CONNECT_FR = /(?:^| )(?:d|de|du|des|en|l|pour|sur)(?= |$)/;

const MAP_TERMS =
  "map pool|maps pool|pool de maps|pool de cartes|pool des maps|pool des cartes|pool maps|active duty map pool|active duty maps|active duty pool|active duty|" +
  "map rotation|rotation des maps|liste des maps|liste des cartes|maps|cartes|map list";
const MAPS_RE = new RegExp(
  `^(?:the |le |la |les |current |actuel |actuelle |active |competitive |ranked )*(?:(?<g1>${GAME_RE}) )?(?<term>${MAP_TERMS})(?: (?:de|du|d|on|in|for|sur|en|of))?(?: (?<g2>${GAME_RE}))?(?: (?<when>actuel|actuelle|actuels|actuelles|current|now|competitive|competitif|competitive|ranked|pro|du moment))?$`,
);

const WATCH_HEAD =
  /^(?<w>where to watch|where can i watch|how to watch|how can i watch|watch|live stream of|live stream|streams of|stream of|streams for|stream for|ou regarder|ou voir|ou suivre|comment regarder|comment voir|comment suivre|regarder|sur quelle chaine regarder|sur quelle chaine voir|sur quelle chaine|quelle chaine pour|streams de|stream de|stream du|stream des|diffusion de|diffusion du|diffusion des)(?: (?:the|le|la|les|l))? (?<rest>.+)$/;
const WATCH_TAIL = /^(?<rest>.+?) (?<w>streams|stream|live stream|streaming|en streaming|where to watch|ou regarder|broadcast|diffusion|chaine|tv)$/;
const WATCH_FR = /^(?:ou |comment |regarder|sur quelle|quelle chaine|stream de|stream du|stream des|streams de|diffusion|en streaming|chaine)/;

const BRACKET_HEAD = new RegExp(
  `^(?:the |le |la |les )?(?<w>bracket|brackets|playoff bracket|playoffs|playoff|tableau des playoffs|tableau final|tableau de la phase finale|tableau|arbre des playoffs|arbre|phase finale)${LINK} (?<rest>.+)$`,
);
const BRACKET_TAIL = /^(?<rest>.+?) (?<w>bracket|brackets|playoff bracket|playoffs|playoff|tableau|arbre|phase finale|knockout stage)$/;
const BRACKET_FR = /^(?:tableau|arbre|phase finale)/;

const GROUP_LETTER = /(?:^| )(?:group|groupe|poule) ([a-h])(?= |$)/;
const GROUP_HEAD = new RegExp(
  `^(?:the |le |la |les )?(?<w>group stage|groups|group|standings|table|classements|classement|phase de groupes|groupes|groupe|poules|poule)${LINK} (?<rest>.+)$`,
);
const GROUP_TAIL = /^(?<rest>.+?) (?<w>group stage|groups|group|standings|table|classements|classement|phase de groupes|groupes|groupe|poules)$/;
const GROUP_FR = /^(?:classement|groupe|poule|phase de groupes)/;

const FEED_HEAD = new RegExp(`^(?:the |le |la |les )?(?<w>killfeed|kill feed|kills|frags|rounds|manches|timeline)${LINK} (?<rest>.+)$`);
const FEED_TAIL = /^(?<rest>.+?) (?<w>killfeed|kill feed|kills|frags|rounds|round by round|manches|timeline|feed|scoreboard|play by play|kill log)$/;
const ROUNDS = /^(?:rounds|round by round|manches)$/;

const TIME_END =
  / (?<w>today|tonight|now|live|right now|in live|aujourd hui|aujourdhui|ce soir|en direct|en live|maintenant|demain|demain soir|tomorrow|yesterday|hier|hier soir|this week|cette semaine|ce week end|this weekend)$/;
const TIME_FR = /^(?:aujourd hui|aujourdhui|ce soir|en direct|en live|maintenant|demain|demain soir|hier|hier soir|cette semaine|ce week end)$/;
const TIME_EN = /^(?:today|tonight|now|right now|tomorrow|yesterday|this week|this weekend|in live)$/;
const TIME_NEXT = /^(?:today|tonight|aujourd hui|aujourdhui|ce soir|demain|demain soir|tomorrow|this week|cette semaine|ce week end|this weekend)$/;
const TIME_LAST = /^(?:yesterday|hier|hier soir)$/;
const TIME_LIVE = /^(?:now|live|right now|in live|en direct|en live|maintenant)$/;

const QUESTION = [
  [/^qui a gagne (?:le match |la serie |la finale )?(?:entre )?/, "last"],
  [/^(?:c est quand|quand est|quand a lieu|quand commence) (?:le |la )?(?:prochain |prochaine )?(?:match |serie )?(?:de |du |des |d |entre )?/, "next"],
  [/^(?:a quelle heure|quand|contre qui) (?:joue|jouent|joue t il|joue t elle) (?:le |la |les |l )?/, "next"],
  [/^(?:when (?:do|does|is|are)|what time (?:do|does|is)) (?:the )?/, "next"],
];
const Q_TAIL = / (?:joue|jouent)(?: (?:quand|a quelle heure|ce soir|aujourd hui|demain))?$| (?:play|plays|playing)(?: (?:next|today|tonight))?$/;

const MATCH_HEAD = new RegExp(
  `^(?:le |la |les |the )?(?<w>live score|livescore|score en direct|scores|score|results|result|resultats|resultat|next match|last match|prochain match|prochains matchs|dernier match|derniers matchs|matchs|match|live|direct)${LINK} (?<rest>.+)$`,
);
const MATCH_TAIL = /^(?<rest>.+?) (?<w>live score|livescore|scores|score|results|result|resultats|resultat|next match|last match|prochain match|dernier match|matches|matchs|match|live|game|series)$/;
const TEAM_HEAD = new RegExp(`^(?:l |the )?(?<w>team|equipe|roster|effectif|lineup|line up|composition)${LINK} (?<rest>.+)$`);
const TEAM_TAIL = /^(?<rest>.+?) (?<w>roster|team|equipe|effectif|lineup|line up|esport|org|organisation|organization)$/;
const PLAYER_HEAD = new RegExp(`^(?:le |the )?(?<w>player|joueur|joueuse|pro player|stats|statistiques)${LINK} (?<rest>.+)$`);
const PLAYER_TAIL = /^(?<rest>.+?) (?<w>player|joueur|joueuse|pro player|stats|statistiques|pro)$/;
const SEP = / (?:vs|v|versus|contre|face a|face au|x|et|-|–|—|against) /;
const SEP_FR = /^ (?:contre|face a|face au|et) $/;
const FR_HEAD = new Set(["resultats", "resultat", "prochain match", "prochains matchs", "dernier match", "derniers matchs", "matchs", "score en direct", "direct", "equipe", "effectif", "composition", "joueur", "joueuse", "statistiques"]);
const EN_HEAD = new Set(["results", "result", "next match", "last match", "player", "pro player", "lineup", "line up"]);
const WANT = { "next match": "next", "prochain match": "next", "prochains matchs": "next", "last match": "last", "dernier match": "last", "derniers matchs": "last", results: "last", result: "last", resultats: "last", resultat: "last" };

const ARTICLE = /^(?:the |le |la |les |l )/;

const _key = (q) =>
  q
    .replace(/[-'’]/g, " ")
    .replace(/\be ?sports?\b/g, "esport")
    .replace(/\s+/g, " ")
    .trim();

const _strip = (s) => s.replace(ARTICLE, "").trim();

const _game = (text) => GAME_ALIAS.get(text) || null;

const _fixed = (k) => {
  if (FIXED_EN.has(k)) return { view: "follow", lang: "en" };
  if (FIXED_FR.has(k)) return { view: "follow", lang: "fr" };
  return null;
};

const _today = (k) => {
  let rest = k;
  let fr = false;
  let en = false;
  let day = "";
  for (let i = 0; i < 2; i++) {
    const lead = rest.match(LEAD);
    if (!lead) break;
    if (LEAD_FR.test(lead[0])) fr = true;
    else en = true;
    rest = rest.slice(lead[0].length);
  }
  const start = rest.match(DAY_START);
  if (start) {
    day = start[1];
    en = true;
    rest = rest.slice(start[0].length);
  }
  const end = rest.match(DAY_END);
  if (end) {
    day = end[1];
    if (DAY_FR.test(day)) fr = true;
    else en = true;
    rest = rest.slice(0, end.index);
  }
  const noun = rest.match(NOUN);
  if (noun) {
    if (NOUN_FR.has(noun[1])) fr = true;
    if (NOUN_EN.has(noun[1])) en = true;
    rest = `${rest.slice(0, noun.index)} ${rest.slice(noun.index + noun[0].length)}`;
  }
  let esport = false;
  rest = rest.replace(/(?:^| )esport(?= |$)/g, () => {
    esport = true;
    return " ";
  });
  if (CONNECT_FR.test(rest)) fr = true;
  rest = rest.replace(CONNECT, " ").replace(/\s+/g, " ").trim();
  const game = rest ? _game(rest) : null;
  if (rest && !game) return null;
  if (!(esport || game) || !(day || noun)) return null;
  return { view: "today", lang: fr ? "fr" : en ? "en" : "", game, day: TOMORROW.test(day) ? "tomorrow" : "today" };
};

const _maps = (k) => {
  const m = k.match(MAPS_RE);
  if (!m) return null;
  const { g1, g2, term, when } = m.groups;
  const game = _game(g1 || g2 || "") || (/^active duty/.test(term) ? "cs2" : null);
  if (!game || !["cs2", "valorant"].includes(game)) return null;
  const fr = /^(?:pool|liste|rotation des|cartes)/.test(term) || /^(?:actuel|competitif|du moment)/.test(when || "") || /^(?:le |la |les )/.test(k);
  const en = /^(?:map|maps pool|active duty)/.test(term) || /^(?:current|now|competitive)/.test(when || "") || /^the /.test(k);
  return { view: "maps", lang: fr ? "fr" : en && term !== "maps" ? "en" : "", game };
};

const _event = (text) => {
  const target = _strip(text);
  const [game, words] = _qualifier(target);
  const events = findEvents(words, game);
  return events.length ? { event: events[0], game } : null;
};

const _qualifier = (text) => {
  const end = text.match(new RegExp(`^(.+?) (${GAME_RE})$`));
  if (end && _game(end[2])) return [_game(end[2]), end[1]];
  const start = text.match(new RegExp(`^(${GAME_RE}) (.+)$`));
  if (start && _game(start[1])) return [_game(start[1]), start[2]];
  return [null, text];
};

const _watch = (k) => {
  const m = k.match(WATCH_HEAD) || k.match(WATCH_TAIL);
  if (!m) return null;
  const { w, rest } = m.groups;
  const lang = WATCH_FR.test(w) ? "fr" : /^(?:where|how|watch|live stream|streams of|stream of|streams for|stream for|broadcast|tv)/.test(w) ? "en" : "";
  const event = _event(rest);
  if (event) return { view: "watch", lang, event: event.event };
  const teams = _teams(_strip(rest), { keyword: true });
  return teams ? { view: "watch", lang, teams: teams.teams, game: teams.game } : null;
};

const _bracket = (k) => {
  const m = k.match(BRACKET_HEAD) || k.match(BRACKET_TAIL);
  if (!m) return null;
  const event = _event(m.groups.rest);
  if (!event) return null;
  const fr = BRACKET_FR.test(m.groups.w) || /^(?:le |la |les )/.test(k) || / (?:de|du|des|d) /.test(k);
  return { view: "bracket", lang: fr ? "fr" : /^(?:the |playoff bracket)/.test(k) ? "en" : "", event: event.event };
};

const _groups = (k) => {
  const letter = k.match(GROUP_LETTER);
  const base = letter ? `${k.slice(0, letter.index)} ${k.slice(letter.index + letter[0].length)}`.replace(/\s+/g, " ").trim() : k;
  const m = base.match(GROUP_HEAD) || base.match(GROUP_TAIL);
  const rest = m ? m.groups.rest : letter ? base : null;
  if (!rest) return null;
  const event = _event(rest);
  if (!event) return null;
  const word = m?.groups.w || "";
  const fr = GROUP_FR.test(word) || /(?:^| )(?:groupe|poule)(?: |$)/.test(k) || /^(?:le |la |les )/.test(k) || / (?:de|du|des|d) /.test(k);
  const en = /^(?:group|groups|group stage|standings|table)$/.test(word) || /(?:^| )group(?: |$)/.test(k);
  return { view: "groups", lang: fr ? "fr" : en ? "en" : "", event: event.event, group: letter ? letter[1] : "" };
};

const _feed = (k) => {
  const m = k.match(FEED_HEAD) || k.match(FEED_TAIL);
  if (!m) return null;
  const teams = _teams(_strip(m.groups.rest), { keyword: true });
  if (!teams) return null;
  const fr = m.groups.w === "manches" || / (?:de|du|des|d|contre|face a) /.test(` ${k} `);
  const en = /^(?:rounds|round by round|kills|frags|scoreboard|play by play|kill log)$/.test(m.groups.w) && !fr;
  return { view: "feed", lang: fr ? "fr" : en ? "en" : "", mode: ROUNDS.test(m.groups.w) ? "rounds" : "kills", teams: teams.teams, game: teams.game };
};

const _one = (text, game, { keyword, qualified }) => {
  const hit = findTeams(text, game);
  if (!hit) return null;
  if (hit.club && !qualified) return null;
  if (!keyword && !qualified && !hit.bare) return null;
  return hit.items;
};

const _teams = (text, { keyword = false } = {}) => {
  const [game, words] = _qualifier(text);
  const qualified = Boolean(game);
  const opts = { keyword, qualified };
  const sep = words.match(SEP);
  if (sep) {
    const a = _one(words.slice(0, sep.index), game, { ...opts, keyword: true });
    const b = _one(_strip(words.slice(sep.index + sep[0].length)), game, { ...opts, keyword: true });
    return a && b ? { teams: [a, b], game, fr: SEP_FR.test(sep[0]) } : null;
  }
  const one = _one(words, game, opts);
  if (one) return { teams: [one], game };
  const parts = words.split(" ");
  for (let i = 1; i < parts.length; i++) {
    const left = parts.slice(0, i).join(" ");
    const right = parts.slice(i).join(" ");
    const a = findTeams(left, game);
    const b = findTeams(right, game);
    if (!a || !b || (a.club && !qualified) || (b.club && !qualified)) continue;
    if (keyword || qualified || (a.bare && b.bare) || knownPair(a.items, b.items)) return { teams: [a.items, b.items], game };
  }
  return null;
};

const _teamish = (k) => {
  let rest = k;
  let want = "";
  let fr = false;
  let en = false;
  let matchKw = false;
  let teamKw = false;
  let playerKw = false;
  for (const [re, w] of QUESTION) {
    const m = rest.match(re);
    if (!m) continue;
    rest = rest.slice(m[0].length);
    want = w;
    matchKw = true;
    if (/^(?:when|what time)/.test(m[0])) en = true;
    else fr = true;
    break;
  }
  const qt = rest.match(Q_TAIL);
  if (qt) {
    rest = rest.slice(0, qt.index);
    matchKw = true;
    want ||= "next";
    if (/joue/.test(qt[0])) fr = true;
    else en = true;
  }
  for (let i = 0; i < 2; i++) {
    const t = rest.match(TIME_END);
    if (!t) break;
    const w = t.groups.w;
    rest = rest.slice(0, t.index);
    matchKw = true;
    if (TIME_FR.test(w)) fr = true;
    if (TIME_EN.test(w)) en = true;
    want ||= TIME_NEXT.test(w) ? "next" : TIME_LAST.test(w) ? "last" : TIME_LIVE.test(w) ? "live" : "";
  }
  const head = rest.match(MATCH_HEAD);
  const tail = !head && rest.match(MATCH_TAIL);
  const hit = head || tail;
  if (hit) {
    const w = hit.groups.w;
    rest = hit.groups.rest;
    matchKw = true;
    want ||= WANT[w] || (w === "live" || w === "direct" ? "live" : "");
    if (FR_HEAD.has(w)) fr = true;
    if (EN_HEAD.has(w) || w === "matches") en = true;
    if (head && / (?:de|du|des|d|la|le|les|l)(?: |$)/.test(head[0].slice(0, head[0].length - rest.length))) fr = true;
    if (head && / (?:of|for)(?: |$)/.test(head[0].slice(0, head[0].length - rest.length))) en = true;
  }
  if (!matchKw) {
    const th = rest.match(TEAM_HEAD) || rest.match(TEAM_TAIL);
    if (th && th.groups.rest) {
      const direct = _teams(rest, { keyword: false });
      if (!direct) {
        rest = th.groups.rest;
        teamKw = true;
        if (/^(?:equipe|effectif|composition)$/.test(th.groups.w) || / (?:de|du|des|d) /.test(` ${k} `)) fr = true;
        else if (/^(?:lineup|line up)$/.test(th.groups.w)) en = true;
      }
    }
  }
  if (!matchKw && !teamKw) {
    const ph = rest.match(PLAYER_HEAD) || rest.match(PLAYER_TAIL);
    if (ph) {
      const [game, words] = _qualifier(_strip(ph.groups.rest));
      const players = findPlayers(words, game);
      if (players) {
        const lang = /^(?:joueur|joueuse|statistiques)$/.test(ph.groups.w) || / (?:de|du|des|d) /.test(` ${k} `) ? "fr" : /^(?:player|pro player)$/.test(ph.groups.w) ? "en" : "";
        return { view: "player", lang, player: players.items, game };
      }
    }
  }
  rest = _strip(rest.trim());
  if (!rest) return null;
  const teams = _teams(rest, { keyword: matchKw || teamKw });
  if (teams) {
    if (teams.fr) fr = true;
    const lang = fr ? "fr" : en ? "en" : "";
    if (teams.teams.length === 2 || matchKw) return { view: "match", lang, teams: teams.teams, game: teams.game, want };
    return { view: "team", lang, team: teams.teams[0], game: teams.game };
  }
  if (matchKw || teamKw) return null;
  const [game, words] = _qualifier(rest);
  if (!game) return null;
  const players = findPlayers(words, game);
  return players ? { view: "player", lang: "", player: players.items, game } : null;
};

export const parseQuery = (query) => {
  const raw = String(query || "");
  const q = fold(raw).replace(/[\s?!.]+$/, "").replace(/^[\s¿¡]+/, "");
  if (!q || q.length > MAX_QUERY) return null;
  const k = _key(q);
  return _fixed(k) || _today(k) || _maps(k) || _watch(k) || _bracket(k) || _groups(k) || _feed(k) || _teamish(k);
};
