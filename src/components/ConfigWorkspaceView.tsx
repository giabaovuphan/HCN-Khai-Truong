import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  History,
  RefreshCw,
  Search,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { TASK_VISUALS } from '../shared/taskVisuals';
import type {
  AppModuleId,
  Assignment,
  AuditLogEntry,
  AuditLogModule,
  AuditLogTargetType,
  AuditLogTimeframePreset,
  BackupPayload,
  JobTitleItem,
  JoinRequestItem,
  OpeningEvent,
  SessionCapabilities,
  StaffCodeConfig,
  StaffCodeConfigInput,
  TakeawayKiosk,
  TakeawayStore,
  TakeawayStorePayloadInput,
  UserProfile,
  UserRole,
} from '../shared/types';
import {
  canApproveGoogleLinkRole,
  canCreateStaffRole,
  inferAuditModuleFromAction,
  isFullAdminRole,
  normalizeUserRole,
} from '../lib/firestoreValidation';
import {
  auditActionLabel,
  auditModuleLabel,
  auditTargetTypeLabel,
} from '../utils/auditUtils';
import { AdminUsersView } from './AdminUsersView';
import { AuditHistoryTimeline } from './AuditHistoryTimeline';
import { ClearableInput } from './ClearableFields';
import { DemoAccountsManagerPanel } from './DemoAccountsManagerPanel';

export type ConfigSectionId = 'users' | 'approvals' | 'system';

interface ConfigWorkspaceViewProps {
  currentUser: UserProfile;
  sessionCapabilities: SessionCapabilities;
  users: UserProfile[];
  openings: OpeningEvent[];
  assignments: Assignment[];
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  jobTitles?: JobTitleItem[];
  joinRequests: JoinRequestItem[];
  auditLogs: AuditLogEntry[];
  auditTimeframe?: AuditLogTimeframePreset;
  onChangeAuditTimeframe?: (next: AuditLogTimeframePreset) => void;
  auditHasMore?: boolean;
  auditLoadingMore?: boolean;
  onLoadMoreAuditLogs?: () => Promise<void> | void;
  staffCodeConfig?: StaffCodeConfig;
  onUpdateStaffCodeConfig?: (input: Partial<StaffCodeConfigInput>) => Promise<void>;
  onBackfillStaffCodes?: () => Promise<number>;
  requestedSection?: ConfigSectionId | null;
  requestedSectionToken?: number;
  apiFetch?: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  isDemoMode?: boolean;
  onCreateUser: (data: {
    staffCode?: string;
    internalName: string;
    username: string;
    role: UserRole;
    canScheduleOpenings?: boolean;
    canGoOpening?: boolean;
    canViewCatalogs?: boolean;
    allowedWorkspaces?: AppModuleId[];
    defaultWorkspace?: AppModuleId;
    assignedStoreIds?: string[];
    assignedKioskIds?: string[];
    directManagerId?: string;
    phone: string;
    storeId?: string;
    department: string;
    jobTitleId?: string;
    jobTitleName?: string;
    linkedEmail?: string;
  }) => Promise<void>;
  onUpdateUser: (
    id: string,
    data: Partial<{
      staffCode: string;
      internalName: string;
      username: string;
      role: UserRole;
      canScheduleOpenings: boolean;
      canGoOpening: boolean;
      canViewCatalogs: boolean;
      allowedWorkspaces: AppModuleId[];
      defaultWorkspace: AppModuleId;
      assignedStoreIds: string[];
      assignedKioskIds: string[];
      directManagerId: string;
      phone: string;
      storeId: string;
      department: string;
      jobTitleId: string;
      jobTitleName: string;
      isActive: boolean;
      linkedEmail: string;
    }>
  ) => Promise<void>;
  onLinkGoogleAccount: (
    staffId: string,
    uid: string,
    email: string,
    assignedRole?: UserRole,
    canScheduleOpenings?: boolean,
    canGoOpening?: boolean,
    assignedKioskIds?: string[],
    assignedStoreIds?: string[],
    allowedWorkspaces?: AppModuleId[],
    defaultWorkspace?: AppModuleId,
    canViewCatalogs?: boolean
  ) => Promise<void>;
  onApproveAndCreateUser: (data: {
    uid: string;
    email: string;
    staffCode?: string;
    internalName: string;
    username: string;
    role: UserRole;
    canScheduleOpenings?: boolean;
    canGoOpening?: boolean;
    canViewCatalogs?: boolean;
    allowedWorkspaces?: AppModuleId[];
    defaultWorkspace?: AppModuleId;
    assignedStoreIds?: string[];
    assignedKioskIds?: string[];
    directManagerId?: string;
    storeId?: string;
    department: string;
    jobTitleId?: string;
    jobTitleName?: string;
    phone: string;
  }) => Promise<void>;
  onDismissJoinRequest: (uid: string) => Promise<void>;
  onSyncTeamAccess: () => Promise<void>;
  onDeleteUser: (id: string) => Promise<void>;
  onCreateStore: (payload: TakeawayStorePayloadInput) => Promise<void>;
  onUpdateStore: (id: string, payload: TakeawayStorePayloadInput) => Promise<void>;
  onToggleStoreActive: (id: string, isActive: boolean) => Promise<void>;
  onDeleteStore: (id: string) => Promise<void>;
  onExportBackup: () => BackupPayload;
  onImportBackup: (payload: BackupPayload) => Promise<void>;
  onRefreshAuditLogs?: (params?: {
    module?: AuditLogModule;
    targetType?: AuditLogTargetType;
    days?: number | 'all';
    limit?: number;
  }) => Promise<AuditLogEntry[]>;
}

type AuditModuleFilter = 'all' | AuditLogModule;
type AuditCategoryFilter = 'all' | AuditLogTargetType;

export const ConfigWorkspaceView: React.FC<ConfigWorkspaceViewProps> = ({
  currentUser,
  sessionCapabilities,
  users,
  openings,
  assignments,
  stores,
  kiosks,
  jobTitles = [],
  joinRequests,
  auditLogs,
  auditTimeframe = '90d',
  onChangeAuditTimeframe,
  auditHasMore = false,
  auditLoadingMore = false,
  onLoadMoreAuditLogs,
  staffCodeConfig,
  onUpdateStaffCodeConfig,
  onBackfillStaffCodes,
  requestedSection,
  requestedSectionToken,
  apiFetch,
  isDemoMode = false,
  onCreateUser,
  onUpdateUser,
  onLinkGoogleAccount,
  onApproveAndCreateUser,
  onDismissJoinRequest,
  onSyncTeamAccess,
  onDeleteUser,
  onCreateStore,
  onUpdateStore,
  onToggleStoreActive,
  onDeleteStore,
  onExportBackup,
  onImportBackup,
  onRefreshAuditLogs,
}) => {
  const actorRole = normalizeUserRole(sessionCapabilities.role || currentUser.role);
  const isFullAdmin = isFullAdminRole(actorRole);
  const canApproveGoogleLink = canApproveGoogleLinkRole(actorRole);
  const canCreateStaff = canCreateStaffRole(actorRole);

  const sections = useMemo(() => {
    const items: Array<{
      id: ConfigSectionId;
      label: string;
      icon: LucideIcon;
      badge?: number;
    }> = [];
    if (canCreateStaff) {
      items.push({ id: 'users', label: 'Người dùng', icon: TASK_VISUALS.cfg_users.icon });
    }
    if (canCreateStaff) {
      items.push({
        id: 'approvals',
        label: 'Duyệt Google & Nhật ký',
        icon: TASK_VISUALS.cfg_approvals.icon,
        badge: canApproveGoogleLink && joinRequests.length > 0 ? joinRequests.length : undefined,
      });
    }
    if (isFullAdmin) {
      items.push({ id: 'system', label: 'Hệ thống & Sao lưu', icon: TASK_VISUALS.cfg_system.icon });
    }
    return items;
  }, [canCreateStaff, canApproveGoogleLink, isFullAdmin, joinRequests.length]);

  const [activeSection, setActiveSection] = useState<ConfigSectionId>(() => {
    if (requestedSection && sections.some((s) => s.id === requestedSection)) {
      return requestedSection;
    }
    return sections[0]?.id || 'users';
  });
  const [auditSearch, setAuditSearch] = useState('');
  const [auditModule, setAuditModule] = useState<AuditModuleFilter>('all');
  const [auditCategory, setAuditCategory] = useState<AuditCategoryFilter>('all');
  const [refreshingAudit, setRefreshingAudit] = useState(false);

  useEffect(() => {
    if (requestedSection && sections.some((s) => s.id === requestedSection)) {
      setActiveSection(requestedSection);
    }
  }, [requestedSection, requestedSectionToken, sections]);

  useEffect(() => {
    if (!sections.some((s) => s.id === activeSection)) {
      setActiveSection(sections[0]?.id || 'users');
    }
  }, [sections, activeSection]);

  const targetFilterOptions = useMemo<Array<{ id: AuditCategoryFilter; label: string }>>(() => {
    const allOpts: Array<{ id: AuditCategoryFilter; label: string; mod?: AuditLogModule }> = [
      { id: 'all', label: 'Tất cả đối tượng' },
      { id: 'opening', label: 'Lịch khai trương', mod: 'opening' },
      { id: 'assignment', label: 'Phân công & Xác nhận', mod: 'opening' },
      { id: 'dayoff', label: 'Lịch off', mod: 'opening' },
      { id: 'kiosk', label: 'Quầy', mod: 'takeaway' },
      { id: 'kiosk_shift', label: 'Phân ca', mod: 'takeaway' },
      { id: 'attendance', label: 'Chấm công GPS', mod: 'takeaway' },
      { id: 'attendance_adjustment', label: 'Đề xuất bổ sung công', mod: 'takeaway' },
      { id: 'salary_advance', label: 'Đề xuất ứng lương', mod: 'takeaway' },
      { id: 'feedback', label: 'Phản hồi điểm bán', mod: 'takeaway' },
      { id: 'unit', label: 'Đơn vị', mod: 'catalog' },
      { id: 'shift_catalog', label: 'Ca làm việc', mod: 'catalog' },
      { id: 'job_title', label: 'Chức danh', mod: 'catalog' },
      { id: 'leave_type', label: 'Loại ngày nghỉ', mod: 'catalog' },
      { id: 'user', label: 'Nhân sự', mod: 'config' },
      { id: 'staff_code_config', label: 'Mã nhân sự', mod: 'config' },
      { id: 'google_request', label: 'Duyệt Google', mod: 'config' },
      { id: 'system', label: 'Hệ thống', mod: 'config' },
    ];
    if (auditModule === 'all') return allOpts;
    return allOpts.filter((o) => o.id === 'all' || o.mod === auditModule);
  }, [auditModule]);

  useEffect(() => {
    if (!targetFilterOptions.some((o) => o.id === auditCategory)) {
      setAuditCategory('all');
    }
  }, [targetFilterOptions, auditCategory]);

  const auditTimeframeDays: number | 'all' =
    auditTimeframe === 'all'
      ? 'all'
      : auditTimeframe === '365d'
      ? 365
      : auditTimeframe === '180d'
      ? 180
      : 90;

  const auditTimeframeLabel =
    auditTimeframe === 'all'
      ? 'toàn bộ lịch sử'
      : auditTimeframe === '365d'
      ? '1 năm gần nhất'
      : auditTimeframe === '180d'
      ? '180 ngày gần nhất'
      : '90 ngày gần nhất';

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    const cutoffMs =
      auditTimeframeDays === 'all' ? 0 : Date.now() - auditTimeframeDays * 86_400_000;
    return auditLogs.filter((entry) => {
      if (cutoffMs > 0 && entry.createdAt) {
        const entryMs = Date.parse(entry.createdAt);
        if (!Number.isNaN(entryMs) && entryMs < cutoffMs) {
          return false;
        }
      }
      const entryModule = entry.module || inferAuditModuleFromAction(entry.actionType);
      if (auditModule !== 'all' && entryModule !== auditModule) return false;
      if (auditCategory !== 'all' && entry.targetType !== auditCategory) return false;
      if (!q) return true;
      const changesMatch = (entry.changes || []).some(
        (c) =>
          c.label.toLowerCase().includes(q) ||
          c.before.toLowerCase().includes(q) ||
          c.after.toLowerCase().includes(q)
      );
      return (
        entry.actorName.toLowerCase().includes(q) ||
        entry.targetLabel.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        auditActionLabel(entry.actionType).toLowerCase().includes(q) ||
        auditModuleLabel(entryModule).toLowerCase().includes(q) ||
        auditTargetTypeLabel(entry.targetType).toLowerCase().includes(q) ||
        changesMatch
      );
    });
  }, [auditLogs, auditTimeframeDays, auditModule, auditCategory, auditSearch]);

  async function handleRefreshAuditLogs() {
    if (!onRefreshAuditLogs || refreshingAudit) return;
    setRefreshingAudit(true);
    try {
      await onRefreshAuditLogs({
        module: auditModule !== 'all' ? auditModule : undefined,
        targetType: auditCategory !== 'all' ? auditCategory : undefined,
        days: auditTimeframeDays,
        limit: 400,
      });
    } finally {
      setRefreshingAudit(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Config Workspace Internal Navigation Tabs */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-2 flex items-center gap-1 overflow-x-auto">
        {sections.map((sec) => {
          const Icon = sec.icon;
          const isActive = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              data-tour={`config-sec-${sec.id}`}
              onClick={() => setActiveSection(sec.id)}
              className={`min-h-[44px] sm:min-h-0 sm:h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 touch-manipulation ${
                isActive
                  ? 'bg-orange-600 text-white'
                  : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{sec.label}</span>
              {sec.badge !== undefined && sec.badge > 0 && (
                <span
                  className={`text-[11px] font-mono font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
                    isActive
                      ? 'bg-white text-orange-700'
                      : 'bg-orange-600 text-white'
                  }`}
                >
                  {sec.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Section 1: Người dùng */}
      {activeSection === 'users' && canCreateStaff && (
        <AdminUsersView
          currentUser={currentUser}
          users={users}
          openings={openings}
          assignments={assignments}
          stores={stores}
          kiosks={kiosks}
          jobTitles={jobTitles}
          joinRequests={joinRequests}
          staffCodeConfig={staffCodeConfig}
          configSectionMode="users"
          showStoreConfigButton={false}
          onGoToSection={(sec) => {
            if (sec === 'approvals' || sec === 'system') {
              setActiveSection(sec);
            }
          }}
          onUpdateStaffCodeConfig={onUpdateStaffCodeConfig}
          onBackfillStaffCodes={onBackfillStaffCodes}
          onCreateUser={onCreateUser}
          onUpdateUser={onUpdateUser}
          onLinkGoogleAccount={onLinkGoogleAccount}
          onApproveAndCreateUser={onApproveAndCreateUser}
          onDismissJoinRequest={onDismissJoinRequest}
          onSyncTeamAccess={onSyncTeamAccess}
          onDeleteUser={onDeleteUser}
          onCreateStore={onCreateStore}
          onUpdateStore={onUpdateStore}
          onToggleStoreActive={onToggleStoreActive}
          onDeleteStore={onDeleteStore}
          onExportBackup={onExportBackup}
          onImportBackup={onImportBackup}
        />
      )}

      {/* Section 2: Duyệt Google & Nhật ký thao tác */}
      {activeSection === 'approvals' && canCreateStaff && (
        <div className="space-y-4">
          {canApproveGoogleLink && (
            <AdminUsersView
              currentUser={currentUser}
              users={users}
              openings={openings}
              assignments={assignments}
              stores={stores}
              kiosks={kiosks}
              jobTitles={jobTitles}
              joinRequests={joinRequests}
              staffCodeConfig={staffCodeConfig}
              configSectionMode="approvals"
              hideHeader
              showStoreConfigButton={false}
              onUpdateStaffCodeConfig={onUpdateStaffCodeConfig}
              onBackfillStaffCodes={onBackfillStaffCodes}
              onCreateUser={onCreateUser}
              onUpdateUser={onUpdateUser}
              onLinkGoogleAccount={onLinkGoogleAccount}
              onApproveAndCreateUser={onApproveAndCreateUser}
              onDismissJoinRequest={onDismissJoinRequest}
              onSyncTeamAccess={onSyncTeamAccess}
              onDeleteUser={onDeleteUser}
              onCreateStore={onCreateStore}
              onUpdateStore={onUpdateStore}
              onToggleStoreActive={onToggleStoreActive}
              onDeleteStore={onDeleteStore}
              onExportBackup={onExportBackup}
              onImportBackup={onImportBackup}
            />
          )}

          {/* Immutable Audit Log Timeline */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      {isFullAdmin
                        ? 'Nhật ký thao tác toàn hệ thống'
                        : 'Nhật ký thao tác trong phạm vi quản lý'}
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
                      Lưu trữ vĩnh viễn (Firestore &amp; máy chủ) · {filteredAuditLogs.length} bản ghi ({auditTimeframeLabel})
                    </p>
                  </div>
                </div>

                {/* Tier 1: Module Filter */}
                <div
                  role="group"
                  aria-label="Lọc nhật ký theo phân hệ"
                  className="inline-flex items-center p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl overflow-x-auto max-w-full self-start lg:self-auto"
                >
                  {(
                    [
                      { id: 'all', label: 'Tất cả' },
                      { id: 'opening', label: 'Khai Trương' },
                      { id: 'takeaway', label: 'Công việc' },
                      { id: 'catalog', label: 'Danh mục' },
                      { id: 'config', label: 'Cấu hình' },
                    ] as const
                  ).map((mod) => (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => setAuditModule(mod.id)}
                      className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        auditModule === mod.id
                          ? 'bg-orange-600 text-white'
                          : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      {mod.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tier 2: Timeframe Presets + Target Filter + Search + Refresh */}
              <div className="flex flex-col lg:flex-row lg:items-center gap-2">
                {onChangeAuditTimeframe && (
                  <div
                    role="group"
                    aria-label="Chọn mốc thời gian hiển thị nhật ký"
                    className="inline-flex items-center p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl overflow-x-auto max-w-full self-start lg:self-auto shrink-0"
                  >
                    {(
                      [
                        { id: '90d', label: '90 ngày' },
                        { id: '180d', label: '180 ngày' },
                        { id: '365d', label: '1 năm' },
                        { id: 'all', label: 'Tất cả' },
                      ] as const
                    ).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={auditTimeframe === preset.id}
                        onClick={() => onChangeAuditTimeframe(preset.id)}
                        className={`h-8 px-2.5 rounded-lg text-xs font-medium tabular-nums transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          auditTimeframe === preset.id
                            ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
                            : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
                  <select
                    value={auditCategory}
                    onChange={(e) => setAuditCategory(e.target.value as AuditCategoryFilter)}
                    aria-label="Lọc nhật ký theo nhóm đối tượng"
                    className="h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-800 dark:text-zinc-100 focus:outline-none focus:border-orange-600 sm:w-48"
                  >
                    {targetFilterOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <ClearableInput
                      type="text"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      onClear={() => setAuditSearch('')}
                      clearButtonLabel="Xóa tìm kiếm nhật ký"
                      placeholder="Tìm người thao tác, điểm bán, nội dung cũ hoặc mới..."
                      className="w-full h-10 pl-8 pr-8 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                    />
                  </div>

                  {onRefreshAuditLogs && (
                    <button
                      type="button"
                      disabled={refreshingAudit}
                      onClick={() => void handleRefreshAuditLogs()}
                      className="h-10 px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 disabled:opacity-60 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${refreshingAudit ? 'animate-spin' : ''}`} />
                      <span>{refreshingAudit ? 'Đang tải...' : 'Làm mới'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <AuditHistoryTimeline
              logs={filteredAuditLogs}
              loading={refreshingAudit}
              showModuleLabel
              maxHeightClass="max-h-[540px]"
              emptyTitle="Chưa có nhật ký thao tác nào phù hợp"
              emptyDescription="Mọi hoạt động tạo/sửa/xác nhận ở Khai Trương, Công việc, Danh mục và Cấu hình đều được tự động lưu vĩnh viễn tại đây."
              hasActiveFilters={
                auditModule !== 'all' || auditCategory !== 'all' || auditSearch.trim().length > 0
              }
              onResetFilters={() => {
                setAuditModule('all');
                setAuditCategory('all');
                setAuditSearch('');
              }}
            />

            {(auditHasMore || (auditTimeframe !== 'all' && onChangeAuditTimeframe)) && (
              <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                  Hiển thị {filteredAuditLogs.length} bản ghi · Không giới hạn thời gian lưu
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {auditHasMore && onLoadMoreAuditLogs && (
                    <button
                      type="button"
                      disabled={auditLoadingMore}
                      onClick={() => void onLoadMoreAuditLogs()}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 disabled:opacity-60 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <History className={`w-3.5 h-3.5 ${auditLoadingMore ? 'animate-spin' : ''}`} />
                      <span>
                        {auditLoadingMore ? 'Đang tải thêm...' : 'Tải thêm nhật ký cũ hơn'}
                      </span>
                    </button>
                  )}
                  {!auditHasMore && auditTimeframe !== 'all' && onChangeAuditTimeframe && (
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAuditTimeframe(
                          auditTimeframe === '90d'
                            ? '180d'
                            : auditTimeframe === '180d'
                            ? '365d'
                            : 'all'
                        )
                      }
                      className="min-h-[40px] px-3.5 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      <span>
                        {auditTimeframe === '90d'
                          ? 'Mở rộng xem 180 ngày'
                          : auditTimeframe === '180d'
                          ? 'Mở rộng xem 1 năm'
                          : 'Xem toàn bộ lịch sử'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Section 3: Hệ thống & Sao lưu */}
      {activeSection === 'system' && isFullAdmin && (
        <div className="space-y-4">
          <DemoAccountsManagerPanel apiFetch={apiFetch} isDemoMode={isDemoMode} />
          <AdminUsersView
            currentUser={currentUser}
            users={users}
            openings={openings}
            assignments={assignments}
            stores={stores}
            kiosks={kiosks}
            jobTitles={jobTitles}
            joinRequests={joinRequests}
            configSectionMode="system"
            hideHeader
            showStoreConfigButton={false}
            onCreateUser={onCreateUser}
            onUpdateUser={onUpdateUser}
            onLinkGoogleAccount={onLinkGoogleAccount}
            onApproveAndCreateUser={onApproveAndCreateUser}
            onDismissJoinRequest={onDismissJoinRequest}
            onSyncTeamAccess={onSyncTeamAccess}
            onDeleteUser={onDeleteUser}
            onCreateStore={onCreateStore}
            onUpdateStore={onUpdateStore}
            onToggleStoreActive={onToggleStoreActive}
            onDeleteStore={onDeleteStore}
            onExportBackup={onExportBackup}
            onImportBackup={onImportBackup}
          />
        </div>
      )}
    </div>
  );
};
