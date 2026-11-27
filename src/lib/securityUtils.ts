const SAFE_HTTP_PROTOCOLS = new Set(['http:', 'https:']);

/**
 * Sanitizes an external URL so only valid http:// or https:// URLs pass through.
 * Rejects javascript:, data:, vbscript:, file:, and malformed URLs.
 */
export function sanitizeSafeHttpUrl(raw: unknown, maxLength = 1000): string {
  const trimmed = String(raw ?? '').trim().slice(0, maxLength);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (!SAFE_HTTP_PROTOCOLS.has(parsed.protocol)) {
      return '';
    }
    return trimmed;
  } catch {
    return '';
  }
}

/**
 * Neutralizes spreadsheet formula injection (CSV/XLSX) for strings starting
 * with '=', '+', '-', '@', tab, or carriage return.
 */
export function neutralizeSpreadsheetCell(value: unknown): string | number | boolean {
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  const str = String(value ?? '');
  if (!str) return '';
  const trimmedStart = str.replace(/^\s+/, '');
  if (/^[=+\-@\t\r]/.test(str) || /^[=+\-@]/.test(trimmedStart)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Returns true if an IPv4 or IPv6 literal belongs to loopback, private,
 * link-local, metadata, multicast, or unspecified address ranges.
 */
export function isPrivateOrReservedIp(ipRaw: string): boolean {
  const ip = ipRaw.trim().toLowerCase();
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 like ::ffff:127.0.0.1 or ::ffff:7f00:0001
  if (ip.startsWith('::ffff:')) {
    const tail = ip.slice(7);
    if (tail.includes('.')) {
      return isPrivateOrReservedIp(tail);
    }
    const hexParts = tail.split(':');
    if (hexParts.length === 2) {
      const hi = Number.parseInt(hexParts[0], 16);
      const lo = Number.parseInt(hexParts[1], 16);
      if (Number.isFinite(hi) && Number.isFinite(lo)) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateOrReservedIp(ipv4);
      }
    }
  }

  // IPv6 checks
  if (ip.includes(':')) {
    if (ip === '::' || ip === '::1' || ip === '0:0:0:0:0:0:0:1' || ip === '0:0:0:0:0:0:0:0') {
      return true;
    }
    // Unique local (fc00::/7), link-local (fe80::/10), multicast (ff00::/8)
    if (
      ip.startsWith('fc') ||
      ip.startsWith('fd') ||
      ip.startsWith('fe8') ||
      ip.startsWith('fe9') ||
      ip.startsWith('fea') ||
      ip.startsWith('feb') ||
      ip.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }

  // IPv4 checks
  const octets = ip.split('.').map((p) => Number(p));
  if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }

  const [a, b] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && octets[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && octets[2] === 2) return true; // TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 198 && b === 51 && octets[2] === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && octets[2] === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast & reserved 240.0.0.0/4

  return false;
}

const GOOGLE_DOMAIN_REGEX = /^(?:www\.|maps\.)?google\.(?:com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/i;

/**
 * Strict SSRF allowlist for server-side Google Maps link resolution.
 * Only allows Google Maps URLs on official Google / goo.gl Maps domains.
 */
export function isAllowedGoogleMapsUrl(rawUrl: string): boolean {
  const safe = sanitizeSafeHttpUrl(rawUrl, 2000);
  if (!safe) return false;
  try {
    const parsed = new URL(safe);
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
      return false;
    }
    if (host === 'maps.app.goo.gl') {
      return true;
    }
    if (host === 'goo.gl') {
      return parsed.pathname.startsWith('/maps');
    }
    if (host.startsWith('maps.google.')) {
      return GOOGLE_DOMAIN_REGEX.test(host);
    }
    if (GOOGLE_DOMAIN_REGEX.test(host)) {
      return (
        parsed.pathname.startsWith('/maps') ||
        parsed.pathname.startsWith('/search') ||
        parsed.pathname.startsWith('/url')
      );
    }
    return false;
  } catch {
    return false;
  }
}
