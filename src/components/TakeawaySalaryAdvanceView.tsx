import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  CalendarClock,
  Check,
  CheckCircle2,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import type {
  PayrollPeriod,
  SalaryAdvancePayloadInput,
  SalaryAdvanceRequest,
  SalaryAdvanceStatus,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
  UserRole,
} from '../shared/types';
import {
  canActorReviewSalaryAdvanceStep,
  canApproveSalaryAdvanceRole,
  canManagerReviewScopedRequest,
  isPayrollPeriodLockedForMonthAndStore,
  MAX_SALARY_ADVANCE_VND,
  MIN_SALARY_ADVANCE_VND,
} from '../lib/firestoreValidation';
import { formatFullDisplayDate, formatMonthMY, formatYMD } from '../utils/scheduleUtils';
import { formatCurrencyVND, salaryAdvanceStatusLabel } from '../utils/takeawayUtils';
import { ClearableInput } from './ClearableFields';
import { DateInputDMY, MonthInputMY } from './DateTimeInputs';
import type { SalaryAdvanceTrigger } from '../utils/taskNavigation';
import {
  filterQueueByStore,
  resolveBatchSelectableIds,
  summarizeBatchResult,
} from '../utils/unifiedOpsUtils';

interface TakeawaySalaryAdvanceViewProps {
  currentUser: UserProfile;
  sessionRole: UserRole;
  assignedStoreIds?: string[];
  assignedKioskIds?: string[];
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  requests: SalaryAdvanceRequest[];
  payrollPeriods?: PayrollPeriod[];
  canApprove: boolean;
  attendancePendingCount?: number;
  isLoading?: boolean;
  onOpenAttendance?: () => void;
  onSubmitAdvance: (input: SalaryAdvancePayloadInput) => Promise<void>;
  onReviewAdvance: (
    reqId: string,
    decision: 'approved' | 'rejected',
    note?: string
  ) => Promise<void>;
  onMarkDisbursed: (reqId: string, note?: string) => Promise<void>;
  onCancelAdvance: (reqId: string) => Promise<void>;
  initialTrigger?: SalaryAdvanceTrigger | null;
}

const AMOUNT_PRESETS = [500_000, 1_000_000, 2_000_000, 3_000_000] as const;

export const TakeawaySalaryAdvanceView: React.FC<TakeawaySalaryAdvanceViewProps> = ({
  currentUser,
  sessionRole,
  assignedStoreIds = [],
  assignedKioskIds = [],
  stores,
  kiosks,
  requests,
  payrollPeriods = [],
  canApprove,
  attendancePendingCount = 0,
  isLoading = false,
  onOpenAttendance,
  onSubmitAdvance,
  onReviewAdvance,
  onMarkDisbursed,
  onCancelAdvance,
  initialTrigger = null,
}) => {
  const todayYMD = useMemo(() => formatYMD(new Date()), []);
  const currentMonthYM = useMemo(() => todayYMD.slice(0, 7), [todayYMD]);

  const storeMap = useMemo(() => new Map(stores.map((s) => [s.id, s])), [stores]);
  const kioskMap = useMemo(() => new Map(kiosks.map((k) => [k.id, k])), [kiosks]);
  const activeStores = useMemo(() => stores.filter((s) => s.isActive), [stores]);
  const activeKiosks = useMemo(() => kiosks.filter((k) => k.isActive), [kiosks]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'actionable' | SalaryAdvanceStatus>('all');
  const [storeFilter, setStoreFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>('');

  // Action busy / modal / batch state
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchBusy, setBatchBusy] = useState<'approved' | 'rejected' | null>(null);
  const [batchRejectOpen, setBatchRejectOpen] = useState(false);
  const [batchRejectNote, setBatchRejectNote] = useState('');
  const [batchRejectError, setBatchRejectError] = useState<string | null>(null);
  const [batchBanner, setBatchBanner] = useState<{
    title: string;
    message: string;
    tone: 'success' | 'warning' | 'error';
  } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [formStoreId, setFormStoreId] = useState('');
  const [formKioskId, setFormKioskId] = useState('');
  const [formAmount, setFormAmount] = useState('1000000');
  const [formTargetMonth, setFormTargetMonth] = useState(currentMonthYM);
  const [formNeededDate, setFormNeededDate] = useState(todayYMD);
  const [formReason, setFormReason] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Reject or Disburse modal
  const [actionModal, setActionModal] = useState<
    | { kind: 'reject'; req: SalaryAdvanceRequest }
    | { kind: 'disburse'; req: SalaryAdvanceRequest }
    | null
  >(null);
  const [actionNote, setActionNote] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const getReviewStep = useCallback(
    (req: SalaryAdvanceRequest): 'stage1' | 'stage2' | null => {
      if (!canApprove || !canApproveSalaryAdvanceRole(sessionRole)) return null;
      if (req.userId === currentUser.id) return null;
      if (currentUser.linkedUid && req.userUid && req.userUid === currentUser.linkedUid) {
        return null;
      }
      return canActorReviewSalaryAdvanceStep({
        actorUid: currentUser.linkedUid || currentUser.id,
        actorUserId: currentUser.id,
        actorRole: sessionRole,
        actorAssignedStoreIds: assignedStoreIds,
        actorAssignedKioskIds: assignedKioskIds,
        request: req,
      });
    },
    [
      canApprove,
      sessionRole,
      currentUser.id,
      currentUser.linkedUid,
      assignedStoreIds,
      assignedKioskIds,
    ]
  );

  const canDisburseScoped = useCallback(
    (req: SalaryAdvanceRequest): boolean => {
      if (!canApprove || !canApproveSalaryAdvanceRole(sessionRole)) return false;
      if (req.status !== 'approved') return false;
      if (req.userId === currentUser.id) return false;
      if (currentUser.linkedUid && req.userUid && req.userUid === currentUser.linkedUid) {
        return false;
      }
      return canManagerReviewScopedRequest({
        actorUid: currentUser.linkedUid || currentUser.id,
        actorRole: sessionRole,
        actorAssignedStoreIds: assignedStoreIds,
        actorAssignedKioskIds: assignedKioskIds,
        requesterUid: req.userUid || req.userId,
        requestStoreId: req.storeId,
        requestKioskId: req.kioskId,
      });
    },
    [
      canApprove,
      sessionRole,
      currentUser.id,
      currentUser.linkedUid,
      assignedStoreIds,
      assignedKioskIds,
    ]
  );

  // Visible requests (mine + requests inside my approval scope)
  const scopedRequests = useMemo(() => {
    return requests.filter((req) => {
      const isMine =
        req.userId === currentUser.id ||
        (Boolean(currentUser.linkedUid) && req.userUid === currentUser.linkedUid);
      if (isMine) return true;
      if (!canApprove || !canApproveSalaryAdvanceRole(sessionRole)) return false;
      return canManagerReviewScopedRequest({
        actorUid: currentUser.linkedUid || currentUser.id,
        actorRole: sessionRole,
        actorAssignedStoreIds: assignedStoreIds,
        actorAssignedKioskIds: assignedKioskIds,
        requesterUid:
          req.userUid === (currentUser.linkedUid || currentUser.id)
            ? '__force_view__'
            : req.userUid || req.userId,
        requestStoreId: req.storeId,
        requestKioskId: req.kioskId,
      });
    });
  }, [
    requests,
    currentUser.id,
    currentUser.linkedUid,
    canApprove,
    sessionRole,
    assignedStoreIds,
    assignedKioskIds,
  ]);

  const isAdvanceLocked = useCallback(
    (req: Pick<SalaryAdvanceRequest, 'targetMonth' | 'storeId'>): boolean =>
      isPayrollPeriodLockedForMonthAndStore({
        periods: payrollPeriods,
        targetMonth: req.targetMonth,
        storeId: req.storeId,
      }),
    [payrollPeriods]
  );

  const isCreateMonthLocked = useMemo(
    () =>
      Boolean(formStoreId && formTargetMonth) &&
      isPayrollPeriodLockedForMonthAndStore({
        periods: payrollPeriods,
        targetMonth: formTargetMonth,
        storeId: formStoreId,
      }),
    [payrollPeriods, formTargetMonth, formStoreId]
  );

  const pendingApprovalsForMe = useMemo(
    () => scopedRequests.filter((r) => getReviewStep(r) !== null && !isAdvanceLocked(r)),
    [scopedRequests, getReviewStep, isAdvanceLocked]
  );

  const filteredPendingApprovalsForMe = useMemo(
    () =>
      filterQueueByStore({
        items: pendingApprovalsForMe,
        storeFilter,
        getStoreId: (r) =>
          r.storeId || (r.kioskId ? kioskMap.get(r.kioskId)?.storeId || '' : ''),
      }),
    [pendingApprovalsForMe, storeFilter, kioskMap]
  );

  const selectablePendingIds = useMemo(
    () =>
      resolveBatchSelectableIds({
        items: filteredPendingApprovalsForMe,
        getId: (r) => r.id,
        canSelect: (r) => getReviewStep(r) !== null && !isAdvanceLocked(r),
      }),
    [filteredPendingApprovalsForMe, getReviewStep, isAdvanceLocked]
  );

  useEffect(() => {
    const valid = new Set(selectablePendingIds);
    setSelectedIds((prev) => {
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [selectablePendingIds]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedRequests.filter((req) => {
      if (statusFilter === 'actionable') {
        if (getReviewStep(req) === null || isAdvanceLocked(req)) return false;
      } else if (statusFilter !== 'all' && req.status !== statusFilter) {
        return false;
      }
      if (storeFilter !== 'all' && req.storeId !== storeFilter) return false;
      if (monthFilter && req.targetMonth !== monthFilter) return false;
      if (q) {
        const storeName = storeMap.get(req.storeId)?.name || '';
        const kioskName = req.kioskId ? kioskMap.get(req.kioskId)?.name || '' : '';
        const haystack = [
          req.userCode,
          req.userName,
          req.reason,
          req.targetMonth,
          storeName,
          kioskName,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [scopedRequests, statusFilter, storeFilter, monthFilter, searchQuery, storeMap, kioskMap, getReviewStep, isAdvanceLocked]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || statusFilter !== 'all' || storeFilter !== 'all' || monthFilter
  );

  const kpiStats = useMemo(() => {
    let pendingCount = 0;
    let pendingTotal = 0;
    let approvedThisMonthCount = 0;
    let approvedThisMonthTotal = 0;
    let disbursedThisMonthCount = 0;
    let disbursedThisMonthTotal = 0;
    let myPendingCount = 0;

    for (const r of scopedRequests) {
      if (r.status === 'pending' || r.status === 'manager_approved') {
        pendingCount += 1;
        pendingTotal += r.amount;
        if (r.userId === currentUser.id) myPendingCount += 1;
      }
      if (r.targetMonth === currentMonthYM) {
        if (r.status === 'approved') {
          approvedThisMonthCount += 1;
          approvedThisMonthTotal += r.amount;
        } else if (r.status === 'disbursed') {
          disbursedThisMonthCount += 1;
          disbursedThisMonthTotal += r.amount;
        }
      }
    }
    return {
      pendingCount,
      pendingTotal,
      approvedThisMonthCount,
      approvedThisMonthTotal,
      disbursedThisMonthCount,
      disbursedThisMonthTotal,
      myPendingCount,
    };
  }, [scopedRequests, currentMonthYM, currentUser.id]);

  const formModalKiosks = useMemo(() => {
    if (!formStoreId) return activeKiosks;
    const matched = activeKiosks.filter((k) => k.storeId === formStoreId);
    return matched.length > 0 ? matched : activeKiosks;
  }, [activeKiosks, formStoreId]);

  function openCreateModal() {
    const defaultStore =
      currentUser.storeId ||
      currentUser.assignedStoreIds?.[0] ||
      activeStores[0]?.id ||
      stores[0]?.id ||
      '';
    setFormStoreId(defaultStore);
    const defaultKiosk =
      currentUser.assignedKioskIds?.[0] ||
      activeKiosks.find((k) => !defaultStore || k.storeId === defaultStore)?.id ||
      '';
    setFormKioskId(defaultKiosk);
    setFormAmount('1000000');
    setFormTargetMonth(currentMonthYM);
    setFormNeededDate(todayYMD);
    setFormReason('');
    setFormError(null);
    setCreateOpen(true);
  }

  const lastHandledTriggerNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!initialTrigger) return;
    if (lastHandledTriggerNonceRef.current === initialTrigger.nonce) return;
    lastHandledTriggerNonceRef.current = initialTrigger.nonce;

    if (initialTrigger.kind === 'pending_queue') {
      setStatusFilter(canApprove ? 'actionable' : 'pending');
      setSearchQuery('');
      setStoreFilter('all');
      setMonthFilter('');
      setCreateOpen(false);
      window.setTimeout(() => {
        const el =
          document.getElementById('salary-advance-pending-queue') ||
          document.getElementById('salary-advance-list-section');
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else if (initialTrigger.kind === 'create') {
      openCreateModal();
    } else {
      setStatusFilter('all');
    }
  }, [initialTrigger, canApprove]);

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!formStoreId) {
      setFormError('Vui lòng chọn Cửa hàng / Đơn vị.');
      return;
    }
    const parsedAmount = Number(String(formAmount).replace(/[^\d]/g, ''));
    if (
      !Number.isFinite(parsedAmount) ||
      !Number.isInteger(parsedAmount) ||
      parsedAmount < MIN_SALARY_ADVANCE_VND ||
      parsedAmount > MAX_SALARY_ADVANCE_VND
    ) {
      setFormError(
        `Số tiền ứng phải từ ${formatCurrencyVND(MIN_SALARY_ADVANCE_VND)} đến ${formatCurrencyVND(
          MAX_SALARY_ADVANCE_VND
        )}.`
      );
      return;
    }
    if (formReason.trim().length < 5) {
      setFormError('Vui lòng nhập lý do ứng lương (tối thiểu 5 ký tự).');
      return;
    }

    setFormSubmitting(true);
    try {
      await onSubmitAdvance({
        storeId: formStoreId,
        kioskId: formKioskId || undefined,
        amount: parsedAmount,
        targetMonth: formTargetMonth,
        neededDate: formNeededDate,
        reason: formReason.trim(),
      });
      setCreateOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể gửi đề xuất ứng lương.');
    } finally {
      setFormSubmitting(false);
    }
  }

  async function handleApprove(req: SalaryAdvanceRequest) {
    setBusyId(req.id);
    try {
      await onReviewAdvance(req.id, 'approved');
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmActionModal(e: React.FormEvent) {
    e.preventDefault();
    if (!actionModal) return;
    const cleanNote = actionNote.trim();
    if (actionModal.kind === 'reject' && !cleanNote) {
      setActionError('Vui lòng nhập lý do từ chối.');
      return;
    }
    setActionError(null);
    setBusyId(actionModal.req.id);
    try {
      if (actionModal.kind === 'reject') {
        await onReviewAdvance(actionModal.req.id, 'rejected', cleanNote);
      } else {
        await onMarkDisbursed(actionModal.req.id, cleanNote);
      }
      setActionModal(null);
      setActionNote('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể thực hiện thao tác.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel(req: SalaryAdvanceRequest) {
    setBusyId(req.id);
    try {
      await onCancelAdvance(req.id);
    } finally {
      setBusyId(null);
    }
  }

  async function runBatchAdvanceDecision(
    decision: 'approved' | 'rejected',
    reasonNote = ''
  ) {
    if (selectedIds.length === 0) return;
    setBatchBusy(decision);
    setBatchBanner(null);
    const idSet = new Set(selectedIds);
    const targets = pendingApprovalsForMe.filter((r) => idSet.has(r.id));
    let succeededCount = 0;
    const failedItems: Array<{ label: string; reason: string }> = [];

    for (const req of targets) {
      try {
        await onReviewAdvance(req.id, decision, decision === 'rejected' ? reasonNote : undefined);
        succeededCount += 1;
      } catch (err) {
        failedItems.push({
          label: `${req.userName} (${formatCurrencyVND(req.amount)})`,
          reason: err instanceof Error ? err.message : 'Lỗi xử lý',
        });
      }
    }

    setBatchBusy(null);
    setSelectedIds([]);
    setBatchBanner(
      summarizeBatchResult({
        actionLabel: decision === 'approved' ? 'duyệt ứng lương' : 'từ chối ứng lương',
        succeededCount,
        failedItems,
      })
    );
  }

  async function handleConfirmBatchReject(e: React.FormEvent) {
    e.preventDefault();
    const clean = batchRejectNote.trim();
    if (clean.length < 3) {
      setBatchRejectError('Vui lòng nhập lý do từ chối chung (tối thiểu 3 ký tự).');
      return;
    }
    setBatchRejectError(null);
    await runBatchAdvanceDecision('rejected', clean);
    setBatchRejectOpen(false);
    setBatchRejectNote('');
  }

  const parsedPreviewAmount = Number(String(formAmount).replace(/[^\d]/g, '')) || 0;

  return (
    <div className="space-y-4">
      {/* Top Segmented Switcher (Chấm công | Ứng lương) + Create Action */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-2.5">
        {onOpenAttendance ? (
          <div
            role="tablist"
            aria-label="Phân mục chấm công và ứng lương"
            className="inline-flex items-center p-1 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected="false"
              onClick={onOpenAttendance}
              className="min-h-[38px] px-3.5 rounded-lg text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              <span>Chấm công</span>
              {attendancePendingCount > 0 && (
                <span className="font-mono tabular-nums text-[11px] text-orange-600 dark:text-orange-400 font-bold">
                  ({attendancePendingCount})
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected="true"
              className="min-h-[38px] px-3.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Ứng lương</span>
              {pendingApprovalsForMe.length > 0 && (
                <span className="font-mono tabular-nums text-[11px] opacity-90">
                  ({pendingApprovalsForMe.length})
                </span>
              )}
            </button>
          </div>
        ) : (
          <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-200 px-1.5">
            Đề xuất ứng lương & Phê duyệt
          </div>
        )}

        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap ml-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Đề xuất ứng lương</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Đang chờ duyệt
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {formatCurrencyVND(kpiStats.pendingTotal)}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
            {kpiStats.pendingCount} đề xuất trong phạm vi
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Đã duyệt (Chờ chi) · {currentMonthYM}
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 mt-1">
            {formatCurrencyVND(kpiStats.approvedThisMonthTotal)}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
            {kpiStats.approvedThisMonthCount} khoản chờ giải ngân
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Đã chi kỳ {currentMonthYM}
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {formatCurrencyVND(kpiStats.disbursedThisMonthTotal)}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
            {kpiStats.disbursedThisMonthCount} khoản đã giải ngân
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Đề xuất của tôi chờ duyệt
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 mt-1">
            {kpiStats.myPendingCount}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            Duyệt bởi Quản lý / Owner / Admin
          </div>
        </div>
      </div>

      {/* Pending Approvals Queue for Authorized Managers / Owners / Admin */}
      {canApprove && pendingApprovalsForMe.length > 0 && (
        <section
          id="salary-advance-pending-queue"
          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden scroll-mt-16"
        >
          <div className="px-4 py-3 bg-orange-50/70 dark:bg-orange-950/20 border-b border-orange-200/80 dark:border-orange-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <div className="flex items-center gap-2">
                <Banknote className="w-4 h-4 text-orange-600 shrink-0" />
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Đề xuất ứng lương cần duyệt ({filteredPendingApprovalsForMe.length}
                  {storeFilter !== 'all' ? `/${pendingApprovalsForMe.length}` : ''})
                </h2>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Hệ thống chặn tự duyệt đề xuất của chính mình
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {stores.length > 0 && (
                <select
                  value={storeFilter}
                  onChange={(e) => setStoreFilter(e.target.value)}
                  aria-label="Lọc nhanh hàng đợi ứng lương theo cửa hàng"
                  className="min-h-[38px] px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100"
                >
                  <option value="all">Tất cả cửa hàng</option>
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code ? `${s.code} · ` : ''}
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
              {selectablePendingIds.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIds((prev) =>
                      prev.length === selectablePendingIds.length ? [] : selectablePendingIds
                    )
                  }
                  className="min-h-[38px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  {selectedIds.length === selectablePendingIds.length
                    ? 'Bỏ chọn tất cả'
                    : `Chọn tất cả hợp lệ (${selectablePendingIds.length})`}
                </button>
              )}
            </div>
          </div>

          {selectedIds.length > 0 && (
            <div className="px-4 py-2.5 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold font-mono tabular-nums">
                Đã chọn {selectedIds.length} đề xuất ứng lương
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={batchBusy !== null}
                  onClick={() => void runBatchAdvanceDecision('approved')}
                  className="min-h-[38px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {batchBusy === 'approved' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>Duyệt hàng loạt ({selectedIds.length})</span>
                </button>
                <button
                  type="button"
                  disabled={batchBusy !== null}
                  onClick={() => {
                    setBatchRejectNote('');
                    setBatchRejectError(null);
                    setBatchRejectOpen(true);
                  }}
                  className="min-h-[38px] px-3.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Từ chối hàng loạt</span>
                </button>
                <button
                  type="button"
                  disabled={batchBusy !== null}
                  onClick={() => setSelectedIds([])}
                  className="min-h-[38px] px-2.5 rounded-lg border border-white/25 dark:border-zinc-400 text-xs font-medium hover:bg-white/10 dark:hover:bg-zinc-200 cursor-pointer"
                >
                  Bỏ chọn
                </button>
              </div>
            </div>
          )}

          {batchBanner && (
            <div
              className={`px-4 py-2.5 text-xs flex items-center justify-between gap-2 border-b ${
                batchBanner.tone === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-200'
                  : batchBanner.tone === 'warning'
                  ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50 text-amber-800 dark:text-amber-200'
                  : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/50 text-red-800 dark:text-red-200'
              }`}
            >
              <div>
                <strong className="font-semibold">{batchBanner.title}</strong> ·{' '}
                <span>{batchBanner.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setBatchBanner(null)}
                aria-label="Đóng thông báo hàng loạt"
                className="p-1 rounded hover:bg-black/5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {filteredPendingApprovalsForMe.length === 0 ? (
              <div className="p-5 text-center text-xs text-zinc-500 dark:text-zinc-400">
                Không có đề xuất ứng lương nào đang chờ duyệt tại cửa hàng đã chọn.
              </div>
            ) : (
              filteredPendingApprovalsForMe.map((req) => {
              const store = storeMap.get(req.storeId);
              const kiosk = req.kioskId ? kioskMap.get(req.kioskId) : undefined;
              const busy = busyId === req.id || batchBusy !== null;
              const reviewStep = getReviewStep(req);
              const isChecked = selectedIds.includes(req.id);

              return (
                <div
                  key={`pending_adv_${req.id}`}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <label
                      className="min-w-[44px] min-h-[44px] -ml-2 -mt-1 flex items-center justify-center rounded-xl shrink-0 cursor-pointer hover:bg-orange-100/70 dark:hover:bg-orange-900/20"
                      title="Chọn để xử lý hàng loạt"
                    >
                      <input
                        type="checkbox"
                        disabled={batchBusy !== null}
                        checked={isChecked}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setSelectedIds((prev) =>
                            checked ? [...prev, req.id] : prev.filter((id) => id !== req.id)
                          );
                        }}
                        aria-label={`Chọn đề xuất ứng lương của ${req.userName}`}
                        className="w-4 h-4 accent-orange-600 rounded"
                      />
                    </label>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span
                        className={`font-semibold ${
                          reviewStep === 'stage2'
                            ? 'text-indigo-700 dark:text-indigo-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {reviewStep === 'stage1'
                          ? 'Bước 1 (Quản lý)'
                          : req.status === 'manager_approved'
                          ? 'Bước 2 (Owner/Admin chốt)'
                          : 'Duyệt trực tiếp (Owner/Admin)'}
                      </span>
                      <span aria-hidden="true" className="text-zinc-400">·</span>
                      {req.userCode && (
                        <>
                          <span className="font-mono font-semibold tabular-nums text-orange-700 dark:text-orange-400">
                            {req.userCode}
                          </span>
                          <span aria-hidden="true" className="text-zinc-400">·</span>
                        </>
                      )}
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {req.userName}
                      </span>
                      <span aria-hidden="true" className="text-zinc-400">·</span>
                      <span className="text-zinc-600 dark:text-zinc-300">
                        {store ? (store.code ? `${store.code} · ${store.name}` : store.name) : req.storeId}
                      </span>
                      {kiosk && (
                        <>
                          <span aria-hidden="true" className="text-zinc-400">·</span>
                          <span className="text-zinc-500 dark:text-zinc-400">
                            {kiosk.code} ({kiosk.name})
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-mono tabular-nums">
                      <span className="text-sm font-bold text-orange-700 dark:text-orange-400">
                        {formatCurrencyVND(req.amount)}
                      </span>
                      <span aria-hidden="true" className="text-zinc-400">·</span>
                      <span className="text-zinc-700 dark:text-zinc-300">
                        Kỳ lương: {req.targetMonth}
                      </span>
                      <span aria-hidden="true" className="text-zinc-400">·</span>
                      <span className="text-zinc-700 dark:text-zinc-300">
                        Cần nhận: {formatFullDisplayDate(req.neededDate)}
                      </span>
                    </div>

                    <p className="text-xs text-zinc-600 dark:text-zinc-300">
                      Lý do: {req.reason}
                    </p>
                    {req.managerReviewedByName && (
                      <p className="text-[11px] text-indigo-700 dark:text-indigo-400">
                        Cấp 1 đã xác nhận: {req.managerReviewedByName}
                        {req.managerReviewNote ? ` (${req.managerReviewNote})` : ''}
                      </p>
                    )}
                  </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleApprove(req)}
                      className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                    >
                      {busy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {reviewStep === 'stage1' ? 'Duyệt Cấp 1 (QL)' : 'Chốt duyệt Cấp 2'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setActionModal({ kind: 'reject', req });
                        setActionNote('');
                        setActionError(null);
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-zinc-900 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Từ chối</span>
                    </button>
                  </div>
                </div>
              );
            }))}
          </div>
        </section>
      )}

      {/* Main Salary Advance Directory & Filters */}
      <section
        id="salary-advance-list-section"
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden scroll-mt-16"
      >
        <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Danh sách đề xuất ứng lương ({filteredRequests.length}/{scopedRequests.length})
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Theo dõi trạng thái phê duyệt và xác nhận giải ngân cho từng kỳ lương
              </p>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                  setStoreFilter('all');
                  setMonthFilter('');
                }}
                className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Xóa bộ lọc</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <ClearableInput
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onClear={() => setSearchQuery('')}
              clearButtonLabel="Xóa từ khóa tìm ứng lương"
              placeholder="Tìm mã NV, tên, lý do..."
              className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100"
            />
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'actionable' | SalaryAdvanceStatus)
              }
              aria-label="Lọc theo trạng thái ứng lương"
              className="h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100"
            >
              <option value="all">Tất cả trạng thái</option>
              {canApprove && (
                <option value="actionable">
                  Chờ tôi duyệt ({pendingApprovalsForMe.length})
                </option>
              )}
              <option value="pending">Chờ duyệt</option>
              <option value="manager_approved">QL đã duyệt · Chờ Owner/Admin</option>
              <option value="approved">Đã duyệt (Chờ chi)</option>
              <option value="disbursed">Đã chi</option>
              <option value="rejected">Từ chối</option>
              <option value="cancelled">Đã hủy</option>
            </select>
            <select
              value={storeFilter}
              onChange={(e) => setStoreFilter(e.target.value)}
              aria-label="Lọc theo cửa hàng"
              className="h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100"
            >
              <option value="all">Tất cả cửa hàng</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code ? `${s.code} — ` : ''}{s.name}
                </option>
              ))}
            </select>
            <MonthInputMY
              value={monthFilter}
              onChange={(next) => setMonthFilter(next)}
              ariaLabel="Lọc theo kỳ lương"
              buttonClassName="h-9 px-2.5 text-xs font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100 inline-flex items-center justify-between gap-2"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-orange-600" />
            <span>Đang tải danh sách đề xuất ứng lương...</span>
          </div>
        ) : scopedRequests.length === 0 ? (
          <div className="p-8 text-center space-y-2.5">
            <Wallet className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              Chưa có đề xuất ứng lương nào
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
              Nhân sự có thể gửi yêu cầu ứng lương trước kỳ và theo dõi quá trình duyệt, giải ngân ngay tại đây.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo đề xuất ứng lương</span>
            </button>
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Không tìm thấy đề xuất ứng lương nào khớp bộ lọc hiện tại.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
                setStoreFilter('all');
                setMonthFilter('');
              }}
              className="h-8 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
            >
              Xóa bộ lọc
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  <th className="py-2.5 px-3.5">Nhân sự & Đơn vị</th>
                  <th className="py-2.5 px-3.5">Số tiền & Kỳ</th>
                  <th className="py-2.5 px-3.5">Lý do & Ghi chú xử lý</th>
                  <th className="py-2.5 px-3.5">Trạng thái</th>
                  <th className="py-2.5 px-3.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                {filteredRequests.map((req) => {
                  const store = storeMap.get(req.storeId);
                  const kiosk = req.kioskId ? kioskMap.get(req.kioskId) : undefined;
                  const isMine = req.userId === currentUser.id;
                  const reviewStep = getReviewStep(req);
                  const canDisburseThis = canDisburseScoped(req);
                  const locked = isAdvanceLocked(req);
                  const busy = busyId === req.id;

                  const statusClass =
                    req.status === 'disbursed'
                      ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                      : req.status === 'approved'
                      ? 'text-blue-700 dark:text-blue-400 font-semibold'
                      : req.status === 'manager_approved'
                      ? 'text-indigo-700 dark:text-indigo-400 font-semibold'
                      : req.status === 'rejected'
                      ? 'text-red-600 dark:text-red-400 font-semibold'
                      : req.status === 'cancelled'
                      ? 'text-zinc-500 dark:text-zinc-400'
                      : 'text-amber-700 dark:text-amber-400 font-semibold';

                  return (
                    <tr
                      key={req.id}
                      className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30"
                    >
                      <td className="py-3 px-3.5 align-top">
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {req.userCode && (
                            <span className="font-mono tabular-nums text-orange-700 dark:text-orange-400 mr-1.5">
                              {req.userCode}
                            </span>
                          )}
                          {req.userName}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {store ? (store.code ? `${store.code} · ${store.name}` : store.name) : req.storeId}
                          {kiosk ? ` · ${kiosk.code}` : ''}
                        </div>
                      </td>

                      <td className="py-3 px-3.5 align-top font-mono tabular-nums">
                        <div className="font-bold text-zinc-900 dark:text-zinc-100">
                          {formatCurrencyVND(req.amount)}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Kỳ {req.targetMonth} · Cần {formatFullDisplayDate(req.neededDate)}
                        </div>
                      </td>

                      <td className="py-3 px-3.5 align-top max-w-md">
                        <div className="text-zinc-800 dark:text-zinc-200">{req.reason}</div>
                        {req.managerReviewedByName && (
                          <div className="text-[11px] text-indigo-700 dark:text-indigo-400 mt-1">
                            Cấp 1 (QL): {req.managerReviewedByName}
                            {req.managerReviewNote ? ` — ${req.managerReviewNote}` : ''}
                          </div>
                        )}
                        {req.reviewedByName && (
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Cấp 2 (Owner/Admin): {req.reviewedByName}
                            {req.reviewNote ? ` — ${req.reviewNote}` : ''}
                          </div>
                        )}
                        {req.disbursedByName && (
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                            Chi bởi {req.disbursedByName}
                            {req.disbursementNote ? ` · ${req.disbursementNote}` : ''}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3.5 align-top whitespace-nowrap">
                        <span className={statusClass}>{salaryAdvanceStatusLabel(req.status)}</span>
                        {locked && (
                          <div className="text-[11px] text-amber-700 dark:text-amber-400 inline-flex items-center gap-1 mt-0.5">
                            <Lock className="w-3 h-3" />
                            <span>Đã chốt kỳ {req.targetMonth}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3.5 align-top text-right whitespace-nowrap">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {reviewStep && (
                            <>
                              <button
                                type="button"
                                disabled={busy || locked}
                                title={locked ? `Kỳ lương ${req.targetMonth} đã chốt` : undefined}
                                onClick={() => void handleApprove(req)}
                                className="min-h-[36px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-[11px] font-semibold cursor-pointer"
                              >
                                {reviewStep === 'stage1' ? 'Duyệt C1' : 'Chốt duyệt'}
                              </button>
                              <button
                                type="button"
                                disabled={busy || locked}
                                title={locked ? `Kỳ lương ${req.targetMonth} đã chốt` : undefined}
                                onClick={() => {
                                  setActionModal({ kind: 'reject', req });
                                  setActionNote('');
                                  setActionError(null);
                                }}
                                className="min-h-[36px] px-2.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-45 disabled:cursor-not-allowed text-[11px] font-semibold cursor-pointer"
                              >
                                Từ chối
                              </button>
                            </>
                          )}
                          {canDisburseThis && (
                            <button
                              type="button"
                              disabled={busy || locked}
                              title={locked ? `Kỳ lương ${req.targetMonth} đã chốt` : undefined}
                              onClick={() => {
                                setActionModal({ kind: 'disburse', req });
                                setActionNote('');
                                setActionError(null);
                              }}
                              className="min-h-[36px] px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 disabled:opacity-45 disabled:cursor-not-allowed text-white dark:text-zinc-900 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Đánh dấu đã chi</span>
                            </button>
                          )}
                          {isMine && req.status === 'pending' && (
                            <button
                              type="button"
                              disabled={busy || locked}
                              title={locked ? `Kỳ lương ${req.targetMonth} đã chốt` : undefined}
                              onClick={() => void handleCancel(req)}
                              className="min-h-[36px] px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-45 disabled:cursor-not-allowed text-[11px] font-medium cursor-pointer"
                            >
                              Hủy
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create Salary Advance Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="adv-create-title"
          className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleCreateSubmit(e)}
            className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
          >
            <div className="px-5 py-4 bg-zinc-950 dark:bg-[#232427] text-white border-b border-zinc-800 flex items-center justify-between">
              <div>
                <h3 id="adv-create-title" className="text-base font-semibold">
                  Đề xuất ứng lương
                </h3>
                <p className="text-xs text-zinc-400">
                  Chuyển trực tiếp tới Quản lý cửa hàng/chuỗi, Owner và Admin duyệt
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Đóng biểu mẫu ứng lương"
                className="min-w-[44px] min-h-[44px] w-10 h-10 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {formError && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl text-xs text-red-700 dark:text-red-300">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Cửa hàng / Đơn vị *
                  </label>
                  <select
                    required
                    value={formStoreId}
                    onChange={(e) => {
                      const nextStoreId = e.target.value;
                      setFormStoreId(nextStoreId);
                      const matchingKiosk = activeKiosks.find((k) => k.storeId === nextStoreId);
                      if (
                        matchingKiosk &&
                        !activeKiosks.some((k) => k.id === formKioskId && k.storeId === nextStoreId)
                      ) {
                        setFormKioskId(matchingKiosk.id);
                      }
                    }}
                    className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                  >
                    <option value="">-- Chọn cửa hàng --</option>
                    {activeStores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code ? `${s.code} — ` : ''}{s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Quầy Takeaway (tuỳ chọn)
                  </label>
                  <select
                    value={formKioskId}
                    onChange={(e) => {
                      const nextKioskId = e.target.value;
                      setFormKioskId(nextKioskId);
                      const matched = kiosks.find((k) => k.id === nextKioskId);
                      if (matched?.storeId) setFormStoreId(matched.storeId);
                    }}
                    className="w-full h-10 px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                  >
                    <option value="">-- Không gắn riêng quầy --</option>
                    {formModalKiosks.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.code} — {k.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Số tiền muốn ứng (VNĐ) *
                </label>
                <ClearableInput
                  type="number"
                  min={MIN_SALARY_ADVANCE_VND}
                  max={MAX_SALARY_ADVANCE_VND}
                  step={10000}
                  required
                  value={formAmount}
                  onChange={(e) => setFormAmount(e.target.value)}
                  onClear={() => setFormAmount('')}
                  clearButtonLabel="Xóa số tiền ứng"
                  className="w-full h-10 px-3 text-sm font-mono tabular-nums font-semibold bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                />
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono tabular-nums font-semibold text-orange-700 dark:text-orange-400">
                    Bằng số hiển thị: {formatCurrencyVND(parsedPreviewAmount)}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {AMOUNT_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setFormAmount(String(preset))}
                        className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:border-orange-500 text-[11px] font-mono tabular-nums text-zinc-700 dark:text-zinc-200 cursor-pointer"
                      >
                        {(preset / 1_000_000).toLocaleString('vi-VN')}tr
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Khấu trừ vào kỳ lương *
                  </label>
                  <MonthInputMY
                    value={formTargetMonth}
                    onChange={(next) => setFormTargetMonth(next)}
                    ariaLabel="Khấu trừ vào kỳ lương"
                    className="w-full"
                    buttonClassName="w-full h-10 px-3 text-xs font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 inline-flex items-center justify-between gap-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Ngày mong muốn nhận tiền *
                  </label>
                  <DateInputDMY
                    required
                    value={formNeededDate}
                    onChange={(next) => setFormNeededDate(next)}
                    ariaLabel="Ngày mong muốn nhận tiền"
                    className="w-full"
                    inputClassName="w-full h-10 pl-3 pr-9 text-xs font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Lý do ứng lương *
                </label>
                <textarea
                  rows={3}
                  required
                  value={formReason}
                  onChange={(e) => setFormReason(e.target.value)}
                  placeholder="VD: Chi phí sinh hoạt / Việc gia đình cần thanh toán gấp trước kỳ lương..."
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                />
              </div>
              {isCreateMonthLocked && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/70 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                  <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Kỳ lương tháng <strong>{formatMonthMY(formTargetMonth)}</strong> của đơn vị này đã chốt chính thức. Vui lòng chọn kỳ lương chưa chốt để gửi đề xuất ứng lương.
                  </span>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={formSubmitting || isCreateMonthLocked}
                className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {formSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{formSubmitting ? 'Đang gửi...' : 'Gửi đề xuất duyệt'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reject or Disbursement Modal */}
      {actionModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="adv-action-title"
          className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleConfirmActionModal(e)}
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 id="adv-action-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {actionModal.kind === 'reject'
                  ? 'Từ chối đề xuất ứng lương'
                  : 'Xác nhận đã giải ngân ứng lương'}
              </h3>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                aria-label="Đóng"
                className="min-w-[40px] min-h-[40px] rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="text-xs text-zinc-600 dark:text-zinc-300">
                Nhân sự: <strong>{actionModal.req.userName}</strong> ·{' '}
                <strong className="font-mono tabular-nums text-orange-700 dark:text-orange-400">
                  {formatCurrencyVND(actionModal.req.amount)}
                </strong>{' '}
                (kỳ {actionModal.req.targetMonth})
              </div>
              {actionError && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-xs text-red-700 dark:text-red-300">
                  {actionError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  {actionModal.kind === 'reject'
                    ? 'Lý do từ chối *'
                    : 'Ghi chú giải ngân (tuỳ chọn, VD: Chuyển khoản VCB / Chi tiền mặt)'}
                </label>
                <textarea
                  rows={3}
                  required={actionModal.kind === 'reject'}
                  value={actionNote}
                  onChange={(e) => setActionNote(e.target.value)}
                  placeholder={
                    actionModal.kind === 'reject'
                      ? 'Nhập lý do từ chối để nhân sự nắm thông tin...'
                      : 'VD: Đã chuyển khoản ngân hàng ngày ...'
                  }
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="min-h-[40px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busyId === actionModal.req.id}
                className={`min-h-[40px] px-4 rounded-xl disabled:opacity-50 text-white text-xs font-semibold cursor-pointer ${
                  actionModal.kind === 'reject'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {actionModal.kind === 'reject' ? 'Xác nhận từ chối' : 'Xác nhận đã chi'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Batch Reject Modal for Salary Advances */}
      {batchRejectOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="batch-adv-reject-title"
          className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleConfirmBatchReject(e)}
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 id="batch-adv-reject-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Từ chối hàng loạt ({selectedIds.length} đề xuất ứng lương)
              </h3>
              <button
                type="button"
                onClick={() => setBatchRejectOpen(false)}
                aria-label="Đóng"
                className="min-w-[40px] min-h-[40px] rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              {batchRejectError && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-xs text-red-700 dark:text-red-300">
                  {batchRejectError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Lý do từ chối chung *
                </label>
                <textarea
                  rows={3}
                  required
                  value={batchRejectNote}
                  onChange={(e) => setBatchRejectNote(e.target.value)}
                  placeholder="Nhập lý do áp dụng cho các đề xuất đã chọn..."
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBatchRejectOpen(false)}
                className="min-h-[40px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={batchBusy !== null}
                className="min-h-[40px] px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
              >
                {batchBusy === 'rejected' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Xác nhận từ chối ({selectedIds.length})</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
