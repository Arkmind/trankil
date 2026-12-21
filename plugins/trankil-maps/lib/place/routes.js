import { json, safeLocale } from "../../_kit/kit.js";
import { isArea, sightsSpan } from "../area.js";
import { config } from "../config.js";
import { buildPlace } from "./details.js";
import { lookupOsm, outlineOf } from "./env.js";
import { servePhoto } from "./photo.js";
import { placePhotos } from "./photos.js";
import { PAGE, fetchReviews, knownSubject, rememberSubject, reviewPage, reviewSubject, reviewsBlock } from "./reviews.js";
import { MAX_BODY_BYTES, checkReview, findPlace, forwardReview } from "./submit.js";
import { sightsFor } from "./sights.js";
import { wikidata, wikidataId, wikipediaFor } from "./wikipedia.js";

export { initPlace } from "./env.js";
export { reviewSubject } from "./reviews.js";

const OSM_PARAM = /^(node|way|relation)\/([1-9]\d{0,14})$/;
const LANG_PARAM = /^[a-z]{2,3}([-_][A-Za-z0-9]{2,8})?$/i;
const LANGS = { fr: "fr-FR", en: "en-US" };
const MAX_OFFSET = 1000;
const ERRORS = { 400: "bad-request", 404: "not-found", 429: "busy", 502: "upstream" };

const _error = (error, status, reason) => json({ ok: false, error, ...(reason ? { reason } : {}) }, status);

const _fail = (err) => {
  const busy = err?.code === "busy" || /busy/i.test(String(err?.message));
  const status = [400, 404, 429, 502].includes(err?.status) ? err.status : busy ? 429 : 502;
  return _error(ERRORS[status], status);
};

const _osm = (params) => {
  const raw = String(params.get("osm") ?? "");
  return OSM_PARAM.test(raw) ? raw : null;
};

// fr or en, with an optional region for formatting ("fr-FR", "en-GB"); any other language answers in English.
const _locale = (params) => {
  const raw = params.get("lang");
  if (raw === null || raw === "") return { lang: "en", locale: LANGS.en };
  if (!LANG_PARAM.test(raw)) return null;
  const lang = raw.slice(0, 2).toLowerCase();
  if (!LANGS[lang]) return { lang: "en", locale: LANGS.en };
  const locale = safeLocale(raw.replace("_", "-"), LANGS[lang]);
  return { lang, locale: locale.toLowerCase().startsWith(`${lang}-`) ? locale : LANGS[lang] };
};

const _offset = (params) => {
  const raw = params.get("offset");
  if (raw === null || raw === "") return 0;
  return /^\d{1,4}$/.test(raw) && Number(raw) <= MAX_OFFSET ? Number(raw) : null;
};

const _settle = async (job, what) => {
  try {
    return { value: await job };
  } catch (err) {
    console.debug(`[trankil-maps] ${what}: ${err?.message || err}`);
    return { error: err?.status === 429 || err?.code === "busy" ? "busy" : "upstream" };
  }
};

const _lookup = async (osm, lang) => {
  const place = await lookupOsm(osm, lang);
  if (!place || !Number.isFinite(Number(place.lat)) || !Number.isFinite(Number(place.lon))) return null;
  return { ...place, osm: place.osm || osm, lat: Number(place.lat), lon: Number(place.lon) };
};

// Reviews are filed under the OSM name tag: when the lookup in the visitor's language did not keep it, ask again
// without a language (lookupOsm caches it).
const _canonical = async (place, lang) => {
  if (!lang || place.tags?.name || place.namedetails?.name) return place;
  return (await _lookup(place.osm, "")) || place;
};

const _reviews = async (shown, lang) => {
  if (!config.reviews) return null;
  const place = await _canonical(shown, lang);
  const subject = reviewSubject(place);
  if (!subject) return reviewsBlock(null, null);
  await rememberSubject(place);
  const got = await _settle(fetchReviews(subject), "reviews");
  return reviewsBlock(subject, got.value ?? null, got.error);
};

const _outline = (place) => (isArea(place) ? _settle(outlineOf(place.osm, place.bbox), "outline") : { value: null });

const _areaBlock = (place, outline) =>
  isArea(place) ? { bbox: place.bbox, outline: Array.isArray(outline) ? outline : [], sights: sightsSpan(place) } : null;

const _placePage = async (t, osm, { lang, locale }) => {
  const place = await _lookup(osm, lang);
  if (!place) return _error("not-found", 404);
  const tags = place.tags || {};
  const qid = wikidataId(tags);
  const area = isArea(place);
  const wd = qid ? (await _settle(wikidata(qid), "wikidata")).value : null;
  const [wiki, photos, reviews, outline] = await Promise.all([
    _settle(wikipediaFor(tags, lang, wd), "wikipedia"),
    _settle(placePhotos(place, tags, wd?.images || []), "photos"),
    area ? { value: null } : _settle(_reviews(place, lang), "reviews"),
    _outline(place),
  ]);
  const details = buildPlace(place, { t, locale, now: Date.now() });
  details.wikipedia = wiki.value || null;
  if (!details.description && wd?.descriptions) details.description = wd.descriptions[lang] || "";
  const block = config.reviews && !area ? reviews.value || reviewsBlock(null, null, reviews.error) : null;
  return json({ ok: true, place: details, photos: photos.value || [], reviews: block, area: _areaBlock(place, outline.value) });
};

const _sightsPage = async (osm, { lang }) => {
  const place = await _lookup(osm, lang);
  if (!place) return _error("not-found", 404);
  if (!isArea(place) || !sightsSpan(place)) return json({ ok: true, sights: [] });
  const outline = (await _outline(place)).value;
  const sights = await sightsFor({ osm: place.osm, bbox: place.bbox, outline, qid: wikidataId(place.tags || {}) }, lang);
  return json({ ok: true, sights });
};

const _readBody = async (req) => {
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > MAX_BODY_BYTES) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)).trim();
  } catch {
    return null;
  }
};

const _hostOf = (value) => {
  try {
    return new URL(value).host.toLowerCase();
  } catch {
    return "";
  }
};

// Reviews are posted by this instance's own page: a page on another site can't relay through it.
const _sameOrigin = (req) => {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = req.headers.get("origin");
  if (!origin) return true;
  const host = _hostOf(origin);
  if (!host) return false;
  const own = [
    req.headers.get("host"),
    String(req.headers.get("x-forwarded-host") || "").split(",")[0].trim(),
    _hostOf(req.url),
    _hostOf(String(process.env.DEGOOG_BASE_URL || "").trim()),
  ]
    .filter(Boolean)
    .map((h) => h.toLowerCase());
  return own.includes(host);
};

// Handlers are methods: degoog sets the plugin's translator on each route (this.t).
export const placeRoutes = [
  {
    method: "get",
    path: "/photo",
    handler: (req) => servePhoto(req),
  },
  {
    method: "get",
    path: "/place",
    rateLimit: true,
    async handler(req) {
      const params = new URL(req.url).searchParams;
      const osm = _osm(params);
      const locale = _locale(params);
      if (!osm || !locale) return _error("bad-request", 400);
      try {
        return await _placePage(typeof this?.t === "function" ? this.t : null, osm, locale);
      } catch (err) {
        console.debug(`[trankil-maps] place ${osm}: ${err?.message || err}`);
        return _fail(err);
      }
    },
  },
  {
    method: "get",
    path: "/sights",
    rateLimit: true,
    async handler(req) {
      const params = new URL(req.url).searchParams;
      const osm = _osm(params);
      const locale = _locale(params);
      if (!osm || !locale) return _error("bad-request", 400);
      try {
        return await _sightsPage(osm, locale);
      } catch (err) {
        console.debug(`[trankil-maps] sights ${osm}: ${err?.message || err}`);
        return _fail(err);
      }
    },
  },
  {
    method: "get",
    path: "/reviews",
    rateLimit: true,
    async handler(req) {
      const params = new URL(req.url).searchParams;
      const osm = _osm(params);
      const offset = _offset(params);
      if (!osm || offset === null) return _error("bad-request", 400);
      if (!config.reviews) return _error("disabled", 404);
      try {
        let subject = await knownSubject(osm);
        if (!subject) {
          const place = await _lookup(osm, "");
          if (!place) return _error("not-found", 404);
          subject = await rememberSubject(place);
        }
        if (!subject) return json({ ok: true, items: [], count: 0, rating: null, offset, page: PAGE });
        const list = await fetchReviews(subject);
        return json({ ok: true, items: reviewPage(list, offset), count: list.count, rating: list.rating, offset, page: PAGE });
      } catch (err) {
        console.debug(`[trankil-maps] reviews ${osm}: ${err?.message || err}`);
        return _fail(err);
      }
    },
  },
  {
    method: "post",
    path: "/review",
    rateLimit: true,
    async handler(req) {
      if (!config.reviews) return _error("disabled", 404);
      if (!_sameOrigin(req)) return _error("bad-request", 400, "origin");
      const type = String(req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (type !== "text/plain") return _error("bad-request", 400, "type");
      const body = await _readBody(req);
      if (body === null) return _error("bad-request", 400, "size");
      try {
        const review = await checkReview(body);
        const place = await findPlace(review.sub, review.subject, review.metadata);
        if (!place) return _error("bad-request", 400, "place");
        await forwardReview(body, place);
        return json({ ok: true });
      } catch (err) {
        if (err?.status === 400) return _error("bad-request", 400, err.message);
        console.debug(`[trankil-maps] review: ${err?.message || err}`);
        return _fail(err);
      }
    },
  },
];
