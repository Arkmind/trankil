import { mkdir, writeFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { ROOT, PLUGINS_DIR, syncKit } from "./sync-kit.mjs";

const POSITIONS = [
  "above-results",
  "below-results",
  "full-width-above-results",
  "above-sidebar",
  "below-sidebar",
  "knowledge-panel",
  "at-a-glance",
];
const POSITION_CONSTANTS = {
  "above-results": "ABOVE_RESULTS",
  "below-results": "BELOW_RESULTS",
  "full-width-above-results": "FULL_WIDTH_ABOVE_RESULTS",
  "above-sidebar": "ABOVE_SIDEBAR",
  "below-sidebar": "BELOW_SIDEBAR",
  "knowledge-panel": "KNOWLEDGE_PANEL",
  "at-a-glance": "AT_A_GLANCE",
};
const NAME_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const MIN_DEGOOG = "1.3.0";

const _arg = (flag, fallback = "") => {
  const i = process.argv.indexOf(flag);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const _titleCase = (name) => name.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

const _indexJs = ({ kind, ns, title, description, position }) => `import { SLOT_POSITIONS, esc, makeT, source, tKey, widget } from "./_kit/kit.js";

const NS = "${ns}";
const KIND = "${kind}";
const TRIGGER = /^${kind.replace(/-/g, "\\s+")}\\s+(.+)$/i;

const _parse = (query) => {
  const match = String(query || "").trim().match(TRIGGER);
  return match ? { subject: match[1].trim() } : null;
};

export const slot = {
  name: "Trankil · ${title}",
  description: "${description.replace(/"/g, '\\"')}",
  position: SLOT_POSITIONS.${POSITION_CONSTANTS[position]},

  trigger(query) {
    return _parse(query) !== null;
  },

  async execute(query, context) {
    const parsed = _parse(query);
    if (!parsed) return { html: "" };
    const tr = makeT(this, NS);
    const body = \`<h2 class="tk-h">\${esc(parsed.subject)}</h2><p class="tk-m">\${tr("placeholder", { subject: parsed.subject }, context?.locale)}</p>\`;
    return {
      html: widget({
        kind: KIND,
        label: tKey(NS, "label"),
        body,
        src: source({ names: ["Source name"] }),
      }),
    };
  },
};

export default { slot };
`;

const _locale = ({ ns, title, description }) =>
  `${JSON.stringify(
    {
      [ns]: {
        name: `Trankil · ${title}`,
        description,
        label: title,
        placeholder: "Nothing here yet for {subject}.",
      },
    },
    null,
    2,
  )}\n`;

const _store = ({ title, description }) =>
  `${JSON.stringify(
    { name: `Trankil · ${title}`, description, version: "0.1.0", type: "slot", minDegoogVersion: MIN_DEGOOG },
    null,
    2,
  )}\n`;

const _test = ({ folder, kind }) => `import { describe, expect, test } from "bun:test";
import { loadPlugin, fakeContext } from "../helpers.js";

const { slot } = await loadPlugin("${folder}");

describe("${folder}", () => {
  test("triggers on its query", () => {
    expect(slot.trigger("${kind.replace(/-/g, " ")} something")).toBe(true);
    expect(slot.trigger("unrelated query")).toBe(false);
  });

  test("renders a widget with a source", async () => {
    const out = await slot.execute("${kind.replace(/-/g, " ")} something", fakeContext());
    expect(out.html).toContain('data-tk="${kind}"');
    expect(out.html).toContain("tk-src");
  });
});
`;

const _main = async () => {
  const kind = process.argv[2];
  if (!kind || !NAME_PATTERN.test(kind)) {
    console.error("Usage: bun run new-widget <name> [--position above-results] [--title \"Title\"] [--description \"...\"]");
    process.exit(1);
  }
  const position = _arg("--position", "above-results");
  if (!POSITIONS.includes(position)) {
    console.error(`Unknown position "${position}". One of: ${POSITIONS.join(", ")}`);
    process.exit(1);
  }
  const folder = `trankil-${kind}`;
  const dir = join(PLUGINS_DIR, folder);
  if (await stat(dir).catch(() => null)) {
    console.error(`plugins/${folder} already exists.`);
    process.exit(1);
  }
  const title = _arg("--title", _titleCase(kind));
  const description = _arg("--description", `${title} widget.`);
  const opts = { kind, folder, ns: `${folder}-slot`, title, description, position };

  await mkdir(join(dir, "locales"), { recursive: true });
  await writeFile(join(dir, "index.js"), _indexJs(opts));
  await writeFile(join(dir, "style.css"), `.tk-w[data-tk="${kind}"] {\n}\n`);
  await writeFile(join(dir, "locales", "en.json"), _locale(opts));
  await writeFile(join(dir, "store.json"), _store(opts));
  await writeFile(join(dir, "author.json"), `${JSON.stringify({ name: "Arkmind", url: "https://github.com/Arkmind" }, null, 2)}\n`);
  await mkdir(join(ROOT, "tests", "plugins"), { recursive: true });
  await writeFile(join(ROOT, "tests", "plugins", `${kind}.test.js`), _test(opts));
  await syncKit({ only: [folder] });
  console.log(`Created plugins/${folder} and tests/plugins/${kind}.test.js. Run: bun run manifest`);
};

await _main();
