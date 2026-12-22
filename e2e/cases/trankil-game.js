const CASES = [
  { q: "hollow knight silksong", kind: "game", has: ["Hollow Knight: Silksong", "Team Cherry", "Steam"] },
  { q: "hollow knight silksong prix", kind: "game", has: ["Silksong", "Sorti le", "€"], not: ["Released", "$"] },
  { q: "jeu hades 2", kind: "game", has: ["Hades II", "Supergiant"] },
  { q: "baldur's gate 3 steam", kind: "game", has: ["Baldur's Gate 3", "Larian"] },
  { q: "baldurs gate 3 game", kind: "game", has: ["Baldur's Gate 3"] },
  { q: "config requise cyberpunk 2077", kind: "game", has: ["Cyberpunk 2077", "CD PROJEKT RED"] },
  { q: "elden ring", kind: "game", has: ["ELDEN RING", "FromSoftware"] },
  { q: "date de sortie du jeu hollow knight silksong", kind: "game", has: ["Silksong", "Sorti le"] },
  { q: "stardew valley jeu", kind: "game", has: ["Stardew Valley", "ConcernedApe", "GOG"] },
  { q: "counter strike 2", kind: "game", has: ["Counter-Strike 2", "Free"] },
  { name: "a looser title must be a sequel or a subtitle", q: "minecraft jeu", none: "game" },
  { q: "cyberpunk jeu", kind: "game", has: ["Cyberpunk 2077"] },
  { q: "the witcher 3 jeu", kind: "game", has: ["The Witcher 3: Wild Hunt", "CD PROJEKT RED"] },
  { q: "jeux de société", none: "game" },
  { q: "jeux olympiques", none: "game" },
  { q: "jeux gratuits pc", none: "game" },
  { q: "steam", none: "game" },
  { q: "meilleur jeu 2025", none: "game" },
  { q: "jeu de mots", none: "game" },
];

export default CASES.map((test) => ({ allow: [/trankil-maps\/has/], ...test }));
