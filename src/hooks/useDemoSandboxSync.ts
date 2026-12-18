import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AdminRoleSimulationConfig,
  AppModuleId,
  AppNotification,
  AppStateSnapshot,
  Assignment,
  AttendanceAdjustmentPayloadInput,
  AttendanceAdjustmentRequest,
  AuditLogActionType,
  AuditLogEntry,
  AuditLogModule,
  AuditLogTargetType,
  AuditLogTimeframePreset,
  BackupPayload,
  ChatBroadcast,
  ChatConversation,
  ChatMessage,
  ConfirmationStatus,
  CreateChatBroadcastInput,
  CreateGroupConversationInput,
  DemoSessionInfo,
  JobTitleItem,
  JobTitlePayloadInput,
  KioskAttendance,
  KioskAttendanceManualCreateInput,
  KioskAttendanceManualDeleteInput,
  KioskAttendanceManualUpdateInput,
  KioskChecklistItemOutcomeStatus,
  KioskChecklistSubmission,
  KioskChecklistSubmitInputEntry,
  KioskChecklistTemplate,
  KioskChecklistTemplateInput,
  KioskFeedback,
  KioskFeedbackPayloadInput,
  KioskFeedbackStatus,
  KioskShift,
  KioskShiftPayloadInput,
  KioskShiftSwapPayloadInput,
  KioskShiftSwapRequest,
  LeaveTypeItem,
  LeaveTypePayloadInput,
  NotificationType,
  OfficialPayslip,
  OpeningAttendance,
  OpeningEvent,
  OpeningPayloadInput,
  OvertimeMultiplier,
  OvertimeRequest,
  OvertimeRequestPayloadInput,
  PayrollAdjustmentEntry,
  PayrollAdjustmentEntryInput,
  PayrollPeriod,
  PayrollShiftRateSlot,
  PayrollStandardDaysConfig,
  RespondAssignmentOptions,
  SalaryAdvancePayloadInput,
  SalaryAdvanceRequest,
  SendChatMessageInput,
  SendUpcoming24hRemindersResult,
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
  UserChatState,
  UserProfile,
  UserRole,
  WeeklyCloneShiftsInput,
  WeeklyCloneShiftsResult,
} from '../shared/types';
import {
  buildDemoSessionCapabilitiesForUser,
  createInitialDemoSandboxState,
  DEMO_ACTIVE_ROLE_STORAGE_PREFIX,
  DEMO_ORDERED_ROLES,
  DEMO_SANDBOX_STORAGE_PREFIX,
  getDemoActorIdForRole,
  type DemoSandboxState,
} from '../demo/demoSandboxData';
import {
  buildDirectConversationId,
  buildDirectPairKey,
  buildPayrollPeriodKey,
  buildShiftAvailabilityDocId,
  buildUnifiedWorkLocations,
  buildUserChatStateDocId,
  canActorClosePayrollPeriod,
  canActorReviewSalaryAdvanceStep,
  canActorSendChatBroadcast,
  canManagePayrollConfigRole,
  clampCoord,
  clampRadiusMeters,
  clampString,
  computeNextAvailableStaffCode,
  DEFAULT_STAFF_CODE_CONFIG,
  evaluateAttendanceVerification,
  evaluateChecklistCompletion,
  extractStoreIdFromUnitLocationId,
  generateQrToken,
  isFullAdminRole,
  isSelfAttendanceRole,
  isUnitLocationId,
  isValidAvatarDataUrl,
  isValidBirthDateYMD,
  normalizeChatChannelMode,
  normalizePayrollPeriodStoreId,
  normalizeStaffCodeConfig,
  normalizeStaffCodeInput,
  normalizeStandardWorkDaysMap,
  normalizeUnitType,
  normalizeUserRole,
  resolveEffectiveChecklistItems,
  resolveStoreIdForLocation,
  sanitizeAllowedWorkspaces,
  sanitizeId,
  sanitizeKioskIds,
  sanitizeOvertimeMultiplier,
  sanitizePayrollShiftRates,
  sanitizeQrToken,
  sanitizeSafeHttpUrl,
  sanitizeShiftAvailabilitySlots,
  sanitizeShiftTemplates,
  sanitizeStoreIds,
  validateDateYMD,
  validatePayrollAmount,
  validateSalaryAdvanceAmount,
  validateTargetMonthYM,
  validateTimeHHmm,
} from '../lib/firestoreValidation';
import { computeHistoryWindowCutoffYMD, DEFAULT_HISTORY_WINDOW_DAYS } from '../shared/historyWindow';
import {
  buildOfficialPayslipSnapshots,
  computePayrollClosingPreview,
} from '../utils/payrollUtils';
import {
  collectUpcoming24hPendingReminders,
  enumerateDates,
  planDayOffSingleUpdate,
  planDayOffUpsert,
  resolveAssignmentsToRespond,
  resolveOpeningUpdatePlan,
  roleLabel,
  scopeSnapshotForRole,
} from '../utils/scheduleUtils';
import {
  buildLocalDateTimestamp,
  computeAttendanceExtraMinutes,
  evaluateCheckInTiming,
  evaluateCheckOutTiming,
  evaluateGpsRadius,
  planWeeklyKioskShiftClone,
} from '../utils/takeawayUtils';
import { inferAuditModuleFromAction } from '../lib/firestoreValidation';
import type { NotificationPopupItem } from '../components/NotificationPopupModal';
import type { ActiveSyncScopes, RealtimeSyncReturn, ToastAlert } from './useRealtimeSync';

function makeDemoId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function loadDemoSandboxState(session: DemoSessionInfo): DemoSandboxState {
  const key = `${DEMO_SANDBOX_STORAGE_PREFIX}${session.username}`;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DemoSandboxState>;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.users) && parsed.users.length > 0) {
        return {
          ...createInitialDemoSandboxState(session),
          ...parsed,
          username: session.username,
        };
      }
    }
  } catch {
    // Fallback to clean seed
  }
  return createInitialDemoSandboxState(session);
}

function persistDemoSandboxState(session: DemoSessionInfo, state: DemoSandboxState): void {
  const key = `${DEMO_SANDBOX_STORAGE_PREFIX}${session.username}`;
  try {
    window.localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Ignore quota limits in constrained private browsers
  }
}

function loadInitialDemoRole(username: string): UserRole {
  try {
    const raw = window.localStorage.getItem(`${DEMO_ACTIVE_ROLE_STORAGE_PREFIX}${username}`);
    if (raw) {
      const norm = normalizeUserRole(raw);
      if (DEMO_ORDERED_ROLES.includes(norm)) return norm;
    }
  } catch {
    // ignore
  }
  return 'admin';
}

export interface DemoSandboxSyncReturn extends RealtimeSyncReturn {
  isDemoMode: true;
  demoSession: DemoSessionInfo;
  demoActiveRole: UserRole;
  setDemoActiveRole: (role: UserRole) => void;
  resetDemoSandboxData: () => void;
}

export function useDemoSandboxSync(params: {
  demoSession: DemoSessionInfo;
  onExitDemo: () => void;
}): DemoSandboxSyncReturn {
  const { demoSession, onExitDemo } = params;

  const [sandboxState, setSandboxState] = useState<DemoSandboxState>(() =>
    loadDemoSandboxState(demoSession)
  );
  const stateRef = useRef(sandboxState);
  stateRef.current = sandboxState;

  const [demoActiveRole, setDemoActiveRoleState] = useState<UserRole>(() =>
    loadInitialDemoRole(demoSession.username)
  );
  const [auditTimeframe, setAuditTimeframe] = useState<AuditLogTimeframePreset>('90d');
  const [activeChatConversationId, setActiveChatConversationId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastAlert[]>([]);
  const [popupQueue, setPopupQueue] = useState<NotificationPopupItem[]>([]);

  const historyCutoffYMD = useMemo(
    () => computeHistoryWindowCutoffYMD(DEFAULT_HISTORY_WINDOW_DAYS),
    []
  );

  // Sync storage when username changes or state mutates
  useEffect(() => {
    persistDemoSandboxState(demoSession, sandboxState);
  }, [demoSession, sandboxState]);

  const dismissToast = useCallback((id: string) => {
    setToasts((curr) => curr.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastAlert, 'id'>) => {
      const id = makeDemoId('toast');
      setToasts((curr) => [{ id, ...toast }, ...curr].slice(0, 4));
      window.setTimeout(() => {
        setToasts((curr) => curr.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const enqueuePopup = useCallback((item: NotificationPopupItem) => {
    setPopupQueue((curr) => [...curr, item]);
  }, []);

  const enqueueTestPopup = useCallback((opts?: Partial<NotificationPopupItem>) => {
    enqueuePopup({
      id: makeDemoId('popup'),
      notificationId: null,
      type: opts?.type || 'assigned',
      title: opts?.title || 'Thông báo thử (Demo Sandbox)',
      message:
        opts?.message ||
        'Đây là hộp thoại nhắc việc mẫu trong môi trường Demo — dữ liệu không gửi ra hệ thống thật.',
      openingId: opts?.openingId || null,
      requiresConfirmation: Boolean(opts?.requiresConfirmation),
      createdAt: new Date().toISOString(),
      isTest: true,
    });
  }, [enqueuePopup]);

  const dismissTopPopup = useCallback(() => {
    setPopupQueue((curr) => curr.slice(1));
  }, []);

  const clearPopupQueue = useCallback(() => {
    setPopupQueue([]);
  }, []);

  const unifiedWorkLocations = useMemo(
    () => buildUnifiedWorkLocations(sandboxState.stores, sandboxState.takeawayKiosks),
    [sandboxState.stores, sandboxState.takeawayKiosks]
  );

  const currentUser = useMemo<UserProfile>(() => {
    const actorId = getDemoActorIdForRole(demoActiveRole);
    return (
      sandboxState.users.find((u) => u.id === actorId) ||
      sandboxState.users.find((u) => normalizeUserRole(u.role) === demoActiveRole) ||
      sandboxState.users[0]
    );
  }, [demoActiveRole, sandboxState.users]);

  const sessionCapabilities = useMemo(
    () => buildDemoSessionCapabilitiesForUser(currentUser, unifiedWorkLocations),
    [currentUser, unifiedWorkLocations]
  );

  const setDemoActiveRole = useCallback(
    (role: UserRole) => {
      const normalized = normalizeUserRole(role);
      setDemoActiveRoleState(normalized);
      try {
        window.localStorage.setItem(
          `${DEMO_ACTIVE_ROLE_STORAGE_PREFIX}${demoSession.username}`,
          normalized
        );
      } catch {
        // ignore
      }
      pushToast({
        title: `Đã chuyển sang vai trò ${roleLabel(normalized)}`,
        message: 'Mọi màn hình, quyền hạn và dữ liệu đang mô phỏng theo góc nhìn vai trò này.',
        tone: 'info',
      });
    },
    [demoSession.username, pushToast]
  );

  const resetDemoSandboxData = useCallback(() => {
    const fresh = createInitialDemoSandboxState(demoSession);
    setSandboxState(fresh);
    persistDemoSandboxState(demoSession, fresh);
    setActiveChatConversationId(null);
    pushToast({
      title: 'Đã đặt lại dữ liệu mẫu Demo',
      message: 'Toàn bộ dữ liệu thử nghiệm trên trình duyệt đã được khôi phục về trạng thái ban đầu.',
      tone: 'success',
    });
  }, [demoSession, pushToast]);

  const commitState = useCallback(
    (updater: (prev: DemoSandboxState) => DemoSandboxState) => {
      setSandboxState((prev) => {
        const next = updater(prev);
        stateRef.current = next;
        return next;
      });
    },
    []
  );

  const buildAuditEntry = useCallback(
    (input: {
      module?: AuditLogModule;
      actionType: AuditLogActionType;
      targetType: AuditLogTargetType;
      targetId: string;
      targetLabel: string;
      summary: string;
      storeId?: string;
      kioskId?: string;
      openingId?: string;
    }): AuditLogEntry => ({
      id: makeDemoId('demo_audit'),
      actorUid: currentUser.linkedUid || `demo_uid_${currentUser.id}`,
      actorUserId: currentUser.id,
      actorName: currentUser.internalName,
      actorRole: sessionCapabilities.role,
      module: input.module || inferAuditModuleFromAction(input.actionType),
      actionType: input.actionType,
      targetType: input.targetType,
      targetId: input.targetId,
      targetLabel: input.targetLabel,
      ...(input.storeId ? { storeId: input.storeId } : {}),
      ...(input.kioskId ? { kioskId: input.kioskId } : {}),
      ...(input.openingId ? { openingId: input.openingId } : {}),
      summary: input.summary,
      createdAt: new Date().toISOString(),
    }),
    [currentUser, sessionCapabilities.role]
  );

  const makeNotif = useCallback(
    (input: {
      recipientUserId: string;
      type: NotificationType;
      title: string;
      message: string;
      openingId?: string | null;
      kioskId?: string | null;
      requiresConfirmation?: boolean;
    }): AppNotification => ({
      id: makeDemoId('demo_notif'),
      recipientUserId: input.recipientUserId,
      actorUserId: currentUser.id,
      openingId: input.openingId ?? null,
      kioskId: input.kioskId ?? null,
      type: input.type,
      title: input.title,
      message: input.message,
      requiresConfirmation: Boolean(input.requiresConfirmation),
      isRead: false,
      createdAt: new Date().toISOString(),
    }),
    [currentUser.id]
  );

  const snapshot = useMemo<AppStateSnapshot>(() => {
    const myNotifications = sandboxState.notifications
      .filter((n) => n.recipientUserId === currentUser.id)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    const rawSnap: AppStateSnapshot = {
      users: sandboxState.users,
      openings: sandboxState.openings,
      assignments: sandboxState.assignments,
      notifications: myNotifications,
      dayOffs: sandboxState.dayOffs,
    };
    return scopeSnapshotForRole({
      snapshot: rawSnap,
      canManageSchedule: sessionCapabilities.canManageSchedule,
      currentUserId: currentUser.id,
    });
  }, [
    sandboxState.users,
    sandboxState.openings,
    sandboxState.assignments,
    sandboxState.notifications,
    sandboxState.dayOffs,
    currentUser.id,
    sessionCapabilities.canManageSchedule,
  ]);

  const adminUsers = useMemo(
    () => (isFullAdminRole(sessionCapabilities.role) ? sandboxState.users : []),
    [sandboxState.users, sessionCapabilities.role]
  );

  const scopedChatConversations = useMemo(() => {
    const uid = currentUser.linkedUid || `demo_uid_${currentUser.id}`;
    return sandboxState.chatConversations
      .filter(
        (c) => c.memberIds.includes(currentUser.id) || (c.memberUids || []).includes(uid)
      )
      .sort((a, b) =>
        (b.lastMessageAt || b.updatedAt).localeCompare(a.lastMessageAt || a.updatedAt)
      );
  }, [sandboxState.chatConversations, currentUser]);

  const scopedChatMessages = useMemo(() => {
    if (!activeChatConversationId) {
      const convIds = new Set(scopedChatConversations.map((c) => c.id));
      return sandboxState.chatMessages.filter((m) => convIds.has(m.conversationId));
    }
    return sandboxState.chatMessages
      .filter((m) => m.conversationId === activeChatConversationId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [sandboxState.chatMessages, activeChatConversationId, scopedChatConversations]);

  const scopedUserChatStates = useMemo(() => {
    const uid = currentUser.linkedUid || `demo_uid_${currentUser.id}`;
    return sandboxState.userChatStates.filter(
      (s) => s.userId === currentUser.id || s.uid === uid
    );
  }, [sandboxState.userChatStates, currentUser]);

  // Stubbed/Mocked apiFetch so LocationPicker & UI never hit real backend endpoints with missing Firebase auth
  const apiFetch = useCallback(
    async <T = unknown>(url: string, _options?: RequestInit): Promise<T> => {
      if (url.startsWith('/api/geocode')) {
        const parsedUrl = new URL(url, window.location.origin);
        const q = (parsedUrl.searchParams.get('q') || '').trim();
        const latParam = Number(parsedUrl.searchParams.get('lat'));
        const lngParam = Number(parsedUrl.searchParams.get('lng'));
        if (Number.isFinite(latParam) && Number.isFinite(lngParam) && parsedUrl.searchParams.has('lat')) {
          return {
            results: [
              {
                displayName: `Khu vực Demo (${latParam.toFixed(4)}, ${lngParam.toFixed(4)}), TP. Hồ Chí Minh`,
                lat: latParam,
                lng: lngParam,
              },
            ],
          } as T;
        }
        return {
          results: [
            {
              displayName: q
                ? `${q} — Quận 1, TP. Hồ Chí Minh (Demo)`
                : '72 Lê Thánh Tôn, Phường Bến Nghé, Quận 1, TP. HCM',
              lat: 10.7782,
              lng: 106.7018,
            },
            {
              displayName: 'Công viên 23/9, Quận 1, TP. Hồ Chí Minh (Demo)',
              lat: 10.7695,
              lng: 106.6938,
            },
          ],
        } as T;
      }

      if (url.startsWith('/api/maps/resolve')) {
        return {
          lat: 10.7769,
          lng: 106.7009,
          resolvedUrl: 'https://www.google.com/maps/search/?api=1&query=10.7769,106.7009',
          displayName: 'Trung tâm Quận 1, TP. Hồ Chí Minh (Demo)',
        } as T;
      }

      if (url.startsWith('/api/push/')) {
        return { ok: true, sent: 0, failed: 0 } as T;
      }

      throw new Error('Tính năng quản trị máy chủ chỉ khả dụng khi đăng nhập tài khoản Google Quản trị thật.');
    },
    []
  );

  const loginWithGoogle = useCallback(async () => {
    onExitDemo();
  }, [onExitDemo]);

  const submitJoinRequest = useCallback(async () => {
    pushToast({
      title: 'Đang ở Chế độ Demo',
      message: 'Tài khoản Demo đã sẵn sàng trải nghiệm toàn bộ vai trò.',
      tone: 'info',
    });
  }, [pushToast]);

  const logout = useCallback(async () => {
    onExitDemo();
  }, [onExitDemo]);

  const fetchSnapshot = useCallback(async () => {
    pushToast({
      title: 'Dữ liệu Demo đã đồng bộ cục bộ',
      message: 'Mọi thay đổi trong phiên Demo được lưu an toàn trên trình duyệt của bạn.',
      tone: 'success',
    });
  }, [pushToast]);

  const fetchScopedAuditLogs = useCallback(
    async (paramsInput?: {
      module?: AuditLogModule;
      targetType?: AuditLogTargetType;
      openingId?: string;
      kioskId?: string;
      days?: number | 'all';
      limit?: number;
    }): Promise<AuditLogEntry[]> => {
      return stateRef.current.auditLogs.filter((entry) => {
        if (paramsInput?.module && entry.module !== paramsInput.module) return false;
        if (paramsInput?.targetType && entry.targetType !== paramsInput.targetType) return false;
        if (paramsInput?.openingId && entry.openingId !== paramsInput.openingId) return false;
        if (paramsInput?.kioskId && entry.kioskId !== paramsInput.kioskId) return false;
        return true;
      });
    },
    []
  );

  const loadMoreOlderAuditLogs = useCallback(async () => {}, []);
  const loadMoreNotifications = useCallback(async () => {}, []);
  const loadOlderChatMessages = useCallback(async () => {}, []);

  const updateSelfDefaultWorkspace = useCallback(
    async (workspace: AppModuleId) => {
      commitState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === currentUser.id ? { ...u, defaultWorkspace: workspace } : u
        ),
      }));
      pushToast({
        title: 'Đã lưu phân hệ mặc định (Demo)',
        message:
          workspace === 'takeaway'
            ? 'HRM & Vận hành được đặt làm mặc định cho vai trò đang thử.'
            : 'Khai Trương được đặt làm mặc định cho vai trò đang thử.',
        tone: 'success',
      });
    },
    [commitState, currentUser.id, pushToast]
  );

  const updateSelfProfile = useCallback(
    async (input: { avatarDataUrl: string; birthDate: string; phone: string; bio: string }) => {
      if (!isValidAvatarDataUrl(input.avatarDataUrl || '')) {
        throw new Error('Ảnh đại diện không hợp lệ hoặc vượt quá giới hạn dung lượng.');
      }
      if (!isValidBirthDateYMD(String(input.birthDate || '').trim())) {
        throw new Error('Ngày sinh không hợp lệ (YYYY-MM-DD).');
      }
      commitState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === currentUser.id
            ? {
                ...u,
                avatarDataUrl: input.avatarDataUrl,
                birthDate: input.birthDate,
                phone: clampString(input.phone, 25),
                bio: clampString(input.bio, 300),
              }
            : u
        ),
      }));
      pushToast({
        title: 'Đã cập nhật hồ sơ (Demo)',
        message: 'Thông tin hồ sơ thử nghiệm đã được lưu tạm trên trình duyệt.',
        tone: 'success',
      });
    },
    [commitState, currentUser.id, pushToast]
  );

  // ---------------- OPENINGS ----------------
  const createOpening = useCallback(
    async (payload: OpeningPayloadInput) => {
      if (!sessionCapabilities.canScheduleOpenings) {
        throw new Error('Vai trò hiện tại không có quyền tạo lịch khai trương.');
      }
      const startDate = validateDateYMD(payload.startDate, 'Ngày bắt đầu');
      const endDate = validateDateYMD(payload.endDate, 'Ngày kết thúc');
      const nowIso = new Date().toISOString();
      const openingId = makeDemoId('demo_op');
      const picUser = stateRef.current.users.find((u) => u.id === payload.picUserId) || null;
      const newOpening: OpeningEvent = {
        id: openingId,
        customerName: clampString(payload.customerName, 160),
        locationName: clampString(payload.locationName, 160),
        address: clampString(payload.address, 400),
        lat: clampCoord(payload.lat, -90, 90),
        lng: clampCoord(payload.lng, -180, 180),
        mapsUrl: sanitizeSafeHttpUrl(payload.mapsUrl, 1000),
        startDate,
        endDate,
        notes: clampString(payload.notes, 1500),
        notesRevision: payload.notes.trim() ? 1 : 0,
        ...(picUser ? { picUserId: picUser.id, picName: picUser.internalName } : {}),
        status: 'active',
        createdBy: currentUser.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const newAssignments: Assignment[] = (payload.staffSchedule || []).map((slot) => ({
        id: `${openingId}__${slot.userId}__${slot.workDate}__${slot.session}`,
        openingId,
        userId: slot.userId,
        workDate: slot.workDate,
        session: slot.session,
        confirmationStatus: 'pending',
        busyNote: '',
        noteConfirmedRevision: newOpening.notesRevision || 0,
        updatedAt: nowIso,
      }));
      const staffIds = Array.from(new Set(newAssignments.map((a) => a.userId)));
      const newNotifs = staffIds.map((uid) =>
        makeNotif({
          recipientUserId: uid,
          type: 'assigned',
          title: `Lịch khai trương mới: ${newOpening.locationName}`,
          message: `Bạn vừa được phân công tại ${newOpening.locationName}. Vui lòng xác nhận lịch.`,
          openingId,
          requiresConfirmation: true,
        })
      );
      commitState((prev) => ({
        ...prev,
        openings: [newOpening, ...prev.openings],
        assignments: [...newAssignments, ...prev.assignments],
        notifications: [...newNotifs, ...prev.notifications],
        auditLogs: [
          buildAuditEntry({
            module: 'opening',
            actionType: 'opening_create',
            targetType: 'opening',
            targetId: openingId,
            targetLabel: newOpening.locationName,
            openingId,
            summary: `Tạo lịch khai trương ${newOpening.locationName} (${staffIds.length} nhân sự)`,
          }),
          ...prev.auditLogs,
        ],
      }));
      pushToast({
        title: 'Đã tạo lịch khai trương (Demo)',
        message: `${newOpening.locationName} đã được thêm vào lịch mẫu.`,
        tone: 'success',
        openingId,
      });
    },
    [buildAuditEntry, commitState, currentUser.id, makeNotif, pushToast, sessionCapabilities.canScheduleOpenings]
  );

  const updateOpening = useCallback(
    async (id: string, payload: OpeningPayloadInput) => {
      if (!sessionCapabilities.canScheduleOpenings) {
        throw new Error('Vai trò hiện tại không có quyền chỉnh sửa lịch khai trương.');
      }
      const existing = stateRef.current.openings.find((o) => o.id === id);
      if (!existing) throw new Error('Không tìm thấy lịch khai trương.');
      const existingAsgs = stateRef.current.assignments.filter((a) => a.openingId === id);
      const picUser = stateRef.current.users.find((u) => u.id === payload.picUserId) || null;
      const plan = resolveOpeningUpdatePlan(
        existing,
        {
          customerName: clampString(payload.customerName, 160),
          locationName: clampString(payload.locationName, 160),
          address: clampString(payload.address, 400),
          lat: clampCoord(payload.lat, -90, 90),
          lng: clampCoord(payload.lng, -180, 180),
          mapsUrl: sanitizeSafeHttpUrl(payload.mapsUrl, 1000),
          startDate: validateDateYMD(payload.startDate, 'Ngày bắt đầu'),
          endDate: validateDateYMD(payload.endDate, 'Ngày kết thúc'),
          notes: clampString(payload.notes, 1500),
        },
        existingAsgs,
        payload.staffSchedule || [],
        () => makeDemoId('demo_asg')
      );
      const nowIso = new Date().toISOString();
      const updatedOp: OpeningEvent = {
        ...existing,
        customerName: clampString(payload.customerName, 160),
        locationName: clampString(payload.locationName, 160),
        address: clampString(payload.address, 400),
        lat: clampCoord(payload.lat, -90, 90),
        lng: clampCoord(payload.lng, -180, 180),
        mapsUrl: sanitizeSafeHttpUrl(payload.mapsUrl, 1000),
        startDate: validateDateYMD(payload.startDate, 'Ngày bắt đầu'),
        endDate: validateDateYMD(payload.endDate, 'Ngày kết thúc'),
        notes: clampString(payload.notes, 1500),
        notesRevision: plan.nextNotesRevision,
        picUserId: picUser ? picUser.id : '',
        picName: picUser ? picUser.internalName : '',
        updatedAt: nowIso,
      };
      const newAsgs: Assignment[] = plan.assignments.map((a) => ({
        ...a,
        id: a.id || `${id}__${a.userId}__${a.workDate}__${a.session}`,
        openingId: id,
        updatedAt: nowIso,
      }));
      commitState((prev) => ({
        ...prev,
        openings: prev.openings.map((o) => (o.id === id ? updatedOp : o)),
        assignments: [...prev.assignments.filter((a) => a.openingId !== id), ...newAsgs],
        auditLogs: [
          buildAuditEntry({
            module: 'opening',
            actionType: 'opening_update',
            targetType: 'opening',
            targetId: id,
            targetLabel: updatedOp.locationName,
            openingId: id,
            summary: `Cập nhật lịch khai trương ${updatedOp.locationName}`,
          }),
          ...prev.auditLogs,
        ],
      }));
      pushToast({
        title: 'Đã cập nhật lịch khai trương (Demo)',
        message: `${updatedOp.locationName} đã được lưu.`,
        tone: 'success',
      });
    },
    [buildAuditEntry, commitState, pushToast, sessionCapabilities.canScheduleOpenings]
  );

  const updateOpeningPic = useCallback(
    async (id: string, picUserIdInput: string) => {
      if (!sessionCapabilities.canScheduleOpenings) {
        throw new Error('Vai trò hiện tại không có quyền đổi người phụ trách.');
      }
      const picUser = stateRef.current.users.find((u) => u.id === picUserIdInput) || null;
      commitState((prev) => ({
        ...prev,
        openings: prev.openings.map((o) =>
          o.id === id
            ? {
                ...o,
                picUserId: picUser ? picUser.id : '',
                picName: picUser ? picUser.internalName : '',
                updatedAt: new Date().toISOString(),
              }
            : o
        ),
      }));
      pushToast({
        title: 'Đã cập nhật PIC',
        message: picUser ? `Đã chỉ định ${picUser.internalName} phụ trách.` : 'Đã bỏ chỉ định PIC.',
        tone: 'success',
      });
    },
    [commitState, pushToast, sessionCapabilities.canScheduleOpenings]
  );

  const cancelOpening = useCallback(
    async (id: string) => {
      commitState((prev) => ({
        ...prev,
        openings: prev.openings.map((o) =>
          o.id === id ? { ...o, status: 'cancelled', updatedAt: new Date().toISOString() } : o
        ),
      }));
      pushToast({ title: 'Đã hủy lịch khai trương (Demo)', message: 'Sự kiện đã chuyển sang trạng thái Đã hủy.', tone: 'warning' });
    },
    [commitState, pushToast]
  );

  const restoreOpening = useCallback(
    async (id: string) => {
      commitState((prev) => ({
        ...prev,
        openings: prev.openings.map((o) =>
          o.id === id ? { ...o, status: 'active', updatedAt: new Date().toISOString() } : o
        ),
      }));
      pushToast({ title: 'Đã khôi phục lịch khai trương (Demo)', message: 'Sự kiện đã hoạt động trở lại.', tone: 'success' });
    },
    [commitState, pushToast]
  );

  const deleteOpening = useCallback(
    async (id: string) => {
      commitState((prev) => ({
        ...prev,
        openings: prev.openings.filter((o) => o.id !== id),
        assignments: prev.assignments.filter((a) => a.openingId !== id),
      }));
      pushToast({ title: 'Đã xóa lịch khai trương (Demo)', message: 'Đã gỡ khỏi dữ liệu mẫu trên trình duyệt.', tone: 'info' });
    },
    [commitState, pushToast]
  );

  const respondAssignment = useCallback(
    async (
      openingId: string,
      status: ConfirmationStatus,
      busyNote = '',
      options?: RespondAssignmentOptions
    ) => {
      const opening = stateRef.current.openings.find((o) => o.id === openingId);
      if (!opening) throw new Error('Không tìm thấy lịch khai trương.');
      const myAsgs = stateRef.current.assignments.filter(
        (a) => a.openingId === openingId && a.userId === currentUser.id
      );
      const { targets } = resolveAssignmentsToRespond(myAsgs, status, busyNote, options);
      const targetIds = new Set(targets.map((t) => t.id));
      const nowIso = new Date().toISOString();
      commitState((prev) => ({
        ...prev,
        assignments: prev.assignments.map((a) =>
          targetIds.has(a.id)
            ? {
                ...a,
                ...(options?.acknowledgeNoteOnly
                  ? { noteConfirmedRevision: opening.notesRevision || 0 }
                  : {
                      confirmationStatus: status,
                      busyNote: status === 'busy' ? clampString(busyNote, 500) : '',
                      noteConfirmedRevision: opening.notesRevision || 0,
                    }),
                updatedAt: nowIso,
              }
            : a
        ),
        notifications: prev.notifications.map((n) =>
          n.recipientUserId === currentUser.id && n.openingId === openingId
            ? { ...n, isRead: true }
            : n
        ),
      }));
      pushToast({
        title: options?.acknowledgeNoteOnly
          ? 'Đã xác nhận đọc ghi chú mới'
          : status === 'confirmed'
          ? 'Đã xác nhận tham gia khai trương'
          : 'Đã báo bận lịch khai trương',
        message: opening.locationName,
        tone: 'success',
      });
    },
    [commitState, currentUser.id, pushToast]
  );

  const requestConfirmationReminder = useCallback(
    async (openingId: string) => {
      const opening = stateRef.current.openings.find((o) => o.id === openingId);
      if (!opening) return;
      const pendingUserIds = Array.from(
        new Set(
          stateRef.current.assignments
            .filter((a) => a.openingId === openingId && a.confirmationStatus === 'pending')
            .map((a) => a.userId)
        )
      );
      const notifs = pendingUserIds.map((uid) =>
        makeNotif({
          recipientUserId: uid,
          type: 'confirmation_requested',
          title: `Nhắc xác nhận: ${opening.locationName}`,
          message: `Vui lòng phản hồi lịch khai trương tại ${opening.locationName}.`,
          openingId,
          requiresConfirmation: true,
        })
      );
      commitState((prev) => ({ ...prev, notifications: [...notifs, ...prev.notifications] }));
      pushToast({
        title: 'Đã gửi nhắc xác nhận (Demo)',
        message: `Đã gửi nhắc ${pendingUserIds.length} nhân sự chưa phản hồi trong Sandbox.`,
        tone: 'success',
      });
    },
    [commitState, makeNotif, pushToast]
  );

  const sendUpcoming24hReminders = useCallback(async (): Promise<SendUpcoming24hRemindersResult> => {
    const summary = collectUpcoming24hPendingReminders({
      openings: stateRef.current.openings,
      assignments: stateRef.current.assignments,
      users: stateRef.current.users,
    });
    const notifs: AppNotification[] = [];
    for (const grp of summary.openingGroups) {
      for (const rec of grp.recipients) {
        notifs.push(
          makeNotif({
            recipientUserId: rec.user.id,
            type: 'confirmation_requested',
            title: `Nhắc lịch 24h tới: ${grp.opening.locationName}`,
            message: `${rec.summaryText}`,
            openingId: grp.opening.id,
            requiresConfirmation: true,
          })
        );
      }
    }
    if (notifs.length > 0) {
      commitState((prev) => ({ ...prev, notifications: [...notifs, ...prev.notifications] }));
    }
    pushToast({
      title: 'Đã gửi nhắc lịch 24h (Demo)',
      message: `Đã tạo ${notifs.length} thông báo nhắc trong Sandbox.`,
      tone: 'success',
    });
    return {
      notifiedUsersCount: summary.totalRecipients,
      openingCount: summary.totalOpenings,
      notificationsCreatedCount: notifs.length,
      pushSentCount: notifs.length,
      pushFailedCount: 0,
    };
  }, [commitState, makeNotif, pushToast]);

  const markAllNotificationsRead = useCallback(async () => {
    commitState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.recipientUserId === currentUser.id ? { ...n, isRead: true } : n
      ),
    }));
  }, [commitState, currentUser.id]);

  const markNotificationRead = useCallback(
    async (id: string) => {
      commitState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.id === id ? { ...n, isRead: true } : n
        ),
      }));
    },
    [commitState]
  );

  // ---------------- DAY OFFS ----------------
  const saveDayOffs = useCallback(
    async (input: StaffDayOffPayloadInput) => {
      const targetUserId = sessionCapabilities.canManageSchedule ? input.userId : currentUser.id;
      const dates = enumerateDates(
        validateDateYMD(input.startDate, 'Từ ngày'),
        validateDateYMD(input.endDate, 'Đến ngày')
      );
      const plan = planDayOffUpsert({
        existingDayOffs: stateRef.current.dayOffs,
        userId: targetUserId,
        dates,
        sessions: input.sessions,
        reason: clampString(input.reason, 300),
        generateId: () => makeDemoId('demo_off'),
      });
      const nowIso = new Date().toISOString();
      const mapById = new Map(stateRef.current.dayOffs.map((d) => [d.id, d]));
      for (const id of plan.deleteIds) mapById.delete(id);
      for (const op of plan.operations) {
        const prevDoc = mapById.get(op.id);
        mapById.set(op.id, {
          id: op.id,
          userId: targetUserId,
          workDate: op.workDate,
          session: op.session,
          leaveTypeId: input.leaveTypeId || '',
          leaveTypeName: input.leaveTypeName || '',
          reason: op.reason,
          createdByUserId: prevDoc?.createdByUserId || currentUser.id,
          createdAt: prevDoc?.createdAt || nowIso,
          updatedAt: nowIso,
        });
      }
      commitState((prev) => ({ ...prev, dayOffs: Array.from(mapById.values()) }));
      pushToast({ title: 'Đã lưu lịch nghỉ phép (Demo)', message: 'Dữ liệu nghỉ phép đã cập nhật.', tone: 'success' });
    },
    [commitState, currentUser.id, pushToast, sessionCapabilities.canManageSchedule]
  );

  const updateDayOff = useCallback(
    async (input: StaffDayOffUpdateInput) => {
      const existing = stateRef.current.dayOffs.find((d) => d.id === input.id);
      if (!existing) throw new Error('Không tìm thấy lịch nghỉ.');
      const plan = planDayOffSingleUpdate({
        existingDayOffs: stateRef.current.dayOffs,
        targetId: input.id,
        nextWorkDate: validateDateYMD(input.workDate, 'Ngày nghỉ'),
        nextSession: input.session,
        nextReason: clampString(input.reason, 300),
      });
      const nowIso = new Date().toISOString();
      const next = stateRef.current.dayOffs.filter((d) => !plan.deleteIds.includes(d.id));
      const idx = next.findIndex((d) => d.id === plan.targetId);
      const docItem: StaffDayOff = {
        ...existing,
        id: plan.targetId,
        workDate: plan.workDate,
        session: plan.session,
        leaveTypeId: input.leaveTypeId ?? existing.leaveTypeId ?? '',
        leaveTypeName: input.leaveTypeName ?? existing.leaveTypeName ?? '',
        reason: plan.reason,
        updatedAt: nowIso,
      };
      if (idx >= 0) next[idx] = docItem;
      else next.unshift(docItem);
      commitState((prev) => ({ ...prev, dayOffs: next }));
      pushToast({ title: 'Đã cập nhật lịch nghỉ (Demo)', message: 'Thay đổi đã được lưu.', tone: 'success' });
    },
    [commitState, pushToast]
  );

  const deleteDayOff = useCallback(
    async (dayOffId: string) => {
      commitState((prev) => ({
        ...prev,
        dayOffs: prev.dayOffs.filter((d) => d.id !== dayOffId),
      }));
      pushToast({ title: 'Đã xóa lịch nghỉ (Demo)', message: 'Đã gỡ khỏi danh sách.', tone: 'info' });
    },
    [commitState, pushToast]
  );

  // ---------------- USERS & ORG ----------------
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
      const id = makeDemoId('demo_usr');
      const nowIso = new Date().toISOString();
      const role = normalizeUserRole(data.role);
      const allowedWorkspaces = sanitizeAllowedWorkspaces(data.allowedWorkspaces);
      const staffCode = data.staffCode?.trim()
        ? normalizeStaffCodeInput(data.staffCode)
        : computeNextAvailableStaffCode(stateRef.current.staffCodeConfig, stateRef.current.users).code;
      const newUser: UserProfile = {
        id,
        staffCode,
        internalName: clampString(data.internalName, 120),
        username: clampString(data.username, 60),
        role,
        canScheduleOpenings: Boolean(data.canScheduleOpenings),
        canGoOpening: Boolean(data.canGoOpening ?? true),
        canViewCatalogs: Boolean(data.canViewCatalogs),
        allowedWorkspaces,
        defaultWorkspace: data.defaultWorkspace || allowedWorkspaces[0] || 'takeaway',
        storeId: data.storeId || '',
        assignedStoreIds: sanitizeStoreIds(data.assignedStoreIds),
        assignedKioskIds: sanitizeKioskIds(data.assignedKioskIds),
        directManagerId: data.directManagerId || '',
        phone: clampString(data.phone, 25),
        department: clampString(data.department, 100),
        jobTitleId: data.jobTitleId || '',
        jobTitleName: data.jobTitleName || '',
        isActive: true,
        linkedUid: `demo_uid_${id}`,
        linkedEmail: data.linkedEmail || '',
        createdAt: nowIso,
      };
      commitState((prev) => ({ ...prev, users: [newUser, ...prev.users] }));
      pushToast({ title: 'Đã tạo hồ sơ nhân sự (Demo)', message: newUser.internalName, tone: 'success' });
    },
    [commitState, pushToast]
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
      commitState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === id
            ? {
                ...u,
                ...data,
                ...(data.role ? { role: normalizeUserRole(data.role) } : {}),
              }
            : u
        ),
      }));
      pushToast({ title: 'Đã cập nhật nhân sự (Demo)', message: 'Thay đổi đã được lưu tạm.', tone: 'success' });
    },
    [commitState, pushToast]
  );

  const updateStaffCodeConfig = useCallback(
    async (input: Partial<StaffCodeConfig>) => {
      commitState((prev) => ({
        ...prev,
        staffCodeConfig: normalizeStaffCodeConfig({
          ...prev.staffCodeConfig,
          ...input,
          updatedAt: new Date().toISOString(),
        }),
      }));
      pushToast({ title: 'Đã cập nhật quy tắc mã NV (Demo)', message: 'Lưu thành công trong Sandbox.', tone: 'success' });
    },
    [commitState, pushToast]
  );

  const backfillMissingStaffCodes = useCallback(async (): Promise<number> => {
    let count = 0;
    const cfg = stateRef.current.staffCodeConfig || DEFAULT_STAFF_CODE_CONFIG;
    const existingList = [...stateRef.current.users];
    const updated = existingList.map((u) => {
      if (u.staffCode && u.staffCode.trim()) return u;
      count += 1;
      const next = computeNextAvailableStaffCode(cfg, existingList, u.id);
      u = { ...u, staffCode: next.code };
      return u;
    });
    commitState((prev) => ({ ...prev, users: updated }));
    pushToast({ title: 'Đã cấp mã NV tự động (Demo)', message: `Cập nhật ${count} hồ sơ.`, tone: 'success' });
    return count;
  }, [commitState, pushToast]);

  const linkGoogleAccountToStaff = useCallback(
    async (staffId: string, uid: string, email: string) => {
      commitState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === staffId ? { ...u, linkedUid: uid, linkedEmail: email } : u
        ),
      }));
      pushToast({ title: 'Đã liên kết Google (Demo)', message: email, tone: 'success' });
    },
    [commitState, pushToast]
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
      canViewCatalogs?: boolean;
      allowedWorkspaces?: AppModuleId[];
      defaultWorkspace?: AppModuleId;
      assignedStoreIds?: string[];
      assignedKioskIds?: string[];
      directManagerId?: string;
      storeId?: string;
      department: string;
      jobTitleId?: string;
      jobTitleName?: string;
      phone: string;
    }) => {
      await createUser(data);
    },
    [createUser]
  );

  const dismissJoinRequest = useCallback(async () => {}, []);
  const syncTeamUidsEverywhere = useCallback(async () => {
    pushToast({ title: 'Đã đồng bộ quyền (Demo)', message: 'Mọi quyền trong Sandbox luôn nhất quán.', tone: 'success' });
  }, [pushToast]);

  const deleteUser = useCallback(
    async (id: string) => {
      commitState((prev) => ({ ...prev, users: prev.users.filter((u) => u.id !== id) }));
      pushToast({ title: 'Đã xóa hồ sơ nhân sự (Demo)', message: 'Đã xóa khỏi phiên Sandbox.', tone: 'info' });
    },
    [commitState, pushToast]
  );

  // ---------------- CATALOGS ----------------
  const createStore = useCallback(
    async (payload: TakeawayStorePayloadInput) => {
      const nowIso = new Date().toISOString();
      const store: TakeawayStore = {
        id: makeDemoId('demo_store'),
        code: clampString(payload.code, 40),
        name: clampString(payload.name, 160),
        unitType: normalizeUnitType(payload.unitType),
        address: clampString(payload.address, 400),
        lat: payload.lat ?? null,
        lng: payload.lng ?? null,
        mapsUrl: sanitizeSafeHttpUrl(payload.mapsUrl || '', 1000),
        radiusMeters: clampRadiusMeters(payload.radiusMeters),
        checkInNotice: clampString(payload.checkInNotice || '', 1000),
        shiftTemplates: sanitizeShiftTemplates(payload.shiftTemplates || []),
        qrToken: sanitizeQrToken(payload.qrToken) || generateQrToken(),
        requireQrCheckIn: Boolean(payload.requireQrCheckIn),
        notes: clampString(payload.notes || '', 500),
        isActive: payload.isActive !== false,
        createdBy: currentUser.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({ ...prev, stores: [store, ...prev.stores] }));
      pushToast({ title: 'Đã thêm Đơn vị (Demo)', message: store.name, tone: 'success' });
    },
    [commitState, currentUser.id, pushToast]
  );

  const updateStore = useCallback(
    async (id: string, payload: TakeawayStorePayloadInput) => {
      commitState((prev) => ({
        ...prev,
        stores: prev.stores.map((s) =>
          s.id === id
            ? {
                ...s,
                ...payload,
                unitType: normalizeUnitType(payload.unitType ?? s.unitType),
                shiftTemplates: payload.shiftTemplates
                  ? sanitizeShiftTemplates(payload.shiftTemplates)
                  : s.shiftTemplates,
                updatedAt: new Date().toISOString(),
              }
            : s
        ),
      }));
      pushToast({ title: 'Đã cập nhật Đơn vị (Demo)', message: payload.name, tone: 'success' });
    },
    [commitState, pushToast]
  );

  const toggleStoreActive = useCallback(
    async (id: string, isActive: boolean) => {
      commitState((prev) => ({
        ...prev,
        stores: prev.stores.map((s) =>
          s.id === id ? { ...s, isActive, updatedAt: new Date().toISOString() } : s
        ),
      }));
    },
    [commitState]
  );

  const deleteStore = useCallback(
    async (id: string) => {
      commitState((prev) => ({ ...prev, stores: prev.stores.filter((s) => s.id !== id) }));
      pushToast({ title: 'Đã xóa Đơn vị (Demo)', message: 'Đã gỡ khỏi dữ liệu mẫu.', tone: 'info' });
    },
    [commitState, pushToast]
  );

  const createShiftCatalog = useCallback(
    async (payload: ShiftCatalogPayloadInput) => {
      const nowIso = new Date().toISOString();
      const item: ShiftCatalogItem = {
        id: makeDemoId('demo_sc'),
        ...payload,
        createdBy: currentUser.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({ ...prev, shiftCatalogs: [item, ...prev.shiftCatalogs] }));
      pushToast({ title: 'Đã thêm Ca làm mẫu (Demo)', message: item.name, tone: 'success' });
    },
    [commitState, currentUser.id, pushToast]
  );

  const updateShiftCatalog = useCallback(
    async (id: string, payload: ShiftCatalogPayloadInput) => {
      commitState((prev) => ({
        ...prev,
        shiftCatalogs: prev.shiftCatalogs.map((sc) =>
          sc.id === id ? { ...sc, ...payload, updatedAt: new Date().toISOString() } : sc
        ),
      }));
      pushToast({ title: 'Đã cập nhật Ca làm mẫu (Demo)', message: payload.name, tone: 'success' });
    },
    [commitState, pushToast]
  );

  const toggleShiftCatalogActive = useCallback(
    async (id: string, isActive: boolean) => {
      commitState((prev) => ({
        ...prev,
        shiftCatalogs: prev.shiftCatalogs.map((sc) =>
          sc.id === id ? { ...sc, isActive, updatedAt: new Date().toISOString() } : sc
        ),
      }));
    },
    [commitState]
  );

  const deleteShiftCatalog = useCallback(
    async (id: string) => {
      commitState((prev) => ({
        ...prev,
        shiftCatalogs: prev.shiftCatalogs.filter((sc) => sc.id !== id),
      }));
    },
    [commitState]
  );

  const createJobTitle = useCallback(
    async (payload: JobTitlePayloadInput) => {
      const nowIso = new Date().toISOString();
      const item: JobTitleItem = {
        id: makeDemoId('demo_jt'),
        ...payload,
        createdBy: currentUser.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({ ...prev, jobTitles: [item, ...prev.jobTitles] }));
      pushToast({ title: 'Đã thêm Chức danh (Demo)', message: item.name, tone: 'success' });
    },
    [commitState, currentUser.id, pushToast]
  );

  const updateJobTitle = useCallback(
    async (id: string, payload: JobTitlePayloadInput) => {
      commitState((prev) => ({
        ...prev,
        jobTitles: prev.jobTitles.map((j) =>
          j.id === id ? { ...j, ...payload, updatedAt: new Date().toISOString() } : j
        ),
      }));
    },
    [commitState]
  );

  const toggleJobTitleActive = useCallback(
    async (id: string, isActive: boolean) => {
      commitState((prev) => ({
        ...prev,
        jobTitles: prev.jobTitles.map((j) =>
          j.id === id ? { ...j, isActive, updatedAt: new Date().toISOString() } : j
        ),
      }));
    },
    [commitState]
  );

  const deleteJobTitle = useCallback(
    async (id: string) => {
      commitState((prev) => ({ ...prev, jobTitles: prev.jobTitles.filter((j) => j.id !== id) }));
    },
    [commitState]
  );

  const createLeaveType = useCallback(
    async (payload: LeaveTypePayloadInput) => {
      const nowIso = new Date().toISOString();
      const item: LeaveTypeItem = {
        id: makeDemoId('demo_lt'),
        ...payload,
        createdBy: currentUser.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({ ...prev, leaveTypes: [item, ...prev.leaveTypes] }));
      pushToast({ title: 'Đã thêm Loại nghỉ phép (Demo)', message: item.name, tone: 'success' });
    },
    [commitState, currentUser.id, pushToast]
  );

  const updateLeaveType = useCallback(
    async (id: string, payload: LeaveTypePayloadInput) => {
      commitState((prev) => ({
        ...prev,
        leaveTypes: prev.leaveTypes.map((l) =>
          l.id === id ? { ...l, ...payload, updatedAt: new Date().toISOString() } : l
        ),
      }));
    },
    [commitState]
  );

  const toggleLeaveTypeActive = useCallback(
    async (id: string, isActive: boolean) => {
      commitState((prev) => ({
        ...prev,
        leaveTypes: prev.leaveTypes.map((l) =>
          l.id === id ? { ...l, isActive, updatedAt: new Date().toISOString() } : l
        ),
      }));
    },
    [commitState]
  );

  const deleteLeaveType = useCallback(
    async (id: string) => {
      commitState((prev) => ({ ...prev, leaveTypes: prev.leaveTypes.filter((l) => l.id !== id) }));
    },
    [commitState]
  );

  // ---------------- TAKEAWAY KIOSKS & SHIFTS ----------------
  const createKiosk = useCallback(
    async (payload: TakeawayKioskPayloadInput) => {
      const nowIso = new Date().toISOString();
      const kiosk: TakeawayKiosk = {
        id: makeDemoId('demo_kiosk'),
        storeId: payload.storeId || '',
        locationKind: 'kiosk',
        code: clampString(payload.code, 40),
        name: clampString(payload.name, 160),
        address: clampString(payload.address, 400),
        lat: payload.lat,
        lng: payload.lng,
        mapsUrl: sanitizeSafeHttpUrl(payload.mapsUrl || '', 1000),
        radiusMeters: clampRadiusMeters(payload.radiusMeters),
        checkInNotice: clampString(payload.checkInNotice || '', 1500),
        shiftTemplates: sanitizeShiftTemplates(payload.shiftTemplates || []),
        qrToken: sanitizeQrToken(payload.qrToken) || generateQrToken(),
        requireQrCheckIn: Boolean(payload.requireQrCheckIn),
        isActive: payload.isActive !== false,
        createdBy: currentUser.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({ ...prev, takeawayKiosks: [kiosk, ...prev.takeawayKiosks] }));
      pushToast({ title: 'Đã tạo Quầy bán (Demo)', message: kiosk.name, tone: 'success' });
    },
    [commitState, currentUser.id, pushToast]
  );

  const updateKiosk = useCallback(
    async (id: string, payload: TakeawayKioskPayloadInput) => {
      const targetId = isUnitLocationId(id) ? extractStoreIdFromUnitLocationId(id) : id;
      if (isUnitLocationId(id)) {
        commitState((prev) => ({
          ...prev,
          stores: prev.stores.map((s) =>
            s.id === targetId
              ? {
                  ...s,
                  code: payload.code,
                  name: payload.name,
                  address: payload.address,
                  lat: payload.lat,
                  lng: payload.lng,
                  mapsUrl: payload.mapsUrl,
                  radiusMeters: payload.radiusMeters,
                  checkInNotice: payload.checkInNotice,
                  shiftTemplates: sanitizeShiftTemplates(payload.shiftTemplates || []),
                  qrToken: payload.qrToken ?? s.qrToken,
                  requireQrCheckIn: payload.requireQrCheckIn ?? s.requireQrCheckIn,
                  isActive: payload.isActive,
                  updatedAt: new Date().toISOString(),
                }
              : s
          ),
        }));
      } else {
        commitState((prev) => ({
          ...prev,
          takeawayKiosks: prev.takeawayKiosks.map((k) =>
            k.id === id
              ? {
                  ...k,
                  ...payload,
                  shiftTemplates: sanitizeShiftTemplates(payload.shiftTemplates || []),
                  updatedAt: new Date().toISOString(),
                }
              : k
          ),
        }));
      }
      pushToast({ title: 'Đã cập nhật điểm bán (Demo)', message: payload.name, tone: 'success' });
    },
    [commitState, pushToast]
  );

  const toggleKioskActive = useCallback(
    async (id: string, isActive: boolean) => {
      commitState((prev) => ({
        ...prev,
        takeawayKiosks: prev.takeawayKiosks.map((k) =>
          k.id === id ? { ...k, isActive, updatedAt: new Date().toISOString() } : k
        ),
      }));
    },
    [commitState]
  );

  const rotateLocationQrConfig = useCallback(
    async (input: {
      locationId: string;
      rotateToken?: boolean;
      requireQrCheckIn?: boolean;
    }): Promise<{ qrToken: string; qrRotatedAt: string; requireQrCheckIn: boolean }> => {
      const location = unifiedWorkLocations.find((loc) => loc.id === input.locationId);
      const nowIso = new Date().toISOString();
      const nextToken =
        input.rotateToken || !location?.qrToken
          ? generateQrToken(location?.code || 'DEMO')
          : location.qrToken;
      const nextRotatedAt =
        input.rotateToken || !location?.qrToken ? nowIso : location.qrRotatedAt || nowIso;
      const nextRequireQr =
        typeof input.requireQrCheckIn === 'boolean'
          ? input.requireQrCheckIn
          : location?.requireQrCheckIn !== false;
      if (isUnitLocationId(input.locationId)) {
        const sid = extractStoreIdFromUnitLocationId(input.locationId);
        commitState((prev) => ({
          ...prev,
          stores: prev.stores.map((s) =>
            s.id === sid
              ? {
                  ...s,
                  qrToken: nextToken,
                  qrRotatedAt: nextRotatedAt,
                  requireQrCheckIn: nextRequireQr,
                  updatedAt: nowIso,
                }
              : s
          ),
        }));
      } else {
        commitState((prev) => ({
          ...prev,
          takeawayKiosks: prev.takeawayKiosks.map((k) =>
            k.id === input.locationId
              ? {
                  ...k,
                  qrToken: nextToken,
                  qrRotatedAt: nextRotatedAt,
                  requireQrCheckIn: nextRequireQr,
                  updatedAt: nowIso,
                }
              : k
          ),
        }));
      }
      pushToast({
        title: input.rotateToken ? 'Đã đổi mã QR điểm bán (Demo)' : 'Đã cập nhật cấu hình QR (Demo)',
        message: `Mã QR: ${nextToken}`,
        tone: 'success',
      });
      return { qrToken: nextToken, qrRotatedAt: nextRotatedAt, requireQrCheckIn: nextRequireQr };
    },
    [commitState, pushToast, unifiedWorkLocations]
  );

  const saveShiftAvailability = useCallback(
    async (input: ShiftAvailabilityPayloadInput) => {
      const weekStartYMD = validateDateYMD(input.weekStartYMD, 'Ngày đầu tuần');
      const location = unifiedWorkLocations.find((l) => l.id === input.kioskId);
      if (!location) throw new Error('Không tìm thấy điểm làm việc.');
      const storeId = resolveStoreIdForLocation(location.id, location.storeId);
      const cleanSlots = sanitizeShiftAvailabilitySlots(input.slots);
      const docId = buildShiftAvailabilityDocId(currentUser.id, location.id, weekStartYMD);
      const nowIso = new Date().toISOString();
      commitState((prev) => {
        const idx = prev.shiftAvailabilities.findIndex((s) => s.id === docId);
        const existing = idx >= 0 ? prev.shiftAvailabilities[idx] : null;
        const nextDoc = {
          id: docId,
          userId: currentUser.id,
          userUid: currentUser.linkedUid || `demo_uid_${currentUser.id}`,
          kioskId: location.id,
          storeId,
          weekStartYMD,
          slots: cleanSlots,
          updatedByUserId: currentUser.id,
          createdAt: existing?.createdAt || nowIso,
          updatedAt: nowIso,
        };
        const nextList = [...prev.shiftAvailabilities];
        if (idx >= 0) nextList[idx] = nextDoc;
        else nextList.unshift(nextDoc);
        return { ...prev, shiftAvailabilities: nextList };
      });
      pushToast({
        title: 'Đã lưu lịch rảnh theo ca (Demo)',
        message: `Đã ghi nhận ${cleanSlots.length} khung ca đăng ký tại ${location.name}.`,
        tone: 'success',
      });
    },
    [commitState, currentUser, pushToast, unifiedWorkLocations]
  );

  const createKioskShifts = useCallback(
    async (payload: KioskShiftPayloadInput) => {
      const kiosk = unifiedWorkLocations.find((k) => k.id === payload.kioskId);
      if (!kiosk) throw new Error('Không tìm thấy điểm làm việc.');
      const tpl = kiosk.shiftTemplates.find((t) => t.id === payload.shiftTemplateId);
      if (!tpl) throw new Error('Không tìm thấy mẫu ca.');
      const nowIso = new Date().toISOString();
      const storeId = resolveStoreIdForLocation(kiosk.id, kiosk.storeId);
      const created: KioskShift[] = [];
      for (const workDate of payload.workDates) {
        for (const userId of payload.userIds) {
          const shiftId = `${kiosk.id}__${userId}__${workDate}__${tpl.id}`;
          created.push({
            id: shiftId,
            kioskId: kiosk.id,
            storeId,
            userId,
            workDate,
            shiftTemplateId: tpl.id,
            shiftName: tpl.name,
            startTime: tpl.startTime,
            endTime: tpl.endTime,
            earlyCheckInMinutes: tpl.earlyCheckInMinutes,
            lateGraceMinutes: tpl.lateGraceMinutes,
            status: 'scheduled',
            notes: clampString(payload.notes || '', 300),
            sourceType: 'scheduled',
            createdBy: currentUser.id,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        }
      }
      const createdIds = new Set(created.map((c) => c.id));
      commitState((prev) => ({
        ...prev,
        kioskShifts: [...created, ...prev.kioskShifts.filter((s) => !createdIds.has(s.id))],
      }));
      pushToast({
        title: 'Đã xếp ca làm việc (Demo)',
        message: `Đã thêm ${created.length} ca tại ${kiosk.name}.`,
        tone: 'success',
      });
    },
    [commitState, currentUser.id, pushToast, unifiedWorkLocations]
  );

  const cloneWeeklyKioskShifts = useCallback(
    async (input: WeeklyCloneShiftsInput): Promise<WeeklyCloneShiftsResult> => {
      const plan = planWeeklyKioskShiftClone({
        sourceStartYMD: input.sourceStartYMD,
        targetStartYMD: input.targetStartYMD,
        kioskIds: input.kioskIds,
        skipDayOffUsers: Boolean(input.skipDayOffUsers),
        copyNotes: Boolean(input.copyNotes),
        kiosks: unifiedWorkLocations,
        shifts: stateRef.current.kioskShifts,
        dayOffs: stateRef.current.dayOffs,
        users: stateRef.current.users,
        shiftCatalogs: stateRef.current.shiftCatalogs,
        canManageShiftForTarget: () => true,
      });
      const nowIso = new Date().toISOString();
      const newShifts: KioskShift[] = plan.toCreate.map((c) => ({
        id: makeDemoId('demo_sh'),
        kioskId: c.kioskId,
        storeId: resolveStoreIdForLocation(c.kioskId, c.storeId),
        userId: c.userId,
        workDate: c.workDate,
        shiftTemplateId: c.shiftTemplateId,
        shiftName: c.shiftName,
        startTime: c.startTime,
        endTime: c.endTime,
        earlyCheckInMinutes: c.earlyCheckInMinutes,
        lateGraceMinutes: c.lateGraceMinutes,
        status: 'scheduled',
        notes: c.notes,
        sourceType: 'scheduled',
        createdBy: currentUser.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      }));
      const ids = new Set(newShifts.map((s) => s.id));
      commitState((prev) => ({
        ...prev,
        kioskShifts: [...newShifts, ...prev.kioskShifts.filter((s) => !ids.has(s.id))],
      }));
      pushToast({
        title: 'Đã sao chép lịch tuần (Demo)',
        message: `Tạo ${newShifts.length} ca mới (bỏ qua ${plan.skippedItems.length} ca trùng/nghỉ phép).`,
        tone: 'success',
      });
      return {
        sourceCount: plan.sourceCount,
        createdCount: newShifts.length,
        skippedCount: plan.skippedItems.length,
        notifiedUsersCount: new Set(newShifts.map((s) => s.userId)).size,
        pushSentCount: 0,
        skippedCounts: plan.skippedCounts,
        skippedItems: plan.skippedItems,
      };
    },
    [commitState, currentUser.id, pushToast, unifiedWorkLocations]
  );

  const deleteKioskShift = useCallback(
    async (shiftId: string) => {
      commitState((prev) => ({
        ...prev,
        kioskShifts: prev.kioskShifts.filter((s) => s.id !== shiftId),
      }));
      pushToast({ title: 'Đã xóa ca làm (Demo)', message: 'Ca đã được gỡ khỏi lịch.', tone: 'info' });
    },
    [commitState, pushToast]
  );

  // ---------------- ATTENDANCE (QR / SELFIE / CHECKLIST) ----------------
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
      if (!isSelfAttendanceRole(sessionCapabilities.role)) {
        throw new Error('Chỉ vai trò Nhân viên mới thực hiện chấm công cá nhân.');
      }
      const shift = stateRef.current.kioskShifts.find((s) => s.id === input.shiftId);
      const kiosk = unifiedWorkLocations.find((k) => k.id === input.kioskId);
      if (!shift || !kiosk) throw new Error('Không tìm thấy ca hoặc điểm bán.');
      const now = new Date();
      const nowIso = now.toISOString();
      const gpsEval = evaluateGpsRadius({
        kioskLat: kiosk.lat,
        kioskLng: kiosk.lng,
        radiusMeters: kiosk.radiusMeters,
        userLat: input.lat,
        userLng: input.lng,
      });
      const proof = evaluateAttendanceVerification({
        expectedKioskId: kiosk.id,
        expectedQrToken: kiosk.qrToken,
        requireQrCheckIn: kiosk.requireQrCheckIn,
        scannedQrRaw: input.scannedQrRaw,
        gpsWarning: gpsEval.gpsWarning,
        photoDataUrl: input.photoDataUrl,
        note: input.note,
        manualFallback: input.manualQrFallback,
      });
      if (!proof.valid) {
        throw new Error(proof.errorMessage);
      }
      const checkInTiming = evaluateCheckInTiming({
        workDate: shift.workDate,
        startTime: shift.startTime,
        earlyCheckInMinutes: shift.earlyCheckInMinutes,
        lateGraceMinutes: shift.lateGraceMinutes,
        nowMs: now.getTime(),
      });
      const attendanceId = `${shift.id}__att`;
      const att: KioskAttendance = {
        id: attendanceId,
        shiftId: shift.id,
        kioskId: kiosk.id,
        storeId: resolveStoreIdForLocation(kiosk.id, kiosk.storeId),
        userId: currentUser.id,
        workDate: shift.workDate,
        shiftName: shift.shiftName,
        expectedStartTime: shift.startTime,
        expectedEndTime: shift.endTime,
        checkInAt: nowIso,
        checkInLat: input.lat,
        checkInLng: input.lng,
        checkInDistanceMeters: gpsEval.distanceMeters,
        checkInGpsWarning: gpsEval.gpsWarning,
        checkInStatus: checkInTiming.status,
        checkInNote: clampString(input.note || '', 500),
        checkInVerificationMethod: proof.verificationMethod,
        checkInQrMatched: proof.qrMatched,
        checkInPhotoDataUrl: input.photoDataUrl || '',
        noticeAcknowledged: input.noticeAcknowledged,
        checkOutAt: null,
        checkOutLat: null,
        checkOutLng: null,
        checkOutDistanceMeters: null,
        checkOutGpsWarning: false,
        checkOutStatus: null,
        checkOutNote: '',
        sourceType: 'kiosk_qr_gps',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const nextSubs = [...stateRef.current.kioskChecklistSubmissions];
      if (input.checklistEntries && input.checklistEntries.length > 0) {
        const resolved = resolveEffectiveChecklistItems({
          kioskId: kiosk.id,
          phase: 'opening',
          templates: stateRef.current.kioskChecklistTemplates,
        });
        const defs = resolved.items;
        const inputMap = new Map(input.checklistEntries.map((e) => [e.itemId, e]));
        const normalizedInputs: KioskChecklistSubmitInputEntry[] = defs.map((def) => {
          const raw = inputMap.get(def.id);
          const status: KioskChecklistItemOutcomeStatus = raw?.status || 'skipped';
          return {
            itemId: def.id,
            title: def.title,
            required: def.required,
            status,
            issueCategory: def.issueCategory,
            issueNote: clampString(raw?.issueNote || '', 300),
          };
        });
        const evalRes = evaluateChecklistCompletion(defs, normalizedInputs);
        if (defs.length > 0 && !evalRes.valid) {
          throw new Error(evalRes.errorMessage || 'Vui lòng hoàn tất checklist mở quầy bắt buộc.');
        }
        const subId = `${shift.id}_opening`;
        const sub: KioskChecklistSubmission = {
          id: subId,
          shiftId: shift.id,
          attendanceId,
          kioskId: kiosk.id,
          storeId: resolveStoreIdForLocation(kiosk.id, kiosk.storeId),
          phase: 'opening',
          workDate: shift.workDate,
          userId: currentUser.id,
          userUid: currentUser.linkedUid || `demo_uid_${currentUser.id}`,
          userName: currentUser.internalName,
          entries: normalizedInputs.map((e) => ({
            itemId: e.itemId,
            title: e.title,
            required: e.required,
            status: e.status,
            issueCategory: e.issueCategory,
            ...(e.issueNote ? { issueNote: e.issueNote } : {}),
          })),
          totalItems: evalRes.totalItems,
          completedCount: evalRes.completedCount,
          totalRequired: evalRes.totalRequired,
          completedRequiredCount: evalRes.completedRequiredCount,
          issueCount: evalRes.issueCount,
          submittedAt: nowIso,
          updatedAt: nowIso,
        };
        const idx = nextSubs.findIndex((s) => s.id === subId);
        if (idx >= 0) nextSubs[idx] = sub;
        else nextSubs.unshift(sub);
      }
      commitState((prev) => ({
        ...prev,
        kioskAttendances: [att, ...prev.kioskAttendances.filter((a) => a.id !== attendanceId)],
        kioskChecklistSubmissions: nextSubs,
      }));
      pushToast({
        title: 'Đã Check-in thành công (Demo)',
        message: `${shift.shiftName} · ${kiosk.name}`,
        tone: 'success',
      });
    },
    [commitState, currentUser, pushToast, sessionCapabilities.role, unifiedWorkLocations]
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
      if (!isSelfAttendanceRole(sessionCapabilities.role)) {
        throw new Error('Chỉ vai trò Nhân viên mới thực hiện chấm công cá nhân.');
      }
      const existing = stateRef.current.kioskAttendances.find((a) => a.id === input.attendanceId);
      const kiosk = unifiedWorkLocations.find((k) => k.id === input.kioskId);
      if (!existing || !kiosk) throw new Error('Không tìm thấy bản ghi check-in.');
      const now = new Date();
      const nowIso = now.toISOString();
      const gpsEval = evaluateGpsRadius({
        kioskLat: kiosk.lat,
        kioskLng: kiosk.lng,
        radiusMeters: kiosk.radiusMeters,
        userLat: input.lat,
        userLng: input.lng,
      });
      const proof = evaluateAttendanceVerification({
        expectedKioskId: kiosk.id,
        expectedQrToken: kiosk.qrToken,
        requireQrCheckIn: kiosk.requireQrCheckIn,
        scannedQrRaw: input.scannedQrRaw,
        gpsWarning: gpsEval.gpsWarning,
        photoDataUrl: input.photoDataUrl,
        note: input.note,
        manualFallback: input.manualQrFallback,
      });
      if (!proof.valid) throw new Error(proof.errorMessage);
      const checkOutTiming = evaluateCheckOutTiming({
        workDate: existing.workDate,
        startTime: existing.expectedStartTime,
        endTime: existing.expectedEndTime,
        nowMs: now.getTime(),
      });
      const nextSubs = [...stateRef.current.kioskChecklistSubmissions];
      if (input.checklistEntries && input.checklistEntries.length > 0) {
        const resolved = resolveEffectiveChecklistItems({
          kioskId: kiosk.id,
          phase: 'closing',
          templates: stateRef.current.kioskChecklistTemplates,
        });
        const defs = resolved.items;
        const inputMap = new Map(input.checklistEntries.map((e) => [e.itemId, e]));
        const normalizedInputs: KioskChecklistSubmitInputEntry[] = defs.map((def) => {
          const raw = inputMap.get(def.id);
          const status: KioskChecklistItemOutcomeStatus = raw?.status || 'skipped';
          return {
            itemId: def.id,
            title: def.title,
            required: def.required,
            status,
            issueCategory: def.issueCategory,
            issueNote: clampString(raw?.issueNote || '', 300),
          };
        });
        const evalRes = evaluateChecklistCompletion(defs, normalizedInputs);
        if (defs.length > 0 && !evalRes.valid) {
          throw new Error(evalRes.errorMessage || 'Vui lòng hoàn tất checklist đóng ca bắt buộc.');
        }
        const subId = `${existing.shiftId}_closing`;
        const sub: KioskChecklistSubmission = {
          id: subId,
          shiftId: existing.shiftId,
          attendanceId: existing.id,
          kioskId: kiosk.id,
          storeId: resolveStoreIdForLocation(kiosk.id, kiosk.storeId),
          phase: 'closing',
          workDate: existing.workDate,
          userId: currentUser.id,
          userUid: currentUser.linkedUid || `demo_uid_${currentUser.id}`,
          userName: currentUser.internalName,
          entries: normalizedInputs.map((e) => ({
            itemId: e.itemId,
            title: e.title,
            required: e.required,
            status: e.status,
            issueCategory: e.issueCategory,
            ...(e.issueNote ? { issueNote: e.issueNote } : {}),
          })),
          totalItems: evalRes.totalItems,
          completedCount: evalRes.completedCount,
          totalRequired: evalRes.totalRequired,
          completedRequiredCount: evalRes.completedRequiredCount,
          issueCount: evalRes.issueCount,
          submittedAt: nowIso,
          updatedAt: nowIso,
        };
        const idx = nextSubs.findIndex((s) => s.id === subId);
        if (idx >= 0) nextSubs[idx] = sub;
        else nextSubs.unshift(sub);
      }
      commitState((prev) => ({
        ...prev,
        kioskAttendances: prev.kioskAttendances.map((a) =>
          a.id === input.attendanceId
            ? {
                ...a,
                checkOutAt: nowIso,
                checkOutLat: input.lat,
                checkOutLng: input.lng,
                checkOutDistanceMeters: gpsEval.distanceMeters,
                checkOutGpsWarning: gpsEval.gpsWarning,
                checkOutStatus: checkOutTiming.status,
                checkOutNote: clampString(input.note || '', 500),
                checkOutVerificationMethod: proof.verificationMethod,
                checkOutQrMatched: proof.qrMatched,
                checkOutPhotoDataUrl: input.photoDataUrl || '',
                updatedAt: nowIso,
              }
            : a
        ),
        kioskChecklistSubmissions: nextSubs,
      }));
      pushToast({
        title: 'Đã Check-out ca làm (Demo)',
        message: `${existing.shiftName} · ${kiosk.name}`,
        tone: 'success',
      });
    },
    [commitState, currentUser, pushToast, sessionCapabilities.role, unifiedWorkLocations]
  );

  const checkInOpeningAssignment = useCallback(
    async (input: { assignmentId: string; lat: number | null; lng: number | null; note?: string }) => {
      if (!isSelfAttendanceRole(sessionCapabilities.role)) {
        throw new Error('Chỉ vai trò Nhân viên mới thực hiện chấm công cá nhân.');
      }
      const asg = stateRef.current.assignments.find((a) => a.id === input.assignmentId);
      if (!asg) throw new Error('Không tìm thấy phân công.');
      const nowIso = new Date().toISOString();
      const att: OpeningAttendance = {
        id: `${asg.id}__opatt`,
        openingId: asg.openingId,
        assignmentId: asg.id,
        userId: currentUser.id,
        userUid: currentUser.linkedUid || `demo_uid_${currentUser.id}`,
        userName: currentUser.internalName,
        storeId: 'unit_demo_store_cn01',
        workDate: asg.workDate,
        session: asg.session,
        shiftName: 'Khai trương',
        expectedStartTime: asg.session === 'afternoon' ? '13:00' : '07:30',
        expectedEndTime: asg.session === 'morning' ? '12:00' : '17:30',
        checkInAt: nowIso,
        checkInLat: input.lat,
        checkInLng: input.lng,
        checkInDistanceMeters: 18,
        checkInGpsWarning: false,
        checkInStatus: 'on_time',
        checkInNote: clampString(input.note || '', 300),
        checkOutAt: null,
        checkOutLat: null,
        checkOutLng: null,
        checkOutDistanceMeters: null,
        checkOutGpsWarning: false,
        checkOutStatus: null,
        checkOutNote: '',
        gpsMode: 'checked',
        sourceType: 'opening_gps',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({
        ...prev,
        openingAttendances: [att, ...prev.openingAttendances],
      }));
      pushToast({ title: 'Đã Check-in Khai trương (Demo)', message: 'Ghi nhận trong Sandbox.', tone: 'success' });
    },
    [commitState, currentUser, pushToast, sessionCapabilities.role]
  );

  const checkOutOpeningAssignment = useCallback(
    async (input: { attendanceId: string; lat: number | null; lng: number | null; note?: string }) => {
      const nowIso = new Date().toISOString();
      commitState((prev) => ({
        ...prev,
        openingAttendances: prev.openingAttendances.map((a) =>
          a.id === input.attendanceId
            ? {
                ...a,
                checkOutAt: nowIso,
                checkOutLat: input.lat,
                checkOutLng: input.lng,
                checkOutDistanceMeters: 15,
                checkOutGpsWarning: false,
                checkOutStatus: 'completed',
                checkOutNote: clampString(input.note || '', 300),
                updatedAt: nowIso,
              }
            : a
        ),
      }));
      pushToast({ title: 'Đã Check-out Khai trương (Demo)', message: 'Hoàn tất ca khai trương.', tone: 'success' });
    },
    [commitState, pushToast]
  );

  const createManualKioskAttendance = useCallback(
    async (input: KioskAttendanceManualCreateInput) => {
      const nowIso = new Date().toISOString();
      const kiosk = unifiedWorkLocations.find((k) => k.id === input.kioskId);
      const shiftId = input.shiftId || makeDemoId('demo_kshift_manual');
      const att: KioskAttendance = {
        id: makeDemoId('demo_katt'),
        shiftId,
        kioskId: input.kioskId,
        storeId: resolveStoreIdForLocation(input.kioskId, kiosk?.storeId),
        userId: input.userId,
        workDate: validateDateYMD(input.workDate),
        shiftName: input.shiftName,
        expectedStartTime: input.expectedStartTime,
        expectedEndTime: input.expectedEndTime,
        checkInAt: buildLocalDateTimestamp(input.workDate, input.checkInTime).toISOString(),
        checkInLat: null,
        checkInLng: null,
        checkInDistanceMeters: null,
        checkInGpsWarning: false,
        checkInStatus: input.checkInStatus || 'on_time',
        checkInNote: clampString(input.note, 500),
        noticeAcknowledged: true,
        checkOutAt: input.checkOutTime
          ? buildLocalDateTimestamp(input.workDate, input.checkOutTime).toISOString()
          : null,
        checkOutLat: null,
        checkOutLng: null,
        checkOutDistanceMeters: null,
        checkOutGpsWarning: false,
        checkOutStatus: input.checkOutTime ? input.checkOutStatus || 'completed' : null,
        checkOutNote: clampString(input.note, 500),
        sourceType: 'manual_manager',
        editedByUserId: currentUser.id,
        editedByName: currentUser.internalName,
        manualEditNote: input.note,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({
        ...prev,
        kioskAttendances: [att, ...prev.kioskAttendances],
      }));
      pushToast({ title: 'Đã thêm bản ghi chấm công (Demo)', message: input.shiftName, tone: 'success' });
    },
    [commitState, currentUser, pushToast, unifiedWorkLocations]
  );

  const updateManualKioskAttendance = useCallback(
    async (input: KioskAttendanceManualUpdateInput) => {
      commitState((prev) => ({
        ...prev,
        kioskAttendances: prev.kioskAttendances.map((a) =>
          a.id === input.attendanceId
            ? {
                ...a,
                checkInAt: buildLocalDateTimestamp(a.workDate, input.checkInTime).toISOString(),
                checkOutAt: input.checkOutTime
                  ? buildLocalDateTimestamp(a.workDate, input.checkOutTime).toISOString()
                  : null,
                checkInStatus: input.checkInStatus || a.checkInStatus || 'on_time',
                checkOutStatus: input.checkOutTime
                  ? input.checkOutStatus || 'completed'
                  : null,
                manualEditNote: input.note,
                editedByUserId: currentUser.id,
                editedByName: currentUser.internalName,
                updatedAt: new Date().toISOString(),
              }
            : a
        ),
      }));
      pushToast({ title: 'Đã sửa bản ghi chấm công (Demo)', message: 'Đã cập nhật trong Sandbox.', tone: 'success' });
    },
    [commitState, currentUser, pushToast]
  );

  const deleteManualKioskAttendance = useCallback(
    async (input: KioskAttendanceManualDeleteInput) => {
      commitState((prev) => ({
        ...prev,
        kioskAttendances: prev.kioskAttendances.filter((a) => a.id !== input.attendanceId),
      }));
      pushToast({ title: 'Đã xóa bản ghi chấm công (Demo)', message: 'Đã xóa khỏi phiên Sandbox.', tone: 'info' });
    },
    [commitState, pushToast]
  );

  // ---------------- ADJUSTMENTS / OVERTIME / SALARY ADVANCE ----------------
  const submitAttendanceAdjustment = useCallback(
    async (input: AttendanceAdjustmentPayloadInput) => {
      if (!isSelfAttendanceRole(sessionCapabilities.role)) {
        throw new Error('Chỉ vai trò Nhân viên mới gửi đề xuất bổ sung chấm công.');
      }
      const nowIso = new Date().toISOString();
      const kiosk = input.kioskId
        ? unifiedWorkLocations.find((k) => k.id === input.kioskId)
        : undefined;
      const storeId =
        input.storeId || (kiosk ? resolveStoreIdForLocation(kiosk.id, kiosk.storeId) : currentUser.storeId || 'unit_demo_store_cn01');
      const req: AttendanceAdjustmentRequest = {
        id: makeDemoId('demo_adj'),
        requestType: input.requestType,
        userId: currentUser.id,
        userUid: currentUser.linkedUid || `demo_uid_${currentUser.id}`,
        userName: currentUser.internalName,
        userCode: currentUser.staffCode || '',
        storeId,
        kioskId: input.kioskId || '',
        shiftId: input.shiftId || '',
        openingId: input.openingId,
        assignmentId: input.assignmentId,
        workDate: validateDateYMD(input.workDate),
        shiftName: clampString(input.shiftName, 120),
        adjustmentTarget: input.adjustmentTarget,
        proposedCheckInTime: input.proposedCheckInTime ? validateTimeHHmm(input.proposedCheckInTime) : '',
        proposedCheckOutTime: input.proposedCheckOutTime ? validateTimeHHmm(input.proposedCheckOutTime) : '',
        reason: clampString(input.reason, 500),
        status: 'pending',
        reviewedByUserId: '',
        reviewedByUid: '',
        reviewedByName: '',
        reviewedAt: null,
        reviewNote: '',
        appliedShiftId: '',
        appliedAttendanceId: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({
        ...prev,
        attendanceAdjustmentRequests: [req, ...prev.attendanceAdjustmentRequests],
      }));
      pushToast({ title: 'Đã gửi đề xuất bổ sung công (Demo)', message: req.shiftName, tone: 'success' });
    },
    [commitState, currentUser, pushToast, sessionCapabilities.role, unifiedWorkLocations]
  );

  const reviewAttendanceAdjustment = useCallback(
    async (reqId: string, decision: 'approved' | 'rejected', reviewNote = '') => {
      const nowIso = new Date().toISOString();
      commitState((prev) => ({
        ...prev,
        attendanceAdjustmentRequests: prev.attendanceAdjustmentRequests.map((r) =>
          r.id === reqId
            ? {
                ...r,
                status: decision,
                reviewedByUserId: currentUser.id,
                reviewedByUid: currentUser.linkedUid || '',
                reviewedByName: currentUser.internalName,
                reviewedAt: nowIso,
                reviewNote: clampString(reviewNote, 400),
                updatedAt: nowIso,
              }
            : r
        ),
      }));
      pushToast({
        title: decision === 'approved' ? 'Đã duyệt bổ sung công (Demo)' : 'Đã từ chối bổ sung công (Demo)',
        message: 'Trạng thái đã cập nhật trong Sandbox.',
        tone: decision === 'approved' ? 'success' : 'warning',
      });
    },
    [commitState, currentUser, pushToast]
  );

  const cancelAttendanceAdjustment = useCallback(
    async (reqId: string) => {
      commitState((prev) => ({
        ...prev,
        attendanceAdjustmentRequests: prev.attendanceAdjustmentRequests.map((r) =>
          r.id === reqId ? { ...r, status: 'cancelled', updatedAt: new Date().toISOString() } : r
        ),
      }));
    },
    [commitState]
  );

  const submitOvertimeRequest = useCallback(
    async (input: OvertimeRequestPayloadInput) => {
      const att = stateRef.current.kioskAttendances.find((a) => a.id === input.attendanceId);
      if (!att) throw new Error('Không tìm thấy bản ghi chấm công.');
      const extra = computeAttendanceExtraMinutes({
        workDate: att.workDate,
        expectedStartTime: att.expectedStartTime,
        expectedEndTime: att.expectedEndTime,
        checkInAt: att.checkInAt,
        checkOutAt: att.checkOutAt,
      });
      const nowIso = new Date().toISOString();
      const ot: OvertimeRequest = {
        id: makeDemoId('demo_ot'),
        attendanceId: att.id,
        shiftId: att.shiftId,
        storeId: att.storeId || 'unit_demo_store_cn01',
        kioskId: att.kioskId,
        userId: currentUser.id,
        userUid: currentUser.linkedUid || `demo_uid_${currentUser.id}`,
        userName: currentUser.internalName,
        userCode: currentUser.staffCode || '',
        workDate: att.workDate,
        shiftName: att.shiftName,
        expectedStartTime: att.expectedStartTime,
        expectedEndTime: att.expectedEndTime,
        earlyMinutes: extra.earlyMinutes,
        lateMinutes: extra.lateMinutes,
        scope: input.scope,
        requestedMinutes: input.requestedMinutes,
        approvedMinutes: 0,
        multiplier: null,
        reason: clampString(input.reason, 400),
        status: 'pending',
        reviewedByUserId: '',
        reviewedByUid: '',
        reviewedByName: '',
        reviewedAt: null,
        reviewNote: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({ ...prev, overtimeRequests: [ot, ...prev.overtimeRequests] }));
      pushToast({ title: 'Đã gửi đề nghị tăng ca (Demo)', message: `${input.requestedMinutes} phút`, tone: 'success' });
    },
    [commitState, currentUser, pushToast]
  );

  const reviewOvertimeRequest = useCallback(
    async (
      reqId: string,
      decision: 'approved' | 'rejected',
      options?: { approvedMinutes?: number; multiplier?: OvertimeMultiplier; reviewNote?: string }
    ) => {
      const nowIso = new Date().toISOString();
      commitState((prev) => ({
        ...prev,
        overtimeRequests: prev.overtimeRequests.map((r) =>
          r.id === reqId
            ? {
                ...r,
                status: decision,
                approvedMinutes:
                  decision === 'approved' ? options?.approvedMinutes ?? r.requestedMinutes : 0,
                multiplier:
                  decision === 'approved'
                    ? sanitizeOvertimeMultiplier(options?.multiplier ?? 1.5)
                    : null,
                reviewedByUserId: currentUser.id,
                reviewedByUid: currentUser.linkedUid || '',
                reviewedByName: currentUser.internalName,
                reviewedAt: nowIso,
                reviewNote: clampString(options?.reviewNote || '', 400),
                updatedAt: nowIso,
              }
            : r
        ),
      }));
      pushToast({
        title: decision === 'approved' ? 'Đã duyệt tăng ca (Demo)' : 'Đã từ chối tăng ca (Demo)',
        message: 'Đã cập nhật trong Sandbox.',
        tone: 'success',
      });
    },
    [commitState, currentUser, pushToast]
  );

  const cancelOvertimeRequest = useCallback(
    async (reqId: string) => {
      commitState((prev) => ({
        ...prev,
        overtimeRequests: prev.overtimeRequests.map((r) =>
          r.id === reqId ? { ...r, status: 'cancelled', updatedAt: new Date().toISOString() } : r
        ),
      }));
    },
    [commitState]
  );

  const submitSalaryAdvance = useCallback(
    async (input: SalaryAdvancePayloadInput) => {
      const amount = validateSalaryAdvanceAmount(input.amount);
      const nowIso = new Date().toISOString();
      const req: SalaryAdvanceRequest = {
        id: makeDemoId('demo_adv'),
        userId: currentUser.id,
        userUid: currentUser.linkedUid || `demo_uid_${currentUser.id}`,
        userName: currentUser.internalName,
        userCode: currentUser.staffCode || '',
        storeId: input.storeId,
        kioskId: input.kioskId || '',
        amount,
        targetMonth: validateTargetMonthYM(input.targetMonth),
        neededDate: validateDateYMD(input.neededDate),
        reason: clampString(input.reason, 400),
        status: 'pending',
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
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({
        ...prev,
        salaryAdvanceRequests: [req, ...prev.salaryAdvanceRequests],
      }));
      pushToast({ title: 'Đã gửi đề xuất ứng lương (Demo)', message: `${amount.toLocaleString('vi-VN')} đ`, tone: 'success' });
    },
    [commitState, currentUser, pushToast]
  );

  const reviewSalaryAdvance = useCallback(
    async (reqId: string, decision: 'approved' | 'rejected', reviewNote = '') => {
      const req = stateRef.current.salaryAdvanceRequests.find((r) => r.id === reqId);
      if (!req) return;
      const step = canActorReviewSalaryAdvanceStep({
        actorUid: currentUser.linkedUid || `demo_uid_${currentUser.id}`,
        actorUserId: currentUser.id,
        actorRole: sessionCapabilities.role,
        actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
        actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
        request: req,
      });
      if (!step) throw new Error('Vai trò hiện tại không có thẩm quyền duyệt bước này.');
      const nowIso = new Date().toISOString();
      commitState((prev) => ({
        ...prev,
        salaryAdvanceRequests: prev.salaryAdvanceRequests.map((r) => {
          if (r.id !== reqId) return r;
          if (decision === 'rejected') {
            return {
              ...r,
              status: 'rejected',
              reviewedByUserId: currentUser.id,
              reviewedByName: currentUser.internalName,
              reviewedAt: nowIso,
              reviewNote: clampString(reviewNote, 400),
              updatedAt: nowIso,
            };
          }
          if (step === 'stage1') {
            return {
              ...r,
              status: 'manager_approved',
              managerReviewedByUserId: currentUser.id,
              managerReviewedByName: currentUser.internalName,
              managerReviewedAt: nowIso,
              managerReviewNote: clampString(reviewNote, 400),
              updatedAt: nowIso,
            };
          }
          return {
            ...r,
            status: 'approved',
            reviewedByUserId: currentUser.id,
            reviewedByName: currentUser.internalName,
            reviewedAt: nowIso,
            reviewNote: clampString(reviewNote, 400),
            updatedAt: nowIso,
          };
        }),
      }));
      pushToast({
        title: decision === 'approved' ? 'Đã duyệt ứng lương (Demo)' : 'Đã từ chối ứng lương (Demo)',
        message: 'Trạng thái đã chuyển tiếp theo đúng luồng 2 cấp.',
        tone: 'success',
      });
    },
    [commitState, currentUser, pushToast, sessionCapabilities]
  );

  const markSalaryAdvanceDisbursed = useCallback(
    async (reqId: string, disbursementNote = '') => {
      const nowIso = new Date().toISOString();
      commitState((prev) => ({
        ...prev,
        salaryAdvanceRequests: prev.salaryAdvanceRequests.map((r) =>
          r.id === reqId
            ? {
                ...r,
                status: 'disbursed',
                disbursedByUserId: currentUser.id,
                disbursedByName: currentUser.internalName,
                disbursedAt: nowIso,
                disbursementNote: clampString(disbursementNote, 400),
                updatedAt: nowIso,
              }
            : r
        ),
      }));
      pushToast({ title: 'Đã xác nhận chi tiền ứng lương (Demo)', message: 'Đã cập nhật trong Sandbox.', tone: 'success' });
    },
    [commitState, currentUser, pushToast]
  );

  const cancelSalaryAdvance = useCallback(
    async (reqId: string) => {
      commitState((prev) => ({
        ...prev,
        salaryAdvanceRequests: prev.salaryAdvanceRequests.map((r) =>
          r.id === reqId ? { ...r, status: 'cancelled', updatedAt: new Date().toISOString() } : r
        ),
      }));
    },
    [commitState]
  );

  // ---------------- PAYROLL ----------------
  const savePayrollStandardDays = useCallback(
    async (input: { scopeKey: string; year: number; months: Record<string, number> }) => {
      if (!canManagePayrollConfigRole(sessionCapabilities.role)) {
        throw new Error('Vai trò hiện tại không có quyền cấu hình công chuẩn.');
      }
      const id = `${input.scopeKey}_${input.year}`;
      const nowIso = new Date().toISOString();
      const item: PayrollStandardDaysConfig = {
        id,
        scopeKey: input.scopeKey,
        year: input.year,
        months: normalizeStandardWorkDaysMap(input.year, input.months),
        updatedByUserId: currentUser.id,
        updatedByUid: currentUser.linkedUid || '',
        updatedByName: currentUser.internalName,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({
        ...prev,
        payrollStandardDays: [item, ...prev.payrollStandardDays.filter((p) => p.id !== id)],
      }));
      pushToast({ title: 'Đã lưu ngày công chuẩn (Demo)', message: `Năm ${input.year}`, tone: 'success' });
    },
    [commitState, currentUser, pushToast, sessionCapabilities.role]
  );

  const saveStaffPayrollRate = useCallback(
    async (input: {
      userId: string;
      shiftRates: PayrollShiftRateSlot[];
      hourlyRateVnd?: number;
      note: string;
    }) => {
      const target = stateRef.current.users.find((u) => u.id === input.userId);
      if (!target) return;
      const nowIso = new Date().toISOString();
      const rateDoc: StaffPayrollRateConfig = {
        id: input.userId,
        userId: input.userId,
        userName: target.internalName,
        storeId: target.storeId || '',
        shiftRates: sanitizePayrollShiftRates(input.shiftRates),
        hourlyRateVnd: input.hourlyRateVnd || 0,
        note: clampString(input.note, 300),
        updatedByUserId: currentUser.id,
        updatedByUid: currentUser.linkedUid || '',
        updatedByName: currentUser.internalName,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({
        ...prev,
        staffPayrollRates: [rateDoc, ...prev.staffPayrollRates.filter((r) => r.id !== input.userId)],
      }));
      pushToast({ title: 'Đã lưu đơn giá lương (Demo)', message: target.internalName, tone: 'success' });
    },
    [commitState, currentUser, pushToast]
  );

  const savePayrollEntry = useCallback(
    async (input: PayrollAdjustmentEntryInput) => {
      const target = stateRef.current.users.find((u) => u.id === input.userId);
      if (!target) return;
      const nowIso = new Date().toISOString();
      const id = input.id || makeDemoId('demo_pay_entry');
      const entry: PayrollAdjustmentEntry = {
        id,
        kind: input.kind,
        userId: input.userId,
        userName: target.internalName,
        userCode: target.staffCode || '',
        storeId: input.storeId || target.storeId || '',
        title: clampString(input.title, 120),
        amount: validatePayrollAmount(input.amount),
        recurrence: input.recurrence,
        targetMonth: validateTargetMonthYM(input.targetMonth),
        isActive: input.isActive,
        note: clampString(input.note, 300),
        createdByUserId: currentUser.id,
        createdByUid: currentUser.linkedUid || '',
        createdByName: currentUser.internalName,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({
        ...prev,
        payrollEntries: [entry, ...prev.payrollEntries.filter((e) => e.id !== id)],
      }));
      pushToast({ title: 'Đã lưu khoản phụ cấp/thưởng/khấu trừ (Demo)', message: entry.title, tone: 'success' });
    },
    [commitState, currentUser, pushToast]
  );

  const deletePayrollEntry = useCallback(
    async (entryId: string) => {
      commitState((prev) => ({
        ...prev,
        payrollEntries: prev.payrollEntries.filter((e) => e.id !== entryId),
      }));
    },
    [commitState]
  );

  const closePayrollPeriod = useCallback(
    async (input: { targetMonth: string; storeIds: string[]; closingNote?: string }) => {
      const targetMonth = validateTargetMonthYM(input.targetMonth);
      const nowIso = new Date().toISOString();
      const s = stateRef.current;
      const nextPeriods = [...s.payrollPeriods];
      const nextPayslips = [...s.officialPayslips];

      for (const rawStoreId of input.storeIds) {
        const storeId = normalizePayrollPeriodStoreId(rawStoreId);
        if (
          !canActorClosePayrollPeriod({
            actorRole: sessionCapabilities.role,
            actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
            actorStoreId: currentUser.storeId,
            storeId,
          })
        ) {
          throw new Error('Không có quyền chốt kỳ lương cho đơn vị này.');
        }
        const preview = computePayrollClosingPreview({
          targetMonth,
          storeId,
          actorUserId: currentUser.id,
          actorUid: currentUser.linkedUid || '',
          actorRole: sessionCapabilities.role,
          actorStoreId: currentUser.storeId,
          actorDepartment: currentUser.department,
          actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
          actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
          users: s.users,
          stores: s.stores,
          kiosks: unifiedWorkLocations,
          shifts: s.kioskShifts,
          attendances: s.kioskAttendances,
          overtimeRequests: s.overtimeRequests,
          openings: s.openings,
          assignments: s.assignments,
          openingAttendances: s.openingAttendances,
          standardDaysConfigs: s.payrollStandardDays,
          staffPayrollRates: s.staffPayrollRates,
          payrollEntries: s.payrollEntries,
          salaryAdvanceRequests: s.salaryAdvanceRequests,
          payrollPeriods: nextPeriods,
        });
        const periodKey = buildPayrollPeriodKey(targetMonth, storeId);
        const existingPeriod = nextPeriods.find((p) => p.id === periodKey);
        const nextRev = (existingPeriod?.revision || 0) + 1;
        const previewWithRev = { ...preview, nextRevision: nextRev };
        const periodDoc: PayrollPeriod = {
          id: periodKey,
          periodKey,
          targetMonth,
          storeId: preview.storeId,
          storeName: preview.storeName || storeId,
          status: 'locked',
          revision: nextRev,
          staffCount: preview.staffCount,
          totalNetPayVnd: preview.totalNetPayVnd,
          closingNote: clampString(input.closingNote || '', 400),
          closedByUserId: currentUser.id,
          closedByUid: currentUser.linkedUid || '',
          closedByName: currentUser.internalName,
          closedAt: nowIso,
          reopenReason: '',
          reopenedByUserId: '',
          reopenedByUid: '',
          reopenedByName: '',
          reopenedAt: null,
          createdAt: existingPeriod?.createdAt || nowIso,
          updatedAt: nowIso,
        };
        const pIdx = nextPeriods.findIndex((p) => p.id === periodKey);
        if (pIdx >= 0) nextPeriods[pIdx] = periodDoc;
        else nextPeriods.unshift(periodDoc);

        const snaps = buildOfficialPayslipSnapshots({
          preview: previewWithRev,
          kiosks: unifiedWorkLocations,
          stores: s.stores,
          openings: s.openings,
        });
        for (const snap of snaps) {
          const payslipDoc: OfficialPayslip = {
            id: snap.id,
            payslipKey: snap.payslipKey,
            periodKey: snap.periodKey,
            targetMonth: snap.targetMonth,
            storeId: snap.storeId,
            storeName: periodDoc.storeName,
            userId: snap.userId,
            userUid: snap.userUid,
            userName: snap.userName,
            userCode: snap.userCode,
            role: snap.role,
            revision: nextRev,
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
            closedByName: currentUser.internalName,
            closedAt: nowIso,
            updatedAt: nowIso,
          };
          const idx = nextPayslips.findIndex((p) => p.id === payslipDoc.id);
          if (idx >= 0) nextPayslips[idx] = payslipDoc;
          else nextPayslips.unshift(payslipDoc);
        }
      }
      commitState((prev) => ({
        ...prev,
        payrollPeriods: nextPeriods,
        officialPayslips: nextPayslips,
      }));
      pushToast({ title: 'Đã chốt kỳ lương chính thức (Demo)', message: `Tháng ${targetMonth}`, tone: 'success' });
    },
    [commitState, currentUser, pushToast, sessionCapabilities, unifiedWorkLocations]
  );

  const reopenPayrollPeriod = useCallback(
    async (input: { targetMonth: string; storeId: string; reopenReason: string }) => {
      const targetMonth = validateTargetMonthYM(input.targetMonth);
      const storeId = normalizePayrollPeriodStoreId(input.storeId);
      const periodKey = buildPayrollPeriodKey(targetMonth, storeId);
      const nowIso = new Date().toISOString();
      commitState((prev) => ({
        ...prev,
        payrollPeriods: prev.payrollPeriods.map((p) =>
          p.id === periodKey
            ? {
                ...p,
                status: 'reopened',
                reopenReason: clampString(input.reopenReason, 400),
                reopenedByUserId: currentUser.id,
                reopenedByName: currentUser.internalName,
                reopenedAt: nowIso,
                updatedAt: nowIso,
              }
            : p
        ),
        officialPayslips: prev.officialPayslips.map((ps) =>
          ps.periodKey === periodKey ? { ...ps, periodStatus: 'superseded', updatedAt: nowIso } : ps
        ),
      }));
      pushToast({ title: 'Đã mở khóa kỳ lương (Demo)', message: `Tháng ${targetMonth}`, tone: 'warning' });
    },
    [commitState, currentUser, pushToast]
  );

  const acknowledgeOfficialPayslip = useCallback(
    async (input: { payslipId: string; status: 'confirmed' | 'disputed'; note?: string }) => {
      const nowIso = new Date().toISOString();
      commitState((prev) => ({
        ...prev,
        officialPayslips: prev.officialPayslips.map((ps) =>
          ps.id === input.payslipId
            ? {
                ...ps,
                staffAckStatus: input.status,
                staffAckNote: clampString(input.note || '', 400),
                staffAckAt: nowIso,
                updatedAt: nowIso,
              }
            : ps
        ),
      }));
      pushToast({
        title: input.status === 'confirmed' ? 'Đã xác nhận phiếu lương (Demo)' : 'Đã gửi thắc mắc phiếu lương (Demo)',
        message: 'Đã lưu trong phiên Sandbox.',
        tone: 'success',
      });
    },
    [commitState, pushToast]
  );

  const resolveOfficialPayslipDispute = useCallback(
    async (input: { payslipId: string; resolutionNote: string }) => {
      const nowIso = new Date().toISOString();
      commitState((prev) => ({
        ...prev,
        officialPayslips: prev.officialPayslips.map((ps) =>
          ps.id === input.payslipId
            ? {
                ...ps,
                managerResolutionNote: clampString(input.resolutionNote, 400),
                resolvedByUserId: currentUser.id,
                resolvedByName: currentUser.internalName,
                resolvedAt: nowIso,
                updatedAt: nowIso,
              }
            : ps
        ),
      }));
      pushToast({ title: 'Đã phản hồi đối chiếu lương (Demo)', message: 'Đã cập nhật trong Sandbox.', tone: 'success' });
    },
    [commitState, currentUser, pushToast]
  );

  // ---------------- FEEDBACK / SWAP / CHECKLIST ----------------
  const createKioskFeedback = useCallback(
    async (input: KioskFeedbackPayloadInput) => {
      const nowIso = new Date().toISOString();
      const fb: KioskFeedback = {
        id: makeDemoId('demo_fb'),
        kioskId: input.kioskId,
        userId: currentUser.id,
        workDate: validateDateYMD(input.workDate),
        category: input.category,
        priority: input.priority,
        title: clampString(input.title, 160),
        description: clampString(input.description, 1000),
        status: 'open',
        resolutionNote: '',
        resolvedByUserId: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({ ...prev, kioskFeedbacks: [fb, ...prev.kioskFeedbacks] }));
      pushToast({ title: 'Đã gửi phản hồi điểm bán (Demo)', message: fb.title, tone: 'success' });
    },
    [commitState, currentUser.id, pushToast]
  );

  const updateKioskFeedbackStatus = useCallback(
    async (input: { feedbackId: string; status: KioskFeedbackStatus; resolutionNote: string }) => {
      const nowIso = new Date().toISOString();
      commitState((prev) => ({
        ...prev,
        kioskFeedbacks: prev.kioskFeedbacks.map((f) =>
          f.id === input.feedbackId
            ? {
                ...f,
                status: input.status,
                resolutionNote: clampString(input.resolutionNote, 600),
                resolvedByUserId: currentUser.id,
                updatedAt: nowIso,
              }
            : f
        ),
      }));
      pushToast({ title: 'Đã cập nhật xử lý phản hồi (Demo)', message: 'Đã lưu trong Sandbox.', tone: 'success' });
    },
    [commitState, currentUser.id, pushToast]
  );

  const createKioskShiftSwap = useCallback(
    async (input: KioskShiftSwapPayloadInput) => {
      const src = stateRef.current.kioskShifts.find((s) => s.id === input.sourceShiftId);
      const targetUser = stateRef.current.users.find((u) => u.id === input.targetUserId);
      if (!src || !targetUser) throw new Error('Không tìm thấy ca hoặc đồng nghiệp.');
      const tgt = input.targetShiftId
        ? stateRef.current.kioskShifts.find((s) => s.id === input.targetShiftId)
        : undefined;
      const nowIso = new Date().toISOString();
      const sw: KioskShiftSwapRequest = {
        id: makeDemoId('demo_swap'),
        swapMode: input.swapMode,
        workDate: src.workDate,
        storeId: src.storeId || '',
        kioskId: src.kioskId,
        sourceShiftId: src.id,
        sourceShiftName: src.shiftName,
        sourceStartTime: src.startTime,
        sourceEndTime: src.endTime,
        targetShiftId: tgt?.id || '',
        targetWorkDate: tgt?.workDate || '',
        targetKioskId: tgt?.kioskId || '',
        targetShiftName: tgt?.shiftName || '',
        targetStartTime: tgt?.startTime || '',
        targetEndTime: tgt?.endTime || '',
        requesterUserId: currentUser.id,
        requesterUid: currentUser.linkedUid || '',
        requesterName: currentUser.internalName,
        targetUserId: targetUser.id,
        targetUid: targetUser.linkedUid || '',
        targetName: targetUser.internalName,
        reason: clampString(input.reason, 400),
        status: 'pending_peer',
        peerNote: '',
        peerRespondedAt: null,
        reviewedByUserId: '',
        reviewedByUid: '',
        reviewedByName: '',
        reviewedAt: null,
        reviewNote: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({ ...prev, kioskShiftSwaps: [sw, ...prev.kioskShiftSwaps] }));
      pushToast({ title: 'Đã gửi đề nghị đổi/nhường ca (Demo)', message: `Tới ${targetUser.internalName}`, tone: 'success' });
    },
    [commitState, currentUser, pushToast]
  );

  const respondKioskShiftSwap = useCallback(
    async (swapId: string, decision: 'accept' | 'reject', peerNote = '') => {
      const nowIso = new Date().toISOString();
      commitState((prev) => ({
        ...prev,
        kioskShiftSwaps: prev.kioskShiftSwaps.map((s) =>
          s.id === swapId
            ? {
                ...s,
                status: decision === 'accept' ? 'pending_manager' : 'rejected',
                peerNote: clampString(peerNote, 300),
                peerRespondedAt: nowIso,
                updatedAt: nowIso,
              }
            : s
        ),
      }));
      pushToast({
        title: decision === 'accept' ? 'Đã đồng ý đổi ca (Demo)' : 'Đã từ chối đổi ca (Demo)',
        message: decision === 'accept' ? 'Phiếu chuyển sang Chờ quản lý duyệt.' : 'Đã lưu trạng thái.',
        tone: 'success',
      });
    },
    [commitState, pushToast]
  );

  const cancelKioskShiftSwap = useCallback(
    async (swapId: string) => {
      commitState((prev) => ({
        ...prev,
        kioskShiftSwaps: prev.kioskShiftSwaps.map((s) =>
          s.id === swapId ? { ...s, status: 'cancelled', updatedAt: new Date().toISOString() } : s
        ),
      }));
    },
    [commitState]
  );

  const reviewKioskShiftSwap = useCallback(
    async (swapId: string, decision: 'approved' | 'rejected', reviewNote = '') => {
      const nowIso = new Date().toISOString();
      commitState((prev) => {
        const swap = prev.kioskShiftSwaps.find((s) => s.id === swapId);
        let nextShifts = prev.kioskShifts;
        if (swap && decision === 'approved') {
          nextShifts = prev.kioskShifts.map((sh) => {
            if (sh.id === swap.sourceShiftId) {
              return { ...sh, userId: swap.targetUserId, updatedAt: nowIso };
            }
            if (swap.swapMode === 'two_way_swap' && swap.targetShiftId && sh.id === swap.targetShiftId) {
              return { ...sh, userId: swap.requesterUserId, updatedAt: nowIso };
            }
            return sh;
          });
        }
        return {
          ...prev,
          kioskShifts: nextShifts,
          kioskShiftSwaps: prev.kioskShiftSwaps.map((s) =>
            s.id === swapId
              ? {
                  ...s,
                  status: decision,
                  reviewedByUserId: currentUser.id,
                  reviewedByName: currentUser.internalName,
                  reviewedAt: nowIso,
                  reviewNote: clampString(reviewNote, 400),
                  updatedAt: nowIso,
                }
              : s
          ),
        };
      });
      pushToast({
        title: decision === 'approved' ? 'Đã duyệt đổi ca & cập nhật lịch (Demo)' : 'Đã từ chối đổi ca (Demo)',
        message: 'Lịch ca làm việc đã được cập nhật trong Sandbox.',
        tone: 'success',
      });
    },
    [commitState, currentUser, pushToast]
  );

  const saveKioskChecklistTemplate = useCallback(
    async (input: KioskChecklistTemplateInput) => {
      const isGlobal = !input.kioskId || input.kioskId === 'global';
      const id = isGlobal ? 'global' : input.kioskId!;
      const nowIso = new Date().toISOString();
      const tpl: KioskChecklistTemplate = {
        id,
        scopeType: isGlobal ? 'global' : 'kiosk',
        kioskId: isGlobal ? '' : id,
        useGlobalDefault: Boolean(input.useGlobalDefault),
        openingItems: sanitizeChecklistItemsSafe(input.openingItems),
        closingItems: sanitizeChecklistItemsSafe(input.closingItems),
        updatedByUserId: currentUser.id,
        updatedByUid: currentUser.linkedUid || '',
        updatedByName: currentUser.internalName,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({
        ...prev,
        kioskChecklistTemplates: [
          tpl,
          ...prev.kioskChecklistTemplates.filter((t) => t.id !== id),
        ],
      }));
      pushToast({ title: 'Đã lưu mẫu Checklist (Demo)', message: isGlobal ? 'Mẫu toàn chuỗi' : 'Mẫu theo điểm bán', tone: 'success' });
    },
    [commitState, currentUser, pushToast]
  );

  // ---------------- CHAT & BROADCASTS ----------------
  const openOrCreateDirectConversation = useCallback(
    async (targetUserId: string): Promise<ChatConversation> => {
      const pairKey = buildDirectPairKey(currentUser.id, targetUserId);
      const existing = stateRef.current.chatConversations.find(
        (c) => c.kind === 'direct' && c.directPairKey === pairKey
      );
      if (existing) return existing;
      const peer = stateRef.current.users.find((u) => u.id === targetUserId);
      if (!peer) throw new Error('Không tìm thấy nhân sự.');
      const nowIso = new Date().toISOString();
      const conv: ChatConversation = {
        id: buildDirectConversationId(currentUser.id, targetUserId),
        kind: 'direct',
        directPairKey: pairKey,
        title: peer.internalName,
        scopeType: 'general',
        scopeStoreId: '',
        scopeKioskId: '',
        memberIds: [currentUser.id, peer.id],
        memberUids: [
          currentUser.linkedUid || `demo_uid_${currentUser.id}`,
          peer.linkedUid || `demo_uid_${peer.id}`,
        ],
        adminUserIds: [],
        adminUids: [],
        createdByUserId: currentUser.id,
        createdByUid: currentUser.linkedUid || '',
        lastMessageId: '',
        lastMessageType: 'text',
        lastMessagePreview: '',
        lastSenderUserId: '',
        lastSenderName: '',
        lastMessageAt: nowIso,
        pinnedMessageId: '',
        pinnedMessagePreview: '',
        pinnedSenderName: '',
        pinnedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({
        ...prev,
        chatConversations: [conv, ...prev.chatConversations],
      }));
      return conv;
    },
    [commitState, currentUser]
  );

  const createGroupConversation = useCallback(
    async (input: CreateGroupConversationInput): Promise<ChatConversation> => {
      const nowIso = new Date().toISOString();
      const members = Array.from(new Set([currentUser.id, ...(input.memberIds || [])]));
      const conv: ChatConversation = {
        id: makeDemoId('demo_conv'),
        kind: 'group',
        channelMode: normalizeChatChannelMode(input.channelMode),
        avatarDataUrl: input.avatarDataUrl || '',
        directPairKey: '',
        title: clampString(input.title, 80),
        scopeType: input.scopeType || 'general',
        scopeStoreId: input.scopeStoreId || '',
        scopeKioskId: input.scopeKioskId || '',
        memberIds: members,
        memberUids: members.map(
          (id) => stateRef.current.users.find((u) => u.id === id)?.linkedUid || `demo_uid_${id}`
        ),
        adminUserIds: [currentUser.id, ...(input.adminUserIds || [])],
        adminUids: [currentUser.linkedUid || `demo_uid_${currentUser.id}`],
        createdByUserId: currentUser.id,
        createdByUid: currentUser.linkedUid || '',
        lastMessageId: '',
        lastMessageType: 'system',
        lastMessagePreview: 'Nhóm vừa được tạo (Demo)',
        lastSenderUserId: currentUser.id,
        lastSenderName: currentUser.internalName,
        lastMessageAt: nowIso,
        pinnedMessageId: '',
        pinnedMessagePreview: '',
        pinnedSenderName: '',
        pinnedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({
        ...prev,
        chatConversations: [conv, ...prev.chatConversations],
      }));
      return conv;
    },
    [commitState, currentUser]
  );

  const updateGroupConversation = useCallback(
    async (input: {
      conversationId: string;
      title: string;
      avatarDataUrl?: string;
      memberIds: string[];
      adminUserIds: string[];
    }) => {
      commitState((prev) => ({
        ...prev,
        chatConversations: prev.chatConversations.map((c) =>
          c.id === input.conversationId
            ? {
                ...c,
                title: input.title,
                avatarDataUrl: input.avatarDataUrl ?? c.avatarDataUrl,
                memberIds: input.memberIds,
                adminUserIds: input.adminUserIds,
                updatedAt: new Date().toISOString(),
              }
            : c
        ),
      }));
    },
    [commitState]
  );

  const sendChatMessage = useCallback(
    async (input: SendChatMessageInput) => {
      const nowIso = new Date().toISOString();
      const msg: ChatMessage = {
        id: makeDemoId('demo_msg'),
        conversationId: input.conversationId,
        senderUserId: currentUser.id,
        senderUid: currentUser.linkedUid || `demo_uid_${currentUser.id}`,
        senderName: currentUser.internalName,
        senderRole: sessionCapabilities.role,
        messageType: input.imageDataUrl && !input.body?.trim() ? 'image' : 'text',
        body: clampString(input.body || '', 2000),
        imageDataUrl: input.imageDataUrl || '',
        replyToMessageId: input.replyToMessageId || '',
        replyToSenderName: input.replyToSenderName || '',
        replyToPreview: input.replyToPreview || '',
        isPinned: false,
        pinnedByUserId: '',
        pinnedByName: '',
        pinnedAt: null,
        isDeleted: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({
        ...prev,
        chatMessages: [...prev.chatMessages, msg],
        chatConversations: prev.chatConversations.map((c) =>
          c.id === input.conversationId
            ? {
                ...c,
                lastMessageId: msg.id,
                lastMessageType: msg.messageType,
                lastMessagePreview: msg.body || 'Đã gửi hình ảnh',
                lastSenderUserId: currentUser.id,
                lastSenderName: currentUser.internalName,
                lastMessageAt: nowIso,
                updatedAt: nowIso,
              }
            : c
        ),
      }));
    },
    [commitState, currentUser, sessionCapabilities.role]
  );

  const togglePinChatMessage = useCallback(
    async (convId: string, message: ChatMessage) => {
      const nextPinned = !message.isPinned;
      const nowIso = new Date().toISOString();
      commitState((prev) => ({
        ...prev,
        chatMessages: prev.chatMessages.map((m) =>
          m.id === message.id
            ? {
                ...m,
                isPinned: nextPinned,
                pinnedByUserId: nextPinned ? currentUser.id : '',
                pinnedByName: nextPinned ? currentUser.internalName : '',
                pinnedAt: nextPinned ? nowIso : null,
              }
            : m
        ),
        chatConversations: prev.chatConversations.map((c) =>
          c.id === convId
            ? {
                ...c,
                pinnedMessageId: nextPinned ? message.id : '',
                pinnedMessagePreview: nextPinned ? message.body : '',
                pinnedSenderName: nextPinned ? message.senderName : '',
                pinnedAt: nextPinned ? nowIso : null,
              }
            : c
        ),
      }));
    },
    [commitState, currentUser]
  );

  const recallChatMessage = useCallback(
    async (_convId: string, messageId: string) => {
      commitState((prev) => ({
        ...prev,
        chatMessages: prev.chatMessages.map((m) =>
          m.id === messageId
            ? { ...m, isDeleted: true, body: '', imageDataUrl: '', updatedAt: new Date().toISOString() }
            : m
        ),
      }));
    },
    [commitState]
  );

  const createChatBroadcast = useCallback(
    async (input: CreateChatBroadcastInput): Promise<ChatBroadcast> => {
      if (
        !canActorSendChatBroadcast({
          actorRole: sessionCapabilities.role,
          actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
          actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
          actorDepartment: currentUser.department,
          category: input.category,
          targetScope: input.targetScope,
          targetStoreId: input.targetStoreId,
          targetKioskId: input.targetKioskId,
          targetDepartment: input.targetDepartment,
          kiosks: unifiedWorkLocations,
        })
      ) {
        throw new Error('Vai trò hiện tại không có quyền phát thông báo nội bộ.');
      }
      const nowIso = new Date().toISOString();
      const bc: ChatBroadcast = {
        id: makeDemoId('demo_bc'),
        category: input.category,
        targetScope: input.targetScope,
        targetStoreId: input.targetStoreId || '',
        targetStoreName: '',
        targetKioskId: input.targetKioskId || '',
        targetKioskName: '',
        targetDepartment: input.targetDepartment || '',
        priority: input.priority,
        title: clampString(input.title, 160),
        body: clampString(input.body, 2000),
        imageDataUrl: input.imageDataUrl || '',
        isPinned: Boolean(input.isPinned),
        senderUserId: currentUser.id,
        senderUid: currentUser.linkedUid || '',
        senderName: currentUser.internalName,
        senderRole: sessionCapabilities.role,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitState((prev) => ({ ...prev, chatBroadcasts: [bc, ...prev.chatBroadcasts] }));
      pushToast({ title: 'Đã phát bảng tin nội bộ (Demo)', message: bc.title, tone: 'success' });
      return bc;
    },
    [
      commitState,
      currentUser,
      pushToast,
      sessionCapabilities.assignedKioskIds,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.role,
      unifiedWorkLocations,
    ]
  );

  const togglePinChatBroadcast = useCallback(
    async (broadcastId: string, isPinned: boolean) => {
      commitState((prev) => ({
        ...prev,
        chatBroadcasts: prev.chatBroadcasts.map((b) =>
          b.id === broadcastId ? { ...b, isPinned } : b
        ),
      }));
    },
    [commitState]
  );

  const upsertLocalChatState = useCallback(
    (
      targetType: 'conversation' | 'broadcast_inbox',
      targetId: string,
      patch: { markRead?: boolean; isMuted?: boolean; addAckId?: string }
    ) => {
      const uid = currentUser.linkedUid || `demo_uid_${currentUser.id}`;
      const docId = buildUserChatStateDocId(uid, targetType, targetId);
      const nowIso = new Date().toISOString();
      commitState((prev) => {
        const idx = prev.userChatStates.findIndex((s) => s.id === docId);
        const existing: UserChatState =
          idx >= 0
            ? prev.userChatStates[idx]
            : {
                id: docId,
                uid,
                userId: currentUser.id,
                targetType,
                targetId,
                lastReadAt: null,
                isMuted: false,
                acknowledgedIds: [],
                updatedAt: nowIso,
              };
        const updated: UserChatState = {
          ...existing,
          lastReadAt: patch.markRead ? nowIso : existing.lastReadAt,
          isMuted: patch.isMuted !== undefined ? patch.isMuted : existing.isMuted,
          acknowledgedIds: patch.addAckId
            ? Array.from(new Set([...existing.acknowledgedIds, patch.addAckId]))
            : existing.acknowledgedIds,
          updatedAt: nowIso,
        };
        const nextList = [...prev.userChatStates];
        if (idx >= 0) nextList[idx] = updated;
        else nextList.push(updated);
        return { ...prev, userChatStates: nextList };
      });
    },
    [commitState, currentUser]
  );

  const markConversationRead = useCallback(
    async (convId: string) => {
      upsertLocalChatState('conversation', convId, { markRead: true });
    },
    [upsertLocalChatState]
  );

  const toggleMuteConversation = useCallback(
    async (convId: string): Promise<boolean> => {
      const uid = currentUser.linkedUid || `demo_uid_${currentUser.id}`;
      const docId = buildUserChatStateDocId(uid, 'conversation', convId);
      const existing = stateRef.current.userChatStates.find((s) => s.id === docId);
      const next = !existing?.isMuted;
      upsertLocalChatState('conversation', convId, { isMuted: next });
      return next;
    },
    [currentUser, upsertLocalChatState]
  );

  const markBroadcastsRead = useCallback(async () => {
    upsertLocalChatState('broadcast_inbox', 'global', { markRead: true });
  }, [upsertLocalChatState]);

  const acknowledgeBroadcast = useCallback(
    async (broadcastId: string) => {
      upsertLocalChatState('broadcast_inbox', 'global', {
        addAckId: broadcastId,
        markRead: true,
      });
    },
    [upsertLocalChatState]
  );

  const toggleMuteBroadcastInbox = useCallback(async (): Promise<boolean> => {
    const uid = currentUser.linkedUid || `demo_uid_${currentUser.id}`;
    const docId = buildUserChatStateDocId(uid, 'broadcast_inbox', 'global');
    const existing = stateRef.current.userChatStates.find((s) => s.id === docId);
    const next = !existing?.isMuted;
    upsertLocalChatState('broadcast_inbox', 'global', { isMuted: next });
    return next;
  }, [currentUser, upsertLocalChatState]);

  const exportBackupJson = useCallback((): BackupPayload => {
    const s = stateRef.current;
    return {
      version: 3,
      exportedAt: new Date().toISOString(),
      users: s.users,
      openings: s.openings,
      assignments: s.assignments,
      notifications: s.notifications,
      dayOffs: s.dayOffs,
      stores: s.stores,
      takeawayKiosks: s.takeawayKiosks,
      kioskShifts: s.kioskShifts,
      kioskAttendances: s.kioskAttendances,
      openingAttendances: s.openingAttendances,
      kioskFeedbacks: s.kioskFeedbacks,
      kioskShiftSwaps: s.kioskShiftSwaps,
      kioskChecklistTemplates: s.kioskChecklistTemplates,
      kioskChecklistSubmissions: s.kioskChecklistSubmissions,
      staffCodeConfig: s.staffCodeConfig,
      attendanceAdjustmentRequests: s.attendanceAdjustmentRequests,
      overtimeRequests: s.overtimeRequests,
      salaryAdvanceRequests: s.salaryAdvanceRequests,
      payrollStandardDays: s.payrollStandardDays,
      staffPayrollRates: s.staffPayrollRates,
      payrollAdjustmentEntries: s.payrollEntries,
      payrollPeriods: s.payrollPeriods,
      officialPayslips: s.officialPayslips,
      shiftCatalogs: s.shiftCatalogs,
      jobTitles: s.jobTitles,
      leaveTypes: s.leaveTypes,
    };
  }, []);

  const importBackupJson = useCallback(
    async (_payload: BackupPayload) => {
      pushToast({
        title: 'Chế độ Demo không ghi đè sao lưu',
        message: 'Bạn có thể xuất file JSON mẫu hoặc bấm Đặt lại dữ liệu mẫu.',
        tone: 'info',
      });
    },
    [pushToast]
  );

  const noopVoid = useCallback(() => {}, []);
  const noopSetRoleSim = useCallback((_cfg: AdminRoleSimulationConfig | null) => {}, []);
  const noopScopes = useCallback((_next: Partial<ActiveSyncScopes>) => {}, []);

  return {
    isDemoMode: true,
    demoSession,
    demoActiveRole,
    setDemoActiveRole,
    resetDemoSandboxData,
    firebaseUser: null,
    authGateState: 'ready',
    sessionCapabilities,
    realSessionCapabilities: sessionCapabilities,
    isRoleSimulationActive: false,
    roleSimulation: null,
    setRoleSimulation: noopSetRoleSim,
    resetRoleSimulation: noopVoid,
    activeTeamUids: [],
    setAdminDirectoryActive: noopVoid,
    setActiveSyncScopes: noopScopes,
    adminUsers,
    joinRequestStatus: 'none',
    joinRequests: [],
    auditLogs: sandboxState.auditLogs,
    auditTimeframe,
    setAuditTimeframe,
    auditHasMore: false,
    auditLoadingMore: false,
    fetchScopedAuditLogs,
    loadMoreOlderAuditLogs,
    notificationsHasMore: false,
    notificationsLoadingMore: false,
    loadMoreNotifications,
    chatMessagesHasMore: false,
    chatMessagesLoadingMore: false,
    loadOlderChatMessages,
    currentUser,
    snapshot,
    stores: sandboxState.stores,
    shiftCatalogs: sandboxState.shiftCatalogs,
    jobTitles: sandboxState.jobTitles,
    leaveTypes: sandboxState.leaveTypes,
    takeawayKiosks: sandboxState.takeawayKiosks,
    unifiedWorkLocations,
    kioskShifts: sandboxState.kioskShifts,
    kioskAttendances: sandboxState.kioskAttendances,
    openingAttendances: sandboxState.openingAttendances,
    kioskFeedbacks: sandboxState.kioskFeedbacks,
    staffCodeConfig: sandboxState.staffCodeConfig,
    attendanceAdjustmentRequests: sandboxState.attendanceAdjustmentRequests,
    overtimeRequests: sandboxState.overtimeRequests,
    shiftAvailabilities: sandboxState.shiftAvailabilities,
    salaryAdvanceRequests: sandboxState.salaryAdvanceRequests,
    payrollStandardDays: sandboxState.payrollStandardDays,
    staffPayrollRates: sandboxState.staffPayrollRates,
    payrollEntries: sandboxState.payrollEntries,
    kioskShiftSwaps: sandboxState.kioskShiftSwaps,
    kioskChecklistTemplates: sandboxState.kioskChecklistTemplates,
    kioskChecklistSubmissions: sandboxState.kioskChecklistSubmissions,
    payrollPeriods: sandboxState.payrollPeriods,
    officialPayslips: sandboxState.officialPayslips,
    chatUsers: sandboxState.users,
    chatConversations: scopedChatConversations,
    chatMessages: scopedChatMessages,
    chatBroadcasts: sandboxState.chatBroadcasts,
    userChatStates: scopedUserChatStates,
    activeChatConversationId,
    setActiveChatConversationId,
    isBooting: false,
    wsConnected: true,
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
    syncTeamUidsEverywhere: syncTeamUidsEverywhere,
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
    isFullHistoryLoaded: true,
    historyCutoffYMD,
    loadFullHistory: noopVoid,
    ensureHistoryForDate: noopVoid,
  };
}

function sanitizeChecklistItemsSafe(
  items: KioskChecklistTemplateInput['openingItems']
): KioskChecklistTemplate['openingItems'] {
  return (items || []).slice(0, 25).map((item, idx) => ({
    id: sanitizeId(item.id || `chk_${idx + 1}`, 'chk'),
    title: clampString(item.title || '', 160),
    required: Boolean(item.required),
    issueCategory: item.issueCategory || 'other',
  }));
}
