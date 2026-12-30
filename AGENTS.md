# Trankil

Trankil is a degoog store repository: one theme (`themes/trankil`), a set of answer widgets (`plugins/trankil-*`) and a transport (`transports/trankil-warm-tab`). A widget is a degoog **slot plugin**: it matches a query ("12 € in yen", "weather tomorrow") and renders a card above the results, or in the right column for panels about a person, place or thing. One card per answer, always with its source in the footer and a link out.

The design lives in `design/` (a Claude Design export). Each `*.dc.html` board is plain HTML with inline styles plus a `renderVals()` script holding the sample data and the light/dark tokens. To view one: `cd design && python3 -I -m http.server`, then open the board. The numbers in the boards (ratings, prices, scores, timings) are sample data: wire real sources.

The repository is https://github.com/Arkmind/trankil (branch `master`), under AGPL-3.0-only (`LICENSE`). A dependency between widgets goes in the dependent widget's `store.json` as `"dependencies": ["https://github.com/Arkmind/trankil/plugins/<folder>"]`, the form degoog's store reads. Third-party data or assets keep their licence in a file next to them, listed in the README's License section.

Screenshots show the widget alone (the card, with transparent corners) at twice its size, in English and light; the theme's show whole pages, light and dark. The first one is the store's thumbnail, cropped to a square. Use sample data wherever a key, a personal server or an IP address is involved, and no third-party artwork without a free licence.

degoog's own rules apply on top of this file: https://github.com/degoog-org/degoog/blob/main/AGENTS.md. Keep a local checkout of degoog at hand to read its source (never edit it).

## Layout

```
package.json            store manifest: themes are hand-written, plugins are generated (bun run manifest)
themes/trankil/         theme.json, style.css, results.js, templates/, fonts/
shortcuts/              degoog shortcut extensions (trankil-focus-search backs the theme's "/" hint)
transports/             degoog transports, listed by hand in package.json (trankil-warm-tab: searches from inside a warm Chrome tab over CDP)
plugins/trankil-<name>/ one widget per folder (Seedy and Esports are one plugin each for all their cards)
  index.js              entry: exports `slot` (and `routes` if the client needs data)
  script.js             optional client code, loaded on every page as a module
  style.css             starts with the generated kit block, then the widget's own rules
  locales/en.json       complete; other languages fall back to it
  store.json            name, description, version, type, minDegoogVersion for the manifest
  author.json           store metadata, not installed
  screenshots/          1.webp, 2.webp…: the pictures the store and the README show, not installed
  _kit/kit.js           generated copy of shared/kit/kit.js
shared/kit/             the widget kit: kit.js (server helpers) and kit.css (card styles)
scripts/                sync-kit.mjs, manifest.mjs, new-widget.mjs
tests/                  contract.test.js covers every plugin; tests/plugins/<name>.test.js per widget; tests/transports/ with a fake CDP server (tests/fake-cdp.js)
```

## Commands

```
bun test                                      every test
bun test tests/plugins/<name>.test.js         one widget
bun run new-widget <name> --position above-results --title "Title" --description "..."
bun run kit <folder> [<folder>...]            re-vendor the kit into those plugin folders only
bun run kit                                   re-vendor into all of them (not while others are editing)
bun run manifest                              regenerate package.json plugins from store.json files
bun run check                                 kit + manifest + tests, what CI would run
bun run e2e --url <degoog> [<folder>...]      end-to-end cases in a real Chrome against a running degoog
```

## How a widget works in degoog

- degoog copies each plugin folder on its own into `data/plugins/<folder>/` and imports `index.js`. Nothing outside the folder exists at runtime, so shared code is vendored (`_kit/`). Symlinks are refused by the store.
- The canonical ID is `<folder>-slot`, e.g. `trankil-currency-slot`. That string is also the locale namespace, the settings ID and the cache prefix. Do not set `slot.id`, degoog overrides it.
- `slot.trigger(query)` must be fast and synchronous in spirit: a regex or a small parse, no network.
- `slot.execute(query, context)` returns `{ html }`. Return `{ html: "" }` to show nothing, and on any failure: never throw. Do not return `title`, the card carries its own heading.
- degoog gives `execute` 10 s, then drops the card without a log line at the default level. A widget that chains several requests sets `timeoutMs` on the slot (degoog uses the larger of the two) and retries a failed hop once; see trankil-knowledge.
- degoog colours every link in a slot panel (`.degoog-panel--slot-body a`, one class plus a tag). A plugin class that colours an `<a>` needs more than one class, as the kit does for `a.tk-btn`, `a.tk-chip` and `a.tk-ib`.
- `context` gives `fetch` (use it for every outgoing request, so the instance's proxy and transport settings apply), `signProxyUrl`, `useCache`, `locale`, `results` (when `waitForResults: true`), `authenticated`.
- `init(ctx)` runs once with the plugin context: keep `ctx.fetch` for routes, create caches with `ctx.useCache("ext:<folder>:<what>", ttlMs)`.
- `settingsSchema` + `configure(settings)` for options. Secrets get `type: "password", secret: true`. Never use the reserved keys `disabled`, `outgoingTransport`, `searchTypeOverride`, `slotPosition`, `slotSearchTypes`, `priority`, `score`, `theme`, `shortcuts`. `configure` only runs when the schema is not empty.
- `routes` (exported next to `slot`) serve `/api/plugin/<folder>/<path>`, matched on the exact path (parameters go in the query string). Handlers get `(req, { authenticated })` from degoog 1.3.0 on (older versions pass only `req`: read it as `auth?.authenticated` so it fails closed); they do not get a fetch, use the one kept from `init`. A route can set `auth: true` (degoog answers 401 to signed-out visitors) and `rateLimit: true` (degoog's per-client limit). Validate every parameter against an allowlist.
- Position is fixed per plugin; `slotPositions: [...]` lets the admin choose among several.

## Privacy and the content policy

degoog can run with `blockClientLeaks`: `img-src 'self' data: blob:` and `connect-src 'self'`. So, always:

- Images from anywhere else go through `proxyImage(context, url)` (it uses `signProxyUrl`). No hotlinking, no CSS `url()` to remote hosts, no remote fonts.
- degoog's image proxy refuses files whose `Content-Type` isn't an image (S3 storage often says `binary/octet-stream`) and follows redirects without checking private hosts. When a source does that, serve it through the plugin's own route like trankil-maps' `/photo`: only URLs the server handed out itself (by id), each redirect hop re-checked, the type taken from the file's first bytes, a size cap, `nosniff`.
- A plugin route's handler gets the browser's own request: `req.signal` aborts when the visitor goes away (an image removed from the page, a cancelled fetch). Pass it on, as trankil-maps' `/tile` does, so queued work for a visitor who left is dropped instead of downloaded.
- Client code (`script.js`) only talks to the instance: `/api/plugin/${__PLUGIN_ID__}/...`. API keys stay on the server.
- No iframes or embeds of third-party players. Link out instead.
- No query logs, no per-visitor storage on the server.
- degoog's `fetch` does not refuse private addresses. A server-side fetch of a URL that came from the results or the visitor must check the scheme, port and host and refuse hosts that resolve to private addresses, redirects included: copy `fetchHtml` from `trankil-recipe/lib/jsonld.js`. URLs the admin typed into settings (a Jellyfin server, a LibreTranslate) may be on the LAN.

## The kit

`shared/kit/kit.js` (import from `./_kit/kit.js`):

| export | use |
| --- | --- |
| `SLOT_POSITIONS` | position constants |
| `esc(v)` | escape every value that goes into HTML, attributes included |
| `safeUrl(v)` | `http(s)` URLs only, `""` otherwise; `link(href, label)` uses it |
| `tKey(NS, key)` | `{{ t:NS.key }}` placeholder, resolved by degoog after `execute` returns. Static text only |
| `fold(text)`, `queryLocale(lang, locale)`, `localize(this, html, locale)` | Matching without accents, and answering in the query's language: see "French" below |
| `makeT(this, NS)` | `tr(key, vars, locale)`: translated text with `{name}` variables, already escaped. Call `makeT(this, NS)` inside `execute` (degoog sets `this.t`). Don't pass its output to `source({ names })` or `widget({ label, data })`, which escape again (French apostrophes come out as `&#39;`): use `tKey` there, or the raw `this.t(...)` text |
| `safeLocale`, `formatNumber` | Intl formatting with a validated locale |
| `fetchJson(context, url)` | `context.fetch` with a timeout, throws on non-2xx |
| `proxyImage(context, url)` | signed same-origin image URL, `""` when it cannot sign |
| `widget({ kind, label, body, src, data })` | the `<section class="tk-w" data-tk="kind">` card |
| `source({ names, action, href, actionData, actionHtml })` | the footer row: sources on the left, one action on the right |
| `chip(label, { on, href, data })`, `link(href, label, cls)` | pills and safe outbound links |
| `sparkline(values, { label })`, `sparkPath(values)` | the trend line used across the sheets |
| `json(body, status)` | JSON `Response` for routes |

Write translation keys as `tKey(NS, "key")` or `tr("key", ...)` with a literal key: `tests/contract.test.js` checks that every such key exists in `en.json`.

`shared/kit/kit.css` mirrors the classes the design boards share. Map them like this when porting:

| design | kit |
| --- | --- |
| `.w` | `.tk-w` (from `widget()`) |
| `.h` `.big` `.m` `.p` `.lab` `.mono` | `.tk-h` `.tk-big` `.tk-m` `.tk-p` `.tk-lab` `.tk-mono` |
| `.src` | `.tk-src` (from `source()`) |
| `.chip`, `.chip.on` | `.tk-chip`, `.tk-chip.tk-on` |
| `.row` `.wrap` `.tag` `.btn` `.ib` `.fld` | `.tk-row` `.tk-wrap` `.tk-tag` `.tk-btn` `.tk-ib` `.tk-fld` |
| `.code` `.t` `.av` `.bar` | `.tk-code` `.tk-t` `.tk-av` `.tk-bar` |
| `.po` `.th` `.tile` | `.tk-po` `.tk-th` `.tk-tile` (put an `<img>` inside for real artwork) |
| raised box `padding:10px 12px;border-radius:14px;background:var(--raised)` | `.tk-panel` (`.tk-panel.tk-on` for the accent one) |
| `.q` / `.it` ("When you type …") | documentation only, not part of the widget |

Design tokens become kit variables: `--card` → `--tk-card`, `--raised` → `--tk-raised`, `--ink` → `--tk-ink`, `--ink2` → `--tk-ink2`, `--mut` → `--tk-mut`, `--line` → `--tk-line`, `--acc` → `--tk-acc`, `--accInk` → `--tk-acc-ink`, `--accSoft` → `--tk-acc-soft`, `--accLine` → `--tk-acc-line`, `--onAcc` → `--tk-on-acc`, `--mist` → `--tk-mist`, `--warm` → `--tk-warm`, `--warmInk` → `--tk-warm-ink`, `--warmSoft` → `--tk-warm-soft`, `--code` → `--tk-code`, `--codeInk` → `--tk-code-ink`. Fonts: `--tk-font-display` (Bricolage Grotesque), `--tk-font-text` (Figtree), `--tk-font-mono` (JetBrains Mono). Sheet-specific colours (weather `--sun`, `--rain`, map colours, poster colours) belong in the widget's own `style.css`, scoped under `.tk-w[data-tk="<kind>"]`, with a light value and a `:root[data-theme="dark"] .tk-w[data-tk="<kind>"]` override plus the matching `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) ... }` block.

Widgets must look right under any degoog theme: the kit falls back to degoog's own variables when Trankil is not the active theme. Never edit `plugins/*/_kit/` or the generated block at the top of a `style.css`: change `shared/kit/` and run `bun run kit`.

## French (and the query's language)

Every widget must work in French as well as English: the owner searches in French on a browser that sends English, so degoog's `context.locale` is often `en-US` for a French query.

- **Match** with the kit's `fold(text)` (lower case, no accents, straight apostrophes, single spaces), so "Couché de soleil", "coucher du soleil" and "a quelle heure se couche le soleil" all reach the same pattern. Cover questions ("à quelle heure…", "c'est quand…", "combien…", "quel temps fait-il à…"), articles and "à/au/en/pour", decimal commas and the usual misspellings. Guard the negatives in tests.
- **Answer in the query's language.** When the widget recognised French (or English) wording, it answers in that language: `const locale = queryLocale(lang, context?.locale)` (the page's locale when `lang` is empty), use it for formatting and `this.t(key, vars, locale)`, and return `{ html: localize(this, html, locale) }` so the card's `{{ t:key }}` labels resolve in that locale instead of the page's. Queries in no particular language ("cac 40", "#ff5733") keep the page's locale. Language-dependent content (dictionary, Wikipedia, TMDB, recipes, news) is fetched in the query's language.
- **Test** French triggers (with and without accents), negatives, and one French render on an English page: `slot.t = makeLocaleTranslate({ en, fr })` from tests/helpers.js with `fakeContext({ locale: "en-US" })`.

## Interactive widgets

The slot HTML is injected after the page loads and inline handlers are not allowed. Put behaviour in `script.js`, bind once with event delegation on `document`, and scope every selector to `.tk-w[data-tk="<kind>"]`. Keep state in `data-` attributes. Translated strings the client needs are rendered server-side into `data-` attributes (see `trankil-currency`'s `data-tpl`). `__PLUGIN_ID__` is injected by degoog.

degoog wraps `script.js` in a function, so it cannot use `import` or `export`; to share code with the server, serve the lib file from a route and load it with `import()` (see `trankil-calculator`). Cards are injected after load and degoog fires no event for it: when a card needs to start something on arrival (a clock, a timer), watch for it with a `MutationObserver` scoped to its kind and stop when no card is left (see `trankil-cron`).

## The theme

`themes/trankil` restyles degoog through its `degoog-*` classes and core CSS variables, and overrides six templates (home header, logo, search, footer, results header, result row). Rules learned the hard way:

- Keep every ID and class degoog's app script binds to when overriding a template (`search-input`, `results-search-input`, `ac-dropdown-*`, `search-bar-actions-*`, `btn-search`, `btn-lucky`, `results-search-btn`, `results-search-clear-btn`, `nav-settings-*`, `home-privacy-policy-link`). Hide what the design drops instead of deleting it.
- `index.html` and `search.html` are copies of degoog's own page containers. They exist because degoog translates theme templates with the theme's `locales/` when the theme overrides the page HTML. `index.html` is byte-for-byte; `search.html` adds one last line, `<script src="__THEME_PATH__/results.js"></script>`. Re-copy them from `src/public/themes/degoog-theme/` when degoog changes those files, and keep that line.
- Theme strings live under the `trankil.` prefix in `themes/trankil/locales/*.json`; degoog's own keys (`index-templates.*`) still resolve through the fallback.
- `theme.json`'s `js` field is not loaded by degoog. `search.html` loads `results.js` itself: degoog replaces `__THEME_PATH__` with `/themes/<installed folder>` (the folder is not always `trankil`, the store may install it as `trankil-theme`) and serves theme `.js` files wrapped in a function, so no `import`/`export`. Its `t` parameter is scoped to the folder name, which is not the theme's lexicon namespace (`themes/Trankil`): read strings with `window.t("trankil.…")`, which merges every theme namespace. `results.js` adds sitelinks under a navigational top result (the site's other pages from the first ten results, folded out of the list; never on `site:` searches or past page 1) and moves degoog's related-searches panel from the sidebar into the main column above the pagination, as in the design. It works from degoog's DOM (`#results-list`, `#results-sidebar`, `#pagination`) through a `MutationObserver`, because degoog redraws those on every streamed result. `tests/theme-results.test.js` runs its pure helpers the same way degoog wraps it.
- degoog caches the theme stylesheet in memory under a hash taken at startup: restart the instance after editing `style.css`, a reload is not enough. Theme `.js` files are read on every request.
- The sun/moon toggle is an inline `onclick` (degoog's CSP allows inline handlers, its own templates use them) that sets `data-theme`, `localStorage.theme` and the `theme` key of the `degoog` IndexedDB `settings` store, which is where degoog reads the visitor's preference.
- Token blocks use `html:root` so they win over degoog's `[data-theme]` blocks whatever the load order.
- `templates/result.html` is degoog's result row with two additions: the host above the path (`favicon_host`, `cite_url`) and an agreement pill. degoog's template engine resolves dotted paths, so `{{ sources.length }}` and `{{#if sources.1}}` work; the pill only shows from two engines, which keeps "engines" plural. The same file serves the no-JS page. Re-diff it against `search-templates/result.html` when degoog changes that file.
- Panels degoog builds in the browser (engine stats, image filters, media preview) take their strings from degoog's own namespace, so theme locales can't rename them. Style them, don't try to translate them.
- Fonts are bundled latin woff2 files in `themes/trankil/fonts/` (OFL, see its README). When a font file changes, rename it: degoog serves theme files with long cache lifetimes, and a same-name file stays stale in browsers.
- The "/" hint in the home search bar is backed by `shortcuts/trankil-focus-search`, a degoog shortcut extension listed under `shortcuts` in package.json.

## Tools for AI mode

A widget can offer tools to AI mode (`plugins/trankil-ai`), so the model can use its data source while it answers. AI mode lists only the tools of widgets that are installed and switched on, in the groups of its Tools menu (`design/ResultsAI.dc.html`, `SECTIONS` in `plugins/trankil-ai/lib/groups.js`). `trankil-calculator` is the reference.

- Put the tools in `lib/ai.js`, which exports `toolsFor(slot)` returning the list, and register them in `init(ctx)` with the kit's `offerAiTools(slot, { tools: toolsFor(slot), services })`. degoog calls `init` only for enabled widgets, and the kit follows the widget's on/off switch through `configure`. Tools get no `context`: keep `ctx.fetch` (and `ctx.signProxyUrl`, caches) from `init`.
- A tool is `{ name, group, use, description, parameters, call, run, available, label }`:
  - `name`: snake_case, unique across Trankil. `group`: a Tools-menu group from the catalogue. A widget outside it picks its own group and sets `label: { name, desc }`.
  - `use`: one short line for the system prompt, when to use it. `description` and `parameters`: the function description and JSON schema the model reads, in English.
  - `call(args)`: a short code-like line shown in the step, like `weather("Lyon", days: 2)`.
  - `run(args, ctx)` is async; `ctx` is `{ locale, lang, authenticated, now, results, signal }`, `results` being the page's numbered results `{ n, title, url }`. It returns `{ text, summary, sources }`. `text` is what the model reads: plain English, data first, a few thousand characters at most, and it says plainly when nothing was found. `summary` is one line for the step, in `ctx.locale` (numbers and dates formatted with it, words from the widget's own locales), like "12 °C, light rain in Lyon". `sources` (optional) are pages the model may cite, `[{ title, url, snippet, name }]`: they become numbered results, `name` is the source on the chip. Throw when the source fails: AI mode tells the model the tool failed.
  - `available({ authenticated })` (optional) returns false to hide the tool: no API key set, a signed-out visitor.
- `services` are functions AI mode calls itself, not offered to the model: `tmdb.find` gives the title cards their poster and TMDB id; `accounts.whoami(req)` and `accounts.names()` (from `plugins/trankil-accounts`) say who is asking and which accounts exist.
- degoog has one login, the settings password (`authenticated`), and `execute` never sees the request. So a rule by account is checked in routes, with `accounts.whoami(req)`: for a visitor `execute` can't vouch for, AI mode renders an empty card (`data-gate`) and `script.js` asks `POST /card` for the real one. `plugins/trankil-ai/lib/access.js` holds the rule and refuses when Accounts is off. `/api/extensions` is public: never put account names in a settings schema, use `optionsFrom` and `getFieldOptions` (admin only).
- The privacy rules apply as for `execute`: the guarded fetch for any URL that came from results or the model, timeouts, no logging of arguments.
- Test the tools in the widget's test file with `aiToolsOf(slot)` and `aiContext()` from tests/helpers.js. `tests/contract.test.js` checks every `lib/ai.js`.

## Code style

Same taste as degoog core: no comments, arrow functions for anything that returns a value, `function` only for side effects, `_` prefix for private helpers, `UPPER_SNAKE_CASE` constants, small modules (split a widget into `widgets/*.js` or `lib/*.js` inside its folder when it grows). User-facing text goes through translation keys. Log failures with `console.debug("[<ns>] ...")`, never the query with an identifier attached.

## Tests

Every widget has `tests/plugins/<name>.test.js`: trigger cases (what matches and, as important, what must not), rendering with a fake `fetch` serving recorded fixtures, the failure path returning `""`, and route validation. Tests never touch the network (`globalThis.fetch` throws). Helpers are in `tests/helpers.js`: `loadPlugin`, `fakeContext`, `fakeFetch`, `fakePluginContext`, `callRoute`, `resolveTemplates`.

End to end, `e2e/cases/<folder>.js` lists real queries for each plugin, and `bun run e2e` runs them in headless Chrome against a degoog that has the plugins installed (`--url`, default `http://127.0.0.1:4477`; `--theme dark`, `--mobile --width 390`, `--lang fr-FR`, `--grep <text>`, `--shots all`). A case is `{ q, kind, has, not, none, act, storage, params, allow, timeout }`: `kind` is the card's `data-tk` and must appear, `has`/`not` are strings or regexes checked against its text, `none` names kinds that must not appear, `act(page, { sel, expect })` drives the card (`page.click`, `type`, `key`, `text`, `value`, `waitFor`, `eval`), `storage` seeds localStorage, `allow` silences a known issue; `process.env.E2E_BASE` holds the instance's URL. Every card is also checked for `undefined`, `NaN`, raw `{{ }}` or translation keys, double-escaped entities, remote or broken images, odd links and inline handlers, and every case for page exceptions, console errors and failed plugin requests. The cases expect the settings in `e2e/settings.json` merged into the instance's `data/plugin-settings.json` (TheSportsDB's free key, public news feeds, AI mode pointed at `bun e2e/fake-model.mjs`, a scripted model on port 4497 that streams tool calls and cited answers, sign-up open for Trankil · Accounts), the owner's TMDB key, and `E2E_SETTINGS_PASSWORD` for the signed-in Seedy cases and the ones that manage accounts or change who can use AI mode. Screenshots and `report.json` go to `e2e/out/` (ignored). It uses the network, so it is never part of `bun test`: run it before a deploy and add a case with every fix.

`trankil-currency` is the reference widget: copy its shape.
