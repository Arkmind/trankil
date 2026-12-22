const RESULT_SCAN = 10;
const ANCHOR_SCAN = 3;
const MIN_SITELINKS = 2;
const MAX_SITELINKS = 6;
const NAME_SHARE = 0.6;
const HOME_SEGMENT = /^(?:[a-z]{2}(?:[-_][a-z]{2,4})?|index\.[a-z]+|home|accueil)$/i;
const TITLE_SPLIT = /\s+[-–—|·:]\s+/;
const SITE_OPERATOR = /(?:^|\s)-?site:/i;
const SHARED_HOSTS = new Set(["github.io", "gitlab.io", "blogspot.com", "wordpress.com", "tumblr.com", "substack.com", "medium.com", "fandom.com", "wixsite.com", "netlify.app", "vercel.app", "pages.dev", "herokuapp.com", "neocities.org", "readthedocs.io", "itch.io", "bandcamp.com"]);
const SECOND_LEVEL = /^(?:co|com|org|net|gov|gouv|edu|ac|or|ne|go)$/;
const RELATED_ID = "tk-related";
const ENGINES_ID = "tk-engines";

const _compact = (text) =>
  String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const _siteKey = (host) => String(host || "").toLowerCase().replace(/^www\./, "");

const _siteDomain = (host) => {
  const labels = _siteKey(host).split(".");
  const tld = labels[labels.length - 1] || "";
  const take = labels.length > 2 && tld.length === 2 && SECOND_LEVEL.test(labels[labels.length - 2]) ? 3 : 2;
  return labels.slice(-take).join(".");
};

const _sameSite = (top, host) => {
  if (_siteKey(top) === _siteKey(host)) return true;
  const domain = _siteDomain(top);
  return domain.includes(".") && !SHARED_HOSTS.has(domain) && _siteDomain(host) === domain;
};

const _siteLabel = (host) =>
  _siteKey(host)
    .split(".")
    .slice(0, -1)
    .reduce((best, label) => (label.length > best.length ? label : best), "");

const _parseUrl = (href) => {
  try {
    return new URL(href);
  } catch {
    return null;
  }
};

const _urlKey = (url) => `${_siteKey(url.hostname)}${url.pathname.replace(/\/+$/, "")}${url.search}`;

const _isHome = (url) => {
  if (!url || url.search) return false;
  const parts = url.pathname.split("/").filter(Boolean);
  return parts.length === 0 || (parts.length === 1 && HOME_SEGMENT.test(parts[0]));
};

const _nameMatches = (query, host) => {
  const q = _compact(query);
  const label = _compact(_siteLabel(host));
  if (label.length < 3 || q.length < 3) return false;
  if (q.includes(label)) return label.length / q.length >= NAME_SHARE;
  if (label.includes(q)) return q.length / label.length >= NAME_SHARE;
  return false;
};

const _isNavigational = (query, top) => _isHome(top.url) || _nameMatches(query, top.url.hostname);

const _anchorIndex = (query, rows) => {
  if (SITE_OPERATOR.test(query)) return -1;
  return rows
    .slice(0, ANCHOR_SCAN)
    .findIndex((row, i) => (i === 0 ? _isNavigational(query, row) : _isHome(row.url) && _nameMatches(query, row.url.hostname)));
};

const _pickSitelinks = (query, rows, at = _anchorIndex(query, rows)) => {
  const top = rows[at];
  if (!top) return [];
  const seen = new Set([_urlKey(top.url)]);
  const picked = [];
  for (const row of rows.slice(at + 1)) {
    if (!_sameSite(top.url.hostname, row.url.hostname)) continue;
    const key = _urlKey(row.url);
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(row);
  }
  return picked.length >= MIN_SITELINKS ? picked.slice(0, MAX_SITELINKS) : [];
};

const _titleParts = (title) =>
  String(title || "")
    .split(TITLE_SPLIT)
    .map((part) => part.trim())
    .filter(Boolean);

const _brandParts = (titles) => {
  const counts = new Map();
  for (const title of titles) {
    for (const part of new Set(_titleParts(title).map(_compact).filter(Boolean))) {
      counts.set(part, (counts.get(part) || 0) + 1);
    }
  }
  return new Set([...counts].filter(([, n]) => n > 1).map(([part]) => part));
};

const _isBrand = (part, label, brands) => {
  const c = _compact(part);
  if (!c || brands.has(c)) return true;
  if (label.length < 3) return false;
  return c.includes(label) || (c.length >= 4 && label.includes(c));
};

const _shortTitle = (title, label, brands) => {
  const parts = _titleParts(title);
  if (parts.length < 2) return String(title || "").trim();
  const kept = parts.filter((part) => !_isBrand(part, label, brands));
  return kept.length && kept.length < parts.length ? kept.join(" – ") : String(title).trim();
};

const _t = (key, fallback, vars) => {
  const value = typeof window.t === "function" ? window.t(key, vars) : key;
  if (value && value !== key) return value;
  return Object.entries(vars || {}).reduce((text, [name, v]) => text.replaceAll(`{${name}}`, v), fallback);
};

const _el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

const _api = () => window.degoog?.results ?? null;

const _query = () =>
  _api()?.current?.().query ?? document.getElementById("results-search-input")?.value ?? "";

const _searchId = () => String(_api()?.current?.().search ?? _query());

const _pageNumber = (pagination) => {
  const current = pagination?.querySelector('[aria-current="page"]')?.textContent;
  const label = pagination?.querySelector(".pagination-page-label")?.textContent;
  return Number((current || label || "").match(/\d+/)?.[0] || 1);
};

const _onFirstWebPage = () => {
  if (document.getElementById("results-layout")?.classList.contains("media-mode")) return false;
  const current = _api()?.current?.();
  if (current && current.type !== "web") return false;
  return _pageNumber(document.getElementById("pagination")) === 1;
};

const _readRow = (el) => {
  const link = el.querySelector("a.result-title");
  const url = _parseUrl(link?.href);
  if (!link || !url) return null;
  const snippet = el.querySelector(".result-snippet");
  const date = snippet?.querySelector(".result-date")?.textContent || "";
  const text = (snippet?.textContent || "").slice(date.length).trim();
  return { el, link, url, title: link.textContent.trim(), snippet: text };
};

const _sitelinkItem = (row, label, brands) => {
  const item = _el("li", "tk-sitelink");
  const a = _el("a", "tk-sitelink-link");
  a.href = row.link.getAttribute("href");
  for (const attr of ["target", "rel"]) {
    const value = row.link.getAttribute(attr);
    if (value) a.setAttribute(attr, value);
  }
  a.append(_el("span", "tk-sitelink-title", _shortTitle(row.title, label, brands)));
  if (row.snippet) a.append(_el("span", "tk-sitelink-snippet", row.snippet));
  item.append(a);
  return item;
};

const _sitelinksBlock = (top, links, query) => {
  const host = _siteKey(top.url.hostname);
  const label = _compact(_siteLabel(host));
  const brands = _brandParts([top, ...links].map((row) => row.title));
  const block = _el("div", "tk-sitelinks");
  const list = _el("ul", "tk-sitelinks-list");
  list.setAttribute("aria-label", _t("trankil.sitelinks.label", "Pages on {host}", { host }));
  for (const row of links) list.append(_sitelinkItem(row, label, brands));
  block.append(list);
  if (typeof window.degoog?.search === "function") {
    const more = _el("button", "tk-sitelinks-more", _t("trankil.sitelinks.more", "More results from {host}", { host }));
    more.type = "button";
    more.dataset.query = `site:${host} ${query}`.trim();
    block.append(more);
  }
  return block;
};

function _syncSitelinks() {
  const list = document.getElementById("results-list");
  if (!list) return;
  list.querySelectorAll(".tk-sitelinks").forEach((node) => node.remove());
  list.querySelectorAll(".tk-folded").forEach((node) => node.classList.remove("tk-folded"));
  if (!_onFirstWebPage()) return;
  const rows = [...list.children]
    .filter((el) => el.classList.contains("degoog-result"))
    .slice(0, RESULT_SCAN)
    .map(_readRow)
    .filter(Boolean);
  const query = _query();
  const at = _anchorIndex(query, rows);
  const links = _pickSitelinks(query, rows, at);
  if (!links.length) return;
  for (const row of links) row.el.classList.add("tk-folded");
  const top = rows[at];
  (top.el.querySelector(".result-body") || top.el).append(_sitelinksBlock(top, links, query));
}

const _relatedSection = (main) => {
  const existing = document.getElementById(RELATED_ID);
  if (existing) return existing;
  const section = _el("section", "tk-related");
  section.id = RELATED_ID;
  section.hidden = true;
  section.setAttribute("aria-labelledby", `${RELATED_ID}-h`);
  const heading = _el("h2", "tk-related-title", _t("trankil.related.title", "Related searches"));
  heading.id = `${RELATED_ID}-h`;
  section.append(heading);
  const pagination = document.getElementById("pagination");
  main.insertBefore(section, pagination?.parentElement === main ? pagination : null);
  return section;
};

function _clearRelated(section) {
  section.hidden = true;
  section.replaceChildren(section.firstElementChild);
  delete section.dataset.search;
}

function _syncRelated() {
  const sidebar = document.getElementById("results-sidebar");
  const main = document.getElementById("results-main");
  if (!sidebar || !main) return;
  const section = _relatedSection(main);
  const search = _searchId();
  const panel = [...sidebar.children].find((el) => el.querySelector(".related-search-link"));
  if (panel) {
    panel.classList.add("open");
    section.replaceChildren(section.firstElementChild, panel);
    section.hidden = false;
    section.dataset.search = search;
    return;
  }
  if (sidebar.querySelector(".skeleton-sidebar") || section.dataset.search !== search) _clearRelated(section);
}

const _enginesSection = (main) => {
  const section = document.getElementById(ENGINES_ID) || _el("section", "tk-engines");
  if (!section.id) {
    section.id = ENGINES_ID;
    section.hidden = true;
  }
  if (section.parentElement !== main || section.nextElementSibling) main.append(section);
  return section;
};

function _syncEngines() {
  const sidebar = document.getElementById("results-sidebar");
  const main = document.getElementById("results-main");
  if (!sidebar || !main) return;
  const section = _enginesSection(main);
  const search = _searchId();
  const panel = sidebar.querySelector(".engine-performance-panel");
  if (panel) {
    section.replaceChildren(panel);
    section.hidden = false;
    section.dataset.search = search;
    return;
  }
  if (sidebar.querySelector(".skeleton-sidebar") || section.dataset.search !== search) {
    section.hidden = true;
    section.replaceChildren();
    delete section.dataset.search;
  }
}

function _onMoreClick(event) {
  const button = event.target.closest?.(".tk-sitelinks-more");
  if (!button?.dataset.query || typeof window.degoog?.search !== "function") return;
  event.preventDefault();
  const input = document.getElementById("results-search-input");
  if (input) input.value = button.dataset.query;
  window.degoog.search(button.dataset.query);
}

let _frame = 0;

function _schedule() {
  if (_frame) return;
  _frame = requestAnimationFrame(() => {
    _frame = 0;
    _syncSitelinks();
    _syncRelated();
    _syncEngines();
  });
}

function _watch() {
  const targets = ["results-list", "results-sidebar", "pagination"]
    .map((id) => document.getElementById(id))
    .filter(Boolean);
  if (!targets.length) return;
  const observer = new MutationObserver(_schedule);
  for (const target of targets) observer.observe(target, { childList: true });
  window.addEventListener("degoog-results-ready", _schedule);
  window.addEventListener("degoog-results-settled", _schedule);
  document.addEventListener("click", _onMoreClick);
  _schedule();
}

if (typeof document !== "undefined") _watch();
