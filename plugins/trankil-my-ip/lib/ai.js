const NS = "trankil-my-ip-slot";
const EGRESS_PAGE = "https://ipinfo.io/";

const _say = (slot, key, vars, locale) => {
  const full = `${NS}.${key}`;
  const out = slot?.t?.(full, vars, locale);
  return typeof out === "string" && out !== full ? out : "";
};

const _country = (code, locale) => {
  if (!code || !locale) return code;
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
};

const _where = (egress, locale = "") => [egress.org, [egress.city, _country(egress.country, locale)].filter(Boolean).join(", ")].filter(Boolean).join(", ");

const _card = (speedOn) =>
  speedOn
    ? 'The My IP card shows the address this instance sees them as and runs a speed test between their browser and this instance: search "my ip" or "speed test".'
    : 'The My IP card shows the address this instance sees them as: search "my ip".';

export const toolsFor = (slot, { context = null, egressOn = () => false, egress = null, speedOn = () => false, librespeed = () => "" } = {}) => [
  {
    name: "instance_ip",
    group: "speed",
    use: "where this search engine's searches leave from (its public IP and network); not the user's own IP or speed",
    description:
      "The public IP address, network and city this search engine's own searches leave from, as ipinfo.io sees it: what websites see instead of the user. It cannot see the user's own IP address or measure their connection speed, and says where they can.",
    parameters: { type: "object", properties: {}, required: [] },
    call: () => "ipinfo.instance()",
    available: () => egressOn(),
    run: async (args, ctx) => {
      const found = await egress(context);
      const where = _where(found);
      const speedPage = librespeed();
      const text = [
        `This instance's searches leave from ${found.ip}${where ? ` (${where})` : ""}, as ipinfo.io sees it: websites see this address, never the user's.`,
        `The tools cannot see the user's own IP address or measure their connection. ${_card(speedOn())}`,
        speedPage ? "The user also has their own LibreSpeed for a full speed test." : "",
      ].filter(Boolean);
      return {
        text: text.join("\n"),
        summary: where ? _say(slot, "ai.egressWhere", { ip: found.ip, where: _where(found, ctx?.locale || "en") }, ctx?.locale) : _say(slot, "ai.egress", { ip: found.ip }, ctx?.locale),
        sources: [
          { title: `${found.ip} - ipinfo.io`, url: `${EGRESS_PAGE}${found.ip}`, snippet: where, name: "ipinfo.io" },
          ...(speedPage ? [{ title: "LibreSpeed", url: speedPage, snippet: "The user's own speed test.", name: "LibreSpeed" }] : []),
        ],
      };
    },
  },
];
