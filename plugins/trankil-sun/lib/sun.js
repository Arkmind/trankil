const RAD = Math.PI / 180;
const DAY_MS = 24 * 60 * 60 * 1000;
const J1970 = 2440588;
const J2000 = 2451545;
const J0 = 0.0009;
const OBLIQUITY = RAD * 23.4397;
const PERIHELION = RAD * 102.9372;

export const HORIZON = -0.833;
export const GOLDEN = 6;

const _toDays = (ms) => ms / DAY_MS - 0.5 + J1970 - J2000;
const _fromJulian = (j) => (j + 0.5 - J1970) * DAY_MS;
const _meanAnomaly = (d) => RAD * (357.5291 + 0.98560028 * d);

const _eclipticLongitude = (m) => {
  const center = RAD * (1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 0.0003 * Math.sin(3 * m));
  return m + center + PERIHELION + Math.PI;
};

const _declination = (l) => Math.asin(Math.sin(OBLIQUITY) * Math.sin(l));
const _rightAscension = (l) => Math.atan2(Math.sin(l) * Math.cos(OBLIQUITY), Math.cos(l));

export const altitude = (ms, lat, lon) => {
  const d = _toDays(ms);
  const l = _eclipticLongitude(_meanAnomaly(d));
  const dec = _declination(l);
  const hourAngle = RAD * (280.16 + 360.9856235 * d) + RAD * lon - _rightAscension(l);
  const phi = RAD * lat;
  return Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(hourAngle)) / RAD;
};

export const sunTimes = (ms, lat, lon, angles = [HORIZON, GOLDEN]) => {
  const lw = RAD * -lon;
  const phi = RAD * lat;
  const n = Math.round(_toDays(ms) - J0 - lw / (2 * Math.PI));
  const ds = J0 + lw / (2 * Math.PI) + n;
  const m = _meanAnomaly(ds);
  const l = _eclipticLongitude(m);
  const dec = _declination(l);
  const transit = (approx) => J2000 + approx + 0.0053 * Math.sin(m) - 0.0069 * Math.sin(2 * l);
  const noon = transit(ds);
  const out = { noon: _fromJulian(noon), altitudeAtNoon: altitude(_fromJulian(noon), lat, lon) };
  for (const angle of angles) {
    const cosH = (Math.sin(RAD * angle) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
    if (cosH < -1 || cosH > 1) {
      out[angle] = { rise: null, set: null, always: cosH < -1 ? "up" : "down" };
      continue;
    }
    const set = transit(J0 + (Math.acos(cosH) + lw) / (2 * Math.PI) + n);
    out[angle] = { rise: _fromJulian(noon - (set - noon)), set: _fromJulian(set), always: "" };
  }
  return out;
};

export const localDate = (ms, tz) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(ms)
      .map((p) => [p.type, p.value]),
  );
  return { y: Number(parts.year), m: Number(parts.month), d: Number(parts.day) };
};

export const solarNoonOf = ({ y, m, d }, lon, offsetDays = 0) => Date.UTC(y, m - 1, d + offsetDays, 12) - (lon / 15) * 60 * 60 * 1000;

export const dayLength = (noonMs, lat, lon) => {
  const t = sunTimes(noonMs, lat, lon, [HORIZON])[HORIZON];
  if (t.always) return t.always === "up" ? DAY_MS : 0;
  return t.set - t.rise;
};
