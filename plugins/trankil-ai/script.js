const CARD = '.tk-w[data-tk="ai"]:not([data-gate])';
const GATE = '.tk-w[data-tk="ai"][data-gate]';
const API = `/api/plugin/${__PLUGIN_ID__}`;
const STORE_KEY = "trankil-ai-mode";
const WIDE_KEY = "trankil-ai-wide";
const URL_PARAM = "ai";
const WIDE_CLASS = "tk-ai-wide";
const SIDE_CLASS = "tk-ai-side";
const PANELS_CLASS = "tk-ai-panels";
const PIN_CLASS = "tk-ai-pin";
const DESKTOP = "(min-width: 768px)";
const WIDE_MIN_PX = 520;
const WIDE_OVERLAY_PX = 420;
const WIDE_GAP_PX = 24;
const MAIN_MIN_PX = 600;
const MAIN_MAX_PX = 936;
const TOOLS_KEY = "trankil-ai-tools";
const CHATS_KEY = "trankil-ai-chats";
const CHAT_TTL_MS = 110 * 60 * 1000;
const MAX_CHATS = 12;
const MAX_EXTRAS = 8;
const MAX_TOKEN = 200_000;
const SAVED_STATUS = new Set(["done", "stopped"]);
const ENDED_STEPS = new Set(["done", "failed", "cut"]);
const GROUP_ID = /^[a-z][a-z0-9-]{1,29}$/;
const LOCALE_ID = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const MAX_LOCALE = 35;
const MAX_STRING = 400;
const SHOW_STEP = "show";
const SECTION_IDS = Object.freeze(["search", "server", "media", "live", "places", "everyday", "code", "more"]);
const OTHER_SECTION = "more";
const MERGED = new Set(["web", "read"]);
const OPEN_FIRST = new Set(["web", "seedy"]);
const SETTLED = new Set(["done", "stopped", "error"]);
const MAX_GROUPS = 64;
const MAX_STORED = 100;
const MAX_LABEL = 80;
const MAX_DESC = 160;
const MAX_SUMMARY = 200;
const FIELD_MAX_PX = 146;
const IME_KEY = 229;
const FINE_POINTER = "(pointer: fine)";
const MAX_STEPS = 64;
const MAX_CALL = 300;
const MAX_USED_ICONS = 5;
const POP_GAP_PX = 12;
const POP_MIN_PX = 240;
const MAX_CARDS = 3;
const CARD_TAGS = new Set(["server", "request", "tmdb"]);
const REQUEST_PATH = /^\/api\/plugin\/[\w.-]+\/request$/;
const LOCAL_IMAGE = /^\/(?!\/)[\w./?=&%-]+$/;
const PILL = "tk-ai-pill";
const BADGE = "tk-ai-rn";
const MAX_FOLLOWUPS = 8;
const MAX_QUESTION = 500;
const MAX_ANSWER = 16000;
const MAX_SUGGESTION = 120;
const MAX_RANGE = 10;
const MAX_NUMBER = 500;
const NEAR_BOTTOM_PX = 32;
const COPIED_MS = 1500;
const CITE_INNER = "\\d{1,3}(?:\\s*[,;–-]\\s*\\d{1,3})*";
const CITE_ONLY = new RegExp(`^\\s*${CITE_INNER}\\s*$`);
const INLINE = new RegExp(
  [
    "(`+)([^`\\n]+?)\\1",
    "\\[([^\\]\\n]+)\\]\\(([^)\\s]*)(?:\\s+\"[^\"\\n]*\")?\\)",
    `\\[(${CITE_INNER})\\]`,
    "\\*\\*(?=\\S)([^\\n]*?\\S)\\*\\*",
    "__(?=\\S)([^\\n]*?\\S)__",
    "\\*(?=[^\\s*])((?:[^*\\n]*?[^\\s*])?)\\*",
    "(?<![\\p{L}\\p{N}_])_(?=[^\\s_])((?:[^_\\n]*?[^\\s_])?)_(?![\\p{L}\\p{N}_])",
  ].join("|"),
  "gu",
);
const FENCE = /^\s*(```|~~~)/;
const RULE = /^([-*_])(?:\s*\1){2,}$/;
const HEADING = /^#{1,6}\s+(.+?)\s*#*$/;
const BULLET = /^[-*+•]\s+(.*)$/;
const NUMBERED = /^(\d{1,3})[.)]\s+(.*)$/;
const TABLE_ROW = /^\|.*\|$/;
const TABLE_RULE = /^\|?[\s:|-]+\|?$/;
const ICON_COPY = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>`;
const ICON_RETRY = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>`;
const ICON_SPIN = `<svg class="tk-ai-spin tk-ai-run-i tk-ai-run-spin" width="18" height="18" viewBox="0 0 26 26" aria-hidden="true"><circle class="tk-ai-spin-track" cx="13" cy="13" r="10" fill="none" stroke-width="3"/><path class="tk-ai-spin-arc" d="M13 3a10 10 0 0 1 10 10" fill="none" stroke-width="3" stroke-linecap="round"/></svg>`;
const ICON_OK = `<svg class="tk-ai-run-i tk-ai-run-ok" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M8 12.3l2.8 2.7L16.2 9.5"/></svg>`;
const ICON_HALT = `<svg class="tk-ai-run-i tk-ai-run-halt" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke-width="2.2"/><rect x="8.5" y="8.5" width="7" height="7" rx="1.5"/></svg>`;
const ICON_STEP_SPIN = `<svg class="tk-ai-spin" width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle class="tk-ai-spin-track" cx="13" cy="13" r="10.5" fill="none" stroke-width="2.5"/><path class="tk-ai-spin-arc" d="M13 2.5a10.5 10.5 0 0 1 10.5 10.5" fill="none" stroke-width="2.5" stroke-linecap="round"/></svg>`;
const ICON_CHEVRON = `<svg class="tk-ai-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;
const ICON_FIND = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM20 20l-4-4"/></svg>`;
const ICON_SLIDERS = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4"/></svg>`;
const ICON_SEARCH = `<svg class="tk-ai-find-i" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM20 20l-4-4"/></svg>`;
const ICON_TOOL = "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z";
const ICON_PATHS = Object.freeze({
  page: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  web: "M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM20 20l-4-4",
  read: "M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6",
  wiki: "M4 19.5V5a2 2 0 0 1 2-2h14v14H6a2 2 0 0 0-2 2.5zM4 19.5A2 2 0 0 0 6 21h14v-4M9 8h7",
  forums: "M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.8A8 8 0 1 1 21 12z",
  seedy: "M4 11 12 4l8 7v9H4zM10 20v-5h4v5",
  seerr: "M12 4v10M8 10l4 4 4-4M4 16v4h16v-4",
  feeds: "M5 19h.01M5 12a7 7 0 0 1 7 7M5 5a14 14 0 0 1 14 14",
  translate: "M4 5h9M8.5 3v2M6 5c.5 3.5 3 6.5 6 7.5M11 5c-.6 3.5-3.2 6.6-6.5 7.5M13 21l4-9 4 9M14.4 18h5.2",
  speed: "M4 17a8 8 0 1 1 16 0M12 17l4-5",
  tmdb: "M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 9h18M7 5l2 4M12 5l2 4M17 5l2 4",
  watch: "M4 7h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM8 3l4 4 4-4M10 10.5v5l4-2.5z",
  music: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  books: "M2 5c3-1 7-1 10 1 3-2 7-2 10-1v14c-3-1-7-1-10 1-3-2-7-2-10-1zM12 6v14",
  games: "M7 8h10a4 4 0 0 1 4 4.5l-.6 3.4a2.4 2.4 0 0 1-4.2 1.1L15 15.5H9L7.8 17a2.4 2.4 0 0 1-4.2-1.1L3 12.5A4 4 0 0 1 7 8zM8 11v3M6.5 12.5h3M15.5 12h.01M17.5 14h.01",
  anime: "M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4z",
  weather: "M7 19a4 4 0 0 1-.6-8A5.5 5.5 0 0 1 17 9.5a4.5 4.5 0 0 1 .5 9.5z",
  sports: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M10 17h4",
  esports: "M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM12 3v4M12 17v4M3 12h4M17 12h4M12 12h.01",
  trains: "M7 3h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM4 11h16M8 21l2-4M16 21l-2-4M8.5 14h.01M15.5 14h.01",
  flights: "M21 3 10 14M21 3l-7 18-4-7-7-4z",
  parcels: "M3 7.5 12 3l9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9",
  markets: "M3 17l6-6 4 4 8-8M15 7h6v6",
  holidays: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  maps: "M12 21s-6-5.4-6-10a6 6 0 0 1 12 0c0 4.6-6 10-6 10zM12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  prices: "M3 12V3h9l9 9-9 9zM7.5 7.5h.01",
  recipes: "M4 11h16v2a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7zM2 11h20M9 7.5c0-1.5 1.5-1.5 1.5-3M13.5 7.5c0-1.5 1.5-1.5 1.5-3",
  nutrition: "M12 8c-2-2.5-8-2-8 4.5C4 17 7 21 9.5 21c1.2 0 1.7-.6 2.5-.6s1.3.6 2.5.6C17 21 20 17 20 12.5 20 6 14 5.5 12 8zM12 8c0-2.5 1-4 3.5-5",
  calc: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 7h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01",
  convert: "M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l3 2",
  dict: "M4 19V5a2 2 0 0 1 2-2h14v18H6a2 2 0 0 1-2-2zM9 14l3-8 3 8M10.1 11.5h3.8",
  random: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01",
  charts: "M4 4v16h16M7 15l4-5 3 3 5-6",
  code: "M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 4l-3 16",
  gh: "M6 3v12M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9a9 9 0 0 1-9 9",
  write: "M4 6h16M4 12h16M4 18h10",
});

const _safeUrl = (value) => {
  try {
    const url = new URL(String(value ?? ""));
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
};

const _site = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

const _template = (text, vars = {}) =>
  String(text ?? "").replace(/\{(\w+)\}/g, (match, key) => (vars[key] !== undefined ? String(vars[key]) : match));

const _searchAuth = () => {
  const auth = window.__DEGOOG_SEARCH_AUTH__;
  return auth && typeof auth.n === "string" && typeof auth.s === "string" ? { n: auth.n, s: auth.s } : null;
};

const _decodeCtx = (token) => {
  try {
    const body = String(token ?? "").split(".")[0].replace(/-/g, "+").replace(/_/g, "/");
    if (!body) return null;
    const bin = atob(body + "=".repeat((4 - (body.length % 4)) % 4));
    const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    if (!data || typeof data.q !== "string" || !Array.isArray(data.r)) return null;
    const results = data.r.map((row, i) => {
      const url = _safeUrl(row?.[1]);
      return { n: i + 1, title: String(row?.[0] ?? ""), url, site: _site(url) };
    });
    return { q: data.q, l: typeof data.l === "string" ? data.l : "", p: typeof data.p === "string" ? data.p : "", results };
  } catch {
    return null;
  }
};

const _citeNumbers = (inner, max) => {
  const out = [];
  for (const part of String(inner ?? "").split(/\s*[,;]\s*/)) {
    const range = /^(\d{1,3})\s*[–-]\s*(\d{1,3})$/.exec(part.trim());
    const from = Number(range ? range[1] : part);
    const to = Number(range ? range[2] : part);
    if (!Number.isInteger(from) || !Number.isInteger(to) || to < from || to - from > MAX_RANGE) continue;
    for (let n = from; n <= to; n++) if (n >= 1 && n <= max && !out.includes(n)) out.push(n);
  }
  return out;
};

const _inline = (text, max) => {
  const out = [];
  const push = (node) => {
    if (node.type === "text") {
      if (!node.text) return;
      const prev = out[out.length - 1];
      if (prev?.type === "text") {
        prev.text += node.text;
        return;
      }
    }
    out.push(node);
  };
  let last = 0;
  for (const m of String(text ?? "").matchAll(INLINE)) {
    push({ type: "text", text: text.slice(last, m.index) });
    last = m.index + m[0].length;
    if (m[2] !== undefined) push({ type: "code", text: m[2] });
    else if (m[3] !== undefined) {
      const cites = CITE_ONLY.test(m[3]) ? _citeNumbers(m[3], max) : [];
      if (cites.length) push({ type: "cite", n: cites });
      else for (const node of _inline(m[3], max)) push(node);
    } else if (m[5] !== undefined) {
      const cites = _citeNumbers(m[5], max);
      if (cites.length) push({ type: "cite", n: cites });
      else if (out[out.length - 1]?.type === "text") out[out.length - 1].text = out[out.length - 1].text.replace(/ $/, "");
    } else if (m[6] !== undefined || m[7] !== undefined) push({ type: "strong", children: _inline(m[6] ?? m[7], max) });
    else push({ type: "em", children: _inline(m[8] ?? m[9], max) });
  }
  push({ type: "text", text: String(text ?? "").slice(last) });
  return out;
};

const _blocks = (markdown, max) => {
  const blocks = [];
  let para = [];
  let list = null;
  let fence = null;
  const flushPara = () => {
    if (para.length) blocks.push({ type: "p", children: _inline(para.join(" "), max) });
    para = [];
  };
  const flushList = () => {
    if (list) blocks.push({ ...list, items: list.items.map((item) => _inline(item, max)) });
    list = null;
  };
  const flush = () => {
    flushPara();
    flushList();
  };
  for (const line of String(markdown ?? "").replace(/\r\n?/g, "\n").split("\n")) {
    if (fence) {
      if (FENCE.test(line)) {
        blocks.push({ type: "pre", text: fence.join("\n") });
        fence = null;
      } else fence.push(line);
      continue;
    }
    if (FENCE.test(line)) {
      flush();
      fence = [];
      continue;
    }
    const trimmed = line.trim();
    if (!trimmed || RULE.test(trimmed)) {
      flush();
      continue;
    }
    const heading = HEADING.exec(trimmed);
    if (heading) {
      flush();
      blocks.push({ type: "h", children: _inline(heading[1], max) });
      continue;
    }
    const bullet = BULLET.exec(trimmed);
    const numbered = bullet ? null : NUMBERED.exec(trimmed);
    if (bullet || numbered) {
      flushPara();
      const type = bullet ? "ul" : "ol";
      if (list?.type !== type) {
        flushList();
        list = { type, start: numbered ? Number(numbered[1]) : 1, items: [] };
      }
      list.items.push(bullet ? bullet[1] : numbered[2]);
      continue;
    }
    if (TABLE_ROW.test(trimmed)) {
      flush();
      if (!TABLE_RULE.test(trimmed)) {
        const cells = trimmed.slice(1, -1).split("|").map((cell) => cell.trim()).filter(Boolean);
        blocks.push({ type: "p", children: _inline(cells.join(" · "), max) });
      }
      continue;
    }
    const text = trimmed.replace(/^>\s?/, "");
    if (list && /^\s{2,}/.test(line)) {
      list.items[list.items.length - 1] += ` ${text}`;
      continue;
    }
    flushList();
    para.push(text);
  }
  if (fence) blocks.push({ type: "pre", text: fence.join("\n") });
  flush();
  return blocks;
};

const _walkCites = (nodes, out) => {
  for (const node of nodes) {
    if (node.type === "cite") for (const n of node.n) if (!out.includes(n)) out.push(n);
    if (node.children) _walkCites(node.children, out);
    if (node.items) for (const item of node.items) _walkCites(item, out);
  }
  return out;
};

const _cited = (blocks) => _walkCites(blocks, []);

const _sse = (buffer) => {
  const parts = String(buffer ?? "").split("\n\n");
  const rest = parts.pop();
  const events = [];
  for (const part of parts) {
    let event = "message";
    const data = [];
    for (const line of part.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
    }
    if (data.length) events.push({ event, data: data.join("\n") });
  }
  return { events, rest };
};

const _errorKey = (status, code) => {
  if (status === 401) return "denied";
  if (status === 410 || code === "expired" || code === "bad-signature") return "expired";
  if (status === 429) return "busy";
  if (code === "too-many") return "limit";
  return "failed";
};

const _shown = (turn) =>
  turn.cards?.items.length ? `\n\n(${turn.cards.heading || "Cards"}: ${turn.cards.items.map((c) => `${c.title}${c.year ? ` (${c.year})` : ""}`).join(", ")})` : "";

const _history = (turns, upto) => {
  const out = [];
  for (let i = 1; i <= upto; i++) {
    out.push({ role: "assistant", content: `${turns[i - 1].text.trim()}${_shown(turns[i - 1])}`.trim().slice(0, MAX_ANSWER) || "…" });
    out.push({ role: "user", content: turns[i].q });
  }
  return out;
};

const _parseJson = (text, fallback) => {
  try {
    return JSON.parse(String(text ?? ""));
  } catch {
    return fallback;
  }
};

const _isGroup = (value) => typeof value === "string" && GROUP_ID.test(value);

const _isRecord = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

const _own = (record, key) => (_isRecord(record) && Object.hasOwn(record, key) ? record[key] : undefined);

const _readGroups = (text) => {
  const list = _parseJson(text, []);
  return Array.isArray(list) ? [...new Set(list.filter(_isGroup))].slice(0, MAX_GROUPS) : [];
};

const _readSections = (text, available) => {
  const map = _parseJson(text, {});
  return Object.fromEntries(available.map((group) => {
    const section = _own(map, group);
    return [group, SECTION_IDS.includes(section) ? section : OTHER_SECTION];
  }));
};

const _readLabels = (text, available) => {
  const map = _parseJson(text, {});
  return Object.fromEntries(available.flatMap((group) => {
    const label = _own(map, group);
    if (!_isRecord(label)) return [];
    const name = _str(label.name, MAX_LABEL);
    return name ? [[group, { name, desc: _str(label.desc, MAX_DESC) }]] : [];
  }));
};

const _isLocale = (value) => typeof value === "string" && value.length <= MAX_LOCALE && LOCALE_ID.test(value);

const _base = (locale) => (typeof locale === "string" ? locale.split("-")[0].toLowerCase() : "");

const _readLangs = (text, known) => {
  const map = _parseJson(text, {});
  return Object.fromEntries(Object.keys(_isRecord(map) ? map : {}).flatMap((lang) => {
    const bank = _own(map, lang);
    if (!/^[a-z]{2,3}$/.test(lang) || !_isRecord(bank) || !_isLocale(bank.locale) || _base(bank.locale) !== lang || !_isRecord(bank.strings)) return [];
    const strings = Object.fromEntries(Object.keys(known).flatMap((key) => {
      const value = _own(bank.strings, key);
      return typeof value === "string" && value.length <= MAX_STRING ? [[key, value]] : [];
    }));
    return [[lang, { locale: bank.locale, strings }]];
  }));
};

const _voice = (state, turn) => {
  const base = _base(turn?.locale);
  const bank = base && base !== _base(state.locale) ? _own(state.langs, base) : null;
  if (!bank) return state;
  const voices = state.voices || (state.voices = {});
  if (!voices[base]) {
    const voice = Object.create(state);
    voice.S = { ...state.S, ...bank.strings };
    voice.locale = bank.locale;
    voices[base] = voice;
  }
  return voices[base];
};

const _toolChoice = (available, off, stored) =>
  Object.fromEntries(available.map((group) => {
    const saved = _own(stored, group);
    return [group, typeof saved === "boolean" ? saved : !off.includes(group)];
  }));

const _enabledTools = (available, choice) => available.filter((group) => _own(choice, group) === true);

const _storeChoice = (stored, changes) => {
  const kept = Object.entries(_isRecord(stored) ? stored : {}).filter(([group, on]) => _isGroup(group) && typeof on === "boolean").slice(0, MAX_STORED);
  const out = Object.fromEntries(kept);
  for (const [group, on] of Object.entries(_isRecord(changes) ? changes : {})) if (_isGroup(group)) out[group] = on === true;
  return out;
};

const _fold = (text) =>
  String(text ?? "")
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const _matches = (words, ...texts) => {
  const hay = _fold(texts.join(" "));
  return words.every((word) => hay.includes(word));
};

const _sectionsOf = (tools) => {
  const sections = tools.sections || {};
  return SECTION_IDS.flatMap((id) => {
    const groups = tools.available.filter((group) => (_own(sections, group) || OTHER_SECTION) === id);
    return groups.length ? [{ id, groups }] : [];
  });
};

const _toolName = (L, group) => _own(L.S, `tool.${group}.name`) || _own(L.tools?.labels, group)?.name || group;

const _toolDesc = (L, group) => _own(L.S, `tool.${group}.desc`) || _own(L.tools?.labels, group)?.desc || "";

const _menu = (L, query = "") => {
  const tools = L.tools;
  const words = _fold(query).split(" ").filter(Boolean);
  const on = _enabledTools(tools.available, tools.choice).length;
  const total = tools.available.length;
  const page = _matches(words, L.S["tools.page"], _plural(L, "tools.pageDesc", L.pageCount ?? 0));
  const sections = _sectionsOf(tools).flatMap(({ id, groups }) => {
    const name = L.S[`section.${id}`] || id;
    const items = groups
      .map((group) => ({ group, name: _toolName(L, group), desc: _toolDesc(L, group), on: _own(tools.choice, group) === true }))
      .filter((item) => _matches(words, name, item.name, item.desc));
    if (!items.length) return [];
    const count = groups.filter((group) => _own(tools.choice, group) === true).length;
    const next = count < groups.length;
    return [{
      id,
      name,
      groups,
      items,
      count: _plural(L, "tools.count", count, { total: _number(L, groups.length) }),
      next,
      all: L.S[next ? "tools.allOn" : "tools.allOff"],
    }];
  });
  return { on, total, sub: _plural(L, "tools.sub", on, { total: _number(L, total) }), page, sections, empty: !page && !sections.length };
};

const _turnAll = (choice, groups, on) => ({ ...choice, ...Object.fromEntries(groups.map((group) => [group, on === true])) });

const _enterSends = (event) => event.key === "Enter" && !event.shiftKey && !event.isComposing && event.keyCode !== IME_KEY;

const _chatBody = (state, index, auth) => ({
  ctx: state.ctx,
  messages: _history(state.turns, index),
  extra: state.extras,
  auth,
  tools: _enabledTools(state.tools?.available ?? [], state.tools?.choice),
});

const _readStep = (payload, at) => {
  const i = payload?.i;
  if (!Number.isInteger(i) || i < 0 || !_isGroup(payload.tool)) return null;
  return { i, tool: payload.tool, call: typeof payload.call === "string" ? payload.call.slice(0, MAX_CALL) : "", st: "run", ms: 0, info: null, at };
};

const _endStep = (turn, payload, at) => {
  const step = turn.steps.find((s) => s.i === payload?.i);
  if (!step || step.st !== "run") return false;
  step.st = payload.ok === true ? "done" : "failed";
  step.ms = typeof payload.ms === "number" && Number.isFinite(payload.ms) && payload.ms >= 0 ? payload.ms : Math.max(0, at - step.at);
  step.info = step.st === "done" && _isRecord(payload.info) ? payload.info : {};
  return true;
};

function _reached(turn, at) {
  if (turn.pageMs == null) turn.pageMs = Math.max(0, at - turn.t0);
}

const _rows = (steps) => {
  const rows = [];
  for (const step of steps) {
    if (step.tool === SHOW_STEP) continue;
    const last = rows[rows.length - 1];
    if (last && last.tool === step.tool && MERGED.has(step.tool)) last.steps.push(step);
    else rows.push({ key: `${step.tool}:${step.i}`, tool: step.tool, steps: [step] });
  }
  return rows;
};

const _str = (value, max = 120) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : typeof value === "number" && Number.isFinite(value) ? String(value) : "";

const _count = (value) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0);

const _unique = (list) => [...new Set(list.filter(Boolean))];

const _number = (L, value, options) => {
  try {
    return new Intl.NumberFormat(L.locale, options).format(value);
  } catch {
    return String(value);
  }
};

const _seconds = (L, ms) => {
  try {
    return new Intl.NumberFormat(L.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(ms / 1000);
  } catch {
    return (ms / 1000).toFixed(1);
  }
};

const _say = (L, key, vars) => _template(L.S[key], vars);

const _secs = (L, ms) => _say(L, "sec", { s: _seconds(L, ms) });

const _plural = (L, base, n, vars = {}) => {
  let category = "other";
  try {
    category = new Intl.PluralRules(L.locale).select(n);
  } catch {}
  return _template(L.S[`${base}.${category}`] ?? L.S[`${base}.other`], { n: _number(L, n), ...vars });
};

const _crumbs = (url) => {
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split("/").filter(Boolean).map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    });
    return [parsed.hostname.replace(/^www\./, ""), ...parts].join(" › ");
  } catch {
    return "";
  }
};

const _info = (step) => (step.st === "done" && _isRecord(step.info) ? step.info : null);

const _callBody = (step, result) => (step.call || result ? { type: "call", call: step.call, result } : null);

const _webText = (L, steps) => {
  const ok = steps.map(_info).filter(Boolean);
  const queries = _unique(ok.map((info) => _str(info.query, 200)));
  const engines = _unique(ok.flatMap((info) => (Array.isArray(info.engines) ? info.engines.map((name) => _str(name, 40)) : []))).slice(0, 12);
  const links = ok.reduce((sum, info) => sum + _count(info.links), 0);
  const fresh = ok.flatMap((info) => (Array.isArray(info.fresh) ? info.fresh : [])).filter((item) => _str(item?.host));
  const hosts = _unique(fresh.map((item) => _str(item.host, 80))).slice(0, 5);
  const result = [ok.length ? _plural(L, "n.links", links) : "", fresh.length ? _plural(L, "web.fresh", fresh.length, { hosts: hosts.join(", ") }) : ""].filter(Boolean).join(", ");
  return {
    label: L.S["step.web.done"],
    detail: _plural(L, "n.queries", ok.length || steps.length),
    body: queries.length || result ? { type: "web", queries, engines: engines.length ? _say(L, "web.engines", { list: engines.join(" · ") }) : "", result } : null,
  };
};

const _readText = (L, steps, results) => {
  const pages = steps.filter((step) => step.st === "done").map((step) => {
    const info = _info(step) || {};
    const n = _count(info.n);
    const known = n ? results[n - 1] : null;
    const url = _safeUrl(info.url) || known?.url || "";
    const site = _str(info.site, 40) || known?.site || _site(url);
    const failed = info.failed === true;
    const tag = failed ? L.S["read.failed"] : n ? _say(L, info.page === true ? "result" : "read.new", { n: _number(L, n) }) : "";
    return { l: (site || "?").charAt(0).toUpperCase(), url: _crumbs(url) || site, title: url, site, tag, failed };
  });
  const good = pages.filter((page) => !page.failed);
  return {
    label: _plural(L, "step.read.done", good.length || steps.length),
    detail: _unique(good.map((page) => page.site)).slice(0, 4).join(", "),
    body: pages.length ? { type: "pages", pages } : null,
  };
};

const _widgetText = (L, row) => {
  const step = row.steps[0];
  const summary = _str((_info(step) || {}).summary, MAX_SUMMARY);
  return { label: _toolName(L, row.tool), detail: summary, body: _callBody(step, summary) };
};

const _doneText = (L, row, results) => {
  if (row.tool === "web") return _webText(L, row.steps);
  if (row.tool === "read") return _readText(L, row.steps, results);
  return _widgetText(L, row);
};

const _runLabel = (L, row) => {
  if (row.tool === "read") return _plural(L, "step.read.run", row.steps.length);
  if (row.tool === "web") return L.S["step.web.run"];
  return _say(L, "step.tool.run", { name: _toolName(L, row.tool) });
};

const _rowState = (row) => {
  const states = row.steps.map((step) => step.st);
  if (states.includes("run")) return "run";
  if (states.includes("cut")) return "cut";
  return row.steps.some((step) => step.st === "done" && !(row.tool === "read" && step.info?.failed === true)) ? "done" : "failed";
};

const _toolRow = (L, row, turn, results, cutNote) => {
  const st = _rowState(row);
  const out = { key: row.key, tool: row.tool, st, label: "", detail: "", time: "", body: null, open: false };
  if (st === "run") {
    out.label = _runLabel(L, row);
    return out;
  }
  const text = _doneText(L, row, results);
  out.label = text.label;
  if (st === "cut") {
    out.detail = cutNote;
    return out;
  }
  out.time = _secs(L, row.steps.reduce((sum, step) => sum + (step.ms || 0), 0));
  if (st === "failed") {
    out.detail = L.S["step.failed"];
    return out;
  }
  out.detail = text.detail;
  out.body = text.body;
  const choice = turn.stepOpen?.[row.key];
  out.open = Boolean(out.body) && (typeof choice === "boolean" ? choice : OPEN_FIRST.has(row.tool));
  return out;
};

const _timeline = (L, turn, { cited = [], latest = true, results = [] } = {}) => {
  const settled = SETTLED.has(turn.status);
  if (turn.status === "error" && turn.pageMs == null && !turn.steps.length && !turn.write) return { hidden: true };
  const cutNote = turn.status === "stopped" ? L.S["step.stopped"] : L.S["step.failed"];
  const pageSt = turn.pageMs != null ? "done" : settled ? "cut" : "run";
  const used = cited.filter((n) => n <= turn.pageN).length;
  const rows = [{
    key: "page",
    tool: "page",
    st: pageSt,
    label: L.S[pageSt === "run" ? "step.page.run" : "step.page.done"],
    detail: pageSt === "cut" ? cutNote : pageSt === "run" ? "" : [_plural(L, "n.results", turn.pageN), turn.status === "done" && used ? _plural(L, "page.used", used) : ""].filter(Boolean).join(", "),
    time: "",
    body: null,
    open: false,
  }];
  for (const row of _rows(turn.steps)) rows.push(_toolRow(L, row, turn, results, cutNote));
  if (turn.write) {
    const st = turn.status === "done" ? "done" : settled ? "cut" : "run";
    rows.push({
      key: "write",
      tool: "write",
      st,
      label: L.S[st === "run" ? "step.write.run" : "step.write.done"],
      detail: st === "cut" ? cutNote : st === "done" && cited.length ? _plural(L, "n.sources", cited.length) : "",
      time: st === "done" ? _secs(L, turn.write.ms ?? 0) : "",
      body: null,
      open: false,
    });
  }
  const tools = _unique(turn.steps.filter((step) => step.tool !== SHOW_STEP && (step.st === "done" || step.st === "failed")).map((step) => step.tool));
  const state = !settled ? "run" : turn.status === "done" ? "done" : turn.status === "stopped" ? "stopped" : "failed";
  const at = rows.findIndex((row) => row.st === (state === "run" ? "run" : "cut"));
  const n = _number(L, at >= 0 ? at + 1 : rows.length + 1);
  let title;
  if (state === "run") title = _say(L, "run.working", { n });
  else if (state === "done") title = tools.length ? _plural(L, "run.used", tools.length, { s: _seconds(L, turn.ms) }) : _say(L, "run.page", { s: _seconds(L, turn.ms) });
  else title = _say(L, state === "stopped" ? "run.stopped" : "run.failed", { n });
  const open = !settled || (typeof turn.runOpen === "boolean" ? turn.runOpen : latest);
  return { hidden: false, state, title, used: tools.slice(0, MAX_USED_ICONS), open, rows };
};

const _states = new Set();
const _byCard = new WeakMap();
const _gates = new WeakSet();
let _queued = false;
let _ids = 0;

const _el = (tag, className = "") => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
};

const _icon = (svg) => {
  const holder = document.createElement("template");
  holder.innerHTML = svg;
  return holder.content.firstChild;
};

const URL_FULL = Object.freeze({ name: "full", on: true, wide: true });
const URL_ON = Object.freeze({ name: "on", on: true, wide: null });
const URL_SIDE = Object.freeze({ name: "side", on: true, wide: false });
const URL_OFF = Object.freeze({ name: "off", on: false, wide: null });
const URL_MODES = new Map([
  ["full", URL_FULL],
  ["fullscreen", URL_FULL],
  ["wide", URL_FULL],
  ["dock", URL_FULL],
  ["on", URL_ON],
  ["1", URL_ON],
  ["true", URL_ON],
  ["side", URL_SIDE],
  ["off", URL_OFF],
  ["0", URL_OFF],
  ["false", URL_OFF],
]);

const _urlMode = (search) => {
  const value = new URLSearchParams(search).get(URL_PARAM);
  return value === null ? null : URL_MODES.get(value.trim().toLowerCase()) ?? null;
};

let _forced = typeof location === "undefined" ? null : _urlMode(location.search);

const _stored = (key) => {
  try {
    return localStorage.getItem(key) === "on";
  } catch {
    return false;
  }
};

function _store(key, on) {
  try {
    localStorage.setItem(key, on ? "on" : "off");
  } catch {}
}

const _isOn = () => (_forced ? _forced.on : _stored(STORE_KEY));

const _isWide = () => (typeof _forced?.wide === "boolean" ? _forced.wide : _stored(WIDE_KEY));

function _release() {
  if (!_forced) return;
  _forced = null;
  _syncUrl();
}

function _setOn(on) {
  _store(STORE_KEY, on);
  _release();
}

function _storeWide(on) {
  if (_forced) _store(STORE_KEY, _forced.on);
  _store(WIDE_KEY, on);
  _release();
}

function _syncUrl() {
  if (_urlMode(location.search) === _forced) return;
  const url = new URL(location.href);
  if (_forced) url.searchParams.set(URL_PARAM, _forced.name);
  else if (url.searchParams.has(URL_PARAM)) url.searchParams.delete(URL_PARAM);
  else return;
  history.replaceState(history.state, "", url);
}

function _placeWide() {
  const root = document.documentElement;
  const view = root.clientWidth || window.innerWidth;
  const main = document.getElementById("results-main");
  const left = main ? main.getBoundingClientRect().left : 0;
  const end = Math.max(left + MAIN_MIN_PX, Math.min(left + MAIN_MAX_PX, view - WIDE_MIN_PX - WIDE_GAP_PX));
  const dock = Math.round(view - end - WIDE_GAP_PX);
  const side = Boolean(main) && dock >= WIDE_OVERLAY_PX;
  root.style.setProperty("--tk-ai-dock", side ? `${dock}px` : "100%");
  root.classList.toggle(SIDE_CLASS, side);
}

function _applyWide(state, on) {
  const wide = on && !state.card.hidden;
  state.card.toggleAttribute("data-wide", wide);
  document.documentElement.classList.toggle(WIDE_CLASS, wide);
  if (!wide) document.documentElement.classList.remove(SIDE_CLASS);
  const button = state.card.querySelector('[data-act="wide"]');
  if (button) {
    const label = (wide ? state.S.narrow : state.S.wide) || "";
    button.setAttribute("aria-pressed", wide ? "true" : "false");
    button.setAttribute("aria-label", label);
    button.title = label;
  }
  if (wide) _placeWide();
}

function _setWide(state, on) {
  _storeWide(on);
  _applyWide(state, on);
  _placePanels(_movesPanels(state, true));
  _fit(state.input);
  _sizeTools(state);
  _follow(state);
}

const _page = () => {
  const fromState = Number(history.state?.page);
  if (Number.isInteger(fromState) && fromState > 0) return fromState;
  const fromUrl = Number(new URLSearchParams(location.search).get("page"));
  return Number.isInteger(fromUrl) && fromUrl > 0 ? fromUrl : 1;
};

const _readStored = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(TOOLS_KEY) || "{}");
    return _isRecord(stored) ? stored : {};
  } catch {
    return {};
  }
};

function _writeStored(stored) {
  try {
    localStorage.setItem(TOOLS_KEY, JSON.stringify(stored));
  } catch {}
}

const _chatKey = (ctx, search) => {
  const params = new URLSearchParams(search);
  return JSON.stringify([ctx.q, ctx.l, ctx.p, params.get("type") || "", params.get("time") || ""]);
};

const _ms = (value) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value) : 0);

const _packTurn = (turn) => ({
  q: turn.q,
  locale: _isLocale(turn.locale) ? turn.locale : "",
  text: turn.text,
  status: turn.status,
  ms: _ms(turn.ms),
  pageN: turn.pageN,
  pageMs: turn.pageMs == null ? null : _ms(turn.pageMs),
  write: turn.write ? { ms: _ms(turn.write.ms) } : null,
  steps: turn.steps.map(({ i, tool, call, st, ms, info }) => ({ i, tool, call, st, ms: _ms(ms), info })),
  cards: turn.cards,
});

const _packChat = (state, now) => {
  const turns = state.turns.filter((turn) => SAVED_STATUS.has(turn.status) && turn.text);
  if (!turns.length || turns[0] !== state.turns[0] || turns[0].q !== null) return null;
  return {
    key: state.key,
    at: state.savedAt || now,
    ctx: state.ctx,
    pageCount: state.pageCount,
    results: Array.from(state.results, (row) => ({ title: row?.title || "", url: row?.url || "", site: row?.site || "", found: row?.found === true })),
    extras: state.extras.slice(0, MAX_EXTRAS),
    suggestions: state.suggestions.slice(0, 3),
    asked: [...state.asked].slice(0, MAX_FOLLOWUPS * 2),
    turns: turns.map(_packTurn),
  };
};

const _unpackTurn = (raw) => {
  if (!_isRecord(raw) || !SAVED_STATUS.has(raw.status) || typeof raw.text !== "string" || !raw.text) return null;
  if (raw.q !== null && (typeof raw.q !== "string" || !raw.q || raw.q.length > MAX_QUESTION)) return null;
  const steps = (Array.isArray(raw.steps) ? raw.steps : []).slice(0, MAX_STEPS).flatMap((saved) => {
    const step = _readStep(saved, 0);
    if (!step) return [];
    step.st = ENDED_STEPS.has(saved.st) ? saved.st : "cut";
    step.ms = _ms(saved.ms);
    step.info = step.st === "done" && _isRecord(saved.info) ? saved.info : {};
    return [step];
  });
  return {
    q: raw.q,
    locale: _isLocale(raw.locale) ? raw.locale : "",
    text: raw.text.slice(0, MAX_ANSWER),
    status: raw.status,
    error: "",
    ms: _ms(raw.ms),
    t0: 0,
    view: null,
    cards: _isRecord(raw.cards) ? _readCards(raw.cards) : null,
    cited: [],
    steps,
    pageN: _count(raw.pageN),
    pageMs: raw.pageMs == null ? null : _ms(raw.pageMs),
    write: _isRecord(raw.write) ? { at: 0, ms: _ms(raw.write.ms) } : null,
    runOpen: undefined,
    stepOpen: {},
  };
};

const _strings = (list, max, limit) =>
  (Array.isArray(list) ? list : []).filter((value) => typeof value === "string" && value && value.length <= max).slice(0, limit);

const _unpackChat = (raw, now) => {
  if (!_isRecord(raw) || !Number.isFinite(raw.at) || now - raw.at > CHAT_TTL_MS || raw.at - now > 60_000) return null;
  const turns = (Array.isArray(raw.turns) ? raw.turns : []).slice(0, MAX_FOLLOWUPS + 1).map(_unpackTurn);
  if (!turns.length || turns.some((turn) => !turn) || turns[0].q !== null || turns.slice(1).some((turn) => turn.q === null)) return null;
  const results = (Array.isArray(raw.results) ? raw.results : []).slice(0, MAX_NUMBER).map((row, i) => {
    const url = _safeUrl(row?.url);
    return { n: i + 1, title: typeof row?.title === "string" ? row.title.slice(0, 300) : "", url, site: _str(row?.site, 80) || _site(url), found: row?.found === true };
  });
  const pageCount = _count(raw.pageCount);
  if (results.length < pageCount) return null;
  return {
    at: raw.at,
    ctx: typeof raw.ctx === "string" && raw.ctx.length <= MAX_TOKEN ? raw.ctx : "",
    pageCount,
    results,
    extras: _strings(raw.extras, MAX_TOKEN, MAX_EXTRAS),
    suggestions: _strings(raw.suggestions, MAX_SUGGESTION, 3),
    asked: _strings(raw.asked, MAX_QUESTION, MAX_FOLLOWUPS * 2),
    turns,
  };
};

const _keepChats = (list, key, entry, now) => {
  const kept = (Array.isArray(list) ? list : []).filter((chat) => _isRecord(chat) && chat.key !== key && Number.isFinite(chat.at) && now - chat.at <= CHAT_TTL_MS);
  return (entry ? [entry, ...kept] : kept).slice(0, MAX_CHATS);
};

const _loadChats = () => {
  try {
    const list = JSON.parse(localStorage.getItem(CHATS_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

function _writeChats(list) {
  for (let keep = list.length; keep >= 0; keep = keep ? Math.floor(keep / 2) : -1) {
    try {
      if (keep) localStorage.setItem(CHATS_KEY, JSON.stringify(list.slice(0, keep)));
      else localStorage.removeItem(CHATS_KEY);
      return;
    } catch {}
  }
}

function _saveChat(state) {
  if (!state.key) return;
  const now = Date.now();
  const entry = _packChat(state, now);
  if (entry && !state.savedAt) state.savedAt = entry.at;
  _writeChats(_keepChats(_loadChats(), state.key, entry, now));
}

function _restore(state) {
  const saved = _unpackChat(_loadChats().find((chat) => _isRecord(chat) && chat.key === state.key), Date.now());
  if (!saved) return;
  const same = saved.pageCount === state.pageCount && state.results.every((row, i) => row.url === saved.results[i]?.url);
  if (!same) {
    if (!saved.ctx) return;
    state.ctx = saved.ctx;
    state.pageCount = saved.pageCount;
  }
  state.results = saved.results;
  state.extras = saved.extras;
  state.suggestions = saved.suggestions;
  state.asked = new Set(saved.asked);
  state.suggested = true;
  state.savedAt = saved.at;
  for (const turn of saved.turns) {
    state.turns.push(turn);
    state.list.append(_turnView(state, turn));
  }
  for (const turn of state.turns) {
    _paint(state, turn);
    if (turn.cards) _paintCards(state, turn);
  }
  _controls(state);
}

const _stateOf = (card) => {
  const known = _byCard.get(card);
  if (known) return known;
  const ctx = _decodeCtx(card.dataset.ctx);
  if (!ctx) return null;
  let strings = {};
  try {
    strings = JSON.parse(card.dataset.strings || "{}");
  } catch {}
  const input = card.querySelector(".tk-ai-input");
  const available = _readGroups(card.dataset.tools);
  const off = _readGroups(card.dataset.toolsOff).filter((group) => available.includes(group));
  const state = {
    card,
    langs: _readLangs(card.dataset.langs, strings),
    voices: null,
    key: _chatKey(ctx, location.search),
    savedAt: 0,
    ctx: card.dataset.ctx,
    query: ctx.q,
    results: ctx.results,
    pageCount: ctx.results.length,
    tools: {
      available,
      off,
      sections: _readSections(card.dataset.toolSections, available),
      labels: _readLabels(card.dataset.toolLabels, available),
      choice: _toolChoice(available, off, _readStored()),
    },
    toolsBtn: null,
    toolsPop: null,
    toolsFind: null,
    toolsQuery: "",
    toolsOpen: false,
    extras: [],
    S: strings,
    locale: card.dataset.locale || document.documentElement.lang || undefined,
    turns: [],
    busy: null,
    frame: 0,
    suggestions: [],
    asked: new Set(),
    suggested: false,
    gone: false,
    list: card.querySelector(".tk-ai-list"),
    input,
    send: card.querySelector(".tk-ai-send"),
    suggestBox: card.querySelector(".tk-ai-suggest"),
    placeholder: input?.placeholder || "",
    stuck: true,
    resize: null,
  };
  _pin(state);
  _buildTools(state);
  _restore(state);
  _byCard.set(card, state);
  _states.add(state);
  return state;
};

function _pin(state) {
  if (!state.list) return;
  state.list.addEventListener("scroll", () => {
    state.stuck = _nearBottom(state.list);
  }, { passive: true });
  if (typeof ResizeObserver !== "function") return;
  state.resize = new ResizeObserver(() => {
    if (state.stuck) _toBottom(state);
  });
  state.resize.observe(state.list);
}

const _toolIcon = (tool, size, stroke) =>
  _icon(`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${Object.hasOwn(ICON_PATHS, tool) ? ICON_PATHS[tool] : ICON_TOOL}"/></svg>`);

const _optText = (name, desc) => {
  const text = _el("span", "tk-ai-opt-text");
  const title = _el("span", "tk-ai-opt-name");
  title.textContent = name || "";
  text.append(title);
  if (desc) {
    const sub = _el("span", "tk-ai-opt-desc");
    sub.textContent = desc;
    text.append(sub);
  }
  return text;
};

const _optIcon = (tool) => {
  const holder = _el("span", "tk-ai-opt-i");
  holder.append(_toolIcon(tool, 15, 2));
  return holder;
};

const _popTop = (state) => {
  const top = _el("div", "tk-ai-pop-top");
  const head = _el("div", "tk-ai-pop-head");
  const heading = _el("div", "tk-ai-pop-text");
  const title = _el("div", "tk-ai-pop-title");
  title.textContent = state.S["tools.button"] || "";
  heading.append(title, _el("div", "tk-ai-pop-sub"));
  const done = _el("button", "tk-ai-pop-done");
  done.type = "button";
  done.dataset.act = "tools-done";
  done.textContent = state.S["tools.done"] || "";
  head.append(heading, done);
  const find = _el("label", "tk-ai-find");
  const hint = _el("span", "tk-sr");
  hint.textContent = state.S["tools.find"] || "";
  const input = _el("input", "tk-ai-find-input");
  input.type = "text";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.maxLength = MAX_LABEL;
  input.placeholder = state.S["tools.findHint"] || "";
  input.setAttribute("enterkeyhint", "search");
  find.append(_icon(ICON_SEARCH), hint, input);
  top.append(head, find);
  return top;
};

const _optSwitch = (state, group) => {
  const option = _el("button", "tk-ai-opt");
  option.type = "button";
  option.dataset.group = group;
  option.setAttribute("role", "switch");
  option.append(_optIcon(group), _optText(_toolName(state, group), _toolDesc(state, group)), _el("span", "tk-ai-sw"));
  return option;
};

const _sectionBox = (state, { id, groups }) => {
  const box = _el("div", "tk-ai-sec");
  box.dataset.section = id;
  box.setAttribute("role", "group");
  const head = _el("div", "tk-ai-sec-head");
  const name = _el("span", "tk-ai-sec-name");
  name.id = `tk-ai-sec-${++_ids}`;
  const title = _el("span", "tk-ai-sec-title");
  title.id = `tk-ai-sec-${++_ids}`;
  title.textContent = state.S[`section.${id}`] || id;
  name.append(title, " ", _el("span", "tk-ai-sec-n"));
  box.setAttribute("aria-labelledby", title.id);
  const all = _el("button", "tk-ai-sec-all");
  all.type = "button";
  all.dataset.act = "tools-all";
  all.dataset.section = id;
  all.setAttribute("aria-describedby", name.id);
  head.append(name, all);
  box.append(head, ...groups.map((group) => _optSwitch(state, group)));
  return box;
};

const _popList = (state) => {
  const list = _el("div", "tk-ai-pop-list");
  const page = _el("div", "tk-ai-opt tk-ai-opt-fixed");
  const always = _el("span", "tk-ai-opt-always");
  always.textContent = state.S["tools.always"] || "";
  page.append(_optIcon("page"), _optText(state.S["tools.page"], _plural(state, "tools.pageDesc", state.pageCount)), always);
  const empty = _el("p", "tk-ai-pop-empty");
  empty.textContent = state.S["tools.none"] || "";
  list.append(page, ..._sectionsOf(state.tools).map((section) => _sectionBox(state, section)), empty);
  return list;
};

function _buildTools(state) {
  const { available } = state.tools;
  const ask = state.card.querySelector(".tk-ai-ask");
  const foot = state.card.querySelector(".tk-ai-foot");
  if (!available.length || !ask || !foot) return;
  const id = `tk-ai-pop-${++_ids}`;
  const button = _el("button", "tk-ai-tb");
  button.type = "button";
  button.dataset.act = "tools";
  button.title = state.S["tools.button"] || "";
  button.setAttribute("aria-haspopup", "dialog");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", id);
  const count = _el("span", "tk-ai-tb-n");
  count.setAttribute("aria-hidden", "true");
  button.append(_icon(ICON_SLIDERS), count);
  ask.prepend(button);
  const pop = _el("div", "tk-ai-pop");
  pop.id = id;
  pop.hidden = true;
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", state.S["tools.button"] || "");
  pop.append(_popTop(state), _popList(state));
  foot.prepend(pop);
  state.toolsBtn = button;
  state.toolsPop = pop;
  state.toolsFind = pop.querySelector(".tk-ai-find-input");
  _paintTools(state);
}

function _paintTools(state) {
  if (!state.toolsBtn) return;
  const model = _menu(state, state.toolsQuery);
  const pop = state.toolsPop;
  state.toolsBtn.querySelector(".tk-ai-tb-n").textContent = _number(state, model.on);
  state.toolsBtn.setAttribute("aria-label", _plural(state, "tools.on", model.on));
  pop.querySelector(".tk-ai-pop-sub").textContent = model.sub;
  const page = pop.querySelector(".tk-ai-opt-fixed");
  page.hidden = !model.page;
  const count = page.querySelector(".tk-ai-opt-desc");
  if (count) count.textContent = _plural(state, "tools.pageDesc", state.pageCount);
  pop.querySelector(".tk-ai-pop-empty").hidden = !model.empty;
  const shown = new Map(model.sections.map((section) => [section.id, section]));
  const visible = new Set(model.sections.flatMap((section) => section.items.map((item) => item.group)));
  for (const box of pop.querySelectorAll(".tk-ai-sec")) {
    const section = shown.get(box.dataset.section);
    box.hidden = !section;
    if (!section) continue;
    box.querySelector(".tk-ai-sec-n").textContent = `· ${section.count}`;
    const all = box.querySelector(".tk-ai-sec-all");
    if (all.textContent !== section.all) all.textContent = section.all;
  }
  for (const option of pop.querySelectorAll("[data-group]")) {
    option.hidden = !visible.has(option.dataset.group);
    option.setAttribute("aria-checked", _own(state.tools.choice, option.dataset.group) === true ? "true" : "false");
  }
}

function _findTools(state, query) {
  const next = String(query ?? "");
  if (state.toolsFind && state.toolsFind.value !== next) state.toolsFind.value = next;
  if (state.toolsQuery === next) return;
  state.toolsQuery = next;
  _paintTools(state);
  const list = state.toolsPop?.querySelector(".tk-ai-pop-list");
  if (list) list.scrollTop = 0;
}

function _sizeTools(state) {
  const foot = state.toolsPop?.parentElement;
  if (!state.toolsOpen || !foot) return;
  const room = foot.getBoundingClientRect().top - state.card.getBoundingClientRect().top - POP_GAP_PX;
  state.toolsPop.style.maxHeight = `${Math.max(POP_MIN_PX, Math.round(room))}px`;
}

function _openTools(state, open, focusBack = false) {
  if (!state.toolsPop || state.toolsOpen === open) return;
  state.toolsOpen = open;
  state.toolsQuery = "";
  if (state.toolsFind) state.toolsFind.value = "";
  _paintTools(state);
  state.toolsPop.hidden = !open;
  state.toolsBtn.setAttribute("aria-expanded", open ? "true" : "false");
  if (open) {
    _sizeTools(state);
    const list = state.toolsPop.querySelector(".tk-ai-pop-list");
    if (list) list.scrollTop = 0;
    state.toolsPop.scrollIntoView?.({ block: "nearest" });
    const typing = Boolean(window.matchMedia?.(FINE_POINTER).matches);
    (typing ? state.toolsFind : state.toolsPop.querySelector("[data-group]:not([hidden])"))?.focus({ preventScroll: true });
  } else if (focusBack) state.toolsBtn.focus();
}

function _flipTool(state, group) {
  if (!state.tools.available.includes(group)) return;
  const on = _own(state.tools.choice, group) !== true;
  state.tools.choice = { ...state.tools.choice, [group]: on };
  _writeStored(_storeChoice(_readStored(), { [group]: on }));
  _paintTools(state);
}

function _turnAllTools(state, id) {
  const section = _sectionsOf(state.tools).find((entry) => entry.id === id);
  if (!section) return;
  const on = section.groups.some((group) => _own(state.tools.choice, group) !== true);
  state.tools.choice = _turnAll(state.tools.choice, section.groups, on);
  _writeStored(_storeChoice(_readStored(), Object.fromEntries(section.groups.map((group) => [group, on]))));
  _paintTools(state);
}

function _fit(input) {
  if (!(input instanceof HTMLTextAreaElement)) return;
  input.style.height = "";
  const height = input.scrollHeight;
  if (!height) return;
  input.style.height = `${Math.min(height, FIELD_MAX_PX)}px`;
  input.style.overflowY = height > FIELD_MAX_PX ? "auto" : "hidden";
}

const _full = (state) => state.turns.length > MAX_FOLLOWUPS;

function _stop(state) {
  state.busy?.abort();
  state.busy = null;
}

function _appendInline(parent, nodes, state) {
  for (const node of nodes) {
    if (node.type === "text") parent.append(node.text);
    else if (node.type === "code") {
      const code = _el("code");
      code.textContent = node.text;
      parent.append(code);
    } else if (node.type === "strong" || node.type === "em") {
      const wrap = _el(node.type);
      _appendInline(wrap, node.children, state);
      parent.append(wrap);
    } else if (node.type === "cite") {
      for (const n of node.n) parent.append(_citeChip(state, n));
    }
  }
}

const _citeChip = (state, n) => {
  const result = state.results[n - 1];
  const label = _template(state.S.source, { n, site: result?.site || "" });
  if (!result?.url) {
    const span = _el("span", "tk-ai-cite");
    span.textContent = String(n);
    return span;
  }
  const link = _el("a", "tk-ai-cite");
  link.href = result.url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = String(n);
  link.setAttribute("aria-label", label);
  link.title = result.title || label;
  return link;
};

const _bodyNodes = (state, blocks) =>
  blocks.map((block) => {
    if (block.type === "pre") {
      const pre = _el("pre", "tk-ai-pre");
      const code = _el("code");
      code.textContent = block.text;
      pre.append(code);
      return pre;
    }
    if (block.type === "ul" || block.type === "ol") {
      const list = _el(block.type);
      if (block.type === "ol" && block.start !== 1) list.start = block.start;
      for (const item of block.items) {
        const li = _el("li");
        _appendInline(li, item, state);
        list.append(li);
      }
      return list;
    }
    const p = _el("p", block.type === "h" ? "tk-ai-h" : "");
    _appendInline(p, block.children, state);
    return p;
  });

const _tool = (act, label, svg) => {
  const button = _el("button", "tk-ai-tool");
  button.type = "button";
  button.dataset.act = act;
  button.setAttribute("aria-label", label);
  button.title = label;
  button.append(_icon(svg));
  return button;
};

const _turnView = (state, turn) => {
  const wrap = _el("div", "tk-ai-turn");
  const question = _el("div", "tk-ai-q");
  question.textContent = turn.q ?? state.query;
  const answer = _el("div", "tk-ai-a");
  const run = _el("div", "tk-ai-run");
  const runHead = _el("button", "tk-ai-run-head");
  runHead.type = "button";
  runHead.dataset.act = "run";
  runHead.setAttribute("aria-expanded", "true");
  const runTitle = _el("span", "tk-ai-run-title");
  const runUsed = _el("span", "tk-ai-run-used");
  runHead.append(_icon(ICON_SPIN), _icon(ICON_OK), _icon(ICON_HALT), runTitle, runUsed, _icon(ICON_CHEVRON));
  const runList = _el("div", "tk-ai-tl");
  runList.id = `tk-ai-tl-${++_ids}`;
  runHead.setAttribute("aria-controls", runList.id);
  run.append(runHead, runList);
  const meta = _el("p", "tk-ai-meta");
  meta.hidden = true;
  const body = _el("div", "tk-ai-body");
  const recs = _el("div", "tk-ai-recs");
  recs.hidden = true;
  const sources = _el("div", "tk-ai-srcs");
  const tools = _el("div", "tk-ai-tools");
  const copy = _tool("copy", state.S.copy, ICON_COPY);
  const retry = _tool("retry", state.S.retry, ICON_RETRY);
  tools.append(copy, retry);
  answer.append(run, meta, body, recs, sources, tools);
  wrap.append(question, answer);
  turn.view = { wrap, answer, run, runHead, runTitle, runUsed, runList, rows: new Map(), meta, body, recs, sources, tools, copy, retry };
  state.resize?.observe(wrap);
  return wrap;
};

function _paintSources(state, box, cited) {
  box.replaceChildren(
    ...cited.map((n) => {
      const result = state.results[n - 1];
      const name = result.site || result.title;
      const link = _el("a", "tk-ai-src");
      link.href = result.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.title = result.title;
      link.setAttribute("aria-label", _template(state.S[result.found ? "sourceFound" : "source"], { n, site: name }));
      const num = _el("b");
      num.textContent = String(n);
      const label = _el("span");
      label.textContent = name;
      link.append(num);
      if (result.found) link.append(_icon(ICON_FIND));
      link.append(label);
      return link;
    }),
  );
}

const _outNode = (text) => {
  const out = _el("div", "tk-ai-out");
  const arrow = _el("span", "tk-ai-arrow");
  arrow.setAttribute("aria-hidden", "true");
  arrow.textContent = "→";
  const value = _el("span");
  value.textContent = text;
  out.append(arrow, value);
  return out;
};

const _stepBody = (body) => {
  if (body.type === "web") {
    const box = _el("div", "tk-ai-web");
    if (body.queries.length) {
      const queries = _el("div", "tk-ai-qs");
      queries.append(...body.queries.map((query) => {
        const chip = _el("span", "tk-ai-qchip");
        chip.append(_icon(ICON_FIND), query);
        return chip;
      }));
      box.append(queries);
    }
    if (body.engines) {
      const engines = _el("div", "tk-ai-eng");
      engines.textContent = body.engines;
      box.append(engines);
    }
    if (body.result) box.append(_outNode(body.result));
    return box;
  }
  if (body.type === "pages") {
    const box = _el("div", "tk-ai-pages");
    box.append(...body.pages.map((page) => {
      const row = _el("div", "tk-ai-pg");
      row.toggleAttribute("data-failed", page.failed);
      const letter = _el("span", "tk-ai-pg-av");
      letter.setAttribute("aria-hidden", "true");
      letter.textContent = page.l;
      const url = _el("span", "tk-ai-pg-url");
      url.textContent = page.url;
      if (page.title) url.title = page.title;
      const tag = _el("span", "tk-ai-pg-tag");
      tag.textContent = page.tag;
      row.append(letter, url, tag);
      return row;
    }));
    return box;
  }
  const box = _el("div", "tk-ai-call");
  if (body.call) {
    const code = _el("div", "tk-ai-call-code");
    code.textContent = body.call;
    box.append(code);
  }
  if (body.result) box.append(_outNode(body.result));
  return box;
};

const _stepNode = (row) => {
  const node = _el("div", "tk-ai-st");
  node.dataset.st = row.st;
  const rail = _el("div", "tk-ai-st-rail");
  const dot = _el("span", "tk-ai-st-dot");
  dot.append(row.st === "run" ? _icon(ICON_STEP_SPIN) : _toolIcon(row.tool, row.st === "cut" ? 13 : 14, 2));
  rail.append(dot, _el("span", "tk-ai-st-line"));
  const main = _el("div", "tk-ai-st-main");
  const head = _el(row.body ? "button" : "div", "tk-ai-st-head");
  if (row.body) {
    head.type = "button";
    head.dataset.act = "step";
    head.dataset.key = row.key;
    head.setAttribute("aria-expanded", row.open ? "true" : "false");
  }
  const label = _el("span", "tk-ai-st-label");
  label.append(row.label || "");
  if (row.detail) {
    const detail = _el("span", "tk-ai-st-detail");
    detail.textContent = `· ${row.detail}`;
    label.append(" ", detail);
  }
  const time = _el("span", "tk-ai-st-time");
  time.textContent = row.time;
  head.append(label, time);
  if (row.body) head.append(_icon(ICON_CHEVRON));
  main.append(head);
  if (row.body && row.open) main.append(_stepBody(row.body));
  node.append(rail, main);
  return node;
};

function _paintRows(view, rows) {
  const list = view.runList;
  const keep = new Set();
  rows.forEach((row, i) => {
    const sig = JSON.stringify(row);
    let entry = view.rows.get(row.key);
    if (!entry || entry.sig !== sig) {
      const node = _stepNode(row);
      if (entry?.node.parentNode === list) entry.node.replaceWith(node);
      entry = { sig, node };
      view.rows.set(row.key, entry);
    }
    keep.add(row.key);
    const at = list.children[i];
    if (at !== entry.node) list.insertBefore(entry.node, at || null);
  });
  for (const [key, entry] of view.rows) {
    if (keep.has(key)) continue;
    entry.node.remove();
    view.rows.delete(key);
  }
}

function _paintRun(state, turn) {
  const view = turn.view;
  if (!view) return;
  const model = _timeline(_voice(state, turn), turn, { cited: turn.cited || [], latest: state.turns[state.turns.length - 1] === turn, results: state.results });
  view.run.hidden = model.hidden;
  if (model.hidden) return;
  view.run.dataset.state = model.state;
  view.runHead.setAttribute("aria-expanded", model.open ? "true" : "false");
  if (view.runTitle.textContent !== model.title) view.runTitle.textContent = model.title;
  const used = model.used.join(" ");
  if (view.runUsed.dataset.sig !== used) {
    view.runUsed.dataset.sig = used;
    view.runUsed.replaceChildren(...model.used.map((tool) => {
      const dot = _el("span");
      dot.append(_toolIcon(tool, 12, 2.2));
      return dot;
    }));
  }
  view.runList.hidden = !model.open;
  if (model.open) _paintRows(view, model.rows);
}

function _paint(state, turn) {
  const { answer, meta, body, sources, tools, copy, retry } = turn.view;
  const L = _voice(state, turn);
  const blocks = _blocks(turn.text, state.results.length);
  answer.dataset.state = turn.status;
  body.replaceChildren(..._bodyNodes(L, blocks));
  const cited = _cited(blocks).filter((n) => state.results[n - 1]?.url);
  turn.cited = cited;
  _paintRun(state, turn);
  if (turn.status === "error") meta.textContent = L.S[turn.error] || L.S.failed || "";
  else if (turn.status === "stopped" && !turn.text) meta.textContent = L.S.stoppedEmpty || "";
  else meta.textContent = "";
  meta.hidden = !meta.textContent;
  const settled = turn.status === "done" || turn.status === "stopped";
  if (settled) _paintSources(L, sources, [...cited].sort((a, b) => a - b));
  sources.hidden = !settled || !cited.length;
  const last = state.turns[state.turns.length - 1] === turn;
  tools.hidden = turn.status === "wait" || turn.status === "stream";
  copy.hidden = !turn.text;
  retry.hidden = !last;
}

const _nearBottom = (list) => list.scrollHeight - list.scrollTop - list.clientHeight < NEAR_BOTTOM_PX;

function _toBottom(state) {
  state.list.scrollTop = state.list.scrollHeight;
}

function _follow(state) {
  if (state.stuck) _toBottom(state);
}

function _repaint(state, turn) {
  if (state.frame) return;
  state.frame = requestAnimationFrame(() => {
    state.frame = 0;
    _paint(state, turn);
    _follow(state);
  });
}

function _controls(state) {
  const busy = Boolean(state.busy);
  state.card.toggleAttribute("data-busy", busy);
  if (state.send) state.send.setAttribute("aria-label", busy ? state.S.stop : state.S.send);
  if (state.input) {
    const full = _full(state);
    state.input.disabled = full;
    const placeholder = full ? state.S.limit : busy ? state.S.working || state.placeholder : state.placeholder;
    if (state.input.placeholder !== placeholder) {
      state.input.placeholder = placeholder;
      _fit(state.input);
    }
  }
  for (const turn of state.turns) if (turn.view) turn.view.retry.hidden = turn !== state.turns[state.turns.length - 1];
  _paintSuggestions(state);
}

function _paintSuggestions(state) {
  const box = state.suggestBox;
  if (!box) return;
  const left = state.suggestions.filter((q) => !state.asked.has(q));
  const now = [...box.children].map((chip) => chip.dataset.ask).join("\n");
  if (now !== left.join("\n")) {
    box.replaceChildren(
      ...left.map((q) => {
        const chip = _el("button", "tk-chip tk-ai-chip");
        chip.type = "button";
        chip.dataset.ask = q;
        chip.textContent = q;
        return chip;
      }),
    );
  }
  box.hidden = !left.length || _full(state) || Boolean(state.busy);
  _follow(state);
}

const _readStream = async (state, turn, res, signal) => {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  signal.addEventListener("abort", () => reader.cancel().catch(() => {}), { once: true });
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done || signal.aborted) return false;
    buffer += decoder.decode(value, { stream: true });
    const { events, rest } = _sse(buffer);
    buffer = rest;
    for (const { event, data } of events) {
      let payload = null;
      try {
        payload = JSON.parse(data);
      } catch {}
      const now = performance.now();
      if (event === "delta" && typeof payload?.t === "string") {
        _reached(turn, now);
        if (!turn.write) turn.write = { at: now, ms: null };
        turn.text += payload.t;
        turn.status = "stream";
        _repaint(state, turn);
      } else if (event === "lang") {
        if (_isLocale(payload?.locale)) {
          turn.locale = payload.locale;
          _repaint(state, turn);
        }
      } else if (event === "reset") {
        turn.text = "";
        turn.write = null;
        _repaint(state, turn);
      } else if (event === "step") {
        const step = _readStep(payload, now);
        if (!step || turn.steps.length >= MAX_STEPS || turn.steps.some((s) => s.i === step.i)) continue;
        _reached(turn, now);
        turn.write = null;
        turn.steps.push(step);
        _repaint(state, turn);
      } else if (event === "step-done") {
        if (_endStep(turn, payload, now)) _repaint(state, turn);
      } else if (event === "sources") {
        _addSources(state, payload);
        _repaint(state, turn);
      } else if (event === "titles") {
        turn.cards = _readCards(payload);
        _paintCards(state, turn);
      } else if (event === "done") {
        reader.cancel().catch(() => {});
        return true;
      } else if (event === "error") {
        reader.cancel().catch(() => {});
        turn.error = "failed";
        return null;
      }
    }
  }
};

const _readCards = (payload) => {
  const items = (Array.isArray(payload?.items) ? payload.items : []).slice(0, MAX_CARDS).flatMap((item) => {
    const title = typeof item?.title === "string" ? item.title.slice(0, MAX_SUGGESTION) : "";
    if (!title) return [];
    const year = Number.isInteger(item.year) && item.year > 1870 && item.year < 2100 ? item.year : 0;
    const req = item.req && (item.req.t === "movie" || item.req.t === "tv") && Number.isInteger(item.req.id) && item.req.id > 0 ? { t: item.req.t, id: item.req.id } : null;
    return [{
      title,
      year,
      why: typeof item.why === "string" ? item.why.slice(0, MAX_SUGGESTION * 2) : "",
      tag: CARD_TAGS.has(item.tag) ? item.tag : "",
      href: _safeUrl(item.href),
      img: typeof item.img === "string" && LOCAL_IMAGE.test(item.img) ? item.img : "",
      req,
      sent: item.sent === true,
    }];
  });
  const rq = typeof payload?.rq === "string" && REQUEST_PATH.test(payload.rq) ? payload.rq : "";
  return { heading: typeof payload?.heading === "string" ? payload.heading.slice(0, 60) : "", items, rq };
};

const _cardTag = (state, card, rq) => {
  if (card.tag === "request" && card.req && rq) {
    const button = _el("button", "tk-ai-tag tk-ai-req");
    button.type = "button";
    button.dataset.act = "request";
    button.dataset.rq = rq;
    button.dataset.t = card.req.t;
    button.dataset.id = String(card.req.id);
    button.textContent = (card.sent ? state.S.requested : state.S["tag.request"]) || "";
    button.setAttribute("aria-label", _template(state.S.requestTitled, { title: card.title }));
    if (card.sent) {
      button.disabled = true;
      button.classList.add("tk-ai-tag-on");
    }
    return button;
  }
  const label = card.tag === "request" ? state.S["tag.tmdb"] : state.S[`tag.${card.tag}`];
  if (!card.tag || !label) return null;
  const tag = _el("span", `tk-ai-tag${card.tag === "server" ? " tk-ai-tag-on" : ""}`);
  tag.textContent = label;
  return tag;
};

function _paintCards(state, turn) {
  const { recs } = turn.view;
  const cards = turn.cards;
  recs.hidden = !cards?.items.length;
  if (recs.hidden) return recs.replaceChildren();
  const nodes = [];
  if (cards.heading) {
    const heading = _el("div", "tk-ai-recs-h");
    heading.textContent = cards.heading;
    nodes.push(heading);
  }
  for (const card of cards.items) {
    const row = _el("div", "tk-ai-rec");
    const main = _el(card.href ? "a" : "span", "tk-ai-rec-main");
    if (card.href) {
      main.href = card.href;
      main.target = "_blank";
      main.rel = "noopener noreferrer";
    }
    const poster = _el("span", "tk-ai-poster");
    if (card.img) {
      const img = _el("img");
      img.src = card.img;
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      poster.append(img);
    }
    const text = _el("span", "tk-ai-rec-text");
    const name = _el("span", "tk-ai-rec-name");
    name.textContent = card.title;
    if (card.year) {
      const year = _el("span", "tk-ai-rec-year");
      year.textContent = ` · ${card.year}`;
      name.append(year);
    }
    text.append(name);
    if (card.why) {
      const why = _el("span", "tk-ai-rec-why");
      why.textContent = card.why;
      text.append(why);
    }
    main.append(poster, text);
    row.append(main);
    const tag = _cardTag(_voice(state, turn), card, cards.rq);
    if (tag) row.append(tag);
    nodes.push(row);
  }
  recs.replaceChildren(...nodes);
}

async function _request(state, button) {
  if (button.disabled) return;
  button.disabled = true;
  let ok = false;
  try {
    const res = await fetch(button.dataset.rq, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mediaType: button.dataset.t, tmdbId: Number(button.dataset.id), is4k: false }),
    });
    ok = res.ok && (await res.json().catch(() => null))?.ok === true;
  } catch {}
  const turn = _turnOf(state, button);
  const L = _voice(state, turn);
  button.textContent = (ok ? L.S.requested : L.S.requestFailed) || "";
  button.classList.toggle("tk-ai-tag-on", ok);
  if (!ok) {
    button.disabled = false;
    return;
  }
  const item = turn?.cards?.items.find((card) => card.req?.t === button.dataset.t && String(card.req.id) === button.dataset.id);
  if (item) item.sent = true;
  _saveChat(state);
}

function _addSources(state, payload) {
  const from = Number(payload?.from);
  const rows = Array.isArray(payload?.rows) ? payload.rows : [];
  if (!Number.isInteger(from) || from < 1 || from + rows.length > MAX_NUMBER) return;
  const found = payload.tool === "web";
  rows.forEach((row, i) => {
    const url = _safeUrl(row?.[1]);
    const name = typeof row?.[2] === "string" ? row[2].slice(0, 40) : "";
    state.results[from - 1 + i] = { n: from + i, title: String(row?.[0] ?? ""), url, site: name || _site(url), found };
  });
  if (typeof payload?.x === "string" && payload.x) state.extras.push(payload.x);
}

async function _stream(state, turn) {
  const index = state.turns.indexOf(turn);
  const controller = new AbortController();
  state.busy = controller;
  _controls(state);
  const started = performance.now();
  turn.t0 = started;
  try {
    const res = await fetch(`${API}/chat`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify(_chatBody(state, index, _searchAuth())),
      signal: controller.signal,
    });
    if (!res.ok || !res.body) {
      const data = await res.json().catch(() => null);
      turn.status = "error";
      turn.error = _errorKey(res.status, data?.error);
      return;
    }
    const finished = await _readStream(state, turn, res, controller.signal);
    turn.text = turn.text.trim();
    if (controller.signal.aborted) turn.status = "stopped";
    else if (finished === null) turn.status = "error";
    else if (finished) turn.status = turn.text ? "done" : "error";
    else turn.status = turn.text ? "stopped" : "error";
    if (turn.status === "error" && !turn.error) turn.error = "failed";
  } catch {
    turn.text = turn.text.trim();
    if (controller.signal.aborted) turn.status = "stopped";
    else {
      turn.status = "error";
      turn.error = "failed";
    }
  } finally {
    const ended = performance.now();
    turn.ms = ended - started;
    for (const step of turn.steps) if (step.st === "run") step.st = "cut";
    if (turn.write && turn.write.ms == null) turn.write.ms = Math.max(0, ended - turn.write.at);
    if (state.busy === controller) state.busy = null;
    if (!state.gone && turn.view) {
      if (state.frame) {
        cancelAnimationFrame(state.frame);
        state.frame = 0;
      }
      _paint(state, turn);
      _controls(state);
      _follow(state);
      _saveChat(state);
      if (index === 0 && turn.status === "done" && !state.suggested && state.turns[0] === turn) _suggest(state);
    }
  }
}

async function _ask(state, question) {
  if (state.busy || state.gone || (question !== null && _full(state))) return;
  const turn = {
    q: question,
    locale: "",
    text: "",
    status: "wait",
    error: "",
    ms: 0,
    t0: performance.now(),
    view: null,
    cards: null,
    cited: [],
    steps: [],
    pageN: state.results.length,
    pageMs: null,
    write: null,
    runOpen: undefined,
    stepOpen: {},
  };
  const previous = state.turns[state.turns.length - 1];
  state.turns.push(turn);
  state.list.append(_turnView(state, turn));
  if (previous?.view) _paintRun(state, previous);
  _paint(state, turn);
  state.stuck = true;
  _toBottom(state);
  await _stream(state, turn);
}

async function _suggest(state) {
  state.suggested = true;
  const first = state.turns[0];
  try {
    const res = await fetch(`${API}/suggest`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ctx: state.ctx, messages: [{ role: "assistant", content: first.text.slice(0, MAX_ANSWER) }], extra: state.extras }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok || !Array.isArray(data.questions)) return;
    state.suggestions = data.questions
      .filter((q) => typeof q === "string" && q.trim() && q.length <= MAX_SUGGESTION)
      .map((q) => q.trim())
      .slice(0, 3);
  } catch {
    return;
  }
  _saveChat(state);
  if (!state.gone) _paintSuggestions(state);
}

function _send(state, text) {
  const question = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_QUESTION);
  if (!question || state.busy || _full(state)) return;
  state.asked.add(question);
  _ask(state, question);
}

function _retry(state) {
  const turn = state.turns[state.turns.length - 1];
  if (!turn) return;
  _stop(state);
  state.turns.pop();
  if (turn.view) {
    state.resize?.unobserve(turn.view.wrap);
    turn.view.wrap.remove();
  }
  if (!state.turns.length) state.suggested = false;
  _controls(state);
  _ask(state, turn.q);
}

const _writeClipboard = async (text) => {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const area = _el("textarea", "tk-sr");
  area.value = text;
  area.setAttribute("readonly", "");
  document.body.append(area);
  area.select();
  const copied = document.execCommand("copy");
  area.remove();
  return copied;
};

async function _copy(state, button) {
  const wrap = button.closest(".tk-ai-turn");
  const turn = state.turns.find((t) => t.view?.wrap === wrap);
  if (!turn?.text) return;
  try {
    if (!(await _writeClipboard(turn.text))) return;
  } catch {
    return;
  }
  button.dataset.done = "";
  button.setAttribute("aria-label", state.S.copied);
  button.title = state.S.copied;
  setTimeout(() => {
    delete button.dataset.done;
    button.setAttribute("aria-label", state.S.copy);
    button.title = state.S.copy;
  }, COPIED_MS);
}

function _cover(card, hidden) {
  if (card.hidden !== hidden) card.hidden = hidden;
  const panel = card.closest(".results-slot-panel");
  if (panel && panel.hidden !== hidden) panel.hidden = hidden;
}

function _show(state, on) {
  const visible = !state.card.hidden;
  _cover(state.card, !on);
  if (!on) _openTools(state, false);
  if (visible !== on) {
    if (!on && state.busy) {
      _stop(state);
      if (state.turns.length === 1 && state.turns[0].status !== "done") {
        state.turns = [];
        state.list.replaceChildren();
      }
    }
  }
  if (on && !state.turns.length && !state.busy) _ask(state, null);
  else if (on && !visible) _follow(state);
}

function _hide(card) {
  _cover(card, true);
  const state = _byCard.get(card);
  if (state) _openTools(state, false);
  if (state?.busy) _stop(state);
}

function _syncPill(state) {
  const meta = document.getElementById("results-meta");
  let pill = document.querySelector(`.${PILL}`);
  if (!state || !meta) {
    pill?.remove();
    return;
  }
  const on = _isOn();
  if (!pill) {
    pill = _el("button", PILL);
    pill.type = "button";
    pill.append(_el("span", "tk-ai-switch"), document.createTextNode(""));
  }
  if (pill.parentElement !== meta) meta.append(pill);
  const label = state.S.pill || "AI";
  if (pill.lastChild.textContent !== label) pill.lastChild.textContent = label;
  pill.setAttribute("aria-pressed", on ? "true" : "false");
  pill.setAttribute("aria-label", on ? state.S.pillOn : state.S.pillOff);
  pill.lang = state.locale || "";
}

function _syncBadges(state) {
  const list = document.getElementById("results-list");
  if (!list || (!state && !list.querySelector(`.${BADGE}`))) return;
  const byUrl = state ? new Map(state.results.filter((r) => r.url).map((r) => [r.url, r.n])) : null;
  for (const row of list.querySelectorAll(".result-item, .degoog-result")) {
    const old = row.querySelector(`.${BADGE}`);
    const link = row.querySelector("a.result-title, a.degoog-result--title") || row.querySelector("a[href]");
    const n = byUrl && link ? byUrl.get(_safeUrl(link.href)) : undefined;
    if (!n) {
      old?.remove();
      continue;
    }
    if (old?.dataset.n === String(n)) continue;
    old?.remove();
    const badge = _el("span", BADGE);
    badge.dataset.n = String(n);
    badge.textContent = String(n);
    badge.title = _template(state.S.result, { n });
    const name = row.querySelector(".tk-site-name");
    const cite = row.querySelector("cite.result-cite, .degoog-result--cite");
    if (name) name.append(badge);
    else if (cite) cite.after(badge);
    else link.before(badge);
  }
}

const _panelsMove = (on) =>
  on &&
  Boolean(window.matchMedia?.(DESKTOP).matches) &&
  !document.getElementById("results-page")?.classList.contains("centered-mode") &&
  !document.getElementById("results-layout")?.classList.contains("media-mode");

const _othersIn = (slot, card) => (slot ? [...slot.children].filter((el) => !el.hidden && !el.contains(card) && el.getClientRects().length > 0) : []);

function _pin(state, on) {
  const column = document.getElementById("sidebar-col");
  const above = document.getElementById("slot-above-sidebar");
  const below = document.getElementById("slot-below-sidebar");
  const card = on && state && !state.card.hidden ? state.card : null;
  const low = Boolean(card?.closest("#slot-below-sidebar"));
  column?.classList.toggle(PIN_CLASS, Boolean(card) && !low && !_othersIn(above, card).length && !_othersIn(below, card).length);
  below?.classList.toggle(PIN_CLASS, Boolean(card) && low && !_othersIn(below, card).length);
}

const _movesPanels = (state, on) =>
  on && Boolean(state) && !state.card.hidden && (!state.card.closest("#slot-below-sidebar") || state.card.hasAttribute("data-wide"));

function _placePanels(on) {
  const panels = document.getElementById("results-sidebar");
  const main = document.getElementById("results-main");
  const column = document.getElementById("sidebar-col");
  if (!panels || !main || !column) return;
  if (_panelsMove(on)) {
    const list = document.getElementById("results-list");
    const after = list?.parentElement === main ? list : null;
    if (panels.parentElement !== main || (after && panels.previousElementSibling !== after)) main.insertBefore(panels, after ? after.nextElementSibling : null);
    panels.classList.add(PANELS_CLASS);
    return;
  }
  panels.classList.remove(PANELS_CLASS);
  if (panels.parentElement === column) return;
  const below = document.getElementById("slot-below-sidebar");
  column.insertBefore(panels, below?.parentElement === column ? below : null);
}

async function _openGate(gate) {
  try {
    const res = await fetch(`${API}/card`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ctx: gate.dataset.ctx, page: gate.dataset.page }),
    });
    const data = res.ok ? await res.json() : null;
    if (data?.html && gate.isConnected) gate.outerHTML = data.html;
  } catch {}
}

function _openGates() {
  for (const gate of document.querySelectorAll(GATE)) {
    if (_gates.has(gate)) continue;
    _gates.add(gate);
    _openGate(gate);
  }
}

function _sync() {
  _syncUrl();
  _openGates();
  for (const state of _states) {
    if (state.card.isConnected) continue;
    _stop(state);
    state.resize?.disconnect();
    state.gone = true;
    _states.delete(state);
  }
  const cards = [...document.querySelectorAll(CARD)];
  const card = _page() <= 1 ? cards[cards.length - 1] : null;
  const state = card ? _stateOf(card) : null;
  for (const other of cards) if (other !== card || !state) _hide(other);
  _syncPill(state);
  const on = Boolean(state) && _isOn();
  if (state) {
    _show(state, on);
    _applyWide(state, on && _isWide());
  } else document.documentElement.classList.remove(WIDE_CLASS, SIDE_CLASS);
  _placePanels(_movesPanels(state, on));
  _pin(state, on);
  _syncBadges(on ? state : null);
}

function _queue() {
  if (_queued) return;
  _queued = true;
  queueMicrotask(() => {
    _queued = false;
    _sync();
  });
}

const _turnOf = (state, node) => {
  const wrap = node.closest(".tk-ai-turn");
  return state.turns.find((turn) => turn.view?.wrap === wrap) || null;
};

function _toggleRun(state, button) {
  const turn = _turnOf(state, button);
  if (!turn || !SETTLED.has(turn.status)) return;
  turn.runOpen = button.getAttribute("aria-expanded") !== "true";
  _paintRun(state, turn);
}

function _toggleStep(state, button) {
  const turn = _turnOf(state, button);
  if (!turn?.view) return;
  const key = button.dataset.key;
  const focused = document.activeElement === button;
  turn.stepOpen[key] = button.getAttribute("aria-expanded") !== "true";
  _paintRun(state, turn);
  if (focused) [...turn.view.runList.querySelectorAll('[data-act="step"]')].find((head) => head.dataset.key === key)?.focus();
}

function _closeToolsOutside(target) {
  for (const state of _states) {
    if (state.toolsOpen && !state.toolsPop.contains(target) && !state.toolsBtn.contains(target)) _openTools(state, false);
  }
}

function _onClick(event) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  _closeToolsOutside(target);
  if (target.closest(`.${PILL}`)) {
    _setOn(!_isOn());
    _sync();
    return;
  }
  const card = target.closest(CARD);
  const state = card ? _byCard.get(card) : null;
  if (!state) return;
  const chip = target.closest("[data-ask]");
  if (chip) {
    _send(state, chip.dataset.ask);
    _paintSuggestions(state);
    return;
  }
  const option = target.closest("[data-group]");
  if (option) {
    _flipTool(state, option.dataset.group);
    return;
  }
  const button = target.closest("[data-act]");
  const act = button?.dataset.act;
  if (act === "tools") _openTools(state, !state.toolsOpen);
  else if (act === "tools-done") _openTools(state, false, true);
  else if (act === "tools-all") _turnAllTools(state, button.dataset.section);
  else if (act === "run") _toggleRun(state, button);
  else if (act === "step") _toggleStep(state, button);
  else if (act === "request") {
    event.preventDefault();
    _request(state, button);
  } else if (act === "wide") _setWide(state, !state.card.hasAttribute("data-wide"));
  else if (act === "close") {
    _setOn(false);
    _sync();
  } else if (act === "send") {
    if (state.busy) _stop(state);
    else _submit(state);
  } else if (act === "copy") _copy(state, button);
  else if (act === "retry") _retry(state);
}

function _submit(state) {
  if (!state.input) return;
  const text = state.input.value;
  state.input.value = "";
  _fit(state.input);
  _send(state, text);
}

function _onKey(event) {
  const open = event.key === "Escape" && !event.isComposing ? [..._states].find((state) => state.toolsOpen) : null;
  if (open) {
    event.preventDefault();
    _openTools(open, false, true);
    return;
  }
  if (event.key === "Escape" && document.documentElement.classList.contains(WIDE_CLASS)) {
    for (const state of _states) if (state.card.hasAttribute("data-wide")) _setWide(state, false);
    return;
  }
  if (!_enterSends(event)) return;
  const input = event.target instanceof Element ? event.target.closest(".tk-ai-input") : null;
  const card = input?.closest(CARD);
  const state = card ? _byCard.get(card) : null;
  if (!state || state.input !== input) return;
  event.preventDefault();
  if (!state.busy) _submit(state);
}

function _onInput(event) {
  const target = event.target;
  const card = target instanceof Element ? target.closest(CARD) : null;
  const state = card ? _byCard.get(card) : null;
  if (!state) return;
  if (target === state.toolsFind) _findTools(state, target.value);
  else if (target === state.input) _fit(target);
}

function _start() {
  document.addEventListener("click", _onClick);
  document.addEventListener("keydown", _onKey);
  document.addEventListener("input", _onInput);
  window.addEventListener("storage", (event) => {
    if (event.key === STORE_KEY) _queue();
    if (event.key !== TOOLS_KEY) return;
    for (const state of _states) {
      state.tools.choice = _toolChoice(state.tools.available, state.tools.off, _readStored());
      _paintTools(state);
    }
  });
  window.addEventListener("popstate", _queue);
  window.matchMedia?.(DESKTOP).addEventListener?.("change", _queue);
  window.addEventListener("resize", () => {
    if (document.documentElement.classList.contains(WIDE_CLASS)) _placeWide();
    for (const state of _states) {
      _fit(state.input);
      _sizeTools(state);
    }
  }, { passive: true });
  new MutationObserver((records) => {
    if (records.every((record) => record.target instanceof Element && record.target.closest(CARD))) return;
    _queue();
  }).observe(document.body || document.documentElement, { childList: true, subtree: true });
  _sync();
}

if (typeof document !== "undefined") _start();
