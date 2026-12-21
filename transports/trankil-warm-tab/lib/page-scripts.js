import { HEAD_BYTES } from "./const.js";

const _args = (value) => JSON.stringify(value);

export const fetchScript = (args) => `(async (a) => {
  const init = { method: a.method, headers: a.headers, redirect: a.redirect, credentials: "include", cache: "no-store" };
  if (a.body !== null) init.body = a.body;
  try {
    const res = await fetch(a.url, init);
    const body = res.type === "opaqueredirect" ? "" : await res.text();
    return { ok: true, status: res.status, type: res.type, url: res.url, headers: [...res.headers], body };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
})(${_args(args)})`;

export const probeScript = (domMatch) => `(() => {
  const sel = ${_args(domMatch || "")};
  let domHit = null;
  if (sel) {
    try {
      domHit = Boolean(document.querySelector(sel));
    } catch {
      domHit = null;
    }
  }
  const root = document.documentElement;
  return {
    doc: performance.timeOrigin,
    ready: document.readyState,
    url: location.href,
    domHit,
    head: root ? root.outerHTML.slice(0, ${HEAD_BYTES}) : "",
  };
})()`;

export const HTML_SCRIPT = `(() => {
  const dt = document.doctype;
  const doctype = dt ? "<!DOCTYPE " + dt.name + ">" : "";
  return { url: location.href, html: doctype + document.documentElement.outerHTML };
})()`;

export const DOC_SCRIPT = "performance.timeOrigin";
