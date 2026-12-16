export type GoogleMapsCoordPrecision = 'pin' | 'viewport';

export interface ParsedGoogleMapsCoords {
  lat: number;
  lng: number;
  precision: GoogleMapsCoordPrecision;
}

export function isValidGoogleMapsCoordPair(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001)
  );
}

function extractLastRegexCoordPair(
  text: string,
  regex: RegExp
): { lat: number; lng: number } | null {
  let matched: { lat: number; lng: number } | null = null;
  for (const m of text.matchAll(regex)) {
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (isValidGoogleMapsCoordPair(lat, lng)) {
      matched = { lat, lng };
    }
  }
  return matched;
}

/**
 * Extract coordinates from a Google Maps URL while strictly prioritizing exact
 * place pin coordinates (!8m2!3d!4d, !3d!4d, explicit query/path lat,lng) over
 * the camera viewport center (@lat,lng), which is frequently offset by 100-300m
 * due to desktop sidebars or user panning.
 */
export function parseGoogleMapsCoordsWithPrecision(urlStr: string): ParsedGoogleMapsCoords | null {
  let decoded = urlStr;
  try {
    decoded = decodeURIComponent(urlStr);
  } catch {
    decoded = urlStr;
  }

  const candidates = decoded === urlStr ? [urlStr] : [urlStr, decoded];

  // Priority 1a: Canonical Google Maps place entity pin (!8m2!3d<lat>!4d<lng>)
  for (const candidate of candidates) {
    const entityPin = extractLastRegexCoordPair(
      candidate,
      /!8m2!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/g
    );
    if (entityPin) {
      return { ...entityPin, precision: 'pin' };
    }
  }

  // Priority 1b: Generic data pin (!3d<lat>!4d<lng>) — take the last pair for destination accuracy
  for (const candidate of candidates) {
    const dataPin = extractLastRegexCoordPair(candidate, /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/g);
    if (dataPin) {
      return { ...dataPin, precision: 'pin' };
    }
  }

  // Priority 1c: Explicit coordinate query params (?q=lat,lng, ?query=, ?ll=, ?daddr=, ?destination=)
  for (const candidate of candidates) {
    const qMatch = candidate.match(
      /[?&](?:q|query|ll|daddr|destination)=(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/i
    );
    if (qMatch) {
      const lat = Number(qMatch[1]);
      const lng = Number(qMatch[2]);
      if (isValidGoogleMapsCoordPair(lat, lng)) {
        return { lat, lng, precision: 'pin' };
      }
    }
  }

  // Priority 1d: Explicit coordinate path (/maps/search/lat,lng or /maps/place/lat,lng)
  for (const candidate of candidates) {
    const pathMatch = candidate.match(
      /\/maps\/(?:search|place)\/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/i
    );
    if (pathMatch) {
      const lat = Number(pathMatch[1]);
      const lng = Number(pathMatch[2]);
      if (isValidGoogleMapsCoordPair(lat, lng)) {
        return { lat, lng, precision: 'pin' };
      }
    }
  }

  // Priority 2: Fallback camera viewport center (@lat,lng) only when no explicit pin exists
  for (const candidate of candidates) {
    const atMatch = candidate.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (atMatch) {
      const lat = Number(atMatch[1]);
      const lng = Number(atMatch[2]);
      if (isValidGoogleMapsCoordPair(lat, lng)) {
        return { lat, lng, precision: 'viewport' };
      }
    }
  }

  return null;
}

/**
 * Extract pin coordinates from a Google Maps HTML page body when the redirect URL
 * omitted exact !3d!4d coordinates (or only carried a viewport @lat,lng).
 * Never falls back to IP-default preview staticmap centers.
 */
export function extractSafeCoordsFromGoogleMapsHtml(html: string): ParsedGoogleMapsCoords | null {
  let viewportFallback: ParsedGoogleMapsCoords | null = null;

  const ogUrlMatch = html.match(/<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i);
  if (ogUrlMatch?.[1]) {
    const coords = parseGoogleMapsCoordsWithPrecision(ogUrlMatch[1]);
    if (coords?.precision === 'pin') return coords;
    if (coords) viewportFallback = coords;
  }

  // Direct place entity pin embedded in Google Maps payload HTML
  const htmlEntityPin = extractLastRegexCoordPair(
    html,
    /!8m2!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/g
  );
  if (htmlEntityPin) {
    return { ...htmlEntityPin, precision: 'pin' };
  }

  // APP_INITIALIZATION_STATE place pin tuple when present
  const appStateMatch = html.match(
    /window\.APP_INITIALIZATION_STATE=\[\[\[[^\]]+\],\[null,null,(-?\d+\.\d+),(-?\d+\.\d+)\]/
  );
  if (appStateMatch) {
    const lat = Number(appStateMatch[1]);
    const lng = Number(appStateMatch[2]);
    if (isValidGoogleMapsCoordPair(lat, lng)) {
      return { lat, lng, precision: 'pin' };
    }
  }

  return viewportFallback;
}

function normalizeComparableText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Returns true when an extracted place query is empty or only contains a short
 * place name without street/ward/city segments (no comma separator).
 */
export function needsReverseAddressEnrichment(placeQuery: string): boolean {
  const clean = placeQuery.trim();
  if (!clean) return true;
  return !clean.includes(',');
}

/**
 * Combines a short Google Maps place name with a reverse-geocoded street address
 * while deduplicating overlapping names cleanly.
 */
export function composeSuggestedAddress(placeName: string, reverseAddress: string): string {
  const cleanName = placeName.replace(/\s+/g, ' ').trim();
  const cleanReverse = reverseAddress.replace(/\s+/g, ' ').trim();

  if (!cleanName) return cleanReverse.slice(0, 260);
  if (!cleanReverse) return cleanName.slice(0, 260);

  const normName = normalizeComparableText(cleanName);
  const normReverse = normalizeComparableText(cleanReverse);

  if (!normName || normReverse.includes(normName)) {
    return cleanReverse.slice(0, 260);
  }
  if (normName.includes(normReverse)) {
    return cleanName.slice(0, 260);
  }

  return `${cleanName}, ${cleanReverse}`.slice(0, 260);
}
