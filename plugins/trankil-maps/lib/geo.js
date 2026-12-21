export const TILE_SIZE = 256;
export const MIN_ZOOM = 2;
export const POINT_ZOOM = 16;
export const FIT_MAX_ZOOM = 17;
export const CLUSTER_KM = 50;

const MAX_LAT = 85.05112878;
const EARTH_RADIUS_M = 6371008.8;
const EQUATOR_M_PER_PX = 156543.03392;
const RAD = Math.PI / 180;
const NICE_STEPS = [1, 2, 5];

const _clampLat = (lat) => Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));

export const worldSize = (z) => TILE_SIZE * 2 ** z;

export const project = (lat, lon, z) => {
  const s = Math.sin(_clampLat(lat) * RAD);
  const size = worldSize(z);
  return {
    x: ((lon + 180) / 360) * size,
    y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size,
  };
};

export const unproject = (x, y, z) => {
  const size = worldSize(z);
  const n = Math.PI - (2 * Math.PI * y) / size;
  return { lat: Math.atan(Math.sinh(n)) / RAD, lon: (x / size) * 360 - 180 };
};

export const distanceM = (a, b) => {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
};

export const isLatLon = (lat, lon) =>
  Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

export const boundsOf = (points) => {
  const pts = points.filter((p) => p && isLatLon(p.lat, p.lon));
  if (!pts.length) return null;
  return {
    south: Math.min(...pts.map((p) => p.lat)),
    west: Math.min(...pts.map((p) => p.lon)),
    north: Math.max(...pts.map((p) => p.lat)),
    east: Math.max(...pts.map((p) => p.lon)),
  };
};

export const boxAround = ({ lat, lon }, radiusM) => {
  const dLat = radiusM / 111320;
  const dLon = radiusM / (111320 * Math.max(0.05, Math.cos(lat * RAD)));
  return {
    south: Math.max(-90, lat - dLat),
    west: Math.max(-180, lon - dLon),
    north: Math.min(90, lat + dLat),
    east: Math.min(180, lon + dLon),
  };
};

export const fitView = (bounds, { width = 1200, height = 600, offsetLeft = 424, pad = 56, maxZoom = FIT_MAX_ZOOM } = {}) => {
  if (!bounds) return null;
  const availW = Math.max(120, width - offsetLeft - pad * 2);
  const availH = Math.max(120, height - pad * 2);
  const single = bounds.south === bounds.north && bounds.west === bounds.east;
  let zoom = single ? Math.min(POINT_ZOOM, maxZoom) : MIN_ZOOM;
  if (!single) {
    for (let z = maxZoom; z >= MIN_ZOOM; z--) {
      const a = project(bounds.north, bounds.west, z);
      const b = project(bounds.south, bounds.east, z);
      if (b.x - a.x <= availW && b.y - a.y <= availH) {
        zoom = z;
        break;
      }
    }
  }
  const a = project(bounds.north, bounds.west, zoom);
  const b = project(bounds.south, bounds.east, zoom);
  const center = unproject((a.x + b.x) / 2 - offsetLeft / 2, (a.y + b.y) / 2, zoom);
  return { lat: center.lat, lon: center.lon, zoom };
};

export const metersPerPixel = (lat, z) => (EQUATOR_M_PER_PX * Math.cos(_clampLat(lat) * RAD)) / 2 ** z;

export const scaleBar = (lat, z, targetPx = 90) => {
  const raw = metersPerPixel(lat, z) * targetPx;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [...NICE_STEPS, 10].map((s) => s * magnitude).filter((m) => m <= raw).pop() || magnitude;
  return { meters: step, px: Math.round(step / metersPerPixel(lat, z)) };
};

export const tilesFor = (view, { width = 1200, height = 600 } = {}) => {
  const c = project(view.lat, view.lon, view.zoom);
  const n = 2 ** view.zoom;
  const x0 = Math.floor((c.x - width / 2) / TILE_SIZE);
  const x1 = Math.floor((c.x + width / 2 - 1) / TILE_SIZE);
  const y0 = Math.max(0, Math.floor((c.y - height / 2) / TILE_SIZE));
  const y1 = Math.min(n - 1, Math.floor((c.y + height / 2 - 1) / TILE_SIZE));
  const tiles = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      tiles.push({ z: view.zoom, x: ((x % n) + n) % n, y, dx: Math.round(x * TILE_SIZE - c.x), dy: Math.round(y * TILE_SIZE - c.y) });
    }
  }
  return tiles;
};

export const offsetOf = (view, lat, lon) => {
  const c = project(view.lat, view.lon, view.zoom);
  const p = project(lat, lon, view.zoom);
  const size = worldSize(view.zoom);
  const dx = [p.x - size, p.x, p.x + size].reduce((best, x) => (Math.abs(x - c.x) < Math.abs(best - c.x) ? x : best)) - c.x;
  return { dx: Math.round(dx), dy: Math.round(p.y - c.y) };
};
