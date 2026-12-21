const CARD = '.tk-w[data-tk="artist"]';

document.addEventListener(
  "error",
  (event) => {
    const img = event.target;
    if (img instanceof HTMLImageElement && img.closest(CARD)) img.remove();
  },
  true,
);
