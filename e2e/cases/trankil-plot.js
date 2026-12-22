const CARD = '.tk-w[data-tk="plot"]';
const SVG = `${CARD} .tk-plot`;
const RANGE = `${CARD} .tk-plot-range`;

const bounds = async (page) => {
  const text = String(await page.text(RANGE));
  const [a, b] = text.replace(/x ∈ \[|\]/g, "").split(/\s*[,;]\s+|\s+;\s*/).map((v) => Number(v.replace("−", "-").replace(",", ".")));
  return [a, b];
};

const curve = (page) => page.attr(`${CARD} .tk-plot-curve`, "d");

const drag = async (page, dx) => {
  const box = await page.box(SVG);
  const at = (x, type) => page.cdp.send("Input.dispatchMouseEvent", { type, x, y: box.y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  await at(box.x, "mousePressed");
  for (let i = 1; i <= 5; i++) await at(box.x + (dx * i) / 5, "mouseMoved");
  await at(box.x + dx, "mouseReleased");
  await page.sleep(250);
};

export default [
  {
    name: "sin(x)/x with its removable point at (0, 1)",
    q: "plot sin(x)/x",
    kind: "plot",
    has: ["x ∈ [−10, 10]", "(0, 1)", "Drag to pan · scroll to zoom"],
    act: async (page, { expect }) => {
      const d = await curve(page);
      expect(d && d.split("M").length === 2, "sin(x)/x should be one unbroken curve");
      expect(await page.exists(`${CARD} .tk-plot-dot`), "the dot at (0, 1) is missing");
      expect((await page.attr(SVG, "aria-label")) === "Graph of sin(x)/x for x from −10 to 10", `aria ${await page.attr(SVG, "aria-label")}`);
    },
  },
  {
    name: "keyboard pan and zoom, double click to come back",
    q: "plot x^2 for x in [-4, 4]",
    kind: "plot",
    has: "x ∈ [−4, 4]",
    act: async (page, { expect }) => {
      const first = await curve(page);
      await page.focus(SVG);
      await page.key("ArrowRight");
      await page.key("ArrowRight");
      await page.waitFor(`document.querySelector('${RANGE}').textContent !== "x ∈ [−4, 4]"`, { timeout: 5000 });
      await page.sleep(250);
      let [a, b] = await bounds(page);
      expect(Math.abs(a + 2.4) < 1e-9 && Math.abs(b - 5.6) < 1e-9, `→ → gave [${a}, ${b}], expected [−2.4, 5.6]`);
      expect((await curve(page)) !== first, "the curve did not move");
      await page.key("+");
      await page.sleep(250);
      [a, b] = await bounds(page);
      expect(Math.abs(b - a - 6.4) < 1e-6, `+ gave a span of ${b - a}, expected 6.4`);
      await page.key("-");
      await page.key("-");
      await page.sleep(250);
      [a, b] = await bounds(page);
      expect(Math.abs(b - a - 10) < 1e-6, `− − gave a span of ${b - a}, expected 10`);
      await page.key("0");
      await page.sleep(250);
      expect((await page.text(RANGE)) === "x ∈ [−4, 4]", `0 gave ${await page.text(RANGE)}`);
      await page.key("ArrowLeft");
      await page.sleep(250);
      const box = await page.box(SVG);
      for (const [type, clickCount] of [["mousePressed", 1], ["mouseReleased", 1], ["mousePressed", 2], ["mouseReleased", 2]]) {
        await page.cdp.send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount });
      }
      await page.sleep(300);
      expect((await page.text(RANGE)) === "x ∈ [−4, 4]", `double click gave ${await page.text(RANGE)}`);
      expect((await page.attr(SVG, "aria-label")).endsWith("from −4 to 4"), "the label follows the view");
    },
  },
  {
    name: "drag to pan, wheel to zoom",
    q: "plot sin(x)",
    kind: "plot",
    act: async (page, { expect }) => {
      const box = await page.box(SVG);
      await drag(page, -box.w / 4);
      const [a, b] = await bounds(page);
      expect(a > -10 && Math.abs(b - a - 20) < 0.01, `dragging left by a quarter gave [${a}, ${b}]`);
      expect(!(await page.eval(`document.querySelector('${CARD}').hasAttribute("data-dragging")`)), "the card stays in dragging state");
      await page.cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: box.x, y: box.y, deltaX: 0, deltaY: -300 });
      await page.sleep(300);
      const [c, d] = await bounds(page);
      expect(d - c < 20 && d - c > 5, `wheel up should zoom in, span ${d - c}`);
      const scrolled = await page.eval("window.scrollY");
      await page.cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: box.x, y: box.y, deltaX: 0, deltaY: 300 });
      await page.sleep(300);
      expect((await page.eval("window.scrollY")) === scrolled, "the wheel over the graph scrolled the page");
    },
  },
  { q: "tracer x² pour x allant de -2,5 à 2,5", kind: "plot", has: ["x ∈ [−2,5 ; 2,5]", "Glissez pour déplacer · molette pour zoomer"] },
  {
    q: "tracer la fonction f(x) = x^2 - 3x + 2",
    kind: "plot",
    has: ["(0 ; 2)", "x ∈ [−10 ; 10]"],
    act: async (page, { expect }) => {
      const order = await page.eval(`getComputedStyle(document.querySelector('${CARD} .tk-plot-label')).paintOrder`);
      expect(/^stroke/.test(order), `the point label has no halo (paint-order ${order})`);
    },
  },
  { q: "courbe de sinus de x", kind: "plot", has: "(0 ; 0)" },
  {
    name: "1/x breaks at zero instead of joining the two branches",
    q: "plot 1/x",
    kind: "plot",
    act: async (page, { expect }) => {
      const d = await curve(page);
      expect(d && d.split("M").length - 1 === 2, `1/x should be drawn in two pieces, got ${d ? d.split("M").length - 1 : 0}`);
      expect(!(await page.exists(`${CARD} .tk-plot-dot`)), "1/x has no value at 0");
    },
  },
  {
    name: "tan(x) breaks at each asymptote",
    q: "plot tan(x)",
    kind: "plot",
    act: async (page, { expect }) => {
      const pieces = (await curve(page)).split("M").length - 1;
      expect(pieces >= 6 && pieces <= 8, `tan(x) on [−10, 10] should be in 7 pieces, got ${pieces}`);
    },
  },
  { q: "plot sin(x) from -pi to pi", kind: "plot", has: "x ∈ [−3.142, 3.142]" },
  { q: "y = 2x + 1", kind: "plot", has: "(0, 1)" },
  { q: "plot ln(x)", kind: "plot" },
  { q: "plot twist", none: "plot" },
  { q: "graph paper", none: "plot" },
  { q: "plot of land", none: "plot" },
  { q: "tracer un itinéraire", none: "plot" },
];
