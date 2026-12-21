import { readFile, writeFile } from "node:fs/promises";
import { join, basename, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { ROOT, listPluginDirs } from "./sync-kit.mjs";

const PACKAGE_PATH = join(ROOT, "package.json");
const STORE_FIELDS = ["name", "description", "version", "type", "minDegoogVersion", "dependencies"];

const _readJson = async (path) => JSON.parse(await readFile(path, "utf-8"));

export const pluginEntries = async () => {
  const entries = [];
  for (const dir of await listPluginDirs()) {
    const store = await _readJson(join(dir, "store.json"));
    const entry = { path: relative(ROOT, dir).split("\\").join("/") };
    for (const field of STORE_FIELDS) if (store[field] !== undefined) entry[field] = store[field];
    entries.push(entry);
  }
  return entries.sort((a, b) => basename(a.path).localeCompare(basename(b.path)));
};

export const renderManifest = async () => {
  const pkg = await _readJson(PACKAGE_PATH);
  pkg.plugins = await pluginEntries();
  return `${JSON.stringify(pkg, null, 2)}\n`;
};

export const syncManifest = async ({ check = false } = {}) => {
  const current = await readFile(PACKAGE_PATH, "utf-8");
  const next = await renderManifest();
  if (current === next) return false;
  if (!check) await writeFile(PACKAGE_PATH, next);
  return true;
};

const _main = async () => {
  const check = process.argv.includes("--check");
  const changed = await syncManifest({ check });
  if (check && changed) {
    console.error("package.json plugins list is out of date. Run: bun run manifest");
    process.exit(1);
  }
  console.log(changed ? (check ? "Out of date." : "package.json updated.") : "package.json is up to date.");
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await _main();
