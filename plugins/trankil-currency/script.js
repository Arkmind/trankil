const SERIES_API = `/api/plugin/${__PLUGIN_ID__}/series`;
const CARD = '.tk-w[data-tk="currency"]';

const RATE_DIGITS = 5;

const _decimals = (n) => Math.min(8, Math.max(0, RATE_DIGITS - 1 - Math.floor(Math.log10(Math.abs(n) || 1))));

const _fmt = (n, locale) =>
  new Intl.NumberFormat(locale || document.documentElement.lang || undefined, {
    minimumFractionDigits: _decimals(n),
    maximumFractionDigits: _decimals(n),
  }).format(n);

const _select = (card, chip) => {
  for (const c of card.querySelectorAll("[data-range]")) {
    const on = c === chip;
    c.classList.toggle("tk-on", on);
    c.setAttribute("aria-pressed", on ? "true" : "false");
  }
};

const _load = async (card, chip) => {
  const params = new URLSearchParams({ from: card.dataset.from, to: card.dataset.to, range: chip.dataset.range });
  card.setAttribute("aria-busy", "true");
  try {
    const res = await fetch(`${SERIES_API}?${params}`, { cache: "no-store" });
    const data = res.ok ? await res.json() : null;
    if (!data?.ok) return;
    _select(card, chip);
    card.querySelector(".tk-spark path")?.setAttribute("d", data.d);
    const span = card.querySelector(".tk-cur-span");
    if (span?.dataset.tpl) span.textContent = span.dataset.tpl.replace("{min}", _fmt(data.min, card.dataset.locale)).replace("{max}", _fmt(data.max, card.dataset.locale));
  } catch (err) {
    console.debug("[trankil-currency] range load failed", err);
  } finally {
    card.removeAttribute("aria-busy");
  }
};

document.addEventListener("click", (event) => {
  const chip = event.target instanceof Element ? event.target.closest(`${CARD} [data-range]`) : null;
  if (!chip || chip.classList.contains("tk-on")) return;
  _load(chip.closest(CARD), chip);
});
