import { SLOT_POSITIONS, esc, fetchJson, fold, link, localize, makeT, offerAiTools, queryLocale, safeUrl, widget } from "./_kit/kit.js";
import { toolsFor } from "./lib/ai.js";
import { ipKind, ipVersion, normalizeIp } from "./lib/ip.js";
import { download, ping, upload } from "./lib/speed.js";

const NS = "trankil-my-ip-slot";
const KIND = "my-ip";
const EGRESS_API = "https://ipinfo.io/json";
const EGRESS_SITE = "https://ipinfo.io/";
const EGRESS_TTL_MS = 15 * 60 * 1000;
const MARK = "\u0001";

const IP_QUERIES = new Set([
  "my ip", "my ip address", "my ipv4", "my ipv6", "my public ip", "my public ip address", "my ip adress",
  "what is my ip", "what is my ip address", "what's my ip", "what's my ip address", "whats my ip", "whats my ip address",
  "what is my public ip", "what is my public ip address", "show my ip", "ip address", "public ip", "public ip address",
  "check my ip", "find my ip", "my external ip", "what is my ipv4", "what is my ipv6",
]);

const SPEED_QUERIES = new Set([
  "speed test", "speedtest", "internet speed", "internet speed test", "speed test internet", "connection speed",
  "connection speed test", "bandwidth test", "ping test", "wifi speed test", "check my internet speed",
  "test my internet speed", "my internet speed", "what is my internet speed", "how fast is my internet",
]);

const IP_FR = [
  /^(?:(?:quelle|quel)\s+est\s+|c'est\s+quoi\s+|c\s+quoi\s+|voir\s+|afficher\s+|connaitre\s+|trouver\s+|obtenir\s+|donne(?:-|\s)moi\s+)?(?:mon|ma)\s+(?:adresse?\s+)?ip(?:\s?v[46])?(?:\s+(?:publique|actuelle|externe|internet))?(?:\s+(?:c'est\s+quoi|svp|stp))?$/,
  /^(?:mon\s+)?(?:adresse?\s+)?ip(?:\s?v[46])?\s+(?:publique|externe)$/,
  /^(?:l')?adresse?\s+ip(?:\s?v[46])?$/,
  /^(?:quelle|quel)\s+est\s+l'adresse\s+ip\s+de\s+(?:mon|ma)\s+(?:pc|ordinateur|ordi|box|connexion|machine)$/,
];

const SPEED_FR = [
  /^(?:faire\s+un\s+|lancer\s+un\s+)?tests?\s+(?:de\s+(?:la\s+)?|du\s+|ma\s+|mon\s+)?(?:debit|vitesse|connexion|bande\s+passante|ping)(?:\s+(?:de\s+|d')?(?:la\s+)?(?:internet|connexion|fibre|adsl|wifi|wi-fi|4g|5g|box|ligne))?$/,
  /^tests?\s+(?:fibre|adsl|wifi|wi-fi|4g|5g|internet)(?:\s+(?:debit|vitesse))?$/,
  /^(?:mesurer|tester|verifier|calculer)\s+(?:mon|ma|le|la)\s+(?:debit|connexion|vitesse(?:\s+de\s+connexion)?)(?:\s+internet)?$/,
  /^(?:(?:quel|quelle)\s+est\s+|c'est\s+quoi\s+)?(?:mon|ma|le|la)\s+(?:debit|vitesse\s+(?:de\s+(?:ma\s+)?connexion|internet))(?:\s+internet)?$/,
  /^(?:debit|vitesse)\s+(?:de\s+(?:ma\s+)?|d')?(?:internet|connexion)$/,
];

let _egressOn = true;
let _speedOn = true;
let _librespeed = "";
let _cache = null;

export const parseQuery = (query) => {
  const text = fold(query).replace(/\s*[?!.]+$/, "").trim();
  if (IP_QUERIES.has(text)) return { mode: "ip", lang: "" };
  if (SPEED_QUERIES.has(text)) return { mode: "speed", lang: "" };
  if (IP_FR.some((re) => re.test(text))) return { mode: "ip", lang: "fr" };
  if (SPEED_FR.some((re) => re.test(text))) return { mode: "speed", lang: "fr" };
  return null;
};

const _toggle = (value, fallback) => {
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  return fallback;
};

const _plain = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  return typeof slot?.t === "function" ? slot.t(full, vars, locale) : full;
};

const _available = (parsed) => parsed && (parsed.mode === "ip" || _speedOn || Boolean(_librespeed));

const _egress = async (context) => {
  const hit = await _cache?.get("egress");
  if (hit) return hit;
  const data = await fetchJson(context, EGRESS_API);
  const ip = normalizeIp(data?.ip);
  if (!ip) throw new Error("No egress address");
  const info = {
    ip,
    org: String(data.org || "").replace(/^AS\d+\s+/, "").slice(0, 80),
    city: String(data.city || "").slice(0, 60),
    country: /^[A-Z]{2}$/.test(data.country || "") ? data.country : "",
  };
  await _cache?.set("egress", info);
  return info;
};

const _countryName = (code, locale) => {
  if (!code) return "";
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
};

const _egressLine = (tr, egress, locale) => {
  const where = [egress.org, [egress.city, _countryName(egress.country, locale)].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
  const text = tr(where ? "egressWhere" : "egress", { ip: MARK, where }, locale);
  return `<p class="tk-m tk-ip-egress">${text.replace(MARK, `<b class="tk-mono">${esc(egress.ip)}</b>`)}</p>`;
};

const _tiles = (tr, locale) => {
  const tile = (key, unit, label) =>
    `<div class="tk-panel"><div class="tk-m">${tr(label, {}, locale)}</div><div class="tk-ip-v"><span data-ip-${key}>–</span> <span class="tk-m">${unit}</span></div></div>`;
  const mbps = tr("mbps", {}, locale);
  return `<div class="tk-ip-tiles" aria-live="polite">${tile("down", mbps, "down")}${tile("up", mbps, "up")}${tile("ping", tr("ms", {}, locale), "ping")}</div>`;
};

const _footer = (tr, slot, { egress, auto }, locale) => {
  const names = [_plain(slot, "instance", {}, locale)];
  const left = `${esc(names[0])}${egress ? ` · ${link(EGRESS_SITE, "ipinfo.io")}` : ""}${_librespeed ? ` · ${link(_librespeed, tr("librespeed", {}, locale))}` : ""}`;
  let right = "";
  if (_speedOn) {
    const labels = ["run", "running", "again", "failed"]
      .map((k) => ` data-label-${k}="${esc(_plain(slot, `speed.${k}`, {}, locale))}"`)
      .join("");
    right = `<button type="button" class="tk-src-action" data-tk-speed${auto ? ' data-autorun="1"' : ""}${labels}>${tr("speed.run", {}, locale)}</button>`;
  } else if (_librespeed) {
    right = link(_librespeed, tr("openLibrespeed", {}, locale));
  }
  return `<div class="tk-src"><span>${left}</span>${right}</div>`;
};

const _render = (slot, parsed, clientIp, egress, locale) => {
  const tr = makeT(slot, NS);
  const parts = [];
  if (clientIp) {
    parts.push(`<div>
  <p class="tk-m">${tr("seenAs", {}, locale)}</p>
  <p class="tk-big tk-mono tk-ip-addr">${esc(clientIp)}</p>
  <p class="tk-m">${tr(`kinds.${ipKind(clientIp)}`, { v: ipVersion(clientIp) }, locale)}</p>
</div>`);
  }
  if (egress) parts.push(_egressLine(tr, egress, locale));
  if (_speedOn) parts.push(_tiles(tr, locale), `<p class="tk-m tk-ip-what">${tr("speedWhat", {}, locale)}</p>`);
  if (!parts.length) parts.push(`<p class="tk-m">${tr("useLibrespeed", {}, locale)}</p>`);
  return widget({
    kind: KIND,
    label: tr("label", {}, locale),
    data: { mode: parsed.mode, locale },
    body: parts.join("\n"),
    src: _footer(tr, slot, { egress, auto: parsed.mode === "speed" && _speedOn }, locale),
  });
};

export const slot = {
  name: "Trankil · My IP",
  description: "The address this instance sees you as, where its searches leave from, and a speed test between you and the instance.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  settingsSchema: [
    {
      key: "egress",
      label: "Show where searches leave from",
      type: "toggle",
      default: "true",
      description: "Asks ipinfo.io for this instance's public address (and its network and city), through the instance's outgoing connection. Visitors' addresses are never sent. Cached 15 minutes.",
    },
    {
      key: "speedTest",
      label: "Speed test to this instance",
      type: "toggle",
      default: "true",
      description: "Measures download, upload and ping between the visitor and this instance, from the card. Each run moves up to about 50 MB; the plugin caps parallel runs and bytes per minute, and degoog's rate limit applies when enabled.",
    },
    {
      key: "librespeedUrl",
      label: "LibreSpeed URL",
      type: "url",
      placeholder: "https://speed.example.home",
      description: "Optional: your own LibreSpeed, linked from the card for a full test.",
    },
  ],

  configure(settings) {
    _egressOn = _toggle(settings?.egress, true);
    _speedOn = _toggle(settings?.speedTest, true);
    _librespeed = safeUrl(settings?.librespeedUrl);
  },

  init(ctx) {
    _cache = ctx.useCache?.("ext:trankil-my-ip:egress", EGRESS_TTL_MS) ?? null;
    offerAiTools(slot, {
      tools: toolsFor(slot, { context: { fetch: ctx.fetch }, egressOn: () => _egressOn, egress: _egress, speedOn: () => _speedOn, librespeed: () => _librespeed }),
    });
  },

  trigger(query) {
    return Boolean(_available(parseQuery(query)));
  },

  async execute(query, context) {
    const parsed = parseQuery(query);
    if (!_available(parsed)) return { html: "" };
    const locale = queryLocale(parsed.lang, context?.locale);
    const clientIp = normalizeIp(context?.clientIp);
    let egress = null;
    if (_egressOn) {
      try {
        egress = await _egress(context);
      } catch (err) {
        console.debug(`[${NS}] egress lookup failed: ${err?.message || err}`);
      }
    }
    if (parsed.mode === "ip" && !clientIp && !egress) return { html: "" };
    try {
      return { html: localize(this, _render(this, parsed, clientIp, egress, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export const routes = [
  { method: "get", path: "/ping", handler: () => (_speedOn ? ping() : new Response(null, { status: 404 })) },
  { method: "get", path: "/down", rateLimit: true, handler: (req) => (_speedOn ? download(req) : new Response(null, { status: 404 })) },
  { method: "post", path: "/up", rateLimit: true, handler: (req) => (_speedOn ? upload(req) : new Response(null, { status: 404 })) },
];

export default { slot, routes };
