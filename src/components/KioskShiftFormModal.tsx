import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  Clock,
  Loader2,
  Lock,
  Search,
  Sparkles,
  Store,
  Users,
  X,
} from 'lucide-react';
import type {
  Assignment,
  KioskShift,
  KioskShiftPayloadInput,
  OpeningEvent,
  PayrollPeriod,
  ShiftAvailabilityDoc,
  ShiftCatalogItem,
  StaffDayOff,
  TakeawayKiosk,
  UserProfile,
} from '../shared/types';
import { isDateInLockedPayrollPeriod } from '../lib/firestoreValidation';
import { formatFullDisplayDate, formatYMD } from '../utils/scheduleUtils';
import {
  collectKioskShiftConflicts,
  filterStaffForKioskShift,
} from '../utils/takeawayUtils';
import { ClearableInput } from './ClearableFields';
import { MultiDateSelectInput } from './MultiDateSelectInput';
import {
  compareUsersByRoleAndVietnameseName,
  sortTakeawayKiosksList,
} from '../lib/firestoreSyncMappers';
import { rankStaffByShiftAvailability } from '../utils/availabilityScheduleUtils';

interface KioskShiftFormModalProps {
  isOpen: boolean;
  kiosks: TakeawayKiosk[];
  shiftCatalogs?: ShiftCatalogItem[];
  users: UserProfile[];
  existingShifts: KioskShift[];
  openings: OpeningEvent[];
  assignments: Assignment[];
  dayOffs: StaffDayOff[];
  payrollPeriods?: PayrollPeriod[];
  shiftAvailabilities?: ShiftAvailabilityDoc[];
  defaultKioskId?: string | null;
  defaultWorkDate?: string | null;
  defaultShiftTemplateId?: string | null;
  onClose: () => void;
  onSubmit: (payload: KioskShiftPayloadInput) => Promise<void>;
}

export const KioskShiftFormModal: React.FC<KioskShiftFormModalProps> = ({
  isOpen,
  kiosks,
  shiftCatalogs = [],
  users,
  existingShifts,
  openings,
  assignments,
  dayOffs,
  payrollPeriods = [],
  shiftAvailabilities = [],
  defaultKioskId,
  defaultWorkDate,
  defaultShiftTemplateId,
  onClose,
  onSubmit,
}) => {
  const activeKiosks = useMemo(
    () => sortTakeawayKiosksList(kiosks.filter((k) => k.isActive)),
    [kiosks]
  );
  const activeUsers = useMemo(
    () =>
      users
        .filter((u) => u.isActive)
        .sort(compareUsersByRoleAndVietnameseName),
    [users]
  );

  const [kioskId, setKioskId] = useState<string>('');
  const [workDates, setWorkDates] = useState<string[]>(() => [formatYMD(new Date())]);
  const [shiftTemplateId, setShiftTemplateId] = useState<string>('');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [staffSearch, setStaffSearch] = useState('');
  const [onlyAvailableFilter, setOnlyAvailableFilter] = useState(false);
  const [includeOtherStoreStaff, setIncludeOtherStoreStaff] = useState(false);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const preferredKiosk =
      (defaultKioskId && activeKiosks.find((k) => k.id === defaultKioskId)) ||
      activeKiosks[0] ||
      kiosks[0] ||
      null;
    setKioskId(preferredKiosk?.id || '');
    setShiftTemplateId(
      (defaultShiftTemplateId &&
        preferredKiosk?.shiftTemplates.some((t) => t.id === defaultShiftTemplateId)
        ? defaultShiftTemplateId
        : defaultShiftTemplateId || preferredKiosk?.shiftTemplates[0]?.id) || ''
    );
    setWorkDates(defaultWorkDate ? [defaultWorkDate] : [formatYMD(new Date())]);
    setSelectedUserIds([]);
    setStaffSearch('');
    setOnlyAvailableFilter(false);
    setIncludeOtherStoreStaff(false);
    setNotes('');
    setError(null);
    setSaving(false);
  }, [isOpen, defaultKioskId, defaultWorkDate, defaultShiftTemplateId, activeKiosks, kiosks]);

  const selectedKiosk = useMemo(
    () => kiosks.find((k) => k.id === kioskId) || null,
    [kiosks, kioskId]
  );

  const activeCatalogShifts = useMemo(
    () => shiftCatalogs.filter((sc) => sc.isActive),
    [shiftCatalogs]
  );

  const availableTemplates = useMemo(() => {
    const kioskTpls = (selectedKiosk?.shiftTemplates || []).map((t) => ({
      ...t,
      source: 'kiosk' as const,
    }));
    const existingSigs = new Set(
      kioskTpls.map(
        (t) => `${t.name.trim().toLowerCase()}__${t.startTime}__${t.endTime}`
      )
    );
    const catalogExtras = activeCatalogShifts
      .filter(
        (sc) =>
          !kioskTpls.some((t) => t.id === sc.id) &&
          !existingSigs.has(`${sc.name.trim().toLowerCase()}__${sc.startTime}__${sc.endTime}`)
      )
      .map((sc) => ({
        id: sc.id,
        name: sc.name,
        startTime: sc.startTime,
        endTime: sc.endTime,
        earlyCheckInMinutes: sc.earlyCheckInMinutes,
        lateGraceMinutes: sc.lateGraceMinutes,
        source: 'catalog' as const,
      }));
    return [...kioskTpls, ...catalogExtras];
  }, [selectedKiosk, activeCatalogShifts]);

  useEffect(() => {
    if (!selectedKiosk) return;
    if (!availableTemplates.some((t) => t.id === shiftTemplateId)) {
      setShiftTemplateId(availableTemplates[0]?.id || '');
    }
  }, [selectedKiosk, availableTemplates, shiftTemplateId]);

  const selectedTemplate = useMemo(
    () =>
      availableTemplates.find((t) => t.id === shiftTemplateId) ||
      availableTemplates[0] ||
      null,
    [availableTemplates, shiftTemplateId]
  );

  const scopedUsers = useMemo(
    () =>
      filterStaffForKioskShift({
        users: activeUsers,
        kioskStoreId: selectedKiosk?.storeId,
        includeOtherStores: includeOtherStoreStaff,
        retainedUserIds: selectedUserIds,
      }),
    [activeUsers, selectedKiosk?.storeId, includeOtherStoreStaff, selectedUserIds]
  );

  const filteredUsers = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    if (!q) return scopedUsers;
    return scopedUsers.filter(
      (u) =>
        u.internalName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
    );
  }, [scopedUsers, staffSearch]);

  const dayOffUserIdsForDates = useMemo(() => {
    const dateSet = new Set(workDates);
    const ids = new Set<string>();
    for (const d of dayOffs) {
      if (dateSet.has(d.workDate)) ids.add(d.userId);
    }
    return ids;
  }, [dayOffs, workDates]);

  const rankedCandidates = useMemo(
    () =>
      rankStaffByShiftAvailability({
        candidates: filteredUsers,
        availabilities: shiftAvailabilities,
        kioskId: selectedKiosk?.id || '',
        workDates,
        shiftTemplateId: selectedTemplate?.id || '',
        dayOffUserIds: dayOffUserIdsForDates,
      }),
    [
      filteredUsers,
      shiftAvailabilities,
      selectedKiosk?.id,
      workDates,
      selectedTemplate?.id,
      dayOffUserIdsForDates,
    ]
  );

  const availableCandidatesCount = useMemo(
    () =>
      rankedCandidates.filter((c) => c.tier === 'preferred' || c.tier === 'available').length,
    [rankedCandidates]
  );

  const visibleCandidates = useMemo(() => {
    if (!onlyAvailableFilter) return rankedCandidates;
    return rankedCandidates.filter(
      (c) =>
        c.tier === 'preferred' ||
        c.tier === 'available' ||
        selectedUserIds.includes(c.user.id)
    );
  }, [rankedCandidates, onlyAvailableFilter, selectedUserIds]);

  const conflicts = useMemo(() => {
    if (!selectedKiosk || !selectedTemplate || selectedUserIds.length === 0 || workDates.length === 0) {
      return [];
    }
    return collectKioskShiftConflicts({
      targetUserIds: selectedUserIds,
      targetWorkDates: workDates,
      template: selectedTemplate,
      targetKioskId: selectedKiosk.id,
      users: activeUsers,
      kiosks,
      existingShifts,
      openings,
      assignments,
      dayOffs,
    });
  }, [
    selectedKiosk,
    selectedTemplate,
    selectedUserIds,
    workDates,
    activeUsers,
    kiosks,
    existingShifts,
    openings,
    assignments,
    dayOffs,
  ]);

  const lockedWorkDates = useMemo(() => {
    if (!selectedKiosk || payrollPeriods.length === 0) return [];
    return workDates.filter(
      (d) =>
        isDateInLockedPayrollPeriod({
          periods: payrollPeriods,
          workDate: d,
          storeId: selectedKiosk.storeId,
          kioskId: selectedKiosk.id,
          kiosks,
        }).locked
    );
  }, [selectedKiosk, payrollPeriods, workDates, kiosks]);

  if (!isOpen) return null;

  function toggleUser(userId: string) {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!kioskId) {
      setError('Vui lòng chọn quầy Takeaway.');
      return;
    }
    if (!shiftTemplateId) {
      setError('Quầy này chưa có khung ca làm việc.');
      return;
    }
    if (workDates.length === 0) {
      setError('Vui lòng chọn ít nhất 1 ngày làm việc.');
      return;
    }
    if (lockedWorkDates.length > 0) {
      setError(
        `Kỳ lương tháng của ngày ${lockedWorkDates.map(formatFullDisplayDate).join(', ')} đã chốt chính thức, không thể xếp thêm ca mới.`
      );
      return;
    }
    if (selectedUserIds.length === 0) {
      setError('Vui lòng chọn ít nhất 1 nhân viên để xếp ca.');
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        kioskId,
        userIds: selectedUserIds,
        workDates,
        shiftTemplateId,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xếp ca làm việc.');
    } finally {
      setSaving(false);
    }
  }

  const totalShiftsToCreate = workDates.length * selectedUserIds.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="kiosk-shift-modal-title"
      className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 bg-zinc-950 dark:bg-[#232427] text-white border-b border-zinc-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-orange-600 text-white flex items-center justify-center shrink-0">
              <CalendarPlus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="kiosk-shift-modal-title" className="text-base font-semibold truncate">
                Xếp ca làm việc (Quán · Cửa hàng · Quầy)
              </h2>
              <p className="text-xs text-zinc-400 truncate">
                Chọn địa điểm làm việc, khung ca chính thức, ngày làm việc & danh sách nhân sự
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại xếp ca"
            className="min-w-[44px] min-h-[44px] w-10 h-10 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center cursor-pointer touch-manipulation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Location Selector */}
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              1. Chọn địa điểm làm việc (Quán / Cửa hàng / Quầy) <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            {activeKiosks.length === 0 ? (
              <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-800 dark:text-amber-200">
                Hiện chưa có Quán, Cửa hàng hoặc Quầy Takeaway nào đang hoạt động để xếp ca.
              </div>
            ) : (
              <div className="relative">
                <Store className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={kioskId}
                  onChange={(e) => setKioskId(e.target.value)}
                  className="w-full h-11 pl-9 pr-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600"
                >
                  {activeKiosks.map((k) => {
                    const kindTag =
                      k.locationKind === 'shop'
                        ? '[Quán]'
                        : k.locationKind === 'store'
                        ? '[Cửa hàng]'
                        : '[Quầy]';
                    return (
                      <option key={k.id} value={k.id}>
                        {kindTag} {k.code} — {k.name}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}
          </div>

          {/* Dates Selector */}
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              2. Chọn ngày làm việc <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <MultiDateSelectInput
              selectedDates={workDates}
              onChange={(nextDates) => setWorkDates(nextDates)}
            />
          </div>

          {/* Shift Template Selector */}
          {selectedKiosk && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  3. Chọn khung ca ({selectedKiosk.code} &amp; Danh mục Ca)
                </label>
                {activeCatalogShifts.length > 0 && (
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Ca chính thức của điểm làm việc &amp; Danh mục Ca
                  </span>
                )}
              </div>
              {availableTemplates.length === 0 ? (
                <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-800 dark:text-amber-200">
                  Điểm làm việc này chưa có khung ca nào. Hãy thêm ca chính thức ở Danh mục → Đơn vị hoặc Ca làm việc.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {availableTemplates.map((tpl) => {
                    const active = tpl.id === selectedTemplate?.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setShiftTemplateId(tpl.id)}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer touch-manipulation ${
                          active
                            ? 'bg-orange-50 dark:bg-orange-950/40 border-orange-600 text-zinc-900 dark:text-zinc-100'
                            : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-semibold truncate">{tpl.name}</span>
                            {tpl.source === 'catalog' && (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 shrink-0">
                                Danh mục
                              </span>
                            )}
                          </div>
                          {active && <Check className="w-4 h-4 text-orange-600 shrink-0" />}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                          <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                          <span>
                            {tpl.startTime} – {tpl.endTime}
                          </span>
                          <span>·</span>
                          <span>Trễ {tpl.lateGraceMinutes}p</span>
                          {'minStaff' in tpl && typeof tpl.minStaff === 'number' && tpl.minStaff > 0 && (
                            <>
                              <span>·</span>
                              <span>Định biên ≥ {tpl.minStaff}</span>
                            </>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Staff Multi-Select */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-orange-600" />
                <span>
                  4. Chọn nhân viên trực ca ({selectedUserIds.length} đã chọn)
                </span>
              </label>
              {selectedUserIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedUserIds([])}
                  className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
                >
                  Bỏ chọn hết
                </button>
              )}
            </div>

            {selectedKiosk?.storeId && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-600 dark:text-zinc-400">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeOtherStoreStaff}
                    onChange={(e) => setIncludeOtherStoreStaff(e.target.checked)}
                    className="w-3.5 h-3.5 accent-orange-600 rounded cursor-pointer"
                  />
                  <span>Hiện thêm nhân sự cửa hàng khác</span>
                </label>
                <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                  {scopedUsers.length}/{activeUsers.length} nhân sự
                </span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="flex-1 min-w-0">
                <ClearableInput
                  type="text"
                  value={staffSearch}
                  onChange={(e) => setStaffSearch(e.target.value)}
                  onClear={() => setStaffSearch('')}
                  clearButtonLabel="Xóa tìm nhân viên"
                  leftIcon={<Search className="w-3.5 h-3.5 text-zinc-400" />}
                  placeholder="Tìm tên nhân viên hoặc bộ phận..."
                  className="w-full h-9 pl-8 pr-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                />
              </div>
              {shiftAvailabilities.length > 0 && (
                <button
                  type="button"
                  onClick={() => setOnlyAvailableFilter((v) => !v)}
                  className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    onlyAvailableFilter
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span className="tabular-nums">Chỉ NV rảnh ({availableCandidatesCount})</span>
                </button>
              )}
            </div>

            <div className="max-h-56 overflow-y-auto border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-100 dark:divide-zinc-800 bg-white dark:bg-zinc-950">
              {visibleCandidates.length === 0 ? (
                <div className="p-4 text-center text-xs text-zinc-500 dark:text-zinc-400 space-y-2">
                  <div>
                    {activeUsers.length === 0
                      ? 'Không có nhân viên nào thuộc quyền quản lý trực tiếp của bạn.'
                      : onlyAvailableFilter
                      ? 'Chưa có nhân viên nào đăng ký rảnh cho khung ca và ngày này.'
                      : scopedUsers.length === 0 && selectedKiosk?.storeId && !includeOtherStoreStaff
                      ? 'Chưa có nhân sự nào được gắn vào Cửa hàng của quầy này.'
                      : 'Không tìm thấy nhân sự phù hợp.'}
                  </div>
                  {onlyAvailableFilter && (
                    <button
                      type="button"
                      onClick={() => setOnlyAvailableFilter(false)}
                      className="text-orange-600 dark:text-orange-400 font-semibold hover:underline cursor-pointer"
                    >
                      Hiện toàn bộ nhân sự ({rankedCandidates.length})
                    </button>
                  )}
                  {!onlyAvailableFilter &&
                    scopedUsers.length === 0 &&
                    selectedKiosk?.storeId &&
                    !includeOtherStoreStaff &&
                    activeUsers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setIncludeOtherStoreStaff(true)}
                        className="text-orange-600 dark:text-orange-400 font-semibold hover:underline cursor-pointer"
                      >
                        Hiện thêm nhân sự cửa hàng khác ({activeUsers.length})
                      </button>
                    )}
                </div>
              ) : (
                visibleCandidates.map((cand) => {
                  const u = cand.user;
                  const checked = selectedUserIds.includes(u.id);
                  const matchRatio =
                    cand.totalDatesCount > 1 && cand.matchedDatesCount > 0
                      ? ` (${cand.matchedDatesCount}/${cand.totalDatesCount} ngày)`
                      : '';
                  return (
                    <label
                      key={u.id}
                      className={`px-3 py-2.5 flex items-start justify-between gap-2 cursor-pointer transition-colors ${
                        checked
                          ? 'bg-orange-50/70 dark:bg-orange-950/25'
                          : 'hover:bg-zinc-50 dark:hover:bg-zinc-900'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleUser(u.id)}
                          className="w-4 h-4 mt-0.5 accent-orange-600 rounded cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {u.internalName}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {u.department || 'Nhân sự'} · {u.username}
                          </div>
                          {cand.notes.length > 0 && (
                            <div className="mt-0.5 text-[11px] italic text-zinc-600 dark:text-zinc-400 line-clamp-1">
                              &ldquo;{cand.notes.join(' · ')}&rdquo;
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0 text-right pt-0.5">
                        {cand.tier === 'preferred' && (
                          <span className="text-[11px] font-semibold text-[#c2410c] dark:text-orange-400 tabular-nums">
                            Ưu tiên{matchRatio}
                          </span>
                        )}
                        {cand.tier === 'available' && (
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            Rảnh{matchRatio}
                          </span>
                        )}
                        {cand.tier === 'day_off' && (
                          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                            Đang báo nghỉ
                          </span>
                        )}
                        {cand.tier === 'none' && shiftAvailabilities.length > 0 && (
                          <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                            Chưa ĐK
                          </span>
                        )}
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Conflict Warnings */}
          {conflicts.length > 0 && (
            <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/35 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Cảnh báo trùng lịch ({conflicts.length})</span>
              </div>
              <div className="space-y-1 max-h-28 overflow-y-auto text-[11px] text-amber-900 dark:text-amber-200">
                {conflicts.map((c, idx) => (
                  <div key={`${c.userId}_${c.workDate}_${idx}`}>
                    <strong>{c.userName}</strong> ({formatFullDisplayDate(c.workDate)}): {c.detail}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Payroll Lock Warning */}
          {lockedWorkDates.length > 0 && (
            <div className="p-3 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/35 flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Kỳ lương tháng đã chốt chính thức</div>
                <p className="mt-0.5">
                  Các ngày{' '}
                  <span className="font-mono tabular-nums font-semibold">
                    {lockedWorkDates.map(formatFullDisplayDate).join(', ')}
                  </span>{' '}
                  thuộc kỳ lương đã chốt của đơn vị này nên tạm khóa xếp ca mới. Hãy bỏ chọn các ngày đã chốt hoặc liên hệ Admin/Chủ đầu tư/Quản lý chuỗi mở khóa kỳ lương.
                </p>
              </div>
            </div>
          )}

          {/* Notes */}
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Ghi chú ca làm việc (tùy chọn)
            </label>
            <ClearableInput
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onClear={() => setNotes('')}
              clearButtonLabel="Xóa ghi chú ca"
              placeholder="VD: Chuẩn bị thêm ly size L, bàn giao máy POS..."
              className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
            />
          </div>
        </form>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            Sẽ tạo <strong className="text-zinc-900 dark:text-zinc-100">{totalShiftsToCreate}</strong> ca làm việc
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer touch-manipulation"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={
                saving ||
                activeKiosks.length === 0 ||
                selectedUserIds.length === 0 ||
                workDates.length === 0 ||
                lockedWorkDates.length > 0
              }
              onClick={(e) => void handleSubmit(e as unknown as React.FormEvent)}
              className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-55 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{saving ? 'Đang lưu...' : `Xếp ${totalShiftsToCreate} ca`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
