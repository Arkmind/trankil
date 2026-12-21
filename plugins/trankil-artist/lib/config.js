const FOLDER = "trankil-artist";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const _state = { cache: null, fetch: null };

export const config = () => _state;

export function setRuntime(ctx) {
  _state.cache = ctx?.useCache?.(`ext:${ctx.pluginId || FOLDER}:mb`, CACHE_TTL_MS) ?? null;
  _state.fetch = typeof ctx?.fetch === "function" ? ctx.fetch : null;
}

const _signal = (own, outer) => (own && outer ? AbortSignal.any([own, outer]) : own || outer);

export const toolContext = (signal) => ({
  fetch: _state.fetch && ((url, init = {}) => _state.fetch(url, { ...init, signal: _signal(init.signal, signal) })),
});
