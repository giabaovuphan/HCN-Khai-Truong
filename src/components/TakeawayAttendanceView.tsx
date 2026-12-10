import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardPlus,
  Clock,
  Info,
  Loader2,
  LocateFixed,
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
  AttendanceAdjustmentPayloadInput,
  AttendanceAdjustmentRequest,
  AttendanceAdjustmentRequestType,
  AttendanceAdjustmentStatus,
  AttendanceAdjustmentTarget,
  KioskAttendance,
  KioskAttendanceManualCreateInput,
  KioskAttendanceManualDeleteInput,
  KioskAttendanceManualUpdateInput,
  KioskShift,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
  UserRole,
} from '../shared/types';
import {
  addDays,
  formatFullDisplayDate,
  formatYMD,
  getGoogleMapsDirectionsUrl,
} from '../utils/scheduleUtils';
import {
  canActorInterveneAttendance,
  canManageAttendanceRecordsRole,
  hasGlobalTakeawayAccessRole,
  isSelfAttendanceRole,
  normalizeUserRole,
} from '../lib/firestoreValidation';
import {
  attendanceAdjustmentStatusLabel,
  attendanceAdjustmentTargetLabel,
  attendanceAdjustmentTypeLabel,
  attendanceCheckInStatusLabel,
  attendanceCheckOutStatusLabel,
  evaluateGpsRadius,
  filterScopedKiosks,
  formatDurationFromHHmm,
  formatWorkedDuration,
  type GpsRadiusEvaluation,
} from '../utils/takeawayUtils';
import { ClearableInput } from './ClearableFields';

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
  adjustmentRequests: AttendanceAdjustmentRequest[];
  users: UserProfile[];
  salaryPendingCount?: number;
  onOpenSalaryAdvances?: () => void;
  onCheckIn: (params: {
    shiftId: string;
    kioskId: string;
    noticeAcknowledged: boolean;
    lat: number | null;
    lng: number | null;
    note?: string;
  }) => Promise<void>;
  onCheckOut: (params: {
    attendanceId: string;
    kioskId: string;
    lat: number | null;
    lng: number | null;
    note?: string;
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
  onOpenScheduleModal?: () => void;
  initialAdjustmentTrigger?: {
    kind: 'supplemental_scheduled' | 'supplemental_unscheduled';
    nonce: number;
  } | null;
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
  adjustmentRequests,
  users,
  salaryPendingCount = 0,
  onOpenSalaryAdvances,
  onCheckIn,
  onCheckOut,
  onCreateManualAttendance,
  onUpdateManualAttendance,
  onDeleteManualAttendance,
  onSubmitAdjustment,
  onReviewAdjustment,
  onCancelAdjustment,
  onOpenScheduleModal,
  initialAdjustmentTrigger = null,
}) => {
  const isStaffSelfAttendance = isSelfAttendanceRole(sessionRole);
  const canManageAttendance = canManageAttendanceRecordsRole(sessionRole);
  const todayYMD = useMemo(() => formatYMD(new Date()), []);
  const minRecentYMD = useMemo(() => addDays(todayYMD, -3), [todayYMD]);
  const maxUpcomingYMD = useMemo(() => addDays(todayYMD, 14), [todayYMD]);
  const minAdjScheduledYMD = useMemo(() => addDays(todayYMD, -30), [todayYMD]);

  const kioskMap = useMemo(() => new Map(kiosks.map((k) => [k.id, k])), [kiosks]);
  const storeMap = useMemo(() => new Map(stores.map((s) => [s.id, s])), [stores]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const attendanceByShiftId = useMemo(
    () => new Map(attendances.map((a) => [a.shiftId, a])),
    [attendances]
  );

  // Scoped kiosks for manager logs
  const scopedKiosks = useMemo(
    () => filterScopedKiosks(kiosks, sessionRole, assignedKioskIds, assignedStoreIds),
    [kiosks, sessionRole, assignedKioskIds, assignedStoreIds]
  );

  const activeStores = useMemo(
    () => stores.filter((s) => s.isActive),
    [stores]
  );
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

  // Modal state for Check-in / Check-out
  const [modal, setModal] = useState<ModalMode>(null);
  const [noticeAck, setNoticeAck] = useState(false);
  const [noteInput, setNoteInput] = useState('');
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
  const [adjActionBusyId, setAdjActionBusyId] = useState<string | null>(null);
  const [rejectModalReq, setRejectModalReq] = useState<AttendanceAdjustmentRequest | null>(null);
  const [rejectNoteInput, setRejectNoteInput] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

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

  async function handleSubmitManualCrud(e: React.FormEvent) {
    e.preventDefault();
    if (!manualModal) return;
    setManualError(null);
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
      setManualError(err instanceof Error ? err.message : 'Không thể xử lý dữ liệu chấm công.');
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
    } else {
      setAdjType('unscheduled_shift');
      setAdjShiftId('');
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
    if (!initialAdjustmentTrigger || !isStaffSelfAttendance) return;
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
  }, [initialAdjustmentTrigger?.nonce, isStaffSelfAttendance]);

  const selectedScheduledShift = useMemo(
    () => myRecentScheduledShifts.find((s) => s.id === adjShiftId) || null,
    [myRecentScheduledShifts, adjShiftId]
  );

  const selectedScheduledAttendance = useMemo(
    () => (selectedScheduledShift ? attendanceByShiftId.get(selectedScheduledShift.id) || null : null),
    [selectedScheduledShift, attendanceByShiftId]
  );

  const canSelectCheckOutOnly =
    adjType === 'scheduled_shift' && Boolean(selectedScheduledAttendance?.checkInAt);

  const filteredModalKiosks = useMemo(() => {
    if (!adjStoreId) return activeKiosks;
    const byStore = activeKiosks.filter((k) => k.storeId === adjStoreId);
    return byStore.length > 0 ? byStore : activeKiosks;
  }, [activeKiosks, adjStoreId]);

  async function handleSubmitAdjustment(e: React.FormEvent) {
    e.preventDefault();
    setAdjError(null);

    if (adjType === 'scheduled_shift') {
      if (!selectedScheduledShift) {
        setAdjError('Vui lòng chọn một ca đã xếp lịch hoặc chuyển sang tab Ca làm phát sinh.');
        return;
      }
      if (!canSelectCheckOutOnly && adjTarget === 'check_out') {
        setAdjError('Ca này chưa có dữ liệu vào ca nên cần bổ sung giờ vào hoặc cả vào & ra.');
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
      setAdjModalOpen(false);
    } catch (err) {
      setAdjError(
        err instanceof Error ? err.message : 'Không thể gửi đề xuất bổ sung chấm công.'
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
      setRejectError(err instanceof Error ? err.message : 'Không thể từ chối đề xuất.');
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

  async function handleConfirmAttendance() {
    if (!modal) return;
    setSubmitError(null);
    if (modal.kind === 'checkin' && !noticeAck) {
      setSubmitError('Vui lòng tick xác nhận đã đọc Lưu ý điểm bán trước khi Check-in.');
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
        });
      } else {
        await onCheckOut({
          attendanceId: modal.attendance.id,
          kioskId: modal.shift.kioskId,
          lat: gpsCoords.lat,
          lng: gpsCoords.lng,
          note: noteInput.trim(),
        });
      }
      setModal(null);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Không thể ghi nhận chấm công.');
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
        const haystack = [
          req.userName,
          req.userCode,
          req.shiftName,
          req.reason,
          req.workDate,
          kioskMap.get(req.kioskId)?.name || '',
          storeMap.get(req.storeId)?.name || '',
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

  return (
    <div className="space-y-4">
      {/* Segmented Switcher (Chấm công | Ứng lương) + Primary Action */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-2.5">
        {onOpenSalaryAdvances ? (
          <div
            role="tablist"
            aria-label="Phân mục chấm công và ứng lương"
            className="inline-flex items-center p-1 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected="true"
              className="min-h-[38px] px-3.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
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
              aria-selected="false"
              onClick={onOpenSalaryAdvances}
              className="min-h-[38px] px-3.5 rounded-lg text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Ứng lương</span>
              {salaryPendingCount > 0 && (
                <span className="font-mono tabular-nums text-[11px] text-orange-600 dark:text-orange-400 font-bold">
                  ({salaryPendingCount})
                </span>
              )}
            </button>
          </div>
        ) : (
          <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-200 px-1.5">
            Chấm công & Đề xuất bổ sung công
          </div>
        )}

        {isStaffSelfAttendance ? (
          <button
            type="button"
            onClick={() => openSupplementalModal()}
            className="min-h-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap ml-auto"
          >
            <ClipboardPlus className="w-4 h-4" />
            <span>Đề xuất bổ sung công</span>
          </button>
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
                        {kiosk?.name || 'Quầy Takeaway'}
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
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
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
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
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
          <div className="border-b border-zinc-200 dark:border-zinc-800 bg-orange-50/50 dark:bg-orange-950/15">
            <div className="px-4 py-2.5 border-b border-orange-200/70 dark:border-orange-900/40 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-orange-800 dark:text-orange-300">
                Hàng đợi cần bạn duyệt ({pendingApprovalsForMe.length})
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Không thể tự duyệt đề xuất của chính mình
              </span>
            </div>
            <div className="divide-y divide-orange-200/60 dark:divide-orange-900/30">
              {pendingApprovalsForMe.map((req) => {
                const kiosk = req.kioskId ? kioskMap.get(req.kioskId) : undefined;
                const store = req.storeId ? storeMap.get(req.storeId) : undefined;
                const unitLabel = kiosk
                  ? `${kiosk.code} · ${kiosk.name}`
                  : store
                  ? `${store.code ? `${store.code} · ` : ''}${store.name}`
                  : 'Đơn vị';
                const busy = adjActionBusyId === req.id;

                return (
                  <div
                    key={`pending_${req.id}`}
                    className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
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

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                    </div>
                  </div>
                );
              })}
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
              const unitLabel = kiosk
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

              <input
                type="date"
                value={logDateFilter}
                onChange={(e) => setLogDateFilter(e.target.value)}
                aria-label="Lọc theo ngày"
                className="h-9 px-2.5 text-xs font-mono bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100"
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
                onClick={() => openManualAddModal()}
                className="h-9 px-3 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm công</span>
              </button>
            </div>
          </div>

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
                        </td>
                        <td className="py-3 px-3.5 align-top text-right whitespace-nowrap">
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

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Ghi chú khi {modal.kind === 'checkin' ? 'Check-in' : 'Check-out'} (khuyên nhập nếu đứng xa quầy)
                </label>
                <ClearableInput
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  onClear={() => setNoteInput('')}
                  clearButtonLabel="Xóa ghi chú chấm công"
                  placeholder="VD: Đang lấy đá tại kho bên cạnh / Chấm bù do mất sóng 4G..."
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
                disabled={submitting || (modal.kind === 'checkin' && !noticeAck)}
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
              {adjError && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl text-xs text-red-700 dark:text-red-300">
                  {adjError}
                </div>
              )}

              {/* Mode Selector */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setAdjType('scheduled_shift');
                    setAdjError(null);
                    if (!adjShiftId && myRecentScheduledShifts.length > 0) {
                      applyScheduledShiftSelection(myRecentScheduledShifts[0].id);
                    }
                  }}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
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
                    setAdjType('unscheduled_shift');
                    setAdjTarget('both');
                    setAdjError(null);
                  }}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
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
                      <input
                        type="date"
                        required
                        value={adjWorkDate}
                        max={addDays(todayYMD, 1)}
                        onChange={(e) => setAdjWorkDate(e.target.value)}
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
                      Giờ vào thực tế (HH:mm) *
                    </label>
                    <input
                      type="time"
                      required
                      value={adjCheckInTime}
                      onChange={(e) => setAdjCheckInTime(e.target.value)}
                      className="w-full h-10 px-3 text-xs font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                )}

                {(adjType === 'unscheduled_shift' ||
                  adjTarget === 'check_out' ||
                  adjTarget === 'both') && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Giờ ra thực tế (HH:mm) *
                    </label>
                    <input
                      type="time"
                      required
                      value={adjCheckOutTime}
                      onChange={(e) => setAdjCheckOutTime(e.target.value)}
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
                disabled={adjSubmitting}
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
                        <input
                          type="date"
                          required
                          value={manualWorkDate}
                          onChange={(e) => setManualWorkDate(e.target.value)}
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
                              Giờ đầu ca
                            </label>
                            <input
                              type="time"
                              required
                              value={manualExpectedStart}
                              onChange={(e) => setManualExpectedStart(e.target.value)}
                              className="w-full h-10 px-2.5 text-xs font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                              Giờ cuối ca
                            </label>
                            <input
                              type="time"
                              required
                              value={manualExpectedEnd}
                              onChange={(e) => setManualExpectedEnd(e.target.value)}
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
                        Giờ Check-in (HH:mm) *
                      </label>
                      <input
                        type="time"
                        required
                        value={manualCheckInTime}
                        onChange={(e) => setManualCheckInTime(e.target.value)}
                        className="w-full h-10 px-3 text-xs font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Giờ Check-out (tuỳ chọn)
                      </label>
                      <input
                        type="time"
                        value={manualCheckOutTime}
                        onChange={(e) => setManualCheckOutTime(e.target.value)}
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
                disabled={manualBusy || (manualModal.kind === 'add' && (!manualUserId || !manualKioskId))}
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
    </div>
  );
};
