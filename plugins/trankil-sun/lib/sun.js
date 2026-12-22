const RAD = Math.PI / 180;
const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const J1970 = 2440587.5;
const J2000 = 2451545;
const PASSES = 3;

export const HORIZON = -0.833;
export const GOLDEN = 6;

const _century = (ms) => (ms / DAY_MS + J1970 - J2000) / 36525;

const _position = (ms) => {
  const t = _century(ms);
  const l0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360;
  const m = RAD * (357.52911 + t * (35999.05029 - 0.0001537 * t));
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const center = Math.sin(m) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(2 * m) * (0.019993 - 0.000101 * t) + Math.sin(3 * m) * 0.000289;
  const omega = RAD * (125.04 - 1934.136 * t);
  const lambda = RAD * (l0 + center - 0.00569 - 0.00478 * Math.sin(omega));
  const mean = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const eps = RAD * (mean + 0.00256 * Math.cos(omega));
  const y = Math.tan(eps / 2) ** 2;
  const l = RAD * l0;
  const eq = y * Math.sin(2 * l) - 2 * e * Math.sin(m) + 4 * e * y * Math.sin(m) * Math.cos(2 * l) - 0.5 * y * y * Math.sin(4 * l) - 1.25 * e * e * Math.sin(2 * m);
  return { dec: Math.asin(Math.sin(eps) * Math.sin(lambda)), eqMinutes: (4 * eq) / RAD };
};

const _cosHourAngle = (angle, lat, dec) => (Math.sin(RAD * angle) - Math.sin(RAD * lat) * Math.sin(dec)) / (Math.cos(RAD * lat) * Math.cos(dec));

export const altitude = (ms, lat, lon) => {
  const { dec, eqMinutes } = _position(ms);
  const minutes = (((ms % DAY_MS) + DAY_MS) % DAY_MS) / MINUTE_MS;
  const hourAngle = RAD * ((minutes + eqMinutes + 4 * lon) / 4 - 180);
  const phi = RAD * lat;
  return Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(hourAngle)) / RAD;
};

const _noon = (approx) => {
  let noon = approx;
  for (let i = 0; i < PASSES; i++) noon = approx - _position(noon).eqMinutes * MINUTE_MS;
  return noon;
};

const _event = (approx, noon, angle, lat, side) => {
  let at = noon;
  for (let i = 0; i < PASSES; i++) {
    const { dec, eqMinutes } = _position(at);
    const cosH = _cosHourAngle(angle, lat, dec);
    if (cosH < -1 || cosH > 1) return null;
    at = approx - eqMinutes * MINUTE_MS + side * 4 * (Math.acos(cosH) / RAD) * MINUTE_MS;
  }
  return at;
};

export const sunTimes = (ms, lat, lon, angles = [HORIZON, GOLDEN]) => {
  const noon = _noon(ms);
  const { dec } = _position(noon);
  const out = { noon, altitudeAtNoon: altitude(noon, lat, lon) };
  for (const angle of angles) {
    const cosH = _cosHourAngle(angle, lat, dec);
    const rise = cosH < -1 || cosH > 1 ? null : _event(ms, noon, angle, lat, -1);
    const set = rise === null ? null : _event(ms, noon, angle, lat, 1);
    if (rise === null || set === null) out[angle] = { rise: null, set: null, always: cosH < 0 ? "up" : "down" };
    else out[angle] = { rise, set, always: "" };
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
