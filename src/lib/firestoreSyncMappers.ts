import type { WriteBatch } from 'firebase/firestore';
import {
  clampRadiusMeters,
  DEFAULT_STAFF_CODE_CONFIG,
  normalizeStaffCodeConfig,
  normalizeStandardWorkDaysMap,
  normalizeUnitType,
  normalizeChatChannelMode,
  normalizeUserRole,
  resolveAllowedWorkspaces,
  resolveCanGoOpening,
  resolveCanScheduleOpenings,
  resolveCanViewCatalogs,
  resolveDefaultWorkspace,
  resolveEffectiveUserStoreIds,
  sanitizeChecklistItems,
  sanitizeHourlyRateVnd,
  sanitizeKioskIds,
  sanitizeOvertimeMultiplier,
  sanitizePayrollShiftRates,
  sanitizeQrToken,
  sanitizeSafeHttpUrl,
  sanitizeShiftAvailabilitySlots,
  sanitizeShiftTemplates,
  VALID_ATTENDANCE_ADJUSTMENT_STATUSES,
  VALID_ATTENDANCE_ADJUSTMENT_TARGETS,
  VALID_ATTENDANCE_ADJUSTMENT_TYPES,
  VALID_ATTENDANCE_VERIFICATION_METHODS,
  VALID_AUDIT_ACTION_TYPES,
  VALID_AUDIT_MODULES,
  VALID_AUDIT_TARGET_TYPES,
  VALID_CHAT_BROADCAST_CATEGORIES,
  VALID_CHAT_BROADCAST_PRIORITIES,
  VALID_CHAT_BROADCAST_SCOPES,
  VALID_CHAT_CONVERSATION_KINDS,
  VALID_CHAT_MESSAGE_TYPES,
  VALID_CHAT_SCOPE_TYPES,
  VALID_CHECKLIST_OUTCOME_STATUSES,
  VALID_CHECKLIST_PHASES,
  VALID_FEEDBACK_CATEGORIES,
  VALID_FEEDBACK_PRIORITIES,
  VALID_FEEDBACK_STATUSES,
  VALID_KIOSK_SHIFT_STATUSES,
  VALID_OVERTIME_SCOPES,
  VALID_OVERTIME_STATUSES,
  VALID_PAYROLL_ENTRY_KINDS,
  VALID_PAYROLL_PERIOD_STATUSES,
  VALID_PAYROLL_RECURRENCES,
  VALID_PAYSLIP_ACK_STATUSES,
  VALID_PAYSLIP_LINE_KINDS,
  VALID_SALARY_ADVANCE_STATUSES,
  VALID_SESSIONS,
  VALID_SHIFT_SWAP_MODES,
  VALID_SHIFT_SWAP_STATUSES,
  VALID_USER_CHAT_STATE_TARGET_TYPES,
  extractStoreIdFromUnitLocationId,
  inferAuditModuleFromAction,
} from './firestoreValidation';
import type {
  AppModuleId,
  AppNotification,
  Assignment,
  AttendanceAdjustmentRequest,
  AttendanceAdjustmentRequestType,
  AttendanceAdjustmentStatus,
  AttendanceAdjustmentTarget,
  AttendanceVerificationMethod,
  AuditLogActionType,
  AuditLogEntry,
  ShiftAvailabilityDoc,
  AuditLogModule,
  AuditLogTargetType,
  ChatBroadcast,
  ChatBroadcastCategory,
  ChatBroadcastPriority,
  ChatBroadcastScope,
  ChatConversation,
  ChatConversationKind,
  ChatMessage,
  ChatMessageType,
  ChatScopeType,
  ConfirmationStatus,
  JoinRequestItem,
  JobTitleItem,
  KioskAttendance,
  KioskChecklistItemOutcomeStatus,
  KioskChecklistPhase,
  KioskChecklistSubmission,
  KioskChecklistSubmissionEntry,
  KioskChecklistTemplate,
  KioskFeedback,
  KioskFeedbackCategory,
  KioskFeedbackPriority,
  KioskFeedbackStatus,
  KioskShift,
  KioskShiftStatus,
  KioskShiftSwapMode,
  KioskShiftSwapRequest,
  KioskShiftSwapStatus,
  LeaveTypeItem,
  NotificationType,
  OfficialPayslip,
  OfficialPayslipLineItem,
  OfficialPayslipLineKind,
  OfficialPayslipShiftSummary,
  OpeningAttendance,
  OpeningEvent,
  OpeningStatus,
  OvertimeRequest,
  OvertimeRequestStatus,
  OvertimeScopeKind,
  PayrollAdjustmentEntry,
  PayrollEntryKind,
  PayrollEntryRecurrence,
  PayrollPeriod,
  PayrollPeriodStatus,
  PayrollSalaryUnitType,
  PayrollStandardDaysConfig,
  PayslipStaffAckStatus,
  SalaryAdvanceRequest,
  SalaryAdvanceStatus,
  ShiftCatalogItem,
  StaffCodeConfig,
  StaffDayOff,
  StaffPayrollRateConfig,
  StaffSortOption,
  StaffStatusFilter,
  TakeawayKiosk,
  TakeawayStore,
  UserChatState,
  UserChatStateTargetType,
  UserProfile,
  UserRole,
  WorkSession,
} from '../shared/types';

export const FIRESTORE_BATCH_LIMIT = 450;

export interface RawStaffProfile {
  id: string;
  staffCode: string;
  internalName: string;
  username: string;
  role: UserRole;
  canScheduleOpenings: boolean;
  canGoOpening: boolean;
  canViewCatalogs: boolean;
  allowedWorkspaces: AppModuleId[];
  defaultWorkspace: AppModuleId;
  storeId: string;
  assignedStoreIds: string[];
  assignedKioskIds: string[];
  department: string;
  jobTitleId?: string;
  jobTitleName?: string;
  bio: string;
  avatarDataUrl: string;
  isActive: boolean;
  linkedUid: string;
  createdByUid: string;
  directManagerId: string;
  directManagerUid: string;
  teamUids: string[];
  createdAt: string;
}

export interface RawPrivateInfo {
  staffId: string;
  phone: string;
  email: string;
  birthDate?: string;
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
    staffCode: String(data.staffCode || '').trim().toUpperCase(),
    internalName: String(data.internalName || ''),
    username: String(data.username || ''),
    role,
    canScheduleOpenings: resolveCanScheduleOpenings(role, data.canScheduleOpenings),
    canGoOpening: resolveCanGoOpening(data.canGoOpening),
    canViewCatalogs: resolveCanViewCatalogs(role, data.canViewCatalogs),
    allowedWorkspaces,
    defaultWorkspace: resolveDefaultWorkspace(data.defaultWorkspace, allowedWorkspaces),
    storeId: String(data.storeId || ''),
    assignedStoreIds: resolveEffectiveUserStoreIds({
      assignedStoreIds: data.assignedStoreIds,
      storeId: data.storeId,
    }),
    assignedKioskIds: sanitizeKioskIds(data.assignedKioskIds),
    department: String(data.department || ''),
    ...(typeof data.jobTitleId === 'string' && data.jobTitleId ? { jobTitleId: data.jobTitleId } : {}),
    ...(typeof data.jobTitleName === 'string' && data.jobTitleName
      ? { jobTitleName: data.jobTitleName }
      : {}),
    bio: String(data.bio || ''),
    avatarDataUrl: String(data.avatarDataUrl || ''),
    isActive: Boolean(data.isActive),
    linkedUid: String(data.linkedUid || ''),
    createdByUid: String(data.createdByUid || ''),
    directManagerId: String(data.directManagerId || '').trim(),
    directManagerUid: String(data.directManagerUid || '').trim(),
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
    ...(typeof data.leaveTypeId === 'string' && data.leaveTypeId
      ? { leaveTypeId: data.leaveTypeId }
      : {}),
    ...(typeof data.leaveTypeName === 'string' && data.leaveTypeName
      ? { leaveTypeName: data.leaveTypeName }
      : {}),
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
  const unitType = normalizeUnitType(data.unitType);
  return {
    id: d.id,
    code: String(data.code || ''),
    name: String(data.name || ''),
    unitType,
    address: String(data.address || ''),
    lat:
      unitType !== 'department' && data.lat !== null && data.lat !== undefined
        ? Number(data.lat)
        : null,
    lng:
      unitType !== 'department' && data.lng !== null && data.lng !== undefined
        ? Number(data.lng)
        : null,
    mapsUrl: unitType !== 'department' ? sanitizeSafeHttpUrl(data.mapsUrl, 1000) : '',
    ...(unitType !== 'department'
      ? {
          radiusMeters: clampRadiusMeters(data.radiusMeters),
          checkInNotice: String(data.checkInNotice || ''),
          shiftTemplates: Array.isArray(data.shiftTemplates)
            ? sanitizeShiftTemplates(data.shiftTemplates)
            : [],
          ...(sanitizeQrToken(data.qrToken) ? { qrToken: sanitizeQrToken(data.qrToken) } : {}),
          ...(typeof data.qrRotatedAt === 'string' && data.qrRotatedAt
            ? { qrRotatedAt: data.qrRotatedAt }
            : {}),
          ...(typeof data.requireQrCheckIn === 'boolean'
            ? { requireQrCheckIn: data.requireQrCheckIn }
            : {}),
        }
      : {}),
    notes: String(data.notes || ''),
    isActive: data.isActive !== false,
    createdBy: String(data.createdBy || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapTakeawayKioskDoc(d: FirestoreDocLike): TakeawayKiosk {
  const data = d.data();
  const qrToken = sanitizeQrToken(data.qrToken);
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
    ...(qrToken ? { qrToken } : {}),
    ...(typeof data.qrRotatedAt === 'string' && data.qrRotatedAt
      ? { qrRotatedAt: data.qrRotatedAt }
      : {}),
    ...(typeof data.requireQrCheckIn === 'boolean'
      ? { requireQrCheckIn: data.requireQrCheckIn }
      : {}),
    isActive: data.isActive !== false,
    createdBy: String(data.createdBy || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapKioskShiftDoc(d: FirestoreDocLike): KioskShift {
  const data = d.data();
  const rawStatus = String(data.status || 'scheduled') as KioskShiftStatus;
  const kioskId = String(data.kioskId || '');
  const storeId = String(data.storeId || extractStoreIdFromUnitLocationId(kioskId) || '');
  return {
    id: d.id,
    kioskId,
    ...(storeId ? { storeId } : {}),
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
    sourceType:
      data.sourceType === 'supplemental_request'
        ? 'supplemental_request'
        : data.sourceType === 'manual_manager'
        ? 'manual_manager'
        : 'scheduled',
    ...(typeof data.adjustmentRequestId === 'string' && data.adjustmentRequestId
      ? { adjustmentRequestId: data.adjustmentRequestId }
      : {}),
    createdBy: String(data.createdBy || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapKioskAttendanceDoc(d: FirestoreDocLike): KioskAttendance {
  const data = d.data();
  const checkInStatusRaw = data.checkInStatus ? String(data.checkInStatus) : null;
  const checkOutStatusRaw = data.checkOutStatus ? String(data.checkOutStatus) : null;
  const kioskId = String(data.kioskId || '');
  const storeId = String(data.storeId || extractStoreIdFromUnitLocationId(kioskId) || '');
  return {
    id: d.id,
    shiftId: String(data.shiftId || ''),
    kioskId,
    ...(storeId ? { storeId } : {}),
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
    ...(VALID_ATTENDANCE_VERIFICATION_METHODS.includes(
      data.checkInVerificationMethod as AttendanceVerificationMethod
    )
      ? { checkInVerificationMethod: data.checkInVerificationMethod as AttendanceVerificationMethod }
      : {}),
    ...(typeof data.checkInQrMatched === 'boolean'
      ? { checkInQrMatched: data.checkInQrMatched }
      : {}),
    ...(typeof data.checkInPhotoDataUrl === 'string' && data.checkInPhotoDataUrl
      ? { checkInPhotoDataUrl: data.checkInPhotoDataUrl }
      : {}),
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
    ...(VALID_ATTENDANCE_VERIFICATION_METHODS.includes(
      data.checkOutVerificationMethod as AttendanceVerificationMethod
    )
      ? { checkOutVerificationMethod: data.checkOutVerificationMethod as AttendanceVerificationMethod }
      : {}),
    ...(typeof data.checkOutQrMatched === 'boolean'
      ? { checkOutQrMatched: data.checkOutQrMatched }
      : {}),
    ...(typeof data.checkOutPhotoDataUrl === 'string' && data.checkOutPhotoDataUrl
      ? { checkOutPhotoDataUrl: data.checkOutPhotoDataUrl }
      : {}),
    sourceType:
      data.sourceType === 'supplemental_request'
        ? 'supplemental_request'
        : data.sourceType === 'manual_manager'
        ? 'manual_manager'
        : 'kiosk_qr_gps',
    ...(typeof data.adjustmentRequestId === 'string' && data.adjustmentRequestId
      ? { adjustmentRequestId: data.adjustmentRequestId }
      : {}),
    ...(typeof data.editedByUserId === 'string' && data.editedByUserId
      ? { editedByUserId: data.editedByUserId }
      : {}),
    ...(typeof data.editedByUid === 'string' && data.editedByUid
      ? { editedByUid: data.editedByUid }
      : {}),
    ...(typeof data.editedByName === 'string' && data.editedByName
      ? { editedByName: data.editedByName }
      : {}),
    ...(typeof data.manualEditNote === 'string' && data.manualEditNote
      ? { manualEditNote: data.manualEditNote }
      : {}),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapOpeningAttendanceDoc(d: FirestoreDocLike): OpeningAttendance {
  const data = d.data();
  const rawSession = String(data.session || 'full_day') as WorkSession;
  const checkInStatusRaw = data.checkInStatus ? String(data.checkInStatus) : null;
  const checkOutStatusRaw = data.checkOutStatus ? String(data.checkOutStatus) : null;
  return {
    id: d.id,
    openingId: String(data.openingId || ''),
    assignmentId: String(data.assignmentId || ''),
    userId: String(data.userId || ''),
    userUid: String(data.userUid || ''),
    ...(typeof data.userName === 'string' && data.userName ? { userName: data.userName } : {}),
    storeId: String(data.storeId || ''),
    workDate: String(data.workDate || ''),
    session: VALID_SESSIONS.includes(rawSession) ? rawSession : 'full_day',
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
    gpsMode: data.gpsMode === 'checked' ? 'checked' : 'no_coords',
    sourceType:
      data.sourceType === 'supplemental_request'
        ? 'supplemental_request'
        : data.sourceType === 'manual_manager'
        ? 'manual_manager'
        : 'opening_gps',
    ...(typeof data.adjustmentRequestId === 'string' && data.adjustmentRequestId
      ? { adjustmentRequestId: data.adjustmentRequestId }
      : {}),
    ...(typeof data.editedByUserId === 'string' && data.editedByUserId
      ? { editedByUserId: data.editedByUserId }
      : {}),
    ...(typeof data.editedByUid === 'string' && data.editedByUid
      ? { editedByUid: data.editedByUid }
      : {}),
    ...(typeof data.editedByName === 'string' && data.editedByName
      ? { editedByName: data.editedByName }
      : {}),
    ...(typeof data.manualEditNote === 'string' && data.manualEditNote
      ? { manualEditNote: data.manualEditNote }
      : {}),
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

export function sortOpeningAttendancesList(list: OpeningAttendance[]): OpeningAttendance[] {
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

export function sortAuditLogsList(list: AuditLogEntry[], maxItems?: number): AuditLogEntry[] {
  const sorted = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (typeof maxItems === 'number' && Number.isFinite(maxItems) && maxItems > 0) {
    return sorted.slice(0, Math.floor(maxItems));
  }
  return sorted;
}

export function mapStaffCodeConfigDoc(d: FirestoreDocLike): StaffCodeConfig {
  const data = d.data();
  if (!data || Object.keys(data).length === 0) {
    return { ...DEFAULT_STAFF_CODE_CONFIG };
  }
  return normalizeStaffCodeConfig({
    enabled: data.enabled !== false,
    prefix: typeof data.prefix === 'string' ? data.prefix : DEFAULT_STAFF_CODE_CONFIG.prefix,
    separator:
      data.separator === '_' || data.separator === '' || data.separator === '-'
        ? data.separator
        : DEFAULT_STAFF_CODE_CONFIG.separator,
    padLength: Number(data.padLength ?? DEFAULT_STAFF_CODE_CONFIG.padLength),
    nextSequence: Number(data.nextSequence ?? DEFAULT_STAFF_CODE_CONFIG.nextSequence),
    updatedAt: nullableTsToIso(data.updatedAt) || '',
    updatedByUid: typeof data.updatedByUid === 'string' ? data.updatedByUid : undefined,
  });
}

export function mapAttendanceAdjustmentDoc(d: FirestoreDocLike): AttendanceAdjustmentRequest {
  const data = d.data();
  const rawType = String(data.requestType || 'scheduled_shift') as AttendanceAdjustmentRequestType;
  const rawTarget = String(data.adjustmentTarget || 'both') as AttendanceAdjustmentTarget;
  const rawStatus = String(data.status || 'pending') as AttendanceAdjustmentStatus;
  return {
    id: d.id,
    requestType: VALID_ATTENDANCE_ADJUSTMENT_TYPES.includes(rawType) ? rawType : 'scheduled_shift',
    userId: String(data.userId || ''),
    userUid: String(data.userUid || ''),
    userName: String(data.userName || ''),
    userCode: String(data.userCode || ''),
    storeId: String(data.storeId || ''),
    kioskId: String(data.kioskId || ''),
    shiftId: String(data.shiftId || ''),
    ...(typeof data.openingId === 'string' && data.openingId ? { openingId: data.openingId } : {}),
    ...(typeof data.assignmentId === 'string' && data.assignmentId
      ? { assignmentId: data.assignmentId }
      : {}),
    workDate: String(data.workDate || ''),
    shiftName: String(data.shiftName || ''),
    adjustmentTarget: VALID_ATTENDANCE_ADJUSTMENT_TARGETS.includes(rawTarget) ? rawTarget : 'both',
    proposedCheckInTime: String(data.proposedCheckInTime || ''),
    proposedCheckOutTime: String(data.proposedCheckOutTime || ''),
    reason: String(data.reason || ''),
    status: VALID_ATTENDANCE_ADJUSTMENT_STATUSES.includes(rawStatus) ? rawStatus : 'pending',
    reviewedByUserId: String(data.reviewedByUserId || ''),
    reviewedByUid: String(data.reviewedByUid || ''),
    reviewedByName: String(data.reviewedByName || ''),
    reviewedAt: nullableTsToIso(data.reviewedAt),
    reviewNote: String(data.reviewNote || ''),
    appliedShiftId: String(data.appliedShiftId || ''),
    appliedAttendanceId: String(data.appliedAttendanceId || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function sortAttendanceAdjustmentsList(
  list: AttendanceAdjustmentRequest[]
): AttendanceAdjustmentRequest[] {
  const statusWeight: Record<AttendanceAdjustmentStatus, number> = {
    pending: 0,
    approved: 1,
    rejected: 2,
    cancelled: 3,
  };
  return [...list].sort(
    (a, b) =>
      statusWeight[a.status] - statusWeight[b.status] ||
      b.workDate.localeCompare(a.workDate) ||
      b.createdAt.localeCompare(a.createdAt)
  );
}

export function mapOvertimeRequestDoc(d: FirestoreDocLike): OvertimeRequest {
  const data = d.data();
  const rawStatus = String(data.status || 'pending') as OvertimeRequestStatus;
  const rawScope = String(data.scope || data.scopeKind || 'both') as OvertimeScopeKind;
  return {
    id: d.id,
    attendanceId: String(data.attendanceId || ''),
    shiftId: String(data.shiftId || ''),
    storeId: String(data.storeId || ''),
    kioskId: String(data.kioskId || ''),
    userId: String(data.userId || ''),
    userUid: String(data.userUid || ''),
    userName: String(data.userName || ''),
    userCode: String(data.userCode || ''),
    workDate: String(data.workDate || ''),
    shiftName: String(data.shiftName || ''),
    expectedStartTime: String(data.expectedStartTime || ''),
    expectedEndTime: String(data.expectedEndTime || ''),
    earlyMinutes: Math.max(0, Math.round(Number(data.earlyMinutes ?? 0) || 0)),
    lateMinutes: Math.max(0, Math.round(Number(data.lateMinutes ?? 0) || 0)),
    scope: VALID_OVERTIME_SCOPES.includes(rawScope) ? rawScope : 'both',
    requestedMinutes: Math.max(0, Math.round(Number(data.requestedMinutes ?? 0) || 0)),
    approvedMinutes: Math.max(0, Math.round(Number(data.approvedMinutes ?? 0) || 0)),
    multiplier: data.multiplier == null ? null : sanitizeOvertimeMultiplier(data.multiplier),
    reason: String(data.reason || ''),
    status: VALID_OVERTIME_STATUSES.includes(rawStatus) ? rawStatus : 'pending',
    reviewedByUserId: String(data.reviewedByUserId || ''),
    reviewedByUid: String(data.reviewedByUid || ''),
    reviewedByName: String(data.reviewedByName || ''),
    reviewedAt: nullableTsToIso(data.reviewedAt),
    reviewNote: String(data.reviewNote || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function sortOvertimeRequestsList(list: OvertimeRequest[]): OvertimeRequest[] {
  const statusWeight: Record<OvertimeRequestStatus, number> = {
    pending: 0,
    approved: 1,
    rejected: 2,
    cancelled: 3,
  };
  return [...list].sort(
    (a, b) =>
      statusWeight[a.status] - statusWeight[b.status] ||
      b.workDate.localeCompare(a.workDate) ||
      b.createdAt.localeCompare(a.createdAt)
  );
}

export function mapSalaryAdvanceDoc(d: FirestoreDocLike): SalaryAdvanceRequest {
  const data = d.data();
  const rawStatus = String(data.status || 'pending') as SalaryAdvanceStatus;
  const amountRaw = Number(data.amount);
  return {
    id: d.id,
    userId: String(data.userId || ''),
    userUid: String(data.userUid || ''),
    userName: String(data.userName || ''),
    userCode: String(data.userCode || ''),
    storeId: String(data.storeId || ''),
    kioskId: String(data.kioskId || ''),
    amount: Number.isFinite(amountRaw) ? Math.max(0, Math.round(amountRaw)) : 0,
    targetMonth: String(data.targetMonth || ''),
    neededDate: String(data.neededDate || ''),
    reason: String(data.reason || ''),
    status: VALID_SALARY_ADVANCE_STATUSES.includes(rawStatus) ? rawStatus : 'pending',
    managerReviewedByUserId: String(data.managerReviewedByUserId || ''),
    managerReviewedByUid: String(data.managerReviewedByUid || ''),
    managerReviewedByName: String(data.managerReviewedByName || ''),
    managerReviewedAt: nullableTsToIso(data.managerReviewedAt),
    managerReviewNote: String(data.managerReviewNote || ''),
    reviewedByUserId: String(data.reviewedByUserId || ''),
    reviewedByUid: String(data.reviewedByUid || ''),
    reviewedByName: String(data.reviewedByName || ''),
    reviewedAt: nullableTsToIso(data.reviewedAt),
    reviewNote: String(data.reviewNote || ''),
    disbursedByUserId: String(data.disbursedByUserId || ''),
    disbursedByUid: String(data.disbursedByUid || ''),
    disbursedByName: String(data.disbursedByName || ''),
    disbursedAt: nullableTsToIso(data.disbursedAt),
    disbursementNote: String(data.disbursementNote || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function sortSalaryAdvancesList(list: SalaryAdvanceRequest[]): SalaryAdvanceRequest[] {
  const statusWeight: Record<SalaryAdvanceStatus, number> = {
    pending: 0,
    manager_approved: 1,
    approved: 2,
    disbursed: 3,
    rejected: 4,
    cancelled: 5,
  };
  return [...list].sort(
    (a, b) =>
      statusWeight[a.status] - statusWeight[b.status] ||
      b.createdAt.localeCompare(a.createdAt)
  );
}

export interface StaffFilterSortParams {
  search?: string;
  roleFilter?: UserRole | 'all';
  storeFilter?: string;
  statusFilter?: StaffStatusFilter;
  sortBy?: StaffSortOption;
}

export function filterAndSortUsers(
  users: UserProfile[],
  params: StaffFilterSortParams
): UserProfile[] {
  const q = String(params.search || '').trim().toLowerCase();
  const roleFilter = params.roleFilter || 'all';
  const storeFilter = String(params.storeFilter || 'all');
  const statusFilter: StaffStatusFilter = params.statusFilter || 'all';
  const sortBy: StaffSortOption = params.sortBy || 'default';

  const filtered = users.filter((user) => {
    if (roleFilter !== 'all' && normalizeUserRole(user.role) !== roleFilter) {
      return false;
    }

    const effectiveStores = resolveEffectiveUserStoreIds({
      assignedStoreIds: user.assignedStoreIds,
      storeId: user.storeId,
    });
    if (storeFilter === '__unassigned__') {
      if (effectiveStores.length > 0) return false;
    } else if (storeFilter !== 'all') {
      if (!effectiveStores.includes(storeFilter)) return false;
    }

    if (statusFilter === 'active' && !user.isActive) return false;
    if (statusFilter === 'locked' && user.isActive) return false;
    if (statusFilter === 'unlinked' && Boolean(user.linkedUid)) return false;

    if (q) {
      const haystacks = [
        user.staffCode || '',
        user.internalName || '',
        user.username || '',
        user.phone || '',
        user.linkedEmail || '',
        user.department || '',
      ];
      const matches = haystacks.some((val) => val.toLowerCase().includes(q));
      if (!matches) return false;
    }

    return true;
  });

  if (sortBy === 'default') {
    return sortUsersList(filtered);
  }

  return [...filtered].sort((a, b) => {
    if (sortBy === 'code_asc') {
      return compareNaturalCodeOrName(
        a.staffCode || '',
        b.staffCode || '',
        a.internalName,
        b.internalName
      );
    }
    if (sortBy === 'code_desc') {
      const ca = String(a.staffCode || '').trim();
      const cb = String(b.staffCode || '').trim();
      const hasCodeDiff = (ca ? 0 : 1) - (cb ? 0 : 1);
      if (hasCodeDiff !== 0) return hasCodeDiff;
      return (
        cb.localeCompare(ca, 'vi', { numeric: true, sensitivity: 'base' }) ||
        cb.localeCompare(ca, 'vi', { numeric: true }) ||
        compareVietnameseNames(a.internalName, b.internalName)
      );
    }
    if (sortBy === 'name_asc') {
      return compareVietnameseNames(a.internalName, b.internalName);
    }
    if (sortBy === 'name_desc') {
      return compareVietnameseNames(b.internalName, a.internalName);
    }
    if (sortBy === 'newest') {
      return (
        b.createdAt.localeCompare(a.createdAt) ||
        compareVietnameseNames(a.internalName, b.internalName)
      );
    }
    return compareUsersByRoleAndVietnameseName(a, b);
  });
}

export function mapPayrollStandardDaysDoc(d: FirestoreDocLike): PayrollStandardDaysConfig {
  const data = d.data();
  const parsedYear = Number(data.year);
  const year =
    Number.isFinite(parsedYear) && parsedYear >= 2000 && parsedYear <= 2099
      ? Math.round(parsedYear)
      : new Date().getFullYear();
  return {
    id: d.id,
    scopeKey: String(data.scopeKey || 'global'),
    year,
    months: normalizeStandardWorkDaysMap(year, data.months),
    updatedByUserId: String(data.updatedByUserId || ''),
    updatedByUid: String(data.updatedByUid || ''),
    updatedByName: String(data.updatedByName || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapStaffPayrollRateDoc(d: FirestoreDocLike): StaffPayrollRateConfig {
  const data = d.data();
  const hourlyRateVnd = sanitizeHourlyRateVnd(data.hourlyRateVnd);
  return {
    id: d.id,
    userId: String(data.userId || d.id),
    userName: String(data.userName || ''),
    storeId: String(data.storeId || ''),
    shiftRates: sanitizePayrollShiftRates(data.shiftRates),
    ...(hourlyRateVnd > 0 ? { hourlyRateVnd } : {}),
    note: String(data.note || ''),
    updatedByUserId: String(data.updatedByUserId || ''),
    updatedByUid: String(data.updatedByUid || ''),
    updatedByName: String(data.updatedByName || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapPayrollEntryDoc(d: FirestoreDocLike): PayrollAdjustmentEntry {
  const data = d.data();
  const rawKind = String(data.kind || 'allowance') as PayrollEntryKind;
  const rawRecurrence = String(data.recurrence || 'monthly_fixed') as PayrollEntryRecurrence;
  const rawAmount = Number(data.amount);
  return {
    id: d.id,
    kind: VALID_PAYROLL_ENTRY_KINDS.includes(rawKind) ? rawKind : 'allowance',
    userId: String(data.userId || ''),
    userName: String(data.userName || ''),
    userCode: String(data.userCode || ''),
    storeId: String(data.storeId || ''),
    title: String(data.title || ''),
    amount: Number.isFinite(rawAmount) ? Math.max(0, Math.round(rawAmount)) : 0,
    recurrence: VALID_PAYROLL_RECURRENCES.includes(rawRecurrence)
      ? rawRecurrence
      : 'monthly_fixed',
    targetMonth: String(data.targetMonth || ''),
    isActive: data.isActive !== false,
    note: String(data.note || ''),
    createdByUserId: String(data.createdByUserId || ''),
    createdByUid: String(data.createdByUid || ''),
    createdByName: String(data.createdByName || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function sortPayrollEntriesList(list: PayrollAdjustmentEntry[]): PayrollAdjustmentEntry[] {
  return [...list].sort(
    (a, b) =>
      Number(b.isActive) - Number(a.isActive) ||
      b.targetMonth.localeCompare(a.targetMonth) ||
      b.updatedAt.localeCompare(a.updatedAt)
  );
}

export function mapKioskShiftSwapDoc(d: FirestoreDocLike): KioskShiftSwapRequest {
  const data = d.data();
  const rawMode = String(data.swapMode || 'give_away') as KioskShiftSwapMode;
  const rawStatus = String(data.status || 'pending_peer') as KioskShiftSwapStatus;
  return {
    id: d.id,
    swapMode: VALID_SHIFT_SWAP_MODES.includes(rawMode) ? rawMode : 'give_away',
    workDate: String(data.workDate || ''),
    storeId: String(data.storeId || ''),
    kioskId: String(data.kioskId || ''),
    sourceShiftId: String(data.sourceShiftId || ''),
    sourceShiftName: String(data.sourceShiftName || ''),
    sourceStartTime: String(data.sourceStartTime || ''),
    sourceEndTime: String(data.sourceEndTime || ''),
    targetShiftId: String(data.targetShiftId || ''),
    targetWorkDate: String(data.targetWorkDate || ''),
    targetKioskId: String(data.targetKioskId || ''),
    targetShiftName: String(data.targetShiftName || ''),
    targetStartTime: String(data.targetStartTime || ''),
    targetEndTime: String(data.targetEndTime || ''),
    requesterUserId: String(data.requesterUserId || ''),
    requesterUid: String(data.requesterUid || ''),
    requesterName: String(data.requesterName || ''),
    targetUserId: String(data.targetUserId || ''),
    targetUid: String(data.targetUid || ''),
    targetName: String(data.targetName || ''),
    reason: String(data.reason || ''),
    status: VALID_SHIFT_SWAP_STATUSES.includes(rawStatus) ? rawStatus : 'pending_peer',
    peerNote: String(data.peerNote || ''),
    peerRespondedAt: nullableTsToIso(data.peerRespondedAt),
    reviewedByUserId: String(data.reviewedByUserId || ''),
    reviewedByUid: String(data.reviewedByUid || ''),
    reviewedByName: String(data.reviewedByName || ''),
    reviewedAt: nullableTsToIso(data.reviewedAt),
    reviewNote: String(data.reviewNote || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function sortKioskShiftSwapsList(list: KioskShiftSwapRequest[]): KioskShiftSwapRequest[] {
  const weight: Record<KioskShiftSwapStatus, number> = {
    pending_peer: 0,
    pending_manager: 1,
    approved: 2,
    rejected: 3,
    cancelled: 4,
  };
  return [...list].sort(
    (a, b) =>
      weight[a.status] - weight[b.status] ||
      b.workDate.localeCompare(a.workDate) ||
      b.createdAt.localeCompare(a.createdAt)
  );
}

export function mapKioskChecklistTemplateDoc(d: FirestoreDocLike): KioskChecklistTemplate {
  const data = d.data();
  const isGlobal = d.id === 'global' || data.scopeType === 'global';
  return {
    id: d.id,
    scopeType: isGlobal ? 'global' : 'kiosk',
    kioskId: isGlobal ? '' : String(data.kioskId || d.id),
    useGlobalDefault: isGlobal ? false : data.useGlobalDefault !== false,
    openingItems: sanitizeChecklistItems(data.openingItems, 'open'),
    closingItems: sanitizeChecklistItems(data.closingItems, 'close'),
    updatedByUserId: String(data.updatedByUserId || ''),
    updatedByUid: String(data.updatedByUid || ''),
    updatedByName: String(data.updatedByName || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapKioskChecklistSubmissionDoc(d: FirestoreDocLike): KioskChecklistSubmission {
  const data = d.data();
  const rawPhase = String(data.phase || 'opening') as KioskChecklistPhase;
  const rawEntries = Array.isArray(data.entries) ? data.entries : [];
  const entries: KioskChecklistSubmissionEntry[] = rawEntries
    .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
    .map((e) => {
      const rawStatus = String(e.status || 'skipped') as KioskChecklistItemOutcomeStatus;
      const rawCat = String(e.issueCategory || 'other') as KioskFeedbackCategory;
      return {
        itemId: String(e.itemId || ''),
        title: String(e.title || ''),
        required: e.required !== false,
        status: VALID_CHECKLIST_OUTCOME_STATUSES.includes(rawStatus) ? rawStatus : 'skipped',
        issueCategory: VALID_FEEDBACK_CATEGORIES.includes(rawCat) ? rawCat : 'other',
        ...(typeof e.issueNote === 'string' && e.issueNote ? { issueNote: e.issueNote } : {}),
        ...(typeof e.feedbackId === 'string' && e.feedbackId ? { feedbackId: e.feedbackId } : {}),
      };
    });

  return {
    id: d.id,
    shiftId: String(data.shiftId || ''),
    attendanceId: String(data.attendanceId || ''),
    kioskId: String(data.kioskId || ''),
    storeId: String(data.storeId || ''),
    phase: VALID_CHECKLIST_PHASES.includes(rawPhase) ? rawPhase : 'opening',
    workDate: String(data.workDate || ''),
    userId: String(data.userId || ''),
    userUid: String(data.userUid || ''),
    userName: String(data.userName || ''),
    entries,
    totalItems: Math.max(0, Math.round(Number(data.totalItems ?? entries.length) || 0)),
    completedCount: Math.max(0, Math.round(Number(data.completedCount ?? 0) || 0)),
    totalRequired: Math.max(0, Math.round(Number(data.totalRequired ?? 0) || 0)),
    completedRequiredCount: Math.max(0, Math.round(Number(data.completedRequiredCount ?? 0) || 0)),
    issueCount: Math.max(0, Math.round(Number(data.issueCount ?? 0) || 0)),
    submittedAt: tsToIso(data.submittedAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapPayrollPeriodDoc(d: FirestoreDocLike): PayrollPeriod {
  const data = d.data();
  const rawStatus = String(data.status || 'locked') as PayrollPeriodStatus;
  const revRaw = Number(data.revision);
  const staffRaw = Number(data.staffCount);
  const netRaw = Number(data.totalNetPayVnd);
  return {
    id: d.id,
    periodKey: String(data.periodKey || d.id),
    targetMonth: String(data.targetMonth || ''),
    storeId: String(data.storeId || 'unassigned'),
    storeName: String(data.storeName || ''),
    status: VALID_PAYROLL_PERIOD_STATUSES.includes(rawStatus) ? rawStatus : 'locked',
    revision: Number.isFinite(revRaw) && revRaw >= 1 ? Math.round(revRaw) : 1,
    staffCount: Number.isFinite(staffRaw) && staffRaw >= 0 ? Math.round(staffRaw) : 0,
    totalNetPayVnd: Number.isFinite(netRaw) ? Math.round(netRaw) : 0,
    closingNote: String(data.closingNote || ''),
    closedByUserId: String(data.closedByUserId || ''),
    closedByUid: String(data.closedByUid || ''),
    closedByName: String(data.closedByName || ''),
    closedAt: nullableTsToIso(data.closedAt),
    reopenReason: String(data.reopenReason || ''),
    reopenedByUserId: String(data.reopenedByUserId || ''),
    reopenedByUid: String(data.reopenedByUid || ''),
    reopenedByName: String(data.reopenedByName || ''),
    reopenedAt: nullableTsToIso(data.reopenedAt),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function sortPayrollPeriodsList(list: PayrollPeriod[]): PayrollPeriod[] {
  return [...list].sort(
    (a, b) =>
      b.targetMonth.localeCompare(a.targetMonth) ||
      a.storeName.localeCompare(b.storeName, 'vi') ||
      b.updatedAt.localeCompare(a.updatedAt)
  );
}

export function mapOfficialPayslipDoc(d: FirestoreDocLike): OfficialPayslip {
  const data = d.data();
  const rawAck = String(data.staffAckStatus || 'pending') as PayslipStaffAckStatus;
  const rawLineItems = Array.isArray(data.lineItems) ? data.lineItems : [];
  const lineItems: OfficialPayslipLineItem[] = rawLineItems
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => {
      const kindRaw = String(item.kind || 'allowance') as OfficialPayslipLineKind;
      return {
        kind: VALID_PAYSLIP_LINE_KINDS.includes(kindRaw) ? kindRaw : 'allowance',
        title: String(item.title || ''),
        amount: Math.max(0, Math.round(Number(item.amount ?? 0) || 0)),
        ...(typeof item.note === 'string' && item.note ? { note: item.note } : {}),
      };
    });

  const rawShiftSummaries = Array.isArray(data.shiftSummaries) ? data.shiftSummaries : [];
  const shiftSummaries: OfficialPayslipShiftSummary[] = rawShiftSummaries
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s) => {
      const unitRaw = String(s.unitType || 'per_shift') as PayrollSalaryUnitType;
      return {
        shiftId: String(s.shiftId || ''),
        workDate: String(s.workDate || ''),
        kioskId: String(s.kioskId || ''),
        kioskName: String(s.kioskName || ''),
        shiftName: String(s.shiftName || ''),
        startTime: String(s.startTime || ''),
        endTime: String(s.endTime || ''),
        workedHours: Math.round((Number(s.workedHours ?? 0) || 0) * 100) / 100,
        unitType: unitRaw === 'per_hour' ? 'per_hour' : 'per_shift',
        rateAmount: Math.max(0, Math.round(Number(s.rateAmount ?? 0) || 0)),
        payVnd: Math.max(0, Math.round(Number(s.payVnd ?? 0) || 0)),
        hasCheckedIn: Boolean(s.hasCheckedIn),
        hasCheckedOut: Boolean(s.hasCheckedOut),
        ...(Boolean(s.hasTimeAnomaly) ? { hasTimeAnomaly: true } : {}),
        ...(Number(s.overtimeMinutes ?? 0) > 0
          ? {
              overtimeMinutes: Math.max(0, Math.round(Number(s.overtimeMinutes ?? 0))),
              overtimeMultiplier: sanitizeOvertimeMultiplier(s.overtimeMultiplier),
              overtimePayVnd: Math.max(0, Math.round(Number(s.overtimePayVnd ?? 0))),
            }
          : {}),
      };
    });

  return {
    id: d.id,
    payslipKey: String(data.payslipKey || d.id),
    periodKey: String(data.periodKey || ''),
    targetMonth: String(data.targetMonth || ''),
    storeId: String(data.storeId || 'unassigned'),
    storeName: String(data.storeName || ''),
    userId: String(data.userId || ''),
    userUid: String(data.userUid || ''),
    userName: String(data.userName || ''),
    userCode: String(data.userCode || ''),
    role: normalizeUserRole(data.role),
    revision: Math.max(1, Math.round(Number(data.revision ?? 1) || 1)),
    periodStatus: data.periodStatus === 'superseded' ? 'superseded' : 'locked',
    standardDays: Math.max(1, Math.round(Number(data.standardDays ?? 26) || 26)),
    scheduledShiftCount: Math.max(0, Math.round(Number(data.scheduledShiftCount ?? 0) || 0)),
    workedShiftCount: Math.max(0, Math.round(Number(data.workedShiftCount ?? 0) || 0)),
    plannedHoursTotal: Math.round((Number(data.plannedHoursTotal ?? 0) || 0) * 100) / 100,
    workedHoursTotal: Math.round((Number(data.workedHoursTotal ?? 0) || 0) * 100) / 100,
    workedShiftPayVnd: Math.max(0, Math.round(Number(data.workedShiftPayVnd ?? 0) || 0)),
    ...(Number(data.overtimeMinutesTotal ?? 0) > 0 || Number(data.overtimePayVnd ?? 0) > 0
      ? {
          overtimeMinutesTotal: Math.max(0, Math.round(Number(data.overtimeMinutesTotal ?? 0))),
          overtimePayVnd: Math.max(0, Math.round(Number(data.overtimePayVnd ?? 0))),
        }
      : {}),
    allowancesVnd: Math.max(0, Math.round(Number(data.allowancesVnd ?? 0) || 0)),
    bonusesVnd: Math.max(0, Math.round(Number(data.bonusesVnd ?? 0) || 0)),
    deductionsVnd: Math.max(0, Math.round(Number(data.deductionsVnd ?? 0) || 0)),
    advancesVnd: Math.max(0, Math.round(Number(data.advancesVnd ?? 0) || 0)),
    netPayVnd: Math.round(Number(data.netPayVnd ?? 0) || 0),
    lineItems,
    shiftSummaries,
    staffAckStatus: VALID_PAYSLIP_ACK_STATUSES.includes(rawAck) ? rawAck : 'pending',
    staffAckNote: String(data.staffAckNote || ''),
    staffAckAt: nullableTsToIso(data.staffAckAt),
    managerResolutionNote: String(data.managerResolutionNote || ''),
    resolvedByUserId: String(data.resolvedByUserId || ''),
    resolvedByUid: String(data.resolvedByUid || ''),
    resolvedByName: String(data.resolvedByName || ''),
    resolvedAt: nullableTsToIso(data.resolvedAt),
    closedByUserId: String(data.closedByUserId || ''),
    closedByName: String(data.closedByName || ''),
    closedAt: tsToIso(data.closedAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function sortOfficialPayslipsList(list: OfficialPayslip[]): OfficialPayslip[] {
  const ackWeight: Record<PayslipStaffAckStatus, number> = {
    disputed: 0,
    pending: 1,
    confirmed: 2,
  };
  return [...list].sort(
    (a, b) =>
      b.targetMonth.localeCompare(a.targetMonth) ||
      ackWeight[a.staffAckStatus] - ackWeight[b.staffAckStatus] ||
      b.netPayVnd - a.netPayVnd ||
      a.userName.localeCompare(b.userName, 'vi')
  );
}

export function mapChatConversationDoc(d: FirestoreDocLike): ChatConversation {
  const data = d.data();
  const rawKind = String(data.kind || 'direct') as ChatConversationKind;
  const rawScope = String(data.scopeType || 'general') as ChatScopeType;
  const rawMsgType = String(data.lastMessageType || 'text') as ChatMessageType;
  return {
    id: d.id,
    kind: VALID_CHAT_CONVERSATION_KINDS.includes(rawKind) ? rawKind : 'direct',
    channelMode: normalizeChatChannelMode(data.channelMode),
    avatarDataUrl: String(data.avatarDataUrl || ''),
    directPairKey: String(data.directPairKey || ''),
    title: String(data.title || ''),
    scopeType: VALID_CHAT_SCOPE_TYPES.includes(rawScope) ? rawScope : 'general',
    scopeStoreId: String(data.scopeStoreId || ''),
    scopeKioskId: String(data.scopeKioskId || ''),
    memberIds: Array.isArray(data.memberIds) ? data.memberIds.map((x) => String(x || '')).filter(Boolean) : [],
    memberUids: Array.isArray(data.memberUids) ? data.memberUids.map((x) => String(x || '')).filter(Boolean) : [],
    adminUserIds: Array.isArray(data.adminUserIds) ? data.adminUserIds.map((x) => String(x || '')).filter(Boolean) : [],
    adminUids: Array.isArray(data.adminUids) ? data.adminUids.map((x) => String(x || '')).filter(Boolean) : [],
    createdByUserId: String(data.createdByUserId || ''),
    createdByUid: String(data.createdByUid || ''),
    lastMessageId: String(data.lastMessageId || ''),
    lastMessageType: VALID_CHAT_MESSAGE_TYPES.includes(rawMsgType) ? rawMsgType : 'text',
    lastMessagePreview: String(data.lastMessagePreview || ''),
    lastSenderUserId: String(data.lastSenderUserId || ''),
    lastSenderName: String(data.lastSenderName || ''),
    lastMessageAt: nullableTsToIso(data.lastMessageAt),
    pinnedMessageId: String(data.pinnedMessageId || ''),
    pinnedMessagePreview: String(data.pinnedMessagePreview || ''),
    pinnedSenderName: String(data.pinnedSenderName || ''),
    pinnedAt: nullableTsToIso(data.pinnedAt),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapChatMessageDoc(d: FirestoreDocLike, fallbackConversationId = ''): ChatMessage {
  const data = d.data();
  const rawType = String(data.messageType || 'text') as ChatMessageType;
  return {
    id: d.id,
    conversationId: String(data.conversationId || fallbackConversationId || ''),
    senderUserId: String(data.senderUserId || ''),
    senderUid: String(data.senderUid || ''),
    senderName: String(data.senderName || ''),
    senderRole: normalizeUserRole(data.senderRole),
    messageType: VALID_CHAT_MESSAGE_TYPES.includes(rawType) ? rawType : 'text',
    body: String(data.body || ''),
    imageDataUrl: String(data.imageDataUrl || ''),
    replyToMessageId: String(data.replyToMessageId || ''),
    replyToSenderName: String(data.replyToSenderName || ''),
    replyToPreview: String(data.replyToPreview || ''),
    isPinned: Boolean(data.isPinned),
    pinnedByUserId: String(data.pinnedByUserId || ''),
    pinnedByName: String(data.pinnedByName || ''),
    pinnedAt: nullableTsToIso(data.pinnedAt),
    isDeleted: Boolean(data.isDeleted),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapChatBroadcastDoc(d: FirestoreDocLike): ChatBroadcast {
  const data = d.data();
  const rawCategory = String(data.category || 'unit') as ChatBroadcastCategory;
  const rawScope = String(data.targetScope || 'all') as ChatBroadcastScope;
  const rawPriority = String(data.priority || 'normal') as ChatBroadcastPriority;
  return {
    id: d.id,
    category: VALID_CHAT_BROADCAST_CATEGORIES.includes(rawCategory) ? rawCategory : 'unit',
    targetScope: VALID_CHAT_BROADCAST_SCOPES.includes(rawScope) ? rawScope : 'all',
    targetStoreId: String(data.targetStoreId || ''),
    targetStoreName: String(data.targetStoreName || ''),
    targetKioskId: String(data.targetKioskId || ''),
    targetKioskName: String(data.targetKioskName || ''),
    targetDepartment: String(data.targetDepartment || ''),
    priority: VALID_CHAT_BROADCAST_PRIORITIES.includes(rawPriority) ? rawPriority : 'normal',
    title: String(data.title || ''),
    body: String(data.body || ''),
    imageDataUrl: String(data.imageDataUrl || ''),
    isPinned: Boolean(data.isPinned),
    senderUserId: String(data.senderUserId || ''),
    senderUid: String(data.senderUid || ''),
    senderName: String(data.senderName || ''),
    senderRole: normalizeUserRole(data.senderRole),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapUserChatStateDoc(d: FirestoreDocLike): UserChatState {
  const data = d.data();
  const rawTargetType = String(data.targetType || 'conversation') as UserChatStateTargetType;
  return {
    id: d.id,
    uid: String(data.uid || ''),
    userId: String(data.userId || ''),
    targetType: VALID_USER_CHAT_STATE_TARGET_TYPES.includes(rawTargetType)
      ? rawTargetType
      : 'conversation',
    targetId: String(data.targetId || ''),
    lastReadAt: nullableTsToIso(data.lastReadAt),
    isMuted: Boolean(data.isMuted),
    acknowledgedIds: Array.isArray(data.acknowledgedIds)
      ? data.acknowledgedIds.map((x) => String(x || '')).filter(Boolean)
      : [],
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function mapShiftCatalogDoc(d: FirestoreDocLike): ShiftCatalogItem {
  const data = d.data();
  const earlyRaw = Number(data.earlyCheckInMinutes);
  const lateRaw = Number(data.lateGraceMinutes);
  return {
    id: d.id,
    code: String(data.code || ''),
    name: String(data.name || ''),
    startTime: String(data.startTime || '07:00'),
    endTime: String(data.endTime || '12:00'),
    earlyCheckInMinutes: Number.isFinite(earlyRaw)
      ? Math.max(0, Math.min(180, Math.round(earlyRaw)))
      : 30,
    lateGraceMinutes: Number.isFinite(lateRaw)
      ? Math.max(0, Math.min(180, Math.round(lateRaw)))
      : 10,
    notes: String(data.notes || ''),
    isActive: data.isActive !== false,
    createdBy: String(data.createdBy || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function sortShiftCatalogsList(list: ShiftCatalogItem[]): ShiftCatalogItem[] {
  return [...list].sort(
    (a, b) =>
      Number(b.isActive) - Number(a.isActive) ||
      a.startTime.localeCompare(b.startTime) ||
      compareNaturalCodeOrName(a.code, b.code, a.name, b.name)
  );
}

export function mapJobTitleDoc(d: FirestoreDocLike): JobTitleItem {
  const data = d.data();
  return {
    id: d.id,
    code: String(data.code || ''),
    name: String(data.name || ''),
    notes: String(data.notes || ''),
    isActive: data.isActive !== false,
    createdBy: String(data.createdBy || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function sortJobTitlesList(list: JobTitleItem[]): JobTitleItem[] {
  return [...list].sort(
    (a, b) =>
      Number(b.isActive) - Number(a.isActive) ||
      compareNaturalCodeOrName(a.code, b.code, a.name, b.name)
  );
}

export function mapLeaveTypeDoc(d: FirestoreDocLike): LeaveTypeItem {
  const data = d.data();
  return {
    id: d.id,
    code: String(data.code || ''),
    name: String(data.name || ''),
    isPaid: data.isPaid === true,
    notes: String(data.notes || ''),
    isActive: data.isActive !== false,
    createdBy: String(data.createdBy || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function sortLeaveTypesList(list: LeaveTypeItem[]): LeaveTypeItem[] {
  return [...list].sort(
    (a, b) =>
      Number(b.isActive) - Number(a.isActive) ||
      compareNaturalCodeOrName(a.code, b.code, a.name, b.name)
  );
}

export function mapShiftAvailabilityDoc(d: FirestoreDocLike): ShiftAvailabilityDoc {
  const data = d.data();
  const kioskId = String(data.kioskId || '');
  const storeId = String(data.storeId || extractStoreIdFromUnitLocationId(kioskId) || '');
  return {
    id: d.id,
    userId: String(data.userId || ''),
    userUid: String(data.userUid || ''),
    kioskId,
    storeId,
    weekStartYMD: String(data.weekStartYMD || ''),
    slots: sanitizeShiftAvailabilitySlots(data.slots),
    updatedByUserId: String(data.updatedByUserId || ''),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function sortShiftAvailabilitiesList(list: ShiftAvailabilityDoc[]): ShiftAvailabilityDoc[] {
  return [...list].sort(
    (a, b) =>
      b.weekStartYMD.localeCompare(a.weekStartYMD) ||
      a.kioskId.localeCompare(b.kioskId) ||
      a.userId.localeCompare(b.userId)
  );
}

