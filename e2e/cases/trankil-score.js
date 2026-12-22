const CARD = '.tk-w[data-tk="score"]';
const SCORE = /\d+ – \d+/;
const TIME = /\b\d{2}:\d{2}\b/;
const PAGE_FR = Bun.argv.some((arg) => /^fr(?:-|$)/i.test(arg));

const _badges = async (page, { expect }) => {
  const count = await page.count(`${CARD} .tk-sc-crest`);
  expect(count === 2, `expected two crests, saw ${count}`);
  const imgs = await page.eval(`[...document.querySelectorAll('${CARD} .tk-sc-crest img')].map((i) => i.getAttribute("src"))`);
  expect(imgs.every((src) => src.startsWith("/")), `crest not proxied: ${imgs.join(", ")}`);
};

export default [
  { q: "arsenal score", kind: "score", has: ["Arsenal", "Premier League", PAGE_FR ? "journée" : "Matchday", SCORE, PAGE_FR ? "Terminé" : "Full time", "TheSportsDB"], act: _badges },
  { q: "arsenal results", kind: "score", has: ["Arsenal", "Matchday", "Full time"], not: ["Terminé", "journée"] },
  { q: "score arsenal hier", kind: "score", has: ["Arsenal", "Terminé", "journée", SCORE], not: ["Full time", "Matchday"] },
  { q: "score psg", kind: "score", has: ["Paris Saint-Germain"] },
  { q: "score du psg", kind: "score", has: ["Paris Saint-Germain"], not: ["Full time", "Upcoming"] },
  { q: "résultat OM", kind: "score", has: ["Marseille", SCORE, "Terminé"] },
  { q: "resultat om", kind: "score", has: ["Marseille", "Terminé"] },
  { q: "derniers résultats de l'OM", kind: "score", has: ["Marseille", "Terminé"] },
  { q: "quand joue l'om", kind: "score", has: ["Marseille", TIME], not: ["Terminé", "Full time"] },
  { q: "prochain match du real madrid", kind: "score", has: ["Real Madrid", TIME], not: ["Terminé", "Full time"] },
  { q: "real madrid next match", kind: "score", has: ["Real Madrid", TIME], not: ["Full time", "Terminé", "journée"] },
  { q: "when does arsenal play", kind: "score", has: ["Arsenal", TIME], not: ["Full time", "Terminé"] },
  { q: "score du barça", kind: "score", has: ["Barcelona"] },
  { q: "score le havre", kind: "score", has: ["Le Havre"] },
  { q: "score saint-étienne", kind: "score", has: ["Saint-Étienne"] },
  { q: "rc lens score", kind: "score", has: ["Lens"] },
  { q: "credit score", none: "score" },
  { q: "match point", none: "score" },
  { q: "score film", none: "score" },
  { q: "résultats des élections", none: "score" },
  { q: "classement ligue 1", none: "score" },
  { q: "psg", none: "score" },
];
