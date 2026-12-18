import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BadgePercent,
  Calculator,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Coins,
  Download,
  FileCheck2,
  FileDown,
  FileSpreadsheet,
  History,
  Lock,
  MessageSquareWarning,
  Search,
  Sparkles,
  Unlock,
  Users,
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
  PayrollPeriod,
  PayrollStandardDaysConfig,
  PayslipStaffAckStatus,
  SalaryAdvanceRequest,
  StaffPayrollRateConfig,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
  UserRole,
} from '../shared/types';
import {
  canActorClosePayrollPeriod,
  canActorManageUnitScope,
  normalizePayrollPeriodStoreId,
  normalizeUserRole,
  payrollPeriodStatusLabel,
  payslipAckStatusLabel,
} from '../lib/firestoreValidation';
import {
  computeMonthlyEstimatedPayroll,
  computePayrollClosingPreview,
  type EstimatedPayrollRow,
  type PayrollClosingDiagnostics,
} from '../utils/payrollUtils';
import {
  formatDateDMY,
  formatDateTime24h,
  formatMonthMY,
  roleLabel,
} from '../utils/scheduleUtils';
import { formatCurrencyVND } from '../utils/takeawayUtils';
import { ClearableInput } from './ClearableFields';
import { MonthInputMY } from './DateTimeInputs';
import type { PayrollEstimateTrigger } from '../utils/taskNavigation';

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
  initialStoreFilter?: string;
  initialTrigger?: PayrollEstimateTrigger | null;
  isFullHistoryLoaded?: boolean;
  historyCutoffYMD?: string;
  onEnsureHistoryForDate?: (ymdOrMonth: string) => void;
  onLoadFullHistory?: () => void;
  onOpenPayrollConfig?: () => void;
  onClosePayrollPeriod?: (input: {
    targetMonth: string;
    storeIds: string[];
    closingNote?: string;
  }) => Promise<void>;
  onReopenPayrollPeriod?: (input: {
    targetMonth: string;
    storeId: string;
    reopenReason: string;
  }) => Promise<void>;
  onResolveOfficialPayslipDispute?: (input: {
    payslipId: string;
    resolutionNote: string;
  }) => Promise<void>;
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
  initialStoreFilter = 'all',
  initialTrigger = null,
  isFullHistoryLoaded = true,
  historyCutoffYMD,
  onEnsureHistoryForDate,
  onLoadFullHistory,
  onOpenPayrollConfig,
  onClosePayrollPeriod,
  onReopenPayrollPeriod,
  onResolveOfficialPayslipDispute,
  onBack,
}) => {
  const [targetMonth, setTargetMonth] = useState<string>(
    () => initialTrigger?.monthYM || getCurrentYearMonth()
  );
  const [storeFilter, setStoreFilter] = useState<string>(
    () => initialTrigger?.storeFilter || initialStoreFilter || 'all'
  );
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [ackFilter, setAckFilter] = useState<'all' | PayslipStaffAckStatus>(
    () => initialTrigger?.ackFilter || 'all'
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [detailRow, setDetailRow] = useState<EstimatedPayrollRow | null>(null);
  const [exportingKind, setExportingKind] = useState<'excel' | 'pdf' | 'official_pdf' | null>(null);

  // Closing & Reopening Modal State
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [selectedCloseStoreIds, setSelectedCloseStoreIds] = useState<string[]>([]);
  const [closingNote, setClosingNote] = useState('');
  const [closingBusy, setClosingBusy] = useState(false);
  const [closingError, setClosingError] = useState('');

  const [reopenModalStoreId, setReopenModalStoreId] = useState<string | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [reopenBusy, setReopenBusy] = useState(false);
  const [reopenError, setReopenError] = useState('');

  const [resolutionDraftByPayslip, setResolutionDraftByPayslip] = useState<Record<string, string>>({});
  const [resolvingPayslipId, setResolvingPayslipId] = useState<string | null>(null);
  const [resolutionError, setResolutionError] = useState('');

  useEffect(() => {
    onEnsureHistoryForDate?.(targetMonth);
  }, [targetMonth, onEnsureHistoryForDate]);

  useEffect(() => {
    if (!initialTrigger) return;
    if (initialTrigger.monthYM) {
      setTargetMonth(initialTrigger.monthYM);
    }
    if (initialTrigger.storeFilter) {
      setStoreFilter(initialTrigger.storeFilter);
    }
    if (initialTrigger.ackFilter) {
      setAckFilter(initialTrigger.ackFilter);
      if (initialTrigger.ackFilter !== 'all') {
        window.setTimeout(() => {
          document
            .getElementById('payroll-ack-section')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 100);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTrigger?.nonce]);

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

  const kioskNameMap = useMemo(() => {
    const map = new Map(kiosks.map((k) => [k.id, k.name]));
    for (const op of openings) {
      map.set(`opening_${op.id}`, `Khai trương · ${op.locationName || op.customerName || op.id}`);
    }
    return map;
  }, [kiosks, openings]);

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
        overtimeRequests,
        openings,
        assignments,
        openingAttendances,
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
      overtimeRequests,
      openings,
      assignments,
      openingAttendances,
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
        overtimeRequests,
        openings,
        assignments,
        openingAttendances,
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
      overtimeRequests,
      openings,
      assignments,
      openingAttendances,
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

  const selectedStoreKey = useMemo(() => {
    if (storeFilter === 'all') return 'all';
    if (storeFilter === '__unassigned__') return 'unassigned';
    return normalizePayrollPeriodStoreId(storeFilter);
  }, [storeFilter]);

  const closableUnits = useMemo(() => {
    const units: Array<{ id: string; name: string }> = [];
    for (const s of scopedStores) {
      if (
        canActorClosePayrollPeriod({
          actorRole: sessionRole,
          actorAssignedStoreIds: assignedStoreIds,
          actorStoreId: currentUser.storeId,
          storeId: s.id,
        })
      ) {
        units.push({ id: s.id, name: s.name });
      }
    }
    const hasUnassignedStaff = baseSummary.rows.some((r) => r.storeIds.length === 0);
    if (
      (hasUnassignedStaff || storeFilter === '__unassigned__') &&
      canActorClosePayrollPeriod({
        actorRole: sessionRole,
        actorAssignedStoreIds: assignedStoreIds,
        actorStoreId: currentUser.storeId,
        storeId: 'unassigned',
      })
    ) {
      units.push({ id: 'unassigned', name: 'Nhân sự chưa gán đơn vị' });
    }
    return units;
  }, [scopedStores, sessionRole, assignedStoreIds, currentUser.storeId, baseSummary.rows, storeFilter]);

  const monthPeriods = useMemo(
    () => payrollPeriods.filter((p) => p.targetMonth === targetMonth),
    [payrollPeriods, targetMonth]
  );

  const periodByStoreId = useMemo(() => {
    const map = new Map<string, PayrollPeriod>();
    for (const p of monthPeriods) {
      map.set(normalizePayrollPeriodStoreId(p.storeId), p);
    }
    return map;
  }, [monthPeriods]);

  const currentPeriod = useMemo(() => {
    if (selectedStoreKey === 'all') return null;
    return periodByStoreId.get(selectedStoreKey) || null;
  }, [selectedStoreKey, periodByStoreId]);

  const canCloseSelectedUnit = useMemo(() => {
    if (selectedStoreKey === 'all') return closableUnits.length > 0;
    return canActorClosePayrollPeriod({
      actorRole: sessionRole,
      actorAssignedStoreIds: assignedStoreIds,
      actorStoreId: currentUser.storeId,
      storeId: selectedStoreKey,
    });
  }, [selectedStoreKey, closableUnits.length, sessionRole, assignedStoreIds, currentUser.storeId]);

  const unlockedClosableUnits = useMemo(
    () => closableUnits.filter((u) => periodByStoreId.get(u.id)?.status !== 'locked'),
    [closableUnits, periodByStoreId]
  );

  const lockedClosableUnits = useMemo(
    () => closableUnits.filter((u) => periodByStoreId.get(u.id)?.status === 'locked'),
    [closableUnits, periodByStoreId]
  );

  const scopedStoreIdsSet = useMemo(() => {
    const set = new Set(scopedStores.map((s) => s.id));
    if (normalizedActorRole === 'admin' || normalizedActorRole === 'owner' || (normalizedActorRole === 'chain_manager' && assignedStoreIds.length === 0)) {
      set.add('unassigned');
    }
    return set;
  }, [scopedStores, normalizedActorRole, assignedStoreIds.length]);

  const monthPayslips = useMemo(() => {
    return officialPayslips.filter((p) => {
      if (p.targetMonth !== targetMonth) return false;
      const pStore = normalizePayrollPeriodStoreId(p.storeId);
      if (selectedStoreKey === 'all') {
        return scopedStoreIdsSet.has(pStore);
      }
      return pStore === selectedStoreKey;
    });
  }, [officialPayslips, targetMonth, selectedStoreKey, scopedStoreIdsSet]);

  const payslipsByUserId = useMemo(() => {
    const map = new Map<string, OfficialPayslip[]>();
    for (const p of monthPayslips) {
      const list = map.get(p.userId) || [];
      list.push(p);
      map.set(p.userId, list);
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) =>
          (a.periodStatus === 'locked' ? 0 : 1) - (b.periodStatus === 'locked' ? 0 : 1) ||
          b.revision - a.revision
      );
    }
    return map;
  }, [monthPayslips]);

  const ackCounts = useMemo(() => {
    const counts = { all: summary.rows.length, pending: 0, confirmed: 0, disputed: 0 };
    for (const row of summary.rows) {
      const list = payslipsByUserId.get(row.user.id) || [];
      const activeOrLatest = list.find((p) => p.periodStatus === 'locked') || list[0];
      if (!activeOrLatest) continue;
      if (activeOrLatest.staffAckStatus === 'confirmed') counts.confirmed += 1;
      else if (activeOrLatest.staffAckStatus === 'disputed') counts.disputed += 1;
      else counts.pending += 1;
    }
    return counts;
  }, [summary.rows, payslipsByUserId]);

  const displayedRows = useMemo(() => {
    if (ackFilter === 'all') return summary.rows;
    return summary.rows.filter((row) => {
      const list = payslipsByUserId.get(row.user.id) || [];
      const primary = list.find((p) => p.periodStatus === 'locked') || list[0];
      return primary?.staffAckStatus === ackFilter;
    });
  }, [summary.rows, ackFilter, payslipsByUserId]);

  useEffect(() => {
    if (
      monthPayslips.length === 0 &&
      ackFilter !== 'all' &&
      !(initialTrigger?.ackFilter === ackFilter && (!initialTrigger.monthYM || initialTrigger.monthYM === targetMonth))
    ) {
      setAckFilter('all');
    }
  }, [monthPayslips.length, ackFilter, initialTrigger, targetMonth]);

  const closePreviews = useMemo<PayrollClosingDiagnostics[]>(() => {
    if (!closeModalOpen || selectedCloseStoreIds.length === 0) return [];
    return selectedCloseStoreIds.map((storeId) =>
      computePayrollClosingPreview({
        targetMonth,
        storeId,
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
        overtimeRequests,
        openings,
        assignments,
        openingAttendances,
        standardDaysConfigs,
        staffPayrollRates,
        payrollEntries,
        salaryAdvanceRequests,
        payrollPeriods,
      })
    );
  }, [
    closeModalOpen,
    selectedCloseStoreIds,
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
    overtimeRequests,
    openings,
    assignments,
    openingAttendances,
    standardDaysConfigs,
    staffPayrollRates,
    payrollEntries,
    salaryAdvanceRequests,
    payrollPeriods,
  ]);

  const closeAggregateStats = useMemo(() => {
    const unconfiguredNames = new Set<string>();
    let staffCount = 0;
    let totalNetPayVnd = 0;
    let missingCheckOutShiftCount = 0;
    let anomalyShiftCount = 0;
    for (const p of closePreviews) {
      staffCount += p.staffCount;
      totalNetPayVnd += p.totalNetPayVnd;
      missingCheckOutShiftCount += p.missingCheckOutShiftCount;
      anomalyShiftCount += p.anomalyShiftCount;
      for (const name of p.unconfiguredStaffNames) {
        unconfiguredNames.add(name);
      }
    }
    return {
      staffCount,
      totalNetPayVnd,
      missingCheckOutShiftCount,
      anomalyShiftCount,
      unconfiguredStaffNames: Array.from(unconfiguredNames),
    };
  }, [closePreviews]);

  const openCloseModal = () => {
    setClosingError('');
    setClosingNote('');
    if (selectedStoreKey !== 'all') {
      setSelectedCloseStoreIds([selectedStoreKey]);
    } else {
      setSelectedCloseStoreIds(unlockedClosableUnits.map((u) => u.id));
    }
    setCloseModalOpen(true);
  };

  const handleConfirmClosePeriod = async () => {
    if (!onClosePayrollPeriod || closingBusy) return;
    if (selectedCloseStoreIds.length === 0) {
      setClosingError('Vui lòng chọn ít nhất 1 đơn vị cần chốt kỳ lương.');
      return;
    }
    setClosingBusy(true);
    setClosingError('');
    try {
      await onClosePayrollPeriod({
        targetMonth,
        storeIds: selectedCloseStoreIds,
        closingNote: closingNote.trim() || undefined,
      });
      setCloseModalOpen(false);
    } catch (err) {
      setClosingError(err instanceof Error ? err.message : 'Không thể chốt kỳ lương lúc này.');
    } finally {
      setClosingBusy(false);
    }
  };

  const openReopenModal = (storeId: string) => {
    setReopenError('');
    setReopenReason('');
    setReopenModalStoreId(storeId);
  };

  const handleConfirmReopenPeriod = async () => {
    if (!onReopenPayrollPeriod || !reopenModalStoreId || reopenBusy) return;
    const cleanReason = reopenReason.trim();
    if (cleanReason.length < 3) {
      setReopenError('Vui lòng nhập lý do mở khóa kỳ lương (tối thiểu 3 ký tự).');
      return;
    }
    setReopenBusy(true);
    setReopenError('');
    try {
      await onReopenPayrollPeriod({
        targetMonth,
        storeId: reopenModalStoreId,
        reopenReason: cleanReason,
      });
      setReopenModalStoreId(null);
    } catch (err) {
      setReopenError(err instanceof Error ? err.message : 'Không thể mở khóa kỳ lương lúc này.');
    } finally {
      setReopenBusy(false);
    }
  };

  const handleExportOfficialPdf = async (payslip: OfficialPayslip) => {
    if (exportingKind) return;
    setExportingKind('official_pdf');
    try {
      const { exportOfficialPayslipToPdf } = await import('../utils/exportReports');
      await exportOfficialPayslipToPdf({ payslip });
    } finally {
      setExportingKind(null);
    }
  };

  const handleSubmitResolution = async (payslip: OfficialPayslip) => {
    if (!onResolveOfficialPayslipDispute || resolvingPayslipId) return;
    const note = (resolutionDraftByPayslip[payslip.id] ?? payslip.managerResolutionNote ?? '').trim();
    if (note.length < 3) {
      setResolutionError('Vui lòng nhập nội dung phản hồi đối chiếu (tối thiểu 3 ký tự).');
      return;
    }
    setResolvingPayslipId(payslip.id);
    setResolutionError('');
    try {
      await onResolveOfficialPayslipDispute({
        payslipId: payslip.id,
        resolutionNote: note,
      });
      setResolutionDraftByPayslip((prev) => ({ ...prev, [payslip.id]: '' }));
    } catch (err) {
      setResolutionError(err instanceof Error ? err.message : 'Không thể lưu phản hồi đối chiếu.');
    } finally {
      setResolvingPayslipId(null);
    }
  };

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
      'Phút tăng ca duyệt',
      'Lương tăng ca (VNĐ)',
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
      ...displayedRows.map((r) =>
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
          r.overtimeMinutesTotal || 0,
          r.overtimePayVnd || 0,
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

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (storeFilter === '__unassigned__') {
      parts.push('Đơn vị: Chưa gán đơn vị');
    } else if (storeFilter !== 'all') {
      const st = stores.find((s) => s.id === storeFilter);
      parts.push(`Đơn vị: ${st ? st.name : storeFilter}`);
    }
    if (roleFilter !== 'all') {
      parts.push(`Vai trò: ${roleLabel(roleFilter)}`);
    }
    if (ackFilter !== 'all') {
      parts.push(`Phiếu lương: ${payslipAckStatusLabel(ackFilter)}`);
    }
    if (searchQuery.trim()) {
      parts.push(`Tìm kiếm: "${searchQuery.trim()}"`);
    }
    return parts.join(' · ');
  }, [storeFilter, stores, roleFilter, ackFilter, searchQuery]);

  const handleExportExcel = async () => {
    if (summary.rows.length === 0 || exportingKind) return;
    setExportingKind('excel');
    try {
      const { exportEstimatedPayrollToExcel } = await import('../utils/exportReports');
      await exportEstimatedPayrollToExcel({
        summary,
        scopeLabel: scopeDescription,
        filterSummary: activeFilterSummary || undefined,
      });
    } finally {
      setExportingKind(null);
    }
  };

  const handleExportPdf = async () => {
    if (summary.rows.length === 0 || exportingKind) return;
    setExportingKind('pdf');
    try {
      const { exportEstimatedPayrollToPdf } = await import('../utils/exportReports');
      await exportEstimatedPayrollToPdf({
        summary,
        scopeLabel: scopeDescription,
        filterSummary: activeFilterSummary || undefined,
      });
    } finally {
      setExportingKind(null);
    }
  };

  const detailPayslips = useMemo(() => {
    if (!detailRow) return [];
    return payslipsByUserId.get(detailRow.user.id) || [];
  }, [detailRow, payslipsByUserId]);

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
            {!isFullHistoryLoaded && onLoadFullHistory && (
              <button
                type="button"
                onClick={onLoadFullHistory}
                title={historyCutoffYMD ? `Đang đồng bộ từ ${historyCutoffYMD}` : 'Đang đồng bộ 90 ngày gần nhất'}
                className="min-h-[38px] px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-orange-500 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
              >
                <History className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                <span>Tải lịch sử cũ</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={displayedRows.length === 0}
              className="min-h-[38px] px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-orange-500 disabled:opacity-50 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExportExcel()}
              disabled={summary.rows.length === 0 || exportingKind !== null}
              aria-label="Xuất bảng lương Excel"
              className="min-h-[38px] px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-emerald-600 disabled:opacity-50 text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{exportingKind === 'excel' ? 'Đang xuất...' : 'Xuất Excel'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExportPdf()}
              disabled={summary.rows.length === 0 || exportingKind !== null}
              aria-label="Xuất bảng lương PDF"
              className="min-h-[38px] px-3.5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:bg-zinc-300 dark:disabled:bg-zinc-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>{exportingKind === 'pdf' ? 'Đang xuất...' : 'Xuất PDF'}</span>
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-[#efe8dc] dark:border-zinc-800">
          <div>
            <label htmlFor="est-payroll-month" className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
              Kỳ lương tháng
            </label>
            <MonthInputMY
              id="est-payroll-month"
              value={targetMonth}
              onChange={(ym) => setTargetMonth(ym || getCurrentYearMonth())}
              ariaLabel="Chọn kỳ lương tháng"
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
              <option value="__unassigned__">Chưa gán đơn vị</option>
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

      {/* Period Closing Status & Controls */}
      <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {selectedStoreKey === 'all' ? (
              <>
                <span className="font-bold text-zinc-900 dark:text-zinc-50 inline-flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-[#c2410c] dark:text-orange-400 shrink-0" />
                  <span>Trạng thái chốt kỳ {formatMonthMY(targetMonth)}</span>
                </span>
                <span aria-hidden="true" className="text-zinc-400">·</span>
                <span className="font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                  {lockedClosableUnits.length}/{closableUnits.length || scopedStores.length} đơn vị đã chốt
                </span>
                {ackCounts.disputed > 0 && (
                  <>
                    <span aria-hidden="true" className="text-zinc-400">·</span>
                    <span className="font-semibold text-rose-700 dark:text-rose-400">
                      {ackCounts.disputed} phản ánh sai sót cần xử lý
                    </span>
                  </>
                )}
              </>
            ) : currentPeriod?.status === 'locked' ? (
              <>
                <span className="font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>
                    {payrollPeriodStatusLabel('locked')} (lần {currentPeriod.revision})
                  </span>
                </span>
                <span aria-hidden="true" className="text-zinc-400">·</span>
                <span className="text-zinc-600 dark:text-zinc-300 tabular-nums">
                  Chốt bởi {currentPeriod.closedByName} lúc{' '}
                  {currentPeriod.closedAt ? formatDateTime24h(currentPeriod.closedAt) : '—'}
                </span>
              </>
            ) : currentPeriod?.status === 'reopened' ? (
              <>
                <span className="font-bold text-amber-700 dark:text-amber-400 inline-flex items-center gap-1.5">
                  <Unlock className="w-4 h-4 shrink-0" />
                  <span>
                    {payrollPeriodStatusLabel('reopened')} (sau lần {currentPeriod.revision})
                  </span>
                </span>
                <span aria-hidden="true" className="text-zinc-400">·</span>
                <span className="text-zinc-600 dark:text-zinc-300">
                  Mở lại bởi {currentPeriod.reopenedByName}: {currentPeriod.reopenReason}
                </span>
              </>
            ) : (
              <>
                <span className="font-bold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5">
                  <Unlock className="w-4 h-4 text-zinc-500 shrink-0" />
                  <span>{payrollPeriodStatusLabel('open')}</span>
                </span>
                <span aria-hidden="true" className="text-zinc-400">·</span>
                <span className="text-zinc-500 dark:text-zinc-400">
                  Số liệu đang cập nhật trực tiếp theo chấm công, tăng ca, phụ cấp và ứng lương
                </span>
              </>
            )}
          </div>

          {currentPeriod?.closingNote && currentPeriod.status === 'locked' && (
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Ghi chú chốt kỳ: {currentPeriod.closingNote}
            </p>
          )}
          {selectedStoreKey !== 'all' && currentPeriod?.status === 'locked' && (
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Chấm công, điều chỉnh công, phân ca/đổi ca, phụ cấp/thưởng/khấu trừ và ứng lương tháng {formatMonthMY(targetMonth)} của đơn vị này đang được khóa.
            </p>
          )}
          {!canCloseSelectedUnit && (
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Thao tác chốt / mở khóa kỳ lương do Admin, Chủ đầu tư hoặc Quản lý chuỗi thực hiện. Bạn vẫn có thể xem bảng lương và phản hồi khiếu nại phiếu lương thuộc phạm vi phụ trách.
            </p>
          )}
        </div>

        {canCloseSelectedUnit && onClosePayrollPeriod && onReopenPayrollPeriod && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {selectedStoreKey === 'all' ? (
              <>
                {unlockedClosableUnits.length > 0 && (
                  <button
                    type="button"
                    onClick={openCloseModal}
                    className="min-h-[38px] px-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Chốt kỳ lương tháng ({unlockedClosableUnits.length})</span>
                  </button>
                )}
                {lockedClosableUnits.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openReopenModal(lockedClosableUnits[0].id)}
                    className="min-h-[38px] px-3 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 hover:border-amber-500 text-xs font-semibold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Mở khóa đơn vị ({lockedClosableUnits.length})</span>
                  </button>
                )}
              </>
            ) : currentPeriod?.status === 'locked' ? (
              <button
                type="button"
                onClick={() => openReopenModal(selectedStoreKey)}
                className="min-h-[38px] px-3.5 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 hover:border-amber-500 text-xs font-semibold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>Mở khóa điều chỉnh</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={openCloseModal}
                className="min-h-[38px] px-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {currentPeriod?.status === 'reopened'
                    ? `Chốt lại kỳ lương (lần ${currentPeriod.revision + 1})`
                    : 'Chốt kỳ lương tháng'}
                </span>
              </button>
            )}
          </div>
        )}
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
            Lương ca: {formatCurrencyVND(summary.totalWorkedShiftPayVnd)}
            {summary.totalOvertimePayVnd > 0
              ? ` · Tăng ca: +${formatCurrencyVND(summary.totalOvertimePayVnd)}`
              : ''}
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
            {summary.totalOvertimePayVnd > 0
              ? ` · OT: +${formatCurrencyVND(summary.totalOvertimePayVnd)}`
              : ''}
          </div>
        </div>

        <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between gap-2 text-zinc-500 dark:text-zinc-400">
            <span className="text-xs font-semibold">Nhân sự &amp; Ca làm kỳ {formatMonthMY(targetMonth)}</span>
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

      {/* Payslip Acknowledgement Filter Bar (when official payslips exist for month) */}
      {monthPayslips.length > 0 && (
        <div
          id="payroll-ack-section"
          className="flex flex-wrap items-center justify-between gap-2 px-1 scroll-mt-16"
        >
          <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Theo dõi xác nhận phiếu lương chính thức:
          </span>
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#f3ede2] dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-800">
            {(
              [
                { id: 'all', label: `Tất cả (${ackCounts.all})` },
                { id: 'pending', label: `Chờ xác nhận (${ackCounts.pending})` },
                { id: 'confirmed', label: `Đã xác nhận (${ackCounts.confirmed})` },
                { id: 'disputed', label: `Báo sai sót (${ackCounts.disputed})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAckFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  ackFilter === tab.id
                    ? tab.id === 'disputed' && ackCounts.disputed > 0
                      ? 'bg-rose-600 text-white'
                      : 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Empty State or Payroll Ledger */}
      {displayedRows.length === 0 ? (
        <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            {summary.rows.length > 0
              ? 'Không có phiếu lương nào khớp bộ lọc trạng thái xác nhận'
              : 'Không có nhân sự nào trong phạm vi lọc'}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {summary.rows.length > 0
              ? 'Hãy chọn lại "Tất cả" để xem toàn bộ danh sách lương kỳ này.'
              : 'Hãy kiểm tra lại bộ lọc đơn vị, chức vụ hoặc thiết lập đơn giá ca trong mục Cấu hình lương.'}
          </p>
          {summary.rows.length > 0 ? (
            <button
              type="button"
              onClick={() => setAckFilter('all')}
              className="mt-2 min-h-[38px] px-4 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Xem tất cả nhân sự</span>
            </button>
          ) : (
            onOpenPayrollConfig && (
              <button
                type="button"
                onClick={onOpenPayrollConfig}
                className="mt-2 min-h-[38px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BadgePercent className="w-3.5 h-3.5" />
                <span>Mở Cấu hình lương</span>
              </button>
            )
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
                    <th className="py-3 px-3 text-right">Thực nhận tới hiện tại</th>
                    <th className="py-3 px-4 text-right">Dự kiến cả tháng</th>
                    <th className="py-3 px-3 text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efe8dc] dark:divide-zinc-800 text-xs">
                  {displayedRows.map((row) => {
                    const userPayslips = payslipsByUserId.get(row.user.id) || [];
                    const primaryPayslip =
                      userPayslips.find((p) => p.periodStatus === 'locked') || userPayslips[0];
                    return (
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
                            {primaryPayslip && (
                              <>
                                {' · '}
                                <span
                                  className={
                                    primaryPayslip.staffAckStatus === 'disputed'
                                      ? 'font-semibold text-rose-700 dark:text-rose-400'
                                      : primaryPayslip.staffAckStatus === 'confirmed'
                                      ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                      : 'font-medium text-amber-700 dark:text-amber-400'
                                  }
                                >
                                  {primaryPayslip.periodStatus === 'locked'
                                    ? `Phiếu #${primaryPayslip.revision}: ${payslipAckStatusLabel(
                                        primaryPayslip.staffAckStatus
                                      )}`
                                    : `Đang mở lại (từ phiếu #${primaryPayslip.revision})`}
                                </span>
                              </>
                            )}
                          </div>
                          {(row.isCrossStoreCover || row.isMultiStoreSharedAdjustments || (row.anomalyShiftCount ?? 0) > 0) && (
                            <div className="text-[10.5px] mt-0.5 space-x-2">
                              {row.isCrossStoreCover && (
                                <span className="text-amber-700 dark:text-amber-400 font-medium">
                                  Ca tăng cường (không cộng phụ cấp đơn vị gốc)
                                </span>
                              )}
                              {row.isMultiStoreSharedAdjustments && (
                                <span className="text-amber-700 dark:text-amber-400 font-medium">
                                  Đa đơn vị (phụ cấp/ứng tính chung tháng)
                                </span>
                              )}
                              {(row.anomalyShiftCount ?? 0) > 0 && (
                                <span className="text-red-600 dark:text-red-400 font-semibold">
                                  {row.anomalyShiftCount} ca lỗi giờ vào/ra (tạm giữ 0h)
                                </span>
                              )}
                            </div>
                          )}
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
                          {row.overtimePayVnd > 0 && (
                            <div className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-400">
                              +OT ({row.overtimeMinutesTotal}p): {formatCurrencyVND(row.overtimePayVnd)}
                            </div>
                          )}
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
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-2.5">
            {displayedRows.map((row) => {
              const userPayslips = payslipsByUserId.get(row.user.id) || [];
              const primaryPayslip =
                userPayslips.find((p) => p.periodStatus === 'locked') || userPayslips[0];
              return (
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
                      {primaryPayslip && (
                        <div
                          className={`text-[11px] mt-0.5 font-semibold ${
                            primaryPayslip.staffAckStatus === 'disputed'
                              ? 'text-rose-700 dark:text-rose-400'
                              : primaryPayslip.staffAckStatus === 'confirmed'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {primaryPayslip.periodStatus === 'locked'
                            ? `Phiếu #${primaryPayslip.revision} · ${payslipAckStatusLabel(
                                primaryPayslip.staffAckStatus
                              )}`
                            : `Đang mở lại (từ phiếu #${primaryPayslip.revision})`}
                        </div>
                      )}
                      {(row.isCrossStoreCover || row.isMultiStoreSharedAdjustments || (row.anomalyShiftCount ?? 0) > 0) && (
                        <div className="text-[10px] mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5">
                          {row.isCrossStoreCover && (
                            <span className="text-amber-700 dark:text-amber-400 font-medium">
                              Ca tăng cường
                            </span>
                          )}
                          {row.isMultiStoreSharedAdjustments && (
                            <span className="text-amber-700 dark:text-amber-400 font-medium">
                              Đa đơn vị (phụ cấp chung)
                            </span>
                          )}
                          {(row.anomalyShiftCount ?? 0) > 0 && (
                            <span className="text-red-600 dark:text-red-400 font-semibold">
                              {row.anomalyShiftCount} ca lỗi giờ (0h)
                            </span>
                          )}
                        </div>
                      )}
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
                      {row.overtimePayVnd > 0 && (
                        <div className="text-[10px] font-mono font-semibold text-amber-700 dark:text-amber-400">
                          +OT {formatCurrencyVND(row.overtimePayVnd)}
                        </div>
                      )}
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
              );
            })}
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
                  Chi tiết bảng lương kỳ {formatMonthMY(targetMonth)} · {detailRow.user.internalName}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {roleLabel(detailRow.role)} · {detailRow.primaryStoreName} · Chuẩn {detailRow.standardDays} ngày công ({detailRow.standardDaysSourceLabel})
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDetailRow(null);
                  setResolutionError('');
                }}
                aria-label="Đóng chi tiết bảng lương"
                className="min-w-[36px] min-h-[36px] rounded-xl border border-[#e6dfd3] dark:border-zinc-700 flex items-center justify-center text-zinc-500 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Official Payslip Snapshot & Dispute Section */}
            {detailPayslips.length > 0 && (
              <div className="space-y-2.5">
                {detailPayslips.map((payslip) => {
                  const draftNote =
                    resolutionDraftByPayslip[payslip.id] ?? payslip.managerResolutionNote ?? '';
                  return (
                    <div
                      key={payslip.id}
                      className="rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-zinc-900 dark:text-zinc-50 flex flex-wrap items-center gap-1.5">
                            <FileCheck2 className="w-3.5 h-3.5 text-[#c2410c] dark:text-orange-400 shrink-0" />
                            <span>
                              Phiếu lương chính thức ({payslip.storeName} · lần #{payslip.revision})
                            </span>
                            <span aria-hidden="true" className="text-zinc-400">·</span>
                            <span
                              className={
                                payslip.staffAckStatus === 'disputed'
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : payslip.staffAckStatus === 'confirmed'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }
                            >
                              {payslipAckStatusLabel(payslip.staffAckStatus)}
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                            Chốt thực lĩnh: <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">{formatCurrencyVND(payslip.netPayVnd)}</span>
                            {' · '}
                            {payslip.periodStatus === 'locked'
                              ? `Chốt lúc ${formatDateTime24h(payslip.closedAt)} bởi ${payslip.closedByName}`
                              : 'Đã mở khóa điều chỉnh (chờ chốt lại)'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleExportOfficialPdf(payslip)}
                          disabled={exportingKind !== null}
                          className="min-h-[34px] px-3 rounded-lg border border-[#dfd5c5] dark:border-zinc-700 bg-[#fdfcfa] dark:bg-zinc-900 hover:border-orange-500 text-[11px] font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <FileDown className="w-3.5 h-3.5 text-[#c2410c] dark:text-orange-400" />
                          <span>
                            {exportingKind === 'official_pdf' ? 'Đang xuất...' : 'Tải PDF chính thức'}
                          </span>
                        </button>
                      </div>

                      {payslip.staffAckNote && (
                        <div className="rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 px-3 py-2 text-xs text-rose-900 dark:text-rose-200">
                          <span className="font-semibold inline-flex items-center gap-1 mr-1">
                            <MessageSquareWarning className="w-3.5 h-3.5 shrink-0" />
                            Nhân viên báo sai sót:
                          </span>
                          <span>{payslip.staffAckNote}</span>
                        </div>
                      )}

                      {payslip.managerResolutionNote && (
                        <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200">
                          <span className="font-semibold inline-flex items-center gap-1 mr-1">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            Giải đáp quản lý ({payslip.resolvedByName || 'Quản lý'}):
                          </span>
                          <span>{payslip.managerResolutionNote}</span>
                        </div>
                      )}

                      {onResolveOfficialPayslipDispute &&
                        (payslip.staffAckStatus === 'disputed' || Boolean(payslip.managerResolutionNote)) && (
                          <div className="pt-1 space-y-2">
                            <label
                              htmlFor={`resolve-note-${payslip.id}`}
                              className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400"
                            >
                              Phản hồi đối chiếu cho nhân viên
                            </label>
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                id={`resolve-note-${payslip.id}`}
                                type="text"
                                value={draftNote}
                                onChange={(e) =>
                                  setResolutionDraftByPayslip((prev) => ({
                                    ...prev,
                                    [payslip.id]: e.target.value,
                                  }))
                                }
                                placeholder="Nhập kết quả kiểm tra hoặc hướng dẫn đối chiếu..."
                                className="flex-1 h-9 px-3 rounded-lg border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100"
                              />
                              <button
                                type="button"
                                onClick={() => void handleSubmitResolution(payslip)}
                                disabled={resolvingPayslipId === payslip.id}
                                className="min-h-[36px] px-3.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                              >
                                {resolvingPayslipId === payslip.id ? 'Đang gửi...' : 'Gửi phản hồi'}
                              </button>
                            </div>
                            {resolutionError && (
                              <p className="text-[11px] text-rose-600 dark:text-rose-400">
                                {resolutionError}
                              </p>
                            )}
                          </div>
                        )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Lương ca &amp; Tăng ca</div>
                <div className="text-sm font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100 mt-0.5">
                  {formatCurrencyVND(detailRow.workedShiftPayVnd + (detailRow.overtimePayVnd || 0))}
                </div>
                <div className="text-[10px] text-zinc-400 tabular-nums">
                  {detailRow.workedShiftCount}/{detailRow.scheduledShiftCount} ca ({detailRow.workedHoursTotal}h)
                  {detailRow.overtimePayVnd > 0
                    ? ` · OT ${detailRow.overtimeMinutesTotal}p (+${formatCurrencyVND(detailRow.overtimePayVnd)})`
                    : ''}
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
                <div className="text-[11px] text-[#c2410c] dark:text-orange-300 font-semibold">Thực nhận tới hiện tại</div>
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
                  Nhân sự chưa được phân ca làm việc nào trong tháng {formatMonthMY(targetMonth)}.
                </div>
              ) : (
                <div className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden divide-y divide-[#efe8dc] dark:divide-zinc-800 max-h-64 overflow-y-auto">
                  {detailRow.shiftDetails.map((s) => (
                    <div key={s.shiftId} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {formatDateDMY(s.workDate)} · {s.shiftName} ({s.startTime}–{s.endTime})
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {kioskNameMap.get(s.kioskId) || 'Điểm làm việc'} ·{' '}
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
                        {s.overtimePayVnd > 0 && (
                          <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
                            Tăng ca đã duyệt: {s.overtimeMinutes} phút × {s.overtimeMultiplier}x (+{formatCurrencyVND(s.overtimePayVnd)})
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

      {/* PRE-CLOSING DIAGNOSTICS MODAL */}
      {closeModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#fdfcfa] dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-800 shadow-2xl p-4 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#c2410c] dark:text-orange-400" />
                  <span>Chốt kỳ lương tháng {formatMonthMY(targetMonth)}</span>
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Kiểm tra cảnh báo dữ liệu trước khi phát hành phiếu lương chính thức và khóa kỳ lương.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCloseModalOpen(false)}
                disabled={closingBusy}
                aria-label="Đóng hộp thoại chốt kỳ lương"
                className="min-w-[36px] min-h-[36px] rounded-xl border border-[#e6dfd3] dark:border-zinc-700 flex items-center justify-center text-zinc-500 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Store selection (when closing from 'all' or multiple units) */}
            {selectedStoreKey === 'all' && unlockedClosableUnits.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Đơn vị cần chốt ({selectedCloseStoreIds.length}/{unlockedClosableUnits.length}):
                </div>
                <div className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-950 divide-y divide-[#efe8dc] dark:divide-zinc-800 max-h-40 overflow-y-auto">
                  {unlockedClosableUnits.map((unit) => {
                    const checked = selectedCloseStoreIds.includes(unit.id);
                    const prevPeriod = periodByStoreId.get(unit.id);
                    return (
                      <label
                        key={unit.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-[#f6f1e8]/50 dark:hover:bg-zinc-800/40"
                      >
                        <span className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100 font-medium">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedCloseStoreIds((prev) =>
                                e.target.checked
                                  ? [...prev, unit.id]
                                  : prev.filter((id) => id !== unit.id)
                              )
                            }
                            className="rounded border-zinc-400 text-orange-600"
                          />
                          <span>{unit.name}</span>
                        </span>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {prevPeriod?.status === 'reopened'
                            ? `Mở lại (sẽ chốt lần ${prevPeriod.revision + 1})`
                            : 'Chưa chốt'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Aggregate Preview Stats */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Số phiếu phát hành</div>
                <div className="text-base font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100 mt-0.5">
                  {closeAggregateStats.staffCount} nhân sự
                </div>
              </div>
              <div className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Tổng thực lĩnh chốt kỳ</div>
                <div className="text-base font-mono font-bold tabular-nums text-[#c2410c] dark:text-orange-400 mt-0.5">
                  {formatCurrencyVND(closeAggregateStats.totalNetPayVnd)}
                </div>
              </div>
            </div>

            {/* Pre-Closing Diagnostics */}
            {(closeAggregateStats.unconfiguredStaffNames.length > 0 ||
              closeAggregateStats.missingCheckOutShiftCount > 0 ||
              closeAggregateStats.anomalyShiftCount > 0) && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 p-3.5 space-y-1.5 text-xs text-amber-950 dark:text-amber-200">
                <div className="font-bold inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Cảnh báo dữ liệu trước khi chốt</span>
                </div>
                <ul className="list-disc pl-5 space-y-1 text-[11px]">
                  {closeAggregateStats.unconfiguredStaffNames.length > 0 && (
                    <li>
                      <span className="font-semibold">
                        {closeAggregateStats.unconfiguredStaffNames.length} nhân sự chưa cấu hình đơn giá ca:
                      </span>{' '}
                      {closeAggregateStats.unconfiguredStaffNames.join(', ')} (lương ca hiện tính 0đ).
                    </li>
                  )}
                  {closeAggregateStats.missingCheckOutShiftCount > 0 && (
                    <li>
                      <span className="font-semibold">
                        {closeAggregateStats.missingCheckOutShiftCount} ca đã check-in nhưng thiếu check-out
                      </span>{' '}
                      (hệ thống đang tạm tính theo giờ kết thúc ca dự kiến).
                    </li>
                  )}
                  {closeAggregateStats.anomalyShiftCount > 0 && (
                    <li>
                      <span className="font-semibold">
                        {closeAggregateStats.anomalyShiftCount} ca lỗi giờ check-in/out
                      </span>{' '}
                      (đang tạm giữ 0h, nên kiểm tra lại trong Bảng chấm công trước khi chốt).
                    </li>
                  )}
                </ul>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="closing-note-input" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Ghi chú chốt kỳ (tùy chọn)
              </label>
              <textarea
                id="closing-note-input"
                rows={2}
                value={closingNote}
                onChange={(e) => setClosingNote(e.target.value)}
                placeholder="VD: Đã đối chiếu đầy đủ chấm công và ứng lương tháng..."
                className="w-full px-3 py-2 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Sau khi chốt kỳ lương, toàn bộ chấm công, đơn điều chỉnh, phân ca/đổi ca, phụ cấp/thưởng/khấu trừ và ứng lương của tháng {formatMonthMY(targetMonth)} tại đơn vị đã chọn sẽ bị khóa.
            </p>

            {closingError && (
              <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {closingError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCloseModalOpen(false)}
                disabled={closingBusy}
                className="min-h-[38px] px-4 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmClosePeriod()}
                disabled={closingBusy || selectedCloseStoreIds.length === 0}
                className="min-h-[38px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {closingBusy
                    ? 'Đang chốt kỳ lương...'
                    : 'Xác nhận chốt kỳ & Phát hành phiếu'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REOPEN MODAL */}
      {reopenModalStoreId && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#fdfcfa] dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-800 shadow-2xl p-4 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
                  <Unlock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Mở khóa kỳ lương tháng {formatMonthMY(targetMonth)}</span>
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Cho phép chỉnh sửa lại chấm công, phụ cấp và ứng lương cho kỳ đã chốt.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReopenModalStoreId(null)}
                disabled={reopenBusy}
                aria-label="Đóng hộp thoại mở khóa kỳ lương"
                className="min-w-[36px] min-h-[36px] rounded-xl border border-[#e6dfd3] dark:border-zinc-700 flex items-center justify-center text-zinc-500 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedStoreKey === 'all' && lockedClosableUnits.length > 1 && (
              <div className="space-y-1">
                <label htmlFor="reopen-store-select" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Chọn đơn vị cần mở khóa
                </label>
                <select
                  id="reopen-store-select"
                  value={reopenModalStoreId}
                  onChange={(e) => setReopenModalStoreId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100"
                >
                  {lockedClosableUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 p-3 text-[11px] text-amber-900 dark:text-amber-200">
              Khi mở khóa, các phiếu lương chính thức hiện tại của đơn vị này sẽ chuyển sang trạng thái chờ chốt lại và số lần chốt sẽ tăng lên khi chốt lại.
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reopen-reason-input" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Lý do mở khóa (bắt buộc)
              </label>
              <textarea
                id="reopen-reason-input"
                rows={3}
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="VD: Bổ sung ca làm ngày 25 bị sót check-out hoặc điều chỉnh thưởng..."
                className="w-full px-3 py-2 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100"
              />
            </div>

            {reopenError && (
              <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {reopenError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReopenModalStoreId(null)}
                disabled={reopenBusy}
                className="min-h-[38px] px-4 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmReopenPeriod()}
                disabled={reopenBusy || reopenReason.trim().length < 3}
                className="min-h-[38px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>{reopenBusy ? 'Đang mở khóa...' : 'Xác nhận mở khóa'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

