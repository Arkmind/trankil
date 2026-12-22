const CARD = '.tk-w[data-tk="stackoverflow"]';

export default [
  { q: "js remove duplicates array", kind: "stackoverflow", has: [/Accepted answer|Top answer/i, /votes?/, "Stack Overflow"], timeout: 20000 },
  { q: "how to reverse a string in python", kind: "stackoverflow", has: [/\[::-1\]/], timeout: 20000 },
  { q: "how to center a div", kind: "stackoverflow", has: [/center/i], timeout: 20000 },
  { q: "comment centrer une div", kind: "stackoverflow", has: [/center/i, /votes/, "Copier"], not: ["Copy", "Accepted answer"], timeout: 20000 },
  { q: "git undo last commit", kind: "stackoverflow", has: [/git reset|git revert/], not: /--amend/, timeout: 20000, act: async (page, { sel, expect }) => {
    const ok = await page.exists(`${CARD} [data-so-copy]`);
    expect(ok, "no copy button");
    if (!ok) return;
    await page.click(`${CARD} [data-so-copy]`);
    await page.sleep(300);
  } },
  { q: "python trier un dictionnaire par valeur", kind: "stackoverflow", has: [/sorted|sort/], timeout: 20000 },
  { q: "comment annuler le dernier commit", kind: "stackoverflow", has: [/git/], timeout: 20000 },
  { q: "remove duplicates from array", none: "stackoverflow" },
  { q: "python download", none: "stackoverflow" },
  { q: "how to calculate profit margin", none: "stackoverflow" },
  { q: "apprendre javascript", none: "stackoverflow" },
];
