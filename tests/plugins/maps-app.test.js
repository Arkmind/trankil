import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkReview } from "../../plugins/trankil-maps/lib/place/submit.js";
import { GROUPS, ICONS } from "../../plugins/trankil-maps/lib/icons.js";

const DIR = join(import.meta.dir, "../../plugins/trankil-maps");
const SRC = readFileSync(join(DIR, "script.js"), "utf8");
const START = "// ---- Pure helpers: no DOM here.";
const END = "// ---- End of pure helpers ----";

// The script's pure section, run on its own: everything between the two markers, nothing that touches the page.
const _pure = () => {
  const section = SRC.slice(SRC.indexOf(START), SRC.indexOf(END));
  const names = [...section.matchAll(/^const (\w+)/gm)].map((m) => m[1]);
  return new Function(`${section}\nreturn { ${names.join(", ")} };`)();
};

const H = _pure();
const en = JSON.parse(readFileSync(join(DIR, "locales/en.json"), "utf8"))["trankil-maps-slot"].app;
const fr = JSON.parse(readFileSync(join(DIR, "locales/fr.json"), "utf8"))["trankil-maps-slot"].app;

const _flat = (node, prefix = "", out = {}) => {
  for (const [k, v] of Object.entries(node)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") out[path] = v;
    else _flat(v, path, out);
  }
  return out;
};

const _b64urlDecode = (s) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

describe("trankil-maps script.js as degoog serves it", () => {
  test("compiles inside degoog's wrapper, with no top-level t and no import/export", () => {
    expect(SRC.indexOf(START)).toBeGreaterThan(0);
    expect(SRC.indexOf(END)).toBeGreaterThan(SRC.indexOf(START));
    expect(SRC).not.toMatch(/^\s*(import|export)\s/m);
    expect(SRC).not.toMatch(/^(const|let|var|function) t\b/m);
    const scoped = `(function(t){const __PLUGIN_ID__="trankil-maps";${SRC}\n})`;
    expect(() => new Function(`return ${scoped}`)).not.toThrow();
  });

  test("only ever calls this instance's routes", () => {
    expect(SRC).not.toMatch(/fetch\(\s*["'`]https?:/);
    expect(SRC).not.toMatch(/\bsrc\s*=\s*["'`]https?:/);
    const routes = [...SRC.matchAll(/\$\{API\}([^`?"']*)/g)].map((m) => m[1]);
    expect(new Set(routes)).toEqual(new Set(["/tile", "/places", "/review", "/has", "${path}"]));
    const gets = [...SRC.matchAll(/_get\(app, (?:"[\w-]+"|`[^`]+`), "(\/\w+)"/g)].map((m) => m[1]);
    expect(new Set(gets)).toEqual(new Set(["/places", "/place", "/reviews", "/transit", "/route", "/geocode", "/reverse", "/inview", "/sights"]));
  });

  test("runs its top level on a bare page without throwing and listens where it should", () => {
    const listeners = [];
    const target = (name) => ({
      addEventListener: (type, fn, opts) => listeners.push({ on: name, type, capture: opts === true || opts?.capture === true }),
    });
    const document = {
      ...target("document"),
      documentElement: { lang: "en" },
      querySelectorAll: () => [],
      querySelector: () => null,
      body: {},
    };
    const window = { ...target("window"), scrollY: 0 };
    class Observer {
      observe() {}
      unobserve() {}
    }
    const run = new Function(
      "window",
      "document",
      "history",
      "location",
      "MutationObserver",
      "ResizeObserver",
      `(function(t){const __PLUGIN_ID__="trankil-maps";${SRC}\n})(() => "");`,
    );
    expect(() =>
      run(window, document, { state: null }, { hash: "#place=node/1", search: "?q=x&type=tab:trankil-maps-tab", pathname: "/search", href: "http://x/search" }, Observer, Observer),
    ).not.toThrow();
    const has = (on, type) => listeners.some((l) => l.on === on && l.type === type);
    expect(listeners.find((l) => l.on === "window" && l.type === "popstate")?.capture).toBe(true);
    for (const type of ["click", "keydown", "pointerdown", "pointermove", "pointerup", "contextmenu", "input", "change", "submit", "focusin", "focusout", "wheel", "dblclick", "gesturechange"]) {
      expect([type, has("document", type)]).toEqual([type, true]);
    }
  });
});

describe("trankil-maps client strings", () => {
  const keys = new Set(Object.keys(_flat(en)));

  test("every string the script asks for exists in English and in French", () => {
    const used = [...SRC.matchAll(/_[sh]\(app, "([\w.-]+)"/g)].map((m) => m[1]);
    const families = {
      "dir.${k}": ["dir.now", "dir.depart", "dir.arrive"],
      "dir.${side}Ph": ["dir.fromPh", "dir.toPh"],
      "dir.${side}": ["dir.from", "dir.to"],
      "modes.${m}": H.MODES.map((m) => `modes.${m}`),
      "nearby.${key}": H.NEARBY.map((k) => `nearby.${k}`),
      "nearbyQ.${view.near}": H.NEARBY.map((k) => `nearbyQ.${k}`),
      "tabs.${tab}": H.TABS.map((k) => `tabs.${k}`),
      "errors.${kind}": ["bad-request", "not-found", "disabled", "busy", "quota", "upstream", "network"].map((k) => `errors.${k}`),
      "review.${kind}": Object.values(H.REASONS).map((r) => `review.reasons.${r}`),
    };
    const dynamic = [...SRC.matchAll(/_[sh]\(app, `([^`]+)`/g)].map((m) => m[1]);
    const expanded = dynamic.flatMap((tpl) => {
      const key = Object.keys(families).find((f) => tpl === f || tpl.startsWith(f.split("${")[0]) && tpl.endsWith(f.split("}").pop()));
      return key ? families[key] : [];
    });
    const all = [...new Set([...used, ...expanded, ...Object.values(families).flat()])];
    const missing = all.filter((k) => !keys.has(k));
    expect(missing).toEqual([]);
    expect(Object.keys(_flat(fr)).sort()).toEqual([...keys].sort());
  });

  test("the reasons the review route gives map to a message", () => {
    expect(H._reviewError(400, { reason: "iat" })).toBe("reasons.clock");
    expect(H._reviewError(400, { reason: "opinion" })).toBe("reasons.long");
    expect(H._reviewError(413, { reason: "size" })).toBe("reasons.long");
    expect(H._reviewError(400, { reason: "subject" })).toBe("reasons.place");
    expect(H._reviewError(404, { reason: "place" })).toBe("reasons.place");
    expect(H._reviewError(403, { reason: "origin" })).toBe("reasons.origin");
    expect(H._reviewError(502, { reason: "rejected" })).toBe("reasons.rejected");
    expect(H._reviewError(429, { error: "busy" })).toBe("busy");
    expect(H._reviewError(400, { reason: "signature" })).toBe("failed");
    expect(H._reviewError(500, null)).toBe("failed");
    for (const r of Object.values(H.REASONS)) expect(typeof _flat(en)[`review.reasons.${r}`]).toBe("string");
  });
});

describe("trankil-maps client: a city's top sights and outline", () => {
  const ORIGIN = "http://localhost:4444";
  const sight = (extra = {}) => ({
    qid: "Q243",
    name: "Eiffel Tower",
    desc: "Tower located on the Champ de Mars in Paris",
    at: [48.858296, 2.294479],
    icon: "monument",
    group: "culture",
    photo: { thumb: "/api/proxy/image?url=x&sig=y", author: "Benh LIEU SONG", license: "CC BY-SA 3.0" },
    href: "https://www.wikidata.org/wiki/Q243",
    ...extra,
  });

  test("keeps what the panel shows, with a same-origin photo and its credit", () => {
    expect(H._cleanSight(sight(), ORIGIN)).toEqual({
      name: "Eiffel Tower",
      desc: "Tower located on the Champ de Mars in Paris",
      at: [48.858296, 2.294479],
      icon: "monument",
      group: "culture",
      thumb: "/api/proxy/image?url=x&sig=y",
      credit: "Benh LIEU SONG · CC BY-SA 3.0",
      href: "https://www.wikidata.org/wiki/Q243",
      osm: "",
    });
  });

  test("drops photos from other sites, unknown icons and broken entries", () => {
    expect(H._cleanSight(sight({ photo: { thumb: "https://upload.wikimedia.org/x.jpg" } }), ORIGIN)).toMatchObject({ thumb: "", credit: "" });
    expect(H._cleanSight(sight({ icon: "<x>", group: "evil", href: "javascript:alert(1)" }), ORIGIN)).toMatchObject({ icon: "attraction", group: "culture", href: "" });
    expect(H._cleanSight(sight({ at: [200, 0] }), ORIGIN)).toBe(null);
    expect(H._cleanSight(sight({ name: "  " }), ORIGIN)).toBe(null);
    expect(H._cleanSights([sight(), null, "x", ...Array.from({ length: 20 }, () => sight())], ORIGIN)).toHaveLength(H.SIGHTS_MAX);
    expect(H._cleanSights("nope", ORIGIN)).toEqual([]);
  });

  test("a sight opens the nearest place the search finds around it", () => {
    const places = [
      { osm: "node/1", name: "Bir-Hakeim", at: [48.8539, 2.2894] },
      { osm: "way/5013364", name: "Eiffel Tower", at: [48.8582, 2.2945] },
      { osm: "bad", name: "Nearest but no id", at: [48.858296, 2.294479] },
      { osm: "node/2", name: "Eiffel Tower, Las Vegas", at: [36.1124, -115.1726] },
    ];
    expect(H._sightMatch(places, [48.858296, 2.294479])?.osm).toBe("way/5013364");
    expect(H._sightMatch(places.slice(3), [48.858296, 2.294479])).toBe(null);
    expect(H._sightMatch("nope", [48.85, 2.29])).toBe(null);
  });

  test("the outline keeps rings of real points only, within a budget", () => {
    const ring = [[48.81, 2.22], [48.81, 2.47], [48.9, 2.47], [48.81, 2.22]];
    const area = H._cleanArea({ bbox: { south: 48.81, west: 2.22, north: 48.9, east: 2.47 }, outline: [ring, [[1, 2]], [[999, 0], [1, 1]], "x"], sights: true });
    expect(area).toEqual({ bbox: { south: 48.81, west: 2.22, north: 48.9, east: 2.47 }, outline: [ring], sights: true });
    expect(H._cleanArea({ bbox: { south: 2, west: 0, north: 1, east: 1 } })).toEqual({ bbox: null, outline: [], sights: false });
    expect(H._cleanArea(null)).toBe(null);
    const huge = H._cleanArea({ outline: Array.from({ length: 10 }, () => Array.from({ length: 1000 }, (_, i) => [45 + i / 1e4, 4])) });
    expect(huge.outline.flat().length).toBeLessThanOrEqual(H.OUTLINE_POINTS_MAX);
  });
});

describe("trankil-maps client: the Maps tab only shows when it has something", () => {
  const TAB = "tab:trankil-maps-tab";
  const known = () => new Map([["lyon", true], ["how to center a div", false]]);

  test("on the other tabs, it waits for /has, then shows or hides", () => {
    expect(H._tabState({ query: "lyon", type: "web" }, TAB, known())).toBe("found");
    expect(H._tabState({ query: " how to center a div ", type: "web" }, TAB, known())).toBe("none");
    expect(H._tabState({ query: "paris", type: "tab:engine:images" }, TAB, known())).toBe("pending");
  });

  test("it stays on the Maps tab itself, and hides with no text to search", () => {
    expect(H._tabState({ query: "how to center a div", type: TAB }, TAB, known())).toBe("found");
    expect(H._tabState({ query: "", type: "images" }, TAB, known())).toBe("none");
    expect(H._tabState(null, TAB, known())).toBe("none");
  });

  test("turned off on the server, it always shows", () => {
    expect(H._tabState({ query: "how to center a div", type: "web" }, TAB, known(), true)).toBe("found");
  });

  test("only a clear 'nothing' from /has hides it: errors and refusals keep the tab", () => {
    expect(H._tabAnswer({ ok: true, has: false })).toBe(false);
    expect(H._tabAnswer({ ok: true, has: true })).toBe(true);
    expect(H._tabAnswer({ ok: false, error: "busy" })).toBe(true);
    expect(H._tabAnswer(null)).toBe(true);
  });

  test("remembers the latest answers only", () => {
    const map = new Map();
    for (let i = 0; i < H.TAB_KNOWN_MAX + 5; i++) H._remember(map, `q${i}`, i % 2 === 0);
    expect(map.size).toBe(H.TAB_KNOWN_MAX);
    expect(map.has("q0")).toBe(false);
    H._remember(map, "q5", true);
    H._remember(map, "new", false);
    expect(map.has("q5")).toBe(true);
    expect(map.has("q6")).toBe(false);
  });
});

describe("trankil-maps client: map maths", () => {
  test("Web Mercator projects and comes back", () => {
    const p = H._project(45.75, 4.85, 14);
    const back = H._unproject(p.x, p.y, 14);
    expect(back.lat).toBeCloseTo(45.75, 8);
    expect(back.lon).toBeCloseTo(4.85, 8);
    expect(H._project(0, 0, 0)).toEqual({ x: 128, y: 128 });
    expect(H._project(90, 0, 0).y).toBeCloseTo(0, 3);
    expect(H._wrapLon(190)).toBe(-170);
  });

  test("a route becomes an SVG path relative to its box, dropping points that land on the same pixel", () => {
    const pts = [
      [45.76, 4.83],
      [45.76, 4.830001],
      [45.75, 4.84],
      [45.75, 4.840001],
    ];
    const origin = H._project(45.76, 4.83, 14);
    const d = H._linePath(pts, 14, origin);
    const moves = d.match(/[ML][-\d. ]+/g);
    expect(moves[0]).toBe("M0.0 0.0");
    expect(moves).toHaveLength(3);
    const end = H._project(45.75, 4.840001, 14);
    expect(moves[2]).toBe(`L${(end.x - origin.x).toFixed(1)} ${(end.y - origin.y).toFixed(1)}`);
    expect(H._linePath([[95, 0], "bad", [45, 4]], 3, { x: 0, y: 0 })).toMatch(/^M[\d.]+ [\d.]+$/);
  });

  test("boxes, distances and points", () => {
    expect(H._bboxOf([[1, 2], [3, -4], "x"])).toEqual({ south: 1, west: -4, north: 3, east: 2 });
    expect(H._bboxOf([])).toBe(null);
    expect(H._bboxArray([1, 2, 3, 4])).toEqual({ south: 1, west: 2, north: 3, east: 4 });
    expect(H._bboxArray([3, 2, 1, 4])).toBe(null);
    expect(H._distanceM([48.8566, 2.3522], [45.764, 4.8357])).toBeGreaterThan(390000);
    const box = H._boxAround([45, 5], 1000);
    expect(box.north - box.south).toBeCloseTo(0.018, 3);
    expect(H._point("45.1,5.2")).toEqual([45.1, 5.2]);
    expect(H._point("91,0")).toBe(null);
    expect(H._point(",")).toBe(null);
    expect(H._pair([45.123456, -0.000001])).toBe("45.12346,0.00000");
  });
});

describe("trankil-maps client: text and links", () => {
  const TPL = { hm: "{h} h {m} min", h: "{h} h", m: "{m} min" };

  test("durations", () => {
    expect(H._fmtDuration(30, TPL)).toBe("1 min");
    expect(H._fmtDuration(59 * 60, TPL)).toBe("59 min");
    expect(H._fmtDuration(3600, TPL)).toBe("1 h");
    expect(H._fmtDuration(3600 + 25 * 60, TPL)).toBe("1 h 25 min");
    expect(H._fmtDuration(null, TPL)).toBe("");
    expect(H._fmtDuration("abc", TPL)).toBe("");
  });

  test("Mangrove ratings (0-100) and stars (1-5)", () => {
    expect([1, 2, 3, 4, 5].map(H._rating)).toEqual([0, 25, 50, 75, 100]);
    expect(H._rating(9)).toBe(100);
    expect(H._stars(0)).toBe(1);
    expect(H._stars(100)).toBe(5);
    expect(H._stars(80)).toBeCloseTo(4.2, 5);
  });

  test("escaping, placeholders and folding", () => {
    expect(H._esc(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
    expect(H._interp("{n} of {total}", { n: 2, total: 5 })).toBe("2 of 5");
    expect(H._interp("{n} {x}", { n: 1 })).toBe("1 {x}");
    expect(H._fold("  Café   de l’Île ")).toBe("cafe de l'ile");
  });

  test("only safe links and same-origin pictures get through", () => {
    expect(H._sameOrigin("/api/proxy/image?url=x&sig=y")).toBe(true);
    expect(H._sameOrigin("//evil.example/x.jpg")).toBe(false);
    expect(H._sameOrigin("/\\evil.example")).toBe(false);
    expect(H._sameOrigin("https://evil.example/x.jpg", "https://search.example")).toBe(false);
    expect(H._sameOrigin("https://search.example/api/proxy/image?x", "https://search.example")).toBe(true);
    expect(H._httpUrl("javascript:alert(1)")).toBe("");
    expect(H._httpUrl("https://example.org/a b")).toBe("https://example.org/a%20b");
    expect(H._telUrl("+33 4 78 30 48 55; +33 6 00 00 00 00")).toBe("tel:+33478304855");
    expect(H._telUrl("call me")).toBe("");
    expect(H._mailUrl("hello@example.org")).toBe("mailto:hello@example.org");
    expect(H._mailUrl("x@y")).toBe("");
    expect(H._color("#E2001A")).toBe("#E2001A");
    expect(H._color("red;background:url(x)")).toBe("");
    expect(H._cleanName("  a\u0000b   c ")).toBe("a b c");
  });

  test("the directions route's maneuvers become an icon and a turn angle", () => {
    const turns = Object.fromEntries(
      ["depart", "arrive", "straight", "uturn", "roundabout", "merge", "turn-left", "turn-right", "turn-slight-left", "turn-sharp-right", "fork-left", "fork-right", "ramp-left", "ramp-right"].map(
        (m) => [m, H._maneuverTurn(m)],
      ),
    );
    expect(turns).toEqual({
      depart: "depart",
      arrive: "arrive",
      straight: "0",
      uturn: "uturn",
      roundabout: "roundabout",
      merge: "0",
      "turn-left": "-90",
      "turn-right": "90",
      "turn-slight-left": "-45",
      "turn-sharp-right": "135",
      "fork-left": "-45",
      "fork-right": "45",
      "ramp-left": "-45",
      "ramp-right": "45",
    });
    expect(H._maneuverTurn(undefined)).toBe("0");
  });
});

describe("trankil-maps client: views in the address bar", () => {
  test("a place, with its tab", () => {
    expect(H._buildHash({ v: "place", osm: "node/123" })).toBe("place=node/123");
    expect(H._buildHash({ v: "place", osm: "way/9", tab: "reviews" })).toBe("place=way/9&tab=reviews");
    expect(H._buildHash({ v: "place", osm: "way/9", tab: "overview" })).toBe("place=way/9");
    expect(H._parseHash("#place=node/123&tab=photos")).toEqual({ v: "place", osm: "node/123", tab: "photos" });
    expect(H._parseHash("#place=node/123&tab=evil")).toEqual({ v: "place", osm: "node/123" });
    expect(H._parseHash("#place=javascript:x")).toBe(null);
  });

  test("directions round-trip, and 'my location' never writes coordinates", () => {
    const view = {
      v: "dir",
      mode: "transit",
      from: { at: [45.7745, 4.8319], name: "Croix-Rousse", osm: "node/29867721" },
      to: { at: [45.757814, 4.832011], name: "Lyon & co" },
      when: { kind: "arrive", value: "2026-12-21T09:30" },
    };
    const hash = H._buildHash(view);
    expect(hash).toBe("dir=transit&from=45.77450,4.83190&fromName=Croix-Rousse&fromOsm=node/29867721&to=45.75781,4.83201&toName=Lyon+%26+co&time=2026-12-21T09:30&arrive=1");
    expect(H._parseHash(`#${hash}`)).toEqual({
      v: "dir",
      mode: "transit",
      from: { at: [45.7745, 4.8319], name: "Croix-Rousse", osm: "node/29867721" },
      to: { at: [45.75781, 4.83201], name: "Lyon & co" },
      when: { kind: "arrive", value: "2026-12-21T09:30" },
    });
    const me = H._buildHash({ v: "dir", mode: "car", from: { at: [45.1, 5.2], name: "My location", me: true }, to: null });
    expect(me).toBe("dir=car&from=me");
    expect(H._parseHash(`#${me}`)).toEqual({ v: "dir", mode: "car", from: null, to: null });
    expect(H._parseHash("#dir=plane&to=1,2")).toEqual({ v: "dir", mode: "", from: null, to: { at: [1, 2], name: "" } });
  });

  test("saved places, a nearby search, and nothing for the results", () => {
    expect(H._buildHash({ v: "saved" })).toBe("saved");
    expect(H._parseHash("#saved")).toEqual({ v: "saved" });
    const near = { v: "list", near: "cafes", around: { at: [45.76, 4.83], name: "Les Halles", osm: "way/1" } };
    expect(H._buildHash(near)).toBe("near=cafes&at=45.76000,4.83000&name=Les+Halles&osm=way/1");
    expect(H._parseHash(`#${H._buildHash(near)}`)).toEqual(near);
    expect(H._parseHash("#near=casinos&at=1,2")).toBe(null);
    expect(H._buildHash({ v: "results" })).toBe("");
    expect(H._parseHash("")).toBe(null);
    expect(H._parseHash("#map=12/45/4")).toBe(null);
  });

  test("the history key of a search, and the address Share copies", () => {
    expect(H._baseKey({ degoog: true, query: "bakeries", type: "tab:trankil-maps-tab" }, "")).toBe("tab:trankil-maps-tab|bakeries");
    expect(H._baseKey(null, "?q=lyon&type=tab:trankil-maps-tab")).toBe("tab:trankil-maps-tab|lyon");
    expect(H._baseKey(null, "")).toBe("");
    expect(H._shareUrl("https://s.example/search?q=lyon&type=tab%3Atrankil-maps-tab#old", null, "place=node/1")).toBe(
      "https://s.example/search?q=lyon&type=tab%3Atrankil-maps-tab#place=node/1",
    );
    expect(H._shareUrl("https://s.example/search", { degoog: true, query: "lyon", type: "tab:x" }, "saved")).toBe("https://s.example/search?q=lyon&type=tab%3Ax#saved");
  });
});

describe("trankil-maps client: signed reviews", () => {
  const algo = { name: "ECDSA", namedCurve: "P-256" };

  const _sign = async (fields, { now = Date.now() } = {}) => {
    const pair = await crypto.subtle.generateKey(algo, true, ["sign", "verify"]);
    const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
    const spki = await crypto.subtle.exportKey("spki", pair.publicKey);
    const pem = H._pem(spki);
    const input = H._signingInput(H._jwsHeader(pem, jwk), H._reviewPayload({ now, ...fields }));
    const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, new TextEncoder().encode(input));
    return { jwt: H._jws(input, signature), pem, jwk };
  };

  test("base64url and the PEM key id look like Mangrove's own client", async () => {
    expect(H._b64url(new Uint8Array([251, 255, 254]))).toBe("-__-");
    expect(H._b64url(new Uint8Array([1]))).toBe("AQ");
    expect(H._b64urlText("héllo ✓")).toBe(Buffer.from("héllo ✓").toString("base64url"));
    expect(H._b64url(new Uint8Array(100000).fill(7))).toBe(Buffer.alloc(100000, 7).toString("base64url"));
    const pair = await crypto.subtle.generateKey(algo, true, ["sign", "verify"]);
    const pem = H._pem(await crypto.subtle.exportKey("spki", pair.publicKey));
    expect(pem).toMatch(/^-----BEGIN PUBLIC KEY-----MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE[A-Za-z0-9+/]{86}==-----END PUBLIC KEY-----$/);
  });

  test("the payload: rating, trimmed text, nickname, OSM id, language and client", () => {
    const p = H._reviewPayload({
      sub: "geo:45.7710918,4.8679589?q=Al%20Forno&u=30",
      stars: 4,
      opinion: `  ${"é".repeat(1200)}  `,
      nickname: " Zoé\u0007 ",
      origin: "https://search.example",
      now: 1766200000999,
      osm: "node/123",
      language: "fr",
    });
    expect(p.iat).toBe(1766200000);
    expect(p.rating).toBe(75);
    expect([...p.opinion]).toHaveLength(1000);
    expect(p.metadata).toEqual({ nickname: "Zoé", client_id: "https://search.example", osm_id: "node/123", language: "fr" });
    const bare = H._reviewPayload({ sub: "geo:1,2?q=x", stars: 1, opinion: "  ", nickname: "", origin: "file://", now: 0, osm: "nope", language: "fr-FR" });
    expect(bare).toEqual({ iat: 0, sub: "geo:1,2?q=x", rating: 0 });
  });

  test("a review signed here passes the review route's own checks", async () => {
    const sub = "geo:45.7710918,4.8679589?q=Al%20Forno&u=30";
    const { jwt, pem, jwk } = await _sign({ sub, stars: 5, opinion: "Très bonnes pizzas.", nickname: "Zoé", origin: "https://search.example", osm: "way/42", language: "fr" });
    const [head, body, sig] = jwt.split(".");
    expect(_b64urlDecode(sig)).toHaveLength(64);
    const header = JSON.parse(_b64urlDecode(head).toString());
    expect(header).toEqual({ alg: "ES256", typ: "JWT", kid: pem, jwk: header.jwk });
    expect(typeof header.jwk).toBe("string");
    expect(JSON.parse(header.jwk)).toEqual({ alg: "ES256", crv: "P-256", ext: true, key_ops: ["verify"], kty: "EC", x: jwk.x, y: jwk.y });
    expect(JSON.parse(_b64urlDecode(body).toString()).sub).toBe(sub);
    const out = await checkReview(jwt);
    expect(out.sub).toBe(sub);
    expect(out.metadata).toEqual({ nickname: "Zoé", client_id: "https://search.example", osm_id: "way/42", language: "fr" });
  });

  test("a tampered review fails the route's signature check", async () => {
    const { jwt } = await _sign({ sub: "geo:45.77,4.86?q=Al%20Forno&u=30", stars: 3, opinion: "ok" });
    const [head, , sig] = jwt.split(".");
    const forged = H._b64urlText(JSON.stringify({ iat: Math.floor(Date.now() / 1000), sub: "geo:45.77,4.86?q=Al%20Forno&u=30", rating: 100 }));
    await expect(checkReview(`${head}.${forged}.${sig}`)).rejects.toThrow("signature");
  });
});

describe("trankil-maps client: smooth zoom and gliding", () => {
  test("a mouse wheel notch is one level; a trackpad zooms in proportion to its delta", () => {
    expect(H._isNotch({ deltaMode: 1, deltaY: 3 })).toBe(true);
    expect(H._isNotch({ deltaMode: 2, deltaY: -1 })).toBe(true);
    expect(H._isNotch({ deltaMode: 0, deltaY: 100 })).toBe(true);
    expect(H._isNotch({ deltaMode: 0, deltaY: -53 })).toBe(true);
    expect(H._isNotch({ deltaMode: 0, deltaY: 4.000244140625 })).toBe(true);
    expect(H._isNotch({ deltaMode: 0, deltaY: -12.000732421875 })).toBe(true);
    expect(H._isNotch({ deltaMode: 0, deltaY: 4 })).toBe(false);
    expect(H._isNotch({ deltaMode: 0, deltaY: 12.5 })).toBe(false);
    expect(H._isNotch({ deltaMode: 0, deltaY: 3.2, ctrlKey: true })).toBe(false);
    expect(H._isNotch({ deltaMode: 0, deltaY: 0 })).toBe(false);
    expect(H._wheelLevels({ deltaY: -35, ctrlKey: true })).toBeCloseTo(0.5, 5);
    expect(H._wheelLevels({ deltaY: 60 })).toBeCloseTo(-0.5, 5);
    expect(H._wheelLevels({ deltaY: -5000 })).toBe(1);
    expect(H._wheelLevels({})).toBe(-0);
  });

  test("an animation eases out and ends exactly on its target", () => {
    expect(H._easeOut(0)).toBe(0);
    expect(H._easeOut(1)).toBe(1);
    expect(H._easeOut(2)).toBe(1);
    expect(H._easeOut(-1)).toBe(0);
    expect(H._easeOut(0.5)).toBeCloseTo(0.875, 5);
  });

  test("fitting a view zooms around the one point that stays still on screen", () => {
    const c = { x: 1000, y: 800 };
    const t = { x: 1100, y: 700 };
    const p = H._pivot(c, 1, t, 2);
    expect(H._pivot(c, 1, t, 1)).toBe(null);
    for (const k of ["x", "y"]) expect((p[k] - c[k]) * 1).toBeCloseTo((p[k] - t[k]) * 2, 6);
    const back = H._pivot(t, 2, c, 1);
    expect(back.x).toBeCloseTo(p.x, 6);
  });

  test("a drag let go at speed glides on; one that stopped first does not", () => {
    const moving = [
      { t: 0, x: 100, y: 100 },
      { t: 40, x: 140, y: 120 },
      { t: 80, x: 180, y: 140 },
    ];
    const v = H._glideVelocity(moving, 90);
    expect(v.vx).toBeCloseTo((80 / 80) * (1000 / 60), 5);
    expect(v.vy).toBeCloseTo((40 / 80) * (1000 / 60), 5);
    expect(H._glideVelocity(moving, 300)).toBe(null);
    expect(H._glideVelocity([{ t: 0, x: 0, y: 0 }], 5)).toBe(null);
    expect(H._glideVelocity([], 5)).toBe(null);
    const old = [{ t: 0, x: 0, y: 0 }, { t: 500, x: 10, y: 0 }, { t: 520, x: 30, y: 0 }];
    expect(H._glideVelocity(old, 530).vx).toBeCloseTo((20 / 20) * (1000 / 60), 5);
  });
});

describe("trankil-maps client: names beside markers", () => {
  const item = (x, y, w, weak = false) => ({ mark: [x - 12, y - 12, x + 12, y + 12], label: w ? [x + 16, y - 8, x + 16 + w, y + 8] : null, weak });

  test("a name is kept when it covers no other marker and no name kept before it", () => {
    expect(H._placeLabels([item(100, 100, 80), item(300, 100, 80)])).toEqual([true, true]);
    expect(H._placeLabels([item(100, 100, 80), item(150, 104, 80)])).toEqual([false, true]);
    expect(H._placeLabels([item(100, 100, 80), item(120, 140, 80), item(130, 110, 0)])).toEqual([false, true, false]);
    expect(H._placeLabels([item(100, 100, 60), item(100, 300, 60), item(100, 112, 60)])).toEqual([true, true, false]);
    expect(H._placeLabels([item(100, 100, 60), item(110, 106, 60)])).toEqual([false, true]);
  });

  test("the places in view never hide a result's name, but give way to it", () => {
    expect(H._placeLabels([item(100, 100, 80), item(150, 100, 60, true)])).toEqual([true, false]);
    expect(H._placeLabels([item(100, 100, 80, true), item(150, 100, 60, true)])).toEqual([false, true]);
  });
});

describe("trankil-maps client: places in view", () => {
  const icons = new Set(ICONS);

  test("the client knows the same colour groups as the server", () => {
    expect([...H.GROUPS].sort()).toEqual([...GROUPS].sort());
  });

  test("the box asked for: the visible box and a margin, back in range, never across the date line", () => {
    const b = H._ivBox({ west: 4.8, south: 45.7, east: 4.9, north: 45.8 }, 0.15);
    expect(b.west).toBeCloseTo(4.785, 6);
    expect(b.east).toBeCloseTo(4.915, 6);
    expect(b.south).toBeCloseTo(45.685, 6);
    expect(b.north).toBeCloseTo(45.815, 6);
    expect(H._bboxParam(b)).toBe("4.78500,45.68500,4.91500,45.81500");
    const wrapped = H._ivBox({ west: 364.8, south: 45.7, east: 364.9, north: 45.8 }, 0);
    expect(wrapped.west).toBeCloseTo(4.8, 6);
    expect(wrapped.east).toBeCloseTo(4.9, 6);
    expect(H._ivBox({ west: 179.9, south: 0, east: 180.1, north: 0.2 }, 0)).toBe(null);
    expect(H._ivBox({ west: 0, south: 84.9, east: 1, north: 84.99 }, 0.5).north).toBe(85);
    expect(H._ivBox(null)).toBe(null);
    const capped = H._ivBox({ west: 2.2, south: 48.8, east: 2.46, north: 48.9 }, 0.15, H.IV_MAX_DEG);
    expect(capped.east - capped.west).toBeCloseTo(0.29, 6);
    expect(capped.north - capped.south).toBeCloseTo(0.13, 6);
    expect(H._ivBox({ west: 2, south: 48.8, east: 2.4, north: 48.9 }, 0.15, H.IV_MAX_DEG)).toBe(null);
  });

  test("an answer's places are checked one by one", () => {
    const good = { osm: "node/1", name: " Chez\u0000 Nous ", at: [45.76, 4.83], icon: "restaurant", group: "food", kind: "Pizzeria", status: { open: true, text: "Open · closes 22:00" } };
    expect(H._cleanIv(good, icons)).toEqual({ osm: "node/1", name: "Chez Nous", at: [45.76, 4.83], icon: "restaurant", group: "food", kind: "Pizzeria", status: { open: true, text: "Open · closes 22:00" } });
    expect(H._cleanIv({ ...good, icon: '"><script>', group: "evil", status: "open" }, icons)).toMatchObject({ icon: "place", group: "generic", status: null });
    expect(H._cleanIv({ ...good, osm: "javascript:1" }, icons)).toBe(null);
    expect(H._cleanIv({ ...good, name: "" }, icons)).toBe(null);
    expect(H._cleanIv({ ...good, at: [95, 0] }, icons)).toBe(null);
    expect(H._cleanIv(null, icons)).toBe(null);
  });

  test("the list follows the map: nearest to the centre first", () => {
    const places = [
      { osm: "node/1", at: [45.8, 4.8] },
      { osm: "node/2", at: [45.7605, 4.8301] },
      { osm: "node/3", at: [45.77, 4.84] },
    ];
    const sorted = H._byDistance(places, [45.76, 4.83]);
    expect(sorted.map((p) => p.osm)).toEqual(["node/2", "node/3", "node/1"]);
    expect(sorted[0].dist).toBeLessThan(100);
    expect(places[0].dist).toBeUndefined();
  });

  test("the map view kept for the session is used only when valid and under 6 hours old", () => {
    const now = 1766200000000;
    const view = { lat: 48.8566, lon: 2.3522, z: 12, at: now - 60000 };
    expect(H._recentView(view, now)).toEqual({ lat: 48.8566, lon: 2.3522, z: 12 });
    expect(H._recentView({ ...view, at: now - 6 * 3600 * 1000 - 1 }, now)).toBe(null);
    expect(H._recentView({ ...view, at: now + 1000 }, now)).toBe(null);
    expect(H._recentView({ ...view, z: 12.5 }, now)).toBe(null);
    expect(H._recentView({ ...view, z: 30 }, now)).toBe(null);
    expect(H._recentView({ ...view, lat: "48" }, now)).toBe(null);
    expect(H._recentView({ ...view, lon: 200 }, now)).toBe(null);
    expect(H._recentView(null, now)).toBe(null);
    expect(H._recentView("x", now)).toBe(null);
  });
});

describe("trankil-maps client: the low-zoom backdrop", () => {
  const view = { cx: 33000, cy: 22000, w: 1400, h: 800, z: 16 };

  test("a handful of tiles three levels up, widened as much as twelve tiles allow, around the view", () => {
    const r = H._backRange(view, 13, 12);
    const count = (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1);
    expect(count).toBeLessThanOrEqual(12);
    expect(r.k).toBeGreaterThanOrEqual(2);
    const out = H._backRect(view, 13, r.k);
    expect(r.x0 * 256).toBeLessThanOrEqual(out.left);
    expect((r.x1 + 1) * 256).toBeGreaterThanOrEqual(out.right);
    expect(r.y0 * 256).toBeLessThanOrEqual(out.top);
    expect((r.y1 + 1) * 256).toBeGreaterThanOrEqual(out.bottom);
    const phone = H._backRange({ cx: 33000, cy: 22000, w: 390, h: 700, z: 16 }, 13, 12);
    expect(phone.k).toBe(4);
    expect(H._backRange({ ...view, w: 40000, h: 30000 }, 13, 12)).toBe(null);
  });

  test("near the poles the rows stop at the edge of the world", () => {
    const r = H._backRange({ cx: 1000, cy: 100, w: 1400, h: 800, z: 5 }, 2, 12);
    expect(r.y0).toBe(0);
    expect(r.y1).toBeLessThanOrEqual(3);
  });

  test("made again only when the level moved two levels or the view left it", () => {
    const r = H._backRange(view, 13, 12);
    const back = { z: 13, forZ: 16, ...r };
    expect(H._backStale(null, view)).toBe(true);
    expect(H._backStale(back, view)).toBe(false);
    expect(H._backStale(back, { ...view, z: 17, cx: view.cx * 2, cy: view.cy * 2 })).toBe(false);
    expect(H._backStale(back, { ...view, z: 18, cx: view.cx * 4, cy: view.cy * 4 })).toBe(true);
    expect(H._backStale(back, { ...view, z: 14, cx: view.cx / 4, cy: view.cy / 4 })).toBe(true);
    expect(H._backStale(back, { ...view, cx: view.cx + 100 })).toBe(false);
    expect(H._backStale(back, { ...view, cx: view.cx + 4000 })).toBe(true);
  });
});
