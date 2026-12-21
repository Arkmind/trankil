import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PLUGINS_DIR } from "../../scripts/sync-kit.mjs";
import { callRoute, fakeContext, fakePluginContext, loadPlugin, makeLocaleTranslate, readLocale, resolveTemplates } from "../helpers.js";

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
