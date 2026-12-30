import { SLOT_POSITIONS, localize, makeT, queryLocale, tKey, widget } from "./_kit/kit.js";
import { queryLang } from "./lib/lang.js";
import { clip as _clip, contextRows } from "./lib/rows.js";
import { accountsOn, allowedOptions, asksAccount, canSee } from "./lib/access.js";
import { LIMITS, cardRoute, forgetTools, routes as chatRoutes, setProxySigner, setRouteFetch, setSearchTypes } from "./lib/routes.js";
import { CONTEXT_TTL_MS, newSecret, seal } from "./lib/seal.js";
import { applySettings, config, isConfigured, settingsSchemaFor } from "./lib/settings.js";
import { forgetWhere, whereIs } from "./lib/where.js";
import { DEFAULT_OFF, SECTION_OF, availableGroups, groupLabels } from "./lib/groups.js";

const NS = "trankil-ai-slot";
const KIND = "ai";
const MAX_QUERY = 500;
const LANGS = Object.freeze(["en", "fr"]);

export const CLIENT_KEYS = Object.freeze({
  failed: null,
  expired: null,
  denied: null,
  busy: null,
  limit: null,
  working: null,
  stoppedEmpty: null,
  copy: null,
  copied: null,
  retry: null,
  send: null,
  stop: null,
  source: { n: "{n}", site: "{site}" },
  sourceFound: { n: "{n}", site: "{site}" },
  result: { n: "{n}" },
  pill: null,
  pillOn: null,
  pillOff: null,
  wide: null,
  narrow: null,
  "tag.server": null,
  "tag.request": null,
  "tag.tmdb": null,
  requested: null,
  requestFailed: null,
  requestTitled: { title: "{title}" },
  sec: { s: "{s}" },
  "run.working": { n: "{n}" },
  "run.used.one": { n: "{n}", s: "{s}" },
  "run.used.other": { n: "{n}", s: "{s}" },
  "run.page": { s: "{s}" },
  "run.stopped": { n: "{n}" },
  "run.failed": { n: "{n}" },
  "step.stopped": null,
  "step.failed": null,
  "step.page.run": null,
  "step.page.done": null,
  "step.write.run": null,
  "step.write.done": null,
  "step.web.run": null,
  "step.web.done": null,
  "step.read.run.one": { n: "{n}" },
  "step.read.run.other": { n: "{n}" },
  "step.read.done.one": { n: "{n}" },
  "step.read.done.other": { n: "{n}" },
  "step.tool.run": { name: "{name}" },
  "n.results.one": { n: "{n}" },
  "n.results.other": { n: "{n}" },
  "n.queries.one": { n: "{n}" },
  "n.queries.other": { n: "{n}" },
  "n.links.one": { n: "{n}" },
  "n.links.other": { n: "{n}" },
  "n.sources.one": { n: "{n}" },
  "n.sources.other": { n: "{n}" },
  "page.used.one": { n: "{n}" },
  "page.used.other": { n: "{n}" },
  "web.engines": { list: "{list}" },
  "web.fresh.one": { hosts: "{hosts}", n: "{n}" },
  "web.fresh.other": { hosts: "{hosts}", n: "{n}" },
  "read.new": { n: "{n}" },
  "read.failed": null,
  "tools.button": null,
  "tools.on.one": { n: "{n}" },
  "tools.on.other": { n: "{n}" },
  "tools.sub.one": { n: "{n}", total: "{total}" },
  "tools.sub.other": { n: "{n}", total: "{total}" },
  "tools.done": null,
  "tools.find": null,
  "tools.findHint": null,
  "tools.none": null,
  "tools.count.one": { n: "{n}", total: "{total}" },
  "tools.count.other": { n: "{n}", total: "{total}" },
  "tools.allOn": null,
  "tools.allOff": null,
  "tools.page": null,
  "tools.pageDesc.one": { n: "{n}" },
  "tools.pageDesc.other": { n: "{n}" },
  "tools.always": null,
  "section.search": null,
  "section.server": null,
  "section.media": null,
  "section.live": null,
  "section.places": null,
  "section.everyday": null,
  "section.code": null,
  "section.more": null,
  "tool.web.name": null,
  "tool.web.desc": null,
  "tool.read.name": null,
  "tool.read.desc": null,
  "tool.wiki.name": null,
  "tool.wiki.desc": null,
  "tool.forums.name": null,
  "tool.forums.desc": null,
  "tool.seedy.name": null,
  "tool.seedy.desc": null,
  "tool.seerr.name": null,
  "tool.seerr.desc": null,
  "tool.feeds.name": null,
  "tool.feeds.desc": null,
  "tool.translate.name": null,
  "tool.translate.desc": null,
  "tool.speed.name": null,
  "tool.speed.desc": null,
  "tool.tmdb.name": null,
  "tool.tmdb.desc": null,
  "tool.watch.name": null,
  "tool.watch.desc": null,
  "tool.music.name": null,
  "tool.music.desc": null,
  "tool.books.name": null,
  "tool.books.desc": null,
  "tool.games.name": null,
  "tool.games.desc": null,
  "tool.anime.name": null,
  "tool.anime.desc": null,
  "tool.weather.name": null,
  "tool.weather.desc": null,
  "tool.sports.name": null,
  "tool.sports.desc": null,
  "tool.esports.name": null,
  "tool.esports.desc": null,
  "tool.trains.name": null,
  "tool.trains.desc": null,
  "tool.flights.name": null,
  "tool.flights.desc": null,
  "tool.parcels.name": null,
  "tool.parcels.desc": null,
  "tool.markets.name": null,
  "tool.markets.desc": null,
  "tool.holidays.name": null,
  "tool.holidays.desc": null,
  "tool.maps.name": null,
  "tool.maps.desc": null,
  "tool.prices.name": null,
  "tool.prices.desc": null,
  "tool.recipes.name": null,
  "tool.recipes.desc": null,
  "tool.nutrition.name": null,
  "tool.nutrition.desc": null,
  "tool.calc.name": null,
  "tool.calc.desc": null,
  "tool.convert.name": null,
  "tool.convert.desc": null,
  "tool.clock.name": null,
  "tool.clock.desc": null,
  "tool.dict.name": null,
  "tool.dict.desc": null,
  "tool.random.name": null,
  "tool.random.desc": null,
  "tool.charts.name": null,
  "tool.charts.desc": null,
  "tool.code.name": null,
  "tool.code.desc": null,
  "tool.gh.name": null,
  "tool.gh.desc": null,
});

const LOGO = `<svg class="tk-ai-logo" width="26" height="26" viewBox="0 0 64 64" aria-hidden="true"><path class="tk-ai-sun" d="M13 32a19 19 0 0 1 38 0z"/><path class="tk-ai-line" d="M6 36h52"/><path class="tk-ai-mist" d="M16 44h32M24 51h16"/></svg>`;
const ICON_WIDE = `<svg class="tk-ai-i-wide" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>`;
const ICON_NARROW = `<svg class="tk-ai-i-narrow" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/></svg>`;
const ICON_CLOSE = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>`;
const ICON_SEND = `<svg class="tk-ai-i-send" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>`;
const ICON_STOP = `<svg class="tk-ai-i-stop" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2.5" fill="currentColor"/></svg>`;

export { contextRows };

const _raw = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const value = typeof slot?.t === "function" ? slot.t(full, vars ?? undefined, locale) : full;
  return typeof value === "string" ? value : full;
};

const _stringMap = (slot, locale) =>
  Object.fromEntries(Object.entries(CLIENT_KEYS).map(([key, vars]) => [key, _raw(slot, `client.${key}`, vars, locale)]));

const _strings = (slot, locale) => JSON.stringify(_stringMap(slot, locale));

const _base = (locale) => String(locale || "").split("-")[0].toLowerCase();

const _otherLanguages = (slot, locale, page) =>
  Object.fromEntries(
    LANGS.filter((lang) => lang !== _base(locale)).map((lang) => {
      const other = queryLocale(lang, page);
      return [lang, { locale: other, strings: _stringMap(slot, other) }];
    }),
  );

const _render = (slot, { token, where, host, locale, page, tools, labels = {} }) => {
  const tr = makeT(slot, NS);
  const { model } = config();
  const subtitle = tr(`here.${where}`, { model, host }, locale);
  const body = `<div class="tk-ai-head">
  ${LOGO}
  <div class="tk-ai-title"><h2 class="tk-h">${tKey(NS, "title")}</h2><p class="tk-m" title="${subtitle}">${subtitle}</p></div>
  <button type="button" class="tk-ib tk-ai-btn tk-ai-wide-btn" data-act="wide" aria-pressed="false" aria-label="${tKey(NS, "wide")}" title="${tKey(NS, "wide")}">${ICON_WIDE}${ICON_NARROW}</button>
  <button type="button" class="tk-ib tk-ai-btn" data-act="close" aria-label="${tKey(NS, "close")}" title="${tKey(NS, "close")}">${ICON_CLOSE}</button>
</div>
<div class="tk-ai-list" role="log" aria-live="polite" aria-label="${tKey(NS, "conversation")}"></div>
<div class="tk-ai-foot">
  <div class="tk-wrap tk-ai-suggest" hidden></div>
  <div class="tk-ai-ask">
    <label class="tk-ai-field"><span class="tk-sr">${tKey(NS, "followUp")}</span><textarea class="tk-ai-input" rows="1" maxlength="${LIMITS.question}" autocomplete="off" enterkeyhint="send" placeholder="${tKey(NS, "placeholder")}"></textarea></label>
    <button type="button" class="tk-ai-send" data-act="send" aria-label="${tKey(NS, "send")}">${ICON_SEND}${ICON_STOP}</button>
  </div>
</div>`;
  const html = widget({
    kind: KIND,
    label: tKey(NS, "label"),
    data: {
      ctx: token,
      locale,
      where,
      tools: JSON.stringify(tools),
      "tools-off": JSON.stringify(DEFAULT_OFF.filter((group) => tools.includes(group))),
      "tool-sections": JSON.stringify(Object.fromEntries(tools.map((group) => [group, SECTION_OF[group] || "more"]))),
      "tool-labels": JSON.stringify(labels),
      strings: _strings(slot, locale),
      langs: JSON.stringify(_otherLanguages(slot, locale, page)),
    },
    body,
  });
  return html.replace(/^<section /, "<section hidden ");
};

const _card = async (slot, { token, locale, page, authenticated }) => {
  const { where, host } = await whereIs(config().baseUrl);
  const tools = availableGroups(authenticated);
  const labels = groupLabels(authenticated);
  return localize(slot, _render(slot, { token, where, host, locale, page, tools, labels }), locale);
};

const _gate = (token, page) => widget({ kind: KIND, data: { gate: true, ctx: token, page: page || "" } }).replace(/^<section /, "<section hidden ");

export const slot = {
  name: "Trankil · AI mode",
  description: "AI mode: a chat in the right column that answers questions about the current results with your own model.",
  position: SLOT_POSITIONS.ABOVE_SIDEBAR,
  slotPositions: [SLOT_POSITIONS.ABOVE_SIDEBAR, SLOT_POSITIONS.BELOW_SIDEBAR],
  waitForResults: true,

  get settingsSchema() {
    return settingsSchemaFor(accountsOn());
  },

  getFieldOptions(key, values) {
    return key === "allowed" ? allowedOptions(values?.allowed) : { options: [] };
  },

  configure(settings) {
    applySettings(settings);
    forgetWhere();
    forgetTools();
    if (isConfigured()) whereIs(config().baseUrl).catch(() => {});
  },

  init(ctx) {
    newSecret();
    setRouteFetch(ctx?.fetch);
    setSearchTypes(ctx?.searchTypes);
    setProxySigner(ctx?.signProxyUrl);
  },

  trigger(query) {
    return isConfigured() && String(query ?? "").trim().length > 0;
  },

  async execute(query, context) {
    try {
      const q = _clip(query, MAX_QUERY);
      const allowed = canSee(context?.authenticated);
      if (!isConfigured() || !q || context?.nojs || (!allowed && !asksAccount())) return { html: "" };
      const rows = contextRows(context?.results, config().maxResults);
      if (!rows.length) return { html: "" };
      const lang = queryLang(q);
      const locale = queryLocale(lang, context?.locale);
      const token = seal({ v: 1, q, l: lang, p: locale, exp: Date.now() + CONTEXT_TTL_MS, r: rows });
      if (!allowed) return { html: _gate(token, context?.locale) };
      return { html: await _card(this, { token, locale, page: context?.locale, authenticated: context?.authenticated === true }) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export const routes = [...chatRoutes, cardRoute((card) => _card(slot, card))];

export default { slot, routes };
