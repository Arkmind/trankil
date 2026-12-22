const PASSWORD = process.env.E2E_SETTINGS_PASSWORD || "";
const KINDS = ["seedy-continue", "seedy-latest", "seedy-watchlist", "seedy-requests", "seedy-wrapped", "seedy-title", "seedy-next", "seedy-similar", "seedy-request", "seedy-status"];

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

const anyCard = (page) => page.eval(`[...document.querySelectorAll(".tk-w")].map((el) => el.dataset.tk).filter((k) => k.startsWith("seedy"))`);

const quietWhenRefused = (q) => ({
  name: `signed in, the refused key hides ${q}`,
  q,
  none: KINDS,
  act: async (page, { expect }) => {
    if (!(await signedIn(page))) return "skipped: set E2E_SETTINGS_PASSWORD to sign in";
    const cards = await anyCard(page);
    expect(cards.length === 0, `cards shown with a refused key: ${cards.join(", ")}`);
    return "signed in";
  },
});

const CASES = [
  { name: "signed out, the library stays private", q: "continue watching", none: KINDS },
  { q: "reprendre la lecture", none: KINDS },
  { q: "ma watchlist", none: KINDS },
  { q: "nouveautés seedy", none: KINDS },
  { q: "seedy wrapped", none: KINDS },
  { q: "statut seedy", none: KINDS },
  quietWhenRefused("continue watching"),
  quietWhenRefused("reprendre la lecture"),
  quietWhenRefused("ma watchlist"),
  quietWhenRefused("nouveautés seedy"),
  quietWhenRefused("mon année sur seedy"),
  {
    name: "signed in, the status card says the key is refused, not that the server is down",
    q: "statut seedy",
    act: async (page, { expect }) => {
      if (!(await signedIn(page))) return "skipped: set E2E_SETTINGS_PASSWORD to sign in";
      await page.waitFor(`document.querySelector('.tk-w[data-tk="seedy-status"]')`, { timeout: 15000 });
      const text = (await page.text('.tk-w[data-tk="seedy-status"]')) || "";
      expect(/En ligne/.test(text) && /clé|cle/i.test(text), `status reads ${JSON.stringify(text)}`);
      expect(!/Hors ligne|n’a pas répondu/.test(text), `status says the server is down: ${JSON.stringify(text)}`);
      return text;
    },
  },
  {
    name: "!sd with a refused key says it could not reach the library",
    q: "!sd stardust",
    act: async (page, { expect }) => {
      if (!(await signedIn(page))) return "skipped: set E2E_SETTINGS_PASSWORD to sign in";
      await page.waitFor(`!/Running command/i.test(document.getElementById("results-meta")?.textContent || "")`, { timeout: 25000 });
      await page.sleep(500);
      const text = await page.eval(`document.body.innerText`);
      expect(/Couldn’t reach Seedy|Impossible de joindre Seedy/.test(text), "no failure note on the !sd page");
      expect(!/undefined|NaN|\{\{/.test(text), "raw text on the !sd page");
    },
  },
  { q: "stardust", none: KINDS },
  { q: "daredevil next episode", none: KINDS },
];

export default CASES.map((test) => ({ allow: [/trankil-maps\/has/], ...test }));
