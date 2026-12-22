import { fold } from "../_kit/kit.js";

const MAX_WORDS = 5;
const MAX_LENGTH = 40;
const MAX_QUERY = 80;
const TEAM_CHARS = /^[a-z0-9][a-z0-9 .'&-]*$/;

const WEEKDAYS = "lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche";
const WHEN_NEXT = new RegExp(`^(?:demain(?: soir)?|ce week-?end|ce we|cette semaine|(?:ce )?(?:${WEEKDAYS})(?: soir)?)$`);
const WHEN_LAST = /^(?:yesterday|hier(?: soir)?)$/;
const WHEN_EN = /^(?:today|tonight|yesterday|live|now)$/;
const ENGLISH_WHEN = /^(?:today|tonight|yesterday|now)$/;
const NEXT_LAST_EN = "(?:next|last|latest) (?:match|matches|game|games|fixture|fixtures|result|results)";
const ENGLISH_WORD = new RegExp(`^(?:results?|${NEXT_LAST_EN})$`);
const WHEN = new RegExp(
  `\\s+(?:de |d')?(?:today|tonight|yesterday|live|now|aujourd'?hui|hier soir|hier|ce soir|en direct|en live|demain soir|demain|ce week-?end|ce we|cette semaine|(?:ce )?(?:${WEEKDAYS})(?: soir)?)$`,
);

const RESULT_FR = "resultats?|resulats?|resultas?|resulta";
const NEXT_LAST = `(?:prochaine?|derniere?)s? (?:match|matchs|rencontre)|derniere?s? (?:${RESULT_FR})|${NEXT_LAST_EN}`;
const NEUTRAL_WORD = /^(?:scores?|results?|match|live ?score|livescore)$/;
const HEAD = new RegExp(
  `^(?:(?:le|les|la) )?(?<word>live ?score|livescore|scores?|results?|${RESULT_FR}|match|classement|${NEXT_LAST})` +
    "(?<mod> (?:today|tonight|yesterday|live|now|aujourd'?hui|hier soir|hier|ce soir|en direct|en live|de ce soir|d'hier soir|d'hier|de demain|du jour|final|finale?s?))?" +
    "(?<of> du match| de la rencontre| du dernier match| du prochain match| des matchs?)?" +
    "(?<link> (?:du|des|de la|de|of|for|le|la|les) | (?:de l'|d'|l') ?| )(?=\\S)",
);
const TAIL = new RegExp(`\\s+(?<word>scores?|results?|${RESULT_FR}|match|live ?score|livescore|classement|${NEXT_LAST})$`);
const Q_NEXT = /^(?:c'est quand|quand (?:est|a lieu|commence)|(?:a )?quelle heure (?:est|commence|a lieu|debute)|(?:la )?date (?:du|de la)) (?:le |la |l' ?)?/;
const Q_PLAY = /^(?:quand|a quelle heure|contre qui|sur quelle chaine|ou) (?:joue|jouent|joue-t-il|joue-t-elle) (?:le |la |les |l' ?)?/;
const Q_WON = /^qui a gagne (?:le match |la rencontre |le derby |le classique )?(?:entre )?(?:le |la |les |l' ?)?/;
const Q_WHAT = /^(?:quel est|quel etait|quels sont|c'est quoi|c'etait quoi) (?=le |les |la )/;
const Q_PLAY_EN = /^(?:when|what time) (?:do|does|will) (?:the )?/;
const END_PLAY_EN = /\s+(?:play|plays|playing)(?:\s+(?:next|today|tonight|again))?$/;
const END_PLAY = /\s+(?:joue|jouent)(?:-t-il|-t-elle| t il| t elle)?(?:\s+(?:quand|a quelle heure|contre qui|ce soir|aujourd'?hui|demain|ce week-?end))?$/;
const END_Q = /\s+(?:a quelle heure|c'est quand|quand)$/;
const ARTICLE = /^(?:the |le |la |les |l' ?)/;
const SEP = / (?:-|–|vs\.?|v|contre|face a|face au|et) /;
const SEP_FR = /^ (?:contre|face a|face au|et) $/;

const DENY = new Set(
  [
    "credit", "crédit", "fico", "sat", "act", "gre", "gmat", "toefl", "ielts", "toeic", "lsat", "mcat", "bac", "brevet",
    "z", "t", "f1", "film", "movie", "music", "musical", "soundtrack", "card", "scorecard", "board", "sheet", "meaning",
    "definition", "définition", "signification", "calculator", "calcul", "test", "tests", "exam", "examen", "election",
    "elections", "élection", "élections", "search", "lab", "blood", "lottery", "loto", "lotto", "powerball",
    "euromillions", "keno", "quiz", "how", "what", "why", "when", "where", "comment", "pourquoi", "regex", "excel",
    "string", "sql", "python", "index", "pattern", "perfect", "tinder", "dating", "love", "word", "words", "health",
    "risk", "cvss", "apgar", "gleason", "glasgow", "bowling", "golf", "video", "pinball", "high", "my", "your", "mon",
    "ma", "mes", "best", "highest", "average", "top", "keeping", "keeper", "credit-score", "exact", "fuzzy", "wildcard",
    "case", "glob", "color", "colour", "font", "paint", "date", "foot", "football", "rugby", "ce", "soir", "tonight",
    "boxing", "boxe", "chess", "échecs", "tennis", "cage", "wrestling", "shadow", "grudge", "fire", "matches",
    "esperance", "espérance", "seo", "page", "lighthouse", "speed", "core", "web", "vitals", "page-speed",
    "anime", "manga", "game", "games", "sport", "sports", "nba", "nfl", "nhl", "mlb", "ligue", "league",
    "match", "matchs", "rencontre", "atp", "wta", "fifa", "uefa", "coupe", "championnat", "ballon", "eurovision",
    "koh", "lanta", "presidentielle", "presidentielles", "legislatives", "municipales", "europeennes", "vote",
    "sondage", "sondages", "analyse", "analyses", "sang", "prise", "universite", "universites", "ecole", "ecoles",
    "lycee", "lycees", "concours", "partiels", "tirage", "pmu", "quinte", "meteo", "concert", "serie", "series",
    "piece", "theatre", "spectacle", "vaccin", "grippe", "cinema", "jeu", "jeux", "pc", "mac", "iphone", "android",
    "du", "de", "des", "la", "le", "les", "un", "une", "the", "of", "for", "a", "au", "aux", "en", "et", "prochain",
    "prochaine", "dernier", "derniere", "final", "finale", "quel", "quelle", "quand", "qui", "streaming", "stream",
    "billet", "billets", "ticket", "tickets", "place", "places", "maillot", "replay", "resume", "highlights", "direct",
    "live", "heure", "chaine", "compo", "composition", "pronostic", "pronostics", "cote", "cotes", "score", "scores", "next", "last", "latest", "game",
    "resultat", "resultats", "point", "points",
  ].map(fold),
);

export const ALIASES = {
  om: "Marseille",
  ol: "Lyon",
  psg: "Paris Saint-Germain",
  "paris sg": "Paris Saint-Germain",
  "paris saint-germain": "Paris Saint-Germain",
  "paris saint germain": "Paris Saint-Germain",
  asse: "Saint-Etienne",
  "as saint-etienne": "Saint-Etienne",
  losc: "Lille",
  "lille osc": "Lille",
  rcl: "Lens",
  "rc lens": "Lens",
  ogcn: "Nice",
  "ogc nice": "Nice",
  asm: "Monaco",
  "as monaco": "Monaco",
  srfc: "Rennes",
  "stade rennais": "Rennes",
  fcn: "Nantes",
  "fc nantes": "Nantes",
  rcsa: "Strasbourg",
  "rc strasbourg": "Strasbourg",
  tfc: "Toulouse",
  "toulouse fc": "Toulouse",
  mhsc: "Montpellier",
  "montpellier hsc": "Montpellier",
  aja: "Auxerre",
  "aj auxerre": "Auxerre",
  sco: "Angers",
  "angers sco": "Angers",
  hac: "Le Havre",
  havre: "Le Havre",
  "le havre ac": "Le Havre",
  "stade brestois": "Brest",
  "stade de reims": "Reims",
  "fc lorient": "Lorient",
  "fc metz": "Metz",
  "girondins de bordeaux": "Bordeaux",
  "olympique de marseille": "Marseille",
  "olympique lyonnais": "Lyon",
  barca: "Barcelona",
  "fc barcelone": "Barcelona",
  barcelone: "Barcelona",
  real: "Real Madrid",
  atletico: "Atletico Madrid",
  "man utd": "Manchester United",
  "man united": "Manchester United",
  "man city": "Manchester City",
  spurs: "Tottenham",
  bayern: "Bayern Munich",
  "bayern munich": "Bayern Munich",
  juve: "Juventus",
  "juventus turin": "Juventus",
  "inter milan": "Inter",
  "milan ac": "AC Milan",
  naples: "Napoli",
  "as rome": "Roma",
  "lazio rome": "Lazio",
  seville: "Sevilla",
  "fc seville": "Sevilla",
  "betis seville": "Real Betis",
  bvb: "Borussia Dortmund",
  "benfica lisbonne": "Benfica",
  "ajax amsterdam": "Ajax",
  "celtic glasgow": "Celtic",
};

const CITY_ALIASES = new Set(["barcelone", "naples", "seville"]);
const CLUBS = [
  "arsenal", "chelsea", "liverpool fc", "tottenham", "juventus", "real madrid", "atletico madrid", "manchester united",
  "manchester city", "borussia dortmund", "ac milan", "paris fc", "fc barcelona", "le havre",
];
const KNOWN = new Set([...Object.keys(ALIASES).filter((k) => !CITY_ALIASES.has(k)), ...CLUBS]);

export const words = (s) => fold(s).split(/[^a-z0-9]+/).filter(Boolean);

const _foldMap = (text) => {
  const src = String(text ?? "").replace(/\s+/g, " ").trim();
  let out = "";
  const from = [];
  const to = [];
  for (let i = 0; i < src.length; ) {
    const ch = String.fromCodePoint(src.codePointAt(i));
    const piece = ch === " " ? " " : fold(ch);
    for (let k = 0; k < piece.length; k++) {
      from.push(i);
      to.push(i + ch.length);
    }
    out += piece;
    i += ch.length;
  }
  return { out, slice: (s, e) => (e > s ? src.slice(from[s], to[e - 1]) : "") };
};

const _known = (team) => KNOWN.has(team);

const _validTeam = (team) => {
  if (ALIASES[team] || _known(team)) return true;
  if (team.length < 2 || team.length > MAX_LENGTH || !TEAM_CHARS.test(team) || /^\d+$/.test(team)) return false;
  const parts = team.split(/[\s-]+/);
  return parts.length <= MAX_WORDS && !parts.some((w) => DENY.has(w) || DENY.has(w.replace(/^[ld]'/, "")));
};

const _strip = (span) => {
  const m = ALIASES[span.text] || _known(span.text) ? null : span.text.match(ARTICLE);
  return m ? { text: span.text.slice(m[0].length), at: span.at + m[0].length } : span;
};

const _pair = (span, left, right) => ({
  teams: [
    { text: left, at: span.at },
    { text: right, at: span.at + span.text.length - right.length },
  ],
  bare: true,
});

const _named = (team, loose) => _known(team) || (loose && Boolean(ALIASES[team]));

const _split = (span, intent) => {
  const sep = span.text.match(SEP);
  if (sep) {
    const a = { text: span.text.slice(0, sep.index), at: span.at };
    const b = _strip({ text: span.text.slice(sep.index + sep[0].length), at: span.at + sep.index + sep[0].length });
    return { teams: [a, b], sep: true, fr: SEP_FR.test(sep[0]) };
  }
  if (ALIASES[span.text] || _known(span.text)) return { teams: [span] };
  const parts = span.text.split(" ");
  for (let i = 1; i < parts.length; i++) {
    const left = parts.slice(0, i).join(" ");
    const right = parts.slice(i).join(" ");
    if (_named(left, intent) && _named(right, intent) && (_known(left) || _known(right))) return _pair(span, left, right);
  }
  const dash = span.text.match(/^([a-z0-9]+)-([a-z0-9]+)$/);
  if (dash && _named(dash[1], intent) && _named(dash[2], intent) && (_known(dash[1]) || _known(dash[2]))) return _pair(span, dash[1], dash[2]);
  return { teams: [span], guess: parts.length === 2 };
};

const _wantOf = (word) => {
  if (!word) return "";
  if (/^(?:prochaine?s?|next)\b/.test(word) || WHEN_NEXT.test(word)) return "next";
  if (/^(?:derniere?s?\b|last\b|latest\b|results?$|resul)/.test(word) || WHEN_LAST.test(word)) return "last";
  return "";
};

export const parseScoreQuery = (query) => {
  const map = _foldMap(query);
  const q = map.out.replace(/[\s?!.]+$/, "");
  if (!q || q.length > MAX_QUERY) return null;
  const st = { s: 0, e: q.length, fr: false, en: false, intent: false, when: false, want: "" };
  const rest = () => q.slice(st.s, st.e);
  const want = (w) => {
    if (w && !st.want) st.want = w;
  };
  const front = (re, fn) => {
    const m = rest().match(re);
    if (!m) return false;
    st.s += m[0].length;
    fn?.(m);
    return true;
  };
  const back = (re, fn) => {
    const m = rest().match(re);
    if (!m) return false;
    st.e -= m[0].length;
    fn?.(m);
    return true;
  };
  const question = (intent, w) => () => {
    st.fr = true;
    if (intent) st.intent = true;
    want(w);
  };
  const when = (m) => {
    const w = m[0].trim().replace(/^(?:de |d')/, "");
    st.when = true;
    if (!WHEN_EN.test(w)) st.fr = true;
    if (ENGLISH_WHEN.test(w)) st.en = true;
    want(_wantOf(w));
  };

  front(Q_WHAT, question(false, ""));
  front(Q_PLAY, question(true, "next")) || front(Q_WON, question(true, "last")) || front(Q_NEXT, question(false, "next"));
  back(END_Q, question(false, "next"));
  back(END_PLAY, question(true, "next"));
  if (Q_PLAY_EN.test(rest()) && END_PLAY_EN.test(rest())) {
    front(Q_PLAY_EN);
    back(END_PLAY_EN);
    st.intent = st.en = true;
    want("next");
  }
  back(WHEN, when);
  back(WHEN, when);
  back(TAIL, (m) => {
    st.intent = true;
    if (ENGLISH_WORD.test(m.groups.word)) st.en = true;
    else if (!NEUTRAL_WORD.test(m.groups.word)) st.fr = true;
    want(_wantOf(m.groups.word));
  });
  back(WHEN, when);
  front(HEAD, (m) => {
    const { word, mod, of } = m.groups;
    let { link } = m.groups;
    st.intent = true;
    const article = link.trim();
    if (/^(?:le|la|les)$/.test(article) && _known(`${article} ${rest().trim()}`)) {
      st.s -= article.length + 1;
      link = " ";
    }
    if ((!NEUTRAL_WORD.test(word) && !ENGLISH_WORD.test(word)) || of || /(?:^| )(?:du|des|de|la|le|les|l'|d')(?: |$)/.test(link)) st.fr = true;
    if (mod && !WHEN_EN.test(mod.trim()) && !/^final/.test(mod.trim())) st.fr = true;
    if (ENGLISH_WORD.test(word) || /^ (?:of|for) $/.test(link) || ENGLISH_WHEN.test(mod?.trim() || "")) st.en = true;
    want(_wantOf(word) || _wantOf(of?.trim().replace(/^du /, "")) || _wantOf(mod?.trim().replace(/^(?:de |d')/, "")));
  });
  const raw = rest();
  const lead = raw.length - raw.trimStart().length;
  const span = _strip({ text: raw.trim(), at: st.s + lead });
  if (span.text !== raw.trim() && /^(?:le |la |les |l' ?)/.test(raw.trim())) st.fr = true;
  if (span.text !== raw.trim() && /^the /.test(raw.trim())) st.en = true;
  if (!span.text) return null;

  const split = _split(span, st.intent);
  const [a, b] = split.teams;
  if (!a.text || !_validTeam(a.text) || (b && (!b.text || !_validTeam(b.text)))) return null;
  if (!st.intent) {
    const ok = split.sep ? _known(a.text) || _known(b.text) : split.bare || (st.when && !b && _known(a.text));
    if (!ok) return null;
  }
  if (split.fr) st.fr = true;

  const original = (s) => map.slice(s.at, s.at + s.text.length).trim();
  const team = original(a);
  const out = { team, search: ALIASES[a.text] || team };
  if (b) out.versus = ALIASES[b.text] || original(b);
  if (!b && split.guess && st.intent && !ALIASES[a.text]) {
    const [x, y] = a.text.split(" ");
    const [ox, oy] = team.split(" ");
    if (x.length > 2 && y.length > 2 && _validTeam(x) && _validTeam(y) && oy) out.guess = { search: ALIASES[x] || ox, versus: ALIASES[y] || oy };
  }
  if (st.want) out.want = st.want;
  if (st.fr) out.lang = "fr";
  else if (st.en) out.lang = "en";
  return out;
};
