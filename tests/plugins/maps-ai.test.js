import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, memoryCache, readLocale } from "../helpers.js";
import { configure, resetConfig } from "../../plugins/trankil-maps/lib/config.js";
import { resetThrottle } from "../../plugins/trankil-maps/lib/geocode.js";
import { resetDirections } from "../../plugins/trankil-maps/lib/directions/routes.js";

const { slot, bank } = await loadPlugin("trankil-maps");
const fr = await readLocale("trankil-maps", "fr");
const OWN_OSRM = "https://osrm.example.org/{profile}";

const encode = (points) => {
  const chunk = (value) => {
    let v = value < 0 ? ~(value << 1) : value << 1;
    let s = "";
    while (v >= 0x20) {
      s += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    return s + String.fromCharCode(v + 63);
  };
  let last = [0, 0];
  return points
    .map(([lat, lon]) => {
      const next = [Math.round(lat * 1e6), Math.round(lon * 1e6)];
      const out = chunk(next[0] - last[0]) + chunk(next[1] - last[1]);
      last = next;
      return out;
    })
    .join("");
};

const JACQUARD = {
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
  address: { shop: "Maison Jacquard", road: "Place des Capucins", suburb: "Terreaux", city: "Lyon", postcode: "69001", country: "France", country_code: "fr" },
};

const BELLECOUR = {
  osm_type: "way",
  osm_id: 24690848,
  lat: "45.7578",
  lon: "4.8320",
  category: "place",
  type: "square",
  place_rank: 25,
  addresstype: "square",
  name: "Place Bellecour",
  display_name: "Place Bellecour, Bellecour, Lyon 2e Arrondissement, Lyon, France",
  address: { square: "Place Bellecour", city: "Lyon", postcode: "69002", country: "France", country_code: "fr" },
};

const OSRM_OK = {
  code: "Ok",
  routes: [
    {
      distance: 1834.6,
      duration: 412.2,
      geometry: encode([
        [45.76893, 4.83227],
        [45.7578, 4.832],
      ]),
      legs: [{ summary: "Rue de la République", distance: 1834.6, duration: 412.2, steps: [] }],
    },
  ],
  waypoints: [],
};

const nominatim = (more = []) =>
  fakeFetch([[/nominatim\.example\.org\/search\?q=maison\+jacquard/i, [JACQUARD]], [/nominatim\.example\.org\/search\?q=bellecour/i, [BELLECOUR]], [/nominatim\.example\.org\/search/, []], ...more]);

const toolsWith = async (fetch) => {
  const caches = {};
  return (await aiToolsOf(slot, { ...fakePluginContext({ fetch }), useCache: (ns) => (caches[ns] ??= memoryCache()) })).tools;
};

beforeEach(() => {
  resetConfig();
  resetThrottle();
  resetDirections();
  configure({ geocoderUrl: "https://nominatim.example.org/", geocoderIntervalMs: "0", routingUrl: OWN_OSRM });
});

afterAll(() => {
  resetConfig();
  resetThrottle();
  resetDirections();
});

describe("trankil-maps: tools for AI mode", () => {
  test("offers find_place and route in the maps group, always available", async () => {
    const tools = await toolsWith(nominatim());
    expect(Object.keys(tools)).toEqual(["find_place", "route"]);
    for (const tool of Object.values(tools)) {
      expect(tool.group).toBe("maps");
      expect(tool.available).toBeUndefined();
    }
    expect(tools.find_place.call({ query: "Musée d'Orsay Paris" })).toBe(`maps.place("Musée d'Orsay Paris")`);
    expect(tools.route.call({ from: "Lyon", to: "Paris" })).toBe('maps.route("Lyon", "Paris")');
    expect(tools.route.call({ from: "Lyon", to: "Paris", mode: "bike" })).toBe('maps.route("Lyon", "Paris", "bike")');
    expect(tools.route.call({ from: "Lyon", to: "Paris", mode: "plane" })).toBe('maps.route("Lyon", "Paris")');
  });

  test("find_place gives the address and coordinates, with the OpenStreetMap page as source", async () => {
    const fetch = nominatim();
    const tools = await toolsWith(fetch);
    const out = await tools.find_place.run({ query: "Maison Jacquard Lyon" }, aiContext({ lang: "fr" }));
    expect(fetch.calls[0].url).toContain("accept-language=fr");
    expect(out.text).toBe("On OpenStreetMap:\nMaison Jacquard, Place des Capucins, Lyon, France (shop bakery; 45.76893, 4.83227)");
    expect(out.summary).toBe("Maison Jacquard, Place des Capucins, Lyon, France");
    expect(out.sources).toEqual([
      {
        title: "Maison Jacquard - OpenStreetMap",
        url: "https://www.openstreetmap.org/node/4226401593",
        snippet: "Maison Jacquard, Place des Capucins, Lyon, France (shop bakery; 45.76893, 4.83227)",
        name: "OpenStreetMap",
      },
    ]);
  });

  test("route gives the distance and time, with the OpenStreetMap directions as source", async () => {
    const fetch = nominatim([[/osrm\.example\.org/, OSRM_OK]]);
    const tools = await toolsWith(fetch);
    const out = await tools.route.run({ from: "Maison Jacquard", to: "Bellecour", mode: "foot" }, aiContext());
    expect(fetch.calls.some((c) => c.url.startsWith("https://osrm.example.org/foot/route/v1/foot/"))).toBe(true);
    expect(out.text).toBe(
      "On foot from Maison Jacquard, Place des Capucins, Lyon, France to Place Bellecour, Lyon, France: 1.8 km, about 7 min, via Rue de la République.",
    );
    expect(out.summary).toBe("Maison Jacquard → Place Bellecour: 1.8 km on foot, 7 min");
    expect(out.sources).toEqual([
      {
        title: "Maison Jacquard → Place Bellecour - OpenStreetMap",
        url: "https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=45.76893%2C4.83227%3B45.75780%2C4.83200",
        snippet: out.text,
        name: "OpenStreetMap",
      },
    ]);
  });

  test("answers in French in a French conversation", async () => {
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const tools = await toolsWith(nominatim([[/osrm\.example\.org/, OSRM_OK]]));
      const ctx = aiContext({ locale: "fr-FR", lang: "fr" });
      const out = await tools.route.run({ from: "Maison Jacquard", to: "Bellecour", mode: "bike" }, ctx);
      expect(out.summary).toBe("Maison Jacquard → Place Bellecour : 1,8\u202fkm à vélo, 7 min");
      expect((await tools.find_place.run({ query: "Atlantis" }, ctx)).summary).toBe("Aucun lieu trouvé pour « Atlantis »");
    } finally {
      slot.t = saved;
    }
  });

  test("says plainly when a place or a route is not found", async () => {
    const tools = await toolsWith(nominatim([[/osrm\.example\.org/, { code: "NoRoute", routes: [] }]]));
    const none = await tools.find_place.run({ query: "Atlantis" }, aiContext());
    expect(none).toEqual({ text: 'OpenStreetMap has no place matching "Atlantis".', summary: "No place found for “Atlantis”" });
    expect(await tools.route.run({ from: "Maison Jacquard", to: "Atlantis" }, aiContext())).toEqual({
      text: 'OpenStreetMap could not find "Atlantis".',
      summary: "No place found for “Atlantis”",
    });
    expect(await tools.route.run({ from: "Maison Jacquard", to: "Bellecour", mode: "car" }, aiContext())).toEqual({
      text: 'There is no car route between "Maison Jacquard" and "Bellecour".',
      summary: "No route found",
    });
    expect((await tools.route.run({ from: "a", to: "Bellecour" }, aiContext())).text).toBe("Call route with a start and a destination.");
    expect((await tools.find_place.run({ query: " " }, aiContext())).text).toBe("Call find_place with a place or an address.");
  });

  test("throws when the geocoder or the router fails", async () => {
    const down = await toolsWith(fakeFetch([[/nominatim/, new Response("down", { status: 503 })]]));
    await expect(down.find_place.run({ query: "Maison Jacquard" }, aiContext())).rejects.toThrow();
    const router = await toolsWith(nominatim([[/osrm\.example\.org/, new Response("oops", { status: 500 })]]));
    await expect(router.route.run({ from: "Maison Jacquard", to: "Bellecour" }, aiContext())).rejects.toThrow();
  });
});
