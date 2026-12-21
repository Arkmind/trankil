import { safeLocale } from "../_kit/kit.js";
import { LENGTHS, POOL, SEPARATOR, entropyBits, generate, strengthOf } from "./generate.js";

const NS = "trankil-password-slot";
const KINDS = Object.keys(LENGTHS);
const DEFAULT_KIND = "passphrase";
const STRENGTH = { weak: "weak", fair: "fair", strong: "strong", great: "very strong" };

const _tr = (slot, locale) => (key, vars = {}) => {
  const full = `${NS}.${key}`;
  const out = slot?.t?.(full, vars, locale);
  return typeof out === "string" && out !== full ? out : "";
};

const _kind = (args) => (KINDS.includes(args?.kind) ? args.kind : DEFAULT_KIND);

const _length = (args, kind) => {
  const { min, max, initial } = LENGTHS[kind];
  const asked = Number(args?.length);
  if (args?.length === undefined || args?.length === null || args?.length === "" || !Number.isFinite(asked)) return { length: initial, asked: null };
  return { length: Math.min(max, Math.max(min, Math.round(asked))), asked };
};

const _what = (kind, length) => {
  if (kind === "pin") return `a PIN of ${length} digits`;
  if (kind === "random") return `a random password of ${length} characters mixing upper and lower case letters, digits and the symbols ${POOL.symbols}, at least one of each`;
  return `a passphrase of ${length} words from the EFF large wordlist joined with "${SEPARATOR}"`;
};

const _summary = (tr, kind, length, bits, locale) => {
  const rule = new Intl.PluralRules(safeLocale(locale)).select(length) === "one" ? "one" : "other";
  const strength = tr("bits", { strength: tr(`strength.${strengthOf(bits)}`), bits: Math.floor(bits) });
  return [tr(`modes.${kind}`), tr(`units.${kind}.${rule}`, { n: length }), strength].filter(Boolean).join(" · ");
};

export const toolsFor = (slot, { words = null } = {}) => [
  {
    name: "generate_password",
    group: "random",
    use: "make a new password, passphrase or PIN instead of inventing one",
    description: `Generate a new secret with the server's cryptographic random generator, the way the password widget does: a passphrase of ${LENGTHS.passphrase.min} to ${LENGTHS.passphrase.max} words from the EFF wordlist (easy to type and remember), a random password of ${LENGTHS.random.min} to ${LENGTHS.random.max} characters mixing letters, digits and symbols, or a PIN of ${LENGTHS.pin.min} to ${LENGTHS.pin.max} digits. It is made for this answer only and never stored.`,
    parameters: {
      type: "object",
      properties: {
        kind: { type: "string", enum: KINDS, description: "passphrase (default), random or pin." },
        length: {
          type: "integer",
          description: `Words for a passphrase (default ${LENGTHS.passphrase.initial}), characters for a random password (default ${LENGTHS.random.initial}), digits for a PIN (default ${LENGTHS.pin.initial}).`,
        },
      },
    },
    call: (args) => {
      const kind = _kind(args);
      return `generate_password(${kind}, ${_length(args, kind).length})`;
    },
    run: async (args, ctx) => {
      const tr = _tr(slot, ctx?.locale);
      const kind = _kind(args);
      const { length, asked } = _length(args, kind);
      const list = kind === "passphrase" && typeof words === "function" ? await words() : [];
      if (kind === "passphrase" && !list.length) throw new Error("The passphrase wordlist is not available");
      const secret = generate(kind, length, list);
      const bits = entropyBits(kind, length, list.length || undefined);
      const { min, max } = LENGTHS[kind];
      const note = asked !== null && asked !== length ? `\nThe generator makes ${min} to ${max} for this kind, so it used ${length} instead of ${asked}.` : "";
      return {
        text: `Generated on the server just now for this answer, not stored or logged anywhere:\n${secret}\nIt is ${_what(kind, length)}. Strength: ${STRENGTH[strengthOf(bits)]}, about ${Math.floor(bits)} bits of entropy.${note}\nGive it to the user exactly as written.`,
        summary: _summary(tr, kind, length, bits, ctx?.locale),
      };
    },
  },
];
