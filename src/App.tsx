import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarRange,
  ClipboardCheck,
  LogOut,
  Map as MapIcon,
  MessageSquare,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  Store,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type {
  AppWorkspace,
  ConfirmationStatus,
  OpeningEvent,
  OpeningPayloadInput,
  RespondAssignmentOptions,
} from './shared/types';
import { APP_VERSION_DISPLAY_TAG } from './shared/appVersion';
import { useRealtimeSync } from './hooks/useRealtimeSync';
import { usePushNotifications } from './hooks/usePushNotifications';
import { computeConflicts } from './utils/scheduleUtils';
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
  AdminTabSkeleton,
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
const AdminUsersView = lazy(() =>
  import('./components/AdminUsersView').then((m) => ({ default: m.AdminUsersView }))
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
  buildOnboardingStepsForRole,
  getOnboardingTipsSeenAt,
  hasSeenOnboardingTips,
  markOnboardingTipsSeen,
  onboardingRoleLabel,
  resolveOnboardingRoleGroup,
} from './utils/onboardingTips';

const PUSH_BANNER_DISMISSED_KEY = 'hcn_push_banner_dismissed_v1';
const WORKSPACE_STORAGE_KEY = 'hcn_workspace_v1';

type AppTab = 'schedule' | 'map' | 'notifications' | 'admin';
type TakeawayTab =
  | 'tk_attendance'
  | 'tk_kiosks'
  | 'tk_map'
  | 'tk_feedback'
  | 'notifications'
  | 'admin';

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
    popupQueue,
    enqueueTestPopup,
    dismissTopPopup,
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

  const {
    preference: themePreference,
    effectiveTheme,
    setPreference: setThemePreference,
  } = useThemePreference();

  const [activeWorkspace, setActiveWorkspace] = useState<AppWorkspace>(() => {
    if (typeof window === 'undefined') return 'opening';
    try {
      const saved = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
      return saved === 'takeaway' ? 'takeaway' : 'opening';
    } catch {
      return 'opening';
    }
  });
  const [activeTab, setActiveTab] = useState<AppTab>('schedule');
  const [takeawayTab, setTakeawayTab] = useState<TakeawayTab>('tk_attendance');
  const [formOpen, setFormOpen] = useState(false);
  const [dayOffOpen, setDayOffOpen] = useState(false);
  const [editingOpening, setEditingOpening] = useState<OpeningEvent | null>(null);
  const [tipsOpen, setTipsOpen] = useState(false);
  const [onboardingSeenAt, setOnboardingSeenAt] = useState<string | null>(null);
  const tipsAutoTriggeredUidRef = useRef<string | null>(null);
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
  const onboardingSteps = useMemo(
    () => buildOnboardingStepsForRole(onboardingRoleGroup, sessionCapabilities.canScheduleOpenings),
    [onboardingRoleGroup, sessionCapabilities.canScheduleOpenings]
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

  const handleSelectWorkspace = useCallback((nextWorkspace: AppWorkspace) => {
    setActiveWorkspace(nextWorkspace);
    try {
      window.localStorage.setItem(WORKSPACE_STORAGE_KEY, nextWorkspace);
    } catch {
      // Ignore storage limits
    }
  }, []);

  const handleReplayOnboardingTips = useCallback(() => {
    if (onboardingAccountKey) {
      tipsAutoTriggeredUidRef.current = onboardingAccountKey;
    }
    handleSelectWorkspace('opening');
    setActiveTab('schedule');
    setTipsOpen(true);
  }, [onboardingAccountKey, handleSelectWorkspace]);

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
    const isAdminTabOpen =
      (activeWorkspace === 'opening' && activeTab === 'admin') ||
      (activeWorkspace === 'takeaway' && takeawayTab === 'admin');
    setAdminDirectoryActive(isAdminTabOpen && sessionCapabilities.canManageUsers);
  }, [activeWorkspace, activeTab, takeawayTab, sessionCapabilities.canManageUsers, setAdminDirectoryActive]);

  useEffect(() => {
    if (activeTab === 'admin' && !sessionCapabilities.canManageUsers) {
      setActiveTab('schedule');
    }
    if (takeawayTab === 'admin' && !sessionCapabilities.canManageUsers) {
      setTakeawayTab('tk_attendance');
    }
  }, [activeTab, takeawayTab, sessionCapabilities.canManageUsers]);

  useEffect(() => {
    if (formOpen && !sessionCapabilities.canScheduleOpenings) {
      setFormOpen(false);
      setEditingOpening(null);
    }
  }, [formOpen, sessionCapabilities.canScheduleOpenings]);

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
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-orange-600 border-t-transparent rounded-full animate-spin mx-auto" />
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

  const canScheduleOpenings = sessionCapabilities.canScheduleOpenings;
  const isAdmin = sessionCapabilities.canManageUsers;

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
  if (isAdmin) {
    openingNavItems.push({ id: 'admin', label: 'Tài khoản', icon: Users });
  }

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
  if (isAdmin) {
    takeawayNavItems.push({ id: 'admin', label: 'Tài khoản', icon: Users });
  }

  const pageTitle =
    activeWorkspace === 'opening'
      ? activeTab === 'schedule'
        ? 'Điều phối khai trương'
        : activeTab === 'map'
        ? 'Bản đồ điểm khai trương'
        : activeTab === 'notifications'
        ? 'Thông báo & Xác nhận'
        : 'Quản trị nhân sự & Tài khoản'
      : takeawayTab === 'tk_attendance'
      ? 'Chấm công Quầy Takeaway'
      : takeawayTab === 'tk_kiosks'
      ? 'Quản lý Quầy & Xếp ca'
      : takeawayTab === 'tk_map'
      ? 'Bản đồ Quầy Takeaway'
      : takeawayTab === 'tk_feedback'
      ? 'Phản hồi điểm bán'
      : takeawayTab === 'notifications'
      ? 'Thông báo & Xác nhận'
      : 'Quản trị nhân sự & Tài khoản';

  return (
    <div className="min-h-[100dvh] bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex">
      {/* Desktop Sidebar — Black Brand Chrome */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-zinc-950 text-white border-r border-zinc-800 flex-col justify-between sticky top-0 h-[100dvh]">
        <div>
          <div className="h-14 px-5 border-b border-zinc-800 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-orange-600 text-white flex items-center justify-center shrink-0">
              {activeWorkspace === 'opening' ? (
                <CalendarRange className="w-4 h-4" />
              ) : (
                <Store className="w-4 h-4" />
              )}
            </div>
            <span className="inline-flex flex-col leading-tight min-w-0">
              <span className="text-base font-bold tracking-tight text-white dark:text-zinc-100 whitespace-nowrap">
                {activeWorkspace === 'opening' ? 'HCN Khai Trương' : 'Quầy Takeaway'}
              </span>
              <span className="self-end text-[10px] font-mono font-normal text-zinc-400/85 tabular-nums leading-none mt-0.5 select-none whitespace-nowrap">
                {APP_VERSION_DISPLAY_TAG}
              </span>
            </span>
          </div>

          {/* Dual Workspace Switcher (Desktop Sidebar) */}
          <div className="px-3 pt-3 pb-1">
            <div
              role="group"
              aria-label="Chuyển không gian làm việc"
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-900 border border-zinc-800"
            >
              <button
                type="button"
                onClick={() => handleSelectWorkspace('opening')}
                className={`h-8 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  activeWorkspace === 'opening'
                    ? 'bg-orange-600 text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-800/70'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5 shrink-0" />
                <span>Khai Trương</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectWorkspace('takeaway')}
                className={`h-8 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  activeWorkspace === 'takeaway'
                    ? 'bg-orange-600 text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-800/70'
                }`}
              >
                <Store className="w-3.5 h-3.5 shrink-0" />
                <span>Takeaway</span>
              </button>
            </div>
          </div>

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
          <div className="h-14 px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 min-w-0">
              <div className="lg:hidden w-7 h-7 rounded-lg bg-orange-600 text-white flex items-center justify-center shrink-0">
                {activeWorkspace === 'opening' ? (
                  <CalendarRange className="w-3.5 h-3.5" />
                ) : (
                  <Store className="w-3.5 h-3.5" />
                )}
              </div>
              <div className="min-w-0">
                <h1 className="text-sm lg:text-base font-bold text-white dark:text-zinc-100 truncate">
                  <span className="lg:hidden inline-flex flex-col leading-tight">
                    <span>{activeWorkspace === 'opening' ? 'HCN Khai Trương' : 'Quầy Takeaway'}</span>
                    <span className="self-end text-[10px] font-mono font-normal text-zinc-400/85 tabular-nums leading-none mt-0.5 select-none whitespace-nowrap">
                      {APP_VERSION_DISPLAY_TAG}
                    </span>
                  </span>
                  <span className="hidden lg:inline">{pageTitle}</span>
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <span className="lg:hidden inline-flex items-center gap-1 text-[11px] text-zinc-400">
                <span className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-emerald-500' : 'bg-orange-500'}`} />
              </span>

              <PWAInstallButton variant="mobile-header" />

              {activeWorkspace === 'opening' && canScheduleOpenings && (
                <button
                  type="button"
                  data-tour="create-opening-btn"
                  onClick={() => {
                    setEditingOpening(null);
                    setFormOpen(true);
                  }}
                  className="min-h-[44px] h-11 lg:h-9 lg:min-h-0 px-3 sm:px-3.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors touch-manipulation"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span className="sm:hidden">Tạo lịch</span>
                  <span className="hidden sm:inline">Tạo lịch khai trương</span>
                </button>
              )}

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
                    className="lg:hidden min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-200 cursor-pointer touch-manipulation shrink-0"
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
                className="lg:hidden min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-200 cursor-pointer touch-manipulation shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mobile Compact Dual Workspace Switcher */}
          <div className="lg:hidden px-3 pb-2">
            <div
              role="group"
              aria-label="Chuyển phân hệ làm việc"
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-900 border border-zinc-800"
            >
              <button
                type="button"
                onClick={() => handleSelectWorkspace('opening')}
                className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap touch-manipulation ${
                  activeWorkspace === 'opening'
                    ? 'bg-orange-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5 shrink-0" />
                <span>Khai Trương</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectWorkspace('takeaway')}
                className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap touch-manipulation ${
                  activeWorkspace === 'takeaway'
                    ? 'bg-orange-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Store className="w-3.5 h-3.5 shrink-0" />
                <span>Quầy Takeaway</span>
              </button>
            </div>
          </div>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 p-4 lg:p-6 pb-24 lg:pb-8 max-w-[1600px] w-full mx-auto space-y-4">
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
                        if (activeWorkspace === 'opening') setActiveTab('notifications');
                        else setTakeawayTab('notifications');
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

          {activeWorkspace === 'opening' && activeTab === 'schedule' && (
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

          {activeWorkspace === 'opening' && activeTab === 'map' && (
            <Suspense fallback={<MapTabSkeleton />}>
              <LocationMapView
                openings={snapshot.openings}
                assignments={snapshot.assignments}
                onSelectOpening={handleSelectOpening}
              />
            </Suspense>
          )}

          {activeWorkspace === 'takeaway' && takeawayTab === 'tk_attendance' && (
            <Suspense fallback={<TakeawayTabSkeleton />}>
              <TakeawayAttendanceView
                currentUser={currentUser}
                canManageAssignedKiosks={sessionCapabilities.canManageAssignedKiosks}
                sessionRole={sessionCapabilities.role}
                assignedKioskIds={sessionCapabilities.assignedKioskIds}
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

          {activeWorkspace === 'takeaway' && takeawayTab === 'tk_kiosks' && (
            <Suspense fallback={<TakeawayTabSkeleton />}>
              <TakeawayKiosksView
                sessionCapabilities={sessionCapabilities}
                kiosks={takeawayKiosks}
                shifts={kioskShifts}
                users={snapshot.users}
                openings={snapshot.openings}
                assignments={snapshot.assignments}
                dayOffs={snapshot.dayOffs}
                apiFetch={apiFetch}
                onCreateKiosk={createKiosk}
                onUpdateKiosk={updateKiosk}
                onToggleKioskActive={toggleKioskActive}
                onCreateShifts={createKioskShifts}
                onDeleteShift={deleteKioskShift}
              />
            </Suspense>
          )}

          {activeWorkspace === 'takeaway' && takeawayTab === 'tk_map' && (
            <Suspense fallback={<MapTabSkeleton />}>
              <TakeawayMapView
                kiosks={takeawayKiosks}
                shifts={kioskShifts}
                users={snapshot.users}
                canManageKiosks={sessionCapabilities.canManageAssignedKiosks}
                onOpenKiosksTab={() => setTakeawayTab('tk_kiosks')}
              />
            </Suspense>
          )}

          {activeWorkspace === 'takeaway' && takeawayTab === 'tk_feedback' && (
            <Suspense fallback={<TakeawayTabSkeleton />}>
              <TakeawayFeedbackView
                sessionCapabilities={sessionCapabilities}
                kiosks={takeawayKiosks}
                feedbacks={kioskFeedbacks}
                users={snapshot.users}
                onCreateFeedback={createKioskFeedback}
                onUpdateFeedbackStatus={updateKioskFeedbackStatus}
              />
            </Suspense>
          )}

          {((activeWorkspace === 'opening' && activeTab === 'notifications') ||
            (activeWorkspace === 'takeaway' && takeawayTab === 'notifications')) && (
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
                onboardingRoleLabel={onboardingRoleLabel(onboardingRoleGroup)}
                onReplayOnboardingTips={handleReplayOnboardingTips}
                onMarkAllRead={markAllNotificationsRead}
                onMarkRead={markNotificationRead}
                onRespond={handleQuickRespond}
                onOpenOpening={(op) => {
                  handleSelectWorkspace('opening');
                  handleSelectOpening(op);
                }}
                onOpenTakeaway={(tab) => {
                  handleSelectWorkspace('takeaway');
                  setTakeawayTab(tab || 'tk_attendance');
                }}
                onTestSoundAndPopup={handleTestSoundAndPopup}
              />
            </Suspense>
          )}

          {((activeWorkspace === 'opening' && activeTab === 'admin') ||
            (activeWorkspace === 'takeaway' && takeawayTab === 'admin')) &&
            isAdmin && (
              <Suspense fallback={<AdminTabSkeleton />}>
                <AdminUsersView
                  currentUser={currentUser}
                  users={adminUsers}
                  openings={snapshot.openings}
                  assignments={snapshot.assignments}
                  kiosks={takeawayKiosks}
                  joinRequests={joinRequests}
                  onCreateUser={createUser}
                  onUpdateUser={updateUser}
                  onLinkGoogleAccount={linkGoogleAccountToStaff}
                  onApproveAndCreateUser={approveAndCreateUserFromRequest}
                  onDismissJoinRequest={dismissJoinRequest}
                  onSyncTeamAccess={() => syncTeamUidsEverywhere()}
                  onDeleteUser={deleteUser}
                  onExportBackup={exportBackupJson}
                  onImportBackup={importBackupJson}
                />
              </Suspense>
            )}

          <footer className="lg:hidden pt-1 text-center text-[11px] text-zinc-500 dark:text-zinc-400">
            Ứng dụng đang trong quá trình thử nghiệm.
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Tab Navigation (Black Chrome in Light, Elevated Charcoal in Dark) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-zinc-950/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-zinc-800 dark:border-zinc-700/80 pb-safe">
        <div
          className={`grid ${
            activeWorkspace === 'opening'
              ? isAdmin
                ? 'grid-cols-4'
                : 'grid-cols-3'
              : isAdmin
              ? 'grid-cols-6'
              : 'grid-cols-5'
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
      {formOpen && canScheduleOpenings && (
        <Suspense fallback={<DrawerSkeleton />}>
          <OpeningFormDrawer
            isOpen={formOpen}
            editingOpening={editingOpening}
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

      {selectedOpening && (
        <Suspense fallback={<DrawerSkeleton />}>
          <OpeningDetailDrawer
            opening={selectedOpening}
            currentUser={currentUser}
            canManageSchedule={sessionCapabilities.canManageSchedule}
            canScheduleOpenings={sessionCapabilities.canScheduleOpenings}
            users={snapshot.users}
            allOpenings={snapshot.openings}
            assignments={snapshot.assignments}
            dayOffs={snapshot.dayOffs}
            conflicts={conflicts}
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
            onOpenOpening={handleSelectOpening}
          />
        </Suspense>
      )}

      {tipsOpen && activeWorkspace === 'opening' && (
        <Suspense fallback={null}>
          <OnboardingTourOverlay
            isOpen={tipsOpen && activeWorkspace === 'opening'}
            steps={onboardingSteps}
            roleGroup={onboardingRoleGroup}
            activeTab={activeTab}
            onRequestTab={setActiveTab}
            onSkip={() => handleDismissOnboardingTips(false)}
            onComplete={() => handleDismissOnboardingTips(true)}
          />
        </Suspense>
      )}

      <OfflineIndicator />
    </div>
  );
}
