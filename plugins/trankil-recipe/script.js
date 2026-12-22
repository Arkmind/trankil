const CARD = '.tk-w[data-tk="recipe"]';

const TESTS = {
  quick: (item) => {
    const minutes = Number(item.dataset.min);
    return minutes > 0 && minutes <= 30;
  },
  veg: (item) => item.dataset.veg === "1",
  nooven: (item) => item.dataset.oven === "0",
};

function _apply(card) {
  const limit = Number(card.dataset.shown) || 3;
  const active = [...card.querySelectorAll("[data-filter].tk-on")].map((c) => TESTS[c.dataset.filter]).filter(Boolean);
  let shown = 0;
  for (const item of card.querySelectorAll(".tk-rcp-item")) {
    const visible = shown < limit && active.every((test) => test(item));
    item.hidden = !visible;
    if (visible) shown += 1;
  }
  const empty = card.querySelector(".tk-rcp-empty");
  if (empty) empty.hidden = shown > 0;
}

document.addEventListener("click", (event) => {
  const chip = event.target instanceof Element ? event.target.closest(`${CARD} [data-filter]`) : null;
  if (!chip) return;
  const on = !chip.classList.contains("tk-on");
  chip.classList.toggle("tk-on", on);
  chip.setAttribute("aria-pressed", on ? "true" : "false");
  _apply(chip.closest(CARD));
});

document.addEventListener(
  "error",
  (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.closest(`${CARD} .tk-rcp-item`)) return;
    const placeholder = document.createElement("span");
    placeholder.className = "tk-rcp-ph";
    placeholder.setAttribute("aria-hidden", "true");
    img.replaceWith(placeholder);
  },
  true,
);
