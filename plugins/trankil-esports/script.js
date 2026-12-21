const API = `/api/plugin/${__PLUGIN_ID__}`;
const CARD = '.tk-w[data-tk="esports"]';
const SPOIL_KEY = "trankil.esports.spoilers";
const FOLLOW_KEY = "trankil.esports.follows";
const MAX_FOLLOWS = 12;
const REFRESH_MS = 30000;
const ROOT = document.documentElement;
const FORMATS = {
  t: { hour: "2-digit", minute: "2-digit" },
  dt: { weekday: "short", hour: "2-digit", minute: "2-digit" },
  dmt: { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" },
  d: { weekday: "long", day: "numeric", month: "short" },
};

const _read = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const _write = (key, value) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch (err) {
    console.debug("[trankil-esports] storage unavailable", err);
  }
};

const _spoilers = () => _read(SPOIL_KEY) === "hide";

const _follows = () => {
  try {
    const list = JSON.parse(_read(FOLLOW_KEY) || "[]");
    return Array.isArray(list) ? list.filter((id) => Number.isInteger(id) && id > 0).slice(0, MAX_FOLLOWS) : [];
  } catch {
    return [];
  }
};

function _saveFollows(list) {
  _write(FOLLOW_KEY, list.length ? JSON.stringify(list.slice(0, MAX_FOLLOWS)) : null);
}

function _applySpoilers() {
  if (_spoilers()) ROOT.setAttribute("data-tk-es-spoil", "");
  else ROOT.removeAttribute("data-tk-es-spoil");
  for (const btn of document.querySelectorAll(`${CARD} [data-es-spoil]`)) {
    const on = _spoilers();
    btn.classList.toggle("tk-on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.textContent = on ? btn.dataset.on || "" : btn.dataset.off || "";
  }
}

_applySpoilers();

const _locale = (card) => card?.dataset.locale || ROOT.lang || undefined;

const _sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

function _times(card) {
  for (const el of card.querySelectorAll("time.tk-es-t[datetime]")) {
    if (el.dataset.local) continue;
    el.dataset.local = "1";
    const at = new Date(el.getAttribute("datetime"));
    if (Number.isNaN(at.getTime())) continue;
    const now = new Date();
    let kind = el.dataset.f || "auto";
    if (kind === "auto") kind = _sameDay(at, now) ? "t" : Math.abs(at - now) < 6 * 864e5 ? "dt" : "dmt";
    if (kind === "t" && !_sameDay(at, now) && el.closest('[data-view="today"]') === null) kind = "dt";
    try {
      el.textContent = new Intl.DateTimeFormat(_locale(card), FORMATS[kind] || FORMATS.dt).format(at);
      el.title = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch (err) {
      console.debug("[trankil-esports] time format failed", err);
    }
  }
}

function _press(group, chip) {
  for (const c of group.querySelectorAll(".tk-chip")) {
    const on = c === chip;
    c.classList.toggle("tk-on", on);
    c.setAttribute("aria-pressed", on ? "true" : "false");
  }
}

function _filterGames(card, game) {
  for (const row of card.querySelectorAll(".tk-es-trow[data-game]")) row.hidden = game !== "all" && row.dataset.game !== game;
}

function _filterKills(card, team) {
  for (const row of card.querySelectorAll(".tk-es-kf")) row.hidden = team !== "all" && row.dataset.team !== team;
  const chip = card.querySelector(`[data-es-team="${team}"]`);
  const group = chip?.closest(".tk-es-kfilter");
  if (group) _press(group, chip);
}

function _followButtons(root) {
  const list = _follows();
  for (const btn of root.querySelectorAll("[data-es-follow]")) {
    const on = list.includes(Number(btn.dataset.esFollow));
    btn.classList.toggle("tk-on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.textContent = on ? btn.dataset.on || "" : btn.dataset.off || "";
  }
}

async function _fillFollows(card) {
  const list = card.querySelector(".tk-es-follows");
  const empty = card.querySelector(".tk-es-fempty");
  const error = card.querySelector(".tk-es-ferr");
  const next = card.querySelector(".tk-es-next");
  if (!list) return;
  const ids = _follows();
  error.hidden = true;
  if (!ids.length) {
    list.replaceChildren();
    empty.hidden = false;
    next.hidden = true;
    return;
  }
  empty.hidden = true;
  const params = new URLSearchParams({ ids: ids.join(","), locale: card.dataset.locale || "en-US" });
  if (card.dataset.lang) params.set("lang", card.dataset.lang);
  try {
    const res = await fetch(`${API}/teams?${params}`, { cache: "no-store" });
    const data = res.ok ? await res.json() : null;
    if (!data?.ok) throw new Error(`teams ${res.status}`);
    list.innerHTML = data.html;
    empty.hidden = data.count > 0;
    const text = next.querySelector(".tk-es-nextt");
    if (data.next && text) {
      text.innerHTML = data.next;
      next.hidden = false;
    } else {
      next.hidden = true;
    }
    _times(card);
  } catch (err) {
    console.debug("[trankil-esports] follows failed", err);
    list.replaceChildren();
    error.hidden = false;
  }
}

function _refreshFollowCards() {
  for (const card of document.querySelectorAll(`${CARD}[data-view="follow"]`)) _fillFollows(card);
}

const _pending = new Map();
let _timer = null;

const _liveCards = () => [...document.querySelectorAll(`${CARD}[data-live="1"][data-id]`)];

async function _refresh(card) {
  if (_pending.has(card)) return;
  const ctrl = new AbortController();
  _pending.set(card, ctrl);
  const params = new URLSearchParams({ id: card.dataset.id, view: card.dataset.view || "match", locale: card.dataset.locale || "en-US" });
  if (card.dataset.lang) params.set("lang", card.dataset.lang);
  if (card.dataset.mode) params.set("mode", card.dataset.mode);
  try {
    const res = await fetch(`${API}/card?${params}`, { cache: "no-store", signal: ctrl.signal });
    const data = res.ok ? await res.json() : null;
    if (!data?.ok || !data.html || !card.isConnected) return;
    const tpl = document.createElement("template");
    tpl.innerHTML = data.html.trim();
    const fresh = tpl.content.firstElementChild;
    if (!fresh?.matches(CARD)) return;
    if (card.dataset.shown) fresh.dataset.shown = card.dataset.shown;
    const team = card.querySelector('.tk-es-kfilter [aria-pressed="true"]')?.dataset.esTeam;
    card.replaceWith(fresh);
    if (team && team !== "all") _filterKills(fresh, team);
  } catch (err) {
    if (err?.name !== "AbortError") console.debug("[trankil-esports] refresh failed", err);
  } finally {
    _pending.delete(card);
  }
}

function _tick() {
  for (const [card, ctrl] of _pending) if (!card.isConnected) ctrl.abort();
  const cards = _liveCards();
  if (!cards.length) {
    clearInterval(_timer);
    _timer = null;
    return;
  }
  if (document.hidden) return;
  for (const card of cards) _refresh(card);
}

function _watchLive() {
  if (!_timer && _liveCards().length) _timer = setInterval(_tick, REFRESH_MS);
}

function _arrive(card) {
  _times(card);
  _followButtons(card);
  if (card.dataset.view === "follow" && !card.dataset.filled) {
    card.dataset.filled = "1";
    _applySpoilers();
    _fillFollows(card);
  }
  if (card.dataset.view === "today" && card.dataset.game) _filterGames(card, card.dataset.game);
}

function _scan(root) {
  if (root.matches?.(CARD)) _arrive(root);
  for (const card of root.querySelectorAll?.(CARD) ?? []) _arrive(card);
}

new MutationObserver((records) => {
  let added = false;
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (node.nodeType !== 1) continue;
      _scan(node);
      added = true;
    }
  }
  if (added) _watchLive();
}).observe(ROOT, { childList: true, subtree: true });

_scan(document);
_watchLive();

document.addEventListener("click", (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const card = target?.closest(CARD);
  if (!card) return;

  const reveal = target.closest("[data-es-reveal]");
  if (reveal) {
    card.dataset.shown = "1";
    return;
  }

  const spoil = target.closest("[data-es-spoil]");
  if (spoil) {
    _write(SPOIL_KEY, _spoilers() ? null : "hide");
    _applySpoilers();
    return;
  }

  const game = target.closest("[data-es-game]");
  if (game) {
    _press(game.closest(".tk-es-gfilter"), game);
    _filterGames(card, game.dataset.esGame);
    return;
  }

  const team = target.closest("[data-es-team]");
  if (team) {
    _filterKills(card, team.dataset.esTeam);
    return;
  }

  const follow = target.closest("[data-es-follow]");
  if (follow) {
    const id = Number(follow.dataset.esFollow);
    const list = _follows();
    const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id].slice(-MAX_FOLLOWS);
    _saveFollows(next);
    _followButtons(document);
    _refreshFollowCards();
    return;
  }

  const unfollow = target.closest("[data-es-unfollow]");
  if (unfollow) {
    const id = Number(unfollow.dataset.esUnfollow);
    _saveFollows(_follows().filter((x) => x !== id));
    unfollow.closest(".tk-es-frow")?.remove();
    _followButtons(document);
    if (!_follows().length) _fillFollows(card);
    return;
  }

  const edit = target.closest("[data-es-edit]");
  if (edit) {
    const on = !card.hasAttribute("data-editing");
    card.toggleAttribute("data-editing", on);
    edit.textContent = on ? edit.dataset.on || "" : edit.dataset.off || "";
  }
});

window.addEventListener("storage", (event) => {
  if (event.key === SPOIL_KEY) _applySpoilers();
  if (event.key === FOLLOW_KEY) {
    _followButtons(document);
    _refreshFollowCards();
  }
});
