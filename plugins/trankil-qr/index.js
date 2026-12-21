import { SLOT_POSITIONS, esc, fold, json, localize, makeT, queryLocale, tKey, widget } from "./_kit/kit.js";
import { encodeQr, qrSvg } from "./lib/qr.js";

const NS = "trankil-qr-slot";
const KIND = "qr";
const ENCODER_FILE = "lib/qr.js";
const QR_SIZE = 128;
const QR_SIZE_LARGE = 160;
const LARGE_FROM_VERSION = 6;
const MAX_QUERY = 320;

const LEAD =
  "(?:(?<verb>generate|make|create|(?<frverb>generer|generes?|generez|creer|crees?|creez|faire|fais|faites|fabriquer|fabriques?|obtenir))(?:\\s*-?\\s*moi)?\\s+(?:(?<frart>un|une|mon|ma)\\s+|(?:an?|my)\\s+)?)?";
const QR_WORD = "(?:qr(?:\\s*-?\\s*code)?|qrcode|(?<frqr>code\\s*-?\\s*qr))";
const CONNECT = "(?:\\s+(?:(?:for|of|to|with)|(?<frlink>pour|de|du|des|vers|avec|sur)))?";
const OBJECT =
  "(?:\\s+(?:(?:the|this|my|a|an)\\s+|(?<frdet>le|la|les|mon|ma|mes|un|une|ce|cette)\\s+|(?<frel>l)'\\s*)?(?<obj>site(?:\\s+web)?|lien|url|adresse(?:\\s+(?:web|e-?mail|mail))?|page|texte|text|mot|phrase|message|numero(?:\\s+de\\s+telephone)?|telephone|tel|e-?mail|mail|courriel|link|website|number|phone))?";
const DET = "(?:\\s+(?:(?:the|this|my)|(?<frdet2>le|la|les|mon|ma|mes|ce|cette|notre))(?=\\s))?";
const PREFIX = new RegExp(`^${LEAD}${QR_WORD}${CONNECT}${OBJECT}${DET}\\s+(?<rest>.+)$`, "u");
const SUFFIX = new RegExp(
  `^(?:(?<verb>turn|convert|(?<frverb>transformer|transforme|convertir|convertis|mettre|mets))\\s+)?(?<rest>.+?)\\s+(?:(?:in|into|as|to)\\s+|(?<frlink>en|vers)\\s+)?(?:(?:an?|un)\\s+)?${QR_WORD}$`,
  "u",
);
const TEXT_OBJECTS = new Set(["texte", "text", "mot", "phrase", "message"]);
const NOT_TEXT = new Set(
  "python javascript js java php node nodejs react vue angular excel word pdf png svg jpg image images logo gratuit gratuitement free online ligne android iphone ios google scanner scan scanne scanning lecteur reader generator generateur app application menu restaurant avec sans couleur couleurs color colour dynamique dynamic personnalise personnalisable custom api html css rust go linux windows mac canva lien url site facebook instagram whatsapp tiktok linkedin vcard contact carte paiement payment sms email mail code codes bulk batch maker".split(
    " ",
  ),
);
const WIFI = /^(?:wi-?fi|wlan)$/i;
const QUOTED = /^["“«']\s*(.*?)\s*["”»']$/u;
const SCHEME = /^https?:\/\/\S+$/i;
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z][a-z0-9-]{1,62})(?::\d{2,5})?(?:[/?#]\S*)?$/i;
const IP_OR_LOCALHOST = /^(?:localhost|(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3})(?::\d{2,5})?(?:[/?#]\S*)?$/i;
const EMAIL = /^(?:mailto:)?([^\s@:/]+@[^\s@/]+\.[a-z]{2,})$/i;
const PHONE = /^(?:tel:)?(\+?\d[\d\s.-]{5,18}\d)$/i;
const FILE_LIKE_TLDS = new Set(["js", "ts", "py", "md", "json", "txt", "css", "html", "exe", "pdf", "png", "jpg", "svg", "zip", "sh", "rb", "go", "rs"]);

const HINTS = {
  url: (tr, locale) => tr("hint.url", {}, locale),
  email: (tr, locale) => tr("hint.email", {}, locale),
  phone: (tr, locale) => tr("hint.phone", {}, locale),
  text: (tr, locale) => tr("hint.text", {}, locale),
  wifi: (tr, locale) => tr("hint.wifi", {}, locale),
};

const _url = (href) => {
  try {
    return /^https?:$/.test(new URL(href).protocol) ? { kind: "url", content: href } : null;
  } catch {
    return null;
  }
};

const _target = (raw) => {
  const text = raw.trim();
  if (WIFI.test(text)) return { kind: "wifi", content: "" };
  const quoted = text.match(QUOTED);
  if (quoted) return quoted[1] ? { kind: "text", content: quoted[1] } : null;
  if (/\s/.test(text) && !PHONE.test(text)) return null;
  if (SCHEME.test(text)) return _url(text);
  if (IP_OR_LOCALHOST.test(text)) return _url(`http://${text}`);
  const email = text.match(EMAIL);
  if (email) return { kind: "email", content: `mailto:${email[1]}`, display: email[1] };
  const domain = text.match(DOMAIN);
  if (domain && !(FILE_LIKE_TLDS.has(domain[1].toLowerCase()) && !/[/?#:]/.test(text))) return _url(`https://${text}`);
  const phone = text.match(PHONE);
  if (phone) return { kind: "phone", content: `tel:${phone[1].replace(/[\s.-]/g, "")}`, display: phone[1] };
  return null;
};

const _freeText = (text) => {
  const word = fold(text);
  return /^[\p{L}\p{N}'’-]{2,40}$/u.test(text) && !NOT_TEXT.has(word) && !/^\d+$/.test(word) ? { kind: "text", content: text } : null;
};

export const parseQuery = (query) => {
  const raw = String(query || "").trim().replace(/\s+/g, " ");
  if (!raw || raw.length > MAX_QUERY) return null;
  const folded = fold(raw);
  const words = raw.split(" ");
  if (folded.split(" ").length !== words.length) return null;
  const pre = folded.match(PREFIX);
  const suf = pre ? null : folded.match(SUFFIX);
  const m = pre || suf;
  if (!m) return null;
  const g = m.groups;
  const start = pre ? folded.slice(0, m.index + m[0].length - g.rest.length).split(" ").length - 1 : g.verb ? 1 : 0;
  const content = words.slice(start, start + g.rest.split(" ").length).join(" ");
  const french =
    Boolean(g.frverb || g.frart || g.frqr || g.frlink || g.frdet || g.frdet2 || g.frel || /[«»]/.test(content)) ||
    /^(?:lien|adresse|texte|mot|numero|telephone|courriel|site\s+web)/.test(g.obj || "");
  const quoted = content.match(QUOTED);
  const text = quoted ? quoted[1] : content;
  const target =
    g.obj && TEXT_OBJECTS.has(g.obj)
      ? text && { kind: "text", content: text }
      : _target(content) || (pre && g.verb ? _freeText(content) : null);
  return target ? { ...target, lang: french ? "fr" : undefined } : null;
};

const _wifiForm = (tr, open, locale) => `<form class="tk-qr-wifi"${open ? "" : " hidden"} autocomplete="off">
  <label class="tk-fld"><span class="tk-lab">${tr("wifi.ssid", {}, locale)}</span><input name="ssid" type="text" maxlength="32" spellcheck="false" autocomplete="off"></label>
  <label class="tk-fld"><span class="tk-lab">${tr("wifi.password", {}, locale)}</span><input name="password" type="password" maxlength="63" spellcheck="false" autocomplete="new-password"></label>
  <label class="tk-fld"><span class="tk-lab">${tr("wifi.security", {}, locale)}</span><select name="security"><option value="WPA">WPA / WPA2 / WPA3</option><option value="WEP">WEP</option><option value="nopass">${tr("wifi.open", {}, locale)}</option></select></label>
  <p class="tk-m">${tr("wifi.private", {}, locale)}</p>
</form>`;

const _render = (tr, target, locale) => {
  const isWifi = target.kind === "wifi";
  const code = isWifi ? null : encodeQr(target.content);
  if (!isWifi && !code) return "";
  const shown = target.display || target.content;
  const size = code && code.version >= LARGE_FROM_VERSION ? QR_SIZE_LARGE : QR_SIZE;
  const svg = code ? qrSvg(code.modules, { size, label: tr("aria", { content: shown }, locale) }) : "";
  const strings = [
    ["hint-self", tr("hint.self", {}, locale)],
    ["hint-wifi", tr("hint.wifi", {}, locale)],
    ["wifi-label", tr("wifi.shown", { ssid: "{ssid}" }, locale)],
    ["wifi-empty", tr("wifi.empty", {}, locale)],
    ["aria-tpl", tr("aria", { content: "{content}" }, locale)],
  ]
    .map(([k, v]) => ` data-${k}="${v}"`)
    .join("");
  const body = `<div class="tk-row tk-qr-main"${strings}>
  <div class="tk-qr-paper"${code ? "" : " data-empty"}>${svg}</div>
  <div class="tk-qr-side">
    <span class="tk-mono tk-qr-text">${isWifi ? tr("wifi.empty", {}, locale) : esc(shown)}</span>
    <p class="tk-m tk-qr-hint">${HINTS[target.kind](tr, locale)}</p>
    <button type="button" class="tk-chip" data-qr-download${code ? "" : " disabled"}>${tKey(NS, "download")}</button>
    <button type="button" class="tk-chip${isWifi ? " tk-on" : ""}" data-qr-wifi aria-pressed="${isWifi}">${tKey(NS, "wifi.toggle")}</button>
  </div>
</div>
${_wifiForm(tr, isWifi, locale)}`;
  return widget({
    kind: KIND,
    label: tKey(NS, "label"),
    body,
    data: { kind: target.kind, content: code ? target.content : undefined, locale },
  });
};

let _readFile = null;
let _encoderSource = null;

export const slot = {
  name: "Trankil · QR code",
  description: "QR codes for links, addresses and Wi-Fi, drawn by your instance.",
  position: SLOT_POSITIONS.ABOVE_RESULTS,

  init(ctx) {
    _readFile = typeof ctx?.readFile === "function" ? ctx.readFile : null;
    _encoderSource = null;
  },

  trigger(query) {
    return parseQuery(query) !== null;
  },

  async execute(query, context) {
    const target = parseQuery(query);
    if (!target) return { html: "" };
    const locale = queryLocale(target.lang, context?.locale);
    try {
      return { html: localize(this, _render(makeT(this, NS), target, locale), locale) };
    } catch (err) {
      console.debug(`[${NS}] ${err?.message || err}`);
      return { html: "" };
    }
  },
};

export const routes = [
  {
    method: "get",
    path: "/qr.js",
    handler: async () => {
      try {
        _encoderSource ??= _readFile ? await _readFile(ENCODER_FILE) : null;
        if (!_encoderSource) return json({ ok: false, error: "unavailable" }, 404);
        return new Response(_encoderSource, {
          headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "public, max-age=3600" },
        });
      } catch (err) {
        console.debug(`[${NS}] ${err?.message || err}`);
        return json({ ok: false, error: "unavailable" }, 404);
      }
    },
  },
];

export default { slot, routes };
