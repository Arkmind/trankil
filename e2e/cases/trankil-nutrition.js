const CARD = '.tk-w[data-tk="nutrition"]';

export default [
  { q: "calories banane", kind: "nutrition", has: ["Banane", "kcal", "Glucides"], not: ["Carbohydrates"] },
  { q: "calories in a banana", kind: "nutrition", has: [/banana/i, "105", "kcal"] },
  { q: "kcal in 100g rice", kind: "nutrition", has: [/Rice, white, long-grain/i, "100 g", "365"], not: /brown/i },
  { q: "calories riz", kind: "nutrition", has: ["Riz", "Rice, white, long-grain"] },
  { q: "combien de calories dans un avocat", kind: "nutrition", has: ["Avocat", "kcal", "1 avocat (201 g)"], not: "NS as to" },
  { q: "calories 2 oeufs", kind: "nutrition", has: [/Œufs|Oeufs/i, /2 ×/] },
  { q: "protéines dans 200g de poulet", kind: "nutrition", has: ["Poulet", "200 g", "Protéines"] },
  { q: "calories pomme", kind: "nutrition", has: ["Pomme", "kcal"] },
  { q: "calories 1,5 kg de pommes de terre", kind: "nutrition", has: [/pommes de terre/i, /1\s?500 g/] },
  { q: "valeurs nutritionnelles du saumon", kind: "nutrition", has: ["Saumon", "Lipides"] },
  { q: "nutrition facts avocado", kind: "nutrition", has: [/avocado/i, "Fat"] },
  { q: "how many calories in a slice of bread", kind: "nutrition", has: [/bread/i, /slice/i] },
  { q: "calories in an apple", kind: "nutrition", has: [/apple/i, "kcal"], act: async (page, { expect }) => {
    const before = await page.text(`${CARD} .tk-nut-big`);
    await page.eval(`(() => { const s = document.querySelector('${CARD} select[data-portion]'); s.value = "100"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    await page.sleep(200);
    const after = await page.text(`${CARD} .tk-nut-big`);
    expect(after === "52", `100 g of apple shows ${JSON.stringify(after)} kcal (was ${before})`);
  } },
  { q: "calories burned running", none: "nutrition" },
  { q: "how many calories should i eat", none: "nutrition" },
  { q: "calorie calculator", none: "nutrition" },
  { q: "combien de calories par jour", none: "nutrition" },
];
