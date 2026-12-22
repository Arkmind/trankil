import { SLOT_POSITIONS, link, chip, esc, fetchJson, localize, makeT, offerAiTools, queryLocale, source, tKey, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";

const NS = "trankil-npm-slot";
const KIND = "npm";
const REGISTRY = "https://registry.npmjs.org";
const DOWNLOADS = "https://api.npmjs.org/downloads/point/last-week";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_NAME = 214;
const MAX_TEXT = 200;
const INSTALL_HOOKS = ["preinstall", "install", "postinstall"];

export const MANAGERS = {
  npm: (name) => `npm i ${name}`,
  pnpm: (name) => `pnpm add ${name}`,
  bun: (name) => `bun add ${name}`,
  deno: (name) => `deno add npm:${name}`,
};
const DEFAULT_MANAGER = "npm";

const NAME = "(?<pkg>(?:@[a-z0-9][a-z0-9._~-]*/)?[a-z0-9][a-z0-9._~-]*)(?:@[\\w.^~<>=*-]+)?";
const PATTERNS = [
  { re: new RegExp(`^npm\\s+(?:i|install|add)\\s+${NAME}$`, "i"), verb: true },
  { re: new RegExp(`^(?:pnpm|yarn|bun)\\s+add\\s+${NAME}$`, "i"), verb: true },
  { re: new RegExp(`^(?:https?://)?(?:www\\.)?npmjs\\.com/package/${NAME}/?$`, "i"), verb: true },
  { re: new RegExp(`^(?:npm\\s+package|npmjs)\\s+${NAME}$`, "i"), verb: true },
  { re: new RegExp(`^npm\\s+${NAME}$`, "i") },
  { re: new RegExp(`^${NAME}\\s+(?:on\\s+)?(?:npm|npmjs)(?:\\s+package)?$`, "i") },
  { re: new RegExp(`^(?:package|module)\\s+(?:npm|npmjs)\\s+${NAME}$`, "i"), verb: true },
  { re: new RegExp(`^(?:le\\s+)?(?:paquets?|librairie|bibliotheque|dependance)\\s+(?:npm|npmjs)\\s+${NAME}$`, "i"), verb: true, lang: "fr" },
  { re: new RegExp(`^(?:paquets?|package|module|librairie|bibliotheque)\\s+${NAME}\\s+(?:sur\\s+)?(?:npm|npmjs)$`, "i"), verb: true, lang: "fr" },
  { re: new RegExp(`^${NAME}\\s+(?:paquet|librairie|bibliotheque)\\s+(?:npm|npmjs)$`, "i"), lang: "fr" },
  { re: new RegExp(`^${NAME}\\s+sur\\s+(?:npm|npmjs)$`, "i"), lang: "fr" },
  { re: new RegExp(`^(?:comment\\s+)?installer\\s+${NAME}\\s+(?:avec|via|sur)\\s+(?:npm|pnpm|yarn|bun)$`, "i"), lang: "fr" },
];

const STOP_NAMES = new Set([
  "access", "adduser", "audit", "bugs", "cache", "ci", "completion", "config", "dedupe", "deprecate", "diff",
  "dist-tag", "docs", "doctor", "edit", "exec", "explain", "explore", "find-dupes", "fund", "get", "help",
  "help-search", "hook", "init", "install", "install-ci-test", "install-test", "link", "ll", "login", "logout", "ls",
  "org", "outdated", "owner", "pack", "ping", "pkg", "prefix", "profile", "prune", "publish", "query", "rebuild",
  "repo", "restart", "root", "run", "run-script", "sbom", "search", "set", "shrinkwrap", "star", "stars", "start",
  "stop", "team", "test", "token", "uninstall", "unpublish", "unstar", "update", "version", "versions", "view",
  "whoami", "i", "add", "rm", "remove", "un", "up", "upgrade", "x", "error", "err", "errors", "warn", "registry",
  "package", "packages", "vs", "versus", "tutorial", "download", "what", "how", "why", "is", "the", "a", "an", "my",
  "latest", "cli", "website", "account", "mirror", "status", "outage", "alternative", "alternatives", "module",
  "modules", "lock", "lockfile", "workspace", "workspaces", "script", "scripts", "scope", "private", "free",
  "pricing", "security", "vulnerability", "vulnerabilities", "command", "commands", "node", "nodejs", "yarn", "pnpm",
  "bun", "deno", "npx", "npm", "npmjs", "list", "global", "cheatsheet", "documentation", "tokens", "2fa", "support",
  "paquet", "paquets", "librairie", "bibliotheque", "installer", "desinstaller", "erreur", "mettre", "commande",
  "commandes", "tuto", "tutoriel", "comment", "sur", "avec", "mise", "jour", "version",
]);

let _cache = null;
let _manager = DEFAULT_MANAGER;

export const parseQuery = (query) => {
  const text = String(query || "").trim().replace(/\s+/g, " ").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  for (const { re, verb, lang } of PATTERNS) {
    const pkg = text.match(re)?.groups?.pkg?.toLowerCase();
    if (!pkg || pkg.length > MAX_NAME) continue;
    if (!verb && STOP_NAMES.has(pkg)) return null;
    return lang ? { name: pkg, lang } : { name: pkg };
  }
  return null;
};

const _path = (name) => name.replace("/", "%2f");

const _typesName = (name) => `@types/${name.startsWith("@") ? name.slice(1).replace("/", "__") : name}`;

const _hasTypes = (m) => Boolean(m.types || m.typings) || JSON.stringify(m.exports ?? "").includes('"types"');

const _githubReleases = (repository) => {
  const raw = typeof repository === "string" ? repository : repository?.url;
  const s = String(raw || "");
  const match = s.match(/github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[#/].*)?$/i) || s.match(/^(?:github:)?([\w.-]+)\/([\w.-]+)$/i);
  return match ? `https://github.com/${match[1]}/${match[2]}/releases` : "";
};

const _license = (license) => String((typeof license === "string" ? license : license?.type) || "").slice(0, 80);

const _summary = (m, downloads, types) => ({
  name: String(m.name),
  version: String(m.version || ""),
  description: m.description ? String(m.description) : "",
  license: _license(m.license),
  deprecated: m.deprecated ? String(m.deprecated) : "",
  deps: Object.keys(m.dependencies || {}).length,
  downloads: Number.isFinite(downloads) ? downloads : null,
  types,
  installScripts: INSTALL_HOOKS.filter((h) => m.scripts?.[h]).concat(m.gypfile && !m.scripts?.install ? ["node-gyp"] : []),
  provenance: Boolean(m.dist?.attestations?.provenance),
  changelog: _githubReleases(m.repository),
});

const _exists = async (context, url) => {
  try {
    await fetchJson(context, url);
    return true;
  } catch {
    return false;
  }
};

const _load = async (context, name) => {
  const cached = await _cache?.get(name);
  if (cached) return cached.missing ? null : cached;
  const [manifest, downloads] = await Promise.allSettled([
    fetchJson(context, `${REGISTRY}/${_path(name)}/latest`),
    fetchJson(context, `${DOWNLOADS}/${name}`),
  ]);
  if (manifest.status !== "fulfilled" || !manifest.value?.name) {
    if (!/HTTP 404/.test(String(manifest.reason?.message))) throw manifest.reason || new Error("No manifest");
    await _cache?.set(name, { missing: true });
    return null;
  }
  const m = manifest.value;
  const types = _hasTypes(m) || name.startsWith("@types/")
    ? "builtin"
    : (await _exists(context, `${REGISTRY}/${_path(_typesName(name))}/latest`))
      ? "dt"
      : "none";
  const out = _summary(m, downloads.status === "fulfilled" ? Number(downloads.value?.downloads) : NaN, types);
  await _cache?.set(name, out);
  return out;
};

const _plain = (s, max = MAX_TEXT) => {
  const text = String(s || "").replace(/\s+/g, " ").trim();
  return esc(text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text).replace(/\{\{/g, "{&#123;");
};


const _shield = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"></path><path d="m9 12 2 2 4-4"></path></svg>`;

const _stat = (label, value) => `<div class="tk-panel"><div class="tk-m">${label}</div><div class="tk-npm-val">${value}</div></div>`;

export const renderPackage = (slot, pkg, locale, manager = _manager) => {
  const tr = makeT(slot, NS);
  const page = `https://www.npmjs.com/package/${pkg.name}`;
  const active = MANAGERS[manager] ? manager : DEFAULT_MANAGER;
  const compact = new Intl.NumberFormat(locale, { notation: "compact", maximumSignificantDigits: 3 });
  const chips = Object.entries(MANAGERS)
    .map(([id, cmd]) => chip(esc(id), { on: id === active, data: { pm: id, cmd: cmd(pkg.name) } }))
    .join("");
  const typesValue =
    pkg.types === "builtin"
      ? tKey(NS, "typesBuiltin")
      : pkg.types === "dt"
        ? `<span class="tk-mono">${esc(_typesName(pkg.name))}</span>`
        : tKey(NS, "typesNone");
  const scripts = pkg.installScripts.length
    ? tr("scripts", { hooks: pkg.installScripts.join(", ") }, locale)
    : tr("noScripts", undefined, locale);
  const provenance = pkg.provenance ? tr("provenance", undefined, locale) : tr("noProvenance", undefined, locale);
  const safe = !pkg.installScripts.length && pkg.provenance;
  const tags = `${pkg.deprecated ? `<span class="tk-tag tk-warm">${tKey(NS, "deprecated")}</span>` : ""}${pkg.version ? `<span class="tk-tag tk-npm-ver">v${esc(pkg.version)}</span>` : ""}`;
  const body = `<div class="tk-row tk-npm-head"><div class="tk-npm-title"><h2 class="tk-h tk-mono tk-npm-name">${link(page, esc(pkg.name))}</h2>${pkg.description ? `<p class="tk-m">${_plain(pkg.description)}</p>` : ""}</div><div class="tk-wrap tk-npm-tags">${tags}</div></div>
${pkg.deprecated ? `<p class="tk-m tk-npm-dep">${_plain(pkg.deprecated)}</p>` : ""}
<div class="tk-wrap" role="group" aria-label="${tr("managers", undefined, locale)}">${chips}</div>
<pre class="tk-code tk-npm-cmd">${esc(MANAGERS[active](pkg.name))}</pre>
<div class="tk-npm-stats">${_stat(tKey(NS, "weekly"), pkg.downloads === null ? "—" : esc(compact.format(pkg.downloads)))}${_stat(tKey(NS, "deps"), esc(String(pkg.deps)))}${_stat(tKey(NS, "types"), typesValue)}</div>
<div class="tk-row tk-npm-trust${safe ? "" : " tk-npm-warn"}">${_shield}<span>${scripts} · ${provenance}</span></div>`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    body,
    src: source({ names: [tKey(NS, "source")], action: tKey(NS, "changelog"), href: pkg.changelog || `${page}?activeTab=versions` }),
  });
};

export const slot = {
  name: "Trankil · npm",
  description: "Package card for \"npm <package>\": install command per package manager, weekly downloads, dependencies, types and supply-chain signals.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,
  slotPositions: [SLOT_POSITIONS.ABOVE_RESULTS, SLOT_POSITIONS.ABOVE_SIDEBAR, SLOT_POSITIONS.BELOW_SIDEBAR],

  settingsSchema: [
    {
      key: "manager",
      label: "Default package manager",
      type: "select",
      options: Object.keys(MANAGERS),
      default: DEFAULT_MANAGER,
      description: "The install command shown first. Visitors can switch on the card.",
    },
  ],

  configure(settings) {
    const value = String(settings?.manager || "");
    _manager = MANAGERS[value] ? value : DEFAULT_MANAGER;
  },

  init(ctx) {
    _cache = ctx.useCache?.(`ext:${ctx.pluginId || "trankil-npm"}:pkg`, CACHE_TTL_MS) ?? null;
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
      const pkg = await _load(context, parsed.name);
      return { html: pkg ? localize(this, renderPackage(this, pkg, locale), locale) : "" };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
