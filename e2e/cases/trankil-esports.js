export default [
  { name: "no PandaScore key: a live score query shows nothing", q: "vitality score", none: "esports" },
  { name: "no PandaScore key: a French query shows nothing", q: "résultat karmine corp", none: "esports" },
  { name: "no PandaScore key: the day's matches show nothing", q: "matchs lol aujourd'hui", none: "esports" },
  { name: "no PandaScore key: cs2 matches today", q: "cs2 matches today", none: "esports" },
  { name: "no PandaScore key: a bracket shows nothing", q: "worlds 2026 bracket", none: "esports" },
  { name: "no PandaScore key: where to watch shows nothing", q: "où regarder karmine corp", none: "esports" },
  { name: "no PandaScore key: the follow card shows nothing", q: "mes équipes esport", none: "esports" },
  { name: "no PandaScore key: a versus query shows nothing", q: "vitality vs navi", none: "esports" },
  { name: "a lower-tier team name alone is a plain search", q: "sinners", none: "esports" },
  { name: "a football query is not esports", q: "score psg", none: "esports" },
  { name: "an unrelated query is not esports", q: "météo lyon", none: "esports" },
  { name: "spoiler setting in storage does not break a plain page", q: "vitality", none: "esports", storage: { "trankil.esports.spoilers": "hide", "trankil.esports.follows": "[3455,126061]" } },
];
