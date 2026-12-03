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

export type TopWorkspace = AppModuleId | 'config';

export type UnitType = 'store' | 'shop' | 'department';

export type AuditLogModule = 'opening' | 'takeaway' | 'config';

export type AuditLogTargetType =
  | 'opening'
  | 'assignment'
  | 'dayoff'
  | 'kiosk'
  | 'kiosk_shift'
  | 'attendance'
  | 'feedback'
  | 'user'
  | 'unit'
  | 'google_request'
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
  | 'kiosk_checkin'
  | 'kiosk_checkout'
  | 'feedback_create'
  | 'feedback_update'
  | 'user_create'
  | 'user_update'
  | 'user_lock_toggle'
  | 'user_delete'
  | 'google_approve'
  | 'google_dismiss'
  | 'unit_create'
  | 'unit_update'
  | 'unit_toggle'
  | 'unit_delete'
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
  | 'kiosk_feedback';

export interface RespondAssignmentOptions {
  workDates?: string[];
  assignmentIds?: string[];
  acknowledgeNoteOnly?: boolean;
}

export interface UserProfile {
  id: string;
  internalName: string;
  username: string;
  role: UserRole;
  canScheduleOpenings?: boolean;
  canGoOpening?: boolean;
  allowedWorkspaces?: AppModuleId[];
  defaultWorkspace?: AppModuleId;
  storeId?: string;
  assignedStoreIds?: string[];
  assignedKioskIds?: string[];
  createdByUid?: string;
  phone: string;
  department: string;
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
  allowedWorkspaces?: AppModuleId[];
  defaultWorkspace?: AppModuleId;
  isBootstrapSession: boolean;
  staffId: string | null;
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
}

export interface TakeawayKiosk {
  id: string;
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
  isActive: boolean;
}

export type KioskShiftStatus = 'scheduled' | 'cancelled';

export interface KioskShift {
  id: string;
  kioskId: string;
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

export type AttendanceCheckStatus =
  | 'early'
  | 'on_time'
  | 'late'
  | 'completed'
  | 'early_checkout';

export interface KioskAttendance {
  id: string;
  shiftId: string;
  kioskId: string;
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
  noticeAcknowledged: boolean;
  checkOutAt: string | null; // ISO timestamp
  checkOutLat: number | null;
  checkOutLng: number | null;
  checkOutDistanceMeters: number | null;
  checkOutGpsWarning: boolean;
  checkOutStatus: 'completed' | 'early_checkout' | null;
  checkOutNote: string;
  createdAt: string;
  updatedAt: string;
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

export interface StaffDayOffPayloadInput {
  userId: string;
  startDate: string;
  endDate: string;
  sessions: WorkSession[];
  reason: string;
}

export interface StaffDayOffUpdateInput {
  id: string;
  workDate: string;
  session: WorkSession;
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
  kioskFeedbacks?: KioskFeedback[];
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
