import { safeUrl } from "../_kit/kit.js";

const ID_PATTERN = /^[0-9a-f]{32}$/;
const TOKEN_PATTERN = /^[A-Za-z0-9._~+/=-]{16,512}$/;
const DEFAULT_API_BASE = "/api/plugin/trankil-seedy";

const KEY_KINDS = new Set(["server", "personal"]);

const _key = { kind: "", owner: "", name: "" };

const _state = {
  serverUrl: "",
  apiKey: "",
  chosenUserId: "",
  get userId() {
    if (_key.kind !== "personal") return this.chosenUserId;
    return !this.chosenUserId || this.chosenUserId === _key.owner ? _key.owner : "";
  },
  publicUrl: "",
  seerrUrl: "",
  seerrKey: "",
  seedyToken: "",
  everyone: false,
  apiBase: DEFAULT_API_BASE,
  fetch: null,
};

export const normalizeId = (value) => {
  const id = String(value ?? "").toLowerCase().replace(/-/g, "");
  return ID_PATTERN.test(id) ? id : "";
};

const _base = (value) => {
  const url = safeUrl(String(value ?? "").trim());
  return url ? url.replace(/\/+$/, "") : "";
};

const _flag = (value) => value === true || value === "true";

export const config = () => _state;

export const applySettings = (settings = {}) => {
  const before = `${_state.serverUrl}|${_state.apiKey}|${_state.chosenUserId}`;
  const access = `${_state.serverUrl}|${_state.apiKey}`;
  _state.serverUrl = _base(settings.serverUrl);
  _state.apiKey = String(settings.apiKey ?? "").trim();
  _state.chosenUserId = normalizeId(settings.userId);
  if (access !== `${_state.serverUrl}|${_state.apiKey}`) forgetKey();
  _state.publicUrl = _base(settings.publicUrl);
  _state.seerrUrl = _base(settings.seerrUrl);
  _state.seerrKey = String(settings.seerrKey ?? "").trim();
  _state.seedyToken = TOKEN_PATTERN.test(String(settings.seedyToken ?? "").trim()) ? String(settings.seedyToken).trim() : "";
  _state.everyone = _flag(settings.showEveryone);
  return before !== `${_state.serverUrl}|${_state.apiKey}|${_state.chosenUserId}`;
};

export function setKey({ kind, owner = "", name = "" } = {}) {
  _key.kind = KEY_KINDS.has(kind) ? kind : "";
  _key.owner = _key.kind === "personal" ? normalizeId(owner) : "";
  _key.name = _key.kind === "personal" ? String(name || "").slice(0, 80) : "";
}

export function forgetKey() {
  setKey({});
}

export const keyKind = () => _key.kind;

export const keyOwner = () => ({ id: _key.owner, name: _key.name });

export const keyMismatch = () => _key.kind === "personal" && Boolean(_state.chosenUserId) && _state.chosenUserId !== _key.owner;

export const adminKey = () => (_key.kind === "personal" ? "" : _state.apiKey);

export const userToken = () => (_key.kind === "personal" ? _state.apiKey : _state.seedyToken);

export const setRuntime = ({ fetch, apiBase } = {}) => {
  if (typeof fetch === "function") _state.fetch = fetch;
  if (typeof apiBase === "string" && apiBase.startsWith("/")) _state.apiBase = apiBase.replace(/\/+$/, "");
};

export const routeContext = () => ({ fetch: _state.fetch });

export const hasServer = () => Boolean(_state.serverUrl && _state.apiKey);

export const isConfigured = () => Boolean(_state.serverUrl && _state.apiKey && _state.userId);

export const hasSeerr = () => Boolean(_state.seerrUrl && _state.seerrKey);

export const canSee = (authenticated) => authenticated === true || _state.everyone;

export const canWrite = (authenticated) => authenticated === true;

export const seedyLink = (path = "/") => (_state.publicUrl ? `${_state.publicUrl}${path.startsWith("/") ? path : `/${path}`}` : "");

export const seedyHost = () => {
  if (!_state.publicUrl) return "";
  try {
    const url = new URL(_state.publicUrl);
    return `${url.host}${url.pathname === "/" ? "" : url.pathname}`;
  } catch {
    return "";
  }
};

export const settingsSchema = () => [
  {
    key: "serverUrl",
    label: "Seedy server URL",
    type: "url",
    required: true,
    placeholder: "http://192.168.1.10:8096",
    description: "The Jellyfin server Seedy runs on, as degoog reaches it. It can be a LAN address: it never reaches the browser.",
  },
  {
    key: "apiKey",
    label: "API key",
    type: "password",
    secret: true,
    required: true,
    description: "Either a Jellyfin API key (Jellyfin dashboard > API keys: everything, including the server status and your year from Seedy's play log) or a Seedy personal API key (Seedy > Settings > API keys: your own library, progress and requests, no administration). It stays on the degoog server.",
  },
  {
    key: "userId",
    label: "Jellyfin user",
    type: "select",
    options: [],
    optionsFrom: { dependsOn: ["serverUrl", "apiKey"], auto: true, refreshLabel: "Load users" },
    description: "Whose progress, favorites and requests the widgets show. Needed with a Jellyfin API key; with a Seedy personal API key the user comes from the key.",
  },
  {
    key: "publicUrl",
    label: "Seedy address for links",
    type: "url",
    placeholder: "https://seedy.example.com",
    description: "Where your browser opens Seedy: the server address when Seedy replaces Jellyfin's app, or that address followed by /seedy. Leave empty to show cards without links.",
  },
  {
    key: "seedyToken",
    label: "Seedy personal API key",
    type: "password",
    secret: true,
    optionsFrom: { dependsOn: ["serverUrl", "userId"], refreshLabel: "Sign in with Quick Connect" },
    description: "Create a personal API key in Seedy under Settings > API keys (signed in as the user above) and paste it here. Optional, only with a Jellyfin API key above: it adds your reading progress, Seedy's continue watching and requests through Seedy (Seerr, Lidarr, Readarr) without the Seerr fields. Or click Sign in with Quick Connect and type the code in Seedy under Settings > Sign in a TV with a code, then save.",
  },
  {
    key: "seerrUrl",
    label: "Seerr URL",
    type: "url",
    placeholder: "http://192.168.1.10:5055",
    description: "Optional. Seerr (or Jellyseerr, Overseerr) for requests, made as the Seerr account linked to the user above. Not needed when Seedy is on the server and a Seedy personal API key is set (in either field): requests then go through Seedy.",
  },
  {
    key: "seerrKey",
    label: "Seerr API key",
    type: "password",
    secret: true,
    description: "In Seerr under Settings > General.",
  },
  {
    key: "showEveryone",
    label: "Show to everyone",
    type: "toggle",
    default: "false",
    description: "Off: only people signed in to degoog see your library and activity. On: every visitor sees them. Requests and favorites always need a signed-in session.",
  },
];
