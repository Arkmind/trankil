const FOLDER = "trankil-filmography";
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

const _state = { apiKey: "", cache: null, fetch: null };

export const config = () => _state;

export function applySettings(settings = {}) {
  _state.apiKey = String(settings?.apiKey ?? "").trim();
}

export function setRuntime(ctx) {
  _state.cache = ctx?.useCache?.(`ext:${ctx.pluginId || FOLDER}:credits`, CACHE_TTL_MS) ?? null;
  _state.fetch = typeof ctx?.fetch === "function" ? ctx.fetch : null;
}

const _signal = (own, outer) => (own && outer ? AbortSignal.any([own, outer]) : own || outer);

export const toolContext = (signal) => ({
  fetch: _state.fetch && ((url, init = {}) => _state.fetch(url, { ...init, signal: _signal(init.signal, signal) })),
});
