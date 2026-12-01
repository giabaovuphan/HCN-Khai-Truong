import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Link2,
  Lock,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  Assignment,
  BackupPayload,
  JoinRequestItem,
  OpeningEvent,
  TakeawayKiosk,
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
import { isChainOperatorRole, normalizeUserRole } from '../lib/firestoreValidation';
import { ClearableInput } from './ClearableFields';

function isChainManagerRole(role: UserRole | 'manager' | string): boolean {
  const normalized = normalizeUserRole(role);
  return normalized === 'chain_manager';
}

function renderRoleOptions() {
  return (
    <>
      <option value="staff">{roleLabel('staff')}</option>
      <option value="store_manager">{roleLabel('store_manager')}</option>
      <option value="chain_manager">{roleLabel('chain_manager')}</option>
      <option value="owner">{roleLabel('owner')}</option>
      <option value="admin">{roleLabel('admin')}</option>
    </>
  );
}

function renderKioskMultiSelect(
  kiosks: TakeawayKiosk[],
  selectedIds: string[],
  onToggle: (kioskId: string) => void,
  disabled: boolean = false
) {
  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/60 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          Quầy Takeaway phụ trách ({selectedIds.length})
        </span>
        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Quản lý cửa hàng chỉ xem & quản lý các quầy được gán
        </span>
      </div>
      {kiosks.length === 0 ? (
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Chưa có quầy takeaway nào. Hãy tạo quầy trong mục Quầy Takeaway trước để gán.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1">
          {kiosks.map((k) => {
            const checked = selectedIds.includes(k.id);
            return (
              <label
                key={k.id}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                  checked
                    ? 'bg-orange-50/80 dark:bg-orange-950/40 border-orange-300 dark:border-orange-500/50 text-zinc-900 dark:text-zinc-100 font-medium'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={checked}
                  onChange={() => onToggle(k.id)}
                  className="accent-orange-600 rounded shrink-0"
                />
                <span className="truncate">
                  <strong className="font-mono text-[11px]">{k.code}</strong> · {k.name}
                </span>
              </label>
            );
          })}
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
  kiosks?: TakeawayKiosk[];
  joinRequests: JoinRequestItem[];
  onCreateUser: (data: {
    internalName: string;
    username: string;
    role: UserRole;
    canScheduleOpenings?: boolean;
    canGoOpening?: boolean;
    assignedKioskIds?: string[];
    phone: string;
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
      assignedKioskIds: string[];
      phone: string;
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
    assignedKioskIds?: string[]
  ) => Promise<void>;
  onApproveAndCreateUser: (data: {
    uid: string;
    email: string;
    internalName: string;
    username: string;
    role: UserRole;
    canScheduleOpenings?: boolean;
    canGoOpening?: boolean;
    assignedKioskIds?: string[];
    department: string;
    phone: string;
  }) => Promise<void>;
  onDismissJoinRequest: (uid: string) => Promise<void>;
  onSyncTeamAccess: () => Promise<void>;
  onDeleteUser: (id: string) => Promise<void>;
  onExportBackup: () => BackupPayload;
  onImportBackup: (payload: BackupPayload) => Promise<void>;
}

export const AdminUsersView: React.FC<AdminUsersViewProps> = ({
  currentUser,
  users,
  openings,
  assignments,
  kiosks = [],
  joinRequests,
  onCreateUser,
  onUpdateUser,
  onLinkGoogleAccount,
  onApproveAndCreateUser,
  onDismissJoinRequest,
  onSyncTeamAccess,
  onDeleteUser,
  onExportBackup,
  onImportBackup,
}) => {
  const [showCreate, setShowCreate] = useState(false);
  const [internalName, setInternalName] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<UserRole>('staff');
  const [canScheduleOpenings, setCanScheduleOpenings] = useState(true);
  const [canGoOpening, setCanGoOpening] = useState(true);
  const [assignedKioskIds, setAssignedKioskIds] = useState<string[]>([]);
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('');
  const [linkedEmail, setLinkedEmail] = useState('');

  const [editModalUser, setEditModalUser] = useState<UserProfile | null>(null);
  const [editInternalName, setEditInternalName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('staff');
  const [editCanScheduleOpenings, setEditCanScheduleOpenings] = useState(true);
  const [editCanGoOpening, setEditCanGoOpening] = useState(true);
  const [editAssignedKioskIds, setEditAssignedKioskIds] = useState<string[]>([]);
  const [editDepartment, setEditDepartment] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editLinkedEmail, setEditLinkedEmail] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [selectedStaffForReq, setSelectedStaffForReq] = useState<Record<string, string>>({});
  const [selectedRoleForReq, setSelectedRoleForReq] = useState<Record<string, UserRole>>({});
  const [selectedCanScheduleForReq, setSelectedCanScheduleForReq] = useState<Record<string, boolean>>({});
  const [selectedCanGoOpeningForReq, setSelectedCanGoOpeningForReq] = useState<Record<string, boolean>>({});
  const [selectedKiosksForReq, setSelectedKiosksForReq] = useState<Record<string, string[]>>({});
  const [createModeForReq, setCreateModeForReq] = useState<Record<string, boolean>>({});
  const [newUserFormForReq, setNewUserFormForReq] = useState<
    Record<string, { internalName: string; username: string; department: string; phone: string }>
  >({});

  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<{
    user: UserProfile;
    upcoming: UpcomingUserAssignment[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const kioskMap = new Map(kiosks.map((k) => [k.id, k]));

  async function handleToggleManagerSchedule(u: UserProfile) {
    if (!isChainManagerRole(u.role) || u.id === currentUser.id) return;
    const currentAllowed = u.canScheduleOpenings !== false;
    setError(null);
    setBackupMsg(null);
    setBusyKey(`sched:${u.id}`);
    try {
      await onUpdateUser(u.id, { canScheduleOpenings: !currentAllowed });
    } catch (err) {
      setError(formatUserActionError(err, 'Không thể cập nhật quyền tạo và xếp lịch.'));
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleUserActive(u: UserProfile) {
    setError(null);
    setBackupMsg(null);
    const key = `toggle:${u.id}`;
    if (!u.isActive) {
      setBusyKey(key);
      try {
        await onUpdateUser(u.id, { isActive: true });
      } catch (err) {
        setError(formatUserActionError(err, 'Không thể mở khóa tài khoản.'));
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
    } catch (err) {
      setError(formatUserActionError(err, 'Không thể khóa tài khoản.'));
    } finally {
      setBusyKey(null);
    }
  }

  function openEditModal(u: UserProfile) {
    const normalized = normalizeUserRole(u.role);
    setEditModalUser(u);
    setEditInternalName(u.internalName);
    setEditUsername(u.username);
    setEditRole(normalized);
    setEditCanScheduleOpenings(
      normalized === 'chain_manager'
        ? u.canScheduleOpenings !== false
        : normalized === 'admin' || normalized === 'owner'
    );
    setEditCanGoOpening(u.canGoOpening !== false);
    setEditAssignedKioskIds(Array.isArray(u.assignedKioskIds) ? [...u.assignedKioskIds] : []);
    setEditDepartment(u.department || '');
    setEditPhone(u.phone || '');
    setEditLinkedEmail(u.linkedEmail || '');
    setEditError(null);
    setError(null);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editModalUser) return;
    setEditError(null);
    setBusyKey(`edit:${editModalUser.id}`);
    try {
      const payload: Partial<{
        internalName: string;
        username: string;
        role: UserRole;
        canScheduleOpenings: boolean;
        canGoOpening: boolean;
        assignedKioskIds: string[];
        phone: string;
        department: string;
        linkedEmail: string;
      }> = {
        internalName: editInternalName.trim(),
        username: editUsername.trim().toLowerCase(),
        canGoOpening: editCanGoOpening,
        phone: editPhone.trim(),
        department: editDepartment.trim(),
        linkedEmail: editLinkedEmail.trim().toLowerCase(),
      };
      if (editModalUser.id !== currentUser.id) {
        payload.role = editRole;
        if (editRole === 'chain_manager') {
          payload.canScheduleOpenings = editCanScheduleOpenings;
        }
        payload.assignedKioskIds = editRole === 'store_manager' ? editAssignedKioskIds : [];
      } else if (normalizeUserRole(editModalUser.role) === 'store_manager') {
        payload.assignedKioskIds = editAssignedKioskIds;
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
      await onCreateUser({
        internalName,
        username,
        role,
        canScheduleOpenings: role === 'chain_manager' ? canScheduleOpenings : undefined,
        canGoOpening,
        assignedKioskIds: role === 'store_manager' ? assignedKioskIds : [],
        phone,
        department,
        linkedEmail: linkedEmail.trim().toLowerCase(),
      });
      setInternalName('');
      setUsername('');
      setRole('staff');
      setCanScheduleOpenings(true);
      setCanGoOpening(true);
      setAssignedKioskIds([]);
      setPhone('');
      setDepartment('');
      setLinkedEmail('');
      setShowCreate(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tạo được người dùng.');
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
    const datePart = new Date().toISOString().slice(0, 10);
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

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">Quản trị Nhân sự & Tài khoản nội bộ</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Quản lý hồ sơ nhân sự, tên đăng nhập nội bộ, liên kết Google đăng nhập và sao lưu dữ liệu đám mây
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyKey === 'sync'}
            onClick={async () => {
              setError(null);
              setBackupMsg(null);
              setBusyKey('sync');
              try {
                await onSyncTeamAccess();
                setBackupMsg('Đã đồng bộ lại quyền xem lịch và bản đồ cho tất cả tài khoản đang hoạt động.');
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Không thể đồng bộ quyền truy cập.');
              } finally {
                setBusyKey(null);
              }
            }}
            className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-orange-600 dark:text-orange-400 ${busyKey === 'sync' ? 'animate-spin' : ''}`} />
            <span>{busyKey === 'sync' ? 'Đang đồng bộ...' : 'Đồng bộ quyền bản đồ'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setError(null);
              setShowCreate((v) => !v);
            }}
            className="min-h-[44px] sm:min-h-0 sm:h-10 px-4 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Khởi tạo người dùng mới</span>
          </button>
        </div>
      </div>

      {/* Cloud Backup & Restore Card */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-zinc-950 dark:bg-zinc-800 text-orange-500 flex items-center justify-center shrink-0">
            <Database className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Sao lưu & Phục hồi dữ liệu (JSON)</h3>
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

      {/* Pending Google Join Requests — Approve & Assign Role */}
      {joinRequests.length > 0 && (
        <div className="bg-orange-50/70 dark:bg-orange-950/25 border border-orange-200 dark:border-orange-500/40 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-orange-600 dark:text-orange-400" />
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Duyệt người dùng mới & Cấp vai trò ({joinRequests.length})
              </h3>
            </div>
            <span className="text-[11px] text-zinc-600 dark:text-zinc-400">
              Chọn hồ sơ tạo sẵn để gắn email hoặc tạo mới trực tiếp và cấp vai trò
            </span>
          </div>

          <div className="space-y-2.5">
            {joinRequests.map((req) => {
              const unlinkedUsers = users.filter((u) => !u.linkedUid);
              const selectedStaffId = selectedStaffForReq[req.uid] || unlinkedUsers[0]?.id || '';
              const matchedProfile = unlinkedUsers.find((u) => u.id === selectedStaffId);
              const isCreateNew =
                createModeForReq[req.uid] !== undefined
                  ? createModeForReq[req.uid]
                  : unlinkedUsers.length === 0;
              const assignedRole: UserRole = normalizeUserRole(
                selectedRoleForReq[req.uid] || matchedProfile?.role || 'staff'
              );
              const assignedCanSchedule =
                selectedCanScheduleForReq[req.uid] ??
                (!isCreateNew && matchedProfile && isChainManagerRole(matchedProfile.role)
                  ? matchedProfile.canScheduleOpenings !== false
                  : true);
              const assignedCanGoOpening =
                selectedCanGoOpeningForReq[req.uid] ??
                (!isCreateNew && matchedProfile ? matchedProfile.canGoOpening !== false : true);
              const assignedKiosksReq =
                selectedKiosksForReq[req.uid] ??
                (!isCreateNew && matchedProfile?.assignedKioskIds ? matchedProfile.assignedKioskIds : []);
              const newForm = newUserFormForReq[req.uid] || {
                internalName: req.displayName || req.email.split('@')[0],
                username: slugifyUsername(req.displayName || req.email.split('@')[0]),
                department: req.note || '',
                phone: req.phone || '',
              };

              return (
                <div
                  key={req.uid}
                  className="bg-white dark:bg-zinc-900 border border-orange-200 dark:border-orange-500/40 rounded-xl p-3.5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">{req.displayName || req.email}</div>
                      <div className="text-xs font-mono text-zinc-600 dark:text-zinc-400">{req.email}</div>
                      {(req.phone || req.note) && (
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {[req.phone ? `SĐT: ${req.phone}` : '', req.note ? `Ghi chú: ${req.note}` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </div>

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
                  </div>

                  {!isCreateNew ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={selectedStaffId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            const nextProf = unlinkedUsers.find((u) => u.id === nextId);
                            setSelectedStaffForReq((prev) => ({ ...prev, [req.uid]: nextId }));
                            if (nextProf) {
                              setSelectedRoleForReq((prev) => ({ ...prev, [req.uid]: normalizeUserRole(nextProf.role) }));
                              setSelectedCanGoOpeningForReq((prev) => ({
                                ...prev,
                                [req.uid]: nextProf.canGoOpening !== false,
                              }));
                              setSelectedKiosksForReq((prev) => ({
                                ...prev,
                                [req.uid]: nextProf.assignedKioskIds || [],
                              }));
                            }
                          }}
                          className="h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100 flex-1 min-w-[200px]"
                        >
                          {unlinkedUsers.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.internalName} ({u.username})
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
                            if (nextRole === 'chain_manager') {
                              setSelectedCanScheduleForReq((prev) => ({
                                ...prev,
                                [req.uid]:
                                  prev[req.uid] ??
                                  (matchedProfile && isChainManagerRole(matchedProfile.role)
                                    ? matchedProfile.canScheduleOpenings !== false
                                    : true),
                              }));
                            }
                          }}
                          aria-label="Cấp vai trò khi duyệt"
                          className="h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 font-medium"
                        >
                          <option value="staff">Vai trò: {roleLabel('staff')}</option>
                          <option value="store_manager">Vai trò: {roleLabel('store_manager')}</option>
                          <option value="chain_manager">Vai trò: {roleLabel('chain_manager')}</option>
                          <option value="owner">Vai trò: {roleLabel('owner')}</option>
                          <option value="admin">Vai trò: {roleLabel('admin')}</option>
                        </select>

                        {assignedRole === 'chain_manager' && (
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
                            <span>Cho phép tạo & xếp lịch</span>
                          </label>
                        )}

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

                        <button
                          type="button"
                          disabled={busyKey === `req:${req.uid}` || !selectedStaffId}
                          onClick={async () => {
                            setError(null);
                            setBusyKey(`req:${req.uid}`);
                            try {
                              await onLinkGoogleAccount(
                                selectedStaffId,
                                req.uid,
                                req.email,
                                assignedRole,
                                assignedRole === 'chain_manager' ? assignedCanSchedule : undefined,
                                assignedCanGoOpening,
                                assignedRole === 'store_manager' ? assignedKiosksReq : []
                              );
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Không thể duyệt tài khoản.');
                            } finally {
                              setBusyKey(null);
                            }
                          }}
                          className="min-h-[44px] sm:min-h-0 sm:h-9 px-3.5 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-300 text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Duyệt & Cấp vai trò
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

                      {assignedRole === 'store_manager' &&
                        renderKioskMultiSelect(kiosks, assignedKiosksReq, (kioskId) => {
                          setSelectedKiosksForReq((prev) => {
                            const cur = prev[req.uid] || assignedKiosksReq;
                            return {
                              ...prev,
                              [req.uid]: cur.includes(kioskId)
                                ? cur.filter((id) => id !== kioskId)
                                : [...cur, kioskId],
                            };
                          });
                        })}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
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
                          onChange={(e) =>
                            setSelectedRoleForReq((prev) => ({
                              ...prev,
                              [req.uid]: e.target.value as UserRole,
                            }))
                          }
                          className="h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 font-medium"
                        >
                          <option value="staff">Vai trò: {roleLabel('staff')}</option>
                          <option value="store_manager">Vai trò: {roleLabel('store_manager')}</option>
                          <option value="chain_manager">Vai trò: {roleLabel('chain_manager')}</option>
                          <option value="owner">Vai trò: {roleLabel('owner')}</option>
                          <option value="admin">Vai trò: {roleLabel('admin')}</option>
                        </select>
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
                          placeholder="Bộ phận / Khu vực"
                          className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100"
                        />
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

                      {assignedRole === 'store_manager' &&
                        renderKioskMultiSelect(kiosks, assignedKiosksReq, (kioskId) => {
                          setSelectedKiosksForReq((prev) => {
                            const cur = prev[req.uid] || assignedKiosksReq;
                            return {
                              ...prev,
                              [req.uid]: cur.includes(kioskId)
                                ? cur.filter((id) => id !== kioskId)
                                : [...cur, kioskId],
                            };
                          });
                        })}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {assignedRole === 'chain_manager' && (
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
                              <span>Cho phép Quản lý tạo & xếp lịch khai trương</span>
                            </label>
                          )}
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
                            disabled={busyKey === `req:${req.uid}` || !newForm.internalName.trim() || !newForm.username.trim()}
                            onClick={async () => {
                              setError(null);
                              setBusyKey(`req:${req.uid}`);
                              try {
                                await onApproveAndCreateUser({
                                  uid: req.uid,
                                  email: req.email,
                                  internalName: newForm.internalName,
                                  username: newForm.username,
                                  role: assignedRole,
                                  canScheduleOpenings: assignedRole === 'chain_manager' ? assignedCanSchedule : undefined,
                                  canGoOpening: assignedCanGoOpening,
                                  assignedKioskIds: assignedRole === 'store_manager' ? assignedKiosksReq : [],
                                  department: newForm.department,
                                  phone: newForm.phone,
                                });
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'Không thể tạo và duyệt người dùng.');
                              } finally {
                                setBusyKey(null);
                              }
                            }}
                            className="min-h-[44px] sm:min-h-0 sm:h-9 px-3.5 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-300 text-white text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            Tạo hồ sơ, Duyệt & Cấp vai trò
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

      {showCreate && (
        <form onSubmit={handleCreate} className="bg-white dark:bg-zinc-900 border border-orange-300 dark:border-orange-500/50 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Cấp hồ sơ nhân sự mới</h3>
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

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Phân vai trò</label>
              <select
                value={role}
                onChange={(e) => {
                  const nextRole = e.target.value as UserRole;
                  setRole(nextRole);
                  if (nextRole === 'chain_manager') {
                    setCanScheduleOpenings(true);
                  }
                }}
                className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              >
                {renderRoleOptions()}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Bộ phận / Khu vực</label>
              <ClearableInput
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                onClear={() => setDepartment('')}
                clearButtonLabel="Xóa bộ phận"
                placeholder="Kỹ thuật / Sự kiện / Miền Nam"
                className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Số điện thoại</label>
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
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Có thể đi khai trương
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Hiển thị nhân sự này trong danh sách chọn khi tạo mới và chỉnh sửa lịch khai trương.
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

          {role === 'chain_manager' && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Cho phép tạo & xếp lịch khai trương
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Bật sẵn theo mặc định. Khi tắt, Quản lý vẫn xem toàn bộ lịch và báo/sửa lịch off hộ nhân viên.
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

          {role === 'store_manager' &&
            renderKioskMultiSelect(kiosks, assignedKioskIds, (kioskId) =>
              setAssignedKioskIds((prev) =>
                prev.includes(kioskId) ? prev.filter((id) => id !== kioskId) : [...prev, kioskId]
              )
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
      )}

      {/* User Directory: Mobile Cards (< md) & Desktop Table (>= md) */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
        {/* Mobile Card Directory */}
        <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800">
          {users.map((u) => {
            const normalizedRole = normalizeUserRole(u.role);
            const isSelf = u.id === currentUser.id;
            const activeAdminCount = users.filter((x) => x.role === 'admin' && x.isActive).length;
            const isSoleActiveAdmin = normalizedRole === 'admin' && u.isActive && activeAdminCount <= 1;
            const isToggling = busyKey === `toggle:${u.id}`;
            const isDeleting = busyKey === `delete:${u.id}`;
            const isUpdatingRole = busyKey === `role:${u.id}`;
            const isUpdatingSchedule = busyKey === `sched:${u.id}`;
            const canSchedule = isChainManagerRole(normalizedRole)
              ? u.canScheduleOpenings !== false
              : isChainOperatorRole(normalizedRole);
            const canOpening = u.canGoOpening !== false;
            const assignedKioskSummary =
              normalizedRole === 'store_manager'
                ? (u.assignedKioskIds || [])
                    .map((kid) => kioskMap.get(kid)?.code || kioskMap.get(kid)?.name || kid)
                    .join(', ')
                : '';

            return (
              <div
                key={`m_${u.id}`}
                className={`p-4 space-y-3 ${
                  !u.isActive ? 'bg-zinc-50/60 dark:bg-zinc-950/40 opacity-85' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {u.internalName}{' '}
                      {isSelf && (
                        <span className="text-xs font-normal text-orange-600 dark:text-orange-400">(Bạn)</span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="font-mono text-zinc-700 dark:text-zinc-300">{u.username}</span>
                      <span aria-hidden="true">·</span>
                      <span>{u.department || 'Chưa rõ bộ phận'}</span>
                      {u.phone && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{u.phone}</span>
                        </>
                      )}
                      {!canOpening && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 dark:text-amber-400 font-medium">Không đi khai trương</span>
                        </>
                      )}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      u.isActive
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {u.isActive ? 'Hoạt động' : 'Đã khóa'}
                  </span>
                </div>

                {normalizedRole === 'store_manager' && (
                  <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
                    Quầy phụ trách:{' '}
                    {assignedKioskSummary ? (
                      <strong className="font-medium text-zinc-800 dark:text-zinc-200">{assignedKioskSummary}</strong>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-400 font-medium">Chưa gán quầy</span>
                    )}
                  </div>
                )}

                <div className="text-xs">
                  {u.linkedUid ? (
                    <div className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                      <UserCheck className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-mono truncate">{u.linkedEmail || 'Đã liên kết Google'}</span>
                    </div>
                  ) : u.linkedEmail ? (
                    <div className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                      <Mail className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-mono truncate">Chờ Google: {u.linkedEmail}</span>
                    </div>
                  ) : (
                    <span className="text-zinc-400 dark:text-zinc-500">Chưa gắn tài khoản Google</span>
                  )}
                </div>

                {isChainManagerRole(normalizedRole) && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/50 px-3 py-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                        Quyền tạo & xếp lịch
                      </div>
                      <div
                        className={`text-[11px] font-medium ${
                          canSchedule
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {canSchedule ? 'Được tạo & xếp lịch' : 'Chỉ xem & lịch off'}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={canSchedule}
                      aria-label={`Quyền tạo và xếp lịch của ${u.internalName}`}
                      disabled={isSelf || isUpdatingSchedule || isUpdatingRole}
                      onClick={() => void handleToggleManagerSchedule(u)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-end cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed touch-manipulation"
                    >
                      <span
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                          canSchedule ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                            canSchedule ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <select
                    value={normalizedRole}
                    disabled={isSelf || isUpdatingRole}
                    onChange={async (e) => {
                      setError(null);
                      setBusyKey(`role:${u.id}`);
                      try {
                        await onUpdateUser(u.id, { role: e.target.value as UserRole });
                      } catch (err) {
                        setError(formatUserActionError(err, 'Lỗi phân vai trò.'));
                      } finally {
                        setBusyKey(null);
                      }
                    }}
                    aria-label={`Vai trò của ${u.internalName}`}
                    className="min-h-[44px] px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-800 dark:text-zinc-200 disabled:bg-zinc-50 dark:disabled:bg-zinc-900 disabled:text-zinc-500"
                  >
                    {renderRoleOptions()}
                  </select>

                  {deleteConfirmId === u.id ? (
                    <div className="flex items-center gap-1.5 ml-auto">
                      <span className="text-xs text-red-700 dark:text-red-400 font-medium">Xóa?</span>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={async () => {
                          setError(null);
                          setBusyKey(`delete:${u.id}`);
                          try {
                            await onDeleteUser(u.id);
                            setDeleteConfirmId(null);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Không thể xóa.');
                          } finally {
                            setBusyKey(null);
                          }
                        }}
                        className="min-h-[44px] px-3 bg-red-600 text-white text-xs font-semibold rounded-xl cursor-pointer touch-manipulation"
                      >
                        {isDeleting ? 'Đang xóa...' : 'Xác nhận'}
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setDeleteConfirmId(null)}
                        className="min-h-[44px] px-3 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs rounded-xl cursor-pointer touch-manipulation"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                      {!isSelf && (
                        <button
                          type="button"
                          disabled={isToggling || isSoleActiveAdmin}
                          onClick={() => void handleToggleUserActive(u)}
                          className={`min-h-[44px] px-3 border text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed touch-manipulation ${
                            u.isActive
                              ? 'bg-white dark:bg-zinc-950 border-amber-200 dark:border-amber-500/40 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                              : 'bg-emerald-600 border-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                        >
                          {u.isActive ? (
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
                      <button
                        type="button"
                        onClick={() => openEditModal(u)}
                        className="min-h-[44px] px-3 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 hover:border-orange-400 hover:bg-orange-50/60 dark:hover:bg-orange-950/40 text-zinc-800 dark:text-zinc-200 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Sửa</span>
                      </button>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmId(u.id)}
                          aria-label={`Xóa ${u.internalName}`}
                          className="min-h-[44px] px-3 bg-white dark:bg-zinc-950 border border-red-200 dark:border-red-500/40 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-400 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Xóa</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-950 dark:bg-[#232427] text-xs font-semibold text-zinc-200">
                <th className="py-3 px-4">Tên nhân sự</th>
                <th className="py-3 px-4">Tài khoản & Google</th>
                <th className="py-3 px-4">Vai trò</th>
                <th className="py-3 px-4">Bộ phận & Liên hệ</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-sm">
              {users.map((u) => {
                const normalizedRole = normalizeUserRole(u.role);
                const isSelf = u.id === currentUser.id;
                const activeAdminCount = users.filter((x) => x.role === 'admin' && x.isActive).length;
                const isSoleActiveAdmin = normalizedRole === 'admin' && u.isActive && activeAdminCount <= 1;
                const isToggling = busyKey === `toggle:${u.id}`;
                const isDeleting = busyKey === `delete:${u.id}`;
                const isUpdatingRole = busyKey === `role:${u.id}`;
                const isUpdatingSchedule = busyKey === `sched:${u.id}`;
                const canSchedule = isChainManagerRole(normalizedRole)
                  ? u.canScheduleOpenings !== false
                  : isChainOperatorRole(normalizedRole);
                const canOpening = u.canGoOpening !== false;
                const assignedKioskSummary =
                  normalizedRole === 'store_manager'
                    ? (u.assignedKioskIds || [])
                        .map((kid) => kioskMap.get(kid)?.code || kioskMap.get(kid)?.name || kid)
                        .join(', ')
                    : '';
                return (
                  <tr
                    key={u.id}
                    className={`hover:bg-zinc-50/80 dark:hover:bg-zinc-800/50 ${
                      !u.isActive ? 'bg-zinc-50/50 dark:bg-zinc-950/40 opacity-80' : ''
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {u.internalName}{' '}
                        {isSelf && (
                          <span className="text-xs font-normal text-orange-600 dark:text-orange-400">(Bạn)</span>
                        )}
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
                            <span aria-hidden="true" className="text-zinc-400">·</span>
                            <span className="text-amber-700 dark:text-amber-400">Không đi khai trương</span>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs text-zinc-700 dark:text-zinc-300">{u.username}</div>
                      {u.linkedUid ? (
                        <div className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                          <UserCheck className="w-3 h-3" />
                          <span className="font-mono truncate max-w-[180px]">
                            {u.linkedEmail || 'Đã liên kết Google'}
                          </span>
                        </div>
                      ) : u.linkedEmail ? (
                        <div className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                          <Mail className="w-3 h-3" />
                          <span className="font-mono truncate max-w-[180px]">Chờ: {u.linkedEmail}</span>
                        </div>
                      ) : (
                        <div className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">Chưa gắn Google</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="space-y-1.5">
                        <select
                          value={normalizedRole}
                          disabled={isSelf || isUpdatingRole}
                          onChange={async (e) => {
                            setError(null);
                            setBusyKey(`role:${u.id}`);
                            try {
                              await onUpdateUser(u.id, { role: e.target.value as UserRole });
                            } catch (err) {
                              setError(formatUserActionError(err, 'Lỗi phân vai trò.'));
                            } finally {
                              setBusyKey(null);
                            }
                          }}
                          aria-label={`Vai trò của ${u.internalName}`}
                          className="h-8 px-2.5 text-xs bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-200 disabled:bg-zinc-50 dark:disabled:bg-zinc-900 disabled:text-zinc-500"
                        >
                          {renderRoleOptions()}
                        </select>

                        {isChainManagerRole(normalizedRole) && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={canSchedule}
                              aria-label={`Quyền tạo và xếp lịch của ${u.internalName}`}
                              disabled={isSelf || isUpdatingSchedule || isUpdatingRole}
                              onClick={() => void handleToggleManagerSchedule(u)}
                              title={
                                canSchedule
                                  ? 'Đang bật quyền tạo & xếp lịch khai trương — bấm để tắt'
                                  : 'Đang tắt quyền tạo & xếp lịch (chỉ xem & báo/sửa lịch off) — bấm để bật'
                              }
                              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                canSchedule ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                                  canSchedule ? 'translate-x-4.5' : 'translate-x-0.5'
                                }`}
                              />
                            </button>
                            <span
                              className={`text-[11px] font-medium whitespace-nowrap ${
                                canSchedule
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-zinc-500 dark:text-zinc-400'
                              }`}
                            >
                              {isUpdatingSchedule
                                ? 'Đang lưu...'
                                : canSchedule
                                ? 'Được xếp lịch'
                                : 'Chỉ xem & lịch off'}
                            </span>
                          </div>
                        )}

                        {normalizedRole === 'store_manager' && (
                          <div className="text-[11px] text-zinc-600 dark:text-zinc-400 max-w-[220px] truncate">
                            {assignedKioskSummary ? (
                              <span>Quầy: <strong className="font-medium text-zinc-800 dark:text-zinc-200">{assignedKioskSummary}</strong></span>
                            ) : (
                              <span className="text-amber-700 dark:text-amber-400">Chưa gán quầy</span>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-zinc-600 dark:text-zinc-400">
                      <div>{u.department || '—'}</div>
                      {u.phone && <div className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">{u.phone}</div>}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {deleteConfirmId === u.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <span className="text-xs text-red-700 dark:text-red-400 font-medium">Xóa?</span>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={async () => {
                              setError(null);
                              setBusyKey(`delete:${u.id}`);
                              try {
                                await onDeleteUser(u.id);
                                setDeleteConfirmId(null);
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'Không thể xóa.');
                              } finally {
                                setBusyKey(null);
                              }
                            }}
                            className="h-8 px-2.5 bg-red-600 text-white text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            {isDeleting ? 'Đang xóa...' : 'Xác nhận'}
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setDeleteConfirmId(null)}
                            className="h-8 px-2.5 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs rounded-lg cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          {!isSelf && (
                            <button
                              type="button"
                              disabled={isToggling || isSoleActiveAdmin}
                              onClick={() => void handleToggleUserActive(u)}
                              title={
                                isSoleActiveAdmin
                                  ? 'Không thể khóa Quản trị viên duy nhất đang hoạt động'
                                  : u.isActive
                                  ? 'Tắt hoạt động tài khoản này'
                                  : 'Mở khóa tài khoản này'
                              }
                              className={`h-8 px-2.5 border text-xs font-medium rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                u.isActive
                                  ? 'bg-white dark:bg-zinc-950 border-amber-200 dark:border-amber-500/40 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                                  : 'bg-emerald-600 border-emerald-600 hover:bg-emerald-700 text-white'
                              }`}
                            >
                              {u.isActive ? (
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
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="h-8 px-2.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 hover:border-orange-400 hover:bg-orange-50/60 dark:hover:bg-orange-950/40 text-zinc-800 dark:text-zinc-200 text-xs font-medium rounded-lg inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Sửa</span>
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(u.id)}
                              aria-label={`Xóa ${u.internalName}`}
                              className="h-8 px-2.5 bg-white dark:bg-zinc-950 border border-red-200 dark:border-red-500/40 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-400 text-xs font-medium rounded-lg inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Xóa</span>
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit User Modal */}
      {editModalUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-[2px]"
          onClick={() => busyKey !== `edit:${editModalUser.id}` && setEditModalUser(null)}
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
                  <h3 className="text-sm font-bold text-white dark:text-zinc-100">Chỉnh sửa thông tin người dùng</h3>
                  <p className="text-[11px] text-zinc-400">Cập nhật hồ sơ, vai trò, quyền khai trương & quầy takeaway</p>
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

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Tên người dùng nội bộ <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <ClearableInput
                  type="text"
                  required
                  value={editInternalName}
                  onChange={(e) => setEditInternalName(e.target.value)}
                  onClear={() => setEditInternalName('')}
                  clearButtonLabel="Xóa tên người dùng"
                  placeholder="Ví dụ: Trần Văn An"
                  className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Tên đăng nhập <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <ClearableInput
                  type="text"
                  required
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  onClear={() => setEditUsername('')}
                  clearButtonLabel="Xóa tên đăng nhập"
                  placeholder="tranvanan"
                  className="w-full h-10 px-3 text-sm font-mono bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                />
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                  Chỉ gồm chữ thường, số, dấu chấm hoặc gạch dưới (3–32 ký tự).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Vai trò</label>
                  <select
                    value={editRole}
                    disabled={editModalUser.id === currentUser.id}
                    onChange={(e) => {
                      const nextRole = e.target.value as UserRole;
                      setEditRole(nextRole);
                      if (nextRole === 'chain_manager') {
                        setEditCanScheduleOpenings(
                          isChainManagerRole(editModalUser.role)
                            ? editModalUser.canScheduleOpenings !== false
                            : true
                        );
                      } else if (nextRole === 'admin' || nextRole === 'owner') {
                        setEditCanScheduleOpenings(true);
                      } else {
                        setEditCanScheduleOpenings(false);
                      }
                    }}
                    className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600 disabled:bg-zinc-100 dark:disabled:bg-zinc-800 disabled:text-zinc-500"
                  >
                    {renderRoleOptions()}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Số điện thoại</label>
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
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Có thể đi khai trương
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Bật để hiển thị trong danh sách nhân sự khi tạo mới hoặc chỉnh sửa lịch khai trương. Khi tắt, nhân sự sẽ được ẩn khỏi danh sách chọn lịch khai trương.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={editCanGoOpening}
                  aria-label="Có thể chọn nhân sự này đi khai trương"
                  onClick={() => setEditCanGoOpening((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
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

              {editRole === 'chain_manager' && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Cho phép tạo & xếp lịch khai trương
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Khi tắt, Quản lý vẫn xem toàn bộ lịch trình và báo/sửa lịch off hộ nhân viên.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editCanScheduleOpenings}
                    aria-label="Cho phép Quản lý tạo và xếp lịch khai trương"
                    disabled={editModalUser.id === currentUser.id}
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
              )}

              {editRole === 'store_manager' &&
                renderKioskMultiSelect(kiosks, editAssignedKioskIds, (kioskId) =>
                  setEditAssignedKioskIds((prev) =>
                    prev.includes(kioskId) ? prev.filter((id) => id !== kioskId) : [...prev, kioskId]
                  )
                )}

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Bộ phận / Khu vực</label>
                <ClearableInput
                  type="text"
                  value={editDepartment}
                  onChange={(e) => setEditDepartment(e.target.value)}
                  onClear={() => setEditDepartment('')}
                  clearButtonLabel="Xóa bộ phận"
                  placeholder="Kỹ thuật / Sự kiện / Miền Nam"
                  className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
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
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                  Khi nhân sự đăng nhập bằng email Google này, hệ thống sẽ tự động gắn đúng hồ sơ và vai trò.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={busyKey === `edit:${editModalUser.id}`}
                  onClick={() => setEditModalUser(null)}
                  className="min-h-[44px] sm:min-h-0 sm:h-10 px-4 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-medium rounded-xl cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busyKey === `edit:${editModalUser.id}`}
                  className="min-h-[44px] sm:min-h-0 sm:h-10 px-4 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                >
                  {busyKey === `edit:${editModalUser.id}` ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Upcoming Schedule Warning Modal when Deactivating Staff */}
      {deactivateTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-[2px]"
          onClick={() => busyKey !== `toggle:${deactivateTarget.user.id}` && setDeactivateTarget(null)}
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
                Tài khoản <strong className="text-zinc-900 dark:text-zinc-100">{deactivateTarget.user.internalName}</strong> đang được phân công trong các lịch khai trương dưới đây. Nếu khóa ngay, nhân sự sẽ không thể đăng nhập và cần được điều phối thay thế trên lịch:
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
                    } catch (err) {
                      setError(formatUserActionError(err, 'Không thể khóa tài khoản.'));
                      setDeactivateTarget(null);
                    } finally {
                      setBusyKey(null);
                    }
                  }}
                  className="min-h-[44px] px-4 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{busyKey === `toggle:${deactivateTarget.user.id}` ? 'Đang khóa...' : 'Xác nhận khóa tài khoản'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
