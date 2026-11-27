import type { ConfirmationStatus, NotificationType, OpeningStatus, UserRole, WorkSession } from '../shared/types';

export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const USERNAME_REGEX = /^[a-z0-9._-]+$/;
export const DATE_YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const VALID_ROLES: UserRole[] = ['admin', 'manager', 'staff'];
export const VALID_SESSIONS: WorkSession[] = ['morning', 'afternoon', 'evening', 'full_day'];
export const VALID_CONFIRMATIONS: ConfirmationStatus[] = ['pending', 'confirmed', 'busy'];
export const VALID_OPENING_STATUSES: OpeningStatus[] = ['active', 'cancelled'];
export const VALID_NOTIFICATION_TYPES: NotificationType[] = [
  'assigned',
  'updated',
  'cancelled',
  'confirmation_requested',
  'staff_response',
];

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

export function clampCoord(raw: unknown, min: number, max: number): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  if (Number.isNaN(num) || !Number.isFinite(num)) return null;
  if (num < min || num > max) return null;
  return Number(num.toFixed(6));
}

export function boundTeamUids(uids: string[]): string[] {
  const clean = Array.from(
    new Set(uids.map((u) => String(u || '').trim()).filter((u) => u.length > 0 && ID_REGEX.test(u)))
  );
  return clean.slice(0, 100);
}

export { sanitizeSafeHttpUrl } from './securityUtils';

export interface UserAccessSyncPlan {
  syncMemberDoc: boolean;
  adminGrantAction: 'none' | 'create_if_missing' | 'delete';
}

export function resolveUserAccessSyncPlan(params: {
  linkedUid: string;
  actorUid: string;
  previousRole: UserRole;
  nextRole: UserRole;
  previousIsActive: boolean;
  nextIsActive: boolean;
}): UserAccessSyncPlan {
  const uid = params.linkedUid.trim();
  if (!uid) {
    return { syncMemberDoc: false, adminGrantAction: 'none' };
  }

  const roleChanged = params.previousRole !== params.nextRole;
  const activeChanged = params.previousIsActive !== params.nextIsActive;
  const syncMemberDoc = roleChanged || activeChanged;

  let adminGrantAction: UserAccessSyncPlan['adminGrantAction'] = 'none';
  if (params.nextRole === 'admin' && params.previousRole !== 'admin') {
    adminGrantAction = 'create_if_missing';
  } else if (
    params.nextRole !== 'admin' &&
    params.previousRole === 'admin' &&
    uid !== params.actorUid
  ) {
    adminGrantAction = 'delete';
  }

  return { syncMemberDoc, adminGrantAction };
}

export function resolveDayOffTeamUids(params: {
  staffProfiles: Array<{ id: string; role: UserRole; isActive: boolean; linkedUid?: string }>;
  targetUserId: string;
  actorUid?: string;
}): string[] {
  const managerOrAdminUids = params.staffProfiles
    .filter(
      (p) =>
        p.isActive &&
        Boolean(p.linkedUid) &&
        (p.role === 'admin' || p.role === 'manager')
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

