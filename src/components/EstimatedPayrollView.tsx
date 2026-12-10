import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BadgePercent,
  Calculator,
  CalendarClock,
  ChevronRight,
  Coins,
  Download,
  FileSpreadsheet,
  Search,
  Sparkles,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  KioskAttendance,
  KioskShift,
  PayrollAdjustmentEntry,
  PayrollStandardDaysConfig,
  SalaryAdvanceRequest,
  StaffPayrollRateConfig,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
  UserRole,
} from '../shared/types';
import {
  canActorManageUnitScope,
  normalizeUserRole,
} from '../lib/firestoreValidation';
import {
  computeMonthlyEstimatedPayroll,
  type EstimatedPayrollRow,
} from '../utils/payrollUtils';
import { roleLabel } from '../utils/scheduleUtils';
import { formatCurrencyVND } from '../utils/takeawayUtils';
import { ClearableInput } from './ClearableFields';

interface EstimatedPayrollViewProps {
  currentUser: UserProfile;
  sessionRole: UserRole;
  assignedStoreIds?: string[];
  assignedKioskIds: string[];
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  users: UserProfile[];
  shifts: KioskShift[];
  attendances: KioskAttendance[];
  standardDaysConfigs: PayrollStandardDaysConfig[];
  staffPayrollRates: StaffPayrollRateConfig[];
  payrollEntries: PayrollAdjustmentEntry[];
  salaryAdvanceRequests: SalaryAdvanceRequest[];
  initialStoreFilter?: string;
  onOpenPayrollConfig?: () => void;
  onBack: () => void;
}

function getCurrentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export const EstimatedPayrollView: React.FC<EstimatedPayrollViewProps> = ({
  currentUser,
  sessionRole,
  assignedStoreIds = [],
  assignedKioskIds,
  stores,
  kiosks,
  users,
  shifts,
  attendances,
  standardDaysConfigs,
  staffPayrollRates,
  payrollEntries,
  salaryAdvanceRequests,
  initialStoreFilter = 'all',
  onOpenPayrollConfig,
  onBack,
}) => {
  const [targetMonth, setTargetMonth] = useState<string>(() => getCurrentYearMonth());
  const [storeFilter, setStoreFilter] = useState<string>(() => initialStoreFilter || 'all');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [detailRow, setDetailRow] = useState<EstimatedPayrollRow | null>(null);

  const normalizedActorRole = normalizeUserRole(sessionRole);
  const scopeDescription = useMemo(() => {
    if (normalizedActorRole === 'admin' || normalizedActorRole === 'owner') {
      return 'Toàn hệ thống (tất cả đơn vị và mọi chức vụ)';
    }
    if (normalizedActorRole === 'chain_manager') {
      return 'Chuỗi phụ trách (Quản lý cửa hàng, Quản lý quán và Nhân viên trực thuộc)';
    }
    if (normalizedActorRole === 'store_manager' || normalizedActorRole === 'shop_manager') {
      return 'Nhân viên thuộc các cửa hàng / quầy đang quản lý';
    }
    return 'Dữ liệu cá nhân';
  }, [normalizedActorRole]);

  const scopedStores = useMemo(() => {
    return stores.filter(
      (s) =>
        s.isActive &&
        canActorManageUnitScope({
          actorRole: sessionRole,
          actorAssignedStoreIds: assignedStoreIds,
          actorAssignedKioskIds: assignedKioskIds,
          storeId: s.id,
        })
    );
  }, [stores, sessionRole, assignedStoreIds, assignedKioskIds]);

  const kioskNameMap = useMemo(() => new Map(kiosks.map((k) => [k.id, k.name])), [kiosks]);

  const baseSummary = useMemo(
    () =>
      computeMonthlyEstimatedPayroll({
        targetMonth,
        actorUserId: currentUser.id,
        actorUid: currentUser.linkedUid,
        actorRole: sessionRole,
        actorStoreId: currentUser.storeId,
        actorDepartment: currentUser.department,
        actorAssignedStoreIds: assignedStoreIds,
        actorAssignedKioskIds: assignedKioskIds,
        users,
        stores,
        kiosks,
        shifts,
        attendances,
        standardDaysConfigs,
        staffPayrollRates,
        payrollEntries,
        salaryAdvanceRequests,
      }),
    [
      targetMonth,
      currentUser.id,
      currentUser.linkedUid,
      currentUser.storeId,
      currentUser.department,
      sessionRole,
      assignedStoreIds,
      assignedKioskIds,
      users,
      stores,
      kiosks,
      shifts,
      attendances,
      standardDaysConfigs,
      staffPayrollRates,
      payrollEntries,
      salaryAdvanceRequests,
    ]
  );

  const availableRoles = useMemo(() => {
    const roles = new Set<UserRole>();
    for (const r of baseSummary.rows) {
      roles.add(normalizeUserRole(r.role));
    }
    return Array.from(roles);
  }, [baseSummary.rows]);

  const summary = useMemo(
    () =>
      computeMonthlyEstimatedPayroll({
        targetMonth,
        actorUserId: currentUser.id,
        actorUid: currentUser.linkedUid,
        actorRole: sessionRole,
        actorStoreId: currentUser.storeId,
        actorDepartment: currentUser.department,
        actorAssignedStoreIds: assignedStoreIds,
        actorAssignedKioskIds: assignedKioskIds,
        users,
        stores,
        kiosks,
        shifts,
        attendances,
        standardDaysConfigs,
        staffPayrollRates,
        payrollEntries,
        salaryAdvanceRequests,
        storeFilter,
        roleFilter,
        searchQuery,
      }),
    [
      targetMonth,
      currentUser.id,
      currentUser.linkedUid,
      currentUser.storeId,
      currentUser.department,
      sessionRole,
      assignedStoreIds,
      assignedKioskIds,
      users,
      stores,
      kiosks,
      shifts,
      attendances,
      standardDaysConfigs,
      staffPayrollRates,
      payrollEntries,
      salaryAdvanceRequests,
      storeFilter,
      roleFilter,
      searchQuery,
    ]
  );

  const totalsShiftCounts = useMemo(() => {
    let worked = 0;
    let scheduled = 0;
    let workedHours = 0;
    for (const row of summary.rows) {
      worked += row.workedShiftCount;
      scheduled += row.scheduledShiftCount;
      workedHours += row.workedHoursTotal;
    }
    return {
      worked,
      scheduled,
      workedHours: Math.round(workedHours * 10) / 10,
    };
  }, [summary.rows]);

  const handleExportCsv = () => {
    const headers = [
      'Mã NV',
      'Họ và tên',
      'Chức vụ',
      'Đơn vị',
      'Ngày công chuẩn',
      'Ca đã chấm công',
      'Ca xếp lịch',
      'Giờ công thực tế',
      'Lương ca tạm tính (VNĐ)',
      'Lương ca dự kiến tháng (VNĐ)',
      'Phụ cấp (VNĐ)',
      'Thưởng (VNĐ)',
      'Khấu trừ (VNĐ)',
      'Đã ứng lương (VNĐ)',
      'Thực nhận tới hiện tại (VNĐ)',
      'Dự kiến cả tháng (VNĐ)',
    ];
    const escapeCell = (val: string | number) => {
      const str = String(val ?? '');
      if (/[",\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const lines = [
      headers.map(escapeCell).join(','),
      ...summary.rows.map((r) =>
        [
          r.user.staffCode || '',
          r.user.internalName,
          roleLabel(r.role),
          r.primaryStoreName,
          r.standardDays,
          r.workedShiftCount,
          r.scheduledShiftCount,
          r.workedHoursTotal,
          r.workedShiftPayVnd,
          r.projectedShiftPayVnd,
          r.allowancesVnd,
          r.bonusesVnd,
          r.deductionsVnd,
          r.advancesVnd,
          r.estimatedNetToDateVnd,
          r.projectedMonthlyNetVnd,
        ]
          .map(escapeCell)
          .join(',')
      ),
    ];
    const csvContent = '\uFEFF' + lines.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bang-tinh-luong-du-kien-${targetMonth}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Quay lại"
              className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl border border-[#e6dfd3] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-orange-500/70 text-zinc-700 dark:text-zinc-200 inline-flex items-center justify-center cursor-pointer touch-manipulation shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[#c2410c] dark:text-orange-400 shrink-0" />
                <h2 className="text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
                  Bảng tính lương dự kiến
                </h2>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                Phạm vi dữ liệu: {scopeDescription}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenPayrollConfig && (
              <button
                type="button"
                onClick={onOpenPayrollConfig}
                className="min-h-[38px] px-3.5 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-orange-500 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
              >
                <BadgePercent className="w-3.5 h-3.5 text-[#c2410c] dark:text-orange-400" />
                <span>Cấu hình lương</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={summary.rows.length === 0}
              className="min-h-[38px] px-3.5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:bg-zinc-300 dark:disabled:bg-zinc-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất CSV</span>
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-[#efe8dc] dark:border-zinc-800">
          <div>
            <label htmlFor="est-payroll-month" className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
              Kỳ lương tháng
            </label>
            <input
              id="est-payroll-month"
              type="month"
              value={targetMonth}
              onChange={(e) => setTargetMonth(e.target.value || getCurrentYearMonth())}
              className="w-full h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div>
            <label htmlFor="est-payroll-store" className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
              Đơn vị / Cửa hàng
            </label>
            <select
              id="est-payroll-store"
              value={storeFilter}
              onChange={(e) => setStoreFilter(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100"
            >
              <option value="all">Tất cả đơn vị ({scopedStores.length})</option>
              {scopedStores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} {s.code ? `(${s.code})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="est-payroll-role" className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
              Chức vụ
            </label>
            <select
              id="est-payroll-role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
              className="w-full h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100"
            >
              <option value="all">Tất cả chức vụ</option>
              {availableRoles.map((r) => (
                <option key={r} value={r}>
                  {roleLabel(r)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="est-payroll-search" className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
              Tìm nhân sự
            </label>
            <ClearableInput
              id="est-payroll-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onClear={() => setSearchQuery('')}
              clearButtonLabel="Xóa từ khóa tìm kiếm"
              leftIcon={<Search className="w-3.5 h-3.5 text-zinc-400" />}
              placeholder="Tên, mã NV, tài khoản..."
              className="w-full h-10 pl-9 pr-3 text-xs bg-white dark:bg-zinc-950 border border-[#dfd5c5] dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100"
            />
          </div>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-gradient-to-br from-[#ea580c] to-[#c2410c] text-white p-4">
          <div className="flex items-center justify-between gap-2 text-orange-100">
            <span className="text-xs font-semibold">Tổng thực nhận tới hiện tại</span>
            <Wallet className="w-4 h-4 shrink-0" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1.5">
            {formatCurrencyVND(summary.totalEstimatedNetToDateVnd)}
          </div>
          <div className="text-[11px] text-orange-100/90 mt-1 tabular-nums">
            Lương ca đã chấm: {formatCurrencyVND(summary.totalWorkedShiftPayVnd)}
          </div>
        </div>

        <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between gap-2 text-zinc-500 dark:text-zinc-400">
            <span className="text-xs font-semibold">Dự kiến tổng quỹ lương tháng</span>
            <FileSpreadsheet className="w-4 h-4 text-[#c2410c] dark:text-orange-400 shrink-0" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-50 mt-1.5">
            {formatCurrencyVND(summary.totalProjectedMonthlyNetVnd)}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
            Lương ca đủ lịch: {formatCurrencyVND(summary.totalProjectedShiftPayVnd)}
          </div>
        </div>

        <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between gap-2 text-zinc-500 dark:text-zinc-400">
            <span className="text-xs font-semibold">Nhân sự &amp; Ca làm kỳ {targetMonth}</span>
            <Users className="w-4 h-4 text-[#c2410c] dark:text-orange-400 shrink-0" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-50 mt-1.5">
            {summary.staffCount} nhân sự
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
            Đã chấm {totalsShiftCounts.worked}/{totalsShiftCounts.scheduled} ca · {totalsShiftCounts.workedHours}h · {summary.unconfiguredStaffCount} chưa đặt đơn giá
          </div>
        </div>

        <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between gap-2 text-zinc-500 dark:text-zinc-400">
            <span className="text-xs font-semibold">Cộng thêm &amp; Khấu trừ</span>
            <Coins className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1.5">
            +{formatCurrencyVND(summary.totalAllowancesVnd + summary.totalBonusesVnd)}
          </div>
          <div className="text-[11px] text-rose-700 dark:text-rose-400 font-medium mt-1 tabular-nums">
            Khấu trừ &amp; Ứng: −{formatCurrencyVND(summary.totalDeductionsVnd + summary.totalAdvancesVnd)}
          </div>
        </div>
      </div>

      {/* Empty State or Payroll Ledger */}
      {summary.rows.length === 0 ? (
        <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            Không có nhân sự nào trong phạm vi lọc
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Hãy kiểm tra lại bộ lọc đơn vị, chức vụ hoặc thiết lập đơn giá ca trong mục Cấu hình lương.
          </p>
          {onOpenPayrollConfig && (
            <button
              type="button"
              onClick={onOpenPayrollConfig}
              className="mt-2 min-h-[38px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <BadgePercent className="w-3.5 h-3.5" />
              <span>Mở Cấu hình lương</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#e6dfd3] dark:border-zinc-800 bg-[#f6f1e8]/70 dark:bg-zinc-900/70 text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                    <th className="py-3 px-4">Nhân sự</th>
                    <th className="py-3 px-3 text-right">Công chuẩn / Ca</th>
                    <th className="py-3 px-3 text-right">Lương ca đã chấm</th>
                    <th className="py-3 px-3 text-right">Phụ cấp &amp; Thưởng</th>
                    <th className="py-3 px-3 text-right">Khấu trừ &amp; Ứng</th>
                    <th className="py-3 px-3 text-right">Thực nhận tạm tính</th>
                    <th className="py-3 px-4 text-right">Dự kiến cả tháng</th>
                    <th className="py-3 px-3 text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efe8dc] dark:divide-zinc-800 text-xs">
                  {summary.rows.map((row) => (
                    <tr
                      key={row.user.id}
                      onClick={() => setDetailRow(row)}
                      className="hover:bg-[#f6f1e8]/60 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <div className="font-bold text-zinc-900 dark:text-zinc-50">
                          {row.user.internalName}
                          {row.user.staffCode ? (
                            <span className="ml-1.5 text-[11px] font-mono font-semibold text-[#c2410c] dark:text-orange-400">
                              {row.user.staffCode}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {roleLabel(row.role)} · {row.primaryStoreName}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                        <div>
                          {row.workedShiftCount}/{row.scheduledShiftCount} ca
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {row.workedHoursTotal}h · {row.standardDays}d chuẩn
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                        <div>{formatCurrencyVND(row.workedShiftPayVnd)}</div>
                        {!row.hasRateConfigured && (
                          <div className="text-[10px] font-sans text-amber-700 dark:text-amber-400">
                            Chưa cấu hình giá ca
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                        +{formatCurrencyVND(row.allowancesVnd + row.bonusesVnd)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-rose-700 dark:text-rose-400">
                        −{formatCurrencyVND(row.deductionsVnd + row.advancesVnd)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-[#c2410c] dark:text-orange-400">
                        {formatCurrencyVND(row.estimatedNetToDateVnd)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-zinc-700 dark:text-zinc-300">
                        {formatCurrencyVND(row.projectedMonthlyNetVnd)}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDetailRow(row);
                          }}
                          className="min-h-[32px] px-2.5 rounded-lg border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-orange-500 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Chi tiết</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-2.5">
            {summary.rows.map((row) => (
              <button
                key={row.user.id}
                type="button"
                onClick={() => setDetailRow(row)}
                className="w-full text-left rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 space-y-2.5 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-zinc-900 dark:text-zinc-50 truncate">
                      {row.user.internalName}
                      {row.user.staffCode ? ` (${row.user.staffCode})` : ''}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                      {roleLabel(row.role)} · {row.primaryStoreName}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-mono font-bold tabular-nums text-[#c2410c] dark:text-orange-400">
                      {formatCurrencyVND(row.estimatedNetToDateVnd)}
                    </div>
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                      Dự kiến: {formatCurrencyVND(row.projectedMonthlyNetVnd)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#efe8dc] dark:border-zinc-800 text-[11px] tabular-nums">
                  <div>
                    <div className="text-zinc-500 dark:text-zinc-400">Lương ca</div>
                    <div className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatCurrencyVND(row.workedShiftPayVnd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-zinc-500 dark:text-zinc-400">PC &amp; Thưởng</div>
                    <div className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      +{formatCurrencyVND(row.allowancesVnd + row.bonusesVnd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-zinc-500 dark:text-zinc-400">Trừ &amp; Ứng</div>
                    <div className="font-mono font-semibold text-rose-700 dark:text-rose-400">
                      −{formatCurrencyVND(row.deductionsVnd + row.advancesVnd)}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      {/* DETAIL MODAL */}
      {detailRow && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-3xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#fdfcfa] dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-800 shadow-2xl p-4 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50 truncate">
                  Chi tiết bảng lương kỳ {targetMonth} · {detailRow.user.internalName}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {roleLabel(detailRow.role)} · {detailRow.primaryStoreName} · Chuẩn {detailRow.standardDays} ngày công ({detailRow.standardDaysSourceLabel})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                aria-label="Đóng chi tiết bảng lương"
                className="min-w-[36px] min-h-[36px] rounded-xl border border-[#e6dfd3] dark:border-zinc-700 flex items-center justify-center text-zinc-500 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Lương ca tạm tính</div>
                <div className="text-sm font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100 mt-0.5">
                  {formatCurrencyVND(detailRow.workedShiftPayVnd)}
                </div>
                <div className="text-[10px] text-zinc-400 tabular-nums">
                  {detailRow.workedShiftCount}/{detailRow.scheduledShiftCount} ca ({detailRow.workedHoursTotal}h)
                </div>
              </div>
              <div className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Phụ cấp &amp; Thưởng</div>
                <div className="text-sm font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                  +{formatCurrencyVND(detailRow.allowancesVnd + detailRow.bonusesVnd)}
                </div>
                <div className="text-[10px] text-zinc-400 tabular-nums">
                  PC {formatCurrencyVND(detailRow.allowancesVnd)} · Thưởng {formatCurrencyVND(detailRow.bonusesVnd)}
                </div>
              </div>
              <div className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Khấu trừ &amp; Đã ứng</div>
                <div className="text-sm font-mono font-bold tabular-nums text-rose-700 dark:text-rose-400 mt-0.5">
                  −{formatCurrencyVND(detailRow.deductionsVnd + detailRow.advancesVnd)}
                </div>
                <div className="text-[10px] text-zinc-400 tabular-nums">
                  Trừ {formatCurrencyVND(detailRow.deductionsVnd)} · Ứng {formatCurrencyVND(detailRow.advancesVnd)}
                </div>
              </div>
              <div className="rounded-xl border border-orange-300 dark:border-orange-500/40 bg-orange-50/70 dark:bg-orange-950/20 p-3">
                <div className="text-[11px] text-[#c2410c] dark:text-orange-300 font-semibold">Thực nhận tạm tính</div>
                <div className="text-sm font-mono font-bold tabular-nums text-[#c2410c] dark:text-orange-400 mt-0.5">
                  {formatCurrencyVND(detailRow.estimatedNetToDateVnd)}
                </div>
                <div className="text-[10px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                  Đủ lịch: {formatCurrencyVND(detailRow.projectedMonthlyNetVnd)}
                </div>
              </div>
            </div>

            {/* Shift Breakdown */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-zinc-900 dark:text-zinc-100 inline-flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-[#c2410c] dark:text-orange-400" />
                  <span>Chi tiết ca làm trong tháng ({detailRow.shiftDetails.length} ca)</span>
                </h4>
              </div>

              {detailRow.shiftDetails.length === 0 ? (
                <div className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 text-xs text-zinc-500 dark:text-zinc-400 text-center">
                  Nhân sự chưa được phân ca làm việc nào trong tháng {targetMonth}.
                </div>
              ) : (
                <div className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden divide-y divide-[#efe8dc] dark:divide-zinc-800 max-h-64 overflow-y-auto">
                  {detailRow.shiftDetails.map((s) => (
                    <div key={s.shiftId} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {s.workDate} · {s.shiftName} ({s.startTime}–{s.endTime})
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {kioskNameMap.get(s.kioskId) || 'Quầy Takeaway'} ·{' '}
                          {s.isConfigured
                            ? `${s.matchedSlotName}: ${formatCurrencyVND(s.rateAmount)}/${s.unitType === 'per_hour' ? 'h' : 'ca'}`
                            : 'Chưa đặt đơn giá ca'}
                          {' · '}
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
              )}
            </div>

            {/* Adjustments & Advances */}
            {(detailRow.activeAllowances.length > 0 ||
              detailRow.activeBonuses.length > 0 ||
              detailRow.activeDeductions.length > 0 ||
              detailRow.approvedAdvances.length > 0) && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-zinc-900 dark:text-zinc-100 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#c2410c] dark:text-orange-400" />
                  <span>Các khoản phụ cấp, thưởng, khấu trừ &amp; ứng lương</span>
                </h4>
                <div className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-950 divide-y divide-[#efe8dc] dark:divide-zinc-800 text-xs">
                  {[...detailRow.activeAllowances, ...detailRow.activeBonuses].map((e) => (
                    <div key={e.id} className="px-3.5 py-2 flex items-center justify-between gap-2">
                      <span className="text-zinc-800 dark:text-zinc-200">
                        {e.kind === 'allowance' ? 'Phụ cấp' : 'Thưởng'}: {e.title}
                      </span>
                      <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        +{formatCurrencyVND(e.amount)}
                      </span>
                    </div>
                  ))}
                  {detailRow.activeDeductions.map((e) => (
                    <div key={e.id} className="px-3.5 py-2 flex items-center justify-between gap-2">
                      <span className="text-zinc-800 dark:text-zinc-200">Khấu trừ: {e.title}</span>
                      <span className="font-mono font-bold tabular-nums text-rose-700 dark:text-rose-400">
                        −{formatCurrencyVND(e.amount)}
                      </span>
                    </div>
                  ))}
                  {detailRow.approvedAdvances.map((a) => (
                    <div key={a.id} className="px-3.5 py-2 flex items-center justify-between gap-2">
                      <span className="text-zinc-800 dark:text-zinc-200">
                        Đã ứng lương ({a.status === 'disbursed' ? 'đã giải ngân' : 'đã duyệt'})
                      </span>
                      <span className="font-mono font-bold tabular-nums text-rose-700 dark:text-rose-400">
                        −{formatCurrencyVND(a.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
