const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const IPV6 = /^[0-9a-f:]+$/i;

export const normalizeIp = (raw) => {
  let ip = String(raw ?? "").trim();
  if (!ip) return "";
  ip = ip.replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  const mapped = ip.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
  if (mapped) ip = mapped[1];
  const v4 = ip.match(IPV4);
  if (v4) return v4.slice(1).every((o) => Number(o) <= 255) ? v4.slice(1).map(Number).join(".") : "";
  return IPV6.test(ip) && ip.includes(":") && ip.length <= 45 ? ip.toLowerCase() : "";
};

export const ipKind = (ip) => {
  const v4 = ip.match(IPV4);
  if (v4) {
    const [a, b] = v4.slice(1).map(Number);
    if (a === 127) return "loopback";
    if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return "private";
    if (a === 169 && b === 254) return "linkLocal";
    if (a === 100 && b >= 64 && b <= 127) return "shared";
    return "public";
  }
  if (ip === "::1") return "loopback";
  if (/^f[cd]/.test(ip)) return "private";
  if (/^fe[89ab]/.test(ip)) return "linkLocal";
  return "public";
};

export const ipVersion = (ip) => (IPV4.test(ip) ? 4 : 6);
