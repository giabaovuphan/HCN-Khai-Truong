import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

export interface FirebaseTokenClaims {
  sub: string;
  uid: string;
  email: string;
  email_verified: boolean;
  aud: string;
  iss: string;
  exp: number;
  iat: number;
}

export function isConfiguredFirebaseProjectId(projectId: unknown): projectId is string {
  return (
    typeof projectId === 'string' &&
    projectId.trim().length > 0 &&
    projectId.trim() !== 'remixed-project-id'
  );
}

export function getOrInitFirebaseAdminApp(projectId: string): App | null {
  if (!isConfiguredFirebaseProjectId(projectId)) {
    return null;
  }
  const cleanProjectId = projectId.trim();
  return getApps().length > 0 ? getApp() : initializeApp({ projectId: cleanProjectId });
}

export function extractVerifiedTokenClaims(
  decoded: Partial<DecodedIdToken> | null | undefined,
  expectedProjectId: string
): FirebaseTokenClaims | null {
  if (!decoded || !isConfiguredFirebaseProjectId(expectedProjectId)) {
    return null;
  }
  const cleanProjectId = expectedProjectId.trim();
  const uid = String(decoded.uid || decoded.sub || '').trim();
  const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
  const aud = String(decoded.aud || cleanProjectId).trim();
  const iss = String(decoded.iss || `https://securetoken.google.com/${cleanProjectId}`).trim();
  const exp = Number(decoded.exp || 0);
  const iat = Number(decoded.iat || 0);

  if (
    !uid ||
    !email ||
    decoded.email_verified !== true ||
    aud !== cleanProjectId ||
    iss !== `https://securetoken.google.com/${cleanProjectId}`
  ) {
    return null;
  }

  return {
    sub: uid,
    uid,
    email,
    email_verified: true,
    aud,
    iss,
    exp,
    iat,
  };
}

export async function verifyFirebaseIdTokenWithProject(
  token: string,
  expectedProjectId: string,
  customVerifier?: (rawToken: string) => Promise<DecodedIdToken>
): Promise<FirebaseTokenClaims | null> {
  const cleanToken = String(token || '').trim();
  if (!cleanToken || !isConfiguredFirebaseProjectId(expectedProjectId)) {
    return null;
  }

  try {
    let decoded: DecodedIdToken;
    if (customVerifier) {
      decoded = await customVerifier(cleanToken);
    } else {
      const adminApp = getOrInitFirebaseAdminApp(expectedProjectId);
      if (!adminApp) return null;
      decoded = await getAuth(adminApp).verifyIdToken(cleanToken);
    }
    return extractVerifiedTokenClaims(decoded, expectedProjectId);
  } catch {
    return null;
  }
}
