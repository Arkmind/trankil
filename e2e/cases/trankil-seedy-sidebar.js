const PASSWORD = process.env.E2E_SETTINGS_PASSWORD || "";

const signedIn = async (page) => {
  if (!PASSWORD) return false;
  const ok = await page.eval(
    `fetch("/api/settings/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: ${JSON.stringify(PASSWORD)} }) }).then((r) => r.ok)`,
  );
  if (!ok) return false;
  await page.eval("location.reload()").catch(() => {});
  await page.sleep(500);
  await page.waitFor(`document.readyState === "complete" && (document.getElementById("results-meta")?.textContent || "").trim().length > 0`, { timeout: 20000 });
  await page.sleep(2500);
  return true;
};

const hiddenWhenRefused = (q) => ({
  name: `signed in, a refused key shows no panel for ${q}`,
  q,
  none: "seedy-panel",
  act: async (page, { expect }) => {
    if (!(await signedIn(page))) return "skipped: set E2E_SETTINGS_PASSWORD to sign in";
    expect(!(await page.exists('.tk-w[data-tk="seedy-panel"]')), "a Seedy panel shows with a refused key");
    return "signed in";
  },
});

const CASES = [
  { name: "signed out, no panel", q: "charlie cox", none: "seedy-panel" },
  { q: "films avec tom hanks", none: "seedy-panel" },
  hiddenWhenRefused("charlie cox"),
  hiddenWhenRefused("christopher nolan"),
];

export default CASES.map((test) => ({ allow: [/trankil-maps\/has/], ...test }));
