const MAX_ROWS = 20000;
const VIDEO_KINDS = new Set(["show", "movie", "livetv", "other"]);

export const parseCsv = (text) => {
  const src = String(text || "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length && rows.length < MAX_ROWS; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  const [head, ...body] = rows;
  const keys = (head || []).map((k) => k.trim());
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? ""])));
};

export const yearInSeedy = (rows, year) => {
  const prefix = `${year}-`;
  const played = (rows || []).filter((r) => String(r.started || "").startsWith(prefix) && VIDEO_KINDS.has(r.kind));
  if (!played.length) return null;
  const minutes = played.reduce((n, r) => n + (Number(r.watched_minutes) || 0), 0);
  const shows = new Map();
  const days = new Map();
  for (const r of played) {
    if (r.kind !== "show" || !r.title) continue;
    shows.set(r.title, (shows.get(r.title) || 0) + (Number(r.watched_minutes) || 0));
    const key = `${r.title}|${String(r.started).slice(0, 10)}`;
    if (!days.has(key)) days.set(key, new Set());
    days.get(key).add(r.item || r.started);
  }
  const top = [...shows.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  const binge = Math.max(0, ...[...days.values()].map((s) => s.size));
  return { hours: Math.round(minutes / 60), top, binge, titles: played.length };
};
