import { distanceM, isLatLon } from "../geo.js";

const RAD = Math.PI / 180;
const MAX_ENCODED = 2_000_000;
const OUT_DECIMALS = 1e5;

// Google's encoded polyline format, as OSRM (polyline6) and MOTIS (legGeometry, its own precision) send it: [[lat, lon], …].
export const decodePolyline = (encoded, precision = 6) => {
  const text = typeof encoded === "string" ? encoded : "";
  if (!text || text.length > MAX_ENCODED) return [];
  const factor = 10 ** (Number.isInteger(precision) && precision >= 1 && precision <= 7 ? precision : 6);
  const points = [];
  let i = 0;
  let lat = 0;
  let lon = 0;
  const next = () => {
    let shift = 0;
    let result = 0;
    let byte;
    do {
      if (i >= text.length) return null;
      byte = text.charCodeAt(i++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && shift < 35);
    return result & 1 ? ~(result >>> 1) : result >>> 1;
  };
  while (i < text.length) {
    const dLat = next();
    const dLon = next();
    if (dLat === null || dLon === null) break;
    lat += dLat;
    lon += dLon;
    const point = [lat / factor, lon / factor];
    if (!isLatLon(point[0], point[1])) return [];
    points.push(point);
  }
  return points;
};

const _segDist2 = (p, a, b, k) => {
  const ax = a[1] * k;
  const bx = b[1] * k;
  const px = p[1] * k;
  const dx = bx - ax;
  const dy = b[0] - a[0];
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (p[0] - a[0]) * dy) / len2)) : 0;
  const ex = px - (ax + t * dx);
  const ey = p[0] - (a[0] + t * dy);
  return ex * ex + ey * ey;
};

const _douglasPeucker = (points, tolerance, k) => {
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  const tol2 = tolerance * tolerance;
  while (stack.length) {
    const [first, last] = stack.pop();
    let max = 0;
    let index = 0;
    for (let i = first + 1; i < last; i++) {
      const d = _segDist2(points[i], points[first], points[last], k);
      if (d > max) {
        max = d;
        index = i;
      }
    }
    if (max > tol2) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
};

const _radial = (points, tolerance, k) => {
  const tol2 = tolerance * tolerance;
  const out = [points[0]];
  let last = points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const dx = (points[i][1] - last[1]) * k;
    const dy = points[i][0] - last[0];
    if (dx * dx + dy * dy > tol2) {
      out.push(points[i]);
      last = points[i];
    }
  }
  out.push(points[points.length - 1]);
  return out;
};

// Douglas-Peucker with a tolerance that grows until the line fits in maxPoints (degrees, longitude scaled by latitude).
export const simplify = (points, maxPoints = 1500) => {
  if (!Array.isArray(points) || points.length <= 2) return Array.isArray(points) ? points : [];
  const k = Math.cos((points[Math.floor(points.length / 2)][0] || 0) * RAD);
  let tolerance = 0.000005;
  let out = _douglasPeucker(points, tolerance, k);
  while (out.length > maxPoints && tolerance < 1) {
    tolerance *= 2;
    out = _douglasPeucker(_radial(points, tolerance, k), tolerance, k);
  }
  return out;
};

export const roundPoint = (p) => [Math.round(p[0] * OUT_DECIMALS) / OUT_DECIMALS, Math.round(p[1] * OUT_DECIMALS) / OUT_DECIMALS];

// [south, west, north, east]
export const bboxOf = (points) => {
  if (!points.length) return null;
  let [s, w] = points[0];
  let [n, e] = points[0];
  for (const [lat, lon] of points) {
    if (lat < s) s = lat;
    if (lat > n) n = lat;
    if (lon < w) w = lon;
    if (lon > e) e = lon;
  }
  return [s, w, n, e].map((v) => Math.round(v * OUT_DECIMALS) / OUT_DECIMALS);
};

export const lengthM = (points) => {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += distanceM({ lat: points[i - 1][0], lon: points[i - 1][1] }, { lat: points[i][0], lon: points[i][1] });
  }
  return total;
};
