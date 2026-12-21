import { SLOT_POSITIONS, chip, esc, fold, link, localize, makeT, proxyImage, queryLocale, source, tKey, widget } from "./_kit/kit.js";
import { findEvidence, isBareTitle, titleMatches } from "./lib/match.js";
import { canonicalUrl, idFromName, idFromUrl, lookupArtist } from "./lib/musicbrainz.js";
import { fetchWiki, wikiLang } from "./lib/wikipedia.js";

export { setMusicBrainzGap } from "./lib/musicbrainz.js";

const NS = "trankil-artist-slot";
const KIND = "artist";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MIN_SITELINKS = 3;
const MAX_TERM = 60;
const MAX_LISTEN = 5;
const COVER = "https://coverartarchive.org/release-group";
const MB_SITE = "https://musicbrainz.org";

const MAX_ALBUMS = 4;
const LATEST = "(?<latest>(?:le |les )?(?:derniers? (?:albums?|disques?|singles?|sons?|sorties?)|nouvel album|nouveaux? (?:albums?|singles?|sons?)|latest albums?|new albums?))";
const WORKS =
  "(?:les |la |le |l'|toutes les |tous les )?(?:albums?|chansons?|titres?|morceaux|musiques?|discographie|disco|tubes?|meilleures? chansons?|plus grands? (?:tubes|succes)|songs|discography|tracks|music|best of)";
const ROLE = "(?:le |la |les |l')?(?:groupe|chanteur|chanteuse|rappeur|rappeuse|musicien|musicienne|compositeur|compositrice)";
const PREFIX = new RegExp(`^(?:${LATEST}|${WORKS}) (?:by |of |from |de |du |des |d')(?<term>.+)$|^${ROLE} (?<role>.+)$`, "d");
const SUFFIX = new RegExp(
  `^(?<term>.+?) (?:${LATEST}|band|artist|singer|rapper|musician|discography|albums|songs|groupe|chanteur|chanteuse|rappeur|rappeuse|musicien|musicienne|discographie|chansons|titres|tubes|musique|albums et chansons)$`,
  "d",
);
const NOT_AN_ARTIST =
  /^(?:de|du|des|d'|noel|l'ete|ete|amour|d'amour|enfants?|pour |mariage|anniversaire|films?|dessins? animes?|disney|rock|jazz|rap|pop|variete|classique|annees|generiques?|relaxation|detente|meditation|sommeil|ascenseur|fond|monde|paillardes|comptines|berceuses|karaoke|francaises?|anglaises?|christmas|love|kids|sanguin|scolaire|whatsapp|facebook|electrogene|travail|parole|musique|chansons?)(?: |$)/;
const GENERIC_WORKS = new RegExp(`^${WORKS}(?: (?<rest>.*))?$`);
const GENERIC_REST = /^(?:pour|a|en|sans|avec|photos?|classiques?|libres?|gratuites?|populaires|celebres|connues|tristes|joyeuses|douces|calmes)(?: |$)/;
const FRENCH_WORDS = /(?:^|\s)(?:chansons?|titres?|morceaux|musiques?|discographie|tubes?|meilleures?|plus|grands?|succ[eè]s|derniers?|nouvel|nouveaux?|disques?|sorties?|sons?|groupe|chanteur|chanteuse|rappeur|rappeuse|musicien|musicienne|compositeur|compositrice|toutes|tous|et|de|du|des|d'|le|la|les|l')(?:\s|$|')/iu;

const EVIDENCE = [
  ["mbid", /musicbrainz\.org\/artist\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i],
  ["page", /(open\.spotify\.com\/(?:intl-[a-z]+\/)?artist\/[A-Za-z0-9]{22})/],
  ["page", /(deezer\.com\/(?:[a-z]{2}\/)?artist\/\d+)/],
  ["page", /(music\.apple\.com\/[a-z]{2}\/artist\/)/],
  ["page", /(discogs\.com\/(?:[a-z]{2}\/)?artist\/\d+)/],
  ["page", /(last\.fm\/(?:[a-z]{2}\/)?music\/[^/?#]+\/?(?:[?#]|$))/],
  ["page", /^(https?:\/\/[a-z0-9-]+\.bandcamp\.com\/?(?:music\/?)?(?:[?#]|$))/],
  ["page", /(allmusic\.com\/artist\/)/],
];

const TYPE_KEYS = { Person: "types.person", Group: "types.group", Orchestra: "types.orchestra", Choir: "types.choir" };

let _cache = null;

const _cut = (raw, folded, [from, to]) => (raw.length === folded.length ? raw.slice(from, to) : folded.slice(from, to)).trim();

export const parseQuery = (query) => {
  const raw = String(query || "").trim().replace(/\s+/g, " ").replace(/[’‘`´]/g, "'");
  const folded = fold(raw);
  const generic = folded.match(GENERIC_WORKS);
  const rest = generic?.groups.rest?.replace(/^(?:by |of |from |de |du |des |d')/, "");
  if (generic && (!rest || NOT_AN_ARTIST.test(rest) || GENERIC_REST.test(rest))) return null;
  const match = folded.match(PREFIX) || folded.match(SUFFIX);
  if (match) {
    const span = match.indices.groups.term || match.indices.groups.role;
    const term = _cut(raw, folded, span);
    if (!term || term.length > MAX_TERM || NOT_AN_ARTIST.test(fold(term)) || !isBareTitle(term)) return null;
    const lang = FRENCH_WORDS.test(raw.slice(0, span[0]) + raw.slice(span[1])) ? "fr" : "";
    return { term, hint: true, latest: Boolean(match.groups.latest), lang };
  }
  return isBareTitle(raw) ? { term: raw, hint: false, latest: false, lang: "" } : null;
};

const _resolve = async (context, term, ev) => {
  if (ev?.type === "mbid") return ev.id.toLowerCase();
  const canonical = ev ? canonicalUrl(ev.url) : "";
  if (canonical) {
    const hit = await idFromUrl(context, _cache, canonical);
    if (hit) return titleMatches(term, [hit.name]) ? hit.id : null;
  }
  return idFromName(context, _cache, term);
};

const _initials = (name) => {
  const words = name.split(/\s+/).filter((w) => /^[\p{L}\p{N}]/u.test(w));
  if (!words.length) return "?";
  return (words.length > 1 ? `${words[0][0]}${words[1][0]}` : words[0][0]).toLocaleUpperCase();
};

const _country = (code, locale) => {
  if (!code) return "";
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) || "";
  } catch {
    return "";
  }
};

const _span = (tr, a, locale) => {
  if (!a.begin) return "";
  if (a.end) return tr("span", { from: a.begin, to: a.end }, locale);
  if (a.ended) return "";
  if (a.type !== "Person") return tr("since", { from: a.begin }, locale);
  if (a.gender === "Female") return tr("bornFemale", { year: a.begin }, locale);
  if (a.gender === "Male") return tr("bornMale", { year: a.begin }, locale);
  return tr("born", { year: a.begin }, locale);
};

const _what = (tr, a, wiki, locale) => {
  if (wiki?.description) return esc(wiki.description);
  if (a.disambiguation && wikiLang(locale) === "en") return esc(a.disambiguation[0].toUpperCase() + a.disambiguation.slice(1));
  const type = TYPE_KEYS[a.type] ? tr(TYPE_KEYS[a.type], undefined, locale) : "";
  return [type, esc(_country(a.country, locale))].filter(Boolean).join(" · ");
};

const _albums = (context, albums) =>
  albums
    .map((album) => {
      const img = proxyImage(context, `${COVER}/${album.id}/front-250`);
      const tile = `<span class="tk-tile tk-art-cover"><span>${esc(album.title)}</span>${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ""}</span>`;
      const year = album.year ? `<span class="tk-m">${esc(album.year)}</span>` : "";
      return link(`${MB_SITE}/release-group/${album.id}`, `${tile}${year}`, "tk-art-album");
    })
    .join("");

const _render = (tr, context, a, wiki, locale, latest = false) => {
  const photo = wiki?.thumb ? proxyImage(context, wiki.thumb) : "";
  const line = [_what(tr, a, wiki, locale), _span(tr, a, locale)].filter(Boolean).join(" · ");
  const head = `<div class="tk-row tk-art-head">
  <span class="tk-av tk-art-av" aria-hidden="true">${esc(_initials(a.name))}${photo ? `<img src="${esc(photo)}" alt="" loading="lazy">` : ""}</span>
  <div class="tk-art-id"><h2 class="tk-h">${esc(a.name)}</h2>${line ? `<p class="tk-m">${line}</p>` : ""}</div>
</div>`;
  const bioLang = wiki?.lang && wiki.lang !== wikiLang(locale) ? ` lang="${esc(wiki.lang)}"` : "";
  const bio = wiki?.bio ? `<p class="tk-p"${bioLang}>${esc(wiki.bio)}</p>` : "";
  const picked = latest ? a.albums.filter((album) => album.year).slice(-MAX_ALBUMS).reverse() : a.albums.slice(0, MAX_ALBUMS);
  const albums = picked.length
    ? `<p class="tk-lab">${tKey(NS, latest ? "latestAlbums" : "albums")}</p><div class="tk-art-albums">${_albums(context, picked)}</div>`
    : "";
  const chips = a.listen
    .slice(0, MAX_LISTEN)
    .map((s) => chip(esc(s.name), { href: s.url }))
    .join("");
  const listen = chips ? `<p class="tk-lab">${tKey(NS, "listen")}</p><div class="tk-wrap">${chips}</div>` : "";
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: { mbid: a.id },
    body: `${head}${bio}${albums}${listen}`,
    src: source({
      names: ["MusicBrainz", wiki?.bio ? "Wikipedia" : ""],
      href: `${MB_SITE}/artist/${a.id}`,
      action: tKey(NS, "discography"),
    }),
  });
};

export const slot = {
  name: "Trankil · Music artist",
  description: "Shows a band or musician card when you search for one: bio, studio albums with covers and where to listen.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,
  waitForResults: true,

  init(ctx) {
    _cache = ctx?.useCache?.(`ext:${ctx.pluginId || "trankil-artist"}:mb`, CACHE_TTL_MS) ?? null;
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const ev = findEvidence(context?.results, EVIDENCE);
    if (!ev && !parsed.hint) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      const mbid = await _resolve(context, parsed.term, ev);
      if (!mbid) return { html: "" };
      const artist = await lookupArtist(context, _cache, mbid);
      if (!artist || !titleMatches(parsed.term, [artist.name, ...artist.aliases])) return { html: "" };
      const wiki = artist.wikidata ? await fetchWiki(context, _cache, artist.wikidata, locale).catch(() => null) : null;
      if (!ev && (wiki?.sitelinks ?? 0) < MIN_SITELINKS) return { html: "" };
      return { html: localize(this, _render(makeT(this, NS), context, artist, wiki, locale, parsed.latest), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
