import {
  canActorManageUnitScope,
  canManagePayrollConfigRole,
  normalizePayrollPeriodStoreId,
} from '../lib/firestoreValidation.ts';
import type {
  AppNotification,
  KioskFeedback,
  OfficialPayslip,
  PayslipStaffAckStatus,
  TakeawayKiosk,
  TakeawayStore,
  UserRole,
} from '../shared/types.ts';
import { canUserManageKiosk } from './takeawayUtils.ts';

export type TakeawayAttendanceTriggerKind =
  | 'default'
  | 'adjustment_queue'
  | 'overtime_queue'
  | 'supplemental_scheduled'
  | 'supplemental_unscheduled'
  | 'monthly_punctuality'
  | 'shift_swap';

export interface TakeawayAttendanceTrigger {
  kind: TakeawayAttendanceTriggerKind;
  monthYM?: string;
  nonce: number;
}

export interface SalaryAdvanceTrigger {
  kind: 'default' | 'pending_queue' | 'create';
  nonce: number;
}

export interface FeedbackViewTrigger {
  kind: 'default' | 'unresolved';
  kioskId?: string;
  nonce: number;
}

export interface PayrollEstimateTrigger {
  storeFilter?: string;
  monthYM?: string;
  ackFilter?: 'all' | PayslipStaffAckStatus;
  nonce: number;
}

export interface MySalaryTrigger {
  monthYM?: string;
  focusOfficial?: boolean;
  nonce: number;
}

export interface ScopedCounterSummary {
  count: number;
  latestMonthYM?: string;
}

/**
 * Đếm số Phản hồi điểm bán đang mở / đang xử lý trong phạm vi quầy & cửa hàng
 * mà Quản lý hiện tại phụ trách. Nhân viên thuần không hiển thị badge hàng chờ duyệt.
 */
export function countPendingScopedFeedbacks(params: {
  canManageAssignedKiosks: boolean;
  actorRole: UserRole;
  assignedKioskIds?: string[];
  assignedStoreIds?: string[];
  feedbacks: KioskFeedback[];
  kiosks: TakeawayKiosk[];
}): number {
  if (!params.canManageAssignedKiosks) return 0;
  const kioskMap = new Map(params.kiosks.map((k) => [k.id, k]));
  let total = 0;
  for (const fb of params.feedbacks) {
    if (fb.status !== 'open' && fb.status !== 'in_progress') continue;
    const kiosk = kioskMap.get(fb.kioskId);
    const allowed = canUserManageKiosk(
      params.actorRole,
      params.assignedKioskIds || [],
      fb.kioskId,
      params.assignedStoreIds || [],
      kiosk?.storeId
    );
    if (allowed) total += 1;
  }
  return total;
}

/**
 * Đếm số Phiếu lương chính thức đang khóa chờ chính nhân viên hiện tại Xác nhận.
 * Trả kèm tháng mới nhất để bấm vào tự nhảy đúng kỳ cần xác nhận.
 */
export function countUnconfirmedOfficialPayslips(params: {
  userId: string;
  userUid?: string;
  officialPayslips: OfficialPayslip[];
}): ScopedCounterSummary {
  let count = 0;
  let latestMonthYM: string | undefined;
  for (const p of params.officialPayslips) {
    if (p.periodStatus !== 'locked' || p.staffAckStatus !== 'pending') continue;
    const isMine =
      p.userId === params.userId || (Boolean(params.userUid) && p.userUid === params.userUid);
    if (!isMine) continue;
    count += 1;
    if (!latestMonthYM || p.targetMonth > latestMonthYM) {
      latestMonthYM = p.targetMonth;
    }
  }
  return { count, latestMonthYM };
}

/**
 * Đếm số Phiếu lương chính thức đang khóa nhưng bị nhân viên Báo sai sót
 * trong phạm vi cửa hàng Quản lý / Admin / Owner phụ trách.
 */
export function countDisputedOfficialPayslips(params: {
  canManagePayrollConfig: boolean;
  actorRole: UserRole;
  actorAssignedStoreIds?: string[];
  actorAssignedKioskIds?: string[];
  stores: TakeawayStore[];
  officialPayslips: OfficialPayslip[];
}): ScopedCounterSummary {
  if (!params.canManagePayrollConfig || !canManagePayrollConfigRole(params.actorRole)) {
    return { count: 0 };
  }

  const scopedStoreIds = new Set<string>();
  for (const s of params.stores) {
    if (!s.isActive) continue;
    if (
      canActorManageUnitScope({
        actorRole: params.actorRole,
        actorAssignedStoreIds: params.actorAssignedStoreIds,
        actorAssignedKioskIds: params.actorAssignedKioskIds,
        storeId: s.id,
      })
    ) {
      scopedStoreIds.add(s.id);
    }
  }

  if (
    params.actorRole === 'admin' ||
    params.actorRole === 'owner' ||
    (params.actorRole === 'chain_manager' && (params.actorAssignedStoreIds || []).length === 0)
  ) {
    scopedStoreIds.add('unassigned');
  }

  let count = 0;
  let latestMonthYM: string | undefined;
  for (const p of params.officialPayslips) {
    if (p.periodStatus !== 'locked' || p.staffAckStatus !== 'disputed') continue;
    const pStore = normalizePayrollPeriodStoreId(p.storeId);
    if (!scopedStoreIds.has(pStore)) continue;
    count += 1;
    if (!latestMonthYM || p.targetMonth > latestMonthYM) {
      latestMonthYM = p.targetMonth;
    }
  }
  return { count, latestMonthYM };
}

export type NotificationTakeawayRoute =
  | {
      target: 'attendance';
      mode: TakeawayAttendanceTriggerKind;
      label: string;
    }
  | {
      target: 'salary';
      mode: SalaryAdvanceTrigger['kind'];
      label: string;
    }
  | {
      target: 'feedback';
      mode: FeedbackViewTrigger['kind'];
      kioskId?: string;
      label: string;
    };

/**
 * Chuẩn hóa đích đến chính xác cho từng loại thông báo thuộc phân hệ HRM / Chấm công / Ứng lương.
 */
export function resolveNotificationTakeawayRoute(
  notif: Pick<AppNotification, 'type' | 'kioskId'>
): NotificationTakeawayRoute | null {
  switch (notif.type) {
    case 'kiosk_feedback':
      return {
        target: 'feedback',
        mode: 'unresolved',
        kioskId: notif.kioskId || undefined,
        label: 'Xem sự cố điểm bán',
      };
    case 'kiosk_shift_swap_request':
    case 'kiosk_shift_swap_response':
    case 'kiosk_shift_swap_result':
      return {
        target: 'attendance',
        mode: 'shift_swap',
        label: 'Mở Đổi / Thay ca',
      };
    case 'attendance_adjustment_request':
      return {
        target: 'attendance',
        mode: 'adjustment_queue',
        label: 'Duyệt bổ sung công',
      };
    case 'overtime_request':
      return {
        target: 'attendance',
        mode: 'overtime_queue',
        label: 'Duyệt tăng ca (OT)',
      };
    case 'overtime_result':
      return {
        target: 'attendance',
        mode: 'overtime_queue',
        label: 'Xem tăng ca (OT)',
      };
    case 'attendance_adjustment_result':
    case 'kiosk_shift_assigned':
      return {
        target: 'attendance',
        mode: 'default',
        label: notif.type === 'kiosk_shift_assigned' ? 'Xem lịch ca' : 'Xem chấm công',
      };
    case 'salary_advance_request':
      return {
        target: 'salary',
        mode: 'pending_queue',
        label: 'Duyệt ứng lương',
      };
    case 'salary_advance_result':
      return {
        target: 'salary',
        mode: 'default',
        label: 'Mở Ứng lương',
      };
    default:
      if (notif.kioskId) {
        return {
          target: 'attendance',
          mode: 'default',
          label: 'Mở HRM',
        };
      }
      return null;
  }
}

/**
 * Trích xuất chuỗi YYYY-MM từ nội dung/tiêu đề thông báo (hỗ trợ cả YYYY-MM và MM/YYYY).
 */
export function extractYearMonthFromNotificationText(
  title?: string,
  message?: string
): string | undefined {
  const combined = `${title || ''} ${message || ''}`;
  const isoMatch = combined.match(/\b(20\d{2})-(0[1-9]|1[0-2])\b/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}`;
  }
  const vnMatch = combined.match(/\b(0?[1-9]|1[0-2])\/(20\d{2})\b/);
  if (vnMatch) {
    return `${vnMatch[2]}-${String(Number(vnMatch[1])).padStart(2, '0')}`;
  }
  return undefined;
}

export type PendingQueueDestination =
  | 'attendance_adjustment_queue'
  | 'salary_pending_queue'
  | 'attendance_shift_swap'
  | 'feedback_unresolved'
  | 'payroll_disputed'
  | 'tasks';

/**
 * Quyết định hàng chờ ưu tiên khi người dùng bấm nút "Yêu cầu chờ duyệt" trên Thanh bên / Trang chủ.
 */
export function resolveSidebarPendingRoute(params: {
  attendancePendingCount: number;
  salaryPendingCount: number;
  shiftSwapPendingCount: number;
  feedbackPendingCount: number;
  disputedPayslipCount: number;
  canAccessTakeaway: boolean;
  canManagePayrollConfig: boolean;
  canApproveAdjustments: boolean;
  canApproveSalaryAdvances: boolean;
}): PendingQueueDestination {
  if (params.attendancePendingCount > 0 && params.canAccessTakeaway) {
    return 'attendance_adjustment_queue';
  }
  if (params.salaryPendingCount > 0 && params.canAccessTakeaway) {
    return 'salary_pending_queue';
  }
  if (params.shiftSwapPendingCount > 0 && params.canAccessTakeaway) {
    return 'attendance_shift_swap';
  }
  if (params.feedbackPendingCount > 0 && params.canAccessTakeaway) {
    return 'feedback_unresolved';
  }
  if (params.disputedPayslipCount > 0 && params.canManagePayrollConfig) {
    return 'payroll_disputed';
  }
  if (params.canAccessTakeaway && params.canApproveAdjustments) {
    return 'attendance_adjustment_queue';
  }
  if (params.canAccessTakeaway && params.canApproveSalaryAdvances) {
    return 'salary_pending_queue';
  }
  if (params.canManagePayrollConfig) {
    return 'payroll_disputed';
  }
  return 'tasks';
}
