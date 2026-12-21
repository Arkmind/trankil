import { safeUrl } from "../_kit/kit.js";

export const MAX_TITLE = 200;
export const MAX_SNIPPET = 400;
export const MAX_URL = 1000;

export const clip = (value, max) => {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
};

export const clipLines = (value, max) => {
  const text = String(value ?? "").replace(/[ \t\u00a0]+/g, " ").replace(/ *\n[ \n]*/g, "\n").trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
};

export const contextRows = (results, max, skip = new Set()) => {
  const rows = [];
  const seen = new Set(skip);
  for (const result of Array.isArray(results) ? results : []) {
    const url = safeUrl(result?.url);
    const title = clip(result?.title, MAX_TITLE);
    if (!url || url.length > MAX_URL || !title || seen.has(url)) continue;
    seen.add(url);
    rows.push([title, url, clip(result?.snippet ?? result?.content, MAX_SNIPPET)]);
    if (rows.length >= max) break;
  }
  return rows;
};
