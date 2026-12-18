import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BadgePercent,
  Calculator,
  CalendarDays,
  Check,
  Clock,
  Coins,
  Lock,
  MinusCircle,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import type {
  PayrollAdjustmentEntry,
  PayrollAdjustmentEntryInput,
  PayrollEntryKind,
  PayrollEntryRecurrence,
  PayrollPeriod,
  PayrollSalaryUnitType,
  PayrollShiftRateSlot,
  PayrollStandardDaysConfig,
  ShiftCatalogItem,
  StaffPayrollRateConfig,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
  UserRole,
} from '../shared/types';
import {
  MAX_PAYROLL_SHIFT_RATE_SLOTS,
  buildDefaultPayrollShiftRates,
  buildDefaultStandardWorkDaysYear,
  canActorEditStaffPayroll,
  canActorManageUnitScope,
  computeDefaultStandardWorkDaysForMonth,
  doesPayrollEntryApplyToMonth,
  isPayrollPeriodLockedForMonthAndStore,
  normalizeStandardWorkDaysMap,
  normalizeUserRole,
  resolveEffectiveUserStoreIds,
  sanitizeHourlyRateVnd,
  sanitizePayrollShiftRates,
} from '../lib/firestoreValidation';
import { formatCurrencyVND } from '../utils/takeawayUtils';
import { formatMonthMY, roleLabel } from '../utils/scheduleUtils';
import { ClearableInput } from './ClearableFields';
import { MonthInputMY } from './DateTimeInputs';

type PayrollConfigSubTab =
  | 'standard_days'
  | 'shift_rates'
  | 'allowance'
  | 'bonus'
  | 'deduction';

interface PayrollConfigViewProps {
  currentUser: UserProfile;
  sessionRole: UserRole;
  assignedStoreIds?: string[];
  assignedKioskIds: string[];
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  shiftCatalogs?: ShiftCatalogItem[];
  users: UserProfile[];
  standardDaysConfigs: PayrollStandardDaysConfig[];
  staffPayrollRates: StaffPayrollRateConfig[];
  payrollEntries: PayrollAdjustmentEntry[];
  payrollPeriods?: PayrollPeriod[];
  onSaveStandardDays: (input: {
    scopeKey: string;
    year: number;
    months: Record<string, number>;
  }) => Promise<void>;
  onSaveStaffRate: (input: {
    userId: string;
    shiftRates: PayrollShiftRateSlot[];
    hourlyRateVnd?: number;
    note: string;
  }) => Promise<void>;
  onSavePayrollEntry: (input: PayrollAdjustmentEntryInput) => Promise<void>;
  onDeletePayrollEntry: (entryId: string) => Promise<void>;
  onOpenPayrollEstimate?: () => void;
  onBack: () => void;
}

const MONTH_KEYS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'] as const;

const ENTRY_PRESETS: Record<PayrollEntryKind, string[]> = {
  allowance: [
    'Phụ cấp xăng xe',
    'Phụ cấp ăn trưa',
    'Phụ cấp chuyên cần',
    'Phụ cấp điện thoại',
    'Phụ cấp gửi xe',
  ],
  bonus: [
    'Thưởng doanh số',
    'Thưởng chuyên cần',
    'Thưởng KPI',
    'Thưởng lễ / Tết',
    'Thưởng đột xuất',
  ],
  deduction: [
    'Đi muộn / Về sớm',
    'Hao hụt quầy',
    'Bồi hoàn vật tư',
    'Sai quy trình vận hành',
    'Khấu trừ khác',
  ],
};

function currentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function daysInMonthUTC(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

export const PayrollConfigView: React.FC<PayrollConfigViewProps> = ({
  currentUser,
  sessionRole,
  assignedStoreIds = [],
  assignedKioskIds,
  stores,
  kiosks,
  shiftCatalogs = [],
  users,
  standardDaysConfigs,
  staffPayrollRates,
  payrollEntries,
  payrollPeriods = [],
  onSaveStandardDays,
  onSaveStaffRate,
  onSavePayrollEntry,
  onDeletePayrollEntry,
  onOpenPayrollEstimate,
  onBack,
}) => {
  const normalizedRole = normalizeUserRole(sessionRole);
  const isGlobalManager = normalizedRole === 'admin' || normalizedRole === 'owner';

  const effectiveActorStoreIds = useMemo(() => {
    const set = new Set<string>([
      ...assignedStoreIds,
      ...resolveEffectiveUserStoreIds({
        assignedStoreIds: currentUser.assignedStoreIds,
        storeId: currentUser.storeId,
      }),
    ]);
    if (set.size === 0 && normalizedRole === 'shop_manager' && currentUser.department?.trim()) {
      const normDept = currentUser.department.trim().toLowerCase();
      for (const s of stores) {
        if (s.name.trim().toLowerCase() === normDept) {
          set.add(s.id);
        }
      }
    }
    return Array.from(set);
  }, [
    assignedStoreIds,
    currentUser.assignedStoreIds,
    currentUser.storeId,
    currentUser.department,
    normalizedRole,
    stores,
  ]);

  const scopedStores = useMemo(() => {
    return stores.filter((s) =>
      canActorManageUnitScope({
        actorRole: sessionRole,
        actorAssignedStoreIds: effectiveActorStoreIds,
        actorAssignedKioskIds: assignedKioskIds,
        storeId: s.id,
      })
    );
  }, [stores, sessionRole, effectiveActorStoreIds, assignedKioskIds]);

  const storeNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of stores) {
      map.set(s.id, s.name);
    }
    return map;
  }, [stores]);

  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const scopedStaff = useMemo(() => {
    return users
      .filter((u) => {
        if (!u.isActive) return false;
        return canActorEditStaffPayroll({
          actorUserId: currentUser.id,
          actorUid: currentUser.linkedUid,
          actorRole: sessionRole,
          actorAssignedStoreIds: effectiveActorStoreIds,
          actorAssignedKioskIds: assignedKioskIds,
          actorStoreId: currentUser.storeId,
          actorDepartment: currentUser.department,
          kiosks,
          target: u,
        });
      })
      .sort((a, b) => a.internalName.localeCompare(b.internalName, 'vi'));
  }, [
    users,
    currentUser.id,
    currentUser.linkedUid,
    currentUser.storeId,
    currentUser.department,
    sessionRole,
    effectiveActorStoreIds,
    assignedKioskIds,
    kiosks,
  ]);

  const shiftTemplateSuggestions = useMemo(() => {
    const set = new Set<string>();
    for (const sc of shiftCatalogs) {
      if (sc.isActive && sc.name?.trim()) set.add(sc.name.trim());
    }
    for (const k of kiosks) {
      for (const tpl of k.shiftTemplates || []) {
        if (tpl.name?.trim()) set.add(tpl.name.trim());
      }
    }
    for (const fallback of ['Ca Sáng', 'Ca Chiều', 'Ca Tối', 'Ca 1', 'Ca 2', 'Ca 3']) {
      set.add(fallback);
    }
    return Array.from(set);
  }, [shiftCatalogs, kiosks]);

  const [activeTab, setActiveTab] = useState<PayrollConfigSubTab>('standard_days');
  const [formError, setFormError] = useState('');

  // ---------------- 1. Standard Working Days ----------------
  const [stdScopeKey, setStdScopeKey] = useState<string>(() =>
    isGlobalManager ? 'global' : scopedStores[0]?.id || ''
  );
  const [stdYear, setStdYear] = useState<number>(() => new Date().getFullYear());
  const [stdMonthsDraft, setStdMonthsDraft] = useState<Record<string, number>>(() =>
    buildDefaultStandardWorkDaysYear(new Date().getFullYear())
  );
  const [savingStdDays, setSavingStdDays] = useState(false);

  useEffect(() => {
    if (!isGlobalManager && (!stdScopeKey || stdScopeKey === 'global') && scopedStores[0]?.id) {
      setStdScopeKey(scopedStores[0].id);
    }
  }, [isGlobalManager, stdScopeKey, scopedStores]);

  const matchedStdConfig = useMemo(() => {
    return (
      standardDaysConfigs.find(
        (cfg) => cfg.scopeKey === stdScopeKey && cfg.year === stdYear
      ) || null
    );
  }, [standardDaysConfigs, stdScopeKey, stdYear]);

  useEffect(() => {
    if (matchedStdConfig) {
      setStdMonthsDraft(normalizeStandardWorkDaysMap(stdYear, matchedStdConfig.months));
    } else {
      setStdMonthsDraft(buildDefaultStandardWorkDaysYear(stdYear));
    }
  }, [matchedStdConfig, stdYear]);

  const totalAnnualStandardDays = useMemo(() => {
    return MONTH_KEYS.reduce((acc, mKey) => acc + (Number(stdMonthsDraft[mKey]) || 0), 0);
  }, [stdMonthsDraft]);

  const handleResetStandardDaysDefault = () => {
    setFormError('');
    setStdMonthsDraft(buildDefaultStandardWorkDaysYear(stdYear));
  };

  const handleChangeMonthDays = (mKey: string, monthNum: number, raw: string) => {
    const maxDays = daysInMonthUTC(stdYear, monthNum);
    const cleaned = raw.replace(/[^\d]/g, '');
    if (!cleaned) {
      setStdMonthsDraft((prev) => ({ ...prev, [mKey]: 0 }));
      return;
    }
    const parsed = Math.min(maxDays, Math.max(0, Number(cleaned)));
    setStdMonthsDraft((prev) => ({ ...prev, [mKey]: parsed }));
  };

  const handleSaveStandardDays = async () => {
    setFormError('');
    if (!stdScopeKey || (!isGlobalManager && stdScopeKey === 'global')) {
      setFormError('Tài khoản của bạn chưa được gán đơn vị/quán cụ thể để cấu hình ngày công chuẩn.');
      return;
    }
    for (const [idx, mKey] of MONTH_KEYS.entries()) {
      const val = Number(stdMonthsDraft[mKey]);
      const maxDays = daysInMonthUTC(stdYear, idx + 1);
      if (!Number.isFinite(val) || val < 1 || val > maxDays) {
        setFormError(
          `Tháng ${mKey}/${stdYear} phải có số ngày công chuẩn từ 1 đến ${maxDays}.`
        );
        return;
      }
    }
    setSavingStdDays(true);
    try {
      await onSaveStandardDays({
        scopeKey: stdScopeKey,
        year: stdYear,
        months: stdMonthsDraft,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu ngày công chuẩn.');
    } finally {
      setSavingStdDays(false);
    }
  };

  // ---------------- 2. Shift Rates (Dynamic official shifts + Hourly rate) ----------------
  const [rateStoreFilter, setRateStoreFilter] = useState<string>('all');
  const [rateRoleFilter, setRateRoleFilter] = useState<'all' | UserRole>('all');
  const [rateSearch, setRateSearch] = useState('');
  const [editingRateStaff, setEditingRateStaff] = useState<UserProfile | null>(null);
  const [rateSlotsDraft, setRateSlotsDraft] = useState<PayrollShiftRateSlot[]>(() =>
    buildDefaultPayrollShiftRates()
  );
  const [hourlyRateVndDraft, setHourlyRateVndDraft] = useState<number>(0);
  const [rateNoteDraft, setRateNoteDraft] = useState('');
  const [addCatalogShiftId, setAddCatalogShiftId] = useState('');
  const [savingRate, setSavingRate] = useState(false);

  const activeShiftCatalogs = useMemo(
    () =>
      shiftCatalogs
        .filter((sc) => sc.isActive)
        .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.name.localeCompare(b.name, 'vi')),
    [shiftCatalogs]
  );

  const staffRateMap = useMemo(() => {
    const map = new Map<string, StaffPayrollRateConfig>();
    for (const r of staffPayrollRates) {
      map.set(r.userId, r);
    }
    return map;
  }, [staffPayrollRates]);

  const availableRateRoles = useMemo(() => {
    const roles = new Set<UserRole>();
    for (const u of scopedStaff) {
      roles.add(normalizeUserRole(u.role));
    }
    return Array.from(roles);
  }, [scopedStaff]);

  const filteredRateStaff = useMemo(() => {
    const q = rateSearch.trim().toLowerCase();
    return scopedStaff.filter((u) => {
      if (rateRoleFilter !== 'all' && normalizeUserRole(u.role) !== rateRoleFilter) {
        return false;
      }
      if (rateStoreFilter !== 'all') {
        const storesOfStaff = resolveEffectiveUserStoreIds({
          assignedStoreIds: u.assignedStoreIds,
          storeId: u.storeId,
        });
        if (!storesOfStaff.includes(rateStoreFilter)) return false;
      }
      if (!q) return true;
      return (
        u.internalName.toLowerCase().includes(q) ||
        (u.staffCode || '').toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q)
      );
    });
  }, [scopedStaff, rateStoreFilter, rateRoleFilter, rateSearch]);

  const buildUnitSeededSlotsForStaff = (staff: UserProfile): PayrollShiftRateSlot[] => {
    const staffStoreIds = resolveEffectiveUserStoreIds({
      assignedStoreIds: staff.assignedStoreIds,
      storeId: staff.storeId,
    });
    const matchedStores = stores.filter((s) => staffStoreIds.includes(s.id));
    const templates: Array<{ id?: string; name: string }> = [];
    const seen = new Set<string>();
    for (const st of matchedStores) {
      for (const tpl of st.shiftTemplates || []) {
        const cleanName = tpl.name?.trim();
        if (!cleanName) continue;
        const key = cleanName.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        const cat = activeShiftCatalogs.find(
          (c) => c.id === tpl.id || c.name.trim().toLowerCase() === key
        );
        templates.push({ id: cat?.id || tpl.id, name: cleanName });
      }
    }
    if (templates.length === 0) {
      for (const k of kiosks) {
        if (
          staff.assignedKioskIds?.includes(k.id) ||
          (k.storeId && staffStoreIds.includes(k.storeId))
        ) {
          for (const tpl of k.shiftTemplates || []) {
            const cleanName = tpl.name?.trim();
            if (!cleanName) continue;
            const key = cleanName.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            const cat = activeShiftCatalogs.find(
              (c) => c.id === tpl.id || c.name.trim().toLowerCase() === key
            );
            templates.push({ id: cat?.id || tpl.id, name: cleanName });
          }
        }
      }
    }
    if (templates.length > 0) {
      return templates.slice(0, MAX_PAYROLL_SHIFT_RATE_SLOTS).map((tpl, idx) => ({
        slotIndex: idx + 1,
        shiftCatalogId: tpl.id,
        shiftName: tpl.name,
        unitType: 'per_shift',
        amount: 0,
      }));
    }
    if (activeShiftCatalogs.length > 0) {
      return activeShiftCatalogs.slice(0, MAX_PAYROLL_SHIFT_RATE_SLOTS).map((cat, idx) => ({
        slotIndex: idx + 1,
        shiftCatalogId: cat.id,
        shiftName: cat.name,
        unitType: 'per_shift',
        amount: 0,
      }));
    }
    return buildDefaultPayrollShiftRates();
  };

  const openEditStaffRate = (staff: UserProfile) => {
    setFormError('');
    const existing = staffRateMap.get(staff.id);
    setRateSlotsDraft(
      existing ? sanitizePayrollShiftRates(existing.shiftRates) : buildUnitSeededSlotsForStaff(staff)
    );
    setHourlyRateVndDraft(sanitizeHourlyRateVnd(existing?.hourlyRateVnd));
    setRateNoteDraft(existing?.note || '');
    setAddCatalogShiftId('');
    setEditingRateStaff(staff);
  };

  const handleUpdateSlotDraft = (
    slotIndex: number,
    patch: Partial<PayrollShiftRateSlot>
  ) => {
    setRateSlotsDraft((prev) =>
      prev.map((slot) => (slot.slotIndex === slotIndex ? { ...slot, ...patch } : slot))
    );
  };

  const handleAddShiftSlot = (catalogId?: string) => {
    setRateSlotsDraft((prev) => {
      if (prev.length >= MAX_PAYROLL_SHIFT_RATE_SLOTS) return prev;
      const cat = catalogId ? activeShiftCatalogs.find((c) => c.id === catalogId) : undefined;
      const nextIndex = prev.length + 1;
      return [
        ...prev,
        {
          slotIndex: nextIndex,
          shiftCatalogId: cat?.id,
          shiftName: cat?.name || `Ca ${nextIndex}`,
          unitType: 'per_shift',
          amount: 0,
        },
      ];
    });
    setAddCatalogShiftId('');
  };

  const handleRemoveShiftSlot = (slotIndex: number) => {
    setRateSlotsDraft((prev) => {
      if (prev.length <= 1) return prev;
      return prev
        .filter((s) => s.slotIndex !== slotIndex)
        .map((s, idx) => ({ ...s, slotIndex: idx + 1 }));
    });
  };

  const handleSyncUnitShiftsIntoDraft = () => {
    if (!editingRateStaff) return;
    const seeded = buildUnitSeededSlotsForStaff(editingRateStaff);
    setRateSlotsDraft((prev) => {
      const merged = [...prev];
      const existingNames = new Set(merged.map((s) => s.shiftName.trim().toLowerCase()));
      const existingCatIds = new Set(
        merged.map((s) => s.shiftCatalogId).filter(Boolean) as string[]
      );
      for (const slot of seeded) {
        if (merged.length >= MAX_PAYROLL_SHIFT_RATE_SLOTS) break;
        const nameKey = slot.shiftName.trim().toLowerCase();
        if (
          existingNames.has(nameKey) ||
          (slot.shiftCatalogId && existingCatIds.has(slot.shiftCatalogId))
        ) {
          continue;
        }
        merged.push({ ...slot, slotIndex: merged.length + 1 });
        existingNames.add(nameKey);
        if (slot.shiftCatalogId) existingCatIds.add(slot.shiftCatalogId);
      }
      return merged.map((s, idx) => ({ ...s, slotIndex: idx + 1 }));
    });
  };

  const handleSaveStaffRate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRateStaff) return;
    setFormError('');
    setSavingRate(true);
    try {
      await onSaveStaffRate({
        userId: editingRateStaff.id,
        shiftRates: rateSlotsDraft,
        hourlyRateVnd: sanitizeHourlyRateVnd(hourlyRateVndDraft),
        note: rateNoteDraft,
      });
      setEditingRateStaff(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu mức lương nhân viên.');
    } finally {
      setSavingRate(false);
    }
  };

  // ---------------- 3/4/5. Allowances, Bonuses, Deductions ----------------
  const [entryMonthFilter, setEntryMonthFilter] = useState<string>(() => currentYearMonth());
  const [entryStoreFilter, setEntryStoreFilter] = useState<string>('all');
  const [entryStaffFilter, setEntryStaffFilter] = useState<string>('all');
  const [entryRecurrenceFilter, setEntryRecurrenceFilter] = useState<
    'all' | PayrollEntryRecurrence
  >('all');
  const [entrySearch, setEntrySearch] = useState('');

  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [entryFormKind, setEntryFormKind] = useState<PayrollEntryKind>('allowance');
  const [entryFormUserId, setEntryFormUserId] = useState<string>('');
  const [entryFormStoreId, setEntryFormStoreId] = useState<string>('');
  const [entryFormTitle, setEntryFormTitle] = useState<string>('');
  const [entryFormAmount, setEntryFormAmount] = useState<string>('');
  const [entryFormRecurrence, setEntryFormRecurrence] =
    useState<PayrollEntryRecurrence>('monthly_fixed');
  const [entryFormTargetMonth, setEntryFormTargetMonth] = useState<string>(() =>
    currentYearMonth()
  );
  const [entryFormIsActive, setEntryFormIsActive] = useState<boolean>(true);
  const [entryFormNote, setEntryFormNote] = useState<string>('');
  const [savingEntry, setSavingEntry] = useState(false);
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<PayrollAdjustmentEntry | null>(
    null
  );
  const [deletingEntry, setDeletingEntry] = useState(false);

  const activeEntryKind: PayrollEntryKind =
    activeTab === 'allowance' || activeTab === 'bonus' || activeTab === 'deduction'
      ? activeTab
      : 'allowance';

  const visibleEntries = useMemo(() => {
    return payrollEntries.filter((e) => {
      const targetUser = userMap.get(e.userId);
      return canActorEditStaffPayroll({
        actorUserId: currentUser.id,
        actorUid: currentUser.linkedUid,
        actorRole: sessionRole,
        actorAssignedStoreIds: effectiveActorStoreIds,
        actorAssignedKioskIds: assignedKioskIds,
        actorStoreId: currentUser.storeId,
        actorDepartment: currentUser.department,
        kiosks,
        target: targetUser || {
          id: e.userId,
          role: 'staff',
          storeId: e.storeId,
        },
      });
    });
  }, [
    payrollEntries,
    userMap,
    currentUser.id,
    currentUser.linkedUid,
    currentUser.storeId,
    currentUser.department,
    sessionRole,
    effectiveActorStoreIds,
    assignedKioskIds,
    kiosks,
  ]);

  const scopedEntriesForKind = useMemo(() => {
    const q = entrySearch.trim().toLowerCase();
    return visibleEntries.filter((e) => {
      if (e.kind !== activeEntryKind) return false;
      if (entryStoreFilter !== 'all' && e.storeId !== entryStoreFilter) return false;
      if (entryStaffFilter !== 'all' && e.userId !== entryStaffFilter) return false;
      if (entryRecurrenceFilter !== 'all' && e.recurrence !== entryRecurrenceFilter) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.userName.toLowerCase().includes(q) ||
        (e.userCode || '').toLowerCase().includes(q) ||
        (e.note || '').toLowerCase().includes(q)
      );
    });
  }, [
    visibleEntries,
    activeEntryKind,
    entryStoreFilter,
    entryStaffFilter,
    entryRecurrenceFilter,
    entrySearch,
  ]);

  const entryMetricsForMonth = useMemo(() => {
    let appliedCount = 0;
    let appliedTotalVnd = 0;
    let fixedCount = 0;
    let adhocCount = 0;
    for (const item of scopedEntriesForKind) {
      if (item.recurrence === 'monthly_fixed') fixedCount += 1;
      else adhocCount += 1;
      if (doesPayrollEntryApplyToMonth(item, entryMonthFilter)) {
        appliedCount += 1;
        appliedTotalVnd += item.amount;
      }
    }
    return {
      totalCount: scopedEntriesForKind.length,
      appliedCount,
      appliedTotalVnd,
      fixedCount,
      adhocCount,
    };
  }, [scopedEntriesForKind, entryMonthFilter]);

  const lockedStoresForEntryMonth = useMemo(() => {
    if (entryStoreFilter !== 'all') {
      const locked = isPayrollPeriodLockedForMonthAndStore({
        periods: payrollPeriods,
        targetMonth: entryMonthFilter,
        storeId: entryStoreFilter,
      });
      return locked ? [storeNameMap.get(entryStoreFilter) || entryStoreFilter] : [];
    }
    const names: string[] = [];
    for (const s of scopedStores) {
      if (
        isPayrollPeriodLockedForMonthAndStore({
          periods: payrollPeriods,
          targetMonth: entryMonthFilter,
          storeId: s.id,
        })
      ) {
        names.push(s.name);
      }
    }
    return names;
  }, [entryStoreFilter, payrollPeriods, entryMonthFilter, scopedStores, storeNameMap]);

  const isSelectedFilterStoreMonthLocked = useMemo(() => {
    if (entryStoreFilter === 'all') {
      return scopedStores.length > 0 && lockedStoresForEntryMonth.length === scopedStores.length;
    }
    return isPayrollPeriodLockedForMonthAndStore({
      periods: payrollPeriods,
      targetMonth: entryMonthFilter,
      storeId: entryStoreFilter,
    });
  }, [entryStoreFilter, scopedStores.length, lockedStoresForEntryMonth.length, payrollPeriods, entryMonthFilter]);

  const isEntryFormTargetLocked = useMemo(() => {
    return isPayrollPeriodLockedForMonthAndStore({
      periods: payrollPeriods,
      targetMonth: entryFormTargetMonth,
      storeId: entryFormStoreId,
    });
  }, [payrollPeriods, entryFormTargetMonth, entryFormStoreId]);

  const openAddEntryModal = (kind: PayrollEntryKind) => {
    setFormError('');
    const firstStaff = scopedStaff[0];
    const firstStores = firstStaff
      ? resolveEffectiveUserStoreIds({
          assignedStoreIds: firstStaff.assignedStoreIds,
          storeId: firstStaff.storeId,
        })
      : [];
    setEditingEntryId(null);
    setEntryFormKind(kind);
    setEntryFormUserId(firstStaff?.id || '');
    setEntryFormStoreId(firstStores[0] || scopedStores[0]?.id || '');
    setEntryFormTitle('');
    setEntryFormAmount('');
    setEntryFormRecurrence('monthly_fixed');
    setEntryFormTargetMonth(entryMonthFilter || currentYearMonth());
    setEntryFormIsActive(true);
    setEntryFormNote('');
    setEntryModalOpen(true);
  };

  const openEditEntryModal = (entry: PayrollAdjustmentEntry) => {
    setFormError('');
    setEditingEntryId(entry.id);
    setEntryFormKind(entry.kind);
    setEntryFormUserId(entry.userId);
    setEntryFormStoreId(entry.storeId);
    setEntryFormTitle(entry.title);
    setEntryFormAmount(String(entry.amount));
    setEntryFormRecurrence(entry.recurrence);
    setEntryFormTargetMonth(entry.targetMonth || currentYearMonth());
    setEntryFormIsActive(entry.isActive);
    setEntryFormNote(entry.note || '');
    setEntryModalOpen(true);
  };

  const handleEntryStaffChange = (nextUserId: string) => {
    setEntryFormUserId(nextUserId);
    const staff = scopedStaff.find((u) => u.id === nextUserId);
    if (staff) {
      const sIds = resolveEffectiveUserStoreIds({
        assignedStoreIds: staff.assignedStoreIds,
        storeId: staff.storeId,
      });
      if (sIds[0]) {
        setEntryFormStoreId(sIds[0]);
      }
    }
  };

  const handleSaveEntrySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const parsedAmount = Number(entryFormAmount.replace(/[^\d]/g, ''));
    if (!entryFormUserId) {
      setFormError('Vui lòng chọn nhân sự áp dụng.');
      return;
    }
    if (!entryFormTitle.trim()) {
      setFormError('Vui lòng nhập tên khoản mục.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Vui lòng nhập số tiền hợp lệ lớn hơn 0 đ.');
      return;
    }
    setSavingEntry(true);
    try {
      await onSavePayrollEntry({
        ...(editingEntryId ? { id: editingEntryId } : {}),
        kind: entryFormKind,
        userId: entryFormUserId,
        storeId: entryFormStoreId || undefined,
        title: entryFormTitle.trim(),
        amount: Math.round(parsedAmount),
        recurrence: entryFormRecurrence,
        targetMonth: entryFormTargetMonth,
        isActive: entryFormIsActive,
        note: entryFormNote.trim(),
      });
      setEntryModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu khoản cấu hình.');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleConfirmDeleteEntry = async () => {
    if (!confirmDeleteEntry) return;
    setDeletingEntry(true);
    setFormError('');
    try {
      await onDeletePayrollEntry(confirmDeleteEntry.id);
      setConfirmDeleteEntry(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể xóa khoản cấu hình.');
    } finally {
      setDeletingEntry(false);
    }
  };

  const kindMeta = {
    allowance: {
      label: 'Phụ cấp',
      cta: 'Thêm phụ cấp',
      amountTone: 'text-emerald-700 dark:text-emerald-400',
      prefix: '+',
    },
    bonus: {
      label: 'Thưởng',
      cta: 'Thêm thưởng',
      amountTone: 'text-emerald-700 dark:text-emerald-400',
      prefix: '+',
    },
    deduction: {
      label: 'Khấu trừ',
      cta: 'Thêm khấu trừ',
      amountTone: 'text-rose-700 dark:text-rose-400',
      prefix: '−',
    },
  } as const;

  const subTabs: Array<{
    id: PayrollConfigSubTab;
    label: string;
    icon: typeof CalendarDays;
    count?: number;
  }> = [
    { id: 'standard_days', label: 'Ngày công chuẩn', icon: CalendarDays },
    {
      id: 'shift_rates',
      label: 'Mức lương',
      icon: Wallet,
      count: scopedStaff.length,
    },
    {
      id: 'allowance',
      label: 'Phụ cấp',
      icon: Coins,
      count: visibleEntries.filter((e) => e.kind === 'allowance').length,
    },
    {
      id: 'bonus',
      label: 'Thưởng',
      icon: Sparkles,
      count: visibleEntries.filter((e) => e.kind === 'bonus').length,
    },
    {
      id: 'deduction',
      label: 'Khấu trừ',
      icon: MinusCircle,
      count: visibleEntries.filter((e) => e.kind === 'deduction').length,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Quay lại Tác vụ"
              className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl border border-[#e6dfd3] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-orange-500/70 text-zinc-700 dark:text-zinc-200 inline-flex items-center justify-center cursor-pointer touch-manipulation shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <BadgePercent className="w-4 h-4 text-[#c2410c] dark:text-orange-400 shrink-0" />
                <h2 className="text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
                  Cấu hình lương
                </h2>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Ngày công chuẩn theo tháng, đơn giá theo từng ca làm (tối đa 3 ca/ngày), phụ cấp, thưởng và khấu trừ
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="text-right text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {scopedStaff.length}
              </span>{' '}
              nhân sự thuộc phạm vi
              {' · '}
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {scopedStores.length}
              </span>{' '}
              đơn vị
            </div>
            {onOpenPayrollEstimate && (
              <button
                type="button"
                onClick={onOpenPayrollEstimate}
                className="min-h-[38px] px-3.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>Bảng tính lương dự kiến</span>
              </button>
            )}
          </div>
        </div>

        {/* 5 Sub-Tabs */}
        <div
          role="tablist"
          aria-label="Phân mục cấu hình lương"
          className="flex flex-wrap gap-1.5 pt-1 border-t border-[#efe8dc] dark:border-zinc-800"
        >
          {subTabs.map(({ id, label, icon: Icon, count }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => {
                  setFormError('');
                  setActiveTab(id);
                }}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors touch-manipulation ${
                  active
                    ? 'bg-zinc-950 dark:bg-orange-600 text-white'
                    : 'bg-[#f6f1e8] dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-[#ede4d4] dark:hover:bg-zinc-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
                {count !== undefined && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-orange-200 dark:text-white/90' : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    ({count})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {formError && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/60 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 font-medium flex items-center justify-between gap-2">
          <span>{formError}</span>
          <button
            type="button"
            onClick={() => setFormError('')}
            aria-label="Đóng thông báo lỗi"
            className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/40 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* TAB 1: NGÀY CÔNG CHUẨN */}
      {activeTab === 'standard_days' && (
        <section className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                  Phạm vi áp dụng
                </label>
                <select
                  value={stdScopeKey}
                  onChange={(e) => setStdScopeKey(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-900 dark:text-zinc-100 min-w-[210px]"
                >
                  {isGlobalManager && <option value="global">Toàn chuỗi (Mặc định chung)</option>}
                  {scopedStores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.code ? `(${s.code})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                  Năm cấu hình
                </label>
                <div className="inline-flex items-center h-10 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-900 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setStdYear((y) => Math.max(2020, y - 1))}
                    aria-label="Năm trước"
                    className="w-9 h-full hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm font-bold text-zinc-700 dark:text-zinc-200 cursor-pointer"
                  >
                    −
                  </button>
                  <span className="px-3 text-xs font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {stdYear}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStdYear((y) => Math.min(2099, y + 1))}
                    aria-label="Năm sau"
                    className="w-9 h-full hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm font-bold text-zinc-700 dark:text-zinc-200 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleResetStandardDaysDefault}
                className="min-h-[40px] px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-[#f6f1e8] dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#c2410c] dark:text-orange-400" />
                <span>Tính mặc định (trừ Chủ nhật)</span>
              </button>
              <button
                type="button"
                disabled={savingStdDays || !stdScopeKey || (!isGlobalManager && stdScopeKey === 'global')}
                onClick={() => void handleSaveStandardDays()}
                className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingStdDays ? 'Đang lưu...' : 'Lưu ngày công chuẩn'}</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-[#f6f1e8] dark:bg-zinc-900/80 border border-[#e6dfd3] dark:border-zinc-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-zinc-600 dark:text-zinc-300">
              Mặc định mỗi tháng bằng tổng số ngày trong tháng trừ các ngày Chủ nhật. Bạn có thể chỉnh trực tiếp số ngày công chuẩn từng tháng bên dưới.
            </span>
            <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
              Tổng cả năm {stdYear}: <span className="text-[#c2410c] dark:text-orange-400">{totalAnnualStandardDays}</span> ngày công
              {matchedStdConfig ? ` · Cập nhật bởi ${matchedStdConfig.updatedByName}` : ' · Chưa lưu bản chỉnh sửa'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {MONTH_KEYS.map((mKey, idx) => {
              const monthNum = idx + 1;
              const maxDays = daysInMonthUTC(stdYear, monthNum);
              const defaultNonSunday = computeDefaultStandardWorkDaysForMonth(stdYear, monthNum);
              const currentVal = stdMonthsDraft[mKey] ?? defaultNonSunday;
              const isCustomized = currentVal !== defaultNonSunday;

              return (
                <div
                  key={mKey}
                  className={`rounded-xl border p-3 space-y-2 transition-colors ${
                    isCustomized
                      ? 'border-orange-300 dark:border-orange-500/40 bg-orange-50/40 dark:bg-orange-950/15'
                      : 'border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      Tháng {mKey}/{stdYear}
                    </span>
                    {isCustomized && (
                      <button
                        type="button"
                        onClick={() =>
                          setStdMonthsDraft((prev) => ({ ...prev, [mKey]: defaultNonSunday }))
                        }
                        title={`Khôi phục mặc định (${defaultNonSunday} ngày)`}
                        className="text-[11px] font-medium text-[#c2410c] dark:text-orange-400 hover:underline cursor-pointer"
                      >
                        Mặc định
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={maxDays}
                      inputMode="numeric"
                      aria-label={`Số ngày công chuẩn tháng ${mKey} năm ${stdYear}`}
                      value={currentVal}
                      onChange={(e) => handleChangeMonthDays(mKey, monthNum, e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#dfd5c5] dark:border-zinc-700 bg-[#fdfcfa] dark:bg-zinc-950 text-sm font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100"
                    />
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 shrink-0 tabular-nums">
                      /{maxDays}d
                    </span>
                  </div>

                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                    Trừ CN mặc định: <strong className="text-zinc-700 dark:text-zinc-300">{defaultNonSunday}</strong> ngày
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 2: MỨC LƯƠNG THEO 3 CA LÀM / NGÀY */}
      {activeTab === 'shift_rates' && (
        <section className="space-y-3">
          <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
              <div className="flex-1 min-w-[200px] max-w-sm">
                <ClearableInput
                  type="text"
                  value={rateSearch}
                  onChange={(e) => setRateSearch(e.target.value)}
                  onClear={() => setRateSearch('')}
                  clearButtonLabel="Xóa từ khóa tìm nhân sự"
                  leftIcon={<Search className="w-3.5 h-3.5 text-zinc-400" />}
                  placeholder="Tìm tên, mã NV, tài khoản..."
                  className="w-full h-10 pl-9 pr-3 text-xs bg-white dark:bg-zinc-950 border border-[#dfd5c5] dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100"
                />
              </div>
              <select
                value={rateStoreFilter}
                onChange={(e) => setRateStoreFilter(e.target.value)}
                aria-label="Lọc theo đơn vị"
                className="h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100"
              >
                <option value="all">Tất cả đơn vị</option>
                {scopedStores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {availableRateRoles.length > 1 && (
                <select
                  value={rateRoleFilter}
                  onChange={(e) => setRateRoleFilter(e.target.value as 'all' | UserRole)}
                  aria-label="Lọc theo chức vụ"
                  className="h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100"
                >
                  <option value="all">Tất cả chức vụ</option>
                  {availableRateRoles.map((r) => (
                    <option key={r} value={r}>
                      {roleLabel(r)}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              Chọn ca từ <strong className="text-zinc-900 dark:text-zinc-100">Danh mục Ca làm việc</strong> (tối đa {MAX_PAYROLL_SHIFT_RATE_SLOTS} ca) và thiết lập <strong className="text-zinc-900 dark:text-zinc-100">Lương giờ chuẩn</strong> cho kỳ lương chưa chốt
            </div>
          </div>

          {filteredRateStaff.length === 0 ? (
            <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Không tìm thấy nhân sự phù hợp trong phạm vi đơn vị.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredRateStaff.map((staff) => {
                const rateDoc = staffRateMap.get(staff.id);
                const slots = sanitizePayrollShiftRates(rateDoc?.shiftRates);
                const hourlyRateVnd = sanitizeHourlyRateVnd(rateDoc?.hourlyRateVnd);
                const staffStoreIds = resolveEffectiveUserStoreIds({
                  assignedStoreIds: staff.assignedStoreIds,
                  storeId: staff.storeId,
                });
                const unitLabel =
                  staffStoreIds
                    .map((id) => storeNameMap.get(id))
                    .filter(Boolean)
                    .join(', ') ||
                  staff.department ||
                  'Chưa gán đơn vị';

                return (
                  <div
                    key={staff.id}
                    className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-zinc-900 dark:text-zinc-50 truncate">
                              {staff.internalName}
                            </span>
                            {staff.staffCode && (
                              <span className="text-[11px] font-mono font-semibold text-[#c2410c] dark:text-orange-400">
                                {staff.staffCode}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                            {roleLabel(staff.role)} · {unitLabel}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openEditStaffRate(staff)}
                          className="min-h-[36px] px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-orange-500 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <Pencil className="w-3.5 h-3.5 text-[#c2410c] dark:text-orange-400" />
                          <span>Cấu hình</span>
                        </button>
                      </div>

                      <div className="divide-y divide-[#efe8dc] dark:divide-zinc-800 rounded-xl border border-[#efe8dc] dark:border-zinc-800 bg-white dark:bg-zinc-900/70">
                        {slots.map((slot) => (
                          <div
                            key={slot.slotIndex}
                            className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                                {slot.shiftName || `Ca ${slot.slotIndex}`}
                              </span>
                              <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                                {' · '}
                                {slot.unitType === 'per_hour' ? 'Theo giờ' : 'Theo ca'}
                              </span>
                            </div>
                            <span
                              className={`font-mono font-bold tabular-nums shrink-0 ${
                                slot.amount > 0
                                  ? 'text-zinc-900 dark:text-zinc-100'
                                  : 'text-zinc-400 dark:text-zinc-500'
                              }`}
                            >
                              {slot.amount > 0
                                ? `${formatCurrencyVND(slot.amount)}/${slot.unitType === 'per_hour' ? 'h' : 'ca'}`
                                : 'Chưa đặt'}
                            </span>
                          </div>
                        ))}
                        {hourlyRateVnd > 0 && (
                          <div className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-amber-50/40 dark:bg-amber-950/15">
                            <span className="font-semibold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              Lương giờ chuẩn / OT
                            </span>
                            <span className="font-mono font-bold tabular-nums text-amber-900 dark:text-amber-200 shrink-0">
                              {formatCurrencyVND(hourlyRateVnd)}/h
                            </span>
                          </div>
                        )}
                      </div>

                      {rateDoc?.note && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2">
                          Ghi chú: {rateDoc.note}
                        </p>
                      )}
                    </div>

                    <div className="text-[11px] text-zinc-400 dark:text-zinc-500 flex items-center justify-between">
                      <span>
                        {rateDoc
                          ? `${slots.length} ca · Cập nhật bởi ${rateDoc.updatedByName}`
                          : 'Chưa thiết lập đơn giá ca'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TABS 3, 4, 5: PHỤ CẤP / THƯỞNG / KHẤU TRỪ */}
      {(activeTab === 'allowance' || activeTab === 'bonus' || activeTab === 'deduction') && (
        <section className="space-y-3">
          {/* Metrics + Primary CTA */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4">
              <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                Tổng áp dụng tháng {formatMonthMY(entryMonthFilter)}
              </div>
              <div
                className={`text-xl font-bold font-mono tabular-nums mt-1 ${kindMeta[activeEntryKind].amountTone}`}
              >
                {kindMeta[activeEntryKind].prefix}
                {formatCurrencyVND(entryMetricsForMonth.appliedTotalVnd)}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
                {entryMetricsForMonth.appliedCount} khoản đang hiệu lực trong tháng
              </div>
            </div>

            <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4">
              <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                Phân loại chu kỳ
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-50 mt-1">
                {entryMetricsForMonth.fixedCount} cố định · {entryMetricsForMonth.adhocCount} phát sinh
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                Tổng cộng {entryMetricsForMonth.totalCount} bản ghi đã tạo
              </div>
            </div>

            <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-zinc-900 dark:text-zinc-50">
                  Quản lý {kindMeta[activeEntryKind].label.toLowerCase()}
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Hỗ trợ cả cố định hàng tháng & phát sinh theo tháng
                </div>
              </div>
              <button
                type="button"
                disabled={isSelectedFilterStoreMonthLocked}
                onClick={() => openAddEntryModal(activeEntryKind)}
                className="min-h-[42px] px-3.5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 touch-manipulation"
              >
                <Plus className="w-4 h-4" />
                <span>{kindMeta[activeEntryKind].cta}</span>
              </button>
            </div>
          </div>

          {lockedStoresForEntryMonth.length > 0 && (
            <div className="rounded-xl bg-amber-50/75 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-800/70 px-4 py-2.5 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Kỳ lương tháng <strong>{formatMonthMY(entryMonthFilter)}</strong> đã chốt chính thức tại{' '}
                <strong>{lockedStoresForEntryMonth.join(', ')}</strong>. Không thể thêm, sửa hoặc xóa các khoản {kindMeta[activeEntryKind].label.toLowerCase()} gắn với tháng đã chốt.
              </span>
            </div>
          )}

          {/* Filter Bar */}
          <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <ClearableInput
              type="text"
              value={entrySearch}
              onChange={(e) => setEntrySearch(e.target.value)}
              onClear={() => setEntrySearch('')}
              clearButtonLabel="Xóa từ khóa"
              leftIcon={<Search className="w-3.5 h-3.5 text-zinc-400" />}
              placeholder="Tìm tên khoản, nhân viên..."
              className="w-full h-10 pl-9 pr-3 text-xs bg-white dark:bg-zinc-950 border border-[#dfd5c5] dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100"
            />

            <select
              value={entryStoreFilter}
              onChange={(e) => setEntryStoreFilter(e.target.value)}
              aria-label="Lọc theo đơn vị"
              className="h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100"
            >
              <option value="all">Tất cả đơn vị</option>
              {scopedStores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={entryStaffFilter}
              onChange={(e) => setEntryStaffFilter(e.target.value)}
              aria-label="Lọc theo nhân viên"
              className="h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100"
            >
              <option value="all">Tất cả nhân sự</option>
              {scopedStaff.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.internalName} {u.staffCode ? `(${u.staffCode})` : ''}
                </option>
              ))}
            </select>

            <select
              value={entryRecurrenceFilter}
              onChange={(e) =>
                setEntryRecurrenceFilter(e.target.value as 'all' | PayrollEntryRecurrence)
              }
              aria-label="Lọc theo chu kỳ"
              className="h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100"
            >
              <option value="all">Cả cố định & phát sinh</option>
              <option value="monthly_fixed">Cố định hàng tháng</option>
              <option value="monthly_adhoc">Phát sinh theo tháng</option>
            </select>

            <MonthInputMY
              value={entryMonthFilter}
              onChange={(ym) => setEntryMonthFilter(ym || currentYearMonth())}
              ariaLabel="Chọn tháng xem tổng áp dụng"
              className="w-full h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100"
            />
          </div>

          {/* List / Table */}
          {scopedEntriesForKind.length === 0 ? (
            <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 p-8 text-center space-y-2">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Chưa có khoản {kindMeta[activeEntryKind].label.toLowerCase()} nào phù hợp với bộ lọc.
              </p>
              <button
                type="button"
                onClick={() => openAddEntryModal(activeEntryKind)}
                className="text-xs font-semibold text-[#c2410c] dark:text-orange-400 hover:underline cursor-pointer"
              >
                + {kindMeta[activeEntryKind].cta} ngay
              </button>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 overflow-hidden">
              <div className="divide-y divide-[#efe8dc] dark:divide-zinc-800">
                {scopedEntriesForKind.map((entry) => {
                  const appliesSelectedMonth = doesPayrollEntryApplyToMonth(
                    entry,
                    entryMonthFilter
                  );
                  const entryLocked = isPayrollPeriodLockedForMonthAndStore({
                    periods: payrollPeriods,
                    targetMonth: entry.targetMonth,
                    storeId: entry.storeId,
                  });
                  return (
                    <div
                      key={entry.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#f6f1e8]/60 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                            {entry.title}
                          </span>
                          <span className="text-xs text-zinc-500 dark:text-zinc-400">
                            · {entry.userName}
                            {entry.userCode ? ` (${entry.userCode})` : ''}
                          </span>
                          {entryLocked && (
                            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 inline-flex items-center gap-1">
                              · <Lock className="w-3 h-3" /> Đã chốt kỳ {formatMonthMY(entry.targetMonth)}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                          <span>
                            {entry.storeId
                              ? storeNameMap.get(entry.storeId) || entry.storeId
                              : 'Không gán đơn vị'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-zinc-700 dark:text-zinc-300">
                            {entry.recurrence === 'monthly_fixed'
                              ? `Cố định hàng tháng (từ ${formatMonthMY(entry.targetMonth)})`
                              : `Phát sinh tháng ${formatMonthMY(entry.targetMonth)}`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              entry.isActive
                                ? appliesSelectedMonth
                                  ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                  : 'text-zinc-500 dark:text-zinc-400'
                                : 'text-amber-700 dark:text-amber-400 font-semibold'
                            }
                          >
                            {!entry.isActive
                              ? 'Đang tạm ngưng'
                              : appliesSelectedMonth
                              ? `Áp dụng tháng ${formatMonthMY(entryMonthFilter)}`
                              : `Ngoài kỳ ${formatMonthMY(entryMonthFilter)}`}
                          </span>
                        </div>

                        {entry.note && (
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            Ghi chú: {entry.note}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                        <span
                          className={`text-sm font-mono font-bold tabular-nums ${kindMeta[entry.kind].amountTone}`}
                        >
                          {kindMeta[entry.kind].prefix}
                          {formatCurrencyVND(entry.amount)}
                        </span>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={entryLocked}
                            title={entryLocked ? `Kỳ lương ${entry.targetMonth} đã chốt chính thức` : undefined}
                            onClick={() => openEditEntryModal(entry)}
                            aria-label={`Sửa ${entry.title}`}
                            className="min-w-[36px] min-h-[36px] px-2.5 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-orange-500 disabled:opacity-45 disabled:cursor-not-allowed text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 text-xs font-semibold cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Sửa</span>
                          </button>
                          <button
                            type="button"
                            disabled={entryLocked}
                            title={entryLocked ? `Kỳ lương ${entry.targetMonth} đã chốt chính thức` : undefined}
                            onClick={() => setConfirmDeleteEntry(entry)}
                            aria-label={`Xóa ${entry.title}`}
                            className="min-w-[36px] min-h-[36px] px-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/25 hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-45 disabled:cursor-not-allowed text-rose-700 dark:text-rose-300 inline-flex items-center gap-1 text-xs font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Xóa</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* MODAL: EDIT STAFF DYNAMIC SHIFT & HOURLY PAYROLL RATES */}
      {editingRateStaff && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={handleSaveStaffRate}
            className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#fdfcfa] dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-800 shadow-2xl p-4 sm:p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-500/15 text-[#c2410c] dark:text-orange-400 flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50 truncate">
                    Mức lương ca &amp; giờ · {editingRateStaff.internalName}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Cấu hình lương theo từng ca chính thức từ Danh mục Ca (tối đa {MAX_PAYROLL_SHIFT_RATE_SLOTS} ca) và mức lương giờ chuẩn
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingRateStaff(null)}
                aria-label="Đóng"
                className="min-w-[36px] min-h-[36px] rounded-xl border border-[#e6dfd3] dark:border-zinc-700 flex items-center justify-center text-zinc-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <datalist id="hcn-shift-name-suggestions">
              {shiftTemplateSuggestions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>

            {/* Standalone Hourly Rate (used for hourly staff & OT multiplier base) */}
            <div className="rounded-xl border border-amber-200/80 dark:border-amber-800/50 bg-amber-50/45 dark:bg-amber-950/20 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Lương giờ chuẩn (VNĐ / giờ)
                </label>
                {hourlyRateVndDraft > 0 && (
                  <span className="text-xs font-mono font-bold tabular-nums text-amber-800 dark:text-amber-300">
                    {formatCurrencyVND(hourlyRateVndDraft)}/giờ
                  </span>
                )}
              </div>
              <input
                type="number"
                min={0}
                max={500000000}
                step={1000}
                inputMode="numeric"
                value={hourlyRateVndDraft}
                onChange={(e) =>
                  setHourlyRateVndDraft(Math.max(0, Math.round(Number(e.target.value || 0))))
                }
                placeholder="VD: 30000"
                className="w-full h-10 px-3 rounded-xl border border-amber-300/80 dark:border-amber-800 bg-white dark:bg-zinc-950 text-xs font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100"
              />
              <p className="text-[11px] text-amber-800/90 dark:text-amber-300/80">
                Áp dụng cho nhân viên Cửa hàng/Quầy tính lương theo giờ, đồng thời dùng làm đơn giá giờ gốc khi nhân hệ số tăng ca (1.5x / 2x / 3x). Để 0 nếu tính tăng ca theo tỷ lệ đơn giá từng ca.
              </p>
            </div>

            {/* Add / Sync Official Shifts toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-zinc-800 dark:text-zinc-100">
                Danh sách ca cấu hình ({rateSlotsDraft.length}/{MAX_PAYROLL_SHIFT_RATE_SLOTS})
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSyncUnitShiftsIntoDraft}
                  className="min-h-[34px] px-2.5 rounded-lg border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:border-orange-500 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
                >
                  Lấy ca từ Quán / Cửa hàng
                </button>
                {activeShiftCatalogs.length > 0 && rateSlotsDraft.length < MAX_PAYROLL_SHIFT_RATE_SLOTS && (
                  <select
                    value={addCatalogShiftId}
                    onChange={(e) => {
                      const id = e.target.value;
                      if (id) handleAddShiftSlot(id);
                    }}
                    aria-label="Thêm ca từ Danh mục Ca"
                    className="h-[34px] px-2.5 rounded-lg border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-[11px] font-semibold text-zinc-800 dark:text-zinc-100 cursor-pointer"
                  >
                    <option value="">+ Chọn từ Danh mục Ca...</option>
                    {activeShiftCatalogs.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} ({cat.startTime}–{cat.endTime})
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  disabled={rateSlotsDraft.length >= MAX_PAYROLL_SHIFT_RATE_SLOTS}
                  onClick={() => handleAddShiftSlot()}
                  className="min-h-[34px] px-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm ca</span>
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {rateSlotsDraft.map((slot) => (
                <div
                  key={slot.slotIndex}
                  className="rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3.5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#c2410c] dark:text-orange-400">
                        Ca #{slot.slotIndex}
                      </span>
                      {activeShiftCatalogs.length > 0 && (
                        <select
                          value={slot.shiftCatalogId || ''}
                          onChange={(e) => {
                            const catId = e.target.value;
                            const cat = activeShiftCatalogs.find((c) => c.id === catId);
                            handleUpdateSlotDraft(slot.slotIndex, {
                              shiftCatalogId: catId || undefined,
                              ...(cat ? { shiftName: cat.name } : {}),
                            });
                          }}
                          aria-label={`Liên kết Danh mục Ca cho Ca ${slot.slotIndex}`}
                          className="h-7 px-2 rounded-lg border border-[#dfd5c5] dark:border-zinc-700 bg-[#fdfcfa] dark:bg-zinc-900 text-[11px] font-medium text-zinc-700 dark:text-zinc-200"
                        >
                          <option value="">Tùy chỉnh</option>
                          {activeShiftCatalogs.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name} ({cat.startTime}–{cat.endTime})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <div
                        role="group"
                        aria-label={`Kiểu tính lương Ca ${slot.slotIndex}`}
                        className="inline-flex rounded-lg border border-[#dfd5c5] dark:border-zinc-700 p-0.5 bg-[#f6f1e8] dark:bg-zinc-900"
                      >
                        {(
                          [
                            { id: 'per_shift', label: 'Theo ca (VNĐ/ca)' },
                            { id: 'per_hour', label: 'Theo giờ (VNĐ/giờ)' },
                          ] as Array<{ id: PayrollSalaryUnitType; label: string }>
                        ).map((opt) => {
                          const active = slot.unitType === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                handleUpdateSlotDraft(slot.slotIndex, { unitType: opt.id })
                              }
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                                active
                                  ? 'bg-orange-600 text-white'
                                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      {rateSlotsDraft.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveShiftSlot(slot.slotIndex)}
                          aria-label={`Xóa Ca ${slot.slotIndex}`}
                          className="min-w-[30px] min-h-[30px] rounded-lg border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                        Tên ca hiển thị
                      </label>
                      <input
                        type="text"
                        list="hcn-shift-name-suggestions"
                        maxLength={60}
                        value={slot.shiftName}
                        onChange={(e) =>
                          handleUpdateSlotDraft(slot.slotIndex, { shiftName: e.target.value })
                        }
                        placeholder={`Ca ${slot.slotIndex}`}
                        className="w-full h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-[#fdfcfa] dark:bg-zinc-900 text-xs font-medium text-zinc-900 dark:text-zinc-100"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                        Đơn giá ({slot.unitType === 'per_hour' ? 'VNĐ / giờ' : 'VNĐ / ca'})
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={500000000}
                        step={1000}
                        inputMode="numeric"
                        value={slot.amount}
                        onChange={(e) =>
                          handleUpdateSlotDraft(slot.slotIndex, {
                            amount: Math.max(0, Math.round(Number(e.target.value || 0))),
                          })
                        }
                        className="w-full h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-[#fdfcfa] dark:bg-zinc-900 text-xs font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100"
                      />
                      <div className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5 tabular-nums">
                        {formatCurrencyVND(slot.amount)}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                Ghi chú mức lương (không bắt buộc)
              </label>
              <input
                type="text"
                maxLength={300}
                value={rateNoteDraft}
                onChange={(e) => setRateNoteDraft(e.target.value)}
                placeholder="VD: Áp dụng từ tháng 12, tăng ca cuối tuần..."
                className="w-full h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#efe8dc] dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setEditingRateStaff(null)}
                className="min-h-[42px] px-4 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingRate}
                className="min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{savingRate ? 'Đang lưu...' : 'Lưu mức lương'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ADD / EDIT ALLOWANCE, BONUS, DEDUCTION */}
      {entryModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={handleSaveEntrySubmit}
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#fdfcfa] dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-800 shadow-2xl p-4 sm:p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                  {editingEntryId
                    ? `Sửa ${kindMeta[entryFormKind].label.toLowerCase()}`
                    : kindMeta[entryFormKind].cta}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Chọn cấu hình cố định hàng tháng hoặc phát sinh riêng theo tháng
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEntryModalOpen(false)}
                aria-label="Đóng"
                className="min-w-[36px] min-h-[36px] rounded-xl border border-[#e6dfd3] dark:border-zinc-700 flex items-center justify-center text-zinc-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                  Nhân sự áp dụng
                </label>
                <select
                  value={entryFormUserId}
                  onChange={(e) => handleEntryStaffChange(e.target.value)}
                  disabled={Boolean(editingEntryId)}
                  className="w-full h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100 disabled:opacity-70"
                >
                  <option value="">-- Chọn nhân sự --</option>
                  {scopedStaff.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.internalName} {u.staffCode ? `(${u.staffCode})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                  Đơn vị / Cửa hàng
                </label>
                <select
                  value={entryFormStoreId}
                  onChange={(e) => setEntryFormStoreId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100"
                >
                  {scopedStores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                Tên khoản {kindMeta[entryFormKind].label.toLowerCase()}
              </label>
              <input
                type="text"
                maxLength={120}
                required
                value={entryFormTitle}
                onChange={(e) => setEntryFormTitle(e.target.value)}
                placeholder="VD: Phụ cấp xăng xe / Thưởng KPI / Đi muộn..."
                className="w-full h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100"
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {ENTRY_PRESETS[entryFormKind].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setEntryFormTitle(preset)}
                    className="px-2.5 py-1 rounded-lg bg-[#f6f1e8] dark:bg-zinc-800 hover:bg-[#ede4d4] dark:hover:bg-zinc-700 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                  Số tiền (VNĐ)
                </label>
                <input
                  type="number"
                  min={1000}
                  max={500000000}
                  step={1000}
                  required
                  inputMode="numeric"
                  value={entryFormAmount}
                  onChange={(e) => setEntryFormAmount(e.target.value)}
                  placeholder="300000"
                  className="w-full h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100"
                />
                {Number(entryFormAmount) > 0 && (
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                    {formatCurrencyVND(Number(entryFormAmount))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                  {entryFormRecurrence === 'monthly_fixed'
                    ? 'Tháng bắt đầu áp dụng'
                    : 'Tháng phát sinh'}
                </label>
                <MonthInputMY
                  required
                  value={entryFormTargetMonth}
                  onChange={(ym) => setEntryFormTargetMonth(ym)}
                  ariaLabel="Chọn tháng áp dụng"
                  className="w-full h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
                Chu kỳ áp dụng
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      id: 'monthly_fixed',
                      title: 'Cố định hàng tháng',
                      desc: 'Tự động áp dụng từ tháng chọn trở đi',
                    },
                    {
                      id: 'monthly_adhoc',
                      title: 'Phát sinh theo tháng',
                      desc: 'Chỉ tính riêng trong tháng đã chọn',
                    },
                  ] as Array<{ id: PayrollEntryRecurrence; title: string; desc: string }>
                ).map((opt) => {
                  const active = entryFormRecurrence === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEntryFormRecurrence(opt.id)}
                      className={`p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                        active
                          ? 'border-orange-500 bg-orange-50/70 dark:bg-orange-950/30'
                          : 'border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950'
                      }`}
                    >
                      <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        {opt.title}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={entryFormIsActive}
                onChange={(e) => setEntryFormIsActive(e.target.checked)}
                className="w-4 h-4 accent-orange-600 rounded"
              />
              <span>Đang kích hoạt (tính vào kỳ lương)</span>
            </label>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                Ghi chú (không bắt buộc)
              </label>
              <input
                type="text"
                maxLength={300}
                value={entryFormNote}
                onChange={(e) => setEntryFormNote(e.target.value)}
                placeholder="Lý do thưởng / khấu trừ hoặc định mức..."
                className="w-full h-10 px-3 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100"
              />
            </div>

            {isEntryFormTargetLocked && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/70 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Kỳ lương tháng <strong>{formatMonthMY(entryFormTargetMonth)}</strong> của đơn vị này đã chốt chính thức. Vui lòng chọn tháng khác hoặc mở khóa kỳ lương trước khi lưu.
                </span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#efe8dc] dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setEntryModalOpen(false)}
                className="min-h-[42px] px-4 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingEntry || isEntryFormTargetLocked}
                className="min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{savingEntry ? 'Đang lưu...' : 'Lưu cấu hình'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CONFIRM DELETE ENTRY MODAL */}
      {confirmDeleteEntry && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#fdfcfa] dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-800 shadow-2xl p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                Xóa khoản {kindMeta[confirmDeleteEntry.kind].label.toLowerCase()}?
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Bạn chắc chắn muốn xóa <strong>{confirmDeleteEntry.title}</strong> (
                {formatCurrencyVND(confirmDeleteEntry.amount)}) của nhân sự{' '}
                <strong>{confirmDeleteEntry.userName}</strong>?
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteEntry(null)}
                className="min-h-[40px] px-3.5 rounded-xl border border-[#dfd5c5] dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Giữ lại
              </button>
              <button
                type="button"
                disabled={deletingEntry}
                onClick={() => void handleConfirmDeleteEntry()}
                className="min-h-[40px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 text-white text-xs font-semibold cursor-pointer"
              >
                {deletingEntry ? 'Đang xóa...' : 'Xóa khoản này'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
