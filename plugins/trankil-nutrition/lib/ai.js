import { fold } from "../_kit/kit.js";
import { foodUrl, hasApiKey, lookupFood } from "./fdc.js";
import { englishTerm } from "./foods-en.js";
import { translate } from "./foods-fr.js";
import { choosePortion, portionText } from "./portion.js";

const NS = "trankil-nutrition-slot";
const MAX_FOOD = 80;
const MAX_GRAMS = 5000;
const MAX_PORTIONS = 6;
const ROWS = [
  ["carbs", "carbohydrates"],
  ["sugars", "of which sugars"],
  ["fiber", "fibre"],
  ["protein", "protein"],
  ["fat", "fat"],
  ["saturated", "of which saturated fat"],
];

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const text = slot.t?.(full, vars, locale);
  return typeof text === "string" && text !== full ? text : "";
};

const _text = (raw) => String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_FOOD);

const _grams = (raw) => {
  const grams = Number(raw);
  return Number.isFinite(grams) && grams > 0 && grams <= MAX_GRAMS ? Math.round(grams * 10) / 10 : 0;
};

const _round = (value) => Number(value.toFixed(value < 1 ? 2 : 1));

const _num = (value, locale) => new Intl.NumberFormat(locale, { maximumFractionDigits: value >= 10 ? 0 : 1 }).format(value);

const _facts = (per100, grams) => {
  const scale = grams / 100;
  const kcal = per100.kcal === null ? "" : `${Math.round(per100.kcal * scale)} kcal`;
  const rows = ROWS.filter(([key]) => per100[key] !== null).map(([key, label]) => `${label} ${_round(per100[key] * scale)} g`);
  return [kcal, ...rows].filter(Boolean).join(", ");
};

const _terms = (food, lang) => {
  const typed = fold(food);
  const french = translate(typed, food);
  const other = french.hits && french.en && french.en !== typed ? { term: french.en, name: french.fr } : null;
  const own = { term: englishTerm(typed) || typed };
  return (lang === "fr" && french.french ? [other, own] : [own, other]).filter(Boolean);
};

const _find = async (food, lang) => {
  for (const { term, name } of _terms(food, lang)) {
    const hit = await lookupFood(term);
    if (hit && hit.per100.kcal !== null) return { food: hit, name };
  }
  return null;
};

const _capital = (text, locale) => (text ? text[0].toLocaleUpperCase(locale) + text.slice(1) : "");

const _portionLabel = (slot, portion, grams, locale) => {
  if (!portion) return _say(slot, grams === 100 ? "per100" : "grams", { grams: _num(grams, locale) }, locale);
  const label = portionText(slot.t?.bind(slot), NS, portion.label, locale);
  return _say(slot, "portion", { label, grams: _num(portion.grams, locale) }, locale);
};

export const toolsFor = (slot) => [
  {
    name: "nutrition_facts",
    group: "nutrition",
    use: "calories, carbohydrates, sugars, fibre, protein and fat of a food, per 100 g or per portion",
    description:
      "Calories and macronutrients (carbohydrates, sugars, fibre, protein, fat, saturated fat) of a basic food from USDA FoodData Central, per 100 g, per its usual portion and per the grams you ask for, with its usual portions. Generic foods only (apple, cooked rice, whole milk, egg…), not branded products or dishes.",
    parameters: {
      type: "object",
      properties: {
        food: { type: "string", description: "The food in English, as plain as possible, like banana, raw or rice, white, cooked." },
        grams: { type: "number", description: "Optional: a quantity in grams to get the values for." },
      },
      required: ["food"],
    },
    call: (args) => `usda.food(${JSON.stringify(_text(args?.food))}${_grams(args?.grams) ? `, ${_grams(args.grams)} g` : ""})`,
    run: async (args, ctx) => {
      const locale = ctx?.locale;
      const asked = _text(args?.food);
      if (asked.length < 2) return { text: "Call nutrition_facts with a food." };
      const found = await _find(asked, ctx?.lang);
      if (!found) {
        const where = hasApiKey() ? "" : " in its bundled table of about 6,800 everyday foods";
        return {
          text: `USDA FoodData Central has no food matching "${asked}"${where}. Try the plain English name of a basic food, like apple, raw.`,
          summary: _say(slot, "ai.notFound", { food: asked }, locale),
        };
      }
      const { food } = found;
      const grams = _grams(args?.grams);
      const portion = grams ? null : choosePortion(food, null);
      const shown = grams || portion?.grams || 100;
      const portions = food.portions.slice(0, MAX_PORTIONS).map((p) => `${p.label} (${p.grams} g)`);
      const lines = [
        `USDA FoodData Central, "${food.description}" (FDC ${food.id}).`,
        `Per 100 g: ${_facts(food.per100, 100)}.`,
        shown !== 100 ? `Per ${portion ? `${portion.label} (${portion.grams} g)` : `${grams} g`}: ${_facts(food.per100, shown)}.` : "",
        portions.length ? `Usual portions: ${portions.join("; ")}.` : "",
      ];
      const name = found.name ? _capital(found.name, locale) : food.name;
      return {
        text: lines.filter(Boolean).join("\n"),
        summary: _say(slot, "ai.summary", { food: name, kcal: _num((food.per100.kcal * shown) / 100, locale), portion: _portionLabel(slot, portion, shown, locale) }, locale),
        sources: [{ title: `${food.description} - USDA FoodData Central`, url: foodUrl(food.id), snippet: `Per 100 g: ${_facts(food.per100, 100)}.`, name: "USDA" }],
      };
    },
  },
];
