const FOLDER = "trankil-game";
const APP_TTL_MS = 60 * 60 * 1000;
const EXTRA_TTL_MS = 24 * 60 * 60 * 1000;
const COUNTRY_SETTING = /^[A-Za-z]{2}$/;

const _state = { country: "", gog: true, deck: true, appCache: null, extraCache: null, fetch: null };

export const config = () => _state;

export function applySettings(settings = {}) {
  const country = String(settings?.country ?? "").trim();
  _state.country = COUNTRY_SETTING.test(country) ? country.toUpperCase() : "";
  _state.gog = String(settings?.gog ?? "true") === "true";
  _state.deck = String(settings?.deck ?? "true") === "true";
}

export function setRuntime(ctx) {
  const id = ctx?.pluginId || FOLDER;
  _state.appCache = ctx?.useCache?.(`ext:${id}:apps`, APP_TTL_MS) ?? null;
  _state.extraCache = ctx?.useCache?.(`ext:${id}:extras`, EXTRA_TTL_MS) ?? null;
  _state.fetch = typeof ctx?.fetch === "function" ? ctx.fetch : null;
}

const _signal = (own, outer) => (own && outer ? AbortSignal.any([own, outer]) : own || outer);

export const toolContext = (signal) => ({
  fetch: _state.fetch && ((url, init = {}) => _state.fetch(url, { ...init, signal: _signal(init.signal, signal) })),
});
