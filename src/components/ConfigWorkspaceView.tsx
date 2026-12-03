import React, { useEffect, useMemo, useState } from 'react';
import {
  BellOff,
  BellRing,
  BookOpen,
  Building2,
  CalendarClock,
  Check,
  Compass,
  Copy,
  Database,
  History,
  LayoutGrid,
  MessageSquareMore,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Share,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Users,
  Vibrate,
  Volume2,
} from 'lucide-react';
import type {
  AppModuleId,
  Assignment,
  AuditLogEntry,
  AuditLogModule,
  AuditLogTargetType,
  BackupPayload,
  JoinRequestItem,
  OpeningEvent,
  SessionCapabilities,
  TakeawayKiosk,
  TakeawayStore,
  TakeawayStorePayloadInput,
  ThemePreference,
  UserProfile,
  UserRole,
} from '../shared/types';
import { APP_VERSION_DISPLAY_TAG } from '../shared/appVersion';
import {
  APP_MODULES,
  canApproveGoogleLinkRole,
  canCreateStaffRole,
  inferAuditModuleFromAction,
  normalizeUserRole,
  resolveAllowedWorkspaces,
  resolveDefaultWorkspace,
} from '../lib/firestoreValidation';
import { forceRefreshPwaApplication } from '../lib/pwaCacheReset';
import { unlockNotificationAudio, useDeviceNotificationPrefs } from '../utils/notificationSound';
import {
  auditActionLabel,
  auditModuleLabel,
  auditTargetTypeLabel,
} from '../utils/auditUtils';
import { AdminUsersView } from './AdminUsersView';
import { AuditHistoryTimeline } from './AuditHistoryTimeline';
import { ClearableInput } from './ClearableFields';
import type { PushNotificationControls } from './NotificationsView';
import { UnitsManagerPanel } from './UnitsManagerPanel';

export type ConfigSectionId = 'users' | 'units' | 'approvals' | 'system' | 'preferences';

interface ConfigWorkspaceViewProps {
  currentUser: UserProfile;
  sessionCapabilities: SessionCapabilities;
  users: UserProfile[];
  openings: OpeningEvent[];
  assignments: Assignment[];
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  joinRequests: JoinRequestItem[];
  auditLogs: AuditLogEntry[];
  pushState: PushNotificationControls;
  themePreference: ThemePreference;
  effectiveTheme: 'light' | 'dark';
  onChangeTheme: (next: ThemePreference) => void;
  onboardingSeenAt: string | null;
  onboardingRoleLabel: string;
  onReplayOnboardingTips: () => void;
  onOpenUserGuide?: () => void;
  onTestSoundAndPopup: () => Promise<void> | void;
  onUpdateSelfDefaultWorkspace: (workspace: AppModuleId) => Promise<void>;
  onCreateUser: (data: {
    internalName: string;
    username: string;
    role: UserRole;
    canScheduleOpenings?: boolean;
    canGoOpening?: boolean;
    allowedWorkspaces?: AppModuleId[];
    defaultWorkspace?: AppModuleId;
    assignedStoreIds?: string[];
    assignedKioskIds?: string[];
    phone: string;
    storeId?: string;
    department: string;
    linkedEmail?: string;
  }) => Promise<void>;
  onUpdateUser: (
    id: string,
    data: Partial<{
      internalName: string;
      username: string;
      role: UserRole;
      canScheduleOpenings: boolean;
      canGoOpening: boolean;
      allowedWorkspaces: AppModuleId[];
      defaultWorkspace: AppModuleId;
      assignedStoreIds: string[];
      assignedKioskIds: string[];
      phone: string;
      storeId: string;
      department: string;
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
    defaultWorkspace?: AppModuleId
  ) => Promise<void>;
  onApproveAndCreateUser: (data: {
    uid: string;
    email: string;
    internalName: string;
    username: string;
    role: UserRole;
    canScheduleOpenings?: boolean;
    canGoOpening?: boolean;
    allowedWorkspaces?: AppModuleId[];
    defaultWorkspace?: AppModuleId;
    assignedStoreIds?: string[];
    assignedKioskIds?: string[];
    storeId?: string;
    department: string;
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
  joinRequests,
  auditLogs,
  pushState,
  themePreference,
  effectiveTheme,
  onChangeTheme,
  onboardingSeenAt,
  onboardingRoleLabel,
  onReplayOnboardingTips,
  onOpenUserGuide,
  onTestSoundAndPopup,
  onUpdateSelfDefaultWorkspace,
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
  const actorRole = normalizeUserRole(currentUser.role);
  const isAdmin = canApproveGoogleLinkRole(actorRole);
  const canCreateStaff = canCreateStaffRole(actorRole);
  const canConfigureUnits = Boolean(
    isAdmin || actorRole === 'chain_manager' || sessionCapabilities.canManageTakeawayChain
  );

  const allowedWorkspaces = useMemo(
    () => resolveAllowedWorkspaces(sessionCapabilities.allowedWorkspaces),
    [sessionCapabilities.allowedWorkspaces]
  );
  const activeDefaultWorkspace = useMemo(
    () => resolveDefaultWorkspace(sessionCapabilities.defaultWorkspace, allowedWorkspaces),
    [sessionCapabilities.defaultWorkspace, allowedWorkspaces]
  );

  const sections = useMemo(() => {
    const items: Array<{
      id: ConfigSectionId;
      label: string;
      icon: typeof Users;
      badge?: number;
    }> = [];
    if (canCreateStaff) {
      items.push({ id: 'users', label: 'Người dùng', icon: Users });
    }
    if (canConfigureUnits) {
      items.push({ id: 'units', label: 'Đơn vị', icon: Building2 });
    }
    if (canCreateStaff) {
      items.push({
        id: 'approvals',
        label: 'Duyệt Google & Nhật ký',
        icon: History,
        badge: isAdmin && joinRequests.length > 0 ? joinRequests.length : undefined,
      });
    }
    if (isAdmin) {
      items.push({ id: 'system', label: 'Hệ thống & Sao lưu', icon: Database });
    }
    items.push({ id: 'preferences', label: 'Thông báo & Giao diện', icon: SlidersHorizontal });
    return items;
  }, [canCreateStaff, canConfigureUnits, isAdmin, joinRequests.length]);

  const [activeSection, setActiveSection] = useState<ConfigSectionId>(() =>
    canCreateStaff ? 'users' : 'preferences'
  );
  const [auditSearch, setAuditSearch] = useState('');
  const [auditModule, setAuditModule] = useState<AuditModuleFilter>('all');
  const [auditCategory, setAuditCategory] = useState<AuditCategoryFilter>('all');
  const [refreshingAudit, setRefreshingAudit] = useState(false);
  const [savingDefaultWs, setSavingDefaultWs] = useState(false);
  const [copiedSafariUrl, setCopiedSafariUrl] = useState(false);
  const [refreshingCache, setRefreshingCache] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const { prefs: devicePrefs, updatePrefs: updateDevicePrefs } = useDeviceNotificationPrefs();

  useEffect(() => {
    if (!sections.some((s) => s.id === activeSection)) {
      setActiveSection(sections[0]?.id || 'preferences');
    }
  }, [sections, activeSection]);

  const targetFilterOptions = useMemo<Array<{ id: AuditCategoryFilter; label: string }>>(() => {
    const allOpts: Array<{ id: AuditCategoryFilter; label: string; mod?: AuditLogModule }> = [
      { id: 'all', label: 'Tất cả đối tượng' },
      { id: 'opening', label: 'Lịch khai trương', mod: 'opening' },
      { id: 'assignment', label: 'Phân công & Xác nhận', mod: 'opening' },
      { id: 'dayoff', label: 'Lịch off', mod: 'opening' },
      { id: 'kiosk', label: 'Quầy Takeaway', mod: 'takeaway' },
      { id: 'kiosk_shift', label: 'Ca Takeaway', mod: 'takeaway' },
      { id: 'attendance', label: 'Chấm công GPS', mod: 'takeaway' },
      { id: 'feedback', label: 'Phản hồi điểm bán', mod: 'takeaway' },
      { id: 'user', label: 'Nhân sự', mod: 'config' },
      { id: 'unit', label: 'Đơn vị', mod: 'config' },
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

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((entry) => {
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
  }, [auditLogs, auditModule, auditCategory, auditSearch]);

  async function handleRefreshAuditLogs() {
    if (!onRefreshAuditLogs || refreshingAudit) return;
    setRefreshingAudit(true);
    try {
      await onRefreshAuditLogs({
        module: auditModule !== 'all' ? auditModule : undefined,
        targetType: auditCategory !== 'all' ? auditCategory : undefined,
        limit: 180,
      });
    } finally {
      setRefreshingAudit(false);
    }
  }

  async function handleSelectSelfDefault(nextWorkspace: AppModuleId) {
    if (savingDefaultWs || nextWorkspace === activeDefaultWorkspace) return;
    setSavingDefaultWs(true);
    try {
      await onUpdateSelfDefaultWorkspace(nextWorkspace);
    } finally {
      setSavingDefaultWs(false);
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
          joinRequests={joinRequests}
          configSectionMode="users"
          showStoreConfigButton={false}
          onGoToSection={(sec) => setActiveSection(sec)}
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

      {/* Section 2: Đơn vị (Quán / Cửa hàng / Bộ phận) */}
      {activeSection === 'units' && canConfigureUnits && (
        <UnitsManagerPanel
          stores={
            actorRole === 'chain_manager'
              ? stores.filter((s) => sessionCapabilities.assignedStoreIds?.includes(s.id))
              : stores
          }
          kiosks={kiosks}
          users={users}
          canCreateUnit={isAdmin || sessionCapabilities.canManageTakeawayChain}
          canDeleteUnit={isAdmin || sessionCapabilities.canManageTakeawayChain}
          onCreateStore={onCreateStore}
          onUpdateStore={onUpdateStore}
          onToggleStoreActive={onToggleStoreActive}
          onDeleteStore={onDeleteStore}
        />
      )}

      {/* Section 3: Duyệt Google & Nhật ký thao tác */}
      {activeSection === 'approvals' && canCreateStaff && (
        <div className="space-y-4">
          {isAdmin && (
            <AdminUsersView
              currentUser={currentUser}
              users={users}
              openings={openings}
              assignments={assignments}
              stores={stores}
              kiosks={kiosks}
              joinRequests={joinRequests}
              configSectionMode="approvals"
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
                      {isAdmin
                        ? 'Nhật ký thao tác toàn hệ thống'
                        : 'Nhật ký thao tác trong phạm vi quản lý'}
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
                      {filteredAuditLogs.length} bản ghi gần nhất · Khai Trương · Takeaway · Cấu hình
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
                      { id: 'takeaway', label: 'Quầy Takeaway' },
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

              {/* Tier 2: Target Filter + Search + Refresh */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <select
                  value={auditCategory}
                  onChange={(e) => setAuditCategory(e.target.value as AuditCategoryFilter)}
                  aria-label="Lọc nhật ký theo nhóm đối tượng"
                  className="h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-800 dark:text-zinc-100 focus:outline-none focus:border-orange-600 sm:w-52"
                >
                  {targetFilterOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <div className="relative flex-1">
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

            <AuditHistoryTimeline
              logs={filteredAuditLogs}
              loading={refreshingAudit}
              showModuleLabel
              maxHeightClass="max-h-[540px]"
              emptyTitle="Chưa có nhật ký thao tác nào phù hợp"
              emptyDescription="Mọi hoạt động tạo/sửa/xác nhận ở Khai Trương, Quầy Takeaway và Cấu hình đều được tự động lưu vết tại đây."
              hasActiveFilters={
                auditModule !== 'all' || auditCategory !== 'all' || auditSearch.trim().length > 0
              }
              onResetFilters={() => {
                setAuditModule('all');
                setAuditCategory('all');
                setAuditSearch('');
              }}
            />
          </div>
        </div>
      )}

      {/* Section 4: Hệ thống & Sao lưu */}
      {activeSection === 'system' && isAdmin && (
        <AdminUsersView
          currentUser={currentUser}
          users={users}
          openings={openings}
          assignments={assignments}
          stores={stores}
          kiosks={kiosks}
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
      )}

      {/* Section 5: Thông báo & Giao diện */}
      {activeSection === 'preferences' && (
        <div className="space-y-4">
          {/* Personal Default Workspace Selector */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200/80 dark:border-orange-500/30 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0 mt-0.5">
                <LayoutGrid className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Phân hệ mặc định của bạn
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {allowedWorkspaces.length === 0
                    ? 'Tài khoản chưa được cấp quyền truy cập phân hệ Khai Trương hoặc Quầy Takeaway.'
                    : 'Chọn phân hệ sẽ tự động mở trước tiên mỗi khi bạn truy cập ứng dụng.'}
                </p>
              </div>
            </div>

            {allowedWorkspaces.length > 0 && (
              <div
                role="group"
                aria-label="Chọn phân hệ mặc định cá nhân"
                className="inline-flex items-center p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl shrink-0"
              >
                {APP_MODULES.filter((m) => allowedWorkspaces.includes(m.id)).map((mod) => {
                  const active = activeDefaultWorkspace === mod.id;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      disabled={savingDefaultWs}
                      onClick={() => void handleSelectSelfDefault(mod.id)}
                      className={`min-h-[44px] sm:min-h-0 sm:h-8 px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                        active
                          ? 'bg-orange-600 text-white shadow-sm'
                          : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      {mod.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Theme Preference Card */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Giao diện hiển thị (Sáng / Tối)
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Đang áp dụng chế độ <strong className="text-zinc-800 dark:text-zinc-200 font-medium">{effectiveTheme === 'dark' ? 'Nền tối' : 'Nền sáng'}</strong> · Tự lưu trên thiết bị này.
              </p>
            </div>

            <div
              role="group"
              aria-label="Chọn chế độ giao diện"
              className="grid grid-cols-3 gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl shrink-0"
            >
              {(
                [
                  { id: 'light', label: 'Sáng', Icon: Sun },
                  { id: 'dark', label: 'Tối', Icon: Moon },
                  { id: 'system', label: 'Thiết bị', Icon: Monitor },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = themePreference === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeTheme(id)}
                    className={`min-h-[44px] sm:min-h-0 sm:h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-orange-600 text-white shadow-sm font-semibold'
                        : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Background Web Push & 18:00 Reminder Card */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {pushState.isSubscribed
                    ? 'Thông báo nền trên thiết bị đang bật'
                    : pushState.isIOSNeedsInstall
                    ? 'Cần cài app ra Màn hình chính để bật thông báo iOS'
                    : pushState.permission === 'denied'
                    ? 'Quyền thông báo đang bị chặn trên thiết bị'
                    : 'Thông báo nền khi đóng app chưa bật'}
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Đẩy thông báo khi có lịch mới, cập nhật, hủy lịch, nhắc lịch 18:00 và phản hồi Xác nhận / Báo bận.
                </p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 pt-0.5">
                  <span>
                    Chế độ:{' '}
                    <strong className="text-zinc-700 dark:text-zinc-200 font-medium">
                      {pushState.isStandalone
                        ? 'App Màn hình chính'
                        : pushState.isInAppBrowser
                        ? 'Trình duyệt trong app'
                        : pushState.isIOS
                        ? 'Safari iOS'
                        : 'Trình duyệt web'}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Quyền:{' '}
                    <strong className="text-zinc-700 dark:text-zinc-200 font-medium">
                      {pushState.permission === 'granted'
                        ? 'Đã cấp'
                        : pushState.permission === 'denied'
                        ? 'Đang chặn'
                        : pushState.permission === 'default'
                        ? 'Chưa hỏi'
                        : 'Chưa sẵn sàng'}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {pushState.isIOSNeedsInstall && !pushState.iosVersionUnsupported && (
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide((prev) => !prev)}
                    className="min-h-[44px] px-4 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>{showIOSGuide ? 'Ẩn hướng dẫn iOS' : 'Hướng dẫn bật trên iPhone'}</span>
                  </button>
                )}

                {!pushState.isIOSNeedsInstall && pushState.permission === 'denied' && (
                  <button
                    type="button"
                    onClick={pushState.recheckPermission}
                    className="min-h-[44px] px-4 bg-zinc-950 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 text-white dark:text-zinc-100 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Kiểm tra lại quyền</span>
                  </button>
                )}

                {pushState.isSupported && !pushState.isIOSNeedsInstall && !pushState.isSubscribed && (
                  <button
                    type="button"
                    disabled={pushState.loading}
                    onClick={pushState.enablePushNotifications}
                    className="min-h-[44px] px-4 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                  >
                    <BellRing className="w-4 h-4" />
                    <span>{pushState.loading ? 'Đang kích hoạt...' : 'Bật thông báo nền'}</span>
                  </button>
                )}

                {pushState.isSupported && pushState.isSubscribed && (
                  <>
                    <button
                      type="button"
                      disabled={pushState.testing}
                      onClick={pushState.sendTestPush}
                      className="min-h-[44px] px-3.5 bg-zinc-950 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 disabled:bg-zinc-500 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{pushState.testing ? 'Đang gửi thử...' : 'Gửi thông báo thử'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={pushState.loading}
                      onClick={pushState.refreshPushSubscription}
                      className="min-h-[44px] px-3 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${pushState.loading ? 'animate-spin' : ''}`} />
                      <span>Làm mới kênh đẩy</span>
                    </button>
                    <button
                      type="button"
                      disabled={pushState.loading}
                      onClick={pushState.disablePushNotifications}
                      className="min-h-[44px] px-3 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                    >
                      <BellOff className="w-3.5 h-3.5" />
                      <span>Tắt</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {pushState.isSubscribed && (
              <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                  <CalendarClock className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                  <span>Tự động gửi thông báo nhắc lịch lúc 18:00 trước ngày khai trương</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Bật hoặc tắt nhắc lịch 18:00 trước ngày khai trương"
                  aria-checked={pushState.reminderBeforeDay}
                  onClick={() => pushState.toggleReminderBeforeDay(!pushState.reminderBeforeDay)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    pushState.reminderBeforeDay ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      pushState.reminderBeforeDay ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            )}

            {pushState.isIOSNeedsInstall && !pushState.iosVersionUnsupported && (showIOSGuide || pushState.isInAppBrowser) && (
              <div className="pt-1 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-zinc-700 dark:text-zinc-300">
                  <div className="bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 rounded-lg p-2.5">
                    <span className="font-bold text-orange-600 dark:text-orange-400">1.</span> Mở liên kết này bằng <strong>Safari</strong>.
                  </div>
                  <div className="bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 rounded-lg p-2.5">
                    <span className="font-bold text-orange-600 dark:text-orange-400">2.</span> Bấm{' '}
                    <span className="inline-flex items-center gap-0.5 font-semibold">
                      Chia sẻ <Share className="w-3 h-3 text-orange-600 dark:text-orange-400" />
                    </span>{' '}
                    → <strong>Thêm vào Màn hình chính</strong>.
                  </div>
                  <div className="bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 rounded-lg p-2.5">
                    <span className="font-bold text-orange-600 dark:text-orange-400">3.</span> Mở app trên màn hình chính và bật thông báo.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(window.location.origin).then(() => {
                      setCopiedSafariUrl(true);
                      window.setTimeout(() => setCopiedSafariUrl(false), 2000);
                    });
                  }}
                  className="min-h-[44px] px-3.5 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  {copiedSafariUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSafariUrl ? 'Đã sao chép liên kết' : 'Sao chép liên kết mở bằng Safari'}</span>
                </button>
              </div>
            )}

            {pushState.errorMsg && (
              <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl px-3.5 py-2 text-xs text-red-700 dark:text-red-300">
                {pushState.errorMsg}
              </div>
            )}

            {pushState.statusMsg && !pushState.errorMsg && (
              <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/40 rounded-xl px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-200">
                {pushState.statusMsg}
              </div>
            )}
          </div>

          {/* Per-device Pop-up, Sound & Vibration Controls */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Pop-up, Chuông báo &amp; Rung trên thiết bị này
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Cấu hình riêng cho từng máy (ví dụ bật chuông &amp; rung trên điện thoại, tắt âm trên máy tính).
                </p>
              </div>

              <button
                type="button"
                onClick={() => void onTestSoundAndPopup()}
                className="min-h-[44px] px-3.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                <span>Nghe thử chuông &amp; Pop-up</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <MessageSquareMore className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">Pop-up trong app</div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">Hiện thẻ nổi xác nhận nhanh</div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Bật hoặc tắt pop-up thông báo trong app"
                  aria-checked={devicePrefs.popupEnabled}
                  onClick={() => {
                    void unlockNotificationAudio();
                    updateDevicePrefs({ popupEnabled: !devicePrefs.popupEnabled });
                  }}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    devicePrefs.popupEnabled ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      devicePrefs.popupEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Volume2 className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">Âm thanh chuông</div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">Phát chuông khi có tin mới</div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Bật hoặc tắt âm thanh thông báo"
                  aria-checked={devicePrefs.soundEnabled}
                  onClick={() => {
                    void unlockNotificationAudio();
                    updateDevicePrefs({ soundEnabled: !devicePrefs.soundEnabled });
                  }}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    devicePrefs.soundEnabled ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      devicePrefs.soundEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Vibrate className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">Rung điện thoại</div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">Rung nhẹ khi có thông báo</div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Bật hoặc tắt rung khi có thông báo"
                  aria-checked={devicePrefs.vibrateEnabled}
                  onClick={() => {
                    void unlockNotificationAudio();
                    updateDevicePrefs({ vibrateEnabled: !devicePrefs.vibrateEnabled });
                  }}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    devicePrefs.vibrateEnabled ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      devicePrefs.vibrateEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* Replay Onboarding Tips Card */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200/80 dark:border-orange-500/30 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0 mt-0.5">
                <Compass className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Hướng dẫn sử dụng (Tips)
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Hướng dẫn từng bước và cẩm nang chi tiết cho vai trò{' '}
                  <strong className="text-zinc-700 dark:text-zinc-200 font-medium">{onboardingRoleLabel}</strong> trên cả 3 phân hệ.
                </p>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span>
                    Trạng thái:{' '}
                    <strong className="text-zinc-700 dark:text-zinc-200 font-medium">
                      {onboardingSeenAt ? 'Đã xem hướng dẫn' : 'Chưa hoàn tất'}
                    </strong>
                  </span>
                  {onboardingSeenAt && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Lần cuối: {new Date(onboardingSeenAt).toLocaleString('vi-VN')}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onOpenUserGuide && (
                <button
                  type="button"
                  onClick={onOpenUserGuide}
                  className="min-h-[44px] px-3.5 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
                >
                  <BookOpen className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                  <span>Cẩm nang 6 vai trò</span>
                </button>
              )}
              <button
                type="button"
                onClick={onReplayOnboardingTips}
                className="min-h-[44px] px-4 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Xem lại hướng dẫn (Tips)</span>
              </button>
            </div>
          </div>

          {/* App Version & Force PWA Cache Reset */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2 flex-wrap">
                <span>Phiên bản &amp; Bộ nhớ đệm ứng dụng</span>
                <span className="font-mono text-xs font-semibold tabular-nums text-orange-600 dark:text-orange-400 whitespace-nowrap">
                  {APP_VERSION_DISPLAY_TAG}
                </span>
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                Nếu thiết bị vẫn giữ giao diện cũ, bấm làm mới để xóa bộ nhớ đệm PWA và tải lại bản mới nhất (vẫn giữ đăng nhập).
              </p>
            </div>

            <button
              type="button"
              disabled={refreshingCache}
              onClick={() => {
                setRefreshingCache(true);
                void forceRefreshPwaApplication({ unregisterSw: true });
              }}
              className="min-h-[44px] px-4 py-2 bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-800 dark:hover:bg-zinc-700 disabled:opacity-60 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors touch-manipulation"
            >
              <RefreshCw className={`w-4 h-4 ${refreshingCache ? 'animate-spin' : ''}`} />
              <span>{refreshingCache ? 'Đang làm mới...' : 'Ép làm mới & Xóa cache PWA'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
