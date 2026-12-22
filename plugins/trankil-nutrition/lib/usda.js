export const NUTRIENTS = {
  kcal: { ids: [1008, 2047, 2048], numbers: ["208", "957", "958"] },
  kj: { ids: [1062], numbers: ["268"] },
  carbs: { ids: [1005, 1050], numbers: ["205", "205.2"] },
  sugars: { ids: [2000, 1063], numbers: ["269", "269.3"] },
  fiber: { ids: [1079], numbers: ["291"] },
  protein: { ids: [1003], numbers: ["203"] },
  fat: { ids: [1004, 1085], numbers: ["204", "298"] },
  saturated: { ids: [1258], numbers: ["606"] },
};

const PREPARATIONS = [
  "raw", "cooked", "boiled", "fried", "baked", "roasted", "grilled", "steamed", "stewed", "braised", "broiled",
  "juice", "dried", "dehydrated", "canned", "frozen", "sauce", "smoked", "toasted", "microwaved", "scrambled", "poached",
];
const NOISE = [
  "juice", "dried", "dehydrated", "canned", "frozen", "sauce", "babyfood", "baby", "infant", "sweetened", "syrup",
  "restaurant", "fast", "candied", "pie", "strudel", "crisp", "chips", "flour", "powder", "concentrate", "nectar",
];
const MAX_PORTIONS = 8;
const MAX_LABEL = 44;

const _num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

const _stem = (w) =>
  w.replace(/ies$/, "y").replace(/oes$/, "o").replace(/(ch|sh|x|ss)es$/, "$1").replace(/([^s])s$/, "$1");

export const words = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z]+/)
    .filter((w) => w.length > 1)
    .map(_stem);

const _nutrientValue = (list, { ids, numbers }) => {
  for (const id of ids) {
    const hit = list.find((n) => n.id === id);
    if (hit) return hit.value;
  }
  for (const number of numbers) {
    const hit = list.find((n) => n.number === number);
    if (hit) return hit.value;
  }
  return null;
};

const _flatNutrients = (food) =>
  (Array.isArray(food?.foodNutrients) ? food.foodNutrients : [])
    .map((n) => ({
      id: Number(n?.nutrientId ?? n?.nutrient?.id),
      number: String(n?.nutrientNumber ?? n?.nutrient?.number ?? ""),
      value: _num(n?.value ?? n?.amount),
    }))
    .filter((n) => n.value !== null);

export const nutrientsPer100 = (food) => {
  const list = _flatNutrients(food);
  const out = {};
  for (const [key, spec] of Object.entries(NUTRIENTS)) out[key] = _nutrientValue(list, spec);
  if (out.kcal === null && out.kj !== null) out.kcal = out.kj / 4.184;
  delete out.kj;
  return out;
};

const _shortLabel = (s) =>
  String(s || "")
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/,\s*NS as to\b.*$/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_LABEL);

const _portionLabel = (p) => {
  const text = p?.disseminationText || p?.portionDescription;
  if (text && !/quantity not specified/i.test(text)) return _shortLabel(text);
  const amount = _num(p?.amount);
  const unit = p?.measureUnit?.name && p.measureUnit.name !== "undetermined" ? p.measureUnit.name : "";
  const modifier = /^\d*$/.test(String(p?.modifier ?? "").trim()) ? "" : _shortLabel(p.modifier);
  const parts = [amount ? String(+amount.toFixed(2)) : "", unit, unit && modifier ? `, ${modifier}` : modifier].filter(Boolean);
  return parts.join(" ").replace(/ ,/g, ",").trim();
};

export const portions = (food) => {
  const raw = [
    ...(Array.isArray(food?.foodPortions) ? food.foodPortions : []),
    ...(Array.isArray(food?.foodMeasures) ? food.foodMeasures : []),
  ];
  const seen = new Set();
  const out = [];
  for (const p of raw) {
    const grams = _num(p?.gramWeight);
    const label = _portionLabel(p);
    if (!grams || grams > 5000 || !label) continue;
    const key = `${label.toLowerCase()}|${grams}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ label, grams: +grams.toFixed(1) });
    if (out.length >= MAX_PORTIONS) break;
  }
  return out;
};

export const defaultPortion = (list) =>
  list.find((p) => /\bmedium\b/i.test(p.label)) || list.find((p) => /^1\s/.test(p.label)) || null;

export const cleanName = (description) => {
  const base = String(description || "").replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  const parts = base.split(",").map((s) => s.trim()).filter(Boolean);
  const name = parts.slice(0, 3).join(", ");
  return name ? name[0].toUpperCase() + name.slice(1).toLowerCase() : "";
};

const _score = (food, termWords, asked) => {
  const desc = words(food.description);
  const first = words(String(food.description || "").split(",")[0]);
  let score = 0;
  for (const w of termWords) score += desc.includes(w) ? 2 : -6;
  if (termWords.length && termWords.every((w) => first.includes(w))) score += 4;
  if (first.length && first[0] === termWords[0]) score += 2;
  score -= Math.max(0, first.length - termWords.length) * 1.5;
  if (asked.length) {
    for (const p of asked) score += desc.includes(p) ? 4 : -2;
  } else if (desc.includes("raw")) {
    score += 3;
  }
  for (const n of NOISE) if (desc.includes(_stem(n)) && !termWords.includes(_stem(n))) score -= 3;
  score -= String(food.description || "").split(",").length * 0.4;
  if (desc.length === termWords.length + asked.length && desc.every((w) => termWords.includes(w) || asked.includes(w))) score += 1;
  if (food.dataType === "SR Legacy") score += 0.5;
  return score;
};

export const pickFood = (foods, term) => {
  const termWords = words(term);
  const asked = PREPARATIONS.map(_stem).filter((p) => termWords.includes(p));
  const core = termWords.filter((w) => !asked.includes(w));
  const candidates = (Array.isArray(foods) ? foods : []).filter(
    (f) => f && f.fdcId && f.description && f.dataType !== "Branded" && nutrientsPer100(f).kcal !== null,
  );
  const wanted = core.length ? core : termWords;
  let best = null;
  let bestScore = -Infinity;
  for (const food of candidates) {
    if (!wanted.some((w) => words(String(food.description).split(",")[0]).includes(w))) continue;
    const s = _score(food, wanted, asked);
    if (s > bestScore) {
      best = food;
      bestScore = s;
    }
  }
  return best && bestScore > 0 ? best : null;
};
