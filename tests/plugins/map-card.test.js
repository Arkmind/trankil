import { afterEach, describe, expect, test } from "bun:test";
import { fakeContext, loadPlugin } from "../helpers.js";

const KEY = Symbol.for("trankil.maps.bridge");
const { slot, mod } = await loadPlugin("trankil-map-card");
const saved = globalThis[KEY];

afterEach(() => {
  globalThis[KEY] = saved;
});

describe("trankil-map-card without trankil-maps", () => {
  test("never triggers and renders nothing", async () => {
    globalThis[KEY] = undefined;
    expect(mod.bridge()).toBe(null);
    expect(slot.trigger("carte de lyon")).toBe(false);
    expect((await slot.execute("carte de lyon", fakeContext({}))).html).toBe("");
  });

  test("ignores a bridge that doesn't look like trankil-maps'", () => {
    globalThis[KEY] = { matches: true };
    expect(mod.bridge()).toBe(null);
  });
});

describe("trankil-map-card with trankil-maps", () => {
  test("asks trankil-maps whether the search is about a map, and returns its card", async () => {
    const seen = [];
    globalThis[KEY] = {
      matches: (q) => q === "carte de lyon",
      card: async (q, context) => {
        seen.push([q, context.locale]);
        return '<section class="tk-w" data-tk="maps" data-view="card"></section>';
      },
    };
    expect(slot.trigger("carte de lyon")).toBe(true);
    expect(slot.trigger("lyon")).toBe(false);
    const out = await slot.execute("carte de lyon", fakeContext({ locale: "fr-FR" }));
    expect(out.html).toContain('data-view="card"');
    expect(seen).toEqual([["carte de lyon", "fr-FR"]]);
  });

  test("a failing lookup gives no card rather than an error", async () => {
    globalThis[KEY] = {
      matches: () => true,
      card: async () => {
        throw new Error("Nominatim is down");
      },
    };
    expect((await slot.execute("carte de lyon", fakeContext({}))).html).toBe("");
  });

  test("the real trankil-maps bridge answers map searches only", async () => {
    await loadPlugin("trankil-maps");
    globalThis[KEY] = globalThis[KEY] || saved;
    const api = mod.bridge();
    expect(api).not.toBe(null);
    for (const q of ["carte de lyon", "itinéraire paris lyon", "boulangerie à lyon", "map of paris"]) expect(slot.trigger(q)).toBe(true);
    for (const q of ["lyon", "die hard", "météo à lyon", "pont du gard"]) expect(slot.trigger(q)).toBe(false);
  });

  test("gets more time than degoog's default, for a cold geocoder", () => {
    expect(slot.timeoutMs).toBeGreaterThan(10_000);
  });
});
