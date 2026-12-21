import { describe, expect, test } from "bun:test";
import { fakeContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-random");
const { parseQuery } = mod;

const _render = async (query) => resolveTemplates((await slot.execute(query, fakeContext())).html, bank);

describe("trankil-random parsing", () => {
  test.each([
    ["flip a coin", { mode: "coin" }],
    ["coin flip", { mode: "coin" }],
    ["toss a coin", { mode: "coin" }],
    ["heads or tails", { mode: "coin" }],
    ["roll 2d6", { mode: "dice", count: 2, sides: 6, mod: 0 }],
    ["roll d20", { mode: "dice", count: 1, sides: 20, mod: 0 }],
    ["roll 1d20+5", { mode: "dice", count: 1, sides: 20, mod: 5 }],
    ["3d8 - 2", { mode: "dice", count: 3, sides: 8, mod: -2 }],
    ["roll a die", { mode: "dice", count: 1, sides: 6, mod: 0 }],
    ["roll dice", { mode: "dice", count: 2, sides: 6, mod: 0 }],
    ["roll 3 dice", { mode: "dice", count: 3, sides: 6, mod: 0 }],
    ["roll the dice", { mode: "dice", count: 2, sides: 6, mod: 0 }],
    ["random 1-100", { mode: "number", min: 1, max: 100 }],
    ["random -10 to 10", { mode: "number", min: -10, max: 10 }],
    ["random number", { mode: "number", min: 1, max: 100 }],
    ["random number generator", { mode: "number", min: 1, max: 100 }],
    ["random number between 1 and 6", { mode: "number", min: 1, max: 6 }],
    ["pick a number between 10 and 1", { mode: "number", min: 1, max: 10 }],
    ["roll a d20", { mode: "dice", count: 1, sides: 20, mod: 0 }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    "coin",
    "coinbase",
    "coin market cap",
    "flip phone",
    "d20",
    "dice game",
    "roll call",
    "rolling stones",
    "random",
    "random 5",
    "random access memory",
    "random 3-3",
    "roll 50d6",
    "roll 2d1",
    "random 1-99999999999",
    "pile",
    "3d printer",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-random in French", () => {
  const coin = { mode: "coin", lang: "fr" };
  const dice = (count, sides = 6, mod = 0) => ({ mode: "dice", count, sides, mod, lang: "fr" });
  const number = (min = 1, max = 100) => ({ mode: "number", min, max, lang: "fr" });

  test.each([
    ["pile ou face", coin],
    ["Pile ou Face ?", coin],
    ["pile face", coin],
    ["pile/face", coin],
    ["face ou pile", coin],
    ["jouer à pile ou face", coin],
    ["tirer à pile ou face", coin],
    ["pile ou face en ligne", coin],
    ["lancer une pièce", coin],
    ["lancer une piece", coin],
    ["lance une pièce", coin],
    ["jeter une pièce de monnaie", coin],
    ["lancer de pièce", coin],
    ["lancer un dé", dice(1)],
    ["lancer un de", dice(1)],
    ["lancer dé", dice(1)],
    ["lancer de dé", dice(1)],
    ["lancer les dés", dice(2)],
    ["lancer des dés", dice(2)],
    ["lancer de dés", dice(2)],
    ["jet de dés", dice(2)],
    ["lancer 2 dés", dice(2)],
    ["lancer deux dés", dice(2)],
    ["lance trois dés", dice(3)],
    ["jet de 3 dés", dice(3)],
    ["lancer un dé à 20 faces", dice(1, 20)],
    ["lancer un dé 20", dice(1, 20)],
    ["lancer 2 dés à 10 faces", dice(2, 10)],
    ["lancer un d20", dice(1, 20)],
    ["lance 2d6+3", dice(2, 6, 3)],
    ["lanceur de dés", dice(2)],
    ["dé virtuel", dice(1)],
    ["tirer au sort", number()],
    ["tirage au sort", number()],
    ["faire un tirage au sort", number()],
    ["tirage au sort en ligne", number()],
    ["tirage au sort entre 1 et 50", number(1, 50)],
    ["tirer au sort un nombre entre 1 et 20", number(1, 20)],
    ["nombre aléatoire", number()],
    ["nombre aleatoire entre 1 et 10", number(1, 10)],
    ["nombre aléatoire de 1 à 6", number(1, 6)],
    ["nombre au hasard entre 1 et 100", number(1, 100)],
    ["chiffre au hasard", number()],
    ["un nombre entre 1 et 10", number(1, 10)],
    ["choisir un nombre entre 1 et 10", number(1, 10)],
    ["donne-moi un nombre entre 10 et 1", number(1, 10)],
    ["tire un nombre", number()],
    ["tirer un numéro", number()],
    ["aléatoire 1-100", number(1, 100)],
    ["au hasard entre 1 et 10", number(1, 10)],
    ["générateur de nombres aléatoires", number()],
    ["generateur de nombre aleatoire", number()],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    "pile",
    "face",
    "pièce",
    "pièce montée",
    "pile ou face film",
    "lancer de poids",
    "lancer de javelot",
    "lancer de",
    "tirer des",
    "dé à coudre",
    "tirage loto",
    "tirage du loto",
    "tirage euromillions",
    "tirage au sort ligue des champions",
    "nombre premier",
    "nombres aléatoires python",
    "le nombre d'or",
    "numéro de téléphone",
    "nombre",
    "dés",
    "nombre entre 1 et 1",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("a French request gets a French card on an English page", async () => {
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-random", "fr") });
    try {
      const out = await slot.execute("pile ou face", fakeContext({ locale: "en-US" }));
      expect(out.html).toContain('aria-label="Pile ou face, dés et nombres au hasard"');
      expect(out.html).toContain('data-locale="fr-FR"');
      expect(out.html).toContain('data-heads="Pile" data-tails="Face"');
      expect(out.html).toContain(">Relancer<");
      expect(out.html).toContain('data-rnd-mode="dice">Dés<');
      expect(out.html).toContain('data-count-coin-other="Lancée {n} fois pendant cette session"');
      expect(out.html).not.toContain("{{ t:");
      const draw = await slot.execute("tirage au sort entre 1 et 1000", fakeContext({ locale: "en-US" }));
      expect(draw.html).toContain('data-between="Entre {min} et {max}"');
      expect(draw.html).toContain(">Tirer à nouveau<");
      const english = await slot.execute("flip a coin", fakeContext({ locale: "en-US" }));
      expect(english.html).toContain('data-heads="Heads"');
    } finally {
      slot.t = saved;
    }
  });
});

describe("trankil-random rendering", () => {
  test("renders the coin card without deciding the result on the server", async () => {
    const html = await _render("flip a coin");
    expect(html).toContain('data-tk="random"');
    expect(html).toContain('data-mode="coin"');
    expect(html).toContain('<span class="tk-rnd-face">?</span>');
    expect(html).not.toMatch(/>(Heads|Tails)</);
    expect(html).toContain('data-heads="Heads" data-tails="Tails"');
    expect(html).toContain(">Flip again<");
    expect(html).toContain('data-rnd-mode="coin" hidden>Coin<');
    expect(html).toContain('data-rnd-mode="dice">Dice<');
    expect(html).toContain('data-rnd-mode="number">Number<');
    expect(html).toContain('data-count-coin-other="Flipped {n} times this session"');
  });

  test("dice and number cards carry their spec", async () => {
    const dice = await _render("roll 1d20+5");
    expect(dice).toContain('data-mode="dice" data-dice="1" data-sides="20" data-mod="5" data-min="1" data-max="100"');
    expect(dice).toContain(">Roll again<");
    const number = await _render("random 1-6");
    expect(number).toContain('data-mode="number" data-dice="2" data-sides="6" data-mod="0" data-min="1" data-max="6"');
    expect(number).toContain('data-between="Between {min} and {max}"');
  });
});
