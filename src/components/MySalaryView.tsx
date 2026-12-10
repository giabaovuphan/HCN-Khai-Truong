import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BadgePercent,
  CalendarDays,
  ChevronRight,
  Coins,
  Lock,
  MinusCircle,
  Sparkles,
  Wallet,
} from 'lucide-react';
import type {
  KioskAttendance,
  KioskShift,
  PayrollAdjustmentEntry,
  PayrollEntryKind,
  PayrollStandardDaysConfig,
  SalaryAdvanceRequest,
  StaffPayrollRateConfig,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
} from '../shared/types';
import {
  computeDefaultStandardWorkDaysForMonth,
  doesPayrollEntryApplyToMonth,
  resolveEffectiveUserStoreIds,
  sanitizePayrollShiftRates,
} from '../lib/firestoreValidation';
import { calculateShiftEstimatedPay } from '../utils/payrollUtils';
import { formatCurrencyVND, salaryAdvanceStatusLabel } from '../utils/takeawayUtils';

interface MySalaryViewProps {
  currentUser: UserProfile;
  stores: TakeawayStore[];
  kiosks?: TakeawayKiosk[];
  shifts?: KioskShift[];
  attendances?: KioskAttendance[];
  standardDaysConfigs: PayrollStandardDaysConfig[];
  staffPayrollRates: StaffPayrollRateConfig[];
  payrollEntries: PayrollAdjustmentEntry[];
  salaryAdvanceRequests: SalaryAdvanceRequest[];
  onOpenSalaryAdvances?: () => void;
  onBack: () => void;
}

function getCurrentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export const MySalaryView: React.FC<MySalaryViewProps> = ({
  currentUser,
  stores,
  kiosks = [],
  shifts = [],
  attendances = [],
  standardDaysConfigs,
  staffPayrollRates,
  payrollEntries,
  salaryAdvanceRequests,
  onOpenSalaryAdvances,
  onBack,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentYearMonth());

  const [selectedYearNum, selectedMonthNum, selectedMonthKey] = useMemo(() => {
    const [yStr, mStr] = (selectedMonth || getCurrentYearMonth()).split('-');
    const y = Number(yStr) || new Date().getFullYear();
    const m = Math.min(12, Math.max(1, Number(mStr) || 1));
    return [y, m, String(m).padStart(2, '0')] as const;
  }, [selectedMonth]);

  const userStoreIds = useMemo(
    () =>
      resolveEffectiveUserStoreIds({
        assignedStoreIds: currentUser.assignedStoreIds,
        storeId: currentUser.storeId,
      }),
    [currentUser.assignedStoreIds, currentUser.storeId]
  );

  const storeNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const st of stores) {
      map.set(st.id, st.name);
    }
    return map;
  }, [stores]);

  const userUnitLabel = useMemo(() => {
    const names = userStoreIds.map((id) => storeNameMap.get(id)).filter(Boolean);
    if (names.length > 0) return names.join(', ');
    return currentUser.department || 'Nhân sự nội bộ';
  }, [userStoreIds, storeNameMap, currentUser.department]);

  const resolvedStandardDays = useMemo(() => {
    const storeConfig = userStoreIds
      .map((sId) =>
        standardDaysConfigs.find(
          (cfg) => cfg.scopeKey === sId && cfg.year === selectedYearNum
        )
      )
      .find(Boolean);
    const globalConfig = standardDaysConfigs.find(
      (cfg) => cfg.scopeKey === 'global' && cfg.year === selectedYearNum
    );
    const chosen = storeConfig || globalConfig;
    const configuredDays = chosen?.months?.[selectedMonthKey];
    if (typeof configuredDays === 'number' && configuredDays >= 1) {
      return {
        days: configuredDays,
        sourceLabel: storeConfig
          ? `Theo đơn vị (${storeNameMap.get(storeConfig.scopeKey) || storeConfig.scopeKey})`
          : 'Theo chuẩn toàn chuỗi',
      };
    }
    return {
      days: computeDefaultStandardWorkDaysForMonth(selectedYearNum, selectedMonthNum),
      sourceLabel: 'Mặc định (tổng ngày trừ Chủ nhật)',
    };
  }, [
    userStoreIds,
    standardDaysConfigs,
    selectedYearNum,
    selectedMonthKey,
    selectedMonthNum,
    storeNameMap,
  ]);

  const myRateDoc = useMemo(
    () => staffPayrollRates.find((r) => r.userId === currentUser.id) || null,
    [staffPayrollRates, currentUser.id]
  );

  const myShiftSlots = useMemo(
    () => sanitizePayrollShiftRates(myRateDoc?.shiftRates),
    [myRateDoc?.shiftRates]
  );

  const myActiveEntriesForMonth = useMemo(
    () =>
      payrollEntries
        .filter(
          (entry) =>
            entry.userId === currentUser.id &&
            doesPayrollEntryApplyToMonth(entry, selectedMonth)
        )
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [payrollEntries, currentUser.id, selectedMonth]
  );

  const entriesByKind = useMemo(() => {
    const allowance: PayrollAdjustmentEntry[] = [];
    const bonus: PayrollAdjustmentEntry[] = [];
    const deduction: PayrollAdjustmentEntry[] = [];
    let allowanceTotal = 0;
    let bonusTotal = 0;
    let deductionTotal = 0;

    for (const item of myActiveEntriesForMonth) {
      if (item.kind === 'allowance') {
        allowance.push(item);
        allowanceTotal += item.amount;
      } else if (item.kind === 'bonus') {
        bonus.push(item);
        bonusTotal += item.amount;
      } else if (item.kind === 'deduction') {
        deduction.push(item);
        deductionTotal += item.amount;
      }
    }

    return {
      allowance,
      bonus,
      deduction,
      allowanceTotal,
      bonusTotal,
      deductionTotal,
    };
  }, [myActiveEntriesForMonth]);

  const myMonthAdvances = useMemo(
    () =>
      salaryAdvanceRequests
        .filter((req) => req.userId === currentUser.id && req.targetMonth === selectedMonth)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [salaryAdvanceRequests, currentUser.id, selectedMonth]
  );

  const myMonthAdvanceApprovedTotal = useMemo(
    () =>
      myMonthAdvances
        .filter((req) => req.status === 'approved' || req.status === 'disbursed')
        .reduce((sum, req) => sum + req.amount, 0),
    [myMonthAdvances]
  );

  const kioskNameMap = useMemo(() => new Map(kiosks.map((k) => [k.id, k.name])), [kiosks]);
  const attendanceByShift = useMemo(
    () => new Map(attendances.map((a) => [a.shiftId, a])),
    [attendances]
  );

  const myShiftSummary = useMemo(() => {
    const myMonthShifts = shifts
      .filter(
        (s) =>
          s.status === 'scheduled' &&
          s.userId === currentUser.id &&
          s.workDate.startsWith(`${selectedMonth}-`)
      )
      .sort((a, b) => a.workDate.localeCompare(b.workDate) || a.startTime.localeCompare(b.startTime));

    const dateIdxMap = new Map<string, number>();
    let workedShiftCount = 0;
    let workedHoursTotal = 0;
    let workedShiftPayVnd = 0;
    let projectedShiftPayVnd = 0;

    const details = myMonthShifts.map((shift) => {
      const idx = dateIdxMap.get(shift.workDate) || 0;
      dateIdxMap.set(shift.workDate, idx + 1);
      const res = calculateShiftEstimatedPay({
        shift,
        attendance: attendanceByShift.get(shift.id),
        rateConfig: myRateDoc || undefined,
        dayShiftIndex: idx,
      });
      if (res.hasCheckedIn) workedShiftCount += 1;
      workedHoursTotal += res.workedHours;
      workedShiftPayVnd += res.accruedToNowPayVnd;
      projectedShiftPayVnd += res.projectedPayVnd;
      return res;
    });

    const netEstimatedToDate =
      workedShiftPayVnd +
      entriesByKind.allowanceTotal +
      entriesByKind.bonusTotal -
      entriesByKind.deductionTotal -
      myMonthAdvanceApprovedTotal;

    const netProjectedMonthly =
      projectedShiftPayVnd +
      entriesByKind.allowanceTotal +
      entriesByKind.bonusTotal -
      entriesByKind.deductionTotal -
      myMonthAdvanceApprovedTotal;

    return {
      details,
      scheduledCount: myMonthShifts.length,
      workedShiftCount,
      workedHoursTotal: Math.round(workedHoursTotal * 100) / 100,
      workedShiftPayVnd,
      projectedShiftPayVnd,
      netEstimatedToDate,
      netProjectedMonthly,
    };
  }, [
    shifts,
    currentUser.id,
    selectedMonth,
    attendanceByShift,
    myRateDoc,
    entriesByKind.allowanceTotal,
    entriesByKind.bonusTotal,
    entriesByKind.deductionTotal,
    myMonthAdvanceApprovedTotal,
  ]);

  const kindMeta: Record<
    PayrollEntryKind,
    {
      title: string;
      emptyText: string;
      icon: typeof Coins;
      amountTone: string;
      prefix: string;
    }
  > = {
    allowance: {
      title: 'Phụ cấp áp dụng',
      emptyText: 'Chưa có khoản phụ cấp nào trong tháng này.',
      icon: Coins,
      amountTone: 'text-emerald-700 dark:text-emerald-400',
      prefix: '+',
    },
    bonus: {
      title: 'Thưởng áp dụng',
      emptyText: 'Chưa có khoản thưởng nào trong tháng này.',
      icon: Sparkles,
      amountTone: 'text-emerald-700 dark:text-emerald-400',
      prefix: '+',
    },
    deduction: {
      title: 'Khấu trừ áp dụng',
      emptyText: 'Không có khoản khấu trừ nào trong tháng này.',
      icon: MinusCircle,
      amountTone: 'text-rose-700 dark:text-rose-400',
      prefix: '−',
    },
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Quay lại Tác vụ"
              className="min-w-[40px] min-h-[40px] w-10 h-10 rounded-xl border border-[#e6dfd3] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-orange-500/70 text-zinc-700 dark:text-zinc-200 inline-flex items-center justify-center cursor-pointer touch-manipulation shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <BadgePercent className="w-4 h-4 text-[#c2410c] dark:text-orange-400 shrink-0" />
                <h2 className="text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
                  Lương của tôi
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                  <Lock className="w-3 h-3" />
                  <span>Chỉ xem</span>
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                {currentUser.internalName}
                {currentUser.staffCode ? ` (${currentUser.staffCode})` : ''} · {userUnitLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="my-salary-month" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Kỳ tháng:
            </label>
            <input
              id="my-salary-month"
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value || getCurrentYearMonth())}
              aria-label="Chọn tháng xem cấu hình lương"
              className="h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100"
            />
          </div>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-gradient-to-br from-[#ea580c] to-[#c2410c] text-white p-4">
          <div className="flex items-center justify-between gap-2 text-orange-100">
            <span className="text-[11px] font-semibold">
              Thực nhận tạm tính T{selectedMonthKey}
            </span>
            <Wallet className="w-4 h-4 shrink-0" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1">
            {formatCurrencyVND(myShiftSummary.netEstimatedToDate)}
          </div>
          <div className="text-[11px] text-orange-100/90 mt-1 tabular-nums">
            Lương ca: {formatCurrencyVND(myShiftSummary.workedShiftPayVnd)} ({myShiftSummary.workedShiftCount}/{myShiftSummary.scheduledCount} ca · {myShiftSummary.workedHoursTotal}h)
          </div>
        </div>

        <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              Ngày công chuẩn T{selectedMonthKey}/{selectedYearNum}
            </span>
            <CalendarDays className="w-4 h-4 text-[#c2410c] dark:text-orange-400 shrink-0" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-50 mt-1">
            {resolvedStandardDays.days} ngày công
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
            {resolvedStandardDays.sourceLabel}
          </div>
        </div>

        <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              Phụ cấp &amp; Thưởng T{selectedMonthKey}
            </span>
            <Coins className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            +{formatCurrencyVND(entriesByKind.allowanceTotal + entriesByKind.bonusTotal)}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
            Phụ cấp {formatCurrencyVND(entriesByKind.allowanceTotal)} · Thưởng{' '}
            {formatCurrencyVND(entriesByKind.bonusTotal)}
          </div>
        </div>

        <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              Khấu trừ &amp; Đã ứng T{selectedMonthKey}
            </span>
            <Wallet className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-rose-700 dark:text-rose-400 mt-1">
            −{formatCurrencyVND(entriesByKind.deductionTotal + myMonthAdvanceApprovedTotal)}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
            Khấu trừ {formatCurrencyVND(entriesByKind.deductionTotal)} · Ứng lương{' '}
            {formatCurrencyVND(myMonthAdvanceApprovedTotal)}
          </div>
        </div>
      </div>

      {/* 3-Shift Salary Rates */}
      <section className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
              Đơn giá lương theo ca của tôi
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Cấu hình đơn giá tối đa 3 ca/ngày do quản lý trực tiếp hoặc quản trị viên thiết lập
            </p>
          </div>
          {myRateDoc?.updatedByName && (
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Cập nhật bởi: <strong className="text-zinc-700 dark:text-zinc-200">{myRateDoc.updatedByName}</strong>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {myShiftSlots.map((slot) => (
            <div
              key={slot.slotIndex}
              className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-900/80 p-3.5 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                  {slot.shiftName || `Ca ${slot.slotIndex}`}
                </span>
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {slot.unitType === 'per_hour' ? 'Theo giờ' : 'Theo ca'}
                </span>
              </div>
              <div
                className={`text-base font-bold font-mono tabular-nums ${
                  slot.amount > 0
                    ? 'text-[#c2410c] dark:text-orange-400'
                    : 'text-zinc-400 dark:text-zinc-500'
                }`}
              >
                {slot.amount > 0
                  ? `${formatCurrencyVND(slot.amount)}/${slot.unitType === 'per_hour' ? 'h' : 'ca'}`
                  : 'Chưa cấu hình'}
              </div>
            </div>
          ))}
        </div>

        {myRateDoc?.note && (
          <div className="rounded-xl bg-[#f6f1e8] dark:bg-zinc-900/70 border border-[#e6dfd3] dark:border-zinc-800 px-3.5 py-2 text-xs text-zinc-700 dark:text-zinc-300">
            <strong>Ghi chú mức lương:</strong> {myRateDoc.note}
          </div>
        )}
      </section>

      {/* Allowances, Bonuses, Deductions (Read-Only) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {(['allowance', 'bonus', 'deduction'] as const).map((kind) => {
          const meta = kindMeta[kind];
          const Icon = meta.icon;
          const list = entriesByKind[kind];
          const subtotal =
            kind === 'allowance'
              ? entriesByKind.allowanceTotal
              : kind === 'bonus'
              ? entriesByKind.bonusTotal
              : entriesByKind.deductionTotal;

          return (
            <section
              key={kind}
              className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 overflow-hidden flex flex-col"
            >
              <div className="px-4 py-3 border-b border-[#e6dfd3] dark:border-zinc-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className="w-4 h-4 text-[#c2410c] dark:text-orange-400 shrink-0" />
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                    {meta.title}
                  </h3>
                </div>
                <span className={`text-xs font-mono font-bold tabular-nums shrink-0 ${meta.amountTone}`}>
                  {meta.prefix}
                  {formatCurrencyVND(subtotal)}
                </span>
              </div>

              {list.length === 0 ? (
                <div className="p-5 text-center text-xs text-zinc-500 dark:text-zinc-400 flex-1 flex items-center justify-center">
                  {meta.emptyText}
                </div>
              ) : (
                <div className="divide-y divide-[#efe8dc] dark:divide-zinc-800">
                  {list.map((item) => (
                    <div key={item.id} className="p-3.5 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.title}
                        </span>
                        <span
                          className={`text-xs font-mono font-bold tabular-nums shrink-0 ${meta.amountTone}`}
                        >
                          {meta.prefix}
                          {formatCurrencyVND(item.amount)}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {item.recurrence === 'monthly_fixed'
                          ? `Cố định hàng tháng (từ ${item.targetMonth})`
                          : `Phát sinh tháng ${item.targetMonth}`}
                      </div>
                      {item.note && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {item.note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Salary Advance History for Selected Month */}
      <section className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 overflow-hidden">
        <div className="px-4 py-3.5 border-b border-[#e6dfd3] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Yêu cầu ứng lương kỳ {selectedMonth}
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Tổng đã duyệt / giải ngân: <strong className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100">{formatCurrencyVND(myMonthAdvanceApprovedTotal)}</strong>
            </p>
          </div>
          {onOpenSalaryAdvances && (
            <button
              type="button"
              onClick={onOpenSalaryAdvances}
              className="text-xs font-semibold text-[#c2410c] dark:text-orange-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>Đề xuất ứng lương</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {myMonthAdvances.length === 0 ? (
          <div className="p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Chưa có yêu cầu ứng lương nào trong tháng {selectedMonth}.
          </div>
        ) : (
          <div className="divide-y divide-[#efe8dc] dark:divide-zinc-800">
            {myMonthAdvances.map((req) => (
              <div
                key={req.id}
                className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {formatCurrencyVND(req.amount)}
                  </div>
                  {req.reason && (
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-md">
                      {req.reason}
                    </div>
                  )}
                </div>
                <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 shrink-0">
                  {salaryAdvanceStatusLabel(req.status)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Shift-by-shift earnings breakdown */}
      {myShiftSummary.details.length > 0 && (
        <section className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[#e6dfd3] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Bảng kê lương theo ca kỳ {selectedMonth}
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                Đã chấm: <strong className="text-zinc-900 dark:text-zinc-100">{formatCurrencyVND(myShiftSummary.workedShiftPayVnd)}</strong> · Dự kiến đủ lịch: <strong className="text-zinc-900 dark:text-zinc-100">{formatCurrencyVND(myShiftSummary.projectedShiftPayVnd)}</strong>
              </p>
            </div>
            <span className="text-[11px] font-mono font-bold tabular-nums text-[#c2410c] dark:text-orange-400">
              Dự kiến net tháng: {formatCurrencyVND(myShiftSummary.netProjectedMonthly)}
            </span>
          </div>
          <div className="divide-y divide-[#efe8dc] dark:divide-zinc-800">
            {myShiftSummary.details.map((s) => (
              <div key={s.shiftId} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                    {s.workDate} · {s.shiftName} ({s.startTime}–{s.endTime})
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {kioskNameMap.get(s.kioskId) || 'Quầy Takeaway'} ·{' '}
                    {s.hasCheckedIn
                      ? s.hasCheckedOut
                        ? `Đã hoàn thành (${s.workedHours}h)`
                        : `Đang trong ca (${s.workedHours}h)`
                      : 'Chưa chấm công'}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="font-bold text-zinc-900 dark:text-zinc-100">
                    {formatCurrencyVND(s.accruedToNowPayVnd)}
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    Dự kiến: {formatCurrencyVND(s.projectedPayVnd)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
