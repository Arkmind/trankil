import { afterAll, afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { callRoute, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, memoryCache, readLocale } from "../helpers.js";
import { configure, resetConfig } from "../../plugins/trankil-maps/lib/config.js";
import { resetThrottle } from "../../plugins/trankil-maps/lib/geocode.js";
import { FALLBACK_LIMIT, FALLBACK_TTL_MS, mainTags, searchWord } from "../../plugins/trankil-maps/lib/inview/fallback.js";
import { SOFT_DEADLINE_MS, categoryOf as categoryFromRoutes, initInview, inviewRoutes, resetInview } from "../../plugins/trankil-maps/lib/inview/routes.js";
import { CELL_TTL_MS, DAILY_QUOTA, MAX_PAUSE_MS, PAUSE_MS, cellRange, overpassQuery, planRects, rectBox } from "../../plugins/trankil-maps/lib/inview/overpass.js";
import { canonical, categoryOf, filtersFor, kindFilters, parseSpec } from "../../plugins/trankil-maps/lib/inview/words.js";

const { routes, bank } = await loadPlugin("trankil-maps");
const fr = await readLocale("trankil-maps", "fr");
const t = makeLocaleTranslate({ en: bank, fr });
for (const route of inviewRoutes) route.t = t;

const UA = /^Trankil-degoog\/\d+\.\d+\.\d+ \(\+https:\/\/github\.com\/degoog-org\/degoog\)$/;
const FRIDAY_10_PARIS = new Date("2026-12-18T09:00:00Z");
const BOX = "4.83,45.76,4.84,45.77";
const NOMINATIM = "https://nominatim.example.org";
const OWN_OVERPASS = "https://overpass.example.org/api/interpreter";
const cfg = (extra = {}) => configure({ geocoderUrl: NOMINATIM, geocoderIntervalMs: "0", ...extra });
const ovp = (fetch) => fetch.calls.filter((c) => /\/interpreter\?/.test(c.url));
const geo = (fetch) => fetch.calls.filter((c) => !/\/interpreter\?/.test(c.url));
const today = () => new Date().toISOString().slice(0, 10);

let caches;
const setup = (fetch, options) => {
  resetInview();
  caches = {};
  initInview({ ...fakePluginContext({ fetch }), useCache: (ns) => (caches[ns] ??= memoryCache()) }, options);
  return fetch;
};

const call = (query) => callRoute(inviewRoutes, "get", "/inview", query);

const node = (id, lat, lon, tags) => ({ type: "node", id, lat, lon, tags });

const overpassQ = (call) => new URL(call.url).searchParams.get("data");

const ELEMENTS = [
  node(1, 45.7651, 4.8351, { name: "Pizza Uno", amenity: "restaurant", cuisine: "pizza;italian", opening_hours: "Mo-Fr 09:30-18:00" }),
  { type: "way", id: 2, center: { lat: 45.7655, lon: 4.8355 }, tags: { name: "Da Mario", amenity: "fast_food", cuisine: "pizza" } },
  node(3, 45.7652, 4.8352, { amenity: "restaurant", cuisine: "pizza" }),
  node(4, 45.775, 4.835, { name: "Outside", amenity: "restaurant", cuisine: "pizza" }),
  node(5, 45.769, 4.839, { name: "La Bella", amenity: "restaurant", cuisine: "pizza", opening_hours: "sometimes" }),
  node(1, 45.7651, 4.8351, { name: "Pizza Uno", amenity: "restaurant" }),
  { type: "relation", id: 6, center: { lat: 45.761, lon: 4.831 }, tags: { name: "Il Forno", amenity: "restaurant", "name:fr": "Le Four" } },
  { type: "area", id: 7, tags: { name: "Lyon" } },
];

beforeEach(() => {
  resetConfig();
  cfg();
  resetThrottle();
  resetInview();
});

afterEach(() => setSystemTime());

afterAll(() => {
  resetConfig();
  resetThrottle();
  resetInview();
});

describe("what a search means: categoryOf and the filter sets", () => {
  test.each([
    ["restaurant", "restaurant", "amenity=restaurant"],
    ["restaurants", "restaurant", "amenity=restaurant"],
    ["Restaurants", "restaurant", "amenity=restaurant"],
    ["un resto", "restaurant", "amenity=restaurant"],
    ["boulangerie", "bakery", "shop=bakery"],
    ["boulangeries", "bakery", "shop=bakery"],
    ["bakeries", "bakery", "shop=bakery"],
    ["pâtisseries", "pastry", "shop=bakery|chocolate|confectionery|pastry"],
    ["pharmacie de garde", "pharmacy", "amenity=pharmacy"],
    ["pharmacies", "pharmacy", "amenity=pharmacy"],
    ["drugstore", "pharmacy", "amenity=pharmacy"],
    ["hotels", "hotel", "tourism=hotel|motel"],
    ["hôtel", "hotel", "tourism=hotel|motel"],
    ["hôtel de ville", "townhall", "amenity=townhall"],
    ["mairie", "townhall", "amenity=townhall"],
    ["auberge de jeunesse", "hostel", "tourism=hostel"],
    ["chambres d’hôtes", "guest_house", "tourism=chalet|guest_house"],
    ["cafés", "cafe", "amenity=cafe"],
    ["coffee shop", "cafe", "amenity=cafe"],
    ["café restaurant", "restaurant", "amenity=restaurant"],
    ["bars", "bar", "amenity=bar|biergarten|pub"],
    ["pub", "bar", "amenity=bar|biergarten|pub"],
    ["bar à vins", "bar", "amenity=bar|biergarten|pub"],
    ["fast-food", "fast_food", "amenity=fast_food"],
    ["mcdo", "mcdonalds", "amenity=fast_food+brand~mcdonald"],
    ["glaciers", "ice_cream", "amenity=ice_cream,shop=ice_cream"],
    ["supermarché", "supermarket", "shop=convenience|greengrocer|supermarket"],
    ["grocery stores", "supermarket", "shop=convenience|greengrocer|supermarket"],
    ["station-service", "fuel", "amenity=fuel"],
    ["gas stations", "fuel", "amenity=fuel"],
    ["bornes de recharge", "charging", "amenity=charging_station"],
    ["parkings", "parking", "amenity=parking"],
    ["car park", "parking", "amenity=parking"],
    ["gare", "train", "railway=halt|station+station!=subway"],
    ["train stations", "train", "railway=halt|station+station!=subway"],
    ["métro", "metro", "railway=station+station=subway"],
    ["arrêts de bus", "bus_stop", "highway=bus_stop"],
    ["musées", "museum", "tourism=museum"],
    ["museums", "museum", "tourism=museum"],
    ["églises", "church", "amenity=place_of_worship+religion=christian"],
    ["cinéma", "cinema", "amenity=cinema"],
    ["bibliothèques", "library", "amenity=library"],
    ["parcs", "park", "leisure=garden|park"],
    ["aire de jeux", "playground", "leisure=playground"],
    ["écoles", "school", "amenity=college|school"],
    ["université", "university", "amenity=college|university"],
    ["banques", "bank", "amenity=bank|bureau_de_change"],
    ["distributeur de billets", "atm", "amenity=atm"],
    ["ATM", "atm", "amenity=atm"],
    ["bureau de poste", "post", "amenity=post_office"],
    ["commissariat", "police", "amenity=police"],
    ["toilettes publiques", "toilets", "amenity=toilets"],
    ["piscines", "swimming", "leisure=sports_centre+sport~swimming,leisure=swimming_pool|water_park"],
    ["salle de sport", "gym", "leisure=fitness_centre"],
    ["boîte de nuit", "nightclub", "amenity=nightclub"],
    ["coiffeur", "hairdresser", "shop=hairdresser"],
    ["laverie", "laundry", "shop=laundry"],
    ["librairies", "books", "shop=books"],
    ["médecin", "doctor", "amenity=doctors"],
    ["dentistes", "dentist", "amenity=dentist"],
    ["hôpital", "hospital", "amenity=hospital"],
    ["hôpitaux", "hospital", "amenity=hospital"],
    ["urgences", "hospital", "amenity=hospital"],
    ["magasins", "shop", "shop"],
  ])("%p → %s", (q, id, key) => {
    const found = categoryOf(q);
    expect(found).toMatchObject({ id, cuisine: [], key });
  });

  test.each([
    ["pizzeria", ["pizza"], "amenity=fast_food|restaurant+cuisine~pizza"],
    ["pizzerias", ["pizza"], "amenity=fast_food|restaurant+cuisine~pizza"],
    ["pizza", ["pizza"], "amenity=fast_food|restaurant+cuisine~pizza"],
    ["sushi", ["sushi"], "amenity=fast_food|restaurant+cuisine~sushi"],
    ["sushis", ["sushi"], "amenity=fast_food|restaurant+cuisine~sushi"],
    ["burgers", ["burger"], "amenity=fast_food|restaurant+cuisine~burger"],
    ["kebab", ["kebab"], "amenity=fast_food|restaurant+cuisine~kebab"],
    ["crêperie", ["crepe"], "amenity=fast_food|restaurant+cuisine~crepe"],
    ["creperies", ["crepe"], "amenity=fast_food|restaurant+cuisine~crepe"],
    ["restaurant italien", ["italian"], "amenity=restaurant+cuisine~italian"],
    ["restaurants italiens pas chers", ["italian"], "amenity=restaurant+cuisine~italian"],
    ["japonais", ["japanese"], "amenity=fast_food|restaurant+cuisine~japanese"],
    ["indian restaurant", ["indian"], "amenity=restaurant+cuisine~indian"],
    ["best thai food", ["thai"], "amenity=restaurant+cuisine~thai"],
    ["thaï", ["thai"], "amenity=fast_food|restaurant+cuisine~thai"],
    ["cuisine libanaise", ["lebanese"], "amenity=fast_food|restaurant+cuisine~lebanese"],
    ["café vegan", ["vegan"], "amenity=cafe+cuisine~vegan"],
    ["pizza burger", ["burger", "pizza"], "amenity=fast_food|restaurant+cuisine~burger|pizza"],
  ])("cuisine %p → %p", (q, cuisine, key) => {
    expect(categoryOf(q)).toMatchObject({ cuisine, key });
  });

  test("a cuisine only narrows food places", () => {
    expect(categoryOf("bar à tapas")).toMatchObject({ id: "bar", cuisine: [], key: "amenity=bar|biergarten|pub" });
    expect(categoryOf("glace italienne")).toMatchObject({ id: "ice_cream", cuisine: [] });
  });

  test.each([
    "paris", "Paris", "lyon", "chez micheline", "Chez Micheline", "tour eiffel", "la tour eiffel", "Bar-le-Duc", "Gare de Lyon",
    "musée du louvre", "parc de la tête d'or", "Pizza Hut", "burger king", "Starbucks", "Carrefour", "les halles",
    "église saint-pierre", "rue de la république", "10 rue de rivoli", "pizzeria lyon", "", " ", "a", "x".repeat(201),
  ])("a name is not a kind: %p", (q) => {
    expect(categoryOf(q)).toBeNull();
  });

  test("index.js can take categoryOf from the routes module", () => {
    expect(categoryFromRoutes).toBe(categoryOf);
  });

  test("kinds: the place's kind and its close siblings", () => {
    const food = "amenity=cafe|fast_food|food_court|restaurant";
    expect(kindFilters("amenity:restaurant")).toMatchObject({ key: food });
    expect(kindFilters("amenity:fast_food")).toMatchObject({ key: food });
    expect(kindFilters("amenity:cafe")).toMatchObject({ key: food });
    expect(kindFilters("amenity:bar")).toMatchObject({ key: "amenity=bar|biergarten|pub" });
    expect(kindFilters("amenity:pub")).toMatchObject({ key: "amenity=bar|biergarten|pub" });
    expect(kindFilters("tourism:guest_house")).toMatchObject({ key: "tourism=apartment|guest_house|hostel|hotel|motel" });
    expect(kindFilters("shop:chocolate")).toMatchObject({ key: "shop=chocolate" });
    expect(kindFilters("railway:station")).toMatchObject({ key: "railway=halt|station" });
    expect(kindFilters("highway:bus_stop")).toMatchObject({ key: "highway=bus_stop" });
    for (const kind of ["place:city", "boundary:administrative", "highway:residential", "building:yes", "amenity:bench", "shop:yes", "amenity", "amenity:", "Amenity:Restaurant", "amenity:resto rant", "amenity:\"]", ""]) {
      expect(kindFilters(kind)).toBeNull();
    }
  });

  test("q wins over kind when both map; kind when q is a name", () => {
    expect(filtersFor({ q: "pizzeria", kind: "amenity:bar" })).toMatchObject({ from: "q", key: "amenity=fast_food|restaurant+cuisine~pizza" });
    expect(filtersFor({ q: "Chez Micheline", kind: "amenity:restaurant" })).toMatchObject({ from: "kind", key: "amenity=cafe|fast_food|food_court|restaurant" });
    expect(filtersFor({ q: "Tour Eiffel", kind: "tourism:attraction" })).toMatchObject({ from: "kind", key: "tourism=attraction" });
    expect(filtersFor({ q: "Lyon", kind: "boundary:administrative" })).toBeNull();
    expect(filtersFor({})).toBeNull();
  });

  test("filter sets have one spelling", () => {
    expect(canonical("amenity=restaurant|fast_food+cuisine~pizza")).toBe("amenity=fast_food|restaurant+cuisine~pizza");
    expect(canonical("shop=b|a,amenity=x")).toBe("amenity=x,shop=a|b");
    expect(canonical("amenity=x\"]")).toBe("");
    expect(parseSpec("historic")).toEqual([[{ k: "historic", op: "has", v: [] }]]);
  });
});

describe("cells and the Overpass query", () => {
  test("a box snaps to 0.02° cells, at most 16 a side", () => {
    expect(cellRange({ west: 4.83, south: 45.76, east: 4.84, north: 45.77 })).toEqual({ x0: 241, y0: 2288, x1: 241, y1: 2288 });
    expect(cellRange({ west: 4.82, south: 45.76, east: 4.86, north: 45.8 })).toEqual({ x0: 241, y0: 2288, x1: 242, y1: 2289 });
    expect(cellRange({ west: -0.13, south: 51.5, east: -0.11, north: 51.51 })).toEqual({ x0: -7, y0: 2575, x1: -6, y1: 2575 });
    expect(cellRange({ west: 4.71, south: 45.6, east: 5.01, north: 45.9 })).not.toBeNull();
    expect(cellRange({ west: 4.7, south: 45.6, east: 5.05, north: 45.9 })).toBeNull();
    expect(rectBox({ x0: 241, y0: 2288, x1: 242, y1: 2289 })).toEqual({ west: 4.82, south: 45.76, east: 4.86, north: 45.8 });
  });

  test("missing cells are fetched in few rectangles", () => {
    const cells = (x0, y0, x1, y1, skip = () => false) => {
      const out = [];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!skip(x, y)) out.push({ x, y });
      return out;
    };
    expect(planRects(cells(0, 0, 3, 0))).toEqual([{ x0: 0, y0: 0, x1: 3, y1: 0 }]);
    expect(planRects(cells(0, 0, 5, 5, (x, y) => x >= 1 && x <= 4 && y >= 1 && y <= 4))).toEqual([{ x0: 0, y0: 0, x1: 5, y1: 5 }]);
    const ell = planRects(cells(0, 0, 7, 3, (x, y) => x < 6 && y > 0));
    expect(ell).toEqual([
      { x0: 0, y0: 0, x1: 7, y1: 0 },
      { x0: 6, y0: 1, x1: 7, y1: 3 },
    ]);
    expect(planRects([])).toEqual([]);
  });

  test("the query: every clause, named places only, centres for ways and relations", () => {
    const q = overpassQuery("leisure=sports_centre+sport~swimming,leisure=swimming_pool|water_park", { west: 4.82, south: 45.76, east: 4.84, north: 45.78 });
    expect(q).toBe(
      '[out:json][timeout:15];(nwr["leisure"="sports_centre"]["sport"~"swimming",i]["name"](45.76,4.82,45.78,4.84);nwr["leisure"~"^(swimming_pool|water_park)$"]["name"](45.76,4.82,45.78,4.84););out center tags;',
    );
    expect(overpassQuery("railway=station+station!=subway", { west: 1, south: 2, east: 3, north: 4 })).toContain('nwr["railway"="station"]["station"!="subway"]["name"](2,1,4,3);');
    expect(overpassQuery("historic", { west: 1, south: 2, east: 3, north: 4 })).toContain('nwr["historic"]["name"](2,1,4,3);');
    expect(() => overpassQuery('amenity=x"];out;', { west: 1, south: 2, east: 3, north: 4 })).toThrow();
  });
});

describe("GET /inview", () => {
  test("answers the places of the search's kind around the view, nearest first, in the query's language", async () => {
    setSystemTime(FRIDAY_10_PARIS);
    const fetch = setup(fakeFetch([[/overpass-api\.de\/api\/interpreter/, { elements: ELEMENTS }]]));
    const { status, body } = await call({ bbox: BOX, q: "pizzeria", lang: "fr" });
    expect(status).toBe(200);
    expect(body).toEqual({
      ok: true,
      places: [
        { osm: "node/1", name: "Pizza Uno", at: [45.7651, 4.8351], icon: "restaurant", group: "food", kind: "Restaurant", cuisine: ["Pizza", "Italienne"], status: { open: true, text: "Ouvert · ferme à 18:00" } },
        { osm: "way/2", name: "Da Mario", at: [45.7655, 4.8355], icon: "fastfood", group: "food", kind: "Restauration rapide", cuisine: ["Pizza"] },
        { osm: "node/5", name: "La Bella", at: [45.769, 4.839], icon: "restaurant", group: "food", kind: "Restaurant", cuisine: ["Pizza"] },
        { osm: "relation/6", name: "Le Four", at: [45.761, 4.831], icon: "restaurant", group: "food", kind: "Restaurant", cuisine: [] },
      ],
      truncated: false,
      source: "overpass",
      attribution: { text: "Overpass API · © OpenStreetMap contributors", href: "https://overpass-api.de/" },
    });
    expect(ovp(fetch).length).toBe(1);
    expect(overpassQ(ovp(fetch)[0])).toBe(
      '[out:json][timeout:15];(nwr["amenity"~"^(fast_food|restaurant)$"]["cuisine"~"pizza",i]["name"](45.76,4.82,45.78,4.84););out center tags;',
    );
    expect(ovp(fetch)[0].init.headers["User-Agent"]).toMatch(UA);
  });

  test("English by default, local names, statuses only from parseable hours", async () => {
    setSystemTime(FRIDAY_10_PARIS);
    setup(fakeFetch([[/overpass/, { elements: ELEMENTS }]]));
    const { body } = await call({ bbox: BOX, q: "pizza" });
    expect(body.places.map((p) => p.name)).toEqual(["Pizza Uno", "Da Mario", "La Bella", "Il Forno"]);
    expect(body.places[0]).toMatchObject({ kind: "Restaurant", cuisine: ["Pizza", "Italian"], status: { open: true, text: "Open · closes 6:00 PM" } });
    expect(body.places[1].kind).toBe("Fast food");
    expect("status" in body.places[2]).toBe(false);
  });

  test("the time zone comes from addr:country, else the places around, else a guess near France", async () => {
    setSystemTime(FRIDAY_10_PARIS);
    const shop = (id, tags) => node(id, 45.765, 4.835 + id / 10000, { name: `Shop ${id}`, shop: "bakery", opening_hours: "Mo-Fr 09:30-18:00", ...tags });
    setup(fakeFetch([[/overpass/, { elements: [shop(1, {}), shop(2, { "addr:country": "JP" })] }]]));
    const { body } = await call({ bbox: BOX, q: "boulangerie" });
    expect(body.places.map((p) => p.status.open)).toEqual([false, false]);
    resetInview();
    setup(fakeFetch([[/overpass/, { elements: [shop(1, {})] }]]));
    const alone = await call({ bbox: BOX, q: "boulangerie" });
    expect(alone.body.places[0].status).toEqual({ open: true, text: "Open · closes 6:00 PM" });
  });

  test("a found place's kind gives its siblings; metro stations and kinds missing from the types table get their own words", async () => {
    const fetch = setup(
      fakeFetch([
        [/railway/, { elements: [node(8, 45.765, 4.835, { name: "Charpennes", railway: "station", station: "subway" })] }],
        [/overpass/, { elements: [node(9, 45.765, 4.835, { name: "Bowling de Lyon", leisure: "bowling_alley" })] }],
      ]),
    );
    const metro = await call({ bbox: BOX, q: "Charpennes", kind: "railway:subway_entrance", lang: "fr" });
    expect(metro.body.places[0]).toMatchObject({ icon: "metro", group: "transport", kind: "Station de métro" });
    expect(overpassQ(ovp(fetch)[0])).toContain('nwr["railway"="station"]["station"="subway"]["name"]');
    const bowling = await call({ bbox: BOX, q: "Bowling de Lyon", kind: "leisure:bowling_alley", lang: "fr" });
    expect(bowling.body.places[0]).toMatchObject({ icon: "place", group: "generic", kind: "Bowling" });
    const food = await call({ bbox: BOX, q: "Chez Micheline", kind: "amenity:restaurant" });
    expect(overpassQ(ovp(fetch)[2])).toContain('["amenity"~"^(cafe|fast_food|food_court|restaurant)$"]');
    expect(food.status).toBe(200);
  });

  test("nothing to look for: unsupported, without asking Overpass", async () => {
    const fetch = setup(fakeFetch([]));
    for (const query of [{ bbox: BOX, q: "Paris" }, { bbox: BOX }, { bbox: BOX, q: "Lyon", kind: "place:city" }, { bbox: "4.7,45.6,5.2,46", q: "chez micheline" }]) {
      expect(await call(query)).toEqual({ status: 200, body: { ok: true, places: [], unsupported: true } });
    }
    expect(ovp(fetch).length).toBe(0);
  });

  test.each([
    [{}],
    [{ q: "restaurant" }],
    [{ bbox: "4.83,45.76,4.84", q: "restaurant" }],
    [{ bbox: "4.83,45.76,4.84,45.77,1", q: "restaurant" }],
    [{ bbox: "a,45.76,4.84,45.77", q: "restaurant" }],
    [{ bbox: "4.84,45.76,4.83,45.77", q: "restaurant" }],
    [{ bbox: "4.83,45.77,4.84,45.76", q: "restaurant" }],
    [{ bbox: "4.83,45.77,4.83,45.78", q: "restaurant" }],
    [{ bbox: "179.9,45.76,180.1,45.77", q: "restaurant" }],
    [{ bbox: "4.83,89.9,4.84,90.1", q: "restaurant" }],
    [{ bbox: "1e1,45.76,4.84,45.77", q: "restaurant" }],
    [{ bbox: BOX, q: `restaurant ${"x".repeat(200)}` }],
    [{ bbox: BOX, kind: "amenity=restaurant" }],
    [{ bbox: BOX, kind: 'amenity:x"];out;' }],
  ])("refuses bad parameters %p", async (query) => {
    const fetch = setup(fakeFetch([]));
    expect(await call(query)).toEqual({ status: 400, body: { ok: false, error: "bad-request" } });
    expect(ovp(fetch).length).toBe(0);
  });

  test("too large past about 0.3° a side", async () => {
    const fetch = setup(fakeFetch([]));
    expect(await call({ bbox: "4.7,45.6,5.01,45.7", q: "restaurant" })).toEqual({ status: 400, body: { ok: false, error: "too-large" } });
    expect(await call({ bbox: "4.7,45.6,4.8,45.91", q: "restaurant" })).toEqual({ status: 400, body: { ok: false, error: "too-large" } });
    expect(ovp(fetch).length).toBe(0);
  });

  test("disabled in the settings", async () => {
    cfg({ inview: "false" });
    const fetch = setup(fakeFetch([]));
    expect(await call({ bbox: BOX, q: "restaurant" })).toEqual({ status: 404, body: { ok: false, error: "disabled" } });
    expect(ovp(fetch).length).toBe(0);
  });

  test("the route is rate-limited and served by the plugin", () => {
    const route = routes.find((r) => r.path === "/inview");
    expect(route).toBeTruthy();
    expect(route.method).toBe("get");
    expect(route.rateLimit).toBe(true);
  });

  test("at most 300 places, the nearest, and truncated says more were cut", async () => {
    const many = Array.from({ length: 320 }, (_, i) => node(100 + i, 45.7605 + (i % 20) * 0.0004, 4.8305 + Math.floor(i / 20) * 0.0005, { name: `Resto ${i}`, amenity: "restaurant" }));
    setup(fakeFetch([[/overpass/, { elements: many }]]));
    const { body } = await call({ bbox: BOX, q: "restaurants" });
    expect(body.places.length).toBe(300);
    expect(body.truncated).toBe(true);
    const d = (p) => Math.hypot(p.at[0] - 45.765, (p.at[1] - 4.835) * Math.cos((45.765 * Math.PI) / 180));
    const dists = body.places.map(d);
    expect(dists).toEqual([...dists].sort((a, b) => a - b));
  });

  test("cells are cached for a day: the same view again asks nothing, a pan asks only for the new cells", async () => {
    cfg({ overpassUrl: OWN_OVERPASS });
    const fetch = setup(fakeFetch([[/overpass/, { elements: ELEMENTS }]]));
    await call({ bbox: BOX, q: "pizzeria" });
    expect(ovp(fetch).length).toBe(1);
    expect((await call({ bbox: "4.831,45.761,4.839,45.769", q: "pizzas" })).body.places.length).toBeGreaterThan(0);
    expect(ovp(fetch).length).toBe(1);
    const panned = await call({ bbox: "4.835,45.765,4.845,45.775", q: "pizzeria" });
    expect(panned.status).toBe(200);
    expect(ovp(fetch).length).toBe(2);
    expect(overpassQ(ovp(fetch)[1])).toContain("(45.76,4.84,45.78,4.86)");
    expect(panned.body.places.map((p) => p.osm)).toEqual(["node/5", "way/2", "node/1", "node/4"]);
    const cache = caches["ext:test-plugin:inview"];
    expect(cache).toBeTruthy();
    expect(CELL_TTL_MS).toBe(24 * 60 * 60 * 1000);
    await call({ bbox: BOX, q: "restaurant" });
    expect(ovp(fetch).length).toBe(3);
  });

  test("an L-shaped pan asks for two rectangles; a zoom out asks for one", async () => {
    const fetch = setup(fakeFetch([[/overpass/, { elements: [] }]]));
    cfg({ overpassUrl: OWN_OVERPASS });
    await call({ bbox: "4.80,45.70,4.96,45.86", q: "bars" });
    expect(ovp(fetch).length).toBe(1);
    expect(overpassQ(ovp(fetch)[0])).toContain("(45.7,4.8,45.86,4.96)");
    await call({ bbox: "4.82,45.72,4.98,45.88", q: "bars" });
    expect(ovp(fetch).length).toBe(3);
    expect(ovp(fetch).slice(1).map((c) => overpassQ(c).match(/\(([\d.,]+)\);\);/)[1]).sort()).toEqual(["45.72,4.96,45.86,4.98", "45.86,4.82,45.88,4.98"]);
    await call({ bbox: "4.78,45.68,5.0,45.9", q: "bars" });
    expect(ovp(fetch).length).toBe(4);
    expect(overpassQ(ovp(fetch)[3])).toContain("(45.68,4.78,45.9,5)");
  });

  test("two identical requests at once share one Overpass request", async () => {
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    const fetch = setup(fakeFetch([[/overpass/, async () => (await gate, { elements: ELEMENTS })]]));
    const a = call({ bbox: BOX, q: "pizzeria" });
    const b = call({ bbox: BOX, q: "pizza" });
    await Bun.sleep(20);
    release();
    const [ra, rb] = await Promise.all([a, b]);
    expect(ra.body.places.length).toBe(4);
    expect(rb.body).toEqual(ra.body);
    expect(ovp(fetch).length).toBe(1);
  });

  test("the public server: one request at a time, a second apart", async () => {
    const starts = [];
    let active = 0;
    let most = 0;
    setup(
      fakeFetch([
        [
          /overpass/,
          async () => {
            starts.push(Date.now());
            most = Math.max(most, ++active);
            await Bun.sleep(30);
            active--;
            return { elements: [] };
          },
        ],
      ]),
    );
    const replies = await Promise.all([call({ bbox: BOX, q: "bars" }), call({ bbox: BOX, q: "cafés" })]);
    expect(replies.map((r) => r.status)).toEqual([200, 200]);
    expect(most).toBe(1);
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(950);
  });

  test("another server: up to 4 at once, no spacing", async () => {
    cfg({ overpassUrl: OWN_OVERPASS });
    let active = 0;
    let most = 0;
    const t0 = Date.now();
    const fetch = setup(
      fakeFetch([
        [
          /overpass\.example\.org/,
          async () => {
            most = Math.max(most, ++active);
            await Bun.sleep(40);
            active--;
            return { elements: [] };
          },
        ],
      ]),
    );
    const qs = ["bars", "cafés", "musées", "pharmacies", "boulangeries", "hotels"];
    const replies = await Promise.all(qs.map((q) => call({ bbox: BOX, q })));
    expect(replies.every((r) => r.status === 200)).toBe(true);
    expect(ovp(fetch).length).toBe(6);
    expect(most).toBe(4);
    expect(Date.now() - t0).toBeLessThan(800);
    expect(replies[0].body.attribution).toEqual({ text: "Overpass API · © OpenStreetMap contributors", href: "https://www.openstreetmap.org/copyright" });
  });

  test.each([429, 504, 502, 503])("HTTP %i from the public server: busy, and a 10 s pause", async (code) => {
    const fetch = setup(fakeFetch([[/overpass/, new Response("full", { status: code })]]));
    const now = Date.now();
    setSystemTime(new Date(now));
    expect(await call({ bbox: BOX, q: "bars" })).toEqual({ status: 429, body: { ok: false, error: "busy" } });
    expect(await call({ bbox: BOX, q: "cafés" })).toEqual({ status: 429, body: { ok: false, error: "busy" } });
    expect(ovp(fetch).length).toBe(1);
    setSystemTime(new Date(now + PAUSE_MS + 50));
    await call({ bbox: BOX, q: "cafés" });
    expect(ovp(fetch).length).toBe(2);
  });

  test("a busy own server is not paused", async () => {
    cfg({ overpassUrl: OWN_OVERPASS });
    const fetch = setup(fakeFetch([[/overpass/, new Response("full", { status: 429 })]]));
    expect((await call({ bbox: BOX, q: "bars" })).status).toBe(429);
    expect((await call({ bbox: BOX, q: "cafés" })).status).toBe(429);
    expect(ovp(fetch).length).toBe(2);
  });

  test(`stops at ${DAILY_QUOTA} public requests a day with a quota error; cached cells still answer`, async () => {
    const fetch = setup(fakeFetch([[/overpass/, { elements: ELEMENTS }]]));
    await caches["ext:test-plugin:overpass-quota"].set(today(), DAILY_QUOTA - 1);
    expect((await call({ bbox: BOX, q: "pizzeria" })).status).toBe(200);
    expect(await call({ bbox: BOX, q: "bars" })).toEqual({ status: 503, body: { ok: false, error: "quota" } });
    expect(ovp(fetch).length).toBe(1);
    expect(geo(fetch).length).toBe(0);
    expect(await caches["ext:test-plugin:overpass-quota"].get(today())).toBe(DAILY_QUOTA);
    expect((await call({ bbox: BOX, q: "pizzeria" })).status).toBe(200);
  });

  test("an own server has no daily quota", async () => {
    cfg({ overpassUrl: OWN_OVERPASS });
    const fetch = setup(fakeFetch([[/overpass/, { elements: [] }]]));
    await caches["ext:test-plugin:overpass-quota"].set(today(), DAILY_QUOTA);
    expect((await call({ bbox: BOX, q: "bars" })).status).toBe(200);
    expect(ovp(fetch).length).toBe(1);
  });

  test.each([
    ["a server error", () => new Response("oops", { status: 500 })],
    ["an HTML page", () => new Response("<html>runtime error</html>", { status: 200, headers: { "Content-Type": "text/html" } })],
    ["a timed-out query", () => ({ remark: "runtime error: Query timed out in \"query\" at line 1 after 16 seconds.", elements: [] })],
    ["no elements", () => ({ version: 0.6 })],
    ["a network failure", () => Promise.reject(new Error("socket hang up"))],
  ])("%s is an upstream error, and is not cached", async (_, reply) => {
    const fetch = setup(fakeFetch([[/overpass/, reply]]));
    expect(await call({ bbox: BOX, q: "bars" })).toEqual({ status: 502, body: { ok: false, error: "upstream" } });
    setSystemTime(new Date(Date.now() + 2000));
    await call({ bbox: BOX, q: "bars" });
    expect(ovp(fetch).length).toBe(2);
  });

  test("a request the visitor left while it waited is dropped before it reaches Overpass", async () => {
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    const fetch = setup(fakeFetch([[/overpass/, async () => (await gate, { elements: [] })]]));
    const handler = inviewRoutes[0].handler.bind(inviewRoutes[0]);
    const first = call({ bbox: BOX, q: "bars" });
    const ctrl = new AbortController();
    const url = new URL("http://localhost/api/plugin/test/inview");
    url.searchParams.set("bbox", BOX);
    url.searchParams.set("q", "cafés");
    const second = handler(new Request(url, { signal: ctrl.signal }));
    await Bun.sleep(20);
    ctrl.abort();
    release();
    expect((await first).status).toBe(200);
    expect((await second).status).toBe(204);
    expect(ovp(fetch).length).toBe(1);
  });
});

describe("GET /inview when Overpass cannot answer: the place search fallback", () => {
  const nominatim = (id, lat, lon, cat, type, name, extratags = {}) => ({
    osm_type: "node",
    osm_id: id,
    lat: String(lat),
    lon: String(lon),
    category: cat,
    type,
    name,
    address: { road: "Cours Émile Zola", country_code: "fr" },
    extratags,
  });
  const NOMINATIM_ANSWER = [
    nominatim(11, 45.7651, 4.8351, "amenity", "restaurant", "Pizza Uno", { cuisine: "pizza;italian", opening_hours: "Mo-Fr 09:30-18:00" }),
    nominatim(12, 45.766, 4.836, "amenity", "restaurant", "Wok d'Or", { cuisine: "chinese" }),
    nominatim(13, 45.768, 4.838, "amenity", "fast_food", "Le Snack"),
    nominatim(14, 45.764, 4.834, "shop", "bakery", "Boulangerie Paul"),
    nominatim(15, 45.775, 4.835, "amenity", "restaurant", "Au Nord", { cuisine: "pizza" }),
    nominatim(11, 45.7651, 4.8351, "amenity", "restaurant", "Pizza Uno"),
  ];
  const overpassFull = () => new Response("# 502 Gateway Timeout\n\nThis Overpass API server is currently at capacity.", { status: 502 });

  test("Overpass full: places from Nominatim, in the box, of the kind asked, marked partial", async () => {
    setSystemTime(FRIDAY_10_PARIS);
    const fetch = setup(fakeFetch([[/overpass/, overpassFull], [/nominatim\.example\.org\/search\?/, NOMINATIM_ANSWER]]));
    const { status, body } = await call({ bbox: BOX, q: "pizzeria", lang: "fr" });
    expect(status).toBe(200);
    expect(body).toEqual({
      ok: true,
      places: [
        { osm: "node/11", name: "Pizza Uno", at: [45.7651, 4.8351], icon: "restaurant", group: "food", kind: "Restaurant", cuisine: ["Pizza", "Italienne"], status: { open: true, text: "Ouvert · ferme à 18:00" } },
        { osm: "node/13", name: "Le Snack", at: [45.768, 4.838], icon: "fastfood", group: "food", kind: "Restauration rapide", cuisine: [] },
      ],
      truncated: false,
      source: "nominatim",
      partial: true,
      attribution: { text: "Nominatim · © OpenStreetMap contributors", href: "https://nominatim.org/" },
    });
    expect(ovp(fetch).length).toBe(1);
    expect(geo(fetch).length).toBe(1);
    const params = new URL(geo(fetch)[0].url).searchParams;
    expect(Object.fromEntries(params)).toEqual({
      q: "Restaurant",
      format: "jsonv2",
      addressdetails: "1",
      extratags: "1",
      limit: String(FALLBACK_LIMIT),
      "accept-language": "fr",
      viewbox: "4.82000,45.78000,4.84000,45.76000",
      bounded: "1",
    });
    expect(geo(fetch)[0].init.headers["User-Agent"]).toMatch(UA);
  });

  test("the word is the kind's name in the visitor's language, the search's own kind first", async () => {
    const fetch = setup(fakeFetch([[/overpass/, overpassFull], [/nominatim/, []]]));
    await call({ bbox: BOX, q: "boulangeries" });
    expect(new URL(geo(fetch)[0].url).searchParams.get("q")).toBe("Bakery");
    expect(mainTags({ key: "amenity=fast_food|restaurant+cuisine~pizza", main: ["amenity", "restaurant"] })).toEqual([["amenity", "restaurant"], ["amenity", "fast_food"]]);
    expect(mainTags({ key: "railway=halt|station+station!=subway", main: ["railway", "station"] })).toEqual([["railway", "station"], ["railway", "halt"]]);
    expect(mainTags({ key: "historic", main: ["historic", ""] })).toEqual([["historic", ""]]);
    expect(mainTags({ key: "sport~climbing", main: ["sport", ""] })).toEqual([]);
    expect(searchWord(t, "fr-FR", ["shop", "bakery"])).toBe("Boulangerie");
    expect(searchWord(t, "fr-FR", ["leisure", "bowling_alley"])).toBe("Bowling");
    expect(searchWord(t, "en-US", ["amenity", "fast_food"])).toBe("Fast food");
  });

  test("Photon: one request per main tag (at most two), narrowed with osm_tag", async () => {
    cfg({ geocoder: "photon", geocoderUrl: "https://photon.example.org" });
    const feature = (id, lon, lat, key, value, name) => ({ geometry: { coordinates: [lon, lat] }, properties: { osm_type: "N", osm_id: id, osm_key: key, osm_value: value, name } });
    const fetch = setup(
      fakeFetch([
        [/overpass/, overpassFull],
        [/osm_tag=amenity%3Arestaurant/, { features: [feature(21, 4.8352, 45.7652, "amenity", "restaurant", "Sushi Bar")] }],
        [/osm_tag=amenity%3Afast_food/, { features: [feature(22, 4.836, 45.766, "amenity", "fast_food", "Sushi Go"), feature(21, 4.8352, 45.7652, "amenity", "restaurant", "Sushi Bar")] }],
      ]),
    );
    const { status, body } = await call({ bbox: BOX, q: "sushi" });
    expect(status).toBe(200);
    expect(body.source).toBe("photon");
    expect(body.partial).toBe(true);
    expect(body.attribution).toEqual({ text: "Photon · © OpenStreetMap contributors", href: "https://photon.komoot.io/" });
    expect(body.places.map((p) => [p.osm, p.icon, p.kind])).toEqual([
      ["node/21", "restaurant", "Restaurant"],
      ["node/22", "fastfood", "Fast food"],
    ]);
    const asked = geo(fetch).map((c) => Object.fromEntries(new URL(c.url).searchParams));
    expect(asked.map((p) => [p.q, p.osm_tag, p.bbox, p.limit]).sort()).toEqual([
      ["Fast food", "amenity:fast_food", "4.82000,45.76000,4.84000,45.78000", "40"],
      ["Restaurant", "amenity:restaurant", "4.82000,45.76000,4.84000,45.78000", "40"],
    ]);
  });

  test("while Overpass is paused, straight to the fallback", async () => {
    const fetch = setup(fakeFetch([[/overpass/, overpassFull], [/nominatim/, NOMINATIM_ANSWER]]));
    expect((await call({ bbox: BOX, q: "pizzeria" })).body.source).toBe("nominatim");
    const second = await call({ bbox: BOX, q: "restaurants" });
    expect(second.body.source).toBe("nominatim");
    expect(second.body.places.map((p) => p.name)).toEqual(["Pizza Uno", "Wok d'Or"]);
    expect(ovp(fetch).length).toBe(1);
    expect(geo(fetch).length).toBe(1);
    expect((await call({ bbox: BOX, q: "boulangerie" })).body.source).toBe("nominatim");
    expect(ovp(fetch).length).toBe(1);
    expect(geo(fetch).length).toBe(2);
  });

  test("cells Overpass already sent still answer while it is paused", async () => {
    let full = false;
    const fetch = setup(fakeFetch([[/overpass/, () => (full ? overpassFull() : { elements: ELEMENTS })], [/nominatim/, NOMINATIM_ANSWER]]));
    expect((await call({ bbox: BOX, q: "pizzeria" })).body.source).toBe("overpass");
    full = true;
    setSystemTime(new Date(Date.now() + 2000));
    expect((await call({ bbox: BOX, q: "bars" })).body.source).toBe("nominatim");
    expect((await call({ bbox: BOX, q: "pizzeria" })).body.source).toBe("overpass");
    expect(ovp(fetch).length).toBe(2);
  });

  test("the fallback is cached for an hour per filter set and snapped box", async () => {
    const fetch = setup(fakeFetch([[/overpass/, overpassFull], [/nominatim/, NOMINATIM_ANSWER]]));
    await call({ bbox: BOX, q: "pizzeria" });
    await call({ bbox: BOX, q: "pizzas" });
    await call({ bbox: "4.831,45.761,4.839,45.769", q: "pizzeria" });
    expect(geo(fetch).length).toBe(1);
    await call({ bbox: "4.85,45.76,4.86,45.77", q: "pizzeria" });
    expect(geo(fetch).length).toBe(2);
    expect(caches["ext:test-plugin:inview-fallback"]).toBeTruthy();
    expect(FALLBACK_TTL_MS).toBe(60 * 60 * 1000);
    expect(FALLBACK_TTL_MS).toBeLessThan(CELL_TTL_MS);
  });

  test.each([
    ["Overpass full, Nominatim down: busy", overpassFull, () => new Response("down", { status: 503 }), 429, "busy"],
    ["Overpass broken, Nominatim unreachable: upstream", () => new Response("oops", { status: 500 }), () => Promise.reject(new Error("socket hang up")), 502, "upstream"],
  ])("%s", async (_, overpass, nominatimReply, status, error) => {
    const fetch = setup(fakeFetch([[/overpass/, overpass], [/nominatim/, nominatimReply]]));
    expect(await call({ bbox: BOX, q: "restaurants" })).toEqual({ status, body: { ok: false, error } });
    expect(ovp(fetch).length).toBe(1);
    expect(geo(fetch).length).toBe(1);
  });

  test("no fallback past the daily quota, nor for filter sets the geocoder cannot ask", async () => {
    const fetch = setup(fakeFetch([[/overpass/, overpassFull], [/nominatim/, NOMINATIM_ANSWER]]));
    await caches["ext:test-plugin:overpass-quota"].set(today(), DAILY_QUOTA);
    expect((await call({ bbox: BOX, q: "restaurants" })).status).toBe(503);
    expect(geo(fetch).length).toBe(0);
    await caches["ext:test-plugin:overpass-quota"].set(today(), 0);
    resetInview();
    initInview({ ...fakePluginContext({ fetch }), useCache: (ns) => (caches[ns] ??= memoryCache()) });
    expect(await call({ bbox: BOX, q: "escalade" })).toEqual({ status: 429, body: { ok: false, error: "busy" } });
    expect(geo(fetch).length).toBe(0);
  });

  test("the pause doubles while Overpass stays full, and ends after an answer", async () => {
    let full = true;
    const fetch = setup(fakeFetch([[/overpass/, () => (full ? overpassFull() : { elements: [] })], [/nominatim/, []]]));
    const t0 = Date.now();
    const at = (ms) => setSystemTime(new Date(t0 + ms));
    at(0);
    await call({ bbox: BOX, q: "bars" });
    expect(ovp(fetch).length).toBe(1);
    at(PAUSE_MS + 50);
    await call({ bbox: BOX, q: "cafés" });
    expect(ovp(fetch).length).toBe(2);
    at(PAUSE_MS + 50 + 1.5 * PAUSE_MS);
    await call({ bbox: BOX, q: "musées" });
    expect(ovp(fetch).length).toBe(2);
    at(PAUSE_MS + 50 + 2 * PAUSE_MS + 50);
    full = false;
    await call({ bbox: BOX, q: "musées" });
    expect(ovp(fetch).length).toBe(3);
    full = true;
    at(4 * PAUSE_MS);
    await call({ bbox: BOX, q: "parcs" });
    at(5 * PAUSE_MS + 100);
    await call({ bbox: BOX, q: "cinémas" });
    expect(ovp(fetch).length).toBe(5);
    expect(MAX_PAUSE_MS).toBe(5 * 60 * 1000);
  });

  test("a timeout pauses the public server too", async () => {
    const fetch = setup(fakeFetch([[/overpass/, () => Promise.reject(new DOMException("The operation timed out.", "TimeoutError"))], [/nominatim/, NOMINATIM_ANSWER]]));
    expect((await call({ bbox: BOX, q: "pizzeria" })).body.source).toBe("nominatim");
    expect((await call({ bbox: BOX, q: "bars" })).status).toBe(200);
    expect(ovp(fetch).length).toBe(1);
  });
});

describe("GET /inview with a slow Overpass: the soft deadline", () => {
  const DEADLINE = { softDeadlineMs: 30 };
  const nominatimAnswer = [
    { osm_type: "node", osm_id: 31, lat: "45.7652", lon: "4.8352", category: "amenity", type: "bar", name: "Le Comptoir", address: { country_code: "fr" }, extratags: {} },
  ];
  const BARS = [node(32, 45.7651, 4.8351, { name: "Le Zinc", amenity: "pub" }), node(33, 45.766, 4.836, { name: "Chez Paulette", amenity: "bar" })];
  const later = () => {
    let release;
    const promise = new Promise((resolve) => (release = resolve));
    return { promise, release };
  };
  const request = (query, signal) => {
    const url = new URL("http://localhost/api/plugin/test/inview");
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    return inviewRoutes[0].handler.call(inviewRoutes[0], new Request(url, signal ? { signal } : {}));
  };

  test("three seconds, in one constant", () => {
    expect(SOFT_DEADLINE_MS).toBe(3000);
  });

  test("a fast Overpass answers alone: no place search", async () => {
    const fetch = setup(fakeFetch([[/overpass/, async () => (await Bun.sleep(5), { elements: BARS })], [/nominatim/, nominatimAnswer]]), DEADLINE);
    const { body } = await call({ bbox: BOX, q: "bars" });
    expect(body.source).toBe("overpass");
    await Bun.sleep(40);
    expect(geo(fetch).length).toBe(0);
  });

  test("a slow Overpass: the place search answers first, Overpass fills its cells in the background", async () => {
    const slow = later();
    const fetch = setup(fakeFetch([[/overpass/, async () => (await slow.promise, { elements: BARS })], [/nominatim/, nominatimAnswer]]), DEADLINE);
    const ctrl = new AbortController();
    const t0 = Date.now();
    const res = await request({ bbox: BOX, q: "bars" }, ctrl.signal);
    const body = await res.json();
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(body).toMatchObject({ ok: true, source: "nominatim", partial: true });
    expect(body.places.map((p) => p.name)).toEqual(["Le Comptoir"]);
    ctrl.abort();
    slow.release();
    await Bun.sleep(20);
    expect(ovp(fetch).length).toBe(1);
    expect(ovp(fetch)[0].init.signal.aborted).toBe(false);
    const again = await call({ bbox: BOX, q: "bars" });
    expect(again.body.source).toBe("overpass");
    expect(again.body.places.map((p) => p.name)).toEqual(["Le Zinc", "Chez Paulette"]);
    expect(ovp(fetch).length).toBe(1);
  });

  test("a slow Overpass that still beats the place search wins", async () => {
    const fetch = setup(
      fakeFetch([
        [/overpass/, async () => (await Bun.sleep(60), { elements: BARS })],
        [/nominatim/, async () => (await Bun.sleep(200), nominatimAnswer)],
      ]),
      DEADLINE,
    );
    const { body } = await call({ bbox: BOX, q: "bars" });
    expect(body.source).toBe("overpass");
    expect(body.partial).toBeUndefined();
    expect(geo(fetch).length).toBe(1);
  });

  test("a slow Overpass and a failing place search: Overpass's answer, after waiting for it", async () => {
    const fetch = setup(fakeFetch([[/overpass/, async () => (await Bun.sleep(120), { elements: BARS })], [/nominatim/, new Response("down", { status: 503 })]]), DEADLINE);
    const t0 = Date.now();
    const { status, body } = await call({ bbox: BOX, q: "bars" });
    expect(status).toBe(200);
    expect(body.source).toBe("overpass");
    expect(Date.now() - t0).toBeGreaterThanOrEqual(100);
    expect(geo(fetch).length).toBe(1);
  });

  test("a slow Overpass that then fails, and a failing place search: Overpass's error", async () => {
    setup(fakeFetch([[/overpass/, async () => (await Bun.sleep(80), new Response("full", { status: 504 }))], [/nominatim/, new Response("down", { status: 503 })]]), DEADLINE);
    expect(await call({ bbox: BOX, q: "bars" })).toEqual({ status: 429, body: { ok: false, error: "busy" } });
  });

  test("a visitor who leaves stops both: an empty answer at once, the Overpass download cancelled", async () => {
    const geocoder = later();
    let hang = true;
    const fetch = setup(
      fakeFetch([
        [/overpass/, (_, init) => (hang ? new Promise((resolve, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason))) : { elements: [] })],
        [/nominatim/, async () => (await geocoder.promise, nominatimAnswer)],
      ]),
      DEADLINE,
    );
    const ctrl = new AbortController();
    const pending = request({ bbox: BOX, q: "bars" }, ctrl.signal);
    await Bun.sleep(60);
    expect(geo(fetch).length).toBe(1);
    const t0 = Date.now();
    ctrl.abort();
    expect((await pending).status).toBe(204);
    expect(Date.now() - t0).toBeLessThan(100);
    expect(ovp(fetch)[0].init.signal.aborted).toBe(true);
    geocoder.release();
    hang = false;
    await Bun.sleep(10);
    setSystemTime(new Date(Date.now() + 2000));
    const next = await call({ bbox: BOX, q: "cafés" });
    expect(next.body.source).toBe("overpass");
  });
});
