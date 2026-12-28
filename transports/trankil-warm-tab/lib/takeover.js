const LIVE_KEY = Symbol.for("trankil-warm-tab.live");

export function takeOver(name, owner, retire) {
  const live = (globalThis[LIVE_KEY] ??= new Map());
  const previous = live.get(name);
  if (previous?.owner === owner) return;
  live.set(name, { owner, retire });
  previous?.retire();
}
