import { afterAll, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-weather");
const BANKS = { en: bank, fr: await readLocale("trankil-weather", "fr") };
const { parseQuery } = mod;

const LYON = {
  results: [
    { id: 2996944, name: "Lyon", latitude: 45.74906, longitude: 4.84789, feature_code: "PPLA", country_code: "FR", timezone: "Europe/Paris", population: 520774, country: "France", admin1: "Auvergne-Rhône-Alpes" },
  ],
};

const HAMLET = {
  results: [{ id: 1, name: "Radar", latitude: 39.1, longitude: 33.2, feature_code: "PPL", country_code: "TR", timezone: "Europe/Istanbul", country: "Türkiye" }],
};

const FORECAST = {
  latitude: 45.755363,
  longitude: 4.852546,
  utc_offset_seconds: 3600,
  timezone: "Europe/Paris",
  current: { time: "2026-12-20T11:30", interval: 900, temperature_2m: 6.2, apparent_temperature: 3.1, weather_code: 3, is_day: 1 },
  hourly: {
    time: ["11", "12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22"].map((h) => `2026-12-20T${h}:00`),
    temperature_2m: [6.6, 7.1, 7.8, 8.2, 7.9, 6.9, 6.1, 5.6, 5.2, 4.8, 4.4, 4.1],
    precipitation_probability: [0, 0, 5, 10, 15, 20, 20, 60, 70, 70, 70, 60],
    weather_code: [3, 3, 3, 3, 3, 3, 3, 61, 61, 61, 61, 61],
  },
  daily: {
    time: ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"],
    weather_code: [3, 61, 63, 3, 0, 0, 2],
    temperature_2m_max: [8.2, 9.3, 10.1, 8, 7.2, 6.1, 7],
    temperature_2m_min: [2.1, 4.2, 5.1, 3, 0.2, -1.1, 1],
    precipitation_probability_max: [70, 80, 60, 10, 0, 0, 20],
  },
};

const routes = (forecast = FORECAST, geo = LYON) =>
  fakeFetch([
    [/geocoding-api\.open-meteo\.com\/v1\/search\?name=lyon&count=10&language=(en|fr)&format=json/i, geo],
    [/geocoding-api\.open-meteo\.com\/v1\/search\?name=radar/, HAMLET],
    [/api\.open-meteo\.com\/v1\/forecast\?latitude=45\.75&longitude=4\.85&current=/, forecast],
  ]);

const render = async (query, { locale = "en-GB", fetch = routes() } = {}) => {
  const lang = locale.startsWith("fr") ? "fr" : "en";
  slot.t = makeTranslate(BANKS[lang]);
  const out = await slot.execute(query, fakeContext({ fetch, locale }));
  slot.t = makeTranslate(bank);
  return { html: resolveTemplates(out.html, BANKS[lang]), fetch };
};

beforeEach(() => {
  slot.configure({ location: "", units: "auto" });
  slot.init(fakePluginContext());
  setSystemTime(new Date("2026-12-20T10:36:00Z"));
});

afterAll(() => setSystemTime());

describe("trankil-weather parsing", () => {
  test.each([
    ["weather", { place: "", strict: false, day: "today" }],
    ["weather tomorrow", { place: "", strict: false, day: "tomorrow" }],
    ["weather in lyon tomorrow", { place: "lyon", strict: false, day: "tomorrow" }],
    ["weather tomorrow in Lyon", { place: "lyon", strict: false, day: "tomorrow" }],
    ["lyon weather", { place: "lyon", strict: true, day: "today" }],
    ["météo lyon demain", { place: "lyon", strict: true, day: "tomorrow", lang: "fr" }],
    ["météo à La Rochelle ce week-end", { place: "la rochelle", strict: false, day: "weekend", lang: "fr" }],
    ["quel temps fait-il à Saint-Étienne ?", { place: "saint-etienne", strict: false, day: "today", lang: "fr" }],
    ["weather forecast friday", { place: "", strict: false, day: "wd5" }],
    ["forecast tomorrow", { place: "", strict: false, day: "tomorrow" }],
    ["will it rain tomorrow", { place: "", strict: false, day: "tomorrow" }],
    ["temperature in paris", { place: "paris", strict: false, day: "today" }],
    ["weather in nice", { place: "nice", strict: false, day: "today" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual({ lang: "", ...expected });
  });

  test.each([
    "stormy weather lyrics",
    "weather radar",
    "weather app",
    "the weather channel",
    "weather underground lyon",
    "sales forecast",
    "forecast",
    "météo france",
    "weather 2023",
    "temperature of the sun",
    "12 € in yen",
    "nice weather",
    "temps de cuisson",
    "temps de cuisson oeuf dur",
    "temps de trajet lyon paris",
    "temps partiel",
    "temps plein",
    "temps lyon",
    "le temps des cerises",
    "température corporelle",
    "température du four",
    "température de l'eau",
    "temperature en celsius",
    "combien de degrés dans un triangle",
    "pluie de météores",
    "pluie acide",
    "neige carbonique",
    "prévisions budgétaires",
    "il fait beau",
    "il neige",
    "météo hier",
    "météo marine",
    "météo en ligne",
    "soleil",
    "coucher du soleil demain",
    "pollution lyon",
  ])("ignores %s", (query) => {
    slot.configure({ location: "Lyon" });
    expect(slot.trigger(query)).toBe(false);
  });

  test("an empty default place means the instance's own location; \"off\" means searches must name a place", () => {
    expect(slot.trigger("weather tomorrow")).toBe(true);
    slot.configure({ location: "off" });
    expect(slot.trigger("weather tomorrow")).toBe(false);
    expect(slot.trigger("weather in lyon")).toBe(true);
    slot.configure({ location: "Lyon" });
    expect(slot.trigger("weather tomorrow")).toBe(true);
  });

  test("with no default place, the instance's location comes from its public address, never the visitor's", async () => {
    const fetch = fakeFetch([
      [/^https:\/\/ipinfo\.io\/json$/, { ip: "203.0.113.9", city: "Lyon", region: "Auvergne-Rhône-Alpes", country: "FR", loc: "45.7485,4.8467", timezone: "Europe/Paris" }],
      [/api\.open-meteo\.com\/v1\/forecast\?latitude=45\.75&longitude=4\.85&current=/, FORECAST],
    ]);
    const { html } = await render("weather tomorrow", { fetch });
    expect(fetch.calls.map((c) => new URL(c.url).hostname)).toEqual(["ipinfo.io", "api.open-meteo.com"]);
    expect(fetch.calls[0].url).not.toContain("127.0.0.1");
    expect(html).toContain('title="Auvergne-Rhône-Alpes, France">Lyon · now');
    await render("weather tomorrow", { fetch });
    expect(fetch.calls.filter((c) => c.url.includes("ipinfo.io"))).toHaveLength(1);
  });

  test("no card when the instance's location can't be found", async () => {
    const fetch = fakeFetch([[/ipinfo\.io/, { ip: "203.0.113.9", bogon: true }]]);
    const out = await slot.execute("weather tomorrow", fakeContext({ fetch, locale: "en-GB" }));
    expect(out.html).toBe("");
  });
});

describe("trankil-weather in French", () => {
  test.each([
    ["météo", { place: "", day: "today" }],
    ["meteo", { place: "", day: "today" }],
    ["Météo Lyon Demain", { place: "lyon", strict: true, day: "tomorrow" }],
    ["metéo lyon", { place: "lyon", strict: true }],
    ["la météo de Lyon", { place: "lyon" }],
    ["météo de demain", { place: "", day: "tomorrow" }],
    ["météo pour demain à Lyon", { place: "lyon", day: "tomorrow" }],
    ["météo à Lyon pour demain", { place: "lyon", day: "tomorrow" }],
    ["météo demain matin à Lyon", { place: "lyon", day: "tomorrow" }],
    ["météo ce week-end à Nice", { place: "nice", day: "weekend" }],
    ["météo nice", { place: "nice", strict: true }],
    ["météo sur Nice", { place: "nice", strict: false }],
    ["météo au Japon", { place: "japon", strict: false }],
    ["météo en Bretagne", { place: "bretagne", strict: false }],
    ["météo samedi", { place: "", day: "wd6" }],
    ["météo lundi prochain à Paris", { place: "paris", day: "wd1" }],
    ["météo après-demain", { place: "", day: "after" }],
    ["météo dans 3 jours", { place: "", day: "in3" }],
    ["météo le 25 décembre", { place: "", day: "d-12-25" }],
    ["météo Lyon 7 jours", { place: "lyon", day: "week" }],
    ["prévisions météo Paris 15 jours", { place: "paris", day: "week" }],
    ["prévisions météo", { place: "", day: "today" }],
    ["prévisions demain", { place: "", day: "tomorrow" }],
    ["quel temps fait-il à Lyon", { place: "lyon" }],
    ["quel temps fait il", { place: "" }],
    ["quel temps va-t-il faire demain", { place: "", day: "tomorrow" }],
    ["quel temps fera-t-il ce week-end à Nice", { place: "nice", day: "weekend" }],
    ["il fait quel temps à Paris", { place: "paris" }],
    ["quel temps à Marseille", { place: "marseille" }],
    ["temps à Lyon", { place: "lyon", strict: false }],
    ["le temps demain", { place: "", day: "tomorrow" }],
    ["temps lyon demain", { place: "lyon", day: "tomorrow" }],
    ["il fait combien à Paris", { place: "paris" }],
    ["combien il fait dehors", { place: "", day: "today" }],
    ["combien de degrés à Lyon", { place: "lyon" }],
    ["température à Lyon", { place: "lyon" }],
    ["température extérieure", { place: "" }],
    ["températures demain", { place: "", day: "tomorrow" }],
    ["va-t-il pleuvoir demain", { place: "", day: "tomorrow" }],
    ["va t il pleuvoir", { place: "" }],
    ["est-ce qu'il va pleuvoir à Lyon", { place: "lyon" }],
    ["il va faire beau demain ?", { place: "", day: "tomorrow" }],
    ["y aura-t-il du soleil demain à Nice", { place: "nice", day: "tomorrow" }],
    ["il pleut à Paris", { place: "paris" }],
    ["pluie demain", { place: "", day: "tomorrow" }],
    ["neige à Chamonix", { place: "chamonix" }],
    ["risque d'orage demain", { place: "", day: "tomorrow" }],
    ["soleil demain", { place: "", day: "tomorrow" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toMatchObject({ lang: "fr", ...expected });
  });

  test("a French search on an English page answers in French, in °C", async () => {
    slot.configure({ location: "Lyon" });
    slot.t = makeLocaleTranslate(BANKS);
    try {
      const fetch = routes();
      const out = await slot.execute("va-t-il pleuvoir demain", fakeContext({ fetch, locale: "en-US" }));
      expect(fetch.calls[0].url).toContain("language=fr");
      expect(out.html).not.toContain("{{");
      expect(out.html).toContain("Lyon · maintenant");
      expect(out.html).toContain('<span data-c="6.2">6°</span>');
      expect(out.html).toContain('data-tk-unit="c"');
      expect(out.html).toContain("°C · passer en °F");
      expect(out.html).toContain("Nuageux, sec jusqu’au soir. Ressenti <span data-c=\"3.1\">3°</span>.");
      expect(out.html).toContain('<span class="tk-m">11 h</span>');
      expect(out.html).toMatch(/tk-we-day tk-on" aria-current="date">\s*<span class="tk-we-dname">lun\.</);
      expect(out.html).toMatch(/mis à jour il y a 6\smin/);
      const english = await slot.execute("weather tomorrow", fakeContext({ fetch: routes(), locale: "en-US" }));
      expect(english.html).toContain('<span data-c="6.2">43°</span>');
    } finally {
      slot.t = makeTranslate(bank);
    }
  });

  test("dates and spans focus the right day, or none when out of the week", async () => {
    slot.configure({ location: "Lyon" });
    const christmas = await render("météo le 25 décembre", { locale: "fr-FR" });
    expect(christmas.html).toMatch(/tk-we-day tk-on" aria-current="date">\s*<span class="tk-we-dname">ven\.</);
    const far = await render("météo le 14 juillet", { locale: "fr-FR" });
    expect(far.html).toContain('data-tk="weather"');
    expect(far.html).not.toContain("tk-on");
  });

  test("French regions go to their main city", async () => {
    const fetch = fakeFetch([
      [/geocoding-api\.open-meteo\.com\/v1\/search\?name=Rennes&count=10&language=fr/, { results: [{ ...LYON.results[0], name: "Rennes", admin1: "Bretagne", latitude: 45.74906, longitude: 4.84789 }] }],
      [/api\.open-meteo\.com\/v1\/forecast\?latitude=45\.75&longitude=4\.85&current=/, FORECAST],
    ]);
    const { html } = await render("météo en Bretagne", { locale: "fr-FR", fetch });
    expect(html).toContain('title="Bretagne, France">Rennes · maintenant');
  });

  test("a French search prefers a French town over a bigger namesake abroad (Brest)", async () => {
    const brest = (lang) =>
      fakeFetch([
        [
          new RegExp(`geocoding-api\\.open-meteo\\.com/v1/search\\?name=brest&count=10&language=${lang}`, "i"),
          {
            results: [
              { name: "Brest", latitude: 52.09755, longitude: 23.68775, feature_code: "PPLA", country_code: "BY", timezone: "Europe/Minsk", population: 347138, country: "Biélorussie", admin1: "Brest" },
              { name: "Brest", latitude: 48.39029, longitude: -4.48628, feature_code: "PPLA3", country_code: "FR", timezone: "Europe/Paris", population: 144899, country: "France", admin1: "Bretagne" },
              { name: "Brest", latitude: 52.0, longitude: 9.0, feature_code: "PPLA4", country_code: "DE", timezone: "Europe/Berlin", population: 827, country: "Allemagne" },
            ],
          },
        ],
        [/api\.open-meteo\.com\/v1\/forecast\?latitude=48\.39&longitude=-4\.49&current=/, FORECAST],
        [/api\.open-meteo\.com\/v1\/forecast\?latitude=52\.10&longitude=23\.69&current=/, FORECAST],
      ]);
    const fr = await render("température à Brest", { locale: "en-US", fetch: brest("fr") });
    expect(fr.html).toContain('title="Bretagne, France">Brest · ');
    expect(fr.fetch.calls.at(-1).url).toContain("latitude=48.39&longitude=-4.49");
    const en = await render("weather in brest", { locale: "en-GB", fetch: brest("en") });
    expect(en.fetch.calls.at(-1).url).toContain("latitude=52.10&longitude=23.69");
  });
});

describe("trankil-weather rendering", () => {
  test("shows now, the next hours and the week like the board", async () => {
    slot.configure({ location: "Lyon" });
    const { html, fetch } = await render("weather tomorrow");
    expect(fetch.calls).toHaveLength(2);
    expect(html).toContain('data-tk="weather"');
    expect(html).toContain("Lyon · now");
    expect(html).toContain('<span data-c="6.2">6°</span>');
    expect(html).toContain("Cloudy, dry until evening. Feels like <span data-c=\"3.1\">3°</span>.");
    expect(html.match(/class="tk-we-hour"/g)).toHaveLength(6);
    expect(html).toContain('<span class="tk-m">11:00</span>');
    expect(html).toContain(">70%<");
    expect(html.match(/class="tk-row tk-we-day/g)).toHaveLength(7);
    expect(html).toMatch(/tk-we-day tk-on" aria-current="date">\s*<span class="tk-we-dname">Mon</);
    expect(html).toContain("Today");
    expect(html).toContain('href="https://open-meteo.com/"');
    expect(html).toContain("updated 6 min ago");
    expect(html).toContain('data-tk-unit="c"');
    expect(html).toContain("°C · switch to °F");
  });

  test("uses Fahrenheit for en-US and French copy for fr", async () => {
    const us = await render("weather in lyon", { locale: "en-US" });
    expect(us.html).toContain('<span data-c="6.2">43°</span>');
    expect(us.html).toContain('data-tk-unit="f"');
    const fr = await render("météo lyon", { locale: "fr-FR" });
    expect(fr.html).not.toContain("{{");
    expect(fr.html).toContain("Lyon · maintenant");
    expect(fr.html).toContain("Nuageux, sec jusqu’au soir. Ressenti <span data-c=\"3.1\">3°</span>.");
    expect(fr.html).toMatch(/mis à jour il y a 6\smin/);
    expect(fr.html).toContain("11 h");
    expect(fr.fetch.calls[0].url).toContain("language=fr");
  });

  test("place-first searches need an inhabited match", async () => {
    const { html } = await render("radar weather");
    expect(html).toBe("");
  });

  test("renders nothing when Open-Meteo fails or the place is unknown", async () => {
    const down = fakeFetch([
      [/geocoding/, LYON],
      [/forecast/, new Response("busy", { status: 503 })],
    ]);
    expect((await render("weather in lyon", { fetch: down })).html).toBe("");
    slot.init(fakePluginContext());
    const nowhere = fakeFetch([[/geocoding/, { generationtime_ms: 0.1 }]]);
    const empty = await render("weather in lyon", { fetch: nowhere });
    expect(empty.html).toBe("");
    expect(empty.fetch.calls).toHaveLength(1);
  });
});

describe("trankil-weather: the weather tool for AI mode", () => {
  const toolWith = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.weather;

  test("offers weather in the weather group, with now, the next hours and the week", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["weather"]);
    expect(tools.weather.group).toBe("weather");
    expect(tools.weather.call({ place: "Lyon" })).toBe('weather("Lyon")');
    expect(tools.weather.call({})).toBe("weather()");
    const out = await (await toolWith(routes())).run({ place: "Lyon" }, aiContext({ locale: "en-GB" }));
    expect(out.text).toContain("Weather for Lyon, Auvergne-Rhône-Alpes, France, from Open-Meteo.");
    expect(out.text).toContain("time zone Europe/Paris");
    expect(out.text).toContain("Now (2026-12-20 11:30): 6 °C, feels like 3 °C, cloudy.");
    expect(out.text).toContain("18:00 6 °C, rain, 60% chance of rain; 19:00");
    expect(out.text).toContain("- Mon 2026-12-21: 4 °C to 9 °C, rain, 80% chance of rain");
    expect(out.summary).toBe("6 °C, cloudy in Lyon");
    expect(out.sources).toEqual([expect.objectContaining({ url: "https://open-meteo.com/", name: "Open-Meteo" })]);
  });

  test("answers in °F for en-US and in French on a French conversation", async () => {
    slot.t = makeLocaleTranslate(BANKS);
    try {
      const tool = await toolWith(routes());
      const us = await tool.run({ place: "Lyon" }, aiContext({ locale: "en-US" }));
      expect(us.text).toContain("temperatures in °F");
      expect(us.summary).toBe("43 °F, cloudy in Lyon");
      const fr = await tool.run({ place: "Lyon" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(fr.summary).toBe("6 °C, nuageux à Lyon");
      expect(fr.text).toContain("cloudy");
    } finally {
      slot.t = makeTranslate(bank);
    }
  });

  test("uses the default place when none is given, and says when there is none or nothing matches", async () => {
    slot.configure({ location: "Lyon" });
    const tool = await toolWith(routes());
    expect((await tool.run({}, aiContext())).summary).toBe("43 °F, cloudy in Lyon");
    slot.configure({ location: "off" });
    const none = await tool.run({}, aiContext());
    expect(none.text).toContain("no default place");
    expect(none.summary).toBe("No place given");
    const nowhere = await toolWith(fakeFetch([[/geocoding/, { generationtime_ms: 0.1 }]]));
    const out = await nowhere.run({ place: "Atlantis" }, aiContext());
    expect(out.text).toContain('No place called "Atlantis" was found');
    expect(out.summary).toBe("No place found for Atlantis");
  });

  test("throws when Open-Meteo fails", async () => {
    const tool = await toolWith(fakeFetch([[/geocoding/, LYON], [/forecast/, new Response("busy", { status: 503 })]]));
    await expect(tool.run({ place: "Lyon" }, aiContext())).rejects.toThrow();
  });
});
