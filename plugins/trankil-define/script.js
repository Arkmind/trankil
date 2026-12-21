const CARD = '.tk-w[data-tk="define"]';

const _speak = (button) => {
  const synth = window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance !== "function") return;
  const utterance = new SpeechSynthesisUtterance(button.dataset.say || "");
  if (button.dataset.lang) utterance.lang = button.dataset.lang;
  utterance.rate = 0.9;
  const done = () => button.setAttribute("aria-pressed", "false");
  utterance.onend = done;
  utterance.onerror = done;
  synth.cancel();
  button.setAttribute("aria-pressed", "true");
  synth.speak(utterance);
};

document.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest(`${CARD} [data-say]`) : null;
  if (button) _speak(button);
});
