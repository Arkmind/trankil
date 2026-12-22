const CARD = '.tk-w[data-tk="air-quality"]';

const BANDS = {
  eu: [["Good", "Bon"], ["Fair", "Correct"], ["Moderate", "Moyen"], ["Poor", "Médiocre"], ["Very poor", "Très médiocre"], ["Extremely poor", "Extrêmement médiocre"]],
};

const banded = async (page, { expect }) => {
  const value = Number((await page.text(`${CARD} .tk-big`)).replace(/\s/g, ""));
  const tag = await page.text(`${CARD} .tk-aq-tag`);
  const index = await page.attr(`${CARD} .tk-aq-tag`, "data-level");
  const want = [20, 40, 60, 80, 100, Infinity].findIndex((hi) => value < hi);
  expect(Number(index) === want, `AQI ${value} is in band ${index} (${tag}), expected ${want}`);
  expect(BANDS.eu[want].includes(tag), `AQI ${value} labelled ${JSON.stringify(tag)}`);
  const left = await page.eval(`parseFloat(document.querySelector(${JSON.stringify(`${CARD} .tk-aq-gauge span`)}).style.left)`);
  expect(left >= (want / 6) * 100 - 0.1 && left <= ((want + 1) / 6) * 100 + 0.1, `gauge marker at ${left}% for band ${want}`);
  return `${value} ${tag}`;
};

export default [
  { q: "air quality", kind: "air-quality", has: ["European AQI", "PM2.5", "PM10", "Ozone", "µg/m³", "About the index"], act: banded },
  { q: "air quality paris", kind: "air-quality", has: ["Paris · European AQI"], act: banded },
  { q: "qualité de l'air Lyon", kind: "air-quality", has: ["Lyon", "Ozone", "Pollens"], not: ["About the index", "Pollen:"], act: banded },
  { q: "qualité de l’air à Marseille", kind: "air-quality", has: ["Marseille"], act: banded },
  { q: "pollution Paris", kind: "air-quality", has: ["Paris"], act: banded },
  { q: "indice atmo Grenoble", kind: "air-quality", has: ["Grenoble"], act: banded },
  { q: "pollution de l'air à Lille", kind: "air-quality", has: ["Lille"], act: banded },
  { q: "pic de pollution Paris", kind: "air-quality", has: ["Paris"] },
  { q: "aqi delhi", kind: "air-quality", has: ["Delhi"], act: banded },
  { q: "air quality beijing", kind: "air-quality", has: ["Beijing"], act: banded },
  { q: "pollen lyon", kind: "air-quality", has: ["Lyon"] },
  { q: "pollens à Montpellier", kind: "air-quality", has: ["Montpellier", "Pollens"] },
  { q: "particules fines Grenoble", kind: "air-quality", has: ["Grenoble", "PM2,5"] },
  { q: "air quality new york", kind: "air-quality", has: ["New York"], not: "Pollen", act: banded },
  { q: "qualité de l'air à Brest", kind: "air-quality", act: async (page, ctx) => {
    const where = await page.attr(`${CARD} .tk-aq-head .tk-m`, "title");
    ctx.expect(/France/.test(where || ""), `Brest is in ${JSON.stringify(where)}`);
    return banded(page, ctx);
  } },
  { q: "air quality monitor", none: "air-quality" },
  { q: "pollution plastique", none: "air-quality" },
  { q: "purificateur d'air", none: "air-quality" },
  { q: "ozone layer", none: "air-quality" },
  { q: "couche d'ozone", none: "air-quality" },
  { q: "pollution sonore", none: "air-quality" },
  { q: "aqi meaning", none: "air-quality" },
];
