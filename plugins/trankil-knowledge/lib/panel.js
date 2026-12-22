import { chip, esc, formatNumber, proxyImage, safeUrl, source, tKey, widget } from "../_kit/kit.js";
import { all, first, has, ids, parseTime, unitId } from "./wikidata.js";

export const NS = "trankil-knowledge-slot";
export const KIND = "knowledge";

const WORLD_HERITAGE = "Q9259";
const NO_DIRECTIONS = new Set(["Q6256", "Q3624078", "Q5107", "Q7275"]);
const FOCUS = {
  height: ["height", "stature", "elevation"],
  elevation: ["elevation", "height"],
  population: ["population"],
  area: ["area"],
  born: ["born"],
  died: ["died"],
  spouse: ["spouse"],
  founders: ["founders", "founded"],
  headquarters: ["headquarters"],
};
const MAX_FACTS = 5;
const MAX_PILLS = 3;
const UNITS = {
  Q11573: "m",
  Q828224: "km",
  Q174728: "cm",
  Q712226: "km²",
  Q25343: "m²",
  Q35852: "ha",
  Q3710: "ft",
  Q253276: "mi",
  Q232291: "sq mi",
  Q81292: "acre",
};
const METRIC = new Set(["Q11573", "Q828224", "Q174728", "Q712226", "Q25343", "Q35852"]);
const ROMAN = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
const EN_SUFFIX = { one: "st", two: "nd", few: "rd" };
const FILM_JOBS = new Set([
  "Q33999", "Q10800557", "Q10798782", "Q2405480", "Q2259451", "Q948329", "Q970153", "Q465501", "Q2526255",
  "Q3455803", "Q28389", "Q3282637", "Q245068", "Q947873",
]);

export const BLOCKED_CLASSES = new Set(["Q11344", "Q4167410", "Q13406463", "Q4167836", "Q11266439", "Q577", "Q3186692", "Q47150325"]);

export const ENTITY_CLASSES = new Set([
  "Q11424", "Q5398426", "Q24856", "Q506240", "Q202866", "Q1259759", "Q581714", "Q117467246", "Q15416",
  "Q63952888", "Q21198342", "Q7889", "Q482994", "Q134556", "Q7366", "Q215380", "Q5741069", "Q2088357",
  "Q571", "Q7725634", "Q47461344", "Q8261", "Q1667921", "Q277759", "Q1004", "Q14406742", "Q3305213", "Q860861",
  "Q4830453", "Q783794", "Q891723", "Q6881511", "Q43229", "Q163740", "Q7278", "Q35127", "Q7397", "Q341",
  "Q9143", "Q3220391", "Q4438121", "Q476028", "Q12973014", "Q13393265", "Q847017", "Q3918", "Q875538",
  "Q902104", "Q431289", "Q167270", "Q95074", "Q15632617", "Q16521", "Q3231690", "Q19723451", "Q1656682",
  "Q178561", "Q46970", "Q1616075", "Q1110794", "Q1137809", "Q1331793", "Q15265344", "Q2085381",
  "Q752783", "Q2133344", "Q198", "Q103495", "Q645883", "Q11446", "Q15056995", "Q18608583", "Q500834",
  "Q13406554", "Q11032", "Q41298", "Q9135", "Q166142", "Q620615", "Q634", "Q3504248", "Q30014",
]);

export const variantOf = (claims) => {
  if (has(claims, "P31", "Q5")) return "person";
  const classes = all(claims, "P31").map((s) => s.value?.id);
  if (!classes.length || classes.some((id) => BLOCKED_CLASSES.has(id))) return null;
  if (first(claims, "P625")) return "place";
  return classes.some((id) => ENTITY_CLASSES.has(id)) ? "thing" : null;
};

export const labelIds = (variant, claims) => {
  if (variant === "person") return [...ids(claims, "P19", 1), ...ids(claims, "P20", 1), ...ids(claims, "P26", 2), ...ids(claims, "P800", 3)];
  if (variant === "place") return [...ids(claims, "P131", 1), ...ids(claims, "P17", 1), ..._currentIds(claims, "P36", 1)];
  return [
    ...ids(claims, "P112", 3), ...ids(claims, "P159", 1), ...ids(claims, "P57", 2), ...ids(claims, "P50", 2),
    ...ids(claims, "P178", 2), ...ids(claims, "P170", 2), ...ids(claims, "P141", 1),
  ];
};

const _currentIds = (claims, p, limit) =>
  all(claims, p)
    .filter((s) => !s.q?.P582)
    .map((s) => s.value?.id)
    .filter(Boolean)
    .slice(0, limit);

export const currentCapital = (claims) => _currentIds(claims, "P36", 1)[0] || "";

const _roman = (n) => {
  let rest = n;
  let out = "";
  for (const [value, sym] of ROMAN) {
    while (rest >= value) {
      out += sym;
      rest -= value;
    }
  }
  return out;
};

const _ordinal = (n, locale) => {
  if (locale.startsWith("fr")) return n === 1 ? "Ier" : `${_roman(n)}e`;
  return `${n}${EN_SUFFIX[new Intl.PluralRules("en", { type: "ordinal" }).select(n)] || "th"}`;
};

const _utc = (year, month, day) => {
  const date = new Date(Date.UTC(2000, Math.max(0, month - 1), Math.max(1, day)));
  date.setUTCFullYear(year);
  return date;
};

export const formatTime = (t, locale, raw) => {
  if (!t) return "";
  const bce = t.year <= 0;
  const abs = Math.abs(t.year);
  if (!bce && t.precision >= 11 && t.month && t.day) {
    return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(_utc(t.year, t.month, t.day));
  }
  if (!bce && t.precision === 10 && t.month) {
    return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(_utc(t.year, t.month, 1));
  }
  if (t.precision >= 9) return bce ? raw("time.bce", { year: abs }) : String(t.year);
  if (t.precision === 8) return raw(bce ? "time.decadeBce" : "time.decade", { year: Math.floor(abs / 10) * 10 });
  if (t.precision === 7) {
    const n = _ordinal(Math.floor((abs - 1) / 100) + 1, locale);
    return raw(bce ? "time.centuryBce" : abs < 500 ? "time.centuryAd" : "time.century", { n });
  }
  if (t.precision === 6) return raw(bce ? "time.millenniumBce" : "time.millennium", { n: _ordinal(Math.floor((abs - 1) / 1000) + 1, locale) });
  return "";
};

const _age = (birth, ref) => {
  if (!birth || !ref || birth.precision < 11 || ref.precision < 11 || birth.year <= 0) return null;
  let age = ref.year - birth.year;
  if (ref.month < birth.month || (ref.month === birth.month && ref.day < birth.day)) age -= 1;
  return age >= 0 && age < 130 ? age : null;
};

const _today = (now) => {
  const d = new Date(now);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), precision: 11 };
};

const _quantity = (claims, p, locale) => {
  const list = all(claims, p).filter((s) => UNITS[unitId(s.value)]);
  const pick = list.find((s) => METRIC.has(unitId(s.value))) || list[0];
  const n = Number(pick?.value?.amount);
  if (!pick || !Number.isFinite(n)) return "";
  return `${formatNumber(n, locale, { maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 2 })} ${UNITS[unitId(pick.value)]}`;
};

const _population = (claims, locale, raw) => {
  const list = all(claims, "P1082");
  if (!list.length) return "";
  const year = (s) => parseTime(s.q?.P585)?.year ?? 0;
  const pick = [...list].sort((a, b) => year(b) - year(a) || Number(b.preferred) - Number(a.preferred))[0];
  const n = Number(pick?.value?.amount);
  if (!Number.isFinite(n)) return "";
  const value = formatNumber(n, locale);
  return year(pick) ? raw("withYear", { value, year: year(pick) }) : value;
};

const _capitalize = (s) => (s ? s[0].toLocaleUpperCase() + s.slice(1) : "");

const _names = (claims, p, labels, n) => ids(claims, p, n).map((id) => labels[id]).filter(Boolean).join(", ");

const _withPlace = (raw, text, place) => (place ? raw("withPlace", { text, place }) : text);

const _personFacts = (claims, labels, locale, raw, now) => {
  const facts = [];
  const birth = parseTime(first(claims, "P569"));
  const death = parseTime(first(claims, "P570"));
  if (birth) {
    const date = formatTime(birth, locale, raw);
    const age = death ? null : _age(birth, _today(now));
    facts.push(["born", _withPlace(raw, age === null ? date : raw("withAge", { date, age }), labels[ids(claims, "P19", 1)[0]])]);
  }
  if (death) {
    const date = formatTime(death, locale, raw);
    const age = _age(birth, death);
    facts.push(["died", _withPlace(raw, age === null ? date : raw("withAgeAtDeath", { date, age }), labels[ids(claims, "P20", 1)[0]])]);
  }
  const spouses = all(claims, "P26")
    .slice(0, 2)
    .map((s) => {
      const name = labels[s.value?.id];
      const year = parseTime(s.q?.P580)?.year;
      return name && year ? raw("married", { name, year }) : name || "";
    })
    .filter(Boolean);
  if (spouses.length) facts.push(["spouse", spouses.join(", ")]);
  const works = _names(claims, "P800", labels, 3);
  if (works) facts.push(["knownFor", works]);
  const stature = _quantity(claims, "P2048", locale);
  if (stature) facts.push(["stature", stature]);
  const start = parseTime(first(claims, "P2031"));
  const end = parseTime(first(claims, "P2032"));
  if (start && start.year > 0) {
    const active = end ? raw("activeRange", { start: start.year, end: end.year }) : death ? String(start.year) : raw("activeSince", { start: start.year });
    facts.push(["active", active]);
  }
  return facts;
};

const _placeFacts = (claims, labels, locale, raw) => {
  const facts = [];
  const capital = labels[currentCapital(claims)];
  if (capital) facts.push(["capital", capital]);
  const height = _quantity(claims, "P2048", locale);
  const elevation = height ? "" : _quantity(claims, "P2044", locale);
  if (height) facts.push(["height", height]);
  if (elevation) facts.push(["elevation", elevation]);
  const population = _population(claims, locale, raw);
  const inception = parseTime(first(claims, "P571"));
  if (inception) facts.push([population ? "founded" : "built", formatTime(inception, locale, raw)]);
  if (population) {
    facts.push(["population", population]);
    const area = _quantity(claims, "P2046", locale);
    if (area) facts.push(["area", area]);
  }
  const heritage = all(claims, "P1435").find((s) => s.value?.id === WORLD_HERITAGE);
  if (heritage) {
    const year = parseTime(heritage.q?.P580)?.year;
    facts.push(["unesco", year ? raw("unescoSince", { year }) : raw("unescoSite")]);
  }
  return facts;
};

const _period = (start, end, locale, raw) => {
  const from = formatTime(start, locale, raw);
  const to = formatTime(end, locale, raw);
  if (!from || !to) return from || "";
  if (from === to) return from;
  return raw(start.precision >= 11 && end.precision >= 11 ? "dateRange" : "activeRange", { start: from, end: to });
};

const _thingFacts = (claims, labels, locale, raw) => {
  const facts = [];
  const founded = parseTime(first(claims, "P571"));
  if (founded) facts.push(["founded", formatTime(founded, locale, raw)]);
  const launched = parseTime(first(claims, "P619"));
  if (launched) facts.push(["launched", formatTime(launched, locale, raw)]);
  const date = parseTime(first(claims, "P585"));
  if (date) facts.push(["date", formatTime(date, locale, raw)]);
  const start = parseTime(first(claims, "P580"));
  if (start) facts.push(["period", _period(start, parseTime(first(claims, "P582")), locale, raw)]);
  const released = all(claims, "P577")
    .map((s) => parseTime(s.value))
    .filter(Boolean)
    .sort((a, b) => a.year - b.year || a.month - b.month || a.day - b.day)[0];
  if (released) facts.push(["released", formatTime(released, locale, raw)]);
  for (const [key, p, n] of [["founders", "P112", 3], ["headquarters", "P159", 1], ["director", "P57", 2], ["author", "P50", 2], ["developer", "P178", 2], ["creator", "P170", 2]]) {
    const value = _names(claims, p, labels, n);
    if (value) facts.push([key, value]);
  }
  const taxon = first(claims, "P225");
  if (typeof taxon === "string" && taxon) facts.push(["scientificName", taxon]);
  const status = _names(claims, "P141", labels, 1);
  if (status) facts.push(["conservation", _capitalize(status)]);
  return facts;
};

export const factsFor = (data, locale, raw, now, focus = "") => {
  const { variant, claims, labels } = data;
  const list =
    variant === "person"
      ? _personFacts(claims, labels, locale, raw, now)
      : variant === "place"
        ? _placeFacts(claims, labels, locale, raw)
        : _thingFacts(claims, labels, locale, raw);
  const wanted = list.filter(([key, v]) => v && FOCUS[focus]?.includes(key));
  return [...wanted, ...list.filter((fact) => fact[1] && !wanted.includes(fact))].slice(0, MAX_FACTS);
};

export const subtitleFor = (data) => {
  const description = _capitalize(String(data.description || "").replace(/\s*\([^()]*\d[^()]*\)\s*$/, "").trim());
  if (data.variant !== "place") return description;
  const title = data.title.toLowerCase();
  const parts = [...new Set([data.labels[ids(data.claims, "P131", 1)[0]], data.labels[ids(data.claims, "P17", 1)[0]]])]
    .filter((p) => p && p.toLowerCase() !== title && !description.toLowerCase().includes(p.toLowerCase()));
  const where = parts.join(", ");
  return [description, where].filter(Boolean).join(" · ");
};

const _filmPerson = (claims) => all(claims, "P106").some((s) => FILM_JOBS.has(s.value?.id));

const _localChip = (query, label, on) =>
  `<a class="tk-chip${on ? " tk-on" : ""}" href="?q=${esc(encodeURIComponent(query))}">${label}</a>`;

const _osm = ({ lat, lon }) => `https://www.openstreetmap.org/directions?route=%3B${lat.toFixed(5)}%2C${lon.toFixed(5)}`;

const _commons = (category) => `https://commons.wikimedia.org/wiki/Category:${encodeURIComponent(category.replace(/ /g, "_"))}`;

const _id = (claims, p) => {
  const v = first(claims, p);
  return typeof v === "string" && /^\d{1,10}$/.test(v) ? v : "";
};

export const pillsFor = (data, raw) => {
  const { variant, claims } = data;
  const site = safeUrl(first(claims, "P856"));
  const pills = [];
  const wikipedia = { href: data.url, label: tKey(NS, "pills.wikipedia") };
  const websitePill = site ? { href: site, label: tKey(NS, "pills.website") } : null;
  if (variant === "person") {
    const film = _filmPerson(claims);
    const tmdb = film ? _id(claims, "P4985") : "";
    if (film && (tmdb || first(claims, "P345"))) pills.push({ query: raw("filmographyQuery", { name: data.title }), label: tKey(NS, "pills.filmography") });
    pills.push(wikipedia);
    pills.push(tmdb ? { href: `https://www.themoviedb.org/person/${tmdb}`, label: "TMDB" } : websitePill);
  } else if (variant === "place") {
    const wide = all(claims, "P31").some((s) => NO_DIRECTIONS.has(s.value?.id));
    if (data.coords && !wide) pills.push({ href: _osm(data.coords), label: tKey(NS, "pills.directions"), osm: true });
    pills.push(websitePill);
    const category = first(claims, "P373");
    if (typeof category === "string" && category) pills.push({ href: _commons(category), label: tKey(NS, "pills.photos") });
    if (pills.filter(Boolean).length < 2) pills.push(wikipedia);
  } else {
    pills.push(wikipedia, websitePill);
    const movie = _id(claims, "P4947");
    const tv = _id(claims, "P4983");
    if (movie) pills.push({ href: `https://www.themoviedb.org/movie/${movie}`, label: "TMDB" });
    else if (tv) pills.push({ href: `https://www.themoviedb.org/tv/${tv}`, label: "TMDB" });
  }
  return pills.filter(Boolean).slice(0, MAX_PILLS);
};

const _pillsHtml = (pills) =>
  pills.map((p, i) => (p.query ? _localChip(p.query, p.label, i === 0) : chip(esc(p.label), { href: p.href, on: i === 0 }))).join("");

const _initials = (title) =>
  String(title)
    .replace(/\([^)]*\)/g, "")
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w))
    .slice(0, 2)
    .map((w) => w[0].toLocaleUpperCase())
    .join("");

const _shape = (image) => {
  const ratio = image?.width && image?.height ? image.width / image.height : 16 / 9;
  return ratio >= 2 ? "wide" : ratio >= 1.5 ? "mid" : "tall";
};

const _hero = (data, context) => {
  const src = proxyImage(context, data.image?.hero);
  return src ? `<div class="tk-kn-hero tk-kn-${_shape(data.image)}"><img src="${esc(src)}" alt="${esc(data.title)}" loading="lazy"></div>` : "";
};

const _avatar = (data, context) => {
  const src = proxyImage(context, data.image?.thumb);
  const logo = data.variant === "thing" ? " tk-kn-logo" : "";
  if (src) return `<div class="tk-kn-av${logo}"><img src="${esc(src)}" alt="" loading="lazy"></div>`;
  return `<div class="tk-kn-av" aria-hidden="true">${esc(_initials(data.title))}</div>`;
};

export const renderPanel = (data, { raw, locale, context, now, focus }) => {
  const facts = factsFor(data, locale, raw, now, focus);
  const pills = pillsFor(data, raw);
  const subtitle = subtitleFor(data);
  const title = `<h2 class="tk-h tk-kn-title"><a href="${esc(data.url)}" target="_blank" rel="noopener noreferrer">${esc(data.title)}</a></h2>`;
  const sub = subtitle ? `<p class="tk-m tk-kn-sub">${esc(subtitle)}</p>` : "";
  const summary = data.extract ? `<p class="tk-kn-sum">${esc(data.extract)}</p>` : "";
  const factsHtml = facts.length
    ? `<dl class="tk-kn-facts">${facts.map(([key, value]) => `<dt>${tKey(NS, `facts.${key}`)}</dt><dd>${esc(value)}</dd>`).join("")}</dl>`
    : "";
  const pillsHtml = pills.length ? `<div class="tk-wrap tk-kn-pills">${_pillsHtml(pills)}</div>` : "";
  const body =
    data.variant === "place"
      ? `${_hero(data, context)}<div>${title}${sub}</div>${summary}${factsHtml}${pillsHtml}`
      : `<div class="tk-kn-head">${_avatar(data, context)}<div class="tk-kn-name">${title}${sub}</div></div>${pillsHtml}${summary}${factsHtml}`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: { variant: data.variant, qid: data.qid },
    body,
    src: source({
      names: [tKey(NS, "pills.wikipedia"), "Wikidata", ...(pills.some((p) => p.osm) ? ["OpenStreetMap"] : [])],
      action: tKey(NS, "edit"),
      href: `https://www.wikidata.org/wiki/${data.qid}`,
    }),
  });
};
