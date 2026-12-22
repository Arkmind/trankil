import { beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-trains");
const { parseQuery, matchesStation } = mod;

const fr = await readLocale("trankil-trains", "fr");
const KEY = "sncf-test-key";
const AUTH = `Basic ${btoa(`${KEY}:`)}`;

const PLACES = {
  places: [
    {
      id: "admin:fr:69123",
      name: "Lyon",
      embedded_type: "administrative_region",
      administrative_region: { id: "admin:fr:69123", name: "Lyon" },
    },
    {
      id: "stop_area:SNCF:87723197",
      name: "Lyon Part Dieu (Lyon)",
      quality: 90,
      embedded_type: "stop_area",
      stop_area: {
        id: "stop_area:SNCF:87723197",
        name: "Lyon Part Dieu",
        label: "Lyon Part Dieu (Lyon)",
        timezone: "Europe/Paris",
        coord: { lat: "45.760585", lon: "4.859435" },
      },
    },
  ],
};

const _dep = ({ dir, mode, number, base, real, freshness = "realtime", links = [], platform }) => ({
  display_informations: {
    direction: dir,
    commercial_mode: mode,
    physical_mode: "Train",
    headsign: number,
    trip_short_name: number,
    network: "SNCF",
    name: "Ligne",
    label: mode,
    links: [],
  },
  stop_point: { id: "stop_point:SNCF:87723197:Train", name: "Lyon Part Dieu", ...(platform ? { platform_code: platform } : {}) },
  links: [{ type: "vehicle_journey", id: `vj:${number}` }, ...links],
  stop_date_time: {
    departure_date_time: real ?? base,
    base_departure_date_time: base,
    arrival_date_time: real ?? base,
    base_arrival_date_time: base,
    data_freshness: freshness,
    additional_informations: [],
    links: [],
  },
});

const DEPARTURES = {
  context: { timezone: "Europe/Paris", current_datetime: "20261220T100200" },
  departures: [
    _dep({ dir: "Paris Gare de Lyon Hall 1 & 2 (Paris)", mode: "TGV INOUI", number: "6604", base: "20261220T103400", platform: "G" }),
    _dep({
      dir: "Grenoble (Grenoble)",
      mode: "TER",
      number: "17509",
      base: "20261220T104100",
      real: "20261220T104600",
      links: [{ type: "disruption", id: "d-late", rel: "disruptions" }],
    }),
    _dep({ dir: "Genève Cornavin (Genève)", mode: "Léman Express", number: "96513", base: "20261220T105200" }),
    _dep({
      dir: "Marseille Saint-Charles (Marseille)",
      mode: "TGV INOUI",
      number: "6111",
      base: "20261220T110400",
      links: [{ type: "disruption", id: "d-cancel", rel: "disruptions" }],
    }),
    _dep({ dir: "Dijon Ville (Dijon)", mode: "TER", number: "885610", base: "20261220T111500", freshness: "base_schedule" }),
    _dep({ dir: "Saint-Étienne Châteaucreux (Saint-Étienne)", mode: "TER", number: "17600", base: "20261220T112000" }),
  ],
  disruptions: [
    {
      id: "d-late",
      severity: { effect: "SIGNIFICANT_DELAYS" },
      impacted_objects: [
        {
          impacted_stops: [
            {
              stop_point: { id: "stop_point:SNCF:87723197:Train" },
              departure_status: "delayed",
              base_departure_time: "104100",
              amended_departure_time: "104600",
            },
          ],
        },
      ],
    },
    { id: "d-cancel", severity: { effect: "NO_SERVICE" }, impacted_objects: [{ impacted_stops: [] }] },
  ],
};

const ARRIVALS = {
  context: { timezone: "Europe/Paris", current_datetime: "20261220T100500" },
  arrivals: [
    _dep({ dir: "Lyon Part Dieu (Lyon)", mode: "TGV INOUI", number: "6603", base: "20261220T102800" }),
    _dep({ dir: "Strasbourg (Strasbourg)", mode: "TER", number: "96200", base: "20261220T103900", real: "20261220T104100" }),
  ],
  disruptions: [],
};

const sncf = (overrides = []) =>
  fakeFetch([
    ...overrides,
    [/\/places\?q=lyon%20part-dieu&type\[\]=stop_area/, PLACES],
    [/\/stop_areas\/stop_area:SNCF:87723197\/departures\?count=12&data_freshness=realtime/, DEPARTURES],
    [/\/stop_areas\/stop_area:SNCF:87723197\/arrivals\?count=12&data_freshness=realtime/, ARRIVALS],
  ]);

const configure = (settings = { apiKey: KEY }) => {
  slot.configure(settings);
  slot.init(fakePluginContext());
};

describe("trankil-trains parsing", () => {
  test.each([
    ["trains lyon part-dieu", { mode: "departures", station: "lyon part-dieu" }],
    ["train lyon part-dieu", { mode: "departures", station: "lyon part-dieu" }],
    ["Trains from Lyon Perrache", { mode: "departures", station: "Lyon Perrache" }],
    ["departures bordeaux saint-jean", { mode: "departures", station: "bordeaux saint-jean" }],
    ["arrivals at lille europe", { mode: "arrivals", station: "lille europe" }],
    ["nantes departures", { mode: "departures", station: "nantes" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    ["prochains trains gare de lyon", "departures", "gare de lyon"],
    ["départs le mans", "departures", "le mans"],
    ["departs le mans", "departures", "le mans"],
    ["arrivées à marseille saint-charles", "arrivals", "marseille saint-charles"],
    ["arrivees a marseille", "arrivals", "marseille"],
    ["gare de rennes départs", "departures", "gare de rennes"],
    ["horaires trains annecy", "departures", "annecy"],
    ["prochains départs gare de lyon", "departures", "gare de lyon"],
    ["prochain départ lyon part-dieu", "departures", "lyon part-dieu"],
    ["prochain train lyon part dieu", "departures", "lyon part dieu"],
    ["depart gare du nord", "departures", "gare du nord"],
    ["départs de la gare de Lyon", "departures", "gare de Lyon"],
    ["départs en gare de Lille Flandres", "departures", "Lille Flandres"],
    ["départs Saint-Étienne Châteaucreux", "departures", "Saint-Étienne Châteaucreux"],
    ["horaires sncf lyon part-dieu", "departures", "lyon part-dieu"],
    ["horaires SNCF Lyon Part-Dieu", "departures", "Lyon Part-Dieu"],
    ["horaires des trains à nantes", "departures", "nantes"],
    ["horaires des trains à la rochelle", "departures", "la rochelle"],
    ["horaires ter lyon perrache", "departures", "lyon perrache"],
    ["horaires de la gare de rennes", "departures", "gare de rennes"],
    ["horaires des trains gare d’Austerlitz", "departures", "gare d’Austerlitz"],
    ["gare montparnasse horaires", "departures", "gare montparnasse"],
    ["tableau des départs lille flandres", "departures", "lille flandres"],
    ["trains au départ de lyon perrache", "departures", "lyon perrache"],
    ["trains en partance de dijon", "departures", "dijon"],
    ["train de lyon", "departures", "lyon"],
    ["prochains trains à L'Isle-Adam", "departures", "L'Isle-Adam"],
    ["quels trains partent de lyon ?", "departures", "lyon"],
    ["quels sont les prochains trains au départ de lyon", "departures", "lyon"],
    ["à quelle heure part le prochain train de lyon part-dieu", "departures", "lyon part-dieu"],
    ["lyon part-dieu prochains départs", "departures", "lyon part-dieu"],
    ["tableau des arrivées bordeaux saint-jean", "arrivals", "bordeaux saint-jean"],
    ["arrivées gare de l'est", "arrivals", "gare de l'est"],
    ["arrivée gare de lyon", "arrivals", "gare de lyon"],
    ["prochaines arrivées à Nice Ville", "arrivals", "Nice Ville"],
    ["lyon part dieu arrivées", "arrivals", "lyon part dieu"],
    ["trains à l'arrivée à grenoble", "arrivals", "grenoble"],
    ["trains qui arrivent à grenoble", "arrivals", "grenoble"],
    ["quels trains arrivent à lille europe", "arrivals", "lille europe"],
    ["à quelle heure arrive le prochain train à nantes", "arrivals", "nantes"],
  ])("French: %s", (query, mode, station) => {
    expect(parseQuery(query)).toEqual({ mode, station, lang: "fr" });
    configure();
    expect(slot.trigger(query)).toBe(true);
  });

  test.each([
    "train",
    "trains",
    "train to busan",
    "how to train your dragon",
    "train meaning",
    "trains near me",
    "thomas the train",
    "train ticket price",
    "train station",
    "train your brain",
    "train dog",
    "model trains",
    "lego trains set",
    "departures 2008 film",
    "arrival 2016",
    "trains to paris",
    "trains strike france",
    "weather tomorrow",
    "flight departures",
    "train pour marseille",
    "train pour marseille depuis lyon",
    "prochain train pour paris",
    "billet de train lyon",
    "horaires piscine lyon",
    "horaires de la poste",
    "horaires mairie de lyon",
    "horaires bus lyon",
    "horaires des trains",
    "horaires de la gare",
    "horaires sncf",
    "départ en retraite",
    "départ du tour de france",
    "arrivée du tour de france",
    "arrivées",
    "départs",
    "tableau des départs",
    "prochains trains",
    "gare de lyon",
    "grève sncf lyon",
    "trains électriques jouet",
    "train de vie",
    "train de nuit",
    "trains de nuit paris",
    "départ vol af 7644",
    "départs aéroport cdg",
    "train à grande vitesse",
    "trains à grande vitesse en france",
  ])("ignores %s", (query) => {
    configure();
    expect(slot.trigger(query)).toBe(false);
  });

  test("station matching needs every word of the query in the stop name", () => {
    const partDieu = PLACES.places[1].stop_area;
    expect(matchesStation("lyon part-dieu", partDieu)).toBe(true);
    expect(matchesStation("gare de lyon part dieu", partDieu)).toBe(true);
    expect(matchesStation("lyon part-die", partDieu)).toBe(true);
    expect(matchesStation("lyon perrache", partDieu)).toBe(false);
    expect(matchesStation("dog", { name: "Dogneville" })).toBe(false);
    expect(matchesStation("st etienne", { name: "Saint-Étienne Châteaucreux" })).toBe(true);
  });
});

describe("trankil-trains configuration", () => {
  test("stays hidden without an API key", async () => {
    configure({ apiKey: "" });
    expect(slot.trigger("trains lyon part-dieu")).toBe(false);
    const fetch = sncf();
    expect((await slot.execute("trains lyon part-dieu", fakeContext({ fetch }))).html).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });
});

describe("trankil-trains rendering", () => {
  beforeEach(() => configure());

  test("shows the departures board with delays, cancellations and platforms", async () => {
    const fetch = sncf();
    expect(slot.trigger("trains lyon part-dieu")).toBe(true);
    const out = await slot.execute("trains lyon part-dieu", fakeContext({ fetch, locale: "en-US" }));
    const html = resolveTemplates(out.html, bank);
    expect(fetch.calls).toHaveLength(2);
    for (const call of fetch.calls) {
      expect(call.url.startsWith("https://api.sncf.com/v1/coverage/sncf/")).toBe(true);
      expect(call.init.headers.Authorization).toBe(AUTH);
    }
    expect(html).toContain('data-tk="trains"');
    expect(html).toContain("Departures · Lyon Part Dieu");
    expect(html).toContain(">10:02<");
    expect(html).toContain(">10:34<");
    expect(html).toContain("Paris Gare de Lyon Hall 1 &amp; 2");
    expect(html).not.toContain("(Paris)");
    expect(html).toContain("TGV INOUI 6604");
    expect(html).toContain("On time · G");
    expect(html).toContain("+5 min");
    expect(html).toContain("Cancelled");
    expect(html).toContain("tk-tr-off");
    expect(html).toContain("Timetable");
    expect(html).not.toContain("Saint-Étienne");
    expect(html).toContain("SNCF open data");
    expect(html).toContain('href="https://numerique.sncf.com/startup/api/"');
    expect(html).toContain('href="?q=arrivals%20Lyon%20Part%20Dieu"');
  });

  test("shows arrivals, naming the line when the train ends here", async () => {
    const fetch = sncf();
    const out = await slot.execute("arrivals lyon part-dieu", fakeContext({ fetch, locale: "fr-FR" }));
    const html = resolveTemplates(out.html, bank);
    expect(html).toContain("Arrivals · Lyon Part Dieu");
    expect(html).toContain(">Ligne<");
    expect(html).toContain("Strasbourg");
    expect(html).toContain("+2 min");
    expect(html).toContain('href="?q=departures%20Lyon%20Part%20Dieu"');
  });

  test("a French query answers in French on an English page", async () => {
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const fetch = sncf([[/\/places\?q=lyon%20part%20dieu&type\[\]=stop_area/, PLACES]]);
      const html = (await slot.execute("prochains départs lyon part dieu", fakeContext({ fetch, locale: "en-US" }))).html;
      expect(html).toContain("Départs · Lyon Part Dieu");
      expect(html).toContain('aria-label="Départs des trains à Lyon Part Dieu"');
      expect(html).toContain(">10:34<");
      expect(html).toContain("À l’heure · G");
      expect(html).toContain("Supprimé");
      expect(html).toContain("Horaire prévu");
      expect(html).toContain("Open data SNCF");
      expect(html).toContain('title="Mis à jour à cette heure"');
      expect(html).toContain(`href="?q=${encodeURIComponent("arrivées Lyon Part Dieu")}">Arrivées</a>`);
      expect(html).not.toContain("{{ t:");
      const english = (await slot.execute("trains lyon part-dieu", fakeContext({ fetch: sncf(), locale: "en-US" }))).html;
      expect(english).toContain("Departures · Lyon Part Dieu");
      expect(english).toContain('href="?q=arrivals%20Lyon%20Part%20Dieu">Arrivals</a>');
    } finally {
      slot.t = original;
    }
  });

  test("renders nothing when no stop area matches", async () => {
    const fetch = fakeFetch([[/\/places\?/, { places: [PLACES.places[0]] }]]);
    const out = await slot.execute("trains lyon part-dieu", fakeContext({ fetch }));
    expect(out.html).toBe("");
  });

  test("renders nothing when the API fails", async () => {
    const fetch = sncf([[/\/departures/, new Response('{"message":"no token"}', { status: 401 })]]);
    const out = await slot.execute("trains lyon part-dieu", fakeContext({ fetch }));
    expect(out.html).toBe("");
  });

  test("uses a custom Navitia coverage and credits Navitia only", async () => {
    configure({ apiKey: KEY, baseUrl: "https://navitia.example.org/v1/coverage/fr-se/" });
    const fetch = fakeFetch([
      [/^https:\/\/navitia\.example\.org\/v1\/coverage\/fr-se\/places\?/, PLACES],
      [/^https:\/\/navitia\.example\.org\/v1\/coverage\/fr-se\/stop_areas\/stop_area:SNCF:87723197\/departures/, DEPARTURES],
    ]);
    const html = resolveTemplates((await slot.execute("trains lyon part-dieu", fakeContext({ fetch }))).html, bank);
    expect(html).toContain("Departures · Lyon Part Dieu");
    expect(html).not.toContain("SNCF open data");
    expect(html).toContain("Navitia");
  });
});

describe("trankil-trains: the train_board tool for AI mode", () => {
  const toolWith = async (fetch) => (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools.train_board;

  beforeEach(() => slot.configure({ apiKey: KEY }));

  test("offers train_board in the trains group, only with an API key", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["train_board"]);
    expect(tools.train_board.group).toBe("trains");
    expect(tools.train_board.call({ station: "Lyon Part-Dieu" })).toBe('train_board("Lyon Part-Dieu")');
    expect(tools.train_board.call({ station: "Lyon Part-Dieu", mode: "arrivals" })).toBe('train_board("Lyon Part-Dieu", arrivals)');
    expect(tools.train_board.available({ authenticated: false })).toBe(true);
    slot.configure({ apiKey: "" });
    expect(tools.train_board.available({ authenticated: true })).toBe(false);
  });

  test("lists departures with delays, cancellations and the time zone", async () => {
    const fetch = sncf();
    const out = await (await toolWith(fetch)).run({ station: "lyon part-dieu" }, aiContext());
    expect(fetch.calls.every((call) => call.init.headers.Authorization === AUTH)).toBe(true);
    expect(out.text).toContain("Departures at Lyon Part Dieu station, from SNCF real-time data (Navitia).");
    expect(out.text).toContain("time zone Europe/Paris");
    expect(out.text).toContain("board as of 2026-12-20 10:02");
    expect(out.text).toContain("- 10:34 to Paris Gare de Lyon Hall 1 & 2, TGV INOUI 6604, platform G, on time");
    expect(out.text).toContain("- 10:41 to Grenoble, TER 17509, 5 min late (expected 10:46)");
    expect(out.text).toContain("- 11:04 to Marseille Saint-Charles, TGV INOUI 6111, cancelled");
    expect(out.text).toContain("Saint-Étienne Châteaucreux");
    expect(out.summary).toBe("Next departure from Lyon Part Dieu: 10:34 to Paris Gare de Lyon Hall 1 & 2");
  });

  test("arrivals, summed up in French on a French conversation", async () => {
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const out = await (await toolWith(sncf())).run({ station: "lyon part-dieu", mode: "arrivals" }, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(out.text).toContain("Arrivals at Lyon Part Dieu station");
      expect(out.text).toContain("from Strasbourg, TER 96200, 2 min late");
      expect(out.summary).toBe("Prochaine arrivée à Lyon Part Dieu : 10:28 en provenance de Ligne");
    } finally {
      slot.t = original;
    }
  });

  test("says when no station matches, and throws when the API fails", async () => {
    const none = await toolWith(fakeFetch([[/\/places\?/, { places: [PLACES.places[0]] }]]));
    const out = await none.run({ station: "Lyon Part-Dieu" }, aiContext());
    expect(out.text).toContain('No station matching "Lyon Part-Dieu" was found');
    expect(out.summary).toBe("No station found for Lyon Part-Dieu");
    const down = await toolWith(sncf([[/\/departures/, new Response('{"message":"no token"}', { status: 401 })]]));
    await expect(down.run({ station: "lyon part-dieu" }, aiContext())).rejects.toThrow();
  });
});
