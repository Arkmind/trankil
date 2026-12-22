const CARD = '.tk-w[data-tk="color"]';

const grant = (page) =>
  page.cdp.send("Browser.grantPermissions", { origin: new URL(page.base).origin, permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] }).catch(() => {});

export default [
  {
    q: "#5b8a72",
    kind: "color",
    has: ["#5B8A72", "RGB 91, 138, 114", "HSL 149°, 21%, 45%", "White text on it: 3.9 : 1, large text only", "Black text on it: 5.3 : 1"],
    act: async (page, { expect }) => {
      expect((await page.count(`${CARD} .tk-col-shade`)) === 7, "7 shades expected");
      const current = await page.attr(`${CARD} .tk-col-shade[aria-current="true"]`, "title");
      expect(current === "#5B8A72", `current shade ${current}`);
      const left = await page.eval(`document.querySelector('${CARD} .tk-col-knob')?.style.left`);
      expect(left === "41.5%", `hue knob at ${left}`);
    },
  },
  { q: "rgb(91, 138, 114)", kind: "color", has: ["#5B8A72", "149°, 21%, 45%"] },
  { q: "rgb 91 138 114", kind: "color", has: "#5B8A72" },
  { q: "rgba(91,138,114,0.5)", kind: "color", has: ["#5B8A7280", "91, 138, 114 · 50%"] },
  { q: "hsl(149, 21%, 45%)", kind: "color", has: "149°, 21%, 45%" },
  { name: "hsl written with spaces", q: "hsl 149 21 45", kind: "color", has: "149°, 21%, 45%" },
  { q: "#fff", kind: "color", has: ["#FFFFFF", "255, 255, 255", "Black text on it: 21.0 : 1"] },
  { q: "#000000", kind: "color", has: ["#000000", "White text on it: 21.0 : 1"] },
  { q: "#c0ffee", kind: "color", has: "#C0FFEE" },
  { name: "a 0x hex code", q: "0xff5733", kind: "color", has: "#FF5733" },
  { q: "hex to rgb #5b8a72", kind: "color", has: "91, 138, 114" },
  { q: "couleur #5b8a72", kind: "color", has: ["Texte blanc dessus : 3,9 : 1, gros texte seulement", "Nom"] },
  { q: "code couleur rouge", kind: "color", has: ["#FF0000", "Rouge"] },
  { q: "rouge en hexa", kind: "color", has: "#FF0000" },
  { q: "couleur bleu marine", kind: "color", has: ["#000080", "Bleu marine"] },
  { q: "code couleur bordeaux", kind: "color", has: "#800000" },
  { name: "a French colour that CSS lacks", q: "code couleur bleu canard", kind: "color", has: ["#048B9A", "Bleu canard"] },
  { q: "couleur vert d'eau", kind: "color", has: ["#B0F2B6", "Vert d'eau"] },
  { q: "couleur taupe", kind: "color", has: ["#463F32", "Taupe"] },
  { q: "couleur blanche", kind: "color", has: ["#FFFFFF", "Blanc"] },
  { q: "tomato color", kind: "color", has: ["#FF6347", "Name tomato"] },
  { q: "red to rgb", kind: "color", has: "255, 0, 0" },
  { q: "#decade", none: "color" },
  { q: "#hashtag", none: "color" },
  { q: "#1234", none: "color" },
  { q: "noir", none: "color" },
  { q: "rose", none: "color" },
  { q: "pantone 2025", none: "color" },
  {
    name: "copy the code and follow a shade",
    q: "#5b8a72",
    kind: "color",
    act: async (page, { expect }) => {
      await grant(page);
      await page.click(`${CARD} [data-copy]`);
      await page.sleep(200);
      const label = await page.text(`${CARD} [data-copy]`);
      expect(label === "Copied", `copy button says ${JSON.stringify(label)}`);
      const clip = await page.eval("navigator.clipboard.readText().catch((e) => 'ERR ' + e.message)");
      expect(clip === "#5B8A72", `clipboard holds ${JSON.stringify(clip)}`);
      await page.waitFor(`document.querySelector('${CARD} [data-copy]').textContent === "Copy hex"`, { timeout: 4000 });
      const back = await page.text(`${CARD} [data-copy]`);
      expect(back === "Copy hex", `the copy label is ${JSON.stringify(back)} after 2 s`);
      const target = await page.attr(`${CARD} .tk-col-shade:first-child`, "title");
      await page.click(`${CARD} .tk-col-shade:first-child`);
      const ok = await page.waitFor(`document.querySelector('${CARD}')?.dataset.hex === ${JSON.stringify(target)}`, { timeout: 15000 });
      expect(ok, `the darkest shade did not open ${target}`);
    },
  },
];
