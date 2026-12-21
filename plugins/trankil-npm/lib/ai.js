import { formatNumber } from "../_kit/kit.js";

const NS = "trankil-npm-slot";
const PAGE = "https://www.npmjs.com/package/";
const MAX_NAME = 214;
const CONTROL = /[\u0000-\u001f\u007f]/g;

const TYPES = { builtin: "built in", dt: "from DefinitelyTyped (an @types package)", none: "none" };

const _tr = (slot, locale) => (key, vars = {}) => {
  const full = `${NS}.${key}`;
  const out = slot?.t?.(full, vars, locale);
  return typeof out === "string" && out !== full ? out : "";
};

const _name = (args) => String(args?.name ?? "").replace(CONTROL, " ").replace(/\s+/g, " ").trim().slice(0, MAX_NAME + 40);

const _target = (parse, input) => parse(input)?.name || parse(`npm package ${input}`)?.name || "";

const _signal = (a, b) => (a && b ? AbortSignal.any([a, b]) : a || b);

const _context = (fetch, signal) => ({ fetch: (url, init = {}) => fetch(url, { ...init, signal: _signal(init.signal, signal) }) });

const _text = (pkg, page) =>
  [
    `${pkg.name}${pkg.version ? ` ${pkg.version}` : ""} (npm package, latest version)${pkg.description ? `: ${pkg.description}` : ""}`,
    pkg.deprecated ? `Deprecated: ${pkg.deprecated}` : "",
    [
      `Weekly downloads: ${pkg.downloads === null ? "unknown" : pkg.downloads.toLocaleString("en-US")}.`,
      `Licence: ${pkg.license || "none stated"}.`,
      `Dependencies: ${pkg.deps}.`,
      `TypeScript types: ${TYPES[pkg.types] || TYPES.none}.`,
    ].join(" "),
    `Install: npm i ${pkg.name}`,
    `Install scripts: ${pkg.installScripts.length ? `runs ${pkg.installScripts.join(", ")}` : "none"}. Provenance: ${pkg.provenance ? "published with a provenance statement" : "no provenance statement"}.`,
    `Page: ${page}`,
  ]
    .filter(Boolean)
    .join("\n");

export const toolsFor = (slot, { fetch = null, load = null, parse = null } = {}) => [
  {
    name: "npm_package",
    group: "gh",
    use: "facts about an npm package: description, latest version, weekly downloads, licence",
    description:
      "Look an npm package up in the registry: its description, latest version, weekly downloads, licence, number of dependencies, TypeScript types, install scripts, provenance and whether it is deprecated. The npm page is added as a numbered result to cite.",
    parameters: {
      type: "object",
      properties: { name: { type: "string", description: "The package name, like zod, react or @tanstack/react-query." } },
      required: ["name"],
    },
    call: (args) => `npm(${JSON.stringify(_name(args).slice(0, 80))})`,
    run: async (args, ctx) => {
      const tr = _tr(slot, ctx?.locale);
      const input = _name(args);
      const name = input && typeof parse === "function" ? _target(parse, input) : "";
      if (!name) return { text: input ? `"${input}" is not an npm package name. Nothing was searched.` : "Call npm_package with a package name.", summary: input ? tr("ai.none", { name: input }) : "" };
      if (typeof fetch !== "function" || typeof load !== "function") throw new Error("The npm registry is not reachable from this widget");
      const pkg = await load(_context(fetch, ctx?.signal), name);
      if (!pkg) return { text: `The npm registry has no package named ${name}: nothing found.`, summary: tr("ai.none", { name }) };
      const page = `${PAGE}${pkg.name}`;
      const locale = ctx?.locale;
      const downloads = pkg.downloads === null ? "" : tr("ai.downloads", { count: formatNumber(pkg.downloads, locale, { notation: "compact", maximumSignificantDigits: 3 }) });
      return {
        text: _text(pkg, page),
        summary: [`${pkg.name}${pkg.version ? ` ${pkg.version}` : ""}`, downloads, pkg.license, pkg.deprecated ? tr("deprecated") : ""].filter(Boolean).join(" · "),
        sources: [{ title: `${pkg.name} - npm`, url: page, snippet: pkg.description, name: "npm" }],
      };
    },
  },
];
