const CARD = '.tk-w[data-tk="translate"]';
const RESULT = `${CARD} [data-role="result"]`;

const ALWAYS = [
  { q: "google traduction", none: "translate" },
  { q: "traducteur anglais français", none: "translate" },
  { q: "deepl", none: "translate" },
  { q: "cours d'anglais", none: "translate" },
];

const WITHOUT_LIBRETRANSLATE = [
  { q: "traduire bonjour en anglais", none: "translate" },
  { q: "translate hello to french", none: "translate" },
];

const WITH_LIBRETRANSLATE = [
  { q: "traduire bonjour en anglais", kind: "translate", has: ["bonjour", "hello", "Français", "Anglais"], not: ["English"] },
  { q: "translate hello to french", kind: "translate", has: ["hello", "bonjour", "English", "French"] },
  { q: "comment dit-on merci en espagnol", kind: "translate", has: ["merci", "gracias"] },
  { q: "chat en anglais", kind: "translate", has: ["chat", "cat", /kitty/] },
  { q: "traduire bonjour", kind: "translate", has: ["hello"] },
  {
    q: "lentement en anglais",
    kind: "translate",
    timeout: 20000,
    act: async (page, { expect }) => {
      const done = await page.waitFor(`document.querySelector(${JSON.stringify(RESULT)})?.textContent.trim() === "slowly"`, { timeout: 12000 });
      expect(done, `slow translation shows ${JSON.stringify(await page.text(RESULT))}`);
    },
  },
  {
    q: "translate cat to french",
    kind: "translate",
    has: "chat",
    act: async (page, { expect }) => {
      await page.click(`${CARD} [data-swap]`);
      await page.waitFor(`document.querySelector(${JSON.stringify(RESULT)})?.textContent.trim() === "cat"`, { timeout: 5000 });
      expect((await page.text(RESULT)) === "cat", `after swap the result is ${JSON.stringify(await page.text(RESULT))}`);
      expect((await page.value(`${CARD} select[data-role="source"]`)) === "fr", "after swap the source is not French");
      await page.eval(`(() => { const s = document.querySelector('${CARD} select[data-role="target"]'); s.value = "es"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
      await page.waitFor(`document.querySelector(${JSON.stringify(RESULT)})?.textContent.trim() === "gato"`, { timeout: 5000 });
      expect((await page.text(RESULT)) === "gato", `French chat into Spanish shows ${JSON.stringify(await page.text(RESULT))}`);
    },
  },
];

export default [...ALWAYS, ...(process.env.TRANKIL_E2E_LIBRETRANSLATE ? WITH_LIBRETRANSLATE : WITHOUT_LIBRETRANSLATE)];
