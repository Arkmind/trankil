const PASSWORD = process.env.E2E_SETTINGS_PASSWORD || "";
const AI_SETTINGS = "/api/extensions/trankil-ai-slot/settings";
const API = "/api/plugin/trankil-accounts";
const BUTTON = ".tk-acc-open";
const CARD = '.tk-acc-dialog[open] .tk-w[data-tk="accounts"]';
const PILL = "#results-meta .tk-ai-pill";
const AI_CARD = '.tk-w[data-tk="ai"]:not([data-gate])';
const FIRST = "first password";
const storage = { "degoog-wizard-home-done": "true" };
const allow = [/^HTTP 40[01] \/api\/plugin\/trankil-accounts\/sign-(in|up)$/, /status of 40[01] .*\/api\/plugin\/trankil-accounts\/sign-(in|up)/];

const _js = (value) => JSON.stringify(value);

const _name = () => `e2e-${Date.now().toString(36)}`;

const _field = (name) => `${CARD} input[name="${name}"]`;

const _submit = `${CARD} form button[type="submit"]`;

const _labelled = async (page, start) => page.waitFor(`document.querySelector(${_js(BUTTON)})?.getAttribute("aria-label").match(${start})`, { timeout: 15000 });

const _open = async (page) => {
  await page.waitFor(`document.querySelector(${_js(BUTTON)})`, { timeout: 15000 });
  await page.click(BUTTON);
  return page.waitFor(`document.querySelector(${_js(CARD)})`, { timeout: 4000 });
};

const _signIn = async (page, name, password) => {
  await _open(page);
  await page.type(_field("name"), name);
  await page.type(_field("password"), password);
  await page.click(_submit);
};

const _admin = async () => {
  const base = process.env.E2E_BASE;
  const json = { "Content-Type": "application/json" };
  const { token } = await (await fetch(`${base}/api/settings/auth`, { method: "POST", headers: json, body: _js({ password: PASSWORD }) })).json();
  return (path, body) => fetch(`${base}${path}`, { method: "POST", headers: { ...json, "x-settings-token": token }, body: _js(body) });
};

const _cardText = (page) => page.text(CARD);

export default [
  {
    name: "home: sign up, change the password, sign out, sign back in",
    q: "accounts",
    path: "/",
    storage,
    allow,
    act: async (page, { expect }) => {
      const name = _name();
      expect(await _open(page), "the header button opens nothing");
      expect(await page.eval(`document.activeElement?.name === "name"`), "the username field is not focused");
      expect(!/undefined|\{\w+\}|trankil-accounts-slot/.test(await _cardText(page)), `raw text: ${await _cardText(page)}`);
      const create = await page.eval(`[...document.querySelectorAll(${_js(`${CARD} > .tk-chip`)})].length`);
      if (!create) return "skipped: merge e2e/settings.json to let visitors sign up";
      await page.click(`${CARD} > .tk-chip`);
      await page.type(_field("name"), name.toUpperCase());
      await page.type(_field("password"), "short");
      await page.click(_submit);
      expect(await page.waitFor(`document.querySelector(${_js(`${CARD} .tk-acc-note:not([hidden])`)})`), "a short password is not explained");
      await page.type(_field("password"), FIRST);
      await page.click(_submit);
      expect(await _labelled(page, `/${name}$/`), "not signed in after signing up");
      await _open(page);
      expect((await _cardText(page)).includes(name), "the dialog does not name the account");
      await page.click(`${CARD} summary`);
      await page.type(_field("current"), FIRST);
      await page.type(_field("next"), "second password");
      await page.click(_submit);
      await page.sleep(800);
      expect(await _labelled(page, `/${name}$/`), "signed out by changing the password");
      await _open(page);
      await page.click(`${CARD} .tk-wrap .tk-chip`);
      await page.sleep(800);
      expect(await _labelled(page, `/^(Account|Compte)$/`), "still signed in after signing out");
      await _signIn(page, name, "wrong password");
      expect(await page.waitFor(`document.querySelector(${_js(`${CARD} .tk-acc-note:not([hidden])`)})`), "a wrong password is not explained");
      await page.type(_field("password"), "second password");
      await page.click(_submit);
      expect(await _labelled(page, `/${name}$/`), "the new password does not work");
      return name;
    },
  },
  {
    name: "home: Escape and a click outside close the dialog",
    q: "accounts",
    path: "/",
    storage,
    allow,
    act: async (page, { expect }) => {
      expect(await _open(page), "the header button opens nothing");
      await page.key("Escape");
      expect(!(await page.exists(CARD)), "Escape leaves it open");
      expect(await _open(page), "it does not open a second time");
      await page.eval(`document.elementFromPoint(4, innerHeight - 4).click()`);
      expect(!(await page.exists(CARD)), "a click outside leaves it open");
    },
  },
  {
    name: "admin: add an account, give it a new password, delete it",
    q: "accounts",
    path: "/",
    storage,
    allow,
    act: async (page, { expect }) => {
      if (!PASSWORD) return "skipped: set E2E_SETTINGS_PASSWORD to sign in";
      const name = _name();
      const row = `${CARD} .tk-acc-row[data-name="${name}"]`;
      await page.eval(`fetch("/api/settings/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: ${_js(_js({ password: PASSWORD }))} }).then(() => location.reload())`);
      await page.sleep(1200);
      await _open(page);
      await page.type(`${CARD} > form input[name="name"]`, name);
      await page.type(`${CARD} > form input[name="password"]`, FIRST);
      await page.click(`${CARD} > form button[type="submit"]`);
      expect(await page.waitFor(`document.querySelector(${_js(row)})`), "the new account is not listed");
      expect((await page.text(`${CARD} .tk-acc-status`)).includes(name), "nothing says it was added");
      await page.click(`${row} [aria-expanded]`);
      await page.type(`${row} input`, "second password");
      await page.click(`${row} button[type="submit"]`);
      expect(await page.waitFor(`document.querySelector(${_js(`${row} form`)})?.hidden`), "the new password is not saved");
      await page.click(`${row} .tk-acc-acts > .tk-chip:last-child`);
      expect(await page.exists(row), "deleted without asking");
      await page.click(`${row} .tk-acc-acts > .tk-chip:last-child`);
      expect(await page.waitFor(`!document.querySelector(${_js(row)})`), "the account is still listed");
    },
  },
  {
    name: "AI mode kept to accounts: hidden, then there once signed in",
    q: "charlie cox",
    allow,
    act: async (page, { expect }) => {
      if (!PASSWORD) return "skipped: set E2E_SETTINGS_PASSWORD to sign in";
      const [name, other] = [_name(), `${_name()}-b`];
      const admin = await _admin();
      const _reload = async () => {
        await page.eval(`location.reload()`);
        await page.sleep(500);
        await page.waitFor(`document.querySelectorAll("#results-list a").length > 0`, { timeout: 20000 });
        await page.sleep(2500);
      };
      for (const account of [name, other]) await admin(`${API}/accounts`, { name: account, password: FIRST });
      try {
        await admin(AI_SETTINGS, { access: "listed", allowed: name });
        await _reload();
        expect(!(await page.exists(PILL)), "AI mode shows to a signed-out visitor");
        expect(!(await page.exists(AI_CARD)), "the chat card reaches a signed-out visitor");
        await _signIn(page, other, FIRST);
        expect(await _labelled(page, `/${other}$/`), "the second account is not signed in");
        await page.sleep(2500);
        expect(!(await page.exists(PILL)), "AI mode shows to an account that is not listed");
        await _open(page);
        await page.click(`${CARD} .tk-wrap .tk-chip`);
        expect(await _labelled(page, `/^(Account|Compte)$/`), "the second account is still signed in");
        await _signIn(page, name, FIRST);
        expect(await page.waitFor(`document.querySelector(${_js(PILL)})`, { timeout: 15000 }), "no AI mode for a listed account");
        await page.click(PILL);
        expect(await page.waitFor(`document.querySelector(${_js(`${AI_CARD} .tk-ai-a[data-state="done"]`)})`, { timeout: 45000 }), "no answer for a listed account");
        await admin(AI_SETTINGS, { access: "accounts" });
        await page.eval(`localStorage.removeItem("trankil-ai-mode")`);
        await _reload();
        expect(await page.exists(PILL), "no AI mode for an account when any account will do");
      } finally {
        await admin(AI_SETTINGS, { access: "everyone", allowed: "" });
        for (const account of [name, other]) await admin(`${API}/accounts/delete`, { name: account });
      }
    },
  },
];
