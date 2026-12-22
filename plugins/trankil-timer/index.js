import { SLOT_POSITIONS, chip, esc, fold, localize, queryLocale, tKey, widget } from "./_kit/kit.js";

const NS = "trankil-timer-slot";
const KIND = "timer";
const MAX_SECONDS = 24 * 60 * 60;
const DEFAULT_TIMER = 5 * 60;
const POMODORO = { focus: 25 * 60, short: 5 * 60, long: 15 * 60, rounds: 4 };
const RING_RADIUS = 52;
export const RING = +(2 * Math.PI * RING_RADIUS).toFixed(2);
const MODES = ["timer", "stopwatch", "pomodoro"];

const UNITS = {
  h: 3600, hr: 3600, hrs: 3600, hour: 3600, hours: 3600, heure: 3600, heures: 3600,
  m: 60, mn: 60, min: 60, mins: 60, minute: 60, minutes: 60,
  s: 1, sec: 1, secs: 1, second: 1, seconds: 1, seconde: 1, secondes: 1,
};
const NEXT_UNIT = { 3600: 60, 60: 1 };

const NUMBER_WORDS = {
  un: 1, une: 1, a: 1, an: 1, one: 1, deux: 2, two: 2, trois: 3, three: 3, quatre: 4, four: 4, cinq: 5, five: 5, six: 6,
  sept: 7, seven: 7, huit: 8, eight: 8, neuf: 9, nine: 9, dix: 10, ten: 10, douze: 12, twelve: 12, quinze: 15,
  fifteen: 15, vingt: 20, twenty: 20, "vingt-cinq": 25, "twenty-five": 25, trente: 30, thirty: 30, quarante: 40,
  forty: 40, "quarante-cinq": 45, "forty-five": 45, cinquante: 50, fifty: 50, soixante: 60, sixty: 60, "quatre-vingt-dix": 90,
};
const NUMBER_PATTERN = new RegExp(`(^|\\s)(${Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length).join("|")})(?=\\s+(?:h|hr|hrs|hours?|heures?|mn|mins?|minutes?|s|secs?|seconds?|secondes?)\\b)`, "g");

const UNIT_WORDS = Object.keys(UNITS).sort((a, b) => b.length - a.length).join("|");
const PART = `\\d+(?:[.,]\\d+)?\\s*-?\\s*(?:${UNIT_WORDS})`;
const DURATION = `(?:\\d{1,2}:\\d{2}(?::\\d{2})?|\\d+\\s*h\\s*\\d{1,2}|${PART}(?:\\s*(?:,|and|et)?\\s*(?:${PART}|\\d{1,2}$))*)`;

const TIMER_WORD = "(?:timer|minuteur|minuterie|minutteur|countdown|compte\\s+a\\s+rebours|decompte)";
const STOPWATCH_WORD = "(?:stopwatch|stop\\s+watch|chronometer|chronometre|chrono)";
const POMODORO_WORD = "(?:pomodoro(?:\\s+timer)?|(?:minuteur|timer|minuterie)\\s+pomodoro|focus\\s+timer|technique\\s+pomodoro\\s+minuteur)";
const VERB = "(?:(?:set|start)\\s+(?:a\\s+|an\\s+|the\\s+)?|(?:mets|met|mettre|lance|lancer|demarre|demarrer|programme|programmer|regle|regler|active|activer|declenche|declencher|fais|faire)(?:-moi|\\s+moi)?\\s+(?:un\\s+|une\\s+|le\\s+|la\\s+)?|(?:un|une|le|la|a|the)\\s+)?";
const ONLINE = "(?:online\\s+|en\\s+ligne\\s+)?";
const EXTRA = "(?:\\s+(?:en\\s+ligne|gratuit|online|free|svp|stp|please))*";
const OF = "(?:\\s+(?:for|of|de|d'|pour|on|a|sur))?";
const REMIND = "(?:(?:alarme|alarm|reveil|sonnerie|rappel|reminder)\\s+|(?:reveille|previens|rappelle|avertis)(?:-moi|\\s+moi)\\s+|wake\\s+me(?:\\s+up)?\\s+|remind\\s+me\\s+)";

const PATTERNS = [
  [new RegExp(`^${VERB}${TIMER_WORD}${OF}\\s*(?<d>${DURATION})${EXTRA}$`), "timer"],
  [new RegExp(`^${VERB}(?<d>${DURATION})\\s+(?:de\\s+)?${TIMER_WORD}${EXTRA}$`), "timer"],
  [new RegExp(`^${VERB}${POMODORO_WORD}${OF}\\s*(?<d>${DURATION})$`), "pomodoro"],
  [new RegExp(`^${REMIND}(?:dans|in)\\s+(?<d>${DURATION})$`), "timer"],
  [new RegExp(`^${VERB}${ONLINE}(?:timer|minuteur|minuterie)${EXTRA}$`), "timer"],
  [new RegExp(`^${VERB}${ONLINE}${STOPWATCH_WORD}${EXTRA}$`), "stopwatch"],
  [new RegExp(`^${VERB}${ONLINE}${POMODORO_WORD}${EXTRA}$`), "pomodoro"],
];

const FRENCH = /(?:^|\s)(?:minuteur|minuterie|minutteur|chronometre|chrono|compte\s+a\s+rebours|decompte|heures?|secondes?|mn|mets|met|mettre|lance|lancer|demarre|demarrer|programme|programmer|regle|regler|active|activer|declenche|declencher|fais|faire|un|une|le|la|de|d'|pour|en\s+ligne|gratuit|reveille|previens|rappelle|avertis|alarme|reveil|sonnerie|rappel|dans|demi|quart|quarts|deux|trois|quatre|cinq|sept|huit|neuf|dix|douze|quinze|vingt|trente|quarante|cinquante|soixante|et|svp|stp)(?=$|[\s'-])/;

const _words = (text) =>
  text
    .replace(/\b(?:une?\s+)?demi-?\s?heure\b/g, "30 min")
    .replace(/\b(?:a\s+|an\s+)?half\s+(?:an\s+)?hour\b/g, "30 min")
    .replace(/\btrois\s+quarts?\s+d'heure\b/g, "45 min")
    .replace(/\b(?:un\s+)?quart\s+d'heure\b/g, "15 min")
    .replace(/\b(?:a\s+)?quarter\s+(?:of\s+an\s+)?hour\b/g, "15 min")
    .replace(/\b(\d+)\s*(?:heures?|h)\s+et\s+demie\b/g, "$1 h 30")
    .replace(/\b(\d+)\s*(?:minutes?|min)\s+et\s+demie\b/g, "$1 min 30 s")
    .replace(/\b(\d+)\s*(?:hours?)\s+and\s+a\s+half\b/g, "$1 h 30")
    .replace(/\b(\d+)\s*(?:minutes?|mins?)\s+and\s+a\s+half\b/g, "$1 min 30 s")
    .replace(/\b(\d+)\s+and\s+a\s+half\s+(hours?|minutes?|mins?)\b/g, (_, n, unit) => (unit.startsWith("h") ? `${n} h 30` : `${n} min 30 s`))
    .replace(NUMBER_PATTERN, (_, sep, word) => `${sep}${NUMBER_WORDS[word]}`);

export const parseDuration = (raw) => {
  const t = _words(fold(raw));
  let seconds = null;
  const clock = t.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  const compact = t.match(/^(\d+)\s*h\s*(\d{1,2})$/);
  if (clock) {
    const [a, b, c] = clock.slice(1).map((v) => (v === undefined ? undefined : Number(v)));
    if (b > 59 || (c !== undefined && c > 59)) return null;
    seconds = c === undefined ? a * 60 + b : a * 3600 + b * 60 + c;
  } else if (compact) {
    if (Number(compact[2]) > 59) return null;
    seconds = Number(compact[1]) * 3600 + Number(compact[2]) * 60;
  } else {
    const re = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*-?\\s*(${UNIT_WORDS})(?![a-z])`, "g");
    let total = 0;
    let consumed = "";
    let last = 0;
    for (const m of t.matchAll(re)) {
      last = UNITS[m[2]];
      total += Number(m[1].replace(",", ".")) * last;
      consumed += m[0];
    }
    let leftover = t.replace(re, "").replace(/(?:^|\s)(?:and|et)(?=\s|$)|,/g, " ").trim();
    const tail = leftover.match(/^\d{1,2}$/);
    if (tail && NEXT_UNIT[last] && Number(tail[0]) < 60) {
      total += Number(tail[0]) * NEXT_UNIT[last];
      leftover = "";
    }
    if (!consumed || leftover) return null;
    seconds = Math.round(total);
  }
  return seconds >= 1 && seconds <= MAX_SECONDS ? seconds : null;
};

export const parseQuery = (query) => {
  const q = _words(fold(query).replace(/\s*[?!.]+$/, ""));
  if (!q || q.length > 60) return null;
  const lang = FRENCH.test(fold(query)) ? "fr" : "";
  for (const [re, mode] of PATTERNS) {
    const m = q.match(re);
    if (!m) continue;
    if (!m.groups?.d) return { mode, seconds: null, lang };
    const seconds = parseDuration(m.groups.d);
    if (seconds !== null) return { mode, seconds, lang };
  }
  return null;
};

export const clock = (seconds) => {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
};

const _rawT = (slot, locale) => (key, vars) => {
  const full = `${NS}.${key}`;
  return typeof slot?.t === "function" ? String(slot.t(full, vars, locale)) : full;
};

const _start = ({ mode, seconds }) => {
  if (mode === "stopwatch") return 0;
  if (mode === "pomodoro") return seconds ?? POMODORO.focus;
  return seconds ?? DEFAULT_TIMER;
};

export const render = (tr, parsed, locale = "") => {
  const { mode, seconds } = parsed;
  const total = _start(parsed);
  const chips = MODES.map((m) => chip(tKey(NS, `modes.${m}`), { on: m === mode, data: { mode: m } })).join("");
  const sub = mode === "pomodoro" ? tr("focus", { n: 1, rounds: POMODORO.rounds }) : tr("ready");
  const body = `<div class="tk-wrap" role="group" aria-label="${tKey(NS, "modeGroup")}">${chips}</div>
<div class="tk-row tk-timer-face">
  <svg class="tk-timer-ring" width="120" height="120" viewBox="0 0 120 120" role="img" aria-label="${esc(tr("aria", { mode: tr(`modes.${mode}`), percent: 0 }))}"><circle class="tk-timer-track" cx="60" cy="60" r="${RING_RADIUS}"/><circle class="tk-timer-arc" cx="60" cy="60" r="${RING_RADIUS}" transform="rotate(-90 60 60)" stroke-dasharray="${RING} ${RING}"/></svg>
  <div class="tk-timer-read">
    <p class="tk-big tk-timer-time" role="timer">${esc(clock(total))}</p>
    <p class="tk-m tk-timer-sub" aria-live="polite">${esc(sub)}</p>
  </div>
</div>
<div class="tk-timer-actions">
  <button type="button" class="tk-btn" data-act="toggle">${tKey(NS, "start")}</button>
  <button type="button" class="tk-chip tk-timer-reset" data-act="reset">${tKey(NS, "reset")}</button>
</div>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: {
      mode,
      state: "idle",
      timer: mode === "timer" ? total : DEFAULT_TIMER,
      focus: mode === "pomodoro" ? total : POMODORO.focus,
      short: POMODORO.short,
      long: POMODORO.long,
      rounds: POMODORO.rounds,
      round: 1,
      phase: "focus",
      total,
      auto: seconds !== null && mode !== "stopwatch" ? "1" : undefined,
      locale: locale || undefined,
      "l-start": tr("start"),
      "l-pause": tr("pause"),
      "l-resume": tr("resume"),
      "l-restart": tr("restart"),
      "t-ready": tr("ready"),
      "t-rings": tr("rings", { time: "{time}" }),
      "t-paused": tr("paused"),
      "t-done": tr("done"),
      "t-started": tr("started", { time: "{time}" }),
      "t-focus": tr("focus", { n: "{n}", rounds: "{rounds}" }),
      "t-short": tr("shortBreak"),
      "t-long": tr("longBreak"),
      "t-aria": tr("aria", { mode: "{mode}", percent: "{percent}" }),
      "t-aria-sw": tr("ariaStopwatch", { time: "{time}" }),
      "m-timer": tr("modes.timer"),
      "m-pomodoro": tr("modes.pomodoro"),
    },
    body,
  });
};

export const slot = {
  name: "Trankil · Timer",
  description: "A timer, a stopwatch and a pomodoro that run in your browser and ring softly.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    try {
      const locale = queryLocale(parsed.lang, context?.locale);
      return { html: localize(this, render(_rawT(this, locale), parsed, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
