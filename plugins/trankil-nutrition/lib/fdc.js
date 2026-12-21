import { fetchJson } from "../_kit/kit.js";
import { localTable } from "./local.js";
import { cleanName, nutrientsPer100, pickFood, portions } from "./usda.js";

const NS = "trankil-nutrition-slot";
const API = "https://api.nal.usda.gov/fdc/v1";
const DATA_TYPES = "Foundation,SR Legacy";
const PAGE_SIZE = 25;
const SEARCH_TTL_MS = 12 * 60 * 60 * 1000;
const FOOD_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const KEY_PATTERN = /^[A-Za-z0-9]{8,64}$/;

export const foodUrl = (id) => `https://fdc.nal.usda.gov/food-details/${id}/nutrients`;

const _env = { fetch: null, key: "", search: null, food: null };

export function initFoods(ctx) {
  const id = ctx?.pluginId || "trankil-nutrition";
  _env.fetch = ctx?.fetch ?? _env.fetch;
  _env.search = ctx?.useCache?.(`ext:${id}:search`, SEARCH_TTL_MS) ?? null;
  _env.food = ctx?.useCache?.(`ext:${id}:food`, FOOD_TTL_MS) ?? null;
}

export const sanitizeKey = (value) => {
  const key = String(value ?? "").trim();
  return KEY_PATTERN.test(key) ? key : "";
};

export function setApiKey(value) {
  _env.key = sanitizeKey(value);
}

export const hasApiKey = () => Boolean(_env.key);

const _fdcFetch = (context, path) => fetchJson(context, `${API}${path}`, { headers: { "X-Api-Key": _env.key } });

const _normalize = (food) => ({
  id: Number(food.fdcId),
  name: cleanName(food.description),
  description: String(food.description || "").replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim(),
  per100: nutrientsPer100(food),
  portions: portions(food),
});

const _detail = async (context, fdcId) => {
  const cached = await _env.food?.get(String(fdcId));
  if (cached) return cached;
  const normalized = _normalize(await _fdcFetch(context, `/food/${encodeURIComponent(fdcId)}`));
  await _env.food?.set(String(fdcId), normalized);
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

export const lookupFood = async (term, context = _env) => {
  const cached = await _env.search?.get(term);
  if (cached) return cached;
  const local = await _local(term);
  if (local) return local;
  if (!_env.key) return null;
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
  await _env.search?.set(term, food);
  return food;
};
