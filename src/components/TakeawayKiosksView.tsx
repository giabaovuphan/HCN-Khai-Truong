import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  MapPin,
  Plus,
  Power,
  Store,
  Trash2,
} from 'lucide-react';
import type {
  Assignment,
  KioskShift,
  KioskShiftPayloadInput,
  OpeningEvent,
  SessionCapabilities,
  StaffDayOff,
  TakeawayKiosk,
  TakeawayKioskPayloadInput,
  UserProfile,
} from '../shared/types';
import {
  addDays,
  formatDisplayDate,
  formatYMD,
  parseYMD,
} from '../utils/scheduleUtils';

const WEEKDAY_SHORT_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function getSevenDayWindow(startYMD: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(startYMD, i));
}

function getWeekdayShortVi(ymd: string): string {
  return WEEKDAY_SHORT_VI[parseYMD(ymd).getDay()] || '';
}
import { canUserManageKiosk, filterScopedKiosks } from '../utils/takeawayUtils';
import { KioskFormDrawer } from './KioskFormDrawer';
import { KioskShiftFormModal } from './KioskShiftFormModal';

interface TakeawayKiosksViewProps {
  sessionCapabilities: SessionCapabilities;
  kiosks: TakeawayKiosk[];
  shifts: KioskShift[];
  users: UserProfile[];
  openings: OpeningEvent[];
  assignments: Assignment[];
  dayOffs: StaffDayOff[];
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onCreateKiosk: (payload: TakeawayKioskPayloadInput) => Promise<void>;
  onUpdateKiosk: (id: string, payload: TakeawayKioskPayloadInput) => Promise<void>;
  onToggleKioskActive: (id: string, isActive: boolean) => Promise<void>;
  onCreateShifts: (payload: KioskShiftPayloadInput) => Promise<void>;
  onDeleteShift: (shiftId: string) => Promise<void>;
}

export const TakeawayKiosksView: React.FC<TakeawayKiosksViewProps> = ({
  sessionCapabilities,
  kiosks,
  shifts,
  users,
  openings,
  assignments,
  dayOffs,
  apiFetch,
  onCreateKiosk,
  onUpdateKiosk,
  onToggleKioskActive,
  onCreateShifts,
  onDeleteShift,
}) => {
  const todayYMD = useMemo(() => formatYMD(new Date()), []);
  const [windowStartYMD, setWindowStartYMD] = useState<string>(() => todayYMD);
  const [kioskFormOpen, setKioskFormOpen] = useState(false);
  const [editingKiosk, setEditingKiosk] = useState<TakeawayKiosk | null>(null);
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [shiftModalKioskId, setShiftModalKioskId] = useState<string | null>(null);
  const [deletingShiftId, setDeletingShiftId] = useState<string | null>(null);
  const [togglingKioskId, setTogglingKioskId] = useState<string | null>(null);

  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const weekDates = useMemo(() => getSevenDayWindow(windowStartYMD), [windowStartYMD]);

  const scopedKiosks = useMemo(
    () =>
      filterScopedKiosks(
        kiosks,
        sessionCapabilities.role,
        sessionCapabilities.assignedKioskIds
      ),
    [kiosks, sessionCapabilities.role, sessionCapabilities.assignedKioskIds]
  );

  const weekDateSet = useMemo(() => new Set(weekDates), [weekDates]);
  const weeklyShifts = useMemo(
    () =>
      shifts.filter(
        (s) => s.status === 'scheduled' && weekDateSet.has(s.workDate)
      ),
    [shifts, weekDateSet]
  );

  const shiftsByKioskAndDate = useMemo(() => {
    const map = new Map<string, KioskShift[]>();
    for (const s of weeklyShifts) {
      const key = `${s.kioskId}__${s.workDate}`;
      const arr = map.get(key);
      if (arr) arr.push(s);
      else map.set(key, [s]);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return map;
  }, [weeklyShifts]);

  async function handleSaveKiosk(payload: TakeawayKioskPayloadInput, editingId?: string) {
    if (editingId) {
      await onUpdateKiosk(editingId, payload);
    } else {
      await onCreateKiosk(payload);
    }
  }

  async function handleToggleActive(k: TakeawayKiosk) {
    setTogglingKioskId(k.id);
    try {
      await onToggleKioskActive(k.id, !k.isActive);
    } finally {
      setTogglingKioskId(null);
    }
  }

  async function handleDeleteShift(shiftId: string) {
    setDeletingShiftId(shiftId);
    try {
      await onDeleteShift(shiftId);
    } finally {
      setDeletingShiftId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header Action Bar */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Quản lý điểm bán & Xếp ca Quầy Takeaway
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
            {scopedKiosks.length} quầy hiển thị · {scopedKiosks.filter((k) => k.isActive).length} đang hoạt động · {weeklyShifts.length} ca trong khung 7 ngày
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sessionCapabilities.canManageAssignedKiosks && (
            <button
              type="button"
              onClick={() => {
                setShiftModalKioskId(scopedKiosks[0]?.id || null);
                setShiftModalOpen(true);
              }}
              className="min-h-[44px] sm:min-h-[38px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
            >
              <CalendarPlus className="w-4 h-4 text-orange-600" />
              <span>Xếp ca nhân viên</span>
            </button>
          )}

          {sessionCapabilities.canManageTakeawayChain && (
            <button
              type="button"
              onClick={() => {
                setEditingKiosk(null);
                setKioskFormOpen(true);
              }}
              className="min-h-[44px] sm:min-h-[38px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo quầy mới</span>
            </button>
          )}
        </div>
      </div>

      {/* Kiosk Directory List */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-orange-600" />
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Danh sách điểm bán ({scopedKiosks.length})
            </h3>
          </div>
          {sessionCapabilities.role === 'store_manager' && (
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Phạm vi: Quầy được gán
            </span>
          )}
        </div>

        {scopedKiosks.length === 0 ? (
          <div className="p-8 text-center">
            <Store className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              Chưa có quầy Takeaway nào trong phạm vi hiển thị
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              {sessionCapabilities.canManageTakeawayChain
                ? 'Nhấn "Tạo quầy mới" để định vị điểm bán và cấu hình khung giờ ca.'
                : 'Liên hệ Quản trị viên hoặc Quản lý chuỗi để gán quầy phụ trách.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {scopedKiosks.map((k) => {
              const canManageThis = canUserManageKiosk(
                sessionCapabilities.role,
                sessionCapabilities.assignedKioskIds,
                k.id
              );
              return (
                <div
                  key={k.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="font-mono font-bold text-orange-700 dark:text-orange-400">
                        {k.code}
                      </span>
                      <span aria-hidden="true" className="text-zinc-400">·</span>
                      <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {k.name}
                      </span>
                      <span aria-hidden="true" className="text-zinc-400">·</span>
                      <span
                        className={`font-medium ${
                          k.isActive
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {k.isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1 min-w-0">
                        <MapPin className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
                        <span className="truncate max-w-lg">{k.address}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Bán kính {k.radiusMeters}m
                        {k.lat === null || k.lng === null ? ' (Chưa ghim GPS)' : ''}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                      <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span>
                        {k.shiftTemplates
                          .map((t) => `${t.name} ${t.startTime}–${t.endTime}`)
                          .join(' · ')}
                      </span>
                    </div>

                    {k.checkInNotice && (
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1">
                        Lưu ý Check-in: {k.checkInNotice}
                      </div>
                    )}
                  </div>

                  {canManageThis && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setShiftModalKioskId(k.id);
                          setShiftModalOpen(true);
                        }}
                        className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                      >
                        <CalendarPlus className="w-3.5 h-3.5 text-orange-600" />
                        <span>Xếp ca</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingKiosk(k);
                          setKioskFormOpen(true);
                        }}
                        className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Sửa cấu hình</span>
                      </button>

                      <button
                        type="button"
                        disabled={togglingKioskId === k.id}
                        onClick={() => void handleToggleActive(k)}
                        className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 disabled:opacity-50 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>{k.isActive ? 'Tạm ngưng' : 'Mở lại'}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 7-Day Shift Allocation Matrix */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Lịch phân ca nhân viên theo quầy (7 ngày)
            </h3>
            <p className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
              {formatDisplayDate(weekDates[0])} – {formatDisplayDate(weekDates[weekDates.length - 1])}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setWindowStartYMD((d) => addDays(d, -7))}
              className="h-9 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>-7 ngày</span>
            </button>
            <button
              type="button"
              onClick={() => setWindowStartYMD(todayYMD)}
              className="h-9 px-3 rounded-lg border border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-950/30 text-xs font-semibold text-orange-700 dark:text-orange-300 cursor-pointer"
            >
              Hôm nay
            </button>
            <button
              type="button"
              onClick={() => setWindowStartYMD((d) => addDays(d, 7))}
              className="h-9 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>+7 ngày</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left">
            <thead>
              <tr className="bg-zinc-950 text-white text-[11px] font-semibold">
                <th className="py-2.5 px-3 w-48 border-r border-zinc-800 sticky left-0 bg-zinc-950 z-10">
                  Quầy Takeaway
                </th>
                {weekDates.map((d) => {
                  const isToday = d === todayYMD;
                  return (
                    <th
                      key={d}
                      className={`py-2.5 px-2.5 text-center border-r border-zinc-800 last:border-r-0 font-mono tabular-nums ${
                        isToday ? 'text-orange-400' : 'text-zinc-200'
                      }`}
                    >
                      <div>{isToday ? 'H.nay' : getWeekdayShortVi(d)}</div>
                      <div>{formatDisplayDate(d)}</div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
              {scopedKiosks.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-zinc-500 dark:text-zinc-400">
                    Chưa có quầy nào để hiển thị lịch phân ca.
                  </td>
                </tr>
              ) : (
                scopedKiosks.map((k) => {
                  const canManageThis = canUserManageKiosk(
                    sessionCapabilities.role,
                    sessionCapabilities.assignedKioskIds,
                    k.id
                  );
                  return (
                    <tr key={k.id}>
                      <td className="py-2.5 px-3 border-r border-zinc-200 dark:border-zinc-800 sticky left-0 bg-white dark:bg-zinc-900 z-10 align-top">
                        <div className="font-mono font-bold text-orange-700 dark:text-orange-400">
                          {k.code}
                        </div>
                        <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 line-clamp-2">
                          {k.name}
                        </div>
                      </td>
                      {weekDates.map((d) => {
                        const cellShifts = shiftsByKioskAndDate.get(`${k.id}__${d}`) || [];
                        return (
                          <td
                            key={d}
                            className={`p-1.5 border-r border-zinc-100 dark:border-zinc-800 last:border-r-0 align-top min-w-[115px] ${
                              d === todayYMD ? 'bg-orange-50/35 dark:bg-orange-950/10' : ''
                            }`}
                          >
                            {cellShifts.length === 0 ? (
                              <div className="h-9 flex items-center justify-center text-[11px] text-zinc-300 dark:text-zinc-700">
                                —
                              </div>
                            ) : (
                              <div className="space-y-1">
                                {cellShifts.map((s) => {
                                  const staffName = userMap.get(s.userId)?.internalName || s.userId;
                                  return (
                                    <div
                                      key={s.id}
                                      className="p-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-1"
                                    >
                                      <div className="min-w-0">
                                        <div className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                          {staffName}
                                        </div>
                                        <div className="text-[10px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 truncate">
                                          {s.shiftName} · {s.startTime}–{s.endTime}
                                        </div>
                                      </div>
                                      {canManageThis && (
                                        <button
                                          type="button"
                                          disabled={deletingShiftId === s.id}
                                          onClick={() => void handleDeleteShift(s.id)}
                                          title="Hủy ca làm việc"
                                          aria-label={`Hủy ca ${staffName}`}
                                          className="p-1 rounded text-zinc-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0 disabled:opacity-40"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <KioskFormDrawer
        isOpen={kioskFormOpen}
        editingKiosk={editingKiosk}
        apiFetch={apiFetch}
        onClose={() => {
          setKioskFormOpen(false);
          setEditingKiosk(null);
        }}
        onSubmit={handleSaveKiosk}
      />

      <KioskShiftFormModal
        isOpen={shiftModalOpen}
        kiosks={scopedKiosks}
        users={users}
        existingShifts={shifts}
        openings={openings}
        assignments={assignments}
        dayOffs={dayOffs}
        defaultKioskId={shiftModalKioskId}
        onClose={() => setShiftModalOpen(false)}
        onSubmit={onCreateShifts}
      />
    </div>
  );
};
