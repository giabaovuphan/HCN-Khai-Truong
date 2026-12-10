import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CalendarOff, Check, ChevronDown, ChevronUp, Users, X } from 'lucide-react';
import type {
  Assignment,
  OpeningEvent,
  OpeningPayloadInput,
  StaffDayOff,
  StaffScheduleEntryInput,
  UserProfile,
  WorkSession,
} from '../shared/types';
import {
  collectDayOffConflicts,
  collectSubmissionConflicts,
  evaluateStaffSchedulingStatus,
  formatDisplayDate,
  formatYMD,
  getOpeningLocationMissingInfo,
  isOpeningOverlapExemptRole,
  sessionLabel,
  sessionsOverlap,
  sortSessions,
  sortUniqueDates,
  syncPerDaySessionsMap,
  type DayOffOverlapConflict,
  type ExistingScheduleSlot,
  type SubmissionOverlapConflict,
} from '../utils/scheduleUtils';
import { roleLabel } from '../utils/scheduleUtils';
import { filterOpeningEligibleUsers } from '../utils/takeawayUtils';
import { LocationPicker } from './LocationPicker';
import { MultiDateSelectInput } from './MultiDateSelectInput';
import { ClearableInput, ClearableTextarea } from './ClearableFields';
import { sanitizeSafeHttpUrl } from '../lib/securityUtils';
import { compareUsersByRoleAndVietnameseName } from '../lib/firestoreSyncMappers';

interface OpeningFormDrawerProps {
  isOpen: boolean;
  editingOpening: OpeningEvent | null;
  canSelectPic?: boolean;
  users: UserProfile[];
  allOpenings: OpeningEvent[];
  allAssignments: Assignment[];
  dayOffs?: StaffDayOff[];
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onClose: () => void;
  onSubmit: (payload: OpeningPayloadInput, editingId?: string) => Promise<void>;
}

const SESSION_OPTIONS: { value: WorkSession; label: string }[] = [
  { value: 'morning', label: 'Sáng' },
  { value: 'afternoon', label: 'Chiều' },
  { value: 'evening', label: 'Tối' },
  { value: 'full_day', label: 'Cả ngày' },
];

function toggleSessionInList(current: WorkSession[], clicked: WorkSession): WorkSession[] {
  if (clicked === 'full_day') {
    return current.includes('full_day') ? [] : ['full_day'];
  }
  const withoutFull = current.filter((s) => s !== 'full_day');
  if (withoutFull.includes(clicked)) {
    return sortSessions(withoutFull.filter((s) => s !== clicked));
  }
  return sortSessions([...withoutFull, clicked]);
}

export const OpeningFormDrawer: React.FC<OpeningFormDrawerProps> = ({
  isOpen,
  editingOpening,
  canSelectPic = false,
  users,
  allOpenings,
  allAssignments,
  dayOffs = [],
  apiFetch,
  onClose,
  onSubmit,
}) => {
  const todayYMD = useMemo(() => formatYMD(new Date()), []);

  const [customerName, setCustomerName] = useState('');
  const [locationName, setLocationName] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [mapsUrl, setMapsUrl] = useState('');
  const [selectedDates, setSelectedDates] = useState<string[]>(() => [todayYMD]);
  const [notes, setNotes] = useState('');
  const [picUserId, setPicUserId] = useState('');
  const [defaultSessions, setDefaultSessions] = useState<WorkSession[]>(['morning']);

  // Map<userId, Record<workDate, WorkSession[]>>
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [perDaySessions, setPerDaySessions] = useState<Record<string, Record<string, WorkSession[]>>>({});
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingConflictModal, setPendingConflictModal] = useState<{
    payload: OpeningPayloadInput;
    scheduleConflicts: SubmissionOverlapConflict[];
    dayOffConflicts: DayOffOverlapConflict[];
  } | null>(null);

  const initializedSessionKeyRef = useRef<string | null>(null);
  const allAssignmentsRef = useRef(allAssignments);
  allAssignmentsRef.current = allAssignments;
  const editingOpeningRef = useRef(editingOpening);
  editingOpeningRef.current = editingOpening;
  const defaultSessionsRef = useRef(defaultSessions);
  defaultSessionsRef.current = defaultSessions;

  const assignableUsers = useMemo(
    () => filterOpeningEligibleUsers(users).sort(compareUsersByRoleAndVietnameseName),
    [users]
  );

  const activePicUsers = useMemo(
    () =>
      users
        .filter((u) => u.isActive && u.role === 'owner')
        .sort(compareUsersByRoleAndVietnameseName),
    [users]
  );

  const legacySelectedPic = useMemo(() => {
    if (!picUserId || activePicUsers.some((u) => u.id === picUserId)) return null;
    const matched = users.find((u) => u.id === picUserId);
    const statusSuffix = matched
      ? !matched.isActive
        ? 'Ngưng hoạt động'
        : 'Không còn vai trò Owner'
      : 'Hồ sơ cũ';
    return {
      id: picUserId,
      name: matched?.internalName || editingOpening?.picName || picUserId,
      statusSuffix,
    };
  }, [picUserId, activePicUsers, users, editingOpening?.picName]);

  const dateSequence = useMemo(() => sortUniqueDates(selectedDates), [selectedDates]);

  useEffect(() => {
    if (!isOpen) {
      initializedSessionKeyRef.current = null;
      return;
    }

    const activeEditing = editingOpeningRef.current;
    const sessionKey = activeEditing ? `edit:${activeEditing.id}` : 'create';
    if (initializedSessionKeyRef.current === sessionKey) {
      return;
    }
    initializedSessionKeyRef.current = sessionKey;
    setError(null);
    setPendingConflictModal(null);

    if (activeEditing) {
      setCustomerName(activeEditing.customerName);
      setLocationName(activeEditing.locationName);
      setAddress(activeEditing.address);
      setLat(activeEditing.lat);
      setLng(activeEditing.lng);
      setMapsUrl(activeEditing.mapsUrl);
      setNotes(activeEditing.notes);
      setPicUserId(activeEditing.picUserId || '');

      const opAssignments = allAssignmentsRef.current.filter(
        (a) => a.openingId === activeEditing.id
      );
      const eligibleIds = new Set(filterOpeningEligibleUsers(users).map((u) => u.id));
      const staffIds = Array.from(new Set(opAssignments.map((a) => a.userId))).filter((uid) =>
        eligibleIds.has(uid)
      );
      setSelectedStaffIds(staffIds);

      const assignedDates = sortUniqueDates(opAssignments.map((a) => a.workDate));
      const dates =
        assignedDates.length > 0
          ? assignedDates
          : sortUniqueDates([activeEditing.startDate]);
      setSelectedDates(dates);

      const map: Record<string, Record<string, WorkSession[]>> = {};
      for (const uid of staffIds) {
        map[uid] = {};
        for (const d of dates) {
          const daySessions = sortSessions(
            opAssignments
              .filter((a) => a.userId === uid && a.workDate === d)
              .map((a) => a.session)
          );
          map[uid][d] = daySessions;
        }
      }
      setPerDaySessions(map);
      setExpandedUserId(staffIds[0] || null);
    } else {
      setCustomerName('');
      setLocationName('');
      setAddress('');
      setLat(null);
      setLng(null);
      setMapsUrl('');
      setSelectedDates([todayYMD]);
      setNotes('');
      setPicUserId('');
      setDefaultSessions(['morning']);
      setSelectedStaffIds([]);
      setPerDaySessions({});
      setExpandedUserId(null);
    }
  }, [isOpen, editingOpening?.id, todayYMD]);

  // Synchronize perDaySessions when dateSequence or selected staff changes, preserving all chosen shifts
  useEffect(() => {
    if (!isOpen || dateSequence.length === 0) return;
    setPerDaySessions((prev) =>
      syncPerDaySessionsMap(prev, selectedStaffIds, dateSequence, defaultSessionsRef.current)
    );
  }, [dateSequence, selectedStaffIds, isOpen]);

  // Clear pending confirmation pop-up if schedule selection changes
  useEffect(() => {
    setPendingConflictModal(null);
  }, [selectedStaffIds, perDaySessions, defaultSessions, selectedDates]);

  const emptyDateMap = useMemo(() => new Map<string, ExistingScheduleSlot[]>(), []);
  const emptyDayOffMap = useMemo(() => new Map<string, StaffDayOff[]>(), []);

  // Index other active opening assignments by user -> date
  const otherActiveAssignmentsByUser = useMemo(() => {
    const activeOpeningMap = new Map(
      allOpenings
        .filter((o) => o.status === 'active' && o.id !== editingOpening?.id)
        .map((o) => [o.id, o])
    );
    const byUser = new Map<string, Map<string, ExistingScheduleSlot[]>>();
    for (const a of allAssignments) {
      const op = activeOpeningMap.get(a.openingId);
      if (!op) continue;
      let userDates = byUser.get(a.userId);
      if (!userDates) {
        userDates = new Map<string, ExistingScheduleSlot[]>();
        byUser.set(a.userId, userDates);
      }
      const arr = userDates.get(a.workDate) || [];
      arr.push({
        openingId: op.id,
        openingName: `${op.customerName} (${op.locationName})`,
        workDate: a.workDate,
        session: a.session,
      });
      userDates.set(a.workDate, arr);
    }
    return byUser;
  }, [allOpenings, allAssignments, editingOpening?.id]);

  // Index staff day-offs by user -> date
  const dayOffsByUserDate = useMemo(() => {
    const byUser = new Map<string, Map<string, StaffDayOff[]>>();
    for (const off of dayOffs) {
      let userDates = byUser.get(off.userId);
      if (!userDates) {
        userDates = new Map<string, StaffDayOff[]>();
        byUser.set(off.userId, userDates);
      }
      const arr = userDates.get(off.workDate) || [];
      arr.push(off);
      userDates.set(off.workDate, arr);
    }
    return byUser;
  }, [dayOffs]);

  function toggleStaffSelection(uid: string) {
    const isSelected = selectedStaffIds.includes(uid);
    const nextSelected = isSelected
      ? selectedStaffIds.filter((id) => id !== uid)
      : [...selectedStaffIds, uid];

    setSelectedStaffIds(nextSelected);
    if (!isSelected) {
      setPerDaySessions((curr) =>
        syncPerDaySessionsMap(curr, [uid], dateSequence, defaultSessions)
      );
      setExpandedUserId((curr) => curr || uid);
    }
  }

  function handleToggleDefaultSession(clicked: WorkSession) {
    setDefaultSessions((prev) => {
      const next = toggleSessionInList(prev, clicked);
      return next.length === 0 ? ['full_day'] : next;
    });
  }

  function toggleDaySessionForStaff(uid: string, date: string, clicked: WorkSession) {
    setPerDaySessions((prev) => {
      const current = prev[uid]?.[date] || [];
      return {
        ...prev,
        [uid]: {
          ...(prev[uid] || {}),
          [date]: toggleSessionInList(current, clicked),
        },
      };
    });
  }

  function setDayOffForStaff(uid: string, date: string) {
    setPerDaySessions((prev) => ({
      ...prev,
      [uid]: {
        ...(prev[uid] || {}),
        [date]: [],
      },
    }));
  }

  function applySessionsToAllDaysForStaff(uid: string, sessions: WorkSession[]) {
    setPerDaySessions((prev) => {
      const nextDays: Record<string, WorkSession[]> = { ...(prev[uid] || {}) };
      for (const d of dateSequence) {
        nextDays[d] = sortSessions(sessions);
      }
      return { ...prev, [uid]: nextDays };
    });
  }

  async function executeSaveOpening(payload: OpeningPayloadInput) {
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(payload, editingOpening?.id);
      setPendingConflictModal(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu lịch khai trương.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!customerName.trim()) {
      setError('Vui lòng nhập Tên khách hàng.');
      return;
    }
    const sortedDates = sortUniqueDates(selectedDates);
    if (sortedDates.length === 0) {
      setError('Vui lòng chọn ít nhất 1 ngày khai trương.');
      return;
    }

    const staffSchedule: StaffScheduleEntryInput[] = [];
    for (const uid of selectedStaffIds) {
      const userMap = perDaySessions[uid] || {};
      for (const d of sortedDates) {
        const daySessions = userMap[d] !== undefined ? userMap[d] : defaultSessions;
        for (const s of daySessions) {
          staffSchedule.push({ userId: uid, workDate: d, session: s });
        }
      }
    }

    if (staffSchedule.length === 0) {
      setError('Vui lòng chọn ít nhất 1 nhân sự và ít nhất 1 buổi phân công.');
      return;
    }

    const payload: OpeningPayloadInput = {
      customerName: customerName.trim(),
      locationName: locationName.trim() || customerName.trim(),
      address: address.trim(),
      lat,
      lng,
      mapsUrl: sanitizeSafeHttpUrl(mapsUrl),
      startDate: sortedDates[0],
      endDate: sortedDates[sortedDates.length - 1],
      notes: notes.trim(),
      ...(canSelectPic ? { picUserId } : {}),
      staffSchedule,
    };

    const submissionConflicts = collectSubmissionConflicts({
      staffSchedule,
      allOpenings,
      allAssignments,
      users,
      excludeOpeningId: editingOpening?.id,
    });

    const dayOffConflicts = collectDayOffConflicts({
      staffSchedule,
      dayOffs,
      users,
    });

    if (submissionConflicts.length > 0 || dayOffConflicts.length > 0) {
      setPendingConflictModal({
        payload,
        scheduleConflicts: submissionConflicts,
        dayOffConflicts,
      });
      return;
    }

    await executeSaveOpening(payload);
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-zinc-950/55 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl bg-white dark:bg-zinc-900 h-[100dvh] flex flex-col border-l border-zinc-200 dark:border-zinc-800 shadow-xl">
        <div className="relative z-10 bg-zinc-950 dark:bg-[#232427] text-white border-b border-zinc-800 pt-safe shrink-0">
          <div className="px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white dark:text-zinc-100 truncate">
                {editingOpening ? 'Cập nhật lịch khai trương' : 'Tạo mới yêu cầu khai trương'}
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5 line-clamp-1">
                Chọn từng ngày riêng lẻ, nhiều buổi và định vị bản đồ
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng biểu mẫu"
              className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl hover:bg-zinc-900 active:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer shrink-0 touch-manipulation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleFormSubmit} className="relative z-0 flex-1 overflow-y-auto px-4 sm:px-5 py-4 sm:py-5 space-y-5">
          {/* Customer & Store Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Tên khách hàng <span className="text-red-600">*</span>
              </label>
              <ClearableInput
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                onClear={() => setCustomerName('')}
                clearButtonLabel="Xóa tên khách hàng"
                placeholder="Ví dụ: Hương Cao Nguyên, WinMart..."
                className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Tên điểm khai trương / Chi nhánh
              </label>
              <ClearableInput
                type="text"
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                onClear={() => setLocationName('')}
                clearButtonLabel="Xóa tên điểm khai trương"
                placeholder="Ví dụ: Kiosk HCN Thảo Điền"
                className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600"
              />
            </div>
          </div>

          {/* Person in Charge (PIC) - Owner candidates only */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="opening-pic-select"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Người phụ trách (PIC)
              </label>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {canSelectPic ? 'Chọn từ vai trò Owner đang hoạt động' : 'Chỉ tài khoản có quyền tạo/sửa lịch được chọn'}
              </span>
            </div>
            <select
              id="opening-pic-select"
              value={picUserId}
              disabled={!canSelectPic || submitting}
              onChange={(e) => setPicUserId(e.target.value)}
              className="w-full min-h-[44px] h-11 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600 disabled:bg-zinc-100 disabled:dark:bg-zinc-900 disabled:text-zinc-500 disabled:dark:text-zinc-400 disabled:cursor-not-allowed"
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
          </div>

          {/* Location Picker (optional on initial schedule; warn clearly when incomplete) */}
          <div className="space-y-2.5">
            {(() => {
              const locInfo = getOpeningLocationMissingInfo({ address, lat, lng });
              if (!locInfo.isMissingLocation) return null;
              return (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-500/40 bg-amber-50/75 dark:bg-amber-950/35 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="font-semibold">{locInfo.summaryLabel}</strong>
                    {' — '}Bạn vẫn có thể lưu lịch trước và bổ sung vị trí sau; thẻ lịch trình sẽ hiển thị nhắc nhở.
                  </span>
                </div>
              );
            })()}
            <LocationPicker
              address={address}
              lat={lat}
              lng={lng}
              mapsUrl={mapsUrl}
              addressRequired={false}
              apiFetch={apiFetch}
              onChange={(next) => {
                if (next.address !== undefined) setAddress(next.address);
                if (next.lat !== undefined) setLat(next.lat);
                if (next.lng !== undefined) setLng(next.lng);
                if (next.mapsUrl !== undefined) setMapsUrl(next.mapsUrl);
              }}
            />
          </div>

          {/* Discrete Dates & Multi-Session Default */}
          <div className="p-4 bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums">
                Ngày khai trương đã chọn ({dateSequence.length} ngày)
              </span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">Có thể tích nhiều buổi mỗi ngày</span>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Chọn từng ngày riêng lẻ trên lịch rồi bấm Lưu
              </label>
              <MultiDateSelectInput
                selectedDates={selectedDates}
                onChange={(nextDates) => setSelectedDates(nextDates)}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                Buổi mặc định khi thêm nhân sự
              </label>
              <div className="flex flex-wrap gap-1.5">
                {SESSION_OPTIONS.map((opt) => {
                  const active = defaultSessions.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleToggleDefaultSession(opt.value)}
                      className={`h-9 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-orange-600 border-orange-600 text-white'
                          : 'bg-white dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Multi-select Personnel with per-day multi-session chips, conflict check & day-off alerts */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                <span>Nhân viên cần phân công ({selectedStaffIds.length} đã chọn)</span>
              </label>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Hỗ trợ chọn nhiều Quản lý & Nhân viên</span>
            </div>

            <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-100 dark:divide-zinc-800 max-h-96 overflow-y-auto">
              {assignableUsers.map((u) => {
                const isSelected = selectedStaffIds.includes(u.id);
                const isOwnerOverlapExempt = isOpeningOverlapExemptRole(u.role);
                const userExistingByDate = otherActiveAssignmentsByUser.get(u.id) || emptyDateMap;
                const userDayOffByDate = dayOffsByUserDate.get(u.id) || emptyDayOffMap;
                const { sameSessionConflicts, otherSchedules } = evaluateStaffSchedulingStatus({
                  isSelected,
                  dateSequence,
                  chosenSessionsByDate: perDaySessions[u.id],
                  defaultSessions,
                  existingByDate: userExistingByDate,
                  skipSameSessionConflicts: isOwnerOverlapExempt,
                });

                const dayOffsInRange: StaffDayOff[] = [];
                const dayOffOverlaps: Array<{ workDate: string; offSession: WorkSession; reason: string }> = [];
                for (const d of dateSequence) {
                  const offs = userDayOffByDate.get(d) || [];
                  for (const off of offs) {
                    dayOffsInRange.push(off);
                    if (isSelected) {
                      const chosen =
                        perDaySessions[u.id] && perDaySessions[u.id][d] !== undefined
                          ? perDaySessions[u.id][d]
                          : defaultSessions;
                      if (chosen.some((c) => sessionsOverlap(c, off.session))) {
                        dayOffOverlaps.push({
                          workDate: d,
                          offSession: off.session,
                          reason: off.reason,
                        });
                      }
                    }
                  }
                }

                const isExpanded = isSelected && expandedUserId === u.id;
                const activeDayCount = isSelected
                  ? dateSequence.filter((d) => (perDaySessions[u.id]?.[d] ?? defaultSessions).length > 0).length
                  : 0;
                const reminderSummary = otherSchedules
                  .slice(0, 2)
                  .map(
                    (s) =>
                      `${formatDisplayDate(s.workDate)} (${sessionLabel(s.session)} · ${s.openingName})`
                  )
                  .join('; ');
                const dayOffSummary = dayOffsInRange
                  .slice(0, 2)
                  .map(
                    (off) =>
                      `${formatDisplayDate(off.workDate)} (${sessionLabel(off.session)}${
                        off.reason ? ` · ${off.reason}` : ''
                      })`
                  )
                  .join('; ');

                return (
                  <div
                    key={u.id}
                    className={
                      isSelected
                        ? 'bg-orange-50/40 dark:bg-orange-950/20'
                        : dayOffsInRange.length > 0
                        ? 'bg-rose-50/35 dark:bg-rose-950/15'
                        : 'bg-white dark:bg-zinc-900'
                    }
                  >
                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleStaffSelection(u.id)}
                        className="flex items-start gap-3 text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <div
                          className={`w-5 h-5 mt-0.5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-orange-600 border-orange-600 text-white'
                              : 'border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-950'
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5" />}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                            {u.internalName}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                            <span className="truncate">{u.department || 'Nhân sự'}</span>
                          </div>
                          {dayOffsInRange.length > 0 && (
                            <div className="mt-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-400 leading-snug flex items-start gap-1">
                              <CalendarOff className="w-3 h-3 shrink-0 mt-0.5" />
                              <span className="line-clamp-2">
                                Đã báo lịch off: {dayOffSummary}
                                {dayOffsInRange.length > 2 ? ` (+${dayOffsInRange.length - 2} ngày)` : ''}
                              </span>
                            </div>
                          )}
                          {otherSchedules.length > 0 && (
                            <div className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-400 leading-snug line-clamp-2">
                              {isSelected
                                ? isOwnerOverlapExempt
                                  ? 'Đã có lịch khác (miễn báo trùng Owner): '
                                  : 'Đã có lịch khác buổi: '
                                : 'Đã có lịch khai trương: '}
                              {reminderSummary}
                              {otherSchedules.length > 2 ? ` (+${otherSchedules.length - 2} lịch)` : ''}
                            </div>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        {isSelected && dayOffOverlaps.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                            <CalendarOff className="w-3.5 h-3.5" />
                            <span>Trùng off ({dayOffOverlaps.length})</span>
                          </span>
                        )}
                        {isSelected && sameSessionConflicts.length > 0 && (
                          <span
                            title={sameSessionConflicts
                              .map(
                                (c) =>
                                  `${formatDisplayDate(c.workDate)} (${sessionLabel(c.chosenSession)} ↔ ${sessionLabel(c.existingSession)}): ${c.openingName}`
                              )
                              .join('\n')}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700 dark:text-red-400"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Trùng {sameSessionConflicts.length} buổi</span>
                          </span>
                        )}
                        {isSelected && (
                          <button
                            type="button"
                            onClick={() => setExpandedUserId(isExpanded ? null : u.id)}
                            className="h-8 px-2.5 text-xs font-medium text-orange-700 dark:text-orange-300 bg-white dark:bg-zinc-900 border border-orange-200 dark:border-orange-800 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span className="tabular-nums">{activeDayCount} ngày</span>
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        )}
                      </div>
                    </div>

                    {isSelected && sameSessionConflicts.length > 0 && (
                      <div className="px-11 pb-2 text-[11px] text-red-700 dark:text-red-400">
                        {sameSessionConflicts.slice(0, 3).map((c, idx) => (
                          <div key={idx}>
                            • Trùng buổi {formatDisplayDate(c.workDate)} ({sessionLabel(c.chosenSession)} ↔ {sessionLabel(c.existingSession)}): {c.openingName}
                          </div>
                        ))}
                        {sameSessionConflicts.length > 3 && (
                          <div>• Và {sameSessionConflicts.length - 3} buổi trùng khác...</div>
                        )}
                      </div>
                    )}

                    {isExpanded && (
                      <div className="px-3.5 pb-3 pt-2 border-t border-zinc-100 dark:border-zinc-800 bg-white/90 dark:bg-zinc-950/60 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-600 dark:text-zinc-400">
                          <span>Chọn nhiều buổi cho từng ngày:</span>
                          <div className="flex flex-wrap items-center gap-1">
                            {SESSION_OPTIONS.map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => applySessionsToAllDaysForStaff(u.id, [opt.value])}
                                className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] text-zinc-700 dark:text-zinc-300 cursor-pointer"
                              >
                                Tất cả: {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          {dateSequence.map((d) => {
                            const cur = perDaySessions[u.id]?.[d] || [];
                            const isOff = cur.length === 0;
                            const dayExisting = userExistingByDate.get(d) || [];
                            const dayOffList = userDayOffByDate.get(d) || [];
                            const dayOverlaps =
                              !isOwnerOverlapExempt &&
                              dayExisting.some((item) =>
                                cur.some((chosen) => sessionsOverlap(chosen, item.session))
                              );
                            const dayOffOverlapsCur = dayOffList.some((off) =>
                              cur.some((chosen) => sessionsOverlap(chosen, off.session))
                            );
                            return (
                              <div
                                key={d}
                                className={`px-2.5 py-2 rounded-lg border bg-white dark:bg-zinc-900 space-y-1.5 ${
                                  dayOverlaps || dayOffOverlapsCur
                                    ? 'border-red-300 dark:border-red-800'
                                    : dayOffList.length > 0
                                    ? 'border-rose-200 dark:border-rose-900'
                                    : 'border-zinc-200 dark:border-zinc-800'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-xs font-mono font-medium tabular-nums text-zinc-800 dark:text-zinc-200 min-w-[54px]">
                                    {formatDisplayDate(d)}
                                  </span>
                                  <div className="flex flex-wrap items-center gap-1">
                                    {SESSION_OPTIONS.map((opt) => {
                                      const active = cur.includes(opt.value);
                                      return (
                                        <button
                                          key={opt.value}
                                          type="button"
                                          onClick={() => toggleDaySessionForStaff(u.id, d, opt.value)}
                                          className={`h-7 px-2 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                                            active
                                              ? 'bg-orange-600 border-orange-600 text-white'
                                              : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                          }`}
                                        >
                                          {opt.label}
                                        </button>
                                      );
                                    })}
                                    <button
                                      type="button"
                                      onClick={() => setDayOffForStaff(u.id, d)}
                                      className={`h-7 px-2 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                                        isOff
                                          ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100 text-white dark:text-zinc-900'
                                          : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                      }`}
                                    >
                                      Nghỉ
                                    </button>
                                  </div>
                                </div>
                                {dayOffList.length > 0 && (
                                  <div className="text-[11px] leading-snug text-rose-700 dark:text-rose-400 font-medium">
                                    Lịch off đã báo:{' '}
                                    {dayOffList
                                      .map(
                                        (off) =>
                                          `${sessionLabel(off.session)}${off.reason ? ` (${off.reason})` : ''}`
                                      )
                                      .join(', ')}
                                  </div>
                                )}
                                {dayExisting.length > 0 && (
                                  <div
                                    className={`text-[11px] leading-snug ${
                                      dayOverlaps
                                        ? 'text-red-700 dark:text-red-400'
                                        : 'text-amber-700 dark:text-amber-400'
                                    }`}
                                  >
                                    {dayOverlaps
                                      ? 'Trùng lịch tại: '
                                      : isOwnerOverlapExempt
                                      ? 'Đã có lịch (miễn báo trùng Owner): '
                                      : 'Đã có lịch khác buổi: '}
                                    {dayExisting
                                      .map((item) => `${sessionLabel(item.session)} (${item.openingName})`)
                                      .join(', ')}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Ghi chú cho nhân sự (không bắt buộc)
            </label>
            <ClearableTextarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onClear={() => setNotes('')}
              clearButtonLabel="Xóa ghi chú"
              placeholder="Ví dụ: Có mặt lúc 7h30, mang theo đồng phục, gửi xe tại hầm B1..."
              className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600"
            />
          </div>

          {error && (
            <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl px-3.5 py-2.5">
              {error}
            </div>
          )}
        </form>

        <div className="relative z-10 px-4 sm:px-5 py-3 sm:py-3.5 pb-safe border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 shrink-0">
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-semibold rounded-xl cursor-pointer touch-manipulation"
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleFormSubmit}
              className="min-h-[44px] px-5 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-xs font-semibold rounded-xl cursor-pointer touch-manipulation"
            >
              {submitting
                ? 'Đang lưu & đồng bộ...'
                : editingOpening
                ? 'Lưu thay đổi'
                : 'Tạo lịch & Gửi thông báo'}
            </button>
          </div>
        </div>
      </div>

      {/* Confirmation Pop-up Modal when selecting staff with registered day-offs or overlapping schedules */}
      {pendingConflictModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hcn-conflict-modal-title"
          className="fixed inset-0 z-[60] bg-zinc-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-4 py-3 bg-rose-600 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <h3 id="hcn-conflict-modal-title" className="text-xs sm:text-sm font-bold truncate">
                  {pendingConflictModal.dayOffConflicts.length > 0 &&
                  pendingConflictModal.scheduleConflicts.length > 0
                    ? 'Xác nhận phân công: Trùng lịch off & lịch khai trương'
                    : pendingConflictModal.dayOffConflicts.length > 0
                    ? 'Xác nhận: Nhân sự đã báo lịch off vào ngày này'
                    : 'Xác nhận: Phát hiện ca trùng buổi tại điểm khác'}
                </h3>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setPendingConflictModal(null)}
                aria-label="Đóng hộp thoại xác nhận"
                className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl hover:bg-white/15 flex items-center justify-center text-white cursor-pointer shrink-0 touch-manipulation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3.5 max-h-[65dvh] overflow-y-auto">
              {pendingConflictModal.dayOffConflicts.length > 0 && (
                <div className="bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900 rounded-xl p-3 space-y-1.5">
                  <div className="text-xs font-semibold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                    <CalendarOff className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Nhân sự đang có lịch off ({pendingConflictModal.dayOffConflicts.length} ca trùng):
                    </span>
                  </div>
                  <div className="space-y-1 text-xs text-rose-800 dark:text-rose-300">
                    {pendingConflictModal.dayOffConflicts.slice(0, 6).map((c, idx) => (
                      <div key={idx}>
                        • <strong>{c.userName}</strong> · ngày{' '}
                        <span className="font-mono tabular-nums">{formatDisplayDate(c.workDate)}</span> (Xếp{' '}
                        {sessionLabel(c.chosenSession)} ↔ Off {sessionLabel(c.offSession)}
                        {c.reason ? ` — "${c.reason}"` : ''})
                      </div>
                    ))}
                    {pendingConflictModal.dayOffConflicts.length > 6 && (
                      <div>• Và {pendingConflictModal.dayOffConflicts.length - 6} ca trùng lịch off khác...</div>
                    )}
                  </div>
                </div>
              )}

              {pendingConflictModal.scheduleConflicts.length > 0 && (
                <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900 rounded-xl p-3 space-y-1.5">
                  <div className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    Trùng buổi với điểm khai trương khác ({pendingConflictModal.scheduleConflicts.length} ca):
                  </div>
                  <div className="space-y-1 text-xs text-amber-800 dark:text-amber-300">
                    {pendingConflictModal.scheduleConflicts.slice(0, 6).map((c, idx) => (
                      <div key={idx}>
                        • <strong>{c.userName}</strong> ·{' '}
                        <span className="font-mono tabular-nums">{formatDisplayDate(c.workDate)}</span> (
                        {sessionLabel(c.chosenSession)} ↔ {sessionLabel(c.existingSession)}): {c.openingName}
                      </div>
                    ))}
                    {pendingConflictModal.scheduleConflicts.length > 6 && (
                      <div>
                        • Và {pendingConflictModal.scheduleConflicts.length - 6} ca trùng buổi khác...
                      </div>
                    )}
                  </div>
                </div>
              )}

              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Bạn có chắc chắn muốn tiếp tục lưu lịch khai trương với danh sách nhân sự này không?
              </p>
            </div>

            <div className="px-4 sm:px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setPendingConflictModal(null)}
                className="min-h-[44px] px-4 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-semibold rounded-xl cursor-pointer touch-manipulation"
              >
                Quay lại chọn lại
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => executeSaveOpening(pendingConflictModal.payload)}
                className="min-h-[44px] px-4 bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 text-white text-xs font-semibold rounded-xl cursor-pointer touch-manipulation"
              >
                {submitting ? 'Đang lưu...' : 'Vẫn xác nhận xếp lịch'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
