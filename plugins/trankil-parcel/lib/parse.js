import { fold } from "../_kit/kit.js";

const DOMESTIC = /^\d[A-Z]\d{11}$/;
const S10 = /^[A-Z]{2}(\d{8})(\d)[A-Z]{2}$/;
const S10_WEIGHTS = [8, 6, 4, 2, 3, 5, 9, 7];
const STRONG =
  "ou est|ou en est|ou se trouve|ou en est|numero de suivi|numero du suivi|code de suivi|n° de suivi|no de suivi|lettre suivie|lettre recommandee|la poste|laposte|track my|suivi|suivre|localiser|tracking|track|colis|paquet|envoi|lettre|courrier|recommandee|recommande|colissimo|chronopost|parcel|package";
const WEAK = "etat|statut|numero|num|n°|no|code|de|du|d'|l'|mon|ma|le|la|un|une|my|the";
const LEAD = new RegExp(`^(?<word>${STRONG}|${WEAK})(?:\\s*:\\s*|\\s+|(?<=')\\s*)`);
const TAIL = new RegExp(`(?:\\s*:\\s*|\\s+)(?<word>suivi|colissimo|chronopost|la poste|laposte|colis|tracking|recommande|lettre suivie)$`);
const STRONG_WORD = new RegExp(`^(?:${STRONG})$`);
const ENGLISH = /^(?:track my|tracking|track|parcel|package|my|the|no)$/;
const NEUTRAL = /^(?:colissimo|chronopost|la poste|laposte)$/;
const NUMBER_CHARS = /^[a-z0-9 ]{11,20}$/;

export const s10Valid = (id) => {
  const m = id.match(S10);
  if (!m) return false;
  const sum = [...m[1]].reduce((acc, d, i) => acc + Number(d) * S10_WEIGHTS[i], 0);
  const check = 11 - (sum % 11);
  return Number(m[2]) === (check === 10 ? 0 : check === 11 ? 5 : check);
};

const _words = (text) => {
  const seen = [];
  let rest = text;
  for (let i = 0; i < 8; i++) {
    const m = rest.match(LEAD);
    if (!m) break;
    seen.push(m.groups.word);
    rest = rest.slice(m[0].length);
  }
  for (let i = 0; i < 2; i++) {
    const m = rest.match(TAIL);
    if (!m) break;
    seen.push(m.groups.word);
    rest = rest.slice(0, m.index);
  }
  return { rest, seen };
};

export const parseQuery = (query) => {
  const text = fold(query).replace(/[\s?!.]+$/, "");
  if (!text || text.length > 60) return null;
  const { rest, seen } = _words(text);
  if (!NUMBER_CHARS.test(rest)) return null;
  const id = rest.replace(/ /g, "").toUpperCase();
  const keyword = seen.some((w) => STRONG_WORD.test(w));
  const french = seen.some((w) => !ENGLISH.test(w) && !NEUTRAL.test(w));
  const out = french ? { id, lang: "fr" } : { id };
  if (DOMESTIC.test(id)) return out;
  if (s10Valid(id) && (keyword || id.endsWith("FR"))) return out;
  return null;
};
