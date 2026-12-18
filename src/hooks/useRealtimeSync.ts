import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
  type WriteBatch,
} from 'firebase/firestore';

export interface ActiveSyncScopes {
  payroll: boolean;
  salaryAdvance: boolean;
  feedback: boolean;
  checklistSubs: boolean;
  shiftSwaps: boolean;
  officialPayslips: boolean;
  auditLogs: boolean;
}

const DEFAULT_SYNC_SCOPES: ActiveSyncScopes = {
  payroll: false,
  salaryAdvance: false,
  feedback: false,
  checklistSubs: false,
  shiftSwaps: false,
  officialPayslips: false,
  auditLogs: false,
};

const CHAT_MESSAGES_PAGE_SIZE = 50;
const NOTIFICATIONS_PAGE_SIZE = 60;
const AUDIT_LOGS_PAGE_SIZE = 100;

function isIndexMissingError(err: unknown): boolean {
  const code = (err as { code?: string })?.code || '';
  const msg = String((err as { message?: string })?.message || '').toLowerCase();
  return code === 'failed-precondition' || msg.includes('requires an index');
}
import {
  computeHistoryWindowCutoffMonth,
  computeHistoryWindowCutoffYMD,
  DEFAULT_HISTORY_WINDOW_DAYS,
  doesDateOrMonthPredateCutoff,
} from '../shared/historyWindow';
import {
  commitBatchInChunks,
  compareUsersByRoleAndVietnameseName,
  mapAssignmentDoc,
  mapAttendanceAdjustmentDoc,
  mapAuditLogDoc,
  mapChatBroadcastDoc,
  mapChatConversationDoc,
  mapChatMessageDoc,
  mapDayOffDoc,
  mapJobTitleDoc,
  mapJoinRequestDoc,
  mapKioskAttendanceDoc,
  mapKioskChecklistSubmissionDoc,
  mapKioskChecklistTemplateDoc,
  mapKioskFeedbackDoc,
  mapKioskShiftDoc,
  mapKioskShiftSwapDoc,
  mapLeaveTypeDoc,
  mapNotificationDoc,
  mapOfficialPayslipDoc,
  mapOpeningAttendanceDoc,
  mapOpeningDoc,
  mapOvertimeRequestDoc,
  mapPayrollEntryDoc,
  mapPayrollPeriodDoc,
  mapPayrollStandardDaysDoc,
  mapSalaryAdvanceDoc,
  mapShiftAvailabilityDoc,
  mapShiftCatalogDoc,
  mapStaffCodeConfigDoc,
  mapStaffPayrollRateDoc,
  mapStaffProfileDoc,
  mapStoreDoc,
  mapTakeawayKioskDoc,
  mapUserChatStateDoc,
  normalizeStaffScheduleEntries,
  purgeLegacyBrowserCaches,
  sortAssignmentsList,
  sortAttendanceAdjustmentsList,
  sortAuditLogsList,
  sortDayOffsList,
  sortJobTitlesList,
  sortKioskAttendancesList,
  sortKioskFeedbacksList,
  sortKioskShiftSwapsList,
  sortKioskShiftsList,
  sortLeaveTypesList,
  sortNotificationsList,
  sortOfficialPayslipsList,
  sortOpeningAttendancesList,
  sortOpeningsList,
  sortOvertimeRequestsList,
  sortPayrollEntriesList,
  sortPayrollPeriodsList,
  sortSalaryAdvancesList,
  sortShiftAvailabilitiesList,
  sortShiftCatalogsList,
  sortStoresList,
  sortTakeawayKiosksList,
  type RawPrivateInfo,
  type RawStaffProfile,
} from '../lib/firestoreSyncMappers';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  assertValidId,
  applySimulatedRoleToUserProfile,
  AVATAR_DATA_URL_MAX_LEN,
  BIO_MAX_LEN,
  boundTeamUids,
  broadcastScopeLabel,
  buildDirectConversationId,
  buildDirectPairKey,
  buildPayrollPeriodKey,
  buildShiftAvailabilityDocId,
  buildUnifiedWorkLocations,
  buildUserChatStateDocId,
  canAccessConfigTabRole,
  canAccessUsersTabRole,
  canActorClosePayrollPeriod,
  canActorCreateGroupChat,
  canActorEditStaffPayroll,
  canActorEditWorkspacesForRole,
  canActorInterveneAttendance,
  canActorManageRoleRank,
  canActorManageUnitScope,
  canActorReviewSalaryAdvanceStep,
  canActorSendChatBroadcast,
  canActorSuperviseTargetStaff,
  canActorViewChatBroadcast,
  canApproveGoogleLinkRole,
  canApproveSalaryAdvanceRole,
  canCreateStaffRole,
  canEditCatalogViewPermissionRole,
  canEditGoOpeningRole,
  canEditSchedulePermissionRole,
  canManageAttendanceRecordsRole,
  canManageCatalogRole,
  canManagePayrollConfigRole,
  canManagerManageStaff,
  canManagerReviewScopedRequest,
  canManagerReviewShiftSwap,
  canSelectMultipleStoresRole,
  canUserManageGroupAdmins,
  canUserSendInConversation,
  canUsersSwapInSameScope,
  CHAT_BODY_MAX_LEN,
  CHAT_BROADCAST_BODY_MAX_LEN,
  CHAT_BROADCAST_TITLE_MAX_LEN,
  CHAT_MAX_GROUP_MEMBERS,
  CHAT_TITLE_MAX_LEN,
  clampCoord,
  clampRadiusMeters,
  clampString,
  computeNextAvailableStaffCode,
  DEFAULT_OPENING_RADIUS_METERS,
  DEFAULT_STAFF_CODE_CONFIG,
  evaluateAttendanceVerification,
  evaluateChecklistCompletion,
  extractStoreIdFromUnitLocationId,
  generateQrToken,
  getCreatableRolesForActor,
  getOpeningSessionTimes,
  getRoleHierarchyRank,
  hasGlobalTakeawayAccessRole,
  inferAuditModuleFromAction,
  isChainOperatorRole,
  isDateInLockedPayrollPeriod,
  isDuplicateStaffCode,
  isFullAdminRole,
  isManagerOrAboveRole,
  isPayrollPeriodLockedForMonthAndStore,
  isSelfAttendanceRole,
  isUnitLocationId,
  isValidAvatarDataUrl,
  isValidBirthDateYMD,
  isValidChatImageDataUrl,
  isValidSelfiePhotoDataUrl,
  mergeScopedStoreAssignments,
  normalizeChatChannelMode,
  normalizePayrollPeriodStoreId,
  normalizeStaffCodeConfig,
  normalizeStaffCodeInput,
  normalizeStandardWorkDaysMap,
  normalizeStoreNameKey,
  normalizeUnitType,
  normalizeUserRole,
  overtimeScopeLabel,
  PHONE_MAX_LEN,
  payslipAckStatusLabel,
  resolveAllowedWorkspaces,
  resolveCanGoOpening,
  resolveCanScheduleOpenings,
  resolveCanViewCatalogs,
  resolveDayOffTeamUids,
  resolveDefaultWorkspace,
  resolveEffectiveAssignedKioskIds,
  resolveEffectiveChecklistItems,
  resolveEffectiveUserStoreIds,
  resolveSimulatedSessionCapabilities,
  resolveStoreIdForLocation,
  resolveUserAccessSyncPlan,
  sanitizeAdminRoleSimulationConfig,
  sanitizeAllowedWorkspaces,
  sanitizeChecklistItems,
  sanitizeHourlyRateVnd,
  sanitizeId,
  sanitizeKioskIds,
  sanitizeOvertimeMultiplier,
  sanitizePayrollShiftRates,
  sanitizeQrToken,
  sanitizeSafeHttpUrl,
  sanitizeShiftAvailabilitySlots,
  sanitizeShiftTemplates,
  sanitizeStaffCodeForDoc,
  sanitizeStoreIds,
  unitTypeLabel,
  VALID_ATTENDANCE_ADJUSTMENT_TARGETS,
  VALID_ATTENDANCE_ADJUSTMENT_TYPES,
  VALID_CHAT_BROADCAST_CATEGORIES,
  VALID_CHAT_BROADCAST_PRIORITIES,
  VALID_CHAT_BROADCAST_SCOPES,
  VALID_CHAT_SCOPE_TYPES,
  VALID_CHECKLIST_OUTCOME_STATUSES,
  VALID_CONFIRMATIONS,
  VALID_FEEDBACK_CATEGORIES,
  VALID_FEEDBACK_PRIORITIES,
  VALID_FEEDBACK_STATUSES,
  VALID_OPENING_STATUSES,
  VALID_OVERTIME_SCOPES,
  VALID_PAYROLL_ENTRY_KINDS,
  VALID_PAYROLL_RECURRENCES,
  VALID_ROLES,
  VALID_SESSIONS,
  VALID_SHIFT_SWAP_MODES,
  validateDateYMD,
  validatePayrollAmount,
  validateSalaryAdvanceAmount,
  validateTargetMonthYM,
  validateTimeHHmm,
  validateUsername,
} from '../lib/firestoreValidation';
import { fetchWithFreshIdTokenRetry } from '../lib/authHelpers';
import { getOrCreatePushDeviceId } from '../lib/pushDevice';
import type {
  AdminRoleSimulationConfig,
  AppModuleId,
  AppNotification,
  AppStateSnapshot,
  Assignment,
  AttendanceAdjustmentPayloadInput,
  AttendanceAdjustmentRequest,
  AttendanceAdjustmentRequestType,
  AttendanceAdjustmentTarget,
  AuditLogActionType,
  AuditLogChangeItem,
  AuditLogEntry,
  AuditLogModule,
  AuditLogTargetType,
  AuditLogTimeframePreset,
  BackupPayload,
  ChatBroadcast,
  ChatBroadcastCategory,
  ChatBroadcastPriority,
  ChatBroadcastScope,
  ChatConversation,
  ChatMessage,
  ChatScopeType,
  ConfirmationStatus,
  CreateChatBroadcastInput,
  CreateGroupConversationInput,
  JoinRequestItem,
  JobTitleItem,
  JobTitlePayloadInput,
  KioskAttendance,
  KioskAttendanceManualCreateInput,
  KioskAttendanceManualDeleteInput,
  KioskAttendanceManualUpdateInput,
  KioskChecklistItemOutcomeStatus,
  KioskChecklistSubmission,
  KioskChecklistSubmissionEntry,
  KioskChecklistSubmitInputEntry,
  KioskChecklistTemplate,
  KioskChecklistTemplateInput,
  KioskFeedback,
  KioskFeedbackCategory,
  KioskFeedbackPayloadInput,
  KioskFeedbackPriority,
  KioskFeedbackStatus,
  KioskShift,
  KioskShiftPayloadInput,
  KioskShiftSwapMode,
  KioskShiftSwapPayloadInput,
  KioskShiftSwapRequest,
  LeaveTypeItem,
  LeaveTypePayloadInput,
  LegacyUserRole,
  OfficialPayslip,
  OpeningAttendance,
  OpeningEvent,
  OpeningPayloadInput,
  OvertimeMultiplier,
  OvertimeRequest,
  OvertimeRequestPayloadInput,
  OvertimeScopeKind,
  PayrollAdjustmentEntry,
  PayrollAdjustmentEntryInput,
  PayrollEntryKind,
  PayrollEntryRecurrence,
  PayrollPeriod,
  PayrollShiftRateSlot,
  PayrollStandardDaysConfig,
  PayslipStaffAckStatus,
  RespondAssignmentOptions,
  SalaryAdvancePayloadInput,
  SalaryAdvanceRequest,
  SalaryAdvanceStatus,
  SendChatMessageInput,
  SendUpcoming24hRemindersResult,
  SessionCapabilities,
  ShiftAvailabilityDoc,
  ShiftAvailabilityPayloadInput,
  ShiftCatalogItem,
  ShiftCatalogPayloadInput,
  StaffCodeConfig,
  StaffDayOff,
  StaffDayOffPayloadInput,
  StaffDayOffUpdateInput,
  StaffPayrollRateConfig,
  TakeawayKiosk,
  TakeawayKioskPayloadInput,
  TakeawayStore,
  TakeawayStorePayloadInput,
  UnitType,
  UserChatState,
  UserProfile,
  UserRole,
  WeeklyCloneShiftsInput,
  WeeklyCloneShiftsResult,
  WorkSession,
} from '../shared/types';
import {
  getConversationDisplayTitle,
  sortChatBroadcastsList,
  sortChatConversationsList,
  sortChatMessagesList,
} from '../utils/chatUtils';
import {
  buildOfficialPayslipSnapshots,
  computePayrollClosingPreview,
} from '../utils/payrollUtils';
import {
  buildReminderSchedulePayload,
  collectUpcoming24hPendingReminders,
  confirmationLabel,
  enumerateDates,
  formatDateRunsSummary,
  formatDisplayDate,
  formatOpeningNotesNotificationSnippet,
  formatTime24h,
  formatUpcomingShiftsBrief,
  getOpeningEffectiveDates,
  hasEffectiveAssignmentResponseChange,
  isUserPendingOpeningNoteConfirmation,
  planDayOffSingleUpdate,
  planDayOffUpsert,
  resolveAssignmentsToRespond,
  resolveOpeningUpdatePlan,
  roleLabel,
  scopeSnapshotForRole,
  sessionLabel,
} from '../utils/scheduleUtils';
import {
  buildLocalDateTimestamp,
  computeAttendanceExtraMinutes,
  evaluateCheckInTiming,
  evaluateCheckOutTiming,
  evaluateGpsRadius,
  evaluateSwapExecutionFeasibility,
  formatCurrencyVND,
  isKioskShiftEligibleForSwap,
  planWeeklyKioskShiftClone,
} from '../utils/takeawayUtils';
import {
  computeFeedbackChanges,
  computeKioskChanges,
  computeOpeningChanges,
  computeUnitChanges,
  computeUserChanges,
  createAuditChange,
} from '../utils/auditUtils';
import type { NotificationPopupItem } from '../components/NotificationPopupModal';
import {
  getDeviceNotificationPrefs,
  getVibrationPattern,
  resolveNotificationTone,
  triggerDeviceNotificationAlert,
} from '../utils/notificationSound';

class ConcurrentReviewError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConcurrentReviewError';
  }
}

const REMINDER_SIG_STORAGE_PREFIX = 'hcn_reminder_cloud_sig_v1_';
const ROLE_SIM_STORAGE_PREFIX = 'hcn_admin_role_sim_v1_';

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = globalThis.setTimeout(() => {
      reject(new Error(`Hết thời gian chờ (${label}).`));
    }, timeoutMs);
    promise.then(
      (value) => {
        globalThis.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        globalThis.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function summarizeAssignmentsForAudit(
  list: Array<{ userId: string; workDate: string; session: WorkSession }>,
  staffLookup: Map<string, { internalName: string }>
): string {
  if (!list.length) return '(trống)';
  const byUser = new Map<string, Map<string, WorkSession[]>>();
  for (const item of list) {
    let dateMap = byUser.get(item.userId);
    if (!dateMap) {
      dateMap = new Map<string, WorkSession[]>();
      byUser.set(item.userId, dateMap);
    }
    const sessions = dateMap.get(item.workDate) || [];
    sessions.push(item.session);
    dateMap.set(item.workDate, sessions);
  }
  return Array.from(byUser.entries())
    .sort((a, b) => {
      const nameA = staffLookup.get(a[0])?.internalName || a[0];
      const nameB = staffLookup.get(b[0])?.internalName || b[0];
      return nameA.localeCompare(nameB, 'vi');
    })
    .map(([userId, dateMap]) => {
      const name = staffLookup.get(userId)?.internalName || userId;
      const dayEntries = Array.from(dateMap.entries())
        .sort((x, y) => x[0].localeCompare(y[0]))
        .map(([d, sess]) => {
          const uniqueSess = Array.from(new Set(sess)).sort();
          return uniqueSess.length === 1 && uniqueSess[0] === 'full_day'
            ? formatDisplayDate(d)
            : `${formatDisplayDate(d)} [${uniqueSess.map(sessionLabel).join('+')}]`;
        });
      return `${name}: ${dayEntries.join(', ')}`;
    })
    .join('; ');
}

async function commitInChunks(operations: Array<(batch: WriteBatch) => void>): Promise<void> {
  return commitBatchInChunks(() => writeBatch(db), operations);
}

export interface ToastAlert {
  id: string;
  title: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  openingId?: string | null;
  requiresConfirmation?: boolean;
}

export type AuthGateState =
  | 'signed-out'
  | 'ready'
  | 'needs-link'
  | 'inactive'
  | 'unverified-email';

const DEFAULT_CAPABILITIES: SessionCapabilities = {
  isActive: false,
  role: 'staff',
  allowedWorkspaces: ['opening'],
  defaultWorkspace: 'opening',
  canAccessConfigTab: false,
  canViewCatalogs: false,
  canManageCatalogs: false,
  canManageSchedule: false,
  canScheduleOpenings: false,
  canManageTakeawayChain: false,
  canManageAssignedKiosks: false,
  assignedStoreIds: [],
  assignedKioskIds: [],
  canManageUsers: false,
  canCreateStaff: false,
  canApproveGoogleLink: false,
  canEditGoOpening: false,
  isBootstrapSession: false,
  staffId: null,
};

export function useRealtimeSync() {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authGateState, setAuthGateState] = useState<AuthGateState>('signed-out');
  const [myStaffId, setMyStaffId] = useState<string | null>(null);
  const [realSessionCapabilities, setRealSessionCapabilities] =
    useState<SessionCapabilities>(DEFAULT_CAPABILITIES);
  const [roleSimulationState, setRoleSimulationState] =
    useState<AdminRoleSimulationConfig | null>(null);
  const isRealAdmin = Boolean(
    realSessionCapabilities.isActive && realSessionCapabilities.role === 'admin'
  );
  const [isFullHistoryLoaded, setIsFullHistoryLoaded] = useState(false);
  const historyCutoffYMD = useMemo(
    () => computeHistoryWindowCutoffYMD(DEFAULT_HISTORY_WINDOW_DAYS),
    []
  );
  const historyCutoffMonth = useMemo(
    () => computeHistoryWindowCutoffMonth(DEFAULT_HISTORY_WINDOW_DAYS),
    []
  );
  const loadFullHistory = useCallback(() => {
    setIsFullHistoryLoaded(true);
  }, []);
  const ensureHistoryForDate = useCallback(
    (ymdOrMonth: string) => {
      if (isFullHistoryLoaded) return;
      if (doesDateOrMonthPredateCutoff(ymdOrMonth, historyCutoffYMD)) {
        setIsFullHistoryLoaded(true);
      }
    },
    [isFullHistoryLoaded, historyCutoffYMD]
  );
  const roleSimulation = isRealAdmin ? roleSimulationState : null;
  const sessionCapabilities = useMemo(
    () => resolveSimulatedSessionCapabilities(realSessionCapabilities, roleSimulation),
    [realSessionCapabilities, roleSimulation]
  );
  const isRoleSimulationActive = Boolean(isRealAdmin && roleSimulation !== null);

  useEffect(() => {
    if (!firebaseUser?.uid || !isRealAdmin) {
      setRoleSimulationState(null);
      return;
    }
    try {
      const raw = window.sessionStorage.getItem(`${ROLE_SIM_STORAGE_PREFIX}${firebaseUser.uid}`);
      if (!raw) {
        setRoleSimulationState(null);
        return;
      }
      const parsed = sanitizeAdminRoleSimulationConfig(JSON.parse(raw));
      setRoleSimulationState(parsed);
    } catch {
      setRoleSimulationState(null);
    }
  }, [firebaseUser?.uid, isRealAdmin]);

  const setRoleSimulation = useCallback(
    (config: AdminRoleSimulationConfig | null) => {
      if (!realSessionCapabilities.isActive || realSessionCapabilities.role !== 'admin') {
        setRoleSimulationState(null);
        return;
      }
      const sanitized = config ? sanitizeAdminRoleSimulationConfig(config) : null;
      setRoleSimulationState(sanitized);
      if (firebaseUser?.uid) {
        try {
          const storageKey = `${ROLE_SIM_STORAGE_PREFIX}${firebaseUser.uid}`;
          if (sanitized) {
            window.sessionStorage.setItem(storageKey, JSON.stringify(sanitized));
          } else {
            window.sessionStorage.removeItem(storageKey);
          }
        } catch {
          // Ignore storage quota errors
        }
      }
    },
    [realSessionCapabilities.isActive, realSessionCapabilities.role, firebaseUser?.uid]
  );

  const resetRoleSimulation = useCallback(() => {
    setRoleSimulation(null);
  }, [setRoleSimulation]);

  const [adminDirectoryActive, setAdminDirectoryActive] = useState<boolean>(false);
  const [activeSyncScopes, setActiveSyncScopesState] =
    useState<ActiveSyncScopes>(DEFAULT_SYNC_SCOPES);
  const setActiveSyncScopes = useCallback((next: Partial<ActiveSyncScopes>) => {
    setActiveSyncScopesState((prev) => {
      const merged: ActiveSyncScopes = { ...prev, ...next };
      if (
        merged.payroll === prev.payroll &&
        merged.salaryAdvance === prev.salaryAdvance &&
        merged.feedback === prev.feedback &&
        merged.checklistSubs === prev.checklistSubs &&
        merged.shiftSwaps === prev.shiftSwaps &&
        merged.officialPayslips === prev.officialPayslips &&
        merged.auditLogs === prev.auditLogs
      ) {
        return prev;
      }
      return merged;
    });
  }, []);
  const [joinRequestStatus, setJoinRequestStatus] = useState<'none' | 'pending'>('none');

  const [staffProfilesRaw, setStaffProfilesRaw] = useState<RawStaffProfile[]>([]);
  const [staffPrivateMap, setStaffPrivateMap] = useState<Record<string, RawPrivateInfo>>({});
  const [selfPrivateInfo, setSelfPrivateInfo] = useState<RawPrivateInfo | null>(null);
  const [openings, setOpenings] = useState<OpeningEvent[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const assignmentsRef = useRef<Assignment[]>([]);
  assignmentsRef.current = assignments;
  const [openingsLoaded, setOpeningsLoaded] = useState<boolean>(false);
  const [assignmentsLoaded, setAssignmentsLoaded] = useState<boolean>(false);
  const [liveNotifications, setLiveNotifications] = useState<AppNotification[]>([]);
  const [olderNotifications, setOlderNotifications] = useState<AppNotification[]>([]);
  const [notificationsHasMore, setNotificationsHasMore] = useState<boolean>(false);
  const [notificationsLoadingMore, setNotificationsLoadingMore] = useState<boolean>(false);
  const lastNotifDocRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const notifsIndexedRef = useRef<boolean>(true);
  const notifications = useMemo(() => {
    if (olderNotifications.length === 0) return liveNotifications;
    const byId = new Map<string, AppNotification>();
    for (const item of olderNotifications) byId.set(item.id, item);
    for (const item of liveNotifications) byId.set(item.id, item);
    return sortNotificationsList(Array.from(byId.values()));
  }, [liveNotifications, olderNotifications]);
  const setNotifications = useCallback(
    (updater: AppNotification[] | ((prev: AppNotification[]) => AppNotification[])) => {
      if (typeof updater === 'function') {
        setLiveNotifications((prev) => updater(prev));
        setOlderNotifications((prev) => (prev.length > 0 ? updater(prev) : prev));
      } else {
        setLiveNotifications(updater);
        if (updater.length === 0) {
          setOlderNotifications([]);
          lastNotifDocRef.current = null;
          setNotificationsHasMore(false);
        }
      }
    },
    []
  );
  const notificationsRef = useRef<AppNotification[]>([]);
  notificationsRef.current = notifications;
  const respondInFlightKeysRef = useRef<Set<string>>(new Set());
  const [dayOffs, setDayOffs] = useState<StaffDayOff[]>([]);
  const [joinRequests, setJoinRequests] = useState<JoinRequestItem[]>([]);
  const [serverAuditLogs, setServerAuditLogs] = useState<AuditLogEntry[]>([]);
  const [legacyAuditLogs, setLegacyAuditLogs] = useState<AuditLogEntry[]>([]);
  const [olderFirestoreAuditLogs, setOlderFirestoreAuditLogs] = useState<AuditLogEntry[]>([]);
  const lastAuditDocRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [auditTimeframe, setAuditTimeframe] = useState<AuditLogTimeframePreset>('90d');
  const [serverAuditHasMore, setServerAuditHasMore] = useState<boolean>(false);
  const [firestoreAuditHasMore, setFirestoreAuditHasMore] = useState<boolean>(false);
  const [auditLoadingMore, setAuditLoadingMore] = useState<boolean>(false);
  const auditLogs = useMemo(() => {
    const byId = new Map<string, AuditLogEntry>();
    for (const item of [...olderFirestoreAuditLogs, ...legacyAuditLogs, ...serverAuditLogs]) {
      const existing = byId.get(item.id);
      if (!existing || (!existing.createdAt && item.createdAt)) {
        byId.set(item.id, item);
      }
    }
    return sortAuditLogsList(Array.from(byId.values()));
  }, [serverAuditLogs, legacyAuditLogs, olderFirestoreAuditLogs]);

  const [stores, setStores] = useState<TakeawayStore[]>([]);
  const [storesLoaded, setStoresLoaded] = useState<boolean>(false);
  const [takeawayKiosks, setTakeawayKiosks] = useState<TakeawayKiosk[]>([]);
  const [shiftCatalogs, setShiftCatalogs] = useState<ShiftCatalogItem[]>([]);
  const [jobTitles, setJobTitles] = useState<JobTitleItem[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<LeaveTypeItem[]>([]);
  const [kioskShifts, setKioskShifts] = useState<KioskShift[]>([]);
  const [kioskAttendances, setKioskAttendances] = useState<KioskAttendance[]>([]);
  const [openingAttendances, setOpeningAttendances] = useState<OpeningAttendance[]>([]);
  const [kioskFeedbacks, setKioskFeedbacks] = useState<KioskFeedback[]>([]);
  const [staffCodeConfig, setStaffCodeConfig] = useState<StaffCodeConfig>(() => ({
    ...DEFAULT_STAFF_CODE_CONFIG,
  }));
  const [attendanceAdjustmentRequests, setAttendanceAdjustmentRequests] = useState<
    AttendanceAdjustmentRequest[]
  >([]);
  const [overtimeRequests, setOvertimeRequests] = useState<OvertimeRequest[]>([]);
  const [shiftAvailabilities, setShiftAvailabilities] = useState<ShiftAvailabilityDoc[]>([]);
  const [salaryAdvanceRequests, setSalaryAdvanceRequests] = useState<SalaryAdvanceRequest[]>([]);
  const [payrollStandardDays, setPayrollStandardDays] = useState<PayrollStandardDaysConfig[]>([]);
  const [staffPayrollRates, setStaffPayrollRates] = useState<StaffPayrollRateConfig[]>([]);
  const [payrollEntries, setPayrollEntries] = useState<PayrollAdjustmentEntry[]>([]);
  const [kioskShiftSwaps, setKioskShiftSwaps] = useState<KioskShiftSwapRequest[]>([]);
  const [kioskChecklistTemplates, setKioskChecklistTemplates] = useState<KioskChecklistTemplate[]>([]);
  const [kioskChecklistSubmissions, setKioskChecklistSubmissions] = useState<KioskChecklistSubmission[]>([]);
  const [payrollPeriods, setPayrollPeriods] = useState<PayrollPeriod[]>([]);
  const [officialPayslips, setOfficialPayslips] = useState<OfficialPayslip[]>([]);
  const [chatConversations, setChatConversations] = useState<ChatConversation[]>([]);
  const [liveChatMessages, setLiveChatMessages] = useState<ChatMessage[]>([]);
  const [olderChatMessages, setOlderChatMessages] = useState<ChatMessage[]>([]);
  const [chatMessagesHasMore, setChatMessagesHasMore] = useState<boolean>(false);
  const [chatMessagesLoadingMore, setChatMessagesLoadingMore] = useState<boolean>(false);
  const lastChatMsgDocRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const chatMsgsIndexedRef = useRef<boolean>(true);
  const chatMessages = useMemo(() => {
    if (olderChatMessages.length === 0) return liveChatMessages;
    const byId = new Map<string, ChatMessage>();
    for (const item of olderChatMessages) byId.set(item.id, item);
    for (const item of liveChatMessages) byId.set(item.id, item);
    return sortChatMessagesList(Array.from(byId.values()));
  }, [liveChatMessages, olderChatMessages]);
  const setChatMessages = useCallback((next: ChatMessage[]) => {
    setLiveChatMessages(next);
    if (next.length === 0) {
      setOlderChatMessages([]);
      lastChatMsgDocRef.current = null;
      setChatMessagesHasMore(false);
    }
  }, []);
  const [chatBroadcasts, setChatBroadcasts] = useState<ChatBroadcast[]>([]);
  const [userChatStates, setUserChatStates] = useState<UserChatState[]>([]);
  const [activeChatConversationId, setActiveChatConversationId] = useState<string | null>(null);

  const chatConversationsRef = useRef<ChatConversation[]>([]);
  chatConversationsRef.current = chatConversations;
  const chatBroadcastsRef = useRef<ChatBroadcast[]>([]);
  chatBroadcastsRef.current = chatBroadcasts;
  const userChatStatesRef = useRef<UserChatState[]>([]);
  userChatStatesRef.current = userChatStates;
  const activeChatConversationIdRef = useRef<string | null>(null);
  activeChatConversationIdRef.current = activeChatConversationId;

  const unifiedWorkLocations = useMemo(
    () => buildUnifiedWorkLocations(stores, takeawayKiosks),
    [stores, takeawayKiosks]
  );
  const storeNameMap = useMemo(
    () => new Map(stores.map((s) => [s.id, s.code ? `${s.code} · ${s.name}` : s.name])),
    [stores]
  );
  const kioskNameMap = useMemo(
    () => new Map(unifiedWorkLocations.map((k) => [k.id, k.code ? `${k.code} · ${k.name}` : k.name])),
    [unifiedWorkLocations]
  );

  const [isBooting, setIsBooting] = useState<boolean>(true);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastAlert[]>([]);
  const [popupQueue, setPopupQueue] = useState<NotificationPopupItem[]>([]);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  const initialNotifLoadedRef = useRef(false);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const initialChatConvLoadedRef = useRef(false);
  const lastConvMsgSigRef = useRef<Map<string, string>>(new Map());
  const initialBroadcastLoadedRef = useRef(false);
  const seenBroadcastIdsRef = useRef<Set<string>>(new Set());
  const claimingInviteRef = useRef<string | null>(null);
  const lastSyncWarnAtRef = useRef<Map<string, number>>(new Map());

  const pushToast = useCallback((toast: Omit<ToastAlert, 'id'>) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 7000);
  }, []);

  const reportNonFatalSyncError = useCallback(
    (err: unknown, opType: OperationType, path: string, label: string) => {
      try {
        handleFirestoreError(err, opType, path);
      } catch {
        // Structured JSON diagnostic logged cleanly by handleFirestoreError
      }
      const now = Date.now();
      const prevAt = lastSyncWarnAtRef.current.get(path) || 0;
      if (now - prevAt < 30_000) return;
      lastSyncWarnAtRef.current.set(path, now);
      pushToast({
        title: 'Đồng bộ một phần bị hạn chế',
        message: `Không thể tải ${label}. Các chức năng khác vẫn hoạt động bình thường.`,
        tone: 'warning',
      });
    },
    [pushToast]
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const enqueuePopup = useCallback((item: NotificationPopupItem, forceShow = false) => {
    if (!forceShow && !getDeviceNotificationPrefs().popupEnabled) return;
    setPopupQueue((prev) => {
      if (prev.some((existing) => existing.id === item.id)) {
        return prev;
      }
      return [...prev, item].slice(0, 8);
    });
  }, []);

  const enqueueTestPopup = useCallback(
    (override?: Partial<NotificationPopupItem>) => {
      const id = `test_${Date.now()}`;
      enqueuePopup(
        {
          id,
          notificationId: null,
          type: 'assigned',
          title: override?.title || 'HCN Staff — Nghe thử chuông & Pop-up',
          message:
            override?.message ||
            'Pop-up nổi, âm thanh chuông báo và rung trên thiết bị đang hoạt động bình thường.',
          openingId: override?.openingId ?? null,
          requiresConfirmation: override?.requiresConfirmation ?? false,
          createdAt: new Date().toISOString(),
          isTest: true,
        },
        true
      );
    },
    [enqueuePopup]
  );

  const dismissTopPopup = useCallback(() => {
    setPopupQueue((prev) => prev.slice(1));
  }, []);

  const clearPopupQueue = useCallback(() => {
    setPopupQueue([]);
  }, []);

  const publicUsers: UserProfile[] = useMemo(() => {
    const canViewRoles =
      sessionCapabilities.canManageSchedule ||
      sessionCapabilities.canManageAssignedKiosks ||
      canManageAttendanceRecordsRole(sessionCapabilities.role) ||
      canManagePayrollConfigRole(sessionCapabilities.role);
    const canViewStoreScopes =
      canViewRoles || sessionCapabilities.canCreateStaff;
    return staffProfilesRaw
      .map((p) => {
        const allowedWorkspaces = resolveAllowedWorkspaces(p.allowedWorkspaces);
        const defaultWorkspace = resolveDefaultWorkspace(p.defaultWorkspace, allowedWorkspaces);
        return {
          id: p.id,
          ...(p.staffCode ? { staffCode: p.staffCode } : {}),
          internalName: p.internalName,
          username: p.username,
          role: canViewRoles
            ? p.role
            : p.id === myStaffId
            ? sessionCapabilities.role
            : ('staff' as UserRole),
          canScheduleOpenings: sessionCapabilities.canManageSchedule ? p.canScheduleOpenings : false,
          canGoOpening: p.canGoOpening !== false,
          allowedWorkspaces:
            sessionCapabilities.canManageUsers || p.id === myStaffId
              ? allowedWorkspaces
              : (['opening'] as AppModuleId[]),
          defaultWorkspace:
            sessionCapabilities.canManageUsers || p.id === myStaffId ? defaultWorkspace : 'opening',
          assignedStoreIds:
            canViewStoreScopes || p.id === myStaffId ? p.assignedStoreIds : [],
          assignedKioskIds:
            canViewStoreScopes || p.id === myStaffId ? p.assignedKioskIds : [],
          ...(canViewStoreScopes || p.id === myStaffId
            ? {
                directManagerId: p.directManagerId || '',
                directManagerUid: p.directManagerUid || '',
              }
            : {}),
          phone: '',
          storeId: p.storeId || '',
          department: p.department,
          ...(p.jobTitleId ? { jobTitleId: p.jobTitleId } : {}),
          ...(p.jobTitleName ? { jobTitleName: p.jobTitleName } : {}),
          ...(p.bio ? { bio: p.bio } : {}),
          ...(p.avatarDataUrl ? { avatarDataUrl: p.avatarDataUrl } : {}),
          isActive: p.isActive,
          createdByUid: p.createdByUid || '',
          createdAt: p.createdAt,
        };
      })
      .sort(compareUsersByRoleAndVietnameseName);
  }, [
    staffProfilesRaw,
    sessionCapabilities.canManageSchedule,
    sessionCapabilities.canManageAssignedKiosks,
    sessionCapabilities.canCreateStaff,
    sessionCapabilities.canManageUsers,
    sessionCapabilities.role,
    myStaffId,
  ]);

  const chatUsers: UserProfile[] = useMemo(() => {
    return staffProfilesRaw
      .map((p) => {
        const allowedWorkspaces = resolveAllowedWorkspaces(p.allowedWorkspaces);
        const defaultWorkspace = resolveDefaultWorkspace(p.defaultWorkspace, allowedWorkspaces);
        return {
          id: p.id,
          ...(p.staffCode ? { staffCode: p.staffCode } : {}),
          internalName: p.internalName,
          username: p.username,
          role: p.role,
          canScheduleOpenings: p.canScheduleOpenings,
          canGoOpening: p.canGoOpening !== false,
          allowedWorkspaces,
          defaultWorkspace,
          assignedStoreIds: p.assignedStoreIds,
          assignedKioskIds: p.assignedKioskIds,
          directManagerId: p.directManagerId || '',
          directManagerUid: p.directManagerUid || '',
          phone: '',
          storeId: p.storeId || '',
          department: p.department,
          ...(p.jobTitleId ? { jobTitleId: p.jobTitleId } : {}),
          ...(p.jobTitleName ? { jobTitleName: p.jobTitleName } : {}),
          ...(p.bio ? { bio: p.bio } : {}),
          ...(p.avatarDataUrl ? { avatarDataUrl: p.avatarDataUrl } : {}),
          isActive: p.isActive,
          createdByUid: p.createdByUid || '',
          linkedUid: p.linkedUid || '',
          createdAt: p.createdAt,
        };
      })
      .sort(compareUsersByRoleAndVietnameseName);
  }, [staffProfilesRaw]);

  const adminUsers: UserProfile[] = useMemo(() => {
    const canOpenTab =
      sessionCapabilities.canCreateStaff || canAccessUsersTabRole(sessionCapabilities.role);
    if (!canOpenTab || !adminDirectoryActive) {
      return [];
    }
    const canViewPrivate = isFullAdminRole(sessionCapabilities.role);
    return staffProfilesRaw
      .map((p) => {
        const priv = canViewPrivate ? staffPrivateMap[p.id] : undefined;
        const allowedWorkspaces = resolveAllowedWorkspaces(p.allowedWorkspaces);
        const defaultWorkspace = resolveDefaultWorkspace(p.defaultWorkspace, allowedWorkspaces);
        return {
          id: p.id,
          ...(p.staffCode ? { staffCode: p.staffCode } : {}),
          internalName: p.internalName,
          username: p.username,
          role: p.role,
          canScheduleOpenings: p.canScheduleOpenings,
          canGoOpening: p.canGoOpening !== false,
          canViewCatalogs: p.canViewCatalogs,
          allowedWorkspaces,
          defaultWorkspace,
          assignedStoreIds: p.assignedStoreIds,
          assignedKioskIds: p.assignedKioskIds,
          directManagerId: p.directManagerId || '',
          directManagerUid: p.directManagerUid || '',
          phone: canViewPrivate ? priv?.phone || '' : '',
          ...(canViewPrivate && priv?.birthDate ? { birthDate: priv.birthDate } : {}),
          storeId: p.storeId || '',
          department: p.department,
          ...(p.jobTitleId ? { jobTitleId: p.jobTitleId } : {}),
          ...(p.jobTitleName ? { jobTitleName: p.jobTitleName } : {}),
          ...(p.bio ? { bio: p.bio } : {}),
          ...(p.avatarDataUrl ? { avatarDataUrl: p.avatarDataUrl } : {}),
          isActive: p.isActive,
          createdByUid: p.createdByUid || '',
          createdAt: p.createdAt,
          linkedUid: p.linkedUid || '',
          linkedEmail: canViewPrivate ? priv?.email || '' : '',
        };
      })
      .sort(compareUsersByRoleAndVietnameseName);
  }, [
    sessionCapabilities.canCreateStaff,
    sessionCapabilities.role,
    adminDirectoryActive,
    staffProfilesRaw,
    staffPrivateMap,
  ]);

  const currentUser: UserProfile | null = useMemo(() => {
    if (!firebaseUser || authGateState !== 'ready' || !myStaffId) return null;
    const matchedRaw =
      staffProfilesRaw.find((p) => p.id === myStaffId) ||
      staffProfilesRaw.find((p) => p.linkedUid === firebaseUser.uid);
    const activeAllowed = resolveAllowedWorkspaces(sessionCapabilities.allowedWorkspaces);
    const activeDefault = resolveDefaultWorkspace(sessionCapabilities.defaultWorkspace, activeAllowed);
    const resolvedSelfPrivate =
      selfPrivateInfo && (!matchedRaw || selfPrivateInfo.staffId === matchedRaw.id)
        ? selfPrivateInfo
        : matchedRaw
        ? staffPrivateMap[matchedRaw.id]
        : undefined;
    if (matchedRaw) {
      return applySimulatedRoleToUserProfile(
        {
          id: matchedRaw.id,
          ...(matchedRaw.staffCode ? { staffCode: matchedRaw.staffCode } : {}),
          internalName: matchedRaw.internalName,
          username: matchedRaw.username,
          role: matchedRaw.role,
          canScheduleOpenings: matchedRaw.canScheduleOpenings,
          canGoOpening: matchedRaw.canGoOpening !== false,
          canViewCatalogs: matchedRaw.canViewCatalogs,
          allowedWorkspaces: activeAllowed,
          defaultWorkspace: activeDefault,
          assignedStoreIds: matchedRaw.assignedStoreIds,
          assignedKioskIds: matchedRaw.assignedKioskIds,
          directManagerId: matchedRaw.directManagerId || '',
          directManagerUid: matchedRaw.directManagerUid || '',
          phone: resolvedSelfPrivate?.phone || '',
          ...(resolvedSelfPrivate?.birthDate ? { birthDate: resolvedSelfPrivate.birthDate } : {}),
          storeId: matchedRaw.storeId || '',
          department: matchedRaw.department,
          ...(matchedRaw.jobTitleId ? { jobTitleId: matchedRaw.jobTitleId } : {}),
          ...(matchedRaw.jobTitleName ? { jobTitleName: matchedRaw.jobTitleName } : {}),
          ...(matchedRaw.bio ? { bio: matchedRaw.bio } : {}),
          ...(matchedRaw.avatarDataUrl ? { avatarDataUrl: matchedRaw.avatarDataUrl } : {}),
          isActive: matchedRaw.isActive,
          createdByUid: matchedRaw.createdByUid || '',
          linkedUid: matchedRaw.linkedUid || firebaseUser.uid,
          linkedEmail: resolvedSelfPrivate?.email || firebaseUser.email || '',
          createdAt: matchedRaw.createdAt,
        },
        sessionCapabilities,
        isRoleSimulationActive
      );
    }
    if (sessionCapabilities.isBootstrapSession || isRealAdmin) {
      return applySimulatedRoleToUserProfile(
        {
          id: myStaffId,
          internalName: firebaseUser.displayName || 'Quản trị Hệ thống',
          username: 'admin',
          role: 'admin',
          canScheduleOpenings: true,
          canGoOpening: true,
          allowedWorkspaces: activeAllowed,
          defaultWorkspace: activeDefault,
          assignedStoreIds: [],
          assignedKioskIds: [],
          phone: selfPrivateInfo?.phone || '',
          ...(selfPrivateInfo?.birthDate ? { birthDate: selfPrivateInfo.birthDate } : {}),
          storeId: '',
          department: 'Ban Điều hành',
          isActive: true,
          linkedUid: firebaseUser.uid,
          linkedEmail: selfPrivateInfo?.email || firebaseUser.email || '',
          createdAt: new Date().toISOString(),
        },
        sessionCapabilities,
        isRoleSimulationActive
      );
    }
    return null;
  }, [
    firebaseUser,
    authGateState,
    myStaffId,
    staffProfilesRaw,
    selfPrivateInfo,
    staffPrivateMap,
    isRealAdmin,
    isRoleSimulationActive,
    sessionCapabilities,
  ]);

  const snapshot: AppStateSnapshot = useMemo(() => {
    const rawSnapshot: AppStateSnapshot = {
      users: publicUsers,
      openings,
      assignments,
      notifications,
      dayOffs,
    };
    return scopeSnapshotForRole({
      snapshot: rawSnapshot,
      canManageSchedule: sessionCapabilities.canManageSchedule,
      currentUserId: currentUser?.id || null,
    });
  }, [
    publicUsers,
    openings,
    assignments,
    notifications,
    dayOffs,
    sessionCapabilities.canManageSchedule,
    currentUser?.id,
  ]);

  useEffect(() => {
    purgeLegacyBrowserCaches();
  }, []);

  const apiFetch = useCallback(
    async <T = unknown>(url: string, options: RequestInit = {}): Promise<T> => {
      const res = await fetchWithFreshIdTokenRetry(
        url,
        options,
        async (forceRefresh) => auth.currentUser?.getIdToken(Boolean(forceRefresh)) ?? null
      );
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        throw new Error('Tính năng API máy chủ chưa khả dụng trên phiên bản web tĩnh.');
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Đã xảy ra lỗi kết nối máy chủ.');
      }
      return data as T;
    },
    []
  );

  const dispatchPushRequestWithRetry = useCallback(
    (url: string, bodyPayload: Record<string, unknown>) => {
      const requestInit: RequestInit = {
        method: 'POST',
        keepalive: true,
        body: JSON.stringify(bodyPayload),
      };
      void apiFetch(url, requestInit).catch(() => {
        window.setTimeout(() => {
          void apiFetch(url, requestInit).catch(() => {});
        }, 800);
      });
    },
    [apiFetch]
  );

  const dispatchPush = useCallback(
    (
      recipientStaffIds: string[],
      title: string,
      body: string,
      openingId?: string,
      requiresConfirmation?: boolean,
      kioskId?: string
    ) => {
      const uniqueIds = Array.from(new Set(recipientStaffIds.filter(Boolean)));
      if (uniqueIds.length === 0) return;
      void apiFetch('/api/push/dispatch', {
        method: 'POST',
        body: JSON.stringify({
          recipientStaffIds: uniqueIds,
          senderDeviceId: getOrCreatePushDeviceId(),
          title,
          body,
          openingId: openingId || '',
          kioskId: kioskId || '',
          requiresConfirmation: Boolean(requiresConfirmation),
        }),
      }).catch(() => {});
    },
    [apiFetch]
  );

  // Collect all active linked Firebase UIDs so team members can securely query shared team collections
  const activeTeamUids = useMemo(() => {
    const uids = staffProfilesRaw
      .filter((u) => u.isActive && u.linkedUid)
      .map((u) => u.linkedUid);
    if (firebaseUser?.uid) uids.push(firebaseUser.uid);
    return boundTeamUids(uids);
  }, [staffProfilesRaw, firebaseUser?.uid]);

  const runInitialLegacyMigration = useCallback(async (user: FirebaseUser): Promise<string> => {
    const uid = user.uid;
    const email = (user.email || '').toLowerCase();

    // Ensure admins/{uid} grant exists first so admin security rules pass
    try {
      const adminDoc = await withTimeout(getDoc(doc(db, 'admins', uid)), 10000, 'admins');
      if (!adminDoc.exists()) {
        await withTimeout(
          setDoc(doc(db, 'admins', uid), {
            uid,
            createdBy: uid,
            createdAt: serverTimestamp(),
          }),
          10000,
          'admins/set'
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
    }

    // Check if Firestore already has staffProfiles (e.g., from previous deployments)
    let linkedAdminSnap;
    let existingProfilesSnap;
    try {
      [linkedAdminSnap, existingProfilesSnap] = await withTimeout(
        Promise.all([
          getDocs(query(collection(db, 'staffProfiles'), where('linkedUid', '==', uid), limit(5))),
          getDocs(query(collection(db, 'staffProfiles'), limit(50))),
        ]),
        10000,
        'staffProfiles'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'staffProfiles');
    }

    if (!linkedAdminSnap.empty || !existingProfilesSnap.empty) {
      const matched =
        linkedAdminSnap.docs[0] ||
        existingProfilesSnap.docs.find((d) => d.data().linkedUid === uid) ||
        existingProfilesSnap.docs.find((d) => d.data().role === 'admin') ||
        existingProfilesSnap.docs[0];
      const staffId = matched.id;
      const matchedData = matched.data();
      const matchedAllowedWorkspaces = resolveAllowedWorkspaces(matchedData.allowedWorkspaces);
      const matchedDefaultWorkspace = resolveDefaultWorkspace(
        matchedData.defaultWorkspace,
        matchedAllowedWorkspaces
      );

      const memberDoc = await getDoc(doc(db, 'members', uid));
      if (!memberDoc.exists()) {
        await setDoc(doc(db, 'members', uid), {
          uid,
          staffId,
          role: 'admin',
          allowedWorkspaces: matchedAllowedWorkspaces,
          defaultWorkspace: matchedDefaultWorkspace,
          isActive: true,
          inviteId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (matchedData.linkedUid !== uid) {
        await updateDoc(doc(db, 'staffProfiles', staffId), {
          linkedUid: uid,
          teamUids: boundTeamUids([...(matchedData.teamUids || []), uid]),
          updatedAt: serverTimestamp(),
        });
        await setDoc(
          doc(db, 'staffPrivate', staffId),
          {
            staffId,
            phone: '',
            email,
            linkedUid: uid,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      return staffId;
    }

    // Firestore is empty -> bootstrap primary admin account record cleanly
    const adminStaffId = 'usr_admin_1';
    const primaryAllowed = resolveAllowedWorkspaces(['opening', 'takeaway']);
    const primaryDefault = resolveDefaultWorkspace('opening', primaryAllowed);
    const teamUids = boundTeamUids([uid]);

    try {
      const ops: Array<(batch: WriteBatch) => void> = [
        (batch) => {
          batch.set(doc(db, 'staffProfiles', adminStaffId), {
            id: adminStaffId,
            internalName: clampString(user.displayName || 'Quản trị Hệ thống', 120),
            username: 'admin',
            role: 'admin',
            canScheduleOpenings: true,
            canGoOpening: true,
            allowedWorkspaces: primaryAllowed,
            defaultWorkspace: primaryDefault,
            assignedKioskIds: [],
            department: 'Ban Điều hành',
            isActive: true,
            linkedUid: uid,
            teamUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        },
        (batch) => {
          batch.set(doc(db, 'staffPrivate', adminStaffId), {
            staffId: adminStaffId,
            phone: '',
            email,
            linkedUid: uid,
            updatedAt: serverTimestamp(),
          });
        },
        (batch) => {
          batch.set(doc(db, 'members', uid), {
            uid,
            staffId: adminStaffId,
            role: 'admin',
            allowedWorkspaces: primaryAllowed,
            defaultWorkspace: primaryDefault,
            isActive: true,
            inviteId: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        },
        (batch) => {
          batch.set(doc(db, 'appMeta', 'legacyMigration'), {
            id: 'legacyMigration',
            migratedBy: uid,
            usersCount: 1,
            openingsCount: 0,
            assignmentsCount: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        },
      ];
      await commitInChunks(ops);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'bootstrap/admin');
    }

    return adminStaffId;
  }, []);

  const resolveSessionFromFirestore = useCallback(
    async (user: FirebaseUser): Promise<SessionCapabilities> => {
      const [adminSnap, memberSnap] = await withTimeout(
        Promise.all([
          getDoc(doc(db, 'admins', user.uid)).catch(() => null),
          getDoc(doc(db, 'members', user.uid)).catch(() => null),
        ]),
        10000,
        'firestore-session'
      ).catch(() => [null, null] as const);
      const memberData = memberSnap?.exists() ? memberSnap.data() : null;
      const staffId =
        memberData && typeof memberData.staffId === 'string' && memberData.staffId.trim()
          ? memberData.staffId.trim()
          : null;
      const allowedWorkspaces = resolveAllowedWorkspaces(memberData?.allowedWorkspaces);
      const defaultWorkspace = resolveDefaultWorkspace(
        memberData?.defaultWorkspace,
        allowedWorkspaces
      );

      if (adminSnap?.exists()) {
        return {
          isActive: true,
          role: 'admin',
          allowedWorkspaces,
          defaultWorkspace,
          canAccessConfigTab: true,
          canViewCatalogs: true,
          canManageCatalogs: true,
          canManageSchedule: true,
          canScheduleOpenings: true,
          canManageTakeawayChain: true,
          canManageAssignedKiosks: true,
          assignedStoreIds: [],
          assignedKioskIds: [],
          canManageUsers: true,
          canCreateStaff: true,
          canApproveGoogleLink: true,
          canEditGoOpening: true,
          isBootstrapSession: true,
          staffId,
        };
      }

      if (memberData) {
        const isActive = memberData.isActive === true;
        const role = normalizeUserRole(memberData.role as LegacyUserRole);
        const assignedStoreIds =
          isActive && canSelectMultipleStoresRole(role)
            ? sanitizeStoreIds(memberData.assignedStoreIds)
            : [];
        const assignedKioskIds =
          isActive && (role === 'chain_manager' || role === 'store_manager')
            ? sanitizeKioskIds(memberData.assignedKioskIds)
            : [];
        const canManageChain = isActive && isChainOperatorRole(role);
        const canManageGlobalTakeaway = isActive && hasGlobalTakeawayAccessRole(role);
        const canCreateStaff = isActive && canCreateStaffRole(role);
        const canApproveGoogleLink = isActive && canApproveGoogleLinkRole(role);
        const canEditGoOpening = isActive && canEditGoOpeningRole(role);
        const canManageCatalogs = isActive && canManageCatalogRole(role);
        const canViewCatalogs =
          canManageCatalogs ||
          (isActive && resolveCanViewCatalogs(role, memberData.canViewCatalogs));
        return {
          isActive,
          role,
          allowedWorkspaces,
          defaultWorkspace,
          canAccessConfigTab: isActive && canAccessConfigTabRole(role),
          canViewCatalogs,
          canManageCatalogs,
          canManageSchedule: canManageChain,
          canScheduleOpenings: Boolean(
            isActive && resolveCanScheduleOpenings(role, memberData.canScheduleOpenings)
          ),
          canManageTakeawayChain: canManageGlobalTakeaway,
          canManageAssignedKiosks:
            canManageGlobalTakeaway ||
            Boolean(
              isActive &&
                (role === 'chain_manager' || role === 'store_manager' || role === 'shop_manager') &&
                (assignedKioskIds.length > 0 || assignedStoreIds.length > 0)
            ),
          assignedStoreIds,
          assignedKioskIds,
          canManageUsers: Boolean(isActive && role === 'admin'),
          canCreateStaff,
          canApproveGoogleLink,
          canEditGoOpening,
          isBootstrapSession: false,
          staffId,
        };
      }

      // First-time bootstrap admin check enforced strictly by Firestore Security Rules
      try {
        await setDoc(doc(db, 'admins', user.uid), {
          uid: user.uid,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
        return {
          isActive: true,
          role: 'admin',
          allowedWorkspaces: ['opening'],
          defaultWorkspace: 'opening',
          canAccessConfigTab: true,
          canViewCatalogs: true,
          canManageCatalogs: true,
          canManageSchedule: true,
          canScheduleOpenings: true,
          canManageTakeawayChain: true,
          canManageAssignedKiosks: true,
          assignedStoreIds: [],
          assignedKioskIds: [],
          canManageUsers: true,
          canCreateStaff: true,
          canApproveGoogleLink: true,
          canEditGoOpening: true,
          isBootstrapSession: true,
          staffId,
        };
      } catch {
        return DEFAULT_CAPABILITIES;
      }
    },
    []
  );

  const resolveSessionForUser = useCallback(
    async (user: FirebaseUser, refresh = false): Promise<SessionCapabilities> => {
      try {
        const resp = await withTimeout(
          fetchWithFreshIdTokenRetry(
            `/api/auth/session-context${refresh ? '?refresh=1' : ''}`,
            {},
            async (forceRefresh) => user.getIdToken(Boolean(forceRefresh))
          ),
          8000,
          'session-context'
        );
        const contentType = (resp.headers.get('content-type') || '').toLowerCase();
        if (resp.ok && contentType.includes('application/json')) {
          const serverCaps = (await resp.json()) as Partial<SessionCapabilities>;
          const isActive = Boolean(serverCaps.isActive);
          const role = normalizeUserRole(serverCaps.role);
          const allowedWorkspaces = resolveAllowedWorkspaces(serverCaps.allowedWorkspaces);
          const defaultWorkspace = resolveDefaultWorkspace(
            serverCaps.defaultWorkspace,
            allowedWorkspaces
          );
          const assignedStoreIds =
            isActive && canSelectMultipleStoresRole(role)
              ? sanitizeStoreIds(serverCaps.assignedStoreIds)
              : [];
          const assignedKioskIds =
            isActive && (role === 'chain_manager' || role === 'store_manager')
              ? sanitizeKioskIds(serverCaps.assignedKioskIds)
              : [];
          const isGlobalTakeawayFallback = isActive && hasGlobalTakeawayAccessRole(role);
          const canManageCatalogsFallback = isActive && canManageCatalogRole(role);
          return {
            isActive,
            role,
            allowedWorkspaces,
            defaultWorkspace,
            canAccessConfigTab: Boolean(
              serverCaps.canAccessConfigTab ?? (isActive && canAccessConfigTabRole(role))
            ),
            canViewCatalogs: Boolean(
              serverCaps.canViewCatalogs ?? canManageCatalogsFallback
            ),
            canManageCatalogs: Boolean(
              serverCaps.canManageCatalogs ?? canManageCatalogsFallback
            ),
            canManageSchedule: Boolean(serverCaps.canManageSchedule),
            canScheduleOpenings: Boolean(serverCaps.canScheduleOpenings),
            canManageTakeawayChain: Boolean(
              serverCaps.canManageTakeawayChain ?? isGlobalTakeawayFallback
            ),
            canManageAssignedKiosks: Boolean(
              serverCaps.canManageAssignedKiosks ??
                (isGlobalTakeawayFallback ||
                  (isActive &&
                    (role === 'chain_manager' || role === 'store_manager' || role === 'shop_manager') &&
                    (assignedKioskIds.length > 0 || assignedStoreIds.length > 0)))
            ),
            assignedStoreIds,
            assignedKioskIds,
            canManageUsers: Boolean(serverCaps.canManageUsers),
            canCreateStaff: Boolean(
              serverCaps.canCreateStaff ?? (isActive && canCreateStaffRole(role))
            ),
            canApproveGoogleLink: Boolean(
              serverCaps.canApproveGoogleLink ?? (isActive && canApproveGoogleLinkRole(role))
            ),
            canEditGoOpening: Boolean(
              serverCaps.canEditGoOpening ?? (isActive && canEditGoOpeningRole(role))
            ),
            isBootstrapSession: Boolean(serverCaps.isBootstrapSession),
            staffId: serverCaps.staffId ?? null,
          };
        }
        // Static hosting (.ai.studio) serves index.html or 404 for /api/* -> resolve via Firestore + Rules
        if (!contentType.includes('application/json') || resp.status === 404 || resp.status === 405) {
          return await resolveSessionFromFirestore(user);
        }
      } catch {
        // Network/proxy error on /api/auth/session-context -> fall back cleanly to Firestore + Rules
      }
      return await resolveSessionFromFirestore(user);
    },
    [resolveSessionFromFirestore]
  );

  const claimPendingEmailInvite = useCallback(
    async (user: FirebaseUser, emailLower: string): Promise<boolean> => {
      if (!emailLower || claimingInviteRef.current === user.uid) {
        return false;
      }
      claimingInviteRef.current = user.uid;
      try {
        const inviteSnap = await getDocs(
          query(collection(db, 'emailInvites'), where('email', '==', emailLower), limit(1))
        );
        if (inviteSnap.empty) {
          return false;
        }
        const inviteDoc = inviteSnap.docs[0];
        const inviteData = inviteDoc.data();
        const targetStaffId = String(inviteData.staffId || '');
        const inviteRole = normalizeUserRole(inviteData.role);
        const inviteCanSchedule = resolveCanScheduleOpenings(
          inviteRole,
          inviteData.canScheduleOpenings
        );
        const inviteAssignedStoreIds = canSelectMultipleStoresRole(inviteRole)
          ? sanitizeStoreIds(inviteData.assignedStoreIds)
          : [];
        const inviteAssignedKioskIds =
          inviteRole === 'chain_manager' || inviteRole === 'store_manager'
            ? sanitizeKioskIds(inviteData.assignedKioskIds)
            : [];
        const inviteAllowedWorkspaces = resolveAllowedWorkspaces(inviteData.allowedWorkspaces);
        const inviteDefaultWorkspace = resolveDefaultWorkspace(
          inviteData.defaultWorkspace,
          inviteAllowedWorkspaces
        );

        await setDoc(doc(db, 'members', user.uid), {
          uid: user.uid,
          staffId: targetStaffId,
          role: inviteRole,
          canScheduleOpenings: inviteCanSchedule,
          canViewCatalogs: resolveCanViewCatalogs(inviteRole, inviteData.canViewCatalogs),
          assignedStoreIds: inviteAssignedStoreIds,
          assignedKioskIds: inviteAssignedKioskIds,
          allowedWorkspaces: inviteAllowedWorkspaces,
          defaultWorkspace: inviteDefaultWorkspace,
          isActive: true,
          inviteId: inviteDoc.id,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        try {
          const staffSnap = await getDoc(doc(db, 'staffProfiles', targetStaffId));
          const claimBatch = writeBatch(db);
          if (staffSnap.exists() && !staffSnap.data().linkedUid) {
            const existingTeam = Array.isArray(staffSnap.data().teamUids)
              ? (staffSnap.data().teamUids as string[])
              : [];
            claimBatch.update(doc(db, 'staffProfiles', targetStaffId), {
              linkedUid: user.uid,
              teamUids: boundTeamUids([...existingTeam, user.uid]),
              updatedAt: serverTimestamp(),
            });
            claimBatch.update(doc(db, 'staffPrivate', targetStaffId), {
              linkedUid: user.uid,
              updatedAt: serverTimestamp(),
            });
          }
          claimBatch.delete(doc(db, 'emailInvites', inviteDoc.id));
          await claimBatch.commit();
        } catch {
          await deleteDoc(doc(db, 'emailInvites', inviteDoc.id)).catch(() => {});
        }

        // Remove any stale self-service joinRequest so it doesn't linger in Admin queue
        await deleteDoc(doc(db, 'joinRequests', user.uid)).catch(() => {});

        // Backfill pre-assigned assignments, kiosk shifts, notifications & conversations owned by this invited staffId
        if (targetStaffId) {
          try {
            const [myAsgSnap, myNotifSnap, myKioskShiftSnap, myConvSnap] = await Promise.all([
              getDocs(query(collection(db, 'assignments'), where('userId', '==', targetStaffId))),
              getDocs(query(collection(db, 'notifications'), where('recipientUserId', '==', targetStaffId))),
              getDocs(query(collection(db, 'kioskShifts'), where('userId', '==', targetStaffId))).catch(() => null),
              getDocs(query(collection(db, 'conversations'), where('memberIds', 'array-contains', targetStaffId))).catch(() => null),
            ]);
            const claimBackfillOps: Array<(batch: WriteBatch) => void> = [];
            for (const d of myAsgSnap.docs) {
              const data = d.data();
              const existingTeam = Array.isArray(data.teamUids) ? (data.teamUids as string[]) : [];
              if (data.assigneeUid !== user.uid || !existingTeam.includes(user.uid)) {
                claimBackfillOps.push((batch) =>
                  batch.update(d.ref, {
                    assigneeUid: user.uid,
                    teamUids: boundTeamUids([...existingTeam, user.uid]),
                    updatedAt: serverTimestamp(),
                  })
                );
              }
            }
            if (myKioskShiftSnap) {
              for (const d of myKioskShiftSnap.docs) {
                const data = d.data();
                if (data.assigneeUid !== user.uid) {
                  claimBackfillOps.push((batch) =>
                    batch.update(d.ref, {
                      assigneeUid: user.uid,
                      updatedAt: serverTimestamp(),
                    })
                  );
                }
              }
            }
            for (const d of myNotifSnap.docs) {
              const data = d.data();
              if (data.recipientUid !== user.uid) {
                claimBackfillOps.push((batch) =>
                  batch.update(d.ref, {
                    recipientUid: user.uid,
                    updatedAt: serverTimestamp(),
                  })
                );
              }
            }
            if (myConvSnap) {
              for (const d of myConvSnap.docs) {
                const data = d.data();
                const existingMemberUids = Array.isArray(data.memberUids) ? (data.memberUids as string[]) : [];
                const existingAdminIds = Array.isArray(data.adminUserIds) ? (data.adminUserIds as string[]) : [];
                const existingAdminUids = Array.isArray(data.adminUids) ? (data.adminUids as string[]) : [];
                const needMemberUid = !existingMemberUids.includes(user.uid);
                const needAdminUid = existingAdminIds.includes(targetStaffId) && !existingAdminUids.includes(user.uid);
                if (needMemberUid || needAdminUid) {
                  claimBackfillOps.push((batch) =>
                    batch.update(d.ref, {
                      memberUids: boundTeamUids([...existingMemberUids, user.uid]),
                      ...(needAdminUid ? { adminUids: boundTeamUids([...existingAdminUids, user.uid]) } : {}),
                      updatedAt: serverTimestamp(),
                    })
                  );
                }
              }
            }
            await commitInChunks(claimBackfillOps);
          } catch {
            // Best-effort backfill; client listeners also hydrate by staffId
          }
        }
        return true;
      } finally {
        if (claimingInviteRef.current === user.uid) {
          claimingInviteRef.current = null;
        }
      }
    },
    []
  );

  // Auth state listener & server-authoritative RBAC resolution
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      purgeLegacyBrowserCaches();

      if (!user) {
        setFirebaseUser(null);
        setMyStaffId(null);
        setRealSessionCapabilities(DEFAULT_CAPABILITIES);
        setRoleSimulationState(null);
        setAdminDirectoryActive(false);
        setJoinRequestStatus('none');
        setStaffProfilesRaw([]);
        setStaffPrivateMap({});
        setSelfPrivateInfo(null);
        setOpenings([]);
        setAssignments([]);
        setNotifications([]);
        setDayOffs([]);
        setJoinRequests([]);
        setServerAuditLogs([]);
        setLegacyAuditLogs([]);
        setOlderFirestoreAuditLogs([]);
        setServerAuditHasMore(false);
        setFirestoreAuditHasMore(false);
        setAuditLoadingMore(false);
        setAuditTimeframe('90d');
        setStores([]);
        setStoresLoaded(false);
        setTakeawayKiosks([]);
        setShiftCatalogs([]);
        setJobTitles([]);
        setLeaveTypes([]);
        setKioskShifts([]);
        setKioskAttendances([]);
        setKioskFeedbacks([]);
        setAttendanceAdjustmentRequests([]);
        setOvertimeRequests([]);
        setSalaryAdvanceRequests([]);
        setPayrollStandardDays([]);
        setStaffPayrollRates([]);
        setPayrollEntries([]);
        setKioskShiftSwaps([]);
        setKioskChecklistTemplates([]);
        setKioskChecklistSubmissions([]);
        setPayrollPeriods([]);
        setOfficialPayslips([]);
        setAuthGateState('signed-out');
        setIsBooting(false);
        return;
      }

      setFirebaseUser(user);

      if (!user.emailVerified || !user.email) {
        setRealSessionCapabilities(DEFAULT_CAPABILITIES);
        setRoleSimulationState(null);
        setAdminDirectoryActive(false);
        setAuthGateState('unverified-email');
        setIsBooting(false);
        return;
      }

      setIsBooting(true);
      const email = user.email.toLowerCase();

      try {
        let caps = await resolveSessionForUser(user, true);

        if (caps.isBootstrapSession) {
          const staffId = await runInitialLegacyMigration(user);
          const freshMember = await withTimeout(
            getDoc(doc(db, 'members', user.uid)),
            8000,
            'fresh-member'
          ).catch(() => null);
          const freshMemberData = freshMember?.exists() ? freshMember.data() : null;
          const bootAllowed = freshMemberData
            ? resolveAllowedWorkspaces(freshMemberData.allowedWorkspaces)
            : resolveAllowedWorkspaces(caps.allowedWorkspaces);
          const bootDefault = resolveDefaultWorkspace(
            freshMemberData?.defaultWorkspace ?? caps.defaultWorkspace,
            bootAllowed
          );
          const nextCaps: SessionCapabilities = {
            ...caps,
            isActive: true,
            role: 'admin',
            allowedWorkspaces: bootAllowed,
            defaultWorkspace: bootDefault,
            canAccessConfigTab: true,
            canViewCatalogs: true,
            canManageCatalogs: true,
            canManageSchedule: true,
            canScheduleOpenings: true,
            canManageTakeawayChain: true,
            canManageAssignedKiosks: true,
            assignedStoreIds: [],
            assignedKioskIds: [],
            canManageUsers: true,
            canCreateStaff: true,
            canApproveGoogleLink: true,
            canEditGoOpening: true,
            staffId,
          };
          setRealSessionCapabilities(nextCaps);
          setMyStaffId(staffId);
          setJoinRequestStatus('none');
          setAuthGateState('ready');
          setIsBooting(false);
          return;
        }

        // Standard staff/manager: check members/{uid} or claim pre-issued emailInvite
        let memberSnap = await withTimeout(
          getDoc(doc(db, 'members', user.uid)),
          8000,
          'member-lookup'
        ).catch(() => null);
        if (!memberSnap?.exists()) {
          const claimed = await withTimeout(
            claimPendingEmailInvite(user, email),
            10000,
            'claim-invite'
          ).catch(() => false);
          if (claimed) {
            memberSnap = await withTimeout(
              getDoc(doc(db, 'members', user.uid)),
              8000,
              'member-after-claim'
            ).catch(() => null);
            caps = await resolveSessionForUser(user, true);
          }
        }

        if (caps.isActive && caps.staffId) {
          setRealSessionCapabilities(caps);
          setMyStaffId(caps.staffId);
          setJoinRequestStatus('none');
          setAuthGateState('ready');
        } else if (memberSnap?.exists()) {
          const data = memberSnap.data();
          if (data.isActive !== true) {
            setRealSessionCapabilities(DEFAULT_CAPABILITIES);
            setAuthGateState('inactive');
          } else {
            const refreshedCaps = await resolveSessionForUser(user, true);
            setRealSessionCapabilities(refreshedCaps);
            setMyStaffId(String(data.staffId));
            setJoinRequestStatus('none');
            setAuthGateState('ready');
          }
        } else {
          setRealSessionCapabilities(DEFAULT_CAPABILITIES);
          const reqSnap = await withTimeout(
            getDoc(doc(db, 'joinRequests', user.uid)),
            8000,
            'join-request'
          ).catch(() => null);
          setJoinRequestStatus(
            reqSnap?.exists() && reqSnap.data()?.status === 'pending' ? 'pending' : 'none'
          );
          setAuthGateState('needs-link');
        }
      } catch (err) {
        setFatalError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        setIsBooting(false);
      }
    });

    return () => unsubscribe();
  }, [runInitialLegacyMigration, resolveSessionForUser, claimPendingEmailInvite]);

  // Real-time watcher while waiting in needs-link state for Admin approval or invite
  useEffect(() => {
    const verifiedEmail = firebaseUser?.emailVerified ? firebaseUser.email : null;
    if (authGateState !== 'needs-link' || !firebaseUser || !verifiedEmail) {
      return;
    }

    const user = firebaseUser;
    const uid = user.uid;
    const emailLower = verifiedEmail.toLowerCase();
    let disposed = false;

    const activateApprovedMember = async (memberData: Record<string, unknown>) => {
      if (disposed) return;
      if (memberData.isActive !== true) {
        setRealSessionCapabilities(DEFAULT_CAPABILITIES);
        setAuthGateState('inactive');
        return;
      }
      const staffId = typeof memberData.staffId === 'string' ? memberData.staffId.trim() : '';
      if (!staffId) return;
      const refreshedCaps = await resolveSessionForUser(user, true);
      if (disposed) return;
      setRealSessionCapabilities(refreshedCaps);
      setMyStaffId(refreshedCaps.staffId || staffId);
      setJoinRequestStatus('none');
      setAuthGateState('ready');
    };

    const unsubMember = onSnapshot(
      doc(db, 'members', uid),
      (snap) => {
        if (disposed || !snap.exists()) return;
        void activateApprovedMember(snap.data());
      },
      () => {}
    );

    const unsubJoinReq = onSnapshot(
      doc(db, 'joinRequests', uid),
      (snap) => {
        if (disposed) return;
        setJoinRequestStatus(
          snap.exists() && snap.data()?.status === 'pending' ? 'pending' : 'none'
        );
      },
      () => {}
    );

    const unsubInvite = onSnapshot(
      query(collection(db, 'emailInvites'), where('email', '==', emailLower), limit(1)),
      (snap) => {
        if (disposed || snap.empty) return;
        void claimPendingEmailInvite(user, emailLower).then(async (claimed) => {
          if (!claimed || disposed) return;
          const freshMember = await getDoc(doc(db, 'members', uid)).catch(() => null);
          if (freshMember?.exists() && !disposed) {
            await activateApprovedMember(freshMember.data());
          }
        });
      },
      () => {}
    );

    return () => {
      disposed = true;
      unsubMember();
      unsubJoinReq();
      unsubInvite();
    };
  }, [authGateState, firebaseUser, resolveSessionForUser, claimPendingEmailInvite]);

  // Real-time Firestore onSnapshot listeners once authenticated & authorized
  useEffect(() => {
    if (!firebaseUser || authGateState !== 'ready' || !myStaffId) {
      setWsConnected(false);
      setOpeningsLoaded(false);
      setAssignmentsLoaded(false);
      setStoresLoaded(false);
      setChatConversations([]);
      setChatMessages([]);
      setChatBroadcasts([]);
      setUserChatStates([]);
      setActiveChatConversationId(null);
      return;
    }

    const uid = firebaseUser.uid;
    let isDisposed = false;
    initialNotifLoadedRef.current = false;
    seenNotifIdsRef.current = new Set();
    initialChatConvLoadedRef.current = false;
    lastConvMsgSigRef.current = new Map();

    const teamProfilesMap = new Map<string, RawStaffProfile>();
    const storeProfilesMap = new Map<string, RawStaffProfile>();
    const extraProfilesMap = new Map<string, RawStaffProfile>();
    const attemptedProfileIds = new Set<string>();

    const teamOpeningsMap = new Map<string, OpeningEvent>();
    const extraOpeningsMap = new Map<string, OpeningEvent>();
    const attemptedOpeningIds = new Set<string>();

    const teamAsgsMap = new Map<string, Assignment>();
    const ownAsgsMap = new Map<string, Assignment>();

    const emitProfiles = () => {
      const merged = new Map<string, RawStaffProfile>(extraProfilesMap);
      for (const [id, profile] of storeProfilesMap.entries()) {
        merged.set(id, profile);
      }
      for (const [id, profile] of teamProfilesMap.entries()) {
        merged.set(id, profile);
      }
      setStaffProfilesRaw(Array.from(merged.values()));
    };

    const emitOpenings = () => {
      const merged = new Map<string, OpeningEvent>(extraOpeningsMap);
      for (const [id, op] of teamOpeningsMap.entries()) {
        merged.set(id, op);
      }
      setOpenings(sortOpeningsList(Array.from(merged.values())));
    };

    const hydrateMissingOpeningsAndProfiles = (mergedAsgs: Assignment[]) => {
      if (realSessionCapabilities.canManageSchedule) return;
      const missingOpeningIds = Array.from(
        new Set(
          mergedAsgs
            .map((a) => a.openingId)
            .filter(
              (opId) =>
                opId &&
                !teamOpeningsMap.has(opId) &&
                !extraOpeningsMap.has(opId) &&
                !attemptedOpeningIds.has(opId)
            )
        )
      );
      if (missingOpeningIds.length > 0) {
        for (const opId of missingOpeningIds) attemptedOpeningIds.add(opId);
        void Promise.all(
          missingOpeningIds.map((opId) => getDoc(doc(db, 'openings', opId)).catch(() => null))
        ).then((snaps) => {
          if (isDisposed) return;
          let added = false;
          for (const snap of snaps) {
            if (snap?.exists()) {
              extraOpeningsMap.set(snap.id, mapOpeningDoc(snap));
              added = true;
            }
          }
          if (added) emitOpenings();
        });
      }

      const missingUserIds = Array.from(
        new Set(
          mergedAsgs
            .map((a) => a.userId)
            .filter(
              (uId) =>
                uId &&
                !teamProfilesMap.has(uId) &&
                !extraProfilesMap.has(uId) &&
                !attemptedProfileIds.has(uId)
            )
        )
      );
      if (missingUserIds.length > 0) {
        for (const uId of missingUserIds) attemptedProfileIds.add(uId);
        void Promise.all(
          missingUserIds.map((uId) => getDoc(doc(db, 'staffProfiles', uId)).catch(() => null))
        ).then((snaps) => {
          if (isDisposed) return;
          let added = false;
          for (const snap of snaps) {
            if (snap?.exists()) {
              extraProfilesMap.set(snap.id, mapStaffProfileDoc(snap));
              added = true;
            }
          }
          if (added) emitProfiles();
        });
      }
    };

    const emitAssignments = () => {
      const merged = new Map<string, Assignment>(ownAsgsMap);
      for (const [id, asg] of teamAsgsMap.entries()) {
        merged.set(id, asg);
      }
      const list = sortAssignmentsList(Array.from(merged.values()));
      setAssignments(list);
      setAssignmentsLoaded(true);
      hydrateMissingOpeningsAndProfiles(list);
    };

    const profilesQuery = realSessionCapabilities.canManageSchedule
      ? collection(db, 'staffProfiles')
      : query(collection(db, 'staffProfiles'), where('teamUids', 'array-contains', uid));

    const unsubProfiles = onSnapshot(
      profilesQuery,
      (snap) => {
        teamProfilesMap.clear();
        for (const d of snap.docs) {
          teamProfilesMap.set(d.id, mapStaffProfileDoc(d));
        }
        if (
          !realSessionCapabilities.canManageSchedule &&
          myStaffId &&
          !teamProfilesMap.has(myStaffId) &&
          !storeProfilesMap.has(myStaffId) &&
          !extraProfilesMap.has(myStaffId) &&
          !attemptedProfileIds.has(myStaffId)
        ) {
          attemptedProfileIds.add(myStaffId);
          void getDoc(doc(db, 'staffProfiles', myStaffId))
            .then((selfSnap) => {
              if (!isDisposed && selfSnap.exists()) {
                extraProfilesMap.set(selfSnap.id, mapStaffProfileDoc(selfSnap));
                emitProfiles();
              }
            })
            .catch(() => {});
        }
        emitProfiles();
        setWsConnected(true);
      },
      (err) => {
        setWsConnected(true);
        reportNonFatalSyncError(err, OperationType.LIST, 'staffProfiles', 'danh sách nhân sự');
      }
    );

    const scopedMgrStoreIds = sanitizeStoreIds(realSessionCapabilities.assignedStoreIds ?? []);
    const unsubStoreProfiles =
      !realSessionCapabilities.canManageSchedule &&
      (realSessionCapabilities.role === 'store_manager' ||
        realSessionCapabilities.role === 'shop_manager') &&
      scopedMgrStoreIds.length > 0
        ? onSnapshot(
            query(
              collection(db, 'staffProfiles'),
              where('assignedStoreIds', 'array-contains-any', scopedMgrStoreIds.slice(0, 10))
            ),
            (snap) => {
              storeProfilesMap.clear();
              for (const d of snap.docs) {
                storeProfilesMap.set(d.id, mapStaffProfileDoc(d));
              }
              emitProfiles();
            },
            () => {
              // Secondary store-scoped profile backfill; primary teamUids listener stays authoritative
            }
          )
        : () => {};

    const openingsQuery = realSessionCapabilities.canManageSchedule
      ? collection(db, 'openings')
      : query(collection(db, 'openings'), where('teamUids', 'array-contains', uid));

    const unsubOpenings = onSnapshot(
      openingsQuery,
      (snap) => {
        teamOpeningsMap.clear();
        for (const d of snap.docs) {
          teamOpeningsMap.set(d.id, mapOpeningDoc(d));
        }
        emitOpenings();
        setOpeningsLoaded(true);
      },
      (err) => {
        setOpeningsLoaded(true);
        reportNonFatalSyncError(err, OperationType.LIST, 'openings', 'lịch Khai Trương');
      }
    );

    const assignmentsQuery = realSessionCapabilities.canManageSchedule
      ? isFullHistoryLoaded
        ? collection(db, 'assignments')
        : query(collection(db, 'assignments'), where('workDate', '>=', historyCutoffYMD))
      : query(collection(db, 'assignments'), where('teamUids', 'array-contains', uid));

    const unsubAssignments = onSnapshot(
      assignmentsQuery,
      (snap) => {
        teamAsgsMap.clear();
        for (const d of snap.docs) {
          teamAsgsMap.set(d.id, mapAssignmentDoc(d));
        }
        emitAssignments();
      },
      (err) => {
        setAssignmentsLoaded(true);
        reportNonFatalSyncError(err, OperationType.LIST, 'assignments', 'phân công Khai Trương');
      }
    );

    // Secondary listener for non-manager staff so pre-sync / pre-claim assignments by staffId are immediately visible
    const unsubOwnAssignments = realSessionCapabilities.canManageSchedule
      ? () => {}
      : onSnapshot(
          query(collection(db, 'assignments'), where('userId', '==', myStaffId)),
          (snap) => {
            ownAsgsMap.clear();
            for (const d of snap.docs) {
              ownAsgsMap.set(d.id, mapAssignmentDoc(d));
            }
            emitAssignments();
          },
          () => {
            // Best-effort secondary listener
          }
        );

    // Best-effort one-time claim of legacy notifications addressed to myStaffId whose recipientUid is still ''
    if (!realSessionCapabilities.canManageSchedule && myStaffId) {
      void getDocs(
        query(
          collection(db, 'notifications'),
          where('recipientUserId', '==', myStaffId),
          where('recipientUid', '==', ''),
          limit(50)
        )
      )
        .then(async (snap) => {
          if (isDisposed || snap.empty) return;
          const claimOps: Array<(batch: WriteBatch) => void> = [];
          for (const d of snap.docs) {
            if (d.data().recipientUid === '') {
              claimOps.push((batch) =>
                batch.update(d.ref, { recipientUid: uid, updatedAt: serverTimestamp() })
              );
            }
          }
          await commitInChunks(claimOps);
        })
        .catch(() => {});
    }

    // Paginated real-time notifications listener (latest 60, deterministic orderBy + documentId with graceful fallback)
    setOlderNotifications([]);
    lastNotifDocRef.current = null;
    notifsIndexedRef.current = true;
    let activeNotifUnsub = () => {};

    const attachNotifsListener = (useIndexedOrder: boolean) => {
      if (isDisposed) return;
      notifsIndexedRef.current = useIndexedOrder;
      const notifsQuery = useIndexedOrder
        ? query(
            collection(db, 'notifications'),
            where('recipientUid', '==', uid),
            orderBy('createdAt', 'desc'),
            orderBy(documentId(), 'desc'),
            limit(NOTIFICATIONS_PAGE_SIZE)
          )
        : query(
            collection(db, 'notifications'),
            where('recipientUid', '==', uid),
            limit(NOTIFICATIONS_PAGE_SIZE)
          );

      activeNotifUnsub = onSnapshot(
        notifsQuery,
        (snap) => {
          const list = sortNotificationsList(snap.docs.map(mapNotificationDoc));
          lastNotifDocRef.current = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
          setNotificationsHasMore(useIndexedOrder && snap.docs.length >= NOTIFICATIONS_PAGE_SIZE);

          if (!initialNotifLoadedRef.current) {
            for (const item of list) {
              seenNotifIdsRef.current.add(item.id);
            }
            initialNotifLoadedRef.current = true;
          } else {
            for (const item of list) {
              if (!seenNotifIdsRef.current.has(item.id)) {
                seenNotifIdsRef.current.add(item.id);
                if (!item.isRead) {
                  void triggerDeviceNotificationAlert(item.type, item.requiresConfirmation);

                  const prefs = getDeviceNotificationPrefs();
                  if (prefs.popupEnabled) {
                    enqueuePopup({
                      id: item.id,
                      notificationId: item.id,
                      type: item.type,
                      title: item.title,
                      message: item.message,
                      openingId: item.openingId,
                      requiresConfirmation: item.requiresConfirmation,
                      createdAt: item.createdAt,
                    });
                  }

                  pushToast({
                    title: item.title,
                    message: item.message,
                    tone:
                      item.type === 'cancelled'
                        ? 'error'
                        : item.requiresConfirmation
                        ? 'warning'
                        : 'info',
                    openingId: item.openingId,
                    requiresConfirmation: item.requiresConfirmation,
                  });

                  if (
                    typeof Notification !== 'undefined' &&
                    Notification.permission === 'granted' &&
                    typeof document !== 'undefined' &&
                    document.visibilityState === 'hidden'
                  ) {
                    const tag = item.openingId
                      ? `hcn-${item.openingId}`
                      : item.kioskId
                      ? `hcn-kiosk-${item.kioskId}`
                      : `hcn-${item.id}`;
                    const tone = resolveNotificationTone(item.type, item.requiresConfirmation);
                    const notifOptions = {
                      body: item.message,
                      icon: '/pwa-192x192.png',
                      badge: '/pwa-badge-96x96.png',
                      tag,
                      renotify: true,
                      silent: false,
                      requireInteraction: item.requiresConfirmation,
                      vibrate: getVibrationPattern(tone),
                      data: {
                        url: '/',
                        openingId: item.openingId || null,
                      },
                    } as NotificationOptions & { vibrate?: number[]; renotify?: boolean };

                    if ('serviceWorker' in navigator) {
                      void navigator.serviceWorker.ready
                        .then((reg) => reg.showNotification(item.title, notifOptions))
                        .catch(() => {
                          try {
                            new Notification(item.title, { body: item.message, tag });
                          } catch {
                            // Ignore browser notification limits
                          }
                        });
                    } else {
                      try {
                        new Notification(item.title, { body: item.message, tag });
                      } catch {
                        // Ignore iframe notification limits
                      }
                    }
                  }
                }
              }
            }
          }
          setLiveNotifications(list);
        },
        (err) => {
          if (useIndexedOrder && isIndexMissingError(err)) {
            activeNotifUnsub();
            attachNotifsListener(false);
            return;
          }
          reportNonFatalSyncError(err, OperationType.LIST, 'notifications', 'thông báo');
        }
      );
    };

    attachNotifsListener(true);
    const unsubNotifs = () => {
      activeNotifUnsub();
    };

    // Staff only read their own day-offs (matches hardened Firestore rules); managers/schedulers read team day-offs
    const dayOffsQuery = realSessionCapabilities.canManageSchedule
      ? isFullHistoryLoaded
        ? collection(db, 'staffDayOffs')
        : query(collection(db, 'staffDayOffs'), where('workDate', '>=', historyCutoffYMD))
      : query(
          collection(db, 'staffDayOffs'),
          where('userId', '==', myStaffId),
          ...(isFullHistoryLoaded ? [] : [limit(150)])
        );

    const unsubDayOffs = onSnapshot(
      dayOffsQuery,
      (snap) => {
        setDayOffs(sortDayOffsList(snap.docs.map(mapDayOffDoc)));
      },
      (err) => {
        setDayOffs([]);
        reportNonFatalSyncError(err, OperationType.LIST, 'staffDayOffs', 'lịch nghỉ');
      }
    );

    // Core Takeaway Stores, Kiosks, Catalogs, Shifts & Attendances listeners scoped by role & module permission
    const isChainTakeaway = realSessionCapabilities.canManageTakeawayChain;
    const isScopedAttendanceMgr =
      !isChainTakeaway && canManageAttendanceRecordsRole(realSessionCapabilities.role);
    const shouldSyncTakeaway = Boolean(
      realSessionCapabilities.canManageUsers ||
        realSessionCapabilities.canManageCatalogs ||
        realSessionCapabilities.canViewCatalogs ||
        canManageAttendanceRecordsRole(realSessionCapabilities.role) ||
        resolveAllowedWorkspaces(realSessionCapabilities.allowedWorkspaces).includes('takeaway')
    );

    const storesQuery =
      isChainTakeaway ||
      realSessionCapabilities.canManageCatalogs ||
      realSessionCapabilities.canViewCatalogs
        ? collection(db, 'stores')
        : query(collection(db, 'stores'), where('teamUids', 'array-contains', uid));

    const unsubStores = onSnapshot(
      storesQuery,
      (snap) => {
        setStores(sortStoresList(snap.docs.map(mapStoreDoc)));
        setStoresLoaded(true);
      },
      () => {
        setStoresLoaded(true);
      }
    );

    const unsubShiftCatalogs = onSnapshot(
      collection(db, 'shiftCatalogs'),
      (snap) => {
        setShiftCatalogs(sortShiftCatalogsList(snap.docs.map(mapShiftCatalogDoc)));
      },
      () => {}
    );

    const unsubJobTitles = onSnapshot(
      collection(db, 'jobTitles'),
      (snap) => {
        setJobTitles(sortJobTitlesList(snap.docs.map(mapJobTitleDoc)));
      },
      () => {}
    );

    const unsubLeaveTypes = onSnapshot(
      collection(db, 'leaveTypes'),
      (snap) => {
        setLeaveTypes(sortLeaveTypesList(snap.docs.map(mapLeaveTypeDoc)));
      },
      () => {}
    );

    let unsubKiosks = () => {};
    let unsubKioskShiftsPrimary = () => {};
    let unsubKioskShiftsOwn = () => {};
    let unsubKioskAttendancesPrimary = () => {};
    let unsubKioskAttendancesOwn = () => {};

    // Always sync openingAttendances & attendanceAdjustmentRequests regardless of workspace
    const isGlobalTakeawayViewer = isChainTakeaway;

    const mgrOpeningAttMap = new Map<string, OpeningAttendance>();
    const ownOpeningAttMap = new Map<string, OpeningAttendance>();
    const emitOpeningAttendances = () => {
      const merged = new Map<string, OpeningAttendance>(ownOpeningAttMap);
      for (const [id, item] of mgrOpeningAttMap.entries()) merged.set(id, item);
      setOpeningAttendances(sortOpeningAttendancesList(Array.from(merged.values())));
    };

    const primaryOpeningAttQuery =
      isGlobalTakeawayViewer || realSessionCapabilities.canManageSchedule
        ? isFullHistoryLoaded
          ? collection(db, 'openingAttendances')
          : query(collection(db, 'openingAttendances'), where('workDate', '>=', historyCutoffYMD))
        : isScopedAttendanceMgr
        ? query(
            collection(db, 'openingAttendances'),
            where('managerUids', 'array-contains', uid),
            ...(isFullHistoryLoaded ? [] : [limit(250)])
          )
        : query(
            collection(db, 'openingAttendances'),
            where('userId', '==', myStaffId),
            ...(isFullHistoryLoaded ? [] : [limit(200)])
          );

    const unsubOpeningAttendancesPrimary = onSnapshot(
      primaryOpeningAttQuery,
      (snap) => {
        mgrOpeningAttMap.clear();
        for (const d of snap.docs) mgrOpeningAttMap.set(d.id, mapOpeningAttendanceDoc(d));
        emitOpeningAttendances();
      },
      () => {}
    );

    // Removed redundant duplicate userUid listener for regular staff (userId == myStaffId already covers all own records)
    const unsubOpeningAttendancesOwn =
      isGlobalTakeawayViewer || realSessionCapabilities.canManageSchedule || !isScopedAttendanceMgr
        ? () => {}
        : onSnapshot(
            query(
              collection(db, 'openingAttendances'),
              where('userId', '==', myStaffId),
              ...(isFullHistoryLoaded ? [] : [limit(200)])
            ),
            (snap) => {
              ownOpeningAttMap.clear();
              for (const d of snap.docs) ownOpeningAttMap.set(d.id, mapOpeningAttendanceDoc(d));
              emitOpeningAttendances();
            },
            () => {}
          );

    const mgrAdjMap = new Map<string, AttendanceAdjustmentRequest>();
    const ownAdjMap = new Map<string, AttendanceAdjustmentRequest>();
    const emitAdjustments = () => {
      const merged = new Map<string, AttendanceAdjustmentRequest>(ownAdjMap);
      for (const [id, req] of mgrAdjMap.entries()) merged.set(id, req);
      setAttendanceAdjustmentRequests(sortAttendanceAdjustmentsList(Array.from(merged.values())));
    };

    const primaryAdjQuery = isGlobalTakeawayViewer
      ? isFullHistoryLoaded
        ? collection(db, 'attendanceAdjustmentRequests')
        : query(collection(db, 'attendanceAdjustmentRequests'), limit(200))
      : isScopedAttendanceMgr
      ? query(
          collection(db, 'attendanceAdjustmentRequests'),
          where('managerUids', 'array-contains', uid),
          ...(isFullHistoryLoaded ? [] : [limit(150)])
        )
      : query(
          collection(db, 'attendanceAdjustmentRequests'),
          where('userId', '==', myStaffId),
          ...(isFullHistoryLoaded ? [] : [limit(100)])
        );

    const unsubAdjustmentsPrimary = onSnapshot(
      primaryAdjQuery,
      (snap) => {
        mgrAdjMap.clear();
        for (const d of snap.docs) mgrAdjMap.set(d.id, mapAttendanceAdjustmentDoc(d));
        emitAdjustments();
      },
      () => {}
    );

    const unsubAdjustmentsOwn = isScopedAttendanceMgr
      ? onSnapshot(
          query(
            collection(db, 'attendanceAdjustmentRequests'),
            where('userId', '==', myStaffId),
            ...(isFullHistoryLoaded ? [] : [limit(100)])
          ),
          (snap) => {
            ownAdjMap.clear();
            for (const d of snap.docs) ownAdjMap.set(d.id, mapAttendanceAdjustmentDoc(d));
            emitAdjustments();
          },
          () => {}
        )
      : () => {};

    const mgrOtMap = new Map<string, OvertimeRequest>();
    const ownOtMap = new Map<string, OvertimeRequest>();
    const emitOvertimeRequests = () => {
      const merged = new Map<string, OvertimeRequest>(ownOtMap);
      for (const [id, req] of mgrOtMap.entries()) merged.set(id, req);
      setOvertimeRequests(sortOvertimeRequestsList(Array.from(merged.values())));
    };

    const primaryOtQuery = isGlobalTakeawayViewer
      ? isFullHistoryLoaded
        ? collection(db, 'overtimeRequests')
        : query(collection(db, 'overtimeRequests'), limit(200))
      : isScopedAttendanceMgr
      ? query(
          collection(db, 'overtimeRequests'),
          where('managerUids', 'array-contains', uid),
          ...(isFullHistoryLoaded ? [] : [limit(150)])
        )
      : query(
          collection(db, 'overtimeRequests'),
          where('userId', '==', myStaffId),
          ...(isFullHistoryLoaded ? [] : [limit(100)])
        );

    const unsubOvertimePrimary = onSnapshot(
      primaryOtQuery,
      (snap) => {
        mgrOtMap.clear();
        for (const d of snap.docs) mgrOtMap.set(d.id, mapOvertimeRequestDoc(d));
        emitOvertimeRequests();
      },
      () => {}
    );

    const unsubOvertimeOwn = isScopedAttendanceMgr
      ? onSnapshot(
          query(
            collection(db, 'overtimeRequests'),
            where('userId', '==', myStaffId),
            ...(isFullHistoryLoaded ? [] : [limit(100)])
          ),
          (snap) => {
            ownOtMap.clear();
            for (const d of snap.docs) ownOtMap.set(d.id, mapOvertimeRequestDoc(d));
            emitOvertimeRequests();
          },
          () => {}
        )
      : () => {};

    const mgrAvailMap = new Map<string, ShiftAvailabilityDoc>();
    const ownAvailMap = new Map<string, ShiftAvailabilityDoc>();
    const emitShiftAvailabilities = () => {
      const merged = new Map<string, ShiftAvailabilityDoc>(ownAvailMap);
      for (const [id, item] of mgrAvailMap.entries()) merged.set(id, item);
      setShiftAvailabilities(sortShiftAvailabilitiesList(Array.from(merged.values())));
    };

    const primaryAvailQuery = isGlobalTakeawayViewer
      ? query(collection(db, 'shiftAvailabilities'), limit(250))
      : isScopedAttendanceMgr
      ? query(
          collection(db, 'shiftAvailabilities'),
          where('managerUids', 'array-contains', uid),
          limit(180)
        )
      : query(
          collection(db, 'shiftAvailabilities'),
          where('userId', '==', myStaffId),
          limit(60)
        );

    const unsubAvailPrimary = onSnapshot(
      primaryAvailQuery,
      (snap) => {
        mgrAvailMap.clear();
        for (const d of snap.docs) mgrAvailMap.set(d.id, mapShiftAvailabilityDoc(d));
        emitShiftAvailabilities();
      },
      () => {}
    );

    const unsubAvailOwn = isScopedAttendanceMgr
      ? onSnapshot(
          query(
            collection(db, 'shiftAvailabilities'),
            where('userId', '==', myStaffId),
            limit(60)
          ),
          (snap) => {
            ownAvailMap.clear();
            for (const d of snap.docs) ownAvailMap.set(d.id, mapShiftAvailabilityDoc(d));
            emitShiftAvailabilities();
          },
          () => {}
        )
      : () => {};

    // One-time read for rarely changing appConfig/staffCode instead of permanent listener
    void getDoc(doc(db, 'appConfig', 'staffCode'))
      .then((snap) => {
        if (isDisposed) return;
        if (snap.exists()) {
          setStaffCodeConfig(mapStaffCodeConfigDoc(snap));
        } else {
          setStaffCodeConfig({ ...DEFAULT_STAFF_CODE_CONFIG });
        }
      })
      .catch(() => {});

    // One-time read for own staffPayrollRates/{myStaffId} so Home quick pay estimate works without opening a permanent collection listener
    void getDoc(doc(db, 'staffPayrollRates', myStaffId))
      .then((snap) => {
        if (isDisposed || !snap.exists()) return;
        const ownRate = mapStaffPayrollRateDoc(snap);
        setStaffPayrollRates((prev) => {
          if (prev.some((r) => r.id === ownRate.id)) return prev;
          return [...prev, ownRate];
        });
      })
      .catch(() => {});

    // Initial payrollPeriods scoped fetch is handled in its own lightweight effect keyed on currentUser?.storeId

    if (!shouldSyncTakeaway) {
      setTakeawayKiosks([]);
      setKioskShifts([]);
      setKioskAttendances([]);
      setKioskChecklistTemplates([]);
    } else {
      const kiosksQuery =
        isChainTakeaway ||
        realSessionCapabilities.canManageCatalogs ||
        realSessionCapabilities.canViewCatalogs
          ? collection(db, 'takeawayKiosks')
          : isScopedAttendanceMgr
          ? query(collection(db, 'takeawayKiosks'), where('managerUids', 'array-contains', uid))
          : query(collection(db, 'takeawayKiosks'), where('viewerUids', 'array-contains', uid));

      unsubKiosks = onSnapshot(
        kiosksQuery,
        (snap) => {
          setTakeawayKiosks(sortTakeawayKiosksList(snap.docs.map(mapTakeawayKioskDoc)));
        },
        (err) => {
          setTakeawayKiosks([]);
          reportNonFatalSyncError(err, OperationType.LIST, 'takeawayKiosks', 'danh sách Quầy');
        }
      );

      // One-time read for rarely changing kioskChecklistTemplates instead of permanent listener
      void getDocs(collection(db, 'kioskChecklistTemplates'))
        .then((snap) => {
          if (isDisposed) return;
          setKioskChecklistTemplates(snap.docs.map(mapKioskChecklistTemplateDoc));
        })
        .catch(() => {});

      const mgrShiftsMap = new Map<string, KioskShift>();
      const ownShiftsMap = new Map<string, KioskShift>();
      const emitKioskShifts = () => {
        const merged = new Map<string, KioskShift>(ownShiftsMap);
        for (const [id, shift] of mgrShiftsMap.entries()) merged.set(id, shift);
        setKioskShifts(sortKioskShiftsList(Array.from(merged.values())));
      };

      const primaryShiftsQuery = isGlobalTakeawayViewer
        ? isFullHistoryLoaded
          ? collection(db, 'kioskShifts')
          : query(collection(db, 'kioskShifts'), where('workDate', '>=', historyCutoffYMD))
        : isScopedAttendanceMgr
        ? query(
            collection(db, 'kioskShifts'),
            where('managerUids', 'array-contains', uid),
            ...(isFullHistoryLoaded ? [] : [limit(250)])
          )
        : query(
            collection(db, 'kioskShifts'),
            where('userId', '==', myStaffId),
            ...(isFullHistoryLoaded ? [] : [limit(200)])
          );

      unsubKioskShiftsPrimary = onSnapshot(
        primaryShiftsQuery,
        (snap) => {
          mgrShiftsMap.clear();
          for (const d of snap.docs) mgrShiftsMap.set(d.id, mapKioskShiftDoc(d));
          emitKioskShifts();
        },
        (err) => {
          reportNonFatalSyncError(err, OperationType.LIST, 'kioskShifts', 'ca làm việc');
        }
      );

      unsubKioskShiftsOwn = isScopedAttendanceMgr
        ? onSnapshot(
            query(
              collection(db, 'kioskShifts'),
              where('userId', '==', myStaffId),
              ...(isFullHistoryLoaded ? [] : [limit(200)])
            ),
            (snap) => {
              ownShiftsMap.clear();
              for (const d of snap.docs) ownShiftsMap.set(d.id, mapKioskShiftDoc(d));
              emitKioskShifts();
            },
            () => {}
          )
        : () => {};

      const mgrAttMap = new Map<string, KioskAttendance>();
      const ownAttMap = new Map<string, KioskAttendance>();
      const emitKioskAttendances = () => {
        const merged = new Map<string, KioskAttendance>(ownAttMap);
        for (const [id, att] of mgrAttMap.entries()) merged.set(id, att);
        setKioskAttendances(sortKioskAttendancesList(Array.from(merged.values())));
      };

      const primaryAttQuery = isGlobalTakeawayViewer
        ? isFullHistoryLoaded
          ? collection(db, 'kioskAttendances')
          : query(collection(db, 'kioskAttendances'), where('workDate', '>=', historyCutoffYMD))
        : isScopedAttendanceMgr
        ? query(
            collection(db, 'kioskAttendances'),
            where('managerUids', 'array-contains', uid),
            ...(isFullHistoryLoaded ? [] : [limit(250)])
          )
        : query(
            collection(db, 'kioskAttendances'),
            where('userId', '==', myStaffId),
            ...(isFullHistoryLoaded ? [] : [limit(200)])
          );

      unsubKioskAttendancesPrimary = onSnapshot(
        primaryAttQuery,
        (snap) => {
          mgrAttMap.clear();
          for (const d of snap.docs) mgrAttMap.set(d.id, mapKioskAttendanceDoc(d));
          emitKioskAttendances();
        },
        (err) => {
          reportNonFatalSyncError(err, OperationType.LIST, 'kioskAttendances', 'dữ liệu chấm công');
        }
      );

      unsubKioskAttendancesOwn = isScopedAttendanceMgr
        ? onSnapshot(
            query(
              collection(db, 'kioskAttendances'),
              where('userId', '==', myStaffId),
              ...(isFullHistoryLoaded ? [] : [limit(200)])
            ),
            (snap) => {
              ownAttMap.clear();
              for (const d of snap.docs) ownAttMap.set(d.id, mapKioskAttendanceDoc(d));
              emitKioskAttendances();
            },
            () => {}
          )
        : () => {};
    }

    // Live members/{uid} listener so Admin role/active/modules/defaultWorkspace/assignedStoreIds changes apply immediately
    const unsubMember = onSnapshot(
      doc(db, 'members', uid),
      (memberDoc) => {
        if (!memberDoc.exists()) return;
        const data = memberDoc.data();
        const nextAllowedWorkspaces = resolveAllowedWorkspaces(data.allowedWorkspaces);
        const nextDefaultWorkspace = resolveDefaultWorkspace(
          data.defaultWorkspace,
          nextAllowedWorkspaces
        );
        const workspacesSig = nextAllowedWorkspaces.join(',');
        const prevWorkspacesSig = resolveAllowedWorkspaces(
          realSessionCapabilities.allowedWorkspaces
        ).join(',');
        const prevDefaultWorkspace = resolveDefaultWorkspace(
          realSessionCapabilities.defaultWorkspace,
          resolveAllowedWorkspaces(realSessionCapabilities.allowedWorkspaces)
        );

        if (realSessionCapabilities.isBootstrapSession) {
          const nextStaffId = String(data.staffId || '');
          if (
            workspacesSig !== prevWorkspacesSig ||
            nextDefaultWorkspace !== prevDefaultWorkspace ||
            (nextStaffId && nextStaffId !== myStaffId)
          ) {
            setRealSessionCapabilities((prev) => ({
              ...prev,
              allowedWorkspaces: nextAllowedWorkspaces,
              defaultWorkspace: nextDefaultWorkspace,
              canAccessConfigTab: true,
              canViewCatalogs: true,
              canManageCatalogs: true,
              staffId: nextStaffId || prev.staffId,
            }));
            if (nextStaffId && nextStaffId !== myStaffId) {
              setMyStaffId(nextStaffId);
            }
            void apiFetch('/api/auth/session-context?refresh=1').catch(() => {});
          }
          return;
        }

        const nextIsActive = data.isActive === true;
        const nextRole = normalizeUserRole(data.role as LegacyUserRole);
        const nextStaffId = String(data.staffId || '');
        const nextAssignedStores =
          nextIsActive && canSelectMultipleStoresRole(nextRole)
            ? sanitizeStoreIds(data.assignedStoreIds)
            : [];
        const nextAssignedKiosks =
          nextIsActive && (nextRole === 'chain_manager' || nextRole === 'store_manager')
            ? sanitizeKioskIds(data.assignedKioskIds)
            : [];
        const nextCanAccessConfigTab = nextIsActive && canAccessConfigTabRole(nextRole);
        const nextCanManageCatalogs = nextIsActive && canManageCatalogRole(nextRole);
        const nextCanViewCatalogs =
          nextCanManageCatalogs ||
          (nextIsActive && resolveCanViewCatalogs(nextRole, data.canViewCatalogs));
        const nextCanManageSchedule = nextIsActive && isChainOperatorRole(nextRole);
        const nextCanScheduleOpenings =
          nextIsActive && resolveCanScheduleOpenings(nextRole, data.canScheduleOpenings);
        const nextCanManageTakeawayChain = nextIsActive && hasGlobalTakeawayAccessRole(nextRole);
        const nextCanManageAssignedKiosks =
          nextCanManageTakeawayChain ||
          Boolean(
            nextIsActive &&
              (nextRole === 'chain_manager' || nextRole === 'store_manager' || nextRole === 'shop_manager') &&
              (nextAssignedKiosks.length > 0 || nextAssignedStores.length > 0)
          );
        const nextCanManageUsers = nextIsActive && nextRole === 'admin';
        const nextCanCreateStaff = nextIsActive && canCreateStaffRole(nextRole);
        const nextCanApproveGoogleLink = nextIsActive && canApproveGoogleLinkRole(nextRole);
        const nextCanEditGoOpening = nextIsActive && canEditGoOpeningRole(nextRole);

        if (!nextIsActive) {
          setRealSessionCapabilities(DEFAULT_CAPABILITIES);
          setRoleSimulationState(null);
          setAdminDirectoryActive(false);
          setAuthGateState('inactive');
          void apiFetch('/api/auth/session-context?refresh=1').catch(() => {});
          return;
        }

        const storesSig = nextAssignedStores.join(',');
        const prevStoresSig = (realSessionCapabilities.assignedStoreIds || []).join(',');
        const kiosksSig = nextAssignedKiosks.join(',');
        const prevKiosksSig = realSessionCapabilities.assignedKioskIds.join(',');

        if (
          nextRole !== realSessionCapabilities.role ||
          workspacesSig !== prevWorkspacesSig ||
          nextDefaultWorkspace !== prevDefaultWorkspace ||
          nextCanAccessConfigTab !== realSessionCapabilities.canAccessConfigTab ||
          nextCanViewCatalogs !== Boolean(realSessionCapabilities.canViewCatalogs) ||
          nextCanManageCatalogs !== Boolean(realSessionCapabilities.canManageCatalogs) ||
          nextCanManageSchedule !== realSessionCapabilities.canManageSchedule ||
          nextCanScheduleOpenings !== realSessionCapabilities.canScheduleOpenings ||
          nextCanManageTakeawayChain !== realSessionCapabilities.canManageTakeawayChain ||
          nextCanManageAssignedKiosks !== realSessionCapabilities.canManageAssignedKiosks ||
          nextCanManageUsers !== realSessionCapabilities.canManageUsers ||
          nextCanCreateStaff !== realSessionCapabilities.canCreateStaff ||
          nextCanApproveGoogleLink !== realSessionCapabilities.canApproveGoogleLink ||
          nextCanEditGoOpening !== realSessionCapabilities.canEditGoOpening ||
          storesSig !== prevStoresSig ||
          kiosksSig !== prevKiosksSig ||
          (nextStaffId && nextStaffId !== myStaffId)
        ) {
          setRealSessionCapabilities((prev) => ({
            ...prev,
            isActive: true,
            role: nextRole,
            allowedWorkspaces: nextAllowedWorkspaces,
            defaultWorkspace: nextDefaultWorkspace,
            canAccessConfigTab: nextCanAccessConfigTab,
            canViewCatalogs: nextCanViewCatalogs,
            canManageCatalogs: nextCanManageCatalogs,
            canManageSchedule: nextCanManageSchedule,
            canScheduleOpenings: nextCanScheduleOpenings,
            canManageTakeawayChain: nextCanManageTakeawayChain,
            canManageAssignedKiosks: nextCanManageAssignedKiosks,
            assignedStoreIds: nextAssignedStores,
            assignedKioskIds: nextAssignedKiosks,
            canManageUsers: nextCanManageUsers,
            canCreateStaff: nextCanCreateStaff,
            canApproveGoogleLink: nextCanApproveGoogleLink,
            canEditGoOpening: nextCanEditGoOpening,
            staffId: nextStaffId || prev.staffId,
          }));
          if (nextStaffId && nextStaffId !== myStaffId) {
            setMyStaffId(nextStaffId);
          }
          void apiFetch('/api/auth/session-context?refresh=1').catch(() => {});
        }
      },
      () => {
        // Ignore transient member listener errors
      }
    );

    const unsubConversations = onSnapshot(
      query(
        collection(db, 'conversations'),
        where('memberUids', 'array-contains', uid),
        limit(100)
      ),
      (snap) => {
        const list = sortChatConversationsList(snap.docs.map(mapChatConversationDoc));
        if (!initialChatConvLoadedRef.current) {
          for (const conv of list) {
            const sig = conv.lastMessageId || conv.lastMessageAt || '';
            if (sig) lastConvMsgSigRef.current.set(conv.id, sig);
          }
          initialChatConvLoadedRef.current = true;
        } else {
          for (const conv of list) {
            const sig = conv.lastMessageId || conv.lastMessageAt || '';
            if (!sig) continue;
            const prevSig = lastConvMsgSigRef.current.get(conv.id) || '';
            if (prevSig !== sig) {
              lastConvMsgSigRef.current.set(conv.id, sig);
              const isPageHidden =
                typeof document !== 'undefined' && document.visibilityState === 'hidden';
              const shouldAlert =
                Boolean(conv.lastSenderUserId) &&
                conv.lastSenderUserId !== myStaffId &&
                (isPageHidden || activeChatConversationIdRef.current !== conv.id);
              if (shouldAlert) {
                const st = userChatStatesRef.current.find(
                  (s) => s.targetType === 'conversation' && s.targetId === conv.id
                );
                if (!st?.isMuted) {
                  const senderLabel = conv.lastSenderName || 'Thành viên';
                  const maskedTitle =
                    conv.kind === 'group'
                      ? conv.title
                        ? `${senderLabel} · ${conv.title}`
                        : senderLabel
                      : senderLabel;
                  const maskedBody =
                    conv.kind === 'group'
                      ? conv.channelMode === 'announcement'
                        ? 'Có thông báo mới trong kênh. Chạm để mở xem.'
                        : 'Có tin nhắn mới trong nhóm. Chạm để mở xem.'
                      : 'Bạn có tin nhắn mới. Chạm để mở xem.';

                  void triggerDeviceNotificationAlert('assigned', false);
                  if (!isPageHidden) {
                    pushToast({
                      title: maskedTitle,
                      message: maskedBody,
                      tone: 'info',
                    });
                  }

                  if (
                    isPageHidden &&
                    typeof Notification !== 'undefined' &&
                    Notification.permission === 'granted'
                  ) {
                    const tag = conv.lastMessageId
                      ? `hcn-chat-${conv.id}-${conv.lastMessageId}`
                      : `hcn-chat-${conv.id}-${Date.now().toString(36)}`;
                    const notifOptions = {
                      body: maskedBody,
                      icon: '/pwa-192x192.png',
                      badge: '/pwa-badge-96x96.png',
                      tag,
                      renotify: true,
                      silent: false,
                      requireInteraction: false,
                      vibrate: getVibrationPattern(resolveNotificationTone('assigned', false)),
                      data: {
                        url: `/?tab=messages&convId=${encodeURIComponent(conv.id)}`,
                        convId: conv.id,
                      },
                    } as NotificationOptions & { vibrate?: number[]; renotify?: boolean };

                    if ('serviceWorker' in navigator) {
                      void navigator.serviceWorker.ready
                        .then((reg) => reg.showNotification(maskedTitle, notifOptions))
                        .catch(() => {
                          try {
                            new Notification(maskedTitle, { body: maskedBody, tag });
                          } catch {
                            // Ignore browser notification limits
                          }
                        });
                    } else {
                      try {
                        new Notification(maskedTitle, { body: maskedBody, tag });
                      } catch {
                        // Ignore iframe notification limits
                      }
                    }
                  }
                }
              }
            }
          }
        }
        setChatConversations(list);
      },
      (err) => {
        reportNonFatalSyncError(err, OperationType.LIST, 'conversations', 'hội thoại');
      }
    );

    const unsubUserChatStates = onSnapshot(
      query(collection(db, 'userChatStates'), where('uid', '==', uid), limit(150)),
      (snap) => {
        setUserChatStates(snap.docs.map(mapUserChatStateDoc));
      },
      (err) => {
        reportNonFatalSyncError(err, OperationType.LIST, 'userChatStates', 'trạng thái tin nhắn');
      }
    );

    return () => {
      isDisposed = true;
      unsubProfiles();
      unsubStoreProfiles();
      unsubOpenings();
      unsubAssignments();
      unsubOwnAssignments();
      unsubNotifs();
      unsubDayOffs();
      unsubStores();
      unsubShiftCatalogs();
      unsubJobTitles();
      unsubLeaveTypes();
      unsubKiosks();
      unsubKioskShiftsPrimary();
      unsubKioskShiftsOwn();
      unsubKioskAttendancesPrimary();
      unsubKioskAttendancesOwn();
      unsubOpeningAttendancesPrimary();
      unsubOpeningAttendancesOwn();
      unsubAdjustmentsPrimary();
      unsubAdjustmentsOwn();
      unsubOvertimePrimary();
      unsubOvertimeOwn();
      unsubAvailPrimary();
      unsubAvailOwn();
      unsubConversations();
      unsubUserChatStates();
      unsubMember();
    };
  }, [
    firebaseUser,
    authGateState,
    myStaffId,
    realSessionCapabilities.isBootstrapSession,
    realSessionCapabilities.role,
    realSessionCapabilities.allowedWorkspaces,
    realSessionCapabilities.defaultWorkspace,
    realSessionCapabilities.canAccessConfigTab,
    realSessionCapabilities.canViewCatalogs,
    realSessionCapabilities.canManageCatalogs,
    realSessionCapabilities.canManageSchedule,
    realSessionCapabilities.canScheduleOpenings,
    realSessionCapabilities.canManageTakeawayChain,
    realSessionCapabilities.canManageAssignedKiosks,
    realSessionCapabilities.assignedStoreIds,
    realSessionCapabilities.assignedKioskIds,
    realSessionCapabilities.canManageUsers,
    realSessionCapabilities.canCreateStaff,
    realSessionCapabilities.canApproveGoogleLink,
    realSessionCapabilities.canEditGoOpening,
    isFullHistoryLoaded,
    historyCutoffYMD,
    historyCutoffMonth,
    pushToast,
    enqueuePopup,
    apiFetch,
  ]);

  // Screen-scoped listener: Kiosk Feedbacks (only mounted on Feedback / Checklist Audit / Manager Home-Tasks)
  useEffect(() => {
    if (!firebaseUser || authGateState !== 'ready' || !myStaffId || !activeSyncScopes.feedback) {
      return;
    }
    const shouldSyncTakeaway = Boolean(
      realSessionCapabilities.canManageUsers ||
        canManageAttendanceRecordsRole(realSessionCapabilities.role) ||
        resolveAllowedWorkspaces(realSessionCapabilities.allowedWorkspaces).includes('takeaway')
    );
    if (!shouldSyncTakeaway) {
      setKioskFeedbacks([]);
      return;
    }
    const uid = firebaseUser.uid;
    const isChainTakeaway = realSessionCapabilities.canManageTakeawayChain;
    const isScopedTakeawayMgr =
      !isChainTakeaway &&
      (realSessionCapabilities.role === 'chain_manager' ||
        realSessionCapabilities.role === 'store_manager');

    const mgrFbMap = new Map<string, KioskFeedback>();
    const ownFbMap = new Map<string, KioskFeedback>();
    const emitKioskFeedbacks = () => {
      const merged = new Map<string, KioskFeedback>(ownFbMap);
      for (const [id, fb] of mgrFbMap.entries()) merged.set(id, fb);
      setKioskFeedbacks(sortKioskFeedbacksList(Array.from(merged.values())));
    };

    const primaryFbQuery = isChainTakeaway
      ? isFullHistoryLoaded
        ? collection(db, 'kioskFeedbacks')
        : query(collection(db, 'kioskFeedbacks'), limit(150))
      : isScopedTakeawayMgr
      ? query(
          collection(db, 'kioskFeedbacks'),
          where('managerUids', 'array-contains', uid),
          ...(isFullHistoryLoaded ? [] : [limit(150)])
        )
      : query(
          collection(db, 'kioskFeedbacks'),
          where('userId', '==', myStaffId),
          ...(isFullHistoryLoaded ? [] : [limit(100)])
        );

    const unsubPrimary = onSnapshot(
      primaryFbQuery,
      (snap) => {
        mgrFbMap.clear();
        for (const d of snap.docs) mgrFbMap.set(d.id, mapKioskFeedbackDoc(d));
        emitKioskFeedbacks();
      },
      () => {}
    );

    const unsubOwn = isScopedTakeawayMgr
      ? onSnapshot(
          query(
            collection(db, 'kioskFeedbacks'),
            where('userId', '==', myStaffId),
            ...(isFullHistoryLoaded ? [] : [limit(100)])
          ),
          (snap) => {
            ownFbMap.clear();
            for (const d of snap.docs) ownFbMap.set(d.id, mapKioskFeedbackDoc(d));
            emitKioskFeedbacks();
          },
          () => {}
        )
      : () => {};

    return () => {
      unsubPrimary();
      unsubOwn();
    };
  }, [
    firebaseUser,
    authGateState,
    myStaffId,
    activeSyncScopes.feedback,
    realSessionCapabilities.canManageUsers,
    realSessionCapabilities.canManageTakeawayChain,
    realSessionCapabilities.role,
    realSessionCapabilities.allowedWorkspaces,
    isFullHistoryLoaded,
  ]);

  // Screen-scoped listener: Kiosk Shift Swaps (only mounted on Home / Tasks / Takeaway Attendance)
  useEffect(() => {
    if (!firebaseUser || authGateState !== 'ready' || !myStaffId || !activeSyncScopes.shiftSwaps) {
      return;
    }
    const shouldSyncTakeaway = Boolean(
      realSessionCapabilities.canManageUsers ||
        canManageAttendanceRecordsRole(realSessionCapabilities.role) ||
        resolveAllowedWorkspaces(realSessionCapabilities.allowedWorkspaces).includes('takeaway')
    );
    if (!shouldSyncTakeaway) {
      setKioskShiftSwaps([]);
      return;
    }
    const uid = firebaseUser.uid;
    const isGlobalTakeawayViewer = realSessionCapabilities.canManageTakeawayChain;
    const isScopedAttendanceMgr =
      !isGlobalTakeawayViewer && canManageAttendanceRecordsRole(realSessionCapabilities.role);

    const partSwapMap = new Map<string, KioskShiftSwapRequest>();
    const mgrSwapMap = new Map<string, KioskShiftSwapRequest>();
    const emitShiftSwaps = () => {
      const merged = new Map<string, KioskShiftSwapRequest>(partSwapMap);
      for (const [id, sw] of mgrSwapMap.entries()) merged.set(id, sw);
      setKioskShiftSwaps(sortKioskShiftSwapsList(Array.from(merged.values())));
    };

    const primarySwapQuery = isGlobalTakeawayViewer
      ? isFullHistoryLoaded
        ? collection(db, 'kioskShiftSwaps')
        : query(collection(db, 'kioskShiftSwaps'), where('workDate', '>=', historyCutoffYMD))
      : query(
          collection(db, 'kioskShiftSwaps'),
          where('participantUids', 'array-contains', uid),
          ...(isFullHistoryLoaded ? [] : [limit(150)])
        );

    const unsubPrimary = onSnapshot(
      primarySwapQuery,
      (snap) => {
        partSwapMap.clear();
        for (const d of snap.docs) partSwapMap.set(d.id, mapKioskShiftSwapDoc(d));
        emitShiftSwaps();
      },
      () => {}
    );

    const unsubMgr =
      !isGlobalTakeawayViewer && isScopedAttendanceMgr
        ? onSnapshot(
            query(
              collection(db, 'kioskShiftSwaps'),
              where('managerUids', 'array-contains', uid),
              ...(isFullHistoryLoaded ? [] : [limit(150)])
            ),
            (snap) => {
              mgrSwapMap.clear();
              for (const d of snap.docs) mgrSwapMap.set(d.id, mapKioskShiftSwapDoc(d));
              emitShiftSwaps();
            },
            () => {}
          )
        : () => {};

    return () => {
      unsubPrimary();
      unsubMgr();
    };
  }, [
    firebaseUser,
    authGateState,
    myStaffId,
    activeSyncScopes.shiftSwaps,
    realSessionCapabilities.canManageUsers,
    realSessionCapabilities.canManageTakeawayChain,
    realSessionCapabilities.role,
    realSessionCapabilities.allowedWorkspaces,
    isFullHistoryLoaded,
    historyCutoffYMD,
  ]);

  // Screen-scoped listener: Kiosk Checklist Submissions (only mounted on Checklist Audit / Attendance / Manager Home-Tasks)
  useEffect(() => {
    if (!firebaseUser || authGateState !== 'ready' || !myStaffId || !activeSyncScopes.checklistSubs) {
      return;
    }
    const shouldSyncTakeaway = Boolean(
      realSessionCapabilities.canManageUsers ||
        canManageAttendanceRecordsRole(realSessionCapabilities.role) ||
        resolveAllowedWorkspaces(realSessionCapabilities.allowedWorkspaces).includes('takeaway')
    );
    if (!shouldSyncTakeaway) {
      setKioskChecklistSubmissions([]);
      return;
    }
    const uid = firebaseUser.uid;
    const isGlobalTakeawayViewer = realSessionCapabilities.canManageTakeawayChain;
    const isScopedAttendanceMgr =
      !isGlobalTakeawayViewer && canManageAttendanceRecordsRole(realSessionCapabilities.role);

    const mgrChecklistSubMap = new Map<string, KioskChecklistSubmission>();
    const ownChecklistSubMap = new Map<string, KioskChecklistSubmission>();
    const emitChecklistSubmissions = () => {
      const merged = new Map<string, KioskChecklistSubmission>(ownChecklistSubMap);
      for (const [id, sub] of mgrChecklistSubMap.entries()) merged.set(id, sub);
      setKioskChecklistSubmissions(
        Array.from(merged.values()).sort(
          (a, b) => b.workDate.localeCompare(a.workDate) || b.submittedAt.localeCompare(a.submittedAt)
        )
      );
    };

    const primaryChecklistSubQuery = isGlobalTakeawayViewer
      ? isFullHistoryLoaded
        ? collection(db, 'kioskChecklistSubmissions')
        : query(collection(db, 'kioskChecklistSubmissions'), where('workDate', '>=', historyCutoffYMD))
      : isScopedAttendanceMgr
      ? query(
          collection(db, 'kioskChecklistSubmissions'),
          where('managerUids', 'array-contains', uid),
          ...(isFullHistoryLoaded ? [] : [limit(200)])
        )
      : query(
          collection(db, 'kioskChecklistSubmissions'),
          where('userId', '==', myStaffId),
          ...(isFullHistoryLoaded ? [] : [limit(150)])
        );

    const unsubPrimary = onSnapshot(
      primaryChecklistSubQuery,
      (snap) => {
        mgrChecklistSubMap.clear();
        for (const d of snap.docs) mgrChecklistSubMap.set(d.id, mapKioskChecklistSubmissionDoc(d));
        emitChecklistSubmissions();
      },
      () => {}
    );

    const unsubOwn = isScopedAttendanceMgr
      ? onSnapshot(
          query(
            collection(db, 'kioskChecklistSubmissions'),
            where('userId', '==', myStaffId),
            ...(isFullHistoryLoaded ? [] : [limit(150)])
          ),
          (snap) => {
            ownChecklistSubMap.clear();
            for (const d of snap.docs) ownChecklistSubMap.set(d.id, mapKioskChecklistSubmissionDoc(d));
            emitChecklistSubmissions();
          },
          () => {}
        )
      : () => {};

    return () => {
      unsubPrimary();
      unsubOwn();
    };
  }, [
    firebaseUser,
    authGateState,
    myStaffId,
    activeSyncScopes.checklistSubs,
    realSessionCapabilities.canManageUsers,
    realSessionCapabilities.canManageTakeawayChain,
    realSessionCapabilities.role,
    realSessionCapabilities.allowedWorkspaces,
    isFullHistoryLoaded,
    historyCutoffYMD,
  ]);

  // Screen-scoped listener: Salary Advance Requests (only mounted on Home / Tasks / Salary Advance / Payroll Estimate / My Salary)
  useEffect(() => {
    if (!firebaseUser || authGateState !== 'ready' || !myStaffId || !activeSyncScopes.salaryAdvance) {
      return;
    }
    const shouldSyncTakeaway = Boolean(
      realSessionCapabilities.canManageUsers ||
        canManageAttendanceRecordsRole(realSessionCapabilities.role) ||
        resolveAllowedWorkspaces(realSessionCapabilities.allowedWorkspaces).includes('takeaway')
    );
    const shouldSyncSalaryAdvance = Boolean(
      shouldSyncTakeaway || canApproveSalaryAdvanceRole(realSessionCapabilities.role)
    );
    if (!shouldSyncSalaryAdvance) {
      setSalaryAdvanceRequests([]);
      return;
    }
    const uid = firebaseUser.uid;
    const isGlobalTakeawayViewer = realSessionCapabilities.canManageTakeawayChain;
    const isScopedTakeawayMgr =
      !isGlobalTakeawayViewer &&
      (realSessionCapabilities.role === 'chain_manager' ||
        realSessionCapabilities.role === 'store_manager');

    const mgrAdvMap = new Map<string, SalaryAdvanceRequest>();
    const ownAdvMap = new Map<string, SalaryAdvanceRequest>();
    const emitSalaryAdvances = () => {
      const merged = new Map<string, SalaryAdvanceRequest>(ownAdvMap);
      for (const [id, adv] of mgrAdvMap.entries()) merged.set(id, adv);
      setSalaryAdvanceRequests(sortSalaryAdvancesList(Array.from(merged.values())));
    };

    const primaryAdvQuery = isGlobalTakeawayViewer
      ? isFullHistoryLoaded
        ? collection(db, 'salaryAdvanceRequests')
        : query(collection(db, 'salaryAdvanceRequests'), where('targetMonth', '>=', historyCutoffMonth))
      : isScopedTakeawayMgr
      ? query(
          collection(db, 'salaryAdvanceRequests'),
          where('managerUids', 'array-contains', uid),
          ...(isFullHistoryLoaded ? [] : [limit(150)])
        )
      : query(
          collection(db, 'salaryAdvanceRequests'),
          where('userId', '==', myStaffId),
          ...(isFullHistoryLoaded ? [] : [limit(100)])
        );

    const unsubPrimary = onSnapshot(
      primaryAdvQuery,
      (snap) => {
        mgrAdvMap.clear();
        for (const d of snap.docs) mgrAdvMap.set(d.id, mapSalaryAdvanceDoc(d));
        emitSalaryAdvances();
      },
      () => {}
    );

    const unsubOwn = isScopedTakeawayMgr
      ? onSnapshot(
          query(
            collection(db, 'salaryAdvanceRequests'),
            where('userId', '==', myStaffId),
            ...(isFullHistoryLoaded ? [] : [limit(100)])
          ),
          (snap) => {
            ownAdvMap.clear();
            for (const d of snap.docs) ownAdvMap.set(d.id, mapSalaryAdvanceDoc(d));
            emitSalaryAdvances();
          },
          () => {}
        )
      : () => {};

    return () => {
      unsubPrimary();
      unsubOwn();
    };
  }, [
    firebaseUser,
    authGateState,
    myStaffId,
    activeSyncScopes.salaryAdvance,
    realSessionCapabilities.canManageUsers,
    realSessionCapabilities.canManageTakeawayChain,
    realSessionCapabilities.role,
    realSessionCapabilities.allowedWorkspaces,
    isFullHistoryLoaded,
    historyCutoffMonth,
  ]);

  // Screen-scoped listener: Payroll Config, Rates, Entries & Live Periods (only mounted on Payroll Config / Payroll Estimate / My Salary)
  useEffect(() => {
    if (!firebaseUser || authGateState !== 'ready' || !myStaffId || !activeSyncScopes.payroll) {
      return;
    }
    let cancelled = false;
    const uid = firebaseUser.uid;
    const isGlobalTakeawayViewer = realSessionCapabilities.canManageTakeawayChain;
    const isScopedUnitMgr =
      !isGlobalTakeawayViewer && canManagePayrollConfigRole(realSessionCapabilities.role);
    const isAnyManager =
      realSessionCapabilities.role === 'admin' ||
      realSessionCapabilities.role === 'owner' ||
      realSessionCapabilities.role === 'chain_manager' ||
      realSessionCapabilities.role === 'store_manager' ||
      realSessionCapabilities.role === 'shop_manager';

    // One-time read for rarely changing payrollStandardDays
    void getDocs(collection(db, 'payrollStandardDays'))
      .then((snap) => {
        if (cancelled) return;
        setPayrollStandardDays(
          snap.docs
            .map(mapPayrollStandardDaysDoc)
            .sort((a, b) => b.year - a.year || a.scopeKey.localeCompare(b.scopeKey))
        );
      })
      .catch(() => {});

    const payrollScopeStores = resolveEffectiveUserStoreIds({
      assignedStoreIds: realSessionCapabilities.assignedStoreIds,
      storeId: currentUser?.storeId,
    });

    const mgrRatesMap = new Map<string, StaffPayrollRateConfig>();
    const storeRatesMap = new Map<string, StaffPayrollRateConfig>();
    const ownRatesMap = new Map<string, StaffPayrollRateConfig>();
    const emitPayrollRates = () => {
      const merged = new Map<string, StaffPayrollRateConfig>(ownRatesMap);
      for (const [id, item] of storeRatesMap.entries()) merged.set(id, item);
      for (const [id, item] of mgrRatesMap.entries()) merged.set(id, item);
      setStaffPayrollRates(Array.from(merged.values()));
    };

    const primaryRatesQuery = isGlobalTakeawayViewer
      ? collection(db, 'staffPayrollRates')
      : isScopedUnitMgr
      ? query(collection(db, 'staffPayrollRates'), where('managerUids', 'array-contains', uid))
      : query(collection(db, 'staffPayrollRates'), where('userId', '==', myStaffId));

    const unsubRatesPrimary = onSnapshot(
      primaryRatesQuery,
      (snap) => {
        mgrRatesMap.clear();
        for (const d of snap.docs) mgrRatesMap.set(d.id, mapStaffPayrollRateDoc(d));
        emitPayrollRates();
      },
      () => {}
    );

    const unsubRatesStore =
      isScopedUnitMgr &&
      (realSessionCapabilities.role === 'store_manager' ||
        realSessionCapabilities.role === 'shop_manager') &&
      payrollScopeStores.length > 0
        ? onSnapshot(
            query(
              collection(db, 'staffPayrollRates'),
              where('storeId', 'in', payrollScopeStores.slice(0, 10))
            ),
            (snap) => {
              storeRatesMap.clear();
              for (const d of snap.docs) storeRatesMap.set(d.id, mapStaffPayrollRateDoc(d));
              emitPayrollRates();
            },
            () => {}
          )
        : () => {};

    const unsubRatesOwn = isScopedUnitMgr
      ? onSnapshot(
          query(collection(db, 'staffPayrollRates'), where('userId', '==', myStaffId)),
          (snap) => {
            ownRatesMap.clear();
            for (const d of snap.docs) ownRatesMap.set(d.id, mapStaffPayrollRateDoc(d));
            emitPayrollRates();
          },
          () => {}
        )
      : () => {};

    const mgrEntriesMap = new Map<string, PayrollAdjustmentEntry>();
    const storeEntriesMap = new Map<string, PayrollAdjustmentEntry>();
    const ownEntriesMap = new Map<string, PayrollAdjustmentEntry>();
    const emitPayrollEntries = () => {
      const merged = new Map<string, PayrollAdjustmentEntry>(ownEntriesMap);
      for (const [id, item] of storeEntriesMap.entries()) merged.set(id, item);
      for (const [id, item] of mgrEntriesMap.entries()) merged.set(id, item);
      setPayrollEntries(sortPayrollEntriesList(Array.from(merged.values())));
    };

    const primaryEntriesQuery = isGlobalTakeawayViewer
      ? isFullHistoryLoaded
        ? collection(db, 'payrollEntries')
        : query(collection(db, 'payrollEntries'), where('targetMonth', '>=', historyCutoffMonth))
      : isScopedUnitMgr
      ? query(
          collection(db, 'payrollEntries'),
          where('managerUids', 'array-contains', uid),
          ...(isFullHistoryLoaded ? [] : [limit(300)])
        )
      : query(
          collection(db, 'payrollEntries'),
          where('userId', '==', myStaffId),
          ...(isFullHistoryLoaded ? [] : [limit(150)])
        );

    const unsubEntriesPrimary = onSnapshot(
      primaryEntriesQuery,
      (snap) => {
        mgrEntriesMap.clear();
        for (const d of snap.docs) mgrEntriesMap.set(d.id, mapPayrollEntryDoc(d));
        emitPayrollEntries();
      },
      () => {}
    );

    const unsubEntriesStore =
      isScopedUnitMgr &&
      (realSessionCapabilities.role === 'store_manager' ||
        realSessionCapabilities.role === 'shop_manager') &&
      payrollScopeStores.length > 0
        ? onSnapshot(
            query(
              collection(db, 'payrollEntries'),
              where('storeId', 'in', payrollScopeStores.slice(0, 10)),
              ...(isFullHistoryLoaded ? [] : [limit(300)])
            ),
            (snap) => {
              storeEntriesMap.clear();
              for (const d of snap.docs) storeEntriesMap.set(d.id, mapPayrollEntryDoc(d));
              emitPayrollEntries();
            },
            () => {}
          )
        : () => {};

    const unsubEntriesOwn = isScopedUnitMgr
      ? onSnapshot(
          query(
            collection(db, 'payrollEntries'),
            where('userId', '==', myStaffId),
            ...(isFullHistoryLoaded ? [] : [limit(150)])
          ),
          (snap) => {
            ownEntriesMap.clear();
            for (const d of snap.docs) ownEntriesMap.set(d.id, mapPayrollEntryDoc(d));
            emitPayrollEntries();
          },
          () => {}
        )
      : () => {};

    const periodsQuery = isAnyManager
      ? collection(db, 'payrollPeriods')
      : query(
          collection(db, 'payrollPeriods'),
          where(
            'storeId',
            'in',
            Array.from(new Set(['unassigned', ...payrollScopeStores])).slice(0, 10)
          )
        );

    const unsubPeriods = onSnapshot(
      periodsQuery,
      (snap) => {
        setPayrollPeriods(sortPayrollPeriodsList(snap.docs.map(mapPayrollPeriodDoc)));
      },
      () => {}
    );

    return () => {
      cancelled = true;
      unsubRatesPrimary();
      unsubRatesStore();
      unsubRatesOwn();
      unsubEntriesPrimary();
      unsubEntriesStore();
      unsubEntriesOwn();
      unsubPeriods();
    };
  }, [
    firebaseUser,
    authGateState,
    myStaffId,
    activeSyncScopes.payroll,
    realSessionCapabilities.canManageTakeawayChain,
    realSessionCapabilities.role,
    realSessionCapabilities.assignedStoreIds,
    currentUser?.storeId,
    isFullHistoryLoaded,
    historyCutoffMonth,
  ]);

  // One-time scoped read for payrollPeriods (lock checks across attendance/home/advance) without tearing down core listeners when currentUser.storeId resolves
  useEffect(() => {
    if (!firebaseUser || authGateState !== 'ready' || activeSyncScopes.payroll) return;
    let cancelled = false;
    const isAnyManager =
      realSessionCapabilities.role === 'admin' ||
      realSessionCapabilities.role === 'owner' ||
      realSessionCapabilities.role === 'chain_manager' ||
      realSessionCapabilities.role === 'store_manager' ||
      realSessionCapabilities.role === 'shop_manager';
    const staffEffectiveStoresForPeriods = resolveEffectiveUserStoreIds({
      assignedStoreIds: realSessionCapabilities.assignedStoreIds,
      storeId: currentUser?.storeId,
    });
    const initialPayrollPeriodsQuery = isAnyManager
      ? collection(db, 'payrollPeriods')
      : query(
          collection(db, 'payrollPeriods'),
          where(
            'storeId',
            'in',
            Array.from(new Set(['unassigned', ...staffEffectiveStoresForPeriods])).slice(0, 10)
          )
        );
    void getDocs(initialPayrollPeriodsQuery)
      .then((snap) => {
        if (cancelled) return;
        setPayrollPeriods(sortPayrollPeriodsList(snap.docs.map(mapPayrollPeriodDoc)));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [
    firebaseUser,
    authGateState,
    activeSyncScopes.payroll,
    realSessionCapabilities.role,
    realSessionCapabilities.assignedStoreIds,
    currentUser?.storeId,
  ]);

  // Screen-scoped listener: Official Payslips (mounted on Home / My Salary / Payroll Estimate)
  useEffect(() => {
    if (
      !firebaseUser ||
      authGateState !== 'ready' ||
      !myStaffId ||
      !activeSyncScopes.officialPayslips
    ) {
      return;
    }
    const uid = firebaseUser.uid;
    const isGlobalTakeawayViewer = realSessionCapabilities.canManageTakeawayChain;
    const isScopedUnitMgr =
      !isGlobalTakeawayViewer && canManagePayrollConfigRole(realSessionCapabilities.role);

    const mgrPayslipsMap = new Map<string, OfficialPayslip>();
    const ownPayslipsMap = new Map<string, OfficialPayslip>();
    const emitOfficialPayslips = () => {
      const merged = new Map<string, OfficialPayslip>(ownPayslipsMap);
      for (const [id, item] of mgrPayslipsMap.entries()) merged.set(id, item);
      setOfficialPayslips(sortOfficialPayslipsList(Array.from(merged.values())));
    };

    const primaryPayslipsQuery = isGlobalTakeawayViewer
      ? isFullHistoryLoaded
        ? collection(db, 'officialPayslips')
        : query(collection(db, 'officialPayslips'), where('targetMonth', '>=', historyCutoffMonth))
      : isScopedUnitMgr
      ? query(
          collection(db, 'officialPayslips'),
          where('managerUids', 'array-contains', uid),
          ...(isFullHistoryLoaded ? [] : [limit(150)])
        )
      : query(
          collection(db, 'officialPayslips'),
          where('userId', '==', myStaffId),
          ...(isFullHistoryLoaded ? [] : [limit(60)])
        );

    const unsubPrimary = onSnapshot(
      primaryPayslipsQuery,
      (snap) => {
        mgrPayslipsMap.clear();
        for (const d of snap.docs) mgrPayslipsMap.set(d.id, mapOfficialPayslipDoc(d));
        emitOfficialPayslips();
      },
      () => {}
    );

    const unsubOwn = isScopedUnitMgr
      ? onSnapshot(
          query(
            collection(db, 'officialPayslips'),
            where('userId', '==', myStaffId),
            ...(isFullHistoryLoaded ? [] : [limit(60)])
          ),
          (snap) => {
            ownPayslipsMap.clear();
            for (const d of snap.docs) ownPayslipsMap.set(d.id, mapOfficialPayslipDoc(d));
            emitOfficialPayslips();
          },
          () => {}
        )
      : () => {};

    return () => {
      unsubPrimary();
      unsubOwn();
    };
  }, [
    firebaseUser,
    authGateState,
    myStaffId,
    activeSyncScopes.officialPayslips,
    realSessionCapabilities.canManageTakeawayChain,
    realSessionCapabilities.role,
    isFullHistoryLoaded,
    historyCutoffMonth,
  ]);

  // Scoped real-time chatBroadcasts listener matching Firestore allow list predicates
  useEffect(() => {
    if (!firebaseUser || authGateState !== 'ready' || !myStaffId) {
      setChatBroadcasts([]);
      initialBroadcastLoadedRef.current = false;
      seenBroadcastIdsRef.current = new Set();
      return;
    }

    const uid = firebaseUser.uid;
    const effectiveRole = realSessionCapabilities.role;
    const effectiveStores = resolveEffectiveUserStoreIds({
      assignedStoreIds: realSessionCapabilities.assignedStoreIds,
      storeId: currentUser?.storeId,
    });
    const effectiveKiosks = realSessionCapabilities.assignedKioskIds;
    const myDepartment = clampString(currentUser?.department || '', 120);
    const isGlobalBroadcastReader =
      effectiveRole === 'admin' ||
      effectiveRole === 'owner' ||
      (effectiveRole === 'chain_manager' &&
        effectiveStores.length === 0 &&
        effectiveKiosks.length === 0);

    const kioskStoreLookup = new Map<string, string>(
      takeawayKiosks.map((k) => [k.id, k.storeId || ''])
    );
    const bucketMap = new Map<string, Map<string, ChatBroadcast>>();
    initialBroadcastLoadedRef.current = false;
    seenBroadcastIdsRef.current = new Set();

    const emitBroadcasts = (markInitialReady: boolean) => {
      const merged = new Map<string, ChatBroadcast>();
      for (const bucket of bucketMap.values()) {
        for (const [id, item] of bucket.entries()) {
          merged.set(id, item);
        }
      }
      const filtered = Array.from(merged.values()).filter((item) =>
        canActorViewChatBroadcast({
          actorRole: effectiveRole,
          actorUid: uid,
          actorAssignedStoreIds: effectiveStores,
          actorAssignedKioskIds: effectiveKiosks,
          actorDepartment: myDepartment,
          kioskStoreMap: kioskStoreLookup,
          broadcast: item,
        })
      );
      const sorted = sortChatBroadcastsList(filtered);

      if (!initialBroadcastLoadedRef.current) {
        for (const item of sorted) {
          seenBroadcastIdsRef.current.add(item.id);
        }
        if (markInitialReady) {
          initialBroadcastLoadedRef.current = true;
        }
      } else {
        const inboxState = userChatStatesRef.current.find(
          (s) => s.targetType === 'broadcast_inbox' && s.targetId === 'global'
        );
        const isMuted = Boolean(inboxState?.isMuted);
        const isPageHidden =
          typeof document !== 'undefined' && document.visibilityState === 'hidden';
        for (const item of sorted) {
          if (!seenBroadcastIdsRef.current.has(item.id)) {
            seenBroadcastIdsRef.current.add(item.id);
            if (item.senderUid !== uid && !isMuted) {
              const isImportant = item.priority === 'important';
              const senderLabel = item.senderName || 'Quản lý';
              const maskedTitle = `${isImportant ? '[Quan trọng] ' : ''}Thông báo từ ${senderLabel}`;
              const maskedBody = 'Bạn có thông báo mới. Chạm để mở xem.';

              void triggerDeviceNotificationAlert('assigned', isImportant);
              if (!isPageHidden) {
                pushToast({
                  title: maskedTitle,
                  message: maskedBody,
                  tone: isImportant ? 'warning' : 'info',
                });
              }

              if (
                isPageHidden &&
                typeof Notification !== 'undefined' &&
                Notification.permission === 'granted'
              ) {
                const tag = `hcn-bcast-${item.id}`;
                const notifOptions = {
                  body: maskedBody,
                  icon: '/pwa-192x192.png',
                  badge: '/pwa-badge-96x96.png',
                  tag,
                  renotify: true,
                  silent: false,
                  requireInteraction: isImportant,
                  vibrate: getVibrationPattern(resolveNotificationTone('assigned', isImportant)),
                  data: {
                    url: `/?tab=messages&channel=broadcast&broadcastId=${encodeURIComponent(item.id)}`,
                    channel: 'broadcast',
                    broadcastId: item.id,
                  },
                } as NotificationOptions & { vibrate?: number[]; renotify?: boolean };

                if ('serviceWorker' in navigator) {
                  void navigator.serviceWorker.ready
                    .then((reg) => reg.showNotification(maskedTitle, notifOptions))
                    .catch(() => {
                      try {
                        new Notification(maskedTitle, { body: maskedBody, tag });
                      } catch {
                        // Ignore browser notification limits
                      }
                    });
                } else {
                  try {
                    new Notification(maskedTitle, { body: maskedBody, tag });
                  } catch {
                    // Ignore iframe notification limits
                  }
                }
              }
            }
          }
        }
      }

      setChatBroadcasts(sorted);
    };

    const unsubs: Array<() => void> = [];

    if (isGlobalBroadcastReader) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'chatBroadcasts'), orderBy('createdAt', 'desc'), limit(80)),
          (snap) => {
            const m = new Map<string, ChatBroadcast>();
            for (const d of snap.docs) m.set(d.id, mapChatBroadcastDoc(d));
            bucketMap.set('global', m);
            emitBroadcasts(true);
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.LIST, 'chatBroadcasts');
            } catch (wrapped) {
              console.error(wrapped);
            }
          }
        )
      );
    } else {
      const queries: Array<{ key: string; q: Query<DocumentData> }> = [
        {
          key: 'all_chain',
          q: query(
            collection(db, 'chatBroadcasts'),
            where('targetScope', 'in', ['all', 'chain']),
            limit(80)
          ),
        },
        {
          key: 'own_sender',
          q: query(collection(db, 'chatBroadcasts'), where('senderUid', '==', uid), limit(60)),
        },
      ];

      for (let i = 0; i < effectiveStores.length; i += 10) {
        const chunk = effectiveStores.slice(i, i + 10);
        if (chunk.length > 0) {
          queries.push({
            key: `stores_${i}`,
            q: query(
              collection(db, 'chatBroadcasts'),
              where('targetStoreId', 'in', chunk),
              limit(80)
            ),
          });
        }
      }

      for (let i = 0; i < effectiveKiosks.length; i += 10) {
        const chunk = effectiveKiosks.slice(i, i + 10);
        if (chunk.length > 0) {
          queries.push({
            key: `kiosks_${i}`,
            q: query(
              collection(db, 'chatBroadcasts'),
              where('targetKioskId', 'in', chunk),
              limit(80)
            ),
          });
        }
      }

      if (myDepartment) {
        queries.push({
          key: 'dept',
          q: query(
            collection(db, 'chatBroadcasts'),
            where('targetDepartment', '==', myDepartment),
            limit(80)
          ),
        });
      }

      const settledKeys = new Set<string>();
      for (const entry of queries) {
        unsubs.push(
          onSnapshot(
            entry.q,
            (snap) => {
              const m = new Map<string, ChatBroadcast>();
              for (const d of snap.docs) m.set(d.id, mapChatBroadcastDoc(d));
              bucketMap.set(entry.key, m);
              settledKeys.add(entry.key);
              emitBroadcasts(settledKeys.size >= queries.length);
            },
            () => {
              settledKeys.add(entry.key);
            }
          )
        );
      }
    }

    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [
    firebaseUser,
    authGateState,
    myStaffId,
    realSessionCapabilities.role,
    realSessionCapabilities.assignedStoreIds,
    realSessionCapabilities.assignedKioskIds,
    currentUser?.storeId,
    currentUser?.department,
    takeawayKiosks,
    pushToast,
  ]);

  // Paginated active conversation messages real-time listener (latest 50 + Load More cursor)
  const hasActiveChatMembership = Boolean(
    activeChatConversationId &&
      chatConversations.some((c) => c.id === activeChatConversationId)
  );
  useEffect(() => {
    if (
      !firebaseUser ||
      authGateState !== 'ready' ||
      !activeChatConversationId ||
      !hasActiveChatMembership
    ) {
      setChatMessages([]);
      return;
    }

    let disposed = false;
    setOlderChatMessages([]);
    lastChatMsgDocRef.current = null;
    chatMsgsIndexedRef.current = true;
    let activeUnsub = () => {};

    const attachMessagesListener = (useDeterministicTieBreaker: boolean) => {
      if (disposed) return;
      chatMsgsIndexedRef.current = useDeterministicTieBreaker;
      const msgsRef = collection(db, 'conversations', activeChatConversationId, 'messages');
      const msgsQuery = useDeterministicTieBreaker
        ? query(
            msgsRef,
            orderBy('createdAt', 'desc'),
            orderBy(documentId(), 'desc'),
            limit(CHAT_MESSAGES_PAGE_SIZE)
          )
        : query(msgsRef, orderBy('createdAt', 'desc'), limit(CHAT_MESSAGES_PAGE_SIZE));

      activeUnsub = onSnapshot(
        msgsQuery,
        (snap) => {
          if (disposed) return;
          lastChatMsgDocRef.current = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
          setChatMessagesHasMore(snap.docs.length >= CHAT_MESSAGES_PAGE_SIZE);
          setLiveChatMessages(
            sortChatMessagesList(
              snap.docs.map((d) => mapChatMessageDoc(d, activeChatConversationId))
            )
          );
        },
        (err) => {
          if (useDeterministicTieBreaker && isIndexMissingError(err)) {
            activeUnsub();
            attachMessagesListener(false);
            return;
          }
          try {
            handleFirestoreError(
              err,
              OperationType.LIST,
              `conversations/${activeChatConversationId}/messages`
            );
          } catch (wrapped) {
            console.error(wrapped);
            pushToast({
              title: 'Lỗi đồng bộ tin nhắn',
              message: 'Không thể tải danh sách tin nhắn. Vui lòng thử tải lại cuộc trò chuyện.',
              tone: 'error',
            });
          }
        }
      );
    };

    attachMessagesListener(true);

    return () => {
      disposed = true;
      activeUnsub();
    };
  }, [firebaseUser, authGateState, activeChatConversationId, hasActiveChatMembership, setChatMessages]);

  // Hydrate cloud reminderSchedules, sentReminders & pushDevices into server reminder store once per session
  const hydratedUidRef = useRef<string | null>(null);
  useEffect(() => {
    if (!firebaseUser || authGateState !== 'ready') {
      hydratedUidRef.current = null;
      return;
    }
    if (hydratedUidRef.current === firebaseUser.uid) return;
    hydratedUidRef.current = firebaseUser.uid;
    void apiFetch('/api/reminders/hydrate', { method: 'POST' }).catch(() => {});
  }, [firebaseUser, authGateState, apiFetch]);

  const canViewAnyAuditLogs = Boolean(
    realSessionCapabilities.canApproveGoogleLink ||
      realSessionCapabilities.canCreateStaff ||
      realSessionCapabilities.canScheduleOpenings ||
      realSessionCapabilities.canManageTakeawayChain ||
      realSessionCapabilities.canManageAssignedKiosks ||
      realSessionCapabilities.role === 'shop_manager'
  );

  const auditDaysParam: number | 'all' =
    auditTimeframe === 'all'
      ? 'all'
      : auditTimeframe === '365d'
      ? 365
      : auditTimeframe === '180d'
      ? 180
      : 90;

  // Screen-scoped dual-source audit log loader (only active when Audit/Config/Kiosks/Opening detail is open; 100 docs/page)
  useEffect(() => {
    if (!firebaseUser || authGateState !== 'ready' || !canViewAnyAuditLogs || !activeSyncScopes.auditLogs) {
      return;
    }

    let cancelled = false;
    setOlderFirestoreAuditLogs([]);
    lastAuditDocRef.current = null;

    void apiFetch<{ logs?: AuditLogEntry[]; hasMore?: boolean }>(
      `/api/audit/logs?days=${auditDaysParam}&limit=${AUDIT_LOGS_PAGE_SIZE}`
    )
      .then((resp) => {
        if (cancelled) return;
        if (Array.isArray(resp?.logs)) {
          setServerAuditLogs(sortAuditLogsList(resp.logs));
        }
        setServerAuditHasMore(Boolean(resp?.hasMore));
      })
      .catch(() => {});

    const normalizedRole = normalizeUserRole(realSessionCapabilities.role);
    const canViewAllFirestoreAudit = Boolean(
      normalizedRole === 'owner' || normalizedRole === 'admin'
    );

    let activeAuditUnsub = () => {};

    const attachAuditListener = (useIndexedOrder: boolean) => {
      if (cancelled) return;
      const firestoreAuditQuery = canViewAllFirestoreAudit
        ? auditDaysParam === 'all'
          ? useIndexedOrder
            ? query(
                collection(db, 'auditLogs'),
                orderBy('createdAt', 'desc'),
                orderBy(documentId(), 'desc'),
                limit(AUDIT_LOGS_PAGE_SIZE)
              )
            : query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(AUDIT_LOGS_PAGE_SIZE))
          : useIndexedOrder
          ? query(
              collection(db, 'auditLogs'),
              where(
                'createdAt',
                '>=',
                Timestamp.fromDate(new Date(Date.now() - auditDaysParam * 86_400_000))
              ),
              orderBy('createdAt', 'desc'),
              orderBy(documentId(), 'desc'),
              limit(AUDIT_LOGS_PAGE_SIZE)
            )
          : query(
              collection(db, 'auditLogs'),
              where(
                'createdAt',
                '>=',
                Timestamp.fromDate(new Date(Date.now() - auditDaysParam * 86_400_000))
              ),
              orderBy('createdAt', 'desc'),
              limit(AUDIT_LOGS_PAGE_SIZE)
            )
        : useIndexedOrder
        ? query(
            collection(db, 'auditLogs'),
            where('actorUid', '==', firebaseUser.uid),
            orderBy('createdAt', 'desc'),
            orderBy(documentId(), 'desc'),
            limit(AUDIT_LOGS_PAGE_SIZE)
          )
        : query(
            collection(db, 'auditLogs'),
            where('actorUid', '==', firebaseUser.uid),
            limit(AUDIT_LOGS_PAGE_SIZE)
          );

      activeAuditUnsub = onSnapshot(
        firestoreAuditQuery,
        (snap) => {
          if (cancelled) return;
          lastAuditDocRef.current = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
          setLegacyAuditLogs(sortAuditLogsList(snap.docs.map(mapAuditLogDoc)));
          setFirestoreAuditHasMore(
            (canViewAllFirestoreAudit || useIndexedOrder) && snap.docs.length >= AUDIT_LOGS_PAGE_SIZE
          );
        },
        (err) => {
          if (useIndexedOrder && isIndexMissingError(err)) {
            activeAuditUnsub();
            attachAuditListener(false);
          }
        }
      );
    };

    attachAuditListener(true);

    return () => {
      cancelled = true;
      activeAuditUnsub();
    };
  }, [
    firebaseUser,
    authGateState,
    canViewAnyAuditLogs,
    activeSyncScopes.auditLogs,
    auditDaysParam,
    realSessionCapabilities.canApproveGoogleLink,
    realSessionCapabilities.role,
    apiFetch,
  ]);

  // Real-time self private profile listener (phone & birthDate)
  useEffect(() => {
    if (!firebaseUser || authGateState !== 'ready' || !myStaffId) {
      setSelfPrivateInfo(null);
      return;
    }
    const unsubSelfPrivate = onSnapshot(
      doc(db, 'staffPrivate', myStaffId),
      (snap) => {
        if (!snap.exists()) {
          setSelfPrivateInfo(null);
          return;
        }
        const data = snap.data();
        setSelfPrivateInfo({
          staffId: snap.id,
          phone: String(data.phone || ''),
          email: String(data.email || ''),
          birthDate: String(data.birthDate || ''),
          linkedUid: String(data.linkedUid || ''),
        });
      },
      () => {
        setSelfPrivateInfo(null);
      }
    );
    return () => {
      unsubSelfPrivate();
    };
  }, [firebaseUser, authGateState, myStaffId]);

  // Lazy-load staffPrivate (Admin only) & joinRequests (Admin, Owner, Chain Manager)
  useEffect(() => {
    if (
      !firebaseUser ||
      authGateState !== 'ready' ||
      !adminDirectoryActive ||
      (!realSessionCapabilities.canApproveGoogleLink && !realSessionCapabilities.canCreateStaff)
    ) {
      setStaffPrivateMap({});
      setJoinRequests([]);
      return;
    }

    let unsubPrivate = () => {};
    let unsubJoinRequests = () => {};
    const isFullAdminSession = isFullAdminRole(realSessionCapabilities.role);

    if (isFullAdminSession) {
      unsubPrivate = onSnapshot(
        collection(db, 'staffPrivate'),
        (snap) => {
          const map: Record<string, RawPrivateInfo> = {};
          for (const d of snap.docs) {
            const data = d.data();
            map[d.id] = {
              staffId: d.id,
              phone: String(data.phone || ''),
              email: String(data.email || ''),
              birthDate: String(data.birthDate || ''),
              linkedUid: String(data.linkedUid || ''),
            };
          }
          setStaffPrivateMap(map);
        },
        (err) => {
          setStaffPrivateMap({});
          reportNonFatalSyncError(err, OperationType.LIST, 'staffPrivate', 'thông tin liên hệ nội bộ');
        }
      );
    } else {
      setStaffPrivateMap({});
    }

    if (realSessionCapabilities.canApproveGoogleLink) {
      unsubJoinRequests = onSnapshot(
        collection(db, 'joinRequests'),
        (snap) => {
          const reqs = snap.docs.map(mapJoinRequestDoc).filter((r) => r.status === 'pending');
          setJoinRequests(reqs);
        },
        (err) => {
          setJoinRequests([]);
          reportNonFatalSyncError(err, OperationType.LIST, 'joinRequests', 'yêu cầu liên kết Google');
        }
      );
    } else {
      setJoinRequests([]);
    }

    return () => {
      unsubPrivate();
      unsubJoinRequests();
      setStaffPrivateMap({});
      setJoinRequests([]);
    };
  }, [
    firebaseUser,
    authGateState,
    realSessionCapabilities.role,
    realSessionCapabilities.canApproveGoogleLink,
    realSessionCapabilities.canCreateStaff,
    adminDirectoryActive,
  ]);

  // Sync active openings & per-date staff assignments (excluding busy staff) to server + Firestore reminderSchedules
  const lastReminderCloudSigRef = useRef<string>('');
  useEffect(() => {
    if (!firebaseUser) {
      lastReminderCloudSigRef.current = '';
      return;
    }
    try {
      lastReminderCloudSigRef.current =
        window.localStorage.getItem(`${REMINDER_SIG_STORAGE_PREFIX}${firebaseUser.uid}`) || '';
    } catch {
      lastReminderCloudSigRef.current = '';
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (!firebaseUser || authGateState !== 'ready' || !openingsLoaded || !assignmentsLoaded) return;
    if (!realSessionCapabilities.canScheduleOpenings) return;

    const timer = window.setTimeout(() => {
      const payload = buildReminderSchedulePayload(openings, assignments);

      void apiFetch('/api/reminders/sync', {
        method: 'POST',
        body: JSON.stringify({ openings: payload, replaceAll: true }),
      }).catch(() => {});

      const cloudSig = JSON.stringify({ payload, teamUids: activeTeamUids });
      if (cloudSig !== lastReminderCloudSigRef.current) {
        lastReminderCloudSigRef.current = cloudSig;
        void (async () => {
          try {
            const validIds = new Set(payload.map((p) => p.id));
            const existingSnap = await getDocs(collection(db, 'reminderSchedules')).catch(() => null);
            const staleIds = existingSnap
              ? existingSnap.docs.map((d) => d.id).filter((id) => !validIds.has(id))
              : [];

            const ops: Array<(batch: WriteBatch) => void> = [
              ...staleIds.map(
                (id) => (batch: WriteBatch) => {
                  batch.delete(doc(db, 'reminderSchedules', id));
                }
              ),
              ...payload.map((item) => (batch: WriteBatch) => {
                const boundedPerDate: Record<string, string[]> = {};
                for (const [dateKey, staffList] of Object.entries(item.perDateStaff).slice(0, 120)) {
                  boundedPerDate[dateKey] = staffList.slice(0, 100);
                }
                batch.set(doc(db, 'reminderSchedules', item.id), {
                  id: item.id,
                  openingId: item.id,
                  customerName: clampString(item.customerName, 160),
                  locationName: clampString(item.locationName, 160),
                  address: clampString(item.address, 400),
                  startDate: item.startDate,
                  endDate: item.endDate,
                  status: item.status,
                  recipientStaffIds: item.recipientStaffIds.slice(0, 100),
                  perDateStaff: boundedPerDate,
                  teamUids: activeTeamUids,
                  updatedAt: serverTimestamp(),
                });
              }),
            ];

            await commitInChunks(ops);
            try {
              window.localStorage.setItem(
                `${REMINDER_SIG_STORAGE_PREFIX}${firebaseUser.uid}`,
                cloudSig
              );
            } catch {
              // Ignore storage quota errors
            }
          } catch {
            lastReminderCloudSigRef.current = '';
          }
        })();
      }
    }, 600);

    return () => window.clearTimeout(timer);
  }, [
    firebaseUser,
    authGateState,
    openingsLoaded,
    assignmentsLoaded,
    realSessionCapabilities.canScheduleOpenings,
    openings,
    assignments,
    activeTeamUids,
    apiFetch,
  ]);

  const loginWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const submitJoinRequest = useCallback(
    async (details?: { displayName?: string; phone?: string; note?: string }) => {
      const user = auth.currentUser;
      if (!user || !user.email) return;
      const displayName = clampString(
        details?.displayName || user.displayName || user.email.split('@')[0],
        120
      );
      const phone = clampString(details?.phone || '', 40);
      const note = clampString(details?.note || '', 200);
      try {
        await setDoc(doc(db, 'joinRequests', user.uid), {
          uid: user.uid,
          email: user.email.toLowerCase(),
          displayName,
          phone,
          note,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setJoinRequestStatus('pending');
        pushToast({
          title: 'Đã gửi yêu cầu kích hoạt',
          message: 'Quản trị viên sẽ duyệt tài khoản và cấp vai trò cho bạn.',
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `joinRequests/${user.uid}`);
      }
    },
    [pushToast]
  );

  const logout = useCallback(async () => {
    const uid = auth.currentUser?.uid || firebaseUser?.uid;
    if (uid) {
      try {
        window.sessionStorage.removeItem(`${ROLE_SIM_STORAGE_PREFIX}${uid}`);
      } catch {
        // Ignore storage errors
      }
    }
    purgeLegacyBrowserCaches();
    setAdminDirectoryActive(false);
    setActiveSyncScopesState(DEFAULT_SYNC_SCOPES);
    setRoleSimulationState(null);
    setRealSessionCapabilities(DEFAULT_CAPABILITIES);
    setStaffPrivateMap({});
    setSelfPrivateInfo(null);
    setJoinRequests([]);
    setServerAuditLogs([]);
    setLegacyAuditLogs([]);
    setOlderFirestoreAuditLogs([]);
    lastAuditDocRef.current = null;
    setServerAuditHasMore(false);
    setFirestoreAuditHasMore(false);
    setAuditLoadingMore(false);
    setAuditTimeframe('90d');
    setNotifications([]);
    setNotificationsLoadingMore(false);
    setStores([]);
    setStoresLoaded(false);
    setTakeawayKiosks([]);
    setKioskShifts([]);
    setKioskAttendances([]);
    setKioskFeedbacks([]);
    setStaffCodeConfig({ ...DEFAULT_STAFF_CODE_CONFIG });
    setAttendanceAdjustmentRequests([]);
    setOvertimeRequests([]);
    setSalaryAdvanceRequests([]);
    setPayrollStandardDays([]);
    setStaffPayrollRates([]);
    setPayrollEntries([]);
    setKioskShiftSwaps([]);
    setKioskChecklistTemplates([]);
    setKioskChecklistSubmissions([]);
    setPayrollPeriods([]);
    setOfficialPayslips([]);
    setChatConversations([]);
    setChatMessages([]);
    setChatMessagesLoadingMore(false);
    setChatBroadcasts([]);
    setUserChatStates([]);
    setActiveChatConversationId(null);
    await signOut(auth);
  }, [firebaseUser?.uid, setNotifications, setChatMessages]);

  const recordAuditLog = useCallback(
    async (input: {
      module?: AuditLogModule;
      actionType: AuditLogActionType;
      targetType: AuditLogTargetType;
      targetId?: string;
      targetLabel?: string;
      storeId?: string;
      kioskId?: string;
      openingId?: string;
      changes?: AuditLogChangeItem[];
      summary: string;
    }) => {
      if (!firebaseUser || !currentUser) return;
      const prefixedSummary = isRoleSimulationActive
        ? `[Kiểm thử: ${roleLabel(sessionCapabilities.role)}] ${input.summary}`
        : input.summary;
      const summary = clampString(prefixedSummary, 400);
      if (!summary) return;
      const auditId = `log_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      const resolvedModule = input.module || inferAuditModuleFromAction(input.actionType);
      const targetId = clampString(input.targetId || '', 128);
      const targetLabel = clampString(input.targetLabel || '', 200);
      const storeId = input.storeId ? clampString(input.storeId, 128) : '';
      const kioskId = input.kioskId ? clampString(input.kioskId, 128) : '';
      const openingId = input.openingId ? clampString(input.openingId, 128) : '';
      const cleanChanges = (input.changes || [])
        .filter((c) => c && c.label && (c.before || c.after))
        .slice(0, 15);
      const actorName = clampString(
        currentUser.internalName || firebaseUser.displayName || 'Thành viên',
        120
      );
      const actorRole = normalizeUserRole(realSessionCapabilities.role);

      const serverPayload = {
        id: auditId,
        module: resolvedModule,
        actionType: input.actionType,
        targetType: input.targetType,
        targetId,
        targetLabel,
        ...(storeId ? { storeId } : {}),
        ...(kioskId ? { kioskId } : {}),
        ...(openingId ? { openingId } : {}),
        ...(cleanChanges.length > 0 ? { changes: cleanChanges } : {}),
        summary,
      };

      const firestorePayload = {
        id: auditId,
        actorUid: firebaseUser.uid,
        actorUserId: clampString(currentUser.id, 128),
        actorName,
        actorRole,
        module: resolvedModule,
        actionType: input.actionType,
        targetType: input.targetType,
        targetId,
        targetLabel,
        ...(storeId ? { storeId } : {}),
        ...(kioskId ? { kioskId } : {}),
        ...(openingId ? { openingId } : {}),
        ...(cleanChanges.length > 0 ? { changes: cleanChanges } : {}),
        summary,
        createdAt: serverTimestamp(),
      };

      const [serverResult] = await Promise.allSettled([
        apiFetch<{ entry?: AuditLogEntry }>('/api/audit/log', {
          method: 'POST',
          body: JSON.stringify(serverPayload),
        }),
        setDoc(doc(db, 'auditLogs', auditId), firestorePayload),
      ]);

      if (serverResult.status === 'fulfilled' && serverResult.value?.entry) {
        const savedEntry = serverResult.value.entry;
        setServerAuditLogs((prev) => {
          const byId = new Map<string, AuditLogEntry>();
          for (const item of prev) byId.set(item.id, item);
          byId.set(savedEntry.id, savedEntry);
          return sortAuditLogsList(Array.from(byId.values()));
        });
      }
    },
    [
      firebaseUser,
      currentUser,
      realSessionCapabilities.role,
      isRoleSimulationActive,
      sessionCapabilities.role,
      apiFetch,
    ]
  );

  const fetchScopedAuditLogs = useCallback(
    async (params?: {
      module?: AuditLogModule;
      targetType?: AuditLogTargetType;
      openingId?: string;
      kioskId?: string;
      days?: number | 'all';
      before?: string;
      limit?: number;
    }): Promise<AuditLogEntry[]> => {
      if (!firebaseUser || authGateState !== 'ready' || !canViewAnyAuditLogs) return [];
      const qs = new URLSearchParams();
      if (params?.module) qs.set('module', params.module);
      if (params?.targetType) qs.set('targetType', params.targetType);
      if (params?.openingId) qs.set('openingId', params.openingId);
      if (params?.kioskId) qs.set('kioskId', params.kioskId);
      if (params?.days !== undefined) {
        qs.set('days', String(params.days));
      } else if (!params?.openingId && !params?.kioskId) {
        qs.set('days', String(auditDaysParam));
      }
      if (params?.before) qs.set('before', params.before);
      qs.set('limit', String(params?.limit ?? 400));

      const resp = await apiFetch<{ logs?: AuditLogEntry[]; hasMore?: boolean }>(
        `/api/audit/logs?${qs.toString()}`
      );
      const logs = Array.isArray(resp?.logs) ? resp.logs : [];
      if (!params?.openingId && !params?.kioskId) {
        setServerAuditHasMore(Boolean(resp?.hasMore));
      }
      if (logs.length > 0) {
        setServerAuditLogs((prev) => {
          const byId = new Map<string, AuditLogEntry>();
          for (const item of prev) byId.set(item.id, item);
          for (const item of logs) byId.set(item.id, item);
          return sortAuditLogsList(Array.from(byId.values()));
        });
      }
      return logs;
    },
    [firebaseUser, authGateState, canViewAnyAuditLogs, auditDaysParam, apiFetch]
  );

  const loadMoreNotifications = useCallback(async () => {
    if (
      !firebaseUser ||
      authGateState !== 'ready' ||
      notificationsLoadingMore ||
      !notificationsHasMore ||
      !notifsIndexedRef.current ||
      !lastNotifDocRef.current
    ) {
      return;
    }
    setNotificationsLoadingMore(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'notifications'),
          where('recipientUid', '==', firebaseUser.uid),
          orderBy('createdAt', 'desc'),
          orderBy(documentId(), 'desc'),
          startAfter(lastNotifDocRef.current),
          limit(NOTIFICATIONS_PAGE_SIZE)
        )
      );
      if (snap.docs.length > 0) {
        lastNotifDocRef.current = snap.docs[snap.docs.length - 1];
        const nextItems = snap.docs.map(mapNotificationDoc);
        for (const item of nextItems) {
          seenNotifIdsRef.current.add(item.id);
        }
        setOlderNotifications((prev) => {
          const byId = new Map<string, AppNotification>();
          for (const item of prev) byId.set(item.id, item);
          for (const item of nextItems) byId.set(item.id, item);
          return sortNotificationsList(Array.from(byId.values()));
        });
      }
      setNotificationsHasMore(snap.docs.length >= NOTIFICATIONS_PAGE_SIZE);
    } catch {
      setNotificationsHasMore(false);
    } finally {
      setNotificationsLoadingMore(false);
    }
  }, [firebaseUser, authGateState, notificationsLoadingMore, notificationsHasMore]);

  const loadOlderChatMessages = useCallback(async () => {
    if (
      !firebaseUser ||
      authGateState !== 'ready' ||
      !activeChatConversationId ||
      chatMessagesLoadingMore ||
      !chatMessagesHasMore ||
      !lastChatMsgDocRef.current
    ) {
      return;
    }
    setChatMessagesLoadingMore(true);
    try {
      const msgsRef = collection(db, 'conversations', activeChatConversationId, 'messages');
      const nextQuery = chatMsgsIndexedRef.current
        ? query(
            msgsRef,
            orderBy('createdAt', 'desc'),
            orderBy(documentId(), 'desc'),
            startAfter(lastChatMsgDocRef.current),
            limit(CHAT_MESSAGES_PAGE_SIZE)
          )
        : query(
            msgsRef,
            orderBy('createdAt', 'desc'),
            startAfter(lastChatMsgDocRef.current),
            limit(CHAT_MESSAGES_PAGE_SIZE)
          );
      const snap = await getDocs(nextQuery);
      if (snap.docs.length > 0) {
        lastChatMsgDocRef.current = snap.docs[snap.docs.length - 1];
        const nextItems = snap.docs.map((d) => mapChatMessageDoc(d, activeChatConversationId));
        setOlderChatMessages((prev) => {
          const byId = new Map<string, ChatMessage>();
          for (const item of prev) byId.set(item.id, item);
          for (const item of nextItems) byId.set(item.id, item);
          return sortChatMessagesList(Array.from(byId.values()));
        });
      }
      setChatMessagesHasMore(snap.docs.length >= CHAT_MESSAGES_PAGE_SIZE);
    } catch {
      setChatMessagesHasMore(false);
    } finally {
      setChatMessagesLoadingMore(false);
    }
  }, [
    firebaseUser,
    authGateState,
    activeChatConversationId,
    chatMessagesLoadingMore,
    chatMessagesHasMore,
  ]);

  const loadMoreOlderAuditLogs = useCallback(async () => {
    if (!firebaseUser || authGateState !== 'ready' || !canViewAnyAuditLogs || auditLoadingMore) {
      return;
    }
    const datedLogs = auditLogs.filter((item) => Boolean(item.createdAt));
    const oldestCreatedAt =
      datedLogs.length > 0 ? datedLogs[datedLogs.length - 1].createdAt : null;
    if (!oldestCreatedAt && !lastAuditDocRef.current) {
      setServerAuditHasMore(false);
      setFirestoreAuditHasMore(false);
      return;
    }

    setAuditLoadingMore(true);
    try {
      const normalizedRole = normalizeUserRole(realSessionCapabilities.role);
      const canViewAllFirestoreAudit = Boolean(
        normalizedRole === 'owner' || normalizedRole === 'admin'
      );

      const olderServerPromise = oldestCreatedAt
        ? apiFetch<{ logs?: AuditLogEntry[]; hasMore?: boolean }>(
            `/api/audit/logs?days=${auditDaysParam}&before=${encodeURIComponent(oldestCreatedAt)}&limit=${AUDIT_LOGS_PAGE_SIZE}`
          ).catch(() => null)
        : Promise.resolve(null);

      const cutoffDate =
        auditDaysParam === 'all'
          ? null
          : new Date(Date.now() - auditDaysParam * 86_400_000);
      const oldestDate = oldestCreatedAt ? new Date(oldestCreatedAt) : new Date(Number.NaN);
      const cursorDoc = lastAuditDocRef.current;

      const buildFsAuditPageQuery = (useTieBreaker: boolean) => {
        const orderClauses = useTieBreaker
          ? [orderBy('createdAt', 'desc'), orderBy(documentId(), 'desc')]
          : [orderBy('createdAt', 'desc')];
        const cursorClause = cursorDoc
          ? startAfter(cursorDoc)
          : !Number.isNaN(oldestDate.getTime())
          ? startAfter(Timestamp.fromDate(oldestDate))
          : null;
        if (!cursorClause) return null;

        if (canViewAllFirestoreAudit) {
          return cutoffDate
            ? query(
                collection(db, 'auditLogs'),
                where('createdAt', '>=', Timestamp.fromDate(cutoffDate)),
                ...orderClauses,
                cursorClause,
                limit(AUDIT_LOGS_PAGE_SIZE)
              )
            : query(
                collection(db, 'auditLogs'),
                ...orderClauses,
                cursorClause,
                limit(AUDIT_LOGS_PAGE_SIZE)
              );
        }
        return query(
          collection(db, 'auditLogs'),
          where('actorUid', '==', firebaseUser.uid),
          ...orderClauses,
          cursorClause,
          limit(AUDIT_LOGS_PAGE_SIZE)
        );
      };

      const runFsPage = async () => {
        const indexedQ = buildFsAuditPageQuery(true);
        if (!indexedQ) return null;
        try {
          return await getDocs(indexedQ);
        } catch (err) {
          if (isIndexMissingError(err) && canViewAllFirestoreAudit) {
            const fallbackQ = buildFsAuditPageQuery(false);
            return fallbackQ ? await getDocs(fallbackQ).catch(() => null) : null;
          }
          return null;
        }
      };

      const [serverResp, fsSnap] = await Promise.all([olderServerPromise, runFsPage()]);

      if (serverResp) {
        const moreServerLogs = Array.isArray(serverResp.logs) ? serverResp.logs : [];
        if (moreServerLogs.length > 0) {
          setServerAuditLogs((prev) => {
            const byId = new Map<string, AuditLogEntry>();
            for (const item of prev) byId.set(item.id, item);
            for (const item of moreServerLogs) byId.set(item.id, item);
            return sortAuditLogsList(Array.from(byId.values()));
          });
        }
        setServerAuditHasMore(Boolean(serverResp.hasMore));
      }

      if (fsSnap) {
        if (fsSnap.docs.length > 0) {
          lastAuditDocRef.current = fsSnap.docs[fsSnap.docs.length - 1];
        }
        const moreFsLogs = fsSnap.docs.map(mapAuditLogDoc);
        if (moreFsLogs.length > 0) {
          setOlderFirestoreAuditLogs((prev) => {
            const byId = new Map<string, AuditLogEntry>();
            for (const item of prev) byId.set(item.id, item);
            for (const item of moreFsLogs) byId.set(item.id, item);
            return sortAuditLogsList(Array.from(byId.values()));
          });
        }
        setFirestoreAuditHasMore(fsSnap.docs.length >= AUDIT_LOGS_PAGE_SIZE);
      } else {
        setFirestoreAuditHasMore(false);
      }
    } finally {
      setAuditLoadingMore(false);
    }
  }, [
    firebaseUser,
    authGateState,
    canViewAnyAuditLogs,
    auditLoadingMore,
    auditLogs,
    auditDaysParam,
    realSessionCapabilities.canApproveGoogleLink,
    realSessionCapabilities.role,
    apiFetch,
  ]);

  const updateSelfDefaultWorkspace = useCallback(
    async (workspace: AppModuleId) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      const allowed = resolveAllowedWorkspaces(sessionCapabilities.allowedWorkspaces);
      if (!allowed.includes(workspace)) {
        throw new Error('Bạn chưa được cấp quyền truy cập phân hệ này.');
      }
      if (isRoleSimulationActive && roleSimulation) {
        setRoleSimulation({
          ...roleSimulation,
          defaultWorkspace: workspace,
        });
        pushToast({
          title: 'Đã cập nhật phân hệ mặc định (Kiểm thử)',
          message:
            workspace === 'takeaway'
              ? 'HRM được đặt làm mặc định trong phiên kiểm thử.'
              : 'Khai Trương được đặt làm mặc định trong phiên kiểm thử.',
          tone: 'success',
        });
        return;
      }
      try {
        const ops: Array<(batch: WriteBatch) => void> = [];
        const memberSnap = await getDoc(doc(db, 'members', firebaseUser.uid)).catch(() => null);
        if (memberSnap?.exists()) {
          ops.push((batch) =>
            batch.update(doc(db, 'members', firebaseUser.uid), {
              defaultWorkspace: workspace,
              updatedAt: serverTimestamp(),
            })
          );
        }
        if (myStaffId) {
          const staffSnap = await getDoc(doc(db, 'staffProfiles', myStaffId)).catch(() => null);
          if (staffSnap?.exists()) {
            ops.push((batch) =>
              batch.update(doc(db, 'staffProfiles', myStaffId), {
                defaultWorkspace: workspace,
                updatedAt: serverTimestamp(),
              })
            );
          }
        }
        await commitInChunks(ops);
        setRealSessionCapabilities((prev) => ({
          ...prev,
          defaultWorkspace: workspace,
        }));
        void apiFetch('/api/auth/session-context?refresh=1').catch(() => {});
        pushToast({
          title: 'Đã lưu phân hệ mặc định',
          message:
            workspace === 'takeaway'
              ? 'HRM sẽ mở mặc định khi bạn đăng nhập.'
              : 'Khai Trương sẽ mở mặc định khi bạn đăng nhập.',
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `members/${firebaseUser.uid}/defaultWorkspace`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.allowedWorkspaces,
      isRoleSimulationActive,
      roleSimulation,
      setRoleSimulation,
      myStaffId,
      apiFetch,
      pushToast,
    ]
  );

  const updateSelfProfile = useCallback(
    async (input: {
      avatarDataUrl: string;
      birthDate: string;
      phone: string;
      bio: string;
    }) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      const targetStaffId = myStaffId || currentUser.id;
      assertValidId(targetStaffId, 'Mã hồ sơ nhân sự');

      const cleanAvatar = clampString(input.avatarDataUrl || '', AVATAR_DATA_URL_MAX_LEN + 100);
      if (!isValidAvatarDataUrl(cleanAvatar)) {
        throw new Error('Ảnh đại diện không hợp lệ hoặc vượt quá giới hạn dung lượng.');
      }
      const cleanBirthDate = String(input.birthDate || '').trim();
      if (!isValidBirthDateYMD(cleanBirthDate)) {
        throw new Error('Ngày tháng năm sinh không hợp lệ (YYYY-MM-DD, không vượt quá hôm nay).');
      }
      const cleanPhone = clampString(input.phone || '', PHONE_MAX_LEN);
      const cleanBio = clampString(input.bio || '', BIO_MAX_LEN);

      // No-op guard: skip Firestore writes if profile fields are unchanged
      const profileChanged =
        (currentUser.avatarDataUrl || '') !== cleanAvatar || (currentUser.bio || '') !== cleanBio;
      const privateChanged =
        (selfPrivateInfo?.phone || '') !== cleanPhone ||
        (selfPrivateInfo?.birthDate || '') !== cleanBirthDate ||
        selfPrivateInfo === null;

      if (!profileChanged && !privateChanged) {
        pushToast({
          title: 'Không có thay đổi mới',
          message: 'Thông tin hồ sơ cá nhân của bạn đã ở trạng thái mới nhất.',
          tone: 'info',
        });
        return;
      }

      try {
        const profileRef = doc(db, 'staffProfiles', targetStaffId);
        const privateRef = doc(db, 'staffPrivate', targetStaffId);
        const hasExistingPrivate =
          selfPrivateInfo !== null
            ? true
            : Boolean((await getDoc(privateRef).catch(() => null))?.exists());

        const batch = writeBatch(db);
        if (profileChanged) {
          batch.update(profileRef, {
            avatarDataUrl: cleanAvatar,
            bio: cleanBio,
            updatedAt: serverTimestamp(),
          });
        }
        if (privateChanged) {
          if (hasExistingPrivate) {
            batch.update(privateRef, {
              phone: cleanPhone,
              birthDate: cleanBirthDate,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(privateRef, {
              staffId: targetStaffId,
              phone: cleanPhone,
              birthDate: cleanBirthDate,
              email: clampString(firebaseUser.email || '', 200).toLowerCase(),
              linkedUid: firebaseUser.uid,
              updatedAt: serverTimestamp(),
            });
          }
        }
        await batch.commit();

        const actorName = clampString(
          currentUser.internalName || firebaseUser.displayName || 'Nhân sự',
          120
        );
        void recordAuditLog({
          module: 'config',
          actionType: 'profile_self_update',
          targetType: 'user',
          targetId: targetStaffId,
          targetLabel: actorName,
          summary: `${actorName} tự cập nhật thông tin hồ sơ cá nhân`,
        });

        pushToast({
          title: 'Đã cập nhật hồ sơ cá nhân',
          message: 'Ảnh đại diện và thông tin cá nhân đã được đồng bộ toàn hệ thống.',
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `staffProfiles/${targetStaffId}`);
        throw err;
      }
    },
    [firebaseUser, currentUser, myStaffId, selfPrivateInfo, recordAuditLog, pushToast]
  );

  const fetchSnapshot = useCallback(async () => {
    if (!firebaseUser || authGateState !== 'ready' || !myStaffId) return;
    const uid = firebaseUser.uid;
    try {
      const canManage = realSessionCapabilities.canManageSchedule;
      const isChainTakeaway = realSessionCapabilities.canManageTakeawayChain;
      const isScopedTakeawayMgr =
        !isChainTakeaway &&
        (realSessionCapabilities.role === 'chain_manager' ||
          realSessionCapabilities.role === 'store_manager');
      const isScopedAttendanceMgr =
        !isChainTakeaway && canManageAttendanceRecordsRole(realSessionCapabilities.role);
      const shouldSyncTakeaway = Boolean(
        realSessionCapabilities.canManageUsers ||
          canManageAttendanceRecordsRole(realSessionCapabilities.role) ||
          resolveAllowedWorkspaces(realSessionCapabilities.allowedWorkspaces).includes('takeaway')
      );

      const isGlobalTakeawayViewer = isChainTakeaway;
      const isScopedUnitMgr =
        !isGlobalTakeawayViewer && canManagePayrollConfigRole(realSessionCapabilities.role);
      const scopedPayrollStoreIds = isScopedUnitMgr
        ? resolveEffectiveUserStoreIds({
            assignedStoreIds: realSessionCapabilities.assignedStoreIds,
            storeId: currentUser?.storeId,
          }).slice(0, 10)
        : [];
      const isStoreOrShopMgr =
        realSessionCapabilities.role === 'store_manager' ||
        realSessionCapabilities.role === 'shop_manager';
      const scopedMgrStoreIds =
        !canManage && isStoreOrShopMgr
          ? resolveEffectiveUserStoreIds({
              assignedStoreIds: realSessionCapabilities.assignedStoreIds,
              storeId: currentUser?.storeId,
            }).slice(0, 10)
          : [];
      const shouldSyncSalaryAdvance = Boolean(
        shouldSyncTakeaway || canApproveSalaryAdvanceRole(realSessionCapabilities.role)
      );

      const [
        profilesSnap,
        storeProfilesSnap,
        openingsSnap,
        asgsSnap,
        ownAsgsSnap,
        notifsSnap,
        dayOffsSnap,
        storesSnap,
        kiosksSnap,
        kioskShiftsSnap,
        kioskAttSnap,
        kioskFbSnap,
        staffCodeCfgSnap,
        openingAttSnap,
        adjSnap,
        advSnap,
        payrollStdDaysSnap,
        payrollRatesSnap,
        storePayrollRatesSnap,
        payrollEntriesSnap,
        storePayrollEntriesSnap,
        payrollPeriodsSnap,
        officialPayslipsSnap,
      ] = await Promise.all([
        getDocs(
          canManage
            ? collection(db, 'staffProfiles')
            : query(collection(db, 'staffProfiles'), where('teamUids', 'array-contains', uid))
        ),
        scopedMgrStoreIds.length > 0
          ? getDocs(
              query(
                collection(db, 'staffProfiles'),
                where('assignedStoreIds', 'array-contains-any', scopedMgrStoreIds)
              )
            ).catch(() => null)
          : Promise.resolve(null),
        getDocs(
          canManage
            ? collection(db, 'openings')
            : query(collection(db, 'openings'), where('teamUids', 'array-contains', uid))
        ),
        getDocs(
          canManage
            ? collection(db, 'assignments')
            : query(collection(db, 'assignments'), where('teamUids', 'array-contains', uid))
        ),
        canManage
          ? Promise.resolve(null)
          : getDocs(query(collection(db, 'assignments'), where('userId', '==', myStaffId))).catch(
              () => null
            ),
        getDocs(
          query(
            collection(db, 'notifications'),
            where('recipientUid', '==', uid),
            orderBy('createdAt', 'desc'),
            orderBy(documentId(), 'desc'),
            limit(NOTIFICATIONS_PAGE_SIZE)
          )
        ).catch(() =>
          getDocs(
            query(
              collection(db, 'notifications'),
              where('recipientUid', '==', uid),
              limit(NOTIFICATIONS_PAGE_SIZE)
            )
          )
        ),
        getDocs(
          canManage
            ? collection(db, 'staffDayOffs')
            : query(collection(db, 'staffDayOffs'), where('userId', '==', myStaffId), limit(150))
        ),
        getDocs(
          isChainTakeaway ||
            realSessionCapabilities.canManageCatalogs ||
            realSessionCapabilities.canViewCatalogs
            ? collection(db, 'stores')
            : query(collection(db, 'stores'), where('teamUids', 'array-contains', uid))
        ).catch(() => null),
        shouldSyncTakeaway
          ? getDocs(
              isChainTakeaway ||
                realSessionCapabilities.canManageCatalogs ||
                realSessionCapabilities.canViewCatalogs
                ? collection(db, 'takeawayKiosks')
                : isScopedAttendanceMgr
                ? query(collection(db, 'takeawayKiosks'), where('managerUids', 'array-contains', uid))
                : query(collection(db, 'takeawayKiosks'), where('viewerUids', 'array-contains', uid))
            ).catch(() => null)
          : Promise.resolve(null),
        shouldSyncTakeaway
          ? getDocs(
              isGlobalTakeawayViewer
                ? query(collection(db, 'kioskShifts'), where('workDate', '>=', historyCutoffYMD))
                : isScopedAttendanceMgr
                ? query(collection(db, 'kioskShifts'), where('managerUids', 'array-contains', uid), limit(250))
                : query(collection(db, 'kioskShifts'), where('userId', '==', myStaffId), limit(200))
            ).catch(() => null)
          : Promise.resolve(null),
        shouldSyncTakeaway
          ? getDocs(
              isGlobalTakeawayViewer
                ? query(collection(db, 'kioskAttendances'), where('workDate', '>=', historyCutoffYMD))
                : isScopedAttendanceMgr
                ? query(collection(db, 'kioskAttendances'), where('managerUids', 'array-contains', uid), limit(250))
                : query(collection(db, 'kioskAttendances'), where('userId', '==', myStaffId), limit(200))
            ).catch(() => null)
          : Promise.resolve(null),
        shouldSyncTakeaway
          ? getDocs(
              isChainTakeaway
                ? query(collection(db, 'kioskFeedbacks'), limit(150))
                : isScopedTakeawayMgr
                ? query(collection(db, 'kioskFeedbacks'), where('managerUids', 'array-contains', uid), limit(150))
                : query(collection(db, 'kioskFeedbacks'), where('userId', '==', myStaffId), limit(100))
            ).catch(() => null)
          : Promise.resolve(null),
        getDoc(doc(db, 'appConfig', 'staffCode')).catch(() => null),
        getDocs(
          isGlobalTakeawayViewer || canManage
            ? query(collection(db, 'openingAttendances'), where('workDate', '>=', historyCutoffYMD))
            : isScopedAttendanceMgr
            ? query(collection(db, 'openingAttendances'), where('managerUids', 'array-contains', uid), limit(250))
            : query(collection(db, 'openingAttendances'), where('userId', '==', myStaffId), limit(200))
        ).catch(() => null),
        getDocs(
          isGlobalTakeawayViewer
            ? query(collection(db, 'attendanceAdjustmentRequests'), limit(200))
            : isScopedAttendanceMgr
            ? query(collection(db, 'attendanceAdjustmentRequests'), where('managerUids', 'array-contains', uid), limit(150))
            : query(collection(db, 'attendanceAdjustmentRequests'), where('userId', '==', myStaffId), limit(100))
        ).catch(() => null),
        shouldSyncSalaryAdvance
          ? getDocs(
              isGlobalTakeawayViewer
                ? query(collection(db, 'salaryAdvanceRequests'), where('targetMonth', '>=', historyCutoffMonth))
                : isScopedTakeawayMgr
                ? query(collection(db, 'salaryAdvanceRequests'), where('managerUids', 'array-contains', uid), limit(150))
                : query(collection(db, 'salaryAdvanceRequests'), where('userId', '==', myStaffId), limit(100))
            ).catch(() => null)
          : Promise.resolve(null),
        getDocs(collection(db, 'payrollStandardDays')).catch(() => null),
        getDocs(
          isGlobalTakeawayViewer
            ? collection(db, 'staffPayrollRates')
            : isScopedUnitMgr
            ? query(collection(db, 'staffPayrollRates'), where('managerUids', 'array-contains', uid))
            : query(collection(db, 'staffPayrollRates'), where('userId', '==', myStaffId))
        ).catch(() => null),
        scopedPayrollStoreIds.length > 0 && isStoreOrShopMgr
          ? getDocs(
              query(
                collection(db, 'staffPayrollRates'),
                where('storeId', 'in', scopedPayrollStoreIds)
              )
            ).catch(() => null)
          : Promise.resolve(null),
        getDocs(
          isGlobalTakeawayViewer
            ? query(collection(db, 'payrollEntries'), where('targetMonth', '>=', historyCutoffMonth))
            : isScopedUnitMgr
            ? query(collection(db, 'payrollEntries'), where('managerUids', 'array-contains', uid), limit(300))
            : query(collection(db, 'payrollEntries'), where('userId', '==', myStaffId), limit(150))
        ).catch(() => null),
        scopedPayrollStoreIds.length > 0 && isStoreOrShopMgr
          ? getDocs(
              query(
                collection(db, 'payrollEntries'),
                where('storeId', 'in', scopedPayrollStoreIds),
                limit(300)
              )
            ).catch(() => null)
          : Promise.resolve(null),
        getDocs(
          realSessionCapabilities.role === 'staff'
            ? query(
                collection(db, 'payrollPeriods'),
                where(
                  'storeId',
                  'in',
                  Array.from(
                    new Set([
                      'unassigned',
                      ...resolveEffectiveUserStoreIds({
                        assignedStoreIds: realSessionCapabilities.assignedStoreIds,
                        storeId: currentUser?.storeId,
                      }),
                    ])
                  ).slice(0, 10)
                )
              )
            : collection(db, 'payrollPeriods')
        ).catch(() => null),
        getDocs(
          isGlobalTakeawayViewer
            ? query(collection(db, 'officialPayslips'), where('targetMonth', '>=', historyCutoffMonth))
            : isScopedUnitMgr
            ? query(collection(db, 'officialPayslips'), where('managerUids', 'array-contains', uid), limit(150))
            : query(collection(db, 'officialPayslips'), where('userId', '==', myStaffId), limit(60))
        ).catch(() => null),
      ]);

      const mergedAsgs = new Map<string, Assignment>();
      if (ownAsgsSnap) {
        for (const d of ownAsgsSnap.docs) {
          mergedAsgs.set(d.id, mapAssignmentDoc(d));
        }
      }
      for (const d of asgsSnap.docs) {
        mergedAsgs.set(d.id, mapAssignmentDoc(d));
      }
      const nextAssignments = sortAssignmentsList(Array.from(mergedAsgs.values()));

      const openingsMap = new Map<string, OpeningEvent>();
      for (const d of openingsSnap.docs) {
        openingsMap.set(d.id, mapOpeningDoc(d));
      }
      if (!canManage) {
        const missingOpIds = Array.from(
          new Set(nextAssignments.map((a) => a.openingId).filter((id) => id && !openingsMap.has(id)))
        );
        const extraSnaps = await Promise.all(
          missingOpIds.map((opId) => getDoc(doc(db, 'openings', opId)).catch(() => null))
        );
        for (const s of extraSnaps) {
          if (s?.exists()) {
            openingsMap.set(s.id, mapOpeningDoc(s));
          }
        }
      }

      const mergedProfiles = new Map<string, RawStaffProfile>();
      for (const d of profilesSnap.docs) {
        mergedProfiles.set(d.id, mapStaffProfileDoc(d));
      }
      if (storeProfilesSnap) {
        for (const d of storeProfilesSnap.docs) {
          mergedProfiles.set(d.id, mapStaffProfileDoc(d));
        }
      }
      setStaffProfilesRaw(Array.from(mergedProfiles.values()));
      setOpenings(sortOpeningsList(Array.from(openingsMap.values())));
      setAssignments(nextAssignments);
      setNotifications(sortNotificationsList(notifsSnap.docs.map(mapNotificationDoc)));
      setDayOffs(sortDayOffsList(dayOffsSnap.docs.map(mapDayOffDoc)));
      if (storesSnap) {
        setStores(sortStoresList(storesSnap.docs.map(mapStoreDoc)));
        setStoresLoaded(true);
      }
      if (staffCodeCfgSnap?.exists()) {
        setStaffCodeConfig(mapStaffCodeConfigDoc(staffCodeCfgSnap));
      }
      if (openingAttSnap) {
        setOpeningAttendances(
          sortOpeningAttendancesList(openingAttSnap.docs.map(mapOpeningAttendanceDoc))
        );
      }
      if (adjSnap) {
        setAttendanceAdjustmentRequests(
          sortAttendanceAdjustmentsList(adjSnap.docs.map(mapAttendanceAdjustmentDoc))
        );
      }
      if (!shouldSyncTakeaway) {
        setTakeawayKiosks([]);
        setKioskShifts([]);
        setKioskAttendances([]);
        setKioskFeedbacks([]);
      } else {
        if (kiosksSnap) {
          setTakeawayKiosks(sortTakeawayKiosksList(kiosksSnap.docs.map(mapTakeawayKioskDoc)));
        }
        if (kioskShiftsSnap) {
          setKioskShifts(sortKioskShiftsList(kioskShiftsSnap.docs.map(mapKioskShiftDoc)));
        }
        if (kioskAttSnap) {
          setKioskAttendances(sortKioskAttendancesList(kioskAttSnap.docs.map(mapKioskAttendanceDoc)));
        }
        if (kioskFbSnap) {
          setKioskFeedbacks(sortKioskFeedbacksList(kioskFbSnap.docs.map(mapKioskFeedbackDoc)));
        }
      }
      if (!shouldSyncSalaryAdvance) {
        setSalaryAdvanceRequests([]);
      } else if (advSnap) {
        setSalaryAdvanceRequests(
          sortSalaryAdvancesList(advSnap.docs.map(mapSalaryAdvanceDoc))
        );
      }
      if (payrollStdDaysSnap) {
        setPayrollStandardDays(
          payrollStdDaysSnap.docs
            .map(mapPayrollStandardDaysDoc)
            .sort((a, b) => b.year - a.year || a.scopeKey.localeCompare(b.scopeKey))
        );
      }
      if (payrollRatesSnap || storePayrollRatesSnap) {
        const mergedRates = new Map<string, StaffPayrollRateConfig>();
        if (payrollRatesSnap) {
          for (const d of payrollRatesSnap.docs) {
            mergedRates.set(d.id, mapStaffPayrollRateDoc(d));
          }
        }
        if (storePayrollRatesSnap) {
          for (const d of storePayrollRatesSnap.docs) {
            mergedRates.set(d.id, mapStaffPayrollRateDoc(d));
          }
        }
        setStaffPayrollRates(Array.from(mergedRates.values()));
      }
      if (payrollEntriesSnap || storePayrollEntriesSnap) {
        const mergedEntries = new Map<string, PayrollAdjustmentEntry>();
        if (payrollEntriesSnap) {
          for (const d of payrollEntriesSnap.docs) {
            mergedEntries.set(d.id, mapPayrollEntryDoc(d));
          }
        }
        if (storePayrollEntriesSnap) {
          for (const d of storePayrollEntriesSnap.docs) {
            mergedEntries.set(d.id, mapPayrollEntryDoc(d));
          }
        }
        setPayrollEntries(sortPayrollEntriesList(Array.from(mergedEntries.values())));
      }
      if (payrollPeriodsSnap) {
        setPayrollPeriods(sortPayrollPeriodsList(payrollPeriodsSnap.docs.map(mapPayrollPeriodDoc)));
      }
      if (officialPayslipsSnap) {
        setOfficialPayslips(
          sortOfficialPayslipsList(officialPayslipsSnap.docs.map(mapOfficialPayslipDoc))
        );
      }
      setWsConnected(true);
      void apiFetch('/api/reminders/hydrate', { method: 'POST' }).catch(() => {});

      pushToast({
        title: 'Đã làm mới dữ liệu đám mây',
        message: 'Lịch trình, phân công và dữ liệu Takeaway mới nhất đã được tải lại.',
        tone: 'info',
      });
    } catch {
      pushToast({
        title: 'Không thể làm mới dữ liệu',
        message: 'Vui lòng kiểm tra kết nối mạng và thử lại.',
        tone: 'warning',
      });
    }
  }, [
    firebaseUser,
    authGateState,
    myStaffId,
    currentUser?.storeId,
    realSessionCapabilities.canManageSchedule,
    realSessionCapabilities.canManageTakeawayChain,
    realSessionCapabilities.canManageUsers,
    realSessionCapabilities.canManageCatalogs,
    realSessionCapabilities.canViewCatalogs,
    realSessionCapabilities.assignedStoreIds,
    realSessionCapabilities.allowedWorkspaces,
    realSessionCapabilities.role,
    apiFetch,
    pushToast,
  ]);

  const computeDirectManagerUidsForTarget = useCallback(
    (
      targetProfile:
        | {
            id: string;
            role: UserRole;
            storeId?: string;
            assignedStoreIds?: string[];
            assignedKioskIds?: string[];
            department?: string;
            createdByUid?: string;
            directManagerId?: string;
            directManagerUid?: string;
          }
        | null
        | undefined,
      overrideProfiles?: Array<{
        id: string;
        role: UserRole;
        isActive: boolean;
        linkedUid: string;
        storeId?: string;
        assignedStoreIds?: string[];
        assignedKioskIds?: string[];
        department?: string;
      }>,
      overrideStoreId?: string
    ): string[] => {
      const sourceProfiles = overrideProfiles || staffProfilesRaw;
      const effectiveTarget = targetProfile
        ? {
            ...targetProfile,
            ...(overrideStoreId &&
            !targetProfile.storeId &&
            !(targetProfile.assignedStoreIds && targetProfile.assignedStoreIds.length > 0)
              ? { storeId: overrideStoreId, assignedStoreIds: [overrideStoreId] }
              : {}),
          }
        : {
            id: '',
            role: 'staff' as UserRole,
            storeId: overrideStoreId || '',
            assignedStoreIds: overrideStoreId ? [overrideStoreId] : [],
            assignedKioskIds: [] as string[],
            department: '',
          };
      const uids = sourceProfiles
        .filter((p) => {
          if (!p.isActive || !p.linkedUid) return false;
          const r = normalizeUserRole(p.role);
          if (r === 'admin' || r === 'owner') return true;
          if (r === 'staff') return false;
          return canActorSuperviseTargetStaff({
            actorUserId: p.id,
            actorUid: p.linkedUid,
            actorRole: r,
            actorStoreId: p.storeId,
            actorDepartment: p.department,
            actorAssignedStoreIds: p.assignedStoreIds,
            actorAssignedKioskIds: p.assignedKioskIds,
            target: effectiveTarget,
          });
        })
        .map((p) => p.linkedUid);
      return boundTeamUids(uids);
    },
    [staffProfilesRaw]
  );

  const computePayrollManagerUidsForTarget = useCallback(
    (
      targetProfile:
        | {
            id: string;
            role: UserRole;
            storeId?: string;
            assignedStoreIds?: string[];
            assignedKioskIds?: string[];
            department?: string;
            createdByUid?: string;
            directManagerId?: string;
            directManagerUid?: string;
          }
        | null
        | undefined,
      overrideProfiles?: Array<{
        id: string;
        role: UserRole;
        isActive: boolean;
        linkedUid: string;
        storeId?: string;
        assignedStoreIds?: string[];
        assignedKioskIds?: string[];
        department?: string;
      }>,
      overrideStoreId?: string
    ): string[] => {
      const sourceProfiles = overrideProfiles || staffProfilesRaw;
      const effectiveTarget = targetProfile
        ? {
            ...targetProfile,
            ...(overrideStoreId &&
            !targetProfile.storeId &&
            !(targetProfile.assignedStoreIds && targetProfile.assignedStoreIds.length > 0)
              ? { storeId: overrideStoreId, assignedStoreIds: [overrideStoreId] }
              : {}),
          }
        : {
            id: '',
            role: 'staff' as UserRole,
            storeId: overrideStoreId || '',
            assignedStoreIds: overrideStoreId ? [overrideStoreId] : [],
            assignedKioskIds: [] as string[],
            department: '',
          };
      const uids = sourceProfiles
        .filter((p) => {
          if (!p.isActive || !p.linkedUid) return false;
          const r = normalizeUserRole(p.role);
          if (r === 'admin' || r === 'owner') return true;
          if (r === 'staff') return false;
          return canActorEditStaffPayroll({
            actorUserId: p.id,
            actorUid: p.linkedUid,
            actorRole: r,
            actorStoreId: p.storeId,
            actorDepartment: p.department,
            actorAssignedStoreIds: p.assignedStoreIds,
            actorAssignedKioskIds: p.assignedKioskIds,
            target: effectiveTarget,
          });
        })
        .map((p) => p.linkedUid);
      return boundTeamUids(uids);
    },
    [staffProfilesRaw]
  );

  const syncTeamUidsEverywhere = useCallback(
    async (extraUid?: string) => {
      if (
        !firebaseUser ||
        (!sessionCapabilities.canScheduleOpenings &&
          !sessionCapabilities.canManageUsers &&
          !sessionCapabilities.canManageTakeawayChain &&
          sessionCapabilities.role !== 'chain_manager')
      ) {
        return;
      }
      const profilesSnap = await getDocs(collection(db, 'staffProfiles'));
      const freshProfiles = profilesSnap.docs.map((d) => {
        const data = d.data();
        const role = normalizeUserRole(data.role);
        return {
          id: String(data.id || d.id),
          role,
          isActive: Boolean(data.isActive),
          linkedUid: String(data.linkedUid || ''),
          canScheduleOpenings: resolveCanScheduleOpenings(role, data.canScheduleOpenings),
          storeId: String(data.storeId || ''),
          department: String(data.department || ''),
          createdByUid: String(data.createdByUid || ''),
          directManagerId: String(data.directManagerId || ''),
          directManagerUid: String(data.directManagerUid || ''),
          assignedStoreIds: canSelectMultipleStoresRole(role)
            ? resolveEffectiveUserStoreIds({
                assignedStoreIds: data.assignedStoreIds,
                storeId: data.storeId,
              })
            : [],
          assignedKioskIds:
            role === 'chain_manager' || role === 'store_manager'
              ? sanitizeKioskIds(data.assignedKioskIds)
              : [],
        };
      });

      const hasGlobalAccessSync =
        sessionCapabilities.role === 'admin' || sessionCapabilities.role === 'owner';

      const [
        openingsSnap,
        asgsSnap,
        pushDevicesSnap,
        dayOffsSnap,
        notifsSnap,
        storesSnap,
        kiosksSnap,
        kioskShiftsSnap,
        kioskAttSnap,
        openingAttSyncSnap,
        kioskFbSnap,
        adjSnap,
        payrollRatesSnap,
        payrollEntriesSnap,
        officialPayslipsSnap,
        convsSnap,
      ] = await Promise.all([
        getDocs(collection(db, 'openings')),
        getDocs(collection(db, 'assignments')),
        getDocs(collection(db, 'pushDevices')).catch(() => null),
        getDocs(collection(db, 'staffDayOffs')).catch(() => null),
        sessionCapabilities.canManageUsers
          ? getDocs(collection(db, 'notifications')).catch(() => null)
          : Promise.resolve(null),
        getDocs(collection(db, 'stores')).catch(() => null),
        getDocs(collection(db, 'takeawayKiosks')).catch(() => null),
        (hasGlobalAccessSync
          ? getDocs(collection(db, 'kioskShifts'))
          : getDocs(query(collection(db, 'kioskShifts'), where('managerUids', 'array-contains', firebaseUser.uid)))
        ).catch(() => null),
        (hasGlobalAccessSync
          ? getDocs(collection(db, 'kioskAttendances'))
          : getDocs(
              query(collection(db, 'kioskAttendances'), where('managerUids', 'array-contains', firebaseUser.uid))
            )
        ).catch(() => null),
        (hasGlobalAccessSync || sessionCapabilities.canScheduleOpenings
          ? getDocs(collection(db, 'openingAttendances'))
          : getDocs(
              query(collection(db, 'openingAttendances'), where('managerUids', 'array-contains', firebaseUser.uid))
            )
        ).catch(() => null),
        (hasGlobalAccessSync
          ? getDocs(collection(db, 'kioskFeedbacks'))
          : getDocs(query(collection(db, 'kioskFeedbacks'), where('managerUids', 'array-contains', firebaseUser.uid)))
        ).catch(() => null),
        (hasGlobalAccessSync
          ? getDocs(collection(db, 'attendanceAdjustmentRequests'))
          : getDocs(
              query(
                collection(db, 'attendanceAdjustmentRequests'),
                where('managerUids', 'array-contains', firebaseUser.uid)
              )
            )
        ).catch(() => null),
        (hasGlobalAccessSync
          ? getDocs(collection(db, 'staffPayrollRates'))
          : getDocs(
              query(collection(db, 'staffPayrollRates'), where('managerUids', 'array-contains', firebaseUser.uid))
            )
        ).catch(() => null),
        (hasGlobalAccessSync
          ? getDocs(collection(db, 'payrollEntries'))
          : getDocs(query(collection(db, 'payrollEntries'), where('managerUids', 'array-contains', firebaseUser.uid)))
        ).catch(() => null),
        (hasGlobalAccessSync
          ? getDocs(collection(db, 'officialPayslips'))
          : sessionCapabilities.role === 'chain_manager'
          ? getDocs(
              query(collection(db, 'officialPayslips'), where('managerUids', 'array-contains', firebaseUser.uid))
            )
          : Promise.resolve(null)
        ).catch(() => null),
        (hasGlobalAccessSync
          ? getDocs(collection(db, 'conversations'))
          : getDocs(query(collection(db, 'conversations'), where('memberUids', 'array-contains', firebaseUser.uid)))
        ).catch(() => null),
      ]);

      const kiosksSummary = kiosksSnap
        ? kiosksSnap.docs.map((d) => ({
            id: d.id,
            storeId: String(d.data().storeId || ''),
          }))
        : takeawayKiosks.map((k) => ({ id: k.id, storeId: k.storeId || '' }));
      const kioskStoreMap = new Map(kiosksSummary.map((k) => [k.id, k.storeId]));

      const ops: Array<(batch: WriteBatch) => void> = [];

      // Cascade Store -> Kiosk assignments onto subordinate managers when Admin or Chain Manager syncs
      const isAdminSync =
        isFullAdminRole(sessionCapabilities.role) || sessionCapabilities.role === 'owner';
      const isChainMgrSync = sessionCapabilities.role === 'chain_manager';
      const driftedManagers: Array<{ id: string; linkedUid: string; nextKiosks: string[] }> = [];
      for (const p of freshProfiles) {
        if (p.role === 'chain_manager' || p.role === 'store_manager') {
          const canManageDrifted =
            isAdminSync ||
            (isChainMgrSync &&
              canManagerManageStaff({
                actorRole: 'chain_manager',
                actorUid: firebaseUser.uid,
                actorStoreId: currentUser?.storeId,
                actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
                target: p,
              }));
          if (!canManageDrifted) continue;
          const effectiveKiosks = resolveEffectiveAssignedKioskIds({
            assignedStoreIds: p.assignedStoreIds,
            assignedKioskIds: p.assignedKioskIds,
            kiosks: kiosksSummary,
          });
          const prevSig = p.assignedKioskIds.slice().sort().join(',');
          const nextSig = effectiveKiosks.slice().sort().join(',');
          if (prevSig !== nextSig) {
            p.assignedKioskIds = effectiveKiosks;
            driftedManagers.push({ id: p.id, linkedUid: p.linkedUid, nextKiosks: effectiveKiosks });
          }
        }
      }

      if ((isAdminSync || isChainMgrSync) && driftedManagers.length > 0) {
        const linkedSnaps = await Promise.all(
          driftedManagers.map((m) =>
            m.linkedUid ? getDoc(doc(db, 'members', m.linkedUid)).catch(() => null) : Promise.resolve(null)
          )
        );
        driftedManagers.forEach((m, idx) => {
          ops.push((batch) =>
            batch.update(doc(db, 'staffProfiles', m.id), {
              assignedKioskIds: m.nextKiosks,
              updatedAt: serverTimestamp(),
            })
          );
          if (m.linkedUid && linkedSnaps[idx]?.exists()) {
            ops.push((batch) =>
              batch.update(doc(db, 'members', m.linkedUid), {
                assignedKioskIds: m.nextKiosks,
                updatedAt: serverTimestamp(),
              })
            );
          }
        });
      }

      const staffUidMap = new Map(freshProfiles.map((p) => [p.id, p.linkedUid]));
      const freshUids = freshProfiles
        .filter((p) => p.isActive && p.linkedUid)
        .map((p) => p.linkedUid);
      const mergedUids = boundTeamUids([
        ...activeTeamUids,
        ...freshUids,
        ...(extraUid ? [extraUid] : []),
      ]);
      const mergedSet = new Set(mergedUids);

      const needsSync = (existingArr: unknown) => {
        if (!Array.isArray(existingArr)) return true;
        const set = new Set(existingArr as string[]);
        for (const u of mergedSet) {
          if (!set.has(u)) return true;
        }
        return false;
      };

      const hasExactUidSet = (existingArr: unknown, expected: string[]) => {
        if (!Array.isArray(existingArr)) return false;
        const set = new Set(existingArr as string[]);
        if (set.size !== expected.length) return false;
        return expected.every((u) => set.has(u));
      };

      const computeKioskManagerUids = (kioskId: string): string[] => {
        const kStoreId = kioskStoreMap.get(kioskId) || '';
        const uids = freshProfiles
          .filter(
            (p) =>
              p.isActive &&
              p.linkedUid &&
              (hasGlobalTakeawayAccessRole(p.role) ||
                ((p.role === 'chain_manager' || p.role === 'store_manager' || p.role === 'shop_manager') &&
                  (p.assignedKioskIds.includes(kioskId) ||
                    (kStoreId !== '' && p.assignedStoreIds.includes(kStoreId)))))
          )
          .map((p) => p.linkedUid);
        if (firebaseUser.uid) uids.push(firebaseUser.uid);
        return boundTeamUids(uids);
      };

      const computeKioskViewerUids = (kioskId: string): string[] => {
        const kStoreId = kioskStoreMap.get(kioskId) || '';
        const uids = freshProfiles
          .filter(
            (p) =>
              p.isActive &&
              p.linkedUid &&
              (!(p.role === 'chain_manager' || p.role === 'store_manager') ||
                p.assignedKioskIds.includes(kioskId) ||
                (kStoreId !== '' && p.assignedStoreIds.includes(kStoreId)))
          )
          .map((p) => p.linkedUid);
        if (firebaseUser.uid) uids.push(firebaseUser.uid);
        return boundTeamUids(uids);
      };

      for (const d of profilesSnap.docs) {
        if (needsSync(d.data().teamUids)) {
          ops.push((batch) =>
            batch.update(d.ref, { teamUids: mergedUids, updatedAt: serverTimestamp() })
          );
        }
      }

      for (const d of openingsSnap.docs) {
        if (needsSync(d.data().teamUids)) {
          ops.push((batch) =>
            batch.update(d.ref, { teamUids: mergedUids, updatedAt: serverTimestamp() })
          );
        }
      }

      for (const d of asgsSnap.docs) {
        const data = d.data();
        const expectedAssigneeUid = staffUidMap.get(String(data.userId || '')) || '';
        const currentAssigneeUid = String(data.assigneeUid || '');
        const teamOutdated = needsSync(data.teamUids);
        const assigneeOutdated = Boolean(expectedAssigneeUid && expectedAssigneeUid !== currentAssigneeUid);
        if (teamOutdated || assigneeOutdated) {
          ops.push((batch) =>
            batch.update(d.ref, {
              ...(teamOutdated ? { teamUids: mergedUids } : {}),
              ...(assigneeOutdated ? { assigneeUid: expectedAssigneeUid } : {}),
              updatedAt: serverTimestamp(),
            })
          );
        }
      }

      if (pushDevicesSnap) {
        for (const d of pushDevicesSnap.docs) {
          if (needsSync(d.data().teamUids)) {
            ops.push((batch) =>
              batch.update(d.ref, { teamUids: mergedUids, updatedAt: serverTimestamp() })
            );
          }
        }
      }

      if (dayOffsSnap) {
        for (const d of dayOffsSnap.docs) {
          const data = d.data();
          const scopedUids = resolveDayOffTeamUids({
            staffProfiles: freshProfiles,
            targetUserId: String(data.userId || ''),
            actorUid: firebaseUser.uid,
          });
          if (!hasExactUidSet(data.teamUids, scopedUids)) {
            ops.push((batch) =>
              batch.update(d.ref, { teamUids: scopedUids, updatedAt: serverTimestamp() })
            );
          }
        }
      }

      if (notifsSnap) {
        for (const d of notifsSnap.docs) {
          const data = d.data();
          const expectedUid = staffUidMap.get(String(data.recipientUserId || '')) || '';
          if (expectedUid && !data.recipientUid) {
            ops.push((batch) =>
              batch.update(d.ref, { recipientUid: expectedUid, updatedAt: serverTimestamp() })
            );
          }
        }
      }

      const canSyncTakeawayKiosk = (kioskId: string): boolean => {
        if (sessionCapabilities.canManageTakeawayChain) return true;
        if (sessionCapabilities.role !== 'chain_manager' && sessionCapabilities.role !== 'store_manager') {
          return false;
        }
        if (sessionCapabilities.assignedKioskIds.includes(kioskId)) return true;
        const kStoreId = kioskStoreMap.get(kioskId) || '';
        return Boolean(kStoreId && sessionCapabilities.assignedStoreIds?.includes(kStoreId));
      };

      if (storesSnap && sessionCapabilities.canManageTakeawayChain) {
        for (const d of storesSnap.docs) {
          if (needsSync(d.data().teamUids)) {
            ops.push((batch) =>
              batch.update(d.ref, { teamUids: mergedUids, updatedAt: serverTimestamp() })
            );
          }
        }
      }

      if (kiosksSnap) {
        for (const d of kiosksSnap.docs) {
          if (!canSyncTakeawayKiosk(d.id)) continue;
          const data = d.data();
          const nextMgrs = computeKioskManagerUids(d.id);
          const nextViewers = computeKioskViewerUids(d.id);
          if (!hasExactUidSet(data.managerUids, nextMgrs) || !hasExactUidSet(data.viewerUids, nextViewers)) {
            ops.push((batch) =>
              batch.update(d.ref, {
                managerUids: nextMgrs,
                viewerUids: nextViewers,
                updatedAt: serverTimestamp(),
              })
            );
          }
        }
      }

      const freshProfileMap = new Map(freshProfiles.map((p) => [p.id, p]));

      if (kioskShiftsSnap) {
        for (const d of kioskShiftsSnap.docs) {
          const data = d.data();
          const kioskId = String(data.kioskId || '');
          const targetUserId = String(data.userId || '');
          const targetProfile = freshProfileMap.get(targetUserId);
          if (!hasGlobalAccessSync && !canSyncTakeawayKiosk(kioskId)) continue;
          const nextMgrs = computeDirectManagerUidsForTarget(
            targetProfile,
            freshProfiles,
            kioskStoreMap.get(kioskId) || ''
          );
          const expectedAssigneeUid = staffUidMap.get(targetUserId) || '';
          const mgrsOutdated = !hasExactUidSet(data.managerUids, nextMgrs);
          const assigneeOutdated = Boolean(
            expectedAssigneeUid && expectedAssigneeUid !== String(data.assigneeUid || '')
          );
          if (mgrsOutdated || assigneeOutdated) {
            ops.push((batch) =>
              batch.update(d.ref, {
                ...(mgrsOutdated ? { managerUids: nextMgrs } : {}),
                ...(assigneeOutdated ? { assigneeUid: expectedAssigneeUid } : {}),
                updatedAt: serverTimestamp(),
              })
            );
          }
        }
      }

      if (kioskAttSnap) {
        for (const d of kioskAttSnap.docs) {
          const data = d.data();
          const kioskId = String(data.kioskId || '');
          const targetProfile = freshProfileMap.get(String(data.userId || ''));
          if (!hasGlobalAccessSync && !canSyncTakeawayKiosk(kioskId)) continue;
          const nextMgrs = computeDirectManagerUidsForTarget(
            targetProfile,
            freshProfiles,
            kioskStoreMap.get(kioskId) || ''
          );
          if (!hasExactUidSet(data.managerUids, nextMgrs)) {
            ops.push((batch) =>
              batch.update(d.ref, { managerUids: nextMgrs, updatedAt: serverTimestamp() })
            );
          }
        }
      }

      if (openingAttSyncSnap) {
        for (const d of openingAttSyncSnap.docs) {
          const data = d.data();
          const targetProfile = freshProfileMap.get(String(data.userId || ''));
          const storeId = String(data.storeId || '');
          const nextMgrs = computeDirectManagerUidsForTarget(targetProfile, freshProfiles, storeId);
          if (!hasExactUidSet(data.managerUids, nextMgrs) || needsSync(data.teamUids)) {
            ops.push((batch) =>
              batch.update(d.ref, {
                managerUids: nextMgrs,
                teamUids: mergedUids,
                updatedAt: serverTimestamp(),
              })
            );
          }
        }
      }

      if (kioskFbSnap) {
        for (const d of kioskFbSnap.docs) {
          const data = d.data();
          const kioskId = String(data.kioskId || '');
          if (!canSyncTakeawayKiosk(kioskId)) continue;
          const nextMgrs = computeKioskManagerUids(kioskId);
          if (!hasExactUidSet(data.managerUids, nextMgrs)) {
            ops.push((batch) =>
              batch.update(d.ref, { managerUids: nextMgrs, updatedAt: serverTimestamp() })
            );
          }
        }
      }

      if (adjSnap) {
        for (const d of adjSnap.docs) {
          const data = d.data();
          const targetProfile = freshProfileMap.get(String(data.userId || ''));
          const fallbackStoreId = String(data.storeId || kioskStoreMap.get(String(data.kioskId || '')) || '');
          const nextMgrs = computeDirectManagerUidsForTarget(
            targetProfile,
            freshProfiles,
            fallbackStoreId
          );
          if (!hasExactUidSet(data.managerUids, nextMgrs)) {
            ops.push((batch) =>
              batch.update(d.ref, { managerUids: nextMgrs, updatedAt: serverTimestamp() })
            );
          }
        }
      }

      if (payrollRatesSnap) {
        for (const d of payrollRatesSnap.docs) {
          const data = d.data();
          const targetProfile = freshProfileMap.get(String(data.userId || d.id));
          const nextMgrs = computePayrollManagerUidsForTarget(
            targetProfile,
            freshProfiles,
            String(data.storeId || '')
          );
          if (!hasExactUidSet(data.managerUids, nextMgrs)) {
            ops.push((batch) =>
              batch.update(d.ref, {
                managerUids: nextMgrs,
                updatedByUid: firebaseUser.uid,
                updatedAt: serverTimestamp(),
              })
            );
          }
        }
      }

      if (payrollEntriesSnap) {
        for (const d of payrollEntriesSnap.docs) {
          const data = d.data();
          const targetProfile = freshProfileMap.get(String(data.userId || ''));
          const nextMgrs = computePayrollManagerUidsForTarget(
            targetProfile,
            freshProfiles,
            String(data.storeId || '')
          );
          if (!hasExactUidSet(data.managerUids, nextMgrs)) {
            ops.push((batch) =>
              batch.update(d.ref, { managerUids: nextMgrs, updatedAt: serverTimestamp() })
            );
          }
        }
      }

      if (officialPayslipsSnap) {
        for (const d of officialPayslipsSnap.docs) {
          const data = d.data();
          const docStoreId = String(data.storeId || '');
          if (
            !canActorClosePayrollPeriod({
              actorRole: sessionCapabilities.role,
              actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
              actorStoreId: currentUser?.storeId,
              storeId: docStoreId,
            })
          ) {
            continue;
          }
          const targetProfile = freshProfileMap.get(String(data.userId || ''));
          const nextMgrs = computePayrollManagerUidsForTarget(
            targetProfile,
            freshProfiles,
            docStoreId
          );
          if (!hasExactUidSet(data.managerUids, nextMgrs)) {
            ops.push((batch) =>
              batch.update(d.ref, { managerUids: nextMgrs, updatedAt: serverTimestamp() })
            );
          }
        }
      }

      if (convsSnap) {
        for (const d of convsSnap.docs) {
          const data = d.data();
          const memberIdsList = Array.isArray(data.memberIds) ? (data.memberIds as string[]) : [];
          const adminIdsList = Array.isArray(data.adminUserIds) ? (data.adminUserIds as string[]) : [];
          const existingMemberUids = Array.isArray(data.memberUids) ? (data.memberUids as string[]) : [];
          const existingAdminUids = Array.isArray(data.adminUids) ? (data.adminUids as string[]) : [];
          const createdByUidStr = String(data.createdByUid || '');

          const nextMemberUids = boundTeamUids([
            ...existingMemberUids,
            ...memberIdsList.map((id) => staffUidMap.get(id) || '').filter(Boolean),
            ...(createdByUidStr ? [createdByUidStr] : []),
          ]);
          const nextAdminUids = boundTeamUids([
            ...existingAdminUids,
            ...adminIdsList.map((id) => staffUidMap.get(id) || '').filter(Boolean),
            ...(data.kind === 'group' && createdByUidStr ? [createdByUidStr] : []),
          ]);

          if (
            !hasExactUidSet(existingMemberUids, nextMemberUids) ||
            !hasExactUidSet(existingAdminUids, nextAdminUids)
          ) {
            ops.push((batch) =>
              batch.update(d.ref, {
                memberUids: nextMemberUids,
                adminUids: nextAdminUids,
                updatedAt: serverTimestamp(),
              })
            );
          }
        }
      }

      await commitInChunks(ops);
    },
    [
      activeTeamUids,
      computeDirectManagerUidsForTarget,
      computePayrollManagerUidsForTarget,
      currentUser?.storeId,
      firebaseUser,
      sessionCapabilities.assignedKioskIds,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.canApproveGoogleLink,
      sessionCapabilities.canManageTakeawayChain,
      sessionCapabilities.canManageUsers,
      sessionCapabilities.canScheduleOpenings,
      sessionCapabilities.role,
      takeawayKiosks,
    ]
  );

  // Automatically keep teamUids synced on all openings/profiles when a scheduling Manager or Admin has active linked users
  const lastSyncedSignatureRef = useRef<string>('');
  useEffect(() => {
    if (
      (!sessionCapabilities.canScheduleOpenings && !sessionCapabilities.canManageUsers) ||
      authGateState !== 'ready' ||
      activeTeamUids.length === 0
    ) {
      return;
    }
    const signature = [...activeTeamUids].sort().join(',');
    const hasMissing = staffProfilesRaw.some((p) => {
      const set = new Set(p.teamUids || []);
      return activeTeamUids.some((u) => !set.has(u));
    });
    if (hasMissing && lastSyncedSignatureRef.current !== signature) {
      lastSyncedSignatureRef.current = signature;
      void syncTeamUidsEverywhere().catch(() => {});
    }
  }, [
    sessionCapabilities.canScheduleOpenings,
    sessionCapabilities.canManageUsers,
    authGateState,
    activeTeamUids,
    staffProfilesRaw,
    syncTeamUidsEverywhere,
  ]);

  // One-time idempotent migration: promote legacy staffProfiles.department values into Store docs and backfill storeId
  const storeMigrationAttemptedRef = useRef<string | null>(null);
  useEffect(() => {
    if (
      !firebaseUser ||
      authGateState !== 'ready' ||
      !isFullAdminRole(sessionCapabilities.role) ||
      !storesLoaded ||
      staffProfilesRaw.length === 0
    ) {
      return;
    }
    if (storeMigrationAttemptedRef.current === firebaseUser.uid) return;
    storeMigrationAttemptedRef.current = firebaseUser.uid;

    void (async () => {
      try {
        const metaRef = doc(db, 'appMeta', 'storeMigration_v1');
        const [metaSnap, freshStoresSnap, freshProfilesSnap] = await Promise.all([
          getDoc(metaRef).catch(() => null),
          getDocs(collection(db, 'stores')),
          getDocs(collection(db, 'staffProfiles')),
        ]);

        const storeByKey = new Map<string, { id: string; name: string }>();
        const existingCodes = new Set<string>();
        for (const d of freshStoresSnap.docs) {
          const data = d.data();
          const name = clampString(data.name, 120);
          const key = normalizeStoreNameKey(name);
          if (key) storeByKey.set(key, { id: d.id, name });
          const code = clampString(data.code, 40).toUpperCase();
          if (code) existingCodes.add(code);
        }

        const ops: Array<(batch: WriteBatch) => void> = [];

        if (!metaSnap?.exists()) {
          let seq = freshStoresSnap.size + 1;
          for (const pDoc of freshProfilesSnap.docs) {
            const dept = clampString(pDoc.data().department, 120);
            const key = normalizeStoreNameKey(dept);
            if (!key || storeByKey.has(key)) continue;

            const storeId = `str_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
            let code = `CH${String(seq).padStart(2, '0')}`;
            while (existingCodes.has(code)) {
              seq += 1;
              code = `CH${String(seq).padStart(2, '0')}`;
            }
            existingCodes.add(code);
            seq += 1;

            storeByKey.set(key, { id: storeId, name: dept });
            ops.push((batch) =>
              batch.set(doc(db, 'stores', storeId), {
                id: storeId,
                code,
                name: dept,
                address: '',
                notes: 'Tạo tự động từ dữ liệu Bộ phận cũ',
                isActive: true,
                createdBy: myStaffId || 'admin',
                createdByUid: firebaseUser.uid,
                teamUids: activeTeamUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              })
            );
          }

          ops.push((batch) =>
            batch.set(metaRef, {
              id: 'storeMigration_v1',
              migratedBy: firebaseUser.uid,
              usersCount: freshProfilesSnap.size,
              openingsCount: 0,
              assignmentsCount: 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }

        for (const pDoc of freshProfilesSnap.docs) {
          const data = pDoc.data();
          const currentStoreId = String(data.storeId || '');
          const deptKey = normalizeStoreNameKey(String(data.department || ''));
          if (!currentStoreId && deptKey) {
            const matchedStore = storeByKey.get(deptKey);
            if (matchedStore) {
              ops.push((batch) =>
                batch.update(pDoc.ref, {
                  storeId: matchedStore.id,
                  department: matchedStore.name,
                  updatedAt: serverTimestamp(),
                })
              );
            }
          }
        }

        if (ops.length > 0) {
          await commitInChunks(ops);
        }
      } catch {
        // Non-fatal; next Admin session will retry if storeMigration_v1 was not persisted
      }
    })();
  }, [
    firebaseUser,
    authGateState,
    sessionCapabilities.canApproveGoogleLink,
    storesLoaded,
    staffProfilesRaw.length,
    myStaffId,
    activeTeamUids,
  ]);

  const createOpening = useCallback(
    async (payload: OpeningPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!sessionCapabilities.canScheduleOpenings) {
        throw new Error('Tài khoản Quản lý của bạn chưa được cấp quyền tạo hoặc xếp lịch khai trương.');
      }

      const customerName = clampString(payload.customerName, 160);
      const locationName = clampString(payload.locationName || customerName, 160);
      const address = clampString(payload.address, 400);
      const startDate = validateDateYMD(payload.startDate, 'Ngày bắt đầu');
      const endDate = validateDateYMD(payload.endDate, 'Ngày kết thúc');
      const lat = clampCoord(payload.lat, -90, 90);
      const lng = clampCoord(payload.lng, -180, 180);
      const safeInputMapsUrl = sanitizeSafeHttpUrl(payload.mapsUrl, 1000);
      const mapsUrl =
        safeInputMapsUrl ||
        (lat !== null && lng !== null ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : '');
      const notes = clampString(payload.notes, 2000);
      const staffSchedule = normalizeStaffScheduleEntries(payload.staffSchedule || []);

      if (!customerName || startDate > endDate || staffSchedule.length === 0) {
        throw new Error('Dữ liệu lịch khai trương chưa đầy đủ hoặc không hợp lệ.');
      }

      const openingId = `op_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const staffLookup = new Map(staffProfilesRaw.map((u) => [u.id, u]));
      const requestedPicId = clampString(payload.picUserId || '', 128);
      let picUserId = '';
      let picName = '';
      if (requestedPicId) {
        assertValidId(requestedPicId, 'ID người phụ trách');
        const picStaff = staffLookup.get(requestedPicId);
        if (!picStaff || !picStaff.isActive || normalizeUserRole(picStaff.role) !== 'owner') {
          throw new Error('Người phụ trách (PIC) được chọn phải là tài khoản vai trò Owner đang hoạt động.');
        }
        picUserId = picStaff.id;
        picName = clampString(picStaff.internalName, 120);
      }

      const initialNotesRevision = notes.trim() ? 1 : 0;
      const noteSnippet = formatOpeningNotesNotificationSnippet(notes, 260);

      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) =>
            batch.set(doc(db, 'openings', openingId), {
              id: openingId,
              customerName,
              locationName,
              address,
              lat,
              lng,
              mapsUrl,
              startDate,
              endDate,
              notes,
              notesRevision: initialNotesRevision,
              picUserId,
              picName,
              status: 'active',
              createdBy: currentUser.id,
              createdByUid: firebaseUser.uid,
              teamUids: activeTeamUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
        ];

        const userDaysMap = new Map<string, string[]>();
        for (const entry of staffSchedule) {
          const staff = staffLookup.get(entry.userId);
          if (!staff) continue;
          const asgId = `asg_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'assignments', asgId), {
              id: asgId,
              openingId,
              userId: entry.userId,
              assigneeUid: staff.linkedUid || '',
              workDate: validateDateYMD(entry.workDate),
              session: entry.session,
              confirmationStatus: 'pending',
              busyNote: '',
              noteConfirmedRevision: 0,
              teamUids: activeTeamUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          const list = userDaysMap.get(entry.userId) || [];
          list.push(entry.workDate);
          userDaysMap.set(entry.userId, list);
        }

        const pushPayloads: Array<{ recipientId: string; body: string }> = [];
        for (const [recipientId, dates] of userDaysMap.entries()) {
          const staff = staffLookup.get(recipientId);
          const uniqueDates = Array.from(new Set(dates)).sort();
          const dateSummary = formatDateRunsSummary(uniqueDates, true);
          const body = noteSnippet
            ? `Bạn được phân công đi ${locationName} (${uniqueDates.length} ngày: ${dateSummary}). Lưu ý: "${noteSnippet}". Vui lòng xác nhận.`
            : `Bạn được phân công đi ${locationName} (${uniqueDates.length} ngày: ${dateSummary}). Vui lòng xác nhận.`;
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: recipientId,
              recipientUid: staff?.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId,
              type: 'assigned',
              title: clampString(`Lịch khai trương mới: ${customerName}`, 200),
              message: clampString(body, 1000),
              requiresConfirmation: true,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          pushPayloads.push({ recipientId, body });
        }

        await commitInChunks(ops);

        for (const p of pushPayloads) {
          dispatchPush(
            [p.recipientId],
            `Lịch khai trương mới: ${customerName}`,
            p.body,
            openingId,
            true
          );
        }

        const createChanges = [
          createAuditChange('locationName', 'Điểm khai trương', '', locationName),
          createAuditChange(
            'dateRange',
            'Thời gian',
            '',
            `${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)}`
          ),
          picName ? createAuditChange('picUserId', 'Người phụ trách (PIC)', '', picName) : null,
          createAuditChange(
            'assignments',
            'Nhân sự phân công',
            '',
            summarizeAssignmentsForAudit(staffSchedule, staffLookup)
          ),
          notes ? createAuditChange('notes', 'Ghi chú cho nhân sự', '', notes) : null,
        ].filter((c): c is AuditLogChangeItem => Boolean(c));

        void recordAuditLog({
          module: 'opening',
          actionType: 'opening_create',
          targetType: 'opening',
          targetId: openingId,
          openingId,
          targetLabel: `${customerName} · ${locationName}`,
          changes: createChanges,
          summary: `Tạo lịch khai trương ${locationName} (${formatDisplayDate(startDate)}–${formatDisplayDate(endDate)}) · ${userDaysMap.size} nhân sự`,
        });

        pushToast({
          title: 'Đã tạo lịch khai trương',
          message: 'Đã lưu lên đám mây & đồng bộ tới nhân sự được phân công.',
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `openings/${openingId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canScheduleOpenings,
      staffProfilesRaw,
      activeTeamUids,
      dispatchPush,
      recordAuditLog,
      pushToast,
    ]
  );

  const updateOpening = useCallback(
    async (id: string, payload: OpeningPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!sessionCapabilities.canScheduleOpenings) {
        throw new Error('Tài khoản Quản lý của bạn chưa được cấp quyền tạo hoặc xếp lịch khai trương.');
      }
      assertValidId(id, 'ID sự kiện');

      const existingOp = openings.find((o) => o.id === id);
      if (!existingOp) throw new Error('Không tìm thấy lịch khai trương.');

      const customerName = clampString(payload.customerName, 160);
      const locationName = clampString(payload.locationName || customerName, 160);
      const address = clampString(payload.address, 400);
      const startDate = validateDateYMD(payload.startDate, 'Ngày bắt đầu');
      const endDate = validateDateYMD(payload.endDate, 'Ngày kết thúc');
      const lat = clampCoord(payload.lat, -90, 90);
      const lng = clampCoord(payload.lng, -180, 180);
      const safeInputMapsUrl = sanitizeSafeHttpUrl(payload.mapsUrl, 1000);
      const mapsUrl =
        safeInputMapsUrl ||
        (lat !== null && lng !== null ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : '');
      const notes = clampString(payload.notes, 2000);
      const staffSchedule = normalizeStaffScheduleEntries(payload.staffSchedule || []);

      if (!customerName || startDate > endDate || staffSchedule.length === 0) {
        throw new Error('Dữ liệu cập nhật lịch khai trương không hợp lệ.');
      }

      const oldAssignments = assignments.filter((a) => a.openingId === id);
      const staffLookup = new Map(staffProfilesRaw.map((u) => [u.id, u]));
      const validSchedule = staffSchedule.filter((entry) => staffLookup.has(entry.userId));

      const existingPicId = clampString(existingOp.picUserId || '', 128);
      const existingPicName = clampString(existingOp.picName || '', 120);
      let nextPicUserId = existingPicId;
      let nextPicName = existingPicName;
      let picExplicitlyEditable = false;

      if (payload.picUserId !== undefined) {
        const requestedPicId = clampString(payload.picUserId, 128);
        picExplicitlyEditable = true;
        if (!requestedPicId) {
          nextPicUserId = '';
          nextPicName = '';
        } else if (requestedPicId === existingPicId) {
          const existingStaff = staffLookup.get(requestedPicId);
          nextPicUserId = existingPicId;
          nextPicName =
            existingStaff && existingStaff.isActive && normalizeUserRole(existingStaff.role) === 'owner'
              ? clampString(existingStaff.internalName, 120)
              : existingPicName;
        } else {
          assertValidId(requestedPicId, 'ID người phụ trách');
          const picStaff = staffLookup.get(requestedPicId);
          if (!picStaff || !picStaff.isActive || normalizeUserRole(picStaff.role) !== 'owner') {
            throw new Error('Người phụ trách (PIC) được chọn phải là tài khoản vai trò Owner đang hoạt động.');
          }
          nextPicUserId = picStaff.id;
          nextPicName = clampString(picStaff.internalName, 120);
        }
      }

      const plan = resolveOpeningUpdatePlan(
        existingOp,
        {
          customerName,
          locationName,
          address,
          lat,
          lng,
          mapsUrl,
          notes,
          startDate,
          endDate,
        },
        oldAssignments,
        validSchedule,
        () => `asg_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`
      );

      const noteSnippet = formatOpeningNotesNotificationSnippet(notes, 280);
      const outboundPushes: Array<{
        uid: string;
        title: string;
        message: string;
        requiresConfirmation: boolean;
      }> = [];

      try {
        const openingUpdateFields: Record<string, unknown> = {
          customerName,
          locationName,
          address,
          lat,
          lng,
          mapsUrl,
          startDate,
          endDate,
          notes,
          notesRevision: plan.nextNotesRevision,
          teamUids: activeTeamUids,
          updatedAt: serverTimestamp(),
        };
        if (picExplicitlyEditable) {
          openingUpdateFields.picUserId = nextPicUserId;
          openingUpdateFields.picName = nextPicName;
        }

        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) => batch.update(doc(db, 'openings', id), openingUpdateFields),
        ];

        const oldAssignmentIds = new Set(oldAssignments.map((a) => a.id));
        const retainedAssignmentIds = new Set(plan.assignments.map((a) => a.id));

        for (const old of oldAssignments) {
          if (!retainedAssignmentIds.has(old.id)) {
            ops.push((batch) => batch.delete(doc(db, 'assignments', old.id)));
          }
        }

        for (const asg of plan.assignments) {
          const staff = staffLookup.get(asg.userId);
          if (!staff) continue;
          const asgRef = doc(db, 'assignments', asg.id);
          if (oldAssignmentIds.has(asg.id)) {
            ops.push((batch) =>
              batch.update(asgRef, {
                workDate: validateDateYMD(asg.workDate),
                session: asg.session,
                confirmationStatus: asg.confirmationStatus,
                busyNote: clampString(asg.busyNote, 500),
                noteConfirmedRevision: asg.noteConfirmedRevision,
                assigneeUid: staff.linkedUid || '',
                teamUids: activeTeamUids,
                updatedAt: serverTimestamp(),
              })
            );
          } else {
            ops.push((batch) =>
              batch.set(asgRef, {
                id: asg.id,
                openingId: id,
                userId: asg.userId,
                assigneeUid: staff.linkedUid || '',
                workDate: validateDateYMD(asg.workDate),
                session: asg.session,
                confirmationStatus: asg.confirmationStatus,
                busyNote: clampString(asg.busyNote, 500),
                noteConfirmedRevision: asg.noteConfirmedRevision,
                teamUids: activeTeamUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              })
            );
          }
        }

        for (const uid of plan.withdrawnUserIds) {
          const staff = staffLookup.get(uid);
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          const title = clampString(`Thay đổi nhân sự: ${customerName}`, 200);
          const message = clampString(
            `Bạn đã được rút khỏi danh sách phân công khai trương tại ${locationName}.`,
            1000
          );
          ops.push((batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: uid,
              recipientUid: staff?.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: id,
              type: 'updated',
              title,
              message,
              requiresConfirmation: false,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          outboundPushes.push({ uid, title, message, requiresConfirmation: false });
        }

        for (const uUpdate of plan.userUpdates) {
          const staff = staffLookup.get(uUpdate.userId);
          const uniqueDates = Array.from(new Set(uUpdate.dates)).sort();
          const dateRangeText = `${uniqueDates.length} ngày: ${formatDateRunsSummary(uniqueDates, true)}`;
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;

          let title: string;
          let message: string;
          let notifType: 'assigned' | 'updated' | 'confirmation_requested' = 'updated';
          if (uUpdate.kind === 'assigned') {
            notifType = 'assigned';
            title = clampString(`Lịch khai trương mới: ${customerName}`, 200);
            message = clampString(
              noteSnippet
                ? `Bạn được phân công đi ${locationName} (${dateRangeText}). Lưu ý: "${noteSnippet}". Vui lòng xác nhận.`
                : `Bạn được phân công đi ${locationName} (${dateRangeText}). Vui lòng xác nhận.`,
              1000
            );
          } else if (uUpdate.kind === 'time_changed') {
            const noteSuffix = uUpdate.notesUpdated
              ? noteSnippet
                ? ` Lưu ý mới: "${noteSnippet}".`
                : ' Ghi chú cho nhân sự đã được cập nhật/gỡ bỏ.'
              : '';
            title = clampString(
              uUpdate.requiresConfirmation
                ? `Thay đổi lịch: ${customerName}`
                : `Điều chỉnh lịch: ${customerName}`,
              200
            );
            message = clampString(
              uUpdate.requiresConfirmation
                ? `Thời gian lịch đi ${locationName} (${dateRangeText}) đã thay đổi.${noteSuffix} Vui lòng xác nhận lại.`
                : `Lịch đi ${locationName} đã được rút gọn (${dateRangeText}). Các ca giữ nguyên vẫn bảo toàn trạng thái xác nhận.`,
              1000
            );
          } else if (uUpdate.kind === 'notes_updated') {
            notifType = 'confirmation_requested';
            title = clampString(`Cập nhật lưu ý mới: ${customerName}`, 200);
            message = clampString(
              noteSnippet
                ? `Ghi chú mới tại ${locationName} (${dateRangeText}): "${noteSnippet}". Vui lòng xem và xác nhận đã nắm lưu ý.`
                : `Ghi chú cho nhân sự tại ${locationName} (${dateRangeText}) đã được gỡ bỏ/cập nhật. Vui lòng xem và xác nhận lại thông tin.`,
              1000
            );
          } else {
            title = clampString(`Cập nhật thông tin: ${customerName}`, 200);
            message = clampString(
              address
                ? `Thông tin điểm khai trương ${locationName} (${address}) đã được cập nhật. Thời gian lịch trình của bạn không đổi nên không cần xác nhận lại.`
                : `Thông tin điểm khai trương ${locationName} đã được cập nhật. Thời gian lịch trình của bạn không đổi nên không cần xác nhận lại.`,
              1000
            );
          }

          ops.push((batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: uUpdate.userId,
              recipientUid: staff?.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: id,
              type: notifType,
              title,
              message,
              requiresConfirmation: uUpdate.requiresConfirmation,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          outboundPushes.push({
            uid: uUpdate.userId,
            title,
            message,
            requiresConfirmation: uUpdate.requiresConfirmation,
          });
        }

        await commitInChunks(ops);

        for (const p of outboundPushes) {
          dispatchPush([p.uid], p.title, p.message, id, p.requiresConfirmation);
        }

        const openingChanges = computeOpeningChanges(existingOp, {
          customerName,
          locationName,
          address,
          startDate,
          endDate,
          notes,
          picName: picExplicitlyEditable ? nextPicName : undefined,
          assignmentSummaryBefore: summarizeAssignmentsForAudit(oldAssignments, staffLookup),
          assignmentSummaryAfter: summarizeAssignmentsForAudit(plan.assignments, staffLookup),
        });

        void recordAuditLog({
          module: 'opening',
          actionType: 'opening_update',
          targetType: 'opening',
          targetId: id,
          openingId: id,
          targetLabel: `${customerName} · ${locationName}`,
          changes: openingChanges,
          summary:
            openingChanges.length > 0
              ? `Cập nhật lịch ${locationName}: thay đổi ${openingChanges.map((c) => c.label.toLowerCase()).join(', ')}`
              : `Cập nhật thông tin lịch khai trương ${locationName}`,
        });

        pushToast({
          title: 'Đã cập nhật lịch',
          message: 'Dữ liệu mới đã đồng bộ tức thì tới các thiết bị.',
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `openings/${id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canScheduleOpenings,
      openings,
      assignments,
      staffProfilesRaw,
      activeTeamUids,
      dispatchPush,
      recordAuditLog,
      pushToast,
    ]
  );

  const updateOpeningPic = useCallback(
    async (id: string, picUserIdInput: string) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!sessionCapabilities.canScheduleOpenings) {
        throw new Error('Chỉ tài khoản có quyền tạo và sửa lịch mới được chọn hoặc thay đổi người phụ trách (PIC).');
      }
      assertValidId(id, 'ID sự kiện');
      const existingOp = openings.find((o) => o.id === id);
      if (!existingOp) throw new Error('Không tìm thấy lịch khai trương.');
      if (
        existingOp.status !== 'active' &&
        currentUser.role !== 'admin' &&
        !sessionCapabilities.isBootstrapSession
      ) {
        throw new Error('Chỉ có thể cập nhật người phụ trách cho lịch đang hoạt động.');
      }

      const requestedPicId = clampString(picUserIdInput || '', 128);
      const staffLookup = new Map(staffProfilesRaw.map((u) => [u.id, u]));
      let nextPicUserId = '';
      let nextPicName = '';
      if (requestedPicId) {
        assertValidId(requestedPicId, 'ID người phụ trách');
        const picStaff = staffLookup.get(requestedPicId);
        if (!picStaff || !picStaff.isActive || normalizeUserRole(picStaff.role) !== 'owner') {
          throw new Error('Người phụ trách (PIC) được chọn phải là tài khoản vai trò Owner đang hoạt động.');
        }
        nextPicUserId = picStaff.id;
        nextPicName = clampString(picStaff.internalName, 120);
      }

      const prevPicId = clampString(existingOp.picUserId || '', 128);
      const prevPicName = clampString(existingOp.picName || '', 120);
      if (prevPicId === nextPicUserId && prevPicName === nextPicName) {
        return;
      }

      try {
        await updateDoc(doc(db, 'openings', id), {
          picUserId: nextPicUserId,
          picName: nextPicName,
          updatedAt: serverTimestamp(),
        });

        const picChange = createAuditChange(
          'picUserId',
          'Người phụ trách (PIC)',
          prevPicName,
          nextPicName
        );
        void recordAuditLog({
          module: 'opening',
          actionType: 'opening_update',
          targetType: 'opening',
          targetId: id,
          openingId: id,
          targetLabel: `${existingOp.customerName} · ${existingOp.locationName}`,
          changes: picChange ? [picChange] : [],
          summary: nextPicName
            ? `Chỉ định PIC lịch ${existingOp.locationName}: ${nextPicName}`
            : `Gỡ người phụ trách (PIC) lịch ${existingOp.locationName}`,
        });

        pushToast({
          title: nextPicName ? 'Đã cập nhật người phụ trách' : 'Đã gỡ người phụ trách (PIC)',
          message: nextPicName
            ? `PIC của ${existingOp.locationName}: ${nextPicName}.`
            : `Đã bỏ chọn PIC tại ${existingOp.locationName}.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `openings/${id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canScheduleOpenings,
      sessionCapabilities.isBootstrapSession,
      openings,
      staffProfilesRaw,
      recordAuditLog,
      pushToast,
    ]
  );

  const cancelOpening = useCallback(
    async (id: string) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!sessionCapabilities.canScheduleOpenings) {
        throw new Error('Tài khoản Quản lý của bạn chưa được cấp quyền tạo hoặc xếp lịch khai trương.');
      }
      assertValidId(id, 'ID sự kiện');
      const opening = openings.find((o) => o.id === id);
      if (!opening) throw new Error('Không tìm thấy lịch khai trương.');

      const opAsgs = assignments.filter((a) => a.openingId === id);
      const assignedUserIds = Array.from(new Set(opAsgs.map((a) => a.userId)));
      const effectiveSummary = formatDateRunsSummary(getOpeningEffectiveDates(opening, opAsgs), true);
      const staffLookup = new Map(staffProfilesRaw.map((u) => [u.id, u]));
      const cancelMsg = `Lịch khai trương tại ${opening.locationName} (${effectiveSummary}) đã bị hủy bởi ${currentUser.internalName}.`;

      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) =>
            batch.update(doc(db, 'openings', id), {
              status: 'cancelled',
              updatedAt: serverTimestamp(),
            }),
        ];

        for (const uid of assignedUserIds) {
          const staff = staffLookup.get(uid);
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: uid,
              recipientUid: staff?.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: id,
              type: 'cancelled',
              title: clampString(`Hủy lịch khai trương: ${opening.customerName}`, 200),
              message: clampString(cancelMsg, 1000),
              requiresConfirmation: false,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }

        await commitInChunks(ops);
        dispatchPush(
          assignedUserIds,
          `Hủy lịch khai trương: ${opening.customerName}`,
          cancelMsg,
          id
        );
        void recordAuditLog({
          module: 'opening',
          actionType: 'opening_cancel',
          targetType: 'opening',
          targetId: id,
          openingId: id,
          targetLabel: `${opening.customerName} · ${opening.locationName}`,
          changes: [
            createAuditChange('status', 'Trạng thái lịch', 'Đang hoạt động', 'Đã hủy')!,
          ],
          summary: `Hủy lịch khai trương ${opening.locationName} (${effectiveSummary})`,
        });
        pushToast({
          title: 'Đã hủy lịch khai trương',
          message: 'Thông báo hủy đã được gửi tới nhân sự liên quan.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `openings/${id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canScheduleOpenings,
      openings,
      assignments,
      staffProfilesRaw,
      dispatchPush,
      recordAuditLog,
      pushToast,
    ]
  );

  const restoreOpening = useCallback(
    async (id: string) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!sessionCapabilities.canScheduleOpenings) {
        throw new Error('Tài khoản Quản lý của bạn chưa được cấp quyền tạo hoặc xếp lịch khai trương.');
      }
      assertValidId(id, 'ID sự kiện');
      const opening = openings.find((o) => o.id === id);
      if (!opening) throw new Error('Không tìm thấy lịch khai trương.');

      const opAsgs = assignments.filter((a) => a.openingId === id);
      const assignedUserIds = Array.from(new Set(opAsgs.map((a) => a.userId)));
      const effectiveSummary = formatDateRunsSummary(getOpeningEffectiveDates(opening, opAsgs), true);
      const staffLookup = new Map(staffProfilesRaw.map((u) => [u.id, u]));
      const restoreTitle = `Khôi phục lịch khai trương: ${opening.customerName}`;
      const restoreMsg = `Lịch khai trương tại ${opening.locationName} (${effectiveSummary}) đã được khôi phục hoạt động bởi ${currentUser.internalName}.`;

      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) =>
            batch.update(doc(db, 'openings', id), {
              status: 'active',
              updatedAt: serverTimestamp(),
            }),
        ];

        for (const uid of assignedUserIds) {
          const staff = staffLookup.get(uid);
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: uid,
              recipientUid: staff?.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: id,
              type: 'updated',
              title: clampString(restoreTitle, 200),
              message: clampString(restoreMsg, 1000),
              requiresConfirmation: false,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }

        await commitInChunks(ops);
        dispatchPush(assignedUserIds, restoreTitle, restoreMsg, id);
        void recordAuditLog({
          module: 'opening',
          actionType: 'opening_restore',
          targetType: 'opening',
          targetId: id,
          openingId: id,
          targetLabel: `${opening.customerName} · ${opening.locationName}`,
          changes: [
            createAuditChange('status', 'Trạng thái lịch', 'Đã hủy', 'Đang hoạt động')!,
          ],
          summary: `Khôi phục lịch khai trương ${opening.locationName} (${effectiveSummary})`,
        });
        pushToast({
          title: 'Đã khôi phục lịch khai trương',
          message: 'Sự kiện đã hoạt động trở lại và thông báo tới nhân sự.',
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `openings/${id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canScheduleOpenings,
      openings,
      assignments,
      staffProfilesRaw,
      dispatchPush,
      recordAuditLog,
      pushToast,
    ]
  );

  const deleteOpening = useCallback(
    async (id: string) => {
      if (!sessionCapabilities.canScheduleOpenings) {
        throw new Error('Tài khoản Quản lý của bạn chưa được cấp quyền tạo hoặc xếp lịch khai trương.');
      }
      assertValidId(id, 'ID sự kiện');
      const existingOp = openings.find((o) => o.id === id);
      try {
        const [asgSnap, notifSnap] = await Promise.all([
          getDocs(query(collection(db, 'assignments'), where('openingId', '==', id))).catch(() => null),
          getDocs(query(collection(db, 'notifications'), where('openingId', '==', id))).catch(() => null),
        ]);

        const ops: Array<(batch: WriteBatch) => void> = [];
        const asgIdsToDelete = new Set<string>(
          assignments.filter((x) => x.openingId === id).map((x) => x.id)
        );
        if (asgSnap) {
          for (const d of asgSnap.docs) asgIdsToDelete.add(d.id);
        }
        for (const asgId of asgIdsToDelete) {
          ops.push((batch) => batch.delete(doc(db, 'assignments', asgId)));
        }

        if (notifSnap) {
          for (const d of notifSnap.docs) {
            ops.push((batch) => batch.delete(d.ref));
          }
        }

        ops.push((batch) => batch.delete(doc(db, 'reminderSchedules', id)));
        ops.push((batch) => batch.delete(doc(db, 'openings', id)));

        await commitInChunks(ops);
        void recordAuditLog({
          module: 'opening',
          actionType: 'opening_delete',
          targetType: 'opening',
          targetId: id,
          openingId: id,
          targetLabel: existingOp ? `${existingOp.customerName} · ${existingOp.locationName}` : id,
          changes: existingOp
            ? [
                createAuditChange(
                  'status',
                  'Trạng thái lịch',
                  existingOp.status === 'cancelled' ? 'Đã hủy' : 'Đang hoạt động',
                  'Đã xóa vĩnh viễn'
                )!,
              ]
            : undefined,
          summary: `Xóa vĩnh viễn lịch khai trương ${existingOp ? `${existingOp.locationName} (${formatDisplayDate(existingOp.startDate)})` : id}`,
        });
        pushToast({
          title: 'Đã xóa lịch khai trương',
          message: 'Sự kiện và các dữ liệu phân công, thông báo liên quan đã được xóa.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `openings/${id}`);
      }
    },
    [openings, assignments, sessionCapabilities.canScheduleOpenings, recordAuditLog, pushToast]
  );

  const respondAssignment = useCallback(
    async (
      openingId: string,
      status: ConfirmationStatus,
      busyNote = '',
      options?: RespondAssignmentOptions
    ) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(openingId, 'ID sự kiện');
      const respondKey = `${currentUser.id}::${openingId}`;
      if (respondInFlightKeysRef.current.has(respondKey)) {
        return;
      }

      const opening = openings.find((o) => o.id === openingId);
      if (!opening) throw new Error('Không tìm thấy lịch khai trương.');

      const currentAssignments = assignmentsRef.current;
      const currentNotifications = notificationsRef.current;
      const myAsgs = currentAssignments.filter(
        (a) => a.openingId === openingId && a.userId === currentUser.id
      );
      if (myAsgs.length === 0) {
        throw new Error('Bạn không có phân công trong lịch khai trương này.');
      }

      const { targets, affectedDates, nextBusyNote } = resolveAssignmentsToRespond(
        myAsgs,
        status,
        busyNote,
        options
      );
      if (targets.length === 0) {
        throw new Error('Không tìm thấy ngày hoặc ca phù hợp để cập nhật phản hồi.');
      }

      const hasChange = hasEffectiveAssignmentResponseChange({
        opening,
        targets,
        status,
        nextBusyNote,
      });

      const unreadConfirmationNotifications = currentNotifications.filter(
        (n) => n.openingId === openingId && n.requiresConfirmation && !n.isRead
      );

      if (!hasChange) {
        if (unreadConfirmationNotifications.length > 0) {
          respondInFlightKeysRef.current.add(respondKey);
          const unreadIds = new Set(unreadConfirmationNotifications.map((n) => n.id));
          const readTimestamp = new Date().toISOString();
          setNotifications((curr) => {
            const nextList = curr.map((n) =>
              unreadIds.has(n.id) ? { ...n, isRead: true, updatedAt: readTimestamp } : n
            );
            notificationsRef.current = nextList;
            return nextList;
          });
          try {
            const readOps: Array<(batch: WriteBatch) => void> = unreadConfirmationNotifications.map(
              (n) => (batch) =>
                batch.update(doc(db, 'notifications', n.id), {
                  isRead: true,
                  updatedAt: serverTimestamp(),
                })
            );
            await commitInChunks(readOps);
          } catch {
            // Silently ignore secondary read-mark failures on already-satisfied responses
          } finally {
            respondInFlightKeysRef.current.delete(respondKey);
          }
        }
        return;
      }

      respondInFlightKeysRef.current.add(respondKey);

      const openingNotesRevision = Number(opening.notesRevision || 0);
      const isAckNoteOnly = Boolean(options?.acknowledgeNoteOnly);
      const hadPendingNoteUpdate = isUserPendingOpeningNoteConfirmation(opening, myAsgs);
      const wasAlreadyConfirmed =
        isAckNoteOnly && targets.every((a) => a.confirmationStatus === 'confirmed');

      const cleanedBusyNote = status === 'busy' ? clampString(nextBusyNote, 500) : '';
      const allMyDatesCount = new Set(myAsgs.map((a) => a.workDate)).size;
      const isPartialDateUpdate =
        Boolean(options?.workDates?.length || options?.assignmentIds?.length) &&
        affectedDates.length < allMyDatesCount;
      const scopeSuffix =
        isPartialDateUpdate || allMyDatesCount > 1
          ? ` (${formatDateRunsSummary(affectedDates, true)})`
          : '';

      const targetIdSet = new Set(targets.map((t) => t.id));
      const unreadNotifIdSet = new Set(unreadConfirmationNotifications.map((n) => n.id));
      const prevTargetMap = new Map(targets.map((t) => [t.id, t]));
      const prevUnreadNotifMap = new Map(
        unreadConfirmationNotifications.map((n) => [n.id, n])
      );
      const optimisticUpdatedAt = new Date().toISOString();

      setAssignments((curr) => {
        const nextList = curr.map((a) =>
          targetIdSet.has(a.id)
            ? {
                ...a,
                confirmationStatus: status,
                busyNote: cleanedBusyNote,
                noteConfirmedRevision:
                  status === 'confirmed'
                    ? openingNotesRevision
                    : Number(a.noteConfirmedRevision || 0),
                updatedAt: optimisticUpdatedAt,
              }
            : a
        );
        assignmentsRef.current = nextList;
        return nextList;
      });
      if (unreadNotifIdSet.size > 0) {
        setNotifications((curr) => {
          const nextList = curr.map((n) =>
            unreadNotifIdSet.has(n.id)
              ? { ...n, isRead: true, updatedAt: optimisticUpdatedAt }
              : n
          );
          notificationsRef.current = nextList;
          return nextList;
        });
      }

      try {
        const ops: Array<(batch: WriteBatch) => void> = [];
        for (const a of targets) {
          ops.push((batch) =>
            batch.update(doc(db, 'assignments', a.id), {
              confirmationStatus: status,
              busyNote: cleanedBusyNote,
              noteConfirmedRevision:
                status === 'confirmed'
                  ? openingNotesRevision
                  : Number(a.noteConfirmedRevision || 0),
              updatedAt: serverTimestamp(),
            })
          );
        }

        for (const n of unreadConfirmationNotifications) {
          ops.push((batch) =>
            batch.update(doc(db, 'notifications', n.id), {
              isRead: true,
              updatedAt: serverTimestamp(),
            })
          );
        }

        const managers = staffProfilesRaw.filter(
          (u) =>
            u.isActive &&
            u.id !== currentUser.id &&
            (u.id === opening.createdBy || isChainOperatorRole(u.role))
        );
        const statusLabel =
          status === 'confirmed'
            ? wasAlreadyConfirmed
              ? `Đã xác nhận nắm lưu ý mới${scopeSuffix}`
              : hadPendingNoteUpdate
              ? `Đã xác nhận tham gia & lưu ý mới${scopeSuffix}`
              : `Đã xác nhận tham gia${scopeSuffix}`
            : `Báo bận${scopeSuffix}${cleanedBusyNote ? `: ${cleanedBusyNote}` : ''}`;

        for (const m of managers) {
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: m.id,
              recipientUid: m.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId,
              type: 'staff_response',
              title: clampString(`${currentUser.internalName} phản hồi lịch`, 200),
              message: clampString(`${currentUser.internalName} → ${statusLabel} tại ${opening.locationName}.`, 1000),
              requiresConfirmation: false,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }

        await commitInChunks(ops);
        dispatchPush(
          managers.map((m) => m.id),
          `${currentUser.internalName} phản hồi lịch`,
          `${currentUser.internalName} → ${statusLabel} tại ${opening.locationName}.`,
          openingId
        );

        const prevStatusSummary = Array.from(
          new Set(targets.map((a) => confirmationLabel(a.confirmationStatus)))
        ).join(', ');
        const nextStatusSummary = wasAlreadyConfirmed
          ? 'Đã xác nhận (nắm lưu ý mới)'
          : confirmationLabel(status);
        const prevBusyNote = Array.from(
          new Set(targets.map((a) => a.busyNote).filter(Boolean))
        ).join('; ');
        const respondChanges = [
          createAuditChange(
            'confirmationStatus',
            `Trạng thái ca${scopeSuffix}`,
            prevStatusSummary,
            nextStatusSummary
          ),
          status === 'busy' || prevBusyNote
            ? createAuditChange('busyNote', 'Lý do báo bận', prevBusyNote, cleanedBusyNote)
            : null,
          status === 'confirmed' && (isAckNoteOnly || hadPendingNoteUpdate)
            ? createAuditChange(
                'noteConfirmedRevision',
                'Lưu ý địa điểm',
                'Chưa xác nhận lưu ý mới',
                `Đã xác nhận nắm lưu ý (lần ${openingNotesRevision})`
              )
            : null,
        ].filter((c): c is AuditLogChangeItem => Boolean(c));

        void recordAuditLog({
          module: 'opening',
          actionType: 'assignment_respond',
          targetType: 'assignment',
          targetId: targets[0]?.id || openingId,
          openingId,
          targetLabel: `${opening.customerName} · ${opening.locationName}`,
          changes: respondChanges,
          summary: `${currentUser.internalName} → ${statusLabel} tại ${opening.locationName}`,
        });

        pushToast({
          title:
            status === 'confirmed'
              ? wasAlreadyConfirmed
                ? 'Đã xác nhận nắm lưu ý mới'
                : 'Đã xác nhận tham gia'
              : 'Đã gửi báo bận',
          message: wasAlreadyConfirmed
            ? 'Xác nhận đã nắm ghi chú mới của bạn đã được gửi cho Quản lý.'
            : isPartialDateUpdate
            ? `Đã cập nhật riêng cho ngày ${formatDateRunsSummary(affectedDates, true)}.`
            : 'Trạng thái của bạn đã được cập nhật cho Quản lý.',
          tone: status === 'confirmed' ? 'success' : 'warning',
        });
      } catch (err) {
        setAssignments((curr) => {
          const rolledBack = curr.map((a) => prevTargetMap.get(a.id) || a);
          assignmentsRef.current = rolledBack;
          return rolledBack;
        });
        if (prevUnreadNotifMap.size > 0) {
          setNotifications((curr) => {
            const rolledBack = curr.map((n) => prevUnreadNotifMap.get(n.id) || n);
            notificationsRef.current = rolledBack;
            return rolledBack;
          });
        }
        handleFirestoreError(err, OperationType.UPDATE, `assignments/respond/${openingId}`);
      } finally {
        respondInFlightKeysRef.current.delete(respondKey);
      }
    },
    [
      firebaseUser,
      currentUser,
      openings,
      staffProfilesRaw,
      dispatchPush,
      recordAuditLog,
      pushToast,
    ]
  );

  const requestConfirmationReminder = useCallback(
    async (openingId: string) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!sessionCapabilities.canScheduleOpenings) {
        throw new Error('Tài khoản Quản lý của bạn chưa được cấp quyền tạo hoặc xếp lịch khai trương.');
      }
      assertValidId(openingId, 'ID sự kiện');
      const opening = openings.find((o) => o.id === openingId);
      if (!opening) throw new Error('Không tìm thấy lịch khai trương.');

      const openingAsgs = assignments.filter((a) => a.openingId === openingId);
      const asgsByUser = new Map<string, Assignment[]>();
      for (const a of openingAsgs) {
        const list = asgsByUser.get(a.userId) || [];
        list.push(a);
        asgsByUser.set(a.userId, list);
      }
      const reminderTargets: Array<{ uid: string; shiftPending: boolean; notePending: boolean }> = [];
      for (const [uid, userAsgs] of asgsByUser.entries()) {
        const shiftPending = userAsgs.some((a) => a.confirmationStatus === 'pending');
        const notePending = isUserPendingOpeningNoteConfirmation(opening, userAsgs);
        if (shiftPending || notePending) {
          reminderTargets.push({ uid, shiftPending, notePending });
        }
      }
      const staffLookup = new Map(staffProfilesRaw.map((u) => [u.id, u]));
      const noteSnippet = formatOpeningNotesNotificationSnippet(opening.notes, 240);

      try {
        if (reminderTargets.length > 0) {
          const pushBatchTargets: Array<{ uid: string; title: string; message: string }> = [];
          const ops: Array<(batch: WriteBatch) => void> = reminderTargets.map((target) => {
            const staff = staffLookup.get(target.uid);
            const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
            const isNoteOnlyReminder = !target.shiftPending && target.notePending;
            const title = clampString(
              isNoteOnlyReminder
                ? `Nhắc xác nhận lưu ý mới: ${opening.customerName}`
                : `Yêu cầu xác nhận lịch: ${opening.customerName}`,
              200
            );
            const message = clampString(
              isNoteOnlyReminder
                ? noteSnippet
                  ? `${currentUser.internalName} nhắc bạn xem & xác nhận lưu ý mới tại ${opening.locationName}: "${noteSnippet}".`
                  : `${currentUser.internalName} nhắc bạn xác nhận đã nắm cập nhật ghi chú mới tại ${opening.locationName}.`
                : target.notePending && noteSnippet
                ? `${currentUser.internalName} nhắc bạn xác nhận tham gia tại ${opening.locationName}. Lưu ý: "${noteSnippet}".`
                : `${currentUser.internalName} nhắc bạn xác nhận tham gia tại ${opening.locationName}.`,
              1000
            );
            pushBatchTargets.push({ uid: target.uid, title, message });
            return (batch) =>
              batch.set(doc(db, 'notifications', notifId), {
                id: notifId,
                recipientUserId: target.uid,
                recipientUid: staff?.linkedUid || '',
                actorUserId: currentUser.id,
                actorUid: firebaseUser.uid,
                openingId,
                type: 'confirmation_requested',
                title,
                message,
                requiresConfirmation: true,
                isRead: false,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
          });
          await commitInChunks(ops);
          for (const p of pushBatchTargets) {
            dispatchPush([p.uid], p.title, p.message, openingId, true);
          }
          const targetNames = reminderTargets
            .map((t) => staffLookup.get(t.uid)?.internalName || t.uid)
            .join(', ');
          void recordAuditLog({
            module: 'opening',
            actionType: 'opening_remind',
            targetType: 'opening',
            targetId: openingId,
            openingId,
            targetLabel: `${opening.customerName} · ${opening.locationName}`,
            changes: [
              createAuditChange('recipients', 'Nhân sự được nhắc', '', targetNames)!,
            ],
            summary: `Gửi nhắc xác nhận lịch ${opening.locationName} tới ${reminderTargets.length} nhân sự (${targetNames})`,
          });
        }
        pushToast({
          title: 'Đã gửi nhắc xác nhận',
          message:
            reminderTargets.length > 0
              ? `Đã gửi thông báo đến ${reminderTargets.length} nhân sự chưa phản hồi.`
              : 'Tất cả nhân sự đã phản hồi.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'notifications/reminder');
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canScheduleOpenings,
      openings,
      assignments,
      staffProfilesRaw,
      dispatchPush,
      recordAuditLog,
      pushToast,
    ]
  );

  const sendUpcoming24hReminders = useCallback(async (): Promise<SendUpcoming24hRemindersResult> => {
    if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
    if (!sessionCapabilities.canScheduleOpenings) {
      throw new Error('Tài khoản Quản lý của bạn chưa được cấp quyền tạo hoặc xếp lịch khai trương.');
    }

    const activeUsers: UserProfile[] = staffProfilesRaw.map((u) => ({
      id: u.id,
      internalName: u.internalName,
      username: u.username,
      role: u.role,
      canScheduleOpenings: u.canScheduleOpenings,
      phone: '',
      department: u.department,
      isActive: u.isActive,
      createdAt: u.createdAt,
      linkedUid: u.linkedUid,
    }));

    const summary = collectUpcoming24hPendingReminders({
      openings,
      assignments,
      users: activeUsers,
      now: new Date(),
    });

    if (summary.totalNotifications === 0) {
      pushToast({
        title: 'Không có lịch chờ xác nhận trong 24 giờ tới',
        message: 'Tất cả nhân sự có ca sắp diễn ra trong 24 giờ tới đã phản hồi.',
        tone: 'info',
      });
      return {
        notifiedUsersCount: 0,
        openingCount: 0,
        notificationsCreatedCount: 0,
        pushSentCount: 0,
        pushFailedCount: 0,
      };
    }

    const ops: Array<(batch: WriteBatch) => void> = [];
    for (const group of summary.openingGroups) {
      for (const recipient of group.recipients) {
        const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
        const title = clampString(`Nhắc xác nhận (24h): ${group.opening.customerName}`, 200);
        const message = clampString(
          `${currentUser.internalName} nhắc bạn xác nhận lịch tại ${group.opening.locationName}: ${recipient.summaryText}.`,
          1000
        );
        ops.push((batch) =>
          batch.set(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientUserId: recipient.user.id,
            recipientUid: recipient.user.linkedUid || '',
            actorUserId: currentUser.id,
            actorUid: firebaseUser.uid,
            openingId: group.opening.id,
            type: 'confirmation_requested',
            title,
            message,
            requiresConfirmation: true,
            isRead: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
    }

    try {
      await commitInChunks(ops);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'notifications/upcoming24h');
    }

    let pushSentCount = 0;
    let pushFailedCount = 0;

    await Promise.all(
      summary.openingGroups.map(async (group) => {
        const recipientIds = group.recipients.map((r) => r.user.id);
        const allShifts = group.recipients.flatMap((r) => r.shifts);
        const openingShiftsBrief = formatUpcomingShiftsBrief(allShifts);
        const title = clampString(`Nhắc xác nhận (24h): ${group.opening.customerName}`, 200);
        const body = clampString(
          `${currentUser.internalName} nhắc bạn xác nhận ca khai trương sắp tới tại ${group.opening.locationName}${openingShiftsBrief ? ` (${openingShiftsBrief})` : ''}.`,
          1000
        );

        try {
          const resp = await apiFetch<{ ok?: boolean; sentCount?: number }>('/api/push/dispatch', {
            method: 'POST',
            body: JSON.stringify({
              recipientStaffIds: recipientIds,
              senderDeviceId: getOrCreatePushDeviceId(),
              title,
              body,
              openingId: group.opening.id,
              requiresConfirmation: true,
            }),
          });
          pushSentCount += typeof resp?.sentCount === 'number' ? resp.sentCount : 0;
        } catch {
          pushFailedCount++;
        }
      })
    );

    const result: SendUpcoming24hRemindersResult = {
      notifiedUsersCount: summary.totalRecipients,
      openingCount: summary.totalOpenings,
      notificationsCreatedCount: summary.totalNotifications,
      pushSentCount,
      pushFailedCount,
    };

    for (const group of summary.openingGroups) {
      const targetNames = group.recipients.map((r) => r.user.internalName).join(', ');
      void recordAuditLog({
        module: 'opening',
        actionType: 'opening_remind',
        targetType: 'opening',
        targetId: group.opening.id,
        openingId: group.opening.id,
        targetLabel: `${group.opening.customerName} · ${group.opening.locationName}`,
        changes: [
          createAuditChange('recipients24h', 'Nhân sự nhắc lịch 24h', '', targetNames)!,
        ],
        summary: `Gửi nhắc lịch 24 giờ tới tại ${group.opening.locationName} cho ${group.recipients.length} nhân sự`,
      });
    }

    pushToast({
      title: 'Đã gửi nhắc lịch 24 giờ tới',
      message:
        pushFailedCount > 0 && pushSentCount === 0
          ? `Đã tạo thông báo trong ứng dụng cho ${result.notifiedUsersCount} nhân sự tại ${result.openingCount} điểm khai trương.`
          : `Đã nhắc ${result.notifiedUsersCount} nhân sự tại ${result.openingCount} điểm khai trương (${result.pushSentCount} thiết bị nhận thông báo đẩy).`,
      tone: 'success',
    });

    return result;
  }, [
    firebaseUser,
    currentUser,
    sessionCapabilities.canScheduleOpenings,
    staffProfilesRaw,
    openings,
    assignments,
    apiFetch,
    recordAuditLog,
    pushToast,
  ]);

  const markAllNotificationsRead = useCallback(async () => {
    const unread = notifications.filter((n) => !n.isRead);
    if (unread.length === 0) return;
    try {
      await commitInChunks(
        unread.map((n) => (batch) =>
          batch.update(doc(db, 'notifications', n.id), {
            isRead: true,
            updatedAt: serverTimestamp(),
          })
        )
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notifications/read-all');
    }
  }, [notifications]);

  const markNotificationRead = useCallback(async (id: string) => {
    assertValidId(id, 'ID thông báo');
    const existing = notificationsRef.current.find((n) => n.id === id);
    if (existing?.isRead) return;
    try {
      await updateDoc(doc(db, 'notifications', id), {
        isRead: true,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
    }
  }, []);

  const saveDayOffs = useCallback(
    async (payload: StaffDayOffPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');

      const targetUserId = sanitizeId(payload.userId || currentUser.id, 'usr');
      if (!sessionCapabilities.canManageSchedule && targetUserId !== currentUser.id) {
        throw new Error('Bạn chỉ có thể báo lịch off cho chính mình.');
      }

      const startDate = validateDateYMD(payload.startDate, 'Từ ngày');
      const endDate = validateDateYMD(payload.endDate, 'Đến ngày');
      if (startDate > endDate) {
        throw new Error('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.');
      }
      const dates = enumerateDates(startDate, endDate);
      if (dates.length === 0 || dates.length > 60) {
        throw new Error('Khoảng ngày báo lịch off không hợp lệ (tối đa 60 ngày/lần).');
      }

      const rawSessions = Array.from(
        new Set((payload.sessions || []).filter((s): s is WorkSession => VALID_SESSIONS.includes(s)))
      );
      if (rawSessions.length === 0) {
        throw new Error('Vui lòng chọn ít nhất 1 buổi nghỉ (Sáng, Chiều, Tối hoặc Cả ngày).');
      }
      const normalizedSessions: WorkSession[] = rawSessions.includes('full_day')
        ? ['full_day']
        : rawSessions;

      const reason = clampString(payload.reason, 300);
      const rawLeaveTypeId = payload.leaveTypeId ? clampString(payload.leaveTypeId, 128) : '';
      const matchedLeaveType = rawLeaveTypeId
        ? leaveTypes.find((lt) => lt.id === rawLeaveTypeId)
        : undefined;
      const leaveTypeId = matchedLeaveType
        ? matchedLeaveType.id
        : rawLeaveTypeId
        ? sanitizeId(rawLeaveTypeId, 'lvt')
        : '';
      const leaveTypeName = matchedLeaveType
        ? clampString(matchedLeaveType.name, 120)
        : clampString(payload.leaveTypeName || '', 120);
      const teamUids = resolveDayOffTeamUids({
        staffProfiles: staffProfilesRaw,
        targetUserId,
        actorUid: firebaseUser.uid,
      });

      const plan = planDayOffUpsert({
        existingDayOffs: dayOffs,
        userId: targetUserId,
        dates,
        sessions: normalizedSessions,
        reason,
        generateId: () => `off_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`,
      });

      type BatchAction =
        | { kind: 'delete'; id: string }
        | { kind: 'upsert'; op: (typeof plan.operations)[number] };
      const actions: BatchAction[] = [
        ...plan.deleteIds.map((id) => ({ kind: 'delete' as const, id })),
        ...plan.operations.map((op) => ({ kind: 'upsert' as const, op })),
      ];

      try {
        const ops: Array<(batch: WriteBatch) => void> = actions.map((action) => {
          if (action.kind === 'delete') {
            return (batch) => batch.delete(doc(db, 'staffDayOffs', action.id));
          }
          const op = action.op;
          const ref = doc(db, 'staffDayOffs', op.id);
          if (op.mode === 'update') {
            return (batch) =>
              batch.update(ref, {
                workDate: op.workDate,
                session: op.session,
                leaveTypeId,
                leaveTypeName,
                reason: op.reason,
                ...(sessionCapabilities.canManageSchedule ? { teamUids } : {}),
                updatedAt: serverTimestamp(),
              });
          }
          return (batch) =>
            batch.set(ref, {
              id: op.id,
              userId: targetUserId,
              workDate: op.workDate,
              session: op.session,
              ...(leaveTypeId ? { leaveTypeId } : {}),
              ...(leaveTypeName ? { leaveTypeName } : {}),
              reason: op.reason,
              createdByUserId: currentUser.id,
              createdByUid: firebaseUser.uid,
              teamUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
        });

        await commitInChunks(ops);

        const staffName =
          staffProfilesRaw.find((u) => u.id === targetUserId)?.internalName || currentUser.internalName;
        const mergeSuffix =
          plan.mergedDates.length > 0
            ? ` (Đã tự gộp buổi trùng trên ${plan.mergedDates.length} ngày)`
            : '';

        const dayOffChanges = [
          createAuditChange('dates', 'Ngày nghỉ', '', formatDateRunsSummary(dates, true)),
          createAuditChange(
            'sessions',
            'Buổi nghỉ',
            '',
            normalizedSessions.map(sessionLabel).join(', ')
          ),
          leaveTypeName ? createAuditChange('leaveTypeName', 'Loại ngày nghỉ', '', leaveTypeName) : null,
          reason ? createAuditChange('reason', 'Lý do', '', reason) : null,
        ].filter((c): c is AuditLogChangeItem => Boolean(c));

        void recordAuditLog({
          module: 'opening',
          actionType: 'dayoff_save',
          targetType: 'dayoff',
          targetId: targetUserId,
          targetLabel: staffName,
          changes: dayOffChanges,
          summary:
            targetUserId === currentUser.id
              ? `Đăng ký ${dates.length} ngày nghỉ (${formatDateRunsSummary(dates, true)})${leaveTypeName ? ` · ${leaveTypeName}` : ''}`
              : `Nhập lịch off (${dates.length} ngày: ${formatDateRunsSummary(dates, true)}) cho ${staffName}${leaveTypeName ? ` · ${leaveTypeName}` : ''}`,
        });

        pushToast({
          title: 'Đã ghi nhận lịch off',
          message:
            targetUserId === currentUser.id
              ? `Đã lưu ${dates.length} ngày nghỉ của bạn lên hệ thống.${mergeSuffix}`
              : `Đã nhập lịch off (${dates.length} ngày) cho ${staffName}.${mergeSuffix}`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'staffDayOffs/save');
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canManageSchedule,
      dayOffs,
      leaveTypes,
      staffProfilesRaw,
      recordAuditLog,
      pushToast,
    ]
  );

  const updateDayOff = useCallback(
    async (input: StaffDayOffUpdateInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(input.id, 'ID lịch off');
      const existing = dayOffs.find((d) => d.id === input.id);
      if (!existing) throw new Error('Không tìm thấy lịch off cần chỉnh sửa.');
      if (!sessionCapabilities.canManageSchedule && existing.userId !== currentUser.id) {
        throw new Error('Bạn chỉ có thể chỉnh sửa lịch off của chính mình.');
      }

      const workDate = validateDateYMD(input.workDate, 'Ngày nghỉ');
      if (!VALID_SESSIONS.includes(input.session)) {
        throw new Error('Buổi nghỉ không hợp lệ.');
      }
      const reason = clampString(input.reason, 300);
      const rawLeaveTypeId =
        input.leaveTypeId !== undefined ? clampString(input.leaveTypeId, 128) : existing.leaveTypeId || '';
      const matchedLeaveType = rawLeaveTypeId
        ? leaveTypes.find((lt) => lt.id === rawLeaveTypeId)
        : undefined;
      const leaveTypeId = matchedLeaveType
        ? matchedLeaveType.id
        : rawLeaveTypeId
        ? sanitizeId(rawLeaveTypeId, 'lvt')
        : '';
      const leaveTypeName = matchedLeaveType
        ? clampString(matchedLeaveType.name, 120)
        : input.leaveTypeId !== undefined
        ? clampString(input.leaveTypeName || '', 120)
        : existing.leaveTypeName || '';

      const plan = planDayOffSingleUpdate({
        existingDayOffs: dayOffs,
        targetId: input.id,
        nextWorkDate: workDate,
        nextSession: input.session,
        nextReason: reason,
      });

      const teamUids = resolveDayOffTeamUids({
        staffProfiles: staffProfilesRaw,
        targetUserId: existing.userId,
        actorUid: firebaseUser.uid,
      });

      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) =>
            batch.update(doc(db, 'staffDayOffs', plan.targetId), {
              workDate: plan.workDate,
              session: plan.session,
              leaveTypeId,
              leaveTypeName,
              reason: plan.reason,
              ...(sessionCapabilities.canManageSchedule ? { teamUids } : {}),
              updatedAt: serverTimestamp(),
            }),
          ...plan.deleteIds.map(
            (delId) => (batch: WriteBatch) => batch.delete(doc(db, 'staffDayOffs', delId))
          ),
        ];
        await commitInChunks(ops);
        const staffName =
          staffProfilesRaw.find((u) => u.id === existing.userId)?.internalName || currentUser.internalName;
        const dayOffUpdateChanges = [
          createAuditChange(
            'workDate',
            'Ngày nghỉ',
            formatDisplayDate(existing.workDate),
            formatDisplayDate(plan.workDate)
          ),
          createAuditChange(
            'session',
            'Buổi nghỉ',
            sessionLabel(existing.session),
            sessionLabel(plan.session)
          ),
          createAuditChange('leaveTypeName', 'Loại ngày nghỉ', existing.leaveTypeName || '', leaveTypeName),
          createAuditChange('reason', 'Lý do', existing.reason, plan.reason),
        ].filter((c): c is AuditLogChangeItem => Boolean(c));

        void recordAuditLog({
          module: 'opening',
          actionType: 'dayoff_update',
          targetType: 'dayoff',
          targetId: existing.userId,
          targetLabel: staffName,
          changes: dayOffUpdateChanges,
          summary: `Cập nhật lịch off của ${staffName} (${formatDisplayDate(plan.workDate)} · ${sessionLabel(plan.session)})`,
        });

        pushToast({
          title: 'Đã cập nhật lịch off',
          message:
            plan.deleteIds.length > 0
              ? 'Đã cập nhật lịch off và tự gộp ca trùng trong cùng ngày.'
              : 'Thay đổi lịch off đã được lưu lên hệ thống.',
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `staffDayOffs/${input.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      dayOffs,
      leaveTypes,
      sessionCapabilities.canManageSchedule,
      staffProfilesRaw,
      recordAuditLog,
      pushToast,
    ]
  );

  const deleteDayOff = useCallback(
    async (dayOffId: string) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(dayOffId, 'ID lịch off');
      const existing = dayOffs.find((d) => d.id === dayOffId);
      if (existing && !sessionCapabilities.canManageSchedule && existing.userId !== currentUser.id) {
        throw new Error('Bạn chỉ có thể xóa lịch off của chính mình.');
      }
      try {
        await deleteDoc(doc(db, 'staffDayOffs', dayOffId));
        const staffName = existing
          ? staffProfilesRaw.find((u) => u.id === existing.userId)?.internalName || existing.userId
          : dayOffId;
        void recordAuditLog({
          module: 'opening',
          actionType: 'dayoff_delete',
          targetType: 'dayoff',
          targetId: existing?.userId || dayOffId,
          targetLabel: staffName,
          changes: existing
            ? [
                createAuditChange(
                  'dayOff',
                  'Lịch off',
                  `${formatDisplayDate(existing.workDate)} · ${sessionLabel(existing.session)}`,
                  'Đã xóa'
                )!,
              ]
            : undefined,
          summary: existing
            ? `Xóa lịch off của ${staffName} (${formatDisplayDate(existing.workDate)} · ${sessionLabel(existing.session)})`
            : `Xóa lịch off ${dayOffId}`,
        });
        pushToast({
          title: 'Đã xóa lịch off',
          message: 'Ngày nghỉ đã được gỡ khỏi lịch trình.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `staffDayOffs/${dayOffId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      dayOffs,
      sessionCapabilities.canManageSchedule,
      staffProfilesRaw,
      recordAuditLog,
      pushToast,
    ]
  );

  const createUser = useCallback(
    async (data: {
      staffCode?: string;
      internalName: string;
      username: string;
      role: UserRole;
      canScheduleOpenings?: boolean;
      canGoOpening?: boolean;
      canViewCatalogs?: boolean;
      allowedWorkspaces?: AppModuleId[];
      defaultWorkspace?: AppModuleId;
      assignedStoreIds?: string[];
      assignedKioskIds?: string[];
      directManagerId?: string;
      phone: string;
      storeId?: string;
      department: string;
      jobTitleId?: string;
      jobTitleName?: string;
      linkedEmail?: string;
    }) => {
      if (!firebaseUser) throw new Error('Bạn chưa đăng nhập.');
      const actorRole = normalizeUserRole(sessionCapabilities.role);
      const isFullAdmin = isFullAdminRole(actorRole);
      const isOwnerActor = actorRole === 'owner';
      const isChainMgrActor = actorRole === 'chain_manager';
      const creatableRoles = getCreatableRolesForActor(actorRole);
      const canCreate = isFullAdmin || Boolean(sessionCapabilities.canCreateStaff);
      if (!canCreate || creatableRoles.length === 0) {
        throw new Error('Tài khoản của bạn không có quyền khởi tạo hồ sơ nhân sự.');
      }

      const internalName = clampString(data.internalName, 120);
      const username = validateUsername(data.username);
      if (!internalName) throw new Error('Tên nhân sự là bắt buộc.');

      if (staffProfilesRaw.some((u) => u.username.toLowerCase() === username)) {
        throw new Error('Tên đăng nhập này đã tồn tại.');
      }

      const normalizedInputRole = normalizeUserRole(data.role);
      if (!VALID_ROLES.includes(normalizedInputRole)) throw new Error('Vai trò không hợp lệ.');
      if (!creatableRoles.includes(normalizedInputRole)) {
        throw new Error('Bạn chỉ được khởi tạo tài khoản có cấp bậc thấp hơn vai trò của mình.');
      }
      const requestedRole = normalizedInputRole;

      let staffCode = data.staffCode !== undefined ? normalizeStaffCodeInput(data.staffCode) : '';
      let generatedNextSeq: number | null = null;
      let existingConfigDocExists = false;
      let effectiveCodeConfig = staffCodeConfig;

      if (staffCode) {
        if (isDuplicateStaffCode(staffCode, staffProfilesRaw)) {
          throw new Error(`Mã nhân viên "${staffCode}" đã tồn tại trên hệ thống.`);
        }
      } else {
        const cfgSnap = await getDoc(doc(db, 'appConfig', 'staffCode')).catch(() => null);
        existingConfigDocExists = Boolean(cfgSnap?.exists());
        effectiveCodeConfig = cfgSnap?.exists() ? mapStaffCodeConfigDoc(cfgSnap) : staffCodeConfig;
        if (effectiveCodeConfig.enabled) {
          const next = computeNextAvailableStaffCode(effectiveCodeConfig, staffProfilesRaw);
          staffCode = next.code;
          generatedNextSeq = next.nextSequence;
        }
      }

      const actorAllowedStores = resolveEffectiveUserStoreIds({
        assignedStoreIds: sessionCapabilities.assignedStoreIds,
        storeId: currentUser?.storeId,
      });
      let assignedStoreIds: string[] = [];
      let storeId = '';

      if (canSelectMultipleStoresRole(requestedRole)) {
        const candidateStoreIds = resolveEffectiveUserStoreIds({
          assignedStoreIds: data.assignedStoreIds,
          storeId: data.storeId,
        });
        if (!isFullAdmin && !isOwnerActor) {
          if (actorAllowedStores.length > 0 && candidateStoreIds.some((sid) => !actorAllowedStores.includes(sid))) {
            throw new Error('Bạn chỉ được gán nhân sự vào các đơn vị thuộc quyền quản lý của mình.');
          }
          if (
            (requestedRole === 'store_manager' || requestedRole === 'shop_manager') &&
            actorAllowedStores.length > 0 &&
            candidateStoreIds.length === 0
          ) {
            assignedStoreIds = [actorAllowedStores[0]];
          } else {
            assignedStoreIds =
              candidateStoreIds.length > 0
                ? candidateStoreIds
                : actorAllowedStores.length > 0
                ? [actorAllowedStores[0]]
                : [];
          }
        } else {
          assignedStoreIds = candidateStoreIds;
        }
        storeId = assignedStoreIds[0] || clampString(data.storeId || '', 128);
      } else {
        assignedStoreIds = [];
        storeId = '';
      }

      const matchedStore = storeId ? stores.find((s) => s.id === storeId) : undefined;
      const department = matchedStore
        ? clampString(matchedStore.name, 120)
        : clampString(data.department || (!isFullAdmin && !isOwnerActor ? currentUser?.department || '' : ''), 120);
      const rawJobTitleId = data.jobTitleId ? clampString(data.jobTitleId, 128) : '';
      const matchedJobTitle = rawJobTitleId
        ? jobTitles.find((jt) => jt.id === rawJobTitleId)
        : undefined;
      const jobTitleId = matchedJobTitle ? matchedJobTitle.id : rawJobTitleId;
      const jobTitleName = matchedJobTitle
        ? clampString(matchedJobTitle.name, 120)
        : clampString(data.jobTitleName || '', 120);

      let directManagerId = '';
      let directManagerUid = '';
      if (data.directManagerId) {
        if (!isFullAdmin && !isOwnerActor && !isChainMgrActor) {
          throw new Error('Chỉ Quản trị viên, Chủ đầu tư hoặc Quản lý chuỗi mới được gán Quản lý trực tiếp.');
        }
        const cleanMgrId = assertValidId(data.directManagerId, 'Quản lý trực tiếp');
        const mgrProfile = staffProfilesRaw.find((u) => u.id === cleanMgrId);
        if (!mgrProfile || !mgrProfile.isActive) {
          throw new Error('Quản lý trực tiếp được chọn không tồn tại hoặc đã bị khóa.');
        }
        if (getRoleHierarchyRank(mgrProfile.role) <= getRoleHierarchyRank(requestedRole)) {
          throw new Error('Quản lý trực tiếp phải có cấp bậc cao hơn nhân sự được gán.');
        }
        directManagerId = mgrProfile.id;
        directManagerUid = mgrProfile.linkedUid || '';
      }

      const phone = isFullAdmin ? clampString(data.phone, 40) : '';
      const linkedEmail = isFullAdmin ? clampString(data.linkedEmail || '', 200).toLowerCase() : '';
      const canScheduleOpenings = canEditSchedulePermissionRole(actorRole)
        ? resolveCanScheduleOpenings(requestedRole, data.canScheduleOpenings)
        : false;
      const canGoOpening = canEditGoOpeningRole(actorRole)
        ? resolveCanGoOpening(data.canGoOpening)
        : true;
      const canViewCatalogs = canEditCatalogViewPermissionRole(actorRole)
        ? resolveCanViewCatalogs(requestedRole, data.canViewCatalogs)
        : canManageCatalogRole(requestedRole);

      const canCustomizeWorkspaces = canActorEditWorkspacesForRole(actorRole, requestedRole);
      const allowedWorkspaces: AppModuleId[] = canCustomizeWorkspaces
        ? data.allowedWorkspaces !== undefined
          ? sanitizeAllowedWorkspaces(data.allowedWorkspaces)
          : isFullAdmin || isOwnerActor
          ? resolveAllowedWorkspaces(undefined)
          : requestedRole === 'store_manager' || requestedRole === 'shop_manager'
          ? ['opening', 'takeaway']
          : ['opening', 'takeaway']
        : requestedRole === 'shop_manager' || requestedRole === 'staff'
        ? ['opening', 'takeaway']
        : ['opening'];
      const defaultWorkspace: AppModuleId = canCustomizeWorkspaces
        ? resolveDefaultWorkspace(data.defaultWorkspace, allowedWorkspaces)
        : requestedRole === 'shop_manager'
        ? 'takeaway'
        : allowedWorkspaces.includes('opening')
        ? 'opening'
        : resolveDefaultWorkspace(undefined, allowedWorkspaces);
      const assignedKioskIds =
        requestedRole === 'chain_manager' || requestedRole === 'store_manager'
          ? resolveEffectiveAssignedKioskIds({
              assignedStoreIds,
              assignedKioskIds: data.assignedKioskIds,
              kiosks: takeawayKiosks,
            })
          : [];

      const id = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`;
      const teamUids = boundTeamUids([...activeTeamUids, firebaseUser.uid]);

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'staffProfiles', id), {
          id,
          ...(staffCode ? { staffCode } : {}),
          internalName,
          username,
          role: requestedRole,
          canScheduleOpenings,
          canGoOpening,
          canViewCatalogs,
          allowedWorkspaces,
          defaultWorkspace,
          assignedStoreIds,
          assignedKioskIds,
          storeId,
          department,
          ...(jobTitleId ? { jobTitleId } : {}),
          ...(jobTitleName ? { jobTitleName } : {}),
          ...(directManagerId ? { directManagerId, directManagerUid } : {}),
          isActive: true,
          linkedUid: '',
          createdByUid: firebaseUser.uid,
          teamUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'staffPrivate', id), {
          staffId: id,
          phone,
          email: linkedEmail,
          linkedUid: '',
          updatedAt: serverTimestamp(),
        });

        if (generatedNextSeq !== null && generatedNextSeq > effectiveCodeConfig.nextSequence) {
          const safeNextSeq = isFullAdmin
            ? generatedNextSeq
            : Math.min(effectiveCodeConfig.nextSequence + 50, generatedNextSeq);
          if (existingConfigDocExists) {
            batch.update(doc(db, 'appConfig', 'staffCode'), {
              nextSequence: safeNextSeq,
              updatedAt: serverTimestamp(),
              updatedByUid: firebaseUser.uid,
            });
          } else {
            batch.set(doc(db, 'appConfig', 'staffCode'), {
              id: 'staffCode',
              enabled: effectiveCodeConfig.enabled,
              prefix: effectiveCodeConfig.prefix,
              separator: effectiveCodeConfig.separator,
              padLength: effectiveCodeConfig.padLength,
              nextSequence: safeNextSeq,
              updatedAt: serverTimestamp(),
              updatedByUid: firebaseUser.uid,
            });
          }
        }

        if (isFullAdmin && linkedEmail && linkedEmail.includes('@')) {
          const inviteId = `inv_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          batch.set(doc(db, 'emailInvites', inviteId), {
            id: inviteId,
            email: linkedEmail,
            staffId: id,
            role: requestedRole,
            canScheduleOpenings,
            canViewCatalogs,
            allowedWorkspaces,
            defaultWorkspace,
            assignedStoreIds,
            assignedKioskIds,
            createdBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        }

        await batch.commit();
        const createUserChanges = [
          staffCode ? createAuditChange('staffCode', 'Mã nhân viên', '', staffCode) : null,
          createAuditChange(
            'role',
            'Vai trò',
            '',
            computeUserChanges(
              {
                id,
                internalName,
                username,
                role: 'staff',
                phone: '',
                department: '',
                isActive: true,
                createdAt: '',
              },
              { role: requestedRole },
              storeNameMap,
              kioskNameMap
            )[0]?.after || requestedRole
          ),
          jobTitleName ? createAuditChange('jobTitleName', 'Chức danh', '', jobTitleName) : null,
          assignedStoreIds.length > 0
            ? createAuditChange(
                'assignedStoreIds',
                'Cửa hàng phụ trách',
                '',
                assignedStoreIds.map((sid) => storeNameMap.get(sid) || sid).join(', ')
              )
            : null,
          createAuditChange(
            'allowedWorkspaces',
            'Phân hệ truy cập',
            '',
            allowedWorkspaces.map((w) => (w === 'takeaway' ? 'Công việc' : 'Khai Trương')).join(', ')
          ),
        ].filter((c): c is AuditLogChangeItem => Boolean(c));

        void recordAuditLog({
          module: 'config',
          actionType: 'user_create',
          targetType: 'user',
          targetId: id,
          storeId: storeId || undefined,
          targetLabel: `${staffCode ? `${staffCode} · ` : ''}${internalName} (${username})`,
          changes: createUserChanges,
          summary: `Khởi tạo hồ sơ ${staffCode ? `[${staffCode}] ` : ''}${internalName} (${username}) · phân hệ [${allowedWorkspaces.join(', ') || 'chưa cấp'}]`,
        });
        pushToast({
          title: 'Đã tạo hồ sơ nhân sự',
          message: isFullAdmin
            ? `${staffCode ? `[${staffCode}] ` : ''}Tài khoản ${username} đã sẵn sàng sử dụng.`
            : `Đã tạo hồ sơ ${staffCode ? `[${staffCode}] ` : ''}${username}. Quản lý chuỗi trở lên sẽ duyệt gán tài khoản Google khi nhân sự đăng nhập.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `staffProfiles/${id}`);
      }
    },
    [
      firebaseUser,
      currentUser?.storeId,
      currentUser?.department,
      sessionCapabilities.canCreateStaff,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      staffProfilesRaw,
      staffCodeConfig,
      stores,
      jobTitles,
      takeawayKiosks,
      activeTeamUids,
      storeNameMap,
      kioskNameMap,
      recordAuditLog,
      pushToast,
    ]
  );

  const updateUser = useCallback(
    async (
      id: string,
      data: Partial<{
        staffCode: string;
        internalName: string;
        username: string;
        role: UserRole;
        canScheduleOpenings: boolean;
        canGoOpening: boolean;
        canViewCatalogs: boolean;
        allowedWorkspaces: AppModuleId[];
        defaultWorkspace: AppModuleId;
        assignedStoreIds: string[];
        assignedKioskIds: string[];
        directManagerId: string;
        phone: string;
        storeId: string;
        department: string;
        jobTitleId: string;
        jobTitleName: string;
        isActive: boolean;
        linkedEmail: string;
      }>
    ) => {
      if (!firebaseUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(id, 'ID người dùng');
      const existing = staffProfilesRaw.find((u) => u.id === id);
      if (!existing) throw new Error('Không tìm thấy người dùng.');

      const actorRole = normalizeUserRole(sessionCapabilities.role);
      const isFullAdmin = isFullAdminRole(actorRole);
      const isOwnerActor = actorRole === 'owner';

      // Case 1: Chain Manager -> manages subordinate roles (<= store_manager) in scope,
      // or toggles canGoOpening on other accounts for Khai Truong
      if (!isFullAdmin && !isOwnerActor && actorRole === 'chain_manager') {
        const isSubordinate = canManagerManageStaff({
          actorRole: 'chain_manager',
          actorUid: firebaseUser.uid,
          actorStoreId: currentUser?.storeId,
          actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
          target: existing,
        });
        const hasSubordinateProfileEdit =
          data.staffCode !== undefined ||
          data.internalName !== undefined ||
          data.username !== undefined ||
          data.role !== undefined ||
          data.storeId !== undefined ||
          data.assignedStoreIds !== undefined ||
          data.directManagerId !== undefined ||
          data.allowedWorkspaces !== undefined ||
          data.defaultWorkspace !== undefined ||
          data.canViewCatalogs !== undefined ||
          data.isActive !== undefined ||
          data.department !== undefined;

        if (!isSubordinate) {
          if (data.canGoOpening === undefined || hasSubordinateProfileEdit) {
            throw new Error(
              'Quản lý chuỗi chỉ được sửa thông tin/quyền với cấp dưới (từ Quản lý cửa hàng trở xuống) thuộc phạm vi, hoặc bật/tắt quyền đi khai trương.'
            );
          }
          const nextCanGoOpening = resolveCanGoOpening(data.canGoOpening);
          try {
            await updateDoc(doc(db, 'staffProfiles', id), {
              canGoOpening: nextCanGoOpening,
              updatedAt: serverTimestamp(),
            });
            void recordAuditLog({
              module: 'config',
              actionType: 'user_update',
              targetType: 'user',
              targetId: id,
              storeId: existing.storeId || existing.assignedStoreIds?.[0] || undefined,
              targetLabel: `${existing.internalName} (${existing.username})`,
              changes: computeUserChanges(
                existing,
                { canGoOpening: nextCanGoOpening },
                storeNameMap,
                kioskNameMap
              ),
              summary: `Cập nhật quyền đi khai trương cho ${existing.internalName}: ${nextCanGoOpening ? 'Bật' : 'Tắt'}`,
            });
            pushToast({
              title: 'Đã cập nhật quyền đi khai trương',
              message: `${existing.internalName}: ${nextCanGoOpening ? 'Có thể đi khai trương' : 'Không đi khai trương'}.`,
              tone: 'success',
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `staffProfiles/${id}`);
          }
          return;
        }

        const nextStaffCode =
          data.staffCode !== undefined
            ? normalizeStaffCodeInput(data.staffCode)
            : String(existing.staffCode || '');
        if (nextStaffCode && isDuplicateStaffCode(nextStaffCode, staffProfilesRaw, id)) {
          throw new Error(`Mã nhân viên "${nextStaffCode}" đã tồn tại trên hệ thống.`);
        }
        const internalName =
          data.internalName !== undefined ? clampString(data.internalName, 120) : existing.internalName;
        const username =
          data.username !== undefined ? validateUsername(data.username) : validateUsername(existing.username);
        if (!internalName) throw new Error('Tên nhân sự không được để trống.');
        if (staffProfilesRaw.some((u) => u.id !== id && u.username.toLowerCase() === username)) {
          throw new Error('Tên đăng nhập này đã tồn tại.');
        }

        const requestedRole = data.role !== undefined ? normalizeUserRole(data.role) : existing.role;
        if (!VALID_ROLES.includes(requestedRole) || !canActorManageRoleRank('chain_manager', requestedRole)) {
          throw new Error('Quản lý chuỗi chỉ được gán vai trò từ Quản lý cửa hàng trở xuống.');
        }

        const actorAllowedStores = resolveEffectiveUserStoreIds({
          assignedStoreIds: sessionCapabilities.assignedStoreIds,
          storeId: currentUser?.storeId,
        });
        const existingEffectiveStores = resolveEffectiveUserStoreIds(existing);
        const incomingStoreIds =
          data.assignedStoreIds !== undefined
            ? sanitizeStoreIds(data.assignedStoreIds)
            : data.storeId !== undefined
            ? sanitizeStoreIds(data.storeId ? [data.storeId] : [])
            : undefined;
        if (
          incomingStoreIds !== undefined &&
          actorAllowedStores.length > 0 &&
          incomingStoreIds.some((sid) => !actorAllowedStores.includes(sid))
        ) {
          throw new Error('Bạn chỉ được phân công Cửa hàng thuộc phạm vi quản lý của mình.');
        }
        const nextAssignedStoreIds =
          incomingStoreIds !== undefined
            ? actorAllowedStores.length > 0
              ? mergeScopedStoreAssignments({
                  existingStoreIds: existingEffectiveStores,
                  selectedScopedStoreIds: incomingStoreIds,
                  actorAllowedStoreIds: actorAllowedStores,
                })
              : incomingStoreIds
            : existingEffectiveStores;
        if (
          (requestedRole === 'store_manager' || requestedRole === 'shop_manager') &&
          actorAllowedStores.length > 0 &&
          nextAssignedStoreIds.length === 0
        ) {
          throw new Error('Quản lý cửa hàng / Quán phải phụ trách ít nhất 1 đơn vị.');
        }
        const nextStoreId = nextAssignedStoreIds[0] || '';
        const nextAssignedKioskIds =
          requestedRole === 'store_manager'
            ? resolveEffectiveAssignedKioskIds({
                assignedStoreIds: nextAssignedStoreIds,
                assignedKioskIds: existing.assignedKioskIds,
                kiosks: takeawayKiosks,
              })
            : [];
        const matchedStore = nextStoreId ? stores.find((s) => s.id === nextStoreId) : undefined;
        const nextDepartment = matchedStore
          ? clampString(matchedStore.name, 120)
          : data.department !== undefined
          ? clampString(data.department, 120)
          : existing.department;
        const nextCanGoOpening =
          data.canGoOpening !== undefined
            ? resolveCanGoOpening(data.canGoOpening)
            : resolveCanGoOpening(existing.canGoOpening);
        const nextCanViewCatalogs =
          data.canViewCatalogs !== undefined
            ? resolveCanViewCatalogs(requestedRole, data.canViewCatalogs)
            : resolveCanViewCatalogs(requestedRole, existing.canViewCatalogs);
        const prevAllowedWorkspaces = resolveAllowedWorkspaces(existing.allowedWorkspaces);
        const nextAllowedWorkspaces =
          data.allowedWorkspaces !== undefined &&
          canActorEditWorkspacesForRole('chain_manager', requestedRole)
            ? sanitizeAllowedWorkspaces(data.allowedWorkspaces)
            : prevAllowedWorkspaces;
        const prevDefaultWorkspace = resolveDefaultWorkspace(
          existing.defaultWorkspace,
          prevAllowedWorkspaces
        );
        const nextDefaultWorkspace = resolveDefaultWorkspace(
          data.defaultWorkspace !== undefined &&
          canActorEditWorkspacesForRole('chain_manager', requestedRole)
            ? data.defaultWorkspace
            : existing.defaultWorkspace,
          nextAllowedWorkspaces
        );
        const rawJobTitleId =
          data.jobTitleId !== undefined
            ? clampString(data.jobTitleId, 128)
            : existing.jobTitleId || '';
        const matchedJobTitle = rawJobTitleId
          ? jobTitles.find((jt) => jt.id === rawJobTitleId)
          : undefined;
        const nextJobTitleId = matchedJobTitle ? matchedJobTitle.id : rawJobTitleId;
        const nextJobTitleName = matchedJobTitle
          ? clampString(matchedJobTitle.name, 120)
          : data.jobTitleId !== undefined
          ? clampString(data.jobTitleName || '', 120)
          : existing.jobTitleName || '';
        const nextIsActive = data.isActive !== undefined ? Boolean(data.isActive) : existing.isActive;

        let nextDirectManagerId = String(existing.directManagerId || '');
        let nextDirectManagerUid = String(existing.directManagerUid || '');
        if (data.directManagerId !== undefined) {
          if (data.directManagerId === '') {
            nextDirectManagerId = '';
            nextDirectManagerUid = '';
          } else {
            const cleanMgrId = assertValidId(data.directManagerId, 'Quản lý trực tiếp');
            if (cleanMgrId === id) {
              throw new Error('Không thể gán chính nhân sự này làm Quản lý trực tiếp của bản thân.');
            }
            const mgrProfile = staffProfilesRaw.find((u) => u.id === cleanMgrId);
            if (!mgrProfile || !mgrProfile.isActive) {
              throw new Error('Quản lý trực tiếp được chọn không tồn tại hoặc đã bị khóa.');
            }
            if (getRoleHierarchyRank(mgrProfile.role) <= getRoleHierarchyRank(requestedRole)) {
              throw new Error('Quản lý trực tiếp phải có cấp bậc cao hơn nhân sự được gán.');
            }
            nextDirectManagerId = mgrProfile.id;
            nextDirectManagerUid = mgrProfile.linkedUid || '';
          }
        }

        const storesChanged =
          existingEffectiveStores.slice().sort().join(',') !== nextAssignedStoreIds.slice().sort().join(',');
        const prevKioskIds =
          existing.role === 'store_manager' ? sanitizeKioskIds(existing.assignedKioskIds) : [];
        const kiosksChanged =
          prevKioskIds.slice().sort().join(',') !== nextAssignedKioskIds.slice().sort().join(',');
        const directManagerChanged =
          nextDirectManagerId !== String(existing.directManagerId || '') ||
          nextDirectManagerUid !== String(existing.directManagerUid || '');
        const activeChanged = nextIsActive !== existing.isActive;
        const roleChanged = requestedRole !== existing.role;
        const modulesChanged =
          prevAllowedWorkspaces.join(',') !== nextAllowedWorkspaces.join(',') ||
          prevDefaultWorkspace !== nextDefaultWorkspace;
        const catalogViewChanged =
          nextCanViewCatalogs !== resolveCanViewCatalogs(existing.role, existing.canViewCatalogs);
        const needMemberUpdate = Boolean(
          existing.linkedUid &&
            (activeChanged ||
              roleChanged ||
              storesChanged ||
              kiosksChanged ||
              modulesChanged ||
              catalogViewChanged)
        );

        try {
          const existingMemberSnap = needMemberUpdate
            ? await getDoc(doc(db, 'members', existing.linkedUid)).catch(() => null)
            : null;

          const batch = writeBatch(db);
          batch.update(doc(db, 'staffProfiles', id), {
            ...(data.staffCode !== undefined ? { staffCode: nextStaffCode } : {}),
            internalName,
            username,
            role: requestedRole,
            allowedWorkspaces: nextAllowedWorkspaces,
            defaultWorkspace: nextDefaultWorkspace,
            storeId: nextStoreId,
            assignedStoreIds: nextAssignedStoreIds,
            assignedKioskIds: nextAssignedKioskIds,
            department: nextDepartment,
            ...(data.jobTitleId !== undefined
              ? { jobTitleId: nextJobTitleId, jobTitleName: nextJobTitleName }
              : {}),
            ...(data.directManagerId !== undefined
              ? { directManagerId: nextDirectManagerId, directManagerUid: nextDirectManagerUid }
              : {}),
            canGoOpening: nextCanGoOpening,
            canViewCatalogs: nextCanViewCatalogs,
            isActive: nextIsActive,
            updatedAt: serverTimestamp(),
          });
          if (existing.linkedUid && needMemberUpdate && existingMemberSnap?.exists()) {
            batch.update(doc(db, 'members', existing.linkedUid), {
              ...(roleChanged ? { role: requestedRole } : {}),
              ...(activeChanged ? { isActive: nextIsActive } : {}),
              ...(catalogViewChanged ? { canViewCatalogs: nextCanViewCatalogs } : {}),
              ...(modulesChanged
                ? {
                    allowedWorkspaces: nextAllowedWorkspaces,
                    defaultWorkspace: nextDefaultWorkspace,
                  }
                : {}),
              ...(storesChanged ? { assignedStoreIds: nextAssignedStoreIds } : {}),
              ...(kiosksChanged ? { assignedKioskIds: nextAssignedKioskIds } : {}),
              updatedAt: serverTimestamp(),
            });
          }
          if (storesChanged || directManagerChanged || roleChanged || activeChanged) {
            const updatedTargetProfile = {
              id,
              role: requestedRole,
              storeId: nextStoreId,
              assignedStoreIds: nextAssignedStoreIds,
              assignedKioskIds: nextAssignedKioskIds,
              department: nextDepartment,
              createdByUid: existing.createdByUid,
              directManagerId: nextDirectManagerId,
              directManagerUid: nextDirectManagerUid,
            };
            const nextMgrUids = computeDirectManagerUidsForTarget(updatedTargetProfile);
            for (const s of kioskShifts.filter((x) => x.userId === id)) {
              batch.update(doc(db, 'kioskShifts', s.id), {
                managerUids: nextMgrUids,
                updatedAt: serverTimestamp(),
              });
            }
            for (const a of kioskAttendances.filter((x) => x.userId === id)) {
              batch.update(doc(db, 'kioskAttendances', a.id), {
                managerUids: nextMgrUids,
                updatedAt: serverTimestamp(),
              });
            }
            for (const r of staffPayrollRates.filter((x) => x.userId === id)) {
              batch.update(doc(db, 'staffPayrollRates', r.id), {
                managerUids: computePayrollManagerUidsForTarget(updatedTargetProfile),
                updatedByUid: firebaseUser.uid,
                updatedAt: serverTimestamp(),
              });
            }
            for (const pe of payrollEntries.filter((x) => x.userId === id)) {
              batch.update(doc(db, 'payrollEntries', pe.id), {
                managerUids: computePayrollManagerUidsForTarget(updatedTargetProfile, undefined, pe.storeId),
                updatedAt: serverTimestamp(),
              });
            }
            for (const op of officialPayslips.filter((x) => x.userId === id)) {
              if (
                canActorClosePayrollPeriod({
                  actorRole: sessionCapabilities.role,
                  actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
                  actorStoreId: currentUser?.storeId,
                  storeId: op.storeId,
                })
              ) {
                batch.update(doc(db, 'officialPayslips', op.id), {
                  managerUids: computePayrollManagerUidsForTarget(updatedTargetProfile, undefined, op.storeId),
                  updatedAt: serverTimestamp(),
                });
              }
            }
          }
          await batch.commit();
          if (existing.linkedUid && (storesChanged || kiosksChanged || activeChanged || roleChanged || modulesChanged)) {
            await syncTeamUidsEverywhere().catch(() => {});
          }
          void recordAuditLog({
            module: 'config',
            actionType: activeChanged ? 'user_lock_toggle' : 'user_update',
            targetType: 'user',
            targetId: id,
            storeId: nextStoreId || undefined,
            targetLabel: `${nextStaffCode ? `${nextStaffCode} · ` : ''}${internalName} (${username})`,
            changes: computeUserChanges(
              existing,
              {
                ...(data.staffCode !== undefined ? { staffCode: nextStaffCode } : {}),
                internalName,
                username,
                role: requestedRole,
                allowedWorkspaces: nextAllowedWorkspaces,
                assignedStoreIds: nextAssignedStoreIds,
                assignedKioskIds: nextAssignedKioskIds,
                department: nextDepartment,
                canGoOpening: nextCanGoOpening,
                canViewCatalogs: nextCanViewCatalogs,
                isActive: nextIsActive,
              },
              storeNameMap,
              kioskNameMap
            ),
            summary: activeChanged
              ? `${nextIsActive ? 'Mở khóa' : 'Khóa'} tài khoản nhân sự ${internalName}`
              : `Quản lý chuỗi cập nhật hồ sơ/quyền cho ${internalName}`,
          });
          pushToast({
            title: 'Đã cập nhật hồ sơ nhân sự',
            message: `${internalName} đã được lưu lên đám mây.`,
            tone: 'success',
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `staffProfiles/${id}`);
        }
        return;
      }

      // Case 2: Store Manager or Shop Manager -> basic info + unit-scoped update + Lock/Unlock on strictly lower staff
      if (
        !isFullAdmin &&
        !isOwnerActor &&
        (actorRole === 'store_manager' || actorRole === 'shop_manager')
      ) {
        const allowed = canManagerManageStaff({
          actorRole,
          actorUid: firebaseUser.uid,
          actorDepartment: currentUser?.department,
          actorStoreId: currentUser?.storeId,
          actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
          target: existing,
        });
        if (!allowed) {
          throw new Error('Bạn chỉ có quyền thao tác với nhân sự cấp dưới thuộc đơn vị mình phụ trách.');
        }

        const nextStaffCode =
          data.staffCode !== undefined
            ? normalizeStaffCodeInput(data.staffCode)
            : String(existing.staffCode || '');
        if (nextStaffCode && isDuplicateStaffCode(nextStaffCode, staffProfilesRaw, id)) {
          throw new Error(`Mã nhân viên "${nextStaffCode}" đã tồn tại trên hệ thống.`);
        }
        const internalName =
          data.internalName !== undefined
            ? clampString(data.internalName, 120)
            : existing.internalName;
        const username =
          data.username !== undefined
            ? validateUsername(data.username)
            : validateUsername(existing.username);
        if (!internalName) throw new Error('Tên nhân sự không được để trống.');
        if (staffProfilesRaw.some((u) => u.id !== id && u.username.toLowerCase() === username)) {
          throw new Error('Tên đăng nhập này đã tồn tại.');
        }

        const actorEffectiveStores = resolveEffectiveUserStoreIds({
          assignedStoreIds: sessionCapabilities.assignedStoreIds,
          storeId: currentUser?.storeId,
        });
        const existingEffectiveStores = resolveEffectiveUserStoreIds(existing);
        const incomingStoreIds =
          data.assignedStoreIds !== undefined
            ? sanitizeStoreIds(data.assignedStoreIds)
            : data.storeId !== undefined
            ? sanitizeStoreIds(data.storeId ? [data.storeId] : [])
            : undefined;

        let nextAssignedStoreIds = existingEffectiveStores;
        if (incomingStoreIds !== undefined) {
          if (actorEffectiveStores.length > 0) {
            if (incomingStoreIds.some((sid) => !actorEffectiveStores.includes(sid))) {
              throw new Error('Bạn chỉ được chuyển nhân sự trong các đơn vị mình phụ trách.');
            }
            nextAssignedStoreIds = mergeScopedStoreAssignments({
              existingStoreIds: existingEffectiveStores,
              selectedScopedStoreIds: incomingStoreIds,
              actorAllowedStoreIds: actorEffectiveStores,
            });
          } else {
            nextAssignedStoreIds = incomingStoreIds;
          }
        }
        const nextStoreId = nextAssignedStoreIds[0] || '';
        const matchedStore = nextStoreId ? stores.find((s) => s.id === nextStoreId) : undefined;
        const nextDepartment = matchedStore
          ? clampString(matchedStore.name, 120)
          : data.department !== undefined
          ? clampString(data.department, 120)
          : existing.department;
        const rawJobTitleId =
          data.jobTitleId !== undefined
            ? clampString(data.jobTitleId, 128)
            : existing.jobTitleId || '';
        const matchedJobTitle = rawJobTitleId
          ? jobTitles.find((jt) => jt.id === rawJobTitleId)
          : undefined;
        const nextJobTitleId = matchedJobTitle ? matchedJobTitle.id : rawJobTitleId;
        const nextJobTitleName = matchedJobTitle
          ? clampString(matchedJobTitle.name, 120)
          : data.jobTitleId !== undefined
          ? clampString(data.jobTitleName || '', 120)
          : existing.jobTitleName || '';
        const nextIsActive = data.isActive !== undefined ? Boolean(data.isActive) : existing.isActive;
        const storesChanged =
          existingEffectiveStores.slice().sort().join(',') !== nextAssignedStoreIds.slice().sort().join(',');
        const activeChanged = nextIsActive !== existing.isActive;
        const needMemberUpdate = Boolean(existing.linkedUid && (activeChanged || storesChanged));

        try {
          const existingMemberSnap = needMemberUpdate
            ? await getDoc(doc(db, 'members', existing.linkedUid)).catch(() => null)
            : null;

          const batch = writeBatch(db);
          batch.update(doc(db, 'staffProfiles', id), {
            ...(data.staffCode !== undefined ? { staffCode: nextStaffCode } : {}),
            internalName,
            username,
            storeId: nextStoreId,
            assignedStoreIds: nextAssignedStoreIds,
            department: nextDepartment,
            ...(data.jobTitleId !== undefined
              ? { jobTitleId: nextJobTitleId, jobTitleName: nextJobTitleName }
              : {}),
            isActive: nextIsActive,
            updatedAt: serverTimestamp(),
          });
          if (existing.linkedUid && needMemberUpdate && existingMemberSnap?.exists()) {
            batch.update(doc(db, 'members', existing.linkedUid), {
              ...(activeChanged ? { isActive: nextIsActive } : {}),
              ...(storesChanged ? { assignedStoreIds: nextAssignedStoreIds } : {}),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
          void recordAuditLog({
            module: 'config',
            actionType: activeChanged ? 'user_lock_toggle' : 'user_update',
            targetType: 'user',
            targetId: id,
            storeId: nextStoreId || undefined,
            targetLabel: `${nextStaffCode ? `${nextStaffCode} · ` : ''}${internalName} (${username})`,
            changes: computeUserChanges(
              existing,
              {
                ...(data.staffCode !== undefined ? { staffCode: nextStaffCode } : {}),
                internalName,
                username,
                assignedStoreIds: nextAssignedStoreIds,
                department: nextDepartment,
                isActive: nextIsActive,
              },
              storeNameMap,
              kioskNameMap
            ),
            summary: activeChanged
              ? `${nextIsActive ? 'Mở khóa' : 'Khóa'} tài khoản nhân sự ${internalName}`
              : `Cập nhật thông tin cơ bản cho ${internalName}`,
          });
          pushToast({
            title: 'Đã cập nhật hồ sơ nhân sự',
            message: `${internalName} đã được lưu lên đám mây.`,
            tone: 'success',
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `staffProfiles/${id}`);
        }
        return;
      }

      // Case 3: Admin (full access) or Owner (subordinate roles < owner, without PII/admins access)
      if (!isFullAdmin && !isOwnerActor) {
        throw new Error('Bạn không có quyền chỉnh sửa tài khoản này.');
      }
      if (isOwnerActor && !canActorManageRoleRank('owner', existing.role)) {
        throw new Error('Chủ đầu tư chỉ được chỉnh sửa các vai trò cấp dưới (từ Quản lý chuỗi trở xuống).');
      }

      const existingPriv = isFullAdmin ? staffPrivateMap[id] : undefined;
      const nextStaffCode =
        data.staffCode !== undefined
          ? normalizeStaffCodeInput(data.staffCode)
          : String(existing.staffCode || '');
      if (nextStaffCode && isDuplicateStaffCode(nextStaffCode, staffProfilesRaw, id)) {
        throw new Error(`Mã nhân viên "${nextStaffCode}" đã tồn tại trên hệ thống.`);
      }
      const internalName =
        data.internalName !== undefined ? clampString(data.internalName, 120) : existing.internalName;
      const username =
        data.username !== undefined ? validateUsername(data.username) : validateUsername(existing.username);
      const role = data.role !== undefined ? normalizeUserRole(data.role) : existing.role;
      if (!VALID_ROLES.includes(role)) throw new Error('Vai trò không hợp lệ.');
      if (isOwnerActor && !canActorManageRoleRank('owner', role)) {
        throw new Error('Chủ đầu tư không thể nâng quyền lên Chủ đầu tư hoặc Quản trị viên.');
      }

      const prevCanScheduleOpenings = resolveCanScheduleOpenings(
        existing.role,
        existing.canScheduleOpenings
      );
      const nextCanScheduleOpenings =
        data.canScheduleOpenings !== undefined
          ? resolveCanScheduleOpenings(role, data.canScheduleOpenings)
          : role !== existing.role
          ? resolveCanScheduleOpenings(role)
          : resolveCanScheduleOpenings(role, existing.canScheduleOpenings);
      const nextCanGoOpening =
        data.canGoOpening !== undefined
          ? resolveCanGoOpening(data.canGoOpening)
          : resolveCanGoOpening(existing.canGoOpening);
      const nextCanViewCatalogs =
        data.canViewCatalogs !== undefined
          ? resolveCanViewCatalogs(role, data.canViewCatalogs)
          : role !== existing.role
          ? resolveCanViewCatalogs(role, canManageCatalogRole(role) ? true : existing.canViewCatalogs)
          : resolveCanViewCatalogs(role, existing.canViewCatalogs);
      const prevAllowedWorkspaces = resolveAllowedWorkspaces(existing.allowedWorkspaces);
      const nextAllowedWorkspaces =
        data.allowedWorkspaces !== undefined
          ? sanitizeAllowedWorkspaces(data.allowedWorkspaces)
          : prevAllowedWorkspaces;
      const prevDefaultWorkspace = resolveDefaultWorkspace(
        existing.defaultWorkspace,
        prevAllowedWorkspaces
      );
      const nextDefaultWorkspace = resolveDefaultWorkspace(
        data.defaultWorkspace !== undefined ? data.defaultWorkspace : existing.defaultWorkspace,
        nextAllowedWorkspaces
      );
      const existingEffectiveStores = resolveEffectiveUserStoreIds(existing);
      const rawNextAssignedStoreIds = canSelectMultipleStoresRole(role)
        ? data.assignedStoreIds !== undefined
          ? sanitizeStoreIds(data.assignedStoreIds)
          : data.storeId !== undefined
          ? sanitizeStoreIds([data.storeId, ...existingEffectiveStores])
          : existingEffectiveStores
        : [];
      const nextStoreId = canSelectMultipleStoresRole(role)
        ? rawNextAssignedStoreIds[0] ||
          (data.assignedStoreIds !== undefined ? '' : clampString(data.storeId ?? existing.storeId ?? '', 128))
        : '';
      const nextAssignedStoreIds =
        canSelectMultipleStoresRole(role) && nextStoreId && !rawNextAssignedStoreIds.includes(nextStoreId)
          ? sanitizeStoreIds([nextStoreId, ...rawNextAssignedStoreIds])
          : rawNextAssignedStoreIds;
      const isKioskManagerRole = role === 'chain_manager' || role === 'store_manager';
      const wasKioskManagerRole = existing.role === 'chain_manager' || existing.role === 'store_manager';
      const prevAssignedKioskIds = wasKioskManagerRole ? sanitizeKioskIds(existing.assignedKioskIds) : [];
      const nextAssignedKioskIds = isKioskManagerRole
        ? resolveEffectiveAssignedKioskIds({
            assignedStoreIds: nextAssignedStoreIds,
            assignedKioskIds:
              data.assignedKioskIds !== undefined ? data.assignedKioskIds : existing.assignedKioskIds,
            kiosks: takeawayKiosks,
          })
        : [];
      const matchedStore = nextStoreId ? stores.find((s) => s.id === nextStoreId) : undefined;
      const department = matchedStore
        ? clampString(matchedStore.name, 120)
        : data.department !== undefined
        ? clampString(data.department, 120)
        : existing.department;
      const rawJobTitleId =
        data.jobTitleId !== undefined
          ? clampString(data.jobTitleId, 128)
          : existing.jobTitleId || '';
      const matchedJobTitle = rawJobTitleId
        ? jobTitles.find((jt) => jt.id === rawJobTitleId)
        : undefined;
      const nextJobTitleId = matchedJobTitle ? matchedJobTitle.id : rawJobTitleId;
      const nextJobTitleName = matchedJobTitle
        ? clampString(matchedJobTitle.name, 120)
        : data.jobTitleId !== undefined
        ? clampString(data.jobTitleName || '', 120)
        : existing.jobTitleName || '';
      const phone = isFullAdmin
        ? data.phone !== undefined
          ? clampString(data.phone, 40)
          : existingPriv?.phone || ''
        : '';
      const isActive = data.isActive !== undefined ? Boolean(data.isActive) : existing.isActive;
      const linkedEmail = isFullAdmin
        ? data.linkedEmail !== undefined
          ? clampString(data.linkedEmail, 200).toLowerCase()
          : (existingPriv?.email || '').toLowerCase()
        : '';

      if (!internalName) throw new Error('Tên nhân sự không được để trống.');

      if (staffProfilesRaw.some((u) => u.id !== id && u.username.toLowerCase() === username)) {
        throw new Error('Tên đăng nhập này đã tồn tại.');
      }

      if (existing.role === 'admin' && (role !== 'admin' || !isActive)) {
        const otherAdmins = staffProfilesRaw.filter(
          (u) => u.id !== id && u.role === 'admin' && u.isActive
        );
        if (otherAdmins.length === 0) {
          throw new Error('Hệ thống phải có ít nhất một Quản trị viên đang hoạt động.');
        }
      }

      const accessPlan = resolveUserAccessSyncPlan({
        linkedUid: existing.linkedUid,
        actorUid: firebaseUser.uid,
        previousRole: existing.role,
        nextRole: role,
        previousIsActive: existing.isActive,
        nextIsActive: isActive,
        previousCanScheduleOpenings: prevCanScheduleOpenings,
        nextCanScheduleOpenings,
        previousCanViewCatalogs: existing.canViewCatalogs,
        nextCanViewCatalogs,
        previousAssignedKioskIds: prevAssignedKioskIds,
        nextAssignedKioskIds,
        previousAssignedStoreIds: existingEffectiveStores,
        nextAssignedStoreIds,
        previousAllowedWorkspaces: prevAllowedWorkspaces,
        nextAllowedWorkspaces,
        previousDefaultWorkspace: prevDefaultWorkspace,
        nextDefaultWorkspace,
      });

      let nextDirectManagerId = String(existing.directManagerId || '');
      let nextDirectManagerUid = String(existing.directManagerUid || '');
      if (data.directManagerId !== undefined) {
        if (data.directManagerId === '') {
          nextDirectManagerId = '';
          nextDirectManagerUid = '';
        } else {
          const cleanMgrId = assertValidId(data.directManagerId, 'Quản lý trực tiếp');
          if (cleanMgrId === id) {
            throw new Error('Không thể gán chính nhân sự này làm Quản lý trực tiếp của bản thân.');
          }
          const mgrProfile = staffProfilesRaw.find((u) => u.id === cleanMgrId);
          if (!mgrProfile || !mgrProfile.isActive) {
            throw new Error('Quản lý trực tiếp được chọn không tồn tại hoặc đã bị khóa.');
          }
          if (getRoleHierarchyRank(mgrProfile.role) <= getRoleHierarchyRank(role)) {
            throw new Error('Quản lý trực tiếp phải có cấp bậc cao hơn nhân sự được gán.');
          }
          nextDirectManagerId = mgrProfile.id;
          nextDirectManagerUid = mgrProfile.linkedUid || '';
        }
      } else if (nextDirectManagerId) {
        const existingMgr = staffProfilesRaw.find((u) => u.id === nextDirectManagerId);
        if (
          !existingMgr ||
          !existingMgr.isActive ||
          getRoleHierarchyRank(existingMgr.role) <= getRoleHierarchyRank(role)
        ) {
          nextDirectManagerId = '';
          nextDirectManagerUid = '';
        } else {
          nextDirectManagerUid = existingMgr.linkedUid || '';
        }
      }

      const prevEmail = (existingPriv?.email || '').toLowerCase();
      const storesChanged =
        (existing.assignedStoreIds || []).slice().sort().join(',') !==
        nextAssignedStoreIds.slice().sort().join(',');
      const kiosksChanged =
        prevAssignedKioskIds.slice().sort().join(',') !== nextAssignedKioskIds.slice().sort().join(',');
      const directManagerChanged =
        nextDirectManagerId !== String(existing.directManagerId || '') ||
        nextDirectManagerUid !== String(existing.directManagerUid || '');
      const modulesChanged =
        prevAllowedWorkspaces.join(',') !== nextAllowedWorkspaces.join(',') ||
        prevDefaultWorkspace !== nextDefaultWorkspace;
      const catalogViewChanged =
        nextCanViewCatalogs !== resolveCanViewCatalogs(existing.role, existing.canViewCatalogs);
      const inviteNeedsRefresh =
        isFullAdmin &&
        !existing.linkedUid &&
        (linkedEmail !== prevEmail ||
          role !== existing.role ||
          nextCanScheduleOpenings !== prevCanScheduleOpenings ||
          catalogViewChanged ||
          storesChanged ||
          kiosksChanged ||
          modulesChanged);

      try {
        const existingMemberSnap =
          accessPlan.syncMemberDoc && existing.linkedUid
            ? await getDoc(doc(db, 'members', existing.linkedUid)).catch(() => null)
            : null;
        const existingAdminSnap =
          isFullAdmin && accessPlan.adminGrantAction !== 'none' && existing.linkedUid
            ? await getDoc(doc(db, 'admins', existing.linkedUid)).catch(() => null)
            : null;
        const existingInvitesSnap = inviteNeedsRefresh
          ? await getDocs(query(collection(db, 'emailInvites'), where('staffId', '==', id))).catch(
              () => null
            )
          : null;

        const batch = writeBatch(db);
        batch.update(doc(db, 'staffProfiles', id), {
          ...(data.staffCode !== undefined ? { staffCode: nextStaffCode } : {}),
          internalName,
          username,
          role,
          canScheduleOpenings: nextCanScheduleOpenings,
          canGoOpening: nextCanGoOpening,
          canViewCatalogs: nextCanViewCatalogs,
          allowedWorkspaces: nextAllowedWorkspaces,
          defaultWorkspace: nextDefaultWorkspace,
          assignedStoreIds: nextAssignedStoreIds,
          assignedKioskIds: nextAssignedKioskIds,
          storeId: nextStoreId,
          department,
          ...(data.jobTitleId !== undefined
            ? { jobTitleId: nextJobTitleId, jobTitleName: nextJobTitleName }
            : {}),
          directManagerId: nextDirectManagerId,
          directManagerUid: nextDirectManagerUid,
          isActive,
          updatedAt: serverTimestamp(),
        });
        if (isFullAdmin) {
          batch.set(
            doc(db, 'staffPrivate', id),
            {
              staffId: id,
              phone,
              email: linkedEmail,
              linkedUid: existing.linkedUid || '',
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        }

        if (existing.linkedUid && accessPlan.syncMemberDoc) {
          if (existingMemberSnap?.exists()) {
            batch.update(doc(db, 'members', existing.linkedUid), {
              role,
              canScheduleOpenings: nextCanScheduleOpenings,
              canViewCatalogs: nextCanViewCatalogs,
              allowedWorkspaces: nextAllowedWorkspaces,
              defaultWorkspace: nextDefaultWorkspace,
              assignedStoreIds: nextAssignedStoreIds,
              assignedKioskIds: nextAssignedKioskIds,
              isActive,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(doc(db, 'members', existing.linkedUid), {
              uid: existing.linkedUid,
              staffId: id,
              role,
              canScheduleOpenings: nextCanScheduleOpenings,
              canViewCatalogs: nextCanViewCatalogs,
              allowedWorkspaces: nextAllowedWorkspaces,
              defaultWorkspace: nextDefaultWorkspace,
              assignedStoreIds: nextAssignedStoreIds,
              assignedKioskIds: nextAssignedKioskIds,
              isActive,
              inviteId: '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        if (isFullAdmin && existing.linkedUid && accessPlan.adminGrantAction === 'create_if_missing') {
          if (!existingAdminSnap?.exists()) {
            batch.set(doc(db, 'admins', existing.linkedUid), {
              uid: existing.linkedUid,
              createdBy: firebaseUser.uid,
              createdAt: serverTimestamp(),
            });
          }
        } else if (isFullAdmin && existing.linkedUid && accessPlan.adminGrantAction === 'delete') {
          if (existingAdminSnap?.exists()) {
            batch.delete(doc(db, 'admins', existing.linkedUid));
          }
        }

        if (inviteNeedsRefresh) {
          if (existingInvitesSnap) {
            for (const invDoc of existingInvitesSnap.docs) {
              batch.delete(invDoc.ref);
            }
          }
          if (linkedEmail && linkedEmail.includes('@')) {
            const inviteId = `inv_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
            batch.set(doc(db, 'emailInvites', inviteId), {
              id: inviteId,
              email: linkedEmail,
              staffId: id,
              role,
              canScheduleOpenings: nextCanScheduleOpenings,
              canViewCatalogs: nextCanViewCatalogs,
              allowedWorkspaces: nextAllowedWorkspaces,
              defaultWorkspace: nextDefaultWorkspace,
              assignedStoreIds: nextAssignedStoreIds,
              assignedKioskIds: nextAssignedKioskIds,
              createdBy: firebaseUser.uid,
              createdAt: serverTimestamp(),
            });
          }
        }

        if (storesChanged || directManagerChanged || role !== existing.role || isActive !== existing.isActive) {
          const updatedTargetProfile = {
            id,
            role,
            storeId: nextStoreId,
            assignedStoreIds: nextAssignedStoreIds,
            assignedKioskIds: nextAssignedKioskIds,
            department,
            createdByUid: existing.createdByUid,
            directManagerId: nextDirectManagerId,
            directManagerUid: nextDirectManagerUid,
          };
          const nextMgrUids = computeDirectManagerUidsForTarget(updatedTargetProfile);
          for (const s of kioskShifts.filter((x) => x.userId === id)) {
            batch.update(doc(db, 'kioskShifts', s.id), {
              managerUids: nextMgrUids,
              updatedAt: serverTimestamp(),
            });
          }
          for (const a of kioskAttendances.filter((x) => x.userId === id)) {
            batch.update(doc(db, 'kioskAttendances', a.id), {
              managerUids: nextMgrUids,
              updatedAt: serverTimestamp(),
            });
          }
          for (const r of staffPayrollRates.filter((x) => x.userId === id)) {
            batch.update(doc(db, 'staffPayrollRates', r.id), {
              managerUids: computePayrollManagerUidsForTarget(updatedTargetProfile),
              updatedByUid: firebaseUser.uid,
              updatedAt: serverTimestamp(),
            });
          }
          for (const pe of payrollEntries.filter((x) => x.userId === id)) {
            batch.update(doc(db, 'payrollEntries', pe.id), {
              managerUids: computePayrollManagerUidsForTarget(updatedTargetProfile, undefined, pe.storeId),
              updatedAt: serverTimestamp(),
            });
          }
          for (const op of officialPayslips.filter((x) => x.userId === id)) {
            if (
              canActorClosePayrollPeriod({
                actorRole: sessionCapabilities.role,
                actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
                actorStoreId: currentUser?.storeId,
                storeId: op.storeId,
              })
            ) {
              batch.update(doc(db, 'officialPayslips', op.id), {
                managerUids: computePayrollManagerUidsForTarget(updatedTargetProfile, undefined, op.storeId),
                updatedAt: serverTimestamp(),
              });
            }
          }
        }

        await batch.commit();
        if (accessPlan.syncMemberDoc || storesChanged || directManagerChanged) {
          await syncTeamUidsEverywhere().catch(() => {});
        }
        const auditChanges = [
          ...computeUserChanges(
            {
              ...existing,
              phone: existingPriv?.phone || '',
              linkedEmail: existingPriv?.email || '',
            },
            {
              ...(data.staffCode !== undefined ? { staffCode: nextStaffCode } : {}),
              internalName,
              username,
              role,
              canScheduleOpenings: nextCanScheduleOpenings,
              canGoOpening: nextCanGoOpening,
              canViewCatalogs: nextCanViewCatalogs,
              allowedWorkspaces: nextAllowedWorkspaces,
              assignedStoreIds: nextAssignedStoreIds,
              assignedKioskIds: nextAssignedKioskIds,
              department,
              ...(data.jobTitleId !== undefined ? { jobTitleName: nextJobTitleName } : {}),
              ...(isFullAdmin ? { phone, linkedEmail } : {}),
              isActive,
            },
            storeNameMap,
            kioskNameMap
          ),
          ...(directManagerChanged
            ? [
                createAuditChange(
                  'directManagerId',
                  'Quản lý trực tiếp',
                  staffProfilesRaw.find((u) => u.id === existing.directManagerId)?.internalName ||
                    existing.directManagerId ||
                    'Tự động theo đơn vị',
                  staffProfilesRaw.find((u) => u.id === nextDirectManagerId)?.internalName ||
                    nextDirectManagerId ||
                    'Tự động theo đơn vị'
                )!,
              ]
            : []),
        ];
        void recordAuditLog({
          module: 'config',
          actionType: isActive !== existing.isActive ? 'user_lock_toggle' : 'user_update',
          targetType: 'user',
          targetId: id,
          storeId: nextStoreId || undefined,
          targetLabel: `${nextStaffCode ? `${nextStaffCode} · ` : ''}${internalName} (${username})`,
          changes: auditChanges,
          summary:
            isActive !== existing.isActive
              ? `${isActive ? 'Mở khóa' : 'Khóa'} tài khoản ${internalName}`
              : `Cập nhật người dùng ${internalName} · phân hệ [${nextAllowedWorkspaces.join(', ') || 'chưa cấp'}]`,
        });
        pushToast({
          title: 'Đã cập nhật người dùng',
          message: 'Thông tin và tài khoản đã được lưu lên đám mây.',
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `staffProfiles/${id}`);
      }
    },
    [
      firebaseUser,
      currentUser?.department,
      currentUser?.storeId,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      staffProfilesRaw,
      staffPrivateMap,
      stores,
      jobTitles,
      takeawayKiosks,
      kioskShifts,
      kioskAttendances,
      staffPayrollRates,
      payrollEntries,
      officialPayslips,
      computeDirectManagerUidsForTarget,
      computePayrollManagerUidsForTarget,
      storeNameMap,
      kioskNameMap,
      syncTeamUidsEverywhere,
      recordAuditLog,
      pushToast,
    ]
  );

  const linkGoogleAccountToStaff = useCallback(
    async (
      staffId: string,
      targetUid: string,
      targetEmail: string,
      assignedRole?: UserRole,
      canScheduleOpenings?: boolean,
      canGoOpening?: boolean,
      assignedKioskIds?: string[],
      assignedStoreIds?: string[],
      allowedWorkspacesInput?: AppModuleId[],
      defaultWorkspaceInput?: AppModuleId,
      canViewCatalogsInput?: boolean
    ) => {
      if (!firebaseUser) throw new Error('Bạn chưa đăng nhập.');
      if (!sessionCapabilities.canApproveGoogleLink) {
        throw new Error('Chỉ Quản trị viên, Chủ đầu tư hoặc Quản lý chuỗi mới có quyền duyệt gán tài khoản Google.');
      }
      assertValidId(staffId, 'ID nhân sự');
      assertValidId(targetUid, 'UID Google');
      const staff = staffProfilesRaw.find((u) => u.id === staffId);
      if (!staff) throw new Error('Không tìm thấy hồ sơ nhân sự.');

      const actorRole = normalizeUserRole(sessionCapabilities.role);
      const isFullAdmin = isFullAdminRole(actorRole);
      if (!isFullAdmin) {
        if (staff.linkedUid) {
          throw new Error('Hồ sơ nhân sự này đã được liên kết với tài khoản Google khác.');
        }
        const inScope = canManagerManageStaff({
          actorRole,
          actorUid: firebaseUser.uid,
          actorStoreId: currentUser?.storeId,
          actorDepartment: currentUser?.department,
          actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
          target: staff,
        });
        if (!inScope || !canActorManageRoleRank(actorRole, staff.role)) {
          throw new Error('Bạn chỉ được gán tài khoản Google vào hồ sơ chưa liên kết thuộc phạm vi quản lý của mình.');
        }
      }

      const staffPriv = isFullAdmin ? staffPrivateMap[staffId] : undefined;

      const requestedRole: UserRole =
        assignedRole && VALID_ROLES.includes(assignedRole) ? assignedRole : staff.role;
      if (!isFullAdmin && !canActorManageRoleRank(actorRole, requestedRole)) {
        throw new Error('Bạn không thể gán vai trò ngang bằng hoặc cao hơn cấp bậc của mình.');
      }
      const finalRole = requestedRole;
      const finalCanScheduleOpenings = canEditSchedulePermissionRole(actorRole)
        ? canScheduleOpenings !== undefined
          ? resolveCanScheduleOpenings(finalRole, canScheduleOpenings)
          : finalRole === staff.role
          ? resolveCanScheduleOpenings(finalRole, staff.canScheduleOpenings)
          : resolveCanScheduleOpenings(finalRole)
        : resolveCanScheduleOpenings(finalRole, false);
      const finalCanGoOpening = canEditGoOpeningRole(actorRole)
        ? canGoOpening !== undefined
          ? resolveCanGoOpening(canGoOpening)
          : resolveCanGoOpening(staff.canGoOpening)
        : resolveCanGoOpening(staff.canGoOpening);
      const canCustomizeWorkspaces = canActorEditWorkspacesForRole(actorRole, finalRole);
      const finalAllowedWorkspaces =
        canCustomizeWorkspaces && allowedWorkspacesInput !== undefined
          ? sanitizeAllowedWorkspaces(allowedWorkspacesInput)
          : resolveAllowedWorkspaces(staff.allowedWorkspaces);
      const finalDefaultWorkspace = resolveDefaultWorkspace(
        canCustomizeWorkspaces && defaultWorkspaceInput !== undefined
          ? defaultWorkspaceInput
          : staff.defaultWorkspace,
        finalAllowedWorkspaces
      );

      const actorAllowedStores = resolveEffectiveUserStoreIds({
        assignedStoreIds: sessionCapabilities.assignedStoreIds,
        storeId: currentUser?.storeId,
      });
      const existingEffectiveStores = resolveEffectiveUserStoreIds(staff);
      let finalAssignedStoreIds: string[] = [];
      if (canSelectMultipleStoresRole(finalRole)) {
        const candidateStores =
          assignedStoreIds !== undefined
            ? sanitizeStoreIds(assignedStoreIds)
            : existingEffectiveStores;
        if (!isFullAdmin && actorRole === 'chain_manager' && actorAllowedStores.length > 0) {
          if (
            assignedStoreIds !== undefined &&
            candidateStores.some((sid) => !actorAllowedStores.includes(sid))
          ) {
            throw new Error('Bạn chỉ được gán đơn vị thuộc phạm vi quản lý của mình.');
          }
          finalAssignedStoreIds =
            assignedStoreIds !== undefined
              ? mergeScopedStoreAssignments({
                  existingStoreIds: existingEffectiveStores,
                  selectedScopedStoreIds: candidateStores,
                  actorAllowedStoreIds: actorAllowedStores,
                })
              : existingEffectiveStores;
        } else {
          finalAssignedStoreIds = candidateStores;
        }
      }
      const finalPrimaryStoreId = finalAssignedStoreIds[0] || '';
      const finalAssignedKioskIds =
        finalRole === 'chain_manager' || finalRole === 'store_manager'
          ? resolveEffectiveAssignedKioskIds({
              assignedStoreIds: finalAssignedStoreIds,
              assignedKioskIds:
                assignedKioskIds !== undefined ? assignedKioskIds : staff.assignedKioskIds,
              kiosks: takeawayKiosks,
            })
          : [];
      const finalCanViewCatalogs = canEditCatalogViewPermissionRole(actorRole)
        ? resolveCanViewCatalogs(
            finalRole,
            canViewCatalogsInput !== undefined ? canViewCatalogsInput : staff.canViewCatalogs
          )
        : resolveCanViewCatalogs(finalRole, staff.canViewCatalogs);
      const cleanEmail = clampString(targetEmail, 200).toLowerCase();
      const nextTeamUids = boundTeamUids([...activeTeamUids, targetUid]);

      try {
        const existingMemberSnap = await getDoc(doc(db, 'members', targetUid)).catch(() => null);
        const existingAdminSnap = isFullAdmin
          ? await getDoc(doc(db, 'admins', targetUid)).catch(() => null)
          : null;

        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) =>
            batch.update(doc(db, 'staffProfiles', staffId), {
              role: finalRole,
              canScheduleOpenings: finalCanScheduleOpenings,
              canGoOpening: finalCanGoOpening,
              canViewCatalogs: finalCanViewCatalogs,
              allowedWorkspaces: finalAllowedWorkspaces,
              defaultWorkspace: finalDefaultWorkspace,
              storeId: finalPrimaryStoreId,
              assignedStoreIds: finalAssignedStoreIds,
              assignedKioskIds: finalAssignedKioskIds,
              isActive: true,
              linkedUid: targetUid,
              teamUids: nextTeamUids,
              updatedAt: serverTimestamp(),
            }),
          (batch) => {
            if (isFullAdmin) {
              batch.set(
                doc(db, 'staffPrivate', staffId),
                {
                  staffId,
                  phone: staffPriv?.phone || '',
                  email: cleanEmail,
                  linkedUid: targetUid,
                  updatedAt: serverTimestamp(),
                },
                { merge: true }
              );
            } else {
              batch.update(doc(db, 'staffPrivate', staffId), {
                email: cleanEmail,
                linkedUid: targetUid,
                updatedAt: serverTimestamp(),
              });
            }
          },
          (batch) => {
            if (existingMemberSnap?.exists()) {
              batch.update(doc(db, 'members', targetUid), {
                staffId,
                role: finalRole,
                canScheduleOpenings: finalCanScheduleOpenings,
                canViewCatalogs: finalCanViewCatalogs,
                allowedWorkspaces: finalAllowedWorkspaces,
                defaultWorkspace: finalDefaultWorkspace,
                assignedStoreIds: finalAssignedStoreIds,
                assignedKioskIds: finalAssignedKioskIds,
                isActive: true,
                updatedAt: serverTimestamp(),
              });
            } else {
              batch.set(doc(db, 'members', targetUid), {
                uid: targetUid,
                staffId,
                role: finalRole,
                canScheduleOpenings: finalCanScheduleOpenings,
                canViewCatalogs: finalCanViewCatalogs,
                allowedWorkspaces: finalAllowedWorkspaces,
                defaultWorkspace: finalDefaultWorkspace,
                assignedStoreIds: finalAssignedStoreIds,
                assignedKioskIds: finalAssignedKioskIds,
                isActive: true,
                inviteId: '',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          },
        ];

        if (isFullAdmin) {
          if (finalRole === 'admin') {
            if (!existingAdminSnap?.exists()) {
              ops.push((batch) =>
                batch.set(doc(db, 'admins', targetUid), {
                  uid: targetUid,
                  createdBy: firebaseUser.uid,
                  createdAt: serverTimestamp(),
                })
              );
            }
          } else if (targetUid !== firebaseUser.uid && existingAdminSnap?.exists()) {
            ops.push((batch) => batch.delete(doc(db, 'admins', targetUid)));
          }
        }

        ops.push((batch) =>
          batch.update(doc(db, 'joinRequests', targetUid), {
            status: 'linked',
            updatedAt: serverTimestamp(),
          })
        );

        for (const a of assignments.filter((x) => x.userId === staffId)) {
          ops.push((batch) =>
            batch.update(doc(db, 'assignments', a.id), {
              assigneeUid: targetUid,
              teamUids: nextTeamUids,
              updatedAt: serverTimestamp(),
            })
          );
        }

        for (const sub of staffProfilesRaw.filter((x) => x.directManagerId === staffId)) {
          ops.push((batch) =>
            batch.update(doc(db, 'staffProfiles', sub.id), {
              directManagerUid: targetUid,
              updatedAt: serverTimestamp(),
            })
          );
        }

        await commitInChunks(ops);
        await syncTeamUidsEverywhere(targetUid).catch(() => {});

        // Backfill recipientUid on existing notifications & conversations for this staff member (best-effort)
        if (sessionCapabilities.canManageUsers) {
          try {
            const [allNotifs, allConvs] = await Promise.all([
              getDocs(query(collection(db, 'notifications'), where('recipientUserId', '==', staffId))).catch(() => null),
              getDocs(query(collection(db, 'conversations'), where('memberIds', 'array-contains', staffId))).catch(() => null),
            ]);
            if (allNotifs && !allNotifs.empty) {
              await commitInChunks(
                allNotifs.docs.map((d) => (batch) =>
                  batch.update(d.ref, { recipientUid: targetUid, updatedAt: serverTimestamp() })
                )
              );
            }
            if (allConvs && !allConvs.empty) {
              const convBackfillOps: Array<(batch: WriteBatch) => void> = [];
              for (const d of allConvs.docs) {
                const data = d.data();
                const existingMemberUids = Array.isArray(data.memberUids) ? (data.memberUids as string[]) : [];
                const existingAdminIds = Array.isArray(data.adminUserIds) ? (data.adminUserIds as string[]) : [];
                const existingAdminUids = Array.isArray(data.adminUids) ? (data.adminUids as string[]) : [];
                const needMember = !existingMemberUids.includes(targetUid);
                const needAdmin = existingAdminIds.includes(staffId) && !existingAdminUids.includes(targetUid);
                if (needMember || needAdmin) {
                  convBackfillOps.push((batch) =>
                    batch.update(d.ref, {
                      memberUids: boundTeamUids([...existingMemberUids, targetUid]),
                      ...(needAdmin ? { adminUids: boundTeamUids([...existingAdminUids, targetUid]) } : {}),
                      updatedAt: serverTimestamp(),
                    })
                  );
                }
              }
              await commitInChunks(convBackfillOps);
            }
          } catch {
            // Non-fatal backfill error for scoped approvers
          }
        }

        void recordAuditLog({
          module: 'config',
          actionType: 'google_approve',
          targetType: 'google_request',
          targetId: targetUid,
          storeId: finalPrimaryStoreId || undefined,
          targetLabel: `${staff.internalName} (${cleanEmail})`,
          changes: [
            createAuditChange('linkedEmail', 'Email Google', staffPriv?.email || '', cleanEmail)!,
          ],
          summary: `Duyệt liên kết Google ${cleanEmail} vào hồ sơ ${staff.internalName}`,
        });

        pushToast({
          title: 'Đã duyệt & liên kết tài khoản Google',
          message: `${staff.internalName} (${cleanEmail}) đã được kích hoạt với quyền mới.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `staffProfiles/${staffId}/link`);
      }
    },
    [
      firebaseUser,
      currentUser?.storeId,
      currentUser?.department,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.canApproveGoogleLink,
      sessionCapabilities.canManageUsers,
      staffProfilesRaw,
      staffPrivateMap,
      takeawayKiosks,
      activeTeamUids,
      assignments,
      syncTeamUidsEverywhere,
      recordAuditLog,
      pushToast,
    ]
  );

  const approveAndCreateUserFromRequest = useCallback(
    async (data: {
      uid: string;
      email: string;
      staffCode?: string;
      internalName: string;
      username: string;
      role: UserRole;
      canScheduleOpenings?: boolean;
      canGoOpening?: boolean;
      allowedWorkspaces?: AppModuleId[];
      defaultWorkspace?: AppModuleId;
      assignedStoreIds?: string[];
      assignedKioskIds?: string[];
      storeId?: string;
      department: string;
      phone: string;
    }) => {
      if (!firebaseUser) throw new Error('Bạn chưa đăng nhập.');
      if (!isFullAdminRole(sessionCapabilities.role)) {
        throw new Error('Chỉ Quản trị viên hệ thống mới có quyền tạo mới đồng thời khi duyệt Google.');
      }
      assertValidId(data.uid, 'UID Google');
      const internalName = clampString(data.internalName, 120);
      const username = validateUsername(data.username);
      const phone = clampString(data.phone, 40);
      const assignedStoreIds = canSelectMultipleStoresRole(data.role)
        ? resolveEffectiveUserStoreIds({
            assignedStoreIds: data.assignedStoreIds,
            storeId: data.storeId,
          })
        : [];
      const storeId = canSelectMultipleStoresRole(data.role)
        ? assignedStoreIds[0] || clampString(data.storeId || '', 128)
        : '';
      const matchedStore = storeId ? stores.find((s) => s.id === storeId) : undefined;
      const department = matchedStore
        ? clampString(matchedStore.name, 120)
        : clampString(data.department, 120);
      const cleanEmail = clampString(data.email, 200).toLowerCase();

      if (!internalName) throw new Error('Tên nhân sự là bắt buộc.');
      if (!VALID_ROLES.includes(data.role)) throw new Error('Vai trò không hợp lệ.');
      if (staffProfilesRaw.some((u) => u.username.toLowerCase() === username)) {
        throw new Error('Tên đăng nhập này đã tồn tại.');
      }

      let staffCode = data.staffCode !== undefined ? normalizeStaffCodeInput(data.staffCode) : '';
      let generatedNextSeq: number | null = null;
      let existingConfigDocExists = false;
      let effectiveCodeConfig = staffCodeConfig;

      if (staffCode) {
        if (isDuplicateStaffCode(staffCode, staffProfilesRaw)) {
          throw new Error(`Mã nhân viên "${staffCode}" đã tồn tại trên hệ thống.`);
        }
      } else {
        const cfgSnap = await getDoc(doc(db, 'appConfig', 'staffCode')).catch(() => null);
        existingConfigDocExists = Boolean(cfgSnap?.exists());
        effectiveCodeConfig = cfgSnap?.exists() ? mapStaffCodeConfigDoc(cfgSnap) : staffCodeConfig;
        if (effectiveCodeConfig.enabled) {
          const next = computeNextAvailableStaffCode(effectiveCodeConfig, staffProfilesRaw);
          staffCode = next.code;
          generatedNextSeq = next.nextSequence;
        }
      }

      const canScheduleOpenings = resolveCanScheduleOpenings(data.role, data.canScheduleOpenings);
      const canGoOpening = resolveCanGoOpening(data.canGoOpening);
      const canViewCatalogs = canManageCatalogRole(data.role);
      const allowedWorkspaces =
        data.allowedWorkspaces !== undefined
          ? sanitizeAllowedWorkspaces(data.allowedWorkspaces)
          : resolveAllowedWorkspaces(undefined);
      const defaultWorkspace = resolveDefaultWorkspace(data.defaultWorkspace, allowedWorkspaces);
      const assignedKioskIds =
        data.role === 'chain_manager' || data.role === 'store_manager'
          ? resolveEffectiveAssignedKioskIds({
              assignedStoreIds,
              assignedKioskIds: data.assignedKioskIds,
              kiosks: takeawayKiosks,
            })
          : [];
      const staffId = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`;
      const nextTeamUids = boundTeamUids([...activeTeamUids, data.uid]);

      try {
        const existingMemberSnap = await getDoc(doc(db, 'members', data.uid)).catch(() => null);
        const existingAdminSnap =
          data.role === 'admin'
            ? await getDoc(doc(db, 'admins', data.uid)).catch(() => null)
            : null;

        const batch = writeBatch(db);
        batch.set(doc(db, 'staffProfiles', staffId), {
          id: staffId,
          ...(staffCode ? { staffCode } : {}),
          internalName,
          username,
          role: data.role,
          canScheduleOpenings,
          canGoOpening,
          canViewCatalogs,
          allowedWorkspaces,
          defaultWorkspace,
          assignedStoreIds,
          assignedKioskIds,
          storeId,
          department,
          isActive: true,
          linkedUid: data.uid,
          createdByUid: firebaseUser.uid,
          teamUids: nextTeamUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'staffPrivate', staffId), {
          staffId,
          phone,
          email: cleanEmail,
          linkedUid: data.uid,
          updatedAt: serverTimestamp(),
        });
        if (generatedNextSeq !== null && generatedNextSeq > effectiveCodeConfig.nextSequence) {
          if (existingConfigDocExists) {
            batch.update(doc(db, 'appConfig', 'staffCode'), {
              nextSequence: generatedNextSeq,
              updatedAt: serverTimestamp(),
              updatedByUid: firebaseUser.uid,
            });
          } else {
            batch.set(doc(db, 'appConfig', 'staffCode'), {
              id: 'staffCode',
              enabled: effectiveCodeConfig.enabled,
              prefix: effectiveCodeConfig.prefix,
              separator: effectiveCodeConfig.separator,
              padLength: effectiveCodeConfig.padLength,
              nextSequence: generatedNextSeq,
              updatedAt: serverTimestamp(),
              updatedByUid: firebaseUser.uid,
            });
          }
        }
        if (existingMemberSnap?.exists()) {
          batch.update(doc(db, 'members', data.uid), {
            staffId,
            role: data.role,
            canScheduleOpenings,
            canViewCatalogs,
            allowedWorkspaces,
            defaultWorkspace,
            assignedStoreIds,
            assignedKioskIds,
            isActive: true,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(doc(db, 'members', data.uid), {
            uid: data.uid,
            staffId,
            role: data.role,
            canScheduleOpenings,
            canViewCatalogs,
            allowedWorkspaces,
            defaultWorkspace,
            assignedStoreIds,
            assignedKioskIds,
            isActive: true,
            inviteId: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        if (data.role === 'admin' && !existingAdminSnap?.exists()) {
          batch.set(doc(db, 'admins', data.uid), {
            uid: data.uid,
            createdBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        }
        batch.update(doc(db, 'joinRequests', data.uid), {
          status: 'linked',
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
        await syncTeamUidsEverywhere(data.uid);

        void recordAuditLog({
          module: 'config',
          actionType: 'google_approve',
          targetType: 'google_request',
          targetId: data.uid,
          storeId: storeId || undefined,
          targetLabel: `${staffCode ? `${staffCode} · ` : ''}${internalName} (${cleanEmail})`,
          changes: [
            ...(staffCode ? [createAuditChange('staffCode', 'Mã nhân viên', '', staffCode)!] : []),
            createAuditChange('linkedEmail', 'Email Google', '', cleanEmail)!,
          ],
          summary: `Tạo mới & duyệt tài khoản Google ${cleanEmail} cho ${staffCode ? `[${staffCode}] ` : ''}${internalName}`,
        });

        pushToast({
          title: 'Đã duyệt & khởi tạo nhân sự mới',
          message: `${staffCode ? `[${staffCode}] ` : ''}${internalName} (${cleanEmail}) đã có thể sử dụng app ngay.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `staffProfiles/${staffId}/approve`);
      }
    },
    [
      firebaseUser,
      sessionCapabilities.role,
      staffProfilesRaw,
      staffCodeConfig,
      stores,
      takeawayKiosks,
      activeTeamUids,
      syncTeamUidsEverywhere,
      recordAuditLog,
      pushToast,
    ]
  );

  const dismissJoinRequest = useCallback(
    async (uid: string) => {
      if (!sessionCapabilities.canApproveGoogleLink) {
        throw new Error('Chỉ Quản trị viên, Chủ đầu tư hoặc Quản lý chuỗi mới có quyền từ chối yêu cầu tham gia.');
      }
      assertValidId(uid, 'UID');
      const existingReq = joinRequests.find((r) => r.uid === uid);
      try {
        await deleteDoc(doc(db, 'joinRequests', uid));
        void recordAuditLog({
          module: 'config',
          actionType: 'google_dismiss',
          targetType: 'google_request',
          targetId: uid,
          targetLabel: existingReq ? `${existingReq.displayName} (${existingReq.email})` : uid,
          summary: `Từ chối yêu cầu liên kết Google ${existingReq?.email || uid}`,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `joinRequests/${uid}`);
      }
    },
    [sessionCapabilities.canApproveGoogleLink, joinRequests, recordAuditLog]
  );

  const deleteUser = useCallback(
    async (id: string) => {
      if (!isFullAdminRole(sessionCapabilities.role)) {
        throw new Error('Chỉ Quản trị viên hệ thống mới có quyền xóa hồ sơ nhân sự.');
      }
      assertValidId(id, 'ID người dùng');
      if (currentUser && id === currentUser.id) {
        throw new Error('Không thể tự xóa tài khoản đang đăng nhập.');
      }
      const existing = staffProfilesRaw.find((u) => u.id === id);
      if (!existing) throw new Error('Không tìm thấy người dùng.');

      if (existing.role === 'admin') {
        const otherAdmins = staffProfilesRaw.filter(
          (u) => u.id !== id && u.role === 'admin' && u.isActive
        );
        if (otherAdmins.length === 0) {
          throw new Error('Không thể xóa Quản trị viên duy nhất còn lại.');
        }
      }

      try {
        const ops: Array<(batch: WriteBatch) => void> = [];
        for (const a of assignments.filter((x) => x.userId === id)) {
          ops.push((batch) => batch.delete(doc(db, 'assignments', a.id)));
        }
        for (const off of dayOffs.filter((x) => x.userId === id)) {
          ops.push((batch) => batch.delete(doc(db, 'staffDayOffs', off.id)));
        }
        for (const ks of kioskShifts.filter((x) => x.userId === id)) {
          ops.push((batch) => batch.delete(doc(db, 'kioskShifts', ks.id)));
        }
        ops.push((batch) => batch.delete(doc(db, 'staffProfiles', id)));
        ops.push((batch) => batch.delete(doc(db, 'staffPrivate', id)));
        if (existing.linkedUid) {
          const linkedUid = existing.linkedUid;
          ops.push((batch) => batch.delete(doc(db, 'members', linkedUid)));
          if (existing.role === 'admin') {
            ops.push((batch) => batch.delete(doc(db, 'admins', linkedUid)));
          }
        }
        await commitInChunks(ops);
        void recordAuditLog({
          module: 'config',
          actionType: 'user_delete',
          targetType: 'user',
          targetId: id,
          storeId: existing.storeId || existing.assignedStoreIds?.[0] || undefined,
          targetLabel: `${existing.internalName} (${existing.username})`,
          changes: [
            createAuditChange(
              'account',
              'Hồ sơ nhân sự',
              `${existing.internalName} (${existing.username})`,
              'Đã xóa'
            )!,
          ],
          summary: `Xóa hồ sơ nhân sự ${existing.internalName} (${existing.username})`,
        });
        pushToast({
          title: 'Đã xóa người dùng',
          message: 'Tài khoản và dữ liệu phân công liên quan đã được gỡ bỏ.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `staffProfiles/${id}`);
      }
    },
    [
      sessionCapabilities.role,
      currentUser,
      staffProfilesRaw,
      assignments,
      dayOffs,
      kioskShifts,
      recordAuditLog,
      pushToast,
    ]
  );

  // --- DON VI / CUA HANG / QUAN / BO PHAN (STORES) CRUD ---

  const createStore = useCallback(
    async (payload: TakeawayStorePayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!sessionCapabilities.canManageCatalogs) {
        throw new Error('Chỉ Quản trị viên hoặc Quản lý chuỗi mới có quyền tạo Đơn vị mới.');
      }

      const unitType: UnitType = normalizeUnitType(payload.unitType);
      const name = clampString(payload.name, 120);
      let code = clampString(payload.code, 40).toUpperCase();
      const address = clampString(payload.address, 400);
      const lat = unitType === 'department' ? null : clampCoord(payload.lat, -90, 90);
      const lng = unitType === 'department' ? null : clampCoord(payload.lng, -180, 180);
      const safeInputMapsUrl = unitType === 'department' ? '' : sanitizeSafeHttpUrl(payload.mapsUrl, 1000);
      const mapsUrl =
        unitType === 'department'
          ? ''
          : safeInputMapsUrl ||
            (lat !== null && lng !== null ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : '');
      const radiusMeters = unitType === 'department' ? 80 : clampRadiusMeters(payload.radiusMeters ?? 80);
      const checkInNotice = unitType === 'department' ? '' : clampString(payload.checkInNotice || '', 1500);
      const shiftTemplates =
        unitType === 'department' ? [] : sanitizeShiftTemplates(payload.shiftTemplates || []);
      const notes = clampString(payload.notes, 1000);
      if (!name) throw new Error('Vui lòng nhập tên Đơn vị.');
      if (!code) {
        const prefix = unitType === 'shop' ? 'QN' : unitType === 'department' ? 'BP' : 'CH';
        code = `${prefix}${String(stores.length + 1).padStart(2, '0')}`;
      }
      const nameKey = normalizeStoreNameKey(name);
      if (stores.some((s) => normalizeStoreNameKey(s.name) === nameKey)) {
        throw new Error('Tên Đơn vị này đã tồn tại.');
      }

      const storeId = `str_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const qrToken =
        unitType === 'department'
          ? ''
          : sanitizeQrToken(payload.qrToken) || generateQrToken(code || 'CH');
      const qrRotatedAt = unitType === 'department' ? '' : new Date().toISOString();
      const requireQrCheckIn =
        unitType === 'department' ? false : payload.requireQrCheckIn !== false;
      try {
        await setDoc(doc(db, 'stores', storeId), {
          id: storeId,
          code,
          name,
          unitType,
          address,
          lat,
          lng,
          mapsUrl,
          radiusMeters,
          checkInNotice,
          shiftTemplates,
          ...(unitType !== 'department'
            ? {
                qrToken,
                qrRotatedAt,
                requireQrCheckIn,
              }
            : {}),
          notes,
          isActive: payload.isActive !== false,
          createdBy: currentUser.id,
          createdByUid: firebaseUser.uid,
          teamUids: activeTeamUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        void recordAuditLog({
          module: 'catalog',
          actionType: 'unit_create',
          targetType: 'unit',
          targetId: storeId,
          storeId,
          targetLabel: `${code} · ${name}`,
          changes: [
            createAuditChange('name', 'Tên đơn vị', '', `${code} · ${name}`)!,
            createAuditChange('unitType', 'Loại đơn vị', '', unitTypeLabel(unitType))!,
          ],
          summary: `Tạo đơn vị mới [${unitTypeLabel(unitType)}] ${code} — ${name}`,
        });
        pushToast({
          title: `Đã tạo ${unitTypeLabel(unitType)} mới`,
          message: `${code ? `${code} — ` : ''}${name} đã sẵn sàng gán ca làm & nhân sự.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `stores/${storeId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canManageCatalogs,
      stores,
      activeTeamUids,
      recordAuditLog,
      pushToast,
    ]
  );

  const updateStore = useCallback(
    async (id: string, payload: TakeawayStorePayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(id, 'ID Đơn vị');
      const existing = stores.find((s) => s.id === id);
      if (!existing) throw new Error('Không tìm thấy Đơn vị.');

      const isScopedUnitMgr =
        (sessionCapabilities.role === 'store_manager' || sessionCapabilities.role === 'shop_manager') &&
        (sessionCapabilities.assignedStoreIds?.includes(id) || currentUser.storeId === id);

      if (!sessionCapabilities.canManageCatalogs && !isScopedUnitMgr) {
        throw new Error('Bạn không có quyền chỉnh sửa cấu hình Đơn vị này.');
      }

      const unitType: UnitType = normalizeUnitType(payload.unitType ?? existing.unitType);
      const name = clampString(payload.name, 120);
      const code = clampString(payload.code, 40).toUpperCase();
      const address = clampString(payload.address, 400);
      const lat = unitType === 'department' ? null : clampCoord(payload.lat, -90, 90);
      const lng = unitType === 'department' ? null : clampCoord(payload.lng, -180, 180);
      const safeInputMapsUrl = unitType === 'department' ? '' : sanitizeSafeHttpUrl(payload.mapsUrl, 1000);
      const mapsUrl =
        unitType === 'department'
          ? ''
          : safeInputMapsUrl ||
            (lat !== null && lng !== null ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : '');
      const radiusMeters =
        unitType === 'department'
          ? 80
          : clampRadiusMeters(payload.radiusMeters ?? existing.radiusMeters ?? 80);
      const checkInNotice =
        unitType === 'department'
          ? ''
          : clampString(
              payload.checkInNotice !== undefined ? payload.checkInNotice : existing.checkInNotice || '',
              1500
            );
      const shiftTemplates =
        unitType === 'department'
          ? []
          : sanitizeShiftTemplates(
              payload.shiftTemplates !== undefined ? payload.shiftTemplates : existing.shiftTemplates || []
            );
      const notes = clampString(payload.notes, 1000);
      if (!name) throw new Error('Tên Đơn vị không được để trống.');
      const nameKey = normalizeStoreNameKey(name);
      if (stores.some((s) => s.id !== id && normalizeStoreNameKey(s.name) === nameKey)) {
        throw new Error('Tên Đơn vị này đã tồn tại.');
      }

      const nextQrToken =
        unitType === 'department'
          ? ''
          : sanitizeQrToken(payload.qrToken) || existing.qrToken || generateQrToken(code || 'CH');
      const nextQrRotatedAt =
        unitType === 'department'
          ? ''
          : payload.qrRotatedAt || existing.qrRotatedAt || new Date().toISOString();
      const nextRequireQrCheckIn =
        unitType === 'department'
          ? false
          : typeof payload.requireQrCheckIn === 'boolean'
          ? payload.requireQrCheckIn
          : existing.requireQrCheckIn === true;

      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) =>
            batch.update(
              doc(db, 'stores', id),
              sessionCapabilities.canManageCatalogs
                ? {
                    code,
                    name,
                    unitType,
                    address,
                    lat,
                    lng,
                    mapsUrl,
                    radiusMeters,
                    checkInNotice,
                    shiftTemplates,
                    ...(unitType !== 'department'
                      ? {
                          qrToken: nextQrToken,
                          qrRotatedAt: nextQrRotatedAt,
                          requireQrCheckIn: nextRequireQrCheckIn,
                        }
                      : {}),
                    notes,
                    isActive: payload.isActive !== false,
                    teamUids: activeTeamUids,
                    updatedAt: serverTimestamp(),
                  }
                : {
                    radiusMeters,
                    checkInNotice,
                    shiftTemplates,
                    ...(unitType !== 'department'
                      ? {
                          qrToken: nextQrToken,
                          qrRotatedAt: nextQrRotatedAt,
                          requireQrCheckIn: nextRequireQrCheckIn,
                        }
                      : {}),
                    updatedAt: serverTimestamp(),
                  }
            ),
        ];

        if (sessionCapabilities.canManageUsers && sessionCapabilities.canManageCatalogs && name !== existing.name) {
          for (const p of staffProfilesRaw) {
            const canSyncDept =
              isFullAdminRole(sessionCapabilities.role) ||
              sessionCapabilities.role === 'owner' ||
              canManagerManageStaff({
                actorRole: sessionCapabilities.role,
                actorUid: firebaseUser.uid,
                actorStoreId: currentUser?.storeId,
                actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
                target: p,
              });
            if (canSyncDept && (p.storeId === id || p.assignedStoreIds?.[0] === id)) {
              ops.push((batch) =>
                batch.update(doc(db, 'staffProfiles', p.id), {
                  department: name,
                  updatedAt: serverTimestamp(),
                })
              );
            }
          }
        }

        await commitInChunks(ops);
        void recordAuditLog({
          module: 'catalog',
          actionType: 'unit_update',
          targetType: 'unit',
          targetId: id,
          storeId: id,
          targetLabel: `${code} · ${name}`,
          changes: computeUnitChanges(existing, {
            code,
            name,
            unitType,
            address,
            notes,
            isActive: payload.isActive !== false,
          }),
          summary: `Cập nhật đơn vị [${unitTypeLabel(unitType)}] ${name}`,
        });
        pushToast({
          title: `Đã cập nhật ${unitTypeLabel(unitType)}`,
          message: `Thông tin ${name} đã được lưu.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `stores/${id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canManageCatalogs,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.canManageUsers,
      stores,
      staffProfilesRaw,
      activeTeamUids,
      recordAuditLog,
      pushToast,
    ]
  );

  const toggleStoreActive = useCallback(
    async (id: string, isActive: boolean) => {
      assertValidId(id, 'ID Đơn vị');
      if (!sessionCapabilities.canManageCatalogs) {
        throw new Error('Chỉ Quản trị viên hoặc Quản lý chuỗi mới có quyền thay đổi trạng thái Đơn vị.');
      }
      const existing = stores.find((s) => s.id === id);
      try {
        await updateDoc(doc(db, 'stores', id), {
          isActive,
          updatedAt: serverTimestamp(),
        });
        void recordAuditLog({
          module: 'catalog',
          actionType: 'unit_toggle',
          targetType: 'unit',
          targetId: id,
          storeId: id,
          targetLabel: existing ? `${existing.code} · ${existing.name}` : id,
          changes: [
            createAuditChange(
              'isActive',
              'Trạng thái đơn vị',
              existing?.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
              isActive ? 'Đang hoạt động' : 'Tạm ngưng'
            )!,
          ],
          summary: `${isActive ? 'Kích hoạt' : 'Tạm ngưng'} đơn vị ${existing?.name || id}`,
        });
        pushToast({
          title: isActive ? 'Đã kích hoạt Đơn vị' : 'Đã tạm ngưng Đơn vị',
          message: isActive ? 'Đơn vị đang hoạt động.' : 'Đơn vị đã chuyển trạng thái tạm ngưng.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `stores/${id}`);
      }
    },
    [sessionCapabilities.canManageCatalogs, stores, recordAuditLog, pushToast]
  );

  const deleteStore = useCallback(
    async (id: string) => {
      if (!sessionCapabilities.canManageCatalogs) {
        throw new Error('Chỉ Quản trị viên hoặc Quản lý chuỗi mới có quyền xóa Đơn vị.');
      }
      assertValidId(id, 'ID Đơn vị');
      const existing = stores.find((s) => s.id === id);
      if (takeawayKiosks.some((k) => k.storeId === id)) {
        throw new Error('Đơn vị đang có quầy takeaway trực thuộc. Vui lòng chuyển hoặc gỡ liên kết quầy trước khi xóa.');
      }
      if (staffProfilesRaw.some((u) => resolveEffectiveUserStoreIds(u).includes(id))) {
        throw new Error('Đơn vị đang có nhân sự trực thuộc. Vui lòng chuyển đơn vị cho nhân sự trước khi xóa.');
      }
      try {
        await deleteDoc(doc(db, 'stores', id));
        void recordAuditLog({
          module: 'catalog',
          actionType: 'unit_delete',
          targetType: 'unit',
          targetId: id,
          storeId: id,
          targetLabel: existing ? `${existing.code} · ${existing.name}` : id,
          changes: [
            createAuditChange(
              'unit',
              'Đơn vị',
              existing ? `${existing.code} · ${existing.name}` : id,
              'Đã xóa'
            )!,
          ],
          summary: `Xóa đơn vị ${existing?.name || id}`,
        });
        pushToast({
          title: 'Đã xóa Đơn vị',
          message: 'Đơn vị đã được gỡ khỏi danh sách.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `stores/${id}`);
      }
    },
    [
      sessionCapabilities.canManageCatalogs,
      stores,
      takeawayKiosks,
      staffProfilesRaw,
      recordAuditLog,
      pushToast,
    ]
  );

  // --- DANH MUC DUNG CHUNG: CA LAM VIEC / CHUC DANH / LOAI NGAY NGHI ---

  const createShiftCatalog = useCallback(
    async (payload: ShiftCatalogPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!sessionCapabilities.canManageCatalogs) {
        throw new Error('Chỉ Quản trị viên hoặc Quản lý chuỗi mới có quyền tạo Ca làm việc.');
      }
      const name = clampString(payload.name, 80);
      const code = clampString(payload.code, 40).toUpperCase();
      const startTime = validateTimeHHmm(payload.startTime, 'Giờ bắt đầu');
      const endTime = validateTimeHHmm(payload.endTime, 'Giờ kết thúc');
      const earlyCheckInMinutes = Math.max(0, Math.min(180, Math.round(Number(payload.earlyCheckInMinutes) || 0)));
      const lateGraceMinutes = Math.max(0, Math.min(180, Math.round(Number(payload.lateGraceMinutes) || 0)));
      const notes = clampString(payload.notes, 500);
      if (!name) throw new Error('Vui lòng nhập tên Ca làm việc.');
      const nameKey = normalizeStoreNameKey(name);
      if (shiftCatalogs.some((s) => normalizeStoreNameKey(s.name) === nameKey)) {
        throw new Error('Tên Ca làm việc này đã tồn tại.');
      }

      const id = `shc_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      try {
        await setDoc(doc(db, 'shiftCatalogs', id), {
          id,
          code,
          name,
          startTime,
          endTime,
          earlyCheckInMinutes,
          lateGraceMinutes,
          notes,
          isActive: payload.isActive !== false,
          createdBy: currentUser.id,
          createdByUid: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        void recordAuditLog({
          module: 'catalog',
          actionType: 'shift_catalog_create',
          targetType: 'shift_catalog',
          targetId: id,
          targetLabel: code ? `${code} · ${name}` : name,
          changes: [
            createAuditChange('name', 'Tên ca', '', name)!,
            createAuditChange('time', 'Khung giờ', '', `${startTime} – ${endTime}`)!,
          ],
          summary: `Tạo ca làm việc mẫu ${name} (${startTime} – ${endTime})`,
        });
        pushToast({
          title: 'Đã thêm Ca làm việc',
          message: `${name} (${startTime} – ${endTime}) đã sẵn sàng sử dụng.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `shiftCatalogs/${id}`);
      }
    },
    [firebaseUser, currentUser, sessionCapabilities.canManageCatalogs, shiftCatalogs, recordAuditLog, pushToast]
  );

  const updateShiftCatalog = useCallback(
    async (id: string, payload: ShiftCatalogPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(id, 'ID Ca làm việc');
      if (!sessionCapabilities.canManageCatalogs) {
        throw new Error('Chỉ Quản trị viên hoặc Quản lý chuỗi mới có quyền sửa Ca làm việc.');
      }
      const existing = shiftCatalogs.find((s) => s.id === id);
      if (!existing) throw new Error('Không tìm thấy Ca làm việc.');

      const name = clampString(payload.name, 80);
      const code = clampString(payload.code, 40).toUpperCase();
      const startTime = validateTimeHHmm(payload.startTime, 'Giờ bắt đầu');
      const endTime = validateTimeHHmm(payload.endTime, 'Giờ kết thúc');
      const earlyCheckInMinutes = Math.max(0, Math.min(180, Math.round(Number(payload.earlyCheckInMinutes) || 0)));
      const lateGraceMinutes = Math.max(0, Math.min(180, Math.round(Number(payload.lateGraceMinutes) || 0)));
      const notes = clampString(payload.notes, 500);
      if (!name) throw new Error('Tên Ca làm việc không được để trống.');
      const nameKey = normalizeStoreNameKey(name);
      if (shiftCatalogs.some((s) => s.id !== id && normalizeStoreNameKey(s.name) === nameKey)) {
        throw new Error('Tên Ca làm việc này đã tồn tại.');
      }

      try {
        await updateDoc(doc(db, 'shiftCatalogs', id), {
          code,
          name,
          startTime,
          endTime,
          earlyCheckInMinutes,
          lateGraceMinutes,
          notes,
          isActive: payload.isActive !== false,
          updatedAt: serverTimestamp(),
        });
        const changes = [
          createAuditChange('code', 'Mã ca', existing.code, code),
          createAuditChange('name', 'Tên ca', existing.name, name),
          createAuditChange('time', 'Khung giờ', `${existing.startTime} – ${existing.endTime}`, `${startTime} – ${endTime}`),
          createAuditChange('isActive', 'Trạng thái', existing.isActive ? 'Bật' : 'Tắt', payload.isActive !== false ? 'Bật' : 'Tắt'),
        ].filter((c): c is AuditLogChangeItem => Boolean(c));
        void recordAuditLog({
          module: 'catalog',
          actionType: 'shift_catalog_update',
          targetType: 'shift_catalog',
          targetId: id,
          targetLabel: code ? `${code} · ${name}` : name,
          changes,
          summary: `Cập nhật ca làm việc ${name} (${startTime} – ${endTime})`,
        });
        pushToast({
          title: 'Đã cập nhật Ca làm việc',
          message: `Thông tin ca ${name} đã được lưu.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `shiftCatalogs/${id}`);
      }
    },
    [firebaseUser, currentUser, sessionCapabilities.canManageCatalogs, shiftCatalogs, recordAuditLog, pushToast]
  );

  const toggleShiftCatalogActive = useCallback(
    async (id: string, isActive: boolean) => {
      assertValidId(id, 'ID Ca làm việc');
      if (!sessionCapabilities.canManageCatalogs) {
        throw new Error('Chỉ Quản trị viên hoặc Quản lý chuỗi mới có quyền bật/tắt Ca làm việc.');
      }
      const existing = shiftCatalogs.find((s) => s.id === id);
      try {
        await updateDoc(doc(db, 'shiftCatalogs', id), {
          isActive,
          updatedAt: serverTimestamp(),
        });
        void recordAuditLog({
          module: 'catalog',
          actionType: 'shift_catalog_toggle',
          targetType: 'shift_catalog',
          targetId: id,
          targetLabel: existing ? `${existing.code ? `${existing.code} · ` : ''}${existing.name}` : id,
          changes: [
            createAuditChange(
              'isActive',
              'Trạng thái',
              existing?.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
              isActive ? 'Đang hoạt động' : 'Tạm ngưng'
            )!,
          ],
          summary: `${isActive ? 'Kích hoạt' : 'Tạm ngưng'} ca làm việc ${existing?.name || id}`,
        });
        pushToast({
          title: isActive ? 'Đã bật Ca làm việc' : 'Đã tắt Ca làm việc',
          message: isActive ? 'Ca làm việc sẵn sàng sử dụng khi phân ca.' : 'Ca làm việc đã chuyển trạng thái tạm ngưng.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `shiftCatalogs/${id}`);
      }
    },
    [sessionCapabilities.canManageCatalogs, shiftCatalogs, recordAuditLog, pushToast]
  );

  const deleteShiftCatalog = useCallback(
    async (id: string) => {
      assertValidId(id, 'ID Ca làm việc');
      if (!sessionCapabilities.canManageCatalogs) {
        throw new Error('Chỉ Quản trị viên hoặc Quản lý chuỗi mới có quyền xóa Ca làm việc.');
      }
      const existing = shiftCatalogs.find((s) => s.id === id);
      try {
        await deleteDoc(doc(db, 'shiftCatalogs', id));
        void recordAuditLog({
          module: 'catalog',
          actionType: 'shift_catalog_delete',
          targetType: 'shift_catalog',
          targetId: id,
          targetLabel: existing?.name || id,
          changes: [createAuditChange('shiftCatalog', 'Ca làm việc', existing?.name || id, 'Đã xóa')!],
          summary: `Xóa ca làm việc ${existing?.name || id}`,
        });
        pushToast({
          title: 'Đã xóa Ca làm việc',
          message: 'Ca làm việc đã được gỡ khỏi danh mục.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `shiftCatalogs/${id}`);
      }
    },
    [sessionCapabilities.canManageCatalogs, shiftCatalogs, recordAuditLog, pushToast]
  );

  const createJobTitle = useCallback(
    async (payload: JobTitlePayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!sessionCapabilities.canManageCatalogs) {
        throw new Error('Chỉ Quản trị viên hoặc Quản lý chuỗi mới có quyền tạo Chức danh.');
      }
      const name = clampString(payload.name, 120);
      const code = clampString(payload.code, 40).toUpperCase();
      const notes = clampString(payload.notes, 500);
      if (!name) throw new Error('Vui lòng nhập tên Chức danh.');
      const nameKey = normalizeStoreNameKey(name);
      if (jobTitles.some((j) => normalizeStoreNameKey(j.name) === nameKey)) {
        throw new Error('Tên Chức danh này đã tồn tại.');
      }

      const id = `job_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      try {
        await setDoc(doc(db, 'jobTitles', id), {
          id,
          code,
          name,
          notes,
          isActive: payload.isActive !== false,
          createdBy: currentUser.id,
          createdByUid: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        void recordAuditLog({
          module: 'catalog',
          actionType: 'job_title_create',
          targetType: 'job_title',
          targetId: id,
          targetLabel: code ? `${code} · ${name}` : name,
          changes: [createAuditChange('name', 'Tên chức danh', '', name)!],
          summary: `Tạo chức danh ${name}`,
        });
        pushToast({
          title: 'Đã thêm Chức danh',
          message: `Chức danh "${name}" đã sẵn sàng gán cho nhân sự.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `jobTitles/${id}`);
      }
    },
    [firebaseUser, currentUser, sessionCapabilities.canManageCatalogs, jobTitles, recordAuditLog, pushToast]
  );

  const updateJobTitle = useCallback(
    async (id: string, payload: JobTitlePayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(id, 'ID Chức danh');
      if (!sessionCapabilities.canManageCatalogs) {
        throw new Error('Chỉ Quản trị viên hoặc Quản lý chuỗi mới có quyền sửa Chức danh.');
      }
      const existing = jobTitles.find((j) => j.id === id);
      if (!existing) throw new Error('Không tìm thấy Chức danh.');
      const name = clampString(payload.name, 120);
      const code = clampString(payload.code, 40).toUpperCase();
      const notes = clampString(payload.notes, 500);
      if (!name) throw new Error('Tên Chức danh không được để trống.');
      const nameKey = normalizeStoreNameKey(name);
      if (jobTitles.some((j) => j.id !== id && normalizeStoreNameKey(j.name) === nameKey)) {
        throw new Error('Tên Chức danh này đã tồn tại.');
      }

      try {
        await updateDoc(doc(db, 'jobTitles', id), {
          code,
          name,
          notes,
          isActive: payload.isActive !== false,
          updatedAt: serverTimestamp(),
        });
        const changes = [
          createAuditChange('code', 'Mã chức danh', existing.code, code),
          createAuditChange('name', 'Tên chức danh', existing.name, name),
          createAuditChange('notes', 'Ghi chú', existing.notes, notes),
          createAuditChange('isActive', 'Trạng thái', existing.isActive ? 'Bật' : 'Tắt', payload.isActive !== false ? 'Bật' : 'Tắt'),
        ].filter((c): c is AuditLogChangeItem => Boolean(c));
        void recordAuditLog({
          module: 'catalog',
          actionType: 'job_title_update',
          targetType: 'job_title',
          targetId: id,
          targetLabel: code ? `${code} · ${name}` : name,
          changes,
          summary: `Cập nhật chức danh ${name}`,
        });
        pushToast({
          title: 'Đã cập nhật Chức danh',
          message: `Thông tin chức danh "${name}" đã được lưu.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `jobTitles/${id}`);
      }
    },
    [firebaseUser, currentUser, sessionCapabilities.canManageCatalogs, jobTitles, recordAuditLog, pushToast]
  );

  const toggleJobTitleActive = useCallback(
    async (id: string, isActive: boolean) => {
      assertValidId(id, 'ID Chức danh');
      if (!sessionCapabilities.canManageCatalogs) {
        throw new Error('Chỉ Quản trị viên hoặc Quản lý chuỗi mới có quyền bật/tắt Chức danh.');
      }
      const existing = jobTitles.find((j) => j.id === id);
      try {
        await updateDoc(doc(db, 'jobTitles', id), {
          isActive,
          updatedAt: serverTimestamp(),
        });
        void recordAuditLog({
          module: 'catalog',
          actionType: 'job_title_toggle',
          targetType: 'job_title',
          targetId: id,
          targetLabel: existing?.name || id,
          changes: [
            createAuditChange(
              'isActive',
              'Trạng thái',
              existing?.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
              isActive ? 'Đang hoạt động' : 'Tạm ngưng'
            )!,
          ],
          summary: `${isActive ? 'Kích hoạt' : 'Tạm ngưng'} chức danh ${existing?.name || id}`,
        });
        pushToast({
          title: isActive ? 'Đã bật Chức danh' : 'Đã tắt Chức danh',
          message: isActive ? 'Chức danh sẵn sàng gán trong hồ sơ nhân sự.' : 'Chức danh đã chuyển trạng thái tạm ngưng.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `jobTitles/${id}`);
      }
    },
    [sessionCapabilities.canManageCatalogs, jobTitles, recordAuditLog, pushToast]
  );

  const deleteJobTitle = useCallback(
    async (id: string) => {
      assertValidId(id, 'ID Chức danh');
      if (!sessionCapabilities.canManageCatalogs) {
        throw new Error('Chỉ Quản trị viên hoặc Quản lý chuỗi mới có quyền xóa Chức danh.');
      }
      const existing = jobTitles.find((j) => j.id === id);
      if (staffProfilesRaw.some((u) => u.jobTitleId === id)) {
        throw new Error('Chức danh đang được gán cho nhân sự. Vui lòng đổi chức danh nhân sự hoặc chọn Tắt thay vì xóa.');
      }
      try {
        await deleteDoc(doc(db, 'jobTitles', id));
        void recordAuditLog({
          module: 'catalog',
          actionType: 'job_title_delete',
          targetType: 'job_title',
          targetId: id,
          targetLabel: existing?.name || id,
          changes: [createAuditChange('jobTitle', 'Chức danh', existing?.name || id, 'Đã xóa')!],
          summary: `Xóa chức danh ${existing?.name || id}`,
        });
        pushToast({
          title: 'Đã xóa Chức danh',
          message: 'Chức danh đã được gỡ khỏi danh mục.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `jobTitles/${id}`);
      }
    },
    [sessionCapabilities.canManageCatalogs, jobTitles, staffProfilesRaw, recordAuditLog, pushToast]
  );

  const createLeaveType = useCallback(
    async (payload: LeaveTypePayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!sessionCapabilities.canManageCatalogs) {
        throw new Error('Chỉ Quản trị viên hoặc Quản lý chuỗi mới có quyền tạo Loại ngày nghỉ.');
      }
      const name = clampString(payload.name, 120);
      const code = clampString(payload.code, 40).toUpperCase();
      const notes = clampString(payload.notes, 500);
      const isPaid = Boolean(payload.isPaid);
      if (!name) throw new Error('Vui lòng nhập tên Loại ngày nghỉ.');
      const nameKey = normalizeStoreNameKey(name);
      if (leaveTypes.some((lt) => normalizeStoreNameKey(lt.name) === nameKey)) {
        throw new Error('Tên Loại ngày nghỉ này đã tồn tại.');
      }

      const id = `lvt_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      try {
        await setDoc(doc(db, 'leaveTypes', id), {
          id,
          code,
          name,
          isPaid,
          notes,
          isActive: payload.isActive !== false,
          createdBy: currentUser.id,
          createdByUid: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        void recordAuditLog({
          module: 'catalog',
          actionType: 'leave_type_create',
          targetType: 'leave_type',
          targetId: id,
          targetLabel: code ? `${code} · ${name}` : name,
          changes: [
            createAuditChange('name', 'Loại ngày nghỉ', '', name)!,
            createAuditChange('isPaid', 'Hưởng lương', '', isPaid ? 'Có lương' : 'Không lương')!,
          ],
          summary: `Tạo loại ngày nghỉ ${name}`,
        });
        pushToast({
          title: 'Đã thêm Loại ngày nghỉ',
          message: `"${name}" đã sẵn sàng sử dụng khi báo lịch off.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `leaveTypes/${id}`);
      }
    },
    [firebaseUser, currentUser, sessionCapabilities.canManageCatalogs, leaveTypes, recordAuditLog, pushToast]
  );

  const updateLeaveType = useCallback(
    async (id: string, payload: LeaveTypePayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(id, 'ID Loại ngày nghỉ');
      if (!sessionCapabilities.canManageCatalogs) {
        throw new Error('Chỉ Quản trị viên hoặc Quản lý chuỗi mới có quyền sửa Loại ngày nghỉ.');
      }
      const existing = leaveTypes.find((lt) => lt.id === id);
      if (!existing) throw new Error('Không tìm thấy Loại ngày nghỉ.');
      const name = clampString(payload.name, 120);
      const code = clampString(payload.code, 40).toUpperCase();
      const notes = clampString(payload.notes, 500);
      const isPaid = Boolean(payload.isPaid);
      if (!name) throw new Error('Tên Loại ngày nghỉ không được để trống.');
      const nameKey = normalizeStoreNameKey(name);
      if (leaveTypes.some((lt) => lt.id !== id && normalizeStoreNameKey(lt.name) === nameKey)) {
        throw new Error('Tên Loại ngày nghỉ này đã tồn tại.');
      }

      try {
        await updateDoc(doc(db, 'leaveTypes', id), {
          code,
          name,
          isPaid,
          notes,
          isActive: payload.isActive !== false,
          updatedAt: serverTimestamp(),
        });
        const changes = [
          createAuditChange('code', 'Mã loại', existing.code, code),
          createAuditChange('name', 'Loại ngày nghỉ', existing.name, name),
          createAuditChange('isPaid', 'Hưởng lương', existing.isPaid ? 'Có lương' : 'Không lương', isPaid ? 'Có lương' : 'Không lương'),
          createAuditChange('notes', 'Ghi chú', existing.notes, notes),
          createAuditChange('isActive', 'Trạng thái', existing.isActive ? 'Bật' : 'Tắt', payload.isActive !== false ? 'Bật' : 'Tắt'),
        ].filter((c): c is AuditLogChangeItem => Boolean(c));
        void recordAuditLog({
          module: 'catalog',
          actionType: 'leave_type_update',
          targetType: 'leave_type',
          targetId: id,
          targetLabel: code ? `${code} · ${name}` : name,
          changes,
          summary: `Cập nhật loại ngày nghỉ ${name}`,
        });
        pushToast({
          title: 'Đã cập nhật Loại ngày nghỉ',
          message: `Thông tin "${name}" đã được lưu.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `leaveTypes/${id}`);
      }
    },
    [firebaseUser, currentUser, sessionCapabilities.canManageCatalogs, leaveTypes, recordAuditLog, pushToast]
  );

  const toggleLeaveTypeActive = useCallback(
    async (id: string, isActive: boolean) => {
      assertValidId(id, 'ID Loại ngày nghỉ');
      if (!sessionCapabilities.canManageCatalogs) {
        throw new Error('Chỉ Quản trị viên hoặc Quản lý chuỗi mới có quyền bật/tắt Loại ngày nghỉ.');
      }
      const existing = leaveTypes.find((lt) => lt.id === id);
      try {
        await updateDoc(doc(db, 'leaveTypes', id), {
          isActive,
          updatedAt: serverTimestamp(),
        });
        void recordAuditLog({
          module: 'catalog',
          actionType: 'leave_type_toggle',
          targetType: 'leave_type',
          targetId: id,
          targetLabel: existing?.name || id,
          changes: [
            createAuditChange(
              'isActive',
              'Trạng thái',
              existing?.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
              isActive ? 'Đang hoạt động' : 'Tạm ngưng'
            )!,
          ],
          summary: `${isActive ? 'Kích hoạt' : 'Tạm ngưng'} loại ngày nghỉ ${existing?.name || id}`,
        });
        pushToast({
          title: isActive ? 'Đã bật Loại ngày nghỉ' : 'Đã tắt Loại ngày nghỉ',
          message: isActive ? 'Loại ngày nghỉ sẵn sàng chọn khi báo off.' : 'Loại ngày nghỉ đã chuyển trạng thái tạm ngưng.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `leaveTypes/${id}`);
      }
    },
    [sessionCapabilities.canManageCatalogs, leaveTypes, recordAuditLog, pushToast]
  );

  const deleteLeaveType = useCallback(
    async (id: string) => {
      assertValidId(id, 'ID Loại ngày nghỉ');
      if (!sessionCapabilities.canManageCatalogs) {
        throw new Error('Chỉ Quản trị viên hoặc Quản lý chuỗi mới có quyền xóa Loại ngày nghỉ.');
      }
      const existing = leaveTypes.find((lt) => lt.id === id);
      if (dayOffs.some((d) => d.leaveTypeId === id)) {
        throw new Error('Loại ngày nghỉ này đang được gắn với dữ liệu lịch off. Vui lòng chọn Tắt thay vì xóa.');
      }
      try {
        await deleteDoc(doc(db, 'leaveTypes', id));
        void recordAuditLog({
          module: 'catalog',
          actionType: 'leave_type_delete',
          targetType: 'leave_type',
          targetId: id,
          targetLabel: existing?.name || id,
          changes: [createAuditChange('leaveType', 'Loại ngày nghỉ', existing?.name || id, 'Đã xóa')!],
          summary: `Xóa loại ngày nghỉ ${existing?.name || id}`,
        });
        pushToast({
          title: 'Đã xóa Loại ngày nghỉ',
          message: 'Loại ngày nghỉ đã được gỡ khỏi danh mục.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `leaveTypes/${id}`);
      }
    },
    [sessionCapabilities.canManageCatalogs, leaveTypes, dayOffs, recordAuditLog, pushToast]
  );

  // --- QUAY TAKEAWAY CRUD & ATTENDANCE ---

  const resolveKioskScopedManagerUids = useCallback(
    (kioskId: string, overrideStoreId?: string): string[] => {
      const storeId =
        overrideStoreId !== undefined
          ? overrideStoreId
          : resolveStoreIdForLocation(kioskId, takeawayKiosks);
      const uids = staffProfilesRaw
        .filter(
          (p) =>
            p.isActive &&
            p.linkedUid &&
            (hasGlobalTakeawayAccessRole(p.role) ||
              ((p.role === 'chain_manager' || p.role === 'store_manager' || p.role === 'shop_manager') &&
                (p.assignedKioskIds.includes(kioskId) ||
                  (storeId !== '' && p.assignedStoreIds.includes(storeId)))))
        )
        .map((p) => p.linkedUid);
      if (firebaseUser?.uid) uids.push(firebaseUser.uid);
      return boundTeamUids(uids);
    },
    [staffProfilesRaw, takeawayKiosks, firebaseUser?.uid]
  );

  const resolveKioskScopedViewerUids = useCallback(
    (kioskId: string, overrideStoreId?: string): string[] => {
      const storeId =
        overrideStoreId !== undefined
          ? overrideStoreId
          : resolveStoreIdForLocation(kioskId, takeawayKiosks);
      const uids = staffProfilesRaw
        .filter(
          (p) =>
            p.isActive &&
            p.linkedUid &&
            (!(p.role === 'chain_manager' || p.role === 'store_manager' || p.role === 'shop_manager') ||
              p.assignedKioskIds.includes(kioskId) ||
              (storeId !== '' && p.assignedStoreIds.includes(storeId)))
        )
        .map((p) => p.linkedUid);
      if (firebaseUser?.uid) uids.push(firebaseUser.uid);
      return boundTeamUids(uids);
    },
    [staffProfilesRaw, takeawayKiosks, firebaseUser?.uid]
  );

  const isAssignedStoreManagerForKiosk = useCallback(
    (kioskId: string): boolean => {
      if (
        sessionCapabilities.role !== 'chain_manager' &&
        sessionCapabilities.role !== 'store_manager' &&
        sessionCapabilities.role !== 'shop_manager'
      ) {
        return false;
      }
      if (sessionCapabilities.assignedKioskIds.includes(kioskId)) return true;
      const kioskStoreId = resolveStoreIdForLocation(kioskId, takeawayKiosks);
      return Boolean(
        kioskStoreId && sessionCapabilities.assignedStoreIds?.includes(kioskStoreId)
      );
    },
    [
      sessionCapabilities.role,
      sessionCapabilities.assignedKioskIds,
      sessionCapabilities.assignedStoreIds,
      takeawayKiosks,
    ]
  );

  const createKiosk = useCallback(
    async (payload: TakeawayKioskPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      const isCatalogMgr = sessionCapabilities.canManageCatalogs;
      const isGlobalTakeaway = sessionCapabilities.canManageTakeawayChain;
      const isScopedChainMgr =
        sessionCapabilities.role === 'chain_manager' &&
        (sessionCapabilities.assignedStoreIds?.length ?? 0) > 0;
      if (!isCatalogMgr && !isGlobalTakeaway && !isScopedChainMgr) {
        throw new Error('Chỉ Quản trị viên, Quản lý chuỗi hoặc Owner mới có thể tạo quầy takeaway mới.');
      }

      const storeId = clampString(payload.storeId || '', 128);
      if (!isCatalogMgr && !isGlobalTakeaway && isScopedChainMgr) {
        if (!storeId || !sessionCapabilities.assignedStoreIds?.includes(storeId)) {
          throw new Error('Quản lý chuỗi chỉ được tạo quầy thuộc Cửa hàng trong phạm vi quản lý của mình.');
        }
      }
      const code = clampString(payload.code, 40).toUpperCase();
      const name = clampString(payload.name, 160);
      const address = clampString(payload.address, 400);
      const lat = clampCoord(payload.lat, -90, 90);
      const lng = clampCoord(payload.lng, -180, 180);
      const safeInputMapsUrl = sanitizeSafeHttpUrl(payload.mapsUrl, 1000);
      const mapsUrl =
        safeInputMapsUrl ||
        (lat !== null && lng !== null ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : '');
      const radiusMeters = clampRadiusMeters(payload.radiusMeters);
      const checkInNotice = clampString(payload.checkInNotice, 1500);
      const shiftTemplates = sanitizeShiftTemplates(payload.shiftTemplates);

      if (!code || !name || !address || shiftTemplates.length === 0) {
        throw new Error('Vui lòng nhập mã quầy, tên quầy, địa chỉ và ít nhất 1 khung giờ ca.');
      }

      const kioskId = `ksk_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const managerUids = resolveKioskScopedManagerUids(kioskId, storeId);
      const viewerUids = resolveKioskScopedViewerUids(kioskId, storeId);
      const qrToken = sanitizeQrToken(payload.qrToken) || generateQrToken(code || 'QR');
      const qrRotatedAt = new Date().toISOString();
      const requireQrCheckIn = payload.requireQrCheckIn !== false;

      try {
        await setDoc(doc(db, 'takeawayKiosks', kioskId), {
          id: kioskId,
          storeId,
          code,
          name,
          address,
          lat,
          lng,
          mapsUrl,
          radiusMeters,
          checkInNotice,
          shiftTemplates,
          qrToken,
          qrRotatedAt,
          requireQrCheckIn,
          isActive: payload.isActive !== false,
          createdBy: currentUser.id,
          createdByUid: firebaseUser.uid,
          managerUids,
          viewerUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (sessionCapabilities.canManageUsers) {
          await syncTeamUidsEverywhere().catch(() => {});
        }
        const kioskCreateChanges = [
          storeId ? createAuditChange('storeId', 'Thuộc Đơn vị', '', storeNameMap.get(storeId) || storeId) : null,
          createAuditChange('address', 'Địa chỉ', '', address),
          createAuditChange('radiusMeters', 'Bán kính GPS', '', `${radiusMeters}m`),
          createAuditChange(
            'shiftTemplates',
            'Khung ca mẫu',
            '',
            shiftTemplates.map((t) => `${t.name} (${t.startTime}-${t.endTime})`).join(', ')
          ),
        ].filter((c): c is AuditLogChangeItem => Boolean(c));

        void recordAuditLog({
          module: 'takeaway',
          actionType: 'kiosk_create',
          targetType: 'kiosk',
          targetId: kioskId,
          kioskId,
          storeId: storeId || undefined,
          targetLabel: `${code} · ${name}`,
          changes: kioskCreateChanges,
          summary: `Tạo quầy Takeaway ${code} — ${name} (bán kính ${radiusMeters}m)`,
        });
        pushToast({
          title: 'Đã tạo quầy takeaway mới',
          message: `${code} — ${name} đã sẵn sàng xếp ca & chấm công GPS.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `takeawayKiosks/${kioskId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canManageCatalogs,
      sessionCapabilities.canManageTakeawayChain,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.canManageUsers,
      storeNameMap,
      resolveKioskScopedManagerUids,
      resolveKioskScopedViewerUids,
      syncTeamUidsEverywhere,
      recordAuditLog,
      pushToast,
    ]
  );

  const updateKiosk = useCallback(
    async (id: string, payload: TakeawayKioskPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(id, 'ID quầy');
      const isCatalogMgr = sessionCapabilities.canManageCatalogs;
      const isGlobalTakeaway = sessionCapabilities.canManageTakeawayChain;
      const isAssignedMgr = isAssignedStoreManagerForKiosk(id);
      if (!isCatalogMgr && !isGlobalTakeaway && !isAssignedMgr) {
        throw new Error('Bạn không có quyền chỉnh sửa cấu hình quầy này.');
      }

      const existingKiosk = takeawayKiosks.find((k) => k.id === id);
      const canEditStore = isCatalogMgr || isGlobalTakeaway || sessionCapabilities.role === 'chain_manager';
      const nextStoreId = canEditStore
        ? clampString(payload.storeId ?? existingKiosk?.storeId ?? '', 128)
        : existingKiosk?.storeId || '';
      if (!isCatalogMgr && !isGlobalTakeaway && sessionCapabilities.role === 'chain_manager') {
        if (!nextStoreId || !sessionCapabilities.assignedStoreIds?.includes(nextStoreId)) {
          throw new Error('Quản lý chuỗi chỉ được gán quầy vào Cửa hàng thuộc phạm vi của mình.');
        }
      }
      const code = clampString(payload.code, 40).toUpperCase();
      const name = clampString(payload.name, 160);
      const address = clampString(payload.address, 400);
      const lat = clampCoord(payload.lat, -90, 90);
      const lng = clampCoord(payload.lng, -180, 180);
      const safeInputMapsUrl = sanitizeSafeHttpUrl(payload.mapsUrl, 1000);
      const mapsUrl =
        safeInputMapsUrl ||
        (lat !== null && lng !== null ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : '');
      const radiusMeters = clampRadiusMeters(payload.radiusMeters);
      const checkInNotice = clampString(payload.checkInNotice, 1500);
      const shiftTemplates = sanitizeShiftTemplates(payload.shiftTemplates);

      if (!code || !name || !address || shiftTemplates.length === 0) {
        throw new Error('Vui lòng nhập đầy đủ thông tin quầy và ít nhất 1 khung giờ ca.');
      }

      const nextQrToken =
        sanitizeQrToken(payload.qrToken) || existingKiosk?.qrToken || generateQrToken(code || 'QR');
      const nextQrRotatedAt =
        payload.qrRotatedAt || existingKiosk?.qrRotatedAt || new Date().toISOString();
      const nextRequireQrCheckIn =
        typeof payload.requireQrCheckIn === 'boolean'
          ? payload.requireQrCheckIn
          : existingKiosk?.requireQrCheckIn === true;

      try {
        await updateDoc(doc(db, 'takeawayKiosks', id), {
          code,
          name,
          address,
          lat,
          lng,
          mapsUrl,
          radiusMeters,
          checkInNotice,
          shiftTemplates,
          qrToken: nextQrToken,
          qrRotatedAt: nextQrRotatedAt,
          requireQrCheckIn: nextRequireQrCheckIn,
          isActive: payload.isActive !== false,
          ...(canEditStore
            ? {
                storeId: nextStoreId,
                managerUids: resolveKioskScopedManagerUids(id, nextStoreId),
                viewerUids: resolveKioskScopedViewerUids(id, nextStoreId),
              }
            : {}),
          updatedAt: serverTimestamp(),
        });
        if (canEditStore && (existingKiosk?.storeId || '') !== nextStoreId && sessionCapabilities.canManageUsers) {
          await syncTeamUidsEverywhere().catch(() => {});
        }
        const kioskChanges = existingKiosk
          ? computeKioskChanges(
              existingKiosk,
              {
                storeId: nextStoreId,
                code,
                name,
                address,
                radiusMeters,
                checkInNotice,
                shiftTemplates,
                isActive: payload.isActive !== false,
              },
              storeNameMap
            )
          : [];
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'kiosk_update',
          targetType: 'kiosk',
          targetId: id,
          kioskId: id,
          storeId: nextStoreId || undefined,
          targetLabel: `${code} · ${name}`,
          changes: kioskChanges,
          summary:
            kioskChanges.length > 0
              ? `Cập nhật quầy ${name}: thay đổi ${kioskChanges.map((c) => c.label.toLowerCase()).join(', ')}`
              : `Cập nhật cấu hình quầy ${name} (bán kính ${radiusMeters}m)`,
        });
        pushToast({
          title: 'Đã cập nhật quầy takeaway',
          message: `Cấu hình điểm bán ${name} (${radiusMeters}m) đã được lưu.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `takeawayKiosks/${id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canManageCatalogs,
      sessionCapabilities.canManageTakeawayChain,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.canManageUsers,
      isAssignedStoreManagerForKiosk,
      takeawayKiosks,
      storeNameMap,
      resolveKioskScopedManagerUids,
      resolveKioskScopedViewerUids,
      syncTeamUidsEverywhere,
      recordAuditLog,
      pushToast,
    ]
  );

  const toggleKioskActive = useCallback(
    async (id: string, isActive: boolean) => {
      assertValidId(id, 'ID quầy');
      const isCatalogMgr = sessionCapabilities.canManageCatalogs;
      const isChainOp = sessionCapabilities.canManageTakeawayChain;
      const isAssignedStoreMgr = isAssignedStoreManagerForKiosk(id);
      if (!isCatalogMgr && !isChainOp && !isAssignedStoreMgr) {
        throw new Error('Bạn không có quyền thay đổi trạng thái quầy này.');
      }
      const existingKiosk = takeawayKiosks.find((k) => k.id === id);
      try {
        await updateDoc(doc(db, 'takeawayKiosks', id), {
          isActive,
          updatedAt: serverTimestamp(),
        });
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'kiosk_toggle',
          targetType: 'kiosk',
          targetId: id,
          kioskId: id,
          storeId: existingKiosk?.storeId || undefined,
          targetLabel: existingKiosk ? `${existingKiosk.code} · ${existingKiosk.name}` : id,
          changes: [
            createAuditChange(
              'isActive',
              'Trạng thái quầy',
              existingKiosk?.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
              isActive ? 'Đang hoạt động' : 'Tạm ngưng'
            )!,
          ],
          summary: `${isActive ? 'Mở hoạt động lại' : 'Tạm ngưng'} quầy ${existingKiosk?.name || id}`,
        });
        pushToast({
          title: isActive ? 'Đã mở hoạt động quầy' : 'Đã tạm ngưng quầy',
          message: isActive ? 'Nhân sự có thể được xếp ca tại quầy này.' : 'Quầy đã chuyển sang trạng thái tạm ngưng.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `takeawayKiosks/${id}`);
      }
    },
    [
      sessionCapabilities.canManageCatalogs,
      sessionCapabilities.canManageTakeawayChain,
      isAssignedStoreManagerForKiosk,
      takeawayKiosks,
      recordAuditLog,
      pushToast,
    ]
  );

  const assertPayrollPeriodUnlockedForDate = useCallback(
    (
      workDate: string,
      storeId?: string | null,
      kioskId?: string | null,
      actionLabel = 'thao tác này'
    ) => {
      const check = isDateInLockedPayrollPeriod({
        periods: payrollPeriods,
        workDate,
        storeId,
        kioskId,
        kiosks: takeawayKiosks,
      });
      if (check.locked) {
        const unitText =
          check.storeId === 'unassigned'
            ? 'Nhân sự chưa gán đơn vị'
            : storeNameMap.get(check.storeId) || check.storeId;
        throw new Error(
          `Kỳ lương tháng ${check.targetMonth} của ${unitText} đã được chốt chính thức. Không thể ${actionLabel}; vui lòng mở khóa kỳ lương nếu cần điều chỉnh.`
        );
      }
    },
    [payrollPeriods, takeawayKiosks, storeNameMap]
  );

  const assertPayrollPeriodUnlockedForMonth = useCallback(
    (targetMonth: string, storeId?: string | null, actionLabel = 'thao tác này') => {
      if (
        isPayrollPeriodLockedForMonthAndStore({
          periods: payrollPeriods,
          targetMonth,
          storeId,
        })
      ) {
        const normStore = normalizePayrollPeriodStoreId(storeId);
        const unitText =
          normStore === 'unassigned'
            ? 'Nhân sự chưa gán đơn vị'
            : storeNameMap.get(normStore) || normStore;
        throw new Error(
          `Kỳ lương tháng ${targetMonth} của ${unitText} đã được chốt chính thức. Không thể ${actionLabel}; vui lòng mở khóa kỳ lương nếu cần điều chỉnh.`
        );
      }
    },
    [payrollPeriods, storeNameMap]
  );

  const createKioskShifts = useCallback(
    async (payload: KioskShiftPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(payload.kioskId, 'ID quầy');
      const isChainOp = sessionCapabilities.canManageTakeawayChain;
      const isAssignedStoreMgr = isAssignedStoreManagerForKiosk(payload.kioskId);
      if (!isChainOp && !isAssignedStoreMgr) {
        throw new Error('Bạn không có quyền xếp ca cho điểm làm việc này.');
      }

      const kiosk = unifiedWorkLocations.find((k) => k.id === payload.kioskId);
      if (!kiosk) throw new Error('Không tìm thấy thông tin điểm làm việc.');
      const template =
        kiosk.shiftTemplates.find((t) => t.id === payload.shiftTemplateId) ||
        shiftCatalogs.find((sc) => sc.isActive && sc.id === payload.shiftTemplateId);
      if (!template) throw new Error('Vui lòng chọn khung giờ ca hợp lệ.');

      const userIds = Array.from(new Set(payload.userIds.filter(Boolean)));
      const workDates = Array.from(new Set(payload.workDates.map((d) => validateDateYMD(d)))).sort();
      const notes = clampString(payload.notes, 500);
      if (userIds.length === 0 || workDates.length === 0) {
        throw new Error('Vui lòng chọn ít nhất 1 nhân sự và 1 ngày làm việc.');
      }
      for (const workDate of workDates) {
        assertPayrollPeriodUnlockedForDate(
          workDate,
          kiosk.storeId,
          kiosk.id,
          'xếp ca mới vào tháng đã chốt'
        );
      }

      const staffLookup = new Map(staffProfilesRaw.map((u) => [u.id, u]));
      const ops: Array<(batch: WriteBatch) => void> = [];
      const userDatesNotif = new Map<string, string[]>();

      for (const userId of userIds) {
        const staff = staffLookup.get(userId);
        if (!staff) continue;
        if (
          !canActorInterveneAttendance({
            actorUserId: currentUser.id,
            actorUid: firebaseUser.uid,
            actorRole: sessionCapabilities.role,
            actorStoreId: currentUser.storeId,
            actorDepartment: currentUser.department,
            actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
            actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
            target: staff,
            kioskStoreId: kiosk.storeId,
          })
        ) {
          throw new Error(
            `Bạn chỉ được xếp ca và can thiệp chấm công cho nhân viên thuộc quyền quản lý trực tiếp (${staff.internalName}).`
          );
        }
        const managerUids = computeDirectManagerUidsForTarget(staff, undefined, kiosk.storeId);
        for (const workDate of workDates) {
          const alreadyExists = kioskShifts.some(
            (s) =>
              s.status === 'scheduled' &&
              s.kioskId === kiosk.id &&
              s.userId === userId &&
              s.workDate === workDate &&
              s.shiftTemplateId === template.id
          );
          if (alreadyExists) continue;

          const shiftId = `ksh_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'kioskShifts', shiftId), {
              id: shiftId,
              kioskId: kiosk.id,
              storeId: kiosk.storeId || '',
              userId,
              assigneeUid: staff.linkedUid || '',
              workDate,
              shiftTemplateId: template.id,
              shiftName: template.name,
              startTime: template.startTime,
              endTime: template.endTime,
              earlyCheckInMinutes: template.earlyCheckInMinutes,
              lateGraceMinutes: template.lateGraceMinutes,
              status: 'scheduled',
              notes,
              createdBy: currentUser.id,
              createdByUid: firebaseUser.uid,
              managerUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          const dates = userDatesNotif.get(userId) || [];
          dates.push(workDate);
          userDatesNotif.set(userId, dates);
        }
      }

      if (ops.length === 0) {
        pushToast({
          title: 'Không có ca mới nào được thêm',
          message: 'Nhân sự đã được xếp đúng ca và ngày này trước đó.',
          tone: 'info',
        });
        return;
      }

      const pushPayloads: Array<{ userId: string; title: string; body: string }> = [];
      for (const [recipientId, dates] of userDatesNotif.entries()) {
        const staff = staffLookup.get(recipientId);
        const dateListText = dates.map((d) => formatDisplayDate(d)).join(', ');
        const title = clampString(`Ca làm mới: ${kiosk.name}`, 200);
        const body = clampString(
          `Bạn được xếp ${template.name} (${template.startTime}–${template.endTime}) tại ${kiosk.name} (${dates.length} ngày: ${dateListText}).`,
          1000
        );
        const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
        ops.push((batch) =>
          batch.set(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientUserId: recipientId,
            recipientUid: staff?.linkedUid || '',
            actorUserId: currentUser.id,
            actorUid: firebaseUser.uid,
            openingId: '',
            kioskId: kiosk.id,
            type: 'kiosk_shift_assigned',
            title,
            message: body,
            requiresConfirmation: false,
            isRead: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        pushPayloads.push({ userId: recipientId, title, body });
      }

      const createdShiftsCount = ops.length - userDatesNotif.size;
      const assignedStaffNames = Array.from(userDatesNotif.keys())
        .map((uid) => staffLookup.get(uid)?.internalName || uid)
        .join(', ');

      try {
        await commitInChunks(ops);
        for (const p of pushPayloads) {
          dispatchPush([p.userId], p.title, p.body, undefined, false, kiosk.id);
        }
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'kiosk_shift_create',
          targetType: 'kiosk_shift',
          targetId: kiosk.id,
          kioskId: kiosk.id,
          storeId: kiosk.storeId || undefined,
          targetLabel: `${kiosk.code} · ${kiosk.name}`,
          changes: [
            createAuditChange(
              'shift',
              'Ca làm việc',
              '',
              `${template.name} (${template.startTime}–${template.endTime})`
            )!,
            createAuditChange('staff', 'Nhân sự', '', assignedStaffNames)!,
            createAuditChange('dates', 'Ngày xếp ca', '', formatDateRunsSummary(workDates, true))!,
          ],
          summary: `Xếp ${createdShiftsCount} ${template.name} (${template.startTime}–${template.endTime}) tại ${kiosk.name} cho ${assignedStaffNames}`,
        });
        pushToast({
          title: 'Đã xếp ca quầy takeaway',
          message: `Đã phân công ${createdShiftsCount} ca làm tại ${kiosk.name}.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `kioskShifts/${kiosk.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canManageTakeawayChain,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      isAssignedStoreManagerForKiosk,
      unifiedWorkLocations,
      shiftCatalogs,
      staffProfilesRaw,
      kioskShifts,
      computeDirectManagerUidsForTarget,
      dispatchPush,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const checkInOpeningAssignment = useCallback(
    async (input: {
      assignmentId: string;
      lat: number | null;
      lng: number | null;
      note?: string;
    }) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!isSelfAttendanceRole(sessionCapabilities.role)) {
        throw new Error('Chỉ vai trò Nhân viên mới thực hiện chấm công cá nhân.');
      }
      assertValidId(input.assignmentId, 'ID phân công khai trương');

      const asg = assignments.find((a) => a.id === input.assignmentId);
      if (!asg || asg.confirmationStatus === 'busy') {
        throw new Error('Không tìm thấy phân công khai trương đang hoạt động.');
      }
      const actorStaffId = !isRoleSimulationActive && myStaffId ? myStaffId : currentUser.id;
      if (asg.userId !== actorStaffId) {
        throw new Error('Bạn chỉ có thể chấm công cho lịch khai trương của chính mình.');
      }
      const opening = openings.find((o) => o.id === asg.openingId);
      if (!opening || opening.status !== 'active') {
        throw new Error('Sự kiện khai trương này đã bị hủy hoặc không tồn tại.');
      }
      if (openingAttendances.some((a) => a.assignmentId === asg.id)) {
        throw new Error('Ca khai trương này đã được Check-in trước đó.');
      }

      const storeId = resolveEffectiveUserStoreIds(currentUser)[0] || '';
      assertPayrollPeriodUnlockedForDate(
        asg.workDate,
        storeId,
        '',
        'check-in lịch khai trương trong tháng đã chốt'
      );

      const times = getOpeningSessionTimes(asg.session);
      const hasCoords = opening.lat !== null && opening.lng !== null;
      const userLat = clampCoord(input.lat, -90, 90);
      const userLng = clampCoord(input.lng, -180, 180);
      const gpsEval = hasCoords
        ? evaluateGpsRadius({
            kioskLat: opening.lat,
            kioskLng: opening.lng,
            radiusMeters: DEFAULT_OPENING_RADIUS_METERS,
            userLat,
            userLng,
            targetLabel: 'điểm khai trương',
          })
        : {
            status: 'kiosk_no_coords' as const,
            distanceMeters: null,
            radiusMeters: DEFAULT_OPENING_RADIUS_METERS,
            gpsWarning: false,
            warningMessage: '',
          };

      const timing = evaluateCheckInTiming({
        workDate: asg.workDate,
        startTime: times.startTime,
        earlyCheckInMinutes: 30,
        lateGraceMinutes: 10,
      });

      const attendanceId = `oa_${asg.id}`;
      const managerUids = computeDirectManagerUidsForTarget(currentUser, undefined, storeId);
      const boundedDistance =
        gpsEval.distanceMeters !== null
          ? Math.min(10_000_000, Math.max(0, Math.round(gpsEval.distanceMeters)))
          : null;
      const shiftName = clampString(`Khai trương · ${sessionLabel(asg.session)}`, 80);
      const opLabel = opening.locationName || opening.customerName || 'Điểm khai trương';

      try {
        await setDoc(doc(db, 'openingAttendances', attendanceId), {
          id: attendanceId,
          openingId: opening.id,
          assignmentId: asg.id,
          userId: actorStaffId,
          userUid: firebaseUser.uid,
          storeId,
          workDate: asg.workDate,
          session: asg.session,
          shiftName,
          expectedStartTime: times.startTime,
          expectedEndTime: times.endTime,
          checkInAt: serverTimestamp(),
          checkInLat: userLat,
          checkInLng: userLng,
          checkInDistanceMeters: boundedDistance,
          checkInGpsWarning: gpsEval.gpsWarning,
          checkInStatus: timing.status,
          checkInNote: clampString(input.note || '', 300),
          checkOutAt: null,
          checkOutLat: null,
          checkOutLng: null,
          checkOutDistanceMeters: null,
          checkOutGpsWarning: false,
          checkOutStatus: null,
          checkOutNote: '',
          gpsMode: hasCoords ? 'checked' : 'no_coords',
          sourceType: 'opening_gps',
          managerUids,
          teamUids: activeTeamUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        void recordAuditLog({
          module: 'opening',
          actionType: 'opening_checkin',
          targetType: 'opening_attendance',
          targetId: attendanceId,
          openingId: opening.id,
          ...(storeId ? { storeId } : {}),
          targetLabel: `${opLabel} · ${sessionLabel(asg.session)}`,
          changes: [
            createAuditChange(
              'checkInStatus',
              'Check-in khai trương',
              'Chưa check-in',
              `${timing.label}${
                hasCoords
                  ? boundedDistance !== null
                    ? ` · Cách điểm ${boundedDistance}m`
                    : ' · Thiếu GPS'
                  : ' · Không cần GPS'
              }${gpsEval.gpsWarning ? ' (cảnh báo GPS)' : ''}`
            )!,
          ],
          summary: `${currentUser.internalName} check-in khai trương ${sessionLabel(asg.session)} (${formatDisplayDate(asg.workDate)}) tại ${opLabel} · ${timing.label}`,
        });

        pushToast({
          title: gpsEval.gpsWarning
            ? 'Check-in khai trương (có cảnh báo GPS)'
            : 'Check-in khai trương thành công',
          message: `${opLabel} · ${timing.label}${
            boundedDistance !== null ? ` · Cách điểm ${boundedDistance}m` : ''
          }`,
          tone: gpsEval.gpsWarning ? 'warning' : 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `openingAttendances/${attendanceId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      myStaffId,
      isRoleSimulationActive,
      sessionCapabilities.role,
      assignments,
      openings,
      openingAttendances,
      activeTeamUids,
      computeDirectManagerUidsForTarget,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const checkOutOpeningAssignment = useCallback(
    async (input: {
      attendanceId: string;
      lat: number | null;
      lng: number | null;
      note?: string;
    }) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!isSelfAttendanceRole(sessionCapabilities.role)) {
        throw new Error('Chỉ vai trò Nhân viên mới thực hiện chấm công cá nhân.');
      }
      assertValidId(input.attendanceId, 'ID chấm công khai trương');

      const att = openingAttendances.find((a) => a.id === input.attendanceId);
      if (!att) throw new Error('Không tìm thấy bản ghi Check-in khai trương.');
      const actorStaffId = !isRoleSimulationActive && myStaffId ? myStaffId : currentUser.id;
      if (att.userId !== actorStaffId) {
        throw new Error('Bạn chỉ có thể Check-out cho ca khai trương của chính mình.');
      }
      if (att.checkOutAt) throw new Error('Ca khai trương này đã Check-out rồi.');

      const opening = openings.find((o) => o.id === att.openingId);
      assertPayrollPeriodUnlockedForDate(
        att.workDate,
        att.storeId,
        '',
        'check-out lịch khai trương trong tháng đã chốt'
      );

      const hasCoords = Boolean(opening && opening.lat !== null && opening.lng !== null);
      const userLat = clampCoord(input.lat, -90, 90);
      const userLng = clampCoord(input.lng, -180, 180);
      const gpsEval = hasCoords
        ? evaluateGpsRadius({
            kioskLat: opening!.lat,
            kioskLng: opening!.lng,
            radiusMeters: DEFAULT_OPENING_RADIUS_METERS,
            userLat,
            userLng,
            targetLabel: 'điểm khai trương',
          })
        : {
            status: 'kiosk_no_coords' as const,
            distanceMeters: null,
            radiusMeters: DEFAULT_OPENING_RADIUS_METERS,
            gpsWarning: false,
            warningMessage: '',
          };

      const timing = evaluateCheckOutTiming({
        workDate: att.workDate,
        startTime: att.expectedStartTime,
        endTime: att.expectedEndTime,
      });
      const boundedDistance =
        gpsEval.distanceMeters !== null
          ? Math.min(10_000_000, Math.max(0, Math.round(gpsEval.distanceMeters)))
          : null;
      const opLabel = opening?.locationName || opening?.customerName || 'Điểm khai trương';

      try {
        await updateDoc(doc(db, 'openingAttendances', att.id), {
          checkOutAt: serverTimestamp(),
          checkOutLat: userLat,
          checkOutLng: userLng,
          checkOutDistanceMeters: boundedDistance,
          checkOutGpsWarning: gpsEval.gpsWarning,
          checkOutStatus: timing.status,
          checkOutNote: clampString(input.note || '', 300),
          updatedAt: serverTimestamp(),
        });

        void recordAuditLog({
          module: 'opening',
          actionType: 'opening_checkout',
          targetType: 'opening_attendance',
          targetId: att.id,
          openingId: att.openingId,
          ...(att.storeId ? { storeId: att.storeId } : {}),
          targetLabel: `${opLabel} · ${sessionLabel(att.session)}`,
          changes: [
            createAuditChange(
              'checkOutStatus',
              'Check-out khai trương',
              'Đang trong ca',
              `${timing.label}${
                hasCoords
                  ? boundedDistance !== null
                    ? ` · Cách điểm ${boundedDistance}m`
                    : ' · Thiếu GPS'
                  : ' · Không cần GPS'
              }${gpsEval.gpsWarning ? ' (cảnh báo GPS)' : ''}`
            )!,
          ],
          summary: `${currentUser.internalName} check-out khai trương ${sessionLabel(att.session)} (${formatDisplayDate(att.workDate)}) tại ${opLabel} · ${timing.label}`,
        });

        pushToast({
          title: gpsEval.gpsWarning
            ? 'Check-out khai trương (có cảnh báo GPS)'
            : 'Check-out khai trương thành công',
          message: `${opLabel} · ${timing.label}${
            boundedDistance !== null ? ` · Cách điểm ${boundedDistance}m` : ''
          }`,
          tone: gpsEval.gpsWarning ? 'warning' : 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `openingAttendances/${att.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      myStaffId,
      isRoleSimulationActive,
      sessionCapabilities.role,
      openingAttendances,
      openings,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const cloneWeeklyKioskShifts = useCallback(
    async (input: WeeklyCloneShiftsInput): Promise<WeeklyCloneShiftsResult> => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      const sourceStartYMD = validateDateYMD(input.sourceStartYMD);
      const targetStartYMD = validateDateYMD(input.targetStartYMD);
      const kioskIds = Array.from(new Set(input.kioskIds.filter(Boolean)));
      if (kioskIds.length === 0) {
        throw new Error('Vui lòng chọn ít nhất 1 quầy takeaway để sao chép lịch tuần.');
      }

      const isChainOp = sessionCapabilities.canManageTakeawayChain;
      for (const kid of kioskIds) {
        assertValidId(kid, 'ID quầy');
        if (!isChainOp && !isAssignedStoreManagerForKiosk(kid)) {
          throw new Error('Bạn không có quyền sao chép lịch phân ca cho quầy takeaway này.');
        }
      }

      const plan = planWeeklyKioskShiftClone({
        sourceStartYMD,
        targetStartYMD,
        kioskIds,
        kiosks: unifiedWorkLocations,
        shifts: kioskShifts,
        users: staffProfilesRaw,
        dayOffs,
        skipDayOffUsers: Boolean(input.skipDayOffUsers),
        copyNotes: Boolean(input.copyNotes),
        shiftCatalogs,
        canManageShiftForTarget: ({ kiosk, staff }) =>
          canActorInterveneAttendance({
            actorUserId: currentUser.id,
            actorUid: firebaseUser.uid,
            actorRole: sessionCapabilities.role,
            actorStoreId: currentUser.storeId,
            actorDepartment: currentUser.department,
            actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
            actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
            target: staff,
            kioskStoreId: kiosk.storeId,
          }),
      });

      const skippedCount = plan.skippedItems.length;
      if (plan.toCreate.length === 0) {
        pushToast({
          title: 'Không có ca mới nào được sao chép',
          message:
            plan.sourceCount === 0
              ? 'Tuần nguồn chưa có ca phân công phù hợp tại các điểm làm việc đã chọn.'
              : `Tất cả ${plan.sourceCount} ca ở tuần nguồn đều trùng lịch hoặc bị bỏ qua (${skippedCount} ca).`,
          tone: 'info',
        });
        return {
          sourceCount: plan.sourceCount,
          createdCount: 0,
          skippedCount,
          notifiedUsersCount: 0,
          pushSentCount: 0,
          skippedCounts: plan.skippedCounts,
          skippedItems: plan.skippedItems,
        };
      }

      for (const item of plan.toCreate) {
        assertPayrollPeriodUnlockedForDate(
          item.workDate,
          item.storeId,
          item.kioskId,
          'sao chép ca vào tháng đã chốt'
        );
      }

      const staffLookup = new Map(staffProfilesRaw.map((u) => [u.id, u]));
      const kioskLookup = new Map(unifiedWorkLocations.map((k) => [k.id, k]));
      const ops: Array<(batch: WriteBatch) => void> = [];

      // Group notifications per (userId, kioskId) so each employee gets 1 concise summary per kiosk
      const notifGroups = new Map<
        string,
        { userId: string; kioskId: string; items: typeof plan.toCreate }
      >();

      for (const item of plan.toCreate) {
        const staff = staffLookup.get(item.userId);
        const managerUids = staff
          ? computeDirectManagerUidsForTarget(staff, undefined, item.storeId || undefined)
          : [];
        const shiftId = `ksh_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
        const cleanNotes = clampString(item.notes, 500);

        ops.push((batch) =>
          batch.set(doc(db, 'kioskShifts', shiftId), {
            id: shiftId,
            kioskId: item.kioskId,
            storeId: item.storeId || '',
            userId: item.userId,
            assigneeUid: item.assigneeUid,
            workDate: item.workDate,
            shiftTemplateId: item.shiftTemplateId,
            shiftName: item.shiftName,
            startTime: item.startTime,
            endTime: item.endTime,
            earlyCheckInMinutes: item.earlyCheckInMinutes,
            lateGraceMinutes: item.lateGraceMinutes,
            status: 'scheduled',
            notes: cleanNotes,
            createdBy: currentUser.id,
            createdByUid: firebaseUser.uid,
            managerUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );

        const groupKey = `${item.userId}__${item.kioskId}`;
        const existingGroup = notifGroups.get(groupKey);
        if (existingGroup) {
          existingGroup.items.push(item);
        } else {
          notifGroups.set(groupKey, {
            userId: item.userId,
            kioskId: item.kioskId,
            items: [item],
          });
        }
      }

      const pushPayloads: Array<{ userId: string; kioskId: string; title: string; body: string }> = [];
      const notifiedUserIds = new Set<string>();

      for (const group of notifGroups.values()) {
        const staff = staffLookup.get(group.userId);
        const kiosk = kioskLookup.get(group.kioskId);
        const kioskName = kiosk?.name || group.kioskId;
        const sortedItems = [...group.items].sort((a, b) =>
          `${a.workDate}_${a.startTime}`.localeCompare(`${b.workDate}_${b.startTime}`)
        );
        const dateList = Array.from(new Set(sortedItems.map((it) => it.workDate)));
        const dateSummary = formatDateRunsSummary(dateList, true);
        const shiftNames = Array.from(new Set(sortedItems.map((it) => it.shiftName))).join(', ');
        const title = clampString(`Lịch ca tuần mới: ${kioskName}`, 200);
        const body = clampString(
          `Bạn được phân công ${sortedItems.length} ca (${shiftNames}) tại ${kioskName} (${dateSummary}).`,
          1000
        );
        const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
        ops.push((batch) =>
          batch.set(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientUserId: group.userId,
            recipientUid: staff?.linkedUid || '',
            actorUserId: currentUser.id,
            actorUid: firebaseUser.uid,
            openingId: '',
            kioskId: group.kioskId,
            type: 'kiosk_shift_assigned',
            title,
            message: body,
            requiresConfirmation: false,
            isRead: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        pushPayloads.push({ userId: group.userId, kioskId: group.kioskId, title, body });
        notifiedUserIds.add(group.userId);
      }

      const touchedKioskIds = Array.from(new Set(plan.toCreate.map((c) => c.kioskId)));
      const touchedStoreIds = Array.from(
        new Set(plan.toCreate.map((c) => c.storeId).filter(Boolean))
      );
      const sourceWindowText = `${formatDisplayDate(plan.sourceDates[0])}–${formatDisplayDate(
        plan.sourceDates[6]
      )}`;
      const targetWindowText = `${formatDisplayDate(plan.targetDates[0])}–${formatDisplayDate(
        plan.targetDates[6]
      )}`;
      const singleKiosk = touchedKioskIds.length === 1 ? kioskLookup.get(touchedKioskIds[0]) : null;
      const targetLabel = singleKiosk
        ? `${singleKiosk.code} · ${singleKiosk.name}`
        : `${touchedKioskIds.length} quầy Takeaway`;

      try {
        await commitInChunks(ops);
        for (const p of pushPayloads) {
          dispatchPush([p.userId], p.title, p.body, undefined, false, p.kioskId);
        }
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'kiosk_shift_create',
          targetType: 'kiosk_shift',
          targetId: singleKiosk ? singleKiosk.id : touchedKioskIds[0] || 'weekly_clone',
          kioskId: singleKiosk ? singleKiosk.id : undefined,
          storeId: touchedStoreIds.length === 1 ? touchedStoreIds[0] : undefined,
          targetLabel,
          changes: [
            createAuditChange('sourceWeek', 'Tuần nguồn', '', sourceWindowText)!,
            createAuditChange('targetWeek', 'Tuần đích', '', targetWindowText)!,
            createAuditChange(
              'clonedCount',
              'Số ca sao chép',
              '',
              `${plan.toCreate.length} ca (${notifiedUserIds.size} nhân sự · bỏ qua ${skippedCount} ca)`
            )!,
          ],
          summary: `Sao chép ${plan.toCreate.length} ca từ tuần ${sourceWindowText} sang ${targetWindowText} tại ${targetLabel}${
            skippedCount > 0 ? ` (bỏ qua ${skippedCount} ca)` : ''
          }`,
        });
        pushToast({
          title: 'Đã sao chép lịch phân ca tuần',
          message: `Đã tạo ${plan.toCreate.length} ca mới cho tuần ${targetWindowText}${
            skippedCount > 0 ? ` · bỏ qua ${skippedCount} ca trùng/nghỉ.` : '.'
          }`,
          tone: 'success',
        });
        return {
          sourceCount: plan.sourceCount,
          createdCount: plan.toCreate.length,
          skippedCount,
          notifiedUsersCount: notifiedUserIds.size,
          pushSentCount: pushPayloads.length,
          skippedCounts: plan.skippedCounts,
          skippedItems: plan.skippedItems,
        };
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `kioskShifts/weeklyClone_${targetStartYMD}`
        );
        throw err;
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canManageTakeawayChain,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      isAssignedStoreManagerForKiosk,
      unifiedWorkLocations,
      shiftCatalogs,
      kioskShifts,
      staffProfilesRaw,
      dayOffs,
      computeDirectManagerUidsForTarget,
      dispatchPush,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const deleteKioskShift = useCallback(
    async (shiftId: string) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(shiftId, 'ID ca làm');
      const existing = kioskShifts.find((s) => s.id === shiftId);
      if (!existing) throw new Error('Không tìm thấy ca làm cần xóa.');
      const isChainOp = sessionCapabilities.canManageTakeawayChain;
      const isAssignedStoreMgr = isAssignedStoreManagerForKiosk(existing.kioskId);
      if (!isChainOp && !isAssignedStoreMgr) {
        throw new Error('Bạn không có quyền xóa ca tại quầy này.');
      }
      const kiosk = unifiedWorkLocations.find((k) => k.id === existing.kioskId);
      assertPayrollPeriodUnlockedForDate(
        existing.workDate,
        kiosk?.storeId,
        existing.kioskId,
        'xóa ca làm trong tháng đã chốt'
      );
      const targetStaff = staffProfilesRaw.find((u) => u.id === existing.userId);
      if (
        !canActorInterveneAttendance({
          actorUserId: currentUser.id,
          actorUid: firebaseUser.uid,
          actorRole: sessionCapabilities.role,
          actorStoreId: currentUser.storeId,
          actorDepartment: currentUser.department,
          actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
          actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
          target: targetStaff || {
            id: existing.userId,
            role: 'staff',
            storeId: kiosk?.storeId || '',
            assignedStoreIds: kiosk?.storeId ? [kiosk.storeId] : [],
          },
          kioskStoreId: kiosk?.storeId,
        })
      ) {
        throw new Error('Bạn chỉ có quyền xóa ca của nhân viên thuộc quyền quản lý trực tiếp.');
      }
      const staffName = targetStaff?.internalName || existing.userId;
      try {
        await deleteDoc(doc(db, 'kioskShifts', shiftId));
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'kiosk_shift_delete',
          targetType: 'kiosk_shift',
          targetId: shiftId,
          kioskId: existing.kioskId,
          storeId: kiosk?.storeId || undefined,
          targetLabel: kiosk ? `${kiosk.code} · ${kiosk.name}` : existing.kioskId,
          changes: [
            createAuditChange(
              'shift',
              'Ca làm việc',
              `${staffName} · ${existing.shiftName} (${formatDisplayDate(existing.workDate)})`,
              'Đã hủy ca'
            )!,
          ],
          summary: `Hủy ca ${existing.shiftName} ngày ${formatDisplayDate(existing.workDate)} của ${staffName} tại ${kiosk?.name || existing.kioskId}`,
        });
        pushToast({
          title: 'Đã xóa ca làm',
          message: `${existing.shiftName} ngày ${formatDisplayDate(existing.workDate)} đã được gỡ khỏi lịch.`,
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `kioskShifts/${shiftId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      kioskShifts,
      unifiedWorkLocations,
      staffProfilesRaw,
      sessionCapabilities.canManageTakeawayChain,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      isAssignedStoreManagerForKiosk,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const rotateLocationQrConfig = useCallback(
    async (input: {
      locationId: string;
      rotateToken?: boolean;
      requireQrCheckIn?: boolean;
    }) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(input.locationId, 'ID điểm bán');

      const location = unifiedWorkLocations.find((loc) => loc.id === input.locationId);
      if (!location) throw new Error('Không tìm thấy điểm bán.');

      const isUnitLoc = isUnitLocationId(location.id);
      const targetStoreId = isUnitLoc
        ? extractStoreIdFromUnitLocationId(location.id)
        : location.storeId || '';

      const canManage =
        sessionCapabilities.canManageCatalogs ||
        sessionCapabilities.canManageTakeawayChain ||
        canActorManageUnitScope({
          actorRole: sessionCapabilities.role,
          actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
          actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
          storeId: targetStoreId,
          kioskId: location.id,
          kioskStoreId: targetStoreId,
        });
      if (!canManage) {
        throw new Error('Bạn không có quyền quản lý mã QR của điểm bán này.');
      }

      const nextToken =
        input.rotateToken || !location.qrToken
          ? generateQrToken(location.code || 'HCN')
          : location.qrToken;
      const nextRotatedAt =
        input.rotateToken || !location.qrToken
          ? new Date().toISOString()
          : location.qrRotatedAt || new Date().toISOString();
      const nextRequireQr =
        typeof input.requireQrCheckIn === 'boolean'
          ? input.requireQrCheckIn
          : location.requireQrCheckIn !== false;

      try {
        if (isUnitLoc && targetStoreId) {
          await updateDoc(doc(db, 'stores', targetStoreId), {
            qrToken: nextToken,
            qrRotatedAt: nextRotatedAt,
            requireQrCheckIn: nextRequireQr,
            updatedAt: serverTimestamp(),
          });
          void recordAuditLog({
            module: 'catalog',
            actionType: 'unit_update',
            targetType: 'unit',
            targetId: targetStoreId,
            storeId: targetStoreId,
            targetLabel: `${location.code} · ${location.name}`,
            summary: input.rotateToken
              ? `Xoay vòng mã QR chấm công mới cho ${location.name}`
              : `Cập nhật yêu cầu quét QR (${nextRequireQr ? 'Bắt buộc' : 'Tùy chọn'}) cho ${location.name}`,
          });
        } else {
          await updateDoc(doc(db, 'takeawayKiosks', location.id), {
            qrToken: nextToken,
            qrRotatedAt: nextRotatedAt,
            requireQrCheckIn: nextRequireQr,
            updatedAt: serverTimestamp(),
          });
          void recordAuditLog({
            module: 'takeaway',
            actionType: 'kiosk_update',
            targetType: 'kiosk',
            targetId: location.id,
            kioskId: location.id,
            storeId: targetStoreId || undefined,
            targetLabel: `${location.code} · ${location.name}`,
            summary: input.rotateToken
              ? `Xoay vòng mã QR chấm công mới cho ${location.name}`
              : `Cập nhật yêu cầu quét QR (${nextRequireQr ? 'Bắt buộc' : 'Tùy chọn'}) cho ${location.name}`,
          });
        }

        pushToast({
          title: input.rotateToken ? 'Đã tạo mã QR điểm bán mới' : 'Đã lưu cấu hình mã QR',
          message: input.rotateToken
            ? `${location.name}: Mã QR cũ đã bị vô hiệu hóa ngay lập tức.`
            : `${location.name}: ${nextRequireQr ? 'Bắt buộc quét QR khi chấm công' : 'Không bắt buộc quét QR'}.`,
          tone: 'success',
        });
        return { qrToken: nextToken, qrRotatedAt: nextRotatedAt, requireQrCheckIn: nextRequireQr };
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          isUnitLoc ? `stores/${targetStoreId}` : `takeawayKiosks/${location.id}`
        );
        throw err;
      }
    },
    [
      firebaseUser,
      currentUser,
      unifiedWorkLocations,
      sessionCapabilities.canManageCatalogs,
      sessionCapabilities.canManageTakeawayChain,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      recordAuditLog,
      pushToast,
    ]
  );

  const saveShiftAvailability = useCallback(
    async (input: ShiftAvailabilityPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(input.kioskId, 'ID điểm làm việc');
      const weekStartYMD = validateDateYMD(input.weekStartYMD, 'Ngày đầu tuần');

      const location = unifiedWorkLocations.find((loc) => loc.id === input.kioskId);
      if (!location) throw new Error('Không tìm thấy điểm làm việc.');

      const sanitizedSlots = sanitizeShiftAvailabilitySlots(input.slots);
      const availId = buildShiftAvailabilityDocId(currentUser.id, location.id, weekStartYMD);
      const storeId = resolveStoreIdForLocation({
        kioskId: location.id,
        storeId: location.storeId,
        kiosks: takeawayKiosks,
      });
      const directMgrUids = computeDirectManagerUidsForTarget(currentUser, undefined, storeId);
      const scopedMgrUids = resolveKioskScopedManagerUids(location.id, storeId);
      const managerUids = boundTeamUids([...directMgrUids, ...scopedMgrUids]);

      const existing = shiftAvailabilities.find((a) => a.id === availId);
      try {
        if (existing) {
          await updateDoc(doc(db, 'shiftAvailabilities', availId), {
            slots: sanitizedSlots,
            updatedByUserId: currentUser.id,
            managerUids,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'shiftAvailabilities', availId), {
            id: availId,
            userId: currentUser.id,
            userUid: firebaseUser.uid,
            kioskId: location.id,
            storeId,
            weekStartYMD,
            slots: sanitizedSlots,
            updatedByUserId: currentUser.id,
            managerUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        pushToast({
          title: 'Đã lưu lịch rảnh tuần',
          message: `${location.name} · ${sanitizedSlots.length} khung ca đăng ký (tuần từ ${formatDisplayDate(weekStartYMD)}).`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(
          err,
          existing ? OperationType.UPDATE : OperationType.CREATE,
          `shiftAvailabilities/${availId}`
        );
      }
    },
    [
      firebaseUser,
      currentUser,
      unifiedWorkLocations,
      takeawayKiosks,
      shiftAvailabilities,
      computeDirectManagerUidsForTarget,
      resolveKioskScopedManagerUids,
      pushToast,
    ]
  );

  const checkInKioskShift = useCallback(
    async (input: {
      shiftId: string;
      kioskId: string;
      noticeAcknowledged: boolean;
      lat: number | null;
      lng: number | null;
      note?: string;
      scannedQrRaw?: string;
      photoDataUrl?: string;
      manualQrFallback?: boolean;
      checklistEntries?: KioskChecklistSubmitInputEntry[];
    }) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!isSelfAttendanceRole(sessionCapabilities.role)) {
        throw new Error('Chỉ vai trò Nhân viên mới thực hiện chấm công cá nhân.');
      }
      assertValidId(input.shiftId, 'ID ca làm');
      assertValidId(input.kioskId, 'ID quầy');
      if (!input.noticeAcknowledged) {
        throw new Error('Vui lòng xác nhận đã đọc lưu ý điểm bán trước khi Check-in.');
      }

      const shift = kioskShifts.find((s) => s.id === input.shiftId);
      if (!shift || shift.status !== 'scheduled') {
        throw new Error('Không tìm thấy ca làm đang hoạt động.');
      }
      if (shift.userId !== currentUser.id) {
        throw new Error('Bạn chỉ có thể chấm công cho ca làm của chính mình.');
      }
      if (kioskAttendances.some((a) => a.shiftId === shift.id)) {
        throw new Error('Ca làm này đã được Check-in trước đó.');
      }

      const kiosk = unifiedWorkLocations.find((k) => k.id === input.kioskId);
      if (!kiosk) throw new Error('Không tìm thấy thông tin điểm làm việc.');
      assertPayrollPeriodUnlockedForDate(
        shift.workDate,
        kiosk.storeId,
        kiosk.id,
        'check-in ca trong tháng đã chốt'
      );

      const resolvedChecklist = resolveEffectiveChecklistItems({
        kioskId: kiosk.id,
        phase: 'opening',
        templates: kioskChecklistTemplates,
      });
      const checklistDefs = resolvedChecklist.items;
      const inputEntryMap = new Map((input.checklistEntries || []).map((e) => [e.itemId, e]));
      const normalizedChecklistInputs: KioskChecklistSubmitInputEntry[] = checklistDefs.map((def) => {
        const raw = inputEntryMap.get(def.id);
        const status: KioskChecklistItemOutcomeStatus =
          raw && VALID_CHECKLIST_OUTCOME_STATUSES.includes(raw.status) ? raw.status : 'skipped';
        return {
          itemId: def.id,
          title: def.title,
          required: def.required,
          status,
          issueCategory: def.issueCategory,
          issueNote: clampString(raw?.issueNote || '', 300),
        };
      });
      const checklistEval = evaluateChecklistCompletion(checklistDefs, normalizedChecklistInputs);
      if (checklistDefs.length > 0 && !checklistEval.valid) {
        throw new Error(checklistEval.errorMessage || 'Vui lòng hoàn tất checklist mở quầy bắt buộc.');
      }

      const userLat = clampCoord(input.lat, -90, 90);
      const userLng = clampCoord(input.lng, -180, 180);
      const gpsEval = evaluateGpsRadius({
        kioskLat: kiosk.lat,
        kioskLng: kiosk.lng,
        radiusMeters: kiosk.radiusMeters,
        userLat,
        userLng,
      });
      const cleanPhoto = String(input.photoDataUrl || '').trim();
      if (cleanPhoto && !isValidSelfiePhotoDataUrl(cleanPhoto)) {
        throw new Error('Ảnh xác thực không hợp lệ hoặc vượt quá dung lượng cho phép.');
      }
      const verif = evaluateAttendanceVerification({
        expectedKioskId: kiosk.id,
        expectedQrToken: kiosk.qrToken,
        requireQrCheckIn: kiosk.requireQrCheckIn,
        scannedQrRaw: input.scannedQrRaw,
        gpsWarning: gpsEval.gpsWarning,
        photoDataUrl: cleanPhoto,
        note: input.note,
        manualFallback: input.manualQrFallback,
      });
      if (!verif.valid) {
        throw new Error(verif.errorMessage);
      }

      const timing = evaluateCheckInTiming({
        workDate: shift.workDate,
        startTime: shift.startTime,
        earlyCheckInMinutes: shift.earlyCheckInMinutes,
        lateGraceMinutes: shift.lateGraceMinutes,
      });

      const attendanceId = `att_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const managerUids = computeDirectManagerUidsForTarget(currentUser, undefined, kiosk.storeId);
      const kioskMgrUids = resolveKioskScopedManagerUids(kiosk.id);
      const boundedDistance =
        gpsEval.distanceMeters !== null
          ? Math.min(10_000_000, Math.max(0, Math.round(gpsEval.distanceMeters)))
          : null;

      const ops: Array<(batch: WriteBatch) => void> = [
        (batch) =>
          batch.set(doc(db, 'kioskAttendances', attendanceId), {
            id: attendanceId,
            shiftId: shift.id,
            kioskId: kiosk.id,
            storeId: kiosk.storeId || '',
            userId: currentUser.id,
            userUid: firebaseUser.uid,
            workDate: shift.workDate,
            shiftName: shift.shiftName,
            expectedStartTime: shift.startTime,
            expectedEndTime: shift.endTime,
            checkInAt: serverTimestamp(),
            checkInLat: userLat,
            checkInLng: userLng,
            checkInDistanceMeters: boundedDistance,
            checkInGpsWarning: gpsEval.gpsWarning,
            checkInStatus: timing.status,
            checkInNote: clampString(input.note || '', 300),
            checkInVerificationMethod: verif.verificationMethod,
            checkInQrMatched: verif.qrMatched,
            ...(cleanPhoto ? { checkInPhotoDataUrl: cleanPhoto } : {}),
            noticeAcknowledged: true,
            checkOutAt: null,
            checkOutLat: null,
            checkOutLng: null,
            checkOutDistanceMeters: null,
            checkOutGpsWarning: false,
            checkOutStatus: null,
            checkOutNote: '',
            managerUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      ];

      const submissionId = `${shift.id}_opening`;
      const createdFeedbackTitles: string[] = [];
      if (checklistDefs.length > 0) {
        const submissionEntries: KioskChecklistSubmissionEntry[] = normalizedChecklistInputs.map(
          (entry) => {
            if (entry.status !== 'issue_reported') {
              return {
                itemId: entry.itemId,
                title: entry.title,
                required: entry.required,
                status: entry.status,
                issueCategory: entry.issueCategory,
              };
            }
            const feedbackId = `fbk_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
            const issueTitle = clampString(`[Mở quầy] ${entry.title}`, 160);
            const issueDescription = clampString(
              `${entry.issueNote || 'Báo sự cố khi kiểm tra đầu ca'} · Ca ${shift.shiftName} (${formatDisplayDate(shift.workDate)}) tại ${kiosk.code} · ${kiosk.name}`,
              2000
            );
            createdFeedbackTitles.push(`${entry.title}: ${entry.issueNote}`);
            ops.push((batch) =>
              batch.set(doc(db, 'kioskFeedbacks', feedbackId), {
                id: feedbackId,
                kioskId: kiosk.id,
                userId: currentUser.id,
                authorUid: firebaseUser.uid,
                workDate: shift.workDate,
                category: VALID_FEEDBACK_CATEGORIES.includes(entry.issueCategory)
                  ? entry.issueCategory
                  : 'other',
                priority: entry.required ? 'high' : 'medium',
                title: issueTitle,
                description: issueDescription,
                status: 'open',
                resolutionNote: '',
                resolvedByUserId: '',
                managerUids: kioskMgrUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              })
            );
            return {
              itemId: entry.itemId,
              title: entry.title,
              required: entry.required,
              status: entry.status,
              issueCategory: entry.issueCategory,
              issueNote: entry.issueNote || '',
              feedbackId,
            };
          }
        );

        ops.push((batch) =>
          batch.set(doc(db, 'kioskChecklistSubmissions', submissionId), {
            id: submissionId,
            shiftId: shift.id,
            attendanceId,
            kioskId: kiosk.id,
            storeId: kiosk.storeId || '',
            phase: 'opening',
            workDate: shift.workDate,
            userId: currentUser.id,
            userUid: firebaseUser.uid,
            userName: currentUser.internalName,
            entries: submissionEntries,
            totalItems: checklistEval.totalItems,
            completedCount: checklistEval.completedCount,
            totalRequired: checklistEval.totalRequired,
            completedRequiredCount: checklistEval.completedRequiredCount,
            issueCount: checklistEval.issueCount,
            managerUids,
            submittedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }

      const scopedManagersForAlert =
        createdFeedbackTitles.length > 0
          ? staffProfilesRaw.filter(
              (p) =>
                p.isActive &&
                p.id !== currentUser.id &&
                (hasGlobalTakeawayAccessRole(p.role) ||
                  ((p.role === 'chain_manager' || p.role === 'store_manager') &&
                    (p.assignedKioskIds.includes(kiosk.id) ||
                      (Boolean(kiosk.storeId) && p.assignedStoreIds.includes(String(kiosk.storeId))))))
            )
          : [];

      const issueNotifTitle = clampString(`Sự cố mở quầy: ${kiosk.name}`, 200);
      const issueNotifMsg = clampString(
        `${currentUser.internalName} báo ${createdFeedbackTitles.length} sự cố checklist mở quầy (${shift.shiftName} · ${formatDisplayDate(shift.workDate)}): ${createdFeedbackTitles.slice(0, 2).join('; ')}`,
        1000
      );
      for (const mgr of scopedManagersForAlert) {
        const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
        ops.push((batch) =>
          batch.set(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientUserId: mgr.id,
            recipientUid: mgr.linkedUid || '',
            actorUserId: currentUser.id,
            actorUid: firebaseUser.uid,
            openingId: '',
            kioskId: kiosk.id,
            type: 'kiosk_feedback',
            title: issueNotifTitle,
            message: issueNotifMsg,
            requiresConfirmation: false,
            isRead: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }

      try {
        await commitInChunks(ops);
        if (scopedManagersForAlert.length > 0) {
          dispatchPush(
            scopedManagersForAlert.map((m) => m.id),
            issueNotifTitle,
            issueNotifMsg,
            undefined,
            false,
            kiosk.id
          );
        }
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'kiosk_checkin',
          targetType: 'attendance',
          targetId: attendanceId,
          kioskId: kiosk.id,
          storeId: kiosk.storeId || undefined,
          targetLabel: `${kiosk.code} · ${kiosk.name}`,
          changes: [
            createAuditChange(
              'checkInStatus',
              'Chấm công vào ca',
              'Chưa check-in',
              `${timing.label}${boundedDistance !== null ? ` · Cách quầy ${boundedDistance}m` : ''}${gpsEval.gpsWarning ? ' (cảnh báo GPS)' : ''}`
            )!,
          ],
          summary: `${currentUser.internalName} check-in ${shift.shiftName} (${formatDisplayDate(shift.workDate)}) tại ${kiosk.name} · ${timing.label}`,
        });
        if (checklistDefs.length > 0) {
          void recordAuditLog({
            module: 'takeaway',
            actionType: 'kiosk_checklist_submit',
            targetType: 'kiosk_checklist_submission',
            targetId: submissionId,
            kioskId: kiosk.id,
            storeId: kiosk.storeId || undefined,
            targetLabel: `${kiosk.code} · Checklist mở quầy`,
            summary: `${currentUser.internalName} hoàn tất checklist mở quầy (${checklistEval.completedCount}/${checklistEval.totalItems} mục${checklistEval.issueCount > 0 ? ` · ${checklistEval.issueCount} sự cố` : ''})`,
          });
        }
        pushToast({
          title: gpsEval.gpsWarning ? 'Check-in thành công (có cảnh báo GPS)' : 'Check-in thành công',
          message: `${kiosk.name} · ${timing.label}${
            boundedDistance !== null ? ` · Cách quầy ${boundedDistance}m` : ''
          }${createdFeedbackTitles.length > 0 ? ` · Đã tạo ${createdFeedbackTitles.length} phản hồi sự cố` : ''}`,
          tone: gpsEval.gpsWarning || createdFeedbackTitles.length > 0 ? 'warning' : 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `kioskAttendances/${attendanceId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      kioskShifts,
      kioskAttendances,
      unifiedWorkLocations,
      kioskChecklistTemplates,
      staffProfilesRaw,
      computeDirectManagerUidsForTarget,
      resolveKioskScopedManagerUids,
      dispatchPush,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const checkOutKioskShift = useCallback(
    async (input: {
      attendanceId: string;
      kioskId: string;
      lat: number | null;
      lng: number | null;
      note?: string;
      scannedQrRaw?: string;
      photoDataUrl?: string;
      manualQrFallback?: boolean;
      checklistEntries?: KioskChecklistSubmitInputEntry[];
    }) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!isSelfAttendanceRole(sessionCapabilities.role)) {
        throw new Error('Chỉ vai trò Nhân viên mới thực hiện chấm công cá nhân.');
      }
      assertValidId(input.attendanceId, 'ID chấm công');
      assertValidId(input.kioskId, 'ID quầy');

      const att = kioskAttendances.find((a) => a.id === input.attendanceId);
      if (!att) throw new Error('Không tìm thấy bản ghi Check-in.');
      if (att.checkOutAt) throw new Error('Ca làm này đã Check-out rồi.');

      const kiosk = unifiedWorkLocations.find((k) => k.id === input.kioskId);
      if (!kiosk) throw new Error('Không tìm thấy thông tin điểm làm việc.');
      assertPayrollPeriodUnlockedForDate(
        att.workDate,
        kiosk.storeId,
        kiosk.id,
        'check-out ca trong tháng đã chốt'
      );

      const resolvedChecklist = resolveEffectiveChecklistItems({
        kioskId: kiosk.id,
        phase: 'closing',
        templates: kioskChecklistTemplates,
      });
      const checklistDefs = resolvedChecklist.items;
      const inputEntryMap = new Map((input.checklistEntries || []).map((e) => [e.itemId, e]));
      const normalizedChecklistInputs: KioskChecklistSubmitInputEntry[] = checklistDefs.map((def) => {
        const raw = inputEntryMap.get(def.id);
        const status: KioskChecklistItemOutcomeStatus =
          raw && VALID_CHECKLIST_OUTCOME_STATUSES.includes(raw.status) ? raw.status : 'skipped';
        return {
          itemId: def.id,
          title: def.title,
          required: def.required,
          status,
          issueCategory: def.issueCategory,
          issueNote: clampString(raw?.issueNote || '', 300),
        };
      });
      const checklistEval = evaluateChecklistCompletion(checklistDefs, normalizedChecklistInputs);
      if (checklistDefs.length > 0 && !checklistEval.valid) {
        throw new Error(checklistEval.errorMessage || 'Vui lòng hoàn tất checklist đóng ca bắt buộc.');
      }

      const userLat = clampCoord(input.lat, -90, 90);
      const userLng = clampCoord(input.lng, -180, 180);
      const gpsEval = evaluateGpsRadius({
        kioskLat: kiosk.lat,
        kioskLng: kiosk.lng,
        radiusMeters: kiosk.radiusMeters,
        userLat,
        userLng,
      });
      const cleanPhoto = String(input.photoDataUrl || '').trim();
      if (cleanPhoto && !isValidSelfiePhotoDataUrl(cleanPhoto)) {
        throw new Error('Ảnh xác thực không hợp lệ hoặc vượt quá dung lượng cho phép.');
      }
      const verif = evaluateAttendanceVerification({
        expectedKioskId: kiosk.id,
        expectedQrToken: kiosk.qrToken,
        requireQrCheckIn: kiosk.requireQrCheckIn,
        scannedQrRaw: input.scannedQrRaw,
        gpsWarning: gpsEval.gpsWarning,
        photoDataUrl: cleanPhoto,
        note: input.note,
        manualFallback: input.manualQrFallback,
      });
      if (!verif.valid) {
        throw new Error(verif.errorMessage);
      }

      const timing = evaluateCheckOutTiming({
        workDate: att.workDate,
        startTime: att.expectedStartTime,
        endTime: att.expectedEndTime,
      });
      const boundedDistance =
        gpsEval.distanceMeters !== null
          ? Math.min(10_000_000, Math.max(0, Math.round(gpsEval.distanceMeters)))
          : null;

      const managerUids = computeDirectManagerUidsForTarget(currentUser, undefined, kiosk.storeId);
      const kioskMgrUids = resolveKioskScopedManagerUids(kiosk.id);
      const ops: Array<(batch: WriteBatch) => void> = [
        (batch) =>
          batch.update(doc(db, 'kioskAttendances', att.id), {
            checkOutAt: serverTimestamp(),
            checkOutLat: userLat,
            checkOutLng: userLng,
            checkOutDistanceMeters: boundedDistance,
            checkOutGpsWarning: gpsEval.gpsWarning,
            checkOutStatus: timing.status,
            checkOutNote: clampString(input.note || '', 300),
            checkOutVerificationMethod: verif.verificationMethod,
            checkOutQrMatched: verif.qrMatched,
            ...(cleanPhoto ? { checkOutPhotoDataUrl: cleanPhoto } : {}),
            updatedAt: serverTimestamp(),
          }),
      ];

      const submissionId = `${att.shiftId}_closing`;
      const createdFeedbackTitles: string[] = [];
      if (checklistDefs.length > 0) {
        const submissionEntries: KioskChecklistSubmissionEntry[] = normalizedChecklistInputs.map(
          (entry) => {
            if (entry.status !== 'issue_reported') {
              return {
                itemId: entry.itemId,
                title: entry.title,
                required: entry.required,
                status: entry.status,
                issueCategory: entry.issueCategory,
              };
            }
            const feedbackId = `fbk_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
            const issueTitle = clampString(`[Đóng ca] ${entry.title}`, 160);
            const issueDescription = clampString(
              `${entry.issueNote || 'Báo sự cố khi chốt ca'} · Ca ${att.shiftName} (${formatDisplayDate(att.workDate)}) tại ${kiosk.code} · ${kiosk.name}`,
              2000
            );
            createdFeedbackTitles.push(`${entry.title}: ${entry.issueNote}`);
            ops.push((batch) =>
              batch.set(doc(db, 'kioskFeedbacks', feedbackId), {
                id: feedbackId,
                kioskId: kiosk.id,
                userId: currentUser.id,
                authorUid: firebaseUser.uid,
                workDate: att.workDate,
                category: VALID_FEEDBACK_CATEGORIES.includes(entry.issueCategory)
                  ? entry.issueCategory
                  : 'other',
                priority: entry.required ? 'high' : 'medium',
                title: issueTitle,
                description: issueDescription,
                status: 'open',
                resolutionNote: '',
                resolvedByUserId: '',
                managerUids: kioskMgrUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              })
            );
            return {
              itemId: entry.itemId,
              title: entry.title,
              required: entry.required,
              status: entry.status,
              issueCategory: entry.issueCategory,
              issueNote: entry.issueNote || '',
              feedbackId,
            };
          }
        );

        ops.push((batch) =>
          batch.set(doc(db, 'kioskChecklistSubmissions', submissionId), {
            id: submissionId,
            shiftId: att.shiftId,
            attendanceId: att.id,
            kioskId: kiosk.id,
            storeId: kiosk.storeId || '',
            phase: 'closing',
            workDate: att.workDate,
            userId: currentUser.id,
            userUid: firebaseUser.uid,
            userName: currentUser.internalName,
            entries: submissionEntries,
            totalItems: checklistEval.totalItems,
            completedCount: checklistEval.completedCount,
            totalRequired: checklistEval.totalRequired,
            completedRequiredCount: checklistEval.completedRequiredCount,
            issueCount: checklistEval.issueCount,
            managerUids,
            submittedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }

      const scopedManagersForAlert =
        createdFeedbackTitles.length > 0
          ? staffProfilesRaw.filter(
              (p) =>
                p.isActive &&
                p.id !== currentUser.id &&
                (hasGlobalTakeawayAccessRole(p.role) ||
                  ((p.role === 'chain_manager' || p.role === 'store_manager') &&
                    (p.assignedKioskIds.includes(kiosk.id) ||
                      (Boolean(kiosk.storeId) && p.assignedStoreIds.includes(String(kiosk.storeId))))))
            )
          : [];

      const issueNotifTitle = clampString(`Sự cố đóng ca: ${kiosk.name}`, 200);
      const issueNotifMsg = clampString(
        `${currentUser.internalName} báo ${createdFeedbackTitles.length} sự cố checklist đóng ca (${att.shiftName} · ${formatDisplayDate(att.workDate)}): ${createdFeedbackTitles.slice(0, 2).join('; ')}`,
        1000
      );
      for (const mgr of scopedManagersForAlert) {
        const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
        ops.push((batch) =>
          batch.set(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientUserId: mgr.id,
            recipientUid: mgr.linkedUid || '',
            actorUserId: currentUser.id,
            actorUid: firebaseUser.uid,
            openingId: '',
            kioskId: kiosk.id,
            type: 'kiosk_feedback',
            title: issueNotifTitle,
            message: issueNotifMsg,
            requiresConfirmation: false,
            isRead: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }

      try {
        await commitInChunks(ops);
        if (scopedManagersForAlert.length > 0) {
          dispatchPush(
            scopedManagersForAlert.map((m) => m.id),
            issueNotifTitle,
            issueNotifMsg,
            undefined,
            false,
            kiosk.id
          );
        }
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'kiosk_checkout',
          targetType: 'attendance',
          targetId: att.id,
          kioskId: kiosk.id,
          storeId: kiosk.storeId || undefined,
          targetLabel: `${kiosk.code} · ${kiosk.name}`,
          changes: [
            createAuditChange(
              'checkOutStatus',
              'Chấm công ra ca',
              'Đang trong ca',
              `${timing.label}${boundedDistance !== null ? ` · Cách quầy ${boundedDistance}m` : ''}${gpsEval.gpsWarning ? ' (cảnh báo GPS)' : ''}`
            )!,
          ],
          summary: `${currentUser.internalName} check-out ${att.shiftName} (${formatDisplayDate(att.workDate)}) tại ${kiosk.name} · ${timing.label}`,
        });
        if (checklistDefs.length > 0) {
          void recordAuditLog({
            module: 'takeaway',
            actionType: 'kiosk_checklist_submit',
            targetType: 'kiosk_checklist_submission',
            targetId: submissionId,
            kioskId: kiosk.id,
            storeId: kiosk.storeId || undefined,
            targetLabel: `${kiosk.code} · Checklist đóng ca`,
            summary: `${currentUser.internalName} hoàn tất checklist đóng ca (${checklistEval.completedCount}/${checklistEval.totalItems} mục${checklistEval.issueCount > 0 ? ` · ${checklistEval.issueCount} sự cố` : ''})`,
          });
        }
        pushToast({
          title: gpsEval.gpsWarning ? 'Check-out thành công (có cảnh báo GPS)' : 'Check-out thành công',
          message: `${kiosk.name} · ${timing.label}${
            boundedDistance !== null ? ` · Cách quầy ${boundedDistance}m` : ''
          }${createdFeedbackTitles.length > 0 ? ` · Đã tạo ${createdFeedbackTitles.length} phản hồi sự cố` : ''}`,
          tone: gpsEval.gpsWarning || createdFeedbackTitles.length > 0 ? 'warning' : 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `kioskAttendances/${att.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      kioskAttendances,
      unifiedWorkLocations,
      kioskChecklistTemplates,
      staffProfilesRaw,
      computeDirectManagerUidsForTarget,
      resolveKioskScopedManagerUids,
      dispatchPush,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const createManualKioskAttendance = useCallback(
    async (input: KioskAttendanceManualCreateInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!canManageAttendanceRecordsRole(sessionCapabilities.role)) {
        throw new Error('Chỉ cấp Quản lý trở lên mới có quyền thêm bản ghi chấm công cho nhân viên.');
      }

      const userId = clampString(input.userId, 128);
      assertValidId(userId, 'Nhân viên');
      const kioskId = clampString(input.kioskId, 128);
      assertValidId(kioskId, 'Quầy Takeaway');
      const workDate = validateDateYMD(input.workDate, 'Ngày làm việc');
      const checkInTime = validateTimeHHmm(input.checkInTime, 'Giờ Check-in');
      const checkOutTime = input.checkOutTime
        ? validateTimeHHmm(input.checkOutTime, 'Giờ Check-out')
        : '';

      const targetStaff = staffProfilesRaw.find((u) => u.id === userId);
      if (!targetStaff) throw new Error('Không tìm thấy hồ sơ nhân viên.');
      if (normalizeUserRole(targetStaff.role) !== 'staff') {
        throw new Error('Chỉ thực hiện chấm công cho nhân sự vai trò Nhân viên.');
      }

      const kiosk = unifiedWorkLocations.find((k) => k.id === kioskId);
      if (!kiosk) throw new Error('Không tìm thấy điểm làm việc.');
      assertPayrollPeriodUnlockedForDate(
        workDate,
        kiosk.storeId,
        kiosk.id,
        'thêm chấm công thủ công trong tháng đã chốt'
      );

      const canIntervene = canActorInterveneAttendance({
        actorUserId: currentUser.id,
        actorUid: firebaseUser.uid,
        actorRole: sessionCapabilities.role,
        actorStoreId: currentUser.storeId,
        actorDepartment: currentUser.department,
        actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
        actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
        target: targetStaff,
        kioskStoreId: kiosk.storeId,
      });
      if (!canIntervene) {
        throw new Error('Bạn chỉ được can thiệp chấm công cho nhân viên thuộc quyền quản lý trực tiếp.');
      }

      const cleanNote = clampString(input.note || '', 300);
      const requestedShiftId = clampString(input.shiftId || '', 128);

      let shiftId = requestedShiftId;
      let shiftName = clampString(input.shiftName, 80);
      let expectedStartTime = input.expectedStartTime
        ? validateTimeHHmm(input.expectedStartTime, 'Giờ bắt đầu ca')
        : checkInTime;
      let expectedEndTime = input.expectedEndTime
        ? validateTimeHHmm(input.expectedEndTime, 'Giờ kết thúc ca')
        : checkOutTime || checkInTime;
      let earlyCheckInMinutes = 30;
      let lateGraceMinutes = 10;
      let createShift = false;

      if (shiftId) {
        assertValidId(shiftId, 'ID ca làm');
        const existingShift = kioskShifts.find((s) => s.id === shiftId);
        if (!existingShift || existingShift.status !== 'scheduled') {
          throw new Error('Ca làm đã chọn không tồn tại hoặc đã bị hủy.');
        }
        if (existingShift.userId !== userId || existingShift.kioskId !== kioskId) {
          throw new Error('Ca làm không khớp với nhân viên hoặc quầy đã chọn.');
        }
        if (kioskAttendances.some((a) => a.shiftId === existingShift.id)) {
          throw new Error('Ca làm này đã có bản ghi chấm công. Vui lòng chọn Sửa chấm công.');
        }
        shiftName = existingShift.shiftName;
        expectedStartTime = existingShift.startTime;
        expectedEndTime = existingShift.endTime;
        earlyCheckInMinutes = existingShift.earlyCheckInMinutes;
        lateGraceMinutes = existingShift.lateGraceMinutes;
      } else {
        if (!shiftName) {
          throw new Error('Vui lòng nhập tên ca làm việc.');
        }
        shiftId = `ksh_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
        createShift = true;
      }

      const checkInDate = buildLocalDateTimestamp(workDate, checkInTime);
      const checkOutDate = checkOutTime
        ? buildLocalDateTimestamp(workDate, checkOutTime, { startHHmm: checkInTime })
        : null;

      const resolvedCheckInStatus: 'early' | 'on_time' | 'late' =
        input.checkInStatus && ['early', 'on_time', 'late'].includes(input.checkInStatus)
          ? input.checkInStatus
          : evaluateCheckInTiming({
              workDate,
              startTime: expectedStartTime,
              earlyCheckInMinutes,
              lateGraceMinutes,
              nowMs: checkInDate.getTime(),
            }).status;

      const resolvedCheckOutStatus: 'completed' | 'early_checkout' | null = checkOutDate
        ? input.checkOutStatus && ['completed', 'early_checkout'].includes(input.checkOutStatus)
          ? input.checkOutStatus
          : evaluateCheckOutTiming({
              workDate,
              startTime: expectedStartTime,
              endTime: expectedEndTime,
              nowMs: checkOutDate.getTime(),
            }).status
        : null;

      const attendanceId = `att_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const managerUids = computeDirectManagerUidsForTarget(targetStaff, undefined, kiosk.storeId);

      try {
        const batch = writeBatch(db);
        if (createShift) {
          batch.set(doc(db, 'kioskShifts', shiftId), {
            id: shiftId,
            kioskId: kiosk.id,
            storeId: kiosk.storeId || '',
            userId,
            assigneeUid: targetStaff.linkedUid || '',
            workDate,
            shiftTemplateId: 'manual',
            shiftName,
            startTime: expectedStartTime,
            endTime: expectedEndTime,
            earlyCheckInMinutes,
            lateGraceMinutes,
            status: 'scheduled',
            notes: cleanNote ? `QL thêm công: ${cleanNote}` : 'Quản lý thêm chấm công trực tiếp',
            sourceType: 'manual_manager',
            createdBy: currentUser.id,
            createdByUid: firebaseUser.uid,
            managerUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        batch.set(doc(db, 'kioskAttendances', attendanceId), {
          id: attendanceId,
          shiftId,
          kioskId: kiosk.id,
          storeId: kiosk.storeId || '',
          userId,
          userUid: targetStaff.linkedUid || '',
          workDate,
          shiftName,
          expectedStartTime,
          expectedEndTime,
          checkInAt: Timestamp.fromDate(checkInDate),
          checkInLat: null,
          checkInLng: null,
          checkInDistanceMeters: null,
          checkInGpsWarning: false,
          checkInStatus: resolvedCheckInStatus,
          checkInNote: cleanNote,
          noticeAcknowledged: true,
          checkOutAt: checkOutDate ? Timestamp.fromDate(checkOutDate) : null,
          checkOutLat: null,
          checkOutLng: null,
          checkOutDistanceMeters: null,
          checkOutGpsWarning: false,
          checkOutStatus: resolvedCheckOutStatus,
          checkOutNote: checkOutDate ? cleanNote : '',
          sourceType: 'manual_manager',
          editedByUserId: currentUser.id,
          editedByUid: firebaseUser.uid,
          editedByName: currentUser.internalName,
          manualEditNote: cleanNote,
          managerUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await batch.commit();

        void recordAuditLog({
          module: 'takeaway',
          actionType: 'attendance_manual_create',
          targetType: 'attendance',
          targetId: attendanceId,
          kioskId: kiosk.id,
          storeId: kiosk.storeId || undefined,
          targetLabel: `${targetStaff.internalName} · ${kiosk.name}`,
          changes: [
            createAuditChange(
              'attendance',
              'Thêm công thủ công',
              'Chưa chấm công',
              `${shiftName} (${formatDisplayDate(workDate)}): ${checkInTime}${checkOutTime ? ` – ${checkOutTime}` : ''}`
            )!,
          ],
          summary: `${currentUser.internalName} thêm chấm công cho ${targetStaff.internalName} (${shiftName}, ${formatDisplayDate(workDate)} · ${checkInTime}${checkOutTime ? `–${checkOutTime}` : ''}) tại ${kiosk.name}`,
        });

        pushToast({
          title: 'Đã thêm bản ghi chấm công',
          message: `${targetStaff.internalName} · ${shiftName} (${formatDisplayDate(workDate)})`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `kioskAttendances/${attendanceId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      staffProfilesRaw,
      unifiedWorkLocations,
      kioskShifts,
      kioskAttendances,
      computeDirectManagerUidsForTarget,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const updateManualKioskAttendance = useCallback(
    async (input: KioskAttendanceManualUpdateInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!canManageAttendanceRecordsRole(sessionCapabilities.role)) {
        throw new Error('Chỉ cấp Quản lý trở lên mới có quyền chỉnh sửa chấm công.');
      }
      assertValidId(input.attendanceId, 'ID chấm công');
      const att = kioskAttendances.find((a) => a.id === input.attendanceId);
      if (!att) throw new Error('Không tìm thấy bản ghi chấm công cần sửa.');

      const kiosk = unifiedWorkLocations.find((k) => k.id === att.kioskId);
      assertPayrollPeriodUnlockedForDate(
        att.workDate,
        kiosk?.storeId,
        att.kioskId,
        'chỉnh sửa chấm công trong tháng đã chốt'
      );
      const targetStaff = staffProfilesRaw.find((u) => u.id === att.userId);
      const canIntervene = canActorInterveneAttendance({
        actorUserId: currentUser.id,
        actorUid: firebaseUser.uid,
        actorRole: sessionCapabilities.role,
        actorStoreId: currentUser.storeId,
        actorDepartment: currentUser.department,
        actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
        actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
        target: targetStaff || {
          id: att.userId,
          role: 'staff',
          storeId: kiosk?.storeId || '',
          assignedStoreIds: kiosk?.storeId ? [kiosk.storeId] : [],
        },
        kioskStoreId: kiosk?.storeId,
      });
      if (!canIntervene) {
        throw new Error('Bạn chỉ được sửa chấm công cho nhân viên thuộc quyền quản lý trực tiếp.');
      }

      const checkInTime = validateTimeHHmm(input.checkInTime, 'Giờ Check-in');
      const checkOutTime = input.checkOutTime
        ? validateTimeHHmm(input.checkOutTime, 'Giờ Check-out')
        : '';
      const cleanNote = clampString(input.note || '', 300);

      const shift = kioskShifts.find((s) => s.id === att.shiftId);
      const checkInDate = buildLocalDateTimestamp(att.workDate, checkInTime);
      const checkOutDate = checkOutTime
        ? buildLocalDateTimestamp(att.workDate, checkOutTime, { startHHmm: checkInTime })
        : null;

      const resolvedCheckInStatus: 'early' | 'on_time' | 'late' =
        input.checkInStatus && ['early', 'on_time', 'late'].includes(input.checkInStatus)
          ? input.checkInStatus
          : evaluateCheckInTiming({
              workDate: att.workDate,
              startTime: att.expectedStartTime,
              earlyCheckInMinutes: shift?.earlyCheckInMinutes ?? 30,
              lateGraceMinutes: shift?.lateGraceMinutes ?? 10,
              nowMs: checkInDate.getTime(),
            }).status;

      const resolvedCheckOutStatus: 'completed' | 'early_checkout' | null = checkOutDate
        ? input.checkOutStatus && ['completed', 'early_checkout'].includes(input.checkOutStatus)
          ? input.checkOutStatus
          : evaluateCheckOutTiming({
              workDate: att.workDate,
              startTime: att.expectedStartTime,
              endTime: att.expectedEndTime,
              nowMs: checkOutDate.getTime(),
            }).status
        : null;

      const staffName = targetStaff?.internalName || att.userId;
      const managerUids = computeDirectManagerUidsForTarget(
        targetStaff || {
          id: att.userId,
          role: 'staff',
          storeId: kiosk?.storeId || '',
          assignedStoreIds: kiosk?.storeId ? [kiosk.storeId] : [],
        },
        undefined,
        kiosk?.storeId
      );

      try {
        await updateDoc(doc(db, 'kioskAttendances', att.id), {
          checkInAt: Timestamp.fromDate(checkInDate),
          checkInStatus: resolvedCheckInStatus,
          checkInNote: cleanNote,
          checkOutAt: checkOutDate ? Timestamp.fromDate(checkOutDate) : null,
          checkOutStatus: resolvedCheckOutStatus,
          checkOutNote: checkOutDate ? cleanNote : '',
          sourceType: 'manual_manager',
          editedByUserId: currentUser.id,
          editedByUid: firebaseUser.uid,
          editedByName: currentUser.internalName,
          manualEditNote: cleanNote,
          managerUids,
          updatedAt: serverTimestamp(),
        });

        const prevTimeText = `${att.checkInAt ? formatTime24h(att.checkInAt) : '—'}${att.checkOutAt ? `–${formatTime24h(att.checkOutAt)}` : ''}`;
        const nextTimeText = `${checkInTime}${checkOutTime ? `–${checkOutTime}` : ''}`;

        void recordAuditLog({
          module: 'takeaway',
          actionType: 'attendance_manual_update',
          targetType: 'attendance',
          targetId: att.id,
          kioskId: att.kioskId,
          storeId: kiosk?.storeId || undefined,
          targetLabel: `${staffName} · ${kiosk?.name || att.kioskId}`,
          changes: [
            createAuditChange('time', 'Giờ chấm công', prevTimeText, nextTimeText)!,
            ...(cleanNote
              ? [createAuditChange('manualEditNote', 'Ghi chú chỉnh sửa', att.manualEditNote || '', cleanNote)!]
              : []),
          ],
          summary: `${currentUser.internalName} sửa chấm công ${att.shiftName} (${formatDisplayDate(att.workDate)}) của ${staffName}: ${prevTimeText} → ${nextTimeText}`,
        });

        pushToast({
          title: 'Đã cập nhật chấm công',
          message: `${staffName} · ${att.shiftName} (${nextTimeText})`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `kioskAttendances/${att.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      kioskAttendances,
      unifiedWorkLocations,
      kioskShifts,
      staffProfilesRaw,
      computeDirectManagerUidsForTarget,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const deleteManualKioskAttendance = useCallback(
    async (input: KioskAttendanceManualDeleteInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!canManageAttendanceRecordsRole(sessionCapabilities.role)) {
        throw new Error('Chỉ cấp Quản lý trở lên mới có quyền xóa bản ghi chấm công.');
      }
      assertValidId(input.attendanceId, 'ID chấm công');
      const att = kioskAttendances.find((a) => a.id === input.attendanceId);
      if (!att) throw new Error('Không tìm thấy bản ghi chấm công cần xóa.');

      const kiosk = unifiedWorkLocations.find((k) => k.id === att.kioskId);
      assertPayrollPeriodUnlockedForDate(
        att.workDate,
        kiosk?.storeId,
        att.kioskId,
        'xóa bản ghi chấm công trong tháng đã chốt'
      );
      const targetStaff = staffProfilesRaw.find((u) => u.id === att.userId);
      const canIntervene = canActorInterveneAttendance({
        actorUserId: currentUser.id,
        actorUid: firebaseUser.uid,
        actorRole: sessionCapabilities.role,
        actorStoreId: currentUser.storeId,
        actorDepartment: currentUser.department,
        actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
        actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
        target: targetStaff || {
          id: att.userId,
          role: 'staff',
          storeId: kiosk?.storeId || '',
          assignedStoreIds: kiosk?.storeId ? [kiosk.storeId] : [],
        },
        kioskStoreId: kiosk?.storeId,
      });
      if (!canIntervene) {
        throw new Error('Bạn chỉ được xóa chấm công của nhân viên thuộc quyền quản lý trực tiếp.');
      }

      const linkedShift = kioskShifts.find((s) => s.id === att.shiftId);
      const cleanReason = clampString(input.reason || '', 300);
      const staffName = targetStaff?.internalName || att.userId;

      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'kioskAttendances', att.id));
        if (input.cancelManualShiftIfCreated && linkedShift?.sourceType === 'manual_manager') {
          batch.delete(doc(db, 'kioskShifts', linkedShift.id));
        }
        await batch.commit();

        void recordAuditLog({
          module: 'takeaway',
          actionType: 'attendance_manual_delete',
          targetType: 'attendance',
          targetId: att.id,
          kioskId: att.kioskId,
          storeId: kiosk?.storeId || undefined,
          targetLabel: `${staffName} · ${kiosk?.name || att.kioskId}`,
          changes: [
            createAuditChange(
              'attendance',
              'Xóa chấm công',
              `${att.shiftName} (${formatDisplayDate(att.workDate)})`,
              cleanReason ? `Đã xóa (${cleanReason})` : 'Đã xóa'
            )!,
          ],
          summary: `${currentUser.internalName} xóa chấm công ${att.shiftName} (${formatDisplayDate(att.workDate)}) của ${staffName}${cleanReason ? ` · ${cleanReason}` : ''}`,
        });

        pushToast({
          title: 'Đã xóa bản ghi chấm công',
          message: `${staffName} · ${att.shiftName} (${formatDisplayDate(att.workDate)})`,
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `kioskAttendances/${att.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      kioskAttendances,
      unifiedWorkLocations,
      kioskShifts,
      staffProfilesRaw,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const createKioskFeedback = useCallback(
    async (payload: KioskFeedbackPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(payload.kioskId, 'ID quầy');
      const kiosk = unifiedWorkLocations.find((k) => k.id === payload.kioskId);
      if (!kiosk) throw new Error('Không tìm thấy thông tin điểm làm việc.');

      const workDate = validateDateYMD(payload.workDate, 'Ngày phản hồi');
      const category: KioskFeedbackCategory = VALID_FEEDBACK_CATEGORIES.includes(payload.category)
        ? payload.category
        : 'other';
      const priority: KioskFeedbackPriority = VALID_FEEDBACK_PRIORITIES.includes(payload.priority)
        ? payload.priority
        : 'medium';
      const title = clampString(payload.title, 160);
      const description = clampString(payload.description, 2000);
      if (!title || !description) {
        throw new Error('Vui lòng nhập tiêu đề và mô tả chi tiết phản hồi.');
      }

      const feedbackId = `fbk_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const managerUids = resolveKioskScopedManagerUids(kiosk.id);

      const scopedManagers = staffProfilesRaw.filter(
        (p) =>
          p.isActive &&
          p.id !== currentUser.id &&
          (hasGlobalTakeawayAccessRole(p.role) ||
            ((p.role === 'chain_manager' || p.role === 'store_manager' || p.role === 'shop_manager') &&
              (p.assignedKioskIds.includes(kiosk.id) ||
                (Boolean(kiosk.storeId) && p.assignedStoreIds.includes(String(kiosk.storeId))))))
      );

      const notifTitle = clampString(`Phản hồi điểm bán: ${kiosk.name}`, 200);
      const notifMsg = clampString(`${currentUser.internalName}: ${title}`, 1000);

      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) =>
            batch.set(doc(db, 'kioskFeedbacks', feedbackId), {
              id: feedbackId,
              kioskId: kiosk.id,
              userId: currentUser.id,
              authorUid: firebaseUser.uid,
              workDate,
              category,
              priority,
              title,
              description,
              status: 'open',
              resolutionNote: '',
              resolvedByUserId: '',
              managerUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
        ];

        for (const mgr of scopedManagers) {
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: mgr.id,
              recipientUid: mgr.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: '',
              kioskId: kiosk.id,
              type: 'kiosk_feedback',
              title: notifTitle,
              message: notifMsg,
              requiresConfirmation: false,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }

        await commitInChunks(ops);
        dispatchPush(
          scopedManagers.map((m) => m.id),
          notifTitle,
          notifMsg,
          undefined,
          false,
          kiosk.id
        );
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'feedback_create',
          targetType: 'feedback',
          targetId: feedbackId,
          kioskId: kiosk.id,
          storeId: kiosk.storeId || undefined,
          targetLabel: `${kiosk.code} · ${kiosk.name}`,
          changes: [
            createAuditChange('title', 'Tiêu đề phản hồi', '', title)!,
            createAuditChange('status', 'Trạng thái', '', 'Mới tiếp nhận')!,
          ],
          summary: `Gửi phản hồi tại ${kiosk.name}: ${title}`,
        });
        pushToast({
          title: 'Đã gửi phản hồi điểm bán',
          message: `Phản hồi tại ${kiosk.name} đã được chuyển tới quản lý phụ trách.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `kioskFeedbacks/${feedbackId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      unifiedWorkLocations,
      staffProfilesRaw,
      resolveKioskScopedManagerUids,
      dispatchPush,
      recordAuditLog,
      pushToast,
    ]
  );

  const updateKioskFeedbackStatus = useCallback(
    async (input: { feedbackId: string; status: KioskFeedbackStatus; resolutionNote: string }) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(input.feedbackId, 'ID phản hồi');
      const existing = kioskFeedbacks.find((f) => f.id === input.feedbackId);
      if (!existing) throw new Error('Không tìm thấy phản hồi cần cập nhật.');

      const isChainOp = sessionCapabilities.canManageTakeawayChain;
      const isAssignedStoreMgr = isAssignedStoreManagerForKiosk(existing.kioskId);
      if (!isChainOp && !isAssignedStoreMgr) {
        throw new Error('Bạn không có quyền xử lý phản hồi của quầy này.');
      }

      const nextStatus: KioskFeedbackStatus = VALID_FEEDBACK_STATUSES.includes(input.status)
        ? input.status
        : existing.status;
      const cleanNote = clampString(input.resolutionNote, 1000);
      const kiosk = unifiedWorkLocations.find((k) => k.id === existing.kioskId);

      try {
        await updateDoc(doc(db, 'kioskFeedbacks', existing.id), {
          status: nextStatus,
          resolutionNote: cleanNote,
          resolvedByUserId: currentUser.id,
          updatedAt: serverTimestamp(),
        });
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'feedback_update',
          targetType: 'feedback',
          targetId: existing.id,
          kioskId: existing.kioskId,
          storeId: kiosk?.storeId || undefined,
          targetLabel: kiosk ? `${kiosk.code} · ${kiosk.name} · ${existing.title}` : existing.title,
          changes: computeFeedbackChanges(existing, nextStatus, cleanNote),
          summary: `Cập nhật xử lý phản hồi "${existing.title}" tại ${kiosk?.name || existing.kioskId}`,
        });
        pushToast({
          title: 'Đã cập nhật trạng thái phản hồi',
          message: 'Thông tin xử lý điểm bán đã được lưu lên đám mây.',
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `kioskFeedbacks/${existing.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      kioskFeedbacks,
      unifiedWorkLocations,
      sessionCapabilities.canManageTakeawayChain,
      isAssignedStoreManagerForKiosk,
      recordAuditLog,
      pushToast,
    ]
  );

  // --- STAFF CODE CONFIG & BACKFILL + SUPPLEMENTAL ATTENDANCE + SALARY ADVANCE ---

  const resolveScopedManagerProfilesForUnit = useCallback(
    (params: {
      storeId?: string;
      kioskId?: string;
      requireTakeawayAccess?: boolean;
      excludeUserId?: string;
    }) => {
      const storeId = String(params.storeId || '').trim();
      const kioskId = String(params.kioskId || '').trim();
      const matched = staffProfilesRaw.filter((p) => {
        if (!p.isActive || p.id === params.excludeUserId) return false;
        const role = normalizeUserRole(p.role);
        if (role === 'admin' || role === 'owner') return true;
        if (role !== 'chain_manager' && role !== 'store_manager') return false;
        if (
          params.requireTakeawayAccess &&
          !resolveAllowedWorkspaces(p.allowedWorkspaces).includes('takeaway')
        ) {
          return false;
        }
        const pStores = resolveEffectiveUserStoreIds({
          assignedStoreIds: p.assignedStoreIds,
          storeId: p.storeId,
        });
        const pKiosks = sanitizeKioskIds(p.assignedKioskIds);
        if (role === 'chain_manager' && pStores.length === 0 && pKiosks.length === 0) {
          return true;
        }
        if (kioskId && pKiosks.includes(kioskId)) return true;
        if (storeId && pStores.includes(storeId)) return true;
        return false;
      });
      const managerUids = boundTeamUids(matched.map((m) => m.linkedUid).filter(Boolean));
      return { profiles: matched, managerUids };
    },
    [staffProfilesRaw]
  );

  const updateStaffCodeConfig = useCallback(
    async (input: Partial<StaffCodeConfig>) => {
      if (!firebaseUser) throw new Error('Bạn chưa đăng nhập.');
      if (!isFullAdminRole(sessionCapabilities.role)) {
        throw new Error('Chỉ Quản trị viên hệ thống mới có quyền cấu hình mã nhân sự.');
      }
      const nextCfg = normalizeStaffCodeConfig({
        ...staffCodeConfig,
        ...input,
      });
      try {
        await setDoc(doc(db, 'appConfig', 'staffCode'), {
          id: 'staffCode',
          enabled: nextCfg.enabled,
          prefix: nextCfg.prefix,
          separator: nextCfg.separator,
          padLength: nextCfg.padLength,
          nextSequence: nextCfg.nextSequence,
          updatedAt: serverTimestamp(),
          updatedByUid: firebaseUser.uid,
        });
        setStaffCodeConfig(nextCfg);
        void recordAuditLog({
          module: 'config',
          actionType: 'staff_code_config',
          targetType: 'staff_code_config',
          targetId: 'staffCode',
          targetLabel: `${nextCfg.prefix}${nextCfg.separator}${'1'.padStart(nextCfg.padLength, '0')}`,
          changes: [
            createAuditChange(
              'enabled',
              'Tự động cấp mã',
              staffCodeConfig.enabled ? 'Bật' : 'Tắt',
              nextCfg.enabled ? 'Bật' : 'Tắt'
            )!,
            createAuditChange(
              'pattern',
              'Mẫu mã nhân viên',
              `${staffCodeConfig.prefix}${staffCodeConfig.separator}${String(staffCodeConfig.nextSequence).padStart(staffCodeConfig.padLength, '0')}`,
              `${nextCfg.prefix}${nextCfg.separator}${String(nextCfg.nextSequence).padStart(nextCfg.padLength, '0')}`
            )!,
          ],
          summary: `Cập nhật cấu hình mã nhân viên (${nextCfg.prefix}${nextCfg.separator}..., STT kế tiếp ${nextCfg.nextSequence})`,
        });
        pushToast({
          title: 'Đã lưu cấu hình mã nhân sự',
          message: nextCfg.enabled
            ? `Mẫu mới sẽ tự sinh bắt đầu từ số thứ tự ${nextCfg.nextSequence}.`
            : 'Đã tắt tự động sinh mã nhân viên khi thêm mới.',
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'appConfig/staffCode');
      }
    },
    [firebaseUser, sessionCapabilities.role, staffCodeConfig, recordAuditLog, pushToast]
  );

  const backfillMissingStaffCodes = useCallback(async (): Promise<number> => {
    if (!firebaseUser) throw new Error('Bạn chưa đăng nhập.');
    if (!isFullAdminRole(sessionCapabilities.role)) {
      throw new Error('Chỉ Quản trị viên hệ thống mới có quyền cấp mã nhân viên hàng loạt.');
    }
    const missing = staffProfilesRaw
      .filter((p) => !String(p.staffCode || '').trim())
      .sort(compareUsersByRoleAndVietnameseName);

    if (missing.length === 0) {
      pushToast({
        title: 'Tất cả nhân sự đã có mã',
        message: 'Không có hồ sơ nào bị trống mã nhân viên.',
        tone: 'info',
      });
      return 0;
    }

    const runningUsers = staffProfilesRaw.map((p) => ({
      id: p.id,
      staffCode: p.staffCode || '',
    }));
    let runningConfig: StaffCodeConfig = { ...staffCodeConfig };
    const ops: Array<(batch: WriteBatch) => void> = [];
    const assignedPairs: Array<{ id: string; code: string }> = [];

    for (const user of missing) {
      const next = computeNextAvailableStaffCode(runningConfig, runningUsers, user.id);
      runningUsers.push({ id: user.id, staffCode: next.code });
      runningConfig = { ...runningConfig, nextSequence: next.nextSequence };
      assignedPairs.push({ id: user.id, code: next.code });
      ops.push((batch) =>
        batch.update(doc(db, 'staffProfiles', user.id), {
          staffCode: next.code,
          updatedAt: serverTimestamp(),
        })
      );
    }

    ops.push((batch) =>
      batch.set(doc(db, 'appConfig', 'staffCode'), {
        id: 'staffCode',
        enabled: runningConfig.enabled,
        prefix: runningConfig.prefix,
        separator: runningConfig.separator,
        padLength: runningConfig.padLength,
        nextSequence: runningConfig.nextSequence,
        updatedAt: serverTimestamp(),
        updatedByUid: firebaseUser.uid,
      })
    );

    try {
      await commitInChunks(ops);
      void recordAuditLog({
        module: 'config',
        actionType: 'staff_code_backfill',
        targetType: 'staff_code_config',
        targetId: 'staffCode',
        targetLabel: `Cấp mã ${assignedPairs.length} nhân sự`,
        summary: `Cấp mã tự động hàng loạt cho ${assignedPairs.length} nhân sự (${assignedPairs[0]?.code} → ${assignedPairs[assignedPairs.length - 1]?.code})`,
      });
      pushToast({
        title: `Đã cấp mã cho ${assignedPairs.length} nhân sự`,
        message: `Dải mã mới: ${assignedPairs[0]?.code} – ${assignedPairs[assignedPairs.length - 1]?.code}`,
        tone: 'success',
      });
      return assignedPairs.length;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'staffProfiles/backfill_codes');
      return 0;
    }
  }, [firebaseUser, sessionCapabilities.role, staffProfilesRaw, staffCodeConfig, recordAuditLog, pushToast]);

  const submitAttendanceAdjustment = useCallback(
    async (input: AttendanceAdjustmentPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!isSelfAttendanceRole(sessionCapabilities.role)) {
        throw new Error('Chỉ vai trò Nhân viên mới gửi đề xuất bổ sung chấm công cá nhân.');
      }

      const actorStaffId = !isRoleSimulationActive && myStaffId ? myStaffId : currentUser.id;
      const requestType: AttendanceAdjustmentRequestType = VALID_ATTENDANCE_ADJUSTMENT_TYPES.includes(
        input.requestType
      )
        ? input.requestType
        : 'scheduled_shift';
      const adjustmentTarget: AttendanceAdjustmentTarget =
        requestType === 'unscheduled_shift'
          ? VALID_ATTENDANCE_ADJUSTMENT_TARGETS.includes(input.adjustmentTarget)
            ? input.adjustmentTarget
            : 'both'
          : VALID_ATTENDANCE_ADJUSTMENT_TARGETS.includes(input.adjustmentTarget)
          ? input.adjustmentTarget
          : 'check_in';

      let storeId = clampString(input.storeId || '', 128);
      let kioskId = clampString(input.kioskId || '', 128);
      let shiftId = clampString(input.shiftId || '', 128);
      let openingId = clampString(input.openingId || '', 128);
      let assignmentId = clampString(input.assignmentId || '', 128);
      let workDate = '';
      let shiftName = '';
      let openingLabel = '';

      if (requestType === 'scheduled_shift') {
        assertValidId(shiftId, 'Ca làm việc');
        const shift = kioskShifts.find((s) => s.id === shiftId);
        if (!shift || shift.status !== 'scheduled') {
          throw new Error('Không tìm thấy ca làm đang xếp lịch cần bổ sung.');
        }
        if (shift.userId !== actorStaffId) {
          throw new Error('Bạn chỉ được đề xuất bổ sung công cho ca làm của chính mình.');
        }
        const existingAtt = kioskAttendances.find((a) => a.shiftId === shift.id);
        if (!existingAtt && adjustmentTarget === 'check_out') {
          throw new Error(
            'Ca làm này chưa có lượt Check-in nào. Vui lòng chọn "Thiếu giờ vào" hoặc "Cả vào & ra".'
          );
        }
        const kiosk = unifiedWorkLocations.find((k) => k.id === shift.kioskId);
        kioskId = shift.kioskId;
        storeId = storeId || kiosk?.storeId || '';
        openingId = '';
        assignmentId = '';
        workDate = shift.workDate;
        shiftName = shift.shiftName;
      } else if (requestType === 'opening_assignment') {
        assertValidId(assignmentId, 'Phân công khai trương');
        const asg = assignments.find((a) => a.id === assignmentId);
        if (!asg || asg.confirmationStatus === 'busy') {
          throw new Error('Không tìm thấy phân công khai trương hợp lệ cần bổ sung.');
        }
        if (asg.userId !== actorStaffId) {
          throw new Error('Bạn chỉ được đề xuất bổ sung công cho lịch khai trương của chính mình.');
        }
        const opening = openings.find((o) => o.id === (openingId || asg.openingId));
        if (!opening || opening.status !== 'active') {
          throw new Error('Sự kiện khai trương này không tồn tại hoặc đã bị hủy.');
        }
        const existingOpeningAtt = openingAttendances.find((a) => a.assignmentId === asg.id);
        if (!existingOpeningAtt && adjustmentTarget === 'check_out') {
          throw new Error(
            'Ca khai trương này chưa có lượt Check-in nào. Vui lòng chọn "Thiếu giờ vào" hoặc "Cả vào & ra".'
          );
        }
        openingId = opening.id;
        assignmentId = asg.id;
        kioskId = '';
        shiftId = '';
        const candidateStore = storeId || resolveEffectiveUserStoreIds(currentUser)[0] || '';
        storeId = stores.some((s) => s.id === candidateStore) ? candidateStore : '';
        workDate = asg.workDate;
        openingLabel = opening.locationName || opening.customerName || 'Điểm khai trương';
        shiftName = clampString(`Khai trương · ${sessionLabel(asg.session)}`, 80);
      } else {
        shiftId = '';
        openingId = '';
        assignmentId = '';
        if (kioskId) {
          assertValidId(kioskId, 'Điểm làm việc');
          const kiosk = unifiedWorkLocations.find((k) => k.id === kioskId);
          if (!kiosk) throw new Error('Không tìm thấy điểm làm việc đã chọn.');
          storeId = storeId || kiosk.storeId || '';
        }
        if (storeId) {
          assertValidId(storeId, 'Cửa hàng/Quán');
          if (!stores.some((s) => s.id === storeId)) {
            throw new Error('Không tìm thấy cửa hàng/quán đã chọn.');
          }
        }
        if (!storeId && !kioskId) {
          throw new Error('Vui lòng chọn Quầy Takeaway hoặc Cửa hàng/Quán phát sinh công.');
        }
        workDate = validateDateYMD(input.workDate, 'Ngày làm việc');
        shiftName = clampString(input.shiftName, 80);
        if (!shiftName) {
          throw new Error('Vui lòng nhập tên ca phát sinh (VD: Ca tăng cường tối).');
        }
      }

      const proposedCheckInTime =
        adjustmentTarget === 'check_out'
          ? ''
          : validateTimeHHmm(input.proposedCheckInTime, 'Giờ vào thực tế');
      const proposedCheckOutTime =
        adjustmentTarget === 'check_in'
          ? ''
          : validateTimeHHmm(input.proposedCheckOutTime, 'Giờ ra thực tế');
      const reason = clampString(input.reason, 500);
      if (reason.length < 5) {
        throw new Error('Vui lòng nhập lý do bổ sung chấm công (tối thiểu 5 ký tự).');
      }
      assertPayrollPeriodUnlockedForDate(
        workDate,
        storeId,
        kioskId,
        'gửi đề xuất bổ sung công trong tháng đã chốt'
      );

      const scopedManagers = staffProfilesRaw.filter((p) => {
        if (!p.isActive || p.id === actorStaffId) return false;
        const r = normalizeUserRole(p.role);
        if (r === 'admin' || r === 'owner') return true;
        if (r === 'staff') return false;
        if (requestType === 'opening_assignment' && resolveCanScheduleOpenings(r, p.canScheduleOpenings)) {
          return true;
        }
        return canActorSuperviseTargetStaff({
          actorUserId: p.id,
          actorUid: p.linkedUid,
          actorRole: r,
          actorStoreId: p.storeId,
          actorDepartment: p.department,
          actorAssignedStoreIds: p.assignedStoreIds,
          actorAssignedKioskIds: p.assignedKioskIds,
          target: currentUser,
          kioskStoreId: storeId,
        });
      });
      const boundMgrUids = boundTeamUids([
        ...computeDirectManagerUidsForTarget(currentUser, undefined, storeId),
        ...scopedManagers.map((m) => m.linkedUid).filter(Boolean),
      ]);
      const reqId = `adj_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const unitLabel =
        requestType === 'opening_assignment'
          ? openingLabel || 'Điểm khai trương'
          : kioskId
          ? kioskNameMap.get(kioskId) || kioskId
          : storeNameMap.get(storeId) || storeId;
      const timeRangeText =
        adjustmentTarget === 'check_in'
          ? `Vào ${proposedCheckInTime}`
          : adjustmentTarget === 'check_out'
          ? `Ra ${proposedCheckOutTime}`
          : `${proposedCheckInTime}–${proposedCheckOutTime}`;
      const notifTitle = clampString(`Đề xuất bổ sung công: ${currentUser.internalName}`, 200);
      const notifMsg = clampString(
        `${currentUser.internalName}${currentUser.staffCode ? ` (${currentUser.staffCode})` : ''} đề xuất ${
          requestType === 'unscheduled_shift'
            ? 'ca phát sinh '
            : requestType === 'opening_assignment'
            ? 'lịch khai trương '
            : ''
        }"${shiftName}" ngày ${formatDisplayDate(workDate)} (${timeRangeText}) tại ${unitLabel}. Lý do: ${reason}`,
        1000
      );

      try {
        await setDoc(doc(db, 'attendanceAdjustmentRequests', reqId), {
          id: reqId,
          requestType,
          userId: actorStaffId,
          userUid: firebaseUser.uid,
          userName: currentUser.internalName,
          userCode: sanitizeStaffCodeForDoc(currentUser.staffCode),
          storeId,
          kioskId,
          shiftId,
          ...(openingId ? { openingId } : {}),
          ...(assignmentId ? { assignmentId } : {}),
          workDate,
          shiftName,
          adjustmentTarget,
          proposedCheckInTime,
          proposedCheckOutTime,
          reason,
          status: 'pending',
          reviewedByUserId: '',
          reviewedByUid: '',
          reviewedByName: '',
          reviewedAt: null,
          reviewNote: '',
          appliedShiftId: '',
          appliedAttendanceId: '',
          managerUids: boundMgrUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `attendanceAdjustmentRequests/${reqId}`);
      }

      if (scopedManagers.length > 0) {
        try {
          const notifOps: Array<(batch: WriteBatch) => void> = scopedManagers.map((mgr) => {
            const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
            return (batch) =>
              batch.set(doc(db, 'notifications', notifId), {
                id: notifId,
                recipientUserId: mgr.id,
                recipientUid: mgr.linkedUid || '',
                actorUserId: actorStaffId,
                actorUid: firebaseUser.uid,
                openingId: openingId || '',
                kioskId: kioskId || '',
                type: 'attendance_adjustment_request',
                title: notifTitle,
                message: notifMsg,
                requiresConfirmation: false,
                isRead: false,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
          });
          await commitInChunks(notifOps);
          dispatchPush(
            scopedManagers.map((m) => m.id),
            notifTitle,
            notifMsg,
            openingId || undefined,
            false,
            kioskId || undefined
          );
        } catch (notifErr) {
          console.warn('Không thể gửi thông báo quản lý cho đề xuất bổ sung công:', notifErr);
        }
      }

      void recordAuditLog({
        module: requestType === 'opening_assignment' ? 'opening' : 'takeaway',
        actionType: 'attendance_adjust_request',
        targetType: 'attendance_adjustment',
        targetId: reqId,
        ...(kioskId ? { kioskId } : {}),
        ...(storeId ? { storeId } : {}),
        ...(openingId ? { openingId } : {}),
        targetLabel: `${unitLabel} · ${shiftName} (${formatDisplayDate(workDate)})`,
        summary: `${currentUser.internalName} gửi đề xuất bổ sung công ${shiftName} (${formatDisplayDate(workDate)} · ${timeRangeText})`,
      });
      pushToast({
        title: 'Đã gửi đề xuất bổ sung chấm công',
        message: `Đề xuất tại ${unitLabel} đã được chuyển tới quản lý duyệt.`,
        tone: 'success',
      });
    },
    [
      firebaseUser,
      currentUser,
      myStaffId,
      isRoleSimulationActive,
      sessionCapabilities.role,
      staffProfilesRaw,
      kioskShifts,
      kioskAttendances,
      assignments,
      openings,
      openingAttendances,
      unifiedWorkLocations,
      stores,
      kioskNameMap,
      storeNameMap,
      computeDirectManagerUidsForTarget,
      dispatchPush,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const reviewAttendanceAdjustment = useCallback(
    async (reqId: string, decision: 'approved' | 'rejected', reviewNote = '') => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(reqId, 'ID đề xuất bổ sung công');
      const req = attendanceAdjustmentRequests.find((r) => r.id === reqId);
      if (!req) throw new Error('Không tìm thấy đề xuất bổ sung chấm công.');
      if (req.status !== 'pending') {
        throw new Error('Đề xuất này đã được xử lý trước đó.');
      }
      if (req.userUid === firebaseUser.uid || req.userId === currentUser.id) {
        throw new Error('Bạn không thể tự duyệt đề xuất bổ sung chấm công của chính mình.');
      }

      const targetStaff = staffProfilesRaw.find((u) => u.id === req.userId);
      const reqKioskStoreId = req.storeId || (req.kioskId ? resolveStoreIdForLocation(req.kioskId, takeawayKiosks) : '');
      const isAdminOrOwner =
        sessionCapabilities.role === 'admin' || sessionCapabilities.role === 'owner';
      const canReview =
        isAdminOrOwner ||
        (req.requestType === 'opening_assignment' &&
          (sessionCapabilities.canScheduleOpenings || isManagerOrAboveRole(sessionCapabilities.role))) ||
        canActorInterveneAttendance({
          actorUserId: currentUser.id,
          actorUid: firebaseUser.uid,
          actorRole: sessionCapabilities.role,
          actorStoreId: currentUser.storeId,
          actorDepartment: currentUser.department,
          actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
          actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
          target: targetStaff || {
            id: req.userId,
            role: 'staff',
            storeId: reqKioskStoreId,
            assignedStoreIds: reqKioskStoreId ? [reqKioskStoreId] : [],
          },
          kioskStoreId: reqKioskStoreId,
        });
      if (!canReview) {
        throw new Error('Bạn chỉ có quyền duyệt đề xuất chấm công cho nhân viên thuộc quyền quản lý trực tiếp.');
      }

      const cleanNote = clampString(reviewNote, 500);
      if (decision === 'rejected' && !cleanNote) {
        throw new Error('Vui lòng nhập lý do từ chối để nhân sự nắm rõ.');
      }
      assertPayrollPeriodUnlockedForDate(
        req.workDate,
        reqKioskStoreId,
        req.kioskId,
        'duyệt hoặc từ chối đề xuất bổ sung công trong tháng đã chốt'
      );

      const openingForReq = req.openingId ? openings.find((o) => o.id === req.openingId) : undefined;
      const assignmentForReq = req.assignmentId
        ? assignments.find((a) => a.id === req.assignmentId)
        : undefined;
      const unitLabel =
        req.requestType === 'opening_assignment'
          ? openingForReq?.locationName || openingForReq?.customerName || 'Điểm khai trương'
          : req.kioskId
          ? kioskNameMap.get(req.kioskId) || req.kioskId
          : storeNameMap.get(req.storeId) || req.storeId || 'Đơn vị';

      if (decision === 'rejected') {
        try {
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          const notifTitle = clampString(`Từ chối bổ sung công: ${req.shiftName}`, 200);
          const notifMsg = clampString(
            `${currentUser.internalName} đã từ chối đề xuất bổ sung công ngày ${formatDisplayDate(req.workDate)} tại ${unitLabel}. Lý do: ${cleanNote}`,
            1000
          );
          await runTransaction(db, async (tx) => {
            const reqRef = doc(db, 'attendanceAdjustmentRequests', req.id);
            const freshSnap = await tx.get(reqRef);
            if (!freshSnap.exists() || freshSnap.data().status !== 'pending') {
              throw new ConcurrentReviewError('Đề xuất bổ sung công này vừa được quản lý khác xử lý trước đó.');
            }
            tx.update(reqRef, {
              status: 'rejected',
              reviewedByUserId: currentUser.id,
              reviewedByUid: firebaseUser.uid,
              reviewedByName: currentUser.internalName,
              reviewedAt: serverTimestamp(),
              reviewNote: cleanNote,
              updatedAt: serverTimestamp(),
            });
            tx.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: req.userId,
              recipientUid: req.userUid,
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: req.openingId || '',
              kioskId: req.kioskId || '',
              type: 'attendance_adjustment_result',
              title: notifTitle,
              message: notifMsg,
              requiresConfirmation: false,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });

          dispatchPush(
            [req.userId],
            notifTitle,
            notifMsg,
            req.openingId || undefined,
            false,
            req.kioskId || undefined
          );
          void recordAuditLog({
            module: req.requestType === 'opening_assignment' ? 'opening' : 'takeaway',
            actionType: 'attendance_adjust_review',
            targetType: 'attendance_adjustment',
            targetId: req.id,
            ...(req.kioskId ? { kioskId: req.kioskId } : {}),
            ...(req.storeId ? { storeId: req.storeId } : {}),
            ...(req.openingId ? { openingId: req.openingId } : {}),
            targetLabel: `${req.userName} · ${unitLabel}`,
            changes: [
              createAuditChange('status', 'Trạng thái đề xuất', 'Chờ duyệt', `Từ chối (${cleanNote})`)!,
            ],
            summary: `Từ chối đề xuất bổ sung công ${req.shiftName} (${formatDisplayDate(req.workDate)}) của ${req.userName}: ${cleanNote}`,
          });
          pushToast({
            title: 'Đã từ chối đề xuất bổ sung công',
            message: `Thông báo đã được gửi lại cho ${req.userName}.`,
            tone: 'info',
          });
        } catch (err) {
          if (err instanceof ConcurrentReviewError) {
            pushToast({ title: 'Đề xuất đã thay đổi trạng thái', message: err.message, tone: 'warning' });
            throw err;
          }
          handleFirestoreError(err, OperationType.UPDATE, `attendanceAdjustmentRequests/${req.id}`);
        }
        return;
      }

      // Approved flow: atomic transaction guarding status === 'pending' + updating shifts/attendances + notification
      let appliedShiftId = '';
      let appliedAttendanceId = '';
      const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const notifTitle = clampString(`Đã duyệt bổ sung công: ${req.shiftName}`, 200);
      const notifMsg = clampString(
        `${currentUser.internalName} đã duyệt đề xuất bổ sung công ngày ${formatDisplayDate(req.workDate)} tại ${unitLabel}${
          req.kioskId || req.requestType === 'opening_assignment' ? ' và ghi nhận vào bảng công.' : '.'
        }`,
        1000
      );

      try {
        await runTransaction(db, async (batch) => {
          const reqRef = doc(db, 'attendanceAdjustmentRequests', req.id);
          const freshSnap = await batch.get(reqRef);
          if (!freshSnap.exists() || freshSnap.data().status !== 'pending') {
            throw new ConcurrentReviewError('Đề xuất bổ sung công này vừa được quản lý khác xử lý trước đó.');
          }
          appliedShiftId = '';
          appliedAttendanceId = '';

          const isOpeningReq =
            req.requestType === 'opening_assignment' && Boolean(req.openingId) && Boolean(req.assignmentId);
          const oaId = isOpeningReq ? `oa_${req.assignmentId}` : '';
          const oaRef = oaId ? doc(db, 'openingAttendances', oaId) : null;
          const oaSnap = oaRef ? await batch.get(oaRef) : null;
          const asgSnap =
            isOpeningReq && req.assignmentId
              ? await batch.get(doc(db, 'assignments', req.assignmentId))
              : null;

          if (isOpeningReq && oaRef) {
            const liveAsgSession = (asgSnap?.exists()
              ? (asgSnap.data().session as WorkSession)
              : assignmentForReq?.session) || 'full_day';
            const times = getOpeningSessionTimes(liveAsgSession);
            const noteText = clampString(`Bổ sung công khai trương: ${req.reason}`, 300);
            const managerUids = computeDirectManagerUidsForTarget(
              targetStaff || {
                id: req.userId,
                role: 'staff',
                storeId: req.storeId,
                assignedStoreIds: req.storeId ? [req.storeId] : [],
              },
              undefined,
              req.storeId
            );

            const checkInDate = req.proposedCheckInTime
              ? buildLocalDateTimestamp(req.workDate, req.proposedCheckInTime)
              : null;
            const checkOutDate = req.proposedCheckOutTime
              ? buildLocalDateTimestamp(req.workDate, req.proposedCheckOutTime, {
                  startHHmm: req.proposedCheckInTime || times.startTime,
                })
              : null;
            const checkInTiming = checkInDate
              ? evaluateCheckInTiming({
                  workDate: req.workDate,
                  startTime: times.startTime,
                  earlyCheckInMinutes: 30,
                  lateGraceMinutes: 10,
                  nowMs: checkInDate.getTime(),
                })
              : null;
            const checkOutTiming = checkOutDate
              ? evaluateCheckOutTiming({
                  workDate: req.workDate,
                  startTime: times.startTime,
                  endTime: times.endTime,
                  nowMs: checkOutDate.getTime(),
                })
              : null;

            appliedShiftId = req.assignmentId!;
            appliedAttendanceId = oaId;

            if (oaSnap?.exists()) {
              const updatePayload: Record<string, unknown> = {
                sourceType: 'supplemental_request',
                adjustmentRequestId: req.id,
                managerUids,
                teamUids: activeTeamUids,
                updatedAt: serverTimestamp(),
              };
              if (
                (req.adjustmentTarget === 'check_in' || req.adjustmentTarget === 'both') &&
                checkInDate &&
                checkInTiming
              ) {
                updatePayload.checkInAt = Timestamp.fromDate(checkInDate);
                updatePayload.checkInStatus = checkInTiming.status;
                updatePayload.checkInNote = noteText;
              }
              if (
                (req.adjustmentTarget === 'check_out' || req.adjustmentTarget === 'both') &&
                checkOutDate &&
                checkOutTiming
              ) {
                updatePayload.checkOutAt = Timestamp.fromDate(checkOutDate);
                updatePayload.checkOutStatus = checkOutTiming.status;
                updatePayload.checkOutNote = noteText;
              }
              batch.update(oaRef, updatePayload);
            } else {
              if (!checkInDate || !checkInTiming) {
                throw new Error(
                  'Ca khai trương chưa có Check-in trước đó nên cần có giờ vào thực tế để tạo bản ghi công.'
                );
              }
              batch.set(oaRef, {
                id: oaId,
                openingId: req.openingId!,
                assignmentId: req.assignmentId!,
                userId: req.userId,
                userUid: req.userUid,
                storeId: req.storeId,
                workDate: req.workDate,
                session: liveAsgSession,
                shiftName: clampString(req.shiftName || `Khai trương · ${sessionLabel(liveAsgSession)}`, 80),
                expectedStartTime: times.startTime,
                expectedEndTime: times.endTime,
                checkInAt: Timestamp.fromDate(checkInDate),
                checkInLat: null,
                checkInLng: null,
                checkInDistanceMeters: null,
                checkInGpsWarning: false,
                checkInStatus: checkInTiming.status,
                checkInNote: noteText,
                checkOutAt: checkOutDate ? Timestamp.fromDate(checkOutDate) : null,
                checkOutLat: null,
                checkOutLng: null,
                checkOutDistanceMeters: null,
                checkOutGpsWarning: false,
                checkOutStatus: checkOutTiming ? checkOutTiming.status : null,
                checkOutNote: checkOutDate ? noteText : '',
                gpsMode: 'no_coords',
                sourceType: 'supplemental_request',
                adjustmentRequestId: req.id,
                managerUids,
                teamUids: activeTeamUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } else if (req.kioskId) {
            const kiosk = unifiedWorkLocations.find((k) => k.id === req.kioskId);
            const managerUids = computeDirectManagerUidsForTarget(
              targetStaff || {
                id: req.userId,
                role: 'staff',
                storeId: req.storeId || kiosk?.storeId || '',
                assignedStoreIds:
                  req.storeId || kiosk?.storeId ? [req.storeId || kiosk?.storeId || ''] : [],
              },
              undefined,
              req.storeId || kiosk?.storeId || ''
            );

            if (req.requestType === 'scheduled_shift') {
              appliedShiftId = req.shiftId;
              const shift = kioskShifts.find((s) => s.id === req.shiftId);
              const existingAtt = kioskAttendances.find((a) => a.shiftId === req.shiftId);
              const expectedStart = shift?.startTime || req.proposedCheckInTime || '08:00';
              const expectedEnd = shift?.endTime || req.proposedCheckOutTime || expectedStart;
              const noteText = clampString(`Bổ sung công: ${req.reason}`, 300);

              const checkInDate = req.proposedCheckInTime
                ? buildLocalDateTimestamp(req.workDate, req.proposedCheckInTime)
                : null;
              const checkOutDate = req.proposedCheckOutTime
                ? buildLocalDateTimestamp(req.workDate, req.proposedCheckOutTime, {
                    startHHmm: req.proposedCheckInTime || expectedStart,
                  })
                : null;
              const checkInTiming = checkInDate
                ? evaluateCheckInTiming({
                    workDate: req.workDate,
                    startTime: expectedStart,
                    earlyCheckInMinutes: shift?.earlyCheckInMinutes ?? 30,
                    lateGraceMinutes: shift?.lateGraceMinutes ?? 10,
                    nowMs: checkInDate.getTime(),
                  })
                : null;
              const checkOutTiming = checkOutDate
                ? evaluateCheckOutTiming({
                    workDate: req.workDate,
                    startTime: expectedStart,
                    endTime: expectedEnd,
                    nowMs: checkOutDate.getTime(),
                  })
                : null;

              if (existingAtt) {
                appliedAttendanceId = existingAtt.id;
                const updatePayload: Record<string, unknown> = {
                  sourceType: 'supplemental_request',
                  adjustmentRequestId: req.id,
                  managerUids,
                  updatedAt: serverTimestamp(),
                };
                if (
                  (req.adjustmentTarget === 'check_in' || req.adjustmentTarget === 'both') &&
                  checkInDate &&
                  checkInTiming
                ) {
                  updatePayload.checkInAt = Timestamp.fromDate(checkInDate);
                  updatePayload.checkInStatus = checkInTiming.status;
                  updatePayload.checkInNote = noteText;
                }
                if (
                  (req.adjustmentTarget === 'check_out' || req.adjustmentTarget === 'both') &&
                  checkOutDate &&
                  checkOutTiming
                ) {
                  updatePayload.checkOutAt = Timestamp.fromDate(checkOutDate);
                  updatePayload.checkOutStatus = checkOutTiming.status;
                  updatePayload.checkOutNote = noteText;
                }
                batch.update(doc(db, 'kioskAttendances', existingAtt.id), updatePayload);
              } else {
                if (!checkInDate || !checkInTiming) {
                  throw new Error(
                    'Ca làm chưa có Check-in trước đó nên cần có giờ vào thực tế để tạo bản ghi công.'
                  );
                }
                appliedAttendanceId = `att_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
                batch.set(doc(db, 'kioskAttendances', appliedAttendanceId), {
                  id: appliedAttendanceId,
                  shiftId: req.shiftId,
                  kioskId: req.kioskId,
                  userId: req.userId,
                  userUid: req.userUid,
                  workDate: req.workDate,
                  shiftName: req.shiftName,
                  expectedStartTime: expectedStart,
                  expectedEndTime: expectedEnd,
                  checkInAt: Timestamp.fromDate(checkInDate),
                  checkInLat: null,
                  checkInLng: null,
                  checkInDistanceMeters: null,
                  checkInGpsWarning: false,
                  checkInStatus: checkInTiming.status,
                  checkInNote: noteText,
                  noticeAcknowledged: true,
                  checkOutAt: checkOutDate ? Timestamp.fromDate(checkOutDate) : null,
                  checkOutLat: null,
                  checkOutLng: null,
                  checkOutDistanceMeters: null,
                  checkOutGpsWarning: false,
                  checkOutStatus: checkOutTiming ? checkOutTiming.status : null,
                  checkOutNote: checkOutDate ? noteText : '',
                  sourceType: 'supplemental_request',
                  adjustmentRequestId: req.id,
                  managerUids,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            } else {
              // Unscheduled shift at kiosk -> create kioskShift + kioskAttendance atomically
              const startTime = req.proposedCheckInTime || req.proposedCheckOutTime || '08:00';
              const endTime = req.proposedCheckOutTime || startTime;
              appliedShiftId = `ksh_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
              appliedAttendanceId = `att_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
              const noteText = clampString(`Ca phát sinh: ${req.reason}`, 300);

              const checkInDate = buildLocalDateTimestamp(req.workDate, startTime);
              const checkOutDate = req.proposedCheckOutTime
                ? buildLocalDateTimestamp(req.workDate, req.proposedCheckOutTime, {
                    startHHmm: startTime,
                  })
                : null;

              batch.set(doc(db, 'kioskShifts', appliedShiftId), {
                id: appliedShiftId,
                kioskId: req.kioskId,
                userId: req.userId,
                assigneeUid: req.userUid,
                workDate: req.workDate,
                shiftTemplateId: 'supplemental',
                shiftName: req.shiftName,
                startTime,
                endTime,
                earlyCheckInMinutes: 30,
                lateGraceMinutes: 10,
                status: 'scheduled',
                notes: clampString(`Ca phát sinh (bổ sung công): ${req.reason}`, 500),
                sourceType: 'supplemental_request',
                adjustmentRequestId: req.id,
                createdBy: currentUser.id,
                createdByUid: firebaseUser.uid,
                managerUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });

              batch.set(doc(db, 'kioskAttendances', appliedAttendanceId), {
                id: appliedAttendanceId,
                shiftId: appliedShiftId,
                kioskId: req.kioskId,
                userId: req.userId,
                userUid: req.userUid,
                workDate: req.workDate,
                shiftName: req.shiftName,
                expectedStartTime: startTime,
                expectedEndTime: endTime,
                checkInAt: Timestamp.fromDate(checkInDate),
                checkInLat: null,
                checkInLng: null,
                checkInDistanceMeters: null,
                checkInGpsWarning: false,
                checkInStatus: 'on_time',
                checkInNote: noteText,
                noticeAcknowledged: true,
                checkOutAt: checkOutDate ? Timestamp.fromDate(checkOutDate) : null,
                checkOutLat: null,
                checkOutLng: null,
                checkOutDistanceMeters: null,
                checkOutGpsWarning: false,
                checkOutStatus: checkOutDate ? 'completed' : null,
                checkOutNote: checkOutDate ? noteText : '',
                sourceType: 'supplemental_request',
                adjustmentRequestId: req.id,
                managerUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }

          batch.update(doc(db, 'attendanceAdjustmentRequests', req.id), {
            status: 'approved',
            reviewedByUserId: currentUser.id,
            reviewedByUid: firebaseUser.uid,
            reviewedByName: currentUser.internalName,
            reviewedAt: serverTimestamp(),
            reviewNote: cleanNote,
            appliedShiftId,
            appliedAttendanceId,
            updatedAt: serverTimestamp(),
          });

          batch.set(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientUserId: req.userId,
            recipientUid: req.userUid,
            actorUserId: currentUser.id,
            actorUid: firebaseUser.uid,
            openingId: req.openingId || '',
            kioskId: req.kioskId || '',
            type: 'attendance_adjustment_result',
            title: notifTitle,
            message: notifMsg,
            requiresConfirmation: false,
            isRead: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        dispatchPush(
          [req.userId],
          notifTitle,
          notifMsg,
          req.openingId || undefined,
          false,
          req.kioskId || undefined
        );
        void recordAuditLog({
          module: req.requestType === 'opening_assignment' ? 'opening' : 'takeaway',
          actionType: 'attendance_adjust_review',
          targetType: 'attendance_adjustment',
          targetId: req.id,
          ...(req.kioskId ? { kioskId: req.kioskId } : {}),
          ...(req.storeId ? { storeId: req.storeId } : {}),
          ...(req.openingId ? { openingId: req.openingId } : {}),
          targetLabel: `${req.userName} · ${unitLabel}`,
          changes: [
            createAuditChange('status', 'Trạng thái đề xuất', 'Chờ duyệt', 'Đã duyệt & Ghi công')!,
          ],
          summary: `Duyệt đề xuất bổ sung công ${req.shiftName} (${formatDisplayDate(req.workDate)}) của ${req.userName} tại ${unitLabel}`,
        });
        pushToast({
          title: 'Đã duyệt & ghi nhận công',
          message: `${req.userName} · ${req.shiftName} (${formatDisplayDate(req.workDate)}) đã được cập nhật.`,
          tone: 'success',
        });
      } catch (err) {
        if (err instanceof ConcurrentReviewError) {
          pushToast({ title: 'Đề xuất đã thay đổi trạng thái', message: err.message, tone: 'warning' });
          throw err;
        }
        handleFirestoreError(err, OperationType.UPDATE, `attendanceAdjustmentRequests/${req.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      attendanceAdjustmentRequests,
      staffProfilesRaw,
      sessionCapabilities.role,
      sessionCapabilities.canApproveGoogleLink,
      sessionCapabilities.canScheduleOpenings,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      unifiedWorkLocations,
      kioskShifts,
      kioskAttendances,
      openings,
      assignments,
      activeTeamUids,
      kioskNameMap,
      storeNameMap,
      computeDirectManagerUidsForTarget,
      dispatchPush,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const cancelAttendanceAdjustment = useCallback(
    async (reqId: string) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(reqId, 'ID đề xuất');
      const req = attendanceAdjustmentRequests.find((r) => r.id === reqId);
      if (!req) throw new Error('Không tìm thấy đề xuất cần hủy.');
      if (req.userUid !== firebaseUser.uid && req.userId !== currentUser.id) {
        throw new Error('Bạn chỉ có thể hủy đề xuất của chính mình.');
      }
      if (req.status !== 'pending') {
        throw new Error('Đề xuất này đã được xử lý trước đó.');
      }
      assertPayrollPeriodUnlockedForDate(
        req.workDate,
        req.storeId,
        req.kioskId,
        'hủy đề xuất bổ sung công trong tháng đã chốt'
      );

      try {
        await updateDoc(doc(db, 'attendanceAdjustmentRequests', req.id), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'attendance_adjust_cancel',
          targetType: 'attendance_adjustment',
          targetId: req.id,
          ...(req.kioskId ? { kioskId: req.kioskId } : {}),
          ...(req.storeId ? { storeId: req.storeId } : {}),
          targetLabel: `${req.shiftName} (${formatDisplayDate(req.workDate)})`,
          summary: `${currentUser.internalName} tự hủy đề xuất bổ sung công ${req.shiftName} (${formatDisplayDate(req.workDate)})`,
        });
        pushToast({
          title: 'Đã hủy đề xuất bổ sung công',
          message: `${req.shiftName} (${formatDisplayDate(req.workDate)}) đã được hủy.`,
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `attendanceAdjustmentRequests/${req.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      attendanceAdjustmentRequests,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  // --- OVERTIME (TANG CA) REQUEST & APPROVAL ---

  const submitOvertimeRequest = useCallback(
    async (input: OvertimeRequestPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!isSelfAttendanceRole(sessionCapabilities.role)) {
        throw new Error('Chỉ vai trò Nhân viên mới gửi đề xuất tăng ca cá nhân.');
      }

      const attendanceId = clampString(input.attendanceId, 128);
      assertValidId(attendanceId, 'Bản ghi chấm công');
      const att = kioskAttendances.find((a) => a.id === attendanceId);
      if (!att) throw new Error('Không tìm thấy bản ghi chấm công cần đề xuất tăng ca.');
      if (att.userId !== currentUser.id) {
        throw new Error('Bạn chỉ được đề xuất tăng ca cho bản ghi chấm công của chính mình.');
      }
      if (!att.checkInAt || !att.checkOutAt) {
        throw new Error('Chỉ được đề xuất tăng ca sau khi đã hoàn tất Check-in và Check-out.');
      }

      const existingActive = overtimeRequests.find(
        (r) =>
          r.attendanceId === att.id &&
          (r.status === 'pending' || r.status === 'approved')
      );
      if (existingActive) {
        throw new Error(
          existingActive.status === 'approved'
            ? 'Ca làm này đã có đơn tăng ca được duyệt.'
            : 'Ca làm này đã có đơn đề xuất tăng ca đang chờ duyệt.'
        );
      }

      const kiosk = unifiedWorkLocations.find((k) => k.id === att.kioskId);
      const storeId = att.storeId || kiosk?.storeId || resolveStoreIdForLocation(att.kioskId, takeawayKiosks);
      assertPayrollPeriodUnlockedForDate(
        att.workDate,
        storeId,
        att.kioskId,
        'đề xuất tăng ca trong tháng đã chốt'
      );

      const extra = computeAttendanceExtraMinutes({
        workDate: att.workDate,
        expectedStartTime: att.expectedStartTime,
        expectedEndTime: att.expectedEndTime,
        checkInAt: att.checkInAt,
        checkOutAt: att.checkOutAt,
      });
      if (extra.totalExtraMinutes <= 0) {
        throw new Error('Ca làm này không có phút làm dư (vào sớm hoặc ra trễ) để đề xuất tăng ca.');
      }

      const scope: OvertimeScopeKind = VALID_OVERTIME_SCOPES.includes(input.scope)
        ? input.scope
        : extra.earlyMinutes > 0 && extra.lateMinutes > 0
        ? 'both'
        : extra.earlyMinutes > 0
        ? 'early'
        : 'late';

      const maxScopeMinutes =
        scope === 'early'
          ? extra.earlyMinutes
          : scope === 'late'
          ? extra.lateMinutes
          : extra.totalExtraMinutes;
      if (maxScopeMinutes <= 0) {
        throw new Error(`Không có phút dư cho loại "${overtimeScopeLabel(scope)}".`);
      }

      const requestedMinutes = Math.min(
        maxScopeMinutes,
        Math.max(1, Math.round(Number(input.requestedMinutes) || maxScopeMinutes))
      );
      const reason = clampString(input.reason, 500);
      if (reason.length < 3) {
        throw new Error('Vui lòng nhập lý do tăng ca (tối thiểu 3 ký tự).');
      }

      const reqId = `ot_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const unitLabel = kiosk?.name || storeNameMap.get(storeId) || 'Điểm làm việc';
      const managerUids = computeDirectManagerUidsForTarget(currentUser, undefined, storeId);

      const scopedManagers = staffProfilesRaw.filter(
        (p) =>
          p.isActive &&
          p.id !== currentUser.id &&
          (hasGlobalTakeawayAccessRole(p.role) ||
            ((p.role === 'chain_manager' || p.role === 'store_manager' || p.role === 'shop_manager') &&
              (p.assignedKioskIds.includes(att.kioskId) ||
                (Boolean(storeId) && p.assignedStoreIds.includes(storeId)))))
      );

      const notifTitle = clampString(`Đề xuất tăng ca: ${currentUser.internalName}`, 200);
      const notifMsg = clampString(
        `${currentUser.internalName} đề xuất tăng ca ${requestedMinutes} phút (${overtimeScopeLabel(scope)}) cho ${att.shiftName} ngày ${formatDisplayDate(att.workDate)} tại ${unitLabel}. Lý do: ${reason}`,
        1000
      );

      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) =>
            batch.set(doc(db, 'overtimeRequests', reqId), {
              id: reqId,
              attendanceId: att.id,
              shiftId: att.shiftId,
              kioskId: att.kioskId,
              storeId,
              userId: currentUser.id,
              userUid: firebaseUser.uid,
              userName: clampString(currentUser.internalName, 120),
              userCode: sanitizeStaffCodeForDoc(currentUser.staffCode),
              workDate: att.workDate,
              shiftName: att.shiftName,
              expectedStartTime: att.expectedStartTime,
              expectedEndTime: att.expectedEndTime,
              earlyMinutes: extra.earlyMinutes,
              lateMinutes: extra.lateMinutes,
              requestedMinutes,
              scope,
              reason,
              status: 'pending',
              approvedMinutes: 0,
              multiplier: null,
              reviewNote: '',
              reviewedByUserId: '',
              reviewedByUid: '',
              reviewedByName: '',
              reviewedAt: null,
              managerUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
        ];

        for (const mgr of scopedManagers) {
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: mgr.id,
              recipientUid: mgr.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: '',
              kioskId: att.kioskId,
              type: 'overtime_request',
              title: notifTitle,
              message: notifMsg,
              requiresConfirmation: false,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }

        await commitInChunks(ops);
        dispatchPush(
          scopedManagers.map((m) => m.id),
          notifTitle,
          notifMsg,
          undefined,
          false,
          att.kioskId
        );
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'overtime_request',
          targetType: 'overtime_request',
          targetId: reqId,
          kioskId: att.kioskId,
          ...(storeId ? { storeId } : {}),
          targetLabel: `${unitLabel} · ${att.shiftName} (${formatDisplayDate(att.workDate)})`,
          summary: `${currentUser.internalName} đề xuất tăng ca ${requestedMinutes}p (${overtimeScopeLabel(scope)}) cho ${att.shiftName} ngày ${formatDisplayDate(att.workDate)}`,
        });
        pushToast({
          title: 'Đã gửi đề xuất tăng ca',
          message: `${requestedMinutes} phút (${overtimeScopeLabel(scope)}) · Chờ quản lý duyệt và chọn hệ số.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `overtimeRequests/${reqId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      kioskAttendances,
      overtimeRequests,
      unifiedWorkLocations,
      takeawayKiosks,
      storeNameMap,
      staffProfilesRaw,
      computeDirectManagerUidsForTarget,
      dispatchPush,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const reviewOvertimeRequest = useCallback(
    async (
      reqId: string,
      decision: 'approved' | 'rejected',
      options?: {
        approvedMinutes?: number;
        multiplier?: OvertimeMultiplier;
        reviewNote?: string;
      }
    ) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(reqId, 'ID đề xuất tăng ca');
      const req = overtimeRequests.find((r) => r.id === reqId);
      if (!req) throw new Error('Không tìm thấy đề xuất tăng ca cần duyệt.');
      if (req.status !== 'pending') {
        throw new Error('Đề xuất tăng ca này đã được xử lý trước đó.');
      }

      const targetStaff = staffProfilesRaw.find((u) => u.id === req.userId);
      const reqStoreId =
        req.storeId || resolveStoreIdForLocation(req.kioskId, takeawayKiosks);
      const canReview = canActorSuperviseTargetStaff({
        actorUserId: currentUser.id,
        actorUid: firebaseUser.uid,
        actorRole: sessionCapabilities.role,
        actorStoreId: currentUser.storeId,
        actorDepartment: currentUser.department,
        actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
        actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
        target: targetStaff || {
          id: req.userId,
          role: 'staff',
          storeId: reqStoreId,
          assignedStoreIds: reqStoreId ? [reqStoreId] : [],
        },
        kioskStoreId: reqStoreId || undefined,
      });
      if (!canReview) {
        throw new Error('Bạn không có quyền duyệt đề xuất tăng ca của nhân viên này.');
      }

      assertPayrollPeriodUnlockedForDate(
        req.workDate,
        reqStoreId,
        req.kioskId,
        'duyệt/từ chối tăng ca trong tháng đã chốt'
      );

      const cleanNote = clampString(options?.reviewNote || '', 500);
      if (decision === 'rejected' && cleanNote.length < 3) {
        throw new Error('Vui lòng nhập lý do từ chối tăng ca (tối thiểu 3 ký tự).');
      }

      const maxExtra = Math.max(1, (req.earlyMinutes || 0) + (req.lateMinutes || 0));
      const approvedMinutes =
        decision === 'approved'
          ? Math.min(maxExtra, Math.max(1, Math.round(Number(options?.approvedMinutes ?? req.requestedMinutes))))
          : 0;
      const multiplier: OvertimeMultiplier = sanitizeOvertimeMultiplier(options?.multiplier ?? 1.5);
      const unitLabel = kioskNameMap.get(req.kioskId) || storeNameMap.get(reqStoreId) || 'Điểm làm việc';

      const notifTitle = clampString(
        decision === 'approved'
          ? `Đã duyệt tăng ca (${multiplier}x)`
          : 'Từ chối đề xuất tăng ca',
        200
      );
      const notifMsg = clampString(
        decision === 'approved'
          ? `${currentUser.internalName} đã duyệt ${approvedMinutes} phút tăng ca (hệ số ${multiplier}x) cho ${req.shiftName} ngày ${formatDisplayDate(req.workDate)} tại ${unitLabel}.${cleanNote ? ` Ghi chú: ${cleanNote}` : ''}`
          : `${currentUser.internalName} từ chối đề xuất tăng ca cho ${req.shiftName} ngày ${formatDisplayDate(req.workDate)} tại ${unitLabel}. Lý do: ${cleanNote}`,
        1000
      );

      try {
        const reqRef = doc(db, 'overtimeRequests', req.id);
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(reqRef);
          if (!snap.exists()) throw new ConcurrentReviewError('Đề xuất tăng ca không còn tồn tại.');
          if (snap.data()?.status !== 'pending') {
            throw new ConcurrentReviewError('Đề xuất tăng ca này vừa được quản lý khác xử lý.');
          }
          tx.update(reqRef, {
            status: decision,
            approvedMinutes,
            multiplier: decision === 'approved' ? multiplier : null,
            reviewNote: cleanNote,
            reviewedByUserId: currentUser.id,
            reviewedByUid: firebaseUser.uid,
            reviewedByName: clampString(currentUser.internalName, 120),
            reviewedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
        await setDoc(doc(db, 'notifications', notifId), {
          id: notifId,
          recipientUserId: req.userId,
          recipientUid: req.userUid || targetStaff?.linkedUid || '',
          actorUserId: currentUser.id,
          actorUid: firebaseUser.uid,
          openingId: '',
          kioskId: req.kioskId,
          type: 'overtime_result',
          title: notifTitle,
          message: notifMsg,
          requiresConfirmation: false,
          isRead: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        dispatchPush([req.userId], notifTitle, notifMsg, undefined, false, req.kioskId);
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'overtime_review',
          targetType: 'overtime_request',
          targetId: req.id,
          kioskId: req.kioskId,
          ...(reqStoreId ? { storeId: reqStoreId } : {}),
          targetLabel: `${req.userName} · ${req.shiftName} (${formatDisplayDate(req.workDate)})`,
          changes: [
            createAuditChange(
              'overtime',
              'Duyệt tăng ca',
              `Chờ duyệt (${req.requestedMinutes}p)`,
              decision === 'approved'
                ? `Đã duyệt ${approvedMinutes}p · Hệ số ${multiplier}x`
                : `Từ chối (${cleanNote})`
            )!,
          ],
          summary:
            decision === 'approved'
              ? `${currentUser.internalName} duyệt tăng ca ${approvedMinutes}p (${multiplier}x) cho ${req.userName} (${req.shiftName}, ${formatDisplayDate(req.workDate)})`
              : `${currentUser.internalName} từ chối tăng ca của ${req.userName} (${req.shiftName}, ${formatDisplayDate(req.workDate)}): ${cleanNote}`,
        });
        pushToast({
          title: decision === 'approved' ? `Đã duyệt tăng ca (${multiplier}x)` : 'Đã từ chối đề xuất tăng ca',
          message:
            decision === 'approved'
              ? `${req.userName} · ${approvedMinutes} phút × ${multiplier}x đã tự động tính vào bảng lương.`
              : `${req.userName} đã nhận thông báo từ chối.`,
          tone: decision === 'approved' ? 'success' : 'info',
        });
      } catch (err) {
        if (err instanceof ConcurrentReviewError) {
          throw err;
        }
        handleFirestoreError(err, OperationType.UPDATE, `overtimeRequests/${req.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      overtimeRequests,
      staffProfilesRaw,
      takeawayKiosks,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      kioskNameMap,
      storeNameMap,
      dispatchPush,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const cancelOvertimeRequest = useCallback(
    async (reqId: string) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(reqId, 'ID đề xuất tăng ca');
      const req = overtimeRequests.find((r) => r.id === reqId);
      if (!req) throw new Error('Không tìm thấy đề xuất tăng ca cần hủy.');
      if (req.userUid !== firebaseUser.uid && req.userId !== currentUser.id) {
        throw new Error('Bạn chỉ có thể hủy đề xuất tăng ca của chính mình.');
      }
      if (req.status !== 'pending') {
        throw new Error('Đề xuất tăng ca này đã được xử lý trước đó.');
      }
      assertPayrollPeriodUnlockedForDate(
        req.workDate,
        req.storeId,
        req.kioskId,
        'hủy đề xuất tăng ca trong tháng đã chốt'
      );

      try {
        await updateDoc(doc(db, 'overtimeRequests', req.id), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'overtime_cancel',
          targetType: 'overtime_request',
          targetId: req.id,
          kioskId: req.kioskId,
          ...(req.storeId ? { storeId: req.storeId } : {}),
          targetLabel: `${req.shiftName} (${formatDisplayDate(req.workDate)})`,
          summary: `${currentUser.internalName} tự hủy đề xuất tăng ca ${req.shiftName} (${formatDisplayDate(req.workDate)})`,
        });
        pushToast({
          title: 'Đã hủy đề xuất tăng ca',
          message: `${req.shiftName} (${formatDisplayDate(req.workDate)}) đã được hủy.`,
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `overtimeRequests/${req.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      overtimeRequests,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const submitSalaryAdvance = useCallback(
    async (input: SalaryAdvancePayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');

      const storeId = clampString(input.storeId, 128);
      assertValidId(storeId, 'Cửa hàng/Đơn vị');
      const store = stores.find((s) => s.id === storeId);
      if (!store) throw new Error('Vui lòng chọn Cửa hàng/Đơn vị hợp lệ.');

      const kioskId = clampString(input.kioskId || '', 128);
      if (kioskId) {
        assertValidId(kioskId, 'Quầy Takeaway');
        if (!takeawayKiosks.some((k) => k.id === kioskId)) {
          throw new Error('Quầy Takeaway đã chọn không tồn tại.');
        }
      }

      const amount = validateSalaryAdvanceAmount(input.amount);
      const targetMonth = validateTargetMonthYM(input.targetMonth);
      const neededDate = validateDateYMD(input.neededDate, 'Ngày mong muốn nhận');
      const reason = clampString(input.reason, 500);
      if (reason.length < 5) {
        throw new Error('Vui lòng nhập lý do ứng lương (tối thiểu 5 ký tự).');
      }
      assertPayrollPeriodUnlockedForMonth(
        targetMonth,
        storeId,
        'gửi đề xuất ứng lương cho kỳ đã chốt'
      );

      const { profiles: scopedApprovers, managerUids } = resolveScopedManagerProfilesForUnit({
        storeId,
        kioskId,
        requireTakeawayAccess: false,
        excludeUserId: currentUser.id,
      });
      const boundMgrUids = boundTeamUids([...managerUids, firebaseUser.uid]);
      const reqId = `adv_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const unitLabel = store.code ? `${store.code} · ${store.name}` : store.name;
      const amountText = formatCurrencyVND(amount);
      const notifTitle = clampString(`Đề xuất ứng lương: ${currentUser.internalName}`, 200);
      const notifMsg = clampString(
        `${currentUser.internalName}${currentUser.staffCode ? ` (${currentUser.staffCode})` : ''} đề xuất ứng ${amountText} (kỳ ${targetMonth}, nhận ${formatDisplayDate(neededDate)}) tại ${unitLabel}. Lý do: ${reason}`,
        1000
      );

      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) =>
            batch.set(doc(db, 'salaryAdvanceRequests', reqId), {
              id: reqId,
              userId: currentUser.id,
              userUid: firebaseUser.uid,
              userName: currentUser.internalName,
              userCode: String(currentUser.staffCode || ''),
              storeId,
              kioskId,
              amount,
              targetMonth,
              neededDate,
              reason,
              status: 'pending',
              managerReviewedByUserId: '',
              managerReviewedByUid: '',
              managerReviewedByName: '',
              managerReviewedAt: null,
              managerReviewNote: '',
              reviewedByUserId: '',
              reviewedByUid: '',
              reviewedByName: '',
              reviewedAt: null,
              reviewNote: '',
              disbursedByUserId: '',
              disbursedByUid: '',
              disbursedByName: '',
              disbursedAt: null,
              disbursementNote: '',
              managerUids: boundMgrUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
        ];

        for (const mgr of scopedApprovers) {
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: mgr.id,
              recipientUid: mgr.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: '',
              kioskId: kioskId || '',
              type: 'salary_advance_request',
              title: notifTitle,
              message: notifMsg,
              requiresConfirmation: false,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }

        await commitInChunks(ops);
        dispatchPush(
          scopedApprovers.map((m) => m.id),
          notifTitle,
          notifMsg,
          undefined,
          false,
          kioskId || undefined
        );
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'salary_advance_request',
          targetType: 'salary_advance',
          targetId: reqId,
          storeId,
          ...(kioskId ? { kioskId } : {}),
          targetLabel: `${unitLabel} · ${amountText}`,
          summary: `${currentUser.internalName} gửi đề xuất ứng lương ${amountText} kỳ ${targetMonth} tại ${unitLabel}`,
        });
        pushToast({
          title: 'Đã gửi đề xuất ứng lương',
          message: `Yêu cầu ứng ${amountText} đã được chuyển tới cấp quản lý duyệt.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `salaryAdvanceRequests/${reqId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      stores,
      takeawayKiosks,
      resolveScopedManagerProfilesForUnit,
      dispatchPush,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForMonth,
    ]
  );

  const reviewSalaryAdvance = useCallback(
    async (reqId: string, decision: 'approved' | 'rejected', reviewNote = '') => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(reqId, 'ID đề xuất ứng lương');
      const req = salaryAdvanceRequests.find((r) => r.id === reqId);
      if (!req) throw new Error('Không tìm thấy đề xuất ứng lương.');
      if (req.userUid === firebaseUser.uid || req.userId === currentUser.id) {
        throw new Error('Bạn không thể tự duyệt đề xuất ứng lương của chính mình.');
      }

      const reviewStep = canActorReviewSalaryAdvanceStep({
        actorUid: firebaseUser.uid,
        actorUserId: currentUser.id,
        actorRole: sessionCapabilities.role,
        actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
        actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
        request: req,
      });
      if (!reviewStep) {
        if (req.status === 'manager_approved') {
          throw new Error(
            'Đề xuất đã qua Cấp 1 (Quản lý), hiện chỉ Owner hoặc Admin mới có quyền chốt duyệt cuối.'
          );
        }
        if (req.status !== 'pending') {
          throw new Error('Đề xuất ứng lương này đã hoàn tất xử lý trước đó.');
        }
        throw new Error('Bạn không nằm trong phạm vi duyệt đề xuất ứng lương này.');
      }

      const cleanNote = clampString(reviewNote, 500);
      if (decision === 'rejected' && !cleanNote) {
        throw new Error('Vui lòng nhập lý do từ chối đề xuất ứng lương.');
      }
      assertPayrollPeriodUnlockedForMonth(
        req.targetMonth,
        req.storeId,
        'duyệt hoặc từ chối ứng lương trong kỳ đã chốt'
      );

      const amountText = formatCurrencyVND(req.amount);
      const unitLabel = storeNameMap.get(req.storeId) || req.storeId;
      const isStage1Approve = reviewStep === 'stage1' && decision === 'approved';
      const nextStatus: SalaryAdvanceStatus = isStage1Approve ? 'manager_approved' : decision;

      const notifTitle = clampString(
        isStage1Approve
          ? `QL đã duyệt bước 1 ứng lương: ${amountText}`
          : decision === 'approved'
          ? `Đã chốt duyệt ứng lương: ${amountText}`
          : `Từ chối ứng lương: ${amountText}`,
        200
      );
      const notifMsg = clampString(
        isStage1Approve
          ? `${currentUser.internalName} (Quản lý) đã xác nhận bước 1 khoản ứng ${amountText} (kỳ ${req.targetMonth}) tại ${unitLabel} và chuyển Owner/Admin duyệt cuối.${cleanNote ? ` Ghi chú: ${cleanNote}` : ''}`
          : decision === 'approved'
          ? `${currentUser.internalName} đã chốt duyệt khoản ứng lương ${amountText} (kỳ ${req.targetMonth}) tại ${unitLabel}.${cleanNote ? ` Ghi chú: ${cleanNote}` : ''}`
          : `${currentUser.internalName} đã từ chối đề xuất ứng lương ${amountText} (kỳ ${req.targetMonth}). Lý do: ${cleanNote}`,
        1000
      );

      const finalApprovers = isStage1Approve
        ? staffProfilesRaw.filter((p) => {
            if (!p.isActive) return false;
            if (p.id === req.userId || p.id === currentUser.id) return false;
            if (p.linkedUid && (p.linkedUid === req.userUid || p.linkedUid === firebaseUser.uid)) {
              return false;
            }
            const r = normalizeUserRole(p.role);
            return r === 'owner' || r === 'admin';
          })
        : [];

      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) =>
            batch.update(
              doc(db, 'salaryAdvanceRequests', req.id),
              reviewStep === 'stage1'
                ? {
                    status: nextStatus,
                    managerReviewedByUserId: currentUser.id,
                    managerReviewedByUid: firebaseUser.uid,
                    managerReviewedByName: currentUser.internalName,
                    managerReviewedAt: serverTimestamp(),
                    managerReviewNote: cleanNote,
                    updatedAt: serverTimestamp(),
                  }
                : {
                    status: nextStatus,
                    reviewedByUserId: currentUser.id,
                    reviewedByUid: firebaseUser.uid,
                    reviewedByName: currentUser.internalName,
                    reviewedAt: serverTimestamp(),
                    reviewNote: cleanNote,
                    updatedAt: serverTimestamp(),
                  }
            ),
          (batch) => {
            const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: req.userId,
              recipientUid: req.userUid,
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: '',
              kioskId: req.kioskId || '',
              type: 'salary_advance_result',
              title: notifTitle,
              message: notifMsg,
              requiresConfirmation: false,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          },
        ];

        const stage2Title = clampString(`Ứng lương chờ chốt duyệt: ${req.userName}`, 200);
        const stage2Msg = clampString(
          `${currentUser.internalName} đã duyệt Cấp 1 đề xuất ứng ${amountText} (kỳ ${req.targetMonth}) của ${req.userName} tại ${unitLabel}. Vui lòng kiểm tra và chốt duyệt.`,
          1000
        );
        for (const approver of finalApprovers) {
          const nId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'notifications', nId), {
              id: nId,
              recipientUserId: approver.id,
              recipientUid: approver.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: '',
              kioskId: req.kioskId || '',
              type: 'salary_advance_request',
              title: stage2Title,
              message: stage2Msg,
              requiresConfirmation: false,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }

        const expectedStatus = req.status;
        await runTransaction(db, async (tx) => {
          const reqRef = doc(db, 'salaryAdvanceRequests', req.id);
          const freshSnap = await tx.get(reqRef);
          if (!freshSnap.exists() || freshSnap.data().status !== expectedStatus) {
            throw new ConcurrentReviewError('Đề xuất ứng lương này vừa được quản lý khác xử lý trước đó.');
          }
          for (const op of ops) {
            op(tx as unknown as WriteBatch);
          }
        });

        dispatchPush([req.userId], notifTitle, notifMsg, undefined, false, req.kioskId || undefined);
        if (finalApprovers.length > 0) {
          dispatchPush(
            finalApprovers.map((a) => a.id),
            stage2Title,
            stage2Msg,
            undefined,
            false,
            req.kioskId || undefined
          );
        }

        const prevStatusLabel =
          req.status === 'manager_approved' ? 'QL đã duyệt (Chờ Owner/Admin)' : 'Chờ duyệt';
        const nextStatusLabel = isStage1Approve
          ? 'QL đã duyệt Cấp 1 (Chờ Owner/Admin)'
          : decision === 'approved'
          ? 'Đã chốt duyệt (Chờ chi)'
          : `Từ chối (${cleanNote})`;

        void recordAuditLog({
          module: 'takeaway',
          actionType: 'salary_advance_review',
          targetType: 'salary_advance',
          targetId: req.id,
          storeId: req.storeId,
          ...(req.kioskId ? { kioskId: req.kioskId } : {}),
          targetLabel: `${req.userName} · ${amountText}`,
          changes: [
            createAuditChange(
              'status',
              reviewStep === 'stage1' ? 'Duyệt Cấp 1 (Quản lý)' : 'Duyệt Cấp 2 (Owner/Admin)',
              prevStatusLabel,
              nextStatusLabel
            )!,
          ],
          summary: `${isStage1Approve ? 'Duyệt Cấp 1 (QL)' : decision === 'approved' ? 'Chốt duyệt Cấp 2' : 'Từ chối'} ứng lương ${amountText} cho ${req.userName}${cleanNote ? ` · ${cleanNote}` : ''}`,
        });
        pushToast({
          title: isStage1Approve
            ? 'Đã duyệt Cấp 1 · Chờ Owner/Admin chốt'
            : decision === 'approved'
            ? 'Đã chốt duyệt đề xuất ứng lương'
            : 'Đã từ chối đề xuất ứng lương',
          message: `${req.userName} · ${amountText}`,
          tone: decision === 'approved' ? 'success' : 'info',
        });
      } catch (err) {
        if (err instanceof ConcurrentReviewError) {
          pushToast({ title: 'Đề xuất đã thay đổi trạng thái', message: err.message, tone: 'warning' });
          throw err;
        }
        handleFirestoreError(err, OperationType.UPDATE, `salaryAdvanceRequests/${req.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      salaryAdvanceRequests,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      staffProfilesRaw,
      storeNameMap,
      dispatchPush,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForMonth,
    ]
  );

  const markSalaryAdvanceDisbursed = useCallback(
    async (reqId: string, disbursementNote = '') => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(reqId, 'ID đề xuất ứng lương');
      const req = salaryAdvanceRequests.find((r) => r.id === reqId);
      if (!req) throw new Error('Không tìm thấy đề xuất ứng lương.');
      if (req.status !== 'approved') {
        throw new Error('Chỉ có thể đánh dấu đã chi cho khoản ứng lương đã được duyệt.');
      }
      if (req.userUid === firebaseUser.uid || req.userId === currentUser.id) {
        throw new Error('Bạn không thể tự đánh dấu đã chi cho khoản ứng của chính mình.');
      }

      const canDisburse =
        canApproveSalaryAdvanceRole(sessionCapabilities.role) &&
        canManagerReviewScopedRequest({
          actorUid: firebaseUser.uid,
          actorRole: sessionCapabilities.role,
          actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
          actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
          requesterUid: req.userUid,
          requestStoreId: req.storeId,
          requestKioskId: req.kioskId,
        });
      if (!canDisburse) {
        throw new Error('Bạn không có quyền xác nhận chi tiền cho đề xuất này.');
      }
      assertPayrollPeriodUnlockedForMonth(
        req.targetMonth,
        req.storeId,
        'xác nhận chi ứng lương trong kỳ đã chốt'
      );

      const cleanNote = clampString(disbursementNote, 500);
      const amountText = formatCurrencyVND(req.amount);
      const notifTitle = clampString(`Đã chi ứng lương: ${amountText}`, 200);
      const notifMsg = clampString(
        `Khoản ứng lương ${amountText} (kỳ ${req.targetMonth}) đã được ${currentUser.internalName} xác nhận giải ngân.${cleanNote ? ` Ghi chú: ${cleanNote}` : ''}`,
        1000
      );

      try {
        const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
        await runTransaction(db, async (tx) => {
          const reqRef = doc(db, 'salaryAdvanceRequests', req.id);
          const freshSnap = await tx.get(reqRef);
          if (!freshSnap.exists() || freshSnap.data().status !== 'approved') {
            throw new ConcurrentReviewError('Khoản ứng lương này vừa được cập nhật trạng thái trước đó.');
          }
          tx.update(reqRef, {
            status: 'disbursed',
            disbursedByUserId: currentUser.id,
            disbursedByUid: firebaseUser.uid,
            disbursedByName: currentUser.internalName,
            disbursedAt: serverTimestamp(),
            disbursementNote: cleanNote,
            updatedAt: serverTimestamp(),
          });
          tx.set(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientUserId: req.userId,
            recipientUid: req.userUid,
            actorUserId: currentUser.id,
            actorUid: firebaseUser.uid,
            openingId: '',
            kioskId: req.kioskId || '',
            type: 'salary_advance_result',
            title: notifTitle,
            message: notifMsg,
            requiresConfirmation: false,
            isRead: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        dispatchPush([req.userId], notifTitle, notifMsg, undefined, false, req.kioskId || undefined);
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'salary_advance_disburse',
          targetType: 'salary_advance',
          targetId: req.id,
          storeId: req.storeId,
          ...(req.kioskId ? { kioskId: req.kioskId } : {}),
          targetLabel: `${req.userName} · ${amountText}`,
          changes: [createAuditChange('status', 'Trạng thái giải ngân', 'Đã duyệt', 'Đã chi tiền')!],
          summary: `Xác nhận đã chi ứng lương ${amountText} cho ${req.userName}`,
        });
        pushToast({
          title: 'Đã xác nhận chi ứng lương',
          message: `${req.userName} · ${amountText} đã hoàn tất giải ngân.`,
          tone: 'success',
        });
      } catch (err) {
        if (err instanceof ConcurrentReviewError) {
          pushToast({ title: 'Khoản ứng đã thay đổi trạng thái', message: err.message, tone: 'warning' });
          throw err;
        }
        handleFirestoreError(err, OperationType.UPDATE, `salaryAdvanceRequests/${req.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      salaryAdvanceRequests,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      dispatchPush,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForMonth,
    ]
  );

  const cancelSalaryAdvance = useCallback(
    async (reqId: string) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(reqId, 'ID đề xuất ứng lương');
      const req = salaryAdvanceRequests.find((r) => r.id === reqId);
      if (!req) throw new Error('Không tìm thấy đề xuất ứng lương.');
      if (req.userUid !== firebaseUser.uid && req.userId !== currentUser.id) {
        throw new Error('Bạn chỉ có thể hủy đề xuất của chính mình.');
      }
      if (req.status !== 'pending') {
        throw new Error('Chỉ có thể hủy đề xuất đang ở trạng thái Chờ duyệt.');
      }
      assertPayrollPeriodUnlockedForMonth(
        req.targetMonth,
        req.storeId,
        'hủy đề xuất ứng lương trong kỳ đã chốt'
      );

      const amountText = formatCurrencyVND(req.amount);
      try {
        await updateDoc(doc(db, 'salaryAdvanceRequests', req.id), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'salary_advance_cancel',
          targetType: 'salary_advance',
          targetId: req.id,
          storeId: req.storeId,
          ...(req.kioskId ? { kioskId: req.kioskId } : {}),
          targetLabel: `${req.userName} · ${amountText}`,
          summary: `${currentUser.internalName} tự hủy đề xuất ứng lương ${amountText} (kỳ ${req.targetMonth})`,
        });
        pushToast({
          title: 'Đã hủy đề xuất ứng lương',
          message: `Yêu cầu ứng ${amountText} đã được hủy.`,
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `salaryAdvanceRequests/${req.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      salaryAdvanceRequests,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForMonth,
    ]
  );

  const resolvePayrollScopedManagerUids = useCallback(
    (
      targetStaff:
        | {
            id: string;
            role: UserRole;
            storeId?: string;
            assignedStoreIds?: string[];
            assignedKioskIds?: string[];
            department?: string;
            createdByUid?: string;
            directManagerId?: string;
            directManagerUid?: string;
          }
        | null
        | undefined,
      overrideStoreId?: string
    ): string[] => {
      return computePayrollManagerUidsForTarget(targetStaff, undefined, overrideStoreId);
    },
    [computePayrollManagerUidsForTarget]
  );

  const savePayrollStandardDays = useCallback(
    async (input: { scopeKey: string; year: number; months: Record<string, number> }) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!canManagePayrollConfigRole(sessionCapabilities.role)) {
        throw new Error('Chỉ cấp Quản lý trở lên mới có quyền cấu hình ngày công chuẩn.');
      }

      const scopeKey = clampString(input.scopeKey || 'global', 128) || 'global';
      const year = Math.round(Number(input.year));
      if (!Number.isFinite(year) || year < 2020 || year > 2099) {
        throw new Error('Năm cấu hình không hợp lệ (2020–2099).');
      }

      const actorRole = normalizeUserRole(sessionCapabilities.role);
      const isGlobalRole =
        actorRole === 'admin' ||
        actorRole === 'owner' ||
        (actorRole === 'chain_manager' &&
          (sessionCapabilities.assignedStoreIds?.length ?? 0) === 0 &&
          sessionCapabilities.assignedKioskIds.length === 0);

      if (scopeKey === 'global') {
        if (!isGlobalRole) {
          throw new Error('Chỉ Owner, Admin hoặc Quản lý chuỗi toàn hệ thống mới lưu cấu hình toàn chuỗi.');
        }
      } else {
        assertValidId(scopeKey, 'ID Đơn vị');
        if (!stores.some((s) => s.id === scopeKey)) {
          throw new Error('Không tìm thấy đơn vị đã chọn.');
        }
        if (
          !canActorManageUnitScope({
            actorRole: sessionCapabilities.role,
            actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
            actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
            storeId: scopeKey,
          })
        ) {
          throw new Error('Bạn không có quyền cấu hình ngày công chuẩn cho đơn vị này.');
        }
      }

      const months = normalizeStandardWorkDaysMap(year, input.months);
      const docId = sanitizeId(`${scopeKey}_${year}`, 'std');
      const scopeLabel =
        scopeKey === 'global' ? 'Toàn chuỗi' : storeNameMap.get(scopeKey) || scopeKey;

      try {
        const docRef = doc(db, 'payrollStandardDays', docId);
        const existingSnap = await getDoc(docRef).catch(() => null);
        if (existingSnap?.exists()) {
          await updateDoc(docRef, {
            months,
            updatedByUserId: currentUser.id,
            updatedByUid: firebaseUser.uid,
            updatedByName: currentUser.internalName,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(docRef, {
            id: docId,
            scopeKey,
            year,
            months,
            updatedByUserId: currentUser.id,
            updatedByUid: firebaseUser.uid,
            updatedByName: currentUser.internalName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const nowIso = new Date().toISOString();
        setPayrollStandardDays((prev) => {
          const nextItem: PayrollStandardDaysConfig = {
            id: docId,
            scopeKey,
            year,
            months,
            updatedByUserId: currentUser.id,
            updatedByUid: firebaseUser.uid,
            updatedByName: currentUser.internalName,
            createdAt: prev.find((x) => x.id === docId)?.createdAt || nowIso,
            updatedAt: nowIso,
          };
          const filtered = prev.filter((x) => x.id !== docId);
          return [...filtered, nextItem].sort(
            (a, b) => b.year - a.year || a.scopeKey.localeCompare(b.scopeKey)
          );
        });

        void recordAuditLog({
          module: 'takeaway',
          actionType: 'payroll_standard_days_save',
          targetType: 'payroll_standard_days',
          targetId: docId,
          ...(scopeKey !== 'global' ? { storeId: scopeKey } : {}),
          targetLabel: `${scopeLabel} · Năm ${year}`,
          summary: `${currentUser.internalName} cập nhật bảng ngày công chuẩn năm ${year} (${scopeLabel})`,
        });

        pushToast({
          title: 'Đã lưu ngày công chuẩn',
          message: `Bảng công chuẩn 12 tháng năm ${year} (${scopeLabel}) đã được cập nhật.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `payrollStandardDays/${docId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      stores,
      storeNameMap,
      recordAuditLog,
      pushToast,
    ]
  );

  const saveStaffPayrollRate = useCallback(
    async (input: {
      userId: string;
      shiftRates: PayrollShiftRateSlot[];
      hourlyRateVnd?: number;
      note: string;
    }) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!canManagePayrollConfigRole(sessionCapabilities.role)) {
        throw new Error('Chỉ cấp Quản lý trở lên mới có quyền cấu hình mức lương nhân sự.');
      }

      const userId = clampString(input.userId, 128);
      assertValidId(userId, 'Nhân viên');
      const targetStaff = staffProfilesRaw.find((u) => u.id === userId);
      if (!targetStaff) throw new Error('Không tìm thấy hồ sơ nhân sự.');

      const staffStores = resolveEffectiveUserStoreIds({
        assignedStoreIds: targetStaff.assignedStoreIds,
        storeId: targetStaff.storeId,
      });
      const primaryStoreId = staffStores[0] || '';
      const canEditPayroll = canActorEditStaffPayroll({
        actorUserId: currentUser.id,
        actorUid: firebaseUser.uid,
        actorRole: sessionCapabilities.role,
        actorStoreId: currentUser.storeId,
        actorDepartment: currentUser.department,
        actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
        actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
        target: targetStaff,
      });

      if (!canEditPayroll) {
        throw new Error('Bạn chỉ được cấu hình mức lương cho nhân sự thuộc quyền quản lý trực tiếp.');
      }

      const cleanedSlots = sanitizePayrollShiftRates(
        input.shiftRates.map((slot) => ({
          ...slot,
          amount: validatePayrollAmount(slot.amount, `Mức lương ${slot.shiftName || `Ca ${slot.slotIndex}`}`),
        }))
      );
      const hourlyRateVnd = sanitizeHourlyRateVnd(input.hourlyRateVnd);
      const cleanNote = clampString(input.note || '', 300);
      const managerUids = resolvePayrollScopedManagerUids(targetStaff, primaryStoreId);

      try {
        const docRef = doc(db, 'staffPayrollRates', targetStaff.id);
        const existingSnap = await getDoc(docRef).catch(() => null);
        if (existingSnap?.exists()) {
          await updateDoc(docRef, {
            userName: clampString(targetStaff.internalName, 120),
            storeId: primaryStoreId,
            shiftRates: cleanedSlots,
            hourlyRateVnd,
            note: cleanNote,
            managerUids,
            updatedByUserId: currentUser.id,
            updatedByUid: firebaseUser.uid,
            updatedByName: currentUser.internalName,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(docRef, {
            id: targetStaff.id,
            userId: targetStaff.id,
            userName: clampString(targetStaff.internalName, 120),
            storeId: primaryStoreId,
            shiftRates: cleanedSlots,
            hourlyRateVnd,
            note: cleanNote,
            managerUids,
            updatedByUserId: currentUser.id,
            updatedByUid: firebaseUser.uid,
            updatedByName: currentUser.internalName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const rateSummaryParts = cleanedSlots.map(
          (s) =>
            `${s.shiftName}: ${formatCurrencyVND(s.amount)}/${s.unitType === 'per_hour' ? 'giờ' : 'ca'}`
        );
        if (hourlyRateVnd > 0) {
          rateSummaryParts.push(`Lương giờ: ${formatCurrencyVND(hourlyRateVnd)}/giờ`);
        }
        const rateSummary = rateSummaryParts.join(' · ');

        void recordAuditLog({
          module: 'takeaway',
          actionType: 'payroll_shift_rate_save',
          targetType: 'payroll_shift_rate',
          targetId: targetStaff.id,
          ...(primaryStoreId ? { storeId: primaryStoreId } : {}),
          targetLabel: targetStaff.internalName,
          changes: [createAuditChange('shiftRates', 'Mức lương theo ca & giờ', '', rateSummary)!],
          summary: `${currentUser.internalName} cấu hình mức lương cho ${targetStaff.internalName} (${rateSummary})`,
        });

        pushToast({
          title: 'Đã lưu mức lương nhân sự',
          message: `${targetStaff.internalName} · ${cleanedSlots.length} ca${hourlyRateVnd > 0 ? ` · ${formatCurrencyVND(hourlyRateVnd)}/giờ` : ''}`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `staffPayrollRates/${targetStaff.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      staffProfilesRaw,
      resolvePayrollScopedManagerUids,
      recordAuditLog,
      pushToast,
    ]
  );

  const savePayrollEntry = useCallback(
    async (input: PayrollAdjustmentEntryInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!canManagePayrollConfigRole(sessionCapabilities.role)) {
        throw new Error('Chỉ cấp Quản lý trở lên mới có quyền cấu hình phụ cấp, thưởng, khấu trừ.');
      }

      const kind: PayrollEntryKind = VALID_PAYROLL_ENTRY_KINDS.includes(input.kind)
        ? input.kind
        : 'allowance';
      const recurrence: PayrollEntryRecurrence = VALID_PAYROLL_RECURRENCES.includes(input.recurrence)
        ? input.recurrence
        : 'monthly_fixed';
      const userId = clampString(input.userId, 128);
      assertValidId(userId, 'Nhân viên');
      const targetStaff = staffProfilesRaw.find((u) => u.id === userId);
      if (!targetStaff) throw new Error('Không tìm thấy nhân sự được chọn.');

      const staffStores = resolveEffectiveUserStoreIds({
        assignedStoreIds: targetStaff.assignedStoreIds,
        storeId: targetStaff.storeId,
      });
      const resolvedStoreId = clampString(input.storeId || staffStores[0] || '', 128);

      const canEditPayroll = canActorEditStaffPayroll({
        actorUserId: currentUser.id,
        actorUid: firebaseUser.uid,
        actorRole: sessionCapabilities.role,
        actorStoreId: currentUser.storeId,
        actorDepartment: currentUser.department,
        actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
        actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
        target: targetStaff,
      });

      if (!canEditPayroll) {
        throw new Error('Bạn chỉ được cấu hình khoản lương cho nhân sự thuộc quyền quản lý trực tiếp.');
      }

      const title = clampString(input.title, 120);
      if (!title) {
        throw new Error('Vui lòng nhập tên khoản phụ cấp / thưởng / khấu trừ.');
      }
      const amount = validatePayrollAmount(input.amount, 'Số tiền');
      if (amount <= 0) {
        throw new Error('Số tiền phải lớn hơn 0 đ.');
      }
      const targetMonth = validateTargetMonthYM(input.targetMonth);
      const note = clampString(input.note || '', 300);
      const isActive = input.isActive !== false;
      const managerUids = resolvePayrollScopedManagerUids(targetStaff, resolvedStoreId);

      const entryId = input.id
        ? assertValidId(input.id, 'ID khoản cấu hình')
        : `pay_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const existingEntry = input.id ? payrollEntries.find((e) => e.id === input.id) : undefined;
      const isEdit = Boolean(existingEntry);
      if (existingEntry) {
        assertPayrollPeriodUnlockedForMonth(
          existingEntry.targetMonth,
          existingEntry.storeId,
          'chỉnh sửa phụ cấp/thưởng/khấu trừ trong tháng đã chốt'
        );
      }
      assertPayrollPeriodUnlockedForMonth(
        targetMonth,
        resolvedStoreId,
        'lưu phụ cấp/thưởng/khấu trừ vào tháng đã chốt'
      );
      const kindLabel = kind === 'allowance' ? 'Phụ cấp' : kind === 'bonus' ? 'Thưởng' : 'Khấu trừ';

      try {
        if (isEdit) {
          await updateDoc(doc(db, 'payrollEntries', entryId), {
            kind,
            userName: clampString(targetStaff.internalName, 120),
            userCode: String(targetStaff.staffCode || ''),
            storeId: resolvedStoreId,
            title,
            amount,
            recurrence,
            targetMonth,
            isActive,
            note,
            managerUids,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'payrollEntries', entryId), {
            id: entryId,
            kind,
            userId: targetStaff.id,
            userName: clampString(targetStaff.internalName, 120),
            userCode: String(targetStaff.staffCode || ''),
            storeId: resolvedStoreId,
            title,
            amount,
            recurrence,
            targetMonth,
            isActive,
            note,
            createdByUserId: currentUser.id,
            createdByUid: firebaseUser.uid,
            createdByName: currentUser.internalName,
            managerUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        void recordAuditLog({
          module: 'takeaway',
          actionType: 'payroll_entry_save',
          targetType: 'payroll_entry',
          targetId: entryId,
          ...(resolvedStoreId ? { storeId: resolvedStoreId } : {}),
          targetLabel: `${kindLabel} · ${targetStaff.internalName}`,
          changes: [
            createAuditChange(
              'entry',
              kindLabel,
              isEdit ? 'Cập nhật' : 'Thêm mới',
              `${title}: ${formatCurrencyVND(amount)} (${recurrence === 'monthly_fixed' ? `Cố định từ ${targetMonth}` : `Tháng ${targetMonth}`})`
            )!,
          ],
          summary: `${currentUser.internalName} ${isEdit ? 'cập nhật' : 'thêm'} ${kindLabel.toLowerCase()} "${title}" (${formatCurrencyVND(amount)}) cho ${targetStaff.internalName}`,
        });

        pushToast({
          title: `Đã lưu ${kindLabel.toLowerCase()}`,
          message: `${targetStaff.internalName} · ${title} (${formatCurrencyVND(amount)})`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `payrollEntries/${entryId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      staffProfilesRaw,
      payrollEntries,
      resolvePayrollScopedManagerUids,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForMonth,
    ]
  );

  const deletePayrollEntry = useCallback(
    async (entryId: string) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!canManagePayrollConfigRole(sessionCapabilities.role)) {
        throw new Error('Chỉ cấp Quản lý trở lên mới có quyền xóa cấu hình lương.');
      }
      assertValidId(entryId, 'ID khoản cấu hình');
      const existing = payrollEntries.find((e) => e.id === entryId);
      if (!existing) throw new Error('Không tìm thấy khoản cấu hình cần xóa.');

      const targetStaff = staffProfilesRaw.find((u) => u.id === existing.userId);
      const canDeletePayroll = canActorEditStaffPayroll({
        actorUserId: currentUser.id,
        actorUid: firebaseUser.uid,
        actorRole: sessionCapabilities.role,
        actorStoreId: currentUser.storeId,
        actorDepartment: currentUser.department,
        actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
        actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
        target: targetStaff || {
          id: existing.userId,
          role: 'staff',
          storeId: existing.storeId,
          assignedStoreIds: existing.storeId ? [existing.storeId] : [],
        },
      });
      if (!canDeletePayroll) {
        throw new Error('Bạn chỉ được xóa khoản lương của nhân sự thuộc quyền quản lý trực tiếp.');
      }
      assertPayrollPeriodUnlockedForMonth(
        existing.targetMonth,
        existing.storeId,
        'xóa phụ cấp/thưởng/khấu trừ trong tháng đã chốt'
      );

      const kindLabel =
        existing.kind === 'allowance'
          ? 'Phụ cấp'
          : existing.kind === 'bonus'
          ? 'Thưởng'
          : 'Khấu trừ';

      try {
        await deleteDoc(doc(db, 'payrollEntries', entryId));
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'payroll_entry_delete',
          targetType: 'payroll_entry',
          targetId: entryId,
          ...(existing.storeId ? { storeId: existing.storeId } : {}),
          targetLabel: `${kindLabel} · ${existing.userName}`,
          changes: [
            createAuditChange(
              'entry',
              `Xóa ${kindLabel.toLowerCase()}`,
              `${existing.title} (${formatCurrencyVND(existing.amount)})`,
              'Đã xóa'
            )!,
          ],
          summary: `${currentUser.internalName} xóa ${kindLabel.toLowerCase()} "${existing.title}" (${formatCurrencyVND(existing.amount)}) của ${existing.userName}`,
        });
        pushToast({
          title: `Đã xóa ${kindLabel.toLowerCase()}`,
          message: `${existing.title} (${existing.userName})`,
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `payrollEntries/${entryId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      staffProfilesRaw,
      payrollEntries,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForMonth,
    ]
  );

  // --- WAVE 2: SHIFT SWAP / HANDOVER & STANDARDIZED CHECKLISTS ---

  const createKioskShiftSwap = useCallback(
    async (input: KioskShiftSwapPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!isSelfAttendanceRole(sessionCapabilities.role)) {
        throw new Error('Chỉ nhân viên quầy mới có thể tạo đề nghị đổi hoặc nhường ca.');
      }

      const swapMode: KioskShiftSwapMode = VALID_SHIFT_SWAP_MODES.includes(input.swapMode)
        ? input.swapMode
        : 'give_away';
      assertValidId(input.sourceShiftId, 'Ca cần đổi/nhường');
      assertValidId(input.targetUserId, 'Đồng nghiệp nhận ca');
      const reason = clampString(input.reason, 500);
      if (reason.length < 3) {
        throw new Error('Vui lòng nhập lý do đổi/nhường ca (tối thiểu 3 ký tự).');
      }

      const sourceShift = kioskShifts.find((s) => s.id === input.sourceShiftId);
      if (!sourceShift) throw new Error('Không tìm thấy ca làm cần đổi/nhường.');
      if (sourceShift.userId !== currentUser.id) {
        throw new Error('Bạn chỉ có thể đổi hoặc nhường ca làm của chính mình.');
      }
      const sourceElig = isKioskShiftEligibleForSwap({
        shift: sourceShift,
        attendances: kioskAttendances,
        activeSwaps: kioskShiftSwaps,
      });
      if (!sourceElig.eligible) {
        throw new Error(sourceElig.reason || 'Ca làm này không đủ điều kiện đổi/nhường.');
      }

      const kiosk = unifiedWorkLocations.find((k) => k.id === sourceShift.kioskId);
      if (!kiosk) throw new Error('Không tìm thấy thông tin điểm làm việc của ca làm.');

      const targetPeer = staffProfilesRaw.find((u) => u.id === input.targetUserId);
      if (!targetPeer) throw new Error('Không tìm thấy hồ sơ đồng nghiệp được chọn.');
      if (!targetPeer.linkedUid) {
        throw new Error('Đồng nghiệp được chọn chưa liên kết tài khoản Google để xác nhận đổi ca.');
      }
      const inSameScope = canUsersSwapInSameScope({
        sourceKioskId: sourceShift.kioskId,
        sourceStoreId: kiosk.storeId || '',
        requester: currentUser,
        peer: targetPeer,
        kiosks: unifiedWorkLocations,
      });
      if (!inSameScope) {
        throw new Error('Đồng nghiệp phải thuộc cùng cửa hàng/quán hoặc điểm làm việc được phân công.');
      }

      let targetShift: KioskShift | null = null;
      if (swapMode === 'two_way_swap') {
        const targetShiftId = clampString(input.targetShiftId || '', 128);
        assertValidId(targetShiftId, 'Ca đối ứng');
        const foundTarget = kioskShifts.find((s) => s.id === targetShiftId);
        if (!foundTarget) throw new Error('Không tìm thấy ca đối ứng của đồng nghiệp.');
        if (foundTarget.userId !== targetPeer.id) {
          throw new Error('Ca đối ứng không thuộc về đồng nghiệp đã chọn.');
        }
        const targetElig = isKioskShiftEligibleForSwap({
          shift: foundTarget,
          attendances: kioskAttendances,
          activeSwaps: kioskShiftSwaps,
        });
        if (!targetElig.eligible) {
          throw new Error(`Ca đối ứng không đủ điều kiện: ${targetElig.reason}`);
        }
        targetShift = foundTarget;
      }

      const feasibility = evaluateSwapExecutionFeasibility({
        swap: {
          swapMode,
          sourceShiftId: sourceShift.id,
          targetShiftId: targetShift?.id || '',
          requesterUserId: currentUser.id,
          targetUserId: targetPeer.id,
        },
        sourceShift,
        targetShift,
        shifts: kioskShifts,
        attendances: kioskAttendances,
        dayOffs,
        kiosks: unifiedWorkLocations,
      });
      if (!feasibility.valid) {
        throw new Error(feasibility.reason || 'Không thể đổi ca do xung đột lịch làm việc.');
      }

      const targetKiosk = targetShift ? unifiedWorkLocations.find((k) => k.id === targetShift.kioskId) : null;
      const storeId = kiosk.storeId || targetKiosk?.storeId || '';
      assertPayrollPeriodUnlockedForDate(
        sourceShift.workDate,
        kiosk.storeId,
        sourceShift.kioskId,
        'tạo đề nghị đổi/nhường ca trong tháng đã chốt'
      );
      if (targetShift) {
        assertPayrollPeriodUnlockedForDate(
          targetShift.workDate,
          targetKiosk?.storeId,
          targetShift.kioskId,
          'đổi ca với ca thuộc tháng đã chốt'
        );
      }
      const participantUids = boundTeamUids([firebaseUser.uid, targetPeer.linkedUid]);
      const managerUids = boundTeamUids([
        ...computeDirectManagerUidsForTarget(currentUser, undefined, kiosk.storeId),
        ...computeDirectManagerUidsForTarget(targetPeer, undefined, targetKiosk?.storeId || kiosk.storeId),
      ]);

      const swapId = `swp_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const actionVerb = swapMode === 'two_way_swap' ? 'đổi ca' : 'nhường ca';
      const notifTitle = clampString(`Lời mời ${actionVerb}: ${currentUser.internalName}`, 200);
      const targetDesc =
        swapMode === 'two_way_swap' && targetShift
          ? ` lấy ca ${targetShift.shiftName} (${formatDisplayDate(targetShift.workDate)} ${targetShift.startTime}–${targetShift.endTime})`
          : '';
      const notifMsg = clampString(
        `${currentUser.internalName} muốn ${actionVerb} ${sourceShift.shiftName} (${formatDisplayDate(sourceShift.workDate)} ${sourceShift.startTime}–${sourceShift.endTime} tại ${kiosk.name})${targetDesc}. Lý do: ${reason}`,
        1000
      );

      try {
        await commitInChunks([
          (batch) =>
            batch.set(doc(db, 'kioskShiftSwaps', swapId), {
              id: swapId,
              swapMode,
              workDate: sourceShift.workDate,
              storeId,
              kioskId: sourceShift.kioskId,
              sourceShiftId: sourceShift.id,
              sourceShiftName: sourceShift.shiftName,
              sourceStartTime: sourceShift.startTime,
              sourceEndTime: sourceShift.endTime,
              targetShiftId: targetShift?.id || '',
              targetWorkDate: targetShift?.workDate || '',
              targetKioskId: targetShift?.kioskId || '',
              targetShiftName: targetShift?.shiftName || '',
              targetStartTime: targetShift?.startTime || '',
              targetEndTime: targetShift?.endTime || '',
              requesterUserId: currentUser.id,
              requesterUid: firebaseUser.uid,
              requesterName: currentUser.internalName,
              targetUserId: targetPeer.id,
              targetUid: targetPeer.linkedUid,
              targetName: targetPeer.internalName,
              reason,
              status: 'pending_peer',
              peerNote: '',
              peerRespondedAt: null,
              reviewedByUserId: '',
              reviewedByUid: '',
              reviewedByName: '',
              reviewedAt: null,
              reviewNote: '',
              participantUids,
              managerUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
          (batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: targetPeer.id,
              recipientUid: targetPeer.linkedUid,
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: '',
              kioskId: kiosk.id,
              type: 'kiosk_shift_swap_request',
              title: notifTitle,
              message: notifMsg,
              requiresConfirmation: true,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
        ]);

        dispatchPush([targetPeer.id], notifTitle, notifMsg, undefined, true, kiosk.id);
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'kiosk_shift_swap_request',
          targetType: 'kiosk_shift_swap',
          targetId: swapId,
          kioskId: kiosk.id,
          ...(storeId ? { storeId } : {}),
          targetLabel: `${kiosk.code} · ${sourceShift.shiftName} (${formatDisplayDate(sourceShift.workDate)})`,
          summary: `${currentUser.internalName} gửi yêu cầu ${actionVerb} với ${targetPeer.internalName}`,
        });
        pushToast({
          title: `Đã gửi đề nghị ${actionVerb}`,
          message: `Đang chờ ${targetPeer.internalName} xác nhận trước khi chuyển quản lý duyệt.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `kioskShiftSwaps/${swapId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      kioskShifts,
      kioskAttendances,
      kioskShiftSwaps,
      unifiedWorkLocations,
      staffProfilesRaw,
      dayOffs,
      computeDirectManagerUidsForTarget,
      dispatchPush,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const respondKioskShiftSwap = useCallback(
    async (swapId: string, decision: 'accept' | 'reject', peerNote = '') => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(swapId, 'ID phiếu đổi ca');
      const swap = kioskShiftSwaps.find((s) => s.id === swapId);
      if (!swap) throw new Error('Không tìm thấy đề nghị đổi/nhường ca.');
      if (swap.status !== 'pending_peer') {
        throw new Error('Đề nghị này không còn ở trạng thái chờ đồng nghiệp xác nhận.');
      }
      if (swap.targetUid !== firebaseUser.uid && swap.targetUserId !== currentUser.id) {
        throw new Error('Chỉ đồng nghiệp được mời mới có thể xác nhận đề nghị này.');
      }

      const cleanNote = clampString(peerNote, 500);
      if (decision === 'reject' && cleanNote.length < 3) {
        throw new Error('Vui lòng nhập lý do từ chối (tối thiểu 3 ký tự).');
      }

      if (decision === 'accept') {
        const sourceShift = kioskShifts.find((s) => s.id === swap.sourceShiftId);
        const targetShift = swap.targetShiftId
          ? kioskShifts.find((s) => s.id === swap.targetShiftId)
          : null;
        const feasibility = evaluateSwapExecutionFeasibility({
          swap,
          sourceShift,
          targetShift,
          shifts: kioskShifts,
          attendances: kioskAttendances,
          dayOffs,
          kiosks: unifiedWorkLocations,
        });
        if (!feasibility.valid) {
          throw new Error(feasibility.reason || 'Lịch ca đã thay đổi, không thể nhận ca.');
        }
      }

      const kiosk = unifiedWorkLocations.find((k) => k.id === swap.kioskId);
      const requesterProfile = staffProfilesRaw.find((u) => u.id === swap.requesterUserId);
      const targetKiosk = swap.targetKioskId
        ? unifiedWorkLocations.find((k) => k.id === swap.targetKioskId)
        : null;
      assertPayrollPeriodUnlockedForDate(
        swap.workDate,
        kiosk?.storeId || swap.storeId,
        swap.kioskId,
        'phản hồi phiếu đổi ca trong tháng đã chốt'
      );
      if (swap.swapMode === 'two_way_swap' && swap.targetWorkDate) {
        assertPayrollPeriodUnlockedForDate(
          swap.targetWorkDate,
          targetKiosk?.storeId || swap.storeId,
          swap.targetKioskId,
          'phản hồi phiếu đổi ca thuộc tháng đã chốt'
        );
      }
      const scopedManagers =
        decision === 'accept'
          ? staffProfilesRaw.filter((p) => {
              if (!p.isActive || p.id === currentUser.id || p.id === swap.requesterUserId) {
                return false;
              }
              return canManagerReviewShiftSwap({
                actorUserId: p.id,
                actorUid: p.linkedUid,
                actorRole: p.role,
                actorStoreId: p.storeId,
                actorDepartment: p.department,
                actorAssignedStoreIds: p.assignedStoreIds,
                actorAssignedKioskIds: p.assignedKioskIds,
                requester: requesterProfile || {
                  id: swap.requesterUserId,
                  role: 'staff',
                  storeId: swap.storeId,
                },
                targetPeer: currentUser,
                kioskStoreId: kiosk?.storeId || targetKiosk?.storeId || swap.storeId,
                kiosks: takeawayKiosks,
              });
            })
          : [];

      const nextStatus = decision === 'accept' ? 'pending_manager' : 'rejected';
      const actionVerb = swap.swapMode === 'two_way_swap' ? 'đổi ca' : 'nhường ca';
      const reqNotifTitle = clampString(
        decision === 'accept'
          ? `${currentUser.internalName} đồng ý ${actionVerb}`
          : `${currentUser.internalName} từ chối ${actionVerb}`,
        200
      );
      const reqNotifMsg = clampString(
        decision === 'accept'
          ? `${currentUser.internalName} đã đồng ý nhận ${actionVerb} ${swap.sourceShiftName} (${formatDisplayDate(swap.workDate)}). Phiếu đã chuyển sang Quản lý duyệt.`
          : `${currentUser.internalName} từ chối ${actionVerb} ${swap.sourceShiftName} (${formatDisplayDate(swap.workDate)}). Lý do: ${cleanNote}`,
        1000
      );
      const mgrNotifTitle = clampString(
        `Duyệt ${actionVerb}: ${swap.requesterName} → ${currentUser.internalName}`,
        200
      );
      const mgrNotifMsg = clampString(
        `${swap.requesterName} đề nghị ${actionVerb} ${swap.sourceShiftName} (${formatDisplayDate(swap.workDate)} ${swap.sourceStartTime}–${swap.sourceEndTime}) và ${currentUser.internalName} đã đồng ý. Vui lòng duyệt hoán đổi ca.`,
        1000
      );

      try {
        await runTransaction(db, async (tx) => {
          const swapRef = doc(db, 'kioskShiftSwaps', swap.id);
          const freshSnap = await tx.get(swapRef);
          if (!freshSnap.exists() || freshSnap.data().status !== 'pending_peer') {
            throw new ConcurrentReviewError('Phiếu đổi ca vừa được xử lý hoặc đã hủy trước đó.');
          }
          tx.update(swapRef, {
            status: nextStatus,
            peerNote: cleanNote,
            peerRespondedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const reqNotifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          tx.set(doc(db, 'notifications', reqNotifId), {
            id: reqNotifId,
            recipientUserId: swap.requesterUserId,
            recipientUid: swap.requesterUid,
            actorUserId: currentUser.id,
            actorUid: firebaseUser.uid,
            openingId: '',
            kioskId: swap.kioskId,
            type: 'kiosk_shift_swap_response',
            title: reqNotifTitle,
            message: reqNotifMsg,
            requiresConfirmation: false,
            isRead: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          for (const mgr of scopedManagers) {
            const mgrNotifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
            tx.set(doc(db, 'notifications', mgrNotifId), {
              id: mgrNotifId,
              recipientUserId: mgr.id,
              recipientUid: mgr.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: '',
              kioskId: swap.kioskId,
              type: 'kiosk_shift_swap_request',
              title: mgrNotifTitle,
              message: mgrNotifMsg,
              requiresConfirmation: false,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        });

        dispatchPush([swap.requesterUserId], reqNotifTitle, reqNotifMsg, undefined, false, swap.kioskId);
        if (scopedManagers.length > 0) {
          dispatchPush(
            scopedManagers.map((m) => m.id),
            mgrNotifTitle,
            mgrNotifMsg,
            undefined,
            false,
            swap.kioskId
          );
        }
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'kiosk_shift_swap_respond',
          targetType: 'kiosk_shift_swap',
          targetId: swap.id,
          kioskId: swap.kioskId,
          ...(swap.storeId ? { storeId: swap.storeId } : {}),
          targetLabel: `${swap.requesterName} ↔ ${swap.targetName}`,
          summary: `${currentUser.internalName} ${decision === 'accept' ? 'đồng ý' : 'từ chối'} ${actionVerb} ${swap.sourceShiftName} (${formatDisplayDate(swap.workDate)})`,
        });
        pushToast({
          title: decision === 'accept' ? 'Đã xác nhận đồng ý đổi ca' : 'Đã từ chối đề nghị đổi ca',
          message:
            decision === 'accept'
              ? 'Phiếu đã chuyển tới Quản lý để duyệt hoán đổi chính thức.'
              : 'Đã phản hồi lại cho đồng nghiệp.',
          tone: decision === 'accept' ? 'success' : 'info',
        });
      } catch (err) {
        if (err instanceof ConcurrentReviewError) {
          pushToast({ title: 'Phiếu đã cập nhật', message: err.message, tone: 'warning' });
          throw err;
        }
        handleFirestoreError(err, OperationType.UPDATE, `kioskShiftSwaps/${swap.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      kioskShiftSwaps,
      kioskShifts,
      kioskAttendances,
      dayOffs,
      unifiedWorkLocations,
      staffProfilesRaw,
      dispatchPush,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const cancelKioskShiftSwap = useCallback(
    async (swapId: string) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(swapId, 'ID phiếu đổi ca');
      const swap = kioskShiftSwaps.find((s) => s.id === swapId);
      if (!swap) throw new Error('Không tìm thấy phiếu đổi ca.');
      if (swap.requesterUid !== firebaseUser.uid && swap.requesterUserId !== currentUser.id) {
        throw new Error('Bạn chỉ có thể hủy đề nghị đổi/nhường ca của chính mình.');
      }
      if (swap.status !== 'pending_peer' && swap.status !== 'pending_manager') {
        throw new Error('Chỉ có thể hủy phiếu đang chờ đồng nghiệp hoặc chờ quản lý duyệt.');
      }
      assertPayrollPeriodUnlockedForDate(
        swap.workDate,
        swap.storeId,
        swap.kioskId,
        'hủy phiếu đổi ca trong tháng đã chốt'
      );
      if (swap.swapMode === 'two_way_swap' && swap.targetWorkDate) {
        assertPayrollPeriodUnlockedForDate(
          swap.targetWorkDate,
          undefined,
          swap.targetKioskId,
          'hủy phiếu đổi ca thuộc tháng đã chốt'
        );
      }

      try {
        await updateDoc(doc(db, 'kioskShiftSwaps', swap.id), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'kiosk_shift_swap_cancel',
          targetType: 'kiosk_shift_swap',
          targetId: swap.id,
          kioskId: swap.kioskId,
          ...(swap.storeId ? { storeId: swap.storeId } : {}),
          targetLabel: `${swap.sourceShiftName} (${formatDisplayDate(swap.workDate)})`,
          summary: `${currentUser.internalName} tự hủy phiếu đổi/nhường ca với ${swap.targetName}`,
        });
        pushToast({
          title: 'Đã hủy phiếu đổi ca',
          message: `Yêu cầu đổi/nhường ${swap.sourceShiftName} đã được hủy.`,
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `kioskShiftSwaps/${swap.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      kioskShiftSwaps,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const reviewKioskShiftSwap = useCallback(
    async (swapId: string, decision: 'approved' | 'rejected', reviewNote = '') => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(swapId, 'ID phiếu đổi ca');
      const swap = kioskShiftSwaps.find((s) => s.id === swapId);
      if (!swap) throw new Error('Không tìm thấy phiếu đổi/nhường ca.');
      if (swap.status !== 'pending_manager') {
        throw new Error('Chỉ có thể duyệt phiếu đang ở trạng thái Chờ quản lý duyệt.');
      }

      const kiosk = unifiedWorkLocations.find((k) => k.id === swap.kioskId);
      const reqProfile = staffProfilesRaw.find((u) => u.id === swap.requesterUserId);
      const peerProfile = staffProfilesRaw.find((u) => u.id === swap.targetUserId);
      const canReview = canManagerReviewShiftSwap({
        actorUserId: currentUser.id,
        actorUid: firebaseUser.uid,
        actorRole: sessionCapabilities.role,
        actorStoreId: currentUser.storeId,
        actorDepartment: currentUser.department,
        actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
        actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
        requester: reqProfile || { id: swap.requesterUserId, role: 'staff', storeId: swap.storeId },
        targetPeer: peerProfile || { id: swap.targetUserId, role: 'staff', storeId: swap.storeId },
        kioskStoreId: kiosk?.storeId || swap.storeId,
        kiosks: unifiedWorkLocations,
      });
      if (!canReview) {
        throw new Error('Bạn không có quyền duyệt phiếu đổi/nhường ca của đơn vị này.');
      }

      const cleanNote = clampString(reviewNote, 500);
      if (decision === 'rejected' && cleanNote.length < 3) {
        throw new Error('Vui lòng nhập lý do từ chối (tối thiểu 3 ký tự).');
      }

      const targetKiosk = swap.targetKioskId
        ? unifiedWorkLocations.find((k) => k.id === swap.targetKioskId)
        : null;
      assertPayrollPeriodUnlockedForDate(
        swap.workDate,
        kiosk?.storeId || swap.storeId,
        swap.kioskId,
        'duyệt/từ chối phiếu đổi ca trong tháng đã chốt'
      );
      if (swap.swapMode === 'two_way_swap' && swap.targetWorkDate) {
        assertPayrollPeriodUnlockedForDate(
          swap.targetWorkDate,
          targetKiosk?.storeId || swap.storeId,
          swap.targetKioskId,
          'duyệt/từ chối phiếu đổi ca thuộc tháng đã chốt'
        );
      }
      const nextSourceManagerUids = computeDirectManagerUidsForTarget(
        peerProfile || { id: swap.targetUserId, role: 'staff', storeId: kiosk?.storeId || swap.storeId },
        undefined,
        kiosk?.storeId || swap.storeId
      );
      const nextTargetManagerUids = computeDirectManagerUidsForTarget(
        reqProfile || { id: swap.requesterUserId, role: 'staff', storeId: targetKiosk?.storeId || swap.storeId },
        undefined,
        targetKiosk?.storeId || kiosk?.storeId || swap.storeId
      );

      const actionVerb = swap.swapMode === 'two_way_swap' ? 'đổi ca' : 'nhường ca';
      const notifTitle = clampString(
        decision === 'approved'
          ? `Đã duyệt ${actionVerb} (${formatDisplayDate(swap.workDate)})`
          : `Từ chối ${actionVerb} (${formatDisplayDate(swap.workDate)})`,
        200
      );
      const notifMsg = clampString(
        decision === 'approved'
          ? `${currentUser.internalName} đã duyệt hoán đổi ca ${swap.sourceShiftName} (${formatDisplayDate(swap.workDate)}) giữa ${swap.requesterName} và ${swap.targetName}. Lịch ca đã cập nhật tự động.`
          : `${currentUser.internalName} không duyệt phiếu ${actionVerb} ${swap.sourceShiftName} (${formatDisplayDate(swap.workDate)}). Lý do: ${cleanNote}`,
        1000
      );

      try {
        await runTransaction(db, async (tx) => {
          const swapRef = doc(db, 'kioskShiftSwaps', swap.id);
          const srcRef = doc(db, 'kioskShifts', swap.sourceShiftId);
          const tgtRef =
            swap.swapMode === 'two_way_swap' && swap.targetShiftId
              ? doc(db, 'kioskShifts', swap.targetShiftId)
              : null;

          const freshSwapSnap = await tx.get(swapRef);
          const freshSrcSnap = await tx.get(srcRef);
          const freshTgtSnap = tgtRef ? await tx.get(tgtRef) : null;

          if (!freshSwapSnap.exists() || freshSwapSnap.data().status !== 'pending_manager') {
            throw new ConcurrentReviewError('Phiếu đổi ca này vừa được xử lý trước đó.');
          }

          if (decision === 'approved') {
            const liveSrc = freshSrcSnap.exists()
              ? mapKioskShiftDoc(freshSrcSnap)
              : null;
            const liveTgt =
              freshTgtSnap && freshTgtSnap.exists() ? mapKioskShiftDoc(freshTgtSnap) : null;
            const evalResult = evaluateSwapExecutionFeasibility({
              swap,
              sourceShift: liveSrc,
              targetShift: liveTgt,
              shifts: kioskShifts,
              attendances: kioskAttendances,
              dayOffs,
              kiosks: takeawayKiosks,
            });
            if (!evalResult.valid) {
              throw new ConcurrentReviewError(
                evalResult.reason || 'Lịch ca đã thay đổi nên không thể duyệt hoán đổi.'
              );
            }

            tx.update(srcRef, {
              userId: swap.targetUserId,
              assigneeUid: swap.targetUid,
              managerUids: nextSourceManagerUids,
              updatedAt: serverTimestamp(),
            });

            if (tgtRef) {
              tx.update(tgtRef, {
                userId: swap.requesterUserId,
                assigneeUid: swap.requesterUid,
                managerUids: nextTargetManagerUids,
                updatedAt: serverTimestamp(),
              });
            }
          }

          tx.update(swapRef, {
            status: decision,
            reviewedByUserId: currentUser.id,
            reviewedByUid: firebaseUser.uid,
            reviewedByName: currentUser.internalName,
            reviewedAt: serverTimestamp(),
            reviewNote: cleanNote,
            updatedAt: serverTimestamp(),
          });

          const reqNotifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          tx.set(doc(db, 'notifications', reqNotifId), {
            id: reqNotifId,
            recipientUserId: swap.requesterUserId,
            recipientUid: swap.requesterUid,
            actorUserId: currentUser.id,
            actorUid: firebaseUser.uid,
            openingId: '',
            kioskId: swap.kioskId,
            type: 'kiosk_shift_swap_result',
            title: notifTitle,
            message: notifMsg,
            requiresConfirmation: false,
            isRead: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const peerNotifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          tx.set(doc(db, 'notifications', peerNotifId), {
            id: peerNotifId,
            recipientUserId: swap.targetUserId,
            recipientUid: swap.targetUid,
            actorUserId: currentUser.id,
            actorUid: firebaseUser.uid,
            openingId: '',
            kioskId: swap.targetKioskId || swap.kioskId,
            type: 'kiosk_shift_swap_result',
            title: notifTitle,
            message: notifMsg,
            requiresConfirmation: false,
            isRead: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        dispatchPush(
          [swap.requesterUserId, swap.targetUserId],
          notifTitle,
          notifMsg,
          undefined,
          false,
          swap.kioskId
        );
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'kiosk_shift_swap_review',
          targetType: 'kiosk_shift_swap',
          targetId: swap.id,
          kioskId: swap.kioskId,
          ...(swap.storeId ? { storeId: swap.storeId } : {}),
          targetLabel: `${swap.requesterName} ↔ ${swap.targetName}`,
          changes: [
            createAuditChange(
              'status',
              'Duyệt đổi / nhường ca',
              'Chờ quản lý duyệt',
              decision === 'approved' ? 'Đã duyệt & hoán đổi lịch' : `Từ chối (${cleanNote})`
            )!,
          ],
          summary: `${decision === 'approved' ? 'Duyệt' : 'Từ chối'} ${actionVerb} ${swap.sourceShiftName} (${formatDisplayDate(swap.workDate)}) giữa ${swap.requesterName} và ${swap.targetName}`,
        });
        pushToast({
          title: decision === 'approved' ? 'Đã duyệt & cập nhật lịch ca' : 'Đã từ chối phiếu đổi ca',
          message: `${swap.requesterName} ↔ ${swap.targetName} · ${swap.sourceShiftName}`,
          tone: decision === 'approved' ? 'success' : 'info',
        });
      } catch (err) {
        if (err instanceof ConcurrentReviewError) {
          pushToast({ title: 'Không thể duyệt phiếu', message: err.message, tone: 'warning' });
          throw err;
        }
        handleFirestoreError(err, OperationType.UPDATE, `kioskShiftSwaps/${swap.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      kioskShiftSwaps,
      unifiedWorkLocations,
      staffProfilesRaw,
      kioskShifts,
      kioskAttendances,
      dayOffs,
      computeDirectManagerUidsForTarget,
      dispatchPush,
      recordAuditLog,
      pushToast,
      assertPayrollPeriodUnlockedForDate,
    ]
  );

  const saveKioskChecklistTemplate = useCallback(
    async (input: KioskChecklistTemplateInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');

      const kioskId = clampString(input.kioskId || '', 128);
      const isGlobal = !kioskId || kioskId === 'global';
      const templateId = isGlobal ? 'global' : kioskId;
      assertValidId(templateId, 'ID mẫu checklist');

      const role = normalizeUserRole(sessionCapabilities.role);
      const isGlobalRole =
        role === 'admin' ||
        role === 'owner' ||
        (role === 'chain_manager' &&
          (sessionCapabilities.assignedStoreIds?.length ?? 0) === 0 &&
          sessionCapabilities.assignedKioskIds.length === 0);

      if (isGlobal) {
        if (!isGlobalRole) {
          throw new Error('Chỉ Owner, Admin hoặc Quản lý chuỗi toàn hệ thống mới sửa bộ mẫu chuẩn chung.');
        }
      } else {
        if (!sessionCapabilities.canManageTakeawayChain && !isAssignedStoreManagerForKiosk(templateId)) {
          throw new Error('Bạn không có quyền cấu hình checklist cho quầy này.');
        }
      }

      const kiosk = !isGlobal ? unifiedWorkLocations.find((k) => k.id === templateId) : undefined;
      if (!isGlobal && !kiosk) {
        throw new Error('Không tìm thấy điểm làm việc cần cấu hình checklist.');
      }

      const useGlobalDefault = isGlobal ? false : Boolean(input.useGlobalDefault);
      const openingItems = sanitizeChecklistItems(input.openingItems, 'open');
      const closingItems = sanitizeChecklistItems(input.closingItems, 'close');

      if (!useGlobalDefault && openingItems.length === 0 && closingItems.length === 0) {
        throw new Error('Vui lòng thêm ít nhất 1 đầu việc trong Checklist mở quầy hoặc đóng ca.');
      }

      const existing = kioskChecklistTemplates.find((t) => t.id === templateId);
      const docRef = doc(db, 'kioskChecklistTemplates', templateId);

      try {
        if (existing) {
          await updateDoc(docRef, {
            useGlobalDefault,
            openingItems,
            closingItems,
            updatedByUserId: currentUser.id,
            updatedByUid: firebaseUser.uid,
            updatedByName: currentUser.internalName,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(docRef, {
            id: templateId,
            scopeType: isGlobal ? 'global' : 'kiosk',
            kioskId: isGlobal ? '' : templateId,
            useGlobalDefault,
            openingItems,
            closingItems,
            updatedByUserId: currentUser.id,
            updatedByUid: firebaseUser.uid,
            updatedByName: currentUser.internalName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const nowIso = new Date().toISOString();
        setKioskChecklistTemplates((prev) => {
          const nextItem: KioskChecklistTemplate = {
            id: templateId,
            scopeType: isGlobal ? 'global' : 'kiosk',
            kioskId: isGlobal ? '' : templateId,
            useGlobalDefault,
            openingItems,
            closingItems,
            updatedByUserId: currentUser.id,
            updatedByUid: firebaseUser.uid,
            updatedByName: currentUser.internalName,
            createdAt: existing?.createdAt || nowIso,
            updatedAt: nowIso,
          };
          return [...prev.filter((t) => t.id !== templateId), nextItem];
        });

        const label = isGlobal
          ? 'Bộ mẫu Checklist chuẩn chung'
          : `${kiosk?.code || templateId} · ${kiosk?.name || templateId}`;
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'kiosk_checklist_template_save',
          targetType: 'kiosk_checklist_template',
          targetId: templateId,
          ...(!isGlobal && kiosk ? { kioskId: kiosk.id, storeId: kiosk.storeId || undefined } : {}),
          targetLabel: label,
          summary: `${currentUser.internalName} lưu ${label}${useGlobalDefault ? ' (dùng mẫu chung)' : ` (Mở: ${openingItems.length} · Đóng: ${closingItems.length})`}`,
        });
        pushToast({
          title: 'Đã lưu cấu hình Checklist',
          message: isGlobal
            ? `Bộ mẫu chuẩn chung (${openingItems.length} mở · ${closingItems.length} đóng) đã được áp dụng.`
            : useGlobalDefault
            ? `${kiosk?.name}: sử dụng bộ mẫu chuẩn chung.`
            : `${kiosk?.name}: đã lưu danh mục riêng (${openingItems.length} mở · ${closingItems.length} đóng).`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `kioskChecklistTemplates/${templateId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      sessionCapabilities.canManageTakeawayChain,
      isAssignedStoreManagerForKiosk,
      unifiedWorkLocations,
      kioskChecklistTemplates,
      recordAuditLog,
      pushToast,
    ]
  );

  // --- WAVE 3: PAYROLL PERIOD CLOSING & OFFICIAL PAYSLIPS ---

  const closePayrollPeriod = useCallback(
    async (input: { targetMonth: string; storeIds: string[]; closingNote?: string }) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      const targetMonth = validateTargetMonthYM(input.targetMonth);
      const closingNote = clampString(input.closingNote || '', 500);
      const requestedStores = Array.from(
        new Set((input.storeIds || []).map((s) => normalizePayrollPeriodStoreId(s)).filter(Boolean))
      );
      if (requestedStores.length === 0) {
        throw new Error('Vui lòng chọn ít nhất 1 đơn vị để chốt kỳ lương.');
      }

      for (const storeId of requestedStores) {
        if (
          !canActorClosePayrollPeriod({
            actorRole: sessionCapabilities.role,
            actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
            actorStoreId: currentUser.storeId,
            storeId,
          })
        ) {
          const storeLabel =
            storeId === 'unassigned' ? 'Nhân sự chưa gán đơn vị' : storeNameMap.get(storeId) || storeId;
          throw new Error(
            `Chỉ Admin, Chủ đầu tư hoặc Quản lý chuỗi phụ trách mới được chốt kỳ lương cho ${storeLabel}.`
          );
        }
      }

      const fullUsersForPayroll: UserProfile[] = staffProfilesRaw.map((p) => {
        const allowedWorkspaces = resolveAllowedWorkspaces(p.allowedWorkspaces);
        const defaultWorkspace = resolveDefaultWorkspace(p.defaultWorkspace, allowedWorkspaces);
        return {
          id: p.id,
          ...(p.staffCode ? { staffCode: p.staffCode } : {}),
          internalName: p.internalName,
          username: p.username,
          role: p.role,
          canScheduleOpenings: p.canScheduleOpenings,
          canGoOpening: p.canGoOpening !== false,
          allowedWorkspaces,
          defaultWorkspace,
          assignedStoreIds: p.assignedStoreIds,
          assignedKioskIds: p.assignedKioskIds,
          directManagerId: p.directManagerId || '',
          directManagerUid: p.directManagerUid || '',
          phone: '',
          storeId: p.storeId || '',
          department: p.department,
          isActive: p.isActive,
          createdByUid: p.createdByUid || '',
          linkedUid: p.linkedUid || '',
          createdAt: p.createdAt,
        };
      });

      const ops: Array<(batch: WriteBatch) => void> = [];
      const pushNotifications: Array<{ userId: string; title: string; message: string }> = [];
      const closedUnitSummaries: Array<{
        periodKey: string;
        storeId: string;
        storeName: string;
        revision: number;
        staffCount: number;
        totalNetPayVnd: number;
      }> = [];
      const actorDisplayName = clampString(
        currentUser.internalName || firebaseUser.displayName || 'Quản lý',
        120
      );

      for (const storeId of requestedStores) {
        const periodKey = buildPayrollPeriodKey(targetMonth, storeId);
        const periodRef = doc(db, 'payrollPeriods', periodKey);
        const existingPeriodSnap = await getDoc(periodRef).catch(() => null);
        const existingData = existingPeriodSnap?.exists() ? existingPeriodSnap.data() : null;
        if (existingData && existingData.status === 'locked') {
          if (requestedStores.length === 1) {
            throw new Error(`Kỳ lương tháng ${targetMonth} của đơn vị này đã được chốt trước đó.`);
          }
          continue;
        }

        const preview = computePayrollClosingPreview({
          targetMonth,
          storeId,
          actorUserId: currentUser.id,
          actorUid: firebaseUser.uid,
          actorRole: sessionCapabilities.role,
          actorStoreId: currentUser.storeId,
          actorDepartment: currentUser.department,
          actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
          actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
          users: fullUsersForPayroll,
          stores,
          kiosks: unifiedWorkLocations,
          shifts: kioskShifts,
          attendances: kioskAttendances,
          overtimeRequests,
          openings,
          assignments,
          openingAttendances,
          standardDaysConfigs: payrollStandardDays,
          staffPayrollRates,
          payrollEntries,
          salaryAdvanceRequests,
          payrollPeriods,
        });

        const nextRevision = existingData
          ? Math.max(1, Math.round(Number(existingData.revision || 1))) + 1
          : 1;
        const previewWithRev = { ...preview, nextRevision };
        const snapshots = buildOfficialPayslipSnapshots({
          preview: previewWithRev,
          kiosks: unifiedWorkLocations,
          stores,
          openings,
        });

        const cleanStoreName = clampString(preview.storeName, 160);
        if (existingData) {
          ops.push((batch) =>
            batch.update(periodRef, {
              storeName: cleanStoreName,
              status: 'locked',
              revision: nextRevision,
              staffCount: preview.staffCount,
              totalNetPayVnd: preview.totalNetPayVnd,
              closingNote,
              closedByUserId: currentUser.id,
              closedByUid: firebaseUser.uid,
              closedByName: actorDisplayName,
              closedAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        } else {
          ops.push((batch) =>
            batch.set(periodRef, {
              id: periodKey,
              periodKey,
              targetMonth,
              storeId: preview.storeId,
              storeName: cleanStoreName,
              status: 'locked',
              revision: 1,
              staffCount: preview.staffCount,
              totalNetPayVnd: preview.totalNetPayVnd,
              closingNote,
              closedByUserId: currentUser.id,
              closedByUid: firebaseUser.uid,
              closedByName: actorDisplayName,
              closedAt: serverTimestamp(),
              reopenReason: '',
              reopenedByUserId: '',
              reopenedByUid: '',
              reopenedByName: '',
              reopenedAt: null,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }

        for (const snap of snapshots) {
          const targetUser = fullUsersForPayroll.find((u) => u.id === snap.userId);
          const managerUids = computePayrollManagerUidsForTarget(
            targetUser,
            undefined,
            snap.storeId === 'unassigned' ? '' : snap.storeId
          );
          const cleanUserCode = /^[A-Z0-9._-]+$/.test(snap.userCode) ? snap.userCode : '';
          ops.push((batch) =>
            batch.set(doc(db, 'officialPayslips', snap.id), {
              id: snap.id,
              payslipKey: snap.payslipKey,
              periodKey: snap.periodKey,
              targetMonth: snap.targetMonth,
              storeId: snap.storeId,
              storeName: cleanStoreName,
              userId: snap.userId,
              userUid: snap.userUid,
              userName: clampString(snap.userName, 120),
              userCode: cleanUserCode,
              role: snap.role,
              revision: nextRevision,
              periodStatus: 'locked',
              standardDays: snap.standardDays,
              scheduledShiftCount: snap.scheduledShiftCount,
              workedShiftCount: snap.workedShiftCount,
              plannedHoursTotal: snap.plannedHoursTotal,
              workedHoursTotal: snap.workedHoursTotal,
              workedShiftPayVnd: snap.workedShiftPayVnd,
              overtimeMinutesTotal: snap.overtimeMinutesTotal,
              overtimePayVnd: snap.overtimePayVnd,
              allowancesVnd: snap.allowancesVnd,
              bonusesVnd: snap.bonusesVnd,
              deductionsVnd: snap.deductionsVnd,
              advancesVnd: snap.advancesVnd,
              netPayVnd: snap.netPayVnd,
              lineItems: snap.lineItems,
              shiftSummaries: snap.shiftSummaries,
              staffAckStatus: 'pending',
              staffAckNote: '',
              staffAckAt: null,
              managerResolutionNote: '',
              resolvedByUserId: '',
              resolvedByUid: '',
              resolvedByName: '',
              resolvedAt: null,
              closedByUserId: currentUser.id,
              closedByName: actorDisplayName,
              closedAt: serverTimestamp(),
              managerUids,
              updatedAt: serverTimestamp(),
            })
          );

          if (snap.userId !== currentUser.id) {
            const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
            const title = clampString(`Phiếu lương chính thức tháng ${targetMonth}`, 200);
            const message = clampString(
              `Kỳ lương ${targetMonth} (${cleanStoreName}${nextRevision > 1 ? ` · lần ${nextRevision}` : ''}) đã được chốt. Thực nhận: ${formatCurrencyVND(snap.netPayVnd)}. Vui lòng kiểm tra và xác nhận.`,
              1000
            );
            ops.push((batch) =>
              batch.set(doc(db, 'notifications', notifId), {
                id: notifId,
                recipientUserId: snap.userId,
                recipientUid: snap.userUid || '',
                actorUserId: currentUser.id,
                actorUid: firebaseUser.uid,
                openingId: '',
                kioskId: '',
                type: 'payroll_period_closed',
                title,
                message,
                requiresConfirmation: false,
                isRead: false,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              })
            );
            pushNotifications.push({ userId: snap.userId, title, message });
          }
        }

        closedUnitSummaries.push({
          periodKey,
          storeId: preview.storeId,
          storeName: cleanStoreName,
          revision: nextRevision,
          staffCount: preview.staffCount,
          totalNetPayVnd: preview.totalNetPayVnd,
        });
      }

      if (closedUnitSummaries.length === 0) {
        throw new Error(`Tất cả đơn vị đã chọn đều đã chốt kỳ lương tháng ${targetMonth}.`);
      }

      try {
        await commitInChunks(ops);
        for (const p of pushNotifications) {
          dispatchPush([p.userId], p.title, p.message, undefined, false);
        }
        for (const item of closedUnitSummaries) {
          void recordAuditLog({
            module: 'takeaway',
            actionType: 'payroll_period_close',
            targetType: 'payroll_period',
            targetId: item.periodKey,
            ...(item.storeId !== 'unassigned' ? { storeId: item.storeId } : {}),
            targetLabel: `Tháng ${targetMonth} · ${item.storeName}`,
            changes: [
              createAuditChange(
                'status',
                'Trạng thái kỳ lương',
                item.revision > 1 ? `Mở lại (lần ${item.revision - 1})` : 'Chưa chốt',
                `Đã chốt lần ${item.revision} (${item.staffCount} phiếu · ${formatCurrencyVND(item.totalNetPayVnd)})`
              )!,
            ],
            summary: `${actorDisplayName} chốt kỳ lương ${targetMonth} tại ${item.storeName} (${item.staffCount} nhân sự · ${formatCurrencyVND(item.totalNetPayVnd)})`,
          });
        }
        pushToast({
          title:
            closedUnitSummaries.length === 1
              ? `Đã chốt kỳ lương ${targetMonth}`
              : `Đã chốt ${closedUnitSummaries.length} đơn vị kỳ ${targetMonth}`,
          message:
            closedUnitSummaries.length === 1
              ? `${closedUnitSummaries[0].storeName} · ${closedUnitSummaries[0].staffCount} phiếu lương chính thức đã phát hành.`
              : `Đã phát hành ${pushNotifications.length} phiếu lương chính thức cho nhân sự.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `payrollPeriods/${targetMonth}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      staffProfilesRaw,
      stores,
      unifiedWorkLocations,
      overtimeRequests,
      kioskShifts,
      kioskAttendances,
      openings,
      assignments,
      openingAttendances,
      payrollStandardDays,
      staffPayrollRates,
      payrollEntries,
      salaryAdvanceRequests,
      payrollPeriods,
      storeNameMap,
      computePayrollManagerUidsForTarget,
      dispatchPush,
      recordAuditLog,
      pushToast,
    ]
  );

  const reopenPayrollPeriod = useCallback(
    async (input: { targetMonth: string; storeId: string; reopenReason: string }) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      const targetMonth = validateTargetMonthYM(input.targetMonth);
      const storeId = normalizePayrollPeriodStoreId(input.storeId);
      const reopenReason = clampString(input.reopenReason, 500);
      if (reopenReason.length < 3) {
        throw new Error('Vui lòng nhập lý do mở khóa kỳ lương (tối thiểu 3 ký tự).');
      }
      if (
        !canActorClosePayrollPeriod({
          actorRole: sessionCapabilities.role,
          actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
          actorStoreId: currentUser.storeId,
          storeId,
        })
      ) {
        throw new Error('Chỉ Admin, Chủ đầu tư hoặc Quản lý chuỗi phụ trách mới được mở khóa kỳ lương.');
      }

      const periodKey = buildPayrollPeriodKey(targetMonth, storeId);
      const periodRef = doc(db, 'payrollPeriods', periodKey);
      const existingSnap = await getDoc(periodRef);
      if (!existingSnap.exists() || existingSnap.data().status !== 'locked') {
        throw new Error('Kỳ lương này hiện không ở trạng thái Đã chốt.');
      }
      const existingData = existingSnap.data();
      const storeName = String(existingData.storeName || storeNameMap.get(storeId) || storeId);
      const actorDisplayName = clampString(
        currentUser.internalName || firebaseUser.displayName || 'Quản lý',
        120
      );

      const isGlobalRole =
        sessionCapabilities.role === 'admin' || sessionCapabilities.role === 'owner';
      const payslipsSnap = await getDocs(
        isGlobalRole
          ? query(collection(db, 'officialPayslips'), where('periodKey', '==', periodKey))
          : query(
              collection(db, 'officialPayslips'),
              where('periodKey', '==', periodKey),
              where('managerUids', 'array-contains', firebaseUser.uid)
            )
      ).catch(() => null);

      const targetPayslipIds = new Set<string>();
      if (payslipsSnap) {
        for (const d of payslipsSnap.docs) {
          if (d.data().periodStatus === 'locked') targetPayslipIds.add(d.id);
        }
      }
      for (const p of officialPayslips) {
        if (p.periodKey === periodKey && p.periodStatus === 'locked') {
          targetPayslipIds.add(p.id);
        }
      }

      const ops: Array<(batch: WriteBatch) => void> = [
        (batch) =>
          batch.update(periodRef, {
            status: 'reopened',
            reopenReason,
            reopenedByUserId: currentUser.id,
            reopenedByUid: firebaseUser.uid,
            reopenedByName: actorDisplayName,
            reopenedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      ];

      for (const payslipId of targetPayslipIds) {
        ops.push((batch) =>
          batch.update(doc(db, 'officialPayslips', payslipId), {
            periodStatus: 'superseded',
            updatedAt: serverTimestamp(),
          })
        );
      }

      try {
        await commitInChunks(ops);
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'payroll_period_reopen',
          targetType: 'payroll_period',
          targetId: periodKey,
          ...(storeId !== 'unassigned' ? { storeId } : {}),
          targetLabel: `Tháng ${targetMonth} · ${storeName}`,
          changes: [
            createAuditChange(
              'status',
              'Mở khóa kỳ lương',
              'Đã chốt kỳ lương',
              `Mở lại điều chỉnh (${reopenReason})`
            )!,
          ],
          summary: `${actorDisplayName} mở khóa kỳ lương ${targetMonth} tại ${storeName}. Lý do: ${reopenReason}`,
        });
        pushToast({
          title: `Đã mở khóa kỳ lương ${targetMonth}`,
          message: `${storeName} đã cho phép chỉnh sửa lại chấm công, phụ cấp và ứng lương.`,
          tone: 'warning',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `payrollPeriods/${periodKey}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      storeNameMap,
      officialPayslips,
      recordAuditLog,
      pushToast,
    ]
  );

  const acknowledgeOfficialPayslip = useCallback(
    async (input: { payslipId: string; status: 'confirmed' | 'disputed'; note?: string }) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(input.payslipId, 'ID phiếu lương');
      const payslip = officialPayslips.find((p) => p.id === input.payslipId);
      if (!payslip) throw new Error('Không tìm thấy phiếu lương chính thức.');
      if (payslip.userId !== currentUser.id && payslip.userUid !== firebaseUser.uid) {
        throw new Error('Bạn chỉ có thể xác nhận phiếu lương của chính mình.');
      }
      if (payslip.periodStatus !== 'locked') {
        throw new Error('Kỳ lương này đang mở lại điều chỉnh, vui lòng chờ quản lý chốt lại.');
      }
      const period = payrollPeriods.find(
        (p) => p.id === payslip.periodKey || p.periodKey === payslip.periodKey
      );
      if (period && period.status !== 'locked') {
        throw new Error('Kỳ lương đang mở lại điều chỉnh, không thể xác nhận lúc này.');
      }

      const nextStatus: PayslipStaffAckStatus =
        input.status === 'disputed' ? 'disputed' : 'confirmed';
      const cleanNote = clampString(input.note || '', 500);
      if (nextStatus === 'disputed' && cleanNote.length < 3) {
        throw new Error('Vui lòng nhập nội dung sai sót cần đối chiếu (tối thiểu 3 ký tự).');
      }

      const ops: Array<(batch: WriteBatch) => void> = [
        (batch) =>
          batch.update(doc(db, 'officialPayslips', payslip.id), {
            staffAckStatus: nextStatus,
            staffAckNote: cleanNote,
            staffAckAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      ];

      const notifyManagers: string[] = [];
      const disputeTitle = clampString(
        `Báo sai sót phiếu lương ${payslip.targetMonth}: ${payslip.userName}`,
        200
      );
      const disputeMessage = clampString(
        `${payslip.userName}${payslip.userCode ? ` (${payslip.userCode})` : ''} báo sai sót phiếu lương kỳ ${payslip.targetMonth} tại ${payslip.storeName}: ${cleanNote}`,
        1000
      );

      if (nextStatus === 'disputed') {
        const recipients = staffProfilesRaw.filter((p) => {
          if (!p.isActive || p.id === currentUser.id) return false;
          const role = normalizeUserRole(p.role);
          if (role === 'admin' || role === 'owner') return true;
          if (role === 'chain_manager') {
            return canActorClosePayrollPeriod({
              actorRole: role,
              actorAssignedStoreIds: p.assignedStoreIds,
              actorStoreId: p.storeId,
              storeId: payslip.storeId,
            });
          }
          if (role === 'store_manager' || role === 'shop_manager') {
            return canActorSuperviseTargetStaff({
              actorUserId: p.id,
              actorUid: p.linkedUid,
              actorRole: role,
              actorStoreId: p.storeId,
              actorDepartment: p.department,
              actorAssignedStoreIds: p.assignedStoreIds,
              actorAssignedKioskIds: p.assignedKioskIds,
              target: currentUser,
              kioskStoreId: payslip.storeId === 'unassigned' ? '' : payslip.storeId,
            });
          }
          return false;
        });
        for (const mgr of recipients) {
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: mgr.id,
              recipientUid: mgr.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: '',
              kioskId: '',
              type: 'official_payslip_disputed',
              title: disputeTitle,
              message: disputeMessage,
              requiresConfirmation: false,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          notifyManagers.push(mgr.id);
        }
      }

      try {
        await commitInChunks(ops);
        if (nextStatus === 'disputed' && notifyManagers.length > 0) {
          dispatchPush(notifyManagers, disputeTitle, disputeMessage, undefined, false);
        }
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'official_payslip_ack',
          targetType: 'official_payslip',
          targetId: payslip.id,
          ...(payslip.storeId !== 'unassigned' ? { storeId: payslip.storeId } : {}),
          targetLabel: `${payslip.targetMonth} · ${payslip.storeName} · ${payslip.userName}`,
          changes: [
            createAuditChange(
              'staffAckStatus',
              'Xác nhận phiếu lương',
              payslipAckStatusLabel(payslip.staffAckStatus),
              nextStatus === 'confirmed' ? 'Đã xác nhận đúng' : `Báo sai sót (${cleanNote})`
            )!,
          ],
          summary:
            nextStatus === 'confirmed'
              ? `${currentUser.internalName} xác nhận đúng phiếu lương tháng ${payslip.targetMonth} (${payslip.storeName})`
              : `${currentUser.internalName} báo sai sót phiếu lương tháng ${payslip.targetMonth} (${payslip.storeName}): ${cleanNote}`,
        });
        pushToast({
          title:
            nextStatus === 'confirmed'
              ? 'Đã xác nhận phiếu lương'
              : 'Đã gửi báo sai sót phiếu lương',
          message:
            nextStatus === 'confirmed'
              ? `Phiếu lương kỳ ${payslip.targetMonth} (${payslip.storeName}) đã được xác nhận.`
              : 'Phản ánh sai sót đã được gửi tới quản lý và chủ đầu tư kiểm tra.',
          tone: nextStatus === 'confirmed' ? 'success' : 'warning',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `officialPayslips/${payslip.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      officialPayslips,
      payrollPeriods,
      staffProfilesRaw,
      dispatchPush,
      recordAuditLog,
      pushToast,
    ]
  );

  const resolveOfficialPayslipDispute = useCallback(
    async (input: { payslipId: string; resolutionNote: string }) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(input.payslipId, 'ID phiếu lương');
      const payslip = officialPayslips.find((p) => p.id === input.payslipId);
      if (!payslip) throw new Error('Không tìm thấy phiếu lương.');
      const resolutionNote = clampString(input.resolutionNote, 500);
      if (resolutionNote.length < 3) {
        throw new Error('Vui lòng nhập nội dung phản hồi đối chiếu (tối thiểu 3 ký tự).');
      }

      const targetStaff = staffProfilesRaw.find((u) => u.id === payslip.userId);
      const canClose = canActorClosePayrollPeriod({
        actorRole: sessionCapabilities.role,
        actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
        actorStoreId: currentUser.storeId,
        storeId: payslip.storeId,
      });
      const canSupervise = targetStaff
        ? canActorEditStaffPayroll({
            actorUserId: currentUser.id,
            actorUid: firebaseUser.uid,
            actorRole: sessionCapabilities.role,
            actorStoreId: currentUser.storeId,
            actorDepartment: currentUser.department,
            actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
            actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
            target: targetStaff,
          })
        : false;
      if (!canClose && !canSupervise) {
        throw new Error('Bạn không có quyền phản hồi đối chiếu cho phiếu lương này.');
      }

      const actorDisplayName = clampString(
        currentUser.internalName || firebaseUser.displayName || 'Quản lý',
        120
      );
      const title = clampString(`Phản hồi đối chiếu lương ${payslip.targetMonth}`, 200);
      const message = clampString(
        `${actorDisplayName} đã phản hồi phiếu lương kỳ ${payslip.targetMonth} (${payslip.storeName}): ${resolutionNote}`,
        1000
      );

      const ops: Array<(batch: WriteBatch) => void> = [
        (batch) =>
          batch.update(doc(db, 'officialPayslips', payslip.id), {
            managerResolutionNote: resolutionNote,
            resolvedByUserId: currentUser.id,
            resolvedByUid: firebaseUser.uid,
            resolvedByName: actorDisplayName,
            resolvedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      ];

      if (payslip.userId !== currentUser.id) {
        const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
        ops.push((batch) =>
          batch.set(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientUserId: payslip.userId,
            recipientUid: payslip.userUid || '',
            actorUserId: currentUser.id,
            actorUid: firebaseUser.uid,
            openingId: '',
            kioskId: '',
            type: 'official_payslip_resolved',
            title,
            message,
            requiresConfirmation: false,
            isRead: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }

      try {
        await commitInChunks(ops);
        if (payslip.userId !== currentUser.id) {
          dispatchPush([payslip.userId], title, message, undefined, false);
        }
        void recordAuditLog({
          module: 'takeaway',
          actionType: 'official_payslip_resolve',
          targetType: 'official_payslip',
          targetId: payslip.id,
          ...(payslip.storeId !== 'unassigned' ? { storeId: payslip.storeId } : {}),
          targetLabel: `${payslip.targetMonth} · ${payslip.storeName} · ${payslip.userName}`,
          changes: [
            createAuditChange(
              'managerResolutionNote',
              'Phản hồi đối chiếu',
              payslip.managerResolutionNote || 'Chưa phản hồi',
              resolutionNote
            )!,
          ],
          summary: `${actorDisplayName} phản hồi đối chiếu phiếu lương ${payslip.targetMonth} của ${payslip.userName}: ${resolutionNote}`,
        });
        pushToast({
          title: 'Đã lưu phản hồi đối chiếu',
          message: `Đã gửi phản hồi tới ${payslip.userName}.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `officialPayslips/${payslip.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      officialPayslips,
      staffProfilesRaw,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      dispatchPush,
      recordAuditLog,
      pushToast,
    ]
  );

  const upsertUserChatState = useCallback(
    async (
      targetType: 'conversation' | 'broadcast_inbox',
      targetId: string,
      patch: { markRead?: boolean; isMuted?: boolean; addAcknowledgeId?: string }
    ): Promise<UserChatState | null> => {
      if (!firebaseUser || !currentUser) return null;
      const docId = buildUserChatStateDocId(firebaseUser.uid, targetType, targetId);
      const ref = doc(db, 'userChatStates', docId);
      const cached = userChatStatesRef.current.find((s) => s.id === docId) || null;
      const existingSnap = await getDoc(ref).catch(() => null);
      const exists = Boolean(existingSnap?.exists());

      if (!exists) {
        const acknowledgedIds = patch.addAcknowledgeId ? [patch.addAcknowledgeId] : [];
        await setDoc(ref, {
          id: docId,
          uid: firebaseUser.uid,
          userId: currentUser.id,
          targetType,
          targetId,
          lastReadAt: patch.markRead ? serverTimestamp() : null,
          isMuted: Boolean(patch.isMuted),
          acknowledgedIds,
          updatedAt: serverTimestamp(),
        });
        return {
          id: docId,
          uid: firebaseUser.uid,
          userId: currentUser.id,
          targetType,
          targetId,
          lastReadAt: patch.markRead ? new Date().toISOString() : null,
          isMuted: Boolean(patch.isMuted),
          acknowledgedIds,
          updatedAt: new Date().toISOString(),
        };
      }

      const existingData = existingSnap?.data() || {};
      const prevAcks = Array.isArray(existingData.acknowledgedIds)
        ? (existingData.acknowledgedIds as string[])
        : cached?.acknowledgedIds || [];
      const nextAcks =
        patch.addAcknowledgeId && !prevAcks.includes(patch.addAcknowledgeId)
          ? [...prevAcks, patch.addAcknowledgeId].slice(-1000)
          : prevAcks;

      const updatePayload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (patch.markRead) {
        updatePayload.lastReadAt = serverTimestamp();
      }
      if (typeof patch.isMuted === 'boolean') {
        updatePayload.isMuted = patch.isMuted;
      }
      if (patch.addAcknowledgeId && !prevAcks.includes(patch.addAcknowledgeId)) {
        updatePayload.acknowledgedIds = nextAcks;
      }

      await updateDoc(ref, updatePayload);
      return {
        id: docId,
        uid: firebaseUser.uid,
        userId: currentUser.id,
        targetType,
        targetId,
        lastReadAt: patch.markRead
          ? new Date().toISOString()
          : cached?.lastReadAt || null,
        isMuted:
          typeof patch.isMuted === 'boolean'
            ? patch.isMuted
            : Boolean(existingData.isMuted ?? cached?.isMuted),
        acknowledgedIds: nextAcks,
        updatedAt: new Date().toISOString(),
      };
    },
    [firebaseUser, currentUser]
  );

  const openOrCreateDirectConversation = useCallback(
    async (targetUserId: string): Promise<ChatConversation> => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(targetUserId, 'Mã nhân sự');
      if (targetUserId === currentUser.id) {
        throw new Error('Không thể tạo cuộc trò chuyện cá nhân với chính mình.');
      }

      const peer = staffProfilesRaw.find((p) => p.id === targetUserId);
      if (!peer) throw new Error('Không tìm thấy hồ sơ nhân sự này.');

      const pairKey = buildDirectPairKey(currentUser.id, targetUserId);
      const convId = buildDirectConversationId(currentUser.id, targetUserId);

      const cached = chatConversationsRef.current.find((c) => c.id === convId);
      if (cached) {
        setActiveChatConversationId(convId);
        return cached;
      }

      const existingSnap = await getDoc(doc(db, 'conversations', convId)).catch(() => null);
      if (existingSnap?.exists()) {
        const mapped = mapChatConversationDoc(existingSnap);
        const expectedUids = boundTeamUids([
          ...mapped.memberUids,
          firebaseUser.uid,
          ...(peer.linkedUid ? [peer.linkedUid] : []),
        ]);
        if (
          !mapped.memberUids.includes(firebaseUser.uid) ||
          (peer.linkedUid && !mapped.memberUids.includes(peer.linkedUid))
        ) {
          await updateDoc(doc(db, 'conversations', convId), {
            memberUids: expectedUids,
            adminUids: mapped.adminUids,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
        setActiveChatConversationId(convId);
        return { ...mapped, memberUids: expectedUids };
      }

      const memberIds = [currentUser.id, targetUserId].sort();
      const memberUids = boundTeamUids([
        firebaseUser.uid,
        ...(peer.linkedUid ? [peer.linkedUid] : []),
      ]);
      const nowIso = new Date().toISOString();

      try {
        await setDoc(doc(db, 'conversations', convId), {
          id: convId,
          kind: 'direct',
          directPairKey: pairKey,
          title: '',
          scopeType: 'general',
          scopeStoreId: '',
          scopeKioskId: '',
          memberIds,
          memberUids,
          adminUserIds: [],
          adminUids: [],
          createdByUserId: currentUser.id,
          createdByUid: firebaseUser.uid,
          lastMessageId: '',
          lastMessageType: 'text',
          lastMessagePreview: '',
          lastSenderUserId: '',
          lastSenderName: '',
          lastMessageAt: null,
          pinnedMessageId: '',
          pinnedMessagePreview: '',
          pinnedSenderName: '',
          pinnedAt: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        setActiveChatConversationId(convId);
        return {
          id: convId,
          kind: 'direct',
          directPairKey: pairKey,
          title: '',
          scopeType: 'general',
          scopeStoreId: '',
          scopeKioskId: '',
          memberIds,
          memberUids,
          adminUserIds: [],
          adminUids: [],
          createdByUserId: currentUser.id,
          createdByUid: firebaseUser.uid,
          lastMessageId: '',
          lastMessageType: 'text',
          lastMessagePreview: '',
          lastSenderUserId: '',
          lastSenderName: '',
          lastMessageAt: null,
          pinnedMessageId: '',
          pinnedMessagePreview: '',
          pinnedSenderName: '',
          pinnedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
        throw err;
      }
    },
    [firebaseUser, currentUser, staffProfilesRaw]
  );

  const createGroupConversation = useCallback(
    async (input: CreateGroupConversationInput): Promise<ChatConversation> => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');

      const channelMode = normalizeChatChannelMode(input.channelMode);
      const isAnnouncement = channelMode === 'announcement';
      const title = clampString(input.title, CHAT_TITLE_MAX_LEN);
      if (title.length < 1) {
        throw new Error(
          isAnnouncement ? 'Vui lòng nhập tên kênh thông báo.' : 'Vui lòng nhập tên nhóm mới.'
        );
      }

      const cleanAvatar = clampString(input.avatarDataUrl || '', AVATAR_DATA_URL_MAX_LEN + 100);
      if (!isValidAvatarDataUrl(cleanAvatar)) {
        throw new Error('Ảnh đại diện nhóm/kênh không hợp lệ hoặc vượt quá giới hạn dung lượng.');
      }

      const scopeType: ChatScopeType = VALID_CHAT_SCOPE_TYPES.includes(input.scopeType)
        ? input.scopeType
        : 'general';
      const scopeKioskId =
        scopeType === 'kiosk' ? clampString(input.scopeKioskId || '', 128) : '';
      const resolvedKioskStoreId = scopeKioskId
        ? takeawayKiosks.find((k) => k.id === scopeKioskId)?.storeId || ''
        : '';
      const scopeStoreId =
        scopeType === 'store'
          ? clampString(input.scopeStoreId || '', 128)
          : scopeType === 'kiosk'
          ? clampString(input.scopeStoreId || resolvedKioskStoreId, 128)
          : '';

      if (scopeType === 'store' && !scopeStoreId) {
        throw new Error('Vui lòng chọn Chi nhánh / Cửa hàng cho nhóm.');
      }
      if (scopeType === 'kiosk' && !scopeKioskId) {
        throw new Error('Vui lòng chọn Quán / Quầy cho nhóm.');
      }

      const allowed = canActorCreateGroupChat({
        actorRole: sessionCapabilities.role,
        actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
        actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
        scopeType,
        scopeStoreId,
        scopeKioskId,
        kiosks: takeawayKiosks,
      });
      if (!allowed) {
        throw new Error(
          isAnnouncement
            ? 'Bạn không có quyền tạo kênh thông báo trong phạm vi này.'
            : 'Bạn không có quyền tạo nhóm chat trong phạm vi này.'
        );
      }

      const rawMemberIds = Array.from(
        new Set([currentUser.id, ...(input.memberIds || [])].map((id) => clampString(id, 128)).filter(Boolean))
      ).slice(0, CHAT_MAX_GROUP_MEMBERS);
      if (rawMemberIds.length === 0) {
        throw new Error('Nhóm phải có ít nhất 1 thành viên.');
      }

      const profileById = new Map(staffProfilesRaw.map((p) => [p.id, p]));
      const memberUids = boundTeamUids([
        firebaseUser.uid,
        ...rawMemberIds.map((id) => profileById.get(id)?.linkedUid || '').filter(Boolean),
      ]);
      const extraAdminIds = Array.isArray(input.adminUserIds)
        ? input.adminUserIds
            .map((id) => clampString(id, 128))
            .filter((id) => id && rawMemberIds.includes(id))
        : [];
      const adminUserIds = Array.from(new Set([currentUser.id, ...extraAdminIds]));
      const adminUids = boundTeamUids([
        firebaseUser.uid,
        ...adminUserIds.map((id) => profileById.get(id)?.linkedUid || '').filter(Boolean),
      ]);
      const actorName = clampString(
        currentUser.internalName || firebaseUser.displayName || 'Quản lý',
        120
      );

      const convId = `grp_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      const initMsgId = `msg_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      const initBody = clampString(
        isAnnouncement
          ? `${actorName} đã tạo kênh thông báo "${title}"`
          : `${actorName} đã tạo nhóm "${title}"`,
        300
      );
      const nowIso = new Date().toISOString();

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'conversations', convId), {
          id: convId,
          kind: 'group',
          channelMode,
          avatarDataUrl: cleanAvatar,
          directPairKey: '',
          title,
          scopeType,
          scopeStoreId,
          scopeKioskId,
          memberIds: rawMemberIds,
          memberUids,
          adminUserIds,
          adminUids,
          createdByUserId: currentUser.id,
          createdByUid: firebaseUser.uid,
          lastMessageId: initMsgId,
          lastMessageType: 'system',
          lastMessagePreview: initBody.slice(0, 140),
          lastSenderUserId: currentUser.id,
          lastSenderName: actorName,
          lastMessageAt: serverTimestamp(),
          pinnedMessageId: '',
          pinnedMessagePreview: '',
          pinnedSenderName: '',
          pinnedAt: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'conversations', convId, 'messages', initMsgId), {
          id: initMsgId,
          conversationId: convId,
          senderUserId: currentUser.id,
          senderUid: firebaseUser.uid,
          senderName: actorName,
          senderRole: normalizeUserRole(sessionCapabilities.role),
          messageType: 'system',
          body: initBody,
          imageDataUrl: '',
          replyToMessageId: '',
          replyToSenderName: '',
          replyToPreview: '',
          isPinned: false,
          pinnedByUserId: '',
          pinnedByName: '',
          pinnedAt: null,
          isDeleted: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        setActiveChatConversationId(convId);
        void upsertUserChatState('conversation', convId, { markRead: true }).catch(() => {});
        void recordAuditLog({
          module: scopeType === 'general' ? 'opening' : 'takeaway',
          actionType: 'chat_group_create',
          targetType: 'chat_conversation',
          targetId: convId,
          targetLabel: title,
          ...(scopeStoreId ? { storeId: scopeStoreId } : {}),
          ...(scopeKioskId ? { kioskId: scopeKioskId } : {}),
          summary: isAnnouncement
            ? `${actorName} tạo kênh thông báo "${title}" (${rawMemberIds.length} thành viên)`
            : `${actorName} tạo nhóm chat "${title}" (${rawMemberIds.length} thành viên)`,
        });
        pushToast({
          title: isAnnouncement ? 'Đã tạo kênh thông báo mới' : 'Đã tạo nhóm mới',
          message: `${title} (${rawMemberIds.length} thành viên)`,
          tone: 'success',
        });

        return {
          id: convId,
          kind: 'group',
          channelMode,
          avatarDataUrl: cleanAvatar,
          directPairKey: '',
          title,
          scopeType,
          scopeStoreId,
          scopeKioskId,
          memberIds: rawMemberIds,
          memberUids,
          adminUserIds,
          adminUids,
          createdByUserId: currentUser.id,
          createdByUid: firebaseUser.uid,
          lastMessageId: initMsgId,
          lastMessageType: 'system',
          lastMessagePreview: initBody.slice(0, 140),
          lastSenderUserId: currentUser.id,
          lastSenderName: actorName,
          lastMessageAt: nowIso,
          pinnedMessageId: '',
          pinnedMessagePreview: '',
          pinnedSenderName: '',
          pinnedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
        throw err;
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      takeawayKiosks,
      staffProfilesRaw,
      upsertUserChatState,
      recordAuditLog,
      pushToast,
    ]
  );

  const updateGroupConversation = useCallback(
    async (params: {
      conversationId: string;
      title: string;
      avatarDataUrl?: string;
      memberIds: string[];
      adminUserIds: string[];
    }) => {
      const { conversationId: convId, title, avatarDataUrl, memberIds, adminUserIds } = params;
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(convId, 'ID nhóm chat');
      const conv = chatConversationsRef.current.find((c) => c.id === convId);
      if (!conv || conv.kind !== 'group') {
        throw new Error('Không tìm thấy nhóm hoặc kênh này.');
      }

      const channelMode = normalizeChatChannelMode(conv.channelMode);
      const isAnnouncement = channelMode === 'announcement';
      const actorRole = normalizeUserRole(sessionCapabilities.role);
      const isGroupAdmin =
        actorRole === 'admin' ||
        (!isAnnouncement && actorRole === 'owner') ||
        conv.createdByUserId === currentUser.id ||
        conv.createdByUid === firebaseUser.uid ||
        conv.adminUserIds.includes(currentUser.id) ||
        conv.adminUids.includes(firebaseUser.uid);
      if (!isGroupAdmin) {
        throw new Error(
          isAnnouncement
            ? 'Chỉ Chủ nhóm hoặc Quản trị viên mới có quyền chỉnh sửa kênh thông báo.'
            : 'Chỉ trưởng nhóm hoặc Quản trị viên mới có quyền chỉnh sửa nhóm.'
        );
      }

      const nextTitle = clampString(title, CHAT_TITLE_MAX_LEN);
      if (!nextTitle) {
        throw new Error(isAnnouncement ? 'Tên kênh không được để trống.' : 'Tên nhóm không được để trống.');
      }

      const nextAvatar =
        avatarDataUrl !== undefined
          ? clampString(avatarDataUrl || '', AVATAR_DATA_URL_MAX_LEN + 100)
          : conv.avatarDataUrl || '';
      if (!isValidAvatarDataUrl(nextAvatar)) {
        throw new Error('Ảnh đại diện không hợp lệ hoặc vượt quá giới hạn dung lượng.');
      }

      const canEditAdmins = canUserManageGroupAdmins({
        conversation: conv,
        actorUserId: currentUser.id,
        actorUid: firebaseUser.uid,
        actorRole,
      });

      const ownerId = conv.createdByUserId || currentUser.id;
      const ownerUid = conv.createdByUid || firebaseUser.uid;
      const requestedAdminSeed = canEditAdmins
        ? Array.from(
            new Set(
              [ownerId, ...(adminUserIds && adminUserIds.length > 0 ? adminUserIds : conv.adminUserIds)]
                .map((id) => clampString(id, 128))
                .filter(Boolean)
            )
          )
        : Array.from(new Set(conv.adminUserIds));

      const nextMemberIds = Array.from(
        new Set(
          [ownerId, currentUser.id, ...(memberIds || []), ...requestedAdminSeed]
            .map((id) => clampString(id, 128))
            .filter(Boolean)
        )
      ).slice(0, CHAT_MAX_GROUP_MEMBERS);

      const profileById = new Map(staffProfilesRaw.map((p) => [p.id, p]));
      const nextMemberUids = boundTeamUids([
        ownerUid,
        firebaseUser.uid,
        ...nextMemberIds.map((id) => profileById.get(id)?.linkedUid || '').filter(Boolean),
      ]);

      const nextAdminUserIds = canEditAdmins
        ? Array.from(
            new Set(
              [ownerId, ...requestedAdminSeed].filter((id) => nextMemberIds.includes(id))
            )
          )
        : conv.adminUserIds;

      const nextAdminUids = canEditAdmins
        ? boundTeamUids([
            ownerUid,
            ...nextAdminUserIds.map((id) => profileById.get(id)?.linkedUid || '').filter(Boolean),
            ...(nextAdminUserIds.includes(currentUser.id) ? [firebaseUser.uid] : []),
          ])
        : conv.adminUids;

      const actorName = clampString(
        currentUser.internalName || firebaseUser.displayName || 'Quản lý',
        120
      );
      const sysMsgId = `msg_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      const sysBody = clampString(
        isAnnouncement
          ? `${actorName} đã cập nhật kênh "${nextTitle}" (${nextMemberIds.length} thành viên)`
          : `${actorName} đã cập nhật nhóm "${nextTitle}" (${nextMemberIds.length} thành viên)`,
        300
      );

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'conversations', convId), {
          title: nextTitle,
          avatarDataUrl: nextAvatar,
          memberIds: nextMemberIds,
          memberUids: nextMemberUids,
          adminUserIds: nextAdminUserIds,
          adminUids: nextAdminUids.length > 0 ? nextAdminUids : [ownerUid],
          lastMessageId: sysMsgId,
          lastMessageType: 'system',
          lastMessagePreview: sysBody.slice(0, 140),
          lastSenderUserId: currentUser.id,
          lastSenderName: actorName,
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'conversations', convId, 'messages', sysMsgId), {
          id: sysMsgId,
          conversationId: convId,
          senderUserId: currentUser.id,
          senderUid: firebaseUser.uid,
          senderName: actorName,
          senderRole: actorRole,
          messageType: 'system',
          body: sysBody,
          imageDataUrl: '',
          replyToMessageId: '',
          replyToSenderName: '',
          replyToPreview: '',
          isPinned: false,
          pinnedByUserId: '',
          pinnedByName: '',
          pinnedAt: null,
          isDeleted: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        void recordAuditLog({
          module: conv.scopeType === 'general' ? 'opening' : 'takeaway',
          actionType: 'chat_group_update',
          targetType: 'chat_conversation',
          targetId: convId,
          targetLabel: nextTitle,
          ...(conv.scopeStoreId ? { storeId: conv.scopeStoreId } : {}),
          ...(conv.scopeKioskId ? { kioskId: conv.scopeKioskId } : {}),
          summary: `${actorName} cập nhật ${isAnnouncement ? 'kênh thông báo' : 'nhóm chat'} "${nextTitle}" (${nextMemberIds.length} thành viên)`,
        });
        pushToast({
          title: isAnnouncement ? 'Đã cập nhật kênh thông báo' : 'Đã cập nhật nhóm',
          message: `${nextTitle} (${nextMemberIds.length} thành viên)`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}`);
      }
    },
    [firebaseUser, currentUser, sessionCapabilities.role, staffProfilesRaw, recordAuditLog, pushToast]
  );

  const sendChatMessage = useCallback(
    async (input: SendChatMessageInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(input.conversationId, 'ID hội thoại');
      const conv = chatConversationsRef.current.find((c) => c.id === input.conversationId);
      if (!conv) {
        throw new Error('Không tìm thấy cuộc trò chuyện hoặc bạn không còn trong nhóm.');
      }
      if (
        !canUserSendInConversation({
          conversation: conv,
          actorUserId: currentUser.id,
          actorUid: firebaseUser.uid,
          actorRole: sessionCapabilities.role,
        })
      ) {
        throw new Error('Chỉ Chủ nhóm hoặc Quản trị viên mới được gửi tin nhắn trong kênh thông báo này.');
      }

      const cleanBody = clampString(input.body || '', CHAT_BODY_MAX_LEN);
      const cleanImage = clampString(input.imageDataUrl || '', 230_000);
      if (!isValidChatImageDataUrl(cleanImage)) {
        throw new Error('Ảnh đính kèm không hợp lệ hoặc vượt quá giới hạn dung lượng.');
      }
      if (!cleanBody && !cleanImage) {
        throw new Error('Vui lòng nhập nội dung tin nhắn hoặc chọn ảnh.');
      }

      const actorName = clampString(
        currentUser.internalName || firebaseUser.displayName || 'Thành viên',
        120
      );
      const msgId = `msg_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      const messageType = cleanImage ? 'image' : 'text';
      const preview = cleanBody
        ? cleanBody.slice(0, 140)
        : '[Hình ảnh]';

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'conversations', conv.id, 'messages', msgId), {
          id: msgId,
          conversationId: conv.id,
          senderUserId: currentUser.id,
          senderUid: firebaseUser.uid,
          senderName: actorName,
          senderRole: normalizeUserRole(sessionCapabilities.role),
          messageType,
          body: cleanBody,
          imageDataUrl: cleanImage,
          replyToMessageId: clampString(input.replyToMessageId || '', 128),
          replyToSenderName: clampString(input.replyToSenderName || '', 120),
          replyToPreview: clampString(input.replyToPreview || '', 160),
          isPinned: false,
          pinnedByUserId: '',
          pinnedByName: '',
          pinnedAt: null,
          isDeleted: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'conversations', conv.id), {
          lastMessageId: msgId,
          lastMessageType: messageType,
          lastMessagePreview: preview,
          lastSenderUserId: currentUser.id,
          lastSenderName: actorName,
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        void upsertUserChatState('conversation', conv.id, { markRead: true }).catch(() => {});

        dispatchPushRequestWithRetry('/api/push/chat-dispatch', {
          convId: conv.id,
          msgId,
          senderDeviceId: getOrCreatePushDeviceId(),
          senderName: actorName,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `conversations/${conv.id}/messages/${msgId}`);
      }
    },
    [firebaseUser, currentUser, sessionCapabilities.role, upsertUserChatState, dispatchPushRequestWithRetry]
  );

  const togglePinChatMessage = useCallback(
    async (convId: string, message: ChatMessage) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(convId, 'ID hội thoại');
      assertValidId(message.id, 'ID tin nhắn');
      const conv = chatConversationsRef.current.find((c) => c.id === convId);
      if (!conv) throw new Error('Không tìm thấy hội thoại.');
      if (message.isDeleted) {
        throw new Error('Không thể ghim tin nhắn đã thu hồi.');
      }

      const actorRole = normalizeUserRole(sessionCapabilities.role);
      const canPin =
        conv.channelMode === 'announcement'
          ? canUserSendInConversation({
              conversation: conv,
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              actorRole,
            })
          : actorRole === 'admin' ||
            actorRole === 'owner' ||
            (conv.kind === 'direct' &&
              (conv.memberUids.includes(firebaseUser.uid) ||
                conv.memberIds.includes(currentUser.id))) ||
            (conv.kind === 'group' &&
              (conv.adminUids.includes(firebaseUser.uid) ||
                conv.adminUserIds.includes(currentUser.id)));
      if (!canPin) {
        throw new Error('Chỉ Chủ nhóm hoặc Quản trị viên mới có quyền ghim tin nhắn.');
      }

      const nextPinned = !message.isPinned;
      const actorName = clampString(
        currentUser.internalName || firebaseUser.displayName || 'Thành viên',
        120
      );
      const preview = message.body
        ? message.body.slice(0, 140)
        : '[Hình ảnh]';

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'conversations', convId, 'messages', message.id), {
          isPinned: nextPinned,
          pinnedByUserId: nextPinned ? currentUser.id : '',
          pinnedByName: nextPinned ? actorName : '',
          pinnedAt: nextPinned ? serverTimestamp() : null,
          updatedAt: serverTimestamp(),
        });
        if (nextPinned) {
          batch.update(doc(db, 'conversations', convId), {
            pinnedMessageId: message.id,
            pinnedMessagePreview: preview,
            pinnedSenderName: message.senderName,
            pinnedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (conv.pinnedMessageId === message.id) {
          batch.update(doc(db, 'conversations', convId), {
            pinnedMessageId: '',
            pinnedMessagePreview: '',
            pinnedSenderName: '',
            pinnedAt: null,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();

        void recordAuditLog({
          module: conv.scopeType === 'general' ? 'opening' : 'takeaway',
          actionType: 'chat_message_pin',
          targetType: 'chat_conversation',
          targetId: convId,
          targetLabel: getConversationDisplayTitle(conv, currentUser.id, chatUsers),
          summary: `${actorName} ${nextPinned ? 'đã ghim' : 'đã bỏ ghim'} tin nhắn trong "${getConversationDisplayTitle(conv, currentUser.id, chatUsers)}"`,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/messages/${message.id}`);
      }
    },
    [firebaseUser, currentUser, sessionCapabilities.role, chatUsers, recordAuditLog]
  );

  const recallChatMessage = useCallback(
    async (convId: string, messageId: string) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(convId, 'ID hội thoại');
      assertValidId(messageId, 'ID tin nhắn');
      const conv = chatConversationsRef.current.find((c) => c.id === convId);
      if (!conv) throw new Error('Không tìm thấy hội thoại.');
      const targetMsg = chatMessages.find((m) => m.id === messageId);
      if (targetMsg && targetMsg.senderUid !== firebaseUser.uid) {
        throw new Error('Bạn chỉ có thể thu hồi tin nhắn do chính mình gửi.');
      }
      if (targetMsg?.isDeleted) return;

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'conversations', convId, 'messages', messageId), {
          isDeleted: true,
          body: '',
          imageDataUrl: '',
          isPinned: false,
          pinnedByUserId: '',
          pinnedByName: '',
          pinnedAt: null,
          updatedAt: serverTimestamp(),
        });

        const convPatch: Record<string, unknown> = {};
        if (conv.pinnedMessageId === messageId) {
          convPatch.pinnedMessageId = '';
          convPatch.pinnedMessagePreview = '';
          convPatch.pinnedSenderName = '';
          convPatch.pinnedAt = null;
        }
        if (conv.lastMessageId === messageId) {
          convPatch.lastMessageId = conv.lastMessageId;
          convPatch.lastMessageType = 'text';
          convPatch.lastMessagePreview = 'Tin nhắn đã thu hồi';
          convPatch.lastSenderUserId = conv.lastSenderUserId;
          convPatch.lastSenderName = conv.lastSenderName;
          convPatch.lastMessageAt = conv.lastMessageAt
            ? Timestamp.fromDate(new Date(conv.lastMessageAt))
            : serverTimestamp();
        }
        if (Object.keys(convPatch).length > 0) {
          convPatch.updatedAt = serverTimestamp();
          batch.update(doc(db, 'conversations', convId), convPatch);
        }
        await batch.commit();

        void recordAuditLog({
          module: conv.scopeType === 'general' ? 'opening' : 'takeaway',
          actionType: 'chat_message_delete',
          targetType: 'chat_conversation',
          targetId: convId,
          targetLabel: getConversationDisplayTitle(conv, currentUser.id, chatUsers),
          summary: `${currentUser.internalName} đã thu hồi tin nhắn trong "${getConversationDisplayTitle(conv, currentUser.id, chatUsers)}"`,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/messages/${messageId}`);
      }
    },
    [firebaseUser, currentUser, chatMessages, chatUsers, recordAuditLog]
  );

  const createChatBroadcast = useCallback(
    async (input: CreateChatBroadcastInput): Promise<ChatBroadcast> => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');

      const category: ChatBroadcastCategory = VALID_CHAT_BROADCAST_CATEGORIES.includes(input.category)
        ? input.category
        : 'unit';
      const targetScope: ChatBroadcastScope = VALID_CHAT_BROADCAST_SCOPES.includes(input.targetScope)
        ? input.targetScope
        : 'all';
      const priority: ChatBroadcastPriority = VALID_CHAT_BROADCAST_PRIORITIES.includes(input.priority)
        ? input.priority
        : 'normal';

      const targetKioskId =
        targetScope === 'kiosk' ? clampString(input.targetKioskId || '', 128) : '';
      const matchedKiosk = targetKioskId
        ? takeawayKiosks.find((k) => k.id === targetKioskId) || null
        : null;
      const targetStoreId =
        targetScope === 'store'
          ? clampString(input.targetStoreId || '', 128)
          : targetScope === 'kiosk'
          ? clampString(input.targetStoreId || matchedKiosk?.storeId || '', 128)
          : '';
      const targetDepartment =
        targetScope === 'department' ? clampString(input.targetDepartment || '', 120) : '';

      const allowed = canActorSendChatBroadcast({
        actorRole: sessionCapabilities.role,
        actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
        actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
        actorDepartment: currentUser.department,
        category,
        targetScope,
        targetStoreId,
        targetKioskId,
        targetDepartment,
        kiosks: takeawayKiosks,
      });
      if (!allowed) {
        throw new Error('Bạn không có quyền phát thông báo tới phạm vi này.');
      }

      const title = clampString(input.title, CHAT_BROADCAST_TITLE_MAX_LEN);
      const body = clampString(input.body, CHAT_BROADCAST_BODY_MAX_LEN);
      if (title.length < 1) throw new Error('Vui lòng nhập tiêu đề thông báo.');
      if (body.length < 1) throw new Error('Vui lòng nhập nội dung thông báo.');

      const cleanImage = clampString(input.imageDataUrl || '', 230_000);
      if (!isValidChatImageDataUrl(cleanImage)) {
        throw new Error('Ảnh đính kèm thông báo không hợp lệ hoặc quá lớn.');
      }

      const matchedStore = targetStoreId
        ? stores.find((s) => s.id === targetStoreId) || null
        : null;
      const targetStoreName = matchedStore ? matchedStore.name : '';
      const targetKioskName = matchedKiosk ? matchedKiosk.name : '';

      const actorName = clampString(
        currentUser.internalName || firebaseUser.displayName || 'Quản lý',
        120
      );
      const actorRole = normalizeUserRole(sessionCapabilities.role);
      const broadcastId = `bcast_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      const isPinned = Boolean(input.isPinned);
      const nowIso = new Date().toISOString();

      try {
        await setDoc(doc(db, 'chatBroadcasts', broadcastId), {
          id: broadcastId,
          category,
          targetScope,
          targetStoreId,
          targetStoreName,
          targetKioskId,
          targetKioskName,
          targetDepartment,
          priority,
          title,
          body,
          imageDataUrl: cleanImage,
          isPinned,
          senderUserId: currentUser.id,
          senderUid: firebaseUser.uid,
          senderName: actorName,
          senderRole: actorRole,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const scopeDesc = broadcastScopeLabel({
          category,
          targetScope,
          targetStoreName,
          targetKioskName,
          targetDepartment,
        });

        void recordAuditLog({
          module: targetScope === 'store' || targetScope === 'kiosk' ? 'takeaway' : 'opening',
          actionType: 'chat_broadcast_create',
          targetType: 'chat_broadcast',
          targetId: broadcastId,
          targetLabel: title,
          ...(targetStoreId ? { storeId: targetStoreId } : {}),
          ...(targetKioskId ? { kioskId: targetKioskId } : {}),
          summary: `${actorName} phát thông báo (${scopeDesc}): "${title}"`,
        });

        dispatchPushRequestWithRetry('/api/push/broadcast-dispatch', {
          broadcastId,
          senderDeviceId: getOrCreatePushDeviceId(),
        });

        pushToast({
          title: 'Đã phát thông báo thành công',
          message: `${scopeDesc} · ${title}`,
          tone: 'success',
        });

        return {
          id: broadcastId,
          category,
          targetScope,
          targetStoreId,
          targetStoreName,
          targetKioskId,
          targetKioskName,
          targetDepartment,
          priority,
          title,
          body,
          imageDataUrl: cleanImage,
          isPinned,
          senderUserId: currentUser.id,
          senderUid: firebaseUser.uid,
          senderName: actorName,
          senderRole: actorRole,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `chatBroadcasts/${broadcastId}`);
        throw err;
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      takeawayKiosks,
      stores,
      recordAuditLog,
      dispatchPushRequestWithRetry,
      pushToast,
    ]
  );

  const togglePinChatBroadcast = useCallback(
    async (broadcastId: string, isPinned: boolean) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(broadcastId, 'ID thông báo');
      const target = chatBroadcastsRef.current.find((b) => b.id === broadcastId);
      if (!target) throw new Error('Không tìm thấy thông báo.');

      const actorRole = normalizeUserRole(sessionCapabilities.role);
      const canPin =
        actorRole === 'admin' ||
        actorRole === 'owner' ||
        target.senderUid === firebaseUser.uid ||
        canActorSendChatBroadcast({
          actorRole,
          actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
          actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
          actorDepartment: currentUser.department,
          category: target.category,
          targetScope: target.targetScope,
          targetStoreId: target.targetStoreId,
          targetKioskId: target.targetKioskId,
          targetDepartment: target.targetDepartment,
          kiosks: takeawayKiosks,
        });
      if (!canPin) {
        throw new Error('Bạn không có quyền ghim hoặc bỏ ghim thông báo này.');
      }

      try {
        await updateDoc(doc(db, 'chatBroadcasts', broadcastId), {
          isPinned,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `chatBroadcasts/${broadcastId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      takeawayKiosks,
    ]
  );

  const markConversationRead = useCallback(
    async (convId: string) => {
      assertValidId(convId, 'ID hội thoại');
      const conv = chatConversationsRef.current.find((c) => c.id === convId);
      const st = userChatStatesRef.current.find(
        (s) => s.targetType === 'conversation' && s.targetId === convId
      );
      if (conv?.lastMessageAt && st?.lastReadAt && st.lastReadAt >= conv.lastMessageAt) {
        return;
      }
      try {
        await upsertUserChatState('conversation', convId, { markRead: true });
      } catch {
        // Non-blocking read cursor update
      }
    },
    [upsertUserChatState]
  );

  const toggleMuteConversation = useCallback(
    async (convId: string): Promise<boolean> => {
      if (!firebaseUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(convId, 'ID hội thoại');
      const currentState = userChatStatesRef.current.find(
        (s) => s.targetType === 'conversation' && s.targetId === convId
      );
      const nextMuted = !currentState?.isMuted;
      try {
        await upsertUserChatState('conversation', convId, { isMuted: nextMuted });
        void apiFetch('/api/push/chat-mute', {
          method: 'POST',
          body: JSON.stringify({
            targetType: 'conversation',
            targetId: convId,
            isMuted: nextMuted,
          }),
        }).catch(() => {});
        pushToast({
          title: nextMuted ? 'Đã tắt tiếng hội thoại' : 'Đã bật lại thông báo hội thoại',
          message: nextMuted
            ? 'Hội thoại này vẫn cập nhật tin nhắn mới nhưng không phát chuông hoặc cộng huy hiệu.'
            : 'Bạn sẽ nhận lại chuông báo và thông báo đẩy cho hội thoại này.',
          tone: 'info',
        });
        return nextMuted;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `userChatStates/${convId}`);
        return Boolean(currentState?.isMuted);
      }
    },
    [firebaseUser, upsertUserChatState, apiFetch, pushToast]
  );

  const markBroadcastsRead = useCallback(async () => {
    try {
      await upsertUserChatState('broadcast_inbox', 'global', { markRead: true });
    } catch {
      // Non-blocking read cursor update
    }
  }, [upsertUserChatState]);

  const acknowledgeBroadcast = useCallback(
    async (broadcastId: string) => {
      assertValidId(broadcastId, 'ID thông báo');
      try {
        await upsertUserChatState('broadcast_inbox', 'global', {
          addAcknowledgeId: broadcastId,
          markRead: true,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'userChatStates/broadcast_inbox');
      }
    },
    [upsertUserChatState]
  );

  const toggleMuteBroadcastInbox = useCallback(async (): Promise<boolean> => {
    if (!firebaseUser) throw new Error('Bạn chưa đăng nhập.');
    const currentState = userChatStatesRef.current.find(
      (s) => s.targetType === 'broadcast_inbox' && s.targetId === 'global'
    );
    const nextMuted = !currentState?.isMuted;
    try {
      await upsertUserChatState('broadcast_inbox', 'global', { isMuted: nextMuted });
      void apiFetch('/api/push/chat-mute', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'broadcast_inbox',
          targetId: 'global',
          isMuted: nextMuted,
        }),
      }).catch(() => {});
      pushToast({
        title: nextMuted
          ? 'Đã tắt tiếng thông báo Hệ thống & Chi nhánh'
          : 'Đã bật lại thông báo Hệ thống & Chi nhánh',
        message: nextMuted
          ? 'Bạn vẫn xem được các thông báo mới khi mở mục Tin nhắn hệ thống.'
          : 'Bạn sẽ nhận lại chuông và thông báo đẩy từ hệ thống & chi nhánh.',
        tone: 'info',
      });
      return nextMuted;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'userChatStates/broadcast_inbox');
      return Boolean(currentState?.isMuted);
    }
  }, [firebaseUser, upsertUserChatState, apiFetch, pushToast]);

  const exportBackupJson = useCallback((): BackupPayload => {
    return {
      version: 3,
      exportedAt: new Date().toISOString(),
      users: adminUsers.length > 0 ? adminUsers : publicUsers,
      openings,
      assignments,
      notifications,
      dayOffs,
      stores,
      shiftCatalogs,
      jobTitles,
      leaveTypes,
      takeawayKiosks,
      kioskShifts,
      kioskAttendances,
      openingAttendances,
      kioskFeedbacks,
      staffCodeConfig,
      attendanceAdjustmentRequests,
      salaryAdvanceRequests,
      payrollStandardDays,
      staffPayrollRates,
      payrollAdjustmentEntries: payrollEntries,
      kioskShiftSwaps,
      kioskChecklistTemplates,
      kioskChecklistSubmissions,
      payrollPeriods,
      officialPayslips,
    };
  }, [
    adminUsers,
    publicUsers,
    openings,
    assignments,
    notifications,
    dayOffs,
    stores,
    shiftCatalogs,
    jobTitles,
    leaveTypes,
    takeawayKiosks,
    kioskShifts,
    kioskAttendances,
    openingAttendances,
    kioskFeedbacks,
    staffCodeConfig,
    attendanceAdjustmentRequests,
    salaryAdvanceRequests,
    payrollStandardDays,
    staffPayrollRates,
    payrollEntries,
    kioskShiftSwaps,
    kioskChecklistTemplates,
    kioskChecklistSubmissions,
    payrollPeriods,
    officialPayslips,
  ]);

  const importBackupJson = useCallback(
    async (payload: BackupPayload) => {
      if (!firebaseUser) throw new Error('Bạn chưa đăng nhập.');
      if (!payload || !Array.isArray(payload.users) || !Array.isArray(payload.openings) || !Array.isArray(payload.assignments)) {
        throw new Error('Tệp sao lưu JSON không đúng cấu trúc.');
      }

      const existingStaffMap = new Map(staffProfilesRaw.map((u) => [u.id, u]));
      const teamUids = activeTeamUids;
      const resolvedUidMap = new Map<string, string>(
        staffProfilesRaw.map((u) => [u.id, u.linkedUid || ''])
      );
      const mergedProfilesForDayOff = new Map<
        string,
        { id: string; role: UserRole; isActive: boolean; linkedUid: string }
      >(
        staffProfilesRaw.map((u) => [
          u.id,
          { id: u.id, role: u.role, isActive: u.isActive, linkedUid: u.linkedUid || '' },
        ])
      );

      try {
        // 0. Upsert stores & catalogs if included in backup
        if (sessionCapabilities.canManageCatalogs && Array.isArray(payload.stores) && payload.stores.length > 0) {
          const existingStoreSet = new Set(stores.map((s) => s.id));
          const storeOps: Array<(batch: WriteBatch) => void> = payload.stores.map((st) => {
            const storeId = sanitizeId(st.id, 'str');
            const unitType = normalizeUnitType(st.unitType);
            const lat = unitType === 'department' ? null : clampCoord(st.lat, -90, 90);
            const lng = unitType === 'department' ? null : clampCoord(st.lng, -180, 180);
            const mapsUrl = unitType === 'department' ? '' : sanitizeSafeHttpUrl(st.mapsUrl, 1000);
            return (batch) => {
              if (existingStoreSet.has(storeId)) {
                batch.update(doc(db, 'stores', storeId), {
                  code: clampString(st.code, 40).toUpperCase(),
                  name: clampString(st.name || 'Cửa hàng', 120),
                  unitType,
                  address: clampString(st.address, 400),
                  lat,
                  lng,
                  mapsUrl,
                  notes: clampString(st.notes, 1000),
                  isActive: st.isActive !== false,
                  teamUids,
                  updatedAt: serverTimestamp(),
                });
              } else {
                batch.set(doc(db, 'stores', storeId), {
                  id: storeId,
                  code: clampString(st.code, 40).toUpperCase(),
                  name: clampString(st.name || 'Cửa hàng', 120),
                  unitType,
                  address: clampString(st.address, 400),
                  lat,
                  lng,
                  mapsUrl,
                  notes: clampString(st.notes, 1000),
                  isActive: st.isActive !== false,
                  createdBy: clampString(st.createdBy || currentUser?.id || 'usr_admin_1', 128),
                  createdByUid: firebaseUser.uid,
                  teamUids,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            };
          });
          await commitInChunks(storeOps);
        }

        if (sessionCapabilities.canManageCatalogs && Array.isArray(payload.shiftCatalogs) && payload.shiftCatalogs.length > 0) {
          const existingShiftSet = new Set(shiftCatalogs.map((s) => s.id));
          const shiftOps: Array<(batch: WriteBatch) => void> = payload.shiftCatalogs.map((sc) => {
            const scId = sanitizeId(sc.id, 'shc');
            const startTime = validateTimeHHmm(sc.startTime || '08:00');
            const endTime = validateTimeHHmm(sc.endTime || '12:00');
            return (batch) => {
              if (existingShiftSet.has(scId)) {
                batch.update(doc(db, 'shiftCatalogs', scId), {
                  code: clampString(sc.code, 40).toUpperCase(),
                  name: clampString(sc.name || 'Ca làm việc', 80),
                  startTime,
                  endTime,
                  earlyCheckInMinutes: Math.max(0, Math.min(180, Math.round(Number(sc.earlyCheckInMinutes) || 0))),
                  lateGraceMinutes: Math.max(0, Math.min(180, Math.round(Number(sc.lateGraceMinutes) || 0))),
                  notes: clampString(sc.notes, 500),
                  isActive: sc.isActive !== false,
                  updatedAt: serverTimestamp(),
                });
              } else {
                batch.set(doc(db, 'shiftCatalogs', scId), {
                  id: scId,
                  code: clampString(sc.code, 40).toUpperCase(),
                  name: clampString(sc.name || 'Ca làm việc', 80),
                  startTime,
                  endTime,
                  earlyCheckInMinutes: Math.max(0, Math.min(180, Math.round(Number(sc.earlyCheckInMinutes) || 0))),
                  lateGraceMinutes: Math.max(0, Math.min(180, Math.round(Number(sc.lateGraceMinutes) || 0))),
                  notes: clampString(sc.notes, 500),
                  isActive: sc.isActive !== false,
                  createdBy: clampString(sc.createdBy || currentUser?.id || 'usr_admin_1', 128),
                  createdByUid: firebaseUser.uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            };
          });
          await commitInChunks(shiftOps);
        }

        if (sessionCapabilities.canManageCatalogs && Array.isArray(payload.jobTitles) && payload.jobTitles.length > 0) {
          const existingJobSet = new Set(jobTitles.map((j) => j.id));
          const jobOps: Array<(batch: WriteBatch) => void> = payload.jobTitles.map((jt) => {
            const jtId = sanitizeId(jt.id, 'job');
            return (batch) => {
              if (existingJobSet.has(jtId)) {
                batch.update(doc(db, 'jobTitles', jtId), {
                  code: clampString(jt.code, 40).toUpperCase(),
                  name: clampString(jt.name || 'Chức danh', 120),
                  notes: clampString(jt.notes, 500),
                  isActive: jt.isActive !== false,
                  updatedAt: serverTimestamp(),
                });
              } else {
                batch.set(doc(db, 'jobTitles', jtId), {
                  id: jtId,
                  code: clampString(jt.code, 40).toUpperCase(),
                  name: clampString(jt.name || 'Chức danh', 120),
                  notes: clampString(jt.notes, 500),
                  isActive: jt.isActive !== false,
                  createdBy: clampString(jt.createdBy || currentUser?.id || 'usr_admin_1', 128),
                  createdByUid: firebaseUser.uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            };
          });
          await commitInChunks(jobOps);
        }

        if (sessionCapabilities.canManageCatalogs && Array.isArray(payload.leaveTypes) && payload.leaveTypes.length > 0) {
          const existingLeaveSet = new Set(leaveTypes.map((lt) => lt.id));
          const leaveOps: Array<(batch: WriteBatch) => void> = payload.leaveTypes.map((lt) => {
            const ltId = sanitizeId(lt.id, 'lvt');
            return (batch) => {
              if (existingLeaveSet.has(ltId)) {
                batch.update(doc(db, 'leaveTypes', ltId), {
                  code: clampString(lt.code, 40).toUpperCase(),
                  name: clampString(lt.name || 'Loại ngày nghỉ', 120),
                  isPaid: Boolean(lt.isPaid),
                  notes: clampString(lt.notes, 500),
                  isActive: lt.isActive !== false,
                  updatedAt: serverTimestamp(),
                });
              } else {
                batch.set(doc(db, 'leaveTypes', ltId), {
                  id: ltId,
                  code: clampString(lt.code, 40).toUpperCase(),
                  name: clampString(lt.name || 'Loại ngày nghỉ', 120),
                  isPaid: Boolean(lt.isPaid),
                  notes: clampString(lt.notes, 500),
                  isActive: lt.isActive !== false,
                  createdBy: clampString(lt.createdBy || currentUser?.id || 'usr_admin_1', 128),
                  createdByUid: firebaseUser.uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            };
          });
          await commitInChunks(leaveOps);
        }

        // 1. Upsert users -> staffProfiles + staffPrivate + members/admins access sync
        const userOps: Array<(batch: WriteBatch) => void> = [];
        for (const u of payload.users) {
          const staffId = sanitizeId(u.id, 'usr');
          const prev = existingStaffMap.get(staffId);
          const prevPriv = staffPrivateMap[staffId];
          const linkedUid = prev?.linkedUid || u.linkedUid || '';
          const role: UserRole = normalizeUserRole(u.role as LegacyUserRole);
          const canScheduleOpenings = resolveCanScheduleOpenings(role, u.canScheduleOpenings);
          const canGoOpening = resolveCanGoOpening(u.canGoOpening);
          const allowedWorkspaces =
            u.allowedWorkspaces !== undefined
              ? resolveAllowedWorkspaces(u.allowedWorkspaces)
              : resolveAllowedWorkspaces(prev?.allowedWorkspaces);
          const defaultWorkspace = resolveDefaultWorkspace(
            u.defaultWorkspace !== undefined ? u.defaultWorkspace : prev?.defaultWorkspace,
            allowedWorkspaces
          );
          const assignedStoreIds = canSelectMultipleStoresRole(role)
            ? resolveEffectiveUserStoreIds({
                assignedStoreIds: u.assignedStoreIds,
                storeId: u.storeId,
              })
            : [];
          const primaryStoreId = canSelectMultipleStoresRole(role)
            ? assignedStoreIds[0] || clampString(u.storeId || '', 128)
            : '';
          const assignedKioskIds =
            role === 'chain_manager' || role === 'store_manager'
              ? sanitizeKioskIds(u.assignedKioskIds)
              : [];
          const isActive = Boolean(u.isActive);

          resolvedUidMap.set(staffId, linkedUid);
          mergedProfilesForDayOff.set(staffId, { id: staffId, role, isActive, linkedUid });

          const canViewCatalogs = resolveCanViewCatalogs(role, u.canViewCatalogs);
          const jobTitleId = clampString(u.jobTitleId || '', 128);
          const jobTitleName = clampString(u.jobTitleName || '', 120);
          const importedStaffCode = u.staffCode ? clampString(u.staffCode, 32).toUpperCase() : '';
          userOps.push((batch) => {
            if (prev) {
              batch.update(doc(db, 'staffProfiles', staffId), {
                ...(importedStaffCode ? { staffCode: importedStaffCode } : {}),
                internalName: clampString(u.internalName || 'Nhân sự', 120),
                username: validateUsername(u.username || staffId.toLowerCase()),
                role,
                canScheduleOpenings,
                canGoOpening,
                canViewCatalogs,
                allowedWorkspaces,
                defaultWorkspace,
                assignedStoreIds,
                assignedKioskIds,
                storeId: primaryStoreId,
                department: clampString(u.department, 120),
                ...(u.jobTitleId !== undefined ? { jobTitleId, jobTitleName } : {}),
                isActive,
                linkedUid,
                teamUids,
                updatedAt: serverTimestamp(),
              });
            } else {
              batch.set(doc(db, 'staffProfiles', staffId), {
                id: staffId,
                ...(importedStaffCode ? { staffCode: importedStaffCode } : {}),
                internalName: clampString(u.internalName || 'Nhân sự', 120),
                username: validateUsername(u.username || staffId.toLowerCase()),
                role,
                canScheduleOpenings,
                canGoOpening,
                canViewCatalogs,
                allowedWorkspaces,
                defaultWorkspace,
                assignedStoreIds,
                assignedKioskIds,
                storeId: primaryStoreId,
                department: clampString(u.department, 120),
                ...(jobTitleId ? { jobTitleId } : {}),
                ...(jobTitleName ? { jobTitleName } : {}),
                isActive,
                linkedUid,
                createdByUid: clampString(u.createdByUid || firebaseUser.uid, 128),
                teamUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          });

          userOps.push((batch) =>
            batch.set(
              doc(db, 'staffPrivate', staffId),
              {
                staffId,
                phone: clampString(u.phone, 40),
                email: clampString(u.linkedEmail || prevPriv?.email || '', 200).toLowerCase(),
                linkedUid,
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            )
          );

          if (linkedUid) {
            const accessPlan = resolveUserAccessSyncPlan({
              linkedUid,
              actorUid: firebaseUser.uid,
              previousRole: prev?.role || role,
              nextRole: role,
              previousIsActive: prev ? prev.isActive : isActive,
              nextIsActive: isActive,
              previousCanScheduleOpenings: prev?.canScheduleOpenings ?? canScheduleOpenings,
              nextCanScheduleOpenings: canScheduleOpenings,
              previousAssignedStoreIds: prev?.assignedStoreIds ?? assignedStoreIds,
              nextAssignedStoreIds: assignedStoreIds,
              previousAssignedKioskIds: prev?.assignedKioskIds ?? assignedKioskIds,
              nextAssignedKioskIds: assignedKioskIds,
              previousAllowedWorkspaces: prev?.allowedWorkspaces,
              nextAllowedWorkspaces: allowedWorkspaces,
              previousDefaultWorkspace: prev?.defaultWorkspace,
              nextDefaultWorkspace: defaultWorkspace,
            });

            const memberSnap = await getDoc(doc(db, 'members', linkedUid)).catch(() => null);
            const adminSnap =
              accessPlan.adminGrantAction !== 'none' || !prev
                ? await getDoc(doc(db, 'admins', linkedUid)).catch(() => null)
                : null;

            if (accessPlan.syncMemberDoc || !memberSnap?.exists()) {
              userOps.push((batch) => {
                if (memberSnap?.exists()) {
                  batch.update(doc(db, 'members', linkedUid), {
                    staffId,
                    role,
                    canScheduleOpenings,
                    canViewCatalogs,
                    allowedWorkspaces,
                    defaultWorkspace,
                    assignedStoreIds,
                    assignedKioskIds,
                    isActive,
                    updatedAt: serverTimestamp(),
                  });
                } else {
                  batch.set(doc(db, 'members', linkedUid), {
                    uid: linkedUid,
                    staffId,
                    role,
                    canScheduleOpenings,
                    canViewCatalogs,
                    allowedWorkspaces,
                    defaultWorkspace,
                    assignedStoreIds,
                    assignedKioskIds,
                    isActive,
                    inviteId: '',
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                }
              });
            }

            if (role === 'admin' && !adminSnap?.exists()) {
              userOps.push((batch) =>
                batch.set(doc(db, 'admins', linkedUid), {
                  uid: linkedUid,
                  createdBy: firebaseUser.uid,
                  createdAt: serverTimestamp(),
                })
              );
            } else if (
              accessPlan.adminGrantAction === 'delete' &&
              linkedUid !== firebaseUser.uid &&
              adminSnap?.exists()
            ) {
              userOps.push((batch) => batch.delete(doc(db, 'admins', linkedUid)));
            }
          }
        }
        await commitInChunks(userOps);

        // 2. Upsert openings
        const existingOpSet = new Set(openings.map((o) => o.id));
        const openingOps: Array<(batch: WriteBatch) => void> = payload.openings.map((op) => {
          const openingId = sanitizeId(op.id, 'op');
          const startDate = validateDateYMD(op.startDate);
          const endDate = op.endDate >= startDate ? validateDateYMD(op.endDate) : startDate;
          const picUserId = clampString(op.picUserId || '', 128);
          const picName = picUserId ? clampString(op.picName || '', 120) : '';
          return (batch) => {
            if (existingOpSet.has(openingId)) {
              batch.update(doc(db, 'openings', openingId), {
                customerName: clampString(op.customerName, 160),
                locationName: clampString(op.locationName || op.customerName, 160),
                address: clampString(op.address, 400),
                lat: clampCoord(op.lat, -90, 90),
                lng: clampCoord(op.lng, -180, 180),
                mapsUrl: sanitizeSafeHttpUrl(op.mapsUrl, 1000),
                startDate,
                endDate,
                notes: clampString(op.notes, 2000),
                picUserId,
                picName,
                teamUids,
                updatedAt: serverTimestamp(),
              });
            } else {
              batch.set(doc(db, 'openings', openingId), {
                id: openingId,
                customerName: clampString(op.customerName, 160),
                locationName: clampString(op.locationName || op.customerName, 160),
                address: clampString(op.address, 400),
                lat: clampCoord(op.lat, -90, 90),
                lng: clampCoord(op.lng, -180, 180),
                mapsUrl: sanitizeSafeHttpUrl(op.mapsUrl, 1000),
                startDate,
                endDate,
                notes: clampString(op.notes, 2000),
                picUserId,
                picName,
                status: VALID_OPENING_STATUSES.includes(op.status) ? op.status : 'active',
                createdBy: clampString(op.createdBy || currentUser?.id || 'usr_admin_1', 128),
                createdByUid: firebaseUser.uid,
                teamUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          };
        });
        await commitInChunks(openingOps);

        // 3. Upsert assignments
        const existingAsgSet = new Set(assignments.map((a) => a.id));
        const asgOps: Array<(batch: WriteBatch) => void> = payload.assignments.map((a) => {
          const asgId = sanitizeId(a.id, 'asg');
          const openingId = sanitizeId(a.openingId, 'op');
          const userId = sanitizeId(a.userId, 'usr');
          const assigneeUid = resolvedUidMap.get(userId) || '';
          return (batch) => {
            if (existingAsgSet.has(asgId)) {
              batch.update(doc(db, 'assignments', asgId), {
                workDate: validateDateYMD(a.workDate),
                session: VALID_SESSIONS.includes(a.session) ? a.session : 'full_day',
                confirmationStatus: VALID_CONFIRMATIONS.includes(a.confirmationStatus)
                  ? a.confirmationStatus
                  : 'pending',
                busyNote: clampString(a.busyNote, 500),
                assigneeUid,
                teamUids,
                updatedAt: serverTimestamp(),
              });
            } else {
              batch.set(doc(db, 'assignments', asgId), {
                id: asgId,
                openingId,
                userId,
                assigneeUid,
                workDate: validateDateYMD(a.workDate),
                session: VALID_SESSIONS.includes(a.session) ? a.session : 'full_day',
                confirmationStatus: VALID_CONFIRMATIONS.includes(a.confirmationStatus)
                  ? a.confirmationStatus
                  : 'pending',
                busyNote: clampString(a.busyNote, 500),
                teamUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          };
        });
        await commitInChunks(asgOps);

        // 4. Upsert dayOffs if included in backup
        if (Array.isArray(payload.dayOffs) && payload.dayOffs.length > 0) {
          const existingOffSet = new Set(dayOffs.map((d) => d.id));
          const mergedProfilesList = Array.from(mergedProfilesForDayOff.values());
          const dayOffOps: Array<(batch: WriteBatch) => void> = payload.dayOffs.map((off) => {
            const offId = sanitizeId(off.id, 'off');
            const userId = sanitizeId(off.userId, 'usr');
            const workDate = validateDateYMD(off.workDate);
            const session: WorkSession = VALID_SESSIONS.includes(off.session) ? off.session : 'full_day';
            const leaveTypeId = clampString(off.leaveTypeId || '', 128);
            const leaveTypeName = clampString(off.leaveTypeName || '', 120);
            const reason = clampString(off.reason, 300);
            const offTeamUids = resolveDayOffTeamUids({
              staffProfiles: mergedProfilesList,
              targetUserId: userId,
              actorUid: firebaseUser.uid,
            });
            return (batch) => {
              if (existingOffSet.has(offId)) {
                batch.update(doc(db, 'staffDayOffs', offId), {
                  workDate,
                  session,
                  ...(off.leaveTypeId !== undefined ? { leaveTypeId, leaveTypeName } : {}),
                  reason,
                  teamUids: offTeamUids,
                  updatedAt: serverTimestamp(),
                });
              } else {
                batch.set(doc(db, 'staffDayOffs', offId), {
                  id: offId,
                  userId,
                  workDate,
                  session,
                  ...(leaveTypeId ? { leaveTypeId } : {}),
                  ...(leaveTypeName ? { leaveTypeName } : {}),
                  reason,
                  createdByUserId: clampString(off.createdByUserId || currentUser?.id || 'usr_admin_1', 128),
                  createdByUid: firebaseUser.uid,
                  teamUids: offTeamUids,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            };
          });
          await commitInChunks(dayOffOps);
        }

        // 5. Upsert takeawayKiosks if included in backup
        if (Array.isArray(payload.takeawayKiosks) && payload.takeawayKiosks.length > 0) {
          const existingKioskSet = new Set(takeawayKiosks.map((k) => k.id));
          const kioskOps: Array<(batch: WriteBatch) => void> = payload.takeawayKiosks.map((k) => {
            const kioskId = sanitizeId(k.id, 'ksk');
            const storeId = clampString(k.storeId || '', 128);
            const managerUids = resolveKioskScopedManagerUids(kioskId, storeId);
            const viewerUids = resolveKioskScopedViewerUids(kioskId, storeId);
            const templates = sanitizeShiftTemplates(k.shiftTemplates);
            return (batch) => {
              if (existingKioskSet.has(kioskId)) {
                batch.update(doc(db, 'takeawayKiosks', kioskId), {
                  storeId,
                  code: clampString(k.code, 40),
                  name: clampString(k.name, 160),
                  address: clampString(k.address, 400),
                  lat: clampCoord(k.lat, -90, 90),
                  lng: clampCoord(k.lng, -180, 180),
                  mapsUrl: sanitizeSafeHttpUrl(k.mapsUrl, 1000),
                  radiusMeters: clampRadiusMeters(k.radiusMeters),
                  checkInNotice: clampString(k.checkInNotice, 1500),
                  shiftTemplates: templates,
                  isActive: k.isActive !== false,
                  managerUids,
                  viewerUids,
                  updatedAt: serverTimestamp(),
                });
              } else {
                batch.set(doc(db, 'takeawayKiosks', kioskId), {
                  id: kioskId,
                  storeId,
                  code: clampString(k.code || kioskId, 40),
                  name: clampString(k.name || 'Quầy Takeaway', 160),
                  address: clampString(k.address || 'Đang cập nhật', 400),
                  lat: clampCoord(k.lat, -90, 90),
                  lng: clampCoord(k.lng, -180, 180),
                  mapsUrl: sanitizeSafeHttpUrl(k.mapsUrl, 1000),
                  radiusMeters: clampRadiusMeters(k.radiusMeters),
                  checkInNotice: clampString(k.checkInNotice, 1500),
                  shiftTemplates: templates,
                  isActive: k.isActive !== false,
                  createdBy: clampString(k.createdBy || currentUser?.id || 'usr_admin_1', 128),
                  createdByUid: firebaseUser.uid,
                  managerUids,
                  viewerUids,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            };
          });
          await commitInChunks(kioskOps);
        }

        void recordAuditLog({
          module: 'config',
          actionType: 'system_import',
          targetType: 'system',
          targetId: 'backup_json',
          targetLabel: 'Phục hồi JSON',
          summary: `Nhập bản sao lưu JSON gồm ${payload.users.length} nhân sự và ${payload.openings.length} sự kiện`,
        });

        pushToast({
          title: 'Đã nhập bản sao lưu thành công',
          message: `Đã đồng bộ ${payload.users.length} nhân sự và ${payload.openings.length} sự kiện lên đám mây.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'backup/import');
      }
    },
    [
      firebaseUser,
      sessionCapabilities.canManageCatalogs,
      staffProfilesRaw,
      staffPrivateMap,
      stores,
      shiftCatalogs,
      jobTitles,
      leaveTypes,
      openings,
      assignments,
      dayOffs,
      takeawayKiosks,
      activeTeamUids,
      currentUser?.id,
      resolveKioskScopedManagerUids,
      resolveKioskScopedViewerUids,
      recordAuditLog,
      pushToast,
    ]
  );

  const syncTeamAccessWithAudit = useCallback(
    async (extraUid?: string) => {
      await syncTeamUidsEverywhere(extraUid);
      void recordAuditLog({
        module: 'config',
        actionType: 'system_sync',
        targetType: 'system',
        targetId: 'team_access',
        targetLabel: 'Đồng bộ quyền & bản đồ',
        summary: 'Đồng bộ thủ công quyền truy cập dữ liệu và bản đồ điểm bán cho toàn đội ngũ',
      });
    },
    [syncTeamUidsEverywhere, recordAuditLog]
  );

  return {
    firebaseUser,
    authGateState,
    sessionCapabilities,
    realSessionCapabilities,
    isRoleSimulationActive,
    roleSimulation,
    setRoleSimulation,
    resetRoleSimulation,
    activeTeamUids,
    setAdminDirectoryActive,
    setActiveSyncScopes,
    adminUsers,
    joinRequestStatus,
    joinRequests,
    auditLogs,
    auditTimeframe,
    setAuditTimeframe,
    auditHasMore: serverAuditHasMore || firestoreAuditHasMore,
    auditLoadingMore,
    fetchScopedAuditLogs,
    loadMoreOlderAuditLogs,
    notificationsHasMore,
    notificationsLoadingMore,
    loadMoreNotifications,
    chatMessagesHasMore,
    chatMessagesLoadingMore,
    loadOlderChatMessages,
    currentUser,
    snapshot,
    stores,
    shiftCatalogs,
    jobTitles,
    leaveTypes,
    takeawayKiosks,
    unifiedWorkLocations,
    kioskShifts,
    kioskAttendances,
    openingAttendances,
    kioskFeedbacks,
    staffCodeConfig,
    attendanceAdjustmentRequests,
    overtimeRequests,
    shiftAvailabilities,
    salaryAdvanceRequests,
    payrollStandardDays,
    staffPayrollRates,
    payrollEntries,
    kioskShiftSwaps,
    kioskChecklistTemplates,
    kioskChecklistSubmissions,
    payrollPeriods,
    officialPayslips,
    chatUsers,
    chatConversations,
    chatMessages,
    chatBroadcasts,
    userChatStates,
    activeChatConversationId,
    setActiveChatConversationId,
    isBooting,
    wsConnected,
    toasts,
    dismissToast,
    pushToast,
    popupQueue,
    enqueuePopup,
    enqueueTestPopup,
    dismissTopPopup,
    clearPopupQueue,
    apiFetch,
    loginWithGoogle,
    submitJoinRequest,
    logout,
    fetchSnapshot,
    updateSelfDefaultWorkspace,
    updateSelfProfile,
    createOpening,
    updateOpening,
    updateOpeningPic,
    cancelOpening,
    restoreOpening,
    deleteOpening,
    respondAssignment,
    requestConfirmationReminder,
    sendUpcoming24hReminders,
    markAllNotificationsRead,
    markNotificationRead,
    saveDayOffs,
    updateDayOff,
    deleteDayOff,
    createUser,
    updateUser,
    updateStaffCodeConfig,
    backfillMissingStaffCodes,
    linkGoogleAccountToStaff,
    approveAndCreateUserFromRequest,
    dismissJoinRequest,
    syncTeamUidsEverywhere: syncTeamAccessWithAudit,
    deleteUser,
    createStore,
    updateStore,
    toggleStoreActive,
    deleteStore,
    createShiftCatalog,
    updateShiftCatalog,
    toggleShiftCatalogActive,
    deleteShiftCatalog,
    createJobTitle,
    updateJobTitle,
    toggleJobTitleActive,
    deleteJobTitle,
    createLeaveType,
    updateLeaveType,
    toggleLeaveTypeActive,
    deleteLeaveType,
    createKiosk,
    updateKiosk,
    toggleKioskActive,
    rotateLocationQrConfig,
    saveShiftAvailability,
    createKioskShifts,
    cloneWeeklyKioskShifts,
    deleteKioskShift,
    checkInKioskShift,
    checkOutKioskShift,
    checkInOpeningAssignment,
    checkOutOpeningAssignment,
    createManualKioskAttendance,
    updateManualKioskAttendance,
    deleteManualKioskAttendance,
    submitAttendanceAdjustment,
    reviewAttendanceAdjustment,
    cancelAttendanceAdjustment,
    submitOvertimeRequest,
    reviewOvertimeRequest,
    cancelOvertimeRequest,
    submitSalaryAdvance,
    reviewSalaryAdvance,
    markSalaryAdvanceDisbursed,
    cancelSalaryAdvance,
    savePayrollStandardDays,
    saveStaffPayrollRate,
    savePayrollEntry,
    deletePayrollEntry,
    createKioskFeedback,
    updateKioskFeedbackStatus,
    createKioskShiftSwap,
    respondKioskShiftSwap,
    cancelKioskShiftSwap,
    reviewKioskShiftSwap,
    saveKioskChecklistTemplate,
    closePayrollPeriod,
    reopenPayrollPeriod,
    acknowledgeOfficialPayslip,
    resolveOfficialPayslipDispute,
    openOrCreateDirectConversation,
    createGroupConversation,
    updateGroupConversation,
    sendChatMessage,
    togglePinChatMessage,
    recallChatMessage,
    createChatBroadcast,
    togglePinChatBroadcast,
    markConversationRead,
    toggleMuteConversation,
    markBroadcastsRead,
    acknowledgeBroadcast,
    toggleMuteBroadcastInbox,
    exportBackupJson,
    importBackupJson,
    isFullHistoryLoaded,
    historyCutoffYMD,
    loadFullHistory,
    ensureHistoryForDate,
  };
}

export type RealtimeSyncReturn = ReturnType<typeof useRealtimeSync>;

