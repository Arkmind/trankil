const MAX_LISTED_TIMES = 6;
const MAX_LISTED_MINUTES = 12;
const MAX_DURING_HOURS = 3;
const MIN_RUN = 3;

const _single = (f) => f.terms.length === 1 && f.terms[0].type === "value";
const _valuesOnly = (f) => f.terms.every((t) => t.type === "value");
const _range = (f) => f.terms.length === 1 && f.terms[0].type === "range";

const _stepAll = (f, min, max) =>
  f.terms.length === 1 && f.terms[0].type === "step" && f.terms[0].from === min && f.terms[0].to >= max;

const _contiguous = (values) => values.length >= MIN_RUN && values.every((v, i) => i === 0 || v === values[i - 1] + 1);

export const describeCron = (parsed, tr, locale) => {
  const listFmt = new Intl.ListFormat(locale, { style: "long", type: "conjunction" });
  const timeFmt = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" });
  const dayFmt = new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" });
  const monthFmt = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" });

  const list = (items) => listFmt.format(items.map(String));
  const time = (h, m) => timeFmt.format(Date.UTC(2024, 0, 1, h, m));
  const weekday = (d) => dayFmt.format(Date.UTC(2023, 0, 1 + (d % 7)));
  const month = (m) => monthFmt.format(Date.UTC(2024, m - 1, 1));

  const term = (t, min, max) => {
    if (t.type === "value") return String(t.from);
    if (t.type === "range") return tr("term.range", { from: t.from, to: t.to }, locale);
    if (t.from === min && t.to >= max) return tr("term.every", { n: t.step }, locale);
    return tr("term.everyBetween", { n: t.step, from: t.from, to: t.to }, locale);
  };
  const fieldText = (f, min, max) => list(f.terms.map((t) => term(t, min, max)));

  const { minute: M, hour: H, dom: DM, month: MO, dow: DW } = parsed.fields;
  let specific = false;

  const timePhrase = () => {
    const n = M.terms[0]?.step;
    if (M.star && H.star) return tr("time.everyMinute", undefined, locale);
    if (_stepAll(M, 0, 59) && H.star) return tr("time.everyNMinutes", { n }, locale);
    if (_valuesOnly(M) && H.star) {
      if (M.values.length === 1 && M.values[0] === 0) return tr("time.hourly", undefined, locale);
      return M.values.length === 1
        ? tr("time.hourlyAtMinute", { minute: M.values[0] }, locale)
        : tr("time.hourlyAtMinutes", { minutes: list(M.values) }, locale);
    }
    if (_valuesOnly(M) && _valuesOnly(H) && M.values.length * H.values.length <= MAX_LISTED_TIMES) {
      specific = true;
      const times = H.values.flatMap((h) => M.values.map((m) => time(h, m)));
      return tr("time.at", { times: list(times) }, locale);
    }
    if (_single(M) && _stepAll(H, 0, 23)) {
      const step = H.terms[0].step;
      return M.values[0] === 0
        ? tr("time.everyNHours", { n: step }, locale)
        : tr("time.everyNHoursAt", { n: step, minute: M.values[0] }, locale);
    }
    if (_range(H)) {
      const { from, to } = H.terms[0];
      if (M.star) return tr("time.everyMinuteBetween", { from: time(from, 0), to: time(to, 59) }, locale);
      if (_stepAll(M, 0, 59)) return tr("time.everyNMinutesBetween", { n, from: time(from, 0), to: time(to, 59) }, locale);
      if (_single(M)) return tr("time.hourlyBetween", { from: time(from, M.values[0]), to: time(to, M.values[0]) }, locale);
    }
    if (_valuesOnly(H) && H.values.length <= MAX_DURING_HOURS) {
      const hours = list(H.values.map((h) => `${time(h, 0)}–${time(h, 59)}`));
      if (M.star) return tr("time.everyMinuteDuring", { hours }, locale);
      if (_stepAll(M, 0, 59)) return tr("time.everyNMinutesDuring", { n, hours }, locale);
    }
    if (!M.star && M.values.length * H.values.length <= MAX_LISTED_TIMES) {
      specific = true;
      return tr("time.at", { times: list(H.values.flatMap((h) => M.values.map((m) => time(h, m)))) }, locale);
    }
    if (H.star) {
      const minutes = M.values.length <= MAX_LISTED_MINUTES ? list(M.values) : fieldText(M, 0, 59);
      return tr("time.hourlyAtMinutes", { minutes }, locale);
    }
    return tr("time.generic", { minutes: fieldText(M, 0, 59), hours: fieldText(H, 0, 23) }, locale);
  };

  const dowPhrase = () => {
    if (DW.star || DW.values.length === 7) return "";
    const ordered = [...DW.values].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    const idx = ordered.map((d) => (d + 6) % 7);
    if (_contiguous(idx)) return tr("date.dowRange", { from: weekday(ordered[0]), to: weekday(ordered[ordered.length - 1]) }, locale);
    return tr("date.dowList", { days: list(ordered.map(weekday)) }, locale);
  };

  const domPhrase = () => {
    if (DM.star || DM.values.length === 31) return "";
    if (_stepAll(DM, 1, 31)) return tr("date.domEvery", { n: DM.terms[0].step }, locale);
    if (_contiguous(DM.values)) return tr("date.domRange", { from: DM.values[0], to: DM.values[DM.values.length - 1] }, locale);
    if (DM.values.length === 1) return DM.values[0] === 1 ? tr("date.domFirst", undefined, locale) : tr("date.domOne", { day: DM.values[0] }, locale);
    return tr("date.domList", { days: list(DM.values) }, locale);
  };

  const monthPhrase = () => {
    if (MO.star || MO.values.length === 12) return "";
    if (_stepAll(MO, 1, 12)) return tr("date.monthEvery", { n: MO.terms[0].step }, locale);
    if (_contiguous(MO.values)) return tr("date.monthRange", { from: month(MO.values[0]), to: month(MO.values[MO.values.length - 1]) }, locale);
    return tr("date.monthList", { months: list(MO.values.map(month)) }, locale);
  };

  const parts = [timePhrase()];
  const dom = domPhrase();
  const dow = dowPhrase();
  if (dom && dow && !DM.starLike && !DW.starLike) parts.push(tr("date.either", { a: dom, b: dow }, locale));
  else parts.push(dom, dow);
  parts.push(monthPhrase());
  const days = parts.slice(1).filter(Boolean);
  if (!days.length && specific) days.push(tr("date.daily", undefined, locale));
  return [parts[0], ...days].join(", ");
};
