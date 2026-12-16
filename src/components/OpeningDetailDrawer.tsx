import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  ExternalLink,
  History,
  Loader2,
  LocateFixed,
  LogIn,
  LogOut,
  MapPin,
  Navigation,
  RefreshCw,
  RotateCcw,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import type {
  Assignment,
  AuditLogEntry,
  ConfirmationStatus,
  OpeningAttendance,
  OpeningEvent,
  RespondAssignmentOptions,
  ScheduleConflict,
  StaffDayOff,
  UserProfile,
} from '../shared/types';
import {
  collectDayOffConflicts,
  collectSubmissionConflicts,
  confirmationLabel,
  evaluateOpeningConfirmAction,
  formatDateRunsSummary,
  formatDisplayDate,
  formatSessionsList,
  formatYMD,
  getGoogleMapsDirectionsUrl,
  getGoogleMapsOpenUrl,
  getOpeningEffectiveDates,
  getOpeningLocationMissingInfo,
  hasNavigableOpeningLocation,
  isUserPendingOpeningNoteConfirmation,
  roleLabel,
  sessionLabel,
} from '../utils/scheduleUtils';
import {
  DEFAULT_OPENING_RADIUS_METERS,
  getOpeningSessionTimes,
  isSelfAttendanceRole,
} from '../lib/firestoreValidation';
import { evaluateGpsRadius, formatActionError } from '../utils/takeawayUtils';
import {
  compareUsersByRoleAndVietnameseName,
  sortAuditLogsList,
} from '../lib/firestoreSyncMappers';
import { AuditHistoryTimeline } from './AuditHistoryTimeline';
import { ClearableInput } from './ClearableFields';

interface OpeningDetailDrawerProps {
  opening: OpeningEvent | null;
  currentUser: UserProfile;
  canManageSchedule: boolean;
  canScheduleOpenings?: boolean;
  canSelectPic?: boolean;
  users: UserProfile[];
  allOpenings?: OpeningEvent[];
  assignments: Assignment[];
  openingAttendances?: OpeningAttendance[];
  dayOffs?: StaffDayOff[];
  conflicts: ScheduleConflict[];
  auditLogs?: AuditLogEntry[];
  onLoadOpeningHistory?: (openingId: string) => Promise<AuditLogEntry[]>;
  onUpdatePic?: (openingId: string, picUserId: string) => Promise<void>;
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
  onClose: () => void;
  onEdit: (opening: OpeningEvent) => void;
  onCancelOpening: (openingId: string) => Promise<void>;
  onRestoreOpening?: (openingId: string) => Promise<void>;
  onDeleteOpening: (openingId: string) => Promise<void>;
  onRespond: (
    openingId: string,
    status: ConfirmationStatus,
    busyNote?: string,
    options?: RespondAssignmentOptions
  ) => Promise<void>;
  onRemind: (openingId: string) => Promise<void>;
}

function formatAttClock(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const OpeningDetailDrawer: React.FC<OpeningDetailDrawerProps> = ({
  opening,
  currentUser,
  canManageSchedule,
  canScheduleOpenings,
  canSelectPic = false,
  users,
  allOpenings,
  assignments,
  openingAttendances = [],
  dayOffs = [],
  conflicts,
  auditLogs = [],
  onLoadOpeningHistory,
  onUpdatePic,
  onCheckInOpeningAssignment,
  onCheckOutOpeningAssignment,
  onClose,
  onEdit,
  onCancelOpening,
  onRestoreOpening,
  onDeleteOpening,
  onRespond,
  onRemind,
}) => {
  const [busyNoteInput, setBusyNoteInput] = useState('');
  const [showBusyBox, setShowBusyBox] = useState(false);
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [confirmCancelStep, setConfirmCancelStep] = useState(false);
  const [confirmRestoreStep, setConfirmRestoreStep] = useState(false);
  const [confirmDeleteStep, setConfirmDeleteStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [optimisticConfirmed, setOptimisticConfirmed] = useState(false);
  const respondLockRef = useRef(false);
  const [picSaving, setPicSaving] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [fetchedHistoryLogs, setFetchedHistoryLogs] = useState<AuditLogEntry[]>([]);
  const [attNoteInput, setAttNoteInput] = useState('');
  const [attBusyKey, setAttBusyKey] = useState<string | null>(null);
  const [attError, setAttError] = useState<string | null>(null);

  useEffect(() => {
    setBusyNoteInput('');
    setShowBusyBox(false);
    setSelectedDates([]);
    setOptimisticConfirmed(false);
    setSubmitting(false);
    respondLockRef.current = false;
    setConfirmCancelStep(false);
    setConfirmRestoreStep(false);
    setConfirmDeleteStep(false);
    setHistoryExpanded(false);
    setFetchedHistoryLogs([]);
    setAttNoteInput('');
    setAttBusyKey(null);
    setAttError(null);
  }, [opening?.id]);

  useEffect(() => {
    setOptimisticConfirmed(false);
  }, [opening?.id, opening?.notesRevision]);

  const canViewOpeningHistory = Boolean(
    canManageSchedule || canScheduleOpenings || currentUser.role === 'admin' || currentUser.role === 'owner'
  );

  useEffect(() => {
    if (!opening?.id || !historyExpanded || !canViewOpeningHistory || !onLoadOpeningHistory) {
      return;
    }
    let cancelled = false;
    setHistoryLoading(true);
    void onLoadOpeningHistory(opening.id)
      .then((logs) => {
        if (!cancelled) {
          setFetchedHistoryLogs(Array.isArray(logs) ? logs : []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [opening?.id, historyExpanded, canViewOpeningHistory, onLoadOpeningHistory]);

  const openingHistoryLogs = useMemo(() => {
    if (!opening || !canViewOpeningHistory) return [];
    const byId = new Map<string, AuditLogEntry>();
    for (const item of fetchedHistoryLogs) {
      byId.set(item.id, item);
    }
    for (const item of auditLogs) {
      if (
        item.openingId === opening.id ||
        (item.targetType === 'opening' && item.targetId === opening.id)
      ) {
        byId.set(item.id, item);
      }
    }
    return sortAuditLogsList(Array.from(byId.values()));
  }, [opening, canViewOpeningHistory, fetchedHistoryLogs, auditLogs]);

  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const activePicUsers = useMemo(
    () =>
      users
        .filter((u) => u.isActive && u.role === 'owner')
        .sort(compareUsersByRoleAndVietnameseName),
    [users]
  );

  const resolvedPicName = useMemo(() => {
    if (!opening) return '';
    if (opening.picUserId) {
      return userMap.get(opening.picUserId)?.internalName || opening.picName || opening.picUserId;
    }
    return opening.picName || '';
  }, [opening, userMap]);

  const legacySelectedPic = useMemo(() => {
    const pid = opening?.picUserId || '';
    if (!pid || activePicUsers.some((u) => u.id === pid)) return null;
    const matched = users.find((u) => u.id === pid);
    const statusSuffix = matched
      ? !matched.isActive
        ? 'Ngưng hoạt động'
        : 'Không còn vai trò Owner'
      : 'Hồ sơ cũ';
    return {
      id: pid,
      name: resolvedPicName || pid,
      statusSuffix,
    };
  }, [opening?.picUserId, activePicUsers, users, resolvedPicName]);

  const openingAssignments = useMemo(() => {
    if (!opening) return [];
    return assignments.filter((a) => a.openingId === opening.id);
  }, [opening, assignments]);

  const openingAttByAssignmentId = useMemo(
    () => new Map(openingAttendances.map((a) => [a.assignmentId, a])),
    [openingAttendances]
  );

  const todayYMD = useMemo(() => formatYMD(new Date()), []);

  const myTodayAttendanceAssignments = useMemo(() => {
    if (!opening || opening.status !== 'active' || !isSelfAttendanceRole(currentUser.role)) {
      return [];
    }
    return openingAssignments
      .filter(
        (a) =>
          a.userId === currentUser.id &&
          a.workDate === todayYMD &&
          a.confirmationStatus !== 'busy'
      )
      .sort((a, b) =>
        getOpeningSessionTimes(a.session).startTime.localeCompare(
          getOpeningSessionTimes(b.session).startTime
        )
      );
  }, [opening, currentUser.role, currentUser.id, openingAssignments, todayYMD]);

  const effectiveDates = useMemo(
    () => (opening ? getOpeningEffectiveDates(opening, openingAssignments) : []),
    [opening, openingAssignments]
  );

  const restoreConflictsPreview = useMemo(() => {
    if (!opening || opening.status !== 'cancelled' || !confirmRestoreStep) {
      return { scheduleConflicts: [], dayOffConflicts: [] };
    }
    const scheduleConflicts = collectSubmissionConflicts({
      staffSchedule: openingAssignments.map((a) => ({
        userId: a.userId,
        workDate: a.workDate,
        session: a.session,
      })),
      allOpenings: allOpenings && allOpenings.length > 0 ? allOpenings : [opening],
      allAssignments: assignments,
      users,
      excludeOpeningId: opening.id,
    });
    const dayOffConflicts = collectDayOffConflicts({
      staffSchedule: openingAssignments.map((a) => ({
        userId: a.userId,
        workDate: a.workDate,
        session: a.session,
      })),
      dayOffs,
      users,
    });
    return { scheduleConflicts, dayOffConflicts };
  }, [opening, confirmRestoreStep, openingAssignments, allOpenings, assignments, users, dayOffs]);

  const staffGroups = useMemo(() => {
    const grouped = new Map<string, Assignment[]>();
    for (const a of openingAssignments) {
      const arr = grouped.get(a.userId) || [];
      arr.push(a);
      grouped.set(a.userId, arr);
    }
    return Array.from(grouped.entries()).map(([userId, list]) => {
      const sorted = [...list].sort((x, y) => x.workDate.localeCompare(y.workDate));
      const byDate = new Map<string, Assignment[]>();
      for (const item of sorted) {
        const arr = byDate.get(item.workDate) || [];
        arr.push(item);
        byDate.set(item.workDate, arr);
      }
      const dateEntries = Array.from(byDate.entries()).map(([workDate, items]) => {
        const dayHasBusy = items.some((s) => s.confirmationStatus === 'busy');
        const dayAllConfirmed = items.every((s) => s.confirmationStatus === 'confirmed');
        const dayStatus: ConfirmationStatus = dayHasBusy
          ? 'busy'
          : dayAllConfirmed
          ? 'confirmed'
          : 'pending';
        const dayBusyNote = items.find((s) => s.busyNote)?.busyNote || '';
        const attTexts = items
          .map((item) => {
            const oa = openingAttByAssignmentId.get(item.id);
            if (!oa?.checkInAt) return '';
            return oa.checkOutAt
              ? `${formatAttClock(oa.checkInAt)}–${formatAttClock(oa.checkOutAt)}`
              : `Vào ${formatAttClock(oa.checkInAt)}`;
          })
          .filter(Boolean);
        return {
          workDate,
          sessionsLabel: formatSessionsList(items.map((s) => s.session)),
          status: dayStatus,
          busyNote: dayBusyNote,
          attSummary: attTexts.join(', '),
        };
      });

      const user = userMap.get(userId);
      const dayCount = byDate.size;
      const hasBusy = sorted.some((s) => s.confirmationStatus === 'busy');
      const allConfirmed = sorted.every((s) => s.confirmationStatus === 'confirmed');
      const status: ConfirmationStatus = hasBusy ? 'busy' : allConfirmed ? 'confirmed' : 'pending';
      const busyNote = sorted.find((s) => s.busyNote)?.busyNote || '';
      const distinctBusyNotes = dateEntries
        .filter((e) => e.status === 'busy' && e.busyNote)
        .map((e) => ({ workDate: e.workDate, note: e.busyNote }));
      const userConflicts = opening
        ? conflicts.filter(
            (c) => c.userId === userId && (c.openingAId === opening.id || c.openingBId === opening.id)
          )
        : [];
      const needsNoteConfirmation = opening
        ? isUserPendingOpeningNoteConfirmation(opening, sorted)
        : false;
      const hasConfirmedNote = Boolean(
        opening &&
          Number(opening.notesRevision || 0) > 0 &&
          sorted.some((s) => s.confirmationStatus !== 'busy') &&
          !needsNoteConfirmation
      );
      return {
        userId,
        user,
        dateEntries,
        dayCount,
        status,
        busyNote,
        distinctBusyNotes,
        userConflicts,
        needsNoteConfirmation,
        hasConfirmedNote,
      };
    }).sort((a, b) =>
      compareUsersByRoleAndVietnameseName(
        { role: a.user?.role || 'staff', internalName: a.user?.internalName || a.userId },
        { role: b.user?.role || 'staff', internalName: b.user?.internalName || b.userId }
      )
    );
  }, [openingAssignments, openingAttByAssignmentId, userMap, conflicts, opening]);

  if (!opening) return null;

  const canEditOpenings = canScheduleOpenings ?? canManageSchedule;
  const myGroup = staffGroups.find((g) => g.userId === currentUser.id);
  const totalUniqueDays = new Set(openingAssignments.map((a) => a.workDate)).size;
  const hasPending = staffGroups.some(
    (g) => g.status === 'pending' || g.needsNoteConfirmation
  );

  const isMultiDayMine = Boolean(myGroup && myGroup.dateEntries.length > 1);
  const activeTargetDates =
    myGroup && isMultiDayMine && selectedDates.length > 0 && selectedDates.length < myGroup.dateEntries.length
      ? selectedDates
      : null;

  const targetDateEntries = myGroup
    ? activeTargetDates
      ? myGroup.dateEntries.filter((e) => activeTargetDates.includes(e.workDate))
      : myGroup.dateEntries
    : [];
  const targetExistingBusyNote =
    targetDateEntries.find((e) => e.busyNote)?.busyNote || myGroup?.busyNote || '';
  const myUserAssignments = useMemo(
    () => openingAssignments.filter((a) => a.userId === currentUser.id),
    [openingAssignments, currentUser.id]
  );
  const targetAllConfirmed =
    targetDateEntries.length > 0 && targetDateEntries.every((e) => e.status === 'confirmed');
  const myNeedsNoteConfirm = Boolean(myGroup?.needsNoteConfirmation);
  const myNoteOnlyConfirm = Boolean(
    targetAllConfirmed && myNeedsNoteConfirm && !activeTargetDates
  );
  const confirmActionState = evaluateOpeningConfirmAction({
    opening,
    userAssignments: myUserAssignments,
    targetDates: activeTargetDates,
    acknowledgeNoteOnly: myNoteOnlyConfirm,
  });
  const isConfirmLocked = !confirmActionState.canConfirm || optimisticConfirmed;

  function handleToggleDate(workDate: string) {
    if (!myGroup) return;
    setOptimisticConfirmed(false);
    const allDates = myGroup.dateEntries.map((e) => e.workDate);
    setSelectedDates((prev) => {
      let next: string[];
      if (prev.length === 0) {
        next = [workDate];
      } else if (prev.includes(workDate)) {
        next = prev.filter((d) => d !== workDate);
      } else {
        next = [...prev, workDate];
      }
      if (next.length >= allDates.length) {
        next = [];
      }
      if (showBusyBox) {
        const nextEntries =
          next.length > 0
            ? myGroup.dateEntries.filter((e) => next.includes(e.workDate))
            : myGroup.dateEntries;
        setBusyNoteInput(nextEntries.find((e) => e.busyNote)?.busyNote || '');
      }
      return next;
    });
  }

  function handleToggleBusyBox() {
    if (!showBusyBox) {
      setBusyNoteInput(targetExistingBusyNote);
      setShowBusyBox(true);
    } else {
      setShowBusyBox(false);
    }
  }

  async function handleRespond(status: ConfirmationStatus) {
    if (!opening || respondLockRef.current) return;
    if (status === 'confirmed' && isConfirmLocked) return;
    respondLockRef.current = true;
    if (status === 'confirmed') {
      setOptimisticConfirmed(true);
    }
    setSubmitting(true);
    try {
      const options: RespondAssignmentOptions | undefined =
        status === 'confirmed' && myNoteOnlyConfirm
          ? { acknowledgeNoteOnly: true }
          : activeTargetDates
          ? { workDates: activeTargetDates }
          : undefined;
      await onRespond(opening.id, status, status === 'busy' ? busyNoteInput : '', options);
      if (status === 'busy') {
        setOptimisticConfirmed(false);
      }
      setShowBusyBox(false);
      setBusyNoteInput('');
      setSelectedDates([]);
    } catch (err) {
      if (status === 'confirmed') {
        setOptimisticConfirmed(false);
      }
      throw err;
    } finally {
      respondLockRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-zinc-950/60 backdrop-blur-[2px]">
      <div className="w-full max-w-xl bg-white dark:bg-zinc-900 h-[100dvh] flex flex-col border-l border-zinc-200 dark:border-zinc-800 shadow-xl">
        {/* Header */}
        <div className="bg-zinc-950 dark:bg-[#232427] text-white border-b border-zinc-800 pt-safe shrink-0">
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <span className="font-semibold text-orange-400">{opening.customerName}</span>
                <span aria-hidden="true">·</span>
                <span className={opening.status === 'active' ? 'text-emerald-400 font-medium' : 'text-red-400 font-medium'}>
                  {opening.status === 'active' ? 'Đang hoạt động' : 'Đã hủy lịch'}
                </span>
              </div>
              <h2 className="text-lg font-bold text-white dark:text-zinc-100 truncate mt-0.5">{opening.locationName}</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng chi tiết"
              className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl hover:bg-zinc-900 active:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white shrink-0 cursor-pointer touch-manipulation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {/* Date & Location */}
          <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-3 bg-zinc-50/70 dark:bg-zinc-950/60">
            <div className="flex items-start gap-2.5 text-sm text-zinc-800 dark:text-zinc-200">
              <Calendar className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-medium tabular-nums">
                  {formatDateRunsSummary(effectiveDates, true)}
                </div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                  Tổng {totalUniqueDays} ngày có lịch phân công
                </div>
              </div>
            </div>

            {(() => {
              const locationInfo = getOpeningLocationMissingInfo(opening);
              return (
                <>
                  <div className="flex items-start gap-2.5 text-sm text-zinc-800 dark:text-zinc-200">
                    <MapPin
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        locationInfo.isMissingLocation
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      {opening.address ? (
                        <div>{opening.address}</div>
                      ) : (
                        <div className="text-amber-700 dark:text-amber-300 font-medium">
                          Chưa cập nhật địa chỉ
                        </div>
                      )}
                      {opening.lat !== null && opening.lng !== null ? (
                        <div className="text-xs font-mono text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                          {opening.lat.toFixed(5)}, {opening.lng.toFixed(5)}
                        </div>
                      ) : (
                        <div className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                          Chưa ghim tọa độ bản đồ
                        </div>
                      )}
                    </div>
                  </div>

                  {locationInfo.isMissingLocation && opening.status === 'active' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 dark:border-amber-500/40 bg-amber-50/75 dark:bg-amber-950/35 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>
                          <strong className="font-semibold">{locationInfo.summaryLabel}</strong>
                          {' — '}Vui lòng cập nhật để điều hướng chính xác.
                        </span>
                      </div>
                      {canManageSchedule && canScheduleOpenings && (
                        <button
                          type="button"
                          onClick={() => onEdit(opening)}
                          className="min-h-[36px] px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 touch-manipulation"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Cập nhật vị trí</span>
                        </button>
                      )}
                    </div>
                  )}
                </>
              );
            })()}

            <div className="flex items-start gap-2.5 text-sm text-zinc-800 dark:text-zinc-200">
              <UserCheck className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0 mt-1" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Người phụ trách (PIC)
                  </span>
                  {picSaving && (
                    <span className="text-[11px] text-orange-600 dark:text-orange-400">
                      Đang lưu...
                    </span>
                  )}
                </div>
                {canSelectPic &&
                onUpdatePic &&
                (opening.status === 'active' || currentUser.role === 'admin') ? (
                  <select
                    aria-label="Người phụ trách (PIC)"
                    value={opening.picUserId || ''}
                    disabled={picSaving || submitting}
                    onChange={async (e) => {
                      const nextPicId = e.target.value;
                      setPicSaving(true);
                      try {
                        await onUpdatePic(opening.id, nextPicId);
                      } finally {
                        setPicSaving(false);
                      }
                    }}
                    className="mt-1 w-full min-h-[44px] h-10 px-2.5 text-xs sm:text-sm font-medium bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600"
                  >
                    <option value="">-- Chưa chỉ định PIC --</option>
                    {legacySelectedPic && (
                      <option value={legacySelectedPic.id}>
                        {legacySelectedPic.name} ({legacySelectedPic.statusSuffix})
                      </option>
                    )}
                    {activePicUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.internalName} · {roleLabel(u.role)}
                        {u.department ? ` (${u.department})` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                    {resolvedPicName || (
                      <span className="text-zinc-500 dark:text-zinc-400 font-normal">
                        Chưa chỉ định
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {hasNavigableOpeningLocation(opening) ? (
                <>
                  <a
                    href={getGoogleMapsDirectionsUrl(opening)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Chỉ đường Google Maps</span>
                  </a>
                  <a
                    href={getGoogleMapsOpenUrl(opening)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3.5 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 text-xs font-medium rounded-lg inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Xem ghim vị trí</span>
                  </a>
                </>
              ) : (
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Cần bổ sung địa chỉ hoặc tọa độ để chỉ đường trên Google Maps.
                </span>
              )}
            </div>
          </div>

          {/* Notes */}
          {opening.notes && (
            <div>
              <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">Ghi chú địa điểm</h3>
              <div className="text-sm text-zinc-700 dark:text-amber-100 bg-amber-50/70 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/35 rounded-xl p-3.5 whitespace-pre-line">
                {opening.notes}
              </div>
            </div>
          )}

          {/* Current user's confirmation action box */}
          {opening.status === 'active' && myGroup && (
            <div className="border border-orange-200 dark:border-orange-500/40 bg-orange-50/60 dark:bg-orange-950/30 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Phản hồi của bạn</div>
                  <div className="text-xs text-zinc-600 dark:text-zinc-300 mt-0.5 tabular-nums">
                    Bạn được xếp {myGroup.dayCount} ngày tại điểm này · Trạng thái chung:{' '}
                    <span className="font-semibold">{confirmationLabel(myGroup.status)}</span>
                    {myNeedsNoteConfirm && (
                      <>
                        {' '}
                        <span aria-hidden="true">·</span>{' '}
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          Chờ xác nhận lưu ý mới
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {myNeedsNoteConfirm && (
                <div className="text-xs text-amber-900 dark:text-amber-200 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/40 rounded-lg px-3 py-2 leading-relaxed">
                  {opening.notes
                    ? 'Ghi chú cho nhân sự vừa được cập nhật. Vui lòng đọc kỹ phần Ghi chú địa điểm ở trên và bấm xác nhận đã nắm lưu ý.'
                    : 'Ghi chú cho nhân sự vừa được cập nhật/gỡ bỏ. Vui lòng bấm xác nhận đã nắm thông tin mới.'}
                </div>
              )}

              {isMultiDayMine && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                    Chọn ngày cần cập nhật (mặc định cập nhật tất cả):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDates([]);
                        if (showBusyBox) {
                          setBusyNoteInput(myGroup.busyNote || '');
                        }
                      }}
                      className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold cursor-pointer touch-manipulation ${
                        selectedDates.length === 0
                          ? 'bg-orange-600 border-orange-600 text-white'
                          : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      Tất cả ({myGroup.dateEntries.length} ngày)
                    </button>
                    {myGroup.dateEntries.map((entry) => {
                      const isPicked = selectedDates.includes(entry.workDate);
                      return (
                        <button
                          key={entry.workDate}
                          type="button"
                          onClick={() => handleToggleDate(entry.workDate)}
                          className={`min-h-[44px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer touch-manipulation tabular-nums ${
                            isPicked
                              ? 'bg-orange-600 border-orange-600 text-white font-semibold'
                              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                          }`}
                        >
                          <span className="font-mono">{formatDisplayDate(entry.workDate)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {entry.status === 'confirmed'
                              ? 'Đã XN'
                              : entry.status === 'busy'
                              ? 'Bận'
                              : 'Chờ'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={submitting || isConfirmLocked}
                  aria-disabled={submitting || isConfirmLocked}
                  onClick={() => void handleRespond('confirmed')}
                  className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors touch-manipulation ${
                    isConfirmLocked
                      ? 'bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 cursor-default'
                      : 'bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white cursor-pointer'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {isConfirmLocked
                      ? myNoteOnlyConfirm && optimisticConfirmed
                        ? 'Đã xác nhận nắm lưu ý mới'
                        : 'Đã xác nhận tham gia'
                      : activeTargetDates
                      ? `Xác nhận ${activeTargetDates.length} ngày đã chọn`
                      : myNoteOnlyConfirm
                      ? 'Xác nhận đã nắm lưu ý mới'
                      : myNeedsNoteConfirm
                      ? 'Xác nhận tham gia & lưu ý'
                      : 'Xác nhận đi khai trương'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleToggleBusyBox}
                  className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-zinc-800 border border-red-200 dark:border-red-500/40 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-60 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  <XCircle className="w-4 h-4" />
                  <span>
                    {activeTargetDates
                      ? `Báo bận (${activeTargetDates.length} ngày)`
                      : 'Báo bận'}
                  </span>
                </button>
              </div>

              {showBusyBox && (
                <div className="space-y-2 pt-1">
                  <ClearableInput
                    type="text"
                    value={busyNoteInput}
                    onChange={(e) => setBusyNoteInput(e.target.value)}
                    onClear={() => setBusyNoteInput('')}
                    clearButtonLabel="Xóa lý do báo bận"
                    placeholder="Nhập lý do báo bận để Quản lý sắp xếp lại (tùy chọn)..."
                    className="w-full min-h-[44px] px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setShowBusyBox(false)}
                      className="min-h-[44px] px-3 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-60 rounded-lg cursor-pointer touch-manipulation"
                    >
                      Đóng
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleRespond('busy')}
                      className="min-h-[44px] px-4 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white text-xs font-semibold rounded-lg cursor-pointer touch-manipulation"
                    >
                      {submitting ? 'Đang gửi...' : 'Gửi báo bận'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Today's Self Check-in / Check-out Card for Assigned Staff */}
          {opening.status === 'active' &&
            myTodayAttendanceAssignments.length > 0 &&
            (onCheckInOpeningAssignment || onCheckOutOpeningAssignment) && (
              <div className="border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <LocateFixed className="w-3.5 h-3.5 text-orange-600" />
                      <span>Chấm công tại điểm khai trương (Hôm nay)</span>
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {opening.lat !== null && opening.lng !== null
                        ? `Điểm đã gắn tọa độ — hệ thống kiểm tra GPS trong bán kính ${DEFAULT_OPENING_RADIUS_METERS}m.`
                        : 'Điểm chưa gắn tọa độ — cho phép chấm công trực tiếp và ghi nhận giờ làm.'}
                    </p>
                  </div>
                </div>

                {attError && (
                  <div className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-lg text-xs text-red-700 dark:text-red-300">
                    {attError}
                  </div>
                )}

                <ClearableInput
                  type="text"
                  value={attNoteInput}
                  onChange={(e) => setAttNoteInput(e.target.value)}
                  onClear={() => setAttNoteInput('')}
                  clearButtonLabel="Xóa ghi chú chấm công"
                  placeholder="Ghi chú chấm công khai trương (tùy chọn)..."
                  className="w-full h-9 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                />

                <div className="space-y-2">
                  {myTodayAttendanceAssignments.map((asg) => {
                    const oa = openingAttByAssignmentId.get(asg.id) || null;
                    const times = getOpeningSessionTimes(asg.session);
                    const canIn = !oa?.checkInAt;
                    const canOut = Boolean(oa?.checkInAt && !oa?.checkOutAt);
                    const done = Boolean(oa?.checkInAt && oa?.checkOutAt);
                    const busy = attBusyKey === asg.id;

                    const captureGpsThenRun = async (
                      runner: (coords: { lat: number | null; lng: number | null }) => Promise<void>
                    ) => {
                      setAttError(null);
                      setAttBusyKey(asg.id);
                      try {
                        const coords = await new Promise<{ lat: number | null; lng: number | null }>(
                          (resolve) => {
                            if (
                              opening.lat === null ||
                              opening.lng === null ||
                              typeof navigator === 'undefined' ||
                              !navigator.geolocation
                            ) {
                              resolve({ lat: null, lng: null });
                              return;
                            }
                            navigator.geolocation.getCurrentPosition(
                              (pos) =>
                                resolve({
                                  lat: Number(pos.coords.latitude.toFixed(6)),
                                  lng: Number(pos.coords.longitude.toFixed(6)),
                                }),
                              () => resolve({ lat: null, lng: null }),
                              { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
                            );
                          }
                        );
                        if (opening.lat !== null && opening.lng !== null && coords.lat !== null && coords.lng !== null) {
                          const gpsCheck = evaluateGpsRadius({
                            kioskLat: opening.lat,
                            kioskLng: opening.lng,
                            radiusMeters: DEFAULT_OPENING_RADIUS_METERS,
                            userLat: coords.lat,
                            userLng: coords.lng,
                            targetLabel: 'điểm khai trương',
                          });
                          if (gpsCheck.status === 'outside_radius' && gpsCheck.warningMessage) {
                            setAttError(
                              `${gpsCheck.warningMessage}. Nếu đang hỗ trợ từ xa, vui lòng ghi chú rõ hoặc gửi đề xuất bổ sung công.`
                            );
                          }
                        }
                        await runner(coords);
                        setAttNoteInput('');
                      } catch (err) {
                        setAttError(formatActionError(err, 'Không thể ghi nhận chấm công khai trương.'));
                      } finally {
                        setAttBusyKey(null);
                      }
                    };

                    return (
                      <div
                        key={`drawer_att_${asg.id}`}
                        className="p-3 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 font-mono tabular-nums">
                            {sessionLabel(asg.session)} ({times.startTime} – {times.endTime})
                          </div>
                          {oa ? (
                            <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                              Vào: <strong className="text-zinc-800 dark:text-zinc-200">{formatAttClock(oa.checkInAt)}</strong>
                              {oa.checkOutAt && (
                                <> · Ra: <strong className="text-zinc-800 dark:text-zinc-200">{formatAttClock(oa.checkOutAt)}</strong></>
                              )}
                            </div>
                          ) : (
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              Chưa ghi nhận chấm công hôm nay
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {canIn && onCheckInOpeningAssignment && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void captureGpsThenRun((coords) =>
                                  onCheckInOpeningAssignment({
                                    assignmentId: asg.id,
                                    lat: coords.lat,
                                    lng: coords.lng,
                                    note: attNoteInput.trim(),
                                  })
                                )
                              }
                              className="min-h-[38px] px-3.5 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />}
                              <span>Check-in</span>
                            </button>
                          )}
                          {canOut && oa && onCheckOutOpeningAssignment && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void captureGpsThenRun((coords) =>
                                  onCheckOutOpeningAssignment({
                                    attendanceId: oa.id,
                                    lat: coords.lat,
                                    lng: coords.lng,
                                    note: attNoteInput.trim(),
                                  })
                                )
                              }
                              className="min-h-[38px] px-3.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
                              <span>Check-out</span>
                            </button>
                          )}
                          {done && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Đủ công</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

          {/* Assigned Personnel List */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Danh sách nhân sự phân công ({staffGroups.length})
              </h3>
              {canEditOpenings && opening.status === 'active' && hasPending && (
                <button
                  type="button"
                  onClick={() => onRemind(opening.id)}
                  className="min-h-[44px] px-2 text-xs font-medium text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  <span>Nhắc xác nhận</span>
                </button>
              )}
            </div>

            <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-100 dark:divide-zinc-800">
              {staffGroups.map((group) => (
                <div key={group.userId} className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {group.user?.internalName || group.userId}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span>{group.user?.department || 'Nhân sự'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{group.dayCount} ngày tại điểm này</span>
                        {group.needsNoteConfirmation && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-amber-700 dark:text-amber-400">
                              Chờ xác nhận lưu ý mới
                            </span>
                          </>
                        )}
                        {group.hasConfirmedNote && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-emerald-700 dark:text-emerald-400">
                              Đã nắm lưu ý mới
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-medium shrink-0">
                      {group.status === 'confirmed' && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Đã xác nhận</span>
                        </span>
                      )}
                      {group.status === 'pending' && (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Chờ xác nhận</span>
                        </span>
                      )}
                      {group.status === 'busy' && (
                        <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400">
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Báo bận</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[11px] font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                    {group.dateEntries.map((entry) => (
                      <span
                        key={entry.workDate}
                        className={`px-2 py-0.5 rounded border inline-flex items-center gap-1 ${
                          entry.status === 'busy'
                            ? 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-500/40 text-red-800 dark:text-red-200'
                            : entry.status === 'confirmed'
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
                            : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700'
                        }`}
                      >
                        <span>
                          {formatDisplayDate(entry.workDate)} · {entry.sessionsLabel}
                        </span>
                        {entry.attSummary && (
                          <span className="font-mono text-[10px] text-orange-700 dark:text-orange-300">
                            · {entry.attSummary}
                          </span>
                        )}
                        {group.dateEntries.length > 1 && (
                          <span className="font-sans text-[10px] opacity-85">
                            ({entry.status === 'confirmed' ? 'XN' : entry.status === 'busy' ? 'Bận' : 'Chờ'})
                          </span>
                        )}
                      </span>
                    ))}
                  </div>

                  {group.distinctBusyNotes.length > 0 && (
                    <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/35 border border-red-100 dark:border-red-500/35 rounded-lg px-2.5 py-1.5 space-y-0.5">
                      {group.dateEntries.length === 1 ? (
                        <div>Lý do báo bận: {group.distinctBusyNotes[0].note}</div>
                      ) : (
                        group.distinctBusyNotes.map((item) => (
                          <div key={item.workDate} className="tabular-nums">
                            Lý do báo bận ({formatDisplayDate(item.workDate)}): {item.note}
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {group.userConflicts.length > 0 && (
                    <div className="text-xs text-red-700 dark:text-red-400 flex items-start gap-1.5 pt-0.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        Cảnh báo trùng lịch:{' '}
                        {group.userConflicts
                          .map(
                            (c) =>
                              `${formatDisplayDate(c.workDate)} (${sessionLabel(
                                c.openingAId === opening.id ? c.sessionA : c.sessionB
                              )} ↔ ${c.openingAId === opening.id ? c.openingBName : c.openingAName} - ${sessionLabel(
                                c.openingAId === opening.id ? c.sessionB : c.sessionA
                              )})`
                          )
                          .join('; ')}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Contextual Audit History for Managers & Admins */}
          {canViewOpeningHistory && (
            <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden bg-white dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setHistoryExpanded((v) => !v)}
                className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 cursor-pointer touch-manipulation text-left"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <History className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Lịch sử thao tác của lịch này
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    ({openingHistoryLogs.length})
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
                  {historyLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin text-orange-600" />}
                  {historyExpanded ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </div>
              </button>

              {historyExpanded && (
                <div className="border-t border-zinc-200 dark:border-zinc-800">
                  <AuditHistoryTimeline
                    logs={openingHistoryLogs}
                    loading={historyLoading}
                    compact
                    showModuleLabel={false}
                    maxHeightClass="max-h-72"
                    emptyTitle="Chưa có lịch sử thao tác nào cho lịch này"
                    emptyDescription="Mọi thao tác tạo/sửa lịch, nhắc xác nhận và phản hồi tham gia từ giờ trở đi sẽ hiển thị tại đây."
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Manager / Admin Footer Actions */}
        {canEditOpenings && (
          <div className="px-4 sm:px-5 py-3.5 pb-safe border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 space-y-2.5 shrink-0">
            {confirmCancelStep ? (
              <div className="flex items-center justify-between gap-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl px-3.5 py-2.5">
                <span className="text-xs font-medium text-red-800 dark:text-red-200">
                  Xác nhận hủy lịch khai trương này và thông báo cho nhân sự?
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmCancelStep(false)}
                    className="min-h-[44px] px-3 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg cursor-pointer touch-manipulation"
                  >
                    Không
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      setSubmitting(true);
                      try {
                        await onCancelOpening(opening.id);
                        setConfirmCancelStep(false);
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="min-h-[44px] px-3 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer touch-manipulation"
                  >
                    Xác nhận hủy
                  </button>
                </div>
              </div>
            ) : confirmRestoreStep ? (
              <div className="space-y-2.5 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/40 rounded-xl px-3.5 py-3">
                <div className="text-xs font-semibold text-amber-950 dark:text-amber-100">
                  Khôi phục lịch khai trương này về trạng thái hoạt động?
                </div>

                {(restoreConflictsPreview.scheduleConflicts.length > 0 ||
                  restoreConflictsPreview.dayOffConflicts.length > 0) && (
                  <div className="space-y-1.5 text-xs text-red-800 dark:text-red-200 bg-white/80 dark:bg-zinc-900/80 border border-red-200 dark:border-red-500/40 rounded-lg p-2.5 max-h-36 overflow-y-auto">
                    {restoreConflictsPreview.scheduleConflicts.map((c, idx) => (
                      <div key={`rc_${idx}`} className="tabular-nums">
                        • Trùng lịch: <strong>{c.userName}</strong> ngày {formatDisplayDate(c.workDate)} (
                        {sessionLabel(c.chosenSession)} ↔ {c.openingName})
                      </div>
                    ))}
                    {restoreConflictsPreview.dayOffConflicts.map((d, idx) => (
                      <div key={`do_${idx}`} className="tabular-nums">
                        • Trùng lịch off: <strong>{d.userName}</strong> ngày {formatDisplayDate(d.workDate)} (
                        {sessionLabel(d.offSession)}
                        {d.reason ? `: ${d.reason}` : ''})
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmRestoreStep(false)}
                    className="min-h-[44px] px-3 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg cursor-pointer touch-manipulation"
                  >
                    Không
                  </button>
                  <button
                    type="button"
                    disabled={submitting || !onRestoreOpening}
                    onClick={async () => {
                      if (!onRestoreOpening) return;
                      setSubmitting(true);
                      try {
                        await onRestoreOpening(opening.id);
                        setConfirmRestoreStep(false);
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="min-h-[44px] px-3.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer touch-manipulation"
                  >
                    {submitting ? 'Đang khôi phục...' : 'Xác nhận khôi phục'}
                  </button>
                </div>
              </div>
            ) : confirmDeleteStep ? (
              <div className="flex items-center justify-between gap-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl px-3.5 py-2.5">
                <span className="text-xs font-medium text-red-800 dark:text-red-200">
                  Xóa vĩnh viễn sự kiện này khỏi hệ thống?
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteStep(false)}
                    className="min-h-[44px] px-3 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg cursor-pointer touch-manipulation"
                  >
                    Không
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      setSubmitting(true);
                      try {
                        await onDeleteOpening(opening.id);
                        onClose();
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="min-h-[44px] px-3 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer touch-manipulation"
                  >
                    Xóa vĩnh viễn
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {opening.status === 'active' ? (
                    <button
                      type="button"
                      onClick={() => setConfirmCancelStep(true)}
                      className="min-h-[44px] px-3.5 bg-white dark:bg-zinc-900 border border-red-200 dark:border-red-500/40 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-300 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Hủy lịch khai trương</span>
                    </button>
                  ) : (
                    <>
                      {onRestoreOpening && (
                        <button
                          type="button"
                          onClick={() => setConfirmRestoreStep(true)}
                          className="min-h-[44px] px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Khôi phục lịch</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteStep(true)}
                        className="min-h-[44px] px-3.5 bg-white dark:bg-zinc-900 border border-red-200 dark:border-red-500/40 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-300 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Xóa sự kiện</span>
                      </button>
                    </>
                  )}
                </div>

                {opening.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => onEdit(opening)}
                    className="min-h-[44px] px-4 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Chỉnh sửa phân công</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

