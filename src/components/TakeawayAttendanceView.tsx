import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ClipboardPlus,
  Clock,
  FileDown,
  FileSpreadsheet,
  FileText,
  History,
  Info,
  Loader2,
  LocateFixed,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Pencil,
  Plus,
  Store,
  Trash2,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import type {
  Assignment,
  AttendanceAdjustmentPayloadInput,
  AttendanceAdjustmentRequest,
  AttendanceAdjustmentRequestType,
  AttendanceAdjustmentStatus,
  AttendanceAdjustmentTarget,
  KioskAttendance,
  KioskAttendanceManualCreateInput,
  KioskAttendanceManualDeleteInput,
  KioskAttendanceManualUpdateInput,
  KioskChecklistSubmission,
  KioskChecklistSubmitInputEntry,
  KioskChecklistTemplate,
  KioskShift,
  KioskShiftSwapMode,
  KioskShiftSwapPayloadInput,
  KioskShiftSwapRequest,
  KioskShiftSwapStatus,
  OpeningAttendance,
  OpeningEvent,
  OvertimeMultiplier,
  OvertimeRequest,
  OvertimeRequestPayloadInput,
  PayrollPeriod,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
  UserRole,
} from '../shared/types';
import {
  addDays,
  formatDateTime24h,
  formatFullDisplayDate,
  formatYMD,
  getGoogleMapsDirectionsUrl,
  sessionLabel,
} from '../utils/scheduleUtils';
import {
  attendanceVerificationLabel,
  canActorInterveneAttendance,
  canManageAttendanceRecordsRole,
  canManagerReviewShiftSwap,
  evaluateAttendanceVerification,
  evaluateChecklistCompletion,
  getOpeningSessionTimes,
  hasGlobalTakeawayAccessRole,
  isDateInLockedPayrollPeriod,
  isSelfAttendanceRole,
  normalizeUserRole,
  overtimeStatusLabel,
  resolveEffectiveChecklistItems,
  resolveEffectiveUserStoreIds,
  shiftSwapModeLabel,
  shiftSwapStatusLabel,
} from '../lib/firestoreValidation';
import {
  attendanceAdjustmentStatusLabel,
  attendanceAdjustmentTargetLabel,
  attendanceAdjustmentTypeLabel,
  attendanceCheckInStatusLabel,
  attendanceCheckOutStatusLabel,
  computeAttendanceExtraMinutes,
  computeMonthlyPunctualityReport,
  evaluateGpsRadius,
  evaluateSwapExecutionFeasibility,
  filterScopedKiosks,
  findEligibleShiftSwapPeers,
  formatActionError,
  formatDurationFromHHmm,
  formatDurationMinutes,
  formatWorkedDuration,
  isKioskShiftEligibleForSwap,
  type GpsRadiusEvaluation,
  type MonthlyPunctualityViolationKind,
} from '../utils/takeawayUtils';
import { ClearableInput } from './ClearableFields';
import { DateInputDMY, MonthInputMY, TimeInput24h } from './DateTimeInputs';
import { KioskChecklistPrompt } from './KioskChecklistPrompt';
import { AttendanceQrSelfieGate } from './AttendanceQrSelfieGate';
import { ChecklistSubmissionDetailModal } from './ChecklistSubmissionDetailModal';
import { OvertimeProposalModal, OvertimeQueueSection } from './OvertimePanel';
import type { TakeawayAttendanceTrigger } from '../utils/taskNavigation';
import {
  filterQueueByStore,
  resolveBatchSelectableIds,
  summarizeBatchResult,
} from '../utils/unifiedOpsUtils';

interface TakeawayAttendanceViewProps {
  currentUser: UserProfile;
  canManageAssignedKiosks: boolean;
  canApproveAdjustments: boolean;
  sessionRole: UserRole;
  assignedKioskIds: string[];
  assignedStoreIds?: string[];
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  shifts: KioskShift[];
  attendances: KioskAttendance[];
  openings?: OpeningEvent[];
  assignments?: Assignment[];
  openingAttendances?: OpeningAttendance[];
  adjustmentRequests: AttendanceAdjustmentRequest[];
  overtimeRequests?: OvertimeRequest[];
  kioskShiftSwaps?: KioskShiftSwapRequest[];
  kioskChecklistTemplates?: KioskChecklistTemplate[];
  kioskChecklistSubmissions?: KioskChecklistSubmission[];
  payrollPeriods?: PayrollPeriod[];
  users: UserProfile[];
  salaryPendingCount?: number;
  isFullHistoryLoaded?: boolean;
  historyCutoffYMD?: string;
  onEnsureHistoryForDate?: (ymdOrMonth: string) => void;
  onLoadFullHistory?: () => void;
  onOpenSalaryAdvances?: () => void;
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
  onCreateManualAttendance?: (input: KioskAttendanceManualCreateInput) => Promise<void>;
  onUpdateManualAttendance?: (input: KioskAttendanceManualUpdateInput) => Promise<void>;
  onDeleteManualAttendance?: (input: KioskAttendanceManualDeleteInput) => Promise<void>;
  onSubmitAdjustment: (input: AttendanceAdjustmentPayloadInput) => Promise<void>;
  onReviewAdjustment: (
    reqId: string,
    decision: 'approved' | 'rejected',
    note?: string
  ) => Promise<void>;
  onCancelAdjustment: (reqId: string) => Promise<void>;
  onSubmitOvertimeRequest?: (input: OvertimeRequestPayloadInput) => Promise<void>;
  onReviewOvertimeRequest?: (
    reqId: string,
    decision: 'approved' | 'rejected',
    opts?: {
      approvedMinutes?: number;
      multiplier?: OvertimeMultiplier;
      reviewNote?: string;
    }
  ) => Promise<void>;
  onCancelOvertimeRequest?: (reqId: string) => Promise<void>;
  onCreateShiftSwap?: (input: KioskShiftSwapPayloadInput) => Promise<void>;
  onRespondShiftSwap?: (
    swapId: string,
    decision: 'accept' | 'reject',
    peerNote?: string
  ) => Promise<void>;
  onCancelShiftSwap?: (swapId: string) => Promise<void>;
  onReviewShiftSwap?: (
    swapId: string,
    decision: 'approved' | 'rejected',
    reviewNote?: string
  ) => Promise<void>;
  onOpenScheduleModal?: () => void;
  initialAdjustmentTrigger?: TakeawayAttendanceTrigger | null;
}

type ModalMode =
  | { kind: 'checkin'; shift: KioskShift; kiosk: TakeawayKiosk | null }
  | { kind: 'checkout'; shift: KioskShift; attendance: KioskAttendance; kiosk: TakeawayKiosk | null }
  | null;

type ManualCrudModalState =
  | { kind: 'add' }
  | { kind: 'edit'; attendance: KioskAttendance }
  | { kind: 'delete'; attendance: KioskAttendance }
  | null;

function formatClock(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const TakeawayAttendanceView: React.FC<TakeawayAttendanceViewProps> = ({
  currentUser,
  canManageAssignedKiosks,
  canApproveAdjustments,
  sessionRole,
  assignedKioskIds,
  assignedStoreIds = [],
  stores,
  kiosks,
  shifts,
  attendances,
  openings = [],
  assignments = [],
  openingAttendances = [],
  adjustmentRequests,
  overtimeRequests = [],
  kioskShiftSwaps = [],
  kioskChecklistTemplates = [],
  kioskChecklistSubmissions = [],
  payrollPeriods = [],
  users,
  salaryPendingCount = 0,
  isFullHistoryLoaded = true,
  historyCutoffYMD,
  onEnsureHistoryForDate,
  onLoadFullHistory,
  onOpenSalaryAdvances,
  onCheckIn,
  onCheckOut,
  onCreateManualAttendance,
  onUpdateManualAttendance,
  onDeleteManualAttendance,
  onSubmitAdjustment,
  onReviewAdjustment,
  onCancelAdjustment,
  onSubmitOvertimeRequest,
  onReviewOvertimeRequest,
  onCancelOvertimeRequest,
  onCreateShiftSwap,
  onRespondShiftSwap,
  onCancelShiftSwap,
  onReviewShiftSwap,
  onOpenScheduleModal,
  initialAdjustmentTrigger = null,
}) => {
  const isStaffSelfAttendance = isSelfAttendanceRole(sessionRole);
  const canManageAttendance = canManageAttendanceRecordsRole(sessionRole);
  const todayYMD = useMemo(() => formatYMD(new Date()), []);
  const currentMonthYM = useMemo(() => todayYMD.slice(0, 7), [todayYMD]);
  const minRecentYMD = useMemo(() => addDays(todayYMD, -3), [todayYMD]);
  const maxUpcomingYMD = useMemo(() => addDays(todayYMD, 14), [todayYMD]);
  const minAdjScheduledYMD = useMemo(() => addDays(todayYMD, -30), [todayYMD]);

  // Section tab ('daily' | 'overtime' | 'shift_swap' | 'monthly_punctuality')
  const [sectionTab, setSectionTab] = useState<'daily' | 'overtime' | 'shift_swap' | 'monthly_punctuality'>('daily');
  const [overtimeProposalTarget, setOvertimeProposalTarget] = useState<{
    shift: KioskShift;
    attendance: KioskAttendance;
    locationName: string;
    extra: { earlyMinutes: number; lateMinutes: number; totalExtraMinutes: number };
  } | null>(null);
  const [monthlyMonthYM, setMonthlyMonthYM] = useState<string>(() => todayYMD.slice(0, 7));
  const [monthlyStoreFilter, setMonthlyStoreFilter] = useState<string>('all');
  const [monthlyKioskFilter, setMonthlyKioskFilter] = useState<string>('all');
  const [monthlySearch, setMonthlySearch] = useState<string>('');
  const [monthlyIssueFilter, setMonthlyIssueFilter] = useState<
    'all' | 'has_issues' | 'late' | 'missing_or_missed' | 'gps_warning'
  >('all');
  const [punctualityDetailUserId, setPunctualityDetailUserId] = useState<string | null>(null);
  const [exportingMonthlyKind, setExportingMonthlyKind] = useState<'excel' | 'pdf' | null>(null);
  const [monthlyExportError, setMonthlyExportError] = useState<string | null>(null);

  const kioskMap = useMemo(() => new Map(kiosks.map((k) => [k.id, k])), [kiosks]);
  const storeMap = useMemo(() => new Map(stores.map((s) => [s.id, s])), [stores]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const openingMap = useMemo(() => new Map(openings.map((o) => [o.id, o])), [openings]);
  const shiftMap = useMemo(() => new Map(shifts.map((s) => [s.id, s])), [shifts]);
  const attendanceByShiftId = useMemo(
    () => new Map(attendances.map((a) => [a.shiftId, a])),
    [attendances]
  );
  const overtimeByAttendanceId = useMemo(() => {
    const map = new Map<string, OvertimeRequest>();
    for (const ot of overtimeRequests) {
      if (ot.status === 'cancelled') continue;
      const existing = map.get(ot.attendanceId);
      if (!existing || ot.status === 'approved' || ot.status === 'pending') {
        map.set(ot.attendanceId, ot);
      }
    }
    return map;
  }, [overtimeRequests]);
  const openingAttByAssignmentId = useMemo(
    () => new Map(openingAttendances.map((a) => [a.assignmentId, a])),
    [openingAttendances]
  );
  const staffPrimaryStoreId = useMemo(
    () =>
      resolveEffectiveUserStoreIds({
        assignedStoreIds: currentUser.assignedStoreIds,
        storeId: currentUser.storeId,
      })[0] || '',
    [currentUser.assignedStoreIds, currentUser.storeId]
  );
  const isWorkDateLocked = useCallback(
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
  const checklistSubmissionsByShiftId = useMemo(() => {
    const map = new Map<string, KioskChecklistSubmission[]>();
    for (const sub of kioskChecklistSubmissions) {
      const list = map.get(sub.shiftId);
      if (list) list.push(sub);
      else map.set(sub.shiftId, [sub]);
    }
    return map;
  }, [kioskChecklistSubmissions]);

  // Scoped kiosks for manager logs
  const scopedKiosks = useMemo(
    () => filterScopedKiosks(kiosks, sessionRole, assignedKioskIds, assignedStoreIds),
    [kiosks, sessionRole, assignedKioskIds, assignedStoreIds]
  );

  const activeStores = useMemo(
    () => stores.filter((s) => s.isActive),
    [stores]
  );
  const scopedQueueStores = useMemo(() => {
    const usedIds = new Set(scopedKiosks.map((k) => k.storeId).filter(Boolean));
    return activeStores.filter(
      (s) => hasGlobalTakeawayAccessRole(sessionRole) || usedIds.has(s.id)
    );
  }, [activeStores, scopedKiosks, sessionRole]);
  const activeKiosks = useMemo(
    () => kiosks.filter((k) => k.isActive),
    [kiosks]
  );

  // My upcoming + today + recent 3 days scheduled shifts
  const myShifts = useMemo(() => {
    return shifts
      .filter(
        (s) =>
          s.userId === currentUser.id &&
          s.status === 'scheduled' &&
          s.workDate >= minRecentYMD &&
          s.workDate <= maxUpcomingYMD
      )
      .sort((a, b) => {
        const aIsToday = a.workDate === todayYMD ? 0 : a.workDate > todayYMD ? 1 : 2;
        const bIsToday = b.workDate === todayYMD ? 0 : b.workDate > todayYMD ? 1 : 2;
        if (aIsToday !== bIsToday) return aIsToday - bIsToday;
        return a.workDate.localeCompare(b.workDate) || a.startTime.localeCompare(b.startTime);
      });
  }, [shifts, currentUser.id, minRecentYMD, maxUpcomingYMD, todayYMD]);

  // Shifts eligible for supplemental attendance request (recent 30 days up to today + 1)
  const myRecentScheduledShifts = useMemo(() => {
    const maxAdjDate = addDays(todayYMD, 1);
    return shifts
      .filter(
        (s) =>
          s.userId === currentUser.id &&
          s.status === 'scheduled' &&
          s.workDate >= minAdjScheduledYMD &&
          s.workDate <= maxAdjDate
      )
      .sort((a, b) => b.workDate.localeCompare(a.workDate) || b.startTime.localeCompare(a.startTime));
  }, [shifts, currentUser.id, minAdjScheduledYMD, todayYMD]);

  // Opening assignments eligible for supplemental attendance request (recent 30 days up to today + 1)
  const myRecentOpeningAssignments = useMemo(() => {
    const maxAdjDate = addDays(todayYMD, 1);
    return assignments
      .filter((a) => {
        if (
          a.userId !== currentUser.id ||
          a.confirmationStatus === 'busy' ||
          a.workDate < minAdjScheduledYMD ||
          a.workDate > maxAdjDate
        ) {
          return false;
        }
        const op = openingMap.get(a.openingId);
        return Boolean(op && op.status === 'active');
      })
      .sort(
        (a, b) =>
          b.workDate.localeCompare(a.workDate) ||
          getOpeningSessionTimes(b.session).startTime.localeCompare(
            getOpeningSessionTimes(a.session).startTime
          )
      );
  }, [assignments, openingMap, currentUser.id, minAdjScheduledYMD, todayYMD]);

  // Modal state for Check-in / Check-out
  const [modal, setModal] = useState<ModalMode>(null);
  const [noticeAck, setNoticeAck] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [checklistEntries, setChecklistEntries] = useState<KioskChecklistSubmitInputEntry[]>([]);
  const [scannedQrRaw, setScannedQrRaw] = useState('');
  const [manualQrFallback, setManualQrFallback] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [checklistDetailAtt, setChecklistDetailAtt] = useState<KioskAttendance | null>(null);
  const [photoPreview, setPhotoPreview] = useState<{
    title: string;
    subtitle: string;
    photoDataUrl: string;
    timestampIso: string | null;
    distanceMeters: number | null;
    note: string;
    methodLabel: string;
  } | null>(null);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number | null; lng: number | null }>({
    lat: null,
    lng: null,
  });
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsGeoError, setGpsGeoError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Manager attendance log filters
  const [logKioskFilter, setLogKioskFilter] = useState<string>('all');
  const [logDateFilter, setLogDateFilter] = useState<string>(todayYMD);
  const [logSearchQuery, setLogSearchQuery] = useState<string>('');
  const [logWarningOnly, setLogWarningOnly] = useState(false);
  const [logLateEarlyOnly, setLogLateEarlyOnly] = useState(false);
  const [exportingAttendancePdf, setExportingAttendancePdf] = useState(false);
  const [attendancePdfError, setAttendancePdfError] = useState<string | null>(null);

  // Manager Manual Attendance CRUD modal state
  const [manualModal, setManualModal] = useState<ManualCrudModalState>(null);
  const [manualUserId, setManualUserId] = useState('');
  const [manualKioskId, setManualKioskId] = useState('');
  const [manualWorkDate, setManualWorkDate] = useState(todayYMD);
  const [manualUseExistingShift, setManualUseExistingShift] = useState(false);
  const [manualShiftId, setManualShiftId] = useState('');
  const [manualShiftName, setManualShiftName] = useState('Ca tăng cường');
  const [manualExpectedStart, setManualExpectedStart] = useState('07:00');
  const [manualExpectedEnd, setManualExpectedEnd] = useState('12:00');
  const [manualCheckInTime, setManualCheckInTime] = useState('07:00');
  const [manualCheckOutTime, setManualCheckOutTime] = useState('12:00');
  const [manualCheckInStatus, setManualCheckInStatus] = useState<'auto' | 'early' | 'on_time' | 'late'>('auto');
  const [manualCheckOutStatus, setManualCheckOutStatus] = useState<'auto' | 'completed' | 'early_checkout'>('auto');
  const [manualNote, setManualNote] = useState('');
  const [manualDeleteReason, setManualDeleteReason] = useState('');
  const [manualCancelShiftOnDelete, setManualCancelShiftOnDelete] = useState(true);
  const [manualBusy, setManualBusy] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  // Supplemental Attendance Request modal state (Staff only)
  const [adjModalOpen, setAdjModalOpen] = useState(false);
  const [adjType, setAdjType] = useState<AttendanceAdjustmentRequestType>('scheduled_shift');
  const [adjShiftId, setAdjShiftId] = useState('');
  const [adjAssignmentId, setAdjAssignmentId] = useState('');
  const [adjStoreId, setAdjStoreId] = useState('');
  const [adjKioskId, setAdjKioskId] = useState('');
  const [adjWorkDate, setAdjWorkDate] = useState(todayYMD);
  const [adjShiftName, setAdjShiftName] = useState('Ca tăng cường');
  const [adjTarget, setAdjTarget] = useState<AttendanceAdjustmentTarget>('both');
  const [adjCheckInTime, setAdjCheckInTime] = useState('08:00');
  const [adjCheckOutTime, setAdjCheckOutTime] = useState('12:00');
  const [adjReason, setAdjReason] = useState('');
  const [adjSubmitting, setAdjSubmitting] = useState(false);
  const [adjError, setAdjError] = useState<string | null>(null);

  // Supplemental Attendance history filters & review modal
  const [adjStatusFilter, setAdjStatusFilter] = useState<'all' | AttendanceAdjustmentStatus>('all');
  const [adjSearch, setAdjSearch] = useState('');
  const [adjQueueStoreFilter, setAdjQueueStoreFilter] = useState<string>('all');
  const [selectedAdjIds, setSelectedAdjIds] = useState<string[]>([]);
  const [batchAdjBusy, setBatchAdjBusy] = useState<'approved' | 'rejected' | null>(null);
  const [batchAdjRejectOpen, setBatchAdjRejectOpen] = useState(false);
  const [batchAdjRejectNote, setBatchAdjRejectNote] = useState('');
  const [batchAdjRejectError, setBatchAdjRejectError] = useState<string | null>(null);
  const [batchAdjBanner, setBatchAdjBanner] = useState<{
    title: string;
    message: string;
    tone: 'success' | 'warning' | 'error';
  } | null>(null);
  const [adjActionBusyId, setAdjActionBusyId] = useState<string | null>(null);
  const [rejectModalReq, setRejectModalReq] = useState<AttendanceAdjustmentRequest | null>(null);
  const [rejectNoteInput, setRejectNoteInput] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  // Shift Swap / Handover state
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  const [swapSourceShiftId, setSwapSourceShiftId] = useState('');
  const [swapMode, setSwapMode] = useState<KioskShiftSwapMode>('give_away');
  const [swapTargetUserId, setSwapTargetUserId] = useState('');
  const [swapTargetShiftId, setSwapTargetShiftId] = useState('');
  const [swapReason, setSwapReason] = useState('');
  const [swapBusy, setSwapBusy] = useState(false);
  const [swapError, setSwapError] = useState<string | null>(null);
  const [swapStatusFilter, setSwapStatusFilter] = useState<'all' | KioskShiftSwapStatus>('all');
  const [swapSearch, setSwapSearch] = useState('');
  const [swapQueueStoreFilter, setSwapQueueStoreFilter] = useState<string>('all');
  const [selectedSwapIds, setSelectedSwapIds] = useState<string[]>([]);
  const [batchSwapBusy, setBatchSwapBusy] = useState<'approved' | 'rejected' | null>(null);
  const [batchSwapRejectOpen, setBatchSwapRejectOpen] = useState(false);
  const [batchSwapRejectNote, setBatchSwapRejectNote] = useState('');
  const [batchSwapRejectError, setBatchSwapRejectError] = useState<string | null>(null);
  const [batchSwapBanner, setBatchSwapBanner] = useState<{
    title: string;
    message: string;
    tone: 'success' | 'warning' | 'error';
  } | null>(null);
  const [swapActionBusyId, setSwapActionBusyId] = useState<string | null>(null);
  const [swapActionError, setSwapActionError] = useState<string | null>(null);
  const [swapRejectModal, setSwapRejectModal] = useState<{
    swap: KioskShiftSwapRequest;
    actorRole: 'peer' | 'manager';
  } | null>(null);
  const [swapRejectNote, setSwapRejectNote] = useState('');
  const [swapRejectError, setSwapRejectError] = useState<string | null>(null);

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
        if (err.code === err.PERMISSION_DENIED) {
          setGpsGeoError(
            'Trình duyệt chưa được cấp quyền Vị trí. Bạn có thể cấp quyền rồi bấm "Định vị lại GPS" hoặc ghi chú lý do.'
          );
        } else {
          setGpsGeoError('Không lấy được tín hiệu GPS chính xác lúc này.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, []);

  function openCheckInModal(shift: KioskShift) {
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
  }

  function openCheckOutModal(shift: KioskShift, attendance: KioskAttendance) {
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
  }

  const canSuperviseAttendanceTarget = useCallback(
    (target: Parameters<typeof canActorInterveneAttendance>[0]['target']) =>
      canActorInterveneAttendance({
        actorUserId: currentUser.id,
        actorUid: currentUser.linkedUid,
        actorRole: sessionRole,
        actorAssignedStoreIds: assignedStoreIds,
        actorAssignedKioskIds: assignedKioskIds,
        actorStoreId: currentUser.storeId,
        actorDepartment: currentUser.department,
        kiosks,
        target,
      }),
    [
      currentUser.id,
      currentUser.linkedUid,
      currentUser.storeId,
      currentUser.department,
      sessionRole,
      assignedStoreIds,
      assignedKioskIds,
      kiosks,
    ]
  );

  const canSuperviseOvertimeRequest = useCallback(
    (req: OvertimeRequest) => {
      const targetUser = userMap.get(req.userId);
      return canSuperviseAttendanceTarget(
        targetUser || {
          id: req.userId,
          role: 'staff',
          linkedUid: req.userUid,
          storeId: req.storeId || kioskMap.get(req.kioskId)?.storeId,
          assignedKioskIds: req.kioskId ? [req.kioskId] : [],
        }
      );
    },
    [userMap, kioskMap, canSuperviseAttendanceTarget]
  );

  const pendingOvertimeCount = useMemo(() => {
    return overtimeRequests.filter((req) => {
      if (req.status !== 'pending') return false;
      if (canApproveAdjustments && req.userId !== currentUser.id) {
        return canSuperviseOvertimeRequest(req);
      }
      return req.userId === currentUser.id;
    }).length;
  }, [overtimeRequests, canApproveAdjustments, currentUser.id, canSuperviseOvertimeRequest]);

  const scopedStaffForManualAdd = useMemo(() => {
    if (!canManageAttendance) return [];
    return users
      .filter((u) => {
        if (!u.isActive || normalizeUserRole(u.role) !== 'staff') return false;
        return canSuperviseAttendanceTarget(u);
      })
      .sort((a, b) => a.internalName.localeCompare(b.internalName, 'vi'));
  }, [canManageAttendance, users, canSuperviseAttendanceTarget]);

  const unclockedShiftsForSelectedAdd = useMemo(() => {
    if (!manualUserId || !manualKioskId) return [];
    return shifts
      .filter(
        (s) =>
          s.status === 'scheduled' &&
          s.userId === manualUserId &&
          s.kioskId === manualKioskId &&
          (!manualWorkDate || s.workDate === manualWorkDate) &&
          !attendanceByShiftId.has(s.id)
      )
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [shifts, manualUserId, manualKioskId, manualWorkDate, attendanceByShiftId]);

  function openManualAddModal(prefillShift?: KioskShift) {
    if (!canManageAttendance) return;
    setManualError(null);
    const defaultStaff = prefillShift
      ? prefillShift.userId
      : scopedStaffForManualAdd[0]?.id || '';
    const defaultKiosk = prefillShift
      ? prefillShift.kioskId
      : scopedKiosks[0]?.id || '';
    const workDate = prefillShift ? prefillShift.workDate : logDateFilter || todayYMD;
    setManualUserId(defaultStaff);
    setManualKioskId(defaultKiosk);
    setManualWorkDate(workDate);
    if (prefillShift) {
      setManualUseExistingShift(true);
      setManualShiftId(prefillShift.id);
      setManualShiftName(prefillShift.shiftName);
      setManualExpectedStart(prefillShift.startTime);
      setManualExpectedEnd(prefillShift.endTime);
      setManualCheckInTime(prefillShift.startTime);
      setManualCheckOutTime(prefillShift.endTime);
    } else {
      const kObj = scopedKiosks.find((k) => k.id === defaultKiosk);
      const firstTpl = kObj?.shiftTemplates?.[0];
      setManualUseExistingShift(false);
      setManualShiftId('');
      setManualShiftName(firstTpl?.name || 'Ca sáng');
      setManualExpectedStart(firstTpl?.startTime || '07:00');
      setManualExpectedEnd(firstTpl?.endTime || '12:00');
      setManualCheckInTime(firstTpl?.startTime || '07:00');
      setManualCheckOutTime(firstTpl?.endTime || '12:00');
    }
    setManualCheckInStatus('auto');
    setManualCheckOutStatus('auto');
    setManualNote('');
    setManualModal({ kind: 'add' });
  }

  function openManualEditModal(att: KioskAttendance) {
    if (!canManageAttendance) return;
    setManualError(null);
    setManualCheckInTime(att.checkInAt ? formatClock(att.checkInAt) : att.expectedStartTime);
    setManualCheckOutTime(att.checkOutAt ? formatClock(att.checkOutAt) : '');
    setManualCheckInStatus(att.checkInStatus || 'auto');
    setManualCheckOutStatus(att.checkOutStatus || 'auto');
    setManualNote(att.manualEditNote || att.checkInNote || '');
    setManualModal({ kind: 'edit', attendance: att });
  }

  function openManualDeleteModal(att: KioskAttendance) {
    if (!canManageAttendance) return;
    setManualError(null);
    setManualDeleteReason('');
    setManualCancelShiftOnDelete(true);
    setManualModal({ kind: 'delete', attendance: att });
  }

  const manualLockStatus = useMemo(() => {
    if (!manualModal) return { locked: false, targetMonth: '', storeId: '' };
    if (manualModal.kind === 'add') {
      return manualWorkDate
        ? isWorkDateLocked(manualWorkDate, manualKioskId)
        : { locked: false, targetMonth: '', storeId: '' };
    }
    return isWorkDateLocked(manualModal.attendance.workDate, manualModal.attendance.kioskId);
  }, [manualModal, manualWorkDate, manualKioskId, isWorkDateLocked]);

  async function handleSubmitManualCrud(e: React.FormEvent) {
    e.preventDefault();
    if (!manualModal) return;
    setManualError(null);
    if (manualLockStatus.locked) {
      setManualError(
        `Kỳ lương tháng ${manualLockStatus.targetMonth} của đơn vị này đã chốt chính thức, không thể chỉnh sửa dữ liệu chấm công.`
      );
      return;
    }
    setManualBusy(true);
    try {
      if (manualModal.kind === 'add') {
        if (!onCreateManualAttendance) {
          throw new Error('Chức năng thêm chấm công chưa được kết nối.');
        }
        await onCreateManualAttendance({
          userId: manualUserId,
          kioskId: manualKioskId,
          workDate: manualWorkDate,
          shiftId: manualUseExistingShift && manualShiftId ? manualShiftId : undefined,
          shiftName: manualShiftName.trim() || 'Ca làm việc',
          expectedStartTime: manualExpectedStart,
          expectedEndTime: manualExpectedEnd,
          checkInTime: manualCheckInTime,
          checkOutTime: manualCheckOutTime,
          checkInStatus: manualCheckInStatus === 'auto' ? undefined : manualCheckInStatus,
          checkOutStatus:
            !manualCheckOutTime
              ? null
              : manualCheckOutStatus === 'auto'
              ? undefined
              : manualCheckOutStatus,
          note: manualNote.trim(),
        });
      } else if (manualModal.kind === 'edit') {
        if (!onUpdateManualAttendance) {
          throw new Error('Chức năng sửa chấm công chưa được kết nối.');
        }
        await onUpdateManualAttendance({
          attendanceId: manualModal.attendance.id,
          checkInTime: manualCheckInTime,
          checkOutTime: manualCheckOutTime,
          checkInStatus: manualCheckInStatus === 'auto' ? undefined : manualCheckInStatus,
          checkOutStatus:
            !manualCheckOutTime
              ? null
              : manualCheckOutStatus === 'auto'
              ? undefined
              : manualCheckOutStatus,
          note: manualNote.trim(),
        });
      } else if (manualModal.kind === 'delete') {
        if (!onDeleteManualAttendance) {
          throw new Error('Chức năng xóa chấm công chưa được kết nối.');
        }
        await onDeleteManualAttendance({
          attendanceId: manualModal.attendance.id,
          reason: manualDeleteReason.trim(),
          cancelManualShiftIfCreated: manualCancelShiftOnDelete,
        });
      }
      setManualModal(null);
    } catch (err) {
      setManualError(formatActionError(err, 'Không thể xử lý dữ liệu chấm công.'));
    } finally {
      setManualBusy(false);
    }
  }

  function applyScheduledShiftSelection(shiftId: string) {
    setAdjShiftId(shiftId);
    const shift = myRecentScheduledShifts.find((s) => s.id === shiftId);
    if (!shift) return;
    const att = attendanceByShiftId.get(shift.id);
    setAdjWorkDate(shift.workDate);
    setAdjShiftName(shift.shiftName);
    setAdjCheckInTime(att?.checkInAt ? formatClock(att.checkInAt) : shift.startTime);
    setAdjCheckOutTime(att?.checkOutAt ? formatClock(att.checkOutAt) : shift.endTime);
    if (!att?.checkInAt) {
      setAdjTarget('both');
    } else if (!att?.checkOutAt) {
      setAdjTarget('check_out');
    } else {
      setAdjTarget('both');
    }
  }

  function applyOpeningAssignmentSelection(assignmentId: string) {
    setAdjAssignmentId(assignmentId);
    const asg = myRecentOpeningAssignments.find((a) => a.id === assignmentId);
    if (!asg) return;
    const oa = openingAttByAssignmentId.get(asg.id);
    const times = getOpeningSessionTimes(asg.session);
    setAdjWorkDate(asg.workDate);
    setAdjShiftName(`Khai trương · ${sessionLabel(asg.session)}`);
    setAdjCheckInTime(oa?.checkInAt ? formatClock(oa.checkInAt) : times.startTime);
    setAdjCheckOutTime(oa?.checkOutAt ? formatClock(oa.checkOutAt) : times.endTime);
    if (!oa?.checkInAt) {
      setAdjTarget('both');
    } else if (!oa?.checkOutAt) {
      setAdjTarget('check_out');
    } else {
      setAdjTarget('both');
    }
  }

  function openSupplementalModal(prefillShift?: KioskShift) {
    if (!isStaffSelfAttendance) return;
    setAdjError(null);
    setAdjReason('');
    if (prefillShift) {
      setAdjType('scheduled_shift');
      setAdjShiftId(prefillShift.id);
      const att = attendanceByShiftId.get(prefillShift.id);
      setAdjWorkDate(prefillShift.workDate);
      setAdjShiftName(prefillShift.shiftName);
      setAdjCheckInTime(att?.checkInAt ? formatClock(att.checkInAt) : prefillShift.startTime);
      setAdjCheckOutTime(att?.checkOutAt ? formatClock(att.checkOutAt) : prefillShift.endTime);
      if (!att?.checkInAt) {
        setAdjTarget('both');
      } else if (!att?.checkOutAt) {
        setAdjTarget('check_out');
      } else {
        setAdjTarget('both');
      }
    } else if (myRecentScheduledShifts.length > 0) {
      setAdjType('scheduled_shift');
      applyScheduledShiftSelection(myRecentScheduledShifts[0].id);
    } else if (myRecentOpeningAssignments.length > 0) {
      setAdjType('opening_assignment');
      applyOpeningAssignmentSelection(myRecentOpeningAssignments[0].id);
    } else {
      setAdjType('unscheduled_shift');
      setAdjShiftId('');
      setAdjAssignmentId('');
      setAdjWorkDate(todayYMD);
      setAdjShiftName('Ca tăng cường');
      setAdjTarget('both');
      setAdjCheckInTime('08:00');
      setAdjCheckOutTime('12:00');
    }

    const defaultStoreId =
      currentUser.storeId ||
      currentUser.assignedStoreIds?.[0] ||
      activeStores[0]?.id ||
      '';
    setAdjStoreId(defaultStoreId);
    const defaultKioskId =
      currentUser.assignedKioskIds?.[0] ||
      activeKiosks.find((k) => !defaultStoreId || k.storeId === defaultStoreId)?.id ||
      '';
    setAdjKioskId(defaultKioskId);
    setAdjModalOpen(true);
  }

  useEffect(() => {
    if (!initialAdjustmentTrigger) return;
    if (initialAdjustmentTrigger.kind === 'default') {
      setSectionTab('daily');
      setAdjStatusFilter('all');
      return;
    }
    if (initialAdjustmentTrigger.kind === 'adjustment_queue') {
      setSectionTab('daily');
      setAdjStatusFilter('pending');
      window.setTimeout(() => {
        const target =
          document.getElementById('manager-adjustment-queue') ||
          document.getElementById('adjustment-requests-section');
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      return;
    }
    if (initialAdjustmentTrigger.kind === 'monthly_punctuality') {
      if (canManageAttendance) {
        setSectionTab('monthly_punctuality');
        if (initialAdjustmentTrigger.monthYM) {
          setMonthlyMonthYM(initialAdjustmentTrigger.monthYM);
        }
      }
      return;
    }
    if (initialAdjustmentTrigger.kind === 'overtime_queue') {
      setSectionTab('overtime');
      return;
    }
    if (initialAdjustmentTrigger.kind === 'shift_swap') {
      setSectionTab('shift_swap');
      return;
    }
    if (!isStaffSelfAttendance) return;
    setSectionTab('daily');
    openSupplementalModal();
    if (initialAdjustmentTrigger.kind === 'supplemental_unscheduled') {
      setAdjType('unscheduled_shift');
      setAdjShiftId('');
      setAdjWorkDate(todayYMD);
      setAdjShiftName('Ca tăng cường');
      setAdjTarget('both');
      setAdjCheckInTime('08:00');
      setAdjCheckOutTime('12:00');
    } else if (myRecentScheduledShifts.length > 0) {
      setAdjType('scheduled_shift');
      applyScheduledShiftSelection(myRecentScheduledShifts[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAdjustmentTrigger?.nonce, isStaffSelfAttendance, canManageAttendance]);

  useEffect(() => {
    if (sectionTab === 'monthly_punctuality' && monthlyMonthYM) {
      onEnsureHistoryForDate?.(monthlyMonthYM);
    }
  }, [sectionTab, monthlyMonthYM, onEnsureHistoryForDate]);

  const selectedScheduledShift = useMemo(
    () => myRecentScheduledShifts.find((s) => s.id === adjShiftId) || null,
    [myRecentScheduledShifts, adjShiftId]
  );

  const selectedScheduledAttendance = useMemo(
    () => (selectedScheduledShift ? attendanceByShiftId.get(selectedScheduledShift.id) || null : null),
    [selectedScheduledShift, attendanceByShiftId]
  );

  const selectedOpeningAssignment = useMemo(
    () => myRecentOpeningAssignments.find((a) => a.id === adjAssignmentId) || null,
    [myRecentOpeningAssignments, adjAssignmentId]
  );

  const selectedOpeningAttendance = useMemo(
    () =>
      selectedOpeningAssignment
        ? openingAttByAssignmentId.get(selectedOpeningAssignment.id) || null
        : null,
    [selectedOpeningAssignment, openingAttByAssignmentId]
  );

  const canSelectCheckOutOnly =
    (adjType === 'scheduled_shift' && Boolean(selectedScheduledAttendance?.checkInAt)) ||
    (adjType === 'opening_assignment' && Boolean(selectedOpeningAttendance?.checkInAt));

  const filteredModalKiosks = useMemo(() => {
    if (!adjStoreId) return activeKiosks;
    const byStore = activeKiosks.filter((k) => k.storeId === adjStoreId);
    return byStore.length > 0 ? byStore : activeKiosks;
  }, [activeKiosks, adjStoreId]);

  const adjLockStatus = useMemo(() => {
    if (adjType === 'scheduled_shift') {
      if (!selectedScheduledShift) return { locked: false, targetMonth: '', storeId: '' };
      return isWorkDateLocked(selectedScheduledShift.workDate, selectedScheduledShift.kioskId);
    }
    if (adjType === 'opening_assignment') {
      if (!selectedOpeningAssignment) return { locked: false, targetMonth: '', storeId: '' };
      return isWorkDateLocked(selectedOpeningAssignment.workDate, '', staffPrimaryStoreId);
    }
    if (!adjWorkDate) return { locked: false, targetMonth: '', storeId: '' };
    return isWorkDateLocked(adjWorkDate, adjKioskId, adjStoreId);
  }, [
    adjType,
    selectedScheduledShift,
    selectedOpeningAssignment,
    staffPrimaryStoreId,
    adjWorkDate,
    adjKioskId,
    adjStoreId,
    isWorkDateLocked,
  ]);

  async function handleSubmitAdjustment(e: React.FormEvent) {
    e.preventDefault();
    setAdjError(null);

    if (adjLockStatus.locked) {
      setAdjError(
        `Kỳ lương tháng ${adjLockStatus.targetMonth} của đơn vị này đã chốt chính thức, không thể gửi đề xuất bổ sung công.`
      );
      return;
    }

    if (adjType === 'scheduled_shift') {
      if (!selectedScheduledShift) {
        setAdjError('Vui lòng chọn một ca đã xếp lịch hoặc chuyển sang tab Ca làm phát sinh.');
        return;
      }
      if (!canSelectCheckOutOnly && adjTarget === 'check_out') {
        setAdjError('Ca này chưa có dữ liệu vào ca nên cần bổ sung giờ vào hoặc cả vào & ra.');
        return;
      }
    } else if (adjType === 'opening_assignment') {
      if (!selectedOpeningAssignment) {
        setAdjError('Vui lòng chọn một buổi khai trương đã phân công trong 30 ngày gần đây.');
        return;
      }
      if (!canSelectCheckOutOnly && adjTarget === 'check_out') {
        setAdjError('Buổi khai trương này chưa có dữ liệu Check-in nên cần bổ sung giờ vào hoặc cả vào & ra.');
        return;
      }
    } else {
      if (!adjStoreId && !adjKioskId) {
        setAdjError('Vui lòng chọn Quầy Takeaway hoặc Cửa hàng/Quán phát sinh công.');
        return;
      }
      if (!adjShiftName.trim()) {
        setAdjError('Vui lòng nhập tên ca phát sinh.');
        return;
      }
    }

    if (adjReason.trim().length < 5) {
      setAdjError('Vui lòng nhập lý do bổ sung chấm công (tối thiểu 5 ký tự).');
      return;
    }

    setAdjSubmitting(true);
    try {
      if (adjType === 'opening_assignment' && selectedOpeningAssignment) {
        await onSubmitAdjustment({
          requestType: 'opening_assignment',
          storeId: staffPrimaryStoreId || undefined,
          openingId: selectedOpeningAssignment.openingId,
          assignmentId: selectedOpeningAssignment.id,
          workDate: selectedOpeningAssignment.workDate,
          shiftName: `Khai trương · ${sessionLabel(selectedOpeningAssignment.session)}`,
          adjustmentTarget: adjTarget,
          proposedCheckInTime: adjTarget === 'check_out' ? '' : adjCheckInTime,
          proposedCheckOutTime: adjTarget === 'check_in' ? '' : adjCheckOutTime,
          reason: adjReason.trim(),
        });
      } else {
        await onSubmitAdjustment({
          requestType: adjType,
          storeId: adjType === 'unscheduled_shift' ? adjStoreId : undefined,
          kioskId: adjType === 'unscheduled_shift' ? adjKioskId : selectedScheduledShift?.kioskId,
          shiftId: adjType === 'scheduled_shift' ? selectedScheduledShift?.id : undefined,
          workDate: adjType === 'scheduled_shift' ? selectedScheduledShift!.workDate : adjWorkDate,
          shiftName:
            adjType === 'scheduled_shift' ? selectedScheduledShift!.shiftName : adjShiftName.trim(),
          adjustmentTarget: adjType === 'unscheduled_shift' ? 'both' : adjTarget,
          proposedCheckInTime: adjTarget === 'check_out' && adjType === 'scheduled_shift' ? '' : adjCheckInTime,
          proposedCheckOutTime: adjTarget === 'check_in' && adjType === 'scheduled_shift' ? '' : adjCheckOutTime,
          reason: adjReason.trim(),
        });
      }
      setAdjModalOpen(false);
    } catch (err) {
      setAdjError(
        formatActionError(err, 'Không thể gửi đề xuất bổ sung chấm công.')
      );
    } finally {
      setAdjSubmitting(false);
    }
  }

  async function handleApproveAdjustment(req: AttendanceAdjustmentRequest) {
    setAdjActionBusyId(req.id);
    try {
      await onReviewAdjustment(req.id, 'approved');
    } finally {
      setAdjActionBusyId(null);
    }
  }

  async function handleConfirmReject(e: React.FormEvent) {
    e.preventDefault();
    if (!rejectModalReq) return;
    const reason = rejectNoteInput.trim();
    if (!reason) {
      setRejectError('Vui lòng nhập lý do từ chối.');
      return;
    }
    setRejectError(null);
    setAdjActionBusyId(rejectModalReq.id);
    try {
      await onReviewAdjustment(rejectModalReq.id, 'rejected', reason);
      setRejectModalReq(null);
      setRejectNoteInput('');
    } catch (err) {
      setRejectError(formatActionError(err, 'Không thể từ chối đề xuất.'));
    } finally {
      setAdjActionBusyId(null);
    }
  }

  async function handleCancelAdjustment(req: AttendanceAdjustmentRequest) {
    setAdjActionBusyId(req.id);
    try {
      await onCancelAdjustment(req.id);
    } finally {
      setAdjActionBusyId(null);
    }
  }

  async function runBatchAdjustmentDecision(
    decision: 'approved' | 'rejected',
    reasonNote = ''
  ) {
    if (selectedAdjIds.length === 0) return;
    setBatchAdjBusy(decision);
    setBatchAdjBanner(null);
    const idSet = new Set(selectedAdjIds);
    const targets = pendingApprovalsForMe.filter((r) => idSet.has(r.id));
    let succeededCount = 0;
    const failedItems: Array<{ label: string; reason: string }> = [];

    for (const req of targets) {
      try {
        await onReviewAdjustment(req.id, decision, decision === 'rejected' ? reasonNote : undefined);
        succeededCount += 1;
      } catch (err) {
        failedItems.push({
          label: `${req.userName} (${formatFullDisplayDate(req.workDate)})`,
          reason: formatActionError(err, 'Lỗi xử lý'),
        });
      }
    }

    setBatchAdjBusy(null);
    setSelectedAdjIds([]);
    setBatchAdjBanner(
      summarizeBatchResult({
        actionLabel: decision === 'approved' ? 'duyệt bổ sung công' : 'từ chối bổ sung công',
        succeededCount,
        failedItems,
      })
    );
  }

  async function handleConfirmBatchAdjReject(e: React.FormEvent) {
    e.preventDefault();
    const clean = batchAdjRejectNote.trim();
    if (clean.length < 3) {
      setBatchAdjRejectError('Vui lòng nhập lý do từ chối chung (tối thiểu 3 ký tự).');
      return;
    }
    setBatchAdjRejectError(null);
    await runBatchAdjustmentDecision('rejected', clean);
    setBatchAdjRejectOpen(false);
    setBatchAdjRejectNote('');
  }

  const gpsEvaluation: GpsRadiusEvaluation | null = useMemo(() => {
    if (!modal || gpsLoading) return null;
    return evaluateGpsRadius({
      kioskLat: modal.kiosk?.lat ?? null,
      kioskLng: modal.kiosk?.lng ?? null,
      radiusMeters: modal.kiosk?.radiusMeters ?? 150,
      userLat: gpsCoords.lat,
      userLng: gpsCoords.lng,
    });
  }, [modal, gpsLoading, gpsCoords.lat, gpsCoords.lng]);

  const modalChecklistEvaluation = useMemo(() => {
    if (!modal) return null;
    const phase = modal.kind === 'checkin' ? 'opening' : 'closing';
    const { items } = resolveEffectiveChecklistItems({
      kioskId: modal.shift.kioskId,
      phase,
      templates: kioskChecklistTemplates,
    });
    return evaluateChecklistCompletion(items, checklistEntries);
  }, [modal, kioskChecklistTemplates, checklistEntries]);

  const modalLockStatus = useMemo(() => {
    if (!modal) return { locked: false, targetMonth: '', storeId: '' };
    return isWorkDateLocked(modal.shift.workDate, modal.shift.kioskId);
  }, [modal, isWorkDateLocked]);

  const modalVerificationEvaluation = useMemo(() => {
    if (!modal) return null;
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

  async function handleConfirmAttendance() {
    if (!modal) return;
    setSubmitError(null);
    if (modalLockStatus.locked) {
      setSubmitError(
        `Kỳ lương tháng ${modalLockStatus.targetMonth} của điểm bán này đã chốt chính thức, không thể ghi nhận chấm công.`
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
    if (modalVerificationEvaluation && !modalVerificationEvaluation.valid) {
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
      } else {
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
      }
      setModal(null);
    } catch (err) {
      setSubmitError(formatActionError(err, 'Không thể ghi nhận chấm công.'));
    } finally {
      setSubmitting(false);
    }
  }

  const filteredManagerAttendances = useMemo(() => {
    if (!canManageAttendance) return [];
    const allowedKioskSet = new Set(scopedKiosks.map((k) => k.id));
    const isGlobal = hasGlobalTakeawayAccessRole(sessionRole);
    const q = logSearchQuery.trim().toLowerCase();
    return attendances.filter((att) => {
      if (!isGlobal && !allowedKioskSet.has(att.kioskId)) return false;
      const targetUser = userMap.get(att.userId);
      if (
        !canSuperviseAttendanceTarget(
          targetUser || {
            id: att.userId,
            role: 'staff',
            storeId: kioskMap.get(att.kioskId)?.storeId,
            assignedKioskIds: att.kioskId ? [att.kioskId] : [],
          }
        )
      ) {
        return false;
      }
      if (logKioskFilter !== 'all' && att.kioskId !== logKioskFilter) return false;
      if (logDateFilter && att.workDate !== logDateFilter) return false;
      if (logWarningOnly && !att.checkInGpsWarning && !att.checkOutGpsWarning) return false;
      if (
        logLateEarlyOnly &&
        att.checkInStatus !== 'late' &&
        att.checkOutStatus !== 'early_checkout'
      ) {
        return false;
      }
      if (q) {
        const kiosk = kioskMap.get(att.kioskId);
        const hay = [
          targetUser?.internalName || '',
          targetUser?.staffCode || '',
          att.shiftName,
          kiosk?.code || '',
          kiosk?.name || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    canManageAttendance,
    scopedKiosks,
    attendances,
    sessionRole,
    canSuperviseAttendanceTarget,
    logKioskFilter,
    logDateFilter,
    logSearchQuery,
    logWarningOnly,
    logLateEarlyOnly,
    userMap,
    kioskMap,
  ]);

  const handleExportAttendancePdf = useCallback(async () => {
    if (exportingAttendancePdf) return;
    setExportingAttendancePdf(true);
    setAttendancePdfError(null);
    try {
      const { exportAttendanceToPdf } = await import('../utils/exportReports');
      const selectedKiosk =
        logKioskFilter !== 'all' ? kioskMap.get(logKioskFilter) || null : null;
      const scopeLabel = selectedKiosk
        ? `${selectedKiosk.code} — ${selectedKiosk.name}`
        : !hasGlobalTakeawayAccessRole(sessionRole)
        ? `Phạm vi ${scopedKiosks.length} quầy được phân công`
        : `Toàn chuỗi Takeaway (${scopedKiosks.length} quầy)`;
      const filterParts: string[] = [];
      if (logSearchQuery.trim()) filterParts.push(`Từ khóa "${logSearchQuery.trim()}"`);
      if (logWarningOnly) filterParts.push('Chỉ cảnh báo GPS');
      if (logLateEarlyOnly) filterParts.push('Chỉ đi trễ / ra sớm');

      await exportAttendanceToPdf({
        attendances: filteredManagerAttendances,
        users,
        kiosks,
        stores,
        periodLabel: logDateFilter ? formatFullDisplayDate(logDateFilter) : 'Tất cả ngày',
        scopeLabel,
        filterSummary: filterParts.length > 0 ? filterParts.join(' · ') : undefined,
      });
    } catch (err) {
      setAttendancePdfError(
        err instanceof Error ? err.message : 'Không thể xuất báo cáo chấm công PDF.'
      );
    } finally {
      setExportingAttendancePdf(false);
    }
  }, [
    exportingAttendancePdf,
    logKioskFilter,
    kioskMap,
    sessionRole,
    scopedKiosks.length,
    logSearchQuery,
    logWarningOnly,
    logLateEarlyOnly,
    filteredManagerAttendances,
    users,
    kiosks,
    stores,
    logDateFilter,
  ]);

  const canReviewRequest = useCallback(
    (req: AttendanceAdjustmentRequest): boolean => {
      if (!canApproveAdjustments) return false;
      if (req.userId === currentUser.id) return false;
      if (currentUser.linkedUid && req.userUid && req.userUid === currentUser.linkedUid) {
        return false;
      }
      const targetUser = userMap.get(req.userId);
      return canSuperviseAttendanceTarget(
        targetUser || {
          id: req.userId,
          role: 'staff',
          linkedUid: req.userUid,
          storeId: req.storeId,
          assignedKioskIds: req.kioskId ? [req.kioskId] : [],
        }
      );
    },
    [
      canApproveAdjustments,
      currentUser.id,
      currentUser.linkedUid,
      userMap,
      canSuperviseAttendanceTarget,
    ]
  );

  const pendingApprovalsForMe = useMemo(
    () =>
      adjustmentRequests.filter(
        (req) => req.status === 'pending' && canReviewRequest(req)
      ),
    [adjustmentRequests, canReviewRequest]
  );

  const filteredPendingApprovalsForMe = useMemo(
    () =>
      filterQueueByStore({
        items: pendingApprovalsForMe,
        storeFilter: adjQueueStoreFilter,
        getStoreId: (req) =>
          (req.kioskId ? kioskMap.get(req.kioskId)?.storeId : '') || req.storeId || '',
      }),
    [pendingApprovalsForMe, adjQueueStoreFilter, kioskMap]
  );

  const selectableAdjIds = useMemo(
    () =>
      resolveBatchSelectableIds({
        items: filteredPendingApprovalsForMe,
        getId: (req) => req.id,
        canSelect: (req) => !isWorkDateLocked(req.workDate, req.kioskId, req.storeId).locked,
      }),
    [filteredPendingApprovalsForMe, isWorkDateLocked]
  );

  useEffect(() => {
    const valid = new Set(selectableAdjIds);
    setSelectedAdjIds((prev) => {
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [selectableAdjIds]);

  const visibleAdjustmentHistory = useMemo(() => {
    const q = adjSearch.trim().toLowerCase();
    return adjustmentRequests.filter((req) => {
      const isMine =
        req.userId === currentUser.id ||
        (Boolean(currentUser.linkedUid) && req.userUid === currentUser.linkedUid);
      const targetUser = userMap.get(req.userId);
      const isScopedMgr =
        canApproveAdjustments &&
        !isMine &&
        canSuperviseAttendanceTarget(
          targetUser || {
            id: req.userId,
            role: 'staff',
            linkedUid: req.userUid,
            storeId: req.storeId,
            assignedKioskIds: req.kioskId ? [req.kioskId] : [],
          }
        );
      if (!isMine && !isScopedMgr) return false;
      if (adjStatusFilter !== 'all' && req.status !== adjStatusFilter) return false;
      if (q) {
        const opening = req.openingId ? openingMap.get(req.openingId) : undefined;
        const haystack = [
          req.userName,
          req.userCode,
          req.shiftName,
          req.reason,
          req.workDate,
          kioskMap.get(req.kioskId)?.name || '',
          storeMap.get(req.storeId)?.name || '',
          opening?.locationName || '',
          opening?.customerName || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    adjustmentRequests,
    currentUser.id,
    currentUser.linkedUid,
    userMap,
    canApproveAdjustments,
    canSuperviseAttendanceTarget,
    adjStatusFilter,
    adjSearch,
    kioskMap,
    storeMap,
    openingMap,
  ]);

  const summaryStats = useMemo(() => {
    const todayMyShifts = myShifts.filter((s) => s.workDate === todayYMD);
    const todayCheckedIn = todayMyShifts.filter((s) => attendanceByShiftId.get(s.id)?.checkInAt).length;
    const isGlobal = hasGlobalTakeawayAccessRole(sessionRole);
    const allowedKioskSet = new Set(scopedKiosks.map((k) => k.id));
    const scopedAttendances = attendances.filter((a) => {
      if (!isGlobal && !allowedKioskSet.has(a.kioskId)) return false;
      const targetUser = userMap.get(a.userId);
      return canSuperviseAttendanceTarget(
        targetUser || {
          id: a.userId,
          role: 'staff',
          storeId: kioskMap.get(a.kioskId)?.storeId,
          assignedKioskIds: a.kioskId ? [a.kioskId] : [],
        }
      );
    });
    const todayLog = scopedAttendances.filter((a) => a.workDate === todayYMD);
    const todayWarnings = todayLog.filter((a) => a.checkInGpsWarning || a.checkOutGpsWarning).length;
    return {
      todayMyCount: todayMyShifts.length,
      todayCheckedIn,
      todayLogCount: todayLog.length,
      todayWarnings,
    };
  }, [
    myShifts,
    todayYMD,
    attendanceByShiftId,
    attendances,
    scopedKiosks,
    sessionRole,
    userMap,
    canSuperviseAttendanceTarget,
  ]);

  const myPendingAdjustmentCount = useMemo(
    () =>
      adjustmentRequests.filter(
        (r) => r.status === 'pending' && r.userId === currentUser.id
      ).length,
    [adjustmentRequests, currentUser.id]
  );

  // Shift Swap / Handover computed lists & handlers
  const eligibleMySwapShifts = useMemo(
    () =>
      isStaffSelfAttendance
        ? shifts
            .filter(
              (s) =>
                s.userId === currentUser.id &&
                s.status === 'scheduled' &&
                !isWorkDateLocked(s.workDate, s.kioskId).locked &&
                isKioskShiftEligibleForSwap({
                  shift: s,
                  attendances,
                  activeSwaps: kioskShiftSwaps,
                }).eligible
            )
            .sort((a, b) => a.workDate.localeCompare(b.workDate) || a.startTime.localeCompare(b.startTime))
        : [],
    [isStaffSelfAttendance, shifts, currentUser.id, attendances, kioskShiftSwaps, isWorkDateLocked]
  );

  const swapSourceShift = useMemo(
    () => eligibleMySwapShifts.find((s) => s.id === swapSourceShiftId) || null,
    [eligibleMySwapShifts, swapSourceShiftId]
  );

  const eligibleSwapPeers = useMemo(() => {
    if (!swapSourceShift) return [];
    return findEligibleShiftSwapPeers({
      sourceShift: swapSourceShift,
      requester: currentUser,
      users,
      kiosks,
      shifts,
      attendances,
      dayOffs: [],
      activeSwaps: kioskShiftSwaps,
    }).map((entry) => ({
      ...entry,
      twoWayShifts: entry.twoWayShifts.filter(
        (ts) => !isWorkDateLocked(ts.workDate, ts.kioskId).locked
      ),
    }));
  }, [swapSourceShift, currentUser, users, kiosks, shifts, attendances, kioskShiftSwaps, isWorkDateLocked]);

  const selectedSwapPeerEntry = useMemo(
    () => eligibleSwapPeers.find((entry) => entry.peer.id === swapTargetUserId) || null,
    [eligibleSwapPeers, swapTargetUserId]
  );

  const canReviewShiftSwap = useCallback(
    (sw: KioskShiftSwapRequest): boolean => {
      if (!canApproveAdjustments) return false;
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
        actorUid: currentUser.linkedUid || currentUser.id,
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
    },
    [
      canApproveAdjustments,
      kioskMap,
      userMap,
      currentUser.id,
      currentUser.linkedUid,
      currentUser.storeId,
      currentUser.department,
      sessionRole,
      assignedStoreIds,
      assignedKioskIds,
      kiosks,
    ]
  );

  const pendingPeerSwapsForMe = useMemo(
    () =>
      isStaffSelfAttendance
        ? kioskShiftSwaps.filter(
            (sw) =>
              sw.status === 'pending_peer' &&
              (sw.targetUserId === currentUser.id ||
                (Boolean(currentUser.linkedUid) && sw.targetUid === currentUser.linkedUid))
          )
        : [],
    [isStaffSelfAttendance, kioskShiftSwaps, currentUser.id, currentUser.linkedUid]
  );

  const pendingManagerSwapsForMe = useMemo(
    () =>
      kioskShiftSwaps.filter(
        (sw) => sw.status === 'pending_manager' && canReviewShiftSwap(sw)
      ),
    [kioskShiftSwaps, canReviewShiftSwap]
  );

  const filteredPendingManagerSwaps = useMemo(
    () =>
      filterQueueByStore({
        items: pendingManagerSwapsForMe,
        storeFilter: swapQueueStoreFilter,
        getStoreId: (sw) => kioskMap.get(sw.kioskId)?.storeId || sw.storeId || '',
      }),
    [pendingManagerSwapsForMe, swapQueueStoreFilter, kioskMap]
  );

  const selectableSwapIds = useMemo(
    () =>
      resolveBatchSelectableIds({
        items: filteredPendingManagerSwaps,
        getId: (sw) => sw.id,
        canSelect: (sw) => {
          const swLock =
            isWorkDateLocked(sw.workDate, sw.kioskId, sw.storeId).locked ||
            Boolean(
              sw.targetWorkDate &&
                isWorkDateLocked(
                  sw.targetWorkDate,
                  sw.targetKioskId || sw.kioskId,
                  sw.storeId
                ).locked
            );
          if (swLock) return false;
          const feasibility = evaluateSwapExecutionFeasibility({
            swap: sw,
            sourceShift: shiftMap.get(sw.sourceShiftId) || null,
            targetShift: sw.targetShiftId ? shiftMap.get(sw.targetShiftId) || null : null,
            shifts,
            attendances,
            dayOffs: [],
            kiosks,
          });
          return feasibility.valid;
        },
      }),
    [filteredPendingManagerSwaps, isWorkDateLocked, shiftMap, shifts, attendances, kiosks]
  );

  useEffect(() => {
    const valid = new Set(selectableSwapIds);
    setSelectedSwapIds((prev) => {
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [selectableSwapIds]);

  const visibleSwapHistory = useMemo(() => {
    const q = swapSearch.trim().toLowerCase();
    return kioskShiftSwaps.filter((sw) => {
      const isParticipant =
        sw.requesterUserId === currentUser.id ||
        sw.targetUserId === currentUser.id ||
        (Boolean(currentUser.linkedUid) &&
          (sw.requesterUid === currentUser.linkedUid || sw.targetUid === currentUser.linkedUid));
      const isScopedMgr = canApproveAdjustments && canReviewShiftSwap(sw);
      if (!isParticipant && !isScopedMgr) return false;
      if (swapStatusFilter !== 'all' && sw.status !== swapStatusFilter) return false;
      if (q) {
        const requesterCode = userMap.get(sw.requesterUserId)?.staffCode || '';
        const targetCode = userMap.get(sw.targetUserId)?.staffCode || '';
        const hay = [
          sw.requesterName,
          requesterCode,
          sw.targetName,
          targetCode,
          sw.sourceShiftName,
          sw.targetShiftName || '',
          sw.workDate,
          sw.reason,
          kioskMap.get(sw.kioskId)?.name || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    kioskShiftSwaps,
    currentUser.id,
    currentUser.linkedUid,
    canApproveAdjustments,
    canReviewShiftSwap,
    swapStatusFilter,
    swapSearch,
    kioskMap,
    userMap,
  ]);

  const shiftSwapTabBadgeCount = pendingPeerSwapsForMe.length + pendingManagerSwapsForMe.length;

  function openSwapModal(prefillShift?: KioskShift) {
    if (!isStaffSelfAttendance) return;
    setSwapError(null);
    setSwapReason('');
    const chosenShiftId = prefillShift?.id || eligibleMySwapShifts[0]?.id || '';
    setSwapSourceShiftId(chosenShiftId);
    setSwapMode('give_away');
    setSwapTargetUserId('');
    setSwapTargetShiftId('');
    setSwapModalOpen(true);
  }

  useEffect(() => {
    if (!swapModalOpen) return;
    if (eligibleSwapPeers.length === 0) {
      setSwapTargetUserId('');
      setSwapTargetShiftId('');
      return;
    }
    const stillValid = eligibleSwapPeers.some((p) => p.peer.id === swapTargetUserId);
    const chosenEntry = stillValid
      ? eligibleSwapPeers.find((p) => p.peer.id === swapTargetUserId)!
      : eligibleSwapPeers[0];
    if (!stillValid) {
      setSwapTargetUserId(chosenEntry.peer.id);
    }
    if (swapMode === 'two_way_swap') {
      if (!chosenEntry.twoWayShifts.some((s) => s.id === swapTargetShiftId)) {
        setSwapTargetShiftId(chosenEntry.twoWayShifts[0]?.id || '');
      }
    } else if (swapTargetShiftId) {
      setSwapTargetShiftId('');
    }
  }, [swapModalOpen, eligibleSwapPeers, swapTargetUserId, swapMode, swapTargetShiftId]);

  async function handleSubmitSwap(e: React.FormEvent) {
    e.preventDefault();
    if (!onCreateShiftSwap) return;
    setSwapError(null);
    if (!swapSourceShiftId) {
      setSwapError('Vui lòng chọn ca làm cần đổi hoặc nhường.');
      return;
    }
    if (!swapTargetUserId) {
      setSwapError('Vui lòng chọn đồng nghiệp cùng cửa hàng / quầy nhận ca.');
      return;
    }
    if (swapMode === 'two_way_swap' && !swapTargetShiftId) {
      setSwapError('Vui lòng chọn ca đối ứng của đồng nghiệp để đổi 2 chiều.');
      return;
    }
    if (swapReason.trim().length < 3) {
      setSwapError('Vui lòng nhập lý do đổi / nhường ca (tối thiểu 3 ký tự).');
      return;
    }

    setSwapBusy(true);
    try {
      await onCreateShiftSwap({
        swapMode,
        sourceShiftId: swapSourceShiftId,
        targetUserId: swapTargetUserId,
        ...(swapMode === 'two_way_swap' ? { targetShiftId: swapTargetShiftId } : {}),
        reason: swapReason.trim(),
      });
      setSwapModalOpen(false);
      setSectionTab('shift_swap');
    } catch (err) {
      setSwapError(formatActionError(err, 'Không thể tạo phiếu đổi / nhường ca.'));
    } finally {
      setSwapBusy(false);
    }
  }

  async function handlePeerAcceptSwap(sw: KioskShiftSwapRequest) {
    if (!onRespondShiftSwap) return;
    setSwapActionError(null);
    setSwapActionBusyId(sw.id);
    try {
      await onRespondShiftSwap(sw.id, 'accept');
    } catch (err) {
      setSwapActionError(formatActionError(err, 'Không thể xác nhận nhận ca.'));
    } finally {
      setSwapActionBusyId(null);
    }
  }

  async function handleManagerApproveSwap(sw: KioskShiftSwapRequest) {
    if (!onReviewShiftSwap) return;
    setSwapActionError(null);
    setSwapActionBusyId(sw.id);
    try {
      await onReviewShiftSwap(sw.id, 'approved');
    } catch (err) {
      setSwapActionError(formatActionError(err, 'Không thể duyệt đổi / nhường ca.'));
    } finally {
      setSwapActionBusyId(null);
    }
  }

  async function handleCancelSwap(sw: KioskShiftSwapRequest) {
    if (!onCancelShiftSwap) return;
    setSwapActionError(null);
    setSwapActionBusyId(sw.id);
    try {
      await onCancelShiftSwap(sw.id);
    } catch (err) {
      setSwapActionError(formatActionError(err, 'Không thể hủy phiếu đổi ca.'));
    } finally {
      setSwapActionBusyId(null);
    }
  }

  async function handleConfirmSwapReject(e: React.FormEvent) {
    e.preventDefault();
    if (!swapRejectModal) return;
    const note = swapRejectNote.trim();
    if (note.length < 3) {
      setSwapRejectError('Vui lòng nhập lý do từ chối (tối thiểu 3 ký tự).');
      return;
    }
    setSwapRejectError(null);
    setSwapActionBusyId(swapRejectModal.swap.id);
    try {
      if (swapRejectModal.actorRole === 'peer') {
        if (!onRespondShiftSwap) throw new Error('Chức năng phản hồi đổi ca chưa sẵn sàng.');
        await onRespondShiftSwap(swapRejectModal.swap.id, 'reject', note);
      } else {
        if (!onReviewShiftSwap) throw new Error('Chức năng duyệt đổi ca chưa sẵn sàng.');
        await onReviewShiftSwap(swapRejectModal.swap.id, 'rejected', note);
      }
      setSwapRejectModal(null);
      setSwapRejectNote('');
    } catch (err) {
      setSwapRejectError(err instanceof Error ? err.message : 'Không thể từ chối phiếu.');
    } finally {
      setSwapActionBusyId(null);
    }
  }

  async function runBatchSwapDecision(
    decision: 'approved' | 'rejected',
    reasonNote = ''
  ) {
    if (!onReviewShiftSwap || selectedSwapIds.length === 0) return;
    setBatchSwapBusy(decision);
    setBatchSwapBanner(null);
    const idSet = new Set(selectedSwapIds);
    const targets = pendingManagerSwapsForMe.filter((sw) => idSet.has(sw.id));
    let succeededCount = 0;
    const failedItems: Array<{ label: string; reason: string }> = [];

    for (const sw of targets) {
      try {
        await onReviewShiftSwap(sw.id, decision, decision === 'rejected' ? reasonNote : undefined);
        succeededCount += 1;
      } catch (err) {
        failedItems.push({
          label: `${sw.requesterName} ↔ ${sw.targetName}`,
          reason: err instanceof Error ? err.message : 'Lỗi xử lý',
        });
      }
    }

    setBatchSwapBusy(null);
    setSelectedSwapIds([]);
    setBatchSwapBanner(
      summarizeBatchResult({
        actionLabel: decision === 'approved' ? 'duyệt đổi/nhường ca' : 'từ chối đổi/nhường ca',
        succeededCount,
        failedItems,
      })
    );
  }

  async function handleConfirmBatchSwapReject(e: React.FormEvent) {
    e.preventDefault();
    const clean = batchSwapRejectNote.trim();
    if (clean.length < 3) {
      setBatchSwapRejectError('Vui lòng nhập lý do từ chối chung (tối thiểu 3 ký tự).');
      return;
    }
    setBatchSwapRejectError(null);
    await runBatchSwapDecision('rejected', clean);
    setBatchSwapRejectOpen(false);
    setBatchSwapRejectNote('');
  }

  // Monthly Punctuality Analytics Engine & Filter Pipeline
  const scopedFilterStoresForMonthly = useMemo(() => {
    const usedIds = new Set(scopedKiosks.map((k) => k.storeId).filter(Boolean));
    return stores.filter((s) => s.isActive && (hasGlobalTakeawayAccessRole(sessionRole) || usedIds.has(s.id)));
  }, [stores, scopedKiosks, sessionRole]);

  const monthlyKioskOptions = useMemo(() => {
    if (monthlyStoreFilter === 'all') return scopedKiosks;
    if (monthlyStoreFilter === '__unassigned__') {
      return scopedKiosks.filter((k) => !k.storeId || !storeMap.has(k.storeId));
    }
    return scopedKiosks.filter((k) => k.storeId === monthlyStoreFilter);
  }, [scopedKiosks, monthlyStoreFilter, storeMap]);

  const monthlyPunctualityReport = useMemo(() => {
    if (!canManageAttendance) return null;
    const isGlobal = hasGlobalTakeawayAccessRole(sessionRole);
    const allowedKioskSet = new Set(scopedKiosks.map((k) => k.id));
    return computeMonthlyPunctualityReport({
      monthYM: monthlyMonthYM || currentMonthYM,
      shifts,
      attendances,
      openings,
      assignments,
      openingAttendances,
      users,
      kiosks,
      stores,
      storeIdFilter: monthlyStoreFilter,
      kioskIdFilter: monthlyKioskFilter,
      todayYMD,
      canIncludeRecord: ({ userId, kioskId, storeId, staff }) => {
        if (!isGlobal && !kioskId.startsWith('opening_') && !allowedKioskSet.has(kioskId)) {
          return false;
        }
        return canSuperviseAttendanceTarget(
          staff || {
            id: userId,
            role: 'staff',
            storeId,
            assignedKioskIds: kioskId && !kioskId.startsWith('opening_') ? [kioskId] : [],
          }
        );
      },
    });
  }, [
    canManageAttendance,
    sessionRole,
    scopedKiosks,
    monthlyMonthYM,
    currentMonthYM,
    shifts,
    attendances,
    openings,
    assignments,
    openingAttendances,
    users,
    kiosks,
    stores,
    monthlyStoreFilter,
    monthlyKioskFilter,
    todayYMD,
    canSuperviseAttendanceTarget,
  ]);

  const filteredMonthlyRows = useMemo(() => {
    if (!monthlyPunctualityReport) return [];
    const q = monthlySearch.trim().toLowerCase();
    return monthlyPunctualityReport.rows.filter((r) => {
      if (monthlyIssueFilter === 'has_issues' && r.totalIssuesCount === 0) return false;
      if (monthlyIssueFilter === 'late' && r.lateCount === 0) return false;
      if (
        monthlyIssueFilter === 'missing_or_missed' &&
        r.missingCheckoutCount === 0 &&
        r.missedShiftCount === 0 &&
        r.anomalyCount === 0
      ) {
        return false;
      }
      if (monthlyIssueFilter === 'gps_warning' && r.gpsWarningCount === 0) return false;
      if (q) {
        const hay = `${r.staffCode} ${r.staffName} ${r.primaryStoreName} ${r.department}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [monthlyPunctualityReport, monthlySearch, monthlyIssueFilter]);

  const punctualityDetailRow = useMemo(() => {
    if (!punctualityDetailUserId || !monthlyPunctualityReport) return null;
    return (
      monthlyPunctualityReport.rows.find((r) => r.userId === punctualityDetailUserId) || null
    );
  }, [punctualityDetailUserId, monthlyPunctualityReport]);

  const buildMonthlyExportMeta = useCallback(() => {
    const selectedStore =
      monthlyStoreFilter !== 'all' && monthlyStoreFilter !== '__unassigned__'
        ? storeMap.get(monthlyStoreFilter) || null
        : null;
    const selectedKiosk =
      monthlyKioskFilter !== 'all' ? kioskMap.get(monthlyKioskFilter) || null : null;
    const scopeParts: string[] = [];
    if (selectedKiosk) {
      scopeParts.push(`${selectedKiosk.code} — ${selectedKiosk.name}`);
    } else if (selectedStore) {
      scopeParts.push(`${selectedStore.code ? `${selectedStore.code} · ` : ''}${selectedStore.name}`);
    } else if (!hasGlobalTakeawayAccessRole(sessionRole)) {
      scopeParts.push(`Phạm vi ${scopedKiosks.length} quầy được phân công`);
    } else {
      scopeParts.push(`Toàn chuỗi (${scopedKiosks.length} quầy)`);
    }

    const filterParts: string[] = [];
    if (monthlySearch.trim()) filterParts.push(`Từ khóa "${monthlySearch.trim()}"`);
    if (monthlyIssueFilter === 'has_issues') filterParts.push('Chỉ nhân sự có vi phạm/lưu ý');
    else if (monthlyIssueFilter === 'late') filterParts.push('Chỉ nhân sự đi muộn');
    else if (monthlyIssueFilter === 'missing_or_missed') filterParts.push('Chỉ thiếu check-out / vắng');
    else if (monthlyIssueFilter === 'gps_warning') filterParts.push('Chỉ cảnh báo GPS');

    return {
      scopeLabel: scopeParts.join(' · '),
      filterSummary: filterParts.length > 0 ? filterParts.join(' · ') : undefined,
    };
  }, [
    monthlyStoreFilter,
    monthlyKioskFilter,
    storeMap,
    kioskMap,
    sessionRole,
    scopedKiosks.length,
    monthlySearch,
    monthlyIssueFilter,
  ]);

  const handleExportMonthlyPunctuality = useCallback(
    async (kind: 'excel' | 'pdf') => {
      if (!monthlyPunctualityReport || exportingMonthlyKind) return;
      setExportingMonthlyKind(kind);
      setMonthlyExportError(null);
      try {
        const meta = buildMonthlyExportMeta();
        const filteredReport = {
          ...monthlyPunctualityReport,
          rows: filteredMonthlyRows,
          staffCount: filteredMonthlyRows.length,
        };
        const {
          exportMonthlyPunctualityToExcel,
          exportMonthlyPunctualityToPdf,
        } = await import('../utils/exportReports');
        if (kind === 'excel') {
          await exportMonthlyPunctualityToExcel({
            report: filteredReport,
            scopeLabel: meta.scopeLabel,
            filterSummary: meta.filterSummary,
          });
        } else {
          await exportMonthlyPunctualityToPdf({
            report: filteredReport,
            scopeLabel: meta.scopeLabel,
            filterSummary: meta.filterSummary,
          });
        }
      } catch (err) {
        setMonthlyExportError(
          err instanceof Error ? err.message : 'Không thể xuất báo cáo chuyên cần tháng.'
        );
      } finally {
        setExportingMonthlyKind(null);
      }
    },
    [monthlyPunctualityReport, exportingMonthlyKind, buildMonthlyExportMeta, filteredMonthlyRows]
  );

  function violationKindLabel(kind: MonthlyPunctualityViolationKind): {
    label: string;
    toneClass: string;
  } {
    switch (kind) {
      case 'late':
        return { label: 'Đi muộn', toneClass: 'text-red-700 dark:text-red-400' };
      case 'early_checkout':
        return { label: 'Ra ca sớm', toneClass: 'text-amber-700 dark:text-amber-300' };
      case 'gps_warning':
        return { label: 'Cảnh báo GPS', toneClass: 'text-amber-700 dark:text-amber-300' };
      case 'missing_checkout':
        return { label: 'Thiếu check-out', toneClass: 'text-orange-700 dark:text-orange-400' };
      case 'missed_shift':
        return { label: 'Chưa vào ca', toneClass: 'text-red-700 dark:text-red-400' };
      default:
        return { label: 'Lỗi giờ công', toneClass: 'text-red-700 dark:text-red-400' };
    }
  }

  return (
    <div className="space-y-4">
      {/* Segmented Switcher (Chấm công | Đổi / Thay ca | Chuyên cần tháng | Ứng lương) + Primary Action */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-2.5">
        <div
          role="tablist"
          aria-label="Phân mục chấm công, đổi ca, chuyên cần và ứng lương"
          className="inline-flex flex-wrap items-center p-1 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 gap-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === 'daily'}
            onClick={() => setSectionTab('daily')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap shrink-0 transition-colors ${
              sectionTab === 'daily'
                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Chấm công</span>
            {pendingApprovalsForMe.length > 0 && (
              <span className="font-mono tabular-nums text-[11px] opacity-90">
                ({pendingApprovalsForMe.length})
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === 'overtime'}
            onClick={() => setSectionTab('overtime')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap shrink-0 transition-colors ${
              sectionTab === 'overtime'
                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Tăng ca (OT)</span>
            {pendingOvertimeCount > 0 && (
              <span className="font-mono tabular-nums text-[11px] text-orange-500 dark:text-orange-400 font-bold">
                ({pendingOvertimeCount})
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === 'shift_swap'}
            onClick={() => setSectionTab('shift_swap')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap shrink-0 transition-colors ${
              sectionTab === 'shift_swap'
                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Đổi / Thay ca</span>
            {shiftSwapTabBadgeCount > 0 && (
              <span className="font-mono tabular-nums text-[11px] text-orange-500 dark:text-orange-400 font-bold">
                ({shiftSwapTabBadgeCount})
              </span>
            )}
          </button>

          {canManageAttendance && (
            <button
              type="button"
              role="tab"
              aria-selected={sectionTab === 'monthly_punctuality'}
              onClick={() => setSectionTab('monthly_punctuality')}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap shrink-0 transition-colors ${
                sectionTab === 'monthly_punctuality'
                  ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Chuyên cần tháng</span>
            </button>
          )}

          {onOpenSalaryAdvances && (
            <button
              type="button"
              role="tab"
              aria-selected="false"
              onClick={onOpenSalaryAdvances}
              className="min-h-[38px] px-3.5 rounded-lg text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap shrink-0"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Ứng lương</span>
              {salaryPendingCount > 0 && (
                <span className="font-mono tabular-nums text-[11px] text-orange-600 dark:text-orange-400 font-bold">
                  ({salaryPendingCount})
                </span>
              )}
            </button>
          )}
        </div>

        {isStaffSelfAttendance ? (
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {sectionTab === 'shift_swap' && onCreateShiftSwap ? (
              <button
                type="button"
                onClick={() => openSwapModal()}
                className="min-h-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <ArrowLeftRight className="w-4 h-4" />
                <span>Tạo yêu cầu đổi / nhường ca</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openSupplementalModal()}
                className="min-h-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <ClipboardPlus className="w-4 h-4" />
                <span>Đề xuất bổ sung công</span>
              </button>
            )}
          </div>
        ) : canManageAttendance ? (
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {canManageAssignedKiosks && onOpenScheduleModal && (
              <button
                type="button"
                onClick={onOpenScheduleModal}
                className="min-h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold cursor-pointer touch-manipulation whitespace-nowrap"
              >
                + Xếp ca mới
              </button>
            )}
            <button
              type="button"
              onClick={() => openManualAddModal()}
              className="min-h-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm chấm công</span>
            </button>
          </div>
        ) : null}
      </div>

      {sectionTab === 'overtime' ? (
        <OvertimeQueueSection
          currentUser={currentUser}
          isStaffSelfAttendance={isStaffSelfAttendance}
          canApprove={canApproveAdjustments}
          overtimeRequests={overtimeRequests}
          kioskMap={kioskMap}
          storeMap={storeMap}
          onReviewOvertime={onReviewOvertimeRequest}
          onCancelOvertime={onCancelOvertimeRequest}
          canSuperviseOvertime={canSuperviseOvertimeRequest}
        />
      ) : sectionTab === 'shift_swap' ? (
        <div className="space-y-4">
          {swapActionError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-xs text-red-700 dark:text-red-300">
              {swapActionError}
            </div>
          )}

          {/* Shift Swap KPI Strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Lời mời nhận ca
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-orange-700 dark:text-orange-400 mt-1">
                {pendingPeerSwapsForMe.length}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Đang chờ bạn xác nhận
              </div>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Chờ quản lý duyệt
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 mt-1">
                {canApproveAdjustments
                  ? pendingManagerSwapsForMe.length
                  : visibleSwapHistory.filter((s) => s.status === 'pending_manager').length}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Đã có đồng nghiệp nhận
              </div>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Đã duyệt đổi ca
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                {visibleSwapHistory.filter((s) => s.status === 'approved').length}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Hoán đổi lịch trực tự động
              </div>
            </div>
          </div>

          {/* Pending Peer Confirmation Queue (Staff) */}
          {isStaffSelfAttendance && pendingPeerSwapsForMe.length > 0 && (
            <section className="bg-white dark:bg-zinc-900 border border-orange-200 dark:border-orange-900/50 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 bg-orange-50/70 dark:bg-orange-950/20 border-b border-orange-200/80 dark:border-orange-900/40 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ArrowLeftRight className="w-4 h-4 text-orange-600 shrink-0" />
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Lời mời đổi / nhường ca cần bạn xác nhận ({pendingPeerSwapsForMe.length})
                  </h2>
                </div>
              </div>
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {pendingPeerSwapsForMe.map((sw) => {
                  const busy = swapActionBusyId === sw.id;
                  const srcKiosk = kioskMap.get(sw.kioskId);
                  const tgtKiosk = sw.targetKioskId ? kioskMap.get(sw.targetKioskId) : null;
                  const swLock =
                    isWorkDateLocked(sw.workDate, sw.kioskId, sw.storeId).locked ||
                    Boolean(
                      sw.targetWorkDate &&
                        isWorkDateLocked(
                          sw.targetWorkDate,
                          sw.targetKioskId || sw.kioskId,
                          sw.storeId
                        ).locked
                    );
                  return (
                    <div
                      key={`peer_sw_${sw.id}`}
                      className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className="font-semibold text-orange-700 dark:text-orange-400">
                            {shiftSwapModeLabel(sw.swapMode)}
                          </span>
                          <span aria-hidden="true" className="text-zinc-400">·</span>
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            Từ {sw.requesterName}
                            {userMap.get(sw.requesterUserId)?.staffCode
                              ? ` (${userMap.get(sw.requesterUserId)?.staffCode})`
                              : ''}
                          </span>
                          <span aria-hidden="true" className="text-zinc-400">·</span>
                          <span className="text-zinc-600 dark:text-zinc-300">
                            {srcKiosk?.code || sw.kioskId} · {srcKiosk?.name || 'Quầy Takeaway'}
                          </span>
                        </div>
                        <div className="text-xs font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                          Ca bạn sẽ nhận: <strong>{formatFullDisplayDate(sw.workDate)}</strong> ·{' '}
                          {sw.sourceShiftName} ({sw.sourceStartTime}–{sw.sourceEndTime})
                        </div>
                        {sw.swapMode === 'two_way_swap' && sw.targetWorkDate && (
                          <div className="text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                            Ca đổi lại của bạn: {formatFullDisplayDate(sw.targetWorkDate)} ·{' '}
                            {sw.targetShiftName} ({sw.targetStartTime}–{sw.targetEndTime})
                            {tgtKiosk ? ` tại ${tgtKiosk.code}` : ''}
                          </div>
                        )}
                        <p className="text-xs text-zinc-600 dark:text-zinc-300">
                          Lý do: {sw.reason}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {swLock ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            <Lock className="w-3.5 h-3.5" />
                            <span>Kỳ lương đã chốt</span>
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handlePeerAcceptSwap(sw)}
                              className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
                            >
                              {busy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>Đồng ý nhận ca</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setSwapRejectModal({ swap: sw, actorRole: 'peer' });
                                setSwapRejectNote('');
                                setSwapRejectError(null);
                              }}
                              className="min-h-[44px] px-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-zinc-900 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Từ chối</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Manager Approval Queue */}
          {canApproveAdjustments && pendingManagerSwapsForMe.length > 0 && (
            <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 bg-orange-50/50 dark:bg-orange-950/15 border-b border-orange-200/70 dark:border-orange-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wide text-orange-800 dark:text-orange-300">
                    Hàng đợi quản lý duyệt đổi / nhường ca ({filteredPendingManagerSwaps.length}
                    {swapQueueStoreFilter !== 'all' ? `/${pendingManagerSwapsForMe.length}` : ''})
                  </span>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Khi duyệt, hệ thống tự động cập nhật người phụ trách ca trên lịch
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {scopedQueueStores.length > 0 && (
                    <select
                      value={swapQueueStoreFilter}
                      onChange={(e) => setSwapQueueStoreFilter(e.target.value)}
                      aria-label="Lọc hàng đợi đổi ca theo cửa hàng"
                      className="min-h-[38px] px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100"
                    >
                      <option value="all">Tất cả cửa hàng</option>
                      {scopedQueueStores.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code ? `${s.code} · ` : ''}
                          {s.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {selectableSwapIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedSwapIds((prev) =>
                          prev.length === selectableSwapIds.length ? [] : selectableSwapIds
                        )
                      }
                      className="min-h-[38px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      {selectedSwapIds.length === selectableSwapIds.length
                        ? 'Bỏ chọn tất cả'
                        : `Chọn tất cả hợp lệ (${selectableSwapIds.length})`}
                    </button>
                  )}
                </div>
              </div>

              {selectedSwapIds.length > 0 && (
                <div className="px-4 py-2.5 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold font-mono tabular-nums">
                    Đã chọn {selectedSwapIds.length} phiếu đổi / nhường ca
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={batchSwapBusy !== null}
                      onClick={() => void runBatchSwapDecision('approved')}
                      className="min-h-[38px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {batchSwapBusy === 'approved' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>Duyệt hàng loạt ({selectedSwapIds.length})</span>
                    </button>
                    <button
                      type="button"
                      disabled={batchSwapBusy !== null}
                      onClick={() => {
                        setBatchSwapRejectNote('');
                        setBatchSwapRejectError(null);
                        setBatchSwapRejectOpen(true);
                      }}
                      className="min-h-[38px] px-3.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Từ chối hàng loạt</span>
                    </button>
                    <button
                      type="button"
                      disabled={batchSwapBusy !== null}
                      onClick={() => setSelectedSwapIds([])}
                      className="min-h-[38px] px-2.5 rounded-lg border border-white/25 dark:border-zinc-400 text-xs font-medium hover:bg-white/10 dark:hover:bg-zinc-200 cursor-pointer"
                    >
                      Bỏ chọn
                    </button>
                  </div>
                </div>
              )}

              {batchSwapBanner && (
                <div
                  className={`px-4 py-2.5 text-xs flex items-center justify-between gap-2 border-b ${
                    batchSwapBanner.tone === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-200'
                      : batchSwapBanner.tone === 'warning'
                      ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50 text-amber-800 dark:text-amber-200'
                      : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/50 text-red-800 dark:text-red-200'
                  }`}
                >
                  <div>
                    <strong className="font-semibold">{batchSwapBanner.title}</strong> ·{' '}
                    <span>{batchSwapBanner.message}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBatchSwapBanner(null)}
                    aria-label="Đóng thông báo hàng loạt"
                    className="p-1 rounded hover:bg-black/5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {filteredPendingManagerSwaps.length === 0 ? (
                  <div className="p-5 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    Không có phiếu đổi/nhường ca nào đang chờ duyệt tại cửa hàng đã chọn.
                  </div>
                ) : (
                  filteredPendingManagerSwaps.map((sw) => {
                  const busy = swapActionBusyId === sw.id || batchSwapBusy !== null;
                  const srcKiosk = kioskMap.get(sw.kioskId);
                  const swLock =
                    isWorkDateLocked(sw.workDate, sw.kioskId, sw.storeId).locked ||
                    Boolean(
                      sw.targetWorkDate &&
                        isWorkDateLocked(
                          sw.targetWorkDate,
                          sw.targetKioskId || sw.kioskId,
                          sw.storeId
                        ).locked
                    );
                  const feasibility = evaluateSwapExecutionFeasibility({
                    swap: sw,
                    sourceShift: shiftMap.get(sw.sourceShiftId) || null,
                    targetShift: sw.targetShiftId ? shiftMap.get(sw.targetShiftId) || null : null,
                    shifts,
                    attendances,
                    dayOffs: [],
                    kiosks,
                  });
                  const canSelectSwap = !swLock && feasibility.valid;
                  const isChecked = selectedSwapIds.includes(sw.id);

                  return (
                    <div
                      key={`mgr_sw_${sw.id}`}
                      className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <label
                          className={`min-w-[44px] min-h-[44px] -ml-2 -mt-1 flex items-center justify-center rounded-xl shrink-0 ${
                            canSelectSwap ? 'cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800' : 'opacity-45 cursor-not-allowed'
                          }`}
                          title={
                            swLock
                              ? 'Kỳ lương đã chốt'
                              : !feasibility.valid
                              ? feasibility.reason
                              : 'Chọn để xử lý hàng loạt'
                          }
                        >
                          <input
                            type="checkbox"
                            disabled={!canSelectSwap || batchSwapBusy !== null}
                            checked={isChecked}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setSelectedSwapIds((prev) =>
                                checked ? [...prev, sw.id] : prev.filter((id) => id !== sw.id)
                              );
                            }}
                            aria-label={`Chọn phiếu đổi ca của ${sw.requesterName}`}
                            className="w-4 h-4 accent-orange-600 rounded"
                          />
                        </label>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className="font-semibold text-orange-700 dark:text-orange-400">
                            {shiftSwapModeLabel(sw.swapMode)}
                          </span>
                          <span aria-hidden="true" className="text-zinc-400">·</span>
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {sw.requesterName} ↔ {sw.targetName}
                          </span>
                          <span aria-hidden="true" className="text-zinc-400">·</span>
                          <span className="text-zinc-600 dark:text-zinc-300">
                            {srcKiosk?.code || sw.kioskId} · {srcKiosk?.name || 'Quầy Takeaway'}
                          </span>
                        </div>
                        <div className="text-xs font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                          Ca nguồn: <strong>{formatFullDisplayDate(sw.workDate)}</strong> ·{' '}
                          {sw.sourceShiftName} ({sw.sourceStartTime}–{sw.sourceEndTime})
                          {sw.swapMode === 'two_way_swap' && sw.targetWorkDate
                            ? ` ⇄ Ca đổi: ${formatFullDisplayDate(sw.targetWorkDate)} · ${sw.targetShiftName} (${sw.targetStartTime}–${sw.targetEndTime})`
                            : ''}
                        </div>
                        <p className="text-xs text-zinc-600 dark:text-zinc-300">
                          Lý do: {sw.reason}
                          {sw.peerNote ? ` · Phản hồi đồng nghiệp: ${sw.peerNote}` : ''}
                        </p>
                        {!feasibility.valid && (
                          <div className="text-xs font-medium text-red-600 dark:text-red-400 flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>{feasibility.reason}</span>
                          </div>
                        )}
                      </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {swLock ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            <Lock className="w-3.5 h-3.5" />
                            <span>Kỳ lương đã chốt</span>
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={busy || !feasibility.valid}
                              onClick={() => void handleManagerApproveSwap(sw)}
                              className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
                            >
                              {busy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>Duyệt hoán đổi</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setSwapRejectModal({ swap: sw, actorRole: 'manager' });
                                setSwapRejectNote('');
                                setSwapRejectError(null);
                              }}
                              className="min-h-[44px] px-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-zinc-900 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Từ chối</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                }))}
              </div>
            </section>
          )}

          {/* Scoped Shift Swap History List */}
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Danh sách phiếu đổi & nhường ca ({visibleSwapHistory.length})
                </h2>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Phạm vi đổi / nhường ca áp dụng cho đồng nghiệp cùng cửa hàng hoặc quầy được phân công
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ClearableInput
                  type="text"
                  value={swapSearch}
                  onChange={(e) => setSwapSearch(e.target.value)}
                  onClear={() => setSwapSearch('')}
                  clearButtonLabel="Xóa tìm kiếm đổi ca"
                  placeholder="Tìm nhân sự, quầy, ca..."
                  className="h-9 w-44 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100"
                />
                <select
                  value={swapStatusFilter}
                  onChange={(e) =>
                    setSwapStatusFilter(e.target.value as 'all' | KioskShiftSwapStatus)
                  }
                  aria-label="Lọc trạng thái đổi ca"
                  className="h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100"
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="pending_peer">Chờ đồng nghiệp</option>
                  <option value="pending_manager">Chờ quản lý duyệt</option>
                  <option value="approved">Đã duyệt đổi ca</option>
                  <option value="rejected">Từ chối</option>
                  <option value="cancelled">Đã hủy</option>
                </select>
              </div>
            </div>

            {visibleSwapHistory.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <ArrowLeftRight className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  Chưa có phiếu đổi / nhường ca nào
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {isStaffSelfAttendance
                    ? 'Khi cần đổi hoặc nhường ca sắp tới, bấm "Tạo yêu cầu đổi / nhường ca" ở góc phải trên.'
                    : 'Các phiếu đổi / nhường ca của nhân sự thuộc đơn vị quản lý sẽ hiển thị tại đây.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {visibleSwapHistory.map((sw) => {
                  const isRequester =
                    sw.requesterUserId === currentUser.id ||
                    (Boolean(currentUser.linkedUid) && sw.requesterUid === currentUser.linkedUid);
                  const canCancelThis =
                    isRequester &&
                    (sw.status === 'pending_peer' || sw.status === 'pending_manager');
                  const statusTone =
                    sw.status === 'approved'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : sw.status === 'rejected'
                      ? 'text-red-600 dark:text-red-400'
                      : sw.status === 'cancelled'
                      ? 'text-zinc-500 dark:text-zinc-400'
                      : 'text-amber-700 dark:text-amber-400';
                  const srcKiosk = kioskMap.get(sw.kioskId);
                  const busy = swapActionBusyId === sw.id;

                  return (
                    <div
                      key={sw.id}
                      className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className={`font-semibold ${statusTone}`}>
                            {shiftSwapStatusLabel(sw.status)}
                          </span>
                          <span aria-hidden="true" className="text-zinc-400">·</span>
                          <span className="font-medium text-zinc-700 dark:text-zinc-300">
                            {shiftSwapModeLabel(sw.swapMode)}
                          </span>
                          <span aria-hidden="true" className="text-zinc-400">·</span>
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {sw.requesterName} → {sw.targetName}
                          </span>
                          <span aria-hidden="true" className="text-zinc-400">·</span>
                          <span className="text-zinc-500 dark:text-zinc-400">
                            {srcKiosk?.code || sw.kioskId} · {srcKiosk?.name || 'Quầy Takeaway'}
                          </span>
                        </div>

                        <div className="text-xs font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                          {formatFullDisplayDate(sw.workDate)} · {sw.sourceShiftName} (
                          {sw.sourceStartTime}–{sw.sourceEndTime})
                          {sw.swapMode === 'two_way_swap' && sw.targetWorkDate
                            ? ` ⇄ ${formatFullDisplayDate(sw.targetWorkDate)} · ${sw.targetShiftName} (${sw.targetStartTime}–${sw.targetEndTime})`
                            : ''}
                        </div>

                        <div className="text-xs text-zinc-600 dark:text-zinc-400">
                          Lý do: {sw.reason}
                          {sw.reviewNote ? ` · Ghi chú duyệt: ${sw.reviewNote}` : ''}
                          {!sw.reviewNote && sw.peerNote ? ` · Phản hồi đồng nghiệp: ${sw.peerNote}` : ''}
                        </div>
                      </div>

                      {canCancelThis && onCancelShiftSwap && (
                        <div className="shrink-0">
                          {isWorkDateLocked(sw.workDate, sw.kioskId, sw.storeId).locked ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                              <Lock className="w-3.5 h-3.5" />
                              <span>Đã chốt kỳ</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleCancelSwap(sw)}
                              className="min-h-[38px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer whitespace-nowrap"
                            >
                              Hủy yêu cầu
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : sectionTab === 'monthly_punctuality' && canManageAttendance && monthlyPunctualityReport ? (
        <div className="space-y-4">
          {/* History range notice if needed */}
          {!isFullHistoryLoaded && onLoadFullHistory && historyCutoffYMD && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
                <History className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Dữ liệu mặc định đang hiển thị từ{' '}
                  <strong className="font-mono tabular-nums">{formatFullDisplayDate(historyCutoffYMD)}</strong>{' '}
                  trở lại đây. Nếu xem tháng cũ hơn, hệ thống sẽ tự tải bổ sung khi bạn đổi tháng.
                </span>
              </div>
              <button
                type="button"
                onClick={onLoadFullHistory}
                className="h-8 px-3 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-zinc-900 text-amber-800 dark:text-amber-200 font-semibold hover:bg-amber-100/70 cursor-pointer whitespace-nowrap shrink-0"
              >
                Tải toàn bộ lịch sử
              </button>
            </div>
          )}

          {/* Monthly Punctuality Filters & Exports */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3.5 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Tổng hợp chuyên cần & đi muộn theo tháng
                </h2>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Thống kê số ca đúng giờ, tổng phút đi muộn, ra ca sớm, thiếu check-out, cảnh báo GPS và vắng ca
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exportingMonthlyKind !== null}
                  onClick={() => void handleExportMonthlyPunctuality('excel')}
                  className="h-9 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {exportingMonthlyKind === 'excel' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  )}
                  <span>Xuất Excel</span>
                </button>

                <button
                  type="button"
                  disabled={exportingMonthlyKind !== null}
                  onClick={() => void handleExportMonthlyPunctuality('pdf')}
                  className="h-9 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {exportingMonthlyKind === 'pdf' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileDown className="w-3.5 h-3.5 text-orange-600" />
                  )}
                  <span>Xuất PDF</span>
                </button>
              </div>
            </div>

            {monthlyExportError && (
              <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 px-3 py-2 flex items-center justify-between gap-2 text-xs text-red-700 dark:text-red-300">
                <span>{monthlyExportError}</span>
                <button
                  type="button"
                  onClick={() => setMonthlyExportError(null)}
                  className="p-0.5 rounded cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  Tháng thống kê
                </label>
                <MonthInputMY
                  value={monthlyMonthYM}
                  onChange={(ym) => setMonthlyMonthYM(ym || currentMonthYM)}
                  ariaLabel="Chọn tháng thống kê chuyên cần"
                  className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  Đơn vị / Cửa hàng
                </label>
                <select
                  value={monthlyStoreFilter}
                  onChange={(e) => {
                    setMonthlyStoreFilter(e.target.value);
                    setMonthlyKioskFilter('all');
                  }}
                  aria-label="Lọc chuyên cần theo cửa hàng"
                  className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                >
                  <option value="all">Tất cả đơn vị ({scopedFilterStoresForMonthly.length})</option>
                  {scopedFilterStoresForMonthly.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.code ? `${st.code} · ` : ''}{st.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  Quầy Takeaway
                </label>
                <select
                  value={monthlyKioskFilter}
                  onChange={(e) => setMonthlyKioskFilter(e.target.value)}
                  aria-label="Lọc chuyên cần theo quầy"
                  className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                >
                  <option value="all">Tất cả quầy ({monthlyKioskOptions.length})</option>
                  {monthlyKioskOptions.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.code} · {k.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  Phân loại vi phạm
                </label>
                <select
                  value={monthlyIssueFilter}
                  onChange={(e) =>
                    setMonthlyIssueFilter(
                      e.target.value as
                        | 'all'
                        | 'has_issues'
                        | 'late'
                        | 'missing_or_missed'
                        | 'gps_warning'
                    )
                  }
                  aria-label="Lọc theo tình trạng chuyên cần"
                  className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                >
                  <option value="all">Tất cả nhân sự ({monthlyPunctualityReport.rows.length})</option>
                  <option value="has_issues">Có vi phạm / lưu ý</option>
                  <option value="late">Có đi muộn</option>
                  <option value="missing_or_missed">Thiếu check-out / Chưa vào ca</option>
                  <option value="gps_warning">Có cảnh báo GPS</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  Tìm nhân sự
                </label>
                <ClearableInput
                  type="text"
                  value={monthlySearch}
                  onChange={(e) => setMonthlySearch(e.target.value)}
                  onClear={() => setMonthlySearch('')}
                  clearButtonLabel="Xóa từ khóa tìm chuyên cần"
                  placeholder="Tên, mã NV, đơn vị..."
                  className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>
          </div>

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Tỷ lệ đúng giờ
              </div>
              <div
                className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                  monthlyPunctualityReport.overallPunctualityRatePct === null
                    ? 'text-zinc-900 dark:text-zinc-100'
                    : monthlyPunctualityReport.overallPunctualityRatePct >= 90
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : monthlyPunctualityReport.overallPunctualityRatePct >= 75
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {monthlyPunctualityReport.overallPunctualityRatePct !== null
                  ? `${monthlyPunctualityReport.overallPunctualityRatePct.toFixed(1)}%`
                  : '—'}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
                {monthlyPunctualityReport.totalOnTime}/{monthlyPunctualityReport.totalCheckedIn} ca đúng giờ ·{' '}
                {monthlyPunctualityReport.totalScheduledToDate} ca lịch đến nay
              </div>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Đi muộn & Ra sớm
              </div>
              <div
                className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                  monthlyPunctualityReport.totalLateCount > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-zinc-900 dark:text-zinc-100'
                }`}
              >
                {monthlyPunctualityReport.totalLateCount} lần ({monthlyPunctualityReport.totalLateMinutes}p)
              </div>
              <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
                Ra ca sớm: {monthlyPunctualityReport.totalEarlyCheckoutCount} lượt
              </div>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Thiếu check-out / Quên vào ca
              </div>
              <div
                className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                  monthlyPunctualityReport.totalMissingCheckoutCount +
                    monthlyPunctualityReport.totalMissedShiftCount >
                  0
                    ? 'text-[#c2410c] dark:text-orange-400'
                    : 'text-zinc-900 dark:text-zinc-100'
                }`}
              >
                {monthlyPunctualityReport.totalMissingCheckoutCount +
                  monthlyPunctualityReport.totalMissedShiftCount}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
                Thiếu ra: {monthlyPunctualityReport.totalMissingCheckoutCount} · Quên vào:{' '}
                {monthlyPunctualityReport.totalMissedShiftCount}
              </div>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Tổng giờ làm & GPS
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 mt-1">
                {formatDurationMinutes(monthlyPunctualityReport.totalWorkedMinutes)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
                Cảnh báo GPS: {monthlyPunctualityReport.totalGpsWarningCount} · Lỗi giờ:{' '}
                {monthlyPunctualityReport.totalAnomalyCount}
              </div>
            </div>
          </div>

          {/* Per-Staff Monthly Punctuality Table & Mobile Cards */}
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Bảng chuyên cần theo nhân sự ({filteredMonthlyRows.length})
              </h3>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Nhấn vào nhân sự để xem chi tiết vi phạm & sửa công
              </span>
            </div>

            {filteredMonthlyRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                Chưa có dữ liệu phân ca hoặc chấm công trong tháng {monthlyMonthYM} khớp bộ lọc.
              </div>
            ) : (
              <>
                {/* Mobile Card Stack */}
                <div className="md:hidden divide-y divide-zinc-200 dark:divide-zinc-800">
                  {filteredMonthlyRows.map((r) => (
                    <button
                      key={`mob_punct_${r.userId}`}
                      type="button"
                      onClick={() => setPunctualityDetailUserId(r.userId)}
                      className="w-full p-3.5 text-left space-y-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {r.staffCode ? (
                              <span className="font-mono text-orange-700 dark:text-orange-400 mr-1.5">
                                {r.staffCode}
                              </span>
                            ) : null}
                            {r.staffName}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {r.primaryStoreName}
                          </div>
                        </div>
                        <span
                          className={`font-mono tabular-nums text-xs font-bold shrink-0 ${
                            r.punctualityRatePct === null
                              ? 'text-zinc-400'
                              : r.punctualityRatePct >= 90
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : r.punctualityRatePct >= 75
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {r.punctualityRatePct !== null
                            ? `${r.punctualityRatePct.toFixed(1)}%`
                            : '—'}
                        </span>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 text-[11px] font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                        <div>
                          <span className="text-zinc-400 block text-[10px]">Chấm/Lịch</span>
                          {r.checkedInCount}/{r.scheduledToDateCount}
                        </div>
                        <div>
                          <span className="text-zinc-400 block text-[10px]">Muộn</span>
                          <span className={r.lateCount > 0 ? 'text-red-600 dark:text-red-400 font-semibold' : ''}>
                            {r.lateCount} ({r.totalLateMinutes}p)
                          </span>
                        </div>
                        <div>
                          <span className="text-zinc-400 block text-[10px]">Thiếu/Vắng</span>
                          <span
                            className={
                              r.missingCheckoutCount + r.missedShiftCount > 0
                                ? 'text-orange-700 dark:text-orange-400 font-semibold'
                                : ''
                            }
                          >
                            {r.missingCheckoutCount}/{r.missedShiftCount}
                          </span>
                        </div>
                        <div>
                          <span className="text-zinc-400 block text-[10px]">Giờ làm</span>
                          {formatDurationMinutes(r.workedMinutes)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                        <th className="py-2.5 px-3.5">Nhân sự</th>
                        <th className="py-2.5 px-2.5 text-center">Chấm / Lịch</th>
                        <th className="py-2.5 px-2.5 text-center">Đúng giờ</th>
                        <th className="py-2.5 px-2.5 text-center">Đi muộn (phút)</th>
                        <th className="py-2.5 px-2.5 text-center">Ra sớm</th>
                        <th className="py-2.5 px-2.5 text-center">Thiếu ra</th>
                        <th className="py-2.5 px-2.5 text-center">Quên vào</th>
                        <th className="py-2.5 px-2.5 text-center">GPS</th>
                        <th className="py-2.5 px-2.5 text-right">Giờ làm</th>
                        <th className="py-2.5 px-2.5 text-center">Tỷ lệ</th>
                        <th className="py-2.5 px-3.5 text-right">Chi tiết</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {filteredMonthlyRows.map((r) => (
                        <tr
                          key={r.userId}
                          onClick={() => setPunctualityDetailUserId(r.userId)}
                          className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/30 cursor-pointer"
                        >
                          <td className="py-3 px-3.5">
                            <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                              {r.staffCode && (
                                <span className="font-mono tabular-nums text-orange-700 dark:text-orange-400 mr-1.5">
                                  {r.staffCode}
                                </span>
                              )}
                              {r.staffName}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {r.primaryStoreName}
                              {r.department ? ` · ${r.department}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono tabular-nums font-medium">
                            {r.checkedInCount}/{r.scheduledToDateCount}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                            {r.onTimeCount}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono tabular-nums">
                            {r.lateCount > 0 ? (
                              <span className="text-red-600 dark:text-red-400 font-semibold">
                                {r.lateCount} ({r.totalLateMinutes}p)
                              </span>
                            ) : (
                              <span className="text-zinc-400">0</span>
                            )}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono tabular-nums">
                            {r.earlyCheckoutCount > 0 ? (
                              <span className="text-amber-700 dark:text-amber-300 font-semibold">
                                {r.earlyCheckoutCount}
                              </span>
                            ) : (
                              <span className="text-zinc-400">0</span>
                            )}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono tabular-nums">
                            {r.missingCheckoutCount > 0 ? (
                              <span className="text-orange-700 dark:text-orange-400 font-semibold">
                                {r.missingCheckoutCount}
                              </span>
                            ) : (
                              <span className="text-zinc-400">0</span>
                            )}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono tabular-nums">
                            {r.missedShiftCount > 0 ? (
                              <span className="text-red-600 dark:text-red-400 font-semibold">
                                {r.missedShiftCount}
                              </span>
                            ) : (
                              <span className="text-zinc-400">0</span>
                            )}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono tabular-nums">
                            {r.gpsWarningCount > 0 ? (
                              <span className="text-amber-700 dark:text-amber-300 font-semibold">
                                {r.gpsWarningCount}
                              </span>
                            ) : (
                              <span className="text-zinc-400">0</span>
                            )}
                          </td>
                          <td className="py-3 px-2.5 text-right font-mono tabular-nums font-medium text-zinc-900 dark:text-zinc-100">
                            {formatDurationMinutes(r.workedMinutes)}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono tabular-nums font-bold">
                            <span
                              className={
                                r.punctualityRatePct === null
                                  ? 'text-zinc-400'
                                  : r.punctualityRatePct >= 90
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : r.punctualityRatePct >= 75
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-red-600 dark:text-red-400'
                              }
                            >
                              {r.punctualityRatePct !== null
                                ? `${r.punctualityRatePct.toFixed(1)}%`
                                : '—'}
                            </span>
                          </td>
                          <td className="py-3 px-3.5 text-right whitespace-nowrap">
                            <span className="text-[11px] font-semibold text-orange-700 dark:text-orange-400 hover:underline">
                              {r.violations.length > 0
                                ? `${r.violations.length} lưu ý`
                                : 'Xem ca'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {/* Per-Kiosk Breakdown */}
          {monthlyPunctualityReport.kioskSummaries.length > 0 && (
            <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Tổng hợp chuyên cần theo điểm bán ({monthlyPunctualityReport.kioskSummaries.length} quầy)
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                      <th className="py-2.5 px-3.5">Quầy / Đơn vị</th>
                      <th className="py-2.5 px-2.5 text-center">Chấm / Lịch</th>
                      <th className="py-2.5 px-2.5 text-center">Đúng giờ</th>
                      <th className="py-2.5 px-2.5 text-center">Đi muộn (phút)</th>
                      <th className="py-2.5 px-2.5 text-center">Ra sớm</th>
                      <th className="py-2.5 px-2.5 text-center">Thiếu ra / Vắng</th>
                      <th className="py-2.5 px-2.5 text-center">GPS</th>
                      <th className="py-2.5 px-3.5 text-center">Tỷ lệ đúng giờ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {monthlyPunctualityReport.kioskSummaries.map((k) => (
                      <tr key={k.kioskId}>
                        <td className="py-2.5 px-3.5">
                          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                            <span className="font-mono text-orange-700 dark:text-orange-400 mr-1.5">
                              {k.kioskCode}
                            </span>
                            {k.kioskName}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {k.storeName}
                          </div>
                        </td>
                        <td className="py-2.5 px-2.5 text-center font-mono tabular-nums">
                          {k.checkedInCount}/{k.scheduledToDateCount}
                        </td>
                        <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                          {k.onTimeCount}
                        </td>
                        <td className="py-2.5 px-2.5 text-center font-mono tabular-nums">
                          {k.lateCount > 0 ? (
                            <span className="text-red-600 dark:text-red-400 font-semibold">
                              {k.lateCount} ({k.totalLateMinutes}p)
                            </span>
                          ) : (
                            '0'
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 text-center font-mono tabular-nums">
                          {k.earlyCheckoutCount}
                        </td>
                        <td className="py-2.5 px-2.5 text-center font-mono tabular-nums">
                          {k.missingCheckoutCount} / {k.missedShiftCount}
                        </td>
                        <td className="py-2.5 px-2.5 text-center font-mono tabular-nums">
                          {k.gpsWarningCount}
                        </td>
                        <td className="py-2.5 px-3.5 text-center font-mono tabular-nums font-bold">
                          {k.punctualityRatePct !== null ? `${k.punctualityRatePct.toFixed(1)}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      ) : (
        <>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {isStaffSelfAttendance ? (
          <>
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Ca hôm nay của tôi
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 mt-1">
                {summaryStats.todayCheckedIn}/{summaryStats.todayMyCount}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Đã check-in / tổng ca
              </div>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Ca sắp tới (14 ngày)
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 mt-1">
                {myShifts.filter((s) => s.workDate >= todayYMD).length}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Lịch trực Takeaway
              </div>
            </div>

            <div className="col-span-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Đề xuất bổ sung công của tôi
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 mt-1">
                {myPendingAdjustmentCount} chờ duyệt
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Quên chấm công hoặc ca phát sinh được quản lý duyệt trực tiếp
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Lượt chấm công hôm nay
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 mt-1">
                {summaryStats.todayLogCount}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                {scopedKiosks.length} quầy thuộc phạm vi
              </div>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Nhân sự thuộc phạm vi
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 mt-1">
                {scopedStaffForManualAdd.length}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Tài khoản Nhân viên hoạt động
              </div>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Cảnh báo GPS hôm nay
              </div>
              <div
                className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                  summaryStats.todayWarnings > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-zinc-900 dark:text-zinc-100'
                }`}
              >
                {summaryStats.todayWarnings}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Ngoài bán kính hoặc thiếu GPS
              </div>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Đề xuất chờ bạn duyệt
              </div>
              <div
                className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                  pendingApprovalsForMe.length > 0
                    ? 'text-[#c2410c] dark:text-orange-400'
                    : 'text-zinc-900 dark:text-zinc-100'
                }`}
              >
                {pendingApprovalsForMe.length}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Quên chấm công · Ca phát sinh
              </div>
            </div>
          </>
        )}
      </div>

      {/* Personal Shift Check-in / Check-out Card (Strictly Staff Role Only) */}
      {isStaffSelfAttendance && (
        <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-orange-600 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Ca làm hôm nay & sắp tới của tôi
                </h2>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Khi nhấn Check-in, hệ thống sẽ hiển thị Lưu ý điểm bán và đối chiếu bán kính GPS
                </p>
              </div>
            </div>
          </div>

          {myShifts.length === 0 ? (
          <div className="p-8 text-center">
            <Store className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              Bạn chưa có ca làm Quầy Takeaway nào trong thời gian này
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Nếu bạn có đi làm ca phát sinh chưa xếp lịch, hãy bấm &ldquo;Đề xuất bổ sung công&rdquo; ở phía trên.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {myShifts.map((shift) => {
              const kiosk = kioskMap.get(shift.kioskId) || null;
              const att = attendanceByShiftId.get(shift.id) || null;
              const isToday = shift.workDate === todayYMD;
              const isPastOrToday = shift.workDate <= todayYMD;
              const canCheckIn = !att?.checkInAt;
              const canCheckOut = Boolean(att?.checkInAt && !att?.checkOutAt);
              const isCompleted = Boolean(att?.checkInAt && att?.checkOutAt);
              const canRequestAdjustmentForShift = isPastOrToday && !isCompleted;
              const shiftLocked = isWorkDateLocked(shift.workDate, shift.kioskId).locked;
              const extraMins =
                isCompleted && att
                  ? computeAttendanceExtraMinutes({
                      workDate: shift.workDate,
                      expectedStartTime: shift.startTime,
                      expectedEndTime: shift.endTime,
                      checkInAt: att.checkInAt,
                      checkOutAt: att.checkOutAt,
                    })
                  : null;
              const existingOt = att ? overtimeByAttendanceId.get(att.id) || null : null;

              return (
                <div
                  key={shift.id}
                  className={`p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                    isToday ? 'bg-orange-50/40 dark:bg-orange-950/15' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="font-mono font-semibold text-orange-700 dark:text-orange-400">
                        {kiosk?.code || shift.kioskId}
                      </span>
                      <span aria-hidden="true" className="text-zinc-400">·</span>
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {kiosk?.name || 'Điểm làm việc'}
                      </span>
                      {isToday && (
                        <>
                          <span aria-hidden="true" className="text-zinc-400">·</span>
                          <span className="font-semibold text-orange-600 dark:text-orange-400">
                            Hôm nay
                          </span>
                        </>
                      )}
                      {shift.sourceType === 'supplemental_request' && (
                        <>
                          <span aria-hidden="true" className="text-zinc-400">·</span>
                          <span className="text-zinc-500 dark:text-zinc-400 font-medium">
                            Ca phát sinh đã duyệt
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600 dark:text-zinc-300 tabular-nums">
                      <span className="font-mono font-medium">
                        {formatFullDisplayDate(shift.workDate)}
                      </span>
                      <span aria-hidden="true" className="text-zinc-400">·</span>
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                        <Clock className="w-3.5 h-3.5 text-zinc-400" />
                        {shift.shiftName} ({shift.startTime} – {shift.endTime})
                      </span>
                    </div>

                    {kiosk?.address && (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                        <MapPin className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
                        <span className="truncate max-w-md">{kiosk.address}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">Bán kính {kiosk.radiusMeters}m</span>
                        {kiosk.mapsUrl && (
                          <a
                            href={getGoogleMapsDirectionsUrl({
                              lat: kiosk.lat,
                              lng: kiosk.lng,
                              address: kiosk.address,
                            })}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-orange-600 dark:text-orange-400 font-medium hover:underline"
                          >
                            Chỉ đường
                          </a>
                        )}
                      </div>
                    )}

                    {shift.notes && (
                      <div className="text-xs text-zinc-600 dark:text-zinc-300">
                        Ghi chú ca: {shift.notes}
                      </div>
                    )}

                    {att && (
                      <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                        {att.checkInAt && (
                          <span>
                            Vào: <strong>{formatClock(att.checkInAt)}</strong> (
                            {attendanceCheckInStatusLabel(att.checkInStatus)}
                            {att.checkInDistanceMeters !== null
                              ? `, ${att.checkInDistanceMeters}m`
                              : ''}
                            )
                          </span>
                        )}
                        {att.checkOutAt && (
                          <span>
                            · Ra: <strong>{formatClock(att.checkOutAt)}</strong> (
                            {attendanceCheckOutStatusLabel(att.checkOutStatus)}) · Tổng:{' '}
                            <strong>{formatWorkedDuration(att.checkInAt, att.checkOutAt)}</strong>
                          </span>
                        )}
                        {att.sourceType === 'supplemental_request' && (
                          <span className="text-orange-700 dark:text-orange-300 font-sans font-medium">
                            · Đã bổ sung công
                          </span>
                        )}
                        {(att.checkInGpsWarning || att.checkOutGpsWarning) && (
                          <span className="text-amber-700 dark:text-amber-300 font-sans font-medium">
                            · Cảnh báo ngoài bán kính GPS
                          </span>
                        )}
                      </div>
                    )}

                    {extraMins && extraMins.totalExtraMinutes > 0 && (
                      <div className="text-[11px] font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                        Giờ dư ngoài ca: Vào sớm {extraMins.earlyMinutes}p · Ra trễ {extraMins.lateMinutes}p (Tổng dư {extraMins.totalExtraMinutes}p)
                        {existingOt && (
                          <span className="ml-2 font-semibold text-zinc-700 dark:text-zinc-200">
                            · OT: {overtimeStatusLabel(existingOt.status)}
                            {existingOt.status === 'approved' && existingOt.approvedMinutes && existingOt.multiplier
                              ? ` (${existingOt.approvedMinutes}p × ${existingOt.multiplier}x)`
                              : ''}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {shiftLocked && !isCompleted ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Đã chốt kỳ lương</span>
                      </span>
                    ) : (
                      <>
                        {canCheckIn && (
                          <button
                            type="button"
                            onClick={() => openCheckInModal(shift)}
                            className="min-h-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
                          >
                            <LogIn className="w-4 h-4" />
                            <span>Check-in vào ca</span>
                          </button>
                        )}
                        {canCheckOut && att && (
                          <button
                            type="button"
                            onClick={() => openCheckOutModal(shift, att)}
                            className="min-h-[44px] px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
                          >
                            <LogOut className="w-4 h-4" />
                            <span>Check-out kết thúc ca</span>
                          </button>
                        )}
                        {canRequestAdjustmentForShift && (
                          <button
                            type="button"
                            onClick={() => openSupplementalModal(shift)}
                            className="min-h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
                          >
                            <ClipboardPlus className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                            <span>Bổ sung công</span>
                          </button>
                        )}
                        {onCreateShiftSwap &&
                          isKioskShiftEligibleForSwap({
                            shift,
                            attendances,
                            activeSwaps: kioskShiftSwaps,
                          }).eligible && (
                            <button
                              type="button"
                              onClick={() => openSwapModal(shift)}
                              className="min-h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:border-orange-500 text-zinc-700 dark:text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                              <span>Đổi / Thay ca</span>
                            </button>
                          )}
                      </>
                    )}
                    {isCompleted &&
                      att &&
                      extraMins &&
                      extraMins.totalExtraMinutes > 0 &&
                      !shiftLocked &&
                      onSubmitOvertimeRequest &&
                      (!existingOt || existingOt.status === 'rejected') && (
                        <button
                          type="button"
                          onClick={() =>
                            setOvertimeProposalTarget({
                              shift,
                              attendance: att,
                              locationName: kiosk?.name || 'Điểm làm việc',
                              extra: extraMins,
                            })
                          }
                          className="min-h-[40px] px-3.5 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 hover:border-amber-500 text-amber-800 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>Đề xuất tăng ca ({extraMins.totalExtraMinutes}p)</span>
                        </button>
                      )}
                    {isCompleted && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Đã hoàn tất ca</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        </section>
      )}

      {/* Supplemental Attendance Requests: Manager Approval Queue + Personal/Scoped History */}
      <section
        id="adjustment-requests-section"
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden scroll-mt-16"
      >
        <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <ClipboardPlus className="w-4 h-4 text-orange-600 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Đề xuất bổ sung chấm công ({visibleAdjustmentHistory.length})
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Áp dụng cho cả ca đã xếp thiếu công và ca làm phát sinh tại quầy/quán thông qua duyệt bởi cấp quản lý
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ClearableInput
              type="text"
              value={adjSearch}
              onChange={(e) => setAdjSearch(e.target.value)}
              onClear={() => setAdjSearch('')}
              clearButtonLabel="Xóa từ khóa tìm đề xuất"
              placeholder="Tìm tên, mã NV, ca, lý do..."
              className="h-9 w-48 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100"
            />
            <select
              value={adjStatusFilter}
              onChange={(e) =>
                setAdjStatusFilter(e.target.value as 'all' | AttendanceAdjustmentStatus)
              }
              aria-label="Lọc trạng thái đề xuất bổ sung công"
              className="h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="pending">Chờ duyệt</option>
              <option value="approved">Đã duyệt</option>
              <option value="rejected">Từ chối</option>
              <option value="cancelled">Đã hủy</option>
            </select>
          </div>
        </div>

        {/* Scoped Manager Pending Approval Queue */}
        {canApproveAdjustments && pendingApprovalsForMe.length > 0 && (
          <div
            id="manager-adjustment-queue"
            className="border-b border-zinc-200 dark:border-zinc-800 bg-orange-50/50 dark:bg-orange-950/15 scroll-mt-16"
          >
            <div className="px-4 py-2.5 border-b border-orange-200/70 dark:border-orange-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold uppercase tracking-wide text-orange-800 dark:text-orange-300">
                  Hàng đợi cần bạn duyệt ({filteredPendingApprovalsForMe.length}
                  {adjQueueStoreFilter !== 'all' ? `/${pendingApprovalsForMe.length}` : ''})
                </span>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Không thể tự duyệt đề xuất của chính mình
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {scopedQueueStores.length > 0 && (
                  <select
                    value={adjQueueStoreFilter}
                    onChange={(e) => setAdjQueueStoreFilter(e.target.value)}
                    aria-label="Lọc hàng đợi bổ sung công theo cửa hàng"
                    className="min-h-[38px] px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100"
                  >
                    <option value="all">Tất cả cửa hàng</option>
                    {scopedQueueStores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code ? `${s.code} · ` : ''}
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}
                {selectableAdjIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedAdjIds((prev) =>
                        prev.length === selectableAdjIds.length ? [] : selectableAdjIds
                      )
                    }
                    className="min-h-[38px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    {selectedAdjIds.length === selectableAdjIds.length
                      ? 'Bỏ chọn tất cả'
                      : `Chọn tất cả hợp lệ (${selectableAdjIds.length})`}
                  </button>
                )}
              </div>
            </div>

            {selectedAdjIds.length > 0 && (
              <div className="px-4 py-2.5 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold font-mono tabular-nums">
                  Đã chọn {selectedAdjIds.length} đề xuất bổ sung công
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={batchAdjBusy !== null}
                    onClick={() => void runBatchAdjustmentDecision('approved')}
                    className="min-h-[38px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {batchAdjBusy === 'approved' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    <span>Duyệt hàng loạt ({selectedAdjIds.length})</span>
                  </button>
                  <button
                    type="button"
                    disabled={batchAdjBusy !== null}
                    onClick={() => {
                      setBatchAdjRejectNote('');
                      setBatchAdjRejectError(null);
                      setBatchAdjRejectOpen(true);
                    }}
                    className="min-h-[38px] px-3.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Từ chối hàng loạt</span>
                  </button>
                  <button
                    type="button"
                    disabled={batchAdjBusy !== null}
                    onClick={() => setSelectedAdjIds([])}
                    className="min-h-[38px] px-2.5 rounded-lg border border-white/25 dark:border-zinc-400 text-xs font-medium hover:bg-white/10 dark:hover:bg-zinc-200 cursor-pointer"
                  >
                    Bỏ chọn
                  </button>
                </div>
              </div>
            )}

            {batchAdjBanner && (
              <div
                className={`px-4 py-2.5 text-xs flex items-center justify-between gap-2 border-b ${
                  batchAdjBanner.tone === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-200'
                    : batchAdjBanner.tone === 'warning'
                    ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50 text-amber-800 dark:text-amber-200'
                    : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/50 text-red-800 dark:text-red-200'
                }`}
              >
                <div>
                  <strong className="font-semibold">{batchAdjBanner.title}</strong> ·{' '}
                  <span>{batchAdjBanner.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setBatchAdjBanner(null)}
                  aria-label="Đóng thông báo duyệt hàng loạt"
                  className="p-1 rounded hover:bg-black/5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="divide-y divide-orange-200/60 dark:divide-orange-900/30">
              {filteredPendingApprovalsForMe.length === 0 ? (
                <div className="p-5 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  Không có đề xuất bổ sung công nào đang chờ duyệt tại cửa hàng đã chọn.
                </div>
              ) : (
                filteredPendingApprovalsForMe.map((req) => {
                const kiosk = req.kioskId ? kioskMap.get(req.kioskId) : undefined;
                const store = req.storeId ? storeMap.get(req.storeId) : undefined;
                const opening = req.openingId ? openingMap.get(req.openingId) : undefined;
                const unitLabel =
                  req.requestType === 'opening_assignment' || opening
                    ? `Khai trương · ${opening?.locationName || opening?.customerName || 'Điểm khai trương'}`
                    : kiosk
                    ? `${kiosk.code} · ${kiosk.name}`
                    : store
                    ? `${store.code ? `${store.code} · ` : ''}${store.name}`
                    : 'Đơn vị';
                const busy = adjActionBusyId === req.id || batchAdjBusy !== null;
                const locked = isWorkDateLocked(req.workDate, req.kioskId, req.storeId).locked;
                const isChecked = selectedAdjIds.includes(req.id);

                return (
                  <div
                    key={`pending_${req.id}`}
                    className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <label
                        className={`min-w-[44px] min-h-[44px] -ml-2 -mt-1 flex items-center justify-center rounded-xl shrink-0 ${
                          !locked ? 'cursor-pointer hover:bg-orange-100/70 dark:hover:bg-orange-900/20' : 'opacity-45 cursor-not-allowed'
                        }`}
                        title={locked ? 'Kỳ lương đã chốt' : 'Chọn để duyệt hàng loạt'}
                      >
                        <input
                          type="checkbox"
                          disabled={locked || batchAdjBusy !== null}
                          checked={isChecked}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setSelectedAdjIds((prev) =>
                              checked ? [...prev, req.id] : prev.filter((id) => id !== req.id)
                            );
                          }}
                          aria-label={`Chọn đề xuất bổ sung công của ${req.userName}`}
                          className="w-4 h-4 accent-orange-600 rounded"
                        />
                      </label>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        {req.userCode && (
                          <>
                            <span className="font-mono font-semibold tabular-nums text-orange-700 dark:text-orange-400">
                              {req.userCode}
                            </span>
                            <span aria-hidden="true" className="text-zinc-400">·</span>
                          </>
                        )}
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {req.userName}
                        </span>
                        <span aria-hidden="true" className="text-zinc-400">·</span>
                        <span className="text-zinc-600 dark:text-zinc-300">
                          {attendanceAdjustmentTypeLabel(req.requestType)}
                        </span>
                        <span aria-hidden="true" className="text-zinc-400">·</span>
                        <span className="text-zinc-600 dark:text-zinc-300 font-medium">
                          {unitLabel}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                        <span>{formatFullDisplayDate(req.workDate)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans font-semibold text-zinc-900 dark:text-zinc-100">
                          {req.shiftName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {req.adjustmentTarget === 'check_in'
                            ? `Vào ${req.proposedCheckInTime}`
                            : req.adjustmentTarget === 'check_out'
                            ? `Ra ${req.proposedCheckOutTime}`
                            : `${req.proposedCheckInTime} – ${req.proposedCheckOutTime} (${formatDurationFromHHmm(
                                req.proposedCheckInTime,
                                req.proposedCheckOutTime
                              )})`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans text-zinc-500 dark:text-zinc-400">
                          {attendanceAdjustmentTargetLabel(req.adjustmentTarget)}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-600 dark:text-zinc-300">
                        Lý do: {req.reason}
                      </p>
                    </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {locked ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                          <Lock className="w-3.5 h-3.5" />
                          <span>Đã chốt kỳ lương</span>
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleApproveAdjustment(req)}
                            className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                          >
                            {busy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                            <span>Duyệt & Ghi công</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setRejectModalReq(req);
                              setRejectNoteInput('');
                              setRejectError(null);
                            }}
                            className="min-h-[44px] px-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-zinc-900 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Từ chối</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              }))}
            </div>
          </div>
        )}

        {visibleAdjustmentHistory.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
            {adjustmentRequests.length === 0
              ? 'Chưa có đề xuất bổ sung chấm công nào.'
              : 'Không có đề xuất bổ sung chấm công nào khớp bộ lọc hiện tại.'}
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {visibleAdjustmentHistory.map((req) => {
              const kiosk = req.kioskId ? kioskMap.get(req.kioskId) : undefined;
              const store = req.storeId ? storeMap.get(req.storeId) : undefined;
              const opening = req.openingId ? openingMap.get(req.openingId) : undefined;
              const unitLabel =
                req.requestType === 'opening_assignment' || opening
                  ? `Khai trương · ${opening?.locationName || opening?.customerName || 'Điểm khai trương'}`
                  : kiosk
                  ? `${kiosk.code} · ${kiosk.name}`
                  : store
                  ? `${store.code ? `${store.code} · ` : ''}${store.name}`
                  : 'Đơn vị';
              const isMine = req.userId === currentUser.id;
              const canReviewThis = req.status === 'pending' && canReviewRequest(req);
              const busy = adjActionBusyId === req.id;

              const statusColorClass =
                req.status === 'approved'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : req.status === 'rejected'
                  ? 'text-red-600 dark:text-red-400'
                  : req.status === 'cancelled'
                  ? 'text-zinc-500 dark:text-zinc-400'
                  : 'text-amber-700 dark:text-amber-400';

              return (
                <div
                  key={req.id}
                  className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className={`font-semibold ${statusColorClass}`}>
                        {attendanceAdjustmentStatusLabel(req.status)}
                      </span>
                      <span aria-hidden="true" className="text-zinc-400">·</span>
                      {req.userCode && (
                        <>
                          <span className="font-mono font-semibold tabular-nums text-zinc-700 dark:text-zinc-300">
                            {req.userCode}
                          </span>
                          <span aria-hidden="true" className="text-zinc-400">·</span>
                        </>
                      )}
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {req.userName}
                      </span>
                      <span aria-hidden="true" className="text-zinc-400">·</span>
                      <span className="text-zinc-600 dark:text-zinc-300">
                        {attendanceAdjustmentTypeLabel(req.requestType)}
                      </span>
                      <span aria-hidden="true" className="text-zinc-400">·</span>
                      <span className="text-zinc-600 dark:text-zinc-300">{unitLabel}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                      <span>{formatFullDisplayDate(req.workDate)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans font-medium text-zinc-900 dark:text-zinc-100">
                        {req.shiftName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {req.adjustmentTarget === 'check_in'
                          ? `Vào ${req.proposedCheckInTime}`
                          : req.adjustmentTarget === 'check_out'
                          ? `Ra ${req.proposedCheckOutTime}`
                          : `${req.proposedCheckInTime} – ${req.proposedCheckOutTime} (${formatDurationFromHHmm(
                              req.proposedCheckInTime,
                              req.proposedCheckOutTime
                            )})`}
                      </span>
                    </div>

                    <div className="text-xs text-zinc-600 dark:text-zinc-300">
                      Lý do: {req.reason}
                    </div>

                    {(req.reviewedByName || req.reviewNote) && (
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {req.reviewedByName ? `Người xử lý: ${req.reviewedByName}` : ''}
                        {req.reviewedByName && req.reviewNote ? ' · ' : ''}
                        {req.reviewNote ? `Ghi chú: ${req.reviewNote}` : ''}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {(canReviewThis || (isMine && req.status === 'pending')) &&
                    isWorkDateLocked(req.workDate, req.kioskId, req.storeId).locked ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Đã chốt kỳ</span>
                      </span>
                    ) : (
                      <>
                        {canReviewThis && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleApproveAdjustment(req)}
                              className="min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer touch-manipulation"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Duyệt</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setRejectModalReq(req);
                                setRejectNoteInput('');
                                setRejectError(null);
                              }}
                              className="min-h-[40px] px-3 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold cursor-pointer touch-manipulation"
                            >
                              Từ chối
                            </button>
                          </>
                        )}
                        {isMine && req.status === 'pending' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleCancelAdjustment(req)}
                            className="min-h-[40px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium cursor-pointer touch-manipulation"
                          >
                            Hủy đề xuất
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Scoped Manager Attendance Log & CRUD */}
      {canManageAttendance && (
        <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Bảng theo dõi & quản lý chấm công theo quầy ({filteredManagerAttendances.length})
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {!hasGlobalTakeawayAccessRole(sessionRole)
                  ? `Quản lý phạm vi ${scopedKiosks.length} quầy được phân công · Cho phép thêm, sửa, xóa chấm công nhân viên`
                  : 'Toàn chuỗi Takeaway · Cho phép thêm, sửa, xóa chấm công nhân viên'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ClearableInput
                type="text"
                value={logSearchQuery}
                onChange={(e) => setLogSearchQuery(e.target.value)}
                onClear={() => setLogSearchQuery('')}
                clearButtonLabel="Xóa từ khóa tìm chấm công"
                placeholder="Tìm tên, mã NV, ca..."
                className="h-9 w-40 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100"
              />

              <select
                value={logKioskFilter}
                onChange={(e) => setLogKioskFilter(e.target.value)}
                aria-label="Lọc theo quầy"
                className="h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100"
              >
                <option value="all">Tất cả quầy ({scopedKiosks.length})</option>
                {scopedKiosks.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.code} — {k.name}
                  </option>
                ))}
              </select>

              <DateInputDMY
                value={logDateFilter}
                onChange={(ymd) => setLogDateFilter(ymd)}
                ariaLabel="Lọc theo ngày"
                className="w-[155px] h-9 px-2.5 text-xs font-mono bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100"
              />
              {logDateFilter && (
                <button
                  type="button"
                  onClick={() => setLogDateFilter('')}
                  className="h-9 px-2.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 cursor-pointer"
                >
                  Tất cả ngày
                </button>
              )}

              <button
                type="button"
                onClick={() => setLogWarningOnly((v) => !v)}
                className={`h-9 px-2.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                  logWarningOnly
                    ? 'bg-amber-600 border-amber-600 text-white'
                    : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                Cảnh báo GPS
              </button>

              <button
                type="button"
                onClick={() => setLogLateEarlyOnly((v) => !v)}
                className={`h-9 px-2.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                  logLateEarlyOnly
                    ? 'bg-orange-600 border-orange-600 text-white'
                    : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                Trễ / Ra sớm
              </button>

              <button
                type="button"
                onClick={() => void handleExportAttendancePdf()}
                disabled={exportingAttendancePdf}
                aria-label="Xuất báo cáo chấm công PDF"
                title="Xuất bảng chấm công hiện tại ra file PDF"
                className="h-9 px-3 rounded-lg bg-white dark:bg-zinc-950 hover:bg-zinc-50 dark:hover:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors"
              >
                {exportingAttendancePdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" />
                )}
                <span>Xuất PDF</span>
              </button>

              <button
                type="button"
                onClick={() => openManualAddModal()}
                className="h-9 px-3 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm công</span>
              </button>
            </div>
          </div>

          {attendancePdfError && (
            <div className="px-4 py-2 bg-red-50 dark:bg-red-950/30 border-b border-red-200 dark:border-red-900/50 flex items-center justify-between gap-2 text-xs text-red-700 dark:text-red-300">
              <span>{attendancePdfError}</span>
              <button
                type="button"
                onClick={() => setAttendancePdfError(null)}
                aria-label="Đóng thông báo lỗi xuất PDF"
                className="p-0.5 rounded hover:bg-red-100 dark:hover:bg-red-900/40 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {filteredManagerAttendances.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Không có bản ghi chấm công nào khớp bộ lọc hiện tại.
              </p>
              <button
                type="button"
                onClick={() => openManualAddModal()}
                className="text-xs font-semibold text-[#c2410c] dark:text-orange-400 hover:underline cursor-pointer"
              >
                + Thêm chấm công cho nhân viên
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                    <th className="py-2.5 px-3.5">Nhân sự</th>
                    <th className="py-2.5 px-3.5">Quầy & Ca</th>
                    <th className="py-2.5 px-3.5">Check-in</th>
                    <th className="py-2.5 px-3.5">Check-out</th>
                    <th className="py-2.5 px-3.5">Thời lượng & GPS</th>
                    <th className="py-2.5 px-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                  {filteredManagerAttendances.map((att) => {
                    const staff = userMap.get(att.userId);
                    const kiosk = kioskMap.get(att.kioskId);
                    return (
                      <tr
                        key={att.id}
                        className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30"
                      >
                        <td className="py-3 px-3.5 align-top">
                          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {staff?.staffCode && (
                              <span className="font-mono tabular-nums text-orange-700 dark:text-orange-400 mr-1.5">
                                {staff.staffCode}
                              </span>
                            )}
                            {staff?.internalName || att.userId}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {staff?.department || 'Nhân viên'}
                          </div>
                        </td>
                        <td className="py-3 px-3.5 align-top tabular-nums">
                          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {kiosk?.code || att.kioskId} · {att.shiftName}
                          </div>
                          <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                            {formatFullDisplayDate(att.workDate)} ({att.expectedStartTime}–{att.expectedEndTime})
                          </div>
                          {att.sourceType === 'supplemental_request' && (
                            <div className="text-[11px] font-medium text-orange-700 dark:text-orange-300 mt-0.5">
                              Bổ sung qua duyệt
                            </div>
                          )}
                          {att.sourceType === 'manual_manager' && (
                            <div className="text-[11px] font-medium text-sky-700 dark:text-sky-300 mt-0.5">
                              QL ghi/sửa{att.editedByName ? ` (${att.editedByName})` : ''}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3.5 align-top font-mono tabular-nums">
                          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {formatClock(att.checkInAt)}
                          </div>
                          <div
                            className={`text-[11px] font-sans ${
                              att.checkInStatus === 'late'
                                ? 'text-red-600 dark:text-red-400 font-medium'
                                : att.checkInStatus === 'early'
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {attendanceCheckInStatusLabel(att.checkInStatus)}
                            {att.noticeAcknowledged ? ' · Đã đọc lưu ý' : ''}
                          </div>
                          {att.checkInNote && (
                            <div className="text-[11px] font-sans text-zinc-500 dark:text-zinc-400 mt-0.5">
                              {att.checkInNote}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3.5 align-top font-mono tabular-nums">
                          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {formatClock(att.checkOutAt)}
                          </div>
                          <div
                            className={`text-[11px] font-sans ${
                              att.checkOutStatus === 'early_checkout'
                                ? 'text-amber-700 dark:text-amber-300 font-medium'
                                : att.checkOutStatus === 'completed'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            {attendanceCheckOutStatusLabel(att.checkOutStatus)}
                          </div>
                          {att.checkOutNote && (
                            <div className="text-[11px] font-sans text-zinc-500 dark:text-zinc-400 mt-0.5">
                              {att.checkOutNote}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3.5 align-top font-mono tabular-nums">
                          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {formatWorkedDuration(att.checkInAt, att.checkOutAt)}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            Vào: {att.checkInDistanceMeters !== null ? `${att.checkInDistanceMeters}m` : 'N/A'}
                            {att.checkOutAt
                              ? ` · Ra: ${att.checkOutDistanceMeters !== null ? `${att.checkOutDistanceMeters}m` : 'N/A'}`
                              : ''}
                          </div>
                          {(att.checkInGpsWarning || att.checkOutGpsWarning) && (
                            <div className="text-[11px] font-sans font-semibold text-amber-700 dark:text-amber-300">
                              Ngoài bán kính / Thiếu GPS
                            </div>
                          )}
                          {(att.checkInVerificationMethod || att.checkOutVerificationMethod) && (
                            <div className="text-[11px] font-sans text-zinc-600 dark:text-zinc-400 mt-0.5">
                              {att.checkInVerificationMethod
                                ? `Vào: ${attendanceVerificationLabel(att.checkInVerificationMethod)}`
                                : ''}
                              {att.checkOutVerificationMethod
                                ? `${att.checkInVerificationMethod ? ' · ' : ''}Ra: ${attendanceVerificationLabel(att.checkOutVerificationMethod)}`
                                : ''}
                            </div>
                          )}
                          {(att.checkInPhotoDataUrl || att.checkOutPhotoDataUrl) && (
                            <div className="mt-1 flex flex-wrap items-center gap-2 font-sans">
                              {att.checkInPhotoDataUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPhotoPreview({
                                      title: `Ảnh Check-in · ${staff?.internalName || att.userId}`,
                                      subtitle: `${kiosk?.code || att.kioskId} · ${att.shiftName} (${formatFullDisplayDate(att.workDate)})`,
                                      photoDataUrl: att.checkInPhotoDataUrl!,
                                      timestampIso: att.checkInAt,
                                      distanceMeters: att.checkInDistanceMeters,
                                      note: att.checkInNote,
                                      methodLabel: attendanceVerificationLabel(att.checkInVerificationMethod),
                                    })
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-700 dark:text-orange-400 hover:underline cursor-pointer"
                                >
                                  <Camera className="w-3 h-3 shrink-0" />
                                  <span>Ảnh vào</span>
                                </button>
                              )}
                              {att.checkOutPhotoDataUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPhotoPreview({
                                      title: `Ảnh Check-out · ${staff?.internalName || att.userId}`,
                                      subtitle: `${kiosk?.code || att.kioskId} · ${att.shiftName} (${formatFullDisplayDate(att.workDate)})`,
                                      photoDataUrl: att.checkOutPhotoDataUrl!,
                                      timestampIso: att.checkOutAt,
                                      distanceMeters: att.checkOutDistanceMeters,
                                      note: att.checkOutNote,
                                      methodLabel: attendanceVerificationLabel(att.checkOutVerificationMethod),
                                    })
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-700 dark:text-orange-400 hover:underline cursor-pointer"
                                >
                                  <Camera className="w-3 h-3 shrink-0" />
                                  <span>Ảnh ra</span>
                                </button>
                              )}
                            </div>
                          )}
                          {(() => {
                            const subs = checklistSubmissionsByShiftId.get(att.shiftId) || [];
                            if (subs.length === 0) return null;
                            const openSub = subs.find((s) => s.phase === 'opening');
                            const closeSub = subs.find((s) => s.phase === 'closing');
                            const totalIssues = subs.reduce((sum, s) => sum + s.issueCount, 0);
                            return (
                              <button
                                type="button"
                                onClick={() => setChecklistDetailAtt(att)}
                                className="mt-1 inline-flex items-center gap-1 text-[11px] font-sans font-semibold text-orange-700 dark:text-orange-400 hover:underline cursor-pointer"
                              >
                                <ClipboardCheck className="w-3 h-3 shrink-0" />
                                <span className="font-mono tabular-nums">
                                  {openSub ? `Mở ${openSub.completedCount}/${openSub.totalItems}` : 'Mở —'}
                                  {' · '}
                                  {closeSub ? `Đóng ${closeSub.completedCount}/${closeSub.totalItems}` : 'Đóng —'}
                                  {totalIssues > 0 ? ` (${totalIssues} sự cố)` : ''}
                                </span>
                              </button>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-3.5 align-top text-right whitespace-nowrap">
                          {isWorkDateLocked(att.workDate, att.kioskId).locked ? (
                            <span
                              title="Kỳ lương tháng này đã chốt chính thức, không thể sửa hoặc xóa chấm công"
                              className="inline-flex items-center justify-end gap-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                            >
                              <Lock className="w-3 h-3" />
                              <span>Đã chốt kỳ</span>
                            </span>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openManualEditModal(att)}
                                title="Sửa giờ chấm công"
                                className="min-h-[34px] px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:border-orange-500 text-zinc-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Sửa</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openManualDeleteModal(att)}
                                title="Xóa bản ghi chấm công"
                                className="min-h-[34px] px-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-white dark:bg-zinc-950 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-700 dark:text-red-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Xóa</span>
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
        </>
      )}

      {/* Employee Monthly Punctuality Drill-Down Drawer */}
      {punctualityDetailRow && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="punctuality-detail-title"
          className="fixed inset-0 z-40 flex justify-end bg-zinc-950/60 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-xl bg-white dark:bg-zinc-900 h-[100dvh] flex flex-col border-l border-zinc-200 dark:border-zinc-800 shadow-2xl">
            <div className="bg-zinc-950 dark:bg-[#232427] text-white border-b border-zinc-800 pt-safe shrink-0 px-5 py-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-orange-400">
                  Chuyên cần tháng {monthlyMonthYM}
                </div>
                <h3 id="punctuality-detail-title" className="text-base font-bold truncate mt-0.5">
                  {punctualityDetailRow.staffCode
                    ? `${punctualityDetailRow.staffCode} · ${punctualityDetailRow.staffName}`
                    : punctualityDetailRow.staffName}
                </h3>
                <p className="text-xs text-zinc-400 truncate">
                  {punctualityDetailRow.primaryStoreName} · Đúng giờ:{' '}
                  {punctualityDetailRow.punctualityRatePct !== null
                    ? `${punctualityDetailRow.punctualityRatePct.toFixed(1)}%`
                    : '—'}{' '}
                  ({punctualityDetailRow.onTimeCount}/{punctualityDetailRow.checkedInCount} ca)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPunctualityDetailUserId(null)}
                aria-label="Đóng chi tiết chuyên cần nhân sự"
                className="min-w-[40px] min-h-[40px] rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 grid grid-cols-3 gap-2 bg-zinc-50 dark:bg-zinc-950/60 shrink-0 text-xs">
              <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-2.5">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Đi muộn</div>
                <div className="font-mono font-bold tabular-nums text-red-600 dark:text-red-400 mt-0.5">
                  {punctualityDetailRow.lateCount} lần ({punctualityDetailRow.totalLateMinutes}p)
                </div>
              </div>
              <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-2.5">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Thiếu ra / Vắng</div>
                <div className="font-mono font-bold tabular-nums text-orange-700 dark:text-orange-400 mt-0.5">
                  {punctualityDetailRow.missingCheckoutCount} / {punctualityDetailRow.missedShiftCount}
                </div>
              </div>
              <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-2.5">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Tổng giờ làm</div>
                <div className="font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100 mt-0.5">
                  {formatDurationMinutes(punctualityDetailRow.workedMinutes)}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800">
              {punctualityDetailRow.violations.length === 0 ? (
                <div className="p-8 text-center space-y-1.5">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Chuyên cần đạt chuẩn trong tháng {monthlyMonthYM}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Chưa ghi nhận ca đi muộn, về sớm, thiếu check-out hay cảnh báo GPS.
                  </p>
                </div>
              ) : (
                punctualityDetailRow.violations.map((v) => {
                  const badge = violationKindLabel(v.kind);
                  return (
                    <div
                      key={v.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className={`font-semibold ${badge.toneClass}`}>{badge.label}</span>
                          <span aria-hidden="true" className="text-zinc-400">·</span>
                          <span className="font-mono tabular-nums font-medium text-zinc-900 dark:text-zinc-100">
                            {formatFullDisplayDate(v.workDate)}
                          </span>
                          <span aria-hidden="true" className="text-zinc-400">·</span>
                          <span className="text-zinc-600 dark:text-zinc-300 truncate">
                            {v.kioskLabel}
                          </span>
                        </div>

                        <div className="text-xs font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                          {v.shiftName} ({v.expectedStartTime}–{v.expectedEndTime})
                          {v.checkInAt ? ` · Vào ${formatClock(v.checkInAt)}` : ''}
                          {v.checkOutAt ? ` · Ra ${formatClock(v.checkOutAt)}` : ''}
                        </div>

                        <div className="text-xs text-zinc-600 dark:text-zinc-400">{v.detail}</div>
                      </div>

                      <div className="shrink-0">
                        {isWorkDateLocked(
                          v.workDate,
                          v.attendanceRef?.kioskId || v.shiftRef?.kioskId
                        ).locked ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            <Lock className="w-3.5 h-3.5" />
                            <span>Đã chốt kỳ</span>
                          </span>
                        ) : v.attendanceRef ? (
                          <button
                            type="button"
                            onClick={() => openManualEditModal(v.attendanceRef!)}
                            className="h-9 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:border-orange-500 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Pencil className="w-3.5 h-3.5 text-orange-600" />
                            <span>Sửa giờ công</span>
                          </button>
                        ) : v.shiftRef ? (
                          <button
                            type="button"
                            onClick={() => openManualAddModal(v.shiftRef!)}
                            className="h-9 px-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Chấm công bù</span>
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Check-in Notice Pop-up + GPS Check-in / Check-out Modal (Staff only) */}
      {isStaffSelfAttendance && modal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="attendance-modal-title"
          className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
        >
          <div className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
            <div className="px-5 py-4 bg-zinc-950 dark:bg-[#232427] text-white border-b border-zinc-800 flex items-center justify-between">
              <div className="min-w-0">
                <h3 id="attendance-modal-title" className="text-base font-semibold truncate">
                  {modal.kind === 'checkin' ? 'Check-in vào ca làm việc' : 'Check-out kết thúc ca'}
                </h3>
                <p className="text-xs text-zinc-400 truncate font-mono tabular-nums">
                  {modal.kiosk?.code || modal.shift.kioskId} — {modal.shift.shiftName} ({modal.shift.startTime}–{modal.shift.endTime})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Đóng pop-up chấm công"
                className="min-w-[44px] min-h-[44px] w-10 h-10 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center cursor-pointer touch-manipulation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {modalLockStatus.locked && (
                <div className="p-3 bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/50 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Kỳ lương tháng {modalLockStatus.targetMonth} của điểm bán này đã chốt chính thức nên tạm khóa ghi nhận chấm công.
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
                        Lưu ý quan trọng tại điểm bán
                      </div>
                      <p className="text-sm text-zinc-900 dark:text-zinc-100 whitespace-pre-line leading-relaxed">
                        {modal.kiosk?.checkInNotice?.trim() ||
                          'Không có lưu ý riêng. Vui lòng kiểm tra đồng phục, vệ sinh quầy, trang thiết bị và mở bán đúng giờ quy định.'}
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

              {modal.kind === 'checkout' && (
                <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
                  <span>
                    Đã vào ca lúc: <strong>{formatClock(modal.attendance.checkInAt)}</strong>
                  </span>
                  <span>
                    Giờ kết thúc dự kiến: <strong>{modal.shift.endTime}</strong>
                  </span>
                </div>
              )}

              <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    <LocateFixed className="w-4 h-4 text-orange-600" />
                    <span>Kiểm tra vị trí GPS điểm bán</span>
                  </div>
                  <button
                    type="button"
                    onClick={captureDeviceGps}
                    disabled={gpsLoading}
                    className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-[11px] font-medium text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 touch-manipulation"
                  >
                    {gpsLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>Định vị lại GPS</span>
                  </button>
                </div>

                {gpsLoading ? (
                  <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                    <Loader2 className="w-4 h-4 animate-spin text-orange-600" />
                    <span>Đang lấy tọa độ GPS từ thiết bị...</span>
                  </div>
                ) : gpsEvaluation ? (
                  gpsEvaluation.gpsWarning ? (
                    <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/40 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold">Cảnh báo khoảng cách GPS</div>
                        <p className="mt-0.5">
                          {gpsGeoError || gpsEvaluation.warningMessage} Bạn vẫn có thể xác nhận chấm công kèm ghi chú giải trình để quản lý kiểm tra.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-2 font-medium tabular-nums">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {gpsEvaluation.status === 'within_radius'
                          ? `Hợp lệ: Cách quầy ${gpsEvaluation.distanceMeters}m (Cho phép tối đa ${gpsEvaluation.radiusMeters}m)`
                          : 'Quầy chưa ghim tọa độ cố định — đã sẵn sàng ghi nhận chấm công'}
                      </span>
                    </div>
                  )
                ) : null}
              </div>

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

              <KioskChecklistPrompt
                kioskId={modal.shift.kioskId}
                phase={modal.kind === 'checkin' ? 'opening' : 'closing'}
                templates={kioskChecklistTemplates}
                entries={checklistEntries}
                onChange={setChecklistEntries}
                disabled={submitting}
              />

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  {gpsEvaluation?.gpsWarning || manualQrFallback
                    ? `Lý do giải trình khi ${modal.kind === 'checkin' ? 'Check-in' : 'Check-out'} (Bắt buộc tối thiểu 5 ký tự)`
                    : `Ghi chú khi ${modal.kind === 'checkin' ? 'Check-in' : 'Check-out'} (tuỳ chọn)`}
                </label>
                <ClearableInput
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  onClear={() => setNoteInput('')}
                  clearButtonLabel="Xóa ghi chú chấm công"
                  placeholder="VD: Đang lấy đá tại kho bên cạnh / GPS bị lệch trong hẻm..."
                  className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer touch-manipulation"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={
                  submitting ||
                  gpsLoading ||
                  modalLockStatus.locked ||
                  (modal.kind === 'checkin' && !noticeAck) ||
                  Boolean(modalChecklistEvaluation && !modalChecklistEvaluation.valid) ||
                  Boolean(modalVerificationEvaluation && !modalVerificationEvaluation.valid)
                }
                onClick={() => void handleConfirmAttendance()}
                className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {submitting
                    ? 'Đang ghi nhận...'
                    : modal.kind === 'checkin'
                    ? 'Xác nhận Check-in'
                    : 'Xác nhận Check-out'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Selfie Verification Photo Preview Modal */}
      {photoPreview && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPhotoPreview(null)}
          className="fixed inset-0 z-50 bg-zinc-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                  {photoPreview.title}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {photoPreview.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPhotoPreview(null)}
                aria-label="Đóng ảnh xác thực"
                className="min-w-[40px] min-h-[40px] rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <img
                src={photoPreview.photoDataUrl}
                alt={photoPreview.title}
                className="w-full max-h-[60vh] object-contain rounded-xl bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
              />
              <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                <div>
                  <span className="text-zinc-400 font-sans block text-[11px]">Thời điểm</span>
                  {photoPreview.timestampIso ? formatDateTime24h(photoPreview.timestampIso) : '—'}
                </div>
                <div>
                  <span className="text-zinc-400 font-sans block text-[11px]">Khoảng cách GPS</span>
                  {photoPreview.distanceMeters !== null ? `${photoPreview.distanceMeters}m` : 'Không có GPS'}
                </div>
              </div>
              <div className="text-xs text-zinc-700 dark:text-zinc-300 space-y-1">
                <div>
                  <span className="text-zinc-400 text-[11px] block">Phương thức xác thực</span>
                  <strong>{photoPreview.methodLabel}</strong>
                </div>
                {photoPreview.note && (
                  <div>
                    <span className="text-zinc-400 text-[11px] block">Ghi chú nhân viên</span>
                    <span>{photoPreview.note}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Supplemental Attendance Request Modal (Staff only) */}
      {isStaffSelfAttendance && adjModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="adj-modal-title"
          className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleSubmitAdjustment(e)}
            className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
          >
            <div className="px-5 py-4 bg-zinc-950 dark:bg-[#232427] text-white border-b border-zinc-800 flex items-center justify-between">
              <div className="min-w-0">
                <h3 id="adj-modal-title" className="text-base font-semibold truncate">
                  Đề xuất bổ sung chấm công
                </h3>
                <p className="text-xs text-zinc-400 truncate">
                  Gửi quản lý duyệt khi quên chấm công hoặc có ca làm phát sinh
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjModalOpen(false)}
                aria-label="Đóng biểu mẫu bổ sung công"
                className="min-w-[44px] min-h-[44px] w-10 h-10 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center cursor-pointer touch-manipulation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {adjLockStatus.locked && (
                <div className="p-3 bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/50 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Kỳ lương tháng {adjLockStatus.targetMonth} của đơn vị này đã chốt chính thức nên không thể gửi thêm đề xuất bổ sung công.
                  </span>
                </div>
              )}
              {adjError && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl text-xs text-red-700 dark:text-red-300">
                  {adjError}
                </div>
              )}

              {/* Mode Selector */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setAdjType('scheduled_shift');
                    setAdjError(null);
                    if (!adjShiftId && myRecentScheduledShifts.length > 0) {
                      applyScheduledShiftSelection(myRecentScheduledShifts[0].id);
                    }
                  }}
                  className={`min-h-[38px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    adjType === 'scheduled_shift'
                      ? 'bg-orange-600 text-white'
                      : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  Ca đã xếp lịch
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdjType('opening_assignment');
                    setAdjError(null);
                    if (!adjAssignmentId && myRecentOpeningAssignments.length > 0) {
                      applyOpeningAssignmentSelection(myRecentOpeningAssignments[0].id);
                    } else if (adjAssignmentId) {
                      applyOpeningAssignmentSelection(adjAssignmentId);
                    }
                  }}
                  className={`min-h-[38px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    adjType === 'opening_assignment'
                      ? 'bg-orange-600 text-white'
                      : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  Lịch khai trương
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdjType('unscheduled_shift');
                    setAdjTarget('both');
                    setAdjError(null);
                  }}
                  className={`min-h-[38px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    adjType === 'unscheduled_shift'
                      ? 'bg-orange-600 text-white'
                      : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  Ca làm phát sinh
                </button>
              </div>

              {adjType === 'scheduled_shift' ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Chọn ca đã xếp trong 30 ngày gần nhất *
                    </label>
                    {myRecentScheduledShifts.length === 0 ? (
                      <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400">
                        Bạn chưa có ca nào được xếp trong 30 ngày qua. Vui lòng chọn tab{' '}
                        <button
                          type="button"
                          onClick={() => setAdjType('unscheduled_shift')}
                          className="font-semibold text-orange-600 dark:text-orange-400 underline cursor-pointer"
                        >
                          Ca làm phát sinh
                        </button>
                        .
                      </div>
                    ) : (
                      <select
                        value={adjShiftId}
                        onChange={(e) => applyScheduledShiftSelection(e.target.value)}
                        className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      >
                        {myRecentScheduledShifts.map((s) => {
                          const kiosk = kioskMap.get(s.kioskId);
                          const att = attendanceByShiftId.get(s.id);
                          const statusTxt = att?.checkOutAt
                            ? 'Đã đủ công'
                            : att?.checkInAt
                            ? `Đã vào ${formatClock(att.checkInAt)}, thiếu ra`
                            : 'Chưa chấm công';
                          return (
                            <option key={s.id} value={s.id}>
                              {s.workDate} · {kiosk?.code || s.kioskId} · {s.shiftName} ({s.startTime}–{s.endTime}) [{statusTxt}]
                            </option>
                          );
                        })}
                      </select>
                    )}
                  </div>

                  {selectedScheduledShift && (
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Loại bổ sung
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'check_in', label: 'Thiếu giờ vào' },
                            { id: 'check_out', label: 'Thiếu giờ ra' },
                            { id: 'both', label: 'Cả vào & ra' },
                          ] as const
                        ).map((opt) => {
                          const disabled = opt.id === 'check_out' && !canSelectCheckOutOnly;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={disabled}
                              onClick={() => setAdjTarget(opt.id)}
                              className={`min-h-[38px] px-2 rounded-lg border text-xs font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                adjTarget === opt.id
                                  ? 'border-orange-600 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 font-semibold'
                                  : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                      {!canSelectCheckOutOnly && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                          Ca chưa có dữ liệu vào ca nên cần bổ sung giờ vào hoặc cả vào & ra.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ) : adjType === 'opening_assignment' ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Chọn buổi khai trương đã phân công trong 30 ngày gần nhất *
                    </label>
                    {myRecentOpeningAssignments.length === 0 ? (
                      <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400">
                        Bạn chưa có lịch khai trương được phân công trong 30 ngày qua. Vui lòng chọn tab{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setAdjType('unscheduled_shift');
                            setAdjTarget('both');
                          }}
                          className="font-semibold text-orange-600 dark:text-orange-400 underline cursor-pointer"
                        >
                          Ca làm phát sinh
                        </button>
                        .
                      </div>
                    ) : (
                      <select
                        value={adjAssignmentId}
                        onChange={(e) => applyOpeningAssignmentSelection(e.target.value)}
                        className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      >
                        {myRecentOpeningAssignments.map((asg) => {
                          const op = openingMap.get(asg.openingId);
                          const oa = openingAttByAssignmentId.get(asg.id);
                          const times = getOpeningSessionTimes(asg.session);
                          const statusTxt = oa?.checkOutAt
                            ? 'Đã đủ công'
                            : oa?.checkInAt
                            ? `Đã vào ${formatClock(oa.checkInAt)}, thiếu ra`
                            : 'Chưa chấm công';
                          return (
                            <option key={asg.id} value={asg.id}>
                              {asg.workDate} · {op?.locationName || op?.customerName || asg.openingId} ·{' '}
                              {sessionLabel(asg.session)} ({times.startTime}–{times.endTime}) [{statusTxt}]
                            </option>
                          );
                        })}
                      </select>
                    )}
                  </div>

                  {selectedOpeningAssignment && (
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Loại bổ sung
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'check_in', label: 'Thiếu giờ vào' },
                            { id: 'check_out', label: 'Thiếu giờ ra' },
                            { id: 'both', label: 'Cả vào & ra' },
                          ] as const
                        ).map((opt) => {
                          const disabled = opt.id === 'check_out' && !canSelectCheckOutOnly;
                          return (
                            <button
                              key={`op_${opt.id}`}
                              type="button"
                              disabled={disabled}
                              onClick={() => setAdjTarget(opt.id)}
                              className={`min-h-[38px] px-2 rounded-lg border text-xs font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                adjTarget === opt.id
                                  ? 'border-orange-600 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 font-semibold'
                                  : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                      {!canSelectCheckOutOnly && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                          Buổi khai trương chưa có dữ liệu Check-in nên cần bổ sung giờ vào hoặc cả vào & ra.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Cửa hàng / Quán *
                      </label>
                      <select
                        value={adjStoreId}
                        onChange={(e) => {
                          const nextStoreId = e.target.value;
                          setAdjStoreId(nextStoreId);
                          if (nextStoreId) {
                            const matching = activeKiosks.find((k) => k.storeId === nextStoreId);
                            if (matching && !activeKiosks.some((k) => k.id === adjKioskId && k.storeId === nextStoreId)) {
                              setAdjKioskId(matching.id);
                            }
                          }
                        }}
                        className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      >
                        <option value="">-- Chọn cửa hàng/quán --</option>
                        {activeStores.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code ? `${s.code} — ` : ''}{s.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Quầy Takeaway (nếu làm tại quầy)
                      </label>
                      <select
                        value={adjKioskId}
                        onChange={(e) => {
                          const nextKioskId = e.target.value;
                          setAdjKioskId(nextKioskId);
                          const matched = kiosks.find((k) => k.id === nextKioskId);
                          if (matched?.storeId) setAdjStoreId(matched.storeId);
                        }}
                        className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      >
                        <option value="">-- Chỉ theo cửa hàng --</option>
                        {filteredModalKiosks.map((k) => (
                          <option key={k.id} value={k.id}>
                            {k.code} — {k.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Ngày làm việc *
                      </label>
                      <DateInputDMY
                        required
                        value={adjWorkDate}
                        max={addDays(todayYMD, 1)}
                        onChange={(ymd) => setAdjWorkDate(ymd)}
                        ariaLabel="Ngày làm việc"
                        className="w-full h-10 px-3 text-xs font-mono bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Tên ca phát sinh *
                      </label>
                      <ClearableInput
                        type="text"
                        required
                        value={adjShiftName}
                        onChange={(e) => setAdjShiftName(e.target.value)}
                        onClear={() => setAdjShiftName('')}
                        clearButtonLabel="Xóa tên ca"
                        placeholder="VD: Ca tăng cường tối"
                        className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Proposed Check-in / Check-out Times */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(adjType === 'unscheduled_shift' ||
                  adjTarget === 'check_in' ||
                  adjTarget === 'both') && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Giờ vào thực tế (24h HH:mm) *
                    </label>
                    <TimeInput24h
                      required
                      value={adjCheckInTime}
                      onChange={(val) => setAdjCheckInTime(val)}
                      ariaLabel="Giờ vào thực tế"
                      className="w-full h-10 px-3 text-xs font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                )}

                {(adjType === 'unscheduled_shift' ||
                  adjTarget === 'check_out' ||
                  adjTarget === 'both') && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Giờ ra thực tế (24h HH:mm) *
                    </label>
                    <TimeInput24h
                      required
                      value={adjCheckOutTime}
                      onChange={(val) => setAdjCheckOutTime(val)}
                      ariaLabel="Giờ ra thực tế"
                      className="w-full h-10 px-3 text-xs font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                )}
              </div>

              {(adjType === 'unscheduled_shift' || adjTarget === 'both') && (
                <div className="text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between">
                  <span className="font-sans">Thời lượng ca đề xuất:</span>
                  <strong>{formatDurationFromHHmm(adjCheckInTime, adjCheckOutTime)}</strong>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Lý do / Giải trình *
                </label>
                <textarea
                  rows={3}
                  required
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="VD: Quên bấm Check-in khi mở quầy lúc cao điểm khách sáng / Tăng ca hỗ trợ quán..."
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjModalOpen(false)}
                className="min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer touch-manipulation"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={adjSubmitting || adjLockStatus.locked}
                className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
              >
                {adjSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{adjSubmitting ? 'Đang gửi...' : 'Gửi quản lý duyệt'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reject Reason Modal for Supplemental Attendance */}
      {rejectModalReq && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="adj-reject-title"
          className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleConfirmReject(e)}
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 id="adj-reject-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Từ chối đề xuất bổ sung công
              </h3>
              <button
                type="button"
                onClick={() => setRejectModalReq(null)}
                aria-label="Đóng"
                className="min-w-[40px] min-h-[40px] rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="text-xs text-zinc-600 dark:text-zinc-300">
                Nhân sự: <strong>{rejectModalReq.userName}</strong> ·{' '}
                {formatFullDisplayDate(rejectModalReq.workDate)} ({rejectModalReq.shiftName})
              </div>
              {rejectError && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-xs text-red-700 dark:text-red-300">
                  {rejectError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Lý do từ chối *
                </label>
                <textarea
                  rows={3}
                  required
                  value={rejectNoteInput}
                  onChange={(e) => setRejectNoteInput(e.target.value)}
                  placeholder="Nhập lý do để nhân sự nắm thông tin..."
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalReq(null)}
                className="min-h-[40px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={adjActionBusyId === rejectModalReq.id}
                className="min-h-[40px] px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                Xác nhận từ chối
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manager Manual Attendance CRUD Modal (Add / Edit / Delete) */}
      {canManageAttendance && manualModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="manual-att-modal-title"
          className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleSubmitManualCrud(e)}
            className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
          >
            <div className="px-5 py-4 bg-zinc-950 dark:bg-[#232427] text-white border-b border-zinc-800 flex items-center justify-between">
              <div className="min-w-0">
                <h3 id="manual-att-modal-title" className="text-base font-semibold truncate">
                  {manualModal.kind === 'add'
                    ? 'Thêm chấm công cho nhân viên'
                    : manualModal.kind === 'edit'
                    ? 'Chỉnh sửa dữ liệu chấm công'
                    : 'Xóa bản ghi chấm công'}
                </h3>
                <p className="text-xs text-zinc-400 truncate">
                  {manualModal.kind === 'add'
                    ? 'Chỉ áp dụng cho nhân sự vai trò Nhân viên trong phạm vi đơn vị'
                    : `${userMap.get(manualModal.attendance.userId)?.internalName || manualModal.attendance.userId} · ${manualModal.attendance.shiftName} (${formatFullDisplayDate(manualModal.attendance.workDate)})`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManualModal(null)}
                aria-label="Đóng"
                className="min-w-[44px] min-h-[44px] rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {manualLockStatus.locked && (
                <div className="p-3 bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/50 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Kỳ lương tháng {manualLockStatus.targetMonth} của đơn vị này đã chốt chính thức nên tạm khóa thêm/sửa/xóa chấm công.
                  </span>
                </div>
              )}
              {manualError && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl text-xs text-red-700 dark:text-red-300">
                  {manualError}
                </div>
              )}

              {manualModal.kind === 'delete' ? (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-red-50/70 dark:bg-red-950/25 border border-red-200 dark:border-red-900/50 text-xs text-red-900 dark:text-red-200 space-y-1">
                    <div className="font-semibold">
                      Xác nhận xóa lượt chấm công của{' '}
                      {userMap.get(manualModal.attendance.userId)?.internalName ||
                        manualModal.attendance.userId}
                    </div>
                    <div className="font-mono tabular-nums">
                      {manualModal.attendance.shiftName} · {formatFullDisplayDate(manualModal.attendance.workDate)} · Vào {formatClock(manualModal.attendance.checkInAt)}
                      {manualModal.attendance.checkOutAt
                        ? ` – Ra ${formatClock(manualModal.attendance.checkOutAt)}`
                        : ''}
                    </div>
                  </div>

                  {shifts.find((s) => s.id === manualModal.attendance.shiftId)?.sourceType ===
                    'manual_manager' && (
                    <label className="flex items-start gap-2.5 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={manualCancelShiftOnDelete}
                        onChange={(e) => setManualCancelShiftOnDelete(e.target.checked)}
                        className="w-4 h-4 mt-0.5 accent-orange-600 rounded cursor-pointer"
                      />
                      <span>Xóa luôn ca làm việc do quản lý đã tạo kèm lượt chấm công này</span>
                    </label>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Lý do xóa (tuỳ chọn)
                    </label>
                    <ClearableInput
                      type="text"
                      value={manualDeleteReason}
                      onChange={(e) => setManualDeleteReason(e.target.value)}
                      onClear={() => setManualDeleteReason('')}
                      clearButtonLabel="Xóa lý do"
                      placeholder="VD: Nhập nhầm ca / Chấm nhầm nhân sự..."
                      className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </div>
              ) : (
                <>
                  {manualModal.kind === 'add' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                            Nhân viên *
                          </label>
                          <select
                            required
                            value={manualUserId}
                            onChange={(e) => setManualUserId(e.target.value)}
                            className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                          >
                            {scopedStaffForManualAdd.length === 0 ? (
                              <option value="">-- Không có nhân viên trong phạm vi --</option>
                            ) : (
                              scopedStaffForManualAdd.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.staffCode ? `${u.staffCode} · ` : ''}{u.internalName}
                                </option>
                              ))
                            )}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                            Quầy Takeaway *
                          </label>
                          <select
                            required
                            value={manualKioskId}
                            onChange={(e) => setManualKioskId(e.target.value)}
                            className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                          >
                            {scopedKiosks.map((k) => (
                              <option key={k.id} value={k.id}>
                                {k.code} — {k.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                          Ngày làm việc *
                        </label>
                        <DateInputDMY
                          required
                          value={manualWorkDate}
                          onChange={(ymd) => setManualWorkDate(ymd)}
                          ariaLabel="Ngày làm việc"
                          className="w-full h-10 px-3 text-xs font-mono bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                        />
                      </div>

                      {unclockedShiftsForSelectedAdd.length > 0 && (
                        <div className="p-3 rounded-xl bg-orange-50/70 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900/40 space-y-2">
                          <label className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={manualUseExistingShift}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setManualUseExistingShift(checked);
                                if (checked && unclockedShiftsForSelectedAdd[0]) {
                                  const s = unclockedShiftsForSelectedAdd[0];
                                  setManualShiftId(s.id);
                                  setManualShiftName(s.shiftName);
                                  setManualExpectedStart(s.startTime);
                                  setManualExpectedEnd(s.endTime);
                                  setManualCheckInTime(s.startTime);
                                  setManualCheckOutTime(s.endTime);
                                }
                              }}
                              className="w-4 h-4 accent-orange-600 rounded cursor-pointer"
                            />
                            <span>Gắn vào ca đã xếp chưa chấm ({unclockedShiftsForSelectedAdd.length})</span>
                          </label>
                          {manualUseExistingShift && (
                            <select
                              value={manualShiftId}
                              onChange={(e) => {
                                const sid = e.target.value;
                                setManualShiftId(sid);
                                const s = unclockedShiftsForSelectedAdd.find((x) => x.id === sid);
                                if (s) {
                                  setManualShiftName(s.shiftName);
                                  setManualExpectedStart(s.startTime);
                                  setManualExpectedEnd(s.endTime);
                                  setManualCheckInTime(s.startTime);
                                  setManualCheckOutTime(s.endTime);
                                }
                              }}
                              className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg"
                            >
                              {unclockedShiftsForSelectedAdd.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.shiftName} ({s.startTime}–{s.endTime})
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}

                      {(!manualUseExistingShift || unclockedShiftsForSelectedAdd.length === 0) && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div className="sm:col-span-1">
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                              Tên ca *
                            </label>
                            <ClearableInput
                              type="text"
                              required
                              value={manualShiftName}
                              onChange={(e) => setManualShiftName(e.target.value)}
                              onClear={() => setManualShiftName('')}
                              clearButtonLabel="Xóa tên ca"
                              placeholder="Ca sáng / Ca 1"
                              className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                              Giờ đầu ca (24h)
                            </label>
                            <TimeInput24h
                              required
                              value={manualExpectedStart}
                              onChange={(val) => setManualExpectedStart(val)}
                              ariaLabel="Giờ đầu ca"
                              className="w-full h-10 px-2.5 text-xs font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                              Giờ cuối ca (24h)
                            </label>
                            <TimeInput24h
                              required
                              value={manualExpectedEnd}
                              onChange={(val) => setManualExpectedEnd(val)}
                              ariaLabel="Giờ cuối ca"
                              className="w-full h-10 px-2.5 text-xs font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Giờ Check-in (24h HH:mm) *
                      </label>
                      <TimeInput24h
                        required
                        value={manualCheckInTime}
                        onChange={(val) => setManualCheckInTime(val)}
                        ariaLabel="Giờ Check-in"
                        className="w-full h-10 px-3 text-xs font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Giờ Check-out (tuỳ chọn, 24h)
                      </label>
                      <TimeInput24h
                        value={manualCheckOutTime}
                        onChange={(val) => setManualCheckOutTime(val)}
                        ariaLabel="Giờ Check-out"
                        className="w-full h-10 px-3 text-xs font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Trạng thái vào ca
                      </label>
                      <select
                        value={manualCheckInStatus}
                        onChange={(e) =>
                          setManualCheckInStatus(
                            e.target.value as 'auto' | 'early' | 'on_time' | 'late'
                          )
                        }
                        className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      >
                        <option value="auto">Tự động theo giờ ca</option>
                        <option value="on_time">Đúng giờ</option>
                        <option value="early">Vào sớm</option>
                        <option value="late">Đi trễ</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Trạng thái ra ca
                      </label>
                      <select
                        disabled={!manualCheckOutTime}
                        value={manualCheckOutStatus}
                        onChange={(e) =>
                          setManualCheckOutStatus(
                            e.target.value as 'auto' | 'completed' | 'early_checkout'
                          )
                        }
                        className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 disabled:opacity-50"
                      >
                        <option value="auto">Tự động theo giờ ca</option>
                        <option value="completed">Hoàn thành ca</option>
                        <option value="early_checkout">Về sớm</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Ghi chú quản lý (tuỳ chọn)
                    </label>
                    <ClearableInput
                      type="text"
                      value={manualNote}
                      onChange={(e) => setManualNote(e.target.value)}
                      onClear={() => setManualNote('')}
                      clearButtonLabel="Xóa ghi chú"
                      placeholder="VD: Chấm bù do nhân viên đổi máy / Điều chỉnh theo giờ thực tế"
                      className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setManualModal(null)}
                className="min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={
                  manualBusy ||
                  manualLockStatus.locked ||
                  (manualModal.kind === 'add' && (!manualUserId || !manualKioskId))
                }
                className={`min-h-[44px] px-5 rounded-xl disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  manualModal.kind === 'delete'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-orange-600 hover:bg-orange-700'
                }`}
              >
                {manualBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {manualBusy
                    ? 'Đang xử lý...'
                    : manualModal.kind === 'add'
                    ? 'Lưu chấm công'
                    : manualModal.kind === 'edit'
                    ? 'Cập nhật chấm công'
                    : 'Xác nhận xóa'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Shift Swap / Handover Modal (Staff only) */}
      {isStaffSelfAttendance && swapModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="swap-create-modal-title"
          className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleSubmitSwap(e)}
            className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
          >
            <div className="px-5 py-4 bg-zinc-950 dark:bg-[#232427] text-white border-b border-zinc-800 flex items-center justify-between">
              <div className="min-w-0">
                <h3 id="swap-create-modal-title" className="text-base font-semibold truncate">
                  Đề xuất đổi ca / nhường ca
                </h3>
                <p className="text-xs text-zinc-400 truncate">
                  Đồng nghiệp xác nhận trước, sau đó Quản lý duyệt tự động cập nhật lịch
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSwapModalOpen(false)}
                aria-label="Đóng biểu mẫu đổi ca"
                className="min-w-[44px] min-h-[44px] rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {swapError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-xs text-red-700 dark:text-red-300">
                  {swapError}
                </div>
              )}

              {eligibleMySwapShifts.length === 0 ? (
                <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400">
                  Hiện bạn chưa có ca trực sắp tới nào đủ điều kiện đổi hoặc nhường ca (ca chưa chấm công và chưa kết thúc).
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Ca làm của bạn cần đổi / nhường *
                    </label>
                    <select
                      value={swapSourceShiftId}
                      onChange={(e) => setSwapSourceShiftId(e.target.value)}
                      className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                    >
                      {eligibleMySwapShifts.map((s) => {
                        const k = kioskMap.get(s.kioskId);
                        return (
                          <option key={s.id} value={s.id}>
                            {s.workDate} · {k?.code || s.kioskId} · {s.shiftName} ({s.startTime}–{s.endTime})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => setSwapMode('give_away')}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                        swapMode === 'give_away'
                          ? 'bg-orange-600 text-white'
                          : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      Thay ca (1 chiều)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSwapMode('two_way_swap')}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                        swapMode === 'two_way_swap'
                          ? 'bg-orange-600 text-white'
                          : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      Đổi ca 2 chiều
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Đồng nghiệp cùng cửa hàng / quầy nhận ca *
                    </label>
                    {eligibleSwapPeers.length === 0 ? (
                      <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-300">
                        Chưa tìm thấy đồng nghiệp cùng cửa hàng hoặc quầy đủ điều kiện nhận ca này.
                      </div>
                    ) : (
                      <select
                        value={swapTargetUserId}
                        onChange={(e) => setSwapTargetUserId(e.target.value)}
                        className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      >
                        {eligibleSwapPeers.map((entry) => (
                          <option key={entry.peer.id} value={entry.peer.id}>
                            {entry.peer.staffCode ? `${entry.peer.staffCode} · ` : ''}
                            {entry.peer.internalName}
                            {swapMode === 'give_away' && !entry.canGiveAway
                              ? ` (${entry.giveAwayBlockReason || 'Trùng lịch'})`
                              : swapMode === 'two_way_swap'
                              ? ` (${entry.twoWayShifts.length} ca đổi khả dụng)`
                              : ' (Sẵn sàng nhận ca)'}
                          </option>
                        ))}
                      </select>
                    )}

                    {selectedSwapPeerEntry &&
                      swapMode === 'give_away' &&
                      !selectedSwapPeerEntry.canGiveAway && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">
                          Lưu ý: {selectedSwapPeerEntry.giveAwayBlockReason}. Bạn có thể thử chế độ Đổi ca 2 chiều hoặc chọn đồng nghiệp khác.
                        </p>
                      )}
                  </div>

                  {swapMode === 'two_way_swap' && selectedSwapPeerEntry && (
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Chọn ca đối ứng của {selectedSwapPeerEntry.peer.internalName} *
                      </label>
                      {selectedSwapPeerEntry.twoWayShifts.length === 0 ? (
                        <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-300">
                          Đồng nghiệp này hiện chưa có ca sắp tới nào phù hợp để đổi 2 chiều mà không bị trùng lịch.
                        </div>
                      ) : (
                        <select
                          value={swapTargetShiftId}
                          onChange={(e) => setSwapTargetShiftId(e.target.value)}
                          className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                        >
                          {selectedSwapPeerEntry.twoWayShifts.map((ts) => {
                            const tk = kioskMap.get(ts.kioskId);
                            return (
                              <option key={ts.id} value={ts.id}>
                                {ts.workDate} · {tk?.code || ts.kioskId} · {ts.shiftName} ({ts.startTime}–{ts.endTime})
                              </option>
                            );
                          })}
                        </select>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Lý do đổi / nhường ca *
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={swapReason}
                      onChange={(e) => setSwapReason(e.target.value)}
                      placeholder="VD: Có việc gia đình đột xuất vào buổi sáng, đã trao đổi trước với đồng nghiệp..."
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSwapModalOpen(false)}
                className="min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={
                  swapBusy ||
                  eligibleMySwapShifts.length === 0 ||
                  !swapTargetUserId ||
                  (swapMode === 'give_away' && Boolean(selectedSwapPeerEntry && !selectedSwapPeerEntry.canGiveAway)) ||
                  (swapMode === 'two_way_swap' && !swapTargetShiftId)
                }
                className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {swapBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{swapBusy ? 'Đang gửi...' : 'Gửi lời mời đổi / nhường ca'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reject Shift Swap Modal (Peer or Manager) */}
      {swapRejectModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="swap-reject-title"
          className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleConfirmSwapReject(e)}
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 id="swap-reject-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {swapRejectModal.actorRole === 'peer'
                  ? 'Từ chối lời mời nhận ca'
                  : 'Từ chối duyệt đổi / nhường ca'}
              </h3>
              <button
                type="button"
                onClick={() => setSwapRejectModal(null)}
                aria-label="Đóng"
                className="min-w-[40px] min-h-[40px] rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="text-xs text-zinc-600 dark:text-zinc-300">
                {swapRejectModal.swap.requesterName} ↔ {swapRejectModal.swap.targetName} ·{' '}
                {formatFullDisplayDate(swapRejectModal.swap.workDate)} (
                {swapRejectModal.swap.sourceShiftName})
              </div>
              {swapRejectError && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-xs text-red-700 dark:text-red-300">
                  {swapRejectError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Lý do từ chối *
                </label>
                <textarea
                  rows={3}
                  required
                  value={swapRejectNote}
                  onChange={(e) => setSwapRejectNote(e.target.value)}
                  placeholder="Nhập lý do để các bên nắm thông tin..."
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSwapRejectModal(null)}
                className="min-h-[40px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={swapActionBusyId === swapRejectModal.swap.id}
                className="min-h-[40px] px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                Xác nhận từ chối
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Batch Reject Modals for Supplemental Attendance & Shift Swap */}
      {batchAdjRejectOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="batch-adj-reject-title"
          className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleConfirmBatchAdjReject(e)}
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 id="batch-adj-reject-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Từ chối hàng loạt ({selectedAdjIds.length} đề xuất công)
              </h3>
              <button
                type="button"
                onClick={() => setBatchAdjRejectOpen(false)}
                aria-label="Đóng"
                className="min-w-[40px] min-h-[40px] rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              {batchAdjRejectError && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-xs text-red-700 dark:text-red-300">
                  {batchAdjRejectError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Lý do từ chối chung *
                </label>
                <textarea
                  rows={3}
                  required
                  value={batchAdjRejectNote}
                  onChange={(e) => setBatchAdjRejectNote(e.target.value)}
                  placeholder="Nhập lý do áp dụng cho các đề xuất đã chọn..."
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBatchAdjRejectOpen(false)}
                className="min-h-[40px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={batchAdjBusy !== null}
                className="min-h-[40px] px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
              >
                {batchAdjBusy === 'rejected' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Xác nhận từ chối ({selectedAdjIds.length})</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {batchSwapRejectOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="batch-swap-reject-title"
          className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleConfirmBatchSwapReject(e)}
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 id="batch-swap-reject-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Từ chối hàng loạt ({selectedSwapIds.length} phiếu đổi ca)
              </h3>
              <button
                type="button"
                onClick={() => setBatchSwapRejectOpen(false)}
                aria-label="Đóng"
                className="min-w-[40px] min-h-[40px] rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              {batchSwapRejectError && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-xs text-red-700 dark:text-red-300">
                  {batchSwapRejectError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Lý do từ chối chung *
                </label>
                <textarea
                  rows={3}
                  required
                  value={batchSwapRejectNote}
                  onChange={(e) => setBatchSwapRejectNote(e.target.value)}
                  placeholder="Nhập lý do áp dụng cho các phiếu đổi ca đã chọn..."
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBatchSwapRejectOpen(false)}
                className="min-h-[40px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={batchSwapBusy !== null}
                className="min-h-[40px] px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
              >
                {batchSwapBusy === 'rejected' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Xác nhận từ chối ({selectedSwapIds.length})</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Checklist Submission Detail Modal (Manager Drill-Down) */}
      <ChecklistSubmissionDetailModal
        open={Boolean(checklistDetailAtt)}
        attendance={checklistDetailAtt}
        staffName={
          checklistDetailAtt
            ? userMap.get(checklistDetailAtt.userId)?.internalName || checklistDetailAtt.userId
            : ''
        }
        kioskLabel={
          checklistDetailAtt
            ? (() => {
                const k = kioskMap.get(checklistDetailAtt.kioskId);
                return k ? `${k.code} · ${k.name}` : checklistDetailAtt.kioskId;
              })()
            : ''
        }
        submissions={
          checklistDetailAtt
            ? checklistSubmissionsByShiftId.get(checklistDetailAtt.shiftId) || []
            : []
        }
        onClose={() => setChecklistDetailAtt(null)}
      />

      {/* Overtime Proposal Modal */}
      {overtimeProposalTarget && onSubmitOvertimeRequest && (
        <OvertimeProposalModal
          shift={overtimeProposalTarget.shift}
          attendance={overtimeProposalTarget.attendance}
          locationName={overtimeProposalTarget.locationName}
          extra={overtimeProposalTarget.extra}
          onSubmit={onSubmitOvertimeRequest}
          onClose={() => setOvertimeProposalTarget(null)}
        />
      )}
    </div>
  );
};
