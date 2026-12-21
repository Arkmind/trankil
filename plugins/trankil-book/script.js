const CARD = '.tk-w[data-tk="book"]';

document.addEventListener(
  "error",
  (event) => {
    const img = event.target;
    if (img instanceof HTMLImageElement && img.closest(CARD)) img.remove();
  },
  true,
);
