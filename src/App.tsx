import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarRange,
  ClipboardCheck,
  HelpCircle,
  LogOut,
  Map as MapIcon,
  MessageSquare,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Store,
  Sun,
  X,
} from 'lucide-react';
import type {
  ConfirmationStatus,
  OpeningEvent,
  OpeningPayloadInput,
  RespondAssignmentOptions,
  TopWorkspace,
} from './shared/types';
import { APP_VERSION_DISPLAY_TAG } from './shared/appVersion';
import { useRealtimeSync } from './hooks/useRealtimeSync';
import { usePushNotifications } from './hooks/usePushNotifications';
import { computeConflicts } from './utils/scheduleUtils';
import { filterScopedKiosks } from './utils/takeawayUtils';
import {
  APP_MODULES,
  canAccessConfigTabRole,
  resolveAllowedWorkspaces,
  resolveDefaultWorkspace,
} from './lib/firestoreValidation';
import {
  getNextThemePreference,
  themePreferenceLabel,
  useThemePreference,
} from './utils/themePreference';
import {
  installAudioUnlockListeners,
  triggerDeviceNotificationAlert,
  unlockNotificationAudio,
} from './utils/notificationSound';
import { LoginView } from './components/LoginView';
import { GanttTimelineView } from './components/GanttTimelineView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  ConfigTabSkeleton,
  DrawerSkeleton,
  MapTabSkeleton,
  NotificationsTabSkeleton,
  TakeawayTabSkeleton,
} from './components/LazyLoadFallbacks';

const LocationMapView = lazy(() =>
  import('./components/LocationMapView').then((m) => ({ default: m.LocationMapView }))
);
const NotificationsView = lazy(() =>
  import('./components/NotificationsView').then((m) => ({ default: m.NotificationsView }))
);
const ConfigWorkspaceView = lazy(() =>
  import('./components/ConfigWorkspaceView').then((m) => ({ default: m.ConfigWorkspaceView }))
);
const OpeningFormDrawer = lazy(() =>
  import('./components/OpeningFormDrawer').then((m) => ({ default: m.OpeningFormDrawer }))
);
const OpeningDetailDrawer = lazy(() =>
  import('./components/OpeningDetailDrawer').then((m) => ({ default: m.OpeningDetailDrawer }))
);
const DayOffDrawer = lazy(() =>
  import('./components/DayOffDrawer').then((m) => ({ default: m.DayOffDrawer }))
);
const NotificationPopupModal = lazy(() =>
  import('./components/NotificationPopupModal').then((m) => ({ default: m.NotificationPopupModal }))
);
const OnboardingTourOverlay = lazy(() =>
  import('./components/OnboardingTourOverlay').then((m) => ({ default: m.OnboardingTourOverlay }))
);
const RoleUserGuideModal = lazy(() =>
  import('./components/RoleUserGuideModal').then((m) => ({ default: m.RoleUserGuideModal }))
);
const TakeawayAttendanceView = lazy(() =>
  import('./components/TakeawayAttendanceView').then((m) => ({
    default: m.TakeawayAttendanceView,
  }))
);
const TakeawayKiosksView = lazy(() =>
  import('./components/TakeawayKiosksView').then((m) => ({ default: m.TakeawayKiosksView }))
);
const TakeawayMapView = lazy(() =>
  import('./components/TakeawayMapView').then((m) => ({ default: m.TakeawayMapView }))
);
const TakeawayFeedbackView = lazy(() =>
  import('./components/TakeawayFeedbackView').then((m) => ({ default: m.TakeawayFeedbackView }))
);
import {
  buildInteractiveTourSteps,
  getOnboardingTipsSeenAt,
  hasSeenOnboardingTips,
  markOnboardingTipsSeen,
  onboardingExactRoleTitle,
  resolveOnboardingRoleGroup,
} from './utils/onboardingTips';

const PUSH_BANNER_DISMISSED_KEY = 'hcn_push_banner_dismissed_v1';

type AppTab = 'schedule' | 'map' | 'notifications';
type TakeawayTab =
  | 'tk_attendance'
  | 'tk_kiosks'
  | 'tk_map'
  | 'tk_feedback'
  | 'notifications';

export default function App() {
  const {
    firebaseUser,
    authGateState,
    sessionCapabilities,
    activeTeamUids,
    setAdminDirectoryActive,
    adminUsers,
    joinRequestStatus,
    joinRequests,
    auditLogs,
    fetchScopedAuditLogs,
    currentUser,
    snapshot,
    stores,
    takeawayKiosks,
    kioskShifts,
    kioskAttendances,
    kioskFeedbacks,
    isBooting,
    wsConnected,
    toasts,
    dismissToast,
    popupQueue,
    enqueueTestPopup,
    dismissTopPopup,
    apiFetch,
    loginWithGoogle,
    submitJoinRequest,
    logout,
    fetchSnapshot,
    updateSelfDefaultWorkspace,
    createOpening,
    updateOpening,
    updateOpeningPic,
    cancelOpening,
    restoreOpening,
    deleteOpening,
    respondAssignment,
    requestConfirmationReminder,
    sendUpcoming24hReminders,
    saveDayOffs,
    updateDayOff,
    deleteDayOff,
    markAllNotificationsRead,
    markNotificationRead,
    createUser,
    updateUser,
    linkGoogleAccountToStaff,
    approveAndCreateUserFromRequest,
    dismissJoinRequest,
    syncTeamUidsEverywhere,
    deleteUser,
    createStore,
    updateStore,
    toggleStoreActive,
    deleteStore,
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
  } = useRealtimeSync();

  const allowedWorkspaces = useMemo(
    () => resolveAllowedWorkspaces(sessionCapabilities.allowedWorkspaces),
    [sessionCapabilities.allowedWorkspaces]
  );
  const canAccessOpening = allowedWorkspaces.includes('opening');
  const canAccessTakeaway = allowedWorkspaces.includes('takeaway');
  const canAccessConfigTab = Boolean(
    sessionCapabilities.isActive &&
      (sessionCapabilities.canAccessConfigTab ?? canAccessConfigTabRole(sessionCapabilities.role))
  );
  const canSelectPic = Boolean(
    sessionCapabilities.isActive && sessionCapabilities.canScheduleOpenings
  );

  const {
    preference: themePreference,
    effectiveTheme,
    setPreference: setThemePreference,
  } = useThemePreference();

  const [activeWorkspace, setActiveWorkspace] = useState<TopWorkspace>('opening');
  const [activeTab, setActiveTab] = useState<AppTab>('schedule');
  const [takeawayTab, setTakeawayTab] = useState<TakeawayTab>('tk_attendance');
  const [formOpen, setFormOpen] = useState(false);
  const [dayOffOpen, setDayOffOpen] = useState(false);
  const [editingOpening, setEditingOpening] = useState<OpeningEvent | null>(null);
  const [tipsOpen, setTipsOpen] = useState(false);
  const [onboardingSeenAt, setOnboardingSeenAt] = useState<string | null>(null);
  const tipsAutoTriggeredUidRef = useRef<string | null>(null);
  const workspaceInitializedAccountRef = useRef<string | null>(null);
  const [pushBannerDismissed, setPushBannerDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(PUSH_BANNER_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [selectedOpeningId, setSelectedOpeningId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return params.get('openingId') || null;
  });

  const [userGuideOpen, setUserGuideOpen] = useState(false);
  const [bootLogoFailed, setBootLogoFailed] = useState(false);

  const pushState = usePushNotifications({
    uid: firebaseUser?.uid || null,
    staffId: currentUser?.id || null,
    teamUids: activeTeamUids,
    apiFetch,
  });

  const onboardingAccountKey = firebaseUser?.uid || currentUser?.id || null;
  const onboardingRoleGroup = useMemo(
    () => resolveOnboardingRoleGroup(sessionCapabilities),
    [sessionCapabilities]
  );
  const exactRoleLabel = useMemo(
    () => onboardingExactRoleTitle(sessionCapabilities.role),
    [sessionCapabilities.role]
  );

  useEffect(() => {
    if (isBooting || !currentUser || !onboardingAccountKey) {
      if (!currentUser) {
        tipsAutoTriggeredUidRef.current = null;
        setTipsOpen(false);
        setOnboardingSeenAt(null);
      }
      return;
    }

    const existingSeenAt = getOnboardingTipsSeenAt(onboardingAccountKey);
    setOnboardingSeenAt(existingSeenAt);

    if (
      hasSeenOnboardingTips(onboardingAccountKey) ||
      tipsAutoTriggeredUidRef.current === onboardingAccountKey ||
      popupQueue.length > 0
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      tipsAutoTriggeredUidRef.current = onboardingAccountKey;
      setTipsOpen(true);
    }, 450);

    return () => window.clearTimeout(timer);
  }, [isBooting, currentUser, onboardingAccountKey, popupQueue.length]);

  const handleDismissOnboardingTips = useCallback(
    (returnToSchedule: boolean) => {
      if (onboardingAccountKey) {
        tipsAutoTriggeredUidRef.current = onboardingAccountKey;
        const saved = markOnboardingTipsSeen(onboardingAccountKey);
        setOnboardingSeenAt(saved?.seenAt || new Date().toISOString());
      }
      setTipsOpen(false);
      if (returnToSchedule) {
        setActiveTab('schedule');
      }
    },
    [onboardingAccountKey]
  );

  const handleSelectWorkspace = useCallback(
    (nextWorkspace: TopWorkspace) => {
      if (nextWorkspace === 'opening' && !canAccessOpening) return;
      if (nextWorkspace === 'takeaway' && !canAccessTakeaway) return;
      if (nextWorkspace === 'config' && !canAccessConfigTab) return;
      setActiveWorkspace(nextWorkspace);
    },
    [canAccessOpening, canAccessTakeaway, canAccessConfigTab]
  );

  const handleReplayOnboardingTips = useCallback(() => {
    if (onboardingAccountKey) {
      tipsAutoTriggeredUidRef.current = onboardingAccountKey;
    }
    if (canAccessOpening) {
      handleSelectWorkspace('opening');
      setActiveTab('schedule');
    } else if (canAccessTakeaway) {
      handleSelectWorkspace('takeaway');
      setTakeawayTab('tk_attendance');
    } else if (canAccessConfigTab) {
      handleSelectWorkspace('config');
    }
    setTipsOpen(true);
  }, [canAccessOpening, canAccessTakeaway, canAccessConfigTab, onboardingAccountKey, handleSelectWorkspace]);

  const handleTestSoundAndPopup = useCallback(async () => {
    await unlockNotificationAudio();
    await triggerDeviceNotificationAlert('assigned', true);
    enqueueTestPopup();
  }, [enqueueTestPopup]);

  const handleQuickRespond = useCallback(
    (
      openingId: string,
      status: ConfirmationStatus,
      busyNote = '',
      options?: RespondAssignmentOptions
    ) => respondAssignment(openingId, status, busyNote, options),
    [respondAssignment]
  );

  const handleOpenCreate = useCallback(() => {
    setEditingOpening(null);
    setFormOpen(true);
  }, []);

  const handleOpenDayOff = useCallback(() => {
    setDayOffOpen(true);
  }, []);

  const handleSelectOpening = useCallback((op: OpeningEvent) => {
    setSelectedOpeningId(op.id);
  }, []);

  const handleSaveOpening = useCallback(
    async (payload: OpeningPayloadInput, editingId?: string) => {
      if (editingId) {
        await updateOpening(editingId, payload);
      } else {
        await createOpening(payload);
      }
    },
    [createOpening, updateOpening]
  );

  useEffect(() => {
    const cleanupAudio = installAudioUnlockListeners();
    return () => cleanupAudio();
  }, []);

  useEffect(() => {
    if (isBooting || !currentUser || !onboardingAccountKey) {
      if (!currentUser) {
        workspaceInitializedAccountRef.current = null;
      }
      return;
    }

    if (workspaceInitializedAccountRef.current !== onboardingAccountKey) {
      workspaceInitializedAccountRef.current = onboardingAccountKey;
      const initialWorkspace: TopWorkspace =
        allowedWorkspaces.length > 0
          ? resolveDefaultWorkspace(sessionCapabilities.defaultWorkspace, allowedWorkspaces)
          : canAccessConfigTab
          ? 'config'
          : 'opening';
      setActiveWorkspace(initialWorkspace);
      return;
    }

    if (activeWorkspace === 'opening' && !canAccessOpening) {
      setActiveWorkspace(
        canAccessTakeaway ? 'takeaway' : canAccessConfigTab ? 'config' : 'opening'
      );
    } else if (activeWorkspace === 'takeaway' && !canAccessTakeaway) {
      setActiveWorkspace(
        canAccessOpening ? 'opening' : canAccessConfigTab ? 'config' : 'takeaway'
      );
    } else if (activeWorkspace === 'config' && !canAccessConfigTab) {
      setActiveWorkspace(
        allowedWorkspaces.length > 0
          ? resolveDefaultWorkspace(sessionCapabilities.defaultWorkspace, allowedWorkspaces)
          : 'opening'
      );
    }
  }, [
    isBooting,
    currentUser,
    onboardingAccountKey,
    allowedWorkspaces,
    sessionCapabilities.defaultWorkspace,
    canAccessOpening,
    canAccessTakeaway,
    canAccessConfigTab,
    activeWorkspace,
  ]);

  useEffect(() => {
    setAdminDirectoryActive(activeWorkspace === 'config' && canAccessConfigTab);
  }, [activeWorkspace, canAccessConfigTab, setAdminDirectoryActive]);

  useEffect(() => {
    if (formOpen && (!canAccessOpening || !sessionCapabilities.canScheduleOpenings)) {
      setFormOpen(false);
      setEditingOpening(null);
    }
  }, [formOpen, canAccessOpening, sessionCapabilities.canScheduleOpenings]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.has('openingId')) {
      params.delete('openingId');
      const nextSearch = params.toString();
      window.history.replaceState(
        {},
        '',
        `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`
      );
    }

    if (!('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data as
        | {
            type?: string;
            openingId?: string | null;
            title?: string;
            body?: string;
            requiresConfirmation?: boolean;
            tag?: string;
          }
        | undefined;
      if (data?.type === 'HCN_OPEN_FROM_PUSH' && data.openingId) {
        setSelectedOpeningId(data.openingId);
      } else if (data?.type === 'HCN_PUSH_RECEIVED' && data.tag === 'hcn-test-push') {
        void triggerDeviceNotificationAlert('assigned', Boolean(data.requiresConfirmation));
        enqueueTestPopup({
          title: data.title || 'HCN Khai Trương — Thông báo thử',
          message: data.body || 'Thiết bị đã nhận được thông báo đẩy, âm thanh và pop-up.',
          openingId: data.openingId || null,
          requiresConfirmation: Boolean(data.requiresConfirmation),
        });
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [enqueueTestPopup]);

  const { conflicts, conflictedAssignmentIds } = useMemo(
    () => computeConflicts(snapshot.assignments, snapshot.openings, snapshot.users),
    [snapshot.assignments, snapshot.openings, snapshot.users]
  );

  const selectedOpening = useMemo(
    () => snapshot.openings.find((o) => o.id === selectedOpeningId) || null,
    [snapshot.openings, selectedOpeningId]
  );

  const unreadCount = useMemo(
    () => snapshot.notifications.filter((n) => !n.isRead).length,
    [snapshot.notifications]
  );

  if (isBooting) {
    return (
      <div className="min-h-[100dvh] pt-safe pb-safe bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center p-6">
        <div className="text-center flex flex-col items-center gap-5">
          <div
            role="status"
            aria-label="Đang đồng bộ dữ liệu lịch trình"
            className="relative flex items-center justify-center w-32 h-32"
          >
            <span
              aria-hidden="true"
              className="hcn-logo-halo-ring absolute inset-1 rounded-full border-2 border-orange-500/45 dark:border-orange-400/45 pointer-events-none"
            />
            <span
              aria-hidden="true"
              className="hcn-logo-halo-breathe absolute inset-2 rounded-full bg-orange-500/15 dark:bg-orange-400/15 pointer-events-none"
            />
            <div className="relative w-24 h-24 rounded-full bg-white shadow-md ring-2 ring-orange-500/30 dark:ring-orange-400/35 overflow-hidden flex items-center justify-center">
              {!bootLogoFailed ? (
                <img
                  src="/assets/aistudio/Logo_HCN_Coffee_94717708.png"
                  alt="Logo Hương Cao Nguyên Coffee"
                  referrerPolicy="no-referrer"
                  onError={() => setBootLogoFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-orange-50 flex items-center justify-center text-orange-600">
                  <CalendarRange className="w-10 h-10" />
                </div>
              )}
            </div>
          </div>
          <p className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
            Đang đồng bộ dữ liệu lịch trình...
          </p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <LoginView
          authGateState={authGateState}
          firebaseUser={firebaseUser}
          joinRequestStatus={joinRequestStatus}
          onGoogleLogin={loginWithGoogle}
          onSubmitJoinRequest={submitJoinRequest}
          onLogout={logout}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (allowedWorkspaces.length === 0 && !canAccessConfigTab) {
    return (
      <div className="min-h-[100dvh] pt-safe pb-safe bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900/60 text-orange-600 dark:text-orange-400 flex items-center justify-center mx-auto">
            <Settings className="w-5 h-5" />
          </div>
          <h1 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            Chưa có phân hệ được cấp quyền
          </h1>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Tài khoản <strong>{currentUser.internalName}</strong> hiện chưa được Quản trị viên cấp quyền sử dụng phân hệ Khai Trương hoặc Quầy Takeaway. Vui lòng liên hệ Quản trị viên để kích hoạt phân hệ phù hợp.
          </p>
          <button
            type="button"
            onClick={logout}
            className="min-h-[44px] px-4 bg-zinc-950 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Đăng xuất</span>
          </button>
        </div>
        <OfflineIndicator />
      </div>
    );
  }

  const canScheduleOpenings = sessionCapabilities.canScheduleOpenings;

  const openingNavItems: Array<{
    id: AppTab;
    label: string;
    icon: typeof CalendarRange;
    badge?: number;
  }> = [
    { id: 'schedule', label: 'Lịch trình', icon: CalendarRange },
    { id: 'map', label: 'Bản đồ', icon: MapIcon },
    { id: 'notifications', label: 'Thông báo', icon: Bell, badge: unreadCount },
  ];

  const takeawayNavItems: Array<{
    id: TakeawayTab;
    label: string;
    icon: typeof CalendarRange;
    badge?: number;
  }> = [
    { id: 'tk_attendance', label: 'Chấm công', icon: ClipboardCheck },
    { id: 'tk_kiosks', label: 'Quầy & Ca', icon: Store },
    { id: 'tk_map', label: 'Bản đồ', icon: MapIcon },
    { id: 'tk_feedback', label: 'Phản hồi', icon: MessageSquare },
    { id: 'notifications', label: 'Thông báo', icon: Bell, badge: unreadCount },
  ];

  const workspaceTabs = [
    ...APP_MODULES.filter((mod) => allowedWorkspaces.includes(mod.id)).map((mod) => ({
      id: mod.id as TopWorkspace,
      label: mod.id === 'opening' ? 'Khai Trương' : 'Takeaway',
      mobileLabel: mod.id === 'opening' ? 'Khai Trương' : 'Quầy Takeaway',
      Icon: mod.id === 'opening' ? CalendarRange : Store,
      dataTour:
        mod.id === 'opening' ? 'workspace-opening-tab' : 'workspace-takeaway-tab',
      badge: undefined as number | undefined,
    })),
    ...(canAccessConfigTab
      ? [
          {
            id: 'config' as TopWorkspace,
            label: 'Cấu hình',
            mobileLabel: 'Cấu hình',
            Icon: Settings,
            dataTour: 'workspace-config-tab',
            badge:
              sessionCapabilities.canApproveGoogleLink && joinRequests.length > 0
                ? joinRequests.length
                : undefined,
          },
        ]
      : []),
  ];

  const workspaceGridClass =
    workspaceTabs.length >= 3
      ? 'grid-cols-3'
      : workspaceTabs.length === 2
      ? 'grid-cols-2'
      : 'grid-cols-1';

  const pageTitle =
    activeWorkspace === 'config'
      ? 'Cấu hình & Quản trị hệ thống'
      : activeWorkspace === 'opening'
      ? activeTab === 'schedule'
        ? 'Điều phối khai trương'
        : activeTab === 'map'
        ? 'Bản đồ điểm khai trương'
        : 'Thông báo & Xác nhận'
      : takeawayTab === 'tk_attendance'
      ? 'Chấm công Quầy Takeaway'
      : takeawayTab === 'tk_kiosks'
      ? 'Quản lý Quầy & Xếp ca'
      : takeawayTab === 'tk_map'
      ? 'Bản đồ Quầy Takeaway'
      : takeawayTab === 'tk_feedback'
      ? 'Phản hồi điểm bán'
      : 'Thông báo & Xác nhận';

  const brandTitle =
    activeWorkspace === 'config'
      ? 'Cấu hình hệ thống'
      : activeWorkspace === 'opening'
      ? 'HCN Khai Trương'
      : 'Quầy Takeaway';

  return (
    <div className="min-h-[100dvh] bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex">
      {/* Desktop Sidebar — Black Brand Chrome */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-zinc-950 text-white border-r border-zinc-800 flex-col justify-between sticky top-0 h-[100dvh]">
        <div>
          <div className="h-14 px-4 border-b border-zinc-800 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-white ring-1 ring-orange-500/40 overflow-hidden flex items-center justify-center shrink-0">
              {!bootLogoFailed ? (
                <img
                  src="/assets/aistudio/Logo_HCN_Coffee_94717708.png"
                  alt="Logo Hương Cao Nguyên Coffee"
                  referrerPolicy="no-referrer"
                  onError={() => setBootLogoFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-orange-600 text-white flex items-center justify-center">
                  {activeWorkspace === 'config' ? (
                    <Settings className="w-4 h-4" />
                  ) : activeWorkspace === 'opening' ? (
                    <CalendarRange className="w-4 h-4" />
                  ) : (
                    <Store className="w-4 h-4" />
                  )}
                </div>
              )}
            </div>
            <span className="inline-flex flex-col leading-tight min-w-0">
              <span className="text-base font-bold tracking-tight text-white dark:text-zinc-100 whitespace-nowrap">
                {brandTitle}
              </span>
              <span className="self-end text-[10px] font-mono font-normal text-zinc-400/85 tabular-nums leading-none mt-0.5 select-none whitespace-nowrap">
                {APP_VERSION_DISPLAY_TAG}
              </span>
            </span>
          </div>

          {/* Top Workspace Switcher (Desktop Sidebar) */}
          <div className="px-2.5 pt-3 pb-1">
            <div
              role="group"
              aria-label="Chuyển không gian làm việc"
              className={`grid ${workspaceGridClass} gap-1 p-1 rounded-xl bg-zinc-900 border border-zinc-800`}
            >
              {workspaceTabs.map(({ id, label, Icon, dataTour, badge }) => (
                <button
                  key={id}
                  type="button"
                  data-tour={dataTour}
                  onClick={() => handleSelectWorkspace(id)}
                  className={`h-8 px-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap relative ${
                    activeWorkspace === id
                      ? 'bg-orange-600 text-white'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-800/70'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span className="truncate">{label}</span>
                  {badge !== undefined && badge > 0 && (
                    <span className="text-[10px] font-mono font-bold tabular-nums opacity-90">
                      ({badge})
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {activeWorkspace !== 'config' && (
            <nav className="p-3 space-y-1">
              {(activeWorkspace === 'opening' ? openingNavItems : takeawayNavItems).map((item) => {
                const Icon = item.icon;
                const isActive =
                  activeWorkspace === 'opening'
                    ? activeTab === item.id
                    : takeawayTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-tour={`nav-${item.id}`}
                    onClick={() => {
                      if (activeWorkspace === 'opening') {
                        setActiveTab(item.id as AppTab);
                      } else {
                        setTakeawayTab(item.id as TakeawayTab);
                      }
                    }}
                    className={`w-full h-10 px-3 rounded-xl flex items-center justify-between text-sm font-medium transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-orange-600 text-white font-semibold'
                        : 'text-zinc-300 hover:bg-zinc-900 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span
                        className={`text-xs font-mono font-semibold tabular-nums px-1.5 py-0.5 rounded-md ${
                          isActive ? 'bg-white text-orange-700' : 'bg-orange-600 text-white'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        {/* User profile & real-time status */}
        <div className="p-3.5 border-t border-zinc-800 space-y-3">
          <div className="flex items-center justify-between text-[11px] text-zinc-400 px-1">
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-emerald-500' : 'bg-orange-500'}`}
              />
              <span>{wsConnected ? 'Đồng bộ thời gian thực' : 'Đang kết nối lại...'}</span>
            </span>
            <button
              type="button"
              onClick={() => fetchSnapshot()}
              title="Làm mới dữ liệu"
              className="p-1 text-zinc-400 hover:text-white cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="px-2.5 py-2 rounded-xl bg-zinc-900 border border-zinc-800">
            <div className="text-xs font-semibold text-white truncate">{currentUser.internalName}</div>
            <div className="text-[11px] text-zinc-400 mt-0.5 flex items-center gap-1.5">
              <span className="text-orange-400 font-medium truncate">
                {currentUser.department || 'Thành viên nội bộ'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono truncate">{currentUser.username}</span>
            </div>
          </div>

          {/* Theme switcher */}
          <div
            role="group"
            aria-label="Chọn giao diện hiển thị"
            className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-zinc-900 border border-zinc-800"
          >
            {(
              [
                { id: 'light', label: 'Sáng', Icon: Sun },
                { id: 'dark', label: 'Tối', Icon: Moon },
                { id: 'system', label: 'Thiết bị', Icon: Monitor },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = themePreference === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setThemePreference(id)}
                  className={`h-7 px-1.5 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-orange-600 text-white font-semibold'
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <PWAInstallButton variant="sidebar" />

          <button
            type="button"
            onClick={logout}
            className="w-full h-9 px-3 rounded-xl border border-zinc-800 hover:bg-zinc-900 text-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Đăng xuất</span>
          </button>

          <p className="text-[11px] text-zinc-400 text-center leading-relaxed pt-0.5">
            Ứng dụng đang trong quá trình thử nghiệm.
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar — Black Header with iOS Safe-Area Top Clearance & 44px Touch Targets */}
        <header className="bg-zinc-950 text-white border-b border-zinc-800 pt-safe sticky top-0 z-30">
          <div className="h-14 px-2 sm:px-4 lg:px-6 flex items-center justify-between gap-1 sm:gap-4">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <div className="lg:hidden w-7 h-7 rounded-full bg-white ring-1 ring-orange-500/40 overflow-hidden flex items-center justify-center shrink-0">
                {!bootLogoFailed ? (
                  <img
                    src="/assets/aistudio/Logo_HCN_Coffee_94717708.png"
                    alt="Logo Hương Cao Nguyên Coffee"
                    referrerPolicy="no-referrer"
                    onError={() => setBootLogoFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-orange-600 text-white flex items-center justify-center">
                    {activeWorkspace === 'config' ? (
                      <Settings className="w-3.5 h-3.5" />
                    ) : activeWorkspace === 'opening' ? (
                      <CalendarRange className="w-3.5 h-3.5" />
                    ) : (
                      <Store className="w-3.5 h-3.5" />
                    )}
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <h1 className="text-[12px] min-[390px]:text-[13px] sm:text-sm lg:text-base font-bold tracking-tight text-white dark:text-zinc-100 truncate">
                  <span className="lg:hidden inline-flex flex-col leading-tight">
                    <span className="whitespace-nowrap">{brandTitle}</span>
                    <span className="self-end text-[9.5px] min-[390px]:text-[10px] font-mono font-normal text-zinc-400/85 tabular-nums leading-none mt-0.5 select-none whitespace-nowrap">
                      {APP_VERSION_DISPLAY_TAG}
                    </span>
                  </span>
                  <span className="hidden lg:inline">{pageTitle}</span>
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <PWAInstallButton variant="mobile-header" />

              {activeWorkspace === 'opening' && canAccessOpening && canScheduleOpenings && (
                <button
                  type="button"
                  data-tour="create-opening-btn"
                  onClick={() => {
                    setEditingOpening(null);
                    setFormOpen(true);
                  }}
                  className="min-h-[40px] h-10 lg:h-9 lg:min-h-0 px-2 sm:px-3.5 bg-orange-600 hover:bg-orange-700 text-white text-[11px] sm:text-xs font-semibold rounded-xl inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap cursor-pointer transition-colors touch-manipulation"
                >
                  <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span className="sm:hidden">Tạo lịch</span>
                  <span className="hidden sm:inline">Tạo lịch khai trương</span>
                </button>
              )}

              <button
                type="button"
                data-tour="help-guide-btn"
                onClick={() => setUserGuideOpen(true)}
                aria-label="Mở Cẩm nang hướng dẫn sử dụng"
                title="Cẩm nang hướng dẫn sử dụng theo vai trò"
                className="min-w-[40px] min-h-[40px] w-10 h-10 lg:w-auto lg:min-w-0 lg:min-h-0 lg:h-9 lg:px-3 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center gap-1.5 text-zinc-200 hover:text-white text-xs font-semibold cursor-pointer touch-manipulation shrink-0 whitespace-nowrap"
              >
                <HelpCircle className="w-4 h-4 text-orange-400 shrink-0" />
                <span className="hidden lg:inline">Hướng dẫn</span>
              </button>

              {(() => {
                const nextTheme = getNextThemePreference(themePreference);
                const ThemeIcon =
                  themePreference === 'light'
                    ? Sun
                    : themePreference === 'dark'
                    ? Moon
                    : Monitor;
                return (
                  <button
                    type="button"
                    onClick={() => setThemePreference(nextTheme)}
                    aria-label={`Giao diện hiện tại: ${themePreferenceLabel(themePreference)}. Bấm để chuyển sang ${themePreferenceLabel(nextTheme)}`}
                    title={`Giao diện: ${themePreferenceLabel(themePreference)} (bấm để đổi)`}
                    className="lg:hidden min-w-[40px] min-h-[40px] w-10 h-10 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-200 cursor-pointer touch-manipulation shrink-0"
                  >
                    <ThemeIcon className="w-4 h-4 text-orange-400" />
                  </button>
                );
              })()}

              <button
                type="button"
                onClick={logout}
                aria-label="Đăng xuất"
                title="Đăng xuất"
                className="lg:hidden min-w-[40px] min-h-[40px] w-10 h-10 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-200 cursor-pointer touch-manipulation shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mobile Compact Top Workspace Switcher */}
          <div className="lg:hidden px-3 pb-2">
            <div
              role="group"
              aria-label="Chuyển phân hệ làm việc"
              className={`grid ${workspaceGridClass} gap-1 p-1 rounded-xl bg-zinc-900 border border-zinc-800`}
            >
              {workspaceTabs.map(({ id, mobileLabel, Icon, dataTour, badge }) => (
                <button
                  key={`mob_${id}`}
                  type="button"
                  data-tour={dataTour}
                  onClick={() => handleSelectWorkspace(id)}
                  className={`min-h-[36px] px-1.5 rounded-lg text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap touch-manipulation ${
                    activeWorkspace === id
                      ? 'bg-orange-600 text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{mobileLabel}</span>
                  {badge !== undefined && badge > 0 && (
                    <span className="text-[10px] font-mono font-bold tabular-nums opacity-90">
                      ({badge})
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* Viewport Content */}
        <main className={`flex-1 p-4 lg:p-6 ${activeWorkspace === 'config' ? 'pb-8' : 'pb-24'} lg:pb-8 max-w-[1600px] w-full mx-auto space-y-4`}>
          {!pushBannerDismissed &&
            !pushState.isSubscribed &&
            (pushState.isSupported || pushState.isIOSNeedsInstall) && (
              <div className="bg-zinc-950 dark:bg-zinc-900 text-white dark:text-zinc-100 border border-zinc-800 dark:border-zinc-700/80 rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
                    <BellRing className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white dark:text-zinc-100">
                      {pushState.isIOSNeedsInstall
                        ? 'Cài app lên Màn hình chính để nhận thông báo nền trên iPhone/iPad'
                        : 'Bật thông báo nền, pop-up & chuông báo trên thiết bị này'}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      {pushState.isIOSNeedsInstall
                        ? 'Nhấn Chia sẻ → Thêm vào Màn hình chính, sau đó bật thông báo trong tab Thông báo.'
                        : 'Nhận thông báo lịch mới và nhắc lịch lúc 18:00 ngay cả khi đóng app.'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                  {pushState.isIOSNeedsInstall ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (activeWorkspace === 'opening' && canAccessOpening) {
                          setActiveTab('notifications');
                        } else if (activeWorkspace === 'takeaway' && canAccessTakeaway) {
                          setTakeawayTab('notifications');
                        } else if (canAccessConfigTab) {
                          setActiveWorkspace('config');
                        }
                      }}
                      className="min-h-[44px] px-3.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
                    >
                      Xem hướng dẫn
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={pushState.loading}
                      onClick={() => {
                        void unlockNotificationAudio();
                        void pushState.enablePushNotifications();
                      }}
                      className="min-h-[44px] px-3.5 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-xs font-semibold rounded-xl cursor-pointer"
                    >
                      {pushState.loading ? 'Đang bật...' : 'Bật ngay'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPushBannerDismissed(true);
                      try {
                        window.localStorage.setItem(PUSH_BANNER_DISMISSED_KEY, '1');
                      } catch {
                        // Ignore storage errors
                      }
                    }}
                    aria-label="Ẩn gợi ý bật thông báo"
                    className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-900 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer touch-manipulation"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

          {activeWorkspace === 'opening' && canAccessOpening && activeTab === 'schedule' && (
            <GanttTimelineView
              currentUser={currentUser}
              canManageSchedule={sessionCapabilities.canManageSchedule}
              canScheduleOpenings={sessionCapabilities.canScheduleOpenings}
              users={snapshot.users}
              openings={snapshot.openings}
              assignments={snapshot.assignments}
              dayOffs={snapshot.dayOffs}
              conflicts={conflicts}
              conflictedAssignmentIds={conflictedAssignmentIds}
              onOpenCreate={handleOpenCreate}
              onOpenDayOff={handleOpenDayOff}
              onRemindUpcoming24h={sendUpcoming24hReminders}
              onSelectOpening={handleSelectOpening}
              onQuickRespond={handleQuickRespond}
            />
          )}

          {activeWorkspace === 'opening' && canAccessOpening && activeTab === 'map' && (
            <Suspense fallback={<MapTabSkeleton />}>
              <LocationMapView
                openings={snapshot.openings}
                assignments={snapshot.assignments}
                onSelectOpening={handleSelectOpening}
              />
            </Suspense>
          )}

          {activeWorkspace === 'takeaway' && canAccessTakeaway && takeawayTab === 'tk_attendance' && (
            <Suspense fallback={<TakeawayTabSkeleton />}>
              <TakeawayAttendanceView
                currentUser={currentUser}
                canManageAssignedKiosks={sessionCapabilities.canManageAssignedKiosks}
                sessionRole={sessionCapabilities.role}
                assignedKioskIds={sessionCapabilities.assignedKioskIds}
                assignedStoreIds={sessionCapabilities.assignedStoreIds || []}
                kiosks={takeawayKiosks}
                shifts={kioskShifts}
                attendances={kioskAttendances}
                users={snapshot.users}
                onCheckIn={checkInKioskShift}
                onCheckOut={checkOutKioskShift}
                onOpenScheduleModal={() => setTakeawayTab('tk_kiosks')}
              />
            </Suspense>
          )}

          {activeWorkspace === 'takeaway' && canAccessTakeaway && takeawayTab === 'tk_kiosks' && (
            <Suspense fallback={<TakeawayTabSkeleton />}>
              <TakeawayKiosksView
                sessionCapabilities={sessionCapabilities}
                stores={stores}
                kiosks={takeawayKiosks}
                shifts={kioskShifts}
                users={snapshot.users}
                openings={snapshot.openings}
                assignments={snapshot.assignments}
                dayOffs={snapshot.dayOffs}
                auditLogs={auditLogs}
                onLoadKioskHistory={(kioskId) =>
                  fetchScopedAuditLogs({ module: 'takeaway', kioskId, limit: 120 })
                }
                apiFetch={apiFetch}
                onCreateKiosk={createKiosk}
                onUpdateKiosk={updateKiosk}
                onToggleKioskActive={toggleKioskActive}
                onCreateShifts={createKioskShifts}
                onDeleteShift={deleteKioskShift}
                onCreateStore={createStore}
                onUpdateStore={updateStore}
                onToggleStoreActive={toggleStoreActive}
                onDeleteStore={deleteStore}
              />
            </Suspense>
          )}

          {activeWorkspace === 'takeaway' && canAccessTakeaway && takeawayTab === 'tk_map' && (
            <Suspense fallback={<MapTabSkeleton />}>
              <TakeawayMapView
                kiosks={filterScopedKiosks(
                  takeawayKiosks,
                  sessionCapabilities.role,
                  sessionCapabilities.assignedKioskIds,
                  sessionCapabilities.assignedStoreIds
                )}
                shifts={kioskShifts}
                users={snapshot.users}
                canManageKiosks={sessionCapabilities.canManageAssignedKiosks}
                onOpenKiosksTab={() => setTakeawayTab('tk_kiosks')}
              />
            </Suspense>
          )}

          {activeWorkspace === 'takeaway' && canAccessTakeaway && takeawayTab === 'tk_feedback' && (
            <Suspense fallback={<TakeawayTabSkeleton />}>
              <TakeawayFeedbackView
                sessionCapabilities={sessionCapabilities}
                kiosks={filterScopedKiosks(
                  takeawayKiosks,
                  sessionCapabilities.role,
                  sessionCapabilities.assignedKioskIds,
                  sessionCapabilities.assignedStoreIds
                )}
                feedbacks={kioskFeedbacks}
                users={snapshot.users}
                onCreateFeedback={createKioskFeedback}
                onUpdateFeedbackStatus={updateKioskFeedbackStatus}
              />
            </Suspense>
          )}

          {((activeWorkspace === 'opening' && canAccessOpening && activeTab === 'notifications') ||
            (activeWorkspace === 'takeaway' && canAccessTakeaway && takeawayTab === 'notifications')) && (
            <Suspense fallback={<NotificationsTabSkeleton />}>
              <NotificationsView
                currentUser={currentUser}
                notifications={snapshot.notifications}
                openings={snapshot.openings}
                assignments={snapshot.assignments}
                kiosks={takeawayKiosks}
                pushState={pushState}
                themePreference={themePreference}
                effectiveTheme={effectiveTheme}
                onChangeTheme={setThemePreference}
                onboardingSeenAt={onboardingSeenAt}
                onboardingRoleLabel={exactRoleLabel}
                onReplayOnboardingTips={handleReplayOnboardingTips}
                onOpenUserGuide={() => setUserGuideOpen(true)}
                onMarkAllRead={markAllNotificationsRead}
                onMarkRead={markNotificationRead}
                onRespond={handleQuickRespond}
                onOpenOpening={
                  canAccessOpening
                    ? (op) => {
                        handleSelectWorkspace('opening');
                        handleSelectOpening(op);
                      }
                    : undefined
                }
                onOpenTakeaway={
                  canAccessTakeaway
                    ? (tab) => {
                        handleSelectWorkspace('takeaway');
                        setTakeawayTab(tab || 'tk_attendance');
                      }
                    : undefined
                }
                onTestSoundAndPopup={handleTestSoundAndPopup}
                allowedWorkspaces={allowedWorkspaces}
                defaultWorkspace={sessionCapabilities.defaultWorkspace}
                onUpdateSelfDefaultWorkspace={updateSelfDefaultWorkspace}
              />
            </Suspense>
          )}

          {activeWorkspace === 'config' && canAccessConfigTab && (
            <Suspense fallback={<ConfigTabSkeleton />}>
              <ConfigWorkspaceView
                currentUser={currentUser}
                sessionCapabilities={sessionCapabilities}
                users={adminUsers}
                openings={snapshot.openings}
                assignments={snapshot.assignments}
                stores={stores}
                kiosks={takeawayKiosks}
                joinRequests={joinRequests}
                auditLogs={auditLogs}
                pushState={pushState}
                themePreference={themePreference}
                effectiveTheme={effectiveTheme}
                onChangeTheme={setThemePreference}
                onboardingSeenAt={onboardingSeenAt}
                onboardingRoleLabel={exactRoleLabel}
                onReplayOnboardingTips={handleReplayOnboardingTips}
                onOpenUserGuide={() => setUserGuideOpen(true)}
                onTestSoundAndPopup={handleTestSoundAndPopup}
                onUpdateSelfDefaultWorkspace={updateSelfDefaultWorkspace}
                onCreateUser={createUser}
                onUpdateUser={updateUser}
                onLinkGoogleAccount={linkGoogleAccountToStaff}
                onApproveAndCreateUser={approveAndCreateUserFromRequest}
                onDismissJoinRequest={dismissJoinRequest}
                onSyncTeamAccess={() => syncTeamUidsEverywhere()}
                onDeleteUser={deleteUser}
                onCreateStore={createStore}
                onUpdateStore={updateStore}
                onToggleStoreActive={toggleStoreActive}
                onDeleteStore={deleteStore}
                onExportBackup={exportBackupJson}
                onImportBackup={importBackupJson}
                onRefreshAuditLogs={(params) => fetchScopedAuditLogs(params)}
              />
            </Suspense>
          )}

          <footer className="lg:hidden pt-1 text-center text-[11px] text-zinc-500 dark:text-zinc-400">
            Ứng dụng đang trong quá trình thử nghiệm.
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Tab Navigation (Only shown inside Khai Trương / Takeaway operational workspaces) */}
      {activeWorkspace !== 'config' && (
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-zinc-950/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-zinc-800 dark:border-zinc-700/80 pb-safe">
          <div
            className={`grid ${
              activeWorkspace === 'opening' ? 'grid-cols-3' : 'grid-cols-5'
            } items-center h-15`}
          >
            {(activeWorkspace === 'opening' ? openingNavItems : takeawayNavItems).map((item) => {
              const Icon = item.icon;
              const isActive =
                activeWorkspace === 'opening'
                  ? activeTab === item.id
                  : takeawayTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-tour={`nav-${item.id}`}
                  onClick={() => {
                    if (activeWorkspace === 'opening') {
                      setActiveTab(item.id as AppTab);
                    } else {
                      setTakeawayTab(item.id as TakeawayTab);
                    }
                  }}
                  className={`min-h-[44px] px-0.5 flex flex-col items-center justify-center relative cursor-pointer transition-colors ${
                    isActive ? 'text-orange-500' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <div className="relative">
                    <Icon className="w-5 h-5" />
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-orange-600 text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-medium mt-0.5 tracking-tight whitespace-nowrap truncate max-w-full">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Real-time Toast Alerts */}
      {toasts.length > 0 && (
        <div className="fixed top-safe-toast right-4 z-50 w-[calc(100vw-2rem)] max-w-sm space-y-2 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              onClick={() => {
                if (t.openingId) setSelectedOpeningId(t.openingId);
                dismissToast(t.id);
              }}
              className={`pointer-events-auto bg-white dark:bg-zinc-900 border rounded-xl p-3.5 shadow-lg flex items-start justify-between gap-2.5 cursor-pointer ${
                t.tone === 'error'
                  ? 'border-red-300 dark:border-red-500/40'
                  : t.tone === 'warning'
                  ? 'border-amber-300 dark:border-amber-500/40'
                  : t.tone === 'success'
                  ? 'border-emerald-300 dark:border-emerald-500/40'
                  : 'border-orange-300 dark:border-orange-500/40'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">{t.title}</div>
                <div className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 line-clamp-2">{t.message}</div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  dismissToast(t.id);
                }}
                aria-label="Đóng thông báo"
                className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Drawers (lazily loaded & conditionally mounted when open) */}
      {formOpen && canScheduleOpenings && canAccessOpening && (
        <Suspense fallback={<DrawerSkeleton />}>
          <OpeningFormDrawer
            isOpen={formOpen}
            editingOpening={editingOpening}
            canSelectPic={canSelectPic}
            users={snapshot.users}
            allOpenings={snapshot.openings}
            allAssignments={snapshot.assignments}
            dayOffs={snapshot.dayOffs}
            apiFetch={apiFetch}
            onClose={() => {
              setFormOpen(false);
              setEditingOpening(null);
            }}
            onSubmit={handleSaveOpening}
          />
        </Suspense>
      )}

      {dayOffOpen && (
        <Suspense fallback={<DrawerSkeleton />}>
          <DayOffDrawer
            isOpen={dayOffOpen}
            currentUser={currentUser}
            canManageSchedule={sessionCapabilities.canManageSchedule}
            users={snapshot.users}
            dayOffs={snapshot.dayOffs}
            onClose={() => setDayOffOpen(false)}
            onSaveDayOffs={saveDayOffs}
            onUpdateDayOff={updateDayOff}
            onDeleteDayOff={deleteDayOff}
          />
        </Suspense>
      )}

      {selectedOpening && canAccessOpening && (
        <Suspense fallback={<DrawerSkeleton />}>
          <OpeningDetailDrawer
            opening={selectedOpening}
            currentUser={currentUser}
            canManageSchedule={sessionCapabilities.canManageSchedule}
            canScheduleOpenings={sessionCapabilities.canScheduleOpenings}
            canSelectPic={canSelectPic}
            users={snapshot.users}
            allOpenings={snapshot.openings}
            assignments={snapshot.assignments}
            dayOffs={snapshot.dayOffs}
            conflicts={conflicts}
            auditLogs={auditLogs}
            onLoadOpeningHistory={(openingId) =>
              fetchScopedAuditLogs({ openingId, limit: 100 })
            }
            onUpdatePic={updateOpeningPic}
            onClose={() => setSelectedOpeningId(null)}
            onEdit={(op) => {
              setSelectedOpeningId(null);
              setEditingOpening(op);
              setFormOpen(true);
            }}
            onCancelOpening={cancelOpening}
            onRestoreOpening={restoreOpening}
            onDeleteOpening={deleteOpening}
            onRespond={handleQuickRespond}
            onRemind={requestConfirmationReminder}
          />
        </Suspense>
      )}

      {popupQueue.length > 0 && (
        <Suspense fallback={null}>
          <NotificationPopupModal
            queue={popupQueue}
            openings={snapshot.openings}
            assignments={snapshot.assignments}
            currentUserId={currentUser.id}
            onCloseCurrent={dismissTopPopup}
            onMarkRead={markNotificationRead}
            onRespond={handleQuickRespond}
            onOpenOpening={(op) => {
              if (!canAccessOpening) return;
              handleSelectWorkspace('opening');
              handleSelectOpening(op);
            }}
          />
        </Suspense>
      )}

      {userGuideOpen && (
        <Suspense fallback={null}>
          <RoleUserGuideModal
            isOpen={userGuideOpen}
            currentUserRole={sessionCapabilities.role}
            allowedWorkspaces={allowedWorkspaces}
            canAccessConfigTab={canAccessConfigTab}
            activeWorkspace={activeWorkspace}
            onClose={() => setUserGuideOpen(false)}
            onStartInteractiveTour={handleReplayOnboardingTips}
          />
        </Suspense>
      )}

      {tipsOpen && (allowedWorkspaces.length > 0 || canAccessConfigTab) && (
        <Suspense fallback={null}>
          <OnboardingTourOverlay
            isOpen={tipsOpen}
            steps={buildInteractiveTourSteps({
              role: sessionCapabilities.role,
              canScheduleOpenings: sessionCapabilities.canScheduleOpenings,
              allowedWorkspaces,
              canAccessConfigTab,
            })}
            roleGroup={onboardingRoleGroup}
            tourRoleTitle={exactRoleLabel}
            activeWorkspace={activeWorkspace}
            activeTab={activeTab}
            onRequestWorkspace={handleSelectWorkspace}
            onRequestTab={(tab) => {
              if (tab === 'admin') {
                if (canAccessConfigTab) handleSelectWorkspace('config');
              } else {
                setActiveTab(tab);
              }
            }}
            onRequestTakeawayTab={(tab) => setTakeawayTab(tab)}
            onOpenUserGuide={() => setUserGuideOpen(true)}
            onSkip={() => handleDismissOnboardingTips(false)}
            onComplete={() => handleDismissOnboardingTips(true)}
          />
        </Suspense>
      )}

      <OfflineIndicator />
    </div>
  );
}
