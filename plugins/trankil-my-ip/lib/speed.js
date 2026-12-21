import { json } from "../_kit/kit.js";

const MB = 1024 * 1024;
const CHUNK = 256 * 1024;
export const DOWN_SIZES = new Set([1, 2, 5, 10, 25]);
export const MAX_UP_BYTES = 25 * MB;
const MAX_CONCURRENT = 4;
const BUDGET_BYTES = 1024 * MB;
const BUDGET_WINDOW_MS = 60 * 1000;

let _random = null;
let _active = 0;
let _window = { start: 0, bytes: 0 };

const _chunk = () => {
  if (_random) return _random;
  _random = new Uint8Array(CHUNK);
  for (let i = 0; i < CHUNK; i += 65536) crypto.getRandomValues(_random.subarray(i, i + 65536));
  return _random;
};

const _spend = (bytes) => {
  const now = Date.now();
  if (now - _window.start > BUDGET_WINDOW_MS) _window = { start: now, bytes: 0 };
  if (_window.bytes + bytes > BUDGET_BYTES) return false;
  _window.bytes += bytes;
  return true;
};

const _busy = () => json({ ok: false, error: "busy" }, 429);

const NO_STORE = { "Cache-Control": "no-store, no-transform", "Content-Encoding": "identity" };

export const resetSpeedLimits = () => {
  _active = 0;
  _window = { start: 0, bytes: 0 };
};

export const ping = () => new Response(null, { status: 204, headers: NO_STORE });

export const download = (req) => {
  const mb = Number(new URL(req.url).searchParams.get("mb"));
  if (!DOWN_SIZES.has(mb)) return json({ ok: false, error: "bad-request" }, 400);
  const total = mb * MB;
  if (_active >= MAX_CONCURRENT || !_spend(total)) return _busy();
  _active += 1;
  const chunk = _chunk();
  let sent = 0;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    _active = Math.max(0, _active - 1);
  };
  const body = new ReadableStream({
    pull(controller) {
      if (sent >= total) {
        finish();
        controller.close();
        return;
      }
      const size = Math.min(CHUNK, total - sent);
      controller.enqueue(size === CHUNK ? chunk : chunk.subarray(0, size));
      sent += size;
    },
    cancel: finish,
  });
  return new Response(body, {
    status: 200,
    headers: { ...NO_STORE, "Content-Type": "application/octet-stream", "Content-Length": String(total) },
  });
};

export const upload = async (req) => {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_UP_BYTES) return json({ ok: false, error: "too-large" }, 413);
  if (_active >= MAX_CONCURRENT || !_spend(Number.isFinite(declared) && declared > 0 ? declared : MAX_UP_BYTES)) return _busy();
  _active += 1;
  let bytes = 0;
  try {
    const reader = req.body?.getReader();
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_UP_BYTES) {
        await reader.cancel();
        return json({ ok: false, error: "too-large" }, 413);
      }
    }
    return json({ ok: true, bytes });
  } finally {
    _active = Math.max(0, _active - 1);
  }
};
