const USER_AGENT = "Trankil degoog plugin (+https://github.com/Arkmind/trankil)";
const MIN_GAP_MS = 2000;
const FETCH_TIMEOUT_MS = 6000;
const DAY_MS = 24 * 60 * 60 * 1000;
const FAIL_MS = 60 * 60 * 1000;
const MAX_MAPS = 12;

const PAGES = {
  cs2: { wiki: "counterstrike", page: "Portal:Maps/CS2", parse: (text) => _gallery(_section(text, "Active Duty Map Pool")) },
  valorant: { wiki: "valorant", page: "Portal:Maps", parse: (text) => _list(text, "Current Competitive Map Pool") },
};

let _queue = Promise.resolve();
let _last = 0;

const _wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const _throttled = (task) => {
  const run = _queue.then(async () => {
    const gap = _last + MIN_GAP_MS - Date.now();
    if (gap > 0) await _wait(gap);
    _last = Date.now();
    return task();
  });
  _queue = run.catch(() => {});
  return run;
};

const _section = (text, title) => {
  const start = text.search(new RegExp(`^==\\s*${title}\\s*==\\s*$`, "m"));
  if (start < 0) return "";
  const rest = text.slice(start).split("\n").slice(1).join("\n");
  const end = rest.search(/^==[^=]/m);
  return end < 0 ? rest : rest.slice(0, end);
};

const _clean = (s) =>
  String(s || "")
    .replace(/<[^>]*>/g, "")
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/'''?/g, "")
    .trim();

const _gallery = (section) =>
  section
    .split("\n")
    .filter((line) => /^\s*(?:File|Image):/i.test(line))
    .map((line) => _clean(line.split("|").pop()))
    .filter((name) => name && name.length <= 40);

const _list = (text, title) => {
  const at = text.indexOf(title);
  if (at < 0) return [];
  const out = [];
  for (const line of text.slice(at + title.length).split("\n").slice(1)) {
    const m = line.match(/^:?\*\s*(.+)$/);
    if (m) out.push(_clean(m[1]));
    else if (out.length && line.trim()) break;
  }
  return out.filter((name) => name && name.length <= 40);
};

export const parseMapPool = (game, wikitext) => {
  const page = PAGES[game];
  if (!page || typeof wikitext !== "string") return [];
  return [...new Set(page.parse(wikitext))].slice(0, MAX_MAPS);
};

export const poolPage = (game) => {
  const page = PAGES[game];
  return page ? `https://liquipedia.net/${page.wiki}/${page.page.replace(/ /g, "_")}` : "";
};

const _apiUrl = (game) => {
  const { wiki, page } = PAGES[game];
  const params = new URLSearchParams({ action: "query", prop: "revisions", rvprop: "content", rvslots: "main", format: "json", formatversion: "2", redirects: "1", titles: page });
  return `https://liquipedia.net/${wiki}/api.php?${params}`;
};

const _fetchPool = async (doFetch, game) => {
  const res = await doFetch(_apiUrl(game), {
    headers: { "User-Agent": USER_AGENT, "Accept-Encoding": "gzip", Accept: "application/json" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from liquipedia.net`);
  const data = await res.json();
  const text = data?.query?.pages?.[0]?.revisions?.[0]?.slots?.main?.content;
  return parseMapPool(game, text);
};

export const mapPool = async (doFetch, cache, game) => {
  if (!PAGES[game] || typeof doFetch !== "function") return null;
  const key = `pool:${game}`;
  const hit = await cache?.get(key);
  if (hit) return hit.maps.length ? hit : null;
  try {
    const maps = await _throttled(() => _fetchPool(doFetch, game));
    const value = { maps, page: poolPage(game), at: Date.now() };
    await cache?.set(key, value, maps.length ? DAY_MS : FAIL_MS);
    return maps.length ? value : null;
  } catch (err) {
    console.debug(`[trankil-esports-slot] liquipedia: ${err?.message || err}`);
    await cache?.set(key, { maps: [], page: poolPage(game), at: Date.now() }, FAIL_MS);
    return null;
  }
};
