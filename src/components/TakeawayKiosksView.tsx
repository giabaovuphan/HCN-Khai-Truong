import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  History,
  MapPin,
  Plus,
  Power,
  RefreshCw,
  Search,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Assignment,
  AuditLogEntry,
  AuditLogTargetType,
  KioskShift,
  KioskShiftPayloadInput,
  OpeningEvent,
  SessionCapabilities,
  StaffDayOff,
  TakeawayKiosk,
  TakeawayKioskPayloadInput,
  TakeawayStore,
  TakeawayStorePayloadInput,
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
import {
  canUserManageKiosk,
  filterScopedKiosks,
  groupKiosksByStore,
} from '../utils/takeawayUtils';
import { sortAuditLogsList } from '../lib/firestoreSyncMappers';
import { canActorInterveneAttendance, unitTypeLabel } from '../lib/firestoreValidation';
import { auditActionLabel } from '../utils/auditUtils';
import { AuditHistoryTimeline } from './AuditHistoryTimeline';
import { ClearableInput } from './ClearableFields';
import { KioskFormDrawer } from './KioskFormDrawer';
import { KioskShiftFormModal } from './KioskShiftFormModal';
import { StoreConfigModal } from './StoreConfigModal';

interface TakeawayKiosksViewProps {
  currentUser?: UserProfile;
  sessionCapabilities: SessionCapabilities;
  stores?: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  shifts: KioskShift[];
  users: UserProfile[];
  openings: OpeningEvent[];
  assignments: Assignment[];
  dayOffs: StaffDayOff[];
  auditLogs?: AuditLogEntry[];
  onLoadKioskHistory?: (kioskId?: string) => Promise<AuditLogEntry[]>;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onCreateKiosk: (payload: TakeawayKioskPayloadInput) => Promise<void>;
  onUpdateKiosk: (id: string, payload: TakeawayKioskPayloadInput) => Promise<void>;
  onToggleKioskActive: (id: string, isActive: boolean) => Promise<void>;
  onCreateShifts: (payload: KioskShiftPayloadInput) => Promise<void>;
  onDeleteShift: (shiftId: string) => Promise<void>;
  onCreateStore?: (payload: TakeawayStorePayloadInput) => Promise<void>;
  onUpdateStore?: (id: string, payload: TakeawayStorePayloadInput) => Promise<void>;
  onToggleStoreActive?: (id: string, isActive: boolean) => Promise<void>;
  onDeleteStore?: (id: string) => Promise<void>;
}

export const TakeawayKiosksView: React.FC<TakeawayKiosksViewProps> = ({
  currentUser,
  sessionCapabilities,
  stores = [],
  kiosks,
  shifts,
  users,
  openings,
  assignments,
  dayOffs,
  auditLogs = [],
  onLoadKioskHistory,
  apiFetch,
  onCreateKiosk,
  onUpdateKiosk,
  onToggleKioskActive,
  onCreateShifts,
  onDeleteShift,
  onCreateStore,
  onUpdateStore,
  onToggleStoreActive,
  onDeleteStore,
}) => {
  const todayYMD = useMemo(() => formatYMD(new Date()), []);
  const [windowStartYMD, setWindowStartYMD] = useState<string>(() => todayYMD);
  const [kioskFormOpen, setKioskFormOpen] = useState(false);
  const [editingKiosk, setEditingKiosk] = useState<TakeawayKiosk | null>(null);
  const [storeConfigOpen, setStoreConfigOpen] = useState(false);
  const [selectedStoreFilter, setSelectedStoreFilter] = useState<string>('all');
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [shiftModalKioskId, setShiftModalKioskId] = useState<string | null>(null);
  const [deletingShiftId, setDeletingShiftId] = useState<string | null>(null);
  const [togglingKioskId, setTogglingKioskId] = useState<string | null>(null);
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);
  const [historyKioskFilter, setHistoryKioskFilter] = useState<string>('all');
  const [historyTargetFilter, setHistoryTargetFilter] = useState<'all' | AuditLogTargetType>('all');
  const [historySearch, setHistorySearch] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);
  const [fetchedHistoryLogs, setFetchedHistoryLogs] = useState<AuditLogEntry[]>([]);

  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const assignableShiftUsers = useMemo(
    () =>
      users.filter((u) =>
        canActorInterveneAttendance({
          actorUserId: currentUser?.id || sessionCapabilities.staffId || undefined,
          actorUid: currentUser?.linkedUid || undefined,
          actorRole: sessionCapabilities.role,
          actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
          actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
          actorStoreId: currentUser?.storeId,
          actorDepartment: currentUser?.department,
          kiosks,
          target: u,
        })
      ),
    [
      users,
      currentUser?.id,
      currentUser?.linkedUid,
      currentUser?.storeId,
      currentUser?.department,
      sessionCapabilities.staffId,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      kiosks,
    ]
  );
  const storeMap = useMemo(() => new Map(stores.map((s) => [s.id, s])), [stores]);
  const weekDates = useMemo(() => getSevenDayWindow(windowStartYMD), [windowStartYMD]);

  const scopedKiosks = useMemo(
    () =>
      filterScopedKiosks(
        kiosks,
        sessionCapabilities.role,
        sessionCapabilities.assignedKioskIds,
        sessionCapabilities.assignedStoreIds
      ),
    [
      kiosks,
      sessionCapabilities.role,
      sessionCapabilities.assignedKioskIds,
      sessionCapabilities.assignedStoreIds,
    ]
  );

  const filteredKiosks = useMemo(() => {
    if (selectedStoreFilter === 'all') return scopedKiosks;
    if (selectedStoreFilter === '__unassigned__') {
      return scopedKiosks.filter((k) => !k.storeId || !storeMap.has(k.storeId));
    }
    return scopedKiosks.filter((k) => k.storeId === selectedStoreFilter);
  }, [scopedKiosks, selectedStoreFilter, storeMap]);

  const groupedKiosks = useMemo(
    () => groupKiosksByStore(filteredKiosks, stores),
    [filteredKiosks, stores]
  );

  const availableFilterStores = useMemo(() => {
    const usedIds = new Set(scopedKiosks.map((k) => k.storeId).filter(Boolean));
    const assignedSet = new Set(sessionCapabilities.assignedStoreIds || []);
    return stores.filter(
      (s) =>
        sessionCapabilities.canManageTakeawayChain ||
        usedIds.has(s.id) ||
        (sessionCapabilities.role === 'chain_manager' && assignedSet.has(s.id))
    );
  }, [
    stores,
    scopedKiosks,
    sessionCapabilities.canManageTakeawayChain,
    sessionCapabilities.role,
    sessionCapabilities.assignedStoreIds,
  ]);

  const hasUnassignedScopedKiosks = useMemo(
    () => scopedKiosks.some((k) => !k.storeId || !storeMap.has(k.storeId)),
    [scopedKiosks, storeMap]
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

  const canViewKioskHistory = Boolean(
    sessionCapabilities.canManageTakeawayChain ||
      sessionCapabilities.canManageAssignedKiosks ||
      sessionCapabilities.role === 'chain_manager' ||
      sessionCapabilities.role === 'store_manager'
  );

  const scopedKioskIdSet = useMemo(() => new Set(scopedKiosks.map((k) => k.id)), [scopedKiosks]);

  useEffect(() => {
    if (!historyDrawerOpen || !canViewKioskHistory || !onLoadKioskHistory) return;
    let cancelled = false;
    setHistoryLoading(true);
    void onLoadKioskHistory(historyKioskFilter !== 'all' ? historyKioskFilter : undefined)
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
  }, [historyDrawerOpen, historyKioskFilter, canViewKioskHistory, onLoadKioskHistory]);

  const filteredTakeawayHistoryLogs = useMemo(() => {
    if (!historyDrawerOpen || !canViewKioskHistory) return [];
    const byId = new Map<string, AuditLogEntry>();
    for (const item of fetchedHistoryLogs) {
      if (item.module === 'takeaway') byId.set(item.id, item);
    }
    for (const item of auditLogs) {
      if (item.module === 'takeaway') byId.set(item.id, item);
    }
    const q = historySearch.trim().toLowerCase();
    return sortAuditLogsList(Array.from(byId.values())).filter((entry) => {
      const entryKioskId = entry.kioskId || (entry.targetType === 'kiosk' ? entry.targetId : '');
      if (historyKioskFilter !== 'all') {
        if (entryKioskId !== historyKioskFilter) return false;
      } else if (!sessionCapabilities.canManageTakeawayChain && entryKioskId) {
        if (!scopedKioskIdSet.has(entryKioskId)) return false;
      }
      if (historyTargetFilter !== 'all' && entry.targetType !== historyTargetFilter) {
        return false;
      }
      if (!q) return true;
      const changesMatch = (entry.changes || []).some(
        (c) =>
          c.label.toLowerCase().includes(q) ||
          c.before.toLowerCase().includes(q) ||
          c.after.toLowerCase().includes(q)
      );
      return (
        entry.actorName.toLowerCase().includes(q) ||
        entry.targetLabel.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        auditActionLabel(entry.actionType).toLowerCase().includes(q) ||
        changesMatch
      );
    });
  }, [
    historyDrawerOpen,
    canViewKioskHistory,
    fetchedHistoryLogs,
    auditLogs,
    historyKioskFilter,
    historyTargetFilter,
    historySearch,
    sessionCapabilities.canManageTakeawayChain,
    scopedKioskIdSet,
  ]);

  function openKioskHistoryDrawer(kioskId: string | 'all') {
    setHistoryKioskFilter(kioskId);
    setHistoryTargetFilter('all');
    setHistorySearch('');
    setHistoryDrawerOpen(true);
  }

  async function handleRefreshKioskHistory() {
    if (!onLoadKioskHistory || historyLoading) return;
    setHistoryLoading(true);
    try {
      const logs = await onLoadKioskHistory(
        historyKioskFilter !== 'all' ? historyKioskFilter : undefined
      );
      setFetchedHistoryLogs(Array.isArray(logs) ? logs : []);
    } finally {
      setHistoryLoading(false);
    }
  }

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
          {canViewKioskHistory && (
            <button
              type="button"
              onClick={() => openKioskHistoryDrawer('all')}
              className="min-h-[44px] sm:min-h-[38px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
            >
              <History className="w-4 h-4 text-orange-600" />
              <span>Lịch sử quầy / ca</span>
            </button>
          )}

          {sessionCapabilities.canManageTakeawayChain && onCreateStore && (
            <button
              type="button"
              onClick={() => setStoreConfigOpen(true)}
              className="min-h-[44px] sm:min-h-[38px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
            >
              <Building2 className="w-4 h-4 text-orange-600" />
              <span>Cấu hình Cửa hàng</span>
            </button>
          )}

          {sessionCapabilities.canManageAssignedKiosks && (
            <button
              type="button"
              onClick={() => {
                setShiftModalKioskId(filteredKiosks[0]?.id || scopedKiosks[0]?.id || null);
                setShiftModalOpen(true);
              }}
              className="min-h-[44px] sm:min-h-[38px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
            >
              <CalendarPlus className="w-4 h-4 text-orange-600" />
              <span>Xếp ca nhân viên</span>
            </button>
          )}

          {(sessionCapabilities.canManageTakeawayChain ||
            (sessionCapabilities.role === 'chain_manager' &&
              (sessionCapabilities.assignedStoreIds?.length ?? 0) > 0)) && (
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
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-orange-600" />
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Danh sách điểm bán ({filteredKiosks.length})
            </h3>
            {!sessionCapabilities.canManageTakeawayChain &&
              (sessionCapabilities.role === 'chain_manager' ||
                sessionCapabilities.role === 'store_manager') && (
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                · Cửa hàng & quầy được gán
              </span>
            )}
          </div>

          {availableFilterStores.length > 0 && (
            <select
              value={selectedStoreFilter}
              onChange={(e) => setSelectedStoreFilter(e.target.value)}
              aria-label="Lọc quầy theo Cửa hàng"
              className="h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100"
            >
              <option value="all">Tất cả Cửa hàng ({scopedKiosks.length})</option>
              {availableFilterStores.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.code ? `${st.code} · ${st.name}` : st.name} ({unitTypeLabel(st.unitType)})
                </option>
              ))}
              {hasUnassignedScopedKiosks && (
                <option value="__unassigned__">Chưa gắn Cửa hàng</option>
              )}
            </select>
          )}
        </div>

        {filteredKiosks.length === 0 ? (
          <div className="p-8 text-center">
            <Store className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              Chưa có quầy Takeaway nào trong phạm vi hiển thị
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              {sessionCapabilities.canManageTakeawayChain
                ? 'Nhấn "Tạo quầy mới" để định vị điểm bán và cấu hình khung giờ ca.'
                : 'Liên hệ Quản trị viên hoặc Quản lý chuỗi để gán Cửa hàng / quầy phụ trách.'}
            </p>
          </div>
        ) : (
          <div>
            {groupedKiosks.map((group) => (
              <div key={group.storeId || '__unassigned__'}>
                {stores.length > 0 && (
                  <div className="px-4 py-2 bg-zinc-50 dark:bg-zinc-950/70 border-y border-zinc-200 dark:border-zinc-800 first:border-t-0 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2 className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                      <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                        {group.storeLabel}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                      {group.kiosks.length} quầy
                    </span>
                  </div>
                )}
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {group.kiosks.map((k) => {
                    const canManageThis = canUserManageKiosk(
                      sessionCapabilities.role,
                      sessionCapabilities.assignedKioskIds,
                      k.id,
                      sessionCapabilities.assignedStoreIds,
                      k.storeId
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
                        onClick={() => openKioskHistoryDrawer(k.id)}
                        className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                      >
                        <History className="w-3.5 h-3.5 text-orange-600" />
                        <span>Lịch sử</span>
                      </button>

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
              </div>
            ))}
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
              {filteredKiosks.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-zinc-500 dark:text-zinc-400">
                    Chưa có quầy nào để hiển thị lịch phân ca.
                  </td>
                </tr>
              ) : (
                filteredKiosks.map((k) => {
                  const canManageThis = canUserManageKiosk(
                    sessionCapabilities.role,
                    sessionCapabilities.assignedKioskIds,
                    k.id,
                    sessionCapabilities.assignedStoreIds,
                    k.storeId
                  );
                  const kioskStore = k.storeId ? storeMap.get(k.storeId) : undefined;
                  return (
                    <tr key={k.id}>
                      <td className="py-2.5 px-3 border-r border-zinc-200 dark:border-zinc-800 sticky left-0 bg-white dark:bg-zinc-900 z-10 align-top">
                        <div className="font-mono font-bold text-orange-700 dark:text-orange-400">
                          {k.code}
                        </div>
                        <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 line-clamp-2">
                          {k.name}
                        </div>
                        {kioskStore && (
                          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                            {kioskStore.name}
                          </div>
                        )}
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
                                  const staffUser = userMap.get(s.userId);
                                  const staffName = staffUser?.internalName || s.userId;
                                  const canInterveneThisShift =
                                    canManageThis &&
                                    canActorInterveneAttendance({
                                      actorUserId:
                                        currentUser?.id || sessionCapabilities.staffId || undefined,
                                      actorUid: currentUser?.linkedUid || undefined,
                                      actorRole: sessionCapabilities.role,
                                      actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
                                      actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
                                      actorStoreId: currentUser?.storeId,
                                      actorDepartment: currentUser?.department,
                                      kiosks,
                                      target: staffUser || {
                                        id: s.userId,
                                        role: 'staff',
                                        storeId: k.storeId,
                                        assignedKioskIds: [s.kioskId],
                                      },
                                    });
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
                                      {canInterveneThisShift && (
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
        stores={
          sessionCapabilities.canManageTakeawayChain
            ? stores
            : stores.filter(
                (s) =>
                  sessionCapabilities.assignedStoreIds?.includes(s.id) ||
                  editingKiosk?.storeId === s.id
              )
        }
        canEditStore={
          sessionCapabilities.canManageTakeawayChain ||
          sessionCapabilities.role === 'chain_manager'
        }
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
        users={assignableShiftUsers}
        existingShifts={shifts}
        openings={openings}
        assignments={assignments}
        dayOffs={dayOffs}
        defaultKioskId={shiftModalKioskId}
        onClose={() => setShiftModalOpen(false)}
        onSubmit={onCreateShifts}
      />

      {onCreateStore && onUpdateStore && onToggleStoreActive && onDeleteStore && (
        <StoreConfigModal
          open={storeConfigOpen}
          onClose={() => setStoreConfigOpen(false)}
          stores={stores}
          kiosks={kiosks}
          users={users}
          onCreateStore={onCreateStore}
          onUpdateStore={onUpdateStore}
          onToggleStoreActive={onToggleStoreActive}
          onDeleteStore={onDeleteStore}
        />
      )}

      {historyDrawerOpen && canViewKioskHistory && (
        <div className="fixed inset-0 z-50 flex justify-end bg-zinc-950/60 backdrop-blur-[2px]">
          <div className="w-full max-w-xl bg-white dark:bg-zinc-900 h-[100dvh] flex flex-col border-l border-zinc-200 dark:border-zinc-800 shadow-xl">
            <div className="bg-zinc-950 dark:bg-[#232427] text-white border-b border-zinc-800 pt-safe shrink-0">
              <div className="px-4 sm:px-5 py-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-orange-400">
                    Quầy Takeaway · Lưu vết thao tác
                  </div>
                  <h3 className="text-base font-bold text-white truncate mt-0.5">
                    {historyKioskFilter === 'all'
                      ? 'Lịch sử thao tác Quầy & Ca'
                      : (() => {
                          const targetK = scopedKiosks.find((x) => x.id === historyKioskFilter);
                          return targetK ? `${targetK.code} · ${targetK.name}` : 'Lịch sử quầy Takeaway';
                        })()}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryDrawerOpen(false)}
                  aria-label="Đóng lịch sử quầy"
                  className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl hover:bg-zinc-900 active:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white shrink-0 cursor-pointer touch-manipulation"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5 bg-zinc-50/70 dark:bg-zinc-950/60 shrink-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={historyKioskFilter}
                  onChange={(e) => setHistoryKioskFilter(e.target.value)}
                  aria-label="Chọn quầy xem lịch sử"
                  className="h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-800 dark:text-zinc-100"
                >
                  <option value="all">Tất cả quầy trong phạm vi ({scopedKiosks.length})</option>
                  {scopedKiosks.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.code} · {k.name}
                    </option>
                  ))}
                </select>

                <select
                  value={historyTargetFilter}
                  onChange={(e) =>
                    setHistoryTargetFilter(e.target.value as 'all' | AuditLogTargetType)
                  }
                  aria-label="Lọc loại thao tác quầy"
                  className="h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-800 dark:text-zinc-100"
                >
                  <option value="all">Mọi hoạt động Takeaway</option>
                  <option value="kiosk">Cấu hình Quầy Takeaway</option>
                  <option value="kiosk_shift">Xếp & Hủy ca Takeaway</option>
                  <option value="attendance">Chấm công GPS</option>
                  <option value="feedback">Phản hồi điểm bán</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <ClearableInput
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    onClear={() => setHistorySearch('')}
                    clearButtonLabel="Xóa tìm kiếm lịch sử quầy"
                    placeholder="Tìm người thao tác, ca làm, phản hồi..."
                    className="w-full h-10 pl-8 pr-8 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                  />
                </div>
                {onLoadKioskHistory && (
                  <button
                    type="button"
                    disabled={historyLoading}
                    onClick={() => void handleRefreshKioskHistory()}
                    className="h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 disabled:opacity-60 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${historyLoading ? 'animate-spin' : ''}`} />
                    <span>Làm mới</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              <AuditHistoryTimeline
                logs={filteredTakeawayHistoryLogs}
                loading={historyLoading}
                showModuleLabel={false}
                maxHeightClass="max-h-none"
                emptyTitle="Chưa có lịch sử thao tác Takeaway nào"
                emptyDescription="Mọi thay đổi cấu hình quầy, xếp/hủy ca, chấm công GPS và phản hồi điểm bán sẽ được lưu vết tại đây."
                hasActiveFilters={
                  historyKioskFilter !== 'all' ||
                  historyTargetFilter !== 'all' ||
                  historySearch.trim().length > 0
                }
                onResetFilters={() => {
                  setHistoryKioskFilter('all');
                  setHistoryTargetFilter('all');
                  setHistorySearch('');
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
