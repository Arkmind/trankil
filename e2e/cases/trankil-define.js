const CARD = '.tk-w[data-tk="define"]';

export default [
  { q: "define serendipity", kind: "define", has: ["serendipity", "Noun", /fortunate|luck|chance/i, "Wiktionary"] },
  { q: "meaning of ephemeral", kind: "define", has: ["ephemeral", "Adjective", /short|brief|day/i] },
  { q: "what does ubiquitous mean", kind: "define", has: ["ubiquitous", /everywhere/i] },
  { q: "serendipity meaning", kind: "define", has: "serendipity" },
  { q: "définition de flâner", kind: "define", has: ["flâner", "Verbe", /promener|musard/i, "Wiktionnaire"], not: [/\bVerb\b/, "Wiktionary"] },
  { q: "definition de flaner", kind: "define", has: ["flâner", "Verbe"] },
  { q: "que veut dire ephemere", kind: "define", has: [/[ée]ph[ée]m[èe]re/, /jour|dur/i] },
  { q: "que veut dire procrastiner", kind: "define", has: ["procrastiner", /remettre|demain|tard/i] },
  { q: "que signifie éphémère", kind: "define", has: ["éphémère", /dur|jour/i] },
  { q: "c'est quoi la définition de résilience", kind: "define", has: ["résilience", "Nom"] },
  { q: "définir sérendipité", kind: "define", has: ["sérendipité"] },
  { q: "signification du mot hygge", kind: "define", has: ["hygge"] },
  { q: "synonyme de rapide", kind: "define", has: ["rapide", "Adjectif"], act: async (page, { expect }) => {
    const n = await page.count(`${CARD} .tk-def-syn a.tk-chip`);
    expect(n > 0, "no synonym chips for rapide");
    const href = await page.attr(`${CARD} .tk-def-syn a.tk-chip`, "href");
    expect(/^\?q=d%C3%A9finir%20/.test(href || ""), `synonym chip href ${href}`);
  } },
  { q: "rapide synonyme", kind: "define", has: "rapide" },
  { q: "étymologie de travail", kind: "define", has: ["travail", /tripalium|latin/i] },
  { q: "comment prononcer quinoa", kind: "define", has: "quinoa" },
  { q: "definition wanderlust", kind: "define", has: ["wanderlust", /travel|wander/i] },
  { q: "define run", kind: "define", has: ["run", "Verb"], act: async (page, { expect }) => {
    await page.click(`${CARD} [data-say]`);
    await page.sleep(300);
    const pressed = await page.attr(`${CARD} [data-say]`, "aria-pressed");
    expect(pressed === "true" || pressed === "false", `speaker aria-pressed ${pressed}`);
  } },
  { q: "meaning of xqzvbnwtr", none: "define" },
  { q: "définition de azertyuiopq", none: "define" },
  { q: "define", none: "define" },
  { q: "rêve signification serpent", none: "define" },
  { q: "signification des couleurs", none: "define" },
  { q: "traduire bonjour en anglais", none: "define" },
];
