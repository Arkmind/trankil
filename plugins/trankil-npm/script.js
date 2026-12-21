const CARD = '.tk-w[data-tk="npm"]';

document.addEventListener("click", (event) => {
  const chip = event.target instanceof Element ? event.target.closest(`${CARD} [data-pm]`) : null;
  if (!chip) return;
  const card = chip.closest(CARD);
  const code = card?.querySelector(".tk-npm-cmd");
  if (!code || !chip.dataset.cmd) return;
  code.textContent = chip.dataset.cmd;
  for (const c of card.querySelectorAll("[data-pm]")) {
    const on = c === chip;
    c.classList.toggle("tk-on", on);
    c.setAttribute("aria-pressed", on ? "true" : "false");
  }
});
