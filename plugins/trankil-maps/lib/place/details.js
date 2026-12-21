import { safeUrl } from "../../_kit/kit.js";
import { parseHours } from "../hours.js";
import { placeIcon } from "../icons.js";
import { NS, OSM, categoryLabel, placeStatus } from "../render.js";
import { localClock, timeZoneFor } from "../tz.js";
import { cuisines, label, placeFacts, placePayment } from "./facts.js";

const DAY_MIN = 1440;
const OSM_REF = /^(node|way|relation)\/([1-9]\d{0,14})$/;
const HANDLE = /^@?([A-Za-z0-9._-]{1,64})$/;
const EMAIL = /^[^\s@<>"]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;
const PHONE = /^\+?[\d\s().\-/]{6,24}$/;

const SOCIALS = [
  { name: "Instagram", tags: ["contact:instagram", "instagram"], hosts: ["instagram.com"], handle: (h) => `https://www.instagram.com/${h}/` },
  { name: "Facebook", tags: ["contact:facebook", "facebook"], hosts: ["facebook.com", "fb.com"], handle: (h) => `https://www.facebook.com/${h}` },
  { name: "X", tags: ["contact:twitter", "contact:x", "twitter"], hosts: ["twitter.com", "x.com"], handle: (h) => `https://x.com/${h}` },
  { name: "YouTube", tags: ["contact:youtube"], hosts: ["youtube.com", "youtu.be"], handle: (h) => `https://www.youtube.com/@${h}` },
  { name: "TikTok", tags: ["contact:tiktok"], hosts: ["tiktok.com"], handle: (h) => `https://www.tiktok.com/@${h}` },
  { name: "Mastodon", tags: ["contact:mastodon"], hosts: null, handle: null },
  { name: "Bluesky", tags: ["contact:bluesky"], hosts: ["bsky.app"], handle: (h) => (h.includes(".") ? `https://bsky.app/profile/${h}` : "") },
  { name: "LinkedIn", tags: ["contact:linkedin"], hosts: ["linkedin.com"], handle: null },
  { name: "Pinterest", tags: ["contact:pinterest"], hosts: ["pinterest.com", "pinterest.fr"], handle: (h) => `https://www.pinterest.com/${h}/` },
  { name: "Tripadvisor", tags: ["contact:tripadvisor"], hosts: ["tripadvisor.com", "tripadvisor.fr", "tripadvisor.co.uk"], handle: null },
  { name: "Telegram", tags: ["contact:telegram"], hosts: ["t.me", "telegram.me"], handle: (h) => `https://t.me/${h}` },
  { name: "WhatsApp", tags: ["contact:whatsapp"], hosts: ["wa.me", "whatsapp.com"], handle: null, phone: true },
];

const _first = (raw) => String(raw ?? "").split(";")[0].trim();

const _pick = (tags, keys) => keys.map((k) => _first(tags[k])).find(Boolean) || "";

const _hostOk = (url, hosts) => {
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.|mobile\.)/, "");
  return hosts.some((h) => host === h || host.endsWith(`.${h}`));
};

const _social = (spec, raw) => {
  if (!raw) return "";
  const url = safeUrl(raw);
  if (url) {
    if (spec.name === "Mastodon") return url.startsWith("https://") ? url : "";
    return _hostOk(new URL(url), spec.hosts) ? url : "";
  }
  if (spec.name === "Mastodon") {
    const m = raw.match(/^@?([A-Za-z0-9_]{1,30})@([a-z0-9.-]+\.[a-z]{2,24})$/i);
    return m ? `https://${m[2].toLowerCase()}/@${m[1]}` : "";
  }
  if (spec.phone) {
    const digits = raw.replace(/[^\d]/g, "");
    return /^\d{6,15}$/.test(digits) ? `https://wa.me/${digits}` : "";
  }
  const h = raw.match(HANDLE);
  return h && spec.handle ? spec.handle(h[1]) : "";
};

export const placeSocials = (tags = {}) =>
  SOCIALS.map((spec) => ({ name: spec.name, href: _social(spec, _pick(tags, spec.tags)) })).filter((s) => s.href);

const _website = (raw) => {
  const first = _first(raw);
  if (/^https?:\/\//i.test(first)) return safeUrl(first);
  return /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(first) ? safeUrl(`https://${first}`) : "";
};

const _phone = (raw) => {
  const first = _first(raw);
  const digits = first.replace(/\D/g, "");
  return PHONE.test(first) && digits.length >= 6 && digits.length <= 15 ? first.replace(/\s+/g, " ") : "";
};

const _email = (raw) => {
  const first = _first(raw);
  return EMAIL.test(first) ? first : "";
};

const _fmtTime = (minute, locale) =>
  new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(
    Date.UTC(2024, 0, 1, Math.floor(minute / 60), minute % 60),
  );

const _dayName = (day, locale) => new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(Date.UTC(2024, 0, 1 + day));

const _ranges = (spans, t, locale) =>
  spans.map(([s, e]) =>
    s === 0 && e >= DAY_MIN ? label(t, locale, "place.hours.allDay", "24/7") : `${_fmtTime(s, locale)}–${_fmtTime(e % DAY_MIN, locale)}`,
  );

const _rawTr = (t) => (key, vars, locale) => (typeof t === "function" ? String(t(`${NS}.${key}`, vars, locale)) : key);

export const placeHours = (place, { t, locale, now }) => {
  const raw = String(place.hours || place.tags?.opening_hours || "").trim();
  if (!raw) return null;
  const schedule = parseHours(raw);
  const status = placeStatus(_rawTr(t), locale, { ...place, hours: raw }, now);
  if (!schedule) return { raw, status, week: null };
  const today = localClock(timeZoneFor(place.cc, place.lat, place.lon), now).day;
  const week = Array.from({ length: 7 }, (_, d) => ({
    day: _dayName(d, locale),
    today: d === today,
    ranges: schedule.always ? [label(t, locale, "place.hours.allDay", "24/7")] : _ranges(schedule.week[d], t, locale),
  }));
  return { raw, status, week };
};

const _localized = (tags, key, lang) => _first(tags[`${key}:${lang}`]) || _first(tags[key]);

export const osmLinks = (osm) => {
  const m = String(osm || "").match(OSM_REF);
  return m ? { edit: `${OSM}/edit?${m[1]}=${m[2]}`, osmUrl: `${OSM}/${m[1]}/${m[2]}` } : { edit: "", osmUrl: "" };
};

// The place page's main block, from a place lookupOsm normalised (its raw OSM tags in place.tags).
export const buildPlace = (place, { t, locale, now = Date.now() }) => {
  const tags = place.tags && typeof place.tags === "object" ? place.tags : {};
  const lang = String(locale || "en").slice(0, 2).toLowerCase();
  const osm = place.osm || `${place.osmType}/${place.osmId}`;
  const menu = _website(tags["website:menu"]);
  return {
    osm,
    name: String(place.name || ""),
    kind: categoryLabel(t, locale, place),
    ...(place.icon ? { icon: place.icon, group: place.group } : placeIcon({ cat: place.cat, type: place.type, tags })),
    at: [Number(place.lat), Number(place.lon)],
    address: {
      line: String(place.addr || ""),
      city: String(place.city || ""),
      postcode: String(place.postcode || place.address?.postcode || tags["addr:postcode"] || ""),
    },
    phone: _phone(place.phone || _pick(tags, ["phone", "contact:phone", "contact:mobile", "mobile"])),
    website: _website(place.website || _pick(tags, ["website", "contact:website", "url"])),
    ...(menu ? { menu } : {}),
    email: _email(_pick(tags, ["email", "contact:email"])),
    socials: placeSocials(tags),
    hours: placeHours(place, { t, locale, now }),
    facts: placeFacts(t, locale, tags),
    cuisine: cuisines(t, locale, place.cuisine || tags.cuisine),
    payment: placePayment(t, locale, tags),
    description: _localized(tags, "description", lang) || String(place.note || "").trim(),
    wikipedia: null,
    brand: _localized(tags, "brand", lang),
    operator: _first(tags.operator),
    ...osmLinks(osm),
  };
};
