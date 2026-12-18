import React, { useMemo, useState } from 'react';
import {
  AlarmClock,
  Briefcase,
  Building2,
  CalendarMinus,
  Check,
  Edit3,
  FolderKanban,
  Info,
  Loader2,
  Plus,
  Power,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  JobTitleItem,
  JobTitlePayloadInput,
  KioskChecklistTemplate,
  KioskChecklistTemplateInput,
  LeaveTypeItem,
  LeaveTypePayloadInput,
  ShiftCatalogItem,
  ShiftCatalogPayloadInput,
  TakeawayKiosk,
  TakeawayKioskPayloadInput,
  TakeawayStore,
  TakeawayStorePayloadInput,
  UserProfile,
} from '../shared/types';
import { ClearableInput, ClearableTextarea } from './ClearableFields';
import { TimeInput24h } from './DateTimeInputs';
import { UnitsManagerPanel } from './UnitsManagerPanel';

export type CatalogSubTab = 'units' | 'shifts' | 'job_titles' | 'leave_types';

interface CatalogWorkspaceViewProps {
  activeSubTab?: CatalogSubTab;
  onChangeSubTab?: (tab: CatalogSubTab) => void;
  canManageCatalogs: boolean;
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  users: UserProfile[];
  shiftCatalogs: ShiftCatalogItem[];
  jobTitles: JobTitleItem[];
  leaveTypes: LeaveTypeItem[];
  kioskChecklistTemplates?: KioskChecklistTemplate[];
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onCreateStore: (payload: TakeawayStorePayloadInput) => Promise<void>;
  onUpdateStore: (id: string, payload: TakeawayStorePayloadInput) => Promise<void>;
  onToggleStoreActive: (id: string, isActive: boolean) => Promise<void>;
  onDeleteStore: (id: string) => Promise<void>;
  onCreateKiosk: (payload: TakeawayKioskPayloadInput) => Promise<void>;
  onUpdateKiosk: (id: string, payload: TakeawayKioskPayloadInput) => Promise<void>;
  onToggleKioskActive: (id: string, isActive: boolean) => Promise<void>;
  onSaveChecklistTemplate?: (input: KioskChecklistTemplateInput) => Promise<void>;
  onCreateShiftCatalog: (payload: ShiftCatalogPayloadInput) => Promise<void>;
  onUpdateShiftCatalog: (id: string, payload: ShiftCatalogPayloadInput) => Promise<void>;
  onToggleShiftCatalogActive: (id: string, isActive: boolean) => Promise<void>;
  onDeleteShiftCatalog: (id: string) => Promise<void>;
  onCreateJobTitle: (payload: JobTitlePayloadInput) => Promise<void>;
  onUpdateJobTitle: (id: string, payload: JobTitlePayloadInput) => Promise<void>;
  onToggleJobTitleActive: (id: string, isActive: boolean) => Promise<void>;
  onDeleteJobTitle: (id: string) => Promise<void>;
  onCreateLeaveType: (payload: LeaveTypePayloadInput) => Promise<void>;
  onUpdateLeaveType: (id: string, payload: LeaveTypePayloadInput) => Promise<void>;
  onToggleLeaveTypeActive: (id: string, isActive: boolean) => Promise<void>;
  onDeleteLeaveType: (id: string) => Promise<void>;
}

type StatusFilter = 'all' | 'active' | 'inactive';

export const CatalogWorkspaceView: React.FC<CatalogWorkspaceViewProps> = ({
  activeSubTab,
  onChangeSubTab,
  canManageCatalogs,
  stores,
  kiosks,
  users,
  shiftCatalogs,
  jobTitles,
  leaveTypes,
  kioskChecklistTemplates = [],
  apiFetch,
  onCreateStore,
  onUpdateStore,
  onToggleStoreActive,
  onDeleteStore,
  onCreateKiosk,
  onUpdateKiosk,
  onToggleKioskActive,
  onSaveChecklistTemplate,
  onCreateShiftCatalog,
  onUpdateShiftCatalog,
  onToggleShiftCatalogActive,
  onDeleteShiftCatalog,
  onCreateJobTitle,
  onUpdateJobTitle,
  onToggleJobTitleActive,
  onDeleteJobTitle,
  onCreateLeaveType,
  onUpdateLeaveType,
  onToggleLeaveTypeActive,
  onDeleteLeaveType,
}) => {
  const [localSubTab, setLocalSubTab] = useState<CatalogSubTab>('units');
  const currentTab: CatalogSubTab = activeSubTab || localSubTab;

  function selectTab(nextTab: CatalogSubTab) {
    setLocalSubTab(nextTab);
    onChangeSubTab?.(nextTab);
  }

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
      {/* Header */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900/60 flex items-center justify-center text-orange-700 dark:text-orange-400 shrink-0">
            <FolderKanban className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 truncate">
              Danh mục vận hành
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
              {stores.length} Đơn vị · {kiosks.length} Quầy · {shiftCatalogs.length} Ca làm việc ·{' '}
              {jobTitles.length} Chức danh · {leaveTypes.length} Loại ngày nghỉ
            </p>
          </div>
        </div>

        {/* Sub-tab Segmented Bar */}
        <div
          role="tablist"
          aria-label="Phân mục Danh mục"
          className="inline-flex items-center p-1 bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-x-auto max-w-full"
        >
          {(
            [
              { id: 'units', label: 'Đơn vị', icon: Building2 },
              { id: 'shifts', label: 'Ca làm việc', icon: AlarmClock },
              { id: 'job_titles', label: 'Chức danh', icon: Briefcase },
              { id: 'leave_types', label: 'Loại ngày nghỉ', icon: CalendarMinus },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = currentTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectTab(tab.id)}
                className={`min-h-[40px] sm:min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {!canManageCatalogs && (
        <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-start gap-2.5 text-xs text-zinc-700 dark:text-zinc-300">
          <Info className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
          <span>
            Bạn đang xem Danh mục ở chế độ <strong className="font-semibold">Chỉ xem</strong>. Chỉ Quản trị viên hoặc Quản lý chuỗi mới có quyền thêm, sửa, bật/tắt hoặc xóa dữ liệu danh mục.
          </span>
        </div>
      )}

      {currentTab === 'units' && (
        <UnitsManagerPanel
          stores={stores}
          kiosks={kiosks}
          users={users}
          shiftCatalogs={shiftCatalogs}
          kioskChecklistTemplates={kioskChecklistTemplates}
          canManage={canManageCatalogs}
          canCreateUnit={canManageCatalogs}
          canDeleteUnit={canManageCatalogs}
          apiFetch={apiFetch}
          onCreateStore={onCreateStore}
          onUpdateStore={onUpdateStore}
          onToggleStoreActive={onToggleStoreActive}
          onDeleteStore={onDeleteStore}
          onCreateKiosk={onCreateKiosk}
          onUpdateKiosk={onUpdateKiosk}
          onToggleKioskActive={onToggleKioskActive}
          onSaveChecklistTemplate={onSaveChecklistTemplate}
        />
      )}

      {currentTab === 'shifts' && (
        <ShiftCatalogsPanel
          items={shiftCatalogs}
          canManage={canManageCatalogs}
          onCreate={onCreateShiftCatalog}
          onUpdate={onUpdateShiftCatalog}
          onToggleActive={onToggleShiftCatalogActive}
          onDelete={onDeleteShiftCatalog}
        />
      )}

      {currentTab === 'job_titles' && (
        <JobTitlesPanel
          items={jobTitles}
          users={users}
          canManage={canManageCatalogs}
          onCreate={onCreateJobTitle}
          onUpdate={onUpdateJobTitle}
          onToggleActive={onToggleJobTitleActive}
          onDelete={onDeleteJobTitle}
        />
      )}

      {currentTab === 'leave_types' && (
        <LeaveTypesPanel
          items={leaveTypes}
          canManage={canManageCatalogs}
          onCreate={onCreateLeaveType}
          onUpdate={onUpdateLeaveType}
          onToggleActive={onToggleLeaveTypeActive}
          onDelete={onDeleteLeaveType}
        />
      )}
    </div>
  );
};

// --- SHIFT CATALOGS PANEL ---

const ShiftCatalogsPanel: React.FC<{
  items: ShiftCatalogItem[];
  canManage: boolean;
  onCreate: (payload: ShiftCatalogPayloadInput) => Promise<void>;
  onUpdate: (id: string, payload: ShiftCatalogPayloadInput) => Promise<void>;
  onToggleActive: (id: string, isActive: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}> = ({ items, canManage, onCreate, onUpdate, onToggleActive, onDelete }) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [startTime, setStartTime] = useState('06:30');
  const [endTime, setEndTime] = useState('11:30');
  const [earlyCheckInMinutes, setEarlyCheckInMinutes] = useState(30);
  const [lateGraceMinutes, setLateGraceMinutes] = useState(10);
  const [notes, setNotes] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter === 'active' && !item.isActive) return false;
      if (statusFilter === 'inactive' && item.isActive) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q) ||
        `${item.startTime}-${item.endTime}`.includes(q)
      );
    });
  }, [items, statusFilter, searchTerm]);

  function openCreate() {
    setEditingId(null);
    setCode('');
    setName('');
    setStartTime('06:30');
    setEndTime('11:30');
    setEarlyCheckInMinutes(30);
    setLateGraceMinutes(10);
    setNotes('');
    setIsActive(true);
    setErrorMsg(null);
    setConfirmDeleteId(null);
    setShowForm(true);
  }

  function openEdit(item: ShiftCatalogItem) {
    setEditingId(item.id);
    setCode(item.code);
    setName(item.name);
    setStartTime(item.startTime);
    setEndTime(item.endTime);
    setEarlyCheckInMinutes(item.earlyCheckInMinutes);
    setLateGraceMinutes(item.lateGraceMinutes);
    setNotes(item.notes);
    setIsActive(item.isActive);
    setErrorMsg(null);
    setConfirmDeleteId(null);
    setShowForm(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      const payload: ShiftCatalogPayloadInput = {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        startTime,
        endTime,
        earlyCheckInMinutes,
        lateGraceMinutes,
        notes: notes.trim(),
        isActive,
      };
      if (editingId) {
        await onUpdate(editingId, payload);
      } else {
        await onCreate(payload);
      }
      setShowForm(false);
      setEditingId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu Ca làm việc.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(item: ShiftCatalogItem) {
    setErrorMsg(null);
    setBusyId(item.id);
    try {
      await onToggleActive(item.id, !item.isActive);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đổi trạng thái Ca làm việc.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    setErrorMsg(null);
    setBusyId(id);
    try {
      await onDelete(id);
      setConfirmDeleteId(null);
      if (editingId === id) {
        setShowForm(false);
        setEditingId(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xóa Ca làm việc.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900/60 flex items-center justify-center text-orange-700 dark:text-orange-400 shrink-0">
            <AlarmClock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Ca làm việc
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
              {items.length} khung ca mẫu · {items.filter((i) => i.isActive).length} đang bật · Dùng nhanh khi cấu hình Đơn vị & Phân ca
            </p>
          </div>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => (showForm && !editingId ? setShowForm(false) : openCreate())}
            className="min-h-[44px] sm:min-h-0 sm:h-10 px-4 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm Ca làm việc</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {showForm && canManage && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-zinc-900 border border-orange-300 dark:border-orange-500/50 rounded-2xl p-4 sm:p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              {editingId ? 'Chỉnh sửa Ca làm việc' : 'Thêm Ca làm việc mới'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
                setErrorMsg(null);
              }}
              aria-label="Đóng biểu mẫu Ca làm việc"
              className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Mã ca
              </label>
              <ClearableInput
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onClear={() => setCode('')}
                clearButtonLabel="Xóa mã ca"
                placeholder="VD: CA-S"
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono uppercase text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Tên Ca làm việc <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <ClearableInput
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                onClear={() => setName('')}
                clearButtonLabel="Xóa tên ca"
                placeholder="VD: Ca Sáng"
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Giờ vào ca (24h) <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <TimeInput24h
                required
                value={startTime}
                onChange={(next) => setStartTime(next)}
                ariaLabel="Giờ vào ca"
                className="w-full"
                inputClassName="w-full h-10 pl-3 pr-9 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono tabular-nums text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Giờ tan ca (24h) <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <TimeInput24h
                required
                value={endTime}
                onChange={(next) => setEndTime(next)}
                ariaLabel="Giờ tan ca"
                className="w-full"
                inputClassName="w-full h-10 pl-3 pr-9 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono tabular-nums text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Check-in sớm (phút)
              </label>
              <input
                type="number"
                min={0}
                max={180}
                value={earlyCheckInMinutes}
                onChange={(e) => setEarlyCheckInMinutes(Math.max(0, Math.min(180, Number(e.target.value) || 0)))}
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono tabular-nums text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Dung sai trễ (phút)
              </label>
              <input
                type="number"
                min={0}
                max={180}
                value={lateGraceMinutes}
                onChange={(e) => setLateGraceMinutes(Math.max(0, Math.min(180, Number(e.target.value) || 0)))}
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono tabular-nums text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Ghi chú
              </label>
              <ClearableInput
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                onClear={() => setNotes('')}
                clearButtonLabel="Xóa ghi chú"
                placeholder="Mô tả ngắn quy định khung ca..."
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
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
                  setEditingId(null);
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
                <span>{editingId ? 'Lưu cập nhật' : 'Tạo Ca làm việc'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div
          role="group"
          aria-label="Lọc trạng thái Ca làm việc"
          className="inline-flex items-center p-1 bg-zinc-200/80 dark:bg-zinc-800 rounded-xl overflow-x-auto max-w-full"
        >
          {(
            [
              { id: 'all', label: `Tất cả (${items.length})` },
              { id: 'active', label: `Đang bật (${items.filter((i) => i.isActive).length})` },
              { id: 'inactive', label: `Tạm tắt (${items.filter((i) => !i.isActive).length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[38px] sm:min-h-0 sm:h-8 px-3 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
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
            clearButtonLabel="Xóa tìm kiếm ca làm việc"
            placeholder="Tìm theo mã, tên hoặc khung giờ..."
            className="w-full h-10 pl-8 pr-8 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-white dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-700 space-y-2">
          <AlarmClock className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
            {items.length === 0 ? 'Chưa có Ca làm việc nào trong danh mục' : 'Không tìm thấy Ca làm việc phù hợp'}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Tạo các khung ca chuẩn (VD: Ca Sáng 06:30–11:30, Ca Chiều 14:00–19:00) để chọn nhanh khi thiết lập Quầy và Phân ca.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          {filtered.map((item) => {
            const isBusy = busyId === item.id;
            const isConfirmDelete = confirmDeleteId === item.id;
            return (
              <div
                key={item.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  !item.isActive ? 'opacity-70 bg-zinc-50/60 dark:bg-zinc-950/30' : ''
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    {item.code && (
                      <span className="font-mono text-xs font-bold text-orange-700 dark:text-orange-400">
                        {item.code}
                      </span>
                    )}
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {item.name}
                    </span>
                    <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">·</span>
                    <span className="font-mono text-xs font-semibold tabular-nums text-zinc-800 dark:text-zinc-200">
                      {item.startTime} – {item.endTime}
                    </span>
                    <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">·</span>
                    <span
                      className={`text-xs font-medium ${
                        item.isActive
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {item.isActive ? 'Đang bật' : 'Tạm tắt'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                    <span>Check-in sớm {item.earlyCheckInMinutes} phút</span>
                    <span aria-hidden="true">·</span>
                    <span>Trễ cho phép {item.lateGraceMinutes} phút</span>
                    {item.notes && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans truncate max-w-md">{item.notes}</span>
                      </>
                    )}
                  </div>
                </div>

                {canManage && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isConfirmDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(item.id)}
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
                          onClick={() => openEdit(item)}
                          className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggle(item)}
                          className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{item.isActive ? 'Tắt' : 'Bật'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setErrorMsg(null);
                            setConfirmDeleteId(item.id);
                          }}
                          aria-label={`Xóa ca ${item.name}`}
                          className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:h-9 sm:w-9 rounded-xl border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 dark:text-red-400 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// --- JOB TITLES PANEL ---

const JobTitlesPanel: React.FC<{
  items: JobTitleItem[];
  users: UserProfile[];
  canManage: boolean;
  onCreate: (payload: JobTitlePayloadInput) => Promise<void>;
  onUpdate: (id: string, payload: JobTitlePayloadInput) => Promise<void>;
  onToggleActive: (id: string, isActive: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}> = ({ items, users, canManage, onCreate, onUpdate, onToggleActive, onDelete }) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const staffCountByJobTitle = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of users) {
      if (u.jobTitleId) {
        map.set(u.jobTitleId, (map.get(u.jobTitleId) || 0) + 1);
      }
    }
    return map;
  }, [users]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter === 'active' && !item.isActive) return false;
      if (statusFilter === 'inactive' && item.isActive) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q)
      );
    });
  }, [items, statusFilter, searchTerm]);

  function openCreate() {
    setEditingId(null);
    setCode('');
    setName('');
    setNotes('');
    setIsActive(true);
    setErrorMsg(null);
    setConfirmDeleteId(null);
    setShowForm(true);
  }

  function openEdit(item: JobTitleItem) {
    setEditingId(item.id);
    setCode(item.code);
    setName(item.name);
    setNotes(item.notes);
    setIsActive(item.isActive);
    setErrorMsg(null);
    setConfirmDeleteId(null);
    setShowForm(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      const payload: JobTitlePayloadInput = {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        notes: notes.trim(),
        isActive,
      };
      if (editingId) {
        await onUpdate(editingId, payload);
      } else {
        await onCreate(payload);
      }
      setShowForm(false);
      setEditingId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu Chức danh.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(item: JobTitleItem) {
    setErrorMsg(null);
    setBusyId(item.id);
    try {
      await onToggleActive(item.id, !item.isActive);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đổi trạng thái Chức danh.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    setErrorMsg(null);
    setBusyId(id);
    try {
      await onDelete(id);
      setConfirmDeleteId(null);
      if (editingId === id) {
        setShowForm(false);
        setEditingId(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xóa Chức danh.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900/60 flex items-center justify-center text-orange-700 dark:text-orange-400 shrink-0">
            <Briefcase className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Chức danh
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
              {items.length} chức danh · {items.filter((i) => i.isActive).length} đang bật · Dùng trong Hồ sơ & Quản lý nhân sự
            </p>
          </div>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => (showForm && !editingId ? setShowForm(false) : openCreate())}
            className="min-h-[44px] sm:min-h-0 sm:h-10 px-4 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm Chức danh</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {showForm && canManage && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-zinc-900 border border-orange-300 dark:border-orange-500/50 rounded-2xl p-4 sm:p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              {editingId ? 'Chỉnh sửa Chức danh' : 'Thêm Chức danh mới'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
                setErrorMsg(null);
              }}
              aria-label="Đóng biểu mẫu Chức danh"
              className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Mã chức danh
              </label>
              <ClearableInput
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onClear={() => setCode('')}
                clearButtonLabel="Xóa mã chức danh"
                placeholder="VD: BARISTA / LEADER"
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono uppercase text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Tên Chức danh <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <ClearableInput
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                onClear={() => setName('')}
                clearButtonLabel="Xóa tên chức danh"
                placeholder="VD: Pha chế chính / Trưởng ca / Thu ngân"
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Ghi chú mô tả công việc
            </label>
            <ClearableTextarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onClear={() => setNotes('')}
              clearButtonLabel="Xóa ghi chú chức danh"
              placeholder="Ghi chú trách nhiệm hoặc lưu ý cho chức danh..."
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
                  setEditingId(null);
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
                <span>{editingId ? 'Lưu cập nhật' : 'Tạo Chức danh'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div
          role="group"
          aria-label="Lọc trạng thái Chức danh"
          className="inline-flex items-center p-1 bg-zinc-200/80 dark:bg-zinc-800 rounded-xl overflow-x-auto max-w-full"
        >
          {(
            [
              { id: 'all', label: `Tất cả (${items.length})` },
              { id: 'active', label: `Đang bật (${items.filter((i) => i.isActive).length})` },
              { id: 'inactive', label: `Tạm tắt (${items.filter((i) => !i.isActive).length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[38px] sm:min-h-0 sm:h-8 px-3 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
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
            clearButtonLabel="Xóa tìm kiếm chức danh"
            placeholder="Tìm theo mã, tên chức danh..."
            className="w-full h-10 pl-8 pr-8 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-white dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-700 space-y-2">
          <Briefcase className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
            {items.length === 0 ? 'Chưa có Chức danh nào trong danh mục' : 'Không tìm thấy Chức danh phù hợp'}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Thêm Chức danh (Pha chế, Thu ngân, Trưởng ca, Kỹ thuật khai trương...) để gán vào hồ sơ nhân sự.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          {filtered.map((item) => {
            const count = staffCountByJobTitle.get(item.id) || 0;
            const isBusy = busyId === item.id;
            const isConfirmDelete = confirmDeleteId === item.id;
            return (
              <div
                key={item.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  !item.isActive ? 'opacity-70 bg-zinc-50/60 dark:bg-zinc-950/30' : ''
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    {item.code && (
                      <span className="font-mono text-xs font-bold text-orange-700 dark:text-orange-400">
                        {item.code}
                      </span>
                    )}
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {item.name}
                    </span>
                    <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">·</span>
                    <span
                      className={`text-xs font-medium ${
                        item.isActive
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {item.isActive ? 'Đang bật' : 'Tạm tắt'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="font-mono tabular-nums">{count} nhân sự đang gán</span>
                    {item.notes && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-md">{item.notes}</span>
                      </>
                    )}
                  </div>
                </div>

                {canManage && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isConfirmDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(item.id)}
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
                          onClick={() => openEdit(item)}
                          className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggle(item)}
                          className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{item.isActive ? 'Tắt' : 'Bật'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setErrorMsg(null);
                            setConfirmDeleteId(item.id);
                          }}
                          aria-label={`Xóa chức danh ${item.name}`}
                          className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:h-9 sm:w-9 rounded-xl border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 dark:text-red-400 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// --- LEAVE TYPES PANEL ---

const LeaveTypesPanel: React.FC<{
  items: LeaveTypeItem[];
  canManage: boolean;
  onCreate: (payload: LeaveTypePayloadInput) => Promise<void>;
  onUpdate: (id: string, payload: LeaveTypePayloadInput) => Promise<void>;
  onToggleActive: (id: string, isActive: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}> = ({ items, canManage, onCreate, onUpdate, onToggleActive, onDelete }) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [isPaid, setIsPaid] = useState(false);
  const [notes, setNotes] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter === 'active' && !item.isActive) return false;
      if (statusFilter === 'inactive' && item.isActive) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q)
      );
    });
  }, [items, statusFilter, searchTerm]);

  function openCreate() {
    setEditingId(null);
    setCode('');
    setName('');
    setIsPaid(false);
    setNotes('');
    setIsActive(true);
    setErrorMsg(null);
    setConfirmDeleteId(null);
    setShowForm(true);
  }

  function openEdit(item: LeaveTypeItem) {
    setEditingId(item.id);
    setCode(item.code);
    setName(item.name);
    setIsPaid(Boolean(item.isPaid));
    setNotes(item.notes);
    setIsActive(item.isActive);
    setErrorMsg(null);
    setConfirmDeleteId(null);
    setShowForm(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      const payload: LeaveTypePayloadInput = {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        isPaid,
        notes: notes.trim(),
        isActive,
      };
      if (editingId) {
        await onUpdate(editingId, payload);
      } else {
        await onCreate(payload);
      }
      setShowForm(false);
      setEditingId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu Loại ngày nghỉ.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(item: LeaveTypeItem) {
    setErrorMsg(null);
    setBusyId(item.id);
    try {
      await onToggleActive(item.id, !item.isActive);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đổi trạng thái Loại ngày nghỉ.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    setErrorMsg(null);
    setBusyId(id);
    try {
      await onDelete(id);
      setConfirmDeleteId(null);
      if (editingId === id) {
        setShowForm(false);
        setEditingId(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xóa Loại ngày nghỉ.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900/60 flex items-center justify-center text-orange-700 dark:text-orange-400 shrink-0">
            <CalendarMinus className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Loại ngày nghỉ
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
              {items.length} loại nghỉ · {items.filter((i) => i.isActive).length} đang bật · Dùng khi nhân sự Báo lịch off
            </p>
          </div>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => (showForm && !editingId ? setShowForm(false) : openCreate())}
            className="min-h-[44px] sm:min-h-0 sm:h-10 px-4 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm Loại ngày nghỉ</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {showForm && canManage && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-zinc-900 border border-orange-300 dark:border-orange-500/50 rounded-2xl p-4 sm:p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              {editingId ? 'Chỉnh sửa Loại ngày nghỉ' : 'Thêm Loại ngày nghỉ mới'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
                setErrorMsg(null);
              }}
              aria-label="Đóng biểu mẫu Loại ngày nghỉ"
              className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Mã loại
              </label>
              <ClearableInput
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onClear={() => setCode('')}
                clearButtonLabel="Xóa mã loại ngày nghỉ"
                placeholder="VD: PN / KP / OB"
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm font-mono uppercase text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Tên Loại ngày nghỉ <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <ClearableInput
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                onClear={() => setName('')}
                clearButtonLabel="Xóa tên loại ngày nghỉ"
                placeholder="VD: Nghỉ phép năm / Nghỉ không lương / Nghỉ ốm"
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Ghi chú quy định
            </label>
            <ClearableTextarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onClear={() => setNotes('')}
              clearButtonLabel="Xóa ghi chú loại ngày nghỉ"
              placeholder="Ghi chú điều kiện áp dụng hoặc giấy tờ kèm theo..."
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPaid}
                  onChange={(e) => setIsPaid(e.target.checked)}
                  className="w-4 h-4 rounded accent-orange-600"
                />
                <span>Có hưởng lương</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 rounded accent-orange-600"
                />
                <span>Đang hoạt động</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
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
                <span>{editingId ? 'Lưu cập nhật' : 'Tạo Loại ngày nghỉ'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div
          role="group"
          aria-label="Lọc trạng thái Loại ngày nghỉ"
          className="inline-flex items-center p-1 bg-zinc-200/80 dark:bg-zinc-800 rounded-xl overflow-x-auto max-w-full"
        >
          {(
            [
              { id: 'all', label: `Tất cả (${items.length})` },
              { id: 'active', label: `Đang bật (${items.filter((i) => i.isActive).length})` },
              { id: 'inactive', label: `Tạm tắt (${items.filter((i) => !i.isActive).length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[38px] sm:min-h-0 sm:h-8 px-3 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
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
            clearButtonLabel="Xóa tìm kiếm loại ngày nghỉ"
            placeholder="Tìm theo mã, tên loại nghỉ..."
            className="w-full h-10 pl-8 pr-8 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-white dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-700 space-y-2">
          <CalendarMinus className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
            {items.length === 0 ? 'Chưa có Loại ngày nghỉ nào trong danh mục' : 'Không tìm thấy Loại ngày nghỉ phù hợp'}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Thêm các Loại ngày nghỉ (Nghỉ phép năm, Nghỉ việc riêng, Nghỉ ốm...) để chọn khi báo lịch off.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          {filtered.map((item) => {
            const isBusy = busyId === item.id;
            const isConfirmDelete = confirmDeleteId === item.id;
            return (
              <div
                key={item.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  !item.isActive ? 'opacity-70 bg-zinc-50/60 dark:bg-zinc-950/30' : ''
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    {item.code && (
                      <span className="font-mono text-xs font-bold text-orange-700 dark:text-orange-400">
                        {item.code}
                      </span>
                    )}
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {item.name}
                    </span>
                    <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">·</span>
                    <span
                      className={`text-xs font-medium ${
                        item.isPaid
                          ? 'text-blue-700 dark:text-blue-400'
                          : 'text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {item.isPaid ? 'Có lương' : 'Không lương'}
                    </span>
                    <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">·</span>
                    <span
                      className={`text-xs font-medium ${
                        item.isActive
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {item.isActive ? 'Đang bật' : 'Tạm tắt'}
                    </span>
                  </div>

                  {item.notes && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">
                      {item.notes}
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
                          onClick={() => void handleDelete(item.id)}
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
                          onClick={() => openEdit(item)}
                          className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggle(item)}
                          className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{item.isActive ? 'Tắt' : 'Bật'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setErrorMsg(null);
                            setConfirmDeleteId(item.id);
                          }}
                          aria-label={`Xóa loại ngày nghỉ ${item.name}`}
                          className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:h-9 sm:w-9 rounded-xl border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 dark:text-red-400 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
