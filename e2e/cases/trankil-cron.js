const CARD = '.tk-w[data-tk="cron"]';

const runs = (page) => page.eval(`[...document.querySelectorAll('${CARD} .tk-cron-runs time')].map((t) => t.getAttribute("datetime"))`);

const inParis = (check) => async (page, ctx) => {
  await page.cdp.send("Emulation.setTimezoneOverride", { timezoneId: "Europe/Paris" });
  try {
    await page.eval("location.reload()");
    await page.sleep(500);
    await page.waitFor(`document.querySelector('${CARD} .tk-cron-runs time')`, { timeout: 15000 });
    await page.sleep(300);
    return await check(page, ctx);
  } finally {
    await page.cdp.send("Emulation.setTimezoneOverride", { timezoneId: "" }).catch(() => {});
  }
};

export default [
  {
    q: "cron 0 9 * * 1-5",
    kind: "cron",
    has: ["0 9 * * 1-5", "At 09:00, Monday to Friday", "Next runs", "Your time zone", "crontab(5)"],
    act: async (page, { expect }) => {
      const list = await runs(page);
      expect(list.length === 3, `${list.length} runs`);
      const dates = list.map((d) => new Date(d));
      expect(dates.every((d) => d > Date.now()), `runs in the past: ${list}`);
      expect(dates.every((d) => d.getHours() === 9 && d.getMinutes() === 0 && d.getDay() >= 1 && d.getDay() <= 5), `runs not at 09:00 on weekdays: ${list}`);
      expect(dates.every((d, i) => i === 0 || d > dates[i - 1]), "runs out of order");
      const font = await page.eval(`getComputedStyle(document.querySelector('${CARD} .tk-cron-runs time')).fontFamily`);
      expect(/JetBrains Mono/.test(font), `run times use ${font}, the design has them in mono`);
    },
  },
  {
    q: "*/5 * * * *",
    kind: "cron",
    has: "Every 5 minutes",
    act: async (page, { expect }) => {
      const dates = (await runs(page)).map((d) => new Date(d));
      expect(dates[0] - Date.now() <= 5 * 60000 && dates[0] > Date.now(), `first run ${dates[0]?.toISOString()} not within 5 minutes`);
      expect(dates.every((d) => d.getMinutes() % 5 === 0), "runs not on a multiple of 5 minutes");
      expect(dates[1] - dates[0] === 5 * 60000, "runs not 5 minutes apart");
    },
  },
  { q: "crontab 0 0 * * 0", kind: "cron", has: "At 00:00, on Sunday" },
  { q: "cron @daily", kind: "cron", has: ["@daily = 0 0 * * *", "At 00:00, every day"] },
  { q: "cron 0 0 31 2 *", kind: "cron", has: "This schedule never runs." },
  { q: "cron 0 0 13 * 5", kind: "cron", has: "on day 13 of the month or on Friday" },
  { q: "cron */15 9-17 * * 1-5", kind: "cron", has: "Every 15 minutes from 09:00 to 17:59, Monday to Friday" },
  { q: "cron 0 0 1 */3 *", kind: "cron", has: "every 3 months" },
  { name: "a stepped range of minutes", q: "cron 1-5/2 * * * *", kind: "cron", has: /Every hour at minutes 1, 3,? and 5/, not: "every 1" },
  { name: "a few minutes over a few hours", q: "cron 0,30 8-10 * * *", kind: "cron", has: /At 08:00, 08:30, 09:00, 09:30, 10:00,? and 10:30/ },
  { q: "que signifie */5 * * * *", kind: "cron", has: ["Toutes les 5 minutes", "Prochaines exécutions", "Votre fuseau horaire"] },
  { q: "0 9 * * 1-5 en clair", kind: "cron", has: "À 09:00, du lundi au vendredi" },
  { q: "expression cron 0 0 1 1 *", kind: "cron", has: "À 00:00, le 1er du mois, en janvier" },
  { q: "traduire cron 0 22 * * 1-5", kind: "cron", has: "À 22:00, du lundi au vendredi" },
  { q: "cron job", none: "cron" },
  { q: "crontab -e", none: "cron" },
  { q: "cron 60 0 * * *", none: "cron" },
  { q: "0 0 1 1 *", none: "cron" },
  {
    name: "next runs follow the visitor's time zone",
    q: "cron 0 9 * * *",
    kind: "cron",
    act: inParis(async (page, { expect }) => {
      const offset = await page.eval("new Date().getTimezoneOffset()");
      expect(offset === -60, `time zone override not applied (offset ${offset})`);
      const list = await runs(page);
      const hours = list.map((d) => new Date(d).getUTCHours());
      expect(hours.every((h) => h === 8), `09:00 in Paris should be 08:00 UTC, got ${list}`);
      const text = await page.text(`${CARD} .tk-cron-runs`);
      expect(/09:00/.test(text), `runs shown: ${text}`);
    }),
  },
];
