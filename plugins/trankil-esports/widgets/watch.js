import { esc, link, safeLocale, source, tKey, widget } from "../_kit/kit.js";
import { KIND, NS } from "../lib/ns.js";
import { badge, platform } from "../lib/ui.js";

const MAX_ROWS = 6;

const _rank = (s, pageLang) => (s.lang === pageLang ? 0 : 1) * 10 + (s.official ? 0 : 2) + (s.main ? 0 : 1) + (s.lang === "en" ? 0 : 0.5);

export const collectStreams = (matches) => {
  const byUrl = new Map();
  for (const m of matches) for (const s of m.streams) if (!byUrl.has(s.url)) byUrl.set(s.url, s);
  return [...byUrl.values()];
};

export const renderWatch = (s, { title, game, streams, site = "" }) => {
  const { tr, locale } = s;
  const pageLang = safeLocale(locale).split("-")[0];
  const groups = new Map();
  for (const st of [...streams].sort((a, b) => _rank(a, pageLang) - _rank(b, pageLang))) {
    const kind = st.official && st.main ? "official" : st.official ? "officialStream" : "costream";
    const key = `${st.lang}|${kind}`;
    if (!groups.has(key)) groups.set(key, { lang: st.lang, kind, list: [] });
    groups.get(key).list.push(st);
  }
  const rows = [...groups.values()].slice(0, MAX_ROWS);
  if (!rows.length) return "";
  const html = rows
    .map((g) => {
      const names = [...new Set(g.list.map((x) => platform(x.url)).filter(Boolean))].slice(0, 3).map(esc).join(" · ");
      const tag = g.lang ? `<span class="tk-tag${g.kind === "costream" ? " tk-es-final" : ""}">${esc(g.lang.toUpperCase())}</span>` : "";
      return link(g.list[0].url, `${tag}<span class="tk-es-wl">${tKey(NS, `watchKind.${g.kind}`)}</span><span class="tk-m">${names}</span>`, "tk-panel tk-row tk-es-wrow");
    })
    .join("");
  const body = `<div class="tk-row tk-es-head"><h2 class="tk-h">${tKey(NS, "watchTitle")}</h2>${badge(game)}</div>
<p class="tk-m">${esc(title)}</p>
<div class="tk-es-wlist">${html}</div>`;
  return widget({
    kind: KIND,
    label: tr("watchLabel", { event: title }, locale),
    data: { view: "watch", locale, lang: s.lang || null, game },
    body,
    src: source({ names: ["PandaScore"], actionHtml: site ? link(site, tKey(NS, "officialSite")) : "" }),
  });
};
