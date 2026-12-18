import crypto from 'node:crypto';

export const DEMO_USERNAME_REGEX = /^[a-z0-9._-]{3,32}$/;
export const DEMO_PASSWORD_MIN_LEN = 6;
export const DEMO_PASSWORD_MAX_LEN = 128;
export const DEMO_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export function normalizeDemoUsername(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase();
}

export function isValidDemoUsername(raw: unknown): boolean {
  return DEMO_USERNAME_REGEX.test(normalizeDemoUsername(raw));
}

export function validateDemoPassword(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  if (raw.length < DEMO_PASSWORD_MIN_LEN || raw.length > DEMO_PASSWORD_MAX_LEN) {
    return null;
  }
  return raw;
}

export function hashDemoPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyDemoPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function isDemoAccountExpired(expiresAt: string, todayYMD: string): boolean {
  const clean = String(expiresAt || '').trim();
  if (!clean || !/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
  return todayYMD > clean;
}

export interface DemoTokenClaims {
  sid: string;
  accountId: string;
  username: string;
  displayName: string;
  iat: number;
  exp: number;
}

function encodeBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

export function signDemoToken(
  claims: Omit<DemoTokenClaims, 'sid' | 'iat' | 'exp'>,
  secret: string,
  nowMs = Date.now(),
  ttlMs = DEMO_TOKEN_TTL_MS
): { token: string; claims: DemoTokenClaims } {
  const fullClaims: DemoTokenClaims = {
    sid: crypto.randomBytes(8).toString('hex'),
    accountId: claims.accountId,
    username: claims.username,
    displayName: claims.displayName,
    iat: nowMs,
    exp: nowMs + ttlMs,
  };
  const payloadB64 = encodeBase64Url(JSON.stringify(fullClaims));
  const sigHex = crypto.createHmac('sha256', secret).update(payloadB64).digest('hex');
  return {
    token: `demo.${payloadB64}.${sigHex}`,
    claims: fullClaims,
  };
}

export function verifyDemoToken(
  token: string,
  secret: string,
  nowMs = Date.now()
): DemoTokenClaims | null {
  if (!token || !secret) return null;
  const parts = String(token).trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'demo') return null;
  const [, payloadB64, sigHex] = parts;
  if (!payloadB64 || !sigHex || !/^[a-f0-9]{64}$/i.test(sigHex)) return null;
  try {
    const expectedHex = crypto.createHmac('sha256', secret).update(payloadB64).digest('hex');
    const a = Buffer.from(sigHex.toLowerCase(), 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as DemoTokenClaims;
    if (
      !parsed ||
      typeof parsed.accountId !== 'string' ||
      typeof parsed.username !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= nowMs
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
