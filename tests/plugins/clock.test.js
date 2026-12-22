import { afterAll, beforeEach, describe, expect, test, setSystemTime } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-clock");
const { parseQuery, offsetMinutes, utcLabel } = mod;

const NOW = new Date("2026-12-20T09:02:00Z");

const geocoded = (name, timezone, country) =>
  fakeFetch([
    [
      /geocoding-api\.open-meteo\.com\/v1\/search\?name=/,
      { results: [{ name, feature_code: "PPLA", country_code: "JP", timezone, population: 2300000, country, admin1: name }] },
    ],
  ]);

const run = async (query, options = {}) => {
  const out = await slot.execute(query, fakeContext(options));
  return resolveTemplates(out.html, bank);
};

beforeEach(() => {
  setSystemTime(NOW);
  slot.init(fakePluginContext());
  slot.configure({ cities: "" });
});

afterAll(() => setSystemTime());

describe("trankil-clock parsing", () => {
  test.each([
    ["time in tokyo", "tokyo"],
    ["Time in Tokyo?", "tokyo"],
    ["what time is it in New York", "new york"],
    ["what's the time in London", "london"],
    ["current time in Paris now", "paris"],
    ["time in Europe/Paris", "europe/paris"],
    ["time in utc", "utc"],
    ["tokyo time", "tokyo"],
    ["Japan time", "japan"],
    ["time in Ushuaia", "ushuaia"],
    ["time zone tokyo", "tokyo"],
    ["tokyo timezone", "tokyo"],
  ])("%s", (query, place) => {
    expect(parseQuery(query)).toEqual({ place, lang: "en" });
  });

  test.each([
    "time in a bottle",
    "time in seconds",
    "time in python",
    "time in spanish",
    "time in 10 minutes",
    "time in javascript date",
    "time in",
    "screen time",
    "summer time",
    "time management",
    "weather tomorrow",
    "timer 25 min",
    "days until new year",
    "time in this very long place name that nobody would ever type in",
    "heure de pointe",
    "heure d'été",
    "heure d’hiver",
    "heure de prière",
    "heure du coucher du soleil",
    "heure dorée",
    "heure sup",
    "heures de bureau",
    "heure ushuaia",
    "heure",
    "quelle heure est-il",
    "fuseau horaire",
    "heure 10 min",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("offsets and labels", () => {
    expect(offsetMinutes("Asia/Tokyo", NOW)).toBe(540);
    expect(offsetMinutes("Asia/Kolkata", NOW)).toBe(330);
    expect(offsetMinutes("America/New_York", NOW)).toBe(-300);
    expect(utcLabel("Asia/Tokyo", NOW)).toBe("UTC+9");
    expect(utcLabel("Asia/Kolkata", NOW)).toBe("UTC+5:30");
    expect(utcLabel("Europe/London", NOW)).toBe("UTC");
  });
});

describe("trankil-clock in French", () => {
  test.each([
    ["heure à Tokyo", "tokyo"],
    ["quelle heure est-il à Londres ?", "londres"],
    ["heure au Japon", "japon"],
    ["heure new york", "new york"],
    ["Heure Japon", "japon"],
    ["heure locale tokyo", "tokyo"],
    ["heure actuelle à Montréal", "montreal"],
    ["l’heure de New York", "new york"],
    ["l'heure à New York", "new york"],
    ["il est quelle heure à Tokyo", "tokyo"],
    ["quelle heure il est au Japon", "japon"],
    ["quelle heure à Sydney maintenant", "sydney"],
    ["heure à Ushuaia", "ushuaia"],
    ["heure à la Réunion", "la reunion"],
    ["tokyo heure", "tokyo"],
    ["fuseau horaire tokyo", "tokyo"],
    ["fuseau horaire du Japon", "japon"],
    ["quel fuseau horaire au Japon", "japon"],
    ["fuseau horaire d'Israël", "israel"],
    ["décalage horaire tokyo", "tokyo"],
    ["décalage horaire avec le Japon", "le japon"],
    ["décalage horaire paris new york", "new york"],
    ["décalage horaire entre la France et le Japon", "japon"],
  ])("%s", (query, place) => {
    expect(parseQuery(query)).toEqual({ place, lang: "fr" });
  });

  test("a French search on an English page answers in French, on a 24-hour clock", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-clock", "fr") });
    try {
      const fetch = fakeFetch([]);
      const out = await slot.execute("heure new york", fakeContext({ fetch, locale: "en-US" }));
      expect(fetch.calls).toHaveLength(0);
      expect(out.html).not.toContain("{{");
      expect(out.html).toContain('data-locale="fr-FR"');
      expect(out.html).toContain("New York, États-Unis · UTC-5");
      expect(out.html).toContain(">04:02<");
      expect(out.html).toContain("dimanche 20 décembre");
      expect(out.html).toContain(">Londres<");
      expect(out.html).toContain(">09:02<");
      expect(out.html).toContain(">Vous<");
      expect(out.html).toContain("Fuseaux horaires IANA");
      expect(out.html).toContain("d&#39;avance sur vous");
      const english = await slot.execute("time in new york", fakeContext({ locale: "en-US" }));
      expect(english.html).toContain("4:02 AM");
      expect(english.html).toContain('data-locale="en-US"');
      const onFrench = await slot.execute("time in new york", fakeContext({ locale: "fr-FR" }));
      expect(onFrench.html).toContain('data-locale="en-GB"');
      expect(onFrench.html).toContain("New York, United States · UTC-5");
      expect(onFrench.html).toContain("Sunday 20 December");
    } finally {
      slot.t = makeTranslate(bank);
    }
  });
});

describe("trankil-clock rendering", () => {
  test("built-in city: no network, the board's layout", async () => {
    const fetch = fakeFetch([]);
    const html = await run("time in tokyo", { fetch, locale: "en-GB" });
    expect(fetch.calls).toHaveLength(0);
    expect(html).toContain('data-tk="clock"');
    expect(html).toContain('data-tz="Asia/Tokyo"');
    expect(html).toContain("Tokyo, Japan · UTC+9");
    expect(html).toContain(">18:02<");
    expect(html).toContain("Sunday 20 December");
    expect(html).toContain(">New York<");
    expect(html).toContain(">04:02<");
    expect(html).toContain(">London<");
    expect(html).toContain(">09:02<");
    expect(html.match(/tk-clock-ref"/g)).toHaveLength(2);
    expect(html).toContain('class="tk-panel tk-on tk-clock-you" hidden');
    expect(html).toContain(">You<");
    expect(html).toContain('data-ahead="{d} ahead of you"');
    expect(html).toContain('data-tpl="Good time to call: {from} to {to} your time"');
    expect(html).toContain('href="https://www.iana.org/time-zones"');
    expect(html).toContain("IANA time zones");
    expect(html).not.toContain("Open-Meteo");
  });

  test("12-hour locales and countries", async () => {
    const html = await run("japan time", { locale: "en-US" });
    expect(html).toContain("Japan · UTC+9");
    expect(html).toContain("6:02 PM");
  });

  test("French aliases, labels and dates", async () => {
    slot.t = makeTranslate(await readLocale("trankil-clock", "fr"));
    try {
      const out = await slot.execute("quelle heure est-il à Londres", fakeContext({ locale: "fr-FR" }));
      expect(out.html).toContain("Londres, Royaume-Uni · UTC");
      expect(out.html).toContain("dimanche 20 décembre");
      expect(out.html).toContain("d&#39;avance sur vous");
    } finally {
      slot.t = makeTranslate(bank);
    }
  });

  test("other places go through Open-Meteo geocoding, cached", async () => {
    const fetch = geocoded("Nagoya", "Asia/Tokyo", "Japan");
    const html = await run("time in Nagoya", { fetch, locale: "en-GB" });
    expect(fetch.calls).toHaveLength(1);
    expect(fetch.calls[0].url).toContain("name=nagoya");
    expect(fetch.calls[0].url).toContain("language=en");
    expect(html).toContain("Nagoya, Japan · UTC+9");
    expect(html).toContain('href="https://open-meteo.com/"');
    await run("time in Nagoya", { fetch, locale: "en-GB" });
    expect(fetch.calls).toHaveLength(1);
  });

  test("a geocoding hit with another name is not used", async () => {
    const fetch = geocoded("Springfield", "America/Chicago", "United States");
    expect(await run("time in springfeld", { fetch })).toBe("");
  });

  test("a place named with its article is found among the geocoding hits (la Réunion)", async () => {
    const fetch = fakeFetch([
      [
        /geocoding-api\.open-meteo\.com\/v1\/search\?name=reunion/,
        {
          results: [
            { name: "Île de la Reunion", feature_code: "ISL", country_code: "RE", timezone: "Indian/Reunion" },
            { name: "La Réunion", feature_code: "PCLD", country_code: "RE", timezone: "Indian/Reunion" },
            { name: "Réunion", feature_code: "PPL", country_code: "MU", timezone: "Indian/Mauritius", country: "Maurice" },
          ],
        },
      ],
    ]);
    const html = await run("heure à la Réunion", { fetch, locale: "en-US" });
    expect(fetch.calls[0].url).toContain("count=5");
    expect(html).toContain("La Réunion · UTC+4");
  });

  test("a country hit without a time zone does not fall through to a village of the same name", async () => {
    const fetch = fakeFetch([
      [
        /geocoding-api\.open-meteo\.com/,
        {
          results: [
            { name: "Mongolie", feature_code: "PCLI", country_code: "MN", country: "Mongolie" },
            { name: "Mongolie", feature_code: "PPL", country_code: "MQ", timezone: "America/Martinique" },
          ],
        },
      ],
    ]);
    expect(await run("heure en Mongolie", { fetch })).toBe("");
  });

  test("countries spanning several zones answer with their capital, no request", async () => {
    const fetch = fakeFetch([]);
    const fr = await run("fuseau horaire du Brésil", { fetch, locale: "en-US" });
    expect(fr).toContain("Brasilia, Brésil · UTC-3");
    expect(await run("heure aux États-Unis", { fetch, locale: "en-US" })).toContain("Washington, États-Unis · UTC-5");
    expect(await run("time in Brazil", { fetch, locale: "en-US" })).toContain("Brasília, Brazil · UTC-3");
    expect(await run("time in the usa", { fetch, locale: "en-US" })).toContain("Washington, United States · UTC-5");
    expect(await run("heure au Canada", { fetch, locale: "en-US" })).toContain("Ottawa, Canada · UTC-5");
    expect(await run("heure en Russie", { fetch, locale: "en-US" })).toContain("Moscou, Russie · UTC+3");
    expect(await run("time in australia", { fetch, locale: "en-US" })).toContain("Canberra, Australia · UTC+11");
    expect(await run("heure à Tahiti", { fetch, locale: "en-US" })).toContain("UTC-10");
    expect(fetch.calls).toHaveLength(0);
  });

  test("renders nothing when geocoding fails", async () => {
    const fetch = fakeFetch([[/open-meteo/, new Response("nope", { status: 503 })]]);
    expect(await run("time in Ushuaia", { fetch })).toBe("");
  });

  test("reference cities come from the settings and skip the target's zone", async () => {
    slot.configure({ cities: "London, Paris, Europe/Berlin, Sydney" });
    const html = await run("time in paris", { locale: "en-GB" });
    expect(html).toContain(">London<");
    expect(html).toContain(">Sydney<");
    expect(html).not.toContain(">Berlin<");
    expect(html.match(/tk-clock-ref"/g)).toHaveLength(2);
  });
});

describe("trankil-clock: the current_time tool for AI mode", () => {
  const at = aiContext({ now: NOW.getTime() });
  const toolWith = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.current_time;

  test("offers current_time in the clock group and tells the time in a built-in city with no request", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["current_time"]);
    expect(tools.current_time.group).toBe("clock");
    expect(tools.current_time.available).toBeUndefined();
    expect(tools.current_time.call({ place: "Tokyo", compare: "Paris" })).toBe('time("Tokyo", vs: "Paris")');
    expect(tools.current_time.call({ place: "Tokyo" })).toBe('time("Tokyo")');

    const fetch = fakeFetch([]);
    const out = await (await toolWith(fetch)).run({ place: "Tokyo" }, at);
    expect(out).toEqual({ text: "Now in Tokyo, Japan (Asia/Tokyo, UTC+9): Sunday, 20 December 2026 at 18:02.", summary: "Tokyo: 6:02 PM, Sunday, December 20" });
    expect(fetch.calls).toHaveLength(0);
  });

  test("compares two places, IANA zones included, and works from ctx.now", async () => {
    const tool = await toolWith(fakeFetch([]));
    const out = await tool.run({ place: "Tokyo", compare: "America/New_York" }, at);
    expect(out.text.split("\n")).toEqual([
      "Now in Tokyo, Japan (Asia/Tokyo, UTC+9): Sunday, 20 December 2026 at 18:02.",
      "Now in New York (America/New_York, UTC-5): Sunday, 20 December 2026 at 04:02.",
      "Tokyo is 14 hours ahead of New York.",
    ]);
    expect(out.summary).toBe("Tokyo: 6:02 PM, Sunday, December 20 · 14 hours ahead of New York");
    const kathmandu = await tool.run({ place: "Kathmandu", compare: "London" }, at);
    expect(kathmandu.text).toContain("Kathmandu is 5 hours 45 minutes ahead of London.");
    expect(kathmandu.summary).toContain("5 hours 45 minutes ahead of London");
    expect((await tool.run({ place: "Brazil" }, at)).text).toContain("Brasília, Brazil (America/Sao_Paulo, UTC-3)");
    expect((await tool.run({ place: "Lisbon", compare: "London" }, at)).text).toContain("Lisbon and London have the same time.");
    const summer = await tool.run({ place: "Paris", compare: "Tokyo" }, aiContext({ now: Date.UTC(2026, 6, 1, 12) }));
    expect(summer.text).toContain("Wednesday, 1 July 2026 at 14:00");
    expect(summer.text).toContain("Paris is 7 hours behind Tokyo.");
  });

  test("a French conversation gets the French name, a 24-hour clock and French words", async () => {
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-clock", "fr") });
    try {
      const tool = await toolWith(fakeFetch([[/open-meteo/, { results: [] }]]));
      const fr = aiContext({ locale: "fr-FR", lang: "fr", now: NOW.getTime() });
      const out = await tool.run({ place: "Pékin", compare: "Londres" }, fr);
      expect(out.summary).toBe("Pékin : 17:02, dimanche 20 décembre · 8\u00a0heures d’avance sur Londres");
      expect((await tool.run({ place: "Atlantis" }, fr)).summary).toBe("Aucun fuseau horaire pour « Atlantis »");
    } finally {
      slot.t = saved;
    }
  });

  test("other places go through the widget's geocoding and cache; unknown ones say so", async () => {
    const fetch = geocoded("Nagoya", "Asia/Tokyo", "Japan");
    const tool = await toolWith(fetch);
    expect((await tool.run({ place: "Nagoya" }, at)).text).toBe("Now in Nagoya, Japan (Asia/Tokyo, UTC+9): Sunday, 20 December 2026 at 18:02.");
    await tool.run({ place: "Nagoya" }, at);
    expect(fetch.calls).toHaveLength(1);

    const miss = await (await toolWith(fakeFetch([[/open-meteo/, { results: [] }]]))).run({ place: "Tokyo", compare: "Atlantis" }, at);
    expect(miss.text).toBe('No time zone found for "Atlantis". Use a city, a country or an IANA time zone such as Europe/Paris.');
    expect(miss.summary).toBe("No time zone for “Atlantis”");
    expect((await tool.run({ place: "  " }, at)).text).toContain("Call current_time with a place");
  });

  test("throws when geocoding fails", async () => {
    const tool = await toolWith(fakeFetch([[/open-meteo/, new Response("nope", { status: 503 })]]));
    await expect(tool.run({ place: "Ushuaia" }, at)).rejects.toThrow("HTTP 503");
  });
});

describe("trankil-clock script.js", () => {
  test("half- and quarter-hour gaps read in hours and minutes, not decimals", async () => {
    const { readFile } = await import("node:fs/promises");
    const code = await readFile(new URL("../../plugins/trankil-clock/script.js", import.meta.url), "utf-8");
    const saved = { document: globalThis.document, MO: globalThis.MutationObserver, setTimeout: globalThis.setTimeout, tz: process.env.TZ };
    const node = (dataset = {}) => ({ dataset, hidden: true, textContent: "", querySelectorAll: () => [], querySelector: () => null });
    const rel = node({ ahead: "{d} ahead of you", behind: "{d} behind you", same: "same time as you" });
    const card = { ...node({ tz: "Asia/Kathmandu", locale: "en-GB" }), querySelector: (s) => (s === ".tk-clock-rel" ? rel : null) };
    try {
      process.env.TZ = "Europe/London";
      globalThis.document = { documentElement: { lang: "en" }, querySelectorAll: () => (card.dataset.ready ? [] : [card]) };
      globalThis.MutationObserver = class {
        observe() {}
      };
      globalThis.setTimeout = () => 0;
      new Function("__PLUGIN_ID__", code)("trankil-clock");
      expect(rel.textContent).toBe(" · 5 hours 45 minutes ahead of you");
    } finally {
      Object.assign(globalThis, { document: saved.document, MutationObserver: saved.MO, setTimeout: saved.setTimeout });
      if (saved.tz === undefined) delete process.env.TZ;
      else process.env.TZ = saved.tz;
    }
  });
});
