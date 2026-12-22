const CARD = '.tk-w[data-tk="my-ip"]';
const BUTTON = `${CARD} [data-tk-speed]`;

const values = (page) => page.eval(`["down", "up", "ping"].map((k) => document.querySelector(${JSON.stringify(CARD)} + " [data-ip-" + k + "]")?.textContent.trim())`);

const measured = async (page, { expect }) => {
  const done = await page.waitFor(`!document.querySelector(${JSON.stringify(CARD)})?.dataset.running && /\\d/.test(document.querySelector(${JSON.stringify(`${CARD} [data-ip-up]`)})?.textContent || "")`, { timeout: 30000 });
  const got = await values(page);
  expect(done, `speed test did not finish: ${got.join(" / ")}`);
  for (const v of got) expect(/^\d[\d\s.,\u202f]*$/.test(v || ""), `tile shows ${JSON.stringify(v)}`);
  return got.join(" / ");
};

const run = async (page, ctx) => {
  await page.click(BUTTON);
  const out = await measured(page, ctx);
  const label = await page.text(BUTTON);
  ctx.expect(/again|nouveau|Relancer/i.test(label), `button reads ${JSON.stringify(label)} after the run`);
  return out;
};

export default [
  { q: "my ip", kind: "my-ip", has: ["This instance sees you as", "127.0.0.1", "loopback address", "Your searches leave from", "ipinfo.io", "Run speed test"], act: run },
  { q: "what is my ip address?", kind: "my-ip", has: ["127.0.0.1"] },
  { q: "quelle est mon adresse ip", kind: "my-ip", has: ["Cette instance vous voit comme", "127.0.0.1", "adresse de bouclage", "Vos recherches partent de"], not: ["This instance", "loopback"] },
  { q: "mon ip", kind: "my-ip", has: ["127.0.0.1"] },
  { q: "c'est quoi mon ip ?", kind: "my-ip", has: ["127.0.0.1"] },
  { q: "adresse ip", kind: "my-ip", has: ["127.0.0.1"] },
  { q: "mon adresse ip publique", kind: "my-ip", has: ["Vos recherches partent de"] },
  { q: "speed test", kind: "my-ip", has: ["Down", "Up", "Ping", "Mb/s", "ms"], act: measured },
  { q: "test de débit", kind: "my-ip", has: ["Descendant", "Montant"], act: measured },
  { q: "test debit fibre", kind: "my-ip" },
  { q: "tester ma connexion internet", kind: "my-ip" },
  { q: "quel est mon débit internet", kind: "my-ip" },
  { q: "ip address of google.com", none: "my-ip" },
  { q: "ip camera", none: "my-ip" },
  { q: "what is an ip address", none: "my-ip" },
  { q: "adresse ip définition", none: "my-ip" },
  { q: "ipv6 vs ipv4", none: "my-ip" },
];
