# Trankil

A calm theme and a set of answer widgets for [degoog](https://github.com/degoog-org/degoog), the self-hosted search aggregator.

- **Theme:** sand and sage by day, night blue after dark, with a sun/moon toggle on every page. Bricolage Grotesque for headings, Figtree for text, a low sun for a logo.
- **Widgets:** type "12 € in yen", "weather tomorrow" or "movies with charlie cox" and the answer shows up as a card above the links, or in the right column for people and places. Every card names its source and links out. Where you run your own service (Seedy, LibreTranslate…), the widget asks it first.

## Install

In degoog, open **Settings → Store → Repositories**, add `https://github.com/Arkmind/trankil`, then install the theme and whichever widgets you want. Each widget is its own plugin, with its own settings and its own on/off switch. Widgets that need an API key or a server address stay hidden until you set one.

Widgets also work with other degoog themes: they fall back to the active theme's colours.

### Coming from the earlier Trankil

This repository replaces the first Trankil (a theme and seven plugins), which current degoog versions no longer support. Its theme keeps its place (`themes/trankil`); its plugins have successors under new names: Calculator → **Trankil · Calculator**, Currency → **Trankil · Currency**, Dictionary → **Trankil · Define**, Stopwatch → **Trankil · Timer**, TMDB → **Trankil · Movie**, **Show** and **Filmography**, Wikipedia → **Trankil · Knowledge panel**. Lyrics has no successor yet. Uninstall the old plugins, then install the new ones.

## What's inside

`package.json` lists everything the store offers. The design the theme and widgets come from is in `design/` (open a board through a local web server: `cd design && python3 -I -m http.server`).

| Folder | What it is |
| --- | --- |
| `themes/trankil` | the theme |
| `shortcuts/trankil-focus-search` | press "/" to jump to the search box (the theme shows the hint) |
| `transports/trankil-warm-tab` | a transport that keeps one Chrome tab per site warm and fetches from inside it, instead of FlareSolverr or CloakBrowser opening a page each time ([setup and its Google caveat](transports/trankil-warm-tab/README.md)) |
| `plugins/trankil-*` | one widget per folder, 50 in all |
| `shared/kit` | the card styles and helpers every widget shares (copied into each plugin) |

### Widgets

Each line is an example query. Widgets marked 🔑 stay hidden until their key or server address is set in the plugin's settings.

- **Tools:** `sqrt(2)*pi` calculator · `5 miles in km` units · `12 € in yen` currency · `define serene` define · `translate tranquille` translate 🔑 (your LibreTranslate) · `time in tokyo` clock · `timer 25 min` timer · `days until new year` countdown · `#5b8a72` color · `flip a coin` random · `password generator` password · `qr trankil.home` qr · `plot sin(x)/x` plot · `metronome` metronome
- **Live:** `weather in lyon` weather · `air quality` air-quality · `sunset today` sun (with no place typed and none set, they use the server's own location) · `holidays france 2027` holidays · `my ip` my-ip · `arsenal score` score 🔑 · `cac 40` markets (Yahoo Finance, no key) · `self-hosting news` news (your RSS feeds) · `trains lyon part-dieu` trains 🔑 · `af 7644` flight 🔑 · `6A12345678901` parcel 🔑
- **Esports:** `vitality score` · `karmine corp vs g2 killfeed` · `esports today` · `my teams` · `team vitality` · `zywoo cs2` · `iem katowice bracket` · `vct masters groups` · `où regarder les worlds` · `cs2 map pool` esports 🔑 (CS2, Valorant, Rocket League, League of Legends and Dota 2 from PandaScore's free plan: live and finished matches, today's matches, teams, players, brackets, group standings and where to watch. Live LoL games add the gold lead, objectives and an approximate killfeed from lolesports.com's own feed; a free Steam key adds an approximate Dota 2 killfeed, a free GRID or Riot Open Access key adds CS2 or Valorant round by round. Followed teams and the spoiler-free mode stay in the visitor's browser. The map pool card is off by default, see its setting)
- **AI mode:** an **AI mode** switch next to the results count opens a chat in the right column that answers questions about the current results with your own model and cites them by number: ai 🔑 (any OpenAI-compatible server: Ollama, llama.cpp, vLLM, LM Studio, LiteLLM…; only the query, the page's results and the conversation are sent; signed-in visitors only unless you open it up). Every step the model takes shows above its answer. Besides web search through your instance and opening a result's page, the model can use the widgets you have installed and switched on: each widget offers its own tools (the weather, trains, TMDB, your Seedy library and Seerr requests, maps, routes and where to buy things, the calculator, currency, dictionary, Stack Overflow…), with its own keys and settings, and the **Tools** menu lists only those, grouped as in the design, for each visitor to turn on or off. Films and series it recommends show as cards with an **On your server** or **Request** tag (posters come from Trankil · Movie). Its **Position** setting puts the chat above the other right-column panels (the default) or below them, where it pins to the top of the screen once you scroll past them; the knowledge panel, GitHub and npm cards offer the same choice. An expand button docks the chat over the right side of the page. A search URL can open it directly: add `ai=full` to dock it (`/search?q=…&ai=full`, handy as a browser search engine), `ai=on` for the right column or `ai=off` to keep it closed. The parameter applies to that page only; the visitor's saved choice changes when they use the AI mode controls themselves. While the chat is open, the other side panels (a knowledge panel, for example) move under the results, so the chat stays pinned and only its own thread scrolls. Each conversation (answers, steps, sources, cards and suggestions) is kept in the visitor's browser for up to two hours, so reloading the page or searching the same thing again shows it without asking the model again.
- **Media:** `stardust movie` movie 🔑 · `daredevil born again` show 🔑 · `movies with charlie cox` filmography 🔑 (one TMDB key, entered in each of the three) · `daft punk discography` artist · `the hobbit book` book · `frieren anime` anime · `hollow knight silksong` game
- **Knowledge:** `pont du gard` knowledge panel · `what is a metasearch engine` answer · `helium` element · `pain perdu recipe` recipe · `calories in an apple` nutrition (bundled USDA table, no key; a free key adds the rest of FoodData Central) · `calmboard 75 price` prices · `best self hosted search engine` discussions
- **Developers:** `degoog github` github · `npm zod` npm · `js remove duplicates array` stackoverflow · `array.prototype.at` mdn · `cron 0 9 * * 1-5` cron
- **Seedy:** `stardust`, `continue watching`, `!sd charlie cox`, `my watchlist`, `seedy status`… seedy 🔑 (your Jellyfin server; paste a Jellyfin API key or a Seedy personal API key, from Seedy > Settings > API keys; with a Jellyfin API key, add a personal key too for reading progress and requests through Seedy; signed-in visitors only unless you open it up), plus seedy-sidebar for people
- **Maps:** the Maps tab is a full-screen map app, all inside the tab: `bakeries near lyon part-dieu`, `itinéraire de gare part-dieu à place bellecour`. Each place has a page with photos (Wikimedia Commons, Panoramax street-level pictures), hours, contact, facts, the Wikipedia extract and reviews (Mangrove, open and CC BY 4.0; visitors can write one, signed in their browser). Directions by car, bike and on foot (OSRM on the FOSSGIS server) and by public transport (Transitous, for open-source non-commercial use), drawn on the map with steps; right-click or long-press for "what's here?"; saved places and share links. Smooth zoom (animated, continuous on trackpads and touch screens), small category markers with icons, and for a search like `restaurant` or `boulangerie` the other matching places in view appear as you move (Overpass API, falling back to the place search when it is busy); with no place named, the search looks where your map was, or around your server. Every service is called from your server with its usage policy enforced, and each can be switched off or pointed to your own server in the settings. On the All tab, `carte de lyon`, `boulangerie à lyon` or `itinéraire paris lyon` shows a small live map with Open in Maps: map-card (needs maps, which holds the settings)

## Keys and servers

Everything is set in degoog under **Settings → Plugins → (the plugin) → Configure**. Keys stay on your server; visitors never see them.

**Needed for the card to show at all**

| Plugin | What to enter | Where to get it |
| --- | --- | --- |
| movie, show, filmography | TMDB API key (the same key in each of the three) | free, themoviedb.org/settings/api |
| seedy (and seedy-sidebar) | Jellyfin server URL + a Jellyfin API key or a Seedy personal key | Jellyfin dashboard → API keys, or Seedy → Settings → API keys |
| translate | URL of your LibreTranslate (+ its key if it asks for one) | self-hosted |
| news | one or more RSS/Atom feed URLs | any site's feed |
| trains | SNCF API key (a Navitia token) | free, numerique.sncf.com/startup/api |
| parcel | La Poste key (X-Okapi-Key) | free, developer.laposte.fr |
| flight | AeroDataBox key | RapidAPI free plan |
| score | TheSportsDB Premium key | paid; without it the card stays hidden |
| esports | PandaScore API key | free plan, app.pandascore.co (1,000 requests an hour) |
| ai | URL of an OpenAI-compatible chat server (Ollama: `http://host:11434/v1`, llama.cpp, vLLM, LM Studio, LiteLLM…) + the model name (+ its key if it asks for one) | self-hosted, or any hosted OpenAI-compatible API |

**Optional, for higher limits or more answers:** github (a token with no permissions: 5,000 requests an hour instead of 60), stackoverflow (a stackapps.com key: 10,000 a day instead of 300 shared), nutrition (a FoodData Central key for foods the bundled table lacks), weather, air-quality and sun (a default place instead of the server's location), esports (a Steam Web API key for the Dota 2 killfeed, a GRID Open Access key for CS2 rounds, a Riot Games Open Access key for Valorant rounds; free for non-commercial use).

**Maps** needs no key. In its settings, set **Contact for the User-Agent** to your instance URL or an email: the Nominatim, FOSSGIS and Transitous policies ask for one. For a busy instance, point place search, tiles, directions, public transport and Overpass to your own servers (or providers that allow it), and turn public transport off for commercial use.

## Develop

Needs [Bun](https://bun.sh). There are no dependencies to install.

```bash
bun test                 # every test, no network
bun run check            # kit + manifest + tests
bun run new-widget <name> --position above-results --title "Title" --description "What it shows"
bun run kit              # after editing shared/kit
bun run manifest         # after adding a plugin or changing a store.json
```

Rules for widget code, the kit API and how design classes map to it are in [AGENTS.md](AGENTS.md).

## Fonts

Bricolage Grotesque, Figtree and JetBrains Mono ship with the theme as latin woff2 files, under the SIL Open Font License 1.1. Copyrights are in `themes/trankil/fonts/README.md`.

## License

Trankil is free software, under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only): you may use, change and share it, and if you run a changed version for others, for example as a public degoog instance, you must offer them its source. Copyright © 2026 Arkmind.

Some bundled files keep their own licence, noted next to them: the fonts (SIL Open Font License 1.1, `themes/trankil/fonts/README.md`), the EFF word list (`plugins/trankil-password/lib/eff-large-wordlist.LICENSE`), the colour names (`plugins/trankil-color/lib/color-name-list.LICENSE`) the USDA food data (`plugins/trankil-nutrition/lib/FOODS.md`) and the Dota 2 hero names (`plugins/trankil-esports/lib/live/data/dota-heroes.LICENSE`, MIT, from OpenDota's dotaconstants). The esports map pools, when that setting is on, are read from Liquipedia at runtime (CC BY-SA 3.0, credited and linked on the card).
