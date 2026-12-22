import { SLOT_POSITIONS, esc, fold, localize, makeT, queryLocale, tKey, widget } from "./_kit/kit.js";

const NS = "trankil-metronome-slot";
const KIND = "metronome";
export const BPM = { min: 20, max: 220, initial: 92 };
export const SIGNATURES = ["2/4", "3/4", "4/4", "5/4", "6/8", "7/8"];
const DEFAULT_SIGNATURE = "4/4";
export const MARKINGS = [
  [40, "Grave"],
  [60, "Largo"],
  [66, "Larghetto"],
  [76, "Adagio"],
  [108, "Andante"],
  [120, "Moderato"],
  [156, "Allegro"],
  [176, "Vivace"],
  [200, "Presto"],
  [Infinity, "Prestissimo"],
];

const KEYWORD = /^(?:metronome|metronomes|metronom|metronomo|metrnome|metronone)$/;
const FILLER = /^(?:online|free|for|the|with|noires?|gratuit|gratuitement|en|ligne|bpm|at|a|pour|de|du|d'un|un|une|le|la|avec|tempo|battements?|beats?|par|per|minute|min|pulsations?|piano|guitare|guitar|batterie|drums?|violon|violin|basse|bass|musique|music|chant|ukulele|simple|virtuel|virtual)$/;
const TAP = /^(?:tap\s+tempo|tempo\s+tap(?:per)?|bpm\s+tap(?:per)?|tap\s+bpm|bpm\s+counter|(?:taper|tapoter|trouver|calculer|mesurer)\s+(?:le\s+)?(?:tempo|bpm)|compteur\s+(?:de\s+)?(?:bpm|tempo))$/;
const FRENCH = /(?:^|\s)(?:gratuit|gratuitement|en\s+ligne|a|pour|de|du|d'un|un|une|le|la|avec|battements?|par|pulsations?|guitare|batterie|violon|basse|musique|chant|virtuel|temps|valse|taper|tapoter|trouver|calculer|mesurer|compteur)(?=\s|$)/;
const ACCENTED = /métr[oô]nome|metrônome/i;
const WALTZ = /^(?:valse|waltz)$/;
const MARKING_BPM = {
  grave: 35, largo: 50, larghetto: 63, adagio: 70, andante: 92, moderato: 112, allegro: 132, vivace: 164, presto: 184,
  prestissimo: 208,
};

export const markingFor = (bpm) => MARKINGS.find(([limit]) => bpm < limit)[1];

export const parseQuery = (query) => {
  const raw = String(query || "").trim().replace(/\s+/g, " ");
  const q = fold(raw).replace(/\s*[?!.]+$/, "");
  if (!q || q.length > 60) return null;
  const lang = ACCENTED.test(raw.normalize("NFC")) || FRENCH.test(q) ? "fr" : "";
  if (TAP.test(q)) return { bpm: BPM.initial, signature: DEFAULT_SIGNATURE, lang };
  const tokens = q
    .replace(/(\d)\s*\/\s*(\d)/g, "$1/$2")
    .replace(/(\d)(bpm)\b/g, "$1 $2")
    .replace(/\b(\d{1,2})\s+temps\b/g, "$1/4")
    .replace(/\b(?:a|en)\s+(?=\d{1,2}\/\d)/g, "")
    .split(" ");
  if (!tokens.some((t) => KEYWORD.test(t))) return null;
  let bpm = null;
  let signature = null;
  for (const token of tokens) {
    if (KEYWORD.test(token) || FILLER.test(token)) continue;
    if (/^\d{2,3}$/.test(token) && bpm === null) {
      bpm = Number(token);
      continue;
    }
    if (MARKING_BPM[token] && bpm === null) {
      bpm = MARKING_BPM[token];
      continue;
    }
    if (WALTZ.test(token) && signature === null) {
      signature = "3/4";
      continue;
    }
    const sig = token.match(/^(\d{1,2})\/(2|4|8|16)$/);
    if (sig && signature === null && Number(sig[1]) >= 1 && Number(sig[1]) <= 12) {
      signature = `${Number(sig[1])}/${sig[2]}`;
      continue;
    }
    return null;
  }
  if (bpm !== null && (bpm < BPM.min || bpm > BPM.max)) return null;
  return { bpm: bpm ?? BPM.initial, signature: signature ?? DEFAULT_SIGNATURE, lang };
};

const _fill = (bpm) => `${(((bpm - BPM.min) / (BPM.max - BPM.min)) * 100).toFixed(1)}%`;

const _render = (tr, { bpm, signature }, locale) => {
  const beats = Number(signature.split("/")[0]);
  const dots = Array.from({ length: beats }, (_, i) => `<span class="tk-met-dot${i === 0 ? " tk-on" : ""}"></span>`).join("");
  const marks = MARKINGS.map(([limit, name]) => `${limit === Infinity ? "" : limit}:${name}`).join(",");
  const body = `<div class="tk-row tk-met-top" data-start="${tr("start", {}, locale)}" data-stop="${tr("stop", {}, locale)}" data-mark-tpl="${tr("marking", { marking: "{marking}" }, locale)}" data-marks="${esc(marks)}">
  <div><p class="tk-big tk-met-bpm">${bpm}</p><p class="tk-m tk-met-mark">${tr("marking", { marking: markingFor(bpm) }, locale)}</p></div>
  <div class="tk-row tk-met-dots" aria-hidden="true">${dots}</div>
</div>
<input type="range" class="tk-met-slider" min="${BPM.min}" max="${BPM.max}" step="1" value="${bpm}" aria-label="${tr("tempo", {}, locale)}" style="--tk-met-fill: ${_fill(bpm)}">
<div class="tk-row tk-met-actions"><button type="button" class="tk-btn tk-met-go" data-met-toggle aria-pressed="false">${tKey(NS, "start")}</button><button type="button" class="tk-chip tk-met-chip" data-met-sig aria-label="${tr("signature", {}, locale)}">${esc(signature.replace("/", " / "))}</button><button type="button" class="tk-chip tk-met-chip" data-met-tap>${tKey(NS, "tap")}</button></div>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    body,
    data: { bpm, signature, signatures: SIGNATURES.join(" ") },
  });
};

export const slot = {
  name: "Trankil · Metronome",
  description: "A metronome with tap tempo, played by your browser.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    try {
      const locale = queryLocale(parsed.lang, context?.locale);
      return { html: localize(this, _render(makeT(this, NS), parsed, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
