const CARD = '.tk-w[data-tk="clock"]';
const DAY_START = 9 * 60;
const DAY_END = 22 * 60;
const STEP = 15;
const VISIBLE_REFS = 2;

let _timer = null;

const _lang = (card) => card?.dataset.locale || document.documentElement.lang || undefined;

const _youZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
};

const _offset = (tz, date) => {
  if (!tz) return -date.getTimezoneOffset();
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    })
      .formatToParts(date)
      .map((x) => [x.type, x.value]),
  );
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
  return Math.round((asUtc - Math.floor(date.getTime() / 60000) * 60000) / 60000);
};

const _fmt = (lang, opts, tz) => new Intl.DateTimeFormat(lang, tz ? { ...opts, timeZone: tz } : opts);

const _hour = (lang) => (new Intl.DateTimeFormat(lang, { hour: "numeric" }).resolvedOptions().hour12 ? "numeric" : "2-digit");

const _clockText = (lang, tz, date) => _fmt(lang, { hour: _hour(lang), minute: "2-digit" }, tz).format(date);

const _dayMinutes = (lang, minutes) =>
  _fmt(lang, { hour: "numeric", minute: "2-digit" }, "UTC").format(Date.UTC(2000, 0, 1, Math.floor(minutes / 60), minutes % 60));

const _unit = (lang, value, unit) => new Intl.NumberFormat(lang, { style: "unit", unit, unitDisplay: "long" }).format(value);

const _hours = (lang, minutes) => {
  const h = Math.floor(Math.abs(minutes) / 60);
  const m = Math.abs(minutes) % 60;
  return [h ? _unit(lang, h, "hour") : "", m ? _unit(lang, m, "minute") : ""].filter(Boolean).join(" ");
};

const _callWindow = (diff) => {
  let best = null;
  let run = null;
  for (let t = DAY_START; t <= DAY_END; t += STEP) {
    const there = (((t + diff) % 1440) + 1440) % 1440;
    if (there >= DAY_START && there <= DAY_END) {
      run = run ? { from: run.from, to: t } : { from: t, to: t };
      if (!best || run.to - run.from > best.to - best.from) best = run;
    } else {
      run = null;
    }
  }
  return best && best.to > best.from ? best : null;
};

function _tick(card, now = new Date()) {
  const lang = _lang(card);
  for (const el of card.querySelectorAll('[data-clock="time"]')) el.textContent = _clockText(lang, el.dataset.tz, now);
  for (const el of card.querySelectorAll('[data-clock="date"]')) {
    el.textContent = _fmt(lang, { weekday: "long", day: "numeric", month: "long" }, el.dataset.tz).format(now);
  }
  const you = card.querySelector('[data-clock="you"]');
  if (you) you.textContent = _clockText(lang, _youZone(), now);
}

function _compare(card, now = new Date()) {
  const lang = _lang(card);
  const zone = _youZone();
  const mine = _offset(zone, now);
  const diff = _offset(card.dataset.tz, now) - mine;
  const rel = card.querySelector(".tk-clock-rel");
  if (rel) {
    const tpl = diff === 0 ? rel.dataset.same : diff > 0 ? rel.dataset.ahead : rel.dataset.behind;
    rel.textContent = ` · ${String(tpl || "").replace("{d}", _hours(lang, diff))}`;
    rel.hidden = false;
  }
  let shown = 0;
  for (const panel of card.querySelectorAll(".tk-clock-ref")) {
    const same = _offset(panel.dataset.tz, now) === mine;
    panel.hidden = same || shown >= VISIBLE_REFS;
    if (!panel.hidden) shown += 1;
  }
  const youPanel = card.querySelector(".tk-clock-you");
  if (youPanel) youPanel.hidden = false;
  const call = card.querySelector(".tk-clock-call");
  if (!call) return;
  if (diff === 0) {
    call.hidden = true;
    return;
  }
  const win = _callWindow(diff);
  call.textContent = win
    ? String(call.dataset.tpl || "").replace("{from}", _dayMinutes(lang, win.from)).replace("{to}", _dayMinutes(lang, win.to))
    : String(call.dataset.none || "");
  call.hidden = false;
}

function _setup(card) {
  if (card.dataset.ready) return;
  card.dataset.ready = "1";
  _tick(card);
  _compare(card);
  _schedule();
}

function _all() {
  return [...document.querySelectorAll(CARD)];
}

function _schedule() {
  if (_timer) return;
  const run = () => {
    const cards = _all();
    if (!cards.length) {
      _timer = null;
      return;
    }
    const now = new Date();
    for (const card of cards) {
      _tick(card, now);
      _compare(card, now);
    }
    _timer = setTimeout(run, 60000 - (Date.now() % 60000) + 50);
  };
  _timer = setTimeout(run, 60000 - (Date.now() % 60000) + 50);
}

function _scan() {
  for (const card of document.querySelectorAll(`${CARD}:not([data-ready])`)) _setup(card);
}

new MutationObserver(_scan).observe(document.documentElement, { childList: true, subtree: true });
_scan();
