import { afterAll, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-sun");
const { parseQuery, seasonNote, splitArc } = mod;
const BANKS = { en: bank, fr: await readLocale("trankil-sun", "fr") };

const LYON = {
  results: [
    { id: 2996944, name: "Lyon", latitude: 45.74906, longitude: 4.84789, feature_code: "PPLA", country_code: "FR", timezone: "Europe/Paris", population: 520774, country: "France", admin1: "Auvergne-Rhône-Alpes" },
  ],
};

const TROMSO = {
  results: [{ id: 3133880, name: "Tromsø", latitude: 69.6489, longitude: 18.95508, feature_code: "PPLA", country_code: "NO", timezone: "Europe/Oslo", population: 41915, country: "Norway", admin1: "Troms" }],
};

const BOULEVARD = {
  results: [{ id: 1, name: "Boulevard", latitude: 32.66, longitude: -116.27, feature_code: "PPL", country_code: "US", timezone: "America/Los_Angeles", population: 315, country: "United States" }],
};

const routes = () =>
  fakeFetch([
    [/geocoding-api\.open-meteo\.com\/v1\/search\?name=lyon&count=10/i, LYON],
    [/geocoding-api\.open-meteo\.com\/v1\/search\?name=troms/i, TROMSO],
    [/geocoding-api\.open-meteo\.com\/v1\/search\?name=boulevard/i, BOULEVARD],
  ]);

const render = async (query, { locale = "en-GB", fetch = routes() } = {}) => {
  const lang = locale.startsWith("fr") ? "fr" : "en";
  slot.t = makeTranslate(BANKS[lang]);
  const out = await slot.execute(query, fakeContext({ fetch, locale }));
  slot.t = makeTranslate(bank);
  return { html: resolveTemplates(out.html, BANKS[lang]), fetch };
};

beforeEach(() => {
  slot.configure({ location: "" });
  slot.init(fakePluginContext());
  setSystemTime(new Date("2026-12-20T09:30:00Z"));
});

afterAll(() => setSystemTime());

describe("trankil-sun parsing", () => {
  test.each([
    ["sunset today", { place: "", strict: false, day: "today", mode: "set" }],
    ["sunset", { place: "", strict: false, day: "today", mode: "set" }],
    ["sunrise tomorrow", { place: "", strict: false, day: "tomorrow", mode: "rise" }],
    ["sunset in Lyon", { place: "lyon", strict: false, day: "today", mode: "set" }],
    ["lyon sunset", { place: "lyon", strict: true, day: "today", mode: "set" }],
    ["what time is sunset in paris today", { place: "paris", strict: false, day: "today", mode: "set" }],
    ["heure du coucher du soleil à Lyon", { place: "lyon", strict: false, day: "today", mode: "set", lang: "fr" }],
    ["lever du soleil demain", { place: "", strict: false, day: "tomorrow", mode: "rise", lang: "fr" }],
    ["golden hour paris", { place: "paris", strict: true, day: "today", mode: "golden" }],
    ["durée du jour", { place: "", strict: false, day: "today", mode: "day", lang: "fr" }],
    ["sunset friday", { place: "", strict: false, day: "wd5", mode: "set" }],
    ["when does the sun set in paris", { place: "paris", strict: false, day: "today", mode: "set" }],
    ["sunrise and sunset", { place: "", strict: false, day: "today", mode: "day" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual({ lang: "", ...expected });
  });

  test.each([
    "sunset boulevard",
    "tequila sunrise",
    "sunset yellow",
    "sunrise avenue",
    "sunset strip",
    "sunset clause",
    "sunrise alarm clock",
    "sunset photography",
    "coucher de soleil peinture",
    "sunset overdrive",
    "sunrise sunset lyrics",
    "sunset 2024",
    "day length mars",
    "sun",
    "weather tomorrow",
    "lever de rideau",
    "lever du jour",
    "au lever du jour",
    "coucher de soleil aquarelle",
    "coucher de soleil tableau",
    "fond d'écran coucher de soleil",
    "photo coucher de soleil",
    "coucher du soleil sur la mer",
    "couche bébé",
    "heure de pointe",
    "temps de cuisson",
    "soleil",
    "soleil levant",
    "lever le pied",
    "coucher de soleil citation",
  ])("ignores %s", (query) => {
    slot.configure({ location: "Lyon" });
    expect(slot.trigger(query)).toBe(false);
  });

  test("an empty default place means the instance's own location; \"off\" means searches must name a place", () => {
    expect(slot.trigger("sunset today")).toBe(true);
    slot.configure({ location: "off" });
    expect(slot.trigger("sunset today")).toBe(false);
    expect(slot.trigger("sunset in lyon")).toBe(true);
    slot.configure({ location: "Lyon" });
    expect(slot.trigger("sunset today")).toBe(true);
  });
});

describe("trankil-sun in French", () => {
  test.each([
    ["couché de soleil ce soir", { place: "", day: "today", mode: "set" }],
    ["Couche de soleil ce soir", { place: "", day: "today", mode: "set" }],
    ["à quelle heure se couche le soleil", { place: "", day: "today", mode: "set" }],
    ["a quelle heure se couche le soleil", { place: "", day: "today", mode: "set" }],
    ["à quelle heure se lève le soleil demain", { place: "", day: "tomorrow", mode: "rise" }],
    ["à quelle heure le soleil se couche-t-il à Paris ?", { place: "paris", strict: false, mode: "set" }],
    ["quand se couche le soleil à Lyon", { place: "lyon", mode: "set" }],
    ["quand est-ce que le soleil se lève", { place: "", mode: "rise" }],
    ["le soleil se couche à quelle heure", { place: "", mode: "set" }],
    ["quelle heure est le coucher du soleil", { place: "", mode: "set" }],
    ["heure couché soleil", { place: "", mode: "set" }],
    ["horaire lever soleil", { place: "", mode: "rise" }],
    ["coucher soleil lyon", { place: "lyon", strict: true, mode: "set" }],
    ["Lyon coucher du soleil", { place: "lyon", strict: true, mode: "set" }],
    ["horaires lever et coucher du soleil", { place: "", mode: "day" }],
    ["lever et coucher du soleil à Nice", { place: "nice", mode: "day" }],
    ["levé du soleil", { place: "", mode: "rise" }],
    ["levée de soleil", { place: "", mode: "rise" }],
    ["heure dorée à Lyon demain", { place: "lyon", day: "tomorrow", mode: "golden" }],
    ["l’heure dorée", { place: "", mode: "golden" }],
    ["à quelle heure il fait nuit", { place: "", mode: "set" }],
    ["a quelle heure fait-il jour demain", { place: "", day: "tomorrow", mode: "rise" }],
    ["heure du lever du jour", { place: "", mode: "rise" }],
    ["heure du crépuscule", { place: "", mode: "set" }],
    ["coucher du soleil samedi", { day: "wd6" }],
    ["coucher du soleil lundi prochain", { day: "wd1" }],
    ["coucher du soleil le 21 juin", { day: "d-06-21" }],
    ["coucher du soleil le 1er mars", { day: "d-03-01" }],
    ["lever du soleil dans 3 jours", { day: "in3" }],
    ["coucher du soleil 3 mars 2027", { day: "d2027-03-03" }],
    ["coucher du soleil après-demain", { day: "after" }],
    ["coucher du soleil apres demain", { day: "after" }],
    ["coucher du soleil hier", { day: "yesterday" }],
    ["coucher du soleil ce week-end", { day: "weekend" }],
    ["coucher du soleil demain soir à Lyon", { place: "lyon", day: "tomorrow" }],
    ["coucher du soleil pour demain à Lyon", { place: "lyon", day: "tomorrow" }],
    ["coucher du soleil à Lyon pour demain", { place: "lyon", day: "tomorrow" }],
    ["coucher du soleil au Japon", { place: "japon", strict: false }],
    ["coucher du soleil en Bretagne", { place: "bretagne", strict: false }],
    ["coucher du soleil sur Nice", { place: "nice", strict: false }],
    ["coucher du soleil à L’Isle-sur-la-Sorgue", { place: "l'isle-sur-la-sorgue" }],
    ["la durée du jour à Lyon", { place: "lyon", mode: "day" }],
    ["durée de la journée", { place: "", mode: "day" }],
    ["combien d'heures de jour", { place: "", mode: "day" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toMatchObject({ lang: "fr", ...expected });
  });

  test("neutral wording keeps the page's language", () => {
    expect(parseQuery("sunset lyon").lang).toBe("");
    expect(parseQuery("golden hour").lang).toBe("");
    expect(parseQuery("sunset à Lyon").lang).toBe("fr");
  });

  test("a French search on an English page answers in French, in °C-land formats", async () => {
    slot.configure({ location: "Lyon" });
    slot.t = makeLocaleTranslate(BANKS);
    try {
      const fetch = routes();
      const out = await slot.execute("couché de soleil ce soir", fakeContext({ fetch, locale: "en-US" }));
      expect(fetch.calls[0].url).toContain("language=fr");
      expect(out.html).not.toContain("{{");
      expect(out.html).toContain("Lyon · aujourd’hui");
      expect(out.html).toContain('Lever</div><div class="tk-sun-v">08:18</div>');
      expect(out.html).toContain('Durée du jour</div><div class="tk-sun-v">8 h 40</div>');
      expect(out.html).toContain('Coucher</div><div class="tk-sun-v">16:58</div>');
      expect(out.html).toContain("Le jour le plus court, c’est demain. Heure dorée à partir de 16:08.");
      expect(out.html).toContain('aria-label="Course du soleil : lever à 08:18, coucher à 16:58. Nous sommes en milieu de matinée."');
      expect(out.html).toContain("Calculé sur cette instance");
      const english = await slot.execute("sunset today", fakeContext({ fetch: routes(), locale: "en-US" }));
      expect(english.html).toContain('Sunset</div><div class="tk-sun-v">4:58 PM</div>');
      expect(english.html).toContain('Sunrise</div><div class="tk-sun-v">8:18 AM</div>');
      expect(english.html).toContain("Golden hour from 4:08 PM.");
    } finally {
      slot.t = makeTranslate(bank);
    }
  });

  test("a French date gets its own day, with the year when it is not this one", async () => {
    slot.t = makeLocaleTranslate(BANKS);
    try {
      const out = await slot.execute("lever du soleil le 21 juin à Lyon", fakeContext({ fetch: routes(), locale: "en-GB" }));
      expect(out.html).toContain("Lyon · lundi 21 juin 2027");
      expect(out.html).toContain("2027.06.21");
      expect(out.html).toMatch(/Lever<\/div><div class="tk-sun-v">05:5\d<\/div>/);
      expect(out.html).toContain("Le jour le plus long, c’est lundi 21 juin 2027.");
      expect(out.html).not.toContain("le plus court");
      const yesterday = await slot.execute("coucher du soleil hier à Lyon", fakeContext({ fetch: routes(), locale: "en-GB" }));
      expect(yesterday.html).toContain("Lyon · hier");
    } finally {
      slot.t = makeTranslate(bank);
    }
  });
});

describe("trankil-sun computing", () => {
  test("arc split ends on the curve", () => {
    expect(splitArc(0).at).toEqual([40, 110]);
    expect(splitArc(1).at).toEqual([320, 110]);
    expect(splitArc(0.5).at).toEqual([180, 35]);
  });

  test("finds the December solstice and the trend elsewhere", () => {
    const lyon = { lat: 45.74906, lon: 4.84789 };
    expect(seasonNote(lyon, { y: 2026, m: 12, d: 20 })).toEqual({ kind: "shortest", k: 1 });
    expect(seasonNote(lyon, { y: 2026, m: 12, d: 22 })).toEqual({ kind: "longer", minutes: 0 });
    expect(seasonNote(lyon, { y: 2026, m: 12, d: 20 }, 183)).toEqual({ kind: "longest", k: 0 });
    expect(seasonNote(lyon, { y: 2026, m: 6, d: 18 }).kind).toBe("longest");
    expect(seasonNote(lyon, { y: 2026, m: 3, d: 20 })).toEqual({ kind: "longer", minutes: 3 });
    expect(seasonNote(lyon, { y: 2026, m: 10, d: 1 }).kind).toBe("shorter");
  });
});

describe("trankil-sun rendering", () => {
  test("draws the sun path with sunrise, day length, sunset and the notes", async () => {
    slot.configure({ location: "Lyon" });
    const { html, fetch } = await render("sunset today");
    expect(fetch.calls).toHaveLength(1);
    expect(html).toContain('data-tk="sun"');
    expect(html).toContain("Lyon · today");
    expect(html).toContain('aria-label="Sun path: up at 08:18, down at 16:58. Now mid-morning."');
    expect(html).toMatch(/<path class="tk-sun-done" d="M40\.0 110\.0 C[^"]+"\/><circle class="tk-sun-disc" cx="[\d.]+" cy="[\d.]+" r="11"\/>/);
    expect(html).toContain('Sunrise</div><div class="tk-sun-v">08:18</div>');
    expect(html).toContain('Day length</div><div class="tk-sun-v">8 h 40</div>');
    expect(html).toContain('Sunset</div><div class="tk-sun-v">16:58</div>');
    expect(html).toContain("Shortest day is tomorrow. Golden hour from 16:08.");
    expect(html).toContain('href="https://gml.noaa.gov/grad/solcalc/"');
    expect(html).toContain('href="https://www.suncalc.org/#/45.7491,4.8479,10/2026.12.20/12:00/1/3"');
  });

  test("sunrise tomorrow in French", async () => {
    const { html } = await render("lever du soleil demain à Lyon", { locale: "fr-FR" });
    expect(html).toContain("Lyon · demain");
    expect(html).toContain("Le jour le plus court, c’est demain. Heure dorée jusqu’à 09:08.");
    expect(html).toContain('<circle class="tk-sun-disc tk-sun-low" cx="180" cy="35" r="11"/>');
    expect(html).toContain("2026.12.21");
  });

  test("polar night", async () => {
    const { html } = await render("sunrise in tromsø");
    expect(html).toContain("The sun does not rise.");
    expect(html).toContain('Day length</div><div class="tk-sun-v">0 h 00</div>');
    expect(html).toContain("stays below the horizon");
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
    ]);
    const { html } = await render("couché de soleil Brest", { locale: "fr-FR", fetch });
    expect(html).toContain('title="Bretagne, France">Brest · aujourd’hui');
    expect(html).toContain("48.3903,-4.4863");
  });

  test("strict place-first lookups skip hamlets, and failures render nothing", async () => {
    expect((await render("boulevard sunset")).html).toBe("");
    const down = fakeFetch([[/geocoding/, new Response("no", { status: 502 })]]);
    expect((await render("sunset in lyon", { fetch: down })).html).toBe("");
  });
});
