const SEASON_API = `/api/plugin/${__PLUGIN_ID__}/season`;
const CARD = '.tk-w[data-tk="show"]';

const _select = (card, chip) => {
  for (const c of card.querySelectorAll("[data-season]")) {
    const on = c === chip;
    c.classList.toggle("tk-on", on);
    c.setAttribute("aria-pressed", on ? "true" : "false");
  }
};

const _load = async (card, chip) => {
  const block = card.querySelector(".tk-sh-season");
  if (!block || !/^\d+$/.test(card.dataset.id || "") || !/^\d+$/.test(chip.dataset.season || "")) return;
  const params = new URLSearchParams({ id: card.dataset.id, n: chip.dataset.season });
  if (/^[a-z]{2}(?:-[A-Z]{2})?$/.test(card.dataset.lang || "")) params.set("lang", card.dataset.lang);
  card.setAttribute("aria-busy", "true");
  try {
    const res = await fetch(`${SEASON_API}?${params}`);
    const data = res.ok ? await res.json() : null;
    if (!data?.ok || typeof data.html !== "string") return;
    block.innerHTML = data.html;
    _select(card, chip);
  } catch (err) {
    console.debug("[trankil-show] season load failed", err);
  } finally {
    card.removeAttribute("aria-busy");
  }
};

document.addEventListener("click", (event) => {
  const chip = event.target instanceof Element ? event.target.closest(`${CARD} [data-season]`) : null;
  if (!chip || chip.classList.contains("tk-on")) return;
  _load(chip.closest(CARD), chip);
});
