import { safeUrl } from "../_kit/kit.js";
import { usableTools } from "./groups.js";
import { clipLines } from "./rows.js";
import { SHOW_TOOL } from "./tools/cards.js";
import { fn, text } from "./tools/util.js";
import { WEB_TOOLS } from "./tools/web.js";

export { MAX_CARDS } from "./tools/util.js";

const MAX_TEXT = 6000;
const MAX_SUMMARY = 160;
const MAX_SOURCES = 8;
const MAX_CALL = 200;
const MAX_USE = 200;
const CORE = Object.freeze({ web: [WEB_TOOLS[0]], read: [WEB_TOOLS[1]] });

const _use = (spec) => text(spec.use || String(spec.description).split(/(?<=\.)\s/)[0], MAX_USE);

const _sources = (list) =>
  (Array.isArray(list) ? list : [])
    .slice(0, MAX_SOURCES)
    .map((source) => ({ title: text(source?.title), url: safeUrl(source?.url), snippet: text(source?.snippet, 400), name: text(source?.name, 40) }))
    .filter((source) => source.title && source.url);

export const adaptResult = (result, name) => {
  const body = clipLines(typeof result?.text === "string" ? result.text : "", MAX_TEXT);
  const summary = text(result?.summary, MAX_SUMMARY);
  const info = summary ? { summary } : {};
  const sources = _sources(result?.sources);
  if (!sources.length) return { content: body || "Nothing found.", info };
  return {
    rows: sources.map((source) => [source.title, source.url, source.snippet]),
    names: sources.map((source) => source.name),
    label: name,
    intro: body || "Found:",
    empty: body || "Nothing found.",
    info,
  };
};

const _widgetTool = (spec) => ({
  name: spec.name,
  group: spec.group,
  use: _use(spec),
  definition: () => fn(spec.name, String(spec.description).slice(0, 1200), spec.parameters?.properties || {}, spec.parameters?.required || []),
  call: (args) => text(spec.call?.(args) ?? `${spec.name}()`, MAX_CALL),
  run: async (args, deps) => adaptResult(await spec.run(args, { ...deps.tool, signal: deps.signal }), spec.name),
});

export const offeredTools = (groups, authenticated) => {
  const core = groups.flatMap((group) => CORE[group] || []);
  const widgets = usableTools(authenticated)
    .filter((spec) => groups.includes(spec.group))
    .map(_widgetTool);
  const seen = new Set();
  return [...core, ...widgets, SHOW_TOOL].filter((tool) => !seen.has(tool.name) && seen.add(tool.name));
};

export const toolDefinitions = (tools, options = {}) => tools.map((tool) => tool.definition(options));

export const parseArgs = (raw) => {
  try {
    const value = JSON.parse(raw || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
};

export const callOf = (tool, args, deps = {}) => {
  try {
    return text(tool?.call(args, deps) ?? "", MAX_CALL);
  } catch {
    return "";
  }
};
