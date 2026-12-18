import type {
  Assignment,
  AttendanceAdjustmentRequestType,
  AttendanceAdjustmentStatus,
  AttendanceAdjustmentTarget,
  KioskAttendance,
  KioskFeedbackCategory,
  KioskFeedbackPriority,
  KioskFeedbackStatus,
  KioskShift,
  KioskShiftSwapRequest,
  OpeningAttendance,
  OpeningEvent,
  SalaryAdvanceStatus,
  ShiftCatalogItem,
  StaffDayOff,
  TakeawayKiosk,
  TakeawayShiftTemplate,
  TakeawayStore,
  UserProfile,
  UserRole,
  WeeklyCloneSkippedItem,
  WeeklyCloneSkippedReason,
} from '../shared/types';
import {
  canUsersSwapInSameScope,
  getOpeningSessionTimes,
  hasGlobalTakeawayAccessRole,
  isUnitLocationId,
  normalizeUserRole,
  resolveEffectiveUserStoreIds,
  resolveStoreIdForLocation,
} from '../lib/firestoreValidation';
import { sortStoresList, sortTakeawayKiosksList } from '../lib/firestoreSyncMappers';
import {
  addDays,
  formatDisplayDate,
  formatYMD,
  getOpeningEffectiveDates,
  isOpeningOverlapExemptRole,
  sessionsOverlap,
  sessionLabel,
} from './scheduleUtils';

export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6_371_000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export interface GpsRadiusEvaluation {
  status: 'within_radius' | 'outside_radius' | 'kiosk_no_coords' | 'gps_unavailable';
  distanceMeters: number | null;
  radiusMeters: number;
  gpsWarning: boolean;
  warningMessage: string;
}

export function evaluateGpsRadius(params: {
  kioskLat: number | null;
  kioskLng: number | null;
  radiusMeters: number;
  userLat: number | null;
  userLng: number | null;
  targetLabel?: string;
}): GpsRadiusEvaluation {
  const radius = Math.max(10, Math.round(params.radiusMeters || 150));
  const targetLabel = String(params.targetLabel || 'quầy').trim() || 'quầy';

  if (params.kioskLat === null || params.kioskLng === null) {
    return {
      status: 'kiosk_no_coords',
      distanceMeters: null,
      radiusMeters: radius,
      gpsWarning: false,
      warningMessage: '',
    };
  }

  if (params.userLat === null || params.userLng === null) {
    return {
      status: 'gps_unavailable',
      distanceMeters: null,
      radiusMeters: radius,
      gpsWarning: true,
      warningMessage:
        'Chưa lấy được vị trí GPS từ thiết bị. Bạn có thể thử định vị lại hoặc tiếp tục chấm công kèm ghi chú.',
    };
  }

  const distance = calculateDistanceMeters(
    params.kioskLat,
    params.kioskLng,
    params.userLat,
    params.userLng
  );

  if (distance <= radius) {
    return {
      status: 'within_radius',
      distanceMeters: distance,
      radiusMeters: radius,
      gpsWarning: false,
      warningMessage: '',
    };
  }

  return {
    status: 'outside_radius',
    distanceMeters: distance,
    radiusMeters: radius,
    gpsWarning: true,
    warningMessage: `Bạn đang cách ${targetLabel} ${distance}m, vượt bán kính ${radius}m cho phép.`,
  };
}

export function parseTimeToMinutes(hhmm: string): number {
  const [hh, mm] = hhmm.split(':').map((n) => Number(n));
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return 0;
  return hh * 60 + mm;
}

export function timeMinutesOnDateMs(workDate: string, hhmm: string): number {
  const [y, m, d] = workDate.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0).getTime();
}

export interface ShiftTimingEvaluation {
  checkInStatus: 'early' | 'on_time' | 'late';
  checkOutStatus: 'completed' | 'early_checkout';
  minutesDelta: number;
  label: string;
}

export function evaluateCheckInTiming(params: {
  workDate: string;
  startTime: string;
  earlyCheckInMinutes: number;
  lateGraceMinutes: number;
  nowMs?: number;
}): { status: 'early' | 'on_time' | 'late'; minutesDelta: number; label: string } {
  const nowMs = params.nowMs ?? Date.now();
  const startMs = timeMinutesOnDateMs(params.workDate, params.startTime);
  const diffMinutes = Math.round((nowMs - startMs) / 60_000);
  const earlyBound = -Math.max(0, params.earlyCheckInMinutes);
  const lateBound = Math.max(0, params.lateGraceMinutes);

  if (diffMinutes < earlyBound) {
    const earlyMins = Math.abs(diffMinutes);
    return {
      status: 'early',
      minutesDelta: diffMinutes,
      label: `Vào sớm ${earlyMins} phút`,
    };
  }
  if (diffMinutes <= lateBound) {
    return {
      status: 'on_time',
      minutesDelta: diffMinutes,
      label: 'Đúng giờ',
    };
  }
  return {
    status: 'late',
    minutesDelta: diffMinutes,
    label: `Đi trễ ${diffMinutes} phút`,
  };
}

export function evaluateCheckOutTiming(params: {
  workDate: string;
  startTime: string;
  endTime: string;
  nowMs?: number;
}): { status: 'completed' | 'early_checkout'; minutesEarly: number; label: string } {
  const nowMs = params.nowMs ?? Date.now();
  const startMins = parseTimeToMinutes(params.startTime);
  const endMins = parseTimeToMinutes(params.endTime);
  let endMs = timeMinutesOnDateMs(params.workDate, params.endTime);
  if (endMins <= startMins) {
    // Overnight shift ends next calendar day
    endMs += 24 * 60 * 60 * 1000;
  }
  const diffMinutes = Math.round((endMs - nowMs) / 60_000);
  if (diffMinutes > 5) {
    return {
      status: 'early_checkout',
      minutesEarly: diffMinutes,
      label: `Ra sớm ${diffMinutes} phút`,
    };
  }
  return {
    status: 'completed',
    minutesEarly: 0,
    label: 'Hoàn tất ca',
  };
}

export function formatWorkedDuration(checkInAt: string | null, checkOutAt: string | null): string {
  if (!checkInAt || !checkOutAt) return '—';
  const startMs = new Date(checkInAt).getTime();
  const endMs = new Date(checkOutAt).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return '—';
  const totalMins = Math.round((endMs - startMs) / 60_000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours === 0) return `${mins} phút`;
  return mins > 0 ? `${hours}g ${mins}p` : `${hours} giờ`;
}

export interface AttendanceExtraMinutesBreakdown {
  earlyMinutes: number;
  lateMinutes: number;
  totalExtraMinutes: number;
}

/**
 * Computes extra minutes worked outside the official shift window
 * (checking in before expectedStartTime and/or checking out after expectedEndTime).
 * Overnight-safe when expectedEndTime <= expectedStartTime.
 */
export function computeAttendanceExtraMinutes(params: {
  workDate: string;
  expectedStartTime: string;
  expectedEndTime: string;
  checkInAt: string | null | undefined;
  checkOutAt: string | null | undefined;
}): AttendanceExtraMinutesBreakdown {
  const { workDate, expectedStartTime, expectedEndTime, checkInAt, checkOutAt } = params;
  if (!workDate || !expectedStartTime || !expectedEndTime || !checkInAt || !checkOutAt) {
    return { earlyMinutes: 0, lateMinutes: 0, totalExtraMinutes: 0 };
  }
  const inMs = new Date(checkInAt).getTime();
  const outMs = new Date(checkOutAt).getTime();
  if (!Number.isFinite(inMs) || !Number.isFinite(outMs) || outMs < inMs) {
    return { earlyMinutes: 0, lateMinutes: 0, totalExtraMinutes: 0 };
  }
  const startMs = timeMinutesOnDateMs(workDate, expectedStartTime);
  let endMs = timeMinutesOnDateMs(workDate, expectedEndTime);
  if (parseTimeToMinutes(expectedEndTime) <= parseTimeToMinutes(expectedStartTime)) {
    endMs += 24 * 60 * 60 * 1000;
  }
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    return { earlyMinutes: 0, lateMinutes: 0, totalExtraMinutes: 0 };
  }
  const earlyMinutes = Math.max(0, Math.min(720, Math.floor((startMs - inMs) / 60_000)));
  const lateMinutes = Math.max(0, Math.min(720, Math.floor((outMs - endMs) / 60_000)));
  return {
    earlyMinutes,
    lateMinutes,
    totalExtraMinutes: earlyMinutes + lateMinutes,
  };
}

/**
 * Computes worked minutes strictly inside the official shift window [expectedStart, expectedEnd].
 * Prevents double-counting early/late overtime minutes for hourly-paid staff.
 */
export function computeOfficialClampedWorkedMinutes(params: {
  workDate: string;
  expectedStartTime: string;
  expectedEndTime: string;
  checkInAt: string | null | undefined;
  checkOutAt: string | null | undefined;
}): number {
  const { workDate, expectedStartTime, expectedEndTime, checkInAt, checkOutAt } = params;
  if (!workDate || !expectedStartTime || !expectedEndTime || !checkInAt || !checkOutAt) {
    return 0;
  }
  const inMs = new Date(checkInAt).getTime();
  const outMs = new Date(checkOutAt).getTime();
  if (!Number.isFinite(inMs) || !Number.isFinite(outMs) || outMs <= inMs) {
    return 0;
  }
  const startMs = timeMinutesOnDateMs(workDate, expectedStartTime);
  let endMs = timeMinutesOnDateMs(workDate, expectedEndTime);
  if (parseTimeToMinutes(expectedEndTime) <= parseTimeToMinutes(expectedStartTime)) {
    endMs += 24 * 60 * 60 * 1000;
  }
  const clampedStart = Math.max(inMs, startMs);
  const clampedEnd = Math.min(outMs, endMs);
  if (clampedEnd <= clampedStart) return 0;
  return Math.round((clampedEnd - clampedStart) / 60_000);
}

export function canUserManageKiosk(
  role: UserRole | 'manager' | string,
  assignedKioskIds: string[] | undefined,
  kioskId: string,
  assignedStoreIds?: string[] | undefined,
  kioskStoreId?: string | undefined
): boolean {
  const normalized = normalizeUserRole(role);
  if (hasGlobalTakeawayAccessRole(normalized)) return true;
  const resolvedStoreId = resolveStoreIdForLocation(kioskId, kioskStoreId);
  if (normalized === 'chain_manager' || normalized === 'store_manager') {
    if (resolvedStoreId && Array.isArray(assignedStoreIds) && assignedStoreIds.includes(resolvedStoreId)) {
      return true;
    }
    return Array.isArray(assignedKioskIds) && assignedKioskIds.includes(kioskId);
  }
  if (normalized === 'shop_manager') {
    if (
      isUnitLocationId(kioskId) &&
      resolvedStoreId &&
      Array.isArray(assignedStoreIds) &&
      assignedStoreIds.includes(resolvedStoreId)
    ) {
      return true;
    }
  }
  return false;
}

export function filterScopedKiosks(
  kiosks: TakeawayKiosk[],
  role: UserRole | 'manager' | string,
  assignedKioskIds: string[] | undefined,
  assignedStoreIds?: string[] | undefined
): TakeawayKiosk[] {
  const normalized = normalizeUserRole(role);
  if (hasGlobalTakeawayAccessRole(normalized)) return kiosks;
  const allowedKiosks = new Set((assignedKioskIds || []).filter(Boolean));
  const allowedStores = new Set((assignedStoreIds || []).filter(Boolean));
  if (allowedKiosks.size === 0 && allowedStores.size === 0) return [];
  return kiosks.filter((k) => {
    const resolvedStoreId = resolveStoreIdForLocation(k.id, k.storeId);
    if (normalized === 'shop_manager') {
      return (
        (isUnitLocationId(k.id) && Boolean(resolvedStoreId) && allowedStores.has(resolvedStoreId)) ||
        allowedKiosks.has(k.id)
      );
    }
    return (
      (Boolean(resolvedStoreId) && allowedStores.has(resolvedStoreId)) ||
      allowedKiosks.has(k.id)
    );
  });
}

export function filterStaffForKioskShift(params: {
  users: UserProfile[];
  kioskStoreId?: string;
  includeOtherStores?: boolean;
  retainedUserIds?: string[];
}): UserProfile[] {
  const retainedSet = new Set(params.retainedUserIds || []);
  const activeUsers = params.users.filter((u) => u.isActive || retainedSet.has(u.id));
  const storeId = String(params.kioskStoreId || '').trim();
  if (!storeId || params.includeOtherStores) {
    return activeUsers;
  }
  return activeUsers.filter((u) => {
    if (retainedSet.has(u.id)) return true;
    const effectiveStores = resolveEffectiveUserStoreIds({
      assignedStoreIds: u.assignedStoreIds,
      storeId: u.storeId,
    });
    return effectiveStores.includes(storeId);
  });
}

export interface StoreKioskGroup {
  store: TakeawayStore | null;
  storeId: string;
  storeLabel: string;
  kiosks: TakeawayKiosk[];
}

export function groupKiosksByStore(
  kiosks: TakeawayKiosk[],
  stores: TakeawayStore[]
): StoreKioskGroup[] {
  const orderedStores = sortStoresList(stores);
  const orderedKiosks = sortTakeawayKiosksList(kiosks);
  const storeMap = new Map(orderedStores.map((s) => [s.id, s]));
  const buckets = new Map<string, TakeawayKiosk[]>();
  for (const k of orderedKiosks) {
    const key = k.storeId && storeMap.has(k.storeId) ? k.storeId : '__unassigned__';
    const list = buckets.get(key) || [];
    list.push(k);
    buckets.set(key, list);
  }

  const groups: StoreKioskGroup[] = [];
  for (const s of orderedStores) {
    const items = buckets.get(s.id);
    if (items && items.length > 0) {
      groups.push({
        store: s,
        storeId: s.id,
        storeLabel: s.code ? `${s.code} · ${s.name}` : s.name,
        kiosks: items,
      });
    }
  }
  const unassigned = buckets.get('__unassigned__');
  if (unassigned && unassigned.length > 0) {
    groups.push({
      store: null,
      storeId: '',
      storeLabel: 'Chưa gắn cửa hàng',
      kiosks: unassigned,
    });
  }
  return groups;
}

export function filterOpeningEligibleUsers(
  users: UserProfile[],
  retainedUserIds: string[] = []
): UserProfile[] {
  const retainedSet = new Set(retainedUserIds);
  return users.filter(
    (u) => u.isActive && (u.canGoOpening !== false || retainedSet.has(u.id))
  );
}

export function shiftTimeRangesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const a1 = parseTimeToMinutes(startA);
  let a2 = parseTimeToMinutes(endA);
  if (a2 <= a1) a2 += 24 * 60;
  const b1 = parseTimeToMinutes(startB);
  let b2 = parseTimeToMinutes(endB);
  if (b2 <= b1) b2 += 24 * 60;
  return a1 < b2 && b1 < a2;
}

export function workSessionFromTimeRange(
  startTime: string,
  endTime: string
): 'morning' | 'afternoon' | 'evening' | 'full_day' {
  const s = parseTimeToMinutes(startTime);
  const rawEnd = parseTimeToMinutes(endTime);
  const isOvernight = rawEnd <= s;
  if (isOvernight) {
    // Overnight shifts starting from 17:00 onward (e.g. 22:00–06:00) belong to evening on their start date
    return s >= 17 * 60 ? 'evening' : 'full_day';
  }
  const e = rawEnd;
  if (e - s >= 420) return 'full_day';
  if (s < 12 * 60 && e > 14 * 60) return 'full_day';
  if (e <= 13 * 60) return 'morning';
  if (s >= 17 * 60) return 'evening';
  return 'afternoon';
}

export interface KioskShiftConflictWarning {
  userId: string;
  userName: string;
  workDate: string;
  kind: 'takeaway_shift' | 'opening' | 'day_off';
  detail: string;
}

export function collectKioskShiftConflicts(params: {
  targetUserIds: string[];
  targetWorkDates: string[];
  template: TakeawayShiftTemplate;
  targetKioskId: string;
  users: UserProfile[];
  kiosks: TakeawayKiosk[];
  existingShifts: KioskShift[];
  openings: OpeningEvent[];
  assignments: Assignment[];
  dayOffs: StaffDayOff[];
}): KioskShiftConflictWarning[] {
  const warnings: KioskShiftConflictWarning[] = [];
  const userMap = new Map(params.users.map((u) => [u.id, u]));
  const kioskMap = new Map(params.kiosks.map((k) => [k.id, k]));
  const openingMap = new Map(params.openings.map((o) => [o.id, o]));
  const dateSet = new Set(params.targetWorkDates);
  const userSet = new Set(params.targetUserIds);
  const approxSession = workSessionFromTimeRange(
    params.template.startTime,
    params.template.endTime
  );

  // 1. Overlapping Takeaway shifts
  for (const s of params.existingShifts) {
    if (s.status !== 'scheduled') continue;
    if (!userSet.has(s.userId) || !dateSet.has(s.workDate)) continue;
    if (shiftTimeRangesOverlap(s.startTime, s.endTime, params.template.startTime, params.template.endTime)) {
      const kName = kioskMap.get(s.kioskId)?.name || s.kioskId;
      warnings.push({
        userId: s.userId,
        userName: userMap.get(s.userId)?.internalName || s.userId,
        workDate: s.workDate,
        kind: 'takeaway_shift',
        detail: `Trùng ca "${s.shiftName}" (${s.startTime}–${s.endTime}) tại ${kName}`,
      });
    }
  }

  // 2. Active Grand Opening assignments (pre-indexed by openingId & honoring overlap-exempt roles)
  const assignmentsByOpening = new Map<string, Assignment[]>();
  for (const x of params.assignments) {
    const bucket = assignmentsByOpening.get(x.openingId);
    if (bucket) bucket.push(x);
    else assignmentsByOpening.set(x.openingId, [x]);
  }
  const openingEffectiveDateSetCache = new Map<string, Set<string>>();

  for (const a of params.assignments) {
    if (a.confirmationStatus === 'busy') continue;
    if (!userSet.has(a.userId) || !dateSet.has(a.workDate)) continue;
    const assignedUser = userMap.get(a.userId);
    if (assignedUser && isOpeningOverlapExemptRole(assignedUser.role)) continue;
    const op = openingMap.get(a.openingId);
    if (!op || op.status !== 'active') continue;
    let opDateSet = openingEffectiveDateSetCache.get(op.id);
    if (!opDateSet) {
      opDateSet = new Set(getOpeningEffectiveDates(op, assignmentsByOpening.get(op.id) || []));
      openingEffectiveDateSetCache.set(op.id, opDateSet);
    }
    if (!opDateSet.has(a.workDate)) continue;
    if (sessionsOverlap(a.session, approxSession)) {
      warnings.push({
        userId: a.userId,
        userName: assignedUser?.internalName || a.userId,
        workDate: a.workDate,
        kind: 'opening',
        detail: `Trùng lịch Khai Trương "${op.locationName}" (${sessionLabel(a.session)})`,
      });
    }
  }

  // 3. Staff Day Offs
  for (const off of params.dayOffs) {
    if (!userSet.has(off.userId) || !dateSet.has(off.workDate)) continue;
    if (sessionsOverlap(off.session, approxSession)) {
      warnings.push({
        userId: off.userId,
        userName: userMap.get(off.userId)?.internalName || off.userId,
        workDate: off.workDate,
        kind: 'day_off',
        detail: `Đã báo lịch off (${sessionLabel(off.session)})${off.reason ? `: ${off.reason}` : ''}`,
      });
    }
  }

  return warnings;
}

export function feedbackCategoryLabel(category: KioskFeedbackCategory): string {
  switch (category) {
    case 'location':
      return 'Vị trí / Mặt bằng';
    case 'equipment':
      return 'Điện nước / Thiết bị';
    case 'customer_sales':
      return 'Khách hàng / Doanh thu';
    case 'security_parking':
      return 'An ninh / Bãi xe';
    default:
      return 'Khác';
  }
}

export function feedbackPriorityLabel(priority: KioskFeedbackPriority): string {
  if (priority === 'high') return 'Khẩn cấp';
  if (priority === 'low') return 'Thấp';
  return 'Bình thường';
}

export function feedbackStatusLabel(status: KioskFeedbackStatus): string {
  if (status === 'resolved') return 'Đã khắc phục';
  if (status === 'in_progress') return 'Đang xử lý';
  return 'Mới tiếp nhận';
}

export function attendanceCheckInStatusLabel(
  status: KioskAttendance['checkInStatus']
): string {
  if (status === 'early') return 'Vào sớm';
  if (status === 'late') return 'Đi trễ';
  if (status === 'on_time') return 'Đúng giờ';
  return 'Chưa vào ca';
}

export function attendanceCheckOutStatusLabel(
  status: KioskAttendance['checkOutStatus']
): string {
  if (status === 'early_checkout') return 'Ra ca sớm';
  if (status === 'completed') return 'Hoàn tất ca';
  return 'Chưa ra ca';
}

export const DEFAULT_TAKEAWAY_SHIFT_TEMPLATES: TakeawayShiftTemplate[] = [
  {
    id: 'tpl_morning',
    name: 'Ca Sáng',
    startTime: '06:30',
    endTime: '11:30',
    earlyCheckInMinutes: 30,
    lateGraceMinutes: 10,
  },
  {
    id: 'tpl_afternoon',
    name: 'Ca Chiều',
    startTime: '13:30',
    endTime: '18:30',
    earlyCheckInMinutes: 30,
    lateGraceMinutes: 10,
  },
];

export function formatCurrencyVND(amount: number): string {
  if (!Number.isFinite(amount)) return '0 đ';
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`;
}

export function formatDurationFromHHmm(startHHmm: string, endHHmm: string): string {
  const s = String(startHHmm || '').trim();
  const e = String(endHHmm || '').trim();
  if (!s || !e || !/^\d{2}:\d{2}$/.test(s) || !/^\d{2}:\d{2}$/.test(e)) return '—';
  const startMins = parseTimeToMinutes(s);
  let endMins = parseTimeToMinutes(e);
  if (endMins <= startMins) {
    endMins += 24 * 60;
  }
  const diff = endMins - startMins;
  const hours = Math.floor(diff / 60);
  const mins = diff % 60;
  if (hours === 0) return `${mins} phút`;
  return mins > 0 ? `${hours}g ${mins}p` : `${hours} giờ`;
}

export function buildLocalDateTimestamp(
  workDate: string,
  hhmm: string,
  options?: { startHHmm?: string }
): Date {
  const [y, m, d] = workDate.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
  if (
    options?.startHHmm &&
    /^\d{2}:\d{2}$/.test(options.startHHmm) &&
    parseTimeToMinutes(hhmm) <= parseTimeToMinutes(options.startHHmm)
  ) {
    dt.setDate(dt.getDate() + 1);
  }
  return dt;
}

export function attendanceAdjustmentStatusLabel(status: AttendanceAdjustmentStatus): string {
  switch (status) {
    case 'approved':
      return 'Đã duyệt';
    case 'rejected':
      return 'Từ chối';
    case 'cancelled':
      return 'Đã hủy';
    default:
      return 'Chờ duyệt';
  }
}

export function attendanceAdjustmentTargetLabel(target: AttendanceAdjustmentTarget): string {
  switch (target) {
    case 'check_in':
      return 'Thiếu giờ vào (Check-in)';
    case 'check_out':
      return 'Thiếu giờ ra (Check-out)';
    default:
      return 'Cả vào & ra';
  }
}

export function attendanceAdjustmentTypeLabel(type: AttendanceAdjustmentRequestType): string {
  if (type === 'unscheduled_shift') return 'Ca làm phát sinh';
  if (type === 'opening_assignment') return 'Lịch khai trương';
  return 'Ca đã xếp lịch';
}

export function formatActionError(
  err: unknown,
  fallback = 'Không thể thực hiện thao tác. Vui lòng thử lại.'
): string {
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message || '')
      : '';

  const trimmed = rawMessage.trim();
  if (!trimmed) return fallback;

  let extractedError = trimmed;
  let extractedPath = '';
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: unknown; path?: unknown };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        extractedError = parsed.error.trim();
      }
      if (typeof parsed.path === 'string' && parsed.path.trim()) {
        extractedPath = parsed.path.trim();
      }
    } catch {
      // Keep raw string if not valid JSON
    }
  }

  const lower = extractedError.toLowerCase();
  if (
    lower.includes('missing or insufficient permissions') ||
    lower.includes('permission-denied') ||
    lower.includes('permission_denied')
  ) {
    if (extractedPath.startsWith('attendanceAdjustmentRequests')) {
      return 'Thiếu quyền gửi hoặc xử lý đề xuất bổ sung chấm công. Vui lòng kiểm tra trạng thái tài khoản, hồ sơ liên kết hoặc kỳ công tháng đã khóa chưa.';
    }
    if (extractedPath.startsWith('overtimeRequests')) {
      return 'Thiếu quyền gửi hoặc duyệt đề xuất tăng ca. Vui lòng kiểm tra ca đã ra ca đầy đủ và kỳ công tháng chưa khóa.';
    }
    if (extractedPath.startsWith('openingAttendances')) {
      return 'Thiếu quyền chấm công lịch khai trương. Vui lòng kiểm tra phân công còn hiệu lực hoặc kỳ công tháng đã chốt chưa.';
    }
    return 'Thiếu quyền thực hiện thao tác này. Vui lòng kiểm tra lại tài khoản hoặc liên hệ quản lý.';
  }

  if (
    lower.includes('network') ||
    lower.includes('offline') ||
    lower.includes('unavailable') ||
    lower.includes('failed to fetch')
  ) {
    return 'Kết nối mạng không ổn định hoặc máy chủ tạm gián đoạn. Vui lòng thử lại sau giây lát.';
  }

  if (lower.includes('failed-precondition') || lower.includes('requires an index')) {
    return 'Dữ liệu đang được đồng bộ lại. Vui lòng tải lại trang và thử lại.';
  }

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return fallback;
  }

  return extractedError || fallback;
}

export function salaryAdvanceStatusLabel(status: SalaryAdvanceStatus): string {
  switch (status) {
    case 'manager_approved':
      return 'QL đã duyệt · Chờ Owner/Admin';
    case 'approved':
      return 'Đã duyệt';
    case 'rejected':
      return 'Từ chối';
    case 'disbursed':
      return 'Đã chi';
    case 'cancelled':
      return 'Đã hủy';
    default:
      return 'Chờ duyệt';
  }
}

export function isValidCompletedAttendance(
  checkInAt: string | null | undefined,
  checkOutAt: string | null | undefined
): boolean {
  if (!checkInAt || !checkOutAt) return false;
  const startMs = new Date(checkInAt).getTime();
  const endMs = new Date(checkOutAt).getTime();
  return Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs;
}

export function computeAttendanceWorkedMinutes(
  checkInAt: string | null | undefined,
  checkOutAt: string | null | undefined
): number {
  if (!isValidCompletedAttendance(checkInAt, checkOutAt)) return 0;
  const startMs = new Date(checkInAt!).getTime();
  const endMs = new Date(checkOutAt!).getTime();
  return Math.round((endMs - startMs) / 60000);
}

export function formatDurationMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe === 0) return '0 phút';
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins} phút`;
  if (mins === 0) return `${hours} giờ`;
  return `${hours}g ${mins}p`;
}

export interface AttendancePdfStaffSummary {
  userId: string;
  staffCode: string;
  staffName: string;
  department: string;
  totalShifts: number;
  completedShifts: number;
  totalWorkedMinutes: number;
  lateCount: number;
  earlyCheckoutCount: number;
  gpsWarningCount: number;
}

export interface AttendancePdfReportSummary {
  totalRecords: number;
  uniqueStaffCount: number;
  completedCount: number;
  onTimeCount: number;
  lateCount: number;
  earlyCheckoutCount: number;
  gpsWarningCount: number;
  totalWorkedMinutes: number;
  staffSummaries: AttendancePdfStaffSummary[];
}

export function summarizeAttendancesForPdfReport(
  attendances: KioskAttendance[],
  users: UserProfile[]
): AttendancePdfReportSummary {
  const userMap = new Map(users.map((u) => [u.id, u]));
  const byUser = new Map<string, AttendancePdfStaffSummary>();

  let completedCount = 0;
  let onTimeCount = 0;
  let lateCount = 0;
  let earlyCheckoutCount = 0;
  let gpsWarningCount = 0;
  let totalWorkedMinutes = 0;

  for (const att of attendances) {
    const staff = userMap.get(att.userId);
    const worked = computeAttendanceWorkedMinutes(att.checkInAt, att.checkOutAt);
    const isCompleted = isValidCompletedAttendance(att.checkInAt, att.checkOutAt);
    const isLate = att.checkInStatus === 'late';
    const isEarlyOut = att.checkOutStatus === 'early_checkout';
    const hasGpsWarn = Boolean(att.checkInGpsWarning || att.checkOutGpsWarning);

    if (isCompleted) completedCount += 1;
    if (att.checkInStatus === 'on_time' || att.checkInStatus === 'early') onTimeCount += 1;
    if (isLate) lateCount += 1;
    if (isEarlyOut) earlyCheckoutCount += 1;
    if (hasGpsWarn) gpsWarningCount += 1;
    totalWorkedMinutes += worked;

    let entry = byUser.get(att.userId);
    if (!entry) {
      entry = {
        userId: att.userId,
        staffCode: staff?.staffCode || '',
        staffName: staff?.internalName || att.userId,
        department: staff?.department || '',
        totalShifts: 0,
        completedShifts: 0,
        totalWorkedMinutes: 0,
        lateCount: 0,
        earlyCheckoutCount: 0,
        gpsWarningCount: 0,
      };
      byUser.set(att.userId, entry);
    }
    entry.totalShifts += 1;
    if (isCompleted) entry.completedShifts += 1;
    entry.totalWorkedMinutes += worked;
    if (isLate) entry.lateCount += 1;
    if (isEarlyOut) entry.earlyCheckoutCount += 1;
    if (hasGpsWarn) entry.gpsWarningCount += 1;
  }

  const staffSummaries = Array.from(byUser.values()).sort((a, b) =>
    a.staffName.localeCompare(b.staffName, 'vi')
  );

  return {
    totalRecords: attendances.length,
    uniqueStaffCount: staffSummaries.length,
    completedCount,
    onTimeCount,
    lateCount,
    earlyCheckoutCount,
    gpsWarningCount,
    totalWorkedMinutes,
    staffSummaries,
  };
}

export interface PlannedClonedKioskShift {
  sourceShiftId: string;
  kioskId: string;
  storeId: string;
  kioskName: string;
  userId: string;
  assigneeUid: string;
  userName: string;
  workDate: string;
  shiftTemplateId: string;
  shiftName: string;
  startTime: string;
  endTime: string;
  earlyCheckInMinutes: number;
  lateGraceMinutes: number;
  notes: string;
}

export interface WeeklyKioskShiftClonePlan {
  sourceStartYMD: string;
  targetStartYMD: string;
  sourceDates: string[];
  targetDates: string[];
  sourceCount: number;
  toCreate: PlannedClonedKioskShift[];
  skippedCounts: Record<WeeklyCloneSkippedReason, number>;
  skippedItems: WeeklyCloneSkippedItem[];
}

export type WeeklyCloneStaffLike = Pick<
  UserProfile,
  | 'id'
  | 'internalName'
  | 'role'
  | 'storeId'
  | 'department'
  | 'isActive'
  | 'linkedUid'
  | 'assignedStoreIds'
  | 'assignedKioskIds'
>;

export function planWeeklyKioskShiftClone<TStaff extends WeeklyCloneStaffLike>(params: {
  sourceStartYMD: string;
  targetStartYMD: string;
  kioskIds: string[];
  kiosks: TakeawayKiosk[];
  shifts: KioskShift[];
  users: TStaff[];
  dayOffs: StaffDayOff[];
  skipDayOffUsers: boolean;
  copyNotes: boolean;
  shiftCatalogs?: ShiftCatalogItem[];
  canManageShiftForTarget?: (args: { kiosk: TakeawayKiosk; staff: TStaff }) => boolean;
}): WeeklyKioskShiftClonePlan {
  const sourceDates = Array.from({ length: 7 }, (_, idx) => addDays(params.sourceStartYMD, idx));
  const targetDates = Array.from({ length: 7 }, (_, idx) => addDays(params.targetStartYMD, idx));
  const sourceToTargetDate = new Map<string, string>();
  sourceDates.forEach((d, idx) => sourceToTargetDate.set(d, targetDates[idx]));

  const skippedCounts: Record<WeeklyCloneSkippedReason, number> = {
    day_off: 0,
    duplicate_shift: 0,
    inactive_user: 0,
    no_permission: 0,
    missing_template: 0,
    inactive_kiosk: 0,
  };
  const skippedItems: WeeklyCloneSkippedItem[] = [];
  const toCreate: PlannedClonedKioskShift[] = [];

  const targetKioskSet = new Set(params.kioskIds.filter(Boolean));
  const kioskMap = new Map(params.kiosks.map((k) => [k.id, k]));
  const userMap = new Map(params.users.map((u) => [u.id, u]));

  // Existing scheduled shifts index in target window (and overall) to prevent duplicate assignments
  const existingKeys = new Set<string>();
  for (const s of params.shifts) {
    if (s.status !== 'scheduled') continue;
    existingKeys.add(`${s.kioskId}__${s.workDate}__${s.userId}__${s.shiftTemplateId || s.shiftName}`);
  }

  const dayOffsByUserDate = new Map<string, StaffDayOff[]>();
  for (const off of params.dayOffs) {
    const key = `${off.userId}__${off.workDate}`;
    const list = dayOffsByUserDate.get(key) || [];
    list.push(off);
    dayOffsByUserDate.set(key, list);
  }

  const sourceShifts = params.shifts
    .filter(
      (s) =>
        s.status === 'scheduled' &&
        targetKioskSet.has(s.kioskId) &&
        sourceToTargetDate.has(s.workDate) &&
        s.sourceType !== 'supplemental_request'
    )
    .sort((a, b) => {
      const byDate = a.workDate.localeCompare(b.workDate);
      if (byDate !== 0) return byDate;
      const byKiosk = a.kioskId.localeCompare(b.kioskId);
      if (byKiosk !== 0) return byKiosk;
      return a.startTime.localeCompare(b.startTime);
    });

  const plannedKeys = new Set<string>();

  for (const src of sourceShifts) {
    const targetWorkDate = sourceToTargetDate.get(src.workDate);
    if (!targetWorkDate) continue;

    const kiosk = kioskMap.get(src.kioskId);
    const staff = userMap.get(src.userId);
    const userName = staff?.internalName || src.userId;
    const kioskName = kiosk ? `${kiosk.code} · ${kiosk.name}` : src.kioskId;

    const pushSkip = (reason: WeeklyCloneSkippedReason, detail: string) => {
      skippedCounts[reason] += 1;
      skippedItems.push({
        userId: src.userId,
        userName,
        kioskId: src.kioskId,
        kioskName,
        sourceWorkDate: src.workDate,
        targetWorkDate,
        shiftName: src.shiftName,
        reason,
        detail,
      });
    };

    if (!kiosk || !kiosk.isActive) {
      pushSkip('inactive_kiosk', `Quầy "${kioskName}" đang tạm ngưng hoặc không còn tồn tại.`);
      continue;
    }

    if (!staff || !staff.isActive) {
      pushSkip('inactive_user', `Nhân sự "${userName}" đã ngưng hoạt động.`);
      continue;
    }

    if (params.canManageShiftForTarget && !params.canManageShiftForTarget({ kiosk, staff })) {
      pushSkip('no_permission', `Không thuộc phạm vi quản lý trực tiếp (${userName}).`);
      continue;
    }

    const activeCatalogShifts = (params.shiftCatalogs || []).filter((sc) => sc.isActive);
    const template =
      kiosk.shiftTemplates.find((t) => t.id === src.shiftTemplateId) ||
      kiosk.shiftTemplates.find(
        (t) =>
          t.name.trim().toLowerCase() === src.shiftName.trim().toLowerCase() &&
          t.startTime === src.startTime &&
          t.endTime === src.endTime
      ) ||
      activeCatalogShifts.find((sc) => sc.id === src.shiftTemplateId) ||
      activeCatalogShifts.find(
        (sc) =>
          sc.name.trim().toLowerCase() === src.shiftName.trim().toLowerCase() &&
          sc.startTime === src.startTime &&
          sc.endTime === src.endTime
      );
    if (!template) {
      pushSkip(
        'missing_template',
        `Khung ca "${src.shiftName}" (${src.startTime}–${src.endTime}) không còn trong cấu hình ${kioskName}.`
      );
      continue;
    }

    const dedupeKey = `${kiosk.id}__${targetWorkDate}__${staff.id}__${template.id}`;
    if (existingKeys.has(dedupeKey) || plannedKeys.has(dedupeKey)) {
      pushSkip(
        'duplicate_shift',
        `Đã có ${template.name} ngày ${formatDisplayDate(targetWorkDate)} tại ${kioskName}.`
      );
      continue;
    }

    if (params.skipDayOffUsers) {
      const offs = dayOffsByUserDate.get(`${staff.id}__${targetWorkDate}`) || [];
      const shiftSession = workSessionFromTimeRange(template.startTime, template.endTime);
      const matchedOff = offs.find((off) => sessionsOverlap(off.session, shiftSession));
      if (matchedOff) {
        pushSkip(
          'day_off',
          `Đã báo lịch off ${sessionLabel(matchedOff.session)} ngày ${formatDisplayDate(targetWorkDate)}${
            matchedOff.reason ? ` (${matchedOff.reason})` : ''
          }.`
        );
        continue;
      }
    }

    plannedKeys.add(dedupeKey);
    toCreate.push({
      sourceShiftId: src.id,
      kioskId: kiosk.id,
      storeId: kiosk.storeId || '',
      kioskName,
      userId: staff.id,
      assigneeUid: staff.linkedUid || '',
      userName,
      workDate: targetWorkDate,
      shiftTemplateId: template.id,
      shiftName: template.name,
      startTime: template.startTime,
      endTime: template.endTime,
      earlyCheckInMinutes: template.earlyCheckInMinutes,
      lateGraceMinutes: template.lateGraceMinutes,
      notes: params.copyNotes ? src.notes || '' : '',
    });
  }

  return {
    sourceStartYMD: params.sourceStartYMD,
    targetStartYMD: params.targetStartYMD,
    sourceDates,
    targetDates,
    sourceCount: sourceShifts.length,
    toCreate,
    skippedCounts,
    skippedItems,
  };
}

export function computeCheckInLateMinutes(
  workDate: string,
  expectedStartTime: string,
  checkInAt: string | null | undefined,
  lateGraceMinutes: number = 0
): number {
  if (!checkInAt || !workDate || !expectedStartTime) return 0;
  const checkInMs = new Date(checkInAt).getTime();
  if (!Number.isFinite(checkInMs)) return 0;
  const expectedStartMs = timeMinutesOnDateMs(workDate, expectedStartTime);
  if (!Number.isFinite(expectedStartMs)) return 0;
  const diffMinutes = Math.round((checkInMs - expectedStartMs) / 60_000);
  const grace = Math.max(0, Number.isFinite(lateGraceMinutes) ? lateGraceMinutes : 0);
  return diffMinutes > grace ? diffMinutes : 0;
}

export type MonthlyPunctualityViolationKind =
  | 'late'
  | 'early_checkout'
  | 'gps_warning'
  | 'missing_checkout'
  | 'missed_shift'
  | 'time_anomaly';

export interface MonthlyPunctualityViolationItem {
  id: string;
  kind: MonthlyPunctualityViolationKind;
  workDate: string;
  shiftId: string;
  attendanceId?: string;
  kioskId: string;
  kioskLabel: string;
  shiftName: string;
  expectedStartTime: string;
  expectedEndTime: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  lateMinutes: number;
  detail: string;
  shiftRef?: KioskShift;
  attendanceRef?: KioskAttendance;
}

export interface MonthlyPunctualityStaffRow {
  userId: string;
  staffCode: string;
  staffName: string;
  department: string;
  primaryStoreName: string;
  scheduledFullMonthCount: number;
  scheduledToDateCount: number;
  checkedInCount: number;
  completedCount: number;
  onTimeCount: number;
  lateCount: number;
  totalLateMinutes: number;
  earlyCheckoutCount: number;
  gpsWarningCount: number;
  missingCheckoutCount: number;
  anomalyCount: number;
  missedShiftCount: number;
  workedMinutes: number;
  punctualityRatePct: number | null;
  totalIssuesCount: number;
  violations: MonthlyPunctualityViolationItem[];
}

export interface MonthlyPunctualityKioskSummary {
  kioskId: string;
  kioskCode: string;
  kioskName: string;
  storeName: string;
  scheduledToDateCount: number;
  checkedInCount: number;
  onTimeCount: number;
  lateCount: number;
  totalLateMinutes: number;
  earlyCheckoutCount: number;
  gpsWarningCount: number;
  missingCheckoutCount: number;
  missedShiftCount: number;
  punctualityRatePct: number | null;
}

export interface MonthlyPunctualityReport {
  monthYM: string;
  staffCount: number;
  totalScheduledFullMonth: number;
  totalScheduledToDate: number;
  totalCheckedIn: number;
  totalCompleted: number;
  totalOnTime: number;
  totalLateCount: number;
  totalLateMinutes: number;
  totalEarlyCheckoutCount: number;
  totalGpsWarningCount: number;
  totalMissingCheckoutCount: number;
  totalAnomalyCount: number;
  totalMissedShiftCount: number;
  totalWorkedMinutes: number;
  overallPunctualityRatePct: number | null;
  rows: MonthlyPunctualityStaffRow[];
  kioskSummaries: MonthlyPunctualityKioskSummary[];
}

export function computeMonthlyPunctualityReport(params: {
  monthYM: string;
  shifts: KioskShift[];
  attendances: KioskAttendance[];
  openings?: OpeningEvent[];
  assignments?: Assignment[];
  openingAttendances?: OpeningAttendance[];
  users: UserProfile[];
  kiosks: TakeawayKiosk[];
  stores: TakeawayStore[];
  storeIdFilter?: string;
  kioskIdFilter?: string;
  todayYMD?: string;
  canIncludeRecord?: (args: {
    userId: string;
    kioskId: string;
    storeId: string;
    staff?: UserProfile;
  }) => boolean;
}): MonthlyPunctualityReport {
  const monthPrefix = `${params.monthYM}-`;
  const todayYMD = params.todayYMD || formatYMD(new Date());
  const userMap = new Map(params.users.map((u) => [u.id, u]));
  const kioskMap = new Map(params.kiosks.map((k) => [k.id, k]));
  const storeMap = new Map(params.stores.map((s) => [s.id, s]));
  const openingMap = new Map((params.openings || []).map((o) => [o.id, o]));

  const matchesUnitFilters = (kioskId: string, overrideStoreId?: string): boolean => {
    if (params.kioskIdFilter && params.kioskIdFilter !== 'all' && kioskId !== params.kioskIdFilter) {
      return false;
    }
    const kiosk = kioskMap.get(kioskId);
    const storeId = overrideStoreId !== undefined ? overrideStoreId : kiosk?.storeId || '';
    if (params.storeIdFilter && params.storeIdFilter !== 'all') {
      if (params.storeIdFilter === '__unassigned__') {
        if (storeId && storeMap.has(storeId)) return false;
      } else if (storeId !== params.storeIdFilter) {
        return false;
      }
    }
    return true;
  };

  const monthAttendances = params.attendances.filter((att) =>
    att.workDate.startsWith(monthPrefix)
  );
  const attendanceByShiftId = new Map<string, KioskAttendance>();
  for (const att of monthAttendances) {
    attendanceByShiftId.set(att.shiftId, att);
  }

  const monthScheduledShifts = params.shifts.filter(
    (s) => s.status === 'scheduled' && s.workDate.startsWith(monthPrefix)
  );
  const shiftById = new Map(monthScheduledShifts.map((s) => [s.id, s]));

  interface CombinedShiftRecord {
    shift?: KioskShift;
    attendance?: KioskAttendance;
    userId: string;
    kioskId: string;
    kioskLabelOverride?: string;
    storeIdOverride?: string;
    workDate: string;
    shiftId: string;
    shiftName: string;
    expectedStartTime: string;
    expectedEndTime: string;
    lateGraceMinutes: number;
  }

  const records: CombinedShiftRecord[] = [];
  for (const s of monthScheduledShifts) {
    if (!matchesUnitFilters(s.kioskId)) continue;
    const kiosk = kioskMap.get(s.kioskId);
    const storeId = kiosk?.storeId || '';
    const staff = userMap.get(s.userId);
    if (
      params.canIncludeRecord &&
      !params.canIncludeRecord({ userId: s.userId, kioskId: s.kioskId, storeId, staff })
    ) {
      continue;
    }
    records.push({
      shift: s,
      attendance: attendanceByShiftId.get(s.id),
      userId: s.userId,
      kioskId: s.kioskId,
      workDate: s.workDate,
      shiftId: s.id,
      shiftName: s.shiftName,
      expectedStartTime: s.startTime,
      expectedEndTime: s.endTime,
      lateGraceMinutes: s.lateGraceMinutes ?? 0,
    });
  }

  // Include any orphan attendances whose shift is not in monthScheduledShifts
  for (const att of monthAttendances) {
    if (shiftById.has(att.shiftId)) continue;
    if (!matchesUnitFilters(att.kioskId)) continue;
    const kiosk = kioskMap.get(att.kioskId);
    const storeId = kiosk?.storeId || '';
    const staff = userMap.get(att.userId);
    if (
      params.canIncludeRecord &&
      !params.canIncludeRecord({ userId: att.userId, kioskId: att.kioskId, storeId, staff })
    ) {
      continue;
    }
    records.push({
      shift: undefined,
      attendance: att,
      userId: att.userId,
      kioskId: att.kioskId,
      workDate: att.workDate,
      shiftId: att.shiftId,
      shiftName: att.shiftName,
      expectedStartTime: att.expectedStartTime,
      expectedEndTime: att.expectedEndTime,
      lateGraceMinutes: 0,
    });
  }

  // Merge active Grand Opening assignments & OpeningAttendances into monthly punctuality
  const monthOpeningAttendances = (params.openingAttendances || []).filter((oa) =>
    oa.workDate.startsWith(monthPrefix)
  );
  const oaByAssignmentId = new Map<string, OpeningAttendance>(
    monthOpeningAttendances.map((oa) => [oa.assignmentId, oa])
  );
  const includedOpeningShiftIds = new Set<string>();

  const toKioskLikeAttendance = (
    oa: OpeningAttendance,
    kioskId: string,
    shiftId: string,
    fallbackShiftName: string,
    fallbackStart: string,
    fallbackEnd: string
  ): KioskAttendance => ({
    id: oa.id,
    shiftId,
    kioskId,
    userId: oa.userId,
    workDate: oa.workDate,
    shiftName: oa.shiftName || fallbackShiftName,
    expectedStartTime: oa.expectedStartTime || fallbackStart,
    expectedEndTime: oa.expectedEndTime || fallbackEnd,
    checkInAt: oa.checkInAt,
    checkInLat: oa.checkInLat,
    checkInLng: oa.checkInLng,
    checkInDistanceMeters: oa.checkInDistanceMeters,
    checkInGpsWarning: oa.checkInGpsWarning,
    checkInStatus: oa.checkInStatus,
    checkInNote: oa.checkInNote,
    noticeAcknowledged: true,
    checkOutAt: oa.checkOutAt,
    checkOutLat: oa.checkOutLat,
    checkOutLng: oa.checkOutLng,
    checkOutDistanceMeters: oa.checkOutDistanceMeters,
    checkOutGpsWarning: oa.checkOutGpsWarning,
    checkOutStatus: oa.checkOutStatus,
    checkOutNote: oa.checkOutNote,
    sourceType:
      oa.sourceType === 'supplemental_request'
        ? 'supplemental_request'
        : oa.sourceType === 'manual_manager'
        ? 'manual_manager'
        : 'kiosk_qr_gps',
    adjustmentRequestId: oa.adjustmentRequestId,
    editedByUserId: oa.editedByUserId,
    editedByUid: oa.editedByUid,
    editedByName: oa.editedByName,
    manualEditNote: oa.manualEditNote,
    createdAt: oa.createdAt,
    updatedAt: oa.updatedAt,
  });

  for (const asg of params.assignments || []) {
    if (asg.confirmationStatus === 'busy') continue;
    if (!asg.workDate.startsWith(monthPrefix)) continue;
    const op = openingMap.get(asg.openingId);
    if (!op || op.status !== 'active') continue;
    const oa = oaByAssignmentId.get(asg.id);
    const staff = userMap.get(asg.userId);
    const storeId =
      oa?.storeId ||
      (staff
        ? resolveEffectiveUserStoreIds({
            assignedStoreIds: staff.assignedStoreIds,
            storeId: staff.storeId,
          })[0] || ''
        : '');
    const kioskId = `opening_${op.id}`;
    if (!matchesUnitFilters(kioskId, storeId)) continue;
    if (
      params.canIncludeRecord &&
      !params.canIncludeRecord({ userId: asg.userId, kioskId, storeId, staff })
    ) {
      continue;
    }
    const shiftId = `oa_shift_${asg.id}`;
    includedOpeningShiftIds.add(shiftId);
    const times = getOpeningSessionTimes(asg.session);
    const shiftName = oa?.shiftName || `Khai trương · ${sessionLabel(asg.session)}`;
    const opLabel = op.locationName || op.customerName || op.id;
    records.push({
      shift: undefined,
      attendance: oa
        ? toKioskLikeAttendance(oa, kioskId, shiftId, shiftName, times.startTime, times.endTime)
        : undefined,
      userId: asg.userId,
      kioskId,
      kioskLabelOverride: `KT · ${opLabel}`,
      storeIdOverride: storeId,
      workDate: asg.workDate,
      shiftId,
      shiftName,
      expectedStartTime: oa?.expectedStartTime || times.startTime,
      expectedEndTime: oa?.expectedEndTime || times.endTime,
      lateGraceMinutes: 10,
    });
  }

  for (const oa of monthOpeningAttendances) {
    const shiftId = `oa_shift_${oa.assignmentId}`;
    if (includedOpeningShiftIds.has(shiftId)) continue;
    const op = openingMap.get(oa.openingId);
    if (op && op.status === 'cancelled') continue;
    const staff = userMap.get(oa.userId);
    const storeId =
      oa.storeId ||
      (staff
        ? resolveEffectiveUserStoreIds({
            assignedStoreIds: staff.assignedStoreIds,
            storeId: staff.storeId,
          })[0] || ''
        : '');
    const kioskId = `opening_${oa.openingId}`;
    if (!matchesUnitFilters(kioskId, storeId)) continue;
    if (
      params.canIncludeRecord &&
      !params.canIncludeRecord({ userId: oa.userId, kioskId, storeId, staff })
    ) {
      continue;
    }
    const times = getOpeningSessionTimes(oa.session);
    const shiftName = oa.shiftName || `Khai trương · ${sessionLabel(oa.session)}`;
    const opLabel = op ? op.locationName || op.customerName || op.id : oa.openingId;
    records.push({
      shift: undefined,
      attendance: toKioskLikeAttendance(
        oa,
        kioskId,
        shiftId,
        shiftName,
        oa.expectedStartTime || times.startTime,
        oa.expectedEndTime || times.endTime
      ),
      userId: oa.userId,
      kioskId,
      kioskLabelOverride: `KT · ${opLabel}`,
      storeIdOverride: storeId,
      workDate: oa.workDate,
      shiftId,
      shiftName,
      expectedStartTime: oa.expectedStartTime || times.startTime,
      expectedEndTime: oa.expectedEndTime || times.endTime,
      lateGraceMinutes: 10,
    });
  }

  const byStaff = new Map<string, MonthlyPunctualityStaffRow>();
  const byKiosk = new Map<string, MonthlyPunctualityKioskSummary>();

  const ensureStaffRow = (userId: string): MonthlyPunctualityStaffRow => {
    const existing = byStaff.get(userId);
    if (existing) return existing;
    const staff = userMap.get(userId);
    const store = staff?.storeId ? storeMap.get(staff.storeId) : undefined;
    const created: MonthlyPunctualityStaffRow = {
      userId,
      staffCode: staff?.staffCode || '',
      staffName: staff?.internalName || userId,
      department: staff?.department || '',
      primaryStoreName: store ? `${store.code ? `${store.code} · ` : ''}${store.name}` : '—',
      scheduledFullMonthCount: 0,
      scheduledToDateCount: 0,
      checkedInCount: 0,
      completedCount: 0,
      onTimeCount: 0,
      lateCount: 0,
      totalLateMinutes: 0,
      earlyCheckoutCount: 0,
      gpsWarningCount: 0,
      missingCheckoutCount: 0,
      anomalyCount: 0,
      missedShiftCount: 0,
      workedMinutes: 0,
      punctualityRatePct: null,
      totalIssuesCount: 0,
      violations: [],
    };
    byStaff.set(userId, created);
    return created;
  };

  const ensureKioskSummary = (
    kioskId: string,
    storeIdOverride?: string
  ): MonthlyPunctualityKioskSummary => {
    const existing = byKiosk.get(kioskId);
    if (existing) return existing;
    const isOpening = kioskId.startsWith('opening_');
    const opening = isOpening ? openingMap.get(kioskId.slice('opening_'.length)) : undefined;
    const kiosk = kioskMap.get(kioskId);
    const resolvedStoreId = storeIdOverride ?? kiosk?.storeId ?? '';
    const store = resolvedStoreId ? storeMap.get(resolvedStoreId) : undefined;
    const created: MonthlyPunctualityKioskSummary = {
      kioskId,
      kioskCode: isOpening ? 'KT' : kiosk?.code || kioskId,
      kioskName: isOpening
        ? opening?.locationName || opening?.customerName || 'Điểm khai trương'
        : kiosk?.name || 'Quầy Takeaway',
      storeName: store ? store.name : isOpening ? 'Lịch khai trương' : 'Chưa gắn cửa hàng',
      scheduledToDateCount: 0,
      checkedInCount: 0,
      onTimeCount: 0,
      lateCount: 0,
      totalLateMinutes: 0,
      earlyCheckoutCount: 0,
      gpsWarningCount: 0,
      missingCheckoutCount: 0,
      missedShiftCount: 0,
      punctualityRatePct: null,
    };
    byKiosk.set(kioskId, created);
    return created;
  };

  for (const rec of records) {
    const row = ensureStaffRow(rec.userId);
    const kSum = ensureKioskSummary(rec.kioskId, rec.storeIdOverride);
    const kiosk = kioskMap.get(rec.kioskId);
    const kioskLabel =
      rec.kioskLabelOverride || (kiosk ? `${kiosk.code} · ${kiosk.name}` : rec.kioskId);
    const att = rec.attendance;
    const isPastDate = rec.workDate < todayYMD;
    const isToDate = rec.workDate <= todayYMD;

    row.scheduledFullMonthCount += 1;
    if (isToDate) {
      row.scheduledToDateCount += 1;
      kSum.scheduledToDateCount += 1;
    }

    const pushViolation = (
      kind: MonthlyPunctualityViolationKind,
      detail: string,
      lateMinutes = 0
    ) => {
      row.violations.push({
        id: `${kind}__${rec.shiftId}__${att?.id || 'noatt'}`,
        kind,
        workDate: rec.workDate,
        shiftId: rec.shiftId,
        attendanceId: att?.id,
        kioskId: rec.kioskId,
        kioskLabel,
        shiftName: rec.shiftName,
        expectedStartTime: rec.expectedStartTime,
        expectedEndTime: rec.expectedEndTime,
        checkInAt: att?.checkInAt || null,
        checkOutAt: att?.checkOutAt || null,
        lateMinutes,
        detail,
        shiftRef: rec.shift,
        attendanceRef: att,
      });
    };

    if (att?.checkInAt) {
      row.checkedInCount += 1;
      kSum.checkedInCount += 1;

      const lateMins = computeCheckInLateMinutes(
        rec.workDate,
        rec.expectedStartTime,
        att.checkInAt,
        rec.lateGraceMinutes
      );
      const isLate = att.checkInStatus === 'late' || lateMins > 0;
      if (isLate) {
        const effectiveLateMins = lateMins > 0 ? lateMins : Math.max(1, computeCheckInLateMinutes(rec.workDate, rec.expectedStartTime, att.checkInAt, 0));
        row.lateCount += 1;
        row.totalLateMinutes += effectiveLateMins;
        kSum.lateCount += 1;
        kSum.totalLateMinutes += effectiveLateMins;
        pushViolation(
          'late',
          effectiveLateMins > 0 ? `Đi muộn ${effectiveLateMins} phút` : 'Đi trễ giờ vào ca',
          effectiveLateMins
        );
      } else {
        row.onTimeCount += 1;
        kSum.onTimeCount += 1;
      }

      if (att.checkOutAt) {
        if (isValidCompletedAttendance(att.checkInAt, att.checkOutAt)) {
          row.completedCount += 1;
          row.workedMinutes += computeAttendanceWorkedMinutes(att.checkInAt, att.checkOutAt);
          if (att.checkOutStatus === 'early_checkout') {
            row.earlyCheckoutCount += 1;
            kSum.earlyCheckoutCount += 1;
            pushViolation('early_checkout', 'Ra ca sớm hơn giờ kết thúc');
          }
        } else {
          row.anomalyCount += 1;
          pushViolation('time_anomaly', 'Giờ check-out sớm hơn hoặc lỗi so với check-in');
        }
      } else if (isPastDate) {
        row.missingCheckoutCount += 1;
        kSum.missingCheckoutCount += 1;
        pushViolation('missing_checkout', 'Thiếu dữ liệu check-out');
      }

      if (att.checkInGpsWarning || att.checkOutGpsWarning) {
        row.gpsWarningCount += 1;
        kSum.gpsWarningCount += 1;
        const parts: string[] = [];
        if (att.checkInGpsWarning) {
          parts.push(
            att.checkInDistanceMeters != null
              ? `Vào ngoài bán kính (${Math.round(att.checkInDistanceMeters)}m)`
              : 'Vào thiếu GPS'
          );
        }
        if (att.checkOutGpsWarning) {
          parts.push(
            att.checkOutDistanceMeters != null
              ? `Ra ngoài bán kính (${Math.round(att.checkOutDistanceMeters)}m)`
              : 'Ra thiếu GPS'
          );
        }
        pushViolation('gps_warning', parts.join(' · '));
      }
    } else if (isPastDate) {
      row.missedShiftCount += 1;
      kSum.missedShiftCount += 1;
      pushViolation('missed_shift', 'Có lịch nhưng chưa ghi nhận check-in');
    }
  }

  let totalScheduledFullMonth = 0;
  let totalScheduledToDate = 0;
  let totalCheckedIn = 0;
  let totalCompleted = 0;
  let totalOnTime = 0;
  let totalLateCount = 0;
  let totalLateMinutes = 0;
  let totalEarlyCheckoutCount = 0;
  let totalGpsWarningCount = 0;
  let totalMissingCheckoutCount = 0;
  let totalAnomalyCount = 0;
  let totalMissedShiftCount = 0;
  let totalWorkedMinutes = 0;

  const rows = Array.from(byStaff.values())
    .map((r) => {
      r.punctualityRatePct =
        r.checkedInCount > 0 ? Math.round((r.onTimeCount / r.checkedInCount) * 1000) / 10 : null;
      r.totalIssuesCount =
        r.lateCount +
        r.earlyCheckoutCount +
        r.gpsWarningCount +
        r.missingCheckoutCount +
        r.anomalyCount +
        r.missedShiftCount;
      r.violations.sort((a, b) => b.workDate.localeCompare(a.workDate));

      totalScheduledFullMonth += r.scheduledFullMonthCount;
      totalScheduledToDate += r.scheduledToDateCount;
      totalCheckedIn += r.checkedInCount;
      totalCompleted += r.completedCount;
      totalOnTime += r.onTimeCount;
      totalLateCount += r.lateCount;
      totalLateMinutes += r.totalLateMinutes;
      totalEarlyCheckoutCount += r.earlyCheckoutCount;
      totalGpsWarningCount += r.gpsWarningCount;
      totalMissingCheckoutCount += r.missingCheckoutCount;
      totalAnomalyCount += r.anomalyCount;
      totalMissedShiftCount += r.missedShiftCount;
      totalWorkedMinutes += r.workedMinutes;
      return r;
    })
    .sort((a, b) => {
      if (b.totalIssuesCount !== a.totalIssuesCount) {
        return b.totalIssuesCount - a.totalIssuesCount;
      }
      if (b.totalLateMinutes !== a.totalLateMinutes) {
        return b.totalLateMinutes - a.totalLateMinutes;
      }
      return a.staffName.localeCompare(b.staffName, 'vi');
    });

  const kioskSummaries = Array.from(byKiosk.values())
    .map((k) => ({
      ...k,
      punctualityRatePct:
        k.checkedInCount > 0 ? Math.round((k.onTimeCount / k.checkedInCount) * 1000) / 10 : null,
    }))
    .sort((a, b) => a.kioskCode.localeCompare(b.kioskCode, 'vi'));

  const overallPunctualityRatePct =
    totalCheckedIn > 0 ? Math.round((totalOnTime / totalCheckedIn) * 1000) / 10 : null;

  return {
    monthYM: params.monthYM,
    staffCount: rows.length,
    totalScheduledFullMonth,
    totalScheduledToDate,
    totalCheckedIn,
    totalCompleted,
    totalOnTime,
    totalLateCount,
    totalLateMinutes,
    totalEarlyCheckoutCount,
    totalGpsWarningCount,
    totalMissingCheckoutCount,
    totalAnomalyCount,
    totalMissedShiftCount,
    totalWorkedMinutes,
    overallPunctualityRatePct,
    rows,
    kioskSummaries,
  };
}

export function computeKioskShiftEndMs(shift: Pick<KioskShift, 'workDate' | 'startTime' | 'endTime'>): number {
  const startMs = timeMinutesOnDateMs(shift.workDate, shift.startTime);
  let endMs = timeMinutesOnDateMs(shift.workDate, shift.endTime);
  if (endMs <= startMs) {
    endMs += 24 * 60 * 60 * 1000;
  }
  return endMs;
}

export function isKioskShiftEligibleForSwap(params: {
  shift: KioskShift;
  attendances: KioskAttendance[];
  activeSwaps: KioskShiftSwapRequest[];
  nowMs?: number;
}): { eligible: boolean; reason?: string } {
  const { shift } = params;
  if (shift.status !== 'scheduled') {
    return { eligible: false, reason: 'Ca làm đã bị hủy.' };
  }
  if (params.attendances.some((a) => a.shiftId === shift.id)) {
    return { eligible: false, reason: 'Ca làm đã phát sinh chấm công.' };
  }
  const existingSwap = params.activeSwaps.find(
    (sw) =>
      (sw.status === 'pending_peer' || sw.status === 'pending_manager') &&
      (sw.sourceShiftId === shift.id || sw.targetShiftId === shift.id)
  );
  if (existingSwap) {
    return { eligible: false, reason: 'Ca này đang có phiếu đổi/thay ca chờ xử lý.' };
  }
  const nowMs = params.nowMs ?? Date.now();
  if (computeKioskShiftEndMs(shift) <= nowMs) {
    return { eligible: false, reason: 'Ca làm đã kết thúc.' };
  }
  return { eligible: true };
}

export function checkUserAvailabilityForShift(params: {
  userId: string;
  targetShift: Pick<KioskShift, 'id' | 'kioskId' | 'workDate' | 'startTime' | 'endTime' | 'shiftName'>;
  shifts: KioskShift[];
  dayOffs: StaffDayOff[];
  kiosks: TakeawayKiosk[];
  ignoreShiftIds?: string[];
}): { available: boolean; reason?: string } {
  const ignoreSet = new Set(params.ignoreShiftIds || []);
  const kioskMap = new Map(params.kiosks.map((k) => [k.id, k]));

  for (const s of params.shifts) {
    if (s.status !== 'scheduled') continue;
    if (s.userId !== params.userId) continue;
    if (ignoreSet.has(s.id)) continue;
    if (s.workDate !== params.targetShift.workDate) continue;
    if (shiftTimeRangesOverlap(s.startTime, s.endTime, params.targetShift.startTime, params.targetShift.endTime)) {
      const kName = kioskMap.get(s.kioskId)?.name || s.kioskId;
      return {
        available: false,
        reason: `Trùng ca "${s.shiftName}" (${s.startTime}–${s.endTime}) tại ${kName}`,
      };
    }
  }

  const approxSession = workSessionFromTimeRange(
    params.targetShift.startTime,
    params.targetShift.endTime
  );
  for (const off of params.dayOffs) {
    if (off.userId !== params.userId) continue;
    if (off.workDate !== params.targetShift.workDate) continue;
    if (sessionsOverlap(off.session, approxSession)) {
      return {
        available: false,
        reason: `Đã báo lịch off (${sessionLabel(off.session)}) ngày ${formatDisplayDate(off.workDate)}`,
      };
    }
  }

  return { available: true };
}

export interface EligibleShiftSwapPeer {
  peer: UserProfile;
  canGiveAway: boolean;
  giveAwayBlockReason?: string;
  twoWayShifts: KioskShift[];
}

export function findEligibleShiftSwapPeers(params: {
  sourceShift: KioskShift;
  requester: UserProfile;
  users: UserProfile[];
  kiosks: TakeawayKiosk[];
  shifts: KioskShift[];
  attendances: KioskAttendance[];
  dayOffs: StaffDayOff[];
  activeSwaps: KioskShiftSwapRequest[];
  nowMs?: number;
}): EligibleShiftSwapPeer[] {
  const nowMs = params.nowMs ?? Date.now();
  const kioskMap = new Map(params.kiosks.map((k) => [k.id, k]));
  const sourceKiosk = kioskMap.get(params.sourceShift.kioskId);
  const sourceStoreId = sourceKiosk?.storeId || '';
  const attendanceShiftIds = new Set(params.attendances.map((a) => a.shiftId));
  const lockedSwapShiftIds = new Set<string>();
  for (const sw of params.activeSwaps) {
    if (sw.status === 'pending_peer' || sw.status === 'pending_manager') {
      lockedSwapShiftIds.add(sw.sourceShiftId);
      if (sw.targetShiftId) lockedSwapShiftIds.add(sw.targetShiftId);
    }
  }

  const candidates: EligibleShiftSwapPeer[] = [];
  for (const peer of params.users) {
    if (
      !canUsersSwapInSameScope({
        sourceKioskId: params.sourceShift.kioskId,
        sourceStoreId,
        requester: params.requester,
        peer,
        kiosks: params.kiosks,
      })
    ) {
      continue;
    }

    const giveAwayCheck = checkUserAvailabilityForShift({
      userId: peer.id,
      targetShift: params.sourceShift,
      shifts: params.shifts,
      dayOffs: params.dayOffs,
      kiosks: params.kiosks,
    });

    const peerFutureShifts = params.shifts
      .filter((s) => {
        if (s.status !== 'scheduled' || s.userId !== peer.id) return false;
        if (s.id === params.sourceShift.id) return false;
        if (attendanceShiftIds.has(s.id) || lockedSwapShiftIds.has(s.id)) return false;
        if (computeKioskShiftEndMs(s) <= nowMs) return false;
        const tKiosk = kioskMap.get(s.kioskId);
        // If target shift is in another store, ensure requester also matches scope or same store
        if (sourceStoreId && tKiosk?.storeId && tKiosk.storeId !== sourceStoreId) {
          const reqStores = resolveEffectiveUserStoreIds({
            assignedStoreIds: params.requester.assignedStoreIds,
            storeId: params.requester.storeId,
          });
          if (!reqStores.includes(tKiosk.storeId)) return false;
        }
        // Peer can take sourceShift once s is swapped away
        const peerTakesSource = checkUserAvailabilityForShift({
          userId: peer.id,
          targetShift: params.sourceShift,
          shifts: params.shifts,
          dayOffs: params.dayOffs,
          kiosks: params.kiosks,
          ignoreShiftIds: [s.id],
        });
        if (!peerTakesSource.available) return false;
        // Requester can take s once sourceShift is swapped away
        const requesterTakesTarget = checkUserAvailabilityForShift({
          userId: params.requester.id,
          targetShift: s,
          shifts: params.shifts,
          dayOffs: params.dayOffs,
          kiosks: params.kiosks,
          ignoreShiftIds: [params.sourceShift.id],
        });
        return requesterTakesTarget.available;
      })
      .sort((a, b) => a.workDate.localeCompare(b.workDate) || a.startTime.localeCompare(b.startTime));

    candidates.push({
      peer,
      canGiveAway: giveAwayCheck.available,
      ...(giveAwayCheck.reason ? { giveAwayBlockReason: giveAwayCheck.reason } : {}),
      twoWayShifts: peerFutureShifts,
    });
  }

  return candidates.sort((a, b) => {
    const aScore = (a.canGiveAway ? 0 : 1) + (a.twoWayShifts.length > 0 ? 0 : 1);
    const bScore = (b.canGiveAway ? 0 : 1) + (b.twoWayShifts.length > 0 ? 0 : 1);
    if (aScore !== bScore) return aScore - bScore;
    return a.peer.internalName.localeCompare(b.peer.internalName, 'vi');
  });
}

export function evaluateSwapExecutionFeasibility(params: {
  swap: Pick<
    KioskShiftSwapRequest,
    'swapMode' | 'sourceShiftId' | 'targetShiftId' | 'requesterUserId' | 'targetUserId'
  >;
  sourceShift?: KioskShift | null;
  targetShift?: KioskShift | null;
  shifts: KioskShift[];
  attendances: KioskAttendance[];
  dayOffs: StaffDayOff[];
  kiosks: TakeawayKiosk[];
}): { valid: boolean; reason?: string } {
  const { swap, sourceShift, targetShift } = params;
  if (!sourceShift || sourceShift.status !== 'scheduled') {
    return { valid: false, reason: 'Ca gốc đã bị hủy hoặc không còn tồn tại.' };
  }
  if (sourceShift.userId !== swap.requesterUserId) {
    return { valid: false, reason: 'Ca gốc đã thay đổi người phụ trách trước đó.' };
  }
  if (params.attendances.some((a) => a.shiftId === sourceShift.id)) {
    return { valid: false, reason: 'Ca gốc đã phát sinh chấm công nên không thể hoán đổi.' };
  }

  if (swap.swapMode === 'two_way_swap') {
    if (!swap.targetShiftId || !targetShift || targetShift.status !== 'scheduled') {
      return { valid: false, reason: 'Ca đối ứng của đồng nghiệp đã bị hủy hoặc không còn tồn tại.' };
    }
    if (targetShift.userId !== swap.targetUserId) {
      return { valid: false, reason: 'Ca đối ứng đã thay đổi người phụ trách trước đó.' };
    }
    if (params.attendances.some((a) => a.shiftId === targetShift.id)) {
      return { valid: false, reason: 'Ca đối ứng đã phát sinh chấm công nên không thể hoán đổi.' };
    }
  }

  const ignoreIds = [sourceShift.id, ...(targetShift ? [targetShift.id] : [])];
  const peerCheck = checkUserAvailabilityForShift({
    userId: swap.targetUserId,
    targetShift: sourceShift,
    shifts: params.shifts,
    dayOffs: params.dayOffs,
    kiosks: params.kiosks,
    ignoreShiftIds: ignoreIds,
  });
  if (!peerCheck.available) {
    return { valid: false, reason: `Người nhận ca bị trùng lịch: ${peerCheck.reason}` };
  }

  if (swap.swapMode === 'two_way_swap' && targetShift) {
    const reqCheck = checkUserAvailabilityForShift({
      userId: swap.requesterUserId,
      targetShift,
      shifts: params.shifts,
      dayOffs: params.dayOffs,
      kiosks: params.kiosks,
      ignoreShiftIds: ignoreIds,
    });
    if (!reqCheck.available) {
      return { valid: false, reason: `Người gửi đề nghị bị trùng lịch nhận ca đổi: ${reqCheck.reason}` };
    }
  }

  return { valid: true };
}



