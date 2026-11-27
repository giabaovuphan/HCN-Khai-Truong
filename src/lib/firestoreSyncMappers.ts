import type { WriteBatch } from 'firebase/firestore';
import { sanitizeSafeHttpUrl, VALID_SESSIONS } from './firestoreValidation';
import type {
  AppNotification,
  Assignment,
  ConfirmationStatus,
  JoinRequestItem,
  NotificationType,
  OpeningEvent,
  OpeningStatus,
  StaffDayOff,
  UserRole,
  WorkSession,
} from '../shared/types';

export const FIRESTORE_BATCH_LIMIT = 450;

export interface RawStaffProfile {
  id: string;
  internalName: string;
  username: string;
  role: UserRole;
  department: string;
  isActive: boolean;
  linkedUid: string;
  teamUids: string[];
  createdAt: string;
}

export interface RawPrivateInfo {
  staffId: string;
  phone: string;
  email: string;
  linkedUid: string;
}

export interface FirestoreDocLike {
  id: string;
  data: () => Record<string, unknown>;
}

export async function commitBatchInChunks(
  createBatch: () => WriteBatch,
  operations: Array<(batch: WriteBatch) => void>
): Promise<void> {
  if (operations.length === 0) return;
  for (let i = 0; i < operations.length; i += FIRESTORE_BATCH_LIMIT) {
    const chunk = operations.slice(i, i + FIRESTORE_BATCH_LIMIT);
    const batch = createBatch();
    for (const apply of chunk) {
      apply(batch);
    }
    await batch.commit();
  }
}

export function purgeLegacyBrowserCaches(): void {
  if (typeof window === 'undefined') return;
  try {
    for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith('hcn_offline_')) {
        window.localStorage.removeItem(key);
      }
    }
    for (let i = window.sessionStorage.length - 1; i >= 0; i -= 1) {
      const key = window.sessionStorage.key(i);
      if (key && key.startsWith('hcn_') && key !== 'hcn_auto_reload_guard_v1') {
        window.sessionStorage.removeItem(key);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export function tsToIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function normalizeStaffScheduleEntries(
  entries: Array<{ userId: string; workDate: string; session: WorkSession }>
): Array<{ userId: string; workDate: string; session: WorkSession }> {
  const byUserDate = new Map<string, Set<WorkSession>>();
  for (const entry of entries) {
    if (!entry.userId || !entry.workDate) continue;
    const session: WorkSession = VALID_SESSIONS.includes(entry.session) ? entry.session : 'full_day';
    const key = `${entry.userId}|${entry.workDate}`;
    const set = byUserDate.get(key) || new Set<WorkSession>();
    set.add(session);
    byUserDate.set(key, set);
  }

  const normalized: Array<{ userId: string; workDate: string; session: WorkSession }> = [];
  for (const [key, sessionSet] of byUserDate.entries()) {
    const [userId, workDate] = key.split('|');
    if (sessionSet.has('full_day')) {
      normalized.push({ userId, workDate, session: 'full_day' });
    } else {
      for (const session of VALID_SESSIONS) {
        if (session !== 'full_day' && sessionSet.has(session)) {
          normalized.push({ userId, workDate, session });
        }
      }
    }
  }
  return normalized;
}

export function mapStaffProfileDoc(d: FirestoreDocLike): RawStaffProfile {
  const data = d.data();
  return {
    id: d.id,
    internalName: String(data.internalName || ''),
    username: String(data.username || ''),
    role: (data.role as UserRole) || 'staff',
    department: String(data.department || ''),
    isActive: Boolean(data.isActive),
    linkedUid: String(data.linkedUid || ''),
    teamUids: Array.isArray(data.teamUids) ? (data.teamUids as string[]) : [],
    createdAt: tsToIso(data.createdAt),
  };
}

export function mapOpeningDoc(d: FirestoreDocLike): OpeningEvent {
  const data = d.data();
  return {
    id: d.id,
    customerName: String(data.customerName || ''),
    locationName: String(data.locationName || ''),
    address: String(data.address || ''),
    lat: data.lat !== null && data.lat !== undefined ? Number(data.lat) : null,
    lng: data.lng !== null && data.lng !== undefined ? Number(data.lng) : null,
    mapsUrl: sanitizeSafeHttpUrl(data.mapsUrl, 1000),
    startDate: String(data.startDate || ''),
    endDate: String(data.endDate || ''),
    notes: String(data.notes || ''),
    status: (data.status as OpeningStatus) || 'active',
    createdBy: String(data.createdBy || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapAssignmentDoc(d: FirestoreDocLike): Assignment {
  const data = d.data();
  return {
    id: d.id,
    openingId: String(data.openingId || ''),
    userId: String(data.userId || ''),
    workDate: String(data.workDate || ''),
    session: (data.session as WorkSession) || 'full_day',
    confirmationStatus: (data.confirmationStatus as ConfirmationStatus) || 'pending',
    busyNote: String(data.busyNote || ''),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapNotificationDoc(d: FirestoreDocLike): AppNotification {
  const data = d.data();
  return {
    id: d.id,
    recipientUserId: String(data.recipientUserId || ''),
    actorUserId: data.actorUserId ? String(data.actorUserId) : null,
    openingId: data.openingId ? String(data.openingId) : null,
    type: (data.type as NotificationType) || 'assigned',
    title: String(data.title || ''),
    message: String(data.message || ''),
    requiresConfirmation: Boolean(data.requiresConfirmation),
    isRead: Boolean(data.isRead),
    createdAt: tsToIso(data.createdAt),
  };
}

export function mapDayOffDoc(d: FirestoreDocLike): StaffDayOff {
  const data = d.data();
  return {
    id: d.id,
    userId: String(data.userId || ''),
    workDate: String(data.workDate || ''),
    session: (data.session as WorkSession) || 'full_day',
    reason: String(data.reason || ''),
    createdByUserId: String(data.createdByUserId || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapJoinRequestDoc(d: FirestoreDocLike): JoinRequestItem {
  const data = d.data();
  return {
    uid: d.id,
    email: String(data.email || ''),
    displayName: String(data.displayName || ''),
    phone: String(data.phone || ''),
    note: String(data.note || ''),
    status: (data.status as 'pending' | 'linked') || 'pending',
    createdAt: tsToIso(data.createdAt),
  };
}

export function sortOpeningsList(list: OpeningEvent[]): OpeningEvent[] {
  return [...list].sort(
    (a, b) => a.startDate.localeCompare(b.startDate) || b.createdAt.localeCompare(a.createdAt)
  );
}

export function sortAssignmentsList(list: Assignment[]): Assignment[] {
  return [...list].sort(
    (a, b) => a.workDate.localeCompare(b.workDate) || a.session.localeCompare(b.session)
  );
}

export function sortNotificationsList(list: AppNotification[], maxItems = 80): AppNotification[] {
  return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, maxItems);
}

export function sortDayOffsList(list: StaffDayOff[]): StaffDayOff[] {
  return [...list].sort(
    (a, b) => a.workDate.localeCompare(b.workDate) || a.userId.localeCompare(b.userId)
  );
}
