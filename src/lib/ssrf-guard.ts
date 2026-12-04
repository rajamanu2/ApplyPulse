import dns from "node:dns/promises";
import net from "node:net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata",
  "0.0.0.0",
]);

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, "");
  const zoneIdx = ip.indexOf("%");
  const cleanIp = zoneIdx >= 0 ? ip.slice(0, zoneIdx) : ip;
  const version = net.isIP(cleanIp);
  if (version === 4) {
    return isPrivateOrReservedIpv4(cleanIp);
  }
  if (version === 6) {
    if (cleanIp === "::1" || cleanIp === "::") return true;
    if (cleanIp.startsWith("fe80:") || cleanIp.startsWith("fe9") || cleanIp.startsWith("fea") || cleanIp.startsWith("feb")) {
      return true; // fe80::/10 link-local
    }
    if (cleanIp.startsWith("fc") || cleanIp.startsWith("fd")) {
      return true; // fc00::/7 ULA
    }
    if (cleanIp.startsWith("::ffff:")) {
      const mapped = cleanIp.slice(7);
      if (net.isIP(mapped) === 4) {
        return isPrivateOrReservedIpv4(mapped);
      }
      return true;
    }
    return false;
  }
  return true;
}

export function isSafeHttpUrlSync(rawUrl: string): { ok: true; url: URL } | { ok: false; reason: string } {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) {
    return { ok: false, reason: "Empty URL" };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: "Malformed URL" };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, reason: "Only http and https URLs are allowed" };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: "URLs with embedded credentials are not allowed" };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) {
    return { ok: false, reason: "Missing hostname" };
  }
  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return { ok: false, reason: "Local or internal hostnames are not allowed" };
  }

  if (net.isIP(host) !== 0 && isPrivateOrReservedIp(host)) {
    return { ok: false, reason: "Private, loopback, or link-local IP addresses are not allowed" };
  }

  return { ok: true, url: parsed };
}

export async function validateSafeExternalUrl(
  rawUrl: string
): Promise<{ ok: true; url: URL } | { ok: false; reason: string }> {
  const syncCheck = isSafeHttpUrlSync(rawUrl);
  if (!syncCheck.ok) return syncCheck;

  const host = syncCheck.url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (net.isIP(host) !== 0) {
    return syncCheck;
  }

  try {
    const records = await dns.lookup(host, { all: true, verbatim: true });
    if (!records || records.length === 0) {
      return { ok: false, reason: "Hostname could not be resolved" };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return { ok: false, reason: "Hostname resolves to a private or reserved IP address" };
      }
    }
    return syncCheck;
  } catch {
    // If DNS lookup fails (e.g. offline test or transient DNS error), fail closed
    return { ok: false, reason: "Hostname DNS validation failed" };
  }
}
