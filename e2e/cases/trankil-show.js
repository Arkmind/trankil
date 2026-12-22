const CARD = '.tk-w[data-tk="show"]';

const CASES = [
  { name: "a French card translates the genres TMDB leaves in English", q: "daredevil born again saison 2", kind: "show", has: ["Daredevil", "Saison 2", "action et aventure"], not: "adventure" },
  { q: "breaking bad", kind: "show", has: ["Breaking Bad", "2008"] },
  { q: "breaking bad série", kind: "show", has: ["Breaking Bad", "Série", "2008"] },
  { q: "breaking bad saison 3 épisode 7", kind: "show", has: ["Breaking Bad", "S3 · E7"] },
  { q: "breaking bad s03e07", kind: "show", has: ["Breaking Bad", "S3 · E7"] },
  { q: "combien de saisons the office", kind: "show", has: ["The Office", "9 saisons"] },
  { q: "severance season 2", kind: "show", has: ["Severance", "Season 2"] },
  { q: "prochain épisode de the last of us", kind: "show", has: ["The Last of Us"] },
  { q: "stranger things 4x01", kind: "show", has: ["Stranger Things", "S4 · E1"] },
  { q: "fargo série", kind: "show", has: ["Fargo", "2014"] },
  { q: "casting de la série the bear", kind: "show", has: ["The Bear", "Jeremy Allen White"] },
  { q: "où regarder la série severance", kind: "show", has: ["Severance", "Apple TV"] },
  {
    q: "game of thrones série",
    kind: "show",
    has: ["Game of Thrones", "8 saisons"],
    act: async (page, { expect }) => {
      await page.click(`${CARD} [data-season="1"]`);
      await page.waitFor(`document.querySelector('${CARD} [data-season="1"]').classList.contains("tk-on")`, { timeout: 8000 });
      const count = await page.count(`${CARD} .tk-sh-ep`);
      expect(count === 10, `season 1 shows ${count} episodes`);
      const text = await page.text(`${CARD} .tk-sh-count`);
      expect(/10 épisodes/.test(text), `season 1 count reads ${JSON.stringify(text)}`);
    },
  },
  { name: "a French title on an English page answers in French", q: "la chronique des bridgerton série", kind: "show", has: ["Bridgerton", "Série"] },
  { q: "dix pour cent série", kind: "show", has: ["Dix pour cent", "4 saisons"] },
  { name: "a title starting with a question word", q: "what we do in the shadows series", kind: "show", has: "What We Do in the Shadows" },
  { q: "stardust film", none: "show" },
  { q: "météo lyon", none: "show" },
  { q: "série", none: "show" },
  { q: "séries netflix 2026", none: "show" },
];

export default CASES.map((test) => ({ allow: [/trankil-maps\/has/], ...test }));
