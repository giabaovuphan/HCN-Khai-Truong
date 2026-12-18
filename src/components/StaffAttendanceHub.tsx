import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  ClipboardPlus,
  Clock,
  FileText,
  Hand,
  Info,
  Loader2,
  LocateFixed,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  MessagesSquare,
  RefreshCw,
  SlidersHorizontal,
  Store,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Assignment,
  AttendanceAdjustmentRequest,
  KioskAttendance,
  KioskChecklistSubmitInputEntry,
  KioskChecklistTemplate,
  KioskShift,
  KioskShiftSwapRequest,
  OpeningAttendance,
  OpeningEvent,
  OvertimeRequest,
  PayrollAdjustmentEntry,
  PayrollPeriod,
  PayrollStandardDaysConfig,
  SalaryAdvanceRequest,
  StaffDayOff,
  StaffPayrollRateConfig,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
  UserRole,
} from '../shared/types';
import {
  DEFAULT_OPENING_RADIUS_METERS,
  canActorInterveneAttendance,
  canActorReviewSalaryAdvanceStep,
  canActorManageUnitScope,
  canApproveSalaryAdvanceRole,
  canManageAttendanceRecordsRole,
  canManagerReviewShiftSwap,
  evaluateAttendanceVerification,
  evaluateChecklistCompletion,
  getOpeningSessionTimes,
  isDateInLockedPayrollPeriod,
  isPayrollPeriodLockedForMonthAndStore,
  isSelfAttendanceRole,
  resolveEffectiveChecklistItems,
  resolveEffectiveUserStoreIds,
} from '../lib/firestoreValidation';
import { computeUnderstaffedShifts } from '../utils/availabilityScheduleUtils';
import {
  addDays,
  computeConflicts,
  computeOpeningOverviewStats,
  formatFullDisplayDate,
  formatYMD,
  getGoogleMapsDirectionsUrl,
  getOpeningEffectiveDates,
  roleLabel,
  sessionLabel,
} from '../utils/scheduleUtils';
import {
  attendanceAdjustmentStatusLabel,
  evaluateGpsRadius,
  filterScopedKiosks,
  formatActionError,
  formatCurrencyVND,
  salaryAdvanceStatusLabel,
  type GpsRadiusEvaluation,
} from '../utils/takeawayUtils';
import { computeDailyPayrollSummary } from '../utils/payrollUtils';
import { ClearableInput } from './ClearableFields';
import { DateInputDMY } from './DateTimeInputs';
import { KioskChecklistPrompt } from './KioskChecklistPrompt';
import { AttendanceQrSelfieGate } from './AttendanceQrSelfieGate';

interface StaffAttendanceHubProps {
  currentUser: UserProfile;
  sessionRole: UserRole;
  assignedStoreIds: string[];
  assignedKioskIds: string[];
  canAccessTakeaway: boolean;
  canAccessOpening: boolean;
  canApproveAdjustments: boolean;
  canApproveSalaryAdvances: boolean;
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  shifts: KioskShift[];
  attendances: KioskAttendance[];
  dayOffs?: StaffDayOff[];
  users?: UserProfile[];
  adjustmentRequests: AttendanceAdjustmentRequest[];
  overtimeRequests?: OvertimeRequest[];
  salaryAdvanceRequests: SalaryAdvanceRequest[];
  openings: OpeningEvent[];
  assignments?: Assignment[];
  openingAttendances?: OpeningAttendance[];
  unreadNotificationsCount: number;
  feedbackPendingCount?: number;
  unconfirmedPayslipCount?: number;
  disputedPayslipCount?: number;
  kioskChecklistTemplates?: KioskChecklistTemplate[];
  kioskShiftSwaps?: KioskShiftSwapRequest[];
  onCheckIn: (params: {
    shiftId: string;
    kioskId: string;
    noticeAcknowledged: boolean;
    lat: number | null;
    lng: number | null;
    note?: string;
    checklistEntries?: KioskChecklistSubmitInputEntry[];
    scannedQrRaw?: string;
    photoDataUrl?: string;
    manualQrFallback?: boolean;
  }) => Promise<void>;
  onCheckOut: (params: {
    attendanceId: string;
    kioskId: string;
    lat: number | null;
    lng: number | null;
    note?: string;
    checklistEntries?: KioskChecklistSubmitInputEntry[];
    scannedQrRaw?: string;
    photoDataUrl?: string;
    manualQrFallback?: boolean;
  }) => Promise<void>;
  onCheckInOpeningAssignment?: (params: {
    assignmentId: string;
    lat: number | null;
    lng: number | null;
    note?: string;
  }) => Promise<void>;
  onCheckOutOpeningAssignment?: (params: {
    attendanceId: string;
    lat: number | null;
    lng: number | null;
    note?: string;
  }) => Promise<void>;
  onReviewAdjustment: (
    reqId: string,
    decision: 'approved' | 'rejected',
    note?: string
  ) => Promise<void>;
  onReviewAdvance: (
    reqId: string,
    decision: 'approved' | 'rejected',
    note?: string
  ) => Promise<void>;
  onOpenTakeawayAttendance: (
    mode?:
      | 'default'
      | 'adjustment_queue'
      | 'supplemental_scheduled'
      | 'supplemental_unscheduled'
      | 'monthly_punctuality'
      | 'shift_swap'
  ) => void;
  onOpenTakeawaySalary: (mode?: 'default' | 'pending_queue' | 'create') => void;
  onOpenTakeawayKiosks: () => void;
  onOpenTakeawayFeedback?: (mode?: 'default' | 'unresolved') => void;
  onOpenOpeningSchedule: () => void;
  onOpenOpeningMap?: () => void;
  onOpenOpeningDayOff?: () => void;
  onOpenNotifications: () => void;
  onOpenTasks: () => void;
  onOpenPayrollConfig?: () => void;
  onOpenPayrollEstimate?: (
    storeFilter?: string,
    options?: { ackFilter?: 'all' | 'disputed' }
  ) => void;
  onOpenMySalary?: (options?: { focusOfficial?: boolean }) => void;
  onOpenUnifiedSchedule?: () => void;
  onOpenShiftAvailability?: () => void;
  onOpenChecklistAudit?: () => void;
  checklistAlertCount?: number;
  onRefreshData?: () => Promise<void> | void;
  payrollStandardDays?: PayrollStandardDaysConfig[];
  staffPayrollRates?: StaffPayrollRateConfig[];
  payrollEntries?: PayrollAdjustmentEntry[];
  payrollPeriods?: PayrollPeriod[];
}

type HubModal =
  | { kind: 'checkin'; shift: KioskShift; kiosk: TakeawayKiosk | null }
  | { kind: 'checkout'; shift: KioskShift; attendance: KioskAttendance; kiosk: TakeawayKiosk | null }
  | { kind: 'opening_checkin'; assignment: Assignment; opening: OpeningEvent }
  | {
      kind: 'opening_checkout';
      assignment: Assignment;
      opening: OpeningEvent;
      attendance: OpeningAttendance;
    }
  | { kind: 'pick_shift'; shifts: KioskShift[] }
  | { kind: 'no_shift_prompt' }
  | null;

type OverviewMetricKey =
  | 'late'
  | 'early_checkout'
  | 'forgot_checkin'
  | 'forgot_checkout'
  | 'approved_leave'
  | 'unexcused_absence'
  | 'adhoc_vs_plan'
  | 'pending_adjustments';

type OverviewPeriodPreset = 'today' | 'yesterday' | 'this_week' | 'this_month' | 'custom';

const OVERVIEW_METRIC_DEFS: Array<{ key: OverviewMetricKey; label: string }> = [
  { key: 'late', label: 'Đi muộn' },
  { key: 'early_checkout', label: 'Về sớm' },
  { key: 'forgot_checkin', label: 'Quên check-in' },
  { key: 'forgot_checkout', label: 'Quên check-out' },
  { key: 'approved_leave', label: 'Nghỉ phép' },
  { key: 'unexcused_absence', label: 'Nghỉ không phép' },
  { key: 'adhoc_vs_plan', label: 'Ca phát sinh' },
  { key: 'pending_adjustments', label: 'Chờ duyệt công' },
];

const DEFAULT_OVERVIEW_VISIBLE_METRICS: Record<OverviewMetricKey, boolean> = {
  late: true,
  early_checkout: true,
  forgot_checkin: true,
  forgot_checkout: true,
  approved_leave: true,
  unexcused_absence: true,
  adhoc_vs_plan: true,
  pending_adjustments: true,
};

function formatClock(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function getTimeGreeting(hour: number): { label: string; isEvening: boolean } {
  if (hour >= 5 && hour < 11) return { label: 'Chào buổi sáng', isEvening: false };
  if (hour >= 11 && hour < 14) return { label: 'Chào buổi trưa', isEvening: false };
  if (hour >= 14 && hour < 18) return { label: 'Chào buổi chiều', isEvening: false };
  return { label: 'Chào buổi tối', isEvening: true };
}

function getInitials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'NV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getWeekStartYMD(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const dow = dt.getDay();
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  return addDays(ymd, diffToMon);
}

function formatHoursMinutesFromMs(totalMs: number): string {
  if (totalMs <= 0) return '0g 00p';
  const totalMinutes = Math.round(totalMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hours}g ${String(mins).padStart(2, '0')}p`;
}

export const StaffAttendanceHub: React.FC<StaffAttendanceHubProps> = ({
  currentUser,
  sessionRole,
  assignedStoreIds,
  assignedKioskIds,
  canAccessTakeaway,
  canAccessOpening,
  canApproveAdjustments,
  canApproveSalaryAdvances,
  stores,
  kiosks,
  shifts,
  attendances,
  dayOffs = [],
  users = [],
  adjustmentRequests,
  overtimeRequests = [],
  salaryAdvanceRequests,
  openings,
  assignments = [],
  openingAttendances = [],
  unreadNotificationsCount,
  feedbackPendingCount = 0,
  unconfirmedPayslipCount = 0,
  disputedPayslipCount = 0,
  kioskChecklistTemplates = [],
  kioskShiftSwaps = [],
  onCheckIn,
  onCheckOut,
  onCheckInOpeningAssignment,
  onCheckOutOpeningAssignment,
  onReviewAdjustment,
  onReviewAdvance,
  onOpenTakeawayAttendance,
  onOpenTakeawaySalary,
  onOpenTakeawayKiosks,
  onOpenTakeawayFeedback,
  onOpenOpeningSchedule,
  onOpenOpeningMap,
  onOpenOpeningDayOff,
  onOpenNotifications,
  onOpenTasks,
  onOpenPayrollConfig,
  onOpenPayrollEstimate,
  onOpenMySalary,
  onOpenUnifiedSchedule,
  onOpenShiftAvailability,
  onOpenChecklistAudit,
  checklistAlertCount = 0,
  onRefreshData,
  payrollStandardDays: _payrollStandardDays = [],
  staffPayrollRates = [],
  payrollEntries: _payrollEntries = [],
  payrollPeriods = [],
}) => {
  const isStaffSelfAttendance = isSelfAttendanceRole(sessionRole);
  const [refreshingOverview, setRefreshingOverview] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const todayYMD = useMemo(() => formatYMD(now), [now]);
  const currentMonthYM = useMemo(() => todayYMD.slice(0, 7), [todayYMD]);
  const currentMonthStartYMD = useMemo(() => `${currentMonthYM}-01`, [currentMonthYM]);
  const monthLastDayYMD = useMemo(() => {
    const [y, m] = currentMonthYM.split('-');
    const lastDay = new Date(Number(y), Number(m), 0).getDate();
    return `${currentMonthYM}-${String(lastDay).padStart(2, '0')}`;
  }, [currentMonthYM]);
  const monthPeriodLabel = useMemo(() => {
    const [y, m] = currentMonthYM.split('-');
    const lastDay = new Date(Number(y), Number(m), 0).getDate();
    return `01/${m}/${y} - ${String(lastDay).padStart(2, '0')}/${m}/${y}`;
  }, [currentMonthYM]);

  const liveClockText = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  const greeting = getTimeGreeting(now.getHours());

  const kioskMap = useMemo(() => new Map(kiosks.map((k) => [k.id, k])), [kiosks]);
  const storeMap = useMemo(() => new Map(stores.map((s) => [s.id, s])), [stores]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const openingMap = useMemo(() => new Map(openings.map((o) => [o.id, o])), [openings]);
  const attendanceByShiftId = useMemo(
    () => new Map(attendances.map((a) => [a.shiftId, a])),
    [attendances]
  );
  const openingAttByAssignmentId = useMemo(
    () => new Map(openingAttendances.map((a) => [a.assignmentId, a])),
    [openingAttendances]
  );

  // Scoped stores & kiosks for Manager+ Daily Overview
  const scopedKiosks = useMemo(
    () => filterScopedKiosks(kiosks, sessionRole, assignedKioskIds, assignedStoreIds),
    [kiosks, sessionRole, assignedKioskIds, assignedStoreIds]
  );

  const understaffedAlerts7d = useMemo(() => {
    if (isStaffSelfAttendance || !canAccessTakeaway) return [];
    return computeUnderstaffedShifts({
      locations: scopedKiosks,
      shifts,
      startDateYMD: todayYMD,
      daysCount: 7,
    });
  }, [isStaffSelfAttendance, canAccessTakeaway, scopedKiosks, shifts, todayYMD]);

  const scopedStores = useMemo(() => {
    if (isStaffSelfAttendance) return [];
    const activeStores = stores.filter((s) => s.isActive);
    const matches = activeStores.filter((s) =>
      canActorManageUnitScope({
        actorRole: sessionRole,
        actorAssignedStoreIds: assignedStoreIds,
        actorAssignedKioskIds: assignedKioskIds,
        storeId: s.id,
      })
    );
    if (matches.length > 0) return matches;
    const kioskStoreSet = new Set(scopedKiosks.map((k) => k.storeId).filter(Boolean));
    return activeStores.filter((s) => kioskStoreSet.has(s.id));
  }, [isStaffSelfAttendance, stores, sessionRole, assignedStoreIds, assignedKioskIds, scopedKiosks]);

  const actorUid = currentUser.linkedUid || currentUser.id;
  const overviewConfigStorageKey = `hcn_mgr_daily_overview_cfg_${actorUid}`;

  const [overviewStoreFilter, setOverviewStoreFilter] = useState<string>('all');
  const [overviewPeriod, setOverviewPeriod] = useState<OverviewPeriodPreset>('today');
  const [overviewCustomDate, setOverviewCustomDate] = useState<string>(todayYMD);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [visibleMetrics, setVisibleMetrics] = useState<Record<OverviewMetricKey, boolean>>(() => {
    if (typeof window === 'undefined') return DEFAULT_OVERVIEW_VISIBLE_METRICS;
    try {
      const raw = window.localStorage.getItem(overviewConfigStorageKey);
      if (!raw) return DEFAULT_OVERVIEW_VISIBLE_METRICS;
      const parsed = JSON.parse(raw) as Partial<Record<OverviewMetricKey, boolean>>;
      return { ...DEFAULT_OVERVIEW_VISIBLE_METRICS, ...parsed };
    } catch {
      return DEFAULT_OVERVIEW_VISIBLE_METRICS;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(overviewConfigStorageKey, JSON.stringify(visibleMetrics));
    } catch {
      // Ignore storage error
    }
  }, [overviewConfigStorageKey, visibleMetrics]);

  // Auto-select single store for single-store managers
  useEffect(() => {
    if (isStaffSelfAttendance) return;
    if (
      overviewStoreFilter !== 'all' &&
      !scopedStores.some((s) => s.id === overviewStoreFilter)
    ) {
      setOverviewStoreFilter(scopedStores.length === 1 ? scopedStores[0].id : 'all');
    } else if (overviewStoreFilter === 'all' && scopedStores.length === 1) {
      setOverviewStoreFilter(scopedStores[0].id);
    }
  }, [isStaffSelfAttendance, scopedStores, overviewStoreFilter]);

  const overviewDateRange = useMemo<{ start: string; end: string }>(() => {
    if (overviewPeriod === 'yesterday') {
      const y = addDays(todayYMD, -1);
      return { start: y, end: y };
    }
    if (overviewPeriod === 'this_week') {
      return { start: getWeekStartYMD(todayYMD), end: todayYMD };
    }
    if (overviewPeriod === 'this_month') {
      return { start: currentMonthStartYMD, end: monthLastDayYMD };
    }
    if (overviewPeriod === 'custom') {
      const d = overviewCustomDate || todayYMD;
      return { start: d, end: d };
    }
    return { start: todayYMD, end: todayYMD };
  }, [overviewPeriod, todayYMD, currentMonthStartYMD, monthLastDayYMD, overviewCustomDate]);

  // Scoped kiosks filtered by selected store
  const overviewScopedKioskIds = useMemo(() => {
    const allowed = scopedKiosks.filter((k) =>
      overviewStoreFilter === 'all' ? true : k.storeId === overviewStoreFilter
    );
    return new Set(allowed.map((k) => k.id));
  }, [scopedKiosks, overviewStoreFilter]);

  const overviewScopedUserIds = useMemo(() => {
    const ids = new Set<string>();
    for (const u of users) {
      if (!u.isActive) continue;
      if (
        !canActorInterveneAttendance({
          actorUserId: currentUser.id,
          actorUid,
          actorRole: sessionRole,
          actorAssignedStoreIds: assignedStoreIds,
          actorAssignedKioskIds: assignedKioskIds,
          actorStoreId: currentUser.storeId,
          actorDepartment: currentUser.department,
          kiosks,
          target: u,
        })
      ) {
        continue;
      }
      if (
        overviewStoreFilter === 'all' ||
        u.storeId === overviewStoreFilter ||
        u.assignedStoreIds?.includes(overviewStoreFilter) ||
        (u.assignedKioskIds || []).some((kid) => overviewScopedKioskIds.has(kid))
      ) {
        ids.add(u.id);
      }
    }
    return ids;
  }, [
    users,
    currentUser.id,
    currentUser.storeId,
    currentUser.department,
    actorUid,
    sessionRole,
    assignedStoreIds,
    assignedKioskIds,
    kiosks,
    overviewStoreFilter,
    overviewScopedKioskIds,
  ]);

  const canSuperviseAttendanceRecord = useCallback(
    (userId: string, storeId?: string, kioskId?: string, userUid?: string) => {
      const target =
        userMap.get(userId) ||
        ({
          id: userId,
          role: 'staff',
          linkedUid: userUid,
          storeId,
          assignedKioskIds: kioskId ? [kioskId] : [],
        } as const);
      return canActorInterveneAttendance({
        actorUserId: currentUser.id,
        actorUid,
        actorRole: sessionRole,
        actorAssignedStoreIds: assignedStoreIds,
        actorAssignedKioskIds: assignedKioskIds,
        actorStoreId: currentUser.storeId,
        actorDepartment: currentUser.department,
        kiosks,
        target,
      });
    },
    [
      userMap,
      currentUser.id,
      currentUser.storeId,
      currentUser.department,
      actorUid,
      sessionRole,
      assignedStoreIds,
      assignedKioskIds,
      kiosks,
    ]
  );

  const handleRefreshOverview = useCallback(async () => {
    setNow(new Date());
    if (!onRefreshData) return;
    setRefreshingOverview(true);
    try {
      await onRefreshData();
    } finally {
      setRefreshingOverview(false);
    }
  }, [onRefreshData]);

  const overviewPeriodAttendances = useMemo(() => {
    if (isStaffSelfAttendance) return [];
    const { start, end } = overviewDateRange;
    return attendances.filter(
      (att) =>
        att.workDate >= start &&
        att.workDate <= end &&
        overviewScopedKioskIds.has(att.kioskId) &&
        canSuperviseAttendanceRecord(att.userId, undefined, att.kioskId)
    );
  }, [
    isStaffSelfAttendance,
    overviewDateRange,
    attendances,
    overviewScopedKioskIds,
    canSuperviseAttendanceRecord,
  ]);

  const managerDailyStats = useMemo(() => {
    if (isStaffSelfAttendance) {
      return {
        late: 0,
        early_checkout: 0,
        forgot_checkin: 0,
        forgot_checkout: 0,
        approved_leave: 0,
        unexcused_absence: 0,
        adhoc_vs_plan: 0,
        pending_adjustments: 0,
        scheduledCount: 0,
        scheduledStaffCount: 0,
        checkedInStaffCount: 0,
      };
    }

    const { start, end } = overviewDateRange;
    const inPeriod = (ymd: string) => ymd >= start && ymd <= end;

    const dayOffSet = new Set<string>();
    let approvedLeaveCount = 0;
    for (const off of dayOffs) {
      if (!inPeriod(off.workDate)) continue;
      if (users.length > 0 && !overviewScopedUserIds.has(off.userId)) continue;
      approvedLeaveCount += 1;
      dayOffSet.add(`${off.userId}__${off.workDate}`);
    }

    const approvedAdjustmentShiftIds = new Set<string>();
    let pendingUnscheduledRequests = 0;
    let pendingAdjustmentsInPeriod = 0;
    for (const req of adjustmentRequests) {
      const inKiosk = req.kioskId ? overviewScopedKioskIds.has(req.kioskId) : false;
      const inStore =
        overviewStoreFilter === 'all'
          ? canActorManageUnitScope({
              actorRole: sessionRole,
              actorAssignedStoreIds: assignedStoreIds,
              actorAssignedKioskIds: assignedKioskIds,
              storeId: req.storeId,
              kioskId: req.kioskId,
            })
          : req.storeId === overviewStoreFilter;
      if (!inKiosk && !inStore) continue;
      if (!canSuperviseAttendanceRecord(req.userId, req.storeId, req.kioskId, req.userUid)) {
        continue;
      }

      if (req.status === 'approved' && req.shiftId) {
        approvedAdjustmentShiftIds.add(req.shiftId);
      }
      if (req.status === 'pending' && inPeriod(req.workDate)) {
        pendingAdjustmentsInPeriod += 1;
        if (req.requestType === 'unscheduled_shift') {
          pendingUnscheduledRequests += 1;
        }
      }
    }

    const periodAttendances = overviewPeriodAttendances;

    let late = 0;
    let earlyCheckout = 0;
    let forgotCheckout = 0;
    const checkedInUsers = new Set<string>();
    for (const att of periodAttendances) {
      if (att.checkInAt) checkedInUsers.add(att.userId);
      if (att.checkInStatus === 'late') late += 1;
      if (att.checkOutStatus === 'early_checkout') earlyCheckout += 1;
      if (att.checkInAt && !att.checkOutAt) {
        if (att.workDate < todayYMD || (att.workDate === todayYMD && liveClockText > att.expectedEndTime)) {
          forgotCheckout += 1;
        }
      }
    }

    const periodShifts = shifts.filter(
      (s) =>
        s.status === 'scheduled' &&
        inPeriod(s.workDate) &&
        overviewScopedKioskIds.has(s.kioskId) &&
        canSuperviseAttendanceRecord(s.userId, undefined, s.kioskId)
    );

    let forgotCheckin = 0;
    let unexcusedAbsence = 0;
    let adhocShifts = 0;
    const scheduledUsers = new Set<string>();
    for (const shift of periodShifts) {
      scheduledUsers.add(shift.userId);
      if (shift.sourceType === 'supplemental_request' || shift.sourceType === 'manual_manager') {
        adhocShifts += 1;
      }
      const att = attendanceByShiftId.get(shift.id);
      if (att?.checkInAt) {
        checkedInUsers.add(shift.userId);
        continue;
      }
      if (dayOffSet.has(`${shift.userId}__${shift.workDate}`)) continue;

      const shiftEnded =
        shift.workDate < todayYMD ||
        (shift.workDate === todayYMD && liveClockText > shift.endTime);
      const shiftStarted =
        shift.workDate < todayYMD ||
        (shift.workDate === todayYMD && liveClockText >= shift.startTime);

      if (shiftStarted) {
        forgotCheckin += 1;
      }
      if (shiftEnded && !approvedAdjustmentShiftIds.has(shift.id)) {
        unexcusedAbsence += 1;
      }
    }

    return {
      late,
      early_checkout: earlyCheckout,
      forgot_checkin: forgotCheckin,
      forgot_checkout: forgotCheckout,
      approved_leave: approvedLeaveCount,
      unexcused_absence: unexcusedAbsence,
      adhoc_vs_plan: adhocShifts + pendingUnscheduledRequests,
      pending_adjustments: pendingAdjustmentsInPeriod,
      scheduledCount: periodShifts.length,
      scheduledStaffCount: scheduledUsers.size,
      checkedInStaffCount: checkedInUsers.size,
    };
  }, [
    isStaffSelfAttendance,
    overviewDateRange,
    dayOffs,
    users.length,
    overviewScopedUserIds,
    adjustmentRequests,
    overviewScopedKioskIds,
    overviewStoreFilter,
    sessionRole,
    assignedStoreIds,
    assignedKioskIds,
    canSuperviseAttendanceRecord,
    overviewPeriodAttendances,
    todayYMD,
    liveClockText,
    shifts,
    attendanceByShiftId,
  ]);

  const activeTargetWorkDate = overviewDateRange.end || todayYMD;

  const openingSupervisedUserIds = useMemo(() => {
    if (isStaffSelfAttendance || users.length === 0) return undefined;
    const ids = new Set<string>();
    for (const u of users) {
      if (!u.isActive) continue;
      if (canSuperviseAttendanceRecord(u.id, u.storeId)) {
        ids.add(u.id);
      }
    }
    return ids;
  }, [isStaffSelfAttendance, users, canSuperviseAttendanceRecord]);

  const openingOverviewStats = useMemo(
    () =>
      computeOpeningOverviewStats({
        openings,
        assignments,
        dayOffs,
        startDate: overviewDateRange.start,
        endDate: overviewDateRange.end,
        referenceYMD: todayYMD,
        scopedDayOffUserIds: openingSupervisedUserIds,
      }),
    [
      openings,
      assignments,
      dayOffs,
      overviewDateRange.start,
      overviewDateRange.end,
      todayYMD,
      openingSupervisedUserIds,
    ]
  );

  const overviewPeriodDisplayText = useMemo(() => {
    if (overviewDateRange.start === overviewDateRange.end) {
      return formatFullDisplayDate(overviewDateRange.start);
    }
    return `${formatFullDisplayDate(overviewDateRange.start)} → ${formatFullDisplayDate(
      overviewDateRange.end
    )}`;
  }, [overviewDateRange.start, overviewDateRange.end]);

  const [exportingOpeningPdf, setExportingOpeningPdf] = useState(false);
  const [exportingAttendancePdf, setExportingAttendancePdf] = useState(false);
  const [pdfExportError, setPdfExportError] = useState<string | null>(null);

  const canExportAttendancePdf =
    !isStaffSelfAttendance && canAccessTakeaway && canManageAttendanceRecordsRole(sessionRole);

  const handleExportOpeningPdf = useCallback(async () => {
    if (exportingOpeningPdf) return;
    setExportingOpeningPdf(true);
    setPdfExportError(null);
    try {
      const { exportScheduleToPdf } = await import('../utils/exportReports');
      const assignmentsByOpening = new Map<string, Assignment[]>();
      for (const a of assignments) {
        const list = assignmentsByOpening.get(a.openingId);
        if (list) list.push(a);
        else assignmentsByOpening.set(a.openingId, [a]);
      }
      const periodOpenings = openings.filter((op) => {
        if (op.status !== 'active') return false;
        const dates = getOpeningEffectiveDates(op, assignmentsByOpening.get(op.id) || []);
        return dates.some(
          (d) => d >= overviewDateRange.start && d <= overviewDateRange.end
        );
      });
      const periodOpeningIds = new Set(periodOpenings.map((o) => o.id));
      const periodAssignments = assignments.filter((a) => periodOpeningIds.has(a.openingId));
      const { conflicts: periodConflicts } = computeConflicts(
        periodAssignments,
        periodOpenings,
        users
      );

      await exportScheduleToPdf({
        openings: periodOpenings,
        assignments: periodAssignments,
        users,
        conflicts: periodConflicts,
        dateWindowLabel: overviewPeriodDisplayText,
        filterSummary: 'Trạng thái lịch: Đang hoạt động',
      });
    } catch (err) {
      setPdfExportError(
        err instanceof Error ? err.message : 'Không thể xuất báo cáo lịch khai trương PDF.'
      );
    } finally {
      setExportingOpeningPdf(false);
    }
  }, [
    exportingOpeningPdf,
    assignments,
    openings,
    overviewDateRange.start,
    overviewDateRange.end,
    users,
    overviewPeriodDisplayText,
  ]);

  const handleExportAttendancePdf = useCallback(async () => {
    if (exportingAttendancePdf) return;
    setExportingAttendancePdf(true);
    setPdfExportError(null);
    try {
      const { exportAttendanceToPdf } = await import('../utils/exportReports');
      const selectedStore =
        overviewStoreFilter !== 'all'
          ? scopedStores.find((s) => s.id === overviewStoreFilter) || null
          : null;
      const scopeLabel = selectedStore
        ? `${selectedStore.code ? `${selectedStore.code} - ` : ''}${selectedStore.name}`
        : `Tất cả đơn vị (${scopedStores.length > 0 ? scopedStores.length : scopedKiosks.length})`;

      await exportAttendanceToPdf({
        attendances: overviewPeriodAttendances,
        users,
        kiosks,
        stores,
        periodLabel: overviewPeriodDisplayText,
        scopeLabel,
      });
    } catch (err) {
      setPdfExportError(
        err instanceof Error ? err.message : 'Không thể xuất báo cáo chấm công PDF.'
      );
    } finally {
      setExportingAttendancePdf(false);
    }
  }, [
    exportingAttendancePdf,
    overviewStoreFilter,
    scopedStores,
    scopedKiosks.length,
    overviewPeriodAttendances,
    users,
    kiosks,
    stores,
    overviewPeriodDisplayText,
  ]);

  const dailyPayrollSummary = useMemo(() => {
    if (isStaffSelfAttendance) {
      return {
        workDate: activeTargetWorkDate,
        projectedTotalVnd: 0,
        accruedToNowTotalVnd: 0,
        shiftCount: 0,
        checkedInShiftCount: 0,
        staffCount: 0,
        unconfiguredShiftCount: 0,
        shiftItems: [],
      };
    }
    return computeDailyPayrollSummary({
      workDate: activeTargetWorkDate,
      actorUserId: currentUser.id,
      actorUid,
      actorRole: sessionRole,
      actorStoreId: currentUser.storeId,
      actorDepartment: currentUser.department,
      actorAssignedStoreIds: assignedStoreIds,
      actorAssignedKioskIds: assignedKioskIds,
      users,
      kiosks,
      shifts,
      attendances,
      overtimeRequests,
      openings,
      assignments,
      openingAttendances,
      staffPayrollRates,
      storeFilter: overviewStoreFilter,
      nowMs: now.getTime(),
    });
  }, [
    isStaffSelfAttendance,
    activeTargetWorkDate,
    currentUser.id,
    currentUser.storeId,
    currentUser.department,
    actorUid,
    sessionRole,
    assignedStoreIds,
    assignedKioskIds,
    users,
    kiosks,
    shifts,
    attendances,
    overtimeRequests,
    openings,
    assignments,
    openingAttendances,
    staffPayrollRates,
    overviewStoreFilter,
    now,
  ]);

  const rosterGroups = useMemo(() => {
    if (isStaffSelfAttendance) return [];
    const targetShifts = shifts
      .filter(
        (s) =>
          s.status === 'scheduled' &&
          s.workDate === activeTargetWorkDate &&
          overviewScopedKioskIds.has(s.kioskId) &&
          canSuperviseAttendanceRecord(s.userId, undefined, s.kioskId)
      )
      .sort(
        (a, b) =>
          a.startTime.localeCompare(b.startTime) ||
          a.kioskId.localeCompare(b.kioskId) ||
          a.userId.localeCompare(b.userId)
      );

    const groupsMap = new Map<
      string,
      {
        key: string;
        kioskCode: string;
        kioskName: string;
        startTime: string;
        endTime: string;
        rows: Array<{
          shift: Pick<KioskShift, 'id' | 'userId'>;
          user: UserProfile | null;
          attendance: Pick<
            KioskAttendance,
            'checkInAt' | 'checkInStatus' | 'checkOutAt' | 'checkOutStatus'
          > | null;
        }>;
      }
    >();

    for (const shift of targetShifts) {
      const kiosk = kioskMap.get(shift.kioskId) || null;
      const kioskCode = kiosk?.code || shift.kioskId;
      const kioskName = kiosk?.name || shift.shiftName || 'Quầy Takeaway';
      const key = `${shift.kioskId}__${shift.startTime}__${shift.endTime}`;
      let group = groupsMap.get(key);
      if (!group) {
        group = {
          key,
          kioskCode,
          kioskName,
          startTime: shift.startTime,
          endTime: shift.endTime,
          rows: [],
        };
        groupsMap.set(key, group);
      }
      group.rows.push({
        shift,
        user: userMap.get(shift.userId) || null,
        attendance: attendanceByShiftId.get(shift.id) || null,
      });
    }

    for (const asg of assignments) {
      if (asg.confirmationStatus === 'busy' || asg.workDate !== activeTargetWorkDate) continue;
      const op = openingMap.get(asg.openingId);
      if (!op || op.status !== 'active') continue;
      const staff = userMap.get(asg.userId) || null;
      const oa = openingAttByAssignmentId.get(asg.id) || null;
      const staffStoreIds = staff
        ? resolveEffectiveUserStoreIds({
            assignedStoreIds: staff.assignedStoreIds,
            storeId: staff.storeId,
          })
        : [];
      const storeId = oa?.storeId || staffStoreIds[0] || '';
      if (
        overviewStoreFilter !== 'all' &&
        storeId !== overviewStoreFilter &&
        !staffStoreIds.includes(overviewStoreFilter)
      ) {
        continue;
      }
      if (!canSuperviseAttendanceRecord(asg.userId, storeId)) continue;
      const times = getOpeningSessionTimes(asg.session);
      const key = `opening_${op.id}__${times.startTime}__${times.endTime}`;
      let group = groupsMap.get(key);
      if (!group) {
        group = {
          key,
          kioskCode: 'KT',
          kioskName: op.locationName || op.customerName || 'Khai trương',
          startTime: times.startTime,
          endTime: times.endTime,
          rows: [],
        };
        groupsMap.set(key, group);
      }
      group.rows.push({
        shift: { id: `oa_${asg.id}`, userId: asg.userId },
        user: staff,
        attendance: oa,
      });
    }

    return Array.from(groupsMap.values()).sort(
      (a, b) => a.startTime.localeCompare(b.startTime) || a.kioskCode.localeCompare(b.kioskCode)
    );
  }, [
    isStaffSelfAttendance,
    shifts,
    assignments,
    activeTargetWorkDate,
    overviewScopedKioskIds,
    overviewStoreFilter,
    canSuperviseAttendanceRecord,
    kioskMap,
    openingMap,
    userMap,
    attendanceByShiftId,
    openingAttByAssignmentId,
  ]);

  // Month-to-date branch total work hours (Takeaway + Opening)
  const branchMonthWorkStats = useMemo(() => {
    if (isStaffSelfAttendance) {
      return { totalMs: 0, shiftCount: 0, staffCount: 0 };
    }
    let totalMs = 0;
    let shiftCount = 0;
    const workedUsers = new Set<string>();
    for (const att of attendances) {
      if (!overviewScopedKioskIds.has(att.kioskId)) continue;
      if (att.workDate < currentMonthStartYMD || att.workDate > monthLastDayYMD) continue;
      if (!att.checkInAt) continue;
      if (!canSuperviseAttendanceRecord(att.userId, undefined, att.kioskId)) continue;
      shiftCount += 1;
      workedUsers.add(att.userId);
      if (att.checkOutAt) {
        const diff = new Date(att.checkOutAt).getTime() - new Date(att.checkInAt).getTime();
        if (diff > 0) totalMs += diff;
      }
    }
    for (const oa of openingAttendances) {
      if (oa.workDate < currentMonthStartYMD || oa.workDate > monthLastDayYMD) continue;
      if (!oa.checkInAt) continue;
      const op = openingMap.get(oa.openingId);
      if (op && op.status === 'cancelled') continue;
      const staff = userMap.get(oa.userId);
      const staffStoreIds = staff
        ? resolveEffectiveUserStoreIds({
            assignedStoreIds: staff.assignedStoreIds,
            storeId: staff.storeId,
          })
        : [];
      const storeId = oa.storeId || staffStoreIds[0] || '';
      if (
        overviewStoreFilter !== 'all' &&
        storeId !== overviewStoreFilter &&
        !staffStoreIds.includes(overviewStoreFilter)
      ) {
        continue;
      }
      if (!canSuperviseAttendanceRecord(oa.userId, storeId)) continue;
      shiftCount += 1;
      workedUsers.add(oa.userId);
      if (oa.checkOutAt) {
        const diff = new Date(oa.checkOutAt).getTime() - new Date(oa.checkInAt).getTime();
        if (diff > 0) totalMs += diff;
      }
    }
    return { totalMs, shiftCount, staffCount: workedUsers.size };
  }, [
    isStaffSelfAttendance,
    attendances,
    openingAttendances,
    openingMap,
    userMap,
    overviewScopedKioskIds,
    overviewStoreFilter,
    currentMonthStartYMD,
    monthLastDayYMD,
    canSuperviseAttendanceRecord,
  ]);

  // Today's & upcoming 7-day shifts (strictly used for pure Staff)
  const todayShifts = useMemo(
    () =>
      isStaffSelfAttendance
        ? shifts
            .filter((s) => s.userId === currentUser.id && s.status === 'scheduled' && s.workDate === todayYMD)
            .sort((a, b) => a.startTime.localeCompare(b.startTime))
        : [],
    [isStaffSelfAttendance, shifts, currentUser.id, todayYMD]
  );

  const todayOpeningAssignments = useMemo(() => {
    if (!isStaffSelfAttendance || !canAccessOpening) return [];
    return assignments
      .filter((a) => {
        if (a.userId !== currentUser.id || a.confirmationStatus === 'busy' || a.workDate !== todayYMD) {
          return false;
        }
        const op = openingMap.get(a.openingId);
        return Boolean(op && op.status === 'active');
      })
      .sort((a, b) =>
        getOpeningSessionTimes(a.session).startTime.localeCompare(
          getOpeningSessionTimes(b.session).startTime
        )
      );
  }, [isStaffSelfAttendance, canAccessOpening, assignments, currentUser.id, todayYMD, openingMap]);

  const upcoming7dShiftsCount = useMemo(() => {
    const maxYMD = addDays(todayYMD, 7);
    return shifts.filter(
      (s) =>
        s.userId === currentUser.id &&
        s.status === 'scheduled' &&
        s.workDate >= todayYMD &&
        s.workDate <= maxYMD
    ).length;
  }, [shifts, currentUser.id, todayYMD]);

  const upcomingOpeningsCount = useMemo(
    () => openings.filter((o) => o.status === 'active' && o.endDate >= todayYMD).length,
    [openings, todayYMD]
  );

  const activeCheckOutCandidate = useMemo(() => {
    if (!isStaffSelfAttendance) return null;
    for (const shift of todayShifts) {
      const att = attendanceByShiftId.get(shift.id);
      if (att?.checkInAt && !att?.checkOutAt) {
        return { shift, att };
      }
    }
    return null;
  }, [isStaffSelfAttendance, todayShifts, attendanceByShiftId]);

  const activeOpeningCheckOutCandidate = useMemo(() => {
    if (!isStaffSelfAttendance) return null;
    for (const asg of todayOpeningAssignments) {
      const op = openingMap.get(asg.openingId);
      const oa = openingAttByAssignmentId.get(asg.id);
      if (op && oa?.checkInAt && !oa?.checkOutAt) {
        return { assignment: asg, opening: op, attendance: oa };
      }
    }
    return null;
  }, [isStaffSelfAttendance, todayOpeningAssignments, openingMap, openingAttByAssignmentId]);

  const pendingOpeningCheckInToday = useMemo(
    () =>
      isStaffSelfAttendance
        ? todayOpeningAssignments
            .map((asg) => ({ assignment: asg, opening: openingMap.get(asg.openingId) || null }))
            .filter(
              (item): item is { assignment: Assignment; opening: OpeningEvent } =>
                Boolean(item.opening && !openingAttByAssignmentId.get(item.assignment.id)?.checkInAt)
            )
        : [],
    [isStaffSelfAttendance, todayOpeningAssignments, openingMap, openingAttByAssignmentId]
  );

  const pendingCheckInShiftsToday = useMemo(
    () =>
      isStaffSelfAttendance
        ? todayShifts.filter((s) => !attendanceByShiftId.get(s.id)?.checkInAt)
        : [],
    [isStaffSelfAttendance, todayShifts, attendanceByShiftId]
  );

  // Personal + manager pending counts
  const myRecentAdjustments = useMemo(
    () =>
      isStaffSelfAttendance
        ? adjustmentRequests.filter((r) => r.userId === currentUser.id).slice(0, 3)
        : [],
    [isStaffSelfAttendance, adjustmentRequests, currentUser.id]
  );

  const myRecentAdvances = useMemo(
    () =>
      isStaffSelfAttendance
        ? salaryAdvanceRequests.filter((r) => r.userId === currentUser.id).slice(0, 3)
        : [],
    [isStaffSelfAttendance, salaryAdvanceRequests, currentUser.id]
  );

  const myMonthAdvanceTotal = useMemo(
    () =>
      salaryAdvanceRequests
        .filter(
          (r) =>
            r.userId === currentUser.id &&
            r.targetMonth === currentMonthYM &&
            (r.status === 'approved' || r.status === 'disbursed')
        )
        .reduce((sum, r) => sum + r.amount, 0),
    [salaryAdvanceRequests, currentUser.id, currentMonthYM]
  );

  const managerPendingAdjustments = useMemo(() => {
    if (!canApproveAdjustments) return [];
    return adjustmentRequests.filter(
      (req) =>
        req.status === 'pending' &&
        req.userId !== currentUser.id &&
        req.userUid !== actorUid &&
        canSuperviseAttendanceRecord(req.userId, req.storeId, req.kioskId, req.userUid)
    );
  }, [
    adjustmentRequests,
    canApproveAdjustments,
    currentUser.id,
    actorUid,
    canSuperviseAttendanceRecord,
  ]);

  const managerPendingAdvances = useMemo(() => {
    if (!canApproveSalaryAdvances || !canApproveSalaryAdvanceRole(sessionRole)) return [];
    return salaryAdvanceRequests.filter(
      (req) =>
        canActorReviewSalaryAdvanceStep({
          actorUid,
          actorUserId: currentUser.id,
          actorRole: sessionRole,
          actorAssignedStoreIds: assignedStoreIds,
          actorAssignedKioskIds: assignedKioskIds,
          request: req,
        }) !== null
    );
  }, [
    salaryAdvanceRequests,
    canApproveSalaryAdvances,
    sessionRole,
    actorUid,
    currentUser.id,
    assignedStoreIds,
    assignedKioskIds,
  ]);

  const managerPendingSwaps = useMemo(() => {
    if (!canApproveAdjustments || isStaffSelfAttendance) return [];
    return kioskShiftSwaps.filter((sw) => {
      if (sw.status !== 'pending_manager') return false;
      const kiosk = kioskMap.get(sw.kioskId);
      const requester = userMap.get(sw.requesterUserId) || {
        id: sw.requesterUserId,
        role: 'staff' as const,
        linkedUid: sw.requesterUid,
        storeId: sw.storeId,
        assignedKioskIds: [sw.kioskId],
      };
      const targetPeer = userMap.get(sw.targetUserId) || {
        id: sw.targetUserId,
        role: 'staff' as const,
        linkedUid: sw.targetUid,
        storeId: sw.storeId,
        assignedKioskIds: sw.targetKioskId ? [sw.targetKioskId] : [sw.kioskId],
      };
      return canManagerReviewShiftSwap({
        actorUserId: currentUser.id,
        actorUid,
        actorRole: sessionRole,
        actorStoreId: currentUser.storeId,
        actorDepartment: currentUser.department,
        actorAssignedStoreIds: assignedStoreIds,
        actorAssignedKioskIds: assignedKioskIds,
        requester,
        targetPeer,
        kioskStoreId: kiosk?.storeId || sw.storeId,
        kiosks,
      });
    });
  }, [
    canApproveAdjustments,
    isStaffSelfAttendance,
    kioskShiftSwaps,
    kioskMap,
    userMap,
    currentUser.id,
    currentUser.storeId,
    currentUser.department,
    actorUid,
    sessionRole,
    assignedStoreIds,
    assignedKioskIds,
    kiosks,
  ]);

  const myPendingPeerSwapsCount = useMemo(
    () =>
      isStaffSelfAttendance
        ? kioskShiftSwaps.filter(
            (sw) =>
              sw.status === 'pending_peer' &&
              (sw.targetUserId === currentUser.id || sw.targetUid === actorUid)
          ).length
        : 0,
    [isStaffSelfAttendance, kioskShiftSwaps, currentUser.id, actorUid]
  );

  const managerPendingOvertimeCount = useMemo(() => {
    if (!canApproveAdjustments || isStaffSelfAttendance) return 0;
    return overtimeRequests.filter(
      (req) =>
        req.status === 'pending' &&
        req.userId !== currentUser.id &&
        req.userUid !== actorUid &&
        canSuperviseAttendanceRecord(req.userId, req.storeId, req.kioskId, req.userUid)
    ).length;
  }, [
    canApproveAdjustments,
    isStaffSelfAttendance,
    overtimeRequests,
    currentUser.id,
    actorUid,
    canSuperviseAttendanceRecord,
  ]);

  const totalManagerPendingCount =
    managerPendingAdjustments.length +
    managerPendingOvertimeCount +
    managerPendingAdvances.length +
    managerPendingSwaps.length +
    feedbackPendingCount +
    disputedPayslipCount;

  const myPendingRequestsCount = useMemo(
    () =>
      isStaffSelfAttendance
        ? adjustmentRequests.filter((r) => r.userId === currentUser.id && r.status === 'pending').length +
          overtimeRequests.filter((r) => r.userId === currentUser.id && r.status === 'pending').length +
          salaryAdvanceRequests.filter(
            (r) =>
              r.userId === currentUser.id &&
              (r.status === 'pending' || r.status === 'manager_approved')
          ).length +
          myPendingPeerSwapsCount
        : 0,
    [
      isStaffSelfAttendance,
      adjustmentRequests,
      overtimeRequests,
      salaryAdvanceRequests,
      currentUser.id,
      myPendingPeerSwapsCount,
    ]
  );

  const totalActionableRequestsBadge = totalManagerPendingCount + myPendingRequestsCount;

  // Embedded GPS Check-in / Check-out Modal state (Staff only)
  const [modal, setModal] = useState<HubModal>(null);
  const [noticeAck, setNoticeAck] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [checklistEntries, setChecklistEntries] = useState<KioskChecklistSubmitInputEntry[]>([]);
  const [scannedQrRaw, setScannedQrRaw] = useState('');
  const [manualQrFallback, setManualQrFallback] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [gpsCoords, setGpsCoords] = useState<{ lat: number | null; lng: number | null }>({
    lat: null,
    lng: null,
  });
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsGeoError, setGpsGeoError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null);

  const captureDeviceGps = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsCoords({ lat: null, lng: null });
      setGpsGeoError('Thiết bị này không hỗ trợ định vị GPS.');
      return;
    }
    setGpsLoading(true);
    setGpsGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setGpsLoading(false);
      },
      (err) => {
        setGpsCoords({ lat: null, lng: null });
        setGpsLoading(false);
        setGpsGeoError(
          err.code === err.PERMISSION_DENIED
            ? 'Trình duyệt chưa được cấp quyền Vị trí. Bạn có thể bật GPS hoặc nhập ghi chú giải trình.'
            : 'Không lấy được tín hiệu GPS chính xác lúc này.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, []);

  const openCheckIn = useCallback(
    (shift: KioskShift) => {
      if (!isStaffSelfAttendance) return;
      const kiosk = kioskMap.get(shift.kioskId) || null;
      setModal({ kind: 'checkin', shift, kiosk });
      setNoticeAck(false);
      setNoteInput('');
      setChecklistEntries([]);
      setScannedQrRaw('');
      setManualQrFallback(false);
      setPhotoDataUrl('');
      setSubmitError(null);
      setGpsCoords({ lat: null, lng: null });
      captureDeviceGps();
    },
    [isStaffSelfAttendance, kioskMap, captureDeviceGps]
  );

  const openCheckOut = useCallback(
    (shift: KioskShift, attendance: KioskAttendance) => {
      if (!isStaffSelfAttendance) return;
      const kiosk = kioskMap.get(shift.kioskId) || null;
      setModal({ kind: 'checkout', shift, attendance, kiosk });
      setNoticeAck(true);
      setNoteInput('');
      setChecklistEntries([]);
      setScannedQrRaw('');
      setManualQrFallback(false);
      setPhotoDataUrl('');
      setSubmitError(null);
      setGpsCoords({ lat: null, lng: null });
      captureDeviceGps();
    },
    [isStaffSelfAttendance, kioskMap, captureDeviceGps]
  );

  const openOpeningCheckIn = useCallback(
    (assignment: Assignment, opening: OpeningEvent) => {
      if (!isStaffSelfAttendance || !onCheckInOpeningAssignment) return;
      setModal({ kind: 'opening_checkin', assignment, opening });
      setNoticeAck(true);
      setNoteInput('');
      setChecklistEntries([]);
      setSubmitError(null);
      setGpsCoords({ lat: null, lng: null });
      captureDeviceGps();
    },
    [isStaffSelfAttendance, onCheckInOpeningAssignment, captureDeviceGps]
  );

  const openOpeningCheckOut = useCallback(
    (assignment: Assignment, opening: OpeningEvent, attendance: OpeningAttendance) => {
      if (!isStaffSelfAttendance || !onCheckOutOpeningAssignment) return;
      setModal({ kind: 'opening_checkout', assignment, opening, attendance });
      setNoticeAck(true);
      setNoteInput('');
      setChecklistEntries([]);
      setSubmitError(null);
      setGpsCoords({ lat: null, lng: null });
      captureDeviceGps();
    },
    [isStaffSelfAttendance, onCheckOutOpeningAssignment, captureDeviceGps]
  );

  function handleSmartHeroAttendanceClick() {
    if (!isStaffSelfAttendance) return;
    if (!canAccessTakeaway) {
      if (activeOpeningCheckOutCandidate && onCheckOutOpeningAssignment) {
        openOpeningCheckOut(
          activeOpeningCheckOutCandidate.assignment,
          activeOpeningCheckOutCandidate.opening,
          activeOpeningCheckOutCandidate.attendance
        );
        return;
      }
      if (pendingOpeningCheckInToday.length > 0 && onCheckInOpeningAssignment) {
        openOpeningCheckIn(
          pendingOpeningCheckInToday[0].assignment,
          pendingOpeningCheckInToday[0].opening
        );
        return;
      }
      onOpenOpeningSchedule();
      return;
    }
    if (activeCheckOutCandidate && pendingCheckInShiftsToday.length === 0) {
      openCheckOut(activeCheckOutCandidate.shift, activeCheckOutCandidate.att);
      return;
    }
    if (pendingCheckInShiftsToday.length === 1 && !activeCheckOutCandidate) {
      openCheckIn(pendingCheckInShiftsToday[0]);
      return;
    }
    if (todayShifts.length > 0 && (pendingCheckInShiftsToday.length > 0 || activeCheckOutCandidate)) {
      setModal({ kind: 'pick_shift', shifts: todayShifts });
      return;
    }
    if (activeOpeningCheckOutCandidate && onCheckOutOpeningAssignment) {
      openOpeningCheckOut(
        activeOpeningCheckOutCandidate.assignment,
        activeOpeningCheckOutCandidate.opening,
        activeOpeningCheckOutCandidate.attendance
      );
      return;
    }
    if (pendingOpeningCheckInToday.length > 0 && onCheckInOpeningAssignment) {
      openOpeningCheckIn(
        pendingOpeningCheckInToday[0].assignment,
        pendingOpeningCheckInToday[0].opening
      );
      return;
    }
    setModal({ kind: 'no_shift_prompt' });
  }

  const gpsEvaluation: GpsRadiusEvaluation | null = useMemo(() => {
    if (
      !modal ||
      (modal.kind !== 'checkin' &&
        modal.kind !== 'checkout' &&
        modal.kind !== 'opening_checkin' &&
        modal.kind !== 'opening_checkout') ||
      gpsLoading
    ) {
      return null;
    }
    if (modal.kind === 'opening_checkin' || modal.kind === 'opening_checkout') {
      return evaluateGpsRadius({
        kioskLat: modal.opening.lat ?? null,
        kioskLng: modal.opening.lng ?? null,
        radiusMeters: DEFAULT_OPENING_RADIUS_METERS,
        userLat: gpsCoords.lat,
        userLng: gpsCoords.lng,
        targetLabel: 'điểm khai trương',
      });
    }
    return evaluateGpsRadius({
      kioskLat: modal.kiosk?.lat ?? null,
      kioskLng: modal.kiosk?.lng ?? null,
      radiusMeters: modal.kiosk?.radiusMeters ?? 150,
      userLat: gpsCoords.lat,
      userLng: gpsCoords.lng,
    });
  }, [modal, gpsLoading, gpsCoords.lat, gpsCoords.lng]);

  const modalChecklistEvaluation = useMemo(() => {
    if (!modal || (modal.kind !== 'checkin' && modal.kind !== 'checkout')) {
      return null;
    }
    const phase = modal.kind === 'checkin' ? 'opening' : 'closing';
    const { items } = resolveEffectiveChecklistItems({
      kioskId: modal.shift.kioskId,
      phase,
      templates: kioskChecklistTemplates,
    });
    return evaluateChecklistCompletion(items, checklistEntries);
  }, [modal, kioskChecklistTemplates, checklistEntries]);

  const modalVerificationEvaluation = useMemo(() => {
    if (!modal || (modal.kind !== 'checkin' && modal.kind !== 'checkout')) {
      return null;
    }
    return evaluateAttendanceVerification({
      expectedKioskId: modal.kiosk?.id || modal.shift.kioskId,
      expectedQrToken: modal.kiosk?.qrToken,
      requireQrCheckIn: modal.kiosk?.requireQrCheckIn,
      scannedQrRaw,
      gpsWarning: Boolean(gpsEvaluation?.gpsWarning),
      photoDataUrl,
      note: noteInput,
      manualFallback: manualQrFallback,
    });
  }, [modal, scannedQrRaw, gpsEvaluation?.gpsWarning, photoDataUrl, noteInput, manualQrFallback]);

  const isShiftDateLocked = useCallback(
    (workDate: string, kioskId?: string, storeId?: string) =>
      isDateInLockedPayrollPeriod({
        periods: payrollPeriods,
        workDate,
        kioskId,
        storeId,
        kiosks,
      }),
    [payrollPeriods, kiosks]
  );

  const staffPrimaryStoreId = useMemo(
    () =>
      resolveEffectiveUserStoreIds({
        assignedStoreIds: currentUser.assignedStoreIds,
        storeId: currentUser.storeId,
      })[0] || '',
    [currentUser.assignedStoreIds, currentUser.storeId]
  );

  const modalShiftLock = useMemo(() => {
    if (!modal) return { locked: false, targetMonth: '', storeId: '' };
    if (modal.kind === 'checkin' || modal.kind === 'checkout') {
      return isShiftDateLocked(modal.shift.workDate, modal.shift.kioskId);
    }
    if (modal.kind === 'opening_checkin' || modal.kind === 'opening_checkout') {
      return isShiftDateLocked(modal.assignment.workDate, '', staffPrimaryStoreId);
    }
    return { locked: false, targetMonth: '', storeId: '' };
  }, [modal, isShiftDateLocked, staffPrimaryStoreId]);

  async function handleConfirmModalAttendance() {
    if (!isStaffSelfAttendance || !modal) return;
    if (
      modal.kind !== 'checkin' &&
      modal.kind !== 'checkout' &&
      modal.kind !== 'opening_checkin' &&
      modal.kind !== 'opening_checkout'
    ) {
      return;
    }
    setSubmitError(null);
    if (modalShiftLock.locked) {
      setSubmitError(
        `Kỳ lương tháng ${modalShiftLock.targetMonth} của điểm bán này đã chốt chính thức, không thể ghi nhận chấm công.`
      );
      return;
    }
    if (modal.kind === 'checkin' && !noticeAck) {
      setSubmitError('Vui lòng tick xác nhận đã đọc Lưu ý điểm bán trước khi Check-in.');
      return;
    }
    if (modalChecklistEvaluation && !modalChecklistEvaluation.valid) {
      setSubmitError(
        modalChecklistEvaluation.errorMessage ||
          'Vui lòng hoàn tất hoặc báo sự cố các mục checklist bắt buộc.'
      );
      return;
    }
    if (
      (modal.kind === 'checkin' || modal.kind === 'checkout') &&
      modalVerificationEvaluation &&
      !modalVerificationEvaluation.valid
    ) {
      setSubmitError(
        modalVerificationEvaluation.errorMessage ||
          'Vui lòng hoàn tất bước xác thực mã QR / ảnh selfie trước khi chấm công.'
      );
      return;
    }
    setSubmitting(true);
    try {
      if (modal.kind === 'checkin') {
        await onCheckIn({
          shiftId: modal.shift.id,
          kioskId: modal.shift.kioskId,
          noticeAcknowledged: noticeAck,
          lat: gpsCoords.lat,
          lng: gpsCoords.lng,
          note: noteInput.trim(),
          checklistEntries,
          scannedQrRaw: scannedQrRaw || undefined,
          photoDataUrl: photoDataUrl || undefined,
          manualQrFallback,
        });
      } else if (modal.kind === 'checkout') {
        await onCheckOut({
          attendanceId: modal.attendance.id,
          kioskId: modal.shift.kioskId,
          lat: gpsCoords.lat,
          lng: gpsCoords.lng,
          note: noteInput.trim(),
          checklistEntries,
          scannedQrRaw: scannedQrRaw || undefined,
          photoDataUrl: photoDataUrl || undefined,
          manualQrFallback,
        });
      } else if (modal.kind === 'opening_checkin') {
        if (!onCheckInOpeningAssignment) {
          throw new Error('Chức năng chấm công lịch khai trương chưa sẵn sàng.');
        }
        await onCheckInOpeningAssignment({
          assignmentId: modal.assignment.id,
          lat: gpsCoords.lat,
          lng: gpsCoords.lng,
          note: noteInput.trim(),
        });
      } else {
        if (!onCheckOutOpeningAssignment) {
          throw new Error('Chức năng chấm công lịch khai trương chưa sẵn sàng.');
        }
        await onCheckOutOpeningAssignment({
          attendanceId: modal.attendance.id,
          lat: gpsCoords.lat,
          lng: gpsCoords.lng,
          note: noteInput.trim(),
        });
      }
      setModal(null);
    } catch (err) {
      setSubmitError(formatActionError(err, 'Không thể ghi nhận chấm công.'));
    } finally {
      setSubmitting(false);
    }
  }

  const heroSubtitle = useMemo(() => {
    if (!canAccessTakeaway) {
      if (activeOpeningCheckOutCandidate) {
        const times = getOpeningSessionTimes(activeOpeningCheckOutCandidate.assignment.session);
        const place =
          activeOpeningCheckOutCandidate.opening.locationName ||
          activeOpeningCheckOutCandidate.opening.customerName;
        return `Đang trong lịch khai trương ${place} (${times.startTime}–${times.endTime}) · Bấm để Check-out`;
      }
      if (pendingOpeningCheckInToday.length > 0) {
        const first = pendingOpeningCheckInToday[0];
        const times = getOpeningSessionTimes(first.assignment.session);
        const place = first.opening.locationName || first.opening.customerName;
        return `Khai trương hôm nay: ${place} (${times.startTime}–${times.endTime}) · Bấm để Check-in`;
      }
      return `Hiện có ${upcomingOpeningsCount} lịch khai trương sắp diễn ra · Bấm để xem lịch`;
    }
    if (activeCheckOutCandidate) {
      const kName = kioskMap.get(activeCheckOutCandidate.shift.kioskId)?.code || activeCheckOutCandidate.shift.shiftName;
      return `Đang trong ca ${kName} (${activeCheckOutCandidate.shift.startTime}–${activeCheckOutCandidate.shift.endTime}) · Bấm để Check-out`;
    }
    if (pendingCheckInShiftsToday.length > 0) {
      const s = pendingCheckInShiftsToday[0];
      const kCode = kioskMap.get(s.kioskId)?.code || 'Quầy';
      return pendingCheckInShiftsToday.length === 1
        ? `Ca hôm nay: ${kCode} · ${s.shiftName} (${s.startTime}–${s.endTime}) · Bấm để Check-in GPS`
        : `Hôm nay có ${pendingCheckInShiftsToday.length} ca chờ Check-in · Bấm để chọn ca`;
    }
    if (activeOpeningCheckOutCandidate) {
      const times = getOpeningSessionTimes(activeOpeningCheckOutCandidate.assignment.session);
      const place =
        activeOpeningCheckOutCandidate.opening.locationName ||
        activeOpeningCheckOutCandidate.opening.customerName;
      return `Đang trong lịch khai trương ${place} (${times.startTime}–${times.endTime}) · Bấm để Check-out`;
    }
    if (pendingOpeningCheckInToday.length > 0) {
      const first = pendingOpeningCheckInToday[0];
      const times = getOpeningSessionTimes(first.assignment.session);
      const place = first.opening.locationName || first.opening.customerName;
      return `Khai trương hôm nay: ${place} (${times.startTime}–${times.endTime}) · Bấm để Check-in`;
    }
    if (todayShifts.length > 0 || todayOpeningAssignments.length > 0) {
      return 'Bạn đã hoàn tất công việc hôm nay · Bấm để bổ sung công hoặc đăng ký ca phát sinh';
    }
    return 'Hôm nay chưa có ca xếp · Bấm để bổ sung công hoặc đăng ký ca phát sinh';
  }, [
    canAccessTakeaway,
    upcomingOpeningsCount,
    activeCheckOutCandidate,
    pendingCheckInShiftsToday,
    activeOpeningCheckOutCandidate,
    pendingOpeningCheckInToday,
    todayShifts.length,
    todayOpeningAssignments.length,
    kioskMap,
  ]);

  const userUnitName = useMemo(() => {
    const sid = currentUser.storeId || currentUser.assignedStoreIds?.[0];
    return sid ? storeMap.get(sid)?.name || '' : '';
  }, [currentUser.storeId, currentUser.assignedStoreIds, storeMap]);

  const handleOpenPendingApprovals = () => {
    if (managerPendingAdjustments.length > 0 && canAccessTakeaway) {
      onOpenTakeawayAttendance('adjustment_queue');
    } else if (managerPendingAdvances.length > 0 && canAccessTakeaway) {
      onOpenTakeawaySalary('pending_queue');
    } else if (managerPendingSwaps.length > 0 && canAccessTakeaway) {
      onOpenTakeawayAttendance('shift_swap');
    } else if (feedbackPendingCount > 0 && canAccessTakeaway && onOpenTakeawayFeedback) {
      onOpenTakeawayFeedback('unresolved');
    } else if (disputedPayslipCount > 0 && onOpenPayrollEstimate) {
      onOpenPayrollEstimate(overviewStoreFilter, { ackFilter: 'disputed' });
    } else if (canAccessTakeaway) {
      onOpenTakeawayAttendance('adjustment_queue');
    } else {
      onOpenTasks();
    }
  };

  return (
    <div className="space-y-4">
      {isStaffSelfAttendance ? (
        /* STAFF VIEW: Scenic HCN Coffee Hero Banner + Check-in CTA + 4 Quick Tiles */
        <section
          data-tour="home-hero-card"
          className="relative overflow-hidden rounded-3xl border border-[#e6dfd3] dark:border-zinc-800 bg-[#fbf8f2] dark:bg-[#232427] shadow-sm"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 800 260"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 w-full h-full pointer-events-none select-none"
          >
            <defs>
              <linearGradient id="hcnSkyLight" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fdecd8" />
                <stop offset="55%" stopColor="#fef6eb" />
                <stop offset="100%" stopColor="#fbf8f2" />
              </linearGradient>
              <linearGradient id="hcnSkyDark" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2e231c" />
                <stop offset="65%" stopColor="#252220" />
                <stop offset="100%" stopColor="#232427" />
              </linearGradient>
            </defs>

            <rect width="800" height="260" fill="url(#hcnSkyLight)" className="dark:hidden" />
            <rect width="800" height="260" fill="url(#hcnSkyDark)" className="hidden dark:block" />

            <circle cx="520" cy="74" r="44" fill="#fb923c" fillOpacity="0.18" />
            <circle cx="520" cy="74" r="24" fill="#f97316" fillOpacity="0.28" />

            <path
              d="M0 198 Q 170 150 380 185 T 800 170 L 800 260 L 0 260 Z"
              className="fill-[#edd9be]/70 dark:fill-orange-950/35"
            />
            <path
              d="M0 218 Q 230 175 490 210 T 800 198 L 800 260 L 0 260 Z"
              className="fill-[#e4c8a3]/55 dark:fill-orange-900/25"
            />

            <g className="fill-[#c2410c]/20 dark:fill-orange-400/15">
              <ellipse cx="115" cy="184" rx="16" ry="24" />
              <rect x="113" y="200" width="4" height="18" rx="2" />
              <ellipse cx="645" cy="176" rx="14" ry="22" />
              <rect x="643" y="191" width="4" height="16" rx="2" />
              <ellipse cx="688" cy="185" rx="11" ry="17" />
              <rect x="686" y="197" width="3.5" height="13" rx="1.5" />
            </g>
          </svg>

          <div className="relative p-4 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-2.5">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                  {greeting.label}
                </h2>

                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#ea580c] to-[#9a3412] text-white font-bold text-sm flex items-center justify-center shadow-sm ring-2 ring-white/80 dark:ring-zinc-800 shrink-0">
                    {getInitials(currentUser.internalName)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100 truncate">
                      {currentUser.internalName}
                    </div>
                    <div className="text-xs text-zinc-600 dark:text-zinc-300 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className="font-medium text-[#c2410c] dark:text-orange-400">
                        {roleLabel(sessionRole)}
                      </span>
                      {currentUser.staffCode && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums font-semibold">
                            {currentUser.staffCode}
                          </span>
                        </>
                      )}
                      {userUnitName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{userUnitName}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSmartHeroAttendanceClick}
                title="Bấm để chấm công nhanh"
                className="shrink-0 rounded-2xl bg-white/90 dark:bg-zinc-900/90 border border-[#e6dfd3] dark:border-zinc-700 px-3 py-1.5 shadow-xs flex flex-col items-center cursor-pointer hover:border-orange-500 transition-colors touch-manipulation"
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                  Chấm công
                </span>
                <span className="text-xs font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100 mt-0.5">
                  {liveClockText}
                </span>
              </button>
            </div>

            <p className="text-center text-xs sm:text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Chúc bạn một ngày làm việc hiệu quả
            </p>

            <button
              type="button"
              onClick={handleSmartHeroAttendanceClick}
              className="w-full text-left rounded-2xl p-4 sm:p-5 bg-gradient-to-r from-[#c2410c] via-[#ea580c] to-[#f97316] hover:from-[#9a3412] hover:via-[#c2410c] hover:to-[#ea580c] text-white shadow-[0_10px_25px_rgba(234,88,12,0.28)] active:scale-[0.99] transition-all flex items-center justify-between gap-3.5 cursor-pointer touch-manipulation"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white text-[#c2410c] flex items-center justify-center shrink-0 shadow-sm">
                  {activeCheckOutCandidate ? (
                    <LogOut className="w-6 h-6" />
                  ) : (
                    <Hand className="w-6 h-6" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-base sm:text-lg font-bold tracking-tight flex items-center gap-2">
                    <span>
                      {activeCheckOutCandidate ? 'Check-out kết thúc ca' : 'Chấm công'}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-orange-50/95 line-clamp-2 mt-0.5">
                    {heroSubtitle}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-white/90 shrink-0" />
            </button>
          </div>
        </section>
      ) : null}

      {/* MANAGER+ VIEW: iPOS HRM-inspired 2-column Desktop Web Overview in HCN Warm Orange Palette */}
      {!isStaffSelfAttendance ? (
        <div className="space-y-4">
          {/* Compact Greeting + Top Filter Strip */}
          <section
            data-tour="home-hero-card"
            className="rounded-2xl bg-[#fdfcfa] dark:bg-[#232427] border border-[#e6dfd3] dark:border-zinc-800 p-3.5 sm:p-4 space-y-3 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#ea580c] to-[#9a3412] text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                  {getInitials(currentUser.internalName)}
                </div>
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100 truncate">
                    {greeting.label}, {currentUser.internalName}
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className="font-semibold text-[#c2410c] dark:text-orange-400">
                      {roleLabel(sessionRole)}
                    </span>
                    {currentUser.staffCode && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{currentUser.staffCode}</span>
                      </>
                    )}
                    {userUnitName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{userUnitName}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{liveClockText}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canExportAttendancePdf && (
                  <button
                    type="button"
                    onClick={() => void handleExportAttendancePdf()}
                    disabled={exportingAttendancePdf}
                    aria-label="Xuất báo cáo chấm công PDF"
                    title="Xuất bảng chấm công kỳ đang chọn ra file PDF"
                    className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-orange-500/60 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors"
                  >
                    {exportingAttendancePdf ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-[#c2410c] dark:text-orange-400 shrink-0" />
                    )}
                    <span>Xuất PDF công</span>
                  </button>
                )}
                {canAccessTakeaway && canManageAttendanceRecordsRole(sessionRole) && (
                  <button
                    type="button"
                    onClick={() => onOpenTakeawayAttendance('monthly_punctuality')}
                    title="Xem tổng hợp chuyên cần và đi muộn theo tháng"
                    className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-orange-500/60 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    <BarChart3 className="w-3.5 h-3.5 text-[#c2410c] dark:text-orange-400 shrink-0" />
                    <span>Chuyên cần tháng</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    canAccessTakeaway ? onOpenTakeawayAttendance('default') : onOpenOpeningSchedule()
                  }
                  className="min-h-[38px] px-3 rounded-xl bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-500/30 text-[#c2410c] dark:text-orange-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-orange-100/80 dark:hover:bg-orange-950/50 cursor-pointer whitespace-nowrap"
                >
                  <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Quản lý công</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenPendingApprovals}
                  className="min-h-[38px] px-3 rounded-xl bg-[#f6f4ef] dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-orange-500/60 cursor-pointer whitespace-nowrap"
                >
                  <span className="font-mono tabular-nums font-bold text-[#c2410c] dark:text-orange-400">
                    {totalManagerPendingCount}
                  </span>
                  <span>chờ duyệt</span>
                </button>
              </div>
            </div>

            {pdfExportError && (
              <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 px-3 py-2 flex items-center justify-between gap-2 text-xs text-red-700 dark:text-red-300">
                <span>{pdfExportError}</span>
                <button
                  type="button"
                  onClick={() => setPdfExportError(null)}
                  aria-label="Đóng thông báo lỗi xuất PDF"
                  className="p-0.5 rounded hover:bg-red-100 dark:hover:bg-red-900/40 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Filter Row: Unit · Period / Date · Lọc · Làm mới · Tùy chỉnh */}
            <div className="pt-2.5 border-t border-[#eee6d9] dark:border-zinc-800 flex flex-wrap items-center gap-2">
              <div className="min-w-[180px] flex-1 sm:flex-none sm:w-64">
                <select
                  aria-label="Chọn đơn vị / cửa hàng thống kê"
                  value={overviewStoreFilter}
                  onChange={(e) => setOverviewStoreFilter(e.target.value)}
                  className="w-full min-h-[38px] px-3 text-xs font-medium bg-[#f6f4ef] dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100"
                >
                  {(scopedStores.length > 1 || scopedStores.length === 0) && (
                    <option value="all">
                      Tất cả đơn vị ({scopedStores.length > 0 ? scopedStores.length : scopedKiosks.length})
                    </option>
                  )}
                  {scopedStores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code ? `${s.code} - ` : ''}{s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 sm:contents w-full min-w-0">
                <select
                  aria-label="Chọn khoảng thời gian thống kê"
                  value={overviewPeriod}
                  onChange={(e) => setOverviewPeriod(e.target.value as OverviewPeriodPreset)}
                  className="flex-1 min-w-0 sm:flex-none min-h-[38px] px-2.5 sm:px-3 text-xs font-medium bg-[#f6f4ef] dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 truncate"
                >
                  <option value="today">Hôm nay ({formatFullDisplayDate(todayYMD)})</option>
                  <option value="yesterday">Hôm qua</option>
                  <option value="this_week">Tuần này</option>
                  <option value="this_month">Tháng này</option>
                  <option value="custom">Chọn ngày cụ thể...</option>
                </select>

                <button
                  type="button"
                  onClick={() => void handleRefreshOverview()}
                  className="min-h-[38px] px-3.5 sm:px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
                >
                  <span>Lọc</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleRefreshOverview()}
                  disabled={refreshingOverview}
                  aria-label="Làm mới dữ liệu tổng quan"
                  title="Làm mới dữ liệu"
                  className="min-h-[38px] min-w-[38px] px-2 rounded-xl bg-zinc-800 dark:bg-zinc-700 hover:bg-zinc-700 dark:hover:bg-zinc-600 text-white inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-60 touch-manipulation"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingOverview ? 'animate-spin' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={() => setCustomizeOpen((v) => !v)}
                  aria-label="Tùy chỉnh chỉ số hiển thị"
                  aria-expanded={customizeOpen}
                  title="Tùy chỉnh chỉ số hiển thị"
                  className={`sm:ml-auto min-h-[38px] min-w-[38px] px-2 rounded-xl border inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors touch-manipulation ${
                    customizeOpen
                      ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/30 text-[#c2410c] dark:text-orange-400'
                      : 'border-[#e6dfd3] dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:border-orange-500/60'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
              </div>

              {overviewPeriod === 'custom' && (
                <DateInputDMY
                  ariaLabel="Chọn ngày thống kê cụ thể"
                  value={overviewCustomDate}
                  onChange={(ymd) => setOverviewCustomDate(ymd)}
                  className="w-full sm:w-[155px] min-h-[38px] px-2.5 text-xs font-mono bg-[#f6f4ef] dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100"
                />
              )}
            </div>

            {customizeOpen && (
              <div className="rounded-xl bg-[#f6f4ef] dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-700 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Chọn chỉ số hiển thị trong Tổng quan ngày
                  </span>
                  <button
                    type="button"
                    onClick={() => setVisibleMetrics(DEFAULT_OVERVIEW_VISIBLE_METRICS)}
                    className="text-[11px] font-semibold text-[#c2410c] dark:text-orange-400 hover:underline cursor-pointer"
                  >
                    Hiển thị tất cả
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {OVERVIEW_METRIC_DEFS.map((m) => (
                    <label
                      key={`toggle_${m.key}`}
                      className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer select-none py-1"
                    >
                      <input
                        type="checkbox"
                        checked={visibleMetrics[m.key]}
                        onChange={(e) =>
                          setVisibleMetrics((prev) => ({
                            ...prev,
                            [m.key]: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 accent-orange-600 rounded cursor-pointer"
                      />
                      <span>{m.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Standalone Tổng quan Khai Trương Overview Strip (Compact 4-in-1-Row, Synchronized with selected period) */}
          {canAccessOpening && (
            <section
              aria-label="Tổng quan Khai Trương"
              className="rounded-2xl bg-[#fdfcfa] dark:bg-[#232427] border border-[#e6dfd3] dark:border-zinc-800 p-3 sm:px-3.5 sm:py-3 space-y-2 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#eee6d9] dark:border-zinc-800">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                  <h3 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                    Tổng quan Khai Trương
                  </h3>
                  <span aria-hidden="true" className="text-zinc-400 text-xs">
                    ·
                  </span>
                  <span className="text-[11px] sm:text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 truncate">
                    {overviewPeriodDisplayText}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-[11px] sm:text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => void handleExportOpeningPdf()}
                    disabled={exportingOpeningPdf}
                    aria-label="Xuất báo cáo lịch khai trương PDF"
                    title="Xuất báo cáo lịch trình khai trương trong kỳ ra file PDF"
                    className="h-7 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 hover:border-orange-500/60 hover:text-[#c2410c] dark:hover:text-orange-400 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors"
                  >
                    {exportingOpeningPdf ? (
                      <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                    ) : (
                      <FileText className="w-3 h-3 text-[#c2410c] dark:text-orange-400 shrink-0" />
                    )}
                    <span>Xuất PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenOpeningSchedule}
                    className="text-[#c2410c] dark:text-orange-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Lịch khai trương</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  {onOpenOpeningMap && (
                    <button
                      type="button"
                      onClick={onOpenOpeningMap}
                      className="text-zinc-600 dark:text-zinc-300 hover:text-[#c2410c] dark:hover:text-orange-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Bản đồ
                    </button>
                  )}
                  {onOpenOpeningDayOff && (
                    <button
                      type="button"
                      onClick={onOpenOpeningDayOff}
                      className="text-zinc-600 dark:text-zinc-300 hover:text-[#c2410c] dark:hover:text-orange-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Báo lịch off
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
                <button
                  type="button"
                  onClick={onOpenOpeningSchedule}
                  className="rounded-xl bg-[#f6f4ef] dark:bg-[#28292c] border border-[#ece4d8] dark:border-zinc-800 hover:bg-orange-50/80 dark:hover:bg-orange-950/30 hover:border-orange-300 dark:hover:border-orange-500/50 hover:-translate-y-0.5 hover:shadow-sm active:translate-y-0 transition-[transform,background-color,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none motion-reduce:hover:translate-y-0 px-2 py-2 sm:px-3 sm:py-2 text-left cursor-pointer touch-manipulation flex flex-col justify-between gap-1 min-h-[54px] sm:min-h-[58px] min-w-0"
                >
                  <div className="flex items-baseline justify-between gap-1 min-w-0">
                    <span className="text-base sm:text-xl font-bold font-mono tabular-nums text-[#c2410c] dark:text-orange-400 leading-none shrink-0">
                      {openingOverviewStats.openingsCount}
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 truncate">
                      {openingOverviewStats.upcomingActiveCount} mở
                    </span>
                  </div>
                  <div className="text-[11px] sm:text-xs font-semibold text-zinc-700 dark:text-zinc-200 leading-tight truncate">
                    <span className="sm:hidden">Điểm KT</span>
                    <span className="hidden sm:inline">Điểm khai trương</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={onOpenOpeningSchedule}
                  className="rounded-xl bg-[#f6f4ef] dark:bg-[#28292c] border border-[#ece4d8] dark:border-zinc-800 hover:bg-orange-50/80 dark:hover:bg-orange-950/30 hover:border-orange-300 dark:hover:border-orange-500/50 hover:-translate-y-0.5 hover:shadow-sm active:translate-y-0 transition-[transform,background-color,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none motion-reduce:hover:translate-y-0 px-2 py-2 sm:px-3 sm:py-2 text-left cursor-pointer touch-manipulation flex flex-col justify-between gap-1 min-h-[54px] sm:min-h-[58px] min-w-0"
                >
                  <div className="flex items-baseline justify-between gap-1 min-w-0">
                    <span className="text-base sm:text-xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 leading-none shrink-0">
                      {openingOverviewStats.assignedStaffCount}
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 truncate">
                      {openingOverviewStats.assignmentSlotsCount} lượt
                    </span>
                  </div>
                  <div className="text-[11px] sm:text-xs font-semibold text-zinc-700 dark:text-zinc-200 leading-tight truncate">
                    <span className="sm:hidden">Nhân sự</span>
                    <span className="hidden sm:inline">Nhân sự phân công</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={onOpenOpeningSchedule}
                  className="rounded-xl bg-[#f6f4ef] dark:bg-[#28292c] border border-[#ece4d8] dark:border-zinc-800 hover:bg-orange-50/80 dark:hover:bg-orange-950/30 hover:border-orange-300 dark:hover:border-orange-500/50 hover:-translate-y-0.5 hover:shadow-sm active:translate-y-0 transition-[transform,background-color,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none motion-reduce:hover:translate-y-0 px-2 py-2 sm:px-3 sm:py-2 text-left cursor-pointer touch-manipulation flex flex-col justify-between gap-1 min-h-[54px] sm:min-h-[58px] min-w-0"
                >
                  <div className="flex items-baseline justify-between gap-1 min-w-0">
                    <span
                      className={`text-base sm:text-xl font-bold font-mono tabular-nums leading-none shrink-0 ${
                        openingOverviewStats.assignmentSlotsCount === 0
                          ? 'text-zinc-900 dark:text-zinc-100'
                          : openingOverviewStats.pendingCount === 0 && openingOverviewStats.busyCount === 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-[#c2410c] dark:text-orange-400'
                      }`}
                    >
                      {openingOverviewStats.confirmationRate}%
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 truncate">
                      {openingOverviewStats.confirmedCount}/{openingOverviewStats.assignmentSlotsCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 min-w-0 text-[11px] sm:text-xs leading-tight">
                    <span className="font-semibold text-zinc-700 dark:text-zinc-200 truncate">
                      Xác nhận
                    </span>
                    <span className="hidden sm:inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                      <span
                        className={
                          openingOverviewStats.pendingCount > 0
                            ? 'font-semibold text-amber-700 dark:text-amber-400'
                            : ''
                        }
                      >
                        Chờ {openingOverviewStats.pendingCount}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          openingOverviewStats.busyCount > 0
                            ? 'font-semibold text-red-600 dark:text-red-400'
                            : ''
                        }
                      >
                        Bận {openingOverviewStats.busyCount}
                      </span>
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={onOpenOpeningDayOff || onOpenOpeningSchedule}
                  className="rounded-xl bg-[#f6f4ef] dark:bg-[#28292c] border border-[#ece4d8] dark:border-zinc-800 hover:bg-orange-50/80 dark:hover:bg-orange-950/30 hover:border-orange-300 dark:hover:border-orange-500/50 hover:-translate-y-0.5 hover:shadow-sm active:translate-y-0 transition-[transform,background-color,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none motion-reduce:hover:translate-y-0 px-2 py-2 sm:px-3 sm:py-2 text-left cursor-pointer touch-manipulation flex flex-col justify-between gap-1 min-h-[54px] sm:min-h-[58px] min-w-0"
                >
                  <div className="flex items-baseline justify-between gap-1 min-w-0">
                    <span
                      className={`text-base sm:text-xl font-bold font-mono tabular-nums leading-none shrink-0 ${
                        openingOverviewStats.dayOffCount > 0
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-zinc-900 dark:text-zinc-100'
                      }`}
                    >
                      {openingOverviewStats.dayOffCount}
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 truncate">
                      {openingOverviewStats.dayOffStaffCount} người
                    </span>
                  </div>
                  <div className="text-[11px] sm:text-xs font-semibold text-zinc-700 dark:text-zinc-200 leading-tight truncate">
                    <span className="sm:hidden">Lịch off</span>
                    <span className="hidden sm:inline">Lịch nghỉ off</span>
                  </div>
                </button>
              </div>
            </section>
          )}

          {/* 2-Column Desktop Overview Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* LEFT COLUMN: Hero Shift Summary Banner + 8 KPIs + Operations & Branch Hours + Approval Queue */}
            <div className="lg:col-span-7 space-y-4">
              {/* Hero Work-Shift Summary Banner */}
              <section className="relative overflow-hidden rounded-2xl border border-[#eadbc8] dark:border-zinc-800 bg-gradient-to-br from-[#fff3e6] via-[#fbf5ed] to-[#f4e4d0] dark:from-[#2c2119] dark:via-[#262322] dark:to-[#1f1e21] p-5 shadow-xs">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 320 180"
                  className="hidden sm:block absolute right-0 bottom-0 h-full w-64 pointer-events-none select-none opacity-85"
                >
                  <circle cx="220" cy="70" r="52" className="fill-orange-200/50 dark:fill-orange-500/10" />
                  <rect x="135" y="118" width="160" height="46" rx="8" className="fill-[#e6cbb0] dark:fill-zinc-800" />
                  <rect x="148" y="90" width="52" height="28" rx="6" className="fill-[#c2410c]/20 dark:fill-orange-500/20" />
                  <circle cx="215" cy="74" r="16" className="fill-[#c2410c]/30 dark:fill-orange-400/25" />
                  <path
                    d="M192 118 C192 98 238 98 238 118 Z"
                    className="fill-[#ea580c]/35 dark:fill-orange-500/25"
                  />
                  <rect x="255" y="96" width="22" height="22" rx="4" className="fill-[#9a3412]/25 dark:fill-orange-300/20" />
                  <path
                    d="M266 84 Q269 78 265 73 M273 86 Q276 80 272 75"
                    stroke="#ea580c"
                    strokeOpacity="0.45"
                    strokeWidth="2"
                    fill="none"
                    strokeLinecap="round"
                  />
                </svg>

                <div className="relative space-y-3 max-w-md">
                  <div>
                    <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Tổng ca làm việc
                      <span className="ml-2 font-mono text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
                        ({overviewDateRange.start === overviewDateRange.end
                          ? formatFullDisplayDate(overviewDateRange.start)
                          : `${overviewDateRange.start} → ${overviewDateRange.end}`})
                      </span>
                    </div>
                    <div className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-50 mt-1">
                      {managerDailyStats.scheduledCount}
                    </div>
                  </div>

                  <div className="border-t border-[#e5d2ba] dark:border-zinc-700/70 pt-3 space-y-1.5 text-xs sm:text-sm">
                    <div className="flex items-center gap-2.5 tabular-nums">
                      <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100 min-w-[28px]">
                        {managerDailyStats.scheduledStaffCount}
                      </span>
                      <span className="text-zinc-700 dark:text-zinc-300">
                        Nhân viên được xếp lịch
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 tabular-nums">
                      <span className="font-mono font-bold text-[#c2410c] dark:text-orange-400 min-w-[28px]">
                        {managerDailyStats.checkedInStaffCount}
                      </span>
                      <span className="text-zinc-700 dark:text-zinc-300">
                        Nhân viên đã chấm công
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              {/* 8 KPI Metric Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {OVERVIEW_METRIC_DEFS.filter((m) => visibleMetrics[m.key]).map((m) => {
                  const value = managerDailyStats[m.key];
                  const isAlert =
                    value > 0 &&
                    (m.key === 'late' ||
                      m.key === 'early_checkout' ||
                      m.key === 'forgot_checkin' ||
                      m.key === 'forgot_checkout' ||
                      m.key === 'unexcused_absence');
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() =>
                        canAccessTakeaway
                          ? onOpenTakeawayAttendance('default')
                          : onOpenOpeningSchedule()
                      }
                      className="rounded-xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 hover:border-orange-500/60 transition-colors p-3.5 text-left cursor-pointer touch-manipulation flex flex-col justify-between min-h-[78px] shadow-xs"
                    >
                      <span
                        className={`text-xl font-bold font-mono tabular-nums ${
                          isAlert
                            ? 'text-red-600 dark:text-red-400'
                            : value > 0
                            ? 'text-[#c2410c] dark:text-orange-400'
                            : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {value}
                      </span>
                      <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300 mt-1 truncate">
                        {m.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Operations & Branch Month Hours */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        Vận hành Quầy & Lương
                      </h4>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed tabular-nums">
                        Đang có{' '}
                        <strong className="text-zinc-900 dark:text-zinc-100">
                          {managerDailyStats.scheduledCount}
                        </strong>{' '}
                        ca trực quầy trong kỳ chọn.
                        {understaffedAlerts7d.length > 0 && (
                          <span className="block mt-1 font-semibold text-amber-700 dark:text-amber-400">
                            Cảnh báo thiếu người: {understaffedAlerts7d.length} ca trong 7 ngày tới
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-orange-100/80 dark:bg-orange-500/15 text-[#c2410c] dark:text-orange-400 flex items-center justify-center shrink-0">
                      <Store className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
                    {onOpenUnifiedSchedule && (
                      <button
                        type="button"
                        onClick={onOpenUnifiedSchedule}
                        className="text-[#c2410c] dark:text-orange-400 hover:underline cursor-pointer"
                      >
                        Lịch tổng hợp
                      </button>
                    )}
                    {canAccessTakeaway && (
                      <button
                        type="button"
                        onClick={onOpenTakeawayKiosks}
                        className="text-[#c2410c] dark:text-orange-400 hover:underline cursor-pointer tabular-nums"
                      >
                        Phân ca{understaffedAlerts7d.length > 0 ? ` (Thiếu ${understaffedAlerts7d.length})` : ''}
                      </button>
                    )}
                    {canAccessTakeaway && onOpenShiftAvailability && (
                      <button
                        type="button"
                        onClick={onOpenShiftAvailability}
                        className="text-[#c2410c] dark:text-orange-400 hover:underline cursor-pointer"
                      >
                        Lịch rảnh NV
                      </button>
                    )}
                    {canAccessTakeaway && onOpenChecklistAudit && (
                      <button
                        type="button"
                        onClick={onOpenChecklistAudit}
                        className="text-[#c2410c] dark:text-orange-400 hover:underline cursor-pointer tabular-nums"
                      >
                        Giám sát Checklist{checklistAlertCount > 0 ? ` (${checklistAlertCount})` : ''}
                      </button>
                    )}
                    {onOpenPayrollConfig && (
                      <button
                        type="button"
                        onClick={onOpenPayrollConfig}
                        className="text-[#c2410c] dark:text-orange-400 hover:underline cursor-pointer"
                      >
                        Cấu hình lương
                      </button>
                    )}
                    {onOpenMySalary && (
                      <button
                        type="button"
                        onClick={() => onOpenMySalary({ focusOfficial: unconfirmedPayslipCount > 0 })}
                        className="text-[#c2410c] dark:text-orange-400 hover:underline cursor-pointer"
                      >
                        Lương của tôi
                      </button>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        Tổng giờ công chi nhánh
                      </h4>
                      <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                        ({monthPeriodLabel})
                      </span>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Tổng giờ công thực tế phục vụ đối soát và tính lương tháng.
                    </p>
                    <div className="pt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1 tabular-nums">
                      <span className="text-xl font-bold font-mono text-[#c2410c] dark:text-orange-400">
                        {formatHoursMinutesFromMs(branchMonthWorkStats.totalMs)}
                      </span>
                      <span className="text-xs text-zinc-600 dark:text-zinc-300">
                        <strong>{branchMonthWorkStats.shiftCount}</strong> lượt công ·{' '}
                        <strong>{branchMonthWorkStats.staffCount}</strong> nhân sự
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                    {canAccessTakeaway && (
                      <button
                        type="button"
                        onClick={() => onOpenTakeawayAttendance('default')}
                        className="text-[#c2410c] dark:text-orange-400 hover:underline cursor-pointer"
                      >
                        Mở bảng chấm công
                      </button>
                    )}
                    {onOpenPayrollEstimate && (
                      <button
                        type="button"
                        onClick={() => onOpenPayrollEstimate(overviewStoreFilter)}
                        className="text-[#c2410c] dark:text-orange-400 hover:underline cursor-pointer"
                      >
                        Bảng tính lương dự kiến
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Manager Approval Queue Card */}
              <section className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 overflow-hidden">
                <div className="px-4 py-3 border-b border-[#e6dfd3] dark:border-zinc-800 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    Hàng đợi cần duyệt ({totalManagerPendingCount})
                  </h3>
                  <button
                    type="button"
                    onClick={onOpenTasks}
                    className="text-xs font-semibold text-[#c2410c] dark:text-orange-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>Tất cả tác vụ</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {totalManagerPendingCount === 0 ? (
                  <div className="p-5 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    Hiện không có đề xuất, đổi ca, sự cố điểm bán hay khiếu nại lương nào đang chờ bạn xử lý.
                  </div>
                ) : (
                  <div className="divide-y divide-[#eee6d9] dark:divide-zinc-800">
                    {managerPendingAdjustments.slice(0, 4).map((req) => {
                      const adjLocked = isShiftDateLocked(
                        req.workDate,
                        req.kioskId,
                        req.storeId
                      ).locked;
                      return (
                        <div key={`mgr_adj_${req.id}`} className="p-3.5 space-y-1.5 bg-orange-50/40 dark:bg-orange-950/15">
                          <div className="flex items-start justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                Bổ sung công · {req.userName}
                              </div>
                              <div className="text-[11px] font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                                {formatFullDisplayDate(req.workDate)} · {req.shiftName}
                              </div>
                            </div>
                            {adjLocked ? (
                              <span
                                title="Kỳ lương tháng này đã chốt chính thức"
                                className="min-h-[34px] px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 text-[11px] font-medium inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                              >
                                <Lock className="w-3 h-3" />
                                <span>Đã chốt kỳ</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={busyReviewId === req.id}
                                onClick={async () => {
                                  setBusyReviewId(req.id);
                                  try {
                                    await onReviewAdjustment(req.id, 'approved');
                                  } finally {
                                    setBusyReviewId(null);
                                  }
                                }}
                                className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                                <span>Duyệt</span>
                              </button>
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-600 dark:text-zinc-400 line-clamp-1">{req.reason}</p>
                        </div>
                      );
                    })}

                    {managerPendingAdvances.slice(0, 4).map((req) => {
                      const step = canActorReviewSalaryAdvanceStep({
                        actorUid,
                        actorUserId: currentUser.id,
                        actorRole: sessionRole,
                        actorAssignedStoreIds: assignedStoreIds,
                        actorAssignedKioskIds: assignedKioskIds,
                        request: req,
                      });
                      const advStoreId =
                        req.storeId ||
                        (req.kioskId ? kioskMap.get(req.kioskId)?.storeId || '' : '');
                      const advLocked = isPayrollPeriodLockedForMonthAndStore({
                        periods: payrollPeriods,
                        targetMonth: req.targetMonth,
                        storeId: advStoreId,
                      });
                      return (
                        <div key={`mgr_adv_${req.id}`} className="p-3.5 space-y-1.5 bg-amber-50/40 dark:bg-amber-950/15">
                          <div className="flex items-start justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                Ứng lương · {req.userName}
                              </div>
                              <div className="text-[11px] font-mono tabular-nums font-bold text-[#c2410c] dark:text-orange-400">
                                {formatCurrencyVND(req.amount)} · Kỳ {req.targetMonth}
                              </div>
                            </div>
                            {advLocked ? (
                              <span
                                title="Kỳ lương tháng này đã chốt chính thức"
                                className="min-h-[34px] px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 text-[11px] font-medium inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                              >
                                <Lock className="w-3 h-3" />
                                <span>Đã chốt kỳ</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={busyReviewId === req.id}
                                onClick={async () => {
                                  setBusyReviewId(req.id);
                                  try {
                                    await onReviewAdvance(req.id, 'approved');
                                  } finally {
                                    setBusyReviewId(null);
                                  }
                                }}
                                className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                                <span>{step === 'stage1' ? 'Duyệt C1' : 'Chốt duyệt'}</span>
                              </button>
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-600 dark:text-zinc-400 line-clamp-1">{req.reason}</p>
                        </div>
                      );
                    })}
                    {managerPendingSwaps.slice(0, 3).map((sw) => (
                      <div key={`mgr_sw_${sw.id}`} className="p-3.5 space-y-1.5 bg-sky-50/40 dark:bg-sky-950/15">
                        <div className="flex items-start justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                              {sw.swapMode === 'two_way_swap' ? 'Đổi ca 2 chiều' : 'Thay ca'} · {sw.requesterName} ↔ {sw.targetName}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                              {formatFullDisplayDate(sw.workDate)} · {sw.sourceShiftName}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenTakeawayAttendance('shift_swap')}
                            className="min-h-[34px] px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
                          >
                            <span>Xem & duyệt</span>
                          </button>
                        </div>
                        <p className="text-[11px] text-zinc-600 dark:text-zinc-400 line-clamp-1">{sw.reason}</p>
                      </div>
                    ))}
                    {feedbackPendingCount > 0 && onOpenTakeawayFeedback && (
                      <div className="p-3.5 flex items-center justify-between gap-2 bg-rose-50/40 dark:bg-rose-950/15">
                        <div className="min-w-0 text-xs">
                          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                            Phản hồi sự cố điểm bán ({feedbackPendingCount})
                          </div>
                          <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                            Đang có sự cố thiết bị/vật tư hoặc checklist chưa xử lý xong.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenTakeawayFeedback('unresolved')}
                          className="min-h-[34px] px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          <span>Xử lý ngay</span>
                        </button>
                      </div>
                    )}
                    {disputedPayslipCount > 0 && onOpenPayrollEstimate && (
                      <div className="p-3.5 flex items-center justify-between gap-2 bg-red-50/40 dark:bg-red-950/15">
                        <div className="min-w-0 text-xs">
                          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                            Phiếu lương báo sai sót ({disputedPayslipCount})
                          </div>
                          <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                            Nhân viên yêu cầu rà soát phiếu lương chính thức đã chốt.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPayrollEstimate(overviewStoreFilter, { ackFilter: 'disputed' })
                          }
                          className="min-h-[34px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          <span>Mở rà soát</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </section>
            </div>

            {/* RIGHT COLUMN: Warm Orange Daily Payroll Forecast Card + Live Shift Roster */}
            <div className="lg:col-span-5 space-y-4">
              {/* Warm Orange Gradient Daily Payroll Forecast Card */}
              <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#ea580c] via-[#d94e0c] to-[#9a3412] text-white p-5 shadow-md">
                <div
                  aria-hidden="true"
                  className="absolute -right-8 -top-8 w-36 h-36 rounded-full bg-white/10 pointer-events-none"
                />
                <div
                  aria-hidden="true"
                  className="absolute right-12 -bottom-10 w-28 h-28 rounded-full bg-white/5 pointer-events-none"
                />

                <div className="relative flex items-center justify-between gap-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 min-w-0">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight truncate">
                          {formatCurrencyVND(dailyPayrollSummary.projectedTotalVnd)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleRefreshOverview()}
                          aria-label="Cập nhật lương dự kiến"
                          title="Cập nhật lại số liệu lương ngày"
                          className="w-6 h-6 rounded-md bg-white/15 hover:bg-white/25 inline-flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <RefreshCw className={`w-3 h-3 ${refreshingOverview ? 'animate-spin' : ''}`} />
                        </button>
                      </div>
                      <div className="text-xs text-orange-100/95 font-medium mt-1">
                        Tổng lương ngày dự kiến
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight truncate">
                        {formatCurrencyVND(dailyPayrollSummary.accruedToNowTotalVnd)}
                      </div>
                      <div className="text-xs text-orange-100/95 font-medium mt-1">
                        Tổng lương ngày tới thời điểm hiện tại
                      </div>
                    </div>
                  </div>

                  {onOpenPayrollEstimate && (
                    <button
                      type="button"
                      onClick={() => onOpenPayrollEstimate(overviewStoreFilter)}
                      aria-label="Mở bảng tính lương dự kiến chi tiết"
                      title="Xem chi tiết Bảng tính lương dự kiến"
                      className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  )}
                </div>

                <div className="relative mt-3 pt-2.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-[11px] text-orange-50/90 tabular-nums">
                  <span>
                    Ngày {formatFullDisplayDate(activeTargetWorkDate)} · {dailyPayrollSummary.shiftCount} ca · {dailyPayrollSummary.staffCount} nhân sự
                  </span>
                  {dailyPayrollSummary.unconfiguredShiftCount > 0 && onOpenPayrollConfig ? (
                    <button
                      type="button"
                      onClick={onOpenPayrollConfig}
                      className="underline hover:text-white font-semibold cursor-pointer"
                    >
                      {dailyPayrollSummary.unconfiguredShiftCount} ca chưa cài đơn giá
                    </button>
                  ) : onOpenPayrollEstimate ? (
                    <button
                      type="button"
                      onClick={() => onOpenPayrollEstimate(overviewStoreFilter)}
                      className="underline hover:text-white font-semibold cursor-pointer"
                    >
                      Mở bảng tính lương
                    </button>
                  ) : null}
                </div>
              </section>

              {/* Live Shift Roster Card */}
              <section className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 space-y-4 shadow-xs">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#eee6d9] dark:border-zinc-800">
                  <div>
                    <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      Trạng thái chấm công theo ca
                    </h3>
                    <p className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                      {formatFullDisplayDate(activeTargetWorkDate)} · {rosterGroups.length} khung ca
                    </p>
                  </div>
                  {canAccessTakeaway && (
                    <button
                      type="button"
                      onClick={() => onOpenTakeawayAttendance('default')}
                      className="text-xs font-semibold text-[#c2410c] dark:text-orange-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <span>Chi tiết</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {rosterGroups.length === 0 ? (
                  <div className="py-8 text-center space-y-2">
                    <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      Chưa có ca trực được xếp trong ngày {formatFullDisplayDate(activeTargetWorkDate)} cho phạm vi đã chọn.
                    </p>
                    {canAccessTakeaway && (
                      <button
                        type="button"
                        onClick={onOpenTakeawayKiosks}
                        className="text-xs font-semibold text-[#c2410c] dark:text-orange-400 hover:underline cursor-pointer"
                      >
                        Mở Phân ca để xếp lịch
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {rosterGroups.map((group) => (
                      <div key={group.key} className="space-y-2">
                        <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100 font-mono tabular-nums">
                          [{group.kioskCode}] {group.kioskName} [{group.startTime}-{group.endTime}]
                        </div>

                        <div className="space-y-2">
                          {group.rows.map(({ shift, user, attendance }) => {
                            const displayName = user?.internalName || shift.userId;
                            const roleOrDept = user?.department?.trim() || (user ? roleLabel(user.role) : 'Nhân viên');

                            const checkInClock = attendance?.checkInAt ? formatClock(attendance.checkInAt) : null;
                            const checkInStatusLabel = !checkInClock
                              ? 'Chưa check-in'
                              : attendance?.checkInStatus === 'late'
                              ? `Checkin ${checkInClock} - Đi trễ`
                              : `Checkin ${checkInClock} - Đúng giờ`;
                            const checkInTextClass = !checkInClock
                              ? 'text-zinc-500 dark:text-zinc-400'
                              : attendance?.checkInStatus === 'late'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-emerald-600 dark:text-emerald-400';

                            const checkOutClock = attendance?.checkOutAt ? formatClock(attendance.checkOutAt) : null;
                            const checkOutStatusLabel = !checkOutClock
                              ? checkInClock
                                ? 'Đang trong ca'
                                : null
                              : attendance?.checkOutStatus === 'early_checkout'
                              ? `Checkout ${checkOutClock} - Về sớm`
                              : `Checkout ${checkOutClock} - Đúng giờ`;
                            const checkOutTextClass = !checkOutClock
                              ? 'text-amber-600 dark:text-amber-400'
                              : attendance?.checkOutStatus === 'early_checkout'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-emerald-600 dark:text-emerald-400';

                            return (
                              <div
                                key={shift.id}
                                className="rounded-xl bg-[#f6f4ef] dark:bg-zinc-900/90 border border-[#ece4d8] dark:border-zinc-800 px-3.5 py-2.5 flex items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#ea580c] to-[#9a3412] text-white font-bold text-xs flex items-center justify-center shrink-0">
                                    {getInitials(displayName)}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                      {displayName}
                                    </div>
                                    <div className={`text-[11px] font-medium font-mono tabular-nums ${checkInTextClass}`}>
                                      {checkInStatusLabel}
                                    </div>
                                  </div>
                                </div>

                                <div className="text-right shrink-0">
                                  <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate max-w-[120px]">
                                    {roleOrDept}
                                  </div>
                                  {checkOutStatusLabel && (
                                    <div className={`text-[11px] font-medium font-mono tabular-nums ${checkOutTextClass}`}>
                                      {checkOutStatusLabel}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      ) : (
        /* STAFF VIEW: 4 Quick Tiles + Today's Shifts + Recent Requests */
        <>
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() =>
                canAccessTakeaway ? onOpenTakeawayAttendance('default') : onOpenOpeningSchedule()
              }
              className="text-left rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 hover:border-orange-500/60 transition-colors flex flex-col justify-between min-h-[100px] cursor-pointer touch-manipulation"
            >
              <div className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-500/15 text-[#c2410c] dark:text-orange-400 flex items-center justify-center">
                <CalendarClock className="w-5 h-5" />
              </div>
              <div className="mt-3">
                <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Lịch làm việc
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                  {canAccessTakeaway
                    ? `${upcoming7dShiftsCount} ca trong 7 ngày tới`
                    : `${upcomingOpeningsCount} điểm khai trương`}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                canAccessTakeaway
                  ? onOpenTakeawayAttendance(
                      myPendingPeerSwapsCount > 0 ? 'shift_swap' : 'supplemental_scheduled'
                    )
                  : onOpenTasks()
              }
              className="relative text-left rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 hover:border-orange-500/60 transition-colors flex flex-col justify-between min-h-[100px] cursor-pointer touch-manipulation"
            >
              {totalActionableRequestsBadge > 0 && (
                <span className="absolute top-3 right-3 min-w-[22px] h-[22px] px-1.5 rounded-full bg-orange-600 text-white text-[11px] font-mono font-bold tabular-nums flex items-center justify-center">
                  {totalActionableRequestsBadge}
                </span>
              )}
              <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center justify-center">
                <ClipboardPlus className="w-5 h-5" />
              </div>
              <div className="mt-3">
                <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Yêu cầu
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {myPendingPeerSwapsCount > 0
                    ? `${myPendingPeerSwapsCount} lời mời đổi/nhường ca`
                    : 'Bổ sung công · Đổi / nhường ca'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenMySalary
                  ? onOpenMySalary({ focusOfficial: unconfirmedPayslipCount > 0 })
                  : canAccessTakeaway
                  ? onOpenTakeawaySalary('default')
                  : onOpenTasks()
              }
              className="relative text-left rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 hover:border-orange-500/60 transition-colors flex flex-col justify-between min-h-[100px] cursor-pointer touch-manipulation"
            >
              {unconfirmedPayslipCount > 0 && (
                <span className="absolute top-3 right-3 min-w-[22px] h-[22px] px-1.5 rounded-full bg-orange-600 text-white text-[11px] font-mono font-bold tabular-nums flex items-center justify-center">
                  {unconfirmedPayslipCount}
                </span>
              )}
              <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                <Wallet className="w-5 h-5" />
              </div>
              <div className="mt-3">
                <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex flex-wrap items-baseline gap-x-1.5">
                  <span>Kỳ lương</span>
                  <span className="text-[11px] font-normal font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    ({monthPeriodLabel})
                  </span>
                </div>
                {unconfirmedPayslipCount > 0 ? (
                  <div className="text-[11px] font-semibold text-[#c2410c] dark:text-orange-400 mt-0.5 tabular-nums">
                    {unconfirmedPayslipCount} phiếu lương chờ xác nhận
                  </div>
                ) : (
                  <div className="text-xs font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                    Đã ứng: {formatCurrencyVND(myMonthAdvanceTotal)}
                  </div>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenNotifications}
              className="relative text-left rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 hover:border-orange-500/60 transition-colors flex flex-col justify-between min-h-[100px] cursor-pointer touch-manipulation"
            >
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-3 right-3 min-w-[22px] h-[22px] px-1.5 rounded-full bg-red-600 text-white text-[11px] font-mono font-bold tabular-nums flex items-center justify-center">
                  {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                </span>
              )}
              <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-400 flex items-center justify-center">
                <MessagesSquare className="w-5 h-5" />
              </div>
              <div className="mt-3">
                <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Tin nhắn nội bộ
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                  {unreadNotificationsCount > 0
                    ? `Đang có ${unreadNotificationsCount} tin chưa đọc`
                    : 'Tin nhắn cá nhân, nhóm, kênh & bảng tin'}
                </div>
              </div>
            </button>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-7 rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 overflow-hidden flex flex-col">
              <div className="px-4 py-3.5 border-b border-[#e6dfd3] dark:border-zinc-800 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    Công việc & Ca trực hôm nay
                  </h3>
                  <p className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    {formatFullDisplayDate(todayYMD)}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {canAccessTakeaway && onOpenShiftAvailability && (
                    <button
                      type="button"
                      onClick={onOpenShiftAvailability}
                      className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-[#c2410c] dark:hover:text-orange-400 hover:underline cursor-pointer"
                    >
                      Đăng ký lịch rảnh
                    </button>
                  )}
                  {onOpenUnifiedSchedule && (
                    <button
                      type="button"
                      onClick={onOpenUnifiedSchedule}
                      className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-[#c2410c] dark:hover:text-orange-400 hover:underline cursor-pointer"
                    >
                      Lịch tổng hợp
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      canAccessTakeaway ? onOpenTakeawayAttendance('default') : onOpenTasks()
                    }
                    className="text-xs font-semibold text-[#c2410c] dark:text-orange-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>Xem tất cả</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {todayShifts.length === 0 && todayOpeningAssignments.length === 0 ? (
                <div className="p-6 sm:p-8 text-center flex flex-col items-center justify-center flex-1 space-y-3">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 140 110"
                    className="w-28 h-24 text-orange-500"
                  >
                    <rect
                      x="38"
                      y="20"
                      width="64"
                      height="76"
                      rx="12"
                      className="fill-[#f5ebe0] dark:fill-zinc-800 stroke-[#d9c9b4] dark:stroke-zinc-700"
                      strokeWidth="2"
                    />
                    <rect
                      x="56"
                      y="14"
                      width="28"
                      height="11"
                      rx="5.5"
                      className="fill-orange-600/80"
                    />
                    <line x1="52" y1="42" x2="88" y2="42" className="stroke-zinc-400/70" strokeWidth="3" strokeLinecap="round" />
                    <line x1="52" y1="56" x2="82" y2="56" className="stroke-zinc-400/50" strokeWidth="3" strokeLinecap="round" />
                    <line x1="52" y1="70" x2="74" y2="70" className="stroke-zinc-400/50" strokeWidth="3" strokeLinecap="round" />
                    <circle cx="96" cy="82" r="14" className="fill-orange-600" />
                    <path
                      d="M90 82h12M96 76v12"
                      stroke="white"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                      Hôm nay chưa có ca trực hay lịch khai trương được xếp
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm">
                      Nếu bạn có đi làm ca phát sinh hoặc quên chấm công ca trước, có thể gửi đề xuất ngay.
                    </p>
                  </div>
                  {canAccessTakeaway && (
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onOpenTakeawayAttendance('supplemental_unscheduled')}
                        className="min-h-[40px] px-3.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                      >
                        <ClipboardPlus className="w-3.5 h-3.5" />
                        <span>Đề xuất ca phát sinh</span>
                      </button>
                      <button
                        type="button"
                        onClick={onOpenTakeawayKiosks}
                        className="min-h-[40px] px-3.5 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer touch-manipulation"
                      >
                        Xem lịch phân ca
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-[#eee6d9] dark:divide-zinc-800">
                  {todayShifts.map((shift) => {
                    const kiosk = kioskMap.get(shift.kioskId) || null;
                    const att = attendanceByShiftId.get(shift.id) || null;
                    const canIn = !att?.checkInAt;
                    const canOut = Boolean(att?.checkInAt && !att?.checkOutAt);
                    const done = Boolean(att?.checkInAt && att?.checkOutAt);
                    const shiftLocked = isShiftDateLocked(shift.workDate, shift.kioskId).locked;
                    return (
                      <div
                        key={shift.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 text-xs">
                            <span className="font-mono font-bold text-[#c2410c] dark:text-orange-400">
                              {kiosk?.code || shift.kioskId}
                            </span>
                            <span aria-hidden="true" className="text-zinc-400">·</span>
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                              {kiosk?.name || 'Quầy Takeaway'}
                            </span>
                          </div>
                          <div className="text-xs font-mono tabular-nums text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-zinc-400" />
                            <span>
                              {shift.shiftName} ({shift.startTime} – {shift.endTime})
                            </span>
                          </div>
                          {att && (
                            <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                              Vào: <strong className="text-zinc-800 dark:text-zinc-200">{formatClock(att.checkInAt)}</strong>
                              {att.checkOutAt && (
                                <> · Ra: <strong className="text-zinc-800 dark:text-zinc-200">{formatClock(att.checkOutAt)}</strong></>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {shiftLocked && !done ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                              <Lock className="w-3.5 h-3.5" />
                              <span>Đã chốt kỳ lương</span>
                            </span>
                          ) : (
                            <>
                              {canIn && (
                                <button
                                  type="button"
                                  onClick={() => openCheckIn(shift)}
                                  className="min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                                >
                                  <LogIn className="w-3.5 h-3.5" />
                                  <span>Check-in GPS</span>
                                </button>
                              )}
                              {canOut && att && (
                                <button
                                  type="button"
                                  onClick={() => openCheckOut(shift, att)}
                                  className="min-h-[42px] px-4 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                                >
                                  <LogOut className="w-3.5 h-3.5" />
                                  <span>Check-out</span>
                                </button>
                              )}
                              {!done && (
                                <button
                                  type="button"
                                  onClick={() => onOpenTakeawayAttendance('supplemental_scheduled')}
                                  className="min-h-[42px] px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer touch-manipulation"
                                >
                                  Bổ sung công
                                </button>
                              )}
                            </>
                          )}
                          {done && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Đủ công</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {todayOpeningAssignments.map((asg) => {
                    const op = openingMap.get(asg.openingId);
                    if (!op) return null;
                    const oa = openingAttByAssignmentId.get(asg.id) || null;
                    const times = getOpeningSessionTimes(asg.session);
                    const canIn = !oa?.checkInAt;
                    const canOut = Boolean(oa?.checkInAt && !oa?.checkOutAt);
                    const done = Boolean(oa?.checkInAt && oa?.checkOutAt);
                    const opLocked = isShiftDateLocked(asg.workDate, '', staffPrimaryStoreId).locked;
                    const hasGpsCoords = op.lat !== null && op.lng !== null;
                    return (
                      <div
                        key={`today_op_${asg.id}`}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 text-xs">
                            <span className="font-mono font-bold text-[#c2410c] dark:text-orange-400">
                              Khai trương
                            </span>
                            <span aria-hidden="true" className="text-zinc-400">·</span>
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                              {op.locationName || op.customerName}
                            </span>
                          </div>
                          <div className="text-xs font-mono tabular-nums text-zinc-700 dark:text-zinc-300 flex flex-wrap items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-zinc-400" />
                            <span>
                              {sessionLabel(asg.session)} ({times.startTime} – {times.endTime})
                            </span>
                            <span aria-hidden="true" className="text-zinc-400">·</span>
                            <span className="font-sans text-[11px] text-zinc-500 dark:text-zinc-400">
                              {hasGpsCoords ? 'Kiểm tra GPS 200m' : 'Không cần tọa độ GPS'}
                            </span>
                          </div>
                          {oa && (
                            <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                              Vào: <strong className="text-zinc-800 dark:text-zinc-200">{formatClock(oa.checkInAt)}</strong>
                              {oa.checkOutAt && (
                                <> · Ra: <strong className="text-zinc-800 dark:text-zinc-200">{formatClock(oa.checkOutAt)}</strong></>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {opLocked && !done ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                              <Lock className="w-3.5 h-3.5" />
                              <span>Đã chốt kỳ lương</span>
                            </span>
                          ) : (
                            <>
                              {canIn && onCheckInOpeningAssignment && (
                                <button
                                  type="button"
                                  onClick={() => openOpeningCheckIn(asg, op)}
                                  className="min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                                >
                                  <LogIn className="w-3.5 h-3.5" />
                                  <span>{hasGpsCoords ? 'Check-in GPS' : 'Check-in'}</span>
                                </button>
                              )}
                              {canOut && oa && onCheckOutOpeningAssignment && (
                                <button
                                  type="button"
                                  onClick={() => openOpeningCheckOut(asg, op, oa)}
                                  className="min-h-[42px] px-4 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                                >
                                  <LogOut className="w-3.5 h-3.5" />
                                  <span>Check-out</span>
                                </button>
                              )}
                              {!done && canAccessTakeaway && (
                                <button
                                  type="button"
                                  onClick={() => onOpenTakeawayAttendance('supplemental_scheduled')}
                                  className="min-h-[42px] px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer touch-manipulation"
                                >
                                  Bổ sung công
                                </button>
                              )}
                            </>
                          )}
                          {done && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Đủ công</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="lg:col-span-5 rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 overflow-hidden flex flex-col">
              <div className="px-4 py-3.5 border-b border-[#e6dfd3] dark:border-zinc-800 flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Đề xuất gần đây của tôi
                </h3>
                <button
                  type="button"
                  onClick={onOpenTasks}
                  className="text-xs font-semibold text-[#c2410c] dark:text-orange-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <span>Tất cả tác vụ</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="divide-y divide-[#eee6d9] dark:divide-zinc-800 flex-1">
                {myRecentAdjustments.map((req) => (
                  <button
                    key={`my_adj_${req.id}`}
                    type="button"
                    onClick={() => onOpenTakeawayAttendance('default')}
                    className="w-full text-left p-3.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        Bổ sung công: {req.shiftName}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                        {formatFullDisplayDate(req.workDate)} ·{' '}
                        <span className="font-sans font-medium text-amber-700 dark:text-amber-400">
                          {attendanceAdjustmentStatusLabel(req.status)}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                  </button>
                ))}

                {myRecentAdvances.map((req) => (
                  <button
                    key={`my_adv_${req.id}`}
                    type="button"
                    onClick={() => onOpenTakeawaySalary('default')}
                    className="w-full text-left p-3.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate font-mono tabular-nums">
                        Ứng lương {formatCurrencyVND(req.amount)}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        Kỳ {req.targetMonth} · {salaryAdvanceStatusLabel(req.status)}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                  </button>
                ))}

                {myRecentAdjustments.length === 0 && myRecentAdvances.length === 0 && (
                  <div className="p-6 text-center space-y-2">
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Chưa có yêu cầu bổ sung công hay ứng lương nào gần đây.
                    </p>
                    {canAccessTakeaway && (
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenTakeawayAttendance('supplemental_scheduled')}
                          className="text-xs font-semibold text-[#c2410c] dark:text-orange-400 hover:underline cursor-pointer"
                        >
                          + Bổ sung công
                        </button>
                        <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-600">·</span>
                        <button
                          type="button"
                          onClick={() => onOpenTakeawayAttendance('shift_swap')}
                          className="text-xs font-semibold text-[#c2410c] dark:text-orange-400 hover:underline cursor-pointer"
                        >
                          + Đổi / nhường ca
                        </button>
                        <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-600">·</span>
                        <button
                          type="button"
                          onClick={() => onOpenTakeawaySalary('create')}
                          className="text-xs font-semibold text-[#c2410c] dark:text-orange-400 hover:underline cursor-pointer"
                        >
                          + Ứng lương
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          </div>
        </>
      )}


      {/* Embedded Smart GPS Check-in / Check-out Modal (Staff only) */}
      {isStaffSelfAttendance &&
        modal &&
        (modal.kind === 'checkin' ||
          modal.kind === 'checkout' ||
          modal.kind === 'opening_checkin' ||
          modal.kind === 'opening_checkout') && (() => {
          const isOpeningModal =
            modal.kind === 'opening_checkin' || modal.kind === 'opening_checkout';
          const isCheckInAction =
            modal.kind === 'checkin' || modal.kind === 'opening_checkin';
          const openingTimes = isOpeningModal
            ? getOpeningSessionTimes(modal.assignment.session)
            : null;
          const modalSubtitle = isOpeningModal
            ? `Khai trương · ${modal.opening.locationName || modal.opening.customerName} (${openingTimes!.startTime}–${openingTimes!.endTime})`
            : `${modal.kiosk?.code || modal.shift.kioskId} — ${modal.shift.shiftName} (${modal.shift.startTime}–${modal.shift.endTime})`;
          const gpsAddress = isOpeningModal ? modal.opening.address : modal.kiosk?.address;
          const gpsLat = isOpeningModal ? modal.opening.lat : modal.kiosk?.lat;
          const gpsLng = isOpeningModal ? modal.opening.lng : modal.kiosk?.lng;
          const hasMapsLink = isOpeningModal
            ? Boolean(modal.opening.mapsUrl || modal.opening.address || (gpsLat !== null && gpsLng !== null))
            : Boolean(modal.kiosk?.mapsUrl);

          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="hub-att-modal-title"
              className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
            >
              <div className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
                <div className="px-5 py-4 bg-zinc-950 dark:bg-[#232427] text-white border-b border-zinc-800 flex items-center justify-between">
                  <div className="min-w-0">
                    <h3 id="hub-att-modal-title" className="text-base font-semibold truncate">
                      {isOpeningModal
                        ? isCheckInAction
                          ? 'Check-in điểm khai trương'
                          : 'Check-out kết thúc buổi khai trương'
                        : isCheckInAction
                        ? 'Check-in vào ca làm việc'
                        : 'Check-out kết thúc ca'}
                    </h3>
                    <p className="text-xs text-zinc-400 truncate font-mono tabular-nums">
                      {modalSubtitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    aria-label="Đóng"
                    className="min-w-[44px] min-h-[44px] rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-5 overflow-y-auto space-y-4">
                  {modalShiftLock.locked && (
                    <div className="p-3 bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/50 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                      <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Kỳ lương tháng {modalShiftLock.targetMonth} của điểm bán này đã chốt chính thức nên tạm khóa ghi nhận chấm công.
                      </span>
                    </div>
                  )}
                  {submitError && (
                    <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl text-xs text-red-700 dark:text-red-300">
                      {submitError}
                    </div>
                  )}

                  {modal.kind === 'checkin' && (
                    <div className="p-4 rounded-xl bg-orange-50/90 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-500/40 space-y-3">
                      <div className="flex items-start gap-2.5">
                        <Info className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
                        <div className="space-y-1 min-w-0">
                          <div className="text-xs font-bold uppercase tracking-wide text-orange-800 dark:text-orange-300">
                            Lưu ý tại điểm bán
                          </div>
                          <p className="text-sm text-zinc-900 dark:text-zinc-100 whitespace-pre-line leading-relaxed">
                            {modal.kiosk?.checkInNotice?.trim() ||
                              'Vui lòng kiểm tra đồng phục, vệ sinh quầy, trang thiết bị và mở bán đúng giờ quy định.'}
                          </p>
                        </div>
                      </div>

                      <label className="pt-2 border-t border-orange-200/80 dark:border-orange-500/30 flex items-start gap-2.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={noticeAck}
                          onChange={(e) => setNoticeAck(e.target.checked)}
                          className="w-4 h-4 mt-0.5 accent-orange-600 rounded cursor-pointer shrink-0"
                        />
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          Tôi đã đọc và xác nhận tuân thủ lưu ý điểm bán trước khi vào ca
                        </span>
                      </label>
                    </div>
                  )}

                  {gpsAddress && (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                      <MapPin className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                      <span className="truncate">{gpsAddress}</span>
                      {hasMapsLink && (
                        <a
                          href={getGoogleMapsDirectionsUrl({
                            lat: gpsLat ?? null,
                            lng: gpsLng ?? null,
                            address: gpsAddress,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-orange-600 dark:text-orange-400 font-semibold hover:underline"
                        >
                          Chỉ đường
                        </a>
                      )}
                    </div>
                  )}

                  <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        <LocateFixed className="w-4 h-4 text-orange-600" />
                        <span>{isOpeningModal ? 'Vị trí GPS điểm khai trương' : 'Vị trí GPS điểm bán'}</span>
                      </div>
                      <button
                        type="button"
                        onClick={captureDeviceGps}
                        disabled={gpsLoading}
                        className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[11px] font-medium text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {gpsLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                        <span>Định vị lại</span>
                      </button>
                    </div>

                    {gpsLoading ? (
                      <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                        <Loader2 className="w-4 h-4 animate-spin text-orange-600" />
                        <span>Đang lấy tọa độ GPS...</span>
                      </div>
                    ) : gpsEvaluation ? (
                      gpsEvaluation.gpsWarning ? (
                        <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/40 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <span>{gpsGeoError || gpsEvaluation.warningMessage}</span>
                        </div>
                      ) : (
                        <div className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-2 font-medium tabular-nums">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>
                            {gpsEvaluation.status === 'within_radius'
                              ? `Hợp lệ: Cách điểm ${gpsEvaluation.distanceMeters}m (Cho phép ${gpsEvaluation.radiusMeters}m)`
                              : isOpeningModal
                              ? 'Điểm khai trương chưa gắn tọa độ — cho phép chấm công trực tiếp'
                              : 'Quầy chưa ghim tọa độ — sẵn sàng ghi nhận chấm công'}
                          </span>
                        </div>
                      )
                    ) : null}
                  </div>

                  {!isOpeningModal && (
                    <AttendanceQrSelfieGate
                      location={modal.kiosk}
                      staffName={currentUser.internalName}
                      gpsWarning={Boolean(gpsEvaluation?.gpsWarning)}
                      distanceMeters={gpsEvaluation?.distanceMeters ?? null}
                      scannedQrRaw={scannedQrRaw}
                      onScannedQrChange={setScannedQrRaw}
                      manualQrFallback={manualQrFallback}
                      onManualQrFallbackChange={setManualQrFallback}
                      photoDataUrl={photoDataUrl}
                      onPhotoDataUrlChange={setPhotoDataUrl}
                    />
                  )}

                  {!isOpeningModal && (
                    <KioskChecklistPrompt
                      kioskId={modal.shift.kioskId}
                      phase={modal.kind === 'checkin' ? 'opening' : 'closing'}
                      templates={kioskChecklistTemplates}
                      entries={checklistEntries}
                      onChange={setChecklistEntries}
                      disabled={submitting}
                    />
                  )}

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      {!isOpeningModal && (gpsEvaluation?.gpsWarning || manualQrFallback)
                        ? 'Lý do giải trình (Bắt buộc tối thiểu 5 ký tự)'
                        : 'Ghi chú (tuỳ chọn)'}
                    </label>
                    <ClearableInput
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      onClear={() => setNoteInput('')}
                      clearButtonLabel="Xóa ghi chú"
                      placeholder={
                        isOpeningModal
                          ? 'VD: Đã có mặt tại điểm khai trương...'
                          : gpsEvaluation?.gpsWarning || manualQrFallback
                          ? 'VD: GPS bị lệch trong hẻm / Camera lỗi không quét được QR...'
                          : 'VD: Chấm công đầu ca...'
                      }
                      className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={
                      submitting ||
                      gpsLoading ||
                      modalShiftLock.locked ||
                      (modal.kind === 'checkin' && !noticeAck) ||
                      Boolean(!isOpeningModal && modalChecklistEvaluation && !modalChecklistEvaluation.valid) ||
                      Boolean(
                        !isOpeningModal &&
                          modalVerificationEvaluation &&
                          !modalVerificationEvaluation.valid
                      )
                    }
                    onClick={() => void handleConfirmModalAttendance()}
                    className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {submitting
                        ? 'Đang ghi nhận...'
                        : isCheckInAction
                        ? 'Xác nhận Check-in'
                        : 'Xác nhận Check-out'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      {/* Multi-shift Picker Modal (Staff only) */}
      {isStaffSelfAttendance && modal && modal.kind === 'pick_shift' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hub-pick-shift-title"
          className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
        >
          <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 id="hub-pick-shift-title" className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Chọn ca chấm công hôm nay
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Đóng"
                className="min-w-[40px] min-h-[40px] rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-2.5">
              {modal.shifts.map((shift) => {
                const kiosk = kioskMap.get(shift.kioskId);
                const att = attendanceByShiftId.get(shift.id);
                const canIn = !att?.checkInAt;
                const canOut = Boolean(att?.checkInAt && !att?.checkOutAt);
                const shiftLocked = isShiftDateLocked(shift.workDate, shift.kioskId).locked;
                return (
                  <div
                    key={`pick_${shift.id}`}
                    className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                        {kiosk?.code || shift.kioskId} · {shift.shiftName}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                        {shift.startTime} – {shift.endTime}
                      </div>
                    </div>
                    {shiftLocked && (canIn || canOut) ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Đã chốt</span>
                      </span>
                    ) : canIn ? (
                      <button
                        type="button"
                        onClick={() => openCheckIn(shift)}
                        className="min-h-[38px] px-3 rounded-lg bg-orange-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Check-in
                      </button>
                    ) : canOut && att ? (
                      <button
                        type="button"
                        onClick={() => openCheckOut(shift, att)}
                        className="min-h-[38px] px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold cursor-pointer"
                      >
                        Check-out
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        Hoàn tất
                      </span>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setModal(null);
                  onOpenTakeawayAttendance('supplemental_unscheduled');
                }}
                className="w-full min-h-[42px] px-4 rounded-xl border border-dashed border-orange-400/70 text-xs font-semibold text-[#c2410c] dark:text-orange-400 hover:bg-orange-50/70 dark:hover:bg-orange-950/20 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ClipboardPlus className="w-4 h-4" />
                <span>Đề xuất bổ sung công / Ca làm phát sinh</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* No Shift Today -> Contextual Adjustment Prompt (Staff only) */}
      {isStaffSelfAttendance && modal && modal.kind === 'no_shift_prompt' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hub-no-shift-title"
          className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
        >
          <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Store className="w-4 h-4 text-orange-600" />
                <h3 id="hub-no-shift-title" className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Chấm công & Đề xuất bổ sung công
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Đóng"
                className="min-w-[40px] min-h-[40px] rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                Hôm nay bạn không có ca chờ Check-in trên lịch trực. Bạn có thể chọn nhanh thao tác bên dưới:
              </p>

              <button
                type="button"
                onClick={() => {
                  setModal(null);
                  onOpenTakeawayAttendance('supplemental_unscheduled');
                }}
                className="w-full p-3.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-left flex items-center justify-between gap-2 cursor-pointer"
              >
                <div>
                  <div className="text-xs font-bold">Đề xuất ca làm phát sinh</div>
                  <div className="text-[11px] text-orange-100 mt-0.5">
                    Đi làm tăng cường tại quầy/quán chưa được xếp lịch trước
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setModal(null);
                  onOpenTakeawayAttendance('supplemental_scheduled');
                }}
                className="w-full p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-left flex items-center justify-between gap-2 cursor-pointer"
              >
                <div>
                  <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    Bổ sung công ca đã xếp (quên Check-in/out)
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Chọn ca trong 30 ngày gần đây để quản lý duyệt công
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setModal(null);
                  onOpenTakeawayAttendance('default');
                }}
                className="w-full min-h-[40px] rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Mở bảng Chấm công & Lịch sử đầy đủ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
