import { describe, expect, spyOn, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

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
      expect(out.html).toContain('data-heads="Face" data-tails="Pile"');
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

describe("trankil-random: coin, dice and number tools for AI mode", () => {
  const FR = aiContext({ locale: "fr-FR", lang: "fr" });
  const _tools = async () => (await aiToolsOf(slot)).tools;
  const _french = async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-random", "fr") });
  };

  test("offers the three draws in the random group", async () => {
    const tools = await _tools();
    expect(Object.keys(tools)).toEqual(["flip_coin", "roll_dice", "random_number"]);
    for (const tool of Object.values(tools)) expect(tool.group).toBe("random");
    expect(tools.flip_coin.call({})).toBe("flip_coin()");
    expect(tools.flip_coin.call({ count: 3 })).toBe("flip_coin(3)");
    expect(tools.roll_dice.call({ dice: "3d6 + 2" })).toBe("roll_dice(3d6+2)");
    expect(tools.random_number.call({ min: 5, max: 9 })).toBe("random_number(5, 9)");
    expect(tools.random_number.call({})).toBe("random_number(1, 100)");
  });

  test("draws with the crypto generator", async () => {
    const spy = spyOn(crypto, "getRandomValues").mockImplementation((buf) => {
      buf[0] = 7;
      return buf;
    });
    try {
      const tools = await _tools();
      expect((await tools.roll_dice.run({ dice: "d6" }, aiContext())).text).toBe("Rolled d6 with the server's cryptographic random generator: 2.");
      expect((await tools.flip_coin.run({}, aiContext())).text).toBe("Flipped one coin with the server's cryptographic random generator: tails.");
      expect((await tools.random_number.run({ min: 10, max: 19 }, aiContext())).text).toBe("Drew 17 at random between 10 and 19 (both included) with the server's cryptographic random generator.");
      expect(spy).toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  test("flips coins and counts them, in the conversation's language", async () => {
    const tools = await _tools();
    const one = await tools.flip_coin.run({ count: 1 }, aiContext());
    expect(["Heads", "Tails"]).toContain(one.summary);
    const many = await tools.flip_coin.run({ count: 10 }, aiContext());
    const [, heads, tails] = many.text.match(/Totals: (\d+) heads, (\d+) tails\./);
    expect(Number(heads) + Number(tails)).toBe(10);
    expect(many.text.match(/generator: (.+)\. Totals/)[1].split(", ").every((f) => f === "heads" || f === "tails")).toBe(true);
    expect(many.text.match(/generator: (.+)\. Totals/)[1].split(", ")).toHaveLength(10);
    expect(many.summary).toBe(`10 coins: ${heads} heads, ${tails} tails`);
    await _french();
    expect(["Pile", "Face"]).toContain((await tools.flip_coin.run({}, FR)).summary);
    const four = await tools.flip_coin.run({ count: 4 }, FR);
    expect(four.summary).toMatch(/^4 pièces : \d face, \d pile$/);
    const [, frHeads] = four.text.match(/Totals: (\d+) heads/);
    expect(four.summary.startsWith(`4 pièces : ${frHeads} face`)).toBe(true);
    const spy = spyOn(crypto, "getRandomValues").mockImplementation((buf) => {
      buf[0] = 7;
      return buf;
    });
    try {
      expect((await tools.flip_coin.run({}, aiContext())).summary).toBe("Tails");
      expect((await tools.flip_coin.run({}, FR)).summary).toBe("Pile");
    } finally {
      spy.mockRestore();
    }
  });

  test("refuses coin counts out of bounds", async () => {
    const tools = await _tools();
    for (const count of [0, 101, 2.5, "many"]) {
      const out = await tools.flip_coin.run({ count }, aiContext());
      expect(out.text).toContain("1 to 100 coins");
      expect(out.text).toContain("Nothing was flipped");
      expect(out.summary).toBe("Not a draw the widget can do");
    }
  });

  test("rolls dice in NdM+K notation, each die within its sides", async () => {
    const tools = await _tools();
    const out = await tools.roll_dice.run({ dice: "3d6+2" }, aiContext());
    const [, a, b, c, total] = out.text.match(/: (\d) \+ (\d) \+ (\d) \+ 2 = (\d+)\.$/).map(Number);
    expect([a, b, c].every((d) => d >= 1 && d <= 6)).toBe(true);
    expect(total).toBe(a + b + c + 2);
    expect(out.summary).toBe(`3d6+2 · ${a} + ${b} + ${c} + 2 = ${total}`);
    const minus = await tools.roll_dice.run({ dice: "2d4-1" }, aiContext());
    expect(minus.text).toMatch(/: \d \+ \d - 1 = \d+\.$/);
    expect(minus.summary).toMatch(/^2d4-1 · \d \+ \d − 1 = \d+$/);
    const seen = new Set();
    for (let i = 0; i < 600; i++) seen.add(Number((await tools.roll_dice.run({ dice: "d6" }, aiContext())).text.match(/: (\d+)\.$/)[1]));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    await _french();
    const big = await tools.roll_dice.run({ dice: "1d1000+999" }, FR);
    expect(big.summary).toMatch(/^d1000\+999 · [\d\u202f]+ \+ 999 = [\d\u202f]+$/);
  });

  test("refuses dice outside the widget's limits", async () => {
    const tools = await _tools();
    for (const dice of ["21d6", "2d1", "2d1001", "d6+1000", "0d6", "banana", ""]) {
      const out = await tools.roll_dice.run({ dice }, aiContext());
      expect(out.text).toContain("Nothing was rolled");
      expect(out.text).toContain("1 to 20 dice, 2 to 1000 sides");
      expect(out.summary).toBe("Not a draw the widget can do");
    }
    expect((await tools.roll_dice.run({ dice: "20d1000-999" }, aiContext())).text).toMatch(/^Rolled 20d1000-999/);
  });

  test("draws a number in a range, both ends included", async () => {
    const tools = await _tools();
    const values = new Set();
    for (let i = 0; i < 200; i++) {
      const out = await tools.random_number.run({ min: 3, max: 1 }, aiContext());
      values.add(Number(out.text.match(/^Drew (\d+) at random between 1 and 3/)[1]));
    }
    expect([...values].sort()).toEqual([1, 2, 3]);
    const plain = await tools.random_number.run({}, aiContext());
    const value = Number(plain.text.match(/^Drew (\d+)/)[1]);
    expect(value >= 1 && value <= 100).toBe(true);
    expect(plain.summary).toBe(`${value}, between 1 and 100`);
    await _french();
    expect((await tools.random_number.run({ min: 1000, max: 1000000 }, FR)).summary).toMatch(/^[\d\u202f]+, entre 1\u202f000 et 1\u202f000\u202f000$/);
  });

  test("refuses ranges it cannot draw from", async () => {
    const tools = await _tools();
    for (const [min, max] of [[5, 5], [1, 2e9], [-2e9, 0], [1.5, 3], ["a", 3]]) {
      const out = await tools.random_number.run({ min, max }, aiContext());
      expect(out.text).toContain("Nothing was drawn");
      expect(out.summary).toBe("Not a draw the widget can do");
    }
  });
});
