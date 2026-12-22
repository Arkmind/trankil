import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PLUGINS_DIR } from "../../scripts/sync-kit.mjs";
import { callRoute, fakeContext, fakePluginContext, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, routes, bank, mod } = await loadPlugin("trankil-qr");
const { parseQuery } = mod;
const Q = await import("../../plugins/trankil-qr/lib/qr.js");

const ZXING_FIXTURES = [{"text":"https://trankil.home","ec":"M","version":2,"mask":6,"rows":["1fd147f","1052041","175bf5d","1748b5d","1759d5d","1044541","1fd557f","4b00","13f9597","f2b7be","1ac52d9","7b44af","1958d41","1bbd712","1e5465f","1099ded","15cf1f6","16116","1fd9d51","1052b11","1756bf3","175dac3","174eb9f","1047837","1fdb989"]},{"text":"https://example.org/search?q=trankiltrankiltrankiltrankiltrankiltrankiltrankiltrankiltrankiltrankiltrankiltrankil","ec":"M","version":7,"mask":6,"rows":["1fd099a5717f","105762f80241","17553a4c5a5d","17482e1f3b5d","175889fe575d","10462d16b041","1fd55555557f","cd112900","13fab7f78497","1c18cddecf66","beae188a5a7","49467e87ac4","1bdf260ddada","d1c1827fb70","75797768b6c","1a36df58c94d","85af4007acb","20ebb68cd8d","1bee581bb0b9","1086fd81629c","5fb9ff9c7f3","7178117ff1c","1b5dd3578d5f","f1269109315","15f4c1f15ff3","2009465d86a","135b7faf2910","7a3f6f4620f","a711610b619","729f8384d73","b48c6d889fd","6bd5f5b8a8f","7e16a750d29","6ba561dff74","16bfc60a7f7","f0c341c19e5","13620bf99bf8","1bc113cb1c","1fd6a15a3b54","105f5b1e871d","1750d9fcf1f3","175a209a5ceb","174bf0e83991","1042c84d654f","1fd946f1c6d0"]},{"text":"https://example.org/a-much-longer-path/quiet-sage-and-sand/quiet-sage-and-sand/quiet-sage-and-sand/quiet-sage-and-sand/quiet-sage-and-sand/quiet-sage-and-sand/quiet-sage-and-sand/quiet-sage-and-sand/quiet-sage-and-sand/quiet-sage-and-sand/end","ec":"L","version":10,"mask":2,"rows":["1fc4c0f8e32fe7f","1057847e0540241","17441a5f72b9e5d","175c2e14a78e25d","174f506ff39d25d","105cba8c7f68c41","1fd55555555557f","f9c2444fd900","1f7d9d07ffae2aa","1a48ffd38e383","ed808a93d49ed6","a0a21b785d67e","25c3b8eef080ab","929861a6b043bd","2457a50fd6277e","cb19bf052f7936","340bd06e38e080","17816af8f2be389","ad9e5ba8ed3652","1eba4f29d0771ff","1147cc34838a4c2","16162351ca8f305","dd985391f43e4a","9986b53403d53d","11d41d28cb86ce0","50542f0ca961ad","11fd157fed42df4","3159fec54d991c","f50b545438ab5a","11accbc429d119","7f0440fe553dfe","bbbeeaa3c3d24f","4ed1d85a1c8190","30a4ad4218c1ad","1d7d0e3cbf62e96","db7c83c54952e6","1fe92e12e38e0f0","162c10e5c08d867","cfb760feed3e8f","c9e1c2916fb24c","8cb3d8fe74e8d0","d3362dad38e8cf","12f62a967e68f86","ea440301af566e","14d2bb83ab2e93a","133d863413a6287","14d70e7cfe40ebe","1f3c9e11103fe5e","553d07c38e1f3","16027c4086319","1fd78fed6652d5a","10433c3478b971f","175b443fe3001f8","175de3d7620e09c","175d0978ce52d08","1054a31850b752c","1fdcfd2be10a762"]}];

const FORMAT_BITS = {
  L: ["111011111000100", "111001011110011", "111110110101010", "111100010011101", "110011000101111", "110001100011000", "110110001000001", "110100101110110"],
  M: ["101010000010010", "101000100100101", "101111001111100", "101101101001011", "100010111111001", "100000011001110", "100111110010111", "100101010100000"],
  Q: ["011010101011111", "011000001101000", "011111100110001", "011101000000110", "010010010110100", "010000110000011", "010111011011010", "010101111101101"],
  H: ["001011010001001", "001001110111110", "001110011100111", "001100111010000", "000011101100010", "000001001010101", "000110100001100", "000100000111011"],
};

const _rows = (modules) => modules.map((row) => BigInt(`0b${row.map((v) => (v ? 1 : 0)).join("")}`).toString(16));

const _render = async (query) => resolveTemplates((await slot.execute(query, fakeContext())).html, bank);

describe("trankil-qr parsing", () => {
  test.each([
    ["qr trankil.home", { kind: "url", content: "https://trankil.home" }],
    ["QR code https://example.com/a?b=1", { kind: "url", content: "https://example.com/a?b=1" }],
    ["qrcode for example.org", { kind: "url", content: "https://example.org" }],
    ["generate a qr code for example.org/path", { kind: "url", content: "https://example.org/path" }],
    ["code qr exemple.fr", { kind: "url", content: "https://exemple.fr", lang: "fr" }],
    ["example.org qr code", { kind: "url", content: "https://example.org" }],
    ["qr 192.168.1.10:8080", { kind: "url", content: "http://192.168.1.10:8080" }],
    ["qr localhost:3000/admin", { kind: "url", content: "http://localhost:3000/admin" }],
    ["qr wifi", { kind: "wifi", content: "" }],
    ["wifi qr code", { kind: "wifi", content: "" }],
    ["qr code wi-fi", { kind: "wifi", content: "" }],
    ['qr "hello world"', { kind: "text", content: "hello world" }],
    ["qr hello@example.com", { kind: "email", content: "mailto:hello@example.com", display: "hello@example.com" }],
    ["qr +33 6 12 34 56 78", { kind: "phone", content: "tel:+33612345678", display: "+33 6 12 34 56 78" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    "qr code generator",
    "qr code scanner app",
    "qr code python",
    "qr",
    "qrcode",
    "qr node.js",
    "how to make a qr code",
    "trankil.home",
    "qr javascript:alert(1)",
    "qr ftp://example.com",
    'qr ""',
    "quartz.com",
    "qr code menu restaurant",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });
});

describe("trankil-qr in French", () => {
  const url = (content) => ({ kind: "url", content, lang: "fr" });
  const text = (content) => ({ kind: "text", content, lang: "fr" });
  const wifi = { kind: "wifi", content: "", lang: "fr" };

  test.each([
    ["générer qr code bonjour", text("bonjour")],
    ["créer un qr code bonjour", text("bonjour")],
    ["créer un QR code Bonjour", text("Bonjour")],
    ["generer un qr code salut", text("salut")],
    ["qr code texte bonjour tout le monde", text("bonjour tout le monde")],
    ["qr code avec le texte Bonjour le monde", text("Bonjour le monde")],
    ["créer un qr code pour le texte bonjour", text("bonjour")],
    ["qr code du texte « Salut »", text("Salut")],
    ["qr code « bonjour »", text("bonjour")],
    ["qr code pour exemple.fr", url("https://exemple.fr")],
    ["qr code de exemple.fr", url("https://exemple.fr")],
    ["qr code vers exemple.fr", url("https://exemple.fr")],
    ["qr code du site exemple.fr", url("https://exemple.fr")],
    ["qr code pour mon site exemple.fr", url("https://exemple.fr")],
    ["qr code pour le lien https://exemple.fr/A?b=1", url("https://exemple.fr/A?b=1")],
    ["qr code de l’url https://exemple.fr/Page", url("https://exemple.fr/Page")],
    ["générer un code QR pour exemple.fr", url("https://exemple.fr")],
    ["fais-moi un qr code pour exemple.fr", url("https://exemple.fr")],
    ["exemple.fr en qr code", url("https://exemple.fr")],
    ["transformer exemple.fr en qr code", url("https://exemple.fr")],
    ["convertir https://exemple.fr en qr code", url("https://exemple.fr")],
    ["qr code pour le wifi", wifi],
    ["qr code du wifi", wifi],
    ["qr code de mon wifi", wifi],
    ["créer un qr code wifi", wifi],
    ["qr code téléphone +33 6 12 34 56 78", { kind: "phone", content: "tel:+33612345678", display: "+33 6 12 34 56 78", lang: "fr" }],
    ["qr code numéro 06 12 34 56 78", { kind: "phone", content: "tel:0612345678", display: "06 12 34 56 78", lang: "fr" }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });

  test.each([
    "créer un qr code",
    "créer un qr code gratuit",
    "générer qr code python",
    "générer un qr code en ligne",
    "créer qr code wifi gratuit",
    "qr code bonjour",
    "qr code bonjour le monde",
    "comment créer un qr code",
    "générer qr code 1234",
    "qr code texte",
    "lecteur qr code",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("a French request gets a French card on an English page", async () => {
    const fr = await readLocale("trankil-qr", "fr");
    const saved = slot.t;
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const out = await slot.execute("créer un qr code bonjour", fakeContext({ locale: "en-US" }));
      expect(out.html).toContain('aria-label="QR code pour bonjour"');
      expect(out.html).toContain(">bonjour<");
      expect(out.html).toContain(">Scannez-le pour le lire sur un téléphone.<");
      expect(out.html).toContain(">Télécharger en PNG<");
      expect(out.html).toContain(">Code Wi-Fi<");
      expect(out.html).toContain(">Nom du réseau<");
      expect(out.html).toContain('data-locale="fr-FR"');
      expect(out.html).not.toContain("{{ t:");
      const english = await slot.execute("qr trankil.home", fakeContext({ locale: "en-US" }));
      expect(english.html).toContain("Scan to open it on a phone.");
    } finally {
      slot.t = saved;
    }
  });
});

describe("trankil-qr encoder", () => {
  test("format information matches the ISO 18004 table", () => {
    for (const [ec, list] of Object.entries(FORMAT_BITS)) {
      list.forEach((bits, mask) => expect(Q.formatBits(ec, mask).toString(2).padStart(15, "0")).toBe(bits));
    }
  });

  test("version information for versions 7 to 10", () => {
    expect([7, 8, 9, 10].map((v) => Q.versionBits(v))).toEqual([0x07c94, 0x085bc, 0x09a99, 0x0a4d3]);
  });

  test("Reed-Solomon codewords match the reference example", () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
    expect(Q.rsRemainder(data, 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });

  test("block tables add up to the module count of every version", () => {
    for (const ec of Q.EC_LEVELS) {
      for (let v = 1; v <= Q.MAX_VERSION; v++) {
        const { ecPerBlock, blocks } = Q.blockLayout(v, ec);
        expect(Q.dataCodewords(v, ec) + ecPerBlock * blocks.length).toBe(Q.rawCodewords(v));
      }
    }
  });

  test("byte capacities and alignment patterns", () => {
    expect([1, 2, 10].map((v) => Q.byteCapacity(v, "L"))).toEqual([17, 32, 271]);
    expect([1, 2, 10].map((v) => Q.byteCapacity(v, "M"))).toEqual([14, 26, 213]);
    expect([1, 2, 10].map((v) => Q.byteCapacity(v, "H"))).toEqual([7, 14, 119]);
    expect(Q.alignmentPositions(1)).toEqual([]);
    expect(Q.alignmentPositions(7)).toEqual([6, 22, 38]);
    expect(Q.alignmentPositions(10)).toEqual([6, 28, 50]);
  });

  test.each(ZXING_FIXTURES.map((f) => [f.version, f.ec, f]))("matches a zxing reference matrix, version %i-%s", (_, __, fixture) => {
    const out = Q.encodeQr(fixture.text, { ec: fixture.ec });
    expect(out.version).toBe(fixture.version);
    expect(out.mask).toBe(fixture.mask);
    expect(_rows(out.modules)).toEqual(fixture.rows);
  });

  test("structural invariants hold for every version", () => {
    for (let v = 1; v <= Q.MAX_VERSION; v++) {
      const out = Q.encodeQr("x".repeat(Q.byteCapacity(v, "M")), { ec: "M" });
      const n = out.size;
      expect(out.version).toBe(v);
      expect(n).toBe(v * 4 + 17);
      expect(out.modules[n - 8][8]).toBe(true);
      for (let i = 8; i < n - 8; i++) {
        expect(out.modules[6][i]).toBe(i % 2 === 0);
        expect(out.modules[i][6]).toBe(i % 2 === 0);
      }
      const format = Q.formatBits("M", out.mask);
      const read = [0, 1, 2, 3, 4, 5, 7, 8].map((y) => out.modules[y][8]);
      expect(read.map((b, i) => (b ? 1 : 0) === ((format >>> i) & 1))).toEqual(Array(8).fill(true));
    }
  });

  test("defaults to level M and falls back to L, then gives up past version 10", () => {
    expect(Q.encodeQr("https://trankil.home").ec).toBe("M");
    expect(Q.encodeQr("a".repeat(250)).ec).toBe("L");
    expect(Q.encodeQr("a".repeat(272))).toBe(null);
  });

  test("UTF-8 text is encoded as bytes", () => {
    const out = Q.encodeQr("café €");
    expect(out.version).toBe(1);
    expect(Q.qrPath(out.modules).startsWith("M0 0h7v1h-7z")).toBe(true);
  });
});

describe("trankil-qr rendering", () => {
  test("draws the code, the address and the actions", async () => {
    const html = await _render("qr trankil.home");
    expect(html).toContain('data-tk="qr"');
    expect(html).toContain('viewBox="0 0 25 25"');
    expect(html).toContain('aria-label="QR code for https://trankil.home"');
    expect(html).toContain(">https://trankil.home<");
    expect(html).toContain("Scan to open it on a phone.");
    expect(html).toContain('data-hint-self="Scan to open your instance on a phone."');
    expect(html).toContain('data-aria-tpl="QR code for {content}"');
    expect(html).toContain('data-content="https://trankil.home"');
    expect(html).toContain("Download PNG");
    expect(html).toContain("Wi-Fi code");
    expect(html).toMatch(/<form class="tk-qr-wifi" hidden/);
  });

  test("the Wi-Fi card opens the form and draws nothing until the network is typed", async () => {
    const html = await _render("wifi qr code");
    expect(html).not.toContain("<svg");
    expect(html).toContain("data-empty");
    expect(html).toMatch(/<form class="tk-qr-wifi" autocomplete/);
    expect(html).toContain('name="password" type="password"');
    expect(html).toMatch(/data-qr-download disabled/);
  });

  test("escapes quoted text", async () => {
    const html = await _render('qr "<b>hi</b>"');
    expect(html).toContain("&lt;b&gt;hi&lt;/b&gt;");
    expect(html).not.toContain("<b>hi</b>");
  });

  test("translated strings are escaped once, attributes included", async () => {
    const fr = await readLocale("trankil-qr", "fr");
    const saved = slot.t;
    slot.t = makeTranslate(fr);
    try {
      const html = resolveTemplates((await slot.execute("qr trankil.home", fakeContext({ locale: "fr-FR" }))).html, fr);
      expect(html).toContain(">Scannez-le pour l&#39;ouvrir sur un téléphone.<");
      expect(html).toContain('data-hint-self="Scannez-le pour ouvrir votre instance sur un téléphone."');
      expect(html).toContain("Code Wi-Fi");
      expect(html).not.toContain("&amp;#39;");
    } finally {
      slot.t = saved;
    }
  });

  test("bigger codes get a bigger drawing", async () => {
    const html = await _render(`qr https://example.org/${"a".repeat(120)}`);
    expect(html).toContain('width="160"');
  });
});

describe("trankil-qr styles", () => {
  test("the Wi-Fi fields share the card's width in three columns, one under the other on a phone", async () => {
    const css = await readFile(join(PLUGINS_DIR, "trankil-qr", "style.css"), "utf-8");
    expect(css).toMatch(/\.tk-qr-wifi \{\s*display: grid;\s*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/);
    expect(css).toMatch(/@media \(max-width: 560px\) \{\s*\.tk-w\[data-tk="qr"\] \.tk-qr-wifi \{\s*grid-template-columns: minmax\(0, 1fr\);/);
    expect(css).not.toContain("auto-fit");
  });
});

describe("trankil-qr encoder route", () => {
  test("serves the encoder module to the page", async () => {
    slot.init({ ...fakePluginContext(), readFile: (name) => readFile(join(PLUGINS_DIR, "trankil-qr", name), "utf-8") });
    const route = routes.find((r) => r.path === "/qr.js");
    const res = await route.handler(new Request("http://localhost/api/plugin/test/qr.js"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("javascript");
    const code = await res.text();
    expect(code).toContain("export const encodeQr");
    expect(code).not.toMatch(/^import /m);
  });

  test("answers 404 when the file cannot be read", async () => {
    slot.init({ ...fakePluginContext(), readFile: async () => { throw new Error("nope"); } });
    expect((await callRoute(routes, "get", "/qr.js")).status).toBe(404);
  });
});
