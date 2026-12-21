import { pickFood, words } from "./usda.js";

const NUTRIENT_IDS = [1008, 1005, 2000, 1079, 1003, 1004, 1258];

let _table = null;

const _firstWords = (description) => words(String(description).split(",")[0]);

const _food = ([fdcId, description, values, portions]) => ({
  fdcId,
  description,
  dataType: "SR Legacy",
  foodNutrients: values.flatMap((value, i) => (value === null ? [] : [{ nutrientId: NUTRIENT_IDS[i], value }])),
  foodPortions: portions.map(([label, grams]) => ({ portionDescription: label, gramWeight: grams })),
});

const _load = async () => {
  if (_table) return _table;
  const { default: data } = await import("./foods.json", { with: { type: "json" } });
  const foods = data.foods.map(_food);
  const index = new Map();
  foods.forEach((food, i) => {
    for (const word of new Set(_firstWords(food.description))) {
      if (!index.has(word)) index.set(word, []);
      index.get(word).push(i);
    }
  });
  _table = { foods, index };
  return _table;
};

export const localFood = async (term) => {
  const { foods, index } = await _load();
  const ids = new Set(words(term).flatMap((word) => index.get(word) ?? []));
  if (!ids.size) return null;
  return pickFood([...ids].map((i) => foods[i]), term);
};

export const localTable = { lookup: localFood };
