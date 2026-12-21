import { describe, expect, test } from "bun:test";
import { hoursStatus, parseHours } from "../../plugins/trankil-maps/lib/hours.js";
import { localClock, timeZoneFor } from "../../plugins/trankil-maps/lib/tz.js";
import { boundsOf, distanceM, fitView, project, scaleBar, tilesFor, unproject } from "../../plugins/trankil-maps/lib/geo.js";

const MO = 0;
const WE = 2;
const FR = 4;
const SA = 5;
const SU = 6;
const at = (day, hh, mm = 0) => ({ day, minute: hh * 60 + mm });
const status = (raw, clock) => hoursStatus(parseHours(raw), clock);

describe("trankil-maps opening hours", () => {
  test.each([
    ["24/7", at(SU, 3), { open: true, always: true }],
    ["Mo-Su 00:00-24:00", at(WE, 12), { open: true, always: true }],
    ["Mo-Fr 08:00-18:00; Sa 09:00-12:00", at(SA, 10), { open: true, at: 120 }],
    ["Mo-Fr 08:00-18:00; Sa 09:00-12:00", at(SA, 13), { open: false, at: (24 + 19) * 60 }],
    ["Mo-Fr 08:00-12:00,14:00-18:00", at(WE, 13), { open: false, at: 60 }],
    ["Mo-Fr 08:00-12:00, Sa 09:00-12:00", at(SA, 10), { open: true, at: 120 }],
    ["Fr-Sa 18:00-02:00", at(SA, 1), { open: true, at: 60 }],
    ["Fr-Sa 18:00-02:00", at(FR, 17), { open: false, at: 60 }],
    ["Su-Fr 06:30-19:30", at(SA, 10), { open: false, at: 20 * 60 + 30 }],
    ["Mo-Sa 07:30-19:30; PH off", at(MO, 8), { open: true, at: 11 * 60 + 30 }],
    ["Tu-Sa 07:00-20:30; Su 07:00-18:00", at(MO, 10), { open: false, at: 21 * 60 }],
    ['Mo-Fr 08:00-18:00 "call first"', at(WE, 9), { open: true, at: 540 }],
    ["Mo-Fr 08:00-18:00 || Sa 10:00-12:00", at(SA, 11), { open: true, at: 60 }],
    ["Mo-Su off", at(WE, 12), { open: false }],
    ["07:00-20:00", at(SU, 6), { open: false, at: 60 }],
    ["Mo-Fr", at(WE, 3), { open: true, at: (2 * 24 + 21) * 60 }],
  ])("%s at %p", (raw, clock, expected) => {
    expect(status(raw, clock)).toEqual(expected);
  });

  test.each([
    "",
    "Jan-Mar Mo-Fr 08:00-12:00",
    "sunrise-sunset",
    "Mo-Fr 08:00+",
    "Mo-Fr 25:00-26:00",
    "Mo-Fr 08:61-10:00",
    "week 1-53 Mo 08:00-10:00",
    "Dec 25 off",
    "by appointment",
    "x".repeat(300),
  ])("gives up on %p instead of guessing", (raw) => {
    expect(parseHours(raw)).toBe(null);
  });
});

describe("trankil-maps time zones", () => {
  test.each([
    ["fr", 45.77, 4.83, "Europe/Paris"],
    ["FR", 48.85, 2.35, "Europe/Paris"],
    ["fr", -21.11, 55.53, "Etc/GMT-4"],
    ["es", 28.12, -15.43, "Atlantic/Canary"],
    ["us", 40.71, -74.0, "America/New_York"],
    ["us", 41.88, -87.63, "America/Chicago"],
    ["us", 33.45, -112.07, "America/Phoenix"],
    ["us", 34.05, -118.24, "America/Los_Angeles"],
    ["us", 21.31, -157.86, "Pacific/Honolulu"],
    ["ca", 45.5, -73.57, "America/Toronto"],
    ["au", -33.87, 151.21, "Australia/Sydney"],
    ["au", -31.95, 115.86, "Australia/Perth"],
    ["jp", 35.68, 139.69, "Asia/Tokyo"],
    ["", 0, 0, "Etc/GMT"],
    ["zz", 13.75, 100.5, "Etc/GMT-7"],
  ])("%s %d,%d is %s", (cc, lat, lon, zone) => {
    expect(timeZoneFor(cc, lat, lon)).toBe(zone);
  });

  test("local clock in the place's zone", () => {
    expect(localClock("Europe/Paris", Date.UTC(2026, 11, 18, 9, 5))).toEqual({ day: FR, minute: 10 * 60 + 5 });
    expect(localClock("America/New_York", Date.UTC(2026, 11, 18, 3, 0))).toEqual({ day: 3, minute: 22 * 60 });
    expect(localClock("Europe/Paris", Date.UTC(2026, 6, 4, 22, 30))).toEqual({ day: SU, minute: 30 });
  });
});

describe("trankil-maps map geometry", () => {
  test("Web Mercator round trip", () => {
    const p = project(45.7745, 4.8319, 15);
    expect(p.x).toBeCloseTo(4306895.4, 0);
    const back = unproject(p.x, p.y, 15);
    expect(back.lat).toBeCloseTo(45.7745, 6);
    expect(back.lon).toBeCloseTo(4.8319, 6);
  });

  test("distance between Paris and Lyon", () => {
    expect(distanceM({ lat: 48.8566, lon: 2.3522 }, { lat: 45.764, lon: 4.8357 }) / 1000).toBeCloseTo(391.5, 0);
  });

  test("fits a single point at street level and a cluster in the visible area", () => {
    expect(fitView(boundsOf([{ lat: 45.77, lon: 4.83 }])).zoom).toBe(16);
    const view = fitView({ south: 45.7689, west: 4.8202, north: 45.7821, east: 4.8406 });
    expect(view.zoom).toBe(15);
    expect(view.lon).toBeLessThan(4.8202 + (4.8406 - 4.8202) / 2);
    expect(fitView(null)).toBe(null);
  });

  test("scale bar uses round distances", () => {
    expect(scaleBar(45.77, 15)).toEqual({ meters: 200, px: 60 });
    expect(scaleBar(0, 2).meters).toBe(2000000);
  });

  test("covers the static map with whole tiles that wrap around the antimeridian", () => {
    const tiles = tilesFor({ lat: 0, lon: 179.9, zoom: 2 }, { width: 600, height: 300 });
    expect(tiles.every((t) => t.x >= 0 && t.x < 4 && t.y >= 0 && t.y < 4)).toBe(true);
    expect(new Set(tiles.map((t) => t.x))).toContain(0);
  });
});
