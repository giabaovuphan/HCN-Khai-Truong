import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Download,
  ExternalLink,
  ListChecks,
  Loader2,
  Settings2,
  Store,
  User as UserIcon,
} from 'lucide-react';
import type {
  KioskAttendance,
  KioskChecklistSubmission,
  KioskChecklistTemplate,
  KioskChecklistTemplateInput,
  KioskFeedback,
  KioskShift,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
  UserRole,
} from '../shared/types';
import {
  canActorManageUnitScope,
  isSelfAttendanceRole,
} from '../lib/firestoreValidation';
import {
  addDays,
  formatFullDisplayDate,
  formatYMD,
  getMonthStart,
} from '../utils/scheduleUtils';
import { filterScopedKiosks } from '../utils/takeawayUtils';
import {
  buildChecklistComplianceRows,
  summarizeChecklistCompliance,
  type ChecklistComplianceRow,
  type ChecklistComplianceStatus,
} from '../utils/unifiedOpsUtils';
import { exportChecklistComplianceToExcel } from '../utils/exportReports';
import { ChecklistSubmissionDetailModal } from './ChecklistSubmissionDetailModal';
import { ChecklistTemplateModal } from './ChecklistTemplateModal';
import { ClearableInput } from './ClearableFields';
import { DateInputDMY } from './DateTimeInputs';

interface ChecklistAuditViewProps {
  currentUser: UserProfile;
  sessionRole: UserRole;
  canManageAssignedKiosks: boolean;
  assignedStoreIds: string[];
  assignedKioskIds: string[];
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  shifts: KioskShift[];
  attendances: KioskAttendance[];
  submissions: KioskChecklistSubmission[];
  templates: KioskChecklistTemplate[];
  feedbacks: KioskFeedback[];
  users: UserProfile[];
  onSaveChecklistTemplate?: (input: KioskChecklistTemplateInput) => Promise<void>;
  onOpenFeedbackUnresolved?: (kioskId?: string) => void;
  onBack?: () => void;
}

type DatePreset = 'today' | '7days' | 'month' | 'custom';

function statusTextMeta(status: ChecklistComplianceStatus): {
  label: string;
  textClass: string;
  dotClass: string;
} {
  if (status === 'has_issues') {
    return {
      label: 'Có báo sự cố',
      textClass: 'text-amber-700 dark:text-amber-300',
      dotClass: 'bg-amber-500',
    };
  }
  if (status === 'missing_checklist') {
    return {
      label: 'Thiếu checklist',
      textClass: 'text-red-700 dark:text-red-400',
      dotClass: 'bg-red-500',
    };
  }
  return {
    label: 'Đạt chuẩn',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    dotClass: 'bg-emerald-500',
  };
}

export const ChecklistAuditView: React.FC<ChecklistAuditViewProps> = ({
  currentUser,
  sessionRole,
  canManageAssignedKiosks,
  assignedStoreIds,
  assignedKioskIds,
  stores,
  kiosks,
  shifts,
  attendances,
  submissions,
  templates,
  feedbacks,
  users,
  onSaveChecklistTemplate,
  onOpenFeedbackUnresolved,
  onBack,
}) => {
  const todayYMD = useMemo(() => formatYMD(new Date()), []);
  const isStaff = isSelfAttendanceRole(sessionRole);

  const [datePreset, setDatePreset] = useState<DatePreset>('7days');
  const [customFrom, setCustomFrom] = useState<string>(() => addDays(todayYMD, -6));
  const [customTo, setCustomTo] = useState<string>(todayYMD);
  const [storeFilter, setStoreFilter] = useState<string>('all');
  const [kioskFilter, setKioskFilter] = useState<string>('all');
  const [phaseFilter, setPhaseFilter] = useState<'all' | 'opening' | 'closing'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ChecklistComplianceStatus>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [detailRow, setDetailRow] = useState<ChecklistComplianceRow | null>(null);
  const [templateModalState, setTemplateModalState] = useState<
    { mode: 'global'; kiosk?: null } | { mode: 'kiosk'; kiosk: TakeawayKiosk } | null
  >(null);
  const [exporting, setExporting] = useState(false);

  const { dateFrom, dateTo } = useMemo(() => {
    if (datePreset === 'today') {
      return { dateFrom: todayYMD, dateTo: todayYMD };
    }
    if (datePreset === '7days') {
      return { dateFrom: addDays(todayYMD, -6), dateTo: todayYMD };
    }
    if (datePreset === 'month') {
      return { dateFrom: getMonthStart(todayYMD), dateTo: todayYMD };
    }
    const orderedFrom = customFrom <= customTo ? customFrom : customTo;
    const orderedTo = customFrom <= customTo ? customTo : customFrom;
    return { dateFrom: orderedFrom, dateTo: orderedTo };
  }, [datePreset, todayYMD, customFrom, customTo]);

  const scopedStores = useMemo(() => {
    return stores.filter((s) => {
      if (!s.isActive) return false;
      if (isStaff) {
        return (
          s.id === currentUser.storeId ||
          (currentUser.assignedStoreIds || []).includes(s.id)
        );
      }
      return canActorManageUnitScope({
        actorRole: sessionRole,
        actorAssignedStoreIds: assignedStoreIds,
        actorAssignedKioskIds: assignedKioskIds,
        storeId: s.id,
      });
    });
  }, [stores, isStaff, currentUser.storeId, currentUser.assignedStoreIds, sessionRole, assignedStoreIds, assignedKioskIds]);

  const scopedKiosks = useMemo(() => {
    const base = isStaff
      ? kiosks.filter((k) => k.isActive)
      : filterScopedKiosks(kiosks, sessionRole, assignedKioskIds, assignedStoreIds);
    if (storeFilter === 'all') return base;
    return base.filter((k) => k.storeId === storeFilter);
  }, [kiosks, isStaff, sessionRole, assignedKioskIds, assignedStoreIds, storeFilter]);

  const canEditGlobalTemplate = Boolean(
    onSaveChecklistTemplate &&
      canManageAssignedKiosks &&
      (sessionRole === 'admin' ||
        sessionRole === 'owner' ||
        (sessionRole === 'chain_manager' &&
          assignedStoreIds.length === 0 &&
          assignedKioskIds.length === 0))
  );

  // Unfiltered-by-status rows so KPI cards always reflect the full date/kiosk scope
  const scopedRowsAllStatuses = useMemo(
    () =>
      buildChecklistComplianceRows({
        shifts,
        attendances,
        submissions,
        templates,
        feedbacks,
        kiosks,
        stores,
        users,
        currentUserId: currentUser.id,
        actorRole: sessionRole,
        assignedStoreIds,
        assignedKioskIds,
        dateFrom,
        dateTo,
        storeFilter,
        kioskFilter,
        phaseFilter,
        statusFilter: 'all',
        searchQuery,
      }),
    [
      shifts,
      attendances,
      submissions,
      templates,
      feedbacks,
      kiosks,
      stores,
      users,
      currentUser.id,
      sessionRole,
      assignedStoreIds,
      assignedKioskIds,
      dateFrom,
      dateTo,
      storeFilter,
      kioskFilter,
      phaseFilter,
      searchQuery,
    ]
  );

  const visibleRows = useMemo(
    () =>
      statusFilter === 'all'
        ? scopedRowsAllStatuses
        : scopedRowsAllStatuses.filter((r) => r.status === statusFilter),
    [scopedRowsAllStatuses, statusFilter]
  );

  const summary = useMemo(
    () => summarizeChecklistCompliance(scopedRowsAllStatuses),
    [scopedRowsAllStatuses]
  );

  const selectedKioskObj = useMemo(
    () => (kioskFilter !== 'all' ? kiosks.find((k) => k.id === kioskFilter) || null : null),
    [kiosks, kioskFilter]
  );

  const periodLabel = useMemo(
    () =>
      dateFrom === dateTo
        ? formatFullDisplayDate(dateFrom)
        : `${formatFullDisplayDate(dateFrom)} – ${formatFullDisplayDate(dateTo)}`,
    [dateFrom, dateTo]
  );

  const handleExport = async () => {
    setExporting(true);
    try {
      const storeLabel =
        storeFilter === 'all'
          ? 'Tất cả cửa hàng'
          : scopedStores.find((s) => s.id === storeFilter)?.name || storeFilter;
      const kioskLabel = selectedKioskObj
        ? `${selectedKioskObj.code} · ${selectedKioskObj.name}`
        : 'Tất cả quầy';
      await exportChecklistComplianceToExcel({
        rows: visibleRows,
        periodLabel,
        scopeLabel: `${storeLabel} · ${kioskLabel}`,
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors shrink-0"
                title="Quay lại"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <div className="flex items-center gap-2">
                <ListChecks className="w-5 h-5 text-[#ea580c] shrink-0" />
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                  Giám sát Checklist Quầy
                </h2>
              </div>
              <p className="mt-1 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                Theo dõi tuân thủ checklist Mở quầy / Đóng ca theo điểm bán và ngày, lọc nhanh ca thiếu hoặc có báo sự cố.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManageAssignedKiosks && onSaveChecklistTemplate && selectedKioskObj && (
              <button
                type="button"
                onClick={() => setTemplateModalState({ mode: 'kiosk', kiosk: selectedKioskObj })}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700"
              >
                <Settings2 className="w-4 h-4 text-[#ea580c]" />
                <span>Mẫu quầy {selectedKioskObj.code}</span>
              </button>
            )}

            {canEditGlobalTemplate && (
              <button
                type="button"
                onClick={() => setTemplateModalState({ mode: 'global' })}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700"
              >
                <ClipboardList className="w-4 h-4 text-[#ea580c]" />
                <span>Mẫu checklist chung</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>Xuất Excel</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-4 pt-4 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'today', label: 'Hôm nay' },
                { id: '7days', label: '7 ngày gần nhất' },
                { id: 'month', label: 'Tháng này' },
                { id: 'custom', label: 'Tùy chỉnh ngày' },
              ] as Array<{ id: DatePreset; label: string }>
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setDatePreset(preset.id)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                  datePreset === preset.id
                    ? 'bg-[#ea580c] border-[#ea580c] text-white'
                    : 'bg-zinc-50 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700'
                }`}
              >
                {preset.label}
              </button>
            ))}

            {datePreset === 'custom' && (
              <div className="flex flex-wrap items-center gap-2">
                <DateInputDMY
                  value={customFrom}
                  onChange={(next) => setCustomFrom(next)}
                  className="w-36"
                  inputClassName="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 pl-3 pr-9 text-xs font-mono tabular-nums text-zinc-900 dark:text-zinc-100"
                  ariaLabel="Từ ngày"
                />
                <span className="text-xs text-zinc-400">→</span>
                <DateInputDMY
                  value={customTo}
                  onChange={(next) => setCustomTo(next)}
                  className="w-36"
                  inputClassName="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 pl-3 pr-9 text-xs font-mono tabular-nums text-zinc-900 dark:text-zinc-100"
                  ariaLabel="Đến ngày"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="relative">
              <Store className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={storeFilter}
                onChange={(e) => {
                  setStoreFilter(e.target.value);
                  setKioskFilter('all');
                }}
                className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100"
                aria-label="Lọc theo Cửa hàng"
              >
                <option value="all">Tất cả cửa hàng</option>
                {scopedStores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <select
              value={kioskFilter}
              onChange={(e) => setKioskFilter(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100"
              aria-label="Lọc theo Quầy"
            >
              <option value="all">Tất cả quầy ({scopedKiosks.length})</option>
              {scopedKiosks.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.code ? `${k.code} · ` : ''}
                  {k.name}
                </option>
              ))}
            </select>

            <select
              value={phaseFilter}
              onChange={(e) =>
                setPhaseFilter(e.target.value as 'all' | 'opening' | 'closing')
              }
              className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100"
              aria-label="Lọc theo giai đoạn"
            >
              <option value="all">Mở quầy & Đóng ca</option>
              <option value="opening">Chỉ Mở quầy</option>
              <option value="closing">Chỉ Đóng ca</option>
            </select>

            <ClearableInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onClear={() => setSearchQuery('')}
              placeholder="Tìm nhân sự, quầy, mô tả sự cố..."
              className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3.5 text-xs text-zinc-900 dark:text-zinc-100"
            />
          </div>
        </div>
      </div>

      {/* 4 Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`text-left rounded-2xl border p-4 transition-colors ${
            statusFilter === 'all'
              ? 'border-[#ea580c] bg-orange-50/50 dark:bg-orange-950/20'
              : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
          }`}
        >
          <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            Tổng ca chấm công
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {summary.totalShifts}
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
            Tỉ lệ đủ checklist: {summary.complianceRatePct}%
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('compliant')}
          className={`text-left rounded-2xl border p-4 transition-colors ${
            statusFilter === 'compliant'
              ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20'
              : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
          }`}
        >
          <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
            Đạt chuẩn
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {summary.compliantCount}
          </div>
          <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            Đủ checklist & không sự cố
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('missing_checklist')}
          className={`text-left rounded-2xl border p-4 transition-colors ${
            statusFilter === 'missing_checklist'
              ? 'border-red-500 bg-red-50/50 dark:bg-red-950/20'
              : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
          }`}
        >
          <div className="text-[11px] font-semibold text-red-700 dark:text-red-400">
            Thiếu checklist
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {summary.missingCount}
          </div>
          <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            Đã chấm công nhưng chưa nộp đủ
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('has_issues')}
          className={`text-left rounded-2xl border p-4 transition-colors ${
            statusFilter === 'has_issues'
              ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20'
              : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
          }`}
        >
          <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
            Có báo sự cố
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {summary.issueCount}
          </div>
          <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            Cần kiểm tra & xử lý sự cố
          </div>
        </button>
      </div>

      {/* Results list */}
      {visibleRows.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
          Không có ca chấm công hoặc checklist nào khớp bộ lọc trong giai đoạn {periodLabel}.
        </div>
      ) : (
        <>
          {/* Mobile Card List */}
          <div className="md:hidden space-y-3">
            {visibleRows.map((row) => {
              const meta = statusTextMeta(row.status);
              return (
                <div
                  key={row.id}
                  className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                        {formatFullDisplayDate(row.workDate)} · {row.shiftName}
                        {row.startTime && row.endTime ? ` (${row.startTime}–${row.endTime})` : ''}
                      </div>
                      <h3 className="mt-0.5 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        {row.kioskCode ? `${row.kioskCode} · ` : ''}
                        {row.kioskName}
                      </h3>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {row.storeName}
                      </div>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${meta.textClass}`}>
                      <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                      {meta.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-zinc-700 dark:text-zinc-200">
                    <UserIcon className="w-3.5 h-3.5 text-zinc-400" />
                    <span className="font-medium">
                      {row.userName}
                      {row.userCode ? ` (${row.userCode})` : ''}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs rounded-xl bg-zinc-50 dark:bg-zinc-800/70 p-2.5">
                    <div>
                      <div className="text-[10px] text-zinc-500 dark:text-zinc-400">Mở quầy</div>
                      <div className="font-mono tabular-nums font-semibold text-zinc-900 dark:text-zinc-100">
                        {row.openingSub
                          ? `${row.openingSub.completedCount}/${row.openingSub.totalItems}${
                              row.openingSub.issueCount > 0 ? ` · ${row.openingSub.issueCount} SC` : ''
                            }`
                          : row.checkInAt && row.openingTemplateCount > 0
                          ? 'Thiếu mở quầy'
                          : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-zinc-500 dark:text-zinc-400">Đóng ca</div>
                      <div className="font-mono tabular-nums font-semibold text-zinc-900 dark:text-zinc-100">
                        {row.closingSub
                          ? `${row.closingSub.completedCount}/${row.closingSub.totalItems}${
                              row.closingSub.issueCount > 0 ? ` · ${row.closingSub.issueCount} SC` : ''
                            }`
                          : row.checkOutAt && row.closingTemplateCount > 0
                          ? 'Thiếu đóng ca'
                          : row.checkOutAt
                          ? '—'
                          : 'Chưa check-out'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setDetailRow(row)}
                      className="min-h-[44px] flex-1 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-700"
                    >
                      Xem chi tiết
                    </button>
                    {onOpenFeedbackUnresolved && (row.totalIssues > 0 || row.unresolvedFeedbackCount > 0) && (
                      <button
                        type="button"
                        onClick={() => onOpenFeedbackUnresolved(row.kioskId)}
                        className="min-h-[44px] rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 px-3 text-xs font-semibold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Xem sự cố</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/60 text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                    <th className="py-3 px-4">Ngày / Ca</th>
                    <th className="py-3 px-4">Quầy & Cửa hàng</th>
                    <th className="py-3 px-4">Nhân sự</th>
                    <th className="py-3 px-4">Mở quầy</th>
                    <th className="py-3 px-4">Đóng ca</th>
                    <th className="py-3 px-4">Đánh giá</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                  {visibleRows.map((row) => {
                    const meta = statusTextMeta(row.status);
                    return (
                      <tr
                        key={row.id}
                        className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                      >
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-mono tabular-nums font-bold text-zinc-900 dark:text-zinc-100">
                            {formatFullDisplayDate(row.workDate)}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {row.shiftName}
                            {row.startTime && row.endTime
                              ? ` · ${row.startTime}–${row.endTime}`
                              : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {row.kioskCode ? `${row.kioskCode} · ` : ''}
                            {row.kioskName}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {row.storeName}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-zinc-900 dark:text-zinc-100">
                            {row.userName}
                          </div>
                          {row.userCode && (
                            <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                              {row.userCode}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums">
                          {row.openingSub ? (
                            <div>
                              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                                {row.openingSub.completedCount}/{row.openingSub.totalItems}
                              </span>
                              {row.openingSub.issueCount > 0 && (
                                <span className="ml-1.5 text-amber-700 dark:text-amber-300 font-semibold">
                                  ({row.openingSub.issueCount} SC)
                                </span>
                              )}
                            </div>
                          ) : row.checkInAt && row.openingTemplateCount > 0 ? (
                            <span className="text-red-600 dark:text-red-400 font-semibold">
                              Thiếu mở quầy
                            </span>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums">
                          {row.closingSub ? (
                            <div>
                              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                                {row.closingSub.completedCount}/{row.closingSub.totalItems}
                              </span>
                              {row.closingSub.issueCount > 0 && (
                                <span className="ml-1.5 text-amber-700 dark:text-amber-300 font-semibold">
                                  ({row.closingSub.issueCount} SC)
                                </span>
                              )}
                            </div>
                          ) : row.checkOutAt && row.closingTemplateCount > 0 ? (
                            <span className="text-red-600 dark:text-red-400 font-semibold">
                              Thiếu đóng ca
                            </span>
                          ) : row.checkOutAt ? (
                            <span className="text-zinc-400">—</span>
                          ) : (
                            <span className="text-zinc-500 dark:text-zinc-400">Chưa check-out</span>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 font-semibold ${meta.textClass}`}>
                            {row.status === 'compliant' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                            )}
                            <span>{meta.label}</span>
                          </span>
                          {row.unresolvedFeedbackCount > 0 && (
                            <div className="text-[11px] font-mono tabular-nums text-amber-700 dark:text-amber-300 mt-0.5">
                              {row.unresolvedFeedbackCount} phản hồi chưa đóng
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {onOpenFeedbackUnresolved &&
                              (row.totalIssues > 0 || row.unresolvedFeedbackCount > 0) && (
                                <button
                                  type="button"
                                  onClick={() => onOpenFeedbackUnresolved(row.kioskId)}
                                  className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 px-2.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/50"
                                >
                                  <span>Sự cố</span>
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={() => setDetailRow(row)}
                              className="min-h-[36px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 text-[11px] font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-700"
                            >
                              Chi tiết
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Checklist Submission Detail Modal */}
      <ChecklistSubmissionDetailModal
        open={Boolean(detailRow)}
        attendance={detailRow?.attendance || null}
        staffName={detailRow?.userName || ''}
        kioskLabel={
          detailRow
            ? `${detailRow.kioskCode ? `${detailRow.kioskCode} · ` : ''}${detailRow.kioskName}`
            : ''
        }
        submissions={
          detailRow
            ? [detailRow.openingSub, detailRow.closingSub].filter(
                (s): s is KioskChecklistSubmission => Boolean(s)
              )
            : []
        }
        onClose={() => setDetailRow(null)}
      />

      {/* Optional Checklist Template Modal */}
      {templateModalState && onSaveChecklistTemplate && (
        <ChecklistTemplateModal
          open
          mode={templateModalState.mode}
          kiosk={templateModalState.mode === 'kiosk' ? templateModalState.kiosk : null}
          templates={templates}
          onClose={() => setTemplateModalState(null)}
          onSave={onSaveChecklistTemplate}
        />
      )}
    </div>
  );
};
