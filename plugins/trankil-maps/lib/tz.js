const ZONES = {
  ad: "Europe/Andorra", ae: "Asia/Dubai", al: "Europe/Tirane", am: "Asia/Yerevan", at: "Europe/Vienna",
  az: "Asia/Baku", ba: "Europe/Sarajevo", bd: "Asia/Dhaka", be: "Europe/Brussels", bg: "Europe/Sofia",
  bh: "Asia/Bahrain", bo: "America/La_Paz", by: "Europe/Minsk", ch: "Europe/Zurich", ci: "Africa/Abidjan",
  cm: "Africa/Douala", cn: "Asia/Shanghai", co: "America/Bogota", cr: "America/Costa_Rica", cu: "America/Havana",
  cy: "Asia/Nicosia", cz: "Europe/Prague", de: "Europe/Berlin", dk: "Europe/Copenhagen", do: "America/Santo_Domingo",
  dz: "Africa/Algiers", ec: "America/Guayaquil", ee: "Europe/Tallinn", eg: "Africa/Cairo", et: "Africa/Addis_Ababa",
  fi: "Europe/Helsinki", gb: "Europe/London", ge: "Asia/Tbilisi", gh: "Africa/Accra", gr: "Europe/Athens",
  gt: "America/Guatemala", hk: "Asia/Hong_Kong", hr: "Europe/Zagreb", hu: "Europe/Budapest", ie: "Europe/Dublin",
  il: "Asia/Jerusalem", in: "Asia/Kolkata", iq: "Asia/Baghdad", ir: "Asia/Tehran", is: "Atlantic/Reykjavik",
  it: "Europe/Rome", jo: "Asia/Amman", jp: "Asia/Tokyo", ke: "Africa/Nairobi", kh: "Asia/Phnom_Penh",
  kr: "Asia/Seoul", kw: "Asia/Kuwait", kz: "Asia/Almaty", la: "Asia/Vientiane", lb: "Asia/Beirut",
  li: "Europe/Vaduz", lk: "Asia/Colombo", lt: "Europe/Vilnius", lu: "Europe/Luxembourg", lv: "Europe/Riga",
  ma: "Africa/Casablanca", mc: "Europe/Monaco", md: "Europe/Chisinau", me: "Europe/Podgorica", mk: "Europe/Skopje",
  mn: "Asia/Ulaanbaatar", mt: "Europe/Malta", mu: "Indian/Mauritius", my: "Asia/Kuala_Lumpur", ng: "Africa/Lagos",
  nl: "Europe/Amsterdam", no: "Europe/Oslo", np: "Asia/Kathmandu", nz: "Pacific/Auckland", om: "Asia/Muscat",
  pa: "America/Panama", pe: "America/Lima", ph: "Asia/Manila", pk: "Asia/Karachi", pl: "Europe/Warsaw",
  pr: "America/Puerto_Rico", py: "America/Asuncion", qa: "Asia/Qatar", ro: "Europe/Bucharest", rs: "Europe/Belgrade",
  sa: "Asia/Riyadh", se: "Europe/Stockholm", sg: "Asia/Singapore", si: "Europe/Ljubljana", sk: "Europe/Bratislava",
  sm: "Europe/San_Marino", sn: "Africa/Dakar", th: "Asia/Bangkok", tn: "Africa/Tunis", tr: "Europe/Istanbul",
  tw: "Asia/Taipei", tz: "Africa/Dar_es_Salaam", ua: "Europe/Kyiv", uy: "America/Montevideo", uz: "Asia/Tashkent",
  va: "Europe/Vatican", ve: "America/Caracas", vn: "Asia/Ho_Chi_Minh", za: "Africa/Johannesburg",
};

const _band = (value, bands, last) => (bands.find(([limit]) => value < limit) || [null, last])[1];

const REGIONAL = {
  fr: (lat, lon) => (lat > 41 && lat < 51.5 && lon > -5.5 && lon < 10 ? "Europe/Paris" : null),
  es: (lat, lon) => (lon < -12 ? "Atlantic/Canary" : "Europe/Madrid"),
  pt: (lat, lon) => (lon < -20 ? "Atlantic/Azores" : lat < 34 ? "Atlantic/Madeira" : "Europe/Lisbon"),
  us: (lat, lon) => {
    if (lon < -154 && lat < 30) return "Pacific/Honolulu";
    if (lat > 51 && lon < -129) return "America/Anchorage";
    if (lat < 37 && lon > -114.8 && lon < -109) return "America/Phoenix";
    return _band(lon, [[-114.5, "America/Los_Angeles"], [-102, "America/Denver"], [-85.5, "America/Chicago"]], "America/New_York");
  },
  ca: (lat, lon) =>
    _band(lon, [[-120, "America/Vancouver"], [-102, "America/Edmonton"], [-90, "America/Winnipeg"], [-67, "America/Toronto"], [-59, "America/Halifax"]], "America/St_Johns"),
  mx: (lat, lon) => _band(lon, [[-114.5, "America/Tijuana"], [-106, "America/Mazatlan"], [-88, "America/Mexico_City"]], "America/Cancun"),
  br: (lat, lon) => _band(lon, [[-66, "America/Rio_Branco"], [-52, "America/Manaus"]], "America/Sao_Paulo"),
  ar: () => "America/Argentina/Buenos_Aires",
  cl: (lat, lon) => (lon < -100 ? "Pacific/Easter" : "America/Santiago"),
  au: (lat, lon) => {
    if (lon < 129) return "Australia/Perth";
    if (lon < 141) return lat > -26 ? "Australia/Darwin" : "Australia/Adelaide";
    return lat > -29 ? "Australia/Brisbane" : "Australia/Sydney";
  },
  id: (lat, lon) => _band(lon, [[115, "Asia/Jakarta"], [125, "Asia/Makassar"]], "Asia/Jayapura"),
  ru: (lat, lon) =>
    _band(
      lon,
      [[23, "Europe/Kaliningrad"], [45, "Europe/Moscow"], [55, "Europe/Samara"], [68, "Asia/Yekaterinburg"], [80, "Asia/Omsk"], [98, "Asia/Novosibirsk"], [115, "Asia/Irkutsk"], [130, "Asia/Yakutsk"], [145, "Asia/Vladivostok"], [160, "Asia/Magadan"]],
      "Asia/Kamchatka",
    ),
};

const _valid = (zone) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

const _fromLongitude = (lon) => {
  const hours = Math.max(-12, Math.min(14, Math.round(lon / 15)));
  return hours === 0 ? "Etc/GMT" : `Etc/GMT${hours > 0 ? "-" : "+"}${Math.abs(hours)}`;
};

export const timeZoneFor = (countryCode, lat, lon) => {
  const cc = String(countryCode || "").toLowerCase();
  const zone = REGIONAL[cc]?.(lat, lon) || ZONES[cc] || _fromLongitude(lon);
  return _valid(zone) ? zone : "UTC";
};

const WEEKDAYS = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

export const localClock = (zone, now = Date.now()) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return { day: WEEKDAYS[parts.weekday] ?? 0, minute: (Number(parts.hour) % 24) * 60 + Number(parts.minute) };
};
