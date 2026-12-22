const CARD = '.tk-w[data-tk="units"]';
const KELVIN_OFFSET = 273.15;

const _lang = (card) => card?.dataset.locale || document.documentElement.lang || undefined;

const _catalogue = (card) => {
  if (!card._tkUnits) {
    try {
      card._tkUnits = JSON.parse(card.dataset.units || "{}");
    } catch {
      card._tkUnits = {};
    }
  }
  return card._tkUnits;
};

const _parse = (raw) => {
  let s = String(raw || "").replace(/[\s'\u00a0\u202f]/g, "").replace("−", "-");
  const dot = s.lastIndexOf(".");
  const comma = s.lastIndexOf(",");
  if (dot !== -1 && comma !== -1) {
    const dec = dot > comma ? "." : ",";
    s = s.split(dec === "." ? "," : ".").join("").replace(dec, ".");
  } else if (comma !== -1) {
    s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  }
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

const _format = (n, locale) => {
  const abs = Math.abs(n);
  const opts =
    abs === 0
      ? {}
      : abs >= 1e15 || abs < 1e-6
        ? { notation: "scientific", maximumSignificantDigits: 6 }
        : abs >= 1
          ? { maximumFractionDigits: 4, maximumSignificantDigits: 6, roundingPriority: "morePrecision" }
          : { maximumSignificantDigits: 6 };
  return new Intl.NumberFormat(locale, opts).format(n);
};

const _isExact = (n) =>
  Number(n).toPrecision(14).replace(/e.*$/, "").replace(/^-?0?\.?0*/, "").replace(/\./, "").replace(/0+$/, "").length <= 11;

const _formatFactor = (n, locale) =>
  new Intl.NumberFormat(locale, _isExact(n) ? { maximumSignificantDigits: 12 } : { maximumSignificantDigits: 6 }).format(n);

const _row = (cat, id) => cat?.units?.find((u) => u[0] === id) || null;

const _note = (card, cat, from, to) => {
  const locale = _lang(card);
  if (cat.formulas) return (cat.formulas[`${from[0]}>${to[0]}`] || "").replace("{k}", _format(KELVIN_OFFSET, locale));
  const factor = from[4] / to[4];
  const tpl = _isExact(factor) ? card.dataset.tplExact : card.dataset.tplApprox;
  return String(tpl || "").replace("{one}", from[2]).replace("{factor}", _formatFactor(factor, locale)).replace("{sym}", to[3]);
};

const _update = (card) => {
  const cat = _catalogue(card)[card.dataset.cat];
  const fromSel = card.querySelector(".tk-unit-from");
  const toSel = card.querySelector(".tk-unit-to");
  const input = card.querySelector(".tk-unit-in");
  const out = card.querySelector(".tk-unit-out");
  const note = card.querySelector(".tk-unit-note");
  const from = _row(cat, fromSel?.value);
  const to = _row(cat, toSel?.value);
  if (!from || !to || !input || !out) return;
  const value = _parse(input.value);
  out.textContent = value === null ? "—" : _format((value * from[4] + from[5] - to[5]) / to[4], _lang(card));
  if (note) note.textContent = _note(card, cat, from, to);
};

const _fill = (select, cat, selected) => {
  select.replaceChildren(
    ...cat.units.map(([id, label]) => {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = label;
      option.selected = id === selected;
      return option;
    }),
  );
};

const _switch = (card, chip) => {
  const name = chip.dataset.cat;
  const cat = _catalogue(card)[name];
  if (!cat) return;
  card.dataset.cat = name;
  for (const c of card.querySelectorAll("[data-cat].tk-chip")) {
    const on = c === chip;
    c.classList.toggle("tk-on", on);
    c.setAttribute("aria-pressed", on ? "true" : "false");
  }
  _fill(card.querySelector(".tk-unit-from"), cat, cat.def[0]);
  _fill(card.querySelector(".tk-unit-to"), cat, cat.def[1]);
  _update(card);
};

const _swap = (card) => {
  const fromSel = card.querySelector(".tk-unit-from");
  const toSel = card.querySelector(".tk-unit-to");
  if (!fromSel || !toSel) return;
  const from = fromSel.value;
  fromSel.value = toSel.value;
  toSel.value = from;
  _update(card);
};

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const chip = event.target.closest(`${CARD} .tk-chip[data-cat]`);
  if (chip) {
    if (!chip.classList.contains("tk-on")) _switch(chip.closest(CARD), chip);
    return;
  }
  const swap = event.target.closest(`${CARD} .tk-unit-eq`);
  if (swap) _swap(swap.closest(CARD));
});

document.addEventListener("input", (event) => {
  const input = event.target instanceof Element ? event.target.closest(`${CARD} .tk-unit-in`) : null;
  if (input) _update(input.closest(CARD));
});

document.addEventListener("change", (event) => {
  const select = event.target instanceof Element ? event.target.closest(`${CARD} .tk-unit-sel select`) : null;
  if (select) _update(select.closest(CARD));
});
