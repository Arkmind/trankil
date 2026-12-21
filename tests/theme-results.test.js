import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ROOT } from "../scripts/sync-kit.mjs";

const THEME = join(ROOT, "themes", "trankil");
const code = await readFile(join(THEME, "results.js"), "utf-8");

const lib = new Function(
  "t",
  `${code}\nreturn { _isNavigational, _pickSitelinks, _shortTitle, _brandParts, _compact, _siteLabel };`,
)(() => "");

const row = (href, title = "", snippet = "") => ({ url: new URL(href), title, snippet });

describe("theme results.js: sitelinks", () => {
  test("the top result's home page makes a query navigational", () => {
    expect(lib._isNavigational("trankil", row("https://trankilclothing.com/"))).toBe(true);
    expect(lib._isNavigational("whatever", row("https://www.example.org/fr/"))).toBe(true);
    expect(lib._isNavigational("whatever", row("https://example.org/index.html"))).toBe(true);
  });

  test("a site name that is most of the query makes it navigational", () => {
    expect(lib._isNavigational("trankil clothing", row("https://trankilclothing.com/collections"))).toBe(true);
    expect(lib._isNavigational("Le Monde", row("https://www.lemonde.fr/international/"))).toBe(true);
    expect(lib._isNavigational("github", row("https://github.com/degoog-org/degoog"))).toBe(true);
  });

  test("informational queries on deep pages are not navigational", () => {
    expect(lib._isNavigational("how to center a div", row("https://stackoverflow.com/questions/1/center"))).toBe(false);
    expect(lib._isNavigational("reddit best headphones", row("https://www.reddit.com/r/headphones/abc"))).toBe(false);
    expect(lib._isNavigational("charlie cox", row("https://en.wikipedia.org/wiki/Charlie_Cox"))).toBe(false);
    expect(lib._isNavigational("hn thread", row("https://news.ycombinator.com/item?id=1"))).toBe(false);
  });

  test("picks the other pages of the top result's site, www or not, without duplicates", () => {
    const rows = [
      row("https://trankilclothing.com/"),
      row("https://www.facebook.com/trankil"),
      row("https://trankilclothing.com/collections"),
      row("https://www.trankilclothing.com/pages/notre-histoire"),
      row("https://trankilclothing.com/collections/"),
      row("https://trankilclothing.com"),
      row("https://shop.trankilclothing.com/cart"),
    ];
    const picked = lib._pickSitelinks("trankil", rows).map((r) => r.url.pathname);
    expect(picked).toEqual(["/collections", "/pages/notre-histoire"]);
  });

  test("needs at least two pages and keeps six at most", () => {
    const one = [row("https://example.com/"), row("https://example.com/a"), row("https://other.com/")];
    expect(lib._pickSitelinks("example", one)).toEqual([]);
    const many = [row("https://example.com/"), ...Array.from({ length: 9 }, (_, i) => row(`https://example.com/p${i}`))];
    expect(lib._pickSitelinks("example", many)).toHaveLength(6);
  });

  test("no sitelinks when the query is not navigational", () => {
    const rows = [
      row("https://stackoverflow.com/questions/1/center"),
      row("https://stackoverflow.com/questions/2/center"),
      row("https://stackoverflow.com/questions/3/center"),
    ];
    expect(lib._pickSitelinks("how to center a div", rows)).toEqual([]);
    expect(lib._pickSitelinks("anything", [])).toEqual([]);
  });

  test("no sitelinks for a site: search, where every result is from that site", () => {
    const rows = [row("https://example.com/"), row("https://example.com/a"), row("https://example.com/b")];
    expect(lib._pickSitelinks("example", rows)).toHaveLength(2);
    expect(lib._pickSitelinks("site:example.com example", rows)).toEqual([]);
    expect(lib._pickSitelinks("example SITE:example.com", rows)).toEqual([]);
  });

  test("titles drop the site name and the parts every page repeats", () => {
    const titles = ["Trankil Clothing - TRKL - Marque de Vêtements 100% SUD", "Collections – Trankil Clothing", "Notre histoire | TRKL"];
    const label = lib._compact(lib._siteLabel("trankilclothing.com"));
    const brands = lib._brandParts(titles);
    expect(lib._shortTitle("Collections – Trankil Clothing", label, brands)).toBe("Collections");
    expect(lib._shortTitle("Notre histoire | TRKL", label, brands)).toBe("Notre histoire");
    expect(lib._shortTitle("Trankil Clothing", label, brands)).toBe("Trankil Clothing");
    expect(lib._shortTitle("Trankil Clothing | TRKL", label, brands)).toBe("Trankil Clothing | TRKL");
    expect(lib._shortTitle("Infos : qui sommes-nous ?", label, brands)).toBe("Infos : qui sommes-nous ?");
    expect(lib._shortTitle("Sweats : hiver – Trankil Clothing", label, brands)).toBe("Sweats – hiver");
  });
});

describe("theme results.js: wiring", () => {
  test("search.html loads it through the theme path", async () => {
    const html = await readFile(join(THEME, "search.html"), "utf-8");
    expect(html).toContain('<script src="__THEME_PATH__/results.js"></script>');
  });

  test("its strings exist in every theme locale", async () => {
    for (const lang of ["en", "fr"]) {
      const bank = JSON.parse(await readFile(join(THEME, "locales", `${lang}.json`), "utf-8"));
      for (const key of [...code.matchAll(/_t\("([a-z.-]+)"/g)].map((m) => m[1])) {
        const value = key.split(".").reduce((node, part) => node?.[part], bank);
        expect(typeof value).toBe("string");
      }
    }
  });
});
