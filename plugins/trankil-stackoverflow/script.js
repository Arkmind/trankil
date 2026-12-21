const CARD = '.tk-w[data-tk="stackoverflow"]';
const RESET_MS = 1500;

document.addEventListener("click", async (event) => {
  const button = event.target instanceof Element ? event.target.closest(`${CARD} [data-so-copy]`) : null;
  if (!button) return;
  const code = button.closest(CARD)?.querySelector("pre code");
  if (!code || !navigator.clipboard) return;
  button.dataset.label ??= button.textContent;
  try {
    await navigator.clipboard.writeText(code.textContent.replace(/\n…$/, ""));
    button.textContent = button.dataset.done || button.dataset.label;
    setTimeout(() => {
      button.textContent = button.dataset.label;
    }, RESET_MS);
  } catch (err) {
    console.debug("[trankil-stackoverflow] copy failed", err);
  }
});
