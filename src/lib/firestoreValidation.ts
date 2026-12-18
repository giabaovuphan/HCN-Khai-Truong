import type {
  AdminRoleSimulationConfig,
  AppModuleId,
  AttendanceAdjustmentRequestType,
  AttendanceAdjustmentStatus,
  AttendanceAdjustmentTarget,
  AttendanceVerificationMethod,
  AuditLogActionType,
  AuditLogModule,
  AuditLogTargetType,
  ChatChannelMode,
  ConfirmationStatus,
  KioskChecklistItemDefinition,
  KioskChecklistItemOutcomeStatus,
  KioskChecklistPhase,
  KioskChecklistSubmitInputEntry,
  KioskChecklistTemplate,
  KioskFeedbackCategory,
  KioskFeedbackPriority,
  KioskFeedbackStatus,
  KioskShiftStatus,
  KioskShiftSwapMode,
  KioskShiftSwapStatus,
  LegacyUserRole,
  NotificationType,
  OfficialPayslipLineKind,
  OpeningStatus,
  OvertimeMultiplier,
  OvertimeRequestStatus,
  OvertimeScopeKind,
  PayrollAdjustmentEntry,
  PayrollEntryKind,
  PayrollEntryRecurrence,
  PayrollPeriod,
  PayrollPeriodStatus,
  PayrollSalaryUnitType,
  PayrollShiftRateSlot,
  PayslipStaffAckStatus,
  SalaryAdvanceStatus,
  SessionCapabilities,
  ShiftAvailabilitySlot,
  ShiftAvailabilityStatus,
  StaffCodeConfig,
  StaffCodeSeparator,
  TakeawayKiosk,
  TakeawayShiftTemplate,
  TakeawayStore,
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
  'kiosk_shift_swap_request',
  'kiosk_shift_swap_response',
  'kiosk_shift_swap_result',
  'kiosk_feedback',
  'attendance_adjustment_request',
  'attendance_adjustment_result',
  'overtime_request',
  'overtime_result',
  'salary_advance_request',
  'salary_advance_result',
  'payroll_period_closed',
  'official_payslip_disputed',
  'official_payslip_resolved',
];
export const VALID_SHIFT_SWAP_MODES: KioskShiftSwapMode[] = ['give_away', 'two_way_swap'];
export const VALID_SHIFT_SWAP_STATUSES: KioskShiftSwapStatus[] = [
  'pending_peer',
  'pending_manager',
  'approved',
  'rejected',
  'cancelled',
];
export const VALID_CHECKLIST_PHASES: KioskChecklistPhase[] = ['opening', 'closing'];
export const VALID_CHECKLIST_OUTCOME_STATUSES: KioskChecklistItemOutcomeStatus[] = [
  'completed',
  'issue_reported',
  'skipped',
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
  'opening_assignment',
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

export const VALID_OVERTIME_MULTIPLIERS: OvertimeMultiplier[] = [1.5, 2, 3];
export const VALID_OVERTIME_STATUSES: OvertimeRequestStatus[] = [
  'pending',
  'approved',
  'rejected',
  'cancelled',
];
export const VALID_OVERTIME_SCOPES: OvertimeScopeKind[] = ['early', 'late', 'both'];
export const MAX_PAYROLL_SHIFT_RATE_SLOTS = 20;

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
    label: 'HRM',
    shortLabel: 'HRM',
    description: 'Quản lý nhân sự, phân ca, chấm công GPS, tăng ca, đổi/thay ca, bản đồ & lương',
  },
];

export const VALID_APP_MODULES: AppModuleId[] = ['opening', 'takeaway'];
export const VALID_UNIT_TYPES: UnitType[] = ['store', 'shop', 'department'];
export const VALID_AUDIT_MODULES: AuditLogModule[] = ['opening', 'takeaway', 'catalog', 'config'];

export const VALID_AUDIT_TARGET_TYPES: AuditLogTargetType[] = [
  'opening',
  'assignment',
  'dayoff',
  'kiosk',
  'kiosk_shift',
  'kiosk_shift_swap',
  'kiosk_checklist_template',
  'kiosk_checklist_submission',
  'attendance',
  'opening_attendance',
  'attendance_adjustment',
  'overtime_request',
  'salary_advance',
  'payroll_standard_days',
  'payroll_shift_rate',
  'payroll_entry',
  'payroll_period',
  'official_payslip',
  'feedback',
  'user',
  'staff_code_config',
  'unit',
  'shift_catalog',
  'job_title',
  'leave_type',
  'google_request',
  'chat_conversation',
  'chat_broadcast',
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
  'kiosk_shift_swap_request',
  'kiosk_shift_swap_respond',
  'kiosk_shift_swap_review',
  'kiosk_shift_swap_cancel',
  'kiosk_checklist_template_save',
  'kiosk_checklist_submit',
  'kiosk_checkin',
  'kiosk_checkout',
  'opening_checkin',
  'opening_checkout',
  'attendance_manual_create',
  'attendance_manual_update',
  'attendance_manual_delete',
  'attendance_adjust_request',
  'attendance_adjust_review',
  'attendance_adjust_cancel',
  'overtime_request',
  'overtime_review',
  'overtime_cancel',
  'salary_advance_request',
  'salary_advance_review',
  'salary_advance_disburse',
  'salary_advance_cancel',
  'payroll_standard_days_save',
  'payroll_shift_rate_save',
  'payroll_entry_save',
  'payroll_entry_delete',
  'payroll_period_close',
  'payroll_period_reopen',
  'official_payslip_ack',
  'official_payslip_resolve',
  'feedback_create',
  'feedback_update',
  'user_create',
  'user_update',
  'user_lock_toggle',
  'user_delete',
  'profile_self_update',
  'staff_code_config',
  'staff_code_backfill',
  'google_approve',
  'google_dismiss',
  'unit_create',
  'unit_update',
  'unit_toggle',
  'unit_delete',
  'shift_catalog_create',
  'shift_catalog_update',
  'shift_catalog_toggle',
  'shift_catalog_delete',
  'job_title_create',
  'job_title_update',
  'job_title_toggle',
  'job_title_delete',
  'leave_type_create',
  'leave_type_update',
  'leave_type_toggle',
  'leave_type_delete',
  'chat_group_create',
  'chat_group_update',
  'chat_broadcast_create',
  'chat_message_pin',
  'chat_message_delete',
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
    actionType.startsWith('overtime_') ||
    actionType.startsWith('salary_advance_') ||
    actionType.startsWith('payroll_') ||
    actionType.startsWith('official_payslip_')
  ) {
    return 'takeaway';
  }
  if (
    actionType.startsWith('unit_') ||
    actionType.startsWith('shift_catalog_') ||
    actionType.startsWith('job_title_') ||
    actionType.startsWith('leave_type_')
  ) {
    return 'catalog';
  }
  return 'config';
}

export const DEFAULT_KIOSK_RADIUS_METERS = 150;
export const DEFAULT_OPENING_RADIUS_METERS = 200;
export const MIN_KIOSK_RADIUS_METERS = 10;
export const MAX_KIOSK_RADIUS_METERS = 5000;

export function getOpeningSessionTimes(session: WorkSession): { startTime: string; endTime: string } {
  switch (session) {
    case 'morning':
      return { startTime: '08:00', endTime: '12:00' };
    case 'afternoon':
      return { startTime: '13:30', endTime: '17:30' };
    case 'evening':
      return { startTime: '18:00', endTime: '22:00' };
    default:
      return { startTime: '08:00', endTime: '22:00' };
  }
}

export function sanitizeStaffCodeForDoc(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9._-]+/g, '')
    .slice(0, 32);
  return STAFF_CODE_REGEX.test(cleaned) ? cleaned : '';
}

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

export function isFullAdminRole(raw: unknown): boolean {
  return normalizeUserRole(raw) === 'admin';
}

export function canCreateStaffRole(raw: unknown): boolean {
  const role = normalizeUserRole(raw);
  return (
    role === 'admin' ||
    role === 'owner' ||
    role === 'chain_manager' ||
    role === 'store_manager' ||
    role === 'shop_manager'
  );
}

export function canApproveGoogleLinkRole(raw: unknown): boolean {
  const role = normalizeUserRole(raw);
  return role === 'admin' || role === 'owner' || role === 'chain_manager';
}

export function getCreatableRolesForActor(actorRole: LegacyUserRole): UserRole[] {
  const role = normalizeUserRole(actorRole);
  if (role === 'admin') {
    return ['staff', 'shop_manager', 'store_manager', 'chain_manager', 'owner', 'admin'];
  }
  if (role === 'owner') {
    return ['staff', 'shop_manager', 'store_manager', 'chain_manager'];
  }
  if (role === 'chain_manager') {
    return ['staff', 'shop_manager', 'store_manager'];
  }
  if (role === 'store_manager') {
    return ['staff', 'shop_manager'];
  }
  if (role === 'shop_manager') {
    return ['staff'];
  }
  return [];
}

export function canActorManageRoleRank(
  actorRole: LegacyUserRole,
  targetRole: LegacyUserRole
): boolean {
  const actor = normalizeUserRole(actorRole);
  if (actor === 'admin') return true;
  const target = normalizeUserRole(targetRole);
  return getRoleHierarchyRank(actor) > getRoleHierarchyRank(target);
}

export function canActorEditWorkspacesForRole(
  actorRole: LegacyUserRole,
  targetRole: LegacyUserRole
): boolean {
  const actor = normalizeUserRole(actorRole);
  const target = normalizeUserRole(targetRole);
  if (actor === 'admin') return true;
  if (actor === 'owner') {
    return getRoleHierarchyRank(target) < ROLE_HIERARCHY_RANK.owner;
  }
  if (actor === 'chain_manager') {
    return getRoleHierarchyRank(target) <= ROLE_HIERARCHY_RANK.store_manager;
  }
  return false;
}

export function canAccessUsersTabRole(raw: unknown): boolean {
  return canCreateStaffRole(raw);
}

export function canAccessConfigTabRole(raw: unknown): boolean {
  return canCreateStaffRole(raw);
}

/** Only Admin and Quản lý chuỗi (chain_manager) can manage Danh mục by default. */
export function canManageCatalogRole(raw: unknown): boolean {
  const role = normalizeUserRole(raw);
  return role === 'admin' || role === 'chain_manager';
}

export function canEditCatalogViewPermissionRole(raw: unknown): boolean {
  const role = normalizeUserRole(raw);
  return role === 'admin' || role === 'owner' || role === 'chain_manager';
}

export function resolveCanViewCatalogs(role: LegacyUserRole, rawValue?: unknown): boolean {
  if (canManageCatalogRole(role)) return true;
  return rawValue === true;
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
  if (actorRole === 'owner') {
    return getRoleHierarchyRank(targetRole) < ROLE_HIERARCHY_RANK.owner;
  }
  if (actorRole === 'staff') return false;
  if (getRoleHierarchyRank(actorRole) <= getRoleHierarchyRank(targetRole)) {
    return false;
  }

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
    if (actorEffectiveStores.length === 0) return true;
    if (actorUid && params.target.createdByUid && params.target.createdByUid === actorUid) {
      if (
        targetRole === 'staff' ||
        targetRole === 'shop_manager' ||
        targetEffectiveStores.length === 0
      ) {
        return true;
      }
    }
    return storesIntersect(actorEffectiveStores, targetEffectiveStores);
  }

  if (actorUid && params.target.createdByUid && params.target.createdByUid === actorUid) {
    return true;
  }
  if (actorRole === 'store_manager') {
    return storesIntersect(actorEffectiveStores, targetEffectiveStores);
  }
  if (actorRole === 'shop_manager') {
    if (targetRole !== 'staff') return false;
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
    const minStaffRaw = Number(obj.minStaff);
    const minStaff = Number.isFinite(minStaffRaw)
      ? Math.max(1, Math.min(50, Math.round(minStaffRaw)))
      : 1;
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
      minStaff,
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
  const normalized = normalizeUserRole(role);
  return normalized === 'admin' || normalized === 'owner';
}

export function canEditGoOpeningRole(role: LegacyUserRole): boolean {
  const normalized = normalizeUserRole(role);
  return normalized === 'admin' || normalized === 'owner' || normalized === 'chain_manager';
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
  previousCanViewCatalogs?: boolean;
  nextCanViewCatalogs?: boolean;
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

  const prevCatalogView = resolveCanViewCatalogs(prevRole, params.previousCanViewCatalogs);
  const nextCatalogView =
    params.nextCanViewCatalogs !== undefined
      ? resolveCanViewCatalogs(nextRole, params.nextCanViewCatalogs)
      : prevCatalogView;
  const catalogViewChanged = prevCatalogView !== nextCatalogView;

  const syncMemberDoc =
    roleChanged ||
    activeChanged ||
    schedulePermChanged ||
    storesChanged ||
    kiosksChanged ||
    workspacesChanged ||
    defaultChanged ||
    catalogViewChanged;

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

export const UNIT_LOCATION_PREFIX = 'unit_';

export function buildUnitLocationId(storeId: string): string {
  const clean = String(storeId || '').trim();
  return clean ? `${UNIT_LOCATION_PREFIX}${clean}` : '';
}

export function isUnitLocationId(locationId: string | null | undefined): boolean {
  const clean = String(locationId || '').trim();
  return clean.startsWith(UNIT_LOCATION_PREFIX) && clean.length > UNIT_LOCATION_PREFIX.length;
}

export function extractStoreIdFromUnitLocationId(locationId: string | null | undefined): string {
  const clean = String(locationId || '').trim();
  return isUnitLocationId(clean) ? clean.slice(UNIT_LOCATION_PREFIX.length) : '';
}

export function resolveStoreIdForLocation(
  paramsOrKioskId:
    | {
        kioskId?: string | null;
        storeId?: string | null;
        kiosks?: Array<{ id: string; storeId?: string }>;
      }
    | string
    | null
    | undefined,
  storeIdOrKiosks?: string | Array<{ id: string; storeId?: string }> | null
): string {
  const params =
    paramsOrKioskId && typeof paramsOrKioskId === 'object'
      ? paramsOrKioskId
      : {
          kioskId: paramsOrKioskId,
          storeId: typeof storeIdOrKiosks === 'string' ? storeIdOrKiosks : undefined,
          kiosks: Array.isArray(storeIdOrKiosks) ? storeIdOrKiosks : undefined,
        };
  const explicit = String(params.storeId || '').trim();
  if (explicit) return explicit;
  const fromUnit = extractStoreIdFromUnitLocationId(params.kioskId);
  if (fromUnit) return fromUnit;
  if (params.kioskId && params.kiosks) {
    return String(params.kiosks.find((k) => k.id === params.kioskId)?.storeId || '').trim();
  }
  return '';
}

export function buildUnifiedWorkLocations(
  stores: TakeawayStore[],
  kiosks: TakeawayKiosk[]
): TakeawayKiosk[] {
  const unitLocations: TakeawayKiosk[] = [];
  for (const st of stores) {
    const uType = normalizeUnitType(st.unitType);
    if (uType === 'department') continue;
    unitLocations.push({
      id: buildUnitLocationId(st.id),
      storeId: st.id,
      locationKind: uType === 'shop' ? 'shop' : 'store',
      code: st.code || (uType === 'shop' ? 'QUAN' : 'CH'),
      name: uType === 'shop' ? `Tại Quán · ${st.name}` : `Tại Cửa hàng · ${st.name}`,
      address: st.address || '',
      lat: typeof st.lat === 'number' ? st.lat : null,
      lng: typeof st.lng === 'number' ? st.lng : null,
      mapsUrl: st.mapsUrl || '',
      radiusMeters: clampRadiusMeters(st.radiusMeters),
      checkInNotice: st.checkInNotice || '',
      shiftTemplates: Array.isArray(st.shiftTemplates) ? st.shiftTemplates : [],
      ...(st.qrToken ? { qrToken: st.qrToken } : {}),
      ...(st.qrRotatedAt ? { qrRotatedAt: st.qrRotatedAt } : {}),
      ...(typeof st.requireQrCheckIn === 'boolean' ? { requireQrCheckIn: st.requireQrCheckIn } : {}),
      isActive: st.isActive,
      createdBy: st.createdBy,
      createdAt: st.createdAt,
      updatedAt: st.updatedAt,
    });
  }
  const kioskLocations: TakeawayKiosk[] = kiosks.map((k) => ({
    ...k,
    locationKind: 'kiosk' as const,
  }));
  return [...unitLocations, ...kioskLocations];
}

export function sanitizeOvertimeMultiplier(raw: unknown): OvertimeMultiplier {
  const num = Number(raw);
  if (num === 2) return 2;
  if (num === 3) return 3;
  return 1.5;
}

export function sanitizeHourlyRateVnd(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(MAX_PAYROLL_AMOUNT_VND, Math.round(num));
}

export function overtimeStatusLabel(status: OvertimeRequestStatus): string {
  switch (status) {
    case 'approved':
      return 'Đã duyệt';
    case 'rejected':
      return 'Từ chối';
    case 'cancelled':
      return 'Đã hủy';
    default:
      return 'Chờ duyệt';
  }
}

export function overtimeScopeLabel(scope: OvertimeScopeKind): string {
  switch (scope) {
    case 'early':
      return 'Vào sớm';
    case 'late':
      return 'Ra trễ';
    default:
      return 'Vào sớm & Ra trễ';
  }
}

export function buildDefaultPayrollShiftRates(): PayrollShiftRateSlot[] {
  return [
    { slotIndex: 1, shiftName: 'Ca 1', unitType: 'per_shift', amount: 0 },
    { slotIndex: 2, shiftName: 'Ca 2', unitType: 'per_shift', amount: 0 },
    { slotIndex: 3, shiftName: 'Ca 3', unitType: 'per_shift', amount: 0 },
  ];
}

export function sanitizePayrollShiftRates(raw: unknown): PayrollShiftRateSlot[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return buildDefaultPayrollShiftRates();
  }
  const normalized: PayrollShiftRateSlot[] = [];
  const seenKeys = new Set<string>();
  for (let i = 0; i < raw.length && normalized.length < MAX_PAYROLL_SHIFT_RATE_SLOTS; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawIdx = Number(obj.slotIndex);
    const slotIndex =
      Number.isFinite(rawIdx) && rawIdx >= 1 && rawIdx <= MAX_PAYROLL_SHIFT_RATE_SLOTS
        ? Math.round(rawIdx)
        : normalized.length + 1;
    const shiftCatalogId =
      typeof obj.shiftCatalogId === 'string' && ID_REGEX.test(obj.shiftCatalogId.trim())
        ? obj.shiftCatalogId.trim().slice(0, 128)
        : '';
    const shiftName = clampString(obj.shiftName || `Ca ${slotIndex}`, 80) || `Ca ${slotIndex}`;
    const unitType: PayrollSalaryUnitType =
      obj.unitType === 'per_hour' ? 'per_hour' : 'per_shift';
    const rawAmount = Number(obj.amount);
    const amount =
      Number.isFinite(rawAmount) && rawAmount >= 0
        ? Math.min(MAX_PAYROLL_AMOUNT_VND, Math.round(rawAmount))
        : 0;
    const dedupeKey = shiftCatalogId ? `cat:${shiftCatalogId}` : `idx:${slotIndex}:${shiftName.toLowerCase()}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    normalized.push({
      slotIndex: normalized.length + 1,
      ...(shiftCatalogId ? { shiftCatalogId } : {}),
      shiftName,
      unitType,
      amount,
    });
  }
  if (normalized.length === 0) {
    return buildDefaultPayrollShiftRates();
  }
  return normalized;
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

function canPayrollUnitSuperviseStaff(params: DirectSupervisionParams): boolean {
  const { target } = params;
  if (!target) return false;
  const actorUserId = String(params.actorUserId || '').trim();
  const actorUid = String(params.actorUid || '').trim();
  const targetLinkedUid = String(target.linkedUid || '').trim();

  if (actorUserId && target.id === actorUserId) return false;
  if (actorUid && targetLinkedUid && targetLinkedUid === actorUid) return false;

  const actorRole = normalizeUserRole(params.actorRole);
  const targetRole = normalizeUserRole(target.role);
  if (getRoleHierarchyRank(actorRole) <= getRoleHierarchyRank(targetRole)) {
    return false;
  }

  const explicitMgrId = String(target.directManagerId || '').trim();
  const explicitMgrUid = String(target.directManagerUid || '').trim();
  const matchesExplicitManager = Boolean(
    (actorUserId && explicitMgrId && actorUserId === explicitMgrId) ||
      (actorUid && explicitMgrUid && actorUid === explicitMgrUid)
  );
  if (matchesExplicitManager) return true;

  const actorStores = resolveEffectiveUserStoreIds({
    assignedStoreIds: params.actorAssignedStoreIds,
    storeId: params.actorStoreId,
  });
  const actorKiosks = sanitizeKioskIds(params.actorAssignedKioskIds ?? []);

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
    return canPayrollUnitSuperviseStaff(params);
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
    return canPayrollUnitSuperviseStaff(params);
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
    | 'catalog'
    | 'workspace'
    | 'payroll_config'
    | 'payroll_estimate'
    | 'my_salary'
    | 'unified_schedule'
    | 'checklist_audit';
  activeWorkspace: 'opening' | 'takeaway' | 'catalog' | 'config';
  openingTab: 'schedule' | 'map' | 'notifications';
  takeawayTab:
    | 'tk_attendance'
    | 'tk_salary'
    | 'tk_kiosks'
    | 'tk_availability'
    | 'tk_map'
    | 'tk_feedback'
    | 'notifications';
  catalogTab?: 'units' | 'shifts' | 'job_titles' | 'leave_types';
  configTab?: 'users' | 'approvals' | 'system';
}

export function getContextualHeaderTitle(params: ContextualHeaderTitleParams): string {
  if (params.hubMode === 'home') return 'Trang chủ';
  if (params.hubMode === 'tasks') return 'Tác vụ';
  if (params.hubMode === 'profile') return 'Cá nhân';
  if (params.hubMode === 'catalog' || params.activeWorkspace === 'catalog') {
    if (params.catalogTab === 'shifts') return 'Ca làm việc';
    if (params.catalogTab === 'job_titles') return 'Chức danh';
    if (params.catalogTab === 'leave_types') return 'Loại ngày nghỉ';
    return 'Đơn vị';
  }
  if (params.hubMode === 'payroll_config') return 'Cấu hình lương';
  if (params.hubMode === 'payroll_estimate') return 'Bảng tính lương dự kiến';
  if (params.hubMode === 'my_salary') return 'Lương của tôi';
  if (params.hubMode === 'unified_schedule') return 'Lịch tổng hợp';
  if (params.hubMode === 'checklist_audit') return 'Giám sát Checklist';

  if (params.activeWorkspace === 'config') {
    if (params.configTab === 'approvals') return 'Duyệt Google';
    if (params.configTab === 'system') return 'Hệ thống';
    return 'Nhân sự & Mã NV';
  }

  if (params.activeWorkspace === 'opening') {
    if (params.openingTab === 'map') return 'Bản đồ Khai Trương';
    if (params.openingTab === 'notifications') return 'Tin nhắn';
    return 'Lịch Khai Trương';
  }

  if (params.takeawayTab === 'tk_attendance') return 'Chấm công';
  if (params.takeawayTab === 'tk_salary') return 'Ứng lương';
  if (params.takeawayTab === 'tk_kiosks') return 'Phân ca';
  if (params.takeawayTab === 'tk_availability') return 'Lịch rảnh theo ca';
  if (params.takeawayTab === 'tk_map') return 'Bản đồ';
  if (params.takeawayTab === 'tk_feedback') return 'Phản hồi điểm bán';
  return 'Tin nhắn';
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
    canViewCatalogs: canManageCatalogRole(normalizedRole),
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
  const canViewCatalogs = resolveCanViewCatalogs(role, obj.canViewCatalogs);
  return {
    role,
    assignedStoreIds,
    assignedKioskIds,
    allowedWorkspaces,
    defaultWorkspace,
    canScheduleOpenings,
    canViewCatalogs,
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
      (role === 'chain_manager' || role === 'store_manager' || role === 'shop_manager') &&
        (assignedKioskIds.length > 0 || assignedStoreIds.length > 0)
    );
  const canManageUsers = role === 'admin';
  const canCreateStaff = canCreateStaffRole(role);
  const canApproveGoogleLink = canApproveGoogleLinkRole(role);
  const canEditGoOpening = canEditGoOpeningRole(role);
  const canAccessConfigTab = canAccessConfigTabRole(role);
  const canManageCatalogs = canManageCatalogRole(role);
  const canViewCatalogs = canManageCatalogs || Boolean(simulation.canViewCatalogs);

  return {
    isActive: true,
    role,
    allowedWorkspaces,
    defaultWorkspace,
    canAccessConfigTab,
    canViewCatalogs,
    canManageCatalogs,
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
    canViewCatalogs: capabilities.canViewCatalogs,
    allowedWorkspaces: activeAllowed,
    defaultWorkspace: activeDefault,
    assignedStoreIds,
    assignedKioskIds: capabilities.assignedKioskIds,
    storeId,
  };
}

export const DEFAULT_GLOBAL_CHECKLIST_OPENING_ITEMS: KioskChecklistItemDefinition[] = [
  {
    id: 'open_cash_drawer',
    title: 'Kiểm quỹ tiền lẻ đầu ca & đối chiếu bàn giao',
    required: true,
    issueCategory: 'customer_sales',
  },
  {
    id: 'open_machine_check',
    title: 'Khởi động & vệ sinh máy pha cà phê, máy xay, máy ép',
    required: true,
    issueCategory: 'equipment',
  },
  {
    id: 'open_ingredients',
    title: 'Kiểm tra nguyên liệu (cà phê, sữa, đá, ly, nắp, ống hút)',
    required: true,
    issueCategory: 'other',
  },
  {
    id: 'open_counter_clean',
    title: 'Lau dọn mặt quầy, bảng giá & khu vực đứng khách',
    required: true,
    issueCategory: 'location',
  },
];

export const DEFAULT_GLOBAL_CHECKLIST_CLOSING_ITEMS: KioskChecklistItemDefinition[] = [
  {
    id: 'close_machine_clean',
    title: 'Vệ sinh họng pha, vòi đánh sữa & dụng cụ pha chế',
    required: true,
    issueCategory: 'equipment',
  },
  {
    id: 'close_cash_reconcile',
    title: 'Chốt doanh thu, kiểm tiền mặt & niêm phong quỹ ca',
    required: true,
    issueCategory: 'customer_sales',
  },
  {
    id: 'close_power_lock',
    title: 'Ngắt nguồn thiết bị điện không dùng & khóa tủ, bạt quầy',
    required: true,
    issueCategory: 'security_parking',
  },
  {
    id: 'close_trash_clean',
    title: 'Thu gom rác & lau sạch sàn xung quanh quầy',
    required: false,
    issueCategory: 'location',
  },
];

export function sanitizeChecklistItems(
  rawList: unknown,
  prefix = 'chk'
): KioskChecklistItemDefinition[] {
  if (!Array.isArray(rawList)) return [];
  const out: KioskChecklistItemDefinition[] = [];
  const seenIds = new Set<string>();
  for (const item of rawList.slice(0, 30)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<KioskChecklistItemDefinition>;
    const title = clampString(obj.title || '', 160);
    if (!title) continue;
    let id = sanitizeId(obj.id || `${prefix}_${out.length + 1}`, prefix);
    while (seenIds.has(id)) {
      id = sanitizeId(`${id}_${out.length + 1}`, prefix);
    }
    seenIds.add(id);
    const rawCat = String(obj.issueCategory || 'other') as KioskFeedbackCategory;
    const issueCategory: KioskFeedbackCategory = VALID_FEEDBACK_CATEGORIES.includes(rawCat)
      ? rawCat
      : 'other';
    out.push({
      id,
      title,
      required: obj.required !== false,
      issueCategory,
    });
  }
  return out;
}

export function resolveEffectiveChecklistItems(params: {
  kioskId: string;
  phase: KioskChecklistPhase;
  templates: KioskChecklistTemplate[];
}): {
  items: KioskChecklistItemDefinition[];
  source: 'kiosk_custom' | 'global_configured' | 'built_in_default';
} {
  const kioskTpl = params.templates.find(
    (t) => t.id === params.kioskId || (t.scopeType === 'kiosk' && t.kioskId === params.kioskId)
  );
  const globalTpl = params.templates.find((t) => t.id === 'global' || t.scopeType === 'global');

  if (kioskTpl && !kioskTpl.useGlobalDefault) {
    const customItems =
      params.phase === 'opening' ? kioskTpl.openingItems : kioskTpl.closingItems;
    return {
      items: customItems,
      source: 'kiosk_custom',
    };
  }

  if (globalTpl) {
    const globalItems =
      params.phase === 'opening' ? globalTpl.openingItems : globalTpl.closingItems;
    return {
      items: globalItems,
      source: 'global_configured',
    };
  }

  return {
    items:
      params.phase === 'opening'
        ? DEFAULT_GLOBAL_CHECKLIST_OPENING_ITEMS
        : DEFAULT_GLOBAL_CHECKLIST_CLOSING_ITEMS,
    source: 'built_in_default',
  };
}

export interface ChecklistCompletionEvaluation {
  valid: boolean;
  totalItems: number;
  totalRequired: number;
  completedRequiredCount: number;
  completedCount: number;
  issueCount: number;
  missingRequiredTitles: string[];
  missingIssueNoteTitles: string[];
  errorMessage: string | null;
}

export function evaluateChecklistCompletion(
  definitions: KioskChecklistItemDefinition[],
  entries: KioskChecklistSubmitInputEntry[]
): ChecklistCompletionEvaluation {
  const entryMap = new Map(entries.map((e) => [e.itemId, e]));
  const missingRequiredTitles: string[] = [];
  const missingIssueNoteTitles: string[] = [];
  let completedCount = 0;
  let completedRequiredCount = 0;
  let totalRequired = 0;
  let issueCount = 0;

  for (const def of definitions) {
    if (def.required) totalRequired += 1;
    const entry = entryMap.get(def.id);
    const status = entry?.status || 'skipped';
    if (status === 'completed') {
      completedCount += 1;
      if (def.required) completedRequiredCount += 1;
    } else if (status === 'issue_reported') {
      issueCount += 1;
      completedCount += 1;
      if (def.required) completedRequiredCount += 1;
      if (!clampString(entry?.issueNote || '', 300)) {
        missingIssueNoteTitles.push(def.title);
      }
    } else if (def.required) {
      missingRequiredTitles.push(def.title);
    }
  }

  let errorMessage: string | null = null;
  if (missingRequiredTitles.length > 0) {
    errorMessage = `Vui lòng hoàn tất hoặc báo sự cố ${missingRequiredTitles.length} mục bắt buộc còn lại.`;
  } else if (missingIssueNoteTitles.length > 0) {
    errorMessage = `Vui lòng nhập mô tả ngắn cho mục đang báo sự cố ("${missingIssueNoteTitles[0]}").`;
  }

  return {
    valid: missingRequiredTitles.length === 0 && missingIssueNoteTitles.length === 0,
    totalItems: definitions.length,
    totalRequired,
    completedRequiredCount,
    completedCount,
    issueCount,
    missingRequiredTitles,
    missingIssueNoteTitles,
    errorMessage,
  };
}

export function canUsersSwapInSameScope(params: {
  sourceKioskId: string;
  sourceStoreId?: string;
  requester: Pick<UserProfile, 'id' | 'role' | 'isActive' | 'storeId' | 'assignedStoreIds' | 'assignedKioskIds'>;
  peer: Pick<UserProfile, 'id' | 'role' | 'isActive' | 'storeId' | 'assignedStoreIds' | 'assignedKioskIds' | 'allowedWorkspaces'>;
  kiosks: Array<{ id: string; storeId?: string }>;
}): boolean {
  if (!params.peer.isActive) return false;
  if (params.peer.id === params.requester.id) return false;
  if (normalizeUserRole(params.peer.role) !== 'staff') return false;
  if (params.peer.allowedWorkspaces && !params.peer.allowedWorkspaces.includes('takeaway')) {
    return false;
  }

  const peerStores = resolveEffectiveUserStoreIds({
    assignedStoreIds: params.peer.assignedStoreIds,
    storeId: params.peer.storeId,
  });
  const peerKiosks = resolveEffectiveAssignedKioskIds({
    assignedStoreIds: peerStores,
    assignedKioskIds: params.peer.assignedKioskIds,
    kiosks: params.kiosks,
  });

  if (params.sourceKioskId && peerKiosks.includes(params.sourceKioskId)) {
    return true;
  }
  if (params.sourceStoreId && peerStores.includes(params.sourceStoreId)) {
    return true;
  }

  const reqStores = resolveEffectiveUserStoreIds({
    assignedStoreIds: params.requester.assignedStoreIds,
    storeId: params.requester.storeId,
  });
  if (storesIntersect(reqStores, peerStores)) {
    return true;
  }

  const reqKiosks = resolveEffectiveAssignedKioskIds({
    assignedStoreIds: reqStores,
    assignedKioskIds: params.requester.assignedKioskIds,
    kiosks: params.kiosks,
  });
  return reqKiosks.some((kid) => peerKiosks.includes(kid));
}

export function canManagerReviewShiftSwap(params: {
  actorUserId: string;
  actorUid: string;
  actorRole: LegacyUserRole;
  actorStoreId?: string;
  actorDepartment?: string;
  actorAssignedStoreIds?: string[];
  actorAssignedKioskIds?: string[];
  requester?: DirectSupervisionTarget | null;
  targetPeer?: DirectSupervisionTarget | null;
  kioskStoreId?: string;
  kiosks?: Array<{ id: string; storeId?: string }>;
}): boolean {
  const actorRole = normalizeUserRole(params.actorRole);
  if (actorRole === 'staff') return false;
  if (actorRole === 'admin' || actorRole === 'owner') return true;
  if (!canManageAttendanceRecordsRole(actorRole)) return false;

  const canSuperviseRequester = params.requester
    ? canActorInterveneAttendance({
        actorUserId: params.actorUserId,
        actorUid: params.actorUid,
        actorRole,
        actorStoreId: params.actorStoreId,
        actorDepartment: params.actorDepartment,
        actorAssignedStoreIds: params.actorAssignedStoreIds,
        actorAssignedKioskIds: params.actorAssignedKioskIds,
        kioskStoreId: params.kioskStoreId,
        kiosks: params.kiosks,
        target: params.requester,
      })
    : false;
  const canSupervisePeer = params.targetPeer
    ? canActorInterveneAttendance({
        actorUserId: params.actorUserId,
        actorUid: params.actorUid,
        actorRole,
        actorStoreId: params.actorStoreId,
        actorDepartment: params.actorDepartment,
        actorAssignedStoreIds: params.actorAssignedStoreIds,
        actorAssignedKioskIds: params.actorAssignedKioskIds,
        kioskStoreId: params.kioskStoreId,
        kiosks: params.kiosks,
        target: params.targetPeer,
      })
    : false;
  return canSuperviseRequester || canSupervisePeer;
}

export function shiftSwapStatusLabel(status: KioskShiftSwapStatus): string {
  switch (status) {
    case 'pending_peer':
      return 'Chờ đồng nghiệp xác nhận';
    case 'pending_manager':
      return 'Chờ quản lý duyệt';
    case 'approved':
      return 'Đã duyệt đổi ca';
    case 'rejected':
      return 'Từ chối';
    case 'cancelled':
      return 'Đã hủy';
    default:
      return status;
  }
}

export function shiftSwapModeLabel(mode: KioskShiftSwapMode): string {
  return mode === 'two_way_swap' ? 'Đổi ca 2 chiều' : 'Thay ca (1 chiều)';
}

export function checklistPhaseLabel(phase: KioskChecklistPhase): string {
  return phase === 'opening' ? 'Checklist mở quầy' : 'Checklist đóng ca';
}

export const VALID_PAYROLL_PERIOD_STATUSES: PayrollPeriodStatus[] = ['locked', 'reopened'];
export const VALID_PAYSLIP_ACK_STATUSES: PayslipStaffAckStatus[] = [
  'pending',
  'confirmed',
  'disputed',
];
export const VALID_PAYSLIP_LINE_KINDS: OfficialPayslipLineKind[] = [
  'allowance',
  'bonus',
  'deduction',
  'advance',
];

export function normalizePayrollPeriodStoreId(rawStoreId?: string | null): string {
  const clean = String(rawStoreId || '').trim();
  if (!clean || clean === '__unassigned__') return 'unassigned';
  return clean;
}

export function buildPayrollPeriodKey(targetMonth: string, storeId?: string | null): string {
  const cleanMonth = String(targetMonth || '').trim();
  const cleanStore = normalizePayrollPeriodStoreId(storeId);
  return `${cleanMonth}__${cleanStore}`;
}

export function buildOfficialPayslipKey(
  targetMonth: string,
  storeId: string | null | undefined,
  userId: string
): string {
  const cleanMonth = String(targetMonth || '').trim();
  const cleanStore = normalizePayrollPeriodStoreId(storeId);
  const cleanUser = String(userId || '').trim();
  return `${cleanMonth}__${cleanStore}__${cleanUser}`;
}

export function canActorClosePayrollPeriod(params: {
  actorRole: LegacyUserRole;
  actorAssignedStoreIds?: string[];
  actorStoreId?: string;
  storeId?: string | null;
}): boolean {
  const role = normalizeUserRole(params.actorRole);
  if (role === 'admin' || role === 'owner') return true;
  if (role !== 'chain_manager') return false;

  const actorStores = resolveEffectiveUserStoreIds({
    assignedStoreIds: params.actorAssignedStoreIds,
    storeId: params.actorStoreId,
  });
  if (actorStores.length === 0) return true;

  const normalizedStore = normalizePayrollPeriodStoreId(params.storeId);
  if (normalizedStore === 'unassigned') return false;
  return actorStores.includes(normalizedStore);
}

export function isPayrollPeriodLockedForMonthAndStore(params: {
  periods: Array<Pick<PayrollPeriod, 'targetMonth' | 'storeId' | 'status'>>;
  targetMonth: string;
  storeId?: string | null;
}): boolean {
  const cleanMonth = String(params.targetMonth || '').trim();
  if (!MONTH_YM_REGEX.test(cleanMonth)) return false;
  const normalizedStore = normalizePayrollPeriodStoreId(params.storeId);
  return params.periods.some(
    (p) =>
      p.status === 'locked' &&
      p.targetMonth === cleanMonth &&
      normalizePayrollPeriodStoreId(p.storeId) === normalizedStore
  );
}

export function isDateInLockedPayrollPeriod(params: {
  periods: Array<Pick<PayrollPeriod, 'targetMonth' | 'storeId' | 'status'>>;
  workDate: string;
  storeId?: string | null;
  kioskId?: string | null;
  kiosks?: Array<{ id: string; storeId?: string }>;
}): { locked: boolean; targetMonth: string; storeId: string } {
  const ymd = String(params.workDate || '').trim();
  const targetMonth = ymd.length >= 7 ? ymd.slice(0, 7) : '';
  const kioskStoreId = resolveStoreIdForLocation({
    kioskId: params.kioskId,
    kiosks: params.kiosks,
  });
  const resolvedStoreId = normalizePayrollPeriodStoreId(params.storeId || kioskStoreId);
  if (!MONTH_YM_REGEX.test(targetMonth)) {
    return { locked: false, targetMonth: '', storeId: resolvedStoreId };
  }
  const locked = isPayrollPeriodLockedForMonthAndStore({
    periods: params.periods,
    targetMonth,
    storeId: resolvedStoreId,
  });
  return { locked, targetMonth, storeId: resolvedStoreId };
}

export function payrollPeriodStatusLabel(status: PayrollPeriodStatus | 'open'): string {
  switch (status) {
    case 'locked':
      return 'Đã chốt kỳ lương';
    case 'reopened':
      return 'Đã mở lại điều chỉnh';
    default:
      return 'Chưa chốt kỳ lương';
  }
}

export function payslipAckStatusLabel(status: PayslipStaffAckStatus): string {
  switch (status) {
    case 'confirmed':
      return 'Đã xác nhận';
    case 'disputed':
      return 'Đã báo sai sót';
    default:
      return 'Chờ xác nhận';
  }
}

export const CHAT_TITLE_MAX_LEN = 120;
export const CHAT_BODY_MAX_LEN = 2000;
export const CHAT_BROADCAST_TITLE_MAX_LEN = 160;
export const CHAT_BROADCAST_BODY_MAX_LEN = 3000;
export const CHAT_IMAGE_DATA_URL_MAX_LEN = 220_000;
export const AVATAR_DATA_URL_MAX_LEN = 80_000;
export const BIO_MAX_LEN = 300;
export const PHONE_MAX_LEN = 40;
export const CHAT_MAX_GROUP_MEMBERS = 100;

export const VALID_CHAT_CONVERSATION_KINDS = ['direct', 'group'] as const;
export const VALID_CHAT_CHANNEL_MODES: ChatChannelMode[] = ['standard', 'announcement'];
export const VALID_CHAT_SCOPE_TYPES = ['general', 'store', 'kiosk'] as const;
export const VALID_CHAT_MESSAGE_TYPES = ['text', 'image', 'system'] as const;
export const VALID_CHAT_BROADCAST_CATEGORIES = ['system', 'unit'] as const;
export const VALID_CHAT_BROADCAST_SCOPES = [
  'all',
  'chain',
  'store',
  'kiosk',
  'department',
] as const;
export const VALID_CHAT_BROADCAST_PRIORITIES = ['normal', 'important'] as const;
export const VALID_USER_CHAT_STATE_TARGET_TYPES = ['conversation', 'broadcast_inbox'] as const;

export const CHAT_IMAGE_DATA_URL_REGEX =
  /^data:image\/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/;

export function isValidChatImageDataUrl(raw: unknown): boolean {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (!val) return true;
  if (val.length > CHAT_IMAGE_DATA_URL_MAX_LEN) return false;
  return CHAT_IMAGE_DATA_URL_REGEX.test(val);
}

export function isValidAvatarDataUrl(raw: unknown): boolean {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (!val) return true;
  if (val.length > AVATAR_DATA_URL_MAX_LEN) return false;
  return CHAT_IMAGE_DATA_URL_REGEX.test(val);
}

export function isValidBirthDateYMD(raw: unknown): boolean {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (!val) return true;
  if (!DATE_YMD_REGEX.test(val)) return false;
  const [yStr, mStr, dStr] = val.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (y < 1930 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() !== m - 1 ||
    parsed.getUTCDate() !== d
  ) {
    return false;
  }
  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return parsed.getTime() <= todayUtc;
}

export function normalizeChatChannelMode(raw: unknown): ChatChannelMode {
  return String(raw ?? '').trim() === 'announcement' ? 'announcement' : 'standard';
}

export function canUserSendInConversation(params: {
  conversation: {
    kind: 'direct' | 'group';
    channelMode?: ChatChannelMode;
    memberIds: string[];
    memberUids: string[];
    adminUserIds: string[];
    adminUids: string[];
    createdByUserId: string;
    createdByUid: string;
  };
  actorUserId?: string | null;
  actorUid?: string | null;
  actorRole?: LegacyUserRole;
}): boolean {
  const { conversation, actorUserId, actorUid, actorRole } = params;
  if (conversation.kind === 'direct') return true;
  if (normalizeChatChannelMode(conversation.channelMode) !== 'announcement') return true;
  if (actorRole && normalizeUserRole(actorRole) === 'admin') return true;
  const cleanUserId = String(actorUserId || '').trim();
  const cleanUid = String(actorUid || '').trim();
  if (cleanUserId && conversation.createdByUserId === cleanUserId) return true;
  if (cleanUid && conversation.createdByUid === cleanUid) return true;
  if (cleanUserId && conversation.adminUserIds.includes(cleanUserId)) return true;
  if (cleanUid && conversation.adminUids.includes(cleanUid)) return true;
  return false;
}

export function canUserManageGroupAdmins(params: {
  conversation: {
    kind: 'direct' | 'group';
    channelMode?: ChatChannelMode;
    adminUserIds: string[];
    adminUids: string[];
    createdByUserId: string;
    createdByUid: string;
  };
  actorUserId?: string | null;
  actorUid?: string | null;
  actorRole?: LegacyUserRole;
}): boolean {
  const { conversation, actorUserId, actorUid, actorRole } = params;
  if (conversation.kind === 'direct') return false;
  const role = actorRole ? normalizeUserRole(actorRole) : 'staff';
  if (role === 'admin') return true;
  const cleanUserId = String(actorUserId || '').trim();
  const cleanUid = String(actorUid || '').trim();
  const isCreator =
    (cleanUserId && conversation.createdByUserId === cleanUserId) ||
    (cleanUid && conversation.createdByUid === cleanUid);
  if (normalizeChatChannelMode(conversation.channelMode) === 'announcement') {
    return Boolean(isCreator);
  }
  if (role === 'owner' || isCreator) return true;
  return Boolean(
    (cleanUserId && conversation.adminUserIds.includes(cleanUserId)) ||
      (cleanUid && conversation.adminUids.includes(cleanUid))
  );
}

export function buildDirectPairKey(userIdA: string, userIdB: string): string {
  const a = String(userIdA || '').trim();
  const b = String(userIdB || '').trim();
  if (!a || !b || a === b) {
    throw new Error('Không thể tạo hội thoại cá nhân với chính mình hoặc mã nhân sự rỗng.');
  }
  return [a, b].sort().join('__');
}

export function buildDirectConversationId(userIdA: string, userIdB: string): string {
  return `dm_${buildDirectPairKey(userIdA, userIdB)}`;
}

export function buildUserChatStateDocId(
  uid: string,
  targetType: 'conversation' | 'broadcast_inbox',
  targetId: string
): string {
  const safeUid = sanitizeId(uid, 'uid');
  const safeTargetId = sanitizeId(targetId, 'targetId');
  const shortType = targetType === 'conversation' ? 'conv' : 'bcast';
  return `${safeUid}__${shortType}__${safeTargetId}`;
}

export function canActorCreateGroupChat(params: {
  actorRole: LegacyUserRole;
  actorAssignedStoreIds?: string[];
  actorAssignedKioskIds?: string[];
  scopeType: 'general' | 'store' | 'kiosk';
  scopeStoreId?: string;
  scopeKioskId?: string;
  kiosks?: Array<{ id: string; storeId?: string }>;
}): boolean {
  const role = normalizeUserRole(params.actorRole);
  if (role === 'staff') return false;
  if (role === 'admin' || role === 'owner') return true;
  if (params.scopeType === 'general') {
    return (
      role === 'chain_manager' ||
      role === 'store_manager' ||
      role === 'shop_manager'
    );
  }
  const resolvedKioskStoreId =
    params.scopeKioskId && params.kiosks
      ? params.kiosks.find((k) => k.id === params.scopeKioskId)?.storeId || ''
      : '';
  return canActorManageUnitScope({
    actorRole: role,
    actorAssignedStoreIds: params.actorAssignedStoreIds,
    actorAssignedKioskIds: params.actorAssignedKioskIds,
    storeId: params.scopeStoreId || resolvedKioskStoreId,
    kioskId: params.scopeKioskId,
    kioskStoreId: resolvedKioskStoreId,
  });
}

export function canActorSendChatBroadcast(params: {
  actorRole: LegacyUserRole;
  actorAssignedStoreIds?: string[];
  actorAssignedKioskIds?: string[];
  actorDepartment?: string;
  category: 'system' | 'unit';
  targetScope: 'all' | 'chain' | 'store' | 'kiosk' | 'department';
  targetStoreId?: string;
  targetKioskId?: string;
  targetDepartment?: string;
  kiosks?: Array<{ id: string; storeId?: string }>;
}): boolean {
  const role = normalizeUserRole(params.actorRole);
  if (role === 'staff') return false;
  if (role === 'admin' || role === 'owner') return true;

  const actorStores = sanitizeStoreIds(params.actorAssignedStoreIds);
  const actorKiosks = sanitizeKioskIds(params.actorAssignedKioskIds);
  const isUnscopedChainManager =
    role === 'chain_manager' && actorStores.length === 0 && actorKiosks.length === 0;

  if (
    params.category === 'system' ||
    params.targetScope === 'all' ||
    params.targetScope === 'chain'
  ) {
    return isUnscopedChainManager;
  }

  if (params.targetScope === 'store') {
    const storeId = String(params.targetStoreId || '').trim();
    if (!storeId) return false;
    if (role !== 'chain_manager' && role !== 'store_manager') return false;
    return isUnscopedChainManager || actorStores.includes(storeId);
  }

  if (params.targetScope === 'kiosk') {
    const kioskId = String(params.targetKioskId || '').trim();
    if (!kioskId) return false;
    const kioskStoreId =
      params.kiosks?.find((k) => k.id === kioskId)?.storeId || params.targetStoreId || '';
    return canActorManageUnitScope({
      actorRole: role,
      actorAssignedStoreIds: actorStores,
      actorAssignedKioskIds: actorKiosks,
      storeId: kioskStoreId,
      kioskId,
      kioskStoreId,
    });
  }

  if (params.targetScope === 'department') {
    const dept = String(params.targetDepartment || '').trim().toLowerCase();
    if (!dept) return false;
    if (role === 'chain_manager' || role === 'store_manager') return true;
    if (role === 'shop_manager') {
      const actorDept = String(params.actorDepartment || '').trim().toLowerCase();
      return Boolean(actorDept && actorDept === dept);
    }
    return false;
  }

  return false;
}

export function canActorViewChatBroadcast(params: {
  actorRole: LegacyUserRole;
  actorUid?: string;
  actorAssignedStoreIds?: string[];
  actorAssignedKioskIds?: string[];
  actorDepartment?: string;
  kioskStoreMap?: Map<string, string>;
  broadcast: {
    senderUid: string;
    targetScope: 'all' | 'chain' | 'store' | 'kiosk' | 'department';
    targetStoreId: string;
    targetKioskId: string;
    targetDepartment: string;
  };
}): boolean {
  const role = normalizeUserRole(params.actorRole);
  const actorStores = sanitizeStoreIds(params.actorAssignedStoreIds);
  const actorKiosks = sanitizeKioskIds(params.actorAssignedKioskIds);
  if (role === 'admin' || role === 'owner') return true;
  if (role === 'chain_manager' && actorStores.length === 0 && actorKiosks.length === 0) {
    return true;
  }
  const { broadcast } = params;
  if (params.actorUid && broadcast.senderUid === params.actorUid) return true;
  if (broadcast.targetScope === 'all' || broadcast.targetScope === 'chain') return true;
  if (broadcast.targetScope === 'store') {
    return Boolean(broadcast.targetStoreId && actorStores.includes(broadcast.targetStoreId));
  }
  if (broadcast.targetScope === 'kiosk') {
    if (broadcast.targetKioskId && actorKiosks.includes(broadcast.targetKioskId)) {
      return true;
    }
    const resolvedStoreId =
      broadcast.targetStoreId ||
      (broadcast.targetKioskId ? params.kioskStoreMap?.get(broadcast.targetKioskId) || '' : '');
    return Boolean(resolvedStoreId && actorStores.includes(resolvedStoreId));
  }
  if (broadcast.targetScope === 'department') {
    const targetDept = String(broadcast.targetDepartment || '').trim().toLowerCase();
    const actorDept = String(params.actorDepartment || '').trim().toLowerCase();
    return Boolean(targetDept && actorDept && targetDept === actorDept);
  }
  return false;
}

export function broadcastScopeLabel(params: {
  category: 'system' | 'unit';
  targetScope: 'all' | 'chain' | 'store' | 'kiosk' | 'department';
  targetStoreName?: string;
  targetKioskName?: string;
  targetDepartment?: string;
}): string {
  if (params.category === 'system' || params.targetScope === 'all') {
    return 'Toàn hệ thống';
  }
  if (params.targetScope === 'chain') {
    return 'Toàn chuỗi';
  }
  if (params.targetScope === 'store') {
    return params.targetStoreName ? `Chi nhánh ${params.targetStoreName}` : 'Theo Chi nhánh / Cửa hàng';
  }
  if (params.targetScope === 'kiosk') {
    return params.targetKioskName ? `Quán / Quầy ${params.targetKioskName}` : 'Theo Quán / Quầy';
  }
  return params.targetDepartment ? `Bộ phận ${params.targetDepartment}` : 'Theo Bộ phận';
}

export const QR_TOKEN_REGEX = /^[A-Z0-9_-]{6,64}$/;
export const SELFIE_PHOTO_DATA_URL_MAX_LEN = 120_000;
export const MAX_SHIFT_AVAILABILITY_SLOTS = 35;

export const VALID_ATTENDANCE_VERIFICATION_METHODS: AttendanceVerificationMethod[] = [
  'qr_gps',
  'qr_selfie',
  'gps_selfie',
  'manual_fallback',
];

export const VALID_SHIFT_AVAILABILITY_STATUSES: ShiftAvailabilityStatus[] = [
  'available',
  'preferred',
];

export function sanitizeQrToken(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '')
    .slice(0, 64);
  return QR_TOKEN_REGEX.test(cleaned) ? cleaned : '';
}

export function generateQrToken(prefix = 'HCN'): string {
  const cleanPrefix =
    String(prefix || 'HCN')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '')
      .slice(0, 8) || 'HCN';
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(10);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let body = '';
  for (let i = 0; i < bytes.length; i += 1) {
    body += alphabet[bytes[i] % alphabet.length];
  }
  return `${cleanPrefix}-${body.slice(0, 5)}-${body.slice(5, 10)}`;
}

export function buildLocationQrPayload(kioskId: string, qrToken: string): string {
  const cleanId = String(kioskId || '').trim();
  const cleanToken = sanitizeQrToken(qrToken);
  if (!cleanId || !cleanToken) return '';
  return `HCNQR1:${cleanId}:${cleanToken}`;
}

export function parseLocationQrPayload(
  raw: string
): { kioskId: string | null; qrToken: string } | null {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return null;
  if (trimmed.toUpperCase().startsWith('HCNQR1:')) {
    const parts = trimmed.split(':');
    if (parts.length < 3) return null;
    const kioskId = parts[1].trim();
    const token = sanitizeQrToken(parts.slice(2).join(':'));
    if (!kioskId || !token) return null;
    return { kioskId, qrToken: token };
  }
  const directToken = sanitizeQrToken(trimmed);
  if (directToken) {
    return { kioskId: null, qrToken: directToken };
  }
  return null;
}

export function isValidSelfiePhotoDataUrl(raw: unknown): boolean {
  const val = String(raw ?? '').trim();
  if (!val) return true;
  if (val.length > SELFIE_PHOTO_DATA_URL_MAX_LEN) return false;
  return /^data:image\/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/.test(val);
}

export function evaluateAttendanceVerification(params: {
  expectedKioskId: string;
  expectedQrToken?: string;
  requireQrCheckIn?: boolean;
  scannedQrRaw?: string;
  gpsWarning: boolean;
  photoDataUrl?: string;
  note?: string;
  manualFallback?: boolean;
}): {
  qrRequired: boolean;
  qrMatched: boolean;
  needsSelfie: boolean;
  verificationMethod: AttendanceVerificationMethod;
  valid: boolean;
  errorMessage: string;
} {
  const expectedToken = sanitizeQrToken(params.expectedQrToken);
  const qrRequired = Boolean(params.requireQrCheckIn && expectedToken);
  const parsed = params.scannedQrRaw ? parseLocationQrPayload(params.scannedQrRaw) : null;

  let qrMatched = false;
  if (expectedToken && parsed) {
    const idOk = !parsed.kioskId || parsed.kioskId === params.expectedKioskId;
    qrMatched = idOk && parsed.qrToken === expectedToken;
  }

  const hasPhoto = Boolean(
    params.photoDataUrl &&
      params.photoDataUrl.trim().length > 0 &&
      isValidSelfiePhotoDataUrl(params.photoDataUrl)
  );
  const cleanNote = String(params.note || '').trim();
  const needsSelfie = Boolean(params.gpsWarning);

  if (qrRequired && !qrMatched && !params.manualFallback) {
    return {
      qrRequired,
      qrMatched: false,
      needsSelfie,
      verificationMethod: needsSelfie ? 'gps_selfie' : 'manual_fallback',
      valid: false,
      errorMessage: 'Điểm bán yêu cầu quét đúng mã QR tại quầy để xác thực chấm công.',
    };
  }

  if (needsSelfie && !hasPhoto) {
    return {
      qrRequired,
      qrMatched,
      needsSelfie: true,
      verificationMethod: qrMatched ? 'qr_selfie' : 'gps_selfie',
      valid: false,
      errorMessage:
        'Bạn đang ngoài bán kính GPS (hoặc chưa lấy được GPS). Vui lòng chụp ảnh selfie trực tiếp để xác thực.',
    };
  }

  if ((needsSelfie || params.manualFallback) && cleanNote.length < 3) {
    return {
      qrRequired,
      qrMatched,
      needsSelfie,
      verificationMethod: needsSelfie
        ? qrMatched
          ? 'qr_selfie'
          : 'gps_selfie'
        : 'manual_fallback',
      valid: false,
      errorMessage: 'Vui lòng nhập lý do ngắn gọn (tối thiểu 3 ký tự) khi chấm công ngoại lệ.',
    };
  }

  let verificationMethod: AttendanceVerificationMethod = 'qr_gps';
  if (needsSelfie) {
    verificationMethod = qrMatched ? 'qr_selfie' : 'gps_selfie';
  } else if (qrMatched) {
    verificationMethod = 'qr_gps';
  } else {
    verificationMethod = 'manual_fallback';
  }

  return {
    qrRequired,
    qrMatched,
    needsSelfie,
    verificationMethod,
    valid: true,
    errorMessage: '',
  };
}

export function attendanceVerificationLabel(
  method?: AttendanceVerificationMethod | null
): string {
  switch (method) {
    case 'qr_gps':
      return 'QR + GPS chuẩn';
    case 'qr_selfie':
      return 'QR + Ảnh selfie';
    case 'gps_selfie':
      return 'Ngoài bán kính + Ảnh';
    case 'manual_fallback':
      return 'GPS / Dự phòng';
    default:
      return 'GPS chuẩn';
  }
}

export function buildShiftAvailabilityDocId(
  userId: string,
  kioskId: string,
  weekStartYMD: string
): string {
  return sanitizeId(`${userId}__${kioskId}__${weekStartYMD}`, 'avail');
}

export function sanitizeShiftAvailabilitySlots(rawList: unknown): ShiftAvailabilitySlot[] {
  if (!Array.isArray(rawList)) return [];
  const out: ShiftAvailabilitySlot[] = [];
  const seen = new Set<string>();
  for (const item of rawList) {
    if (out.length >= MAX_SHIFT_AVAILABILITY_SLOTS) break;
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<ShiftAvailabilitySlot>;
    const workDate = String(obj.workDate || '').trim();
    const shiftTemplateId = String(obj.shiftTemplateId || '').trim();
    const shiftName = clampString(obj.shiftName || '', 80);
    const status: ShiftAvailabilityStatus =
      obj.status === 'preferred' ? 'preferred' : 'available';
    if (
      !DATE_YMD_REGEX.test(workDate) ||
      !shiftTemplateId ||
      !ID_REGEX.test(shiftTemplateId) ||
      !shiftName
    ) {
      continue;
    }
    const key = `${workDate}::${shiftTemplateId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const note = clampString(obj.note || '', 160);
    out.push({
      workDate,
      shiftTemplateId,
      shiftName,
      status,
      ...(note ? { note } : {}),
    });
  }
  return out.sort(
    (a, b) =>
      a.workDate.localeCompare(b.workDate) ||
      a.shiftName.localeCompare(b.shiftName, 'vi')
  );
}



