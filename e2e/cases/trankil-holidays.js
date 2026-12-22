const CARD = '.tk-w[data-tk="holidays"]';

const rows = (page) => page.eval(`[...document.querySelectorAll(${JSON.stringify(`${CARD} dt time`)})].map((t) => t.getAttribute("datetime"))`);

const dates = (want) => async (page, { expect }) => {
  const got = await rows(page);
  for (const d of want) expect(got.includes(d), `missing ${d} in ${got.join(" ")}`);
  return got.join(" ");
};

const calendar = (country, year, names) => async (page, { expect }) => {
  const href = await page.attr(`${CARD} .tk-src a[download]`, "href");
  expect(href && href.includes(`country=${country}`) && href.includes(`year=${year}`) && href.includes(`names=${names}`), `calendar link ${href}`);
  const ics = await page.eval(`fetch(${JSON.stringify(href)}).then(async (r) => [r.status, r.headers.get("content-type"), await r.text()])`);
  expect(ics[0] === 200 && /text\/calendar/.test(ics[1]), `ics answered ${ics[0]} ${ics[1]}`);
  expect((ics[2].match(/BEGIN:VEVENT/g) || []).length >= 8, "ics has fewer than 8 events");
  return `${href} → ${(ics[2].match(/SUMMARY:[^\r\n]+/g) || []).slice(0, 3).join(" | ")}`;
};

export default [
  {
    q: "holidays france 2027",
    kind: "holidays",
    has: ["France 2027", "Easter Monday", "Ascension Day", "Bastille Day", "Bridge days", "Fri, May 7", "Fri, Nov 12"],
    act: dates(["2027-01-01", "2027-03-29", "2027-05-01", "2027-05-06", "2027-05-08", "2027-05-17", "2027-07-14", "2027-08-15", "2027-11-01", "2027-11-11", "2027-12-25"]),
  },
  { q: "jours fériés 2027", kind: "holidays", has: ["Jours fériés · France 2027", "Lundi de Pâques", "lun. 29 mars", "Ascension", "jeu. 6 mai", "Ponts à poser", "ven. 7 mai", "ven. 12 nov."], not: ["Easter", "Bridge"], act: calendar("FR", 2027, "local") },
  { q: "jours feries", kind: "holidays", has: ["France 2026", "Noël"], act: async (page, { expect }) => {
    const on = await page.text(`${CARD} dd.tk-on`);
    expect(on === "Noël", `highlighted next holiday is ${JSON.stringify(on)}`);
    return on;
  } },
  { q: "prochain jour férié", kind: "holidays", has: ["Prochain jour férié : Noël, ven. 25 déc.", "dans 3 jours"] },
  { q: "c'est quand le prochain jour férié ?", kind: "holidays", has: ["Prochain jour férié : Noël"] },
  { q: "quel est le prochain jour ferie en belgique", kind: "holidays", has: ["Belgique", "Noël"] },
  { q: "jours fériés en Allemagne 2027", kind: "holidays", has: ["Allemagne 2027", "Vendredi saint", "Lundi de Pâques", "Fête de l’Unité allemande"], act: dates(["2027-03-26", "2027-03-29", "2027-10-03"]) },
  { q: "jours feries belgique 2027", kind: "holidays", has: ["Belgique 2027", "Lundi de Pâques"], not: ["Paasmaandag"] },
  { q: "bank holidays uk 2027", kind: "holidays", has: ["United Kingdom 2027", "New Year's Day", "Good Friday", "Early May Bank Holiday", "Boxing Day"], not: "St. Stephen", act: dates(["2027-01-01", "2027-03-26", "2027-05-03", "2027-05-31", "2027-12-27", "2027-12-28"]) },
  { q: "bank holidays england 2027", kind: "holidays", has: ["England, United Kingdom 2027", "Easter Monday", "Summer Bank Holiday"], act: dates(["2027-01-01", "2027-03-29", "2027-08-30"]) },
  { q: "public holidays us 2027", kind: "holidays", has: ["United States 2027", "Thanksgiving", "Labor Day"], not: "Labour", act: dates(["2027-01-18", "2027-02-15", "2027-05-31", "2027-09-06", "2027-11-25"]) },
  { q: "next bank holiday uk", kind: "holidays", has: ["Christmas Day", "in 3 days"] },
  { q: "jours fériés Espagne", kind: "holidays", has: ["Espagne 2026"] },
  { q: "holidays 2027", kind: "holidays", has: ["United States 2027"], act: calendar("US", 2027, "local") },
  { q: "jours fériés au Québec 2027", kind: "holidays", has: ["Québec, Canada 2027", "Fête nationale du Québec", "Journée nationale des patriotes", "Fête du Canada"], act: calendar("CA", 2027, "fr") },
  { q: "jours fériés afrique du sud 2027", kind: "holidays", has: ["Afrique du Sud 2027"] },
  { q: "jours fériés Genève 2027", kind: "holidays", has: ["Genève, Suisse 2027", "Jeûne genevois", "Restauration de la République"] },
  { q: "jours fériés 2028", kind: "holidays", has: ["France 2028", "Lundi de Pâques"], act: dates(["2028-04-17", "2028-05-25", "2028-06-05"]) },
  { q: "liste des jours fériés en Suisse", kind: "holidays", has: ["Suisse"] },
  { q: "holidays", none: "holidays" },
  { q: "holiday inn", none: "holidays" },
  { q: "summer holidays ideas", none: "holidays" },
  { q: "vacances scolaires 2027", none: "holidays" },
  { q: "holidays song", none: "holidays" },
];
