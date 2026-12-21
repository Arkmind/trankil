const CARD = '.tk-w[data-tk="weather"]';

const _deg = (celsius, unit) => {
  const v = Math.round(unit === "f" ? (celsius * 9) / 5 + 32 : celsius);
  return `${Object.is(v, -0) ? 0 : v}°`;
};

function _switch(card, button) {
  const unit = button.dataset.tkUnit === "f" ? "c" : "f";
  for (const el of card.querySelectorAll("[data-c]")) {
    const celsius = Number(el.dataset.c);
    if (Number.isFinite(celsius)) el.textContent = _deg(celsius, unit);
  }
  button.dataset.tkUnit = unit;
  button.textContent = unit === "f" ? button.dataset.labelF : button.dataset.labelC;
  card.dataset.unit = unit;
}

document.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest(`${CARD} [data-tk-unit]`) : null;
  if (button) _switch(button.closest(CARD), button);
});
