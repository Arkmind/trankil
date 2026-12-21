import { fold } from "../_kit/kit.js";
import { boundsOf } from "./geo.js";
import { categoryOf } from "./inview/words.js";

export const AREA_CATS = new Set(["boundary", "place"]);
export const AREA_RANK = 26;
const SAME_OVERLAP = 0.6;
const MAX_SIGHTS_SPAN_DEG = 1.2;

const _box = (b) =>
  b && [b.south, b.west, b.north, b.east].every(Number.isFinite) && b.north > b.south && b.east > b.west ? b : null;

export const isArea = (p) => Boolean(p && AREA_CATS.has(p.cat) && Number(p.rank) < AREA_RANK && _box(p.bbox));

const _surface = (b) => (b.north - b.south) * (b.east - b.west);

const _overlap = (a, b) => {
  const h = Math.min(a.north, b.north) - Math.max(a.south, b.south);
  const w = Math.min(a.east, b.east) - Math.max(a.west, b.west);
  if (h <= 0 || w <= 0) return 0;
  const shared = h * w;
  return shared / (_surface(a) + _surface(b) - shared);
};

export const sameArea = (a, b) => isArea(a) && isArea(b) && fold(a.name) === fold(b.name) && _overlap(a.bbox, b.bbox) >= SAME_OVERLAP;

export const areaFocus = (parsed, places) => {
  if (!parsed || parsed.route || parsed.near || parsed.nearMe || categoryOf(parsed.what)) return null;
  const first = places?.[0];
  if (!isArea(first)) return null;
  return { place: first, places: [first, ...places.slice(1).filter((p) => !sameArea(first, p))] };
};

export const areaBounds = (place) => {
  const b = _box(place?.bbox);
  return b ? boundsOf([{ lat: b.south, lon: b.west }, { lat: b.north, lon: b.east }]) : null;
};

export const sightsSpan = (place) => {
  const b = _box(place?.bbox);
  return Boolean(b) && b.north - b.south <= MAX_SIGHTS_SPAN_DEG && b.east - b.west <= MAX_SIGHTS_SPAN_DEG;
};

const _crosses = (ring, lat, lon) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ay, ax] = ring[i];
    const [by, bx] = ring[j];
    if (ay > lat !== by > lat && lon < ((bx - ax) * (lat - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
};

export const insideArea = (area, lat, lon) => {
  const b = _box(area?.bbox);
  if (b && (lat < b.south || lat > b.north || lon < b.west || lon > b.east)) return false;
  const rings = Array.isArray(area?.outline) ? area.outline.filter((r) => Array.isArray(r) && r.length > 2) : [];
  return rings.length ? rings.some((ring) => _crosses(ring, lat, lon)) : Boolean(b);
};
