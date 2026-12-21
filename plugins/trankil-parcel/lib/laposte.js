import { safeUrl } from "../_kit/kit.js";

export const API = "https://api.laposte.fr/suivi/v2/idships";
const PUBLIC_TRACKING = "https://www.laposte.fr/outils/suivre-vos-envois?code=";
const TIMEOUT_MS = 8000;
const LANGS = { fr: "fr_FR", de: "de_DE", es: "es_ES", it: "it_IT", nl: "nl_NL" };

export const STEPS = ["picked", "hub", "out", "delivered"];

const STEP_OF_CODE = {
  PC1: 0, PC2: 0,
  ET1: 1, ET2: 1, ET3: 1, ET4: 1, DO1: 1, DO2: 1, DO3: 1, PB1: 1, PB2: 1, RE1: 1,
  EP1: 2, MD2: 2, AG1: 2, ND1: 2,
  DI1: 3, DI2: 3,
};

const STEP_OF_TIMELINE = { 1: 0, 2: 1, 3: 1, 4: 2, 5: 3 };

const STATUS_OF_CODE = {
  DR1: "label", PC1: "picked", PC2: "picked", ET1: "transit", ET2: "transit", ET3: "transit", ET4: "transit",
  PB2: "transit", EP1: "awaiting", DO1: "customs", DO2: "customs", DO3: "held", PB1: "problem", MD2: "out",
  AG1: "pickup", ND1: "undeliverable", RE1: "returning", DI1: "delivered", DI2: "returned",
};

export const WARM_STATUSES = new Set(["held", "problem", "undeliverable", "returning", "returned"]);

export const apiLang = (locale) => LANGS[String(locale || "").slice(0, 2).toLowerCase()] || "en_GB";

const _ms = (value) => {
  const ms = Date.parse(String(value || ""));
  return Number.isFinite(ms) ? ms : null;
};

export const trackingUrl = (info, id) => {
  const url = safeUrl(info.url);
  try {
    if (url && /(^|\.)laposte\.fr$/.test(new URL(url).hostname)) return url;
  } catch {}
  return `${PUBLIC_TRACKING}${encodeURIComponent(id)}`;
};

export const fetchShipment = async (context, apiKey, id, locale) => {
  const res = await context.fetch(`${API}/${encodeURIComponent(id)}?lang=${apiLang(locale)}`, {
    headers: { Accept: "application/json", "X-Okapi-Key": apiKey },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status} from api.laposte.fr`);
  const data = await res.json();
  return data?.shipment && typeof data.shipment === "object" ? data.shipment : null;
};

export const summarize = (shipment) => {
  const events = (Array.isArray(shipment?.event) ? shipment.event : [])
    .map((e) => ({ code: String(e?.code || "").toUpperCase(), label: String(e?.label || ""), at: _ms(e?.date), order: Number(e?.order) || 0 }))
    .filter((e) => e.code || e.label)
    .sort((a, b) => (b.at ?? 0) - (a.at ?? 0) || b.order - a.order);
  const latest = events[0] || null;
  const fromEvents = Math.max(-1, ...events.map((e) => STEP_OF_CODE[e.code] ?? -1));
  const fromTimeline = Math.max(
    -1,
    ...(Array.isArray(shipment?.timeline) ? shipment.timeline : [])
      .filter((t) => t?.status === true)
      .map((t) => STEP_OF_TIMELINE[t.id] ?? -1),
  );
  const dates = STEPS.map((_, step) => {
    const hits = events.filter((e) => STEP_OF_CODE[e.code] === step && e.at !== null);
    if (!hits.length) return step === 0 ? _ms(shipment?.timeline?.find?.((t) => t?.id === 1)?.date) : null;
    return step === 0 ? hits[hits.length - 1].at : hits[0].at;
  });
  return {
    status: latest ? STATUS_OF_CODE[latest.code] || "" : "",
    statusLabel: latest?.label || "",
    step: Math.max(fromEvents, fromTimeline),
    dates,
    product: String(shipment?.product || "").toLowerCase(),
    expected: _ms(shipment?.estimDate),
    delivered: _ms(shipment?.deliveryDate) ?? (latest?.code === "DI1" ? latest.at : null),
    url: String(shipment?.url || ""),
    events,
  };
};
