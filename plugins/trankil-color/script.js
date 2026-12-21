const CARD = '.tk-w[data-tk="color"]';
const RESET_MS = 1600;

const _timers = new WeakMap();

async function _copy(button) {
  const value = button.dataset.copy;
  if (!value || !navigator.clipboard) return;
  try {
    await navigator.clipboard.writeText(value);
  } catch (err) {
    console.debug("[trankil-color] copy failed", err);
    return;
  }
  button.dataset.label ??= button.textContent;
  button.textContent = button.dataset.done || button.dataset.label;
  clearTimeout(_timers.get(button));
  _timers.set(button, setTimeout(() => (button.textContent = button.dataset.label), RESET_MS));
}

document.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest(`${CARD} [data-copy]`) : null;
  if (button) _copy(button);
});
