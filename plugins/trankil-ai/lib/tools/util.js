export const MAX_ARG = 200;
export const MAX_TITLES = 12;
export const MAX_LIST = 2400;
export const MAX_WHY = 140;
export const MAX_HEADING = 60;
export const MAX_CARDS = 3;

const CONTROL = /[\u0000-\u001f\u007f]/g;

export const fn = (name, description, properties, required) => ({
  type: "function",
  function: { name, description, parameters: { type: "object", properties, required } },
});

export const text = (value, max = MAX_ARG) => String(value ?? "").replace(CONTROL, " ").replace(/\s+/g, " ").trim().slice(0, max);

export const quote = (value, max = MAX_ARG) => JSON.stringify(text(value, max));

export const year = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 1870 && n < 2100 ? n : 0;
};

export const titleList = (list, max = MAX_TITLES) =>
  (Array.isArray(list) ? list : [])
    .slice(0, max)
    .map((entry) => (typeof entry === "string" ? { title: text(entry), year: 0 } : { title: text(entry?.title), year: year(entry?.year), why: text(entry?.why, MAX_WHY) }))
    .filter((entry) => entry.title);

export const clock = (total) => {
  const s = Math.max(0, Math.floor(total));
  const h = Math.floor(s / 3600);
  const m = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, "0");
  return `${h ? `${h}:` : ""}${m}:${String(s % 60).padStart(2, "0")}`;
};

export const length = (seconds) => {
  const minutes = Math.round(seconds / 60);
  if (!minutes) return "";
  const h = Math.floor(minutes / 60);
  return h ? `${h} h ${String(minutes % 60).padStart(2, "0")}` : `${minutes} min`;
};

export const fold = (value) =>
  String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’`´]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};
