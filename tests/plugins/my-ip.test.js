import { beforeEach, describe, expect, test } from "bun:test";
import { aiContext, aiToolsOf, fakeContext, fakeFetch, fakePluginContext, loadPlugin, makeLocaleTranslate, makeTranslate, readLocale, resolveTemplates } from "../helpers.js";

const { slot, routes, bank, mod } = await loadPlugin("trankil-my-ip");
const { parseQuery } = mod;
const { normalizeIp, ipKind } = await import("../../plugins/trankil-my-ip/lib/ip.js");
const { resetSpeedLimits } = await import("../../plugins/trankil-my-ip/lib/speed.js");
const BANKS = { en: bank, fr: await readLocale("trankil-my-ip", "fr") };

const IPINFO = {
  ip: "203.0.113.42",
  hostname: "exit.example.net",
  city: "Amsterdam",
  region: "North Holland",
  country: "NL",
  loc: "52.3740,4.8897",
  org: "AS64500 Example VPN BV",
  postal: "1012",
  timezone: "Europe/Amsterdam",
  readme: "https://ipinfo.io/missingauth",
};

const ipinfo = () => fakeFetch([[/^https:\/\/ipinfo\.io\/json$/, IPINFO]]);

const render = async (query, { locale = "en-GB", fetch = ipinfo(), clientIp = "198.51.100.7" } = {}) => {
  const lang = locale.startsWith("fr") ? "fr" : "en";
  slot.t = makeTranslate(BANKS[lang]);
  const out = await slot.execute(query, { ...fakeContext({ fetch, locale }), clientIp });
  slot.t = makeTranslate(bank);
  return { html: resolveTemplates(out.html, BANKS[lang]), fetch };
};

const route = (method, path) => routes.find((r) => r.method === method && r.path === path);

beforeEach(() => {
  slot.configure({});
  slot.init(fakePluginContext());
  resetSpeedLimits();
});

describe("trankil-my-ip parsing", () => {
  test.each([
    ["my ip", "ip"],
    ["What is my IP?", "ip"],
    ["what's my ip address", "ip"],
    ["speed test", "speed"],
    ["speedtest", "speed"],
    ["how fast is my internet", "speed"],
  ])("%s", (query, mode) => {
    expect(parseQuery(query)).toEqual({ mode, lang: "" });
  });

  test.each([
    ["mon ip", "ip"],
    ["Mon IP ?", "ip"],
    ["mon adresse IP", "ip"],
    ["mon adresse IP publique", "ip"],
    ["quelle est mon adresse ip", "ip"],
    ["quel est mon ip", "ip"],
    ["c'est quoi mon ip", "ip"],
    ["c quoi mon ip", "ip"],
    ["voir mon ip", "ip"],
    ["connaître mon adresse ip", "ip"],
    ["trouver mon adresse ip", "ip"],
    ["mon ip c'est quoi", "ip"],
    ["ma ip", "ip"],
    ["mon adress ip", "ip"],
    ["adresse ip", "ip"],
    ["ip publique", "ip"],
    ["mon ip v4", "ip"],
    ["quelle est l'adresse ip de mon pc", "ip"],
    ["test de débit", "speed"],
    ["test debit", "speed"],
    ["test de vitesse", "speed"],
    ["test vitesse internet", "speed"],
    ["test de connexion internet", "speed"],
    ["tester ma connexion", "speed"],
    ["tester mon débit", "speed"],
    ["mesurer mon débit", "speed"],
    ["débit internet", "speed"],
    ["vitesse de ma connexion", "speed"],
    ["ma vitesse internet", "speed"],
    ["test fibre", "speed"],
    ["test de débit fibre", "speed"],
    ["test de bande passante", "speed"],
    ["quel est mon débit internet", "speed"],
    ["test de vitesse wifi", "speed"],
  ])("%s", (query, mode) => {
    expect(parseQuery(query)).toEqual({ mode, lang: "fr" });
  });

  test.each([
    "ip",
    "my iphone",
    "ip camera",
    "ip address lookup 8.8.8.8",
    "ip man",
    "zip code",
    "speed test dark souls",
    "internet speed record",
    "weather tomorrow",
    "adresse ip imprimante",
    "test de vitesse de lecture",
    "test de vitesse frappe",
    "test de connexion psn",
    "ma vitesse",
    "débit de la seine",
    "mon iphone",
  ])(
    "ignores %s",
    (query) => {
      expect(slot.trigger(query)).toBe(false);
    },
  );

  test("speed test only triggers when a test is available", () => {
    slot.configure({ speedTest: "false" });
    expect(slot.trigger("speed test")).toBe(false);
    expect(slot.trigger("my ip")).toBe(true);
    slot.configure({ speedTest: false, librespeedUrl: "https://speed.example.home" });
    expect(slot.trigger("speed test")).toBe(true);
  });

  test("address helpers", () => {
    expect(normalizeIp("::ffff:192.168.1.20")).toBe("192.168.1.20");
    expect(normalizeIp("[2001:DB8::1]")).toBe("2001:db8::1");
    expect(normalizeIp("999.1.1.1")).toBe("");
    expect(normalizeIp("<script>")).toBe("");
    expect(ipKind("192.168.1.20")).toBe("private");
    expect(ipKind("100.101.102.103")).toBe("shared");
    expect(ipKind("::1")).toBe("loopback");
    expect(ipKind("fd12::1")).toBe("private");
    expect(ipKind("203.0.113.42")).toBe("public");
  });
});

describe("trankil-my-ip in French", () => {
  test("a French search on an English page answers in French", async () => {
    slot.t = makeLocaleTranslate(BANKS);
    try {
      const out = await slot.execute("quelle est mon ip", { ...fakeContext({ fetch: ipinfo(), locale: "en-US" }), clientIp: "198.51.100.7" });
      expect(out.html).not.toContain("{{");
      expect(out.html).toContain('data-locale="fr-FR"');
      expect(out.html).toContain('aria-label="Votre adresse IP"');
      expect(out.html).toContain("Cette instance vous voit comme");
      expect(out.html).toContain("Votre adresse IPv4 publique, telle que l’instance la reçoit.");
      expect(out.html).toContain('Vos recherches partent de <b class="tk-mono">203.0.113.42</b> · Example VPN BV · Amsterdam, Pays-Bas.');
      expect(out.html).toContain("Descendant</div>");
      expect(out.html).toContain('<span class="tk-m">Mbit/s</span>');
      expect(out.html).toContain("Lancer le test");
      expect(out.html).not.toContain("data-autorun");
      const english = await slot.execute("my ip", { ...fakeContext({ fetch: ipinfo(), locale: "en-US" }), clientIp: "198.51.100.7" });
      expect(english.html).toContain('<span class="tk-m">Mb/s</span>');
    } finally {
      slot.t = makeTranslate(bank);
    }
  });
});

describe("trankil-my-ip rendering", () => {
  test("shows what the instance sees, where searches leave from and the speed tiles", async () => {
    const { html, fetch } = await render("my ip");
    expect(fetch.calls).toHaveLength(1);
    expect(html).toContain('data-tk="my-ip"');
    expect(html).toContain("This instance sees you as");
    expect(html).toContain('<p class="tk-big tk-mono tk-ip-addr">198.51.100.7</p>');
    expect(html).toContain("Your public IPv4 address, as this instance receives it.");
    expect(html).toContain('Your searches leave from <b class="tk-mono">203.0.113.42</b> · Example VPN BV · Amsterdam, Netherlands. Sites never see your address.');
    expect(html).toContain("data-ip-down");
    expect(html).toContain("data-ip-ping");
    expect(html).toContain('href="https://ipinfo.io/"');
    expect(html).toContain('data-tk-speed data-label-run="Run speed test"');
    expect(html).not.toContain("data-autorun");
  });

  test("a speed test query starts the test on its own, in French", async () => {
    const { html } = await render("test de débit", { locale: "fr-FR", clientIp: "192.168.1.20" });
    expect(html).toContain("data-autorun");
    expect(html).toContain("Cette instance vous voit comme");
    expect(html).toContain("Une adresse IPv4 locale");
    expect(html).toContain("Lancer le test");
  });

  test("without the egress lookup, nothing leaves the instance", async () => {
    slot.configure({ egress: "false", librespeedUrl: "https://speed.example.home" });
    const fetch = fakeFetch([]);
    const { html } = await render("my ip", { fetch });
    expect(fetch.calls).toHaveLength(0);
    expect(html).not.toContain("leave from");
    expect(html).toContain('href="https://speed.example.home/"');
  });

  test("a failed egress lookup still shows the visitor address; nothing at all renders nothing", async () => {
    const down = fakeFetch([[/ipinfo/, new Response("rate limited", { status: 429 })]]);
    const { html } = await render("my ip", { fetch: down });
    expect(html).toContain("198.51.100.7");
    expect(html).not.toContain("leave from");
    slot.init(fakePluginContext());
    const none = await render("my ip", { fetch: fakeFetch([[/ipinfo/, new Response("x", { status: 500 })]]), clientIp: null });
    expect(none.html).toBe("");
  });

  test("the client address is escaped and validated", async () => {
    const { html } = await render("my ip", { clientIp: '"><img src=x>', fetch: ipinfo() });
    expect(html).not.toContain("<img");
    expect(html).not.toContain("tk-ip-addr");
  });
});

describe("trankil-my-ip speed routes", () => {
  test("ping answers 204", async () => {
    const res = await route("get", "/ping").handler(new Request("http://localhost/api/plugin/test/ping"));
    expect(res.status).toBe(204);
  });

  test("download validates the size and streams that many bytes", async () => {
    const bad = await route("get", "/down").handler(new Request("http://localhost/api/plugin/test/down?mb=3"));
    expect(bad.status).toBe(400);
    const res = await route("get", "/down").handler(new Request("http://localhost/api/plugin/test/down?mb=1"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect((await res.arrayBuffer()).byteLength).toBe(1024 * 1024);
  });

  test("upload counts bytes and refuses oversized bodies", async () => {
    const ok = await route("post", "/up").handler(new Request("http://localhost/api/plugin/test/up", { method: "POST", body: new Uint8Array(300000) }));
    expect(await ok.json()).toEqual({ ok: true, bytes: 300000 });
    const big = await route("post", "/up").handler(
      new Request("http://localhost/api/plugin/test/up", { method: "POST", body: "x", headers: { "Content-Length": String(30 * 1024 * 1024) } }),
    );
    expect(big.status).toBe(413);
  });

  test("routes are off when the speed test is disabled", async () => {
    slot.configure({ speedTest: "false" });
    const res = await route("get", "/down").handler(new Request("http://localhost/api/plugin/test/down?mb=1"));
    expect(res.status).toBe(404);
  });

  test("heavy routes are rate limited by degoog", () => {
    expect(route("get", "/down").rateLimit).toBe(true);
    expect(route("post", "/up").rateLimit).toBe(true);
  });
});

describe("trankil-my-ip tools for AI mode", () => {
  const tools = async (fetch, settings = {}) => {
    slot.configure(settings);
    return (await aiToolsOf(slot, fakePluginContext({ fetch }))).tools;
  };

  test("offers instance_ip in the speed group, only while the egress lookup is on", async () => {
    const offered = await tools(ipinfo());
    expect(Object.keys(offered)).toEqual(["instance_ip"]);
    expect(offered.instance_ip.group).toBe("speed");
    expect(offered.instance_ip.call({})).toBe("ipinfo.instance()");
    expect(offered.instance_ip.available({ authenticated: false })).toBe(true);
    slot.configure({ egress: "false" });
    expect(offered.instance_ip.available({ authenticated: true })).toBe(false);
  });

  test("tells where searches leave from, says it cannot see the visitor's own address or speed, and fakes no numbers", async () => {
    const fetch = ipinfo();
    const { instance_ip } = await tools(fetch);
    const out = await instance_ip.run({}, aiContext());
    expect(fetch.calls.map((c) => c.url)).toEqual(["https://ipinfo.io/json"]);
    expect(out.text).toBe(
      [
        "This instance's searches leave from 203.0.113.42 (Example VPN BV, Amsterdam, NL), as ipinfo.io sees it: websites see this address, never the user's.",
        'The tools cannot see the user\'s own IP address or measure their connection. The My IP card shows the address this instance sees them as and runs a speed test between their browser and this instance: search "my ip" or "speed test".',
      ].join("\n"),
    );
    expect(out.text).not.toMatch(/Mb\/s|\bms\b/);
    expect(out.summary).toBe("Searches leave from 203.0.113.42 · Example VPN BV, Amsterdam, Netherlands");
    expect(out.sources).toEqual([{ title: "203.0.113.42 - ipinfo.io", url: "https://ipinfo.io/203.0.113.42", snippet: "Example VPN BV, Amsterdam, NL", name: "ipinfo.io" }]);
  });

  test("points at the user's LibreSpeed when the speed test is off, and sums up in French", async () => {
    const t = slot.t;
    slot.t = makeLocaleTranslate(BANKS);
    try {
      const { instance_ip } = await tools(fakeFetch([[/^https:\/\/ipinfo\.io\/json$/, { ip: "203.0.113.42" }]]), { speedTest: "false", librespeedUrl: "https://speed.example.home" });
      const out = await instance_ip.run({}, aiContext({ locale: "fr-FR", lang: "fr" }));
      expect(out.text).toContain('The My IP card shows the address this instance sees them as: search "my ip".');
      expect(out.text).toContain("The user also has their own LibreSpeed for a full speed test.");
      expect(out.summary).toBe("Les recherches partent de 203.0.113.42");
      expect(out.sources[1]).toEqual({ title: "LibreSpeed", url: "https://speed.example.home/", snippet: "The user's own speed test.", name: "LibreSpeed" });
    } finally {
      slot.t = t;
    }
  });

  test("throws when ipinfo.io fails", async () => {
    const { instance_ip } = await tools(fakeFetch([[/ipinfo/, new Response("rate limited", { status: 429 })]]));
    await expect(instance_ip.run({}, aiContext())).rejects.toThrow();
  });
});
