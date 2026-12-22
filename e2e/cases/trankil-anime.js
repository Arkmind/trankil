const CASES = [
  { q: "frieren anime", kind: "anime", has: ["Frieren", "Madhouse", "2023", "28 episodes"] },
  { q: "frieren animé", kind: "anime", has: ["Frieren", "Madhouse", "28 épisodes"], not: ["episodes"] },
  { name: "a French title answers in French", q: "l'attaque des titans", kind: "anime", has: ["Attack on Titan", "Série TV", "épisodes"] },
  { q: "l'attaque des titans anime saison 4", kind: "anime", has: ["Attack on Titan", "Final Season"] },
  { q: "one piece anime", kind: "anime", has: ["ONE PIECE", "Toei"] },
  { q: "demon slayer anime saison 2", kind: "anime", has: ["Demon Slayer"] },
  { q: "jujutsu kaisen animé", kind: "anime", has: ["JUJUTSU KAISEN", "MAPPA"] },
  { q: "death note anime vostfr", kind: "anime", has: ["Death Note", "Madhouse", "37 épisodes"] },
  { q: "dessin animé one punch man", kind: "anime", has: ["One-Punch Man", "Madhouse"] },
  { name: "a film gets no episode count", q: "le voyage de chihiro anime", kind: "anime", has: ["Spirited Away", "Film · 2001 · Studio Ghibli"], not: [/\d+ (?:épisode|episode)/] },
  { q: "solo leveling", kind: "anime", has: ["Solo Leveling"] },
  { q: "one piece manga", none: "anime" },
  { q: "anime", none: "anime" },
  { q: "dessins animés pour enfants", none: "anime" },
  { q: "meilleurs animes 2025", none: "anime" },
  { q: "lire one piece scan", none: "anime" },
];

export default CASES.map((test) => ({ allow: [/trankil-maps\/has/], ...test }));
