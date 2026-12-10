import type {
  AdminRoleSimulationConfig,
  AppModuleId,
  AttendanceAdjustmentRequestType,
  AttendanceAdjustmentStatus,
  AttendanceAdjustmentTarget,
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
  PayrollAdjustmentEntry,
  PayrollEntryKind,
  PayrollEntryRecurrence,
  PayrollSalaryUnitType,
  PayrollShiftRateSlot,
  SalaryAdvanceStatus,
  SessionCapabilities,
  StaffCodeConfig,
  StaffCodeSeparator,
  TakeawayShiftTemplate,
  UnitType,
  UserProfile,
  UserRole,
  WorkSession,
} from '../shared/types';

export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const USERNAME_REGEX = /^[a-z0-9._-]+$/;
export const STAFF_CODE_REGEX = /^[A-Z0-9._-]+$/;
export const DATE_YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const MONTH_YM_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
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
  'attendance_adjustment_request',
  'attendance_adjustment_result',
  'salary_advance_request',
  'salary_advance_result',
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
export const VALID_ATTENDANCE_ADJUSTMENT_TYPES: AttendanceAdjustmentRequestType[] = [
  'scheduled_shift',
  'unscheduled_shift',
];
export const VALID_ATTENDANCE_ADJUSTMENT_TARGETS: AttendanceAdjustmentTarget[] = [
  'check_in',
  'check_out',
  'both',
];
export const VALID_ATTENDANCE_ADJUSTMENT_STATUSES: AttendanceAdjustmentStatus[] = [
  'pending',
  'approved',
  'rejected',
  'cancelled',
];
export const VALID_SALARY_ADVANCE_STATUSES: SalaryAdvanceStatus[] = [
  'pending',
  'manager_approved',
  'approved',
  'rejected',
  'disbursed',
  'cancelled',
];
export const MIN_SALARY_ADVANCE_VND = 10_000;
export const MAX_SALARY_ADVANCE_VND = 100_000_000;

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
    description: 'Quản lý quầy, xếp ca, chấm công GPS, ứng lương & phản hồi điểm bán',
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
  'attendance_adjustment',
  'salary_advance',
  'payroll_standard_days',
  'payroll_shift_rate',
  'payroll_entry',
  'feedback',
  'user',
  'staff_code_config',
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
  'attendance_manual_create',
  'attendance_manual_update',
  'attendance_manual_delete',
  'attendance_adjust_request',
  'attendance_adjust_review',
  'attendance_adjust_cancel',
  'salary_advance_request',
  'salary_advance_review',
  'salary_advance_disburse',
  'salary_advance_cancel',
  'payroll_standard_days_save',
  'payroll_shift_rate_save',
  'payroll_entry_save',
  'payroll_entry_delete',
  'feedback_create',
  'feedback_update',
  'user_create',
  'user_update',
  'user_lock_toggle',
  'user_delete',
  'staff_code_config',
  'staff_code_backfill',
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
    actionType.startsWith('feedback_') ||
    actionType.startsWith('attendance_manual_') ||
    actionType.startsWith('attendance_adjust_') ||
    actionType.startsWith('salary_advance_') ||
    actionType.startsWith('payroll_')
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

/** Only pure 'staff' accounts perform self Check-in / Check-out attendance. */
export function isSelfAttendanceRole(raw: unknown): boolean {
  return normalizeUserRole(raw) === 'staff';
}

/** Manager+ roles (shop_manager, store_manager, chain_manager, owner, admin) never self-clock-in. */
export function isManagerOrAboveRole(raw: unknown): boolean {
  return normalizeUserRole(raw) !== 'staff';
}

export function canManageAttendanceRecordsRole(raw: unknown): boolean {
  return isManagerOrAboveRole(raw);
}

export function canManagePayrollConfigRole(raw: unknown): boolean {
  return isManagerOrAboveRole(raw);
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

export const DEFAULT_STAFF_CODE_CONFIG: StaffCodeConfig = {
  id: 'staffCode',
  enabled: true,
  prefix: 'NV',
  separator: '-',
  padLength: 4,
  nextSequence: 1,
  updatedAt: '',
};

export function normalizeStaffCodePrefix(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
  return cleaned || 'NV';
}

export function normalizeStaffCodeSeparator(raw: unknown): StaffCodeSeparator {
  const val = String(raw ?? '-').trim();
  if (val === '_' || val === '') return val;
  return '-';
}

export function normalizeStaffCodeConfig(raw?: Partial<StaffCodeConfig> | null): StaffCodeConfig {
  const padRaw = Number(raw?.padLength);
  const seqRaw = Number(raw?.nextSequence);
  return {
    id: 'staffCode',
    enabled: raw?.enabled !== false,
    prefix: normalizeStaffCodePrefix(raw?.prefix ?? DEFAULT_STAFF_CODE_CONFIG.prefix),
    separator: normalizeStaffCodeSeparator(raw?.separator ?? DEFAULT_STAFF_CODE_CONFIG.separator),
    padLength: Number.isFinite(padRaw) ? Math.min(8, Math.max(2, Math.round(padRaw))) : 4,
    nextSequence: Number.isFinite(seqRaw) ? Math.min(999_999, Math.max(1, Math.floor(seqRaw))) : 1,
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : '',
    ...(typeof raw?.updatedByUid === 'string' && raw.updatedByUid
      ? { updatedByUid: raw.updatedByUid }
      : {}),
  };
}

export function normalizeStaffCodeInput(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .slice(0, 32);
  if (!cleaned) return '';
  if (!STAFF_CODE_REGEX.test(cleaned)) {
    throw new Error('Mã nhân viên chỉ được chứa chữ không dấu A-Z, số 0-9 và ký tự (- _ .).');
  }
  return cleaned;
}

export function formatStaffCode(
  sequence: number,
  config: Pick<StaffCodeConfig, 'prefix' | 'separator' | 'padLength'> = DEFAULT_STAFF_CODE_CONFIG
): string {
  const safeSeq = Math.max(1, Math.floor(Number.isFinite(sequence) ? sequence : 1));
  const prefix = normalizeStaffCodePrefix(config.prefix);
  const separator = normalizeStaffCodeSeparator(config.separator);
  const padLength = Math.min(8, Math.max(2, Math.round(Number(config.padLength) || 4)));
  const numPart = String(safeSeq).padStart(padLength, '0');
  return `${prefix}${separator}${numPart}`;
}

export function isDuplicateStaffCode(
  candidateCode: string,
  users: Array<{ id: string; staffCode?: string }>,
  excludeUserId?: string
): boolean {
  const target = String(candidateCode || '').trim().toUpperCase();
  if (!target) return false;
  return users.some(
    (u) => u.id !== excludeUserId && String(u.staffCode || '').trim().toUpperCase() === target
  );
}

export function computeNextAvailableStaffCode(
  config: StaffCodeConfig,
  users: Array<{ id: string; staffCode?: string }>,
  excludeUserId?: string
): { code: string; sequenceUsed: number; nextSequence: number } {
  const normalized = normalizeStaffCodeConfig(config);
  const used = new Set(
    users
      .filter((u) => u.id !== excludeUserId)
      .map((u) => String(u.staffCode || '').trim().toUpperCase())
      .filter(Boolean)
  );
  let seq = normalized.nextSequence;
  let guard = 0;
  while (guard < 10_000) {
    const candidate = formatStaffCode(seq, normalized).toUpperCase();
    if (!used.has(candidate)) {
      return {
        code: candidate,
        sequenceUsed: seq,
        nextSequence: Math.min(999_999, seq + 1),
      };
    }
    seq += 1;
    guard += 1;
  }
  throw new Error('Không thể tìm được mã nhân viên khả dụng tiếp theo.');
}

export function validateSalaryAdvanceAmount(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    throw new Error('Số tiền ứng lương phải là số nguyên (VNĐ).');
  }
  if (num < MIN_SALARY_ADVANCE_VND || num > MAX_SALARY_ADVANCE_VND) {
    throw new Error(
      `Số tiền ứng lương phải từ ${MIN_SALARY_ADVANCE_VND.toLocaleString('vi-VN')} đ đến ${MAX_SALARY_ADVANCE_VND.toLocaleString('vi-VN')} đ.`
    );
  }
  return num;
}

export function validateTargetMonthYM(raw: unknown): string {
  const val = String(raw ?? '').trim();
  if (!MONTH_YM_REGEX.test(val)) {
    throw new Error('Kỳ lương phải đúng định dạng YYYY-MM.');
  }
  return val;
}

export function canApproveSalaryAdvanceRole(role: LegacyUserRole): boolean {
  const normalized = normalizeUserRole(role);
  return (
    normalized === 'admin' ||
    normalized === 'owner' ||
    normalized === 'chain_manager' ||
    normalized === 'store_manager'
  );
}

export function canManagerReviewScopedRequest(params: {
  actorUid: string;
  actorRole: LegacyUserRole;
  actorAssignedStoreIds?: string[];
  actorAssignedKioskIds?: string[];
  requesterUid: string;
  requestStoreId?: string;
  requestKioskId?: string;
}): boolean {
  if (!params.actorUid || params.actorUid === params.requesterUid) {
    return false;
  }
  const role = normalizeUserRole(params.actorRole);
  if (role === 'admin' || role === 'owner') return true;
  if (role !== 'chain_manager' && role !== 'store_manager') return false;

  const stores = sanitizeStoreIds(params.actorAssignedStoreIds);
  const kiosks = sanitizeKioskIds(params.actorAssignedKioskIds);
  if (role === 'chain_manager' && stores.length === 0 && kiosks.length === 0) {
    return true;
  }
  if (params.requestKioskId && kiosks.includes(params.requestKioskId)) {
    return true;
  }
  if (params.requestStoreId && stores.includes(params.requestStoreId)) {
    return true;
  }
  return false;
}

export function isSalaryAdvanceStage1Role(role: LegacyUserRole): boolean {
  const normalized = normalizeUserRole(role);
  return normalized === 'store_manager' || normalized === 'chain_manager';
}

export function isSalaryAdvanceFinalApproverRole(role: LegacyUserRole): boolean {
  const normalized = normalizeUserRole(role);
  return normalized === 'owner' || normalized === 'admin';
}

export function canActorReviewSalaryAdvanceStep(params: {
  actorUid: string;
  actorUserId?: string;
  actorRole: LegacyUserRole;
  actorAssignedStoreIds?: string[];
  actorAssignedKioskIds?: string[];
  request: {
    userId: string;
    userUid: string;
    storeId: string;
    kioskId?: string;
    status: SalaryAdvanceStatus;
  };
}): 'stage1' | 'stage2' | null {
  const { request } = params;
  if (!params.actorUid) return null;
  if (params.actorUserId && request.userId === params.actorUserId) return null;
  if (request.userUid && request.userUid === params.actorUid) return null;

  const canScope = canManagerReviewScopedRequest({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    actorAssignedStoreIds: params.actorAssignedStoreIds,
    actorAssignedKioskIds: params.actorAssignedKioskIds,
    requesterUid: request.userUid || request.userId,
    requestStoreId: request.storeId,
    requestKioskId: request.kioskId,
  });
  if (!canScope) return null;

  if (isSalaryAdvanceFinalApproverRole(params.actorRole)) {
    if (request.status === 'pending' || request.status === 'manager_approved') {
      return 'stage2';
    }
    return null;
  }

  if (isSalaryAdvanceStage1Role(params.actorRole) && request.status === 'pending') {
    return 'stage1';
  }
  return null;
}

/** Check if an actor (Manager+ within assigned unit scope, or Owner/Admin globally) manages a store/kiosk. */
export function canActorManageUnitScope(params: {
  actorRole: LegacyUserRole;
  actorAssignedStoreIds?: string[];
  actorAssignedKioskIds?: string[];
  storeId?: string;
  kioskId?: string;
  kioskStoreId?: string;
}): boolean {
  const role = normalizeUserRole(params.actorRole);
  if (role === 'admin' || role === 'owner') return true;
  if (role === 'staff') return false;

  const stores = sanitizeStoreIds(params.actorAssignedStoreIds);
  const kiosks = sanitizeKioskIds(params.actorAssignedKioskIds);
  if (role === 'chain_manager' && stores.length === 0 && kiosks.length === 0) {
    return true;
  }
  if (params.kioskId && kiosks.includes(params.kioskId)) {
    return true;
  }
  const effectiveStoreId = params.storeId || params.kioskStoreId || '';
  if (effectiveStoreId && stores.includes(effectiveStoreId)) {
    return true;
  }
  return false;
}

export const VALID_PAYROLL_UNIT_TYPES: PayrollSalaryUnitType[] = ['per_shift', 'per_hour'];
export const VALID_PAYROLL_ENTRY_KINDS: PayrollEntryKind[] = ['allowance', 'bonus', 'deduction'];
export const VALID_PAYROLL_RECURRENCES: PayrollEntryRecurrence[] = [
  'monthly_fixed',
  'monthly_adhoc',
];
export const MAX_PAYROLL_AMOUNT_VND = 500_000_000;

/**
 * Counts working days in a month excluding Sundays (dayOfWeek === 0).
 * Month is 1-indexed (1..12).
 */
export function computeDefaultStandardWorkDaysForMonth(year: number, month1To12: number): number {
  const safeYear = Math.min(2099, Math.max(2000, Math.floor(year)));
  const safeMonth = Math.min(12, Math.max(1, Math.floor(month1To12)));
  const daysInMonth = new Date(Date.UTC(safeYear, safeMonth, 0)).getUTCDate();
  let workDays = 0;
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dow = new Date(Date.UTC(safeYear, safeMonth - 1, day)).getUTCDay();
    if (dow !== 0) {
      workDays += 1;
    }
  }
  return workDays;
}

export function buildDefaultStandardWorkDaysYear(year: number): Record<string, number> {
  const result: Record<string, number> = {};
  for (let m = 1; m <= 12; m += 1) {
    const key = String(m).padStart(2, '0');
    result[key] = computeDefaultStandardWorkDaysForMonth(year, m);
  }
  return result;
}

export function normalizeStandardWorkDaysMap(year: number, raw: unknown): Record<string, number> {
  const defaults = buildDefaultStandardWorkDaysYear(year);
  if (!raw || typeof raw !== 'object') return defaults;
  const record = raw as Record<string, unknown>;
  const out: Record<string, number> = {};
  for (let m = 1; m <= 12; m += 1) {
    const key = String(m).padStart(2, '0');
    const maxDays = new Date(Date.UTC(year, m, 0)).getUTCDate();
    const rawVal = Number(record[key]);
    if (Number.isFinite(rawVal) && rawVal >= 1 && rawVal <= maxDays) {
      out[key] = Math.round(rawVal);
    } else {
      out[key] = defaults[key];
    }
  }
  return out;
}

export function validatePayrollAmount(raw: unknown, label = 'Số tiền'): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0 || num > MAX_PAYROLL_AMOUNT_VND) {
    throw new Error(
      `${label} phải là số nguyên từ 0 đến ${MAX_PAYROLL_AMOUNT_VND.toLocaleString('vi-VN')} đ.`
    );
  }
  return num;
}

export function buildDefaultPayrollShiftRates(): PayrollShiftRateSlot[] {
  return [
    { slotIndex: 1, shiftName: 'Ca 1', unitType: 'per_shift', amount: 0 },
    { slotIndex: 2, shiftName: 'Ca 2', unitType: 'per_shift', amount: 0 },
    { slotIndex: 3, shiftName: 'Ca 3', unitType: 'per_shift', amount: 0 },
  ];
}

export function sanitizePayrollShiftRates(raw: unknown): PayrollShiftRateSlot[] {
  const bySlot = new Map<1 | 2 | 3, PayrollShiftRateSlot>();
  for (const def of buildDefaultPayrollShiftRates()) {
    bySlot.set(def.slotIndex, def);
  }
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const rawIdx = Number(obj.slotIndex);
      if (rawIdx !== 1 && rawIdx !== 2 && rawIdx !== 3) continue;
      const slotIndex = rawIdx as 1 | 2 | 3;
      const shiftName = clampString(obj.shiftName || `Ca ${slotIndex}`, 60) || `Ca ${slotIndex}`;
      const unitType: PayrollSalaryUnitType =
        obj.unitType === 'per_hour' ? 'per_hour' : 'per_shift';
      const rawAmount = Number(obj.amount);
      const amount =
        Number.isFinite(rawAmount) && rawAmount >= 0
          ? Math.min(MAX_PAYROLL_AMOUNT_VND, Math.round(rawAmount))
          : 0;
      bySlot.set(slotIndex, { slotIndex, shiftName, unitType, amount });
    }
  }
  return [1, 2, 3].map((idx) => bySlot.get(idx as 1 | 2 | 3)!);
}

export function doesPayrollEntryApplyToMonth(
  entry: Pick<PayrollAdjustmentEntry, 'recurrence' | 'targetMonth' | 'isActive'>,
  yearMonthYM: string
): boolean {
  if (!entry.isActive) return false;
  if (!MONTH_YM_REGEX.test(yearMonthYM) || !MONTH_YM_REGEX.test(entry.targetMonth)) {
    return false;
  }
  if (entry.recurrence === 'monthly_fixed') {
    return entry.targetMonth <= yearMonthYM;
  }
  return entry.targetMonth === yearMonthYM;
}

export const ROLE_HIERARCHY_RANK: Record<UserRole, number> = {
  admin: 5,
  owner: 4,
  chain_manager: 3,
  store_manager: 2,
  shop_manager: 1,
  staff: 0,
};

export function getRoleHierarchyRank(role: LegacyUserRole): number {
  const normalized = normalizeUserRole(role);
  return ROLE_HIERARCHY_RANK[normalized] ?? 0;
}

export interface DirectSupervisionTarget {
  id: string;
  role: LegacyUserRole;
  linkedUid?: string;
  storeId?: string;
  assignedStoreIds?: string[];
  assignedKioskIds?: string[];
  department?: string;
  createdByUid?: string;
  directManagerId?: string;
  directManagerUid?: string;
}

export interface DirectSupervisionParams {
  actorUserId?: string;
  actorUid?: string;
  actorRole: LegacyUserRole;
  actorAssignedStoreIds?: string[];
  actorAssignedKioskIds?: string[];
  actorStoreId?: string;
  actorDepartment?: string;
  kiosks?: Array<{ id: string; storeId?: string }>;
  kioskStoreId?: string;
  target: DirectSupervisionTarget | null | undefined;
}

/**
 * Determines whether an actor is a global authority (Admin/Owner) or direct supervising manager
 * for a given subordinate profile. Prevents peer managers and unrelated store/kiosk managers
 * from accessing or interfering with staff outside their direct management.
 */
export function canActorSuperviseTargetStaff(params: DirectSupervisionParams): boolean {
  const { target } = params;
  if (!target) return false;

  const actorUserId = String(params.actorUserId || '').trim();
  const actorUid = String(params.actorUid || '').trim();
  const targetLinkedUid = String(target.linkedUid || '').trim();

  if (actorUserId && target.id === actorUserId) return false;
  if (actorUid && targetLinkedUid && targetLinkedUid === actorUid) return false;

  const actorRole = normalizeUserRole(params.actorRole);
  if (actorRole === 'admin' || actorRole === 'owner') return true;
  if (actorRole === 'staff') return false;

  const targetRole = normalizeUserRole(target.role);
  if (getRoleHierarchyRank(actorRole) <= getRoleHierarchyRank(targetRole)) {
    return false;
  }

  const explicitMgrId = String(target.directManagerId || '').trim();
  const explicitMgrUid = String(target.directManagerUid || '').trim();
  const hasExplicitManager = Boolean(explicitMgrId || explicitMgrUid);
  const matchesExplicitManager = Boolean(
    (actorUserId && explicitMgrId && actorUserId === explicitMgrId) ||
      (actorUid && explicitMgrUid && actorUid === explicitMgrUid)
  );
  if (matchesExplicitManager) return true;
  if (hasExplicitManager && actorRole !== 'chain_manager') {
    return false;
  }

  const actorStores = resolveEffectiveUserStoreIds({
    assignedStoreIds: params.actorAssignedStoreIds,
    storeId: params.actorStoreId,
  });
  const actorKiosks = sanitizeKioskIds(params.actorAssignedKioskIds ?? []);

  if (actorRole === 'chain_manager' && actorStores.length === 0 && actorKiosks.length === 0) {
    return true;
  }

  const targetStores = resolveEffectiveUserStoreIds({
    assignedStoreIds: target.assignedStoreIds,
    storeId: target.storeId,
  });
  const targetKiosks = sanitizeKioskIds(target.assignedKioskIds ?? []);
  const kioskStoreIds = [
    ...(params.kioskStoreId ? [String(params.kioskStoreId)] : []),
    ...(params.kiosks || [])
      .filter((k) => Boolean(k.storeId) && targetKiosks.includes(k.id))
      .map((k) => String(k.storeId)),
  ];

  if (storesIntersect(actorStores, [...targetStores, ...kioskStoreIds])) {
    return true;
  }
  if (actorKiosks.length > 0 && targetKiosks.some((kid) => actorKiosks.includes(kid))) {
    return true;
  }
  if (actorUid && target.createdByUid && target.createdByUid === actorUid) {
    return true;
  }
  if (actorRole === 'shop_manager') {
    const actorDeptKey = normalizeStoreNameKey(params.actorDepartment);
    const targetDeptKey = normalizeStoreNameKey(target.department);
    if (actorDeptKey && targetDeptKey && actorDeptKey === targetDeptKey) {
      return true;
    }
  }
  return false;
}

export function canActorViewStaffPayroll(params: DirectSupervisionParams): boolean {
  const { target } = params;
  if (!target) return false;
  const actorUserId = String(params.actorUserId || '').trim();
  const actorUid = String(params.actorUid || '').trim();
  const targetLinkedUid = String(target.linkedUid || '').trim();
  if ((actorUserId && target.id === actorUserId) || (actorUid && targetLinkedUid === actorUid)) {
    return true;
  }
  const actorRole = normalizeUserRole(params.actorRole);
  if (actorRole === 'admin' || actorRole === 'owner') return true;
  if (actorRole === 'staff') return false;

  const targetRole = normalizeUserRole(target.role);
  if (actorRole === 'chain_manager') {
    if (
      targetRole !== 'store_manager' &&
      targetRole !== 'shop_manager' &&
      targetRole !== 'staff'
    ) {
      return false;
    }
    return canActorSuperviseTargetStaff(params);
  }
  if (actorRole === 'store_manager' || actorRole === 'shop_manager') {
    if (targetRole !== 'staff') return false;
    return canActorSuperviseTargetStaff(params);
  }
  return false;
}

export function canActorEditStaffPayroll(params: DirectSupervisionParams): boolean {
  const { target } = params;
  if (!target) return false;
  const actorRole = normalizeUserRole(params.actorRole);
  if (actorRole === 'admin' || actorRole === 'owner') return true;
  if (actorRole === 'staff') return false;

  const targetRole = normalizeUserRole(target.role);
  if (actorRole === 'chain_manager') {
    if (
      targetRole !== 'store_manager' &&
      targetRole !== 'shop_manager' &&
      targetRole !== 'staff'
    ) {
      return false;
    }
    return canActorSuperviseTargetStaff(params);
  }
  if (actorRole === 'store_manager' || actorRole === 'shop_manager') {
    if (targetRole !== 'staff') return false;
    return canActorSuperviseTargetStaff(params);
  }
  return false;
}

export function canActorInterveneAttendance(params: DirectSupervisionParams): boolean {
  const { target } = params;
  if (!target) return false;
  if (normalizeUserRole(target.role) !== 'staff') {
    return false;
  }
  return canActorSuperviseTargetStaff(params);
}

export interface ContextualHeaderTitleParams {
  hubMode:
    | 'home'
    | 'tasks'
    | 'profile'
    | 'workspace'
    | 'payroll_config'
    | 'payroll_estimate'
    | 'my_salary';
  activeWorkspace: 'opening' | 'takeaway' | 'config';
  openingTab: 'schedule' | 'map' | 'notifications';
  takeawayTab:
    | 'tk_attendance'
    | 'tk_salary'
    | 'tk_kiosks'
    | 'tk_map'
    | 'tk_feedback'
    | 'notifications';
  configTab?: 'users' | 'approvals' | 'system';
}

export function getContextualHeaderTitle(params: ContextualHeaderTitleParams): string {
  if (params.hubMode === 'home') return 'Trang chủ';
  if (params.hubMode === 'tasks') return 'Tác vụ';
  if (params.hubMode === 'profile') return 'Cá nhân';
  if (params.hubMode === 'payroll_config') return 'Cấu hình lương';
  if (params.hubMode === 'payroll_estimate') return 'Bảng tính lương dự kiến';
  if (params.hubMode === 'my_salary') return 'Lương của tôi';

  if (params.activeWorkspace === 'config') {
    if (params.configTab === 'approvals') return 'Duyệt Google';
    if (params.configTab === 'system') return 'Hệ thống';
    return 'Nhân sự & Mã NV';
  }

  if (params.activeWorkspace === 'opening') {
    if (params.openingTab === 'map') return 'Bản đồ Khai Trương';
    if (params.openingTab === 'notifications') return 'Thông báo';
    return 'Lịch Khai Trương';
  }

  if (params.takeawayTab === 'tk_attendance') return 'Chấm công';
  if (params.takeawayTab === 'tk_salary') return 'Ứng lương';
  if (params.takeawayTab === 'tk_kiosks') return 'Quầy & Phân ca';
  if (params.takeawayTab === 'tk_map') return 'Bản đồ Quầy';
  if (params.takeawayTab === 'tk_feedback') return 'Phản hồi điểm bán';
  return 'Thông báo';
}

export function buildDefaultRoleSimulationConfig(
  role: LegacyUserRole,
  stores?: Array<{ id: string; isActive?: boolean }>
): AdminRoleSimulationConfig {
  const normalizedRole = normalizeUserRole(role);
  const unitScoped =
    normalizedRole === 'chain_manager' ||
    normalizedRole === 'store_manager' ||
    normalizedRole === 'shop_manager' ||
    normalizedRole === 'staff';
  const activeStores = (stores || []).filter((s) => s.isActive !== false && Boolean(s.id));
  const fallbackStores = activeStores.length > 0 ? activeStores : (stores || []).filter((s) => Boolean(s.id));
  const assignedStoreIds = unitScoped && fallbackStores.length > 0 ? [fallbackStores[0].id] : [];
  const allowedWorkspaces: AppModuleId[] = ['opening', 'takeaway'];
  return {
    role: normalizedRole,
    assignedStoreIds,
    assignedKioskIds: [],
    allowedWorkspaces,
    defaultWorkspace: 'opening',
    canScheduleOpenings: defaultCanScheduleOpeningsForRole(normalizedRole),
  };
}

export function sanitizeAdminRoleSimulationConfig(
  raw: unknown
): AdminRoleSimulationConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!isValidRoleInput(obj.role)) return null;
  const role = normalizeUserRole(obj.role);
  const rawAllowed = sanitizeAllowedWorkspaces(obj.allowedWorkspaces);
  const allowedWorkspaces: AppModuleId[] =
    rawAllowed.length > 0 ? rawAllowed : ['opening', 'takeaway'];
  const defaultWorkspace = resolveDefaultWorkspace(obj.defaultWorkspace, allowedWorkspaces);
  const isGlobal = role === 'admin' || role === 'owner';
  const assignedStoreIds =
    !isGlobal && canSelectMultipleStoresRole(role) ? sanitizeStoreIds(obj.assignedStoreIds) : [];
  const assignedKioskIds =
    !isGlobal && (role === 'chain_manager' || role === 'store_manager')
      ? sanitizeKioskIds(obj.assignedKioskIds)
      : [];
  const canScheduleOpenings = resolveCanScheduleOpenings(role, obj.canScheduleOpenings);
  return {
    role,
    assignedStoreIds,
    assignedKioskIds,
    allowedWorkspaces,
    defaultWorkspace,
    canScheduleOpenings,
  };
}

/**
 * Pure capability projector for Admin Role Switcher test mode.
 * Strictly refuses to elevate or mutate capabilities unless realCapabilities is an active 'admin'.
 */
export function resolveSimulatedSessionCapabilities(
  realCapabilities: SessionCapabilities,
  simulation: AdminRoleSimulationConfig | null | undefined
): SessionCapabilities {
  if (!realCapabilities.isActive || realCapabilities.role !== 'admin' || !simulation) {
    return realCapabilities;
  }

  const role = normalizeUserRole(simulation.role);
  const rawAllowed = sanitizeAllowedWorkspaces(simulation.allowedWorkspaces);
  const allowedWorkspaces: AppModuleId[] =
    rawAllowed.length > 0 ? rawAllowed : ['opening', 'takeaway'];
  const defaultWorkspace = resolveDefaultWorkspace(simulation.defaultWorkspace, allowedWorkspaces);

  const isGlobalOperator = role === 'admin' || role === 'owner';
  const assignedStoreIds =
    !isGlobalOperator && canSelectMultipleStoresRole(role)
      ? sanitizeStoreIds(simulation.assignedStoreIds)
      : [];
  const assignedKioskIds =
    !isGlobalOperator && (role === 'chain_manager' || role === 'store_manager')
      ? sanitizeKioskIds(simulation.assignedKioskIds)
      : [];

  const canManageSchedule = isChainOperatorRole(role);
  const canScheduleOpenings = resolveCanScheduleOpenings(role, simulation.canScheduleOpenings);
  const canManageTakeawayChain = hasGlobalTakeawayAccessRole(role);
  const canManageAssignedKiosks =
    canManageTakeawayChain ||
    Boolean(
      (role === 'chain_manager' || role === 'store_manager') &&
        (assignedKioskIds.length > 0 || assignedStoreIds.length > 0)
    );
  const canManageUsers = role === 'admin';
  const canCreateStaff = canCreateStaffRole(role);
  const canApproveGoogleLink = canApproveGoogleLinkRole(role);
  const canEditGoOpening = canEditGoOpeningRole(role);
  const canAccessConfigTab = canAccessConfigTabRole(role);

  return {
    isActive: true,
    role,
    allowedWorkspaces,
    defaultWorkspace,
    canAccessConfigTab,
    canManageSchedule,
    canScheduleOpenings,
    canManageTakeawayChain,
    canManageAssignedKiosks,
    assignedStoreIds,
    assignedKioskIds,
    canManageUsers,
    canCreateStaff,
    canApproveGoogleLink,
    canEditGoOpening,
    isBootstrapSession: realCapabilities.isBootstrapSession && role === 'admin',
    staffId: realCapabilities.staffId,
  };
}

export function applySimulatedRoleToUserProfile(
  profile: UserProfile,
  capabilities: SessionCapabilities,
  isSimulating: boolean
): UserProfile {
  const activeAllowed = resolveAllowedWorkspaces(capabilities.allowedWorkspaces);
  const activeDefault = resolveDefaultWorkspace(capabilities.defaultWorkspace, activeAllowed);
  const assignedStoreIds = isSimulating
    ? capabilities.assignedStoreIds ?? []
    : capabilities.assignedStoreIds ?? profile.assignedStoreIds;
  const storeId = isSimulating
    ? assignedStoreIds && assignedStoreIds.length > 0
      ? assignedStoreIds[0]
      : ''
    : profile.storeId || '';
  return {
    ...profile,
    role: capabilities.role,
    canScheduleOpenings: capabilities.canScheduleOpenings,
    allowedWorkspaces: activeAllowed,
    defaultWorkspace: activeDefault,
    assignedStoreIds,
    assignedKioskIds: capabilities.assignedKioskIds,
    storeId,
  };
}
