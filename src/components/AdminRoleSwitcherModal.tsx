import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarRange,
  Check,
  RotateCcw,
  ShieldCheck,
  Store,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  AdminRoleSimulationConfig,
  AppModuleId,
  SessionCapabilities,
  TakeawayKiosk,
  TakeawayStore,
  UserRole,
} from '../shared/types';
import {
  buildDefaultRoleSimulationConfig,
  resolveAllowedWorkspaces,
  unitTypeLabel,
} from '../lib/firestoreValidation';
import { roleLabel } from '../utils/scheduleUtils';

interface AdminRoleSwitcherModalProps {
  isOpen: boolean;
  isSimulationActive: boolean;
  currentSimulation: AdminRoleSimulationConfig | null;
  realCapabilities: SessionCapabilities;
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  onApply: (config: AdminRoleSimulationConfig | null) => void;
  onResetToAdmin: () => void;
  onClose: () => void;
}

const ROLE_CARDS: Array<{
  role: UserRole;
  scopeTag: string;
  description: string;
}> = [
  {
    role: 'admin',
    scopeTag: 'Toàn hệ thống',
    description:
      'Toàn quyền quản trị: cấu hình hệ thống, duyệt Google, phân quyền nhân sự & bảng lương.',
  },
  {
    role: 'owner',
    scopeTag: 'Toàn chuỗi',
    description:
      'Xem & tính lương mọi cửa hàng, duyệt ứng lương bước cuối, xem toàn bộ lịch khai trương.',
  },
  {
    role: 'chain_manager',
    scopeTag: 'Theo chuỗi gán',
    description:
      'Quản lý các cửa hàng thuộc chuỗi, tính lương Quản lý cửa hàng/Quản lý quán & nhân viên.',
  },
  {
    role: 'store_manager',
    scopeTag: 'Theo cửa hàng',
    description:
      'Quản lý cửa hàng/quầy được gán, phân ca chấm công, duyệt bước 1 & tính lương nhân viên.',
  },
  {
    role: 'shop_manager',
    scopeTag: 'Theo quán',
    description:
      'Quản lý quán phụ trách, tạo nhân viên & cấu hình bảng lương cho nhân viên tại quán.',
  },
  {
    role: 'staff',
    scopeTag: 'Cá nhân NV',
    description:
      'Nhận lịch khai trương, chấm công GPS tại quầy, báo lịch off, đề xuất ứng lương & Lương của tôi.',
  },
];

export const AdminRoleSwitcherModal: React.FC<AdminRoleSwitcherModalProps> = ({
  isOpen,
  isSimulationActive,
  currentSimulation,
  realCapabilities,
  stores,
  kiosks,
  onApply,
  onResetToAdmin,
  onClose,
}) => {
  const [draft, setDraft] = useState<AdminRoleSimulationConfig>(() =>
    currentSimulation
      ? { ...currentSimulation }
      : buildDefaultRoleSimulationConfig('staff', stores)
  );

  useEffect(() => {
    if (!isOpen) return;
    if (currentSimulation) {
      setDraft({ ...currentSimulation });
    } else {
      setDraft(buildDefaultRoleSimulationConfig('staff', stores));
    }
  }, [isOpen, currentSimulation, stores]);

  const sortedStores = useMemo(
    () =>
      [...stores].sort(
        (a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name, 'vi')
      ),
    [stores]
  );

  const visibleKiosks = useMemo(() => {
    const base =
      draft.assignedStoreIds.length > 0
        ? kiosks.filter((k) => k.storeId && draft.assignedStoreIds.includes(k.storeId))
        : kiosks;
    return [...base].sort(
      (a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name, 'vi')
    );
  }, [kiosks, draft.assignedStoreIds]);

  const storeNameLookup = useMemo(
    () => new Map(stores.map((s) => [s.id, s.code ? `${s.code} · ${s.name}` : s.name])),
    [stores]
  );

  if (!isOpen) return null;

  const isUnitScopedRole =
    draft.role === 'chain_manager' ||
    draft.role === 'store_manager' ||
    draft.role === 'shop_manager' ||
    draft.role === 'staff';
  const supportsKioskScope = draft.role === 'chain_manager' || draft.role === 'store_manager';

  const realAllowedSig = resolveAllowedWorkspaces(realCapabilities.allowedWorkspaces)
    .slice()
    .sort()
    .join(',');
  const draftAllowedSig = draft.allowedWorkspaces.slice().sort().join(',');
  const matchesRealAdmin =
    draft.role === 'admin' &&
    draft.canScheduleOpenings === true &&
    draftAllowedSig === realAllowedSig;

  const handleSelectRole = (nextRole: UserRole) => {
    const preset = buildDefaultRoleSimulationConfig(nextRole, stores);
    setDraft((prev) => ({
      ...preset,
      allowedWorkspaces:
        prev.allowedWorkspaces.length > 0 ? prev.allowedWorkspaces : preset.allowedWorkspaces,
      defaultWorkspace:
        prev.defaultWorkspace && prev.allowedWorkspaces.includes(prev.defaultWorkspace)
          ? prev.defaultWorkspace
          : preset.defaultWorkspace,
    }));
  };

  const handleToggleStore = (storeId: string) => {
    setDraft((prev) => {
      const exists = prev.assignedStoreIds.includes(storeId);
      const nextStores = exists
        ? prev.assignedStoreIds.filter((id) => id !== storeId)
        : prev.role === 'shop_manager'
        ? [storeId]
        : [...prev.assignedStoreIds, storeId];
      const nextKiosks = prev.assignedKioskIds.filter((kid) => {
        const k = kiosks.find((item) => item.id === kid);
        return nextStores.length === 0 || (k?.storeId && nextStores.includes(k.storeId));
      });
      return {
        ...prev,
        assignedStoreIds: nextStores,
        assignedKioskIds: nextKiosks,
      };
    });
  };

  const handleToggleKiosk = (kioskId: string) => {
    setDraft((prev) => {
      const exists = prev.assignedKioskIds.includes(kioskId);
      return {
        ...prev,
        assignedKioskIds: exists
          ? prev.assignedKioskIds.filter((id) => id !== kioskId)
          : [...prev.assignedKioskIds, kioskId],
      };
    });
  };

  const handleToggleWorkspace = (mod: AppModuleId) => {
    setDraft((prev) => {
      const exists = prev.allowedWorkspaces.includes(mod);
      if (exists && prev.allowedWorkspaces.length <= 1) {
        return prev;
      }
      const nextAllowed = exists
        ? prev.allowedWorkspaces.filter((m) => m !== mod)
        : (['opening', 'takeaway'] as AppModuleId[]).filter(
            (m) => m === mod || prev.allowedWorkspaces.includes(m)
          );
      const nextDefault =
        prev.defaultWorkspace && nextAllowed.includes(prev.defaultWorkspace)
          ? prev.defaultWorkspace
          : nextAllowed[0];
      return {
        ...prev,
        allowedWorkspaces: nextAllowed,
        defaultWorkspace: nextDefault,
      };
    });
  };

  const handleSubmit = () => {
    if (matchesRealAdmin) {
      onResetToAdmin();
    } else {
      onApply(draft);
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chuyển đổi vai trò kiểm thử cho Admin"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[92dvh] bg-[#fdfcfa] dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-800 rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#eee6d9] dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0 bg-zinc-950 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-orange-600/20 border border-orange-500/40 text-orange-400 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                Kiểm thử vai trò người dùng
              </h2>
              <p className="text-[11px] text-zinc-400 truncate">
                Chọn 1 trong 6 vai trò &amp; đơn vị thử nghiệm để kiểm tra toàn bộ tác vụ thực tế
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng chuyển vai trò"
            className="w-9 h-9 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* 1. 6 Role Grid */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                1. Chọn vai trò mô phỏng
              </h3>
              {isSimulationActive && currentSimulation && (
                <span className="text-[11px] font-semibold text-[#c2410c] dark:text-orange-300">
                  Đang đóng vai: {roleLabel(currentSimulation.role)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ROLE_CARDS.map((card) => {
                const active = draft.role === card.role;
                return (
                  <button
                    key={card.role}
                    type="button"
                    onClick={() => handleSelectRole(card.role)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                      active
                        ? 'bg-orange-50 dark:bg-orange-500/15 border-orange-500 ring-1 ring-orange-500/40'
                        : 'bg-white dark:bg-zinc-950/60 border-[#e6dfd3] dark:border-zinc-800 hover:border-orange-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold ${
                          active
                            ? 'text-[#c2410c] dark:text-orange-300'
                            : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {roleLabel(card.role)}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#f6f4ef] dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 shrink-0">
                        {card.scopeTag}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {card.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Unit / Store & Kiosk Scope */}
          {isUnitScopedRole && (
            <section className="space-y-3 pt-1 border-t border-[#eee6d9] dark:border-zinc-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-orange-600" />
                    <span>
                      2. Đơn vị thử nghiệm{' '}
                      {draft.role === 'shop_manager' ? '(Chọn 1 quán)' : '(Chọn 1 hoặc nhiều)'}
                    </span>
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {draft.role === 'chain_manager'
                      ? 'Để trống để mô phỏng Quản lý chuỗi phụ trách toàn bộ hoặc chọn các cửa hàng cụ thể.'
                      : 'Chọn cửa hàng/quán áp dụng cho tài khoản kiểm thử để giới hạn nhân sự, ca & bảng lương.'}
                  </p>
                </div>
                {draft.role !== 'shop_manager' && sortedStores.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          assignedStoreIds: sortedStores.map((s) => s.id),
                        }))
                      }
                      className="px-2.5 py-1 rounded-lg border border-[#e6dfd3] dark:border-zinc-700 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-[#f6f4ef] dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      Chọn tất cả
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          assignedStoreIds: [],
                          assignedKioskIds: [],
                        }))
                      }
                      className="px-2.5 py-1 rounded-lg border border-[#e6dfd3] dark:border-zinc-700 text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-[#f6f4ef] dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      Bỏ chọn
                    </button>
                  </div>
                )}
              </div>

              {sortedStores.length === 0 ? (
                <div className="p-3 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-xs text-zinc-500 dark:text-zinc-400">
                  Hệ thống chưa có Cửa hàng/Đơn vị nào. Hãy tạo Đơn vị trong Cấu hình để kiểm thử theo đơn vị.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-0.5">
                  {sortedStores.map((store) => {
                    const selected = draft.assignedStoreIds.includes(store.id);
                    return (
                      <button
                        key={store.id}
                        type="button"
                        onClick={() => handleToggleStore(store.id)}
                        className={`px-3 py-2 rounded-xl border text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          selected
                            ? 'bg-orange-50 dark:bg-orange-500/15 border-orange-500 text-[#c2410c] dark:text-orange-300 font-semibold'
                            : 'bg-white dark:bg-zinc-950/60 border-[#e6dfd3] dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-orange-300'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate">
                            {store.code ? `${store.code} · ` : ''}
                            {store.name}
                          </div>
                          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 font-normal">
                            {unitTypeLabel(store.unitType)}
                            {!store.isActive ? ' · Tạm ngưng' : ''}
                          </div>
                        </div>
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                            selected
                              ? 'bg-orange-600 border-orange-600 text-white'
                              : 'border-zinc-300 dark:border-zinc-700'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {supportsKioskScope && visibleKiosks.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5">
                    <Store className="w-3.5 h-3.5 text-orange-600" />
                    <span>Quầy Takeaway gán riêng (tùy chọn — mặc định theo Cửa hàng đã chọn)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-32 overflow-y-auto pr-0.5">
                    {visibleKiosks.map((kiosk) => {
                      const selected = draft.assignedKioskIds.includes(kiosk.id);
                      const parentStoreLabel = kiosk.storeId
                        ? storeNameLookup.get(kiosk.storeId) || ''
                        : '';
                      return (
                        <button
                          key={kiosk.id}
                          type="button"
                          onClick={() => handleToggleKiosk(kiosk.id)}
                          className={`px-2.5 py-1.5 rounded-lg border text-left text-[11px] flex items-center justify-between gap-2 cursor-pointer ${
                            selected
                              ? 'bg-orange-50 dark:bg-orange-500/15 border-orange-500 text-[#c2410c] dark:text-orange-300 font-semibold'
                              : 'bg-white dark:bg-zinc-950/60 border-[#e6dfd3] dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-orange-300'
                          }`}
                        >
                          <span className="truncate">
                            {kiosk.code ? `${kiosk.code} · ` : ''}
                            {kiosk.name}
                            {parentStoreLabel ? ` (${parentStoreLabel})` : ''}
                          </span>
                          <span
                            className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 border ${
                              selected
                                ? 'bg-orange-600 border-orange-600 text-white'
                                : 'border-zinc-300 dark:border-zinc-700'
                            }`}
                          >
                            {selected && <Check className="w-2.5 h-2.5" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 3. Modules & Schedule Permission */}
          <section className="space-y-3 pt-1 border-t border-[#eee6d9] dark:border-zinc-800">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              {isUnitScopedRole ? '3.' : '2.'} Phân hệ &amp; Quyền Khai Trương
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleToggleWorkspace('opening')}
                className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer ${
                  draft.allowedWorkspaces.includes('opening')
                    ? 'bg-orange-50 dark:bg-orange-500/15 border-orange-500 text-[#c2410c] dark:text-orange-300'
                    : 'bg-white dark:bg-zinc-950/60 border-[#e6dfd3] dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CalendarRange className="w-4 h-4 shrink-0" />
                  <div>
                    <div className="text-xs font-bold">Phân hệ Khai Trương</div>
                    <div className="text-[10px] opacity-80">Lịch trình, Bản đồ, Báo off</div>
                  </div>
                </div>
                <span
                  className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                    draft.allowedWorkspaces.includes('opening')
                      ? 'bg-orange-600 border-orange-600 text-white'
                      : 'border-zinc-300 dark:border-zinc-700'
                  }`}
                >
                  {draft.allowedWorkspaces.includes('opening') && <Check className="w-3 h-3" />}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleWorkspace('takeaway')}
                className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer ${
                  draft.allowedWorkspaces.includes('takeaway')
                    ? 'bg-orange-50 dark:bg-orange-500/15 border-orange-500 text-[#c2410c] dark:text-orange-300'
                    : 'bg-white dark:bg-zinc-950/60 border-[#e6dfd3] dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Store className="w-4 h-4 shrink-0" />
                  <div>
                    <div className="text-xs font-bold">Phân hệ Quầy Takeaway</div>
                    <div className="text-[10px] opacity-80">Chấm công GPS, Phân ca, Lương</div>
                  </div>
                </div>
                <span
                  className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                    draft.allowedWorkspaces.includes('takeaway')
                      ? 'bg-orange-600 border-orange-600 text-white'
                      : 'border-zinc-300 dark:border-zinc-700'
                  }`}
                >
                  {draft.allowedWorkspaces.includes('takeaway') && <Check className="w-3 h-3" />}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  canScheduleOpenings: !prev.canScheduleOpenings,
                }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#e6dfd3] dark:border-zinc-800 bg-white dark:bg-zinc-950/60 flex items-center justify-between gap-3 text-left cursor-pointer hover:border-orange-300"
            >
              <div>
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Cho phép tạo &amp; xếp lịch Khai Trương
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Áp dụng nút Tạo lịch khai trương và Nhắc xác nhận 24h cho vai trò đang kiểm thử
                </div>
              </div>
              <span
                className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                  draft.canScheduleOpenings
                    ? 'bg-orange-600 justify-end'
                    : 'bg-zinc-300 dark:bg-zinc-700 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
              </span>
            </button>
          </section>

          {/* Real CRUD Notice */}
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong>Chế độ thao tác thật:</strong> Khi đóng vai kiểm thử, mọi thao tác thêm, sửa,
              xóa dữ liệu, chấm công hoặc duyệt đề xuất đều áp dụng trực tiếp vào dữ liệu hệ thống
              và nhật ký tự động gắn nhãn <strong>[Kiểm thử: {roleLabel(draft.role)}]</strong>.
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-[#eee6d9] dark:border-zinc-800 bg-white dark:bg-zinc-950/60 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div>
            {isSimulationActive && (
              <button
                type="button"
                onClick={() => {
                  onResetToAdmin();
                  onClose();
                }}
                className="min-h-[40px] px-3.5 rounded-xl border border-orange-300 dark:border-orange-700 bg-orange-50 dark:bg-orange-950/40 hover:bg-orange-100 dark:hover:bg-orange-900/50 text-[#c2410c] dark:text-orange-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Khôi phục quyền Admin</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 rounded-xl border border-[#e6dfd3] dark:border-zinc-700 hover:bg-[#f6f4ef] dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-semibold cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{matchesRealAdmin ? 'Quay về Admin gốc' : 'Áp dụng vai trò kiểm thử'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
