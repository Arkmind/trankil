import { mkdir, readdir, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { connect, launchChrome } from "./lib/chrome.mjs";
import { cardSelector, makePage } from "./lib/page.mjs";

const HERE = import.meta.dir;
const { values: opts, positionals } = parseArgs({
  args: Bun.argv.slice(2),
  allowPositionals: true,
  options: {
    url: { type: "string", default: "http://127.0.0.1:4477" },
    "chrome-port": { type: "string" },
    "chrome-bin": { type: "string" },
    out: { type: "string", default: join(HERE, "out") },
    theme: { type: "string", default: "light" },
    width: { type: "string", default: "1440" },
    height: { type: "string", default: "1000" },
    mobile: { type: "boolean", default: false },
    lang: { type: "string", default: "en-US" },
    grep: { type: "string" },
    timeout: { type: "string", default: "15000" },
    shots: { type: "string", default: "fail" },
  },
});

const BASE = opts.url.replace(/\/+$/, "");
process.env.E2E_BASE = BASE;
const TIMEOUT = Number(opts.timeout);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const slug = (text) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "case";
const asList = (value) => (value === undefined ? [] : Array.isArray(value) ? value : [value]);
const norm = (text) => String(text ?? "").replace(/\s+/g, " ").trim();

const _matches = (text, wanted) => (wanted instanceof RegExp ? wanted.test(text) : norm(text).toLowerCase().includes(norm(wanted).toLowerCase()));

const _loadCases = async () => {
  const dir = join(HERE, "cases");
  const files = (await readdir(dir)).filter((file) => file.endsWith(".js")).sort();
  const wanted = new Set(positionals);
  const out = [];
  for (const file of files) {
    const folder = basename(file, ".js");
    if (wanted.size && !wanted.has(folder)) continue;
    const mod = await import(join(dir, file));
    for (const [i, test] of (mod.default || []).entries()) {
      if (opts.grep && !test.q.includes(opts.grep) && !(test.name || "").includes(opts.grep)) continue;
      out.push({ folder, i, ...test });
    }
  }
  return out;
};

const _searchUrl = (test) => {
  if (test.path) return `${BASE}${test.path}`;
  const params = new URLSearchParams({ q: test.q });
  for (const [key, value] of Object.entries(test.params || {})) params.set(key, value);
  return `${BASE}/search?${params}`;
};

async function _prepare(cdp) {
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");
  await cdp.send("Network.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: Number(opts.width), height: Number(opts.height), deviceScaleFactor: 1, mobile: opts.mobile });
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: opts.theme === "dark" ? "dark" : "light" }] });
  await cdp.send("Network.setExtraHTTPHeaders", { headers: { "Accept-Language": `${opts.lang},${opts.lang.split("-")[0]};q=0.9` } });
  await cdp.send("Emulation.setLocaleOverride", { locale: opts.lang }).catch(() => {});
  if (opts.mobile) await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true }).catch(() => {});
}

const _watch = (cdp) => {
  const problems = [];
  const offs = [
    cdp.on("Runtime.exceptionThrown", (p) => problems.push(`exception: ${(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || "").split("\n")[0].slice(0, 240)}`)),
    cdp.on("Log.entryAdded", (p) => {
      if (p.entry.level === "error" && !/favicon|\/api\/proxy\/image.*(?:403|404)/.test(p.entry.url || "")) problems.push(`console: ${p.entry.text.slice(0, 200)}${p.entry.url ? ` (${p.entry.url.slice(0, 120)})` : ""}`);
    }),
    cdp.on("Network.responseReceived", (p) => {
      const url = p.response.url;
      if (p.response.status >= 400 && /\/api\/plugin\/|\/plugins\/|\/themes\//.test(url)) problems.push(`HTTP ${p.response.status} ${url.replace(BASE, "").slice(0, 160)}`);
    }),
  ];
  return { problems, stop: () => offs.forEach((off) => off()) };
};

async function _runOne(cdp, page, test, dir) {
  const issues = [];
  const notes = [];
  const watch = _watch(cdp);
  const started = Date.now();
  try {
    const origin = new URL(BASE).origin;
    await cdp.send("Storage.clearDataForOrigin", { origin, storageTypes: "local_storage,indexeddb,cookies" }).catch(() => {});
    const script = `try { localStorage.clear(); ${Object.entries(test.storage || {}).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join(" ")} ${opts.theme === "dark" ? 'localStorage.setItem("theme", "dark");' : ""} } catch {}`;
    const added = await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: script });
    await cdp.send("Page.navigate", { url: _searchUrl(test) });
    await page.waitFor(`document.readyState === "complete"`, { timeout: 20000 });
    await cdp.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: added.identifier }).catch(() => {});
    const kind = test.kind;
    const sel = kind ? cardSelector(kind) : null;
    if (kind && !test.none) {
      const found = await page.waitFor(`document.querySelector(${JSON.stringify(sel)})`, { timeout: test.timeout ?? TIMEOUT });
      if (!found) issues.push(`no ${kind} card within ${test.timeout ?? TIMEOUT} ms`);
      else {
        await sleep(test.settle ?? 900);
        const text = (await page.text(sel)) || "";
        for (const wanted of asList(test.has)) if (!_matches(text, wanted)) issues.push(`card lacks ${wanted instanceof RegExp ? wanted : JSON.stringify(wanted)}`);
        for (const unwanted of asList(test.not)) if (_matches(text, unwanted)) issues.push(`card shows ${unwanted instanceof RegExp ? unwanted : JSON.stringify(unwanted)}`);
        issues.push(...(await page.cardIssues(kind)));
        notes.push(text.slice(0, 400));
      }
    }
    if (test.none) {
      await page.waitFor(`(document.getElementById("results-meta")?.textContent || "").trim().length > 0`, { timeout: 15000 });
      await sleep(test.settle ?? 2500);
      for (const other of asList(test.none)) if (await page.exists(cardSelector(other))) issues.push(`unexpected ${other} card`);
    }
    if (test.act && !issues.some((issue) => issue.startsWith("no "))) {
      try {
        const result = await test.act(page, { sel, kind, lang: opts.lang, theme: opts.theme, mobile: opts.mobile, expect: (ok, message) => ok || issues.push(message) });
        if (typeof result === "string") notes.push(result);
        if (kind) issues.push(...(await page.cardIssues(kind)).map((issue) => `after act: ${issue}`));
      } catch (err) {
        issues.push(`act failed: ${err.message}`);
      }
    }
    await sleep(200);
    issues.push(...watch.problems.filter((problem) => !asList(test.allow).some((allowed) => _matches(problem, allowed))));
    const filtered = issues.filter((issue) => !asList(test.allow).some((allowed) => _matches(issue, allowed)));
    const ok = filtered.length === 0;
    if (opts.shots === "all" || (!ok && opts.shots !== "none")) {
      const file = join(dir, `${String(test.i).padStart(2, "0")}-${slug(test.name || test.q)}${ok ? "" : "-FAIL"}.png`);
      if (sel && (await page.exists(sel))) await page.screenshot(sel, file);
      else await page.screenshot(null, file);
      notes.push(file);
    }
    return { ok, issues: filtered, notes, ms: Date.now() - started };
  } finally {
    watch.stop();
  }
}

const main = async () => {
  const tests = await _loadCases();
  if (!tests.length) {
    console.log("no cases");
    return;
  }
  const chrome = await launchChrome({ port: opts["chrome-port"] && Number(opts["chrome-port"]), bin: opts["chrome-bin"] });
  const cdp = await connect(chrome.port);
  await _prepare(cdp);
  const page = makePage(cdp, BASE);
  const results = [];
  try {
    for (const test of tests) {
      const dir = join(opts.out, test.folder);
      await mkdir(dir, { recursive: true });
      let result;
      try {
        result = await _runOne(cdp, page, test, dir);
      } catch (err) {
        result = { ok: false, issues: [`runner: ${err.message}`], notes: [], ms: 0 };
      }
      results.push({ folder: test.folder, i: test.i, q: test.q, name: test.name, ...result });
      const label = `${test.folder} #${test.i} ${JSON.stringify(test.name || test.q)}`;
      console.log(`${result.ok ? "PASS" : "FAIL"} ${label} (${result.ms} ms)`);
      for (const issue of result.issues) console.log(`     - ${issue}`);
    }
  } finally {
    cdp.close();
    await chrome.close();
  }
  await mkdir(opts.out, { recursive: true });
  await writeFile(join(opts.out, "report.json"), JSON.stringify({ base: BASE, theme: opts.theme, width: opts.width, lang: opts.lang, results }, null, 2));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed · report: ${join(opts.out, "report.json")}`);
  process.exitCode = failed ? 1 : 0;
};

await main();
