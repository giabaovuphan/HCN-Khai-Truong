import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import {
  commitBatchInChunks,
  mapAssignmentDoc,
  mapDayOffDoc,
  mapJoinRequestDoc,
  mapKioskAttendanceDoc,
  mapKioskFeedbackDoc,
  mapKioskShiftDoc,
  mapNotificationDoc,
  mapOpeningDoc,
  mapStaffProfileDoc,
  mapTakeawayKioskDoc,
  normalizeStaffScheduleEntries,
  purgeLegacyBrowserCaches,
  sortAssignmentsList,
  sortDayOffsList,
  sortKioskAttendancesList,
  sortKioskFeedbacksList,
  sortKioskShiftsList,
  sortNotificationsList,
  sortOpeningsList,
  sortTakeawayKiosksList,
  type RawPrivateInfo,
  type RawStaffProfile,
} from '../lib/firestoreSyncMappers';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  assertValidId,
  boundTeamUids,
  clampCoord,
  clampRadiusMeters,
  clampString,
  isChainOperatorRole,
  normalizeUserRole,
  resolveCanGoOpening,
  resolveCanScheduleOpenings,
  resolveDayOffTeamUids,
  resolveUserAccessSyncPlan,
  sanitizeId,
  sanitizeKioskIds,
  sanitizeSafeHttpUrl,
  sanitizeShiftTemplates,
  VALID_CONFIRMATIONS,
  VALID_FEEDBACK_CATEGORIES,
  VALID_FEEDBACK_PRIORITIES,
  VALID_FEEDBACK_STATUSES,
  VALID_NOTIFICATION_TYPES,
  VALID_OPENING_STATUSES,
  VALID_ROLES,
  VALID_SESSIONS,
  validateDateYMD,
  validateUsername,
} from '../lib/firestoreValidation';
import { getOrCreatePushDeviceId } from '../lib/pushDevice';
import type {
  AppNotification,
  AppStateSnapshot,
  Assignment,
  BackupPayload,
  ConfirmationStatus,
  JoinRequestItem,
  KioskAttendance,
  KioskFeedback,
  KioskFeedbackCategory,
  KioskFeedbackPayloadInput,
  KioskFeedbackPriority,
  KioskFeedbackStatus,
  KioskShift,
  KioskShiftPayloadInput,
  LegacyUserRole,
  NotificationType,
  OpeningEvent,
  OpeningPayloadInput,
  OpeningStatus,
  RespondAssignmentOptions,
  SendUpcoming24hRemindersResult,
  SessionCapabilities,
  StaffDayOff,
  StaffDayOffPayloadInput,
  StaffDayOffUpdateInput,
  TakeawayKiosk,
  TakeawayKioskPayloadInput,
  UserProfile,
  UserRole,
  WorkSession,
} from '../shared/types';
import {
  buildReminderSchedulePayload,
  collectUpcoming24hPendingReminders,
  enumerateDates,
  formatDateRunsSummary,
  formatDisplayDate,
  formatUpcomingShiftsBrief,
  getOpeningEffectiveDates,
  planDayOffSingleUpdate,
  planDayOffUpsert,
  resolveAssignmentsToRespond,
  resolveOpeningUpdatePlan,
  scopeSnapshotForRole,
} from '../utils/scheduleUtils';
import {
  evaluateCheckInTiming,
  evaluateCheckOutTiming,
  evaluateGpsRadius,
} from '../utils/takeawayUtils';
import type { NotificationPopupItem } from '../components/NotificationPopupModal';
import {
  getDeviceNotificationPrefs,
  getVibrationPattern,
  resolveNotificationTone,
  triggerDeviceNotificationAlert,
} from '../utils/notificationSound';

const REMINDER_SIG_STORAGE_PREFIX = 'hcn_reminder_cloud_sig_v1_';

async function commitInChunks(operations: Array<(batch: WriteBatch) => void>): Promise<void> {
  return commitBatchInChunks(() => writeBatch(db), operations);
}

export interface ToastAlert {
  id: string;
  title: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  openingId?: string | null;
  requiresConfirmation?: boolean;
}

export type AuthGateState =
  | 'signed-out'
  | 'ready'
  | 'needs-link'
  | 'inactive'
  | 'unverified-email';

const DEFAULT_CAPABILITIES: SessionCapabilities = {
  isActive: false,
  role: 'staff',
  canManageSchedule: false,
  canScheduleOpenings: false,
  canManageTakeawayChain: false,
  canManageAssignedKiosks: false,
  assignedKioskIds: [],
  canManageUsers: false,
  isBootstrapSession: false,
  staffId: null,
};

export function useRealtimeSync() {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authGateState, setAuthGateState] = useState<AuthGateState>('signed-out');
  const [myStaffId, setMyStaffId] = useState<string | null>(null);
  const [sessionCapabilities, setSessionCapabilities] =
    useState<SessionCapabilities>(DEFAULT_CAPABILITIES);
  const [adminDirectoryActive, setAdminDirectoryActive] = useState<boolean>(false);
  const [joinRequestStatus, setJoinRequestStatus] = useState<'none' | 'pending'>('none');

  const [staffProfilesRaw, setStaffProfilesRaw] = useState<RawStaffProfile[]>([]);
  const [staffPrivateMap, setStaffPrivateMap] = useState<Record<string, RawPrivateInfo>>({});
  const [openings, setOpenings] = useState<OpeningEvent[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [openingsLoaded, setOpeningsLoaded] = useState<boolean>(false);
  const [assignmentsLoaded, setAssignmentsLoaded] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [dayOffs, setDayOffs] = useState<StaffDayOff[]>([]);
  const [joinRequests, setJoinRequests] = useState<JoinRequestItem[]>([]);

  const [takeawayKiosks, setTakeawayKiosks] = useState<TakeawayKiosk[]>([]);
  const [kioskShifts, setKioskShifts] = useState<KioskShift[]>([]);
  const [kioskAttendances, setKioskAttendances] = useState<KioskAttendance[]>([]);
  const [kioskFeedbacks, setKioskFeedbacks] = useState<KioskFeedback[]>([]);

  const [isBooting, setIsBooting] = useState<boolean>(true);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastAlert[]>([]);
  const [popupQueue, setPopupQueue] = useState<NotificationPopupItem[]>([]);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  const initialNotifLoadedRef = useRef(false);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());

  const pushToast = useCallback((toast: Omit<ToastAlert, 'id'>) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 7000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const enqueuePopup = useCallback((item: NotificationPopupItem, forceShow = false) => {
    if (!forceShow && !getDeviceNotificationPrefs().popupEnabled) return;
    setPopupQueue((prev) => {
      if (prev.some((existing) => existing.id === item.id)) {
        return prev;
      }
      return [...prev, item].slice(0, 8);
    });
  }, []);

  const enqueueTestPopup = useCallback(
    (override?: Partial<NotificationPopupItem>) => {
      const id = `test_${Date.now()}`;
      enqueuePopup(
        {
          id,
          notificationId: null,
          type: 'assigned',
          title: override?.title || 'HCN Khai Trương — Nghe thử chuông & Pop-up',
          message:
            override?.message ||
            'Pop-up nổi, âm thanh chuông báo và rung trên thiết bị đang hoạt động bình thường.',
          openingId: override?.openingId ?? null,
          requiresConfirmation: override?.requiresConfirmation ?? false,
          createdAt: new Date().toISOString(),
          isTest: true,
        },
        true
      );
    },
    [enqueuePopup]
  );

  const dismissTopPopup = useCallback(() => {
    setPopupQueue((prev) => prev.slice(1));
  }, []);

  const clearPopupQueue = useCallback(() => {
    setPopupQueue([]);
  }, []);

  const publicUsers: UserProfile[] = useMemo(() => {
    const canViewRoles =
      sessionCapabilities.canManageSchedule || sessionCapabilities.canManageAssignedKiosks;
    return staffProfilesRaw
      .map((p) => ({
        id: p.id,
        internalName: p.internalName,
        username: p.username,
        role: canViewRoles
          ? p.role
          : p.id === myStaffId
          ? sessionCapabilities.role
          : ('staff' as UserRole),
        canScheduleOpenings: sessionCapabilities.canManageSchedule ? p.canScheduleOpenings : false,
        canGoOpening: p.canGoOpening !== false,
        assignedKioskIds:
          sessionCapabilities.canManageSchedule || p.id === myStaffId ? p.assignedKioskIds : [],
        phone: '',
        department: p.department,
        isActive: p.isActive,
        createdAt: p.createdAt,
      }))
      .sort((a, b) => a.internalName.localeCompare(b.internalName));
  }, [
    staffProfilesRaw,
    sessionCapabilities.canManageSchedule,
    sessionCapabilities.canManageAssignedKiosks,
    sessionCapabilities.role,
    myStaffId,
  ]);

  const adminUsers: UserProfile[] = useMemo(() => {
    if (!sessionCapabilities.canManageUsers || !adminDirectoryActive) {
      return [];
    }
    return staffProfilesRaw
      .map((p) => {
        const priv = staffPrivateMap[p.id];
        return {
          id: p.id,
          internalName: p.internalName,
          username: p.username,
          role: p.role,
          canScheduleOpenings: p.canScheduleOpenings,
          canGoOpening: p.canGoOpening !== false,
          assignedKioskIds: p.assignedKioskIds,
          phone: priv?.phone || '',
          department: p.department,
          isActive: p.isActive,
          createdAt: p.createdAt,
          linkedUid: p.linkedUid || '',
          linkedEmail: priv?.email || '',
        };
      })
      .sort((a, b) => a.role.localeCompare(b.role) || a.internalName.localeCompare(b.internalName));
  }, [sessionCapabilities.canManageUsers, adminDirectoryActive, staffProfilesRaw, staffPrivateMap]);

  const currentUser: UserProfile | null = useMemo(() => {
    if (!firebaseUser || authGateState !== 'ready' || !myStaffId) return null;
    const matchedRaw =
      staffProfilesRaw.find((p) => p.id === myStaffId) ||
      staffProfilesRaw.find((p) => p.linkedUid === firebaseUser.uid);
    if (matchedRaw) {
      return {
        id: matchedRaw.id,
        internalName: matchedRaw.internalName,
        username: matchedRaw.username,
        role: sessionCapabilities.role,
        canScheduleOpenings: sessionCapabilities.canScheduleOpenings,
        canGoOpening: matchedRaw.canGoOpening !== false,
        assignedKioskIds: sessionCapabilities.assignedKioskIds,
        phone: '',
        department: matchedRaw.department,
        isActive: matchedRaw.isActive,
        createdAt: matchedRaw.createdAt,
      };
    }
    if (sessionCapabilities.isBootstrapSession) {
      return {
        id: myStaffId,
        internalName: firebaseUser.displayName || 'Quản trị Hệ thống',
        username: 'admin',
        role: 'admin',
        canScheduleOpenings: true,
        canGoOpening: true,
        assignedKioskIds: [],
        phone: '',
        department: 'Ban Điều hành',
        isActive: true,
        createdAt: new Date().toISOString(),
      };
    }
    return null;
  }, [
    firebaseUser,
    authGateState,
    myStaffId,
    staffProfilesRaw,
    sessionCapabilities.isBootstrapSession,
    sessionCapabilities.role,
    sessionCapabilities.canScheduleOpenings,
    sessionCapabilities.assignedKioskIds,
  ]);

  const snapshot: AppStateSnapshot = useMemo(() => {
    const rawSnapshot: AppStateSnapshot = {
      users: publicUsers,
      openings,
      assignments,
      notifications,
      dayOffs,
    };
    return scopeSnapshotForRole({
      snapshot: rawSnapshot,
      canManageSchedule: sessionCapabilities.canManageSchedule,
      currentUserId: currentUser?.id || null,
    });
  }, [
    publicUsers,
    openings,
    assignments,
    notifications,
    dayOffs,
    sessionCapabilities.canManageSchedule,
    currentUser?.id,
  ]);

  useEffect(() => {
    purgeLegacyBrowserCaches();
  }, []);

  const apiFetch = useCallback(
    async <T = unknown>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers || {});
      if (!headers.has('Content-Type') && options.body) {
        headers.set('Content-Type', 'application/json');
      }
      if (auth.currentUser) {
        const idToken = await auth.currentUser.getIdToken();
        headers.set('Authorization', `Bearer ${idToken}`);
      }
      const res = await fetch(url, { ...options, headers });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        throw new Error('Tính năng API máy chủ chưa khả dụng trên phiên bản web tĩnh.');
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Đã xảy ra lỗi kết nối máy chủ.');
      }
      return data as T;
    },
    []
  );

  const dispatchPush = useCallback(
    (
      recipientStaffIds: string[],
      title: string,
      body: string,
      openingId?: string,
      requiresConfirmation?: boolean,
      kioskId?: string
    ) => {
      const uniqueIds = Array.from(new Set(recipientStaffIds.filter(Boolean)));
      if (uniqueIds.length === 0) return;
      void apiFetch('/api/push/dispatch', {
        method: 'POST',
        body: JSON.stringify({
          recipientStaffIds: uniqueIds,
          senderDeviceId: getOrCreatePushDeviceId(),
          title,
          body,
          openingId: openingId || '',
          kioskId: kioskId || '',
          requiresConfirmation: Boolean(requiresConfirmation),
        }),
      }).catch(() => {});
    },
    [apiFetch]
  );

  // Collect all active linked Firebase UIDs so team members can securely query shared team collections
  const activeTeamUids = useMemo(() => {
    const uids = staffProfilesRaw
      .filter((u) => u.isActive && u.linkedUid)
      .map((u) => u.linkedUid);
    if (firebaseUser?.uid) uids.push(firebaseUser.uid);
    return boundTeamUids(uids);
  }, [staffProfilesRaw, firebaseUser?.uid]);

  const runInitialLegacyMigration = useCallback(async (user: FirebaseUser): Promise<string> => {
    const uid = user.uid;
    const email = (user.email || '').toLowerCase();

    // Ensure admins/{uid} grant exists first so admin security rules pass
    try {
      const adminDoc = await getDoc(doc(db, 'admins', uid));
      if (!adminDoc.exists()) {
        await setDoc(doc(db, 'admins', uid), {
          uid,
          createdBy: uid,
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
    }

    // Check if Firestore already has staffProfiles (e.g., from previous deployments)
    let existingProfilesSnap;
    try {
      existingProfilesSnap = await getDocs(query(collection(db, 'staffProfiles'), limit(50)));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'staffProfiles');
    }

    if (!existingProfilesSnap.empty) {
      const matched =
        existingProfilesSnap.docs.find((d) => d.data().linkedUid === uid) ||
        existingProfilesSnap.docs.find((d) => d.data().role === 'admin') ||
        existingProfilesSnap.docs[0];
      const staffId = matched.id;

      const memberDoc = await getDoc(doc(db, 'members', uid));
      if (!memberDoc.exists()) {
        await setDoc(doc(db, 'members', uid), {
          uid,
          staffId,
          role: 'admin',
          isActive: true,
          inviteId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (matched.data().linkedUid !== uid) {
        await updateDoc(doc(db, 'staffProfiles', staffId), {
          linkedUid: uid,
          teamUids: boundTeamUids([...(matched.data().teamUids || []), uid]),
          updatedAt: serverTimestamp(),
        });
        await setDoc(
          doc(db, 'staffPrivate', staffId),
          {
            staffId,
            phone: '',
            email,
            linkedUid: uid,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      return staffId;
    }

    // Firestore is empty -> perform 1-time migration from local SQLite (/api/legacy-export)
    let legacy: {
      hasData: boolean;
      users: UserProfile[];
      openings: OpeningEvent[];
      assignments: Assignment[];
      notifications: AppNotification[];
    } = { hasData: false, users: [], openings: [], assignments: [], notifications: [] };

    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/legacy-export', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      if (resp.ok && contentType.includes('application/json')) {
        legacy = (await resp.json()) as typeof legacy;
      }
    } catch {
      // Fall back to minimal bootstrap admin record if legacy export unreachable
    }

    const legacyUsers: UserProfile[] =
      legacy.users.length > 0
        ? legacy.users
        : [
            {
              id: 'usr_admin_1',
              internalName: user.displayName || 'Quản trị Hệ thống',
              username: 'admin',
              role: 'admin',
              phone: '',
              department: 'Ban Điều hành',
              isActive: true,
              createdAt: new Date().toISOString(),
            },
          ];

    const primaryAdmin = legacyUsers.find((u) => u.role === 'admin') || legacyUsers[0];
    const teamUids = boundTeamUids([uid]);

    // Batch 1: staffProfiles + staffPrivate + members
    try {
      const ops1: Array<(batch: WriteBatch) => void> = [];
      for (const u of legacyUsers) {
        const staffId = sanitizeId(u.id, 'usr');
        const isPrimary = staffId === primaryAdmin.id;
        ops1.push((batch) => {
          const role = normalizeUserRole(u.role);
          batch.set(doc(db, 'staffProfiles', staffId), {
            id: staffId,
            internalName: clampString(u.internalName || 'Nhân sự', 120),
            username: validateUsername(u.username || staffId.toLowerCase()),
            role,
            canScheduleOpenings: resolveCanScheduleOpenings(role, u.canScheduleOpenings),
            canGoOpening: resolveCanGoOpening(u.canGoOpening),
            assignedKioskIds: role === 'store_manager' ? sanitizeKioskIds(u.assignedKioskIds) : [],
            department: clampString(u.department, 120),
            isActive: Boolean(u.isActive),
            linkedUid: isPrimary ? uid : '',
            teamUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
        ops1.push((batch) => {
          batch.set(doc(db, 'staffPrivate', staffId), {
            staffId,
            phone: clampString(u.phone, 40),
            email: isPrimary ? email : '',
            linkedUid: isPrimary ? uid : '',
            updatedAt: serverTimestamp(),
          });
        });
      }
      ops1.push((batch) => {
        batch.set(doc(db, 'members', uid), {
          uid,
          staffId: sanitizeId(primaryAdmin.id, 'usr'),
          role: 'admin',
          isActive: true,
          inviteId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await commitInChunks(ops1);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'staffProfiles/batch1');
    }

    // Batch 2: openings
    if (legacy.openings.length > 0) {
      try {
        const ops2: Array<(batch: WriteBatch) => void> = legacy.openings.map((op) => {
          const openingId = sanitizeId(op.id, 'op');
          const startDate = validateDateYMD(op.startDate);
          const endDate = op.endDate >= startDate ? validateDateYMD(op.endDate) : startDate;
          return (batch) => {
            batch.set(doc(db, 'openings', openingId), {
              id: openingId,
              customerName: clampString(op.customerName || 'Khách hàng', 160),
              locationName: clampString(op.locationName || op.customerName, 160),
              address: clampString(op.address || 'Đang cập nhật', 400),
              lat: clampCoord(op.lat, -90, 90),
              lng: clampCoord(op.lng, -180, 180),
              mapsUrl: sanitizeSafeHttpUrl(op.mapsUrl, 1000),
              startDate,
              endDate,
              notes: clampString(op.notes, 2000),
              status: VALID_OPENING_STATUSES.includes(op.status) ? op.status : 'active',
              createdBy: clampString(op.createdBy || primaryAdmin.id, 128),
              createdByUid: uid,
              teamUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          };
        });
        await commitInChunks(ops2);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'openings/batch2');
      }
    }

    // Batch 3: assignments + notifications + appMeta
    const validOpeningIds = new Set(legacy.openings.map((o) => sanitizeId(o.id, 'op')));
    const validUserIds = new Set(legacyUsers.map((u) => sanitizeId(u.id, 'usr')));

    try {
      const ops3: Array<(batch: WriteBatch) => void> = [];
      for (const a of legacy.assignments) {
        const opId = sanitizeId(a.openingId, 'op');
        const userId = sanitizeId(a.userId, 'usr');
        if (!validOpeningIds.has(opId) || !validUserIds.has(userId)) continue;
        const asgId = sanitizeId(a.id, 'asg');
        ops3.push((batch) => {
          batch.set(doc(db, 'assignments', asgId), {
            id: asgId,
            openingId: opId,
            userId,
            assigneeUid: userId === primaryAdmin.id ? uid : '',
            workDate: validateDateYMD(a.workDate),
            session: VALID_SESSIONS.includes(a.session) ? a.session : 'full_day',
            confirmationStatus: VALID_CONFIRMATIONS.includes(a.confirmationStatus)
              ? a.confirmationStatus
              : 'pending',
            busyNote: clampString(a.busyNote, 500),
            teamUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
      }

      for (const n of legacy.notifications) {
        const notifId = sanitizeId(n.id, 'ntf');
        const recipientUserId = sanitizeId(n.recipientUserId, 'usr');
        if (!validUserIds.has(recipientUserId)) continue;
        ops3.push((batch) => {
          batch.set(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientUserId,
            recipientUid: recipientUserId === primaryAdmin.id ? uid : '',
            actorUserId: clampString(n.actorUserId || '', 128),
            actorUid: uid,
            openingId: clampString(n.openingId || '', 128),
            type: VALID_NOTIFICATION_TYPES.includes(n.type) ? n.type : 'assigned',
            title: clampString(n.title || 'Thông báo', 200),
            message: clampString(n.message || 'Cập nhật lịch trình', 1000),
            requiresConfirmation: Boolean(n.requiresConfirmation),
            isRead: Boolean(n.isRead),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
      }

      ops3.push((batch) => {
        batch.set(doc(db, 'appMeta', 'legacyMigration'), {
          id: 'legacyMigration',
          migratedBy: uid,
          usersCount: legacyUsers.length,
          openingsCount: legacy.openings.length,
          assignmentsCount: legacy.assignments.length,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      await commitInChunks(ops3);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'assignments/batch3');
    }

    return sanitizeId(primaryAdmin.id, 'usr');
  }, []);

  // Auth state listener & server-authoritative RBAC resolution
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      purgeLegacyBrowserCaches();

      if (!user) {
        setFirebaseUser(null);
        setMyStaffId(null);
        setSessionCapabilities(DEFAULT_CAPABILITIES);
        setAdminDirectoryActive(false);
        setStaffProfilesRaw([]);
        setStaffPrivateMap({});
        setOpenings([]);
        setAssignments([]);
        setNotifications([]);
        setDayOffs([]);
        setJoinRequests([]);
        setTakeawayKiosks([]);
        setKioskShifts([]);
        setKioskAttendances([]);
        setKioskFeedbacks([]);
        setAuthGateState('signed-out');
        setIsBooting(false);
        return;
      }

      setFirebaseUser(user);

      if (!user.emailVerified || !user.email) {
        setSessionCapabilities(DEFAULT_CAPABILITIES);
        setAdminDirectoryActive(false);
        setAuthGateState('unverified-email');
        setIsBooting(false);
        return;
      }

      setIsBooting(true);
      const email = user.email.toLowerCase();

      const resolveSessionFromFirestore = async (): Promise<SessionCapabilities> => {
        const [adminSnap, memberSnap] = await Promise.all([
          getDoc(doc(db, 'admins', user.uid)).catch(() => null),
          getDoc(doc(db, 'members', user.uid)).catch(() => null),
        ]);
        const memberData = memberSnap?.exists() ? memberSnap.data() : null;
        const staffId =
          memberData && typeof memberData.staffId === 'string' && memberData.staffId.trim()
            ? memberData.staffId.trim()
            : null;

        if (adminSnap?.exists()) {
          return {
            isActive: true,
            role: 'admin',
            canManageSchedule: true,
            canScheduleOpenings: true,
            canManageTakeawayChain: true,
            canManageAssignedKiosks: true,
            assignedKioskIds: [],
            canManageUsers: true,
            isBootstrapSession: true,
            staffId,
          };
        }

        if (memberData) {
          const isActive = memberData.isActive === true;
          const role = normalizeUserRole(memberData.role as LegacyUserRole);
          const assignedKioskIds =
            isActive && role === 'store_manager' ? sanitizeKioskIds(memberData.assignedKioskIds) : [];
          const canManageChain = isActive && isChainOperatorRole(role);
          return {
            isActive,
            role,
            canManageSchedule: canManageChain,
            canScheduleOpenings: Boolean(
              isActive && resolveCanScheduleOpenings(role, memberData.canScheduleOpenings)
            ),
            canManageTakeawayChain: canManageChain,
            canManageAssignedKiosks:
              canManageChain ||
              Boolean(isActive && role === 'store_manager' && assignedKioskIds.length > 0),
            assignedKioskIds,
            canManageUsers: Boolean(isActive && role === 'admin'),
            isBootstrapSession: false,
            staffId,
          };
        }

        // First-time bootstrap admin check enforced strictly by Firestore Security Rules
        try {
          await setDoc(doc(db, 'admins', user.uid), {
            uid: user.uid,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
          });
          return {
            isActive: true,
            role: 'admin',
            canManageSchedule: true,
            canScheduleOpenings: true,
            canManageTakeawayChain: true,
            canManageAssignedKiosks: true,
            assignedKioskIds: [],
            canManageUsers: true,
            isBootstrapSession: true,
            staffId,
          };
        } catch {
          return DEFAULT_CAPABILITIES;
        }
      };

      const fetchServerSession = async (refresh = false): Promise<SessionCapabilities> => {
        try {
          const idToken = await user.getIdToken();
          const resp = await fetch(`/api/auth/session-context${refresh ? '?refresh=1' : ''}`, {
            headers: { Authorization: `Bearer ${idToken}` },
          });
          const contentType = (resp.headers.get('content-type') || '').toLowerCase();
          if (resp.ok && contentType.includes('application/json')) {
            const serverCaps = (await resp.json()) as Partial<SessionCapabilities>;
            const role = normalizeUserRole(serverCaps.role);
            const assignedKioskIds = sanitizeKioskIds(serverCaps.assignedKioskIds);
            return {
              isActive: Boolean(serverCaps.isActive),
              role,
              canManageSchedule: Boolean(serverCaps.canManageSchedule),
              canScheduleOpenings: Boolean(serverCaps.canScheduleOpenings),
              canManageTakeawayChain: Boolean(
                serverCaps.canManageTakeawayChain ?? serverCaps.canManageSchedule
              ),
              canManageAssignedKiosks: Boolean(
                serverCaps.canManageAssignedKiosks ??
                  serverCaps.canManageSchedule ??
                  (role === 'store_manager' && assignedKioskIds.length > 0)
              ),
              assignedKioskIds,
              canManageUsers: Boolean(serverCaps.canManageUsers),
              isBootstrapSession: Boolean(serverCaps.isBootstrapSession),
              staffId: serverCaps.staffId ?? null,
            };
          }
          // Static hosting (.ai.studio) serves index.html or 404 for /api/* -> resolve via Firestore + Rules
          if (!contentType.includes('application/json') || resp.status === 404 || resp.status === 405) {
            return await resolveSessionFromFirestore();
          }
        } catch {
          // Network/proxy error on /api/auth/session-context -> fall back cleanly to Firestore + Rules
        }
        return await resolveSessionFromFirestore();
      };

      try {
        let caps = await fetchServerSession(true);

        if (caps.isBootstrapSession) {
          const staffId = await runInitialLegacyMigration(user);
          const nextCaps: SessionCapabilities = {
            ...caps,
            isActive: true,
            role: 'admin',
            canManageSchedule: true,
            canScheduleOpenings: true,
            canManageTakeawayChain: true,
            canManageAssignedKiosks: true,
            assignedKioskIds: [],
            canManageUsers: true,
            staffId,
          };
          setSessionCapabilities(nextCaps);
          setMyStaffId(staffId);
          setAuthGateState('ready');
          setIsBooting(false);
          return;
        }

        // Standard staff/manager: check members/{uid} or claim pre-issued emailInvite
        let memberSnap = await getDoc(doc(db, 'members', user.uid)).catch(() => null);
        if (!memberSnap?.exists()) {
          const inviteSnap = await getDocs(
            query(collection(db, 'emailInvites'), where('email', '==', email), limit(1))
          );
          if (!inviteSnap.empty) {
            const inviteDoc = inviteSnap.docs[0];
            const inviteData = inviteDoc.data();
            const targetStaffId = String(inviteData.staffId || '');
            const inviteRole = normalizeUserRole(inviteData.role);
            const inviteCanSchedule = resolveCanScheduleOpenings(
              inviteRole,
              inviteData.canScheduleOpenings
            );
            const inviteAssignedKioskIds =
              inviteRole === 'store_manager' ? sanitizeKioskIds(inviteData.assignedKioskIds) : [];
            await setDoc(doc(db, 'members', user.uid), {
              uid: user.uid,
              staffId: targetStaffId,
              role: inviteRole,
              canScheduleOpenings: inviteCanSchedule,
              assignedKioskIds: inviteAssignedKioskIds,
              isActive: true,
              inviteId: inviteDoc.id,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            try {
              const staffSnap = await getDoc(doc(db, 'staffProfiles', targetStaffId));
              const claimBatch = writeBatch(db);
              if (staffSnap.exists() && !staffSnap.data().linkedUid) {
                const existingTeam = Array.isArray(staffSnap.data().teamUids)
                  ? (staffSnap.data().teamUids as string[])
                  : [];
                claimBatch.update(doc(db, 'staffProfiles', targetStaffId), {
                  linkedUid: user.uid,
                  teamUids: boundTeamUids([...existingTeam, user.uid]),
                  updatedAt: serverTimestamp(),
                });
                claimBatch.update(doc(db, 'staffPrivate', targetStaffId), {
                  linkedUid: user.uid,
                  updatedAt: serverTimestamp(),
                });
              }
              claimBatch.delete(doc(db, 'emailInvites', inviteDoc.id));
              await claimBatch.commit();
            } catch {
              await deleteDoc(doc(db, 'emailInvites', inviteDoc.id)).catch(() => {});
            }

            // Backfill pre-assigned assignments, kiosk shifts & notifications owned by this invited staffId
            if (targetStaffId) {
              try {
                const [myAsgSnap, myNotifSnap, myKioskShiftSnap] = await Promise.all([
                  getDocs(query(collection(db, 'assignments'), where('userId', '==', targetStaffId))),
                  getDocs(query(collection(db, 'notifications'), where('recipientUserId', '==', targetStaffId))),
                  getDocs(query(collection(db, 'kioskShifts'), where('userId', '==', targetStaffId))).catch(() => null),
                ]);
                const claimBackfillOps: Array<(batch: WriteBatch) => void> = [];
                for (const d of myAsgSnap.docs) {
                  const data = d.data();
                  const existingTeam = Array.isArray(data.teamUids) ? (data.teamUids as string[]) : [];
                  if (data.assigneeUid !== user.uid || !existingTeam.includes(user.uid)) {
                    claimBackfillOps.push((batch) =>
                      batch.update(d.ref, {
                        assigneeUid: user.uid,
                        teamUids: boundTeamUids([...existingTeam, user.uid]),
                        updatedAt: serverTimestamp(),
                      })
                    );
                  }
                }
                if (myKioskShiftSnap) {
                  for (const d of myKioskShiftSnap.docs) {
                    const data = d.data();
                    if (data.assigneeUid !== user.uid) {
                      claimBackfillOps.push((batch) =>
                        batch.update(d.ref, {
                          assigneeUid: user.uid,
                          updatedAt: serverTimestamp(),
                        })
                      );
                    }
                  }
                }
                for (const d of myNotifSnap.docs) {
                  const data = d.data();
                  if (data.recipientUid !== user.uid) {
                    claimBackfillOps.push((batch) =>
                      batch.update(d.ref, {
                        recipientUid: user.uid,
                        updatedAt: serverTimestamp(),
                      })
                    );
                  }
                }
                await commitInChunks(claimBackfillOps);
              } catch {
                // Best-effort backfill; client listeners also hydrate by staffId
              }
            }

            memberSnap = await getDoc(doc(db, 'members', user.uid));
            caps = await fetchServerSession(true);
          }
        }

        if (caps.isActive && caps.staffId) {
          setSessionCapabilities(caps);
          setMyStaffId(caps.staffId);
          setAuthGateState('ready');
        } else if (memberSnap?.exists()) {
          const data = memberSnap.data();
          if (data.isActive !== true) {
            setSessionCapabilities(DEFAULT_CAPABILITIES);
            setAuthGateState('inactive');
          } else {
            const refreshedCaps = await fetchServerSession(true);
            setSessionCapabilities(refreshedCaps);
            setMyStaffId(String(data.staffId));
            setAuthGateState('ready');
          }
        } else {
          setSessionCapabilities(DEFAULT_CAPABILITIES);
          const reqSnap = await getDoc(doc(db, 'joinRequests', user.uid)).catch(() => null);
          setJoinRequestStatus(reqSnap?.exists() ? 'pending' : 'none');
          setAuthGateState('needs-link');
        }
      } catch (err) {
        setFatalError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        setIsBooting(false);
      }
    });

    return () => unsubscribe();
  }, [runInitialLegacyMigration]);

  // Real-time Firestore onSnapshot listeners once authenticated & authorized
  useEffect(() => {
    if (!firebaseUser || authGateState !== 'ready' || !myStaffId) {
      setWsConnected(false);
      setOpeningsLoaded(false);
      setAssignmentsLoaded(false);
      return;
    }

    const uid = firebaseUser.uid;
    let isDisposed = false;
    initialNotifLoadedRef.current = false;
    seenNotifIdsRef.current = new Set();

    const teamProfilesMap = new Map<string, RawStaffProfile>();
    const extraProfilesMap = new Map<string, RawStaffProfile>();
    const attemptedProfileIds = new Set<string>();

    const teamOpeningsMap = new Map<string, OpeningEvent>();
    const extraOpeningsMap = new Map<string, OpeningEvent>();
    const attemptedOpeningIds = new Set<string>();

    const teamAsgsMap = new Map<string, Assignment>();
    const ownAsgsMap = new Map<string, Assignment>();

    const emitProfiles = () => {
      const merged = new Map<string, RawStaffProfile>(extraProfilesMap);
      for (const [id, profile] of teamProfilesMap.entries()) {
        merged.set(id, profile);
      }
      setStaffProfilesRaw(Array.from(merged.values()));
    };

    const emitOpenings = () => {
      const merged = new Map<string, OpeningEvent>(extraOpeningsMap);
      for (const [id, op] of teamOpeningsMap.entries()) {
        merged.set(id, op);
      }
      setOpenings(sortOpeningsList(Array.from(merged.values())));
    };

    const hydrateMissingOpeningsAndProfiles = (mergedAsgs: Assignment[]) => {
      if (sessionCapabilities.canManageSchedule) return;
      const missingOpeningIds = Array.from(
        new Set(
          mergedAsgs
            .map((a) => a.openingId)
            .filter(
              (opId) =>
                opId &&
                !teamOpeningsMap.has(opId) &&
                !extraOpeningsMap.has(opId) &&
                !attemptedOpeningIds.has(opId)
            )
        )
      );
      if (missingOpeningIds.length > 0) {
        for (const opId of missingOpeningIds) attemptedOpeningIds.add(opId);
        void Promise.all(
          missingOpeningIds.map((opId) => getDoc(doc(db, 'openings', opId)).catch(() => null))
        ).then((snaps) => {
          if (isDisposed) return;
          let added = false;
          for (const snap of snaps) {
            if (snap?.exists()) {
              extraOpeningsMap.set(snap.id, mapOpeningDoc(snap));
              added = true;
            }
          }
          if (added) emitOpenings();
        });
      }

      const missingUserIds = Array.from(
        new Set(
          mergedAsgs
            .map((a) => a.userId)
            .filter(
              (uId) =>
                uId &&
                !teamProfilesMap.has(uId) &&
                !extraProfilesMap.has(uId) &&
                !attemptedProfileIds.has(uId)
            )
        )
      );
      if (missingUserIds.length > 0) {
        for (const uId of missingUserIds) attemptedProfileIds.add(uId);
        void Promise.all(
          missingUserIds.map((uId) => getDoc(doc(db, 'staffProfiles', uId)).catch(() => null))
        ).then((snaps) => {
          if (isDisposed) return;
          let added = false;
          for (const snap of snaps) {
            if (snap?.exists()) {
              extraProfilesMap.set(snap.id, mapStaffProfileDoc(snap));
              added = true;
            }
          }
          if (added) emitProfiles();
        });
      }
    };

    const emitAssignments = () => {
      const merged = new Map<string, Assignment>(ownAsgsMap);
      for (const [id, asg] of teamAsgsMap.entries()) {
        merged.set(id, asg);
      }
      const list = sortAssignmentsList(Array.from(merged.values()));
      setAssignments(list);
      setAssignmentsLoaded(true);
      hydrateMissingOpeningsAndProfiles(list);
    };

    const profilesQuery = sessionCapabilities.canManageSchedule
      ? collection(db, 'staffProfiles')
      : query(collection(db, 'staffProfiles'), where('teamUids', 'array-contains', uid));

    const unsubProfiles = onSnapshot(
      profilesQuery,
      (snap) => {
        teamProfilesMap.clear();
        for (const d of snap.docs) {
          teamProfilesMap.set(d.id, mapStaffProfileDoc(d));
        }
        emitProfiles();
        setWsConnected(true);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'staffProfiles');
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const openingsQuery = sessionCapabilities.canManageSchedule
      ? collection(db, 'openings')
      : query(collection(db, 'openings'), where('teamUids', 'array-contains', uid));

    const unsubOpenings = onSnapshot(
      openingsQuery,
      (snap) => {
        teamOpeningsMap.clear();
        for (const d of snap.docs) {
          teamOpeningsMap.set(d.id, mapOpeningDoc(d));
        }
        emitOpenings();
        setOpeningsLoaded(true);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'openings');
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const assignmentsQuery = sessionCapabilities.canManageSchedule
      ? collection(db, 'assignments')
      : query(collection(db, 'assignments'), where('teamUids', 'array-contains', uid));

    const unsubAssignments = onSnapshot(
      assignmentsQuery,
      (snap) => {
        teamAsgsMap.clear();
        for (const d of snap.docs) {
          teamAsgsMap.set(d.id, mapAssignmentDoc(d));
        }
        emitAssignments();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'assignments');
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    // Secondary listener for non-manager staff so pre-sync / pre-claim assignments by staffId are immediately visible
    const unsubOwnAssignments = sessionCapabilities.canManageSchedule
      ? () => {}
      : onSnapshot(
          query(collection(db, 'assignments'), where('userId', '==', myStaffId)),
          (snap) => {
            ownAsgsMap.clear();
            for (const d of snap.docs) {
              ownAsgsMap.set(d.id, mapAssignmentDoc(d));
            }
            emitAssignments();
          },
          () => {
            // Best-effort secondary listener
          }
        );

    // Best-effort one-time claim of any notifications addressed to myStaffId whose recipientUid was still ''
    if (!sessionCapabilities.canManageSchedule && myStaffId) {
      void getDocs(
        query(collection(db, 'notifications'), where('recipientUserId', '==', myStaffId))
      )
        .then(async (snap) => {
          if (isDisposed || snap.empty) return;
          const claimOps: Array<(batch: WriteBatch) => void> = [];
          for (const d of snap.docs) {
            if (d.data().recipientUid === '') {
              claimOps.push((batch) =>
                batch.update(d.ref, { recipientUid: uid, updatedAt: serverTimestamp() })
              );
            }
          }
          await commitInChunks(claimOps);
        })
        .catch(() => {});
    }

    const notifsQuery = query(collection(db, 'notifications'), where('recipientUid', '==', uid));
    const unsubNotifs = onSnapshot(
      notifsQuery,
      (snap) => {
        const list = sortNotificationsList(snap.docs.map(mapNotificationDoc));

        if (!initialNotifLoadedRef.current) {
          for (const item of list) {
            seenNotifIdsRef.current.add(item.id);
          }
          initialNotifLoadedRef.current = true;
        } else {
          for (const item of list) {
            if (!seenNotifIdsRef.current.has(item.id)) {
              seenNotifIdsRef.current.add(item.id);
              if (!item.isRead) {
                void triggerDeviceNotificationAlert(item.type, item.requiresConfirmation);

                const prefs = getDeviceNotificationPrefs();
                if (prefs.popupEnabled) {
                  enqueuePopup({
                    id: item.id,
                    notificationId: item.id,
                    type: item.type,
                    title: item.title,
                    message: item.message,
                    openingId: item.openingId,
                    requiresConfirmation: item.requiresConfirmation,
                    createdAt: item.createdAt,
                  });
                }

                pushToast({
                  title: item.title,
                  message: item.message,
                  tone:
                    item.type === 'cancelled'
                      ? 'error'
                      : item.requiresConfirmation
                      ? 'warning'
                      : 'info',
                  openingId: item.openingId,
                  requiresConfirmation: item.requiresConfirmation,
                });

                if (
                  typeof Notification !== 'undefined' &&
                  Notification.permission === 'granted' &&
                  typeof document !== 'undefined' &&
                  document.visibilityState === 'hidden'
                ) {
                  const tag = item.openingId
                    ? `hcn-${item.openingId}`
                    : item.kioskId
                    ? `hcn-kiosk-${item.kioskId}`
                    : `hcn-${item.id}`;
                  const tone = resolveNotificationTone(item.type, item.requiresConfirmation);
                  const notifOptions = {
                    body: item.message,
                    icon: '/pwa-192x192.png',
                    badge: '/pwa-192x192.png',
                    tag,
                    renotify: true,
                    silent: false,
                    requireInteraction: item.requiresConfirmation,
                    vibrate: getVibrationPattern(tone),
                    data: {
                      url: '/',
                      openingId: item.openingId || null,
                    },
                  } as NotificationOptions & { vibrate?: number[]; renotify?: boolean };

                  if ('serviceWorker' in navigator) {
                    void navigator.serviceWorker.ready
                      .then((reg) => reg.showNotification(item.title, notifOptions))
                      .catch(() => {
                        try {
                          new Notification(item.title, { body: item.message, tag });
                        } catch {
                          // Ignore browser notification limits
                        }
                      });
                  } else {
                    try {
                      new Notification(item.title, { body: item.message, tag });
                    } catch {
                      // Ignore iframe notification limits
                    }
                  }
                }
              }
            }
          }
        }
        setNotifications(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'notifications');
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const dayOffsQuery = sessionCapabilities.canManageSchedule
      ? collection(db, 'staffDayOffs')
      : query(collection(db, 'staffDayOffs'), where('teamUids', 'array-contains', uid));

    const unsubDayOffs = onSnapshot(
      dayOffsQuery,
      (snap) => {
        setDayOffs(sortDayOffsList(snap.docs.map(mapDayOffDoc)));
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'staffDayOffs');
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    // Takeaway Kiosks, Shifts, Attendances & Feedbacks listeners scoped by role
    const isChainTakeaway = sessionCapabilities.canManageTakeawayChain;
    const isStoreMgr = sessionCapabilities.role === 'store_manager';

    const kiosksQuery = isChainTakeaway
      ? collection(db, 'takeawayKiosks')
      : isStoreMgr
      ? query(collection(db, 'takeawayKiosks'), where('managerUids', 'array-contains', uid))
      : query(collection(db, 'takeawayKiosks'), where('viewerUids', 'array-contains', uid));

    const unsubKiosks = onSnapshot(
      kiosksQuery,
      (snap) => {
        setTakeawayKiosks(sortTakeawayKiosksList(snap.docs.map(mapTakeawayKioskDoc)));
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'takeawayKiosks');
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const mgrShiftsMap = new Map<string, KioskShift>();
    const ownShiftsMap = new Map<string, KioskShift>();
    const emitKioskShifts = () => {
      const merged = new Map<string, KioskShift>(ownShiftsMap);
      for (const [id, shift] of mgrShiftsMap.entries()) merged.set(id, shift);
      setKioskShifts(sortKioskShiftsList(Array.from(merged.values())));
    };

    const primaryShiftsQuery = isChainTakeaway
      ? collection(db, 'kioskShifts')
      : isStoreMgr
      ? query(collection(db, 'kioskShifts'), where('managerUids', 'array-contains', uid))
      : query(collection(db, 'kioskShifts'), where('userId', '==', myStaffId));

    const unsubKioskShiftsPrimary = onSnapshot(
      primaryShiftsQuery,
      (snap) => {
        mgrShiftsMap.clear();
        for (const d of snap.docs) mgrShiftsMap.set(d.id, mapKioskShiftDoc(d));
        emitKioskShifts();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'kioskShifts');
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const unsubKioskShiftsOwn = isStoreMgr
      ? onSnapshot(
          query(collection(db, 'kioskShifts'), where('userId', '==', myStaffId)),
          (snap) => {
            ownShiftsMap.clear();
            for (const d of snap.docs) ownShiftsMap.set(d.id, mapKioskShiftDoc(d));
            emitKioskShifts();
          },
          () => {}
        )
      : () => {};

    const mgrAttMap = new Map<string, KioskAttendance>();
    const ownAttMap = new Map<string, KioskAttendance>();
    const emitKioskAttendances = () => {
      const merged = new Map<string, KioskAttendance>(ownAttMap);
      for (const [id, att] of mgrAttMap.entries()) merged.set(id, att);
      setKioskAttendances(sortKioskAttendancesList(Array.from(merged.values())));
    };

    const primaryAttQuery = isChainTakeaway
      ? collection(db, 'kioskAttendances')
      : isStoreMgr
      ? query(collection(db, 'kioskAttendances'), where('managerUids', 'array-contains', uid))
      : query(collection(db, 'kioskAttendances'), where('userId', '==', myStaffId));

    const unsubKioskAttendancesPrimary = onSnapshot(
      primaryAttQuery,
      (snap) => {
        mgrAttMap.clear();
        for (const d of snap.docs) mgrAttMap.set(d.id, mapKioskAttendanceDoc(d));
        emitKioskAttendances();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'kioskAttendances');
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const unsubKioskAttendancesOwn = isStoreMgr
      ? onSnapshot(
          query(collection(db, 'kioskAttendances'), where('userId', '==', myStaffId)),
          (snap) => {
            ownAttMap.clear();
            for (const d of snap.docs) ownAttMap.set(d.id, mapKioskAttendanceDoc(d));
            emitKioskAttendances();
          },
          () => {}
        )
      : () => {};

    const mgrFbMap = new Map<string, KioskFeedback>();
    const ownFbMap = new Map<string, KioskFeedback>();
    const emitKioskFeedbacks = () => {
      const merged = new Map<string, KioskFeedback>(ownFbMap);
      for (const [id, fb] of mgrFbMap.entries()) merged.set(id, fb);
      setKioskFeedbacks(sortKioskFeedbacksList(Array.from(merged.values())));
    };

    const primaryFbQuery = isChainTakeaway
      ? collection(db, 'kioskFeedbacks')
      : isStoreMgr
      ? query(collection(db, 'kioskFeedbacks'), where('managerUids', 'array-contains', uid))
      : query(collection(db, 'kioskFeedbacks'), where('userId', '==', myStaffId));

    const unsubKioskFeedbacksPrimary = onSnapshot(
      primaryFbQuery,
      (snap) => {
        mgrFbMap.clear();
        for (const d of snap.docs) mgrFbMap.set(d.id, mapKioskFeedbackDoc(d));
        emitKioskFeedbacks();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'kioskFeedbacks');
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const unsubKioskFeedbacksOwn = isStoreMgr
      ? onSnapshot(
          query(collection(db, 'kioskFeedbacks'), where('userId', '==', myStaffId)),
          (snap) => {
            ownFbMap.clear();
            for (const d of snap.docs) ownFbMap.set(d.id, mapKioskFeedbackDoc(d));
            emitKioskFeedbacks();
          },
          () => {}
        )
      : () => {};

    // Live members/{uid} listener so Admin role/active/assignedKioskIds changes apply immediately
    const unsubMember = sessionCapabilities.isBootstrapSession
      ? () => {}
      : onSnapshot(
          doc(db, 'members', uid),
          (memberDoc) => {
            if (!memberDoc.exists()) return;
            const data = memberDoc.data();
            const nextIsActive = data.isActive === true;
            const nextRole = normalizeUserRole(data.role as LegacyUserRole);
            const nextStaffId = String(data.staffId || '');
            const nextAssignedKiosks =
              nextIsActive && nextRole === 'store_manager'
                ? sanitizeKioskIds(data.assignedKioskIds)
                : [];
            const nextCanManageSchedule = nextIsActive && isChainOperatorRole(nextRole);
            const nextCanScheduleOpenings =
              nextIsActive && resolveCanScheduleOpenings(nextRole, data.canScheduleOpenings);
            const nextCanManageTakeawayChain = nextCanManageSchedule;
            const nextCanManageAssignedKiosks =
              nextCanManageTakeawayChain ||
              Boolean(nextIsActive && nextRole === 'store_manager' && nextAssignedKiosks.length > 0);
            const nextCanManageUsers = nextIsActive && nextRole === 'admin';

            if (!nextIsActive) {
              setSessionCapabilities(DEFAULT_CAPABILITIES);
              setAdminDirectoryActive(false);
              setAuthGateState('inactive');
              void apiFetch('/api/auth/session-context?refresh=1').catch(() => {});
              return;
            }

            const kiosksSig = nextAssignedKiosks.join(',');
            const prevKiosksSig = sessionCapabilities.assignedKioskIds.join(',');

            if (
              nextRole !== sessionCapabilities.role ||
              nextCanManageSchedule !== sessionCapabilities.canManageSchedule ||
              nextCanScheduleOpenings !== sessionCapabilities.canScheduleOpenings ||
              nextCanManageTakeawayChain !== sessionCapabilities.canManageTakeawayChain ||
              nextCanManageAssignedKiosks !== sessionCapabilities.canManageAssignedKiosks ||
              nextCanManageUsers !== sessionCapabilities.canManageUsers ||
              kiosksSig !== prevKiosksSig ||
              (nextStaffId && nextStaffId !== myStaffId)
            ) {
              setSessionCapabilities((prev) => ({
                ...prev,
                isActive: true,
                role: nextRole,
                canManageSchedule: nextCanManageSchedule,
                canScheduleOpenings: nextCanScheduleOpenings,
                canManageTakeawayChain: nextCanManageTakeawayChain,
                canManageAssignedKiosks: nextCanManageAssignedKiosks,
                assignedKioskIds: nextAssignedKiosks,
                canManageUsers: nextCanManageUsers,
                staffId: nextStaffId || prev.staffId,
              }));
              if (nextStaffId && nextStaffId !== myStaffId) {
                setMyStaffId(nextStaffId);
              }
              void apiFetch('/api/auth/session-context?refresh=1').catch(() => {});
            }
          },
          () => {
            // Ignore transient member listener errors
          }
        );

    return () => {
      isDisposed = true;
      unsubProfiles();
      unsubOpenings();
      unsubAssignments();
      unsubOwnAssignments();
      unsubNotifs();
      unsubDayOffs();
      unsubKiosks();
      unsubKioskShiftsPrimary();
      unsubKioskShiftsOwn();
      unsubKioskAttendancesPrimary();
      unsubKioskAttendancesOwn();
      unsubKioskFeedbacksPrimary();
      unsubKioskFeedbacksOwn();
      unsubMember();
    };
  }, [
    firebaseUser,
    authGateState,
    myStaffId,
    sessionCapabilities.isBootstrapSession,
    sessionCapabilities.role,
    sessionCapabilities.canManageSchedule,
    sessionCapabilities.canScheduleOpenings,
    sessionCapabilities.canManageTakeawayChain,
    sessionCapabilities.canManageAssignedKiosks,
    sessionCapabilities.assignedKioskIds,
    sessionCapabilities.canManageUsers,
    pushToast,
    enqueuePopup,
    apiFetch,
  ]);

  // Hydrate cloud reminderSchedules, sentReminders & pushDevices into server reminder store once per session
  const hydratedUidRef = useRef<string | null>(null);
  useEffect(() => {
    if (!firebaseUser || authGateState !== 'ready') {
      hydratedUidRef.current = null;
      return;
    }
    if (hydratedUidRef.current === firebaseUser.uid) return;
    hydratedUidRef.current = firebaseUser.uid;
    void apiFetch('/api/reminders/hydrate', { method: 'POST' }).catch(() => {});
  }, [firebaseUser, authGateState, apiFetch]);

  // Lazy-load staffPrivate (emails/phones) & joinRequests ONLY when an authorized Admin opens AdminUsersView
  useEffect(() => {
    if (
      !firebaseUser ||
      authGateState !== 'ready' ||
      !sessionCapabilities.canManageUsers ||
      !adminDirectoryActive
    ) {
      setStaffPrivateMap({});
      setJoinRequests([]);
      return;
    }

    const unsubPrivate = onSnapshot(
      collection(db, 'staffPrivate'),
      (snap) => {
        const map: Record<string, RawPrivateInfo> = {};
        for (const d of snap.docs) {
          const data = d.data();
          map[d.id] = {
            staffId: d.id,
            phone: String(data.phone || ''),
            email: String(data.email || ''),
            linkedUid: String(data.linkedUid || ''),
          };
        }
        setStaffPrivateMap(map);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'staffPrivate');
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const unsubJoinRequests = onSnapshot(
      collection(db, 'joinRequests'),
      (snap) => {
        const reqs = snap.docs.map(mapJoinRequestDoc).filter((r) => r.status === 'pending');
        setJoinRequests(reqs);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'joinRequests');
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    return () => {
      unsubPrivate();
      unsubJoinRequests();
      setStaffPrivateMap({});
      setJoinRequests([]);
    };
  }, [
    firebaseUser,
    authGateState,
    sessionCapabilities.canManageUsers,
    adminDirectoryActive,
  ]);

  // Sync active openings & per-date staff assignments (excluding busy staff) to server + Firestore reminderSchedules
  const lastReminderCloudSigRef = useRef<string>('');
  useEffect(() => {
    if (!firebaseUser) {
      lastReminderCloudSigRef.current = '';
      return;
    }
    try {
      lastReminderCloudSigRef.current =
        window.localStorage.getItem(`${REMINDER_SIG_STORAGE_PREFIX}${firebaseUser.uid}`) || '';
    } catch {
      lastReminderCloudSigRef.current = '';
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (!firebaseUser || authGateState !== 'ready' || !openingsLoaded || !assignmentsLoaded) return;
    if (!sessionCapabilities.canScheduleOpenings) return;

    const timer = window.setTimeout(() => {
      const payload = buildReminderSchedulePayload(openings, assignments);

      void apiFetch('/api/reminders/sync', {
        method: 'POST',
        body: JSON.stringify({ openings: payload, replaceAll: true }),
      }).catch(() => {});

      const cloudSig = JSON.stringify({ payload, teamUids: activeTeamUids });
      if (cloudSig !== lastReminderCloudSigRef.current) {
        lastReminderCloudSigRef.current = cloudSig;
        void (async () => {
          try {
            const validIds = new Set(payload.map((p) => p.id));
            const existingSnap = await getDocs(collection(db, 'reminderSchedules')).catch(() => null);
            const staleIds = existingSnap
              ? existingSnap.docs.map((d) => d.id).filter((id) => !validIds.has(id))
              : [];

            const ops: Array<(batch: WriteBatch) => void> = [
              ...staleIds.map(
                (id) => (batch: WriteBatch) => {
                  batch.delete(doc(db, 'reminderSchedules', id));
                }
              ),
              ...payload.map((item) => (batch: WriteBatch) => {
                const boundedPerDate: Record<string, string[]> = {};
                for (const [dateKey, staffList] of Object.entries(item.perDateStaff).slice(0, 120)) {
                  boundedPerDate[dateKey] = staffList.slice(0, 100);
                }
                batch.set(doc(db, 'reminderSchedules', item.id), {
                  id: item.id,
                  openingId: item.id,
                  customerName: clampString(item.customerName, 160),
                  locationName: clampString(item.locationName, 160),
                  address: clampString(item.address, 400),
                  startDate: item.startDate,
                  endDate: item.endDate,
                  status: item.status,
                  recipientStaffIds: item.recipientStaffIds.slice(0, 100),
                  perDateStaff: boundedPerDate,
                  teamUids: activeTeamUids,
                  updatedAt: serverTimestamp(),
                });
              }),
            ];

            await commitInChunks(ops);
            try {
              window.localStorage.setItem(
                `${REMINDER_SIG_STORAGE_PREFIX}${firebaseUser.uid}`,
                cloudSig
              );
            } catch {
              // Ignore storage quota errors
            }
          } catch {
            lastReminderCloudSigRef.current = '';
          }
        })();
      }
    }, 600);

    return () => window.clearTimeout(timer);
  }, [
    firebaseUser,
    authGateState,
    openingsLoaded,
    assignmentsLoaded,
    sessionCapabilities.canScheduleOpenings,
    openings,
    assignments,
    activeTeamUids,
    apiFetch,
  ]);

  const loginWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const submitJoinRequest = useCallback(
    async (details?: { displayName?: string; phone?: string; note?: string }) => {
      const user = auth.currentUser;
      if (!user || !user.email) return;
      const displayName = clampString(
        details?.displayName || user.displayName || user.email.split('@')[0],
        120
      );
      const phone = clampString(details?.phone || '', 40);
      const note = clampString(details?.note || '', 200);
      try {
        await setDoc(doc(db, 'joinRequests', user.uid), {
          uid: user.uid,
          email: user.email.toLowerCase(),
          displayName,
          phone,
          note,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setJoinRequestStatus('pending');
        pushToast({
          title: 'Đã gửi yêu cầu kích hoạt',
          message: 'Quản trị viên sẽ duyệt tài khoản và cấp vai trò cho bạn.',
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `joinRequests/${user.uid}`);
      }
    },
    [pushToast]
  );

  const logout = useCallback(async () => {
    purgeLegacyBrowserCaches();
    setAdminDirectoryActive(false);
    setSessionCapabilities(DEFAULT_CAPABILITIES);
    setStaffPrivateMap({});
    setJoinRequests([]);
    setTakeawayKiosks([]);
    setKioskShifts([]);
    setKioskAttendances([]);
    setKioskFeedbacks([]);
    await signOut(auth);
  }, []);

  const fetchSnapshot = useCallback(async () => {
    if (!firebaseUser || authGateState !== 'ready' || !myStaffId) return;
    const uid = firebaseUser.uid;
    try {
      const canManage = sessionCapabilities.canManageSchedule;
      const isChainTakeaway = sessionCapabilities.canManageTakeawayChain;
      const isStoreMgr = sessionCapabilities.role === 'store_manager';

      const [
        profilesSnap,
        openingsSnap,
        asgsSnap,
        ownAsgsSnap,
        notifsSnap,
        dayOffsSnap,
        kiosksSnap,
        kioskShiftsSnap,
        kioskAttSnap,
        kioskFbSnap,
      ] = await Promise.all([
        getDocs(
          canManage
            ? collection(db, 'staffProfiles')
            : query(collection(db, 'staffProfiles'), where('teamUids', 'array-contains', uid))
        ),
        getDocs(
          canManage
            ? collection(db, 'openings')
            : query(collection(db, 'openings'), where('teamUids', 'array-contains', uid))
        ),
        getDocs(
          canManage
            ? collection(db, 'assignments')
            : query(collection(db, 'assignments'), where('teamUids', 'array-contains', uid))
        ),
        canManage
          ? Promise.resolve(null)
          : getDocs(query(collection(db, 'assignments'), where('userId', '==', myStaffId))).catch(
              () => null
            ),
        getDocs(query(collection(db, 'notifications'), where('recipientUid', '==', uid))),
        getDocs(
          canManage
            ? collection(db, 'staffDayOffs')
            : query(collection(db, 'staffDayOffs'), where('teamUids', 'array-contains', uid))
        ),
        getDocs(
          isChainTakeaway
            ? collection(db, 'takeawayKiosks')
            : isStoreMgr
            ? query(collection(db, 'takeawayKiosks'), where('managerUids', 'array-contains', uid))
            : query(collection(db, 'takeawayKiosks'), where('viewerUids', 'array-contains', uid))
        ).catch(() => null),
        getDocs(
          isChainTakeaway
            ? collection(db, 'kioskShifts')
            : isStoreMgr
            ? query(collection(db, 'kioskShifts'), where('managerUids', 'array-contains', uid))
            : query(collection(db, 'kioskShifts'), where('userId', '==', myStaffId))
        ).catch(() => null),
        getDocs(
          isChainTakeaway
            ? collection(db, 'kioskAttendances')
            : isStoreMgr
            ? query(collection(db, 'kioskAttendances'), where('managerUids', 'array-contains', uid))
            : query(collection(db, 'kioskAttendances'), where('userId', '==', myStaffId))
        ).catch(() => null),
        getDocs(
          isChainTakeaway
            ? collection(db, 'kioskFeedbacks')
            : isStoreMgr
            ? query(collection(db, 'kioskFeedbacks'), where('managerUids', 'array-contains', uid))
            : query(collection(db, 'kioskFeedbacks'), where('userId', '==', myStaffId))
        ).catch(() => null),
      ]);

      const mergedAsgs = new Map<string, Assignment>();
      if (ownAsgsSnap) {
        for (const d of ownAsgsSnap.docs) {
          mergedAsgs.set(d.id, mapAssignmentDoc(d));
        }
      }
      for (const d of asgsSnap.docs) {
        mergedAsgs.set(d.id, mapAssignmentDoc(d));
      }
      const nextAssignments = sortAssignmentsList(Array.from(mergedAsgs.values()));

      const openingsMap = new Map<string, OpeningEvent>();
      for (const d of openingsSnap.docs) {
        openingsMap.set(d.id, mapOpeningDoc(d));
      }
      if (!canManage) {
        const missingOpIds = Array.from(
          new Set(nextAssignments.map((a) => a.openingId).filter((id) => id && !openingsMap.has(id)))
        );
        const extraSnaps = await Promise.all(
          missingOpIds.map((opId) => getDoc(doc(db, 'openings', opId)).catch(() => null))
        );
        for (const s of extraSnaps) {
          if (s?.exists()) {
            openingsMap.set(s.id, mapOpeningDoc(s));
          }
        }
      }

      setStaffProfilesRaw(profilesSnap.docs.map(mapStaffProfileDoc));
      setOpenings(sortOpeningsList(Array.from(openingsMap.values())));
      setAssignments(nextAssignments);
      setNotifications(sortNotificationsList(notifsSnap.docs.map(mapNotificationDoc)));
      setDayOffs(sortDayOffsList(dayOffsSnap.docs.map(mapDayOffDoc)));
      if (kiosksSnap) {
        setTakeawayKiosks(sortTakeawayKiosksList(kiosksSnap.docs.map(mapTakeawayKioskDoc)));
      }
      if (kioskShiftsSnap) {
        setKioskShifts(sortKioskShiftsList(kioskShiftsSnap.docs.map(mapKioskShiftDoc)));
      }
      if (kioskAttSnap) {
        setKioskAttendances(sortKioskAttendancesList(kioskAttSnap.docs.map(mapKioskAttendanceDoc)));
      }
      if (kioskFbSnap) {
        setKioskFeedbacks(sortKioskFeedbacksList(kioskFbSnap.docs.map(mapKioskFeedbackDoc)));
      }
      setWsConnected(true);
      void apiFetch('/api/reminders/hydrate', { method: 'POST' }).catch(() => {});

      pushToast({
        title: 'Đã làm mới dữ liệu đám mây',
        message: 'Lịch trình, phân công và dữ liệu Takeaway mới nhất đã được tải lại.',
        tone: 'info',
      });
    } catch {
      pushToast({
        title: 'Không thể làm mới dữ liệu',
        message: 'Vui lòng kiểm tra kết nối mạng và thử lại.',
        tone: 'warning',
      });
    }
  }, [
    firebaseUser,
    authGateState,
    myStaffId,
    sessionCapabilities.canManageSchedule,
    sessionCapabilities.canManageTakeawayChain,
    sessionCapabilities.role,
    apiFetch,
    pushToast,
  ]);

  const syncTeamUidsEverywhere = useCallback(
    async (extraUid?: string) => {
      if (!firebaseUser || (!sessionCapabilities.canScheduleOpenings && !sessionCapabilities.canManageUsers && !sessionCapabilities.canManageTakeawayChain)) {
        return;
      }
      const profilesSnap = await getDocs(collection(db, 'staffProfiles'));
      const freshProfiles = profilesSnap.docs.map((d) => {
        const data = d.data();
        const role = normalizeUserRole(data.role);
        return {
          id: String(data.id || d.id),
          role,
          isActive: Boolean(data.isActive),
          linkedUid: String(data.linkedUid || ''),
          assignedKioskIds: sanitizeKioskIds(data.assignedKioskIds),
        };
      });
      const staffUidMap = new Map(freshProfiles.map((p) => [p.id, p.linkedUid]));
      const freshUids = freshProfiles
        .filter((p) => p.isActive && p.linkedUid)
        .map((p) => p.linkedUid);
      const mergedUids = boundTeamUids([
        ...activeTeamUids,
        ...freshUids,
        ...(extraUid ? [extraUid] : []),
      ]);
      const mergedSet = new Set(mergedUids);

      const needsSync = (existingArr: unknown) => {
        if (!Array.isArray(existingArr)) return true;
        const set = new Set(existingArr as string[]);
        for (const u of mergedSet) {
          if (!set.has(u)) return true;
        }
        return false;
      };

      const hasExactUidSet = (existingArr: unknown, expected: string[]) => {
        if (!Array.isArray(existingArr)) return false;
        const set = new Set(existingArr as string[]);
        if (set.size !== expected.length) return false;
        return expected.every((u) => set.has(u));
      };

      const computeKioskManagerUids = (kioskId: string): string[] => {
        const uids = freshProfiles
          .filter(
            (p) =>
              p.isActive &&
              p.linkedUid &&
              (isChainOperatorRole(p.role) ||
                (p.role === 'store_manager' && p.assignedKioskIds.includes(kioskId)))
          )
          .map((p) => p.linkedUid);
        if (firebaseUser.uid) uids.push(firebaseUser.uid);
        return boundTeamUids(uids);
      };

      const computeKioskViewerUids = (kioskId: string): string[] => {
        const uids = freshProfiles
          .filter(
            (p) =>
              p.isActive &&
              p.linkedUid &&
              (p.role !== 'store_manager' || p.assignedKioskIds.includes(kioskId))
          )
          .map((p) => p.linkedUid);
        if (firebaseUser.uid) uids.push(firebaseUser.uid);
        return boundTeamUids(uids);
      };

      const [
        openingsSnap,
        asgsSnap,
        pushDevicesSnap,
        dayOffsSnap,
        notifsSnap,
        kiosksSnap,
        kioskShiftsSnap,
        kioskAttSnap,
        kioskFbSnap,
      ] = await Promise.all([
        getDocs(collection(db, 'openings')),
        getDocs(collection(db, 'assignments')),
        getDocs(collection(db, 'pushDevices')).catch(() => null),
        getDocs(collection(db, 'staffDayOffs')).catch(() => null),
        sessionCapabilities.canManageUsers
          ? getDocs(collection(db, 'notifications')).catch(() => null)
          : Promise.resolve(null),
        getDocs(collection(db, 'takeawayKiosks')).catch(() => null),
        getDocs(collection(db, 'kioskShifts')).catch(() => null),
        getDocs(collection(db, 'kioskAttendances')).catch(() => null),
        getDocs(collection(db, 'kioskFeedbacks')).catch(() => null),
      ]);

      const ops: Array<(batch: WriteBatch) => void> = [];

      for (const d of profilesSnap.docs) {
        if (needsSync(d.data().teamUids)) {
          ops.push((batch) =>
            batch.update(d.ref, { teamUids: mergedUids, updatedAt: serverTimestamp() })
          );
        }
      }

      for (const d of openingsSnap.docs) {
        if (needsSync(d.data().teamUids)) {
          ops.push((batch) =>
            batch.update(d.ref, { teamUids: mergedUids, updatedAt: serverTimestamp() })
          );
        }
      }

      for (const d of asgsSnap.docs) {
        const data = d.data();
        const expectedAssigneeUid = staffUidMap.get(String(data.userId || '')) || '';
        const currentAssigneeUid = String(data.assigneeUid || '');
        const teamOutdated = needsSync(data.teamUids);
        const assigneeOutdated = Boolean(expectedAssigneeUid && expectedAssigneeUid !== currentAssigneeUid);
        if (teamOutdated || assigneeOutdated) {
          ops.push((batch) =>
            batch.update(d.ref, {
              ...(teamOutdated ? { teamUids: mergedUids } : {}),
              ...(assigneeOutdated ? { assigneeUid: expectedAssigneeUid } : {}),
              updatedAt: serverTimestamp(),
            })
          );
        }
      }

      if (pushDevicesSnap) {
        for (const d of pushDevicesSnap.docs) {
          if (needsSync(d.data().teamUids)) {
            ops.push((batch) =>
              batch.update(d.ref, { teamUids: mergedUids, updatedAt: serverTimestamp() })
            );
          }
        }
      }

      if (dayOffsSnap) {
        for (const d of dayOffsSnap.docs) {
          const data = d.data();
          const scopedUids = resolveDayOffTeamUids({
            staffProfiles: freshProfiles,
            targetUserId: String(data.userId || ''),
            actorUid: firebaseUser.uid,
          });
          if (!hasExactUidSet(data.teamUids, scopedUids)) {
            ops.push((batch) =>
              batch.update(d.ref, { teamUids: scopedUids, updatedAt: serverTimestamp() })
            );
          }
        }
      }

      if (notifsSnap) {
        for (const d of notifsSnap.docs) {
          const data = d.data();
          const expectedUid = staffUidMap.get(String(data.recipientUserId || '')) || '';
          if (expectedUid && !data.recipientUid) {
            ops.push((batch) =>
              batch.update(d.ref, { recipientUid: expectedUid, updatedAt: serverTimestamp() })
            );
          }
        }
      }

      if (kiosksSnap) {
        for (const d of kiosksSnap.docs) {
          const data = d.data();
          const nextMgrs = computeKioskManagerUids(d.id);
          const nextViewers = computeKioskViewerUids(d.id);
          if (!hasExactUidSet(data.managerUids, nextMgrs) || !hasExactUidSet(data.viewerUids, nextViewers)) {
            ops.push((batch) =>
              batch.update(d.ref, {
                managerUids: nextMgrs,
                viewerUids: nextViewers,
                updatedAt: serverTimestamp(),
              })
            );
          }
        }
      }

      if (kioskShiftsSnap) {
        for (const d of kioskShiftsSnap.docs) {
          const data = d.data();
          const nextMgrs = computeKioskManagerUids(String(data.kioskId || ''));
          const expectedAssigneeUid = staffUidMap.get(String(data.userId || '')) || '';
          const mgrsOutdated = !hasExactUidSet(data.managerUids, nextMgrs);
          const assigneeOutdated = Boolean(
            expectedAssigneeUid && expectedAssigneeUid !== String(data.assigneeUid || '')
          );
          if (mgrsOutdated || assigneeOutdated) {
            ops.push((batch) =>
              batch.update(d.ref, {
                ...(mgrsOutdated ? { managerUids: nextMgrs } : {}),
                ...(assigneeOutdated ? { assigneeUid: expectedAssigneeUid } : {}),
                updatedAt: serverTimestamp(),
              })
            );
          }
        }
      }

      if (kioskAttSnap) {
        for (const d of kioskAttSnap.docs) {
          const data = d.data();
          const nextMgrs = computeKioskManagerUids(String(data.kioskId || ''));
          if (!hasExactUidSet(data.managerUids, nextMgrs)) {
            ops.push((batch) =>
              batch.update(d.ref, { managerUids: nextMgrs, updatedAt: serverTimestamp() })
            );
          }
        }
      }

      if (kioskFbSnap) {
        for (const d of kioskFbSnap.docs) {
          const data = d.data();
          const nextMgrs = computeKioskManagerUids(String(data.kioskId || ''));
          if (!hasExactUidSet(data.managerUids, nextMgrs)) {
            ops.push((batch) =>
              batch.update(d.ref, { managerUids: nextMgrs, updatedAt: serverTimestamp() })
            );
          }
        }
      }

      await commitInChunks(ops);
    },
    [
      activeTeamUids,
      firebaseUser,
      sessionCapabilities.canScheduleOpenings,
      sessionCapabilities.canManageUsers,
      sessionCapabilities.canManageTakeawayChain,
    ]
  );

  // Automatically keep teamUids synced on all openings/profiles when a scheduling Manager or Admin has active linked users
  const lastSyncedSignatureRef = useRef<string>('');
  useEffect(() => {
    if (
      (!sessionCapabilities.canScheduleOpenings && !sessionCapabilities.canManageUsers) ||
      authGateState !== 'ready' ||
      activeTeamUids.length === 0
    ) {
      return;
    }
    const signature = [...activeTeamUids].sort().join(',');
    const hasMissing = staffProfilesRaw.some((p) => {
      const set = new Set(p.teamUids || []);
      return activeTeamUids.some((u) => !set.has(u));
    });
    if (hasMissing && lastSyncedSignatureRef.current !== signature) {
      lastSyncedSignatureRef.current = signature;
      void syncTeamUidsEverywhere().catch(() => {});
    }
  }, [
    sessionCapabilities.canScheduleOpenings,
    sessionCapabilities.canManageUsers,
    authGateState,
    activeTeamUids,
    staffProfilesRaw,
    syncTeamUidsEverywhere,
  ]);

  const createOpening = useCallback(
    async (payload: OpeningPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!sessionCapabilities.canScheduleOpenings) {
        throw new Error('Tài khoản Quản lý của bạn chưa được cấp quyền tạo hoặc xếp lịch khai trương.');
      }

      const customerName = clampString(payload.customerName, 160);
      const locationName = clampString(payload.locationName || customerName, 160);
      const address = clampString(payload.address, 400);
      const startDate = validateDateYMD(payload.startDate, 'Ngày bắt đầu');
      const endDate = validateDateYMD(payload.endDate, 'Ngày kết thúc');
      const lat = clampCoord(payload.lat, -90, 90);
      const lng = clampCoord(payload.lng, -180, 180);
      const safeInputMapsUrl = sanitizeSafeHttpUrl(payload.mapsUrl, 1000);
      const mapsUrl =
        safeInputMapsUrl ||
        (lat !== null && lng !== null ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : '');
      const notes = clampString(payload.notes, 2000);
      const staffSchedule = normalizeStaffScheduleEntries(payload.staffSchedule || []);

      if (!customerName || !address || startDate > endDate || staffSchedule.length === 0) {
        throw new Error('Dữ liệu lịch khai trương chưa đầy đủ hoặc không hợp lệ.');
      }

      const openingId = `op_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const staffLookup = new Map(staffProfilesRaw.map((u) => [u.id, u]));

      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) =>
            batch.set(doc(db, 'openings', openingId), {
              id: openingId,
              customerName,
              locationName,
              address,
              lat,
              lng,
              mapsUrl,
              startDate,
              endDate,
              notes,
              status: 'active',
              createdBy: currentUser.id,
              createdByUid: firebaseUser.uid,
              teamUids: activeTeamUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
        ];

        const userDaysMap = new Map<string, string[]>();
        for (const entry of staffSchedule) {
          const staff = staffLookup.get(entry.userId);
          if (!staff) continue;
          const asgId = `asg_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'assignments', asgId), {
              id: asgId,
              openingId,
              userId: entry.userId,
              assigneeUid: staff.linkedUid || '',
              workDate: validateDateYMD(entry.workDate),
              session: entry.session,
              confirmationStatus: 'pending',
              busyNote: '',
              teamUids: activeTeamUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          const list = userDaysMap.get(entry.userId) || [];
          list.push(entry.workDate);
          userDaysMap.set(entry.userId, list);
        }

        const pushPayloads: Array<{ recipientId: string; body: string }> = [];
        for (const [recipientId, dates] of userDaysMap.entries()) {
          const staff = staffLookup.get(recipientId);
          const uniqueDates = Array.from(new Set(dates)).sort();
          const dateSummary = formatDateRunsSummary(uniqueDates, true);
          const body = `Bạn được phân công đi ${locationName} (${uniqueDates.length} ngày: ${dateSummary}). Vui lòng xác nhận.`;
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: recipientId,
              recipientUid: staff?.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId,
              type: 'assigned',
              title: clampString(`Lịch khai trương mới: ${customerName}`, 200),
              message: clampString(body, 1000),
              requiresConfirmation: true,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          pushPayloads.push({ recipientId, body });
        }

        await commitInChunks(ops);

        for (const p of pushPayloads) {
          dispatchPush(
            [p.recipientId],
            `Lịch khai trương mới: ${customerName}`,
            p.body,
            openingId,
            true
          );
        }

        pushToast({
          title: 'Đã tạo lịch khai trương',
          message: 'Đã lưu lên đám mây & đồng bộ tới nhân sự được phân công.',
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `openings/${openingId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canScheduleOpenings,
      staffProfilesRaw,
      activeTeamUids,
      dispatchPush,
      pushToast,
    ]
  );

  const updateOpening = useCallback(
    async (id: string, payload: OpeningPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!sessionCapabilities.canScheduleOpenings) {
        throw new Error('Tài khoản Quản lý của bạn chưa được cấp quyền tạo hoặc xếp lịch khai trương.');
      }
      assertValidId(id, 'ID sự kiện');

      const existingOp = openings.find((o) => o.id === id);
      if (!existingOp) throw new Error('Không tìm thấy lịch khai trương.');

      const customerName = clampString(payload.customerName, 160);
      const locationName = clampString(payload.locationName || customerName, 160);
      const address = clampString(payload.address, 400);
      const startDate = validateDateYMD(payload.startDate, 'Ngày bắt đầu');
      const endDate = validateDateYMD(payload.endDate, 'Ngày kết thúc');
      const lat = clampCoord(payload.lat, -90, 90);
      const lng = clampCoord(payload.lng, -180, 180);
      const safeInputMapsUrl = sanitizeSafeHttpUrl(payload.mapsUrl, 1000);
      const mapsUrl =
        safeInputMapsUrl ||
        (lat !== null && lng !== null ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : '');
      const notes = clampString(payload.notes, 2000);
      const staffSchedule = normalizeStaffScheduleEntries(payload.staffSchedule || []);

      if (!customerName || !address || startDate > endDate || staffSchedule.length === 0) {
        throw new Error('Dữ liệu cập nhật lịch khai trương không hợp lệ.');
      }

      const oldAssignments = assignments.filter((a) => a.openingId === id);
      const staffLookup = new Map(staffProfilesRaw.map((u) => [u.id, u]));
      const validSchedule = staffSchedule.filter((entry) => staffLookup.has(entry.userId));

      const plan = resolveOpeningUpdatePlan(
        existingOp,
        {
          customerName,
          locationName,
          address,
          lat,
          lng,
          mapsUrl,
          notes,
          startDate,
          endDate,
        },
        oldAssignments,
        validSchedule,
        () => `asg_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`
      );

      const outboundPushes: Array<{
        uid: string;
        title: string;
        message: string;
        requiresConfirmation: boolean;
      }> = [];

      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) =>
            batch.update(doc(db, 'openings', id), {
              customerName,
              locationName,
              address,
              lat,
              lng,
              mapsUrl,
              startDate,
              endDate,
              notes,
              teamUids: activeTeamUids,
              updatedAt: serverTimestamp(),
            }),
        ];

        const oldAssignmentIds = new Set(oldAssignments.map((a) => a.id));
        const retainedAssignmentIds = new Set(plan.assignments.map((a) => a.id));

        for (const old of oldAssignments) {
          if (!retainedAssignmentIds.has(old.id)) {
            ops.push((batch) => batch.delete(doc(db, 'assignments', old.id)));
          }
        }

        for (const asg of plan.assignments) {
          const staff = staffLookup.get(asg.userId);
          if (!staff) continue;
          const asgRef = doc(db, 'assignments', asg.id);
          if (oldAssignmentIds.has(asg.id)) {
            ops.push((batch) =>
              batch.update(asgRef, {
                workDate: validateDateYMD(asg.workDate),
                session: asg.session,
                confirmationStatus: asg.confirmationStatus,
                busyNote: clampString(asg.busyNote, 500),
                assigneeUid: staff.linkedUid || '',
                teamUids: activeTeamUids,
                updatedAt: serverTimestamp(),
              })
            );
          } else {
            ops.push((batch) =>
              batch.set(asgRef, {
                id: asg.id,
                openingId: id,
                userId: asg.userId,
                assigneeUid: staff.linkedUid || '',
                workDate: validateDateYMD(asg.workDate),
                session: asg.session,
                confirmationStatus: asg.confirmationStatus,
                busyNote: clampString(asg.busyNote, 500),
                teamUids: activeTeamUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              })
            );
          }
        }

        for (const uid of plan.withdrawnUserIds) {
          const staff = staffLookup.get(uid);
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          const title = clampString(`Thay đổi nhân sự: ${customerName}`, 200);
          const message = clampString(
            `Bạn đã được rút khỏi danh sách phân công khai trương tại ${locationName}.`,
            1000
          );
          ops.push((batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: uid,
              recipientUid: staff?.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: id,
              type: 'updated',
              title,
              message,
              requiresConfirmation: false,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          outboundPushes.push({ uid, title, message, requiresConfirmation: false });
        }

        for (const uUpdate of plan.userUpdates) {
          const staff = staffLookup.get(uUpdate.userId);
          const uniqueDates = Array.from(new Set(uUpdate.dates)).sort();
          const dateRangeText = `${uniqueDates.length} ngày: ${formatDateRunsSummary(uniqueDates, true)}`;
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;

          let title: string;
          let message: string;
          if (uUpdate.kind === 'assigned') {
            title = clampString(`Lịch khai trương mới: ${customerName}`, 200);
            message = clampString(
              `Bạn được phân công đi ${locationName} (${dateRangeText}). Vui lòng xác nhận.`,
              1000
            );
          } else if (uUpdate.kind === 'time_changed') {
            title = clampString(
              uUpdate.requiresConfirmation
                ? `Thay đổi thời gian: ${customerName}`
                : `Điều chỉnh lịch: ${customerName}`,
              200
            );
            message = clampString(
              uUpdate.requiresConfirmation
                ? `Thời gian lịch đi ${locationName} (${dateRangeText}) đã thay đổi. Vui lòng xác nhận lại.`
                : `Lịch đi ${locationName} đã được rút gọn (${dateRangeText}). Các ca giữ nguyên vẫn bảo toàn trạng thái xác nhận.`,
              1000
            );
          } else {
            title = clampString(`Cập nhật thông tin: ${customerName}`, 200);
            message = clampString(
              `Thông tin điểm khai trương ${locationName} (${address}) đã được cập nhật. Thời gian lịch trình của bạn không đổi nên không cần xác nhận lại.`,
              1000
            );
          }

          ops.push((batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: uUpdate.userId,
              recipientUid: staff?.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: id,
              type: uUpdate.kind === 'assigned' ? 'assigned' : 'updated',
              title,
              message,
              requiresConfirmation: uUpdate.requiresConfirmation,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          outboundPushes.push({
            uid: uUpdate.userId,
            title,
            message,
            requiresConfirmation: uUpdate.requiresConfirmation,
          });
        }

        await commitInChunks(ops);

        for (const p of outboundPushes) {
          dispatchPush([p.uid], p.title, p.message, id, p.requiresConfirmation);
        }

        pushToast({
          title: 'Đã cập nhật lịch',
          message: 'Dữ liệu mới đã đồng bộ tức thì tới các thiết bị.',
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `openings/${id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canScheduleOpenings,
      openings,
      assignments,
      staffProfilesRaw,
      activeTeamUids,
      dispatchPush,
      pushToast,
    ]
  );

  const cancelOpening = useCallback(
    async (id: string) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!sessionCapabilities.canScheduleOpenings) {
        throw new Error('Tài khoản Quản lý của bạn chưa được cấp quyền tạo hoặc xếp lịch khai trương.');
      }
      assertValidId(id, 'ID sự kiện');
      const opening = openings.find((o) => o.id === id);
      if (!opening) throw new Error('Không tìm thấy lịch khai trương.');

      const opAsgs = assignments.filter((a) => a.openingId === id);
      const assignedUserIds = Array.from(new Set(opAsgs.map((a) => a.userId)));
      const effectiveSummary = formatDateRunsSummary(getOpeningEffectiveDates(opening, opAsgs), true);
      const staffLookup = new Map(staffProfilesRaw.map((u) => [u.id, u]));
      const cancelMsg = `Lịch khai trương tại ${opening.locationName} (${effectiveSummary}) đã bị hủy bởi ${currentUser.internalName}.`;

      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) =>
            batch.update(doc(db, 'openings', id), {
              status: 'cancelled',
              updatedAt: serverTimestamp(),
            }),
        ];

        for (const uid of assignedUserIds) {
          const staff = staffLookup.get(uid);
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: uid,
              recipientUid: staff?.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: id,
              type: 'cancelled',
              title: clampString(`Hủy lịch khai trương: ${opening.customerName}`, 200),
              message: clampString(cancelMsg, 1000),
              requiresConfirmation: false,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }

        await commitInChunks(ops);
        dispatchPush(
          assignedUserIds,
          `Hủy lịch khai trương: ${opening.customerName}`,
          cancelMsg,
          id
        );
        pushToast({
          title: 'Đã hủy lịch khai trương',
          message: 'Thông báo hủy đã được gửi tới nhân sự liên quan.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `openings/${id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canScheduleOpenings,
      openings,
      assignments,
      staffProfilesRaw,
      dispatchPush,
      pushToast,
    ]
  );

  const restoreOpening = useCallback(
    async (id: string) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!sessionCapabilities.canScheduleOpenings) {
        throw new Error('Tài khoản Quản lý của bạn chưa được cấp quyền tạo hoặc xếp lịch khai trương.');
      }
      assertValidId(id, 'ID sự kiện');
      const opening = openings.find((o) => o.id === id);
      if (!opening) throw new Error('Không tìm thấy lịch khai trương.');

      const opAsgs = assignments.filter((a) => a.openingId === id);
      const assignedUserIds = Array.from(new Set(opAsgs.map((a) => a.userId)));
      const effectiveSummary = formatDateRunsSummary(getOpeningEffectiveDates(opening, opAsgs), true);
      const staffLookup = new Map(staffProfilesRaw.map((u) => [u.id, u]));
      const restoreTitle = `Khôi phục lịch khai trương: ${opening.customerName}`;
      const restoreMsg = `Lịch khai trương tại ${opening.locationName} (${effectiveSummary}) đã được khôi phục hoạt động bởi ${currentUser.internalName}.`;

      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) =>
            batch.update(doc(db, 'openings', id), {
              status: 'active',
              updatedAt: serverTimestamp(),
            }),
        ];

        for (const uid of assignedUserIds) {
          const staff = staffLookup.get(uid);
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: uid,
              recipientUid: staff?.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: id,
              type: 'updated',
              title: clampString(restoreTitle, 200),
              message: clampString(restoreMsg, 1000),
              requiresConfirmation: false,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }

        await commitInChunks(ops);
        dispatchPush(assignedUserIds, restoreTitle, restoreMsg, id);
        pushToast({
          title: 'Đã khôi phục lịch khai trương',
          message: 'Sự kiện đã hoạt động trở lại và thông báo tới nhân sự.',
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `openings/${id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canScheduleOpenings,
      openings,
      assignments,
      staffProfilesRaw,
      dispatchPush,
      pushToast,
    ]
  );

  const deleteOpening = useCallback(
    async (id: string) => {
      if (!sessionCapabilities.canScheduleOpenings) {
        throw new Error('Tài khoản Quản lý của bạn chưa được cấp quyền tạo hoặc xếp lịch khai trương.');
      }
      assertValidId(id, 'ID sự kiện');
      try {
        const [asgSnap, notifSnap] = await Promise.all([
          getDocs(query(collection(db, 'assignments'), where('openingId', '==', id))).catch(() => null),
          getDocs(query(collection(db, 'notifications'), where('openingId', '==', id))).catch(() => null),
        ]);

        const ops: Array<(batch: WriteBatch) => void> = [];
        const asgIdsToDelete = new Set<string>(
          assignments.filter((x) => x.openingId === id).map((x) => x.id)
        );
        if (asgSnap) {
          for (const d of asgSnap.docs) asgIdsToDelete.add(d.id);
        }
        for (const asgId of asgIdsToDelete) {
          ops.push((batch) => batch.delete(doc(db, 'assignments', asgId)));
        }

        if (notifSnap) {
          for (const d of notifSnap.docs) {
            ops.push((batch) => batch.delete(d.ref));
          }
        }

        ops.push((batch) => batch.delete(doc(db, 'reminderSchedules', id)));
        ops.push((batch) => batch.delete(doc(db, 'openings', id)));

        await commitInChunks(ops);
        pushToast({
          title: 'Đã xóa lịch khai trương',
          message: 'Sự kiện và các dữ liệu phân công, thông báo liên quan đã được xóa.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `openings/${id}`);
      }
    },
    [assignments, sessionCapabilities.canScheduleOpenings, pushToast]
  );

  const respondAssignment = useCallback(
    async (
      openingId: string,
      status: ConfirmationStatus,
      busyNote = '',
      options?: RespondAssignmentOptions
    ) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(openingId, 'ID sự kiện');
      const opening = openings.find((o) => o.id === openingId);
      if (!opening) throw new Error('Không tìm thấy lịch khai trương.');

      const myAsgs = assignments.filter((a) => a.openingId === openingId && a.userId === currentUser.id);
      if (myAsgs.length === 0) {
        throw new Error('Bạn không có phân công trong lịch khai trương này.');
      }

      const { targets, affectedDates, nextBusyNote } = resolveAssignmentsToRespond(
        myAsgs,
        status,
        busyNote,
        options
      );
      if (targets.length === 0) {
        throw new Error('Không tìm thấy ngày hoặc ca phù hợp để cập nhật phản hồi.');
      }

      const cleanedBusyNote = status === 'busy' ? clampString(nextBusyNote, 500) : '';
      const allMyDatesCount = new Set(myAsgs.map((a) => a.workDate)).size;
      const isPartialDateUpdate =
        Boolean(options?.workDates?.length || options?.assignmentIds?.length) &&
        affectedDates.length < allMyDatesCount;
      const scopeSuffix =
        isPartialDateUpdate || allMyDatesCount > 1
          ? ` (${formatDateRunsSummary(affectedDates, true)})`
          : '';

      try {
        const ops: Array<(batch: WriteBatch) => void> = [];
        for (const a of targets) {
          ops.push((batch) =>
            batch.update(doc(db, 'assignments', a.id), {
              confirmationStatus: status,
              busyNote: cleanedBusyNote,
              updatedAt: serverTimestamp(),
            })
          );
        }

        for (const n of notifications) {
          if (n.openingId === openingId && n.requiresConfirmation && !n.isRead) {
            ops.push((batch) =>
              batch.update(doc(db, 'notifications', n.id), {
                isRead: true,
                updatedAt: serverTimestamp(),
              })
            );
          }
        }

        const managers = staffProfilesRaw.filter(
          (u) =>
            u.isActive &&
            u.id !== currentUser.id &&
            (u.id === opening.createdBy || isChainOperatorRole(u.role))
        );
        const statusLabel =
          status === 'confirmed'
            ? `Đã xác nhận tham gia${scopeSuffix}`
            : `Báo bận${scopeSuffix}${cleanedBusyNote ? `: ${cleanedBusyNote}` : ''}`;

        for (const m of managers) {
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: m.id,
              recipientUid: m.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId,
              type: 'staff_response',
              title: clampString(`${currentUser.internalName} phản hồi lịch`, 200),
              message: clampString(`${currentUser.internalName} → ${statusLabel} tại ${opening.locationName}.`, 1000),
              requiresConfirmation: false,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }

        await commitInChunks(ops);
        dispatchPush(
          managers.map((m) => m.id),
          `${currentUser.internalName} phản hồi lịch`,
          `${currentUser.internalName} → ${statusLabel} tại ${opening.locationName}.`,
          openingId
        );
        pushToast({
          title: status === 'confirmed' ? 'Đã xác nhận tham gia' : 'Đã gửi báo bận',
          message: isPartialDateUpdate
            ? `Đã cập nhật riêng cho ngày ${formatDateRunsSummary(affectedDates, true)}.`
            : 'Trạng thái của bạn đã được cập nhật cho Quản lý.',
          tone: status === 'confirmed' ? 'success' : 'warning',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `assignments/respond/${openingId}`);
      }
    },
    [firebaseUser, currentUser, openings, assignments, notifications, staffProfilesRaw, dispatchPush, pushToast]
  );

  const requestConfirmationReminder = useCallback(
    async (openingId: string) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!sessionCapabilities.canScheduleOpenings) {
        throw new Error('Tài khoản Quản lý của bạn chưa được cấp quyền tạo hoặc xếp lịch khai trương.');
      }
      assertValidId(openingId, 'ID sự kiện');
      const opening = openings.find((o) => o.id === openingId);
      if (!opening) throw new Error('Không tìm thấy lịch khai trương.');

      const pendingUserIds = Array.from(
        new Set(
          assignments
            .filter((a) => a.openingId === openingId && a.confirmationStatus === 'pending')
            .map((a) => a.userId)
        )
      );
      const staffLookup = new Map(staffProfilesRaw.map((u) => [u.id, u]));

      try {
        if (pendingUserIds.length > 0) {
          const ops: Array<(batch: WriteBatch) => void> = pendingUserIds.map((uid) => {
            const staff = staffLookup.get(uid);
            const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
            return (batch) =>
              batch.set(doc(db, 'notifications', notifId), {
                id: notifId,
                recipientUserId: uid,
                recipientUid: staff?.linkedUid || '',
                actorUserId: currentUser.id,
                actorUid: firebaseUser.uid,
                openingId,
                type: 'confirmation_requested',
                title: clampString(`Yêu cầu xác nhận lịch: ${opening.customerName}`, 200),
                message: clampString(
                  `${currentUser.internalName} nhắc bạn xác nhận tham gia tại ${opening.locationName}.`,
                  1000
                ),
                requiresConfirmation: true,
                isRead: false,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
          });
          await commitInChunks(ops);
          dispatchPush(
            pendingUserIds,
            `Yêu cầu xác nhận lịch: ${opening.customerName}`,
            `${currentUser.internalName} nhắc bạn xác nhận tham gia tại ${opening.locationName}.`,
            openingId,
            true
          );
        }
        pushToast({
          title: 'Đã gửi nhắc xác nhận',
          message:
            pendingUserIds.length > 0
              ? `Đã gửi thông báo đến ${pendingUserIds.length} nhân sự chưa phản hồi.`
              : 'Tất cả nhân sự đã phản hồi.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'notifications/reminder');
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canScheduleOpenings,
      openings,
      assignments,
      staffProfilesRaw,
      dispatchPush,
      pushToast,
    ]
  );

  const sendUpcoming24hReminders = useCallback(async (): Promise<SendUpcoming24hRemindersResult> => {
    if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
    if (!sessionCapabilities.canScheduleOpenings) {
      throw new Error('Tài khoản Quản lý của bạn chưa được cấp quyền tạo hoặc xếp lịch khai trương.');
    }

    const activeUsers: UserProfile[] = staffProfilesRaw.map((u) => ({
      id: u.id,
      internalName: u.internalName,
      username: u.username,
      role: u.role,
      canScheduleOpenings: u.canScheduleOpenings,
      phone: '',
      department: u.department,
      isActive: u.isActive,
      createdAt: u.createdAt,
      linkedUid: u.linkedUid,
    }));

    const summary = collectUpcoming24hPendingReminders({
      openings,
      assignments,
      users: activeUsers,
      now: new Date(),
    });

    if (summary.totalNotifications === 0) {
      pushToast({
        title: 'Không có lịch chờ xác nhận trong 24 giờ tới',
        message: 'Tất cả nhân sự có ca sắp diễn ra trong 24 giờ tới đã phản hồi.',
        tone: 'info',
      });
      return {
        notifiedUsersCount: 0,
        openingCount: 0,
        notificationsCreatedCount: 0,
        pushSentCount: 0,
        pushFailedCount: 0,
      };
    }

    const ops: Array<(batch: WriteBatch) => void> = [];
    for (const group of summary.openingGroups) {
      for (const recipient of group.recipients) {
        const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
        const title = clampString(`Nhắc xác nhận (24h): ${group.opening.customerName}`, 200);
        const message = clampString(
          `${currentUser.internalName} nhắc bạn xác nhận lịch tại ${group.opening.locationName}: ${recipient.summaryText}.`,
          1000
        );
        ops.push((batch) =>
          batch.set(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientUserId: recipient.user.id,
            recipientUid: recipient.user.linkedUid || '',
            actorUserId: currentUser.id,
            actorUid: firebaseUser.uid,
            openingId: group.opening.id,
            type: 'confirmation_requested',
            title,
            message,
            requiresConfirmation: true,
            isRead: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
    }

    try {
      await commitInChunks(ops);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'notifications/upcoming24h');
    }

    let pushSentCount = 0;
    let pushFailedCount = 0;

    await Promise.all(
      summary.openingGroups.map(async (group) => {
        const recipientIds = group.recipients.map((r) => r.user.id);
        const allShifts = group.recipients.flatMap((r) => r.shifts);
        const openingShiftsBrief = formatUpcomingShiftsBrief(allShifts);
        const title = clampString(`Nhắc xác nhận (24h): ${group.opening.customerName}`, 200);
        const body = clampString(
          `${currentUser.internalName} nhắc bạn xác nhận ca khai trương sắp tới tại ${group.opening.locationName}${openingShiftsBrief ? ` (${openingShiftsBrief})` : ''}.`,
          1000
        );

        try {
          const resp = await apiFetch<{ ok?: boolean; sentCount?: number }>('/api/push/dispatch', {
            method: 'POST',
            body: JSON.stringify({
              recipientStaffIds: recipientIds,
              senderDeviceId: getOrCreatePushDeviceId(),
              title,
              body,
              openingId: group.opening.id,
              requiresConfirmation: true,
            }),
          });
          pushSentCount += typeof resp?.sentCount === 'number' ? resp.sentCount : 0;
        } catch {
          pushFailedCount++;
        }
      })
    );

    const result: SendUpcoming24hRemindersResult = {
      notifiedUsersCount: summary.totalRecipients,
      openingCount: summary.totalOpenings,
      notificationsCreatedCount: summary.totalNotifications,
      pushSentCount,
      pushFailedCount,
    };

    pushToast({
      title: 'Đã gửi nhắc lịch 24 giờ tới',
      message:
        pushFailedCount > 0 && pushSentCount === 0
          ? `Đã tạo thông báo trong ứng dụng cho ${result.notifiedUsersCount} nhân sự tại ${result.openingCount} điểm khai trương.`
          : `Đã nhắc ${result.notifiedUsersCount} nhân sự tại ${result.openingCount} điểm khai trương (${result.pushSentCount} thiết bị nhận thông báo đẩy).`,
      tone: 'success',
    });

    return result;
  }, [
    firebaseUser,
    currentUser,
    sessionCapabilities.canScheduleOpenings,
    staffProfilesRaw,
    openings,
    assignments,
    apiFetch,
    pushToast,
  ]);

  const markAllNotificationsRead = useCallback(async () => {
    const unread = notifications.filter((n) => !n.isRead);
    if (unread.length === 0) return;
    try {
      await commitInChunks(
        unread.map((n) => (batch) =>
          batch.update(doc(db, 'notifications', n.id), {
            isRead: true,
            updatedAt: serverTimestamp(),
          })
        )
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notifications/read-all');
    }
  }, [notifications]);

  const markNotificationRead = useCallback(async (id: string) => {
    assertValidId(id, 'ID thông báo');
    try {
      await updateDoc(doc(db, 'notifications', id), {
        isRead: true,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
    }
  }, []);

  const saveDayOffs = useCallback(
    async (payload: StaffDayOffPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');

      const targetUserId = sanitizeId(payload.userId || currentUser.id, 'usr');
      if (!sessionCapabilities.canManageSchedule && targetUserId !== currentUser.id) {
        throw new Error('Bạn chỉ có thể báo lịch off cho chính mình.');
      }

      const startDate = validateDateYMD(payload.startDate, 'Từ ngày');
      const endDate = validateDateYMD(payload.endDate, 'Đến ngày');
      if (startDate > endDate) {
        throw new Error('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.');
      }
      const dates = enumerateDates(startDate, endDate);
      if (dates.length === 0 || dates.length > 60) {
        throw new Error('Khoảng ngày báo lịch off không hợp lệ (tối đa 60 ngày/lần).');
      }

      const rawSessions = Array.from(
        new Set((payload.sessions || []).filter((s): s is WorkSession => VALID_SESSIONS.includes(s)))
      );
      if (rawSessions.length === 0) {
        throw new Error('Vui lòng chọn ít nhất 1 buổi nghỉ (Sáng, Chiều, Tối hoặc Cả ngày).');
      }
      const normalizedSessions: WorkSession[] = rawSessions.includes('full_day')
        ? ['full_day']
        : rawSessions;

      const reason = clampString(payload.reason, 300);
      const teamUids = resolveDayOffTeamUids({
        staffProfiles: staffProfilesRaw,
        targetUserId,
        actorUid: firebaseUser.uid,
      });

      const plan = planDayOffUpsert({
        existingDayOffs: dayOffs,
        userId: targetUserId,
        dates,
        sessions: normalizedSessions,
        reason,
        generateId: () => `off_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`,
      });

      type BatchAction =
        | { kind: 'delete'; id: string }
        | { kind: 'upsert'; op: (typeof plan.operations)[number] };
      const actions: BatchAction[] = [
        ...plan.deleteIds.map((id) => ({ kind: 'delete' as const, id })),
        ...plan.operations.map((op) => ({ kind: 'upsert' as const, op })),
      ];

      try {
        const ops: Array<(batch: WriteBatch) => void> = actions.map((action) => {
          if (action.kind === 'delete') {
            return (batch) => batch.delete(doc(db, 'staffDayOffs', action.id));
          }
          const op = action.op;
          const ref = doc(db, 'staffDayOffs', op.id);
          if (op.mode === 'update') {
            return (batch) =>
              batch.update(ref, {
                workDate: op.workDate,
                session: op.session,
                reason: op.reason,
                ...(sessionCapabilities.canManageSchedule ? { teamUids } : {}),
                updatedAt: serverTimestamp(),
              });
          }
          return (batch) =>
            batch.set(ref, {
              id: op.id,
              userId: targetUserId,
              workDate: op.workDate,
              session: op.session,
              reason: op.reason,
              createdByUserId: currentUser.id,
              createdByUid: firebaseUser.uid,
              teamUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
        });

        await commitInChunks(ops);

        const staffName =
          staffProfilesRaw.find((u) => u.id === targetUserId)?.internalName || currentUser.internalName;
        const mergeSuffix =
          plan.mergedDates.length > 0
            ? ` (Đã tự gộp buổi trùng trên ${plan.mergedDates.length} ngày)`
            : '';
        pushToast({
          title: 'Đã ghi nhận lịch off',
          message:
            targetUserId === currentUser.id
              ? `Đã lưu ${dates.length} ngày nghỉ của bạn lên hệ thống.${mergeSuffix}`
              : `Đã nhập lịch off (${dates.length} ngày) cho ${staffName}.${mergeSuffix}`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'staffDayOffs/save');
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canManageSchedule,
      dayOffs,
      staffProfilesRaw,
      pushToast,
    ]
  );

  const updateDayOff = useCallback(
    async (input: StaffDayOffUpdateInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(input.id, 'ID lịch off');
      const existing = dayOffs.find((d) => d.id === input.id);
      if (!existing) throw new Error('Không tìm thấy lịch off cần chỉnh sửa.');
      if (!sessionCapabilities.canManageSchedule && existing.userId !== currentUser.id) {
        throw new Error('Bạn chỉ có thể chỉnh sửa lịch off của chính mình.');
      }

      const workDate = validateDateYMD(input.workDate, 'Ngày nghỉ');
      if (!VALID_SESSIONS.includes(input.session)) {
        throw new Error('Buổi nghỉ không hợp lệ.');
      }
      const reason = clampString(input.reason, 300);

      const plan = planDayOffSingleUpdate({
        existingDayOffs: dayOffs,
        targetId: input.id,
        nextWorkDate: workDate,
        nextSession: input.session,
        nextReason: reason,
      });

      const teamUids = resolveDayOffTeamUids({
        staffProfiles: staffProfilesRaw,
        targetUserId: existing.userId,
        actorUid: firebaseUser.uid,
      });

      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) =>
            batch.update(doc(db, 'staffDayOffs', plan.targetId), {
              workDate: plan.workDate,
              session: plan.session,
              reason: plan.reason,
              ...(sessionCapabilities.canManageSchedule ? { teamUids } : {}),
              updatedAt: serverTimestamp(),
            }),
          ...plan.deleteIds.map(
            (delId) => (batch: WriteBatch) => batch.delete(doc(db, 'staffDayOffs', delId))
          ),
        ];
        await commitInChunks(ops);
        pushToast({
          title: 'Đã cập nhật lịch off',
          message:
            plan.deleteIds.length > 0
              ? 'Đã cập nhật lịch off và tự gộp ca trùng trong cùng ngày.'
              : 'Thay đổi lịch off đã được lưu lên hệ thống.',
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `staffDayOffs/${input.id}`);
      }
    },
    [firebaseUser, currentUser, dayOffs, sessionCapabilities.canManageSchedule, staffProfilesRaw, pushToast]
  );

  const deleteDayOff = useCallback(
    async (dayOffId: string) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(dayOffId, 'ID lịch off');
      const existing = dayOffs.find((d) => d.id === dayOffId);
      if (existing && !sessionCapabilities.canManageSchedule && existing.userId !== currentUser.id) {
        throw new Error('Bạn chỉ có thể xóa lịch off của chính mình.');
      }
      try {
        await deleteDoc(doc(db, 'staffDayOffs', dayOffId));
        pushToast({
          title: 'Đã xóa lịch off',
          message: 'Ngày nghỉ đã được gỡ khỏi lịch trình.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `staffDayOffs/${dayOffId}`);
      }
    },
    [firebaseUser, currentUser, dayOffs, sessionCapabilities.canManageSchedule, pushToast]
  );

  const createUser = useCallback(
    async (data: {
      internalName: string;
      username: string;
      role: UserRole;
      canScheduleOpenings?: boolean;
      canGoOpening?: boolean;
      assignedKioskIds?: string[];
      phone: string;
      department: string;
      linkedEmail?: string;
    }) => {
      if (!firebaseUser) throw new Error('Bạn chưa đăng nhập.');
      const internalName = clampString(data.internalName, 120);
      const username = validateUsername(data.username);
      const phone = clampString(data.phone, 40);
      const department = clampString(data.department, 120);
      const linkedEmail = clampString(data.linkedEmail || '', 200).toLowerCase();

      if (!internalName) throw new Error('Tên nhân sự là bắt buộc.');
      if (!VALID_ROLES.includes(data.role)) throw new Error('Vai trò không hợp lệ.');

      if (staffProfilesRaw.some((u) => u.username.toLowerCase() === username)) {
        throw new Error('Tên đăng nhập này đã tồn tại.');
      }

      const canScheduleOpenings = resolveCanScheduleOpenings(data.role, data.canScheduleOpenings);
      const canGoOpening = resolveCanGoOpening(data.canGoOpening);
      const assignedKioskIds =
        data.role === 'store_manager' ? sanitizeKioskIds(data.assignedKioskIds) : [];
      const id = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`;

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'staffProfiles', id), {
          id,
          internalName,
          username,
          role: data.role,
          canScheduleOpenings,
          canGoOpening,
          assignedKioskIds,
          department,
          isActive: true,
          linkedUid: '',
          teamUids: activeTeamUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'staffPrivate', id), {
          staffId: id,
          phone,
          email: linkedEmail,
          linkedUid: '',
          updatedAt: serverTimestamp(),
        });

        if (linkedEmail && linkedEmail.includes('@')) {
          const inviteId = `inv_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          batch.set(doc(db, 'emailInvites', inviteId), {
            id: inviteId,
            email: linkedEmail,
            staffId: id,
            role: data.role,
            canScheduleOpenings,
            assignedKioskIds,
            createdBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        }

        await batch.commit();
        pushToast({
          title: 'Đã tạo hồ sơ nhân sự',
          message: `Tài khoản ${username} đã sẵn sàng sử dụng.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `staffProfiles/${id}`);
      }
    },
    [firebaseUser, staffProfilesRaw, activeTeamUids, pushToast]
  );

  const updateUser = useCallback(
    async (
      id: string,
      data: Partial<{
        internalName: string;
        username: string;
        role: UserRole;
        canScheduleOpenings: boolean;
        canGoOpening: boolean;
        assignedKioskIds: string[];
        phone: string;
        department: string;
        isActive: boolean;
        linkedEmail: string;
      }>
    ) => {
      if (!firebaseUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(id, 'ID người dùng');
      const existing = staffProfilesRaw.find((u) => u.id === id);
      if (!existing) throw new Error('Không tìm thấy người dùng.');
      const existingPriv = staffPrivateMap[id];

      const internalName =
        data.internalName !== undefined ? clampString(data.internalName, 120) : existing.internalName;
      const username =
        data.username !== undefined ? validateUsername(data.username) : validateUsername(existing.username);
      const role = data.role !== undefined ? normalizeUserRole(data.role) : existing.role;
      const prevCanScheduleOpenings = resolveCanScheduleOpenings(
        existing.role,
        existing.canScheduleOpenings
      );
      const nextCanScheduleOpenings =
        data.canScheduleOpenings !== undefined
          ? resolveCanScheduleOpenings(role, data.canScheduleOpenings)
          : role !== existing.role
          ? resolveCanScheduleOpenings(role)
          : resolveCanScheduleOpenings(role, existing.canScheduleOpenings);
      const nextCanGoOpening =
        data.canGoOpening !== undefined
          ? resolveCanGoOpening(data.canGoOpening)
          : resolveCanGoOpening(existing.canGoOpening);
      const prevAssignedKioskIds =
        existing.role === 'store_manager' ? sanitizeKioskIds(existing.assignedKioskIds) : [];
      const nextAssignedKioskIds =
        role === 'store_manager'
          ? sanitizeKioskIds(
              data.assignedKioskIds !== undefined ? data.assignedKioskIds : existing.assignedKioskIds
            )
          : [];
      const phone =
        data.phone !== undefined ? clampString(data.phone, 40) : existingPriv?.phone || '';
      const department =
        data.department !== undefined ? clampString(data.department, 120) : existing.department;
      const isActive = data.isActive !== undefined ? Boolean(data.isActive) : existing.isActive;
      const linkedEmail =
        data.linkedEmail !== undefined
          ? clampString(data.linkedEmail, 200).toLowerCase()
          : (existingPriv?.email || '').toLowerCase();

      if (!internalName) throw new Error('Tên nhân sự không được để trống.');
      if (!VALID_ROLES.includes(role)) throw new Error('Vai trò không hợp lệ.');

      if (staffProfilesRaw.some((u) => u.id !== id && u.username.toLowerCase() === username)) {
        throw new Error('Tên đăng nhập này đã tồn tại.');
      }

      if (existing.role === 'admin' && (role !== 'admin' || !isActive)) {
        const otherAdmins = staffProfilesRaw.filter(
          (u) => u.id !== id && u.role === 'admin' && u.isActive
        );
        if (otherAdmins.length === 0) {
          throw new Error('Hệ thống phải có ít nhất một Quản trị viên đang hoạt động.');
        }
      }

      const accessPlan = resolveUserAccessSyncPlan({
        linkedUid: existing.linkedUid,
        actorUid: firebaseUser.uid,
        previousRole: existing.role,
        nextRole: role,
        previousIsActive: existing.isActive,
        nextIsActive: isActive,
        previousCanScheduleOpenings: prevCanScheduleOpenings,
        nextCanScheduleOpenings,
        previousAssignedKioskIds: prevAssignedKioskIds,
        nextAssignedKioskIds,
      });

      const prevEmail = (existingPriv?.email || '').toLowerCase();
      const kiosksChanged =
        prevAssignedKioskIds.slice().sort().join(',') !== nextAssignedKioskIds.slice().sort().join(',');
      const inviteNeedsRefresh =
        !existing.linkedUid &&
        (linkedEmail !== prevEmail ||
          role !== existing.role ||
          nextCanScheduleOpenings !== prevCanScheduleOpenings ||
          kiosksChanged);

      try {
        const existingMemberSnap =
          accessPlan.syncMemberDoc && existing.linkedUid
            ? await getDoc(doc(db, 'members', existing.linkedUid)).catch(() => null)
            : null;
        const existingAdminSnap =
          accessPlan.adminGrantAction !== 'none' && existing.linkedUid
            ? await getDoc(doc(db, 'admins', existing.linkedUid)).catch(() => null)
            : null;
        const existingInvitesSnap = inviteNeedsRefresh
          ? await getDocs(query(collection(db, 'emailInvites'), where('staffId', '==', id))).catch(
              () => null
            )
          : null;

        const batch = writeBatch(db);
        batch.update(doc(db, 'staffProfiles', id), {
          internalName,
          username,
          role,
          canScheduleOpenings: nextCanScheduleOpenings,
          canGoOpening: nextCanGoOpening,
          assignedKioskIds: nextAssignedKioskIds,
          department,
          isActive,
          updatedAt: serverTimestamp(),
        });
        batch.set(
          doc(db, 'staffPrivate', id),
          {
            staffId: id,
            phone,
            email: linkedEmail,
            linkedUid: existing.linkedUid || '',
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        if (existing.linkedUid && accessPlan.syncMemberDoc) {
          if (existingMemberSnap?.exists()) {
            batch.update(doc(db, 'members', existing.linkedUid), {
              role,
              canScheduleOpenings: nextCanScheduleOpenings,
              assignedKioskIds: nextAssignedKioskIds,
              isActive,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(doc(db, 'members', existing.linkedUid), {
              uid: existing.linkedUid,
              staffId: id,
              role,
              canScheduleOpenings: nextCanScheduleOpenings,
              assignedKioskIds: nextAssignedKioskIds,
              isActive,
              inviteId: '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        if (existing.linkedUid && accessPlan.adminGrantAction === 'create_if_missing') {
          if (!existingAdminSnap?.exists()) {
            batch.set(doc(db, 'admins', existing.linkedUid), {
              uid: existing.linkedUid,
              createdBy: firebaseUser.uid,
              createdAt: serverTimestamp(),
            });
          }
        } else if (existing.linkedUid && accessPlan.adminGrantAction === 'delete') {
          if (existingAdminSnap?.exists()) {
            batch.delete(doc(db, 'admins', existing.linkedUid));
          }
        }

        if (inviteNeedsRefresh) {
          if (existingInvitesSnap) {
            for (const invDoc of existingInvitesSnap.docs) {
              batch.delete(invDoc.ref);
            }
          }
          if (linkedEmail && linkedEmail.includes('@')) {
            const inviteId = `inv_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
            batch.set(doc(db, 'emailInvites', inviteId), {
              id: inviteId,
              email: linkedEmail,
              staffId: id,
              role,
              canScheduleOpenings: nextCanScheduleOpenings,
              assignedKioskIds: nextAssignedKioskIds,
              createdBy: firebaseUser.uid,
              createdAt: serverTimestamp(),
            });
          }
        }

        await batch.commit();
        if (accessPlan.syncMemberDoc) {
          await syncTeamUidsEverywhere().catch(() => {});
        }
        pushToast({
          title: 'Đã cập nhật người dùng',
          message: 'Thông tin và tài khoản đã được lưu lên đám mây.',
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `staffProfiles/${id}`);
      }
    },
    [firebaseUser, staffProfilesRaw, staffPrivateMap, syncTeamUidsEverywhere, pushToast]
  );

  const linkGoogleAccountToStaff = useCallback(
    async (
      staffId: string,
      targetUid: string,
      targetEmail: string,
      assignedRole?: UserRole,
      canScheduleOpenings?: boolean,
      canGoOpening?: boolean,
      assignedKioskIds?: string[]
    ) => {
      if (!firebaseUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(staffId, 'ID nhân sự');
      assertValidId(targetUid, 'UID Google');
      const staff = staffProfilesRaw.find((u) => u.id === staffId);
      if (!staff) throw new Error('Không tìm thấy hồ sơ nhân sự.');
      const staffPriv = staffPrivateMap[staffId];

      const finalRole: UserRole =
        assignedRole && VALID_ROLES.includes(assignedRole) ? assignedRole : staff.role;
      const finalCanScheduleOpenings =
        canScheduleOpenings !== undefined
          ? resolveCanScheduleOpenings(finalRole, canScheduleOpenings)
          : finalRole === staff.role
          ? resolveCanScheduleOpenings(finalRole, staff.canScheduleOpenings)
          : resolveCanScheduleOpenings(finalRole);
      const finalCanGoOpening =
        canGoOpening !== undefined
          ? resolveCanGoOpening(canGoOpening)
          : resolveCanGoOpening(staff.canGoOpening);
      const finalAssignedKioskIds =
        finalRole === 'store_manager'
          ? sanitizeKioskIds(assignedKioskIds !== undefined ? assignedKioskIds : staff.assignedKioskIds)
          : [];
      const cleanEmail = clampString(targetEmail, 200).toLowerCase();
      const nextTeamUids = boundTeamUids([...activeTeamUids, targetUid]);

      try {
        const existingMemberSnap = await getDoc(doc(db, 'members', targetUid)).catch(() => null);
        const existingAdminSnap = await getDoc(doc(db, 'admins', targetUid)).catch(() => null);

        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) =>
            batch.update(doc(db, 'staffProfiles', staffId), {
              role: finalRole,
              canScheduleOpenings: finalCanScheduleOpenings,
              canGoOpening: finalCanGoOpening,
              assignedKioskIds: finalAssignedKioskIds,
              isActive: true,
              linkedUid: targetUid,
              teamUids: nextTeamUids,
              updatedAt: serverTimestamp(),
            }),
          (batch) =>
            batch.set(
              doc(db, 'staffPrivate', staffId),
              {
                staffId,
                phone: staffPriv?.phone || '',
                email: cleanEmail,
                linkedUid: targetUid,
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            ),
          (batch) => {
            if (existingMemberSnap?.exists()) {
              batch.update(doc(db, 'members', targetUid), {
                staffId,
                role: finalRole,
                canScheduleOpenings: finalCanScheduleOpenings,
                assignedKioskIds: finalAssignedKioskIds,
                isActive: true,
                updatedAt: serverTimestamp(),
              });
            } else {
              batch.set(doc(db, 'members', targetUid), {
                uid: targetUid,
                staffId,
                role: finalRole,
                canScheduleOpenings: finalCanScheduleOpenings,
                assignedKioskIds: finalAssignedKioskIds,
                isActive: true,
                inviteId: '',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          },
        ];

        if (finalRole === 'admin') {
          if (!existingAdminSnap?.exists()) {
            ops.push((batch) =>
              batch.set(doc(db, 'admins', targetUid), {
                uid: targetUid,
                createdBy: firebaseUser.uid,
                createdAt: serverTimestamp(),
              })
            );
          }
        } else if (targetUid !== firebaseUser.uid && existingAdminSnap?.exists()) {
          ops.push((batch) => batch.delete(doc(db, 'admins', targetUid)));
        }

        ops.push((batch) =>
          batch.update(doc(db, 'joinRequests', targetUid), {
            status: 'linked',
            updatedAt: serverTimestamp(),
          })
        );

        for (const a of assignments.filter((x) => x.userId === staffId)) {
          ops.push((batch) =>
            batch.update(doc(db, 'assignments', a.id), {
              assigneeUid: targetUid,
              teamUids: nextTeamUids,
              updatedAt: serverTimestamp(),
            })
          );
        }

        await commitInChunks(ops);
        await syncTeamUidsEverywhere(targetUid);

        // Backfill recipientUid on existing notifications for this staff member
        if (sessionCapabilities.canManageUsers) {
          const allNotifs = await getDocs(
            query(collection(db, 'notifications'), where('recipientUserId', '==', staffId))
          );
          if (!allNotifs.empty) {
            await commitInChunks(
              allNotifs.docs.map((d) => (batch) =>
                batch.update(d.ref, { recipientUid: targetUid, updatedAt: serverTimestamp() })
              )
            );
          }
        }

        pushToast({
          title: 'Đã duyệt & cấp vai trò người dùng',
          message: `${staff.internalName} (${cleanEmail}) đã được kích hoạt với vai trò mới.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `staffProfiles/${staffId}/link`);
      }
    },
    [
      firebaseUser,
      staffProfilesRaw,
      staffPrivateMap,
      activeTeamUids,
      assignments,
      syncTeamUidsEverywhere,
      sessionCapabilities.canManageUsers,
      pushToast,
    ]
  );

  const approveAndCreateUserFromRequest = useCallback(
    async (data: {
      uid: string;
      email: string;
      internalName: string;
      username: string;
      role: UserRole;
      canScheduleOpenings?: boolean;
      canGoOpening?: boolean;
      assignedKioskIds?: string[];
      department: string;
      phone: string;
    }) => {
      if (!firebaseUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(data.uid, 'UID Google');
      const internalName = clampString(data.internalName, 120);
      const username = validateUsername(data.username);
      const phone = clampString(data.phone, 40);
      const department = clampString(data.department, 120);
      const cleanEmail = clampString(data.email, 200).toLowerCase();

      if (!internalName) throw new Error('Tên nhân sự là bắt buộc.');
      if (!VALID_ROLES.includes(data.role)) throw new Error('Vai trò không hợp lệ.');
      if (staffProfilesRaw.some((u) => u.username.toLowerCase() === username)) {
        throw new Error('Tên đăng nhập này đã tồn tại.');
      }

      const canScheduleOpenings = resolveCanScheduleOpenings(data.role, data.canScheduleOpenings);
      const canGoOpening = resolveCanGoOpening(data.canGoOpening);
      const assignedKioskIds =
        data.role === 'store_manager' ? sanitizeKioskIds(data.assignedKioskIds) : [];
      const staffId = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`;
      const nextTeamUids = boundTeamUids([...activeTeamUids, data.uid]);

      try {
        const existingMemberSnap = await getDoc(doc(db, 'members', data.uid)).catch(() => null);
        const existingAdminSnap =
          data.role === 'admin'
            ? await getDoc(doc(db, 'admins', data.uid)).catch(() => null)
            : null;

        const batch = writeBatch(db);
        batch.set(doc(db, 'staffProfiles', staffId), {
          id: staffId,
          internalName,
          username,
          role: data.role,
          canScheduleOpenings,
          canGoOpening,
          assignedKioskIds,
          department,
          isActive: true,
          linkedUid: data.uid,
          teamUids: nextTeamUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'staffPrivate', staffId), {
          staffId,
          phone,
          email: cleanEmail,
          linkedUid: data.uid,
          updatedAt: serverTimestamp(),
        });
        if (existingMemberSnap?.exists()) {
          batch.update(doc(db, 'members', data.uid), {
            staffId,
            role: data.role,
            canScheduleOpenings,
            assignedKioskIds,
            isActive: true,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(doc(db, 'members', data.uid), {
            uid: data.uid,
            staffId,
            role: data.role,
            canScheduleOpenings,
            assignedKioskIds,
            isActive: true,
            inviteId: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        if (data.role === 'admin' && !existingAdminSnap?.exists()) {
          batch.set(doc(db, 'admins', data.uid), {
            uid: data.uid,
            createdBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        }
        batch.update(doc(db, 'joinRequests', data.uid), {
          status: 'linked',
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
        await syncTeamUidsEverywhere(data.uid);

        pushToast({
          title: 'Đã duyệt & khởi tạo nhân sự mới',
          message: `${internalName} (${cleanEmail}) đã có thể sử dụng app ngay.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `staffProfiles/${staffId}/approve`);
      }
    },
    [firebaseUser, staffProfilesRaw, activeTeamUids, syncTeamUidsEverywhere, pushToast]
  );

  const dismissJoinRequest = useCallback(async (uid: string) => {
    assertValidId(uid, 'UID');
    try {
      await deleteDoc(doc(db, 'joinRequests', uid));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `joinRequests/${uid}`);
    }
  }, []);

  const deleteUser = useCallback(
    async (id: string) => {
      assertValidId(id, 'ID người dùng');
      if (currentUser && id === currentUser.id) {
        throw new Error('Không thể tự xóa tài khoản đang đăng nhập.');
      }
      const existing = staffProfilesRaw.find((u) => u.id === id);
      if (!existing) throw new Error('Không tìm thấy người dùng.');

      if (existing.role === 'admin') {
        const otherAdmins = staffProfilesRaw.filter(
          (u) => u.id !== id && u.role === 'admin' && u.isActive
        );
        if (otherAdmins.length === 0) {
          throw new Error('Không thể xóa Quản trị viên duy nhất còn lại.');
        }
      }

      try {
        const ops: Array<(batch: WriteBatch) => void> = [];
        for (const a of assignments.filter((x) => x.userId === id)) {
          ops.push((batch) => batch.delete(doc(db, 'assignments', a.id)));
        }
        for (const off of dayOffs.filter((x) => x.userId === id)) {
          ops.push((batch) => batch.delete(doc(db, 'staffDayOffs', off.id)));
        }
        for (const ks of kioskShifts.filter((x) => x.userId === id)) {
          ops.push((batch) => batch.delete(doc(db, 'kioskShifts', ks.id)));
        }
        ops.push((batch) => batch.delete(doc(db, 'staffProfiles', id)));
        ops.push((batch) => batch.delete(doc(db, 'staffPrivate', id)));
        if (existing.linkedUid) {
          const linkedUid = existing.linkedUid;
          ops.push((batch) => batch.delete(doc(db, 'members', linkedUid)));
          if (existing.role === 'admin') {
            ops.push((batch) => batch.delete(doc(db, 'admins', linkedUid)));
          }
        }
        await commitInChunks(ops);
        pushToast({
          title: 'Đã xóa người dùng',
          message: 'Tài khoản và dữ liệu phân công liên quan đã được gỡ bỏ.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `staffProfiles/${id}`);
      }
    },
    [currentUser, staffProfilesRaw, assignments, dayOffs, kioskShifts, pushToast]
  );

  // --- QUAY TAKEAWAY CRUD & ATTENDANCE ---

  const resolveKioskScopedManagerUids = useCallback(
    (kioskId: string): string[] => {
      const uids = staffProfilesRaw
        .filter(
          (p) =>
            p.isActive &&
            p.linkedUid &&
            (isChainOperatorRole(p.role) ||
              (p.role === 'store_manager' && p.assignedKioskIds.includes(kioskId)))
        )
        .map((p) => p.linkedUid);
      if (firebaseUser?.uid) uids.push(firebaseUser.uid);
      return boundTeamUids(uids);
    },
    [staffProfilesRaw, firebaseUser?.uid]
  );

  const resolveKioskScopedViewerUids = useCallback(
    (kioskId: string): string[] => {
      const uids = staffProfilesRaw
        .filter(
          (p) =>
            p.isActive &&
            p.linkedUid &&
            (p.role !== 'store_manager' || p.assignedKioskIds.includes(kioskId))
        )
        .map((p) => p.linkedUid);
      if (firebaseUser?.uid) uids.push(firebaseUser.uid);
      return boundTeamUids(uids);
    },
    [staffProfilesRaw, firebaseUser?.uid]
  );

  const createKiosk = useCallback(
    async (payload: TakeawayKioskPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      if (!sessionCapabilities.canManageTakeawayChain) {
        throw new Error('Chỉ Owner, Quản lý chuỗi hoặc Quản trị viên mới có thể tạo quầy takeaway mới.');
      }

      const code = clampString(payload.code, 40).toUpperCase();
      const name = clampString(payload.name, 160);
      const address = clampString(payload.address, 400);
      const lat = clampCoord(payload.lat, -90, 90);
      const lng = clampCoord(payload.lng, -180, 180);
      const safeInputMapsUrl = sanitizeSafeHttpUrl(payload.mapsUrl, 1000);
      const mapsUrl =
        safeInputMapsUrl ||
        (lat !== null && lng !== null ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : '');
      const radiusMeters = clampRadiusMeters(payload.radiusMeters);
      const checkInNotice = clampString(payload.checkInNotice, 1500);
      const shiftTemplates = sanitizeShiftTemplates(payload.shiftTemplates);

      if (!code || !name || !address || shiftTemplates.length === 0) {
        throw new Error('Vui lòng nhập mã quầy, tên quầy, địa chỉ và ít nhất 1 khung giờ ca.');
      }

      const kioskId = `ksk_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const managerUids = resolveKioskScopedManagerUids(kioskId);
      const viewerUids = resolveKioskScopedViewerUids(kioskId);

      try {
        await setDoc(doc(db, 'takeawayKiosks', kioskId), {
          id: kioskId,
          code,
          name,
          address,
          lat,
          lng,
          mapsUrl,
          radiusMeters,
          checkInNotice,
          shiftTemplates,
          isActive: payload.isActive !== false,
          createdBy: currentUser.id,
          createdByUid: firebaseUser.uid,
          managerUids,
          viewerUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast({
          title: 'Đã tạo quầy takeaway mới',
          message: `${code} — ${name} đã sẵn sàng xếp ca & chấm công GPS.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `takeawayKiosks/${kioskId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canManageTakeawayChain,
      resolveKioskScopedManagerUids,
      resolveKioskScopedViewerUids,
      pushToast,
    ]
  );

  const updateKiosk = useCallback(
    async (id: string, payload: TakeawayKioskPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(id, 'ID quầy');
      const isChainOp = sessionCapabilities.canManageTakeawayChain;
      const isAssignedStoreMgr =
        sessionCapabilities.role === 'store_manager' &&
        sessionCapabilities.assignedKioskIds.includes(id);
      if (!isChainOp && !isAssignedStoreMgr) {
        throw new Error('Bạn không có quyền chỉnh sửa cấu hình quầy này.');
      }

      const code = clampString(payload.code, 40).toUpperCase();
      const name = clampString(payload.name, 160);
      const address = clampString(payload.address, 400);
      const lat = clampCoord(payload.lat, -90, 90);
      const lng = clampCoord(payload.lng, -180, 180);
      const safeInputMapsUrl = sanitizeSafeHttpUrl(payload.mapsUrl, 1000);
      const mapsUrl =
        safeInputMapsUrl ||
        (lat !== null && lng !== null ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : '');
      const radiusMeters = clampRadiusMeters(payload.radiusMeters);
      const checkInNotice = clampString(payload.checkInNotice, 1500);
      const shiftTemplates = sanitizeShiftTemplates(payload.shiftTemplates);

      if (!code || !name || !address || shiftTemplates.length === 0) {
        throw new Error('Vui lòng nhập đầy đủ thông tin quầy và ít nhất 1 khung giờ ca.');
      }

      try {
        await updateDoc(doc(db, 'takeawayKiosks', id), {
          code,
          name,
          address,
          lat,
          lng,
          mapsUrl,
          radiusMeters,
          checkInNotice,
          shiftTemplates,
          isActive: payload.isActive !== false,
          ...(isChainOp
            ? {
                managerUids: resolveKioskScopedManagerUids(id),
                viewerUids: resolveKioskScopedViewerUids(id),
              }
            : {}),
          updatedAt: serverTimestamp(),
        });
        pushToast({
          title: 'Đã cập nhật quầy takeaway',
          message: `Cấu hình điểm bán ${name} (${radiusMeters}m) đã được lưu.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `takeawayKiosks/${id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canManageTakeawayChain,
      sessionCapabilities.role,
      sessionCapabilities.assignedKioskIds,
      resolveKioskScopedManagerUids,
      resolveKioskScopedViewerUids,
      pushToast,
    ]
  );

  const toggleKioskActive = useCallback(
    async (id: string, isActive: boolean) => {
      assertValidId(id, 'ID quầy');
      const isChainOp = sessionCapabilities.canManageTakeawayChain;
      const isAssignedStoreMgr =
        sessionCapabilities.role === 'store_manager' &&
        sessionCapabilities.assignedKioskIds.includes(id);
      if (!isChainOp && !isAssignedStoreMgr) {
        throw new Error('Bạn không có quyền thay đổi trạng thái quầy này.');
      }
      try {
        await updateDoc(doc(db, 'takeawayKiosks', id), {
          isActive,
          updatedAt: serverTimestamp(),
        });
        pushToast({
          title: isActive ? 'Đã mở hoạt động quầy' : 'Đã tạm ngưng quầy',
          message: isActive ? 'Nhân sự có thể được xếp ca tại quầy này.' : 'Quầy đã chuyển sang trạng thái tạm ngưng.',
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `takeawayKiosks/${id}`);
      }
    },
    [
      sessionCapabilities.canManageTakeawayChain,
      sessionCapabilities.role,
      sessionCapabilities.assignedKioskIds,
      pushToast,
    ]
  );

  const createKioskShifts = useCallback(
    async (payload: KioskShiftPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(payload.kioskId, 'ID quầy');
      const isChainOp = sessionCapabilities.canManageTakeawayChain;
      const isAssignedStoreMgr =
        sessionCapabilities.role === 'store_manager' &&
        sessionCapabilities.assignedKioskIds.includes(payload.kioskId);
      if (!isChainOp && !isAssignedStoreMgr) {
        throw new Error('Bạn không có quyền xếp ca cho quầy takeaway này.');
      }

      const kiosk = takeawayKiosks.find((k) => k.id === payload.kioskId);
      if (!kiosk) throw new Error('Không tìm thấy thông tin quầy takeaway.');
      const template = kiosk.shiftTemplates.find((t) => t.id === payload.shiftTemplateId);
      if (!template) throw new Error('Vui lòng chọn khung giờ ca hợp lệ của quầy.');

      const userIds = Array.from(new Set(payload.userIds.filter(Boolean)));
      const workDates = Array.from(new Set(payload.workDates.map((d) => validateDateYMD(d)))).sort();
      const notes = clampString(payload.notes, 500);
      if (userIds.length === 0 || workDates.length === 0) {
        throw new Error('Vui lòng chọn ít nhất 1 nhân sự và 1 ngày làm việc.');
      }

      const staffLookup = new Map(staffProfilesRaw.map((u) => [u.id, u]));
      const managerUids = resolveKioskScopedManagerUids(kiosk.id);
      const ops: Array<(batch: WriteBatch) => void> = [];
      const userDatesNotif = new Map<string, string[]>();

      for (const userId of userIds) {
        const staff = staffLookup.get(userId);
        if (!staff) continue;
        for (const workDate of workDates) {
          const alreadyExists = kioskShifts.some(
            (s) =>
              s.status === 'scheduled' &&
              s.kioskId === kiosk.id &&
              s.userId === userId &&
              s.workDate === workDate &&
              s.shiftTemplateId === template.id
          );
          if (alreadyExists) continue;

          const shiftId = `ksh_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'kioskShifts', shiftId), {
              id: shiftId,
              kioskId: kiosk.id,
              userId,
              assigneeUid: staff.linkedUid || '',
              workDate,
              shiftTemplateId: template.id,
              shiftName: template.name,
              startTime: template.startTime,
              endTime: template.endTime,
              earlyCheckInMinutes: template.earlyCheckInMinutes,
              lateGraceMinutes: template.lateGraceMinutes,
              status: 'scheduled',
              notes,
              createdBy: currentUser.id,
              createdByUid: firebaseUser.uid,
              managerUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          const dates = userDatesNotif.get(userId) || [];
          dates.push(workDate);
          userDatesNotif.set(userId, dates);
        }
      }

      if (ops.length === 0) {
        pushToast({
          title: 'Không có ca mới nào được thêm',
          message: 'Nhân sự đã được xếp đúng ca và ngày này trước đó.',
          tone: 'info',
        });
        return;
      }

      const pushPayloads: Array<{ userId: string; title: string; body: string }> = [];
      for (const [recipientId, dates] of userDatesNotif.entries()) {
        const staff = staffLookup.get(recipientId);
        const dateListText = dates.map((d) => formatDisplayDate(d)).join(', ');
        const title = clampString(`Ca Takeaway mới: ${kiosk.name}`, 200);
        const body = clampString(
          `Bạn được xếp ${template.name} (${template.startTime}–${template.endTime}) tại ${kiosk.name} (${dates.length} ngày: ${dateListText}).`,
          1000
        );
        const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
        ops.push((batch) =>
          batch.set(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientUserId: recipientId,
            recipientUid: staff?.linkedUid || '',
            actorUserId: currentUser.id,
            actorUid: firebaseUser.uid,
            openingId: '',
            kioskId: kiosk.id,
            type: 'kiosk_shift_assigned',
            title,
            message: body,
            requiresConfirmation: false,
            isRead: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        pushPayloads.push({ userId: recipientId, title, body });
      }

      try {
        await commitInChunks(ops);
        for (const p of pushPayloads) {
          dispatchPush([p.userId], p.title, p.body, undefined, false, kiosk.id);
        }
        pushToast({
          title: 'Đã xếp ca quầy takeaway',
          message: `Đã phân công ${ops.length - userDatesNotif.size} ca làm tại ${kiosk.name}.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `kioskShifts/${kiosk.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      sessionCapabilities.canManageTakeawayChain,
      sessionCapabilities.role,
      sessionCapabilities.assignedKioskIds,
      takeawayKiosks,
      staffProfilesRaw,
      kioskShifts,
      resolveKioskScopedManagerUids,
      dispatchPush,
      pushToast,
    ]
  );

  const deleteKioskShift = useCallback(
    async (shiftId: string) => {
      assertValidId(shiftId, 'ID ca làm');
      const existing = kioskShifts.find((s) => s.id === shiftId);
      if (!existing) throw new Error('Không tìm thấy ca làm cần xóa.');
      const isChainOp = sessionCapabilities.canManageTakeawayChain;
      const isAssignedStoreMgr =
        sessionCapabilities.role === 'store_manager' &&
        sessionCapabilities.assignedKioskIds.includes(existing.kioskId);
      if (!isChainOp && !isAssignedStoreMgr) {
        throw new Error('Bạn không có quyền xóa ca tại quầy này.');
      }
      try {
        await deleteDoc(doc(db, 'kioskShifts', shiftId));
        pushToast({
          title: 'Đã xóa ca làm',
          message: `${existing.shiftName} ngày ${formatDisplayDate(existing.workDate)} đã được gỡ khỏi lịch.`,
          tone: 'info',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `kioskShifts/${shiftId}`);
      }
    },
    [
      kioskShifts,
      sessionCapabilities.canManageTakeawayChain,
      sessionCapabilities.role,
      sessionCapabilities.assignedKioskIds,
      pushToast,
    ]
  );

  const checkInKioskShift = useCallback(
    async (input: {
      shiftId: string;
      kioskId: string;
      noticeAcknowledged: boolean;
      lat: number | null;
      lng: number | null;
      note?: string;
    }) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(input.shiftId, 'ID ca làm');
      assertValidId(input.kioskId, 'ID quầy');
      if (!input.noticeAcknowledged) {
        throw new Error('Vui lòng xác nhận đã đọc lưu ý điểm bán trước khi Check-in.');
      }

      const shift = kioskShifts.find((s) => s.id === input.shiftId);
      if (!shift || shift.status !== 'scheduled') {
        throw new Error('Không tìm thấy ca làm đang hoạt động.');
      }
      if (shift.userId !== currentUser.id) {
        throw new Error('Bạn chỉ có thể chấm công cho ca làm của chính mình.');
      }
      if (kioskAttendances.some((a) => a.shiftId === shift.id)) {
        throw new Error('Ca làm này đã được Check-in trước đó.');
      }

      const kiosk = takeawayKiosks.find((k) => k.id === input.kioskId);
      if (!kiosk) throw new Error('Không tìm thấy thông tin quầy takeaway.');

      const userLat = clampCoord(input.lat, -90, 90);
      const userLng = clampCoord(input.lng, -180, 180);
      const gpsEval = evaluateGpsRadius({
        kioskLat: kiosk.lat,
        kioskLng: kiosk.lng,
        radiusMeters: kiosk.radiusMeters,
        userLat,
        userLng,
      });
      const timing = evaluateCheckInTiming({
        workDate: shift.workDate,
        startTime: shift.startTime,
        earlyCheckInMinutes: shift.earlyCheckInMinutes,
        lateGraceMinutes: shift.lateGraceMinutes,
      });

      const attendanceId = `att_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const managerUids = resolveKioskScopedManagerUids(kiosk.id);
      const boundedDistance =
        gpsEval.distanceMeters !== null
          ? Math.min(10_000_000, Math.max(0, Math.round(gpsEval.distanceMeters)))
          : null;

      try {
        await setDoc(doc(db, 'kioskAttendances', attendanceId), {
          id: attendanceId,
          shiftId: shift.id,
          kioskId: kiosk.id,
          userId: currentUser.id,
          userUid: firebaseUser.uid,
          workDate: shift.workDate,
          shiftName: shift.shiftName,
          expectedStartTime: shift.startTime,
          expectedEndTime: shift.endTime,
          checkInAt: serverTimestamp(),
          checkInLat: userLat,
          checkInLng: userLng,
          checkInDistanceMeters: boundedDistance,
          checkInGpsWarning: gpsEval.gpsWarning,
          checkInStatus: timing.status,
          checkInNote: clampString(input.note || '', 300),
          noticeAcknowledged: true,
          checkOutAt: null,
          checkOutLat: null,
          checkOutLng: null,
          checkOutDistanceMeters: null,
          checkOutGpsWarning: false,
          checkOutStatus: null,
          checkOutNote: '',
          managerUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast({
          title: gpsEval.gpsWarning ? 'Check-in thành công (có cảnh báo GPS)' : 'Check-in thành công',
          message: `${kiosk.name} · ${timing.label}${
            boundedDistance !== null ? ` · Cách quầy ${boundedDistance}m` : ''
          }`,
          tone: gpsEval.gpsWarning ? 'warning' : 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `kioskAttendances/${attendanceId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      kioskShifts,
      kioskAttendances,
      takeawayKiosks,
      resolveKioskScopedManagerUids,
      pushToast,
    ]
  );

  const checkOutKioskShift = useCallback(
    async (input: {
      attendanceId: string;
      kioskId: string;
      lat: number | null;
      lng: number | null;
      note?: string;
    }) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(input.attendanceId, 'ID chấm công');
      assertValidId(input.kioskId, 'ID quầy');

      const att = kioskAttendances.find((a) => a.id === input.attendanceId);
      if (!att) throw new Error('Không tìm thấy bản ghi Check-in.');
      if (att.checkOutAt) throw new Error('Ca làm này đã Check-out rồi.');

      const kiosk = takeawayKiosks.find((k) => k.id === input.kioskId);
      if (!kiosk) throw new Error('Không tìm thấy thông tin quầy takeaway.');

      const userLat = clampCoord(input.lat, -90, 90);
      const userLng = clampCoord(input.lng, -180, 180);
      const gpsEval = evaluateGpsRadius({
        kioskLat: kiosk.lat,
        kioskLng: kiosk.lng,
        radiusMeters: kiosk.radiusMeters,
        userLat,
        userLng,
      });
      const timing = evaluateCheckOutTiming({
        workDate: att.workDate,
        startTime: att.expectedStartTime,
        endTime: att.expectedEndTime,
      });
      const boundedDistance =
        gpsEval.distanceMeters !== null
          ? Math.min(10_000_000, Math.max(0, Math.round(gpsEval.distanceMeters)))
          : null;

      try {
        await updateDoc(doc(db, 'kioskAttendances', att.id), {
          checkOutAt: serverTimestamp(),
          checkOutLat: userLat,
          checkOutLng: userLng,
          checkOutDistanceMeters: boundedDistance,
          checkOutGpsWarning: gpsEval.gpsWarning,
          checkOutStatus: timing.status,
          checkOutNote: clampString(input.note || '', 300),
          updatedAt: serverTimestamp(),
        });
        pushToast({
          title: gpsEval.gpsWarning ? 'Check-out thành công (cảnh báo GPS)' : 'Check-out thành công',
          message: `${kiosk.name} · ${timing.label}${
            boundedDistance !== null ? ` · Cách quầy ${boundedDistance}m` : ''
          }`,
          tone: gpsEval.gpsWarning ? 'warning' : 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `kioskAttendances/${att.id}`);
      }
    },
    [firebaseUser, currentUser, kioskAttendances, takeawayKiosks, pushToast]
  );

  const createKioskFeedback = useCallback(
    async (payload: KioskFeedbackPayloadInput) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(payload.kioskId, 'ID quầy');
      const kiosk = takeawayKiosks.find((k) => k.id === payload.kioskId);
      if (!kiosk) throw new Error('Không tìm thấy thông tin quầy takeaway.');

      const workDate = validateDateYMD(payload.workDate, 'Ngày phản hồi');
      const category: KioskFeedbackCategory = VALID_FEEDBACK_CATEGORIES.includes(payload.category)
        ? payload.category
        : 'other';
      const priority: KioskFeedbackPriority = VALID_FEEDBACK_PRIORITIES.includes(payload.priority)
        ? payload.priority
        : 'medium';
      const title = clampString(payload.title, 160);
      const description = clampString(payload.description, 2000);
      if (!title || !description) {
        throw new Error('Vui lòng nhập tiêu đề và mô tả chi tiết phản hồi.');
      }

      const feedbackId = `fbk_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const managerUids = resolveKioskScopedManagerUids(kiosk.id);

      const scopedManagers = staffProfilesRaw.filter(
        (p) =>
          p.isActive &&
          p.id !== currentUser.id &&
          (isChainOperatorRole(p.role) ||
            (p.role === 'store_manager' && p.assignedKioskIds.includes(kiosk.id)))
      );

      const notifTitle = clampString(`Phản hồi điểm bán: ${kiosk.name}`, 200);
      const notifMsg = clampString(`${currentUser.internalName}: ${title}`, 1000);

      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (batch) =>
            batch.set(doc(db, 'kioskFeedbacks', feedbackId), {
              id: feedbackId,
              kioskId: kiosk.id,
              userId: currentUser.id,
              authorUid: firebaseUser.uid,
              workDate,
              category,
              priority,
              title,
              description,
              status: 'open',
              resolutionNote: '',
              resolvedByUserId: '',
              managerUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
        ];

        for (const mgr of scopedManagers) {
          const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
          ops.push((batch) =>
            batch.set(doc(db, 'notifications', notifId), {
              id: notifId,
              recipientUserId: mgr.id,
              recipientUid: mgr.linkedUid || '',
              actorUserId: currentUser.id,
              actorUid: firebaseUser.uid,
              openingId: '',
              kioskId: kiosk.id,
              type: 'kiosk_feedback',
              title: notifTitle,
              message: notifMsg,
              requiresConfirmation: false,
              isRead: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }

        await commitInChunks(ops);
        dispatchPush(
          scopedManagers.map((m) => m.id),
          notifTitle,
          notifMsg,
          undefined,
          false,
          kiosk.id
        );
        pushToast({
          title: 'Đã gửi phản hồi điểm bán',
          message: `Phản hồi tại ${kiosk.name} đã được chuyển tới quản lý phụ trách.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `kioskFeedbacks/${feedbackId}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      takeawayKiosks,
      staffProfilesRaw,
      resolveKioskScopedManagerUids,
      dispatchPush,
      pushToast,
    ]
  );

  const updateKioskFeedbackStatus = useCallback(
    async (input: { feedbackId: string; status: KioskFeedbackStatus; resolutionNote: string }) => {
      if (!firebaseUser || !currentUser) throw new Error('Bạn chưa đăng nhập.');
      assertValidId(input.feedbackId, 'ID phản hồi');
      const existing = kioskFeedbacks.find((f) => f.id === input.feedbackId);
      if (!existing) throw new Error('Không tìm thấy phản hồi cần cập nhật.');

      const isChainOp = sessionCapabilities.canManageTakeawayChain;
      const isAssignedStoreMgr =
        sessionCapabilities.role === 'store_manager' &&
        sessionCapabilities.assignedKioskIds.includes(existing.kioskId);
      if (!isChainOp && !isAssignedStoreMgr) {
        throw new Error('Bạn không có quyền xử lý phản hồi của quầy này.');
      }

      const nextStatus: KioskFeedbackStatus = VALID_FEEDBACK_STATUSES.includes(input.status)
        ? input.status
        : existing.status;

      try {
        await updateDoc(doc(db, 'kioskFeedbacks', existing.id), {
          status: nextStatus,
          resolutionNote: clampString(input.resolutionNote, 1000),
          resolvedByUserId: currentUser.id,
          updatedAt: serverTimestamp(),
        });
        pushToast({
          title: 'Đã cập nhật trạng thái phản hồi',
          message: 'Thông tin xử lý điểm bán đã được lưu lên đám mây.',
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `kioskFeedbacks/${existing.id}`);
      }
    },
    [
      firebaseUser,
      currentUser,
      kioskFeedbacks,
      sessionCapabilities.canManageTakeawayChain,
      sessionCapabilities.role,
      sessionCapabilities.assignedKioskIds,
      pushToast,
    ]
  );

  const exportBackupJson = useCallback((): BackupPayload => {
    return {
      version: 3,
      exportedAt: new Date().toISOString(),
      users: adminUsers.length > 0 ? adminUsers : publicUsers,
      openings,
      assignments,
      notifications,
      dayOffs,
      takeawayKiosks,
      kioskShifts,
      kioskAttendances,
      kioskFeedbacks,
    };
  }, [
    adminUsers,
    publicUsers,
    openings,
    assignments,
    notifications,
    dayOffs,
    takeawayKiosks,
    kioskShifts,
    kioskAttendances,
    kioskFeedbacks,
  ]);

  const importBackupJson = useCallback(
    async (payload: BackupPayload) => {
      if (!firebaseUser) throw new Error('Bạn chưa đăng nhập.');
      if (!payload || !Array.isArray(payload.users) || !Array.isArray(payload.openings) || !Array.isArray(payload.assignments)) {
        throw new Error('Tệp sao lưu JSON không đúng cấu trúc.');
      }

      const existingStaffMap = new Map(staffProfilesRaw.map((u) => [u.id, u]));
      const teamUids = activeTeamUids;
      const resolvedUidMap = new Map<string, string>(
        staffProfilesRaw.map((u) => [u.id, u.linkedUid || ''])
      );
      const mergedProfilesForDayOff = new Map<
        string,
        { id: string; role: UserRole; isActive: boolean; linkedUid: string }
      >(
        staffProfilesRaw.map((u) => [
          u.id,
          { id: u.id, role: u.role, isActive: u.isActive, linkedUid: u.linkedUid || '' },
        ])
      );

      try {
        // 1. Upsert users -> staffProfiles + staffPrivate + members/admins access sync
        const userOps: Array<(batch: WriteBatch) => void> = [];
        for (const u of payload.users) {
          const staffId = sanitizeId(u.id, 'usr');
          const prev = existingStaffMap.get(staffId);
          const prevPriv = staffPrivateMap[staffId];
          const linkedUid = prev?.linkedUid || u.linkedUid || '';
          const role: UserRole = normalizeUserRole(u.role as LegacyUserRole);
          const canScheduleOpenings = resolveCanScheduleOpenings(role, u.canScheduleOpenings);
          const canGoOpening = resolveCanGoOpening(u.canGoOpening);
          const assignedKioskIds =
            role === 'store_manager' ? sanitizeKioskIds(u.assignedKioskIds) : [];
          const isActive = Boolean(u.isActive);

          resolvedUidMap.set(staffId, linkedUid);
          mergedProfilesForDayOff.set(staffId, { id: staffId, role, isActive, linkedUid });

          userOps.push((batch) => {
            if (prev) {
              batch.update(doc(db, 'staffProfiles', staffId), {
                internalName: clampString(u.internalName || 'Nhân sự', 120),
                username: validateUsername(u.username || staffId.toLowerCase()),
                role,
                canScheduleOpenings,
                canGoOpening,
                assignedKioskIds,
                department: clampString(u.department, 120),
                isActive,
                linkedUid,
                teamUids,
                updatedAt: serverTimestamp(),
              });
            } else {
              batch.set(doc(db, 'staffProfiles', staffId), {
                id: staffId,
                internalName: clampString(u.internalName || 'Nhân sự', 120),
                username: validateUsername(u.username || staffId.toLowerCase()),
                role,
                canScheduleOpenings,
                canGoOpening,
                assignedKioskIds,
                department: clampString(u.department, 120),
                isActive,
                linkedUid,
                teamUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          });

          userOps.push((batch) =>
            batch.set(
              doc(db, 'staffPrivate', staffId),
              {
                staffId,
                phone: clampString(u.phone, 40),
                email: clampString(u.linkedEmail || prevPriv?.email || '', 200).toLowerCase(),
                linkedUid,
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            )
          );

          if (linkedUid) {
            const accessPlan = resolveUserAccessSyncPlan({
              linkedUid,
              actorUid: firebaseUser.uid,
              previousRole: prev?.role || role,
              nextRole: role,
              previousIsActive: prev ? prev.isActive : isActive,
              nextIsActive: isActive,
              previousCanScheduleOpenings: prev?.canScheduleOpenings ?? canScheduleOpenings,
              nextCanScheduleOpenings: canScheduleOpenings,
              previousAssignedKioskIds: prev?.assignedKioskIds ?? assignedKioskIds,
              nextAssignedKioskIds: assignedKioskIds,
            });

            const memberSnap = await getDoc(doc(db, 'members', linkedUid)).catch(() => null);
            const adminSnap =
              accessPlan.adminGrantAction !== 'none' || !prev
                ? await getDoc(doc(db, 'admins', linkedUid)).catch(() => null)
                : null;

            if (accessPlan.syncMemberDoc || !memberSnap?.exists()) {
              userOps.push((batch) => {
                if (memberSnap?.exists()) {
                  batch.update(doc(db, 'members', linkedUid), {
                    staffId,
                    role,
                    canScheduleOpenings,
                    assignedKioskIds,
                    isActive,
                    updatedAt: serverTimestamp(),
                  });
                } else {
                  batch.set(doc(db, 'members', linkedUid), {
                    uid: linkedUid,
                    staffId,
                    role,
                    canScheduleOpenings,
                    assignedKioskIds,
                    isActive,
                    inviteId: '',
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                }
              });
            }

            if (role === 'admin' && !adminSnap?.exists()) {
              userOps.push((batch) =>
                batch.set(doc(db, 'admins', linkedUid), {
                  uid: linkedUid,
                  createdBy: firebaseUser.uid,
                  createdAt: serverTimestamp(),
                })
              );
            } else if (
              accessPlan.adminGrantAction === 'delete' &&
              linkedUid !== firebaseUser.uid &&
              adminSnap?.exists()
            ) {
              userOps.push((batch) => batch.delete(doc(db, 'admins', linkedUid)));
            }
          }
        }
        await commitInChunks(userOps);

        // 2. Upsert openings
        const existingOpSet = new Set(openings.map((o) => o.id));
        const openingOps: Array<(batch: WriteBatch) => void> = payload.openings.map((op) => {
          const openingId = sanitizeId(op.id, 'op');
          const startDate = validateDateYMD(op.startDate);
          const endDate = op.endDate >= startDate ? validateDateYMD(op.endDate) : startDate;
          return (batch) => {
            if (existingOpSet.has(openingId)) {
              batch.update(doc(db, 'openings', openingId), {
                customerName: clampString(op.customerName, 160),
                locationName: clampString(op.locationName || op.customerName, 160),
                address: clampString(op.address, 400),
                lat: clampCoord(op.lat, -90, 90),
                lng: clampCoord(op.lng, -180, 180),
                mapsUrl: sanitizeSafeHttpUrl(op.mapsUrl, 1000),
                startDate,
                endDate,
                notes: clampString(op.notes, 2000),
                teamUids,
                updatedAt: serverTimestamp(),
              });
            } else {
              batch.set(doc(db, 'openings', openingId), {
                id: openingId,
                customerName: clampString(op.customerName, 160),
                locationName: clampString(op.locationName || op.customerName, 160),
                address: clampString(op.address, 400),
                lat: clampCoord(op.lat, -90, 90),
                lng: clampCoord(op.lng, -180, 180),
                mapsUrl: sanitizeSafeHttpUrl(op.mapsUrl, 1000),
                startDate,
                endDate,
                notes: clampString(op.notes, 2000),
                status: VALID_OPENING_STATUSES.includes(op.status) ? op.status : 'active',
                createdBy: clampString(op.createdBy || currentUser?.id || 'usr_admin_1', 128),
                createdByUid: firebaseUser.uid,
                teamUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          };
        });
        await commitInChunks(openingOps);

        // 3. Upsert assignments
        const existingAsgSet = new Set(assignments.map((a) => a.id));
        const asgOps: Array<(batch: WriteBatch) => void> = payload.assignments.map((a) => {
          const asgId = sanitizeId(a.id, 'asg');
          const openingId = sanitizeId(a.openingId, 'op');
          const userId = sanitizeId(a.userId, 'usr');
          const assigneeUid = resolvedUidMap.get(userId) || '';
          return (batch) => {
            if (existingAsgSet.has(asgId)) {
              batch.update(doc(db, 'assignments', asgId), {
                workDate: validateDateYMD(a.workDate),
                session: VALID_SESSIONS.includes(a.session) ? a.session : 'full_day',
                confirmationStatus: VALID_CONFIRMATIONS.includes(a.confirmationStatus)
                  ? a.confirmationStatus
                  : 'pending',
                busyNote: clampString(a.busyNote, 500),
                assigneeUid,
                teamUids,
                updatedAt: serverTimestamp(),
              });
            } else {
              batch.set(doc(db, 'assignments', asgId), {
                id: asgId,
                openingId,
                userId,
                assigneeUid,
                workDate: validateDateYMD(a.workDate),
                session: VALID_SESSIONS.includes(a.session) ? a.session : 'full_day',
                confirmationStatus: VALID_CONFIRMATIONS.includes(a.confirmationStatus)
                  ? a.confirmationStatus
                  : 'pending',
                busyNote: clampString(a.busyNote, 500),
                teamUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          };
        });
        await commitInChunks(asgOps);

        // 4. Upsert dayOffs if included in backup
        if (Array.isArray(payload.dayOffs) && payload.dayOffs.length > 0) {
          const existingOffSet = new Set(dayOffs.map((d) => d.id));
          const mergedProfilesList = Array.from(mergedProfilesForDayOff.values());
          const dayOffOps: Array<(batch: WriteBatch) => void> = payload.dayOffs.map((off) => {
            const offId = sanitizeId(off.id, 'off');
            const userId = sanitizeId(off.userId, 'usr');
            const workDate = validateDateYMD(off.workDate);
            const session: WorkSession = VALID_SESSIONS.includes(off.session) ? off.session : 'full_day';
            const reason = clampString(off.reason, 300);
            const offTeamUids = resolveDayOffTeamUids({
              staffProfiles: mergedProfilesList,
              targetUserId: userId,
              actorUid: firebaseUser.uid,
            });
            return (batch) => {
              if (existingOffSet.has(offId)) {
                batch.update(doc(db, 'staffDayOffs', offId), {
                  workDate,
                  session,
                  reason,
                  teamUids: offTeamUids,
                  updatedAt: serverTimestamp(),
                });
              } else {
                batch.set(doc(db, 'staffDayOffs', offId), {
                  id: offId,
                  userId,
                  workDate,
                  session,
                  reason,
                  createdByUserId: clampString(off.createdByUserId || currentUser?.id || 'usr_admin_1', 128),
                  createdByUid: firebaseUser.uid,
                  teamUids: offTeamUids,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            };
          });
          await commitInChunks(dayOffOps);
        }

        // 5. Upsert takeawayKiosks if included in backup
        if (Array.isArray(payload.takeawayKiosks) && payload.takeawayKiosks.length > 0) {
          const existingKioskSet = new Set(takeawayKiosks.map((k) => k.id));
          const kioskOps: Array<(batch: WriteBatch) => void> = payload.takeawayKiosks.map((k) => {
            const kioskId = sanitizeId(k.id, 'ksk');
            const managerUids = resolveKioskScopedManagerUids(kioskId);
            const viewerUids = resolveKioskScopedViewerUids(kioskId);
            const templates = sanitizeShiftTemplates(k.shiftTemplates);
            return (batch) => {
              if (existingKioskSet.has(kioskId)) {
                batch.update(doc(db, 'takeawayKiosks', kioskId), {
                  code: clampString(k.code, 40),
                  name: clampString(k.name, 160),
                  address: clampString(k.address, 400),
                  lat: clampCoord(k.lat, -90, 90),
                  lng: clampCoord(k.lng, -180, 180),
                  mapsUrl: sanitizeSafeHttpUrl(k.mapsUrl, 1000),
                  radiusMeters: clampRadiusMeters(k.radiusMeters),
                  checkInNotice: clampString(k.checkInNotice, 1500),
                  shiftTemplates: templates,
                  isActive: k.isActive !== false,
                  managerUids,
                  viewerUids,
                  updatedAt: serverTimestamp(),
                });
              } else {
                batch.set(doc(db, 'takeawayKiosks', kioskId), {
                  id: kioskId,
                  code: clampString(k.code || kioskId, 40),
                  name: clampString(k.name || 'Quầy Takeaway', 160),
                  address: clampString(k.address || 'Đang cập nhật', 400),
                  lat: clampCoord(k.lat, -90, 90),
                  lng: clampCoord(k.lng, -180, 180),
                  mapsUrl: sanitizeSafeHttpUrl(k.mapsUrl, 1000),
                  radiusMeters: clampRadiusMeters(k.radiusMeters),
                  checkInNotice: clampString(k.checkInNotice, 1500),
                  shiftTemplates: templates,
                  isActive: k.isActive !== false,
                  createdBy: clampString(k.createdBy || currentUser?.id || 'usr_admin_1', 128),
                  createdByUid: firebaseUser.uid,
                  managerUids,
                  viewerUids,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            };
          });
          await commitInChunks(kioskOps);
        }

        pushToast({
          title: 'Đã nhập bản sao lưu thành công',
          message: `Đã đồng bộ ${payload.users.length} nhân sự và ${payload.openings.length} sự kiện lên đám mây.`,
          tone: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'backup/import');
      }
    },
    [
      firebaseUser,
      staffProfilesRaw,
      staffPrivateMap,
      openings,
      assignments,
      dayOffs,
      takeawayKiosks,
      activeTeamUids,
      currentUser?.id,
      resolveKioskScopedManagerUids,
      resolveKioskScopedViewerUids,
      pushToast,
    ]
  );

  return {
    firebaseUser,
    authGateState,
    sessionCapabilities,
    activeTeamUids,
    setAdminDirectoryActive,
    adminUsers,
    joinRequestStatus,
    joinRequests,
    currentUser,
    snapshot,
    takeawayKiosks,
    kioskShifts,
    kioskAttendances,
    kioskFeedbacks,
    isBooting,
    wsConnected,
    toasts,
    dismissToast,
    pushToast,
    popupQueue,
    enqueuePopup,
    enqueueTestPopup,
    dismissTopPopup,
    clearPopupQueue,
    apiFetch,
    loginWithGoogle,
    submitJoinRequest,
    logout,
    fetchSnapshot,
    createOpening,
    updateOpening,
    cancelOpening,
    restoreOpening,
    deleteOpening,
    respondAssignment,
    requestConfirmationReminder,
    sendUpcoming24hReminders,
    markAllNotificationsRead,
    markNotificationRead,
    saveDayOffs,
    updateDayOff,
    deleteDayOff,
    createUser,
    updateUser,
    linkGoogleAccountToStaff,
    approveAndCreateUserFromRequest,
    dismissJoinRequest,
    syncTeamUidsEverywhere,
    deleteUser,
    createKiosk,
    updateKiosk,
    toggleKioskActive,
    createKioskShifts,
    deleteKioskShift,
    checkInKioskShift,
    checkOutKioskShift,
    createKioskFeedback,
    updateKioskFeedbackStatus,
    exportBackupJson,
    importBackupJson,
  };
}
