import type {
  AppStateSnapshot,
  Assignment,
  ConfirmationStatus,
  OpeningEvent,
  ReminderScheduleSyncItem,
  RespondAssignmentOptions,
  ScheduleConflict,
  StaffDayOff,
  Upcoming24hOpeningReminderGroup,
  Upcoming24hRecipientSummary,
  Upcoming24hRemindersSummary,
  Upcoming24hShiftItem,
  UpcomingUserAssignment,
  UserProfile,
  UserRole,
  WorkSession,
} from '../shared/types';
import { sanitizeSafeHttpUrl } from '../lib/securityUtils';
import { compareUsersByRoleAndVietnameseName } from '../lib/firestoreSyncMappers';
import { normalizeUserRole } from '../lib/firestoreValidation';

export function isOpeningOverlapExemptRole(role: unknown): boolean {
  return normalizeUserRole(role) === 'owner';
}

export const SESSION_ORDER: WorkSession[] = ['morning', 'afternoon', 'evening', 'full_day'];

export function formatYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseYMD(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(ymd: string, days: number): string {
  const dt = parseYMD(ymd);
  dt.setDate(dt.getDate() + days);
  return formatYMD(dt);
}

const YMD_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function enumerateDates(startDate: string, endDate: string): string[] {
  if (!YMD_PATTERN.test(startDate) || !YMD_PATTERN.test(endDate) || startDate > endDate) {
    return [];
  }
  const startDt = parseYMD(startDate);
  const endDt = parseYMD(endDate);
  if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
    return [];
  }
  const list: string[] = [];
  let cursor = startDate;
  let guard = 0;
  while (cursor <= endDate && guard < 120) {
    list.push(cursor);
    cursor = addDays(cursor, 1);
    guard++;
  }
  return list;
}

export function getWeekStartMonday(ymd: string): string {
  const dt = parseYMD(ymd);
  const day = dt.getDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diffToMonday);
  return formatYMD(dt);
}

export function getMonthStart(ymd: string): string {
  const dt = parseYMD(ymd);
  return formatYMD(new Date(dt.getFullYear(), dt.getMonth(), 1));
}

export function getMonthEnd(ymd: string): string {
  const dt = parseYMD(ymd);
  return formatYMD(new Date(dt.getFullYear(), dt.getMonth() + 1, 0));
}

export function addMonths(ymd: string, deltaMonths: number): string {
  const dt = parseYMD(ymd);
  return formatYMD(new Date(dt.getFullYear(), dt.getMonth() + deltaMonths, 1));
}

export const WEEK_PAN_BEFORE_DAYS = 3;
export const WEEK_VISIBLE_DAYS = 7;
export const WEEK_PAN_AFTER_DAYS = 4;

export function getVisibleDatesForScale(anchorDate: string, scale: 'week' | 'month'): string[] {
  if (scale === 'week') {
    const totalDays = WEEK_PAN_BEFORE_DAYS + WEEK_VISIBLE_DAYS + WEEK_PAN_AFTER_DAYS;
    return Array.from({ length: totalDays }, (_, i) => addDays(anchorDate, i - WEEK_PAN_BEFORE_DAYS));
  }
  return enumerateDates(getMonthStart(anchorDate), getMonthEnd(anchorDate));
}

export function formatDisplayDate(ymd: string): string {
  if (!ymd) return '';
  const match = String(ymd).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return String(ymd);
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatFullDisplayDate(ymd: string): string {
  return formatDisplayDate(ymd);
}

export function formatDateDMY(input: string | Date | null | undefined, fallback = ''): string {
  if (!input) return fallback;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return fallback;
    const ymdMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymdMatch) return `${ymdMatch[3]}/${ymdMatch[2]}/${ymdMatch[1]}`;
    const dmyMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (dmyMatch) return trimmed;
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return fallback || trimmed;
    const d = String(parsed.getDate()).padStart(2, '0');
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const y = parsed.getFullYear();
    return `${d}/${m}/${y}`;
  }
  if (Number.isNaN(input.getTime())) return fallback;
  const d = String(input.getDate()).padStart(2, '0');
  const m = String(input.getMonth() + 1).padStart(2, '0');
  const y = input.getFullYear();
  return `${d}/${m}/${y}`;
}

export function formatTime24h(input: string | Date | null | undefined, fallback = ''): string {
  if (!input) return fallback;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return fallback;
    const hmMatch = trimmed.match(/^([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/);
    if (hmMatch) {
      return `${hmMatch[1].padStart(2, '0')}:${hmMatch[2]}`;
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return fallback || trimmed;
    return `${String(parsed.getHours()).padStart(2, '0')}:${String(parsed.getMinutes()).padStart(2, '0')}`;
  }
  if (Number.isNaN(input.getTime())) return fallback;
  return `${String(input.getHours()).padStart(2, '0')}:${String(input.getMinutes()).padStart(2, '0')}`;
}

export function formatDateTime24h(input: string | Date | null | undefined, fallback = ''): string {
  if (!input) return fallback;
  const dt = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(dt.getTime())) {
    return typeof input === 'string' && input.trim() ? input.trim() : fallback;
  }
  return `${formatDateDMY(dt)} ${formatTime24h(dt)}`;
}

export function formatMonthMY(ym: string | null | undefined, fallback = ''): string {
  if (!ym) return fallback;
  const match = String(ym).trim().match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (!match) return String(ym).trim() || fallback;
  return `${match[2]}/${match[1]}`;
}

export function parseDateDMYToYMD(dmy: string): string | null {
  const trimmed = String(dmy || '').trim();
  const match = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(year, month - 1, day);
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function isValidTime24h(val: string): boolean {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(String(val || '').trim());
}

export function normalizeTime24hInput(val: string): string | null {
  const trimmed = String(val || '').trim();
  const colonMatch = trimmed.match(/^(\d{1,2}):(\d{1,2})$/);
  if (colonMatch) {
    const h = Number(colonMatch[1]);
    const m = Number(colonMatch[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
    return null;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 4) {
    const h = Number(digits.slice(0, 2));
    const m = Number(digits.slice(2, 4));
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }
  return null;
}

export function sortUniqueDates(dates: string[]): string[] {
  const valid = dates.filter((d) => YMD_PATTERN.test(d));
  return Array.from(new Set(valid)).sort();
}

export function getOpeningEffectiveDates(
  opening: Pick<OpeningEvent, 'id' | 'startDate'>,
  assignments: Array<Pick<Assignment, 'openingId' | 'workDate'>>
): string[] {
  const assignedDates = sortUniqueDates(
    assignments.filter((a) => a.openingId === opening.id).map((a) => a.workDate)
  );
  if (assignedDates.length > 0) {
    return assignedDates;
  }
  return YMD_PATTERN.test(opening.startDate) ? [opening.startDate] : [];
}

export function groupContiguousDateRuns(dates: string[]): string[][] {
  const sorted = sortUniqueDates(dates);
  if (sorted.length === 0) return [];
  const runs: string[][] = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    const prevRun = runs[runs.length - 1];
    const prev = prevRun[prevRun.length - 1];
    const cur = sorted[i];
    if (addDays(prev, 1) === cur) {
      prevRun.push(cur);
    } else {
      runs.push([cur]);
    }
  }
  return runs;
}

export function formatDateRunsSummary(dates: string[], fullYear = false): string {
  const runs = groupContiguousDateRuns(dates);
  if (runs.length === 0) return '';
  const fmt = fullYear ? formatFullDisplayDate : formatDisplayDate;
  const separator = fullYear ? ' → ' : '–';
  return runs
    .map((run) => {
      if (run.length === 1) return fmt(run[0]);
      return `${fmt(run[0])}${separator}${fmt(run[run.length - 1])}`;
    })
    .join(', ');
}

export function isOpeningAvailableOnOrAfter(
  opening: Pick<OpeningEvent, 'id' | 'status' | 'startDate'>,
  assignments: Array<Pick<Assignment, 'openingId' | 'workDate'>>,
  referenceYMD: string
): boolean {
  if (opening.status !== 'active') return false;
  const effectiveDates = getOpeningEffectiveDates(opening, assignments);
  return effectiveDates.some((d) => d >= referenceYMD);
}

function groupByOpeningId<T extends { openingId: string }>(items: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const arr = map.get(item.openingId);
    if (arr) {
      arr.push(item);
    } else {
      map.set(item.openingId, [item]);
    }
  }
  return map;
}

export function filterAvailableMapOpenings(
  openings: OpeningEvent[],
  assignments: Array<Pick<Assignment, 'openingId' | 'workDate'>>,
  referenceYMD: string
): { availableOpenings: OpeningEvent[]; hiddenPastCount: number } {
  const availableWithNextDate: Array<{ opening: OpeningEvent; nextDate: string }> = [];
  const assignmentsByOpening = groupByOpeningId(assignments);
  let hiddenPastCount = 0;

  for (const op of openings) {
    if (op.status !== 'active') continue;
    const effectiveDates = getOpeningEffectiveDates(op, assignmentsByOpening.get(op.id) || []);
    const nextDate = effectiveDates.find((d) => d >= referenceYMD);
    if (nextDate) {
      availableWithNextDate.push({ opening: op, nextDate });
    } else {
      hiddenPastCount++;
    }
  }

  availableWithNextDate.sort(
    (a, b) =>
      a.nextDate.localeCompare(b.nextDate) ||
      a.opening.startDate.localeCompare(b.opening.startDate) ||
      a.opening.locationName.localeCompare(b.opening.locationName)
  );

  return {
    availableOpenings: availableWithNextDate.map((item) => item.opening),
    hiddenPastCount,
  };
}

export function isOpeningUnfinishedOnOrAfter(
  opening: Pick<OpeningEvent, 'id' | 'status' | 'startDate' | 'endDate'>,
  assignments: Array<Pick<Assignment, 'openingId' | 'workDate'>>,
  referenceYMD: string
): boolean {
  if (opening.status !== 'active') return false;
  const assignedDates = sortUniqueDates(
    assignments.filter((a) => a.openingId === opening.id).map((a) => a.workDate)
  );
  if (assignedDates.length > 0) {
    return assignedDates.some((d) => d >= referenceYMD);
  }
  const latestDate =
    YMD_PATTERN.test(opening.endDate) && opening.endDate >= opening.startDate
      ? opening.endDate
      : opening.startDate;
  return YMD_PATTERN.test(latestDate) && latestDate >= referenceYMD;
}

export interface ScheduleOverviewStats {
  activeOps: number;
  pendingConfirmations: number;
  busyCount: number;
  conflictCount: number;
  unfinishedOpeningIds: Set<string>;
  visibleConflicts: ScheduleConflict[];
}

export function computeScheduleOverviewStats(params: {
  openings: OpeningEvent[];
  assignments: Assignment[];
  openingAssignments?: Assignment[];
  conflicts: ScheduleConflict[];
  referenceYMD: string;
}): ScheduleOverviewStats {
  const { openings, assignments, openingAssignments = assignments, conflicts, referenceYMD } = params;
  const openingAsgsByOpening = groupByOpeningId(openingAssignments);

  const unfinishedOpeningIds = new Set(
    openings
      .filter((op) =>
        isOpeningUnfinishedOnOrAfter(op, openingAsgsByOpening.get(op.id) || [], referenceYMD)
      )
      .map((op) => op.id)
  );

  const activeOps = unfinishedOpeningIds.size;
  let pendingConfirmations = 0;
  let busyCount = 0;
  for (const a of assignments) {
    if (!unfinishedOpeningIds.has(a.openingId)) continue;
    if (a.confirmationStatus === 'pending') pendingConfirmations++;
    else if (a.confirmationStatus === 'busy') busyCount++;
  }

  const visibleConflicts = conflicts.filter(
    (c) => unfinishedOpeningIds.has(c.openingAId) || unfinishedOpeningIds.has(c.openingBId)
  );

  return {
    activeOps,
    pendingConfirmations,
    busyCount,
    conflictCount: visibleConflicts.length,
    unfinishedOpeningIds,
    visibleConflicts,
  };
}

const WEEKDAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export function getWeekdayLabel(ymd: string): string {
  const dt = parseYMD(ymd);
  return WEEKDAY_LABELS[dt.getDay()] || '';
}

export function roleLabel(role: UserRole | 'manager' | string): string {
  if (role === 'admin') return 'Quản trị viên';
  if (role === 'owner') return 'Owner';
  if (role === 'chain_manager' || role === 'manager') return 'Quản lý chuỗi';
  if (role === 'store_manager') return 'Quản lý cửa hàng';
  if (role === 'shop_manager') return 'Quản lý quán';
  return 'Nhân viên';
}

export function sessionLabel(session: WorkSession): string {
  if (session === 'morning') return 'Sáng';
  if (session === 'afternoon') return 'Chiều';
  if (session === 'evening') return 'Tối';
  return 'Cả ngày';
}

export function sessionShortLabel(session: WorkSession): string {
  if (session === 'morning') return 'S';
  if (session === 'afternoon') return 'C';
  if (session === 'evening') return 'T';
  return 'CN';
}

export function sortSessions(sessions: WorkSession[]): WorkSession[] {
  return Array.from(new Set(sessions)).sort(
    (a, b) => SESSION_ORDER.indexOf(a) - SESSION_ORDER.indexOf(b)
  );
}

/**
 * Toggles a day-off work session chip while guaranteeing a non-empty selection
 * (prevents clicking an active "Cả ngày" chip from yielding []).
 */
export function toggleDayOffSession(current: WorkSession[], clicked: WorkSession): WorkSession[] {
  if (clicked === 'full_day') {
    return ['full_day'];
  }
  const withoutFull = current.filter((s) => s !== 'full_day');
  if (withoutFull.includes(clicked)) {
    const next = sortSessions(withoutFull.filter((s) => s !== clicked));
    return next.length > 0 ? next : ['full_day'];
  }
  return sortSessions([...withoutFull, clicked]);
}

export interface DayOffUpsertPlan {
  operations: Array<{
    mode: 'create' | 'update';
    id: string;
    workDate: string;
    session: WorkSession;
    reason: string;
  }>;
  deleteIds: string[];
  mergedDates: string[];
}

/**
 * Plans immediate day-off registration with smart same-day session merging:
 * - Saving `full_day` on (userId, workDate) deletes any partial-shift day-offs on that date.
 * - Saving partial shift(s) on (userId, workDate) deletes an existing `full_day` entry on that date.
 * - Saving an already-registered `(userId, workDate, session)` updates it in place instead of duplicating.
 */
export function planDayOffUpsert(params: {
  existingDayOffs: StaffDayOff[];
  userId: string;
  dates: string[];
  sessions: WorkSession[];
  reason: string;
  generateId: () => string;
}): DayOffUpsertPlan {
  const { existingDayOffs, userId, dates, sessions, reason, generateId } = params;
  const normalizedSessions: WorkSession[] = sessions.includes('full_day')
    ? ['full_day']
    : sortSessions(sessions);

  const byUserDate = new Map<string, StaffDayOff[]>();
  for (const off of existingDayOffs) {
    if (off.userId !== userId) continue;
    const arr = byUserDate.get(off.workDate) || [];
    arr.push(off);
    byUserDate.set(off.workDate, arr);
  }

  const operations: DayOffUpsertPlan['operations'] = [];
  const deleteIdSet = new Set<string>();
  const mergedDateSet = new Set<string>();

  for (const workDate of dates) {
    const existingForDay = byUserDate.get(workDate) || [];

    if (normalizedSessions.includes('full_day')) {
      for (const ex of existingForDay) {
        if (ex.session !== 'full_day') {
          deleteIdSet.add(ex.id);
          mergedDateSet.add(workDate);
        }
      }
    } else {
      for (const ex of existingForDay) {
        if (ex.session === 'full_day') {
          deleteIdSet.add(ex.id);
          mergedDateSet.add(workDate);
        }
      }
    }

    for (const session of normalizedSessions) {
      const matches = existingForDay.filter((ex) => ex.session === session && !deleteIdSet.has(ex.id));
      if (matches.length > 0) {
        const primary = matches[0];
        operations.push({
          mode: 'update',
          id: primary.id,
          workDate,
          session,
          reason,
        });
        for (const extra of matches.slice(1)) {
          deleteIdSet.add(extra.id);
          mergedDateSet.add(workDate);
        }
      } else {
        operations.push({
          mode: 'create',
          id: generateId(),
          workDate,
          session,
          reason,
        });
      }
    }
  }

  return {
    operations,
    deleteIds: Array.from(deleteIdSet),
    mergedDates: Array.from(mergedDateSet).sort(),
  };
}

export interface DayOffSingleUpdatePlan {
  targetId: string;
  workDate: string;
  session: WorkSession;
  reason: string;
  deleteIds: string[];
}

/**
 * Plans inline edit of an existing day-off entry while merging any same-day
 * contradicting or duplicate rows for the same staff member.
 */
export function planDayOffSingleUpdate(params: {
  existingDayOffs: StaffDayOff[];
  targetId: string;
  nextWorkDate: string;
  nextSession: WorkSession;
  nextReason: string;
}): DayOffSingleUpdatePlan {
  const { existingDayOffs, targetId, nextWorkDate, nextSession, nextReason } = params;
  const target = existingDayOffs.find((d) => d.id === targetId);
  if (!target) {
    throw new Error('Không tìm thấy lịch off cần chỉnh sửa.');
  }

  const deleteIds: string[] = [];
  for (const other of existingDayOffs) {
    if (other.id === targetId || other.userId !== target.userId || other.workDate !== nextWorkDate) {
      continue;
    }
    const contradicts =
      other.session === nextSession ||
      nextSession === 'full_day' ||
      other.session === 'full_day';
    if (contradicts) {
      deleteIds.push(other.id);
    }
  }

  return {
    targetId,
    workDate: nextWorkDate,
    session: nextSession,
    reason: nextReason,
    deleteIds,
  };
}

export function getUpcomingActiveAssignmentsForUser(params: {
  userId: string;
  openings: OpeningEvent[];
  assignments: Assignment[];
  fromDateYMD: string;
}): UpcomingUserAssignment[] {
  const { userId, openings, assignments, fromDateYMD } = params;
  const activeOpeningMap = new Map(
    openings.filter((o) => o.status === 'active').map((o) => [o.id, o])
  );

  const items: UpcomingUserAssignment[] = [];
  for (const a of assignments) {
    if (a.userId !== userId || a.workDate < fromDateYMD) continue;
    const op = activeOpeningMap.get(a.openingId);
    if (!op) continue;
    items.push({
      assignmentId: a.id,
      openingId: op.id,
      customerName: op.customerName,
      locationName: op.locationName,
      workDate: a.workDate,
      session: a.session,
      confirmationStatus: a.confirmationStatus,
    });
  }

  items.sort(
    (a, b) =>
      a.workDate.localeCompare(b.workDate) ||
      a.customerName.localeCompare(b.customerName) ||
      SESSION_ORDER.indexOf(a.session) - SESSION_ORDER.indexOf(b.session)
  );
  return items;
}

/**
 * Synchronizes the per-staff per-date session map when the selected staff list or
 * date sequence changes without discarding previously configured day sessions
 * (including empty arrays representing "Nghỉ" / day off or dates outside a temporary range).
 */
export function syncPerDaySessionsMap(
  prevMap: Record<string, Record<string, WorkSession[]>>,
  selectedStaffIds: string[],
  dateSequence: string[],
  defaultSessions: WorkSession[]
): Record<string, Record<string, WorkSession[]>> {
  const next: Record<string, Record<string, WorkSession[]>> = { ...prevMap };
  for (const uid of selectedStaffIds) {
    const existing = prevMap[uid] || {};
    const updatedUserDays: Record<string, WorkSession[]> = { ...existing };
    for (const d of dateSequence) {
      if (updatedUserDays[d] === undefined) {
        updatedUserDays[d] = sortSessions(defaultSessions);
      }
    }
    next[uid] = updatedUserDays;
  }
  return next;
}

export function formatSessionsList(sessions: WorkSession[]): string {
  const sorted = sortSessions(sessions);
  if (sorted.length === 0) return 'Chưa chọn';
  if (sorted.includes('full_day')) return 'Cả ngày';
  return sorted.map(sessionLabel).join(' + ');
}

export function confirmationLabel(status: ConfirmationStatus): string {
  if (status === 'confirmed') return 'Đã xác nhận';
  if (status === 'busy') return 'Báo bận';
  return 'Chờ xác nhận';
}

/**
 * Session-Aware Overlap Matrix:
 * - `full_day` conflicts with `morning`, `afternoon`, `evening`, or `full_day`.
 * - Distinct individual sessions (`morning`, `afternoon`, `evening`) do NOT conflict with each other.
 * - Identical individual sessions conflict with each other.
 */
export function sessionsOverlap(a: WorkSession, b: WorkSession): boolean {
  if (a === 'full_day' || b === 'full_day') return true;
  return a === b;
}

export function computeConflicts(
  assignments: Assignment[],
  openings: OpeningEvent[],
  users: UserProfile[]
): {
  conflicts: ScheduleConflict[];
  conflictedAssignmentIds: Set<string>;
} {
  const openingMap = new Map(openings.map((o) => [o.id, o]));
  const userMap = new Map(users.map((u) => [u.id, u]));

  const byUserDate = new Map<string, Assignment[]>();
  for (const asg of assignments) {
    const op = openingMap.get(asg.openingId);
    if (!op || op.status !== 'active') continue;
    const user = userMap.get(asg.userId);
    if (user && isOpeningOverlapExemptRole(user.role)) continue;
    const key = `${asg.userId}|${asg.workDate}`;
    const arr = byUserDate.get(key) || [];
    arr.push(asg);
    byUserDate.set(key, arr);
  }

  const conflicts: ScheduleConflict[] = [];
  const conflictedAssignmentIds = new Set<string>();

  for (const [, list] of byUserDate.entries()) {
    if (list.length < 2) continue;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (a.openingId === b.openingId) continue;
        if (sessionsOverlap(a.session, b.session)) {
          const opA = openingMap.get(a.openingId);
          const opB = openingMap.get(b.openingId);
          const user = userMap.get(a.userId);
          conflictedAssignmentIds.add(a.id);
          conflictedAssignmentIds.add(b.id);
          conflicts.push({
            userId: a.userId,
            userName: user?.internalName || a.userId,
            workDate: a.workDate,
            assignmentAId: a.id,
            openingAId: a.openingId,
            openingAName: opA ? `${opA.customerName} (${opA.locationName})` : a.openingId,
            sessionA: a.session,
            assignmentBId: b.id,
            openingBId: b.openingId,
            openingBName: opB ? `${opB.customerName} (${opB.locationName})` : b.openingId,
            sessionB: b.session,
          });
        }
      }
    }
  }

  conflicts.sort((a, b) => a.workDate.localeCompare(b.workDate) || a.userName.localeCompare(b.userName));
  return { conflicts, conflictedAssignmentIds };
}

export interface ExistingScheduleSlot {
  openingId: string;
  openingName: string;
  workDate: string;
  session: WorkSession;
}

export interface StaffSameSessionConflict {
  workDate: string;
  chosenSession: WorkSession;
  existingSession: WorkSession;
  openingId: string;
  openingName: string;
}

export interface StaffScheduleEvaluation {
  /** Only populated when isSelected === true and a chosen session overlaps another active opening on the same date */
  sameSessionConflicts: StaffSameSessionConflict[];
  /** Active schedules on dates in range that are not flagged as same-session conflicts */
  otherSchedules: ExistingScheduleSlot[];
}

export function evaluateStaffSchedulingStatus(params: {
  isSelected: boolean;
  dateSequence: string[];
  chosenSessionsByDate?: Record<string, WorkSession[]>;
  defaultSessions: WorkSession[];
  existingByDate: Map<string, ExistingScheduleSlot[]>;
  skipSameSessionConflicts?: boolean;
}): StaffScheduleEvaluation {
  const {
    isSelected,
    dateSequence,
    chosenSessionsByDate,
    defaultSessions,
    existingByDate,
    skipSameSessionConflicts = false,
  } = params;
  const sameSessionConflicts: StaffSameSessionConflict[] = [];
  const otherSchedules: ExistingScheduleSlot[] = [];
  const conflictSeen = new Set<string>();
  const overlappedSlotKeys = new Set<string>();

  for (const d of dateSequence) {
    const existingList = existingByDate.get(d) || [];
    if (existingList.length === 0) continue;

    if (isSelected && !skipSameSessionConflicts) {
      const chosenSessions =
        chosenSessionsByDate && chosenSessionsByDate[d] !== undefined
          ? chosenSessionsByDate[d]
          : defaultSessions;

      for (const chosen of chosenSessions) {
        for (const item of existingList) {
          if (sessionsOverlap(chosen, item.session)) {
            const conflictKey = `${d}|${chosen}|${item.openingId}|${item.session}`;
            if (!conflictSeen.has(conflictKey)) {
              conflictSeen.add(conflictKey);
              sameSessionConflicts.push({
                workDate: d,
                chosenSession: chosen,
                existingSession: item.session,
                openingId: item.openingId,
                openingName: item.openingName,
              });
            }
            overlappedSlotKeys.add(`${d}|${item.openingId}|${item.session}`);
          }
        }
      }
    }

    for (const item of existingList) {
      const slotKey = `${d}|${item.openingId}|${item.session}`;
      if (!overlappedSlotKeys.has(slotKey)) {
        otherSchedules.push(item);
      }
    }
  }

  return { sameSessionConflicts, otherSchedules };
}

export interface SubmissionOverlapConflict {
  userId: string;
  userName: string;
  workDate: string;
  chosenSession: WorkSession;
  existingSession: WorkSession;
  openingId: string;
  openingName: string;
}

export function collectSubmissionConflicts(params: {
  staffSchedule: Array<{ userId: string; workDate: string; session: WorkSession }>;
  allOpenings: OpeningEvent[];
  allAssignments: Assignment[];
  users: UserProfile[];
  excludeOpeningId?: string;
}): SubmissionOverlapConflict[] {
  const { staffSchedule, allOpenings, allAssignments, users, excludeOpeningId } = params;
  const activeOpeningMap = new Map(
    allOpenings
      .filter((o) => o.status === 'active' && o.id !== excludeOpeningId)
      .map((o) => [o.id, o])
  );
  const userMap = new Map(users.map((u) => [u.id, u]));

  const byUserDate = new Map<string, Array<{ openingId: string; openingName: string; session: WorkSession }>>();
  for (const asg of allAssignments) {
    const op = activeOpeningMap.get(asg.openingId);
    if (!op) continue;
    const key = `${asg.userId}|${asg.workDate}`;
    const arr = byUserDate.get(key) || [];
    arr.push({
      openingId: op.id,
      openingName: `${op.customerName} (${op.locationName})`,
      session: asg.session,
    });
    byUserDate.set(key, arr);
  }

  const conflicts: SubmissionOverlapConflict[] = [];
  const seen = new Set<string>();

  for (const entry of staffSchedule) {
    const user = userMap.get(entry.userId);
    if (user && isOpeningOverlapExemptRole(user.role)) continue;
    const existing = byUserDate.get(`${entry.userId}|${entry.workDate}`) || [];
    for (const item of existing) {
      if (sessionsOverlap(entry.session, item.session)) {
        const dedupeKey = `${entry.userId}|${entry.workDate}|${entry.session}|${item.openingId}|${item.session}`;
        if (!seen.has(dedupeKey)) {
          seen.add(dedupeKey);
          conflicts.push({
            userId: entry.userId,
            userName: userMap.get(entry.userId)?.internalName || entry.userId,
            workDate: entry.workDate,
            chosenSession: entry.session,
            existingSession: item.session,
            openingId: item.openingId,
            openingName: item.openingName,
          });
        }
      }
    }
  }

  conflicts.sort(
    (a, b) =>
      a.workDate.localeCompare(b.workDate) ||
      a.userName.localeCompare(b.userName) ||
      a.openingName.localeCompare(b.openingName)
  );
  return conflicts;
}

export interface DayOffOverlapConflict {
  userId: string;
  userName: string;
  workDate: string;
  chosenSession: WorkSession;
  offSession: WorkSession;
  reason: string;
}

export function collectDayOffConflicts(params: {
  staffSchedule: Array<{ userId: string; workDate: string; session: WorkSession }>;
  dayOffs: StaffDayOff[];
  users: UserProfile[];
}): DayOffOverlapConflict[] {
  const { staffSchedule, dayOffs, users } = params;
  if (staffSchedule.length === 0 || dayOffs.length === 0) return [];

  const userMap = new Map(users.map((u) => [u.id, u]));
  const dayOffByUserDate = new Map<string, StaffDayOff[]>();
  for (const off of dayOffs) {
    const key = `${off.userId}|${off.workDate}`;
    const arr = dayOffByUserDate.get(key) || [];
    arr.push(off);
    dayOffByUserDate.set(key, arr);
  }

  const conflicts: DayOffOverlapConflict[] = [];
  const seen = new Set<string>();

  for (const entry of staffSchedule) {
    const offs = dayOffByUserDate.get(`${entry.userId}|${entry.workDate}`) || [];
    for (const off of offs) {
      if (sessionsOverlap(entry.session, off.session)) {
        const dedupeKey = `${entry.userId}|${entry.workDate}|${entry.session}|${off.session}`;
        if (!seen.has(dedupeKey)) {
          seen.add(dedupeKey);
          conflicts.push({
            userId: entry.userId,
            userName: userMap.get(entry.userId)?.internalName || entry.userId,
            workDate: entry.workDate,
            chosenSession: entry.session,
            offSession: off.session,
            reason: off.reason || '',
          });
        }
      }
    }
  }

  conflicts.sort(
    (a, b) =>
      a.workDate.localeCompare(b.workDate) ||
      a.userName.localeCompare(b.userName) ||
      a.chosenSession.localeCompare(b.chosenSession)
  );
  return conflicts;
}

export function scopeSnapshotForRole(params: {
  snapshot: AppStateSnapshot;
  canManageSchedule: boolean;
  currentUserId: string | null;
}): AppStateSnapshot {
  const { snapshot, canManageSchedule, currentUserId } = params;
  if (canManageSchedule || !currentUserId) {
    return snapshot;
  }

  const myOpeningIds = new Set(
    snapshot.assignments
      .filter((a) => a.userId === currentUserId)
      .map((a) => a.openingId)
  );

  const scopedOpenings = snapshot.openings.filter((o) => myOpeningIds.has(o.id));
  const scopedAssignments = snapshot.assignments.filter((a) => myOpeningIds.has(a.openingId));

  const visibleUserIds = new Set<string>([currentUserId]);
  for (const a of scopedAssignments) {
    visibleUserIds.add(a.userId);
  }
  const scopedUsers = snapshot.users.filter((u) => visibleUserIds.has(u.id));
  const scopedDayOffs = snapshot.dayOffs.filter((d) => d.userId === currentUserId);

  return {
    users: scopedUsers,
    openings: scopedOpenings,
    assignments: scopedAssignments,
    notifications: snapshot.notifications,
    dayOffs: scopedDayOffs,
  };
}

export function filterScheduleForDisplayAndExport(params: {
  openings: OpeningEvent[];
  assignments: Assignment[];
  users: UserProfile[];
  conflicts: ScheduleConflict[];
  onlyMySchedule: boolean;
  showCancelled: boolean;
  searchQuery: string;
  currentUserId: string;
  selectedSessions?: WorkSession[];
  selectedStatuses?: ConfirmationStatus[];
}): {
  filteredOpenings: OpeningEvent[];
  exportAssignments: Assignment[];
  exportUsers: UserProfile[];
  scopedConflicts: ScheduleConflict[];
} {
  const {
    openings,
    assignments,
    users,
    conflicts,
    onlyMySchedule,
    showCancelled,
    searchQuery,
    currentUserId,
    selectedSessions = [],
    selectedStatuses = [],
  } = params;

  const activeSessionSet = selectedSessions.length > 0 ? new Set(selectedSessions) : null;
  const hasPartDaySessionFilter = Boolean(
    activeSessionSet &&
      (activeSessionSet.has('morning') ||
        activeSessionSet.has('afternoon') ||
        activeSessionSet.has('evening'))
  );
  const sessionMatches = (session: WorkSession) =>
    !activeSessionSet ||
    activeSessionSet.has(session) ||
    (session === 'full_day' && hasPartDaySessionFilter);

  const activeStatusSet = selectedStatuses.length > 0 ? new Set(selectedStatuses) : null;
  const statusMatches = (status: ConfirmationStatus) =>
    !activeStatusSet || activeStatusSet.has(status);

  const hasAssignmentAttrFilter = Boolean(activeSessionSet || activeStatusSet);

  const attrFilteredAssignments = hasAssignmentAttrFilter
    ? assignments.filter(
        (a) => sessionMatches(a.session) && statusMatches(a.confirmationStatus)
      )
    : assignments;

  const attrOpeningIds = hasAssignmentAttrFilter
    ? new Set(attrFilteredAssignments.map((a) => a.openingId))
    : null;

  const q = searchQuery.trim().toLowerCase();
  const myOpeningIds = onlyMySchedule
    ? new Set(
        attrFilteredAssignments
          .filter((a) => a.userId === currentUserId)
          .map((a) => a.openingId)
      )
    : null;

  const matchedUserIds = q
    ? new Set(
        users
          .filter(
            (u) =>
              u.internalName.toLowerCase().includes(q) ||
              u.username.toLowerCase().includes(q) ||
              u.department.toLowerCase().includes(q)
          )
          .map((u) => u.id)
      )
    : null;

  const directMatchOpeningIds = q
    ? new Set(
        openings
          .filter(
            (op) =>
              op.customerName.toLowerCase().includes(q) ||
              op.locationName.toLowerCase().includes(q) ||
              op.address.toLowerCase().includes(q) ||
              (op.picName || '').toLowerCase().includes(q)
          )
          .map((op) => op.id)
      )
    : null;

  const openingHasMatchedUser = new Set<string>();
  if (matchedUserIds && matchedUserIds.size > 0) {
    for (const a of attrFilteredAssignments) {
      if (matchedUserIds.has(a.userId)) {
        openingHasMatchedUser.add(a.openingId);
      }
    }
  }

  const filteredOpenings = openings.filter((op) => {
    if (!showCancelled && op.status === 'cancelled') return false;
    if (attrOpeningIds && !attrOpeningIds.has(op.id)) return false;
    if (myOpeningIds && !myOpeningIds.has(op.id)) return false;
    if (!q) return true;
    return Boolean(directMatchOpeningIds?.has(op.id) || openingHasMatchedUser.has(op.id));
  });

  const filteredOpeningIdSet = new Set(filteredOpenings.map((o) => o.id));

  if (onlyMySchedule) {
    const exportAssignments = attrFilteredAssignments.filter(
      (a) => a.userId === currentUserId && filteredOpeningIdSet.has(a.openingId)
    );
    const exportAssignmentIdSet = new Set(exportAssignments.map((a) => a.id));
    const exportUsers = users.filter((u) => u.id === currentUserId);
    const scopedConflicts = conflicts.filter(
      (c) =>
        c.userId === currentUserId &&
        (filteredOpeningIdSet.has(c.openingAId) || filteredOpeningIdSet.has(c.openingBId)) &&
        (!hasAssignmentAttrFilter ||
          (exportAssignmentIdSet.has(c.assignmentAId) && exportAssignmentIdSet.has(c.assignmentBId)))
    );

    return {
      filteredOpenings,
      exportAssignments,
      exportUsers,
      scopedConflicts,
    };
  }

  if (!q) {
    const exportAssignments = attrFilteredAssignments.filter((a) =>
      filteredOpeningIdSet.has(a.openingId)
    );
    const exportAssignmentIdSet = new Set(exportAssignments.map((a) => a.id));
    const exportUserIdSet = hasAssignmentAttrFilter
      ? new Set(exportAssignments.map((a) => a.userId))
      : null;
    const exportUsers = exportUserIdSet
      ? users.filter((u) => exportUserIdSet.has(u.id))
      : users;
    const scopedConflicts = conflicts.filter(
      (c) =>
        filteredOpeningIdSet.has(c.openingAId) &&
        filteredOpeningIdSet.has(c.openingBId) &&
        (!hasAssignmentAttrFilter ||
          (exportAssignmentIdSet.has(c.assignmentAId) && exportAssignmentIdSet.has(c.assignmentBId)))
    );
    return {
      filteredOpenings,
      exportAssignments,
      exportUsers,
      scopedConflicts,
    };
  }

  const assignedOnDirectMatchOpening = new Set<string>();
  for (const a of attrFilteredAssignments) {
    if (filteredOpeningIdSet.has(a.openingId) && directMatchOpeningIds?.has(a.openingId)) {
      assignedOnDirectMatchOpening.add(a.userId);
    }
  }

  const attrAssignedUserIds = hasAssignmentAttrFilter
    ? new Set(
        attrFilteredAssignments
          .filter((a) => filteredOpeningIdSet.has(a.openingId))
          .map((a) => a.userId)
      )
    : null;

  const exportUsers = users.filter(
    (u) =>
      Boolean(matchedUserIds?.has(u.id) || assignedOnDirectMatchOpening.has(u.id)) &&
      (!attrAssignedUserIds || attrAssignedUserIds.has(u.id))
  );
  const exportUserIdSet = new Set(exportUsers.map((u) => u.id));
  const exportAssignments = attrFilteredAssignments.filter(
    (a) => filteredOpeningIdSet.has(a.openingId) && exportUserIdSet.has(a.userId)
  );
  const exportAssignmentIdSet = new Set(exportAssignments.map((a) => a.id));
  const scopedConflicts = conflicts.filter(
    (c) =>
      exportUserIdSet.has(c.userId) &&
      (filteredOpeningIdSet.has(c.openingAId) || filteredOpeningIdSet.has(c.openingBId)) &&
      (!hasAssignmentAttrFilter ||
        (exportAssignmentIdSet.has(c.assignmentAId) && exportAssignmentIdSet.has(c.assignmentBId)))
  );

  return {
    filteredOpenings,
    exportAssignments,
    exportUsers,
    scopedConflicts,
  };
}

export interface GanttBarSegment {
  key: string;
  opening: OpeningEvent;
  userId: string;
  startIndex: number;
  spanCols: number;
  laneIndex: number;
  totalDaysAtLocation: number;
  segmentDays: number;
  sessionsSummary: string;
  aggregateStatus: ConfirmationStatus;
  hasConflict: boolean;
  assignments: Assignment[];
}

export function buildGanttLanesForUser(
  userId: string,
  visibleDates: string[],
  assignments: Assignment[],
  openings: OpeningEvent[],
  conflictedAssignmentIds: Set<string>,
  showCancelled: boolean,
  precomputed?: {
    dateIndexMap?: Map<string, number>;
    openingMap?: Map<string, OpeningEvent>;
    userAssignments?: Assignment[];
  }
): { bars: GanttBarSegment[]; laneCount: number } {
  const dateIndexMap = precomputed?.dateIndexMap || new Map(visibleDates.map((d, idx) => [d, idx]));
  const openingMap = precomputed?.openingMap || new Map(openings.map((o) => [o.id, o]));
  const sourceAssignments = precomputed?.userAssignments || assignments;

  const userAssignments = sourceAssignments.filter((a) => {
    if (a.userId !== userId) return false;
    const op = openingMap.get(a.openingId);
    if (!op) return false;
    if (!showCancelled && op.status === 'cancelled') return false;
    return true;
  });

  // Group all assignments of this user by openingId
  const byOpening = new Map<string, Assignment[]>();
  for (const a of userAssignments) {
    const arr = byOpening.get(a.openingId) || [];
    arr.push(a);
    byOpening.set(a.openingId, arr);
  }

  const rawSegments: Omit<GanttBarSegment, 'laneIndex'>[] = [];

  for (const [openingId, allOpeningAsgs] of byOpening.entries()) {
    const opening = openingMap.get(openingId);
    if (!opening) continue;

    const totalDaysAtLocation = new Set(allOpeningAsgs.map((x) => x.workDate)).size;

    // Group visible assignments by workDate so multiple sessions on the same day at the same venue form one day-slot
    const visibleByDate = new Map<string, Assignment[]>();
    for (const asg of allOpeningAsgs) {
      if (!dateIndexMap.has(asg.workDate)) continue;
      const arr = visibleByDate.get(asg.workDate) || [];
      arr.push(asg);
      visibleByDate.set(asg.workDate, arr);
    }

    const sortedDates = Array.from(visibleByDate.keys()).sort(
      (a, b) => (dateIndexMap.get(a) ?? 0) - (dateIndexMap.get(b) ?? 0)
    );

    if (sortedDates.length === 0) continue;

    // Split into contiguous column runs of dates
    let currentRunDates: string[] = [sortedDates[0]];
    const runsOfDates: string[][] = [];

    for (let i = 1; i < sortedDates.length; i++) {
      const prevIdx = dateIndexMap.get(currentRunDates[currentRunDates.length - 1])!;
      const curIdx = dateIndexMap.get(sortedDates[i])!;
      if (curIdx === prevIdx + 1) {
        currentRunDates.push(sortedDates[i]);
      } else {
        runsOfDates.push(currentRunDates);
        currentRunDates = [sortedDates[i]];
      }
    }
    runsOfDates.push(currentRunDates);

    for (const runDates of runsOfDates) {
      const startIndex = dateIndexMap.get(runDates[0])!;
      const spanCols = runDates.length;
      const runAssignments = runDates.flatMap((d) => visibleByDate.get(d) || []);

      const daySessionSignatures = new Set(
        runDates.map((d) => formatSessionsList((visibleByDate.get(d) || []).map((x) => x.session)))
      );
      const sessionsSummary =
        daySessionSignatures.size === 1
          ? Array.from(daySessionSignatures)[0]
          : 'Linh hoạt buổi';

      const hasBusy = runAssignments.some((r) => r.confirmationStatus === 'busy');
      const allConfirmed = runAssignments.every((r) => r.confirmationStatus === 'confirmed');
      const aggregateStatus: ConfirmationStatus = hasBusy
        ? 'busy'
        : allConfirmed
        ? 'confirmed'
        : 'pending';

      const hasConflict = runAssignments.some((r) => conflictedAssignmentIds.has(r.id));

      rawSegments.push({
        key: `${userId}_${openingId}_${startIndex}`,
        opening,
        userId,
        startIndex,
        spanCols,
        totalDaysAtLocation,
        segmentDays: runDates.length,
        sessionsSummary,
        aggregateStatus,
        hasConflict,
        assignments: runAssignments,
      });
    }
  }

  // Sort segments by startIndex then longer spans first, assign stacked lanes when dates overlap
  rawSegments.sort((a, b) => a.startIndex - b.startIndex || b.spanCols - a.spanCols);
  const laneEndCol: number[] = [];
  const bars: GanttBarSegment[] = [];

  for (const seg of rawSegments) {
    const endCol = seg.startIndex + seg.spanCols - 1;
    let placedLane = -1;
    for (let l = 0; l < laneEndCol.length; l++) {
      if (laneEndCol[l] < seg.startIndex) {
        placedLane = l;
        laneEndCol[l] = endCol;
        break;
      }
    }
    if (placedLane === -1) {
      placedLane = laneEndCol.length;
      laneEndCol.push(endCol);
    }
    bars.push({ ...seg, laneIndex: placedLane });
  }

  return { bars, laneCount: Math.max(1, laneEndCol.length) };
}

export interface GanttPersonnelRowData {
  user: UserProfile;
  bars: GanttBarSegment[];
  laneCount: number;
  windowDaysCount: number;
  focusWindowDaysCount: number;
  upcomingDaysCount: number;
  systemDaysCount: number;
}

export interface GanttPersonnelPartition {
  scheduledRows: GanttPersonnelRowData[];
  collapsedRows: GanttPersonnelRowData[];
  endedScheduleCount: number;
  unscheduledOnlyCount: number;
  isStrictlyPastWindow: boolean;
}

/**
 * Partitions active personnel rows into:
 * - `scheduledRows`: staff who still have >= 1 active assignment on or after `todayYMD`
 *   (or worked inside `focusDates` when explicitly browsing a strictly past week/month).
 * - `collapsedRows`: staff who have no schedule from `todayYMD` onwards (both ended-schedule
 *   staff and never-scheduled staff) so they move into the collapsible bottom section.
 */
export function partitionGanttPersonnelRows(params: {
  personnelRows: UserProfile[];
  visibleDates: string[];
  focusDates?: string[];
  todayYMD: string;
  exportAssignmentsByUser: Map<string, Assignment[]>;
  filteredOpenings: OpeningEvent[];
  filteredOpeningMap: Map<string, OpeningEvent>;
  filteredOpeningIdSet: Set<string>;
  conflictedAssignmentIds: Set<string>;
  showCancelled: boolean;
  currentUserId: string;
  visibleDateIndexMap?: Map<string, number>;
  visibleDateSet?: Set<string>;
}): GanttPersonnelPartition {
  const {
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
    currentUserId,
  } = params;

  const dateIndexMap =
    params.visibleDateIndexMap || new Map(visibleDates.map((d, idx) => [d, idx]));
  const dateSet = params.visibleDateSet || new Set(visibleDates);
  const focusList = focusDates && focusDates.length > 0 ? focusDates : visibleDates;
  const focusDateSet = new Set(focusList);
  const isStrictlyPastWindow =
    focusList.length > 0 && focusList[focusList.length - 1] < todayYMD;

  const scheduledRows: GanttPersonnelRowData[] = [];
  const collapsedRows: GanttPersonnelRowData[] = [];

  for (const user of personnelRows) {
    const userAsgs = exportAssignmentsByUser.get(user.id) || [];
    const { bars, laneCount } = buildGanttLanesForUser(
      user.id,
      visibleDates,
      userAsgs,
      filteredOpenings,
      conflictedAssignmentIds,
      showCancelled,
      {
        dateIndexMap,
        openingMap: filteredOpeningMap,
        userAssignments: userAsgs,
      }
    );

    const winDays = new Set<string>();
    const focusWinDays = new Set<string>();
    const upcomingDays = new Set<string>();
    const systemDays = new Set<string>();

    for (const a of userAsgs) {
      if (!filteredOpeningIdSet.has(a.openingId)) continue;
      systemDays.add(a.workDate);
      if (dateSet.has(a.workDate)) {
        winDays.add(a.workDate);
      }
      if (focusDateSet.has(a.workDate)) {
        focusWinDays.add(a.workDate);
      }
      if (a.workDate >= todayYMD) {
        upcomingDays.add(a.workDate);
      }
    }

    const row: GanttPersonnelRowData = {
      user,
      bars,
      laneCount,
      windowDaysCount: winDays.size,
      focusWindowDaysCount: focusWinDays.size,
      upcomingDaysCount: upcomingDays.size,
      systemDaysCount: systemDays.size,
    };

    const showInMainTable =
      row.upcomingDaysCount > 0 || (isStrictlyPastWindow && row.focusWindowDaysCount > 0);

    if (showInMainTable) {
      scheduledRows.push(row);
    } else {
      collapsedRows.push(row);
    }
  }

  scheduledRows.sort((a, b) => {
    const aHasWin = a.windowDaysCount > 0 ? 1 : 0;
    const bHasWin = b.windowDaysCount > 0 ? 1 : 0;
    if (aHasWin !== bHasWin) return bHasWin - aHasWin;
    if (a.user.id === currentUserId) return -1;
    if (b.user.id === currentUserId) return 1;
    if (a.windowDaysCount !== b.windowDaysCount) return b.windowDaysCount - a.windowDaysCount;
    if (a.upcomingDaysCount !== b.upcomingDaysCount) return b.upcomingDaysCount - a.upcomingDaysCount;
    return compareUsersByRoleAndVietnameseName(a.user, b.user);
  });

  collapsedRows.sort((a, b) => {
    if (a.user.id === currentUserId) return -1;
    if (b.user.id === currentUserId) return 1;
    const aEnded = a.systemDaysCount > 0 ? 1 : 0;
    const bEnded = b.systemDaysCount > 0 ? 1 : 0;
    if (aEnded !== bEnded) return bEnded - aEnded;
    return compareUsersByRoleAndVietnameseName(a.user, b.user);
  });

  const endedScheduleCount = collapsedRows.filter((r) => r.systemDaysCount > 0).length;
  const unscheduledOnlyCount = collapsedRows.length - endedScheduleCount;

  return {
    scheduledRows,
    collapsedRows,
    endedScheduleCount,
    unscheduledOnlyCount,
    isStrictlyPastWindow,
  };
}

export interface OpeningLocationMissingInfo {
  missingAddress: boolean;
  missingCoords: boolean;
  isMissingLocation: boolean;
  summaryLabel: string;
}

export function hasValidOpeningCoords(
  opening: Pick<OpeningEvent, 'lat' | 'lng'>
): boolean {
  return (
    opening.lat !== null &&
    opening.lng !== null &&
    Number.isFinite(opening.lat) &&
    Number.isFinite(opening.lng)
  );
}

export function getOpeningLocationMissingInfo(
  opening: Pick<OpeningEvent, 'address' | 'lat' | 'lng'>
): OpeningLocationMissingInfo {
  const missingAddress = !String(opening.address || '').trim();
  const missingCoords = !hasValidOpeningCoords(opening);
  const isMissingLocation = missingAddress || missingCoords;
  let summaryLabel = '';
  if (missingAddress && missingCoords) {
    summaryLabel = 'Chưa có địa chỉ & tọa độ';
  } else if (missingAddress) {
    summaryLabel = 'Chưa có địa chỉ';
  } else if (missingCoords) {
    summaryLabel = 'Chưa có tọa độ bản đồ';
  }
  return {
    missingAddress,
    missingCoords,
    isMissingLocation,
    summaryLabel,
  };
}

export function hasNavigableOpeningLocation(
  opening: Pick<OpeningEvent, 'address' | 'lat' | 'lng' | 'mapsUrl'>
): boolean {
  return (
    hasValidOpeningCoords(opening) ||
    Boolean(String(opening.address || '').trim()) ||
    Boolean(sanitizeSafeHttpUrl(opening.mapsUrl))
  );
}

export function getGoogleMapsOpenUrl(opening: Pick<OpeningEvent, 'lat' | 'lng' | 'address' | 'mapsUrl'>): string {
  if (hasValidOpeningCoords(opening)) {
    return `https://www.google.com/maps/search/?api=1&query=${opening.lat},${opening.lng}`;
  }
  const safeMapsUrl = sanitizeSafeHttpUrl(opening.mapsUrl);
  if (safeMapsUrl) return safeMapsUrl;
  const cleanAddress = String(opening.address || '').trim();
  if (!cleanAddress) return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cleanAddress)}`;
}

export function getGoogleMapsDirectionsUrl(opening: Pick<OpeningEvent, 'lat' | 'lng' | 'address'>): string {
  if (hasValidOpeningCoords(opening)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${opening.lat},${opening.lng}`;
  }
  const cleanAddress = String(opening.address || '').trim();
  if (!cleanAddress) return '';
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(cleanAddress)}`;
}

export interface OpeningSnapshotComparable {
  customerName: string;
  locationName: string;
  address: string;
  lat: number | null;
  lng: number | null;
  mapsUrl: string;
  notes: string;
  notesRevision?: number;
  startDate: string;
  endDate: string;
}

export interface ResolvedAssignmentPlan {
  id: string;
  userId: string;
  workDate: string;
  session: WorkSession;
  confirmationStatus: ConfirmationStatus;
  busyNote: string;
  noteConfirmedRevision: number;
}

export interface OpeningUpdateResolution {
  assignments: ResolvedAssignmentPlan[];
  withdrawnUserIds: string[];
  userUpdates: Array<{
    userId: string;
    dates: string[];
    kind: 'assigned' | 'time_changed' | 'notes_updated' | 'info_updated';
    requiresConfirmation: boolean;
    notesUpdated: boolean;
  }>;
  nonTimeContentChanged: boolean;
  notesChanged: boolean;
  nextNotesRevision: number;
}

export function formatOpeningNotesNotificationSnippet(notes: string, maxLen = 280): string {
  const compact = String(notes || '').replace(/\s+/g, ' ').trim();
  if (!compact) return '';
  if (compact.length <= maxLen) return compact;
  return `${compact.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

export function isUserPendingOpeningNoteConfirmation(
  opening: Pick<OpeningEvent, 'status' | 'notesRevision'>,
  userAssignments: Assignment[]
): boolean {
  if (opening.status !== 'active') return false;
  const rev = Number(opening.notesRevision || 0);
  if (rev <= 0) return false;
  const activeNonBusy = userAssignments.filter((a) => a.confirmationStatus !== 'busy');
  if (activeNonBusy.length === 0) return false;
  return activeNonBusy.some((a) => Number(a.noteConfirmedRevision || 0) < rev);
}

/**
 * Computes updated assignment confirmation states and notification intents when editing an opening:
 * - Preserves `confirmed` / `busy` / `pending` and `busyNote` whenever a staff member's
 *   specific (userId, workDate, session) slot is unchanged, even if customerName,
 *   locationName, address, coordinates, or notes changed.
 * - Detects normalized `notes` changes (add, edit, or delete), increments `notesRevision`,
 *   and requires assigned non-fully-busy staff to confirm the updated note without losing
 *   their existing shift attendance status.
 */
export function resolveOpeningUpdatePlan(
  existingOpening: OpeningSnapshotComparable,
  nextOpening: OpeningSnapshotComparable,
  oldAssignments: Assignment[],
  nextSchedule: Array<{ userId: string; workDate: string; session: WorkSession }>,
  generateAssignmentId: () => string
): OpeningUpdateResolution {
  const notesChanged = existingOpening.notes.trim() !== nextOpening.notes.trim();
  const prevNotesRevision = Number(existingOpening.notesRevision || 0);
  const nextNotesRevision = notesChanged ? prevNotesRevision + 1 : prevNotesRevision;

  const nonTimeContentChanged =
    existingOpening.customerName !== nextOpening.customerName ||
    existingOpening.locationName !== nextOpening.locationName ||
    existingOpening.address !== nextOpening.address ||
    (existingOpening.lat ?? null) !== (nextOpening.lat ?? null) ||
    (existingOpening.lng ?? null) !== (nextOpening.lng ?? null) ||
    existingOpening.mapsUrl !== nextOpening.mapsUrl ||
    notesChanged;

  const oldByKey = new Map<string, Assignment>();
  const oldUserIds = new Set<string>();
  const oldCountByUser = new Map<string, number>();

  for (const a of oldAssignments) {
    oldByKey.set(`${a.userId}|${a.workDate}|${a.session}`, a);
    oldUserIds.add(a.userId);
    oldCountByUser.set(a.userId, (oldCountByUser.get(a.userId) || 0) + 1);
  }

  const newUserDaysMap = new Map<string, string[]>();
  const newCountByUser = new Map<string, number>();
  const userHasNewOrMovedSlot = new Set<string>();
  const userHasNonBusySlot = new Set<string>();
  const resolvedAssignments: ResolvedAssignmentPlan[] = [];

  for (const entry of nextSchedule) {
    const prev = oldByKey.get(`${entry.userId}|${entry.workDate}|${entry.session}`);
    const confirmationStatus: ConfirmationStatus = prev ? prev.confirmationStatus : 'pending';
    const busyNote = prev ? prev.busyNote : '';
    const noteConfirmedRevision = prev ? Number(prev.noteConfirmedRevision || 0) : 0;

    if (!prev) {
      userHasNewOrMovedSlot.add(entry.userId);
    }
    if (confirmationStatus !== 'busy') {
      userHasNonBusySlot.add(entry.userId);
    }

    resolvedAssignments.push({
      id: prev ? prev.id : generateAssignmentId(),
      userId: entry.userId,
      workDate: entry.workDate,
      session: entry.session,
      confirmationStatus,
      busyNote,
      noteConfirmedRevision,
    });

    const list = newUserDaysMap.get(entry.userId) || [];
    list.push(entry.workDate);
    newUserDaysMap.set(entry.userId, list);
    newCountByUser.set(entry.userId, (newCountByUser.get(entry.userId) || 0) + 1);
  }

  const withdrawnUserIds: string[] = [];
  const userRemovedSlots = new Set<string>();
  for (const uid of oldUserIds) {
    if (!newUserDaysMap.has(uid)) {
      withdrawnUserIds.push(uid);
    } else if ((oldCountByUser.get(uid) || 0) !== (newCountByUser.get(uid) || 0)) {
      userRemovedSlots.add(uid);
    }
  }

  const userUpdates: OpeningUpdateResolution['userUpdates'] = [];
  for (const [uid, dates] of newUserDaysMap.entries()) {
    const notifyNotesForUser = notesChanged && userHasNonBusySlot.has(uid);
    if (!oldUserIds.has(uid)) {
      userUpdates.push({
        userId: uid,
        dates,
        kind: 'assigned',
        requiresConfirmation: true,
        notesUpdated: nextOpening.notes.trim().length > 0,
      });
    } else if (userHasNewOrMovedSlot.has(uid)) {
      userUpdates.push({
        userId: uid,
        dates,
        kind: 'time_changed',
        requiresConfirmation: true,
        notesUpdated: notifyNotesForUser,
      });
    } else if (userRemovedSlots.has(uid)) {
      // Some shifts were removed, remaining shifts keep their confirmed/busy state
      userUpdates.push({
        userId: uid,
        dates,
        kind: 'time_changed',
        requiresConfirmation: notifyNotesForUser,
        notesUpdated: notifyNotesForUser,
      });
    } else if (notifyNotesForUser) {
      userUpdates.push({
        userId: uid,
        dates,
        kind: 'notes_updated',
        requiresConfirmation: true,
        notesUpdated: true,
      });
    } else if (nonTimeContentChanged) {
      userUpdates.push({
        userId: uid,
        dates,
        kind: 'info_updated',
        requiresConfirmation: false,
        notesUpdated: false,
      });
    }
  }

  return {
    assignments: resolvedAssignments,
    withdrawnUserIds,
    userUpdates,
    nonTimeContentChanged,
    notesChanged,
    nextNotesRevision,
  };
}

/**
 * Builds deterministic 18:00 daily reminder payloads from active openings & assignments.
 * Automatically excludes any staff member who marked `busy` on a given workDate from
 * `perDateStaff[workDate]`, while still preserving non-busy dates and unassigned creators.
 */
export function buildReminderSchedulePayload(
  openings: OpeningEvent[],
  assignments: Assignment[]
): ReminderScheduleSyncItem[] {
  const assignmentsByOpening = new Map<string, Assignment[]>();
  for (const asg of assignments) {
    const list = assignmentsByOpening.get(asg.openingId) || [];
    list.push(asg);
    assignmentsByOpening.set(asg.openingId, list);
  }

  return openings
    .filter((op) => op.status === 'active')
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((op) => {
      const opAsgs = assignmentsByOpening.get(op.id) || [];
      const byDateByUser = new Map<string, Map<string, Assignment[]>>();
      const allDatesSet = new Set<string>();
      const allAssignedUserIds = new Set<string>();

      for (const a of opAsgs) {
        allDatesSet.add(a.workDate);
        allAssignedUserIds.add(a.userId);
        const byUser = byDateByUser.get(a.workDate) || new Map<string, Assignment[]>();
        const userList = byUser.get(a.userId) || [];
        userList.push(a);
        byUser.set(a.userId, userList);
        byDateByUser.set(a.workDate, byUser);
      }

      const perDateStaff: Record<string, string[]> = {};
      const sortedDates = Array.from(allDatesSet).sort();
      for (const workDate of sortedDates) {
        const byUser = byDateByUser.get(workDate)!;
        const activeUserIds: string[] = [];
        for (const [uid, list] of byUser.entries()) {
          if (!list.some((item) => item.confirmationStatus === 'busy')) {
            activeUserIds.push(uid);
          }
        }
        perDateStaff[workDate] = activeUserIds.sort();
      }

      if (op.createdBy) {
        const creatorStartAsgs = opAsgs.filter(
          (a) => a.userId === op.createdBy && a.workDate === op.startDate
        );
        const creatorBusyOnStart = creatorStartAsgs.some((a) => a.confirmationStatus === 'busy');
        if (creatorStartAsgs.length === 0 && !creatorBusyOnStart) {
          const existingStartStaff = perDateStaff[op.startDate] || [];
          if (!existingStartStaff.includes(op.createdBy)) {
            perDateStaff[op.startDate] = [...existingStartStaff, op.createdBy].sort();
          }
        }
      }

      const recipientSet = new Set<string>();
      for (const ids of Object.values(perDateStaff)) {
        for (const uid of ids) {
          recipientSet.add(uid);
        }
      }
      if (op.createdBy && !allAssignedUserIds.has(op.createdBy)) {
        recipientSet.add(op.createdBy);
      }

      return {
        id: op.id,
        customerName: op.customerName,
        locationName: op.locationName,
        address: op.address,
        startDate: op.startDate,
        endDate: op.endDate,
        status: op.status,
        recipientStaffIds: Array.from(recipientSet).sort(),
        perDateStaff,
      };
    });
}

export function resolveAssignmentsToRespond(
  myAsgs: Assignment[],
  status: ConfirmationStatus,
  busyNote: string,
  options?: RespondAssignmentOptions
): {
  targets: Assignment[];
  affectedDates: string[];
  nextBusyNote: string;
} {
  const idSet = options?.assignmentIds?.length ? new Set(options.assignmentIds) : null;
  const dateSet = options?.workDates?.length ? new Set(options.workDates) : null;

  const targets = myAsgs.filter((a) => {
    if (idSet) return idSet.has(a.id);
    if (dateSet) return dateSet.has(a.workDate);
    if (options?.acknowledgeNoteOnly) return a.confirmationStatus !== 'busy';
    return true;
  });

  const affectedDates = sortUniqueDates(targets.map((t) => t.workDate));
  const nextBusyNote = status === 'busy' ? busyNote.trim().slice(0, 500) : '';

  return {
    targets,
    affectedDates,
    nextBusyNote,
  };
}

export interface OpeningConfirmActionState {
  targetCount: number;
  allConfirmed: boolean;
  hasPending: boolean;
  hasBusy: boolean;
  needsNoteConfirmation: boolean;
  isNoteOnlyConfirm: boolean;
  canConfirm: boolean;
}

/**
 * Computes whether the current user can still submit a confirmation action for an opening
 * (or a selected subset of dates). Locked once all target slots are `'confirmed'`
 * and up to date with `opening.notesRevision`, unless a newer note revision needs review
 * or the user is switching back from `'busy'`.
 */
export function evaluateOpeningConfirmAction({
  opening,
  userAssignments,
  targetDates,
  acknowledgeNoteOnly = false,
}: {
  opening: Pick<OpeningEvent, 'status' | 'notesRevision'> | null | undefined;
  userAssignments: Assignment[];
  targetDates?: string[] | null;
  acknowledgeNoteOnly?: boolean;
}): OpeningConfirmActionState {
  if (!opening || opening.status !== 'active' || userAssignments.length === 0) {
    return {
      targetCount: 0,
      allConfirmed: false,
      hasPending: false,
      hasBusy: false,
      needsNoteConfirmation: false,
      isNoteOnlyConfirm: false,
      canConfirm: false,
    };
  }

  const dateSet = targetDates && targetDates.length > 0 ? new Set(targetDates) : null;
  const targets = userAssignments.filter((a) => {
    if (dateSet) return dateSet.has(a.workDate);
    if (acknowledgeNoteOnly) return a.confirmationStatus !== 'busy';
    return true;
  });

  if (targets.length === 0) {
    return {
      targetCount: 0,
      allConfirmed: false,
      hasPending: false,
      hasBusy: false,
      needsNoteConfirmation: false,
      isNoteOnlyConfirm: false,
      canConfirm: false,
    };
  }

  const hasBusy = targets.some((a) => a.confirmationStatus === 'busy');
  const hasPending = targets.some((a) => a.confirmationStatus === 'pending');
  const allConfirmed = targets.every((a) => a.confirmationStatus === 'confirmed');
  const needsNoteConfirmation = isUserPendingOpeningNoteConfirmation(opening, targets);
  const isNoteOnlyConfirm = Boolean(allConfirmed && needsNoteConfirmation && !dateSet);

  return {
    targetCount: targets.length,
    allConfirmed,
    hasPending,
    hasBusy,
    needsNoteConfirmation,
    isNoteOnlyConfirm,
    canConfirm: !allConfirmed || needsNoteConfirmation,
  };
}

/**
 * Determines whether responding with `status` / `nextBusyNote` produces an actual state change
 * on `targets` (used by useRealtimeSync to prevent duplicate Firestore writes and manager notifications).
 */
export function hasEffectiveAssignmentResponseChange({
  opening,
  targets,
  status,
  nextBusyNote,
}: {
  opening: Pick<OpeningEvent, 'status' | 'notesRevision'>;
  targets: Assignment[];
  status: ConfirmationStatus;
  nextBusyNote: string;
}): boolean {
  if (targets.length === 0) return false;
  const openingNotesRevision = Number(opening.notesRevision || 0);

  if (status === 'confirmed') {
    return targets.some((a) => {
      if (a.confirmationStatus !== 'confirmed') return true;
      if (openingNotesRevision > 0 && Number(a.noteConfirmedRevision || 0) < openingNotesRevision) {
        return true;
      }
      return false;
    });
  }

  const normalizedNextBusy = nextBusyNote.trim().slice(0, 500);
  return targets.some(
    (a) => a.confirmationStatus !== 'busy' || (a.busyNote || '') !== normalizedNextBusy
  );
}

const SESSION_TIME_BOUNDS: Record<
  WorkSession,
  { startHour: number; startMin: number; endHour: number; endMin: number }
> = {
  morning: { startHour: 8, startMin: 0, endHour: 12, endMin: 0 },
  afternoon: { startHour: 13, startMin: 30, endHour: 17, endMin: 30 },
  evening: { startHour: 18, startMin: 0, endHour: 22, endMin: 0 },
  full_day: { startHour: 8, startMin: 0, endHour: 22, endMin: 0 },
};

export function getSessionWindowBoundsMs(
  workDate: string,
  session: WorkSession
): { startMs: number; endMs: number } | null {
  if (!YMD_PATTERN.test(workDate)) return null;
  const spec = SESSION_TIME_BOUNDS[session];
  if (!spec) return null;
  const [y, m, d] = workDate.split('-').map(Number);
  const startDt = new Date(y, m - 1, d, spec.startHour, spec.startMin, 0, 0);
  const endDt = new Date(y, m - 1, d, spec.endHour, spec.endMin, 0, 0);
  const startMs = startDt.getTime();
  const endMs = endDt.getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null;
  return { startMs, endMs };
}

export function formatUpcomingShiftsBrief(
  shifts: Array<{ workDate: string; session: WorkSession }>
): string {
  const byDate = new Map<string, WorkSession[]>();
  for (const item of shifts) {
    if (!YMD_PATTERN.test(item.workDate)) continue;
    const list = byDate.get(item.workDate) || [];
    if (!list.includes(item.session)) {
      list.push(item.session);
    }
    byDate.set(item.workDate, list);
  }
  return Array.from(byDate.keys())
    .sort()
    .map((workDate) => `${formatDisplayDate(workDate)} (${formatSessionsList(byDate.get(workDate)!)})`)
    .join(', ');
}

export function collectUpcoming24hPendingReminders(input: {
  openings: OpeningEvent[];
  assignments: Assignment[];
  users: UserProfile[];
  now?: Date;
  windowHours?: number;
}): Upcoming24hRemindersSummary {
  const nowDate = input.now ?? new Date();
  const windowHours = input.windowHours ?? 24;
  const windowStartMs = nowDate.getTime();
  const windowEndMs = windowStartMs + windowHours * 60 * 60 * 1000;

  const activeOpeningMap = new Map<string, OpeningEvent>();
  for (const op of input.openings) {
    if (op.status === 'active') {
      activeOpeningMap.set(op.id, op);
    }
  }

  const activeUserMap = new Map<string, UserProfile>();
  for (const u of input.users) {
    if (u.isActive) {
      activeUserMap.set(u.id, u);
    }
  }

  const groupedByOpening = new Map<string, Map<string, Upcoming24hShiftItem[]>>();
  let totalPendingShifts = 0;

  for (const asg of input.assignments) {
    if (asg.confirmationStatus !== 'pending') continue;
    if (!activeOpeningMap.has(asg.openingId)) continue;
    if (!activeUserMap.has(asg.userId)) continue;

    const bounds = getSessionWindowBoundsMs(asg.workDate, asg.session);
    if (!bounds) continue;
    if (bounds.endMs <= windowStartMs || bounds.startMs > windowEndMs) continue;

    let byUser = groupedByOpening.get(asg.openingId);
    if (!byUser) {
      byUser = new Map<string, Upcoming24hShiftItem[]>();
      groupedByOpening.set(asg.openingId, byUser);
    }
    const list = byUser.get(asg.userId) || [];
    list.push({
      assignmentId: asg.id,
      workDate: asg.workDate,
      session: asg.session,
      startMs: bounds.startMs,
      endMs: bounds.endMs,
    });
    byUser.set(asg.userId, list);
    totalPendingShifts++;
  }

  const uniqueRecipientIds = new Set<string>();
  let totalNotifications = 0;
  const openingGroups: Upcoming24hOpeningReminderGroup[] = [];

  for (const [openingId, byUser] of groupedByOpening.entries()) {
    const opening = activeOpeningMap.get(openingId)!;
    const recipients: Upcoming24hRecipientSummary[] = [];
    let earliestStartMs = Number.POSITIVE_INFINITY;

    for (const [userId, shifts] of byUser.entries()) {
      const user = activeUserMap.get(userId)!;
      const sortedShifts = [...shifts].sort(
        (a, b) =>
          a.startMs - b.startMs ||
          SESSION_ORDER.indexOf(a.session) - SESSION_ORDER.indexOf(b.session)
      );
      if (sortedShifts[0] && sortedShifts[0].startMs < earliestStartMs) {
        earliestStartMs = sortedShifts[0].startMs;
      }
      uniqueRecipientIds.add(user.id);
      totalNotifications++;
      recipients.push({
        user,
        shifts: sortedShifts,
        summaryText: formatUpcomingShiftsBrief(sortedShifts),
      });
    }

    recipients.sort((a, b) => compareUsersByRoleAndVietnameseName(a.user, b.user));

    openingGroups.push({
      opening,
      earliestStartMs,
      recipients,
    });
  }

  openingGroups.sort(
    (a, b) =>
      a.earliestStartMs - b.earliestStartMs ||
      a.opening.customerName.localeCompare(b.opening.customerName) ||
      a.opening.locationName.localeCompare(b.opening.locationName)
  );

  return {
    windowStartMs,
    windowEndMs,
    openingGroups,
    totalOpenings: openingGroups.length,
    totalRecipients: uniqueRecipientIds.size,
    totalNotifications,
    totalPendingShifts,
  };
}

export interface OpeningOverviewStats {
  openingsCount: number;
  upcomingActiveCount: number;
  assignedStaffCount: number;
  assignmentSlotsCount: number;
  confirmedCount: number;
  pendingCount: number;
  busyCount: number;
  confirmationRate: number;
  dayOffCount: number;
  dayOffStaffCount: number;
}

export function computeOpeningOverviewStats(params: {
  openings: OpeningEvent[];
  assignments: Assignment[];
  dayOffs?: StaffDayOff[];
  startDate: string;
  endDate: string;
  referenceYMD: string;
  scopedDayOffUserIds?: Set<string>;
}): OpeningOverviewStats {
  const {
    openings,
    assignments,
    dayOffs = [],
    startDate,
    endDate,
    referenceYMD,
    scopedDayOffUserIds,
  } = params;

  const rangeStart = startDate <= endDate ? startDate : endDate;
  const rangeEnd = startDate <= endDate ? endDate : startDate;
  const inPeriod = (ymd: string) => Boolean(ymd) && ymd >= rangeStart && ymd <= rangeEnd;

  const activeOpeningIds = new Set<string>();
  const periodOpeningIds = new Set<string>();
  let upcomingActiveCount = 0;

  for (const op of openings) {
    if (op.status !== 'active') continue;
    activeOpeningIds.add(op.id);
    if (op.endDate >= referenceYMD) {
      upcomingActiveCount += 1;
    }
    if (op.startDate <= rangeEnd && op.endDate >= rangeStart) {
      periodOpeningIds.add(op.id);
    }
  }

  const assignedUsers = new Set<string>();
  let assignmentSlotsCount = 0;
  let confirmedCount = 0;
  let pendingCount = 0;
  let busyCount = 0;

  for (const asg of assignments) {
    if (!activeOpeningIds.has(asg.openingId)) continue;
    if (!inPeriod(asg.workDate)) continue;

    periodOpeningIds.add(asg.openingId);
    assignmentSlotsCount += 1;
    assignedUsers.add(asg.userId);

    if (asg.confirmationStatus === 'confirmed') confirmedCount += 1;
    else if (asg.confirmationStatus === 'busy') busyCount += 1;
    else pendingCount += 1;
  }

  const confirmationRate =
    assignmentSlotsCount > 0 ? Math.round((confirmedCount / assignmentSlotsCount) * 100) : 0;

  let dayOffCount = 0;
  const dayOffUsers = new Set<string>();
  for (const off of dayOffs) {
    if (!inPeriod(off.workDate)) continue;
    if (scopedDayOffUserIds && !scopedDayOffUserIds.has(off.userId)) continue;
    dayOffCount += 1;
    dayOffUsers.add(off.userId);
  }

  return {
    openingsCount: periodOpeningIds.size,
    upcomingActiveCount,
    assignedStaffCount: assignedUsers.size,
    assignmentSlotsCount,
    confirmedCount,
    pendingCount,
    busyCount,
    confirmationRate,
    dayOffCount,
    dayOffStaffCount: dayOffUsers.size,
  };
}
