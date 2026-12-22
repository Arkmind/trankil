import { fold } from "../_kit/kit.js";

const NAMES = [
  ["rouge", "red"], ["rouge foncé", "darkred"], ["rouge brique", "firebrick"], ["brique", "firebrick"], ["cramoisi", "crimson"],
  ["bordeaux", "maroon"], ["bleu", "blue"], ["bleu marine", "navy"], ["marine", "navy"], ["bleu ciel", "skyblue"],
  ["bleu clair", "lightblue"], ["bleu foncé", "darkblue"], ["bleu roi", "royalblue"], ["bleu nuit", "midnightblue"],
  ["bleu acier", "steelblue"], ["azur", "azure"], ["sarcelle", "teal"], ["aigue-marine", "aquamarine"], ["turquoise", "turquoise"],
  ["cyan", "cyan"], ["vert", "green"], ["vert clair", "lightgreen"], ["vert foncé", "darkgreen"], ["vert olive", "olive"],
  ["vert citron", "limegreen"], ["vert forêt", "forestgreen"], ["vert mer", "seagreen"], ["vert printemps", "springgreen"],
  ["chartreuse", "chartreuse"], ["olive", "olive"], ["kaki", "khaki"], ["jaune", "yellow"], ["jaune clair", "lightyellow"],
  ["or", "gold"], ["doré", "gold"], ["or foncé", "darkgoldenrod"], ["blé", "wheat"], ["orange", "orange"],
  ["orange foncé", "darkorange"], ["corail", "coral"], ["saumon", "salmon"], ["pêche", "peachpuff"], ["tomate", "tomato"],
  ["rose", "pink"], ["rose clair", "lightpink"], ["rose vif", "hotpink"], ["rose foncé", "deeppink"], ["fuchsia", "fuchsia"],
  ["magenta", "magenta"], ["violet", "darkviolet"], ["pourpre", "purple"], ["mauve", "violet"], ["prune", "plum"],
  ["orchidée", "orchid"], ["lavande", "lavender"], ["indigo", "indigo"], ["marron", "brown"], ["brun", "brown"],
  ["chocolat", "chocolate"], ["sienne", "sienna"], ["beige", "beige"], ["ivoire", "ivory"], ["lin", "linen"], ["neige", "snow"],
  ["blanc", "white"], ["noir", "black"], ["gris", "gray"], ["gris clair", "lightgray"], ["gris foncé", "darkgray"],
  ["gris ardoise", "slategray"], ["argent", "silver"], ["argenté", "silver"],
  ["bleu canard", "#048b9a"], ["bleu pétrole", "#1d4851"], ["bleu électrique", "#2c75ff"], ["bleu outremer", "#1b019b"],
  ["bleu de france", "#318ce7"], ["bleu klein", "#002fa7"], ["vert d'eau", "#b0f2b6"], ["vert sapin", "#095228"],
  ["vert émeraude", "#01d758"], ["émeraude", "#01d758"], ["vert pomme", "#34c924"], ["vert bouteille", "#096a09"],
  ["vert menthe", "#16b84e"], ["taupe", "#463f32"], ["ocre", "#dfaf2c"], ["anthracite", "#303030"], ["gris anthracite", "#303030"],
  ["écru", "#fefee0"], ["crème", "#fdf1b8"], ["vermillon", "#db1702"], ["grenat", "#6e0b14"], ["framboise", "#c72c48"],
  ["lilas", "#b666d2"], ["parme", "#cfa0e9"], ["caramel", "#7e3300"], ["cuivre", "#b36700"], ["bronze", "#614e1a"],
  ["sable", "#e0cda9"], ["acajou", "#88421d"], ["abricot", "#e67e30"],
];

const BY_KEY = new Map(NAMES.map(([name, css]) => [fold(name), { name, css }]));

const FORMS = {
  bleue: "bleu", verte: "vert", grise: "gris", blanche: "blanc", noire: "noir", violette: "violet", brune: "brun",
  doree: "dore", argentee: "argente", foncee: "fonce", claire: "clair", sombre: "fonce", pale: "clair",
};

const _title = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export const frenchColor = (folded) => {
  const key = String(folded || "")
    .split(" ")
    .map((w) => FORMS[w] || w)
    .join(" ");
  const hit = BY_KEY.get(key);
  return hit ? { css: hit.css, name: _title(hit.name) } : null;
};

export const frenchNameFor = (css) => {
  const hit = NAMES.find(([, value]) => value === css);
  return hit ? _title(hit[0]) : "";
};
