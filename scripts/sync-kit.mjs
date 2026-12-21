import { readdir, readFile, writeFile, mkdir, stat } from "node:fs/promises";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const PLUGINS_DIR = join(ROOT, "plugins");
const KIT_DIR = join(ROOT, "shared", "kit");
const KIT_JS_TARGET = join("_kit", "kit.js");
const CSS_START = "/* trankil-kit:start · generated from shared/kit/kit.css by `bun run kit`, edit there */";
const CSS_START_PREFIX = "/* trankil-kit:start";
const CSS_END = "/* trankil-kit:end */";

const _exists = async (path) => Boolean(await stat(path).catch(() => null));

const _readOr = async (path, fallback = "") => readFile(path, "utf-8").catch(() => fallback);

export const listPluginDirs = async () => {
  const entries = await readdir(PLUGINS_DIR, { withFileTypes: true }).catch(() => []);
  const dirs = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = join(PLUGINS_DIR, entry.name);
    if (await _exists(join(dir, "index.js"))) dirs.push(dir);
  }
  return dirs.sort();
};

export const mergeKitCss = (current, kitCss) => {
  const block = `${CSS_START}\n${kitCss.trim()}\n${CSS_END}\n`;
  const start = current.indexOf(CSS_START_PREFIX);
  const end = current.indexOf(CSS_END);
  if (start !== -1 && end > start) {
    const rest = current.slice(end + CSS_END.length).replace(/^\n/, "");
    return current.slice(0, start) + block + rest;
  }
  const own = current.trim();
  return own ? `${block}\n${own}\n` : block;
};

const _expected = async (dir, kitJs, kitCss) => {
  const cssPath = join(dir, "style.css");
  return [
    { path: join(dir, KIT_JS_TARGET), content: kitJs },
    { path: cssPath, content: mergeKitCss(await _readOr(cssPath), kitCss) },
  ];
};

export const syncKit = async ({ check = false, only = [] } = {}) => {
  const kitJs = await readFile(join(KIT_DIR, "kit.js"), "utf-8");
  const kitCss = await readFile(join(KIT_DIR, "kit.css"), "utf-8");
  const dirs = (await listPluginDirs()).filter(
    (dir) => !only.length || only.some((name) => dir.endsWith(`/${name}`)),
  );
  const drift = [];
  for (const dir of dirs) {
    for (const file of await _expected(dir, kitJs, kitCss)) {
      const current = await _readOr(file.path, null);
      if (current === file.content) continue;
      drift.push(relative(ROOT, file.path));
      if (check) continue;
      await mkdir(dirname(file.path), { recursive: true });
      await writeFile(file.path, file.content);
    }
  }
  return drift;
};

const _main = async () => {
  const args = process.argv.slice(2);
  const check = args.includes("--check");
  const only = args.filter((a) => !a.startsWith("--"));
  const drift = await syncKit({ check, only });
  if (check && drift.length) {
    console.error(`Kit is out of date in:\n  ${drift.join("\n  ")}\nRun: bun run kit`);
    process.exit(1);
  }
  console.log(drift.length ? `${check ? "Out of date" : "Updated"}:\n  ${drift.join("\n  ")}` : "Kit is up to date.");
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await _main();
