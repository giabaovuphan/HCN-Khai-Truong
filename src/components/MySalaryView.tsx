import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BadgePercent,
  CalendarDays,
  Check,
  ChevronRight,
  Coins,
  Eye,
  FileDown,
  Loader2,
  Lock,
  MessageSquareWarning,
  MinusCircle,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Assignment,
  KioskAttendance,
  KioskShift,
  OfficialPayslip,
  OpeningAttendance,
  OpeningEvent,
  OvertimeRequest,
  PayrollAdjustmentEntry,
  PayrollEntryKind,
  PayrollPeriod,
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
  payslipAckStatusLabel,
  resolveEffectiveUserStoreIds,
  sanitizeHourlyRateVnd,
  sanitizePayrollShiftRates,
} from '../lib/firestoreValidation';
import {
  buildOpeningPayrollEntities,
  calculateShiftEstimatedPay,
} from '../utils/payrollUtils';
import { formatDateDMY, formatDateTime24h, formatMonthMY } from '../utils/scheduleUtils';
import { formatCurrencyVND, salaryAdvanceStatusLabel } from '../utils/takeawayUtils';
import { MonthInputMY } from './DateTimeInputs';
import type { MySalaryTrigger } from '../utils/taskNavigation';

interface MySalaryViewProps {
  currentUser: UserProfile;
  stores: TakeawayStore[];
  kiosks?: TakeawayKiosk[];
  shifts?: KioskShift[];
  attendances?: KioskAttendance[];
  overtimeRequests?: OvertimeRequest[];
  openings?: OpeningEvent[];
  assignments?: Assignment[];
  openingAttendances?: OpeningAttendance[];
  standardDaysConfigs: PayrollStandardDaysConfig[];
  staffPayrollRates: StaffPayrollRateConfig[];
  payrollEntries: PayrollAdjustmentEntry[];
  salaryAdvanceRequests: SalaryAdvanceRequest[];
  payrollPeriods?: PayrollPeriod[];
  officialPayslips?: OfficialPayslip[];
  initialTrigger?: MySalaryTrigger | null;
  onAcknowledgeOfficialPayslip?: (input: {
    payslipId: string;
    status: 'confirmed' | 'disputed';
    note?: string;
  }) => Promise<void>;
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
  overtimeRequests = [],
  openings = [],
  assignments = [],
  openingAttendances = [],
  standardDaysConfigs,
  staffPayrollRates,
  payrollEntries,
  salaryAdvanceRequests,
  payrollPeriods = [],
  officialPayslips = [],
  initialTrigger = null,
  onAcknowledgeOfficialPayslip,
  onOpenSalaryAdvances,
  onBack,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(
    () => initialTrigger?.monthYM || getCurrentYearMonth()
  );
  const [detailPayslip, setDetailPayslip] = useState<OfficialPayslip | null>(null);
  const [disputingPayslipId, setDisputingPayslipId] = useState<string | null>(null);
  const [disputeNoteInput, setDisputeNoteInput] = useState('');
  const [ackBusyId, setAckBusyId] = useState<string | null>(null);
  const [ackError, setAckError] = useState<string | null>(null);
  const [exportingPayslipId, setExportingPayslipId] = useState<string | null>(null);

  useEffect(() => {
    if (!initialTrigger) return;
    if (initialTrigger.monthYM) {
      setSelectedMonth(initialTrigger.monthYM);
    }
    if (initialTrigger.focusOfficial) {
      window.setTimeout(() => {
        document
          .getElementById('my-official-payslips-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 90);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTrigger?.nonce]);

  const [selectedYearNum, selectedMonthNum, selectedMonthKey] = useMemo(() => {
    const [yStr, mStr] = (selectedMonth || getCurrentYearMonth()).split('-');
    const y = Number(yStr) || new Date().getFullYear();
    const m = Math.min(12, Math.max(1, Number(mStr) || 1));
    return [y, m, String(m).padStart(2, '0')] as const;
  }, [selectedMonth]);

  const myMonthPayslips = useMemo(() => {
    return officialPayslips
      .filter(
        (p) =>
          p.targetMonth === selectedMonth &&
          (p.userId === currentUser.id ||
            (Boolean(currentUser.linkedUid) && p.userUid === currentUser.linkedUid))
      )
      .sort((a, b) => {
        if (a.periodStatus !== b.periodStatus) {
          return a.periodStatus === 'locked' ? -1 : 1;
        }
        return (a.storeName || a.storeId).localeCompare(b.storeName || b.storeId, 'vi');
      });
  }, [officialPayslips, selectedMonth, currentUser.id, currentUser.linkedUid]);

  const userStoreIds = useMemo(
    () =>
      resolveEffectiveUserStoreIds({
        assignedStoreIds: currentUser.assignedStoreIds,
        storeId: currentUser.storeId,
      }),
    [currentUser.assignedStoreIds, currentUser.storeId]
  );

  const myMonthReopenedPeriods = useMemo(() => {
    const allowedStoreSet = new Set(userStoreIds);
    return payrollPeriods.filter(
      (p) =>
        p.targetMonth === selectedMonth &&
        p.status === 'reopened' &&
        (allowedStoreSet.size === 0 || allowedStoreSet.has(p.storeId))
    );
  }, [payrollPeriods, selectedMonth, userStoreIds]);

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

  const openingEntities = useMemo(
    () =>
      buildOpeningPayrollEntities({
        openings,
        assignments,
        openingAttendances,
        users: [currentUser],
      }),
    [openings, assignments, openingAttendances, currentUser]
  );

  const kioskNameMap = useMemo(() => {
    const map = new Map(kiosks.map((k) => [k.id, k.name]));
    for (const [key, val] of openingEntities.openingNameMap.entries()) {
      map.set(key, val);
    }
    return map;
  }, [kiosks, openingEntities.openingNameMap]);

  const attendanceByShift = useMemo(() => {
    const map = new Map(attendances.map((a) => [a.shiftId, a]));
    for (const oa of openingEntities.openingAttendancesAsKiosk) {
      map.set(oa.shiftId, oa);
    }
    return map;
  }, [attendances, openingEntities.openingAttendancesAsKiosk]);

  const approvedOvertimeByShiftOrAtt = useMemo(() => {
    const byShift = new Map<string, OvertimeRequest>();
    const byAtt = new Map<string, OvertimeRequest>();
    for (const ot of overtimeRequests) {
      if (ot.status !== 'approved' || ot.userId !== currentUser.id) continue;
      if (ot.shiftId) byShift.set(ot.shiftId, ot);
      if (ot.attendanceId) byAtt.set(ot.attendanceId, ot);
    }
    return { byShift, byAtt };
  }, [overtimeRequests, currentUser.id]);

  const myShiftSummary = useMemo(() => {
    const myMonthShifts = [...shifts, ...openingEntities.openingShifts]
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
    let overtimeMinutesTotal = 0;
    let overtimePayVnd = 0;
    let projectedShiftPayVnd = 0;
    let anomalyCount = 0;

    const details = myMonthShifts.map((shift) => {
      const idx = dateIdxMap.get(shift.workDate) || 0;
      dateIdxMap.set(shift.workDate, idx + 1);
      const att = attendanceByShift.get(shift.id);
      const approvedOvertime =
        (att ? approvedOvertimeByShiftOrAtt.byAtt.get(att.id) : undefined) ||
        approvedOvertimeByShiftOrAtt.byShift.get(shift.id);
      const res = calculateShiftEstimatedPay({
        shift,
        attendance: att,
        rateConfig: myRateDoc || undefined,
        dayShiftIndex: idx,
        approvedOvertime,
      });
      if (res.hasCheckedIn) workedShiftCount += 1;
      if (res.hasTimeAnomaly) anomalyCount += 1;
      workedHoursTotal += res.workedHours;
      workedShiftPayVnd += res.accruedToNowPayVnd;
      overtimeMinutesTotal += res.overtimeMinutes;
      overtimePayVnd += res.overtimePayVnd;
      projectedShiftPayVnd += res.projectedPayVnd;
      return res;
    });

    const netEstimatedToDate =
      workedShiftPayVnd +
      overtimePayVnd +
      entriesByKind.allowanceTotal +
      entriesByKind.bonusTotal -
      entriesByKind.deductionTotal -
      myMonthAdvanceApprovedTotal;

    const netProjectedMonthly =
      projectedShiftPayVnd +
      overtimePayVnd +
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
      overtimeMinutesTotal,
      overtimePayVnd,
      projectedShiftPayVnd,
      anomalyCount,
      netEstimatedToDate,
      netProjectedMonthly,
    };
  }, [
    shifts,
    openingEntities.openingShifts,
    currentUser.id,
    selectedMonth,
    attendanceByShift,
    approvedOvertimeByShiftOrAtt,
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

  async function handleExportPayslipPdf(payslip: OfficialPayslip) {
    if (exportingPayslipId) return;
    setExportingPayslipId(payslip.id);
    setAckError(null);
    try {
      const { exportOfficialPayslipToPdf } = await import('../utils/exportReports');
      await exportOfficialPayslipToPdf({ payslip });
    } catch (err) {
      setAckError(
        err instanceof Error ? err.message : 'Không thể xuất PDF phiếu lương chính thức.'
      );
    } finally {
      setExportingPayslipId(null);
    }
  }

  async function handleConfirmPayslip(payslip: OfficialPayslip) {
    if (!onAcknowledgeOfficialPayslip || ackBusyId) return;
    setAckError(null);
    setAckBusyId(payslip.id);
    try {
      await onAcknowledgeOfficialPayslip({
        payslipId: payslip.id,
        status: 'confirmed',
      });
      if (disputingPayslipId === payslip.id) {
        setDisputingPayslipId(null);
        setDisputeNoteInput('');
      }
      if (detailPayslip?.id === payslip.id) {
        setDetailPayslip({
          ...payslip,
          staffAckStatus: 'confirmed',
          staffAckNote: '',
          staffAckAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      setAckError(err instanceof Error ? err.message : 'Không thể xác nhận phiếu lương.');
    } finally {
      setAckBusyId(null);
    }
  }

  async function handleSubmitPayslipDispute(payslip: OfficialPayslip, e: React.FormEvent) {
    e.preventDefault();
    if (!onAcknowledgeOfficialPayslip || ackBusyId) return;
    const clean = disputeNoteInput.trim();
    if (clean.length < 3) {
      setAckError('Vui lòng mô tả chi tiết sai sót cần kiểm tra (tối thiểu 3 ký tự).');
      return;
    }
    setAckError(null);
    setAckBusyId(payslip.id);
    try {
      await onAcknowledgeOfficialPayslip({
        payslipId: payslip.id,
        status: 'disputed',
        note: clean,
      });
      setDisputingPayslipId(null);
      setDisputeNoteInput('');
      if (detailPayslip?.id === payslip.id) {
        setDetailPayslip({
          ...payslip,
          staffAckStatus: 'disputed',
          staffAckNote: clean,
          staffAckAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      setAckError(err instanceof Error ? err.message : 'Không thể gửi báo sai sót.');
    } finally {
      setAckBusyId(null);
    }
  }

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
            <MonthInputMY
              id="my-salary-month"
              value={selectedMonth}
              onChange={(ym) => setSelectedMonth(ym || getCurrentYearMonth())}
              ariaLabel="Chọn tháng xem cấu hình lương"
              className="w-[140px] h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100"
            />
          </div>
        </div>
      </div>

      {/* Official Payslip Section */}
      {ackError && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/60 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 font-medium flex items-center justify-between gap-2">
          <span>{ackError}</span>
          <button
            type="button"
            onClick={() => setAckError(null)}
            aria-label="Đóng thông báo lỗi"
            className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/40 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {myMonthPayslips.length > 0 ? (
        <section
          id="my-official-payslips-section"
          className="space-y-3 scroll-mt-16"
          aria-label={`Phiếu lương chính thức tháng ${selectedMonthKey}/${selectedYearNum}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                Phiếu lương chính thức tháng {selectedMonthKey}/{selectedYearNum}
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Số liệu chốt từ bảng lương chính thức theo từng đơn vị · Kiểm tra và xác nhận trực tiếp tại đây
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
              {myMonthPayslips.length} phiếu lương
            </span>
          </div>

          <div className="space-y-3">
            {myMonthPayslips.map((payslip) => {
              const isLocked = payslip.periodStatus === 'locked';
              const isBusy = ackBusyId === payslip.id;
              const isExporting = exportingPayslipId === payslip.id;
              const isDisputingThis = disputingPayslipId === payslip.id;
              const ackTone =
                payslip.staffAckStatus === 'confirmed'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : payslip.staffAckStatus === 'disputed'
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-amber-700 dark:text-amber-400';

              return (
                <article
                  key={payslip.id}
                  className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="min-w-0 space-y-1.5">
                      <h4 className="text-base font-bold text-zinc-900 dark:text-zinc-50 truncate">
                        Phiếu lương {payslip.storeName || payslip.storeId}
                      </h4>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="font-mono tabular-nums font-semibold text-zinc-700 dark:text-zinc-200">
                          Lần chốt #{payslip.revision}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            isLocked
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {isLocked ? 'Đã chốt chính thức' : 'Đã mở lại điều chỉnh'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-semibold ${ackTone}`}>
                          {payslipAckStatusLabel(payslip.staffAckStatus)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          Chốt bởi {payslip.closedByName} lúc{' '}
                          {formatDateTime24h(payslip.closedAt)}
                        </span>
                      </div>
                    </div>

                    <div className="lg:text-right shrink-0">
                      <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        Thực lĩnh chính thức
                      </div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-[#c2410c] dark:text-orange-400">
                        {formatCurrencyVND(payslip.netPayVnd)}
                      </div>
                    </div>
                  </div>

                  {/* Breakdown */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-3 border-t border-[#efe8dc] dark:border-zinc-800 text-xs">
                    <div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Lương ca ({payslip.workedShiftCount}/{payslip.scheduledShiftCount} ca · {payslip.workedHoursTotal}h)
                      </div>
                      <div className="font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100 mt-0.5">
                        +{formatCurrencyVND(payslip.workedShiftPayVnd)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Tăng ca ({payslip.overtimeMinutesTotal || 0}p)
                      </div>
                      <div className="font-mono font-bold tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
                        +{formatCurrencyVND(payslip.overtimePayVnd || 0)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Phụ cấp</div>
                      <div className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                        +{formatCurrencyVND(payslip.allowancesVnd)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Thưởng</div>
                      <div className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                        +{formatCurrencyVND(payslip.bonusesVnd)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Khấu trừ</div>
                      <div className="font-mono font-bold tabular-nums text-rose-700 dark:text-rose-400 mt-0.5">
                        −{formatCurrencyVND(payslip.deductionsVnd)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Đã ứng lương</div>
                      <div className="font-mono font-bold tabular-nums text-rose-700 dark:text-rose-400 mt-0.5">
                        −{formatCurrencyVND(payslip.advancesVnd)}
                      </div>
                    </div>
                  </div>

                  {/* Notices (Superseded / Staff Dispute Note / Manager Resolution Note) */}
                  {!isLocked && (
                    <div className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                      Kỳ lương này đang được quản lý mở lại để điều chỉnh số liệu. Thao tác xác nhận và báo sai sót sẽ mở lại sau khi chốt kỳ phiên bản mới.
                    </div>
                  )}

                  {payslip.staffAckNote && (
                    <div className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-900/70 px-3.5 py-2.5 text-xs text-zinc-700 dark:text-zinc-300">
                      <span className="font-semibold text-rose-700 dark:text-rose-400">
                        Báo sai sót của bạn:
                      </span>{' '}
                      {payslip.staffAckNote}
                    </div>
                  )}

                  {payslip.managerResolutionNote && (
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/20 px-3.5 py-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                      <span className="font-semibold">
                        Phản hồi quản lý ({payslip.resolvedByName || 'Quản lý'}):
                      </span>{' '}
                      {payslip.managerResolutionNote}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#efe8dc] dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => setDetailPayslip(payslip)}
                      className="min-h-[40px] px-4 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-orange-500 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#c2410c] dark:text-orange-400" />
                      <span>Xem chi tiết</span>
                    </button>

                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={() => void handleExportPayslipPdf(payslip)}
                      className="min-h-[40px] px-4 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-orange-500 disabled:opacity-50 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
                    >
                      {isExporting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-600" />
                      ) : (
                        <FileDown className="w-3.5 h-3.5 text-[#c2410c] dark:text-orange-400" />
                      )}
                      <span>{isExporting ? 'Đang xuất...' : 'Tải PDF'}</span>
                    </button>

                    {isLocked && onAcknowledgeOfficialPayslip && (
                      <>
                        {payslip.staffAckStatus !== 'confirmed' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleConfirmPayslip(payslip)}
                            className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                            <span>Xác nhận đúng</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            if (isDisputingThis) {
                              setDisputingPayslipId(null);
                              setDisputeNoteInput('');
                            } else {
                              setDisputingPayslipId(payslip.id);
                              setDisputeNoteInput(payslip.staffAckNote || '');
                            }
                          }}
                          className="min-h-[40px] px-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-zinc-900 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
                        >
                          <MessageSquareWarning className="w-3.5 h-3.5" />
                          <span>{isDisputingThis ? 'Đóng báo sai sót' : 'Báo sai sót'}</span>
                        </button>
                      </>
                    )}
                  </div>

                  {/* Inline Dispute Submission Form */}
                  {isLocked && isDisputingThis && onAcknowledgeOfficialPayslip && (
                    <form
                      onSubmit={(e) => void handleSubmitPayslipDispute(payslip, e)}
                      className="pt-3 border-t border-[#efe8dc] dark:border-zinc-800 space-y-2.5"
                    >
                      <label className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        Nội dung sai sót cần kiểm tra lại *
                      </label>
                      <textarea
                        rows={2}
                        required
                        maxLength={400}
                        value={disputeNoteInput}
                        onChange={(e) => setDisputeNoteInput(e.target.value)}
                        placeholder="VD: Thiếu ca ngày 15/12 hoặc chưa tính phụ cấp gửi xe..."
                        className="w-full px-3 py-2 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDisputingPayslipId(null);
                            setDisputeNoteInput('');
                          }}
                          className="min-h-[38px] px-3.5 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Hủy
                        </button>
                        <button
                          type="submit"
                          disabled={isBusy || disputeNoteInput.trim().length < 3}
                          className="min-h-[38px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>Gửi báo sai sót</span>
                        </button>
                      </div>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      ) : (
        <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 px-4 py-3 flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-300">
          <AlertCircle className="w-4 h-4 text-[#c2410c] dark:text-orange-400 shrink-0 mt-0.5" />
          <div>
            {myMonthReopenedPeriods.length > 0 ? (
              <span>
                Kỳ lương tháng {selectedMonthKey}/{selectedYearNum} đang được mở lại để quản lý rà soát điều chỉnh. Các số liệu bên dưới là <strong>tạm tính theo thời gian thực</strong>.
              </span>
            ) : (
              <span>
                Tháng {selectedMonthKey}/{selectedYearNum} chưa phát hành phiếu lương chính thức. Các số liệu bên dưới là <strong>tạm tính theo thời gian thực</strong> cho đến khi quản lý chốt kỳ lương.
              </span>
            )}
          </div>
        </div>
      )}

      {/* Summary Strip (Live Provisional View) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
            Số liệu tạm tính theo chấm công thực tế tháng {selectedMonthKey}/{selectedYearNum}
          </h3>
        </div>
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
            {myShiftSummary.overtimePayVnd > 0
              ? ` · Tăng ca: +${formatCurrencyVND(myShiftSummary.overtimePayVnd)} (${myShiftSummary.overtimeMinutesTotal}p)`
              : ''}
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
      </div>

      {/* Dynamic Shift & Hourly Salary Rates */}
      <section className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
              Đơn giá lương theo ca &amp; giờ của tôi
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Cấu hình đơn giá theo các ca chính thức và lương giờ chuẩn do quản lý thiết lập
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
          {sanitizeHourlyRateVnd(myRateDoc?.hourlyRateVnd) > 0 && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50/50 dark:bg-amber-950/20 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-900 dark:text-amber-200">
                  Lương giờ chuẩn / OT
                </span>
                <span className="text-[11px] text-amber-700 dark:text-amber-400">
                  Theo giờ
                </span>
              </div>
              <div className="text-base font-bold font-mono tabular-nums text-amber-800 dark:text-amber-300">
                {formatCurrencyVND(sanitizeHourlyRateVnd(myRateDoc?.hourlyRateVnd))}/h
              </div>
            </div>
          )}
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
                          ? `Cố định hàng tháng (từ ${formatMonthMY(item.targetMonth)})`
                          : `Phát sinh tháng ${formatMonthMY(item.targetMonth)}`}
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
              Yêu cầu ứng lương kỳ {formatMonthMY(selectedMonth)}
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
            Chưa có yêu cầu ứng lương nào trong tháng {formatMonthMY(selectedMonth)}.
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
                Bảng kê lương theo ca kỳ {formatMonthMY(selectedMonth)}
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                Đã chấm: <strong className="text-zinc-900 dark:text-zinc-100">{formatCurrencyVND(myShiftSummary.workedShiftPayVnd)}</strong>
                {myShiftSummary.overtimePayVnd > 0 && (
                  <span className="ml-1.5 font-semibold text-amber-700 dark:text-amber-400">
                    · Tăng ca: +{formatCurrencyVND(myShiftSummary.overtimePayVnd)} ({myShiftSummary.overtimeMinutesTotal}p)
                  </span>
                )}
                {' · '}Dự kiến đủ lịch: <strong className="text-zinc-900 dark:text-zinc-100">{formatCurrencyVND(myShiftSummary.projectedShiftPayVnd)}</strong>
                {myShiftSummary.anomalyCount > 0 && (
                  <span className="ml-2 font-semibold text-red-600 dark:text-red-400">
                    · {myShiftSummary.anomalyCount} ca lỗi giờ vào/ra (tạm giữ 0h)
                  </span>
                )}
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
                    {formatDateDMY(s.workDate)} · {s.shiftName} ({s.startTime}–{s.endTime})
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {kioskNameMap.get(s.kioskId) || 'Điểm làm việc'} ·{' '}
                    {s.hasTimeAnomaly ? (
                      <span className="font-semibold text-red-600 dark:text-red-400">
                        Giờ vào/ra bất thường — tạm giữ 0h chờ quản lý kiểm tra
                      </span>
                    ) : s.hasCheckedIn ? (
                      s.hasCheckedOut ? (
                        `Đã hoàn thành (${s.workedHours}h)`
                      ) : (
                        `Đang trong ca (${s.workedHours}h)`
                      )
                    ) : (
                      'Chưa chấm công'
                    )}
                  </div>
                  {s.overtimePayVnd > 0 && (
                    <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
                      Tăng ca đã duyệt: {s.overtimeMinutes}p × {s.overtimeMultiplier}x (+{formatCurrencyVND(s.overtimePayVnd)})
                    </div>
                  )}
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="font-bold text-zinc-900 dark:text-zinc-100">
                    {formatCurrencyVND(s.accruedToNowPayVnd + (s.overtimePayVnd || 0))}
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    Dự kiến: {formatCurrencyVND(s.projectedPayVnd + (s.overtimePayVnd || 0))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {/* Official Payslip Detail Modal */}
      {detailPayslip && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="my-official-payslip-detail-title"
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div className="w-full max-w-3xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#fdfcfa] dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-800 p-4 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3
                  id="my-official-payslip-detail-title"
                  className="text-base font-bold text-zinc-900 dark:text-zinc-50 truncate"
                >
                  Chi tiết phiếu lương tháng {formatMonthMY(detailPayslip.targetMonth)} ·{' '}
                  {detailPayslip.storeName || detailPayslip.storeId}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                  Lần chốt #{detailPayslip.revision} ·{' '}
                  {detailPayslip.periodStatus === 'locked'
                    ? 'Đã chốt chính thức'
                    : 'Đã mở lại điều chỉnh'}{' '}
                  · Ngày công chuẩn {detailPayslip.standardDays} ngày ·{' '}
                  {payslipAckStatusLabel(detailPayslip.staffAckStatus)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailPayslip(null)}
                aria-label="Đóng chi tiết phiếu lương"
                className="min-w-[36px] min-h-[36px] rounded-xl border border-[#e6dfd3] dark:border-zinc-700 flex items-center justify-center text-zinc-500 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Thực lĩnh chính thức
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#c2410c] dark:text-orange-400">
                  {formatCurrencyVND(detailPayslip.netPayVnd)}
                </div>
              </div>
              <button
                type="button"
                disabled={exportingPayslipId === detailPayslip.id}
                onClick={() => void handleExportPayslipPdf(detailPayslip)}
                className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {exportingPayslipId === detailPayslip.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileDown className="w-3.5 h-3.5" />
                )}
                <span>Tải PDF phiếu lương</span>
              </button>
            </div>

            {detailPayslip.lineItems.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                  Phụ cấp, thưởng, khấu trừ &amp; ứng lương
                </h4>
                <div className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 divide-y divide-[#efe8dc] dark:divide-zinc-800 bg-white dark:bg-zinc-950">
                  {detailPayslip.lineItems.map((item, idx) => {
                    const isMinus = item.kind === 'deduction' || item.kind === 'advance';
                    const kindText =
                      item.kind === 'allowance'
                        ? 'Phụ cấp'
                        : item.kind === 'bonus'
                        ? 'Thưởng'
                        : item.kind === 'deduction'
                        ? 'Khấu trừ'
                        : 'Ứng lương';
                    return (
                      <div
                        key={`${item.kind}_${idx}`}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {kindText}
                            {item.note ? ` · ${item.note}` : ''}
                          </div>
                        </div>
                        <span
                          className={`font-mono font-bold tabular-nums shrink-0 ${
                            isMinus
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {isMinus ? '−' : '+'}
                          {formatCurrencyVND(item.amount)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                Bảng kê từng ca làm việc ({detailPayslip.shiftSummaries.length} ca)
              </h4>
              {detailPayslip.shiftSummaries.length === 0 ? (
                <div className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 p-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  Không có ca làm việc nào trong kỳ chốt này.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-950">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#efe8dc] dark:border-zinc-800 bg-[#f6f1e8] dark:bg-zinc-900 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                        <th className="py-2 px-3">Ngày</th>
                        <th className="py-2 px-3">Quầy &amp; Ca</th>
                        <th className="py-2 px-3 text-right">Giờ công</th>
                        <th className="py-2 px-3 text-right">Đơn giá</th>
                        <th className="py-2 px-3 text-right">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#efe8dc] dark:divide-zinc-800">
                      {detailPayslip.shiftSummaries.map((s) => (
                        <tr key={s.shiftId}>
                          <td className="py-2 px-3 font-mono tabular-nums text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                            {formatDateDMY(s.workDate)}
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                              {s.shiftName} ({s.startTime}–{s.endTime})
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {s.kioskName || s.kioskId}
                              {s.hasTimeAnomaly
                                ? ' · Lỗi giờ vào/ra (0h)'
                                : !s.hasCheckedIn
                                ? ' · Chưa chấm công'
                                : !s.hasCheckedOut
                                ? ' · Thiếu check-out'
                                : ''}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                            {s.hasCheckedIn ? `${s.workedHours}h` : '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                            {formatCurrencyVND(s.rateAmount)}/{s.unitType === 'per_hour' ? 'h' : 'ca'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                            {formatCurrencyVND(s.payVnd)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
