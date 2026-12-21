import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { fakeContext, fakeFetch, fakePluginContext, loadPlugin } from "../helpers.js";
import { resetConfig } from "../../plugins/trankil-maps/lib/config.js";
import { resetThrottle } from "../../plugins/trankil-maps/lib/geocode.js";
import { resetInstancePlace } from "../../plugins/trankil-maps/lib/instance.js";

// A search for a kind of place with no place named ("restaurant") looks around the server's own location, not
// worldwide. Searches that name a place keep going where they say.
const { slot, mod } = await loadPlugin("trankil-maps");
const { tab, areaSearch } = mod;
const { parseQuery } = await import("../../plugins/trankil-maps/lib/geocode.js");

const IPINFO = { city: "Toulouse", region: "Occitanie", country: "FR", loc: "43.6047,1.4442", timezone: "Europe/Paris" };
const RESTAURANT = (name, lat, lon, id) => ({
  place_id: id,
  osm_type: "node",
  osm_id: id,
  lat: String(lat),
  lon: String(lon),
  category: "amenity",
  type: "restaurant",
  name,
  display_name: `${name}, Toulouse, France`,
  address: { city: "Toulouse", postcode: "31000", country: "France", country_code: "fr" },
  extratags: {},
});
const NEAR = [RESTAURANT("Chez Micheline", 43.6051, 1.4455, 11), RESTAURANT("Le Bon Coin", 43.6031, 1.4421, 12)];
const FAR = [RESTAURANT("Restaurant", 9.03, 38.74, 99)];

const viewboxOf = (url) => new URL(url).searchParams.get("viewbox")?.split(",").map(Number);

beforeEach(() => {
  resetThrottle();
  resetInstancePlace();
  tab.configure({ geocoderUrl: "https://nominatim.example.org/", geocoderIntervalMs: "0" });
  slot.init(fakePluginContext({ fetch: fakeFetch([]) }));
});

afterAll(() => {
  resetConfig();
  resetThrottle();
  resetInstancePlace();
});

describe("trankil-maps: a kind of place with no place named", () => {
  test.each(["restaurant", "restaurants", "boulangeries", "pizzeria", "pharmacie de garde"])("%p searches the area", (q) => {
    expect(areaSearch(parseQuery(q), "tab")).toBe(true);
  });

  test.each(["paris", "chez micheline", "restaurant à lyon", "bakeries near croix-rousse, lyon", "itinéraire paris lyon"])(
    "%p keeps going where it says",
    (q) => {
      expect(areaSearch(parseQuery(q), "tab")).toBe(false);
    },
  );

  test("the map card on the All tab never does it", () => {
    expect(areaSearch(parseQuery("restaurant"), "card")).toBe(false);
  });

  test("looks around the server's location, bounded to that area", async () => {
    const fetch = fakeFetch([
      [/^https:\/\/ipinfo\.io\/json$/, IPINFO],
      [/nominatim\.example\.org\/search\?.*bounded=1/, NEAR],
      [/nominatim\.example\.org\/search\?/, FAR],
    ]);
    const out = await slot.execute("restaurant", fakeContext({ fetch, locale: "fr-FR" }));
    expect(out.html).toContain("Chez Micheline");
    expect(out.html).not.toContain("38.74");
    const search = fetch.calls.find((c) => c.url.includes("/search?"));
    const [west, north, east, south] = viewboxOf(search.url);
    expect(west).toBeLessThan(1.4442);
    expect(east).toBeGreaterThan(1.4442);
    expect(south).toBeLessThan(43.6047);
    expect(north).toBeGreaterThan(43.6047);
    expect(east - west).toBeLessThan(0.2);
    expect(fetch.calls.filter((c) => c.url.includes("ipinfo"))).toHaveLength(1);
  });

  test("widens once, then falls back to the worldwide search when nothing is around", async () => {
    const fetch = fakeFetch([
      [/^https:\/\/ipinfo\.io\/json$/, IPINFO],
      [/nominatim\.example\.org\/search\?.*bounded=1/, []],
      [/nominatim\.example\.org\/search\?/, FAR],
    ]);
    await slot.execute("restaurant", fakeContext({ fetch, locale: "en-GB" }));
    const bounded = fetch.calls.filter((c) => c.url.includes("bounded=1"));
    expect(bounded).toHaveLength(2);
    const [w1, , e1] = viewboxOf(bounded[0].url);
    const [w2, , e2] = viewboxOf(bounded[1].url);
    expect(e2 - w2).toBeGreaterThan(e1 - w1);
    expect(fetch.calls.some((c) => c.url.includes("/search?") && !c.url.includes("bounded=1"))).toBe(true);
  });

  test("without the server's location, searches as before", async () => {
    const fetch = fakeFetch([
      [/^https:\/\/ipinfo\.io\/json$/, new Response("nope", { status: 429 })],
      [/nominatim\.example\.org\/search\?/, NEAR],
    ]);
    const out = await slot.execute("restaurant", fakeContext({ fetch, locale: "en-GB" }));
    expect(out.html).toContain("Chez Micheline");
    expect(fetch.calls.some((c) => c.url.includes("bounded=1"))).toBe(false);
  });

  test("a named place never asks where the server is", async () => {
    const fetch = fakeFetch([[/nominatim\.example\.org\/search\?/, NEAR]]);
    await slot.execute("chez micheline", fakeContext({ fetch, locale: "fr-FR" }));
    expect(fetch.calls.some((c) => c.url.includes("ipinfo"))).toBe(false);
  });
});
