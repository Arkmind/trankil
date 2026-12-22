const CARD = '.tk-w[data-tk="recipe"]';
const T = 30000;

const IMAGE_GONE = /status of 50[24].*\/api\/proxy\/image\?/;

const _tiles = async (page, { expect }) => {
  await page.eval(`Promise.race([Promise.all([...document.querySelectorAll('${CARD} a.tk-rcp-item:not([hidden]) img')].map((img) => img.decode().catch(() => null))), new Promise((r) => setTimeout(r, 6000))])`);
  await page.sleep(300);
  const broken = await page.eval(`[...document.querySelectorAll('${CARD} a.tk-rcp-item:not([hidden]) img')].filter((img) => img.complete && img.naturalWidth === 0).length`);
  expect(broken === 0, `${broken} broken photo(s) left in the card`);
  const tiles = await page.eval(`[...document.querySelectorAll('${CARD} a.tk-rcp-item')].map((a) => ({ href: a.getAttribute("href"), name: a.querySelector(".tk-rcp-name")?.textContent.trim(), hidden: a.hidden }))`);
  const shown = tiles.filter((t) => !t.hidden);
  expect(tiles.length >= 2, `expected at least 2 recipes, saw ${tiles.length}`);
  expect(shown.length >= 2 && shown.length <= 3, `expected 2 or 3 visible recipes, saw ${shown.length}`);
  expect(tiles.every((t) => /^https?:\/\//.test(t.href) && t.name), `odd tiles ${JSON.stringify(tiles)}`);
  return shown.map((t) => t.name).join(" | ");
};

const _filters = async (page, { expect }) => {
  const out = await _tiles(page, { expect });
  const chips = await page.eval(`[...document.querySelectorAll('${CARD} [data-filter]')].map((c) => c.dataset.filter)`);
  if (!chips.length) return `${out} (no filter chips)`;
  const chip = `${CARD} [data-filter="${chips[0]}"]`;
  await page.click(chip);
  const pressed = await page.attr(chip, "aria-pressed");
  expect(pressed === "true", "filter chip not pressed");
  const visible = await page.eval(`[...document.querySelectorAll('${CARD} a.tk-rcp-item')].filter((a) => !a.hidden).map((a) => ({ ...a.dataset }))`);
  const test = { quick: (d) => Number(d.min) > 0 && Number(d.min) <= 30, veg: (d) => d.veg === "1", nooven: (d) => d.oven === "0" }[chips[0]];
  expect(visible.every(test), `${chips[0]} shows a recipe that does not match`);
  const empty = await page.eval(`!document.querySelector('${CARD} .tk-rcp-empty').hidden`);
  expect(visible.length > 0 || empty, "no recipe visible and no empty message");
  await page.click(chip);
  const back = await page.eval(`[...document.querySelectorAll('${CARD} a.tk-rcp-item')].filter((a) => !a.hidden).length`);
  expect(back >= 2, "turning the filter off did not bring the recipes back");
  return `${out} · ${chips.join(",")}`;
};

export default [
  { q: "recette crêpes", kind: "recipe", has: ["Recettes", "Crêpe"], not: ["Recipes from"], timeout: T, allow: IMAGE_GONE, act: _filters },
  { q: "recette crepes", kind: "recipe", has: ["Recettes"], timeout: T, allow: IMAGE_GONE, act: _tiles },
  { q: "pâte à crêpes", kind: "recipe", has: ["Recettes"], timeout: T, allow: IMAGE_GONE, act: _tiles },
  { q: "comment faire des crêpes", kind: "recipe", has: ["Recettes"], timeout: T, allow: IMAGE_GONE, act: _tiles },
  { q: "recette gâteau au chocolat", kind: "recipe", has: ["Recettes", /min|h/], timeout: T, allow: IMAGE_GONE, act: _filters },
  { q: "recette boeuf bourguignon", kind: "recipe", has: ["Recettes", "ourguignon"], timeout: T, allow: IMAGE_GONE, act: _filters },
  { q: "recette quiche lorraine", kind: "recipe", has: ["Recettes", "uiche"], timeout: T, allow: IMAGE_GONE, act: _tiles },
  { q: "bûche de noël recette", kind: "recipe", has: ["Recettes"], timeout: T, allow: IMAGE_GONE, act: _tiles },
  { q: "pancake recipe", kind: "recipe", has: ["Recipes", "ancake"], not: ["Recettes"], timeout: T, allow: IMAGE_GONE, act: _filters },
  { q: "how to make pancakes", kind: "recipe", has: ["Recipes"], timeout: T, allow: IMAGE_GONE, act: _tiles },
  { q: "chocolate chip cookies recipe", kind: "recipe", has: ["Recipes", "ookie"], timeout: T, allow: IMAGE_GONE, act: _tiles },
  { q: "recette fiscale", none: "recipe" },
  { q: "cahier de recette", none: "recipe" },
  { q: "comment faire un cv", none: "recipe" },
  { q: "pâte à modeler", none: "recipe" },
  { q: "how to make money", none: "recipe" },
  { q: "crêpes", none: "recipe" },
];
