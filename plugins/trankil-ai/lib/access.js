import { aiService } from "../_kit/kit.js";
import { ACCESS, allowedNames, config } from "./settings.js";

const NS = "trankil-ai-slot";
const WHOAMI = "accounts.whoami";
const NAMES = "accounts.names";

export const accountsOn = () => aiService(WHOAMI) !== null;

export const canSee = (authenticated) => authenticated === true || config().access === ACCESS.EVERYONE;

export const asksAccount = () => accountsOn() && [ACCESS.ACCOUNTS, ACCESS.LISTED].includes(config().access);

const _accountOf = async (req) => {
  try {
    return (await aiService(WHOAMI)?.(req))?.name || "";
  } catch (err) {
    console.debug(`[${NS}] accounts: ${err?.message || err}`);
    return "";
  }
};

export const canUse = async (req, authenticated) => {
  if (canSee(authenticated)) return true;
  if (!asksAccount()) return false;
  const name = await _accountOf(req);
  return Boolean(name) && (config().access === ACCESS.ACCOUNTS || config().allowed.has(name));
};

export const allowedOptions = async (value) => {
  const names = (await aiService(NAMES)?.()) ?? [];
  const listed = allowedNames(value);
  const unknown = listed.filter((name) => !names.includes(name));
  const notices = [
    names.length ? "" : "No accounts yet: add them from the person button on degoog's home page.",
    unknown.length ? `No account has this name: ${unknown.join(", ")}.` : "",
  ];
  return {
    options: names.filter((name) => !listed.includes(name)).map((name) => ({ value: [...listed, name].join(", "), label: name })),
    notice: notices.filter(Boolean).join(" "),
  };
};
