const CARD = '.tk-w[data-tk="cron"]';
const LOOKAHEAD_DAYS = 366 * 8;

const _set = (raw) => String(raw || "").split(",").filter(Boolean).map(Number);

const _runs = (el) => {
  const minutes = _set(el.dataset.minute);
  const hours = _set(el.dataset.hour);
  const dom = new Set(_set(el.dataset.dom));
  const months = new Set(_set(el.dataset.month));
  const dow = new Set(_set(el.dataset.dow));
  const either = el.dataset.or === "1";
  const count = Number(el.dataset.count) || 3;
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes() + 1);
  const day = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const runs = [];
  for (let i = 0; i < LOOKAHEAD_DAYS && runs.length < count; i++, day.setDate(day.getDate() + 1)) {
    const domOk = dom.has(day.getDate());
    const dowOk = dow.has(day.getDay());
    if (!months.has(day.getMonth() + 1) || !(either ? domOk || dowOk : domOk && dowOk)) continue;
    for (const h of hours) {
      for (const m of minutes) {
        const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
        if (at < start || at.getHours() !== h) continue;
        runs.push(at);
        if (runs.length === count) return runs;
      }
    }
  }
  return runs;
};

const _localize = (card) => {
  if (card.dataset.local) return;
  card.dataset.local = "1";
  const list = card.querySelector(".tk-cron-runs");
  if (!list) return;
  try {
    const fmt = new Intl.DateTimeFormat(card.dataset.locale || document.documentElement.lang || undefined, {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    const runs = _runs(list);
    list.replaceChildren(
      ...(runs.length ? runs : [null]).map((d) => {
        const li = document.createElement("li");
        if (!d) {
          li.textContent = list.dataset.never || "";
          return li;
        }
        const time = document.createElement("time");
        time.dateTime = d.toISOString();
        time.textContent = fmt.format(d);
        li.append(time);
        return li;
      }),
    );
    const tz = card.querySelector(".tk-cron-tz");
    if (tz?.dataset.local) {
      tz.textContent = tz.dataset.local;
      tz.title = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    }
  } catch (err) {
    console.debug("[trankil-cron] local times failed", err);
  }
};

const _scan = (root) => {
  if (root.matches?.(CARD)) _localize(root);
  for (const card of root.querySelectorAll?.(CARD) ?? []) _localize(card);
};

new MutationObserver((records) => {
  for (const record of records) for (const node of record.addedNodes) if (node.nodeType === 1) _scan(node);
}).observe(document.documentElement, { childList: true, subtree: true });

_scan(document);
