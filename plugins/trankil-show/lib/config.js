const FOLDER = "trankil-show";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const REGION_SETTING = /^[A-Za-z]{2}$/;

const _state = { apiKey: "", region: "", showCache: null, seasonCache: null, fetch: null };

export const config = () => _state;

export function applySettings(settings = {}) {
  _state.apiKey = String(settings?.apiKey ?? "").trim();
  const region = String(settings?.region ?? "").trim();
  _state.region = REGION_SETTING.test(region) ? region.toUpperCase() : "";
}

export function setRuntime(ctx) {
  _state.fetch = typeof ctx?.fetch === "function" ? ctx.fetch : null;
  _state.showCache = ctx?.useCache?.(`ext:${ctx.pluginId || FOLDER}:shows`, CACHE_TTL_MS) ?? null;
  _state.seasonCache = ctx?.useCache?.(`ext:${ctx.pluginId || FOLDER}:seasons`, CACHE_TTL_MS) ?? null;
}

const _signal = (own, outer) => (own && outer ? AbortSignal.any([own, outer]) : own || outer);

export const toolContext = (signal) => ({
  fetch: _state.fetch && ((url, init = {}) => _state.fetch(url, { ...init, signal: _signal(init.signal, signal) })),
});
