import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-flight");
const { parseQuery } = mod;

const fr = await readLocale("trankil-flight", "fr");
const KEY = "adb-test-key";

const _airport = (iata, icao, name, city, tz) => ({
  icao,
  iata,
  name,
  shortName: name,
  municipalityName: city,
  countryCode: "FR",
  timeZone: tz,
  location: { lat: 0, lon: 0 },
});

const leg = (overrides = {}) => ({
  greatCircleDistance: { km: 392 },
  departure: {
    airport: _airport("LYS", "LFLL", "Saint-Exupéry", "Lyon", "Europe/Paris"),
    scheduledTime: { utc: "2026-12-20 11:40Z", local: "2026-12-20 12:40+01:00" },
    revisedTime: { utc: "2026-12-20 11:40Z", local: "2026-12-20 12:40+01:00" },
    terminal: "1",
    gate: "B12",
    quality: ["Basic", "Live"],
    ...overrides.departure,
  },
  arrival: {
    airport: _airport("CDG", "LFPG", "Charles de Gaulle", "Paris", "Europe/Paris"),
    scheduledTime: { utc: "2026-12-20 12:45Z", local: "2026-12-20 13:45+01:00" },
    terminal: "2F",
    quality: ["Basic", "Live"],
    ...overrides.arrival,
  },
  lastUpdatedUtc: "2026-12-20 10:58Z",
  number: "AF 7644",
  callSign: "AFR44GL",
  status: "Expected",
  codeshareStatus: "IsOperator",
  isCargo: false,
  aircraft: { reg: "F-GRHA", model: "Airbus A319" },
  airline: { name: "Air France", iata: "AF", icao: "AFR" },
  ...overrides.root,
});

const adb = (reply) => fakeFetch([[/^https:\/\/aerodatabox\.p\.rapidapi\.com\/flights\/number\/AF7644\?/, reply]]);

const configure = (settings = { apiKey: KEY }) => {
  slot.configure(settings);
  slot.init(fakePluginContext());
};

describe("trankil-flight parsing", () => {
  test.each([
    ["af 7644", { iata: "AF", number: "7644" }],
    ["AF7644", { iata: "AF", number: "7644" }],
    ["afr 7644", { iata: "AF", number: "7644" }],
    ["flight ba 304", { iata: "BA", number: "304" }],
    ["vol AF 11", { iata: "AF", number: "11", lang: "fr" }],
    ["flight u2 4512", { iata: "U2", number: "4512" }],
    ["ezy 4512", { iata: "U2", number: "4512" }],
    ["lh 1034 status", { iata: "LH", number: "1034" }],
    ["statut du vol kl 1228", { iata: "KL", number: "1228", lang: "fr" }],
    ["fr 8352", { iata: "FR", number: "8352" }],
    ["6e 1234", { iata: "6E", number: "1234" }],
    ["af 7644 today", { iata: "AF", number: "7644" }],
    ["af 7644 tomorrow", { iata: "AF", number: "7644", day: 1 }],
    ["easyjet 4801", { iata: "U2", number: "4801" }],
    ["Air France 7644", { iata: "AF", number: "7644" }],
    ["air france af 7644", { iata: "AF", number: "7644" }],
    ["ryanair FR 1234", { iata: "FR", number: "1234" }],
    ["british airways 304", { iata: "BA", number: "304" }],
    ["flight united 93", { iata: "UA", number: "93" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    ["où en est le vol af 7644", {}],
    ["ou en est le vol AF7644 ?", {}],
    ["où est le vol af 7644", {}],
    ["arrivée vol af7644", {}],
    ["arrivee vol af 7644", {}],
    ["af 7644 arrivée", {}],
    ["départ vol af 7644", {}],
    ["retard vol af 7644", {}],
    ["vol af 7644 retard", {}],
    ["af7644 retard", {}],
    ["af 7644 en retard", {}],
    ["statut vol af 7644", {}],
    ["état du vol af 7644", {}],
    ["horaires vol af 7644", {}],
    ["heure d'arrivée af 7644", {}],
    ["heure d’arrivée du vol AF 7644", {}],
    ["le vol af 7644 est-il à l'heure ?", {}],
    ["af 7644 à l'heure", {}],
    ["suivre vol af 7644", {}],
    ["suivi vol af7644", {}],
    ["mon vol af 7644", {}],
    ["vol n° af 7644", {}],
    ["vol af 7644 aujourd'hui", {}],
    ["af 7644 ce soir", {}],
    ["vol af 7644 demain", { day: 1 }],
    ["vol af 7644 hier", { day: -1 }],
    ["vol afr 7644", {}],
    ["numéro de vol af 7644", {}],
    ["vol air france 7644", {}],
    ["statut du vol Air France 7644 demain", { day: 1 }],
  ])("French: %s", (query, extra) => {
    expect(parseQuery(query)).toEqual({ iata: "AF", number: "7644", ...extra, lang: "fr" });
    configure();
    expect(slot.trigger(query)).toBe(true);
  });

  test.each([
    "ps 5",
    "tv 2000",
    "a4 paper",
    "rx 7900",
    "gt 7",
    "iphone 15",
    "af 1",
    "ba 15",
    "fr 24",
    "ms 365",
    "ai 2027",
    "la 2028",
    "u2 360",
    "ac 130",
    "tu 154",
    "qr 1234",
    "2026",
    "af 7644 seat map",
    "weather tomorrow",
    "zz 1234",
    "vol de nuit",
    "vol 714 pour sydney",
    "retard af",
    "statut ae 2024",
    "horaires tgv 6604",
    "la 2028 demain",
    "u2 360 demain",
    "fr 24 ce soir",
    "le fr 24",
    "af 7644 plan des sièges",
    "vol paris new york",
    "delta 8",
    "delta 9 thc",
    "united 93",
    "lot 123",
    "swiss 1291",
    "air france",
    "easyjet 12",
  ])("ignores %s", (query) => {
    configure();
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-flight configuration", () => {
  test("stays hidden without an API key", async () => {
    configure({ apiKey: "" });
    expect(slot.trigger("af 7644")).toBe(false);
    const fetch = adb([leg()]);
    expect((await slot.execute("af 7644", fakeContext({ fetch }))).html).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });

  test("sends the key the way each gateway expects", async () => {
    const seen = {};
    const fetch = fakeFetch([
      [/aerodatabox\.p\.rapidapi\.com/, (url, init) => ((seen.rapid = init.headers), [leg()])],
      [/prod\.api\.market/, (url, init) => ((seen.market = init.headers), [leg()])],
      [/api\.aerodatabox\.com/, (url, init) => ((seen.direct = init.headers), [leg()])],
    ]);
    for (const gateway of ["rapidapi", "apimarket", "direct"]) {
      configure({ apiKey: KEY, gateway });
      await slot.execute("af 7644", fakeContext({ fetch }));
    }
    expect(seen.rapid["X-RapidAPI-Key"]).toBe(KEY);
    expect(seen.rapid["X-RapidAPI-Host"]).toBe("aerodatabox.p.rapidapi.com");
    expect(seen.market["x-api-market-key"]).toBe(KEY);
    expect(seen.direct["X-Api-Key"]).toBe(KEY);
  });
});

describe("trankil-flight rendering", () => {
  beforeEach(() => configure());
  afterEach(() => setSystemTime());

  test("shows a scheduled flight on time, with terminals and gate", async () => {
    setSystemTime(new Date("2026-12-20T11:00:00Z"));
    const fetch = adb([leg()]);
    expect(slot.trigger("af 7644")).toBe(true);
    const html = resolveTemplates((await slot.execute("af 7644", fakeContext({ fetch }))).html, bank);
    expect(fetch.calls).toHaveLength(1);
    expect(fetch.calls[0].url).toContain("withAircraftImage=false");
    expect(html).toContain('data-tk="flight"');
    expect(html).toContain("AF 7644");
    expect(html).toContain("Air France · Airbus A319");
    expect(html).toContain(">On time<");
    expect(html).toContain(">LYS<");
    expect(html).toContain(">CDG<");
    expect(html).toContain("12:40 · T1 · B12");
    expect(html).toContain("13:45 · T2F");
    expect(html).toContain("--tk-fl-p: 0%");
    expect(html).toContain("Gate may change.");
    expect(html).toContain("Updated 2 min ago.");
    expect(html).toContain("AeroDataBox");
    expect(html).toContain('href="https://www.flightradar24.com/data/flights/af7644"');
  });

  test("shows a delay with the old time struck out", async () => {
    setSystemTime(new Date("2026-12-20T11:00:00Z"));
    const delayed = leg({ departure: { terminal: "T1", revisedTime: { utc: "2026-12-20 12:05Z", local: "2026-12-20 13:05+01:00" } } });
    const html = resolveTemplates((await slot.execute("af 7644", fakeContext({ fetch: adb([delayed]) }))).html, bank);
    expect(html).toContain("Delayed +25 min");
    expect(html).toContain("<s>12:40</s> 13:05 · T1 · B12");
  });

  test("places the plane along the route while in flight, in the airport's time zone", async () => {
    setSystemTime(new Date("2026-12-20T12:12:30Z"));
    const flying = leg({
      root: { status: "EnRoute" },
      departure: { runwayTime: { utc: "2026-12-20 11:40Z", local: "2026-12-20 12:40+01:00" } },
      arrival: { revisedTime: { utc: "2026-12-20 12:45Z", local: "2026-12-20 13:45+01:00" } },
    });
    const html = resolveTemplates((await slot.execute("flight af 7644", fakeContext({ fetch: adb([flying]), locale: "fr-FR" }))).html, bank);
    expect(html).toContain(">In flight<");
    expect(html).toContain("--tk-fl-p: 50%");
    expect(html).not.toContain("Gate may change.");
  });

  test("cancelled flights get the warm tag", async () => {
    setSystemTime(new Date("2026-12-20T11:00:00Z"));
    const html = resolveTemplates(
      (await slot.execute("af 7644", fakeContext({ fetch: adb([leg({ root: { status: "Canceled" } })]) }))).html,
      bank,
    );
    expect(html).toContain('<span class="tk-tag tk-warm">Cancelled</span>');
    expect(html).toContain('data-status="canceled"');
  });

  test("a French query answers in French on an English page", async () => {
    setSystemTime(new Date("2026-12-20T11:00:00Z"));
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const delayed = leg({ departure: { revisedTime: { utc: "2026-12-20 12:05Z", local: "2026-12-20 13:05+01:00" } } });
      const html = (await slot.execute("où en est le vol af 7644", fakeContext({ fetch: adb([delayed]), locale: "en-US" }))).html;
      expect(html).toContain('<span class="tk-tag tk-warm">Retard +25 min</span>');
      expect(html).toContain("<s>12:40</s> 13:05 · T1 · B12");
      expect(html).toContain("La porte peut changer.");
      expect(html).toContain("Mis à jour il y a 2 min.");
      expect(html).toContain("Suivre en direct");
      expect(html).toContain('aria-label="Statut du vol AF 7644"');
      expect(html).toContain("De LYS à CDG, 0 % du trajet");
      expect(html).not.toContain("{{ t:");
      const english = (await slot.execute("flight af 7644", fakeContext({ fetch: adb([delayed]), locale: "en-US" }))).html;
      expect(english).toContain("Delayed +25 min");
    } finally {
      slot.t = original;
    }
  });

  test("asks for tomorrow's or yesterday's flight by date", async () => {
    setSystemTime(new Date("2026-12-20T11:00:00Z"));
    const tomorrow = mod.dayFrom(1);
    const fetch = fakeFetch([[/aerodatabox\.p\.rapidapi\.com\/flights\/number\/AF7644\/\d{4}-\d{2}-\d{2}\?/, [leg()]]]);
    await slot.execute("vol af 7644 demain", fakeContext({ fetch }));
    await slot.execute("af 7644 yesterday", fakeContext({ fetch }));
    expect(fetch.calls[0].url).toContain(`/flights/number/AF7644/${tomorrow}?withAircraftImage=false`);
    expect(fetch.calls[1].url).toContain(`/flights/number/AF7644/${mod.dayFrom(-1)}?`);
    expect(mod.dayFrom(0)).toBe("");
  });

  test("renders nothing when the flight is unknown (204)", async () => {
    const out = await slot.execute("af 7644", fakeContext({ fetch: adb(new Response(null, { status: 204 })) }));
    expect(out.html).toBe("");
  });

  test("renders nothing when the API fails", async () => {
    const out = await slot.execute("af 7644", fakeContext({ fetch: adb(new Response('{"message":"quota"}', { status: 429 })) }));
    expect(out.html).toBe("");
  });
});

describe("trankil-flight: the flight_status tool for AI mode", () => {
  const NOW = Date.parse("2026-12-20T11:00:00Z");
  const toolWith = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.flight_status;
  const delayed = () => leg({ departure: { revisedTime: { utc: "2026-12-20 12:05Z", local: "2026-12-20 13:05+01:00" } } });

  beforeEach(() => slot.configure({ apiKey: KEY }));

  test("offers flight_status in the flights group, only with an API key", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["flight_status"]);
    expect(tools.flight_status.group).toBe("flights");
    expect(tools.flight_status.call({ flight: "AF 7644" })).toBe('flight_status("AF 7644")');
    expect(tools.flight_status.call({ flight: "AF 7644", date: "2026-12-21" })).toBe('flight_status("AF 7644", 2026-12-21)');
    expect(tools.flight_status.available({ authenticated: false })).toBe(true);
    slot.configure({ apiKey: "" });
    expect(tools.flight_status.available({ authenticated: true })).toBe(false);
  });

  test("gives the status, both airports in their local time and a tracking page", async () => {
    const fetch = adb([delayed()]);
    const out = await (await toolWith(fetch)).run({ flight: "af7644" }, aiContext({ now: NOW }));
    expect(fetch.calls[0].init.headers["X-RapidAPI-Key"]).toBe(KEY);
    expect(out.text).toContain("Flight AF 7644, Air France, Airbus A319, from AeroDataBox. Status: Delayed +25 min");
    expect(out.text).toContain("Departure: LYS (Saint-Exupéry, Lyon), scheduled 2026-12-20 12:40, expected 2026-12-20 13:05 local time (Europe/Paris), terminal 1, gate B12.");
    expect(out.text).toContain("Arrival: CDG (Charles de Gaulle, Paris), scheduled 2026-12-20 13:45 local time (Europe/Paris), terminal 2F.");
    expect(out.text).toContain("Last updated 2026-12-20 10:58 UTC.");
    expect(out.summary).toBe("AF 7644: Delayed +25 min, LYS → CDG");
    expect(out.sources).toEqual([expect.objectContaining({ url: "https://www.flightradar24.com/data/flights/af7644", name: "Flightradar24" })]);
  });

  test("ICAO numbers and dates reach AeroDataBox as IATA, and the summary follows a French conversation", async () => {
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const fetch = fakeFetch([[/aerodatabox\.p\.rapidapi\.com\/flights\/number\/AF7644\/2026-12-20\?/, [delayed()]]]);
      const out = await (await toolWith(fetch)).run({ flight: "AFR 7644", date: "2026-12-20" }, aiContext({ locale: "fr-FR", lang: "fr", now: NOW }));
      expect(out.summary).toBe("AF 7644 : Retard +25 min, LYS → CDG");
      expect(out.text).toContain("Status: Delayed +25 min");
    } finally {
      slot.t = original;
    }
  });

  test("says when the flight is unknown or not a flight number, and throws when the API fails", async () => {
    const unknown = await toolWith(adb(new Response(null, { status: 204 })));
    const out = await unknown.run({ flight: "AF 7644" }, aiContext({ now: NOW }));
    expect(out.text).toBe("No flight AF 7644 was found around now.");
    expect(out.summary).toBe("No flight found for AF 7644");
    const bad = await unknown.run({ flight: "12345" }, aiContext());
    expect(bad.text).toContain("is not a flight number");
    const down = await toolWith(adb(new Response('{"message":"quota"}', { status: 429 })));
    await expect(down.run({ flight: "AF 7644" }, aiContext({ now: NOW }))).rejects.toThrow("HTTP 429");
  });
});
