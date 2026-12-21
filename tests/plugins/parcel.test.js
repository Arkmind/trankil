import { afterEach, beforeEach, describe, expect, setSystemTime, spyOn, test } from "bun:test";
import { fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-parcel");
const { parseQuery, s10Valid } = mod;

const fr = await readLocale("trankil-parcel", "fr");
const KEY = "okapi-test-key";
const ID = "6A12345678901";

const SHIPMENT = {
  lang: "en_GB",
  scope: "open",
  returnCode: 200,
  shipment: {
    idShip: ID,
    holder: 4,
    product: "colissimo",
    isFinal: false,
    entryDate: "2026-12-17T09:12:00+01:00",
    timeline: [
      { shortLabel: "Your parcel has been picked up", longLabel: "", id: 1, date: "2026-12-17T09:12:00+01:00", country: "", status: true, type: 1 },
      { shortLabel: "It is being processed", longLabel: "", id: 2, country: "", status: true, type: 1 },
      { shortLabel: "It is on its way to your delivery site", longLabel: "", id: 3, country: "", status: true, type: 1 },
      { shortLabel: "", longLabel: "", id: 4, country: "", status: true, type: 1 },
      { shortLabel: "", longLabel: "", id: 5, country: "", status: false, type: 1 },
    ],
    event: [
      { order: 100, label: "Your parcel is out for delivery.", date: "2026-12-20T07:48:00+01:00", code: "MD2" },
      { order: 99, label: "Your parcel is at our sorting hub.", date: "2026-12-19T03:10:00+01:00", code: "ET1" },
      { order: 98, label: "Your parcel is in transit.", date: "2026-12-18T22:00:00+01:00", code: "ET1" },
      { order: 97, label: "We have your parcel.", date: "2026-12-17T09:12:00+01:00", code: "PC1" },
      { order: 96, label: "Your sender is preparing it.", date: "2026-12-16T15:05:47+01:00", code: "DR1" },
    ],
    contextData: { deliveryChoice: { deliveryChoice: 0 }, originCountry: "FR", arrivalCountry: "FR" },
    estimDate: "2026-12-20T00:00:00+01:00",
    url: `https://www.laposte.fr/outils/suivre-vos-envois?code=${ID}`,
  },
};

const DELIVERED = {
  ...SHIPMENT,
  shipment: {
    ...SHIPMENT.shipment,
    isFinal: true,
    deliveryDate: "2026-12-20T11:30:00+01:00",
    timeline: SHIPMENT.shipment.timeline.map((t) => ({ ...t, status: true })),
    event: [{ order: 101, label: "Delivered to the letter box.", date: "2026-12-20T11:30:00+01:00", code: "DI1" }, ...SHIPMENT.shipment.event],
  },
};

const laposte = (reply) => fakeFetch([[new RegExp(`^https://api\\.laposte\\.fr/suivi/v2/idships/${ID}\\?lang=`), reply]]);

const configure = (settings = { apiKey: KEY }) => {
  slot.configure(settings);
  slot.init?.(fakePluginContext());
};

describe("trankil-parcel parsing", () => {
  test("S10 check digit", () => {
    expect(s10Valid("RR123456785FR")).toBe(true);
    expect(s10Valid("RR123456784FR")).toBe(false);
  });

  test.each([
    [ID, { id: ID }],
    ["6a12345678901", { id: ID }],
    ["6A 123 456 789 01", { id: ID }],
    ["colissimo 8R12345678901", { id: "8R12345678901" }],
    ["XS123456785FR", { id: "XS123456785FR" }],
    ["chronopost XS123456785FR", { id: "XS123456785FR" }],
    ["tracking LP123456785CN", { id: "LP123456785CN" }],
    ["track my parcel LP123456785CN", { id: "LP123456785CN" }],
    ["6A12345678901 colissimo", { id: ID }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    ["suivi 6A12345678901", ID],
    ["suivi colis 6A12345678901", ID],
    ["lettre suivie 1K12345678901", "1K12345678901"],
    ["où est mon colis 6A12345678901", ID],
    ["ou est mon colis 6A12345678901 ?", ID],
    ["où en est mon colis 6A12345678901", ID],
    ["où est mon paquet 6A12345678901", ID],
    ["suivi la poste 6A12345678901", ID],
    ["suivi laposte 6A12345678901", ID],
    ["suivi colissimo 6A12345678901", ID],
    ["suivi chronopost XS123456785FR", "XS123456785FR"],
    ["numéro de suivi 6A12345678901", ID],
    ["numero de suivi : 6A12345678901", ID],
    ["n° de suivi 6A12345678901", ID],
    ["code de suivi 6A12345678901", ID],
    ["suivi n° 6A12345678901", ID],
    ["suivi numéro 6A 123 456 789 01", ID],
    ["suivre mon colis 6A12345678901", ID],
    ["suivi de mon colis 6A12345678901", ID],
    ["suivi du colis n° 6A12345678901", ID],
    ["suivi de l’envoi 6A12345678901", ID],
    ["suivi lettre recommandée 1K12345678901", "1K12345678901"],
    ["suivi recommandé RR123456785FR", "RR123456785FR"],
    ["suivi LP123456785CN", "LP123456785CN"],
    ["mon colis 6A12345678901", ID],
    ["colis 6A12345678901", ID],
    ["localiser mon colis 6A12345678901", ID],
    ["état de mon colis 6A12345678901", ID],
    ["statut colis 6A12345678901", ID],
    ["6A12345678901 suivi", ID],
  ])("French: %s", (query, id) => {
    expect(parseQuery(query)).toEqual({ id, lang: "fr" });
    configure();
    expect(slot.trigger(query)).toBe(true);
  });

  test.each([
    "FR7630006000011234567890189",
    "+33 6 12 34 56 78",
    "0612345678",
    "978-2-07-036822-8",
    "9782070368228",
    "12345678901234",
    "d41d8cd98f00b204e9800998ecf8427e",
    "LP123456785CN",
    "RR123456784FR",
    "6A1234567890",
    "6A123456789012",
    "AB12345678901",
    "order 6A12345678901 refund",
    "weather tomorrow",
    "commande 6A12345678901",
    "numéro de téléphone 0612345678",
    "iban FR7630006000011234567890189",
    "suivi de commande 123456789012",
    "suivi colis",
    "où est mon colis",
    "la poste",
    "suivi LP123456784CN",
  ])("ignores %s", (query) => {
    configure();
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-parcel configuration", () => {
  test("stays hidden without an API key", async () => {
    configure({ apiKey: "" });
    expect(slot.trigger(ID)).toBe(false);
    const fetch = laposte(SHIPMENT);
    expect((await slot.execute(ID, fakeContext({ fetch }))).html).toBe("");
    expect(fetch.calls).toHaveLength(0);
  });
});

describe("trankil-parcel rendering", () => {
  beforeEach(() => configure());
  afterEach(() => setSystemTime());

  test("shows the status, the expected day and the timeline", async () => {
    setSystemTime(new Date("2026-12-20T09:00:00Z"));
    const fetch = laposte(SHIPMENT);
    expect(slot.trigger(ID)).toBe(true);
    const html = resolveTemplates((await slot.execute(ID, fakeContext({ fetch, locale: "en-GB" }))).html, bank);
    expect(fetch.calls).toHaveLength(1);
    expect(fetch.calls[0].url).toBe(`https://api.laposte.fr/suivi/v2/idships/${ID}?lang=en_GB`);
    expect(fetch.calls[0].init.headers["X-Okapi-Key"]).toBe(KEY);
    expect(fetch.calls[0].init.headers["X-Forwarded-For"]).toBeUndefined();
    expect(html).toContain('data-tk="parcel"');
    expect(html).toContain("<h2 class=\"tk-h\">Out for delivery</h2>");
    expect(html).toContain("Colissimo · expected today");
    expect(html).toContain("Picked up");
    expect(html).toContain("Thu 17 Dec");
    expect(html).toContain("At sorting hub");
    expect(html).toContain("Sat 19 Dec");
    expect(html).toContain("Today 07:48");
    expect((html.match(/tk-pc-done/g) || []).length).toBe(2);
    expect(html).toContain('tk-pc-now" aria-current="step"');
    expect(html).toContain("tk-pc-todo");
    expect(html).toContain("La Poste API · Number is not stored");
    expect(html).toContain(`href="https://www.laposte.fr/outils/suivre-vos-envois?code=${ID}"`);
  });

  test("asks La Poste in French for French visitors and marks delivery", async () => {
    setSystemTime(new Date("2026-12-20T12:00:00Z"));
    const fetch = laposte(DELIVERED);
    const html = resolveTemplates((await slot.execute(`suivi ${ID}`, fakeContext({ fetch, locale: "fr-FR" }))).html, bank);
    expect(fetch.calls[0].url.endsWith("lang=fr_FR")).toBe(true);
    expect(html).toContain("<h2 class=\"tk-h\">Delivered</h2>");
    expect(html).toContain("delivered today at 11:30");
    expect(html).not.toContain("tk-pc-now");
    expect((html.match(/tk-pc-done/g) || []).length).toBe(4);
  });

  test("a French query answers in French on an English page and asks La Poste in French", async () => {
    setSystemTime(new Date("2026-12-20T09:00:00Z"));
    const original = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const fetch = laposte(SHIPMENT);
      const html = (await slot.execute(`où est mon colis ${ID}`, fakeContext({ fetch, locale: "en-US" }))).html;
      expect(fetch.calls[0].url.endsWith("lang=fr_FR")).toBe(true);
      expect(html).toContain('<h2 class="tk-h">En cours de livraison</h2>');
      expect(html).toContain("Colissimo · livraison prévue aujourd’hui");
      expect(html).toContain("Pris en charge");
      expect(html).toContain("jeu. 17 déc.");
      expect(html).toContain("En centre de tri");
      expect(html).toContain("Aujourd’hui 07:48");
      expect(html).toContain("API La Poste · Numéro jamais conservé");
      expect(html).toContain("Voir sur laposte.fr");
      expect(html).toContain('aria-label="Suivi de colis"');
      expect(html).not.toContain("{{ t:");
      const plain = laposte(SHIPMENT);
      const english = (await slot.execute(ID, fakeContext({ fetch: plain, locale: "en-US" }))).html;
      expect(plain.calls[0].url.endsWith("lang=en_GB")).toBe(true);
      expect(english).toContain("Out for delivery");
    } finally {
      slot.t = original;
    }
  });

  test("renders nothing for an unknown number", async () => {
    const out = await slot.execute(ID, fakeContext({ fetch: laposte(new Response('{"returnCode":404}', { status: 404 })) }));
    expect(out.html).toBe("");
  });

  test("renders nothing and never logs the number when La Poste fails", async () => {
    const spy = spyOn(console, "debug").mockImplementation(() => {});
    const fetch = fakeFetch([[/api\.laposte\.fr/, () => Promise.reject(new Error(`boom for ${ID}`))]]);
    const out = await slot.execute(ID, fakeContext({ fetch }));
    expect(out.html).toBe("");
    expect(spy.mock.calls.flat().join(" ")).not.toContain(ID);
    spy.mockRestore();
  });

  test("does not trust a tracking URL outside laposte.fr", async () => {
    setSystemTime(new Date("2026-12-20T09:00:00Z"));
    const odd = { ...SHIPMENT, shipment: { ...SHIPMENT.shipment, url: "https://evil.example/track" } };
    const html = (await slot.execute(ID, fakeContext({ fetch: laposte(odd) }))).html;
    expect(html).not.toContain("evil.example");
    expect(html).toContain(`https://www.laposte.fr/outils/suivre-vos-envois?code=${ID}`);
  });
});
