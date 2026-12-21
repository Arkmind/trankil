import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { fakeFetch, loadPlugin, makeLocaleTranslate, memoryCache, readLocale } from "../helpers.js";
import { configure, resetConfig } from "../../plugins/trankil-maps/lib/config.js";
import { lookup, lookupOsm, parseQuery, resetThrottle } from "../../plugins/trankil-maps/lib/geocode.js";
import { GROUPS, ICONS, iconGroup, placeIcon } from "../../plugins/trankil-maps/lib/icons.js";
import { buildPlace } from "../../plugins/trankil-maps/lib/place/details.js";

const { bank } = await loadPlugin("trankil-maps");
const fr = await readLocale("trankil-maps", "fr");
const t = makeLocaleTranslate({ en: bank, fr });

const KEYS =
  "restaurant, fastfood, cafe, bar, bakery, icecream, hotel, shop, supermarket, clothes, books, pharmacy, hospital, doctor, dentist, parking, fuel, charging, bus, tram, metro, train, bicycle, car, museum, attraction, viewpoint, monument, park, playground, school, university, library, bank, atm, post, police, townhall, worship, cinema, theatre, nightclub, sport, swimming, gym, toilets, hairdresser, laundry, place";

// Every example of the contract: [tags, icon, group].
const EXAMPLES = [
  [{ amenity: "restaurant" }, "restaurant", "food"],
  [{ amenity: "fast_food" }, "fastfood", "food"],
  [{ amenity: "cafe" }, "cafe", "drink"],
  [{ amenity: "bar" }, "bar", "drink"],
  [{ amenity: "pub" }, "bar", "drink"],
  [{ amenity: "biergarten" }, "bar", "drink"],
  [{ shop: "bakery" }, "bakery", "food"],
  [{ shop: "pastry" }, "bakery", "food"],
  [{ amenity: "ice_cream" }, "icecream", "food"],
  [{ tourism: "hotel" }, "hotel", "lodging"],
  [{ tourism: "hostel" }, "hotel", "lodging"],
  [{ tourism: "guest_house" }, "hotel", "lodging"],
  [{ tourism: "motel" }, "hotel", "lodging"],
  [{ tourism: "apartment" }, "hotel", "lodging"],
  [{ shop: "supermarket" }, "supermarket", "shopping"],
  [{ shop: "convenience" }, "supermarket", "shopping"],
  [{ shop: "greengrocer" }, "supermarket", "shopping"],
  [{ shop: "florist" }, "shop", "shopping"],
  [{ shop: "electronics" }, "shop", "shopping"],
  [{ shop: "clothes" }, "clothes", "shopping"],
  [{ shop: "books" }, "books", "shopping"],
  [{ amenity: "pharmacy" }, "pharmacy", "health"],
  [{ amenity: "hospital" }, "hospital", "health"],
  [{ amenity: "clinic" }, "hospital", "health"],
  [{ amenity: "doctors" }, "doctor", "health"],
  [{ amenity: "dentist" }, "dentist", "health"],
  [{ amenity: "parking" }, "parking", "transport"],
  [{ amenity: "parking_entrance" }, "parking", "transport"],
  [{ amenity: "fuel" }, "fuel", "transport"],
  [{ amenity: "charging_station" }, "charging", "transport"],
  [{ highway: "bus_stop" }, "bus", "transport"],
  [{ amenity: "bus_station" }, "bus", "transport"],
  [{ railway: "tram_stop" }, "tram", "transport"],
  [{ railway: "subway_entrance" }, "metro", "transport"],
  [{ railway: "station", station: "subway" }, "metro", "transport"],
  [{ public_transport: "station", station: "subway" }, "metro", "transport"],
  [{ railway: "station" }, "train", "transport"],
  [{ railway: "halt" }, "train", "transport"],
  [{ amenity: "bicycle_rental" }, "bicycle", "transport"],
  [{ amenity: "bicycle_parking" }, "bicycle", "transport"],
  [{ tourism: "museum" }, "museum", "culture"],
  [{ tourism: "gallery" }, "museum", "culture"],
  [{ tourism: "attraction" }, "attraction", "culture"],
  [{ tourism: "viewpoint" }, "viewpoint", "nature"],
  [{ historic: "castle" }, "monument", "culture"],
  [{ historic: "memorial" }, "monument", "culture"],
  [{ leisure: "park" }, "park", "nature"],
  [{ leisure: "garden" }, "park", "nature"],
  [{ leisure: "playground" }, "playground", "nature"],
  [{ amenity: "school" }, "school", "education"],
  [{ amenity: "kindergarten" }, "school", "education"],
  [{ amenity: "university" }, "university", "education"],
  [{ amenity: "college" }, "university", "education"],
  [{ amenity: "library" }, "library", "education"],
  [{ amenity: "bank" }, "bank", "services"],
  [{ amenity: "atm" }, "atm", "services"],
  [{ amenity: "post_office" }, "post", "services"],
  [{ amenity: "police" }, "police", "services"],
  [{ amenity: "townhall" }, "townhall", "services"],
  [{ amenity: "place_of_worship" }, "worship", "culture"],
  [{ amenity: "cinema" }, "cinema", "culture"],
  [{ amenity: "theatre" }, "theatre", "culture"],
  [{ amenity: "arts_centre" }, "theatre", "culture"],
  [{ amenity: "nightclub" }, "nightclub", "nightlife"],
  [{ leisure: "sports_centre" }, "sport", "sport"],
  [{ leisure: "pitch" }, "sport", "sport"],
  [{ leisure: "stadium" }, "sport", "sport"],
  [{ leisure: "swimming_pool" }, "swimming", "sport"],
  [{ leisure: "water_park" }, "swimming", "sport"],
  [{ leisure: "fitness_centre" }, "gym", "sport"],
  [{ amenity: "toilets" }, "toilets", "services"],
  [{ shop: "hairdresser" }, "hairdresser", "shopping"],
  [{ shop: "beauty" }, "hairdresser", "shopping"],
  [{ shop: "laundry" }, "laundry", "services"],
  [{ shop: "dry_cleaning" }, "laundry", "services"],
];

describe("the shared vocabulary", () => {
  test("ICONS is the contract's frozen list of keys, place last", () => {
    expect(ICONS).toEqual(KEYS.split(", "));
    expect(Object.isFrozen(ICONS)).toBe(true);
    expect(ICONS.at(-1)).toBe("place");
  });

  test("GROUPS is the contract's frozen list, and every icon belongs to one", () => {
    expect(GROUPS).toEqual(["food", "drink", "lodging", "shopping", "health", "transport", "culture", "nature", "education", "services", "sport", "nightlife", "generic"]);
    expect(Object.isFrozen(GROUPS)).toBe(true);
    for (const icon of ICONS) expect(GROUPS).toContain(iconGroup(icon));
    expect(iconGroup("place")).toBe("generic");
    expect(iconGroup("nope")).toBe("generic");
  });
});

describe("placeIcon", () => {
  test.each(EXAMPLES)("tags %p → %s / %s", (tags, icon, group) => {
    expect(placeIcon({ tags })).toEqual({ icon, group });
  });

  test.each(EXAMPLES.filter(([tags]) => Object.keys(tags).length === 1))("class/type %p → %s / %s", (tags, icon, group) => {
    const [[cat, type]] = Object.entries(tags);
    expect(placeIcon({ cat, type })).toEqual({ icon, group });
  });

  test("every icon it returns is a known key", () => {
    for (const [tags] of EXAMPLES) expect(ICONS).toContain(placeIcon({ tags }).icon);
  });

  test("unknown input is the generic place", () => {
    expect(placeIcon()).toEqual({ icon: "place", group: "generic" });
    expect(placeIcon({})).toEqual({ icon: "place", group: "generic" });
    expect(placeIcon({ cat: "place", type: "city" })).toEqual({ icon: "place", group: "generic" });
    expect(placeIcon({ cat: "boundary", type: "administrative" })).toEqual({ icon: "place", group: "generic" });
    expect(placeIcon({ cat: "highway", type: "residential" })).toEqual({ icon: "place", group: "generic" });
    expect(placeIcon({ cat: "amenity", type: "bench" })).toEqual({ icon: "place", group: "generic" });
    expect(placeIcon({ tags: { name: "Chez Micheline", building: "yes" } })).toEqual({ icon: "place", group: "generic" });
    expect(placeIcon({ cat: 42, type: null, tags: "amenity=restaurant" })).toEqual({ icon: "place", group: "generic" });
  });

  test("tags are checked first, then the class/type", () => {
    expect(placeIcon({ cat: "building", type: "yes", tags: { amenity: "cafe" } })).toEqual({ icon: "cafe", group: "drink" });
    expect(placeIcon({ cat: "amenity", type: "restaurant", tags: { opening_hours: "Mo-Fr 12:00-14:00" } })).toEqual({ icon: "restaurant", group: "food" });
    expect(placeIcon({ cat: "railway", type: "station", tags: { railway: "station", station: "subway" } })).toEqual({ icon: "metro", group: "transport" });
  });

  test("tag keys in the contract's order, values cleaned", () => {
    expect(placeIcon({ tags: { amenity: "restaurant", tourism: "hotel" } }).icon).toBe("restaurant");
    expect(placeIcon({ tags: { tourism: "museum", historic: "castle" } }).icon).toBe("museum");
    expect(placeIcon({ tags: { amenity: "bench", leisure: "park" } }).icon).toBe("park");
    expect(placeIcon({ tags: { amenity: " Restaurant ;bar" } }).icon).toBe("restaurant");
    expect(placeIcon({ tags: { shop: "no", historic: "ruins" } }).icon).toBe("monument");
    expect(placeIcon({ tags: { healthcare: "pharmacy" } }).icon).toBe("pharmacy");
    expect(placeIcon({ tags: { office: "government" } }).icon).toBe("townhall");
    expect(placeIcon({ tags: { craft: "confectionery" } }).icon).toBe("bakery");
    expect(placeIcon({ tags: { public_transport: "platform", bus: "yes" } }).icon).toBe("bus");
    expect(placeIcon({ tags: { public_transport: "stop_position", tram: "yes" } }).icon).toBe("tram");
  });

  test("Photon's osm_key/osm_value read the same way", () => {
    expect(placeIcon({ cat: "shop", type: "books" })).toEqual({ icon: "books", group: "shopping" });
    expect(placeIcon({ cat: "shop", type: "chocolate" })).toEqual({ icon: "shop", group: "shopping" });
    expect(placeIcon({ cat: "historic", type: "monument" })).toEqual({ icon: "monument", group: "culture" });
    expect(placeIcon({ cat: "shop", type: "car_repair" })).toEqual({ icon: "car", group: "transport" });
  });
});

describe("icon and group on the places the plugin sends", () => {
  const GEOCODER = "https://nominatim.example.org";

  beforeEach(() => {
    resetConfig();
    resetThrottle();
    configure({ geocoderUrl: GEOCODER, geocoderIntervalMs: "0" });
  });

  afterAll(() => {
    resetConfig();
    resetThrottle();
  });

  const nominatim = (over = {}) => ({
    osm_type: "node",
    osm_id: 1,
    lat: "45.76",
    lon: "4.83",
    category: "amenity",
    type: "restaurant",
    name: "Al Forno",
    address: { road: "Cours Émile Zola", country_code: "fr" },
    extratags: {},
    ...over,
  });

  test("Nominatim results (search, lookup)", async () => {
    const fetch = fakeFetch([
      [/\/search\?/, [nominatim(), nominatim({ osm_id: 2, category: "railway", type: "station", name: "Charpennes", extratags: { station: "subway" } }), nominatim({ osm_id: 3, category: "building", type: "yes", name: "Le Comptoir", extratags: { amenity: "bar" } })]],
      [/\/lookup\?/, [nominatim({ osm_id: 4, category: "shop", type: "bakery", name: "Maison Jacquard" })]],
    ]);
    const { places } = await lookup({ fetch, cache: memoryCache() }, parseQuery("restaurant"));
    expect(places.map((p) => [p.icon, p.group])).toEqual([
      ["restaurant", "food"],
      ["metro", "transport"],
      ["bar", "drink"],
    ]);
    const one = await lookupOsm("node/4", { fetch, cache: memoryCache() });
    expect([one.icon, one.group]).toEqual(["bakery", "food"]);
  });

  test("Photon results", async () => {
    configure({ geocoder: "photon", geocoderUrl: "https://photon.example.org", geocoderIntervalMs: "0" });
    const feature = { geometry: { coordinates: [4.83, 45.76] }, properties: { osm_type: "N", osm_id: 5, osm_key: "tourism", osm_value: "museum", name: "Musée des Confluences" } };
    const fetch = fakeFetch([[/photon\.example\.org\/api/, { features: [feature] }]]);
    const { places } = await lookup({ fetch, cache: memoryCache() }, parseQuery("musée des confluences"));
    expect([places[0].icon, places[0].group]).toEqual(["museum", "culture"]);
  });

  test("the place page", () => {
    const base = { osm: "node/1", name: "Al Forno", lat: 45.76, lon: 4.83, cat: "amenity", type: "restaurant", tags: { amenity: "restaurant" } };
    expect(buildPlace(base, { t, locale: "fr-FR" })).toMatchObject({ icon: "restaurant", group: "food" });
    expect(buildPlace({ ...base, icon: "cafe", group: "drink" }, { t, locale: "fr-FR" })).toMatchObject({ icon: "cafe", group: "drink" });
  });
});
