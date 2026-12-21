import { SLOT_POSITIONS, esc, link, makeT, safeLocale, tKey, widget } from "./_kit/kit.js";

const NS = "trankil-seedy-sidebar-slot";
const KIND = "seedy-panel";
const BRIDGE_KEY = Symbol.for("trankil.seedy.bridge");
const BRIDGE_VERSION = 1;
const ALSO_MAX = 3;
const TICKS_PER_SECOND = 1e7;
const PLAY_ICON = '<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z" fill="currentColor"/></svg>';

export const bridge = () => {
  const api = globalThis[BRIDGE_KEY];
  return api && api.version === BRIDGE_VERSION ? api : null;
};

const _clock = (total) => {
  const s = Math.max(0, Math.floor(total));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

const _span = (tr, total, locale) => {
  const minutes = Math.max(1, Math.floor(total / 60));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return tr("time.m", { m }, locale);
  return m ? tr("time.hm", { h, m }, locale) : tr("time.h", { h }, locale);
};

const _plural = (tr, key, count, locale) => {
  const rule = new Intl.PluralRules(safeLocale(locale)).select(Number(count)) === "one" ? "one" : "other";
  return tr(`${key}.${rule}`, { count }, locale);
};

const _go = (api, path, label, cls) => {
  const href = api.link(path);
  return href ? link(href, label, cls) : "";
};

const _sub = (tr, api, item, locale) => {
  const state = api.progress(item);
  const code =
    item.Type === "Episode" && item.ParentIndexNumber != null && item.IndexNumber != null
      ? tr("episodeCode", { s: item.ParentIndexNumber, e: item.IndexNumber }, locale)
      : "";
  if (state) {
    const paused = `${tr("pausedAt", { time: _clock(state.position) }, locale)} · ${tr("left", { time: _span(tr, state.left, locale) }, locale)}`;
    return { text: code ? `${code} · ${paused}` : paused, state };
  }
  const parts = [item.ProductionYear ? esc(item.ProductionYear) : ""];
  if (item.Type === "Series" && item.ChildCount) parts.push(_plural(tr, "seasons", item.ChildCount, locale));
  else if (item.RunTimeTicks) parts.push(_span(tr, Number(item.RunTimeTicks) / TICKS_PER_SECOND, locale));
  return { text: parts.filter(Boolean).join(" · "), state: null };
};

const _also = (tr, others, locale) => {
  const names = others
    .slice(0, ALSO_MAX)
    .map((i) => (i.Type === "Series" && i.ChildCount ? `${esc(i.Name)} · ${_plural(tr, "seasons", i.ChildCount, locale)}` : esc(i.Name)));
  if (others.length > ALSO_MAX) names.push(tr("more", { count: others.length - ALSO_MAX }, locale));
  const joined = new Intl.ListFormat(safeLocale(locale), { style: "long", type: "conjunction" }).format(names);
  return `<p class="tk-p">${tr("also", { list: "__LIST__" }, locale).replace("__LIST__", joined)}</p>`;
};

export const renderPanel = (tr, api, data, locale) => {
  const { featured, owner, others } = data;
  const name = featured.Type === "Episode" ? featured.SeriesName || owner.Name : featured.Name;
  const art = api.wideArt(featured.Type === "Episode" ? owner : featured) || api.wideArt(featured) || api.primaryArt(featured);
  const src = art ? api.imageUrl(art, 240) : "";
  const sub = _sub(tr, api, featured, locale);
  const pct = sub.state ? Math.round(sub.state.fraction * 100) : 0;
  const bar = sub.state
    ? `<div class="tk-bar tk-sdp-gap" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width: ${pct}%"></span></div>`
    : "";
  const thumb = `<div class="tk-th tk-sdp-thumb">${src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">` : `<span>${esc(name)}</span>`}</div>`;
  const play = _go(api, `/play/${featured.Id}`, `${PLAY_ICON}${sub.state ? tKey(NS, "resume") : tKey(NS, "play")}`, "tk-btn tk-sdp-grow");
  const open = _go(api, `/details/${owner.Id}`, tKey(NS, "openInSeedy"), "tk-chip tk-sdp-open");
  const host = esc(api.host());
  const body = `<h2 class="tk-lab">${tKey(NS, "heading")}</h2>
<div class="tk-row tk-sdp-main">${thumb}<div class="tk-sdp-grow"><div class="tk-sdp-name">${esc(name)}</div>${sub.text ? `<div class="tk-m">${sub.text}</div>` : ""}${bar}</div></div>
${play || open ? `<div class="tk-row tk-sdp-actions">${play}${open}</div>` : ""}
${others.length ? _also(tr, others, locale) : ""}`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    body,
    src: `<div class="tk-src"><span>${tKey(NS, "brand")}${host ? ` · ${host}` : ""}</span></div>`,
  });
};

export const slot = {
  name: "Trankil · Seedy · On your server",
  description: "When you search for someone, the titles with them on your Seedy server, with your place in the one you're watching.",
  position: SLOT_POSITIONS.ABOVE_SIDEBAR,
  slotPositions: [SLOT_POSITIONS.ABOVE_SIDEBAR, SLOT_POSITIONS.BELOW_SIDEBAR],

  trigger(query) {
    return Boolean(bridge()?.matchPerson(query));
  },

  async execute(query, context) {
    const api = bridge();
    if (!api?.ready() || !api.canSee(context?.authenticated)) return { html: "" };
    const person = api.matchPerson(query);
    if (!person) return { html: "" };
    try {
      const data = await api.personPanel(context, person);
      if (!data?.featured?.Id) return { html: "" };
      return { html: renderPanel(makeT(this, NS), api, data, safeLocale(context?.locale)) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export default { slot };
