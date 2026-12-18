import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Edit3,
  Loader2,
  Plus,
  Power,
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

interface StoreConfigModalProps {
  open: boolean;
  onClose: () => void;
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  users: UserProfile[];
  onCreateStore: (payload: TakeawayStorePayloadInput) => Promise<void>;
  onUpdateStore: (id: string, payload: TakeawayStorePayloadInput) => Promise<void>;
  onToggleStoreActive: (id: string, isActive: boolean) => Promise<void>;
  onDeleteStore: (id: string) => Promise<void>;
}

export const StoreConfigModal: React.FC<StoreConfigModalProps> = ({
  open,
  onClose,
  stores,
  kiosks,
  users,
  onCreateStore,
  onUpdateStore,
  onToggleStoreActive,
  onDeleteStore,
}) => {
  const [editingStoreId, setEditingStoreId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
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

  if (!open) return null;

  function openCreateForm() {
    setEditingStoreId(null);
    setUnitType('store');
    setCode('');
    setName('');
    setAddress('');
    setNotes('');
    setIsActive(true);
    setErrorMsg(null);
    setConfirmDeleteId(null);
    setShowForm(true);
  }

  function openEditForm(store: TakeawayStore) {
    setEditingStoreId(store.id);
    setUnitType(normalizeUnitType(store.unitType));
    setCode(store.code);
    setName(store.name);
    setAddress(store.address);
    setNotes(store.notes);
    setIsActive(store.isActive);
    setErrorMsg(null);
    setConfirmDeleteId(null);
    setShowForm(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      const existingStore = editingStoreId ? stores.find((s) => s.id === editingStoreId) : undefined;
      const payload: TakeawayStorePayloadInput = {
        unitType,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        address: address.trim(),
        lat: unitType === 'department' ? null : existingStore?.lat ?? null,
        lng: unitType === 'department' ? null : existingStore?.lng ?? null,
        mapsUrl: unitType === 'department' ? '' : existingStore?.mapsUrl ?? '',
        radiusMeters: unitType === 'department' ? 150 : existingStore?.radiusMeters ?? 150,
        checkInNotice: unitType === 'department' ? '' : existingStore?.checkInNotice ?? '',
        shiftTemplates: unitType === 'department' ? [] : existingStore?.shiftTemplates ?? [],
        notes: notes.trim(),
        isActive,
      };
      if (editingStoreId) {
        await onUpdateStore(editingStoreId, payload);
      } else {
        await onCreateStore(payload);
      }
      setShowForm(false);
      setEditingStoreId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu thông tin Cửa hàng.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(store: TakeawayStore) {
    setErrorMsg(null);
    setBusyId(store.id);
    try {
      await onToggleStoreActive(store.id, !store.isActive);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đổi trạng thái Cửa hàng.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(storeId: string) {
    setErrorMsg(null);
    setBusyId(storeId);
    try {
      await onDeleteStore(storeId);
      setConfirmDeleteId(null);
      if (editingStoreId === storeId) {
        setShowForm(false);
        setEditingStoreId(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xóa Cửa hàng.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="store-config-title"
    >
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-t-2xl sm:rounded-2xl shadow-xl w-full sm:max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900/60 flex items-center justify-center text-orange-700 dark:text-orange-400 shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="store-config-title"
                className="text-base font-bold text-zinc-900 dark:text-zinc-100 truncate"
              >
                Đơn vị (Quán / Cửa hàng / Bộ phận)
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Đơn vị dùng chung để quản lý Quầy Takeaway, Quán khai trương, Bộ phận và gán nhân sự.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
            aria-label="Đóng cấu hình cửa hàng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {showForm ? (
            <form
              onSubmit={handleSave}
              className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {editingStoreId ? 'Chỉnh sửa Đơn vị' : 'Thêm Đơn vị mới'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditingStoreId(null);
                    setErrorMsg(null);
                  }}
                  className="text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 cursor-pointer"
                >
                  Hủy
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Loại đơn vị
                  </label>
                  <select
                    value={unitType}
                    onChange={(e) => setUnitType(e.target.value as UnitType)}
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100"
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
                    placeholder="VD: CH01"
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 uppercase font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Tên Đơn vị *
                  </label>
                  <ClearableInput
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onClear={() => setName('')}
                    placeholder="VD: Chi nhánh Quận 1 / Quán Tân Phú"
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Địa chỉ cửa hàng
                </label>
                <ClearableInput
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  onClear={() => setAddress('')}
                  placeholder="Số nhà, đường, quận/huyện..."
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Ghi chú vận hành
                </label>
                <ClearableTextarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  onClear={() => setNotes('')}
                  placeholder="Ghi chú thêm về khu vực hoặc cụm quầy..."
                  className="w-full p-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 rounded accent-orange-600"
                  />
                  Đang hoạt động
                </label>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60 transition-colors"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  {editingStoreId ? 'Lưu cập nhật' : 'Tạo Đơn vị'}
                </button>
              </div>
            </form>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Tổng cộng <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">{stores.length}</span> Đơn vị
              </div>
              <button
                type="button"
                onClick={openCreateForm}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" />
                Thêm Đơn vị
              </button>
            </div>
          )}

          {stores.length === 0 ? (
            <div className="p-8 text-center rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-xs text-zinc-500 dark:text-zinc-400">
              Chưa có Đơn vị nào được cấu hình. Hãy tạo Cửa hàng, Quán hoặc Bộ phận để phân nhóm Quầy Takeaway và nhân sự.
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              {stores.map((st) => {
                const kCount = kioskCountByStore.get(st.id) || 0;
                const sCount = staffCountByStore.get(st.id) || 0;
                const isBusy = busyId === st.id;
                const isConfirmDelete = confirmDeleteId === st.id;

                return (
                  <div
                    key={st.id}
                    className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-zinc-900 ${
                      !st.isActive ? 'opacity-70' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {st.code && (
                          <span className="font-mono text-xs font-bold text-orange-700 dark:text-orange-400">
                            {st.code}
                          </span>
                        )}
                        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {st.name}
                        </span>
                        <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">·</span>
                        <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                          {unitTypeLabel(st.unitType)}
                        </span>
                        <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">·</span>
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

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="font-mono tabular-nums">{kCount} quầy takeaway</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{sCount} nhân sự</span>
                        {st.address && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-xs">{st.address}</span>
                          </>
                        )}
                      </div>
                      {st.notes && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-1">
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
                            onClick={() => handleDelete(st.id)}
                            className="h-9 px-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Xác nhận xóa
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-9 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditForm(st)}
                            className="h-9 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Sửa
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggle(st)}
                            title={st.isActive ? 'Tạm ngưng' : 'Kích hoạt lại'}
                            className="h-9 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Power className="w-3.5 h-3.5" />
                            {st.isActive ? 'Tắt' : 'Bật'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setErrorMsg(null);
                              setConfirmDeleteId(st.id);
                            }}
                            title="Xóa Cửa hàng"
                            className="h-9 w-9 rounded-lg border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 dark:text-red-400 inline-flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
