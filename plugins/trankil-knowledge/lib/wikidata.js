import { wikiJson } from "./wiki.js";

const API = "https://www.wikidata.org/w/api.php";
const QID = /^Q\d{1,12}$/;
const TIME = /^([+-])(\d{1,16})-(\d{2})-(\d{2})/;
const MAX_LABELS = 50;
const QUALIFIERS = ["P580", "P582", "P585"];

export const isQid = (id) => QID.test(String(id ?? ""));

export const fetchClaims = async (context, qid) => {
  if (!isQid(qid)) return null;
  const data = await wikiJson(context, `${API}?action=wbgetentities&ids=${qid}&props=claims&format=json`);
  return data?.entities?.[qid]?.claims ?? null;
};

export const fetchLabels = async (context, ids, lang) => {
  const list = [...new Set(ids)].filter(isQid).slice(0, MAX_LABELS);
  if (!list.length) return {};
  const languages = lang === "en" ? "en" : `${lang}|en`;
  const data = await wikiJson(
    context,
    `${API}?action=wbgetentities&ids=${list.join("|")}&props=labels&languages=${languages}&languagefallback=1&format=json`,
  );
  const out = {};
  for (const [id, entity] of Object.entries(data?.entities || {})) {
    const labels = entity?.labels || {};
    const label = labels[lang]?.value || labels.en?.value || Object.values(labels)[0]?.value;
    if (label) out[id] = label;
  }
  return out;
};

export const fetchSitelink = async (context, qid, lang) => {
  if (!isQid(qid) || !/^[a-z]{2,3}$/.test(String(lang))) return "";
  const site = `${lang}wiki`;
  const data = await wikiJson(context, `${API}?action=wbgetentities&ids=${qid}&props=sitelinks&sitefilter=${site}&format=json`);
  const title = data?.entities?.[qid]?.sitelinks?.[site]?.title;
  return typeof title === "string" ? title.replace(/ /g, "_") : "";
};

const _slimValue = (value) => {
  if (value && typeof value === "object") {
    if (value.id) return { id: value.id };
    if (value.time) return { time: value.time, precision: value.precision };
    if (value.amount !== undefined) return { amount: value.amount, unit: value.unit };
    if (value.latitude !== undefined) return { latitude: value.latitude, longitude: value.longitude };
    return null;
  }
  return typeof value === "string" ? value : null;
};

export const slimClaims = (claims, props) => {
  const out = {};
  for (const p of props) {
    const list = [];
    for (const s of claims?.[p] || []) {
      if (s?.rank === "deprecated" || s?.mainsnak?.snaktype !== "value") continue;
      const value = _slimValue(s.mainsnak.datavalue?.value);
      if (value === null) continue;
      const q = {};
      for (const qp of QUALIFIERS) {
        const qv = s.qualifiers?.[qp]?.find((x) => x?.datavalue)?.datavalue?.value;
        if (qv) q[qp] = _slimValue(qv);
      }
      list.push({ preferred: s.rank === "preferred", value, q });
    }
    list.sort((a, b) => Number(b.preferred) - Number(a.preferred));
    if (list.length) out[p] = list;
  }
  return out;
};

export const all = (claims, p) => claims?.[p] || [];
export const first = (claims, p) => all(claims, p)[0]?.value ?? null;
export const ids = (claims, p, limit = 3) => all(claims, p).map((s) => s.value?.id).filter(isQid).slice(0, limit);
export const has = (claims, p, id) => all(claims, p).some((s) => s.value?.id === id);

export const parseTime = (value) => {
  const m = TIME.exec(value?.time ?? "");
  if (!m) return null;
  return {
    year: Number(m[2]) * (m[1] === "-" ? -1 : 1),
    month: Number(m[3]),
    day: Number(m[4]),
    precision: Number(value.precision),
  };
};

export const unitId = (value) => String(value?.unit ?? "").match(/\/(Q\d+)$/)?.[1] ?? "";
