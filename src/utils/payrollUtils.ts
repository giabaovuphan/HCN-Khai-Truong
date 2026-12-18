import type {
  Assignment,
  KioskAttendance,
  KioskShift,
  OfficialPayslipLineItem,
  OfficialPayslipShiftSummary,
  OpeningAttendance,
  OpeningEvent,
  OvertimeMultiplier,
  OvertimeRequest,
  PayrollAdjustmentEntry,
  PayrollPeriod,
  PayrollSalaryUnitType,
  PayrollShiftRateSlot,
  PayrollStandardDaysConfig,
  SalaryAdvanceRequest,
  StaffPayrollRateConfig,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
  UserRole,
} from '../shared/types';
import {
  buildOfficialPayslipKey,
  buildPayrollPeriodKey,
  canActorViewStaffPayroll,
  computeDefaultStandardWorkDaysForMonth,
  doesPayrollEntryApplyToMonth,
  extractStoreIdFromUnitLocationId,
  getOpeningSessionTimes,
  normalizePayrollPeriodStoreId,
  resolveEffectiveUserStoreIds,
  resolveStoreIdForLocation,
  sanitizeHourlyRateVnd,
  sanitizeOvertimeMultiplier,
  sanitizePayrollShiftRates,
} from '../lib/firestoreValidation';
import { sessionLabel } from './scheduleUtils';
import {
  computeOfficialClampedWorkedMinutes,
  parseTimeToMinutes,
  timeMinutesOnDateMs,
} from './takeawayUtils';

export interface ShiftPayResolution {
  shiftId: string;
  userId: string;
  kioskId: string;
  workDate: string;
  shiftName: string;
  startTime: string;
  endTime: string;
  plannedHours: number;
  workedHours: number;
  hasCheckedIn: boolean;
  hasCheckedOut: boolean;
  hasTimeAnomaly?: boolean;
  unitType: PayrollSalaryUnitType;
  rateAmount: number;
  matchedSlotName: string;
  isConfigured: boolean;
  projectedPayVnd: number;
  accruedToNowPayVnd: number;
  overtimeMinutes: number;
  overtimeMultiplier?: OvertimeMultiplier;
  overtimePayVnd: number;
}

export interface DailyPayrollSummary {
  workDate: string;
  projectedTotalVnd: number;
  accruedToNowTotalVnd: number;
  overtimeMinutesTotal: number;
  overtimePayTotalVnd: number;
  shiftCount: number;
  checkedInShiftCount: number;
  staffCount: number;
  unconfiguredShiftCount: number;
  shiftItems: ShiftPayResolution[];
}

export interface EstimatedPayrollRow {
  user: UserProfile;
  role: UserRole;
  storeIds: string[];
  primaryStoreName: string;
  standardDays: number;
  standardDaysSourceLabel: string;
  hasRateConfigured: boolean;
  hourlyRateVnd: number;
  shiftRateSlots: PayrollShiftRateSlot[];
  scheduledShiftCount: number;
  workedShiftCount: number;
  plannedHoursTotal: number;
  workedHoursTotal: number;
  workedShiftPayVnd: number;
  projectedShiftPayVnd: number;
  overtimeMinutesTotal: number;
  overtimePayVnd: number;
  allowancesVnd: number;
  bonusesVnd: number;
  deductionsVnd: number;
  advancesVnd: number;
  estimatedNetToDateVnd: number;
  projectedMonthlyNetVnd: number;
  shiftDetails: ShiftPayResolution[];
  activeAllowances: PayrollAdjustmentEntry[];
  activeBonuses: PayrollAdjustmentEntry[];
  activeDeductions: PayrollAdjustmentEntry[];
  approvedAdvances: SalaryAdvanceRequest[];
  anomalyShiftCount?: number;
  isCrossStoreCover?: boolean;
  isMultiStoreSharedAdjustments?: boolean;
}

export interface EstimatedPayrollSummary {
  targetMonth: string;
  staffCount: number;
  configuredStaffCount: number;
  unconfiguredStaffCount: number;
  totalWorkedShiftPayVnd: number;
  totalProjectedShiftPayVnd: number;
  totalOvertimeMinutes: number;
  totalOvertimePayVnd: number;
  totalAllowancesVnd: number;
  totalBonusesVnd: number;
  totalDeductionsVnd: number;
  totalAdvancesVnd: number;
  totalEstimatedNetToDateVnd: number;
  totalProjectedMonthlyNetVnd: number;
  rows: EstimatedPayrollRow[];
}

function normalizeTextKey(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ');
}

export function computePlannedShiftDurationHours(startTime: string, endTime: string): number {
  const startMins = parseTimeToMinutes(startTime);
  let endMins = parseTimeToMinutes(endTime);
  if (endMins <= startMins) {
    endMins += 24 * 60;
  }
  const diffMins = Math.max(0, endMins - startMins);
  return Math.round((diffMins / 60) * 100) / 100;
}

export function resolveStandardDaysForStores(params: {
  storeIds: string[];
  targetMonth: string;
  standardDaysConfigs: PayrollStandardDaysConfig[];
  storeNameMap: Map<string, string>;
}): { days: number; sourceLabel: string } {
  const [yStr, mStr] = (params.targetMonth || '').split('-');
  const now = new Date();
  const year = Number(yStr) || now.getFullYear();
  const month = Math.min(12, Math.max(1, Number(mStr) || now.getMonth() + 1));
  const mKey = String(month).padStart(2, '0');

  const storeConfig = params.storeIds
    .map((sId) =>
      params.standardDaysConfigs.find((cfg) => cfg.scopeKey === sId && cfg.year === year)
    )
    .find(Boolean);

  const globalConfig = params.standardDaysConfigs.find(
    (cfg) => cfg.scopeKey === 'global' && cfg.year === year
  );

  const chosen = storeConfig || globalConfig;
  const configuredDays = chosen?.months?.[mKey];
  if (typeof configuredDays === 'number' && configuredDays >= 1) {
    return {
      days: configuredDays,
      sourceLabel: storeConfig
        ? `Theo đơn vị (${params.storeNameMap.get(storeConfig.scopeKey) || storeConfig.scopeKey})`
        : 'Theo chuẩn toàn chuỗi',
    };
  }

  return {
    days: computeDefaultStandardWorkDaysForMonth(year, month),
    sourceLabel: 'Mặc định (trừ Chủ nhật)',
  };
}

export function resolveMatchingShiftRateSlot(
  rateConfig: StaffPayrollRateConfig | undefined,
  shiftName: string,
  dayShiftIndex: number = 0,
  shiftCatalogId?: string
): {
  slot: PayrollShiftRateSlot;
  amount: number;
  unitType: PayrollSalaryUnitType;
  isConfigured: boolean;
} {
  const slots = sanitizePayrollShiftRates(rateConfig?.shiftRates);
  const configuredSlots = slots.filter((s) => Number(s.amount) > 0);
  const hourlyFallback = sanitizeHourlyRateVnd(rateConfig?.hourlyRateVnd);
  const targetKey = normalizeTextKey(shiftName);
  const cleanCatalogId = String(shiftCatalogId || '').trim();

  if (configuredSlots.length === 0) {
    if (hourlyFallback > 0) {
      return {
        slot: {
          slotIndex: 1,
          shiftName: 'Lương giờ',
          unitType: 'per_hour',
          amount: hourlyFallback,
        },
        amount: hourlyFallback,
        unitType: 'per_hour',
        isConfigured: true,
      };
    }
    const fallbackSlot = slots[Math.min(Math.max(0, dayShiftIndex), slots.length - 1)] || slots[0];
    return {
      slot: fallbackSlot,
      amount: 0,
      unitType: fallbackSlot.unitType,
      isConfigured: false,
    };
  }

  // 0. Exact shiftCatalogId match (dynamic official shifts from Danh mục Ca)
  if (cleanCatalogId) {
    const byCatalog = configuredSlots.find(
      (s) => s.shiftCatalogId && s.shiftCatalogId === cleanCatalogId
    );
    if (byCatalog) {
      return {
        slot: byCatalog,
        amount: byCatalog.amount,
        unitType: byCatalog.unitType,
        isConfigured: true,
      };
    }
  }

  // 1. Exact slot name match
  const exact = configuredSlots.find((s) => normalizeTextKey(s.shiftName) === targetKey);
  if (exact) {
    return { slot: exact, amount: exact.amount, unitType: exact.unitType, isConfigured: true };
  }

  // 2. Partial inclusion match (e.g. "Ca Sáng 06:00" <-> "Ca Sáng")
  const partial = configuredSlots.find((s) => {
    const k = normalizeTextKey(s.shiftName);
    return Boolean(k && targetKey && (targetKey.includes(k) || k.includes(targetKey)));
  });
  if (partial) {
    return { slot: partial, amount: partial.amount, unitType: partial.unitType, isConfigured: true };
  }

  // 3. Semantic time-of-day hints
  const hintIndex = targetKey.includes('sang')
    ? 0
    : targetKey.includes('chieu')
    ? 1
    : targetKey.includes('toi') || targetKey.includes('dem')
    ? 2
    : Math.min(Math.max(0, dayShiftIndex), Math.max(0, slots.length - 1));

  const byHint = slots[hintIndex];
  if (byHint && byHint.amount > 0) {
    return { slot: byHint, amount: byHint.amount, unitType: byHint.unitType, isConfigured: true };
  }

  // 4. Standalone hourlyRateVnd fallback before falling back to an unrelated shift slot
  if (hourlyFallback > 0) {
    return {
      slot: {
        slotIndex: 1,
        shiftName: 'Lương giờ',
        unitType: 'per_hour',
        amount: hourlyFallback,
      },
      amount: hourlyFallback,
      unitType: 'per_hour',
      isConfigured: true,
    };
  }

  // 5. First configured slot
  const first = configuredSlots[0];
  return { slot: first, amount: first.amount, unitType: first.unitType, isConfigured: true };
}

export function calculateShiftEstimatedPay(params: {
  shift: KioskShift;
  attendance?: KioskAttendance;
  rateConfig?: StaffPayrollRateConfig;
  approvedOvertime?: OvertimeRequest;
  dayShiftIndex?: number;
  nowMs?: number;
  todayYMD?: string;
}): ShiftPayResolution {
  const { shift, attendance, rateConfig, approvedOvertime, dayShiftIndex = 0 } = params;
  const nowMs = params.nowMs ?? Date.now();
  const nowDt = new Date(nowMs);
  const todayYMD =
    params.todayYMD ||
    `${nowDt.getFullYear()}-${String(nowDt.getMonth() + 1).padStart(2, '0')}-${String(
      nowDt.getDate()
    ).padStart(2, '0')}`;

  const matched = resolveMatchingShiftRateSlot(
    rateConfig,
    shift.shiftName,
    dayShiftIndex,
    shift.shiftTemplateId
  );
  const plannedHours = computePlannedShiftDurationHours(shift.startTime, shift.endTime);

  const projectedPayVnd = !matched.isConfigured
    ? 0
    : matched.unitType === 'per_hour'
    ? Math.round(plannedHours * matched.amount)
    : Math.round(matched.amount);

  const hasCheckedIn = Boolean(attendance?.checkInAt);
  const hasCheckedOut = Boolean(attendance?.checkOutAt);

  let workedHours = 0;
  let accruedToNowPayVnd = 0;
  let hasTimeAnomaly = false;
  let overtimeMinutes = 0;
  let overtimeMultiplier: OvertimeMultiplier | undefined;
  let overtimePayVnd = 0;

  if (hasCheckedIn && attendance?.checkInAt) {
    const startMs = timeMinutesOnDateMs(shift.workDate, shift.startTime);
    let endMs = timeMinutesOnDateMs(shift.workDate, shift.endTime);
    if (parseTimeToMinutes(shift.endTime) <= parseTimeToMinutes(shift.startTime)) {
      endMs += 24 * 60 * 60 * 1000;
    }

    const checkInMs = new Date(attendance.checkInAt).getTime();
    if (hasCheckedOut && attendance.checkOutAt) {
      const checkOutMs = new Date(attendance.checkOutAt).getTime();
      if (Number.isFinite(checkInMs) && Number.isFinite(checkOutMs) && checkOutMs >= checkInMs) {
        const rawWorkedMinutes = Math.round((checkOutMs - checkInMs) / 60_000);
        const rawWorkedHours = Math.round((rawWorkedMinutes / 60) * 100) / 100;
        const clampedMinutes = computeOfficialClampedWorkedMinutes({
          workDate: shift.workDate,
          expectedStartTime: attendance.expectedStartTime || shift.startTime,
          expectedEndTime: attendance.expectedEndTime || shift.endTime,
          checkInAt: attendance.checkInAt,
          checkOutAt: attendance.checkOutAt,
        });
        const clampedWorkedHours = Math.round((clampedMinutes / 60) * 100) / 100;
        workedHours = rawWorkedHours;

        const approvedOtMins =
          approvedOvertime &&
          approvedOvertime.status === 'approved' &&
          Number(approvedOvertime.approvedMinutes) > 0
            ? Math.max(0, Math.round(approvedOvertime.approvedMinutes || 0))
            : 0;

        if (matched.isConfigured) {
          // For per_hour staff, base pay uses official clamped minutes inside [expectedStart, expectedEnd]
          // so early/late extra minutes are NEVER double-counted when proposed/approved as OT.
          // If an attendance has 0 overlap with local expected bounds (e.g. UTC-offset test data or rescheduled shift),
          // fall back to raw worked minutes minus any approved OT minutes.
          const effectiveBaseHourlyHours =
            matched.unitType === 'per_hour'
              ? clampedMinutes > 0
                ? clampedWorkedHours
                : Math.round((Math.max(0, rawWorkedMinutes - approvedOtMins) / 60) * 100) / 100
              : workedHours;
          accruedToNowPayVnd =
            matched.unitType === 'per_hour'
              ? Math.round(effectiveBaseHourlyHours * matched.amount)
              : Math.round(matched.amount);
        }

        // Approved overtime pay (single calculation, zero double-counting)
        if (
          approvedOvertime &&
          approvedOvertime.status === 'approved' &&
          Number(approvedOvertime.approvedMinutes) > 0
        ) {
          const appMins = Math.max(0, Math.round(approvedOvertime.approvedMinutes || 0));
          const mult = sanitizeOvertimeMultiplier(approvedOvertime.multiplier);
          overtimeMinutes = appMins;
          overtimeMultiplier = mult;
          const standaloneHourly = sanitizeHourlyRateVnd(rateConfig?.hourlyRateVnd);
          const baseHourlyForOt =
            matched.unitType === 'per_hour'
              ? matched.amount
              : standaloneHourly > 0
              ? standaloneHourly
              : plannedHours > 0
              ? matched.amount / plannedHours
              : 0;
          if (baseHourlyForOt > 0 && appMins > 0) {
            overtimePayVnd = Math.round((appMins / 60) * baseHourlyForOt * mult);
          }
        }
      } else {
        // Corrupted or inverted timestamps (check-out earlier than check-in): hold pay at 0 for manager review
        workedHours = 0;
        accruedToNowPayVnd = 0;
        hasTimeAnomaly = true;
      }
    } else {
      // Currently checked in and not checked out yet
      const effectiveCapMs =
        shift.workDate < todayYMD
          ? endMs
          : Math.min(Math.max(nowMs, checkInMs), Math.max(endMs, checkInMs));
      const elapsedHours = Number.isFinite(checkInMs)
        ? Math.max(0, (effectiveCapMs - checkInMs) / 3_600_000)
        : 0;
      workedHours = Math.round(elapsedHours * 100) / 100;

      if (matched.isConfigured) {
        if (matched.unitType === 'per_hour') {
          accruedToNowPayVnd = Math.round(workedHours * matched.amount);
        } else {
          // Per-shift: accrue linearly by planned duration progress while shift is active, 100% once shift end passes
          const plannedDurationMs = Math.max(1, endMs - startMs);
          const ratio =
            shift.workDate < todayYMD || nowMs >= endMs
              ? 1
              : Math.min(1, Math.max(0, (nowMs - Math.min(checkInMs, startMs)) / plannedDurationMs));
          accruedToNowPayVnd = Math.round(matched.amount * ratio);
        }
      }
    }
  }

  return {
    shiftId: shift.id,
    userId: shift.userId,
    kioskId: shift.kioskId,
    workDate: shift.workDate,
    shiftName: shift.shiftName,
    startTime: shift.startTime,
    endTime: shift.endTime,
    plannedHours,
    workedHours,
    hasCheckedIn,
    hasCheckedOut,
    hasTimeAnomaly,
    unitType: matched.unitType,
    rateAmount: matched.amount,
    matchedSlotName: matched.slot.shiftName || `Ca ${matched.slot.slotIndex}`,
    isConfigured: matched.isConfigured,
    projectedPayVnd,
    accruedToNowPayVnd,
    overtimeMinutes,
    ...(overtimeMultiplier ? { overtimeMultiplier } : {}),
    overtimePayVnd,
  };
}

function toOpeningKioskAttendance(
  oa: OpeningAttendance,
  kioskId: string,
  shiftId: string,
  fallbackShiftName: string,
  fallbackStart: string,
  fallbackEnd: string
): KioskAttendance {
  return {
    id: oa.id,
    kioskId,
    shiftId,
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
  };
}

export function buildOpeningPayrollEntities(params: {
  openings?: OpeningEvent[];
  assignments?: Assignment[];
  openingAttendances?: OpeningAttendance[];
  users: UserProfile[];
}): {
  openingShifts: KioskShift[];
  openingAttendancesAsKiosk: KioskAttendance[];
  openingShiftStoreMap: Map<string, string>;
  openingNameMap: Map<string, string>;
} {
  const openings = params.openings || [];
  const assignments = params.assignments || [];
  const openingAttendances = params.openingAttendances || [];
  const userMap = new Map(params.users.map((u) => [u.id, u]));
  const openingMap = new Map(openings.map((o) => [o.id, o]));
  const oaByAssignmentId = new Map(openingAttendances.map((a) => [a.assignmentId, a]));

  const openingNameMap = new Map<string, string>();
  for (const op of openings) {
    const label = op.locationName || op.customerName || op.id;
    openingNameMap.set(`opening_${op.id}`, `Khai trương · ${label}`);
  }

  const openingShifts: KioskShift[] = [];
  const openingAttendancesAsKiosk: KioskAttendance[] = [];
  const openingShiftStoreMap = new Map<string, string>();
  const addedShiftIds = new Set<string>();

  for (const asg of assignments) {
    if (asg.confirmationStatus === 'busy') continue;
    const op = openingMap.get(asg.openingId);
    if (!op || op.status !== 'active') continue;
    const oa = oaByAssignmentId.get(asg.id);
    const staff = userMap.get(asg.userId);
    const resolvedStoreId =
      oa?.storeId ||
      (staff
        ? resolveEffectiveUserStoreIds({
            assignedStoreIds: staff.assignedStoreIds,
            storeId: staff.storeId,
          })[0] || ''
        : '');

    const shiftId = `oa_shift_${asg.id}`;
    const kioskId = `opening_${op.id}`;
    const times = getOpeningSessionTimes(asg.session);
    const shiftName = oa?.shiftName || `Khai trương · ${sessionLabel(asg.session)}`;

    addedShiftIds.add(shiftId);
    openingShiftStoreMap.set(shiftId, resolvedStoreId);
    openingShifts.push({
      id: shiftId,
      kioskId,
      userId: asg.userId,
      workDate: asg.workDate,
      shiftTemplateId: `opening_${asg.session}`,
      shiftName,
      startTime: times.startTime,
      endTime: times.endTime,
      earlyCheckInMinutes: 30,
      lateGraceMinutes: 10,
      status: 'scheduled',
      notes: '',
      createdBy: op.createdBy || '',
      createdAt: op.createdAt,
      updatedAt: asg.updatedAt || op.updatedAt,
    });

    if (oa) {
      openingAttendancesAsKiosk.push(
        toOpeningKioskAttendance(oa, kioskId, shiftId, shiftName, times.startTime, times.endTime)
      );
    }
  }

  for (const oa of openingAttendances) {
    const shiftId = `oa_shift_${oa.assignmentId}`;
    if (addedShiftIds.has(shiftId)) continue;
    const op = openingMap.get(oa.openingId);
    if (op && op.status === 'cancelled') continue;
    const staff = userMap.get(oa.userId);
    const resolvedStoreId =
      oa.storeId ||
      (staff
        ? resolveEffectiveUserStoreIds({
            assignedStoreIds: staff.assignedStoreIds,
            storeId: staff.storeId,
          })[0] || ''
        : '');
    const kioskId = `opening_${oa.openingId}`;
    if (!openingNameMap.has(kioskId)) {
      const label = op ? op.locationName || op.customerName || op.id : oa.openingId;
      openingNameMap.set(kioskId, `Khai trương · ${label}`);
    }
    const times = getOpeningSessionTimes(oa.session);
    const shiftName = oa.shiftName || `Khai trương · ${sessionLabel(oa.session)}`;
    const startTime = oa.expectedStartTime || times.startTime;
    const endTime = oa.expectedEndTime || times.endTime;

    addedShiftIds.add(shiftId);
    openingShiftStoreMap.set(shiftId, resolvedStoreId);
    openingShifts.push({
      id: shiftId,
      kioskId,
      userId: oa.userId,
      workDate: oa.workDate,
      shiftTemplateId: `opening_${oa.session}`,
      shiftName,
      startTime,
      endTime,
      earlyCheckInMinutes: 30,
      lateGraceMinutes: 10,
      status: 'scheduled',
      notes: '',
      createdBy: '',
      createdAt: oa.createdAt,
      updatedAt: oa.updatedAt,
    });
    openingAttendancesAsKiosk.push(
      toOpeningKioskAttendance(oa, kioskId, shiftId, shiftName, startTime, endTime)
    );
  }

  return { openingShifts, openingAttendancesAsKiosk, openingShiftStoreMap, openingNameMap };
}

export function computeDailyPayrollSummary(params: {
  workDate: string;
  actorUserId: string;
  actorUid?: string;
  actorRole: UserRole;
  actorStoreId?: string;
  actorDepartment?: string;
  actorAssignedStoreIds?: string[];
  actorAssignedKioskIds?: string[];
  users: UserProfile[];
  kiosks: TakeawayKiosk[];
  shifts: KioskShift[];
  attendances: KioskAttendance[];
  overtimeRequests?: OvertimeRequest[];
  openings?: OpeningEvent[];
  assignments?: Assignment[];
  openingAttendances?: OpeningAttendance[];
  staffPayrollRates: StaffPayrollRateConfig[];
  storeFilter?: string;
  nowMs?: number;
}): DailyPayrollSummary {
  const userMap = new Map(params.users.map((u) => [u.id, u]));
  const { openingShifts, openingAttendancesAsKiosk, openingShiftStoreMap } =
    buildOpeningPayrollEntities({
      openings: params.openings,
      assignments: params.assignments,
      openingAttendances: params.openingAttendances,
      users: params.users,
    });
  const allShifts = [...params.shifts, ...openingShifts];
  const allAttendances = [...params.attendances, ...openingAttendancesAsKiosk];
  const attendanceByShift = new Map(allAttendances.map((a) => [a.shiftId, a]));
  const rateByUser = new Map(params.staffPayrollRates.map((r) => [r.userId, r]));
  const approvedOtByAttendance = new Map<string, OvertimeRequest>();
  const approvedOtByShift = new Map<string, OvertimeRequest>();
  for (const ot of params.overtimeRequests || []) {
    if (ot.status !== 'approved') continue;
    if (ot.attendanceId) approvedOtByAttendance.set(ot.attendanceId, ot);
    if (ot.shiftId) approvedOtByShift.set(ot.shiftId, ot);
  }

  const dayShifts = allShifts
    .filter((s) => {
      if (s.status !== 'scheduled' || s.workDate !== params.workDate) return false;
      const shiftStoreId =
        openingShiftStoreMap.get(s.id) ??
        s.storeId ??
        resolveStoreIdForLocation(s.kioskId, params.kiosks);
      if (
        params.storeFilter &&
        params.storeFilter !== 'all' &&
        shiftStoreId !== params.storeFilter
      ) {
        return false;
      }
      const targetUser = userMap.get(s.userId) || {
        id: s.userId,
        role: 'staff' as UserRole,
        storeId: shiftStoreId,
        assignedKioskIds: [s.kioskId],
      };
      return canActorViewStaffPayroll({
        actorUserId: params.actorUserId,
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        actorStoreId: params.actorStoreId,
        actorDepartment: params.actorDepartment,
        actorAssignedStoreIds: params.actorAssignedStoreIds,
        actorAssignedKioskIds: params.actorAssignedKioskIds,
        kiosks: params.kiosks,
        kioskStoreId: shiftStoreId || undefined,
        target: targetUser,
      });
    })
    .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.userId.localeCompare(b.userId));

  const userDayIndexMap = new Map<string, number>();
  let projectedTotalVnd = 0;
  let accruedToNowTotalVnd = 0;
  let overtimeMinutesTotal = 0;
  let overtimePayTotalVnd = 0;
  let checkedInShiftCount = 0;
  let unconfiguredShiftCount = 0;
  const staffSet = new Set<string>();
  const shiftItems: ShiftPayResolution[] = [];

  const nowDt = new Date(params.nowMs ?? Date.now());
  const realTodayYMD = `${nowDt.getFullYear()}-${String(nowDt.getMonth() + 1).padStart(2, '0')}-${String(
    nowDt.getDate()
  ).padStart(2, '0')}`;

  for (const shift of dayShifts) {
    const idx = userDayIndexMap.get(shift.userId) || 0;
    userDayIndexMap.set(shift.userId, idx + 1);
    const att = attendanceByShift.get(shift.id);
    const approvedOt =
      (att ? approvedOtByAttendance.get(att.id) : undefined) || approvedOtByShift.get(shift.id);

    const res = calculateShiftEstimatedPay({
      shift,
      attendance: att,
      rateConfig: rateByUser.get(shift.userId),
      approvedOvertime: approvedOt,
      dayShiftIndex: idx,
      nowMs: params.nowMs,
      todayYMD: realTodayYMD,
    });

    shiftItems.push(res);
    staffSet.add(shift.userId);
    projectedTotalVnd += res.projectedPayVnd + res.overtimePayVnd;
    accruedToNowTotalVnd += res.accruedToNowPayVnd + res.overtimePayVnd;
    overtimeMinutesTotal += res.overtimeMinutes;
    overtimePayTotalVnd += res.overtimePayVnd;
    if (res.hasCheckedIn) checkedInShiftCount += 1;
    if (!res.isConfigured) unconfiguredShiftCount += 1;
  }

  return {
    workDate: params.workDate,
    projectedTotalVnd,
    accruedToNowTotalVnd,
    overtimeMinutesTotal,
    overtimePayTotalVnd,
    shiftCount: shiftItems.length,
    checkedInShiftCount,
    staffCount: staffSet.size,
    unconfiguredShiftCount,
    shiftItems,
  };
}

export function computeMonthlyEstimatedPayroll(params: {
  targetMonth: string; // YYYY-MM
  actorUserId: string;
  actorUid?: string;
  actorRole: UserRole;
  actorStoreId?: string;
  actorDepartment?: string;
  actorAssignedStoreIds?: string[];
  actorAssignedKioskIds?: string[];
  users: UserProfile[];
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  shifts: KioskShift[];
  attendances: KioskAttendance[];
  overtimeRequests?: OvertimeRequest[];
  openings?: OpeningEvent[];
  assignments?: Assignment[];
  openingAttendances?: OpeningAttendance[];
  standardDaysConfigs: PayrollStandardDaysConfig[];
  staffPayrollRates: StaffPayrollRateConfig[];
  payrollEntries: PayrollAdjustmentEntry[];
  salaryAdvanceRequests: SalaryAdvanceRequest[];
  storeFilter?: string;
  roleFilter?: 'all' | UserRole;
  searchQuery?: string;
  nowMs?: number;
}): EstimatedPayrollSummary {
  const storeNameMap = new Map(params.stores.map((s) => [s.id, s.name]));
  const rateByUser = new Map(params.staffPayrollRates.map((r) => [r.userId, r]));
  const { openingShifts, openingAttendancesAsKiosk, openingShiftStoreMap } =
    buildOpeningPayrollEntities({
      openings: params.openings,
      assignments: params.assignments,
      openingAttendances: params.openingAttendances,
      users: params.users,
    });
  const allShifts = [...params.shifts, ...openingShifts];
  const allAttendances = [...params.attendances, ...openingAttendancesAsKiosk];
  const attendanceByShift = new Map(allAttendances.map((a) => [a.shiftId, a]));
  const approvedOtByAttendance = new Map<string, OvertimeRequest>();
  const approvedOtByShift = new Map<string, OvertimeRequest>();
  for (const ot of params.overtimeRequests || []) {
    if (ot.status !== 'approved') continue;
    if (ot.attendanceId) approvedOtByAttendance.set(ot.attendanceId, ot);
    if (ot.shiftId) approvedOtByShift.set(ot.shiftId, ot);
  }

  const hasUnassignedStoreFilter = params.storeFilter === '__unassigned__';
  const hasSpecificStoreFilter = Boolean(
    params.storeFilter && params.storeFilter !== 'all' && !hasUnassignedStoreFilter
  );

  // Track staff who worked at least one scheduled shift in the filtered store (or unassigned kiosk) during targetMonth
  const usersWithShiftInFilteredStore = new Set<string>();
  if (hasSpecificStoreFilter || hasUnassignedStoreFilter) {
    const monthPrefix = `${params.targetMonth}-`;
    for (const s of allShifts) {
      if (s.status !== 'scheduled' || !s.workDate.startsWith(monthPrefix)) continue;
      const kioskStoreId =
        openingShiftStoreMap.get(s.id) ??
        s.storeId ??
        resolveStoreIdForLocation(s.kioskId, params.kiosks);
      if (hasUnassignedStoreFilter && !kioskStoreId) {
        usersWithShiftInFilteredStore.add(s.userId);
      } else if (hasSpecificStoreFilter && kioskStoreId === params.storeFilter) {
        usersWithShiftInFilteredStore.add(s.userId);
      }
    }
  }

  const q = String(params.searchQuery || '').trim().toLowerCase();
  const visibleUsers = params.users.filter((u) => {
    if (!u.isActive) return false;
    const workedInFilteredStore = usersWithShiftInFilteredStore.has(u.id);
    if (
      !canActorViewStaffPayroll({
        actorUserId: params.actorUserId,
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        actorStoreId: params.actorStoreId,
        actorDepartment: params.actorDepartment,
        actorAssignedStoreIds: params.actorAssignedStoreIds,
        actorAssignedKioskIds: params.actorAssignedKioskIds,
        kiosks: params.kiosks,
        kioskStoreId:
          hasSpecificStoreFilter && workedInFilteredStore ? params.storeFilter : undefined,
        target: u,
      })
    ) {
      return false;
    }
    if (params.roleFilter && params.roleFilter !== 'all' && u.role !== params.roleFilter) {
      return false;
    }
    if (hasUnassignedStoreFilter) {
      const userStores = resolveEffectiveUserStoreIds({
        assignedStoreIds: u.assignedStoreIds,
        storeId: u.storeId,
      });
      if (userStores.length > 0 && !workedInFilteredStore) {
        return false;
      }
    } else if (hasSpecificStoreFilter) {
      const userStores = resolveEffectiveUserStoreIds({
        assignedStoreIds: u.assignedStoreIds,
        storeId: u.storeId,
      });
      if (!userStores.includes(params.storeFilter!) && !workedInFilteredStore) {
        return false;
      }
    }
    if (q) {
      const matchName = u.internalName.toLowerCase().includes(q);
      const matchCode = (u.staffCode || '').toLowerCase().includes(q);
      const matchUsername = u.username.toLowerCase().includes(q);
      if (!matchName && !matchCode && !matchUsername) return false;
    }
    return true;
  });

  const rows: EstimatedPayrollRow[] = [];
  let totalWorkedShiftPayVnd = 0;
  let totalProjectedShiftPayVnd = 0;
  let totalOvertimeMinutes = 0;
  let totalOvertimePayVnd = 0;
  let totalAllowancesVnd = 0;
  let totalBonusesVnd = 0;
  let totalDeductionsVnd = 0;
  let totalAdvancesVnd = 0;
  let totalEstimatedNetToDateVnd = 0;
  let totalProjectedMonthlyNetVnd = 0;
  let configuredStaffCount = 0;
  let unconfiguredStaffCount = 0;

  for (const user of visibleUsers) {
    const storeIds = resolveEffectiveUserStoreIds({
      assignedStoreIds: user.assignedStoreIds,
      storeId: user.storeId,
    });
    const primaryStoreName =
      storeIds
        .map((id) => storeNameMap.get(id))
        .filter(Boolean)
        .join(', ') ||
      user.department ||
      'Chưa gán đơn vị';

    const stdDays = resolveStandardDaysForStores({
      storeIds,
      targetMonth: params.targetMonth,
      standardDaysConfigs: params.standardDaysConfigs,
      storeNameMap,
    });

    const rateConfig = rateByUser.get(user.id);
    const shiftRateSlots = sanitizePayrollShiftRates(rateConfig?.shiftRates);
    const hourlyRateVnd = sanitizeHourlyRateVnd(rateConfig?.hourlyRateVnd);
    const hasRateConfigured = shiftRateSlots.some((s) => s.amount > 0) || hourlyRateVnd > 0;
    if (hasRateConfigured) configuredStaffCount += 1;
    else unconfiguredStaffCount += 1;

    const userMonthShifts = allShifts
      .filter((s) => {
        if (s.status !== 'scheduled' || s.userId !== user.id) return false;
        if (!s.workDate.startsWith(`${params.targetMonth}-`)) return false;
        const shiftStoreId =
          openingShiftStoreMap.get(s.id) ??
          s.storeId ??
          resolveStoreIdForLocation(s.kioskId, params.kiosks);
        if (hasUnassignedStoreFilter) {
          if (shiftStoreId) return false;
        } else if (hasSpecificStoreFilter) {
          if (!shiftStoreId || shiftStoreId !== params.storeFilter) return false;
        }
        return true;
      })
      .sort((a, b) => a.workDate.localeCompare(b.workDate) || a.startTime.localeCompare(b.startTime));

    const dateIndexCounter = new Map<string, number>();
    const shiftDetails: ShiftPayResolution[] = [];
    let workedShiftCount = 0;
    let plannedHoursTotal = 0;
    let workedHoursTotal = 0;
    let workedShiftPayVnd = 0;
    let projectedShiftPayVnd = 0;
    let overtimeMinutesTotal = 0;
    let overtimePayVnd = 0;

    let anomalyShiftCount = 0;

    for (const shift of userMonthShifts) {
      const dayIdx = dateIndexCounter.get(shift.workDate) || 0;
      dateIndexCounter.set(shift.workDate, dayIdx + 1);
      const att = attendanceByShift.get(shift.id);
      const approvedOt =
        (att ? approvedOtByAttendance.get(att.id) : undefined) || approvedOtByShift.get(shift.id);

      const res = calculateShiftEstimatedPay({
        shift,
        attendance: att,
        rateConfig,
        approvedOvertime: approvedOt,
        dayShiftIndex: dayIdx,
        nowMs: params.nowMs,
      });

      shiftDetails.push(res);
      plannedHoursTotal += res.plannedHours;
      workedHoursTotal += res.workedHours;
      if (res.hasCheckedIn) workedShiftCount += 1;
      if (res.hasTimeAnomaly) anomalyShiftCount += 1;
      workedShiftPayVnd += res.accruedToNowPayVnd;
      projectedShiftPayVnd += res.projectedPayVnd;
      overtimeMinutesTotal += res.overtimeMinutes;
      overtimePayVnd += res.overtimePayVnd;
    }

    const isCrossStoreCover =
      hasSpecificStoreFilter &&
      !storeIds.includes(params.storeFilter!) &&
      userMonthShifts.length > 0;

    const activeAllowances: PayrollAdjustmentEntry[] = [];
    const activeBonuses: PayrollAdjustmentEntry[] = [];
    const activeDeductions: PayrollAdjustmentEntry[] = [];
    let allowancesVnd = 0;
    let bonusesVnd = 0;
    let deductionsVnd = 0;

    // Do not attach a visiting cover staff member's home-store monthly adjustments to the guest store report
    if (!isCrossStoreCover) {
      for (const entry of params.payrollEntries) {
        if (entry.userId !== user.id) continue;
        if (!doesPayrollEntryApplyToMonth(entry, params.targetMonth)) continue;
        if (entry.kind === 'allowance') {
          activeAllowances.push(entry);
          allowancesVnd += entry.amount;
        } else if (entry.kind === 'bonus') {
          activeBonuses.push(entry);
          bonusesVnd += entry.amount;
        } else if (entry.kind === 'deduction') {
          activeDeductions.push(entry);
          deductionsVnd += entry.amount;
        }
      }
    }

    const approvedAdvances = isCrossStoreCover
      ? []
      : params.salaryAdvanceRequests.filter(
          (req) =>
            req.userId === user.id &&
            req.targetMonth === params.targetMonth &&
            (req.status === 'approved' || req.status === 'disbursed')
        );
    const advancesVnd = approvedAdvances.reduce((sum, req) => sum + req.amount, 0);
    const isMultiStoreSharedAdjustments =
      hasSpecificStoreFilter &&
      !isCrossStoreCover &&
      storeIds.length > 1 &&
      (allowancesVnd > 0 || bonusesVnd > 0 || deductionsVnd > 0 || advancesVnd > 0);

    const estimatedNetToDateVnd =
      workedShiftPayVnd + overtimePayVnd + allowancesVnd + bonusesVnd - deductionsVnd - advancesVnd;
    const projectedMonthlyNetVnd =
      projectedShiftPayVnd +
      overtimePayVnd +
      allowancesVnd +
      bonusesVnd -
      deductionsVnd -
      advancesVnd;

    rows.push({
      user,
      role: user.role,
      storeIds,
      primaryStoreName,
      standardDays: stdDays.days,
      standardDaysSourceLabel: stdDays.sourceLabel,
      hasRateConfigured,
      hourlyRateVnd,
      shiftRateSlots,
      scheduledShiftCount: userMonthShifts.length,
      workedShiftCount,
      plannedHoursTotal: Math.round(plannedHoursTotal * 100) / 100,
      workedHoursTotal: Math.round(workedHoursTotal * 100) / 100,
      workedShiftPayVnd,
      projectedShiftPayVnd,
      overtimeMinutesTotal,
      overtimePayVnd,
      allowancesVnd,
      bonusesVnd,
      deductionsVnd,
      advancesVnd,
      estimatedNetToDateVnd,
      projectedMonthlyNetVnd,
      shiftDetails,
      activeAllowances,
      activeBonuses,
      activeDeductions,
      approvedAdvances,
      anomalyShiftCount,
      isCrossStoreCover,
      isMultiStoreSharedAdjustments,
    });

    totalWorkedShiftPayVnd += workedShiftPayVnd;
    totalProjectedShiftPayVnd += projectedShiftPayVnd;
    totalOvertimeMinutes += overtimeMinutesTotal;
    totalOvertimePayVnd += overtimePayVnd;
    totalAllowancesVnd += allowancesVnd;
    totalBonusesVnd += bonusesVnd;
    totalDeductionsVnd += deductionsVnd;
    totalAdvancesVnd += advancesVnd;
    totalEstimatedNetToDateVnd += estimatedNetToDateVnd;
    totalProjectedMonthlyNetVnd += projectedMonthlyNetVnd;
  }

  rows.sort(
    (a, b) =>
      b.estimatedNetToDateVnd - a.estimatedNetToDateVnd ||
      a.user.internalName.localeCompare(b.user.internalName, 'vi')
  );

  return {
    targetMonth: params.targetMonth,
    staffCount: rows.length,
    configuredStaffCount,
    unconfiguredStaffCount,
    totalWorkedShiftPayVnd,
    totalProjectedShiftPayVnd,
    totalOvertimeMinutes,
    totalOvertimePayVnd,
    totalAllowancesVnd,
    totalBonusesVnd,
    totalDeductionsVnd,
    totalAdvancesVnd,
    totalEstimatedNetToDateVnd,
    totalProjectedMonthlyNetVnd,
    rows,
  };
}

export interface PayrollClosingDiagnostics {
  targetMonth: string;
  storeId: string;
  storeName: string;
  periodKey: string;
  nextRevision: number;
  staffCount: number;
  totalNetPayVnd: number;
  unconfiguredStaffCount: number;
  unconfiguredStaffNames: string[];
  missingCheckOutShiftCount: number;
  anomalyShiftCount: number;
  summary: EstimatedPayrollSummary;
}

export interface OfficialPayslipSnapshotDraft {
  id: string;
  payslipKey: string;
  periodKey: string;
  targetMonth: string;
  storeId: string;
  storeName: string;
  userId: string;
  userUid: string;
  userName: string;
  userCode: string;
  role: UserRole;
  revision: number;
  standardDays: number;
  scheduledShiftCount: number;
  workedShiftCount: number;
  plannedHoursTotal: number;
  workedHoursTotal: number;
  workedShiftPayVnd: number;
  overtimeMinutesTotal: number;
  overtimePayVnd: number;
  allowancesVnd: number;
  bonusesVnd: number;
  deductionsVnd: number;
  advancesVnd: number;
  netPayVnd: number;
  lineItems: OfficialPayslipLineItem[];
  shiftSummaries: OfficialPayslipShiftSummary[];
}

export function computePayrollClosingPreview(params: {
  targetMonth: string;
  storeId: string;
  actorUserId: string;
  actorUid?: string;
  actorRole: UserRole;
  actorStoreId?: string;
  actorDepartment?: string;
  actorAssignedStoreIds?: string[];
  actorAssignedKioskIds?: string[];
  users: UserProfile[];
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  shifts: KioskShift[];
  attendances: KioskAttendance[];
  overtimeRequests?: OvertimeRequest[];
  openings?: OpeningEvent[];
  assignments?: Assignment[];
  openingAttendances?: OpeningAttendance[];
  standardDaysConfigs: PayrollStandardDaysConfig[];
  staffPayrollRates: StaffPayrollRateConfig[];
  payrollEntries: PayrollAdjustmentEntry[];
  salaryAdvanceRequests: SalaryAdvanceRequest[];
  payrollPeriods: PayrollPeriod[];
  nowMs?: number;
}): PayrollClosingDiagnostics {
  const normalizedStoreId = normalizePayrollPeriodStoreId(params.storeId);
  const storeObj = params.stores.find((s) => s.id === normalizedStoreId);
  const storeName =
    normalizedStoreId === 'unassigned'
      ? 'Nhân sự chưa gán đơn vị'
      : storeObj?.name || normalizedStoreId;
  const storeFilterParam =
    normalizedStoreId === 'unassigned' ? '__unassigned__' : normalizedStoreId;

  const summary = computeMonthlyEstimatedPayroll({
    targetMonth: params.targetMonth,
    actorUserId: params.actorUserId,
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    actorStoreId: params.actorStoreId,
    actorDepartment: params.actorDepartment,
    actorAssignedStoreIds: params.actorAssignedStoreIds,
    actorAssignedKioskIds: params.actorAssignedKioskIds,
    users: params.users,
    stores: params.stores,
    kiosks: params.kiosks,
    shifts: params.shifts,
    attendances: params.attendances,
    overtimeRequests: params.overtimeRequests,
    openings: params.openings,
    assignments: params.assignments,
    openingAttendances: params.openingAttendances,
    standardDaysConfigs: params.standardDaysConfigs,
    staffPayrollRates: params.staffPayrollRates,
    payrollEntries: params.payrollEntries,
    salaryAdvanceRequests: params.salaryAdvanceRequests,
    storeFilter: storeFilterParam,
    nowMs: params.nowMs,
  });

  const periodKey = buildPayrollPeriodKey(params.targetMonth, normalizedStoreId);
  const existingPeriod = params.payrollPeriods.find(
    (p) => p.id === periodKey || (p.targetMonth === params.targetMonth && normalizePayrollPeriodStoreId(p.storeId) === normalizedStoreId)
  );
  const nextRevision = existingPeriod ? Math.max(1, existingPeriod.revision + 1) : 1;

  const unconfiguredStaffNames: string[] = [];
  let missingCheckOutShiftCount = 0;
  let anomalyShiftCount = 0;

  for (const row of summary.rows) {
    if (!row.hasRateConfigured && (row.scheduledShiftCount > 0 || row.workedShiftCount > 0)) {
      unconfiguredStaffNames.push(row.user.internalName);
    }
    for (const s of row.shiftDetails) {
      if (s.hasCheckedIn && !s.hasCheckedOut) {
        missingCheckOutShiftCount += 1;
      }
      if (s.hasTimeAnomaly) {
        anomalyShiftCount += 1;
      }
    }
  }

  return {
    targetMonth: params.targetMonth,
    storeId: normalizedStoreId,
    storeName,
    periodKey,
    nextRevision,
    staffCount: summary.staffCount,
    totalNetPayVnd: summary.totalEstimatedNetToDateVnd,
    unconfiguredStaffCount: unconfiguredStaffNames.length,
    unconfiguredStaffNames,
    missingCheckOutShiftCount,
    anomalyShiftCount,
    summary,
  };
}

export function buildOfficialPayslipSnapshots(params: {
  preview: PayrollClosingDiagnostics;
  kiosks: TakeawayKiosk[];
  stores?: TakeawayStore[];
  openings?: OpeningEvent[];
}): OfficialPayslipSnapshotDraft[] {
  const { preview, kiosks, stores = [], openings = [] } = params;
  const kioskNameMap = new Map(kiosks.map((k) => [k.id, k.name]));
  const storeNameMap = new Map(stores.map((s) => [s.id, s.name]));
  const openingNameMap = new Map(
    openings.map((o) => [`opening_${o.id}`, `Khai trương · ${o.locationName || o.customerName || o.id}`])
  );

  return preview.summary.rows.map((row) => {
    const lineItems: OfficialPayslipLineItem[] = [
      ...row.activeAllowances.map((e) => ({
        kind: 'allowance' as const,
        title: String(e.title || 'Phụ cấp').slice(0, 120),
        amount: Math.max(0, Math.round(e.amount)),
        ...(e.note ? { note: String(e.note).slice(0, 200) } : {}),
      })),
      ...row.activeBonuses.map((e) => ({
        kind: 'bonus' as const,
        title: String(e.title || 'Thưởng').slice(0, 120),
        amount: Math.max(0, Math.round(e.amount)),
        ...(e.note ? { note: String(e.note).slice(0, 200) } : {}),
      })),
      ...row.activeDeductions.map((e) => ({
        kind: 'deduction' as const,
        title: String(e.title || 'Khấu trừ').slice(0, 120),
        amount: Math.max(0, Math.round(e.amount)),
        ...(e.note ? { note: String(e.note).slice(0, 200) } : {}),
      })),
      ...row.approvedAdvances.map((a) => ({
        kind: 'advance' as const,
        title: `Tạm ứng lương (${a.neededDate || a.targetMonth})`.slice(0, 120),
        amount: Math.max(0, Math.round(a.amount)),
        ...(a.reason ? { note: String(a.reason).slice(0, 200) } : {}),
      })),
    ].slice(0, 60);

    const shiftSummaries: OfficialPayslipShiftSummary[] = row.shiftDetails
      .slice(0, 90)
      .map((s) => {
        const unitStoreId = extractStoreIdFromUnitLocationId(s.kioskId);
        const resolvedName =
          kioskNameMap.get(s.kioskId) ||
          openingNameMap.get(s.kioskId) ||
          (unitStoreId ? storeNameMap.get(unitStoreId) : '') ||
          s.kioskId;
        return {
          shiftId: s.shiftId,
          workDate: s.workDate,
          kioskId: s.kioskId,
          kioskName: resolvedName.slice(0, 120),
          shiftName: String(s.shiftName || '').slice(0, 100),
          startTime: s.startTime,
          endTime: s.endTime,
          workedHours: s.workedHours,
          unitType: s.unitType,
          rateAmount: Math.max(0, Math.round(s.rateAmount)),
          payVnd: Math.max(0, Math.round(s.accruedToNowPayVnd + s.overtimePayVnd)),
          hasCheckedIn: s.hasCheckedIn,
          hasCheckedOut: s.hasCheckedOut,
          ...(s.hasTimeAnomaly ? { hasTimeAnomaly: true } : {}),
        };
      });

    const payslipKey = buildOfficialPayslipKey(
      preview.targetMonth,
      preview.storeId,
      row.user.id
    );

    return {
      id: payslipKey,
      payslipKey,
      periodKey: preview.periodKey,
      targetMonth: preview.targetMonth,
      storeId: preview.storeId,
      storeName: preview.storeName,
      userId: row.user.id,
      userUid: String(row.user.linkedUid || ''),
      userName: String(row.user.internalName || row.user.username || row.user.id).slice(0, 120),
      userCode: String(row.user.staffCode || '').trim().toUpperCase(),
      role: row.role,
      revision: preview.nextRevision,
      standardDays: row.standardDays,
      scheduledShiftCount: row.scheduledShiftCount,
      workedShiftCount: row.workedShiftCount,
      plannedHoursTotal: row.plannedHoursTotal,
      workedHoursTotal: row.workedHoursTotal,
      workedShiftPayVnd: Math.max(0, Math.round(row.workedShiftPayVnd)),
      overtimeMinutesTotal: Math.max(0, Math.round(row.overtimeMinutesTotal)),
      overtimePayVnd: Math.max(0, Math.round(row.overtimePayVnd)),
      allowancesVnd: Math.max(0, Math.round(row.allowancesVnd)),
      bonusesVnd: Math.max(0, Math.round(row.bonusesVnd)),
      deductionsVnd: Math.max(0, Math.round(row.deductionsVnd)),
      advancesVnd: Math.max(0, Math.round(row.advancesVnd)),
      netPayVnd: Math.round(row.estimatedNetToDateVnd),
      lineItems,
      shiftSummaries,
    };
  });
}

