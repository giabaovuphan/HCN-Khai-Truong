export type UserRole =
  | 'admin'
  | 'owner'
  | 'chain_manager'
  | 'store_manager'
  | 'shop_manager'
  | 'staff';

/** Legacy role strings stored in older Firestore docs before v3.0.0 */
export type LegacyUserRole = UserRole | 'manager';

export type AppModuleId = 'opening' | 'takeaway';

export type AppWorkspace = AppModuleId;

export type TopWorkspace = AppModuleId | 'catalog' | 'config';

export type CatalogSectionId = 'units' | 'shifts' | 'job_titles' | 'leave_types';

export type UnitType = 'store' | 'shop' | 'department';

export type AuditLogModule = 'opening' | 'takeaway' | 'catalog' | 'config';

export type AuditLogTargetType =
  | 'opening'
  | 'assignment'
  | 'dayoff'
  | 'kiosk'
  | 'kiosk_shift'
  | 'kiosk_shift_swap'
  | 'kiosk_checklist_template'
  | 'kiosk_checklist_submission'
  | 'attendance'
  | 'opening_attendance'
  | 'attendance_adjustment'
  | 'overtime_request'
  | 'salary_advance'
  | 'payroll_standard_days'
  | 'payroll_shift_rate'
  | 'payroll_entry'
  | 'payroll_period'
  | 'official_payslip'
  | 'feedback'
  | 'user'
  | 'staff_code_config'
  | 'unit'
  | 'shift_catalog'
  | 'job_title'
  | 'leave_type'
  | 'google_request'
  | 'chat_conversation'
  | 'chat_broadcast'
  | 'system';

export type AuditLogActionType =
  | 'opening_create'
  | 'opening_update'
  | 'opening_cancel'
  | 'opening_restore'
  | 'opening_delete'
  | 'opening_remind'
  | 'assignment_respond'
  | 'dayoff_save'
  | 'dayoff_update'
  | 'dayoff_delete'
  | 'kiosk_create'
  | 'kiosk_update'
  | 'kiosk_toggle'
  | 'kiosk_shift_create'
  | 'kiosk_shift_delete'
  | 'kiosk_shift_swap_request'
  | 'kiosk_shift_swap_respond'
  | 'kiosk_shift_swap_review'
  | 'kiosk_shift_swap_cancel'
  | 'kiosk_checklist_template_save'
  | 'kiosk_checklist_submit'
  | 'kiosk_checkin'
  | 'kiosk_checkout'
  | 'opening_checkin'
  | 'opening_checkout'
  | 'attendance_manual_create'
  | 'attendance_manual_update'
  | 'attendance_manual_delete'
  | 'attendance_adjust_request'
  | 'attendance_adjust_review'
  | 'attendance_adjust_cancel'
  | 'overtime_request'
  | 'overtime_review'
  | 'overtime_cancel'
  | 'salary_advance_request'
  | 'salary_advance_review'
  | 'salary_advance_disburse'
  | 'salary_advance_cancel'
  | 'payroll_standard_days_save'
  | 'payroll_shift_rate_save'
  | 'payroll_entry_save'
  | 'payroll_entry_delete'
  | 'payroll_period_close'
  | 'payroll_period_reopen'
  | 'official_payslip_ack'
  | 'official_payslip_resolve'
  | 'feedback_create'
  | 'feedback_update'
  | 'user_create'
  | 'user_update'
  | 'user_lock_toggle'
  | 'user_delete'
  | 'profile_self_update'
  | 'staff_code_config'
  | 'staff_code_backfill'
  | 'google_approve'
  | 'google_dismiss'
  | 'unit_create'
  | 'unit_update'
  | 'unit_toggle'
  | 'unit_delete'
  | 'shift_catalog_create'
  | 'shift_catalog_update'
  | 'shift_catalog_toggle'
  | 'shift_catalog_delete'
  | 'job_title_create'
  | 'job_title_update'
  | 'job_title_toggle'
  | 'job_title_delete'
  | 'leave_type_create'
  | 'leave_type_update'
  | 'leave_type_toggle'
  | 'leave_type_delete'
  | 'chat_group_create'
  | 'chat_group_update'
  | 'chat_broadcast_create'
  | 'chat_message_pin'
  | 'chat_message_delete'
  | 'system_sync'
  | 'system_import';

export interface AuditLogChangeItem {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorUserId: string;
  actorName: string;
  actorRole: UserRole;
  module: AuditLogModule;
  actionType: AuditLogActionType;
  targetType: AuditLogTargetType;
  targetId: string;
  targetLabel: string;
  storeId?: string;
  kioskId?: string;
  openingId?: string;
  changes?: AuditLogChangeItem[];
  summary: string;
  createdAt: string;
}

export type AuditLogTimeframePreset = '90d' | '180d' | '365d' | 'all';

export interface AuditLogsFetchResult {
  logs: AuditLogEntry[];
  hasMore: boolean;
  nextBefore: string | null;
}

export type WorkSession = 'morning' | 'afternoon' | 'evening' | 'full_day';

export type ConfirmationStatus = 'pending' | 'confirmed' | 'busy';

export type OpeningStatus = 'active' | 'cancelled';

export type NotificationType =
  | 'assigned'
  | 'updated'
  | 'cancelled'
  | 'confirmation_requested'
  | 'staff_response'
  | 'kiosk_shift_assigned'
  | 'kiosk_shift_swap_request'
  | 'kiosk_shift_swap_response'
  | 'kiosk_shift_swap_result'
  | 'kiosk_feedback'
  | 'attendance_adjustment_request'
  | 'attendance_adjustment_result'
  | 'overtime_request'
  | 'overtime_result'
  | 'salary_advance_request'
  | 'salary_advance_result'
  | 'payroll_period_closed'
  | 'official_payslip_disputed'
  | 'official_payslip_resolved';

export interface RespondAssignmentOptions {
  workDates?: string[];
  assignmentIds?: string[];
  acknowledgeNoteOnly?: boolean;
}

export type StaffCodeSeparator = '-' | '_' | '';

export interface StaffCodeConfig {
  id: string;
  enabled: boolean;
  prefix: string;
  separator: StaffCodeSeparator;
  padLength: number;
  nextSequence: number;
  updatedAt: string;
  updatedByUid?: string;
}

export interface StaffCodeConfigInput {
  enabled: boolean;
  prefix: string;
  separator: StaffCodeSeparator;
  padLength: number;
  nextSequence: number;
}

export type StaffStatusFilter = 'all' | 'active' | 'locked' | 'unlinked';

export type StaffSortOption =
  | 'default'
  | 'code_asc'
  | 'code_desc'
  | 'name_asc'
  | 'name_desc'
  | 'newest';

export interface UserProfile {
  id: string;
  staffCode?: string;
  internalName: string;
  username: string;
  role: UserRole;
  canScheduleOpenings?: boolean;
  canGoOpening?: boolean;
  canViewCatalogs?: boolean;
  allowedWorkspaces?: AppModuleId[];
  defaultWorkspace?: AppModuleId;
  storeId?: string;
  assignedStoreIds?: string[];
  assignedKioskIds?: string[];
  createdByUid?: string;
  directManagerId?: string;
  directManagerUid?: string;
  phone: string;
  birthDate?: string; // YYYY-MM-DD
  bio?: string;
  avatarDataUrl?: string;
  department: string;
  jobTitleId?: string;
  jobTitleName?: string;
  isActive: boolean;
  createdAt: string;
  linkedUid?: string;
  linkedEmail?: string;
}

export interface SessionCapabilities {
  isActive: boolean;
  role: UserRole;
  canManageSchedule: boolean;
  canScheduleOpenings: boolean;
  canEditGoOpening?: boolean;
  canCreateStaff?: boolean;
  canApproveGoogleLink?: boolean;
  canManageTakeawayChain: boolean;
  canManageAssignedKiosks: boolean;
  assignedStoreIds?: string[];
  assignedKioskIds: string[];
  canManageUsers: boolean;
  canAccessConfigTab?: boolean;
  canViewCatalogs?: boolean;
  canManageCatalogs?: boolean;
  allowedWorkspaces?: AppModuleId[];
  defaultWorkspace?: AppModuleId;
  isBootstrapSession: boolean;
  staffId: string | null;
}

export interface AdminRoleSimulationConfig {
  role: UserRole;
  assignedStoreIds: string[];
  assignedKioskIds: string[];
  allowedWorkspaces: AppModuleId[];
  defaultWorkspace?: AppModuleId;
  canScheduleOpenings: boolean;
  canViewCatalogs?: boolean;
}

export interface JoinRequestItem {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  note?: string;
  status: 'pending' | 'linked';
  createdAt: string;
}

export interface OpeningEvent {
  id: string;
  customerName: string;
  locationName: string;
  address: string;
  lat: number | null;
  lng: number | null;
  mapsUrl: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  notes: string;
  notesRevision?: number;
  picUserId?: string;
  picName?: string;
  status: OpeningStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Assignment {
  id: string;
  openingId: string;
  userId: string;
  workDate: string; // YYYY-MM-DD
  session: WorkSession;
  confirmationStatus: ConfirmationStatus;
  busyNote: string;
  noteConfirmedRevision?: number;
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  recipientUserId: string;
  actorUserId: string | null;
  openingId: string | null;
  kioskId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  requiresConfirmation: boolean;
  isRead: boolean;
  createdAt: string;
}

export interface StaffDayOff {
  id: string;
  userId: string;
  workDate: string; // YYYY-MM-DD
  session: WorkSession;
  leaveTypeId?: string;
  leaveTypeName?: string;
  reason: string;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface TakeawayStore {
  id: string;
  code: string;
  name: string;
  unitType?: UnitType;
  address: string;
  lat?: number | null;
  lng?: number | null;
  mapsUrl?: string;
  radiusMeters?: number;
  checkInNotice?: string;
  shiftTemplates?: TakeawayShiftTemplate[];
  qrToken?: string;
  qrRotatedAt?: string;
  requireQrCheckIn?: boolean;
  notes: string;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface TakeawayStorePayloadInput {
  code: string;
  name: string;
  unitType?: UnitType;
  address: string;
  lat?: number | null;
  lng?: number | null;
  mapsUrl?: string;
  radiusMeters?: number;
  checkInNotice?: string;
  shiftTemplates?: TakeawayShiftTemplate[];
  qrToken?: string;
  qrRotatedAt?: string;
  requireQrCheckIn?: boolean;
  notes: string;
  isActive: boolean;
}

export interface ShiftCatalogItem {
  id: string;
  code: string;
  name: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  earlyCheckInMinutes: number;
  lateGraceMinutes: number;
  notes: string;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShiftCatalogPayloadInput {
  code: string;
  name: string;
  startTime: string;
  endTime: string;
  earlyCheckInMinutes: number;
  lateGraceMinutes: number;
  notes: string;
  isActive: boolean;
}

export interface JobTitleItem {
  id: string;
  code: string;
  name: string;
  notes: string;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface JobTitlePayloadInput {
  code: string;
  name: string;
  notes: string;
  isActive: boolean;
}

export interface LeaveTypeItem {
  id: string;
  code: string;
  name: string;
  isPaid: boolean;
  notes: string;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface LeaveTypePayloadInput {
  code: string;
  name: string;
  isPaid: boolean;
  notes: string;
  isActive: boolean;
}

export interface TakeawayShiftTemplate {
  id: string;
  name: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  earlyCheckInMinutes: number;
  lateGraceMinutes: number;
  minStaff?: number; // minimum headcount per shift (default 1)
}

export type WorkLocationKind = 'kiosk' | 'store' | 'shop';

export interface TakeawayKiosk {
  id: string;
  storeId?: string;
  locationKind?: WorkLocationKind;
  code: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  mapsUrl: string;
  radiusMeters: number;
  checkInNotice: string;
  shiftTemplates: TakeawayShiftTemplate[];
  qrToken?: string;
  qrRotatedAt?: string;
  requireQrCheckIn?: boolean;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface TakeawayKioskPayloadInput {
  storeId?: string;
  code: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  mapsUrl: string;
  radiusMeters: number;
  checkInNotice: string;
  shiftTemplates: TakeawayShiftTemplate[];
  qrToken?: string;
  qrRotatedAt?: string;
  requireQrCheckIn?: boolean;
  isActive: boolean;
}

export type KioskShiftStatus = 'scheduled' | 'cancelled';

export interface KioskShift {
  id: string;
  kioskId: string;
  storeId?: string;
  userId: string;
  workDate: string; // YYYY-MM-DD
  shiftTemplateId: string;
  shiftName: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  earlyCheckInMinutes: number;
  lateGraceMinutes: number;
  status: KioskShiftStatus;
  notes: string;
  sourceType?: 'scheduled' | 'supplemental_request' | 'manual_manager';
  adjustmentRequestId?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface KioskShiftPayloadInput {
  kioskId: string;
  userIds: string[];
  workDates: string[];
  shiftTemplateId: string;
  notes: string;
}

export type WeeklyCloneSkippedReason =
  | 'day_off'
  | 'duplicate_shift'
  | 'inactive_user'
  | 'no_permission'
  | 'missing_template'
  | 'inactive_kiosk';

export interface WeeklyCloneShiftsInput {
  sourceStartYMD: string;
  targetStartYMD: string;
  kioskIds: string[];
  skipDayOffUsers: boolean;
  copyNotes: boolean;
}

export interface WeeklyCloneSkippedItem {
  userId: string;
  userName: string;
  kioskId: string;
  kioskName: string;
  sourceWorkDate: string;
  targetWorkDate: string;
  shiftName: string;
  reason: WeeklyCloneSkippedReason;
  detail: string;
}

export interface WeeklyCloneShiftsResult {
  sourceCount: number;
  createdCount: number;
  skippedCount: number;
  notifiedUsersCount: number;
  pushSentCount: number;
  skippedCounts: Record<WeeklyCloneSkippedReason, number>;
  skippedItems: WeeklyCloneSkippedItem[];
}

export type AttendanceCheckStatus =
  | 'early'
  | 'on_time'
  | 'late'
  | 'completed'
  | 'early_checkout';

export type AttendanceVerificationMethod =
  | 'qr_gps'
  | 'qr_selfie'
  | 'gps_selfie'
  | 'manual_fallback';

export interface KioskAttendance {
  id: string;
  shiftId: string;
  kioskId: string;
  storeId?: string;
  userId: string;
  workDate: string; // YYYY-MM-DD
  shiftName: string;
  expectedStartTime: string; // HH:mm
  expectedEndTime: string; // HH:mm
  checkInAt: string | null; // ISO timestamp
  checkInLat: number | null;
  checkInLng: number | null;
  checkInDistanceMeters: number | null;
  checkInGpsWarning: boolean;
  checkInStatus: 'early' | 'on_time' | 'late' | null;
  checkInNote: string;
  checkInVerificationMethod?: AttendanceVerificationMethod | null;
  checkInQrMatched?: boolean;
  checkInPhotoDataUrl?: string;
  noticeAcknowledged: boolean;
  checkOutAt: string | null; // ISO timestamp
  checkOutLat: number | null;
  checkOutLng: number | null;
  checkOutDistanceMeters: number | null;
  checkOutGpsWarning: boolean;
  checkOutStatus: 'completed' | 'early_checkout' | null;
  checkOutNote: string;
  checkOutVerificationMethod?: AttendanceVerificationMethod | null;
  checkOutQrMatched?: boolean;
  checkOutPhotoDataUrl?: string;
  sourceType?: 'kiosk_qr_gps' | 'supplemental_request' | 'manual_manager';
  adjustmentRequestId?: string;
  editedByUserId?: string;
  editedByUid?: string;
  editedByName?: string;
  manualEditNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OpeningAttendance {
  id: string;
  openingId: string;
  assignmentId: string;
  userId: string;
  userUid: string;
  userName?: string;
  storeId: string;
  workDate: string; // YYYY-MM-DD
  session: WorkSession;
  shiftName: string;
  expectedStartTime: string; // HH:mm
  expectedEndTime: string; // HH:mm
  checkInAt: string | null; // ISO timestamp
  checkInLat: number | null;
  checkInLng: number | null;
  checkInDistanceMeters: number | null;
  checkInGpsWarning: boolean;
  checkInStatus: 'early' | 'on_time' | 'late' | null;
  checkInNote: string;
  checkOutAt: string | null; // ISO timestamp
  checkOutLat: number | null;
  checkOutLng: number | null;
  checkOutDistanceMeters: number | null;
  checkOutGpsWarning: boolean;
  checkOutStatus: 'completed' | 'early_checkout' | null;
  checkOutNote: string;
  gpsMode?: 'checked' | 'no_coords';
  sourceType?: 'opening_gps' | 'supplemental_request' | 'manual_manager';
  adjustmentRequestId?: string;
  editedByUserId?: string;
  editedByUid?: string;
  editedByName?: string;
  manualEditNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface KioskAttendanceManualCreateInput {
  userId: string;
  kioskId: string;
  workDate: string; // YYYY-MM-DD
  shiftId?: string; // If omitted/empty, creates an ad-hoc manual_manager KioskShift + KioskAttendance atomically
  shiftName: string;
  expectedStartTime: string; // HH:mm
  expectedEndTime: string; // HH:mm
  checkInTime: string; // HH:mm (required)
  checkOutTime: string; // HH:mm or ''
  checkInStatus?: 'early' | 'on_time' | 'late';
  checkOutStatus?: 'completed' | 'early_checkout' | null;
  note: string;
}

export interface KioskAttendanceManualUpdateInput {
  attendanceId: string;
  checkInTime: string; // HH:mm
  checkOutTime: string; // HH:mm or ''
  checkInStatus?: 'early' | 'on_time' | 'late';
  checkOutStatus?: 'completed' | 'early_checkout' | null;
  note: string;
}

export interface KioskAttendanceManualDeleteInput {
  attendanceId: string;
  reason?: string;
  cancelManualShiftIfCreated?: boolean;
}

export type PayrollSalaryUnitType = 'per_shift' | 'per_hour';

export interface PayrollShiftRateSlot {
  slotIndex: number;
  shiftCatalogId?: string;
  shiftName: string;
  unitType: PayrollSalaryUnitType;
  amount: number;
}

export interface PayrollStandardDaysConfig {
  id: string; // e.g. global_2026 or <storeId>_2026
  scopeKey: string; // 'global' or storeId
  year: number;
  months: Record<string, number>; // "01".."12" -> standard working days
  updatedByUserId: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffPayrollRateConfig {
  id: string; // equals userId
  userId: string;
  userName: string;
  storeId: string;
  shiftRates: PayrollShiftRateSlot[]; // up to 20 official shifts from Danh mục Ca
  hourlyRateVnd?: number; // Optional standalone hourly wage (Store hourly pay / OT hourly base)
  note: string;
  updatedByUserId: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
}

export type PayrollEntryKind = 'allowance' | 'bonus' | 'deduction';
export type PayrollEntryRecurrence = 'monthly_fixed' | 'monthly_adhoc';

export interface PayrollAdjustmentEntry {
  id: string;
  kind: PayrollEntryKind;
  userId: string;
  userName: string;
  userCode: string;
  storeId: string;
  title: string;
  amount: number;
  recurrence: PayrollEntryRecurrence;
  targetMonth: string; // YYYY-MM (effective start month if fixed, or specific month if adhoc)
  isActive: boolean;
  note: string;
  createdByUserId: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface PayrollAdjustmentEntryInput {
  id?: string;
  kind: PayrollEntryKind;
  userId: string;
  storeId?: string;
  title: string;
  amount: number;
  recurrence: PayrollEntryRecurrence;
  targetMonth: string; // YYYY-MM
  isActive: boolean;
  note: string;
}

export type PayrollPeriodStatus = 'locked' | 'reopened';

export interface PayrollPeriod {
  id: string; // `${targetMonth}__${storeId || 'unassigned'}`
  periodKey: string;
  targetMonth: string; // YYYY-MM
  storeId: string; // storeId or 'unassigned'
  storeName: string;
  status: PayrollPeriodStatus;
  revision: number;
  staffCount: number;
  totalNetPayVnd: number;
  closingNote: string;
  closedByUserId: string;
  closedByUid: string;
  closedByName: string;
  closedAt: string | null;
  reopenReason: string;
  reopenedByUserId: string;
  reopenedByUid: string;
  reopenedByName: string;
  reopenedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type PayslipStaffAckStatus = 'pending' | 'confirmed' | 'disputed';
export type OfficialPayslipLineKind = 'allowance' | 'bonus' | 'deduction' | 'advance';

export interface OfficialPayslipLineItem {
  kind: OfficialPayslipLineKind;
  title: string;
  amount: number;
  note?: string;
}

export interface OfficialPayslipShiftSummary {
  shiftId: string;
  workDate: string; // YYYY-MM-DD
  kioskId: string;
  kioskName: string;
  shiftName: string;
  startTime: string;
  endTime: string;
  workedHours: number;
  unitType: PayrollSalaryUnitType;
  rateAmount: number;
  payVnd: number;
  hasCheckedIn: boolean;
  hasCheckedOut: boolean;
  hasTimeAnomaly?: boolean;
  overtimeMinutes?: number;
  overtimeMultiplier?: OvertimeMultiplier;
  overtimePayVnd?: number;
}

export interface OfficialPayslip {
  id: string; // `${targetMonth}__${storeId || 'unassigned'}__${userId}`
  payslipKey: string;
  periodKey: string;
  targetMonth: string; // YYYY-MM
  storeId: string; // storeId or 'unassigned'
  storeName: string;
  userId: string;
  userUid: string;
  userName: string;
  userCode: string;
  role: UserRole;
  revision: number;
  periodStatus: 'locked' | 'superseded';
  standardDays: number;
  scheduledShiftCount: number;
  workedShiftCount: number;
  plannedHoursTotal: number;
  workedHoursTotal: number;
  workedShiftPayVnd: number;
  overtimeMinutesTotal?: number;
  overtimePayVnd?: number;
  allowancesVnd: number;
  bonusesVnd: number;
  deductionsVnd: number;
  advancesVnd: number;
  netPayVnd: number;
  lineItems: OfficialPayslipLineItem[];
  shiftSummaries: OfficialPayslipShiftSummary[];
  staffAckStatus: PayslipStaffAckStatus;
  staffAckNote: string;
  staffAckAt: string | null;
  managerResolutionNote: string;
  resolvedByUserId: string;
  resolvedByUid: string;
  resolvedByName: string;
  resolvedAt: string | null;
  closedByUserId: string;
  closedByName: string;
  closedAt: string;
  updatedAt: string;
}

export type AttendanceAdjustmentRequestType =
  | 'scheduled_shift'
  | 'unscheduled_shift'
  | 'opening_assignment';
export type AttendanceAdjustmentTarget = 'check_in' | 'check_out' | 'both';
export type AttendanceAdjustmentStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface AttendanceAdjustmentRequest {
  id: string;
  requestType: AttendanceAdjustmentRequestType;
  userId: string;
  userUid: string;
  userName: string;
  userCode: string;
  storeId: string;
  kioskId: string;
  shiftId: string;
  openingId?: string;
  assignmentId?: string;
  workDate: string; // YYYY-MM-DD
  shiftName: string;
  adjustmentTarget: AttendanceAdjustmentTarget;
  proposedCheckInTime: string; // HH:mm or ''
  proposedCheckOutTime: string; // HH:mm or ''
  reason: string;
  status: AttendanceAdjustmentStatus;
  reviewedByUserId: string;
  reviewedByUid: string;
  reviewedByName: string;
  reviewedAt: string | null;
  reviewNote: string;
  appliedShiftId: string;
  appliedAttendanceId: string;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceAdjustmentPayloadInput {
  requestType: AttendanceAdjustmentRequestType;
  storeId?: string;
  kioskId?: string;
  shiftId?: string;
  openingId?: string;
  assignmentId?: string;
  workDate: string;
  shiftName: string;
  adjustmentTarget: AttendanceAdjustmentTarget;
  proposedCheckInTime: string;
  proposedCheckOutTime: string;
  reason: string;
}

export type OvertimeMultiplier = 1.5 | 2 | 3;
export type OvertimeRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';
export type OvertimeScopeKind = 'early' | 'late' | 'both';

export interface OvertimeRequest {
  id: string;
  attendanceId: string;
  shiftId: string;
  storeId: string;
  kioskId: string;
  userId: string;
  userUid: string;
  userName: string;
  userCode: string;
  workDate: string; // YYYY-MM-DD
  shiftName: string;
  expectedStartTime: string; // HH:mm
  expectedEndTime: string; // HH:mm
  earlyMinutes: number;
  lateMinutes: number;
  scope: OvertimeScopeKind;
  requestedMinutes: number;
  approvedMinutes: number;
  multiplier: OvertimeMultiplier | null;
  reason: string;
  status: OvertimeRequestStatus;
  reviewedByUserId: string;
  reviewedByUid: string;
  reviewedByName: string;
  reviewedAt: string | null;
  reviewNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface OvertimeRequestPayloadInput {
  attendanceId: string;
  shiftId?: string;
  scope: OvertimeScopeKind;
  requestedMinutes: number;
  reason: string;
}

export type SalaryAdvanceStatus =
  | 'pending'
  | 'manager_approved'
  | 'approved'
  | 'rejected'
  | 'disbursed'
  | 'cancelled';

export interface SalaryAdvanceRequest {
  id: string;
  userId: string;
  userUid: string;
  userName: string;
  userCode: string;
  storeId: string;
  kioskId: string;
  amount: number;
  targetMonth: string; // YYYY-MM
  neededDate: string; // YYYY-MM-DD
  reason: string;
  status: SalaryAdvanceStatus;
  managerReviewedByUserId?: string;
  managerReviewedByUid?: string;
  managerReviewedByName?: string;
  managerReviewedAt?: string | null;
  managerReviewNote?: string;
  reviewedByUserId: string;
  reviewedByUid: string;
  reviewedByName: string;
  reviewedAt: string | null;
  reviewNote: string;
  disbursedByUserId: string;
  disbursedByUid: string;
  disbursedByName: string;
  disbursedAt: string | null;
  disbursementNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface SalaryAdvancePayloadInput {
  storeId: string;
  kioskId?: string;
  amount: number;
  targetMonth: string;
  neededDate: string;
  reason: string;
}

export type KioskFeedbackCategory =
  | 'location'
  | 'equipment'
  | 'customer_sales'
  | 'security_parking'
  | 'other';

export type KioskFeedbackPriority = 'low' | 'medium' | 'high';

export type KioskFeedbackStatus = 'open' | 'in_progress' | 'resolved';

export interface KioskFeedback {
  id: string;
  kioskId: string;
  userId: string;
  workDate: string; // YYYY-MM-DD
  category: KioskFeedbackCategory;
  priority: KioskFeedbackPriority;
  title: string;
  description: string;
  status: KioskFeedbackStatus;
  resolutionNote: string;
  resolvedByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface KioskFeedbackPayloadInput {
  kioskId: string;
  workDate: string;
  category: KioskFeedbackCategory;
  priority: KioskFeedbackPriority;
  title: string;
  description: string;
}

export type KioskShiftSwapMode = 'give_away' | 'two_way_swap';

export type KioskShiftSwapStatus =
  | 'pending_peer'
  | 'pending_manager'
  | 'approved'
  | 'rejected'
  | 'cancelled';

export interface KioskShiftSwapRequest {
  id: string;
  swapMode: KioskShiftSwapMode;
  workDate: string; // YYYY-MM-DD (source shift date)
  storeId: string;
  kioskId: string;
  sourceShiftId: string;
  sourceShiftName: string;
  sourceStartTime: string;
  sourceEndTime: string;
  targetShiftId: string; // '' if give_away
  targetWorkDate: string; // '' if give_away
  targetKioskId: string; // '' if give_away
  targetShiftName: string;
  targetStartTime: string;
  targetEndTime: string;
  requesterUserId: string;
  requesterUid: string;
  requesterName: string;
  targetUserId: string;
  targetUid: string;
  targetName: string;
  reason: string;
  status: KioskShiftSwapStatus;
  peerNote: string;
  peerRespondedAt: string | null;
  reviewedByUserId: string;
  reviewedByUid: string;
  reviewedByName: string;
  reviewedAt: string | null;
  reviewNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface KioskShiftSwapPayloadInput {
  swapMode: KioskShiftSwapMode;
  sourceShiftId: string;
  targetUserId: string;
  targetShiftId?: string;
  reason: string;
}

export type KioskChecklistPhase = 'opening' | 'closing';

export interface KioskChecklistItemDefinition {
  id: string;
  title: string;
  required: boolean;
  issueCategory: KioskFeedbackCategory;
}

export interface KioskChecklistTemplate {
  id: string; // 'global' or kioskId
  scopeType: 'global' | 'kiosk';
  kioskId: string; // '' for global
  useGlobalDefault: boolean;
  openingItems: KioskChecklistItemDefinition[];
  closingItems: KioskChecklistItemDefinition[];
  updatedByUserId: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface KioskChecklistTemplateInput {
  kioskId?: string;
  useGlobalDefault?: boolean;
  openingItems: KioskChecklistItemDefinition[];
  closingItems: KioskChecklistItemDefinition[];
}

export type KioskChecklistItemOutcomeStatus = 'completed' | 'issue_reported' | 'skipped';

export interface KioskChecklistSubmissionEntry {
  itemId: string;
  title: string;
  required: boolean;
  status: KioskChecklistItemOutcomeStatus;
  issueCategory?: KioskFeedbackCategory;
  issueNote?: string;
  feedbackId?: string;
}

export interface KioskChecklistSubmission {
  id: string; // `${shiftId}_${phase}`
  shiftId: string;
  attendanceId: string;
  kioskId: string;
  storeId: string;
  phase: KioskChecklistPhase;
  workDate: string; // YYYY-MM-DD
  userId: string;
  userUid: string;
  userName: string;
  entries: KioskChecklistSubmissionEntry[];
  totalItems: number;
  completedCount: number;
  totalRequired: number;
  completedRequiredCount: number;
  issueCount: number;
  submittedAt: string;
  updatedAt: string;
}

export interface KioskChecklistSubmitInputEntry {
  itemId: string;
  title: string;
  required: boolean;
  status: KioskChecklistItemOutcomeStatus;
  issueCategory: KioskFeedbackCategory;
  issueNote?: string;
}

export interface StaffDayOffPayloadInput {
  userId: string;
  startDate: string;
  endDate: string;
  sessions: WorkSession[];
  leaveTypeId?: string;
  leaveTypeName?: string;
  reason: string;
}

export interface StaffDayOffUpdateInput {
  id: string;
  workDate: string;
  session: WorkSession;
  leaveTypeId?: string;
  leaveTypeName?: string;
  reason: string;
}

export interface UpcomingUserAssignment {
  assignmentId: string;
  openingId: string;
  customerName: string;
  locationName: string;
  workDate: string;
  session: WorkSession;
  confirmationStatus: ConfirmationStatus;
}

export interface Upcoming24hShiftItem {
  assignmentId: string;
  workDate: string;
  session: WorkSession;
  startMs: number;
  endMs: number;
}

export interface Upcoming24hRecipientSummary {
  user: UserProfile;
  shifts: Upcoming24hShiftItem[];
  summaryText: string;
}

export interface Upcoming24hOpeningReminderGroup {
  opening: OpeningEvent;
  earliestStartMs: number;
  recipients: Upcoming24hRecipientSummary[];
}

export interface Upcoming24hRemindersSummary {
  windowStartMs: number;
  windowEndMs: number;
  openingGroups: Upcoming24hOpeningReminderGroup[];
  totalOpenings: number;
  totalRecipients: number;
  totalNotifications: number;
  totalPendingShifts: number;
}

export interface SendUpcoming24hRemindersResult {
  notifiedUsersCount: number;
  openingCount: number;
  notificationsCreatedCount: number;
  pushSentCount: number;
  pushFailedCount: number;
}

export interface ReminderScheduleSyncItem {
  id: string;
  customerName: string;
  locationName: string;
  address: string;
  startDate: string;
  endDate: string;
  status: OpeningStatus;
  recipientStaffIds: string[];
  perDateStaff: Record<string, string[]>;
}

export type ThemePreference = 'light' | 'dark' | 'system';

export interface AppStateSnapshot {
  users: UserProfile[];
  openings: OpeningEvent[];
  assignments: Assignment[];
  notifications: AppNotification[];
  dayOffs: StaffDayOff[];
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  users: UserProfile[];
  openings: OpeningEvent[];
  assignments: Assignment[];
  notifications: AppNotification[];
  dayOffs?: StaffDayOff[];
  stores?: TakeawayStore[];
  takeawayKiosks?: TakeawayKiosk[];
  kioskShifts?: KioskShift[];
  kioskAttendances?: KioskAttendance[];
  openingAttendances?: OpeningAttendance[];
  kioskFeedbacks?: KioskFeedback[];
  kioskShiftSwaps?: KioskShiftSwapRequest[];
  kioskChecklistTemplates?: KioskChecklistTemplate[];
  kioskChecklistSubmissions?: KioskChecklistSubmission[];
  staffCodeConfig?: StaffCodeConfig;
  attendanceAdjustmentRequests?: AttendanceAdjustmentRequest[];
  overtimeRequests?: OvertimeRequest[];
  salaryAdvanceRequests?: SalaryAdvanceRequest[];
  payrollStandardDays?: PayrollStandardDaysConfig[];
  staffPayrollRates?: StaffPayrollRateConfig[];
  payrollAdjustmentEntries?: PayrollAdjustmentEntry[];
  payrollPeriods?: PayrollPeriod[];
  officialPayslips?: OfficialPayslip[];
  shiftCatalogs?: ShiftCatalogItem[];
  jobTitles?: JobTitleItem[];
  leaveTypes?: LeaveTypeItem[];
}

export interface StaffScheduleEntryInput {
  userId: string;
  workDate: string;
  session: WorkSession;
}

export interface OpeningPayloadInput {
  customerName: string;
  locationName: string;
  address: string;
  lat: number | null;
  lng: number | null;
  mapsUrl: string;
  startDate: string;
  endDate: string;
  notes: string;
  picUserId?: string;
  staffSchedule: StaffScheduleEntryInput[];
}

export interface ScheduleConflict {
  userId: string;
  userName: string;
  workDate: string;
  assignmentAId: string;
  openingAId: string;
  openingAName: string;
  sessionA: WorkSession;
  assignmentBId: string;
  openingBId: string;
  openingBName: string;
  sessionB: WorkSession;
}

export interface RealtimeMessage {
  event: 'sync:snapshot' | 'notification:new' | 'connected';
  payload?: unknown;
}

export type ChatConversationKind = 'direct' | 'group';
export type ChatChannelMode = 'standard' | 'announcement';
export type ChatScopeType = 'general' | 'store' | 'kiosk';
export type ChatMessageType = 'text' | 'image' | 'system';
export type ChatBroadcastCategory = 'system' | 'unit';
export type ChatBroadcastScope = 'all' | 'chain' | 'store' | 'kiosk' | 'department';
export type ChatBroadcastPriority = 'normal' | 'important';
export type UserChatStateTargetType = 'conversation' | 'broadcast_inbox';

export interface ChatConversation {
  id: string;
  kind: ChatConversationKind;
  channelMode?: ChatChannelMode;
  avatarDataUrl?: string;
  directPairKey: string;
  title: string;
  scopeType: ChatScopeType;
  scopeStoreId: string;
  scopeKioskId: string;
  memberIds: string[];
  memberUids: string[];
  adminUserIds: string[];
  adminUids: string[];
  createdByUserId: string;
  createdByUid: string;
  lastMessageId: string;
  lastMessageType: ChatMessageType;
  lastMessagePreview: string;
  lastSenderUserId: string;
  lastSenderName: string;
  lastMessageAt: string | null;
  pinnedMessageId: string;
  pinnedMessagePreview: string;
  pinnedSenderName: string;
  pinnedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderUserId: string;
  senderUid: string;
  senderName: string;
  senderRole: UserRole;
  messageType: ChatMessageType;
  body: string;
  imageDataUrl: string;
  replyToMessageId: string;
  replyToSenderName: string;
  replyToPreview: string;
  isPinned: boolean;
  pinnedByUserId: string;
  pinnedByName: string;
  pinnedAt: string | null;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ChatBroadcast {
  id: string;
  category: ChatBroadcastCategory;
  targetScope: ChatBroadcastScope;
  targetStoreId: string;
  targetStoreName: string;
  targetKioskId: string;
  targetKioskName: string;
  targetDepartment: string;
  priority: ChatBroadcastPriority;
  title: string;
  body: string;
  imageDataUrl: string;
  isPinned: boolean;
  senderUserId: string;
  senderUid: string;
  senderName: string;
  senderRole: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface UserChatState {
  id: string;
  uid: string;
  userId: string;
  targetType: UserChatStateTargetType;
  targetId: string;
  lastReadAt: string | null;
  isMuted: boolean;
  acknowledgedIds: string[];
  updatedAt: string;
}

export interface CreateGroupConversationInput {
  title: string;
  channelMode?: ChatChannelMode;
  avatarDataUrl?: string;
  scopeType: ChatScopeType;
  scopeStoreId?: string;
  scopeKioskId?: string;
  memberIds: string[];
  adminUserIds?: string[];
}

export interface SendChatMessageInput {
  conversationId: string;
  body?: string;
  imageDataUrl?: string;
  replyToMessageId?: string;
  replyToSenderName?: string;
  replyToPreview?: string;
}

export interface CreateChatBroadcastInput {
  category: ChatBroadcastCategory;
  targetScope: ChatBroadcastScope;
  targetStoreId?: string;
  targetKioskId?: string;
  targetDepartment?: string;
  priority: ChatBroadcastPriority;
  title: string;
  body: string;
  imageDataUrl?: string;
  isPinned?: boolean;
}

export type ShiftAvailabilityStatus = 'available' | 'preferred';

export interface ShiftAvailabilitySlot {
  workDate: string; // YYYY-MM-DD
  shiftTemplateId: string;
  shiftName: string;
  status: ShiftAvailabilityStatus;
  note?: string;
}

export interface ShiftAvailabilityDoc {
  id: string; // `${userId}__${kioskId}__${weekStartYMD}`
  userId: string;
  userUid: string;
  kioskId: string; // unit_<storeId> or takeawayKiosk id
  storeId: string;
  weekStartYMD: string; // Monday YYYY-MM-DD
  slots: ShiftAvailabilitySlot[];
  updatedByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShiftAvailabilityPayloadInput {
  kioskId: string;
  weekStartYMD: string;
  slots: ShiftAvailabilitySlot[];
}

export interface DemoAccountSummary {
  id: string;
  username: string;
  displayName: string;
  note: string;
  isActive: boolean;
  expiresAt: string; // YYYY-MM-DD or ''
  loginCount: number;
  lastUsedAt: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface DemoSessionInfo {
  token: string;
  accountId: string;
  username: string;
  displayName: string;
  expiresAt: string;
  issuedAt: number;
  tokenExpiresAt: number;
}

