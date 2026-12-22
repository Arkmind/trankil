import { SLOT_POSITIONS, link, esc, fetchJson, localize, makeT, offerAiTools, queryLocale, safeUrl, source, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { languageColor } from "./lib/languages.js";

const NS = "trankil-github-slot";
const KIND = "github";
const API = "https://api.github.com";
const CACHE_TTL_MS = 60 * 60 * 1000;
const MAX_DESCRIPTION = 200;
const SEARCH_SIZE = 10;
const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";
const DATE_ONLY = new RegExp(`^(?:${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH},?\\s+\\d{4}|\\d{4}-\\d{2}-\\d{2}|\\d{4}/\\d{2}/\\d{2})$`, "i");

const OWNER = "[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})";
const REPO = "[A-Za-z0-9._-]{1,100}";
const NAME = "[A-Za-z0-9][A-Za-z0-9._-]{0,99}";
const SUFFIX = "(?:\\s+repo(?:sitory)?)?";

const TARGET = `(?:(?<owner>${OWNER})/(?<repo>${REPO})|(?<name>${NAME}))`;
const KIND_FR = "(?:depots?|projets?|code\\s+source)";
const KIND_ANY = `(?:${KIND_FR}|repo(?:sitory)?)`;
const OF = "(?:(?:de|du)\\s+(?:projet\\s+)?|d'\\s*)?";

const PATTERNS = [
  [new RegExp(`^(?:https?://)?(?:www\\.)?github\\.com/(?<owner>${OWNER})/(?<repo>${REPO}?)(?:\\.git)?/?$`, "i")],
  [new RegExp(`^(?<owner>${OWNER})/(?<repo>${REPO})\\s+(?:on\\s+)?(?:github|gh)${SUFFIX}$`, "i")],
  [new RegExp(`^(?:github|gh)(?:\\s+repo(?:sitory)?)?\\s+(?<owner>${OWNER})/(?<repo>${REPO})$`, "i")],
  [new RegExp(`^(?<name>${NAME})\\s+(?:on\\s+)?github${SUFFIX}$`, "i")],
  [new RegExp(`^github\\s+repo(?:sitory)?\\s+(?<name>${NAME})$`, "i")],
  [new RegExp(`^(?:(?:le|un)\\s+)?(?<kind>${KIND_ANY})\\s+(?:github|gh)\\s+${OF}${TARGET}$`, "i")],
  [new RegExp(`^(?:(?:le|un)\\s+)?(?<kind>${KIND_ANY})\\s+${OF}${TARGET}\\s+(?:sur\\s+)?(?:github|gh)$`, "i")],
  [new RegExp(`^${TARGET}\\s+sur\\s+(?:github|gh)$`, "i"), "fr"],
  [new RegExp(`^${TARGET}\\s+(?:${KIND_FR})\\s+(?:github|gh)$`, "i"), "fr"],
  [new RegExp(`^(?:github|gh)\\s+(?:du\\s+projet|${KIND_FR})\\s+${TARGET}$`, "i"), "fr"],
];

const STOP_NAMES = new Set([
  "a", "an", "the", "my", "your", "is", "what", "how", "why", "who", "use", "using", "open", "free", "private", "public",
  "new", "create", "delete", "learn", "tutorial", "alternative", "alternatives", "vs", "login", "log", "signin", "sign",
  "signup", "register", "account", "pages", "actions", "action", "desktop", "copilot", "status", "pricing", "price",
  "enterprise", "cli", "docs", "doc", "api", "gist", "gists", "student", "students", "education", "careers", "jobs",
  "download", "app", "token", "tokens", "ssh", "password", "2fa", "support", "help", "codespaces", "marketplace",
  "sponsors", "discussions", "issues", "release", "releases", "profile", "stars", "trending", "explore", "settings",
  "notifications", "security", "packages", "wiki", "repo", "repos", "repository", "repositories", "search", "mobile",
  "universe", "blog", "outage", "down", "workflow", "workflows", "runner", "runners", "octocat", "models", "spark",
  "git", "github", "gh", "page", "readme", "markdown", "badge", "badges", "student-pack", "projects", "org", "orgs",
  "depot", "depots", "projet", "projets", "code", "source", "connexion", "inscription", "compte", "tarif", "tarifs",
  "prix", "gratuit", "telecharger", "tuto", "tutoriel", "creer", "supprimer", "cle", "jeton", "mon", "ma", "mes", "le",
  "la", "les", "un", "une", "quoi", "comment", "pourquoi", "fichier", "dossier", "branche", "etudiant", "prive", "sur", "avec",
]);

const RESERVED_OWNERS = new Set([
  "orgs", "explore", "settings", "login", "search", "about", "topics", "collections", "enterprise", "pricing",
  "features", "notifications", "new", "marketplace", "sponsors", "trending", "codespaces", "organizations", "apps",
  "users", "site", "security", "customer-stories", "team", "readme", "issues", "pulls", "discussions", "events",
]);

let _token = "";
let _cache = null;

const _key = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");

const _flat = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘]/g, "'");

export const parseQuery = (query) => {
  const text = _flat(String(query || "").trim().replace(/\s+/g, " "));
  for (const [pattern, hint] of PATTERNS) {
    const g = text.match(pattern)?.groups;
    if (!g) continue;
    const lang = hint || (g.kind && !/^repo/i.test(g.kind) ? "fr" : undefined);
    const extra = lang ? { lang } : {};
    if (g.owner && g.repo && !/^\.+$/.test(g.repo) && !RESERVED_OWNERS.has(g.owner.toLowerCase())) return { owner: g.owner, repo: g.repo.replace(/\.git$/i, ""), ...extra };
    if (g.name && !STOP_NAMES.has(g.name.toLowerCase()) && /[a-z]/i.test(g.name)) return { name: g.name, ...extra };
  }
  return null;
};

const _headers = () => ({
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "trankil-degoog",
  ...(_token ? { Authorization: `Bearer ${_token}` } : {}),
});

const _repoFields = (r) => ({
  full_name: String(r.full_name || ""),
  html_url: safeUrl(r.html_url),
  description: r.description ? String(r.description) : "",
  language: r.language ? String(r.language) : "",
  stars: Number(r.stargazers_count) || 0,
  forks: Number(r.forks_count) || 0,
  license: r.license?.spdx_id && r.license.spdx_id !== "NOASSERTION" ? String(r.license.spdx_id) : "",
  archived: Boolean(r.archived),
});

const _findRepo = async (context, parsed) => {
  if (parsed.owner) {
    const data = await fetchJson(context, `${API}/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`, { headers: _headers() }).catch((err) => {
      if (/^HTTP 404\b/.test(err?.message)) return null;
      throw err;
    });
    return data?.full_name ? data : null;
  }
  const q = encodeURIComponent(`${parsed.name} in:name`);
  const data = await fetchJson(context, `${API}/search/repositories?q=${q}&sort=stars&order=desc&per_page=${SEARCH_SIZE}`, { headers: _headers() });
  const wanted = _key(parsed.name);
  return (data?.items || []).find((item) => _key(item?.name) === wanted) || null;
};

const _latestRelease = async (context, fullName) => {
  try {
    const path = fullName.split("/").map(encodeURIComponent).join("/");
    const rel = await fetchJson(context, `${API}/repos/${path}/releases/latest`, { headers: _headers() });
    if (!rel?.tag_name) return null;
    const tag = String(rel.tag_name);
    const name = String(rel.name || "")
      .replace(tag, "")
      .replace(tag.replace(/^v(?=\d)/i, ""), "")
      .replace(/[[\]()]/g, " ")
      .replace(/^[\s·:–—-]+|[\s·:–—-]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    const same = _key(name) === _key(tag) || _key(name) === _key(tag.replace(/^v/i, "")) || DATE_ONLY.test(name);
    return { tag, name: same ? "" : name, date: rel.published_at || "", url: safeUrl(rel.html_url) };
  } catch (err) {
    console.debug(`[${NS}] no release: ${err?.message || err}`);
    return null;
  }
};

const _load = async (context, parsed) => {
  const key = parsed.owner ? `repo:${parsed.owner}/${parsed.repo}`.toLowerCase() : `name:${parsed.name.toLowerCase()}`;
  const cached = await _cache?.get(key);
  if (cached) return cached.missing ? null : cached;
  const raw = await _findRepo(context, parsed);
  if (!raw) {
    await _cache?.set(key, { missing: true });
    return null;
  }
  const repo = _repoFields(raw);
  if (!repo.full_name || !repo.html_url) return null;
  const out = { repo, release: await _latestRelease(context, repo.full_name) };
  await _cache?.set(key, out);
  return out;
};

const _plain = (s, max = MAX_DESCRIPTION) => {
  const text = String(s || "").replace(/\s+/g, " ").trim();
  const cut = text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
  return esc(cut).replace(/\{\{/g, "{&#123;");
};

const _icon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="6" r="2.5"></circle><circle cx="6" cy="18" r="2.5"></circle><circle cx="18" cy="8" r="2.5"></circle><path d="M6 8.5v7M18 10.5c0 4-6 3-10 6"></path></svg>`;


export const renderRepo = (slot, { repo, release }, locale) => {
  const tr = makeT(slot, NS);
  const compact = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });
  const plural = new Intl.PluralRules(locale).select(repo.forks);
  const color = languageColor(repo.language);
  const meta = [
    repo.language
      ? `<span class="tk-row tk-gh-lang"><span class="tk-gh-dot"${color ? ` style="background:${color}"` : ""}></span>${esc(repo.language)}</span>`
      : "",
    `<span title="${tr("starsTitle", { count: repo.stars.toLocaleString(locale) }, locale)}">★ ${esc(compact.format(repo.stars))}</span>`,
    `<span>${plural === "one" ? tr("forksOne", { count: compact.format(repo.forks) }, locale) : tr("forks", { count: compact.format(repo.forks) }, locale)}</span>`,
    repo.license ? `<span class="tk-m">${esc(repo.license)}</span>` : "",
    repo.archived ? `<span class="tk-tag tk-warm">${tKey(NS, "archived")}</span>` : "",
  ].join("");
  const date = release?.date && Number.isFinite(Date.parse(release.date))
    ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(Date.parse(release.date))
    : "";
  const releaseRow = release
    ? `<div class="tk-row tk-panel tk-gh-release"><span class="tk-tag">${tKey(NS, "latest")}</span><span class="tk-gh-rel">${_plain(release.tag, 60)}${release.name ? ` · ${_plain(release.name, 60)}` : ""}</span>${date ? `<span class="tk-m tk-gh-date">${esc(date)}</span>` : ""}</div>`
    : "";
  const body = `<div class="tk-row tk-gh-head"><span class="tk-gh-icon">${_icon}</span><div class="tk-gh-title"><h2 class="tk-h tk-mono tk-gh-name">${link(repo.html_url, esc(repo.full_name))}</h2>${repo.description ? `<p class="tk-m">${_plain(repo.description)}</p>` : ""}</div></div>
<div class="tk-row tk-gh-meta">${meta}</div>
${releaseRow}
<pre class="tk-code">git clone ${esc(repo.html_url)}</pre>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    body,
    src: source({
      names: [tKey(NS, "source")],
      actionHtml: `<span>${link(`${repo.html_url}/issues`, tKey(NS, "issues"))} · ${link(`${repo.html_url}/releases`, tKey(NS, "releases"))}</span>`,
    }),
  });
};

export const slot = {
  name: "Trankil · GitHub",
  description: "Repository card for \"<name> github\": description, language, stars, forks, latest release and the clone command.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,
  slotPositions: [SLOT_POSITIONS.ABOVE_RESULTS, SLOT_POSITIONS.ABOVE_SIDEBAR, SLOT_POSITIONS.BELOW_SIDEBAR],

  settingsSchema: [
    {
      key: "token",
      label: "GitHub token",
      type: "password",
      secret: true,
      placeholder: "Optional",
      description: "A fine-grained token with no permissions raises the API limit from 60 to 5,000 requests an hour. Name searches are limited to 10 a minute without one.",
    },
  ],

  configure(settings) {
    _token = String(settings?.token || "").trim();
  },

  init(ctx) {
    _cache = ctx.useCache?.(`ext:${ctx.pluginId || "trankil-github"}:repo`, CACHE_TTL_MS) ?? null;
    offerAiTools(slot, { tools: toolsFor(slot, { fetch: ctx.fetch, load: _load, parse: parseQuery }) });
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!parsed) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    try {
      const data = await _load(context, parsed);
      return { html: data ? localize(this, renderRepo(this, data, locale), locale) : "" };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
