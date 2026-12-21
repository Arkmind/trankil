const API = `/api/plugin/${__PLUGIN_ID__}`;
const CARD = '.tk-w[data-tk^="seedy-"]';
const TARGETS = ["[data-sd-request]", "[data-sd-quality]", "[data-sd-fav]", "[data-sd-share]"].map((s) => `${CARD} ${s}`).join(", ");

const _post = async (path, body) => {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return res.ok && data?.ok ? data : null;
};

async function _request(button) {
  if (button.disabled) return;
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  const data = await _post("/request", {
    mediaType: button.dataset.mediaType,
    tmdbId: Number(button.dataset.tmdbId),
    is4k: button.dataset.is4k === "true",
  }).catch((err) => {
    console.debug("[trankil-seedy] request failed", err);
    return null;
  });
  button.removeAttribute("aria-busy");
  if (!data) {
    button.disabled = false;
    if (button.dataset.fail) button.textContent = button.dataset.fail;
    return;
  }
  button.textContent = button.dataset.done || button.textContent;
  button.classList.remove("tk-on");
  button.classList.add("tk-sd-muted");
  const card = button.closest(CARD);
  for (const chip of card?.querySelectorAll("[data-sd-quality]") || []) chip.disabled = true;
}

function _quality(chip) {
  const card = chip.closest(CARD);
  if (!card) return;
  for (const c of card.querySelectorAll("[data-sd-quality]")) {
    const on = c === chip;
    c.classList.toggle("tk-on", on);
    c.setAttribute("aria-pressed", on ? "true" : "false");
  }
  const button = card.querySelector(".tk-btn[data-sd-request]");
  if (button) button.dataset.is4k = chip.dataset.sdQuality === "true" ? "true" : "false";
}

async function _favorite(button) {
  if (button.disabled) return;
  const wanted = button.getAttribute("aria-pressed") !== "true";
  button.disabled = true;
  const data = await _post("/favorite", { id: button.dataset.id, on: wanted }).catch((err) => {
    console.debug("[trankil-seedy] favorite failed", err);
    return null;
  });
  button.disabled = false;
  if (!data) return;
  button.classList.toggle("tk-on", data.on);
  button.setAttribute("aria-pressed", data.on ? "true" : "false");
  const label = data.on ? button.dataset.labelOn : button.dataset.labelOff;
  if (label) button.setAttribute("aria-label", label);
}

async function _share(button) {
  const text = button.dataset.text || "";
  try {
    if (navigator.share) await navigator.share({ text });
    else await navigator.clipboard?.writeText(text);
  } catch (err) {
    console.debug("[trankil-seedy] share cancelled", err);
  }
}

document.addEventListener("click", (event) => {
  const el = event.target instanceof Element ? event.target.closest(TARGETS) : null;
  if (!el) return;
  if (el.hasAttribute("data-sd-request")) _request(el);
  else if (el.hasAttribute("data-sd-quality")) _quality(el);
  else if (el.hasAttribute("data-sd-fav")) _favorite(el);
  else if (el.hasAttribute("data-sd-share")) _share(el);
});
