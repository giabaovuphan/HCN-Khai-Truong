import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  ClipboardCheck,
  Clock,
  Edit3,
  Loader2,
  MapPin,
  Plus,
  Power,
  Search,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import type {
  KioskChecklistTemplate,
  KioskChecklistTemplateInput,
  ShiftCatalogItem,
  TakeawayKiosk,
  TakeawayKioskPayloadInput,
  TakeawayShiftTemplate,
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
import { LocationPicker } from './LocationPicker';
import { KioskFormDrawer } from './KioskFormDrawer';
import { ChecklistTemplateModal } from './ChecklistTemplateModal';

interface UnitsManagerPanelProps {
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  users: UserProfile[];
  shiftCatalogs?: ShiftCatalogItem[];
  kioskChecklistTemplates?: KioskChecklistTemplate[];
  canManage?: boolean;
  canCreateUnit?: boolean;
  canDeleteUnit?: boolean;
  apiFetch?: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onCreateStore: (payload: TakeawayStorePayloadInput) => Promise<void>;
  onUpdateStore: (id: string, payload: TakeawayStorePayloadInput) => Promise<void>;
  onToggleStoreActive: (id: string, isActive: boolean) => Promise<void>;
  onDeleteStore: (id: string) => Promise<void>;
  onCreateKiosk?: (payload: TakeawayKioskPayloadInput) => Promise<void>;
  onUpdateKiosk?: (id: string, payload: TakeawayKioskPayloadInput) => Promise<void>;
  onToggleKioskActive?: (id: string, isActive: boolean) => Promise<void>;
  onSaveChecklistTemplate?: (input: KioskChecklistTemplateInput) => Promise<void>;
}

type UnitFilter = 'all' | UnitType | 'kiosk';

export const UnitsManagerPanel: React.FC<UnitsManagerPanelProps> = ({
  stores,
  kiosks,
  users,
  shiftCatalogs = [],
  kioskChecklistTemplates = [],
  canManage = true,
  canCreateUnit = true,
  canDeleteUnit = true,
  apiFetch,
  onCreateStore,
  onUpdateStore,
  onToggleStoreActive,
  onDeleteStore,
  onCreateKiosk,
  onUpdateKiosk,
  onToggleKioskActive,
  onSaveChecklistTemplate,
}) => {
  const effectiveCanCreateUnit = canManage && canCreateUnit;
  const effectiveCanDeleteUnit = canManage && canDeleteUnit;

  const [unitFilter, setUnitFilter] = useState<UnitFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [unitType, setUnitType] = useState<UnitType>('store');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [mapsUrl, setMapsUrl] = useState('');
  const [radiusMeters, setRadiusMeters] = useState<number>(150);
  const [requireQrCheckIn, setRequireQrCheckIn] = useState<boolean>(true);
  const [checkInNotice, setCheckInNotice] = useState('');
  const [shiftTemplates, setShiftTemplates] = useState<TakeawayShiftTemplate[]>([]);
  const [notes, setNotes] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeShiftCatalogs = useMemo(
    () => shiftCatalogs.filter((sc) => sc.isActive),
    [shiftCatalogs]
  );

  // Kiosk management inside Đơn vị
  const [kioskDrawerOpen, setKioskDrawerOpen] = useState(false);
  const [editingKiosk, setEditingKiosk] = useState<TakeawayKiosk | null>(null);
  const [busyKioskId, setBusyKioskId] = useState<string | null>(null);
  const [checklistModalState, setChecklistModalState] = useState<
    { mode: 'global'; kiosk?: null } | { mode: 'kiosk'; kiosk: TakeawayKiosk } | null
  >(null);

  const storeMap = useMemo(() => new Map(stores.map((s) => [s.id, s])), [stores]);

  const checklistByKioskId = useMemo(() => {
    const map = new Map<string, KioskChecklistTemplate>();
    for (const tpl of kioskChecklistTemplates) {
      if (tpl.scopeType === 'kiosk' && tpl.kioskId) {
        map.set(tpl.kioskId, tpl);
      } else if (tpl.id && tpl.id !== 'global') {
        map.set(tpl.id, tpl);
      }
    }
    return map;
  }, [kioskChecklistTemplates]);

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
      all: stores.length + kiosks.length,
      unitsTotal: stores.length,
      store: storeCount,
      shop: shopCount,
      kiosk: kiosks.length,
      department: deptCount,
    };
  }, [stores, kiosks.length]);

  const filteredUnits = useMemo(() => {
    if (unitFilter === 'kiosk') return [];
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

  const filteredKiosks = useMemo(() => {
    if (unitFilter !== 'all' && unitFilter !== 'kiosk') return [];
    const q = searchTerm.trim().toLowerCase();
    return kiosks.filter((k) => {
      if (!q) return true;
      const parentStore = k.storeId ? storeMap.get(k.storeId) : undefined;
      return (
        k.name.toLowerCase().includes(q) ||
        k.code.toLowerCase().includes(q) ||
        k.address.toLowerCase().includes(q) ||
        (parentStore?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [kiosks, unitFilter, searchTerm, storeMap]);

  function openCreateForm() {
    setEditingUnitId(null);
    setUnitType(unitFilter === 'shop' || unitFilter === 'department' ? unitFilter : 'store');
    setCode('');
    setName('');
    setAddress('');
    setLat(null);
    setLng(null);
    setMapsUrl('');
    setRadiusMeters(150);
    setRequireQrCheckIn(true);
    setCheckInNotice('');
    setShiftTemplates([]);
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
    setLat(unit.lat ?? null);
    setLng(unit.lng ?? null);
    setMapsUrl(unit.mapsUrl || '');
    setRadiusMeters(unit.radiusMeters ?? 150);
    setRequireQrCheckIn(unit.requireQrCheckIn !== false);
    setCheckInNotice(unit.checkInNotice || '');
    setShiftTemplates(
      Array.isArray(unit.shiftTemplates)
        ? unit.shiftTemplates.map((t) => ({ ...t, minStaff: t.minStaff ?? 1 }))
        : []
    );
    setNotes(unit.notes);
    setIsActive(unit.isActive);
    setErrorMsg(null);
    setConfirmDeleteId(null);
    setShowForm(true);
  }

  function toggleCatalogShiftForUnit(item: ShiftCatalogItem) {
    setShiftTemplates((prev) => {
      const exists = prev.some((t) => t.id === item.id);
      if (exists) {
        return prev.filter((t) => t.id !== item.id);
      }
      if (prev.length >= 20) return prev;
      return [
        ...prev,
        {
          id: item.id,
          name: item.name,
          startTime: item.startTime,
          endTime: item.endTime,
          earlyCheckInMinutes: item.earlyCheckInMinutes,
          lateGraceMinutes: item.lateGraceMinutes,
          minStaff: 1,
        },
      ];
    });
  }

  function updateUnitShiftMinStaff(templateId: string, nextMinStaff: number) {
    const safe = Math.max(1, Math.min(50, Math.round(Number(nextMinStaff) || 1)));
    setShiftTemplates((prev) =>
      prev.map((t) => (t.id === templateId ? { ...t, minStaff: safe } : t))
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      const isDepartment = unitType === 'department';
      const payload: TakeawayStorePayloadInput = {
        unitType,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        address: address.trim(),
        lat: isDepartment ? null : lat,
        lng: isDepartment ? null : lng,
        mapsUrl: isDepartment ? '' : mapsUrl.trim(),
        radiusMeters: isDepartment ? 150 : Math.min(5000, Math.max(10, Math.round(radiusMeters || 150))),
        requireQrCheckIn: isDepartment ? false : requireQrCheckIn,
        checkInNotice: isDepartment ? '' : checkInNotice.trim(),
        shiftTemplates: isDepartment
          ? []
          : shiftTemplates.map((t) => ({
              ...t,
              minStaff: Math.max(1, Math.min(50, Math.round(Number(t.minStaff) || 1))),
            })),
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

  async function handleSaveKiosk(payload: TakeawayKioskPayloadInput, editingId?: string) {
    if (editingId && onUpdateKiosk) {
      await onUpdateKiosk(editingId, payload);
    } else if (onCreateKiosk) {
      await onCreateKiosk(payload);
    }
  }

  async function handleToggleKiosk(k: TakeawayKiosk) {
    if (!onToggleKioskActive) return;
    setErrorMsg(null);
    setBusyKioskId(k.id);
    try {
      await onToggleKioskActive(k.id, !k.isActive);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đổi trạng thái Quầy.');
    } finally {
      setBusyKioskId(null);
    }
  }

  const showStoresSection = unitFilter !== 'kiosk';
  const showKiosksSection = unitFilter === 'all' || unitFilter === 'kiosk';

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
              Đơn vị
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
              {countsByType.store} Cửa hàng · {countsByType.shop} Quán · {countsByType.kiosk} Quầy ·{' '}
              {countsByType.department} Bộ phận
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && onSaveChecklistTemplate && (
            <button
              type="button"
              onClick={() => setChecklistModalState({ mode: 'global', kiosk: null })}
              className="min-h-[44px] sm:min-h-0 sm:h-10 px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ClipboardCheck className="w-4 h-4 text-orange-600" />
              <span>Checklist chuẩn chung</span>
            </button>
          )}

          {canManage && onCreateKiosk && (
            <button
              type="button"
              onClick={() => {
                setEditingKiosk(null);
                setKioskDrawerOpen(true);
              }}
              className="min-h-[44px] sm:min-h-0 sm:h-10 px-3.5 rounded-xl border border-orange-300 dark:border-orange-500/50 bg-orange-50 dark:bg-orange-950/30 hover:bg-orange-100 dark:hover:bg-orange-950/50 text-xs font-semibold text-orange-800 dark:text-orange-300 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Store className="w-4 h-4" />
              <span>Thêm Quầy</span>
            </button>
          )}

          {effectiveCanCreateUnit && (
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
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Inline Create / Edit Unit Form */}
      {showForm && canManage && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-zinc-900 border border-orange-300 dark:border-orange-500/50 rounded-2xl p-4 sm:p-5 space-y-4"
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
                placeholder="VD: CH01 / QN01 / BP01"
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

          {unitType !== 'department' ? (
            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  <MapPin className="w-3.5 h-3.5 text-orange-600" />
                  Định vị GPS & Địa chỉ ({unitTypeLabel(unitType)})
                </span>
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Hiển thị trên mục Bản đồ khi đã ghim tọa độ
                </span>
              </div>
              {apiFetch ? (
                <LocationPicker
                  address={address}
                  lat={lat}
                  lng={lng}
                  mapsUrl={mapsUrl}
                  addressRequired={false}
                  apiFetch={apiFetch}
                  onChange={(next) => {
                    if (next.address !== undefined) setAddress(next.address);
                    if (next.lat !== undefined) setLat(next.lat);
                    if (next.lng !== undefined) setLng(next.lng);
                    if (next.mapsUrl !== undefined) setMapsUrl(next.mapsUrl);
                  }}
                />
              ) : (
                <ClearableInput
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  onClear={() => setAddress('')}
                  clearButtonLabel="Xóa địa chỉ"
                  placeholder="Số nhà, đường, quận/huyện..."
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                />
              )}

              {/* Direct check-in radius, notice & official shifts from Danh mục Ca */}
              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Bán kính chấm công GPS (m)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={5000}
                      step={10}
                      value={radiusMeters}
                      onChange={(e) => setRadiusMeters(Number(e.target.value) || 150)}
                      className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 font-mono tabular-nums focus:outline-none focus:border-orange-600"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Lưu ý pop-up khi chấm công vào ca
                    </label>
                    <ClearableInput
                      type="text"
                      value={checkInNotice}
                      onChange={(e) => setCheckInNotice(e.target.value)}
                      onClear={() => setCheckInNotice('')}
                      clearButtonLabel="Xóa lưu ý vào ca"
                      placeholder="VD: Kiểm tra đồng phục, vệ sinh quầy pha chế trước khi mở bán..."
                      className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      <Clock className="w-3.5 h-3.5 text-orange-600" />
                      Ca làm chính thức tại {unitTypeLabel(unitType)} ({shiftTemplates.length}/20)
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Chọn từ Danh mục Ca làm việc để chấm công trực tiếp & tính lương ca
                    </span>
                  </div>

                  {activeShiftCatalogs.length === 0 ? (
                    <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-xl px-3 py-2">
                      Chưa có ca nào trong Danh mục Ca làm việc. Vào mục Danh mục → Ca làm việc để tạo ca chuẩn trước.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {activeShiftCatalogs.map((sc) => {
                        const selected = shiftTemplates.some((t) => t.id === sc.id);
                        return (
                          <button
                            key={sc.id}
                            type="button"
                            onClick={() => toggleCatalogShiftForUnit(sc)}
                            className={`text-left px-3 py-2.5 rounded-xl border text-xs transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                              selected
                                ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-900 dark:text-orange-100'
                                : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-600'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-semibold truncate">{sc.name}</div>
                              <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                                {sc.startTime}–{sc.endTime}
                              </div>
                            </div>
                            <span
                              className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                                selected
                                  ? 'bg-orange-600 border-orange-600 text-white'
                                  : 'border-zinc-300 dark:border-zinc-600'
                              }`}
                            >
                              {selected && <Check className="w-3.5 h-3.5" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {shiftTemplates.length > 0 && (
                    <div className="mt-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-3 space-y-2">
                      <div className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                        Định biên nhân sự tối thiểu cho từng ca chính thức (dùng cảnh báo ca thiếu người)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {shiftTemplates.map((tpl) => (
                          <div
                            key={tpl.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {tpl.name}
                              </div>
                              <div className="text-[10px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                                {tpl.startTime}–{tpl.endTime}
                              </div>
                            </div>
                            <label className="inline-flex items-center gap-1 shrink-0 text-[11px] text-zinc-600 dark:text-zinc-400">
                              <span>Tối thiểu</span>
                              <input
                                type="number"
                                min={1}
                                max={50}
                                value={tpl.minStaff ?? 1}
                                onChange={(e) =>
                                  updateUnitShiftMinStaff(tpl.id, Number(e.target.value) || 1)
                                }
                                aria-label={`Định biên tối thiểu cho ${tpl.name}`}
                                className="w-14 h-8 px-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono tabular-nums text-xs text-zinc-900 dark:text-zinc-100 text-center"
                              />
                              <span>người</span>
                            </label>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-2 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        Bắt buộc quét mã QR khi chấm công tại {unitTypeLabel(unitType)}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Nhân viên quét QR tại quầy kết hợp GPS (ngoài bán kính GPS cần chụp ảnh selfie trực tiếp).
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={requireQrCheckIn}
                      onClick={() => setRequireQrCheckIn((v) => !v)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 ${
                        requireQrCheckIn ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-150 ${
                          requireQrCheckIn ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Khu vực / Văn phòng
                </label>
                <ClearableInput
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  onClear={() => setAddress('')}
                  clearButtonLabel="Xóa khu vực"
                  placeholder="VD: Văn phòng trung tâm / Tầng 2..."
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                />
              </div>
              <div className="flex items-end">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 pb-2">
                  Bộ phận hành chính/hỗ trợ không gắn ghim GPS và không hiển thị trên Bản đồ vận hành.
                </p>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Ghi chú vận hành
            </label>
            <ClearableTextarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onClear={() => setNotes('')}
              clearButtonLabel="Xóa ghi chú"
              placeholder="Ghi chú thêm..."
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
            />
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
              { id: 'kiosk', label: `Quầy (${countsByType.kiosk})` },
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

      {/* Stores / Shops / Departments Directory */}
      {showStoresSection && (
        <section className="space-y-2">
          {unitFilter === 'all' && (
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 px-1">
              Cửa hàng · Quán · Bộ phận ({filteredUnits.length})
            </h3>
          )}

          {filteredUnits.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-white dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-700 space-y-2">
              <Building2 className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
              <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                {stores.length === 0
                  ? 'Chưa có Cửa hàng, Quán hoặc Bộ phận nào'
                  : 'Không tìm thấy Đơn vị phù hợp với bộ lọc hiện tại'}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Thêm Cửa hàng, Quán (kèm định vị GPS) hoặc Bộ phận để đồng bộ bản đồ, xếp ca và gán nhân sự.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
              {filteredUnits.map((st) => {
                const kCount = kioskCountByStore.get(st.id) || 0;
                const sCount = staffCountByStore.get(st.id) || 0;
                const isBusy = busyId === st.id;
                const isConfirmDelete = confirmDeleteId === st.id;
                const normType = normalizeUnitType(st.unitType);
                const hasGps = typeof st.lat === 'number' && typeof st.lng === 'number';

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
                        <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">·</span>
                        <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                          {unitTypeLabel(normType)}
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

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        {normType === 'store' && (
                          <>
                            <span className="font-mono tabular-nums">{kCount} quầy takeaway</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span className="font-mono tabular-nums">{sCount} nhân sự</span>
                        {normType !== 'department' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Bán kính {st.radiusMeters ?? 150}m
                            </span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                                hasGps
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              <MapPin className="w-3 h-3" />
                              {hasGps ? 'Đã ghim GPS' : 'Chưa ghim GPS'}
                            </span>
                          </>
                        )}
                        {st.address && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-md">{st.address}</span>
                          </>
                        )}
                      </div>

                      {normType !== 'department' && (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                          <Clock className="w-3 h-3 text-zinc-400 shrink-0" />
                          {st.shiftTemplates && st.shiftTemplates.length > 0 ? (
                            <span>
                              {st.shiftTemplates.length} ca chính thức:{' '}
                              {st.shiftTemplates.map((t) => `${t.name} ${t.startTime}–${t.endTime}`).join(' · ')}
                            </span>
                          ) : (
                            <span className="text-zinc-400 dark:text-zinc-500">
                              Chưa gắn ca chính thức (dùng Danh mục Ca khi phân ca)
                            </span>
                          )}
                        </div>
                      )}

                      {st.notes && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1">
                          {st.notes}
                        </p>
                      )}
                    </div>

                    {canManage && (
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
                            {effectiveCanDeleteUnit && (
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
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Kiosks (Quầy Takeaway) Directory */}
      {showKiosksSection && (
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-1">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Quầy Takeaway ({filteredKiosks.length})
            </h3>
          </div>

          {filteredKiosks.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-white dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-700 space-y-2">
              <Store className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
              <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                {kiosks.length === 0
                  ? 'Chưa có Quầy Takeaway nào'
                  : 'Không tìm thấy Quầy phù hợp với từ khóa tìm kiếm'}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Tạo Quầy kèm định vị GPS, bán kính check-in và khung giờ ca mẫu để phân ca bên mục Công việc → Phân ca.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
              {filteredKiosks.map((k) => {
                const parentStore = k.storeId ? storeMap.get(k.storeId) : undefined;
                const kTpl = checklistByKioskId.get(k.id);
                const isCustomChecklist = Boolean(kTpl && !kTpl.useGlobalDefault);
                const hasGps = typeof k.lat === 'number' && typeof k.lng === 'number';
                const isBusy = busyKioskId === k.id;

                return (
                  <div
                    key={k.id}
                    className={`p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                      !k.isActive ? 'opacity-70 bg-zinc-50/60 dark:bg-zinc-950/30' : ''
                    }`}
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-mono font-bold text-orange-700 dark:text-orange-400">
                          {k.code}
                        </span>
                        <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">·</span>
                        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {k.name}
                        </span>
                        <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">·</span>
                        <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                          Quầy
                        </span>
                        <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">·</span>
                        <span
                          className={`font-medium ${
                            k.isActive
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {k.isActive ? 'Hoạt động' : 'Tạm ngưng'}
                        </span>
                        {parentStore && (
                          <>
                            <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">·</span>
                            <span className="text-zinc-600 dark:text-zinc-300">
                              Thuộc: {parentStore.code ? `${parentStore.code} · ` : ''}{parentStore.name}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="inline-flex items-center gap-1 min-w-0">
                          <MapPin className={`w-3.5 h-3.5 shrink-0 ${hasGps ? 'text-emerald-600' : 'text-amber-600'}`} />
                          <span className="truncate max-w-lg">{k.address}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Bán kính {k.radiusMeters}m{!hasGps ? ' (Chưa ghim GPS)' : ''}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                        <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span>
                          {k.shiftTemplates.map((t) => `${t.name} ${t.startTime}–${t.endTime}`).join(' · ')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Checklist:{' '}
                          {isCustomChecklist && kTpl
                            ? `Tùy chỉnh (Mở ${kTpl.openingItems.length} · Đóng ${kTpl.closingItems.length})`
                            : 'Mẫu chuẩn chung'}
                        </span>
                      </div>
                    </div>

                    {canManage && (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {onSaveChecklistTemplate && (
                          <button
                            type="button"
                            onClick={() => setChecklistModalState({ mode: 'kiosk', kiosk: k })}
                            className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5 text-orange-600" />
                            <span>Checklist</span>
                          </button>
                        )}
                        {onUpdateKiosk && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingKiosk(k);
                              setKioskDrawerOpen(true);
                            }}
                            className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Sửa</span>
                          </button>
                        )}
                        {onToggleKioskActive && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleKiosk(k)}
                            className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-60 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Power className="w-3.5 h-3.5" />
                            <span>{k.isActive ? 'Tắt' : 'Bật'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {canManage && apiFetch && (onCreateKiosk || onUpdateKiosk) && (
        <KioskFormDrawer
          isOpen={kioskDrawerOpen}
          editingKiosk={editingKiosk}
          stores={stores.filter((s) => normalizeUnitType(s.unitType) !== 'department')}
          shiftCatalogs={shiftCatalogs}
          canEditStore
          apiFetch={apiFetch}
          onClose={() => {
            setKioskDrawerOpen(false);
            setEditingKiosk(null);
          }}
          onSubmit={handleSaveKiosk}
        />
      )}

      {canManage && onSaveChecklistTemplate && checklistModalState && (
        <ChecklistTemplateModal
          open={Boolean(checklistModalState)}
          mode={checklistModalState.mode}
          kiosk={checklistModalState.mode === 'kiosk' ? checklistModalState.kiosk : null}
          templates={kioskChecklistTemplates}
          onClose={() => setChecklistModalState(null)}
          onSave={onSaveChecklistTemplate}
        />
      )}
    </div>
  );
};
