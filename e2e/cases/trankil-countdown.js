const CARD = '.tk-w[data-tk="countdown"]';
const DAY_MS = 24 * 60 * 60 * 1000;

const today = new Date();
const days = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / DAY_MS);
const nextYear = today.getFullYear() + 1;
const next = (m, d) => (days(today.getFullYear(), m, d) >= 0 ? today.getFullYear() : nextYear);
const last = (m, d) => (days(today.getFullYear(), m, d) <= 0 ? today.getFullYear() : today.getFullYear() - 1);
const fmt = (y, m, d, locale) =>
  new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(Date.UTC(y, m - 1, d));
const nf = (n, locale) => new Intl.NumberFormat(locale).format(n);

const grant = (page) =>
  page.cdp.send("Browser.grantPermissions", { origin: new URL(page.base).origin, permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] }).catch(() => {});

const xmas = next(12, 25);
const hoursCheck = (y, m, d) => async (page, { expect }) => {
  const shown = await page.text(`${CARD} .tk-cd-hours`);
  const want = Math.floor((new Date(y, m - 1, d).getTime() - Date.now()) / 3600000);
  const n = Number(String(shown).replace(/[^\d]/g, ""));
  expect(Math.abs(n - want) <= 1, `hours shown ${shown}, expected about ${want}`);
  const segs = await page.count(`${CARD} .tk-cd-bar span`);
  expect(segs === Math.min(Math.max(days(y, m, d), 1), 12), `${segs} bar segments`);
};

export default [
  {
    q: "days until new year",
    kind: "countdown",
    has: [`${days(nextYear, 1, 1)} days to go`, fmt(nextYear, 1, 1, "en-US"), "Add to calendar", "Share"],
    act: hoursCheck(nextYear, 1, 1),
  },
  { q: "combien de jours avant noël", kind: "countdown", has: [`${days(xmas, 12, 25)} jour`, fmt(xmas, 12, 25, "fr-FR"), "Ajouter au calendrier", "Partager"] },
  { q: "dans combien de jours c'est noël", kind: "countdown", has: fmt(xmas, 12, 25, "fr-FR") },
  { q: "noël c'est dans combien de jours", kind: "countdown", has: fmt(xmas, 12, 25, "fr-FR") },
  { q: "c'est quand pâques", kind: "countdown", has: "dimanche 28 mars 2027" },
  { q: "when is easter 2028", kind: "countdown", has: "Sunday, April 16, 2028" },
  { q: "combien de jours avant le 14 juillet", kind: "countdown", has: fmt(next(7, 14), 7, 14, "fr-FR") },
  { name: "a French numeric date", q: "combien de jours avant le 25/12/2027", kind: "countdown", has: [nf(days(2027, 12, 25), "fr-FR"), "samedi 25 décembre 2027"] },
  { q: "days until 12/25", kind: "countdown", has: fmt(xmas, 12, 25, "en-US") },
  { name: "an event and a year", q: "pâques 2027", kind: "countdown", has: "dimanche 28 mars 2027" },
  { q: "fête des mères 2027", kind: "countdown", has: "dimanche 30 mai 2027" },
  { q: "c'est quand black friday", kind: "countdown", has: "vendredi 26 novembre 2027" },
  { q: "combien de jours avant l'été", kind: "countdown", has: "lundi 21 juin 2027" },
  { q: "c'est quand le printemps", kind: "countdown", has: "samedi 20 mars 2027" },
  { q: "combien de jours depuis le 1er janvier", kind: "countdown", has: [`${nf(-days(last(1, 1), 1, 1), "fr-FR")} jours écoulés`, `1er janvier ${last(1, 1)}`] },
  { q: "days since 2020-03-17", kind: "countdown", has: [`${nf(-days(2020, 3, 17), "en-US")} days ago`, "Tuesday, March 17, 2020"] },
  {
    name: "a date that is today",
    q: `combien de jours avant le ${today.getDate()} ${["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"][today.getMonth()]}`,
    kind: "countdown",
    has: "C'est aujourd'hui",
    act: async (page, { expect }) => expect(await page.eval(`document.querySelector('${CARD} .tk-cd-num').hidden && document.querySelector('${CARD} .tk-cd-hours').hidden`), "the number and the hours should hide on the day"),
  },
  { q: "noël", none: "countdown" },
  { q: "compte à rebours", none: "countdown" },
  { q: "c'est quand la rentrée", none: "countdown" },
  { q: "date de naissance", none: "countdown" },
  { q: "days until payday", none: "countdown" },
  { q: "été", none: "countdown" },
  {
    name: "calendar file and share link",
    q: "combien de jours avant noël",
    kind: "countdown",
    act: async (page, { expect }) => {
      const href = await page.attr(`${CARD} a[download]`, "href");
      const ics = await page.eval(`fetch(${JSON.stringify(href)}).then(async (r) => r.status + " " + r.headers.get("content-type") + "\\n" + await r.text())`);
      expect(/^200 text\/calendar/.test(ics), `calendar file answer: ${ics.slice(0, 60)}`);
      expect(ics.includes(`DTSTART;VALUE=DATE:${xmas}1225`) && ics.includes("SUMMARY:Noël"), `calendar file content: ${ics.replace(/\r?\n/g, " | ").slice(0, 300)}`);
      await grant(page);
      const hasShare = await page.eval("typeof navigator.share === 'function'");
      if (hasShare) return "navigator.share exists here, the copy fallback was not exercised";
      await page.click(`${CARD} .tk-cd-share`);
      await page.sleep(300);
      const label = await page.text(`${CARD} .tk-cd-share`);
      expect(label === "Lien copié", `share button says ${JSON.stringify(label)}`);
      const clip = await page.eval("navigator.clipboard.readText().catch((e) => 'ERR ' + e.message)");
      expect(/\/search\?q=/.test(clip), `clipboard holds ${clip}`);
    },
  },
];
