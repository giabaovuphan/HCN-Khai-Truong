import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Loader2,
  MessageSquare,
  Save,
  Sparkles,
  Store,
  Users,
} from 'lucide-react';
import type {
  KioskShift,
  SessionCapabilities,
  ShiftAvailabilityDoc,
  ShiftAvailabilityPayloadInput,
  ShiftAvailabilitySlot,
  ShiftAvailabilityStatus,
  StaffDayOff,
  TakeawayKiosk,
  UserProfile,
} from '../shared/types';
import {
  addDays,
  formatDateTime24h,
  formatDisplayDate,
  formatYMD,
  parseYMD,
} from '../utils/scheduleUtils';
import {
  buildWeekRangeLabelDMY,
  clonePreviousWeekAvailabilitySlots,
  getMondayOfWeekYMD,
  getWeekDatesFromMonday,
} from '../utils/availabilityScheduleUtils';
import { filterScopedKiosks } from '../utils/takeawayUtils';
import { isSelfAttendanceRole } from '../lib/firestoreValidation';
import { sortTakeawayKiosksList } from '../lib/firestoreSyncMappers';

const WEEKDAY_SHORT_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function weekdayShortVi(ymd: string): string {
  return WEEKDAY_SHORT_VI[parseYMD(ymd).getDay()] || '';
}

function slotKey(workDate: string, shiftTemplateId: string): string {
  return `${workDate}__${shiftTemplateId}`;
}

function nextStatus(current: ShiftAvailabilityStatus | null): ShiftAvailabilityStatus | null {
  if (!current) return 'available';
  if (current === 'available') return 'preferred';
  return null;
}

interface ShiftAvailabilityViewProps {
  currentUser: UserProfile;
  sessionCapabilities: SessionCapabilities;
  locations: TakeawayKiosk[];
  shiftAvailabilities: ShiftAvailabilityDoc[];
  shifts: KioskShift[];
  dayOffs: StaffDayOff[];
  users: UserProfile[];
  onSaveShiftAvailability: (input: ShiftAvailabilityPayloadInput) => Promise<void>;
  onOpenShiftSchedule?: () => void;
}

export const ShiftAvailabilityView: React.FC<ShiftAvailabilityViewProps> = ({
  currentUser,
  sessionCapabilities,
  locations,
  shiftAvailabilities,
  shifts,
  dayOffs,
  users,
  onSaveShiftAvailability,
  onOpenShiftSchedule,
}) => {
  const isStaffSelf = isSelfAttendanceRole(sessionCapabilities.role);
  const canViewTeamOverview =
    !isStaffSelf &&
    (sessionCapabilities.canManageAssignedKiosks || sessionCapabilities.canManageTakeawayChain);

  const todayYMD = useMemo(() => formatYMD(new Date()), []);
  const thisWeekMonday = useMemo(() => getMondayOfWeekYMD(todayYMD), [todayYMD]);
  const [weekStartYMD, setWeekStartYMD] = useState<string>(() =>
    addDays(thisWeekMonday, 7)
  );
  const [activeTab, setActiveTab] = useState<'my_register' | 'team_overview'>(() =>
    canViewTeamOverview ? 'team_overview' : 'my_register'
  );

  const weekDates = useMemo(() => getWeekDatesFromMonday(weekStartYMD), [weekStartYMD]);
  const [mobileDayYMD, setMobileDayYMD] = useState<string>(() => weekDates[0] || todayYMD);

  useEffect(() => {
    if (!weekDates.includes(mobileDayYMD)) {
      setMobileDayYMD(weekDates.includes(todayYMD) ? todayYMD : weekDates[0]);
    }
  }, [weekDates, mobileDayYMD, todayYMD]);

  const accessibleLocations = useMemo(() => {
    const active = sortTakeawayKiosksList(locations.filter((l) => l.isActive));
    if (!isStaffSelf) {
      return sortTakeawayKiosksList(
        filterScopedKiosks(
          active,
          sessionCapabilities.role,
          sessionCapabilities.assignedKioskIds,
          sessionCapabilities.assignedStoreIds
        )
      );
    }
    const staffKioskSet = new Set(currentUser.assignedKioskIds || []);
    const staffStoreSet = new Set(
      [currentUser.storeId, ...(currentUser.assignedStoreIds || [])].filter(Boolean) as string[]
    );
    const matched = active.filter(
      (loc) =>
        staffKioskSet.has(loc.id) ||
        (loc.storeId && staffStoreSet.has(loc.storeId))
    );
    return matched.length > 0 ? matched : active;
  }, [
    locations,
    isStaffSelf,
    sessionCapabilities.role,
    sessionCapabilities.assignedKioskIds,
    sessionCapabilities.assignedStoreIds,
    currentUser.assignedKioskIds,
    currentUser.storeId,
    currentUser.assignedStoreIds,
  ]);

  const [selectedLocationId, setSelectedLocationId] = useState<string>('');

  useEffect(() => {
    if (
      selectedLocationId &&
      accessibleLocations.some((l) => l.id === selectedLocationId)
    ) {
      return;
    }
    const preferred =
      accessibleLocations.find((l) => l.shiftTemplates.length > 0) ||
      accessibleLocations[0];
    setSelectedLocationId(preferred?.id || '');
  }, [accessibleLocations, selectedLocationId]);

  const selectedLocation = useMemo(
    () => accessibleLocations.find((l) => l.id === selectedLocationId) || null,
    [accessibleLocations, selectedLocationId]
  );

  const existingMyDoc = useMemo(() => {
    if (!selectedLocation) return null;
    return (
      shiftAvailabilities.find(
        (doc) =>
          doc.userId === currentUser.id &&
          doc.kioskId === selectedLocation.id &&
          doc.weekStartYMD === weekStartYMD
      ) || null
    );
  }, [shiftAvailabilities, currentUser.id, selectedLocation, weekStartYMD]);

  const previousWeekMyDoc = useMemo(() => {
    if (!selectedLocation) return null;
    const prevMonday = addDays(weekStartYMD, -7);
    return (
      shiftAvailabilities.find(
        (doc) =>
          doc.userId === currentUser.id &&
          doc.kioskId === selectedLocation.id &&
          doc.weekStartYMD === prevMonday
      ) || null
    );
  }, [shiftAvailabilities, currentUser.id, selectedLocation, weekStartYMD]);

  // Draft map keyed by `${workDate}__${shiftTemplateId}`
  const [draftSlots, setDraftSlots] = useState<
    Record<string, { status: ShiftAvailabilityStatus; note: string }>
  >({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{
    tone: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);

  useEffect(() => {
    const next: Record<string, { status: ShiftAvailabilityStatus; note: string }> = {};
    if (existingMyDoc) {
      for (const s of existingMyDoc.slots) {
        next[slotKey(s.workDate, s.shiftTemplateId)] = {
          status: s.status,
          note: s.note || '',
        };
      }
    }
    setDraftSlots(next);
    setDirty(false);
    setSaveMessage(null);
    setEditingNoteKey(null);
  }, [existingMyDoc, selectedLocationId, weekStartYMD]);

  const myDayOffSet = useMemo(() => {
    const set = new Set<string>();
    const wSet = new Set(weekDates);
    for (const off of dayOffs) {
      if (off.userId === currentUser.id && wSet.has(off.workDate)) {
        set.add(off.workDate);
      }
    }
    return set;
  }, [dayOffs, currentUser.id, weekDates]);

  const myScheduledShiftKeySet = useMemo(() => {
    const set = new Set<string>();
    const wSet = new Set(weekDates);
    for (const sh of shifts) {
      if (
        sh.userId === currentUser.id &&
        sh.status === 'scheduled' &&
        sh.kioskId === selectedLocationId &&
        wSet.has(sh.workDate)
      ) {
        set.add(slotKey(sh.workDate, sh.shiftTemplateId));
      }
    }
    return set;
  }, [shifts, currentUser.id, selectedLocationId, weekDates]);

  const draftSummary = useMemo(() => {
    let availableCount = 0;
    let preferredCount = 0;
    for (const val of Object.values(draftSlots)) {
      if (val.status === 'preferred') preferredCount += 1;
      else availableCount += 1;
    }
    return {
      total: availableCount + preferredCount,
      availableCount,
      preferredCount,
    };
  }, [draftSlots]);

  function handleToggleSlot(workDate: string, shiftTemplateId: string) {
    const key = slotKey(workDate, shiftTemplateId);
    setDraftSlots((prev) => {
      const current = prev[key]?.status || null;
      const next = nextStatus(current);
      const copy = { ...prev };
      if (!next) {
        delete copy[key];
      } else {
        copy[key] = {
          status: next,
          note: prev[key]?.note || '',
        };
      }
      return copy;
    });
    setDirty(true);
    setSaveMessage(null);
  }

  function handleNoteChange(workDate: string, shiftTemplateId: string, nextNote: string) {
    const key = slotKey(workDate, shiftTemplateId);
    setDraftSlots((prev) => {
      if (!prev[key]) return prev;
      return {
        ...prev,
        [key]: { ...prev[key], note: nextNote.slice(0, 120) },
      };
    });
    setDirty(true);
  }

  function handleClonePreviousWeek() {
    if (!previousWeekMyDoc || previousWeekMyDoc.slots.length === 0) {
      setSaveMessage({
        tone: 'info',
        text: 'Tuần trước bạn chưa đăng ký lịch rảnh cho điểm bán này.',
      });
      return;
    }
    const validTplIds = new Set(
      (selectedLocation?.shiftTemplates || []).map((t) => t.id)
    );
    const cloned = clonePreviousWeekAvailabilitySlots({
      previousSlots: previousWeekMyDoc.slots,
      targetWeekStartYMD: weekStartYMD,
    }).filter((s) => validTplIds.size === 0 || validTplIds.has(s.shiftTemplateId));

    const next: Record<string, { status: ShiftAvailabilityStatus; note: string }> = {};
    for (const s of cloned) {
      next[slotKey(s.workDate, s.shiftTemplateId)] = {
        status: s.status,
        note: s.note || '',
      };
    }
    setDraftSlots(next);
    setDirty(true);
    setSaveMessage({
      tone: 'info',
      text: `Đã sao chép ${cloned.length} ca từ tuần trước. Nhấn "Lưu lịch rảnh tuần" để xác nhận.`,
    });
  }

  async function handleSave() {
    if (!selectedLocation || saving) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      const templateMap = new Map(
        selectedLocation.shiftTemplates.map((t) => [t.id, t])
      );
      const slots: ShiftAvailabilitySlot[] = [];
      for (const [k, val] of Object.entries(draftSlots)) {
        const [workDate, shiftTemplateId] = k.split('__');
        const tpl = templateMap.get(shiftTemplateId);
        if (!workDate || !tpl) continue;
        slots.push({
          workDate,
          shiftTemplateId: tpl.id,
          shiftName: tpl.name,
          status: val.status,
          ...(val.note.trim() ? { note: val.note.trim() } : {}),
        });
      }
      await onSaveShiftAvailability({
        kioskId: selectedLocation.id,
        weekStartYMD,
        slots,
      });
      setDirty(false);
      setSaveMessage({
        tone: 'success',
        text: `Đã lưu lịch rảnh tuần ${buildWeekRangeLabelDMY(weekStartYMD)} (${slots.length} ca).`,
      });
    } catch (err) {
      setSaveMessage({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Không thể lưu lịch rảnh tuần.',
      });
    } finally {
      setSaving(false);
    }
  }

  // Manager Team Overview computations
  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const teamDocsForWeekAndLocation = useMemo(() => {
    if (!selectedLocation) return [];
    return shiftAvailabilities.filter(
      (doc) =>
        doc.kioskId === selectedLocation.id && doc.weekStartYMD === weekStartYMD
    );
  }, [shiftAvailabilities, selectedLocation, weekStartYMD]);

  const teamMatrixMap = useMemo(() => {
    const map = new Map<
      string,
      Array<{ userId: string; userName: string; status: ShiftAvailabilityStatus; note: string }>
    >();
    for (const doc of teamDocsForWeekAndLocation) {
      const userName = userMap.get(doc.userId)?.internalName || doc.userId;
      for (const s of doc.slots) {
        const key = slotKey(s.workDate, s.shiftTemplateId);
        const list = map.get(key) || [];
        list.push({
          userId: doc.userId,
          userName,
          status: s.status,
          note: s.note || '',
        });
        map.set(key, list);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => {
        if (a.status !== b.status) return a.status === 'preferred' ? -1 : 1;
        return a.userName.localeCompare(b.userName, 'vi');
      });
    }
    return map;
  }, [teamDocsForWeekAndLocation, userMap]);

  const scheduledCountMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!selectedLocation) return map;
    const wSet = new Set(weekDates);
    for (const sh of shifts) {
      if (
        sh.status === 'scheduled' &&
        sh.kioskId === selectedLocation.id &&
        wSet.has(sh.workDate)
      ) {
        const key = slotKey(sh.workDate, sh.shiftTemplateId);
        map.set(key, (map.get(key) || 0) + 1);
      }
    }
    return map;
  }, [shifts, selectedLocation, weekDates]);

  const templates = selectedLocation?.shiftTemplates || [];

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e4e0d8] dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-orange-600 dark:text-orange-400">
              <CalendarCheck2 className="w-4 h-4 shrink-0" />
              <span>HRM · Lịch rảnh theo ca chính thức</span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 mt-0.5">
              {activeTab === 'team_overview'
                ? 'Tổng hợp nhân sự đăng ký lịch rảnh'
                : 'Đăng ký lịch rảnh theo tuần'}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              {activeTab === 'team_overview'
                ? 'Xem nhanh nhân viên rảnh / ưu tiên nhận ca cho từng khung giờ chính thức để phân ca chính xác.'
                : 'Chạm từng ca để chọn Rảnh hoặc Ưu tiên nhận ca. Quản lý sẽ thấy ngay khi xếp lịch.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canViewTeamOverview && (
              <div className="inline-flex rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-100/80 dark:bg-zinc-900 p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('team_overview')}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'team_overview'
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Đội ngũ ({teamDocsForWeekAndLocation.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('my_register')}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'my_register'
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  <CalendarCheck2 className="w-3.5 h-3.5" />
                  <span>Của tôi</span>
                </button>
              </div>
            )}

            {canViewTeamOverview && onOpenShiftSchedule && (
              <button
                type="button"
                onClick={onOpenShiftSchedule}
                className="min-h-[40px] px-3.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>Mở bảng Phân ca</span>
              </button>
            )}
          </div>
        </div>

        {/* Location + Week Bar */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-[#ece7de] dark:border-zinc-800">
          <div className="md:col-span-6">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400 mb-1">
              Điểm làm việc (Quán · Cửa hàng · Quầy)
            </label>
            <div className="relative">
              <Store className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={selectedLocationId}
                onChange={(e) => setSelectedLocationId(e.target.value)}
                className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100"
              >
                {accessibleLocations.map((loc) => {
                  const tag =
                    loc.locationKind === 'shop'
                      ? '[Quán]'
                      : loc.locationKind === 'store'
                      ? '[Cửa hàng]'
                      : '[Quầy]';
                  return (
                    <option key={loc.id} value={loc.id}>
                      {tag} {loc.code} — {loc.name}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="md:col-span-6">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400 mb-1">
              Tuần áp dụng (T2 – CN)
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setWeekStartYMD((w) => addDays(w, -7))}
                aria-label="Tuần trước"
                className="min-h-[44px] min-w-[44px] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="flex-1 min-h-[44px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-center font-mono text-xs sm:text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {buildWeekRangeLabelDMY(weekStartYMD)}
              </div>
              <button
                type="button"
                onClick={() => setWeekStartYMD((w) => addDays(w, 7))}
                aria-label="Tuần sau"
                className="min-h-[44px] min-w-[44px] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setWeekStartYMD(addDays(thisWeekMonday, 7))}
                className="min-h-[44px] px-3 rounded-xl border border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-950/30 text-xs font-semibold text-orange-700 dark:text-orange-300 cursor-pointer whitespace-nowrap"
              >
                Tuần tới
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* No templates empty state */}
      {!selectedLocation || templates.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-8 text-center space-y-2">
          <Clock className="w-8 h-8 text-zinc-400 mx-auto" />
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
            Điểm làm việc này chưa cấu hình ca chính thức
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
            Quản lý vui lòng vào Danh mục → Đơn vị để chọn các ca chính thức cho điểm làm việc này trước khi mở đăng ký lịch rảnh.
          </p>
        </div>
      ) : activeTab === 'my_register' ? (
        /* ==================== STAFF REGISTRATION VIEW ==================== */
        <div className="space-y-4">
          {saveMessage && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                saveMessage.tone === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : saveMessage.tone === 'error'
                  ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                  : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200'
              }`}
            >
              {saveMessage.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : saveMessage.tone === 'error' ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <Sparkles className="w-4 h-4 shrink-0 text-orange-600" />
              )}
              <span>{saveMessage.text}</span>
            </div>
          )}

          {/* Legend & Copy Previous Week Action */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                <span className="w-3 h-3 rounded border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-950" />
                Chưa chọn
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
                <span className="w-3 h-3 rounded bg-emerald-500" />
                Rảnh (có thể nhận ca)
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-orange-700 dark:text-orange-300">
                <span className="w-3 h-3 rounded bg-orange-600" />
                Ưu tiên muốn nhận ca
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleClonePreviousWeek}
                className="min-h-[40px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-orange-600" />
                <span>Sao chép tuần trước</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-55 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>
                  Lưu lịch rảnh ({draftSummary.total} ca)
                </span>
              </button>
            </div>
          </div>

          {/* MOBILE DAY STRIP + SHIFT CARDS */}
          <div className="md:hidden space-y-3">
            <div className="grid grid-cols-7 gap-1.5">
              {weekDates.map((d) => {
                const isSelected = d === mobileDayYMD;
                const isOff = myDayOffSet.has(d);
                const count = templates.filter(
                  (t) => Boolean(draftSlots[slotKey(d, t.id)])
                ).length;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setMobileDayYMD(d)}
                    className={`min-h-[56px] rounded-xl border flex flex-col items-center justify-center p-1 text-center transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-orange-600 bg-orange-600 text-white'
                        : isOff
                        ? 'border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 text-zinc-800 dark:text-zinc-100'
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200'
                    }`}
                  >
                    <span className="text-[10px] font-semibold">{weekdayShortVi(d)}</span>
                    <span className="font-mono text-xs font-bold tabular-nums">
                      {d.slice(8, 10)}/{d.slice(5, 7)}
                    </span>
                    <span
                      className={`text-[10px] font-mono tabular-nums ${
                        isSelected
                          ? 'text-orange-100'
                          : count > 0
                          ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                          : 'text-zinc-400'
                      }`}
                    >
                      {isOff ? 'Off' : count > 0 ? `${count} ca` : '—'}
                    </span>
                  </button>
                );
              })}
            </div>

            {myDayOffSet.has(mobileDayYMD) && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                Bạn đang có lịch báo nghỉ (Day-off) vào ngày {formatDisplayDate(mobileDayYMD)}.
              </div>
            )}

            <div className="space-y-2.5">
              {templates.map((tpl) => {
                const key = slotKey(mobileDayYMD, tpl.id);
                const entry = draftSlots[key];
                const alreadyScheduled = myScheduledShiftKeySet.has(key);
                return (
                  <div
                    key={tpl.id}
                    className={`rounded-2xl border p-3.5 transition-colors space-y-2 ${
                      entry?.status === 'preferred'
                        ? 'border-orange-500 bg-orange-50/70 dark:bg-orange-950/30'
                        : entry?.status === 'available'
                        ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleSlot(mobileDayYMD, tpl.id)}
                      className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                          {tpl.name}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                          {tpl.startTime} – {tpl.endTime}
                          {alreadyScheduled ? ' · Đã được xếp ca' : ''}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-bold shrink-0 ${
                          entry?.status === 'preferred'
                            ? 'text-orange-700 dark:text-orange-300'
                            : entry?.status === 'available'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-zinc-400'
                        }`}
                      >
                        {entry?.status === 'preferred'
                          ? 'Ưu tiên'
                          : entry?.status === 'available'
                          ? 'Rảnh'
                          : 'Chạm chọn'}
                      </span>
                    </button>
                    {entry && (
                      <input
                        type="text"
                        value={entry.note}
                        onChange={(e) => handleNoteChange(mobileDayYMD, tpl.id, e.target.value)}
                        placeholder="Ghi chú ngắn cho quản lý (VD: có thể tăng ca)..."
                        className="w-full min-h-[38px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* DESKTOP 7-DAY MATRIX */}
          <div className="hidden md:block bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead>
                  <tr className="bg-zinc-950 text-white text-[11px] font-semibold">
                    <th className="py-2.5 px-3.5 w-48 border-r border-zinc-800">
                      Khung ca chính thức
                    </th>
                    {weekDates.map((d) => {
                      const isToday = d === todayYMD;
                      const isOff = myDayOffSet.has(d);
                      return (
                        <th
                          key={d}
                          className={`py-2.5 px-2 text-center border-r border-zinc-800 last:border-r-0 font-mono tabular-nums ${
                            isToday ? 'text-orange-400' : 'text-zinc-200'
                          }`}
                        >
                          <div>
                            {weekdayShortVi(d)} · {formatDisplayDate(d).slice(0, 5)}
                          </div>
                          {isOff && (
                            <div className="text-[10px] font-sans text-amber-400 font-medium">
                              Đã báo nghỉ
                            </div>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                  {templates.map((tpl) => (
                    <tr key={tpl.id}>
                      <td className="py-3 px-3.5 border-r border-zinc-200 dark:border-zinc-800 align-top">
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {tpl.name}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                          {tpl.startTime} – {tpl.endTime}
                        </div>
                        {(tpl.minStaff ?? 1) > 1 && (
                          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                            Định biên tối thiểu: {tpl.minStaff} người
                          </div>
                        )}
                      </td>
                      {weekDates.map((d) => {
                        const key = slotKey(d, tpl.id);
                        const entry = draftSlots[key];
                        const alreadyScheduled = myScheduledShiftKeySet.has(key);
                        const isEditingNote = editingNoteKey === key;
                        return (
                          <td
                            key={d}
                            className="p-2 border-r border-zinc-100 dark:border-zinc-800 last:border-r-0 align-top"
                          >
                            <div className="space-y-1.5">
                              <button
                                type="button"
                                onClick={() => handleToggleSlot(d, tpl.id)}
                                className={`w-full min-h-[54px] px-2 py-2 rounded-xl border text-center transition-colors flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                                  entry?.status === 'preferred'
                                    ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-800 dark:text-orange-200 font-bold'
                                    : entry?.status === 'available'
                                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-200 font-semibold'
                                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/40 text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700'
                                }`}
                              >
                                <span className="inline-flex items-center gap-1 text-xs">
                                  {entry && <Check className="w-3.5 h-3.5" />}
                                  {entry?.status === 'preferred'
                                    ? 'Ưu tiên'
                                    : entry?.status === 'available'
                                    ? 'Rảnh'
                                    : '—'}
                                </span>
                                {alreadyScheduled && (
                                  <span className="text-[10px] font-medium text-sky-600 dark:text-sky-400">
                                    Đã xếp ca
                                  </span>
                                )}
                              </button>

                              {entry && (
                                <div>
                                  {isEditingNote ? (
                                    <input
                                      type="text"
                                      autoFocus
                                      value={entry.note}
                                      onChange={(e) => handleNoteChange(d, tpl.id, e.target.value)}
                                      onBlur={() => setEditingNoteKey(null)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') setEditingNoteKey(null);
                                      }}
                                      placeholder="Ghi chú..."
                                      className="w-full h-7 px-2 rounded-lg border border-orange-400 bg-white dark:bg-zinc-950 text-[11px] text-zinc-900 dark:text-zinc-100"
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setEditingNoteKey(key)}
                                      className="w-full text-left px-1.5 py-0.5 text-[10px] text-zinc-500 dark:text-zinc-400 hover:text-orange-600 inline-flex items-center gap-1 truncate cursor-pointer"
                                    >
                                      <MessageSquare className="w-3 h-3 shrink-0" />
                                      <span className="truncate">
                                        {entry.note || 'Thêm ghi chú'}
                                      </span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <div className="tabular-nums">
                Đã chọn <strong className="text-zinc-900 dark:text-zinc-100">{draftSummary.total}</strong> ca (
                <strong className="text-orange-700 dark:text-orange-400">{draftSummary.preferredCount} ưu tiên</strong> ·{' '}
                <strong className="text-emerald-700 dark:text-emerald-400">{draftSummary.availableCount} rảnh</strong>)
                {existingMyDoc?.updatedAt && !dirty && (
                  <span> · Cập nhật lúc {formatDateTime24h(existingMyDoc.updatedAt)}</span>
                )}
              </div>
              {dirty && (
                <span className="text-amber-700 dark:text-amber-400 font-semibold">
                  Có thay đổi chưa lưu
                </span>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* ==================== MANAGER TEAM OVERVIEW MATRIX ==================== */
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Ma trận nhân sự đăng ký lịch rảnh ({teamDocsForWeekAndLocation.length} nhân viên đã gửi)
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Hiển thị định biên tối thiểu, số ca đã xếp và danh sách nhân sự ưu tiên / rảnh cho từng khung ca.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="bg-zinc-950 text-white text-[11px] font-semibold">
                  <th className="py-2.5 px-3.5 w-48 border-r border-zinc-800">
                    Khung ca & Định biên
                  </th>
                  {weekDates.map((d) => (
                    <th
                      key={d}
                      className={`py-2.5 px-2.5 text-center border-r border-zinc-800 last:border-r-0 font-mono tabular-nums ${
                        d === todayYMD ? 'text-orange-400' : 'text-zinc-200'
                      }`}
                    >
                      {weekdayShortVi(d)} · {formatDisplayDate(d).slice(0, 5)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                {templates.map((tpl) => {
                  const minStaff = Math.max(1, tpl.minStaff ?? 1);
                  return (
                    <tr key={tpl.id}>
                      <td className="py-3 px-3.5 border-r border-zinc-200 dark:border-zinc-800 align-top">
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {tpl.name}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                          {tpl.startTime} – {tpl.endTime}
                        </div>
                        <div className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-1 tabular-nums">
                          Cần tối thiểu <strong>{minStaff}</strong> người
                        </div>
                      </td>
                      {weekDates.map((d) => {
                        const key = slotKey(d, tpl.id);
                        const entries = teamMatrixMap.get(key) || [];
                        const assigned = scheduledCountMap.get(key) || 0;
                        const understaffed = assigned < minStaff;
                        return (
                          <td
                            key={d}
                            className={`p-2 border-r border-zinc-100 dark:border-zinc-800 last:border-r-0 align-top min-w-[125px] ${
                              understaffed ? 'bg-amber-50/35 dark:bg-amber-950/15' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums mb-1.5">
                              <span
                                className={
                                  understaffed
                                    ? 'text-amber-700 dark:text-amber-400 font-bold'
                                    : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                }
                              >
                                Xếp {assigned}/{minStaff}
                              </span>
                              <span className="text-zinc-500 dark:text-zinc-400">
                                {entries.length} rảnh
                              </span>
                            </div>

                            {entries.length === 0 ? (
                              <div className="text-[11px] text-zinc-400 dark:text-zinc-600 italic">
                                Chưa có đăng ký
                              </div>
                            ) : (
                              <div className="space-y-1">
                                {entries.map((item) => (
                                  <div
                                    key={item.userId}
                                    className={`px-2 py-1 rounded-lg border text-[11px] ${
                                      item.status === 'preferred'
                                        ? 'border-orange-200 dark:border-orange-900/70 bg-orange-50/70 dark:bg-orange-950/30 text-orange-900 dark:text-orange-200'
                                        : 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/25 text-emerald-900 dark:text-emerald-200'
                                    }`}
                                  >
                                    <div className="font-semibold truncate">
                                      {item.userName}
                                      <span className="font-normal opacity-75">
                                        {' '}
                                        ({item.status === 'preferred' ? 'Ưu tiên' : 'Rảnh'})
                                      </span>
                                    </div>
                                    {item.note && (
                                      <div className="text-[10px] opacity-80 truncate">
                                        {item.note}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
