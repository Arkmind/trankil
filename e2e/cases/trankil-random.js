const CARD = '.tk-w[data-tk="random"]';
const FACE = `${CARD} .tk-rnd-face`;
const RESULT = `${CARD} .tk-rnd-result`;
const COUNT = `${CARD} .tk-rnd-count`;
const GO = `${CARD} [data-rnd-go]`;

const draws = async (page, n, check) => {
  const seen = [];
  for (let i = 0; i < n; i++) {
    await page.click(GO);
    seen.push({ face: await page.text(FACE), result: await page.text(RESULT) });
  }
  return seen.filter((d) => !check(d));
};

const countOf = async (page) => {
  const text = String(await page.text(COUNT));
  return /\bonce\b|une fois/.test(text) ? 1 : Number(text.match(/\d+/)?.[0] ?? NaN);
};

export default [
  {
    name: "flip a coin, again and again",
    q: "flip a coin",
    kind: "random",
    has: ["Flip again", "Dice", "Number", "this session"],
    act: async (page, { expect }) => {
      const before = await countOf(page);
      const bad = await draws(page, 12, ({ face, result }) => (face === "Heads" || face === "Tails") && face === result);
      expect(!bad.length, `odd coin results: ${JSON.stringify(bad)}`);
      expect((await countOf(page)) === before + 12, `the session count went ${before} → ${await countOf(page)} after 12 flips`);
    },
  },
  {
    name: "pile ou face answers Face or Pile in French",
    q: "pile ou face",
    kind: "random",
    has: ["Relancer", "Dés", "Nombre", "pendant cette session"],
    act: async (page, { expect }) => {
      const bad = await draws(page, 8, ({ face }) => face === "Pile" || face === "Face");
      expect(!bad.length, `odd French coin results: ${JSON.stringify(bad)}`);
      expect((await page.attr(`${CARD} .tk-rnd-main`, "data-heads")) === "Face", "heads should be Face in French");
    },
  },
  {
    name: "2d6 totals add up",
    q: "roll 2d6",
    kind: "random",
    has: ["2d6 ·", "Roll again"],
    act: async (page, { expect }) => {
      const bad = await draws(page, 15, ({ face, result }) => {
        const parts = result.split("·")[1].split("+").map((p) => Number(p.trim()));
        const total = Number(face);
        return result.startsWith("2d6 · ") && parts.length === 2 && parts.every((p) => p >= 1 && p <= 6) && total === parts[0] + parts[1];
      });
      expect(!bad.length, `bad rolls: ${JSON.stringify(bad)}`);
    },
  },
  {
    name: "a modifier is added and shown",
    q: "roll 4d6-1",
    kind: "random",
    act: async (page, { expect }) => {
      const bad = await draws(page, 8, ({ face, result }) => {
        const [, rolls] = result.split("·");
        const parts = rolls.split("−")[0].split("+").map((p) => Number(p.trim()));
        return result.startsWith("4d6-1 · ") && / − 1$/.test(result) && Number(face) === parts.reduce((a, b) => a + b, 0) - 1;
      });
      expect(!bad.length, `bad modified rolls: ${JSON.stringify(bad)}`);
    },
  },
  {
    name: "one d20 shows the die and its value",
    q: "lancer un dé à 20 faces",
    kind: "random",
    has: ["d20", "Relancer les dés"],
    act: async (page, { expect }) => {
      const bad = await draws(page, 10, ({ face, result }) => result === "d20" && Number(face) >= 1 && Number(face) <= 20);
      expect(!bad.length, `bad d20: ${JSON.stringify(bad)}`);
    },
  },
  {
    name: "a random number stays in its range",
    q: "nombre aléatoire entre 1 et 6",
    kind: "random",
    has: ["Entre 1 et 6", "Tirer à nouveau"],
    act: async (page, { expect }) => {
      const bad = await draws(page, 20, ({ face }) => /^[1-6]$/.test(face));
      expect(!bad.length, `out of range: ${JSON.stringify(bad)}`);
    },
  },
  {
    name: "a big range is formatted",
    q: "random 1-1000000000",
    kind: "random",
    has: "Between 1 and 1,000,000,000",
    act: async (page, { expect }) => {
      const face = await page.text(FACE);
      expect(/^\d{1,3}(,\d{3})*$/.test(face) && Number(face.replace(/,/g, "")) <= 1e9, `face ${face}`);
      expect(["s", "m", ""].includes(await page.attr(`${CARD} .tk-rnd-coin`, "data-size")), "coin size");
    },
  },
  { q: "random -10 to 10", kind: "random", has: "Between -10 and 10" },
  {
    name: "mode chips switch the draw",
    q: "flip a coin",
    kind: "random",
    act: async (page, { expect }) => {
      await page.click(`${CARD} [data-rnd-mode="dice"]`);
      expect((await page.attr(CARD, "data-mode")) === "dice" && /^2d6 · /.test(await page.text(RESULT)), `dice mode: ${await page.text(RESULT)}`);
      expect((await page.text(GO)) === "Roll again", "button label in dice mode");
      const hidden = await page.eval(`[...document.querySelectorAll('${CARD} [data-rnd-mode]')].filter((c) => c.hidden).map((c) => c.dataset.rndMode).join(",")`);
      expect(hidden === "dice", `hidden chips: ${hidden}`);
      await page.click(`${CARD} [data-rnd-mode="number"]`);
      expect((await page.text(RESULT)) === "Between 1 and 100" && (await page.text(GO)) === "Draw again", `number mode: ${await page.text(RESULT)}`);
      await page.click(`${CARD} [data-rnd-mode="coin"]`);
      expect(["Heads", "Tails"].includes(await page.text(FACE)), "back to the coin");
    },
  },
  { q: "lancer les dés", kind: "random", has: "2d6" },
  { q: "tirage au sort entre 1 et 50", kind: "random", has: "Entre 1 et 50" },
  { q: "dé", none: "random" },
  { q: "random", none: "random" },
  { q: "random 5-5", none: "random" },
  { q: "100d6", none: "random" },
  { q: "oui ou non", none: "random" },
];
