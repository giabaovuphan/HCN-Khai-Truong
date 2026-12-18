import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Calendar as CalendarIcon,
  CalendarOff,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  LayoutGrid,
  List,
  MapPin,
  Navigation,
  Plus,
  Search,
  SlidersHorizontal,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  Assignment,
  ConfirmationStatus,
  OpeningEvent,
  RespondAssignmentOptions,
  ScheduleConflict,
  SendUpcoming24hRemindersResult,
  StaffDayOff,
  UserProfile,
  WorkSession,
} from '../shared/types';
import {
  addDays,
  addMonths,
  collectUpcoming24hPendingReminders,
  computeScheduleOverviewStats,
  confirmationLabel,
  evaluateOpeningConfirmAction,
  filterScheduleForDisplayAndExport,
  formatDateRunsSummary,
  formatDisplayDate,
  formatFullDisplayDate,
  formatYMD,
  type GanttBarSegment,
  getGoogleMapsDirectionsUrl,
  getOpeningEffectiveDates,
  getOpeningLocationMissingInfo,
  getVisibleDatesForScale,
  getWeekdayLabel,
  groupContiguousDateRuns,
  hasNavigableOpeningLocation,
  parseYMD,
  partitionGanttPersonnelRows,
  sessionLabel,
  WEEK_PAN_BEFORE_DAYS,
  WEEK_VISIBLE_DAYS,
} from '../utils/scheduleUtils';
import { computeVirtualWindow } from '../utils/virtualScroll';
import { ClearableInput } from './ClearableFields';
import { DateInputDMY } from './DateTimeInputs';
import { DayOffCellModal, type SelectedDayOffCell } from './DayOffCellModal';

const UpcomingRemindersModal = lazy(() =>
  import('./UpcomingRemindersModal').then((m) => ({ default: m.UpcomingRemindersModal }))
);

const EMPTY_ASSIGNMENTS: Assignment[] = [];

const SHIFT_FILTER_OPTIONS: ReadonlyArray<{
  id: WorkSession;
  label: string;
  dotClass: string;
  activeDotClass: string;
}> = [
  { id: 'morning', label: 'Sáng', dotClass: 'bg-amber-400', activeDotClass: 'bg-amber-200' },
  { id: 'afternoon', label: 'Chiều', dotClass: 'bg-orange-500', activeDotClass: 'bg-orange-200' },
  { id: 'evening', label: 'Tối', dotClass: 'bg-indigo-500', activeDotClass: 'bg-indigo-200' },
  { id: 'full_day', label: 'Cả ngày', dotClass: 'bg-emerald-500', activeDotClass: 'bg-emerald-200' },
];

const STATUS_FILTER_OPTIONS: ReadonlyArray<{
  id: ConfirmationStatus;
  label: string;
  dotClass: string;
  activeDesktopClass: string;
  activeMobileClass: string;
}> = [
  {
    id: 'confirmed',
    label: 'Đã xác nhận',
    dotClass: 'bg-emerald-500',
    activeDesktopClass: 'bg-emerald-600 text-white shadow-xs',
    activeMobileClass: 'bg-emerald-600 border-emerald-600 text-white',
  },
  {
    id: 'pending',
    label: 'Chờ xác nhận',
    dotClass: 'bg-amber-500',
    activeDesktopClass: 'bg-amber-500 text-white shadow-xs',
    activeMobileClass: 'bg-amber-500 border-amber-500 text-white',
  },
  {
    id: 'busy',
    label: 'Báo bận',
    dotClass: 'bg-red-500',
    activeDesktopClass: 'bg-red-600 text-white shadow-xs',
    activeMobileClass: 'bg-red-600 border-red-600 text-white',
  },
];

interface GanttTimelineViewProps {
  currentUser: UserProfile;
  canManageSchedule: boolean;
  canScheduleOpenings?: boolean;
  users: UserProfile[];
  openings: OpeningEvent[];
  assignments: Assignment[];
  dayOffs?: StaffDayOff[];
  conflicts: ScheduleConflict[];
  conflictedAssignmentIds: Set<string>;
  onOpenCreate: () => void;
  onOpenDayOff?: () => void;
  onRemindUpcoming24h?: () => Promise<SendUpcoming24hRemindersResult>;
  onSelectOpening: (opening: OpeningEvent) => void;
  onQuickRespond: (
    openingId: string,
    status: ConfirmationStatus,
    busyNote?: string,
    options?: RespondAssignmentOptions
  ) => Promise<void>;
}

export const GanttTimelineView: React.FC<GanttTimelineViewProps> = React.memo(({
  currentUser,
  canManageSchedule,
  canScheduleOpenings,
  users,
  openings,
  assignments,
  dayOffs = [],
  conflicts,
  conflictedAssignmentIds,
  onOpenCreate,
  onOpenDayOff,
  onRemindUpcoming24h,
  onSelectOpening,
  onQuickRespond,
}) => {
  const [todayYMD, setTodayYMD] = useState<string>(() => formatYMD(new Date()));
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const syncToday = () => {
      const now = new Date();
      const next = formatYMD(now);
      setTodayYMD((prev) => (prev === next ? prev : next));
      setNowMs(now.getTime());
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncToday();
      }
    };
    window.addEventListener('focus', syncToday);
    document.addEventListener('visibilitychange', handleVisibility);
    const intervalId = window.setInterval(syncToday, 60_000);
    return () => {
      window.removeEventListener('focus', syncToday);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, []);

  const [anchorDate, setAnchorDate] = useState<string>(() => formatYMD(new Date()));
  const [scaleMode, setScaleMode] = useState<'week' | 'month'>('week');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSessions, setSelectedSessions] = useState<WorkSession[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<ConfirmationStatus[]>([]);
  const [showCancelled, setShowCancelled] = useState(false);
  const [onlyMySchedule, setOnlyMySchedule] = useState(false);
  const [isUnscheduledExpanded, setIsUnscheduledExpanded] = useState(false);

  function toggleSessionFilter(session: WorkSession) {
    setSelectedSessions((prev) =>
      prev.includes(session) ? prev.filter((s) => s !== session) : [...prev, session]
    );
  }

  function toggleStatusFilter(status: ConfirmationStatus) {
    setSelectedStatuses((prev) =>
      prev.includes(status) ? prev.filter((s) => s !== status) : [...prev, status]
    );
  }
  const [viewMode, setViewMode] = useState<'gantt' | 'events'>('gantt');
  const [eventsSubView, setEventsSubView] = useState<'list' | 'timeline'>('list');
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [weekCenterTick, setWeekCenterTick] = useState(0);
  const [selectedDayOffCell, setSelectedDayOffCell] = useState<SelectedDayOffCell | null>(null);
  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [quickBusyOpeningId, setQuickBusyOpeningId] = useState<string | null>(null);
  const [quickBusyNote, setQuickBusyNote] = useState('');
  const [respondingOpeningId, setRespondingOpeningId] = useState<string | null>(null);
  const [pendingConfirmOpeningIds, setPendingConfirmOpeningIds] = useState<string[]>([]);
  const respondLockRef = useRef<Set<string>>(new Set());

  const ganttScrollRef = useRef<HTMLDivElement | null>(null);
  const eventScrollRef = useRef<HTMLDivElement | null>(null);
  const ganttScrollRafRef = useRef<number | null>(null);
  const eventScrollRafRef = useRef<number | null>(null);
  const lastGanttScrollSigRef = useRef<string>('');
  const lastEventScrollSigRef = useRef<string>('');
  const dragPanRef = useRef<{
    el: HTMLDivElement;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  } | null>(null);
  const suppressClickAfterDragRef = useRef(false);

  const [ganttViewportWidth, setGanttViewportWidth] = useState<number>(0);
  const [ganttViewportHeight, setGanttViewportHeight] = useState<number>(0);
  const [ganttScrollTop, setGanttScrollTop] = useState<number>(0);

  const [eventViewportWidth, setEventViewportWidth] = useState<number>(0);
  const [eventViewportHeight, setEventViewportHeight] = useState<number>(0);
  const [eventScrollTop, setEventScrollTop] = useState<number>(0);

  useEffect(() => {
    const el = viewMode === 'gantt' ? ganttScrollRef.current : eventsSubView === 'timeline' ? eventScrollRef.current : null;
    if (!el) return;

    const updateViewport = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (viewMode === 'gantt') {
        setGanttViewportWidth(w);
        setGanttViewportHeight(h);
        setGanttScrollTop(el.scrollTop);
      } else {
        setEventViewportWidth(w);
        setEventViewportHeight(h);
        setEventScrollTop(el.scrollTop);
      }
    };
    updateViewport();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => updateViewport());
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewMode, eventsSubView]);

  useEffect(() => {
    return () => {
      if (ganttScrollRafRef.current !== null) {
        window.cancelAnimationFrame(ganttScrollRafRef.current);
      }
      if (eventScrollRafRef.current !== null) {
        window.cancelAnimationFrame(eventScrollRafRef.current);
      }
    };
  }, []);

  function handleGanttScroll(e: React.UIEvent<HTMLDivElement>) {
    const nextTop = e.currentTarget.scrollTop;
    if (ganttScrollRafRef.current !== null) return;
    ganttScrollRafRef.current = window.requestAnimationFrame(() => {
      ganttScrollRafRef.current = null;
      const currentTop = ganttScrollRef.current?.scrollTop ?? nextTop;
      setGanttScrollTop((prev) => (prev === currentTop ? prev : currentTop));
    });
  }

  function handleEventScroll(e: React.UIEvent<HTMLDivElement>) {
    const nextTop = e.currentTarget.scrollTop;
    if (eventScrollRafRef.current !== null) return;
    eventScrollRafRef.current = window.requestAnimationFrame(() => {
      eventScrollRafRef.current = null;
      const currentTop = eventScrollRef.current?.scrollTop ?? nextTop;
      setEventScrollTop((prev) => (prev === currentTop ? prev : currentTop));
    });
  }

  const visibleDates = useMemo(
    () => getVisibleDatesForScale(anchorDate, scaleMode),
    [anchorDate, scaleMode]
  );

  const isCompactScreen = ganttViewportWidth > 0 && ganttViewportWidth < 640;
  const leftColWidth = isCompactScreen ? 104 : 132;
  const eventLeftColWidth = eventViewportWidth > 0 && eventViewportWidth < 640 ? 120 : 152;
  const laneHeight = 56;
  const eventRowHeight = 62;

  const dayColWidth = useMemo(() => {
    const available = ganttViewportWidth > leftColWidth ? ganttViewportWidth - leftColWidth : 0;
    if (scaleMode === 'week') {
      if (available >= WEEK_VISIBLE_DAYS * 64) {
        return available / WEEK_VISIBLE_DAYS;
      }
      return available > 0 ? Math.max(66, available / 4.2) : 76;
    }
    if (available > 0) {
      return Math.max(44, available / Math.max(1, visibleDates.length));
    }
    return 46;
  }, [ganttViewportWidth, leftColWidth, scaleMode, visibleDates.length]);

  const eventDayColWidth = useMemo(() => {
    const available =
      eventViewportWidth > eventLeftColWidth ? eventViewportWidth - eventLeftColWidth : 0;
    if (scaleMode === 'week') {
      if (available >= WEEK_VISIBLE_DAYS * 64) {
        return available / WEEK_VISIBLE_DAYS;
      }
      return available > 0 ? Math.max(66, available / 4.2) : 76;
    }
    if (available > 0) {
      return Math.max(44, available / Math.max(1, visibleDates.length));
    }
    return 46;
  }, [eventViewportWidth, eventLeftColWidth, scaleMode, visibleDates.length]);

  // Center horizontal scroll on anchorDate (index 3) in Week mode so 7 consecutive days
  // starting from anchorDate fill the viewport, with -3 days left and +4 days right.
  useEffect(() => {
    if (viewMode !== 'gantt' || ganttViewportWidth <= 0) return;
    const el = ganttScrollRef.current;
    if (!el) return;
    const sig = `${viewMode}|${scaleMode}|${anchorDate}|${weekCenterTick}`;
    if (lastGanttScrollSigRef.current === sig) return;
    lastGanttScrollSigRef.current = sig;
    const targetLeft =
      scaleMode === 'week' ? Math.round(WEEK_PAN_BEFORE_DAYS * dayColWidth) : 0;
    const rafId = window.requestAnimationFrame(() => {
      el.scrollLeft = targetLeft;
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [viewMode, scaleMode, anchorDate, weekCenterTick, ganttViewportWidth, dayColWidth]);

  useEffect(() => {
    if (viewMode !== 'events' || eventsSubView !== 'timeline' || eventViewportWidth <= 0) return;
    const el = eventScrollRef.current;
    if (!el) return;
    const sig = `${viewMode}|${eventsSubView}|${scaleMode}|${anchorDate}|${weekCenterTick}`;
    if (lastEventScrollSigRef.current === sig) return;
    lastEventScrollSigRef.current = sig;
    const targetLeft =
      scaleMode === 'week' ? Math.round(WEEK_PAN_BEFORE_DAYS * eventDayColWidth) : 0;
    const rafId = window.requestAnimationFrame(() => {
      el.scrollLeft = targetLeft;
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [viewMode, eventsSubView, scaleMode, anchorDate, weekCenterTick, eventViewportWidth, eventDayColWidth]);

  function handleTimelineMouseDown(e: React.MouseEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, select, textarea')) return;
    dragPanRef.current = {
      el: e.currentTarget,
      startX: e.clientX,
      startScrollLeft: e.currentTarget.scrollLeft,
      moved: false,
    };
  }

  function handleTimelineMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const drag = dragPanRef.current;
    if (!drag) return;
    const deltaX = e.clientX - drag.startX;
    if (!drag.moved && Math.abs(deltaX) > 6) {
      drag.moved = true;
    }
    if (drag.moved) {
      drag.el.scrollLeft = drag.startScrollLeft - deltaX;
    }
  }

  function handleTimelineMouseUpOrLeave() {
    const drag = dragPanRef.current;
    if (drag?.moved) {
      suppressClickAfterDragRef.current = true;
      window.setTimeout(() => {
        suppressClickAfterDragRef.current = false;
      }, 60);
    }
    dragPanRef.current = null;
  }

  function handleTimelineClickCapture(e: React.MouseEvent<HTMLDivElement>) {
    if (suppressClickAfterDragRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickAfterDragRef.current = false;
    }
  }

  function scrollTimelineToOffset(
    ref: React.RefObject<HTMLDivElement | null>,
    target: 'before' | 'focus' | 'after',
    colWidth: number
  ) {
    const el = ref.current;
    if (!el) return;
    const left =
      target === 'before'
        ? 0
        : target === 'focus'
        ? Math.round(WEEK_PAN_BEFORE_DAYS * colWidth)
        : Math.max(0, el.scrollWidth - el.clientWidth);
    el.scrollTo({ left, behavior: 'smooth' });
  }

  const visibleDateSet = useMemo(() => new Set(visibleDates), [visibleDates]);
  const visibleDateIndexMap = useMemo(
    () => new Map(visibleDates.map((d, idx) => [d, idx])),
    [visibleDates]
  );
  const openingMap = useMemo(() => new Map(openings.map((o) => [o.id, o])), [openings]);
  const dayOffByUserDate = useMemo(() => {
    const map = new Map<string, StaffDayOff[]>();
    for (const off of dayOffs) {
      const key = `${off.userId}|${off.workDate}`;
      const list = map.get(key) || [];
      list.push(off);
      map.set(key, list);
    }
    return map;
  }, [dayOffs]);

  const {
    filteredOpenings,
    exportAssignments,
    exportUsers,
    scopedConflicts,
  } = useMemo(
    () =>
      filterScheduleForDisplayAndExport({
        openings,
        assignments,
        users,
        conflicts,
        onlyMySchedule,
        showCancelled,
        searchQuery,
        currentUserId: currentUser.id,
        selectedSessions,
        selectedStatuses,
      }),
    [
      openings,
      assignments,
      users,
      conflicts,
      onlyMySchedule,
      showCancelled,
      searchQuery,
      currentUser.id,
      selectedSessions,
      selectedStatuses,
    ]
  );

  const exportAssignmentsByOpeningId = useMemo(() => {
    const map = new Map<string, Assignment[]>();
    for (const a of exportAssignments) {
      const arr = map.get(a.openingId);
      if (arr) arr.push(a);
      else map.set(a.openingId, [a]);
    }
    return map;
  }, [exportAssignments]);

  const filteredOpeningMap = useMemo(
    () => new Map(filteredOpenings.map((o) => [o.id, o])),
    [filteredOpenings]
  );

  const filteredOpeningIdSet = useMemo(
    () => new Set(filteredOpenings.map((o) => o.id)),
    [filteredOpenings]
  );

  const exportAssignmentsByUser = useMemo(() => {
    const map = new Map<string, Assignment[]>();
    for (const a of exportAssignments) {
      const arr = map.get(a.userId);
      if (arr) arr.push(a);
      else map.set(a.userId, [a]);
    }
    return map;
  }, [exportAssignments]);

  const personnelRows = useMemo(
    () => exportUsers.filter((u) => u.isActive),
    [exportUsers]
  );

  const focusDates = useMemo(() => {
    if (scaleMode === 'week') {
      return visibleDates.slice(
        WEEK_PAN_BEFORE_DAYS,
        WEEK_PAN_BEFORE_DAYS + WEEK_VISIBLE_DAYS
      );
    }
    return visibleDates;
  }, [scaleMode, visibleDates]);

  const {
    scheduledRows,
    collapsedRows: unscheduledRows,
    endedScheduleCount,
    unscheduledOnlyCount,
  } = useMemo(
    () =>
      partitionGanttPersonnelRows({
        personnelRows,
        visibleDates,
        focusDates,
        todayYMD,
        exportAssignmentsByUser,
        filteredOpenings,
        filteredOpeningMap,
        filteredOpeningIdSet,
        conflictedAssignmentIds,
        showCancelled,
        currentUserId: currentUser.id,
        visibleDateIndexMap,
        visibleDateSet,
      }),
    [
      personnelRows,
      visibleDates,
      focusDates,
      todayYMD,
      exportAssignmentsByUser,
      filteredOpenings,
      filteredOpeningMap,
      filteredOpeningIdSet,
      conflictedAssignmentIds,
      showCancelled,
      currentUser.id,
      visibleDateIndexMap,
      visibleDateSet,
    ]
  );

  const collapsedHeaderLabel =
    endedScheduleCount > 0 && unscheduledOnlyCount > 0
      ? 'Nhân sự chưa có hoặc đã hết lịch trình'
      : endedScheduleCount > 0
      ? 'Nhân sự đã hết lịch trình khai trương'
      : 'Nhân sự chưa có lịch trình trên hệ thống';

  const shouldShowUnscheduled = isUnscheduledExpanded || searchQuery.trim().length > 0;

  const eventTimelineRows = useMemo(() => {
    const winStart = visibleDates[0];
    const winEnd = visibleDates[visibleDates.length - 1];

    return filteredOpenings.map((op) => {
      const opAsgs = exportAssignmentsByOpeningId.get(op.id) || EMPTY_ASSIGNMENTS;
      const byStaff = new Map<string, Assignment[]>();
      const workDays = new Set<string>();
      let hasConflict = false;

      for (const a of opAsgs) {
        workDays.add(a.workDate);
        if (conflictedAssignmentIds.has(a.id)) hasConflict = true;
        const list = byStaff.get(a.userId);
        if (list) list.push(a);
        else byStaff.set(a.userId, [a]);
      }

      const staffCount = byStaff.size;
      const effectiveDates = getOpeningEffectiveDates(op, opAsgs);
      const totalDays = workDays.size;

      // Per-staff confirmation status for this event
      let confirmedStaff = 0;
      let busyStaff = 0;
      for (const userAsgs of byStaff.values()) {
        if (userAsgs.some((a) => a.confirmationStatus === 'busy')) {
          busyStaff++;
        } else if (userAsgs.every((a) => a.confirmationStatus === 'confirmed')) {
          confirmedStaff++;
        }
      }

      // Split strictly effectiveDates into contiguous runs and clip each run to visibleDates window
      const runs = groupContiguousDateRuns(effectiveDates);
      const segments: Array<{ startIndex: number; spanCols: number; dates: string[] }> = [];
      for (const run of runs) {
        const runStart = run[0];
        const runEnd = run[run.length - 1];
        if (runEnd >= winStart && runStart <= winEnd) {
          const clippedStart = runStart < winStart ? winStart : runStart;
          const clippedEnd = runEnd > winEnd ? winEnd : runEnd;
          const sIdx = visibleDateIndexMap.get(clippedStart);
          const eIdx = visibleDateIndexMap.get(clippedEnd);
          if (sIdx !== undefined && eIdx !== undefined && eIdx >= sIdx) {
            segments.push({
              startIndex: sIdx,
              spanCols: eIdx - sIdx + 1,
              dates: run.filter((d) => d >= clippedStart && d <= clippedEnd),
            });
          }
        }
      }

      return {
        opening: op,
        effectiveDates,
        staffCount,
        confirmedStaff,
        busyStaff,
        totalDays,
        hasConflict,
        segments,
      };
    });
  }, [filteredOpenings, exportAssignmentsByOpeningId, conflictedAssignmentIds, visibleDates, visibleDateIndexMap]);

  const dateWindowLabel = useMemo(() => {
    if (scaleMode === 'month') {
      const range = `${formatFullDisplayDate(visibleDates[0])} – ${formatFullDisplayDate(
        visibleDates[visibleDates.length - 1]
      )}`;
      const dt = parseYMD(visibleDates[0]);
      return `Tháng ${dt.getMonth() + 1}/${dt.getFullYear()} (${range})`;
    }
    const primaryStart = visibleDates[WEEK_PAN_BEFORE_DAYS] || visibleDates[0];
    const primaryEnd =
      visibleDates[WEEK_PAN_BEFORE_DAYS + WEEK_VISIBLE_DAYS - 1] ||
      visibleDates[visibleDates.length - 1];
    return `7 ngày (${formatFullDisplayDate(primaryStart)} – ${formatFullDisplayDate(primaryEnd)})`;
  }, [visibleDates, scaleMode]);

  const activeFilterCount =
    (onlyMySchedule ? 1 : 0) +
    (showCancelled ? 1 : 0) +
    selectedSessions.length +
    selectedStatuses.length;

  const activeExportFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (selectedStatuses.length > 0) {
      parts.push(`Trạng thái: ${selectedStatuses.map((s) => confirmationLabel(s)).join(', ')}`);
    }
    if (selectedSessions.length > 0) {
      parts.push(`Ca trực: ${selectedSessions.map((s) => sessionLabel(s)).join(', ')}`);
    }
    if (onlyMySchedule) {
      parts.push('Chỉ lịch của tôi');
    }
    if (showCancelled) {
      parts.push('Bao gồm lịch đã hủy');
    }
    if (searchQuery.trim()) {
      parts.push(`Từ khóa: "${searchQuery.trim()}"`);
    }
    return parts.join(' | ');
  }, [selectedStatuses, selectedSessions, onlyMySchedule, showCancelled, searchQuery]);

  const canCreateOpenings = canScheduleOpenings ?? canManageSchedule;

  const upcoming24hSummary = useMemo(() => {
    if (!canCreateOpenings) return null;
    return collectUpcoming24hPendingReminders({
      openings,
      assignments,
      users,
      now: new Date(nowMs),
    });
  }, [canCreateOpenings, openings, assignments, users, nowMs]);

  useEffect(() => {
    if (reminderModalOpen && !canCreateOpenings) {
      setReminderModalOpen(false);
    }
  }, [reminderModalOpen, canCreateOpenings]);

  const summaryStats = useMemo(
    () =>
      computeScheduleOverviewStats({
        openings: filteredOpenings,
        assignments: exportAssignments,
        openingAssignments: assignments,
        conflicts: scopedConflicts,
        referenceYMD: todayYMD,
      }),
    [filteredOpenings, exportAssignments, assignments, scopedConflicts, todayYMD]
  );

  const visibleBannerConflicts = summaryStats.visibleConflicts;

  type GanttFlatItem =
    | {
        kind: 'scheduled';
        key: string;
        height: number;
        row: (typeof scheduledRows)[number];
      }
    | {
        kind: 'unscheduled_header';
        key: string;
        height: number;
      }
    | {
        kind: 'unscheduled';
        key: string;
        height: number;
        row: (typeof unscheduledRows)[number];
      };

  const ganttFlatItems = useMemo<GanttFlatItem[]>(() => {
    const items: GanttFlatItem[] = scheduledRows.map((row) => ({
      kind: 'scheduled',
      key: `sched_${row.user.id}`,
      height: Math.max(58, row.laneCount * laneHeight + 8),
      row,
    }));

    if (unscheduledRows.length > 0) {
      items.push({
        kind: 'unscheduled_header',
        key: '__unscheduled_header__',
        height: 48,
      });
      if (shouldShowUnscheduled) {
        for (const row of unscheduledRows) {
          items.push({
            kind: 'unscheduled',
            key: `unsched_${row.user.id}`,
            height: row.bars.length > 0 ? Math.max(58, row.laneCount * laneHeight + 8) : 44,
            row,
          });
        }
      }
    }
    return items;
  }, [scheduledRows, unscheduledRows, shouldShowUnscheduled, laneHeight]);

  const ganttRowHeights = useMemo(
    () => ganttFlatItems.map((item) => item.height),
    [ganttFlatItems]
  );

  const ganttVirtualWindow = useMemo(
    () =>
      computeVirtualWindow({
        rowHeights: ganttRowHeights,
        scrollTop: ganttScrollTop,
        viewportHeight: ganttViewportHeight,
        overscan: 6,
      }),
    [ganttRowHeights, ganttScrollTop, ganttViewportHeight]
  );

  const eventRowHeights = useMemo(
    () => eventTimelineRows.map(() => eventRowHeight),
    [eventTimelineRows, eventRowHeight]
  );

  const eventVirtualWindow = useMemo(
    () =>
      computeVirtualWindow({
        rowHeights: eventRowHeights,
        scrollTop: eventScrollTop,
        viewportHeight: eventViewportHeight,
        overscan: 6,
      }),
    [eventRowHeights, eventScrollTop, eventViewportHeight]
  );

  useEffect(() => {
    const el = ganttScrollRef.current;
    if (!el || ganttViewportHeight <= 0) return;
    const maxScroll = Math.max(0, ganttVirtualWindow.totalHeight - ganttViewportHeight);
    if (el.scrollTop > maxScroll) {
      el.scrollTop = maxScroll;
      setGanttScrollTop(maxScroll);
    }
  }, [ganttVirtualWindow.totalHeight, ganttViewportHeight]);

  useEffect(() => {
    const el = eventScrollRef.current;
    if (!el || eventViewportHeight <= 0) return;
    const maxScroll = Math.max(0, eventVirtualWindow.totalHeight - eventViewportHeight);
    if (el.scrollTop > maxScroll) {
      el.scrollTop = maxScroll;
      setEventScrollTop(maxScroll);
    }
  }, [eventVirtualWindow.totalHeight, eventViewportHeight]);

  async function handleExportPdf() {
    setExportError(null);
    setExportingPdf(true);
    try {
      const { exportScheduleToPdf } = await import('../utils/exportReports');
      await exportScheduleToPdf({
        openings: filteredOpenings,
        assignments: exportAssignments,
        users: exportUsers,
        conflicts: scopedConflicts,
        dateWindowLabel,
        filterSummary: activeExportFilterSummary || undefined,
      });
    } catch {
      setExportError('Không thể tải mô-đun xuất PDF. Vui lòng kiểm tra kết nối mạng và thử lại.');
    } finally {
      setExportingPdf(false);
    }
  }

  async function handleExportExcel() {
    setExportError(null);
    setExportingExcel(true);
    try {
      const { exportScheduleToExcel } = await import('../utils/exportReports');
      await exportScheduleToExcel({
        openings: filteredOpenings,
        assignments: exportAssignments,
        users: exportUsers,
        conflicts: scopedConflicts,
        dateWindowLabel,
      });
    } catch {
      setExportError('Không thể tải mô-đun xuất Excel. Vui lòng kiểm tra kết nối mạng và thử lại.');
    } finally {
      setExportingExcel(false);
    }
  }

  function renderGanttBar(bar: GanttBarSegment) {
    const pad = 3;
    const leftPx = bar.startIndex * dayColWidth + pad;
    const widthPx = Math.max(
      dayColWidth - pad * 2,
      bar.spanCols * dayColWidth - pad * 2
    );
    const topPx = bar.laneIndex * laneHeight + 4;
    const barHeight = laneHeight - 8;
    const isCancelled = bar.opening.status === 'cancelled';

    let barColors =
      'bg-amber-50 dark:bg-amber-950/55 border-amber-300 dark:border-amber-500/50 text-amber-950 dark:text-amber-100 hover:border-amber-400';
    if (isCancelled) {
      barColors =
        'bg-zinc-100 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400 line-through opacity-75';
    } else if (bar.hasConflict) {
      barColors =
        'bg-red-50 dark:bg-red-950/70 border-2 border-red-600 dark:border-red-500 text-red-950 dark:text-red-100 shadow-sm';
    } else if (bar.aggregateStatus === 'confirmed') {
      barColors =
        'bg-emerald-50 dark:bg-emerald-950/55 border-emerald-300 dark:border-emerald-500/50 text-emerald-950 dark:text-emerald-100 hover:border-emerald-400';
    } else if (bar.aggregateStatus === 'busy') {
      barColors =
        'bg-zinc-100 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300';
    }

    const locationInfo = getOpeningLocationMissingInfo(bar.opening);
    const showMissingLoc = bar.opening.status === 'active' && locationInfo.isMissingLocation;

    return (
      <button
        key={bar.key}
        type="button"
        onClick={() => onSelectOpening(bar.opening)}
        style={{
          left: `${leftPx}px`,
          width: `${widthPx}px`,
          top: `${topPx}px`,
          height: `${barHeight}px`,
        }}
        title={`${bar.opening.customerName} - ${bar.opening.locationName} (${bar.totalDaysAtLocation} ngày · ${bar.sessionsSummary}${bar.opening.picName ? ` · PIC: ${bar.opening.picName}` : ''}${showMissingLoc ? ` · ⚠ ${locationInfo.summaryLabel}` : ''})`}
        className={`absolute rounded-lg border text-left transition-all flex flex-col justify-center overflow-hidden cursor-pointer px-2 py-0.5 ${barColors}`}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-semibold truncate leading-tight">
            {bar.opening.customerName} - {bar.opening.locationName}
          </span>
          <span className="inline-flex items-center gap-0.5 shrink-0">
            {showMissingLoc && (
              <span title={locationInfo.summaryLabel} className="inline-flex items-center">
                <MapPin className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
              </span>
            )}
            {bar.hasConflict ? (
              <AlertTriangle className="w-3 h-3 text-red-600 dark:text-red-400 shrink-0" />
            ) : bar.aggregateStatus === 'confirmed' ? (
              <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : bar.aggregateStatus === 'busy' ? (
              <XCircle className="w-3 h-3 text-zinc-500 dark:text-zinc-400 shrink-0" />
            ) : (
              <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
            )}
          </span>
        </div>
        {bar.opening.picName && (
          <div className="text-[10px] font-medium opacity-90 truncate leading-tight mt-0.5">
            PIC: {bar.opening.picName}
          </div>
        )}
        <div className="text-[10px] opacity-85 truncate font-mono tabular-nums leading-tight mt-0.5">
          {`${bar.totalDaysAtLocation}n · ${bar.sessionsSummary}`}
          {bar.hasConflict ? ' · TRÙNG' : ''}
          {showMissingLoc && (
            <span className="font-sans font-semibold text-amber-700 dark:text-amber-300">
              {' · Thiếu vị trí'}
            </span>
          )}
        </div>
      </button>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Summary Metrics Strip (Unfinished / Upcoming Openings Only) */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-4 gap-1.5 sm:gap-3">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-2 py-2 sm:px-4 sm:py-3 flex flex-col justify-between min-w-0">
            <div className="text-[10px] sm:text-xs leading-tight text-zinc-500 dark:text-zinc-400">Điểm khai trương</div>
            <div className="text-base sm:text-xl font-bold text-zinc-900 dark:text-zinc-100 tabular-nums mt-1">
              {summaryStats.activeOps}
            </div>
          </div>
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-2 py-2 sm:px-4 sm:py-3 flex flex-col justify-between min-w-0">
            <div className="text-[10px] sm:text-xs leading-tight text-zinc-500 dark:text-zinc-400">Lượt chờ xác nhận</div>
            <div className="text-base sm:text-xl font-bold text-orange-600 dark:text-orange-400 tabular-nums mt-1">
              {summaryStats.pendingConfirmations}
            </div>
          </div>
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-2 py-2 sm:px-4 sm:py-3 flex flex-col justify-between min-w-0">
            <div className="text-[10px] sm:text-xs leading-tight text-zinc-500 dark:text-zinc-400">Lượt báo bận</div>
            <div className="text-base sm:text-xl font-bold text-zinc-900 dark:text-zinc-100 tabular-nums mt-1">
              {summaryStats.busyCount}
            </div>
          </div>
          <div
            className={`border rounded-xl px-2 py-2 sm:px-4 sm:py-3 flex flex-col justify-between min-w-0 ${
              summaryStats.conflictCount > 0
                ? 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-500/40'
                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800'
            }`}
          >
            <div className={`text-[10px] sm:text-xs leading-tight ${summaryStats.conflictCount > 0 ? 'text-red-700 dark:text-red-300 font-medium' : 'text-zinc-500 dark:text-zinc-400'}`}>
              Cảnh báo trùng lịch
            </div>
            <div
              className={`text-base sm:text-xl font-bold tabular-nums mt-1 ${
                summaryStats.conflictCount > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {summaryStats.conflictCount}
            </div>
          </div>
        </div>
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 px-0.5 tabular-nums">
          Thống kê tính các lịch đang diễn ra và sắp tới (từ {formatDisplayDate(todayYMD)} trở đi) · Lịch đã qua vẫn tra cứu được trên lưới bên dưới
        </p>
      </div>

      {/* Overlap Conflict Alert Banner (Synchronized with Unfinished / Upcoming Openings) */}
      {visibleBannerConflicts.length > 0 && (
        <div className="bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-500/40 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-red-900 dark:text-red-200">
                Phát hiện {visibleBannerConflicts.length} xung đột lịch trình nhân sự
              </div>
              <div className="text-xs text-red-800 dark:text-red-300 mt-0.5 space-y-0.5">
                {visibleBannerConflicts.slice(0, 3).map((c, idx) => (
                  <div key={idx}>
                    • <strong>{c.userName}</strong> ngày{' '}
                    <span className="font-mono tabular-nums">{formatDisplayDate(c.workDate)}</span>: trùng giữa{' '}
                    <button
                      type="button"
                      onClick={() => {
                        const op = openingMap.get(c.openingAId);
                        if (op) onSelectOpening(op);
                      }}
                      className="underline font-medium hover:text-red-950 dark:hover:text-red-100 cursor-pointer"
                    >
                      {c.openingAName}
                    </button>{' '}
                    ({sessionLabel(c.sessionA)}) và{' '}
                    <button
                      type="button"
                      onClick={() => {
                        const op = openingMap.get(c.openingBId);
                        if (op) onSelectOpening(op);
                      }}
                      className="underline font-medium hover:text-red-950 dark:hover:text-red-100 cursor-pointer"
                    >
                      {c.openingBName}
                    </button>{' '}
                    ({sessionLabel(c.sessionB)})
                  </div>
                ))}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAnchorDate(visibleBannerConflicts[0].workDate)}
            className="h-9 px-3 bg-white dark:bg-zinc-900 border border-red-300 dark:border-red-500/50 hover:bg-red-100 dark:hover:bg-red-950/60 text-red-800 dark:text-red-200 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Xem ngày trùng
          </button>
        </div>
      )}

      {/* Controls Toolbar */}
      <div
        data-tour="gantt-toolbar"
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 sm:p-3 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Date navigation */}
          <div className="w-full sm:w-auto flex items-center justify-between sm:justify-start gap-1.5 sm:gap-2">
            <div className="inline-flex items-center border border-zinc-200 dark:border-zinc-700 rounded-lg bg-zinc-50 dark:bg-zinc-800 p-0.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setAnchorDate((prev) =>
                    scaleMode === 'week' ? addDays(prev, -7) : addMonths(prev, -1)
                  )
                }
                aria-label={scaleMode === 'week' ? 'Lùi 7 ngày' : 'Tháng trước'}
                className="w-8 h-8 flex items-center justify-center rounded-md hover:bg-white dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAnchorDate(todayYMD);
                  setWeekCenterTick((t) => t + 1);
                }}
                className="h-8 px-2.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-white dark:hover:bg-zinc-700 rounded-md whitespace-nowrap cursor-pointer"
              >
                {scaleMode === 'week' ? 'Hôm nay' : 'Tháng này'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setAnchorDate((prev) =>
                    scaleMode === 'week' ? addDays(prev, 7) : addMonths(prev, 1)
                  )
                }
                aria-label={scaleMode === 'week' ? 'Tiến 7 ngày' : 'Tháng sau'}
                className="w-8 h-8 flex items-center justify-center rounded-md hover:bg-white dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <DateInputDMY
              value={anchorDate}
              onChange={(next) => {
                if (next) {
                  setAnchorDate(next);
                  setWeekCenterTick((t) => t + 1);
                }
              }}
              ariaLabel="Chọn ngày mốc"
              className="w-[144px] shrink-0"
              inputClassName="w-full h-9 pl-2.5 pr-8 text-xs font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
            />
          </div>

          {/* Scale toggle (left) + View toggle & Desktop Exports (right) */}
          <div className="w-full sm:w-auto sm:flex-1 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
            <div className="inline-flex items-center p-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-lg shrink-0">
              {(
                [
                  { id: 'week', label: 'Tuần' },
                  { id: 'month', label: 'Tháng' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setScaleMode(opt.id);
                    setWeekCenterTick((t) => t + 1);
                  }}
                  className={`h-8 px-2.5 sm:px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    scaleMode === opt.id
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Right actions: View toggle & Desktop Exports */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <div className="inline-flex items-center p-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-lg shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode('gantt')}
                  className={`h-8 px-2.5 sm:px-3 text-xs font-medium rounded-md inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    viewMode === 'gantt'
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Nhân sự</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('events')}
                  className={`h-8 px-2.5 sm:px-3 text-xs font-medium rounded-md inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    viewMode === 'events'
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span className="sm:hidden">Sự kiện</span>
                  <span className="hidden sm:inline">Danh sách sự kiện</span>
                </button>
              </div>

            {onOpenDayOff && (
              <button
                type="button"
                data-tour="dayoff-btn"
                onClick={onOpenDayOff}
                className="hidden sm:inline-flex h-9 px-3 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 text-xs font-medium rounded-lg items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <CalendarOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Báo lịch off</span>
              </button>
            )}

            {canCreateOpenings && onRemindUpcoming24h && (
              <button
                type="button"
                data-tour="remind-24h-btn"
                onClick={() => {
                  setNowMs(Date.now());
                  setReminderModalOpen(true);
                }}
                title="Nhắc xác nhận các ca khai trương trong 24 giờ tới"
                className="hidden sm:inline-flex h-9 px-3 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-orange-50 dark:hover:bg-orange-950/35 hover:border-orange-300 dark:hover:border-orange-500/40 text-zinc-800 dark:text-zinc-100 text-xs font-medium rounded-lg items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                <span>Nhắc lịch</span>
                {upcoming24hSummary && upcoming24hSummary.totalRecipients > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-orange-600 text-white text-[10px] font-mono font-semibold tabular-nums leading-none">
                    {upcoming24hSummary.totalRecipients}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              disabled={exportingExcel}
              onClick={handleExportExcel}
              className="hidden sm:inline-flex h-9 px-3 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700 disabled:opacity-60 text-zinc-800 dark:text-zinc-100 text-xs font-medium rounded-lg items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{exportingExcel ? 'Đang xuất...' : 'Xuất Excel'}</span>
            </button>

              <button
                type="button"
                disabled={exportingPdf}
                onClick={handleExportPdf}
                className="hidden sm:inline-flex h-9 px-3 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 text-xs font-medium rounded-lg items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                <span>{exportingPdf ? 'Đang xuất...' : 'Xuất PDF'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Second row: Search + Compact Mobile Filter Toggle / Desktop Inline Filters */}
        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
          <div className="flex items-center gap-2">
            <ClearableInput
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onClear={() => setSearchQuery('')}
              clearButtonLabel="Xóa từ khóa tìm kiếm"
              leftIcon={<Search className="w-4 h-4 text-zinc-400" />}
              containerClassName="flex-1 min-w-0 sm:max-w-md"
              placeholder="Tìm nhân sự, khách hàng, địa điểm..."
              className="w-full h-9 pl-9 pr-3 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:bg-white dark:focus:bg-zinc-900 focus:border-orange-600"
            />

            {onOpenDayOff && (
              <button
                type="button"
                data-tour="dayoff-btn"
                onClick={onOpenDayOff}
                className="sm:hidden h-9 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CalendarOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Lịch off</span>
              </button>
            )}

            {canCreateOpenings && onRemindUpcoming24h && (
              <button
                type="button"
                data-tour="remind-24h-btn-mobile"
                onClick={() => {
                  setNowMs(Date.now());
                  setReminderModalOpen(true);
                }}
                aria-label="Nhắc lịch trong 24 giờ tới"
                className="sm:hidden min-h-[44px] h-10 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer touch-manipulation"
              >
                <BellRing className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                <span>Nhắc lịch</span>
                {upcoming24hSummary && upcoming24hSummary.totalRecipients > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-orange-600 text-white text-[10px] font-mono font-semibold tabular-nums leading-none">
                    {upcoming24hSummary.totalRecipients}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className={`sm:hidden h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                mobileFiltersOpen || activeFilterCount > 0
                  ? 'bg-orange-50 dark:bg-orange-950/40 border-orange-300 dark:border-orange-500/40 text-orange-800 dark:text-orange-300'
                  : 'bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Lọc{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </button>

            <div className="hidden sm:flex flex-wrap items-center gap-2 ml-auto">
              <div
                role="group"
                aria-label="Lọc theo trạng thái xác nhận"
                title="Chọn một hoặc nhiều trạng thái xác nhận"
                className="inline-flex items-center p-0.5 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg gap-0.5"
              >
                <span className="px-2 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1 select-none whitespace-nowrap">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Trạng thái:</span>
                </span>
                {STATUS_FILTER_OPTIONS.map((opt) => {
                  const isActive = selectedStatuses.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => toggleStatusFilter(opt.id)}
                      className={`h-7 px-2.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? opt.activeDesktopClass
                          : 'text-zinc-600 dark:text-zinc-300 hover:bg-white/80 dark:hover:bg-zinc-700/70 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isActive ? 'bg-white/95' : opt.dotClass
                        }`}
                      />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
                {selectedStatuses.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedStatuses([])}
                    title="Bỏ lọc trạng thái xác nhận (hiện tất cả)"
                    className="h-7 px-2 text-[11px] font-semibold text-orange-700 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/40 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Tất cả
                  </button>
                )}
              </div>

              <div
                role="group"
                aria-label="Lọc theo ca trực"
                title="Chọn một hoặc nhiều ca trực (Sáng/Chiều/Tối tự gồm ca Cả ngày; chọn riêng Cả ngày để lọc chỉ ca Cả ngày)"
                className="inline-flex items-center p-0.5 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg gap-0.5"
              >
                <span className="px-2 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1 select-none whitespace-nowrap">
                  <Clock className="w-3 h-3" />
                  <span>Ca:</span>
                </span>
                {SHIFT_FILTER_OPTIONS.map((opt) => {
                  const isActive = selectedSessions.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => toggleSessionFilter(opt.id)}
                      className={`h-7 px-2.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-orange-600 text-white shadow-xs'
                          : 'text-zinc-600 dark:text-zinc-300 hover:bg-white/80 dark:hover:bg-zinc-700/70 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isActive ? opt.activeDotClass : opt.dotClass
                        }`}
                      />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
                {selectedSessions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedSessions([])}
                    title="Bỏ lọc ca trực (hiện tất cả)"
                    className="h-7 px-2 text-[11px] font-semibold text-orange-700 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/40 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Tất cả
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setOnlyMySchedule((v) => !v)}
                className={`h-8 px-3 text-xs font-medium rounded-lg border whitespace-nowrap cursor-pointer ${
                  onlyMySchedule
                    ? 'bg-orange-50 dark:bg-orange-950/40 border-orange-300 dark:border-orange-500/40 text-orange-700 dark:text-orange-300'
                    : 'bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-700'
                }`}
              >
                {!canManageSchedule ? 'Chỉ riêng lịch tôi' : 'Chỉ lịch của tôi'}
              </button>

              <button
                type="button"
                onClick={() => setShowCancelled((v) => !v)}
                className={`h-8 px-3 text-xs font-medium rounded-lg border whitespace-nowrap cursor-pointer ${
                  showCancelled
                    ? 'bg-orange-600 border-orange-600 text-white'
                    : 'bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-700'
                }`}
              >
                {showCancelled ? 'Đang hiện lịch hủy' : 'Ẩn lịch đã hủy'}
              </button>
            </div>
          </div>

          {mobileFiltersOpen && (
            <div className="sm:hidden pt-1.5 space-y-2">
              <div
                role="group"
                aria-label="Lọc theo trạng thái xác nhận trên di động"
                className="flex flex-wrap items-center gap-1"
              >
                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mr-0.5 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Trạng thái:</span>
                </span>
                {STATUS_FILTER_OPTIONS.map((opt) => {
                  const isActive = selectedStatuses.includes(opt.id);
                  return (
                    <button
                      key={`mob_st_${opt.id}`}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => toggleStatusFilter(opt.id)}
                      className={`h-8 px-2.5 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? opt.activeMobileClass
                          : 'bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isActive ? 'bg-white/95' : opt.dotClass
                        }`}
                      />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
                {selectedStatuses.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedStatuses([])}
                    className="h-8 px-2 text-xs font-semibold text-orange-700 dark:text-orange-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Tất cả
                  </button>
                )}
              </div>

              <div
                role="group"
                aria-label="Lọc theo ca trực trên di động"
                className="flex flex-wrap items-center gap-1"
              >
                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mr-0.5 inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>Ca:</span>
                </span>
                {SHIFT_FILTER_OPTIONS.map((opt) => {
                  const isActive = selectedSessions.includes(opt.id);
                  return (
                    <button
                      key={`mob_${opt.id}`}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => toggleSessionFilter(opt.id)}
                      className={`h-8 px-2.5 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-orange-600 border-orange-600 text-white'
                          : 'bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isActive ? opt.activeDotClass : opt.dotClass
                        }`}
                      />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
                {selectedSessions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedSessions([])}
                    className="h-8 px-2 text-xs font-semibold text-orange-700 dark:text-orange-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Tất cả
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setOnlyMySchedule((v) => !v)}
                  className={`h-8 px-2.5 text-xs font-medium rounded-lg border whitespace-nowrap cursor-pointer ${
                    onlyMySchedule
                      ? 'bg-orange-50 dark:bg-orange-950/40 border-orange-300 dark:border-orange-500/40 text-orange-700 dark:text-orange-300'
                      : 'bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                  }`}
                >
                  {!canManageSchedule ? 'Riêng tôi' : 'Lịch của tôi'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowCancelled((v) => !v)}
                  className={`h-8 px-2.5 text-xs font-medium rounded-lg border whitespace-nowrap cursor-pointer ${
                    showCancelled
                      ? 'bg-orange-600 border-orange-600 text-white'
                      : 'bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                  }`}
                >
                  {showCancelled ? 'Hiện lịch hủy' : 'Ẩn lịch hủy'}
                </button>

                <button
                  type="button"
                  disabled={exportingExcel}
                  onClick={handleExportExcel}
                  className="h-8 px-2.5 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 disabled:opacity-60 text-zinc-800 dark:text-zinc-100 text-xs font-medium rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{exportingExcel ? '...' : 'Excel'}</span>
                </button>

                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={handleExportPdf}
                  className="h-8 px-2.5 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 text-xs font-medium rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                  <span>{exportingPdf ? '...' : 'PDF'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main Personnel Gantt Matrix or Event List / Timeline */}
      {viewMode === 'gantt' ? (
        <div
          data-tour="gantt-board"
          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden"
        >
          <div className="px-3.5 sm:px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400 bg-zinc-50/80 dark:bg-zinc-950/60">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                Phân bổ nhân sự ({dateWindowLabel})
              </span>
              {scaleMode === 'week' && (
                <div className="inline-flex items-center gap-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => scrollTimelineToOffset(ganttScrollRef, 'before', dayColWidth)}
                    className="px-2 py-0.5 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 rounded text-zinc-700 dark:text-zinc-200 cursor-pointer whitespace-nowrap"
                  >
                    ← -3 ngày
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollTimelineToOffset(ganttScrollRef, 'focus', dayColWidth)}
                    className="px-2 py-0.5 bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-500/40 hover:bg-orange-100 dark:hover:bg-orange-950/60 rounded text-orange-800 dark:text-orange-300 font-medium cursor-pointer whitespace-nowrap"
                  >
                    7 ngày chính
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollTimelineToOffset(ganttScrollRef, 'after', dayColWidth)}
                    className="px-2 py-0.5 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 rounded text-zinc-700 dark:text-zinc-200 cursor-pointer whitespace-nowrap"
                  >
                    +4 ngày →
                  </button>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] sm:text-xs">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
                <span>Đã xác nhận</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" />
                <span>Chờ xác nhận</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-zinc-400 inline-block" />
                <span>Báo bận</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm border-2 border-red-600 bg-red-100 dark:bg-red-950/60 inline-block" />
                <span>Trùng lịch</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-200 dark:bg-amber-900/70 border border-amber-400 dark:border-amber-500/60 inline-block" />
                <span>Báo off</span>
              </span>
            </div>
          </div>

          {personnelRows.length > 0 && scheduledRows.length === 0 && (
            <div className="px-4 py-4 text-center text-xs text-zinc-500 dark:text-zinc-400 bg-zinc-50/40 dark:bg-zinc-950/40 border-b border-zinc-200 dark:border-zinc-800">
              {canManageSchedule
                ? endedScheduleCount > 0
                  ? 'Không còn nhân sự nào có lịch trình từ hôm nay trở đi. Bạn có thể mở rộng danh sách bên dưới để xem nhân sự đã hết lịch hoặc chưa xếp lịch.'
                  : 'Chưa có nhân sự nào được xếp lịch trên hệ thống. Bạn có thể mở rộng danh sách bên dưới để xem toàn bộ nhân sự.'
                : endedScheduleCount > 0
                ? 'Hiện bạn không còn điểm khai trương nào từ hôm nay trở đi.'
                : 'Hiện chưa có điểm khai trương nào bạn được phân công.'}
            </div>
          )}

          <div
            ref={ganttScrollRef}
            onScroll={handleGanttScroll}
            onMouseDown={handleTimelineMouseDown}
            onMouseMove={handleTimelineMouseMove}
            onMouseUp={handleTimelineMouseUpOrLeave}
            onMouseLeave={handleTimelineMouseUpOrLeave}
            onClickCapture={handleTimelineClickCapture}
            className="overflow-auto max-h-[62dvh] sm:max-h-[calc(100dvh-280px)] min-h-[180px] gantt-scroll select-none cursor-grab active:cursor-grabbing"
          >
            <div
              style={{
                width: `${leftColWidth + visibleDates.length * dayColWidth}px`,
              }}
            >
              {/* Timeline Header */}
              <div className="flex border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 sticky top-0 z-20">
                <div
                  style={{ width: `${leftColWidth}px` }}
                  className="shrink-0 sticky left-0 z-30 bg-zinc-950 dark:bg-[#232427] text-white dark:text-zinc-100 border-r border-zinc-800 flex items-center justify-between font-semibold px-2.5 py-2 text-[11px]"
                >
                  <span>Nhân sự</span>
                  <span className="text-[10px] font-mono font-normal text-zinc-400 tabular-nums">
                    {scheduledRows.length}/{personnelRows.length}
                  </span>
                </div>
                <div className="flex flex-1">
                  {visibleDates.map((d) => {
                    const isToday = d === todayYMD;
                    const wd = getWeekdayLabel(d);
                    const isWeekend = wd === 'CN' || wd === 'T7';
                    return (
                      <div
                        key={d}
                        style={{ width: `${dayColWidth}px` }}
                        className={`shrink-0 border-r text-center px-1 py-1.5 ${
                          isToday
                            ? 'bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 font-bold border-r-orange-200 dark:border-r-orange-500/40 border-b-2 border-b-orange-600'
                            : isWeekend
                            ? 'bg-zinc-100/80 dark:bg-zinc-900/90 text-zinc-600 dark:text-zinc-400 border-zinc-200/80 dark:border-zinc-800'
                            : 'text-zinc-700 dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-800'
                        }`}
                      >
                        <div className="text-[10px] leading-tight">
                          {isToday ? 'H.nay' : wd}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums mt-0.5 leading-tight">
                          {formatDisplayDate(d)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Virtualized Personnel Rows */}
              {personnelRows.length === 0 ? (
                <div className="p-10 text-center space-y-2.5 text-sm text-zinc-500 dark:text-zinc-400">
                  <div>Không tìm thấy nhân sự phù hợp với bộ lọc hiện tại.</div>
                  {(selectedSessions.length > 0 || selectedStatuses.length > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSessions([]);
                        setSelectedStatuses([]);
                      }}
                      className="h-9 px-3.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Xóa bộ lọc trạng thái & ca trực</span>
                    </button>
                  )}
                </div>
              ) : (
                <div>

                  {ganttVirtualWindow.topSpacerPx > 0 && (
                    <div aria-hidden="true" style={{ height: `${ganttVirtualWindow.topSpacerPx}px` }} />
                  )}

                  {ganttFlatItems
                    .slice(ganttVirtualWindow.startIndex, ganttVirtualWindow.endIndex + 1)
                    .map((item) => {
                      if (item.kind === 'unscheduled_header') {
                        return (
                          <div
                            key={item.key}
                            style={{ height: `${item.height}px` }}
                            className="flex bg-zinc-50/90 dark:bg-zinc-950/70 border-b border-zinc-200 dark:border-zinc-800"
                          >
                            <button
                              type="button"
                              onClick={() => setIsUnscheduledExpanded((v) => !v)}
                              style={{
                                width: ganttViewportWidth > 0 ? `${ganttViewportWidth}px` : '100%',
                              }}
                              className="sticky left-0 z-10 shrink-0 h-full flex items-center justify-between gap-3 px-3 py-2 text-left hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Users className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0" />
                                <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                                  {collapsedHeaderLabel}
                                </span>
                                <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                                  · {unscheduledRows.length} người
                                </span>
                              </div>
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange-700 dark:text-orange-400 shrink-0 whitespace-nowrap">
                                <span>{shouldShowUnscheduled ? 'Thu gọn' : 'Mở rộng tất cả'}</span>
                                {shouldShowUnscheduled ? (
                                  <ChevronUp className="w-4 h-4" />
                                ) : (
                                  <ChevronDown className="w-4 h-4" />
                                )}
                              </span>
                            </button>
                          </div>
                        );
                      }

                      if (item.kind === 'unscheduled') {
                        const { user, bars, windowDaysCount, systemDaysCount } = item.row;
                        const isEndedSchedule = systemDaysCount > 0;
                        const collapsedSubtitle = isEndedSchedule
                          ? user.department
                            ? `${user.department} · Hết lịch (${systemDaysCount}n)`
                            : `Đã hết lịch (${systemDaysCount}n)`
                          : user.department
                          ? `${user.department} · Chưa xếp lịch`
                          : 'Chưa xếp lịch';
                        return (
                          <div
                            key={item.key}
                            style={{ height: `${item.height}px` }}
                            className="flex bg-zinc-50/35 dark:bg-zinc-950/30 hover:bg-zinc-50 dark:hover:bg-zinc-800/35 border-b border-zinc-200 dark:border-zinc-800"
                          >
                            <div
                              style={{ width: `${leftColWidth}px` }}
                              title={
                                isEndedSchedule
                                  ? `${user.internalName} — Đã hết lịch trình (${systemDaysCount} ngày trước đó)`
                                  : `${user.internalName} — Chưa xếp lịch`
                              }
                              className="shrink-0 h-full sticky left-0 z-10 bg-zinc-50/95 dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 flex flex-col justify-center px-2.5 py-1"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate">
                                  {user.internalName}
                                </span>
                                <span
                                  className={`text-[10px] font-mono tabular-nums shrink-0 ${
                                    windowDaysCount > 0
                                      ? 'text-zinc-500 dark:text-zinc-400 font-semibold'
                                      : 'text-zinc-400 dark:text-zinc-500'
                                  }`}
                                >
                                  {windowDaysCount}n
                                </span>
                              </div>
                              <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                                {collapsedSubtitle}
                              </div>
                            </div>

                            <div className="relative flex-1 flex h-full">
                              {visibleDates.map((d) => {
                                const isToday = d === todayYMD;
                                const wd = getWeekdayLabel(d);
                                const isWeekend = wd === 'CN' || wd === 'T7';
                                const cellDayOffs = dayOffByUserDate.get(`${user.id}|${d}`) || [];
                                const hasDayOff = cellDayOffs.length > 0;
                                const dayOffTip = hasDayOff
                                  ? cellDayOffs
                                      .map(
                                        (off) =>
                                          `Báo off (${sessionLabel(off.session)})${off.reason ? `: ${off.reason}` : ''}`
                                      )
                                      .join(' | ')
                                  : undefined;
                                return (
                                  <div
                                    key={d}
                                    style={{ width: `${dayColWidth}px` }}
                                    title={dayOffTip}
                                    className={`shrink-0 h-full border-r relative ${
                                      hasDayOff
                                        ? 'bg-amber-50/75 dark:bg-amber-950/30 border-zinc-100 dark:border-zinc-800/80'
                                        : isToday
                                        ? 'bg-orange-50/40 dark:bg-orange-950/20 border-r-orange-200/70 dark:border-r-orange-500/30'
                                        : isWeekend
                                        ? 'bg-zinc-50/75 dark:bg-zinc-950/45 border-zinc-100 dark:border-zinc-800/80'
                                        : 'border-zinc-100 dark:border-zinc-800/80'
                                    }`}
                                  >
                                    {hasDayOff && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSelectedDayOffCell({
                                            user,
                                            date: d,
                                            entries: cellDayOffs,
                                          })
                                        }
                                        aria-label={`Xem chi tiết báo off của ${user.internalName} ngày ${formatFullDisplayDate(d)}`}
                                        className="w-full h-full flex items-end justify-end p-1 cursor-pointer hover:bg-amber-100/60 dark:hover:bg-amber-900/35 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 touch-manipulation"
                                      >
                                        <span className="px-1.5 py-0.5 rounded bg-amber-200/90 dark:bg-amber-900/85 text-[9px] font-mono font-bold text-amber-950 dark:text-amber-100 leading-none">
                                          OFF
                                        </span>
                                      </button>
                                    )}
                                  </div>
                                );
                              })}

                              {bars.map((bar) => renderGanttBar(bar))}
                            </div>
                          </div>
                        );
                      }

                      const { user, bars, windowDaysCount, upcomingDaysCount, systemDaysCount } = item.row;
                      const rowHeight = item.height;
                      const hasOtherPeriodOnly = windowDaysCount === 0 && systemDaysCount > 0;
                      const otherPeriodBadge =
                        upcomingDaysCount > 0 ? `${upcomingDaysCount}n sắp tới` : `${systemDaysCount}n tổng`;
                      return (
                        <div
                          key={item.key}
                          style={{ height: `${rowHeight}px` }}
                          className="flex hover:bg-zinc-50/60 dark:hover:bg-zinc-800/35 border-b border-zinc-200 dark:border-zinc-800"
                        >
                          {/* Sticky Left Personnel Cell */}
                          <div
                            style={{ width: `${leftColWidth}px` }}
                            title={
                              hasOtherPeriodOnly
                                ? upcomingDaysCount > 0
                                  ? `${user.internalName} — Có ${upcomingDaysCount} ngày lịch sắp tới ở khung thời gian khác`
                                  : `${user.internalName} — Có ${systemDaysCount} ngày lịch ở khung thời gian khác`
                                : `${user.internalName}${user.department ? ` (${user.department})` : ''}`
                            }
                            className="shrink-0 h-full sticky left-0 z-10 bg-white dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 flex flex-col justify-center px-2.5 py-1.5"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] sm:text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {user.internalName}
                              </span>
                              <span
                                className={`text-[10px] font-mono font-semibold tabular-nums shrink-0 ${
                                  windowDaysCount > 0 ? 'text-orange-600 dark:text-orange-400' : 'text-zinc-400 dark:text-zinc-500'
                                }`}
                              >
                                {windowDaysCount}n
                              </span>
                            </div>
                            <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1 truncate">
                              <span className="truncate">{user.department || 'Nhân sự'}</span>
                              {hasOtherPeriodOnly && (
                                <span className="text-zinc-400 dark:text-zinc-500 tabular-nums shrink-0">· {otherPeriodBadge}</span>
                              )}
                            </div>
                          </div>

                          {/* Timeline Track */}
                          <div className="relative flex-1 flex h-full">
                            {visibleDates.map((d) => {
                              const isToday = d === todayYMD;
                              const wd = getWeekdayLabel(d);
                              const isWeekend = wd === 'CN' || wd === 'T7';
                              const cellDayOffs = dayOffByUserDate.get(`${user.id}|${d}`) || [];
                              const hasDayOff = cellDayOffs.length > 0;
                              const dayOffTip = hasDayOff
                                ? cellDayOffs
                                    .map(
                                      (off) =>
                                        `Báo off (${sessionLabel(off.session)})${off.reason ? `: ${off.reason}` : ''}`
                                    )
                                    .join(' | ')
                                : undefined;
                              return (
                                <div
                                  key={d}
                                  style={{ width: `${dayColWidth}px` }}
                                  title={dayOffTip}
                                  className={`shrink-0 h-full border-r relative ${
                                    hasDayOff
                                      ? 'bg-amber-50/75 dark:bg-amber-950/30 border-zinc-100 dark:border-zinc-800/80'
                                      : isToday
                                      ? 'bg-orange-50/55 dark:bg-orange-950/25 border-r-orange-200/80 dark:border-r-orange-500/30'
                                      : isWeekend
                                      ? 'bg-zinc-50/75 dark:bg-zinc-950/45 border-zinc-100 dark:border-zinc-800/80'
                                      : 'border-zinc-100 dark:border-zinc-800/80'
                                  }`}
                                >
                                  {hasDayOff && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedDayOffCell({
                                          user,
                                          date: d,
                                          entries: cellDayOffs,
                                        })
                                      }
                                      aria-label={`Xem chi tiết báo off của ${user.internalName} ngày ${formatFullDisplayDate(d)}`}
                                      className="w-full h-full flex items-end justify-end p-1 cursor-pointer hover:bg-amber-100/60 dark:hover:bg-amber-900/35 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 touch-manipulation"
                                    >
                                      <span className="px-1.5 py-0.5 rounded bg-amber-200/90 dark:bg-amber-900/85 text-[9px] font-mono font-bold text-amber-950 dark:text-amber-100 leading-none">
                                        OFF
                                      </span>
                                    </button>
                                  )}
                                </div>
                              );
                            })}

                            {bars.map((bar) => renderGanttBar(bar))}
                          </div>
                        </div>
                      );
                    })}

                  {ganttVirtualWindow.bottomSpacerPx > 0 && (
                    <div aria-hidden="true" style={{ height: `${ganttVirtualWindow.bottomSpacerPx}px` }} />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Event List Section with Dạng danh sách | Timeline ngang switcher */
        <div className="space-y-3">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
              {eventsSubView === 'timeline'
                ? `Timeline sự kiện (${filteredOpenings.length}) · ${dateWindowLabel}`
                : `Tổng cộng ${filteredOpenings.length} sự kiện khai trương`}
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex items-center p-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setEventsSubView('list')}
                  className={`h-8 px-3 text-xs font-medium rounded-md inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    eventsSubView === 'list'
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Dạng danh sách</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEventsSubView('timeline')}
                  className={`h-8 px-3 text-xs font-medium rounded-md inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    eventsSubView === 'timeline'
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <CalendarRange className="w-3.5 h-3.5" />
                  <span>Timeline ngang</span>
                </button>
              </div>
            </div>
          </div>

          {filteredOpenings.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-10 text-center">
              <CalendarIcon className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto mb-3" />
              <div className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {selectedSessions.length > 0 || selectedStatuses.length > 0
                  ? 'Không có sự kiện khớp bộ lọc hiện tại'
                  : 'Chưa có lịch khai trương nào'}
              </div>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                {selectedSessions.length > 0 || selectedStatuses.length > 0
                  ? 'Thử chọn thêm trạng thái xác nhận / ca trực khác hoặc bỏ lọc để xem toàn bộ danh sách.'
                  : canCreateOpenings
                  ? 'Bắt đầu bằng cách tạo yêu cầu khai trương và phân công nhân sự.'
                  : canManageSchedule
                  ? 'Chưa có lịch khai trương nào trên hệ thống.'
                  : 'Khi Quản lý xếp lịch cho bạn, thông tin sẽ tự động đồng bộ tại đây.'}
              </p>
              {selectedSessions.length > 0 || selectedStatuses.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSessions([]);
                    setSelectedStatuses([]);
                  }}
                  className="mt-4 h-10 px-4 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Xóa bộ lọc hiện tại</span>
                </button>
              ) : (
                canCreateOpenings && (
                  <button
                    type="button"
                    onClick={onOpenCreate}
                    className="mt-4 h-10 px-4 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tạo lịch khai trương</span>
                  </button>
                )
              )}
            </div>
          ) : eventsSubView === 'list' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredOpenings.map((op) => {
                const opAsgs = exportAssignmentsByOpeningId.get(op.id) || EMPTY_ASSIGNMENTS;
                const myAsgs = opAsgs.filter((a) => a.userId === currentUser.id);
                const staffCount = new Set(opAsgs.map((a) => a.userId)).size;
                const dayCount = new Set(opAsgs.map((a) => a.workDate)).size;
                const effectiveDates = getOpeningEffectiveDates(op, opAsgs);
                const hasConflict = opAsgs.some((a) => conflictedAssignmentIds.has(a.id));
                const myHasBusy = myAsgs.some((a) => a.confirmationStatus === 'busy');
                const myAllConfirmed =
                  myAsgs.length > 0 && myAsgs.every((a) => a.confirmationStatus === 'confirmed');
                const myStatus: ConfirmationStatus = myHasBusy
                  ? 'busy'
                  : myAllConfirmed
                  ? 'confirmed'
                  : 'pending';
                const myExistingBusyNote = myAsgs.find((a) => a.busyNote)?.busyNote || '';
                const confirmActionState = evaluateOpeningConfirmAction({
                  opening: op,
                  userAssignments: myAsgs,
                });
                const isConfirmPending = pendingConfirmOpeningIds.includes(op.id);
                const isQuickBusyOpen = quickBusyOpeningId === op.id;
                const isSubmittingThis = respondingOpeningId === op.id || isConfirmPending;
                const isConfirmLocked = !confirmActionState.canConfirm || isConfirmPending;
                const displayMyStatus: ConfirmationStatus = isConfirmPending ? 'confirmed' : myStatus;

                return (
                  <div
                    key={op.id}
                    onClick={() => onSelectOpening(op)}
                    className={`bg-white dark:bg-zinc-900 border rounded-2xl p-4 cursor-pointer transition-colors hover:border-zinc-400 dark:hover:border-zinc-600 flex flex-col justify-between gap-3 ${
                      op.status === 'cancelled'
                        ? 'border-zinc-200 dark:border-zinc-800 opacity-70'
                        : hasConflict
                        ? 'border-red-300 dark:border-red-500/45'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-orange-700 dark:text-orange-400">{op.customerName}</span>
                        <span
                          className={`font-medium ${
                            op.status === 'cancelled'
                              ? 'text-zinc-500 dark:text-zinc-400'
                              : hasConflict
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {op.status === 'cancelled'
                            ? 'Đã hủy'
                            : hasConflict
                            ? 'Có trùng lịch'
                            : 'Đang hoạt động'}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100 mt-1">{op.locationName}</h3>
                      {(() => {
                        const locationInfo = getOpeningLocationMissingInfo(op);
                        const showWarn = op.status === 'active' && locationInfo.isMissingLocation;
                        return (
                          <div className="mt-1.5 space-y-1">
                            <div className="text-xs text-zinc-600 dark:text-zinc-400 flex items-start gap-1.5">
                              <MapPin
                                className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                                  locationInfo.missingAddress
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-zinc-400'
                                }`}
                              />
                              {locationInfo.missingAddress ? (
                                <span className="font-medium text-amber-700 dark:text-amber-300">
                                  Chưa có địa chỉ — cần cập nhật
                                  {!locationInfo.missingCoords && op.lat !== null && op.lng !== null
                                    ? ` (${op.lat.toFixed(4)}, ${op.lng.toFixed(4)})`
                                    : ''}
                                </span>
                              ) : (
                                <span className="line-clamp-2">{op.address}</span>
                              )}
                            </div>
                            {showWarn && !locationInfo.missingAddress && locationInfo.missingCoords && (
                              <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300 flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                <span>Chưa ghim tọa độ bản đồ</span>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 font-mono tabular-nums">
                        <span>{formatDateRunsSummary(effectiveDates, true)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{dayCount} ngày</span>
                        <span aria-hidden="true">·</span>
                        <span>{staffCount} nhân sự</span>
                        {op.picName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans font-medium text-zinc-800 dark:text-zinc-200">
                              PIC: {op.picName}
                            </span>
                          </>
                        )}
                      </div>
                      {op.notes && (
                        <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-100 dark:border-zinc-700 rounded-lg px-2.5 py-2 line-clamp-2">
                          {op.notes}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
                      {op.status === 'active' && myAsgs.length > 0 && (
                        <div className="text-xs text-zinc-600 dark:text-zinc-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>
                            Phản hồi của bạn:{' '}
                            <strong
                              className={
                                displayMyStatus === 'confirmed'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : displayMyStatus === 'busy'
                                  ? 'text-red-700 dark:text-red-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }
                            >
                              {confirmationLabel(displayMyStatus)}
                            </strong>
                          </span>
                          {confirmActionState.needsNoteConfirmation && !isConfirmPending && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-amber-700 dark:text-amber-400">
                                Chờ xác nhận lưu ý mới
                              </span>
                            </>
                          )}
                          {displayMyStatus === 'busy' && myExistingBusyNote && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-red-700 dark:text-red-300 truncate max-w-full">
                                {myExistingBusyNote}
                              </span>
                            </>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {hasNavigableOpeningLocation(op) ? (
                          <a
                            href={getGoogleMapsDirectionsUrl(op)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-100 text-xs font-medium rounded-lg inline-flex items-center gap-1.5"
                          >
                            <Navigation className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                            <span>Mở Google Maps</span>
                          </a>
                        ) : (
                          <span className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 bg-amber-50/80 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 text-xs font-medium rounded-lg inline-flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>Chưa có vị trí Maps</span>
                          </span>
                        )}

                        {op.status === 'active' && myAsgs.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              disabled={isConfirmLocked || isSubmittingThis}
                              aria-disabled={isConfirmLocked || isSubmittingThis}
                              onClick={async () => {
                                if (isConfirmLocked || respondLockRef.current.has(op.id)) return;
                                respondLockRef.current.add(op.id);
                                setPendingConfirmOpeningIds((prev) =>
                                  prev.includes(op.id) ? prev : [...prev, op.id]
                                );
                                setRespondingOpeningId(op.id);
                                try {
                                  await onQuickRespond(
                                    op.id,
                                    'confirmed',
                                    '',
                                    confirmActionState.isNoteOnlyConfirm
                                      ? { acknowledgeNoteOnly: true }
                                      : undefined
                                  );
                                  if (isQuickBusyOpen) {
                                    setQuickBusyOpeningId(null);
                                    setQuickBusyNote('');
                                  }
                                } finally {
                                  respondLockRef.current.delete(op.id);
                                  setPendingConfirmOpeningIds((prev) =>
                                    prev.filter((id) => id !== op.id)
                                  );
                                  setRespondingOpeningId(null);
                                }
                              }}
                              className={`min-h-[44px] sm:min-h-0 sm:h-9 px-3 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 touch-manipulation transition-colors ${
                                isConfirmLocked
                                  ? 'bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 cursor-default'
                                  : 'bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white cursor-pointer'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {isConfirmLocked
                                  ? confirmActionState.isNoteOnlyConfirm && isConfirmPending
                                    ? 'Đã xác nhận lưu ý'
                                    : 'Đã xác nhận'
                                  : confirmActionState.isNoteOnlyConfirm
                                  ? 'Xác nhận lưu ý'
                                  : confirmActionState.needsNoteConfirmation
                                  ? 'Xác nhận & lưu ý'
                                  : 'Xác nhận'}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={isSubmittingThis}
                              onClick={() => {
                                if (isQuickBusyOpen) {
                                  setQuickBusyOpeningId(null);
                                } else {
                                  setQuickBusyOpeningId(op.id);
                                  setQuickBusyNote(myExistingBusyNote);
                                }
                              }}
                              className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 bg-white dark:bg-zinc-800 border border-red-200 dark:border-red-500/40 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-60 text-red-700 dark:text-red-300 text-xs font-semibold rounded-lg cursor-pointer touch-manipulation"
                            >
                              {displayMyStatus === 'busy' ? 'Cập nhật báo bận' : 'Báo bận'}
                            </button>
                          </div>
                        )}
                      </div>

                      {op.status === 'active' && myAsgs.length > 0 && isQuickBusyOpen && (
                        <div
                          className="flex flex-wrap sm:flex-nowrap gap-2 pt-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <ClearableInput
                            type="text"
                            value={quickBusyNote}
                            onChange={(e) => setQuickBusyNote(e.target.value)}
                            onClear={() => setQuickBusyNote('')}
                            clearButtonLabel="Xóa lý do báo bận"
                            containerClassName="flex-1 min-w-[160px]"
                            placeholder="Nhập lý do báo bận (tùy chọn)..."
                            className="w-full min-h-[44px] sm:min-h-0 sm:h-9 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                          />
                          <button
                            type="button"
                            disabled={isSubmittingThis}
                            onClick={async () => {
                              if (respondLockRef.current.has(op.id)) return;
                              respondLockRef.current.add(op.id);
                              setRespondingOpeningId(op.id);
                              try {
                                await onQuickRespond(op.id, 'busy', quickBusyNote);
                                setQuickBusyOpeningId(null);
                                setQuickBusyNote('');
                              } finally {
                                respondLockRef.current.delete(op.id);
                                setRespondingOpeningId(null);
                              }
                            }}
                            className="min-h-[44px] sm:min-h-0 sm:h-9 px-3.5 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white text-xs font-semibold rounded-lg cursor-pointer touch-manipulation shrink-0"
                          >
                            {isSubmittingThis ? 'Đang gửi...' : 'Gửi báo bận'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Horizontal Event Timeline */
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
              {scaleMode === 'week' && (
                <div className="px-3.5 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-zinc-600 dark:text-zinc-400">
                    Kéo ngang hoặc chọn nhanh để xem lùi 3 ngày và tiến 4 ngày
                  </span>
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => scrollTimelineToOffset(eventScrollRef, 'before', eventDayColWidth)}
                      className="px-2 py-0.5 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 rounded text-zinc-700 dark:text-zinc-200 cursor-pointer whitespace-nowrap"
                    >
                      ← -3 ngày
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollTimelineToOffset(eventScrollRef, 'focus', eventDayColWidth)}
                      className="px-2 py-0.5 bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-500/40 hover:bg-orange-100 dark:hover:bg-orange-950/60 rounded text-orange-800 dark:text-orange-300 font-medium cursor-pointer whitespace-nowrap"
                    >
                      7 ngày chính
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollTimelineToOffset(eventScrollRef, 'after', eventDayColWidth)}
                      className="px-2 py-0.5 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 rounded text-zinc-700 dark:text-zinc-200 cursor-pointer whitespace-nowrap"
                    >
                      +4 ngày →
                    </button>
                  </div>
                </div>
              )}
              <div
                ref={eventScrollRef}
                onScroll={handleEventScroll}
                onMouseDown={handleTimelineMouseDown}
                onMouseMove={handleTimelineMouseMove}
                onMouseUp={handleTimelineMouseUpOrLeave}
                onMouseLeave={handleTimelineMouseUpOrLeave}
                onClickCapture={handleTimelineClickCapture}
                className="overflow-auto max-h-[62dvh] sm:max-h-[calc(100dvh-280px)] min-h-[180px] gantt-scroll select-none cursor-grab active:cursor-grabbing"
              >
                <div
                  style={{
                    width: `${eventLeftColWidth + visibleDates.length * eventDayColWidth}px`,
                  }}
                >
                  {/* Header */}
                  <div className="flex border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 sticky top-0 z-20">
                    <div
                      style={{ width: `${eventLeftColWidth}px` }}
                      className="shrink-0 sticky left-0 z-30 bg-zinc-950 dark:bg-[#232427] text-white dark:text-zinc-100 border-r border-zinc-800 font-semibold flex items-center justify-between px-2.5 py-2 text-[11px]"
                    >
                      <span>Sự kiện / Điểm đến</span>
                    </div>
                    <div className="flex flex-1">
                      {visibleDates.map((d) => {
                        const isToday = d === todayYMD;
                        const wd = getWeekdayLabel(d);
                        const isWeekend = wd === 'CN' || wd === 'T7';
                        return (
                          <div
                            key={d}
                            style={{ width: `${eventDayColWidth}px` }}
                            className={`shrink-0 border-r text-center px-1 py-1.5 ${
                              isToday
                                ? 'bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 font-bold border-r-orange-200 dark:border-r-orange-500/40 border-b-2 border-b-orange-600'
                                : isWeekend
                                ? 'bg-zinc-100/80 dark:bg-zinc-900/90 text-zinc-600 dark:text-zinc-400 border-zinc-200/80 dark:border-zinc-800'
                                : 'text-zinc-700 dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-800'
                            }`}
                          >
                            <div className="text-[10px]">
                              {isToday ? 'H.nay' : wd}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums mt-0.5">
                              {formatDisplayDate(d)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Virtualized Event Rows */}
                  <div>
                    {eventVirtualWindow.topSpacerPx > 0 && (
                      <div aria-hidden="true" style={{ height: `${eventVirtualWindow.topSpacerPx}px` }} />
                    )}

                    {eventTimelineRows
                      .slice(eventVirtualWindow.startIndex, eventVirtualWindow.endIndex + 1)
                      .map(
                        ({
                          opening,
                          effectiveDates,
                          staffCount,
                          confirmedStaff,
                          busyStaff,
                          totalDays,
                          hasConflict,
                          segments,
                        }) => {
                          const rowHeight = eventRowHeight;
                          const isCancelled = opening.status === 'cancelled';

                          let barStyle =
                            'bg-orange-50 dark:bg-orange-950/50 border-orange-300 dark:border-orange-500/50 text-orange-950 dark:text-orange-100 hover:border-orange-400';
                          if (isCancelled) {
                            barStyle =
                              'bg-zinc-100 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400 line-through opacity-75';
                          } else if (hasConflict) {
                            barStyle =
                              'bg-red-50 dark:bg-red-950/70 border-2 border-red-600 dark:border-red-500 text-red-950 dark:text-red-100 shadow-sm';
                          } else if (staffCount > 0 && confirmedStaff === staffCount) {
                            barStyle =
                              'bg-emerald-50 dark:bg-emerald-950/55 border-emerald-300 dark:border-emerald-500/50 text-emerald-950 dark:text-emerald-100 hover:border-emerald-400';
                          } else if (busyStaff > 0) {
                            barStyle =
                              'bg-amber-50 dark:bg-amber-950/55 border-amber-300 dark:border-amber-500/50 text-amber-950 dark:text-amber-100 hover:border-amber-400';
                          }

                          return (
                            <div
                              key={opening.id}
                              style={{ height: `${rowHeight}px` }}
                              className="flex hover:bg-zinc-50/50 dark:hover:bg-zinc-800/35 border-b border-zinc-200 dark:border-zinc-800"
                            >
                              {/* Sticky Left Event Cell */}
                              <button
                                type="button"
                                onClick={() => onSelectOpening(opening)}
                                style={{ width: `${eventLeftColWidth}px` }}
                                className="shrink-0 h-full sticky left-0 z-10 bg-white dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 text-left flex flex-col justify-center cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/70 px-2.5 py-1.5"
                              >
                                <div className="text-[10px] font-semibold text-orange-700 dark:text-orange-400 truncate">
                                  {opening.customerName}
                                </div>
                                <div className="text-[11px] font-bold text-zinc-900 dark:text-zinc-100 truncate mt-0.5">
                                  {opening.locationName}
                                </div>
                                <div className="text-[10px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5 truncate">
                                  {staffCount} NS · {totalDays} ngày
                                  {opening.picName ? ` · PIC: ${opening.picName}` : ''}
                                </div>
                              </button>

                              {/* Horizontal Track */}
                              <div className="relative flex-1 flex items-center h-full">
                                {visibleDates.map((d) => {
                                  const isToday = d === todayYMD;
                                  const wd = getWeekdayLabel(d);
                                  const isWeekend = wd === 'CN' || wd === 'T7';
                                  return (
                                    <div
                                      key={d}
                                      style={{ width: `${eventDayColWidth}px` }}
                                      className={`shrink-0 h-full border-r ${
                                        isToday
                                          ? 'bg-orange-50/55 dark:bg-orange-950/25 border-r-orange-200/80 dark:border-r-orange-500/30'
                                          : isWeekend
                                          ? 'bg-zinc-50/70 dark:bg-zinc-950/45 border-zinc-100 dark:border-zinc-800/80'
                                          : 'border-zinc-100 dark:border-zinc-800/80'
                                      }`}
                                    />
                                  );
                                })}

                                {segments.length > 0 ? (
                                  segments.map((seg) => {
                                    const locationInfo = getOpeningLocationMissingInfo(opening);
                                    const showMissingLoc =
                                      !isCancelled && locationInfo.isMissingLocation;
                                    return (
                                      <button
                                        key={`${opening.id}_${seg.startIndex}`}
                                        type="button"
                                        onClick={() => onSelectOpening(opening)}
                                        style={{
                                          left: `${seg.startIndex * eventDayColWidth + 3}px`,
                                          width: `${Math.max(
                                            eventDayColWidth - 6,
                                            seg.spanCols * eventDayColWidth - 6
                                          )}px`,
                                          height: `${rowHeight - 10}px`,
                                        }}
                                        title={`${opening.customerName} - ${opening.locationName} (${formatDateRunsSummary(
                                          effectiveDates,
                                          true
                                        )} · ${staffCount} NS · ${totalDays} ngày${opening.picName ? ` · PIC: ${opening.picName}` : ''}${showMissingLoc ? ` · ⚠ ${locationInfo.summaryLabel}` : ''})`}
                                        className={`absolute rounded-lg border text-left flex flex-col justify-center overflow-hidden cursor-pointer px-2 py-1 ${barStyle}`}
                                      >
                                        <div className="flex items-center justify-between gap-1.5">
                                          <span className="text-[11px] font-semibold truncate leading-tight">
                                            {opening.customerName} - {opening.locationName}
                                          </span>
                                          <span className="inline-flex items-center gap-0.5 shrink-0">
                                            {showMissingLoc && (
                                              <span
                                                title={locationInfo.summaryLabel}
                                                className="inline-flex items-center"
                                              >
                                                <MapPin className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                                              </span>
                                            )}
                                            {hasConflict && (
                                              <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                                            )}
                                          </span>
                                        </div>
                                        {opening.picName && (
                                          <div className="text-[10px] font-medium opacity-90 truncate leading-tight mt-0.5">
                                            PIC: {opening.picName}
                                          </div>
                                        )}
                                        <div className="text-[10px] opacity-85 font-mono tabular-nums truncate leading-tight mt-0.5">
                                          {isCancelled
                                            ? 'Đã hủy'
                                            : seg.spanCols === 1 && segments.length > 1
                                            ? `${formatDisplayDate(seg.dates[0])} · ${confirmedStaff}/${staffCount}`
                                            : `${confirmedStaff}/${staffCount} xác nhận · ${totalDays}n`}
                                          {hasConflict ? ' · TRÙNG' : ''}
                                          {showMissingLoc && (
                                            <span className="font-sans font-semibold text-amber-700 dark:text-amber-300">
                                              {' · Thiếu vị trí'}
                                            </span>
                                          )}
                                        </div>
                                      </button>
                                    );
                                  })
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setAnchorDate(effectiveDates[0] || opening.startDate)}
                                    className="ml-3 px-2.5 py-1 text-[11px] font-medium text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-500/40 rounded-lg hover:bg-orange-100 dark:hover:bg-orange-950/60 cursor-pointer whitespace-nowrap z-[1]"
                                  >
                                    {formatDateRunsSummary(effectiveDates, false)} · Chuyển tới ngày
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        }
                      )}

                    {eventVirtualWindow.bottomSpacerPx > 0 && (
                      <div aria-hidden="true" style={{ height: `${eventVirtualWindow.bottomSpacerPx}px` }} />
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Quick Export Hint Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400 px-1">
        <span className="inline-flex items-center gap-1.5">
          <Download className="w-3.5 h-3.5" />
          <span>Dữ liệu xuất Excel / PDF phản ánh trực tiếp bộ lọc hiện tại và tổng hợp số ngày công theo từng địa điểm.</span>
        </span>
        {exportError && (
          <span className="text-red-600 dark:text-red-400 font-medium">{exportError}</span>
        )}
      </div>

      {/* Day-off Detail Sheet / Modal */}
      {selectedDayOffCell && (
        <DayOffCellModal
          cell={selectedDayOffCell}
          canEdit={canManageSchedule || selectedDayOffCell.user.id === currentUser.id}
          onClose={() => setSelectedDayOffCell(null)}
          onManageDayOff={onOpenDayOff}
        />
      )}

      {/* Upcoming 24h Push Reminder Preview Modal */}
      {reminderModalOpen && canCreateOpenings && onRemindUpcoming24h && upcoming24hSummary && (
        <Suspense fallback={null}>
          <UpcomingRemindersModal
            summary={upcoming24hSummary}
            onClose={() => setReminderModalOpen(false)}
            onConfirmSend={onRemindUpcoming24h}
          />
        </Suspense>
      )}
    </div>
  );
});
