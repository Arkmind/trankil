import { SLOT_POSITIONS } from "./_kit/kit.js";

// The map card on the All tab. It holds no settings, places or tiles of its own: trankil-maps does, and answers
// through its bridge (same places, same tile cache, same settings, same "Open in Maps" target). Without trankil-maps
// installed, the card never shows.
const BRIDGE_KEY = Symbol.for("trankil.maps.bridge");
const EXECUTE_BUDGET_MS = 15_000;

export const bridge = () => {
  const api = globalThis[BRIDGE_KEY];
  return api && typeof api.matches === "function" && typeof api.card === "function" ? api : null;
};

export const slot = {
  name: "Trankil · Map card",
  description: "A small map above the results for searches about places: \"carte de Lyon\", \"bakeries near Croix-Rousse\", \"itinéraire Paris Lyon\". Needs Trankil · Maps, which holds the settings.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,
  slotPositions: [SLOT_POSITIONS.ABOVE_RESULTS, SLOT_POSITIONS.FULL_WIDTH_ABOVE_RESULTS],
  supportsNojs: true,
  timeoutMs: EXECUTE_BUDGET_MS,

  trigger(query) {
    return Boolean(bridge()?.matches(query));
  },

  async execute(query, context) {
    const api = bridge();
    if (!api) return { html: "" };
    try {
      return { html: (await api.card(query, context)) || "" };
    } catch (err) {
      console.debug(`[trankil-map-card-slot] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
