import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { callRoute, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, memoryCache, readLocale } from "../helpers.js";
import { configure, resetConfig } from "../../plugins/trankil-maps/lib/config.js";
import { lookup, lookupOsm, parseQuery, resetThrottle } from "../../plugins/trankil-maps/lib/geocode.js";
import { directionRoutes, findPlaces, initDirections, resetDirections, routeBetween } from "../../plugins/trankil-maps/lib/directions/routes.js";
import { maneuverOf, stepText } from "../../plugins/trankil-maps/lib/directions/instructions.js";
import { bboxOf, decodePolyline, lengthM, simplify } from "../../plugins/trankil-maps/lib/directions/polyline.js";
import { makeThrottle } from "../../plugins/trankil-maps/lib/directions/queue.js";
import { DAILY_QUOTA } from "../../plugins/trankil-maps/lib/directions/transit.js";

const { routes, bank } = await loadPlugin("trankil-maps");
const fr = await readLocale("trankil-maps", "fr");
const NS = "trankil-maps-slot";
const UA = /^Trankil-degoog\/\d+\.\d+\.\d+ \(\+https:\/\/github\.com\/degoog-org\/degoog\)$/;

const t = makeLocaleTranslate({ en: bank, fr });
for (const route of directionRoutes) route.t = t;

const trFor = (lang) => (key, vars) => t(`${NS}.${key}`, vars, lang);

const encode = (points, precision = 6) => {
  const factor = 10 ** precision;
  let out = "";
  let lastLat = 0;
  let lastLon = 0;
  const chunk = (value) => {
    let v = value < 0 ? ~(value << 1) : value << 1;
    let s = "";
    while (v >= 0x20) {
      s += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    return s + String.fromCharCode(v + 63);
  };
  for (const [lat, lon] of points) {
    const a = Math.round(lat * factor);
    const b = Math.round(lon * factor);
    out += chunk(a - lastLat) + chunk(b - lastLon);
    lastLat = a;
    lastLon = b;
  }
  return out;
};

const LINE = [
  [45.774, 4.827],
  [45.7741, 4.8286],
  [45.7756, 4.8289],
  [45.7712, 4.8401],
  [45.7698, 4.8523],
  [45.7606, 4.8582],
];

const step = (type, modifier, name, location, extra = {}) => ({
  maneuver: { type, modifier, location, bearing_after: extra.bearing ?? 0, ...(extra.exit ? { exit: extra.exit } : {}) },
  name,
  ref: extra.ref,
  destinations: extra.destinations,
  mode: extra.mode ?? "driving",
  distance: extra.distance ?? 100.4,
  duration: extra.duration ?? 20.6,
});

const STEPS = [
  step("depart", undefined, "Boulevard de la Croix-Rousse", [4.827, 45.774], { bearing: 82, distance: 125.2, duration: 18 }),
  step("turn", "right", "Rue Villeneuve", [4.8286, 45.7741], { distance: 231.3, duration: 36.7 }),
  step("roundabout", "right", "Boulevard des Canuts", [4.8289, 45.7756], { exit: 2 }),
  step("end of road", "left", "", [4.8401, 45.7712]),
  step("fork", "slight right", "", [4.8523, 45.7698], { destinations: "Villeurbanne" }),
  step("arrive", "right", "Tunnel de Vivier-Merle", [4.8582, 45.7606], { distance: 0, duration: 0 }),
];

const osrmRoute = (distance, duration, summary, steps = STEPS, line = LINE) => ({
  distance,
  duration,
  weight: duration,
  weight_name: "routability",
  geometry: encode(line),
  legs: [{ summary, distance, duration, steps }],
});

const OSRM_OK = {
  code: "Ok",
  routes: [
    osrmRoute(6147.1, 789, "Boulevard des Canuts, Rue Garibaldi"),
    osrmRoute(6802.4, 850.2, "Quai Saint-Clair"),
    osrmRoute(7020, 901, "Cours Lafayette"),
    osrmRoute(7500, 950, "Too many"),
  ],
  waypoints: [],
};

const NOMINATIM_PLACE = {
  place_id: 90383495,
  osm_type: "node",
  osm_id: 4226401593,
  lat: "45.7689349",
  lon: "4.8322704",
  category: "shop",
  type: "bakery",
  place_rank: 30,
  addresstype: "shop",
  name: "Maison Jacquard",
  display_name: "Maison Jacquard, Place des Capucins, Terreaux, Lyon 1er Arrondissement, Lyon, France",
  address: { shop: "Maison Jacquard", road: "Place des Capucins", suburb: "Terreaux", city: "Lyon", state: "Auvergne-Rhône-Alpes", postcode: "69001", country: "France", country_code: "fr" },
  extratags: {
    website: "http://www.maison-jacquard.fr/",
    phone: "+33 4 78 00 00 00",
    wheelchair: "yes",
    description: "Pains et patisseries à partir de farine bio",
    opening_hours: "Tu-Sa 07:00-20:30; Su 07:00-18:00",
  },
  namedetails: { name: "Maison Jacquard", "name:en": "Jacquard House" },
  boundingbox: ["45.7688849", "45.7689849", "4.8322204", "4.8323204"],
};

const LYON = {
  osm_type: "relation",
  osm_id: 120965,
  lat: "45.7578137",
  lon: "4.8320114",
  category: "boundary",
  type: "administrative",
  place_rank: 16,
  addresstype: "city",
  name: "Lyon",
  display_name: "Lyon, Métropole de Lyon, Rhône, Auvergne-Rhône-Alpes, France",
  address: { city: "Lyon", state: "Auvergne-Rhône-Alpes", country: "France", country_code: "fr" },
  boundingbox: ["45.7073666", "45.8082628", "4.7718134", "4.8983774"],
};

const REVERSE = {
  place_id: 94309400,
  osm_type: "node",
  osm_id: 2074296493,
  lat: "45.7738064",
  lon: "4.8270403",
  category: "place",
  type: "house",
  place_rank: 30,
  addresstype: "place",
  name: "",
  display_name: "110, Boulevard de la Croix-Rousse, La Croix-Rousse, Lyon 4e Arrondissement, Lyon, France",
  address: { house_number: "110", road: "Boulevard de la Croix-Rousse", city: "Lyon", postcode: "69004", country: "France", country_code: "fr" },
  boundingbox: ["45.7737564", "45.7738564", "4.8269903", "4.8270903"],
};

const PHOTON_REVERSE = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {
        osm_type: "W",
        osm_id: 157709172,
        osm_key: "highway",
        osm_value: "secondary",
        type: "street",
        name: "Boulevard de la Croix-Rousse",
        city: "Lyon",
        state: "Auvergne-Rhône-Alpes",
        country: "France",
        postcode: "69004",
        countrycode: "FR",
      },
      geometry: { type: "Point", coordinates: [4.8272272, 45.7739985] },
    },
  ],
};

const WALK_1 = [
  [45.774, 4.827],
  [45.7725, 4.828],
  [45.771084, 4.829008],
];
const BUS = [
  [45.771084, 4.829008],
  [45.7695, 4.8301],
  [45.76768, 4.831436],
];
const METRO = [
  [45.76732, 4.835989],
  [45.769, 4.85],
  [45.77063, 4.864218],
];

const plan = (extra = {}) => ({
  requestParameters: {},
  debugOutput: { execute_time: 26 },
  from: { name: "START", lat: 45.774, lon: 4.827, vertexType: "NORMAL" },
  to: { name: "END", lat: 45.7606, lon: 4.8597, vertexType: "NORMAL" },
  direct: [],
  itineraries: [
    {
      duration: 1860,
      startTime: "2026-12-20T14:38:00Z",
      endTime: "2026-12-20T15:09:00Z",
      transfers: 1,
      id: "x",
      legs: [
        {
          mode: "WALK",
          from: { name: "START", lat: 45.774, lon: 4.827, tz: "Europe/Paris", departure: "2026-12-20T14:38:00Z", scheduledDeparture: "2026-12-20T14:38:00Z", vertexType: "NORMAL" },
          to: { name: "Jardin des Plantes", stopId: "fr-lyon-tcl_1238", lat: 45.771084, lon: 4.829008, arrival: "2026-12-20T14:45:00Z", scheduledArrival: "2026-12-20T14:45:00Z", vertexType: "TRANSIT" },
          duration: 420,
          startTime: "2026-12-20T14:38:00Z",
          endTime: "2026-12-20T14:45:00Z",
          realTime: false,
          distance: 493.0,
          legGeometry: { points: encode(WALK_1), precision: 6, length: 3 },
          steps: [{ relativeDirection: "DEPART" }],
        },
        {
          mode: "BUS",
          from: { name: "Jardin des Plantes", lat: 45.771084, lon: 4.829008, departure: "2026-12-20T14:46:00Z", scheduledDeparture: "2026-12-20T14:45:00Z", vertexType: "TRANSIT" },
          to: { name: "Terreaux Tobie Robatel", lat: 45.76768, lon: 4.831436, arrival: "2026-12-20T14:48:00Z", scheduledArrival: "2026-12-20T14:47:00Z", vertexType: "TRANSIT" },
          duration: 120,
          startTime: "2026-12-20T14:46:00Z",
          endTime: "2026-12-20T14:48:00Z",
          realTime: true,
          headsign: "Hôtel de Ville L. Pradel",
          routeColor: "83c491",
          routeTextColor: "000000",
          agencyName: "TCL",
          routeShortName: "141",
          routeLongName: "Hôtel de Ville Louis Pradel - Croix Rousse",
          tripId: "secret-trip-id",
          intermediateStops: [{ name: "Croix-Paquet" }],
          legGeometry: { points: encode(BUS, 7), precision: 7, length: 3 },
        },
        {
          mode: "WALK",
          from: { name: "Terreaux Tobie Robatel", lat: 45.76768, lon: 4.831436, vertexType: "TRANSIT" },
          to: { name: "Hôtel de Ville L. Pradel", lat: 45.76732, lon: 4.835989, vertexType: "TRANSIT" },
          duration: 240,
          startTime: "2026-12-20T14:48:00Z",
          endTime: "2026-12-20T14:52:00Z",
          scheduledStartTime: "2026-12-20T14:47:00Z",
          scheduledEndTime: "2026-12-20T14:51:00Z",
          realTime: false,
          cancelled: true,
          legGeometry: { points: "", precision: 6, length: 0 },
        },
        {
          mode: "SUBWAY",
          from: { name: "Hôtel de Ville L. Pradel", lat: 45.76732, lon: 4.835989, departure: "2026-12-20T14:53:00Z", scheduledDeparture: "2026-12-20T14:53:00Z", vertexType: "TRANSIT" },
          to: { name: "Charpennes Charles Hernu", lat: 45.77063, lon: 4.864218, arrival: "2026-12-20T14:58:00Z", scheduledArrival: "2026-12-20T14:58:00Z", vertexType: "TRANSIT" },
          duration: 300,
          startTime: "2026-12-20T14:53:00Z",
          endTime: "2026-12-20T14:58:00Z",
          realTime: false,
          headsign: "Vaulx-en-Velin La Soie",
          routeColor: "E8308A",
          routeTextColor: "not-a-colour",
          agencyName: "TCL",
          routeShortName: "A",
          intermediateStops: [{ name: "Foch" }, { name: "Massena" }],
          legGeometry: { points: encode(METRO), precision: 6, length: 3 },
          alerts: [
            { headerText: "Mouvement social 20/12", descriptionText: "La ligne A ne circule pas jusqu'à 6h du matin." },
            { headerText: "Mouvement social 20/12", descriptionText: "La ligne A ne circule pas jusqu'à 6h du matin." },
          ],
        },
        {
          mode: "WALK",
          from: { name: "Charpennes Charles Hernu", lat: 45.77063, lon: 4.864218, departure: "2026-12-20T14:58:00Z", vertexType: "TRANSIT" },
          to: { name: "END", lat: 45.7606, lon: 4.8597, tz: "Europe/Paris", arrival: "2026-12-20T15:09:00Z", scheduledArrival: "2026-12-20T15:09:00Z", vertexType: "NORMAL" },
          duration: 660,
          startTime: "2026-12-20T14:58:00Z",
          endTime: "2026-12-20T15:09:00Z",
          realTime: false,
          distance: 813.0,
          legGeometry: { points: encode([[45.77063, 4.864218], [45.7606, 4.8597]]), precision: 6, length: 2 },
        },
      ],
    },
  ],
  previousPageCursor: "EARLIER|1",
  nextPageCursor: "LATER|2",
  ...extra,
});

const OWN_OSRM = "https://osrm.example.org/{profile}";

let caches;
const pluginContext = (fetch) => {
  caches = {};
  return { ...fakePluginContext({ fetch }), useCache: (ns) => (caches[ns] ??= memoryCache()) };
};

const setup = (fetch) => {
  resetDirections();
  initDirections(pluginContext(fetch));
  return fetch;
};

const call = (path, query) => callRoute(directionRoutes, "get", path, query);

beforeEach(() => {
  resetConfig();
  resetThrottle();
  resetDirections();
});

afterAll(() => {
  resetConfig();
  resetThrottle();
  resetDirections();
});

describe("polyline", () => {
  test("decodes Google's reference polyline at precision 5 and OSRM's polyline6", () => {
    expect(decodePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@", 5)).toEqual([
      [38.5, -120.2],
      [40.7, -120.95],
      [43.252, -126.453],
    ]);
    expect(decodePolyline(encode(LINE), 6)).toEqual(LINE);
    expect(decodePolyline(encode(BUS, 7), 7)).toEqual(BUS);
  });

  test("never throws on garbage", () => {
    expect(decodePolyline("", 6)).toEqual([]);
    expect(decodePolyline(null, 6)).toEqual([]);
    expect(decodePolyline("~~~~~~~~~~", 6)).toEqual([]);
    expect(decodePolyline(encode([[91, 0]], 6), 6)).toEqual([]);
  });

  test("simplifies a long line under the cap and keeps both ends", () => {
    const wiggly = Array.from({ length: 6000 }, (_, i) => [45 + i * 0.0001, 4.8 + Math.sin(i / 3) * 0.0005]);
    const out = simplify(wiggly, 1500);
    expect(out.length).toBeLessThanOrEqual(1500);
    expect(out.length).toBeGreaterThan(10);
    expect(out[0]).toEqual(wiggly[0]);
    expect(out.at(-1)).toEqual(wiggly.at(-1));
    expect(simplify([[1, 2]], 10)).toEqual([[1, 2]]);
  });

  test("bbox is [south, west, north, east] and length is in metres", () => {
    expect(bboxOf(LINE)).toEqual([45.7606, 4.827, 45.7756, 4.8582]);
    expect(Math.round(lengthM([[45, 4], [45.001, 4]]))).toBe(111);
  });
});

describe("turn-by-turn text", () => {
  const raw = (type, modifier, extra = {}) => ({ type, modifier, exit: 0, bearing: 0, name: "", ref: "", destinations: "", mode: "driving", ...extra });

  test("French instructions", () => {
    const tr = trFor("fr");
    expect(stepText(raw("turn", "right", { name: "Rue X" }), tr, "fr")).toBe("Tournez à droite sur Rue X");
    expect(stepText(raw("roundabout", "right", { exit: 2 }), tr, "fr")).toBe("Au rond-point, prenez la 2e sortie");
    expect(stepText(raw("roundabout", "right", { exit: 1, name: "Quai Y" }), tr, "fr")).toBe("Au rond-point, prenez la 1re sortie sur Quai Y");
    expect(stepText(raw("depart", "", { bearing: 82, name: "Boulevard de la Croix-Rousse" }), tr, "fr")).toBe(
      "Partez vers l’est sur Boulevard de la Croix-Rousse",
    );
    expect(stepText(raw("depart", "", { bearing: 359 }), tr, "fr")).toBe("Partez vers le nord");
    expect(stepText(raw("arrive", "left"), tr, "fr")).toBe("Arrivée à destination, sur la gauche");
    expect(stepText(raw("arrive", ""), tr, "fr")).toBe("Arrivée à destination");
    expect(stepText(raw("end of road", "left", { name: "Rue Z" }), tr, "fr")).toBe("Au bout de la route, tournez à gauche sur Rue Z");
    expect(stepText(raw("fork", "slight right", { destinations: "Villeurbanne" }), tr, "fr")).toBe("À l’embranchement, restez à droite sur Villeurbanne");
    expect(stepText(raw("new name", "straight", { name: "Rue Garibaldi" }), tr, "fr")).toBe("Continuez sur Rue Garibaldi");
    expect(stepText(raw("new name", "straight"), tr, "fr")).toBe("Continuez tout droit");
    expect(stepText(raw("continue", "uturn"), tr, "fr")).toBe("Faites demi-tour");
    expect(stepText(raw("merge", "slight left", { ref: "A 7" }), tr, "fr")).toBe("Rejoignez A 7");
    expect(stepText(raw("off ramp", "slight right", { destinations: "Marseille" }), tr, "fr")).toBe("Prenez la sortie vers Marseille");
    expect(stepText(raw("turn", "left", { mode: "ferry", name: "Bac de Loire" }), tr, "fr")).toBe("Prenez le ferry Bac de Loire");
  });

  test("English instructions", () => {
    const tr = trFor("en");
    expect(stepText(raw("turn", "sharp left", { name: "Rue X", ref: "D 7" }), tr, "en")).toBe("Turn sharp left onto Rue X (D 7)");
    expect(stepText(raw("roundabout", "right", { exit: 2 }), tr, "en")).toBe("At the roundabout, take the 2nd exit");
    expect(stepText(raw("rotary", "right", { exit: 3, name: "Quai Y" }), tr, "en")).toBe("At the roundabout, take the 3rd exit onto Quai Y");
    expect(stepText(raw("roundabout", "right", { exit: 11 }), tr, "en")).toBe("At the roundabout, take the 11th exit");
    expect(stepText(raw("roundabout", "right"), tr, "en")).toBe("Enter the roundabout");
    expect(stepText(raw("depart", "", { bearing: 225 }), tr, "en")).toBe("Head southwest");
    expect(stepText(raw("arrive", "right"), tr, "en")).toBe("Arrive at your destination, on the right");
    expect(stepText(raw("on ramp", "right"), tr, "en")).toBe("Take the ramp");
    expect(stepText(raw("continue", "slight left", { name: "Quai Z" }), tr, "en")).toBe("Keep left onto Quai Z");
    expect(stepText(raw("roundabout turn", "left"), tr, "en")).toBe("At the roundabout, turn left");
    expect(stepText(raw("something new", "slight right"), tr, "en")).toBe("Turn slightly right");
  });

  test("maneuver names for the icons", () => {
    const m = (type, modifier) => maneuverOf({ type, modifier });
    expect(m("depart")).toBe("depart");
    expect(m("arrive", "left")).toBe("arrive");
    expect(m("turn", "right")).toBe("turn-right");
    expect(m("turn", "slight left")).toBe("turn-slight-left");
    expect(m("end of road", "sharp right")).toBe("turn-sharp-right");
    expect(m("continue", "uturn")).toBe("uturn");
    expect(m("new name", "straight")).toBe("straight");
    expect(m("roundabout", "right")).toBe("roundabout");
    expect(m("exit rotary", "right")).toBe("roundabout");
    expect(m("fork", "slight left")).toBe("fork-left");
    expect(m("off ramp", "right")).toBe("ramp-right");
    expect(m("merge", "slight left")).toBe("merge");
  });

  test("every directions key exists in French and English", () => {
    const keys = (obj, prefix = "") => Object.entries(obj).flatMap(([k, v]) => (typeof v === "object" ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
    const en = keys(bank[NS].directions);
    expect(en.length).toBeGreaterThan(30);
    expect(keys(fr[NS].directions).sort()).toEqual(en.sort());
  });
});

describe("GET /route", () => {
  test("is part of the plugin's routes, rate limited, like the other direction routes", () => {
    for (const path of ["/route", "/transit", "/geocode", "/reverse"]) {
      const route = routes.find((r) => r.path === path && r.method === "get");
      expect(route).toBeTruthy();
      expect(route.rateLimit).toBe(true);
    }
  });

  test.each([
    [{}],
    [{ from: "45.774,4.827" }],
    [{ from: "45.774,4.827", to: "91,4.8" }],
    [{ from: "45.774,4.827", to: "45.76,181" }],
    [{ from: "45.774;4.827", to: "45.76,4.85" }],
    [{ from: "lyon", to: "45.76,4.85" }],
    [{ from: "45.774,4.827", to: "45.76,4.85", mode: "plane" }],
    [{ from: "45.774,4.827", to: "45.76,4.85", mode: "CAR" }],
    [{ from: `45.${"1".repeat(80)},4.8`, to: "45.76,4.85" }],
  ])("refuses bad parameters %p", async (query) => {
    const fetch = setup(fakeFetch([]));
    expect(await call("/route", query)).toEqual({ status: 400, body: { ok: false, error: "bad-request" } });
    expect(fetch.calls.length).toBe(0);
  });

  test("car: up to three routes from FOSSGIS, decoded, with French steps", async () => {
    const fetch = setup(fakeFetch([[/routed-car/, OSRM_OK]]));
    const { status, body } = await call("/route", { from: "45.77401,4.82702", to: "45.7606,4.8597", mode: "car", lang: "fr" });
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.mode).toBe("car");
    expect(body.routes.length).toBe(3);
    const [best] = body.routes;
    expect(best.distance).toBe(6147);
    expect(best.duration).toBe(789);
    expect(best.summary).toBe("Boulevard des Canuts, Rue Garibaldi");
    expect(best.geometry).toEqual(LINE);
    expect(best.bbox).toEqual([45.7606, 4.827, 45.7756, 4.8582]);
    expect(best.steps.map((s) => s.text)).toEqual([
      "Partez vers l’est sur Boulevard de la Croix-Rousse",
      "Tournez à droite sur Rue Villeneuve",
      "Au rond-point, prenez la 2e sortie sur Boulevard des Canuts",
      "Au bout de la route, tournez à gauche",
      "À l’embranchement, restez à droite sur Villeurbanne",
      "Arrivée à destination, sur la droite",
    ]);
    expect(best.steps[1]).toEqual({ text: "Tournez à droite sur Rue Villeneuve", distance: 231, duration: 37, at: [45.7741, 4.8286], maneuver: "turn-right" });
    expect(best.steps.map((s) => s.maneuver)).toEqual(["depart", "turn-right", "roundabout", "turn-left", "fork-right", "arrive"]);
    expect(body.attribution).toEqual({ text: "OSRM · FOSSGIS", href: "https://routing.openstreetmap.de/about.html", fix: "https://www.openstreetmap.org/fixthemap" });

    const url = new URL(fetch.calls[0].url);
    expect(url.host).toBe("routing.openstreetmap.de");
    expect(url.pathname).toBe("/routed-car/route/v1/driving/4.82700,45.77400;4.85970,45.76060");
    expect(Object.fromEntries(url.searchParams)).toEqual({ overview: "full", geometries: "polyline6", steps: "true", alternatives: "true" });
    expect(fetch.calls[0].init.headers["User-Agent"]).toMatch(UA);
    expect(fetch.calls[0].init.signal).toBeInstanceOf(AbortSignal);
  });

  test("foot and bike: one route, no alternatives, English by default", async () => {
    const fetch = setup(fakeFetch([[/routed-foot/, OSRM_OK]]));
    const { body } = await call("/route", { from: "45.774,4.827", to: "45.764,4.8357", mode: "foot" });
    expect(body.routes.length).toBe(1);
    expect(body.routes[0].steps[0].text).toBe("Head east on Boulevard de la Croix-Rousse");
    expect(body.routes[0].steps.at(-1).text).toBe("Arrive at your destination, on the right");
    const url = new URL(fetch.calls[0].url);
    expect(url.pathname.startsWith("/routed-foot/route/v1/foot/")).toBe(true);
    expect(url.searchParams.has("alternatives")).toBe(false);

    resetDirections();
    const bike = setup(fakeFetch([[/routed-bike\/route\/v1\/bike\//, OSRM_OK]]));
    const res = await call("/route", { from: "45.774,4.827", to: "45.764,4.8357", mode: "bike", lang: "en-GB" });
    expect(res.body.routes.length).toBe(1);
    expect(bike.calls.length).toBe(1);
  });

  test("caches routes for an hour on rounded coordinates, and localises each answer", async () => {
    configure({ routingUrl: OWN_OSRM });
    const fetch = setup(fakeFetch([[/osrm\.example\.org/, OSRM_OK]]));
    const fr1 = await call("/route", { from: "45.77401,4.82702", to: "45.7606,4.8597", lang: "fr" });
    const en1 = await call("/route", { from: "45.774012,4.827021", to: "45.76059,4.85971", lang: "en" });
    expect(fetch.calls.length).toBe(1);
    expect(fr1.body.routes[0].steps[1].text).toBe("Tournez à droite sur Rue Villeneuve");
    expect(en1.body.routes[0].steps[1].text).toBe("Turn right onto Rue Villeneuve");
    await call("/route", { from: "45.77401,4.82702", to: "45.7606,4.8597", mode: "foot" });
    expect(fetch.calls.length).toBe(2);
  });

  test("an own OSRM server: its URL, plain OSRM credit, no waiting between requests", async () => {
    configure({ routingUrl: OWN_OSRM });
    const fetch = setup(fakeFetch([[/osrm\.example\.org/, OSRM_OK]]));
    const t0 = Date.now();
    await call("/route", { from: "45.774,4.827", to: "45.76,4.85", mode: "car" });
    const { body } = await call("/route", { from: "45.774,4.827", to: "45.75,4.85", mode: "bike" });
    expect(Date.now() - t0).toBeLessThan(500);
    expect(fetch.calls.map((c) => new URL(c.url).pathname)).toEqual([
      "/car/route/v1/driving/4.82700,45.77400;4.85000,45.76000",
      "/bike/route/v1/bike/4.82700,45.77400;4.85000,45.75000",
    ]);
    expect(body.attribution).toEqual({ text: "OSRM", href: "https://project-osrm.org/", fix: "https://www.openstreetmap.org/fixthemap" });
  });

  test("waits a second between two requests to the public server", async () => {
    const fetch = setup(fakeFetch([[/routed-/, OSRM_OK]]));
    const t0 = Date.now();
    await call("/route", { from: "45.774,4.827", to: "45.76,4.85", mode: "foot" });
    await call("/route", { from: "45.774,4.827", to: "45.75,4.85", mode: "foot" });
    expect(fetch.calls.length).toBe(2);
    expect(Date.now() - t0).toBeGreaterThanOrEqual(950);
  });

  test("the throttle answers busy past its queue", async () => {
    const take = makeThrottle(50);
    const queued = [take(20), take(20), take(20)];
    await expect(take(20)).rejects.toMatchObject({ code: "busy" });
    await Promise.all(queued);
    take.reset();
    await take(20);
  });

  test("no route, a busy upstream and a broken upstream", async () => {
    configure({ routingUrl: OWN_OSRM });
    setup(fakeFetch([[/osrm/, new Response(JSON.stringify({ code: "NoRoute", message: "Impossible route" }), { status: 400 })]]));
    expect(await call("/route", { from: "45.774,4.827", to: "40.7,-74" })).toEqual({ status: 404, body: { ok: false, error: "not-found" } });

    setup(fakeFetch([[/osrm/, new Response("slow down", { status: 429 })]]));
    expect(await call("/route", { from: "45.774,4.827", to: "45.7,4.8" })).toEqual({ status: 429, body: { ok: false, error: "busy" } });

    setup(fakeFetch([[/osrm/, new Response("<html>", { status: 500 })]]));
    expect(await call("/route", { from: "45.774,4.827", to: "45.71,4.8" })).toEqual({ status: 502, body: { ok: false, error: "upstream" } });

    setup(fakeFetch([[/osrm/, { code: "Ok", routes: [{ geometry: "", legs: [] }] }]]));
    expect((await call("/route", { from: "45.774,4.827", to: "45.72,4.8" })).status).toBe(404);

    setup(
      fakeFetch([
        [
          /osrm/,
          () => {
            throw new Error("socket hang up");
          },
        ],
      ]),
    );
    expect(await call("/route", { from: "45.774,4.827", to: "45.73,4.8" })).toEqual({ status: 502, body: { ok: false, error: "upstream" } });
  });
});

describe("GET /transit", () => {
  const iso = (ms) => new Date(Date.now() + ms).toISOString();

  test("is off when the admin turned public transport off", async () => {
    configure({ transit: false });
    const fetch = setup(fakeFetch([]));
    expect(await call("/transit", { from: "45.774,4.827", to: "45.7606,4.8597" })).toEqual({ status: 404, body: { ok: false, error: "disabled" } });
    expect(fetch.calls.length).toBe(0);
  });

  test.each([
    [{ from: "45.774,4.827" }],
    [{ from: "45.774,4.827", to: "nowhere" }],
    [{ from: "45.774,4.827", to: "45.76,4.85", time: "tomorrow" }],
    [{ from: "45.774,4.827", to: "45.76,4.85", time: "2026-12-20T15:30" }],
    [{ from: "45.774,4.827", to: "45.76,4.85", time: "2099-12-20T15:30:00Z" }],
    [{ from: "45.774,4.827", to: "45.76,4.85", arriveBy: "maybe" }],
  ])("refuses bad parameters %p", async (query) => {
    const fetch = setup(fakeFetch([]));
    expect(await call("/transit", query)).toEqual({ status: 400, body: { ok: false, error: "bad-request" } });
    expect(fetch.calls.length).toBe(0);
  });

  test("slims Transitous journeys down to what the panel shows, in French", async () => {
    const fetch = setup(fakeFetch([[/api\.transitous\.org\/api\/v6\/plan/, plan()]]));
    const { status, body } = await call("/transit", { from: "45.774,4.827", to: "45.7606,4.8597", lang: "fr" });
    expect(status).toBe(200);
    expect(body.attribution).toEqual({ text: "Transitous", href: "https://transitous.org/sources/" });
    expect(body.itineraries.length).toBe(1);
    const [it] = body.itineraries;
    expect(it).toMatchObject({ duration: 1860, start: "2026-12-20T14:38:00.000Z", end: "2026-12-20T15:09:00.000Z", transfers: 1, tz: "Europe/Paris" });
    expect(it.walk).toBe(493 + 813 + Math.round(lengthM([[45.76768, 4.83144], [45.76732, 4.83599]])));
    expect(it.legs.map((l) => l.mode)).toEqual(["WALK", "BUS", "WALK", "SUBWAY", "WALK"]);
    const [walk, bus, transfer, metro, last] = it.legs;
    expect(walk.from.name).toBe("Départ");
    expect(last.to.name).toBe("Arrivée");
    expect(walk).toMatchObject({ line: "", color: "", headsign: "", agency: "", stops: 0, distance: 493, realtime: false });
    expect(walk.geometry).toEqual(WALK_1.map(([a, b]) => [Math.round(a * 1e5) / 1e5, Math.round(b * 1e5) / 1e5]));
    expect(bus).toEqual({
      mode: "BUS",
      line: "141",
      color: "#83c491",
      textColor: "#000000",
      headsign: "Hôtel de Ville L. Pradel",
      agency: "TCL",
      from: { name: "Jardin des Plantes", time: "2026-12-20T14:46:00.000Z", scheduled: "2026-12-20T14:45:00.000Z", at: [45.77108, 4.82901] },
      to: { name: "Terreaux Tobie Robatel", time: "2026-12-20T14:48:00.000Z", scheduled: "2026-12-20T14:47:00.000Z", at: [45.76768, 4.83144] },
      duration: 120,
      distance: Math.round(lengthM(BUS)),
      stops: 1,
      realtime: true,
      geometry: BUS.map(([a, b]) => [Math.round(a * 1e5) / 1e5, Math.round(b * 1e5) / 1e5]),
    });
    expect(transfer.from.time).toBe("2026-12-20T14:48:00.000Z");
    expect(transfer.to.scheduled).toBe("2026-12-20T14:51:00.000Z");
    expect(transfer.cancelled).toBeUndefined();
    expect(transfer.geometry).toEqual([]);
    expect(metro).toMatchObject({ line: "A", color: "#e8308a", textColor: "", stops: 2 });
    expect(metro.alerts).toEqual([{ title: "Mouvement social 20/12", text: "La ligne A ne circule pas jusqu'à 6h du matin." }]);
    expect(JSON.stringify(body)).not.toContain("secret-trip-id");

    const url = new URL(fetch.calls[0].url);
    expect(Object.fromEntries(url.searchParams)).toEqual({ fromPlace: "45.77400,4.82700", toPlace: "45.76060,4.85970", numItineraries: "3", language: "fr" });
    expect(fetch.calls[0].init.headers["User-Agent"]).toMatch(UA);
  });

  test("departure and arrival times go to MOTIS, rounded to the minute; English names by default", async () => {
    const fetch = setup(fakeFetch([[/transitous/, plan()]]));
    const time = iso(3 * 60 * 60 * 1000);
    const { body } = await call("/transit", { from: "45.774,4.827", to: "45.7606,4.8597", time, arriveBy: "1" });
    expect(body.itineraries[0].legs[0].from.name).toBe("Start");
    const params = new URL(fetch.calls[0].url).searchParams;
    expect(params.get("arriveBy")).toBe("true");
    expect(params.get("time")).toBe(new Date(Math.floor(Date.parse(time) / 60000) * 60000).toISOString());
    expect(params.get("language")).toBe("en");

    resetDirections();
    const inFiveHours = Date.now() + 5 * 60 * 60 * 1000;
    const withOffset = `${new Date(inFiveHours + 60 * 60 * 1000).toISOString().slice(0, 19)}+01:00`;
    await call("/transit", { from: "45.774,4.827", to: "45.7606,4.8597", time: withOffset });
    expect(fetch.calls.length).toBe(2);
    const second = new URL(fetch.calls[1].url).searchParams;
    expect(second.has("arriveBy")).toBe(false);
    expect(second.get("time")).toBe(new Date(Math.floor(inFiveHours / 60000) * 60000).toISOString());
  });

  test("arriveBy needs a time", async () => {
    const fetch = setup(fakeFetch([[/transitous/, plan()]]));
    await call("/transit", { from: "45.774,4.827", to: "45.7606,4.8597", arriveBy: "true" });
    expect(new URL(fetch.calls[0].url).searchParams.has("arriveBy")).toBe(false);
  });

  test("caches journeys for two minutes", async () => {
    const fetch = setup(fakeFetch([[/transitous/, plan()]]));
    await call("/transit", { from: "45.774,4.827", to: "45.7606,4.8597" });
    await call("/transit", { from: "45.77401,4.82699", to: "45.7606,4.8597" });
    expect(fetch.calls.length).toBe(1);
    expect(caches["ext:test-plugin:transit"]).toBeTruthy();
  });

  test(`stops at ${DAILY_QUOTA} Transitous requests a day with a quota error`, async () => {
    const fetch = setup(fakeFetch([[/transitous/, plan()]]));
    await caches["ext:test-plugin:transit-quota"].set(new Date().toISOString().slice(0, 10), DAILY_QUOTA - 1);
    expect((await call("/transit", { from: "45.774,4.827", to: "45.7606,4.8597" })).status).toBe(200);
    expect(await call("/transit", { from: "45.774,4.827", to: "45.75,4.85" })).toEqual({ status: 503, body: { ok: false, error: "quota" } });
    expect(fetch.calls.length).toBe(1);
    expect(await caches["ext:test-plugin:transit-quota"].get(new Date().toISOString().slice(0, 10))).toBe(DAILY_QUOTA);
  });

  test("an own MOTIS server has no quota and its own credit", async () => {
    configure({ transitUrl: "https://motis.example.org" });
    const fetch = setup(fakeFetch([[/motis\.example\.org\/api\/v6\/plan/, plan()]]));
    await caches["ext:test-plugin:transit-quota"].set(new Date().toISOString().slice(0, 10), DAILY_QUOTA);
    const { status, body } = await call("/transit", { from: "45.774,4.827", to: "45.7606,4.8597" });
    expect(status).toBe(200);
    expect(body.attribution).toEqual({ text: "MOTIS", href: "https://github.com/motis-project/motis" });
    expect(fetch.calls.length).toBe(1);
  });

  test("direct walks count as journeys; nothing found and broken answers", async () => {
    const direct = plan({ itineraries: [], direct: [{ duration: 600, startTime: "2026-12-20T14:38:00Z", endTime: "2026-12-20T14:48:00Z", transfers: 0, legs: [plan().itineraries[0].legs[0]] }] });
    setup(fakeFetch([[/transitous/, direct]]));
    const { body } = await call("/transit", { from: "45.774,4.827", to: "45.771,4.829" });
    expect(body.itineraries.length).toBe(1);
    expect(body.itineraries[0].legs.map((l) => l.mode)).toEqual(["WALK"]);

    setup(fakeFetch([[/transitous/, plan({ itineraries: [] })]]));
    expect(await call("/transit", { from: "45.774,4.827", to: "45.5,4.8" })).toEqual({ status: 404, body: { ok: false, error: "not-found" } });

    setup(fakeFetch([[/transitous/, new Response("oops", { status: 500 })]]));
    expect(await call("/transit", { from: "45.774,4.827", to: "45.6,4.8" })).toEqual({ status: 502, body: { ok: false, error: "upstream" } });
  });
});

describe("places and routes for the AI tools", () => {
  test("places come back short, with an address and the OSM id", async () => {
    configure({ geocoderUrl: "https://nominatim.example.org/", geocoderIntervalMs: "0" });
    setup(fakeFetch([[/nominatim\.example\.org\/search/, [NOMINATIM_PLACE]]]));
    const places = await findPlaces("maison jacquard lyon", { lang: "fr", limit: 2 });
    expect(places).toEqual([{ name: "Maison Jacquard", addr: expect.stringContaining("Lyon"), lat: 45.7689349, lon: 4.8322704, osm: "node/4226401593", cat: "shop", type: "bakery" }]);
    expect(await findPlaces("a")).toEqual([]);
  });

  test("a route geocodes both ends and returns the best route's distance and time", async () => {
    configure({ geocoderUrl: "https://nominatim.example.org/", geocoderIntervalMs: "0", routingUrl: OWN_OSRM });
    const fetch = setup(fakeFetch([[/nominatim\.example\.org\/search/, [NOMINATIM_PLACE]], [/osrm\.example\.org/, OSRM_OK]]));
    const found = await routeBetween({ from: "maison jacquard", to: "lyon", mode: "bike", lang: "en" });
    expect(found.route).toEqual({ distance: 6147, duration: 789, summary: "Boulevard des Canuts, Rue Garibaldi" });
    expect(found.from.name).toBe("Maison Jacquard");
    expect(fetch.calls.some((c) => c.url.includes("osrm.example.org/bike"))).toBe(true);
    expect((await routeBetween({ from: "a", to: "b", mode: "plane" })).route).toBe(null);
  });
});

describe("GET /geocode", () => {
  const ownNominatim = () => configure({ geocoderUrl: "https://nominatim.example.org/", geocoderIntervalMs: "0" });

  test.each([[{}], [{ q: "a" }], [{ q: "x".repeat(201) }], [{ q: "lyon", near: "here" }], [{ q: "lyon", near: "45.7,200" }], [{ q: "lyon", complete: "yes" }]])(
    "refuses bad parameters %p",
    async (query) => {
      const fetch = setup(fakeFetch([]));
      expect(await call("/geocode", query)).toEqual({ status: 400, body: { ok: false, error: "bad-request" } });
      expect(fetch.calls.length).toBe(0);
    },
  );

  test("finds places for the From/To fields, with a localised kind and an OSM id", async () => {
    ownNominatim();
    const fetch = setup(fakeFetch([[/nominatim\.example\.org\/search/, [NOMINATIM_PLACE, LYON, NOMINATIM_PLACE, NOMINATIM_PLACE, NOMINATIM_PLACE, NOMINATIM_PLACE]]]));
    const { status, body } = await call("/geocode", { q: "maison jacquard", lang: "fr", near: "45.77,4.83" });
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.autocomplete).toBe(true);
    expect(body.places.length).toBe(5);
    expect(body.places[0]).toEqual({ name: "Maison Jacquard", label: "Place des Capucins, Lyon, France", at: [45.768935, 4.83227], osm: "node/4226401593", kind: "Boulangerie", icon: "bakery", group: "food" });
    expect(body.places[1]).toEqual({ name: "Lyon", label: "Auvergne-Rhône-Alpes, France", at: [45.757814, 4.832011], osm: "relation/120965", kind: "Ville", icon: "place", group: "generic" });
    const url = new URL(fetch.calls[0].url);
    expect(url.searchParams.get("limit")).toBe("5");
    expect(url.searchParams.get("accept-language")).toBe("fr");
    expect(url.searchParams.get("viewbox")).toBeTruthy();
    expect(url.searchParams.has("bounded")).toBe(false);
    expect(fetch.calls[0].init.headers["User-Agent"]).toMatch(UA);

    const en = await call("/geocode", { q: "maison jacquard", lang: "en", near: "45.77,4.83" });
    expect(en.body.places[0].kind).toBe("Bakery");
    expect(fetch.calls.length).toBe(2);
    expect(new URL(fetch.calls[1].url).searchParams.has("accept-language")).toBe(false);
  });

  test("uses the place cache: the same search twice asks once", async () => {
    ownNominatim();
    const fetch = setup(fakeFetch([[/nominatim\.example\.org/, [NOMINATIM_PLACE]]]));
    await call("/geocode", { q: "maison jacquard" });
    await call("/geocode", { q: "maison  jacquard " });
    expect(fetch.calls.length).toBe(1);
  });

  test("no search-as-you-type on the public Nominatim server, whose policy forbids it", async () => {
    const fetch = setup(fakeFetch([[/nominatim\.openstreetmap\.org/, [NOMINATIM_PLACE]]]));
    expect(await call("/geocode", { q: "maison jac", complete: "1" })).toEqual({ status: 200, body: { ok: true, places: [], autocomplete: false } });
    expect(fetch.calls.length).toBe(0);
    const { body } = await call("/geocode", { q: "maison jacquard" });
    expect(body.places[0].osm).toBe("node/4226401593");
    expect(body.autocomplete).toBe(false);
  });

  test("Photon allows search-as-you-type and biases towards the point", async () => {
    configure({ geocoder: "photon", geocoderUrl: "https://photon.example.org", geocoderIntervalMs: "0" });
    const fetch = setup(fakeFetch([[/photon\.example\.org\/api\//, PHOTON_REVERSE]]));
    expect((await call("/geocode", { q: "bo", complete: "1" })).body).toEqual({ ok: true, places: [], autocomplete: true });
    const { body } = await call("/geocode", { q: "boulevard de la croix", complete: "1", near: "45.7712,4.8301" });
    expect(body.places[0]).toEqual({ name: "Boulevard de la Croix-Rousse", label: "Lyon, France", at: [45.773998, 4.827227], osm: "way/157709172", kind: "Road", icon: "place", group: "generic" });
    const url = new URL(fetch.calls[0].url);
    expect(url.searchParams.get("lat")).toBe("45.77000");
    expect(url.searchParams.get("lon")).toBe("4.83000");
    expect(url.searchParams.has("bbox")).toBe(false);
  });

  test("a broken server answers upstream", async () => {
    ownNominatim();
    setup(fakeFetch([[/nominatim/, new Response("", { status: 503 })]]));
    expect(await call("/geocode", { q: "lyon" })).toEqual({ status: 502, body: { ok: false, error: "upstream" } });
  });
});

describe("GET /reverse", () => {
  test.each([[{}], [{ at: "45.77" }], [{ at: "-91,4" }], [{ at: "abc,def" }]])("refuses bad parameters %p", async (query) => {
    const fetch = setup(fakeFetch([]));
    expect(await call("/reverse", query)).toEqual({ status: 400, body: { ok: false, error: "bad-request" } });
    expect(fetch.calls.length).toBe(0);
  });

  test("what's here, from Nominatim", async () => {
    const fetch = setup(fakeFetch([[/nominatim\.openstreetmap\.org\/reverse/, REVERSE]]));
    const { status, body } = await call("/reverse", { at: "45.77401,4.82702", lang: "fr" });
    expect(status).toBe(200);
    expect(body).toEqual({
      ok: true,
      place: { name: "110 Boulevard de la Croix-Rousse", label: "Lyon, France", at: [45.773806, 4.82704], osm: "node/2074296493", kind: "Adresse", icon: "place", group: "generic" },
    });
    const url = new URL(fetch.calls[0].url);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      lat: "45.77401",
      lon: "4.82702",
      format: "jsonv2",
      addressdetails: "1",
      extratags: "1",
      zoom: "18",
      "accept-language": "fr",
    });
    expect(fetch.calls[0].init.headers["User-Agent"]).toMatch(UA);
  });

  test("nothing there, Photon, and a broken server", async () => {
    setup(fakeFetch([[/reverse/, { error: "Unable to geocode" }]]));
    expect(await call("/reverse", { at: "45.0,-30.0" })).toEqual({ status: 404, body: { ok: false, error: "not-found" } });

    configure({ geocoder: "photon" });
    resetThrottle();
    const fetch = setup(fakeFetch([[/photon\.komoot\.io\/reverse/, PHOTON_REVERSE]]));
    const { body } = await call("/reverse", { at: "45.774,4.827", lang: "fr" });
    expect(body.place.osm).toBe("way/157709172");
    expect(new URL(fetch.calls[0].url).searchParams.get("lang")).toBe("fr");

    resetThrottle();
    setup(fakeFetch([[/reverse/, new Response("", { status: 500 })]]));
    expect((await call("/reverse", { at: "45.775,4.827" })).status).toBe(502);
  });
});

describe("lookupOsm and OSM ids", () => {
  test("one place with every tag Nominatim knows", async () => {
    const fetch = fakeFetch([[/nominatim\.openstreetmap\.org\/lookup/, [NOMINATIM_PLACE]]]);
    const cache = memoryCache();
    const place = await lookupOsm("node/4226401593", { fetch, cache, lang: "fr" });
    expect(place).toMatchObject({
      osm: "node/4226401593",
      osmType: "node",
      osmId: "4226401593",
      name: "Maison Jacquard",
      lat: 45.7689349,
      lon: 4.8322704,
      cat: "shop",
      type: "bakery",
      addr: "Place des Capucins",
      city: "Lyon",
      postcode: "69001",
      country: "France",
      cc: "fr",
      hours: "Tu-Sa 07:00-20:30; Su 07:00-18:00",
      phone: "+33 4 78 00 00 00",
      website: "http://www.maison-jacquard.fr/",
    });
    expect(place.tags).toEqual({
      name: "Maison Jacquard",
      "name:en": "Jacquard House",
      website: "http://www.maison-jacquard.fr/",
      phone: "+33 4 78 00 00 00",
      wheelchair: "yes",
      description: "Pains et patisseries à partir de farine bio",
      opening_hours: "Tu-Sa 07:00-20:30; Su 07:00-18:00",
      shop: "bakery",
    });
    expect(place.addressParts.suburb).toBe("Terreaux");
    const url = new URL(fetch.calls[0].url);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      osm_ids: "N4226401593",
      format: "jsonv2",
      addressdetails: "1",
      extratags: "1",
      namedetails: "1",
      "accept-language": "fr",
    });
    expect(fetch.calls[0].init.headers["User-Agent"]).toMatch(UA);
    expect(await lookupOsm("node/4226401593", { fetch, cache, lang: "fr-FR" })).toEqual(place);
    expect(fetch.calls.length).toBe(1);
  });

  test("refuses anything but node/way/relation ids, without asking", async () => {
    const fetch = fakeFetch([]);
    for (const id of ["", "node/", "node/abc", "node/0", "area/12", "way/1/2", "relation/1234567890123456", " node/1"]) {
      expect(await lookupOsm(id, { fetch, cache: memoryCache() })).toBeNull();
    }
    expect(fetch.calls.length).toBe(0);
  });

  test("ways and relations, missing objects, and Photon instances", async () => {
    configure({ geocoderUrl: "https://nominatim.example.org", geocoderIntervalMs: "0" });
    const fetch = fakeFetch([
      [/osm_ids=W42/, [{ ...NOMINATIM_PLACE, osm_type: "way", osm_id: 42 }]],
      [/osm_ids=R43/, []],
    ]);
    expect((await lookupOsm("way/42", { fetch, cache: memoryCache() })).osm).toBe("way/42");
    expect(await lookupOsm("relation/43", { fetch, cache: memoryCache() })).toBeNull();
    expect(new URL(fetch.calls[0].url).host).toBe("nominatim.example.org");

    configure({ geocoder: "photon", geocoderUrl: "https://photon.example.org" });
    resetThrottle();
    const publicServer = fakeFetch([[/nominatim\.openstreetmap\.org\/lookup/, [NOMINATIM_PLACE]]]);
    expect((await lookupOsm("node/4226401593", { fetch: publicServer, cache: memoryCache() })).osm).toBe("node/4226401593");
  });

  test("search results carry their OSM id too", async () => {
    configure({ geocoderUrl: "https://nominatim.example.org", geocoderIntervalMs: "0" });
    const fetch = fakeFetch([[/nominatim\.example\.org\/search/, [NOMINATIM_PLACE]]]);
    const { places } = await lookup({ fetch, cache: memoryCache() }, parseQuery("maison jacquard"));
    expect(places[0].osm).toBe("node/4226401593");
  });
});
