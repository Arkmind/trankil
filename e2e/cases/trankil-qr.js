import { encodeQr, qrPath } from "../../plugins/trankil-qr/lib/qr.js";

const CARD = '.tk-w[data-tk="qr"]';
const PATH = `${CARD} .tk-qr-paper svg path`;

const encodes = (content) => async (page, { expect }) => {
  const shown = await page.attr(PATH, "d");
  expect(shown === qrPath(encodeQr(content).modules), `the drawn code does not encode ${JSON.stringify(content)}`);
};

const wifi = (ssid, password, security = "WPA") => {
  const e = (v) => String(v).replace(/([\\;,":])/g, "\\$1");
  return security === "nopass" ? `WIFI:T:nopass;S:${e(ssid)};;` : `WIFI:T:${security};S:${e(ssid)};P:${e(password)};;`;
};

export default [
  {
    q: "qr trankil.home",
    kind: "qr",
    has: ["https://trankil.home", "Scan to open it on a phone.", "Download PNG", "Wi-Fi code"],
    act: encodes("https://trankil.home"),
  },
  { q: "qr code https://example.com/a?b=c&d=é", kind: "qr", has: "https://example.com/a?b=c&d=é", act: encodes("https://example.com/a?b=c&d=é") },
  { q: "qr code pour example.com", kind: "qr", has: ["https://example.com", "Scannez-le pour l'ouvrir sur un téléphone.", "Télécharger"], act: encodes("https://example.com") },
  { q: "générer un qr code pour degoog.org", kind: "qr", has: "https://degoog.org", act: encodes("https://degoog.org") },
  { q: "qr code me@example.com", kind: "qr", has: ["me@example.com", "Scan to write an email from a phone."], act: encodes("mailto:me@example.com") },
  { q: "qr code 06 12 34 56 78", kind: "qr", has: ["06 12 34 56 78", "Scan to call from a phone."], act: encodes("tel:0612345678") },
  { q: "qr code texte bonjour tout le monde", kind: "qr", has: "bonjour tout le monde", act: encodes("bonjour tout le monde") },
  { q: 'qr code "Ça marche, très bien"', kind: "qr", has: "Ça marche, très bien", act: encodes("Ça marche, très bien") },
  {
    name: "a long link gets the larger code",
    q: `qr https://example.com/${"a".repeat(120)}`,
    kind: "qr",
    act: async (page, { expect }) => {
      expect((await page.attr(`${CARD} .tk-qr-paper svg`, "width")) === "160", "a version 6+ code should be drawn at 160 px");
      await encodes(`https://example.com/${"a".repeat(120)}`)(page, { expect });
    },
  },
  {
    name: "the instance's own address says so",
    path: "/search?q=" + encodeURIComponent(`qr ${process.env.E2E_BASE || "http://127.0.0.1:4477"}/`),
    q: `qr ${process.env.E2E_BASE || "http://127.0.0.1:4477"}/`,
    kind: "qr",
    has: "Scan to open your instance on a phone.",
  },
  {
    name: "a Wi-Fi code built in the page, then back to the link",
    q: "qr code pour example.com",
    kind: "qr",
    act: async (page, { expect }) => {
      const link = await page.attr(PATH, "d");
      await page.click(`${CARD} [data-qr-wifi]`);
      expect(!(await page.eval(`document.querySelector('${CARD} .tk-qr-wifi').hidden`)), "the Wi-Fi form did not open");
      expect(await page.eval(`document.querySelector('${CARD} .tk-qr-paper').hasAttribute("data-empty")`), "the code should be empty until a network name is typed");
      expect((await page.text(`${CARD} .tk-qr-text`)) === "Tapez le nom du réseau ci-dessous", `text: ${await page.text(`${CARD} .tk-qr-text`)}`);
      await page.type(`${CARD} input[name="ssid"]`, "Maison;Wi-Fi");
      await page.type(`${CARD} input[name="password"]`, 'p@ss:"word"');
      await page.waitFor(`document.querySelector('${CARD} .tk-qr-text').textContent === "Wi-Fi · Maison;Wi-Fi"`, { timeout: 5000 });
      await page.sleep(400);
      let d = await page.attr(PATH, "d");
      expect(d === qrPath(encodeQr(wifi("Maison;Wi-Fi", 'p@ss:"word"')).modules), "the Wi-Fi code does not match the network");
      expect((await page.text(`${CARD} .tk-qr-text`)) === "Wi-Fi · Maison;Wi-Fi", `text: ${await page.text(`${CARD} .tk-qr-text`)}`);
      await page.eval(`(() => { const s = document.querySelector('${CARD} select[name="security"]'); s.value = "nopass"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
      await page.sleep(200);
      d = await page.attr(PATH, "d");
      expect(d === qrPath(encodeQr(wifi("Maison;Wi-Fi", "", "nopass")).modules), "the open-network code does not match");
      await page.click(`${CARD} [data-qr-wifi]`);
      expect((await page.attr(PATH, "d")) === link && (await page.text(`${CARD} .tk-qr-text`)) === "https://example.com", "closing the form should bring the link back");
    },
  },
  {
    name: "qr wifi opens the form and Download PNG makes a PNG",
    q: "qr wifi",
    kind: "qr",
    has: ["Network name", "Password", "Security", "Stays in this page"],
    act: async (page, { expect }) => {
      expect(await page.eval(`document.querySelector('${CARD} [data-qr-download]').disabled`), "download should wait for a code");
      const fit = await page.eval(`(() => { const form = document.querySelector('${CARD} .tk-qr-wifi').getBoundingClientRect().width; const select = document.querySelector('${CARD} select[name="security"]'); return { share: [...document.querySelectorAll('${CARD} .tk-qr-wifi .tk-fld')].map((f) => f.getBoundingClientRect().width / form), clipped: select.scrollWidth > select.clientWidth + 1 }; })()`);
      expect(fit.share.every((s) => s > 0.3) || fit.share.every((s) => s > 0.95), `Wi-Fi fields take ${fit.share.map((s) => Math.round(s * 100)).join("%, ")}% of the form`);
      await page.type(`${CARD} input[name="ssid"]`, "Trankil");
      await page.waitFor(`!document.querySelector('${CARD} [data-qr-download]').disabled`, { timeout: 5000 });
      await page.eval(`(() => { window.__tkDl = null; const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) { window.__tkDl = { name: this.download, href: this.href }; return; } return click.call(this); }; })()`);
      await page.click(`${CARD} [data-qr-download]`);
      await page.waitFor("window.__tkDl", { timeout: 4000 });
      const info = await page.eval(`(async () => { const d = window.__tkDl; if (!d) return null; const blob = await (await fetch(d.href)).blob(); const bmp = await createImageBitmap(blob); return { name: d.name, type: blob.type, w: bmp.width, h: bmp.height }; })()`);
      const n = encodeQr(wifi("Trankil", "")).modules.length;
      expect(info && info.name === "qr-code.png" && info.type === "image/png" && info.w === (n + 8) * 10 && info.h === info.w, `download: ${JSON.stringify(info)}, expected ${(n + 8) * 10} px`);
    },
  },
  { q: "qr code generator", none: "qr" },
  { q: "qr code python", none: "qr" },
  { q: "lecteur qr code", none: "qr" },
  { q: "qr code index.js", none: "qr" },
  { q: "qr code bonjour", none: "qr" },
];
