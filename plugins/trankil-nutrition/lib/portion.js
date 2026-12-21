import { defaultPortion } from "./usda.js";

const MEASURE_WORDS = {
  cup: /^1\s+cup\b/i,
  tbsp: /^1\s+(?:tbsp|tablespoon)\b/i,
  tsp: /^1\s+(?:tsp|teaspoon)\b/i,
  slice: /^1\s+slice\b/i,
  serving: /^1\s+(?:serving|nlea serving)\b/i,
  piece: /^1\s+piece\b/i,
  container: /^1\s+container\b/i,
};
const FIXED_GRAMS = { glass: 200, tbsp: 15, tsp: 5, handful: 30, container: 125 };
const TOKEN = /\d+(?:[./]\d+)?|[a-z]+(?:-[a-z]+)*|[^a-z\d]+/gi;

const _round = (grams) => Math.round(grams * 10) / 10;

const _number = (text, locale) =>
  /^\d+\.\d+$/.test(text) ? new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(Number(text)) : text;

export const portionText = (t, ns, label, locale) => {
  const text = String(label || "");
  if (typeof t !== "function" || /^en\b/i.test(String(locale))) return text;
  const tokens = text.match(TOKEN) || [];
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!/^[a-z]/i.test(token)) {
      out.push(/^\d/.test(token) ? _number(token, locale) : token);
      continue;
    }
    const word = token.toLowerCase();
    const next = tokens[i + 1] === " " && /^[a-z]/i.test(tokens[i + 2] || "") ? tokens[i + 2].toLowerCase() : "";
    const pair = next ? t(`${ns}.words.${word}-${next}`, undefined, locale) : "";
    if (next && pair !== `${ns}.words.${word}-${next}`) {
      out.push(pair);
      i += 2;
      continue;
    }
    const single = t(`${ns}.words.${word}`, undefined, locale);
    if (typeof single !== "string" || single === `${ns}.words.${word}`) return text;
    out.push(single);
  }
  return out.join("").replace(/\s+/g, " ").trim();
};

const _unit = (food, measure) => {
  const pattern = MEASURE_WORDS[measure];
  const portion = pattern ? food.portions.find((p) => pattern.test(p.label)) : null;
  if (portion) return { label: portion.label, grams: portion.grams };
  if (FIXED_GRAMS[measure]) return { measure, grams: FIXED_GRAMS[measure] };
  return null;
};

export const choosePortion = (food, quantity) => {
  const base = defaultPortion(food.portions);
  if (!quantity) return base;
  if (quantity.grams) return { grams: _round(quantity.grams), custom: true };
  const unit = quantity.measure ? _unit(food, quantity.measure) ?? base : base;
  if (!unit) return null;
  const count = quantity.count ?? 1;
  if (count === 1 && !unit.measure) return food.portions.find((p) => p.label === unit.label && p.grams === unit.grams) ?? unit;
  return { ...unit, count, grams: _round(unit.grams * count), unitGrams: unit.grams, custom: true };
};
