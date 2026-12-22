const GLOBALS = [
  "Array", "ArrayBuffer", "Atomics", "BigInt", "Boolean", "DataView", "Date", "Error", "Function", "Intl", "Iterator",
  "JSON", "Map", "Math", "Number", "Object", "Promise", "Proxy", "Reflect", "RegExp", "Set", "SharedArrayBuffer",
  "String", "Symbol", "Temporal", "TypedArray", "Uint8Array", "WeakMap", "WeakSet", "WeakRef", "console", "document",
  "window", "navigator", "crypto", "location", "history", "localStorage", "sessionStorage", "performance", "URL",
  "URLSearchParams", "Response", "Request", "Headers", "Element", "HTMLElement", "Node", "EventTarget", "Event",
  "AbortController", "AbortSignal", "Blob", "File", "FileReader", "FormData", "WebSocket", "Worker", "CSS",
  "IntersectionObserver", "ResizeObserver", "MutationObserver", "customElements", "CustomElementRegistry", "caches",
  "indexedDB", "Notification", "ReadableStream", "WritableStream", "TextEncoder", "TextDecoder", "structuredClone",
];

const WEB_APIS = [
  "fetch", "websocket", "websockets", "web socket", "web sockets", "intersection observer", "resize observer",
  "mutation observer", "performance observer", "service worker", "web workers", "clipboard", "geolocation",
  "notifications", "notification", "canvas", "web audio", "webgl", "webgpu", "web storage", "indexeddb",
  "broadcast channel", "file system", "file system access", "history", "performance", "streams", "web crypto",
  "payment request", "web share", "vibration", "battery status", "gamepad", "pointer events", "touch events",
  "drag and drop", "html drag and drop", "fullscreen", "page visibility", "screen wake lock", "web speech",
  "media session", "web animations", "web components", "url", "beacon", "server-sent events", "encoding",
  "web locks", "cache", "channel messaging", "file", "media capture and streams", "mediastream recording",
  "web serial", "webusb", "web bluetooth", "webrtc", "webxr device", "view transition", "view transitions", "popover",
  "selection", "compression streams", "credential management", "web authentication", "webauthn", "permissions",
  "push", "background sync", "web midi", "presentation", "picture-in-picture", "screen capture", "eyedropper",
  "idle detection", "contact picker", "web nfc", "barcode detection", "trusted types", "reporting", "storage",
  "storage access", "console", "css object model", "css typed object model", "css painting", "xmlhttprequest",
  "speculation rules", "navigation", "web periodic background synchronization", "keyboard", "web hid",
];

const NOT_MEMBERS = new Set(["com", "org", "net", "io", "fr", "de", "dev", "app", "co", "uk", "me", "info", "ai", "gg", "tv",
  "us", "eu", "ca", "au", "ch", "be", "nl", "es", "it", "jp", "ru", "cn", "in", "xyz", "so", "sh", "to", "ly", "html",
  "htm", "php", "aspx", "md", "pdf", "txt", "exe", "zip", "js", "ts", "mjs", "cjs", "jsx", "tsx", "css", "prototype"]);

const _escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const ID = "[A-Za-z_$][\\w$]{0,60}";
const GLOBAL_RE = new RegExp(`^(?<global>${GLOBALS.map(_escape).join("|")})\\.(?<member>${ID})(?:\\(\\))?$`, "i");
const PROTO_RE = new RegExp(`^(?<global>[A-Za-z][\\w$]{0,40})\\.prototype\\.(?<member>${ID})(?:\\(\\))?$`, "i");
const API_ALT = WEB_APIS.map((a) => _escape(a).replace(/\\? /g, "[\\s-]?")).sort((a, b) => b.length - a.length).join("|");
const API_RE = new RegExp(`^(?:mdn\\s+)?(?<api>${API_ALT})\\s+api(?:\\s+mdn)?$`, "i");
const API_FR_RE = new RegExp(`^(?:mdn\\s+)?(?<fr>l'\\s*)?api\\s+(?<api>${API_ALT})(?:\\s+(?:sur\\s+)?mdn)?$`, "i");
const ELEMENT_RE = /^<(?<tag>[a-z][a-z0-9-]{0,30})>(?:\s+(?:element|tag|html|balise))?(?:\s+(?:sur\s+)?mdn)?$/i;
const ELEMENT_FR_RE = /^(?:(?:l'|la)\s*)?(?:element|balise)\s+(?:(?:html\s+)?<(?<a>[a-z][a-z0-9-]{0,30})>|html\s+(?<b>[a-z][a-z0-9-]{0,30}))(?:\s+html)?(?:\s+(?:sur\s+)?mdn)?$|^balise\s+(?<c>[a-z][a-z0-9-]{0,30})\s+html(?:\s+(?:sur\s+)?mdn)?$/i;
const EXPLICIT_RE = /^(?:(?:la\s+)?doc(?:umentation)?\s+)?(?:mdn\s+(?<a>.{2,60})|(?<b>.{2,60}?)\s+(?:(?<on>sur|dans)\s+(?:la\s+)?(?:doc(?:umentation)?\s+)?|(?:la\s+)?doc(?:umentation)?\s+)?mdn)$/di;
const FRENCH_WORDS = /(?:^|\s)(?:propriete|proprietes|element|balise|tableau|tableaux|chaine|chaines|fonction|fonctions|methode|methodes|objet|objets|evenement|evenements|selecteur|selecteurs|boucle|promesse|promesses|nombre|entier|liste|attribut|attributs|feuille|style|styles|couleur|police|grille|boite|marge|bordure|fond|largeur|hauteur|centrer|comment|pour|avec|les|des|une|du|de|la|le|en|et)(?=\s|$)/;

const CSS_TERM = "[a-z][a-z-]{1,40}(?:\\s[a-z][a-z-]{1,30})?";
const CSS_RE = new RegExp(`^(?:(?<fr>(?:la\\s+)?propriete\\s+)css\\s+(?<c>${CSS_TERM})|css\\s+(?<a>${CSS_TERM})(?:\\s+property)?|(?<b>${CSS_TERM})\\s+css(?:\\s+property)?)$`, "i");
const CSS_FR = {
  grille: "grid", couleur: "color", couleurs: "color", police: "font", marge: "margin", marges: "margin", bordure: "border",
  bordures: "border", fond: "background", largeur: "width", hauteur: "height", ombre: "shadow", centrer: "center",
  transparence: "opacity", degrade: "gradient", positionnement: "position", espacement: "gap",
};
const CSS_ALIASES = { flexbox: ["flexbox", "flexiblebox"], flex: ["flex", "flexiblebox"] };
const CSS_BLOCKERS = new Set([
  "tricks", "framework", "frameworks", "generator", "generateur", "minifier", "minify", "tutorial", "tuto", "tutoriel",
  "course", "cours", "formation", "validator", "formatter", "beautifier", "cheat", "cheatsheet", "template", "templates",
  "library", "librairie", "interview", "jobs", "emploi", "art", "loader", "zen", "garden", "battle", "html", "js",
  "javascript", "file", "fichier", "selector", "online", "en", "ligne", "vs", "or", "and", "et", "ou", "the", "le", "la",
  "mdn", "doc", "docs", "documentation", "w3schools", "reference",
]);

const _letters = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");

const _flat = (text) =>
  [...text]
    .map((ch) => {
      const base = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return base.length === ch.length ? base : ch;
    })
    .join("")
    .replace(/[’‘]/g, "'");

export const parseQuery = (query) => {
  const text = String(query || "").normalize("NFC").trim().replace(/\s+/g, " ");
  if (!text || text.length > 80) return null;
  const flat = _flat(text);
  let g = text.match(PROTO_RE)?.groups;
  if (g) return { kind: "member", q: text.replace(/\(\)$/, ""), suffixes: [`/${g.global}/${g.member}`.toLowerCase()] };
  g = text.match(GLOBAL_RE)?.groups;
  const member = g?.member.toLowerCase();
  if (g && !NOT_MEMBERS.has(member) && (member !== "json" || /^(response|request)$/i.test(g.global))) {
    const base = `/${g.global}/${g.member}`.toLowerCase();
    return { kind: "member", q: text.replace(/\(\)$/, ""), suffixes: [base, `${base}_static`] };
  }
  g = text.match(API_RE)?.groups;
  if (g) return { kind: "api", q: `${g.api} API`, api: _letters(g.api) };
  g = flat.match(API_FR_RE)?.groups;
  if (g) return { kind: "api", q: `${g.api} API`, api: _letters(g.api), ...(g.fr || /\bsur\s+mdn$/i.test(flat) ? { lang: "fr" } : {}) };
  g = text.match(ELEMENT_RE)?.groups;
  if (g) return { kind: "element", q: `<${g.tag.toLowerCase()}>`, suffixes: [`/elements/${g.tag.toLowerCase()}`], ...(/balise|\bsur\s+mdn$/i.test(flat) ? { lang: "fr" } : {}) };
  g = flat.match(ELEMENT_FR_RE)?.groups;
  const tag = (g?.a || g?.b || g?.c || "").toLowerCase();
  if (tag) return { kind: "element", q: `<${tag}>`, suffixes: [`/elements/${tag}`], ...(/élément|balise|^l'|^la\s|\bsur\s+mdn$/i.test(text) ? { lang: "fr" } : {}) };
  g = flat.match(CSS_RE)?.groups;
  const term = (g?.a || g?.b || g?.c || "").toLowerCase().replace(/\s+property$/, "");
  const words = term.split(/\s+/).filter(Boolean);
  if (term && !words.some((w) => CSS_BLOCKERS.has(w))) {
    const english = words.map((w) => CSS_FR[w] || w);
    const french = Boolean(g.fr) || words.some((w) => CSS_FR[w]);
    const css = english.join(" ");
    return { kind: "css", q: `CSS ${css}`, css: CSS_ALIASES[_letters(css)] || [_letters(css)], ...(french ? { lang: "fr" } : {}) };
  }
  const m = EXPLICIT_RE.exec(flat);
  g = m?.groups;
  const at = g?.a !== undefined ? m.indices?.groups?.a : g?.b !== undefined ? m.indices?.groups?.b : null;
  const free = at ? text.slice(at[0], at[1]).trim().replace(/^(?:de|du|des)\s+|^d['’]\s*/i, "") : "";
  if (free && /[a-z]/i.test(free) && !/^mdn\b/i.test(free) && !/^(?:la\s+)?doc(?:umentation)?$/i.test(free)) {
    const french = Boolean(g.on) || /^la\s+doc/i.test(flat) || FRENCH_WORDS.test(_flat(free).toLowerCase()) || /[àâçéèêëîïôûùü]/i.test(free);
    return french ? { kind: "free", q: free, lang: "fr" } : { kind: "free", q: free };
  }
  return null;
};

export const matches = (parsed, slug) => {
  const s = `/${String(slug || "").toLowerCase()}`;
  if (parsed.kind === "free") return true;
  if (parsed.kind === "css") {
    const last = _letters(s.split("/").pop());
    return s.includes("/web/css/") && parsed.css.some((term) => last.includes(term) || (last.length >= 4 && term.startsWith(last)));
  }
  if (parsed.kind === "api") {
    const last = s.split("/").pop();
    return last.endsWith("_api") && (_letters(last).includes(parsed.api) || parsed.api.includes(_letters(last).replace(/api$/, "")));
  }
  return parsed.suffixes.some((suffix) => s.endsWith(suffix));
};
