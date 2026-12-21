const CARD = '.tk-w[data-tk="nutrition"]';

const _fmt = (value, kind, lang) => {
  const options = { maximumFractionDigits: kind === "kcal" || value >= 10 ? 0 : 1 };
  try {
    return new Intl.NumberFormat(lang || document.documentElement.lang || undefined, options).format(value);
  } catch {
    return new Intl.NumberFormat(undefined, options).format(value);
  }
};

function _rescale(card, grams) {
  for (const el of card.querySelectorAll("[data-per100]")) {
    const per100 = Number(el.dataset.per100);
    if (Number.isFinite(per100)) el.textContent = _fmt((per100 * grams) / 100, el.dataset.kind, card.dataset.lang);
  }
}

document.addEventListener("change", (event) => {
  const select = event.target instanceof Element ? event.target.closest(`${CARD} select[data-portion]`) : null;
  if (!select) return;
  const grams = Number(select.value);
  const card = select.closest(CARD);
  if (card && Number.isFinite(grams) && grams > 0) _rescale(card, grams);
});
