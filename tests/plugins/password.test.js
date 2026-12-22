import { afterAll, describe, expect, spyOn, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PLUGINS_DIR } from "../../scripts/sync-kit.mjs";
import { aiContext, aiToolsOf, callRoute, fakeContext, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, routes, bank, mod } = await loadPlugin("trankil-password");
const { parseQuery, entropyBits, strengthOf, POOL } = mod;

const _render = async (query) => resolveTemplates((await slot.execute(query, fakeContext())).html, bank);
const _readOwn = (name) => readFile(join(PLUGINS_DIR, "trankil-password", name), "utf-8");

describe("trankil-password parsing", () => {
  test.each([
    ["password generator", { mode: "passphrase", length: 5 }],
    ["generate a password", { mode: "passphrase", length: 5 }],
    ["strong password", { mode: "passphrase", length: 5 }],
    ["random password", { mode: "random", length: 20 }],
    ["random password 32", { mode: "random", length: 32 }],
    ["password generator 16 characters", { mode: "random", length: 16 }],
    ["passphrase generator", { mode: "passphrase", length: 5 }],
    ["generate passphrase 7 words", { mode: "passphrase", length: 7 }],
    ["random pin", { mode: "pin", length: 6 }],
    ["pin code generator 4 digits", { mode: "pin", length: 4 }],
    ["password 16 characters", { mode: "random", length: 16 }],
    ["12 character password", { mode: "random", length: 12 }],
    ["generate a 32-character password", { mode: "random", length: 32 }],
    ["16 character password generator", { mode: "random", length: 16 }],
    ["password generator 16", { mode: "random", length: 16 }],
    ["password generator 6", { mode: "passphrase", length: 6 }],
    ["passphrase 6 words", { mode: "passphrase", length: 6 }],
    ["4 word passphrase", { mode: "passphrase", length: 4 }],
    ["6 digit pin", { mode: "pin", length: 6 }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    ["générateur de mot de passe", "passphrase", 5],
    ["generateur mot de passe", "passphrase", 5],
    ["générateur de mots de passe", "passphrase", 5],
    ["générateur mdp", "passphrase", 5],
    ["generateur de mdp", "passphrase", 5],
    ["générateur de mot de passe en ligne", "passphrase", 5],
    ["générer un mot de passe", "passphrase", 5],
    ["générer un mdp", "passphrase", 5],
    ["créer un mot de passe", "passphrase", 5],
    ["creer mot de passe", "passphrase", 5],
    ["génère-moi un mot de passe", "passphrase", 5],
    ["donne moi un mot de passe aléatoire", "random", 20],
    ["nouveau mot de passe", "passphrase", 5],
    ["mot de passe fort", "passphrase", 5],
    ["mot de passe sécurisé", "passphrase", 5],
    ["mot de passe securise", "passphrase", 5],
    ["mot de passe robuste", "passphrase", 5],
    ["mdp fort", "passphrase", 5],
    ["mot de passe aléatoire", "random", 20],
    ["Mot De Passe Aleatoire", "random", 20],
    ["un mot de passe au hasard", "random", 20],
    ["mdp aléatoire", "random", 20],
    ["mot de passe aléatoire 24 caractères", "random", 24],
    ["mot de passe aléatoire de 12 caractères", "random", 12],
    ["mot de passe de 16 caractères", "random", 16],
    ["mot de passe 16 caractères", "random", 16],
    ["MDP fort 20 caractères", "random", 20],
    ["phrase de passe aléatoire", "passphrase", 5],
    ["générateur de phrase de passe", "passphrase", 5],
    ["phrase de passe de 6 mots", "passphrase", 6],
    ["code pin aléatoire", "pin", 6],
    ["générateur de code pin", "pin", 6],
    ["code pin de 4 chiffres", "pin", 4],
    ["code secret aléatoire", "pin", 6],
  ])("French: %s", (query, mode, length) => {
    expect(parseQuery(query)).toEqual({ mode, length, lang: "fr" });
  });

  test.each([
    "password",
    "password reset",
    "forgot password",
    "pin",
    "pin code",
    "password manager",
    "bitwarden password generator review",
    "random password 3",
    "random password 500",
    "mot de passe",
    "mot de passe oublié",
    "mot de passe wifi",
    "mdp",
    "changer mot de passe",
    "nouveau mot de passe gmail",
    "mot de passe fort exemple",
    "mot de passe free",
    "générateur de mot de passe bitwarden",
    "code pin",
    "mot de passe 8",
    "mot de passe de 500 caractères",
    "passphrase",
    "strong password examples",
    "password 16",
    "16 passwords",
    "pin 1234",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-password strength", () => {
  test("entropy and labels", () => {
    expect(entropyBits("passphrase", 5)).toBeCloseTo(64.6, 1);
    expect(entropyBits("random", 20)).toBeCloseTo(20 * Math.log2(75), 5);
    expect(entropyBits("pin", 6)).toBeCloseTo(19.9, 1);
    expect(strengthOf(64.6)).toBe("strong");
    expect(strengthOf(19.9)).toBe("weak");
    expect(strengthOf(124)).toBe("great");
    expect(Object.values(POOL).join("").length).toBe(75);
  });

  test("the bundled wordlist has the expected size and only plain words", async () => {
    const words = (await _readOwn("lib/eff-large-wordlist.txt")).trim().split("\n");
    expect(words).toHaveLength(7772);
    expect(new Set(words).size).toBe(words.length);
    expect(words.every((w) => /^[a-z]+$/.test(w))).toBe(true);
  });
});

describe("trankil-password rendering", () => {
  test("renders the board's controls and never a password", async () => {
    const html = await _render("password generator");
    expect(html).toContain('data-tk="password"');
    expect(html).toContain('data-mode="passphrase"');
    expect(html).toContain('<span class="tk-mono tk-pw-value" aria-live="polite">…</span>');
    expect(html).toContain('class="tk-chip tk-on" data-pw-mode="passphrase" aria-pressed="true">Passphrase<');
    expect(html).toContain('data-pw-mode="random" aria-pressed="false">Random<');
    expect(html).toContain('data-pw-mode="pin" aria-pressed="false">PIN<');
    expect(html).toContain('<span class="tk-pw-count">5 words</span>');
    expect(html).toContain("Strong · about 64 bits");
    expect(html).toContain('style="width: 62%"');
    expect(html).toContain("Made in your browser, never sent anywhere.");
    expect(html).toContain('href="https://www.eff.org/dice"');
    expect(html).toContain('data-len-passphrase="5" data-len-random="20" data-len-pin="6"');
    expect(html).toContain('data-unit-random-other="{n} characters"');
    expect(html).toContain('data-bits="{strength} · about {bits} bits"');
    expect(html).toContain('data-pool="ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789 !#$%&amp;*+-=?@^_"');
  });

  test("starts in the mode and length the query asked for", async () => {
    const html = await _render("random password 32");
    expect(html).toContain('data-mode="random"');
    expect(html).toContain('<span class="tk-pw-count">32 characters</span>');
    expect(html).toContain('data-len-random="32"');
  });
});

describe("trankil-password in French", () => {
  test("a French request gets a French card on an English page", async () => {
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-password", "fr") });
    try {
      const out = await slot.execute("mot de passe aléatoire 24 caractères", fakeContext({ locale: "en-US" }));
      expect(out.html).toContain('aria-label="Générateur de mots de passe"');
      expect(out.html).toContain('data-locale="fr-FR"');
      expect(out.html).toContain('data-pw-mode="random" aria-pressed="true">Aléatoire<');
      expect(out.html).toContain('data-pw-mode="passphrase" aria-pressed="false">Phrase de passe<');
      expect(out.html).toContain('<span class="tk-pw-count">24 caractères</span>');
      expect(out.html).toContain("Très solide · environ 149 bits");
      expect(out.html).toContain('data-unit-random-other="{n} caractères"');
      expect(out.html).toContain("Créé dans votre navigateur, jamais envoyé.");
      expect(out.html).toContain('aria-label="En créer un autre"');
      expect(out.html).not.toContain("{{ t:");
      const english = await slot.execute("random password", fakeContext({ locale: "en-US" }));
      expect(english.html).toContain('aria-label="Password generator"');
    } finally {
      slot.t = saved;
    }
  });
});

const _saved = { document: globalThis.document, Element: globalThis.Element, MO: globalThis.MutationObserver, fetch: globalThis.fetch };

afterAll(() => {
  Object.assign(globalThis, { document: _saved.document, Element: _saved.Element, MutationObserver: _saved.MO, fetch: _saved.fetch });
});

const _mountScript = async () => {
  const listeners = {};
  class El {
    constructor(props = {}) {
      Object.assign(this, { dataset: {}, classList: { toggle() {}, add() {}, remove() {} }, attrs: {} }, props);
    }
    setAttribute(name, value) {
      this.attrs[name] = value;
    }
    getAttribute(name) {
      return this.attrs[name] ?? null;
    }
    closest(sel) {
      return sel === '.tk-w[data-tk="password"]' ? card : sel === "[data-pw-mode]" && this.dataset.pwMode ? this : null;
    }
    querySelectorAll() {
      return [];
    }
  }
  const parts = {
    ".tk-pw-value": new El({ textContent: "Xq3!" }),
    "[data-pw-copy]": new El({ disabled: false }),
    ".tk-pw-meta": new El({ dataset: { lenPassphrase: "5", lenRandom: "20", lenPin: "6", unitPassphraseOther: "{n} words", unitPinOther: "{n} digits" } }),
    ".tk-pw-count": new El({ textContent: "" }),
    ".tk-pw-strength": new El({ textContent: "" }),
    ".tk-pw-bar": new El({ firstElementChild: { style: {} } }),
  };
  parts[".tk-pw-meta"].closest = () => null;
  const card = new El({ dataset: { mode: "pin", ready: "1", pool: "abc" }, querySelector: (sel) => parts[sel] ?? null });
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  globalThis.document = { documentElement: { lang: "en" }, addEventListener: (type, fn) => (listeners[type] ??= []).push(fn), querySelectorAll: () => [] };
  globalThis.Element = El;
  globalThis.MutationObserver = class {
    observe() {}
  };
  globalThis.fetch = async () => (await gate, new Response("apple\nbanana\ncherry\n"));
  new Function("__PLUGIN_ID__", await _readOwn("script.js"))("trankil-password");
  const click = (target) => (listeners.click || []).forEach((fn) => fn({ target }));
  return { card, parts, click, release, El };
};

describe("trankil-password client script", () => {
  test("switching to the passphrase shows a placeholder, not the old PIN, until the wordlist arrives", async () => {
    const page = await _mountScript();
    page.click(new page.El({ dataset: { pwMode: "passphrase" } }));
    expect(page.parts[".tk-pw-value"].textContent).toBe("…");
    expect(page.parts["[data-pw-copy]"].disabled).toBe(true);
    page.release();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(page.parts[".tk-pw-value"].textContent).toMatch(/^(?:apple|banana|cherry)(?:-(?:apple|banana|cherry)){4}$/);
    expect(page.parts["[data-pw-copy]"].disabled).toBe(false);
    expect(page.parts[".tk-pw-count"].textContent).toBe("5 words");
  });
});

describe("trankil-password wordlist route", () => {
  test("serves the list as plain text", async () => {
    slot.init({ ...fakePluginContext(), readFile: _readOwn });
    const route = routes.find((r) => r.path === "/words");
    const res = await route.handler(new Request("http://localhost/api/plugin/test/words"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/plain");
    expect((await res.text()).split("\n")[0]).toBe("abacus");
  });

  test("answers 404 without its file", async () => {
    slot.init({ ...fakePluginContext(), readFile: async () => "" });
    expect((await callRoute(routes, "get", "/words")).status).toBe(404);
  });
});

describe("trankil-password: the generate_password tool for AI mode", () => {
  const _tool = async (readFile = _readOwn) => (await aiToolsOf(slot, { ...fakePluginContext(), readFile })).tools.generate_password;
  const _secret = (text) => text.split("\n")[1];

  test("offers generate_password in the random group", async () => {
    const { tools } = await aiToolsOf(slot);
    expect(Object.keys(tools)).toEqual(["generate_password"]);
    expect(tools.generate_password.group).toBe("random");
    expect(tools.generate_password.available).toBeUndefined();
    expect(tools.generate_password.call({})).toBe("generate_password(passphrase, 5)");
    expect(tools.generate_password.call({ kind: "random", length: 999 })).toBe("generate_password(random, 64)");
  });

  test("makes a passphrase from the EFF list, says it is not stored, and keeps it out of the summary", async () => {
    const words = new Set((await _readOwn("lib/eff-large-wordlist.txt")).split("\n").map((w) => w.trim()).filter(Boolean));
    const tool = await _tool();
    const out = await tool.run({}, aiContext());
    const secret = _secret(out.text);
    expect(out.text.split("\n")[0]).toBe("Generated on the server just now for this answer, not stored or logged anywhere:");
    expect(secret.split("-")).toHaveLength(5);
    expect(secret.split("-").every((w) => words.has(w))).toBe(true);
    expect(out.text).toContain("passphrase of 5 words from the EFF large wordlist");
    expect(out.text).toContain("Strength: strong, about 64 bits");
    expect(out.summary).toBe("Passphrase · 5 words · Strong · about 64 bits");
    expect(out.summary).not.toContain(secret);
    expect(out.sources).toBeUndefined();
    expect(_secret((await tool.run({}, aiContext())).text)).not.toBe(secret);
  });

  test("random passwords mix every class, PINs are digits", async () => {
    const tool = await _tool();
    const random = await tool.run({ kind: "random", length: 30 }, aiContext());
    const secret = _secret(random.text);
    expect(secret).toMatch(/^[A-Za-z0-9!#$%&*+\-=?@^_]{30}$/);
    for (const set of Object.values(POOL)) expect([...secret].some((ch) => set.includes(ch))).toBe(true);
    expect(random.summary).toBe("Random · 30 characters · Very strong · about 186 bits");
    const pin = await tool.run({ kind: "pin", length: 4 }, aiContext());
    expect(_secret(pin.text)).toMatch(/^\d{4}$/);
    expect(pin.summary).toBe("PIN · 4 digits · Weak · about 13 bits");
  });

  test("keeps the length within the widget's bounds and says so", async () => {
    const tool = await _tool();
    const long = await tool.run({ kind: "random", length: 500 }, aiContext());
    expect(_secret(long.text)).toHaveLength(64);
    expect(long.text).toContain("makes 8 to 64 for this kind, so it used 64 instead of 500");
    expect(_secret((await tool.run({ kind: "pin", length: 1 }, aiContext())).text)).toMatch(/^\d{4}$/);
    expect(_secret((await tool.run({ kind: "passphrase", length: 40 }, aiContext())).text).split("-")).toHaveLength(10);
    expect(_secret((await tool.run({ kind: "weird", length: "x" }, aiContext())).text).split("-")).toHaveLength(5);
  });

  test("sums up in the conversation's language", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-password", "fr") });
    const tool = await _tool();
    const fr = aiContext({ locale: "fr-FR", lang: "fr" });
    expect((await tool.run({}, fr)).summary).toBe("Phrase de passe · 5 mots · Solide · environ 64 bits");
    expect((await tool.run({ kind: "pin", length: 6 }, fr)).summary).toBe("PIN · 6 chiffres · Faible · environ 19 bits");
  });

  test("throws without its wordlist, and never logs the secret", async () => {
    await expect((await _tool(async () => "")).run({}, aiContext())).rejects.toThrow("wordlist");
    const spies = ["log", "debug", "info", "warn", "error"].map((name) => spyOn(console, name));
    try {
      const out = await (await _tool()).run({ kind: "random" }, aiContext());
      expect(_secret(out.text)).toHaveLength(20);
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
  });
});
