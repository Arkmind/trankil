import { esc, safeLocale } from "../_kit/kit.js";

const TICKS_PER_SECOND = 1e7;
const DAY_MS = 24 * 60 * 60 * 1000;

const LANGS = {
  eng: "EN", fre: "FR", fra: "FR", ger: "DE", deu: "DE", spa: "ES", ita: "IT", jpn: "JA", por: "PT", rus: "RU",
  chi: "ZH", zho: "ZH", kor: "KO", dut: "NL", nld: "NL", swe: "SV", nor: "NO", nob: "NO", dan: "DA", fin: "FI",
  pol: "PL", ara: "AR", hin: "HI", tur: "TR", heb: "HE", gre: "EL", ell: "EL", cze: "CS", ces: "CS", hun: "HU",
};

const CODECS = { hevc: "HEVC", h265: "HEVC", h264: "H.264", avc: "H.264", av1: "AV1", vp9: "VP9", mpeg2video: "MPEG-2", vc1: "VC-1" };

export const seconds = (ticks) => Math.max(0, Math.round((Number(ticks) || 0) / TICKS_PER_SECOND));

export const clock = (total) => {
  const s = Math.max(0, Math.floor(total));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

export const span = (tr, total, locale) => {
  const minutes = Math.max(1, Math.floor(total / 60));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return tr("time.m", { m }, locale);
  return m ? tr("time.hm", { h, m }, locale) : tr("time.h", { h }, locale);
};

export const progress = (item) => {
  const runtime = seconds(item?.RunTimeTicks);
  const position = seconds(item?.UserData?.PlaybackPositionTicks);
  if (!runtime || !position || position >= runtime) return null;
  return { position, runtime, left: runtime - position, fraction: position / runtime };
};

export const lang = (code) => {
  const raw = String(code || "").toLowerCase();
  if (!raw || raw === "und") return "";
  return LANGS[raw] || raw.slice(0, 3).toUpperCase();
};

export const videoLabel = (stream) => {
  if (!stream) return "";
  const height = Number(stream.Height) || 0;
  const width = Number(stream.Width) || 0;
  const res = width >= 3200 || height >= 2000 ? "4K" : height >= 1400 ? "1440p" : height >= 1000 || width >= 1900 ? "1080p" : height >= 700 ? "720p" : height ? `${height}p` : "";
  const codec = CODECS[String(stream.Codec || "").toLowerCase()] || String(stream.Codec || "").toUpperCase();
  const hdr = /hdr|dovi|hlg/i.test(String(stream.VideoRangeType || stream.VideoRange || "")) && !/sdr/i.test(String(stream.VideoRangeType || "")) ? "HDR" : "";
  return [res, codec, hdr].filter(Boolean).join(" ");
};

export const audioLabel = (stream) => {
  if (!stream) return "";
  const layout = String(stream.ChannelLayout || "").replace(/\(.*\)/, "").trim();
  const channels = Number(stream.Channels) || 0;
  const shape = /^\d\.\d$/.test(layout) ? layout : channels >= 8 ? "7.1" : channels >= 6 ? "5.1" : channels === 2 ? "2.0" : channels === 1 ? "1.0" : "";
  return [lang(stream.Language), shape].filter(Boolean).join(" ");
};

export const dayLabel = (tr, iso, locale, now = Date.now()) => {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  const loc = safeLocale(locale);
  const startOf = (ms) => {
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const days = Math.round((startOf(now) - startOf(at)) / DAY_MS);
  if (days <= 0) return tr("when.today", {}, locale);
  if (days === 1) return tr("when.yesterday", {}, locale);
  if (days < 7) return esc(new Intl.DateTimeFormat(loc, { weekday: "long" }).format(at));
  return esc(new Intl.DateTimeFormat(loc, { day: "numeric", month: "short" }).format(at));
};

export const monthLabel = (iso, locale) => {
  const at = Date.parse(iso);
  return Number.isFinite(at) ? esc(new Intl.DateTimeFormat(safeLocale(locale), { month: "long", timeZone: "UTC" }).format(at)) : "";
};

export const timeLabel = (iso, locale) => {
  const at = Date.parse(iso);
  return Number.isFinite(at) ? esc(new Intl.DateTimeFormat(safeLocale(locale), { hour: "2-digit", minute: "2-digit" }).format(at)) : "";
};

export const yearOf = (iso) => {
  const y = Number(String(iso || "").slice(0, 4));
  return y > 1800 ? y : null;
};

export const bytes = (n, locale) => {
  const tb = (Number(n) || 0) / 1e12;
  const digits = tb >= 100 ? 0 : 1;
  return new Intl.NumberFormat(safeLocale(locale), { maximumFractionDigits: digits, minimumFractionDigits: tb >= 100 ? 0 : 1 }).format(tb);
};

export const list = (values, locale) => {
  const items = values.filter(Boolean);
  if (!items.length) return "";
  try {
    return new Intl.ListFormat(safeLocale(locale), { style: "long", type: "conjunction" }).format(items);
  } catch {
    return items.join(", ");
  }
};

export const plural = (tr, key, count, vars = {}, locale) => {
  let rule = "other";
  try {
    rule = new Intl.PluralRules(safeLocale(locale)).select(Number(count)) === "one" ? "one" : "other";
  } catch {
    rule = Number(count) === 1 ? "one" : "other";
  }
  return tr(`${key}.${rule}`, { count, ...vars }, locale);
};
