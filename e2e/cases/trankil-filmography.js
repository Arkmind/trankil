const CARD = '.tk-w[data-tk="filmography"]';

const CASES = [
  { q: "films avec charlie cox", kind: "filmography", has: ["Charlie Cox · Films et séries", "Daredevil", "Stardust", "Du plus récent au plus ancien"], not: "Movies and shows" },
  { name: "the count is the whole filmography, not the 40 cards shown", q: "filmographie de Tom Hanks", kind: "filmography", has: ["Tom Hanks · Films et séries", "Toy Story", /\b(?:[5-9]\d|1\d\d) titres\b/] },
  { q: "tom hanks filmography", kind: "filmography", has: ["Tom Hanks", "Newest first"] },
  { q: "movies with tom hanks", kind: "filmography", has: ["Tom Hanks", "Toy Story"] },
  { name: "a director's French card translates the job", q: "films de christopher nolan", kind: "filmography", has: ["Christopher Nolan", "À la réalisation", "Oppenheimer", "Inception", "Film · Réalisation"], not: "Director" },
  { name: "a surname alone finds the famous one", q: "les films de tarantino", kind: "filmography", has: ["Quentin Tarantino", "Pulp Fiction"] },
  { name: "a series question keeps older series in the list", q: "séries avec bryan cranston", kind: "filmography", has: ["Bryan Cranston", "Breaking Bad", "Malcolm"] },
  { q: "films de spielberg", kind: "filmography", has: ["Steven Spielberg", "À la réalisation"] },
  { q: "dans quels films a joué jean dujardin", kind: "filmography", has: ["Jean Dujardin", "OSS 117"] },
  { q: "quels films avec omar sy", kind: "filmography", has: ["Omar Sy", "Jurassic World"] },
  { q: "denis villeneuve movies", kind: "filmography", has: ["Denis Villeneuve", "As director", "Dune"] },
  { q: "films réalisés par sofia coppola", kind: "filmography", has: ["Sofia Coppola", "Lost in Translation"] },
  { q: "filmographie de léa seydoux", kind: "filmography", has: ["Léa Seydoux", "La Vie d'Adèle"] },
  {
    name: "the Films and Séries filters update the count",
    q: "filmographie de pedro pascal",
    kind: "filmography",
    act: async (page, { expect }) => {
      const all = await page.count(`${CARD} .tk-fm-credit:not([hidden])`);
      await page.click(`${CARD} [data-filter="tv"]`);
      const tv = await page.count(`${CARD} .tk-fm-credit:not([hidden])`);
      const tvCount = await page.text(`${CARD} .tk-fm-count`);
      expect(tv > 0 && tv < all, `tv filter shows ${tv} of ${all}`);
      expect(/s[ée]rie|titre/i.test(tvCount), `count reads ${JSON.stringify(tvCount)}`);
      expect((await page.attr(`${CARD} [data-filter="tv"]`, "aria-pressed")) === "true", "tv chip pressed");
      await page.click(`${CARD} [data-filter="movie"]`);
      const movies = await page.count(`${CARD} .tk-fm-credit:not([hidden])`);
      expect(movies > 0 && movies < all, `movie filter shows ${movies} of ${all}`);
      await page.click(`${CARD} [data-filter="all"]`);
      expect((await page.count(`${CARD} .tk-fm-credit:not([hidden])`)) === all, "all filter shows everything again");
      return `all ${all}, tv ${tv}, movies ${movies}, count ${tvCount}`;
    },
  },
  { q: "films de noël", none: "filmography" },
  { q: "films d'horreur", none: "filmography" },
  { q: "meilleurs films 2024", none: "filmography" },
  { q: "action movies", none: "filmography" },
  { q: "films de guerre", none: "filmography" },
  { q: "séries netflix", none: "filmography" },
  { q: "films de science fiction", none: "filmography" },
  { q: "films de requins", none: "filmography" },
];

export default CASES.map((test) => ({ allow: [/trankil-maps\/has/], ...test }));
