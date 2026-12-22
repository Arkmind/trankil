import { afterAll, describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PLUGINS_DIR } from "../../scripts/sync-kit.mjs";
import { fakeContext, fakeFetch, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, bank, mod } = await loadPlugin("trankil-timer");
const { parseQuery, parseDuration, clock } = mod;

describe("trankil-timer parsing", () => {
  test.each([
    ["timer 25 min", { mode: "timer", seconds: 1500 }],
    ["25 min timer", { mode: "timer", seconds: 1500 }],
    ["5 minute timer", { mode: "timer", seconds: 300 }],
    ["5-minute timer", { mode: "timer", seconds: 300 }],
    ["set a timer for 10 minutes", { mode: "timer", seconds: 600 }],
    ["timer 1h30", { mode: "timer", seconds: 5400 }],
    ["timer 1:30", { mode: "timer", seconds: 90 }],
    ["timer 1:00:00", { mode: "timer", seconds: 3600 }],
    ["timer 90s", { mode: "timer", seconds: 90 }],
    ["timer 1 hour 15 minutes", { mode: "timer", seconds: 4500 }],
    ["timer 5 min and 30 s", { mode: "timer", seconds: 330 }],
    ["timer 1.5 hours", { mode: "timer", seconds: 5400 }],
    ["minuteur 5 min", { mode: "timer", seconds: 300, lang: "fr" }],
    ["minuteur de 3 minutes", { mode: "timer", seconds: 180, lang: "fr" }],
    ["compte à rebours 10 min", { mode: "timer", seconds: 600, lang: "fr" }],
    ["timer", { mode: "timer", seconds: null }],
    ["online timer", { mode: "timer", seconds: null }],
    ["stopwatch", { mode: "stopwatch", seconds: null }],
    ["chronomètre", { mode: "stopwatch", seconds: null, lang: "fr" }],
    ["chrono", { mode: "stopwatch", seconds: null, lang: "fr" }],
    ["pomodoro", { mode: "pomodoro", seconds: null }],
    ["pomodoro timer", { mode: "pomodoro", seconds: null }],
    ["pomodoro 50 min", { mode: "pomodoro", seconds: 3000 }],
    ["set a timer for ten minutes", { mode: "timer", seconds: 600 }],
    ["half an hour timer", { mode: "timer", seconds: 1800 }],
    ["timer 2 and a half minutes", { mode: "timer", seconds: 150 }],
    ["timer 2 minutes and a half", { mode: "timer", seconds: 150 }],
    ["timer 1 and a half hours", { mode: "timer", seconds: 5400 }],
  ])("%s", (query, expected) => {
    expect(parseQuery(query)).toEqual({ lang: "", ...expected });
  });

  test.each([
    "timer switch",
    "egg timer",
    "kitchen timer",
    "timer 555",
    "timer 25",
    "25 min",
    "timer 30 hours",
    "timer 0 min",
    "timer in python",
    "timer resolution",
    "pomodoro technique",
    "stopwatch app download",
    "countdown to christmas",
    "days until new year",
    "timer 1:75",
    "5 miles in km",
    "technique pomodoro",
    "minuteur oeuf",
    "minuteur cuisine",
    "compte à rebours noël",
    "chrono 24h",
    "chronopost",
    "minuterie escalier",
    "minuteur 25",
    "dans 10 minutes",
    "10 minutes",
    "heure de pointe",
  ])("ignores %s", (query) => {
    expect(slot.trigger(query)).toBe(false);
  });

  test("durations and clock faces", () => {
    expect(parseDuration("2 h")).toBe(7200);
    expect(parseDuration("45 sec")).toBe(45);
    expect(parseDuration("banana")).toBe(null);
    expect(clock(1500)).toBe("25:00");
    expect(clock(3725)).toBe("1:02:05");
  });
});

describe("trankil-timer in French", () => {
  test.each([
    ["minuterie 10 min", 600],
    ["minuteur 10 minutes", 600],
    ["Minuteur 10mn", 600],
    ["minuteur 10 mn", 600],
    ["lance un minuteur de 5 minutes", 300],
    ["mets un minuteur 5 min", 300],
    ["mets-moi un minuteur de 3 minutes", 180],
    ["un minuteur de 10 minutes", 600],
    ["minuteur pour 10 minutes", 600],
    ["minuteur 10 min svp", 600],
    ["10 minutes minuteur", 600],
    ["minuteur 5 min 30", 330],
    ["minuteur 5 min et 30 s", 330],
    ["minuteur 1min30", 90],
    ["minuteur 1 h 30", 5400],
    ["minuteur 1 heure 30", 5400],
    ["minuteur 2 heures", 7200],
    ["minuteur 30 secondes", 30],
    ["minuteur 1,5 heure", 5400],
    ["minuteur une heure", 3600],
    ["minuteur trois minutes", 180],
    ["minuteur un quart d'heure", 900],
    ["minuteur trois quarts d’heure", 2700],
    ["minuteur une demi-heure", 1800],
    ["minuteur 1 heure et demie", 5400],
    ["minuteur 2 minutes et demie", 150],
    ["réveille-moi dans 10 minutes", 600],
    ["alarme dans 20 minutes", 1200],
    ["décompte 5 minutes", 300],
  ])("%s", (query, seconds) => {
    expect(parseQuery(query)).toEqual({ mode: "timer", seconds, lang: "fr" });
  });

  test.each([
    ["chronometre en ligne", "stopwatch"],
    ["chronomètre en ligne gratuit", "stopwatch"],
    ["lancer le chrono", "stopwatch"],
    ["démarrer le chronomètre", "stopwatch"],
    ["minuteur en ligne", "timer"],
    ["minuteur gratuit", "timer"],
    ["minuteur", "timer"],
    ["minuteur pomodoro", "pomodoro"],
  ])("%s", (query, mode) => {
    expect(parseQuery(query)).toEqual({ mode, seconds: null, lang: "fr" });
  });

  test("a French search on an English page answers in French", async () => {
    slot.t = makeLocaleTranslate({ en: bank, fr: await readLocale("trankil-timer", "fr") });
    try {
      const out = await slot.execute("minuterie 10 min", fakeContext({ locale: "en-US" }));
      expect(out.html).not.toContain("{{");
      expect(out.html).toContain('data-locale="fr-FR"');
      expect(out.html).toContain('aria-label="Minuteur"');
      expect(out.html).toMatch(/aria-pressed="true" data-mode="timer">Minuteur</);
      expect(out.html).toContain('data-mode="stopwatch">Chronomètre<');
      expect(out.html).toContain('role="timer">10:00</p>');
      expect(out.html).toContain(">Démarrer</button>");
      expect(out.html).toContain(">Remettre à zéro</button>");
      expect(out.html).toContain('data-t-rings="Sonne doucement à {time}"');
      expect(out.html).toContain('aria-label="Minuteur, 0 % écoulés"');
      const english = await slot.execute("timer 10 min", fakeContext({ locale: "en-US" }));
      expect(english.html).toContain('data-locale="en-US"');
      expect(english.html).toContain('data-t-rings="Rings softly at {time}"');
    } finally {
      slot.t = makeTranslate(bank);
    }
  });
});

describe("trankil-timer rendering", () => {
  test("matches the board: mode chips, ring, big time, Start and Reset, no request", async () => {
    const fetch = fakeFetch([]);
    const out = await slot.execute("timer 25 min", fakeContext({ fetch }));
    const html = resolveTemplates(out.html, bank);
    expect(fetch.calls).toHaveLength(0);
    expect(html).toContain('data-tk="timer"');
    expect(html).toMatch(/class="tk-chip tk-on" aria-pressed="true" data-mode="timer">Timer</);
    expect(html).toContain('data-mode="stopwatch">Stopwatch<');
    expect(html).toContain('data-mode="pomodoro">Pomodoro<');
    expect(html).toContain('<circle class="tk-timer-arc"');
    expect(html).toContain('aria-label="Timer, 0 percent elapsed"');
    expect(html).toContain('role="timer">25:00</p>');
    expect(html).toContain('data-act="toggle">Start</button>');
    expect(html).toContain('data-act="reset">Reset</button>');
    expect(html).toContain('data-auto="1"');
    expect(html).toContain('data-t-rings="Rings softly at {time}"');
    expect(html).toContain('data-t-done="Time&#39;s up"');
    expect(html).not.toContain("{{ t:");
  });

  test("bare modes do not start on their own", async () => {
    const timer = await slot.execute("timer", fakeContext());
    expect(timer.html).toContain("05:00");
    expect(timer.html).not.toContain("data-auto");
    const sw = await slot.execute("stopwatch", fakeContext());
    expect(sw.html).toContain('data-mode="stopwatch"');
    expect(sw.html).toContain("00:00");
    const pomo = await slot.execute("pomodoro", fakeContext());
    expect(pomo.html).toContain("Focus · round 1 of 4");
  });

  test("French copy", async () => {
    const fr = await readLocale("trankil-timer", "fr");
    slot.t = makeLocaleTranslate({ en: bank, fr });
    try {
      const out = await slot.execute("minuteur 5 min", fakeContext({ locale: "fr" }));
      const html = resolveTemplates(out.html, fr);
      expect(html).toContain(">Démarrer</button>");
      expect(html).toContain(">Chronomètre</button>");
    } finally {
      slot.t = makeTranslate(bank);
    }
  });

  test("renders nothing when it does not apply", async () => {
    expect((await slot.execute("egg timer", fakeContext())).html).toBe("");
  });
});

class _Text {
  constructor(data) {
    this.nodeType = 3;
    this.data = data;
  }
  get textContent() {
    return this.data;
  }
}

const _kebab = (k) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const _decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

class _El {
  constructor(tag, attrs = {}) {
    this.nodeType = 1;
    this.tagName = tag.toUpperCase();
    this.attrs = new Map(Object.entries(attrs));
    this.children = [];
    this.parent = null;
    this.style = {};
    const self = this;
    this.dataset = new Proxy(
      {},
      {
        get: (_, k) => (typeof k === "string" ? self.attrs.get(`data-${_kebab(k)}`) : undefined),
        set: (_, k, v) => (self.attrs.set(`data-${_kebab(k)}`, String(v)), true),
        deleteProperty: (_, k) => (self.attrs.delete(`data-${_kebab(k)}`), true),
      },
    );
    this.classList = {
      contains: (c) => (self.attrs.get("class") || "").split(/\s+/).includes(c),
      toggle: (c, on) => {
        const list = new Set((self.attrs.get("class") || "").split(/\s+/).filter(Boolean));
        if (on) list.add(c);
        else list.delete(c);
        self.attrs.set("class", [...list].join(" "));
      },
    };
  }
  getAttribute(k) {
    return this.attrs.has(k) ? this.attrs.get(k) : null;
  }
  setAttribute(k, v) {
    this.attrs.set(k, String(v));
  }
  get textContent() {
    return this.children.map((c) => c.textContent).join("");
  }
  set textContent(v) {
    this.replaceChildren(new _Text(String(v)));
  }
  replaceChildren(...nodes) {
    for (const n of nodes) n.parent = this;
    this.children = nodes;
  }
  get all() {
    return this.children.filter((c) => c.nodeType === 1).flatMap((c) => [c, ...c.all]);
  }
  matches(sel) {
    return sel.split(",").some((s) => _matchComplex(this, s.trim()));
  }
  closest(sel) {
    for (let n = this; n?.nodeType === 1; n = n.parent) if (n.matches(sel)) return n;
    return null;
  }
  querySelectorAll(sel) {
    return this.all.filter((e) => e.matches(sel));
  }
  querySelector(sel) {
    return this.querySelectorAll(sel)[0] || null;
  }
}

const _matchCompound = (el, comp) =>
  [...comp.matchAll(/([a-z]+)|\.([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]|:not\(\[([\w-]+)\]\)/g)].every(
    (m) =>
      !(m[1] && el.tagName !== m[1].toUpperCase()) &&
      !(m[2] && !el.classList.contains(m[2])) &&
      !(m[3] && (!el.attrs.has(m[3]) || (m[4] !== undefined && el.attrs.get(m[3]) !== m[4]))) &&
      !(m[5] && el.attrs.has(m[5])),
  );

const _matchComplex = (el, sel) => {
  const parts = sel.match(/(?:[^\s[]|\[[^\]]*\])+/g) || [];
  if (!_matchCompound(el, parts.at(-1))) return false;
  let i = parts.length - 2;
  for (let n = el.parent; i >= 0 && n; n = n.parent) if (n.nodeType === 1 && _matchCompound(n, parts[i])) i--;
  return i < 0;
};

const _parse = (html) => {
  const root = new _El("html", { lang: "en-GB" });
  const stack = [root];
  for (const m of html.matchAll(/<\/([a-z0-9]+)\s*>|<([a-z0-9]+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/gi)) {
    if (m[1]) {
      while (stack.length > 1 && stack.pop().tagName !== m[1].toUpperCase());
    } else if (m[2]) {
      const attrs = Object.fromEntries([...(m[3] || "").matchAll(/([\w:-]+)(?:="([^"]*)")?/g)].map((a) => [a[1], _decode(a[2] ?? "")]));
      const el = new _El(m[2], attrs);
      el.parent = stack.at(-1);
      stack.at(-1).children.push(el);
      if (!m[0].endsWith("/>") && !["input", "circle"].includes(m[2])) stack.push(el);
    } else {
      const text = new _Text(_decode(m[4]));
      text.parent = stack.at(-1);
      stack.at(-1).children.push(text);
    }
  }
  return root;
};

const _saved = { document: globalThis.document, window: globalThis.window, MO: globalThis.MutationObserver, Element: globalThis.Element };
const _savedTimers = { setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval, now: Date.now };

afterAll(() => {
  Object.assign(globalThis, { document: _saved.document, window: _saved.window, MutationObserver: _saved.MO, Element: _saved.Element });
  Object.assign(globalThis, { setInterval: _savedTimers.setInterval, clearInterval: _savedTimers.clearInterval });
  Date.now = _savedTimers.now;
});

const _mount = async (query) => {
  const out = await slot.execute(query, fakeContext());
  const root = _parse(resolveTemplates(out.html, bank));
  const listeners = {};
  const timers = [];
  let now = Date.parse("2026-12-20T09:00:00Z");
  globalThis.document = {
    documentElement: root,
    title: "Results",
    querySelector: (s) => root.querySelector(s),
    querySelectorAll: (s) => root.querySelectorAll(s),
    addEventListener: (type, fn) => (listeners[type] ??= []).push(fn),
    createElement: (tag) => new _El(tag),
    createTextNode: (t) => new _Text(t),
  };
  globalThis.window = {};
  globalThis.Element = _El;
  globalThis.MutationObserver = class {
    observe() {}
  };
  globalThis.setInterval = (fn) => timers.push(fn);
  globalThis.clearInterval = (id) => {
    timers[id - 1] = null;
  };
  Date.now = () => now;
  const code = await readFile(join(PLUGINS_DIR, "trankil-timer", "script.js"), "utf-8");
  new Function("__PLUGIN_ID__", code)("trankil-timer");
  const card = root.querySelector('.tk-w[data-tk="timer"]');
  const q = (s) => card.querySelector(s);
  return {
    card,
    click: (sel) => {
      for (const fn of listeners.click || []) fn({ target: q(sel) });
    },
    advance: (ms) => {
      for (const end = now + ms; now < end; ) {
        now = Math.min(end, now + 1000);
        for (const fn of timers) fn?.();
      }
    },
    view: () => ({
      state: card.dataset.state,
      time: q(".tk-timer-time").textContent,
      sub: q(".tk-timer-sub").textContent,
      button: q('[data-act="toggle"]').textContent,
      dash: q(".tk-timer-arc").getAttribute("stroke-dasharray"),
      aria: q(".tk-timer-ring").getAttribute("aria-label"),
    }),
  };
};

describe("trankil-timer in the page", () => {
  test("a timer starts on its own, pauses, resumes, rings and resets", async () => {
    const page = await _mount("timer 25 min");
    expect(page.view()).toMatchObject({ state: "running", time: "25:00", button: "Pause" });
    expect(page.view().sub).toMatch(/^Rings softly at \d{2}:\d{2}/);
    page.advance(48_000);
    expect(page.view()).toMatchObject({ time: "24:12", aria: "Timer, 3 percent elapsed" });
    expect(page.view().dash.startsWith("316.")).toBe(true);
    page.click('[data-act="toggle"]');
    page.advance(60_000);
    expect(page.view()).toMatchObject({ state: "paused", time: "24:12", sub: "Paused", button: "Resume" });
    page.click('[data-act="toggle"]');
    page.advance(25 * 60_000);
    expect(page.view()).toMatchObject({ state: "done", time: "00:00", sub: "Time's up", button: "Restart" });
    expect(document.title).toBe("Time's up · Results");
    page.click('[data-act="reset"]');
    expect(page.view()).toMatchObject({ state: "idle", time: "25:00", sub: "Ready when you are", button: "Start" });
    expect(document.title).toBe("Results");
  });

  test("the stopwatch counts up with tenths", async () => {
    const page = await _mount("stopwatch");
    expect(page.view()).toMatchObject({ state: "idle", time: "00:00.0", button: "Start" });
    page.click('[data-act="toggle"]');
    page.advance(12_300);
    expect(page.view()).toMatchObject({ state: "running", time: "00:12.3", aria: "Stopwatch, 00:12 elapsed" });
    expect(page.view().sub).toMatch(/^Started at /);
  });

  test("pomodoro moves from focus to a short break, then to round 2, and a long break after 4", async () => {
    const page = await _mount("pomodoro");
    page.click('[data-act="toggle"]');
    page.advance(25 * 60_000 + 200);
    expect(page.view()).toMatchObject({ time: "05:00" });
    expect(page.view().sub).toMatch(/^Short break · Rings softly/);
    page.advance(5 * 60_000 + 200);
    expect(page.view().sub).toMatch(/^Focus · round 2 of 4/);
    page.advance(85 * 60_000 + 3000);
    expect(page.view().sub).toMatch(/^Long break/);
  });

  test("switching modes resets the card", async () => {
    const page = await _mount("timer 10 min");
    page.click('.tk-chip[data-mode="pomodoro"]');
    expect(page.view()).toMatchObject({ state: "idle", time: "25:00", sub: "Focus · round 1 of 4" });
    page.click('.tk-chip[data-mode="timer"]');
    expect(page.view()).toMatchObject({ state: "idle", time: "10:00" });
  });
});
