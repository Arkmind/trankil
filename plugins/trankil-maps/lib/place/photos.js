import { config } from "../config.js";
import { distanceM } from "../geo.js";
import { env, getJson } from "./env.js";
import { allowedImage, proxied } from "./images.js";

const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
const MAX_COMMONS = 4;
const MAX_PANORAMAX = 6;
const PANORAMAX_RADIUS_M = 40;
const PANORAMAX_FOV = 60;
const THUMB_WIDTH = 500;
const RASTER = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };

const _text = (html, max = 120) =>
  String(html ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m, code) => ENTITIES[code])
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

const _fileName = (raw) => {
  let text = String(raw ?? "").trim();
  try {
    text = decodeURIComponent(text);
  } catch {
    return "";
  }
  text = text.replace(/^(File|Image|Fichier):/i, "").replace(/_/g, " ").replace(/\s+/g, " ").trim();
  if (!text || text.length > 240 || /[#<>[\]{}|\n\r]/.test(text) || !/\.[a-z0-9]{3,4}$/i.test(text)) return "";
  return text[0].toUpperCase() + text.slice(1);
};

const _fromImageTag = (value) => {
  const raw = String(value ?? "").trim();
  if (/^(File|Image):/i.test(raw)) return _fileName(raw);
  try {
    const url = new URL(raw);
    if (url.hostname === "commons.wikimedia.org" && url.pathname.startsWith("/wiki/")) return _fileName(url.pathname.slice(6));
    if (url.hostname === "upload.wikimedia.org" && url.pathname.startsWith("/wikipedia/commons/")) {
      const parts = url.pathname.split("/").filter(Boolean);
      return _fileName(parts[2] === "thumb" ? parts[5] : parts[4]);
    }
  } catch {}
  return "";
};

// The place's own pictures on Commons: the image and wikimedia_commons tags, then Wikidata's P18.
export const commonsFiles = (tags = {}, wdImages = []) => {
  const names = [
    ...String(tags.image || "").split(";").map(_fromImageTag),
    ...String(tags.wikimedia_commons || "")
      .split(";")
      .filter((v) => /^\s*File:/i.test(v))
      .map(_fileName),
    ...wdImages.map(_fileName),
  ].filter(Boolean);
  return [...new Set(names)].slice(0, MAX_COMMONS);
};

const _isoDate = (raw) => {
  const m = _text(raw, 60).match(/^(\d{4})(?:[-:](\d{2})(?:[-:](\d{2}))?)?/);
  return m ? [m[1], m[2], m[3]].filter(Boolean).join("-") : "";
};

const _commonsPhoto = (info) => {
  const meta = info.extmetadata || {};
  const thumb = allowedImage(info.thumburl, "commons");
  if (!thumb) return null;
  const big = info.responsiveUrls?.["2"] || info.responsiveUrls?.["1.5"] || "";
  const full = allowedImage(big, "commons") || (RASTER.has(info.mime) ? allowedImage(info.url, "commons") : "") || thumb;
  const page = String(info.descriptionurl || "");
  return {
    thumb,
    full,
    source: "commons",
    author: _text(meta.Artist?.value),
    license: _text(meta.LicenseShortName?.value, 60),
    credit: page.startsWith("https://commons.wikimedia.org/wiki/") ? page : "",
    date: _isoDate(meta.DateTimeOriginal?.value),
  };
};

const _commonsInfo = async (files) => {
  if (!files.length) return new Map();
  const params = new URLSearchParams({
    action: "query",
    titles: files.map((f) => `File:${f}`).join("|"),
    prop: "imageinfo",
    iiprop: "url|mime|extmetadata",
    iiurlwidth: String(THUMB_WIDTH),
    iiextmetadatafilter: "Artist|LicenseShortName|DateTimeOriginal",
    format: "json",
    formatversion: "2",
  });
  const data = await getJson("commons", `${COMMONS_API}?${params}`);
  const pages = Array.isArray(data?.query?.pages) ? data.query.pages : [];
  const renamed = new Map((Array.isArray(data?.query?.normalized) ? data.query.normalized : []).map((n) => [n?.from, n?.to]));
  const byTitle = new Map(pages.map((p) => [String(p?.title || ""), p]));
  const out = new Map();
  for (const f of files) {
    const info = byTitle.get(renamed.get(`File:${f}`) || `File:${f}`)?.imageinfo?.[0];
    const photo = info ? _commonsPhoto(info) : null;
    if (photo) out.set(f, photo);
  }
  return out;
};

const _commons = async (files) => [...(await _commonsInfo(files)).values()];

export const commonsPhotos = async (names) => {
  const files = [...new Set(names.map(_fileName).filter(Boolean))];
  const found = await _commonsInfo(files);
  const out = new Map();
  for (const name of names) {
    const photo = found.get(_fileName(name));
    const thumb = photo ? proxied(photo.thumb, "commons") : "";
    if (thumb) out.set(name, { thumb, author: photo.author, license: photo.license, credit: photo.credit });
  }
  return out;
};

const _license = (raw) => {
  const text = String(raw ?? "").trim();
  const cc = text.match(/^CC-(BY(?:-(?:SA|ND|NC))*)-(\d\.\d)$/i);
  if (cc) return `CC ${cc[1].toUpperCase()} ${cc[2]}`;
  if (/^etalab-2\.0$/i.test(text)) return "Etalab 2.0";
  if (/^CC0(-1\.0)?$/i.test(text)) return "CC0";
  return text.slice(0, 40);
};

const _panoramaxPhoto = (f, place) => {
  const thumb = allowedImage(f?.assets?.thumb?.href, "panoramax");
  if (!thumb) return null;
  const [lon, lat] = Array.isArray(f.geometry?.coordinates) ? f.geometry.coordinates.map(Number) : [];
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || distanceM({ lat, lon }, place) > PANORAMAX_RADIUS_M * 1.5) return null;
  const p = f.properties || {};
  const heading = Number(p["view:azimuth"]);
  const producer = (Array.isArray(f.providers) ? f.providers : []).find((x) => x?.roles?.includes?.("producer"))?.name || p["geovisio:producer"];
  return {
    thumb,
    full: allowedImage(f.assets?.sd?.href, "panoramax") || thumb,
    source: "panoramax",
    author: _text(producer, 80),
    license: _license(p.license),
    credit: UUID.test(String(f.id)) ? `${config.photosUrl}/#focus=pic&pic=${f.id}` : "",
    date: typeof p.datetime === "string" && !Number.isNaN(Date.parse(p.datetime)) ? new Date(p.datetime).toISOString() : "",
    heading: Number.isFinite(heading) ? Math.round(((heading % 360) + 360) % 360) : null,
    at: [lat, lon],
  };
};

// Street-level pictures within 40 m that look at the place (Panoramax keeps 360° ones too).
const _panoramax = async (place) => {
  const params = new URLSearchParams({
    place_position: `${place.lon.toFixed(7)},${place.lat.toFixed(7)}`,
    place_distance: `0-${PANORAMAX_RADIUS_M}`,
    place_fov_tolerance: String(PANORAMAX_FOV),
    limit: String(MAX_PANORAMAX),
  });
  const data = await getJson("panoramax", `${config.photosUrl}/api/search?${params}`, { timeoutMs: 8000 });
  return (Array.isArray(data?.features) ? data.features : [])
    .map((f) => _panoramaxPhoto(f, place))
    .filter(Boolean)
    .sort((a, b) => distanceM({ lat: a.at[0], lon: a.at[1] }, place) - distanceM({ lat: b.at[0], lon: b.at[1] }, place))
    .slice(0, MAX_PANORAMAX);
};

const _settled = async (job, what) => {
  try {
    return await job;
  } catch (err) {
    console.debug(`[trankil-maps] ${what}: ${err?.message || err}`);
    return null;
  }
};

// Upstream URLs, cached a day when every source answered; the same-origin URLs are signed on the way out.
export const placePhotos = async (place, tags, wdImages) => {
  const files = commonsFiles(tags, wdImages);
  const withStreet = config.photos;
  const key = `photos|${place.osm}|${withStreet ? config.photosUrl : "-"}|${files.join("|")}`;
  let list = await env.photos?.get(key);
  if (!Array.isArray(list)) {
    const [commons, street] = await Promise.all([
      _settled(_commons(files), "commons"),
      withStreet ? _settled(_panoramax(place), "panoramax") : [],
    ]);
    list = [...(commons || []), ...(street || [])];
    if (commons && street) await env.photos?.set(key, list);
  }
  return list.map(_signed).filter(Boolean);
};

const _signed = (photo) => {
  const thumb = proxied(photo.thumb, photo.source);
  const full = proxied(photo.full, photo.source);
  if (!thumb || !full) return null;
  const out = { ...photo, thumb, full };
  delete out.at;
  if (out.heading === undefined || out.heading === null) delete out.heading;
  return out;
};
