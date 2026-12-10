import type {
  KioskAttendance,
  KioskShift,
  PayrollAdjustmentEntry,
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
  canActorViewStaffPayroll,
  computeDefaultStandardWorkDaysForMonth,
  doesPayrollEntryApplyToMonth,
  resolveEffectiveUserStoreIds,
  sanitizePayrollShiftRates,
} from '../lib/firestoreValidation';
import { parseTimeToMinutes, timeMinutesOnDateMs } from './takeawayUtils';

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
  unitType: PayrollSalaryUnitType;
  rateAmount: number;
  matchedSlotName: string;
  isConfigured: boolean;
  projectedPayVnd: number;
  accruedToNowPayVnd: number;
}

export interface DailyPayrollSummary {
  workDate: string;
  projectedTotalVnd: number;
  accruedToNowTotalVnd: number;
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
  shiftRateSlots: PayrollShiftRateSlot[];
  scheduledShiftCount: number;
  workedShiftCount: number;
  plannedHoursTotal: number;
  workedHoursTotal: number;
  workedShiftPayVnd: number;
  projectedShiftPayVnd: number;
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
}

export interface EstimatedPayrollSummary {
  targetMonth: string;
  staffCount: number;
  configuredStaffCount: number;
  unconfiguredStaffCount: number;
  totalWorkedShiftPayVnd: number;
  totalProjectedShiftPayVnd: number;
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
  dayShiftIndex: number = 0
): {
  slot: PayrollShiftRateSlot;
  amount: number;
  unitType: PayrollSalaryUnitType;
  isConfigured: boolean;
} {
  const slots = sanitizePayrollShiftRates(rateConfig?.shiftRates);
  const configuredSlots = slots.filter((s) => Number(s.amount) > 0);
  const targetKey = normalizeTextKey(shiftName);

  if (configuredSlots.length === 0) {
    const fallbackSlot = slots[Math.min(Math.max(0, dayShiftIndex), slots.length - 1)] || slots[0];
    return {
      slot: fallbackSlot,
      amount: 0,
      unitType: fallbackSlot.unitType,
      isConfigured: false,
    };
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
    : Math.min(Math.max(0, dayShiftIndex), 2);

  const byHint = slots[hintIndex];
  if (byHint && byHint.amount > 0) {
    return { slot: byHint, amount: byHint.amount, unitType: byHint.unitType, isConfigured: true };
  }

  // 4. First configured slot
  const first = configuredSlots[0];
  return { slot: first, amount: first.amount, unitType: first.unitType, isConfigured: true };
}

export function calculateShiftEstimatedPay(params: {
  shift: KioskShift;
  attendance?: KioskAttendance;
  rateConfig?: StaffPayrollRateConfig;
  dayShiftIndex?: number;
  nowMs?: number;
  todayYMD?: string;
}): ShiftPayResolution {
  const { shift, attendance, rateConfig, dayShiftIndex = 0 } = params;
  const nowMs = params.nowMs ?? Date.now();
  const nowDt = new Date(nowMs);
  const todayYMD =
    params.todayYMD ||
    `${nowDt.getFullYear()}-${String(nowDt.getMonth() + 1).padStart(2, '0')}-${String(
      nowDt.getDate()
    ).padStart(2, '0')}`;

  const matched = resolveMatchingShiftRateSlot(rateConfig, shift.shiftName, dayShiftIndex);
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
        workedHours = Math.round(((checkOutMs - checkInMs) / 3_600_000) * 100) / 100;
      } else {
        workedHours = plannedHours;
      }
      if (matched.isConfigured) {
        accruedToNowPayVnd =
          matched.unitType === 'per_hour'
            ? Math.round(workedHours * matched.amount)
            : Math.round(matched.amount);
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
    unitType: matched.unitType,
    rateAmount: matched.amount,
    matchedSlotName: matched.slot.shiftName || `Ca ${matched.slot.slotIndex}`,
    isConfigured: matched.isConfigured,
    projectedPayVnd,
    accruedToNowPayVnd,
  };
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
  staffPayrollRates: StaffPayrollRateConfig[];
  storeFilter?: string;
  nowMs?: number;
}): DailyPayrollSummary {
  const userMap = new Map(params.users.map((u) => [u.id, u]));
  const kioskMap = new Map(params.kiosks.map((k) => [k.id, k]));
  const attendanceByShift = new Map(params.attendances.map((a) => [a.shiftId, a]));
  const rateByUser = new Map(params.staffPayrollRates.map((r) => [r.userId, r]));

  const dayShifts = params.shifts
    .filter((s) => {
      if (s.status !== 'scheduled' || s.workDate !== params.workDate) return false;
      const kiosk = kioskMap.get(s.kioskId);
      if (
        params.storeFilter &&
        params.storeFilter !== 'all' &&
        kiosk?.storeId !== params.storeFilter
      ) {
        return false;
      }
      const targetUser = userMap.get(s.userId) || {
        id: s.userId,
        role: 'staff' as UserRole,
        storeId: kiosk?.storeId || '',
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
        kioskStoreId: kiosk?.storeId,
        target: targetUser,
      });
    })
    .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.userId.localeCompare(b.userId));

  const userDayIndexMap = new Map<string, number>();
  let projectedTotalVnd = 0;
  let accruedToNowTotalVnd = 0;
  let checkedInShiftCount = 0;
  let unconfiguredShiftCount = 0;
  const staffSet = new Set<string>();
  const shiftItems: ShiftPayResolution[] = [];

  for (const shift of dayShifts) {
    const idx = userDayIndexMap.get(shift.userId) || 0;
    userDayIndexMap.set(shift.userId, idx + 1);

    const res = calculateShiftEstimatedPay({
      shift,
      attendance: attendanceByShift.get(shift.id),
      rateConfig: rateByUser.get(shift.userId),
      dayShiftIndex: idx,
      nowMs: params.nowMs,
      todayYMD: params.workDate,
    });

    shiftItems.push(res);
    staffSet.add(shift.userId);
    projectedTotalVnd += res.projectedPayVnd;
    accruedToNowTotalVnd += res.accruedToNowPayVnd;
    if (res.hasCheckedIn) checkedInShiftCount += 1;
    if (!res.isConfigured) unconfiguredShiftCount += 1;
  }

  return {
    workDate: params.workDate,
    projectedTotalVnd,
    accruedToNowTotalVnd,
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
  const kioskMap = new Map(params.kiosks.map((k) => [k.id, k]));
  const rateByUser = new Map(params.staffPayrollRates.map((r) => [r.userId, r]));
  const attendanceByShift = new Map(params.attendances.map((a) => [a.shiftId, a]));

  const q = String(params.searchQuery || '').trim().toLowerCase();
  const visibleUsers = params.users.filter((u) => {
    if (!u.isActive) return false;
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
        target: u,
      })
    ) {
      return false;
    }
    if (params.roleFilter && params.roleFilter !== 'all' && u.role !== params.roleFilter) {
      return false;
    }
    if (params.storeFilter && params.storeFilter !== 'all') {
      const userStores = resolveEffectiveUserStoreIds({
        assignedStoreIds: u.assignedStoreIds,
        storeId: u.storeId,
      });
      if (!userStores.includes(params.storeFilter)) {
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
    const hasRateConfigured = shiftRateSlots.some((s) => s.amount > 0);
    if (hasRateConfigured) configuredStaffCount += 1;
    else unconfiguredStaffCount += 1;

    const userMonthShifts = params.shifts
      .filter((s) => {
        if (s.status !== 'scheduled' || s.userId !== user.id) return false;
        if (!s.workDate.startsWith(`${params.targetMonth}-`)) return false;
        if (params.storeFilter && params.storeFilter !== 'all') {
          const kiosk = kioskMap.get(s.kioskId);
          if (kiosk?.storeId && kiosk.storeId !== params.storeFilter) return false;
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

    for (const shift of userMonthShifts) {
      const dayIdx = dateIndexCounter.get(shift.workDate) || 0;
      dateIndexCounter.set(shift.workDate, dayIdx + 1);

      const res = calculateShiftEstimatedPay({
        shift,
        attendance: attendanceByShift.get(shift.id),
        rateConfig,
        dayShiftIndex: dayIdx,
        nowMs: params.nowMs,
      });

      shiftDetails.push(res);
      plannedHoursTotal += res.plannedHours;
      workedHoursTotal += res.workedHours;
      if (res.hasCheckedIn) workedShiftCount += 1;
      workedShiftPayVnd += res.accruedToNowPayVnd;
      projectedShiftPayVnd += res.projectedPayVnd;
    }

    const activeAllowances: PayrollAdjustmentEntry[] = [];
    const activeBonuses: PayrollAdjustmentEntry[] = [];
    const activeDeductions: PayrollAdjustmentEntry[] = [];
    let allowancesVnd = 0;
    let bonusesVnd = 0;
    let deductionsVnd = 0;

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

    const approvedAdvances = params.salaryAdvanceRequests.filter(
      (req) =>
        req.userId === user.id &&
        req.targetMonth === params.targetMonth &&
        (req.status === 'approved' || req.status === 'disbursed')
    );
    const advancesVnd = approvedAdvances.reduce((sum, req) => sum + req.amount, 0);

    const estimatedNetToDateVnd =
      workedShiftPayVnd + allowancesVnd + bonusesVnd - deductionsVnd - advancesVnd;
    const projectedMonthlyNetVnd =
      projectedShiftPayVnd + allowancesVnd + bonusesVnd - deductionsVnd - advancesVnd;

    rows.push({
      user,
      role: user.role,
      storeIds,
      primaryStoreName,
      standardDays: stdDays.days,
      standardDaysSourceLabel: stdDays.sourceLabel,
      hasRateConfigured,
      shiftRateSlots,
      scheduledShiftCount: userMonthShifts.length,
      workedShiftCount,
      plannedHoursTotal: Math.round(plannedHoursTotal * 100) / 100,
      workedHoursTotal: Math.round(workedHoursTotal * 100) / 100,
      workedShiftPayVnd,
      projectedShiftPayVnd,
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
    });

    totalWorkedShiftPayVnd += workedShiftPayVnd;
    totalProjectedShiftPayVnd += projectedShiftPayVnd;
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
    totalAllowancesVnd,
    totalBonusesVnd,
    totalDeductionsVnd,
    totalAdvancesVnd,
    totalEstimatedNetToDateVnd,
    totalProjectedMonthlyNetVnd,
    rows,
  };
}
