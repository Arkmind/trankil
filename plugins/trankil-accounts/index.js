import { existsSync } from "node:fs";
import { SLOT_POSITIONS, offerAiTools } from "./_kit/kit.js";
import { routes } from "./lib/routes.js";
import { whoIs } from "./lib/session.js";
import { applySettings, settingsSchema } from "./lib/settings.js";
import { listAccounts } from "./lib/store.js";

export const slot = {
  name: "Trankil · Accounts",
  description: "Accounts for the people who use this degoog, with a sign-in button in the header. AI mode can then be kept to people with an account, or to the ones you list.",
  position: SLOT_POSITIONS.BELOW_RESULTS,
  settingsSchema,

  configure(settings) {
    applySettings(settings);
  },

  init(ctx) {
    const installed = () => !ctx?.dir || existsSync(ctx.dir);
    offerAiTools(slot, {
      services: {
        "accounts.whoami": async (req) => (installed() ? whoIs(req) : null),
        "accounts.names": async () => (installed() ? (await listAccounts()).map(({ name }) => name) : []),
      },
    });
  },

  trigger() {
    return false;
  },

  async execute() {
    return { html: "" };
  },
};

export { routes };

export default { slot, routes };
