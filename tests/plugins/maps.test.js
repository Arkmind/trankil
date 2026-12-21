import { afterAll, afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import {
  callRoute,
  fakeContext,
  fakeFetch,
  fakePluginContext,
  loadPlugin,
  makeLocaleTranslate,
  makeTranslate,
  readLocale,
  resolveTemplates,
} from "../helpers.js";
import { geocoderInterval, resetConfig } from "../../plugins/trankil-maps/lib/config.js";
import { parseQuery, resetThrottle } from "../../plugins/trankil-maps/lib/geocode.js";
import { GROUPS, ICONS } from "../../plugins/trankil-maps/lib/icons.js";
import { GLYPHS, glyphSprite, iconOf, renderWidget } from "../../plugins/trankil-maps/lib/render.js";

const { slot, routes, bank, mod } = await loadPlugin("trankil-maps");
const { tab } = mod;
const fr = await readLocale("trankil-maps", "fr");

const _bilingual = () => {
  const en = makeTranslate(bank);
  const french = makeTranslate(fr);
  const t = (key, vars, locale) => {
    const text = String(locale || "").startsWith("fr") ? french(key, vars) : key;
    return text === key ? en(key, vars) : text;
  };
  t.defaultLocale = "en";
  t.translations = { en: bank, fr };
  return t;
};

slot.t = _bilingual();
tab.t = slot.t;

const FRIDAY_10_PARIS = new Date("2026-12-18T09:00:00Z");
const MONDAY_10_PARIS = new Date("2026-12-21T09:00:00Z");
const UA = /^Trankil-degoog\/\d+\.\d+\.\d+ \(\+https:\/\/github\.com\/degoog-org\/degoog\)$/;

const _address = (extra) => ({ city: "Lyon", postcode: "69004", country: "France", country_code: "fr", ...extra });

const REF = [
  {
    place_id: 90181601,
    osm_type: "node",
    osm_id: 29867721,
    lat: "45.7745025",
    lon: "4.8318708",
    category: "railway",
    type: "stop",
    place_rank: 30,
    addresstype: "railway",
    name: "Croix-Rousse",
    display_name: "Croix-Rousse, Place de la Croix-Rousse, Gros Caillou, Lyon 4e Arrondissement, Lyon, France",
    address: _address({ railway: "Croix-Rousse", road: "Place de la Croix-Rousse" }),
    boundingbox: ["45.7744525", "45.7745525", "4.8318208", "4.8319208"],
  },
];

const BAKERIES = [
  {
    osm_type: "node",
    osm_id: 4226401593,
    lat: "45.7689349",
    lon: "4.8322704",
    category: "shop",
    type: "bakery",
    place_rank: 30,
    addresstype: "shop",
    name: "Maison Jacquard",
    display_name: "Maison Jacquard, Place des Capucins, Lyon, France",
    address: _address({ shop: "Maison Jacquard", road: "Place des Capucins", postcode: "69001" }),
    extratags: {
      website: "http://www.maison-jacquard.fr/",
      description: "Pains et patisseries à partir de farine bio",
      opening_hours: "Tu-Sa 07:00-20:30; Su 07:00-18:00",
    },
    boundingbox: ["45.7688849", "45.7689849", "4.8322204", "4.8323204"],
  },
  {
    osm_type: "node",
    osm_id: 8653047530,
    lat: "45.7753548",
    lon: "4.8319318",
    category: "shop",
    type: "bakery",
    place_rank: 30,
    addresstype: "shop",
    name: "Augustin",
    display_name: "Augustin, Place de la Croix-Rousse, Lyon, France",
    address: _address({ shop: "Augustin", road: "Place de la Croix-Rousse" }),
    extratags: { opening_hours: "07:00-20:00" },
    boundingbox: ["45.7753048", "45.7754048", "4.8318818", "4.8319818"],
  },
  {
    osm_type: "node",
    osm_id: 1297291898,
    lat: "45.7747341",
    lon: "4.8292948",
    category: "shop",
    type: "bakery",
    place_rank: 30,
    addresstype: "shop",
    name: "Laurette & Marinette",
    display_name: "Laurette & Marinette, Rue Saint-François d'Assise, Lyon, France",
    address: _address({ shop: "Laurette & Marinette", road: "Rue Saint-François d'Assise", house_number: "12", postcode: "69001" }),
    extratags: { phone: "+33 4 78 30 48 55", opening_hours: "Mo-Sa 07:30-19:30" },
    boundingbox: ["45.7746841", "45.7747841", "4.8292448", "4.8293448"],
  },
  {
    osm_type: "way",
    osm_id: 101330278,
    lat: "45.7794071",
    lon: "4.8263784",
    category: "shop",
    type: "bakery",
    place_rank: 30,
    addresstype: "shop",
    name: "Pain Levé",
    display_name: "Pain Levé, Boulevard des Canuts, Lyon, France",
    address: _address({ shop: "Pain Levé", road: "Boulevard des Canuts", postcode: "69300" }),
    extratags: { opening_hours: "Su-Fr 06:30-19:30" },
    boundingbox: ["45.7793720", "45.7794410", "4.8262807", "4.8264760"],
  },
];

const LYON = [
  {
    osm_type: "relation",
    osm_id: 120965,
    lat: "45.7578137",
    lon: "4.8320114",
    category: "boundary",
    type: "administrative",
    place_rank: 16,
    addresstype: "city",
    name: "Lyon",
    display_name: "Lyon, Métropole de Lyon, Rhône, France",
    address: _address({ city: "Lyon" }),
    extratags: {},
    boundingbox: ["45.7073666", "45.8082628", "4.7718134", "4.8983774"],
  },
];

const PHOTON = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {
        osm_type: "W",
        osm_id: 5013364,
        osm_key: "man_made",
        osm_value: "tower",
        type: "house",
        name: "Tour Eiffel",
        housenumber: "5",
        street: "Avenue Anatole France",
        city: "Paris",
        country: "France",
        countrycode: "FR",
        extent: [2.2933084, 48.8590465, 2.2956897, 48.8572399],
      },
      geometry: { type: "Point", coordinates: [2.2944990543196795, 48.858260200000004] },
    },
    { type: "Feature", properties: { osm_type: "N", osm_id: "x" }, geometry: { type: "Point", coordinates: [0, 0] } },
  ],
};

const nominatim = (extra = []) =>
  fakeFetch([
    [/[?&]q=croix-rousse%2C\+lyon&.*limit=1(&|$)/, REF],
    [/[?&]q=bakeries&.*bounded=1/, BAKERIES],
    [/[?&]q=lyon&/, LYON],
    ...extra,
  ]);

const ownServer = (extra = {}) => tab.configure({ geocoderUrl: "https://nominatim.example.org/", geocoderIntervalMs: "0", ...extra });

const render = async (query, { fetch = nominatim(), locale = "en-GB", nojs = false } = {}) => {
  const out = await slot.execute(query, { ...fakeContext({ fetch, locale }), ...(nojs ? { nojs: true } : {}) });
  return { html: resolveTemplates(out.html, bank), raw: out.html, fetch };
};

beforeEach(() => {
  resetThrottle();
  ownServer();
  slot.init(fakePluginContext({ fetch: nominatim() }));
  setSystemTime(FRIDAY_10_PARIS);
});

afterEach(() => {
  setSystemTime();
});

afterAll(() => {
  resetConfig();
  resetThrottle();
});

describe("trankil-maps query parsing", () => {
  test.each([
    ["bakeries near croix-rousse, lyon", { what: "bakeries", near: "croix-rousse, lyon", nearMe: false }],
    ["Bakeries NEAR Croix-Rousse", { what: "Bakeries", near: "Croix-Rousse", nearMe: false }],
    ["boulangeries près de la Croix-Rousse", { what: "boulangeries", near: "la Croix-Rousse", nearMe: false }],
    ["cafés à côté de  Bellecour", { what: "cafés", near: "Bellecour", nearMe: false }],
    ["pharmacy close to Gare Part-Dieu", { what: "pharmacy", near: "Gare Part-Dieu", nearMe: false }],
    ["tour eiffel", { what: "tour eiffel", near: "", nearMe: false }],
    ["Near East Museum", { what: "Near East Museum", near: "", nearMe: false }],
    ["pharmacy near me", { what: "pharmacy", near: "", nearMe: true }],
    ["bakery nearby", { what: "bakery", near: "", nearMe: true }],
    ["boulangerie autour de moi", { what: "boulangerie", near: "", nearMe: true }],
    ["pizza près de chez moi", { what: "pizza", near: "", nearMe: true }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toMatchObject(expected);
  });

  test.each(["", " ", "a", "!osm lyon", "x".repeat(201)])("ignores %p", (query) => {
    expect(parseQuery(query)).toBe(null);
    expect(slot.trigger(query)).toBe(false);
  });

  test("control characters are stripped", () => {
    expect(parseQuery("bakeries\u0000 near\nlyon")).toMatchObject({ what: "bakeries", near: "lyon" });
  });
});

describe("trankil-maps registration", () => {
  test("the slot only runs on the Maps tab, in both the JS and the no-JS paths", () => {
    slot.init(fakePluginContext({ pluginId: "trankil-maps" }));
    expect(slot.searchTypes).toEqual(["tab:trankil-maps-tab", "trankil-maps-tab"]);
    tab.id = "arkmind-trankil-trankil-maps-tab";
    expect(slot.searchTypes).toEqual(["tab:arkmind-trankil-trankil-maps-tab", "arkmind-trankil-trankil-maps-tab"]);
    delete tab.id;
  });

  test("settings live on the tab and avoid degoog's reserved keys", () => {
    const keys = tab.settingsSchema.map((f) => f.key);
    expect(keys).toContain("tileUrl");
    expect(keys).toContain("geocoderUrl");
    expect(tab.settingsSchema.find((f) => f.key === "tileKey")).toMatchObject({ type: "password", secret: true });
    expect(slot.settingsSchema).toBeUndefined();
  });

  test("the public servers are never asked more than once per second", () => {
    tab.configure({ geocoderIntervalMs: "0" });
    expect(geocoderInterval()).toBe(1000);
    tab.configure({ geocoder: "photon", geocoderIntervalMs: "200" });
    expect(geocoderInterval()).toBe(1000);
    ownServer({ geocoderIntervalMs: "250" });
    expect(geocoderInterval()).toBe(250);
  });
});

describe("trankil-maps slot rendering", () => {
  test("geocodes the reference place, then searches around it", async () => {
    const { fetch } = await render("bakeries near croix-rousse, lyon");
    expect(fetch.calls).toHaveLength(2);
    const [ref, near] = fetch.calls.map((c) => new URL(c.url));
    expect(ref.origin + ref.pathname).toBe("https://nominatim.example.org/search");
    expect(ref.searchParams.get("q")).toBe("croix-rousse, lyon");
    expect(ref.searchParams.get("limit")).toBe("1");
    expect(near.searchParams.get("q")).toBe("bakeries");
    expect(near.searchParams.get("bounded")).toBe("1");
    expect(near.searchParams.get("extratags")).toBe("1");
    expect(near.searchParams.get("accept-language")).toBe(null);
    const [west, north, east, south] = near.searchParams.get("viewbox").split(",").map(Number);
    expect(west).toBeLessThan(4.8318708);
    expect(east).toBeGreaterThan(4.8318708);
    expect(south).toBeLessThan(45.7745025);
    expect(north).toBeGreaterThan(45.7745025);
    for (const call of fetch.calls) expect(call.init.headers["User-Agent"]).toMatch(UA);
  });

  test("renders the board: title, list sorted by distance, status, pins and details", async () => {
    const { html } = await render("bakeries near croix-rousse, lyon");
    expect(html).toContain('data-tk="maps"');
    expect(html).toContain('data-mode="live"');
    expect(html).toContain('<h2 class="tk-h">Bakeries near Croix-Rousse</h2>');
    const names = [...html.matchAll(/<span class="tk-map-name">([^<]+)<\/span>/g)].map((m) => m[1]);
    expect(names).toEqual(["Augustin", "Laurette &amp; Marinette", "Maison Jacquard", "Pain Levé"]);
    expect(html).toContain('<span class="tk-map-meta">Bakery · 100 m</span>');
    expect(html).toContain('<span class="tk-map-status" data-state="open">Open · closes 20:00</span>');
    expect(html).toContain("Open · closes 19:30");
    expect(html.match(/class="tk-map-pin[ "]/g)).toHaveLength(4);
    expect(html).toContain('class="tk-map-ref"');
    expect(html).toContain('aria-label="Croix-Rousse"');
    expect(html).toContain('data-q="bakeries"');
    expect(html).toContain('data-ref="45.774502,4.831871"');
    expect(html).toContain('data-filter="open"');
    expect(html).toContain('data-filter="walk"');
    expect(html).toContain('data-walk="2"');
    expect(html).toContain("Within 10 min walk");
    expect(html).toContain("≈ 2 min</b>walk");
    expect(html).toContain("12 Rue Saint-François d&#39;Assise");
    expect(html).toContain('href="tel:+33478304855"');
    expect(html).toContain('href="http://www.maison-jacquard.fr/"');
    expect(html).toContain("Pains et patisseries à partir de farine bio");
    expect(html).toContain('<button type="button" class="tk-btn tk-map-go" data-app-act="dir-to" data-i="0">Directions</button>');
    expect(html).toContain('data-osm="node/8653047530"');
    expect(html).toContain('data-osm="way/101330278"');
    expect(html).toContain("© OpenStreetMap contributors");
    expect(html).toContain("OpenStreetMap · Nominatim");
    expect(html).toMatch(/href="https:\/\/www\.openstreetmap\.org\/edit#map=\d+\/[\d.-]+\/[\d.-]+" target="_blank" rel="noopener noreferrer" data-osm-link>Edit on OpenStreetMap<\/a>/);
    expect(html).not.toMatch(/Open in OpenStreetMap|Open in OSM|openstreetmap\.org\/(node|way|relation|directions)/);
    expect(html).toContain('class="tk-map-area" hidden>Search this area</button>');
    expect(html.match(/class="tk-map-detail" data-i="\d+" hidden/g)).toHaveLength(3);
    expect(html).not.toContain("{{ t:");
  });

  test("the live map loads no tiles itself and never points the browser at another host", async () => {
    const { html } = await render("bakeries near croix-rousse, lyon");
    expect(html).not.toContain("<img");
    expect(html).not.toMatch(/\b(src|srcset)="https?:/);
    expect(html).not.toMatch(/url\(/);
    expect(html).not.toContain("tile.openstreetmap.org");
  });

  test("closed places say when they open, in the place's own time zone", async () => {
    setSystemTime(MONDAY_10_PARIS);
    const { html } = await render("bakeries near croix-rousse, lyon");
    expect(html).toContain('<span class="tk-map-status" data-state="closed">Closed · opens 7:00</span>');
    expect(html).toContain('data-i="2" data-open="0"');
  });

  test("speaks French", async () => {
    const { raw } = await render("boulangeries près de croix-rousse, lyon", {
      fetch: fakeFetch([
        [/[?&]q=croix-rousse%2C\+lyon&/, REF],
        [/[?&]q=boulangeries&/, BAKERIES],
      ]),
      locale: "fr-FR",
    });
    const html = resolveTemplates(raw, fr).replace(/[\u00a0\u202f]/g, " ");
    expect(html).toContain("Boulangeries près de Croix-Rousse");
    expect(html).toContain("Boulangerie · 100 m");
    expect(html).toContain("Ouvert · ferme à 20:00");
    expect(html).toContain("Itinéraire");
    expect(html).toContain("data-osm-link>Modifier sur OpenStreetMap</a>");
    expect(html).not.toContain("Ouvrir dans OpenStreetMap");
  });

  test("a single area result frames the whole area and lists no distances", async () => {
    const { html, fetch } = await render("lyon");
    expect(fetch.calls).toHaveLength(1);
    expect(html).toContain('<h2 class="tk-h">Lyon</h2>');
    expect(html).toContain('<span class="tk-map-meta">City · France</span>');
    expect(html).toContain('data-fit="45.707367,4.771813,45.808263,4.898377"');
    expect(html).not.toContain('data-filter="walk"');
    expect(html).not.toContain("data-ref=");
    expect(html).not.toContain("tk-map-travel");
  });

  test("the no-JS page gets a static map with tiles from this instance", async () => {
    const { html } = await render("bakeries near croix-rousse, lyon", { nojs: true });
    expect(html).toContain('data-mode="static"');
    const srcs = [...html.matchAll(/<img src="([^"]+)"/g)].map((m) => m[1]);
    expect(srcs.length).toBeGreaterThan(4);
    for (const src of srcs) expect(src).toMatch(/^\/api\/plugin\/test-plugin\/tile\?z=\d+&amp;x=\d+&amp;y=\d+$/);
    expect(html).toContain('<a class="tk-map-row tk-on" href="https://www.openstreetmap.org/node/8653047530"');
    expect(html).not.toContain("data-filter");
    expect(html).not.toContain("tk-map-zoom");
    expect(html).not.toContain("tabindex");
  });

  test("asks for a place instead of guessing where the visitor is", async () => {
    const fetch = fakeFetch([]);
    const { html } = await render("pharmacy near me", { fetch });
    expect(fetch.calls).toHaveLength(0);
    expect(html).toContain('data-mode="hint"');
    expect(html).toContain("Trankil never asks where you are");
  });

  test("results are cached and concurrent identical searches share one request", async () => {
    const fetch = nominatim();
    slot.init(fakePluginContext({ fetch }));
    await Promise.all([render("lyon", { fetch }), render("lyon", { fetch })]);
    await render("lyon", { fetch });
    expect(fetch.calls).toHaveLength(1);
  });

  test("falls back to the whole query when nothing is found around the place", async () => {
    const fetch = fakeFetch([
      [/[?&]q=croix-rousse%2C\+lyon&.*limit=1(&|$)/, REF],
      [/[?&]q=bakeries&.*bounded=1/, []],
      [/[?&]q=bakeries\+near\+croix-rousse/, BAKERIES.slice(0, 1)],
    ]);
    const { html } = await render("bakeries near croix-rousse, lyon", { fetch });
    expect(fetch.calls).toHaveLength(3);
    expect(html).toContain("Maison Jacquard");
    expect(html).toContain("620 m");
  });

  test("uses Photon when the admin picks it", async () => {
    tab.configure({ geocoder: "photon", geocoderUrl: "https://photon.example.org", geocoderIntervalMs: "0" });
    const fetch = fakeFetch([[/^https:\/\/photon\.example\.org\/api\/\?q=tour\+eiffel&limit=10$/, PHOTON]]);
    const { html } = await render("tour eiffel", { fetch });
    expect(fetch.calls).toHaveLength(1);
    expect(html).toContain('<span class="tk-map-name">Tour Eiffel</span>');
    expect(html).toContain("Tower");
    expect(html).toContain("5 Avenue Anatole France");
    expect(html).toContain('data-osm="way/5013364"');
    expect(html).toContain("OpenStreetMap · Photon");
    expect(html).not.toContain('data-filter="open"');
  });

  test("renders nothing when the place search fails or finds nothing", async () => {
    const down = fakeFetch([[/nominatim/, new Response("busy", { status: 503 })]]);
    expect((await slot.execute("lyon", fakeContext({ fetch: down }))).html).toBe("");
    const empty = fakeFetch([[/nominatim/, []]]);
    expect((await slot.execute("nowhere at all", fakeContext({ fetch: empty }))).html).toBe("");
    const broken = fakeFetch([[/nominatim/, "<html>oops</html>"]]);
    expect((await slot.execute("lyon", fakeContext({ fetch: broken }))).html).toBe("");
  });

  test("respects one request per second on the public Nominatim", async () => {
    setSystemTime();
    tab.configure({});
    const fetch = nominatim();
    const t0 = Date.now();
    await render("bakeries near croix-rousse, lyon", { fetch });
    expect(fetch.calls.map((c) => new URL(c.url).host)).toEqual(["nominatim.openstreetmap.org", "nominatim.openstreetmap.org"]);
    expect(Date.now() - t0).toBeGreaterThanOrEqual(950);
  });
});

describe("trankil-maps tab", () => {
  test("returns the places as plain results that link to OpenStreetMap", async () => {
    const { results, totalPages } = await tab.executeSearch("bakeries near croix-rousse, lyon", 1);
    expect(totalPages).toBe(1);
    expect(results.map((r) => r.title)).toEqual(["Augustin", "Laurette & Marinette", "Maison Jacquard", "Pain Levé"]);
    expect(results[0]).toEqual({
      title: "Augustin",
      url: "https://www.openstreetmap.org/node/8653047530",
      snippet: "Bakery · Place de la Croix-Rousse, Lyon · Open · closes 8:00 PM · 100 m",
      source: "OpenStreetMap",
    });
    expect(results[1].snippet).toContain("12 Rue Saint-François d'Assise");
  });

  test("has a single page, nothing for 'near me', and never throws", async () => {
    expect(await tab.executeSearch("bakeries near croix-rousse, lyon", 2)).toEqual({ results: [], totalPages: 1 });
    expect(await tab.executeSearch("pharmacy near me", 1)).toEqual({ results: [], totalPages: 1 });
    tab.init(fakePluginContext({ fetch: fakeFetch([[/nominatim/, new Response("", { status: 500 })]]) }));
    expect(await tab.executeSearch("lyon", 1)).toEqual({ results: [], totalPages: 1 });
  });
});

describe("trankil-maps /places route", () => {
  const BBOX = "4.82,45.765,4.845,45.785";

  test.each([
    [{ q: "bakeries" }],
    [{ q: "b", bbox: BBOX }],
    [{ q: "x".repeat(201), bbox: BBOX }],
    [{ q: "bakeries", bbox: "4.82,45.765,4.845" }],
    [{ q: "bakeries", bbox: "4.845,45.765,4.82,45.785" }],
    [{ q: "bakeries", bbox: "4,45,5,46" }],
    [{ q: "bakeries", bbox: "4.82,45.765,4.845,95" }],
    [{ q: "bakeries", bbox: BBOX, ref: "45.77,abc" }],
    [{ q: "bakeries", bbox: BBOX, ref: "123,4" }],
  ])("refuses %p", async (query) => {
    const fetch = fakeFetch([]);
    slot.init(fakePluginContext({ fetch }));
    const { status, body } = await callRoute(routes, "get", "/places", query);
    expect(status).toBe(400);
    expect(body).toEqual({ ok: false, error: "bad-request" });
    expect(fetch.calls).toHaveLength(0);
  });

  test("searches the visible area and returns rendered rows, pins and details", async () => {
    const fetch = fakeFetch([[/[?&]q=bakeries&.*bounded=1/, BAKERIES]]);
    slot.init(fakePluginContext({ fetch }));
    const { status, body } = await callRoute(routes, "get", "/places", { q: "bakeries", bbox: BBOX, ref: "45.7745025,4.8318708", lang: "fr" });
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.count).toBe(4);
    expect(new URL(fetch.calls[0].url).searchParams.get("viewbox")).toBe("4.82000,45.78500,4.84500,45.76500");
    expect(body.rows).toContain('<button type="button" class="tk-map-row tk-on" data-i="0" aria-pressed="true">');
    expect(body.rows).toContain("Augustin");
    expect(body.rows.replace(/[\u00a0\u202f]/g, " ")).toContain("Boulangerie · 100 m");
    expect(body.pins).toContain('data-lat="45.775355" data-lon="4.831932"');
    expect(body.details).toContain("Itinéraire");
    expect(body.rows + body.pins + body.details).not.toContain("{{ t:");
  });

  test("reports an empty area and upstream failures", async () => {
    slot.init(fakePluginContext({ fetch: fakeFetch([[/nominatim/, []]]) }));
    const empty = await callRoute(routes, "get", "/places", { q: "bakeries", bbox: BBOX });
    expect(empty.body.count).toBe(0);
    expect(empty.body.rows).toContain("tk-map-empty");
    slot.init(fakePluginContext({ fetch: fakeFetch([[/nominatim/, new Response("", { status: 502 })]]) }));
    const down = await callRoute(routes, "get", "/places", { q: "cafes", bbox: BBOX });
    expect(down.status).toBe(502);
  });

  test("is rate limited by degoog", () => {
    expect(routes.find((r) => r.path === "/places").rateLimit).toBe(true);
  });
});

describe("trankil-maps /has route (whether to show the Maps tab)", () => {
  const has = async (q, fetch = nominatim([[/[?&]q=/, []]])) => {
    slot.init(fakePluginContext({ fetch }));
    const { status, body } = await callRoute(routes, "get", "/has", q === undefined ? {} : { q });
    return { status, body, fetch };
  };

  test.each([[undefined], [""], ["   "], ["x".repeat(1001)]])("refuses %p", async (q) => {
    const { status, body, fetch } = await has(q);
    expect(status).toBe(400);
    expect(body).toEqual({ ok: false, error: "bad-request" });
    expect(fetch.calls).toHaveLength(0);
  });

  test("a search that finds a place shows the tab", async () => {
    const { status, body, fetch } = await has("lyon");
    expect(status).toBe(200);
    expect(body).toEqual({ ok: true, has: true });
    expect(fetch.calls).toHaveLength(1);
  });

  test("a search that finds nothing hides it", async () => {
    const { body, fetch } = await has("test of a place that does not exists");
    expect(body).toEqual({ ok: true, has: false });
    expect(fetch.calls).toHaveLength(1);
  });

  test("a route or a kind of place near somewhere counts", async () => {
    expect((await has("bakeries near croix-rousse, lyon", nominatim())).body.has).toBe(true);
    expect((await has("bakeries near nowhere-at-all", nominatim([[/[?&]q=/, []]]))).body.has).toBe(false);
  });

  test("'near me' and a bare kind of place need no request: the Maps tab always has a map for them", async () => {
    for (const q of ["pharmacy near me", "boulangerie autour de moi", "restaurant", "boulangeries"]) {
      const { body, fetch } = await has(q);
      expect([q, body]).toEqual([q, { ok: true, has: true }]);
      expect(fetch.calls).toHaveLength(0);
    }
  });

  test("what the Maps tab can't search hides it without a request", async () => {
    for (const q of ["a", "!osm lyon", "x".repeat(300)]) {
      const { body, fetch } = await has(q);
      expect([q, body]).toEqual([q, { ok: true, has: false }]);
      expect(fetch.calls).toHaveLength(0);
    }
  });

  test("the answer is cached with the places, so the Maps tab doesn't ask again", async () => {
    const { fetch } = await has("lyon", nominatim());
    expect(fetch.calls).toHaveLength(1);
    const { results } = await tab.executeSearch("lyon", 1);
    expect(results.map((r) => r.title)).toEqual(["Lyon"]);
    expect(fetch.calls).toHaveLength(1);
  });

  test("reports upstream failures, so the browser keeps the tab", async () => {
    const { status, body } = await has("lyon", fakeFetch([[/nominatim/, new Response("", { status: 500 })]]));
    expect(status).toBe(502);
    expect(body).toEqual({ ok: false, error: "upstream" });
  });

  test("turned off, it always shows the tab and asks nobody", async () => {
    ownServer({ hideEmptyTab: "false" });
    const { body, fetch } = await has("test of a place that does not exists");
    expect(body).toEqual({ ok: true, has: true, always: true });
    expect(fetch.calls).toHaveLength(0);
  });

  test("is a setting, on by default, and rate limited by degoog", () => {
    expect(tab.settingsSchema.find((f) => f.key === "hideEmptyTab")).toMatchObject({ type: "toggle", default: "true" });
    expect(routes.find((r) => r.path === "/has").rateLimit).toBe(true);
  });
});

const PARIS = [
  {
    osm_type: "relation",
    osm_id: 71525,
    lat: "48.8588897",
    lon: "2.3200410",
    category: "boundary",
    type: "administrative",
    place_rank: 12,
    addresstype: "city",
    name: "Paris",
    display_name: "Paris, Île-de-France, France métropolitaine, France",
    address: { city: "Paris", country: "France", country_code: "fr" },
    extratags: {},
    boundingbox: ["48.8155755", "48.9021560", "2.2241220", "2.4697602"],
  },
];

const GARE_DE_LYON = [
  {
    osm_type: "way",
    osm_id: 79233411,
    lat: "48.8443038",
    lon: "2.3743773",
    category: "railway",
    type: "station",
    place_rank: 30,
    addresstype: "railway",
    name: "Gare de Lyon",
    display_name: "Gare de Lyon, Rue de Bercy, Paris, France",
    address: { railway: "Gare de Lyon", road: "Rue de Bercy", city: "Paris", country: "France", country_code: "fr" },
    extratags: {},
    boundingbox: ["48.8426", "48.8460", "2.3720", "2.3770"],
  },
];

const _spaces = (html) => html.replace(/[\u00a0\u202f]/g, " ");

describe("trankil-maps French queries", () => {
  test.each([
    ["carte de bordeaux", { what: "bordeaux", near: "", route: false }],
    ["Carte de Bordeaux", { what: "Bordeaux" }],
    ["carte bordeaux", { what: "bordeaux" }],
    ["bordeaux carte", { what: "bordeaux" }],
    ["carte du japon", { what: "japon" }],
    ["plan de lyon", { what: "lyon" }],
    ["où se trouve la tour eiffel", { what: "tour eiffel" }],
    ["ou se trouve la tour eiffel", { what: "tour eiffel" }],
    ["OÙ SE TROUVE LA TOUR EIFFEL", { what: "TOUR EIFFEL" }],
    ["où est le louvre ?", { what: "louvre" }],
    ["c’est où la gare part-dieu", { what: "gare part-dieu" }],
    ["la gare part-dieu c'est où", { what: "gare part-dieu" }],
    ["adresse de la mairie de lyon", { what: "mairie de lyon" }],
    ["boulangerie à lyon", { what: "boulangerie", near: "lyon", nearMe: false }],
    ["boulangerie a lyon", { what: "boulangerie", near: "lyon" }],
    ["Restaurant À Lyon", { what: "Restaurant", near: "Lyon" }],
    ["une pharmacie à Lyon", { what: "pharmacie", near: "Lyon" }],
    ["pharmacie de garde à lyon", { what: "pharmacie de garde", near: "lyon" }],
    ["bar à vin à lyon", { what: "bar à vin", near: "lyon" }],
    ["hôtel en bretagne", { what: "hôtel", near: "bretagne" }],
    ["pharmacie près de la gare", { what: "pharmacie", near: "la gare" }],
    ["pharmacie pres d’Annecy", { what: "pharmacie", near: "Annecy" }],
    ["boulangerie en face de la mairie", { what: "boulangerie", near: "la mairie" }],
    ["la boulangerie la plus proche de la gare", { what: "boulangerie", near: "la gare" }],
    ["pharmacie la plus proche", { what: "pharmacie", nearMe: true }],
    ["boulangerie près d'ici", { what: "boulangerie", nearMe: true }],
    ["pharmacie a proximite", { what: "pharmacie", nearMe: true }],
    ["boulangerie", { what: "boulangerie" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toMatchObject({ lang: "fr", ...expected });
    expect(slot.trigger(query)).toBe(true);
  });

  test.each([
    ["itinéraire paris lyon", { from: "paris", what: "lyon" }],
    ["itineraire de paris a lyon", { from: "paris", what: "lyon" }],
    ["Itinéraire de Paris à Lyon", { from: "Paris", what: "Lyon" }],
    ["l’itinéraire de paris à lyon", { from: "paris", what: "lyon" }],
    ["trajet paris lyon", { from: "paris", what: "lyon" }],
    ["aller de paris à lyon", { from: "paris", what: "lyon" }],
    ["de paris à lyon", { from: "paris", what: "lyon" }],
    ["comment aller à lyon depuis paris", { from: "paris", what: "lyon" }],
    ["itinéraire paris le mans", { from: "paris", what: "le mans" }],
    ["itinéraire le mans paris", { from: "le mans", what: "paris" }],
    ["itinéraire paris saint-étienne", { from: "paris", what: "saint-étienne" }],
    ["itinéraire de pont à mousson à nancy", { from: "pont à mousson", what: "nancy" }],
    ["itinéraire du louvre à la tour eiffel", { from: "louvre", what: "tour eiffel" }],
    ["comment aller à la gare de lyon", { from: "", what: "gare de lyon" }],
    ["comment aller a la gare de lyon", { from: "", what: "gare de lyon" }],
    ["comment aller au louvre", { from: "", what: "louvre" }],
    ["comment se rendre à l’aéroport de nice", { from: "", what: "aéroport de nice" }],
    ["comment aller à la rochelle", { from: "", what: "la rochelle" }],
    ["itinéraire depuis ici jusqu'à la tour eiffel", { from: "", what: "tour eiffel" }],
    ["itinéraire tour eiffel", { from: "", what: "tour eiffel" }],
    ["itinéraire pont à mousson", { from: "", what: "pont à mousson" }],
    ["itinéraire lyon grenoble à vélo", { from: "lyon", what: "grenoble", mode: "bike" }],
    ["itineraire paris lyon en voiture", { from: "paris", what: "lyon", mode: "car" }],
    ["comment aller de la gare part-dieu à la croix-rousse à pied", { from: "gare part-dieu", what: "la croix-rousse", mode: "foot" }],
  ])("route %s", (query, expected) => {
    expect(parseQuery(query)).toMatchObject({ lang: "fr", route: true, near: "", nearMe: false, ...expected });
  });

  test.each([
    ["route from paris to lyon", { route: true, from: "paris", what: "lyon" }],
    ["directions to the louvre from gare du nord", { route: true, from: "gare du nord", what: "the louvre" }],
    ["paris → lyon", { route: true, from: "paris", what: "lyon" }],
    ["paris -> lyon", { route: true, from: "paris", what: "lyon" }],
    ["map of bordeaux", { what: "bordeaux", route: false }],
    ["where is the eiffel tower", { what: "the eiffel tower" }],
    ["restaurants in lyon", { what: "restaurants", near: "lyon" }],
    ["pont du gard", { what: "pont du gard", near: "", route: false }],
    ["lyon", { what: "lyon" }],
    ["restaurant", { what: "restaurant" }],
  ])("%s keeps the page language", (query, expected) => {
    expect(parseQuery(query)).toMatchObject({ lang: "", ...expected });
  });

  test.each([
    ["pont à mousson", "pont à mousson"],
    ["tour de france", "tour de france"],
    ["café au lait", "café au lait"],
    ["pizza aux champignons", "pizza aux champignons"],
    ["restaurant à emporter", "restaurant à emporter"],
    ["bar sur le toit", "bar sur le toit"],
    ["aller retour paris lyon", "aller retour paris lyon"],
    ["Saint-Didier-au-Mont-d'Or", "Saint-Didier-au-Mont-d'Or"],
    ["la rochelle", "la rochelle"],
    ["le mans", "le mans"],
    ["la tour eiffel", "tour eiffel"],
  ])("%s is one place, not a route or a search around another place", (query, what) => {
    expect(parseQuery(query)).toMatchObject({ what, near: "", nearMe: false, route: false, from: "" });
  });
});

describe("trankil-maps answers French searches in French on an English page", () => {
  let saved;

  beforeEach(() => {
    saved = { slot: slot.t, tab: tab.t };
    slot.t = makeLocaleTranslate({ en: bank, fr });
    tab.t = slot.t;
  });

  afterEach(() => {
    slot.t = saved.slot;
    tab.t = saved.tab;
  });

  const frenchNear = () =>
    fakeFetch([
      [/[?&]q=croix-rousse%2C\+lyon&.*limit=1&accept-language=fr(&|$)/, REF],
      [/[?&]q=boulangeries&.*accept-language=fr&.*bounded=1/, BAKERIES],
    ]);

  test("a search around a place: French labels, French names asked from Nominatim, 24-hour times", async () => {
    const fetch = frenchNear();
    const out = await slot.execute("boulangeries à croix-rousse, lyon", fakeContext({ fetch, locale: "en-US" }));
    expect(fetch.calls).toHaveLength(2);
    for (const call of fetch.calls) expect(new URL(call.url).searchParams.get("accept-language")).toBe("fr");
    const html = _spaces(resolveTemplates(out.html, bank));
    expect(html).toContain('<h2 class="tk-h">Boulangeries près de Croix-Rousse</h2>');
    expect(html).toContain('<span class="tk-map-meta">Boulangerie · 100 m</span>');
    expect(html).toContain("Ouvert · ferme à 20:00");
    expect(html).not.toContain(" PM");
    expect(html).toContain("Ouvert maintenant");
    expect(html).toContain("À moins de 10 min à pied");
    expect(html).toContain("≈ 2 min</b>à pied");
    expect(html).toContain(">Itinéraire</button>");
    expect(html).toContain("data-osm-link>Modifier sur OpenStreetMap</a>");
    expect(html).toContain("Chercher dans cette zone");
    expect(html).toContain('data-lang="fr-FR"');
    expect(html).toContain('data-geo="fr"');
    expect(html).not.toMatch(/Open now|Bakery|Directions|Search this area/);
  });

  test("a route: origin and destination on the map, distance with a decimal comma, walking directions", async () => {
    const fetch = fakeFetch([
      [/[?&]q=croix-rousse%2C\+lyon&.*limit=1&accept-language=fr$/, REF],
      [/[?&]q=lyon&.*limit=1&accept-language=fr$/, LYON],
    ]);
    const out = await slot.execute("itinéraire de croix-rousse, lyon à lyon", fakeContext({ fetch, locale: "en-US" }));
    expect(fetch.calls.map((c) => new URL(c.url).searchParams.get("q"))).toEqual(["croix-rousse, lyon", "lyon"]);
    const html = _spaces(resolveTemplates(out.html, bank));
    expect(html).toContain('<h2 class="tk-h">Itinéraire Croix-Rousse → Lyon</h2>');
    expect(html).toContain('<span class="tk-map-meta">Ville · 1,9 km</span>');
    expect(html).toContain("≈ 30 min</b>à pied");
    expect(html).toContain('class="tk-map-ref"');
    expect(html).toContain('data-route-to="45.757814,4.832011" data-route-to-name="Lyon"');
    expect(html).toContain('data-route-from="45.774502,4.831871" data-route-from-name="Croix-Rousse" data-route-mode="foot"');
    expect(html).toMatch(/href="https:\/\/www\.openstreetmap\.org\/edit#map=[^"]+" target="_blank" rel="noopener noreferrer" data-osm-link>Modifier sur OpenStreetMap/);
    expect(html).not.toContain("openstreetmap.org/directions");
    const [south, west, north, east] = html.match(/data-fit="([^"]+)"/)[1].split(",").map(Number);
    expect(north).toBeGreaterThanOrEqual(45.7745);
    expect(south).toBeLessThanOrEqual(45.7578);
    expect(west).toBeLessThan(4.8318);
    expect(east).toBeGreaterThan(4.832);
    expect(html).not.toContain("data-q=");
    expect(html).not.toContain("data-filter");
  });

  test("a long route asks OSM for driving directions and shows no walking time", async () => {
    const fetch = fakeFetch([
      [/[?&]q=paris&.*limit=1&accept-language=fr$/, PARIS],
      [/[?&]q=lyon&.*limit=1&accept-language=fr$/, LYON],
    ]);
    const out = await slot.execute("itinéraire paris lyon", fakeContext({ fetch, locale: "en-US" }));
    const html = _spaces(resolveTemplates(out.html, bank));
    expect(html).toContain('<h2 class="tk-h">Itinéraire Paris → Lyon</h2>');
    expect(html).toContain('<span class="tk-map-meta">Ville · 393 km</span>');
    expect(html).toContain('data-route-to="45.757814,4.832011"');
    expect(html).toContain('data-route-from="48.858890,2.320041" data-route-from-name="Paris" data-route-mode="car"');
    expect(html).not.toContain("tk-map-travel");
  });

  test("a mode in the query picks the OSM engine", async () => {
    const fetch = fakeFetch([
      [/[?&]q=paris&.*limit=1/, PARIS],
      [/[?&]q=lyon&.*limit=1/, LYON],
    ]);
    const out = await slot.execute("itinéraire paris lyon à vélo", fakeContext({ fetch, locale: "en-US" }));
    expect(out.html).toContain('data-route-from="48.858890,2.320041"');
    expect(out.html).toContain('data-route-mode="bike"');
  });

  test("a destination alone gets directions from wherever the visitor is", async () => {
    const fetch = fakeFetch([[/[?&]q=gare\+de\+lyon&.*limit=1&accept-language=fr$/, GARE_DE_LYON]]);
    const out = await slot.execute("comment aller à la gare de lyon", fakeContext({ fetch, locale: "en-US" }));
    expect(fetch.calls).toHaveLength(1);
    const html = _spaces(resolveTemplates(out.html, bank));
    expect(html).toContain('<h2 class="tk-h">Itinéraire vers Gare de Lyon</h2>');
    expect(html).toContain('<span class="tk-map-meta">Gare</span>');
    expect(html).toContain('data-route-to="48.844304,2.374377"');
    expect(html).not.toContain("data-route-from");
    expect(html).not.toContain("data-route-mode");
    expect(html).not.toContain("data-ref=");
  });

  test("map wording is dropped before the place search", async () => {
    const fetch = fakeFetch([[/[?&]q=lyon&.*limit=10&accept-language=fr$/, LYON]]);
    const out = await slot.execute("carte de lyon", fakeContext({ fetch, locale: "en-US" }));
    const html = _spaces(resolveTemplates(out.html, bank));
    expect(html).toContain('<h2 class="tk-h">Lyon</h2>');
    expect(html).toContain('<span class="tk-map-meta">Ville · France</span>');
  });

  test("a search with no particular language keeps the page's language", async () => {
    const fetch = fakeFetch([[/[?&]q=lyon&/, LYON]]);
    const out = await slot.execute("lyon", fakeContext({ fetch, locale: "en-US" }));
    expect(new URL(fetch.calls[0].url).searchParams.get("accept-language")).toBe(null);
    const html = resolveTemplates(out.html, bank);
    expect(html).toContain('<span class="tk-map-meta">City · France</span>');
    expect(html).toContain('data-lang="en-US"');
    expect(html).not.toContain("data-geo");
  });

  test("near me in French gets the French hint", async () => {
    const fetch = fakeFetch([]);
    const out = await slot.execute("pharmacie près de moi", fakeContext({ fetch, locale: "en-US" }));
    expect(fetch.calls).toHaveLength(0);
    const html = resolveTemplates(out.html, bank);
    expect(html).toContain("Trankil ne demande jamais où vous êtes");
    expect(html).toContain("OpenStreetMap");
    expect(html).not.toContain("Ouvrir dans OpenStreetMap");
  });

  test("the tab answers in French too", async () => {
    tab.init(fakePluginContext({ fetch: frenchNear() }));
    const { results } = await tab.executeSearch("boulangeries à croix-rousse, lyon", 1);
    expect(_spaces(results[0].snippet)).toBe("Boulangerie · Place de la Croix-Rousse, Lyon · Ouvert · ferme à 20:00 · 100 m");
  });

  test("the area search keeps asking for French names when the card was French", async () => {
    const fetch = fakeFetch([[/[?&]q=boulangeries&/, BAKERIES]]);
    slot.init(fakePluginContext({ fetch }));
    const bbox = "4.82,45.765,4.845,45.785";
    await callRoute(routes, "get", "/places", { q: "boulangeries", bbox, lang: "fr-FR", geo: "fr" });
    await callRoute(routes, "get", "/places", { q: "boulangeries", bbox: "4.821,45.765,4.845,45.785", lang: "en-US", geo: "xx" });
    expect(fetch.calls.map((c) => new URL(c.url).searchParams.get("accept-language"))).toEqual(["fr", null]);
  });
});

const { mapIntent } = await import("../../plugins/trankil-maps/lib/parse.js");

describe("trankil-maps full-screen tab and the map card", () => {
  const bridge = () => globalThis[Symbol.for("trankil.maps.bridge")];

  test.each([
    ["carte de lyon", "map"],
    ["plan de bordeaux", "map"],
    ["map of paris", "map"],
    ["où se trouve la tour eiffel", "map"],
    ["adresse de la mairie de lyon", "map"],
    ["lyon carte", "map"],
    ["itinéraire paris lyon", "route"],
    ["directions to lyon", "route"],
    ["de paris à lyon", "route"],
    ["comment aller à la gare de lyon", "route"],
    ["boulangerie à lyon", "near"],
    ["bakeries near croix-rousse, lyon", "near"],
    ["hotels in rome", "near"],
    ["restaurant italien à paris", "near"],
    ["pharmacie la plus proche", "near"],
    ["coffee near me", "near"],
  ])("%s is plainly about a map (%s)", (query, intent) => {
    const parsed = parseQuery(query);
    expect(parsed.intent).toBe(intent);
    expect(mapIntent(parsed)).toBe(true);
  });

  test.each(["lyon", "pont du gard", "restaurant", "die hard", "météo à lyon", "heure à tokyo", "traduire bonjour en anglais", "vivre en espagne", "jobs near me", "films avec charlie cox"])(
    "%s is not, so the card stays out (the Maps tab still searches it)",
    (query) => {
      expect(mapIntent(parseQuery(query))).toBe(false);
      expect(bridge().matches(query)).toBe(false);
    },
  );

  test("on the Maps tab the map is the full-screen view", async () => {
    const { raw } = await render("bakeries near croix-rousse, lyon");
    expect(raw).toContain('data-view="tab"');
    expect(raw).toContain("data-osm-link");
    expect(raw).not.toContain("data-maps-link");
  });

  test("the card view links to the Maps tab for the same search", async () => {
    slot.init(fakePluginContext({ fetch: nominatim(), pluginId: "trankil-maps" }));
    const html = await bridge().card("bakeries near croix-rousse, lyon", fakeContext({ fetch: nominatim(), locale: "en-GB" }));
    expect(html).toContain('data-view="card"');
    expect(html).toContain('data-mode="live"');
    const href = html.match(/href="([^"]+)" data-maps-link/)[1].replace(/&amp;/g, "&");
    const url = new URL(href, "http://degoog.local");
    expect(url.pathname).toBe("/search");
    expect(url.searchParams.get("q")).toBe("bakeries near croix-rousse, lyon");
    expect(url.searchParams.get("type")).toBe("tab:trankil-maps-tab");
    expect(html).toContain("Open in Maps");
    expect(html).not.toContain("{{ t:");
  });

  test("the card answers a French search in French on an English page", async () => {
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const fetch = nominatim([
        [/[?&]q=lyon&.*limit=1(&|$)/, LYON],
        [/[?&]q=boulangerie&/, BAKERIES],
      ]);
      const html = await bridge().card("boulangerie à lyon", fakeContext({ fetch, locale: "en-US" }));
      expect(html).toContain('data-view="card"');
      expect(html).toContain("Ouvrir dans Maps");
      expect(html).not.toContain("Open in Maps");
    } finally {
      slot.t = original;
    }
  });

  test("the card gives nothing for a search that isn't about a map, and sends nothing", async () => {
    const fetch = nominatim();
    expect(await bridge().card("lyon", fakeContext({ fetch }))).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });

  test("near me on the card is the same hint as on the tab, never a location request", async () => {
    const html = await bridge().card("pharmacie la plus proche", fakeContext({ fetch: nominatim(), locale: "fr-FR" }));
    expect(html).toContain('data-mode="hint"');
    expect(html).toContain('data-view="card"');
  });
});

describe("trankil-maps app on the Maps tab (server-rendered parts)", () => {
  const bridge = () => globalThis[Symbol.for("trankil.maps.bridge")];
  const _unesc = (s) => s.replace(/&(quot|#39|lt|gt|amp);/g, (m, c) => ({ quot: '"', "#39": "'", lt: "<", gt: ">", amp: "&" })[c]);
  const _flat = (node, prefix = "", out = {}) => {
    for (const [k, v] of Object.entries(node)) {
      const path = prefix ? `${prefix}.${k}` : k;
      if (typeof v === "string") out[path] = v;
      else _flat(v, path, out);
    }
    return out;
  };
  const appEn = _flat(bank["trankil-maps-slot"].app);
  const appFr = _flat(fr["trankil-maps-slot"].app);
  const strings = (html) => JSON.parse(_unesc(html.match(/data-i18n="([^"]+)"/)[1]));

  test("rows and pins carry the OSM id the app opens", async () => {
    const { html } = await render("bakeries near croix-rousse, lyon");
    const rows = [...html.matchAll(/<li class="tk-map-item"[^>]* data-osm="([^"]+)"/g)].map((m) => m[1]);
    const pins = [...html.matchAll(/class="tk-map-pin[^"]*"[^>]* data-osm="([^"]+)"/g)].map((m) => m[1]);
    expect(rows).toHaveLength(4);
    expect(pins.sort()).toEqual([...rows].sort());
    for (const osm of rows) expect(osm).toMatch(/^(node|way|relation)\/\d+$/);
  });

  test("the area search returns rows and pins with OSM ids and in-app directions", async () => {
    const { status, body } = await callRoute(routes, "get", "/places", { q: "bakeries", bbox: "4.82,45.765,4.845,45.785", lang: "en-GB" });
    expect(status).toBe(200);
    expect(body.rows).toContain('data-osm="node/8653047530"');
    expect(body.pins).toContain('data-osm="node/8653047530"');
    expect(body.details).toContain('data-app-act="dir-to"');
    expect(body.details).not.toContain("openstreetmap.org");
  });

  test("the live tab has the app shell: back, title, share, close, a live region, Directions and Saved", async () => {
    const { html } = await render("bakeries near croix-rousse, lyon");
    expect(html).toContain('<div class="tk-map-app" hidden>');
    expect(html).toMatch(/<button type="button" class="tk-map-tool tk-map-back" data-app-act="back" aria-label="Back" title="Back">/);
    expect(html).toContain('<h2 class="tk-map-apptitle" tabindex="-1"></h2>');
    expect(html).toMatch(/data-app-act="share" aria-label="Share" title="Share" hidden>/);
    expect(html).toMatch(/data-app-act="close" aria-label="Close" title="Close">/);
    expect(html).toContain('<div class="tk-map-appbody"></div>');
    expect(html).toContain('<p class="tk-map-live tk-sr" aria-live="polite"></p>');
    expect(html).toMatch(/data-app-act="dir">.*Directions<\/button>/);
    expect(html).toMatch(/data-app-act="saved">.*Saved<span class="tk-map-count" hidden><\/span><\/button>/);
    expect(html).toContain('data-features="transit reviews photos inview"');
    expect(html).not.toContain("data-route-");
    expect(html).not.toContain("{{ t:");
  });

  test("the app's strings travel with the widget, in the query's language", async () => {
    const { html } = await render("bakeries near croix-rousse, lyon");
    const en = strings(html);
    expect(Object.keys(en).sort()).toEqual(Object.keys(appEn).sort());
    expect(en["dir.from"]).toBe("Start");
    expect(en["review.notice"]).toContain("CC BY 4.0");
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const fetch = fakeFetch([
        [/[?&]q=croix-rousse%2C\+lyon&/, REF],
        [/[?&]q=boulangeries&/, BAKERIES],
      ]);
      const out = await slot.execute("boulangeries à croix-rousse, lyon", fakeContext({ fetch, locale: "en-US" }));
      const french = strings(out.html);
      expect(french["dir.from"]).toBe("Départ");
      expect(french["nearbyQ.pharmacies"]).toBe("pharmacie");
      expect(french["here.title"]).toBe("Qu'y a-t-il ici ?");
      expect(_spaces(out.html)).toContain("Modifier sur OpenStreetMap");
    } finally {
      slot.t = original;
    }
  });

  test("every app string has a French version with the same placeholders", () => {
    expect(Object.keys(appFr).sort()).toEqual(Object.keys(appEn).sort());
    const vars = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const [key, text] of Object.entries(appEn)) expect([key, vars(appFr[key])]).toEqual([key, vars(text)]);
  });

  test("a route search opens straight into directions from data on the widget", async () => {
    const fetch = nominatim([[/[?&]q=lyon&.*limit=1(&|$)/, LYON]]);
    const { html } = await render("directions from croix-rousse, lyon to lyon", { fetch });
    expect(html).toContain('data-route-to="45.757814,4.832011"');
    expect(html).toContain('data-route-to-name="Lyon"');
    expect(html).toMatch(/data-route-to-osm="(node|way|relation)\/\d+"/);
    expect(html).toContain('data-route-from="45.774502,4.831871"');
    expect(html).toContain('data-route-mode="foot"');
  });

  test("the card on the All tab stays a compact card: no app, no app strings, still links to the Maps tab", async () => {
    slot.init(fakePluginContext({ fetch: nominatim(), pluginId: "trankil-maps" }));
    const html = await bridge().card("bakeries near croix-rousse, lyon", fakeContext({ fetch: nominatim(), locale: "en-GB" }));
    expect(html).toContain('data-view="card"');
    expect(html).not.toContain("tk-map-app");
    expect(html).not.toContain("tk-map-headacts");
    expect(html).not.toContain("data-i18n");
    expect(html).not.toContain("data-features");
    expect(html).not.toContain("data-osm-link");
    expect(html).toContain("data-maps-link>Open in Maps</a>");
    const route = await bridge().card("itinéraire paris lyon", fakeContext({ fetch: fakeFetch([[/[?&]q=paris&/, PARIS], [/[?&]q=lyon&/, LYON]]), locale: "fr-FR" }));
    expect(route).toContain('data-view="card"');
    expect(route).not.toContain("data-route-");
  });

  test("the no-JS page has no app and keeps links that work without it", async () => {
    const { html } = await render("bakeries near croix-rousse, lyon", { nojs: true });
    expect(html).not.toContain("tk-map-app");
    expect(html).not.toContain("data-app-act");
    expect(html).not.toContain("data-i18n");
    expect(html).toContain("https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&amp;route=45.774502%2C4.831871%3B45.775355%2C4.831932");
    expect(html).toContain("data-osm-link>Edit on OpenStreetMap</a>");
  });

  test("no 'Open in OpenStreetMap' is left: only the credits and 'Edit on OpenStreetMap' point there", async () => {
    const pages = [
      (await render("bakeries near croix-rousse, lyon")).html,
      (await render("lyon")).html,
      (await render("pharmacy near me", { fetch: fakeFetch([]) })).html,
      (await render("directions from croix-rousse, lyon to lyon", { fetch: nominatim([[/[?&]q=lyon&.*limit=1(&|$)/, LYON]]) })).html,
    ];
    for (const html of pages) {
      expect(html).not.toMatch(/Open in OpenStreetMap|Open in OSM|Ouvrir dans OpenStreetMap/);
      const links = [...html.matchAll(/href="(https:\/\/www\.openstreetmap\.org[^"]*)"/g)].map((m) => m[1]);
      for (const href of links) expect(href).toMatch(/^https:\/\/www\.openstreetmap\.org\/(copyright|edit#map=)/);
    }
  });
});

describe("trankil-maps markers with category icons", () => {
  const SPOT = {
    id: "n1",
    osm: "node/1",
    osmType: "node",
    osmId: "1",
    name: "Chez <Nous>",
    lat: 45.7676,
    lon: 4.8344,
    cat: "amenity",
    type: "restaurant",
    kind: "",
    addr: "",
    city: "Lyon",
    cc: "fr",
    hours: "",
    phone: "",
    website: "",
    note: "",
    cuisine: "",
  };

  const widget = (overrides = {}) =>
    renderWidget({
      tr: makeTranslate(bank),
      t: slot.t,
      locale: "en-GB",
      parsed: parseQuery("restaurant"),
      result: { places: [SPOT], ref: null },
      bounds: { south: SPOT.lat - 0.01, west: SPOT.lon - 0.01, north: SPOT.lat + 0.01, east: SPOT.lon + 0.01 },
      provider: "Nominatim",
      attribution: "© OpenStreetMap contributors",
      tileBase: "/api/plugin/trankil-maps/tile",
      nojs: false,
      maxZoom: 19,
      view: "tab",
      ...overrides,
    });

  test("every icon key has a glyph, and the widget carries one sprite with a symbol for each", async () => {
    expect(Object.keys(GLYPHS).sort()).toEqual([...ICONS].sort());
    for (const key of ICONS) expect([key, GLYPHS[key].length > 20]).toEqual([key, true]);
    const sprite = glyphSprite();
    const ids = [...sprite.matchAll(/<symbol id="tk-ic-([a-z]+)" viewBox="0 0 24 24">/g)].map((m) => m[1]);
    expect(ids).toEqual([...ICONS]);
    expect(sprite).not.toMatch(/url\(|href="http|<script|on\w+=/i);
    const { html } = await render("bakeries near croix-rousse, lyon");
    expect(html.match(/class="tk-map-sprite"/g)).toHaveLength(1);
    expect(html.indexOf("tk-map-sprite")).toBeLessThan(html.indexOf("tk-map-canvas"));
  });

  test("result pins are small category markers with the name beside them; rows show the icon instead of a number", async () => {
    const { html } = await render("bakeries near croix-rousse, lyon");
    const pins = [...html.matchAll(/<button type="button" class="tk-map-pin[^"]*"[^>]*>/g)].map((m) => m[0]);
    expect(pins).toHaveLength(4);
    for (const pin of pins) {
      expect(pin).toContain('data-icon="bakery"');
      expect(pin).toContain('data-g="food"');
    }
    expect(html).toMatch(/<span class="tk-map-mk" aria-hidden="true"><svg class="tk-map-drop" viewBox="0 0 30 40"[^>]*><path d="[^"]+"\/><\/svg><svg class="tk-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#tk-ic-bakery"\/><\/svg><\/span><span class="tk-map-label">Augustin<\/span>/);
    expect(html).toMatch(/<span class="tk-map-ic" data-g="food" aria-hidden="true"><svg class="tk-ic"[^>]*><use href="#tk-ic-bakery"\/><\/svg><\/span><span class="tk-map-txt"><span class="tk-map-name">Augustin<\/span>/);
    expect(html).not.toContain(`class="tk-map-n"`);
    expect(html).toMatch(/<li class="tk-map-item" data-i="0"[^>]* data-icon="bakery" data-g="food">/);
  });

  test("icons come from the place, or are worked out from its class and type, never anything else", () => {
    expect(iconOf({ icon: "cafe", group: "drink" })).toEqual({ icon: "cafe", group: "drink" });
    expect(iconOf({ icon: "cafe", group: "evil" })).toEqual({ icon: "cafe", group: "generic" });
    expect(iconOf({ icon: "<script>", cat: "amenity", type: "pharmacy" })).toEqual({ icon: "pharmacy", group: "health" });
    expect(iconOf({ cat: "boundary", type: "administrative" })).toEqual({ icon: "place", group: "generic" });
    for (const g of new Set(ICONS.map((k) => iconOf({ icon: k, group: "x" }).group))) expect(GROUPS).toContain(g);
    const html = widget({ result: { places: [{ ...SPOT, icon: '"><img src=x>', group: "food" }], ref: null } });
    expect(html).toContain('data-icon="restaurant"');
    expect(html).not.toContain("<img");
  });

  test("the no-JS page keeps static markers, rows and glyphs", async () => {
    const { html } = await render("bakeries near croix-rousse, lyon", { nojs: true });
    expect(html).toContain('class="tk-map-sprite"');
    expect(html).toMatch(/<span class="tk-map-pin tk-on"[^>]* data-icon="bakery" data-g="food"[^>]* style="left:calc\(50% \+ -?\d+px\);top:calc\(50% \+ -?\d+px\)" title="Augustin">/);
    expect(html).toContain('<use href="#tk-ic-bakery"/>');
    expect(html).toContain('<span class="tk-map-ic" data-g="food" aria-hidden="true">');
    expect(html).not.toContain("data-kind");
  });

  test("the first result's kind travels with the tab, for the places in view around a place searched by name", async () => {
    expect((await render("bakeries near croix-rousse, lyon")).html).toContain('data-kind="shop:bakery"');
    expect(widget()).toContain('data-kind="amenity:restaurant"');
    expect((await render("lyon")).html).not.toContain("data-kind");
    expect(widget({ result: { places: [{ ...SPOT, cat: "amenity", type: "x y" }], ref: null } })).not.toContain("data-kind");
    expect(widget({ view: "card" })).not.toContain("data-kind");
    const route = await render("directions from croix-rousse, lyon to lyon", { fetch: nominatim([[/[?&]q=lyon&.*limit=1(&|$)/, LYON]]) });
    expect(route.html).not.toContain("data-kind");
  });

  test("the places in view are announced to the client only when the admin keeps them on", async () => {
    tab.configure({ geocoderUrl: "https://nominatim.example.org/", geocoderIntervalMs: "0", inview: "false" });
    expect((await render("bakeries near croix-rousse, lyon")).html).toContain('data-features="transit reviews photos"');
    ownServer();
    expect((await render("bakeries near croix-rousse, lyon")).html).toContain('data-features="transit reviews photos inview"');
  });

  test("a bare kind of place marks the tab so the browser can look for it where its map was left", () => {
    const html = widget({ result: { places: [SPOT], ref: null, area: { q: "restaurant", source: "instance" } } });
    expect(html).toMatch(/^<section class="tk-w" data-tk="maps"[^>]* data-area-q="restaurant" data-area-source="instance">/);
    expect(widget({ result: { places: [SPOT], ref: null, area: { q: "boulangeries", source: "none" } } })).toContain('data-area-q="boulangeries" data-area-source="none"');
    expect(widget({ result: { places: [SPOT], ref: null, area: { q: 'pizza "<b>', source: "none" } } })).toContain('data-area-q="pizza &quot;&lt;b&gt;"');
    expect(widget({ result: { places: [SPOT], ref: null, area: { q: "restaurant", source: "elsewhere" } } })).not.toContain("data-area-");
    expect(widget({ result: { places: [SPOT], ref: null, area: { q: "  ", source: "none" } } })).not.toContain("data-area-");
    expect(widget({ result: { places: [SPOT], ref: null, area: { q: "restaurant", source: "none" } }, view: "card" })).not.toContain("data-area-");
    expect(widget({ result: { places: [SPOT], ref: null, area: { q: "restaurant", source: "none" } }, parsed: parseQuery("directions to lyon") })).not.toContain("data-area-");
    expect(widget()).not.toContain("data-area-");
  });

  test("a kind-of-place search is marked so the browser leaves Search this area to the places in view", () => {
    const tabHtml = widget({ result: { places: [SPOT], ref: null, category: true } });
    expect(tabHtml).toMatch(/^<section class="tk-w" data-tk="maps"[^>]* data-cat="1"[^>]*>/);
    expect(widget({ result: { places: [SPOT], ref: null, category: true }, view: "card" })).toMatch(/^<section class="tk-w" data-tk="maps"[^>]* data-cat="1"[^>]*>/);
    expect(widget({ result: { places: [SPOT], ref: null, category: false } })).not.toContain("data-cat");
    expect(widget({ result: { places: [SPOT], ref: null, category: "yes" } })).not.toContain("data-cat");
    expect(widget({ result: { places: [SPOT], ref: null } })).not.toContain("data-cat");
    expect(widget({ result: { places: [SPOT], ref: null, category: true }, parsed: parseQuery("directions to lyon") })).not.toContain("data-cat");
  });
});
