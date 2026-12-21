const SERIES_API = `/api/plugin/${__PLUGIN_ID__}/series`;
const CARD = '.tk-w[data-tk="markets"]';

const _select = (card, chip) => {
  for (const c of card.querySelectorAll("[data-range]")) {
    const on = c === chip;
    c.classList.toggle("tk-on", on);
    c.setAttribute("aria-pressed", on ? "true" : "false");
  }
};

const _load = async (card, chip) => {
  const params = new URLSearchParams({ id: card.dataset.id, range: chip.dataset.range });
  card.setAttribute("aria-busy", "true");
  try {
    const res = await fetch(`${SERIES_API}?${params}`, { cache: "no-store" });
    const data = res.ok ? await res.json() : null;
    if (!data?.ok) return;
    _select(card, chip);
    const chart = card.querySelector(".tk-mk-chart");
    chart?.setAttribute("data-dir", data.dir === "down" ? "down" : "up");
    chart?.querySelector(".tk-mk-line")?.setAttribute("d", data.line);
    chart?.querySelector(".tk-mk-base")?.setAttribute("d", data.base);
  } catch (err) {
    console.debug("[trankil-markets] range load failed", err);
  } finally {
    card.removeAttribute("aria-busy");
  }
};

document.addEventListener("click", (event) => {
  const chip = event.target instanceof Element ? event.target.closest(`${CARD} [data-range]`) : null;
  if (!chip || chip.classList.contains("tk-on")) return;
  const card = chip.closest(CARD);
  if (card?.dataset.id) _load(card, chip);
});
