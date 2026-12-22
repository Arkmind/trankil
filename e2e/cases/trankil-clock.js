const CARD = '.tk-w[data-tk="clock"]';

const shows = (tz) => async (page, { expect }) => {
  const shown = await page.text(`${CARD} .tk-clock-main`);
  const lang = await page.attr(CARD, "data-locale");
  const want = await page.eval(
    `(() => { const f = (d) => new Intl.DateTimeFormat(${JSON.stringify(lang)}, { timeZone: ${JSON.stringify(tz)}, hour: new Intl.DateTimeFormat(${JSON.stringify(lang)}, { hour: "numeric" }).resolvedOptions().hour12 ? "numeric" : "2-digit", minute: "2-digit" }).format(d); return [f(new Date()), f(new Date(Date.now() - 60000))]; })()`,
  );
  expect(want.includes(shown), `main clock shows ${JSON.stringify(shown)}, ${tz} is ${JSON.stringify(want[0])}`);
  return `${tz}: ${shown}`;
};

export default [
  { q: "time in tokyo", kind: "clock", has: ["Tokyo, Japan", "UTC+9", "8 hours ahead of you", "Good time to call"], act: shows("Asia/Tokyo") },
  { q: "what time is it in New York", kind: "clock", has: ["New York, United States", "UTC-5", "6 hours behind you"], act: shows("America/New_York") },
  { q: "heure à New York", kind: "clock", has: ["New York, États-Unis", "UTC-5", "6 heures de retard sur vous", "Bon moment pour appeler"], not: ["hours", "ahead", "behind"], act: shows("America/New_York") },
  { q: "quelle heure est-il à Tokyo ?", kind: "clock", has: ["Tokyo, Japon", "UTC+9", "8 heures d'avance sur vous"], act: shows("Asia/Tokyo") },
  { q: "quelle heure est il a tokyo", kind: "clock", has: ["Tokyo, Japon", "UTC+9"] },
  { q: "il est quelle heure à Londres", kind: "clock", has: ["Londres, Royaume-Uni", "UTC", "1 heure de retard sur vous"], act: shows("Europe/London") },
  { q: "time in sydney", kind: "clock", has: ["Sydney, Australia", "UTC+11", "10 hours ahead of you"], act: shows("Australia/Sydney") },
  { q: "heure en Inde", kind: "clock", has: ["Inde", "UTC+5:30", "4 heures 30 minutes d'avance sur vous"], not: "4,5", act: shows("Asia/Kolkata") },
  { q: "time in kathmandu", kind: "clock", has: ["Kathmandu", "UTC+5:45", "4 hours 45 minutes ahead of you"], act: shows("Asia/Kathmandu") },
  { q: "heure à la Réunion", kind: "clock", has: ["La Réunion", "UTC+4", "3 heures d'avance sur vous"], act: shows("Indian/Reunion") },
  { q: "heure à Nouméa", kind: "clock", has: ["UTC+11"], act: shows("Pacific/Noumea") },
  { q: "heure en Martinique", kind: "clock", has: ["UTC-4", "5 heures de retard sur vous"], act: shows("America/Martinique") },
  { q: "décalage horaire avec le Japon", kind: "clock", has: ["Japon", "UTC+9", "8 heures d'avance sur vous"] },
  { q: "décalage horaire paris new york", kind: "clock", has: ["New York", "UTC-5"] },
  { q: "time difference between Paris and Los Angeles", kind: "clock", has: ["Los Angeles", "UTC-8", "9 hours behind you"] },
  { q: "fuseau horaire du Brésil", kind: "clock", has: ["Brasilia, Brésil", "UTC-3", "4 heures de retard sur vous"], act: shows("America/Sao_Paulo") },
  { q: "heure aux États-Unis", kind: "clock", has: ["Washington, États-Unis", "UTC-5"] },
  { q: "time in australia", kind: "clock", has: ["Canberra, Australia", "UTC+11"] },
  { q: "time in Europe/Paris", kind: "clock", has: ["Paris", "UTC+1", "same time as you"], not: ["Good time to call"] },
  { q: "heure à Paris", kind: "clock", has: ["Paris, France", "UTC+1", "même heure que chez vous"] },
  { q: "time in utc", kind: "clock", has: ["UTC", "1 hour behind you"] },
  { q: "time in honolulu", kind: "clock", has: ["Honolulu", "UTC-10", "11 hours behind you"] },
  { q: "tokyo time", kind: "clock", has: ["Tokyo", "UTC+9"] },
  { q: "heure Tokyo", kind: "clock", has: ["Tokyo, Japon"] },
  { q: "time in Portland", kind: "clock", has: ["Portland"] },
  { q: "heure d'été", none: "clock" },
  { q: "heure de pointe", none: "clock" },
  { q: "time in python", none: "clock" },
  { q: "heure en anglais", none: "clock" },
  { q: "time in a bottle", none: "clock" },
  { q: "time management tips", none: "clock" },
];
