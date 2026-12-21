export const condition = (code) => {
  const c = Number(code);
  if (c === 0) return "clear";
  if (c === 1) return "mainlyClear";
  if (c === 2) return "partly";
  if (c === 3) return "cloudy";
  if (c === 45 || c === 48) return "fog";
  if (c >= 51 && c <= 55) return "drizzle";
  if (c === 56 || c === 57) return "freezingDrizzle";
  if (c >= 61 && c <= 65) return "rain";
  if (c === 66 || c === 67) return "freezingRain";
  if (c >= 71 && c <= 75) return "snow";
  if (c === 77) return "snowGrains";
  if (c >= 80 && c <= 82) return "showers";
  if (c === 85 || c === 86) return "snowShowers";
  if (c === 95) return "storm";
  if (c === 96 || c === 99) return "stormHail";
  return "cloudy";
};

export const isWet = (code) => ["drizzle", "freezingDrizzle", "rain", "freezingRain", "snow", "snowGrains", "showers", "snowShowers", "storm", "stormHail"].includes(condition(code));

const _family = (code) => {
  const k = condition(code);
  if (k === "clear") return "sun";
  if (k === "mainlyClear" || k === "partly") return "partly";
  if (k === "fog") return "fog";
  if (k.startsWith("snow")) return "snow";
  if (k.startsWith("storm")) return "storm";
  if (k === "cloudy") return "cloud";
  return "rain";
};

const BIG_CLOUD = '<path class="tk-we-cloud" d="M24 62h46a14 14 0 0 0 0-28 20 20 0 0 0-38-4 16 16 0 0 0-8 32z"/>';
const BIG_SUN = '<circle class="tk-we-sun" cx="30" cy="26" r="16"/>';
const BIG_MOON = '<path class="tk-we-sun" d="M38 10a16 16 0 1 0 8 26 13 13 0 0 1-8-26z"/>';

const BIG = {
  sun: () => '<circle class="tk-we-sun" cx="46" cy="36" r="22"/>',
  moon: () => '<path class="tk-we-sun" d="M52 12a24 24 0 1 0 14 40 19 19 0 0 1-14-40z"/>',
  partly: (day) => `${day ? BIG_SUN : BIG_MOON}${BIG_CLOUD}`,
  cloud: () => `<path class="tk-we-cloud tk-we-back" d="M50 40h30a10 10 0 0 0 0-20 14 14 0 0 0-26-3 11 11 0 0 0-4 23z"/>${BIG_CLOUD}`,
  fog: () => '<path class="tk-we-cloud" d="M24 44h46a14 14 0 0 0 0-28 20 20 0 0 0-38-4 16 16 0 0 0-8 32z"/><path class="tk-we-fog" d="M16 54h60M24 64h48"/>',
  rain: () => '<path class="tk-we-cloud" d="M24 46h46a14 14 0 0 0 0-28 20 20 0 0 0-38-4 16 16 0 0 0-8 32z"/><path class="tk-we-drop" d="M32 54l-3 10M47 54l-3 10M62 54l-3 10"/>',
  snow: () => '<path class="tk-we-cloud" d="M24 46h46a14 14 0 0 0 0-28 20 20 0 0 0-38-4 16 16 0 0 0-8 32z"/><circle class="tk-we-flake" cx="32" cy="58" r="3"/><circle class="tk-we-flake" cx="47" cy="64" r="3"/><circle class="tk-we-flake" cx="62" cy="58" r="3"/>',
  storm: () => '<path class="tk-we-cloud" d="M24 46h46a14 14 0 0 0 0-28 20 20 0 0 0-38-4 16 16 0 0 0-8 32z"/><path class="tk-we-bolt" d="M49 48l-9 13h8l-4 10 12-15h-8l4-8z"/>',
};

const SMALL_CLOUD = '<path class="tk-we-cloud" d="M6 17h12a5 5 0 0 0 0-10 7 7 0 0 0-13 2 4 4 0 0 0 1 8z"/>';
const SMALL_CLOUD_HIGH = '<path class="tk-we-cloud" d="M6 13h12a5 5 0 0 0 0-10 7 7 0 0 0-13 2 4 4 0 0 0 1 8z"/>';

const SMALL = {
  sun: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle class="tk-we-sun" cx="12" cy="12" r="6"/></svg>',
  partly: `<svg width="24" height="20" viewBox="0 0 24 20" aria-hidden="true"><circle class="tk-we-sun" cx="8" cy="7" r="5"/>${SMALL_CLOUD}</svg>`,
  cloud: `<svg width="24" height="20" viewBox="0 0 24 20" aria-hidden="true">${SMALL_CLOUD}</svg>`,
  fog: `<svg width="24" height="22" viewBox="0 0 24 22" aria-hidden="true">${SMALL_CLOUD_HIGH}<path class="tk-we-fog" d="M4 17h16M7 21h10"/></svg>`,
  rain: `<svg width="24" height="22" viewBox="0 0 24 22" aria-hidden="true">${SMALL_CLOUD_HIGH}<path class="tk-we-drop" d="M8 16l-1 4M13 16l-1 4M18 16l-1 4"/></svg>`,
  snow: `<svg width="24" height="22" viewBox="0 0 24 22" aria-hidden="true">${SMALL_CLOUD_HIGH}<circle class="tk-we-flake" cx="8" cy="18" r="1.6"/><circle class="tk-we-flake" cx="13" cy="20" r="1.6"/><circle class="tk-we-flake" cx="18" cy="18" r="1.6"/></svg>`,
  storm: `<svg width="24" height="22" viewBox="0 0 24 22" aria-hidden="true">${SMALL_CLOUD_HIGH}<path class="tk-we-bolt" d="M13 14l-4 5h3l-1 3 5-6h-3l1-2z"/></svg>`,
};

export const bigIcon = (code, isDay = true) => {
  const family = _family(code);
  const draw = family === "sun" && !isDay ? BIG.moon : BIG[family];
  return `<svg class="tk-we-icon" width="92" height="72" viewBox="0 0 92 72" aria-hidden="true">${draw(isDay)}</svg>`;
};

export const smallIcon = (code) => SMALL[_family(code)];
