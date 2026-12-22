const CARD = '.tk-w[data-tk="sun"]';

const tiles = async (page) => page.eval(`[...document.querySelectorAll(${JSON.stringify(`${CARD} .tk-sun-v`)})].map((el) => el.textContent.trim())`);

const h24 = (text) => {
  const m = String(text).match(/(\d{1,2}):(\d{2})\s*([AP]M)?/i);
  if (!m) return "";
  const h = (Number(m[1]) % 12) + (m[3] && m[3].toUpperCase() === "PM" ? 12 : 0);
  return `${String(m[3] ? h : Number(m[1])).padStart(2, "0")}:${m[2]}`;
};

const within = (index, low, high) => async (page, { expect }) => {
  const values = await tiles(page);
  const value = h24(values[index] || "");
  expect(value >= low && value <= high, `tile ${index} shows ${JSON.stringify(value)}, expected ${low} to ${high}`);
  return values.join(" | ");
};

export default [
  { q: "sunset today", kind: "sun", has: ["today", "Sunrise", "Sunset", "Day length", "Computed on this instance", /\d:\d\d PM/], not: [/\b0\d:\d\d [AP]M/, "Shortest day is today"] },
  { q: "coucher du soleil Paris", kind: "sun", has: ["Paris · aujourd’hui", "Lever", "Coucher", "Durée du jour"], not: ["Sunrise", "today", "le plus court"], act: within(2, "16:54", "16:59") },
  { q: "lever du soleil à Lyon demain", kind: "sun", has: ["Lyon · demain"], act: within(0, "08:15", "08:20") },
  { q: "à quelle heure se couche le soleil à Marseille ?", kind: "sun", has: ["Marseille"], act: within(2, "17:03", "17:09") },
  { q: "couché de soleil Brest", kind: "sun", has: ["Brest"], act: within(2, "17:22", "17:29") },
  { q: "lever du soleil à Brest", kind: "sun", has: ["Brest"], act: within(0, "09:05", "09:12") },
  { q: "sunrise tokyo", kind: "sun", has: ["Tokyo · today"], act: within(0, "06:44", "06:50") },
  { q: "sunset new york tomorrow", kind: "sun", has: ["New York · tomorrow"], act: within(2, "16:30", "16:36") },
  { q: "sunset sydney", kind: "sun", has: ["Sydney"], act: within(2, "20:02", "20:09") },
  { q: "sunrise reykjavik", kind: "sun", has: ["Reykjav"], act: within(0, "11:18", "11:26") },
  { q: "coucher du soleil Tromsø", kind: "sun", has: ["Tromsø", "Le soleil ne se lève pas", "0 h 00"] },
  { q: "heure dorée Paris", kind: "sun", has: ["Paris", "Heure dorée jusqu’à", "puis à partir de"] },
  { q: "durée du jour à Lille", kind: "sun", has: ["Lille", "Durée du jour", /7 h 5\d/] },
  { q: "lever du soleil 21 juin Paris", kind: "sun", has: ["Paris", "21 juin", "Le jour le plus long, c’est lundi 21 juin 2027"], not: "le plus court", act: within(0, "05:44", "05:49") },
  { q: "coucher du soleil Paris 21 juin 2027", kind: "sun", has: ["Paris", "21 juin 2027"], act: within(2, "21:55", "21:60") },
  { q: "quand est le coucher du soleil à Nice", kind: "sun", has: ["Nice"], act: within(2, "16:54", "17:00") },
  { q: "il fait nuit à quelle heure à Bordeaux", kind: "sun", has: ["Bordeaux"], act: within(2, "17:21", "17:27") },
  { q: "sunset in Paris, Texas", kind: "sun", has: ["Paris"], act: within(2, "17:15", "17:22") },
  { q: "lever et coucher du soleil à la Réunion", kind: "sun", has: ["Saint-Denis"], act: within(0, "05:20", "05:40") },
  { q: "golden hour london", kind: "sun", has: ["London", "Golden hour"] },
  { q: "sunrise and sunset times montreal", kind: "sun", has: ["Montr"], act: within(0, "07:28", "07:36") },
  { q: "sunset boulevard", none: "sun" },
  { q: "tequila sunrise", none: "sun" },
  { q: "sunrise alarm clock", none: "sun" },
  { q: "coucher de soleil peinture", none: "sun" },
  { q: "coucher de soleil sur la mer", none: "sun" },
];
