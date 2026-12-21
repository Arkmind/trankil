const FOLDER = "trankil-anime";
const MEDIA_TTL_MS = 6 * 60 * 60 * 1000;
const LIST_TTL_MS = 10 * 60 * 1000;
const USER_PATTERN = /^[A-Za-z0-9_-]{2,20}$/;

const _state = { user: "", mediaCache: null, listCache: null, fetch: null };

export const config = () => _state;

export function applySettings(settings = {}) {
  const raw = String(settings?.anilistUser ?? "").trim();
  _state.user = USER_PATTERN.test(raw) ? raw : "";
}

export function setRuntime(ctx) {
  const id = ctx?.pluginId || FOLDER;
  _state.mediaCache = ctx?.useCache?.(`ext:${id}:media`, MEDIA_TTL_MS) ?? null;
  _state.listCache = ctx?.useCache?.(`ext:${id}:list`, LIST_TTL_MS) ?? null;
  _state.fetch = typeof ctx?.fetch === "function" ? ctx.fetch : null;
}

const _signal = (own, outer) => (own && outer ? AbortSignal.any([own, outer]) : own || outer);

export const toolContext = (signal) => ({
  fetch: _state.fetch && ((url, init = {}) => _state.fetch(url, { ...init, signal: _signal(init.signal, signal) })),
});
