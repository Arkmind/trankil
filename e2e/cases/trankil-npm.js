const CARD = '.tk-w[data-tk="npm"]';

export default [
  { q: "lodash npm", kind: "npm", has: ["lodash", "npm i lodash", "Weekly", "Deps"] },
  { q: "npm install express", kind: "npm", has: ["express", "npm i express"] },
  { q: "npm zod", kind: "npm", has: ["zod", "Built in"], act: async (page, { expect }) => {
    await page.click(`${CARD} [data-pm="pnpm"]`);
    const cmd = await page.text(`${CARD} .tk-npm-cmd`);
    expect(cmd === "pnpm add zod", `after pnpm chip: ${JSON.stringify(cmd)}`);
    await page.click(`${CARD} [data-pm="bun"]`);
    const bun = await page.text(`${CARD} .tk-npm-cmd`);
    expect(bun === "bun add zod", `after bun chip: ${JSON.stringify(bun)}`);
  } },
  { q: "npm @types/node", kind: "npm", has: ["@types/node"] },
  { q: "yarn add react", kind: "npm", has: ["react"] },
  { q: "paquet npm axios", kind: "npm", has: ["axios", "Par semaine", "Dépendances"], not: ["Weekly"] },
  { q: "installer express avec npm", kind: "npm", has: ["express"] },
  { q: "request npm", kind: "npm", has: ["request", /Deprecated|Obsolète/i] },
  { q: "npm install", none: "npm" },
  { q: "npm error", none: "npm" },
  { q: "npm zzqxwv-not-a-package-qq", none: "npm" },
];
