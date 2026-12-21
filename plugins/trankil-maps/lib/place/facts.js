import { NS } from "../render.js";

// OSM tags shown as facts, in display order. kind: "enum" values go through place.values, "number" stays a number.
const FACTS = [
  ["wheelchair", "enum"],
  ["toilets:wheelchair", "enum"],
  ["outdoor_seating", "enum"],
  ["indoor_seating", "enum"],
  ["takeaway", "enum"],
  ["delivery", "enum"],
  ["drive_through", "enum"],
  ["reservation", "enum"],
  ["internet_access", "enum"],
  ["diet:vegetarian", "enum"],
  ["diet:vegan", "enum"],
  ["diet:gluten_free", "enum"],
  ["diet:halal", "enum"],
  ["diet:kosher", "enum"],
  ["organic", "enum"],
  ["self_service", "enum"],
  ["bar", "enum"],
  ["smoking", "enum"],
  ["air_conditioning", "enum"],
  ["toilets", "enum"],
  ["changing_table", "enum"],
  ["drinking_water", "enum"],
  ["dog", "enum"],
  ["atm", "enum"],
  ["second_hand", "enum"],
  ["access", "enum"],
  ["fee", "enum"],
  ["capacity", "number"],
  ["stars", "number"],
  ["rooms", "number"],
  ["level", "number"],
  ["ele", "metres"],
  ["population", "count"],
];

const PAYMENT_ORDER = ["cash", "coins", "notes", "cards", "credit_cards", "debit_cards", "cb", "contactless", "meal_voucher", "cheque"];
const PAYMENT_BRANDS = {
  visa: "Visa",
  mastercard: "Mastercard",
  maestro: "Maestro",
  american_express: "American Express",
  diners_club: "Diners Club",
  jcb: "JCB",
  discover_card: "Discover",
  unionpay: "UnionPay",
  v_pay: "V PAY",
  apple_pay: "Apple Pay",
  google_pay: "Google Pay",
  samsung_pay: "Samsung Pay",
  paypal: "PayPal",
  lydia: "Lydia",
  twint: "TWINT",
  bancontact: "Bancontact",
  girocard: "girocard",
  bitcoin: "Bitcoin",
  lightning: "Lightning",
  ticket_restaurant: "Ticket Restaurant",
  swile: "Swile",
};
const PAYMENT_KEYS = new Set([...PAYMENT_ORDER, "cryptocurrencies"]);
const FACT_VALUE = /^[a-z_]{1,24}$/;
const NUMBER = /^-?\d{1,6}([.,]\d{1,2})?$/;
const COUNT = /^\d{1,10}$/;

export const humanize = (raw) => {
  const text = String(raw || "").replace(/[_:]+/g, " ").replace(/\s+/g, " ").trim();
  return text ? text[0].toLocaleUpperCase() + text.slice(1) : "";
};

const _first = (raw) => String(raw ?? "").split(";")[0].trim();

const _label = (t, locale, key, fallback) => {
  const full = `${NS}.${key}`;
  const value = typeof t === "function" ? t(full, undefined, locale) : full;
  return typeof value === "string" && value && value !== full ? value : fallback;
};

const _value = (t, locale, raw) => (FACT_VALUE.test(raw) ? _label(t, locale, `place.values.${raw}`, humanize(raw)) : raw.slice(0, 80));

const _number = (raw, locale, unit) => {
  if (!NUMBER.test(raw)) return "";
  const n = Number(raw.replace(",", "."));
  return new Intl.NumberFormat(locale, unit ? { style: "unit", unit, maximumFractionDigits: 0 } : { maximumFractionDigits: 2 }).format(n);
};

const _count = (raw, locale) => (COUNT.test(raw) ? new Intl.NumberFormat(locale).format(Number(raw)) : "");

const _internet = (t, locale, tags, raw) => {
  const base = _value(t, locale, raw);
  const fee = _first(tags["internet_access:fee"]);
  if (raw === "no" || (fee !== "no" && fee !== "yes")) return base;
  return `${base}, ${_label(t, locale, `place.values.${fee === "no" ? "free" : "paid"}`, fee === "no" ? "free" : "paid")}`;
};

export const placeFacts = (t, locale, tags = {}) =>
  FACTS.map(([key, kind]) => {
    const raw = _first(tags[key]);
    if (!raw) return null;
    const value =
      kind === "number"
        ? _number(raw, locale)
        : kind === "count"
          ? _count(raw.replace(/[\s.,\u00a0\u202f]/g, ""), locale)
          : kind === "metres"
          ? _number(raw, locale, "meter")
          : key === "internet_access"
            ? _internet(t, locale, tags, raw)
            : _value(t, locale, raw);
    if (!value) return null;
    return { key, label: _label(t, locale, `place.facts.${key.replace(/:/g, "_")}`, humanize(key)), value };
  }).filter(Boolean);

export const placePayment = (t, locale, tags = {}) => {
  const methods = Object.keys(tags)
    .filter((k) => k.startsWith("payment:") && /^(yes|only)$/.test(_first(tags[k])))
    .map((k) => k.slice(8))
    .filter((m) => /^[a-z0-9_]{1,32}$/.test(m));
  const rank = (m) => {
    const i = PAYMENT_ORDER.indexOf(m);
    return i < 0 ? PAYMENT_ORDER.length + (PAYMENT_BRANDS[m] ? 0 : 1) : i;
  };
  return [...new Set(methods)]
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
    .map((m) => (PAYMENT_KEYS.has(m) ? _label(t, locale, `place.payment.${m}`, humanize(m)) : PAYMENT_BRANDS[m] || humanize(m)));
};

export const cuisines = (t, locale, raw) =>
  String(raw || "")
    .split(";")
    .map((c) => c.trim().toLowerCase())
    .filter((c) => /^[a-z0-9_ -]{1,40}$/.test(c))
    .map((c) => _label(t, locale, `cuisines.${c.replace(/ /g, "_")}`, humanize(c)));

export const label = _label;
