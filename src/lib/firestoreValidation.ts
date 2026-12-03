import type {
  AppModuleId,
  AuditLogActionType,
  AuditLogModule,
  AuditLogTargetType,
  ConfirmationStatus,
  KioskFeedbackCategory,
  KioskFeedbackPriority,
  KioskFeedbackStatus,
  KioskShiftStatus,
  LegacyUserRole,
  NotificationType,
  OpeningStatus,
  TakeawayShiftTemplate,
  UnitType,
  UserRole,
  WorkSession,
} from '../shared/types';

export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const USERNAME_REGEX = /^[a-z0-9._-]+$/;
export const DATE_YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const VALID_ROLES: UserRole[] = [
  'admin',
  'owner',
  'chain_manager',
  'store_manager',
  'shop_manager',
  'staff',
];
export const VALID_SESSIONS: WorkSession[] = ['morning', 'afternoon', 'evening', 'full_day'];
export const VALID_CONFIRMATIONS: ConfirmationStatus[] = ['pending', 'confirmed', 'busy'];
export const VALID_OPENING_STATUSES: OpeningStatus[] = ['active', 'cancelled'];
export const VALID_NOTIFICATION_TYPES: NotificationType[] = [
  'assigned',
  'updated',
  'cancelled',
  'confirmation_requested',
  'staff_response',
  'kiosk_shift_assigned',
  'kiosk_feedback',
];
export const VALID_KIOSK_SHIFT_STATUSES: KioskShiftStatus[] = ['scheduled', 'cancelled'];
export const VALID_FEEDBACK_CATEGORIES: KioskFeedbackCategory[] = [
  'location',
  'equipment',
  'customer_sales',
  'security_parking',
  'other',
];
export const VALID_FEEDBACK_PRIORITIES: KioskFeedbackPriority[] = ['low', 'medium', 'high'];
export const VALID_FEEDBACK_STATUSES: KioskFeedbackStatus[] = ['open', 'in_progress', 'resolved'];

export const APP_MODULES: Array<{
  id: AppModuleId;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'opening',
    label: 'Khai Trương',
    shortLabel: 'Khai Trương',
    description: 'Lịch trình, bản đồ điểm khai trương & báo lịch off',
  },
  {
    id: 'takeaway',
    label: 'Quầy Takeaway',
    shortLabel: 'Takeaway',
    description: 'Quản lý quầy, xếp ca, chấm công GPS & phản hồi điểm bán',
  },
];

export const VALID_APP_MODULES: AppModuleId[] = ['opening', 'takeaway'];
export const VALID_UNIT_TYPES: UnitType[] = ['store', 'shop', 'department'];
export const VALID_AUDIT_MODULES: AuditLogModule[] = ['opening', 'takeaway', 'config'];

export const VALID_AUDIT_TARGET_TYPES: AuditLogTargetType[] = [
  'opening',
  'assignment',
  'dayoff',
  'kiosk',
  'kiosk_shift',
  'attendance',
  'feedback',
  'user',
  'unit',
  'google_request',
  'system',
];

export const VALID_AUDIT_ACTION_TYPES: AuditLogActionType[] = [
  'opening_create',
  'opening_update',
  'opening_cancel',
  'opening_restore',
  'opening_delete',
  'opening_remind',
  'assignment_respond',
  'dayoff_save',
  'dayoff_update',
  'dayoff_delete',
  'kiosk_create',
  'kiosk_update',
  'kiosk_toggle',
  'kiosk_shift_create',
  'kiosk_shift_delete',
  'kiosk_checkin',
  'kiosk_checkout',
  'feedback_create',
  'feedback_update',
  'user_create',
  'user_update',
  'user_lock_toggle',
  'user_delete',
  'google_approve',
  'google_dismiss',
  'unit_create',
  'unit_update',
  'unit_toggle',
  'unit_delete',
  'system_sync',
  'system_import',
];

export function inferAuditModuleFromAction(actionType: AuditLogActionType): AuditLogModule {
  if (
    actionType.startsWith('opening_') ||
    actionType === 'assignment_respond' ||
    actionType.startsWith('dayoff_')
  ) {
    return 'opening';
  }
  if (
    actionType.startsWith('kiosk_') ||
    actionType.startsWith('feedback_')
  ) {
    return 'takeaway';
  }
  return 'config';
}

export const DEFAULT_KIOSK_RADIUS_METERS = 150;
export const MIN_KIOSK_RADIUS_METERS = 10;
export const MAX_KIOSK_RADIUS_METERS = 5000;

export function normalizeUserRole(raw: unknown): UserRole {
  const val = String(raw ?? '').trim();
  if (val === 'admin') return 'admin';
  if (val === 'owner') return 'owner';
  if (val === 'chain_manager' || val === 'manager') return 'chain_manager';
  if (val === 'store_manager') return 'store_manager';
  if (val === 'shop_manager') return 'shop_manager';
  return 'staff';
}

export function isValidRoleInput(raw: unknown): boolean {
  const val = String(raw ?? '').trim();
  return VALID_ROLES.includes(val as UserRole) || val === 'manager';
}

export function isChainOperatorRole(raw: unknown): boolean {
  const role = normalizeUserRole(raw);
  return role === 'admin' || role === 'owner' || role === 'chain_manager';
}

export function hasGlobalTakeawayAccessRole(raw: unknown): boolean {
  const role = normalizeUserRole(raw);
  return role === 'admin' || role === 'owner';
}

export function canSelectMultipleStoresRole(raw: unknown): boolean {
  const role = normalizeUserRole(raw);
  return (
    role === 'chain_manager' ||
    role === 'store_manager' ||
    role === 'shop_manager' ||
    role === 'staff'
  );
}

export function canManageAnyTakeawayRole(raw: unknown): boolean {
  const role = normalizeUserRole(raw);
  return role === 'admin' || role === 'owner' || role === 'chain_manager' || role === 'store_manager';
}

export function canCreateStaffRole(raw: unknown): boolean {
  const role = normalizeUserRole(raw);
  return (
    role === 'admin' ||
    role === 'chain_manager' ||
    role === 'store_manager' ||
    role === 'shop_manager'
  );
}

export function canApproveGoogleLinkRole(raw: unknown): boolean {
  return normalizeUserRole(raw) === 'admin';
}

export function canAccessUsersTabRole(raw: unknown): boolean {
  return canCreateStaffRole(raw);
}

export function canAccessConfigTabRole(raw: unknown): boolean {
  return canCreateStaffRole(raw);
}

export function normalizeUnitType(raw: unknown): UnitType {
  const val = String(raw ?? '').trim().toLowerCase();
  if (val === 'shop') return 'shop';
  if (val === 'department') return 'department';
  return 'store';
}

export function unitTypeLabel(raw: unknown): string {
  const normalized = normalizeUnitType(raw);
  if (normalized === 'shop') return 'Quán';
  if (normalized === 'department') return 'Bộ phận';
  return 'Cửa hàng';
}

export function sanitizeAllowedWorkspaces(raw: unknown): AppModuleId[] {
  if (!Array.isArray(raw)) return [];
  const rawSet = new Set(
    raw
      .map((item) => String(item ?? '').trim().toLowerCase())
      .filter((item): item is AppModuleId => VALID_APP_MODULES.includes(item as AppModuleId))
  );
  return VALID_APP_MODULES.filter((mod) => rawSet.has(mod));
}

export function resolveAllowedWorkspaces(raw?: unknown): AppModuleId[] {
  if (Array.isArray(raw)) {
    return sanitizeAllowedWorkspaces(raw);
  }
  return ['opening'];
}

export function resolveDefaultWorkspace(
  rawDefault: unknown,
  allowedWorkspaces: AppModuleId[]
): AppModuleId {
  const clean = String(rawDefault ?? '').trim().toLowerCase() as AppModuleId;
  if (VALID_APP_MODULES.includes(clean) && allowedWorkspaces.includes(clean)) {
    return clean;
  }
  return allowedWorkspaces[0] || 'opening';
}

export function canManagerManageStaff(params: {
  actorRole: LegacyUserRole;
  actorUid?: string;
  actorStoreId?: string;
  actorDepartment?: string;
  actorAssignedStoreIds?: string[];
  target: {
    role: LegacyUserRole;
    storeId?: string;
    assignedStoreIds?: string[];
    department?: string;
    createdByUid?: string;
  };
}): boolean {
  const actorRole = normalizeUserRole(params.actorRole);
  if (actorRole === 'admin') return true;
  const targetRole = normalizeUserRole(params.target.role);
  const actorUid = String(params.actorUid || '').trim();
  const actorEffectiveStores = resolveEffectiveUserStoreIds({
    assignedStoreIds: params.actorAssignedStoreIds,
    storeId: params.actorStoreId,
  });
  const targetEffectiveStores = resolveEffectiveUserStoreIds({
    assignedStoreIds: params.target.assignedStoreIds,
    storeId: params.target.storeId,
  });

  if (actorRole === 'chain_manager') {
    if (targetRole !== 'store_manager' && targetRole !== 'staff') {
      return false;
    }
    if (actorUid && params.target.createdByUid && params.target.createdByUid === actorUid) {
      if (targetRole === 'staff' || targetEffectiveStores.length === 0) {
        return true;
      }
    }
    return storesIntersect(actorEffectiveStores, targetEffectiveStores);
  }

  if (targetRole !== 'staff') return false;
  if (actorUid && params.target.createdByUid && params.target.createdByUid === actorUid) {
    return true;
  }
  if (actorRole === 'store_manager') {
    return storesIntersect(actorEffectiveStores, targetEffectiveStores);
  }
  if (actorRole === 'shop_manager') {
    if (storesIntersect(actorEffectiveStores, targetEffectiveStores)) {
      return true;
    }
    const actorDeptKey = normalizeStoreNameKey(params.actorDepartment);
    const targetDeptKey = normalizeStoreNameKey(params.target.department);
    return Boolean(actorDeptKey && targetDeptKey && actorDeptKey === targetDeptKey);
  }
  return false;
}

export function clampString(value: unknown, maxLength: number): string {
  return String(value ?? '').trim().slice(0, maxLength);
}

export function sanitizeId(raw: unknown, prefix = 'id'): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  if (cleaned.length > 0 && ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export function assertValidId(id: string, label = 'ID'): string {
  if (!id || id.length > 128 || !ID_REGEX.test(id)) {
    throw new Error(`${label} không hợp lệ.`);
  }
  return id;
}

export function validateUsername(raw: unknown): string {
  const normalized = String(raw ?? '').trim().toLowerCase();
  if (normalized.length < 3 || normalized.length > 32 || !USERNAME_REGEX.test(normalized)) {
    throw new Error('Tên đăng nhập chỉ gồm chữ thường, số, dấu chấm hoặc gạch dưới (3-32 ký tự).');
  }
  return normalized;
}

export function validateDateYMD(raw: unknown, label = 'Ngày'): string {
  const val = String(raw ?? '').trim();
  if (!DATE_YMD_REGEX.test(val)) {
    throw new Error(`${label} không đúng định dạng YYYY-MM-DD.`);
  }
  return val;
}

export function isValidTimeHHmm(raw: unknown): boolean {
  return TIME_HHMM_REGEX.test(String(raw ?? '').trim());
}

export function validateTimeHHmm(raw: unknown, label = 'Giờ'): string {
  const val = String(raw ?? '').trim();
  if (!TIME_HHMM_REGEX.test(val)) {
    throw new Error(`${label} phải theo định dạng HH:mm (ví dụ 06:30).`);
  }
  return val;
}

export function clampCoord(raw: unknown, min: number, max: number): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  if (Number.isNaN(num) || !Number.isFinite(num)) return null;
  if (num < min || num > max) return null;
  return Number(num.toFixed(6));
}

export function clampRadiusMeters(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return DEFAULT_KIOSK_RADIUS_METERS;
  return Math.max(MIN_KIOSK_RADIUS_METERS, Math.min(MAX_KIOSK_RADIUS_METERS, Math.round(num)));
}

export function boundTeamUids(uids: string[]): string[] {
  const clean = Array.from(
    new Set(uids.map((u) => String(u || '').trim()).filter((u) => u.length > 0 && ID_REGEX.test(u)))
  );
  return clean.slice(0, 100);
}

export function sanitizeKioskIds(kioskIds: unknown): string[] {
  if (!Array.isArray(kioskIds)) return [];
  const clean = Array.from(
    new Set(
      kioskIds
        .map((id) => String(id ?? '').trim())
        .filter((id) => id.length > 0 && id.length <= 128 && ID_REGEX.test(id))
    )
  );
  return clean.slice(0, 100);
}

export function sanitizeStoreIds(storeIds: unknown): string[] {
  return sanitizeKioskIds(storeIds);
}

export function resolveEffectiveUserStoreIds(params: {
  assignedStoreIds?: unknown;
  storeId?: unknown;
}): string[] {
  const fromArray = Array.isArray(params.assignedStoreIds) ? params.assignedStoreIds : [];
  const single = params.storeId ? [String(params.storeId)] : [];
  return sanitizeStoreIds([...fromArray, ...single]);
}

export function storesIntersect(storeIdsA: unknown, storeIdsB: unknown): boolean {
  const listA = sanitizeStoreIds(storeIdsA);
  if (listA.length === 0) return false;
  const setB = new Set(sanitizeStoreIds(storeIdsB));
  if (setB.size === 0) return false;
  return listA.some((id) => setB.has(id));
}

export function mergeScopedStoreAssignments(params: {
  existingStoreIds?: unknown;
  selectedScopedStoreIds?: unknown;
  actorAllowedStoreIds?: unknown;
}): string[] {
  const existing = sanitizeStoreIds(params.existingStoreIds ?? []);
  const selected = sanitizeStoreIds(params.selectedScopedStoreIds ?? []);
  if (params.actorAllowedStoreIds === undefined || params.actorAllowedStoreIds === null) {
    return selected;
  }
  const actorAllowedSet = new Set(sanitizeStoreIds(params.actorAllowedStoreIds));
  const preservedOutOfScope = existing.filter((id) => !actorAllowedSet.has(id));
  const scopedSelected = selected.filter((id) => actorAllowedSet.has(id));
  return sanitizeStoreIds([...scopedSelected, ...preservedOutOfScope]);
}

export function normalizeStoreNameKey(name: unknown): string {
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function resolveEffectiveAssignedKioskIds(params: {
  assignedStoreIds?: string[];
  assignedKioskIds?: string[];
  kiosks: Array<{ id: string; storeId?: string }>;
  fallbackToLegacyKiosks?: boolean;
}): string[] {
  const storeIds = sanitizeStoreIds(params.assignedStoreIds ?? []);
  if (storeIds.length > 0) {
    const storeSet = new Set(storeIds);
    return sanitizeKioskIds(
      params.kiosks
        .filter((k) => Boolean(k.storeId) && storeSet.has(String(k.storeId)))
        .map((k) => k.id)
    );
  }
  if (params.fallbackToLegacyKiosks !== false) {
    return sanitizeKioskIds(params.assignedKioskIds ?? []);
  }
  return [];
}

export function sanitizeShiftTemplates(rawList: unknown): TakeawayShiftTemplate[] {
  if (!Array.isArray(rawList)) return [];
  const out: TakeawayShiftTemplate[] = [];
  const seenIds = new Set<string>();
  for (const item of rawList.slice(0, 20)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<TakeawayShiftTemplate>;
    const name = clampString(obj.name || '', 80);
    const startTime = String(obj.startTime || '').trim();
    const endTime = String(obj.endTime || '').trim();
    if (!name || !TIME_HHMM_REGEX.test(startTime) || !TIME_HHMM_REGEX.test(endTime)) continue;
    let id = sanitizeId(obj.id || `tpl_${out.length + 1}`, 'tpl');
    while (seenIds.has(id)) {
      id = sanitizeId(`${id}_${out.length + 1}`, 'tpl');
    }
    seenIds.add(id);
    const earlyRaw = Number(obj.earlyCheckInMinutes);
    const lateRaw = Number(obj.lateGraceMinutes);
    out.push({
      id,
      name,
      startTime,
      endTime,
      earlyCheckInMinutes: Number.isFinite(earlyRaw)
        ? Math.max(0, Math.min(180, Math.round(earlyRaw)))
        : 30,
      lateGraceMinutes: Number.isFinite(lateRaw)
        ? Math.max(0, Math.min(180, Math.round(lateRaw)))
        : 10,
    });
  }
  return out;
}

export { sanitizeSafeHttpUrl } from './securityUtils.ts';

export function defaultCanScheduleOpeningsForRole(role: LegacyUserRole): boolean {
  const normalized = normalizeUserRole(role);
  return normalized === 'admin' || normalized === 'owner' || normalized === 'chain_manager';
}

export function resolveCanScheduleOpenings(role: LegacyUserRole, rawValue?: unknown): boolean {
  const defaultAllowed = defaultCanScheduleOpeningsForRole(role);
  return typeof rawValue === 'boolean' ? rawValue : defaultAllowed;
}

export function resolveCanGoOpening(rawValue?: unknown): boolean {
  return rawValue !== false;
}

export function canEditSchedulePermissionRole(role: LegacyUserRole): boolean {
  return normalizeUserRole(role) === 'admin';
}

export function canEditGoOpeningRole(role: LegacyUserRole): boolean {
  const normalized = normalizeUserRole(role);
  return normalized === 'admin' || normalized === 'chain_manager';
}

export interface UserAccessSyncPlan {
  syncMemberDoc: boolean;
  adminGrantAction: 'none' | 'create_if_missing' | 'delete';
}

export function resolveUserAccessSyncPlan(params: {
  linkedUid: string;
  actorUid: string;
  previousRole: LegacyUserRole;
  nextRole: LegacyUserRole;
  previousIsActive: boolean;
  nextIsActive: boolean;
  previousCanScheduleOpenings?: boolean;
  nextCanScheduleOpenings?: boolean;
  previousAssignedStoreIds?: string[];
  nextAssignedStoreIds?: string[];
  previousAssignedKioskIds?: string[];
  nextAssignedKioskIds?: string[];
  previousAllowedWorkspaces?: AppModuleId[];
  nextAllowedWorkspaces?: AppModuleId[];
  previousDefaultWorkspace?: AppModuleId;
  nextDefaultWorkspace?: AppModuleId;
}): UserAccessSyncPlan {
  const uid = params.linkedUid.trim();
  if (!uid) {
    return { syncMemberDoc: false, adminGrantAction: 'none' };
  }

  const prevRole = normalizeUserRole(params.previousRole);
  const nextRole = normalizeUserRole(params.nextRole);
  const roleChanged = prevRole !== nextRole;
  const activeChanged = params.previousIsActive !== params.nextIsActive;
  const prevCanSchedule = resolveCanScheduleOpenings(
    prevRole,
    params.previousCanScheduleOpenings
  );
  const nextCanSchedule = resolveCanScheduleOpenings(
    nextRole,
    params.nextCanScheduleOpenings
  );
  const schedulePermChanged = prevCanSchedule !== nextCanSchedule;

  const prevStores = sanitizeStoreIds(params.previousAssignedStoreIds ?? []).sort().join(',');
  const nextStores = sanitizeStoreIds(params.nextAssignedStoreIds ?? []).sort().join(',');
  const storesChanged = prevStores !== nextStores;

  const prevKiosks = sanitizeKioskIds(params.previousAssignedKioskIds ?? []).sort().join(',');
  const nextKiosks = sanitizeKioskIds(params.nextAssignedKioskIds ?? []).sort().join(',');
  const kiosksChanged = prevKiosks !== nextKiosks;

  const prevWorkspaces = resolveAllowedWorkspaces(params.previousAllowedWorkspaces).join(',');
  const nextWorkspaces =
    params.nextAllowedWorkspaces !== undefined
      ? resolveAllowedWorkspaces(params.nextAllowedWorkspaces).join(',')
      : prevWorkspaces;
  const workspacesChanged = prevWorkspaces !== nextWorkspaces;

  const prevDefault = resolveDefaultWorkspace(
    params.previousDefaultWorkspace,
    resolveAllowedWorkspaces(params.previousAllowedWorkspaces)
  );
  const nextDefault =
    params.nextDefaultWorkspace !== undefined
      ? resolveDefaultWorkspace(
          params.nextDefaultWorkspace,
          params.nextAllowedWorkspaces !== undefined
            ? resolveAllowedWorkspaces(params.nextAllowedWorkspaces)
            : resolveAllowedWorkspaces(params.previousAllowedWorkspaces)
        )
      : prevDefault;
  const defaultChanged =
    (params.nextDefaultWorkspace !== undefined || workspacesChanged) && prevDefault !== nextDefault;

  const syncMemberDoc =
    roleChanged ||
    activeChanged ||
    schedulePermChanged ||
    storesChanged ||
    kiosksChanged ||
    workspacesChanged ||
    defaultChanged;

  let adminGrantAction: UserAccessSyncPlan['adminGrantAction'] = 'none';
  if (nextRole === 'admin' && prevRole !== 'admin') {
    adminGrantAction = 'create_if_missing';
  } else if (nextRole !== 'admin' && prevRole === 'admin' && uid !== params.actorUid) {
    adminGrantAction = 'delete';
  }

  return { syncMemberDoc, adminGrantAction };
}

export function resolveDayOffTeamUids(params: {
  staffProfiles: Array<{
    id: string;
    role: LegacyUserRole;
    isActive: boolean;
    canScheduleOpenings?: boolean;
    linkedUid?: string;
  }>;
  targetUserId: string;
  actorUid?: string;
}): string[] {
  const managerOrAdminUids = params.staffProfiles
    .filter(
      (p) =>
        p.isActive &&
        Boolean(p.linkedUid) &&
        (isChainOperatorRole(p.role) ||
          resolveCanScheduleOpenings(p.role, p.canScheduleOpenings))
    )
    .map((p) => String(p.linkedUid));

  const targetProfile = params.staffProfiles.find((p) => p.id === params.targetUserId);
  const uids: string[] = [...managerOrAdminUids];
  if (targetProfile?.linkedUid) {
    uids.push(String(targetProfile.linkedUid));
  }
  if (params.actorUid) {
    uids.push(params.actorUid);
  }
  return boundTeamUids(uids);
}


