import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";
import { resetConfig } from "../../plugins/trankil-maps/lib/config.js";
import { parseQuery, resetThrottle } from "../../plugins/trankil-maps/lib/geocode.js";
import { areaFocus, insideArea, isArea } from "../../plugins/trankil-maps/lib/area.js";
import { resetPlace } from "../../plugins/trankil-maps/lib/place/env.js";
import { sightsQuery } from "../../plugins/trankil-maps/lib/place/sights.js";

const { slot, routes, bank, mod } = await loadPlugin("trankil-maps");
const { tab } = mod;
const fr = await readLocale("trankil-maps", "fr");
const t = makeLocaleTranslate({ en: bank, fr });
t.translations = { en: bank, fr };
t.defaultLocale = "en";
slot.t = t;
tab.t = t;
for (const route of routes) route.t = t;

const GEOCODER = "https://nominatim.example.org";
const BOX = ["48.8155755", "48.9021560", "2.2241220", "2.4697602"];

const _paris = (id, addresstype, rank) => ({
  osm_type: "relation",
  osm_id: id,
  lat: "48.8534951",
  lon: "2.3483915",
  category: "boundary",
  type: "administrative",
  place_rank: rank,
  addresstype,
  name: "Paris",
  display_name: "Paris, Île-de-France, France métropolitaine, France",
  address: { city: "Paris", state: "Île-de-France", country: "France", country_code: "fr" },
  extratags: { wikidata: "Q90", wikipedia: "fr:Paris", population: "2113705", website: "https://www.paris.fr/" },
  namedetails: { name: "Paris" },
  boundingbox: BOX,
});

const TEXAS = {
  osm_type: "relation",
  osm_id: 115357,
  lat: "33.6617962",
  lon: "-95.555513",
  category: "boundary",
  type: "administrative",
  place_rank: 16,
  addresstype: "town",
  name: "Paris",
  display_name: "Paris, Lamar County, Texas, United States",
  address: { town: "Paris", county: "Lamar County", state: "Texas", country: "United States", country_code: "us" },
  extratags: { wikidata: "Q830149" },
  boundingbox: ["33.6206314", "33.7383126", "-95.6279045", "-95.4354005"],
};

const SEARCH = [_paris(7444, "suburb", 15), _paris(71525, "city", 12), TEXAS, _paris(1641193, "city_district", 14)];

const OUTLINE_RING = [
  [2.2241, 48.8156],
  [2.4698, 48.8156],
  [2.4698, 48.9022],
  [2.32, 48.9022],
  [2.2241, 48.86],
  [2.2241, 48.8156],
];

const OUTLINE = [{ ..._paris(7444, "suburb", 15), geojson: { type: "Polygon", coordinates: [OUTLINE_RING, [[2.3, 48.85], [2.31, 48.85], [2.31, 48.86], [2.3, 48.85]]] } }];

const RESTAURANT = [
  {
    osm_type: "node",
    osm_id: 1428908332,
    lat: "45.7710918",
    lon: "4.8679589",
    category: "amenity",
    type: "restaurant",
    place_rank: 30,
    addresstype: "amenity",
    name: "Al Forno",
    address: { road: "Cours Émile Zola", country: "France", country_code: "fr" },
    extratags: {},
    namedetails: { name: "Al Forno" },
    boundingbox: ["45.7710418", "45.7711418", "4.8679089", "4.8680089"],
  },
];

const FRANCE = [{ ..._paris(2202162, "country", 4), name: "France", namedetails: { name: "France" }, boundingbox: ["41.3", "51.1", "-5.2", "9.6"] }];

const _wd = (qid, links, lat, lon, label, desc, image) => ({
  pageid: Number(qid.slice(1)),
  ns: 0,
  title: qid,
  pageprops: { "wb-sitelinks": String(links), ...(image ? { page_image_free: image } : {}) },
  coordinates: [{ lat, lon, primary: true, globe: "earth" }],
  entityterms: { label: [label], description: [desc] },
});

const SIGHTS = {
  batchcomplete: true,
  query: {
    pages: [
      _wd("Q2981", 125, 48.853, 2.3498, "Notre-Dame de Paris", "cathedral in Paris", "Notre-Dame_de_Paris_2013-07-24.jpg"),
      _wd("Q243", 193, 48.858296, 2.294479, "Eiffel Tower", "tower located on the Champ de Mars in Paris", "Tour_Eiffel_Wikimedia_Commons.jpg"),
      _wd("Q13205", 72, 48.92444, 2.36, "Stade de France", "national stadium of France", ""),
      _wd("Q90", 367, 48.8566, 2.3522, "Paris", "capital of France", "Paris.jpg"),
      _wd("Q999", 80, 48.89, 2.235, "Corner museum", "museum outside the city line", ""),
      _wd("Q19675", 171, 48.86111, 2.33583, "Louvre", "art and archeology museum in Paris, France", ""),
      _wd("Q42", 3, 48.86, 2.34, "Tiny chapel", "chapel", ""),
      { pageid: 5, ns: 0, title: "Q5", pageprops: { "wb-sitelinks": "90" }, entityterms: { label: ["No coordinates"] } },
      { ..._wd("Q7", 95, 48.86, 2.34, "", "no label", ""), entityterms: {} },
    ],
  },
};

const _thumb = (file) => `https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/${file}/500px-${file}`;

const COMMONS = {
  query: {
    pages: [
      {
        ns: 6,
        title: "File:Tour Eiffel Wikimedia Commons.jpg",
        imageinfo: [
          {
            thumburl: _thumb("Tour_Eiffel_Wikimedia_Commons.jpg"),
            url: "https://upload.wikimedia.org/wikipedia/commons/a/a8/Tour_Eiffel_Wikimedia_Commons.jpg",
            descriptionurl: "https://commons.wikimedia.org/wiki/File:Tour_Eiffel_Wikimedia_Commons.jpg",
            mime: "image/jpeg",
            extmetadata: { Artist: { value: "Benh LIEU SONG" }, LicenseShortName: { value: "CC BY-SA 3.0" } },
          },
        ],
      },
      {
        ns: 6,
        title: "File:Notre-Dame de Paris 2013-07-24.jpg",
        imageinfo: [{ thumburl: "https://images.example.net/nd.jpg", mime: "image/jpeg", extmetadata: {} }],
      },
    ],
  },
};

const WD_ENTITY = {
  entities: {
    Q90: {
      id: "Q90",
      descriptions: { en: { language: "en", value: "capital of France" }, fr: { language: "fr", value: "capitale de la France" } },
      sitelinks: { enwiki: { title: "Paris" }, frwiki: { title: "Paris" } },
    },
  },
};

const WP = (lang) => ({
  type: "standard",
  title: "Paris",
  extract: lang === "fr" ? "Paris est la capitale de la France." : "Paris is the capital of France.",
  content_urls: { desktop: { page: `https://${lang}.wikipedia.org/wiki/Paris` } },
});

const upstream = (overrides = {}) =>
  fakeFetch(
    Object.values({
      outline: [/nominatim\.example\.org\/lookup\?.*polygon_geojson=1/, OUTLINE],
      lookup7444: [/nominatim\.example\.org\/lookup\?osm_ids=R7444&/, [_paris(7444, "suburb", 15)]],
      lookupTexas: [/nominatim\.example\.org\/lookup\?osm_ids=R115357&/, [TEXAS]],
      lookupNode: [/nominatim\.example\.org\/lookup\?osm_ids=N1428908332&/, RESTAURANT],
      lookupFrance: [/nominatim\.example\.org\/lookup\?osm_ids=R2202162&/, FRANCE],
      search: [/nominatim\.example\.org\/search\?q=(paris|carte\+de\+paris)&/, SEARCH],
      sights: [/wikidata\.org\/w\/api\.php\?action=query&.*generator=search/, SIGHTS],
      entity: [/wikidata\.org\/w\/api\.php\?action=wbgetentities/, WD_ENTITY],
      claims: [/wikidata\.org\/w\/api\.php\?action=wbgetclaims/, { claims: {} }],
      wpEn: [/^https:\/\/en\.wikipedia\.org\/api\/rest_v1\/page\/summary\//, WP("en")],
      wpFr: [/^https:\/\/fr\.wikipedia\.org\/api\/rest_v1\/page\/summary\//, WP("fr")],
      commons: [/^https:\/\/commons\.wikimedia\.org\/w\/api\.php\?/, COMMONS],
      panoramax: [/^https:\/\/api\.panoramax\.xyz\//, { features: [] }],
      ...overrides,
    }).filter(Boolean),
  );

const use = (overrides) => {
  const fetch = upstream(overrides);
  slot.init(fakePluginContext({ fetch, pluginId: "trankil-maps" }));
  return fetch;
};

const call = async (path, query = {}) => {
  const route = routes.find((r) => r.method === "get" && r.path === path);
  const url = new URL(`http://localhost/api/plugin/trankil-maps${path}`);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  const res = await route.handler(new Request(url), { authenticated: false });
  return { status: res.status, body: await res.json() };
};

const _attr = (html, name) => html.match(new RegExp(` data-${name}="([^"]*)"`))?.[1];

beforeEach(() => {
  tab.configure({ geocoderUrl: GEOCODER, geocoderIntervalMs: "0" });
  resetThrottle();
  resetPlace();
});

afterAll(() => {
  resetConfig();
  resetThrottle();
  resetPlace();
});

describe("trankil-maps: which searches open an area", () => {
  const place = (extra = {}) => ({ name: "Paris", cat: "boundary", type: "administrative", rank: 15, bbox: { south: 48.81, west: 2.22, north: 48.9, east: 2.47 }, ...extra });

  test("a bare name whose first result is a city, a town or a district", () => {
    const focus = areaFocus(parseQuery("paris"), [place(), place({ rank: 12 }), place({ bbox: { south: 33.62, west: -95.63, north: 33.74, east: -95.43 } })]);
    expect(focus.place).toEqual(place());
    expect(focus.places).toHaveLength(2);
    expect(areaFocus(parseQuery("carte de paris"), [place()])?.place).toEqual(place());
  });

  test("copies of the same territory go, places with another name stay", () => {
    const focus = areaFocus(parseQuery("paris"), [place(), place({ name: "Ville de Paris" }), place({ bbox: { south: 48.85, west: 2.3, north: 48.86, east: 2.31 } })]);
    expect(focus.places.map((p) => p.name)).toEqual(["Paris", "Ville de Paris", "Paris"]);
  });

  test.each([
    ["bakeries near paris"],
    ["restaurant"],
    ["pharmacy near me"],
    ["itinéraire de lyon à paris"],
  ])("not for %p", (q) => {
    expect(areaFocus(parseQuery(q), [place()])).toBe(null);
  });

  test("not when the first result is a building, a street or has no box", () => {
    expect(areaFocus(parseQuery("tour eiffel"), [place({ cat: "tourism", type: "attraction", rank: 30 })])).toBe(null);
    expect(areaFocus(parseQuery("paris"), [place({ rank: 26 })])).toBe(null);
    expect(areaFocus(parseQuery("paris"), [place({ bbox: null })])).toBe(null);
    expect(isArea(place({ cat: "place", type: "city" }))).toBe(true);
  });

  test("a point is inside the outline, not just the box", () => {
    const area = { bbox: { south: 48.8156, west: 2.2241, north: 48.9022, east: 2.4698 }, outline: [OUTLINE_RING.map(([lon, lat]) => [lat, lon])] };
    expect(insideArea(area, 48.858296, 2.294479)).toBe(true);
    expect(insideArea(area, 48.89, 2.235)).toBe(false);
    expect(insideArea(area, 48.92444, 2.36)).toBe(false);
    expect(insideArea({ bbox: area.bbox, outline: [] }, 48.89, 2.235)).toBe(true);
  });
});

describe("trankil-maps: a search for Paris", () => {
  test("opens the city: one Paris, the other Paris listed apart, the whole city in view", async () => {
    const fetch = use();
    const out = await slot.execute("paris", fakeContext({ fetch, locale: "en-US" }));
    const html = resolveTemplates(out.html, bank);
    expect(_attr(html, "place")).toBe("relation/7444");
    expect(_attr(html, "cat")).toBe("1");
    expect(_attr(html, "fit")).toBe([48.8155755, 2.224122, 48.902156, 2.4697602].map((n) => n.toFixed(6)).join(","));
    expect(Number(_attr(html, "zoom"))).toBeLessThanOrEqual(13);
    expect(html.match(/class="tk-map-item"/g)).toHaveLength(2);
    expect(html).toContain("Town · Texas, United States");
    expect(html).toContain('data-osm="relation/115357"');
    expect(html).not.toContain('data-osm="relation/71525"');
  });

  test("the Maps tab's plain results drop the copies too", async () => {
    use();
    const { results } = await tab.executeSearch("paris", 1);
    expect(results.map((r) => r.url)).toEqual(["https://www.openstreetmap.org/relation/7444", "https://www.openstreetmap.org/relation/115357"]);
  });

  test("the map card on the All tab frames the city but opens nothing itself", async () => {
    const fetch = use();
    const bridge = globalThis[Symbol.for("trankil.maps.bridge")];
    const html = await bridge.card("carte de paris", fakeContext({ fetch, locale: "fr-FR" }));
    expect(_attr(html, "place")).toBe(undefined);
    expect(_attr(html, "fit")).toBe([48.8155755, 2.224122, 48.902156, 2.4697602].map((n) => n.toFixed(6)).join(","));
  });
});

describe("trankil-maps GET /place for an area", () => {
  test("adds the outline and drops reviews", async () => {
    const fetch = use();
    const { status, body } = await call("/place", { osm: "relation/7444", lang: "en" });
    expect(status).toBe(200);
    expect(body.reviews).toBe(null);
    expect(body.area.sights).toBe(true);
    expect(body.area.bbox).toEqual({ south: 48.8155755, north: 48.902156, west: 2.224122, east: 2.4697602 });
    expect(body.area.outline).toEqual([OUTLINE_RING.map(([lon, lat]) => [lat, lon])]);
    expect(body.place.description).toBe("capital of France");
    expect(body.place.wikipedia.extract).toBe("Paris is the capital of France.");
    expect(body.place.facts).toContainEqual({ key: "population", label: "Population", value: "2,113,705" });
    const outlineCall = fetch.calls.map((c) => new URL(c.url)).find((u) => u.searchParams.get("polygon_geojson") === "1");
    expect(outlineCall.searchParams.get("osm_ids")).toBe("R7444");
    expect(Number(outlineCall.searchParams.get("polygon_threshold"))).toBeGreaterThan(0);
    expect(fetch.calls.some((c) => c.url.includes("mangrove"))).toBe(false);
  });

  test("a place that isn't an area has no area block", async () => {
    use();
    const { body } = await call("/place", { osm: "node/1428908332", lang: "en" });
    expect(body.area).toBe(null);
  });

  test("the population reads in French with French separators", async () => {
    use();
    const { body } = await call("/place", { osm: "relation/7444", lang: "fr" });
    const population = body.place.facts.find((f) => f.key === "population");
    expect(population.label).toBe("Population");
    expect(population.value.replace(/[\u00a0\u202f]/g, " ")).toBe("2 113 705");
  });
});

describe("trankil-maps GET /sights", () => {
  test.each([[{}], [{ osm: "relation/abc" }], [{ osm: "relation/7444", lang: "<x>" }]])("refuses %p", async (query) => {
    const fetch = use();
    const { status, body } = await call("/sights", query);
    expect(status).toBe(400);
    expect(body).toEqual({ ok: false, error: "bad-request" });
    expect(fetch.calls).toHaveLength(0);
  });

  test("the best-known sights inside the city, most linked first, with their photos", async () => {
    const fetch = use();
    const { status, body } = await call("/sights", { osm: "relation/7444", lang: "en" });
    expect(status).toBe(200);
    expect(body.sights.map((s) => s.name)).toEqual(["Eiffel Tower", "Louvre", "Notre-Dame de Paris"]);
    const [eiffel, louvre, notreDame] = body.sights;
    expect(eiffel).toMatchObject({
      qid: "Q243",
      desc: "Tower located on the Champ de Mars in Paris",
      at: [48.858296, 2.294479],
      icon: "monument",
      group: "culture",
      href: "https://www.wikidata.org/wiki/Q243",
    });
    expect(eiffel.photo).toMatchObject({ author: "Benh LIEU SONG", license: "CC BY-SA 3.0" });
    expect(eiffel.photo.thumb).toBe(`/api/proxy/image?url=${encodeURIComponent(_thumb("Tour_Eiffel_Wikimedia_Commons.jpg"))}&sig=test`);
    expect(louvre).toMatchObject({ icon: "museum", photo: null });
    expect(notreDame).toMatchObject({ icon: "worship", photo: null });
    const search = new URL(fetch.calls.find((c) => c.url.includes("generator=search")).url);
    expect(search.searchParams.get("wbetlanguage")).toBe("en");
    expect(search.searchParams.get("gsrsearch")).toBe(sightsQuery({ south: 48.8155755, north: 48.902156, west: 2.224122, east: 2.4697602 }));
    expect(search.searchParams.get("gsrsearch")).toMatch(/^nearcoord:\d+km,48\.8589,2\.3469 haswbstatement:P31=Q570116\|.*\|P1435 -haswbstatement:P1082 -haswbstatement:P576$/);
    const before = fetch.calls.length;
    await call("/sights", { osm: "relation/7444", lang: "en" });
    expect(fetch.calls).toHaveLength(before);
  });

  test("labels in the visitor's language", async () => {
    const fetch = use();
    await call("/sights", { osm: "relation/7444", lang: "fr-FR" });
    expect(new URL(fetch.calls.find((c) => c.url.includes("generator=search")).url).searchParams.get("wbetlanguage")).toBe("fr");
  });

  test("nothing, and no Wikidata request, for a place that isn't an area or for a whole country", async () => {
    for (const osm of ["node/1428908332", "relation/2202162"]) {
      const fetch = use();
      const { status, body } = await call("/sights", { osm, lang: "en" });
      expect([osm, status, body]).toEqual([osm, 200, { ok: true, sights: [] }]);
      expect(fetch.calls.some((c) => c.url.includes("wikidata"))).toBe(false);
    }
  });

  test("still answers without photos when Commons fails, and reports Wikidata failures", async () => {
    use({ commons: [/^https:\/\/commons\.wikimedia\.org\//, new Response("", { status: 500 })] });
    const ok = await call("/sights", { osm: "relation/7444", lang: "en" });
    expect(ok.body.sights.map((s) => s.photo)).toEqual([null, null, null]);
    use({ sights: [/wikidata\.org\/w\/api\.php\?action=query&.*generator=search/, new Response("", { status: 502 })] });
    const down = await call("/sights", { osm: "relation/7444", lang: "en" });
    expect(down.status).toBe(502);
    expect(down.body).toEqual({ ok: false, error: "upstream" });
  });

  test("is rate limited by degoog", () => {
    expect(routes.find((r) => r.path === "/sights").rateLimit).toBe(true);
  });
});
