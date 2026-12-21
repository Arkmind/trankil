import {
  BLOCKED_STATUSES,
  CAPTCHA_MARKERS,
  CAPTCHA_PATHS,
  HEAD_BYTES,
  WALL_MARKERS,
} from "./const.js";

export const VERDICT = { OK: "ok", WALL: "wall", CAPTCHA: "captcha" };

const _path = (url) => {
  try {
    return new URL(url).pathname;
  } catch {
    return "";
  }
};

const _onCaptchaPath = (url, match) =>
  Boolean(match?.failUrlMatch && String(url || "").includes(match.failUrlMatch)) ||
  CAPTCHA_PATHS.some((path) => _path(url).startsWith(path));

export const judge = ({ status, url, body = "" }, match) => {
  const head = body.slice(0, HEAD_BYTES);
  if (_onCaptchaPath(url, match)) return VERDICT.CAPTCHA;
  if (CAPTCHA_MARKERS.some((marker) => head.includes(marker))) return VERDICT.CAPTCHA;
  if (WALL_MARKERS.some((marker) => head.includes(marker))) return VERDICT.WALL;
  if (BLOCKED_STATUSES.includes(status)) return VERDICT.WALL;
  return VERDICT.OK;
};
