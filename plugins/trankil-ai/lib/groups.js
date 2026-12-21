import { aiTools } from "../_kit/kit.js";
import { config } from "./settings.js";

export const SECTIONS = Object.freeze([
  ["search", ["web", "read", "wiki", "forums"]],
  ["server", ["seedy", "seerr", "feeds", "translate", "speed"]],
  ["media", ["tmdb", "watch", "music", "books", "games", "anime"]],
  ["live", ["weather", "sports", "esports", "trains", "flights", "parcels", "markets", "holidays"]],
  ["places", ["maps", "prices", "recipes", "nutrition"]],
  ["everyday", ["calc", "convert", "clock", "dict", "random", "charts"]],
  ["code", ["code", "gh"]],
]);

export const DEFAULT_OFF = Object.freeze(["forums", "speed", "games", "anime", "esports", "flights", "parcels", "markets", "prices", "nutrition", "code", "gh"]);

export const CORE_GROUPS = Object.freeze(["web", "read"]);

export const CATALOG = Object.freeze(SECTIONS.flatMap(([, groups]) => groups));

export const SECTION_OF = Object.freeze(Object.fromEntries(SECTIONS.flatMap(([section, groups]) => groups.map((group) => [group, section]))));

export const GROUP_NAMES = Object.freeze({
  web: "Web search",
  read: "Open pages",
  wiki: "Wikipedia & Wikidata",
  forums: "Discussions",
  seedy: "Seedy library",
  seerr: "Seerr requests",
  feeds: "Your feeds",
  translate: "LibreTranslate",
  speed: "My IP",
  tmdb: "TMDB",
  watch: "Where to watch",
  music: "MusicBrainz",
  books: "Open Library",
  games: "Games",
  anime: "AniList",
  weather: "Weather & air",
  sports: "Sports",
  esports: "Esports",
  trains: "Trains",
  flights: "Flights",
  parcels: "Parcels",
  markets: "Markets",
  holidays: "Holidays",
  maps: "Maps & routes",
  prices: "Prices",
  recipes: "Recipes",
  nutrition: "Nutrition",
  calc: "Calculator",
  convert: "Units & currency",
  clock: "Time zones",
  dict: "Dictionary",
  random: "Random",
  charts: "Charts",
  code: "Stack Overflow & MDN",
  gh: "GitHub & npm",
});

const CORE_NAMES = new Set(["search", "read_page", "show_titles"]);
const SEEDY_BRIDGE = Symbol.for("trankil.seedy.bridge");
const MAX_LABEL = 80;

const _safely = (fn, fallback = false) => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

export const seedyFor = (authenticated) => {
  const api = globalThis[SEEDY_BRIDGE];
  if (!api || api.version !== 1 || typeof api.lookup !== "function") return null;
  return _safely(() => api.ready() && api.canSee(authenticated)) ? api : null;
};

export const usableTools = (authenticated) =>
  aiTools().filter((tool) => !CORE_NAMES.has(tool.name) && !CORE_GROUPS.includes(tool.group) && _safely(() => tool.available?.({ authenticated: authenticated === true }) !== false));

export const availableGroups = (authenticated) => {
  if (!config().tools) return [];
  const have = new Set([...CORE_GROUPS, ...usableTools(authenticated).map((tool) => tool.group)]);
  const extra = [...have].filter((group) => !CATALOG.includes(group)).sort();
  return [...CATALOG.filter((group) => have.has(group)), ...extra];
};

const _label = (value) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, MAX_LABEL) : "");

export const groupLabels = (authenticated) => {
  const out = {};
  for (const tool of usableTools(authenticated)) {
    if (CATALOG.includes(tool.group) || out[tool.group]) continue;
    const name = _label(tool.label?.name) || tool.group;
    out[tool.group] = { name, desc: _label(tool.label?.desc) };
  }
  return out;
};

export const groupName = (group, labels = {}) => GROUP_NAMES[group] || labels[group]?.name || group;

export const enabledGroups = (available, wanted) => {
  if (!Array.isArray(wanted)) return available.filter((group) => !DEFAULT_OFF.includes(group));
  const set = new Set(wanted.filter((group) => typeof group === "string"));
  return available.filter((group) => set.has(group));
};
