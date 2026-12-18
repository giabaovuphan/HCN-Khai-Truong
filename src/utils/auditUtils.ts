import type {
  AuditLogActionType,
  AuditLogChangeItem,
  AuditLogModule,
  AuditLogTargetType,
  KioskFeedback,
  KioskFeedbackStatus,
  OpeningEvent,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
} from '../shared/types.ts';
import { unitTypeLabel } from '../lib/firestoreValidation.ts';
import { formatDisplayDate, roleLabel } from './scheduleUtils.ts';
import { feedbackStatusLabel } from './takeawayUtils.ts';

function normalizeDisplayValue(raw: unknown, emptyFallback = '(trống)'): string {
  const s = String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  if (!s) return emptyFallback;
  return s.length > 220 ? `${s.slice(0, 217)}...` : s;
}

export function createAuditChange(
  field: string,
  label: string,
  beforeRaw: unknown,
  afterRaw: unknown
): AuditLogChangeItem | null {
  const before = normalizeDisplayValue(beforeRaw);
  const after = normalizeDisplayValue(afterRaw);
  if (before === after) return null;
  return { field, label, before, after };
}

export function auditModuleLabel(module: AuditLogModule): string {
  switch (module) {
    case 'opening':
      return 'Khai Trương';
    case 'takeaway':
      return 'HRM';
    case 'catalog':
      return 'Danh mục';
    case 'config':
      return 'Cấu hình';
    default:
      return module;
  }
}

export function auditTargetTypeLabel(targetType: AuditLogTargetType): string {
  switch (targetType) {
    case 'opening':
      return 'Lịch khai trương';
    case 'assignment':
      return 'Phân công ca';
    case 'dayoff':
      return 'Lịch off';
    case 'kiosk':
      return 'Quầy Takeaway';
    case 'kiosk_shift':
      return 'Ca Takeaway';
    case 'kiosk_shift_swap':
      return 'Đổi / Thay ca';
    case 'kiosk_checklist_template':
      return 'Mẫu Checklist quầy';
    case 'kiosk_checklist_submission':
      return 'Checklist mở/đóng ca';
    case 'attendance':
      return 'Chấm công GPS';
    case 'attendance_adjustment':
      return 'Bổ sung chấm công';
    case 'overtime_request':
      return 'Đề xuất tăng ca (OT)';
    case 'salary_advance':
      return 'Ứng lương';
    case 'payroll_standard_days':
      return 'Ngày công chuẩn';
    case 'payroll_shift_rate':
      return 'Đơn giá ca';
    case 'payroll_entry':
      return 'Phụ cấp / Thưởng / Khấu trừ';
    case 'payroll_period':
      return 'Kỳ chốt lương tháng';
    case 'official_payslip':
      return 'Phiếu lương chính thức';
    case 'feedback':
      return 'Phản hồi điểm bán';
    case 'user':
      return 'Nhân sự';
    case 'staff_code_config':
      return 'Cấu hình mã nhân viên';
    case 'unit':
      return 'Đơn vị';
    case 'shift_catalog':
      return 'Ca làm việc';
    case 'job_title':
      return 'Chức danh';
    case 'leave_type':
      return 'Loại ngày nghỉ';
    case 'google_request':
      return 'Duyệt Google';
    case 'system':
      return 'Hệ thống';
    default:
      return targetType;
  }
}

export function auditActionLabel(actionType: AuditLogActionType): string {
  switch (actionType) {
    case 'opening_create':
      return 'Tạo lịch khai trương';
    case 'opening_update':
      return 'Sửa lịch khai trương';
    case 'opening_cancel':
      return 'Hủy lịch khai trương';
    case 'opening_restore':
      return 'Khôi phục lịch khai trương';
    case 'opening_delete':
      return 'Xóa lịch khai trương';
    case 'opening_remind':
      return 'Gửi nhắc xác nhận';
    case 'assignment_respond':
      return 'Phản hồi lịch làm';
    case 'dayoff_save':
      return 'Đăng ký lịch off';
    case 'dayoff_update':
      return 'Cập nhật lịch off';
    case 'dayoff_delete':
      return 'Xóa lịch off';
    case 'kiosk_create':
      return 'Tạo quầy Takeaway';
    case 'kiosk_update':
      return 'Cập nhật quầy Takeaway';
    case 'kiosk_toggle':
      return 'Đổi trạng thái quầy';
    case 'kiosk_shift_create':
      return 'Xếp ca Takeaway';
    case 'kiosk_shift_delete':
      return 'Hủy ca Takeaway';
    case 'kiosk_shift_swap_request':
      return 'Đề xuất đổi / thay ca';
    case 'kiosk_shift_swap_respond':
      return 'Đồng nghiệp phản hồi đổi ca';
    case 'kiosk_shift_swap_review':
      return 'Duyệt đổi / thay ca';
    case 'kiosk_shift_swap_cancel':
      return 'Hủy yêu cầu đổi ca';
    case 'kiosk_checklist_template_save':
      return 'Lưu mẫu Checklist quầy';
    case 'kiosk_checklist_submit':
      return 'Nộp Checklist mở/đóng ca';
    case 'kiosk_checkin':
      return 'Check-in ca Takeaway';
    case 'kiosk_checkout':
      return 'Check-out ca Takeaway';
    case 'attendance_adjust_request':
      return 'Đề xuất bổ sung chấm công';
    case 'attendance_adjust_review':
      return 'Duyệt bổ sung chấm công';
    case 'attendance_adjust_cancel':
      return 'Hủy đề xuất bổ sung công';
    case 'overtime_request':
      return 'Đề xuất tăng ca (OT)';
    case 'overtime_review':
      return 'Duyệt tăng ca (OT)';
    case 'overtime_cancel':
      return 'Hủy đề xuất tăng ca (OT)';
    case 'salary_advance_request':
      return 'Đề xuất ứng lương';
    case 'salary_advance_review':
      return 'Duyệt ứng lương';
    case 'salary_advance_disburse':
      return 'Đánh dấu đã chi ứng lương';
    case 'salary_advance_cancel':
      return 'Hủy đề xuất ứng lương';
    case 'payroll_standard_days_save':
      return 'Lưu ngày công chuẩn';
    case 'payroll_shift_rate_save':
      return 'Lưu đơn giá ca';
    case 'payroll_entry_save':
      return 'Lưu phụ cấp / khấu trừ';
    case 'payroll_entry_delete':
      return 'Xóa phụ cấp / khấu trừ';
    case 'payroll_period_close':
      return 'Chốt kỳ lương tháng';
    case 'payroll_period_reopen':
      return 'Mở khóa kỳ lương';
    case 'official_payslip_ack':
      return 'Nhân viên phản hồi phiếu lương';
    case 'official_payslip_resolve':
      return 'Xử lý sai sót phiếu lương';
    case 'feedback_create':
      return 'Gửi phản hồi điểm bán';
    case 'feedback_update':
      return 'Xử lý phản hồi điểm bán';
    case 'user_create':
      return 'Tạo nhân sự';
    case 'user_update':
      return 'Cập nhật nhân sự';
    case 'user_lock_toggle':
      return 'Khóa / Mở khóa';
    case 'user_delete':
      return 'Xóa hồ sơ';
    case 'staff_code_config':
      return 'Cấu hình mã nhân viên';
    case 'staff_code_backfill':
      return 'Cấp mã NV hàng loạt';
    case 'google_approve':
      return 'Duyệt Google';
    case 'google_dismiss':
      return 'Từ chối Google';
    case 'unit_create':
      return 'Tạo đơn vị';
    case 'unit_update':
      return 'Cập nhật đơn vị';
    case 'unit_toggle':
      return 'Đổi trạng thái đơn vị';
    case 'unit_delete':
      return 'Xóa đơn vị';
    case 'shift_catalog_create':
      return 'Tạo ca làm việc';
    case 'shift_catalog_update':
      return 'Cập nhật ca làm việc';
    case 'shift_catalog_toggle':
      return 'Đổi trạng thái ca làm việc';
    case 'shift_catalog_delete':
      return 'Xóa ca làm việc';
    case 'job_title_create':
      return 'Tạo chức danh';
    case 'job_title_update':
      return 'Cập nhật chức danh';
    case 'job_title_toggle':
      return 'Đổi trạng thái chức danh';
    case 'job_title_delete':
      return 'Xóa chức danh';
    case 'leave_type_create':
      return 'Tạo loại ngày nghỉ';
    case 'leave_type_update':
      return 'Cập nhật loại ngày nghỉ';
    case 'leave_type_toggle':
      return 'Đổi trạng thái loại ngày nghỉ';
    case 'leave_type_delete':
      return 'Xóa loại ngày nghỉ';
    case 'system_sync':
      return 'Đồng bộ hệ thống';
    case 'system_import':
      return 'Phục hồi JSON';
    default:
      return actionType;
  }
}

export function computeOpeningChanges(
  prev: OpeningEvent,
  next: {
    customerName: string;
    locationName: string;
    address: string;
    startDate: string;
    endDate: string;
    notes: string;
    picName?: string;
    assignmentSummaryBefore?: string;
    assignmentSummaryAfter?: string;
  }
): AuditLogChangeItem[] {
  const candidates: Array<AuditLogChangeItem | null> = [
    createAuditChange('customerName', 'Tên đối tác / Khách hàng', prev.customerName, next.customerName),
    createAuditChange('locationName', 'Điểm khai trương', prev.locationName, next.locationName),
    createAuditChange('address', 'Địa chỉ', prev.address, next.address),
    createAuditChange(
      'dateRange',
      'Thời gian',
      `${formatDisplayDate(prev.startDate)} – ${formatDisplayDate(prev.endDate)}`,
      `${formatDisplayDate(next.startDate)} – ${formatDisplayDate(next.endDate)}`
    ),
    createAuditChange('notes', 'Ghi chú cho nhân sự', prev.notes, next.notes),
  ];
  if (next.picName !== undefined) {
    candidates.push(
      createAuditChange('picUserId', 'Người phụ trách (PIC)', prev.picName || '', next.picName)
    );
  }
  if (
    next.assignmentSummaryBefore !== undefined &&
    next.assignmentSummaryAfter !== undefined
  ) {
    candidates.push(
      createAuditChange(
        'assignments',
        'Phân công ca',
        next.assignmentSummaryBefore,
        next.assignmentSummaryAfter
      )
    );
  }
  return candidates.filter((c): c is AuditLogChangeItem => Boolean(c));
}

export type AuditUserComparable = Omit<UserProfile, 'phone' | 'createdAt'> & {
  phone?: string;
  createdAt?: string;
};

export function computeUserChanges(
  prev: AuditUserComparable,
  patch: Partial<UserProfile>,
  storeNameMap?: Map<string, string>,
  kioskNameMap?: Map<string, string>
): AuditLogChangeItem[] {
  const candidates: Array<AuditLogChangeItem | null> = [];
  if (patch.staffCode !== undefined) {
    candidates.push(createAuditChange('staffCode', 'Mã nhân viên', prev.staffCode || '', patch.staffCode));
  }
  if (patch.internalName !== undefined) {
    candidates.push(createAuditChange('internalName', 'Họ và tên', prev.internalName, patch.internalName));
  }
  if (patch.username !== undefined) {
    candidates.push(createAuditChange('username', 'Tên đăng nhập', prev.username, patch.username));
  }
  if (patch.role !== undefined) {
    candidates.push(
      createAuditChange('role', 'Vai trò', roleLabel(prev.role), roleLabel(patch.role))
    );
  }
  if (patch.isActive !== undefined) {
    candidates.push(
      createAuditChange(
        'isActive',
        'Trạng thái tài khoản',
        prev.isActive ? 'Đang hoạt động' : 'Đã khóa',
        patch.isActive ? 'Đang hoạt động' : 'Đã khóa'
      )
    );
  }
  if (patch.department !== undefined) {
    candidates.push(createAuditChange('department', 'Bộ phận', prev.department, patch.department));
  }
  if (patch.jobTitleName !== undefined) {
    candidates.push(
      createAuditChange('jobTitleName', 'Chức danh', prev.jobTitleName || '', patch.jobTitleName)
    );
  }
  if (patch.phone !== undefined) {
    candidates.push(createAuditChange('phone', 'Số điện thoại', prev.phone, patch.phone));
  }
  if (patch.canScheduleOpenings !== undefined) {
    candidates.push(
      createAuditChange(
        'canScheduleOpenings',
        'Quyền tạo/sửa lịch Khai Trương',
        prev.canScheduleOpenings ? 'Bật' : 'Tắt',
        patch.canScheduleOpenings ? 'Bật' : 'Tắt'
      )
    );
  }
  if (patch.canGoOpening !== undefined) {
    candidates.push(
      createAuditChange(
        'canGoOpening',
        'Tham gia đi khai trương',
        prev.canGoOpening !== false ? 'Có' : 'Không',
        patch.canGoOpening ? 'Có' : 'Không'
      )
    );
  }
  if (patch.canViewCatalogs !== undefined) {
    candidates.push(
      createAuditChange(
        'canViewCatalogs',
        'Quyền xem Danh mục',
        prev.canViewCatalogs ? 'Bật' : 'Tắt',
        patch.canViewCatalogs ? 'Bật' : 'Tắt'
      )
    );
  }
  if (patch.allowedWorkspaces !== undefined) {
    const fmt = (ws?: string[]) =>
      (ws || []).map((w) => (w === 'takeaway' ? 'HRM' : 'Khai Trương')).join(', ');
    candidates.push(
      createAuditChange(
        'allowedWorkspaces',
        'Phân hệ truy cập',
        fmt(prev.allowedWorkspaces),
        fmt(patch.allowedWorkspaces)
      )
    );
  }
  if (patch.assignedStoreIds !== undefined) {
    const fmtStores = (ids?: string[]) =>
      (ids || []).map((id) => storeNameMap?.get(id) || id).join(', ');
    candidates.push(
      createAuditChange(
        'assignedStoreIds',
        'Cửa hàng phụ trách',
        fmtStores(prev.assignedStoreIds),
        fmtStores(patch.assignedStoreIds)
      )
    );
  }
  if (patch.assignedKioskIds !== undefined) {
    const fmtKiosks = (ids?: string[]) =>
      (ids || []).map((id) => kioskNameMap?.get(id) || id).join(', ');
    candidates.push(
      createAuditChange(
        'assignedKioskIds',
        'Quầy phụ trách',
        fmtKiosks(prev.assignedKioskIds),
        fmtKiosks(patch.assignedKioskIds)
      )
    );
  }
  if (patch.linkedEmail !== undefined) {
    candidates.push(createAuditChange('linkedEmail', 'Email Google', prev.linkedEmail, patch.linkedEmail));
  }
  return candidates.filter((c): c is AuditLogChangeItem => Boolean(c));
}

export function computeUnitChanges(
  prev: TakeawayStore,
  next: {
    code: string;
    name: string;
    unitType?: TakeawayStore['unitType'];
    address: string;
    notes: string;
    isActive: boolean;
  }
): AuditLogChangeItem[] {
  return [
    createAuditChange('code', 'Mã đơn vị', prev.code, next.code),
    createAuditChange('name', 'Tên đơn vị', prev.name, next.name),
    createAuditChange(
      'unitType',
      'Loại đơn vị',
      unitTypeLabel(prev.unitType),
      unitTypeLabel(next.unitType)
    ),
    createAuditChange('address', 'Địa chỉ', prev.address, next.address),
    createAuditChange('notes', 'Ghi chú', prev.notes, next.notes),
    createAuditChange(
      'isActive',
      'Trạng thái',
      prev.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
      next.isActive ? 'Đang hoạt động' : 'Tạm ngưng'
    ),
  ].filter((c): c is AuditLogChangeItem => Boolean(c));
}

export function computeKioskChanges(
  prev: TakeawayKiosk,
  next: {
    storeId?: string;
    code: string;
    name: string;
    address: string;
    radiusMeters: number;
    checkInNotice: string;
    shiftTemplates: TakeawayKiosk['shiftTemplates'];
    isActive: boolean;
  },
  storeNameMap?: Map<string, string>
): AuditLogChangeItem[] {
  const fmtStore = (id?: string) => (id ? storeNameMap?.get(id) || id : '');
  const fmtTemplates = (list: TakeawayKiosk['shiftTemplates']) =>
    list.map((t) => `${t.name} (${t.startTime}-${t.endTime})`).join(', ');

  return [
    createAuditChange('code', 'Mã quầy', prev.code, next.code),
    createAuditChange('name', 'Tên quầy', prev.name, next.name),
    createAuditChange('storeId', 'Thuộc Cửa hàng', fmtStore(prev.storeId), fmtStore(next.storeId)),
    createAuditChange('address', 'Địa chỉ', prev.address, next.address),
    createAuditChange('radiusMeters', 'Bán kính GPS', `${prev.radiusMeters}m`, `${next.radiusMeters}m`),
    createAuditChange('checkInNotice', 'Lưu ý Check-in', prev.checkInNotice, next.checkInNotice),
    createAuditChange(
      'shiftTemplates',
      'Khung ca mẫu',
      fmtTemplates(prev.shiftTemplates),
      fmtTemplates(next.shiftTemplates)
    ),
    createAuditChange(
      'isActive',
      'Trạng thái quầy',
      prev.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
      next.isActive ? 'Đang hoạt động' : 'Tạm ngưng'
    ),
  ].filter((c): c is AuditLogChangeItem => Boolean(c));
}

export function computeFeedbackChanges(
  prev: KioskFeedback,
  nextStatus: KioskFeedbackStatus,
  nextResolutionNote: string
): AuditLogChangeItem[] {
  return [
    createAuditChange(
      'status',
      'Trạng thái xử lý',
      feedbackStatusLabel(prev.status),
      feedbackStatusLabel(nextStatus)
    ),
    createAuditChange(
      'resolutionNote',
      'Ghi chú xử lý',
      prev.resolutionNote,
      nextResolutionNote
    ),
  ].filter((c): c is AuditLogChangeItem => Boolean(c));
}
