# Trankil · Warm tab

A degoog transport for engines whose sites make you prove you are a browser. It gets Google's results page in about as long as Google takes to answer, 0.3 to 0.7 s, instead of the seconds FlareSolverr or CloakBrowser spend. Read "Google's `/goto` links" below before pointing the Google engine at it: for Google web results today, degoog's official **Google CSE** engine is the faster choice.

## Why the other transports are slow

Google answers a plain HTTP client with a JavaScript wall (`/httpservice/retry/enablejs`): a botguard program has to run and set a short-lived `SG_SS` cookie before the results come. FlareSolverr and CloakBrowser get past it by opening a page for every request and waiting for the network to go quiet: a fresh render, the bot check, every script and image on the results page, several seconds each time. FlareSolverr's "reuse solved sessions" then replays the cookies with a plain HTTP client, and Google spots that client by its TLS and HTTP/2 fingerprint and sends the IP to its `/sorry/` CAPTCHA.

This transport keeps the browser in the loop and drops everything else. It opens one tab per site, lets the bot check run there once, then sends each request as a `fetch()` from inside that tab: Chrome's own TLS, HTTP/2, client hints and cookies, no navigation, no rendering. Google's results page, with Chrome 158/159 headless:

| | home connection | OVH server |
| --- | --- | --- |
| first search after a restart (tab opens, bot check runs) | about 0.8 s | about 0.9 s |
| every search after that | 0.28 to 0.65 s | 0.43 to 0.69 s |

The **Warm up at start** setting runs the first search at startup, so visitors don't wait for it.

## Google's `/goto` links

Google's results pages (December 2026) give most results, about 18 of 25, as `/goto?url=<token>` links instead of the address. degoog's Google engine follows each one, and Google answers them with a page that asks to wait up to 30 s before it redirects. Through this transport on an OVH server, a whole Google search took 31 s and kept only the 7 results that had a plain address, though those 7 stream in after 0.5 to 1 s. Following about 90 of those links in a minute then got the server's IP Google's `/sorry/` CAPTCHA. FlareSolverr and CloakBrowser meet the same links. There is no way around them: each result's address is encrypted into its token (the `/url?` links on the same page use the same tokens), the page carries it nowhere else apart from recipe results with a Save button, and Google's old mobile results page (`/wml/search`), which had plain links, now answers 403. So for Google web results, use degoog's official **Google CSE** engine for Google web results: Google's Programmable Search endpoint, no browser, direct addresses, 0.19 to 0.29 s from the same OVH server and still answering while google.com showed it the CAPTCHA. It is a stopgap: Google stopped letting new Programmable Search engines search the whole web in January 2026 and ends it for existing ones on 1 January 2027, and the engine's default ID is someone else's.

## On a datacenter server

Google judges the IP before the browser. A flagged IP gets the `/sorry/` CAPTCHA whatever the browser, and this transport then answers 429 and backs off. If you use it for Google from a server, keep the traffic low, or send Chrome out through a home connection or a residential proxy (`--proxy-server=…` in its command line).

## Setup

1. Run a Chrome (or CloakBrowser, or any Chromium) with the DevTools protocol on `127.0.0.1:9222`, in the same network namespace as degoog so that no port is exposed. With docker compose, next to your degoog service:

   ```yaml
   services:
     degoog:
       # your degoog service, unchanged
     chrome:
       build: ./chrome
       network_mode: "service:degoog"
       depends_on: [degoog]
       shm_size: "1gb"
       restart: unless-stopped
   ```

   and `chrome/Dockerfile`:

   ```dockerfile
   FROM debian:bookworm-slim
   RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates wget gnupg fonts-liberation \
     && wget -qO- https://dl.google.com/linux/linux_signing_key.pub | gpg --dearmor -o /usr/share/keyrings/google-chrome.gpg \
     && echo "deb [arch=amd64 signed-by=/usr/share/keyrings/google-chrome.gpg] https://dl.google.com/linux/chrome/deb/ stable main" > /etc/apt/sources.list.d/google-chrome.list \
     && apt-get update && apt-get install -y --no-install-recommends google-chrome-stable \
     && rm -rf /var/lib/apt/lists/* && useradd -m chrome
   USER chrome
   CMD ["google-chrome-stable", "--headless=new", "--no-sandbox", "--disable-dev-shm-usage", \
        "--remote-debugging-port=9222", "--user-data-dir=/home/chrome/profile", \
        "--no-first-run", "--no-default-browser-check", \
        "--disable-blink-features=AutomationControlled", "about:blank"]
   ```

   When degoog's container is recreated, restart this one too (`docker compose up -d chrome`): it borrows degoog's network.

   Already running CloakBrowser? Add `"--remote-debugging-port=9222"` to the `args` of its `launch()` in your `server.js` and give that container `network_mode: "service:degoog"` the same way.

2. In degoog, install **Trankil · Warm tab** from the Trankil repository (**Settings → Store**).
3. **Settings → Transports → Trankil · Warm tab → Configure**: set the endpoint to `http://127.0.0.1:9222`.
4. **Settings → Engines → Google → Configure**: pick **Trankil · Warm tab** as the outgoing transport. Google Images and Google Videos can use it too, and share Google's tab.

## Settings

| Setting | Default | |
| --- | --- | --- |
| Chrome DevTools endpoint | | `http://host:port` (degoog asks `/json/version`) or a `ws://` URL such as browserless's |
| Warm up at start | `https://www.google.com/search?q=weather` | pages opened when degoog starts, one per line |
| Timeout | 12000 ms | longest wait for one request, bot check included |
| Tab lifetime | 30 min | a site's tab is reopened after this long |
| CAPTCHA cooldown | 10 min | after a CAPTCHA, requests to that site fail fast (429) for this long |

## How it behaves

- One browser context per degoog connection, so its cookies live only as long as degoog stays connected, apart from your other Chrome profiles. One tab per site, six at most.
- Chrome closes that context and its tabs by itself when degoog disconnects, even if degoog was killed, so restarts leave nothing behind. When degoog reloads the transport (an install or an update from the store), the replaced copy closes its tabs 20 s later, once its last requests are done. Versions before 0.1.1 left their tabs open at each restart: after updating, restart Chrome once to clear them.
- A tab whose process was killed, for instance by a container's memory limit, is replaced on the next request.
- The first request to a site, or one that comes back with the JS wall, navigates the tab to the requested page and waits until the results are on it. Requests that arrive meanwhile wait for that one navigation, then go through the tab.
- Requests that want the redirect itself (Google's `/goto?` links) are read through the DevTools `Fetch` domain: the tab sees the 302 and its `Location`, and degoog gets them back as a normal redirect response.
- Images, fonts and media are never downloaded in the tabs.
- Google's consent cookie is set in the context, so EU visitors don't land on `consent.google.com`.
- Only `Accept`, `Accept-Language` and `Content-Type` are taken from the engine's headers. The user agent and cookies are the browser's own, which is what lets the requests through. A headless Chrome's `HeadlessChrome` user agent and client hints are rewritten to a normal Chrome's.
- A CAPTCHA (`/sorry/`, `captcha-form`) answers 429 and starts the cooldown instead of retrying, which would keep the IP flagged longer.
- Requests leave from the browser's network, not through degoog's proxies (`usesContextProxy` is off).

## Security

The DevTools port gives full control of that browser to whoever can reach it. Keep it on `127.0.0.1` in degoog's network namespace, as above, or at least on a private network you trust. Never publish it.
