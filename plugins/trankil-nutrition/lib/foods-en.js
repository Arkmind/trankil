import { FOODS_FR } from "./foods-fr.js";

const AS_FRENCH = {
  bread: "pain", cheese: "fromage", milk: "lait", chicken: "poulet", beef: "bœuf", pork: "porc", salmon: "saumon",
  tuna: "thon", yogurt: "yaourt", yoghurt: "yaourt", butter: "beurre", sugar: "sucre", chocolate: "chocolat",
  coffee: "café", tea: "thé", beer: "bière", wine: "vin", tomato: "tomate", lettuce: "laitue", oats: "avoine",
  "peanut butter": "beurre de cacahuète", almond: "amande", walnut: "noix", ham: "jambon", bacon: "bacon",
  sausage: "saucisse", corn: "maïs", mushroom: "champignon", grape: "raisin", kiwi: "kiwi", mayonnaise: "mayonnaise",
  mayo: "mayonnaise", cookie: "cookie", cake: "gâteau", "ice cream": "glace", steak: "steak", shrimp: "crevette",
  flour: "farine", popcorn: "pop-corn", hummus: "houmous", rice: "riz", pasta: "pâtes", egg: "œuf", potato: "pomme de terre",
  fries: "frites", "french fries": "frites", peas: "petits pois", lentil: "lentille",
};

const _singulars = (word) => [word, word.replace(/s$/, ""), word.replace(/es$/, ""), word.replace(/ies$/, "y")];

export const englishTerm = (food) => {
  const words = String(food || "").toLowerCase().trim().split(/\s+/);
  const last = words.pop();
  const french = _singulars(last).map((form) => AS_FRENCH[[...words, form].join(" ")]).find(Boolean);
  return french ? FOODS_FR[french] || "" : "";
};
