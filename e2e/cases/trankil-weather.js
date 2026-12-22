const CARD = '.tk-w[data-tk="weather"]';
const UNIT = `${CARD} [data-tk-unit]`;

const temps = (page) => page.eval(`[...document.querySelectorAll(${JSON.stringify(`${CARD} [data-c]`)})].map((el) => [Number(el.dataset.c), el.textContent.trim()])`);

const sane = (unit) => async (page, { expect }) => {
  const list = await temps(page);
  expect(list.length >= 10, `only ${list.length} temperatures`);
  for (const [c, shown] of list) {
    const want = Math.round(unit === "f" ? (c * 9) / 5 + 32 : c);
    expect(shown === `${Object.is(want, -0) ? 0 : want}°`, `${c} °C shows ${shown} in ${unit}`);
    expect(c > -40 && c < 45, `implausible ${c} °C`);
  }
  return list.slice(0, 3).map((t) => t[1]).join(" ");
};

const focusedDay = (index, unit = "c") => async (page, { expect }) => {
  const at = await page.eval(`[...document.querySelectorAll(${JSON.stringify(`${CARD} .tk-we-day`)})].findIndex((li) => li.getAttribute("aria-current") === "date")`);
  expect(at === index, `focused day is ${at}, expected ${index}`);
  return sane(unit)(page, { expect });
};

export default [
  { q: "weather tomorrow", kind: "weather", has: ["now", "Open-Meteo", "°F · switch to °C"], act: focusedDay(1, "f") },
  { q: "météo Lyon", kind: "weather", has: ["Lyon · maintenant", "°C · passer en °F", "auj."], not: ["now", "Today", "°F ·"], act: sane("c") },
  { q: "meteo lyon demain", kind: "weather", has: ["Lyon"], act: focusedDay(1) },
  { q: "quel temps fait-il à Paris ?", kind: "weather", has: ["Paris · maintenant", "Ressenti"], act: sane("c") },
  { q: "quel temps a marseille ce week-end", kind: "weather", has: ["Marseille"], act: sane("c") },
  { q: "il va pleuvoir demain à Lille ?", kind: "weather", has: ["Lille"], act: focusedDay(1) },
  { q: "est-ce qu'il va neiger à Chamonix", kind: "weather", has: ["Chamonix"] },
  {
    q: "température à Brest",
    kind: "weather",
    has: ["Brest"],
    act: async (page, ctx) => {
      const where = await page.attr(`${CARD} .tk-we-head .tk-m`, "title");
      ctx.expect(/France/.test(where || ""), `Brest is in ${JSON.stringify(where)}`);
      return sane("c")(page, ctx);
    },
  },
  { q: "combien il fait à Toulouse", kind: "weather", has: ["Toulouse"] },
  { q: "météo New York", kind: "weather", has: ["New York · maintenant", "°C · passer en °F"], act: sane("c") },
  { q: "weather in new york", kind: "weather", has: ["New York · now", "°F · switch to °C", "Feels like"], act: sane("f") },
  { q: "prévisions météo Nantes 7 jours", kind: "weather", has: ["Nantes"] },
  { q: "météo du jour", kind: "weather", has: ["maintenant"] },
  { q: "quel temps fera-t-il samedi à Nice", kind: "weather", has: ["Nice"], act: focusedDay(new Date().getDay() === 6 ? 0 : 6 - new Date().getDay()) },
  { q: "météo Saint-Étienne", kind: "weather", has: ["Saint-"] },
  { q: "meteo saint etienne", kind: "weather", has: ["Saint-"] },
  { q: "pluie demain Bordeaux", kind: "weather", has: ["Bordeaux"] },
  { q: "météo Tromsø", kind: "weather", has: ["Tromsø"] },
  {
    q: "météo Rennes",
    kind: "weather",
    act: async (page, { expect }) => {
      await page.click(UNIT);
      const label = await page.text(UNIT);
      expect(label === "°F · passer en °C", `after one click the button reads ${JSON.stringify(label)}`);
      await sane("f")(page, { expect });
      await page.click(UNIT);
      expect((await page.text(UNIT)) === "°C · passer en °F", "second click goes back to °C");
      return sane("c")(page, { expect });
    },
  },
  { q: "weather channel", none: "weather" },
  { q: "temps de cuisson pâtes", none: "weather" },
  { q: "temps partiel", none: "weather" },
  { q: "le temps des cerises", none: "weather" },
  { q: "rain man", none: "weather" },
  { q: "température corps humain", none: "weather" },
  { q: "temps de trajet paris lyon", none: "weather" },
];
