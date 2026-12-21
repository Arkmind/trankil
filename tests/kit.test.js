import { describe, expect, test } from "bun:test";
import { fold, localize, queryLocale } from "../shared/kit/kit.js";

describe("kit fold", () => {
  test.each([
    ["Couché de soleil à l’Île", "couche de soleil a l'ile"],
    ["  Météo   DEMAIN ", "meteo demain"],
    ["Œuf, cœur", "oeuf, coeur"],
    ["ÇA VA", "ca va"],
  ])("%s", (input, out) => expect(fold(input)).toBe(out));
});

describe("kit queryLocale", () => {
  test("a French query on an English page answers in French", () => expect(queryLocale("fr", "en-US")).toBe("fr-FR"));
  test("keeps the page's region when the language matches", () => expect(queryLocale("fr", "fr-CA")).toBe("fr-CA"));
  test("no recognised language keeps the page's locale", () => {
    expect(queryLocale("", "en-US")).toBe("en-US");
    expect(queryLocale(undefined, "fr-BE")).toBe("fr-BE");
    expect(queryLocale("xx-bad", "en-US")).toBe("en-US");
  });
  test("an English query on a French page answers in English", () => expect(queryLocale("en", "fr-FR")).toBe("en-GB"));
});

describe("kit localize", () => {
  const bank = { fr: { "ns.sunset": "Coucher du soleil", "ns.day": "Durée du jour" }, en: { "ns.sunset": "Sunset", "ns.day": "Day length" } };
  const slot = { t: (key, vars, locale) => bank[String(locale).slice(0, 2)]?.[key] ?? key };
  test("resolves the card's labels in the given locale", () => {
    expect(localize(slot, "<p>{{ t:ns.sunset }}</p><p>{{t:ns.day}}</p>", "fr-FR")).toBe("<p>Coucher du soleil</p><p>Durée du jour</p>");
  });
  test("leaves keys with variables, unknown keys and code blocks for degoog", () => {
    const html = "<p>{{ t:ns.count, n }}</p><p>{{ t:ns.missing }}</p><pre>{{ t:ns.sunset }}</pre>";
    expect(localize(slot, html, "fr-FR")).toBe(html);
  });
  test("without a translator, nothing changes", () => expect(localize({}, "{{ t:ns.sunset }}", "fr")).toBe("{{ t:ns.sunset }}"));
});

describe("kit AI tools registry", () => {
  const REGISTRY = Symbol.for("trankil.ai.tools");
  const tool = (name, group = "weather") => ({ name, group, description: "d", parameters: { type: "object", properties: {} }, run: async () => ({ text: "ok" }) });

  test("a widget offers tools from init, and switching it off in settings hides them", async () => {
    const saved = globalThis[REGISTRY];
    delete globalThis[REGISTRY];
    try {
      const { offerAiTools, aiTools, aiService } = await import("../shared/kit/kit.js");
      const seen = [];
      const slot = { configure: (settings) => seen.push(settings.unit) };
      offerAiTools(slot, { tools: [tool("weather"), tool("Bad Name"), { ...tool("no_run"), run: null }, tool("x", "Bad Group")], services: { "weather.city": () => "Lyon" } });
      expect(aiTools().map((t) => t.name)).toEqual(["weather"]);
      expect(aiService("weather.city")()).toBe("Lyon");
      slot.configure({ disabled: "true", unit: "c" });
      expect(aiTools()).toEqual([]);
      expect(aiService("weather.city")).toBe(null);
      slot.configure({ disabled: "false", unit: "f" });
      expect(aiTools()).toHaveLength(1);
      expect(seen).toEqual(["c", "f"]);
      offerAiTools(slot, { tools: [tool("weather"), tool("air_quality")] });
      slot.configure({ unit: "k" });
      expect(seen).toEqual(["c", "f", "k"]);
      expect(aiTools().map((t) => t.name)).toEqual(["weather", "air_quality"]);
      const bare = {};
      offerAiTools(bare, { tools: [tool("plot", "charts")] });
      bare.configure({ disabled: true });
      expect(aiTools().map((t) => t.name)).toEqual(["weather", "air_quality"]);
    } finally {
      if (saved) globalThis[REGISTRY] = saved;
      else delete globalThis[REGISTRY];
    }
  });
});
