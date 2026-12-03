import type { WriteBatch } from 'firebase/firestore';
import {
  clampRadiusMeters,
  normalizeUnitType,
  normalizeUserRole,
  resolveAllowedWorkspaces,
  resolveCanGoOpening,
  resolveCanScheduleOpenings,
  resolveDefaultWorkspace,
  resolveEffectiveUserStoreIds,
  sanitizeKioskIds,
  sanitizeSafeHttpUrl,
  sanitizeShiftTemplates,
  VALID_AUDIT_ACTION_TYPES,
  VALID_AUDIT_MODULES,
  VALID_AUDIT_TARGET_TYPES,
  VALID_FEEDBACK_CATEGORIES,
  VALID_FEEDBACK_PRIORITIES,
  VALID_FEEDBACK_STATUSES,
  VALID_KIOSK_SHIFT_STATUSES,
  VALID_SESSIONS,
  inferAuditModuleFromAction,
} from './firestoreValidation';
import type {
  AppModuleId,
  AppNotification,
  Assignment,
  AuditLogActionType,
  AuditLogEntry,
  AuditLogModule,
  AuditLogTargetType,
  ConfirmationStatus,
  JoinRequestItem,
  KioskAttendance,
  KioskFeedback,
  KioskFeedbackCategory,
  KioskFeedbackPriority,
  KioskFeedbackStatus,
  KioskShift,
  KioskShiftStatus,
  NotificationType,
  OpeningEvent,
  OpeningStatus,
  StaffDayOff,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
  UserRole,
  WorkSession,
} from '../shared/types';

export const FIRESTORE_BATCH_LIMIT = 450;

export interface RawStaffProfile {
  id: string;
  internalName: string;
  username: string;
  role: UserRole;
  canScheduleOpenings: boolean;
  canGoOpening: boolean;
  allowedWorkspaces: AppModuleId[];
  defaultWorkspace: AppModuleId;
  storeId: string;
  assignedStoreIds: string[];
  assignedKioskIds: string[];
  department: string;
  isActive: boolean;
  linkedUid: string;
  createdByUid: string;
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

export function nullableTsToIso(val: unknown): string | null {
  if (!val) return null;
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) return val;
  return null;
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
  const role = normalizeUserRole(data.role);
  const allowedWorkspaces = resolveAllowedWorkspaces(data.allowedWorkspaces);
  return {
    id: d.id,
    internalName: String(data.internalName || ''),
    username: String(data.username || ''),
    role,
    canScheduleOpenings: resolveCanScheduleOpenings(role, data.canScheduleOpenings),
    canGoOpening: resolveCanGoOpening(data.canGoOpening),
    allowedWorkspaces,
    defaultWorkspace: resolveDefaultWorkspace(data.defaultWorkspace, allowedWorkspaces),
    storeId: String(data.storeId || ''),
    assignedStoreIds: resolveEffectiveUserStoreIds({
      assignedStoreIds: data.assignedStoreIds,
      storeId: data.storeId,
    }),
    assignedKioskIds: sanitizeKioskIds(data.assignedKioskIds),
    department: String(data.department || ''),
    isActive: Boolean(data.isActive),
    linkedUid: String(data.linkedUid || ''),
    createdByUid: String(data.createdByUid || ''),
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
    notesRevision:
      typeof data.notesRevision === 'number' && Number.isFinite(data.notesRevision)
        ? Math.max(0, Math.floor(data.notesRevision))
        : 0,
    picUserId: String(data.picUserId || ''),
    picName: String(data.picName || ''),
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
    noteConfirmedRevision:
      typeof data.noteConfirmedRevision === 'number' && Number.isFinite(data.noteConfirmedRevision)
        ? Math.max(0, Math.floor(data.noteConfirmedRevision))
        : 0,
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
    kioskId: data.kioskId ? String(data.kioskId) : null,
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

export function mapStoreDoc(d: FirestoreDocLike): TakeawayStore {
  const data = d.data();
  return {
    id: d.id,
    code: String(data.code || ''),
    name: String(data.name || ''),
    unitType: normalizeUnitType(data.unitType),
    address: String(data.address || ''),
    notes: String(data.notes || ''),
    isActive: data.isActive !== false,
    createdBy: String(data.createdBy || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapTakeawayKioskDoc(d: FirestoreDocLike): TakeawayKiosk {
  const data = d.data();
  return {
    id: d.id,
    storeId: String(data.storeId || ''),
    code: String(data.code || ''),
    name: String(data.name || ''),
    address: String(data.address || ''),
    lat: data.lat !== null && data.lat !== undefined ? Number(data.lat) : null,
    lng: data.lng !== null && data.lng !== undefined ? Number(data.lng) : null,
    mapsUrl: sanitizeSafeHttpUrl(data.mapsUrl, 1000),
    radiusMeters: clampRadiusMeters(data.radiusMeters),
    checkInNotice: String(data.checkInNotice || ''),
    shiftTemplates: sanitizeShiftTemplates(data.shiftTemplates),
    isActive: data.isActive !== false,
    createdBy: String(data.createdBy || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapKioskShiftDoc(d: FirestoreDocLike): KioskShift {
  const data = d.data();
  const rawStatus = String(data.status || 'scheduled') as KioskShiftStatus;
  return {
    id: d.id,
    kioskId: String(data.kioskId || ''),
    userId: String(data.userId || ''),
    workDate: String(data.workDate || ''),
    shiftTemplateId: String(data.shiftTemplateId || ''),
    shiftName: String(data.shiftName || ''),
    startTime: String(data.startTime || '07:00'),
    endTime: String(data.endTime || '12:00'),
    earlyCheckInMinutes: Number.isFinite(Number(data.earlyCheckInMinutes))
      ? Number(data.earlyCheckInMinutes)
      : 30,
    lateGraceMinutes: Number.isFinite(Number(data.lateGraceMinutes))
      ? Number(data.lateGraceMinutes)
      : 10,
    status: VALID_KIOSK_SHIFT_STATUSES.includes(rawStatus) ? rawStatus : 'scheduled',
    notes: String(data.notes || ''),
    createdBy: String(data.createdBy || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapKioskAttendanceDoc(d: FirestoreDocLike): KioskAttendance {
  const data = d.data();
  const checkInStatusRaw = data.checkInStatus ? String(data.checkInStatus) : null;
  const checkOutStatusRaw = data.checkOutStatus ? String(data.checkOutStatus) : null;
  return {
    id: d.id,
    shiftId: String(data.shiftId || ''),
    kioskId: String(data.kioskId || ''),
    userId: String(data.userId || ''),
    workDate: String(data.workDate || ''),
    shiftName: String(data.shiftName || ''),
    expectedStartTime: String(data.expectedStartTime || ''),
    expectedEndTime: String(data.expectedEndTime || ''),
    checkInAt: nullableTsToIso(data.checkInAt),
    checkInLat:
      data.checkInLat !== null && data.checkInLat !== undefined ? Number(data.checkInLat) : null,
    checkInLng:
      data.checkInLng !== null && data.checkInLng !== undefined ? Number(data.checkInLng) : null,
    checkInDistanceMeters:
      data.checkInDistanceMeters !== null && data.checkInDistanceMeters !== undefined
        ? Number(data.checkInDistanceMeters)
        : null,
    checkInGpsWarning: Boolean(data.checkInGpsWarning),
    checkInStatus:
      checkInStatusRaw === 'early' || checkInStatusRaw === 'on_time' || checkInStatusRaw === 'late'
        ? checkInStatusRaw
        : null,
    checkInNote: String(data.checkInNote || ''),
    noticeAcknowledged: Boolean(data.noticeAcknowledged),
    checkOutAt: nullableTsToIso(data.checkOutAt),
    checkOutLat:
      data.checkOutLat !== null && data.checkOutLat !== undefined ? Number(data.checkOutLat) : null,
    checkOutLng:
      data.checkOutLng !== null && data.checkOutLng !== undefined ? Number(data.checkOutLng) : null,
    checkOutDistanceMeters:
      data.checkOutDistanceMeters !== null && data.checkOutDistanceMeters !== undefined
        ? Number(data.checkOutDistanceMeters)
        : null,
    checkOutGpsWarning: Boolean(data.checkOutGpsWarning),
    checkOutStatus:
      checkOutStatusRaw === 'completed' || checkOutStatusRaw === 'early_checkout'
        ? checkOutStatusRaw
        : null,
    checkOutNote: String(data.checkOutNote || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapKioskFeedbackDoc(d: FirestoreDocLike): KioskFeedback {
  const data = d.data();
  const rawCat = String(data.category || 'other') as KioskFeedbackCategory;
  const rawPriority = String(data.priority || 'medium') as KioskFeedbackPriority;
  const rawStatus = String(data.status || 'open') as KioskFeedbackStatus;
  return {
    id: d.id,
    kioskId: String(data.kioskId || ''),
    userId: String(data.userId || ''),
    workDate: String(data.workDate || ''),
    category: VALID_FEEDBACK_CATEGORIES.includes(rawCat) ? rawCat : 'other',
    priority: VALID_FEEDBACK_PRIORITIES.includes(rawPriority) ? rawPriority : 'medium',
    title: String(data.title || ''),
    description: String(data.description || ''),
    status: VALID_FEEDBACK_STATUSES.includes(rawStatus) ? rawStatus : 'open',
    resolutionNote: String(data.resolutionNote || ''),
    resolvedByUserId: String(data.resolvedByUserId || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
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

export const USER_ROLE_SORT_RANK: Record<UserRole, number> = {
  admin: 0,
  owner: 1,
  chain_manager: 2,
  store_manager: 3,
  shop_manager: 4,
  staff: 5,
};

export function getUserRoleSortRank(role: unknown): number {
  return USER_ROLE_SORT_RANK[normalizeUserRole(role)] ?? 99;
}

export function splitVietnameseNameParts(fullName: string): {
  givenName: string;
  familyAndMiddle: string;
  fullNormalized: string;
} {
  const fullNormalized = String(fullName || '').replace(/\s+/g, ' ').trim();
  if (!fullNormalized) {
    return { givenName: '', familyAndMiddle: '', fullNormalized: '' };
  }
  const tokens = fullNormalized.split(' ');
  if (tokens.length === 1) {
    return {
      givenName: tokens[0],
      familyAndMiddle: '',
      fullNormalized,
    };
  }
  return {
    givenName: tokens[tokens.length - 1],
    familyAndMiddle: tokens.slice(0, -1).join(' '),
    fullNormalized,
  };
}

export function compareVietnameseNames(nameA: string, nameB: string): number {
  const a = splitVietnameseNameParts(nameA);
  const b = splitVietnameseNameParts(nameB);
  return (
    a.givenName.localeCompare(b.givenName, 'vi', { sensitivity: 'base', numeric: true }) ||
    a.givenName.localeCompare(b.givenName, 'vi', { numeric: true }) ||
    a.familyAndMiddle.localeCompare(b.familyAndMiddle, 'vi', { sensitivity: 'base', numeric: true }) ||
    a.familyAndMiddle.localeCompare(b.familyAndMiddle, 'vi', { numeric: true }) ||
    a.fullNormalized.localeCompare(b.fullNormalized, 'vi', { numeric: true })
  );
}

export function compareUsersByRoleAndVietnameseName(
  a: Pick<UserProfile | RawStaffProfile, 'role' | 'internalName'>,
  b: Pick<UserProfile | RawStaffProfile, 'role' | 'internalName'>
): number {
  const roleDiff = getUserRoleSortRank(a.role) - getUserRoleSortRank(b.role);
  if (roleDiff !== 0) return roleDiff;
  return compareVietnameseNames(a.internalName, b.internalName);
}

export function sortUsersList<
  T extends Pick<UserProfile | RawStaffProfile, 'role' | 'internalName'>,
>(list: T[]): T[] {
  return [...list].sort(compareUsersByRoleAndVietnameseName);
}

function compareNaturalCodeOrName(
  codeA: string,
  codeB: string,
  nameA: string,
  nameB: string
): number {
  const ca = String(codeA || '').trim();
  const cb = String(codeB || '').trim();
  const hasCodeDiff = (ca ? 0 : 1) - (cb ? 0 : 1);
  if (hasCodeDiff !== 0) return hasCodeDiff;
  return (
    ca.localeCompare(cb, 'vi', { numeric: true, sensitivity: 'base' }) ||
    ca.localeCompare(cb, 'vi', { numeric: true }) ||
    nameA.localeCompare(nameB, 'vi', { numeric: true, sensitivity: 'base' }) ||
    nameA.localeCompare(nameB, 'vi', { numeric: true })
  );
}

export function sortStoresList(list: TakeawayStore[]): TakeawayStore[] {
  return [...list].sort(
    (a, b) =>
      Number(b.isActive) - Number(a.isActive) ||
      compareNaturalCodeOrName(a.code, b.code, a.name, b.name)
  );
}

export function sortTakeawayKiosksList(list: TakeawayKiosk[]): TakeawayKiosk[] {
  return [...list].sort(
    (a, b) =>
      Number(b.isActive) - Number(a.isActive) ||
      compareNaturalCodeOrName(a.code, b.code, a.name, b.name)
  );
}

export function sortKioskShiftsList(list: KioskShift[]): KioskShift[] {
  return [...list].sort(
    (a, b) =>
      a.workDate.localeCompare(b.workDate) ||
      a.startTime.localeCompare(b.startTime) ||
      a.kioskId.localeCompare(b.kioskId)
  );
}

export function sortKioskAttendancesList(list: KioskAttendance[]): KioskAttendance[] {
  return [...list].sort(
    (a, b) =>
      b.workDate.localeCompare(a.workDate) ||
      (b.checkInAt || b.createdAt).localeCompare(a.checkInAt || a.createdAt)
  );
}

export function sortKioskFeedbacksList(list: KioskFeedback[]): KioskFeedback[] {
  const statusWeight = { open: 0, in_progress: 1, resolved: 2 };
  return [...list].sort(
    (a, b) =>
      statusWeight[a.status] - statusWeight[b.status] ||
      b.createdAt.localeCompare(a.createdAt)
  );
}

export function mapAuditLogDoc(d: FirestoreDocLike): AuditLogEntry {
  const data = d.data();
  const rawAction = String(data.actionType || 'user_update') as AuditLogActionType;
  const actionType: AuditLogActionType = VALID_AUDIT_ACTION_TYPES.includes(rawAction)
    ? rawAction
    : 'user_update';
  const rawTargetType = String(data.targetType || 'system') as AuditLogTargetType;
  const targetType: AuditLogTargetType = VALID_AUDIT_TARGET_TYPES.includes(rawTargetType)
    ? rawTargetType
    : 'system';
  const rawModule = String(data.module || '') as AuditLogModule;
  const module: AuditLogModule = VALID_AUDIT_MODULES.includes(rawModule)
    ? rawModule
    : inferAuditModuleFromAction(actionType);
  return {
    id: d.id,
    actorUid: String(data.actorUid || ''),
    actorUserId: String(data.actorUserId || ''),
    actorName: String(data.actorName || ''),
    actorRole: normalizeUserRole(data.actorRole),
    module,
    actionType,
    targetType,
    targetId: String(data.targetId || ''),
    targetLabel: String(data.targetLabel || ''),
    storeId: typeof data.storeId === 'string' ? data.storeId : undefined,
    kioskId: typeof data.kioskId === 'string' ? data.kioskId : undefined,
    openingId: typeof data.openingId === 'string' ? data.openingId : undefined,
    changes: Array.isArray(data.changes) ? data.changes : undefined,
    summary: String(data.summary || ''),
    createdAt: tsToIso(data.createdAt),
  };
}

export function sortAuditLogsList(list: AuditLogEntry[], maxItems = 250): AuditLogEntry[] {
  return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, maxItems);
}

