import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Loader2,
  MapPin,
  Store,
  User as UserIcon,
} from 'lucide-react';
import type {
  Assignment,
  KioskAttendance,
  KioskShift,
  OpeningAttendance,
  OpeningEvent,
  StaffDayOff,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
  UserRole,
} from '../shared/types';
import {
  canActorManageUnitScope,
  isSelfAttendanceRole,
} from '../lib/firestoreValidation';
import {
  addDays,
  addMonths,
  enumerateDates,
  formatDisplayDate,
  formatFullDisplayDate,
  formatYMD,
  getMonthEnd,
  getMonthStart,
  getWeekStartMonday,
  parseYMD,
} from '../utils/scheduleUtils';
import {
  buildUnifiedScheduleItems,
  summarizeUnifiedScheduleStats,
  type UnifiedScheduleItem,
  type UnifiedScheduleSource,
} from '../utils/unifiedOpsUtils';
import { exportUnifiedScheduleToExcel } from '../utils/exportReports';
import { ClearableInput } from './ClearableFields';

interface UnifiedScheduleViewProps {
  currentUser: UserProfile;
  sessionRole: UserRole;
  canAccessOpening: boolean;
  canAccessTakeaway: boolean;
  assignedStoreIds: string[];
  assignedKioskIds: string[];
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  openings: OpeningEvent[];
  assignments: Assignment[];
  dayOffs: StaffDayOff[];
  shifts: KioskShift[];
  attendances: KioskAttendance[];
  openingAttendances?: OpeningAttendance[];
  users: UserProfile[];
  onOpenOpeningSchedule?: () => void;
  onOpenTakeawayAttendance?: () => void;
  onOpenOpeningDayOff?: () => void;
  onBack?: () => void;
}

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function getWeekdayShort(ymd: string): string {
  const dow = parseYMD(ymd).getDay();
  return dow === 0 ? 'CN' : `T${dow + 1}`;
}

function sourceBadgeMeta(source: UnifiedScheduleSource): {
  label: string;
  dotClass: string;
  borderClass: string;
  textClass: string;
} {
  if (source === 'opening') {
    return {
      label: 'Khai Trương',
      dotClass: 'bg-orange-500',
      borderClass: 'border-orange-200/90 dark:border-orange-500/30 bg-orange-50/70 dark:bg-orange-950/20',
      textClass: 'text-orange-700 dark:text-orange-300',
    };
  }
  if (source === 'takeaway') {
    return {
      label: 'Quầy Takeaway',
      dotClass: 'bg-sky-500',
      borderClass: 'border-sky-200/90 dark:border-sky-500/30 bg-sky-50/70 dark:bg-sky-950/20',
      textClass: 'text-sky-700 dark:text-sky-300',
    };
  }
  return {
    label: 'Ngày OFF',
    dotClass: 'bg-stone-500',
    borderClass: 'border-stone-200/90 dark:border-stone-700 bg-stone-100/75 dark:bg-zinc-800/60',
    textClass: 'text-stone-700 dark:text-stone-300',
  };
}

export const UnifiedScheduleView: React.FC<UnifiedScheduleViewProps> = ({
  currentUser,
  sessionRole,
  canAccessOpening,
  canAccessTakeaway,
  assignedStoreIds,
  assignedKioskIds,
  stores,
  kiosks,
  openings,
  assignments,
  dayOffs,
  shifts,
  attendances,
  openingAttendances = [],
  users,
  onOpenOpeningSchedule,
  onOpenTakeawayAttendance,
  onOpenOpeningDayOff,
  onBack,
}) => {
  const todayYMD = useMemo(() => formatYMD(new Date()), []);
  const isStaff = isSelfAttendanceRole(sessionRole);

  const [viewMode, setViewMode] = useState<'week' | 'month'>('week');
  const [anchorYMD, setAnchorYMD] = useState<string>(todayYMD);
  const [selectedYMD, setSelectedYMD] = useState<string>(todayYMD);
  const [onlyMine, setOnlyMine] = useState<boolean>(isStaff);
  const [onlyConflicts, setOnlyConflicts] = useState<boolean>(false);
  const [sourceFilter, setSourceFilter] = useState<'all' | UnifiedScheduleSource>('all');
  const [storeFilter, setStoreFilter] = useState<string>('all');
  const [userFilter, setUserFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [exporting, setExporting] = useState<boolean>(false);

  const rangeBounds = useMemo(() => {
    if (viewMode === 'week') {
      const startYMD = getWeekStartMonday(anchorYMD);
      const endYMD = addDays(startYMD, 6);
      return {
        startYMD,
        endYMD,
        dates: enumerateDates(startYMD, endYMD),
      };
    }
    const startYMD = getMonthStart(anchorYMD);
    const endYMD = getMonthEnd(anchorYMD);
    return {
      startYMD,
      endYMD,
      dates: enumerateDates(startYMD, endYMD),
    };
  }, [anchorYMD, viewMode]);

  const monthLeadingEmptyCount = useMemo(() => {
    if (viewMode !== 'month') return 0;
    const dow = parseYMD(rangeBounds.startYMD).getDay(); // 0=Sun..6=Sat
    return dow === 0 ? 6 : dow - 1;
  }, [rangeBounds.startYMD, viewMode]);

  const scopedStores = useMemo(() => {
    return stores.filter((s) => {
      if (!s.isActive) return false;
      if (isStaff) {
        return (
          s.id === currentUser.storeId ||
          (currentUser.assignedStoreIds || []).includes(s.id)
        );
      }
      return canActorManageUnitScope({
        actorRole: sessionRole,
        actorAssignedStoreIds: assignedStoreIds,
        actorAssignedKioskIds: assignedKioskIds,
        storeId: s.id,
      });
    });
  }, [stores, isStaff, currentUser.storeId, currentUser.assignedStoreIds, sessionRole, assignedStoreIds, assignedKioskIds]);

  const allItemsInRange = useMemo(
    () =>
      buildUnifiedScheduleItems({
        openings,
        assignments,
        dayOffs,
        kiosks,
        shifts,
        attendances,
        openingAttendances,
        stores,
        users,
        startYMD: rangeBounds.startYMD,
        endYMD: rangeBounds.endYMD,
        actorRole: sessionRole,
        actorUserId: currentUser.id,
        actorUid: currentUser.linkedUid,
        actorStoreId: currentUser.storeId,
        actorDepartment: currentUser.department,
        actorAssignedStoreIds: assignedStoreIds,
        actorAssignedKioskIds: assignedKioskIds,
        canAccessOpening,
        canAccessTakeaway,
        onlyMine,
        storeFilter,
        userFilter,
        sourceFilter,
        searchQuery,
      }),
    [
      openings,
      assignments,
      dayOffs,
      kiosks,
      shifts,
      attendances,
      openingAttendances,
      stores,
      users,
      rangeBounds.startYMD,
      rangeBounds.endYMD,
      sessionRole,
      currentUser.id,
      currentUser.linkedUid,
      currentUser.storeId,
      currentUser.department,
      assignedStoreIds,
      assignedKioskIds,
      canAccessOpening,
      canAccessTakeaway,
      onlyMine,
      storeFilter,
      userFilter,
      sourceFilter,
      searchQuery,
    ]
  );

  const visibleItems = useMemo(
    () => (onlyConflicts ? allItemsInRange.filter((i) => i.hasConflict) : allItemsInRange),
    [allItemsInRange, onlyConflicts]
  );

  const stats = useMemo(
    () => summarizeUnifiedScheduleStats(allItemsInRange),
    [allItemsInRange]
  );

  const staffFilterOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; code: string }>();
    for (const u of users) {
      if (!u.isActive) continue;
      map.set(u.id, { id: u.id, name: u.internalName, code: u.staffCode || '' });
    }
    for (const item of allItemsInRange) {
      if (!map.has(item.userId)) {
        map.set(item.userId, { id: item.userId, name: item.userName, code: item.userCode });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [users, allItemsInRange]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, UnifiedScheduleItem[]>();
    for (const d of rangeBounds.dates) map.set(d, []);
    for (const item of visibleItems) {
      const list = map.get(item.workDate);
      if (list) list.push(item);
      else map.set(item.workDate, [item]);
    }
    return map;
  }, [rangeBounds.dates, visibleItems]);

  const activeSelectedDate = useMemo(() => {
    if (selectedYMD >= rangeBounds.startYMD && selectedYMD <= rangeBounds.endYMD) {
      return selectedYMD;
    }
    return rangeBounds.startYMD;
  }, [selectedYMD, rangeBounds.startYMD, rangeBounds.endYMD]);

  const selectedDayItems = useMemo(
    () => itemsByDate.get(activeSelectedDate) || [],
    [itemsByDate, activeSelectedDate]
  );

  const periodLabel = useMemo(() => {
    if (viewMode === 'week') {
      return `${formatDisplayDate(rangeBounds.startYMD)} – ${formatFullDisplayDate(rangeBounds.endYMD)}`;
    }
    const [y, m] = rangeBounds.startYMD.split('-');
    return `Tháng ${Number(m)}/${y}`;
  }, [viewMode, rangeBounds.startYMD, rangeBounds.endYMD]);

  const handleShiftPeriod = (delta: -1 | 0 | 1) => {
    if (delta === 0) {
      setAnchorYMD(todayYMD);
      setSelectedYMD(todayYMD);
      return;
    }
    const nextAnchor =
      viewMode === 'week'
        ? addDays(anchorYMD, delta * 7)
        : addMonths(anchorYMD, delta);
    setAnchorYMD(nextAnchor);
    setSelectedYMD(nextAnchor);
  };

  const handleOpenItemSource = (item: UnifiedScheduleItem) => {
    if (item.source === 'opening' && onOpenOpeningSchedule) {
      onOpenOpeningSchedule();
      return;
    }
    if (item.source === 'takeaway' && onOpenTakeawayAttendance) {
      onOpenTakeawayAttendance();
      return;
    }
    if (item.source === 'dayoff' && onOpenOpeningDayOff) {
      onOpenOpeningDayOff();
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const storeLabel =
        storeFilter === 'all'
          ? 'Tất cả đơn vị trong phạm vi'
          : scopedStores.find((s) => s.id === storeFilter)?.name || storeFilter;
      await exportUnifiedScheduleToExcel({
        items: visibleItems,
        periodLabel,
        scopeLabel: onlyMine ? `Cá nhân · ${currentUser.internalName}` : storeLabel,
      });
    } finally {
      setExporting(false);
    }
  };

  const renderScheduleCard = (item: UnifiedScheduleItem, compact = false) => {
    const meta = sourceBadgeMeta(item.source);
    return (
      <div
        key={item.id}
        className={`rounded-xl border p-3 transition-colors ${meta.borderClass} ${
          item.hasConflict ? 'ring-1 ring-red-500/60 dark:ring-red-400/50' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              <span className={`inline-block w-2 h-2 rounded-full ${meta.dotClass}`} />
              <span className={meta.textClass}>{meta.label}</span>
              <span className="text-zinc-400">·</span>
              <span className="font-mono tabular-nums text-zinc-700 dark:text-zinc-200">
                {item.timeLabel}
              </span>
            </div>
            <p className="mt-1 text-xs font-bold text-zinc-900 dark:text-zinc-100 leading-snug">
              {item.title}
            </p>
            {!compact && (
              <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400 truncate">
                {item.subtitle}
              </p>
            )}
          </div>
          <span
            className={`shrink-0 text-[11px] font-semibold ${
              item.statusTone === 'ok'
                ? 'text-emerald-700 dark:text-emerald-400'
                : item.statusTone === 'bad'
                ? 'text-red-700 dark:text-red-400'
                : item.statusTone === 'warn'
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            {item.statusLabel}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-600 dark:text-zinc-300">
          <div className="flex items-center gap-1.5 min-w-0">
            <UserIcon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <span className="font-medium truncate">
              {item.userName}
              {item.userCode ? ` (${item.userCode})` : ''}
            </span>
          </div>
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
            {item.storeName}
          </span>
        </div>

        {item.hasConflict && item.conflictReasons.length > 0 && (
          <div className="mt-2 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50/90 dark:bg-red-950/30 px-2.5 py-1.5 text-[11px] text-red-700 dark:text-red-300 flex items-start gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{item.conflictReasons[0]}</span>
          </div>
        )}

        <div className="mt-2.5 pt-2 border-t border-black/5 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleOpenItemSource(item)}
            className="min-h-[36px] inline-flex items-center gap-1 text-[11px] font-semibold text-orange-700 dark:text-orange-300 hover:underline"
          >
            <span>
              {item.source === 'opening'
                ? 'Mở Khai Trương'
                : item.source === 'takeaway'
                ? 'Mở Chấm công Quầy'
                : 'Mở Lịch OFF'}
            </span>
            <ExternalLink className="w-3 h-3" />
          </button>

          {item.mapsUrl && (
            <a
              href={item.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[36px] inline-flex items-center gap-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
            >
              <MapPin className="w-3 h-3" />
              <span>Bản đồ</span>
            </a>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors shrink-0"
                title="Quay lại"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <div className="flex items-center gap-2">
                <CalendarDays className="w-5 h-5 text-[#ea580c] shrink-0" />
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                  Lịch tổng hợp đa phân hệ
                </h2>
              </div>
              <p className="mt-1 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                Gộp lịch chạy Khai Trương, ca trực Quầy Takeaway và ngày nghỉ OFF kèm cảnh báo trùng lịch chéo.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-zinc-200 dark:border-zinc-700 p-1 bg-zinc-50 dark:bg-zinc-800">
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                  viewMode === 'week'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                Theo tuần
              </button>
              <button
                type="button"
                onClick={() => setViewMode('month')}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                  viewMode === 'month'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                Theo tháng
              </button>
            </div>

            <div className="inline-flex items-center rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => handleShiftPeriod(-1)}
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 rounded-l-xl"
                aria-label="Kỳ trước"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleShiftPeriod(0)}
                className="min-h-[40px] px-3 text-xs font-bold font-mono tabular-nums text-zinc-800 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 border-x border-zinc-200 dark:border-zinc-700"
              >
                {periodLabel}
              </button>
              <button
                type="button"
                onClick={() => handleShiftPeriod(1)}
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 rounded-r-xl"
                aria-label="Kỳ sau"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>Xuất Excel</span>
            </button>
          </div>
        </div>

        {/* Source tabs & Filters */}
        <div className="mt-4 pt-4 border-t border-zinc-200/80 dark:border-zinc-800 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `Tất cả (${stats.totalItems})` },
                ...(canAccessOpening
                  ? [{ id: 'opening', label: `Khai Trương (${stats.openingCount})` }]
                  : []),
                ...(canAccessTakeaway
                  ? [{ id: 'takeaway', label: `Quầy Takeaway (${stats.takeawayCount})` }]
                  : []),
                { id: 'dayoff', label: `Ngày OFF (${stats.dayOffCount})` },
              ] as Array<{ id: 'all' | UnifiedScheduleSource; label: string }>
            ).map((tab) => {
              const active = sourceFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSourceFilter(tab.id)}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold font-mono tabular-nums border transition-colors ${
                    active
                      ? 'bg-[#ea580c] border-[#ea580c] text-white'
                      : 'bg-zinc-50 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}

            {!isStaff && (
              <button
                type="button"
                onClick={() => setOnlyMine((prev) => !prev)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                  onlyMine
                    ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100 text-white dark:text-zinc-900'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                }`}
              >
                {onlyMine ? 'Đang xem: Chỉ lịch của tôi' : 'Chỉ lịch của tôi'}
              </button>
            )}

            {stats.conflictCount > 0 && (
              <button
                type="button"
                onClick={() => setOnlyConflicts((prev) => !prev)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 font-mono tabular-nums transition-colors ${
                  onlyConflicts
                    ? 'bg-red-600 border-red-600 text-white'
                    : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800/60 text-red-700 dark:text-red-300'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Trùng lịch ({stats.conflictCount})</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {scopedStores.length > 0 && (
              <div className="relative">
                <Store className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={storeFilter}
                  onChange={(e) => setStoreFilter(e.target.value)}
                  className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100"
                  aria-label="Lọc theo Cửa hàng"
                >
                  <option value="all">Tất cả cửa hàng / đơn vị</option>
                  {scopedStores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!isStaff && !onlyMine && (
              <div className="relative">
                <UserIcon className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={userFilter}
                  onChange={(e) => setUserFilter(e.target.value)}
                  className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100"
                  aria-label="Lọc theo Nhân sự"
                >
                  <option value="all">Tất cả nhân sự trong phạm vi</option>
                  {staffFilterOptions.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                      {u.code ? ` (${u.code})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={!isStaff && !onlyMine ? '' : 'sm:col-span-2 lg:col-span-2'}>
              <ClearableInput
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onClear={() => setSearchQuery('')}
                placeholder="Tìm nhân sự, điểm khai trương, quầy, ca..."
                className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3.5 text-xs text-zinc-900 dark:text-zinc-100"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            Tổng lịch trong kỳ
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {stats.totalItems}
          </div>
          <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            {stats.conflictCount > 0 ? `${stats.conflictCount} mục cần rà trùng lịch` : 'Không có xung đột lịch'}
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <div className="text-[11px] font-semibold text-orange-700 dark:text-orange-400">
            Lịch Khai Trương
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {stats.openingCount}
          </div>
          <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            Phân công theo điểm
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <div className="text-[11px] font-semibold text-sky-700 dark:text-sky-400">
            Ca Quầy Takeaway
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {stats.takeawayCount}
          </div>
          <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            Ca làm việc đang mở
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <div className="text-[11px] font-semibold text-stone-600 dark:text-stone-400">
            Ngày nghỉ OFF
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {stats.dayOffCount}
          </div>
          <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            Đã đăng ký nghỉ phép
          </div>
        </div>
      </div>

      {/* Mobile Day Scroller + Selected Day Agenda */}
      <div className="md:hidden space-y-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {rangeBounds.dates.map((ymd) => {
            const list = itemsByDate.get(ymd) || [];
            const isSelected = ymd === activeSelectedDate;
            const hasConflict = list.some((i) => i.hasConflict);
            return (
              <button
                key={ymd}
                type="button"
                onClick={() => setSelectedYMD(ymd)}
                className={`min-w-[58px] min-h-[56px] shrink-0 rounded-xl border px-2.5 py-2 flex flex-col items-center justify-center transition-colors ${
                  isSelected
                    ? 'bg-[#ea580c] border-[#ea580c] text-white'
                    : ymd === todayYMD
                    ? 'bg-orange-50/70 dark:bg-orange-950/25 border-orange-200 dark:border-orange-700 text-zinc-900 dark:text-zinc-100'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200'
                }`}
              >
                <span className="text-[10px] font-semibold opacity-80">
                  {getWeekdayShort(ymd)}
                </span>
                <span className="text-xs font-bold font-mono tabular-nums">
                  {formatDisplayDate(ymd)}
                </span>
                <span
                  className={`mt-0.5 text-[10px] font-mono tabular-nums ${
                    hasConflict && !isSelected
                      ? 'text-red-600 dark:text-red-400 font-bold'
                      : 'opacity-80'
                  }`}
                >
                  {list.length} mục
                </span>
              </button>
            );
          })}
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 font-mono tabular-nums">
              {getWeekdayShort(activeSelectedDate)} · {formatFullDisplayDate(activeSelectedDate)}
            </h3>
            <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
              {selectedDayItems.length} lịch trình
            </span>
          </div>
          {selectedDayItems.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Không có lịch Khai Trương, Ca Quầy hay OFF trong ngày này.
            </div>
          ) : (
            <div className="space-y-2.5">
              {selectedDayItems.map((item) => renderScheduleCard(item))}
            </div>
          )}
        </div>
      </div>

      {/* Desktop View: Week 7-Column Board OR Month Grid + Day Agenda */}
      <div className="hidden md:block space-y-4">
        {viewMode === 'week' ? (
          <div className="grid grid-cols-7 gap-3">
            {rangeBounds.dates.map((ymd) => {
              const dayItems = itemsByDate.get(ymd) || [];
              const isToday = ymd === todayYMD;
              return (
                <div
                  key={ymd}
                  className={`rounded-2xl border p-3 flex flex-col gap-2.5 min-h-[260px] ${
                    isToday
                      ? 'border-orange-300 dark:border-orange-700 bg-orange-50/30 dark:bg-orange-950/10'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
                  }`}
                >
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-200/80 dark:border-zinc-800">
                    <div>
                      <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                        {getWeekdayShort(ymd)}
                      </div>
                      <div className="text-sm font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                        {formatDisplayDate(ymd)}
                      </div>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                      {dayItems.length}
                    </span>
                  </div>

                  {dayItems.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center text-[11px] text-zinc-400 dark:text-zinc-500 text-center">
                      Trống lịch
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {dayItems.map((item) => renderScheduleCard(item, true))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
              <div className="grid grid-cols-7 gap-2 mb-2">
                {WEEKDAY_LABELS.map((w) => (
                  <div
                    key={w}
                    className="text-center text-[11px] font-bold text-zinc-500 dark:text-zinc-400 py-1"
                  >
                    {w}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-2">
                {Array.from({ length: monthLeadingEmptyCount }).map((_, idx) => (
                  <div key={`empty_${idx}`} className="min-h-[92px] rounded-xl bg-zinc-50/50 dark:bg-zinc-950/30" />
                ))}
                {rangeBounds.dates.map((ymd) => {
                  const dayItems = itemsByDate.get(ymd) || [];
                  const isSelected = ymd === activeSelectedDate;
                  const isToday = ymd === todayYMD;
                  const opCount = dayItems.filter((i) => i.source === 'opening').length;
                  const tkCount = dayItems.filter((i) => i.source === 'takeaway').length;
                  const offCount = dayItems.filter((i) => i.source === 'dayoff').length;
                  const conflictCount = dayItems.filter((i) => i.hasConflict).length;

                  return (
                    <button
                      key={ymd}
                      type="button"
                      onClick={() => setSelectedYMD(ymd)}
                      className={`min-h-[96px] rounded-xl border p-2.5 text-left flex flex-col justify-between transition-colors ${
                        isSelected
                          ? 'border-[#ea580c] bg-orange-50/70 dark:bg-orange-950/30 ring-1 ring-[#ea580c]/40'
                          : isToday
                          ? 'border-orange-300 dark:border-orange-700 bg-white dark:bg-zinc-900'
                          : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/70'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="text-xs font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                          {Number(ymd.slice(8, 10))}
                        </span>
                        {conflictCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-red-600 dark:text-red-400 font-mono tabular-nums">
                            <AlertTriangle className="w-3 h-3" />
                            {conflictCount}
                          </span>
                        )}
                      </div>

                      <div className="space-y-0.5 text-[11px] font-mono tabular-nums">
                        {opCount > 0 && (
                          <div className="text-orange-700 dark:text-orange-300 font-semibold">
                            KT: {opCount}
                          </div>
                        )}
                        {tkCount > 0 && (
                          <div className="text-sky-700 dark:text-sky-300 font-semibold">
                            Quầy: {tkCount}
                          </div>
                        )}
                        {offCount > 0 && (
                          <div className="text-stone-600 dark:text-stone-400">
                            OFF: {offCount}
                          </div>
                        )}
                        {dayItems.length === 0 && (
                          <div className="text-zinc-400 dark:text-zinc-600 text-[10px]">—</div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#ea580c]" />
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 font-mono tabular-nums">
                    Chi tiết ngày {getWeekdayShort(activeSelectedDate)} ·{' '}
                    {formatFullDisplayDate(activeSelectedDate)}
                  </h3>
                </div>
                <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                  {selectedDayItems.length} lịch trình
                </span>
              </div>

              {selectedDayItems.length === 0 ? (
                <div className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  Không có lịch Khai Trương, Ca Quầy hay OFF trong ngày đã chọn.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {selectedDayItems.map((item) => renderScheduleCard(item))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
