const INPUT_IDS = ["results-search-input", "search-input"];

export default {
  name: "Focus search",
  description: "Press / to jump to the search box from anywhere on the page.",
  defaultBinding: { key: "/" },
  run({ document }) {
    const input = INPUT_IDS.map((id) => document.getElementById(id)).find(Boolean);
    if (!input) return;
    input.focus();
    input.select?.();
  },
};
