import { afterAll, beforeAll, beforeEach, describe, expect, test, setSystemTime } from "bun:test";
import { callRoute, fakeContext, fakePluginContext, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const PREVIOUS_TZ = process.env.TZ;
process.env.TZ = "Europe/Paris";

const { slot, routes, bank, mod } = await loadPlugin("trankil-countdown");
const { parseQuery, segments } = mod;

const NOW = new Date("2026-12-20T10:15:00+01:00");

const day = (q) => {
  const parsed = parseQuery(q, NOW);
  return parsed ? `${parsed.date.y}-${String(parsed.date.m).padStart(2, "0")}-${String(parsed.date.d).padStart(2, "0")}` : null;
};

const run = async (query, locale = "en-GB") => {
  const out = await slot.execute(query, fakeContext({ locale }));
  return resolveTemplates(out.html, bank);
};

beforeAll(() => {
  setSystemTime(NOW);
  slot.init(fakePluginContext({ pluginId: "trankil-countdown" }));
});

beforeEach(() => setSystemTime(NOW));

afterAll(() => {
  setSystemTime();
  if (PREVIOUS_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = PREVIOUS_TZ;
});

describe("trankil-countdown parsing", () => {
  test.each([
    ["days until new year", "2027-01-01"],
    ["How many days until Christmas?", "2026-12-25"],
    ["days till xmas", "2026-12-25"],
    ["countdown to new year's eve", "2026-12-31"],
    ["how long until halloween", "2027-10-31"],
    ["time until valentine's day", "2027-02-14"],
    ["days until easter", "2027-03-28"],
    ["days until easter 2028", "2028-04-16"],
    ["days until thanksgiving", "2027-11-25"],
    ["days until bastille day", "2027-07-14"],
    ["days to 14 july", "2027-07-14"],
    ["days until july 14th", "2027-07-14"],
    ["days until march 3 2027", "2027-03-03"],
    ["days until 2027-03-14", "2027-03-14"],
    ["days until the 25th of december", "2026-12-25"],
    ["christmas countdown", "2026-12-25"],
    ["jours avant Noël", "2026-12-25"],
    ["combien de jours avant le nouvel an", "2027-01-01"],
    ["dans combien de jours est Pâques", "2027-03-28"],
    ["jours jusqu'à la Saint-Valentin", "2027-02-14"],
    ["jours avant le 14 juillet", "2027-07-14"],
    ["combien de jours avant le 3 mars 2027", "2027-03-03"],
    ["jours avant la toussaint", "2027-11-01"],
    ["days since nothing", null],
    ["days until 12/25", "2026-12-25"],
    ["days until 25/12/2027", "2027-12-25"],
    ["combien de jours avant le 25/12", "2026-12-25"],
    ["combien de jours avant le 05/06", "2027-06-05"],
    ["jours avant le 1.3.2027", "2027-03-01"],
    ["pâques 2027", "2027-03-28"],
    ["fête des mères 2027", "2027-05-30"],
    ["thanksgiving 2023", "2023-11-23"],
    ["days until black friday", "2027-11-26"],
    ["c'est quand black friday", "2027-11-26"],
    ["combien de jours avant l'hiver", "2026-12-21"],
    ["c'est quand le printemps", "2027-03-20"],
    ["combien de jours avant l'été", "2027-06-21"],
    ["when is the autumn equinox", "2027-09-23"],
    ["solstice d'été 2028", "2028-06-20"],
  ])("%s", (query, expected) => {
    expect(day(query)).toBe(expected);
  });

  test("named events keep their id", () => {
    expect(parseQuery("days until new year", NOW).id).toBe("newYear");
    expect(parseQuery("days until 14 july", NOW).id).toBe(null);
    expect(parseQuery("jours avant le 14 juillet", NOW).id).toBe("bastille");
  });

  test.each([
    "days until expiry",
    "28 days later",
    "days to weeks",
    "days until dawn",
    "countdown timer",
    "100 days to offload",
    "days to go",
    "how many days until payday",
    "days until 32 december",
    "days until 2027-02-30",
    "time until 5pm",
    "days until 05/06",
    "days until 13/13",
    "été",
    "summer",
    "windows 2000",
    "countdown",
    "christmas",
    "time in tokyo",
    "days until 2500-01-01",
    "date de naissance",
    "date de péremption",
    "c'est quand la rentrée",
    "combien de jours dans un mois",
    "combien de jours de congés",
    "compte à rebours 10 min",
    "compte à rebours",
    "noël",
    "pâques",
    "quand est-ce qu'on mange",
    "jours fériés 2027",
    "combien de jours entre le 1er mars et le 15 avril",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("segments: today first, the day last", () => {
    expect(segments(12)).toEqual(["now", "", "", "", "", "", "", "", "", "", "", "day"]);
    expect(segments(200)).toHaveLength(12);
    expect(segments(3)).toEqual(["now", "", "day"]);
    expect(segments(1)).toEqual(["day"]);
    expect(segments(0)).toEqual(["day"]);
    expect(segments(-2)).toEqual(["day", "now"]);
  });
});

describe("trankil-countdown in French", () => {
  test.each([
    ["compte à rebours noël", "christmas", "2026-12-25"],
    ["compte a rebours pour noel", "christmas", "2026-12-25"],
    ["compte à rebours jusqu'au nouvel an", "newYear", "2027-01-01"],
    ["Noël compte à rebours", "christmas", "2026-12-25"],
    ["décompte noël", "christmas", "2026-12-25"],
    ["combien de jours jusqu'au 1er janvier", "newYear", "2027-01-01"],
    ["combien de jours avant le premier janvier", "newYear", "2027-01-01"],
    ["combien de jours avant Noel", "christmas", "2026-12-25"],
    ["nombre de jours avant noël", "christmas", "2026-12-25"],
    ["il reste combien de jours avant noël ?", "christmas", "2026-12-25"],
    ["combien de jours reste-t-il avant noël", "christmas", "2026-12-25"],
    ["combien de jours restants avant le nouvel an", "newYear", "2027-01-01"],
    ["combien de dodos avant noël", "christmas", "2026-12-25"],
    ["combien de temps avant noël", "christmas", "2026-12-25"],
    ["combien de jours d'ici noël", "christmas", "2026-12-25"],
    ["combien de jours entre aujourd'hui et noël", "christmas", "2026-12-25"],
    ["dans combien de jours c'est noël", "christmas", "2026-12-25"],
    ["noël c'est dans combien de jours", "christmas", "2026-12-25"],
    ["noël dans combien de jours", "christmas", "2026-12-25"],
    ["c'est quand noël", "christmas", "2026-12-25"],
    ["c’est quand Pâques", "easter", "2027-03-28"],
    ["quand tombe pâques", "easter", "2027-03-28"],
    ["quand est pâques 2028", "easter", "2028-04-16"],
    ["date de pâques 2027", "easter", "2027-03-28"],
    ["pâques 2027 c'est quand", "easter", "2027-03-28"],
    ["quel jour tombe noël", "christmas", "2026-12-25"],
    ["noël tombe quel jour", "christmas", "2026-12-25"],
    ["quel jour sera le 14 juillet 2027", "bastille", "2027-07-14"],
    ["j avant noël", "christmas", "2026-12-25"],
    ["combien de jours jusqu'à la Saint-Valentin", "valentines", "2027-02-14"],
    ["combien de jours avant la fête des mères", "mothersDayFr", "2027-05-30"],
    ["date de la fête des pères", "fathersDay", "2027-06-20"],
    ["combien de jours avant mardi gras", "mardiGras", "2027-02-09"],
    ["jours avant la pentecôte", "pentecost", "2027-05-16"],
    ["combien de jours jusqu'à l'épiphanie", "epiphany", "2027-01-06"],
    ["combien de jours avant la fin de l'année", "newYearsEve", "2026-12-31"],
    ["combien de jours avant le 3 mars", null, "2027-03-03"],
    ["combien de jours depuis le 1er janvier", "newYear", "2026-01-01"],
    ["combien de jours depuis noël", "christmas", "2025-12-25"],
    ["il y a combien de jours depuis le 1er mai", "mayDay", "2026-05-01"],
  ])("%s", (query, id, date) => {
    const parsed = parseQuery(query, NOW);
    expect(parsed.lang).toBe("fr");
    expect(parsed.id).toBe(id);
    expect(day(query)).toBe(date);
  });

  test("English wording keeps the page's language", () => {
    expect(parseQuery("days until christmas", NOW).lang).toBe("");
    expect(parseQuery("when is easter", NOW).id).toBe("easter");
    expect(parseQuery("days since new year", NOW).date).toEqual({ y: 2026, m: 1, d: 1 });
  });

  test("a French search on an English page answers in French", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-countdown", "fr") });
    try {
      const out = await slot.execute("compte à rebours noël", fakeContext({ locale: "en-US" }));
      expect(out.html).not.toContain("{{");
      expect(out.html).toContain('aria-label="Compte à rebours : Noël"');
      expect(out.html).toContain('data-locale="fr-FR"');
      expect(out.html).toContain(">jours restants<");
      expect(out.html).toContain("vendredi 25 décembre 2026");
      expect(out.html).toContain("Soit 109 heures.");
      expect(out.html).toContain(">Ajouter au calendrier<");
      expect(out.html).toContain(">Partager<");
      expect(out.html).toContain("title=No%C3%ABl");
      const since = await slot.execute("combien de jours depuis le 1er janvier", fakeContext({ locale: "en-US" }));
      expect(since.html).toContain('<p class="tk-big tk-cd-num">353</p>');
      expect(since.html).toContain(">jours écoulés<");
      expect(since.html).toContain("Soit 8 482 heures.");
    } finally {
      slot.t = makeTranslate(bank);
    }
  });
});

describe("trankil-countdown rendering", () => {
  test("days until new year matches the board", async () => {
    const html = await run("days until new year");
    expect(html).toContain('data-tk="countdown"');
    expect(html).toContain('aria-label="Countdown to New Year"');
    expect(html).toContain('data-target="2027-01-01"');
    expect(html).toContain('<p class="tk-big tk-cd-num">12</p>');
    expect(html).toContain(">days to go<");
    expect(html).toMatch(/Friday,? 1 January 2027/);
    expect(html.match(/<span[^>]*><\/span>/g)).toHaveLength(12);
    expect(html).toContain('<span class="tk-cd-now"></span>');
    expect(html).toContain('<span class="tk-cd-day"></span>');
    expect(html).toContain("Or 277 hours.");
    expect(html).toContain('href="/api/plugin/trankil-countdown/ics?date=2027-01-01&amp;title=New%20Year"');
    expect(html).toContain(">Add to calendar<");
    expect(html).toContain('data-copied="Link copied"');
    expect(html).toContain(">Share<");
  });

  test("one day, today and past dates", async () => {
    setSystemTime(new Date("2026-12-24T09:00:00+01:00"));
    expect(await run("days until christmas")).toContain(">day to go<");
    setSystemTime(new Date("2026-12-25T09:00:00+01:00"));
    const today = await run("days until christmas");
    expect(today).toContain(">It&#39;s today<");
    expect(today).toContain('<p class="tk-big tk-cd-num" hidden>');
    setSystemTime(NOW);
    const past = await run("days until 2026-12-01");
    expect(past).toContain('<p class="tk-big tk-cd-num">19</p>');
    expect(past).toContain(">days ago<");
  });

  test("French copy", async () => {
    const fr = await readLocale("trankil-countdown", "fr");
    slot.t = makeTranslate(fr);
    try {
      const out = await slot.execute("jours avant Noël", fakeContext({ locale: "fr-FR" }));
      const html = resolveTemplates(out.html, fr);
      expect(html).toContain('aria-label="Compte à rebours : Noël"');
      expect(html).toContain(">jours restants<");
      expect(html).toContain("vendredi 25 décembre 2026");
      expect(html).toContain("title=No%C3%ABl");
      expect(html).toContain(">Partager<");
      const first = resolveTemplates((await slot.execute("combien de jours avant le nouvel an", fakeContext({ locale: "fr-FR" }))).html, fr);
      expect(first).toContain("vendredi 1er janvier 2027");
      const english = await run("days until new year");
      expect(english).toContain("Friday, 1 January 2027");
    } finally {
      slot.t = makeTranslate(bank);
    }
  });

  test("renders nothing for a query it does not understand", async () => {
    expect((await slot.execute("days until expiry", fakeContext())).html).toBe("");
  });
});

describe("trankil-countdown ics route", () => {
  test.each([
    [{}],
    [{ date: "2027-13-01" }],
    [{ date: "2027-02-30" }],
    [{ date: "27-01-01" }],
    [{ date: "3000-01-01" }],
    [{ date: "2027-01-01", title: "<script>" }],
    [{ date: "2027-01-01", title: "x".repeat(81) }],
  ])("rejects %j", async (query) => {
    const { status, body } = await callRoute(routes, "get", "/ics", query);
    expect(status).toBe(400);
    expect(body.ok).toBe(false);
  });

  test("returns an all-day event", async () => {
    const route = routes.find((r) => r.path === "/ics");
    const res = await route.handler(new Request("http://localhost/api/plugin/test/ics?date=2027-01-01&title=New%20Year%27s%20Eve%2C%20party"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/calendar");
    expect(res.headers.get("Content-Disposition")).toContain('filename="countdown-2027-01-01.ics"');
    const text = await res.text();
    expect(text).toContain("BEGIN:VEVENT\r\n");
    expect(text).toContain("DTSTART;VALUE=DATE:20270101");
    expect(text).toContain("DTEND;VALUE=DATE:20270102");
    expect(text).toContain("SUMMARY:New Year's Eve\\, party");
  });
});
