import React, { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  LocateFixed,
  LogIn,
  LogOut,
  MapPin,
  Store,
  X,
} from 'lucide-react';
import type {
  KioskAttendance,
  KioskShift,
  TakeawayKiosk,
  UserProfile,
  UserRole,
} from '../shared/types';
import {
  addDays,
  formatFullDisplayDate,
  formatYMD,
  getGoogleMapsDirectionsUrl,
} from '../utils/scheduleUtils';
import { hasGlobalTakeawayAccessRole } from '../lib/firestoreValidation';
import {
  attendanceCheckInStatusLabel,
  attendanceCheckOutStatusLabel,
  evaluateGpsRadius,
  filterScopedKiosks,
  formatWorkedDuration,
  type GpsRadiusEvaluation,
} from '../utils/takeawayUtils';
import { ClearableInput } from './ClearableFields';

interface TakeawayAttendanceViewProps {
  currentUser: UserProfile;
  canManageAssignedKiosks: boolean;
  sessionRole: UserRole;
  assignedKioskIds: string[];
  assignedStoreIds?: string[];
  kiosks: TakeawayKiosk[];
  shifts: KioskShift[];
  attendances: KioskAttendance[];
  users: UserProfile[];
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
  onOpenScheduleModal?: () => void;
}

type ModalMode =
  | { kind: 'checkin'; shift: KioskShift; kiosk: TakeawayKiosk | null }
  | { kind: 'checkout'; shift: KioskShift; attendance: KioskAttendance; kiosk: TakeawayKiosk | null }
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
  sessionRole,
  assignedKioskIds,
  assignedStoreIds = [],
  kiosks,
  shifts,
  attendances,
  users,
  onCheckIn,
  onCheckOut,
  onOpenScheduleModal,
}) => {
  const todayYMD = useMemo(() => formatYMD(new Date()), []);
  const minRecentYMD = useMemo(() => addDays(todayYMD, -3), [todayYMD]);
  const maxUpcomingYMD = useMemo(() => addDays(todayYMD, 14), [todayYMD]);

  const kioskMap = useMemo(() => new Map(kiosks.map((k) => [k.id, k])), [kiosks]);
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
  const [logWarningOnly, setLogWarningOnly] = useState(false);
  const [logLateEarlyOnly, setLogLateEarlyOnly] = useState(false);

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
          setGpsGeoError('Trình duyệt chưa được cấp quyền Vị trí. Bạn có thể cấp quyền rồi bấm "Định vị lại GPS" hoặc ghi chú lý do.');
        } else {
          setGpsGeoError('Không lấy được tín hiệu GPS chính xác lúc này.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, []);

  function openCheckInModal(shift: KioskShift) {
    const kiosk = kioskMap.get(shift.kioskId) || null;
    setModal({ kind: 'checkin', shift, kiosk });
    setNoticeAck(false);
    setNoteInput('');
    setSubmitError(null);
    setGpsCoords({ lat: null, lng: null });
    captureDeviceGps();
  }

  function openCheckOutModal(shift: KioskShift, attendance: KioskAttendance) {
    const kiosk = kioskMap.get(shift.kioskId) || null;
    setModal({ kind: 'checkout', shift, attendance, kiosk });
    setNoticeAck(true);
    setNoteInput('');
    setSubmitError(null);
    setGpsCoords({ lat: null, lng: null });
    captureDeviceGps();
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
    if (!canManageAssignedKiosks) return [];
    const allowedKioskSet = new Set(scopedKiosks.map((k) => k.id));
    const isGlobal = hasGlobalTakeawayAccessRole(sessionRole);
    return attendances.filter((att) => {
      if (!isGlobal && !allowedKioskSet.has(att.kioskId)) return false;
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
      return true;
    });
  }, [
    canManageAssignedKiosks,
    scopedKiosks,
    attendances,
    sessionRole,
    logKioskFilter,
    logDateFilter,
    logWarningOnly,
    logLateEarlyOnly,
  ]);

  const summaryStats = useMemo(() => {
    const todayMyShifts = myShifts.filter((s) => s.workDate === todayYMD);
    const todayCheckedIn = todayMyShifts.filter((s) => attendanceByShiftId.get(s.id)?.checkInAt).length;
    const isGlobal = hasGlobalTakeawayAccessRole(sessionRole);
    const allowedKioskSet = new Set(scopedKiosks.map((k) => k.id));
    const scopedAttendances = isGlobal
      ? attendances
      : attendances.filter((a) => allowedKioskSet.has(a.kioskId));
    const todayLog = scopedAttendances.filter((a) => a.workDate === todayYMD);
    const todayWarnings = todayLog.filter((a) => a.checkInGpsWarning || a.checkOutGpsWarning).length;
    return {
      todayMyCount: todayMyShifts.length,
      todayCheckedIn,
      todayLogCount: todayLog.length,
      todayWarnings,
    };
  }, [myShifts, todayYMD, attendanceByShiftId, attendances, scopedKiosks, sessionRole]);

  return (
    <div className="space-y-4">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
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

        {canManageAssignedKiosks && (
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
                Cảnh báo ngoài bán kính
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
                Phát sinh hôm nay
              </div>
            </div>
          </>
        )}
      </div>

      {/* Personal Shift Check-in / Check-out Card */}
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

          {canManageAssignedKiosks && onOpenScheduleModal && (
            <button
              type="button"
              onClick={onOpenScheduleModal}
              className="min-h-[38px] px-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer touch-manipulation whitespace-nowrap"
            >
              + Xếp ca mới
            </button>
          )}
        </div>

        {myShifts.length === 0 ? (
          <div className="p-8 text-center">
            <Store className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              Bạn chưa có ca làm Quầy Takeaway nào trong thời gian này
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Khi quản lý xếp ca tại các quầy Takeaway, lịch trực và nút Check-in/Check-out sẽ hiển thị ngay tại đây.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {myShifts.map((shift) => {
              const kiosk = kioskMap.get(shift.kioskId) || null;
              const att = attendanceByShiftId.get(shift.id) || null;
              const isToday = shift.workDate === todayYMD;
              const canCheckIn = !att?.checkInAt;
              const canCheckOut = Boolean(att?.checkInAt && !att?.checkOutAt);
              const isCompleted = Boolean(att?.checkInAt && att?.checkOutAt);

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

      {/* Scoped Manager Attendance Log */}
      {canManageAssignedKiosks && (
        <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Bảng theo dõi chấm công theo quầy ({filteredManagerAttendances.length})
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {!hasGlobalTakeawayAccessRole(sessionRole)
                  ? `Hiển thị dữ liệu chấm công các quầy thuộc phạm vi được phân công (${scopedKiosks.length} quầy)`
                  : 'Hiển thị dữ liệu chấm công toàn chuỗi Takeaway'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
            </div>
          </div>

          {filteredManagerAttendances.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Không có bản ghi chấm công nào khớp bộ lọc hiện tại.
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
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Mandatory Check-in Notice Pop-up + GPS Check-in / Check-out Modal */}
      {modal && (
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

              {/* Mandatory Pop-up Point-of-Sale Notice when Checking In */}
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

              {/* Live Check-out preview */}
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

              {/* GPS Radius Verification Panel */}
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
                        <div className="font-semibold">
                          Cảnh báo khoảng cách GPS
                        </div>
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

              {/* Optional Reason / Note */}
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
    </div>
  );
};
