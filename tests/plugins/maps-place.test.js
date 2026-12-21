import { afterAll, afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale } from "../helpers.js";
import { resetConfig } from "../../plugins/trankil-maps/lib/config.js";
import { resetThrottle } from "../../plugins/trankil-maps/lib/geocode.js";
import { initPlace, reviewSubject } from "../../plugins/trankil-maps/lib/place/routes.js";
import { resetPlace } from "../../plugins/trankil-maps/lib/place/env.js";
import { allowedImage, forgetPhotos, knownPhoto } from "../../plugins/trankil-maps/lib/place/images.js";
import { nameKey, parseSubject } from "../../plugins/trankil-maps/lib/place/reviews.js";
import { checkReview, resetSubmit } from "../../plugins/trankil-maps/lib/place/submit.js";

const { routes, bank, mod } = await loadPlugin("trankil-maps");
const { tab } = mod;
const fr = await readLocale("trankil-maps", "fr");
const t = makeLocaleTranslate({ en: bank, fr });
for (const route of routes) route.t = t;

const FRIDAY_10_PARIS = new Date("2026-12-18T09:00:00Z");
const UA = /^Trankil-degoog\/\d+\.\d+\.\d+ \(\+https:\/\/github\.com\/degoog-org\/degoog\)$/;
const GEOCODER = "https://nominatim.example.org";
const OSM = "node/1428908332";
const SUBJECT = "geo:45.7710918,4.8679589?q=Al%20Forno&u=30";

const NOMINATIM = [
  {
    place_id: 90398954,
    osm_type: "node",
    osm_id: 1428908332,
    lat: "45.7710918",
    lon: "4.8679589",
    category: "amenity",
    type: "restaurant",
    place_rank: 30,
    addresstype: "amenity",
    name: "Al Forno",
    display_name: "Al Forno, 59, Cours Émile Zola, Charpennes, Villeurbanne, Lyon, Métropole de Lyon, Rhône, France, 69100, France",
    address: {
      amenity: "Al Forno",
      house_number: "59",
      road: "Cours Émile Zola",
      suburb: "Charpennes",
      town: "Villeurbanne",
      postcode: "69100",
      country: "France",
      country_code: "fr",
    },
    extratags: {
      level: "0",
      phone: "+33 7 83 55 92 76",
      cuisine: "pizza;italian",
      website: "https://pastalaforno.fr/",
      "website:menu": "https://pastalaforno.fr/fr/services",
      opening_hours: "Tu-Th 12:00-23:00; Fr-Su 12:00-23:30",
      indoor_seating: "yes",
      outdoor_seating: "yes",
      "diet:vegetarian": "yes",
      wheelchair: "limited",
      internet_access: "wlan",
      "internet_access:fee": "no",
      "contact:instagram": "alforno_pizza_officiel",
      "contact:facebook": "https://www.facebook.com/alforno",
      "contact:twitter": "https://evil.example.com/alforno",
      "contact:mastodon": "@alforno@mastodon.social",
      email: "contact@pastalaforno.fr",
      "payment:debit_cards": "yes",
      "payment:credit_cards": "yes",
      "payment:cash": "yes",
      "payment:visa": "yes",
      "payment:cb": "yes",
      "payment:cheque": "no",
      operator: "Al Forno SARL",
      description: "Pizzas au feu de bois",
      "description:en": "Wood-fired pizzas",
      wikidata: "Q111111111",
      image: "https://commons.wikimedia.org/wiki/File:Al_Forno_Villeurbanne.jpg",
    },
    namedetails: { name: "Al Forno" },
    boundingbox: ["45.7710418", "45.7711418", "4.8679089", "4.8680089"],
  },
];

const WD_ENTITY = {
  entities: {
    Q111111111: {
      type: "item",
      id: "Q111111111",
      descriptions: { fr: { language: "fr", value: "pizzeria à Villeurbanne" }, en: { language: "en", value: "pizzeria in Villeurbanne" } },
      sitelinks: {
        enwiki: { site: "enwiki", title: "Al Forno (restaurant)", badges: [] },
        frwiki: { site: "frwiki", title: "Al Forno (Villeurbanne)", badges: [] },
      },
    },
  },
  success: 1,
};

const WD_CLAIMS = {
  claims: {
    P18: [{ mainsnak: { snaktype: "value", property: "P18", datavalue: { value: "Al Forno salle.jpg", type: "string" }, datatype: "commonsMedia" }, rank: "normal" }],
  },
};

const _summary = (lang, title, extract) => ({
  type: "standard",
  title,
  lang,
  extract,
  content_urls: { desktop: { page: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}` } },
});

const WP_EN = _summary("en", "Al Forno (restaurant)", "Al Forno is a pizzeria in Villeurbanne.");
const WP_FR = _summary("fr", "Al Forno (Villeurbanne)", "Al Forno est une pizzeria de Villeurbanne.");

const _thumb = (file, width) =>
  `https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/${file}/${width}px-${file}?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail`;

const COMMONS = {
  batchcomplete: true,
  query: {
    normalized: [{ from: "File:Al Forno salle.jpg", to: "File:Al Forno salle.jpg" }],
    pages: [
      {
        ns: 6,
        title: "File:Al Forno salle.jpg",
        imageinfo: [
          {
            thumburl: "https://images.example.net/Al_Forno_salle.jpg",
            url: "https://images.example.net/Al_Forno_salle_full.jpg",
            descriptionurl: "https://commons.wikimedia.org/wiki/File:Al_Forno_salle.jpg",
            mime: "image/jpeg",
            extmetadata: {},
          },
        ],
      },
      {
        ns: 6,
        title: "File:Al Forno Villeurbanne.jpg",
        imageinfo: [
          {
            thumburl: _thumb("Al_Forno_Villeurbanne.jpg", 500),
            responsiveUrls: { 2: _thumb("Al_Forno_Villeurbanne.jpg", 1280) },
            url: "https://upload.wikimedia.org/wikipedia/commons/a/a8/Al_Forno_Villeurbanne.jpg?utm_source=commons.wikimedia.org",
            descriptionurl: "https://commons.wikimedia.org/wiki/File:Al_Forno_Villeurbanne.jpg",
            mime: "image/jpeg",
            extmetadata: {
              DateTimeOriginal: { value: "2024-05-17 12:30:00" },
              Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:Jean">Jean &amp; Marie</a>' },
              LicenseShortName: { value: "CC BY-SA 4.0" },
            },
          },
        ],
      },
    ],
  },
};

const _feature = (id, lon, lat, base, extra = {}) => ({
  id,
  type: "Feature",
  geometry: { type: "Point", coordinates: [lon, lat] },
  assets: {
    thumb: { href: `${base}/${id}/thumb.jpg` },
    sd: { href: `${base}/${id}/sd.jpg` },
    hd: { href: `${base}/${id}/hd.jpg` },
  },
  providers: [{ name: "ecartip", roles: ["producer"] }],
  properties: { datetime: "2026-06-01T08:53:24+00:00", license: "etalab-2.0", "view:azimuth": 264, ...extra },
});

const PANORAMAX = {
  features: [
    _feature("c6b9d9f6-96f6-4fc5-a5c9-a225b7f15cea", 4.867955, 45.7709548, "https://panoramax.ign.fr/api/pictures", { license: "CC-BY-SA-4.0", "view:azimuth": 456 }),
    _feature("d5cdcbf4-cb16-4792-8502-00a3cfc5852a", 4.8679511, 45.7709735, "https://panoramax-storage-public-fast.s3.gra.perf.cloud.ovh.net/derivates"),
    _feature("11111111-1111-4111-8111-111111111111", 4.86796, 45.77096, "http://panoramax.example.org/pictures"),
    _feature("22222222-2222-4222-8222-222222222222", 4.86796, 45.77096, "https://192.168.1.10/pictures"),
    _feature("33333333-3333-4333-8333-333333333333", 4.86796, 45.77096, "https://storage.panoramax.local/pictures"),
    _feature("44444444-4444-4444-8444-444444444444", 4.8740, 45.7740, "https://panoramax.ign.fr/api/pictures"),
  ],
};

const PEM_A = "-----BEGIN PUBLIC KEY-----MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEA3rFgVgvnmEsg8n/3jZI/II1PaTEs6684JLxux7KjP/EGZrhKOQICfmknyiSyPbCURJUNrnxhs+tO/SohXKrhg==-----END PUBLIC KEY-----";

const REAL_JWT =
  "eyJhbGciOiJFUzI1NiIsImtpZCI6Ii0tLS0tQkVHSU4gUFVCTElDIEtFWS0tLS0tTUZrd0V3WUhLb1pJemowQ0FRWUlLb1pJemowREFRY0RRZ0FFQTNyRmdWZ3ZubUVzZzhuLzNqWkkvSUkxUGFURXM2Njg0Skx4dXg3S2pQL0VHWnJoS09RSUNmbWtueWlTeVBiQ1VSSlVOcm54aHMrdE8vU29oWEtyaGc9PS0tLS0tRU5EIFBVQkxJQyBLRVktLS0tLSIsImp3ayI6IntcImFsZ1wiOlwiRVMyNTZcIixcImNydlwiOlwiUC0yNTZcIixcImV4dFwiOnRydWUsXCJrZXlfb3BzXCI6W1widmVyaWZ5XCJdLFwia3R5XCI6XCJFQ1wiLFwieFwiOlwiQTNyRmdWZ3ZubUVzZzhuXzNqWklfSUkxUGFURXM2Njg0Skx4dXg3S2pQOFwiLFwieVwiOlwieEJtYTRTamtDQW41cEo4b2tzajJ3bEVTVkRhNThZYlByVHYwcUlWeXE0WVwifSIsImVuYyI6InV0Zi04In0.eyJzdWIiOiJnZW86NDUuNzcxMDkxOCw0Ljg2Nzk1ODk_dT0zMCZxPUFsJTIwRm9ybm8iLCJyYXRpbmciOjgwLCJvcGluaW9uIjoiVHLDqHMgc3ltcGEgZXQgcmFwaWRlIGF2ZWMgZGUgYm9ubmVzIHBpenphcyIsIm1ldGFkYXRhIjp7ImNsaWVudF9pZCI6Imh0dHBzOi8vbWFwY29tcGxldGUub3JnL2Zvb2QuaHRtbD9sYXQ9NDEuMTEyNDcwNyZsb249NC44Njc5NTg5I25vZGUvMTQyODkwODMzMiIsIm9zbV9pZCI6Im5vZGUvMTQyODkwODMzMi8xNCJ9LCJpYXQiOjE3OTY3NTY4Nzl9.j22fiYBpNiExYfMpBgJMFZfOOp4ESPDMdauqEhnYg2925AC5Q0Ddsw-NiCajqsKGvub1yvqI6OcaRFDnyt7sqA";
const REAL_IAT = 1796756879;

const _review = (signature, payload, kid = PEM_A) => ({ signature, jwt: "x.y.z", kid, payload });

const MANGROVE = {
  reviews: [
    _review("j22fiYBpNiExYfMpBgJMFZfOOp4ESPDMdauqEhnYg2925AC5Q0Ddsw-NiCajqsKGvub1yvqI6OcaRFDnyt7sqA", {
      iat: 1765220879,
      sub: SUBJECT,
      rating: 80,
      opinion: "Très sympa et rapide avec de bonnes pizzas",
      metadata: { client_id: "https://mapcomplete.org/food.html", osm_id: "node/1428908332/14" },
    }),
    _review("second-signature-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", {
      iat: 1765900000,
      sub: "geo:45.77109,4.86796?q=al%20forno&u=10",
      rating: 100,
      opinion: "Best pizza in town",
      images: [{ src: "https://files.mangrove.reviews/R7i2BumMXKSzQx5gjDfk4UUMNomUNyk9nTr4", label: null }, { src: "https://evil.example.com/x.jpg" }],
      metadata: { nickname: "  Luigi  " },
    }),
    _review("third-original-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", { iat: 1765000000, sub: SUBJECT, rating: 0, opinion: "Cold." }),
    _review("edit-of-third-ccccccccccccccccccccccccccccccccccccccccccccccc", {
      iat: 1765500000,
      sub: "urn:maresi:third-original-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      action: "edit",
      rating: 50,
      opinion: "Better the second time.",
    }),
    _review("comment-dddddddddddddddddddddddddddddddddddddddddddddddddddddd", { iat: 1765600000, sub: "urn:maresi:abc", opinion: "I disagree" }),
    _review("empty-eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee", { iat: 1765600000, sub: SUBJECT }),
    _review("far-future-ffffffffffffffffffffffffffffffffffffffffffffffffffff", { iat: 1e20, sub: SUBJECT, rating: 10 }),
  ],
  issuers: null,
  maresi_subjects: null,
};

const UPSTREAM = {
  lookup: [/nominatim\.example\.org\/lookup\?/, NOMINATIM],
  entity: [/wikidata\.org\/w\/api\.php\?action=wbgetentities/, WD_ENTITY],
  claims: [/wikidata\.org\/w\/api\.php\?action=wbgetclaims/, WD_CLAIMS],
  wpEn: [/^https:\/\/en\.wikipedia\.org\/api\/rest_v1\/page\/summary\//, WP_EN],
  wpFr: [/^https:\/\/fr\.wikipedia\.org\/api\/rest_v1\/page\/summary\//, WP_FR],
  commons: [/^https:\/\/commons\.wikimedia\.org\/w\/api\.php\?/, COMMONS],
  panoramax: [/^https:\/\/api\.panoramax\.xyz\/api\/search\?/, PANORAMAX],
  mangrove: [/^https:\/\/api\.mangrove\.reviews\/reviews\?/, MANGROVE],
  submit: [/^https:\/\/api\.mangrove\.reviews\/submit$/, () => new Response("true", { status: 200, headers: { "Content-Type": "application/json" } })],
};

const _routes = (overrides = {}) => Object.entries({ ...UPSTREAM, ...overrides }).map(([, r]) => r).filter(Boolean);

const useFetch = (overrides = {}) => {
  const fetch = fakeFetch(_routes(overrides));
  initPlace(fakePluginContext({ fetch }));
  return fetch;
};

const call = async (path, query = {}) => {
  const route = routes.find((r) => r.method === "get" && r.path === path);
  const url = new URL(`http://localhost/api/plugin/trankil-maps${path}`);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  const res = await route.handler(new Request(url), { authenticated: false });
  return { status: res.status, body: await res.json() };
};

const post = async (body, headers = {}) => {
  const route = routes.find((r) => r.method === "post" && r.path === "/review");
  const req = new Request("http://localhost/api/plugin/trankil-maps/review", {
    method: "POST",
    body,
    headers: { "Content-Type": "text/plain;charset=UTF-8", Origin: "http://localhost", "Sec-Fetch-Site": "same-origin", ...headers },
  });
  const res = await route.handler(req, { authenticated: false });
  return { status: res.status, body: await res.json() };
};

const _b64url = (bytes) => Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const _text64 = (value) => _b64url(new TextEncoder().encode(typeof value === "string" ? value : JSON.stringify(value)));

const newKeys = async () => {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const spki = new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey));
  const pem = `-----BEGIN PUBLIC KEY-----${Buffer.from(spki).toString("base64")}-----END PUBLIC KEY-----`;
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  return { ...pair, pem, jwk };
};

const KEYS = await newKeys();
const OTHER = await newKeys();

const sign = async (payload, { keys = KEYS, header } = {}) => {
  const head = header ?? { alg: "ES256", kid: keys.pem, jwk: JSON.stringify(keys.jwk), enc: "utf-8" };
  const input = `${_text64(head)}.${_text64(payload)}`;
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keys.privateKey, new TextEncoder().encode(input)));
  return `${input}.${_b64url(sig)}`;
};

const payload = (extra = {}) => ({
  iat: Math.floor(Date.now() / 1000),
  sub: SUBJECT,
  rating: 75,
  opinion: "Super pizzas, accueil chaleureux.",
  metadata: { nickname: "Robin", client_id: "http://localhost" },
  ...extra,
});

const submits = (fetch) => fetch.calls.filter((c) => c.url.endsWith("/submit"));

beforeEach(() => {
  tab.configure({ geocoderUrl: GEOCODER, geocoderIntervalMs: "0" });
  resetThrottle();
  resetPlace();
  resetSubmit();
  setSystemTime(FRIDAY_10_PARIS);
});

afterEach(() => {
  setSystemTime();
});

afterAll(() => {
  resetConfig();
  resetThrottle();
  resetPlace();
});

describe("trankil-maps place: review subjects", () => {
  test.each([
    [{ name: "Al Forno", lat: 45.7710918, lon: 4.8679589 }, "geo:45.7710918,4.8679589?q=Al%20Forno&u=30"],
    [{ name: "Bouillon de l'île", lat: 48.8522927, lon: 2.355464 }, "geo:48.8522927,2.355464?q=Bouillon%20de%20l'%C3%AEle&u=30"],
    [{ name: "Bo&Mie", lat: 48.8640778, lon: 2.3504509 }, "geo:48.8640778,2.3504509?q=Bo%26Mie&u=30"],
    [{ name: "La Buvette de l’Académie du Climat", lat: 48.8560331, lon: 2.3556502 }, "geo:48.8560331,2.3556502?q=La%20Buvette%20de%20l%E2%80%99Acad%C3%A9mie%20du%20Climat&u=30"],
    [{ name: "  Le   Louis ", lat: 48.864256912345, lon: 2.3413659 }, "geo:48.8642569,2.3413659?q=Le%20Louis&u=30"],
  ])("writes %p the way Mangrove's clients do", (place, expected) => {
    expect(reviewSubject(place)).toBe(expected);
  });

  test("uses the OSM name tag, not the name in the visitor's language, and an optional uncertainty", () => {
    const place = { name: "Cathédrale de Cologne", tags: { name: "Kölner Dom" }, lat: 50.9413, lon: 6.958 };
    expect(reviewSubject(place)).toBe("geo:50.9413,6.958?q=K%C3%B6lner%20Dom&u=30");
    expect(reviewSubject(place, { u: 120 })).toBe("geo:50.9413,6.958?q=K%C3%B6lner%20Dom&u=120");
    expect(reviewSubject(place, { u: 20000 })).toContain("&u=30");
    expect(reviewSubject({ name: "", lat: 1, lon: 2 })).toBe(null);
    expect(reviewSubject({ name: "X", lat: Number.NaN, lon: 2 })).toBe(null);
  });

  test("parses geo subjects in either parameter order", () => {
    expect(parseSubject(SUBJECT)).toEqual({ lat: 45.7710918, lon: 4.8679589, name: "Al Forno", u: 30 });
    expect(parseSubject("geo:45.7710918,4.8679589?u=30&q=Al%20Forno")).toEqual({ lat: 45.7710918, lon: 4.8679589, name: "Al Forno", u: 30 });
  });

  test.each([
    "geo:45.77,4.86?u=30",
    "geo:45.77,4.86?q=Al%20Forno",
    "geo:45.77,4.86?q=Al%20Forno&u=20000",
    "geo:45.77,4.86?q=Al%20Forno&u=30&crs=wgs84",
    "geo:45.77,4.86?q=Al%20Forno&q=B&u=30",
    "geo:95.77,4.86?q=Al%20Forno&u=30",
    "geo:45.77,abc?q=Al%20Forno&u=30",
    "geo:45.77,4.86?q=%E0%A4%A&u=30",
    "geo:45.77,4.86?q=%0A&u=30",
    "geo:45.77,4.86?q=Al%20Forno&u=3.5",
    "https://example.com/?q=Al%20Forno&u=30",
    "urn:maresi:abc",
  ])("refuses the subject %p", (sub) => {
    expect(parseSubject(sub)).toBe(null);
  });

  test("compares names without case, accents or punctuation", () => {
    expect(nameKey("Café du Cadran")).toBe(nameKey("cafe du cadran!"));
    expect(nameKey("L’Atelier")).toBe(nameKey("L'atelier"));
    expect(nameKey("Al Forno")).not.toBe(nameKey("Al Fornaio"));
  });
});

describe("trankil-maps place: image allowlist", () => {
  test("keeps Commons, Mangrove and public https Panoramax hosts, without tracking parameters", () => {
    expect(allowedImage(_thumb("A.jpg", 500), "commons")).toBe("https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/A.jpg/500px-A.jpg");
    expect(allowedImage("https://upload.wikimedia.org/wikipedia/commons/a/a8/A.jpg", "commons")).toBe("https://upload.wikimedia.org/wikipedia/commons/a/a8/A.jpg");
    expect(allowedImage("https://files.mangrove.reviews/abc", "mangrove")).toBe("https://files.mangrove.reviews/abc");
    expect(allowedImage("https://images.panoramax.osm.be/x/thumb.jpg", "panoramax")).toBe("https://images.panoramax.osm.be/x/thumb.jpg");
  });

  test.each([
    ["https://evil.example.com/a.jpg", "commons"],
    ["https://upload.wikimedia.org.evil.com/a.jpg", "commons"],
    ["https://evil.example.com/a.jpg", "mangrove"],
    ["http://files.mangrove.reviews/abc", "mangrove"],
    ["https://files.mangrove.reviews:8443/abc", "mangrove"],
    ["https://user:pw@files.mangrove.reviews/abc", "mangrove"],
    ["https://127.0.0.1/a.jpg", "panoramax"],
    ["https://[::1]/a.jpg", "panoramax"],
    ["https://localhost/a.jpg", "panoramax"],
    ["https://nas.local/a.jpg", "panoramax"],
    ["https://pics.internal/a.jpg", "panoramax"],
    ["file:///etc/passwd", "panoramax"],
    ["javascript:alert(1)", "panoramax"],
    ["https://images.panoramax.osm.be/x.jpg", "somewhere"],
  ])("refuses %p for %p", (url, source) => {
    expect(allowedImage(url, source)).toBe("");
  });
});

describe("trankil-maps GET /place", () => {
  test.each([
    [{}],
    [{ osm: "" }],
    [{ osm: "node/abc" }],
    [{ osm: "node/0" }],
    [{ osm: "node/012" }],
    [{ osm: "nodes/12" }],
    [{ osm: "way/1/2" }],
    [{ osm: "node/12 " }],
    [{ osm: "N12" }],
    [{ osm: "node/1234567890123456" }],
    [{ osm: OSM, lang: "fr FR" }],
    [{ osm: OSM, lang: "<script>" }],
    [{ osm: OSM, lang: "x".repeat(40) }],
  ])("refuses %p", async (query) => {
    const fetch = useFetch();
    const { status, body } = await call("/place", query);
    expect(status).toBe(400);
    expect(body).toEqual({ ok: false, error: "bad-request" });
    expect(fetch.calls).toHaveLength(0);
  });

  test("builds the whole place page in English", async () => {
    const fetch = useFetch();
    const { status, body } = await call("/place", { osm: OSM, lang: "en" });
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    const place = body.place;
    expect(place).toMatchObject({
      osm: OSM,
      name: "Al Forno",
      kind: "Restaurant",
      at: [45.7710918, 4.8679589],
      address: { line: "59 Cours Émile Zola", city: "Villeurbanne", postcode: "69100" },
      phone: "+33 7 83 55 92 76",
      website: "https://pastalaforno.fr/",
      menu: "https://pastalaforno.fr/fr/services",
      email: "contact@pastalaforno.fr",
      cuisine: ["Pizza", "Italian"],
      description: "Wood-fired pizzas",
      operator: "Al Forno SARL",
      brand: "",
      edit: "https://www.openstreetmap.org/edit?node=1428908332",
      osmUrl: "https://www.openstreetmap.org/node/1428908332",
    });
    expect(place.socials).toEqual([
      { name: "Instagram", href: "https://www.instagram.com/alforno_pizza_officiel/" },
      { name: "Facebook", href: "https://www.facebook.com/alforno" },
      { name: "Mastodon", href: "https://mastodon.social/@alforno" },
    ]);
    expect(place.hours.raw).toBe("Tu-Th 12:00-23:00; Fr-Su 12:00-23:30");
    expect(place.hours.status).toEqual({ open: false, text: "Closed · opens 12:00 PM" });
    expect(place.hours.week.map((d) => d.day)).toEqual(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
    expect(place.hours.week.filter((d) => d.today).map((d) => d.day)).toEqual(["Friday"]);
    expect(place.hours.week[0].ranges).toEqual([]);
    expect(place.hours.week[4].ranges).toEqual(["12:00 PM–11:30 PM"]);
    expect(place.facts).toEqual([
      { key: "wheelchair", label: "Wheelchair access", value: "Limited" },
      { key: "outdoor_seating", label: "Outdoor seating", value: "Yes" },
      { key: "indoor_seating", label: "Indoor seating", value: "Yes" },
      { key: "internet_access", label: "Internet access", value: "Wi-Fi, free" },
      { key: "diet:vegetarian", label: "Vegetarian options", value: "Yes" },
      { key: "level", label: "Floor", value: "0" },
    ]);
    expect(place.payment).toEqual(["Cash", "Credit cards", "Debit cards", "Carte Bancaire (CB)", "Visa"]);
    expect(place.wikipedia).toEqual({
      title: "Al Forno (restaurant)",
      extract: "Al Forno is a pizzeria in Villeurbanne.",
      href: "https://en.wikipedia.org/wiki/Al_Forno_(restaurant)",
      lang: "en",
    });

    expect(body.photos.map((p) => p.source)).toEqual(["commons", "panoramax", "panoramax"]);
    // Commons goes through degoog's signed image proxy; Panoramax through this plugin's own /photo route (by id).
    const OWN = /^\/api\/plugin\/[\w-]+\/photo\?id=[a-f0-9]{32}$/;
    for (const photo of body.photos) {
      if (photo.source === "commons") {
        expect(photo.thumb.startsWith("/api/proxy/image?url=")).toBe(true);
        expect(photo.full.startsWith("/api/proxy/image?url=")).toBe(true);
      } else {
        expect(photo.thumb).toMatch(OWN);
        expect(photo.full).toMatch(OWN);
      }
    }
    const _target = async (u) => (OWN.test(u) ? await knownPhoto(u.split("id=")[1]) : decodeURIComponent(u));
    const [commons, ovh, ign] = body.photos;
    expect(decodeURIComponent(commons.thumb)).toContain("https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Al_Forno_Villeurbanne.jpg/500px-Al_Forno_Villeurbanne.jpg&sig=");
    expect(decodeURIComponent(commons.full)).toContain("/1280px-Al_Forno_Villeurbanne.jpg&sig=");
    expect(commons).toMatchObject({
      author: "Jean & Marie",
      license: "CC BY-SA 4.0",
      credit: "https://commons.wikimedia.org/wiki/File:Al_Forno_Villeurbanne.jpg",
      date: "2024-05-17",
    });
    expect(ign).toMatchObject({
      author: "ecartip",
      license: "CC BY-SA 4.0",
      heading: 96,
      date: "2026-06-01T08:53:24.000Z",
      credit: "https://api.panoramax.xyz/#focus=pic&pic=c6b9d9f6-96f6-4fc5-a5c9-a225b7f15cea",
    });
    expect(await _target(ign.full)).toContain("https://panoramax.ign.fr/api/pictures/c6b9d9f6-96f6-4fc5-a5c9-a225b7f15cea/sd.jpg");
    expect(ovh.license).toBe("Etalab 2.0");
    const targets = [];
    for (const p of body.photos) targets.push(await _target(p.thumb), await _target(p.full));
    expect(targets.every(Boolean)).toBe(true);
    const proxied = targets.join(" ");
    expect(proxied).not.toContain("example");
    expect(proxied).not.toContain("192.168");
    expect(proxied).not.toContain(".local");
    expect(proxied).not.toContain("utm_");

    expect(body.reviews).toMatchObject({ count: 3, rating: 77, subject: SUBJECT, license: "CC BY 4.0", credit: "https://mangrove.reviews/" });
    expect(body.reviews.items.map((r) => [r.rating, r.author])).toEqual([
      [100, "Luigi"],
      [50, body.reviews.items[1].author],
      [80, body.reviews.items[2].author],
    ]);
    expect(body.reviews.items[1].opinion).toBe("Better the second time.");
    expect(body.reviews.items[2]).toMatchObject({ opinion: "Très sympa et rapide avec de bonnes pizzas", date: "2025-12-08T19:07:59.000Z", images: [] });
    expect(body.reviews.items[2].author).toMatch(/^#[0-9a-f]{8}$/);
    expect(body.reviews.items[0].images).toHaveLength(1);
    expect(decodeURIComponent(body.reviews.items[0].images[0].thumb)).toContain("https://files.mangrove.reviews/R7i2BumMXKSzQx5gjDfk4UUMNomUNyk9nTr4");

    const mangrove = fetch.calls.find((c) => c.url.includes("mangrove.reviews/reviews"));
    expect(new URL(mangrove.url).searchParams.get("sub")).toBe(SUBJECT);
    const panoramax = new URL(fetch.calls.find((c) => c.url.includes("panoramax")).url).searchParams;
    expect(panoramax.get("place_position")).toBe("4.8679589,45.7710918");
    expect(panoramax.get("place_distance")).toBe("0-40");
    expect(new URL(fetch.calls.find((c) => c.url.includes("/lookup?")).url).searchParams.get("accept-language")).toBe(null);
    for (const c of fetch.calls) expect(c.init.headers["User-Agent"]).toMatch(UA);
  });

  test("answers in French: labels, days, status, Wikipedia and description", async () => {
    const fetch = useFetch();
    const { status, body } = await call("/place", { osm: OSM, lang: "fr" });
    expect(status).toBe(200);
    const place = body.place;
    expect(place.kind).toBe("Restaurant");
    expect(place.cuisine).toEqual(["Pizza", "Italienne"]);
    expect(place.description).toBe("Pizzas au feu de bois");
    expect(place.hours.status).toEqual({ open: false, text: "Fermé · ouvre à 12:00" });
    expect(place.hours.week[4]).toEqual({ day: "vendredi", today: true, ranges: ["12:00–23:30"] });
    expect(place.facts[0]).toEqual({ key: "wheelchair", label: "Accès en fauteuil roulant", value: "Partiel" });
    expect(place.facts[3]).toEqual({ key: "internet_access", label: "Accès à Internet", value: "Wi-Fi, gratuit" });
    expect(place.payment).toEqual(["Espèces", "Carte de crédit", "Carte de débit", "Carte bancaire (CB)", "Visa"]);
    expect(place.wikipedia).toMatchObject({ title: "Al Forno (Villeurbanne)", lang: "fr", href: "https://fr.wikipedia.org/wiki/Al_Forno_(Villeurbanne)" });
    expect(body.reviews.subject).toBe(SUBJECT);
    expect(new URL(fetch.calls.find((c) => c.url.includes("/lookup?")).url).searchParams.get("accept-language")).toBe("fr");
    expect(fetch.calls.filter((c) => c.url.includes("/lookup?"))).toHaveLength(1);
  });

  test("accepts a page locale such as fr-FR or en-GB, and falls back to English for other languages", async () => {
    useFetch();
    expect((await call("/place", { osm: OSM, lang: "fr-FR" })).body.place.hours.week[0].day).toBe("lundi");
    expect((await call("/place", { osm: OSM, lang: "en-GB" })).body.place.hours.week[4].ranges).toEqual(["12:00–23:30"]);
    expect((await call("/place", { osm: OSM, lang: "de-DE" })).body.place.hours.week[0].day).toBe("Monday");
  });

  test("the second visit is served from the caches", async () => {
    const fetch = useFetch();
    await call("/place", { osm: OSM, lang: "en" });
    const before = fetch.calls.length;
    const again = await call("/place", { osm: OSM, lang: "en" });
    expect(again.body.ok).toBe(true);
    expect(fetch.calls.length).toBe(before);
  });

  test("leaves Panoramax out when street-level photos are off, and reviews when reviews are off", async () => {
    tab.configure({ geocoderUrl: GEOCODER, geocoderIntervalMs: "0", photos: "false", reviews: "false" });
    const fetch = useFetch();
    const { body } = await call("/place", { osm: OSM, lang: "en" });
    expect(body.photos.map((p) => p.source)).toEqual(["commons"]);
    expect(body.reviews).toBe(null);
    expect(fetch.calls.some((c) => c.url.includes("panoramax") || c.url.includes("mangrove"))).toBe(false);
  });

  test("still answers when Wikipedia, Wikidata, Panoramax or Mangrove fail, and does not cache a partial photo list", async () => {
    const down = (href) => new Response("", { status: 503 });
    const fetch = useFetch({ wpEn: [/wikipedia\.org/, down], entity: [/wbgetentities/, down], panoramax: [/panoramax/, down], mangrove: [/mangrove\.reviews\/reviews/, down] });
    const { status, body } = await call("/place", { osm: OSM, lang: "en" });
    expect(status).toBe(200);
    expect(body.place.wikipedia).toBe(null);
    expect(body.place.description).toBe("Wood-fired pizzas");
    expect(body.photos.map((p) => p.source)).toEqual(["commons"]);
    expect(body.reviews).toMatchObject({ count: 0, rating: null, items: [], subject: SUBJECT, error: "upstream" });
    const panoramaxCalls = () => fetch.calls.filter((c) => c.url.includes("panoramax")).length;
    const first = panoramaxCalls();
    await call("/place", { osm: OSM, lang: "en" });
    expect(panoramaxCalls()).toBe(first + 1);
  });

  test("answers 404 for an unknown object and 502 when the place search is down", async () => {
    useFetch({ lookup: [/\/lookup\?/, []] });
    expect(await call("/place", { osm: "node/42" })).toEqual({ status: 404, body: { ok: false, error: "not-found" } });
    useFetch({ lookup: [/\/lookup\?/, new Response("", { status: 500 })] });
    expect(await call("/place", { osm: "node/42" })).toEqual({ status: 502, body: { ok: false, error: "upstream" } });
  });

  test("never sends proxy pictures when it cannot sign same-origin URLs", async () => {
    const fetch = fakeFetch(_routes());
    initPlace({ ...fakePluginContext({ fetch }), signProxyUrl: undefined });
    const { body } = await call("/place", { osm: OSM, lang: "en" });
    expect(body.photos.map((p) => p.source)).toEqual(["panoramax", "panoramax"]);
    expect(body.reviews.items[0].images).toEqual([]);
  });
});

describe("trankil-maps GET /photo (Panoramax pictures)", () => {
  const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);
  const photoRoute = () => routes.find((r) => r.method === "get" && r.path === "/photo");
  const get = (id) => photoRoute().handler(new Request(`http://localhost/api/plugin/trankil-maps/photo?id=${id}`), { authenticated: false });
  const _ids = async () => {
    const { body } = await call("/place", { osm: OSM, lang: "en" });
    return body.photos.filter((p) => p.source === "panoramax").map((p) => p.thumb.split("id=")[1]);
  };

  afterEach(() => forgetPhotos());

  test("serves a picture it handed out, labelled from its bytes, even when the storage calls it octet-stream", async () => {
    useFetch({
      ovhThumb: [/s3\.gra\.perf\.cloud\.ovh\.net\/.*thumb\.jpg/, () => new Response(JPEG, { headers: { "Content-Type": "binary/octet-stream" } })],
    });
    const [id] = await _ids();
    const res = await get(id);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(JPEG);
  });

  test("follows a storage redirect, but only to another public https host", async () => {
    useFetch({
      ovhThumb: [/s3\.gra\.perf\.cloud\.ovh\.net\/.*thumb\.jpg/, () => new Response(null, { status: 302, headers: { Location: "https://storage.example-pano.org/thumb.jpg" } })],
      storage: [/^https:\/\/storage\.example-pano\.org\//, () => new Response(JPEG, { headers: { "Content-Type": "binary/octet-stream" } })],
    });
    const [id] = await _ids();
    const res = await get(id);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");

    forgetPhotos();
    resetPlace();
    const fetch = useFetch({
      ovhThumb: [/s3\.gra\.perf\.cloud\.ovh\.net\/.*thumb\.jpg/, () => new Response(null, { status: 302, headers: { Location: "http://192.168.1.10/admin" } })],
    });
    const [other] = await _ids();
    expect((await get(other)).status).toBe(502);
    expect(fetch.calls.some((c) => c.url.includes("192.168"))).toBe(false);
  });

  test("refuses ids it never handed out, malformed ids and files that are not pictures", async () => {
    useFetch({ ovhThumb: [/s3\.gra\.perf\.cloud\.ovh\.net\/.*thumb\.jpg/, () => new Response("<html>nope</html>", { headers: { "Content-Type": "image/jpeg" } })] });
    expect((await get("../../etc/passwd")).status).toBe(400);
    expect((await get("f".repeat(32))).status).toBe(404);
    const [id] = await _ids();
    expect((await get(id)).status).toBe(502);
  });
});

describe("trankil-maps GET /reviews", () => {
  const many = {
    reviews: Array.from({ length: 12 }, (_, i) =>
      _review(`sig-${String(i).padStart(2, "0")}-${"x".repeat(60)}`, { iat: 1765000000 + i, sub: SUBJECT, rating: i * 5, opinion: `Review ${i}` }),
    ),
  };

  test("pages through the place's reviews, newest first", async () => {
    useFetch({ mangrove: [/mangrove\.reviews\/reviews/, many] });
    const first = await call("/reviews", { osm: OSM });
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ ok: true, count: 12, offset: 0, page: 10 });
    expect(first.body.items).toHaveLength(10);
    expect(first.body.items[0].opinion).toBe("Review 11");
    const next = await call("/reviews", { osm: OSM, offset: "10" });
    expect(next.body.items.map((r) => r.opinion)).toEqual(["Review 1", "Review 0"]);
    expect(next.body.count).toBe(12);
  });

  test.each([[{}], [{ osm: "node/x" }], [{ osm: OSM, offset: "-1" }], [{ osm: OSM, offset: "abc" }], [{ osm: OSM, offset: "5000" }], [{ osm: OSM, offset: "1.5" }]])(
    "refuses %p",
    async (query) => {
      const fetch = useFetch();
      expect((await call("/reviews", query)).status).toBe(400);
      expect(fetch.calls).toHaveLength(0);
    },
  );

  test("is off with the reviews setting", async () => {
    tab.configure({ geocoderUrl: GEOCODER, geocoderIntervalMs: "0", reviews: "false" });
    const fetch = useFetch();
    expect(await call("/reviews", { osm: OSM })).toEqual({ status: 404, body: { ok: false, error: "disabled" } });
    expect(fetch.calls).toHaveLength(0);
  });

  test("reports Mangrove failures", async () => {
    useFetch({ mangrove: [/mangrove\.reviews\/reviews/, new Response("", { status: 500 })] });
    expect(await call("/reviews", { osm: OSM })).toEqual({ status: 502, body: { ok: false, error: "upstream" } });
  });
});

describe("trankil-maps POST /review", () => {
  test("validates a real review signed by MapComplete, as Mangrove serves it", async () => {
    const review = await checkReview(REAL_JWT, REAL_IAT);
    expect(review.subject).toEqual({ lat: 45.7710918, lon: 4.8679589, name: "Al Forno", u: 30 });
    expect(review.metadata.osm_id).toBe("node/1428908332/14");
    await expect(checkReview(REAL_JWT, REAL_IAT + 7200)).rejects.toThrow("iat");
  });

  test("forwards a review signed like Mangrove's own client, untouched, and refreshes the place's reviews", async () => {
    const fetch = useFetch();
    await call("/place", { osm: OSM, lang: "en" });
    const jwt = await sign(payload());
    const { status, body } = await post(jwt);
    expect({ status, body }).toEqual({ status: 200, body: { ok: true } });
    const [sent] = submits(fetch);
    expect(sent.url).toBe("https://api.mangrove.reviews/submit");
    expect(sent.init.method).toBe("POST");
    expect(sent.init.body).toBe(jwt);
    expect(sent.init.headers["Content-Type"]).toBe("text/plain; charset=utf-8");
    expect(sent.init.headers["User-Agent"]).toMatch(UA);
    const reads = () => fetch.calls.filter((c) => c.url.includes("mangrove.reviews/reviews")).length;
    const before = reads();
    await call("/reviews", { osm: OSM });
    expect(reads()).toBe(before + 1);
  });

  test("accepts the contract's header (typ, jwk object) and an osm_id in the metadata", async () => {
    const fetch = useFetch();
    const header = { alg: "ES256", typ: "JWT", kid: KEYS.pem, jwk: KEYS.jwk };
    const jwt = await sign(payload({ metadata: { nickname: "Robin", client_id: "http://localhost", osm_id: "node/1428908332/14" } }), { header });
    expect((await post(jwt)).body).toEqual({ ok: true });
    expect(submits(fetch)).toHaveLength(1);
    expect(fetch.calls.filter((c) => c.url.includes("/lookup?"))).toHaveLength(1);
  });

  test("a review of a page it served needs no new place lookup, in French too", async () => {
    const fetch = useFetch();
    await call("/place", { osm: OSM, lang: "fr" });
    await call("/reviews", { osm: OSM, offset: "0" });
    expect((await post(await sign(payload()))).body).toEqual({ ok: true });
    expect(fetch.calls.filter((c) => c.url.includes("/lookup?"))).toHaveLength(1);
  });

  test("finds a place it never served through the place search, by name within 100 m", async () => {
    const fetch = useFetch({ search: [/nominatim\.example\.org\/search\?/, NOMINATIM] });
    const jwt = await sign(payload({ sub: "geo:45.7712,4.868?q=al%20forno&u=30" }));
    expect((await post(jwt)).body).toEqual({ ok: true });
    const search = new URL(fetch.calls.find((c) => c.url.includes("/search?")).url).searchParams;
    expect(search.get("q")).toBe("al forno");
    expect(search.get("bounded")).toBe("1");
  });

  const bad = {
    "an HMAC algorithm": async () => sign(payload(), { header: { alg: "HS256", kid: KEYS.pem, jwk: JSON.stringify(KEYS.jwk) } }),
    "no algorithm": async () => sign(payload(), { header: { kid: KEYS.pem, jwk: JSON.stringify(KEYS.jwk) } }),
    "an extra header field": async () => sign(payload(), { header: { alg: "ES256", kid: KEYS.pem, jwk: JSON.stringify(KEYS.jwk), x5u: "https://evil.example.com" } }),
    "a jwk of another key": async () => sign(payload(), { header: { alg: "ES256", kid: KEYS.pem, jwk: JSON.stringify(OTHER.jwk) } }),
    "a kid of another key": async () => sign(payload(), { header: { alg: "ES256", kid: OTHER.pem, jwk: JSON.stringify(KEYS.jwk) } }),
    "a private key in the header": async () => {
      const priv = await crypto.subtle.exportKey("jwk", KEYS.privateKey);
      return sign(payload(), { header: { alg: "ES256", kid: KEYS.pem, jwk: JSON.stringify(priv) } });
    },
    "a kid that is not a PEM key": async () => sign(payload(), { header: { alg: "ES256", kid: "abc", jwk: JSON.stringify(KEYS.jwk) } }),
    "another key's signature": async () => sign(payload(), { keys: OTHER, header: { alg: "ES256", kid: KEYS.pem, jwk: JSON.stringify(KEYS.jwk) } }),
    "a tampered payload": async () => {
      const [h, , s] = (await sign(payload())).split(".");
      return `${h}.${_text64(payload({ rating: 0 }))}.${s}`;
    },
    "an extra payload field": async () => sign(payload({ images: [{ src: "https://evil.example.com/x.jpg" }] })),
    "an action": async () => sign(payload({ action: "delete" })),
    "an unknown metadata field": async () => sign(payload({ metadata: { nickname: "A", given_name: "Jean" } })),
    "a nickname too long": async () => sign(payload({ metadata: { nickname: "n".repeat(61) } })),
    "a client_id that is not a URL": async () => sign(payload({ metadata: { client_id: "javascript:alert(1)" } })),
    "no rating": async () => {
      const p = payload();
      delete p.rating;
      return sign(p);
    },
    "a rating above 100": async () => sign(payload({ rating: 101 })),
    "a rating that is not an integer": async () => sign(payload({ rating: 62.5 })),
    "a rating as text": async () => sign(payload({ rating: "75" })),
    "an opinion over 1000 characters": async () => sign(payload({ opinion: "é".repeat(1001) })),
    "an iat two hours ahead": async () => sign(payload({ iat: Math.floor(Date.now() / 1000) + 7200 })),
    "an iat two hours old": async () => sign(payload({ iat: Math.floor(Date.now() / 1000) - 7200 })),
    "a subject without a name": async () => sign(payload({ sub: "geo:45.7710918,4.8679589?u=30" })),
    "a subject with u over 10000": async () => sign(payload({ sub: "geo:45.7710918,4.8679589?q=Al%20Forno&u=10001" })),
    "a web page subject": async () => sign(payload({ sub: "https://example.com/" })),
    "a maresi subject": async () => sign(payload({ sub: "urn:maresi:j22fiYBpNiExYfMp" })),
    "a name that is not the place's": async () => sign(payload({ sub: "geo:45.7710918,4.8679589?q=Pizza%20Hut&u=30" })),
    "a place 300 m away": async () => sign(payload({ sub: "geo:45.7737918,4.8679589?q=Al%20Forno&u=30" })),
    "an osm_id of another place": async () => sign(payload({ metadata: { osm_id: "node/1428908332", nickname: "A" }, sub: "geo:45.7737918,4.8679589?q=Al%20Forno&u=30" })),
    "two parts": async () => (await sign(payload())).split(".").slice(0, 2).join("."),
    "a short signature": async () => `${(await sign(payload())).split(".").slice(0, 2).join(".")}.AAAA`,
    "not base64url": async () => `${await sign(payload())}=`,
  };

  for (const [what, make] of Object.entries(bad)) {
    test(`refuses ${what} and forwards nothing`, async () => {
      const fetch = useFetch({ search: [/nominatim\.example\.org\/search\?/, []] });
      await call("/place", { osm: OSM, lang: "en" });
      const { status, body } = await post(await make());
      expect(status).toBe(400);
      expect(body.ok).toBe(false);
      expect(body.error).toBe("bad-request");
      expect(submits(fetch)).toHaveLength(0);
    });
  }

  test("gives the reason it refused", async () => {
    useFetch({ search: [/nominatim\.example\.org\/search\?/, []] });
    await call("/place", { osm: OSM, lang: "en" });
    expect((await post(await sign(payload({ rating: 101 })))).body.reason).toBe("rating");
    expect((await post(await sign(payload({ sub: "geo:45.7710918,4.8679589?q=Pizza%20Hut&u=30" })))).body.reason).toBe("place");
    expect((await post(await sign(payload(), { keys: OTHER, header: { alg: "ES256", kid: KEYS.pem, jwk: JSON.stringify(KEYS.jwk) } }))).body.reason).toBe(
      "signature",
    );
  });

  test("refuses bodies over 8 KB, other content types and other sites", async () => {
    const fetch = useFetch();
    const jwt = await sign(payload());
    expect((await post(`${jwt}${"A".repeat(9000)}`)).body).toEqual({ ok: false, error: "bad-request", reason: "size" });
    expect((await post(jwt, { "Content-Type": "application/json" })).body.reason).toBe("type");
    expect((await post(jwt, { Origin: "https://evil.example.com", "Sec-Fetch-Site": "cross-site" })).body.reason).toBe("origin");
    expect((await post(jwt, { Origin: "https://evil.example.com", "Sec-Fetch-Site": "" })).body.reason).toBe("origin");
    expect((await post(jwt, { Origin: "null", "Sec-Fetch-Site": "" })).body.reason).toBe("origin");
    expect((await post(jwt, { Origin: "http://localhost", "Sec-Fetch-Site": "same-site" })).body.reason).toBe("origin");
    expect(submits(fetch)).toHaveLength(0);
  });

  test("accepts the instance's public host behind a reverse proxy", async () => {
    const fetch = useFetch();
    await call("/place", { osm: OSM, lang: "en" });
    const jwt = await sign(payload());
    expect((await post(jwt, { Origin: "https://search.example.org", "X-Forwarded-Host": "search.example.org" })).body).toEqual({ ok: true });
    expect(submits(fetch)).toHaveLength(1);
  });

  test("reports Mangrove's answer", async () => {
    useFetch({ submit: [/\/submit$/, new Response("Duplicate review", { status: 400 })] });
    await call("/place", { osm: OSM, lang: "en" });
    expect(await post(await sign(payload()))).toEqual({ status: 400, body: { ok: false, error: "bad-request", reason: "rejected" } });
    useFetch({ submit: [/\/submit$/, new Response("", { status: 500 })] });
    await call("/place", { osm: OSM, lang: "en" });
    expect(await post(await sign(payload()))).toEqual({ status: 502, body: { ok: false, error: "upstream" } });
  });

  test("is off with the reviews setting", async () => {
    tab.configure({ geocoderUrl: GEOCODER, geocoderIntervalMs: "0", reviews: "false" });
    const fetch = useFetch();
    expect(await post(await sign(payload()))).toEqual({ status: 404, body: { ok: false, error: "disabled" } });
    expect(fetch.calls).toHaveLength(0);
  });
});

describe("trankil-maps place routes", () => {
  test("are registered and rate limited", () => {
    for (const [method, path] of [["get", "/place"], ["get", "/reviews"], ["post", "/review"]]) {
      const route = routes.find((r) => r.method === method && r.path === path);
      expect(route).toBeTruthy();
      expect(route.rateLimit).toBe(true);
    }
  });
});
