const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const BAD_TEXT = [/\bundefined\b/, /\bNaN\b/, /\[object \w+\]/, /\{\{/, /\}\}/, /Invalid Date/, /\btrankil-[a-z0-9-]+-slot\.[a-z]/i, /&(?:[a-z][a-z0-9]{1,7}|#\d+|#x[0-9a-f]+);/i];

const _js = (value) => JSON.stringify(value);

export const cardSelector = (kind) => `.tk-w[data-tk=${_js(kind)}]`;

export const makePage = (cdp, base) => {
  const page = {
    base,
    cdp,
    sleep,
    eval: (expression) => cdp.evaluate(expression),
    async waitFor(predicate, { timeout = 10000, every = 150 } = {}) {
      const end = Date.now() + timeout;
      while (Date.now() < end) {
        if (await cdp.evaluate(`Boolean(${predicate})`).catch(() => false)) return true;
        await sleep(every);
      }
      return false;
    },
    exists: (selector) => cdp.evaluate(`Boolean(document.querySelector(${_js(selector)}))`),
    count: (selector) => cdp.evaluate(`document.querySelectorAll(${_js(selector)}).length`),
    text: (selector) => cdp.evaluate(`(() => { const el = document.querySelector(${_js(selector)}); return el ? el.innerText.replace(/\\s+/g, " ").trim() : null; })()`),
    attr: (selector, name) => cdp.evaluate(`document.querySelector(${_js(selector)})?.getAttribute(${_js(name)}) ?? null`),
    value: (selector) => cdp.evaluate(`document.querySelector(${_js(selector)})?.value ?? null`),
    async box(selector) {
      return cdp.evaluate(`(() => { const el = document.querySelector(${_js(selector)}); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`);
    },
    async click(selector) {
      const box = await page.box(selector);
      if (!box) throw new Error(`nothing to click: ${selector}`);
      await sleep(80);
      for (const type of ["mousePressed", "mouseReleased"]) await cdp.send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: 1 });
      await sleep(150);
    },
    async focus(selector) {
      const ok = await cdp.evaluate(`(() => { const el = document.querySelector(${_js(selector)}); if (!el) return false; el.focus(); return true; })()`);
      if (!ok) throw new Error(`nothing to focus: ${selector}`);
    },
    async type(selector, text, { clear = true } = {}) {
      await page.focus(selector);
      if (clear) await cdp.evaluate(`(() => { const el = document.querySelector(${_js(selector)}); if ("value" in el) { el.select?.(); } })()`);
      if (clear) await page.key("Backspace");
      await cdp.send("Input.insertText", { text });
      await sleep(150);
    },
    async key(key, { shift = false } = {}) {
      const codes = { Enter: 13, Escape: 27, Backspace: 8, Tab: 9, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39, " ": 32 };
      const base = { key, code: key === " " ? "Space" : key, windowsVirtualKeyCode: codes[key] ?? key.toUpperCase().charCodeAt(0), modifiers: shift ? 8 : 0 };
      const text = key.length === 1 ? key : key === "Enter" ? "\r" : "";
      if (text) await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", ...base, text, unmodifiedText: text });
      else await cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base });
      await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
      await sleep(100);
    },
    async screenshot(selector, file) {
      const clip = selector
        ? await cdp.evaluate(`(() => { const el = document.querySelector(${_js(selector)}); if (!el) return null; el.scrollIntoView({ block: "start" }); const r = el.getBoundingClientRect(); return { x: Math.max(0, r.x - 8), y: Math.max(0, r.y + window.scrollY - 8), width: r.width + 16, height: r.height + 16, scale: 1 }; })()`)
        : null;
      const shot = await cdp.send("Page.captureScreenshot", clip ? { format: "png", clip, captureBeyondViewport: true } : { format: "png" });
      await Bun.write(file, Buffer.from(shot.data, "base64"));
      return file;
    },
    async cardIssues(kind) {
      return cdp.evaluate(`(async () => {
        const out = [];
        const cards = [...document.querySelectorAll(${_js(cardSelector(kind))})];
        const bad = [${BAD_TEXT.map(String).join(", ")}];
        for (const card of cards) {
          const text = card.innerText;
          for (const re of bad) { const m = text.match(re); if (m) out.push("text shows " + JSON.stringify(m[0]) + " near " + JSON.stringify(text.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\\s+/g, " "))); }
          const imgs = [...card.querySelectorAll("img")];
          const end = Date.now() + 6000;
          while (Date.now() < end && imgs.some((img) => img.loading !== "lazy" && !img.complete)) await new Promise((r) => setTimeout(r, 150));
          for (const img of imgs) {
            const src = img.getAttribute("src") || "";
            if (src && !src.startsWith("/") && !src.startsWith("data:") && !src.startsWith("blob:") && !src.startsWith(location.origin)) out.push("remote image " + src.slice(0, 120));
            if (img.loading !== "lazy" && img.complete && img.naturalWidth === 0 && src) out.push("broken image " + src.slice(0, 120));
          }
          for (const a of card.querySelectorAll("a[href]")) {
            const href = a.getAttribute("href");
            if (!/^(https?:\\/\\/|\\/|#|\\?|tel:|mailto:)/.test(href)) out.push("odd link " + href.slice(0, 120));
          }
          for (const el of card.querySelectorAll("*")) {
            for (const attr of el.getAttributeNames()) if (/^on/i.test(attr)) out.push("inline handler " + attr);
          }
          const style = getComputedStyle(card);
          if (card.getBoundingClientRect().width > document.documentElement.clientWidth + 1) out.push("card wider than the page");
          if (style.display === "none" || card.hidden) out.push("card hidden");
        }
        return out;
      })()`);
    },
  };
  return page;
};
