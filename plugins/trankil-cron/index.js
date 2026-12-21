import { SLOT_POSITIONS, esc, fold, localize, makeT, queryLocale, source, tKey, widget } from "./_kit/kit.js";
import { FIELDS, nextRuns, parseCron } from "./lib/cron.js";
import { describeCron } from "./lib/describe.js";

const NS = "trankil-cron-slot";
const KIND = "cron";
const RUN_COUNT = 3;
const MAN_URL = "https://man7.org/linux/man-pages/man5/crontab.5.html";
const KEYWORD = "(?:cron|crontab)(?:\\s+(?:expression|schedule|job|syntax))?";
const FR_KEYWORD =
  "(?:(?:expression|syntaxe|planification|tache|taches|ligne|regle|format|signification|traduction|explication)\\s+(?:de\\s+|d'\\s*|du\\s+)?(?:la\\s+)?(?:cron|crontab)|(?:cron|crontab)\\s+(?:en\\s+clair|en\\s+francais|signification|explication|traduction))";
const ASK =
  /^(?:(?:que|qu'est-ce\s+que)\s+(?:signifie|veut\s+dire|fait)|c'est\s+quoi|explique(?:r|z)?(?:\s*-?\s*moi)?|tradui(?:re|s|sez)|traduction(?:\s+de)?|signification(?:\s+de)?|decoder|decode|lire)\s+(?:(?:l'|la\s+|le\s+|cette\s+|ce\s+)?(?:expression\s+|ligne\s+|planification\s+)?(?:cron(?:tab)?\s+)?)?/;
const FR_TAIL = /\s+(?:en\s+clair|en\s+francais|signification|ca\s+veut\s+dire\s+quoi|veut\s+dire\s+quoi|c'est\s+quoi)$/;
const PREFIXED = new RegExp(`^${KEYWORD}\\s*[:=]?\\s+(.+)$`, "i");
const SUFFIXED = new RegExp(`^(.+?)\\s+${KEYWORD}$`, "i");
const FR_PREFIXED = new RegExp(`^${FR_KEYWORD}\\s*[:=]?\\s+(.+)$`);
const FR_SUFFIXED = new RegExp(`^(.+?)\\s+(?:en\\s+)?${FR_KEYWORD}$`);
const QUOTES = /^[`'"“”‘’«»]+|[`'"“”‘’«»]+$/g;

const _unquote = (s) => s.trim().replace(QUOTES, "").trim();

const _looksBare = (expr) => {
  const parts = expr.split(" ");
  return parts.length === FIELDS.length && (expr.includes("*/") || parts.some((p, i) => p === "*" && parts[i + 1] === "*"));
};

const _withLang = (parsed, lang) => (parsed ? { ...parsed, lang } : null);

export const parseQuery = (query) => {
  const text = String(query || "").trim().replace(/\s+/g, " ").replace(/\s*\?$/, "");
  const folded = fold(text);
  const fr = folded.match(FR_PREFIXED)?.[1] ?? folded.match(FR_SUFFIXED)?.[1];
  if (fr) return _withLang(parseCron(_unquote(fr)), "fr");
  const asked = folded.match(ASK);
  const tail = folded.match(FR_TAIL);
  if (asked || tail) {
    const rest = folded.slice(asked ? asked[0].length : 0, tail ? tail.index : undefined).trim();
    const keyed = rest.match(PREFIXED)?.[1] ?? rest.match(SUFFIXED)?.[1];
    const expr = _unquote(keyed ?? rest);
    return keyed || /\bcron/.test(asked?.[0] || "") || _looksBare(expr) ? _withLang(parseCron(expr), "fr") : null;
  }
  const keyed = text.match(PREFIXED)?.[1] ?? text.match(SUFFIXED)?.[1];
  if (keyed) return _withLang(parseCron(_unquote(keyed)), /[«»]/.test(keyed) ? "fr" : undefined);
  const bare = _unquote(text);
  return _looksBare(bare) ? parseCron(bare) : null;
};

const _rawT = (slot) => (key, vars, locale) => {
  const full = `${NS}.${key}`;
  return typeof slot?.t === "function" ? slot.t(full, vars, locale) : full;
};

const _runFmt = (locale) =>
  new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  });

const _sets = ({ fields }) => ({
  minute: fields.minute.values.join(","),
  hour: fields.hour.values.join(","),
  dom: fields.dom.values.join(","),
  month: fields.month.values.join(","),
  dow: fields.dow.values.join(","),
  or: fields.dom.starLike || fields.dow.starLike ? "0" : "1",
  count: RUN_COUNT,
});

export const renderCron = (slot, parsed, locale, now = new Date()) => {
  const tr = makeT(slot, NS);
  const runs = nextRuns(parsed, now, RUN_COUNT);
  const fmt = _runFmt(locale);
  const items = runs.length
    ? runs.map((d) => `<li><time datetime="${esc(d.toISOString())}">${esc(fmt.format(d))}</time></li>`).join("")
    : `<li>${tr("never", undefined, locale)}</li>`;
  const attrs = Object.entries(_sets(parsed))
    .map(([k, v]) => ` data-${k}="${esc(v)}"`)
    .join("");
  const expanded = parsed.macro
    ? `<p class="tk-m tk-mono">${esc(parsed.macro)} = ${esc(Object.values(parsed.fields).map((f) => f.raw).join(" "))}</p>`
    : "";
  const body = `<pre class="tk-code tk-cron-expr">${esc(parsed.expr)}</pre>${expanded}
<p class="tk-cron-say">${esc(describeCron(parsed, _rawT(slot), locale))}</p>
<div><p class="tk-lab">${tKey(NS, "next")}</p><ol class="tk-mono tk-cron-runs" data-never="${tr("never", undefined, locale)}"${attrs}>${items}</ol></div>`;
  const tz = `<span class="tk-cron-tz" data-local="${tr("localZone", undefined, locale)}">${tKey(NS, "utc")}</span>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: { locale },
    body,
    src: source({
      names: [tKey(NS, "source")],
      actionHtml: `<span>${tz} · <a href="${MAN_URL}" target="_blank" rel="noopener noreferrer">crontab(5)</a></span>`,
    }),
  });
};

export const slot = {
  name: "Trankil · Cron",
  description: "Explains a cron expression in plain words and lists its next runs, computed locally.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      return { html: localize(this, renderCron(this, parsed, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
