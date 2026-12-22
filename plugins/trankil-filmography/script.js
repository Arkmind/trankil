const CARD = '.tk-w[data-tk="filmography"]';
const FILTERS = new Set(["all", "movie", "tv"]);

const _lang = (card) => {
  const lang = /^[a-z]{2}(?:-[A-Z]{2})?$/.test(card.dataset.lang || "") ? card.dataset.lang : document.documentElement.lang;
  return lang || undefined;
};

const _count = (card, filter, visible) => {
  const el = card.querySelector(".tk-fm-count");
  if (!el) return;
  const total = Number(el.getAttribute(`data-total-${filter}`));
  const shown = Number.isInteger(total) && total > 0 ? total : visible;
  const rule = new Intl.PluralRules(_lang(card)).select(shown) === "one" ? "one" : "other";
  const tpl = el.dataset[rule];
  if (tpl) el.textContent = tpl.replace("{count}", new Intl.NumberFormat(_lang(card)).format(shown));
};

const _apply = (card, chip) => {
  const filter = chip.dataset.filter;
  if (!FILTERS.has(filter)) return;
  for (const c of card.querySelectorAll("[data-filter]")) {
    const on = c === chip;
    c.classList.toggle("tk-on", on);
    c.setAttribute("aria-pressed", on ? "true" : "false");
  }
  let shown = 0;
  for (const credit of card.querySelectorAll(".tk-fm-credit")) {
    const visible = filter === "all" || credit.dataset.kind === filter;
    credit.hidden = !visible;
    if (visible) shown += 1;
  }
  card.dataset.filter = filter;
  card.querySelector(".tk-fm-row")?.scrollTo({ left: 0 });
  _count(card, filter, shown);
};

document.addEventListener("click", (event) => {
  const chip = event.target instanceof Element ? event.target.closest(`${CARD} .tk-fm-filters [data-filter]`) : null;
  if (!chip || chip.classList.contains("tk-on")) return;
  _apply(chip.closest(CARD), chip);
});
