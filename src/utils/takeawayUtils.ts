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
  OpeningEvent,
  SalaryAdvanceStatus,
  StaffDayOff,
  TakeawayKiosk,
  TakeawayShiftTemplate,
  TakeawayStore,
  UserProfile,
  UserRole,
} from '../shared/types';
import {
  hasGlobalTakeawayAccessRole,
  normalizeUserRole,
  resolveEffectiveUserStoreIds,
} from '../lib/firestoreValidation';
import { sortStoresList, sortTakeawayKiosksList } from '../lib/firestoreSyncMappers';
import { getOpeningEffectiveDates, sessionsOverlap, sessionLabel } from './scheduleUtils';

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
}): GpsRadiusEvaluation {
  const radius = Math.max(10, Math.round(params.radiusMeters || 150));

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
    warningMessage: `Bạn đang cách quầy ${distance}m, vượt bán kính ${radius}m cho phép.`,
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

export function canUserManageKiosk(
  role: UserRole | 'manager' | string,
  assignedKioskIds: string[] | undefined,
  kioskId: string,
  assignedStoreIds?: string[] | undefined,
  kioskStoreId?: string | undefined
): boolean {
  const normalized = normalizeUserRole(role);
  if (hasGlobalTakeawayAccessRole(normalized)) return true;
  if (normalized === 'chain_manager' || normalized === 'store_manager') {
    if (kioskStoreId && Array.isArray(assignedStoreIds) && assignedStoreIds.includes(kioskStoreId)) {
      return true;
    }
    return Array.isArray(assignedKioskIds) && assignedKioskIds.includes(kioskId);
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
  if (normalized === 'chain_manager' || normalized === 'store_manager') {
    const allowedKiosks = new Set(assignedKioskIds || []);
    const allowedStores = new Set(assignedStoreIds || []);
    return kiosks.filter(
      (k) =>
        (Boolean(k.storeId) && allowedStores.has(String(k.storeId))) ||
        allowedKiosks.has(k.id)
    );
  }
  return kiosks;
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

function workSessionFromTimeRange(startTime: string, endTime: string): 'morning' | 'afternoon' | 'evening' | 'full_day' {
  const s = parseTimeToMinutes(startTime);
  const e = parseTimeToMinutes(endTime);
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

  // 2. Active Grand Opening assignments
  for (const a of params.assignments) {
    if (a.confirmationStatus === 'busy') continue;
    if (!userSet.has(a.userId) || !dateSet.has(a.workDate)) continue;
    const op = openingMap.get(a.openingId);
    if (!op || op.status !== 'active') continue;
    const opDates = getOpeningEffectiveDates(
      op,
      params.assignments.filter((x) => x.openingId === op.id)
    );
    if (!opDates.includes(a.workDate)) continue;
    if (sessionsOverlap(a.session, approxSession)) {
      warnings.push({
        userId: a.userId,
        userName: userMap.get(a.userId)?.internalName || a.userId,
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
  return type === 'unscheduled_shift' ? 'Ca làm phát sinh' : 'Ca đã xếp lịch';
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

