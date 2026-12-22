const CARD = '.tk-w[data-tk="calculator"]';
const RESULT = `${CARD} .tk-calc-result`;
const EXPR = `${CARD} .tk-calc-expr`;
const key = (insert) => `${CARD} [data-insert="${insert}"]`;
const act = (name) => `${CARD} [data-act="${name}"]`;

const press = async (page, keys) => {
  for (const k of keys) await page.click(k.startsWith("@") ? act(k.slice(1)) : key(k));
  await page.sleep(250);
};

export default [
  { q: "1982 - 2026", kind: "calculator", has: "-44" },
  { q: "2026 - 1982 =", kind: "calculator", has: "44", not: "-44" },
  { name: "2026-1982 without spaces is a subtraction, not a year range", q: "2026-1982", kind: "calculator", has: "44", not: "-44" },
  { q: "combien font 2026 - 1982", kind: "calculator", has: "44" },
  { q: "1939-1945", none: "calculator" },
  { name: "an ascending year range stays a search", q: "1982-2026", none: "calculator" },
  { q: "2 + 2 * 3", kind: "calculator", has: "8" },
  { q: "2^3^2", kind: "calculator", has: "512" },
  { q: "7 fois 8", kind: "calculator", has: "56" },
  { q: "combien font 12 divisé par 4", kind: "calculator", has: "3" },
  { q: "racine carrée de 144", kind: "calculator", has: "12", act: async (page, { expect }) => expect((await page.value(EXPR)) === "√(144)", `expression shows ${JSON.stringify(await page.value(EXPR))}`) },
  { q: "2 puissance 10", kind: "calculator", has: "1 024" },
  { q: "factorielle de 5", kind: "calculator", has: "120" },
  { q: "sin(30°)", kind: "calculator", has: "0.5" },
  { q: "20% of 80", kind: "calculator", has: "16" },
  { q: "15 % de 80", kind: "calculator", has: "12" },
  { q: "100 + 10%", kind: "calculator", has: "110" },
  { name: "a % between two numbers is a modulo", q: "15 % 4", kind: "calculator", has: "3", not: "0.6" },
  { name: "a decimal comma answers in French", q: "3,5 + 1,2", kind: "calculator", has: "4,7" },
  { name: "a big integer keeps every digit", q: "2^40", kind: "calculator", has: "1,099,511,627,776" },
  { name: "huge numbers use × 10ⁿ", q: "2^64", kind: "calculator", has: "1.844674407 × 10¹⁹", not: "E19" },
  { name: "a division by zero shows infinity", q: "1/0", kind: "calculator", has: "∞" },
  { name: "a date-like pattern with mixed separators is maths", q: "1-0.9", kind: "calculator", has: "0.1" },
  { q: "06 12 34 56 78", none: "calculator" },
  { q: "978-3-16-148410-0", none: "calculator" },
  { q: "2024-12-25", none: "calculator" },
  { q: "25/12/2024", none: "calculator" },
  { q: "v1.2.3", none: "calculator" },
  {
    name: "keypad, scientific keys, typing, backspace and clear (French card)",
    q: "calculatrice",
    kind: "calculator",
    has: "0",
    act: async (page, { expect }) => {
      await press(page, ["7", "×", "6", "@eq"]);
      await page.waitFor(`document.querySelector('${RESULT}').textContent === "42"`, { timeout: 5000 });
      let out = await page.text(RESULT);
      expect(out === "42", `7 × 6 = shows ${JSON.stringify(out)}`);
      expect((await page.value(EXPR)) === "42", "= puts the result in the expression");
      await page.type(EXPR, "1982 - 2026");
      await page.sleep(300);
      out = await page.text(RESULT);
      expect(out === "-44" || out === "−44", `typing 1982 - 2026 shows ${JSON.stringify(out)}`);
      await page.click(act("back"));
      await page.sleep(250);
      out = await page.text(RESULT);
      expect((await page.value(EXPR)) === "1982 - 202" && /1\s?780/.test(out), `backspace leaves ${JSON.stringify(await page.value(EXPR))} = ${JSON.stringify(out)}`);
      await press(page, ["@clear"]);
      expect((await page.value(EXPR)) === "" && (await page.text(RESULT)) === "0", "C clears the expression and shows 0");
      await press(page, ["√(", "2", ")"]);
      out = await page.text(RESULT);
      expect(out === "1,414213562", `√(2) shows ${JSON.stringify(out)} (French decimal comma expected)`);
      await press(page, ["@clear", "2", "^", "1", "0"]);
      out = await page.text(RESULT);
      expect(/^1\s024$/.test(out), `2^10 shows ${JSON.stringify(out)}`);
      await press(page, ["@clear", "sin(", "π", ")"]);
      out = await page.text(RESULT);
      expect(out === "0", `sin(π) shows ${JSON.stringify(out)}`);
      await page.type(EXPR, "0/0");
      await page.sleep(300);
      out = await page.text(RESULT);
      expect(out === "Erreur", `0/0 shows ${JSON.stringify(out)}`);
      await page.type(EXPR, "0,125*8");
      await page.sleep(300);
      out = await page.text(RESULT);
      expect(out === "1", `0,125*8 shows ${JSON.stringify(out)}`);
      await page.type(EXPR, "-2^2 + (2+2)*3");
      await page.sleep(300);
      out = await page.text(RESULT);
      expect(out === "8", `-2^2 + (2+2)*3 shows ${JSON.stringify(out)}`);
    },
  },
  {
    name: "typing in the expression field, Enter, infinity and unfinished input",
    q: "calculator",
    kind: "calculator",
    act: async (page, { expect }) => {
      await page.type(EXPR, "1/0");
      await page.sleep(300);
      let out = await page.text(RESULT);
      expect(out === "∞", `1/0 shows ${JSON.stringify(out)}`);
      await page.type(EXPR, "0/0");
      await page.sleep(300);
      out = await page.text(RESULT);
      expect(out === "Error", `0/0 shows ${JSON.stringify(out)}`);
      await page.type(EXPR, "7*(3+");
      await page.sleep(300);
      out = await page.text(RESULT);
      expect(out === "…", `an unfinished expression shows ${JSON.stringify(out)}`);
      await page.type(EXPR, "2^40");
      await page.key("Enter");
      await page.sleep(300);
      const value = await page.value(EXPR);
      out = await page.text(RESULT);
      expect(value === "1099511627776" && out === "1,099,511,627,776", `Enter on 2^40 gives ${JSON.stringify(value)} = ${JSON.stringify(out)}`);
      await page.type(EXPR, "123456789*987654321");
      await page.sleep(300);
      out = await page.text(RESULT);
      expect(out === "1.219326311 × 10¹⁷", `123456789*987654321 shows ${JSON.stringify(out)}`);
      await page.type(EXPR, "1e-12 * 3");
      await page.sleep(300);
      out = await page.text(RESULT);
      expect(out === "3 × 10⁻¹²", `1e-12 * 3 shows ${JSON.stringify(out)}`);
    },
  },
];
