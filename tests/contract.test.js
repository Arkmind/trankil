import { describe, expect, test } from "bun:test";
import { readFile, readdir, lstat, stat } from "node:fs/promises";
import { join, basename } from "node:path";
import { ROOT, listPluginDirs, syncKit } from "../scripts/sync-kit.mjs";
import { syncManifest } from "../scripts/manifest.mjs";
import { loadPlugin } from "./helpers.js";

const POSITIONS = new Set([
  "above-results",
  "below-results",
  "full-width-above-results",
  "above-sidebar",
  "below-sidebar",
  "knowledge-panel",
  "at-a-glance",
]);
const FOLDER_PATTERN = /^trankil-[a-z0-9]+(-[a-z0-9]+)*$/;
const SEMVER = /^\d+\.\d+\.\d+$/;
const KEY_USE = /(?:tKey\(NS,\s*|\btr\()\s*["'`]([A-Za-z0-9_.-]+)["'`]/g;

const _json = async (path) => JSON.parse(await readFile(path, "utf-8"));
const _exists = async (path) => Boolean(await stat(path).catch(() => null));
const _lookup = (bank, key) => key.split(".").reduce((n, p) => (n == null ? undefined : n[p]), bank);

const _walk = async (dir, out = []) => {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    out.push(full);
    if (entry.isDirectory()) await _walk(full, out);
  }
  return out;
};

const pluginDirs = await listPluginDirs();

describe("repository", () => {
  test("the kit is vendored identically into every plugin", async () => {
    expect(await syncKit({ check: true })).toEqual([]);
  });

  test("package.json lists every plugin (bun run manifest)", async () => {
    expect(await syncManifest({ check: true })).toBe(false);
  });

  test("shortcuts in package.json exist and export a runnable binding", async () => {
    const pkg = await _json(join(ROOT, "package.json"));
    for (const entry of pkg.shortcuts || []) {
      const mod = await import(join(ROOT, entry.path, "index.js"));
      const shortcut = mod.default ?? mod;
      expect(typeof shortcut.name).toBe("string");
      expect(typeof shortcut.run).toBe("function");
      expect(typeof shortcut.defaultBinding?.key).toBe("string");
    }
  });

  test("themes in package.json exist and load", async () => {
    const pkg = await _json(join(ROOT, "package.json"));
    for (const entry of pkg.themes) {
      const dir = join(ROOT, entry.path);
      const theme = await _json(join(dir, "theme.json"));
      expect(theme.name).toBeTruthy();
      expect(SEMVER.test(entry.version)).toBe(true);
      if (theme.css) expect(await _exists(join(dir, theme.css))).toBe(true);
      for (const file of Object.values(theme.templates || {})) expect(await _exists(join(dir, file))).toBe(true);
      for (const file of Object.values(theme.html || {})) expect(await _exists(join(dir, file))).toBe(true);
      const css = theme.css ? await readFile(join(dir, theme.css), "utf-8") : "";
      for (const [, url] of css.matchAll(/url\(["']?(?!data:|https?:|\/)([^"')]+)["']?\)/g)) {
        expect(await _exists(join(dir, url))).toBe(true);
      }
    }
  });
});

for (const dir of pluginDirs) {
  const folder = basename(dir);

  describe(`plugins/${folder}`, async () => {
    const store = await _json(join(dir, "store.json"));
    const { slot, mod } = await loadPlugin(folder);
    const tab = mod.tab ?? mod.searchResultTab ?? mod.default?.tab ?? null;
    const command = mod.command ?? mod.default?.command ?? null;
    const kinds = [slot && "slot", tab && "tab", command && "command"].filter(Boolean);
    const namespaces = kinds.map((kind) => `${folder}-${kind}`);
    const bank = await _json(join(dir, "locales", "en.json"));

    test("folder, store.json and author.json follow the repo rules", async () => {
      expect(FOLDER_PATTERN.test(folder)).toBe(true);
      expect(store.name).toBeTruthy();
      expect(store.description).toBeTruthy();
      expect(SEMVER.test(store.version)).toBe(true);
      expect(["slot", "command", "tab", "interceptor"]).toContain(store.type);
      expect(kinds.length).toBeGreaterThan(0);
      expect((await _json(join(dir, "author.json"))).name).toBeTruthy();
    });

    test("no symlinks (the degoog store refuses them)", async () => {
      for (const path of await _walk(dir)) expect((await lstat(path)).isSymbolicLink()).toBe(false);
    });

    test("exports a valid tab", () => {
      if (!tab) return;
      expect(typeof tab.name).toBe("string");
      expect(typeof tab.executeSearch).toBe("function");
    });

    test("exports a valid slot", () => {
      if (!slot) return;
      expect(typeof slot.name).toBe("string");
      expect(POSITIONS.has(slot.position)).toBe(true);
      for (const p of slot.slotPositions || []) expect(POSITIONS.has(p)).toBe(true);
      expect(typeof slot.trigger).toBe("function");
      expect(typeof slot.execute).toBe("function");
      for (const route of mod.routes || []) {
        expect(["get", "post", "put", "delete", "patch"]).toContain(route.method);
        expect(route.path.startsWith("/")).toBe(true);
        expect(typeof route.handler).toBe("function");
      }
    });

    test("en.json has each namespace, name, description and every key the code uses", async () => {
      for (const ns of namespaces) {
        expect(bank[ns]?.name).toBeTruthy();
        expect(bank[ns]?.description).toBeTruthy();
      }
      const files = (await _walk(dir)).filter((p) => p.endsWith(".js") && !p.includes("/_kit/") && !p.endsWith("script.js"));
      const missing = [];
      for (const file of files) {
        const code = await readFile(file, "utf-8");
        for (const [, key] of code.matchAll(KEY_USE)) {
          if (key.includes("${")) continue;
          if (!namespaces.some((ns) => typeof _lookup(bank[ns], key) === "string")) missing.push(`${basename(file)}: ${key}`);
        }
      }
      expect(missing).toEqual([]);
    });

    test("settings keys avoid degoog's reserved names", () => {
      const reserved = new Set(["disabled", "outgoingTransport", "searchTypeOverride", "slotPosition", "slotSearchTypes", "priority", "score", "theme", "shortcuts"]);
      for (const ext of [slot, tab, command]) for (const field of ext?.settingsSchema || []) expect(reserved.has(field.key)).toBe(false);
    });
  });
}
