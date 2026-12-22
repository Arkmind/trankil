const CARD = '.tk-w[data-tk="units"]';
const IN = `${CARD} .tk-unit-in`;
const OUT = `${CARD} .tk-unit-out`;
const NOTE = `${CARD} .tk-unit-note`;
const FROM = `${CARD} .tk-unit-from`;
const TO = `${CARD} .tk-unit-to`;

const pick = (page, selector, value) =>
  page.eval(`(() => { const s = document.querySelector(${JSON.stringify(selector)}); s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event("change", { bubbles: true })); return s.value; })()`);

export default [
  { q: "5 miles in km", kind: "units", has: ["8.04672", "1 mile = 1.609344 km exactly"] },
  { q: "5 miles en km", kind: "units", has: ["8,04672", "Longueur", "1 mile = 1,609344 km exactement"] },
  { q: "combien de km dans 5 miles", kind: "units", has: "8,04672" },
  { q: "100 km/h en mph", kind: "units", has: ["62,1371", "Vitesse"] },
  { q: "180 cm in feet", kind: "units", has: "5.90551" },
  { q: "37 °C en °F", kind: "units", has: ["98,6", "°F = °C × 9/5 + 32"] },
  { q: "moins 40 degrés celsius en fahrenheit", kind: "units", has: "-40" },
  { q: "0 k in c", kind: "units", has: "-273.15" },
  { q: "1,5 km en m", kind: "units", has: "1 500" },
  { q: "1 234,5 m en km", kind: "units", has: "1,2345" },
  { q: "1,000,000 m in km", kind: "units", has: "1,000" },
  { q: "10 kg en livres", kind: "units", has: ["22,0462", "Poids"] },
  { q: "combien de grammes dans une livre", kind: "units", has: "453,592" },
  { q: "1 go en mo", kind: "units", has: ["1 000", "Données"] },
  { q: "1 tb in gib", kind: "units", has: "931.3226" },
  { q: "2 c. à soupe en ml", kind: "units", has: ["29,5735", "Volume"] },
  { q: "1 gallon en litres", kind: "units", has: "3,78541" },
  { q: "20 noeuds en km/h", kind: "units", has: "37,04" },
  { name: "a French nautical mile", q: "1 mile marin en km", kind: "units", has: "1,852" },
  { q: "how many feet in a mile", kind: "units", has: "5,280" },
  { name: "a height in feet and inches", q: "5'10\" in cm", kind: "units", has: ["177.8", "Inches"] },
  { q: "5 pieds 10 en cm", kind: "units", has: ["177,8", "Pouces"] },
  { q: "5 miles", none: "units" },
  { q: "10 kg in km", none: "units" },
  { q: "a4 in cm", none: "units" },
  { q: "marathon en km", none: "units" },
  {
    name: "typing, swapping and changing units",
    q: "5 miles in km",
    kind: "units",
    act: async (page, { expect }) => {
      await page.type(IN, "26.2");
      let out = await page.text(OUT);
      expect(out === "42.1648", `26.2 mi shows ${JSON.stringify(out)} km`);
      await page.type(IN, "1,5");
      out = await page.text(OUT);
      expect(out === "2.41402", `1,5 mi shows ${JSON.stringify(out)} km`);
      await page.type(IN, "abc");
      out = await page.text(OUT);
      expect(out === "—", `abc shows ${JSON.stringify(out)}`);
      await page.type(IN, "10");
      await page.click(`${CARD} .tk-unit-eq`);
      out = await page.text(OUT);
      const from = await page.value(FROM);
      expect(from === "km" && out === "6.21371", `swap gives ${from} → ${JSON.stringify(out)}`);
      expect(/1 kilometre ≈ 0\.621371 mi/i.test(await page.text(NOTE)), `note after swap: ${JSON.stringify(await page.text(NOTE))}`);
      await pick(page, TO, "ft");
      out = await page.text(OUT);
      expect(out === "32,808.399" || out === "32,808.3990", `10 km in ft shows ${JSON.stringify(out)}`);
      const lines = await page.eval(`(() => { const el = document.querySelector('${OUT}'); return Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)); })()`);
      expect(lines === 1, `the result wraps over ${lines} lines`);
    },
  },
  {
    name: "category chips switch the unit lists",
    q: "100 km/h en mph",
    kind: "units",
    act: async (page, { expect }) => {
      await page.click(`${CARD} .tk-chip[data-cat="temperature"]`);
      let from = await page.value(FROM);
      let to = await page.value(TO);
      expect(from === "c" && to === "f", `temperature chip selects ${from} → ${to}`);
      await page.type(IN, "100");
      let out = await page.text(OUT);
      expect(out === "212", `100 °C shows ${JSON.stringify(out)} °F`);
      expect((await page.text(NOTE)) === "°F = °C × 9/5 + 32", `temperature note ${JSON.stringify(await page.text(NOTE))}`);
      await page.click(`${CARD} .tk-chip[data-cat="weight"]`);
      from = await page.value(FROM);
      to = await page.value(TO);
      out = await page.text(OUT);
      expect(from === "kg" && to === "lb" && out === "220,4623", `weight chip gives ${from} → ${to} = ${JSON.stringify(out)}`);
      const pressed = await page.eval(`[...document.querySelectorAll('${CARD} .tk-chip[aria-pressed="true"]')].map((c) => c.dataset.cat).join(",")`);
      expect(pressed === "weight", `pressed chips: ${pressed}`);
      await page.click(`${CARD} .tk-chip[data-cat="data"]`);
      await page.type(IN, "1");
      out = await page.text(OUT);
      expect(out === "1 000", `1 Go shows ${JSON.stringify(out)} Mo`);
      const label = await page.eval(`document.querySelector(${JSON.stringify(FROM)}).selectedOptions[0].textContent`);
      expect(/gigaoctet/i.test(label), `data unit label in French: ${label}`);
    },
  },
];
