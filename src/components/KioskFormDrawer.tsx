import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Loader2,
  MapPin,
  Plus,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ShiftCatalogItem,
  TakeawayKiosk,
  TakeawayKioskPayloadInput,
  TakeawayShiftTemplate,
  TakeawayStore,
} from '../shared/types';
import { DEFAULT_TAKEAWAY_SHIFT_TEMPLATES } from '../utils/takeawayUtils';
import { unitTypeLabel } from '../lib/firestoreValidation';
import { ClearableInput, ClearableTextarea } from './ClearableFields';
import { TimeInput24h } from './DateTimeInputs';
import { LocationPicker } from './LocationPicker';

interface KioskFormDrawerProps {
  isOpen: boolean;
  editingKiosk: TakeawayKiosk | null;
  stores?: TakeawayStore[];
  shiftCatalogs?: ShiftCatalogItem[];
  canEditStore?: boolean;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onClose: () => void;
  onSubmit: (payload: TakeawayKioskPayloadInput, editingId?: string) => Promise<void>;
}

const RADIUS_PRESETS = [50, 100, 150, 300, 500];

export const KioskFormDrawer: React.FC<KioskFormDrawerProps> = ({
  isOpen,
  editingKiosk,
  stores = [],
  shiftCatalogs = [],
  canEditStore = true,
  apiFetch,
  onClose,
  onSubmit,
}) => {
  const [storeId, setStoreId] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [mapsUrl, setMapsUrl] = useState('');
  const [radiusMeters, setRadiusMeters] = useState<number>(150);
  const [requireQrCheckIn, setRequireQrCheckIn] = useState<boolean>(true);
  const [checkInNotice, setCheckInNotice] = useState('');
  const [shiftTemplates, setShiftTemplates] = useState<TakeawayShiftTemplate[]>(
    () => DEFAULT_TAKEAWAY_SHIFT_TEMPLATES.map((t) => ({ ...t, minStaff: t.minStaff ?? 1 }))
  );
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCatalogShiftId, setSelectedCatalogShiftId] = useState('');
  const defaultSingleStoreRef = useRef<string>('');
  defaultSingleStoreRef.current = canEditStore && stores.length === 1 ? stores[0].id : '';

  useEffect(() => {
    if (!isOpen) return;
    if (editingKiosk) {
      setStoreId(editingKiosk.storeId || '');
      setCode(editingKiosk.code);
      setName(editingKiosk.name);
      setAddress(editingKiosk.address);
      setLat(editingKiosk.lat);
      setLng(editingKiosk.lng);
      setMapsUrl(editingKiosk.mapsUrl || '');
      setRadiusMeters(editingKiosk.radiusMeters || 150);
      setRequireQrCheckIn(editingKiosk.requireQrCheckIn !== false);
      setCheckInNotice(editingKiosk.checkInNotice || '');
      setShiftTemplates(
        editingKiosk.shiftTemplates.length > 0
          ? editingKiosk.shiftTemplates.map((t) => ({ ...t, minStaff: t.minStaff ?? 1 }))
          : DEFAULT_TAKEAWAY_SHIFT_TEMPLATES.map((t) => ({ ...t, minStaff: t.minStaff ?? 1 }))
      );
      setIsActive(editingKiosk.isActive !== false);
    } else {
      setStoreId(defaultSingleStoreRef.current);
      setCode('');
      setName('');
      setAddress('');
      setLat(null);
      setLng(null);
      setMapsUrl('');
      setRadiusMeters(150);
      setRequireQrCheckIn(true);
      setCheckInNotice('');
      setShiftTemplates(DEFAULT_TAKEAWAY_SHIFT_TEMPLATES.map((t) => ({ ...t, minStaff: t.minStaff ?? 1 })));
      setIsActive(true);
    }
    setError(null);
    setSaving(false);
  }, [isOpen, editingKiosk]);

  if (!isOpen) return null;

  function handleUpdateTemplate(
    index: number,
    patch: Partial<TakeawayShiftTemplate>
  ) {
    setShiftTemplates((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  }

  function handleAddTemplate() {
    const nextIndex = shiftTemplates.length + 1;
    setShiftTemplates((prev) => [
      ...prev,
      {
        id: `tpl_${Date.now().toString(36)}_${nextIndex}`,
        name: `Ca ${nextIndex}`,
        startTime: '08:00',
        endTime: '12:00',
        earlyCheckInMinutes: 30,
        lateGraceMinutes: 10,
        minStaff: 1,
      },
    ]);
  }

  function handleAddFromCatalog(catalogId?: string) {
    const activeCatalogs = shiftCatalogs.filter((c) => c.isActive);
    const chosen =
      activeCatalogs.find((c) => c.id === (catalogId || selectedCatalogShiftId)) ||
      activeCatalogs[0];
    if (!chosen) return;
    setShiftTemplates((prev) => [
      ...prev,
      {
        id: `tpl_${Date.now().toString(36)}_${prev.length + 1}`,
        name: chosen.name,
        startTime: chosen.startTime,
        endTime: chosen.endTime,
        earlyCheckInMinutes: chosen.earlyCheckInMinutes,
        lateGraceMinutes: chosen.lateGraceMinutes,
        minStaff: 1,
      },
    ]);
  }

  function handleRemoveTemplate(index: number) {
    if (shiftTemplates.length <= 1) return;
    setShiftTemplates((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanCode = code.trim().toUpperCase();
    const cleanName = name.trim();
    const cleanAddress = address.trim();

    if (!cleanCode) {
      setError('Vui lòng nhập mã quầy (ví dụ TK-Q1).');
      return;
    }
    if (!cleanName) {
      setError('Vui lòng nhập tên quầy Takeaway.');
      return;
    }
    if (!cleanAddress) {
      setError('Vui lòng nhập địa chỉ hoặc chọn vị trí điểm bán.');
      return;
    }
    if (shiftTemplates.length === 0) {
      setError('Quầy cần tối thiểu 1 khung giờ ca làm việc.');
      return;
    }
    for (const tpl of shiftTemplates) {
      if (!tpl.name.trim() || !tpl.startTime || !tpl.endTime) {
        setError('Vui lòng điền đủ tên ca, giờ vào và giờ tan cho từng khung ca.');
        return;
      }
    }

    setSaving(true);
    try {
      await onSubmit(
        {
          storeId: storeId.trim(),
          code: cleanCode,
          name: cleanName,
          address: cleanAddress,
          lat,
          lng,
          mapsUrl: mapsUrl.trim(),
          radiusMeters: Math.max(10, Math.min(5000, Math.round(Number(radiusMeters) || 150))),
          requireQrCheckIn,
          checkInNotice: checkInNotice.trim(),
          shiftTemplates: shiftTemplates.map((t, i) => ({
            id: t.id || `tpl_${i + 1}`,
            name: t.name.trim(),
            startTime: t.startTime,
            endTime: t.endTime,
            earlyCheckInMinutes: Math.max(0, Math.min(180, Math.round(Number(t.earlyCheckInMinutes) || 0))),
            lateGraceMinutes: Math.max(0, Math.min(180, Math.round(Number(t.lateGraceMinutes) || 0))),
            minStaff: Math.max(1, Math.min(50, Math.round(Number(t.minStaff) || 1))),
          })),
          isActive,
        },
        editingKiosk?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu thông tin quầy.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="kiosk-form-title"
      className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-[2px] flex justify-end"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-zinc-900 h-full shadow-2xl border-l border-zinc-200 dark:border-zinc-800 flex flex-col">
        <div className="bg-zinc-950 dark:bg-[#232427] text-white px-5 py-4 pt-safe-header border-b border-zinc-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-orange-600 text-white flex items-center justify-center shrink-0">
              <Store className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="kiosk-form-title" className="text-base font-semibold truncate">
                {editingKiosk ? `Chỉnh sửa quầy ${editingKiosk.code}` : 'Tạo quầy Takeaway mới'}
              </h2>
              <p className="text-xs text-zinc-400 truncate">
                Định vị điểm bán, bán kính check-in GPS, ca làm việc & lưu ý quầy
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng biểu mẫu quầy"
            className="min-w-[44px] min-h-[44px] w-10 h-10 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center cursor-pointer touch-manipulation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Store / Unit Assignment */}
          {(stores.length > 0 || Boolean(storeId)) && (
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Thuộc Đơn vị (Cửa hàng / Quán)
              </label>
              <select
                value={storeId}
                disabled={!canEditStore}
                onChange={(e) => setStoreId(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600 disabled:opacity-60 disabled:bg-zinc-100 dark:disabled:bg-zinc-900"
              >
                <option value="">— Chưa gắn Đơn vị —</option>
                {stores.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.code ? `${st.code} · ${st.name}` : st.name} ({unitTypeLabel(st.unitType)})
                    {!st.isActive ? ' (Tạm ngưng)' : ''}
                  </option>
                ))}
              </select>
              {!canEditStore && (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                  Chỉ Quản trị viên hoặc Quản lý chuỗi mới thay đổi được Đơn vị của quầy.
                </p>
              )}
            </div>
          )}

          {/* Basic Identification */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Mã quầy <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <ClearableInput
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                onClear={() => setCode('')}
                clearButtonLabel="Xóa mã quầy"
                placeholder="VD: TK-Q1"
                className="w-full h-10 px-3 text-sm font-mono uppercase bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Tên quầy Takeaway <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <ClearableInput
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onClear={() => setName('')}
                clearButtonLabel="Xóa tên quầy"
                placeholder="VD: Quầy Takeaway Ngã Tư Hàng Xanh"
                className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600"
              />
            </div>
          </div>

          {/* Location Picker */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <MapPin className="w-4 h-4 text-orange-600" />
              <span>Định vị GPS điểm bán</span>
            </div>
            <LocationPicker
              address={address}
              lat={lat}
              lng={lng}
              mapsUrl={mapsUrl}
              apiFetch={apiFetch}
              onChange={(next) => {
                if (next.address !== undefined) setAddress(next.address);
                if (next.lat !== undefined) setLat(next.lat);
                if (next.lng !== undefined) setLng(next.lng);
                if (next.mapsUrl !== undefined) setMapsUrl(next.mapsUrl);
              }}
            />
          </div>

          {/* GPS Radius */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Bán kính cho phép Check-in / Check-out (mét)
              </label>
              <span className="text-xs font-mono font-semibold text-orange-700 dark:text-orange-400 tabular-nums">
                {radiusMeters}m
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {RADIUS_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRadiusMeters(preset)}
                  className={`h-9 px-3 rounded-lg text-xs font-mono font-medium border transition-colors cursor-pointer touch-manipulation ${
                    radiusMeters === preset
                      ? 'bg-orange-600 border-orange-600 text-white'
                      : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  {preset}m
                </button>
              ))}
              <input
                type="number"
                min={10}
                max={5000}
                step={10}
                value={radiusMeters}
                onChange={(e) => setRadiusMeters(Number(e.target.value) || 150)}
                aria-label="Tùy chỉnh bán kính (m)"
                className="w-24 h-9 px-2.5 text-xs font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600"
              />
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Hệ thống kiểm tra khoảng cách GPS thực tế khi nhân viên chấm công và yêu cầu chụp ảnh selfie nếu đứng ngoài bán kính này.
            </p>
            <div className="pt-2 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Bắt buộc quét mã QR tại điểm bán khi chấm công
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Khuyến nghị bật để chống chấm công hộ; quản lý có thể in thẻ QR ngay trong mục Phân ca.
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

          {/* Shift Templates */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-orange-600" />
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Khung giờ ca làm việc của quầy ({shiftTemplates.length})
                </span>
              </div>
              <button
                type="button"
                onClick={handleAddTemplate}
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer touch-manipulation"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm ca thủ công</span>
              </button>
            </div>

            {shiftCatalogs.some((c) => c.isActive) && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800">
                <select
                  value={selectedCatalogShiftId || shiftCatalogs.find((c) => c.isActive)?.id || ''}
                  onChange={(e) => setSelectedCatalogShiftId(e.target.value)}
                  aria-label="Chọn ca mẫu từ Danh mục Ca làm việc"
                  className="flex-1 h-9 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100"
                >
                  {shiftCatalogs
                    .filter((c) => c.isActive)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code ? `${c.code} · ` : ''}
                        {c.name} ({c.startTime}–{c.endTime})
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleAddFromCatalog()}
                  className="h-9 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm từ Danh mục Ca</span>
                </button>
              </div>
            )}

            <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-200 dark:divide-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40">
              {shiftTemplates.map((tpl, idx) => (
                <div key={tpl.id} className="p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400 tabular-nums">
                      Khung ca #{idx + 1}
                    </span>
                    {shiftTemplates.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveTemplate(idx)}
                        aria-label={`Xóa ${tpl.name}`}
                        className="h-7 px-2 rounded-md text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Xóa</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                        Tên ca
                      </label>
                      <input
                        type="text"
                        value={tpl.name}
                        onChange={(e) => handleUpdateTemplate(idx, { name: e.target.value })}
                        placeholder="Ca Sáng"
                        className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                        Giờ vào ca (24h)
                      </label>
                      <TimeInput24h
                        value={tpl.startTime}
                        onChange={(next) => handleUpdateTemplate(idx, { startTime: next })}
                        ariaLabel="Giờ vào ca"
                        className="w-full"
                        inputClassName="w-full h-9 pl-2.5 pr-8 text-xs font-mono tabular-nums bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                        Giờ tan ca (24h)
                      </label>
                      <TimeInput24h
                        value={tpl.endTime}
                        onChange={(next) => handleUpdateTemplate(idx, { endTime: next })}
                        ariaLabel="Giờ tan ca"
                        className="w-full"
                        inputClassName="w-full h-9 pl-2.5 pr-8 text-xs font-mono tabular-nums bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                        Mở Check-in sớm (phút)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={180}
                        value={tpl.earlyCheckInMinutes}
                        onChange={(e) =>
                          handleUpdateTemplate(idx, {
                            earlyCheckInMinutes: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                        Dung sai trễ (phút)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={180}
                        value={tpl.lateGraceMinutes}
                        onChange={(e) =>
                          handleUpdateTemplate(idx, {
                            lateGraceMinutes: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                        Định biên tối thiểu (người)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={tpl.minStaff ?? 1}
                        onChange={(e) =>
                          handleUpdateTemplate(idx, {
                            minStaff: Math.max(1, Math.min(50, Math.round(Number(e.target.value) || 1))),
                          })
                        }
                        className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Check-in Notice Pop-up Text */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
            <label className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Lưu ý điểm bán (hiển thị dạng pop-up bắt buộc đọc khi nhân viên nhấn Check-in)
            </label>
            <ClearableTextarea
              rows={4}
              value={checkInNotice}
              onChange={(e) => setCheckInNotice(e.target.value)}
              onClear={() => setCheckInNotice('')}
              clearButtonLabel="Xóa lưu ý điểm bán"
              placeholder="VD: Lấy chìa khóa tủ lạnh tại bảo vệ cổng B, giữ khu vực mặt tiền sạch sẽ, báo lại quản lý ngay nếu thiếu đá..."
              className="w-full p-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600"
            />
          </div>

          {/* Active toggle */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Trạng thái hoạt động của quầy
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Quầy tạm ngưng sẽ không hiển thị trong danh sách xếp ca mới.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              onClick={() => setIsActive((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 ${
                isActive ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-150 ${
                  isActive ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </form>

        <div className="px-5 py-3.5 pb-safe border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer touch-manipulation"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={(e) => void handleSubmit(e as unknown as React.FormEvent)}
            className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{saving ? 'Đang lưu...' : editingKiosk ? 'Lưu cập nhật quầy' : 'Tạo quầy mới'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
