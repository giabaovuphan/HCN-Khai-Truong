export function normalizeVapidSubject(rawSubject?: string | null, appUrl?: string | null): string {
  const trimmed = (rawSubject || '').trim();
  if (trimmed) {
    if (trimmed.startsWith('https://')) {
      return trimmed;
    }
    if (trimmed.startsWith('mailto:') && !trimmed.toLowerCase().endsWith('.local')) {
      const emailPart = trimmed.slice('mailto:'.length).trim();
      if (emailPart.includes('@') && emailPart.includes('.')) {
        return trimmed;
      }
    }
  }

  const candidateAppUrl = (appUrl || '').trim();
  if (candidateAppUrl.startsWith('https://')) {
    try {
      return new URL(candidateAppUrl).origin;
    } catch {
      // Fallback below
    }
  }

  const fallbackAdminEmail = (process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim();
  if (fallbackAdminEmail.includes('@') && !fallbackAdminEmail.toLowerCase().endsWith('.local')) {
    return `mailto:${fallbackAdminEmail}`;
  }

  return 'https://localhost';
}

export interface DeduplicatablePushSub {
  endpoint: string;
  uid: string;
  device_id?: string;
  firestore_doc_id?: string;
  updated_at?: string;
}

function parseUpdatedAtMs(value?: string): number {
  if (!value) return 0;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Deduplicates push subscriptions by endpoint AND by (uid, device_id), keeping
 * authoritative cloud rows (primary) over local cache rows (secondary) and
 * preferring the newest updated_at when multiple endpoints exist for the same device.
 */
export function deduplicatePushSubscriptions<T extends DeduplicatablePushSub>(
  primary: T[],
  secondary: T[]
): T[] {
  const byEndpoint = new Map<string, { row: T; tier: number; order: number }>();
  let order = 0;

  for (const row of secondary) {
    if (!row.endpoint) continue;
    byEndpoint.set(row.endpoint, { row, tier: 0, order: order++ });
  }
  for (const row of primary) {
    if (!row.endpoint) continue;
    const existing = byEndpoint.get(row.endpoint);
    byEndpoint.set(row.endpoint, {
      row: {
        ...existing?.row,
        ...row,
        firestore_doc_id: row.firestore_doc_id || existing?.row.firestore_doc_id,
        updated_at: row.updated_at || existing?.row.updated_at,
      },
      tier: 1,
      order: order++,
    });
  }

  const byDevice = new Map<string, { row: T; tier: number; order: number }>();
  const noDeviceRows: T[] = [];

  for (const entry of byEndpoint.values()) {
    const devId = (entry.row.device_id || '').trim();
    const uid = (entry.row.uid || '').trim();
    if (!devId || !uid) {
      noDeviceRows.push(entry.row);
      continue;
    }
    const key = `${uid}::${devId}`;
    const prev = byDevice.get(key);
    if (!prev) {
      byDevice.set(key, entry);
      continue;
    }
    const prevMs = parseUpdatedAtMs(prev.row.updated_at);
    const nextMs = parseUpdatedAtMs(entry.row.updated_at);
    const shouldReplace =
      entry.tier > prev.tier ||
      (entry.tier === prev.tier &&
        (nextMs > prevMs || (nextMs === prevMs && entry.order > prev.order)));
    if (shouldReplace) {
      byDevice.set(key, entry);
    }
  }

  return [...Array.from(byDevice.values()).map((e) => e.row), ...noDeviceRows];
}

export function isPrunablePushFailure(statusCode: number, rawBody: string): boolean {
  return (
    statusCode === 404 ||
    statusCode === 410 ||
    /VapidPkHashMismatch|Unregistered|NotRegistered|UnauthorizedRegistration|MismatchSenderId|BadDeviceToken|DeviceTokenNotForTopic|InvalidRegistration/i.test(
      rawBody
    )
  );
}

export const DEFAULT_TEST_PUSH_DELAY_SECONDS = 15;
export const MAX_TEST_PUSH_DELAY_SECONDS = 30;

export function clampTestPushDelaySeconds(
  rawDelay: unknown,
  defaultSeconds = DEFAULT_TEST_PUSH_DELAY_SECONDS
): number {
  if (rawDelay === undefined || rawDelay === null || rawDelay === '') {
    return defaultSeconds;
  }
  const parsed = Number(rawDelay);
  if (!Number.isFinite(parsed)) {
    return defaultSeconds;
  }
  return Math.max(0, Math.min(MAX_TEST_PUSH_DELAY_SECONDS, Math.round(parsed)));
}


