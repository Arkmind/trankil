export const LOG_TAG = "[trankil-warm-tab]";

export const DEFAULT_TIMEOUT_MS = 12000;
export const DEFAULT_TAB_TTL_MIN = 30;
export const DEFAULT_COOLDOWN_MIN = 10;
export const DEFAULT_MAX_TABS = 6;
export const MS_PER_MINUTE = 60000;

export const CDP_CALL_TIMEOUT_MS = 15000;
export const NAV_POLL_MS = 100;
export const NAV_SETTLE_MS = 300;
export const NAV_DOM_GRACE_MS = 1500;
export const RETIRE_GRACE_MS = 20000;
export const REDIRECT_MEMORY_MS = 30000;
export const REDIRECT_MEMORY_MAX = 200;
export const HEAD_BYTES = 4000;

export const UNREACHABLE_STATUS = 503;
export const CAPTCHA_STATUS = 429;
export const BLOCKED_STATUSES = [403, 429, 503];
export const REDIRECT_STATUSES = [301, 302, 303, 307, 308];

export const WALL_MARKERS = [
  "/httpservice/retry/enablejs",
  "<title>Just a moment...</title>",
  "cf-browser-verification",
];

export const CAPTCHA_MARKERS = [
  'id="captcha-form"',
  "/sorry/index?continue=",
  "unusual traffic from your computer network",
];

export const CAPTCHA_PATHS = ["/sorry/"];

export const BLOCKED_RESOURCES = ["Image", "Media", "Font"];

export const FORWARDED_HEADERS = ["accept", "accept-language", "content-type"];

export const CONSENT_COOKIES = [
  {
    host: /(^|\.)google\.[a-z.]+$/,
    name: "SOCS",
    value: "CAESHAgBEhJnd3NfMjAyMzA4MTAtMF9SQzIaAmVuIAEaBgiA_LyaBg",
  },
];

export const HEADLESS_MARK = "HeadlessChrome";
