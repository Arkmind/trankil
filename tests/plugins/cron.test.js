import { describe, expect, test } from "bun:test";
import { fakeContext, fakeFetch, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-cron");
const { parseQuery, renderCron } = mod;
const { describeCron } = await import("../../plugins/trankil-cron/lib/describe.js");
const { nextRuns, parseCron } = await import("../../plugins/trankil-cron/lib/cron.js");

const NS = "trankil-cron-slot";
const frBank = await readLocale("trankil-cron", "fr");
const _raw = (b) => {
  const t = makeTranslate(b);
  return (key, vars) => t(`${NS}.${key}`, vars);
};
const localizeFr = (html) => resolveTemplates(html, frBank);
const say = (expr, locale = "en-GB") => describeCron(parseCron(expr), _raw(locale.startsWith("fr") ? frBank : bank), locale);

describe("trankil-cron triggers", () => {
  test.each([
    "cron 0 9 * * 1-5",
    "crontab */15 * * * *",
    "cron expression: 30 2 1 * *",
    "0 9 * * 1-5 cron",
    "cron `0 0 * * 0`",
    "cron @daily",
    "cron 0 9 * * mon-fri",
    "*/5 * * * *",
    "0 9 * * 1-5",
    "* * * * *",
  ])("fires on %s", (query) => {
    expect(slot.trigger(query)).toBe(true);
  });

  test.each([
    "cron",
    "cron job",
    "crontab guru",
    "what is cron",
    "cron every 5 minutes",
    "cron 1 2 3",
    "cron 0 25 * * *",
    "cron 60 * * * *",
    "cron 0 0 32 * *",
    "cron 0 0 * 13 *",
    "cron 0 0 * * 8",
    "cron 0 9 * * 5-1",
    "cron 0 0 0 * * *",
    "cron @reboot",
    "2 * 3 * 4",
    "0 0 1 1 *",
    "1 2 3 4 5",
    "weather tomorrow",
    "npm zod",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("dom and dow stars decide the OR rule", () => {
    expect(parseQuery("cron 0 0 1 * 1").fields.dom.starLike).toBe(false);
    expect(parseQuery("cron 0 0 */2 * 1").fields.dom.starLike).toBe(true);
    expect(parseQuery("cron 0 0 * * 7").fields.dow.values).toEqual([0]);
  });
});

describe("trankil-cron in French", () => {
  test.each([
    ["expression cron 0 5 * * 1", "0 5 * * 1"],
    ["Expression Cron : 0 5 * * 1", "0 5 * * 1"],
    ["syntaxe cron 0 5 * * 1", "0 5 * * 1"],
    ["tâche cron 0 5 * * 1", "0 5 * * 1"],
    ["tache cron 0 5 * * 1", "0 5 * * 1"],
    ["planification cron 0 5 * * 1", "0 5 * * 1"],
    ["ligne crontab 30 2 1 * *", "30 2 1 * *"],
    ["0 5 * * 1 expression cron", "0 5 * * 1"],
    ["que signifie 0 5 * * 1", "0 5 * * 1"],
    ["que signifie cron 0 5 * * 1 ?", "0 5 * * 1"],
    ["que veut dire cron 30 2 1 * *", "30 2 1 * *"],
    ["qu'est-ce que fait 0 9 * * 1-5", "0 9 * * 1-5"],
    ["explique cron 0 9 * * 1-5", "0 9 * * 1-5"],
    ["expliquer 0 9 * * 1-5", "0 9 * * 1-5"],
    ["traduire cron 0 9 * * 1-5", "0 9 * * 1-5"],
    ["c’est quoi 0 9 * * 1-5", "0 9 * * 1-5"],
    ["cron 0 9 * * 1-5 en clair", "0 9 * * 1-5"],
    ["0 9 * * 1-5 en clair", "0 9 * * 1-5"],
    ["0 9 * * 1-5 signification", "0 9 * * 1-5"],
    ["expression cron @daily", "@daily"],
    ["cron « 0 9 * * 1 »", "0 9 * * 1"],
  ])("%s", (query, expr) => {
    const parsed = parseQuery(query);
    expect(parsed.expr).toBe(expr);
    expect(parsed.lang).toBe("fr");
  });

  test.each(["cron 0 9 * * 1-5", "*/5 * * * *", "crontab */15 * * * *"])("%s keeps the page language", (query) => {
    expect(parseQuery(query).lang).toBeUndefined();
  });

  test.each([
    "expression cron",
    "tâche cron",
    "que signifie cron",
    "que signifie 1 2 3 4 5",
    "que signifie lol",
    "c'est quoi cron",
    "explique moi cron",
    "expression régulière",
    "expression cron toutes les 5 minutes",
    "cron en français",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("answers in French on an English page, with French dates and 24-hour times", async () => {
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: frBank });
    try {
      const html = localizeFr(renderCron(slot, parseQuery("expression cron 0 9 * * 1-5"), "fr-FR", new Date("2026-12-19T15:30:00Z")));
      expect(html).toContain("À 09:00, du lundi au vendredi");
      expect(html).toContain("Prochaines exécutions");
      expect(html).toContain("lun. 21 déc., 09:00");
      expect(html).toContain('data-local="Votre fuseau horaire"');
      const out = await slot.execute("expression cron 0 5 * * 1", fakeContext({ fetch: fakeFetch([]), locale: "en-US" }));
      expect(out.html).toContain("À 05:00, le lundi");
      expect(out.html).toContain('aria-label="Expression cron"');
      expect(out.html).toContain(">Prochaines exécutions<");
      expect(out.html).toContain("Calculé dans la page, rien n’est envoyé");
      expect(out.html).toContain('data-locale="fr-FR"');
      expect(out.html).not.toContain("{{ t:");
      const english = await slot.execute("cron 0 5 * * 1", fakeContext({ locale: "en-US" }));
      expect(english.html).toContain("At 05:00, on Monday");
    } finally {
      slot.t = saved;
    }
  });
});

describe("trankil-cron plain language", () => {
  test.each([
    ["0 9 * * 1-5", "At 09:00, Monday to Friday"],
    ["* * * * *", "Every minute"],
    ["*/15 * * * *", "Every 15 minutes"],
    ["0 * * * *", "Every hour, on the hour"],
    ["30 * * * *", "Every hour at minute 30"],
    ["0,30 * * * *", "Every hour at minutes 0 and 30"],
    ["0 9,17 * * *", "At 09:00 and 17:00, every day"],
    ["0 */2 * * *", "Every 2 hours, on the hour"],
    ["15 */6 * * *", "Every 6 hours at minute 15"],
    ["0 9-17 * * 1-5", "Every hour from 09:00 to 17:00, Monday to Friday"],
    ["*/10 9-17 * * *", "Every 10 minutes from 09:00 to 17:59"],
    ["*/5 9 * * *", "Every 5 minutes during 09:00–09:59"],
    ["0 0 1 * *", "At 00:00, on day 1 of the month"],
    ["0 0 1,15 * *", "At 00:00, on days 1 and 15 of the month"],
    ["0 0 1 1 *", "At 00:00, on day 1 of the month, in January"],
    ["0 0 * * 6,0", "At 00:00, on Saturday and Sunday"],
    ["0 12 1 * 1", "At 12:00, on day 1 of the month or on Monday"],
    ["0 0 */2 * *", "At 00:00, every 2 days"],
    ["0 0 1 */3 *", "At 00:00, on day 1 of the month, every 3 months"],
    ["0 8 * 6-8 *", "At 08:00, from June to August"],
    ["5-10 */3 * * *", "At minute 5 to 10 past hour every 3"],
    ["1-5/2 * * * *", "Every hour at minutes 1, 3 and 5"],
    ["1-50/2 * * * *", "Every hour at minutes every 2 from 1 to 50"],
    ["0,30 8-10 * * *", "At 08:00, 08:30, 09:00, 09:30, 10:00 and 10:30, every day"],
  ])("%s", (expr, expected) => {
    expect(say(expr)).toBe(expected);
  });

  test("French", () => {
    expect(say("0 9 * * 1-5", "fr-FR")).toBe("À 09:00, du lundi au vendredi");
    expect(say("*/15 * * * *", "fr-FR")).toBe("Toutes les 15 minutes");
    expect(say("0 0 1 1 *", "fr-FR")).toBe("À 00:00, le 1er du mois, en janvier");
    expect(say("0 0 15 * *", "fr-FR")).toBe("À 00:00, le 15 du mois");
    expect(say("*/5 9 * * *", "fr-FR")).toBe("Toutes les 5 minutes pendant 09:00–09:59");
    expect(say("1-5/2 * * * *", "fr-FR")).toBe("Toutes les heures aux minutes 1, 3 et 5");
  });

  test("macros expand", () => {
    expect(say("@hourly")).toBe("Every hour, on the hour");
    expect(say("@weekly")).toBe("At 00:00, on Sunday");
  });
});

describe("trankil-cron next runs", () => {
  const NOW = new Date("2026-12-19T15:30:20Z");

  test("weekdays at nine, from a Saturday afternoon (UTC)", () => {
    const runs = nextRuns(parseCron("0 9 * * 1-5"), NOW, 3).map((d) => d.toISOString());
    expect(runs).toEqual(["2026-12-21T09:00:00.000Z", "2026-12-22T09:00:00.000Z", "2026-12-23T09:00:00.000Z"]);
  });

  test("same day, later minutes", () => {
    const runs = nextRuns(parseCron("*/15 * * * *"), NOW, 3).map((d) => d.toISOString());
    expect(runs).toEqual(["2026-12-19T15:45:00.000Z", "2026-12-19T16:00:00.000Z", "2026-12-19T16:15:00.000Z"]);
  });

  test("dom OR dow", () => {
    const runs = nextRuns(parseCron("0 0 1 * 1"), NOW, 3).map((d) => d.toISOString().slice(0, 10));
    expect(runs).toEqual(["2026-12-21", "2026-12-28", "2027-01-01"]);
  });

  test("leap day and impossible dates", () => {
    expect(nextRuns(parseCron("0 0 29 2 *"), NOW, 1)[0].toISOString().slice(0, 10)).toBe("2028-02-29");
    expect(nextRuns(parseCron("0 0 30 2 *"), NOW, 3)).toEqual([]);
  });
});

describe("trankil-cron rendering", () => {
  test("renders the expression, the sentence, UTC runs and client data, without the network", async () => {
    const fetch = fakeFetch([]);
    const out = await slot.execute("cron 0 9 * * 1-5", fakeContext({ fetch, locale: "en-GB" }));
    const html = resolveTemplates(out.html, bank);
    expect(fetch.calls).toHaveLength(0);
    expect(html).toContain('data-tk="cron"');
    expect(html).toContain('<pre class="tk-code tk-cron-expr">0 9 * * 1-5</pre>');
    expect(html).toContain("At 09:00, Monday to Friday");
    expect(html).toContain("Next runs");
    expect(html).toContain('data-dow="1,2,3,4,5"');
    expect(html).toContain('data-or="0"');
    expect(html).toContain('data-local="Your time zone"');
    expect(html).toContain("Computed in the page, nothing sent");
    expect(html).toContain("man7.org/linux/man-pages/man5/crontab.5.html");
    expect((html.match(/<li><time/g) || []).length).toBe(3);
  });

  test("fixed clock gives the board's dates", () => {
    const html = resolveTemplates(renderCron(slot, parseCron("0 9 * * 1-5"), "en-GB", new Date("2026-12-19T15:30:00Z")), bank);
    expect(html).toContain("Mon 21 Dec, 09:00");
    expect(html).toContain("Wed 23 Dec, 09:00");
  });

  test("the run times stay in the mono font even when the theme sets a font on every element", async () => {
    const css = await Bun.file(new URL("../../plugins/trankil-cron/style.css", import.meta.url)).text();
    expect(css).toMatch(/\.tk-w\[data-tk="cron"\] \.tk-cron-runs :is\(li, time\) \{\s*font-family: inherit;/);
  });

  test("shows what a macro stands for", async () => {
    const out = await slot.execute("cron @daily", fakeContext());
    expect(out.html).toContain("@daily = 0 0 * * *");
  });

  test("never-running schedules say so", () => {
    const html = resolveTemplates(renderCron(slot, parseCron("0 0 31 2 *"), "en-US"), bank);
    expect(html).toContain("This schedule never runs.");
  });

  test("returns nothing for non-cron queries", async () => {
    expect((await slot.execute("cron job", fakeContext())).html).toBe("");
  });
});
