import { contextRows } from "./rows.js";

export const MAX_SEARCH_QUERY = 200;
export const ROWS_PER_SEARCH = 6;

const SEARCH_TIMEOUT_MS = 15_000;
const AUTH_VALUE = /^[A-Za-z0-9._:+/=-]{1,400}$/;
const FORWARDED = /^[0-9A-Fa-f.:, ]{1,200}$/;
const CONTROL = /[\u0000-\u001f\u007f]/g;

const _env = () => (typeof process !== "undefined" ? process.env : {});

export const searchTarget = (env = _env()) => {
  const socket = String(env.DEGOOG_UNIX_SOCKET || "").trim();
  const port = String(env.DEGOOG_PORT || env.PORT || "4444").trim();
  const base = socket ? "http://localhost" : `http://127.0.0.1:${/^\d{1,5}$/.test(port) ? port : "4444"}`;
  return { base, socket };
};

export const cleanSearchQuery = (value) =>
  String(value ?? "")
    .replace(CONTROL, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_SEARCH_QUERY);

export const searchAuth = (value) => {
  const n = typeof value?.n === "string" ? value.n : "";
  const s = typeof value?.s === "string" ? value.s : "";
  return AUTH_VALUE.test(n) && AUTH_VALUE.test(s) ? { n, s } : null;
};

const _headers = ({ auth, forwardedFor }) => {
  const headers = { Accept: "application/json" };
  if (auth) {
    headers["x-search-nonce"] = auth.n;
    headers["x-search-sig"] = auth.s;
  }
  if (forwardedFor && FORWARDED.test(forwardedFor)) headers["x-forwarded-for"] = forwardedFor;
  return headers;
};

const MAX_ENGINES = 12;

export const searchUrl = (base, q, { type = "web", time = "any" } = {}) => {
  const params = new URLSearchParams({ q });
  if (type && type !== "web") params.set("type", type);
  if (time && time !== "any") params.set("time", time);
  return `${base}/api/search?${params.toString().replace(/\+/g, "%20")}`;
};

export const runSearch = async (query, { auth = null, forwardedFor = "", signal, skip, fetchFn = fetch, env, type, time } = {}) => {
  const q = cleanSearchQuery(query);
  if (!q) return { rows: [], engines: [], links: 0 };
  const { base, socket } = searchTarget(env);
  const timeout = AbortSignal.timeout(SEARCH_TIMEOUT_MS);
  const res = await fetchFn(searchUrl(base, q, { type, time }), {
    headers: _headers({ auth, forwardedFor }),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    ...(socket ? { unix: socket } : {}),
  });
  if (!res.ok) {
    res.body?.cancel?.().catch?.(() => {});
    throw new Error(`HTTP ${res.status} from the instance's search`);
  }
  const data = await res.json();
  const results = Array.isArray(data?.results) ? data.results : [];
  return { rows: contextRows(results, ROWS_PER_SEARCH, skip), engines: _engines(data, results), links: results.length };
};

const _engines = (data, results) => {
  const names = new Set();
  for (const timing of Array.isArray(data?.engineTimings) ? data.engineTimings : []) {
    if (typeof timing?.name === "string" && Number(timing.resultCount) > 0) names.add(timing.name);
  }
  if (!names.size) for (const result of results) for (const name of Array.isArray(result?.sources) ? result.sources : []) if (typeof name === "string") names.add(name);
  return [...names].map((name) => name.replace(/\s+/g, " ").trim().slice(0, 40)).filter(Boolean).slice(0, MAX_ENGINES);
};
