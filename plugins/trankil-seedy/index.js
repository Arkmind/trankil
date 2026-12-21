import { SLOT_POSITIONS, fetchJson, localize, makeT, offerAiTools, queryLocale, safeLocale } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { NS } from "./lib/ns.js";
import { applySettings, canSee, canWrite, config, hasServer, isConfigured, normalizeId, routeContext, seedyHost, seedyLink, setRuntime, settingsSchema } from "./lib/config.js";
import { forgetKeyCheck, whoIs } from "./lib/keys.js";
import { ensureFresh, refreshLibrary, resetLibrary } from "./lib/library.js";
import { canListRequests, canRequestTitles, forgetSeedy, seedyInfo, seedyKnown, warmSeedy } from "./lib/seedy.js";
import { forgetSeedyData } from "./lib/seedy-api.js";
import { forgetSignIn, quickConnect, say } from "./lib/signin.js";
import { routePerson, routeQuery } from "./lib/match.js";
import { personPanel } from "./lib/person.js";
import { libraryLookup, requestList } from "./lib/assistant.js";
import { forgetSeerr, seerrLang } from "./lib/seerr.js";
import { imageUrl, primaryArt, wideArt } from "./lib/ui.js";
import { progress } from "./lib/format.js";
import { routes } from "./lib/routes.js";
import { renderAlbum } from "./widgets/album.js";
import { renderBook } from "./widgets/book.js";
import { renderContinue } from "./widgets/continue.js";
import { renderLatest } from "./widgets/latest.js";
import { renderNext } from "./widgets/next.js";
import { renderRequest } from "./widgets/request.js";
import { renderRequests } from "./widgets/requests.js";
import { renderSearch } from "./widgets/search.js";
import { renderSimilar } from "./widgets/similar.js";
import { renderStatus } from "./widgets/status.js";
import { renderTitle } from "./widgets/title.js";
import { renderWatchlist } from "./widgets/watchlist.js";
import { renderWrapped } from "./widgets/wrapped.js";

const BRIDGE_KEY = Symbol.for("trankil.seedy.bridge");
const MAX_ARGS = 120;
const USERS_TIMEOUT_MS = 8000;
const READY = {
  request: canRequestTitles,
  requests: canListRequests,
};

const VIEWS = {
  title: renderTitle,
  continue: renderContinue,
  next: renderNext,
  request: renderRequest,
  requests: renderRequests,
  album: renderAlbum,
  book: renderBook,
  similar: renderSimilar,
  watchlist: renderWatchlist,
  latest: renderLatest,
  status: renderStatus,
  wrapped: renderWrapped,
};

export { routeQuery, refreshLibrary };

const _lazy = (load) => {
  let value = null;
  return () => (value ||= load());
};

const _ready = (view, session) => !READY[view] || READY[view](session);

const _configured = async (context) => {
  if (isConfigured() || !hasServer()) return isConfigured();
  await warmSeedy({ fetch: context?.fetch || config().fetch });
  return isConfigured();
};

const _scope = (self, context, lang = "") => {
  const locale = queryLocale(lang, context?.locale);
  const ctx = { fetch: context?.fetch || config().fetch };
  return {
    ctx,
    seedy: _lazy(() => seedyInfo(ctx).catch(() => seedyKnown())),
    context,
    tr: makeT(self, NS),
    locale,
    lang: seerrLang(locale),
    auth: canWrite(context?.authenticated),
    now: new Date(),
  };
};

const _init = (ctx) => {
  setRuntime({ fetch: ctx?.fetch, apiBase: ctx?.apiBase || (ctx?.pluginId ? `/api/plugin/${ctx.pluginId}` : undefined) });
};

const _access = (values) => {
  const base = String(values?.serverUrl || "").trim().replace(/\/+$/, "");
  const key = String(values?.apiKey || "").trim();
  const doFetch = config().fetch;
  return /^https?:\/\//i.test(base) && key && typeof doFetch === "function" ? { base, key, doFetch } : null;
};

const _personal = (t, who, values) => {
  const chosen = normalizeId(values?.userId);
  const name = who.name || who.owner;
  return {
    options: [{ value: who.owner, label: name }],
    value: who.owner,
    notice: say(t, chosen && chosen !== who.owner ? "keyOtherUser" : "keyUser", { name }),
  };
};

const _users = async (t, values) => {
  const access = _access(values);
  if (!access) return { options: [] };
  const who = await whoIs(access.doFetch, access.base, access.key).catch(() => null);
  if (who?.kind === "personal") return _personal(t, who, values);
  const users = await fetchJson({ fetch: access.doFetch }, `${access.base}/Users`, {
    headers: { Authorization: `MediaBrowser Token="${access.key}"`, "X-Emby-Token": access.key },
    signal: AbortSignal.timeout(USERS_TIMEOUT_MS),
  });
  const options = (Array.isArray(users) ? users : [])
    .filter((u) => u?.Id && u?.Name)
    .map((u) => ({ value: String(u.Id).replace(/-/g, "").toLowerCase(), label: String(u.Name) }));
  return { options };
};

const _signIn = async (t, values) => {
  const chosen = normalizeId(values?.userId);
  const access = _access(values);
  const who = access ? await whoIs(access.doFetch, access.base, access.key).catch(() => null) : null;
  if (who?.kind === "personal") return { options: [], notice: say(t, "notNeeded") };
  return quickConnect(config().fetch, { ...values, userId: chosen }, t);
};

export const slot = {
  name: "Trankil · Seedy",
  description: "Your Seedy (Jellyfin) server in your searches: what you're watching, what's next, your requests through Seerr.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  get settingsSchema() {
    return settingsSchema();
  },

  init(ctx) {
    _init(ctx);
    offerAiTools(slot, { tools: toolsFor(slot) });
  },

  configure(settings) {
    if (applySettings(settings)) {
      resetLibrary();
      forgetSignIn();
      refreshLibrary(routeContext(), { force: true }).catch(() => {});
    }
    forgetKeyCheck();
    forgetSeedy();
    forgetSeedyData();
    forgetSeerr();
    warmSeedy(routeContext()).then(() => ensureFresh());
  },

  async getFieldOptions(key, values) {
    const t = typeof this.t === "function" ? this.t.bind(this) : null;
    if (key === "userId") return _users(t, values);
    if (key === "seedyToken") return _signIn(t, values);
    return { options: [] };
  },

  trigger(query) {
    if (!isConfigured()) {
      if (hasServer()) warmSeedy(routeContext());
      return false;
    }
    ensureFresh();
    warmSeedy(routeContext());
    const match = routeQuery(query);
    return Boolean(match) && _ready(match.view, seedyKnown().session);
  },

  async execute(query, context) {
    if (!canSee(context?.authenticated) || !(await _configured(context))) return { html: "" };
    const match = routeQuery(query);
    const render = match && VIEWS[match.view];
    if (!render) return { html: "" };
    try {
      const scope = { ..._scope(this, context, match.lang), match };
      if (READY[match.view] && !_ready(match.view, (await scope.seedy()).session)) return { html: "" };
      return { html: localize(this, (await render(scope)) || "", scope.locale) };
    } catch (err) {
      console.debug(`[${NS}] ${match.view} failed: ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export const command = {
  name: "Seedy",
  description: "Search only your Seedy library, and request what isn't there.",
  trigger: "sd",
  aliases: ["seedy"],
  isClientExposed: false,

  init(ctx) {
    _init(ctx);
  },

  async isConfigured() {
    return hasServer();
  },

  async execute(args, context) {
    const term = String(args || "").trim().slice(0, MAX_ARGS);
    const tr = makeT(this, NS);
    const locale = safeLocale(context?.locale);
    const text = (key, vars) => (typeof this.t === "function" ? String(this.t(`${NS}.${key}`, vars, locale)) : key);
    const note = (key) => ({ title: text("command.name"), html: `<p class="tk-m">${tr(key, {}, locale)}</p>` });
    if (!(await _configured(context))) return note("command.notConfigured");
    if (!canSee(context?.authenticated)) return note("command.private");
    if (!term) return note("command.usage");
    try {
      const html = await renderSearch({ ..._scope(this, { ...context, fetch: context?.fetch || config().fetch }), term });
      return { title: text("command.title", { term }), html };
    } catch (err) {
      console.debug(`[${NS}] search failed: ${err?.message || err}`);
      return note("command.failed");
    }
  },
};

globalThis[BRIDGE_KEY] = Object.freeze({
  version: 1,
  ready: () => isConfigured(),
  canSee,
  matchPerson: (query) => {
    if (!isConfigured()) {
      if (hasServer()) warmSeedy(routeContext());
      return null;
    }
    ensureFresh();
    return routePerson(query);
  },
  personPanel: (context, person) => personPanel({ fetch: context?.fetch || config().fetch }, person),
  lookup: (context, query) => libraryLookup({ fetch: context?.fetch || config().fetch }, query),
  canRequest: () => canRequestTitles(),
  requests: (context, options) => requestList({ fetch: context?.fetch || config().fetch }, options),
  requestPath: () => `${config().apiBase}/request`,
  imageUrl,
  wideArt,
  primaryArt,
  progress,
  link: seedyLink,
  host: seedyHost,
});

export { routes };
