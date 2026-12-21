import { createHash } from "node:crypto";
import { env, signImage } from "./env.js";

const COMMONS_HOSTS = new Set(["upload.wikimedia.org", "thumb.wikimedia.org"]);
const MANGROVE_HOSTS = new Set(["files.mangrove.reviews"]);
const HOST_PATTERN = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const PRIVATE_SUFFIXES = [".local", ".localhost", ".internal", ".lan", ".home", ".arpa", ".intranet", ".corp", ".test", ".invalid", ".onion"];
const TRACKING = /^utm_/;

const _url = (raw) => {
  try {
    const url = new URL(String(raw ?? ""));
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    if (!HOST_PATTERN.test(host) || PRIVATE_SUFFIXES.some((s) => host.endsWith(s))) return null;
    for (const key of [...url.searchParams.keys()]) if (TRACKING.test(key)) url.searchParams.delete(key);
    url.hash = "";
    return url;
  } catch {
    return null;
  }
};

// Pictures come from three places only. Commons and Mangrove hosts are fixed; Panoramax pictures live on the storage of
// each instance of the federation, so a Panoramax URL is accepted when the configured Panoramax API itself returned it
// (never from the visitor), on a public https host.
export const allowedImage = (raw, source) => {
  const url = _url(raw);
  if (!url) return "";
  const host = url.hostname.toLowerCase();
  if (source === "commons" && !COMMONS_HOSTS.has(host)) return "";
  if (source === "mangrove" && !MANGROVE_HOSTS.has(host)) return "";
  if (!["commons", "mangrove", "panoramax"].includes(source)) return "";
  return url.href;
};

// Panoramax storage hosts don't always label their pictures as images (OVH's S3 answers binary/octet-stream), which
// degoog's image proxy refuses: those go through this plugin's own /photo route, which only serves URLs this server
// handed out itself (by id), checks the bytes are a picture and labels them. Commons and Mangrove use degoog's proxy.
const MAX_KNOWN = 5000;
const _known = new Map();

export const photoId = (url) => createHash("sha256").update(url).digest("hex").slice(0, 32);

const _ownPhoto = (url) => {
  if (!url) return "";
  const id = photoId(url);
  if (!_known.has(id)) {
    if (_known.size >= MAX_KNOWN) _known.delete(_known.keys().next().value);
    _known.set(id, url);
    env.photoIds?.set(id, url)?.catch?.(() => {});
  }
  return `${env.photoBase}?id=${id}`;
};

export const knownPhoto = async (id) => _known.get(id) || (await env.photoIds?.get(id)) || "";

export const forgetPhotos = () => _known.clear();

export const proxied = (raw, source) =>
  source === "panoramax" ? _ownPhoto(allowedImage(raw, source)) : signImage(allowedImage(raw, source));
