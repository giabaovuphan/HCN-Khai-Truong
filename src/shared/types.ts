export type UserRole = 'admin' | 'manager' | 'staff';

export type WorkSession = 'morning' | 'afternoon' | 'evening' | 'full_day';

export type ConfirmationStatus = 'pending' | 'confirmed' | 'busy';

export type OpeningStatus = 'active' | 'cancelled';

export type NotificationType =
  | 'assigned'
  | 'updated'
  | 'cancelled'
  | 'confirmation_requested'
  | 'staff_response';

export interface RespondAssignmentOptions {
  workDates?: string[];
  assignmentIds?: string[];
}

export interface UserProfile {
  id: string;
  internalName: string;
  username: string;
  role: UserRole;
  phone: string;
  department: string;
  isActive: boolean;
  createdAt: string;
  linkedUid?: string;
  linkedEmail?: string;
}

export interface SessionCapabilities {
  isActive: boolean;
  canManageSchedule: boolean;
  canManageUsers: boolean;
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
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  recipientUserId: string;
  actorUserId: string | null;
  openingId: string | null;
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
