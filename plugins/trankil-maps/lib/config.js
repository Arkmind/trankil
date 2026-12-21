export const VERSION = "0.1.0";
export const PROJECT_URL = "https://github.com/degoog-org/degoog";

export const GEOCODERS = Object.freeze({
  nominatim: { label: "Nominatim", url: "https://nominatim.openstreetmap.org", publicHost: "nominatim.openstreetmap.org" },
  photon: { label: "Photon", url: "https://photon.komoot.io", publicHost: "photon.komoot.io" },
});

export const DEFAULT_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const DEFAULT_ATTRIBUTION = "© OpenStreetMap contributors";
export const BUILTIN_TILE_HOSTS = Object.freeze(["tile.openstreetmap.org"]);
export const PUBLIC_MIN_INTERVAL_MS = 1000;

// Directions, public transport, reviews and street-level photos (see lib/directions/ and lib/place/).
export const DEFAULT_ROUTING_URL = "https://routing.openstreetmap.de/routed-{profile}";
export const PUBLIC_ROUTING_HOST = "routing.openstreetmap.de";
export const DEFAULT_TRANSIT_URL = "https://api.transitous.org";
export const DEFAULT_REVIEWS_URL = "https://api.mangrove.reviews";
export const DEFAULT_PHOTOS_URL = "https://api.panoramax.xyz";
export const DEFAULT_OVERPASS_URL = "https://overpass-api.de/api/interpreter";
export const PUBLIC_OVERPASS_HOST = "overpass-api.de";

const DEFAULTS = Object.freeze({
  geocoder: "nominatim",
  geocoderUrl: "",
  geocoderIntervalMs: PUBLIC_MIN_INTERVAL_MS,
  hideEmptyTab: true,
  tileUrl: DEFAULT_TILE_URL,
  tileHosts: "",
  tileKey: "",
  tileAttribution: DEFAULT_ATTRIBUTION,
  tileMaxZoom: 19,
  tileBudget: 600,
  contact: "",
  routingUrl: DEFAULT_ROUTING_URL,
  transit: true,
  transitUrl: DEFAULT_TRANSIT_URL,
  reviews: true,
  reviewsUrl: DEFAULT_REVIEWS_URL,
  photos: true,
  photosUrl: DEFAULT_PHOTOS_URL,
  inview: true,
  overpassUrl: DEFAULT_OVERPASS_URL,
});

const CONTACT_PATTERN = /^[\w.@:/+\- ]{1,120}$/;

export const SETTINGS_SCHEMA = [
  {
    key: "geocoder",
    label: "Place search service",
    type: "select",
    options: ["nominatim", "photon"],
    optionLabels: ["Nominatim (opening hours, phone, website)", "Photon (names and addresses only)"],
    default: DEFAULTS.geocoder,
    description:
      "Searches run on this server, never in the visitor's browser, and are cached for 12 hours. The public Nominatim and Photon servers are run by volunteers: their policies allow light, user-triggered use (at most one request per second, which this plugin enforces), with OpenStreetMap attribution. See https://operations.osmfoundation.org/policies/nominatim/ before enabling this on a busy instance, and run your own server for heavy use.",
  },
  {
    key: "geocoderUrl",
    label: "Place search server",
    type: "url",
    placeholder: "https://nominatim.openstreetmap.org",
    default: DEFAULTS.geocoderUrl,
    description: "Base URL of your own Nominatim or Photon instance. Leave empty to use the public server of the service chosen above.",
  },
  {
    key: "geocoderIntervalMs",
    label: "Delay between place searches (ms)",
    type: "number",
    min: "0",
    max: "10000",
    default: String(DEFAULTS.geocoderIntervalMs),
    advanced: true,
    description: "Minimum delay between two requests to the place search server. Never below 1000 for the public servers.",
  },
  {
    key: "hideEmptyTab",
    label: "Show the Maps tab only when it finds something",
    type: "toggle",
    default: String(DEFAULTS.hideEmptyTab),
    description:
      "On the other tabs, the Maps tab only appears when the search finds a place. To know, this server looks every search up with the place search service as it starts (cached for 12 hours, within the same one-request-per-second limit). Turn this off to always show the tab and only ask the place search service from the Maps tab and the map card.",
  },
  {
    key: "tileUrl",
    label: "Map tile URL",
    type: "text",
    placeholder: DEFAULT_TILE_URL,
    default: DEFAULTS.tileUrl,
    description:
      "Template with {z}, {x} and {y} (and {key} for an API key). Visitors never contact the tile server: this server downloads each tile, keeps it for at least 7 days and serves it from your own domain. The default is the OpenStreetMap Foundation server, whose tile policy (https://operations.osmfoundation.org/policies/tiles/) accepts a caching proxy like this one for light use with attribution. Heavy use needs your own tile server or a provider that allows it.",
  },
  {
    key: "tileHosts",
    label: "Allowed tile hosts",
    type: "text",
    placeholder: "tiles.example.org, *.tile.example.net",
    default: DEFAULTS.tileHosts,
    advanced: true,
    description: "Comma-separated hosts the tile URL may point to, besides tile.openstreetmap.org. A tile URL on any other host is refused.",
  },
  {
    key: "tileKey",
    label: "Tile API key",
    type: "password",
    secret: true,
    default: DEFAULTS.tileKey,
    advanced: true,
    description: "Replaces {key} in the tile URL. It stays on this server.",
  },
  {
    key: "tileAttribution",
    label: "Tile attribution",
    type: "text",
    default: DEFAULTS.tileAttribution,
    advanced: true,
    description: "Shown on the map, as the tile server's licence requires.",
  },
  {
    key: "tileMaxZoom",
    label: "Highest zoom level",
    type: "number",
    min: "1",
    max: "20",
    default: String(DEFAULTS.tileMaxZoom),
    advanced: true,
  },
  {
    key: "tileBudget",
    label: "Tile downloads per minute",
    type: "number",
    min: "1",
    max: "6000",
    default: String(DEFAULTS.tileBudget),
    advanced: true,
    description:
      "Cap on new tiles fetched from the tile server, for the whole instance, refilled continuously. Cached tiles do not count. A full-screen map needs 30 to 80 tiles per view, so the default (600) covers a few people browsing at once; lower it only to protect a tile server with a strict quota.",
  },
  {
    key: "routingUrl",
    label: "Directions server (OSRM)",
    type: "text",
    placeholder: DEFAULT_ROUTING_URL,
    default: DEFAULTS.routingUrl,
    description:
      "Driving, cycling and walking directions are computed by an OSRM server, called from this server only. {profile} becomes car, bike or foot. The default is the FOSSGIS server behind openstreetmap.org's directions: its policy (https://routing.openstreetmap.de/about.html) allows light use, at most one request per second (enforced here), with attribution and no scraping. Run your own OSRM for heavy use.",
  },
  {
    key: "transit",
    label: "Public transport directions",
    type: "toggle",
    default: String(DEFAULTS.transit),
    description:
      "Journeys by bus, tram, metro and train from Transitous (https://transitous.org/api/), a community service for open-source, non-commercial projects with light use: above about 720 journeys a day they ask to be contacted, so this plugin stops asking for the day past that. Turn this off for commercial use, or point the server below to your own MOTIS instance.",
  },
  {
    key: "transitUrl",
    label: "Public transport server (MOTIS)",
    type: "url",
    placeholder: DEFAULT_TRANSIT_URL,
    default: DEFAULTS.transitUrl,
    advanced: true,
    description: "Base URL of a MOTIS 2 server. Leave empty for Transitous.",
  },
  {
    key: "reviews",
    label: "Reviews",
    type: "toggle",
    default: String(DEFAULTS.reviews),
    description:
      "Reviews from Mangrove (https://mangrove.reviews/), an open database of reviews (CC BY 4.0) linked to OpenStreetMap places. Visitors can also write one: it is signed in their browser with a key that stays on their device, and published openly.",
  },
  {
    key: "reviewsUrl",
    label: "Reviews server",
    type: "url",
    placeholder: DEFAULT_REVIEWS_URL,
    default: DEFAULTS.reviewsUrl,
    advanced: true,
    description: "Base URL of the Mangrove API. Leave empty for the public one.",
  },
  {
    key: "photos",
    label: "Street-level photos",
    type: "toggle",
    default: String(DEFAULTS.photos),
    description:
      "Street-level pictures around a place from Panoramax (https://panoramax.fr/), the open alternative to Street View, next to the place's own photos from Wikimedia Commons. Pictures are fetched by this server and served from your domain.",
  },
  {
    key: "photosUrl",
    label: "Street-level photos server",
    type: "url",
    placeholder: DEFAULT_PHOTOS_URL,
    default: DEFAULTS.photosUrl,
    advanced: true,
    description: "Base URL of a Panoramax instance. Leave empty for the federated public one.",
  },
  {
    key: "inview",
    label: "Matching places around the map",
    type: "toggle",
    default: String(DEFAULTS.inview),
    description:
      "When a search is for a kind of place (restaurants, bakeries, pharmacies…), the map also shows the other places of that kind in view, and updates them as you move. They come from the Overpass API, asked by this server only after the map stops moving, by small areas cached for a day. The public server (https://overpass-api.de/) asks for light use: about 10,000 requests a day at most, which this plugin keeps well under. Run your own Overpass for a busy instance.",
  },
  {
    key: "overpassUrl",
    label: "Overpass server",
    type: "url",
    placeholder: DEFAULT_OVERPASS_URL,
    default: DEFAULTS.overpassUrl,
    advanced: true,
    description: "Interpreter URL of an Overpass API server. Leave empty for the public one.",
  },
  {
    key: "contact",
    label: "Contact for the User-Agent",
    type: "text",
    placeholder: "https://search.example.org",
    default: DEFAULTS.contact,
    advanced: true,
    description: "Optional URL or e-mail added to the User-Agent sent to the map services, so their operators can reach you instead of blocking you.",
  },
];

export const config = { ...DEFAULTS };

const _str = (v, fallback) => (typeof v === "string" ? v.trim() : fallback);

const _int = (v, fallback, min, max) => {
  const n = Number.parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const _baseUrl = (raw) => {
  try {
    const url = new URL(raw);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) return "";
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return "";
  }
};

const _bool = (v, fallback) => (v === true || v === "true" ? true : v === false || v === "false" ? false : fallback);

// An http(s) URL, optionally with {profile}; anything else falls back to the FOSSGIS server.
const _routingUrl = (raw) => {
  if (!raw) return DEFAULT_ROUTING_URL;
  const probe = _baseUrl(raw.replace("{profile}", "car"));
  return probe ? raw.replace(/\/+$/, "") : DEFAULT_ROUTING_URL;
};

export function configure(settings = {}) {
  const geocoder = GEOCODERS[settings.geocoder] ? settings.geocoder : DEFAULTS.geocoder;
  const contact = _str(settings.contact, "");
  Object.assign(config, {
    geocoder,
    geocoderUrl: _baseUrl(_str(settings.geocoderUrl, "")),
    geocoderIntervalMs: _int(settings.geocoderIntervalMs, DEFAULTS.geocoderIntervalMs, 0, 10000),
    hideEmptyTab: _bool(settings.hideEmptyTab, DEFAULTS.hideEmptyTab),
    tileUrl: _str(settings.tileUrl, "") || DEFAULT_TILE_URL,
    tileHosts: _str(settings.tileHosts, ""),
    tileKey: _str(settings.tileKey, ""),
    tileAttribution: _str(settings.tileAttribution, "") || DEFAULT_ATTRIBUTION,
    tileMaxZoom: _int(settings.tileMaxZoom, DEFAULTS.tileMaxZoom, 1, 20),
    tileBudget: _int(settings.tileBudget, DEFAULTS.tileBudget, 1, 6000),
    contact: CONTACT_PATTERN.test(contact) ? contact : "",
    routingUrl: _routingUrl(_str(settings.routingUrl, "")),
    transit: _bool(settings.transit, DEFAULTS.transit),
    transitUrl: _baseUrl(_str(settings.transitUrl, "")) || DEFAULT_TRANSIT_URL,
    reviews: _bool(settings.reviews, DEFAULTS.reviews),
    reviewsUrl: _baseUrl(_str(settings.reviewsUrl, "")) || DEFAULT_REVIEWS_URL,
    photos: _bool(settings.photos, DEFAULTS.photos),
    photosUrl: _baseUrl(_str(settings.photosUrl, "")) || DEFAULT_PHOTOS_URL,
    inview: _bool(settings.inview, DEFAULTS.inview),
    overpassUrl: _baseUrl(_str(settings.overpassUrl, "")) || DEFAULT_OVERPASS_URL,
  });
}

export const resetConfig = () => configure({});

export const userAgent = () => `Trankil-degoog/${VERSION} (+${PROJECT_URL}${config.contact ? `; ${config.contact}` : ""})`;

export const geocoderBase = () => config.geocoderUrl || GEOCODERS[config.geocoder].url;

export const geocoderInterval = () => {
  const host = new URL(geocoderBase()).hostname;
  const isPublic = Object.values(GEOCODERS).some((g) => g.publicHost === host);
  return isPublic ? Math.max(PUBLIC_MIN_INTERVAL_MS, config.geocoderIntervalMs) : config.geocoderIntervalMs;
};

export const tileHostList = () => [
  ...BUILTIN_TILE_HOSTS,
  ...config.tileHosts
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter((h) => /^(\*\.)?[a-z0-9.-]+$/.test(h)),
];
