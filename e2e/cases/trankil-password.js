const CARD = '.tk-w[data-tk="password"]';
const VALUE = `${CARD} .tk-pw-value`;
const COUNT = `${CARD} .tk-pw-count`;
const STRENGTH = `${CARD} .tk-pw-strength`;
const COPY = `${CARD} [data-pw-copy]`;
const NEW = `${CARD} [data-pw-new]`;

const ready = (page) => page.waitFor(`document.querySelector('${VALUE}')?.textContent !== "…"`, { timeout: 8000 });

const grant = (page) =>
  page.cdp.send("Browser.grantPermissions", { origin: new URL(page.base).origin, permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] }).catch(() => {});

export default [
  {
    name: "a passphrase of five EFF words, a new one, copy",
    q: "password generator",
    kind: "password",
    has: ["Passphrase", "Random", "PIN", "5 words", "Strong · about 64 bits", "Made in your browser, never sent anywhere.", "EFF wordlist"],
    act: async (page, { expect }) => {
      await ready(page);
      const first = await page.text(VALUE);
      expect(/^[a-z]+(?:-[a-z]+){4}$/.test(first), `passphrase ${first}`);
      await page.click(NEW);
      await page.sleep(200);
      const second = await page.text(VALUE);
      expect(second !== first && /^[a-z]+(?:-[a-z]+){4}$/.test(second), `the new passphrase is ${second}`);
      await grant(page);
      await page.click(COPY);
      await page.sleep(200);
      const clip = await page.eval("navigator.clipboard.readText().catch((e) => 'ERR ' + e.message)");
      expect(clip === second, `clipboard holds ${clip}`);
      expect((await page.attr(COPY, "aria-label")) === "Copied" && (await page.eval(`document.querySelector('${COPY}').classList.contains("tk-on")`)), "copy button should say Copied");
      await page.waitFor(`document.querySelector('${COPY}').getAttribute("aria-label") === "Copy"`, { timeout: 3000 });
      expect((await page.attr(COPY, "aria-label")) === "Copy", "the copy label comes back");
    },
  },
  {
    name: "length steps and limits",
    q: "random password 8",
    kind: "password",
    has: "8 characters",
    act: async (page, { expect }) => {
      await ready(page);
      const pw = await page.text(VALUE);
      expect(pw.length === 8 && /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw) && /[!#$%&*+\-=?@^_]/.test(pw), `random password ${pw}`);
      expect(await page.eval(`document.querySelector('${CARD} [data-pw-step="-1"]').disabled`), "the minus step should be disabled at the minimum");
      await page.click(`${CARD} [data-pw-step="1"]`);
      await page.sleep(150);
      expect((await page.text(COUNT)) === "9 characters" && (await page.text(VALUE)).length === 9, `after +: ${await page.text(COUNT)} ${await page.text(VALUE)}`);
      expect((await page.text(STRENGTH)) === "Fair · about 56 bits", `strength ${await page.text(STRENGTH)}`);
      const width = await page.eval(`document.querySelector('${CARD} .tk-pw-bar span').style.width`);
      expect(width === "54%", `bar width ${width}`);
    },
  },
  {
    name: "kinds switch and keep their own length",
    q: "mot de passe aléatoire",
    kind: "password",
    has: ["Phrase de passe", "Aléatoire", "PIN", "20 caractères"],
    act: async (page, { expect }) => {
      await ready(page);
      expect((await page.text(VALUE)).length === 20, "20 characters by default");
      await page.click(`${CARD} [data-pw-mode="pin"]`);
      await page.sleep(150);
      expect(/^\d{6}$/.test(await page.text(VALUE)) && (await page.text(COUNT)) === "6 chiffres", `pin ${await page.text(VALUE)} / ${await page.text(COUNT)}`);
      expect(/^Faible/.test(await page.text(STRENGTH)), `pin strength ${await page.text(STRENGTH)}`);
      await page.click(`${CARD} [data-pw-mode="passphrase"]`);
      const between = await page.text(VALUE);
      expect(!/^\d+$/.test(between), `the passphrase chip still shows the PIN ${between}`);
      await ready(page);
      await page.sleep(300);
      expect(/^[a-z]+(?:-[a-z]+){4}$/.test(await page.text(VALUE)) && (await page.text(COUNT)) === "5 mots", `passphrase ${await page.text(VALUE)} / ${await page.text(COUNT)}`);
      await page.click(`${CARD} [data-pw-mode="random"]`);
      await page.sleep(150);
      expect((await page.text(VALUE)).length === 20, "random keeps its 20 characters");
      const pressed = await page.eval(`[...document.querySelectorAll('${CARD} [data-pw-mode][aria-pressed="true"]')].map((c) => c.dataset.pwMode).join(",")`);
      expect(pressed === "random", `pressed ${pressed}`);
    },
  },
  {
    name: "a PIN of four digits",
    q: "code pin 4 chiffres",
    kind: "password",
    has: "4 chiffres",
    act: async (page, { expect }) => {
      await ready(page);
      expect(/^\d{4}$/.test(await page.text(VALUE)), `pin ${await page.text(VALUE)}`);
    },
  },
  { q: "12 character password", kind: "password", has: "12 characters" },
  { q: "password generator 16", kind: "password", has: "16 characters" },
  { q: "générateur de mot de passe", kind: "password", has: ["5 mots", "Créé dans votre navigateur, jamais envoyé."] },
  { q: "phrase de passe 6 mots", kind: "password", has: "6 mots" },
  { q: "mot de passe de 16 caractères", kind: "password", has: "16 caractères" },
  { q: "password", none: "password" },
  { q: "mot de passe oublié", none: "password" },
  { q: "password manager", none: "password" },
  { q: "mot de passe wifi", none: "password" },
];
