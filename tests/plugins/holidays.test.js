import { afterAll, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { aiContext, aiToolsOf, callRoute, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, routes, bank, mod } = await loadPlugin("trankil-holidays");
const { parseQuery, bridgeDays, toIcs } = mod;
const BANKS = { en: bank, fr: await readLocale("trankil-holidays", "fr") };

const h = (date, localName, name, extra = {}) => ({ date, localName, name, countryCode: "FR", fixed: false, global: true, counties: null, launchYear: null, types: ["Public"], ...extra });

const FR_2027 = [
  h("2027-01-01", "Jour de l'an", "New Year's Day"),
  h("2027-03-29", "Lundi de Pâques", "Easter Monday"),
  h("2027-05-01", "Fête du Travail", "Labour Day"),
  h("2027-05-06", "Ascension", "Ascension Day"),
  h("2027-05-08", "Victoire 1945", "Victory in Europe Day"),
  h("2027-05-17", "Lundi de Pentecôte", "Whit Monday"),
  h("2027-07-14", "Fête nationale", "Bastille Day"),
  h("2027-08-15", "Assomption", "Assumption Day"),
  h("2027-11-01", "Toussaint", "All Saints' Day"),
  h("2027-11-11", "Armistice 1918", "Armistice Day"),
  h("2027-12-25", "Noël", "Christmas Day"),
];

const FR_2026 = [h("2026-01-01", "Jour de l'an", "New Year's Day"), h("2026-12-25", "Noël", "Christmas Day")];

const DE_2027 = [
  h("2027-01-01", "Neujahr", "New Year's Day", { countryCode: "DE" }),
  h("2027-01-06", "Heilige Drei Könige", "Epiphany", { countryCode: "DE", global: false, counties: ["DE-BW", "DE-BY", "DE-ST"] }),
  h("2027-03-08", "Internationaler Frauentag", "International Women's Day", { countryCode: "DE", global: false, counties: ["DE-BE"] }),
  h("2027-03-26", "Karfreitag", "Good Friday", { countryCode: "DE" }),
];

const GB = { countryCode: "GB" };
const GB_2027 = [
  h("2027-01-01", "New Year's Day", "New Year's Day", { ...GB, global: false, counties: ["GB-ENG", "GB-NIR", "GB-SCT", "GB-WLS"] }),
  h("2027-01-02", "2 January", "2 January", { ...GB, global: false, counties: ["GB-SCT"] }),
  h("2027-03-26", "Good Friday", "Good Friday", GB),
  h("2027-03-29", "Easter Monday", "Easter Monday", { ...GB, global: false, counties: ["GB-ENG", "GB-WLS", "GB-NIR"] }),
  h("2027-08-02", "Summer Bank Holiday", "Summer Bank Holiday", { ...GB, global: false, counties: ["GB-SCT"] }),
  h("2027-08-30", "Summer Bank Holiday", "Summer Bank Holiday", { ...GB, global: false, counties: ["GB-ENG", "GB-WLS", "GB-NIR"] }),
  h("2027-12-27", "Christmas Day", "Christmas Day", GB),
  h("2027-12-28", "Boxing Day", "St. Stephen's Day", GB),
];

const US_2027 = [
  h("2027-02-15", "Washington's Birthday", "Presidents Day", { countryCode: "US" }),
  h("2027-09-06", "Labor Day", "Labour Day", { countryCode: "US" }),
  h("2027-10-11", "Columbus Day", "Columbus Day", { countryCode: "US", global: false, counties: ["US-AL", "US-NY"] }),
  h("2027-10-11", "Columbus Day", "Columbus Day", { countryCode: "US" }),
  h("2027-10-11", "Indigenous Peoples' Day", "Indigenous Peoples' Day", { countryCode: "US", global: false, counties: ["US-AK"] }),
];

const CA_2027 = [
  h("2027-07-01", "Canada Day", "Canada Day", { countryCode: "CA" }),
  h("2027-06-24", "Fête nationale du Québec", "National Holiday", { countryCode: "CA", global: false, counties: ["CA-QC"] }),
  h("2027-05-24", "National Patriots' Day", "National Patriots' Day", { countryCode: "CA", global: false, counties: ["CA-QC"] }),
  h("2027-08-02", "Civic Holiday", "Civic Holiday", { countryCode: "CA", global: false, counties: ["CA-ON"] }),
].sort((a, b) => a.date.localeCompare(b.date));

const nager = () =>
  fakeFetch([
    [/date\.nager\.at\/api\/v3\/PublicHolidays\/2027\/GB$/, GB_2027],
    [/date\.nager\.at\/api\/v3\/PublicHolidays\/2027\/US$/, US_2027],
    [/date\.nager\.at\/api\/v3\/PublicHolidays\/2027\/CA$/, CA_2027],
    [/date\.nager\.at\/api\/v3\/PublicHolidays\/2027\/FR$/, FR_2027],
    [/date\.nager\.at\/api\/v3\/PublicHolidays\/2026\/FR$/, FR_2026],
    [/date\.nager\.at\/api\/v3\/PublicHolidays\/2027\/DE$/, DE_2027],
  ]);

const render = async (query, { locale = "en-GB", fetch = nager() } = {}) => {
  const lang = locale.startsWith("fr") ? "fr" : "en";
  slot.t = makeTranslate(BANKS[lang]);
  const out = await slot.execute(query, fakeContext({ fetch, locale }));
  slot.t = makeTranslate(bank);
  return { html: resolveTemplates(out.html, BANKS[lang]), fetch };
};

beforeEach(() => {
  slot.configure({ country: "auto" });
  slot.init(fakePluginContext({ fetch: nager() }));
  setSystemTime(new Date("2026-12-20T10:00:00Z"));
});

afterAll(() => setSystemTime());

describe("trankil-holidays parsing", () => {
  test.each([
    ["holidays france 2027", { country: "FR", year: 2027 }],
    ["public holidays", { country: null, year: null }],
    ["jours fériés 2027", { country: null, year: 2027, lang: "fr" }],
    ["jours fériés en France", { country: "FR", year: null, lang: "fr" }],
    ["uk bank holidays", { country: "GB", year: null }],
    ["bank holidays uk 2027", { country: "GB", year: 2027 }],
    ["french public holidays", { country: "FR", year: null }],
    ["german holidays 2027", { country: "DE", year: 2027 }],
    ["jours feries allemagne", { country: "DE", year: null, lang: "fr" }],
    ["when are the bank holidays in uk", { country: "GB", year: null }],
    ["liste des jours fériés 2027", { country: null, year: 2027, lang: "fr" }],
    ["next bank holiday", { country: null, year: null, next: true }],
    ["when is the next public holiday in uk", { country: "GB", year: null, next: true }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual({ next: false, lang: "", ...expected });
  });

  test.each([
    "holidays",
    "holidays in spain",
    "spain holidays",
    "christmas holidays 2027",
    "school holidays 2027",
    "holiday inn",
    "happy holidays",
    "public holidays narnia",
    "public holidays 1900",
    "holidays france 2027 2028",
    "weather tomorrow",
    "férié",
    "vacances scolaires",
    "jour férié travaillé",
    "jour férié payé",
    "prochain jour férié 2027",
    "jours fériés narnia",
    "holidays next year",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("bridge days fall next to Tuesday and Thursday holidays", () => {
    const list = FR_2027.map((x) => ({ date: x.date, name: x.name, localName: x.localName, global: true, working: true }));
    expect(bridgeDays(list)).toEqual(["2027-05-07", "2027-11-12"]);
  });
});

describe("trankil-holidays in French", () => {
  test.each([
    ["prochain jour férié", { country: null, year: null, next: true }],
    ["le prochain jour férié", { country: null, year: null, next: true }],
    ["quel est le prochain jour férié ?", { country: null, year: null, next: true }],
    ["c'est quand le prochain jour férié", { country: null, year: null, next: true }],
    ["prochain férié", { country: null, year: null, next: true }],
    ["prochain jour férié en Belgique", { country: "BE", year: null, next: true }],
    ["prochain jour ferie au quebec", { country: "CA", region: "CA-QC", year: null, next: true }],
    ["jour férié", { country: null, year: null }],
    ["jours feriés", { country: null, year: null }],
    ["Jours Fériés Belgique", { country: "BE", year: null }],
    ["jours fériés au Québec", { country: "CA", region: "CA-QC", year: null }],
    ["jours fériés afrique du sud 2027", { country: "ZA", year: 2027 }],
    ["jours feries en Corée du Sud", { country: "KR", year: null }],
    ["jours fériés côte d’ivoire", { country: "CI", year: null }],
    ["jours fériés pays de galles", { country: "GB", region: "GB-WLS", year: null }],
    ["jours feries canton de geneve", { country: "CH", region: "CH-GE", year: null }],
    ["jours feries france l annee prochaine", { country: "FR", year: 2027 }],
    ["jours fériés suisse 2027", { country: "CH", year: 2027 }],
    ["jours feries alsace", { country: "FR", year: null }],
    ["jours fériés cette année", { country: null, year: null }],
    ["jours fériés l'année prochaine", { country: null, year: 2027 }],
    ["calendrier jours fériés 2027", { country: null, year: 2027 }],
    ["liste jours fériés", { country: null, year: null }],
    ["quels sont les jours fériés en 2027", { country: null, year: 2027 }],
    ["c'est quand les jours fériés", { country: null, year: null }],
    ["dates des jours fériés 2027", { country: null, year: 2027 }],
    ["jours fériés mai 2027", { country: null, year: 2027 }],
    ["fériés 2027", { country: null, year: 2027 }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual({ next: false, lang: "fr", ...expected });
  });

  test("a French search on an English page answers in French, for France by default", async () => {
    slot.t = makeLocaleTranslate(BANKS);
    try {
      const fetch = nager();
      const out = await slot.execute("prochain jour férié", fakeContext({ fetch, locale: "en-US" }));
      expect(fetch.calls.map((c) => c.url.slice(-7))).toEqual(["2026/FR"]);
      expect(out.html).not.toContain("{{");
      expect(out.html).toContain("Jours fériés · France 2026");
      expect(out.html).toContain("Prochain jour férié : Noël, ven. 25 déc., dans 5 jours.");
      expect(out.html).toContain(">ven. 25 déc.</time></dt><dd class=\"tk-on\">Noël</dd>");
      expect(out.html).toContain("Ajouter au calendrier");
      expect(out.html).toContain("names=local");
    } finally {
      slot.t = makeTranslate(bank);
    }
  });

  test("another country's holidays get French names on a French card", async () => {
    slot.t = makeLocaleTranslate(BANKS);
    try {
      setSystemTime(new Date("2027-01-02T10:00:00Z"));
      const out = await slot.execute("jours fériés allemagne 2027", fakeContext({ fetch: nager(), locale: "en-GB" }));
      expect(out.html).toContain("Jours fériés · Allemagne 2027");
      expect(out.html).toContain(">Jour de l’An</dd>");
      expect(out.html).toContain(">Vendredi saint</dd>");
      expect(out.html).toContain("Plus 2 jours fériés régionaux.");
      expect(out.html).toContain("names=fr");
      const route = routes.find((r) => r.path === "/ics");
      const res = await route.handler(new Request("http://localhost/api/plugin/test/ics?country=DE&year=2027&names=fr"));
      expect(res.status).toBe(200);
      expect(await res.text()).toContain("SUMMARY:Vendredi saint");
    } finally {
      slot.t = makeTranslate(bank);
    }
  });
});

describe("trankil-holidays rendering", () => {
  test("lists the year like the board, with bridge days and a calendar link", async () => {
    const { html, fetch } = await render("holidays france 2027");
    expect(fetch.calls).toHaveLength(1);
    expect(html).toContain('data-tk="holidays"');
    expect(html).toContain("Public holidays · France 2027");
    expect(html.match(/<dt /g)).toHaveLength(11);
    expect(html).toContain('<dt class="tk-m tk-on"><time datetime="2027-01-01">Fri 1 Jan</time></dt><dd class="tk-on">New Year&#39;s Day</dd>');
    expect(html).toContain(">Thu 6 May</time></dt><dd>Ascension Day</dd>");
    expect(html).toContain("Bridge days to ask for: Fri 7 May, Fri 12 Nov.");
    expect(html).toContain('href="https://date.nager.at/PublicHoliday/Country/FR/2027"');
    expect(html).toContain('href="/api/plugin/test-plugin/ics?country=FR&amp;year=2027&amp;names=en" download="holidays-FR-2027.ics">Add to calendar</a>');
  });

  test("French visitors get the French names and the country from their locale", async () => {
    const { html } = await render("jours fériés 2027", { locale: "fr-FR" });
    expect(html).toContain("Jours fériés · France 2027");
    expect(html).toContain(">ven. 1 janv.</time>");
    expect(html).toContain("Jour de l&#39;an");
    expect(html).toContain("Ponts à poser : ven. 7 mai, ven. 12 nov.</p>");
    expect(html).toContain("names=local");
  });

  test("without a year, late December moves on to next year", async () => {
    setSystemTime(new Date("2026-12-27T10:00:00Z"));
    const { html, fetch } = await render("jours fériés", { locale: "fr-FR" });
    expect(fetch.calls.map((c) => c.url.slice(-7))).toEqual(["2026/FR", "2027/FR"]);
    expect(html).toContain("France 2027");
  });

  test("regional holidays are counted, not listed; past ones are muted", async () => {
    slot.configure({ country: "DE" });
    setSystemTime(new Date("2027-02-01T10:00:00Z"));
    const { html } = await render("public holidays 2027");
    expect(html).toContain("Public holidays · Germany 2027");
    expect(html).not.toContain("Epiphany");
    expect(html).toContain("Plus 2 regional holidays.");
    expect(html).toContain('<dt class="tk-m tk-hol-past">');
  });

  test("UK-wide days listed nation by nation count as national; England gets its own days", async () => {
    const uk = await render("bank holidays uk 2027");
    expect(uk.html).toContain("Public holidays · United Kingdom 2027");
    expect(uk.html).toContain(">New Year&#39;s Day</dd>");
    expect(uk.html).toContain(">Boxing Day</dd>");
    expect(uk.html).not.toContain("Easter Monday");
    expect(uk.html).toContain("Plus 3 regional holidays.");
    const england = await render("bank holidays england 2027");
    expect(england.html).toContain("Public holidays · England, United Kingdom 2027");
    expect(england.html).toContain(">Easter Monday</dd>");
    expect(england.html).toContain('datetime="2027-08-30"');
    expect(england.html).not.toContain('datetime="2027-08-02"');
    expect(england.html).toContain("Plus 2 regional holidays.");
    expect(england.html).toContain("region=GB-ENG");
  });

  test("an English page names US holidays the American way, without listing a day twice", async () => {
    const { html } = await render("public holidays us 2027", { locale: "en-US" });
    expect(html).toContain(">Labor Day</dd>");
    expect(html).not.toContain("Labour");
    expect(html.match(/Columbus Day/g)).toHaveLength(1);
    expect(html).toContain("Plus 1 regional holiday.");
    expect(html).toContain("names=local");
  });

  test("a province or canton adds its own days, and its calendar file has them", async () => {
    slot.t = makeLocaleTranslate(BANKS);
    try {
      const out = await slot.execute("jours fériés au Québec 2027", fakeContext({ fetch: nager(), locale: "en-US" }));
      expect(out.html).toContain("Jours fériés · Québec, Canada 2027");
      expect(out.html).toContain("Fête nationale du Québec");
      expect(out.html).toContain("Journée nationale des patriotes");
      expect(out.html).not.toContain("Civic Holiday");
      expect(out.html).toContain("Plus 1 jour férié régional.");
      const route = routes.find((r) => r.path === "/ics");
      const res = await route.handler(new Request("http://localhost/api/plugin/test/ics?country=CA&year=2027&names=fr&region=CA-QC"));
      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Disposition")).toContain("holidays-CA-QC-2027.ics");
      const ics = await res.text();
      expect(ics).toContain("SUMMARY:Fête nationale du Québec");
      expect(ics).not.toContain("Civic Holiday");
    } finally {
      slot.t = makeTranslate(bank);
    }
  });

  test("no country, or a failing API, renders nothing", async () => {
    expect((await render("public holidays", { locale: "en" })).html).toBe("");
    const down = fakeFetch([[/nager/, new Response("down", { status: 500 })]]);
    expect((await render("holidays france 2027", { fetch: down })).html).toBe("");
  });
});

describe("trankil-holidays calendar route", () => {
  test("refuses a region of another country or an unknown one", async () => {
    for (const query of [{ country: "FR", year: "2027", names: "en", region: "CA-QC" }, { country: "CA", year: "2027", names: "en", region: "CA-ZZ" }]) {
      const { status } = await callRoute(routes, "get", "/ics", query);
      expect(status).toBe(400);
    }
  });

  test("validates parameters", async () => {
    expect((await callRoute(routes, "get", "/ics", { country: "XX", year: "2027" })).status).toBe(400);
    expect((await callRoute(routes, "get", "/ics", { country: "FR", year: "1900" })).status).toBe(400);
    expect((await callRoute(routes, "get", "/ics", { country: "FR", year: "2027", names: "<b>" })).status).toBe(400);
  });

  test("serves an iCalendar file", async () => {
    const route = routes.find((r) => r.path === "/ics");
    const res = await route.handler(new Request("http://localhost/api/plugin/test/ics?country=FR&year=2027&names=local"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/calendar");
    const text = await res.text();
    expect(text.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(11);
    expect(text).toContain("DTSTART;VALUE=DATE:20270506\r\nDTEND;VALUE=DATE:20270507\r\nSUMMARY:Ascension");
    expect(text).toContain("SUMMARY:Jour de l'an");
  });

  test("escapes text values", () => {
    const ics = toIcs("FR", 2027, [{ date: "2027-01-01", name: "A, B; C", localName: "A, B; C", global: true, working: true }], "en");
    expect(ics).toContain("SUMMARY:A\\, B\\; C");
  });
});

describe("trankil-holidays: the public_holidays tool for AI mode", () => {
  const toolWith = async (fetch = nager()) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.public_holidays;

  test("offers public_holidays in the holidays group, with the list, bridge days and the next one", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["public_holidays"]);
    expect(tools.public_holidays.group).toBe("holidays");
    expect(tools.public_holidays.call({ country: "France", year: 2027 })).toBe('public_holidays("France", 2027)');
    expect(tools.public_holidays.call({})).toBe('public_holidays("")');
    const out = await (await toolWith()).run({ country: "France", year: 2027 }, aiContext());
    expect(out.text).toContain("Public holidays in France (FR) for 2027, from Nager.Date.");
    expect(out.text).toContain("- 2027-01-01 Fri: New Year's Day (Jour de l'an)");
    expect(out.text).toContain("- 2027-05-06 Thu: Ascension Day (Ascension)");
    expect(out.text).toContain("Bridge days worth taking off: 2027-05-07 Fri, 2027-11-12 Fri.");
    expect(out.text).toContain("Next public holiday from today (2026-12-21, UTC): New Year's Day (Jour de l'an) on 2027-01-01 Fri, in 11 days.");
    expect(out.summary).toBe("Next holiday (France): New Year's Day, Fri, Jan 1");
    expect(out.sources).toEqual([expect.objectContaining({ url: "https://date.nager.at/PublicHoliday/Country/FR/2027", name: "Nager.Date" })]);
  });

  test("defaults to this year and the conversation's country, lists regional days apart, answers in French", async () => {
    slot.t = makeLocaleTranslate(BANKS);
    try {
      const tool = await toolWith();
      const fr = await tool.run({}, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(fr.text).toContain("for 2026");
      expect(fr.text).toContain("Christmas Day (Noël) on 2026-12-25 Fri, in 4 days.");
      expect(fr.summary).toBe("Prochain jour férié (France) : Noël, ven. 25 déc.");
      const late = await tool.run({ country: "fr" }, aiContext({ now: Date.UTC(2026, 11, 27, 12) }));
      expect(late.text).toContain("for 2027");
      const de = await tool.run({ country: "Allemagne", year: 2027 }, aiContext({ now: Date.UTC(2027, 5, 1) }));
      expect(de.text).toContain("Regional holidays, only in some regions: 2027-01-06 Epiphany (Heilige Drei Könige); 2027-03-08");
      expect(de.text).not.toContain("Next public holiday");
      expect(de.summary).toBe("Germany 2027: 2 public holidays");
    } finally {
      slot.t = makeTranslate(bank);
    }
  });

  test("says when the country or the year is unknown", async () => {
    const fetch = nager();
    const tool = await toolWith(fetch);
    const nowhere = await tool.run({ country: "Atlantis" }, aiContext());
    expect(nowhere.text).toContain('"Atlantis" is not a country Nager.Date covers.');
    expect(nowhere.summary).toBe("Unknown country: Atlantis");
    const none = await tool.run({}, aiContext({ locale: "en" }));
    expect(none.text).toContain("No country was given");
    expect(none.summary).toBe("No country given");
    const old = await tool.run({ country: "FR", year: 1800 }, aiContext());
    expect(old.text).toContain("covers 1975 to 2075 only");
    expect(old.summary).toBe("No holidays listed for 1800");
    expect(fetch.calls).toHaveLength(0);
  });

  test("throws when Nager.Date fails", async () => {
    const tool = await toolWith(fakeFetch([[/nager/, new Response("down", { status: 500 })]]));
    await expect(tool.run({ country: "FR", year: 2027 }, aiContext())).rejects.toThrow();
  });
});
