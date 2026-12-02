import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Edit3,
  Loader2,
  Plus,
  Power,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  TakeawayKiosk,
  TakeawayStore,
  TakeawayStorePayloadInput,
  UnitType,
  UserProfile,
} from '../shared/types';
import {
  normalizeUnitType,
  resolveEffectiveUserStoreIds,
  unitTypeLabel,
} from '../lib/firestoreValidation';
import { ClearableInput, ClearableTextarea } from './ClearableFields';

interface UnitsManagerPanelProps {
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  users: UserProfile[];
  canCreateUnit?: boolean;
  canDeleteUnit?: boolean;
  onCreateStore: (payload: TakeawayStorePayloadInput) => Promise<void>;
  onUpdateStore: (id: string, payload: TakeawayStorePayloadInput) => Promise<void>;
  onToggleStoreActive: (id: string, isActive: boolean) => Promise<void>;
  onDeleteStore: (id: string) => Promise<void>;
}

type UnitFilter = 'all' | UnitType;

export const UnitsManagerPanel: React.FC<UnitsManagerPanelProps> = ({
  stores,
  kiosks,
  users,
  canCreateUnit = true,
  canDeleteUnit = true,
  onCreateStore,
  onUpdateStore,
  onToggleStoreActive,
  onDeleteStore,
}) => {
  const [unitFilter, setUnitFilter] = useState<UnitFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [unitType, setUnitType] = useState<UnitType>('store');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const kioskCountByStore = useMemo(() => {
    const map = new Map<string, number>();
    for (const k of kiosks) {
      if (k.storeId) {
        map.set(k.storeId, (map.get(k.storeId) || 0) + 1);
      }
    }
    return map;
  }, [kiosks]);

  const staffCountByStore = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of users) {
      for (const sid of resolveEffectiveUserStoreIds(u)) {
        map.set(sid, (map.get(sid) || 0) + 1);
      }
    }
    return map;
  }, [users]);

  const countsByType = useMemo(() => {
    let storeCount = 0;
    let shopCount = 0;
    let deptCount = 0;
    for (const s of stores) {
      const t = normalizeUnitType(s.unitType);
      if (t === 'shop') shopCount += 1;
      else if (t === 'department') deptCount += 1;
      else storeCount += 1;
    }
    return {
      all: stores.length,
      store: storeCount,
      shop: shopCount,
      department: deptCount,
    };
  }, [stores]);

  const filteredUnits = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return stores.filter((st) => {
      const normalized = normalizeUnitType(st.unitType);
      if (unitFilter !== 'all' && normalized !== unitFilter) return false;
      if (!q) return true;
      return (
        st.name.toLowerCase().includes(q) ||
        st.code.toLowerCase().includes(q) ||
        st.address.toLowerCase().includes(q) ||
        unitTypeLabel(normalized).toLowerCase().includes(q)
      );
    });
  }, [stores, unitFilter, searchTerm]);

  function openCreateForm() {
    setEditingUnitId(null);
    setUnitType(unitFilter !== 'all' ? unitFilter : 'store');
    setCode('');
    setName('');
    setAddress('');
    setNotes('');
    setIsActive(true);
    setErrorMsg(null);
    setConfirmDeleteId(null);
    setShowForm(true);
  }

  function openEditForm(unit: TakeawayStore) {
    setEditingUnitId(unit.id);
    setUnitType(normalizeUnitType(unit.unitType));
    setCode(unit.code);
    setName(unit.name);
    setAddress(unit.address);
    setNotes(unit.notes);
    setIsActive(unit.isActive);
    setErrorMsg(null);
    setConfirmDeleteId(null);
    setShowForm(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      const payload: TakeawayStorePayloadInput = {
        unitType,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        address: address.trim(),
        notes: notes.trim(),
        isActive,
      };
      if (editingUnitId) {
        await onUpdateStore(editingUnitId, payload);
      } else {
        await onCreateStore(payload);
      }
      setShowForm(false);
      setEditingUnitId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu thông tin Đơn vị.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(unit: TakeawayStore) {
    setErrorMsg(null);
    setBusyId(unit.id);
    try {
      await onToggleStoreActive(unit.id, !unit.isActive);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đổi trạng thái Đơn vị.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(unitId: string) {
    setErrorMsg(null);
    setBusyId(unitId);
    try {
      await onDeleteStore(unitId);
      setConfirmDeleteId(null);
      if (editingUnitId === unitId) {
        setShowForm(false);
        setEditingUnitId(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xóa Đơn vị.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900/60 flex items-center justify-center text-orange-700 dark:text-orange-400 shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Danh mục Đơn vị (Quán / Cửa hàng / Bộ phận)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
              {countsByType.all} Đơn vị · {countsByType.store} Cửa hàng · {countsByType.shop} Quán ·{' '}
              {countsByType.department} Bộ phận
            </p>
          </div>
        </div>

        {canCreateUnit && (
          <button
            type="button"
            onClick={() => (showForm && !editingUnitId ? setShowForm(false) : openCreateForm())}
            className="min-h-[44px] sm:min-h-0 sm:h-10 px-4 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm Đơn vị</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Inline Create / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-zinc-900 border border-orange-300 dark:border-orange-500/50 rounded-2xl p-4 sm:p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              {editingUnitId ? 'Chỉnh sửa thông tin Đơn vị' : 'Tạo Đơn vị mới'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingUnitId(null);
                setErrorMsg(null);
              }}
              aria-label="Đóng biểu mẫu Đơn vị"
              className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Phân loại Đơn vị <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <select
                value={unitType}
                onChange={(e) => setUnitType(e.target.value as UnitType)}
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              >
                <option value="store">Cửa hàng</option>
                <option value="shop">Quán</option>
                <option value="department">Bộ phận</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Mã đơn vị
              </label>
              <ClearableInput
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onClear={() => setCode('')}
                clearButtonLabel="Xóa mã đơn vị"
                placeholder="VD: CH01 / Q01 / BP01"
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 uppercase font-mono focus:outline-none focus:border-orange-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Tên Đơn vị <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <ClearableInput
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                onClear={() => setName('')}
                clearButtonLabel="Xóa tên đơn vị"
                placeholder="VD: Chi nhánh Quận 1 / Quán Tân Phú / Đội Khai Trương"
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Địa chỉ / Khu vực
              </label>
              <ClearableInput
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                onClear={() => setAddress('')}
                clearButtonLabel="Xóa địa chỉ"
                placeholder="Số nhà, đường, quận/huyện..."
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Ghi chú vận hành
              </label>
              <ClearableTextarea
                rows={1}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                onClear={() => setNotes('')}
                clearButtonLabel="Xóa ghi chú"
                placeholder="Ghi chú thêm..."
                className="w-full h-10 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 rounded accent-orange-600"
              />
              <span>Đang hoạt động</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingUnitId(null);
                }}
                className="min-h-[44px] sm:min-h-0 sm:h-9 px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] sm:min-h-0 sm:h-9 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>{editingUnitId ? 'Lưu cập nhật' : 'Tạo Đơn vị'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div
          role="group"
          aria-label="Lọc theo phân loại Đơn vị"
          className="inline-flex items-center p-1 bg-zinc-200/80 dark:bg-zinc-800 rounded-xl overflow-x-auto max-w-full"
        >
          {(
            [
              { id: 'all', label: `Tất cả (${countsByType.all})` },
              { id: 'store', label: `Cửa hàng (${countsByType.store})` },
              { id: 'shop', label: `Quán (${countsByType.shop})` },
              { id: 'department', label: `Bộ phận (${countsByType.department})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setUnitFilter(tab.id)}
              className={`min-h-[38px] sm:min-h-0 sm:h-8 px-3 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                unitFilter === tab.id
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <ClearableInput
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onClear={() => setSearchTerm('')}
            clearButtonLabel="Xóa tìm kiếm đơn vị"
            placeholder="Tìm theo mã, tên hoặc địa chỉ..."
            className="w-full h-10 pl-8 pr-8 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
          />
        </div>
      </div>

      {/* Directory */}
      {filteredUnits.length === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-white dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-700 space-y-2">
          <Building2 className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
            {stores.length === 0
              ? 'Chưa có Đơn vị nào trong danh mục'
              : 'Không tìm thấy Đơn vị phù hợp với bộ lọc hiện tại'}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Thêm Cửa hàng, Quán hoặc Bộ phận để đồng bộ khi xếp ca quầy Takeaway và gán nhân sự.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          {filteredUnits.map((st) => {
            const kCount = kioskCountByStore.get(st.id) || 0;
            const sCount = staffCountByStore.get(st.id) || 0;
            const isBusy = busyId === st.id;
            const isConfirmDelete = confirmDeleteId === st.id;

            return (
              <div
                key={st.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  !st.isActive ? 'opacity-70 bg-zinc-50/60 dark:bg-zinc-950/30' : ''
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    {st.code && (
                      <span className="font-mono text-xs font-bold text-orange-700 dark:text-orange-400">
                        {st.code}
                      </span>
                    )}
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {st.name}
                    </span>
                    <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                      {unitTypeLabel(st.unitType)}
                    </span>
                    <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        st.isActive
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {st.isActive ? 'Hoạt động' : 'Tạm ngưng'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="font-mono tabular-nums">{kCount} quầy takeaway</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{sCount} nhân sự</span>
                    {st.address && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-md">{st.address}</span>
                      </>
                    )}
                  </div>

                  {st.notes && (
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1">
                      {st.notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isConfirmDelete ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(st.id)}
                        className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        Xác nhận xóa
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[44px] sm:min-h-0 sm:h-9 px-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditForm(st)}
                        className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Sửa</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggle(st)}
                        className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>{st.isActive ? 'Tắt' : 'Bật'}</span>
                      </button>
                      {canDeleteUnit && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setErrorMsg(null);
                            setConfirmDeleteId(st.id);
                          }}
                          aria-label={`Xóa đơn vị ${st.name}`}
                          className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:h-9 sm:w-9 rounded-xl border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 dark:text-red-400 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
