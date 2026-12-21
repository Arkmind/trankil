const ROOT = '.tk-w[data-tk="maps"]';
const LIVE = `${ROOT}[data-mode="live"]`;
const CANVAS = `${LIVE} .tk-map-canvas`;
const TAB = `${LIVE}[data-view="tab"]`;
const API = `/api/plugin/${__PLUGIN_ID__}`;
const MIN_ZOOM = 2;
const POINT_ZOOM = 16;
const FIT_MAX_ZOOM = 17;
const FIT_PAD = 56;
const PAN_STEP = 96;
const DRAG_THRESHOLD = 4;
const ZOOM_MS = 250;
const SNAP_MS = 160;
const FLY_MS = 320;
const PAN_MS = 260;
const GESTURE_END_MS = 150;
const ANIM_SETTLE_MS = 60;
const WHEEL_AHEAD = 3;
const FLY_MAX_SCREENS = 3;
const GLIDE_DECAY = 0.9;
const GLIDE_MIN = 0.5;
const WALK_LIMIT = 10;
const AREA_MAX_DEG = 0.5;
const STALE_MAX_MS = 10000;
const BACK_LEVELS = 3;
const BACK_MAX = 12;
const BACK_WAIT_MS = 1500;
const BACK_POLL_MS = 150;
const SETTLE_MS = 140;
const TILE_RETRIES = [800, 2000, 4000, 8000];
const NICE = [1, 2, 5, 10];
const SVG_NS = "http://www.w3.org/2000/svg";
const LONG_PRESS_MS = 550;
const SUGGEST_DELAY_MS = 350;
const SUGGEST_MIN = 3;
const SUGGEST_MAX = 8;
const NEARBY_M = 1000;
const FOCUS_ZOOM = 15;
const STEP_ZOOM = 17;
const WALK_ROUTE_M = 2500;
const TOAST_MS = 2600;
const PENDING_MS = 60000;
const CACHE_MAX = 80;
const MAX_SAVED = 200;
const SAVED_KEY = "trankil-maps:saved";
const KEY_STORE = "trankil-maps:review-key";
const NICK_STORE = "trankil-maps:nickname";
const ERRORS = new Set(["bad-request", "not-found", "disabled", "busy", "quota", "upstream", "network"]);
const IV_MIN_ZOOM = 13;
const IV_LABEL_ZOOM = 16;
const IV_DELAY_MS = 400;
const IV_RETRY_MS = 3000;
const IV_MARGIN = 0.15;
const IV_MAX = 300;
const IV_LIST_MAX = 20;
const FOLLOW_KEY = "trankil-maps:follow";
const VIEW_KEY = "trankil-maps:view";
const GEO_DENIED_KEY = "trankil-maps:geo-denied";
const ME_TIMEOUT_MS = 8000;

// ---- Pure helpers: no DOM here. tests/plugins/maps-app.test.js runs this section on its own. ----
const TILE = 256;
const MAX_LAT = 85.05112878;
const RAD = Math.PI / 180;
const REVIEW_MAX = 1000;
const NICK_MAX = 60;
const NAME_MAX = 120;
const MODES = ["car", "bike", "foot", "transit"];
const TABS = ["overview", "reviews", "photos", "about"];
const NEARBY = ["restaurants", "cafes", "hotels", "pharmacies", "parking", "transit"];
const OSM_ID = /^(node|way|relation)\/\d{1,15}$/;
const GROUPS = ["food", "drink", "lodging", "shopping", "health", "transport", "culture", "nature", "education", "services", "sport", "nightlife", "generic"];
const WHEEL_NOTCH = 50;
const PINCH_PX_PER_LEVEL = 70;
const SCROLL_PX_PER_LEVEL = 120;
const MAC_NOTCH = 4.000244140625;
const FRAME_MS = 1000 / 60;
const GLIDE_SAMPLE_MS = 100;
const VIEW_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const IV_MAX_DEG = 0.29;
const REASONS = { iat: "clock", rating: "rating", opinion: "long", size: "long", subject: "place", place: "place", origin: "origin", rejected: "rejected" };

const _clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const _size = (z) => TILE * 2 ** z;

const _project = (lat, lon, z) => {
  const s = Math.sin(_clamp(lat, -MAX_LAT, MAX_LAT) * RAD);
  return { x: ((lon + 180) / 360) * _size(z), y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * _size(z) };
};

const _unproject = (x, y, z) => {
  const n = Math.PI - (2 * Math.PI * y) / _size(z);
  return { lat: Math.atan(Math.sinh(n)) / RAD, lon: (x / _size(z)) * 360 - 180 };
};

const _wrapLon = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;

const _esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const _interp = (text, vars) =>
  vars ? String(text).replace(/\{(\w+)\}/g, (match, key) => (vars[key] === undefined || vars[key] === null ? match : String(vars[key]))) : String(text);

const _fold = (v) =>
  String(v ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘`´]/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const _toNum = (v) => (typeof v === "number" ? v : String(v ?? "").trim() === "" ? Number.NaN : Number(v));

const _point = (raw) => {
  const parts = Array.isArray(raw) ? raw : String(raw ?? "").split(",");
  if (parts.length !== 2) return null;
  const lat = _toNum(parts[0]);
  const lon = _toNum(parts[1]);
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
};

const _fixed = (n) => (Math.abs(n) < 5e-6 ? 0 : n).toFixed(5);
const _pair = (p) => `${_fixed(p[0])},${_fixed(p[1])}`;
const _isOsm = (v) => OSM_ID.test(String(v ?? ""));
const _cleanName = (v) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);

const _sameOrigin = (url, origin = "") => {
  const s = String(url ?? "");
  if (/^\/(?![/\\])/.test(s)) return true;
  return Boolean(origin) && s.startsWith(`${origin}/`);
};

const _httpUrl = (v) => {
  try {
    const url = new URL(String(v ?? "").trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
};

const _telUrl = (v) => {
  const n = String(v ?? "").split(/[;,]/)[0].replace(/[^\d+]/g, "");
  return /^\+?\d{4,15}$/.test(n) ? `tel:${n}` : "";
};

const _mailUrl = (v) => {
  const m = String(v ?? "").split(";")[0].trim();
  return /^[^\s@<>"'()]+@[^\s@<>"'()]+\.[^\s@<>"'()]+$/.test(m) ? `mailto:${m}` : "";
};

const _color = (v) => (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(v ?? "")) ? String(v) : "");

const _bboxOf = (points) => {
  let south = 90;
  let north = -90;
  let west = 180;
  let east = -180;
  for (const p of points || []) {
    const q = _point(p);
    if (!q) continue;
    south = Math.min(south, q[0]);
    north = Math.max(north, q[0]);
    west = Math.min(west, q[1]);
    east = Math.max(east, q[1]);
  }
  return north >= south ? { south, west, north, east } : null;
};

const _bboxArray = (raw) => {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const [south, west, north, east] = raw.map(_toNum);
  return [south, west, north, east].every(Number.isFinite) && south <= north && west <= east && Math.abs(south) <= 90 && Math.abs(north) <= 90 ? { south, west, north, east } : null;
};

const _boxAround = (at, meters) => {
  const dLat = meters / 111320;
  const dLon = meters / (111320 * Math.max(0.05, Math.cos(at[0] * RAD)));
  return { south: Math.max(-85, at[0] - dLat), north: Math.min(85, at[0] + dLat), west: Math.max(-180, at[1] - dLon), east: Math.min(180, at[1] + dLon) };
};

const _distanceM = (a, b) => {
  const dLat = (b[0] - a[0]) * RAD;
  const dLon = (b[1] - a[1]) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
};

const _linePath = (points, z, origin) => {
  let d = "";
  let lx = null;
  let ly = null;
  const list = (points || []).map(_point).filter(Boolean);
  list.forEach(([lat, lon], i) => {
    const p = _project(lat, lon, z);
    const x = p.x - origin.x;
    const y = p.y - origin.y;
    if (lx !== null && i < list.length - 1 && Math.abs(x - lx) < 0.75 && Math.abs(y - ly) < 0.75) return;
    d += `${lx === null ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    lx = x;
    ly = y;
  });
  return d;
};

const _durParts = (sec) => {
  const total = Math.max(1, Math.round(Number(sec) / 60));
  return { h: Math.floor(total / 60), m: total % 60 };
};

const _fmtDuration = (sec, tpl) => {
  if (sec === null || sec === undefined || sec === "" || !Number.isFinite(Number(sec))) return "";
  const { h, m } = _durParts(sec);
  if (!h) return _interp(tpl.m, { m });
  return m ? _interp(tpl.hm, { h, m }) : _interp(tpl.h, { h });
};

const _stars = (rating) => _clamp(Number(rating) / 25 + 1, 1, 5);
const _rating = (stars) => (_clamp(Math.round(Number(stars)), 1, 5) - 1) * 25;

const _binary = (bytes) => {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let out = "";
  for (let i = 0; i < arr.length; i += 0x8000) out += String.fromCharCode(...arr.subarray(i, i + 0x8000));
  return out;
};

const _b64url = (bytes) => btoa(_binary(bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const _b64urlText = (text) => _b64url(new TextEncoder().encode(String(text)));
const _pem = (spki) => `-----BEGIN PUBLIC KEY-----${btoa(_binary(spki))}-----END PUBLIC KEY-----`;

const _publicJwk = (jwk) => JSON.stringify({ alg: "ES256", crv: jwk.crv, ext: true, key_ops: ["verify"], kty: jwk.kty, x: jwk.x, y: jwk.y });
const _jwsHeader = (pem, jwk) => ({ alg: "ES256", typ: "JWT", kid: pem, jwk: _publicJwk(jwk) });

const _reviewPayload = ({ sub, stars, opinion, nickname, origin, now, osm, language }) => {
  const payload = { iat: Math.floor(Number(now) / 1000), sub: String(sub), rating: _rating(stars) };
  const text = [...String(opinion ?? "").trim()].slice(0, REVIEW_MAX).join("");
  if (text) payload.opinion = text;
  const metadata = {};
  const nick = [...String(nickname ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim()].slice(0, NICK_MAX).join("");
  if (nick) metadata.nickname = nick;
  if (/^https?:\/\//.test(String(origin ?? ""))) metadata.client_id = String(origin);
  if (_isOsm(osm)) metadata.osm_id = osm;
  if (/^[a-z]{2,3}$/.test(String(language ?? ""))) metadata.language = language;
  if (Object.keys(metadata).length) payload.metadata = metadata;
  return payload;
};

const _signingInput = (header, payload) => `${_b64urlText(JSON.stringify(header))}.${_b64urlText(JSON.stringify(payload))}`;
const _jws = (input, signature) => `${input}.${_b64url(signature)}`;

const _end = (at, name, osm) => {
  const p = _point(at);
  if (!p) return null;
  const end = { at: p, name: _cleanName(name) };
  if (_isOsm(osm)) end.osm = osm;
  return end;
};

const _parseHash = (hash) => {
  const params = new URLSearchParams(String(hash ?? "").replace(/^#/, ""));
  if (params.has("place")) {
    const osm = params.get("place");
    if (!_isOsm(osm)) return null;
    const tab = params.get("tab");
    return TABS.includes(tab) && tab !== "overview" ? { v: "place", osm, tab } : { v: "place", osm };
  }
  if (params.has("dir")) {
    const mode = params.get("dir");
    const view = { v: "dir", mode: MODES.includes(mode) ? mode : "", from: null, to: null };
    for (const side of ["from", "to"]) view[side] = _end(params.get(side), params.get(`${side}Name`), params.get(`${side}Osm`));
    const time = params.get("time") || "";
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(time)) view.when = { kind: params.get("arrive") === "1" ? "arrive" : "depart", value: time };
    return view;
  }
  if (params.has("saved")) return { v: "saved" };
  if (params.has("near")) {
    const near = params.get("near");
    const around = _end(params.get("at"), params.get("name"), params.get("osm"));
    return NEARBY.includes(near) && around ? { v: "list", near, around } : null;
  }
  return null;
};

const _buildHash = (view) => {
  const params = new URLSearchParams();
  if (view?.v === "place" && _isOsm(view.osm)) {
    params.set("place", view.osm);
    if (TABS.includes(view.tab) && view.tab !== "overview") params.set("tab", view.tab);
  } else if (view?.v === "dir") {
    params.set("dir", MODES.includes(view.mode) ? view.mode : "");
    for (const side of ["from", "to"]) {
      const end = view[side];
      if (!end) continue;
      if (end.me) {
        params.set(side, "me");
        continue;
      }
      const at = _point(end.at);
      if (!at) continue;
      params.set(side, _pair(at));
      if (end.name) params.set(`${side}Name`, _cleanName(end.name));
      if (_isOsm(end.osm)) params.set(`${side}Osm`, end.osm);
    }
    if (view.when && view.when.kind !== "now" && view.when.value) {
      params.set("time", view.when.value);
      if (view.when.kind === "arrive") params.set("arrive", "1");
    }
  } else if (view?.v === "saved") {
    params.set("saved", "");
  } else if (view?.v === "list" && NEARBY.includes(view.near) && _point(view.around?.at)) {
    params.set("near", view.near);
    params.set("at", _pair(_point(view.around.at)));
    if (view.around.name) params.set("name", _cleanName(view.around.name));
    if (_isOsm(view.around.osm)) params.set("osm", view.around.osm);
  } else {
    return "";
  }
  return params.toString().replace(/%2F/gi, "/").replace(/%2C/gi, ",").replace(/%3A/gi, ":").replace(/=(?=&|$)/g, "");
};

const _baseKey = (state, search) => {
  if (state && state.degoog && typeof state.query === "string") return `${state.type || ""}|${state.query}`;
  const params = new URLSearchParams(search || "");
  return params.get("q") ? `${params.get("type") || ""}|${params.get("q")}` : "";
};

const _shareUrl = (href, state, hash) => {
  const url = new URL(href);
  if (!url.searchParams.get("q") && state && state.degoog && state.query) {
    url.search = new URLSearchParams(state.type ? { q: state.query, type: state.type } : { q: state.query }).toString();
  }
  url.hash = hash || "";
  return url.href;
};

const _maneuverTurn = (raw) => {
  const m = String(raw ?? "").toLowerCase();
  if (/arriv/.test(m)) return "arrive";
  if (/depart/.test(m)) return "depart";
  if (/u-?turn/.test(m)) return "uturn";
  if (/roundabout|rotary/.test(m)) return "roundabout";
  const left = /left/.test(m);
  const right = /right/.test(m);
  if (!left && !right) return "0";
  const angle = /sharp/.test(m) ? 135 : /slight|fork|ramp|merge|keep/.test(m) ? 45 : 90;
  return String(left ? -angle : angle);
};

const _reviewError = (status, data) => {
  const reason = REASONS[String(data?.reason ?? "")];
  if (reason) return `reasons.${reason}`;
  if (status === 429 || data?.error === "busy") return "busy";
  return "failed";
};

const _easeOut = (k) => 1 - (1 - _clamp(k, 0, 1)) ** 3;

// A mouse wheel notch zooms one whole level (lines or pages, a big pixel step, or macOS's notch value); a trackpad sends
// small pixel steps (a pinch comes as Ctrl + wheel) and zooms in proportion. deltaMode is read first: Firefox reports
// lines only to pages that ask for the mode before the delta.
const _isNotch = (e) => {
  const mode = e?.deltaMode;
  const dy = Math.abs(Number(e?.deltaY) || 0);
  if (!dy) return false;
  if (mode === 1 || mode === 2) return true;
  if (dy >= WHEEL_NOTCH) return true;
  const n = dy / MAC_NOTCH;
  return Math.abs(n - Math.round(n)) < 1e-6;
};

const _wheelLevels = (e) => _clamp(-(Number(e?.deltaY) || 0) / (e?.ctrlKey ? PINCH_PX_PER_LEVEL : SCROLL_PX_PER_LEVEL), -1, 1);

// The world point (in one level's pixels) that sits at the same place on screen in a view centred on c at scale s and
// in one centred on t at scale s1: zooming around it goes from one view to the other. null when the scale is the same.
const _pivot = (c, s, t, s1) => (Math.abs(s - s1) < 1e-9 ? null : { x: (c.x * s - t.x * s1) / (s - s1), y: (c.y * s - t.y * s1) / (s - s1) });

// The speed of a drag as it is let go, in pixels per frame, from the pointer positions of its last 100 ms; null when the
// pointer had stopped before letting go.
const _glideVelocity = (samples, now) => {
  const last = samples?.[samples.length - 1];
  if (!last || now - last.t > 60) return null;
  const first = samples.find((p) => last.t - p.t <= GLIDE_SAMPLE_MS);
  const dt = last.t - first.t;
  if (dt < 8) return null;
  return { vx: ((last.x - first.x) / dt) * FRAME_MS, vy: ((last.y - first.y) / dt) * FRAME_MS };
};

const _overlap = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

// Which names to show beside their markers. Items come in priority order, each { mark: [l, t, r, b], label: box or
// null, weak }; a label is kept when it covers no marker but its own and no label kept before it. Weak markers (places
// in view) never hide the label of a strong one (the search's own results).
const _placeLabels = (items) => {
  const kept = [];
  return items.map((it, i) => {
    if (!it.label) return false;
    if (kept.some((b) => _overlap(it.label, b))) return false;
    if (items.some((o, j) => j !== i && o.mark && !(o.weak && !it.weak) && _overlap(it.label, o.mark))) return false;
    kept.push(it.label);
    return true;
  });
};

// The box to ask for places in view: the visible box plus a margin (kept within max degrees a side), longitudes back in
// range; null across the date line or when the visible box alone is larger than max.
const _ivBox = (b, margin = 0, max = Infinity) => {
  if (!b || b.east - b.west > max || b.north - b.south > max) return null;
  const dx = Math.min((b.east - b.west) * margin, (max - (b.east - b.west)) / 2);
  const dy = Math.min((b.north - b.south) * margin, (max - (b.north - b.south)) / 2);
  const width = b.east - b.west + 2 * dx;
  if (!(width > 0) || width >= 360) return null;
  const west = _wrapLon(b.west - dx);
  const east = west + width;
  if (east > 180) return null;
  return { west, south: _clamp(b.south - dy, -85, 85), east, north: _clamp(b.north + dy, -85, 85) };
};

const _bboxParam = (b) => [b.west, b.south, b.east, b.north].map(_fixed).join(",");

const _cleanIv = (p, icons) => {
  const at = _point(p?.at);
  const name = _cleanName(p?.name);
  if (!at || !name || !_isOsm(p?.osm)) return null;
  const status = p.status && typeof p.status === "object" && typeof p.status.text === "string" && p.status.text ? { open: Boolean(p.status.open), text: p.status.text.slice(0, 120) } : null;
  return {
    osm: p.osm,
    name,
    at,
    icon: typeof p.icon === "string" && icons?.has(p.icon) ? p.icon : "place",
    group: GROUPS.includes(p.group) ? p.group : "generic",
    kind: typeof p.kind === "string" ? _cleanName(p.kind) : "",
    status,
  };
};

const _byDistance = (places, from) => places.map((p) => ({ ...p, dist: _distanceM(from, p.at) })).sort((a, b) => a.dist - b.dist);

// The map view this tab remembers for the session ({ lat, lon, z, at }), when it is valid and recent enough.
const _recentView = (v, now) => {
  if (!v || typeof v !== "object") return null;
  const { lat, lon, z, at } = v;
  const ok = [lat, lon, z, at].every((n) => typeof n === "number" && Number.isFinite(n));
  if (!ok || Math.abs(lat) > MAX_LAT || Math.abs(lon) > 180 || !Number.isInteger(z) || z < 2 || z > 20) return null;
  return now - at >= 0 && now - at < VIEW_MAX_AGE_MS ? { lat, lon, z } : null;
};

// The backdrop: a few tiles of a lower level behind the map, so that zooming out shows a blurry map, not empty
// margins, until the new level's tiles arrive. v is the view at rest: level z, centre (cx, cy) in its pixels, w×h.
// The view widened k times around its centre, in the pixels of level bz.
const _backRect = (v, bz, k) => {
  const g = 2 ** (v.z - bz);
  return { left: (v.cx - (v.w * k) / 2) / g, right: (v.cx + (v.w * k) / 2) / g, top: (v.cy - (v.h * k) / 2) / g, bottom: (v.cy + (v.h * k) / 2) / g };
};

// The tiles of level bz behind the view, widened as much as fits in max tiles (four times covers zooming out two
// levels); null when not even the view itself fits.
const _backRange = (v, bz, max) => {
  const n = 2 ** bz;
  for (const k of [4, 3, 2, 1.5, 1]) {
    const r = _backRect(v, bz, k);
    const x0 = Math.floor(r.left / TILE);
    const x1 = Math.ceil(r.right / TILE) - 1;
    const y0 = Math.max(0, Math.floor(r.top / TILE));
    const y1 = Math.min(n - 1, Math.ceil(r.bottom / TILE) - 1);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) <= max) return { x0, x1, y0, y1, k };
  }
  return null;
};

// Whether the backdrop must be made again: the settled level moved two levels or more from the one it was made for,
// or the view (with a little room around it when the backdrop has some) left the tiles it covers.
const _backStale = (back, v) => {
  if (!back) return true;
  if (Math.abs(v.z - back.forZ) >= 2) return true;
  const r = _backRect(v, back.z, Math.min(1.5, back.k));
  const size = TILE * 2 ** back.z;
  const top = Math.max(0, r.top);
  const bottom = Math.min(size, r.bottom);
  return r.left < back.x0 * TILE || r.right > (back.x1 + 1) * TILE || top < back.y0 * TILE || bottom > (back.y1 + 1) * TILE;
};

const SIGHTS_MAX = 10;
const SIGHT_MATCH_M = 1500;
const SIGHT_ICONS = new Set(["attraction", "museum", "worship", "park", "monument"]);
const SIGHT_GROUPS = new Set(["culture", "nature"]);

const _cleanSight = (raw, origin = "") => {
  const at = _point(raw?.at);
  const name = _cleanName(raw?.name);
  if (!at || !name) return null;
  const photo = raw.photo && typeof raw.photo === "object" && _sameOrigin(raw.photo.thumb, origin) ? raw.photo : null;
  const credit = photo ? [String(photo.author ?? ""), String(photo.license ?? "")].map((s) => s.replace(/\s+/g, " ").trim().slice(0, 120)).filter(Boolean).join(" · ") : "";
  return {
    name,
    desc: String(raw.desc ?? "").replace(/\s+/g, " ").trim().slice(0, 160),
    at,
    icon: SIGHT_ICONS.has(raw.icon) ? raw.icon : "attraction",
    group: SIGHT_GROUPS.has(raw.group) ? raw.group : "culture",
    thumb: photo ? String(photo.thumb) : "",
    credit,
    href: _httpUrl(raw.href),
    osm: "",
  };
};

const _cleanSights = (list, origin = "") => (Array.isArray(list) ? list : []).map((s) => _cleanSight(s, origin)).filter(Boolean).slice(0, SIGHTS_MAX);

const _sightMatch = (places, at, max = SIGHT_MATCH_M) => {
  const target = _point(at);
  if (!target) return null;
  let best = null;
  for (const p of Array.isArray(places) ? places : []) {
    const where = _point(p?.at);
    if (!where || !OSM_ID.test(String(p.osm ?? ""))) continue;
    const d = _distanceM(target, where);
    if (d <= max && (!best || d < best.d)) best = { place: p, d };
  }
  return best ? best.place : null;
};

const OUTLINE_RINGS_MAX = 200;
const OUTLINE_POINTS_MAX = 5000;

const _cleanArea = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  const b = raw.bbox && typeof raw.bbox === "object" ? raw.bbox : {};
  const box = [b.south, b.west, b.north, b.east].every((n) => typeof n === "number" && Number.isFinite(n)) && b.north > b.south && b.east > b.west
    ? { south: b.south, west: b.west, north: b.north, east: b.east }
    : null;
  let budget = OUTLINE_POINTS_MAX;
  const outline = [];
  for (const ring of (Array.isArray(raw.outline) ? raw.outline : []).slice(0, OUTLINE_RINGS_MAX)) {
    const points = (Array.isArray(ring) ? ring : []).slice(0, budget).map(_point).filter(Boolean);
    if (points.length < 3) continue;
    budget -= points.length;
    outline.push(points);
    if (budget <= 0) break;
  }
  return { bbox: box, outline, sights: raw.sights === true };
};

const TAB_KNOWN_MAX = 100;

const _tabState = (search, tabType, known, always = false) => {
  if (always || search?.type === tabType) return "found";
  const q = String(search?.query || "").trim();
  if (!q) return "none";
  if (!known.has(q)) return "pending";
  return known.get(q) ? "found" : "none";
};

const _tabAnswer = (body) => body?.ok !== true || body.has !== false;

const _remember = (known, q, has) => {
  known.delete(q);
  known.set(q, has);
  while (known.size > TAB_KNOWN_MAX) known.delete(known.keys().next().value);
  return known;
};
// ---- End of pure helpers ----

const states = new WeakMap();
const observed = new Set();

const _lang = (card) => card.dataset.lang || document.documentElement.lang || undefined;

const _fmtDistance = (m, lang) => {
  try {
    return m < 1000
      ? new Intl.NumberFormat(lang, { style: "unit", unit: "meter", maximumFractionDigits: 0 }).format(m)
      : new Intl.NumberFormat(lang, { style: "unit", unit: "kilometer", maximumFractionDigits: 1 }).format(m / 1000);
  } catch {
    return `${m} m`;
  }
};

// ---- Map engine: tiles, marks, drag, zoom ----
// The view is a whole tile level st.z, a centre (st.cx, st.cy) in that level's pixels and a scale st.s: 1 at rest, in
// between while a zoom is animated or a gesture lasts (the tiles of st.z are then drawn scaled). Tiles, marks and route
// lines live in layers moved by CSS transforms only: tiles and marks are placed once relative to an origin
// (st.ox, st.oy), and a frame changes the layers' transforms, plus each mark's offset while the scale changes.
const _offsetLeft = (card) => {
  const panel = card.querySelector(".tk-map-panel");
  if (!panel || getComputedStyle(panel).position !== "absolute") return 0;
  return panel.offsetLeft + panel.offsetWidth;
};

function _measure(st) {
  st.w = st.canvas.clientWidth;
  st.h = st.canvas.clientHeight;
  return { w: st.w, h: st.h };
}

const _dims = (st) => (st.w && st.h ? { w: st.w, h: st.h } : _measure(st));

const _bounds = (raw) => {
  const [south, west, north, east] = String(raw || "").split(",").map(Number);
  return [south, west, north, east].every(Number.isFinite) ? { south, west, north, east } : null;
};

const _ez = (st) => st.z + Math.log2(st.s);
const _reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

const _toWorld = (st, x, y) => {
  const { w, h } = _dims(st);
  return { x: st.cx + (x - w / 2) / st.s, y: st.cy + (y - h / 2) / st.s };
};

const _toScreen = (st, x, y) => {
  const { w, h } = _dims(st);
  return { x: (x - st.cx) * st.s + w / 2, y: (y - st.cy) * st.s + h / 2 };
};

const _transforms = new WeakMap();

function _setTransform(el, t) {
  if (_transforms.get(el) === t) return;
  _transforms.set(el, t);
  el.style.transform = t;
}

const _layerT = (st, w, h, scaled) => {
  const tx = (st.ox - st.cx) * st.s + w / 2;
  const ty = (st.oy - st.cy) * st.s + h / 2;
  if (st.s === 1) return `translate(${Math.round(tx)}px, ${Math.round(ty)}px)`;
  return `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px)${scaled ? ` scale(${st.s.toFixed(5)})` : ""}`;
};

function _fitTo(st, b, maxZoom = FIT_MAX_ZOOM) {
  const { w, h } = _dims(st);
  if (!w || !h || !b) return false;
  const offset = _offsetLeft(st.card);
  const availW = Math.max(120, w - offset - FIT_PAD * 2);
  const availH = Math.max(120, h - FIT_PAD * 2);
  const maxZ = Math.min(maxZoom, st.maxZ);
  const single = b.south === b.north && b.west === b.east;
  let z = single ? Math.min(POINT_ZOOM, st.maxZ) : MIN_ZOOM;
  if (!single) {
    for (let candidate = maxZ; candidate >= MIN_ZOOM; candidate--) {
      const a = _project(b.north, b.west, candidate);
      const c = _project(b.south, b.east, candidate);
      if (c.x - a.x <= availW && c.y - a.y <= availH) {
        z = candidate;
        break;
      }
    }
  }
  const a = _project(b.north, b.west, z);
  const c = _project(b.south, b.east, z);
  st.z = z;
  st.cx = (a.x + c.x) / 2 - offset / 2;
  st.cy = (a.y + c.y) / 2;
  return true;
}

function _fit(st) {
  if (!_fitTo(st, _bounds(st.canvas.dataset.fit))) return;
  st.s = 1;
  st.fitted = true;
}

// ---- Tile layer --------------------------------------------------------------------------------------------------
// While zooming, the level being left stays on screen, scaled, under the new one ("stale" layer) until the new tiles
// are in. No tile is requested while a zoom is animated or a gesture lasts, nor for the levels flown through: the stale
// layer is carried along, and the tiles of the level the visitor stops on are asked for a moment after it comes to
// rest, from the centre outwards. Tiles that leave the screen before they arrive are cancelled, which frees the
// browser's connections and lets the server drop them from its queue.

const _loaded = (img) => img.complete && img.naturalWidth > 0;

function _cancelTile(img) {
  if (!img.complete) {
    img.dataset.cancelled = "1";
    img.removeAttribute("src");
  }
  img.remove();
}

function _anchor(st) {
  const { w, h } = _dims(st);
  st.ox = Math.round(st.cx - w / (2 * st.s));
  st.oy = Math.round(st.cy - h / (2 * st.s));
  st.lz = st.z;
}

function _applyStale(st, w, h) {
  const s = st.stale;
  if (!s?.el?.isConnected) return;
  const tx = (s.ax - st.cx) * st.s + w / 2;
  const ty = (s.ay - st.cy) * st.s + h / 2;
  _setTransform(s.el, `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${(s.f * st.s).toFixed(5)})`);
}

function _watchStale(st) {
  const tick = () => {
    const s = st.stale;
    if (!s?.el?.isConnected) return;
    const tiles = [...st.tiles.values()];
    const ready = !st.settling && tiles.length > 0 && tiles.every(_loaded);
    if (ready || Date.now() - s.started >= STALE_MAX_MS) {
      s.el.remove();
      st.stale = null;
      return;
    }
    setTimeout(tick, 120);
  };
  setTimeout(tick, 120);
}

// The loaded tiles of the level being left become the stale layer, kept in the new level's world pixels: pixel q of the
// layer is at q * f + (ax, ay), g being the scale from the old level to the new. When nothing of the level being left
// had loaded, the older stale layer is kept and carried along instead.
function _staleT(st, g) {
  const layer = st.canvas.querySelector(".tk-map-tiles");
  const kept = [];
  for (const img of st.tiles.values()) {
    if (_loaded(img)) kept.push(img);
    else _cancelTile(img);
  }
  st.tiles.clear();
  const prev = st.stale?.el?.isConnected ? st.stale : null;
  if (!kept.length && prev) {
    prev.ax *= g;
    prev.ay *= g;
    prev.f *= g;
    prev.started = Date.now();
    return;
  }
  prev?.el.remove();
  st.stale = null;
  if (!kept.length) return;
  const el = document.createElement("div");
  el.className = "tk-map-stale";
  el.setAttribute("aria-hidden", "true");
  for (const img of kept) el.append(img);
  layer.before(el);
  st.stale = { el, f: g, ax: st.ox * g, ay: st.oy * g, started: Date.now() };
  _watchStale(st);
}

// Changes the tile level and keeps what is on screen where it is (the scale makes up for it).
function _levelTo(st, nz) {
  if (nz === st.z) return;
  const g = 2 ** (nz - st.z);
  _staleT(st, g);
  st.cx *= g;
  st.cy *= g;
  st.s /= g;
  st.z = nz;
  _anchor(st);
  st.settling = true;
}

function _settle(st, ms) {
  st.settling = true;
  clearTimeout(st.settleTimer);
  st.settleTimer = setTimeout(() => {
    st.settling = false;
    _render(st);
  }, ms);
}

// A tile the server could not give right away (busy, slow upstream) is asked again a few times, then left blank. A
// failed tile is hidden (tk-map-broken) and shown again when a later try loads.
function _retryTile(img, base, max = TILE_RETRIES.length) {
  if (img.dataset.cancelled) return;
  const tries = Number(img.dataset.tries || 0);
  if (tries >= Math.min(max, TILE_RETRIES.length)) return;
  img.dataset.tries = String(tries + 1);
  setTimeout(() => {
    if (img.dataset.cancelled || !img.isConnected) return;
    img.src = `${base}&r=${tries + 1}`;
  }, TILE_RETRIES[tries]);
}

// Across the date line the centre comes back into the world; the tiles on screen keep their place under their new keys,
// so nothing is downloaded again.
function _wrap(st, d) {
  st.cx += d;
  st.ox += d;
  if (st.drag) st.drag.cx += d;
  if (st.panim) {
    st.panim.sx += d;
    st.panim.tx += d;
  }
  if (st.zanim) st.zanim.wx += d / 2 ** st.z;
  if (st.stale) st.stale.ax += d;
  _wrapBack(st, d);
  const dt = Math.round(d / TILE);
  if (!st.tiles.size || !dt) return;
  const next = new Map();
  for (const [key, img] of st.tiles) {
    const [z, x, y] = key.split("/");
    next.set(`${z}/${Number(x) + dt}/${y}`, img);
  }
  st.tiles = next;
}

function _unbreak(e) {
  e.currentTarget.classList.remove("tk-map-broken");
}

function _renderTiles(st, w, h) {
  const layer = st.canvas.querySelector(".tk-map-tiles");
  const n = 2 ** st.z;
  const left = st.cx - w / (2 * st.s);
  const top = st.cy - h / (2 * st.s);
  const right = left + w / st.s;
  const bottom = top + h / st.s;
  const want = new Set();
  const missing = [];
  const y0 = Math.max(0, Math.floor(top / TILE));
  const y1 = Math.min(n - 1, Math.floor((bottom - 1) / TILE));
  for (let y = y0; y <= y1; y++) {
    for (let x = Math.floor(left / TILE); x <= Math.floor((right - 1) / TILE); x++) {
      const key = `${st.z}/${x}/${y}`;
      want.add(key);
      if (!st.tiles.has(key)) missing.push({ key, x, y });
    }
  }
  for (const [key, img] of st.tiles) {
    if (want.has(key) || (st.settling && _loaded(img))) continue;
    _cancelTile(img);
    st.tiles.delete(key);
  }
  _setTransform(layer, _layerT(st, w, h, true));
  if (st.settling || !missing.length) return;
  const cx = st.cx / TILE - 0.5;
  const cy = st.cy / TILE - 0.5;
  missing.sort((a, b) => (a.x - cx) ** 2 + (a.y - cy) ** 2 - ((b.x - cx) ** 2 + (b.y - cy) ** 2));
  for (const { key, x, y } of missing) {
    const img = document.createElement("img");
    img.alt = "";
    img.width = TILE;
    img.height = TILE;
    img.decoding = "async";
    img.draggable = false;
    const base = `${API}/tile?z=${st.z}&x=${((x % n) + n) % n}&y=${y}`;
    img.addEventListener("error", () => _retryTile(img, base));
    img.addEventListener("load", _unbreak);
    img.style.left = `${x * TILE - st.ox}px`;
    img.style.top = `${y * TILE - st.oy}px`;
    img.src = base;
    st.tiles.set(key, img);
    layer.append(img);
  }
}

// ---- Backdrop: the tiles of level z − 3 under everything (only a handful), asked for once the map rests and the
// current level's tiles are in. While zooming out they fill the margins the scaled-down level leaves; while the
// current tiles of a new area load, they show through. Kept while the map moves, made again when the settled level
// moved two levels or the view left them.
function _applyBack(st, w, h) {
  for (const b of [st.backOld, st.back]) {
    if (!b?.el.isConnected) continue;
    const g = 2 ** (st.z - b.z);
    const tx = (b.ox * g - st.cx) * st.s + w / 2;
    const ty = (b.oy * g - st.cy) * st.s + h / 2;
    _setTransform(b.el, `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${(g * st.s).toFixed(5)})`);
  }
}

function _dropBack(st) {
  for (const b of [st.backOld, st.back]) {
    if (!b) continue;
    for (const img of b.tiles.values()) _cancelTile(img);
    b.el.remove();
  }
  st.back = null;
  st.backOld = null;
}

function _wrapBack(st, d) {
  if (st.backOld) {
    for (const img of st.backOld.tiles.values()) _cancelTile(img);
    st.backOld.el.remove();
    st.backOld = null;
  }
  const b = st.back;
  if (!b) return;
  const shift = d / 2 ** (st.z - b.z);
  const dt = Math.round(shift / TILE);
  b.ox += shift;
  b.x0 += dt;
  b.x1 += dt;
  const next = new Map();
  for (const [key, img] of b.tiles) {
    const [z, x, y] = key.split("/");
    next.set(`${z}/${Number(x) + dt}/${y}`, img);
  }
  b.tiles = next;
}

const _moving = (st) => Boolean(st.zanim || st.panim || st.glide || st.gesture || st.pinch || st.drag);

// Called when the map comes to rest: once it has settled and the current level's tiles are in (or a moment has
// passed), the backdrop is checked and made again if needed. Moving again cancels the wait.
function _backSoon(st) {
  clearTimeout(st.backTimer);
  const started = Date.now();
  const tick = () => {
    st.backTimer = 0;
    if (!st.canvas.isConnected || _moving(st)) return;
    const loading = st.settling || [...st.tiles.values()].some((img) => !img.complete);
    if (loading && Date.now() - started < BACK_WAIT_MS) {
      st.backTimer = setTimeout(tick, BACK_POLL_MS);
      return;
    }
    _loadBack(st);
  };
  st.backTimer = setTimeout(tick, BACK_POLL_MS);
}

function _loadBack(st) {
  const { w, h } = _dims(st);
  if (!w || !h || st.s !== 1) return;
  const v = { cx: st.cx, cy: st.cy, w, h, z: st.z };
  if (st.back && !_backStale(st.back, v)) return;
  const bz = Math.max(MIN_ZOOM, st.z - BACK_LEVELS);
  const range = bz < st.z ? _backRange(v, bz, BACK_MAX) : null;
  if (!range) {
    _dropBack(st);
    return;
  }
  let b = st.back?.z === bz ? st.back : null;
  if (!b) {
    const el = document.createElement("div");
    el.className = "tk-map-under";
    el.setAttribute("aria-hidden", "true");
    if (st.back?.el.isConnected) {
      // The one being replaced stays under the new one until its tiles are in.
      if (st.backOld) for (const img of st.backOld.tiles.values()) _cancelTile(img);
      st.backOld?.el.remove();
      st.backOld = st.back;
      st.back.el.after(el);
    } else {
      st.canvas.querySelector(".tk-map-stale, .tk-map-tiles")?.before(el);
    }
    b = { el, z: bz, ox: range.x0 * TILE, oy: range.y0 * TILE, tiles: new Map() };
    st.back = b;
  }
  Object.assign(b, { forZ: st.z, k: range.k, x0: range.x0, x1: range.x1, y0: range.y0, y1: range.y1 });
  const n = 2 ** bz;
  const want = new Set();
  const missing = [];
  for (let y = range.y0; y <= range.y1; y++) {
    for (let x = range.x0; x <= range.x1; x++) {
      const key = `${bz}/${x}/${y}`;
      want.add(key);
      if (!b.tiles.has(key)) missing.push({ key, x, y });
    }
  }
  for (const [key, img] of b.tiles) {
    if (want.has(key)) continue;
    _cancelTile(img);
    b.tiles.delete(key);
  }
  const g = 2 ** (st.z - bz);
  const cx = st.cx / g / TILE - 0.5;
  const cy = st.cy / g / TILE - 0.5;
  missing.sort((p, q) => (p.x - cx) ** 2 + (p.y - cy) ** 2 - ((q.x - cx) ** 2 + (q.y - cy) ** 2));
  for (const { key, x, y } of missing) {
    const img = document.createElement("img");
    img.alt = "";
    img.width = TILE;
    img.height = TILE;
    img.decoding = "async";
    img.draggable = false;
    img.setAttribute("fetchpriority", "low");
    const base = `${API}/tile?z=${bz}&x=${((x % n) + n) % n}&y=${y}`;
    img.addEventListener("error", () => _retryTile(img, base, 1));
    img.addEventListener("load", _unbreak);
    img.style.left = `${x * TILE - b.ox}px`;
    img.style.top = `${y * TILE - b.oy}px`;
    img.src = base;
    b.tiles.set(key, img);
    b.el.append(img);
  }
  _applyBack(st, w, h);
  if (st.backOld) _watchBackOld(st);
}

function _watchBackOld(st) {
  const started = Date.now();
  const tick = () => {
    const old = st.backOld;
    if (!old) return;
    const tiles = [...(st.back?.tiles.values() || [])];
    if (tiles.every((img) => img.complete) || Date.now() - started >= STALE_MAX_MS) {
      for (const img of old.tiles.values()) _cancelTile(img);
      old.el.remove();
      st.backOld = null;
      return;
    }
    setTimeout(tick, 200);
  };
  setTimeout(tick, 200);
}

const MARKS = ".tk-map-pins > [data-lat], .tk-map-marks > [data-lat], .tk-map-inview > [data-lat], .tk-map-pop > [data-lat]";
const LAYERS = ".tk-map-pins, .tk-map-marks, .tk-map-inview, .tk-map-pop";
const _marks = new WeakMap();

// Where a mark is in the world, in zoom-0 pixels, read from its data-lat/data-lon once (and again when they change).
function _markAt(el) {
  const lat = el.dataset.lat;
  const lon = el.dataset.lon;
  const known = _marks.get(el);
  if (known && known.lat === lat && known.lon === lon) return known;
  const la = _toNum(lat);
  const lo = _toNum(lon);
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return null;
  const p = _project(la, lo, 0);
  const m = { lat, lon, x: p.x, y: p.y };
  _marks.set(el, m);
  if (el.style.left || el.style.top) {
    el.style.left = "";
    el.style.top = "";
  }
  return m;
}

// A mark's place relative to the layers' origin, on the copy of the world nearest the centre.
const _markXY = (st, m) => {
  const k = 2 ** st.z;
  const size = TILE * k;
  let x = m.x * k;
  if (x - st.cx > size / 2) x -= size;
  else if (st.cx - x > size / 2) x += size;
  return { x: (x - st.ox) * st.s, y: (m.y * k - st.oy) * st.s };
};

function _renderMarks(st, w, h) {
  const t = _layerT(st, w, h, false);
  for (const layer of st.canvas.querySelectorAll(LAYERS)) _setTransform(layer, t);
  for (const el of st.canvas.querySelectorAll(MARKS)) {
    const m = _markAt(el);
    if (!m) continue;
    const p = _markXY(st, m);
    _setTransform(el, `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`);
  }
}

function _renderLines(st, w, h) {
  if (!st.lines?.length || !st.linesBox) return;
  const g = st.canvas.querySelector(".tk-map-route > g");
  if (!g) return;
  const b = st.linesBox;
  const origin = _project(b.north, b.west, st.z);
  if (st.linesZ !== st.z) {
    for (const line of st.lines) {
      const d = _linePath(line.points, st.z, origin);
      for (const el of line.els) el.setAttribute("d", d);
    }
    st.linesZ = st.z;
  }
  const size = _size(st.z);
  const mid = (origin.x + _project(b.south, b.east, st.z).x) / 2;
  const x = mid - st.cx > size / 2 ? origin.x - size : st.cx - mid > size / 2 ? origin.x + size : origin.x;
  const t = `translate(${((x - st.cx) * st.s + w / 2).toFixed(1)} ${((origin.y - st.cy) * st.s + h / 2).toFixed(1)})${st.s === 1 ? "" : ` scale(${st.s.toFixed(5)})`}`;
  if (g.getAttribute("transform") !== t) g.setAttribute("transform", t);
}

function _renderScale(st) {
  const bar = st.canvas.querySelector(".tk-map-scalebar");
  const text = st.canvas.querySelector(".tk-map-scaletxt");
  if (!bar || !text) return;
  const { lat } = _unproject(st.cx, st.cy, st.z);
  const mpp = (156543.03392 * Math.cos(lat * RAD)) / 2 ** st.z / st.s;
  const raw = mpp * 90;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const meters = NICE.map((s) => s * magnitude).filter((m) => m <= raw).pop() || magnitude;
  const width = `${Math.round(meters / mpp)}px`;
  if (bar.style.width !== width) bar.style.width = width;
  if (st.scaleM === meters) return;
  st.scaleM = meters;
  text.textContent = _fmtDistance(meters, _lang(st.card));
}

function _syncLink(st) {
  const link = st.card.querySelector("[data-osm-link]");
  if (!link) return;
  const { lat, lon } = _unproject(st.cx, st.cy, st.z);
  const url = new URL(link.href);
  url.hash = `map=${st.z}/${lat.toFixed(5)}/${_wrapLon(lon).toFixed(5)}`;
  link.href = url.href;
}

function _render(st) {
  const { w, h } = _dims(st);
  if (!w || !h) return;
  if (st.lz !== st.z) {
    _staleT(st, 2 ** (st.z - st.lz));
    _anchor(st);
  }
  const size = _size(st.z);
  const cx = ((st.cx % size) + size) % size;
  if (cx !== st.cx) _wrap(st, cx - st.cx);
  const half = h / (2 * st.s);
  st.cy = size * st.s <= h ? size / 2 : _clamp(st.cy, half, size - half);
  _renderTiles(st, w, h);
  _applyBack(st, w, h);
  _applyStale(st, w, h);
  _renderLines(st, w, h);
  _renderMarks(st, w, h);
  _renderScale(st);
}

// One requestAnimationFrame loop per map: it steps whatever moves the map (zoom animation, pan animation, glide), then
// draws once.
function _schedule(st) {
  if (st.frame) return;
  st.frame = requestAnimationFrame((now) => {
    st.frame = 0;
    let more = false;
    if (st.zanim) more = _stepZoom(st, now) || more;
    if (st.panim) more = _stepPan(st, now) || more;
    if (st.glide) more = _stepGlide(st, now) || more;
    _render(st);
    _animClass(st);
    if (more) _schedule(st);
  });
}

function _animClass(st) {
  st.canvas.classList.toggle("tk-map-anim", Boolean(st.zanim || st.panim || st.glide || st.gesture || st.pinch || st.drag?.moved));
}

const _readView = () => {
  try {
    return _recentView(JSON.parse(sessionStorage.getItem(VIEW_KEY) || "null"), Date.now());
  } catch {
    return null;
  }
};

function _persist(st) {
  const { lat, lon } = _unproject(st.cx, st.cy, st.z);
  st.canvas.dataset.lat = lat.toFixed(6);
  st.canvas.dataset.lon = _wrapLon(lon).toFixed(6);
  st.canvas.dataset.zoom = String(st.z);
  _syncLink(st);
  if (st.card.dataset.view !== "tab") return;
  try {
    sessionStorage.setItem(VIEW_KEY, JSON.stringify({ lat: Number(lat.toFixed(6)), lon: Number(_wrapLon(lon).toFixed(6)), z: st.z, at: Date.now() }));
  } catch (err) {
    console.debug("[trankil-maps] view not kept", err?.name);
  }
}

const _visibleBox = (st) => {
  const { w, h } = _dims(st);
  const nw = _toWorld(st, _offsetLeft(st.card), 0);
  const se = _toWorld(st, w, h);
  const a = _unproject(nw.x, nw.y, st.z);
  const b = _unproject(se.x, se.y, st.z);
  return { west: a.lon, south: b.lat, east: b.lon, north: a.lat };
};

// The map came to rest.
function _moved(st) {
  _persist(st);
  _labels(st);
  _backSoon(st);
  const app = apps.get(st.card);
  if (app) _ivSchedule(app);
  _areaButton(st);
}

// "Search this area": for a search without a kind of place (the places in view cover those), on the results list, when
// the box is small enough for /places.
function _areaButton(st) {
  const button = st.card.querySelector(".tk-map-area");
  if (!button || !st.card.dataset.q) return;
  const app = apps.get(st.card);
  const box = _visibleBox(st);
  const view = app?.view.v;
  const listed = !view || view === "results" || view === "list";
  button.hidden = !listed || _ivHidesArea(app) || box.east - box.west > AREA_MAX_DEG || box.north - box.south > AREA_MAX_DEG;
}

const _anchorAt = (st, px, py) => {
  const p = _toWorld(st, px, py);
  const k = 2 ** -st.z;
  return { wx: p.x * k, wy: p.y * k };
};

// Puts the view at zoom zf (fractional) with the world point (wx, wy), in zoom-0 pixels, under the screen point
// (px, py). The tile level follows once zf is a whole level away from it, so the scale stays between ½ and 2.
function _zoomAt(st, zf, px, py, wx, wy) {
  const z = _clamp(zf, MIN_ZOOM, st.maxZ);
  if (Math.abs(z - st.z) >= 1) _levelTo(st, _clamp(Math.round(z), MIN_ZOOM, st.maxZ));
  st.s = 2 ** (z - st.z);
  const k = 2 ** st.z;
  const { w, h } = _dims(st);
  st.cx = wx * k - (px - w / 2) / st.s;
  st.cy = wy * k - (py - h / 2) / st.s;
}

function _holdInview(st) {
  const app = apps.get(st.card);
  if (app) _ivHold(app);
}

// An animated zoom to `to` around the screen point (px, py) (or the given world anchor). Called again while it runs,
// it starts from where the view is: a wheel step during an animation retargets it.
function _zoomAnim(st, to, px, py, ms = ZOOM_MS, anchor = null) {
  const target = _clamp(to, MIN_ZOOM, st.maxZ);
  const a = anchor || _anchorAt(st, px, py);
  st.panim = null;
  st.glide = null;
  clearTimeout(st.gesture);
  st.gesture = 0;
  _holdInview(st);
  clearTimeout(st.settleTimer);
  st.settling = true;
  if (_reduced() || ms <= 0) {
    st.zanim = null;
    _zoomAt(st, target, px, py, a.wx, a.wy);
    _zoomDone(st);
    _schedule(st);
    return;
  }
  st.zanim = { from: _ez(st), to: target, px, py, wx: a.wx, wy: a.wy, t0: performance.now(), ms };
  _animClass(st);
  _schedule(st);
}

function _stepZoom(st, now) {
  const a = st.zanim;
  const k = (now - a.t0) / a.ms;
  _zoomAt(st, k >= 1 ? a.to : a.from + (a.to - a.from) * _easeOut(k), a.px, a.py, a.wx, a.wy);
  if (k < 1) return true;
  st.zanim = null;
  _zoomDone(st);
  return false;
}

// The zoom comes to rest on a whole level: its tiles are asked for a moment later, unless the visitor zooms on.
function _zoomDone(st) {
  const nz = _clamp(Math.round(_ez(st)), MIN_ZOOM, st.maxZ);
  if (nz !== st.z) _levelTo(st, nz);
  st.s = 1;
  _settle(st, _reduced() ? SETTLE_MS : ANIM_SETTLE_MS);
  _animClass(st);
  _moved(st);
}

// One whole level in or out (wheel notch, buttons, double click, keys), animated. Steps pile up while it runs, a few
// levels ahead at most.
function _zoomStep(st, dir, px, py) {
  const { w, h } = _dims(st);
  const ez = _ez(st);
  const base = st.zanim ? st.zanim.to : Math.round(ez);
  const to = _clamp(base + dir, Math.max(MIN_ZOOM, Math.floor(ez) - WHEEL_AHEAD), Math.min(st.maxZ, Math.ceil(ez) + WHEEL_AHEAD));
  if (!st.zanim && Math.abs(to - ez) < 1e-6) return;
  _zoomAnim(st, to, px ?? w / 2, py ?? h / 2);
}

// A trackpad zooms continuously while the gesture lasts; when no event came for a moment, the view settles on the
// nearest whole level.
function _zoomBy(st, dz, px, py) {
  st.zanim = null;
  st.panim = null;
  st.glide = null;
  _holdInview(st);
  clearTimeout(st.settleTimer);
  st.settling = true;
  const a = _anchorAt(st, px, py);
  _zoomAt(st, _ez(st) + dz, px, py, a.wx, a.wy);
  clearTimeout(st.gesture);
  st.gesture = setTimeout(() => {
    st.gesture = 0;
    _snap(st, px, py);
  }, GESTURE_END_MS);
  _animClass(st);
  _schedule(st);
}

function _snap(st, px, py) {
  const { w, h } = _dims(st);
  const ez = _ez(st);
  const to = _clamp(Math.round(ez), MIN_ZOOM, st.maxZ);
  if (Math.abs(to - ez) < 1e-3) {
    _zoomDone(st);
    _schedule(st);
    return;
  }
  _zoomAnim(st, to, px ?? w / 2, py ?? h / 2, SNAP_MS);
}

function _panTo(st, x, y) {
  _halt(st, false);
  if (_reduced()) {
    st.cx = x;
    st.cy = y;
    _render(st);
    _moved(st);
    return;
  }
  st.panim = { sx: st.cx, sy: st.cy, tx: x, ty: y, t0: performance.now() };
  _animClass(st);
  _schedule(st);
}

function _stepPan(st, now) {
  const a = st.panim;
  const k = (now - a.t0) / PAN_MS;
  const e = _easeOut(k);
  st.cx = a.sx + (a.tx - a.sx) * e;
  st.cy = a.sy + (a.ty - a.sy) * e;
  if (k < 1) return true;
  st.panim = null;
  _moved(st);
  return false;
}

// A drag let go at speed glides on and slows down (×0.9 a frame), until under half a pixel a frame.
function _glideFrom(st) {
  const v = _reduced() ? null : _glideVelocity(st.samples, performance.now());
  st.samples = [];
  if (!v || Math.hypot(v.vx, v.vy) < 1) return false;
  st.glide = { vx: v.vx, vy: v.vy, last: performance.now() };
  _animClass(st);
  _schedule(st);
  return true;
}

function _stepGlide(st, now) {
  const g = st.glide;
  const frames = _clamp((now - g.last) / FRAME_MS, 0, 4);
  g.last = now;
  st.cx -= (g.vx * frames) / st.s;
  st.cy -= (g.vy * frames) / st.s;
  const decay = GLIDE_DECAY ** frames;
  g.vx *= decay;
  g.vy *= decay;
  if (Math.hypot(g.vx, g.vy) >= GLIDE_MIN) return true;
  st.glide = null;
  _moved(st);
  return false;
}

// Stops what moves the map: a glide or a pan stop where they are, a zoom lands on its target at once (a gesture on
// the nearest level).
function _halt(st, rest = true) {
  const coasting = rest && Boolean(st.glide || st.panim);
  st.glide = null;
  st.panim = null;
  if (st.gesture) {
    clearTimeout(st.gesture);
    st.gesture = 0;
  }
  if (st.zanim) {
    const a = st.zanim;
    st.zanim = null;
    _zoomAt(st, a.to, a.px, a.py, a.wx, a.wy);
    _zoomDone(st);
  } else if (st.s !== 1) {
    const { w, h } = _dims(st);
    const a = _anchorAt(st, w / 2, h / 2);
    _zoomAt(st, Math.round(_ez(st)), w / 2, h / 2, a.wx, a.wy);
    _zoomDone(st);
  } else if (coasting) {
    _moved(st);
  }
  _animClass(st);
}

// An animated move to a level and centre (fitting a route or a place): a zoom around the one point that stays still on
// screen, or a pan when the level stays. Too far away, it jumps.
function _flyTo(st, z1, cx1, cy1) {
  _halt(st);
  if (z1 === st.z) {
    _panTo(st, cx1, cy1);
    return;
  }
  const { w, h } = _dims(st);
  const s1 = 2 ** (z1 - st.z);
  const piv = _pivot({ x: st.cx, y: st.cy }, 1, { x: cx1 / s1, y: cy1 / s1 }, s1);
  const px = w / 2 + (piv.x - st.cx);
  const py = h / 2 + (piv.y - st.cy);
  if (_reduced() || !w || Math.abs(px - w / 2) > FLY_MAX_SCREENS * w || Math.abs(py - h / 2) > FLY_MAX_SCREENS * h) {
    _jumpTo(st, z1, cx1, cy1);
    return;
  }
  const k = 2 ** -st.z;
  _zoomAnim(st, z1, px, py, FLY_MS, { wx: piv.x * k, wy: piv.y * k });
}

function _jumpTo(st, z1, cx1, cy1) {
  _levelTo(st, z1);
  st.s = 1;
  st.cx = cx1;
  st.cy = cy1;
  _anchor(st);
  clearTimeout(st.settleTimer);
  st.settling = false;
  _render(st);
  _moved(st);
}

function _frame(st, b, maxZoom = FIT_MAX_ZOOM) {
  if (!st || !b) return;
  _halt(st);
  const target = { ...st };
  if (!_fitTo(target, b, maxZoom)) return;
  _flyTo(st, target.z, target.cx, target.cy);
}

function _centerOn(st, lat, lon, minZoom = 0) {
  _halt(st);
  const z = Math.max(st.z, Math.min(minZoom, st.maxZ));
  const offset = _offsetLeft(st.card);
  const p = _project(lat, lon, z);
  _flyTo(st, z, p.x - offset / 2, p.y);
}

function _revealPoint(st, lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
  _halt(st);
  const { w, h } = _dims(st);
  const offset = _offsetLeft(st.card);
  const p = _project(lat, lon, st.z);
  const q = _toScreen(st, p.x, p.y);
  if (q.x > offset + 40 && q.x < w - 72 && q.y > 72 && q.y < h - 24) return;
  if (Math.abs(q.x - w / 2) > w * 3 || Math.abs(q.y - h / 2) > h * 3) {
    _centerOn(st, lat, lon, FOCUS_ZOOM);
    return;
  }
  _panTo(st, p.x - offset / 2, p.y);
}

function _reveal(st, el) {
  _revealPoint(st, Number(el.dataset.lat), Number(el.dataset.lon));
}

// ---- Markers and their names ----
const LABEL_H = 16;
const _labelWidths = new WeakMap();
const _icons = new WeakMap();

const _iconSet = (card) => {
  let set = _icons.get(card);
  if (!set) {
    set = new Set([...card.querySelectorAll(".tk-map-sprite symbol[id^='tk-ic-']")].map((s) => s.id.slice(6)));
    _icons.set(card, set);
  }
  return set;
};

const _iconKey = (card, raw) => (_iconSet(card).has(String(raw ?? "")) ? String(raw) : "place");
const _groupKey = (raw) => (GROUPS.includes(raw) ? raw : "generic");
const _glyph = (icon) => `<svg class="tk-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#tk-ic-${icon}"/></svg>`;
const DROP =
  '<svg class="tk-map-drop" viewBox="0 0 30 40" aria-hidden="true" focusable="false"><path d="M15 39C15 39 2 23.5 2 14a13 13 0 0 1 26 0c0 9.5-13 25-13 25z"/></svg>';
const _mkHtml = (icon, drop = true) => `<span class="tk-map-mk" aria-hidden="true">${drop ? DROP : ""}${_glyph(icon)}</span>`;

function _labelWidth(label) {
  const known = _labelWidths.get(label);
  if (known) return known;
  const w = label.offsetWidth;
  if (w) _labelWidths.set(label, w);
  return w || Math.min(180, label.textContent.length * 7);
}

// Names beside markers, never over another marker or name: the selected place first, then the results in their order,
// then the places in view (from zoom 16). Recomputed when the view comes to rest and when markers change.
function _labels(st) {
  const { w, h } = _dims(st);
  if (!w || !h || st.s !== 1) return;
  const ivOn = st.z >= IV_LABEL_ZOOM;
  st.canvas.classList.toggle("tk-map-ivl", ivOn);
  const pins = [...st.canvas.querySelectorAll(".tk-map-pins > .tk-map-pin:not([hidden])")];
  pins.sort((a, b) => Number(b.classList.contains("tk-on")) - Number(a.classList.contains("tk-on")));
  const ivs = ivOn ? [...st.canvas.querySelectorAll(".tk-map-inview > .tk-map-iv:not([hidden])")] : [];
  const tx = st.ox - st.cx + w / 2;
  const ty = st.oy - st.cy + h / 2;
  const items = [];
  const labels = [];
  for (const el of [...pins, ...ivs]) {
    const m = _markAt(el);
    if (!m) continue;
    const p = _markXY(st, m);
    const x = p.x + tx;
    const y = p.y + ty;
    if (x < -240 || x > w + 40 || y < -60 || y > h + 60) continue;
    const weak = el.classList.contains("tk-map-iv");
    const on = !weak && el.classList.contains("tk-on");
    const r = weak ? 9.5 : 13;
    const lx = on ? 19 : weak ? 12 : 16;
    const ly = on ? -26 : 0;
    const label = el.querySelector(".tk-map-label");
    const lw = label?.textContent ? _labelWidth(label) : 0;
    items.push({
      mark: on ? [x - 15, y - 40, x + 15, y] : [x - r, y - r, x + r, y + r],
      label: lw ? [x + lx, y + ly - LABEL_H / 2, x + lx + lw, y + ly + LABEL_H / 2] : null,
      weak,
    });
    labels.push(label);
  }
  const show = _placeLabels(items);
  labels.forEach((label, i) => label?.classList.toggle("tk-map-lhide", !show[i]));
}

function _pinsChanged(card) {
  const st = states.get(card);
  if (!st) return;
  const app = apps.get(card);
  if (app) _ivRender(app, false);
  _render(st);
  _labels(st);
}

const _index = (raw) => (/^\d{1,3}$/.test(String(raw)) ? String(raw) : null);

function _select(card, raw, { reveal = false, scroll = false } = {}) {
  const i = _index(raw);
  if (i === null) return;
  for (const el of card.querySelectorAll(".tk-map-row[data-i], .tk-map-pin[data-i]")) {
    const on = el.dataset.i === i;
    el.classList.toggle("tk-on", on);
    el.setAttribute("aria-pressed", on ? "true" : "false");
  }
  for (const detail of card.querySelectorAll(".tk-map-detail")) detail.hidden = detail.dataset.i !== i;
  if (scroll) card.querySelector(`.tk-map-row[data-i="${i}"]`)?.scrollIntoView({ block: "nearest" });
  const st = states.get(card);
  const pin = card.querySelector(`.tk-map-pin[data-i="${i}"]`);
  if (st) _labels(st);
  if (reveal && st && pin) _reveal(st, pin);
  const link = card.querySelector("[data-maps-link]");
  const osm = card.querySelector(`.tk-map-item[data-i="${i}"]`)?.dataset.osm;
  if (link && _isOsm(osm)) {
    const url = new URL(link.getAttribute("href"), location.href);
    url.hash = `place=${osm}`;
    link.setAttribute("href", `${url.pathname}${url.search}${url.hash}`);
  }
}

function _applyFilters(card) {
  const open = card.querySelector('[data-filter="open"]')?.classList.contains("tk-on");
  const walk = card.querySelector('[data-filter="walk"]')?.classList.contains("tk-on");
  let first = null;
  let lostSelection = false;
  for (const item of card.querySelectorAll(".tk-map-item[data-i]")) {
    const hide = Boolean((open && item.dataset.open !== "1") || (walk && !(Number(item.dataset.walk) <= WALK_LIMIT)));
    item.hidden = hide;
    const pin = card.querySelector(`.tk-map-pin[data-i="${item.dataset.i}"]`);
    if (pin) pin.hidden = hide;
    if (!hide && first === null) first = item.dataset.i;
    if (hide && item.querySelector(".tk-map-row.tk-on")) lostSelection = true;
  }
  if (lostSelection && first !== null) _select(card, first, { reveal: true });
  const st = states.get(card);
  if (st) _labels(st);
}

function _hover(card, raw, osm = "") {
  const i = _index(raw);
  for (const pin of card.querySelectorAll(".tk-map-pin, .tk-map-iv")) {
    pin.classList.toggle("tk-map-hover", (i !== null && pin.dataset.i === i) || (Boolean(osm) && pin.dataset.osm === osm));
  }
}

// The search again, in the visible part of the map ("Search this area"), or in a given box for another text.
async function _searchArea(card, button, { q = "", box = null } = {}) {
  const st = states.get(card);
  if (!st) return false;
  const b = box || _visibleBox(st);
  const params = new URLSearchParams({
    q: q || card.dataset.q || "",
    bbox: [_wrapLon(b.west), b.south, _wrapLon(b.east), b.north].map((v) => v.toFixed(5)).join(","),
    lang: _lang(card) || "en",
  });
  if (card.dataset.ref && !q) params.set("ref", card.dataset.ref);
  if (card.dataset.geo) params.set("geo", card.dataset.geo);
  card.setAttribute("aria-busy", "true");
  if (button) button.disabled = true;
  try {
    const res = await fetch(`${API}/places?${params}`, { headers: { Accept: "application/json" } });
    const data = res.ok ? await res.json() : null;
    if (!data?.ok) return false;
    card.querySelector(".tk-map-list").innerHTML = data.rows;
    card.querySelector(".tk-map-pins").innerHTML = data.pins;
    card.querySelector(".tk-map-details").innerHTML = data.details;
    if (button) button.hidden = true;
    if (q) {
      card.dataset.q = q;
      delete card.dataset.ref;
      card.querySelector(".tk-map-ref")?.remove();
    }
    _pinsChanged(card);
    _applyFilters(card);
    const first = card.querySelector(".tk-map-item:not([hidden])");
    if (first) _select(card, first.dataset.i);
    _listChanged(card);
    return true;
  } catch (err) {
    console.debug("[trankil-maps] area search failed", err);
    return false;
  } finally {
    card.removeAttribute("aria-busy");
    if (button) button.disabled = false;
  }
}

function _youDot(st, lat, lon) {
  let dot = st.canvas.querySelector(".tk-map-you");
  if (!dot) {
    dot = document.createElement("span");
    dot.className = "tk-map-you";
    dot.setAttribute("role", "img");
    dot.setAttribute("aria-label", st.canvas.dataset.you || "");
    st.canvas.querySelector(".tk-map-marks")?.append(dot);
  }
  dot.dataset.lat = String(lat);
  dot.dataset.lon = String(lon);
}

function _locate(card, button) {
  const st = states.get(card);
  if (!st || !navigator.geolocation) return;
  button.setAttribute("aria-busy", "true");
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      button.removeAttribute("aria-busy");
      const { latitude: lat, longitude: lon } = pos.coords;
      _youDot(st, lat, lon);
      _centerOn(st, lat, lon, FOCUS_ZOOM);
      _render(st);
    },
    (err) => {
      button.removeAttribute("aria-busy");
      console.debug("[trankil-maps] location unavailable", err?.code);
    },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
  );
}

const _resizer =
  typeof ResizeObserver === "function"
    ? new ResizeObserver((entries) => {
        for (const entry of entries) {
          const st = states.get(entry.target.closest(ROOT));
          if (!st) continue;
          _measure(st);
          if (!st.fitted) _fit(st);
          _render(st);
          _labels(st);
          _backSoon(st);
        }
      })
    : null;

function _setup(card) {
  const canvas = card.querySelector(".tk-map-canvas");
  if (!canvas || states.has(card)) return;
  card.dataset.ready = "1";
  const maxZ = _clamp(Number(canvas.dataset.maxZoom) || 19, MIN_ZOOM, 20);
  const z = _clamp(Number(canvas.dataset.zoom) || POINT_ZOOM, MIN_ZOOM, maxZ);
  const p = _project(Number(canvas.dataset.lat) || 0, Number(canvas.dataset.lon) || 0, z);
  if (!canvas.querySelector(".tk-map-inview")) {
    const under = document.createElement("div");
    under.className = "tk-map-inview";
    canvas.querySelector(".tk-map-marks")?.before(under);
    const over = document.createElement("div");
    over.className = "tk-map-pop";
    canvas.querySelector(".tk-map-pins")?.after(over);
  }
  const st = {
    card,
    canvas,
    z,
    maxZ,
    cx: p.x,
    cy: p.y,
    s: 1,
    ox: 0,
    oy: 0,
    lz: z,
    w: 0,
    h: 0,
    tiles: new Map(),
    stale: null,
    back: null,
    backOld: null,
    backTimer: 0,
    fitted: false,
    pointers: new Map(),
    drag: null,
    pinch: null,
    samples: [],
    frame: 0,
    zanim: null,
    panim: null,
    glide: null,
    gesture: 0,
    settling: false,
    settleTimer: 0,
    scaleM: 0,
    lines: [],
    linesBox: null,
    linesZ: null,
    press: 0,
    pressedAt: 0,
    swallowClick: false,
  };
  states.set(card, st);
  if (!navigator.geolocation) card.querySelector('[data-act="locate"]')?.setAttribute("hidden", "");
  // A bare kind of place ("restaurant") is looked for where the visitor last left the map, when that's recent.
  const kept = card.dataset.areaQ && card.dataset.view === "tab" ? _readView() : null;
  if (kept) {
    st.z = _clamp(kept.z, MIN_ZOOM, maxZ);
    const at = _project(kept.lat, kept.lon, st.z);
    st.cx = at.x;
    st.cy = at.y;
    st.fitted = true;
  } else {
    _fit(st);
  }
  _anchor(st);
  _render(st);
  _persist(st);
  _labels(st);
  _backSoon(st);
  if (_resizer) {
    _resizer.observe(canvas);
    observed.add(canvas);
  }
  _appSetup(card);
  if (kept) void _areaFromView(card);
}

// On the Maps tab the map is fixed under the tab bar and fills the rest of the screen: measure where the bar ends.
function _pin(card) {
  if (card.dataset.view !== "tab" || !card.isConnected) return;
  if (window.scrollY) window.scrollTo(0, 0);
  const bar = document.getElementById("results-tabs");
  const top = bar ? bar.getBoundingClientRect().bottom : card.parentElement?.getBoundingClientRect().top || 0;
  card.style.setProperty("--tk-maps-top", `${Math.max(0, Math.round(top))}px`);
}

// ---- Map overlay: route lines, ends, step and stop dots ----
function _overlay(st) {
  let svg = st.canvas.querySelector(".tk-map-route");
  if (!svg) {
    svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "tk-map-route");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.append(document.createElementNS(SVG_NS, "g"));
    st.canvas.querySelector(".tk-map-tiles")?.after(svg);
  }
  return svg;
}

function _setLines(st, lines) {
  if (!st) return;
  st.lines = (lines || []).filter((line) => Array.isArray(line.points) && line.points.length > 1);
  st.linesZ = null;
  st.linesBox = st.lines.length ? _bboxOf(st.lines.flatMap((line) => line.points)) : null;
  if (!st.lines.length && !st.canvas.querySelector(".tk-map-route")) return;
  const svg = _overlay(st);
  const g = svg.firstChild;
  g.replaceChildren();
  svg.style.display = st.lines.length ? "" : "none";
  for (const line of st.lines) {
    const make = (cls) => {
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("class", cls);
      g.append(path);
      return path;
    };
    line.els = [];
    if (line.kind !== "walk" && line.kind !== "outline") line.els.push(make("tk-r-case"));
    const main = make(`tk-r-${line.kind}`);
    if (line.color) main.style.stroke = line.color;
    line.els.push(main);
    if (line.kind === "alt") {
      const hit = make("tk-r-hit");
      hit.dataset.alt = String(line.alt);
      line.els.push(hit);
    }
  }
  _render(st);
}

function _mark(st, cls, at, html = "", attrs = {}) {
  const marks = st?.canvas.querySelector(".tk-map-marks");
  const p = _point(at);
  if (!marks || !p) return null;
  const el = document.createElement("span");
  el.className = cls;
  el.dataset.lat = String(p[0]);
  el.dataset.lon = String(p[1]);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.innerHTML = html;
  marks.append(el);
  return el;
}

function _clearMarks(st, selector) {
  for (const el of st?.canvas.querySelectorAll(selector) || []) el.remove();
}

const PIN_SVG =
  '<svg viewBox="0 0 30 40" aria-hidden="true" focusable="false"><path d="M15 39C15 39 2 23.5 2 14a13 13 0 0 1 26 0c0 9.5-13 25-13 25z"/><circle cx="15" cy="14" r="5"/></svg>';

// ---- App (Maps tab only): views Results → Place → Directions, kept in the browser's history ----
const apps = new WeakMap();
let _pending = null;
let _uid = 0;

try {
  const fromState = history.state?.tkMaps && typeof history.state.tkMaps === "object" ? history.state.tkMaps : null;
  const view = fromState || _parseHash(location.hash);
  if (view) _pending = { base: fromState ? fromState.base : _baseKey(null, location.search), view, at: Date.now() };
} catch {
  _pending = null;
}

const ICON = {
  directions: '<path d="M12 2.5l9.5 9.5-9.5 9.5L2.5 12z"/><path d="M9 14.5V12a1 1 0 0 1 1-1h5M13 8.5l2 2.5-2 2.5"/>',
  saved: '<path d="M6.5 3.5h11v17l-5.5-4-5.5 4z"/>',
  share: '<circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 13.3l7.4 4.4M15.7 6.3l-7.4 4.4"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  phone: '<path d="M5 4h3.5l1.8 4.6-2.2 1.4a11 11 0 0 0 5.9 5.9l1.4-2.2L20 15.5V19a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  menu: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2 0-3.5 2.5-3.5 6.5V13H17"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6 8.5-6"/>',
  swap: '<path d="M8 4v16M8 4L4.5 7.5M8 4l3.5 3.5M16 20V4M16 20l-3.5-3.5M16 20l3.5-3.5"/>',
  locate: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  car: '<path d="M4.5 16.5v-4.2L6.6 7h10.8l2.1 5.3v4.2zM4.5 16.5V19M19.5 16.5V19M4.5 12.5h15"/><circle cx="8" cy="14.5" r="0.6"/><circle cx="16" cy="14.5" r="0.6"/>',
  bike: '<circle cx="5.5" cy="16" r="3.5"/><circle cx="18.5" cy="16" r="3.5"/><path d="M5.5 16l4-7.5h5.5l3.5 7.5M9.5 8.5L8.5 6H6.5M15 8.5L12 16"/>',
  foot: '<circle cx="13" cy="4.5" r="1.8"/><path d="M9.5 21l2.2-6.2 2.8 2.7V21M8 12.5l2.5-4.5h3l2 3.5 2.5 1M11 8l-2.2 4.8"/>',
  transit: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 10.5h14M8.5 21l1.8-4M15.5 21l-1.8-4"/><circle cx="9" cy="13.8" r="0.6"/><circle cx="15" cy="13.8" r="0.6"/>',
  star: '<path d="M12 3.2l2.7 5.5 6 .9-4.4 4.2 1.1 6-5.4-2.8-5.4 2.8 1.1-6L3.3 9.6l6-.9z"/>',
  arrow: '<path d="M12 20V5M6.5 10.5L12 5l5.5 5.5"/>',
  uturn: '<path d="M8 20V9.5a4 4 0 0 1 8 0V14M12.5 10.5L16 14l3.5-3.5"/>',
  roundabout: '<circle cx="12" cy="9" r="4"/><path d="M12 13v8M14.8 6.2l2.7-2.7M14.5 3.5h3v3"/>',
  arrive: '<path d="M6 21V4h11l-2.2 4L17 12H6"/>',
  depart: '<circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="12" r="8"/>',
  alert: '<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  edit: '<path d="M4 20h4L19.5 8.5l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  chevL: '<path d="M15 18l-6-6 6-6"/>',
  chevR: '<path d="M9 6l6 6-6 6"/>',
};

const _svg = (path, size = 20) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${path}</svg>`;

const _s = (app, key, vars) => _interp(app.strings[key] ?? key, vars);
const _h = (app, key, vars) => _esc(_s(app, key, vars));
const _apiLang = (card) => (String(_lang(card) || "").toLowerCase().startsWith("fr") ? "fr" : "en");
const _durTpl = (app) => ({ hm: _s(app, "dur.hm"), h: _s(app, "dur.h"), m: _s(app, "dur.m") });
const _dur = (app, sec) => _fmtDuration(sec, _durTpl(app));
const _dist = (app, m) => (m !== null && m !== undefined && m !== "" && Number.isFinite(Number(m)) ? _fmtDistance(Math.round(Number(m)), app.lang) : "");
const _external = (href, inner, cls = "") => (href ? `<a${cls ? ` class="${cls}"` : ""} href="${_esc(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>` : "");
const _img = (src) => (_sameOrigin(src, location.origin) ? String(src) : "");
const _skeleton = (n = 3) => `<div class="tk-map-skels" aria-hidden="true">${'<span class="tk-map-skel"></span>'.repeat(n)}</div>`;
const _apps = () => [...document.querySelectorAll(TAB)].map((card) => apps.get(card)).filter(Boolean);
const _appOf = (el) => (el instanceof Element ? apps.get(el.closest(ROOT)) || null : null);
const _str = (v, max = 2000) => (typeof v === "string" ? v.slice(0, max) : "");
const _arr = (v) => (Array.isArray(v) ? v : []);
const _num0 = (v) => (v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

const _fmtTime = (app, iso, tz = "") => {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return "";
  const opts = { hour: "numeric", minute: "2-digit" };
  try {
    return new Intl.DateTimeFormat(app.lang, tz ? { ...opts, timeZone: tz } : opts).format(d);
  } catch {
    try {
      return new Intl.DateTimeFormat(app.lang, opts).format(d);
    } catch {
      return d.toISOString().slice(11, 16);
    }
  }
};

const _fmtDate = (app, iso) => {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(app.lang, { year: "numeric", month: "short", day: "numeric" }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
};

const _fmtNumber = (app, n, digits = 1) => {
  try {
    return new Intl.NumberFormat(app.lang, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
  } catch {
    return Number(n).toFixed(digits);
  }
};

function _announce(app, text) {
  if (!app.live) return;
  app.live.textContent = "";
  requestAnimationFrame(() => {
    app.live.textContent = text;
  });
}

function _toast(app, text, url = "") {
  app.panel.querySelector(".tk-map-toast")?.remove();
  const el = document.createElement("div");
  el.className = "tk-map-toast";
  el.setAttribute("role", "status");
  el.innerHTML = `<span>${_esc(text)}</span>${url ? `<input type="text" readonly value="${_esc(url)}" aria-label="${_h(app, "copyHint")}">` : ""}`;
  app.panel.append(el);
  const input = el.querySelector("input");
  if (input) {
    input.focus();
    input.select();
  }
  setTimeout(() => el.remove(), url ? TOAST_MS * 4 : TOAST_MS);
}

const _errorKind = (status, error) =>
  ERRORS.has(error) ? error : status === 429 ? "busy" : status === 404 ? "not-found" : status === 400 ? "bad-request" : status === 503 ? "busy" : "upstream";

async function _get(app, purpose, path, params, { cache = true } = {}) {
  const url = `${API}${path}?${new URLSearchParams(params)}`;
  if (cache && app.cache.has(url)) return app.cache.get(url);
  app.aborts.get(purpose)?.abort();
  const ctl = new AbortController();
  app.aborts.set(purpose, ctl);
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" }, signal: ctl.signal });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok || !data || data.ok !== true) return { ok: false, error: _errorKind(res.status, data?.error), code: typeof data?.error === "string" ? data.error : "" };
    const out = { ok: true, data };
    if (cache) {
      app.cache.set(url, out);
      if (app.cache.size > CACHE_MAX) app.cache.delete(app.cache.keys().next().value);
    }
    return out;
  } catch (err) {
    if (err?.name === "AbortError") return { ok: false, aborted: true };
    return { ok: false, error: "network" };
  } finally {
    if (app.aborts.get(purpose) === ctl) app.aborts.delete(purpose);
  }
}

const _errorHtml = (app, kind, act = "retry") =>
  `<div class="tk-map-error" role="alert"><p class="tk-p">${_h(app, `errors.${ERRORS.has(kind) ? kind : "upstream"}`)}</p>${
    kind === "disabled" || kind === "not-found" || kind === "bad-request" ? "" : `<button type="button" class="tk-map-act" data-app-act="${act}">${_h(app, "retry")}</button>`
  }</div>`;

const _readJson = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const _writeJson = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

const _savedList = () => {
  const list = _readJson(SAVED_KEY, []);
  return Array.isArray(list) ? list.filter((s) => s && _isOsm(s.osm) && _point(s.at)).slice(0, MAX_SAVED) : [];
};

function _appSetup(card) {
  if (apps.has(card) || card.dataset.view !== "tab" || card.dataset.mode !== "live") return;
  const panel = card.querySelector(".tk-map-panel");
  const shell = card.querySelector(".tk-map-app");
  if (!panel || !shell) return;
  let strings = {};
  try {
    strings = JSON.parse(panel.dataset.i18n || "{}") || {};
  } catch {
    strings = {};
  }
  const app = {
    id: ++_uid,
    card,
    panel,
    shell,
    st: states.get(card),
    body: shell.querySelector(".tk-map-appbody"),
    title: shell.querySelector(".tk-map-apptitle"),
    live: panel.querySelector(".tk-map-live"),
    strings,
    lang: _lang(card),
    api: _apiLang(card),
    features: new Set(String(card.dataset.features || "").split(/\s+/).filter(Boolean)),
    base: _baseKey(history.state, location.search),
    view: { v: "results" },
    lists: new Map(),
    listKey: "base",
    seeds: new Map(),
    cache: new Map(),
    aborts: new Map(),
    place: null,
    dir: null,
    retry: null,
    here: null,
    lightbox: null,
    sugg: null,
    suggTimer: 0,
    autocomplete: null,
    lastRow: null,
    closing: false,
    iv: { places: [], attribution: null, ok: new Set(), off: new Set(), timer: 0, retry: 0, key: "" },
  };
  apps.set(card, app);
  card.dataset.app = "results";
  _updateSavedCount(app);
  _ivSetup(app);
  _ivSchedule(app);
  const pending = _pending && Date.now() - _pending.at < PENDING_MS && (!_pending.base || _pending.base === app.base) ? _pending : null;
  if (pending) {
    _pending = null;
    _go(app, pending.view, { replace: true, depth: Number(pending.view.depth) || 0, focus: false });
    return;
  }
  const home = _isOsm(card.dataset.place) ? card.dataset.place : "";
  if (home) {
    const seed = _seedFromItem(app, card.querySelector(`.tk-map-item[data-osm="${home}"]`));
    if (seed) app.seeds.set(home, seed);
    _go(app, { v: "place", osm: home, home: 1 }, { replace: true, depth: 0, focus: false });
    return;
  }
  const to = _end(card.dataset.routeTo, card.dataset.routeToName, card.dataset.routeToOsm);
  if (to) {
    const from = _end(card.dataset.routeFrom, card.dataset.routeFromName);
    const mode = MODES.includes(card.dataset.routeMode) ? card.dataset.routeMode : "";
    _go(app, { v: "dir", mode, from, to }, { replace: true, depth: 0, focus: false });
  }
}

const _stateView = (state) => (state && state.tkMaps && typeof state.tkMaps === "object" ? state.tkMaps : null);

function _setHistory(app, view, { replace = false, depth } = {}) {
  const cur = _stateView(history.state);
  const mine = Boolean(cur && cur.base === app.base);
  const level = depth ?? (replace ? (mine ? cur.depth || 0 : 0) : mine ? (cur.depth || 0) + 1 : 1);
  const entry = { ...view, base: app.base, depth: level };
  const hash = view.v === "results" ? "" : _buildHash(view);
  const url = `${location.pathname}${location.search}${hash ? `#${hash}` : ""}`;
  const state = { ...(history.state || {}), tkMaps: entry };
  try {
    if (replace) history.replaceState(state, "", url);
    else history.pushState(state, "", url);
  } catch (err) {
    console.debug("[trankil-maps] history", err);
  }
  return entry;
}

function _go(app, view, opts = {}) {
  const entry = _setHistory(app, view, opts);
  _show(app, entry, opts);
}

function _back(app) {
  const cur = _stateView(history.state);
  if (cur && cur.base === app.base && cur.depth > 0) history.back();
  else _go(app, { v: "results" }, { replace: true, depth: 0 });
}

function _close(app) {
  const cur = _stateView(history.state);
  if (cur && cur.base === app.base && cur.depth > 0) {
    app.closing = true;
    history.go(-cur.depth);
  } else {
    _go(app, { v: "results" }, { replace: true, depth: 0 });
  }
}

function _onPop(app, view) {
  if (app.closing) {
    app.closing = false;
    if (view.v !== "results" && !view.home) {
      _go(app, { v: "results" }, { replace: true, depth: 0 });
      return;
    }
  }
  _show(app, view, { focus: true });
}

window.addEventListener(
  "popstate",
  (e) => {
    const view = _stateView(e.state);
    const app = _apps().find((a) => a.card.isConnected);
    if (app && view && view.base === app.base) {
      // Back from one of degoog's own overlays, pushed over the view on screen: degoog closes it.
      if (!app.closing && (Number(view.depth) || 0) === (Number(app.view.depth) || 0) && _buildHash(view) === _buildHash(app.view)) return;
      e.stopImmediatePropagation();
      _onPop(app, view);
      return;
    }
    if (app && !view && app.view.v !== "results" && !e.state?.degoogOverlay && _baseKey(e.state, location.search) === app.base) {
      e.stopImmediatePropagation();
      _onPop(app, { v: "results", depth: 0 });
      return;
    }
    if (view) _pending = { base: view.base, view, at: Date.now() };
  },
  true,
);

function _show(app, view, { focus = true } = {}) {
  const prev = app.view;
  app.view = view;
  app.retry = null;
  _closeHere(app);
  _closeLightbox(app, false);
  _closeSugg(app);
  for (const ctl of app.aborts.values()) ctl.abort();
  app.aborts.clear();
  const v = view.v;
  const inApp = v === "place" || v === "dir" || v === "saved";
  app.card.dataset.app = v;
  const bar = app.shell.querySelector(".tk-map-bar");
  if (bar) bar.hidden = Boolean(view.home);
  for (const el of app.card.querySelectorAll(".tk-map-head, .tk-map-list")) el.hidden = inApp;
  app.shell.hidden = !inApp && v !== "list";
  app.body.hidden = v === "list";
  const share = app.shell.querySelector('[data-app-act="share"]');
  if (share) share.hidden = v !== "dir" && v !== "list";
  if (v !== "dir") _clearRoute(app);
  if (v !== "place") _clearPlacePin(app);
  _ivFollow(app);
  if (v === "place") _showPlace(app, view, focus);
  else if (v === "dir") _showDir(app, view, focus);
  else if (v === "saved") _showSaved(app, focus);
  else if (v === "list") void _showNearby(app, view);
  else _showResults(app, prev, focus);
  if (app.st) _moved(app.st);
}

function _focus(el) {
  if (!el) return;
  try {
    el.focus({ preventScroll: true });
  } catch {
    el.focus();
  }
}

// ---- Results and nearby lists ----
const _snapshot = (app) => ({
  title: app.card.querySelector(".tk-map-head .tk-h")?.innerHTML || "",
  filters: app.card.querySelector(".tk-map-filters")?.outerHTML || "",
  rows: app.card.querySelector(".tk-map-list")?.innerHTML || "",
  pins: app.card.querySelector(".tk-map-pins")?.innerHTML || "",
  details: app.card.querySelector(".tk-map-details")?.innerHTML || "",
  q: app.card.dataset.q || "",
  ref: app.card.dataset.ref || "",
});

function _restoreList(app, snap) {
  const card = app.card;
  const head = card.querySelector(".tk-map-head");
  const h = head?.querySelector(".tk-h");
  if (h) h.innerHTML = snap.title;
  head?.querySelector(".tk-map-filters")?.remove();
  if (snap.filters && head) head.insertAdjacentHTML("beforeend", snap.filters);
  card.querySelector(".tk-map-list").innerHTML = snap.rows;
  card.querySelector(".tk-map-pins").innerHTML = snap.pins;
  card.querySelector(".tk-map-details").innerHTML = snap.details;
  if (snap.q) card.dataset.q = snap.q;
  else delete card.dataset.q;
  if (snap.ref) card.dataset.ref = snap.ref;
  else delete card.dataset.ref;
  _pinsChanged(card);
  _applyFilters(card);
}

function _listChanged(card) {
  const app = apps.get(card);
  if (app && app.listKey !== "base") app.lists.set(app.listKey, _snapshot(app));
}

function _useList(app, key) {
  if (app.listKey === key) return true;
  const snap = app.lists.get(key);
  if (!snap) return false;
  if (!app.listKey.startsWith("pending:")) app.lists.set(app.listKey, _snapshot(app));
  _restoreList(app, snap);
  app.listKey = key;
  return true;
}

function _showResults(app, prev, focus) {
  _useList(app, "base");
  app.title.textContent = "";
  if (!focus) return;
  const row = app.lastRow !== null ? app.card.querySelector(`.tk-map-row[data-i="${app.lastRow}"]`) : null;
  _focus(row || app.card.querySelector(".tk-map-head .tk-h"));
}

const _nearKey = (view) => `near:${view.near}@${_pair(view.around.at)}`;

async function _showNearby(app, view) {
  const key = _nearKey(view);
  app.title.textContent = "";
  if (_useList(app, key)) {
    _fitList(app, view.around.at);
    return;
  }
  if (!app.listKey.startsWith("pending:")) app.lists.set(app.listKey, _snapshot(app));
  app.listKey = `pending:${key}`;
  const card = app.card;
  const what = _s(app, `nearby.${view.near}`);
  const head = card.querySelector(".tk-map-head .tk-h");
  if (head) head.textContent = _s(app, "nearTitle", { what, place: view.around.name || _s(app, "here.point") });
  card.querySelector(".tk-map-filters")?.remove();
  const list = card.querySelector(".tk-map-list");
  list.innerHTML = `<li class="tk-map-empty">${_skeleton(4)}</li>`;
  card.querySelector(".tk-map-pins").innerHTML = "";
  card.querySelector(".tk-map-details").innerHTML = "";
  card.setAttribute("aria-busy", "true");
  _announce(app, _s(app, "loading"));
  const b = _boxAround(view.around.at, NEARBY_M);
  const params = {
    q: _s(app, `nearbyQ.${view.near}`),
    bbox: [b.west, b.south, b.east, b.north].map(_fixed).join(","),
    ref: _pair(view.around.at),
    lang: app.lang || "en",
  };
  if (card.dataset.geo) params.geo = card.dataset.geo;
  const out = await _get(app, "nearby", "/places", params);
  if (app.view !== view) return;
  card.removeAttribute("aria-busy");
  if (out.aborted) return;
  if (!out.ok) {
    list.innerHTML = `<li class="tk-map-empty">${_errorHtml(app, out.error)}</li>`;
    app.retry = () => void _showNearby(app, view);
    _announce(app, _s(app, `errors.${out.error}`));
    return;
  }
  list.innerHTML = out.data.rows || "";
  card.querySelector(".tk-map-pins").innerHTML = out.data.pins || "";
  card.querySelector(".tk-map-details").innerHTML = out.data.details || "";
  card.dataset.q = params.q;
  card.dataset.ref = params.ref;
  _setFilters(app);
  app.listKey = key;
  app.lists.set(key, _snapshot(app));
  _pinsChanged(card);
  _fitList(app, view.around.at);
  _announce(app, head?.textContent || "");
}

function _setFilters(app) {
  const card = app.card;
  card.querySelector(".tk-map-filters")?.remove();
  const filters = [
    card.querySelector('.tk-map-item[data-open="1"], .tk-map-item[data-open="0"]') ? `<button type="button" class="tk-chip" aria-pressed="false" data-filter="open">${_h(app, "filterOpen")}</button>` : "",
    card.querySelector(".tk-map-item[data-walk]") ? `<button type="button" class="tk-chip" aria-pressed="false" data-filter="walk">${_h(app, "filterWalk")}</button>` : "",
  ].join("");
  if (filters) card.querySelector(".tk-map-head")?.insertAdjacentHTML("beforeend", `<div class="tk-wrap tk-map-filters">${filters}</div>`);
}

// A search for a bare kind of place ("restaurant"), run again in the view the visitor left the map in this session.
async function _areaFromView(card, tries = 0) {
  const st = states.get(card);
  const q = _cleanName(card.dataset.areaQ);
  if (!st || q.length < 2) return;
  if (!_dims(st).w) {
    if (tries < 20) requestAnimationFrame(() => void _areaFromView(card, tries + 1));
    return;
  }
  const box = _visibleBox(st);
  const half = (AREA_MAX_DEG * 0.96) / 2;
  const wide = box.east - box.west > AREA_MAX_DEG || box.north - box.south > AREA_MAX_DEG;
  const c = { lat: (box.north + box.south) / 2, lon: (box.east + box.west) / 2 };
  const area = wide
    ? { west: c.lon - Math.min(half, (box.east - box.west) / 2), east: c.lon + Math.min(half, (box.east - box.west) / 2), south: c.lat - Math.min(half, (box.north - box.south) / 2), north: c.lat + Math.min(half, (box.north - box.south) / 2) }
    : box;
  const app = apps.get(card);
  if (app) _announce(app, _s(app, "loading"));
  const ok = await _searchArea(card, null, { q, box: area });
  if (!ok) {
    _frame(st, _bounds(st.canvas.dataset.fit));
    return;
  }
  const head = card.querySelector(".tk-map-head .tk-h");
  if (head) head.textContent = q[0].toLocaleUpperCase() + q.slice(1);
  if (app) {
    _setFilters(app);
    _announce(app, head?.textContent || "");
    if (wide) _fitList(app);
  }
  _moved(st);
}

function _fitList(app, around) {
  const st = app.st;
  if (!st) return;
  const points = [...app.card.querySelectorAll(".tk-map-pins > .tk-map-pin")].map((pin) => [Number(pin.dataset.lat), Number(pin.dataset.lon)]);
  if (around) points.push(around);
  _frame(st, _bboxOf(points));
}

function _nearby(app, key) {
  const place = app.place;
  const at = _point(place?.data?.place?.at) || _point(place?.seed?.at);
  if (!at || !NEARBY.includes(key)) return;
  _go(app, { v: "list", near: key, around: { at, name: _cleanName(place.data?.place?.name || place.seed?.name), osm: place.osm } });
}

// ---- Places in view: the other places of the searched kind around, from /inview once the map rests ----
const _ivKey = (app) => `${app.card.dataset.q || ""}|${app.card.dataset.kind || ""}`;
const _ivOn = (app) => Boolean(app && app.iv.ok.has(_ivKey(app)) && !app.iv.off.has(_ivKey(app)));
// A kind-of-place search (data-cat, from the server) leaves "Search this area" to the places in view from the start,
// unless /inview turned them off for it.
const _ivHidesArea = (app) =>
  Boolean(app && (_ivOn(app) || (app.card.dataset.cat === "1" && app.features.has("inview") && !app.iv.off.has(_ivKey(app)))));

const _readFollow = () => {
  try {
    return localStorage.getItem(FOLLOW_KEY) === "1";
  } catch {
    return false;
  }
};

function _ivSetup(app) {
  const list = app.card.querySelector(".tk-map-list");
  if (!app.features.has("inview") || !list || app.card.querySelector(".tk-map-follow")) return;
  list.insertAdjacentHTML(
    "afterend",
    `<ol class="tk-map-ivlist"></ol><label class="tk-map-follow" hidden><input type="checkbox" class="tk-map-followbox"${_readFollow() ? " checked" : ""}><span>${_h(app, "inview.follow")}</span></label>`,
  );
}

function _ivHold(app) {
  clearTimeout(app.iv.timer);
  clearTimeout(app.iv.retry);
  app.aborts.get("inview")?.abort();
}

const _ivWanted = (app) =>
  Boolean(app.st && app.features.has("inview") && (app.card.dataset.q || app.card.dataset.kind) && !app.iv.off.has(_ivKey(app)) && app.view.v !== "dir");

// Asked for 400 ms after the map stops, for the visible box and a margin, from zoom 13; the markers on screen stay
// until the answer replaces them.
function _ivSchedule(app) {
  _ivHold(app);
  if (app.iv.key !== _ivKey(app)) {
    app.iv.key = _ivKey(app);
    _ivClear(app);
  }
  if (!_ivWanted(app) || app.st.z < IV_MIN_ZOOM) {
    if (app.view.v !== "dir") _ivClear(app);
    _ivFollow(app);
    return;
  }
  app.iv.timer = setTimeout(() => void _ivLoad(app, false), IV_DELAY_MS);
}

async function _ivLoad(app, retrying) {
  const card = app.card;
  const key = _ivKey(app);
  const box = _ivBox(_visibleBox(app.st), IV_MARGIN, IV_MAX_DEG);
  if (!box) {
    _ivClear(app);
    return;
  }
  const params = { bbox: _bboxParam(box), lang: app.lang || "en" };
  if (card.dataset.q) params.q = card.dataset.q;
  if (card.dataset.kind) params.kind = card.dataset.kind;
  const out = await _get(app, "inview", "/inview", params);
  if (out.aborted || _ivKey(app) !== key) return;
  if (!out.ok) {
    if (out.code === "too-large") _ivClear(app);
    else if (out.error === "disabled") {
      app.iv.off.add(key);
      _ivClear(app);
      _areaButton(app.st);
    } else if ((out.error === "busy" || out.error === "quota") && !retrying) {
      app.iv.retry = setTimeout(() => void _ivLoad(app, true), IV_RETRY_MS);
    }
    _ivFollow(app);
    return;
  }
  if (out.data.unsupported) {
    app.iv.off.add(key);
    _ivClear(app);
    _ivFollow(app);
    _areaButton(app.st);
    return;
  }
  app.iv.ok.add(key);
  const icons = _iconSet(card);
  app.iv.places = _arr(out.data.places)
    .map((p) => _cleanIv(p, icons))
    .filter(Boolean)
    .slice(0, IV_MAX);
  app.iv.attribution = _attribution(out.data.attribution);
  _ivRender(app);
  _ivFollow(app);
  const area = card.querySelector(".tk-map-area");
  if (area) area.hidden = true;
}

function _ivClear(app) {
  if (!app.iv.places.length) return;
  app.iv.places = [];
  _ivRender(app);
}

function _ivMarker(p) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "tk-map-iv";
  el.tabIndex = -1;
  el.dataset.osm = p.osm;
  el.dataset.lat = String(p.at[0]);
  el.dataset.lon = String(p.at[1]);
  el.dataset.g = p.group;
  el.setAttribute("aria-label", p.kind ? `${p.name} · ${p.kind}` : p.name);
  el.innerHTML = `${_mkHtml(p.icon, false)}<span class="tk-map-label">${_esc(p.name)}</span>`;
  return el;
}

// The in-view markers, without the search's own results (they have their marker already) nor the place open now.
function _ivRender(app, draw = true) {
  const st = app.st;
  const layer = st?.canvas.querySelector(".tk-map-inview");
  if (!layer) return;
  const taken = new Set([...app.card.querySelectorAll(".tk-map-pins > .tk-map-pin[data-osm]")].map((el) => el.dataset.osm));
  const open = app.view.v === "place" ? app.view.osm : "";
  const old = new Map([...layer.children].map((el) => [el.dataset.osm, el]));
  const next = [];
  for (const p of app.iv.places) {
    if (taken.has(p.osm)) continue;
    const el = old.get(p.osm) || _ivMarker(p);
    old.delete(p.osm);
    el.hidden = p.osm === open;
    next.push(el);
  }
  if (old.size || next.length !== layer.children.length || next.some((el, i) => layer.children[i] !== el)) layer.replaceChildren(...next);
  _ivCredit(app, next.length > 0);
  if (!draw) return;
  _render(st);
  _labels(st);
}

function _ivCredit(app, on) {
  const attr = app.card.querySelector(".tk-map-attr");
  if (!attr) return;
  const a = app.iv.attribution;
  const text = a?.text ? a.text.split(" · ").filter((part) => !/openstreetmap/i.test(part)).join(" · ") || a.text : "";
  let el = attr.querySelector(".tk-map-ivattr");
  if (!on || !text) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement("span");
    el.className = "tk-map-ivattr";
    attr.append(el);
  }
  el.innerHTML = ` · ${a.href ? _external(a.href, _esc(text)) : _esc(text)}`;
}

// "Update the list when the map moves": the list then shows the places in view, nearest to the centre first.
function _ivFollow(app) {
  const card = app.card;
  const label = card.querySelector(".tk-map-follow");
  if (!label) return;
  const on = _ivOn(app);
  label.hidden = !on;
  const following = on && Boolean(label.querySelector("input")?.checked);
  if (!following) {
    delete card.dataset.follow;
    return;
  }
  card.dataset.follow = "1";
  _ivList(app);
}

const _ivRow = (app, p) => {
  const meta = [p.kind, _dist(app, p.dist)].filter(Boolean).map(_esc).join(" · ");
  const status = p.status ? `<span class="tk-map-status" data-state="${p.status.open ? "open" : "closed"}">${_esc(p.status.text)}</span>` : "";
  return `<li class="tk-map-item" data-osm="${_esc(p.osm)}"><button type="button" class="tk-map-row" data-iv="${_esc(p.osm)}"><span class="tk-map-ic" data-g="${_esc(p.group)}" aria-hidden="true">${_glyph(p.icon)}</span><span class="tk-map-txt"><span class="tk-map-name">${_esc(p.name)}</span>${meta ? `<span class="tk-map-meta">${meta}</span>` : ""}${status}</span></button></li>`;
};

function _ivList(app) {
  const list = app.card.querySelector(".tk-map-ivlist");
  const st = app.st;
  if (!list || !st) return;
  if (st.z < IV_MIN_ZOOM) {
    list.innerHTML = `<li class="tk-map-empty tk-m">${_h(app, "inview.zoomIn")}</li>`;
    return;
  }
  if (!app.iv.places.length) {
    list.innerHTML = `<li class="tk-map-empty tk-m">${_h(app, "inview.empty")}</li>`;
    return;
  }
  const b = _visibleBox(st);
  const centre = [(b.north + b.south) / 2, _wrapLon((b.east + b.west) / 2)];
  list.innerHTML = _byDistance(app.iv.places, centre)
    .slice(0, IV_LIST_MAX)
    .map((p) => _ivRow(app, p))
    .join("");
}

function _setFollow(app, on) {
  try {
    localStorage.setItem(FOLLOW_KEY, on ? "1" : "0");
  } catch (err) {
    console.debug("[trankil-maps] choice not kept", err?.name);
  }
  _ivFollow(app);
}

function _openIv(app, osm) {
  const p = app.iv.places.find((x) => x.osm === osm);
  if (p) _openPlace(app, { osm: p.osm, name: p.name, kind: p.kind, status: p.status, at: p.at, icon: p.icon, group: p.group });
}

// ---- Place view ----
const _seedFromItem = (app, item) => {
  if (!item || !_isOsm(item.dataset.osm)) return null;
  const card = app.card;
  const pin = card.querySelector(`.tk-map-pins > .tk-map-pin[data-i="${item.dataset.i}"]`);
  const detail = card.querySelector(`.tk-map-detail[data-i="${item.dataset.i}"]`);
  const status = item.querySelector(".tk-map-status");
  return {
    osm: item.dataset.osm,
    name: item.querySelector(".tk-map-name")?.textContent || "",
    kind: (item.querySelector(".tk-map-meta")?.textContent || "").split(" · ")[0],
    status: status ? { text: status.textContent, open: status.dataset.state === "open" } : null,
    at: pin ? _point([Number(pin.dataset.lat), Number(pin.dataset.lon)]) : null,
    addr: detail?.querySelector(".tk-map-dhead .tk-m")?.textContent || "",
    icon: item.dataset.icon || "",
    group: item.dataset.g || "",
  };
};

function _openRow(app, i) {
  const item = app.card.querySelector(`.tk-map-item[data-i="${i}"]`);
  const seed = _seedFromItem(app, item);
  if (!seed) return;
  app.seeds.set(seed.osm, seed);
  app.lastRow = String(i);
  if (app.view.v === "place" && app.view.osm === seed.osm) return;
  _go(app, { v: "place", osm: seed.osm });
}

function _openPlace(app, seed) {
  if (!seed || !_isOsm(seed.osm)) return;
  app.seeds.set(seed.osm, { ...(app.seeds.get(seed.osm) || {}), ...seed });
  if (app.view.v === "place" && app.view.osm === seed.osm) return;
  _go(app, { v: "place", osm: seed.osm });
}

function _clearPlacePin(app) {
  if (!app.st) return;
  const pins = app.st.canvas.querySelectorAll(".tk-map-xpin");
  for (const el of pins) el.remove();
  const shown = app.st.canvas.querySelectorAll(".tk-map-inview > .tk-map-iv[hidden], .tk-map-pins > .tk-map-sight[hidden], .tk-map-pins > .tk-map-pin[data-area-hidden]");
  for (const el of shown) {
    el.hidden = false;
    delete el.dataset.areaHidden;
  }
  if (pins.length || shown.length) _pinsChanged(app.card);
}

const _isAreaPlace = (app) => Boolean(app.place && (app.place.data?.area || (app.place.osm && app.place.osm === app.card.dataset.place)));

function _showArea(app) {
  const st = app.st;
  const place = app.place;
  if (!st || !place) return;
  _clearPlacePin(app);
  for (const el of app.card.querySelectorAll(".tk-map-row.tk-on, .tk-map-pin.tk-on")) {
    el.classList.remove("tk-on");
    el.setAttribute("aria-pressed", "false");
  }
  const own = app.card.querySelector(`.tk-map-pins > .tk-map-pin[data-osm="${place.osm}"]`);
  if (own) {
    own.hidden = true;
    own.dataset.areaHidden = "1";
  }
  if (app.sights && app.sights.osm !== place.osm) _setSights(app, null);
  const area = place.data?.area;
  _setLines(st, (area?.outline || []).map((points) => ({ points, kind: "outline" })));
  const home = place.osm === app.card.dataset.place;
  const box = area?.bbox || (home ? _bounds(st.canvas.dataset.fit) : null);
  if (box && !place.framed) {
    place.framed = true;
    _frame(st, box);
  } else if (!box && _point(place.seed?.at)) _revealPoint(st, ..._point(place.seed.at));
  _pinsChanged(app.card);
}

function _setSights(app, sights) {
  app.sights = sights;
  const layer = app.card.querySelector(".tk-map-pins");
  if (!layer) return;
  for (const el of layer.querySelectorAll(".tk-map-sight")) el.remove();
  for (const [n, x] of (sights?.list || []).entries()) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "tk-map-pin tk-map-sight";
    el.tabIndex = -1;
    el.dataset.sight = String(n);
    el.dataset.lat = String(x.at[0]);
    el.dataset.lon = String(x.at[1]);
    el.dataset.g = x.group;
    if (x.osm) el.dataset.found = x.osm;
    el.setAttribute("aria-label", x.name);
    el.innerHTML = `${_mkHtml(_iconKey(app.card, x.icon), false)}<span class="tk-map-label">${_esc(x.name)}</span>`;
    layer.append(el);
  }
  _pinsChanged(app.card);
}

async function _loadSights(app) {
  const place = app.place;
  if (!place || (app.sights && app.sights.osm === place.osm)) return;
  _setSights(app, { osm: place.osm, list: [], loading: true });
  _refreshSights(app);
  const out = await _get(app, "sights", "/sights", { osm: place.osm, lang: app.lang || app.api });
  if (app.sights?.osm !== place.osm) return;
  if (out.aborted) {
    app.sights = null;
    return;
  }
  _setSights(app, { osm: place.osm, list: out.ok ? _cleanSights(out.data.sights, location.origin) : [], error: out.ok ? "" : out.error });
  _refreshSights(app);
}

function _refreshSights(app) {
  const box = app.body.querySelector(".tk-map-sightsbox");
  if (box) box.outerHTML = _sightsHtml(app);
}

async function _openSight(app, n) {
  const x = app.sights?.list?.[Number(n)];
  if (!x) return;
  const seed = (osm, p = {}) => ({ osm, name: _cleanName(p.name) || x.name, kind: _str(p.kind, 120) || x.desc, at: _point(p.at) || x.at, icon: p.icon || x.icon, group: p.group || x.group });
  if (x.osm) {
    _openPlace(app, seed(x.osm, x.found));
    return;
  }
  _announce(app, _s(app, "loading"));
  const out = await _get(app, "sight", "/geocode", { q: x.name, near: _pair(x.at), lang: app.lang || app.api });
  if (out.aborted || !app.sights?.list?.includes(x)) return;
  const hit = out.ok ? _sightMatch(out.data.places, x.at) : null;
  if (!hit) {
    _toast(app, _s(app, `errors.${out.ok ? "not-found" : out.error}`));
    return;
  }
  x.osm = hit.osm;
  x.found = hit;
  const pin = app.card.querySelector(`.tk-map-pins > .tk-map-sight[data-sight="${Number(n)}"]`);
  if (pin) pin.dataset.found = hit.osm;
  _openPlace(app, seed(hit.osm, hit));
}

function _placePin(app, info) {
  const st = app.st;
  if (!st) return;
  _clearPlacePin(app);
  const sight = info.osm ? app.card.querySelector(`.tk-map-pins > .tk-map-sight[data-found="${info.osm}"]`) : null;
  if (sight) sight.hidden = true;
  const pin = info.osm ? app.card.querySelector(`.tk-map-pins > .tk-map-pin[data-osm="${info.osm}"]`) : null;
  if (pin && !pin.hidden) {
    _select(app.card, pin.dataset.i, { reveal: true });
    return;
  }
  const at = _point(info.at);
  if (!at) return;
  for (const el of app.card.querySelectorAll(".tk-map-row.tk-on, .tk-map-pin.tk-on")) {
    el.classList.remove("tk-on");
    el.setAttribute("aria-pressed", "false");
  }
  const iv = info.osm ? st.canvas.querySelector(`.tk-map-inview > .tk-map-iv[data-osm="${info.osm}"]`) : null;
  const known = info.osm ? app.iv.places.find((p) => p.osm === info.osm) : null;
  if (iv) iv.hidden = true;
  const el = document.createElement("span");
  el.className = "tk-map-pin tk-on tk-map-xpin";
  el.dataset.lat = String(at[0]);
  el.dataset.lon = String(at[1]);
  el.dataset.g = _groupKey(info.group || known?.group);
  el.innerHTML = `${_mkHtml(_iconKey(app.card, info.icon || known?.icon))}<span class="tk-map-label">${_esc(info.name || "")}</span>`;
  app.card.querySelector(".tk-map-pins")?.append(el);
  _pinsChanged(app.card);
  _revealPoint(st, at[0], at[1]);
}

const _cleanPhoto = (p) => {
  const thumb = _img(p?.thumb);
  if (!thumb) return null;
  return {
    thumb,
    full: _img(p.full) || thumb,
    source: _str(p.source, 40),
    author: _str(p.author, 200),
    license: _str(p.license, 80),
    credit: _httpUrl(p.credit),
    date: _str(p.date, 40),
  };
};

const _cleanReview = (r) => {
  if (!r || typeof r !== "object") return null;
  const rating = _num0(r.rating);
  return {
    id: _str(r.id, 200),
    rating: rating === null ? null : _clamp(rating, 0, 100),
    opinion: _str(r.opinion, 2000),
    date: _str(r.date, 40),
    author: _str(r.author, 120),
    images: _arr(r.images).map(_cleanPhoto).filter(Boolean).slice(0, 6),
    mine: Boolean(r.mine),
  };
};

const _cleanReviews = (r) => {
  if (!r || typeof r !== "object") return null;
  const rating = _num0(r.rating);
  return {
    count: Math.max(0, Number(r.count) || 0),
    rating: rating === null ? null : _clamp(rating, 0, 100),
    items: _arr(r.items).map(_cleanReview).filter(Boolean),
    subject: _str(r.subject, 400),
    license: _str(r.license, 60),
    credit: _httpUrl(r.credit),
    error: ERRORS.has(r.error) ? r.error : "",
  };
};

const _cleanPlace = (data) => {
  const p = data?.place && typeof data.place === "object" ? data.place : {};
  const hours = p.hours && typeof p.hours === "object" ? p.hours : null;
  return {
    place: {
      osm: _isOsm(p.osm) ? p.osm : "",
      name: _str(p.name, 300),
      kind: _str(p.kind, 120),
      icon: _str(p.icon, 20),
      group: _str(p.group, 20),
      at: _point(p.at),
      address: p.address && typeof p.address === "object" ? { line: _str(p.address.line, 300), city: _str(p.address.city, 120), postcode: _str(p.address.postcode, 20) } : null,
      phone: _str(p.phone, 80),
      website: _httpUrl(p.website),
      menu: _httpUrl(p.menu),
      email: _str(p.email, 200),
      socials: _arr(p.socials).map((s) => ({ name: _str(s?.name, 40), href: _httpUrl(s?.href) })).filter((s) => s.name && s.href),
      hours: hours
        ? {
            raw: _str(hours.raw, 400),
            status: hours.status && typeof hours.status === "object" ? { open: Boolean(hours.status.open), text: _str(hours.status.text, 120) } : null,
            week: _arr(hours.week).map((d) => ({ day: _str(d?.day, 40), today: Boolean(d?.today), ranges: _arr(d?.ranges).map((x) => _str(x, 40)).filter(Boolean) })),
          }
        : null,
      facts: _arr(p.facts).map((f) => ({ key: _str(f?.key, 60), label: _str(f?.label, 120), value: _str(f?.value, 200) })).filter((f) => f.label),
      cuisine: _arr(p.cuisine).map((c) => _str(c, 60)).filter(Boolean),
      payment: _arr(p.payment).map((c) => _str(c, 60)).filter(Boolean),
      description: _str(p.description, 2000),
      wikipedia:
        p.wikipedia && typeof p.wikipedia === "object" && p.wikipedia.extract
          ? { title: _str(p.wikipedia.title, 200), extract: _str(p.wikipedia.extract, 4000), href: _httpUrl(p.wikipedia.href) }
          : null,
      brand: _str(p.brand, 120),
      operator: _str(p.operator, 120),
      edit: _httpUrl(p.edit),
    },
    photos: _arr(data?.photos).map(_cleanPhoto).filter(Boolean).slice(0, 40),
    reviews: _cleanReviews(data?.reviews),
    area: _cleanArea(data?.area),
  };
};

function _showPlace(app, view, focus) {
  const osm = view.osm;
  const seed = app.seeds.get(osm) || _seedFromItem(app, app.card.querySelector(`.tk-map-item[data-osm="${osm}"]`)) || { osm };
  const same = Boolean(app.place && app.place.osm === osm && app.place.data);
  app.place = same ? { ...app.place, tab: view.tab || "overview" } : { osm, seed, data: null, error: null, tab: view.tab || "overview", writing: false, notice: "" };
  app.title.textContent = "";
  _renderPlace(app);
  if (_isAreaPlace(app)) _showArea(app);
  else _placePin(app, { osm, name: app.place.data?.place?.name || seed.name, at: app.place.data?.place?.at || seed.at, icon: app.place.data?.place?.icon || seed.icon, group: app.place.data?.place?.group || seed.group });
  if (focus) _focus(app.body.querySelector(".tk-map-pname"));
  if (!same) void _loadPlace(app);
  if (_isAreaPlace(app) && (!app.place.data || app.place.data.area?.sights)) void _loadSights(app);
}

async function _loadPlace(app) {
  const place = app.place;
  app.body.setAttribute("aria-busy", "true");
  _announce(app, _s(app, "loading"));
  const out = await _get(app, "place", "/place", { osm: place.osm, lang: app.lang || app.api });
  if (app.place !== place || out.aborted) return;
  app.body.removeAttribute("aria-busy");
  if (!out.ok) {
    place.error = out.error;
    app.retry = () => {
      place.error = null;
      _renderPlace(app);
      void _loadPlace(app);
    };
    _renderPlace(app);
    _announce(app, _s(app, `errors.${out.error}`));
    return;
  }
  place.data = _cleanPlace(out.data);
  if (!place.data.place.osm) place.data.place.osm = place.osm;
  const hadFocus = app.body.contains(document.activeElement);
  _renderPlace(app);
  if (hadFocus) _focus(app.body.querySelector(".tk-map-pname"));
  const at = place.data.place.at;
  if (_isAreaPlace(app)) {
    _showArea(app);
    if (place.data.area?.sights) void _loadSights(app);
    else if (app.sights?.osm === place.osm) _setSights(app, null);
  } else if (at && (!_point(place.seed.at) || (place.data.place.icon && !place.seed.icon))) _placePin(app, { osm: place.osm, name: place.data.place.name, at, icon: place.data.place.icon, group: place.data.place.group });
  _announce(app, place.data.place.name || place.seed.name || "");
}

const _starsHtml = (app, rating, cls = "") => {
  if (rating === null || rating === undefined) return "";
  const stars = _stars(rating);
  return `<span class="tk-map-stars${cls ? ` ${cls}` : ""}" style="--tk-stars:${((stars / 5) * 100).toFixed(1)}%" role="img" aria-label="${_h(app, "rated", { n: _fmtNumber(app, stars) })}"></span>`;
};

const _reviewsOn = (app) => {
  if (_isAreaPlace(app)) return false;
  const data = app.place?.data;
  return data ? Boolean(data.reviews) : app.features.has("reviews");
};

function _renderPlace(app) {
  const place = app.place;
  const data = place.data;
  const p = data?.place;
  const seed = place.seed;
  const name = p?.name || seed.name || "";
  const about = _isAreaPlace(app) ? String(p?.description || "") : "";
  const kind = (about ? about[0].toLocaleUpperCase() + about.slice(1) : "") || p?.kind || seed.kind || "";
  const status = p?.hours?.status || seed.status;
  const photos = data?.photos || [];
  const reviews = data?.reviews;
  const strip = photos.length
    ? `<div class="tk-map-strip">${photos
        .slice(0, 12)
        .map(
          (ph, n) =>
            `<button type="button" class="tk-map-shot" data-app-act="photo" data-set="place" data-n="${n}" aria-label="${_h(app, "photoOf", { n: n + 1, total: photos.length })}"><img src="${_esc(ph.thumb)}" alt="" loading="lazy" decoding="async"></button>`,
        )
        .join("")}</div>`
    : data || place.error
      ? ""
      : '<div class="tk-map-strip tk-map-strip-skel" aria-hidden="true"><span class="tk-map-skel"></span></div>';
  const rate =
    reviews && reviews.count > 0 && reviews.rating !== null
      ? `<p class="tk-map-prate"><b>${_esc(_fmtNumber(app, _stars(reviews.rating)))}</b>${_starsHtml(app, reviews.rating)}<button type="button" class="tk-map-link" data-app-act="tab" data-tab="reviews">${_h(app, reviews.count === 1 ? "reviewsOne" : "reviewsCount", { n: reviews.count })}</button></p>`
      : reviews && !reviews.error
        ? `<p class="tk-map-prate"><button type="button" class="tk-map-link" data-app-act="tab" data-tab="reviews">${_h(app, "noReviewsShort")}</button></p>`
        : "";
  const meta = [kind ? _esc(kind) : "", status?.text ? `<span class="tk-map-status" data-state="${status.open ? "open" : "closed"}">${_esc(status.text)}</span>` : ""].filter(Boolean).join(" · ");
  const head = `${strip}<div class="tk-map-phead"><h2 class="tk-map-pname" tabindex="-1">${_esc(name) || _skeleton(1)}</h2>${rate}${meta ? `<p class="tk-map-pmeta">${meta}</p>` : ""}</div>`;
  const tabs = TABS.filter((tab) => (tab !== "reviews" || _reviewsOn(app)) && (tab !== "photos" || app.features.has("photos") || photos.length > 0));
  if (!tabs.includes(place.tab)) place.tab = "overview";
  const ids = `tkp${app.id}`;
  const tablist = `<div class="tk-map-ptabs" role="tablist" aria-label="${_esc(name)}">${tabs
    .map(
      (tab) =>
        `<button type="button" role="tab" id="${ids}-${tab}" aria-controls="${ids}-panel" aria-selected="${tab === place.tab}" tabindex="${tab === place.tab ? 0 : -1}" data-app-act="tab" data-tab="${tab}">${_h(app, `tabs.${tab}`)}</button>`,
    )
    .join("")}</div>`;
  const panel = `<div class="tk-map-ppanel" id="${ids}-panel" role="tabpanel" aria-labelledby="${ids}-${place.tab}">${_placeTab(app)}</div>`;
  app.body.innerHTML = `<div class="tk-map-pv">${head}${_placeActions(app)}${tablist}${panel}</div>`;
}

function _placeActions(app) {
  const place = app.place;
  const p = place.data?.place;
  const tel = _telUrl(p?.phone);
  const saved = _savedList().some((s) => s.osm === place.osm);
  const act = (inner, label, attrs) => `<button type="button" class="tk-map-pa" ${attrs}>${_svg(inner)}<span>${label}</span></button>`;
  return `<div class="tk-map-pacts">${[
    act(ICON.directions, _h(app, "directions"), 'data-app-act="dir-to" data-primary'),
    tel ? `<a class="tk-map-pa" href="${_esc(tel)}">${_svg(ICON.phone)}<span>${_h(app, "call")}</span></a>` : "",
    p?.website ? `<a class="tk-map-pa" href="${_esc(p.website)}" target="_blank" rel="noopener noreferrer">${_svg(ICON.globe)}<span>${_h(app, "website")}</span></a>` : "",
    act(ICON.share, _h(app, "share"), 'data-app-act="share"'),
    act(ICON.saved, _h(app, saved ? "saved" : "save"), `data-app-act="save" aria-pressed="${saved}"`),
  ].join("")}</div>`;
}

function _placeTab(app) {
  const place = app.place;
  if (place.error) return _errorHtml(app, place.error);
  if (place.tab === "reviews") return _reviewsTab(app);
  if (place.tab === "photos") return _photosTab(app);
  if (place.tab === "about") return _aboutTab(app);
  return _overviewTab(app);
}

function _switchTab(app, tab) {
  const place = app.place;
  if (!place || !TABS.includes(tab)) return;
  place.tab = tab;
  app.view = _setHistory(app, { v: "place", osm: place.osm, tab }, { replace: true });
  const ids = `tkp${app.id}`;
  for (const btn of app.body.querySelectorAll('.tk-map-ptabs [role="tab"]')) {
    const on = btn.dataset.tab === tab;
    btn.setAttribute("aria-selected", on ? "true" : "false");
    btn.tabIndex = on ? 0 : -1;
  }
  const panel = app.body.querySelector(".tk-map-ppanel");
  if (panel) {
    panel.setAttribute("aria-labelledby", `${ids}-${tab}`);
    panel.innerHTML = _placeTab(app);
  }
}

const _infoRow = (icon, html) => `<li>${_svg(icon, 18)}<div>${html}</div></li>`;

function _hoursHtml(app, hours, seed) {
  const status = hours?.status || seed?.status;
  const text = status?.text ? `<span class="tk-map-status" data-state="${status.open ? "open" : "closed"}">${_esc(status.text)}</span>` : _h(app, "hours");
  if (!hours?.week?.length) return hours?.raw ? `${text}<span class="tk-m tk-map-raw">${_esc(hours.raw)}</span>` : status?.text ? text : "";
  const rows = hours.week
    .map((d) => `<tr${d.today ? ' class="tk-on" aria-current="date"' : ""}><th scope="row">${_esc(d.day)}</th><td>${d.ranges.length ? d.ranges.map(_esc).join(", ") : _h(app, "closedDay")}</td></tr>`)
    .join("");
  return `<details class="tk-map-week"><summary>${text}<span class="tk-sr"> · ${_h(app, "hoursWeek")}</span></summary><table class="tk-t"><tbody>${rows}</tbody></table></details>`;
}

function _sightsHtml(app) {
  const x = app.sights && app.sights.osm === app.place?.osm ? app.sights : null;
  if (!x || (!x.loading && !x.list.length)) return '<div class="tk-map-sightsbox" hidden></div>';
  const head = `<h3 class="tk-lab tk-map-sub">${_h(app, "topSights")}</h3>`;
  if (x.loading) {
    const skel = '<li><span class="tk-map-scard"><span class="tk-map-sphoto tk-map-skel"></span><span class="tk-map-skel"></span></span></li>'.repeat(3);
    return `<div class="tk-map-sightsbox" aria-busy="true">${head}<ul class="tk-map-sights" aria-hidden="true">${skel}</ul></div>`;
  }
  const cards = x.list
    .map(
      (s, n) =>
        `<li><button type="button" class="tk-map-scard" data-app-act="sight" data-n="${n}"${s.credit ? ` title="${_esc(s.credit)}"` : ""}><span class="tk-map-sphoto" data-g="${_esc(s.group)}">${
          s.thumb ? `<img src="${_esc(s.thumb)}" alt="" loading="lazy" decoding="async">` : _glyph(_iconKey(app.card, s.icon))
        }</span><span class="tk-map-sname">${_esc(s.name)}</span>${s.desc ? `<span class="tk-map-sdesc">${_esc(s.desc)}</span>` : ""}</button></li>`,
    )
    .join("");
  return `<div class="tk-map-sightsbox">${head}<ul class="tk-map-sights">${cards}</ul></div>`;
}

function _othersHtml(app) {
  const place = app.place;
  if (!place || place.osm !== app.card.dataset.place) return "";
  const items = [...app.card.querySelectorAll(".tk-map-list > .tk-map-item[data-osm]")].filter((it) => it.dataset.osm !== place.osm);
  if (!items.length) return "";
  const name = place.data?.place?.name || place.seed?.name || "";
  const rows = items
    .map((it) => `<li><button type="button" class="tk-map-other" data-app-act="other" data-i="${_esc(it.dataset.i)}">${it.querySelector(".tk-map-row")?.innerHTML || ""}</button></li>`)
    .join("");
  return `<h3 class="tk-lab tk-map-sub">${_h(app, "otherPlaces", { name })}</h3><ul class="tk-map-others">${rows}</ul>`;
}

function _areaOverview(app) {
  const place = app.place;
  const p = place.data?.place;
  if (!p) return `${_skeleton(3)}${_sightsHtml(app)}${_othersHtml(app)}`;
  const brief = p.wikipedia
    ? `<section class="tk-map-brief"><h3 class="tk-lab tk-map-sub">${_h(app, "inBrief")}</h3><p class="tk-p">${_esc(p.wikipedia.extract)}</p>${p.wikipedia.href ? `<p class="tk-m">${_external(p.wikipedia.href, _h(app, "readMore"))}</p>` : ""}</section>`
    : "";
  const near = NEARBY.map((key) => `<button type="button" class="tk-chip" data-app-act="nearby" data-near="${key}">${_h(app, `nearby.${key}`)}</button>`).join("");
  const site = p.website ? _infoRow(ICON.globe, _external(p.website, _esc(p.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")))) : "";
  const facts = p.facts.filter((f) => f.value).slice(0, 6);
  const chips = facts.length ? `<div class="tk-wrap tk-map-facts">${facts.map((f) => `<span class="tk-chip">${_esc(`${f.label} · ${f.value}`)}</span>`).join("")}</div>` : "";
  return `${brief}${_sightsHtml(app)}<h3 class="tk-lab tk-map-sub">${_h(app, "explore")}</h3><div class="tk-wrap tk-map-nearby">${near}</div>${site ? `<ul class="tk-map-info">${site}</ul>` : ""}${chips}${_othersHtml(app)}`;
}

function _overviewTab(app) {
  if (_isAreaPlace(app)) return _areaOverview(app);
  const place = app.place;
  const p = place.data?.place;
  const seed = place.seed;
  if (!p) {
    const addr = seed.addr ? _infoRow(ICON.pin, _esc(seed.addr)) : "";
    return `<ul class="tk-map-info">${addr}${seed.status?.text ? _infoRow(ICON.clock, _hoursHtml(app, null, seed)) : ""}</ul>${_skeleton(4)}`;
  }
  const address = p.address ? [p.address.line, [p.address.postcode, p.address.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") : seed.addr;
  const tel = _telUrl(p.phone);
  const mail = _mailUrl(p.email);
  const hours = _hoursHtml(app, p.hours, null);
  const site = p.website ? _external(p.website, _esc(p.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))) : "";
  const rows = [
    address ? _infoRow(ICON.pin, _esc(address)) : "",
    hours ? _infoRow(ICON.clock, hours) : "",
    tel ? _infoRow(ICON.phone, `<a href="${_esc(tel)}">${_esc(p.phone.split(/[;,]/)[0].trim())}</a>`) : "",
    site ? _infoRow(ICON.globe, site) : "",
    p.menu ? _infoRow(ICON.menu, _external(p.menu, _h(app, "menu"))) : "",
    mail ? _infoRow(ICON.mail, `<a href="${_esc(mail)}">${_esc(mail.slice(7))}</a>`) : "",
  ].join("");
  const socials = p.socials.length ? `<div class="tk-wrap tk-map-socials">${p.socials.map((s) => _external(s.href, _esc(s.name), "tk-chip")).join("")}</div>` : "";
  const facts = [...p.cuisine, ...p.facts.slice(0, 8).map((f) => (f.value ? `${f.label} · ${f.value}` : f.label))];
  const chips = facts.length ? `<div class="tk-wrap tk-map-facts">${facts.map((f) => `<span class="tk-chip">${_esc(f)}</span>`).join("")}</div>` : "";
  const near = NEARBY.map((key) => `<button type="button" class="tk-chip" data-app-act="nearby" data-near="${key}">${_h(app, `nearby.${key}`)}</button>`).join("");
  const desc = p.description ? `<p class="tk-p tk-map-desc">${_esc(p.description)}</p>` : "";
  return `${desc}<ul class="tk-map-info">${rows}</ul>${socials}${chips}<h3 class="tk-lab tk-map-sub">${_h(app, "nearbyTitle")}</h3><div class="tk-wrap tk-map-nearby">${near}</div>`;
}

function _reviewsTab(app) {
  const place = app.place;
  const reviews = place.data?.reviews;
  if (!place.data) return _skeleton(5);
  if (!reviews) return `<p class="tk-m">${_h(app, "errors.disabled")}</p>`;
  if (reviews.loading) return _skeleton(5);
  const summary =
    reviews.count > 0 && reviews.rating !== null
      ? `<div class="tk-map-rsum"><b class="tk-big">${_esc(_fmtNumber(app, _stars(reviews.rating)))}</b><div>${_starsHtml(app, reviews.rating)}<span class="tk-m">${_h(app, reviews.count === 1 ? "reviewsOne" : "reviewsCount", { n: reviews.count })}</span></div></div>`
      : "";
  const notice = place.notice ? `<p class="tk-map-notice" role="status" tabindex="-1">${_esc(place.notice)}</p>` : "";
  const write = place.writing
    ? _reviewForm(app)
    : reviews.subject
      ? `<button type="button" class="tk-btn tk-map-write" data-app-act="write">${_svg(ICON.edit, 18)}${_h(app, "writeReview")}</button>`
      : `<p class="tk-m">${_h(app, "review.noName")}</p>`;
  const failed = reviews.error ? _errorHtml(app, reviews.error, "reviews-retry") : "";
  const items = reviews.items.length
    ? `<ol class="tk-map-reviews">${reviews.items.map((r, n) => _reviewItem(app, r, n)).join("")}</ol>`
    : reviews.error
      ? ""
      : `<p class="tk-map-empty tk-m">${_h(app, "noReviews")}</p>`;
  const mine = reviews.items.filter((r) => r.mine).length;
  const more = reviews.items.length - mine < reviews.count - mine ? `<button type="button" class="tk-map-act tk-map-more" data-app-act="more-reviews">${_h(app, "moreReviews")}</button>` : "";
  const credit = `<p class="tk-m tk-map-credit">${_external(reviews.credit || "https://mangrove.reviews/", _h(app, "reviewsBy"))} · ${_esc(reviews.license || "CC BY 4.0")}</p>`;
  return `${summary}${notice}${failed}${write}${items}${more}${credit}`;
}

function _reviewItem(app, r, n) {
  const author = r.mine ? _s(app, "review.you") : r.author || _s(app, "review.anon");
  const initial = _esc([...author][0]?.toUpperCase() || "?");
  const images = r.images.length
    ? `<div class="tk-map-rimgs">${r.images
        .map(
          (img, k) =>
            `<button type="button" class="tk-map-shot" data-app-act="photo" data-set="review-${n}" data-n="${k}" aria-label="${_h(app, "photoOf", { n: k + 1, total: r.images.length })}"><img src="${_esc(img.thumb)}" alt="" loading="lazy" decoding="async"></button>`,
        )
        .join("")}</div>`
    : "";
  return `<li class="tk-map-review"><div class="tk-map-rhead"><span class="tk-av" aria-hidden="true">${initial}</span><span><b>${_esc(author)}</b><span class="tk-m">${_esc(_fmtDate(app, r.date))}</span></span></div>${_starsHtml(app, r.rating, "tk-map-sm")}${r.opinion ? `<p class="tk-p">${_esc(r.opinion)}</p>` : ""}${images}</li>`;
}

function _reviewForm(app) {
  const ids = `tkr${app.id}`;
  const nick = _readJson(NICK_STORE, "");
  const stars = [1, 2, 3, 4, 5]
    .map((n) => `<label><input type="radio" name="${ids}-stars" value="${n}">${_svg(ICON.star, 30)}<span class="tk-sr">${_h(app, n === 1 ? "review.star" : "review.starsN", { n })}</span></label>`)
    .join("");
  return `<form class="tk-map-rform" novalidate>
<fieldset class="tk-map-rstars"><legend>${_h(app, "review.rating")}</legend>${stars}</fieldset>
<label class="tk-map-rlab" for="${ids}-text">${_h(app, "review.text")}</label>
<textarea id="${ids}-text" class="tk-map-rtext" maxlength="${REVIEW_MAX}" rows="4" placeholder="${_h(app, "review.placeholder")}"></textarea>
<span class="tk-m tk-map-rcount">${_h(app, "review.chars", { n: 0, max: REVIEW_MAX })}</span>
<label class="tk-map-rlab" for="${ids}-nick">${_h(app, "review.nickname")}</label>
<input id="${ids}-nick" class="tk-map-rnick" type="text" maxlength="${NICK_MAX}" autocomplete="nickname" value="${_esc(typeof nick === "string" ? nick : "")}">
<p class="tk-m tk-map-rnote">${_h(app, "review.notice")}</p>
<p class="tk-map-rerr" role="alert"></p>
<div class="tk-map-racts"><button type="submit" class="tk-btn">${_h(app, "review.submit")}</button><button type="button" class="tk-map-act" data-app-act="write-cancel">${_h(app, "review.cancel")}</button></div>
</form>`;
}

function _photosTab(app) {
  const place = app.place;
  if (!place.data) return _skeleton(4);
  const photos = place.data.photos;
  if (!photos.length) return `<p class="tk-map-empty tk-m">${_h(app, "noPhotos")}</p>`;
  const grid = photos
    .map(
      (ph, n) =>
        `<figure class="tk-map-gitem"><button type="button" class="tk-map-shot" data-app-act="photo" data-set="place" data-n="${n}" aria-label="${_h(app, "photoOf", { n: n + 1, total: photos.length })}"><img src="${_esc(ph.thumb)}" alt="" loading="lazy" decoding="async"></button><figcaption class="tk-m">${_photoCredit(app, ph, false)}</figcaption></figure>`,
    )
    .join("");
  return `<div class="tk-map-grid">${grid}</div>`;
}

function _photoCredit(app, ph, link = true) {
  const source = ph.source === "panoramax" ? "Panoramax" : ph.source === "commons" ? "Wikimedia Commons" : ph.source;
  const parts = [ph.author ? _h(app, "photoBy", { author: ph.author }) : "", _esc(ph.license), _esc(_fmtDate(app, ph.date))].filter(Boolean);
  const src = source ? (link && ph.credit ? _external(ph.credit, _esc(source)) : _esc(source)) : "";
  return [...parts, src].filter(Boolean).join(" · ");
}

function _aboutTab(app) {
  const place = app.place;
  const p = place.data?.place;
  if (!p) return _skeleton(5);
  const row = (label, value) => (value ? `<dt>${_esc(label)}</dt><dd>${_esc(value)}</dd>` : "");
  const facts = [
    ...p.facts.map((f) => row(f.label, f.value || "✓")),
    row(_s(app, "cuisine"), p.cuisine.join(", ")),
    row(_s(app, "payment"), p.payment.join(", ")),
    row(_s(app, "brand"), p.brand),
    row(_s(app, "operator"), p.operator),
  ].join("");
  const wiki = p.wikipedia
    ? `<section class="tk-map-wiki"><h3 class="tk-lab">${_h(app, "wikipedia")}</h3><p class="tk-p">${_esc(p.wikipedia.extract)}</p>${p.wikipedia.href ? `<p class="tk-m">${_external(p.wikipedia.href, _h(app, "readMore"))}</p>` : ""}</section>`
    : "";
  const desc = p.description ? `<p class="tk-p">${_esc(p.description)}</p>` : "";
  const edit = p.edit ? `<div class="tk-map-edit">${_external(p.edit, `${_svg(ICON.edit, 18)}${_h(app, "edit")}`, "tk-map-act")}<p class="tk-m">${_h(app, "editHint")}</p></div>` : "";
  const sources = [
    `${_external("https://www.openstreetmap.org/copyright", "OpenStreetMap")} · ${_h(app, "src.osm")}`,
    place.data.photos.length ? _h(app, "src.photos") : "",
    place.data.reviews ? `${_external(place.data.reviews.credit || "https://mangrove.reviews/", "Mangrove")} · ${_h(app, "src.reviews")}` : "",
    p.wikipedia ? _h(app, "src.wikipedia") : "",
    app.sights?.osm === place.osm && app.sights.list.length ? _h(app, "src.sights") : "",
  ]
    .filter(Boolean)
    .map((s) => `<li>${s}</li>`)
    .join("");
  return `${desc}${wiki}${facts ? `<dl class="tk-map-dl">${facts}</dl>` : ""}${edit}<h3 class="tk-lab tk-map-sub">${_h(app, "sources")}</h3><ul class="tk-m tk-map-sources">${sources}</ul>`;
}

function _mergeReviews(reviews, data, replace) {
  const fresh = _arr(data?.items).map(_cleanReview).filter(Boolean);
  const mine = reviews.items.filter((r) => r.mine);
  const kept = replace ? mine : reviews.items;
  const seen = new Set(kept.map((r) => r.id).filter(Boolean));
  const added = fresh.filter((r) => !(r.id && seen.has(r.id)));
  reviews.items = [...kept, ...added];
  if (_num0(data?.count) !== null) reviews.count = Math.max(reviews.items.length, Number(data.count) + mine.length);
  if (_num0(data?.rating) !== null && replace) reviews.rating = _clamp(Number(data.rating), 0, 100);
  if (!replace && !added.length) reviews.count = reviews.items.length;
  return added.length;
}

async function _moreReviews(app, button) {
  const place = app.place;
  const reviews = place?.data?.reviews;
  if (!reviews) return;
  button.disabled = true;
  const out = await _get(app, "reviews", "/reviews", { osm: place.osm, offset: String(reviews.items.filter((r) => !r.mine).length) }, { cache: false });
  if (app.place !== place || out.aborted) return;
  if (!out.ok) {
    button.disabled = false;
    _toast(app, _s(app, `errors.${out.error}`));
    return;
  }
  _mergeReviews(reviews, out.data, false);
  _switchTab(app, "reviews");
  _focus(app.body.querySelector(".tk-map-more") || app.body.querySelector(".tk-map-reviews"));
}

async function _reloadReviews(app) {
  const place = app.place;
  const reviews = place?.data?.reviews;
  if (!reviews) return;
  reviews.error = "";
  reviews.loading = true;
  _switchTab(app, "reviews");
  const out = await _get(app, "reviews", "/reviews", { osm: place.osm, offset: "0" }, { cache: false });
  if (app.place !== place || out.aborted) return;
  reviews.loading = false;
  if (out.ok) _mergeReviews(reviews, out.data, true);
  else reviews.error = out.error;
  _renderPlace(app);
  _focus(app.body.querySelector('[role="tab"][data-tab="reviews"]'));
}

// ---- Reviews: signed in this browser (an ES256 key kept in localStorage), posted to this instance's /review ----
async function _reviewKeys() {
  const algo = { name: "ECDSA", namedCurve: "P-256" };
  let stored = _readJson(KEY_STORE, null);
  if (!stored?.priv?.d || !stored?.pub?.x) {
    const pair = await crypto.subtle.generateKey(algo, true, ["sign", "verify"]);
    stored = { priv: await crypto.subtle.exportKey("jwk", pair.privateKey), pub: await crypto.subtle.exportKey("jwk", pair.publicKey) };
    _writeJson(KEY_STORE, stored);
  }
  const privateKey = await crypto.subtle.importKey("jwk", stored.priv, algo, false, ["sign"]);
  const publicKey = await crypto.subtle.importKey("jwk", { ...stored.pub, key_ops: ["verify"] }, algo, true, ["verify"]);
  const spki = await crypto.subtle.exportKey("spki", publicKey);
  return { privateKey, publicJwk: stored.pub, pem: _pem(spki) };
}

async function _signReview(fields) {
  const keys = await _reviewKeys();
  const input = _signingInput(_jwsHeader(keys.pem, keys.publicJwk), _reviewPayload(fields));
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keys.privateKey, new TextEncoder().encode(input));
  return _jws(input, signature);
}

async function _submitReview(app, form) {
  const place = app.place;
  const reviews = place?.data?.reviews;
  const error = form.querySelector(".tk-map-rerr");
  const button = form.querySelector('button[type="submit"]');
  const stars = Number(form.querySelector('input[type="radio"]:checked')?.value) || 0;
  const opinion = form.querySelector(".tk-map-rtext")?.value || "";
  const nickname = form.querySelector(".tk-map-rnick")?.value || "";
  error.textContent = "";
  if (!stars) {
    error.textContent = _s(app, "review.needRating");
    form.querySelector('input[type="radio"]')?.focus();
    return;
  }
  if (!reviews?.subject) {
    error.textContent = _s(app, "review.noName");
    return;
  }
  if (!globalThis.crypto?.subtle) {
    error.textContent = _s(app, "review.noCrypto");
    return;
  }
  button.disabled = true;
  button.textContent = _s(app, "review.sending");
  try {
    const jwt = await _signReview({ sub: reviews.subject, stars, opinion, nickname, origin: location.origin, now: Date.now(), osm: place.osm, language: app.api });
    let res = null;
    let data = null;
    try {
      res = await fetch(`${API}/review`, { method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8", Accept: "application/json" }, body: jwt });
      data = await res.json();
    } catch {
      data = res ? null : { error: "network" };
    }
    if (!res?.ok || data?.ok !== true) {
      const err = new Error(data?.error === "network" ? "network" : _reviewError(res?.status, data));
      throw err;
    }
    _writeJson(NICK_STORE, [...nickname.trim()].slice(0, NICK_MAX).join(""));
    if (app.place !== place) return;
    reviews.items.unshift({ id: "", rating: _rating(stars), opinion: opinion.trim(), date: new Date().toISOString(), author: nickname.trim(), images: [], mine: true });
    reviews.rating = reviews.rating === null || !reviews.count ? _rating(stars) : (reviews.rating * reviews.count + _rating(stars)) / (reviews.count + 1);
    reviews.count += 1;
    place.writing = false;
    place.notice = _s(app, "review.thanks");
    _renderPlace(app);
    _focus(app.body.querySelector(".tk-map-notice"));
    _announce(app, place.notice);
  } catch (err) {
    const kind = String(err?.message || "");
    error.textContent = kind === "busy" || kind === "network" ? _s(app, `errors.${kind}`) : kind.startsWith("reasons.") ? _s(app, `review.${kind}`) : _s(app, "review.failed");
    button.disabled = false;
    button.textContent = _s(app, "review.submit");
    console.debug("[trankil-maps] review not published", kind);
  }
}

function _starsHover(fieldset, value) {
  if (value) fieldset.dataset.h = String(value);
  else delete fieldset.dataset.h;
}

// ---- Photo lightbox ----
function _photoSet(app, set) {
  const data = app.place?.data;
  if (!data) return [];
  if (set === "place") return data.photos;
  const m = /^review-(\d+)$/.exec(String(set));
  return m ? data.reviews?.items[Number(m[1])]?.images || [] : [];
}

function _openLightbox(app, set, n, opener) {
  const list = _photoSet(app, set);
  if (!list.length) return;
  _closeLightbox(app, false);
  const box = document.createElement("div");
  box.className = "tk-map-lb";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  app.card.append(box);
  app.lightbox = { box, list, n: _clamp(Number(n) || 0, 0, list.length - 1), opener };
  _renderLightbox(app);
  _focus(box.querySelector('[data-app-act="lb-close"]'));
}

function _renderLightbox(app) {
  const lb = app.lightbox;
  if (!lb) return;
  const ph = lb.list[lb.n];
  const label = _s(app, "photoOf", { n: lb.n + 1, total: lb.list.length });
  lb.box.setAttribute("aria-label", label);
  const nav = lb.list.length > 1;
  lb.box.innerHTML = `<button type="button" class="tk-map-tool tk-map-lbx" data-app-act="lb-close" aria-label="${_h(app, "close")}">${_svg(ICON.close)}</button>${
    nav ? `<button type="button" class="tk-map-tool tk-map-lbp" data-app-act="lb-prev" aria-label="${_h(app, "prev")}">${_svg(ICON.chevL)}</button>` : ""
  }<figure><img src="${_esc(ph.full)}" alt="${_esc(label)}" decoding="async"><figcaption>${_photoCredit(app, ph, true)}</figcaption></figure>${
    nav ? `<button type="button" class="tk-map-tool tk-map-lbn" data-app-act="lb-next" aria-label="${_h(app, "next")}">${_svg(ICON.chevR)}</button>` : ""
  }`;
}

function _stepLightbox(app, delta) {
  const lb = app.lightbox;
  if (!lb) return;
  lb.n = (lb.n + delta + lb.list.length) % lb.list.length;
  _renderLightbox(app);
  _focus(lb.box.querySelector(`[data-app-act="${delta > 0 ? "lb-next" : "lb-prev"}"]`));
}

function _closeLightbox(app, restore = true) {
  const lb = app.lightbox;
  if (!lb) return;
  app.lightbox = null;
  lb.box.remove();
  if (restore && lb.opener?.isConnected) _focus(lb.opener);
}

// ---- Saved places (this browser only) ----
function _updateSavedCount(app) {
  const count = app.card.querySelector('[data-app-act="saved"] .tk-map-count');
  if (!count) return;
  const n = _savedList().length;
  count.hidden = !n;
  count.textContent = n ? String(n) : "";
}

function _toggleSave(app, button) {
  const place = app.place;
  if (!place) return;
  const p = place.data?.place;
  const list = _savedList();
  const at = _point(p?.at) || _point(place.seed.at);
  const has = list.some((s) => s.osm === place.osm);
  if (!has && !at) return;
  const next = has
    ? list.filter((s) => s.osm !== place.osm)
    : [{ osm: place.osm, name: _cleanName(p?.name || place.seed.name), kind: _cleanName(p?.kind || place.seed.kind), at, addr: _cleanName(p?.address?.line || place.seed.addr) }, ...list];
  if (!_writeJson(SAVED_KEY, next.slice(0, MAX_SAVED))) {
    _toast(app, _s(app, "saveFailed"));
    return;
  }
  button.setAttribute("aria-pressed", has ? "false" : "true");
  const label = button.querySelector("span");
  if (label) label.textContent = _s(app, has ? "save" : "saved");
  _updateSavedCount(app);
  _announce(app, _s(app, has ? "unsavedNote" : "savedNote"));
}

function _showSaved(app, focus) {
  app.title.textContent = _s(app, "savedTitle");
  const list = _savedList();
  app.body.innerHTML = list.length
    ? `<p class="tk-m tk-map-note">${_h(app, "savedHint")}</p><ul class="tk-map-saved">${list
        .map(
          (s) =>
            `<li><button type="button" class="tk-map-row" data-app-act="open" data-osm="${_esc(s.osm)}"><span class="tk-map-txt"><span class="tk-map-name">${_esc(s.name || s.osm)}</span>${
              s.kind || s.addr ? `<span class="tk-map-meta">${_esc([s.kind, s.addr].filter(Boolean).join(" · "))}</span>` : ""
            }</span></button><button type="button" class="tk-map-tool" data-app-act="unsave" data-osm="${_esc(s.osm)}" aria-label="${_h(app, "remove", { name: s.name || s.osm })}">${_svg(ICON.close, 18)}</button></li>`,
        )
        .join("")}</ul>`
    : `<p class="tk-map-empty tk-m">${_h(app, "savedEmpty")}</p>`;
  if (focus) _focus(app.title);
}

function _unsave(app, osm) {
  _writeJson(SAVED_KEY, _savedList().filter((s) => s.osm !== osm));
  _updateSavedCount(app);
  _showSaved(app, false);
  _focus(app.body.querySelector(".tk-map-row") || app.title);
}

function _openSaved(app, osm) {
  const s = _savedList().find((x) => x.osm === osm);
  if (s) _openPlace(app, { osm: s.osm, name: s.name, kind: s.kind, at: _point(s.at), addr: s.addr });
}

// ---- Directions ----
const _whenKey = (when) => (when && when.kind !== "now" && when.value ? `${when.kind}@${when.value}` : "now");
const _pairOf = (end) => (end && _point(end.at) ? _pair(end.at) : "");
const _endLabel = (app, end) => (end ? (end.me ? _s(app, "dir.myLocation") : end.name || (_point(end.at) ? _pair(end.at) : "")) : "");

const _localNow = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

function _defaultMode(view) {
  if (MODES.includes(view.mode)) return view.mode;
  const from = _point(view.from?.at);
  const to = _point(view.to?.at);
  return from && to && _distanceM(from, to) <= WALK_ROUTE_M ? "foot" : "car";
}

const _dirView = (app) => ({ v: "dir", mode: app.dir.mode, from: app.dir.from, to: app.dir.to, when: app.dir.when });

function _syncDir(app) {
  app.view = _setHistory(app, _dirView(app), { replace: true });
}

function _showDir(app, view, focus) {
  const same =
    Boolean(app.dir) && _pairOf(app.dir.from) === _pairOf(view.from) && _pairOf(app.dir.to) === _pairOf(view.to) && _whenKey(app.dir.when) === _whenKey(view.when);
  const asked = view.mode && (view.mode !== "transit" || app.features.has("transit")) ? view.mode : "";
  const mode = asked || _defaultMode({ ...view, mode: "" });
  app.dir = same
    ? { ...app.dir, mode, fitted: "" }
    : { from: view.from || null, to: view.to || null, mode, auto: !asked, when: view.when || { kind: "now", value: "" }, results: new Map(), sel: 0, open: -1, fitted: "" };
  if (!asked) _syncDir(app);
  app.title.textContent = _s(app, "directions");
  _renderDir(app);
  _drawEnds(app);
  if (focus) {
    const empty = !_pairOf(app.dir.from) && !app.dir.from?.me ? "from" : !_pairOf(app.dir.to) ? "to" : "";
    _focus(empty ? app.body.querySelector(`.tk-map-din[data-end="${empty}"]`) : app.title);
  }
  _routeAll(app);
}

function _renderDir(app) {
  const dir = app.dir;
  const ids = `tkd${app.id}`;
  const field = (side) => `<div class="tk-map-dfield" data-end="${side}">
<span class="tk-map-dmark" data-end="${side}" aria-hidden="true"></span>
<input class="tk-map-din" id="${ids}-${side}" data-end="${side}" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${ids}-${side}-list" autocomplete="off" spellcheck="false" enterkeyhint="search" aria-label="${_h(app, `dir.${side}`)}" placeholder="${_h(app, `dir.${side}Ph`)}" value="${_esc(_endLabel(app, dir[side]))}">
<button type="button" class="tk-map-dme" data-app-act="me" data-end="${side}" aria-label="${_h(app, "dir.myLocation")}" title="${_h(app, "dir.myLocation")}">${_svg(ICON.locate, 18)}</button>
<ul class="tk-map-sugg" id="${ids}-${side}-list" role="listbox" aria-label="${_h(app, `dir.${side}`)}" hidden></ul>
</div>`;
  const modes = MODES.filter((m) => m !== "transit" || app.features.has("transit"))
    .map(
      (m) =>
        `<button type="button" role="tab" class="tk-map-dmode" data-app-act="mode" data-mode="${m}" aria-selected="${m === dir.mode}" tabindex="${m === dir.mode ? 0 : -1}" aria-label="${_h(app, `modes.${m}`)}" title="${_h(app, `modes.${m}`)}">${_svg(ICON[m], 20)}<span class="tk-map-dtime"></span></button>`,
    )
    .join("");
  const when = `<div class="tk-map-dwhen"${dir.mode === "transit" ? "" : " hidden"}>
<select class="tk-map-dwhenkind" aria-label="${_h(app, "dir.when")}">${["now", "depart", "arrive"].map((k) => `<option value="${k}"${dir.when.kind === k ? " selected" : ""}>${_h(app, `dir.${k}`)}</option>`).join("")}</select>
<input class="tk-map-dwhenat" type="datetime-local" aria-label="${_h(app, "dir.time")}" value="${_esc(dir.when.value || _localNow())}"${dir.when.kind === "now" ? " hidden" : ""}>
</div>`;
  app.body.innerHTML = `<div class="tk-map-dv">
<div class="tk-map-dform">${field("from")}${field("to")}<button type="button" class="tk-map-tool tk-map-dswap" data-app-act="swap" aria-label="${_h(app, "dir.swap")}" title="${_h(app, "dir.swap")}">${_svg(ICON.swap, 18)}</button></div>
<p class="tk-m tk-map-dnote" hidden></p>
<div class="tk-map-dmodes" role="tablist" aria-label="${_h(app, "dir.modes")}">${modes}</div>
${when}
<div class="tk-map-dres" aria-live="polite"></div>
<p class="tk-m tk-map-dattr"></p>
</div>`;
  _renderDirResults(app);
}

const _bestDuration = (data, mode) => {
  const list = mode === "transit" ? _arr(data?.itineraries) : _arr(data?.routes);
  const values = list.map((x) => Number(x?.duration)).filter((n) => Number.isFinite(n) && n > 0);
  return values.length ? (mode === "transit" ? Math.min(...values) : values[0]) : null;
};

function _renderModes(app) {
  for (const btn of app.body.querySelectorAll(".tk-map-dmode")) {
    const m = btn.dataset.mode;
    const on = m === app.dir.mode;
    btn.setAttribute("aria-selected", on ? "true" : "false");
    btn.tabIndex = on ? 0 : -1;
    const res = app.dir.results.get(m);
    const sec = res?.status === "ok" && res.key === _routeKey(app, m) ? _bestDuration(res.data, m) : null;
    const label = btn.querySelector(".tk-map-dtime");
    if (label) label.textContent = sec ? _dur(app, sec) : "";
    btn.setAttribute("aria-label", sec ? `${_s(app, `modes.${m}`)} · ${_dur(app, sec)}` : _s(app, `modes.${m}`));
  }
}

function _routeKey(app, mode) {
  const dir = app.dir;
  return `${mode}|${_pairOf(dir.from)}|${_pairOf(dir.to)}|${mode === "transit" ? _whenKey(dir.when) : ""}`;
}

function _routeAll(app) {
  const dir = app.dir;
  _renderDirResults(app);
  if (!_pairOf(dir.from) || !_pairOf(dir.to)) return;
  void (async () => {
    await _routeMode(app, dir.mode);
    for (const m of ["car", "bike", "foot"]) {
      if (app.dir !== dir || app.view.v !== "dir" || !_pairOf(dir.from) || !_pairOf(dir.to)) return;
      if (m === dir.mode || dir.results.get(m)?.key === _routeKey(app, m)) continue;
      const res = await _routeMode(app, m);
      if (res?.status === "error" && (res.error === "busy" || res.error === "quota")) return;
    }
  })();
}

async function _routeMode(app, mode) {
  const dir = app.dir;
  const key = _routeKey(app, mode);
  const known = dir.results.get(mode);
  if (known?.key === key && known.status !== "error") return known;
  const entry = { key, status: "loading" };
  dir.results.set(mode, entry);
  if (mode === dir.mode) _renderDirResults(app);
  const params = { from: _pairOf(dir.from), to: _pairOf(dir.to), lang: app.api };
  if (mode === "transit" && dir.when.kind !== "now" && dir.when.value) {
    const d = new Date(dir.when.value);
    if (!Number.isNaN(d.getTime())) {
      params.time = d.toISOString();
      if (dir.when.kind === "arrive") params.arriveBy = "1";
    }
  }
  const out = mode === "transit" ? await _get(app, "transit", "/transit", params) : await _get(app, `route-${mode}`, "/route", { ...params, mode });
  if (app.dir !== dir || dir.results.get(mode) !== entry) return entry;
  if (out.aborted) {
    dir.results.delete(mode);
    return null;
  }
  entry.status = out.ok ? "ok" : "error";
  entry.data = out.ok ? out.data : null;
  entry.error = out.ok ? "" : out.error;
  if (mode === dir.mode) {
    _renderDirResults(app);
    if (out.ok) _announce(app, `${_s(app, `modes.${mode}`)} · ${_dur(app, _bestDuration(out.data, mode)) || _s(app, "dir.none")}`);
    else _announce(app, out.error === "not-found" ? _s(app, "dir.none") : _s(app, `errors.${out.error}`));
  } else {
    _renderModes(app);
  }
  return entry;
}

function _renderDirResults(app) {
  const dir = app.dir;
  const box = app.body.querySelector(".tk-map-dres");
  const attr = app.body.querySelector(".tk-map-dattr");
  if (!box || !attr) return;
  const when = app.body.querySelector(".tk-map-dwhen");
  if (when) when.hidden = dir.mode !== "transit";
  _renderModes(app);
  if (!_pairOf(dir.from) || !_pairOf(dir.to)) {
    box.removeAttribute("aria-busy");
    box.innerHTML = `<p class="tk-m tk-map-empty">${_h(app, "dir.pick")}</p>`;
    attr.innerHTML = "";
    _setLines(app.st, []);
    _clearMarks(app.st, ".tk-map-stepdot, .tk-map-stop");
    return;
  }
  const res = dir.results.get(dir.mode);
  if (!res || res.status === "loading" || res.key !== _routeKey(app, dir.mode)) {
    box.setAttribute("aria-busy", "true");
    box.innerHTML = _skeleton(4);
    return;
  }
  box.removeAttribute("aria-busy");
  if (res.status === "error") {
    box.innerHTML = res.error === "not-found" ? `<p class="tk-m tk-map-empty">${_h(app, "dir.none")}</p>` : _errorHtml(app, res.error);
    attr.innerHTML = dir.mode === "transit" ? _external("https://transitous.org/sources/", _h(app, "dir.sources")) : "";
    app.retry = () => {
      dir.results.delete(dir.mode);
      _routeAll(app);
    };
    _setLines(app.st, []);
    _clearMarks(app.st, ".tk-map-stepdot, .tk-map-stop");
    return;
  }
  if (dir.mode === "transit") _renderTransit(app, box, attr, res.data);
  else _renderRoads(app, box, attr, res.data);
}

const _attribution = (raw) => ({ text: _str(raw?.text, 120), href: _httpUrl(raw?.href), fix: _httpUrl(raw?.fix) });

function _renderRoads(app, box, attr, data) {
  const dir = app.dir;
  const routes = _arr(data?.routes).filter((r) => r && Array.isArray(r.geometry));
  const a = _attribution(data?.attribution);
  attr.innerHTML = [a.text ? (a.href ? _external(a.href, _esc(a.text)) : _esc(a.text)) : "", a.fix ? _external(a.fix, _h(app, "dir.fixMap")) : ""].filter(Boolean).join(" · ");
  if (!routes.length) {
    box.innerHTML = `<p class="tk-m tk-map-empty">${_h(app, "dir.none")}</p>`;
    _setLines(app.st, []);
    return;
  }
  dir.sel = _clamp(dir.sel, 0, routes.length - 1);
  const r = routes[dir.sel];
  const via = (route) => (route.summary ? `<span class="tk-m">${_h(app, "dir.via", { summary: _str(route.summary, 200) })}</span>` : "");
  const opts =
    routes.length > 1
      ? `<ol class="tk-map-ropts">${routes
          .map(
            (route, n) =>
              `<li><button type="button" class="tk-map-ropt${n === dir.sel ? " tk-on" : ""}" data-app-act="route" data-n="${n}" aria-pressed="${n === dir.sel}"><span class="tk-map-rtop"><b>${_esc(_dur(app, route.duration))}</b><span>${_esc(_dist(app, route.distance))}</span>${n === 0 ? `<span class="tk-tag">${_h(app, "dir.fastest")}</span>` : ""}</span>${via(route)}</button></li>`,
          )
          .join("")}</ol>`
      : `<div class="tk-map-rone"><span class="tk-map-rtop"><b class="tk-big">${_esc(_dur(app, r.duration))}</b><span>${_esc(_dist(app, r.distance))}</span></span>${via(r)}</div>`;
  const steps = _arr(r.steps)
    .map(
      (s, n) =>
        `<li><button type="button" class="tk-map-step" data-app-act="step" data-n="${n}">${_maneuverIcon(s?.maneuver)}<span class="tk-map-steptxt">${_esc(_str(s?.text, 300))}</span>${
          Number(s?.distance) > 0 ? `<span class="tk-m">${_esc(_dist(app, s.distance))}</span>` : ""
        }</button></li>`,
    )
    .join("");
  box.innerHTML = `${opts}${steps ? `<h3 class="tk-lab tk-map-sub">${_h(app, "dir.steps")}</h3><ol class="tk-map-steps">${steps}</ol>` : ""}`;
  const lines = routes.map((route, n) => ({ points: route.geometry, kind: n === dir.sel ? "main" : "alt", alt: n })).sort((x, y) => Number(x.kind === "main") - Number(y.kind === "main"));
  _setLines(app.st, lines);
  _clearMarks(app.st, ".tk-map-stepdot, .tk-map-stop");
  const fitKey = `${_routeKey(app, dir.mode)}#${dir.sel}`;
  if (dir.fitted !== fitKey) {
    dir.fitted = fitKey;
    _frame(app.st, _bboxArray(r.bbox) || _bboxOf(r.geometry));
  }
}

function _maneuverIcon(raw) {
  const turn = _maneuverTurn(raw);
  const path = turn === "arrive" ? ICON.arrive : turn === "depart" ? ICON.depart : turn === "uturn" ? ICON.uturn : turn === "roundabout" ? ICON.roundabout : ICON.arrow;
  const rotate = /^-?\d+$/.test(turn) && turn !== "0" ? ` style="transform:rotate(${turn}deg)"` : "";
  return `<span class="tk-map-mnv"${rotate}>${_svg(path, 18)}</span>`;
}

const _legMode = (mode) => String(mode || "").toUpperCase();
const _isWalk = (mode) => ["WALK", "FOOT", "BICYCLE", "BIKE", "CAR"].includes(_legMode(mode));

function _badge(app, leg) {
  if (_isWalk(leg.mode)) return `<span class="tk-map-badge tk-map-walkb" title="${_h(app, "dir.walkLeg")}">${_svg(ICON.foot, 14)}</span>`;
  const bg = _color(leg.color);
  const fg = _color(leg.textColor) || (bg ? "#ffffff" : "");
  const style = bg ? ` style="background:${bg};color:${fg}"` : "";
  return `<span class="tk-map-badge${leg.cancelled ? " tk-map-cancelled" : ""}"${style}>${_svg(ICON.transit, 14)}${_esc(_str(leg.line, 16) || _legMode(leg.mode))}</span>`;
}

function _renderTransit(app, box, attr, data) {
  const dir = app.dir;
  const itins = _arr(data?.itineraries).filter((it) => it && Array.isArray(it.legs));
  const a = _attribution(data?.attribution);
  const transitous = !a.href || /transitous/i.test(`${a.text} ${a.href}`);
  attr.innerHTML = [a.href ? _external(a.href, _esc(a.text || "Transitous")) : _esc(a.text || "Transitous"), transitous ? _external("https://transitous.org/sources/", _h(app, "dir.sources")) : ""].filter(Boolean).join(" · ");
  if (!itins.length) {
    box.innerHTML = `<p class="tk-m tk-map-empty">${_h(app, "dir.none")}</p>`;
    _setLines(app.st, []);
    return;
  }
  dir.sel = _clamp(dir.sel, 0, itins.length - 1);
  box.innerHTML = `<ol class="tk-map-itins">${itins.map((it, n) => _itinHtml(app, it, n)).join("")}</ol>`;
  const it = itins[dir.sel];
  _drawTransit(app, it);
  const fitKey = `${_routeKey(app, "transit")}#${dir.sel}`;
  if (dir.fitted !== fitKey) {
    dir.fitted = fitKey;
    _frame(app.st, _bboxArray(it.bbox) || _bboxOf(it.legs.flatMap((leg) => _arr(leg?.geometry))));
  }
}

function _itinHtml(app, it, n) {
  const dir = app.dir;
  const on = n === dir.sel;
  const open = n === dir.open;
  const tz = _str(it.tz, 64);
  const legs = _arr(it.legs).filter((leg) => leg && typeof leg === "object");
  const badges = legs
    .filter((leg) => !_isWalk(leg.mode) || Number(leg.duration) >= 60 || legs.length === 1)
    .map((leg) => _badge(app, leg))
    .join('<span class="tk-map-chev" aria-hidden="true">›</span>');
  const transfers = Number(it.transfers) || 0;
  const walkOnly = legs.length > 0 && legs.every((leg) => _isWalk(leg.mode));
  const facts = [
    walkOnly ? _s(app, "dir.walkOnly") : transfers ? _s(app, transfers === 1 ? "dir.transfer1" : "dir.transfers", { n: transfers }) : _s(app, "dir.direct"),
    !walkOnly && Number(it.walk) > 0 ? _s(app, "dir.walk", { d: _dist(app, it.walk) }) : "",
  ]
    .filter(Boolean)
    .map(_esc)
    .join(" · ");
  const flags = [
    legs.some((leg) => leg.cancelled) ? `<span class="tk-tag tk-warm">${_h(app, "dir.cancelled")}</span>` : "",
    legs.some((leg) => _arr(leg.alerts).length) ? `<span class="tk-tag tk-warm">${_svg(ICON.alert, 12)}${_h(app, "dir.alerts")}</span>` : "",
  ].join("");
  const ids = `tki${app.id}-${n}`;
  const last = legs[legs.length - 1];
  const arrival = last
    ? `<li class="tk-map-leg tk-map-legend"><span class="tk-map-legtime">${_esc(_fmtTime(app, last.to?.time, tz))}</span><div><b>${_esc(_str(last.to?.name, 200) || _s(app, "dir.arrival"))}</b></div></li>`
    : "";
  return `<li class="tk-map-itin${on ? " tk-on" : ""}"><button type="button" class="tk-map-itinhead" data-app-act="itin" data-n="${n}" aria-expanded="${open}" aria-controls="${ids}"><span class="tk-map-rtop"><b>${_esc(_fmtTime(app, it.start, tz))} – ${_esc(_fmtTime(app, it.end, tz))}</b><span>${_esc(_dur(app, it.duration))}</span>${flags}</span><span class="tk-map-badges">${badges}</span><span class="tk-m">${facts}</span></button><ol class="tk-map-legs" id="${ids}"${open ? "" : " hidden"}>${legs.map((leg) => _legHtml(app, leg, tz)).join("")}${arrival}</ol></li>`;
}

function _legHtml(app, leg, tz) {
  const color = _color(leg.color);
  const style = color ? ` style="--tk-leg:${color}"` : "";
  const from = leg.from || {};
  const late = leg.realtime && from.scheduled && from.time && from.scheduled !== from.time ? `<span class="tk-m tk-map-sched">${_h(app, "dir.scheduled", { time: _fmtTime(app, from.scheduled, tz) })}</span>` : "";
  const live = leg.realtime ? `<span class="tk-map-livetag">${_h(app, "dir.realtime")}</span>` : "";
  const stops = Number(leg.stops) > 0 ? _s(app, Number(leg.stops) === 1 ? "dir.stop1" : "dir.stops", { n: leg.stops }) : "";
  const detail = _isWalk(leg.mode)
    ? `${_badge(app, leg)} ${_h(app, "dir.walkLeg")}${[_dist(app, leg.distance), _dur(app, leg.duration)].filter(Boolean).map((x) => ` · ${_esc(x)}`).join("")}`
    : `${_badge(app, leg)}${leg.headsign ? ` ${_h(app, "dir.towards", { headsign: _str(leg.headsign, 120) })}` : ""}${[stops, _dur(app, leg.duration)].filter(Boolean).map((x) => ` · ${_esc(x)}`).join("")}${leg.agency ? `<span class="tk-m"> · ${_esc(_str(leg.agency, 80))}</span>` : ""}`;
  const cancelled = leg.cancelled ? `<span class="tk-tag tk-warm">${_h(app, "dir.cancelled")}</span>` : "";
  const alerts = _arr(leg.alerts)
    .slice(0, 3)
    .map((al) => {
      const title = _str(al?.title, 200);
      const text = _str(al?.text, 1000);
      if (!title && !text) return "";
      return text && title ? `<details class="tk-map-alert"><summary>${_svg(ICON.alert, 14)}${_esc(title)}</summary><p class="tk-m">${_esc(text)}</p></details>` : `<p class="tk-map-alert">${_svg(ICON.alert, 14)}${_esc(title || text)}</p>`;
    })
    .join("");
  return `<li class="tk-map-leg" data-walk="${_isWalk(leg.mode) ? 1 : 0}"${style}><span class="tk-map-legtime">${_esc(_fmtTime(app, from.time, tz))}${live}</span><div><b>${_esc(_str(from.name, 200))}</b>${late}${cancelled}<p class="tk-map-legline">${detail}</p>${alerts}</div></li>`;
}

function _drawTransit(app, it) {
  const st = app.st;
  if (!st || !it) return;
  const legs = _arr(it.legs).filter((leg) => leg && typeof leg === "object");
  _setLines(
    st,
    legs.map((leg) => ({ points: _arr(leg.geometry), kind: _isWalk(leg.mode) ? "walk" : "leg", color: _color(leg.color) })),
  );
  _clearMarks(st, ".tk-map-stepdot, .tk-map-stop");
  for (const leg of legs) {
    if (_isWalk(leg.mode)) continue;
    for (const stop of [leg.from, leg.to]) {
      const el = _mark(st, "tk-map-stop", stop?.at, "", { title: _str(stop?.name, 120) });
      if (el && _color(leg.color)) el.style.borderColor = _color(leg.color);
    }
  }
  _render(st);
}

function _drawEnds(app) {
  const st = app.st;
  if (!st) return;
  _clearMarks(st, ".tk-map-end");
  if (app.view.v !== "dir" || !app.dir) return;
  if (_pairOf(app.dir.from)) _mark(st, "tk-map-end", app.dir.from.at, "", { "data-end": "from", role: "img", "aria-label": `${_s(app, "dir.from")}: ${_endLabel(app, app.dir.from)}` });
  if (_pairOf(app.dir.to)) _mark(st, "tk-map-end", app.dir.to.at, PIN_SVG, { "data-end": "to", role: "img", "aria-label": `${_s(app, "dir.to")}: ${_endLabel(app, app.dir.to)}` });
  _render(st);
  if (!(_pairOf(app.dir.from) && _pairOf(app.dir.to))) {
    const one = _point(app.dir.from?.at) || _point(app.dir.to?.at);
    if (one) _revealPoint(st, one[0], one[1]);
  }
}

function _clearRoute(app) {
  if (!app.st) return;
  _setLines(app.st, []);
  _clearMarks(app.st, ".tk-map-end, .tk-map-stepdot, .tk-map-stop");
}

function _setEnd(app, side, end, { route = true } = {}) {
  const dir = app.dir;
  if (!dir) return;
  dir[side] = end;
  dir.fitted = "";
  dir.sel = 0;
  dir.open = -1;
  const input = app.body.querySelector(`.tk-map-din[data-end="${side}"]`);
  if (input) input.value = _endLabel(app, end);
  _syncDir(app);
  _drawEnds(app);
  if (route) _routeAll(app);
}

function _swap(app) {
  const dir = app.dir;
  if (!dir) return;
  const from = dir.from;
  dir.from = dir.to;
  dir.to = from;
  dir.fitted = "";
  dir.sel = 0;
  dir.open = -1;
  for (const side of ["from", "to"]) {
    const input = app.body.querySelector(`.tk-map-din[data-end="${side}"]`);
    if (input) input.value = _endLabel(app, dir[side]);
  }
  _syncDir(app);
  _drawEnds(app);
  _routeAll(app);
}

function _setMode(app, mode) {
  const dir = app.dir;
  if (!dir || !MODES.includes(mode) || dir.mode === mode) return;
  dir.mode = mode;
  dir.auto = false;
  dir.sel = 0;
  dir.open = -1;
  dir.fitted = "";
  _syncDir(app);
  _clearMarks(app.st, ".tk-map-stepdot");
  _renderDirResults(app);
  if (_pairOf(dir.from) && _pairOf(dir.to)) void _routeMode(app, mode);
}

function _setWhen(app) {
  const dir = app.dir;
  if (!dir) return;
  const kind = app.body.querySelector(".tk-map-dwhenkind")?.value || "now";
  const input = app.body.querySelector(".tk-map-dwhenat");
  if (input) {
    input.hidden = kind === "now";
    if (!input.value) input.value = _localNow();
  }
  const value = kind === "now" ? "" : String(input?.value || "").slice(0, 16);
  const valid = kind === "now" || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value);
  dir.when = { kind: valid && ["depart", "arrive"].includes(kind) ? kind : "now", value: valid && kind !== "now" ? value : "" };
  dir.fitted = "";
  dir.sel = 0;
  dir.open = -1;
  _syncDir(app);
  if (dir.mode === "transit") {
    _renderDirResults(app);
    if (_pairOf(dir.from) && _pairOf(dir.to)) void _routeMode(app, "transit");
  }
}

function _selectRoute(app, n) {
  const dir = app.dir;
  if (!dir) return;
  dir.sel = Number(n) || 0;
  _clearMarks(app.st, ".tk-map-stepdot");
  _renderDirResults(app);
}

function _toggleItin(app, n) {
  const dir = app.dir;
  if (!dir) return;
  const i = Number(n) || 0;
  if (dir.sel !== i) {
    dir.sel = i;
    dir.open = i;
  } else {
    dir.open = dir.open === i ? -1 : i;
  }
  _renderDirResults(app);
  _focus(app.body.querySelector(`.tk-map-itinhead[data-n="${i}"]`));
}

function _showStep(app, n) {
  const res = app.dir?.results.get(app.dir.mode);
  const step = _arr(res?.data?.routes?.[app.dir.sel]?.steps)[Number(n)];
  const at = _point(step?.at);
  if (!at || !app.st) return;
  for (const btn of app.body.querySelectorAll(".tk-map-step")) btn.classList.toggle("tk-on", btn.dataset.n === String(n));
  _clearMarks(app.st, ".tk-map-stepdot");
  _mark(app.st, "tk-map-stepdot", at);
  _centerOn(app.st, at[0], at[1], STEP_ZOOM);
  _render(app.st);
}

function _openDir(app, { from = null, to = null } = {}) {
  _go(app, { v: "dir", mode: "", from, to });
}

function _dirToPlace(app) {
  const place = app.place;
  if (!place) return;
  const at = _point(place.data?.place?.at) || _point(place.seed.at);
  if (!at) return;
  _dirFromMe(app, { at, name: _cleanName(place.data?.place?.name || place.seed.name), osm: place.osm });
}

// The search's own centre as the start, when there is one and it isn't the destination itself.
const _refFrom = (app, at) => {
  const ref = _point(app.card.dataset.ref);
  const refName = app.card.querySelector(".tk-map-ref")?.getAttribute("aria-label") || "";
  return ref && (!at || _distanceM(ref, at) > 30) ? { at: ref, name: _cleanName(refName) } : null;
};

const _geoDenied = () => {
  try {
    return sessionStorage.getItem(GEO_DENIED_KEY) === "1";
  } catch {
    return false;
  }
};

function _geoDeny() {
  try {
    sessionStorage.setItem(GEO_DENIED_KEY, "1");
  } catch (err) {
    console.debug("[trankil-maps] denial not kept", err?.name);
  }
}

function _meNotice(app, fallback) {
  const note = app.body.querySelector(".tk-map-dnote");
  if (!note) return;
  note.hidden = false;
  note.textContent = fallback ? _s(app, "dir.meFallback", { name: _endLabel(app, fallback) }) : _s(app, "dir.meEmpty");
}

// Directions to a place start from the visitor's location: asked on this click (a user gesture), shown as "My location"
// while it comes, routed as soon as it's there. Unavailable, refused or too slow, the start is the search's centre (or
// left for the visitor to choose), with a word saying why. A refusal is remembered for the session.
function _dirFromMe(app, to) {
  const fallback = _refFrom(app, _point(to.at));
  if (!navigator.geolocation || _geoDenied()) {
    _openDir(app, { from: fallback, to });
    _meNotice(app, fallback);
    if (!fallback) _focus(app.body.querySelector('.tk-map-din[data-end="from"]'));
    return;
  }
  _openDir(app, { from: { me: true, name: _s(app, "dir.myLocation") }, to });
  const me = app.dir?.from;
  if (!me?.me || _pairOf(me)) return;
  const waiting = () => app.view.v === "dir" && app.dir?.from === me;
  let done = false;
  let timer = 0;
  const fail = (denied) => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    if (denied) _geoDeny();
    if (!waiting()) return;
    _setEnd(app, "from", fallback);
    _meNotice(app, fallback);
    if (!fallback) _focus(app.body.querySelector('.tk-map-din[data-end="from"]'));
  };
  timer = setTimeout(() => fail(false), ME_TIMEOUT_MS);
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (!waiting()) return;
      const at = [pos.coords.latitude, pos.coords.longitude];
      if (app.st) _youDot(app.st, at[0], at[1]);
      if (app.dir.auto) app.dir.mode = _defaultMode({ from: { at }, to: app.dir.to });
      _setEnd(app, "from", { at, name: _s(app, "dir.myLocation"), me: true });
    },
    (err) => {
      console.debug("[trankil-maps] location unavailable", err?.code);
      fail(err?.code === 1);
    },
    { enableHighAccuracy: false, timeout: ME_TIMEOUT_MS, maximumAge: 60000 },
  );
}

function _useMyLocation(app, side) {
  const note = app.body.querySelector(".tk-map-dnote");
  const say = (key) => {
    if (!note) return;
    note.hidden = false;
    note.textContent = _s(app, key);
  };
  if (!navigator.geolocation) {
    say("dir.locationFailed");
    return;
  }
  const input = app.body.querySelector(`.tk-map-din[data-end="${side}"]`);
  if (input) {
    input.value = "";
    input.placeholder = _s(app, "dir.locating");
  }
  _closeSugg(app);
  _announce(app, _s(app, "dir.locating"));
  const dir = app.dir;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      if (app.dir !== dir) return;
      const at = [pos.coords.latitude, pos.coords.longitude];
      if (input) input.placeholder = _s(app, `dir.${side}Ph`);
      say("dir.locationNote");
      if (app.st) _youDot(app.st, at[0], at[1]);
      _setEnd(app, side, { at, name: _s(app, "dir.myLocation"), me: true });
    },
    (err) => {
      if (app.dir !== dir) return;
      if (input) input.placeholder = _s(app, `dir.${side}Ph`);
      say("dir.locationFailed");
      _announce(app, _s(app, "dir.locationFailed"));
      console.debug("[trankil-maps] location unavailable", err?.code);
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
  );
}

// ---- From/To autocomplete: places on screen, saved places, then this instance's /geocode ----
const _localSuggestions = (app, q) => {
  const f = _fold(q);
  const out = [];
  if (!f) {
    out.push({ me: true, name: _s(app, "dir.myLocation") });
    for (const s of _savedList().slice(0, 4)) out.push({ name: s.name, label: s.addr || s.kind, at: _point(s.at), osm: s.osm, saved: true });
    return out;
  }
  if (_fold(_s(app, "dir.myLocation")).startsWith(f)) out.push({ me: true, name: _s(app, "dir.myLocation") });
  for (const item of app.card.querySelectorAll(".tk-map-item[data-osm]")) {
    const seed = _seedFromItem(app, item);
    if (seed?.at && _fold(seed.name).includes(f)) out.push({ name: seed.name, label: [seed.kind, seed.addr].filter(Boolean).join(" · "), at: seed.at, osm: seed.osm });
  }
  for (const s of _savedList()) if (_fold(s.name).includes(f)) out.push({ name: s.name, label: s.addr || s.kind, at: _point(s.at), osm: s.osm, saved: true });
  return _dedupe(out).slice(0, 4);
};

const _cleanSugg = (p) => {
  const at = _point(p?.at);
  return at ? { name: _cleanName(p.name) || _cleanName(p.label), label: [_str(p.kind, 60), _str(p.label, 200)].filter(Boolean).join(" · "), at, osm: _isOsm(p.osm) ? p.osm : "" } : null;
};

const _dedupe = (items) => {
  const seen = new Set();
  return items.filter((it) => {
    const key = it.me ? "me" : it.osm || `${it.name}|${it.at ? _pair(it.at) : ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

function _openSugg(app, input, items, note = "", remote = false) {
  const list = input.parentElement?.querySelector(".tk-map-sugg");
  if (!list) return;
  if (!items.length && !note) {
    _closeSugg(app);
    return;
  }
  app.sugg = { input, items, active: -1, q: input.value.trim(), remote };
  input.removeAttribute("aria-activedescendant");
  list.innerHTML =
    items
      .map(
        (it, n) =>
          `<li role="option" id="${input.id}-o${n}" data-n="${n}" aria-selected="false">${_svg(it.me ? ICON.locate : it.saved ? ICON.saved : ICON.pin, 16)}<span><span class="tk-map-sname">${_esc(it.name)}</span>${it.label ? `<span class="tk-m">${_esc(it.label)}</span>` : ""}</span></li>`,
      )
      .join("") + (note ? `<li class="tk-map-snote tk-m" role="presentation">${_esc(note)}</li>` : "");
  list.hidden = false;
  input.setAttribute("aria-expanded", "true");
}

function _closeSugg(app) {
  clearTimeout(app.suggTimer);
  app.sugg = null;
  for (const list of app.body.querySelectorAll(".tk-map-sugg")) {
    list.hidden = true;
    list.innerHTML = "";
  }
  for (const el of app.body.querySelectorAll(".tk-map-din")) {
    el.setAttribute("aria-expanded", "false");
    el.removeAttribute("aria-activedescendant");
  }
}

function _onDirInput(app, input) {
  const side = input.dataset.end;
  const dir = app.dir;
  if (!dir) return;
  if (dir[side]) {
    dir[side] = null;
    dir.fitted = "";
    _syncDir(app);
    _drawEnds(app);
    _renderDirResults(app);
  }
  clearTimeout(app.suggTimer);
  const q = input.value.trim();
  const local = _localSuggestions(app, q);
  const typing = app.autocomplete !== false;
  _openSugg(app, input, local, q.length >= SUGGEST_MIN ? _s(app, typing ? "loading" : "dir.pressEnter") : "");
  if (q.length < SUGGEST_MIN || !typing) return;
  app.suggTimer = setTimeout(() => void _remoteSuggest(app, input, q, true), SUGGEST_DELAY_MS);
}

async function _remoteSuggest(app, input, q, complete) {
  const st = app.st;
  const params = { q, lang: app.api };
  if (complete) params.complete = "1";
  if (st) {
    const c = _unproject(st.cx, st.cy, st.z);
    params.near = _pair([_clamp(c.lat, -85, 85), _wrapLon(c.lon)]);
  }
  if (!complete) _openSugg(app, input, _localSuggestions(app, q), _s(app, "loading"));
  const out = await _get(app, "geocode", "/geocode", params);
  if (out.aborted || input.value.trim() !== q || !input.isConnected) return;
  const local = _localSuggestions(app, q);
  if (out.ok && complete && out.data.autocomplete === false) {
    app.autocomplete = false;
    if (document.activeElement === input) _openSugg(app, input, local, _s(app, "dir.pressEnter"));
    return;
  }
  if (out.ok && complete && out.data.autocomplete === true) app.autocomplete = true;
  const remote = out.ok ? _arr(out.data.places).map(_cleanSugg).filter(Boolean) : [];
  const items = _dedupe([...local, ...remote]).slice(0, SUGGEST_MAX);
  const note = out.ok ? (items.length ? "" : _s(app, "dir.noMatch")) : _s(app, `errors.${out.error}`);
  _openSugg(app, input, items, note, out.ok);
}

function _moveSugg(app, delta) {
  const sugg = app.sugg;
  if (!sugg?.items.length) return;
  const n = sugg.items.length;
  sugg.active = sugg.active < 0 ? (delta > 0 ? 0 : n - 1) : sugg.active + delta;
  if (sugg.active >= n || sugg.active < 0) sugg.active = -1;
  const list = sugg.input.parentElement.querySelector(".tk-map-sugg");
  for (const li of list.querySelectorAll('[role="option"]')) {
    const on = Number(li.dataset.n) === sugg.active;
    li.setAttribute("aria-selected", on ? "true" : "false");
    if (on) li.scrollIntoView({ block: "nearest" });
  }
  if (sugg.active >= 0) sugg.input.setAttribute("aria-activedescendant", `${sugg.input.id}-o${sugg.active}`);
  else sugg.input.removeAttribute("aria-activedescendant");
}

function _enterSugg(app, input) {
  const sugg = app.sugg && app.sugg.input === input ? app.sugg : null;
  const q = input.value.trim();
  if (sugg && sugg.active >= 0) {
    _pickSugg(app, sugg.active);
    return;
  }
  if (sugg && sugg.remote && sugg.q === q && sugg.items.length) {
    _pickSugg(app, 0);
    return;
  }
  if (q.length >= SUGGEST_MIN) {
    clearTimeout(app.suggTimer);
    void _remoteSuggest(app, input, q, false);
    return;
  }
  if (sugg?.items.length) _pickSugg(app, 0);
}

function _pickSugg(app, n) {
  const sugg = app.sugg;
  const item = sugg?.items[Number(n)];
  if (!item) return;
  const side = sugg.input.dataset.end;
  _closeSugg(app);
  if (item.me) {
    _useMyLocation(app, side);
    return;
  }
  _setEnd(app, side, { at: item.at, name: item.name, ...(item.osm ? { osm: item.osm } : {}) });
  const other = side === "from" ? "to" : "from";
  if (!_pairOf(app.dir[other])) _focus(app.body.querySelector(`.tk-map-din[data-end="${other}"]`));
}

// ---- What's here (right click or long press on the map) ----
function _hereAt(app, x, y) {
  const st = app.st;
  if (!st) return;
  const { w, h } = _dims(st);
  const p = _unproject(st.cx - w / 2 + x, st.cy - h / 2 + y, st.z);
  const at = [_clamp(p.lat, -85, 85), _wrapLon(p.lon)];
  _closeHere(app);
  const el = _mark(
    st,
    "tk-map-here",
    at,
    `<span class="tk-map-hdot" aria-hidden="true"></span><div class="tk-map-hcard"><button type="button" class="tk-map-hx" data-app-act="here-close" aria-label="${_h(app, "close")}">${_svg(ICON.close, 16)}</button><p class="tk-map-hname">${_h(app, "here.title")}</p><p class="tk-m tk-map-hlabel">${_esc(_pair(at))}</p><div class="tk-map-hacts"><button type="button" class="tk-chip" data-app-act="here-to">${_h(app, "here.to")}</button><button type="button" class="tk-chip" data-app-act="here-from">${_h(app, "here.from")}</button></div></div>`,
    { role: "dialog", "aria-label": _s(app, "here.title") },
  );
  if (!el) return;
  st.canvas.querySelector(".tk-map-pop")?.append(el);
  app.here = { el, at, place: null };
  _render(st);
  _focus(el.querySelector('[data-app-act="here-to"]'));
  void _loadHere(app, app.here);
}

async function _loadHere(app, here) {
  const out = await _get(app, "reverse", "/reverse", { at: _pair(here.at), lang: app.api });
  if (app.here !== here || out.aborted) return;
  const name = here.el.querySelector(".tk-map-hname");
  const label = here.el.querySelector(".tk-map-hlabel");
  if (!out.ok || !out.data.place) {
    if (name) name.textContent = _s(app, "here.point");
    if (label && !out.ok && out.error !== "not-found") label.textContent = `${_pair(here.at)} · ${_s(app, `errors.${out.error}`)}`;
    return;
  }
  const place = out.data.place;
  here.place = {
    name: _cleanName(place.name) || _cleanName(place.label),
    label: _str(place.label, 200),
    kind: _str(place.kind, 120),
    osm: _isOsm(place.osm) ? place.osm : "",
    at: _point(place.at),
  };
  if (name) name.textContent = here.place.name || _s(app, "here.point");
  if (label) label.textContent = [here.place.kind, here.place.label && here.place.label !== here.place.name ? here.place.label : _pair(here.at)].filter(Boolean).join(" · ");
  if (here.place.osm) here.el.querySelector(".tk-map-hacts")?.insertAdjacentHTML("beforeend", `<button type="button" class="tk-chip" data-app-act="here-open">${_h(app, "here.open")}</button>`);
}

function _closeHere(app) {
  if (!app.here) return;
  app.here.el.remove();
  app.here = null;
}

function _hereEnd(app) {
  const here = app.here;
  if (!here) return null;
  return { at: here.at, name: _cleanName(here.place?.name || _s(app, "here.point")), ...(here.place?.osm ? { osm: here.place.osm } : {}) };
}

function _hereDirections(app, side) {
  const end = _hereEnd(app);
  if (!end) return;
  _closeHere(app);
  if (app.view.v === "dir" && app.dir) {
    _setEnd(app, side, end);
    return;
  }
  if (side === "to") _dirFromMe(app, end);
  else _openDir(app, { from: end });
}

function _hereOpen(app) {
  const here = app.here;
  if (!here?.place?.osm) return;
  const seed = { osm: here.place.osm, name: here.place.name, kind: here.place.kind, at: here.place.at || here.at, addr: here.place.label };
  _closeHere(app);
  _openPlace(app, seed);
}

// ---- Share ----
async function _share(app) {
  const url = _shareUrl(location.href, history.state, _buildHash(app.view));
  try {
    await navigator.clipboard.writeText(url);
    _toast(app, _s(app, "copied"));
    _announce(app, _s(app, "copied"));
  } catch {
    _toast(app, _s(app, "copyHint"), url);
  }
}

// ---- The Maps tab: on the other tabs, shown only once /has finds something for the search ----
const MAPS_TAB = `tab:${String(__PLUGIN_ID__).toLowerCase()}-tab`;
const _tabKnown = new Map();
const _tabAsking = new Set();
let _tabAlways = false;

const _currentSearch = () => {
  const now = window.degoog?.results?.current?.();
  if (now) return { query: String(now.query || ""), type: String(now.type || "") };
  const st = history.state;
  return st?.degoog ? { query: String(st.query || ""), type: String(st.type || "") } : { query: "", type: "" };
};

function _syncMapsTab() {
  const el = document.querySelector(`#results-tabs .results-tab[data-type="${MAPS_TAB}"]`);
  if (!el) return;
  const search = _currentSearch();
  const state = _tabState(search, MAPS_TAB, _tabKnown, _tabAlways);
  if (el.dataset.tkMaps !== state) el.dataset.tkMaps = state;
  if (state === "pending") void _askMapsTab(search.query.trim());
}

async function _askMapsTab(q) {
  if (_tabAsking.has(q)) return;
  _tabAsking.add(q);
  const body = await fetch(`${API}/has?${new URLSearchParams({ q })}`)
    .then((res) => (res.ok ? res.json() : null))
    .catch(() => null);
  _tabAsking.delete(q);
  if (body?.always === true) _tabAlways = true;
  _remember(_tabKnown, q, _tabAnswer(body));
  _syncMapsTab();
}

function _watchMapsTab() {
  const bar = document.querySelector("#results-tabs");
  if (!bar) {
    const wait = new MutationObserver(() => {
      if (!document.querySelector("#results-tabs")) return;
      wait.disconnect();
      _watchMapsTab();
    });
    wait.observe(document.documentElement, { childList: true, subtree: true });
    return;
  }
  const observer = new MutationObserver(_syncMapsTab);
  observer.observe(bar, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  const meta = document.querySelector("#results-meta");
  if (meta) observer.observe(meta, { childList: true, subtree: true, characterData: true });
  for (const type of ["degoog-results-api-ready", "degoog-results-ready", "degoog-results-settled"]) {
    window.addEventListener(type, _syncMapsTab);
  }
  _syncMapsTab();
}

_watchMapsTab();

// ---- Events ----
let _pinFrame = 0;
window.addEventListener("resize", () => {
  cancelAnimationFrame(_pinFrame);
  _pinFrame = requestAnimationFrame(() => {
    for (const card of document.querySelectorAll(`${ROOT}[data-view="tab"]`)) _pin(card);
  });
});

function _scan() {
  for (const card of document.querySelectorAll(`${ROOT}[data-view="tab"]:not([data-pinned])`)) {
    card.dataset.pinned = "1";
    _pin(card);
  }
  for (const card of document.querySelectorAll(`${LIVE}:not([data-ready])`)) _setup(card);
  for (const canvas of observed) {
    if (canvas.isConnected) continue;
    _resizer?.unobserve(canvas);
    observed.delete(canvas);
  }
}

const _stateOf = (target) => {
  const canvas = target instanceof Element ? target.closest(CANVAS) : null;
  return canvas ? states.get(canvas.closest(ROOT)) : null;
};

const _screenPoint = (st, e) => {
  const rect = st.canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
};

const _pinchDistance = (st) => {
  const [a, b] = [...st.pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y) || 1;
};

const _pinchMid = (st) => {
  const [a, b] = [...st.pointers.values()];
  return _screenPoint(st, { clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
};

function _sample(st, e) {
  const t = e.timeStamp || performance.now();
  st.samples.push({ t, x: e.clientX, y: e.clientY });
  while (st.samples.length > 2 && t - st.samples[0].t > 150) st.samples.shift();
}

const _onControl = (target) => target instanceof Element && Boolean(target.closest("button, a, input, select, textarea, .tk-map-here, .tk-r-hit"));

new MutationObserver((mutations) => {
  for (const m of mutations) {
    for (const node of m.addedNodes) {
      if (node.nodeType === 1 && (node.matches(ROOT) || node.querySelector(ROOT))) {
        _scan();
        return;
      }
    }
  }
}).observe(document.documentElement, { childList: true, subtree: true });

_scan();

document.addEventListener(
  "error",
  (e) => {
    if (!(e.target instanceof HTMLImageElement)) return;
    if (e.target.closest(`${ROOT} :is(.tk-map-tiles, .tk-map-under)`)) e.target.classList.add("tk-map-broken");
    else e.target.closest(`${ROOT} .tk-map-shot`)?.classList.add("tk-map-broken");
  },
  true,
);

function _cancelPress(st) {
  if (!st?.press) return;
  clearTimeout(st.press);
  st.press = 0;
}

document.addEventListener("pointerdown", (e) => {
  if (e.button > 0 || _onControl(e.target)) return;
  const st = _stateOf(e.target);
  if (!st) return;
  if (!st.pinch) _halt(st);
  st.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  st.canvas.setPointerCapture?.(e.pointerId);
  if (st.pointers.size === 1) {
    st.drag = { x: e.clientX, y: e.clientY, cx: st.cx, cy: st.cy, moved: false };
    st.samples = [];
    _sample(st, e);
    const app = apps.get(st.card);
    _cancelPress(st);
    if (app && e.pointerType !== "mouse") {
      const at = _screenPoint(st, e);
      st.press = setTimeout(() => {
        st.press = 0;
        if (!st.drag || st.drag.moved || st.pointers.size !== 1) return;
        st.drag = null;
        st.swallowClick = true;
        st.pressedAt = Date.now();
        _hereAt(app, at.x, at.y);
      }, LONG_PRESS_MS);
    }
  }
  if (st.pointers.size === 2) {
    _cancelPress(st);
    st.drag = null;
    const mid = _pinchMid(st);
    st.pinch = { d: _pinchDistance(st), z: _ez(st), mid, ..._anchorAt(st, mid.x, mid.y) };
    _holdInview(st);
    _animClass(st);
  }
});

document.addEventListener("pointermove", (e) => {
  const st = _stateOf(e.target);
  if (!st || !st.pointers.has(e.pointerId)) return;
  st.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (st.pinch && st.pointers.size === 2) {
    const mid = _pinchMid(st);
    st.pinch.mid = mid;
    clearTimeout(st.settleTimer);
    st.settling = true;
    _zoomAt(st, st.pinch.z + Math.log2(_pinchDistance(st) / st.pinch.d), mid.x, mid.y, st.pinch.wx, st.pinch.wy);
    _schedule(st);
    return;
  }
  if (!st.drag) return;
  const dx = e.clientX - st.drag.x;
  const dy = e.clientY - st.drag.y;
  if (!st.drag.moved && Math.abs(dx) + Math.abs(dy) < DRAG_THRESHOLD) return;
  _cancelPress(st);
  if (!st.drag.moved) {
    st.drag.moved = true;
    _holdInview(st);
    st.canvas.classList.add("tk-map-dragging");
    _animClass(st);
  }
  _sample(st, e);
  st.cx = st.drag.cx - dx / st.s;
  st.cy = st.drag.cy - dy / st.s;
  _schedule(st);
});

function _release(e) {
  const st = _stateOf(e.target);
  if (!st || !st.pointers.has(e.pointerId)) return;
  st.pointers.delete(e.pointerId);
  _cancelPress(st);
  if (st.pointers.size === 1) {
    const [rest] = [...st.pointers.values()];
    st.pinch = null;
    st.drag = { x: rest.x, y: rest.y, cx: st.cx, cy: st.cy, moved: true };
    st.samples = [];
    return;
  }
  if (st.pointers.size) return;
  const moved = st.drag?.moved;
  const pinched = Boolean(st.pinch);
  const last = st.pinch?.mid || (st.samples.length ? _screenPoint(st, { clientX: st.samples[st.samples.length - 1].x, clientY: st.samples[st.samples.length - 1].y }) : null);
  st.drag = null;
  st.pinch = null;
  st.canvas.classList.remove("tk-map-dragging");
  _animClass(st);
  if (!moved && !pinched) return;
  st.swallowClick = true;
  setTimeout(() => {
    st.swallowClick = false;
  }, 0);
  if (st.s !== 1) _snap(st, last?.x, last?.y);
  else if (pinched || !_glideFrom(st)) _moved(st);
}

document.addEventListener("pointerup", _release);
document.addEventListener("pointercancel", _release);

document.addEventListener(
  "wheel",
  (e) => {
    const st = _stateOf(e.target);
    if (!st) return;
    // The full-screen tab has no page to scroll, so the wheel zooms; the small card on the All tab keeps Ctrl + wheel
    // so scrolling the page over it still scrolls the page.
    const full = st.canvas.closest('[data-view="tab"]');
    if (!full && !e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    if (st.pointers.size || (e.ctrlKey && st.gestureZ !== undefined)) return;
    const p = _screenPoint(st, e);
    if (_isNotch(e)) _zoomStep(st, e.deltaY < 0 ? 1 : -1, p.x, p.y);
    else _zoomBy(st, _wheelLevels(e), p.x, p.y);
  },
  { passive: false },
);

// Safari sends a trackpad pinch as gesture events instead of Ctrl + wheel.
document.addEventListener("gesturestart", (e) => {
  const st = _stateOf(e.target);
  if (!st) return;
  e.preventDefault();
  if (st.pointers.size) return;
  st.gestureZ = _ez(st);
  st.gestureScale = 1;
});

document.addEventListener("gesturechange", (e) => {
  const st = _stateOf(e.target);
  if (!st) return;
  e.preventDefault();
  if (st.gestureZ === undefined || st.pointers.size || !(e.scale > 0)) return;
  const p = _screenPoint(st, e);
  _zoomBy(st, Math.log2(e.scale / st.gestureScale), p.x, p.y);
  st.gestureScale = e.scale;
});

document.addEventListener("gestureend", (e) => {
  const st = _stateOf(e.target);
  if (!st) return;
  e.preventDefault();
  st.gestureZ = undefined;
});

document.addEventListener("dblclick", (e) => {
  if (_onControl(e.target)) return;
  const st = _stateOf(e.target);
  if (!st) return;
  e.preventDefault();
  const p = _screenPoint(st, e);
  _zoomStep(st, e.shiftKey ? -1 : 1, p.x, p.y);
});

document.addEventListener("contextmenu", (e) => {
  if (_onControl(e.target)) return;
  const st = _stateOf(e.target);
  const app = st ? apps.get(st.card) : null;
  if (!app) return;
  e.preventDefault();
  _cancelPress(st);
  if (Date.now() - st.pressedAt < 1000) return;
  st.drag = null;
  const p = _screenPoint(st, e);
  _hereAt(app, p.x, p.y);
});

document.addEventListener("keydown", (e) => {
  if (!(e.target instanceof Element) || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.matches(CANVAS) && e.key !== "Escape") {
    const st = states.get(e.target.closest(ROOT));
    if (!st) return;
    const app = apps.get(st.card);
    const pan = { ArrowLeft: [-PAN_STEP, 0], ArrowRight: [PAN_STEP, 0], ArrowUp: [0, -PAN_STEP], ArrowDown: [0, PAN_STEP] }[e.key];
    if (pan) {
      const target = st.panim ? { x: st.panim.tx, y: st.panim.ty } : { x: st.cx, y: st.cy };
      _panTo(st, target.x + pan[0] / st.s, target.y + pan[1] / st.s);
    } else if (e.key === "+" || e.key === "=") _zoomStep(st, 1);
    else if (e.key === "-" || e.key === "_") _zoomStep(st, -1);
    else if (app && (e.key === "Enter" || e.key === "ContextMenu")) {
      const { w, h } = _dims(st);
      const offset = _offsetLeft(st.card);
      _hereAt(app, offset + (w - offset) / 2, h / 2);
    } else return;
    e.preventDefault();
    return;
  }
  const app = _appOf(e.target) || (e.target === document.body ? _apps().find((a) => a.card.isConnected) : null);
  if (app) _appKeydown(app, e);
});

function _appKeydown(app, e) {
  const target = e.target;
  if (app.lightbox) {
    if (e.key === "Escape") _closeLightbox(app);
    else if (e.key === "ArrowLeft") _stepLightbox(app, -1);
    else if (e.key === "ArrowRight") _stepLightbox(app, 1);
    else if (e.key === "Tab") {
      const items = [...app.lightbox.box.querySelectorAll("button, a[href]")];
      const i = items.indexOf(document.activeElement);
      _focus(items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length]);
    } else return;
    e.preventDefault();
    return;
  }
  if (target.matches(".tk-map-din")) {
    const open = Boolean(app.sugg && app.sugg.input === target);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!open) _openSugg(app, target, _localSuggestions(app, target.value.trim()));
      else _moveSugg(app, e.key === "ArrowDown" ? 1 : -1);
      e.preventDefault();
      return;
    }
    if (e.key === "Enter") {
      _enterSugg(app, target);
      e.preventDefault();
      return;
    }
    if (e.key === "Escape" && open) {
      _closeSugg(app);
      e.preventDefault();
      return;
    }
  }
  if (target.matches('[role="tab"]') && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
    const tabs = [...target.parentElement.querySelectorAll('[role="tab"]')];
    const i = tabs.indexOf(target);
    const next = e.key === "Home" ? tabs[0] : e.key === "End" ? tabs[tabs.length - 1] : tabs[(i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
    if (next) {
      const sel = next.dataset.tab ? `[role="tab"][data-tab="${next.dataset.tab}"]` : `[role="tab"][data-mode="${next.dataset.mode}"]`;
      next.click();
      _focus(app.body.querySelector(sel) || next);
    }
    e.preventDefault();
    return;
  }
  if (e.key !== "Escape") return;
  if (app.here) {
    _closeHere(app);
    _focus(app.st?.canvas);
    e.preventDefault();
    return;
  }
  if (target.matches("textarea, select") || (target.matches("input") && target.value)) return;
  if (app.view.v !== "results") {
    _back(app);
    e.preventDefault();
  }
}

document.addEventListener("mouseover", (e) => {
  if (!(e.target instanceof Element)) return;
  const row = e.target.closest(`${LIVE} :is(.tk-map-row[data-i], .tk-map-row[data-iv])`);
  if (row) _hover(row.closest(ROOT), row.dataset.i, row.dataset.iv);
  const star = e.target.closest(`${ROOT} .tk-map-rstars label`);
  if (star) _starsHover(star.parentElement, star.querySelector("input")?.value);
});

document.addEventListener("mouseout", (e) => {
  if (!(e.target instanceof Element)) return;
  const row = e.target.closest(`${LIVE} :is(.tk-map-row[data-i], .tk-map-row[data-iv])`);
  if (row && !(e.relatedTarget instanceof Node && row.contains(e.relatedTarget))) _hover(row.closest(ROOT), null);
  const stars = e.target.closest(`${ROOT} .tk-map-rstars`);
  if (stars && !(e.relatedTarget instanceof Node && stars.contains(e.relatedTarget))) _starsHover(stars, null);
});

document.addEventListener("input", (e) => {
  const app = _appOf(e.target);
  if (!app) return;
  if (e.target.matches(".tk-map-din")) _onDirInput(app, e.target);
  else if (e.target.matches(".tk-map-rtext")) {
    const count = e.target.closest("form")?.querySelector(".tk-map-rcount");
    if (count) count.textContent = _s(app, "review.chars", { n: [...e.target.value].length, max: REVIEW_MAX });
  }
});

document.addEventListener("change", (e) => {
  const app = _appOf(e.target);
  if (!app) return;
  if (e.target.matches(".tk-map-dwhenkind, .tk-map-dwhenat")) _setWhen(app);
  else if (e.target.matches(".tk-map-followbox")) _setFollow(app, e.target.checked);
  else if (e.target.matches('.tk-map-rstars input[type="radio"]')) e.target.closest(".tk-map-rstars").dataset.v = e.target.value;
});

document.addEventListener("focusin", (e) => {
  const app = _appOf(e.target);
  if (!app || !e.target.matches(".tk-map-din") || e.target.value.trim()) return;
  if (!app.sugg || app.sugg.input !== e.target) _openSugg(app, e.target, _localSuggestions(app, ""));
});

document.addEventListener("focusout", (e) => {
  const app = _appOf(e.target);
  if (!app || !e.target.matches(".tk-map-din")) return;
  const input = e.target;
  setTimeout(() => {
    if (app.sugg?.input === input && document.activeElement !== input) _closeSugg(app);
  }, 150);
});

document.addEventListener("mousedown", (e) => {
  if (e.target instanceof Element && e.target.closest(`${ROOT} .tk-map-sugg`)) e.preventDefault();
});

document.addEventListener("submit", (e) => {
  const app = _appOf(e.target);
  if (!app || !e.target.matches(".tk-map-rform")) return;
  e.preventDefault();
  void _submitReview(app, e.target);
});

document.addEventListener("click", (e) => {
  if (!(e.target instanceof Element)) return;
  const option = e.target.closest(`${ROOT} .tk-map-sugg [role="option"]`);
  if (option) {
    const app = _appOf(option);
    if (app) _pickSugg(app, option.dataset.n);
    return;
  }
  const appEl = e.target.closest(`${ROOT} [data-app-act]`);
  const owner = appEl ? _appOf(appEl) : null;
  if (owner) {
    _appAction(owner, appEl, e);
    return;
  }
  const lb = e.target.closest(`${ROOT} .tk-map-lb`);
  if (lb) {
    const app = _appOf(lb);
    if (app && e.target === lb) _closeLightbox(app);
    return;
  }
  const alt = e.target.closest(`${ROOT} .tk-r-hit`);
  if (alt) {
    const app = _appOf(alt);
    if (app && app.view.v === "dir") _selectRoute(app, alt.dataset.alt);
    return;
  }
  const sightPin = e.target.closest(`${TAB} .tk-map-sight[data-sight]`);
  if (sightPin) {
    const app = _appOf(sightPin);
    if (app) void _openSight(app, sightPin.dataset.sight);
    return;
  }
  const iv = e.target.closest(`${TAB} :is(.tk-map-iv[data-osm], .tk-map-row[data-iv])`);
  if (iv) {
    const app = _appOf(iv);
    if (app) _openIv(app, iv.dataset.osm || iv.dataset.iv);
    return;
  }
  const el = e.target.closest(`${LIVE} :is(.tk-map-row[data-i], .tk-map-pin[data-i], [data-filter], .tk-map-tool[data-act], .tk-map-area)`);
  if (!el) {
    const st = _stateOf(e.target);
    if (!st) return;
    const app = apps.get(st.card);
    if (st.swallowClick) st.swallowClick = false;
    else if (app?.here && !e.target.closest(".tk-map-here")) _closeHere(app);
    return;
  }
  const card = el.closest(ROOT);
  const st = states.get(card);
  const app = apps.get(card);
  if (app && el.matches(".tk-map-row[data-i], .tk-map-pin[data-i]")) {
    _openRow(app, el.dataset.i);
    return;
  }
  if (el.matches(".tk-map-row")) _select(card, el.dataset.i, { reveal: true });
  else if (el.matches(".tk-map-pin")) _select(card, el.dataset.i, { scroll: true });
  else if (el.matches("[data-filter]")) {
    const on = !el.classList.contains("tk-on");
    el.classList.toggle("tk-on", on);
    el.setAttribute("aria-pressed", on ? "true" : "false");
    _applyFilters(card);
  } else if (el.matches(".tk-map-area")) void _searchArea(card, el);
  else if (el.dataset.act === "locate") _locate(card, el);
  else if (st && el.dataset.act === "in") _zoomStep(st, 1);
  else if (st && el.dataset.act === "out") _zoomStep(st, -1);
});

function _appAction(app, el, e) {
  switch (el.dataset.appAct) {
    case "back":
      _back(app);
      break;
    case "sight":
      void _openSight(app, el.dataset.n);
      break;
    case "other":
      _openRow(app, el.dataset.i);
      break;
    case "close":
      _close(app);
      break;
    case "share":
      void _share(app);
      break;
    case "retry":
      if (typeof app.retry === "function") app.retry();
      break;
    case "reviews-retry":
      void _reloadReviews(app);
      break;
    case "dir":
      _openDir(app);
      break;
    case "saved":
      _go(app, { v: "saved" });
      break;
    case "open":
      _openSaved(app, el.dataset.osm);
      break;
    case "unsave":
      _unsave(app, el.dataset.osm);
      break;
    case "dir-to":
      if (app.view.v === "place") _dirToPlace(app);
      else {
        const seed = _seedFromItem(app, app.card.querySelector(`.tk-map-item[data-i="${_index(el.dataset.i)}"]`));
        if (seed?.at) _dirFromMe(app, { at: seed.at, name: _cleanName(seed.name), osm: seed.osm });
      }
      break;
    case "save":
      _toggleSave(app, el);
      break;
    case "tab":
      _switchTab(app, el.dataset.tab);
      break;
    case "nearby":
      _nearby(app, el.dataset.near);
      break;
    case "photo":
      _openLightbox(app, el.dataset.set, el.dataset.n, el);
      break;
    case "lb-close":
      _closeLightbox(app);
      break;
    case "lb-prev":
      _stepLightbox(app, -1);
      break;
    case "lb-next":
      _stepLightbox(app, 1);
      break;
    case "write":
      if (app.place) {
        app.place.writing = true;
        app.place.notice = "";
        _switchTab(app, "reviews");
        _focus(app.body.querySelector(".tk-map-rstars input"));
      }
      break;
    case "write-cancel":
      if (app.place) {
        app.place.writing = false;
        _switchTab(app, "reviews");
        _focus(app.body.querySelector(".tk-map-write"));
      }
      break;
    case "more-reviews":
      void _moreReviews(app, el);
      break;
    case "me":
      _useMyLocation(app, el.dataset.end === "to" ? "to" : "from");
      break;
    case "swap":
      _swap(app);
      break;
    case "mode":
      _setMode(app, el.dataset.mode);
      break;
    case "route":
      _selectRoute(app, el.dataset.n);
      break;
    case "itin":
      _toggleItin(app, el.dataset.n);
      break;
    case "step":
      _showStep(app, el.dataset.n);
      break;
    case "here-close":
      _closeHere(app);
      break;
    case "here-to":
      _hereDirections(app, "to");
      break;
    case "here-from":
      _hereDirections(app, "from");
      break;
    case "here-open":
      _hereOpen(app);
      break;
    default:
      return;
  }
  e.preventDefault();
}
