import { afterAll, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-air-quality");
const BANKS = { en: bank, fr: await readLocale("trankil-air-quality", "fr") };
const { parseQuery, band, pollenLevels } = mod;

const LYON = {
  results: [
    { id: 2996944, name: "Lyon", latitude: 45.74906, longitude: 4.84789, feature_code: "PPLA", country_code: "FR", timezone: "Europe/Paris", population: 520774, country: "France", admin1: "Auvergne-Rhône-Alpes" },
  ],
};

const NEW_YORK = {
  results: [{ id: 5128581, name: "New York", latitude: 40.71427, longitude: -74.00597, feature_code: "PPL", country_code: "US", timezone: "America/New_York", population: 8804190, country: "United States", admin1: "New York" }],
};

const reading = (current) => ({
  latitude: 45.7,
  longitude: 4.800001,
  utc_offset_seconds: 3600,
  timezone: "Europe/Paris",
  current: { time: "2026-12-20T11:00", interval: 3600, ...current },
});

const LYON_AIR = reading({
  european_aqi: 32, us_aqi: 41, pm2_5: 8.2, pm10: 14.4, ozone: 41,
  grass_pollen: 0, birch_pollen: 0, alder_pollen: 0, olive_pollen: 0, ragweed_pollen: 0, mugwort_pollen: 0,
});

const SPRING_AIR = reading({
  european_aqi: 67, us_aqi: 88, pm2_5: 21, pm10: 30, ozone: 96,
  grass_pollen: 64, birch_pollen: 4, alder_pollen: 0, olive_pollen: 0, ragweed_pollen: 0, mugwort_pollen: 0,
});

const NY_AIR = reading({
  european_aqi: 61, us_aqi: 57, pm2_5: 12.2, pm10: 12.5, ozone: 2,
  grass_pollen: null, birch_pollen: null, alder_pollen: null, olive_pollen: null, ragweed_pollen: null, mugwort_pollen: null,
});

const routes = (air = LYON_AIR) =>
  fakeFetch([
    [/geocoding-api\.open-meteo\.com\/v1\/search\?name=lyon&count=10&language=(en|fr)/i, LYON],
    [/geocoding-api\.open-meteo\.com\/v1\/search\?name=new%20york/i, NEW_YORK],
    [/air-quality-api\.open-meteo\.com\/v1\/air-quality\?latitude=(45\.75&longitude=4\.85|40\.71&longitude=-74\.01)&current=european_aqi,us_aqi,pm2_5,pm10,ozone,grass_pollen/, air],
  ]);

const render = async (query, { locale = "en-GB", fetch = routes() } = {}) => {
  const lang = locale.startsWith("fr") ? "fr" : "en";
  slot.t = makeTranslate(BANKS[lang]);
  const out = await slot.execute(query, fakeContext({ fetch, locale }));
  slot.t = makeTranslate(bank);
  return { html: resolveTemplates(out.html, BANKS[lang]), fetch };
};

beforeEach(() => {
  slot.configure({ location: "", scale: "european" });
  slot.init(fakePluginContext());
  setSystemTime(new Date("2026-12-20T10:26:00Z"));
});

afterAll(() => setSystemTime());

describe("trankil-air-quality parsing", () => {
  test.each([
    ["air quality", { place: "", strict: false }],
    ["air quality today", { place: "", strict: false }],
    ["aqi lyon", { place: "lyon", strict: true }],
    ["lyon air quality", { place: "lyon", strict: true }],
    ["air quality in Paris", { place: "paris", strict: false }],
    ["qualité de l'air à Lyon", { place: "lyon", strict: false, lang: "fr" }],
    ["qualité de l’air", { place: "", strict: false, lang: "fr" }],
    ["indice atmo lyon", { place: "lyon", strict: true, lang: "fr" }],
    ["pollen count", { place: "", strict: false }],
    ["risque pollinique lyon", { place: "lyon", strict: true, lang: "fr" }],
    ["pollution lyon", { place: "lyon", strict: true }],
    ["pm2.5 lyon", { place: "lyon", strict: true }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual({ lang: "", ...expected });
  });

  test.each([
    "air quality tomorrow",
    "air quality monitor",
    "indoor air quality",
    "air quality index definition",
    "aqi meaning",
    "air purifier",
    "worst air quality cities",
    "qualité de l'air intérieur",
    "air quality sensor arduino",
    "pollution",
    "pollen",
    "pollens",
    "weather tomorrow",
    "pollution plastique",
    "pollution de l'eau",
    "pollution des océans",
    "pollution sonore",
    "pollution lumineuse",
    "pollution numérique",
    "pollution définition",
    "pollution demain",
    "qualité de l'air demain",
    "ozone",
    "couche d'ozone",
    "pollen abeille",
    "allergie pollen",
    "qualité de l'air intérieur",
    "purificateur d'air",
  ])("ignores %s", (query) => {
    slot.configure({ location: "Lyon" });
    expect(slot.trigger(query)).toBe(false);
  });

  test("an empty default place means the instance's own location; \"off\" means searches must name a place", () => {
    expect(slot.trigger("air quality")).toBe(true);
    slot.configure({ location: "off" });
    expect(slot.trigger("air quality")).toBe(false);
    expect(slot.trigger("air quality lyon")).toBe(true);
    slot.configure({ location: "Lyon" });
    expect(slot.trigger("air quality")).toBe(true);
  });

  test("bands and pollen levels", () => {
    expect(band("european", 32)).toEqual({ key: "fair", index: 1, position: 26.7 });
    expect(band("european", 140).key).toBe("extremelyPoor");
    expect(band("european", 400).position).toBe(100);
    expect(band("us", 57).key).toBe("moderate");
    expect([0, 50, 51, 100, 101, 150, 151, 200, 201, 300, 301].map((v) => band("us", v).key)).toEqual([
      "good", "good", "moderate", "moderate", "sensitive", "sensitive", "unhealthy", "unhealthy", "veryUnhealthy", "veryUnhealthy", "hazardous",
    ]);
    expect(band("us", 50).position).toBe(16.7);
    expect(pollenLevels(NY_AIR.current)).toBe(null);
    expect(pollenLevels(LYON_AIR.current)).toEqual([]);
    expect(pollenLevels(SPRING_AIR.current).map((p) => `${p.name}:${p.level}`)).toEqual(["grass:high", "birch:low"]);
  });
});

describe("trankil-air-quality in French", () => {
  test.each([
    ["qualite air lyon", { place: "lyon", strict: true }],
    ["qualité de l air à Paris", { place: "paris", strict: false }],
    ["la qualité de l'air à Lyon aujourd'hui", { place: "lyon" }],
    ["quelle est la qualité de l'air à Lyon", { place: "lyon" }],
    ["indice qualité de l'air", { place: "" }],
    ["indice de pollution", { place: "" }],
    ["c'est quoi l'indice de pollution à Paris", { place: "paris" }],
    ["niveau de pollution à Marseille", { place: "marseille" }],
    ["taux de pollution paris", { place: "paris", strict: true }],
    ["pollution de l'air", { place: "" }],
    ["pollution atmosphérique Lyon", { place: "lyon", strict: true }],
    ["la pollution à Lyon", { place: "lyon" }],
    ["pollution à Paris", { place: "paris" }],
    ["pollution aujourd'hui", { place: "" }],
    ["pollution en ce moment", { place: "" }],
    ["pic de pollution", { place: "" }],
    ["alerte pollution lyon", { place: "lyon" }],
    ["atmo lyon", { place: "lyon" }],
    ["pollen aujourd'hui", { place: "" }],
    ["pollens aujourd’hui à Lyon", { place: "lyon" }],
    ["alerte pollen", { place: "" }],
    ["risque pollinique", { place: "" }],
    ["particules fines lyon", { place: "lyon" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toMatchObject({ lang: "fr", ...expected });
  });

  test("a French search on an English page answers in French", async () => {
    slot.configure({ location: "Lyon" });
    slot.t = makeLocaleTranslate(BANKS);
    try {
      const fetch = routes(SPRING_AIR);
      const out = await slot.execute("indice de pollution", fakeContext({ fetch, locale: "en-US" }));
      expect(fetch.calls[0].url).toContain("language=fr");
      expect(out.html).not.toContain("{{");
      expect(out.html).toContain("Lyon · indice européen");
      expect(out.html).toContain('data-level="3">Médiocre</span>');
      expect(out.html).toContain("PM2,5</div>");
      expect(out.html).toContain("Pollens : graminées (élevé), bouleau (faible). Mieux vaut éviter les efforts intenses en extérieur.");
      expect(out.html).toMatch(/mis à jour il y a 26\smin/);
      expect(out.html).toContain("À propos de l’indice");
      const neutral = await slot.execute("pollution lyon", fakeContext({ fetch: routes(SPRING_AIR), locale: "en-US" }));
      expect(neutral.html).toContain("Lyon · European AQI");
    } finally {
      slot.t = makeTranslate(bank);
    }
  });
});

describe("trankil-air-quality rendering", () => {
  test("shows the index, its band, the gauge, the particles and the pollen line", async () => {
    slot.configure({ location: "Lyon" });
    const { html, fetch } = await render("air quality");
    expect(fetch.calls).toHaveLength(2);
    expect(html).toContain('data-tk="air-quality"');
    expect(html).toContain("Lyon · European AQI");
    expect(html).toContain('<p class="tk-big">32</p>');
    expect(html).toContain('data-level="1">Fair</span>');
    expect(html).toContain('<span style="left:26.7%"></span>');
    expect(html).toContain("PM2.5</div><div class=\"tk-aq-v\">8 <span");
    expect(html).toContain("PM10</div><div class=\"tk-aq-v\">14 <span");
    expect(html).toContain("Ozone</div><div class=\"tk-aq-v\">41 <span");
    expect(html).toContain("Pollen: none in season. Fine for time outdoors.");
    expect(html).toContain("Open-Meteo</a> · <a href=\"https://atmosphere.copernicus.eu/\"");
    expect(html).toContain("updated 26 min ago");
    expect(html).toContain('href="https://airindex.eea.europa.eu/AQI/index.html"');
  });

  test("spring: pollen in season and a warm tag", async () => {
    const { html } = await render("pollen count lyon", { fetch: routes(SPRING_AIR), locale: "fr-FR" });
    expect(html).toContain("tk-tag tk-aq-tag tk-warm");
    expect(html).toContain("Médiocre");
    expect(html).toContain("Pollens : graminées (élevé), bouleau (faible).");
  });

  test("US scale, and no pollen line outside Europe", async () => {
    slot.configure({ scale: "us" });
    const { html } = await render("air quality in new york", { fetch: routes(NY_AIR) });
    expect(html).toContain("New York · US AQI");
    expect(html).toContain('<p class="tk-big">57</p>');
    expect(html).toContain("Moderate");
    expect(html).not.toContain("Pollen");
    expect(html).toContain("airnow.gov");
  });

  test("a US AQI of 50 is still Good, 100 still Moderate (EPA bands include their top)", async () => {
    slot.configure({ scale: "us" });
    const { html } = await render("air quality in new york", { fetch: routes(reading({ ...NY_AIR.current, us_aqi: 50 })) });
    expect(html).toContain('<p class="tk-big">50</p>');
    expect(html).toContain('data-level="0">Good</span>');
  });

  test("a French search prefers a French town over a bigger namesake abroad (Brest)", async () => {
    const fetch = fakeFetch([
      [
        /geocoding-api\.open-meteo\.com\/v1\/search\?name=brest&count=10&language=fr/i,
        {
          results: [
            { name: "Brest", latitude: 52.09755, longitude: 23.68775, feature_code: "PPLA", country_code: "BY", timezone: "Europe/Minsk", population: 347138, country: "Biélorussie", admin1: "Brest" },
            { name: "Brest", latitude: 48.39029, longitude: -4.48628, feature_code: "PPLA3", country_code: "FR", timezone: "Europe/Paris", population: 144899, country: "France", admin1: "Bretagne" },
          ],
        },
      ],
      [/air-quality-api\.open-meteo\.com\/v1\/air-quality\?latitude=48\.39&longitude=-4\.49&/, LYON_AIR],
    ]);
    const { html } = await render("qualité de l'air à Brest", { locale: "fr-FR", fetch });
    expect(html).toContain('title="Bretagne, France">Brest · ');
  });

  test("renders nothing on failure", async () => {
    const down = fakeFetch([
      [/geocoding/, LYON],
      [/air-quality/, new Response("nope", { status: 500 })],
    ]);
    expect((await render("aqi lyon", { fetch: down })).html).toBe("");
    const empty = fakeFetch([
      [/geocoding/, LYON],
      [/air-quality/, { current: { time: "2026-12-20T11:00" } }],
    ]);
    slot.init(fakePluginContext());
    expect((await render("aqi lyon", { fetch: empty })).html).toBe("");
  });
});

describe("trankil-air-quality: the air_quality tool for AI mode", () => {
  const toolWith = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.air_quality;

  test("offers air_quality in the weather group, with both indexes, particles and pollen", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["air_quality"]);
    expect(tools.air_quality.group).toBe("weather");
    expect(tools.air_quality.call({ place: "Lyon" })).toBe('air_quality("Lyon")');
    expect(tools.air_quality.call({})).toBe("air_quality()");
    const out = await (await toolWith(routes(SPRING_AIR))).run({ place: "Lyon" }, aiContext());
    expect(out.text).toContain("Air quality for Lyon, Auvergne-Rhône-Alpes, France");
    expect(out.text).toContain("2026-12-20 11:00 local time (time zone Europe/Paris)");
    expect(out.text).toContain("European AQI (EEA): 67, poor (bands: good 0-20, fair 20-40,");
    expect(out.text).toContain("extremely poor 100+).");
    expect(out.text).toContain("US AQI (EPA): 88, moderate");
    expect(out.text).toContain("PM2.5 21 µg/m³, PM10 30 µg/m³, ozone 96 µg/m³.");
    expect(out.text).toContain("grass 64 (high), birch 4 (low), alder 0 (none)");
    expect(out.text).toContain("Advice: Consider cutting down on hard exercise outside.");
    expect(out.summary).toBe("Lyon: European AQI 67, poor");
    expect(out.sources[0]).toEqual(expect.objectContaining({ name: "Open-Meteo", url: "https://open-meteo.com/en/docs/air-quality-api" }));
  });

  test("follows the instance's index, says when there is no pollen data, and answers in French", async () => {
    slot.configure({ scale: "us" });
    slot.t = makeLocaleTranslate(BANKS);
    try {
      const tool = await toolWith(routes(NY_AIR));
      const ny = await tool.run({ place: "New York" }, aiContext());
      expect(ny.text.indexOf("US AQI")).toBeLessThan(ny.text.indexOf("European AQI"));
      expect(ny.text).toContain("Pollen: no data for this place");
      expect(ny.summary).toBe("New York: US AQI 57, moderate");
      slot.configure({ scale: "european" });
      const fr = await (await toolWith(routes())).run({ place: "Lyon" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(fr.summary).toBe("Lyon : indice européen 32, correct");
    } finally {
      slot.t = makeTranslate(bank);
    }
  });

  test("uses the default place, and says when there is none or nothing matches", async () => {
    slot.configure({ location: "Lyon" });
    expect((await (await toolWith(routes())).run({}, aiContext())).summary).toBe("Lyon: European AQI 32, fair");
    slot.configure({ location: "off" });
    const none = await (await toolWith(routes())).run({}, aiContext());
    expect(none.text).toContain("no default place");
    expect(none.summary).toBe("No place given");
    const out = await (await toolWith(fakeFetch([[/geocoding/, { generationtime_ms: 0.1 }]]))).run({ place: "Atlantis" }, aiContext());
    expect(out.text).toContain('No place called "Atlantis" was found');
    expect(out.summary).toBe("No place found for Atlantis");
  });

  test("throws when Open-Meteo fails", async () => {
    const tool = await toolWith(fakeFetch([[/geocoding/, LYON], [/air-quality/, new Response("nope", { status: 500 })]]));
    await expect(tool.run({ place: "Lyon" }, aiContext())).rejects.toThrow();
  });
});
