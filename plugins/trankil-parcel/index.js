import { SLOT_POSITIONS, esc, localize, makeT, queryLocale, safeUrl, source, tKey, widget } from "./_kit/kit.js";
import { STEPS, WARM_STATUSES, fetchShipment, summarize } from "./lib/laposte.js";
import { parseQuery } from "./lib/parse.js";

export { parseQuery, s10Valid } from "./lib/parse.js";

const NS = "trankil-parcel-slot";
const KIND = "parcel";
const TZ = "Europe/Paris";
const PUBLIC_TRACKING = "https://www.laposte.fr/outils/suivre-vos-envois?code=";
const PRODUCTS = { colissimo: "Colissimo", chronopost: "Chronopost" };
const LETTER_PRODUCTS = new Set(["courrier", "lettre", "lettre suivie", "lettre recommandee", "lettre recommandée"]);

let _apiKey = "";

const _configured = () => Boolean(_apiKey);

const _dayKey = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(ms);

const _fmtDay = (ms, locale) =>
  new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: TZ }).format(ms);

const _fmtTime = (ms, locale) =>
  new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ }).format(ms);

const _when = (tr, ms, now, locale) =>
  _dayKey(ms) === _dayKey(now) ? tr("todayAt", { time: _fmtTime(ms, locale) }, locale) : esc(_fmtDay(ms, locale));

const _product = (tr, product, locale) => {
  if (PRODUCTS[product]) return PRODUCTS[product];
  if (LETTER_PRODUCTS.has(product)) return tr("letter", {}, locale);
  return product ? esc(product[0].toUpperCase() + product.slice(1)) : "";
};

const _eta = (tr, info, now, locale) => {
  if (info.delivered !== null && info.step >= 3) {
    return _dayKey(info.delivered) === _dayKey(now)
      ? tr("deliveredToday", { time: _fmtTime(info.delivered, locale) }, locale)
      : tr("deliveredOn", { date: _fmtDay(info.delivered, locale) }, locale);
  }
  if (info.expected === null) return "";
  return _dayKey(info.expected) === _dayKey(now)
    ? tr("expectedToday", {}, locale)
    : tr("expectedOn", { date: _fmtDay(info.expected, locale) }, locale);
};

const _heading = (tr, info, locale) => {
  if (info.status) return tr(`status.${info.status}`, {}, locale);
  if (info.step >= 0) return tr(`steps.${STEPS[info.step]}`, {}, locale);
  return esc(info.statusLabel) || tr("status.unknown", {}, locale);
};

const _steps = (tr, info, now, locale) => {
  const done = info.step >= STEPS.length - 1;
  return STEPS.map((key, i) => {
    const state = i < info.step || done ? "done" : i === info.step ? "now" : "todo";
    const date = info.dates[i] !== null && state !== "todo" ? `<div class="tk-m">${_when(tr, info.dates[i], now, locale)}</div>` : "";
    const rail = i < STEPS.length - 1 ? `<span class="tk-pc-line"></span>` : "";
    return `<li class="tk-row tk-pc-step tk-pc-${state}"${state === "now" ? ' aria-current="step"' : ""}>
  <span class="tk-pc-rail"><span class="tk-pc-dot"></span>${rail}</span>
  <div class="tk-pc-text"><div class="tk-pc-label">${tr(`steps.${key}`, {}, locale)}</div>${date}</div>
</li>`;
  }).join("");
};

const _trackingUrl = (info, id) => {
  const url = safeUrl(info.url);
  try {
    if (url && /(^|\.)laposte\.fr$/.test(new URL(url).hostname)) return url;
  } catch {}
  return `${PUBLIC_TRACKING}${encodeURIComponent(id)}`;
};

const _render = (tr, id, info, locale, now) => {
  const sub = [_product(tr, info.product, locale), _eta(tr, info, now, locale)].filter(Boolean).join(" · ");
  const warm = WARM_STATUSES.has(info.status) ? " tk-pc-alert" : "";
  const body = `<div><h2 class="tk-h">${_heading(tr, info, locale)}</h2>${sub ? `<p class="tk-m">${sub}</p>` : ""}</div>
<ol class="tk-pc-steps">${_steps(tr, info, now, locale)}</ol>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: { state: info.status || "unknown", alert: Boolean(warm) },
    body,
    src: source({
      names: [tKey(NS, "sourceName"), tKey(NS, "notStored")],
      action: tr("open", {}, locale),
      href: _trackingUrl(info, id),
    }),
  });
};

export const slot = {
  name: "Trankil · Parcel",
  description: "Tracks Colissimo, Chronopost and La Poste tracked mail from the tracking number, with the La Poste API.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  settingsSchema: [
    {
      key: "apiKey",
      label: "La Poste API key (X-Okapi-Key)",
      type: "password",
      secret: true,
      required: true,
      description: "Free key for the \"Suivi v2\" API from developer.laposte.fr. The widget stays hidden until it is set. Tracking numbers are sent to La Poste only, never cached or logged.",
    },
  ],

  configure(settings = {}) {
    _apiKey = String(settings.apiKey ?? "").trim();
  },

  trigger(query) {
    return _configured() && parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = _configured() ? parseQuery(query) : null;
    if (!parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      const shipment = await fetchShipment(context, _apiKey, parsed.id, locale);
      if (!shipment) return { html: "" };
      return { html: localize(this, _render(makeT(this, NS), parsed.id, summarize(shipment), locale, Date.now()), locale) };
    } catch (err) {
      console.debug(`[${NS}] tracking lookup failed: ${String(err?.message || err).replaceAll(parsed.id, "…")}`);
      return { html: "" };
    }
  },
};

export default { slot };
