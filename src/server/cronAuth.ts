import crypto from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';

export interface CronAuthVerification {
  configured: boolean;
  authorized: boolean;
}

export function extractCronSecretFromHeaders(headers: IncomingHttpHeaders): string {
  const authHeader = Array.isArray(headers.authorization)
    ? headers.authorization[0]
    : headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken) return bearerToken;
  }

  const cronHeader = Array.isArray(headers['x-cron-secret'])
    ? headers['x-cron-secret'][0]
    : headers['x-cron-secret'];
  if (typeof cronHeader === 'string') {
    return cronHeader.trim();
  }

  return '';
}

/**
 * Constant-time CRON_SECRET verification using SHA-256 digests + timingSafeEqual.
 * Fails closed when CRON_SECRET is unset or empty.
 */
export function verifyCronSecret(
  headers: IncomingHttpHeaders,
  expectedSecretRaw: string | undefined
): CronAuthVerification {
  const expected = String(expectedSecretRaw ?? '').trim();
  if (!expected) {
    return { configured: false, authorized: false };
  }

  const provided = extractCronSecretFromHeaders(headers);
  if (!provided) {
    return { configured: true, authorized: false };
  }

  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  const providedDigest = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const authorized = crypto.timingSafeEqual(expectedDigest, providedDigest);

  return { configured: true, authorized };
}
