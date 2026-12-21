import { SLOT_POSITIONS, esc, fetchJson, link, localize, makeT, queryLocale, source, tKey, widget } from "./_kit/kit.js";
import { parseQuery } from "./lib/parse.js";
import { localTable } from "./lib/local.js";
import { choosePortion, portionText } from "./lib/portion.js";
import { cleanName, nutrientsPer100, pickFood, portions } from "./lib/usda.js";

const NS = "trankil-nutrition-slot";
const KIND = "nutrition";
const API = "https://api.nal.usda.gov/fdc/v1";
const DATA_TYPES = "Foundation,SR Legacy";
const PAGE_SIZE = 25;
const SEARCH_TTL_MS = 12 * 60 * 60 * 1000;
const FOOD_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const KEY_PATTERN = /^[A-Za-z0-9]{8,64}$/;
const ROWS = [
  { key: "carbs" },
  { key: "sugars", sub: true },
  { key: "fiber", sub: true },
  { key: "protein" },
  { key: "fat" },
  { key: "saturated", sub: true },
];

let _apiKey = "";
let _searchCache = null;
let _foodCache = null;

export { parseQuery };

export const sanitizeKey = (value) => {
  const key = String(value ?? "").trim();
  return KEY_PATTERN.test(key) ? key : "";
};

const _fdcFetch = (context, path) =>
  fetchJson(context, `${API}${path}`, { headers: { "X-Api-Key": _apiKey } });

const _normalize = (food) => ({
  id: Number(food.fdcId),
  name: cleanName(food.description),
  description: String(food.description || "").replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim(),
  per100: nutrientsPer100(food),
  portions: portions(food),
});

const _detail = async (context, fdcId) => {
  const cached = await _foodCache?.get(String(fdcId));
  if (cached) return cached;
  const normalized = _normalize(await _fdcFetch(context, `/food/${encodeURIComponent(fdcId)}`));
  await _foodCache?.set(String(fdcId), normalized);
  return normalized;
};

const _local = async (term) => {
  try {
    const hit = await localTable.lookup(term);
    return hit ? _normalize(hit) : null;
  } catch (err) {
    console.debug(`[${NS}] food table unavailable: ${err?.message || err}`);
    return null;
  }
};

const _lookup = async (context, term) => {
  const cached = await _searchCache?.get(term);
  if (cached) return cached;
  const local = await _local(term);
  if (local) return local;
  if (!_apiKey) return null;
  const params = `query=${encodeURIComponent(term)}&dataType=${encodeURIComponent(DATA_TYPES)}&pageSize=${PAGE_SIZE}`;
  const data = await _fdcFetch(context, `/foods/search?${params}`);
  const hit = pickFood(data?.foods, term);
  if (!hit) return null;
  let food = _normalize(hit);
  if (!food.portions.length) {
    try {
      food = { ...food, portions: (await _detail(context, food.id)).portions };
    } catch (err) {
      console.debug(`[${NS}] portions unavailable: ${err?.message || err}`);
    }
  }
  await _searchCache?.set(term, food);
  return food;
};

const _digits = (value, kind) => (kind === "kcal" || value >= 10 ? 0 : 1);

const _fmt = (value, kind, locale) =>
  new Intl.NumberFormat(locale, { maximumFractionDigits: _digits(value, kind) }).format(value);

const _value = (per100, grams, kind, locale, cls = "") =>
  `<span${cls ? ` class="${cls}"` : ""} data-per100="${esc(per100)}" data-kind="${kind}">${esc(_fmt((per100 * grams) / 100, kind, locale))}</span>`;

const _label = (slot, label, locale) => portionText(slot.t?.bind(slot), NS, label, locale);

const _raw = (slot, key, vars, locale) => (typeof slot.t === "function" ? String(slot.t(`${NS}.${key}`, vars, locale)) : key);

const _customLabel = (slot, tr, p, locale) => {
  const grams = _fmt(p.grams, "g", locale);
  if (!p.count) return tr("grams", { grams }, locale);
  const count = _fmt(p.count, "g", locale);
  const plural = new Intl.PluralRules(locale).select(p.count) === "one" ? "one" : "other";
  const unit = p.measure
    ? _raw(slot, `measures.${p.measure}.${plural}`, { count }, locale)
    : _raw(slot, "times", { count, label: _label(slot, p.label.replace(/^1\s+/, ""), locale) }, locale);
  return tr("portion", { label: unit, grams }, locale);
};

const _portionPicker = (slot, tr, food, chosen, locale) => {
  const options = [
    chosen?.custom ? `<option value="${esc(chosen.grams)}" selected>${_customLabel(slot, tr, chosen, locale)}</option>` : "",
    `<option value="100"${chosen ? "" : " selected"}>${tr("per100", {}, locale)}</option>`,
    ...food.portions.map(
      (p) =>
        `<option value="${esc(p.grams)}"${p === chosen ? " selected" : ""}>${tr("portion", { label: _label(slot, p.label, locale), grams: _fmt(p.grams, "g", locale) }, locale)}</option>`,
    ),
  ].join("");
  return `<label class="tk-chip tk-nut-portion"><span class="tk-sr">${tKey(NS, "portionLabel")}</span><select data-portion>${options}</select><span class="tk-nut-caret" aria-hidden="true">▾</span></label>`;
};

const _capital = (text, locale) => (text ? text[0].toLocaleUpperCase(locale) + text.slice(1) : "");

const _render = (slot, tr, food, parsed, locale) => {
  const chosen = choosePortion(food, parsed.quantity);
  const grams = chosen ? chosen.grams : 100;
  const rows = ROWS.filter((r) => food.per100[r.key] !== null)
    .map(
      (r) =>
        `<tr${r.sub ? ' class="tk-nut-sub"' : ""}><th scope="row">${tKey(NS, `rows.${r.key}`)}</th><td class="tk-num">${_value(food.per100[r.key], grams, "g", locale)} ${tKey(NS, "unitG")}</td></tr>`,
    )
    .join("");
  const table = rows
    ? `<table class="tk-t"><thead><tr><th scope="col">${tKey(NS, "nutrient")}</th><th scope="col" class="tk-num">${tKey(NS, "amount")}</th></tr></thead><tbody>${rows}</tbody></table>`
    : "";
  const title = parsed.name ? _capital(parsed.name, locale) : food.name;
  const usda = parsed.name ? `<p class="tk-m tk-nut-usda">${tr("usda", { name: food.description || food.name }, locale)}</p>` : "";
  const body = `<div class="tk-row tk-nut-head"><div class="tk-nut-title"><h2 class="tk-h">${esc(title)}</h2>${usda}</div>${_portionPicker(slot, tr, food, chosen, locale)}</div>
<p class="tk-row tk-nut-energy">${_value(food.per100.kcal, grams, "kcal", locale, "tk-nut-big")}<span class="tk-m">${tKey(NS, "kcal")}</span></p>
${table}`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: { fdc: food.id, lang: locale },
    body,
    src: source({
      names: ["USDA FoodData Central"],
      actionHtml: link(`https://fdc.nal.usda.gov/food-details/${food.id}/nutrients`, tKey(NS, "view")),
    }),
  });
};

export const slot = {
  name: "Trankil · Nutrition",
  description: "Calories and macronutrients for everyday foods, per portion, from USDA FoodData Central.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  settingsSchema: [
    {
      key: "apiKey",
      label: "FoodData Central API key",
      type: "password",
      secret: true,
      placeholder: "Optional",
      description:
        "Optional. The card answers from a bundled copy of USDA's SR Legacy table (about 6,800 everyday foods), with no request. With a free key from https://fdc.nal.usda.gov/api-key-signup it also asks the FoodData Central API for foods the table doesn't have.",
    },
  ],

  init(ctx) {
    const id = ctx?.pluginId || "trankil-nutrition";
    _searchCache = ctx?.useCache?.(`ext:${id}:search`, SEARCH_TTL_MS) ?? null;
    _foodCache = ctx?.useCache?.(`ext:${id}:food`, FOOD_TTL_MS) ?? null;
  },

  configure(settings) {
    _apiKey = sanitizeKey(settings?.apiKey);
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query, context?.locale);
    if (!parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      const food = await _lookup(context, parsed.term);
      if (!food || food.per100.kcal === null) return { html: "" };
      return { html: localize(this, _render(this, makeT(this, NS), food, parsed, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
