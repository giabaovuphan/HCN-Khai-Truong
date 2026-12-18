import path from 'node:path';
import {
  canManageCatalogRole,
  hasGlobalTakeawayAccessRole,
  inferAuditModuleFromAction,
  isChainOperatorRole,
  normalizeUserRole,
  sanitizeKioskIds,
  sanitizeStoreIds,
  VALID_AUDIT_ACTION_TYPES,
  VALID_AUDIT_MODULES,
  VALID_AUDIT_TARGET_TYPES,
} from '../lib/firestoreValidation.ts';
import type {
  AuditLogActionType,
  AuditLogChangeItem,
  AuditLogModule,
  AuditLogTargetType,
  UserRole,
} from '../shared/types.ts';

const SENSITIVE_PATH_PREFIXES = [
  '/data/',
  '/.git/',
  '/.aistudio/',
  '/src/server/',
  '/scripts/',
  '/tests/',
];

const SENSITIVE_EXACT_PATHS = new Set([
  '/data',
  '/.git',
  '/.aistudio',
  '/src/server',
  '/scripts',
  '/tests',
]);

const SENSITIVE_FILENAMES = new Set([
  'server.ts',
  'server.js',
  'firestore.rules',
  'firestore.rules.test.ts',
  'firebase-blueprint.json',
  'firebase.json',
  'firebase-applet-config.json',
  'security_spec.md',
  'walkthrough.md',
  'versioning.md',
  'package.json',
  'package-lock.json',
  'bun.lock',
  'tsconfig.json',
  'vite.config.ts',
  'eslint.config.js',
  'metadata.json',
]);

const SENSITIVE_EXTENSIONS = [
  '.db',
  '.db-wal',
  '.db-shm',
  '.db-journal',
  '.sqlite',
  '.sqlite3',
  '.rules',
  '.bak',
  '.sql',
];

export function isSensitiveServerPath(
  rawUrlPath: string,
  options?: { isProduction?: boolean }
): boolean {
  const withoutQuery = String(rawUrlPath || '').split('?')[0].split('#')[0];
  let decoded = withoutQuery;
  try {
    for (let i = 0; i < 3; i += 1) {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    }
  } catch {
    return true;
  }

  const slashNormalized = decoded.replace(/\\/g, '/').replace(/\/+/g, '/');
  const candidates = [slashNormalized];
  if (slashNormalized.startsWith('/@fs/')) {
    const rest = slashNormalized.slice(4);
    candidates.push(rest);
  }

  const isProd = Boolean(options?.isProduction);

  for (const candidate of candidates) {
    const normalized = path.posix.normalize(candidate.startsWith('/') ? candidate : `/${candidate}`).toLowerCase();
    if (SENSITIVE_EXACT_PATHS.has(normalized)) return true;
    if (isProd && (normalized === '/node_modules' || normalized.startsWith('/node_modules/') || normalized.includes('/node_modules/'))) {
      return true;
    }
    for (const prefix of SENSITIVE_PATH_PREFIXES) {
      if (normalized.startsWith(prefix) || normalized.includes(prefix)) {
        return true;
      }
    }
    const base = path.posix.basename(normalized);
    if (base.startsWith('.env') || base.startsWith('.version-state')) return true;
    if (SENSITIVE_FILENAMES.has(base)) return true;
    for (const ext of SENSITIVE_EXTENSIONS) {
      if (base.endsWith(ext)) return true;
    }
  }

  return false;
}

export const ALLOWED_PUSH_HOSTS = [
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
  'push.apple.com',
  'notify.windows.com',
] as const;

export function isAllowedPushEndpoint(raw: string): boolean {
  try {
    const u = new URL(String(raw || '').trim());
    if (u.protocol !== 'https:') return false;
    if (u.port && u.port !== '443') return false;
    if (u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_PUSH_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

export const AI_STUDIO_FRAME_ANCESTORS = [
  "'self'",
  'https://aistudio.google.com',
  'https://*.google.com',
  'https://*.googleusercontent.com',
  'https://*.usercontent.goog',
];

export function buildContentSecurityPolicy(isProduction: boolean): string {
  const scriptSrc = [
    "'self'",
    ...(isProduction ? [] : ["'unsafe-inline'"]),
    'https://apis.google.com',
    'https://www.gstatic.com',
  ];

  const connectSrc = [
    "'self'",
    'https://*.googleapis.com',
    'https://*.firebaseio.com',
    'https://firestore.googleapis.com',
    'https://identitytoolkit.googleapis.com',
    'https://securetoken.googleapis.com',
    'https://*.tile.openstreetmap.org',
    'https://*.basemaps.cartocdn.com',
    'https://server.arcgisonline.com',
  ];

  if (!isProduction) {
    connectSrc.push('ws:', 'wss:');
  }

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
    `frame-ancestors ${AI_STUDIO_FRAME_ANCESTORS.join(' ')}`,
    `script-src ${scriptSrc.join(' ')}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com https://server.arcgisonline.com https://www.gstatic.com https://*.googleusercontent.com",
    `connect-src ${connectSrc.join(' ')}`,
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://*.google.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ];

  return directives.join('; ');
}

export function shouldApplyHsts(
  isProduction: boolean,
  isSecure: boolean,
  forwardedProto?: string | string[]
): boolean {
  if (isSecure) return true;
  const protoHeader = Array.isArray(forwardedProto)
    ? forwardedProto[0] || ''
    : forwardedProto || '';
  if (protoHeader.split(',')[0].trim().toLowerCase() === 'https') {
    return true;
  }
  return isProduction;
}

export function isBootstrapAdminEmailMatch(
  configuredBootstrapEmail: string,
  candidateEmail?: string | null
): boolean {
  const configured = configuredBootstrapEmail.trim().toLowerCase();
  const candidate = (candidateEmail || '').trim().toLowerCase();
  if (!configured || !candidate) return false;
  return configured === candidate;
}

export interface StaffDispatchProfile {
  staffId: string;
  role: UserRole;
  isActive: boolean;
  storeId: string;
  assignedStoreIds: string[];
  assignedKioskIds: string[];
}

export interface PushDispatchCallerContext {
  role: UserRole;
  isBootstrap: boolean;
  canScheduleOpenings: boolean;
  assignedStoreIds: string[];
  assignedKioskIds: string[];
}

export interface PushDispatchTargetContext {
  kioskId: string;
  kioskStoreId: string;
  openingId: string;
  openingExists: boolean;
  openingAssignedStaffIds: string[];
  openingCreatedBy: string;
}

export interface ScopedPushFilterResult {
  allowedIds: string[];
  rejectedOutOfScopeCount: number;
  allowConfirmationFlag: boolean;
  callerAuthorized: boolean;
  isGlobalDispatch: boolean;
}

function hasIntersection(a: string[], b: string[]): boolean {
  if (a.length === 0 || b.length === 0) return false;
  const setB = new Set(b);
  return a.some((item) => setB.has(item));
}

function collectTargetStores(target: StaffDispatchProfile): string[] {
  const set = new Set<string>(sanitizeStoreIds(target.assignedStoreIds));
  if (target.storeId) set.add(target.storeId);
  return Array.from(set);
}

function isManagerOrAdminRole(role: UserRole): boolean {
  return isChainOperatorRole(role) || role === 'store_manager' || role === 'shop_manager';
}

export function filterScopedPushRecipients(input: {
  caller: PushDispatchCallerContext;
  context: PushDispatchTargetContext;
  requestedIds: string[];
  targetProfiles: Map<string, StaffDispatchProfile>;
}): ScopedPushFilterResult {
  const { caller, context, requestedIds, targetProfiles } = input;
  const activeTargets = requestedIds
    .map((id) => targetProfiles.get(id))
    .filter((p): p is StaffDispatchProfile => Boolean(p && p.isActive));

  const callerHasGlobalAdmin = caller.isBootstrap || hasGlobalTakeawayAccessRole(caller.role);

  if (callerHasGlobalAdmin) {
    return {
      allowedIds: activeTargets.map((t) => t.staffId),
      rejectedOutOfScopeCount: Math.max(0, requestedIds.length - activeTargets.length),
      allowConfirmationFlag: true,
      callerAuthorized: true,
      isGlobalDispatch: true,
    };
  }

  const callerStores = sanitizeStoreIds(caller.assignedStoreIds);
  const callerKiosks = sanitizeKioskIds(caller.assignedKioskIds);

  // Case A: Takeaway / Kiosk-targeted dispatch
  if (context.kioskId) {
    const callerManagesKiosk =
      (caller.role === 'chain_manager' || caller.role === 'store_manager') &&
      (callerKiosks.includes(context.kioskId) ||
        Boolean(context.kioskStoreId && callerStores.includes(context.kioskStoreId)));

    if (!callerManagesKiosk) {
      // Non-managing staff / shop_manager / out-of-scope manager may ONLY send feedback replies to authorized managers/admins
      const allowedReplyIds = activeTargets
        .filter((target) => {
          if (target.role === 'admin' || target.role === 'owner') return true;
          if (!isManagerOrAdminRole(target.role)) return false;
          if (target.role === 'chain_manager' && target.assignedStoreIds.length === 0) return true;
          const tKiosks = sanitizeKioskIds(target.assignedKioskIds);
          const tStores = collectTargetStores(target);
          return (
            tKiosks.includes(context.kioskId) ||
            Boolean(context.kioskStoreId && tStores.includes(context.kioskStoreId))
          );
        })
        .map((t) => t.staffId);

      return {
        allowedIds: allowedReplyIds,
        rejectedOutOfScopeCount: Math.max(0, requestedIds.length - allowedReplyIds.length),
        allowConfirmationFlag: false,
        callerAuthorized: allowedReplyIds.length > 0,
        isGlobalDispatch: false,
      };
    }

    // Scoped manager for this kiosk: filter recipients strictly to staff/managers within this kiosk/store scope
    const scopedIds = activeTargets
      .filter((target) => {
        if (target.role === 'admin' || target.role === 'owner') return true;
        const targetKiosks = sanitizeKioskIds(target.assignedKioskIds);
        const targetStores = collectTargetStores(target);
        if (targetKiosks.includes(context.kioskId)) return true;
        if (context.kioskStoreId && targetStores.includes(context.kioskStoreId)) return true;
        if (hasIntersection(targetKiosks, callerKiosks)) return true;
        if (hasIntersection(targetStores, callerStores)) return true;
        return false;
      })
      .map((t) => t.staffId);

    return {
      allowedIds: scopedIds,
      rejectedOutOfScopeCount: Math.max(0, requestedIds.length - scopedIds.length),
      allowConfirmationFlag: true,
      callerAuthorized: scopedIds.length > 0,
      isGlobalDispatch: false,
    };
  }

  // Case B: Non-kiosk dispatch (Opening workspace or general notifications)
  const isUnscopedChainManager =
    caller.role === 'chain_manager' && callerStores.length === 0 && callerKiosks.length === 0;

  if (isUnscopedChainManager) {
    // Unscoped chain manager still filters by opening assignment if openingId is given (when opening exists)
    const allowedIds = activeTargets
      .filter((target) => {
        if (!context.openingId || !context.openingExists) return true;
        if (target.role === 'admin' || target.role === 'owner') return true;
        if (target.staffId === context.openingCreatedBy) return true;
        return context.openingAssignedStaffIds.includes(target.staffId);
      })
      .map((t) => t.staffId);

    return {
      allowedIds,
      rejectedOutOfScopeCount: Math.max(0, requestedIds.length - allowedIds.length),
      allowConfirmationFlag: Boolean(caller.canScheduleOpenings),
      callerAuthorized: true,
      isGlobalDispatch: !context.openingId,
    };
  }

  // Scoped chain_manager (with assignedStoreIds/Kiosks) or store_manager with scheduling permission
  const isScopedManager =
    caller.role === 'chain_manager' ||
    (caller.role === 'store_manager' && (caller.canScheduleOpenings || callerStores.length > 0 || callerKiosks.length > 0));

  if (isScopedManager) {
    const openingAssignedSet = new Set(context.openingAssignedStaffIds);
    const scopedIds = activeTargets
      .filter((target) => {
        if (target.role === 'admin' || target.role === 'owner') return true;
        if (
          context.openingId &&
          context.openingExists &&
          caller.canScheduleOpenings &&
          (openingAssignedSet.has(target.staffId) || target.staffId === context.openingCreatedBy)
        ) {
          return true;
        }
        const targetStores = collectTargetStores(target);
        const targetKiosks = sanitizeKioskIds(target.assignedKioskIds);
        return (
          hasIntersection(targetStores, callerStores) ||
          hasIntersection(targetKiosks, callerKiosks)
        );
      })
      .map((t) => t.staffId);

    return {
      allowedIds: scopedIds,
      rejectedOutOfScopeCount: Math.max(0, requestedIds.length - scopedIds.length),
      allowConfirmationFlag: Boolean(caller.canScheduleOpenings),
      callerAuthorized: scopedIds.length > 0,
      isGlobalDispatch: false,
    };
  }

  // Case C: staff / shop_manager without kioskId -> reply to managers/admins only
  const managerOnlyIds = activeTargets
    .filter((target) => isManagerOrAdminRole(target.role))
    .map((t) => t.staffId);

  return {
    allowedIds: managerOnlyIds,
    rejectedOutOfScopeCount: Math.max(0, requestedIds.length - managerOnlyIds.length),
    allowConfirmationFlag: false,
    callerAuthorized: managerOnlyIds.length > 0,
    isGlobalDispatch: false,
  };
}

export type AuditTargetType = AuditLogTargetType;

const VALID_MODULE_SET = new Set<AuditLogModule>(VALID_AUDIT_MODULES);
const VALID_TARGET_TYPES = new Set<AuditTargetType>(VALID_AUDIT_TARGET_TYPES);
const VALID_ACTION_SET = new Set<AuditLogActionType>(VALID_AUDIT_ACTION_TYPES);

const STAFF_SELF_SERVICE_ACTIONS = new Set<AuditLogActionType>([
  'assignment_respond',
  'dayoff_save',
  'dayoff_update',
  'dayoff_delete',
  'kiosk_shift_swap_request',
  'kiosk_shift_swap_respond',
  'kiosk_shift_swap_cancel',
  'kiosk_checklist_submit',
  'kiosk_checkin',
  'kiosk_checkout',
  'attendance_adjust_request',
  'attendance_adjust_cancel',
  'overtime_request',
  'overtime_cancel',
  'salary_advance_request',
  'salary_advance_cancel',
  'official_payslip_ack',
  'feedback_create',
  'chat_message_pin',
  'chat_message_delete',
]);

const CHAT_MANAGER_ACTIONS = new Set<AuditLogActionType>([
  'chat_group_create',
  'chat_group_update',
  'chat_broadcast_create',
]);

const OPENING_MANAGER_ACTIONS = new Set<AuditLogActionType>([
  'opening_create',
  'opening_update',
  'opening_cancel',
  'opening_restore',
  'opening_delete',
  'opening_remind',
]);

const TAKEAWAY_MANAGER_ACTIONS = new Set<AuditLogActionType>([
  'kiosk_create',
  'kiosk_update',
  'kiosk_toggle',
  'kiosk_shift_create',
  'kiosk_shift_delete',
  'kiosk_shift_swap_review',
  'kiosk_checklist_template_save',
  'attendance_adjust_review',
  'overtime_review',
  'salary_advance_review',
  'salary_advance_disburse',
  'payroll_standard_days_save',
  'payroll_shift_rate_save',
  'payroll_entry_save',
  'payroll_entry_delete',
  'payroll_period_close',
  'payroll_period_reopen',
  'official_payslip_resolve',
  'feedback_update',
]);

const CATALOG_MANAGER_ACTIONS = new Set<AuditLogActionType>([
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
]);

export interface ValidatedAuditLogInput {
  id?: string;
  actionType: AuditLogActionType;
  targetType: AuditTargetType;
  targetId: string;
  targetLabel: string;
  summary: string;
  module?: AuditLogModule;
  storeId?: string;
  kioskId?: string;
  openingId?: string;
  changes?: AuditLogChangeItem[];
}

function sanitizeSafeId(raw: unknown): string {
  const val = String(raw || '').trim().slice(0, 128);
  return val && /^[a-zA-Z0-9_-]+$/.test(val) ? val : '';
}

function sanitizeAuditText(raw: unknown, maxLen: number): string {
  return String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function validateAuditLogPayload(raw: unknown): ValidatedAuditLogInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const actionType = String(obj.actionType || '').trim() as AuditLogActionType;
  const targetType = String(obj.targetType || '').trim() as AuditTargetType;
  if (!VALID_ACTION_SET.has(actionType) || !VALID_TARGET_TYPES.has(targetType)) {
    return null;
  }
  const optionalId = sanitizeSafeId(obj.id);
  const targetId = sanitizeSafeId(obj.targetId);
  const targetLabel = sanitizeAuditText(obj.targetLabel, 200);
  const summary = sanitizeAuditText(obj.summary, 400);
  if (!summary) return null;

  const result: ValidatedAuditLogInput = {
    ...(optionalId ? { id: optionalId } : {}),
    actionType,
    targetType,
    targetId,
    targetLabel,
    summary,
  };

  if (obj.module !== undefined) {
    const mod = String(obj.module || '').trim() as AuditLogModule;
    if (VALID_MODULE_SET.has(mod)) {
      result.module = mod;
    }
  }

  const storeId = sanitizeSafeId(obj.storeId);
  if (storeId) result.storeId = storeId;

  const kioskId = sanitizeSafeId(obj.kioskId);
  if (kioskId) result.kioskId = kioskId;

  const openingId = sanitizeSafeId(obj.openingId);
  if (openingId) result.openingId = openingId;

  if (Array.isArray(obj.changes) && obj.changes.length > 0) {
    const cleanChanges: AuditLogChangeItem[] = [];
    for (const rawItem of obj.changes.slice(0, 15)) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const item = rawItem as Record<string, unknown>;
      const field = sanitizeAuditText(item.field, 64);
      const label = sanitizeAuditText(item.label, 120);
      const before = sanitizeAuditText(item.before, 240);
      const after = sanitizeAuditText(item.after, 240);
      if (!label || (!before && !after)) continue;
      cleanChanges.push({
        field: field || label,
        label,
        before: before || '(trống)',
        after: after || '(trống)',
      });
    }
    if (cleanChanges.length > 0) {
      result.changes = cleanChanges;
    }
  }

  return result;
}

export function canActorRecordAuditAction(
  caller: {
    role: UserRole;
    canScheduleOpenings: boolean;
    canCreateStaff: boolean;
    canApproveGoogleLink: boolean;
    canManageTakeawayChain: boolean;
    canManageAssignedKiosks: boolean;
  },
  actionType: AuditLogActionType
): boolean {
  if (actionType === 'staff_code_config' || actionType === 'staff_code_backfill') {
    return caller.role === 'admin';
  }
  if (caller.role === 'admin' || caller.role === 'owner') return true;
  if (STAFF_SELF_SERVICE_ACTIONS.has(actionType)) return true;
  if (CHAT_MANAGER_ACTIONS.has(actionType)) {
    return (
      caller.role === 'chain_manager' ||
      caller.role === 'store_manager' ||
      caller.role === 'shop_manager'
    );
  }
  if (OPENING_MANAGER_ACTIONS.has(actionType)) {
    return caller.canScheduleOpenings || caller.role === 'chain_manager';
  }
  if (actionType === 'salary_advance_review' || actionType === 'salary_advance_disburse') {
    return (
      caller.canManageTakeawayChain ||
      caller.role === 'chain_manager' ||
      caller.role === 'store_manager'
    );
  }
  if (TAKEAWAY_MANAGER_ACTIONS.has(actionType)) {
    return (
      caller.canManageTakeawayChain ||
      caller.canManageAssignedKiosks ||
      caller.role === 'chain_manager' ||
      caller.role === 'store_manager' ||
      caller.role === 'shop_manager'
    );
  }
  if (CATALOG_MANAGER_ACTIONS.has(actionType)) {
    return canManageCatalogRole(caller.role);
  }
  return caller.canCreateStaff || caller.canApproveGoogleLink;
}

export const AUDIT_LOG_PERMANENT_RETENTION = true;
export const AUDIT_LOG_DEFAULT_DISPLAY_DAYS = 90;
export const AUDIT_LOG_RETENTION_DAYS = 90;
export const AUDIT_LOG_MAX_ROWS = 5000;
export const AUDIT_LOG_DAILY_QUOTA_PER_USER = 400;

export function canActorWriteScopedAuditTarget(input: {
  caller: {
    role: UserRole;
    canApproveGoogleLink: boolean;
    canManageTakeawayChain: boolean;
    assignedStoreIds: string[];
    assignedKioskIds: string[];
  };
  actionType: AuditLogActionType;
  storeId?: string;
  kioskId?: string;
}): boolean {
  const { caller, actionType, storeId, kioskId } = input;
  if (
    caller.role === 'admin' ||
    caller.role === 'owner' ||
    caller.canManageTakeawayChain
  ) {
    return true;
  }

  const callerStores = sanitizeStoreIds(caller.assignedStoreIds);
  const callerKiosks = sanitizeKioskIds(caller.assignedKioskIds);
  const isUnscopedChainMgr =
    caller.role === 'chain_manager' && callerStores.length === 0 && callerKiosks.length === 0;
  if (isUnscopedChainMgr) {
    return true;
  }

  if (CHAT_MANAGER_ACTIONS.has(actionType)) {
    if (kioskId) return callerKiosks.includes(kioskId) || (Boolean(storeId) && callerStores.includes(storeId!));
    if (storeId) return callerStores.includes(storeId);
    return (
      caller.role === 'chain_manager' ||
      caller.role === 'store_manager' ||
      caller.role === 'shop_manager'
    );
  }

  if (TAKEAWAY_MANAGER_ACTIONS.has(actionType)) {
    if (kioskId && callerKiosks.includes(kioskId)) return true;
    if (storeId && callerStores.includes(storeId)) return true;
    return false;
  }

  if (CATALOG_MANAGER_ACTIONS.has(actionType) && canManageCatalogRole(caller.role)) {
    return true;
  }

  if (actionType.startsWith('unit_') && storeId) {
    return callerStores.includes(storeId);
  }

  if (storeId && !STAFF_SELF_SERVICE_ACTIONS.has(actionType) && !OPENING_MANAGER_ACTIONS.has(actionType)) {
    return callerStores.includes(storeId);
  }

  return true;
}

export interface AuditViewerContext {
  uid: string;
  role: UserRole;
  canApproveGoogleLink: boolean;
  canCreateStaff: boolean;
  canScheduleOpenings: boolean;
  assignedStoreIds: string[];
  assignedKioskIds: string[];
  managedKioskIds?: string[];
  managedOpeningIds?: string[];
  managedStaffIds?: string[];
}

export interface AuditScopeTarget {
  actorUid: string;
  module: AuditLogModule;
  actionType: AuditLogActionType;
  targetType: AuditTargetType;
  targetId: string;
  storeId?: string;
  kioskId?: string;
  openingId?: string;
}

export function canCallerViewAuditLogs(caller: {
  role: UserRole;
  canApproveGoogleLink: boolean;
  canCreateStaff: boolean;
  canScheduleOpenings: boolean;
}): boolean {
  return (
    caller.role === 'admin' ||
    caller.role === 'owner' ||
    caller.role === 'chain_manager' ||
    caller.role === 'store_manager' ||
    caller.role === 'shop_manager' ||
    caller.canApproveGoogleLink ||
    caller.canCreateStaff ||
    caller.canScheduleOpenings
  );
}

export function canCallerViewAuditEntry(
  caller: AuditViewerContext,
  entry: AuditScopeTarget
): boolean {
  if (caller.role === 'admin' || caller.role === 'owner') {
    return true;
  }
  if (!canCallerViewAuditLogs(caller)) {
    return false;
  }
  if (entry.actorUid && entry.actorUid === caller.uid) {
    return true;
  }

  const stores = sanitizeStoreIds(caller.assignedStoreIds);
  const directKiosks = sanitizeKioskIds(caller.assignedKioskIds);
  const managedKiosks = new Set([
    ...directKiosks,
    ...(caller.managedKioskIds || []),
  ]);
  const managedOpenings = new Set(caller.managedOpeningIds || []);
  const managedStaff = new Set(caller.managedStaffIds || []);

  if (caller.role === 'chain_manager' && entry.module === 'catalog') {
    return true;
  }

  // Unscoped chain_manager sees chain-wide opening & takeaway operations
  if (
    caller.role === 'chain_manager' &&
    stores.length === 0 &&
    directKiosks.length === 0 &&
    (entry.module === 'opening' || entry.module === 'takeaway' || entry.module === 'catalog')
  ) {
    return true;
  }

  if (entry.storeId && stores.includes(entry.storeId)) {
    return true;
  }
  if (entry.kioskId && managedKiosks.has(entry.kioskId)) {
    return true;
  }
  if (entry.openingId && (managedOpenings.has(entry.openingId) || caller.canScheduleOpenings)) {
    return true;
  }
  if (entry.targetType === 'unit' && entry.targetId && stores.includes(entry.targetId)) {
    return true;
  }
  if (entry.targetType === 'user' && entry.targetId && managedStaff.has(entry.targetId)) {
    return true;
  }
  if (entry.targetType === 'dayoff' && entry.targetId && managedStaff.has(entry.targetId)) {
    return true;
  }
  if (
    entry.module === 'opening' &&
    caller.canScheduleOpenings &&
    caller.role !== 'staff'
  ) {
    return true;
  }

  return false;
}

export function resolveAuditModuleSafe(
  module: AuditLogModule | undefined,
  actionType: AuditLogActionType
): AuditLogModule {
  if (module && VALID_MODULE_SET.has(module)) return module;
  return inferAuditModuleFromAction(actionType);
}

export function normalizeRoleForDispatch(raw: unknown): UserRole {
  return normalizeUserRole(raw);
}
