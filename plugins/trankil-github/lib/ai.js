import { formatNumber } from "../_kit/kit.js";

const NS = "trankil-github-slot";
const MAX_REPO = 140;
const CONTROL = /[\u0000-\u001f\u007f]/g;

const _tr = (slot, locale) => (key, vars = {}) => {
  const full = `${NS}.${key}`;
  const out = slot?.t?.(full, vars, locale);
  return typeof out === "string" && out !== full ? out : "";
};

const _repo = (args) => String(args?.repo ?? "").replace(CONTROL, " ").replace(/\s+/g, " ").trim().slice(0, MAX_REPO);

const _target = (parse, input) => parse(input) || parse(`github ${input}`) || parse(`github repo ${input}`);

const _signal = (a, b) => (a && b ? AbortSignal.any([a, b]) : a || b);

const _context = (fetch, signal) => ({ fetch: (url, init = {}) => fetch(url, { ...init, signal: _signal(init.signal, signal) }) });

const _day = (date) => (Number.isFinite(Date.parse(date)) ? new Date(Date.parse(date)).toISOString().slice(0, 10) : "");

const _text = ({ repo, release }, parsed) =>
  [
    `${repo.full_name} (GitHub repository)${repo.description ? `: ${repo.description}` : ""}`,
    parsed.name ? `Found by name: the most-starred repository named exactly "${parsed.name}".` : "",
    [`Stars: ${repo.stars.toLocaleString("en-US")}.`, `Forks: ${repo.forks.toLocaleString("en-US")}.`, repo.language ? `Main language: ${repo.language}.` : "", `Licence: ${repo.license || "none stated"}.`].filter(Boolean).join(" "),
    repo.archived ? "Archived: read-only, no longer maintained." : "",
    release ? `Latest release: ${release.tag}${release.name ? ` "${release.name}"` : ""}${_day(release.date) ? `, published ${_day(release.date)}` : ""}.` : "No published release.",
    `Repository: ${repo.html_url}`,
  ]
    .filter(Boolean)
    .join("\n");

export const toolsFor = (slot, { fetch = null, load = null, parse = null } = {}) => [
  {
    name: "github_repo",
    group: "gh",
    use: "facts about a GitHub repository: description, stars, language, licence, latest release",
    description:
      "Look a GitHub repository up: its description, stars, forks, main language, licence, whether it is archived, and its latest release with the date. Give owner/name (best), a github.com link, or an exact repository name to take the most-starred match. The repository page is added as a numbered result to cite.",
    parameters: {
      type: "object",
      properties: { repo: { type: "string", description: "owner/name like degoog-org/degoog, a github.com link, or a repository name." } },
      required: ["repo"],
    },
    call: (args) => `github(${JSON.stringify(_repo(args))})`,
    run: async (args, ctx) => {
      const tr = _tr(slot, ctx?.locale);
      const repo = _repo(args);
      const parsed = repo && typeof parse === "function" ? _target(parse, repo) : null;
      if (!parsed) return { text: repo ? `"${repo}" is not a repository to look up: give owner/name, a github.com link or the exact repository name. Nothing was searched.` : "Call github_repo with a repository.", summary: repo ? tr("ai.none", { repo }) : "" };
      if (typeof fetch !== "function" || typeof load !== "function") throw new Error("GitHub is not reachable from this widget");
      const data = await load(_context(fetch, ctx?.signal), parsed);
      if (!data) return { text: `GitHub has no repository ${parsed.owner ? `${parsed.owner}/${parsed.repo}` : `named exactly "${parsed.name}"`}: nothing found.`, summary: tr("ai.none", { repo }) };
      const locale = ctx?.locale;
      return {
        text: _text(data, parsed),
        summary: [data.repo.full_name, tr("starsTitle", { count: formatNumber(data.repo.stars, locale) }), data.repo.language, data.release?.tag].filter(Boolean).join(" · "),
        sources: [{ title: data.repo.full_name, url: data.repo.html_url, snippet: data.repo.description, name: "GitHub" }],
      };
    },
  },
];
