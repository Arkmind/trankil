import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, PLUGINS_DIR } from "../scripts/sync-kit.mjs";

globalThis.fetch = () => {
  throw new Error("Network is disabled in tests: pass a fake fetch through the context.");
};

globalThis.__PLUGIN_ID__ = "test-plugin";

const _lookup = (bank, key) => key.split(".").reduce((node, part) => (node == null ? undefined : node[part]), bank);

const _interpolate = (template, vars) =>
  vars ? String(template).replace(/\{([^}]+)\}/g, (match, name) => (vars[name] !== undefined ? String(vars[name]) : match)) : String(template);

export const readLocale = async (folder, lang = "en") =>
  JSON.parse(await readFile(join(PLUGINS_DIR, folder, "locales", `${lang}.json`), "utf-8"));

export const makeTranslate = (bank) => {
  const t = (key, vars) => {
    const value = _lookup(bank, key);
    return typeof value === "string" ? _interpolate(value, vars) : key;
  };
  t.defaultLocale = "en";
  t.translations = { en: bank };
  return t;
};

// Like degoog's plugin translator: picks the bank of the locale it is given (fr-FR -> fr), English otherwise.
export const makeLocaleTranslate = (banks) => {
  const t = (key, vars, locale) => {
    const lang = String(locale || "en").toLowerCase().split("-")[0];
    const value = _lookup(banks[lang] ?? banks.en ?? {}, key) ?? _lookup(banks.en ?? {}, key);
    return typeof value === "string" ? _interpolate(value, vars) : key;
  };
  t.defaultLocale = "en";
  t.translations = banks;
  return t;
};

export const resolveTemplates = (html, bank) =>
  String(html).replace(/\{\{\s*t:([^}]+?)\s*\}\}/g, (match, key) => {
    const value = _lookup(bank, key.trim());
    return typeof value === "string" ? value : match;
  });

export const loadPlugin = async (folder) => {
  const mod = await import(pathToFileURL(join(PLUGINS_DIR, folder, "index.js")).href);
  const slot = mod.slot ?? mod.slotPlugin ?? mod.default?.slot ?? null;
  const bank = await readLocale(folder).catch(() => ({}));
  if (slot) slot.t = makeTranslate(bank);
  return { mod, slot, routes: mod.routes ?? mod.default?.routes ?? [], bank };
};

export const memoryCache = () => {
  const store = new Map();
  return {
    get: async (key) => (store.has(key) ? store.get(key) : null),
    set: async (key, value) => void store.set(key, value),
    delete: async (key) => void store.delete(key),
    clear: async () => store.clear(),
  };
};

export const fakeFetch = (routes = []) => {
  const calls = [];
  const fn = async (url, init = {}) => {
    const href = String(url);
    calls.push({ url: href, init });
    const route = routes.find(([match]) => (match instanceof RegExp ? match.test(href) : href.includes(match)));
    if (!route) throw new Error(`Unexpected request in test: ${href}`);
    const reply = typeof route[1] === "function" ? await route[1](href, init) : route[1];
    if (reply instanceof Response) return reply;
    return new Response(typeof reply === "string" ? reply : JSON.stringify(reply), {
      status: 200,
      headers: { "Content-Type": typeof reply === "string" ? "text/plain" : "application/json" },
    });
  };
  fn.calls = calls;
  return fn;
};

export const fakeContext = ({ fetch, locale = "en-US", results = [], authenticated = false } = {}) => ({
  fetch: fetch ?? fakeFetch([]),
  signProxyUrl: (url) => `/api/proxy/image?url=${encodeURIComponent(url)}&sig=test`,
  signFaviconUrl: (url) => `/api/proxy/favicon?url=${encodeURIComponent(url)}&sig=test`,
  useCache: () => memoryCache(),
  createCache: () => memoryCache(),
  locale,
  results,
  authenticated,
});

export const fakePluginContext = ({ fetch, pluginId = "test-plugin" } = {}) => ({
  id: pluginId,
  pluginId,
  apiBase: `/api/plugin/${pluginId}`,
  routeUrl: (path = "") => `/api/plugin/${pluginId}/${String(path).replace(/^\/+/, "")}`,
  dir: ROOT,
  template: "",
  readFile: async () => "",
  signProxyUrl: (url) => `/api/proxy/image?url=${encodeURIComponent(url)}&sig=test`,
  signFaviconUrl: (url) => `/api/proxy/favicon?url=${encodeURIComponent(url)}&sig=test`,
  fetch: fetch ?? fakeFetch([]),
  useCache: () => memoryCache(),
  createCache: () => memoryCache(),
});

export const callRoute = async (routes, method, path, query = {}) => {
  const route = routes.find((r) => r.method === method && r.path === path);
  if (!route) throw new Error(`No ${method.toUpperCase()} ${path} route`);
  const url = new URL(`http://localhost/api/plugin/test${path}`);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  const res = await route.handler(new Request(url), { authenticated: false });
  return { status: res.status, body: await res.json() };
};

const AI_REGISTRY = Symbol.for("trankil.ai.tools");

export const aiToolsOf = async (slot, pluginContext = fakePluginContext()) => {
  const saved = globalThis[AI_REGISTRY];
  delete globalThis[AI_REGISTRY];
  try {
    await slot.init?.(pluginContext);
    const registry = globalThis[AI_REGISTRY];
    return {
      tools: Object.fromEntries(registry?.tools ?? []),
      services: Object.fromEntries([...(registry?.services ?? [])].map(([name, entry]) => [name, entry.fn])),
    };
  } finally {
    if (saved) globalThis[AI_REGISTRY] = saved;
    else delete globalThis[AI_REGISTRY];
  }
};

export const aiContext = (over = {}) => ({ locale: "en-US", lang: "en", authenticated: true, now: Date.UTC(2026, 11, 21, 12), results: [], signal: undefined, ...over });
