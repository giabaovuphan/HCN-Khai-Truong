import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Database,
  Download,
  Hash,
  Link2,
  Lock,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  AppModuleId,
  Assignment,
  BackupPayload,
  JobTitleItem,
  JoinRequestItem,
  OpeningEvent,
  StaffCodeConfig,
  StaffCodeConfigInput,
  StaffCodeSeparator,
  StaffSortOption,
  StaffStatusFilter,
  TakeawayKiosk,
  TakeawayStore,
  TakeawayStorePayloadInput,
  UpcomingUserAssignment,
  UserProfile,
  UserRole,
} from '../shared/types';
import {
  confirmationLabel,
  formatFullDisplayDate,
  formatYMD,
  getUpcomingActiveAssignmentsForUser,
  roleLabel,
  sessionLabel,
} from '../utils/scheduleUtils';
import {
  APP_MODULES,
  canActorEditWorkspacesForRole,
  canActorManageRoleRank,
  canApproveGoogleLinkRole,
  canCreateStaffRole,
  canEditCatalogViewPermissionRole,
  canEditGoOpeningRole,
  canEditSchedulePermissionRole,
  canManageCatalogRole,
  canManagerManageStaff,
  canSelectMultipleStoresRole,
  computeNextAvailableStaffCode,
  DEFAULT_STAFF_CODE_CONFIG,
  defaultCanScheduleOpeningsForRole,
  formatStaffCode,
  getCreatableRolesForActor,
  getRoleHierarchyRank,
  isDuplicateStaffCode,
  isFullAdminRole,
  normalizeStaffCodeInput,
  normalizeStaffCodePrefix,
  normalizeStaffCodeSeparator,
  normalizeUserRole,
  resolveAllowedWorkspaces,
  resolveCanGoOpening,
  resolveCanScheduleOpenings,
  resolveCanViewCatalogs,
  resolveDefaultWorkspace,
  resolveEffectiveAssignedKioskIds,
  resolveEffectiveUserStoreIds,
  unitTypeLabel,
} from '../lib/firestoreValidation';
import { filterAndSortUsers } from '../lib/firestoreSyncMappers';
import { ClearableInput } from './ClearableFields';
import { StoreConfigModal } from './StoreConfigModal';
import { UserAvatar } from './UserAvatar';

const ALL_ORDERED_ROLES: UserRole[] = [
  'staff',
  'shop_manager',
  'store_manager',
  'chain_manager',
  'owner',
  'admin',
];

function renderRoleOptions(allowedRoles?: UserRole[]) {
  const list = allowedRoles && allowedRoles.length > 0
    ? ALL_ORDERED_ROLES.filter((r) => allowedRoles.includes(r))
    : ALL_ORDERED_ROLES;
  return (
    <>
      {list.map((r) => (
        <option key={r} value={r}>
          {roleLabel(r)}
        </option>
      ))}
    </>
  );
}

function renderStoreMultiSelect(
  stores: TakeawayStore[],
  kiosks: TakeawayKiosk[],
  selectedStoreIds: string[],
  legacyKioskIds: string[],
  onToggle: (storeId: string) => void,
  disabled: boolean = false,
  isKioskManager: boolean = true,
  outOfScopeCount: number = 0
) {
  const effectiveKiosks = isKioskManager
    ? resolveEffectiveAssignedKioskIds({
        assignedStoreIds: selectedStoreIds,
        assignedKioskIds: legacyKioskIds,
        kiosks,
      })
    : [];

  const kioskCountByStore = new Map<string, number>();
  for (const k of kiosks) {
    if (k.storeId) {
      kioskCountByStore.set(k.storeId, (kioskCountByStore.get(k.storeId) || 0) + 1);
    }
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/60 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          {isKioskManager
            ? `Cửa hàng phụ trách (${selectedStoreIds.length})`
            : `Cửa hàng làm việc / phụ trách (${selectedStoreIds.length})`}
        </span>
        <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
          {isKioskManager
            ? `Tự động quản lý ${effectiveKiosks.length} quầy`
            : `Làm việc tại ${selectedStoreIds.length} cửa hàng`}
        </span>
      </div>
      {stores.length === 0 ? (
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Chưa có Cửa hàng nào trong phạm vi khả dụng để gán.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-1">
          {stores.map((st) => {
            const checked = selectedStoreIds.includes(st.id);
            const kCount = kioskCountByStore.get(st.id) || 0;
            return (
              <label
                key={st.id}
                className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                  checked
                    ? 'bg-orange-50/80 dark:bg-orange-950/40 border-orange-300 dark:border-orange-500/50 text-zinc-900 dark:text-zinc-100 font-medium'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={checked}
                    onChange={() => onToggle(st.id)}
                    className="accent-orange-600 rounded shrink-0"
                  />
                  <span className="truncate">
                    {st.code && <strong className="font-mono text-[11px] mr-1">{st.code}</strong>}
                    {st.name}
                  </span>
                </span>
                <span className="text-[10px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                  {kCount > 0 ? `${kCount} quầy` : unitTypeLabel(st.unitType)}
                </span>
              </label>
            );
          })}
        </div>
      )}
      {isKioskManager && selectedStoreIds.length === 0 && legacyKioskIds.length > 0 && (
        <p className="text-[11px] text-amber-700 dark:text-amber-400">
          Đang giữ tạm {legacyKioskIds.length} quầy gán lẻ cũ cho đến khi chọn Cửa hàng phụ trách.
        </p>
      )}
      {outOfScopeCount > 0 && (
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Nhân sự còn đang phụ trách/làm việc tại {outOfScopeCount} cửa hàng khác ngoài phạm vi của bạn (sẽ được giữ nguyên khi lưu).
        </p>
      )}
    </div>
  );
}

function toggleWorkspaceInList(list: AppModuleId[], moduleId: AppModuleId): AppModuleId[] {
  const has = list.includes(moduleId);
  const nextSet = new Set(has ? list.filter((id) => id !== moduleId) : [...list, moduleId]);
  return APP_MODULES.map((m) => m.id).filter((id) => nextSet.has(id));
}

function formatModulesSummary(allowed: AppModuleId[] | undefined): string {
  const resolved = resolveAllowedWorkspaces(allowed);
  if (resolved.length === 0) return 'Chưa cấp phân hệ';
  return resolved
    .map((id) => APP_MODULES.find((m) => m.id === id)?.shortLabel || id)
    .join(', ');
}

function renderWorkspaceAccessSelector(params: {
  selectedWorkspaces: AppModuleId[];
  defaultWorkspace: AppModuleId;
  onToggleWorkspace: (moduleId: AppModuleId) => void;
  onChangeDefault: (moduleId: AppModuleId) => void;
  disabled?: boolean;
}) {
  const { selectedWorkspaces, defaultWorkspace, onToggleWorkspace, onChangeDefault, disabled } = params;
  const effectiveDefault = resolveDefaultWorkspace(defaultWorkspace, selectedWorkspaces);

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/60 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          Phân hệ được phép dùng ({selectedWorkspaces.length}/{APP_MODULES.length})
        </span>
        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Phân hệ không chọn sẽ ẩn hoàn toàn trên app của nhân sự
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {APP_MODULES.map((mod) => {
          const checked = selectedWorkspaces.includes(mod.id);
          return (
            <label
              key={mod.id}
              className={`flex items-start gap-2.5 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                checked
                  ? 'bg-orange-50/80 dark:bg-orange-950/40 border-orange-300 dark:border-orange-500/50 text-zinc-900 dark:text-zinc-100'
                  : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
              } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
            >
              <input
                type="checkbox"
                disabled={disabled}
                checked={checked}
                onChange={() => onToggleWorkspace(mod.id)}
                className="accent-orange-600 rounded mt-0.5 shrink-0"
              />
              <span className="min-w-0">
                <span className="block font-semibold">{mod.label}</span>
                <span className="block text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {mod.description}
                </span>
              </span>
            </label>
          );
        })}
      </div>

      {selectedWorkspaces.length === 0 ? (
        <p className="text-[11px] text-amber-700 dark:text-amber-400">
          Chưa chọn phân hệ nào: nhân sự sẽ không truy cập được Khai Trương hoặc Công việc.
        </p>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Phân hệ mặc định khi mở app
          </label>
          <select
            disabled={disabled || selectedWorkspaces.length <= 1}
            value={effectiveDefault}
            onChange={(e) => onChangeDefault(e.target.value as AppModuleId)}
            className="h-9 px-2.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 disabled:opacity-65"
          >
            {APP_MODULES.filter((m) => selectedWorkspaces.includes(m.id)).map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

function slugifyUsername(raw: string): string {
  const ascii = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '')
    .slice(0, 24);
  return ascii.length >= 3 ? ascii : `user_${Math.floor(100 + Math.random() * 900)}`;
}

function formatUserActionError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const raw = err.message.trim();
  if (!raw) return fallback;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error) {
        if (/permission|insufficient/i.test(parsed.error)) {
          return 'Không đủ quyền thực hiện thao tác trên cơ sở dữ liệu.';
        }
        return parsed.error;
      }
    } catch {
      // Fall through to raw message
    }
  }
  return raw;
}

interface AdminUsersViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  openings: OpeningEvent[];
  assignments: Assignment[];
  stores?: TakeawayStore[];
  kiosks?: TakeawayKiosk[];
  jobTitles?: JobTitleItem[];
  joinRequests: JoinRequestItem[];
  staffCodeConfig?: StaffCodeConfig;
  configSectionMode?: 'all' | 'users' | 'approvals' | 'system';
  hideHeader?: boolean;
  showStoreConfigButton?: boolean;
  onGoToSection?: (section: 'users' | 'units' | 'approvals' | 'system') => void;
  onUpdateStaffCodeConfig?: (input: Partial<StaffCodeConfigInput>) => Promise<void>;
  onBackfillStaffCodes?: () => Promise<number>;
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
    phone: string;
    storeId?: string;
    department: string;
    jobTitleId?: string;
    jobTitleName?: string;
    linkedEmail?: string;
    directManagerId?: string;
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
      phone: string;
      storeId: string;
      department: string;
      jobTitleId: string;
      jobTitleName: string;
      isActive: boolean;
      linkedEmail: string;
      directManagerId: string;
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
  onCreateStore?: (payload: TakeawayStorePayloadInput) => Promise<void>;
  onUpdateStore?: (id: string, payload: TakeawayStorePayloadInput) => Promise<void>;
  onToggleStoreActive?: (id: string, isActive: boolean) => Promise<void>;
  onDeleteStore?: (id: string) => Promise<void>;
  onExportBackup: () => BackupPayload;
  onImportBackup: (payload: BackupPayload) => Promise<void>;
}

export const AdminUsersView: React.FC<AdminUsersViewProps> = ({
  currentUser,
  users,
  openings,
  assignments,
  stores = [],
  kiosks = [],
  jobTitles = [],
  joinRequests,
  staffCodeConfig,
  configSectionMode = 'all',
  hideHeader = false,
  showStoreConfigButton = true,
  onGoToSection,
  onUpdateStaffCodeConfig,
  onBackfillStaffCodes,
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
}) => {
  const actorRole = normalizeUserRole(currentUser.role);
  const isFullAdmin = isFullAdminRole(actorRole);
  const isOwner = actorRole === 'owner';
  const isChainMgr = actorRole === 'chain_manager';
  const isStoreMgr = actorRole === 'store_manager';
  const isShopMgr = actorRole === 'shop_manager';
  const canApproveGoogleLink = canApproveGoogleLinkRole(actorRole);
  const canCreateStaff = canCreateStaffRole(actorRole);
  const creatableRoles = useMemo(() => getCreatableRolesForActor(actorRole), [actorRole]);
  const canConfigureStores = isFullAdmin;
  const canEditGoOpening = canEditGoOpeningRole(actorRole);
  const canEditSchedulePerm = canEditSchedulePermissionRole(actorRole);
  const canEditCatalogView = canEditCatalogViewPermissionRole(actorRole);
  const canLockUnlockStaff = isFullAdmin || isOwner || isChainMgr || isStoreMgr || isShopMgr;
  const canEditBasicInfo = isFullAdmin || isOwner || isChainMgr || isStoreMgr || isShopMgr;
  const effectiveCodeConfig = staffCodeConfig || DEFAULT_STAFF_CODE_CONFIG;

  const activeJobTitles = useMemo(
    () =>
      jobTitles
        .filter((j) => j.isActive)
        .sort((a, b) => (a.code || '').localeCompare(b.code || '', 'vi') || a.name.localeCompare(b.name, 'vi')),
    [jobTitles]
  );
  const jobTitleMap = useMemo(() => new Map(jobTitles.map((j) => [j.id, j])), [jobTitles]);

  const [storeConfigOpen, setStoreConfigOpen] = useState(false);

  // Staff directory filter & sort state
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | 'all'>('all');
  const [storeFilter, setStoreFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StaffStatusFilter>('all');
  const [sortBy, setSortBy] = useState<StaffSortOption>('default');

  // Staff code config modal state (Admin only)
  const [staffCodeModalOpen, setStaffCodeModalOpen] = useState(false);
  const [cfgEnabled, setCfgEnabled] = useState(effectiveCodeConfig.enabled);
  const [cfgPrefix, setCfgPrefix] = useState(effectiveCodeConfig.prefix);
  const [cfgSeparator, setCfgSeparator] = useState<StaffCodeSeparator>(effectiveCodeConfig.separator);
  const [cfgPadLength, setCfgPadLength] = useState(effectiveCodeConfig.padLength);
  const [cfgNextSequence, setCfgNextSequence] = useState(effectiveCodeConfig.nextSequence);
  const [cfgError, setCfgError] = useState<string | null>(null);
  const [cfgNotice, setCfgNotice] = useState<string | null>(null);

  // Create form state
  const [showCreate, setShowCreate] = useState(false);
  const [staffCode, setStaffCode] = useState('');
  const [internalName, setInternalName] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<UserRole>('staff');
  const [canScheduleOpenings, setCanScheduleOpenings] = useState(
    defaultCanScheduleOpeningsForRole('staff')
  );
  const [canGoOpening, setCanGoOpening] = useState(true);
  const [canViewCatalogs, setCanViewCatalogs] = useState(false);
  const [allowedWorkspaces, setAllowedWorkspaces] = useState<AppModuleId[]>(['opening', 'takeaway']);
  const [defaultWorkspace, setDefaultWorkspace] = useState<AppModuleId>('takeaway');
  const [assignedStoreIds, setAssignedStoreIds] = useState<string[]>([]);
  const [storeId, setStoreId] = useState<string>(() => {
    const actorStores = resolveEffectiveUserStoreIds(currentUser);
    return (isChainMgr || isStoreMgr || isShopMgr) && actorStores.length > 0
      ? actorStores[0]
      : currentUser.storeId || '';
  });
  const [department, setDepartment] = useState<string>(() =>
    isShopMgr ? currentUser.department || '' : ''
  );
  const [jobTitleId, setJobTitleId] = useState('');
  const [phone, setPhone] = useState('');
  const [linkedEmail, setLinkedEmail] = useState('');
  const [directManagerId, setDirectManagerId] = useState('');

  // Edit modal state
  const [editModalUser, setEditModalUser] = useState<UserProfile | null>(null);
  const [editStaffCode, setEditStaffCode] = useState('');
  const [editInternalName, setEditInternalName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('staff');
  const [editCanScheduleOpenings, setEditCanScheduleOpenings] = useState(false);
  const [editCanGoOpening, setEditCanGoOpening] = useState(true);
  const [editCanViewCatalogs, setEditCanViewCatalogs] = useState(false);
  const [editAllowedWorkspaces, setEditAllowedWorkspaces] = useState<AppModuleId[]>(['opening', 'takeaway']);
  const [editDefaultWorkspace, setEditDefaultWorkspace] = useState<AppModuleId>('opening');
  const [editAssignedStoreIds, setEditAssignedStoreIds] = useState<string[]>([]);
  const [editStoreId, setEditStoreId] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editJobTitleId, setEditJobTitleId] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editLinkedEmail, setEditLinkedEmail] = useState('');
  const [editDirectManagerId, setEditDirectManagerId] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [modalDeleteConfirm, setModalDeleteConfirm] = useState(false);

  // Join Request approval state (Admin, Owner, Chain Manager)
  const [selectedStaffForReq, setSelectedStaffForReq] = useState<Record<string, string>>({});
  const [selectedRoleForReq, setSelectedRoleForReq] = useState<Record<string, UserRole>>({});
  const [selectedCanScheduleForReq, setSelectedCanScheduleForReq] = useState<Record<string, boolean>>({});
  const [selectedCanGoOpeningForReq, setSelectedCanGoOpeningForReq] = useState<Record<string, boolean>>({});
  const [selectedCanViewCatalogsForReq, setSelectedCanViewCatalogsForReq] = useState<Record<string, boolean>>({});
  const [selectedWorkspacesForReq, setSelectedWorkspacesForReq] = useState<Record<string, AppModuleId[]>>({});
  const [selectedDefaultWorkspaceForReq, setSelectedDefaultWorkspaceForReq] = useState<Record<string, AppModuleId>>({});
  const [selectedStoresForReq, setSelectedStoresForReq] = useState<Record<string, string[]>>({});
  const [createModeForReq, setCreateModeForReq] = useState<Record<string, boolean>>({});
  const [newUserFormForReq, setNewUserFormForReq] = useState<
    Record<string, { staffCode?: string; internalName: string; username: string; storeId: string; department: string; phone: string }>
  >({});

  const [deactivateTarget, setDeactivateTarget] = useState<{
    user: UserProfile;
    upcoming: UpcomingUserAssignment[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const storeMap = useMemo(() => new Map(stores.map((s) => [s.id, s])), [stores]);
  const kioskMap = useMemo(() => new Map(kiosks.map((k) => [k.id, k])), [kiosks]);

  const assignableStoresForActor = useMemo(() => {
    if (isFullAdmin || isOwner) return stores;
    if (isChainMgr || isStoreMgr || isShopMgr) {
      const actorStores = resolveEffectiveUserStoreIds(currentUser);
      if (actorStores.length > 0) {
        const allowed = new Set(actorStores);
        return stores.filter((s) => allowed.has(s.id));
      }
      if (isShopMgr && currentUser.department?.trim()) {
        const normDept = currentUser.department.trim().toLowerCase();
        return stores.filter((s) => s.name.trim().toLowerCase() === normDept);
      }
      return [];
    }
    return stores;
  }, [isFullAdmin, isOwner, isChainMgr, isStoreMgr, isShopMgr, currentUser, stores]);

  const visibleUsers = useMemo(() => {
    if (isFullAdmin) return users;
    return users.filter((u) =>
      canManagerManageStaff({
        actorRole,
        actorUid: currentUser.linkedUid || '',
        actorStoreId: currentUser.storeId || '',
        actorDepartment: currentUser.department || '',
        actorAssignedStoreIds: currentUser.assignedStoreIds || [],
        target: u,
      })
    );
  }, [
    users,
    isFullAdmin,
    actorRole,
    currentUser.linkedUid,
    currentUser.storeId,
    currentUser.department,
    currentUser.assignedStoreIds,
  ]);

  const activeAdminCount = useMemo(
    () => users.filter((x) => normalizeUserRole(x.role) === 'admin' && x.isActive).length,
    [users]
  );

  const filteredUsers = useMemo(
    () =>
      filterAndSortUsers(visibleUsers, {
        search: searchQuery,
        roleFilter,
        storeFilter,
        statusFilter,
        sortBy,
      }),
    [visibleUsers, searchQuery, roleFilter, storeFilter, statusFilter, sortBy]
  );

  const hasActiveDirectoryFilters = Boolean(
    searchQuery.trim() ||
      roleFilter !== 'all' ||
      storeFilter !== 'all' ||
      statusFilter !== 'all' ||
      sortBy !== 'default'
  );

  function resetDirectoryFilters() {
    setSearchQuery('');
    setRoleFilter('all');
    setStoreFilter('all');
    setStatusFilter('all');
    setSortBy('default');
  }

  const missingStaffCodeCount = useMemo(
    () => users.filter((u) => !String(u.staffCode || '').trim()).length,
    [users]
  );

  const createCodeDuplicate = useMemo(
    () => Boolean(staffCode.trim() && isDuplicateStaffCode(staffCode.trim(), users)),
    [staffCode, users]
  );

  const editCodeDuplicate = useMemo(
    () =>
      Boolean(
        editModalUser &&
          editStaffCode.trim() &&
          isDuplicateStaffCode(editStaffCode.trim(), users, editModalUser.id)
      ),
    [editModalUser, editStaffCode, users]
  );

  function openStaffCodeConfigModal() {
    setCfgEnabled(effectiveCodeConfig.enabled);
    setCfgPrefix(effectiveCodeConfig.prefix);
    setCfgSeparator(effectiveCodeConfig.separator);
    setCfgPadLength(effectiveCodeConfig.padLength);
    setCfgNextSequence(effectiveCodeConfig.nextSequence);
    setCfgError(null);
    setCfgNotice(null);
    setStaffCodeModalOpen(true);
  }

  function getDisplayStoreOrDept(u: UserProfile): string {
    const effectiveIds = resolveEffectiveUserStoreIds(u);
    if (effectiveIds.length > 0) {
      const st = storeMap.get(effectiveIds[0]);
      if (st) {
        const primary = st.code ? `${st.code} · ${st.name}` : st.name;
        return effectiveIds.length > 1 ? `${primary} (+${effectiveIds.length - 1})` : primary;
      }
    }
    return u.department || '';
  }

  function getAssignedStoresSummary(u: UserProfile): string {
    const normalized = normalizeUserRole(u.role);
    if (!canSelectMultipleStoresRole(normalized)) return '';
    const effectiveIds = resolveEffectiveUserStoreIds(u);
    const storeLabels = effectiveIds
      .map((sid) => {
        const st = storeMap.get(sid);
        return st ? (st.code ? `${st.code} (${st.name})` : st.name) : sid;
      })
      .filter(Boolean);
    if (storeLabels.length > 0) return storeLabels.join(', ');
    if (normalized === 'chain_manager' || normalized === 'store_manager') {
      const legacyLabels = (u.assignedKioskIds || [])
        .map((kid) => kioskMap.get(kid)?.code || kioskMap.get(kid)?.name || kid)
        .filter(Boolean);
      return legacyLabels.length > 0 ? `Quầy lẻ: ${legacyLabels.join(', ')}` : '';
    }
    return '';
  }

  async function handleToggleUserActive(u: UserProfile) {
    if (!canLockUnlockStaff) return;
    setError(null);
    setEditError(null);
    setBackupMsg(null);
    const key = `toggle:${u.id}`;
    if (!u.isActive) {
      setBusyKey(key);
      try {
        await onUpdateUser(u.id, { isActive: true });
        setEditModalUser(null);
      } catch (err) {
        const msg = formatUserActionError(err, 'Không thể mở khóa tài khoản.');
        setEditError(msg);
        setError(msg);
      } finally {
        setBusyKey(null);
      }
      return;
    }

    const upcoming = getUpcomingActiveAssignmentsForUser({
      userId: u.id,
      openings,
      assignments,
      fromDateYMD: formatYMD(new Date()),
    });

    if (upcoming.length > 0) {
      setDeactivateTarget({ user: u, upcoming });
      return;
    }

    setBusyKey(key);
    try {
      await onUpdateUser(u.id, { isActive: false });
      setEditModalUser(null);
    } catch (err) {
      const msg = formatUserActionError(err, 'Không thể khóa tài khoản.');
      setEditError(msg);
      setError(msg);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteInModal(u: UserProfile) {
    if (!isFullAdmin || u.id === currentUser.id) return;
    setEditError(null);
    setError(null);
    setBusyKey(`delete:${u.id}`);
    try {
      await onDeleteUser(u.id);
      setModalDeleteConfirm(false);
      setEditModalUser(null);
    } catch (err) {
      const msg = formatUserActionError(err, 'Không thể xóa hồ sơ.');
      setEditError(msg);
    } finally {
      setBusyKey(null);
    }
  }

  function openCreateForm() {
    setError(null);
    if (effectiveCodeConfig.enabled) {
      try {
        setStaffCode(computeNextAvailableStaffCode(effectiveCodeConfig, users).code);
      } catch {
        setStaffCode('');
      }
    } else {
      setStaffCode('');
    }
    setInternalName('');
    setUsername('');
    setRole('staff');
    setCanScheduleOpenings(defaultCanScheduleOpeningsForRole('staff'));
    setCanGoOpening(true);
    setCanViewCatalogs(false);
    setAllowedWorkspaces(['opening', 'takeaway']);
    setDefaultWorkspace('takeaway');
    if ((isChainMgr || isStoreMgr || isShopMgr) && assignableStoresForActor.length > 0) {
      const firstStore = assignableStoresForActor[0];
      setAssignedStoreIds([firstStore.id]);
      setStoreId(firstStore.id);
      setDepartment(firstStore.name);
    } else if (isShopMgr) {
      setAssignedStoreIds([]);
      setStoreId('');
      setDepartment(currentUser.department || '');
    } else {
      setAssignedStoreIds([]);
      setStoreId('');
      setDepartment('');
    }
    setJobTitleId('');
    setPhone('');
    setLinkedEmail('');
    setDirectManagerId('');
    setShowCreate(true);
  }

  function openEditModal(u: UserProfile) {
    const normalized = normalizeUserRole(u.role);
    const resolvedWorkspaces = resolveAllowedWorkspaces(u.allowedWorkspaces);
    const effectiveStores = resolveEffectiveUserStoreIds(u);
    const scopedInitialStores =
      !isFullAdmin && !isOwner && assignableStoresForActor.length > 0
        ? effectiveStores.filter((sid) => assignableStoresForActor.some((st) => st.id === sid))
        : effectiveStores;
    setEditModalUser(u);
    setEditStaffCode(u.staffCode || '');
    setEditInternalName(u.internalName);
    setEditUsername(u.username);
    setEditRole(normalized);
    setEditCanScheduleOpenings(resolveCanScheduleOpenings(normalized, u.canScheduleOpenings));
    setEditCanGoOpening(resolveCanGoOpening(u.canGoOpening));
    setEditCanViewCatalogs(resolveCanViewCatalogs(normalized, u.canViewCatalogs));
    setEditAllowedWorkspaces(resolvedWorkspaces);
    setEditDefaultWorkspace(resolveDefaultWorkspace(u.defaultWorkspace, resolvedWorkspaces));
    setEditAssignedStoreIds(scopedInitialStores);
    setEditStoreId(scopedInitialStores[0] || u.storeId || '');
    setEditDepartment(u.department || '');
    setEditJobTitleId(u.jobTitleId || '');
    setEditPhone(u.phone || '');
    setEditLinkedEmail(u.linkedEmail || '');
    setEditDirectManagerId(u.directManagerId || '');
    setEditError(null);
    setModalDeleteConfirm(false);
    setError(null);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editModalUser) return;
    setEditError(null);
    setBusyKey(`edit:${editModalUser.id}`);
    try {
      const normalizedEditCode = normalizeStaffCodeInput(editStaffCode);
      const scopedPrimaryStoreId = editAssignedStoreIds[0] || '';
      const matchedScopedStore = scopedPrimaryStoreId ? storeMap.get(scopedPrimaryStoreId) : undefined;
      const matchedJobTitle = editJobTitleId ? jobTitleMap.get(editJobTitleId) : undefined;
      const nextJobTitleName =
        matchedJobTitle?.name ||
        (editJobTitleId && editJobTitleId === (editModalUser.jobTitleId || '')
          ? editModalUser.jobTitleName || ''
          : '');

      if (isOwner) {
        const nextRole: UserRole =
          editModalUser.id !== currentUser.id && creatableRoles.includes(editRole)
            ? editRole
            : normalizeUserRole(editModalUser.role);
        const nextAssignedStores = canSelectMultipleStoresRole(nextRole) ? editAssignedStoreIds : [];
        const primaryStoreId = nextAssignedStores[0] || '';
        const matchedStore = primaryStoreId ? storeMap.get(primaryStoreId) : undefined;
        const isKioskManagerRole = nextRole === 'chain_manager' || nextRole === 'store_manager';
        const nextAssignedKiosks = isKioskManagerRole
          ? resolveEffectiveAssignedKioskIds({
              assignedStoreIds: nextAssignedStores,
              assignedKioskIds: editModalUser.assignedKioskIds || [],
              kiosks,
            })
          : [];
        const payload: Parameters<typeof onUpdateUser>[1] = {
          staffCode: normalizedEditCode,
          internalName: editInternalName.trim(),
          username: editUsername.trim().toLowerCase(),
          role: nextRole,
          canGoOpening: editCanGoOpening,
          canScheduleOpenings: editCanScheduleOpenings,
          canViewCatalogs: canManageCatalogRole(nextRole) ? true : editCanViewCatalogs,
          allowedWorkspaces: editAllowedWorkspaces,
          defaultWorkspace: resolveDefaultWorkspace(editDefaultWorkspace, editAllowedWorkspaces),
          assignedStoreIds: nextAssignedStores,
          assignedKioskIds: nextAssignedKiosks,
          storeId: primaryStoreId,
          department: matchedStore ? matchedStore.name : editDepartment.trim(),
          jobTitleId: editJobTitleId,
          jobTitleName: nextJobTitleName,
          directManagerId: editDirectManagerId,
        };
        await onUpdateUser(editModalUser.id, payload);
        setEditModalUser(null);
        return;
      }

      if (isChainMgr) {
        const nextRole: UserRole = creatableRoles.includes(editRole)
          ? editRole
          : normalizeUserRole(editModalUser.role);
        const isKioskManagerRole = nextRole === 'store_manager';
        const nextAssignedKiosks = isKioskManagerRole
          ? resolveEffectiveAssignedKioskIds({
              assignedStoreIds: editAssignedStoreIds,
              assignedKioskIds: editModalUser.assignedKioskIds || [],
              kiosks,
            })
          : [];
        const canEditWs = canActorEditWorkspacesForRole(actorRole, nextRole);
        const payload: Parameters<typeof onUpdateUser>[1] = {
          staffCode: normalizedEditCode,
          internalName: editInternalName.trim(),
          username: editUsername.trim().toLowerCase(),
          role: nextRole,
          assignedStoreIds: editAssignedStoreIds,
          assignedKioskIds: nextAssignedKiosks,
          storeId: scopedPrimaryStoreId,
          department: matchedScopedStore ? matchedScopedStore.name : editDepartment.trim(),
          jobTitleId: editJobTitleId,
          jobTitleName: nextJobTitleName,
          canGoOpening: editCanGoOpening,
          canViewCatalogs: canManageCatalogRole(nextRole) ? true : editCanViewCatalogs,
          directManagerId: editDirectManagerId,
        };
        if (canEditWs) {
          payload.allowedWorkspaces = editAllowedWorkspaces;
          payload.defaultWorkspace = resolveDefaultWorkspace(
            editDefaultWorkspace,
            editAllowedWorkspaces
          );
        }
        await onUpdateUser(editModalUser.id, payload);
        setEditModalUser(null);
        return;
      }

      if (isStoreMgr || isShopMgr) {
        const effectiveSelected =
          assignableStoresForActor.length > 0 ? editAssignedStoreIds : [];
        const primaryId = effectiveSelected[0] || editStoreId || '';
        const matched = primaryId ? storeMap.get(primaryId) : undefined;
        const payload: Parameters<typeof onUpdateUser>[1] = {
          staffCode: normalizedEditCode,
          internalName: editInternalName.trim(),
          username: editUsername.trim().toLowerCase(),
          assignedStoreIds: effectiveSelected,
          storeId: primaryId,
          department: matched ? matched.name : editDepartment.trim(),
          jobTitleId: editJobTitleId,
          jobTitleName: nextJobTitleName,
        };
        if (isStoreMgr && creatableRoles.includes(editRole)) {
          payload.role = editRole;
        }
        await onUpdateUser(editModalUser.id, payload);
        setEditModalUser(null);
        return;
      }

      // Full Admin update
      const nextAssignedStores = canSelectMultipleStoresRole(editRole)
        ? editAssignedStoreIds
        : [];
      const primaryStoreId = nextAssignedStores[0] || '';
      const matchedStore = primaryStoreId ? storeMap.get(primaryStoreId) : undefined;
      const isKioskManagerRole = editRole === 'chain_manager' || editRole === 'store_manager';
      const nextAssignedKiosks = isKioskManagerRole
        ? resolveEffectiveAssignedKioskIds({
            assignedStoreIds: nextAssignedStores,
            assignedKioskIds: editModalUser.assignedKioskIds || [],
            kiosks,
          })
        : [];

      const payload: Parameters<typeof onUpdateUser>[1] = {
        staffCode: normalizedEditCode,
        internalName: editInternalName.trim(),
        username: editUsername.trim().toLowerCase(),
        canGoOpening: editCanGoOpening,
        canViewCatalogs: canManageCatalogRole(editRole) ? true : editCanViewCatalogs,
        allowedWorkspaces: editAllowedWorkspaces,
        defaultWorkspace: resolveDefaultWorkspace(editDefaultWorkspace, editAllowedWorkspaces),
        storeId: primaryStoreId,
        department: matchedStore ? matchedStore.name : editDepartment.trim(),
        jobTitleId: editJobTitleId,
        jobTitleName: nextJobTitleName,
        phone: editPhone.trim(),
        linkedEmail: editLinkedEmail.trim().toLowerCase(),
      };

      if (editModalUser.id !== currentUser.id) {
        payload.role = editRole;
        payload.canScheduleOpenings = editCanScheduleOpenings;
        payload.assignedStoreIds = nextAssignedStores;
        payload.assignedKioskIds = nextAssignedKiosks;
        payload.directManagerId = editDirectManagerId;
      } else if (canSelectMultipleStoresRole(normalizeUserRole(editModalUser.role))) {
        payload.assignedStoreIds = nextAssignedStores;
        payload.assignedKioskIds = nextAssignedKiosks;
      }

      await onUpdateUser(editModalUser.id, payload);
      setEditModalUser(null);
    } catch (err) {
      setEditError(formatUserActionError(err, 'Không cập nhật được thông tin người dùng.'));
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusyKey('create');
    try {
      const effectiveRole: UserRole = creatableRoles.includes(role) ? role : 'staff';
      const nextAssignedStores = canSelectMultipleStoresRole(effectiveRole) ? assignedStoreIds : [];
      const primaryStoreId = nextAssignedStores[0] || storeId || '';
      const matchedStore = primaryStoreId ? storeMap.get(primaryStoreId) : undefined;
      const nextAssignedKiosks =
        effectiveRole === 'chain_manager' || effectiveRole === 'store_manager'
          ? resolveEffectiveAssignedKioskIds({
              assignedStoreIds: nextAssignedStores,
              kiosks,
            })
          : [];

      const canEditWs = canActorEditWorkspacesForRole(actorRole, effectiveRole);
      const effectiveAllowedWorkspaces: AppModuleId[] = canEditWs
        ? allowedWorkspaces
        : ['opening', 'takeaway'];
      const effectiveDefaultWorkspace: AppModuleId = canEditWs
        ? resolveDefaultWorkspace(defaultWorkspace, effectiveAllowedWorkspaces)
        : 'takeaway';

      const normalizedCreateCode = normalizeStaffCodeInput(staffCode);
      const matchedJobTitle = jobTitleId ? jobTitleMap.get(jobTitleId) : undefined;

      await onCreateUser({
        staffCode: normalizedCreateCode,
        internalName,
        username,
        role: effectiveRole,
        canScheduleOpenings: canEditSchedulePerm ? canScheduleOpenings : undefined,
        canGoOpening: canEditGoOpening ? canGoOpening : true,
        canViewCatalogs:
          canEditCatalogView && !canManageCatalogRole(effectiveRole)
            ? canViewCatalogs
            : undefined,
        allowedWorkspaces: effectiveAllowedWorkspaces,
        defaultWorkspace: effectiveDefaultWorkspace,
        assignedStoreIds: nextAssignedStores,
        assignedKioskIds: nextAssignedKiosks,
        phone: isFullAdmin ? phone : '',
        storeId: primaryStoreId,
        department: matchedStore ? matchedStore.name : department,
        jobTitleId: jobTitleId || '',
        jobTitleName: matchedJobTitle?.name || '',
        linkedEmail: isFullAdmin ? linkedEmail.trim().toLowerCase() : '',
        directManagerId: isFullAdmin || isOwner || isChainMgr ? directManagerId : undefined,
      });
      setShowCreate(false);
    } catch (err) {
      setError(formatUserActionError(err, 'Không tạo được người dùng.'));
    } finally {
      setBusyKey(null);
    }
  }

  function handleDownloadBackup() {
    setError(null);
    setBackupMsg(null);
    const payload = onExportBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const datePart = formatYMD(new Date());
    a.href = url;
    a.download = `hcn-khai-truong-backup-${datePart}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setBackupMsg(
      `Đã tải bản sao lưu gồm ${payload.users.length} nhân sự và ${payload.openings.length} sự kiện.`
    );
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setBackupMsg(null);
    setBusyKey('import');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      await onImportBackup(parsed);
      setBackupMsg('Đã nhập & đồng bộ dữ liệu từ bản sao lưu JSON lên đám mây.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không đọc được tệp sao lưu JSON.');
    } finally {
      setBusyKey(null);
    }
  }

  const showUsersSection = configSectionMode === 'all' || configSectionMode === 'users';
  const showApprovalsSection = configSectionMode === 'all' || configSectionMode === 'approvals';
  const showSystemSection = configSectionMode === 'all' || configSectionMode === 'system';

  const headerSubtitle = isFullAdmin
    ? 'Quản lý hồ sơ nhân sự, phân quyền vai trò, cấp quyền phân hệ & gán Google'
    : isOwner
    ? 'Tạo, chỉnh sửa phân quyền cấp dưới & gán tài khoản Google vào hồ sơ chưa liên kết'
    : isChainMgr
    ? 'Tạo, sửa, phân quyền cấp dưới & gán tài khoản Google trong các đơn vị phụ trách'
    : isStoreMgr
    ? 'Tạo và quản lý Quản lý quán & Nhân viên thuộc các đơn vị phụ trách'
    : 'Khởi tạo, cập nhật thông tin cơ bản và khóa/mở khóa nhân viên thuộc đơn vị phụ trách';

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      {!hideHeader && showUsersSection && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Quản trị Nhân sự &amp; Tài khoản nội bộ
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{headerSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isFullAdmin && onUpdateStaffCodeConfig && (
              <button
                type="button"
                onClick={openStaffCodeConfigModal}
                className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Hash className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                <span>Cấu hình mã nhân sự</span>
                {missingStaffCodeCount > 0 && (
                  <span className="text-[11px] font-mono tabular-nums font-semibold text-orange-600 dark:text-orange-400">
                    ({missingStaffCodeCount})
                  </span>
                )}
              </button>
            )}

            {showStoreConfigButton && canConfigureStores && onCreateStore && (
              <button
                type="button"
                onClick={() => setStoreConfigOpen(true)}
                className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                <span>Cấu hình Cửa hàng</span>
              </button>
            )}

            {isFullAdmin && configSectionMode === 'all' && (
              <button
                type="button"
                disabled={busyKey === 'sync'}
                onClick={async () => {
                  setError(null);
                  setBackupMsg(null);
                  setBusyKey('sync');
                  try {
                    await onSyncTeamAccess();
                    setBackupMsg(
                      'Đã đồng bộ lại quyền xem lịch và bản đồ cho tất cả tài khoản đang hoạt động.'
                    );
                  } catch (err) {
                    setError(
                      err instanceof Error ? err.message : 'Không thể đồng bộ quyền truy cập.'
                    );
                  } finally {
                    setBusyKey(null);
                  }
                }}
                className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-orange-600 dark:text-orange-400 ${
                    busyKey === 'sync' ? 'animate-spin' : ''
                  }`}
                />
                <span>{busyKey === 'sync' ? 'Đang đồng bộ...' : 'Đồng bộ quyền bản đồ'}</span>
              </button>
            )}

            {canCreateStaff && (
              <button
                type="button"
                onClick={() => {
                  if (showCreate) setShowCreate(false);
                  else openCreateForm();
                }}
                className="min-h-[44px] sm:min-h-0 sm:h-10 px-4 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Khởi tạo người dùng mới</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Shortcut Banner when Pending Join Requests exist in Users-only tab */}
      {configSectionMode === 'users' && canApproveGoogleLink && joinRequests.length > 0 && onGoToSection && (
        <div className="bg-orange-50/70 dark:bg-orange-950/25 border border-orange-200 dark:border-orange-500/40 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-zinc-800 dark:text-zinc-200">
            <Link2 className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
            <span>
              Có <strong className="font-mono tabular-nums">{joinRequests.length}</strong> yêu cầu liên kết tài khoản Google đang chờ duyệt.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onGoToSection('approvals')}
            className="min-h-[44px] sm:min-h-0 sm:h-8 px-3 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Mở Duyệt Google
          </button>
        </div>
      )}

      {/* System Sync & Cloud Backup Card — Admin Only */}
      {showSystemSection && isFullAdmin && (
        <div className="space-y-4">
          {configSectionMode === 'system' && (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900/60 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                  <RefreshCw className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    Đồng bộ quyền xem lịch &amp; bản đồ (Team UID Sync)
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Quét lại toàn bộ hồ sơ đang hoạt động để đồng bộ danh sách quyền truy cập lịch trình, bản đồ điểm bán và phân cụm quầy Takeaway.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={busyKey === 'sync'}
                onClick={async () => {
                  setError(null);
                  setBackupMsg(null);
                  setBusyKey('sync');
                  try {
                    await onSyncTeamAccess();
                    setBackupMsg(
                      'Đã đồng bộ lại quyền xem lịch và bản đồ cho tất cả tài khoản đang hoạt động.'
                    );
                  } catch (err) {
                    setError(
                      err instanceof Error ? err.message : 'Không thể đồng bộ quyền truy cập.'
                    );
                  } finally {
                    setBusyKey(null);
                  }
                }}
                className="min-h-[44px] sm:min-h-0 sm:h-10 px-4 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${busyKey === 'sync' ? 'animate-spin' : ''}`}
                />
                <span>{busyKey === 'sync' ? 'Đang đồng bộ...' : 'Đồng bộ quyền bản đồ ngay'}</span>
              </button>
            </div>
          )}

          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-zinc-950 dark:bg-zinc-800 text-orange-500 flex items-center justify-center shrink-0">
                <Database className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Sao lưu &amp; Phục hồi dữ liệu (JSON)
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Dữ liệu hiện tự động lưu vĩnh viễn trên đám mây khi cập nhật app. Dùng chức năng này để tải bản dự phòng hoặc gộp dữ liệu từ bản cũ.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyKey === 'import'}
                onClick={handleDownloadBackup}
                className="min-h-[44px] sm:min-h-0 sm:h-9 px-3.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                <span>Xuất bản sao lưu JSON</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileSelected}
                className="hidden"
              />
              <button
                type="button"
                disabled={busyKey === 'import'}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] sm:min-h-0 sm:h-9 px-3.5 bg-zinc-950 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 disabled:bg-zinc-400 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{busyKey === 'import' ? 'Đang xử lý...' : 'Nhập dữ liệu từ bản sao lưu'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {backupMsg && (
        <div className="text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/40 rounded-xl px-4 py-2.5 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{backupMsg}</span>
        </div>
      )}

      {error && (
        <div className="text-xs text-red-700 dark:text-red-200 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl px-4 py-2.5">
          {error}
        </div>
      )}

      {showApprovalsSection && canApproveGoogleLink && joinRequests.length === 0 && configSectionMode === 'approvals' && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 text-center">
          <Link2 className="w-7 h-7 text-zinc-300 dark:text-zinc-600 mx-auto mb-2" />
          <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Không có yêu cầu liên kết Google nào đang chờ duyệt
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Khi nhân sự mới đăng nhập Google lần đầu và gửi yêu cầu, thông tin sẽ xuất hiện tại đây để duyệt gán vào hồ sơ.
          </p>
        </div>
      )}

      {/* Pending Google Join Requests — Approve & Link (Admin, Owner, Chain Manager) */}
      {showApprovalsSection && canApproveGoogleLink && joinRequests.length > 0 && (
        <div className="bg-orange-50/70 dark:bg-orange-950/25 border border-orange-200 dark:border-orange-500/40 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-orange-600 dark:text-orange-400" />
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Duyệt người dùng mới &amp; Gán tài khoản Google ({joinRequests.length})
              </h3>
            </div>
            <span className="text-[11px] text-zinc-600 dark:text-zinc-400">
              {isFullAdmin
                ? 'Chọn hồ sơ tạo sẵn để gắn Google hoặc tạo mới trực tiếp và cấp vai trò'
                : 'Chọn hồ sơ nhân sự chưa liên kết Google thuộc phạm vi quản lý của bạn để gán'}
            </span>
          </div>

          <div className="space-y-2.5">
            {joinRequests.map((req) => {
              const unlinkedUsers = users.filter((u) => {
                if (u.linkedUid) return false;
                if (isFullAdmin) return true;
                return (
                  canActorManageRoleRank(actorRole, u.role) &&
                  canManagerManageStaff({
                    actorRole,
                    actorUid: currentUser.linkedUid || '',
                    actorStoreId: currentUser.storeId || '',
                    actorDepartment: currentUser.department || '',
                    actorAssignedStoreIds: currentUser.assignedStoreIds || [],
                    target: u,
                  })
                );
              });
              const selectedStaffId =
                selectedStaffForReq[req.uid] &&
                unlinkedUsers.some((u) => u.id === selectedStaffForReq[req.uid])
                  ? selectedStaffForReq[req.uid]
                  : unlinkedUsers[0]?.id || '';
              const matchedProfile = unlinkedUsers.find((u) => u.id === selectedStaffId);
              const isCreateNew = isFullAdmin
                ? createModeForReq[req.uid] !== undefined
                  ? createModeForReq[req.uid]
                  : unlinkedUsers.length === 0
                : false;
              const rawAssignedRole: UserRole = normalizeUserRole(
                selectedRoleForReq[req.uid] || matchedProfile?.role || 'staff'
              );
              const assignedRole: UserRole = creatableRoles.includes(rawAssignedRole)
                ? rawAssignedRole
                : matchedProfile && creatableRoles.includes(normalizeUserRole(matchedProfile.role))
                ? normalizeUserRole(matchedProfile.role)
                : 'staff';
              const assignedCanSchedule =
                selectedCanScheduleForReq[req.uid] ??
                (!isCreateNew && matchedProfile
                  ? resolveCanScheduleOpenings(assignedRole, matchedProfile.canScheduleOpenings)
                  : defaultCanScheduleOpeningsForRole(assignedRole));
              const assignedCanGoOpening =
                selectedCanGoOpeningForReq[req.uid] ??
                (!isCreateNew && matchedProfile ? matchedProfile.canGoOpening !== false : true);
              const assignedCanViewCatalogs =
                selectedCanViewCatalogsForReq[req.uid] ??
                (!isCreateNew && matchedProfile
                  ? resolveCanViewCatalogs(assignedRole, matchedProfile.canViewCatalogs)
                  : canManageCatalogRole(assignedRole));
              const baseReqWorkspaces =
                !isCreateNew && matchedProfile
                  ? resolveAllowedWorkspaces(matchedProfile.allowedWorkspaces)
                  : (['opening', 'takeaway'] as AppModuleId[]);
              const assignedWorkspacesReq =
                selectedWorkspacesForReq[req.uid] ?? baseReqWorkspaces;
              const assignedDefaultWorkspaceReq = resolveDefaultWorkspace(
                selectedDefaultWorkspaceForReq[req.uid] ??
                  (!isCreateNew && matchedProfile ? matchedProfile.defaultWorkspace : 'takeaway'),
                assignedWorkspacesReq
              );
              const assignedStoresReq =
                selectedStoresForReq[req.uid] ??
                (!isCreateNew && matchedProfile ? resolveEffectiveUserStoreIds(matchedProfile) : []);
              const defaultReqCode = effectiveCodeConfig.enabled
                ? computeNextAvailableStaffCode(effectiveCodeConfig, users).code
                : '';
              const newForm = newUserFormForReq[req.uid] || {
                staffCode: defaultReqCode,
                internalName: req.displayName || req.email.split('@')[0],
                username: slugifyUsername(req.displayName || req.email.split('@')[0]),
                storeId: '',
                department: req.note || '',
                phone: req.phone || '',
              };
              const canEditReqWorkspaces = canActorEditWorkspacesForRole(actorRole, assignedRole);

              return (
                <div
                  key={req.uid}
                  className="bg-white dark:bg-zinc-900 border border-orange-200 dark:border-orange-500/40 rounded-xl p-3.5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        {req.displayName || req.email}
                      </div>
                      <div className="text-xs font-mono text-zinc-600 dark:text-zinc-400">
                        {req.email}
                      </div>
                      {(req.phone || req.note) && (
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {[req.phone ? `SĐT: ${req.phone}` : '', req.note ? `Ghi chú: ${req.note}` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </div>

                    {isFullAdmin && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setCreateModeForReq((prev) => ({ ...prev, [req.uid]: false }))
                          }
                          disabled={unlinkedUsers.length === 0}
                          className={`h-8 px-2.5 text-[11px] font-medium rounded-lg border cursor-pointer disabled:opacity-40 ${
                            !isCreateNew
                              ? 'bg-orange-600 border-orange-600 text-white'
                              : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                          }`}
                        >
                          Gắn hồ sơ có sẵn
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCreateModeForReq((prev) => ({ ...prev, [req.uid]: true }))
                          }
                          className={`h-8 px-2.5 text-[11px] font-medium rounded-lg border cursor-pointer ${
                            isCreateNew
                              ? 'bg-orange-600 border-orange-600 text-white'
                              : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                          }`}
                        >
                          Tạo hồ sơ mới
                        </button>
                      </div>
                    )}
                  </div>

                  {!isCreateNew ? (
                    unlinkedUsers.length === 0 ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 px-3.5 py-2.5">
                        <p className="text-xs text-zinc-600 dark:text-zinc-400">
                          Chưa có hồ sơ nhân sự chưa liên kết Google nào trong phạm vi quản lý của bạn. Vui lòng tạo hồ sơ ở mục <strong>Người dùng</strong> trước khi gán tài khoản Google.
                        </p>
                        <button
                          type="button"
                          disabled={busyKey === `req:${req.uid}`}
                          onClick={async () => {
                            setError(null);
                            setBusyKey(`req:${req.uid}`);
                            try {
                              await onDismissJoinRequest(req.uid);
                            } finally {
                              setBusyKey(null);
                            }
                          }}
                          className="min-h-[36px] px-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs rounded-lg cursor-pointer shrink-0"
                        >
                          Từ chối
                        </button>
                      </div>
                    ) : (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={selectedStaffId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            const nextProf = unlinkedUsers.find((u) => u.id === nextId);
                            setSelectedStaffForReq((prev) => ({ ...prev, [req.uid]: nextId }));
                            if (nextProf) {
                              const nextRole = normalizeUserRole(nextProf.role);
                              setSelectedRoleForReq((prev) => ({ ...prev, [req.uid]: nextRole }));
                              setSelectedCanScheduleForReq((prev) => ({
                                ...prev,
                                [req.uid]: resolveCanScheduleOpenings(
                                  nextRole,
                                  nextProf.canScheduleOpenings
                                ),
                              }));
                              setSelectedCanGoOpeningForReq((prev) => ({
                                ...prev,
                                [req.uid]: nextProf.canGoOpening !== false,
                              }));
                              setSelectedCanViewCatalogsForReq((prev) => ({
                                ...prev,
                                [req.uid]: resolveCanViewCatalogs(
                                  nextRole,
                                  nextProf.canViewCatalogs
                                ),
                              }));
                              const nextReqWs = resolveAllowedWorkspaces(nextProf.allowedWorkspaces);
                              setSelectedWorkspacesForReq((prev) => ({
                                ...prev,
                                [req.uid]: nextReqWs,
                              }));
                              setSelectedDefaultWorkspaceForReq((prev) => ({
                                ...prev,
                                [req.uid]: resolveDefaultWorkspace(nextProf.defaultWorkspace, nextReqWs),
                              }));
                              setSelectedStoresForReq((prev) => ({
                                ...prev,
                                [req.uid]: resolveEffectiveUserStoreIds(nextProf),
                              }));
                            }
                          }}
                          className="h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100 flex-1 min-w-[200px]"
                        >
                          {unlinkedUsers.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.staffCode ? `[${u.staffCode}] ` : ''}
                              {u.internalName} ({u.username}) · {roleLabel(normalizeUserRole(u.role))}
                            </option>
                          ))}
                        </select>

                        <select
                          value={assignedRole}
                          onChange={(e) => {
                            const nextRole = e.target.value as UserRole;
                            setSelectedRoleForReq((prev) => ({
                              ...prev,
                              [req.uid]: nextRole,
                            }));
                            setSelectedCanScheduleForReq((prev) => ({
                              ...prev,
                              [req.uid]: defaultCanScheduleOpeningsForRole(nextRole),
                            }));
                          }}
                          aria-label="Cấp vai trò khi duyệt"
                          className="h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 font-medium"
                        >
                          {renderRoleOptions(creatableRoles)}
                        </select>

                        {canEditGoOpening && (
                          <label className="h-9 px-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg inline-flex items-center gap-2 text-xs text-zinc-800 dark:text-zinc-200 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={assignedCanGoOpening}
                              onChange={(e) =>
                                setSelectedCanGoOpeningForReq((prev) => ({
                                  ...prev,
                                  [req.uid]: e.target.checked,
                                }))
                              }
                              className="accent-orange-600 rounded"
                            />
                            <span>Có thể đi khai trương</span>
                          </label>
                        )}

                        {canEditSchedulePerm && (
                          <label className="h-9 px-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg inline-flex items-center gap-2 text-xs text-zinc-800 dark:text-zinc-200 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={assignedCanSchedule}
                              onChange={(e) =>
                                setSelectedCanScheduleForReq((prev) => ({
                                  ...prev,
                                  [req.uid]: e.target.checked,
                                }))
                              }
                              className="accent-orange-600 rounded"
                            />
                            <span>Cho phép tạo &amp; xếp lịch</span>
                          </label>
                        )}

                        {canEditCatalogView && !canManageCatalogRole(assignedRole) && (
                          <label className="h-9 px-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg inline-flex items-center gap-2 text-xs text-zinc-800 dark:text-zinc-200 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={assignedCanViewCatalogs}
                              onChange={(e) =>
                                setSelectedCanViewCatalogsForReq((prev) => ({
                                  ...prev,
                                  [req.uid]: e.target.checked,
                                }))
                              }
                              className="accent-orange-600 rounded"
                            />
                            <span>Xem nhóm Danh mục</span>
                          </label>
                        )}

                        <button
                          type="button"
                          disabled={busyKey === `req:${req.uid}` || !selectedStaffId}
                          onClick={async () => {
                            setError(null);
                            setBusyKey(`req:${req.uid}`);
                            try {
                              const finalStoresReq = canSelectMultipleStoresRole(assignedRole)
                                ? assignedStoresReq
                                : [];
                              const resolvedKiosks =
                                assignedRole === 'chain_manager' || assignedRole === 'store_manager'
                                  ? resolveEffectiveAssignedKioskIds({
                                      assignedStoreIds: finalStoresReq,
                                      assignedKioskIds: matchedProfile?.assignedKioskIds || [],
                                      kiosks,
                                    })
                                  : [];
                              await onLinkGoogleAccount(
                                selectedStaffId,
                                req.uid,
                                req.email,
                                assignedRole,
                                canEditSchedulePerm ? assignedCanSchedule : undefined,
                                canEditGoOpening ? assignedCanGoOpening : undefined,
                                resolvedKiosks,
                                finalStoresReq,
                                canEditReqWorkspaces ? assignedWorkspacesReq : undefined,
                                canEditReqWorkspaces ? assignedDefaultWorkspaceReq : undefined,
                                canEditCatalogView && !canManageCatalogRole(assignedRole)
                                  ? assignedCanViewCatalogs
                                  : undefined
                              );
                            } catch (err) {
                              setError(
                                err instanceof Error ? err.message : 'Không thể duyệt tài khoản.'
                              );
                            } finally {
                              setBusyKey(null);
                            }
                          }}
                          className="min-h-[44px] sm:min-h-0 sm:h-9 px-3.5 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-300 text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Duyệt &amp; Gán Google
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `req:${req.uid}`}
                          onClick={async () => {
                            setError(null);
                            setBusyKey(`req:${req.uid}`);
                            try {
                              await onDismissJoinRequest(req.uid);
                            } finally {
                              setBusyKey(null);
                            }
                          }}
                          className="min-h-[44px] sm:min-h-0 sm:h-9 px-2.5 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs rounded-lg cursor-pointer"
                        >
                          Từ chối
                        </button>
                      </div>

                      {canEditReqWorkspaces &&
                        renderWorkspaceAccessSelector({
                          selectedWorkspaces: assignedWorkspacesReq,
                          defaultWorkspace: assignedDefaultWorkspaceReq,
                          onToggleWorkspace: (modId) => {
                            const nextWs = toggleWorkspaceInList(assignedWorkspacesReq, modId);
                            setSelectedWorkspacesForReq((prev) => ({ ...prev, [req.uid]: nextWs }));
                            setSelectedDefaultWorkspaceForReq((prev) => ({
                              ...prev,
                              [req.uid]: resolveDefaultWorkspace(assignedDefaultWorkspaceReq, nextWs),
                            }));
                          },
                          onChangeDefault: (modId) =>
                            setSelectedDefaultWorkspaceForReq((prev) => ({ ...prev, [req.uid]: modId })),
                        })}

                      {canSelectMultipleStoresRole(assignedRole) &&
                        renderStoreMultiSelect(
                          isFullAdmin || isOwner ? stores : assignableStoresForActor,
                          kiosks,
                          assignedStoresReq,
                          matchedProfile?.assignedKioskIds || [],
                          (sId) => {
                            setSelectedStoresForReq((prev) => {
                              const cur = prev[req.uid] || assignedStoresReq;
                              return {
                                ...prev,
                                [req.uid]: cur.includes(sId)
                                  ? cur.filter((id) => id !== sId)
                                  : [...cur, sId],
                              };
                            });
                          },
                          false,
                          assignedRole === 'chain_manager' || assignedRole === 'store_manager'
                        )}
                    </div>
                    )
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
                        <ClearableInput
                          type="text"
                          value={newForm.staffCode ?? ''}
                          onChange={(e) =>
                            setNewUserFormForReq((prev) => ({
                              ...prev,
                              [req.uid]: {
                                ...newForm,
                                staffCode: e.target.value.toUpperCase(),
                              },
                            }))
                          }
                          onClear={() =>
                            setNewUserFormForReq((prev) => ({
                              ...prev,
                              [req.uid]: { ...newForm, staffCode: '' },
                            }))
                          }
                          clearButtonLabel="Xóa mã nhân viên"
                          placeholder={defaultReqCode || 'Mã NV (tự sinh)'}
                          className="w-full h-9 px-2.5 text-xs font-mono uppercase tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                        />
                        <ClearableInput
                          type="text"
                          value={newForm.internalName}
                          onChange={(e) =>
                            setNewUserFormForReq((prev) => ({
                              ...prev,
                              [req.uid]: { ...newForm, internalName: e.target.value },
                            }))
                          }
                          onClear={() =>
                            setNewUserFormForReq((prev) => ({
                              ...prev,
                              [req.uid]: { ...newForm, internalName: '' },
                            }))
                          }
                          clearButtonLabel="Xóa tên nhân sự"
                          placeholder="Tên nhân sự *"
                          className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                        />
                        <ClearableInput
                          type="text"
                          value={newForm.username}
                          onChange={(e) =>
                            setNewUserFormForReq((prev) => ({
                              ...prev,
                              [req.uid]: { ...newForm, username: e.target.value },
                            }))
                          }
                          onClear={() =>
                            setNewUserFormForReq((prev) => ({
                              ...prev,
                              [req.uid]: { ...newForm, username: '' },
                            }))
                          }
                          clearButtonLabel="Xóa tên đăng nhập"
                          placeholder="Tên đăng nhập *"
                          className="w-full h-9 px-2.5 text-xs font-mono bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                        />
                        <select
                          value={assignedRole}
                          onChange={(e) => {
                            const nextRole = e.target.value as UserRole;
                            setSelectedRoleForReq((prev) => ({
                              ...prev,
                              [req.uid]: nextRole,
                            }));
                            setSelectedCanScheduleForReq((prev) => ({
                              ...prev,
                              [req.uid]: defaultCanScheduleOpeningsForRole(nextRole),
                            }));
                          }}
                          className="h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 font-medium"
                        >
                          {renderRoleOptions()}
                        </select>
                        {stores.length > 0 ? (
                          <select
                            value={newForm.storeId}
                            onChange={(e) => {
                              const nextSId = e.target.value;
                              const st = storeMap.get(nextSId);
                              setNewUserFormForReq((prev) => ({
                                ...prev,
                                [req.uid]: {
                                  ...newForm,
                                  storeId: nextSId,
                                  department: st ? st.name : newForm.department,
                                },
                              }));
                            }}
                            className="h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                          >
                            <option value="">— Chọn Đơn vị / Bộ phận —</option>
                            {stores.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.code ? `${st.code} · ${st.name}` : st.name} ({unitTypeLabel(st.unitType)})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <ClearableInput
                            type="text"
                            value={newForm.department}
                            onChange={(e) =>
                              setNewUserFormForReq((prev) => ({
                                ...prev,
                                [req.uid]: { ...newForm, department: e.target.value },
                              }))
                            }
                            onClear={() =>
                              setNewUserFormForReq((prev) => ({
                                ...prev,
                                [req.uid]: { ...newForm, department: '' },
                              }))
                            }
                            clearButtonLabel="Xóa bộ phận"
                            placeholder="Cửa hàng / Bộ phận"
                            className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                          />
                        )}
                        <ClearableInput
                          type="text"
                          value={newForm.phone}
                          onChange={(e) =>
                            setNewUserFormForReq((prev) => ({
                              ...prev,
                              [req.uid]: { ...newForm, phone: e.target.value },
                            }))
                          }
                          onClear={() =>
                            setNewUserFormForReq((prev) => ({
                              ...prev,
                              [req.uid]: { ...newForm, phone: '' },
                            }))
                          }
                          clearButtonLabel="Xóa số điện thoại"
                          placeholder="Số điện thoại"
                          className="w-full h-9 px-2.5 text-xs font-mono bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                        />
                      </div>

                      {renderWorkspaceAccessSelector({
                        selectedWorkspaces: assignedWorkspacesReq,
                        defaultWorkspace: assignedDefaultWorkspaceReq,
                        onToggleWorkspace: (modId) => {
                          const nextWs = toggleWorkspaceInList(assignedWorkspacesReq, modId);
                          setSelectedWorkspacesForReq((prev) => ({ ...prev, [req.uid]: nextWs }));
                          setSelectedDefaultWorkspaceForReq((prev) => ({
                            ...prev,
                            [req.uid]: resolveDefaultWorkspace(assignedDefaultWorkspaceReq, nextWs),
                          }));
                        },
                        onChangeDefault: (modId) =>
                          setSelectedDefaultWorkspaceForReq((prev) => ({ ...prev, [req.uid]: modId })),
                      })}

                      {canSelectMultipleStoresRole(assignedRole) &&
                        renderStoreMultiSelect(
                          stores,
                          kiosks,
                          assignedStoresReq,
                          [],
                          (sId) => {
                            setSelectedStoresForReq((prev) => {
                              const cur = prev[req.uid] || assignedStoresReq;
                              return {
                                ...prev,
                                [req.uid]: cur.includes(sId)
                                  ? cur.filter((id) => id !== sId)
                                  : [...cur, sId],
                              };
                            });
                          },
                          false,
                          assignedRole === 'chain_manager' || assignedRole === 'store_manager'
                        )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="h-9 px-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg inline-flex items-center gap-2 text-xs text-zinc-800 dark:text-zinc-200 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={assignedCanGoOpening}
                              onChange={(e) =>
                                setSelectedCanGoOpeningForReq((prev) => ({
                                  ...prev,
                                  [req.uid]: e.target.checked,
                                }))
                              }
                              className="accent-orange-600 rounded"
                            />
                            <span>Có thể đi khai trương</span>
                          </label>
                          <label className="h-9 px-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg inline-flex items-center gap-2 text-xs text-zinc-800 dark:text-zinc-200 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={assignedCanSchedule}
                              onChange={(e) =>
                                setSelectedCanScheduleForReq((prev) => ({
                                  ...prev,
                                  [req.uid]: e.target.checked,
                                }))
                              }
                              className="accent-orange-600 rounded"
                            />
                            <span>Cho phép tạo &amp; xếp lịch khai trương</span>
                          </label>
                        </div>
                        <div className="flex items-center gap-2 ml-auto">
                          <button
                            type="button"
                            disabled={busyKey === `req:${req.uid}`}
                            onClick={async () => {
                              setError(null);
                              setBusyKey(`req:${req.uid}`);
                              try {
                                await onDismissJoinRequest(req.uid);
                              } finally {
                                setBusyKey(null);
                              }
                            }}
                            className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs rounded-lg cursor-pointer"
                          >
                            Từ chối
                          </button>
                          <button
                            type="button"
                            disabled={
                              busyKey === `req:${req.uid}` ||
                              !newForm.internalName.trim() ||
                              !newForm.username.trim()
                            }
                            onClick={async () => {
                              setError(null);
                              setBusyKey(`req:${req.uid}`);
                              try {
                                const finalStoresReq = canSelectMultipleStoresRole(assignedRole)
                                  ? assignedStoresReq.length > 0
                                    ? assignedStoresReq
                                    : newForm.storeId
                                    ? [newForm.storeId]
                                    : []
                                  : [];
                                const primaryStoreId = finalStoresReq[0] || newForm.storeId || '';
                                const resolvedKiosks =
                                  assignedRole === 'chain_manager' || assignedRole === 'store_manager'
                                    ? resolveEffectiveAssignedKioskIds({
                                        assignedStoreIds: finalStoresReq,
                                        kiosks,
                                      })
                                    : [];
                                await onApproveAndCreateUser({
                                  uid: req.uid,
                                  email: req.email,
                                  staffCode: newForm.staffCode
                                    ? normalizeStaffCodeInput(newForm.staffCode)
                                    : undefined,
                                  internalName: newForm.internalName,
                                  username: newForm.username,
                                  role: assignedRole,
                                  canScheduleOpenings: assignedCanSchedule,
                                  canGoOpening: assignedCanGoOpening,
                                  allowedWorkspaces: assignedWorkspacesReq,
                                  defaultWorkspace: assignedDefaultWorkspaceReq,
                                  assignedStoreIds: finalStoresReq,
                                  assignedKioskIds: resolvedKiosks,
                                  storeId: primaryStoreId,
                                  department: newForm.department,
                                  phone: newForm.phone,
                                });
                              } catch (err) {
                                setError(
                                  err instanceof Error
                                    ? err.message
                                    : 'Không thể tạo và duyệt người dùng.'
                                );
                              } finally {
                                setBusyKey(null);
                              }
                            }}
                            className="min-h-[44px] sm:min-h-0 sm:h-9 px-3.5 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-300 text-white text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            Tạo hồ sơ, Duyệt &amp; Cấp vai trò
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Create Staff Form */}
      {showUsersSection && showCreate && canCreateStaff && (() => {
        const effectiveCreateRole: UserRole = creatableRoles.includes(role) ? role : 'staff';
        const canEditCreateWs = canActorEditWorkspacesForRole(actorRole, effectiveCreateRole);
        const canSetCreateCatalogView =
          canEditCatalogView && !canManageCatalogRole(effectiveCreateRole);
        return (
        <form
          onSubmit={handleCreate}
          className="bg-white dark:bg-zinc-900 border border-orange-300 dark:border-orange-500/50 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Cấp hồ sơ nhân sự mới
              </h3>
              {!isFullAdmin && (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {isOwner
                    ? 'Chủ đầu tư có thể khởi tạo các vai trò cấp dưới và gán tài khoản Google đang chờ duyệt.'
                    : isChainMgr
                    ? 'Quản lý chuỗi có thể khởi tạo Quản lý cửa hàng, Quản lý quán hoặc Nhân viên thuộc các đơn vị phụ trách và gán Google sau.'
                    : isStoreMgr
                    ? 'Quản lý cửa hàng có thể khởi tạo Quản lý quán hoặc Nhân viên thuộc các đơn vị phụ trách.'
                    : 'Hồ sơ được khởi tạo với vai trò Nhân viên thuộc đơn vị bạn phụ trách.'}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Mã nhân viên{' '}
                  {effectiveCodeConfig.enabled && (
                    <span className="font-normal text-zinc-400 dark:text-zinc-500">(tự sinh)</span>
                  )}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      setStaffCode(computeNextAvailableStaffCode(effectiveCodeConfig, users).code);
                    } catch {
                      // ignore
                    }
                  }}
                  className="text-[11px] font-medium text-orange-600 dark:text-orange-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Tự sinh mã</span>
                </button>
              </div>
              <ClearableInput
                type="text"
                value={staffCode}
                onChange={(e) => setStaffCode(e.target.value.toUpperCase())}
                onClear={() => setStaffCode('')}
                clearButtonLabel="Xóa mã nhân viên"
                placeholder={
                  effectiveCodeConfig.enabled ? 'Để trống sẽ tự sinh theo cấu hình' : 'VD: NV-0001'
                }
                className={`w-full h-10 px-3 text-sm font-mono uppercase tabular-nums bg-white dark:bg-zinc-950 border rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none ${
                  createCodeDuplicate
                    ? 'border-red-500 focus:border-red-600'
                    : 'border-zinc-300 dark:border-zinc-700 focus:border-orange-600'
                }`}
              />
              {createCodeDuplicate && (
                <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">
                  Mã nhân viên này đã tồn tại trên hệ thống.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Tên người dùng nội bộ <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <ClearableInput
                type="text"
                required
                value={internalName}
                onChange={(e) => setInternalName(e.target.value)}
                onClear={() => setInternalName('')}
                clearButtonLabel="Xóa tên người dùng"
                placeholder="Ví dụ: Trần Văn An"
                className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Tên đăng nhập nội bộ <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <ClearableInput
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onClear={() => setUsername('')}
                clearButtonLabel="Xóa tên đăng nhập"
                placeholder="tranvanan"
                className="w-full h-10 px-3 text-sm font-mono bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              />
            </div>

            {creatableRoles.length > 1 && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Phân vai trò
                </label>
                <select
                  value={effectiveCreateRole}
                  onChange={(e) => {
                    const nextRole = e.target.value as UserRole;
                    setRole(nextRole);
                    if (canEditSchedulePerm) {
                      setCanScheduleOpenings(defaultCanScheduleOpeningsForRole(nextRole));
                    }
                  }}
                  className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                >
                  {renderRoleOptions(creatableRoles)}
                </select>
              </div>
            )}

            {activeJobTitles.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Chức danh (tùy chọn)
                </label>
                <select
                  value={jobTitleId}
                  onChange={(e) => setJobTitleId(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                >
                  <option value="">— Chưa chọn chức danh —</option>
                  {activeJobTitles.map((jt) => (
                    <option key={jt.id} value={jt.id}>
                      {jt.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {isShopMgr && assignableStoresForActor.length === 0 && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Bộ phận / Cửa hàng
                </label>
                <ClearableInput
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  onClear={() => setDepartment('')}
                  clearButtonLabel="Xóa bộ phận"
                  placeholder="Tên cửa hàng / bộ phận"
                  className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                />
              </div>
            )}

            {(isFullAdmin || isOwner) && canSelectMultipleStoresRole(effectiveCreateRole) && assignedStoreIds.length === 0 && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Tên bộ phận khác (nếu chưa gắn Đơn vị)
                </label>
                <ClearableInput
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  onClear={() => setDepartment('')}
                  clearButtonLabel="Xóa bộ phận"
                  placeholder="Ví dụ: Quán Khai Trương"
                  className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                />
              </div>
            )}

            {isFullAdmin && (
              <>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Số điện thoại
                  </label>
                  <ClearableInput
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    onClear={() => setPhone('')}
                    clearButtonLabel="Xóa số điện thoại"
                    placeholder="090..."
                    className="w-full h-10 px-3 text-sm font-mono bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Email Google liên kết (tùy chọn)
                  </label>
                  <ClearableInput
                    type="email"
                    value={linkedEmail}
                    onChange={(e) => setLinkedEmail(e.target.value)}
                    onClear={() => setLinkedEmail('')}
                    clearButtonLabel="Xóa email liên kết"
                    placeholder="nhanvien@example.com"
                    className="w-full h-10 px-3 text-sm font-mono bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                  />
                </div>
              </>
            )}

            {(isFullAdmin || isOwner || isChainMgr) && (() => {
              const targetRank = getRoleHierarchyRank(effectiveCreateRole);
              const eligibleManagers = users
                .filter(
                  (cand) =>
                    cand.isActive && getRoleHierarchyRank(cand.role) > targetRank
                )
                .sort((a, b) => a.internalName.localeCompare(b.internalName, 'vi'));
              return (
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Quản lý trực tiếp (tùy chọn)
                  </label>
                  <select
                    value={directManagerId}
                    onChange={(e) => setDirectManagerId(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                  >
                    <option value="">Mặc định theo đơn vị phụ trách</option>
                    {eligibleManagers.map((mgr) => (
                      <option key={mgr.id} value={mgr.id}>
                        {mgr.internalName} ({roleLabel(normalizeUserRole(mgr.role))})
                      </option>
                    ))}
                  </select>
                </div>
              );
            })()}
          </div>

          {(canEditGoOpening || canEditSchedulePerm || canSetCreateCatalogView) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {canEditGoOpening && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Có thể đi khai trương
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Hiển thị trong danh sách nhân sự được phân công đi khai trương.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={canGoOpening}
                    aria-label="Cho phép chọn nhân sự đi khai trương"
                    onClick={() => setCanGoOpening((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      canGoOpening ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                        canGoOpening ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              )}

              {canEditSchedulePerm && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Cho phép tạo &amp; xếp lịch khai trương
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Bật sẵn cho Admin, Owner, QL chuỗi; tắt mặc định với cấp dưới.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={canScheduleOpenings}
                    aria-label="Cho phép tạo và xếp lịch khai trương cho tài khoản mới"
                    onClick={() => setCanScheduleOpenings((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      canScheduleOpenings ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                        canScheduleOpenings ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              )}

              {canSetCreateCatalogView && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Hiển thị nhóm Danh mục (chỉ xem)
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Cho phép xem danh mục Đơn vị, Ca làm việc, Chức danh, Loại ngày nghỉ.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={canViewCatalogs}
                    aria-label="Hiển thị nhóm Danh mục cho tài khoản mới"
                    onClick={() => setCanViewCatalogs((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      canViewCatalogs ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                        canViewCatalogs ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              )}
            </div>
          )}

          {canEditCreateWs &&
            renderWorkspaceAccessSelector({
              selectedWorkspaces: allowedWorkspaces,
              defaultWorkspace,
              onToggleWorkspace: (modId) => {
                const nextWs = toggleWorkspaceInList(allowedWorkspaces, modId);
                setAllowedWorkspaces(nextWs);
                setDefaultWorkspace((prev) => resolveDefaultWorkspace(prev, nextWs));
              },
              onChangeDefault: (modId) => setDefaultWorkspace(modId),
            })}

          {canSelectMultipleStoresRole(effectiveCreateRole) &&
            (assignableStoresForActor.length > 0 || isFullAdmin || isOwner || isChainMgr || isStoreMgr) &&
            renderStoreMultiSelect(
              assignableStoresForActor,
              kiosks,
              assignedStoreIds,
              [],
              (sId) =>
                setAssignedStoreIds((prev) =>
                  prev.includes(sId) ? prev.filter((id) => id !== sId) : [...prev, sId]
                ),
              false,
              effectiveCreateRole === 'chain_manager' || effectiveCreateRole === 'store_manager'
            )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="min-h-[44px] sm:min-h-0 sm:h-9 px-4 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-medium rounded-lg cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busyKey === 'create'}
              className="min-h-[44px] sm:min-h-0 sm:h-9 px-4 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{busyKey === 'create' ? 'Đang tạo...' : 'Tạo hồ sơ'}</span>
            </button>
          </div>
        </form>
        );
      })()}

      {/* User Directory: Filter/Sort Controls + Streamlined Outer List */}
      {showUsersSection && (
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
        {visibleUsers.length > 0 && (
          <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/30 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2">
              <div className="relative lg:col-span-4">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <ClearableInput
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onClear={() => setSearchQuery('')}
                  clearButtonLabel="Xóa từ khóa tìm nhân sự"
                  placeholder="Tìm mã NV, tên, username, SĐT, email..."
                  className="w-full h-10 pl-8 pr-8 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                />
              </div>

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as UserRole | 'all')}
                aria-label="Lọc nhân sự theo vai trò"
                className="lg:col-span-2 h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-800 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              >
                <option value="all">Tất cả vai trò</option>
                {renderRoleOptions()}
              </select>

              <select
                value={storeFilter}
                onChange={(e) => setStoreFilter(e.target.value)}
                aria-label="Lọc nhân sự theo cửa hàng"
                className="lg:col-span-2 h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-800 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              >
                <option value="all">Tất cả đơn vị</option>
                <option value="__unassigned__">Chưa gắn đơn vị</option>
                {(isFullAdmin || isOwner ? stores : assignableStoresForActor).map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.code ? `${st.code} · ${st.name}` : st.name}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StaffStatusFilter)}
                aria-label="Lọc nhân sự theo trạng thái"
                className="lg:col-span-2 h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-800 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              >
                <option value="all">Tất cả trạng thái</option>
                <option value="active">Đang hoạt động</option>
                <option value="locked">Đã khóa</option>
                <option value="unlinked">Chưa gắn Google</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as StaffSortOption)}
                aria-label="Sắp xếp danh sách nhân sự"
                className="lg:col-span-2 h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-800 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              >
                <option value="default">Mặc định (Vai trò &amp; Tên)</option>
                <option value="code_asc">Mã NV (A → Z)</option>
                <option value="code_desc">Mã NV (Z → A)</option>
                <option value="name_asc">Tên (A → Z)</option>
                <option value="name_desc">Tên (Z → A)</option>
                <option value="newest">Mới tạo gần đây</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <div className="flex items-center gap-2 font-mono tabular-nums">
                <SlidersHorizontal className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                <span>
                  Đang hiện <strong className="text-zinc-900 dark:text-zinc-100">{filteredUsers.length}</strong> /{' '}
                  {visibleUsers.length} nhân sự
                </span>
              </div>

              {hasActiveDirectoryFilters && (
                <button
                  type="button"
                  onClick={resetDirectoryFilters}
                  className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Xóa bộ lọc</span>
                </button>
              )}
            </div>
          </div>
        )}

        {visibleUsers.length === 0 ? (
          <div className="p-8 text-center">
            <UserPlus className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              Chưa có nhân viên nào thuộc phạm vi quản lý của bạn
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Nhấn &quot;Khởi tạo người dùng mới&quot; để thêm hồ sơ nhân sự mới.
            </p>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Search className="w-7 h-7 text-zinc-300 dark:text-zinc-600 mx-auto" />
            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Không tìm thấy nhân sự phù hợp bộ lọc
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Thử thay đổi từ khóa, vai trò, cửa hàng hoặc trạng thái tài khoản.
            </p>
            <button
              type="button"
              onClick={resetDirectoryFilters}
              className="mt-1 min-h-[40px] px-3.5 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Xóa bộ lọc</span>
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Card Directory */}
            <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800">
              {filteredUsers.map((u) => {
                const normalizedRole = normalizeUserRole(u.role);
                const isSelf = u.id === currentUser.id;
                const canOpening = u.canGoOpening !== false;
                const storeOrDeptLabel = getDisplayStoreOrDept(u);
                const assignedStoresSummary = getAssignedStoresSummary(u);

                return (
                  <div
                    key={`m_${u.id}`}
                    className={`p-4 flex items-start justify-between gap-3 ${
                      !u.isActive ? 'bg-zinc-50/60 dark:bg-zinc-950/40 opacity-85' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <UserAvatar
                        name={u.internalName}
                        avatarDataUrl={u.avatarDataUrl}
                        size="md"
                        className="mt-0.5"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          {u.staffCode && (
                            <span className="font-mono text-xs font-semibold tabular-nums text-orange-700 dark:text-orange-400">
                              {u.staffCode}
                            </span>
                          )}
                          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {u.internalName}{' '}
                            {isSelf && (
                              <span className="text-xs font-normal text-orange-600 dark:text-orange-400">
                                (Bạn)
                              </span>
                            )}
                          </span>
                        <span
                          className={`text-xs font-semibold ${
                            u.isActive
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          {u.isActive ? 'Hoạt động' : 'Đã khóa'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="font-medium text-zinc-700 dark:text-zinc-300">
                          {roleLabel(normalizedRole)}
                        </span>
                        {u.jobTitleName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-zinc-700 dark:text-zinc-300">
                              {u.jobTitleName}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-zinc-700 dark:text-zinc-300">
                          {u.username}
                        </span>
                        {storeOrDeptLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{storeOrDeptLabel}</span>
                          </>
                        )}
                        {isFullAdmin && u.phone && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{u.phone}</span>
                          </>
                        )}
                        {!canOpening && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 dark:text-amber-400 font-medium">
                              Không đi khai trương
                            </span>
                          </>
                        )}
                      </div>

                      <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
                        Phân hệ:{' '}
                        <span className="font-medium text-zinc-800 dark:text-zinc-200">
                          {formatModulesSummary(u.allowedWorkspaces)}
                        </span>
                      </div>

                      {assignedStoresSummary && (
                        <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
                          Phụ trách: <span className="font-medium text-zinc-800 dark:text-zinc-200">{assignedStoresSummary}</span>
                        </div>
                      )}

                      {u.directManagerId && (() => {
                        const directMgr = users.find((cand) => cand.id === u.directManagerId);
                        return (
                          <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
                            QL trực tiếp:{' '}
                            <span className="font-medium text-zinc-800 dark:text-zinc-200">
                              {directMgr ? directMgr.internalName : u.directManagerId}
                            </span>
                          </div>
                        );
                      })()}

                      <div className="text-xs">
                        {u.linkedUid ? (
                          <div className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                            <UserCheck className="w-3.5 h-3.5 shrink-0" />
                            <span className="font-mono truncate">
                              {(isFullAdmin && u.linkedEmail) || 'Đã liên kết Google'}
                            </span>
                          </div>
                        ) : isFullAdmin && u.linkedEmail ? (
                          <div className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                            <Mail className="w-3.5 h-3.5 shrink-0" />
                            <span className="font-mono truncate">Chờ Google: {u.linkedEmail}</span>
                          </div>
                        ) : (
                          <span className="text-zinc-400 dark:text-zinc-500">
                            Chưa gắn tài khoản Google
                          </span>
                        )}
                      </div>
                    </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditModal(u)}
                      className="min-h-[44px] px-3.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 hover:border-orange-400 hover:bg-orange-50/60 dark:hover:bg-orange-950/40 text-zinc-800 dark:text-zinc-200 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation shrink-0"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Sửa</span>
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-950 dark:bg-[#232427] text-xs font-semibold text-zinc-200">
                    <th className="py-3 px-4">Mã NV &amp; Tên nhân sự</th>
                    <th className="py-3 px-4">Tài khoản &amp; Google</th>
                    <th className="py-3 px-4">Vai trò</th>
                    <th className="py-3 px-4">Cửa hàng &amp; Liên hệ</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-sm">
                  {filteredUsers.map((u) => {
                    const normalizedRole = normalizeUserRole(u.role);
                    const isSelf = u.id === currentUser.id;
                    const canOpening = u.canGoOpening !== false;
                    const storeOrDeptLabel = getDisplayStoreOrDept(u);
                    const assignedStoresSummary = getAssignedStoresSummary(u);

                    return (
                      <tr
                        key={u.id}
                        className={`hover:bg-zinc-50/80 dark:hover:bg-zinc-800/50 ${
                          !u.isActive ? 'bg-zinc-50/50 dark:bg-zinc-950/40 opacity-80' : ''
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <UserAvatar
                              name={u.internalName}
                              avatarDataUrl={u.avatarDataUrl}
                              size="md"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                {u.staffCode ? (
                                  <span className="font-mono text-xs font-semibold tabular-nums text-orange-700 dark:text-orange-400">
                                    {u.staffCode}
                                  </span>
                                ) : (
                                  <span className="font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                                    Chưa có mã
                                  </span>
                                )}
                                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                                  {u.internalName}{' '}
                                  {isSelf && (
                                    <span className="text-xs font-normal text-orange-600 dark:text-orange-400">
                                      (Bạn)
                                    </span>
                                  )}
                                </span>
                              </div>
                              <div className="mt-0.5 text-[11px] font-medium flex flex-wrap items-center gap-x-1.5">
                                <span
                                  className={
                                    u.isActive
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-red-700 dark:text-red-400'
                                  }
                                >
                                  {u.isActive ? 'Hoạt động' : 'Đã khóa'}
                                </span>
                                {!canOpening && (
                                  <>
                                    <span aria-hidden="true" className="text-zinc-400">
                                      ·
                                    </span>
                                    <span className="text-amber-700 dark:text-amber-400">
                                      Không đi khai trương
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono text-xs text-zinc-700 dark:text-zinc-300">
                            {u.username}
                          </div>
                          {u.linkedUid ? (
                            <div className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                              <UserCheck className="w-3 h-3" />
                              <span className="font-mono truncate max-w-[200px]">
                                {(isFullAdmin && u.linkedEmail) || 'Đã liên kết Google'}
                              </span>
                            </div>
                          ) : isFullAdmin && u.linkedEmail ? (
                            <div className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                              <Mail className="w-3 h-3" />
                              <span className="font-mono truncate max-w-[200px]">
                                Chờ: {u.linkedEmail}
                              </span>
                            </div>
                          ) : (
                            <div className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">
                              Chưa gắn Google
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                            {roleLabel(normalizedRole)}
                            {u.jobTitleName && (
                              <span className="font-normal text-zinc-500 dark:text-zinc-400">
                                {' · '}
                                {u.jobTitleName}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Phân hệ: {formatModulesSummary(u.allowedWorkspaces)}
                          </div>
                          {assignedStoresSummary && (
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 max-w-[240px] truncate mt-0.5">
                              Phụ trách: {assignedStoresSummary}
                            </div>
                          )}
                          {u.directManagerId && (() => {
                            const directMgr = users.find((cand) => cand.id === u.directManagerId);
                            return (
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 max-w-[240px] truncate mt-0.5">
                                QL trực tiếp: {directMgr ? directMgr.internalName : u.directManagerId}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-4 text-xs text-zinc-600 dark:text-zinc-400">
                          <div>{storeOrDeptLabel || '—'}</div>
                          {isFullAdmin && u.phone && (
                            <div className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                              {u.phone}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="h-8 px-3 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 hover:border-orange-400 hover:bg-orange-50/60 dark:hover:bg-orange-950/40 text-zinc-800 dark:text-zinc-200 text-xs font-medium rounded-lg inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Sửa</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      )}

      {/* Edit User Modal — Dual Opening Switches, Scoped Edits, Lock/Unlock & Admin Delete Inside */}
      {editModalUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-[2px]"
          onClick={() =>
            busyKey !== `edit:${editModalUser.id}` &&
            busyKey !== `delete:${editModalUser.id}` &&
            setEditModalUser(null)
          }
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90dvh] flex flex-col bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-xl"
          >
            <div className="bg-zinc-950 dark:bg-[#232427] px-5 py-4 flex items-center justify-between border-b border-zinc-800 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-orange-600 text-white flex items-center justify-center shrink-0">
                  <Pencil className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white dark:text-zinc-100">
                    Chỉnh sửa thông tin người dùng
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    {isFullAdmin
                      ? 'Cập nhật hồ sơ, vai trò, quyền khai trương, Đơn vị & Google'
                      : isOwner
                      ? 'Cập nhật hồ sơ, phân vai trò, phân hệ, quyền khai trương & khóa tài khoản cấp dưới'
                      : isChainMgr
                      ? 'Sửa thông tin, phân công Đơn vị, phân hệ, quyền đi khai trương & khóa tài khoản'
                      : 'Cập nhật thông tin cơ bản, Đơn vị làm việc & trạng thái khóa tài khoản'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditModalUser(null)}
                aria-label="Đóng hộp thoại"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 overflow-y-auto">
              {editError && (
                <div className="text-xs text-red-700 dark:text-red-200 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl px-3.5 py-2.5">
                  {editError}
                </div>
              )}

              {isChainMgr && (
                <div className="text-xs text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5">
                  Quản lý chuỗi có thể sửa thông tin, phân công Đơn vị trong phạm vi quản lý, cấp phân hệ (từ Quản lý cửa hàng trở xuống), bật/tắt <strong>Có thể đi khai trương</strong>, <strong>Xem nhóm Danh mục</strong> và khóa/mở khóa tài khoản trực thuộc.
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Mã nhân viên
                  </label>
                  {canEditBasicInfo && (
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          setEditStaffCode(
                            computeNextAvailableStaffCode(
                              effectiveCodeConfig,
                              users,
                              editModalUser.id
                            ).code
                          );
                        } catch {
                          // ignore
                        }
                      }}
                      className="text-[11px] font-medium text-orange-600 dark:text-orange-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Cấp mã tự động</span>
                    </button>
                  )}
                </div>
                <ClearableInput
                  type="text"
                  disabled={!canEditBasicInfo}
                  value={editStaffCode}
                  onChange={(e) => setEditStaffCode(e.target.value.toUpperCase())}
                  onClear={() => setEditStaffCode('')}
                  clearButtonLabel="Xóa mã nhân viên"
                  placeholder="VD: NV-0001"
                  className={`w-full h-10 px-3 text-sm font-mono uppercase tabular-nums bg-white dark:bg-zinc-950 border rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none disabled:bg-zinc-100 dark:disabled:bg-zinc-900 disabled:text-zinc-500 ${
                    editCodeDuplicate
                      ? 'border-red-500 focus:border-red-600'
                      : 'border-zinc-300 dark:border-zinc-700 focus:border-orange-600'
                  }`}
                />
                {editCodeDuplicate && (
                  <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">
                    Mã nhân viên này đã được gán cho nhân sự khác.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Tên người dùng nội bộ <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <ClearableInput
                  type="text"
                  required
                  disabled={!canEditBasicInfo}
                  value={editInternalName}
                  onChange={(e) => setEditInternalName(e.target.value)}
                  onClear={() => setEditInternalName('')}
                  clearButtonLabel="Xóa tên người dùng"
                  placeholder="Ví dụ: Trần Văn An"
                  className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600 disabled:bg-zinc-100 dark:disabled:bg-zinc-900 disabled:text-zinc-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Tên đăng nhập <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <ClearableInput
                  type="text"
                  required
                  disabled={!canEditBasicInfo}
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  onClear={() => setEditUsername('')}
                  clearButtonLabel="Xóa tên đăng nhập"
                  placeholder="tranvanan"
                  className="w-full h-10 px-3 text-sm font-mono bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600 disabled:bg-zinc-100 dark:disabled:bg-zinc-900 disabled:text-zinc-500"
                />
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                  Chỉ gồm chữ thường, số, dấu chấm hoặc gạch dưới (3–32 ký tự).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Vai trò
                  </label>
                  <select
                    value={editRole}
                    disabled={
                      editModalUser.id === currentUser.id ||
                      creatableRoles.length <= 1 ||
                      (!isFullAdmin && !creatableRoles.includes(normalizeUserRole(editModalUser.role)))
                    }
                    onChange={(e) => {
                      const nextRole = e.target.value as UserRole;
                      setEditRole(nextRole);
                      if (canEditSchedulePerm) {
                        setEditCanScheduleOpenings(defaultCanScheduleOpeningsForRole(nextRole));
                      }
                    }}
                    className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600 disabled:bg-zinc-100 dark:disabled:bg-zinc-800 disabled:text-zinc-500"
                  >
                    {isFullAdmin || editModalUser.id === currentUser.id
                      ? renderRoleOptions()
                      : renderRoleOptions(
                          Array.from(new Set([...creatableRoles, normalizeUserRole(editModalUser.role)]))
                        )}
                  </select>
                </div>

                {(activeJobTitles.length > 0 || editJobTitleId) && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Chức danh
                    </label>
                    <select
                      value={editJobTitleId}
                      disabled={!canEditBasicInfo}
                      onChange={(e) => setEditJobTitleId(e.target.value)}
                      className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600 disabled:bg-zinc-100 dark:disabled:bg-zinc-800 disabled:text-zinc-500"
                    >
                      <option value="">— Chưa chọn chức danh —</option>
                      {editJobTitleId &&
                        !activeJobTitles.some((jt) => jt.id === editJobTitleId) && (
                          <option value={editJobTitleId}>
                            {jobTitleMap.get(editJobTitleId)?.name ||
                              editModalUser.jobTitleName ||
                              editJobTitleId}{' '}
                            (đã ẩn)
                          </option>
                        )}
                      {activeJobTitles.map((jt) => (
                        <option key={jt.id} value={jt.id}>
                          {jt.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {((isShopMgr && assignableStoresForActor.length === 0) ||
                  (canSelectMultipleStoresRole(editRole) &&
                    editAssignedStoreIds.length === 0 &&
                    (isFullAdmin || isOwner))) && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Bộ phận / Đơn vị khác
                    </label>
                    <ClearableInput
                      type="text"
                      disabled={!canEditBasicInfo}
                      value={editDepartment}
                      onChange={(e) => setEditDepartment(e.target.value)}
                      onClear={() => setEditDepartment('')}
                      clearButtonLabel="Xóa bộ phận"
                      placeholder="Cửa hàng / Bộ phận"
                      className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600 disabled:bg-zinc-100 dark:disabled:bg-zinc-900 disabled:text-zinc-500"
                    />
                  </div>
                )}

                {(isFullAdmin || isOwner || isChainMgr) && editModalUser.id !== currentUser.id && (() => {
                  const targetRank = getRoleHierarchyRank(editRole);
                  const eligibleManagers = users
                    .filter(
                      (cand) =>
                        cand.isActive &&
                        cand.id !== editModalUser.id &&
                        getRoleHierarchyRank(cand.role) > targetRank
                    )
                    .sort((a, b) => a.internalName.localeCompare(b.internalName, 'vi'));
                  return (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Quản lý trực tiếp (tùy chọn)
                      </label>
                      <select
                        value={editDirectManagerId}
                        onChange={(e) => setEditDirectManagerId(e.target.value)}
                        className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                      >
                        <option value="">Mặc định theo đơn vị phụ trách</option>
                        {eligibleManagers.map((mgr) => (
                          <option key={mgr.id} value={mgr.id}>
                            {mgr.internalName} ({roleLabel(normalizeUserRole(mgr.role))})
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                        Nếu gán cụ thể, quản lý trực tiếp sẽ ưu tiên can thiệp chấm công nhân sự này (Quản lý quán vẫn cấu hình lương cho toàn bộ nhân viên trong quán).
                      </p>
                    </div>
                  );
                })()}
              </div>

              {/* Dual Opening Permissions & Catalog View Permission */}
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Có thể đi khai trương
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {canEditGoOpening
                        ? 'Bật để hiển thị trong danh sách nhân sự khi tạo mới hoặc sửa lịch khai trương.'
                        : 'Chỉ Quản trị viên, Chủ đầu tư hoặc Quản lý chuỗi được bật/tắt quyền đi khai trương.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editCanGoOpening}
                    aria-label="Có thể đi khai trương"
                    disabled={!canEditGoOpening}
                    onClick={() => setEditCanGoOpening((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      editCanGoOpening ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                        editCanGoOpening ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Cho phép tạo &amp; xếp lịch khai trương
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {canEditSchedulePerm
                        ? 'Mặc định bật cho Admin, Owner, QL chuỗi; tắt với cấp dưới. Khi tắt, chỉ xem lịch & báo/sửa lịch off.'
                        : 'Chỉ Quản trị viên hoặc Chủ đầu tư được bật/tắt quyền tạo và xếp lịch khai trương.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editCanScheduleOpenings}
                    aria-label="Cho phép tạo và xếp lịch khai trương"
                    disabled={!canEditSchedulePerm || editModalUser.id === currentUser.id}
                    onClick={() => setEditCanScheduleOpenings((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      editCanScheduleOpenings ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                        editCanScheduleOpenings ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Hiển thị nhóm Danh mục (chỉ xem)
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {canManageCatalogRole(editRole)
                        ? 'Vai trò này mặc định có toàn quyền quản lý nhóm Danh mục.'
                        : canEditCatalogView
                        ? 'Bật để cho phép nhân sự xem danh mục Đơn vị, Ca làm việc, Chức danh, Loại ngày nghỉ.'
                        : 'Chỉ Quản trị viên, Chủ đầu tư hoặc Quản lý chuỗi được cấp quyền xem Danh mục.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={canManageCatalogRole(editRole) ? true : editCanViewCatalogs}
                    aria-label="Hiển thị nhóm Danh mục"
                    disabled={
                      !canEditCatalogView ||
                      canManageCatalogRole(editRole) ||
                      editModalUser.id === currentUser.id
                    }
                    onClick={() => setEditCanViewCatalogs((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      (canManageCatalogRole(editRole) ? true : editCanViewCatalogs)
                        ? 'bg-orange-600'
                        : 'bg-zinc-300 dark:bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                        (canManageCatalogRole(editRole) ? true : editCanViewCatalogs)
                          ? 'translate-x-6'
                          : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {canActorEditWorkspacesForRole(actorRole, editRole) &&
                renderWorkspaceAccessSelector({
                  selectedWorkspaces: editAllowedWorkspaces,
                  defaultWorkspace: editDefaultWorkspace,
                  onToggleWorkspace: (modId) => {
                    const nextWs = toggleWorkspaceInList(editAllowedWorkspaces, modId);
                    setEditAllowedWorkspaces(nextWs);
                    setEditDefaultWorkspace((prev) => resolveDefaultWorkspace(prev, nextWs));
                  },
                  onChangeDefault: (modId) => setEditDefaultWorkspace(modId),
                })}

              {canSelectMultipleStoresRole(editRole) &&
                (assignableStoresForActor.length > 0 || isFullAdmin || isOwner || isChainMgr || isStoreMgr) &&
                (() => {
                  const allTargetStores = resolveEffectiveUserStoreIds(editModalUser);
                  const allowedSet = new Set(assignableStoresForActor.map((s) => s.id));
                  const outOfScopeCount =
                    !isFullAdmin && !isOwner && assignableStoresForActor.length > 0
                      ? allTargetStores.filter((sid) => !allowedSet.has(sid)).length
                      : 0;
                  return renderStoreMultiSelect(
                    assignableStoresForActor,
                    kiosks,
                    editAssignedStoreIds,
                    editModalUser.assignedKioskIds || [],
                    (sId) =>
                      setEditAssignedStoreIds((prev) =>
                        prev.includes(sId) ? prev.filter((id) => id !== sId) : [...prev, sId]
                      ),
                    !canEditBasicInfo,
                    editRole === 'chain_manager' || editRole === 'store_manager',
                    outOfScopeCount
                  );
                })()}

              {isFullAdmin && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Số điện thoại
                    </label>
                    <ClearableInput
                      type="text"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      onClear={() => setEditPhone('')}
                      clearButtonLabel="Xóa số điện thoại"
                      placeholder="090..."
                      className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Email Google liên kết
                    </label>
                    <ClearableInput
                      type="email"
                      value={editLinkedEmail}
                      onChange={(e) => setEditLinkedEmail(e.target.value)}
                      onClear={() => setEditLinkedEmail('')}
                      clearButtonLabel="Xóa email liên kết"
                      placeholder="nhanvien@example.com"
                      className="w-full h-10 px-3 text-sm font-mono bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                    />
                  </div>
                </div>
              )}

              {/* Modal Footer: Lock/Unlock & Delete moved cleanly inside */}
              {(() => {
                const isSelf = editModalUser.id === currentUser.id;
                const isSoleActiveAdmin =
                  normalizeUserRole(editModalUser.role) === 'admin' &&
                  editModalUser.isActive &&
                  activeAdminCount <= 1;
                const isToggling = busyKey === `toggle:${editModalUser.id}`;
                const isDeleting = busyKey === `delete:${editModalUser.id}`;
                const isSaving = busyKey === `edit:${editModalUser.id}`;

                return (
                  <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {canLockUnlockStaff && !isSelf && (
                        <button
                          type="button"
                          disabled={isToggling || isSaving || isDeleting || isSoleActiveAdmin}
                          onClick={() => void handleToggleUserActive(editModalUser)}
                          title={
                            isSoleActiveAdmin
                              ? 'Không thể khóa Quản trị viên duy nhất đang hoạt động'
                              : editModalUser.isActive
                              ? 'Khóa tài khoản này'
                              : 'Mở khóa tài khoản này'
                          }
                          className={`min-h-[44px] sm:min-h-0 sm:h-10 px-3 border text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            editModalUser.isActive
                              ? 'bg-white dark:bg-zinc-950 border-amber-200 dark:border-amber-500/40 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                              : 'bg-emerald-600 border-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                        >
                          {editModalUser.isActive ? (
                            <>
                              <Lock className="w-3.5 h-3.5" />
                              <span>{isToggling ? 'Đang khóa...' : 'Khóa'}</span>
                            </>
                          ) : (
                            <>
                              <Unlock className="w-3.5 h-3.5" />
                              <span>{isToggling ? 'Đang mở...' : 'Mở khóa'}</span>
                            </>
                          )}
                        </button>
                      )}

                      {isFullAdmin &&
                        !isSelf &&
                        (modalDeleteConfirm ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => void handleDeleteInModal(editModalUser)}
                              className="min-h-[44px] sm:min-h-0 sm:h-10 px-3 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
                            >
                              {isDeleting ? 'Đang xóa...' : 'Xác nhận xóa?'}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setModalDeleteConfirm(false)}
                              className="min-h-[44px] sm:min-h-0 sm:h-10 px-2.5 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs rounded-xl cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isSaving || isToggling || isSoleActiveAdmin}
                            onClick={() => setModalDeleteConfirm(true)}
                            className="min-h-[44px] sm:min-h-0 sm:h-10 px-3 bg-white dark:bg-zinc-950 border border-red-200 dark:border-red-500/40 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-400 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Xóa hồ sơ</span>
                          </button>
                        ))}
                    </div>

                    <div className="flex items-center gap-2 ml-auto">
                      <button
                        type="button"
                        disabled={isSaving || isDeleting}
                        onClick={() => setEditModalUser(null)}
                        className="min-h-[44px] sm:min-h-0 sm:h-10 px-4 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-medium rounded-xl cursor-pointer"
                      >
                        Hủy
                      </button>
                      <button
                        type="submit"
                        disabled={isSaving || isDeleting}
                        className="min-h-[44px] sm:min-h-0 sm:h-10 px-4 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                      >
                        {isSaving ? 'Đang lưu...' : 'Lưu thay đổi'}
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </form>
        </div>
      )}

      {/* Upcoming Schedule Warning Modal when Deactivating Staff */}
      {deactivateTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-[2px]"
          onClick={() =>
            busyKey !== `toggle:${deactivateTarget.user.id}` && setDeactivateTarget(null)
          }
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Cảnh báo khóa nhân sự còn lịch khai trương"
            className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-amber-300 dark:border-amber-500/50 rounded-2xl overflow-hidden shadow-xl"
          >
            <div className="bg-zinc-950 dark:bg-[#232427] px-5 py-4 flex items-center justify-between border-b border-zinc-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white dark:text-zinc-100 truncate">
                    Nhân sự vẫn còn lịch khai trương sắp tới
                  </h3>
                  <p className="text-[11px] text-zinc-400 truncate">
                    {deactivateTarget.user.internalName} ({deactivateTarget.upcoming.length} lượt phân công từ hôm nay)
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busyKey === `toggle:${deactivateTarget.user.id}`}
                onClick={() => setDeactivateTarget(null)}
                aria-label="Đóng cảnh báo"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                Tài khoản{' '}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {deactivateTarget.user.internalName}
                </strong>{' '}
                đang được phân công trong các lịch khai trương dưới đây. Nếu khóa ngay, nhân sự sẽ không thể đăng nhập và cần được điều phối thay thế trên lịch:
              </div>

              <div className="max-h-60 overflow-y-auto border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-100 dark:divide-zinc-800">
                {deactivateTarget.upcoming.map((item) => (
                  <div
                    key={item.assignmentId}
                    className="px-3.5 py-2.5 bg-zinc-50/70 dark:bg-zinc-950/40 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {item.customerName} — {item.locationName}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
                        {formatFullDisplayDate(item.workDate)} · Buổi {sessionLabel(item.session)}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        item.confirmationStatus === 'confirmed'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : item.confirmationStatus === 'busy'
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {confirmationLabel(item.confirmationStatus)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={busyKey === `toggle:${deactivateTarget.user.id}`}
                  onClick={() => setDeactivateTarget(null)}
                  className="min-h-[44px] px-4 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium rounded-xl cursor-pointer touch-manipulation"
                >
                  Hủy / Quay lại điều phối
                </button>
                <button
                  type="button"
                  disabled={busyKey === `toggle:${deactivateTarget.user.id}`}
                  onClick={async () => {
                    if (!deactivateTarget) return;
                    setError(null);
                    setBusyKey(`toggle:${deactivateTarget.user.id}`);
                    try {
                      await onUpdateUser(deactivateTarget.user.id, { isActive: false });
                      setDeactivateTarget(null);
                      setEditModalUser(null);
                    } catch (err) {
                      const msg = formatUserActionError(err, 'Không thể khóa tài khoản.');
                      setError(msg);
                      setEditError(msg);
                      setDeactivateTarget(null);
                    } finally {
                      setBusyKey(null);
                    }
                  }}
                  className="min-h-[44px] px-4 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {busyKey === `toggle:${deactivateTarget.user.id}`
                      ? 'Đang khóa...'
                      : 'Xác nhận khóa tài khoản'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin Employee Code Pattern & Batch Backfill Modal */}
      {isFullAdmin && staffCodeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-[2px]"
          onClick={() =>
            busyKey !== 'staff_code_cfg' &&
            busyKey !== 'staff_code_backfill' &&
            setStaffCodeModalOpen(false)
          }
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!onUpdateStaffCodeConfig) return;
              setCfgError(null);
              setCfgNotice(null);
              setBusyKey('staff_code_cfg');
              try {
                await onUpdateStaffCodeConfig({
                  enabled: cfgEnabled,
                  prefix: normalizeStaffCodePrefix(cfgPrefix),
                  separator: normalizeStaffCodeSeparator(cfgSeparator),
                  padLength: Math.min(8, Math.max(2, Math.round(cfgPadLength || 4))),
                  nextSequence: Math.min(999_999, Math.max(1, Math.floor(cfgNextSequence || 1))),
                });
                setCfgNotice('Đã lưu cấu hình mẫu mã nhân viên.');
              } catch (err) {
                setCfgError(formatUserActionError(err, 'Không lưu được cấu hình mã nhân sự.'));
              } finally {
                setBusyKey(null);
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90dvh] flex flex-col bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-xl"
          >
            <div className="bg-zinc-950 dark:bg-[#232427] px-5 py-4 flex items-center justify-between border-b border-zinc-800 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-orange-600 text-white flex items-center justify-center shrink-0">
                  <Hash className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white dark:text-zinc-100">
                    Cấu hình tự sinh mã nhân viên
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Thiết lập tiền tố, số chữ số và cấp mã hàng loạt cho hồ sơ còn thiếu
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStaffCodeModalOpen(false)}
                aria-label="Đóng cấu hình mã nhân sự"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              {cfgError && (
                <div className="text-xs text-red-700 dark:text-red-200 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl px-3.5 py-2.5">
                  {cfgError}
                </div>
              )}
              {cfgNotice && (
                <div className="text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/40 rounded-xl px-3.5 py-2.5 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>{cfgNotice}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Tự động cấp mã khi thêm nhân sự mới
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Tự điền sẵn mã khả dụng khi tạo hồ sơ hoặc duyệt yêu cầu Google mới.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={cfgEnabled}
                  aria-label="Bật hoặc tắt tự động cấp mã nhân viên"
                  onClick={() => setCfgEnabled((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    cfgEnabled ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                      cfgEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Tiền tố mã (Prefix)
                  </label>
                  <ClearableInput
                    type="text"
                    value={cfgPrefix}
                    onChange={(e) => setCfgPrefix(e.target.value.toUpperCase().slice(0, 12))}
                    onClear={() => setCfgPrefix('NV')}
                    clearButtonLabel="Đặt lại tiền tố"
                    placeholder="NV"
                    className="w-full h-10 px-3 text-sm font-mono uppercase bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Ký tự phân tách
                  </label>
                  <select
                    value={cfgSeparator}
                    onChange={(e) => setCfgSeparator(e.target.value as StaffCodeSeparator)}
                    className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                  >
                    <option value="-">Gạch ngang (-)</option>
                    <option value="_">Gạch dưới (_)</option>
                    <option value="">Liền nhau (không dấu)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Số chữ số tự tăng (2–8)
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={8}
                    value={cfgPadLength}
                    onChange={(e) => setCfgPadLength(Number(e.target.value) || 4)}
                    className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Số thứ tự tiếp theo
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999999}
                    value={cfgNextSequence}
                    onChange={(e) => setCfgNextSequence(Number(e.target.value) || 1)}
                    className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-xs text-zinc-600 dark:text-zinc-400">Xem trước mẫu mã:</span>
                <span className="font-mono text-sm font-bold tabular-nums text-orange-700 dark:text-orange-400">
                  {formatStaffCode(cfgNextSequence, {
                    prefix: normalizeStaffCodePrefix(cfgPrefix),
                    separator: normalizeStaffCodeSeparator(cfgSeparator),
                    padLength: Math.min(8, Math.max(2, Math.round(cfgPadLength || 4))),
                  })}
                </span>
              </div>

              {onBackfillStaffCodes && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Cấp mã cho nhân sự cũ chưa có mã
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
                      {missingStaffCodeCount > 0
                        ? `Hiện có ${missingStaffCodeCount} hồ sơ đang trống mã nhân viên.`
                        : 'Tất cả nhân sự đều đã có mã nhân viên.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={missingStaffCodeCount === 0 || busyKey === 'staff_code_backfill'}
                    onClick={async () => {
                      setCfgError(null);
                      setCfgNotice(null);
                      setBusyKey('staff_code_backfill');
                      try {
                        const count = await onBackfillStaffCodes();
                        setCfgNotice(
                          count > 0
                            ? `Đã cấp mã tự động cho ${count} nhân sự còn thiếu.`
                            : 'Không có hồ sơ nào cần cấp mã.'
                        );
                      } catch (err) {
                        setCfgError(
                          formatUserActionError(err, 'Không thể cấp mã hàng loạt.')
                        );
                      } finally {
                        setBusyKey(null);
                      }
                    }}
                    className="min-h-[40px] px-3 bg-zinc-950 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 disabled:opacity-45 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Hash className="w-3.5 h-3.5" />
                    <span>
                      {busyKey === 'staff_code_backfill'
                        ? 'Đang cấp mã...'
                        : `Cấp mã (${missingStaffCodeCount})`}
                    </span>
                  </button>
                </div>
              )}

              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStaffCodeModalOpen(false)}
                  className="min-h-[44px] sm:min-h-0 sm:h-10 px-4 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-medium rounded-xl cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={busyKey === 'staff_code_cfg'}
                  className="min-h-[44px] sm:min-h-0 sm:h-10 px-4 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-xs font-semibold rounded-xl cursor-pointer"
                >
                  {busyKey === 'staff_code_cfg' ? 'Đang lưu...' : 'Lưu cấu hình mã'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Store Configuration Modal */}
      {canConfigureStores &&
        onCreateStore &&
        onUpdateStore &&
        onToggleStoreActive &&
        onDeleteStore && (
          <StoreConfigModal
            open={storeConfigOpen}
            onClose={() => setStoreConfigOpen(false)}
            stores={stores}
            kiosks={kiosks}
            users={users}
            onCreateStore={onCreateStore}
            onUpdateStore={onUpdateStore}
            onToggleStoreActive={onToggleStoreActive}
            onDeleteStore={onDeleteStore}
          />
        )}
    </div>
  );
};
