import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BellRing,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Home,
  LayoutGrid,
  LogOut,
  MessagesSquare,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Store,
  Sun,
  User,
  UserCheck,
  X,
  type LucideIcon,
} from 'lucide-react';
import type {
  AppNotification,
  ConfirmationStatus,
  DemoSessionInfo,
  OpeningEvent,
  OpeningPayloadInput,
  RespondAssignmentOptions,
  TopWorkspace,
  UserRole,
} from './shared/types';
import type { ConfigSectionId } from './components/ConfigWorkspaceView';
import type { CatalogSubTab } from './components/CatalogWorkspaceView';
import { APP_VERSION_DISPLAY_TAG } from './shared/appVersion';
import { TASK_GROUP_VISUALS, TASK_VISUALS } from './shared/taskVisuals';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useRealtimeSync, type RealtimeSyncReturn } from './hooks/useRealtimeSync';
import { useDemoSandboxSync, type DemoSandboxSyncReturn } from './hooks/useDemoSandboxSync';
import { DemoModeProvider } from './demo/DemoModeContext';
import { DemoSandboxBar } from './components/DemoSandboxBar';
import { usePushNotifications } from './hooks/usePushNotifications';
import {
  addDays,
  collectUpcoming24hPendingReminders,
  computeConflicts,
  formatYMD,
  roleLabel,
} from './utils/scheduleUtils';
import { filterScopedKiosks } from './utils/takeawayUtils';
import {
  buildChecklistComplianceRows,
  summarizeChecklistCompliance,
} from './utils/unifiedOpsUtils';
import { summarizeMessagesHubCounts } from './utils/chatUtils';
import {
  countDisputedOfficialPayslips,
  countPendingScopedFeedbacks,
  countUnconfirmedOfficialPayslips,
  resolveNotificationTakeawayRoute,
  resolveSidebarPendingRoute,
  type FeedbackViewTrigger,
  type MySalaryTrigger,
  type PayrollEstimateTrigger,
  type SalaryAdvanceTrigger,
  type TakeawayAttendanceTrigger,
  type TakeawayAttendanceTriggerKind,
} from './utils/taskNavigation';
import {
  canAccessConfigTabRole,
  canActorInterveneAttendance,
  canActorReviewSalaryAdvanceStep,
  canApproveSalaryAdvanceRole,
  canManagePayrollConfigRole,
  canManagerReviewShiftSwap,
  getContextualHeaderTitle,
  isFullAdminRole,
  isSelfAttendanceRole,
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
import { UserAvatar } from './components/UserAvatar';
import { FloatingBottomDock, type FloatingDockItemId } from './components/FloatingBottomDock';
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
const MessagesHubView = lazy(() =>
  import('./components/MessagesHubView').then((m) => ({ default: m.MessagesHubView }))
);
const ConfigWorkspaceView = lazy(() =>
  import('./components/ConfigWorkspaceView').then((m) => ({ default: m.ConfigWorkspaceView }))
);
const CatalogWorkspaceView = lazy(() =>
  import('./components/CatalogWorkspaceView').then((m) => ({ default: m.CatalogWorkspaceView }))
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
const TakeawaySalaryAdvanceView = lazy(() =>
  import('./components/TakeawaySalaryAdvanceView').then((m) => ({
    default: m.TakeawaySalaryAdvanceView,
  }))
);
const TakeawayKiosksView = lazy(() =>
  import('./components/TakeawayKiosksView').then((m) => ({ default: m.TakeawayKiosksView }))
);
const ShiftAvailabilityView = lazy(() =>
  import('./components/ShiftAvailabilityView').then((m) => ({
    default: m.ShiftAvailabilityView,
  }))
);
const TakeawayMapView = lazy(() =>
  import('./components/TakeawayMapView').then((m) => ({ default: m.TakeawayMapView }))
);
const TakeawayFeedbackView = lazy(() =>
  import('./components/TakeawayFeedbackView').then((m) => ({ default: m.TakeawayFeedbackView }))
);
const StaffAttendanceHub = lazy(() =>
  import('./components/StaffAttendanceHub').then((m) => ({ default: m.StaffAttendanceHub }))
);
const TasksDirectoryView = lazy(() =>
  import('./components/TasksDirectoryView').then((m) => ({ default: m.TasksDirectoryView }))
);
const AccountProfileView = lazy(() =>
  import('./components/AccountProfileView').then((m) => ({ default: m.AccountProfileView }))
);
const PayrollConfigView = lazy(() =>
  import('./components/PayrollConfigView').then((m) => ({ default: m.PayrollConfigView }))
);
const EstimatedPayrollView = lazy(() =>
  import('./components/EstimatedPayrollView').then((m) => ({ default: m.EstimatedPayrollView }))
);
const MySalaryView = lazy(() =>
  import('./components/MySalaryView').then((m) => ({ default: m.MySalaryView }))
);
const UnifiedScheduleView = lazy(() =>
  import('./components/UnifiedScheduleView').then((m) => ({ default: m.UnifiedScheduleView }))
);
const ChecklistAuditView = lazy(() =>
  import('./components/ChecklistAuditView').then((m) => ({ default: m.ChecklistAuditView }))
);
const UpcomingRemindersModal = lazy(() =>
  import('./components/UpcomingRemindersModal').then((m) => ({ default: m.UpcomingRemindersModal }))
);
const AdminRoleSwitcherModal = lazy(() =>
  import('./components/AdminRoleSwitcherModal').then((m) => ({ default: m.AdminRoleSwitcherModal }))
);
import {
  buildInteractiveTourSteps,
  hasSeenOnboardingTips,
  markOnboardingTipsSeen,
  onboardingExactRoleTitle,
  resolveOnboardingRoleGroup,
} from './utils/onboardingTips';

const PUSH_BANNER_DISMISSED_KEY = 'hcn_push_banner_dismissed_v1';
const DESKTOP_SIDEBAR_COLLAPSED_KEY = 'hcn_desktop_sidebar_collapsed_v1';
const DEMO_SESSION_STORAGE_KEY = 'hcn_demo_session_v1';

function readStoredDemoSession(): DemoSessionInfo | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DEMO_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DemoSessionInfo>;
    if (!parsed || !parsed.token || !parsed.username) return null;
    if (
      typeof parsed.tokenExpiresAt === 'number' &&
      parsed.tokenExpiresAt > 0 &&
      Date.now() > parsed.tokenExpiresAt
    ) {
      window.localStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
      return null;
    }
    return parsed as DemoSessionInfo;
  } catch {
    return null;
  }
}

type AppTab = 'schedule' | 'map' | 'notifications';
type TakeawayTab =
  | 'tk_attendance'
  | 'tk_salary'
  | 'tk_kiosks'
  | 'tk_availability'
  | 'tk_map'
  | 'tk_feedback'
  | 'notifications';

export default function App() {
  const [demoSession, setDemoSession] = useState<DemoSessionInfo | null>(() =>
    readStoredDemoSession()
  );

  const handleExitDemo = useCallback(() => {
    try {
      window.localStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setDemoSession(null);
  }, []);

  const handleDemoLogin = useCallback(async (username: string, password: string) => {
    const res = await fetch('/api/demo/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      error?: string;
      session?: DemoSessionInfo;
    };
    if (!res.ok || !payload.session) {
      throw new Error(payload.error || 'Tên đăng nhập hoặc mật khẩu Demo không đúng.');
    }
    try {
      window.localStorage.setItem(DEMO_SESSION_STORAGE_KEY, JSON.stringify(payload.session));
    } catch {
      // ignore storage errors
    }
    setDemoSession(payload.session);
  }, []);

  useEffect(() => {
    if (!demoSession?.token) return;
    let cancelled = false;
    void fetch('/api/demo/session', {
      headers: { Authorization: `Bearer ${demoSession.token}` },
    })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401 || res.status === 403) {
          handleExitDemo();
          return;
        }
        if (res.ok) {
          const data = (await res.json().catch(() => ({}))) as {
            session?: DemoSessionInfo;
          };
          if (data.session) {
            try {
              window.localStorage.setItem(DEMO_SESSION_STORAGE_KEY, JSON.stringify(data.session));
            } catch {
              // ignore
            }
          }
        }
      })
      .catch(() => {
        // Offline tolerance: keep active demo session until tokenExpiresAt
      });
    return () => {
      cancelled = true;
    };
  }, [demoSession?.token, handleExitDemo]);

  if (demoSession) {
    return (
      <DemoAppContainer
        demoSession={demoSession}
        onExitDemo={handleExitDemo}
        onDemoLogin={handleDemoLogin}
      />
    );
  }

  return <RealtimeAppContainer onDemoLogin={handleDemoLogin} />;
}

function DemoAppContainer(props: {
  demoSession: DemoSessionInfo;
  onExitDemo: () => void;
  onDemoLogin: (username: string, password: string) => Promise<void>;
}) {
  const sync: DemoSandboxSyncReturn = useDemoSandboxSync({
    demoSession: props.demoSession,
    onExitDemo: props.onExitDemo,
  });

  return (
    <DemoModeProvider value={{ isDemoMode: true, demoUsername: props.demoSession.username }}>
      <AppShell
        sync={sync}
        onDemoLogin={props.onDemoLogin}
        demoControls={{
          demoSession: sync.demoSession,
          activeRole: sync.demoActiveRole,
          onChangeRole: sync.setDemoActiveRole,
          onResetSandbox: sync.resetDemoSandboxData,
          onExitDemo: props.onExitDemo,
        }}
      />
    </DemoModeProvider>
  );
}

function RealtimeAppContainer(props: {
  onDemoLogin: (username: string, password: string) => Promise<void>;
}) {
  const sync = useRealtimeSync();
  return <AppShell sync={sync} onDemoLogin={props.onDemoLogin} />;
}

interface AppShellProps {
  sync: RealtimeSyncReturn;
  onDemoLogin: (username: string, password: string) => Promise<void>;
  demoControls?: {
    demoSession: DemoSessionInfo;
    activeRole: UserRole;
    onChangeRole: (role: UserRole) => void;
    onResetSandbox: () => void;
    onExitDemo: () => void;
  };
}

function AppShell({ sync, onDemoLogin, demoControls }: AppShellProps) {
  const {
    firebaseUser,
    authGateState,
    sessionCapabilities,
    realSessionCapabilities,
    isRoleSimulationActive,
    roleSimulation,
    setRoleSimulation,
    resetRoleSimulation,
    activeTeamUids,
    setAdminDirectoryActive,
    setActiveSyncScopes,
    adminUsers,
    joinRequestStatus,
    joinRequests,
    auditLogs,
    auditTimeframe,
    setAuditTimeframe,
    auditHasMore,
    auditLoadingMore,
    fetchScopedAuditLogs,
    loadMoreOlderAuditLogs,
    notificationsHasMore,
    notificationsLoadingMore,
    loadMoreNotifications,
    chatMessagesHasMore,
    chatMessagesLoadingMore,
    loadOlderChatMessages,
    currentUser,
    snapshot,
    stores,
    shiftCatalogs,
    jobTitles,
    leaveTypes,
    takeawayKiosks,
    unifiedWorkLocations,
    kioskShifts,
    kioskAttendances,
    openingAttendances,
    kioskFeedbacks,
    kioskShiftSwaps,
    shiftAvailabilities,
    kioskChecklistTemplates,
    kioskChecklistSubmissions,
    staffCodeConfig,
    attendanceAdjustmentRequests,
    overtimeRequests,
    salaryAdvanceRequests,
    payrollStandardDays,
    staffPayrollRates,
    payrollEntries,
    payrollPeriods,
    officialPayslips,
    chatUsers,
    chatConversations,
    chatMessages,
    chatBroadcasts,
    userChatStates,
    activeChatConversationId,
    setActiveChatConversationId,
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
    updateSelfProfile,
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
    updateStaffCodeConfig,
    backfillMissingStaffCodes,
    linkGoogleAccountToStaff,
    approveAndCreateUserFromRequest,
    dismissJoinRequest,
    syncTeamUidsEverywhere,
    deleteUser,
    createStore,
    updateStore,
    toggleStoreActive,
    deleteStore,
    createShiftCatalog,
    updateShiftCatalog,
    toggleShiftCatalogActive,
    deleteShiftCatalog,
    createJobTitle,
    updateJobTitle,
    toggleJobTitleActive,
    deleteJobTitle,
    createLeaveType,
    updateLeaveType,
    toggleLeaveTypeActive,
    deleteLeaveType,
    createKiosk,
    updateKiosk,
    toggleKioskActive,
    rotateLocationQrConfig,
    saveShiftAvailability,
    createKioskShifts,
    cloneWeeklyKioskShifts,
    deleteKioskShift,
    checkInKioskShift,
    checkOutKioskShift,
    checkInOpeningAssignment,
    checkOutOpeningAssignment,
    createKioskShiftSwap,
    respondKioskShiftSwap,
    cancelKioskShiftSwap,
    reviewKioskShiftSwap,
    saveKioskChecklistTemplate,
    createManualKioskAttendance,
    updateManualKioskAttendance,
    deleteManualKioskAttendance,
    submitAttendanceAdjustment,
    reviewAttendanceAdjustment,
    cancelAttendanceAdjustment,
    submitOvertimeRequest,
    reviewOvertimeRequest,
    cancelOvertimeRequest,
    submitSalaryAdvance,
    reviewSalaryAdvance,
    markSalaryAdvanceDisbursed,
    cancelSalaryAdvance,
    savePayrollStandardDays,
    saveStaffPayrollRate,
    savePayrollEntry,
    deletePayrollEntry,
    closePayrollPeriod,
    reopenPayrollPeriod,
    acknowledgeOfficialPayslip,
    resolveOfficialPayslipDispute,
    openOrCreateDirectConversation,
    createGroupConversation,
    updateGroupConversation,
    sendChatMessage,
    togglePinChatMessage,
    recallChatMessage,
    createChatBroadcast,
    togglePinChatBroadcast,
    markConversationRead,
    toggleMuteConversation,
    markBroadcastsRead,
    acknowledgeBroadcast,
    toggleMuteBroadcastInbox,
    createKioskFeedback,
    updateKioskFeedbackStatus,
    exportBackupJson,
    importBackupJson,
    isFullHistoryLoaded,
    historyCutoffYMD,
    loadFullHistory,
    ensureHistoryForDate,
  } = sync;

  const isDemoMode = Boolean(demoControls);
  const isRealAdmin =
    !isDemoMode &&
    Boolean(realSessionCapabilities.isActive && realSessionCapabilities.role === 'admin');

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
  const canViewCatalogs = Boolean(
    sessionCapabilities.isActive && sessionCapabilities.canViewCatalogs
  );
  const canManageCatalogs = Boolean(
    sessionCapabilities.isActive && sessionCapabilities.canManageCatalogs
  );
  const canAccessSystemConfig = Boolean(
    sessionCapabilities.isActive && isFullAdminRole(sessionCapabilities.role)
  );
  const canSelectPic = Boolean(
    sessionCapabilities.isActive && sessionCapabilities.canScheduleOpenings
  );
  const canApproveAdjustments = Boolean(
    sessionCapabilities.isActive &&
      (sessionCapabilities.canApproveGoogleLink ||
        canApproveSalaryAdvanceRole(sessionCapabilities.role) ||
        sessionCapabilities.canManageAssignedKiosks)
  );
  const canApproveSalaryAdvances = Boolean(
    sessionCapabilities.isActive && canApproveSalaryAdvanceRole(sessionCapabilities.role)
  );
  const canManagePayrollConfig = Boolean(
    sessionCapabilities.isActive && canManagePayrollConfigRole(sessionCapabilities.role)
  );

  const {
    preference: themePreference,
    setPreference: setThemePreference,
  } = useThemePreference();

  const [activeWorkspace, setActiveWorkspace] = useState<TopWorkspace>('opening');
  const [activeTab, setActiveTab] = useState<AppTab>('schedule');
  const [takeawayTab, setTakeawayTab] = useState<TakeawayTab>('tk_attendance');
  const [hubMode, setHubMode] = useState<
    | 'home'
    | 'tasks'
    | 'profile'
    | 'workspace'
    | 'payroll_config'
    | 'payroll_estimate'
    | 'my_salary'
    | 'unified_schedule'
    | 'checklist_audit'
    | 'catalog'
  >('home');
  const [catalogTab, setCatalogTab] = useState<CatalogSubTab>('units');
  const [configSectionRequest, setConfigSectionRequest] = useState<{
    section: ConfigSectionId;
    token: number;
  } | null>(null);
  const [payrollEstimateStoreFilter, setPayrollEstimateStoreFilter] = useState<string>('all');
  const [attendanceTrigger, setAttendanceTrigger] = useState<TakeawayAttendanceTrigger | null>(null);
  const [salaryTrigger, setSalaryTrigger] = useState<SalaryAdvanceTrigger | null>(null);
  const [feedbackTrigger, setFeedbackTrigger] = useState<FeedbackViewTrigger | null>(null);
  const [payrollEstimateTrigger, setPayrollEstimateTrigger] =
    useState<PayrollEstimateTrigger | null>(null);
  const [mySalaryTrigger, setMySalaryTrigger] = useState<MySalaryTrigger | null>(null);
  const [remind24hOpen, setRemind24hOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(DESKTOP_SIDEBAR_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [expandedSidebarGroups, setExpandedSidebarGroups] = useState<Record<string, boolean>>({
    opening: true,
    takeaway: true,
    payroll: true,
    catalog: true,
  });
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState('');
  const quickSearchInputRef = useRef<HTMLInputElement | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [dayOffOpen, setDayOffOpen] = useState(false);
  const [editingOpening, setEditingOpening] = useState<OpeningEvent | null>(null);
  const [tipsOpen, setTipsOpen] = useState(false);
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
  const [externalMessageSelection, setExternalMessageSelection] = useState<{
    nonce: number;
    channel: 'operational' | 'broadcast' | 'conversation';
    convId?: string;
    broadcastId?: string;
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    const convId = params.get('convId') || '';
    const channel = params.get('channel') || '';
    const broadcastId = params.get('broadcastId') || '';
    if (convId) {
      return { nonce: Date.now(), channel: 'conversation', convId };
    }
    if (channel === 'broadcast' || broadcastId) {
      return {
        nonce: Date.now(),
        channel: 'broadcast',
        broadcastId: broadcastId || undefined,
      };
    }
    if (tab === 'messages') {
      return { nonce: Date.now(), channel: 'operational' };
    }
    return null;
  });
  const initialMessageDeepLinkRef = useRef<boolean>(Boolean(externalMessageSelection));

  const [userGuideOpen, setUserGuideOpen] = useState(false);
  const [roleSwitcherOpen, setRoleSwitcherOpen] = useState(false);
  const [bootLogoFailed, setBootLogoFailed] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(DESKTOP_SIDEBAR_COLLAPSED_KEY, sidebarCollapsed ? '1' : '0');
    } catch {
      // Ignore storage error
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickSearchQuery('');
        setQuickSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setQuickSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (quickSearchOpen) {
      const id = window.setTimeout(() => quickSearchInputRef.current?.focus(), 40);
      return () => window.clearTimeout(id);
    }
  }, [quickSearchOpen]);

  const pushState = usePushNotifications({
    uid: isDemoMode ? null : firebaseUser?.uid || null,
    staffId: isDemoMode ? null : currentUser?.id || null,
    teamUids: isDemoMode ? [] : activeTeamUids,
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
      }
      return;
    }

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
    (returnToHome: boolean) => {
      if (onboardingAccountKey) {
        tipsAutoTriggeredUidRef.current = onboardingAccountKey;
        markOnboardingTipsSeen(onboardingAccountKey);
      }
      setTipsOpen(false);
      if (returnToHome) {
        setHubMode('home');
      }
    },
    [onboardingAccountKey]
  );

  const handleSelectWorkspace = useCallback(
    (nextWorkspace: TopWorkspace) => {
      if (nextWorkspace === 'opening' && !canAccessOpening) return;
      if (nextWorkspace === 'takeaway' && !canAccessTakeaway) return;
      if (nextWorkspace === 'config' && !canAccessConfigTab) return;
      setHubMode('workspace');
      setActiveWorkspace(nextWorkspace);
    },
    [canAccessOpening, canAccessTakeaway, canAccessConfigTab]
  );

  const openConfigSection = useCallback(
    (section?: ConfigSectionId) => {
      if (!canAccessConfigTab) return;
      setHubMode('workspace');
      setActiveWorkspace('config');
      if (section) {
        setConfigSectionRequest({ section, token: Date.now() });
      }
    },
    [canAccessConfigTab]
  );

  const openCatalogTab = useCallback(
    (tab: CatalogSubTab = 'units') => {
      if (!canViewCatalogs) return;
      setCatalogTab(tab);
      setHubMode('catalog');
    },
    [canViewCatalogs]
  );

  const openTakeawayAttendanceWithMode = useCallback(
    (mode?: TakeawayAttendanceTriggerKind, options?: { monthYM?: string }) => {
      if (!canAccessTakeaway) return;
      setHubMode('workspace');
      setActiveWorkspace('takeaway');
      setTakeawayTab('tk_attendance');
      const triggerKind = mode || 'default';
      const now = new Date();
      const currentMonthYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      setAttendanceTrigger({
        kind: triggerKind,
        monthYM:
          options?.monthYM || (triggerKind === 'monthly_punctuality' ? currentMonthYM : undefined),
        nonce: Date.now(),
      });
    },
    [canAccessTakeaway]
  );

  const openTakeawaySalaryWithMode = useCallback(
    (mode: SalaryAdvanceTrigger['kind'] = 'default') => {
      if (!canAccessTakeaway) return;
      setHubMode('workspace');
      setActiveWorkspace('takeaway');
      setTakeawayTab('tk_salary');
      setSalaryTrigger({
        kind: mode,
        nonce: Date.now(),
      });
    },
    [canAccessTakeaway]
  );

  const openTakeawayFeedbackWithMode = useCallback(
    (mode: FeedbackViewTrigger['kind'] = 'default', options?: { kioskId?: string }) => {
      if (!canAccessTakeaway) return;
      setHubMode('workspace');
      setActiveWorkspace('takeaway');
      setTakeawayTab('tk_feedback');
      setFeedbackTrigger({
        kind: mode,
        kioskId: options?.kioskId,
        nonce: Date.now(),
      });
    },
    [canAccessTakeaway]
  );

  const openPayrollEstimateWithTrigger = useCallback(
    (options?: {
      storeFilter?: string;
      monthYM?: string;
      ackFilter?: 'all' | 'disputed';
    }) => {
      if (!canManagePayrollConfig) return;
      const storeFilter = options?.storeFilter || 'all';
      setPayrollEstimateStoreFilter(storeFilter);
      setPayrollEstimateTrigger({
        storeFilter,
        monthYM: options?.monthYM,
        ackFilter: options?.ackFilter || 'all',
        nonce: Date.now(),
      });
      setHubMode('payroll_estimate');
    },
    [canManagePayrollConfig]
  );

  const openMySalaryWithTrigger = useCallback(
    (options?: { monthYM?: string; focusOfficial?: boolean }) => {
      setMySalaryTrigger({
        monthYM: options?.monthYM,
        focusOfficial: options?.focusOfficial,
        nonce: Date.now(),
      });
      setHubMode('my_salary');
    },
    []
  );

  const openNotificationTakeawayRoute = useCallback(
    (notif: AppNotification) => {
      if (!canAccessTakeaway) return;
      const route = resolveNotificationTakeawayRoute(notif);
      if (!route) {
        openTakeawayAttendanceWithMode('default');
        return;
      }
      if (route.target === 'feedback') {
        openTakeawayFeedbackWithMode(route.mode, { kioskId: route.kioskId });
      } else if (route.target === 'salary') {
        openTakeawaySalaryWithMode(route.mode);
      } else {
        openTakeawayAttendanceWithMode(route.mode);
      }
    },
    [
      canAccessTakeaway,
      openTakeawayAttendanceWithMode,
      openTakeawayFeedbackWithMode,
      openTakeawaySalaryWithMode,
    ]
  );

  const openUnifiedNotifications = useCallback(() => {
    setHubMode('workspace');
    if (canAccessTakeaway && (!canAccessOpening || activeWorkspace === 'takeaway')) {
      setActiveWorkspace('takeaway');
      setTakeawayTab('notifications');
    } else if (canAccessOpening) {
      setActiveWorkspace('opening');
      setActiveTab('notifications');
    } else if (canAccessConfigTab) {
      setActiveWorkspace('config');
    }
  }, [canAccessTakeaway, canAccessOpening, canAccessConfigTab, activeWorkspace]);

  const handleReplayOnboardingTips = useCallback(() => {
    if (onboardingAccountKey) {
      tipsAutoTriggeredUidRef.current = onboardingAccountKey;
    }
    setHubMode('home');
    setTipsOpen(true);
  }, [onboardingAccountKey]);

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
      if (initialMessageDeepLinkRef.current) {
        initialMessageDeepLinkRef.current = false;
        setHubMode('workspace');
        if (canAccessTakeaway && (!canAccessOpening || initialWorkspace === 'takeaway')) {
          setActiveWorkspace('takeaway');
          setTakeawayTab('notifications');
        } else if (canAccessOpening) {
          setActiveWorkspace('opening');
          setActiveTab('notifications');
        }
        return;
      }
      const shouldStartAtHub = !selectedOpeningId;
      setHubMode(shouldStartAtHub ? 'home' : 'workspace');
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
    sessionCapabilities.role,
    selectedOpeningId,
    canAccessOpening,
    canAccessTakeaway,
    canAccessConfigTab,
    activeWorkspace,
  ]);

  useEffect(() => {
    setAdminDirectoryActive(
      (activeWorkspace === 'config' && canAccessConfigTab) ||
        (hubMode === 'catalog' && canViewCatalogs)
    );
  }, [activeWorkspace, canAccessConfigTab, hubMode, canViewCatalogs, setAdminDirectoryActive]);

  // Screen-scoped Firestore listener activation: mount secondary modules only when needed by the active screen
  useEffect(() => {
    const isHomeOrTasks = hubMode === 'home' || hubMode === 'tasks';
    const isTakeawayWorkspace = hubMode === 'workspace' && activeWorkspace === 'takeaway' && canAccessTakeaway;
    const isPayrollScreen =
      hubMode === 'payroll_config' ||
      hubMode === 'payroll_estimate' ||
      hubMode === 'my_salary';
    const isFeedbackScreen = isTakeawayWorkspace && takeawayTab === 'tk_feedback';
    const isAttendanceScreen = isTakeawayWorkspace && takeawayTab === 'tk_attendance';
    const isSalaryAdvanceScreen = isTakeawayWorkspace && takeawayTab === 'tk_salary';
    const isKiosksScreen = isTakeawayWorkspace && takeawayTab === 'tk_kiosks';
    const isConfigScreen = hubMode === 'workspace' && activeWorkspace === 'config' && canAccessConfigTab;

    setActiveSyncScopes({
      payroll: isPayrollScreen,
      salaryAdvance: isHomeOrTasks || isSalaryAdvanceScreen || hubMode === 'payroll_estimate' || hubMode === 'my_salary',
      feedback:
        isFeedbackScreen ||
        hubMode === 'checklist_audit' ||
        (isHomeOrTasks && sessionCapabilities.canManageAssignedKiosks),
      checklistSubs:
        hubMode === 'checklist_audit' ||
        isAttendanceScreen ||
        (isHomeOrTasks && sessionCapabilities.canManageAssignedKiosks),
      shiftSwaps: isHomeOrTasks || isAttendanceScreen,
      officialPayslips: hubMode === 'home' || hubMode === 'my_salary' || hubMode === 'payroll_estimate',
      auditLogs: isConfigScreen || isKiosksScreen || Boolean(selectedOpeningId),
    });
  }, [
    hubMode,
    activeWorkspace,
    takeawayTab,
    canAccessTakeaway,
    canAccessConfigTab,
    sessionCapabilities.canManageAssignedKiosks,
    selectedOpeningId,
    setActiveSyncScopes,
  ]);

  useEffect(() => {
    if (
      (hubMode === 'payroll_config' || hubMode === 'payroll_estimate') &&
      !canManagePayrollConfig
    ) {
      setHubMode('home');
    }
    if (hubMode === 'workspace' && activeWorkspace === 'config' && !canAccessConfigTab) {
      setHubMode('home');
    }
    if (hubMode === 'unified_schedule' && !canAccessOpening && !canAccessTakeaway) {
      setHubMode('home');
    }
    if (hubMode === 'checklist_audit' && !canAccessTakeaway) {
      setHubMode('home');
    }
    if (hubMode === 'catalog' && !canViewCatalogs) {
      setHubMode('home');
    }
  }, [
    hubMode,
    activeWorkspace,
    canManagePayrollConfig,
    canAccessConfigTab,
    canAccessOpening,
    canAccessTakeaway,
    canViewCatalogs,
  ]);

  useEffect(() => {
    if (formOpen && (!canAccessOpening || !sessionCapabilities.canScheduleOpenings)) {
      setFormOpen(false);
      setEditingOpening(null);
    }
    if (remind24hOpen && (!canAccessOpening || !sessionCapabilities.canScheduleOpenings)) {
      setRemind24hOpen(false);
    }
  }, [formOpen, remind24hOpen, canAccessOpening, sessionCapabilities.canScheduleOpenings]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    let urlChanged = false;
    for (const key of ['openingId', 'tab', 'convId', 'channel', 'broadcastId']) {
      if (params.has(key)) {
        params.delete(key);
        urlChanged = true;
      }
    }
    if (urlChanged) {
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
            convId?: string | null;
            channel?: string | null;
            broadcastId?: string | null;
            title?: string;
            body?: string;
            requiresConfirmation?: boolean;
            tag?: string;
          }
        | undefined;
      if (data?.type === 'HCN_OPEN_FROM_PUSH') {
        if (data.convId) {
          openUnifiedNotifications();
          setExternalMessageSelection({
            nonce: Date.now(),
            channel: 'conversation',
            convId: data.convId,
          });
        } else if (data.channel === 'broadcast' || data.broadcastId) {
          openUnifiedNotifications();
          setExternalMessageSelection({
            nonce: Date.now(),
            channel: 'broadcast',
            broadcastId: data.broadcastId || undefined,
          });
        } else if (data.openingId) {
          setSelectedOpeningId(data.openingId);
        }
      } else if (data?.type === 'HCN_PUSH_RECEIVED' && data.tag === 'hcn-test-push') {
        void triggerDeviceNotificationAlert('assigned', Boolean(data.requiresConfirmation));
        enqueueTestPopup({
          title: data.title || 'HCN Staff — Thông báo thử',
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
  }, [enqueueTestPopup, openUnifiedNotifications]);

  const { conflicts, conflictedAssignmentIds } = useMemo(
    () => computeConflicts(snapshot.assignments, snapshot.openings, snapshot.users),
    [snapshot.assignments, snapshot.openings, snapshot.users]
  );

  const selectedOpening = useMemo(
    () => snapshot.openings.find((o) => o.id === selectedOpeningId) || null,
    [snapshot.openings, selectedOpeningId]
  );

  const messagesBadgeSummary = useMemo(
    () =>
      summarizeMessagesHubCounts({
        notifications: snapshot.notifications,
        broadcasts: chatBroadcasts,
        conversations: chatConversations,
        userChatStates,
        currentUserId: currentUser?.id,
        currentUid: firebaseUser?.uid || currentUser?.linkedUid,
      }),
    [
      snapshot.notifications,
      chatBroadcasts,
      chatConversations,
      userChatStates,
      currentUser?.id,
      currentUser?.linkedUid,
      firebaseUser?.uid,
    ]
  );
  const unreadCount = messagesBadgeSummary.totalBadge;

  const actorUidForApproval = firebaseUser?.uid || currentUser?.linkedUid || '';
  const attendancePendingCount = useMemo(() => {
    if (!currentUser || !canApproveAdjustments || !actorUidForApproval) return 0;
    const userMap = new Map(snapshot.users.map((u) => [u.id, u]));
    return attendanceAdjustmentRequests.filter((req) => {
      if (req.status !== 'pending') return false;
      if (req.userId === currentUser.id || req.userUid === actorUidForApproval) return false;
      const targetUser =
        userMap.get(req.userId) ||
        ({
          id: req.userId,
          role: 'staff',
          linkedUid: req.userUid,
          storeId: req.storeId,
          assignedKioskIds: req.kioskId ? [req.kioskId] : [],
        } as const);
      return canActorInterveneAttendance({
        actorUserId: currentUser.id,
        actorUid: actorUidForApproval,
        actorRole: sessionCapabilities.role,
        actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
        actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
        actorStoreId: currentUser.storeId,
        actorDepartment: currentUser.department,
        kiosks: unifiedWorkLocations,
        target: targetUser,
      });
    }).length;
  }, [
    attendanceAdjustmentRequests,
    snapshot.users,
    currentUser,
    canApproveAdjustments,
    actorUidForApproval,
    sessionCapabilities.role,
    sessionCapabilities.assignedStoreIds,
    sessionCapabilities.assignedKioskIds,
    unifiedWorkLocations,
  ]);

  const overtimePendingCount = useMemo(() => {
    if (!currentUser || !canApproveAdjustments || !actorUidForApproval) return 0;
    const userMap = new Map(snapshot.users.map((u) => [u.id, u]));
    return overtimeRequests.filter((req) => {
      if (req.status !== 'pending') return false;
      if (req.userId === currentUser.id || req.userUid === actorUidForApproval) return false;
      const targetUser =
        userMap.get(req.userId) ||
        ({
          id: req.userId,
          role: 'staff',
          linkedUid: req.userUid,
          storeId: req.storeId,
          assignedKioskIds: req.kioskId ? [req.kioskId] : [],
        } as const);
      return canActorInterveneAttendance({
        actorUserId: currentUser.id,
        actorUid: actorUidForApproval,
        actorRole: sessionCapabilities.role,
        actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
        actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
        actorStoreId: currentUser.storeId,
        actorDepartment: currentUser.department,
        kiosks: unifiedWorkLocations,
        target: targetUser,
      });
    }).length;
  }, [
    overtimeRequests,
    snapshot.users,
    currentUser,
    canApproveAdjustments,
    actorUidForApproval,
    sessionCapabilities.role,
    sessionCapabilities.assignedStoreIds,
    sessionCapabilities.assignedKioskIds,
    unifiedWorkLocations,
  ]);

  const salaryPendingCount = useMemo(() => {
    if (!currentUser || !canApproveSalaryAdvances || !actorUidForApproval) return 0;
    return salaryAdvanceRequests.filter(
      (req) =>
        canActorReviewSalaryAdvanceStep({
          actorUid: actorUidForApproval,
          actorUserId: currentUser.id,
          actorRole: sessionCapabilities.role,
          actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
          actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
          request: req,
        }) !== null
    ).length;
  }, [
    salaryAdvanceRequests,
    currentUser,
    canApproveSalaryAdvances,
    actorUidForApproval,
    sessionCapabilities.role,
    sessionCapabilities.assignedStoreIds,
    sessionCapabilities.assignedKioskIds,
  ]);

  const shiftSwapPendingCount = useMemo(() => {
    if (!currentUser || !canAccessTakeaway) return 0;
    const userMap = new Map(snapshot.users.map((u) => [u.id, u]));
    const kioskMap = new Map(unifiedWorkLocations.map((k) => [k.id, k]));
    const isStaffRole = isSelfAttendanceRole(sessionCapabilities.role);
    return kioskShiftSwaps.filter((sw) => {
      if (
        sw.status === 'pending_peer' &&
        (isStaffRole || sw.targetUserId === currentUser.id) &&
        (sw.targetUserId === currentUser.id ||
          (Boolean(actorUidForApproval) && sw.targetUid === actorUidForApproval))
      ) {
        return true;
      }
      if (sw.status === 'pending_manager' && canApproveAdjustments && actorUidForApproval) {
        const kiosk = kioskMap.get(sw.kioskId);
        return canManagerReviewShiftSwap({
          actorUserId: currentUser.id,
          actorUid: actorUidForApproval,
          actorRole: sessionCapabilities.role,
          actorStoreId: currentUser.storeId,
          actorDepartment: currentUser.department,
          actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
          actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
          kioskStoreId: sw.storeId || kiosk?.storeId,
          kiosks: unifiedWorkLocations,
          requester: userMap.get(sw.requesterUserId) || null,
          targetPeer: userMap.get(sw.targetUserId) || null,
        });
      }
      return false;
    }).length;
  }, [
    currentUser,
    canAccessTakeaway,
    canApproveAdjustments,
    actorUidForApproval,
    kioskShiftSwaps,
    snapshot.users,
    unifiedWorkLocations,
    sessionCapabilities.role,
    sessionCapabilities.assignedStoreIds,
    sessionCapabilities.assignedKioskIds,
  ]);

  const feedbackPendingCount = useMemo(
    () =>
      countPendingScopedFeedbacks({
        canManageAssignedKiosks: sessionCapabilities.canManageAssignedKiosks,
        actorRole: sessionCapabilities.role,
        assignedKioskIds: sessionCapabilities.assignedKioskIds,
        assignedStoreIds: sessionCapabilities.assignedStoreIds,
        feedbacks: kioskFeedbacks,
        kiosks: unifiedWorkLocations,
      }),
    [
      sessionCapabilities.canManageAssignedKiosks,
      sessionCapabilities.role,
      sessionCapabilities.assignedKioskIds,
      sessionCapabilities.assignedStoreIds,
      kioskFeedbacks,
      unifiedWorkLocations,
    ]
  );

  const unconfirmedPayslipSummary = useMemo(
    () =>
      countUnconfirmedOfficialPayslips({
        userId: currentUser?.id || '',
        userUid: actorUidForApproval || currentUser?.linkedUid,
        officialPayslips,
      }),
    [currentUser?.id, currentUser?.linkedUid, actorUidForApproval, officialPayslips]
  );

  const disputedPayslipSummary = useMemo(
    () =>
      countDisputedOfficialPayslips({
        canManagePayrollConfig,
        actorRole: sessionCapabilities.role,
        actorAssignedStoreIds: sessionCapabilities.assignedStoreIds,
        actorAssignedKioskIds: sessionCapabilities.assignedKioskIds,
        stores,
        officialPayslips,
      }),
    [
      canManagePayrollConfig,
      sessionCapabilities.role,
      sessionCapabilities.assignedStoreIds,
      sessionCapabilities.assignedKioskIds,
      stores,
      officialPayslips,
    ]
  );

  const checklistAlertCount = useMemo(() => {
    if (!currentUser || !canAccessTakeaway || !sessionCapabilities.canManageAssignedKiosks) {
      return 0;
    }
    const todayYMD = formatYMD(new Date());
    const dateFrom = addDays(todayYMD, -6);
    const rows = buildChecklistComplianceRows({
      shifts: kioskShifts,
      attendances: kioskAttendances,
      submissions: kioskChecklistSubmissions,
      templates: kioskChecklistTemplates,
      feedbacks: kioskFeedbacks,
      kiosks: unifiedWorkLocations,
      stores,
      users: snapshot.users,
      currentUserId: currentUser.id,
      actorRole: sessionCapabilities.role,
      assignedStoreIds: sessionCapabilities.assignedStoreIds,
      assignedKioskIds: sessionCapabilities.assignedKioskIds,
      dateFrom,
      dateTo: todayYMD,
    });
    const summary = summarizeChecklistCompliance(rows);
    return summary.missingCount + summary.issueCount;
  }, [
    currentUser,
    canAccessTakeaway,
    sessionCapabilities.canManageAssignedKiosks,
    sessionCapabilities.role,
    sessionCapabilities.assignedStoreIds,
    sessionCapabilities.assignedKioskIds,
    kioskShifts,
    kioskAttendances,
    kioskChecklistSubmissions,
    kioskChecklistTemplates,
    kioskFeedbacks,
    unifiedWorkLocations,
    stores,
    snapshot.users,
  ]);

  const upcoming24hSummary = useMemo(
    () =>
      collectUpcoming24hPendingReminders({
        openings: snapshot.openings,
        assignments: snapshot.assignments,
        users: snapshot.users,
      }),
    [snapshot.openings, snapshot.assignments, snapshot.users]
  );

  const simulatedStoreSummary = useMemo(() => {
    if (!isRoleSimulationActive) return '';
    const storeIds = sessionCapabilities.assignedStoreIds || [];
    if (storeIds.length === 0) {
      if (
        sessionCapabilities.role === 'admin' ||
        sessionCapabilities.role === 'owner'
      ) {
        return 'Toàn hệ thống';
      }
      if (sessionCapabilities.role === 'chain_manager') {
        return 'Toàn chuỗi';
      }
      return 'Chưa gán đơn vị';
    }
    const names = storeIds
      .map((id) => stores.find((s) => s.id === id)?.name)
      .filter((name): name is string => Boolean(name));
    if (names.length === 0) return `${storeIds.length} đơn vị`;
    if (names.length === 1) return names[0];
    return `${names[0]} (+${names.length - 1})`;
  }, [
    isRoleSimulationActive,
    sessionCapabilities.assignedStoreIds,
    sessionCapabilities.role,
    stores,
  ]);

  const [bootTimedOut, setBootTimedOut] = useState(false);

  useEffect(() => {
    if (!isBooting) {
      setBootTimedOut(false);
      return;
    }
    const timer = window.setTimeout(() => setBootTimedOut(true), 10000);
    return () => window.clearTimeout(timer);
  }, [isBooting]);

  if (isBooting) {
    return (
      <div className="min-h-[100dvh] pt-safe pb-safe bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center p-6">
        <div className="text-center flex flex-col items-center gap-5 max-w-sm">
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
            <div className="relative w-24 h-24 rounded-full bg-transparent shadow-md ring-2 ring-orange-500/30 dark:ring-orange-400/35 overflow-hidden flex items-center justify-center">
              {!bootLogoFailed ? (
                <img
                  src="/assets/aistudio/Logo_HCN_Coffee_94717708.png"
                  alt="Logo Hương Cao Nguyên Coffee"
                  referrerPolicy="no-referrer"
                  onError={() => setBootLogoFailed(true)}
                  className="w-full h-full object-contain"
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
          {bootTimedOut && (
            <div className="mt-1 space-y-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 text-xs text-zinc-600 dark:text-zinc-400 shadow-sm">
              <p>
                Kết nối dữ liệu đang mất nhiều thời gian hơn bình thường. Vui lòng kiểm tra mạng hoặc tải lại phiên làm việc.
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="min-h-[40px] px-3.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-semibold cursor-pointer"
                >
                  Tải lại
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="min-h-[40px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-semibold cursor-pointer"
                >
                  Đăng xuất
                </button>
              </div>
            </div>
          )}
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
          onDemoLogin={onDemoLogin}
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
            Tài khoản <strong>{currentUser.internalName}</strong> hiện chưa được Quản trị viên cấp quyền sử dụng phân hệ Khai Trương hoặc HRM. Vui lòng liên hệ Quản trị viên để kích hoạt phân hệ phù hợp.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {isRealAdmin && isRoleSimulationActive && (
              <button
                type="button"
                onClick={resetRoleSimulation}
                className="min-h-[44px] px-4 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Quay về Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={logout}
              className="min-h-[44px] px-4 bg-zinc-950 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
        <OfflineIndicator />
      </div>
    );
  }

  const canScheduleOpenings = sessionCapabilities.canScheduleOpenings;

  const contextualTitle = getContextualHeaderTitle({
    hubMode,
    activeWorkspace,
    openingTab: activeTab,
    takeawayTab,
    catalogTab,
  });
  const pageTitle = contextualTitle;
  const brandTitle = contextualTitle;

  const activeDockItem: FloatingDockItemId =
    hubMode === 'home'
      ? 'home'
      : hubMode === 'tasks' ||
        hubMode === 'payroll_config' ||
        hubMode === 'payroll_estimate' ||
        hubMode === 'my_salary' ||
        hubMode === 'unified_schedule' ||
        hubMode === 'checklist_audit' ||
        hubMode === 'catalog'
      ? 'tasks'
      : hubMode === 'profile'
      ? 'profile'
      : (activeWorkspace === 'opening' && activeTab === 'notifications') ||
        (activeWorkspace === 'takeaway' && takeawayTab === 'notifications')
      ? 'notifications'
      : 'tasks';

  const handleDockSelect = (item: FloatingDockItemId) => {
    if (item === 'home') {
      setHubMode('home');
    } else if (item === 'tasks') {
      setHubMode('tasks');
    } else if (item === 'profile') {
      setHubMode('profile');
    } else if (item === 'notifications') {
      openUnifiedNotifications();
    }
  };

  type SidebarSubItem = {
    id: string;
    label: string;
    Icon: LucideIcon;
    iconToneClass?: string;
    toneClass?: string;
    active: boolean;
    badge?: number;
    dataTour?: string;
    onSelect: () => void;
  };

  const sidebarGroups: Array<{
    id: string;
    label: string;
    Icon: LucideIcon;
    items: SidebarSubItem[];
  }> = [
    ...(canAccessOpening
      ? [
          {
            id: 'opening',
            label: 'Khai Trương',
            Icon: TASK_GROUP_VISUALS.opening.icon,
            items: [
              {
                id: 'sb_op_schedule',
                label: 'Lịch Khai Trương',
                Icon: TASK_VISUALS.op_schedule.icon,
                iconToneClass: TASK_VISUALS.op_schedule.sidebarIconToneClass,
                toneClass: TASK_VISUALS.op_schedule.toneClass,
                dataTour: 'nav-schedule',
                active: hubMode === 'workspace' && activeWorkspace === 'opening' && activeTab === 'schedule',
                onSelect: () => {
                  setHubMode('workspace');
                  setActiveWorkspace('opening');
                  setActiveTab('schedule');
                },
              },
              {
                id: 'sb_op_map',
                label: 'Bản đồ Khai Trương',
                Icon: TASK_VISUALS.op_map.icon,
                iconToneClass: TASK_VISUALS.op_map.sidebarIconToneClass,
                toneClass: TASK_VISUALS.op_map.toneClass,
                dataTour: 'nav-map',
                active: hubMode === 'workspace' && activeWorkspace === 'opening' && activeTab === 'map',
                onSelect: () => {
                  setHubMode('workspace');
                  setActiveWorkspace('opening');
                  setActiveTab('map');
                },
              },
              ...(canScheduleOpenings
                ? [
                    {
                      id: 'sb_op_create',
                      label: 'Tạo lịch khai trương',
                      Icon: TASK_VISUALS.op_create.icon,
                      iconToneClass: TASK_VISUALS.op_create.sidebarIconToneClass,
                      toneClass: TASK_VISUALS.op_create.toneClass,
                      active: false,
                      onSelect: handleOpenCreate,
                    },
                  ]
                : []),
              {
                id: 'sb_op_dayoff',
                label: 'Báo lịch off',
                Icon: TASK_VISUALS.op_day_off.icon,
                iconToneClass: TASK_VISUALS.op_day_off.sidebarIconToneClass,
                toneClass: TASK_VISUALS.op_day_off.toneClass,
                active: false,
                onSelect: handleOpenDayOff,
              },
              ...(canScheduleOpenings
                ? [
                    {
                      id: 'sb_op_remind24h',
                      label: 'Nhắc xác nhận 24h',
                      Icon: TASK_VISUALS.op_remind_24h.icon,
                      iconToneClass: TASK_VISUALS.op_remind_24h.sidebarIconToneClass,
                      toneClass: TASK_VISUALS.op_remind_24h.toneClass,
                      active: false,
                      badge: upcoming24hSummary.totalNotifications,
                      onSelect: () => setRemind24hOpen(true),
                    },
                  ]
                : []),
              ...(!canAccessTakeaway
                ? [
                    {
                      id: 'sb_unified_schedule',
                      label: 'Lịch tổng hợp',
                      Icon: TASK_VISUALS.unified_schedule.icon,
                      iconToneClass: TASK_VISUALS.unified_schedule.sidebarIconToneClass,
                      toneClass: TASK_VISUALS.unified_schedule.toneClass,
                      dataTour: 'nav-unified_schedule',
                      active: hubMode === 'unified_schedule',
                      onSelect: () => setHubMode('unified_schedule'),
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
    ...(canAccessTakeaway
      ? [
          {
            id: 'takeaway',
            label: 'Công việc',
            Icon: TASK_GROUP_VISUALS.takeaway.icon,
            items: [
              {
                id: 'sb_unified_schedule',
                label: 'Lịch tổng hợp',
                Icon: TASK_VISUALS.unified_schedule.icon,
                iconToneClass: TASK_VISUALS.unified_schedule.sidebarIconToneClass,
                toneClass: TASK_VISUALS.unified_schedule.toneClass,
                dataTour: 'nav-unified_schedule',
                active: hubMode === 'unified_schedule',
                onSelect: () => setHubMode('unified_schedule'),
              },
              {
                id: 'sb_tk_attendance',
                label: 'Chấm công GPS',
                Icon: TASK_VISUALS.tk_checkin.icon,
                iconToneClass: TASK_VISUALS.tk_checkin.sidebarIconToneClass,
                toneClass: TASK_VISUALS.tk_checkin.toneClass,
                dataTour: 'nav-tk_attendance',
                active:
                  hubMode === 'workspace' &&
                  activeWorkspace === 'takeaway' &&
                  takeawayTab === 'tk_attendance' &&
                  attendanceTrigger?.kind !== 'shift_swap',
                badge: attendancePendingCount + overtimePendingCount,
                onSelect: () =>
                  openTakeawayAttendanceWithMode(
                    attendancePendingCount > 0
                      ? 'adjustment_queue'
                      : overtimePendingCount > 0
                      ? 'overtime_queue'
                      : 'default'
                  ),
              },
              {
                id: 'sb_tk_shift_swap',
                label: 'Đổi / Thay ca',
                Icon: TASK_VISUALS.tk_shift_swap.icon,
                iconToneClass: TASK_VISUALS.tk_shift_swap.sidebarIconToneClass,
                toneClass: TASK_VISUALS.tk_shift_swap.toneClass,
                dataTour: 'nav-tk_shift_swap',
                active:
                  hubMode === 'workspace' &&
                  activeWorkspace === 'takeaway' &&
                  takeawayTab === 'tk_attendance' &&
                  attendanceTrigger?.kind === 'shift_swap',
                badge: shiftSwapPendingCount,
                onSelect: () => openTakeawayAttendanceWithMode('shift_swap'),
              },
              {
                id: 'sb_tk_kiosks',
                label: 'Phân ca',
                Icon: TASK_VISUALS.tk_kiosks.icon,
                iconToneClass: TASK_VISUALS.tk_kiosks.sidebarIconToneClass,
                toneClass: TASK_VISUALS.tk_kiosks.toneClass,
                dataTour: 'nav-tk_kiosks',
                active: hubMode === 'workspace' && activeWorkspace === 'takeaway' && takeawayTab === 'tk_kiosks',
                onSelect: () => {
                  setHubMode('workspace');
                  setActiveWorkspace('takeaway');
                  setTakeawayTab('tk_kiosks');
                },
              },
              {
                id: 'sb_tk_availability',
                label: 'Lịch rảnh theo ca',
                Icon: TASK_VISUALS.tk_availability.icon,
                iconToneClass: TASK_VISUALS.tk_availability.sidebarIconToneClass,
                toneClass: TASK_VISUALS.tk_availability.toneClass,
                dataTour: 'nav-tk_availability',
                active:
                  hubMode === 'workspace' &&
                  activeWorkspace === 'takeaway' &&
                  takeawayTab === 'tk_availability',
                onSelect: () => {
                  setHubMode('workspace');
                  setActiveWorkspace('takeaway');
                  setTakeawayTab('tk_availability');
                },
              },
              {
                id: 'sb_tk_map',
                label: 'Bản đồ',
                Icon: TASK_VISUALS.tk_map.icon,
                iconToneClass: TASK_VISUALS.tk_map.sidebarIconToneClass,
                toneClass: TASK_VISUALS.tk_map.toneClass,
                dataTour: 'nav-tk_map',
                active: hubMode === 'workspace' && activeWorkspace === 'takeaway' && takeawayTab === 'tk_map',
                onSelect: () => {
                  setHubMode('workspace');
                  setActiveWorkspace('takeaway');
                  setTakeawayTab('tk_map');
                },
              },
              {
                id: 'sb_tk_checklists',
                label: 'Giám sát Checklist',
                Icon: TASK_VISUALS.tk_checklists.icon,
                iconToneClass: TASK_VISUALS.tk_checklists.sidebarIconToneClass,
                toneClass: TASK_VISUALS.tk_checklists.toneClass,
                dataTour: 'nav-tk_checklists',
                active: hubMode === 'checklist_audit',
                badge: checklistAlertCount,
                onSelect: () => setHubMode('checklist_audit'),
              },
              {
                id: 'sb_tk_feedback',
                label: 'Phản hồi điểm bán',
                Icon: TASK_VISUALS.tk_feedback.icon,
                iconToneClass: TASK_VISUALS.tk_feedback.sidebarIconToneClass,
                toneClass: TASK_VISUALS.tk_feedback.toneClass,
                dataTour: 'nav-tk_feedback',
                active: hubMode === 'workspace' && activeWorkspace === 'takeaway' && takeawayTab === 'tk_feedback',
                badge: feedbackPendingCount,
                onSelect: () =>
                  openTakeawayFeedbackWithMode(
                    feedbackPendingCount > 0 ? 'unresolved' : 'default'
                  ),
              },
            ],
          },
        ]
      : []),
    {
      id: 'payroll',
      label: 'Lương & Tính lương',
      Icon: TASK_GROUP_VISUALS.payroll.icon,
      items: [
        {
          id: 'sb_my_salary',
          label: 'Lương của tôi',
          Icon: TASK_VISUALS.my_salary.icon,
          iconToneClass: TASK_VISUALS.my_salary.sidebarIconToneClass,
          toneClass: TASK_VISUALS.my_salary.toneClass,
          dataTour: 'nav-my_salary',
          active: hubMode === 'my_salary',
          badge: unconfirmedPayslipSummary.count,
          onSelect: () =>
            openMySalaryWithTrigger({
              monthYM: unconfirmedPayslipSummary.latestMonthYM,
              focusOfficial: unconfirmedPayslipSummary.count > 0,
            }),
        },
        ...(canManagePayrollConfig
          ? [
              {
                id: 'sb_payroll_estimate',
                label: 'Bảng tính lương dự kiến',
                Icon: TASK_VISUALS.payroll_estimate.icon,
                iconToneClass: TASK_VISUALS.payroll_estimate.sidebarIconToneClass,
                toneClass: TASK_VISUALS.payroll_estimate.toneClass,
                dataTour: 'nav-payroll_estimate',
                active: hubMode === 'payroll_estimate',
                badge: disputedPayslipSummary.count,
                onSelect: () =>
                  openPayrollEstimateWithTrigger({
                    monthYM: disputedPayslipSummary.latestMonthYM,
                    ackFilter: disputedPayslipSummary.count > 0 ? 'disputed' : 'all',
                  }),
              },
              {
                id: 'sb_payroll_config',
                label: 'Cấu hình lương',
                Icon: TASK_VISUALS.payroll_config.icon,
                iconToneClass: TASK_VISUALS.payroll_config.sidebarIconToneClass,
                toneClass: TASK_VISUALS.payroll_config.toneClass,
                active: hubMode === 'payroll_config',
                onSelect: () => setHubMode('payroll_config'),
              },
            ]
          : []),
        ...(canAccessTakeaway
          ? [
              {
                id: 'sb_tk_salary',
                label: 'Đề xuất ứng lương',
                Icon: TASK_VISUALS.tk_salary.icon,
                iconToneClass: TASK_VISUALS.tk_salary.sidebarIconToneClass,
                toneClass: TASK_VISUALS.tk_salary.toneClass,
                dataTour: 'nav-tk_salary',
                active: hubMode === 'workspace' && activeWorkspace === 'takeaway' && takeawayTab === 'tk_salary',
                badge: salaryPendingCount,
                onSelect: () =>
                  openTakeawaySalaryWithMode(salaryPendingCount > 0 ? 'pending_queue' : 'default'),
              },
            ]
          : []),
      ],
    },
    ...(canViewCatalogs
      ? [
          {
            id: 'catalog',
            label: 'Danh mục',
            Icon: TASK_GROUP_VISUALS.catalog.icon,
            items: [
              {
                id: 'sb_cat_units',
                label: 'Đơn vị',
                Icon: TASK_VISUALS.cat_units.icon,
                iconToneClass: TASK_VISUALS.cat_units.sidebarIconToneClass,
                toneClass: TASK_VISUALS.cat_units.toneClass,
                dataTour: 'nav-cat_units',
                active: hubMode === 'catalog' && catalogTab === 'units',
                onSelect: () => openCatalogTab('units'),
              },
              {
                id: 'sb_cat_shifts',
                label: 'Ca làm việc',
                Icon: TASK_VISUALS.cat_shifts.icon,
                iconToneClass: TASK_VISUALS.cat_shifts.sidebarIconToneClass,
                toneClass: TASK_VISUALS.cat_shifts.toneClass,
                dataTour: 'nav-cat_shifts',
                active: hubMode === 'catalog' && catalogTab === 'shifts',
                onSelect: () => openCatalogTab('shifts'),
              },
              {
                id: 'sb_cat_job_titles',
                label: 'Chức danh',
                Icon: TASK_VISUALS.cat_job_titles.icon,
                iconToneClass: TASK_VISUALS.cat_job_titles.sidebarIconToneClass,
                toneClass: TASK_VISUALS.cat_job_titles.toneClass,
                dataTour: 'nav-cat_job_titles',
                active: hubMode === 'catalog' && catalogTab === 'job_titles',
                onSelect: () => openCatalogTab('job_titles'),
              },
              {
                id: 'sb_cat_leave_types',
                label: 'Loại ngày nghỉ',
                Icon: TASK_VISUALS.cat_leave_types.icon,
                iconToneClass: TASK_VISUALS.cat_leave_types.sidebarIconToneClass,
                toneClass: TASK_VISUALS.cat_leave_types.toneClass,
                dataTour: 'nav-cat_leave_types',
                active: hubMode === 'catalog' && catalogTab === 'leave_types',
                onSelect: () => openCatalogTab('leave_types'),
              },
            ],
          },
        ]
      : []),
  ];

  const commandSearchItems: Array<{
    id: string;
    label: string;
    category: string;
    keywords: string;
    Icon: LucideIcon;
    toneClass?: string;
    onSelect: () => void;
  }> = [
    {
      id: 'cmd_home',
      label: 'Trang chủ Tổng quan',
      category: 'Điều hướng chính',
      keywords: 'trang chu tong quan home overview',
      Icon: Home,
      onSelect: () => setHubMode('home'),
    },
    {
      id: 'cmd_tasks',
      label: 'Danh mục tất cả tác vụ',
      category: 'Điều hướng chính',
      keywords: 'tac vu menu chuc nang',
      Icon: LayoutGrid,
      onSelect: () => setHubMode('tasks'),
    },
    ...sidebarGroups.flatMap((grp) =>
      grp.items.map((it) => ({
        id: `cmd_${it.id}`,
        label: it.label,
        category: grp.label,
        keywords: `${grp.label} ${it.label}`.toLowerCase(),
        Icon: it.Icon,
        toneClass: it.toneClass,
        onSelect: it.onSelect,
      }))
    ),
    ...(canAccessTakeaway
      ? [
          {
            id: 'cmd_tk_adjust_req',
            label: 'Đề xuất bổ sung công',
            category: 'Công việc',
            keywords: 'bo sung cong quen check in out ca phat sinh',
            Icon: TASK_VISUALS.tk_adjust_req.icon,
            toneClass: TASK_VISUALS.tk_adjust_req.toneClass,
            onSelect: () => openTakeawayAttendanceWithMode('supplemental_scheduled'),
          },
          ...(canApproveAdjustments
            ? [
                {
                  id: 'cmd_mgr_adj_queue',
                  label: 'Duyệt bổ sung công',
                  category: 'Hàng chờ phê duyệt',
                  keywords: 'duyet bo sung cong quan ly cho duyet',
                  Icon: TASK_VISUALS.mgr_adj_queue.icon,
                  toneClass: TASK_VISUALS.mgr_adj_queue.toneClass,
                  onSelect: () => openTakeawayAttendanceWithMode('adjustment_queue'),
                },
                {
                  id: 'cmd_monthly_punctuality',
                  label: 'Chuyên cần tháng (Excel / PDF)',
                  category: 'Công việc',
                  keywords: 'chuyen can thang bao cao di muon ve som excel pdf',
                  Icon: TASK_VISUALS.tk_checkin.icon,
                  toneClass: TASK_VISUALS.tk_checkin.toneClass,
                  onSelect: () => openTakeawayAttendanceWithMode('monthly_punctuality'),
                },
              ]
            : []),
          ...(canApproveSalaryAdvances
            ? [
                {
                  id: 'cmd_mgr_sal_queue',
                  label: 'Duyệt ứng lương',
                  category: 'Hàng chờ phê duyệt',
                  keywords: 'duyet ung luong cap 1 cap 2 giai ngan',
                  Icon: TASK_VISUALS.mgr_sal_queue.icon,
                  toneClass: TASK_VISUALS.mgr_sal_queue.toneClass,
                  onSelect: () => openTakeawaySalaryWithMode('pending_queue'),
                },
              ]
            : []),
        ]
      : []),
    ...(canManagePayrollConfig
      ? [
          {
            id: 'cmd_payroll_lock',
            label: 'Chốt kỳ lương & Phiếu lương chính thức',
            category: 'Lương & Tính lương',
            keywords: 'chot ky luong chinh thuc phieu luong mo khoa sai sot pdf',
            Icon: TASK_VISUALS.payroll_estimate.icon,
            toneClass: TASK_VISUALS.payroll_estimate.toneClass,
            onSelect: () =>
              openPayrollEstimateWithTrigger({
                monthYM: disputedPayslipSummary.latestMonthYM,
                ackFilter: disputedPayslipSummary.count > 0 ? 'disputed' : 'all',
              }),
          },
        ]
      : []),
    {
      id: 'cmd_notifications',
      label: 'Tin nhắn & Thông báo',
      category: 'Thông tin & Tiện ích',
      keywords: 'tin nhan chat nhom thong bao he thong chi nhanh bell notifications',
      Icon: TASK_VISUALS.notifications.icon,
      toneClass: TASK_VISUALS.notifications.toneClass,
      onSelect: openUnifiedNotifications,
    },
    {
      id: 'cmd_profile',
      label: 'Cá nhân & Giao diện thiết bị',
      category: 'Thông tin & Tiện ích',
      keywords: 'ca nhan ho so giao dien dark light profile',
      Icon: User,
      onSelect: () => setHubMode('profile'),
    },
    ...(canAccessConfigTab
      ? [
          {
            id: 'cmd_config_users',
            label: 'Nhân sự & Mã NV',
            category: 'Quản trị & Cấu hình',
            keywords: 'cau hinh admin nhan su ma nv phan quyen users',
            Icon: TASK_VISUALS.cfg_users.icon,
            toneClass: TASK_VISUALS.cfg_users.toneClass,
            onSelect: () => openConfigSection('users'),
          },
          {
            id: 'cmd_config_approvals',
            label: 'Duyệt Google & Nhật ký',
            category: 'Quản trị & Cấu hình',
            keywords: 'cau hinh duyet google nhat ky kiem toan approvals audit',
            Icon: TASK_VISUALS.cfg_approvals.icon,
            toneClass: TASK_VISUALS.cfg_approvals.toneClass,
            onSelect: () => openConfigSection('approvals'),
          },
          ...(canAccessSystemConfig
            ? [
                {
                  id: 'cmd_config_system',
                  label: 'Hệ thống & Sao lưu',
                  category: 'Quản trị & Cấu hình',
                  keywords: 'cau hinh he thong sao luu json dong bo system backup',
                  Icon: TASK_VISUALS.cfg_system.icon,
                  toneClass: TASK_VISUALS.cfg_system.toneClass,
                  onSelect: () => openConfigSection('system'),
                },
              ]
            : []),
        ]
      : []),
    {
      id: 'cmd_guide',
      label: 'Cẩm nang hướng dẫn sử dụng',
      category: 'Trợ giúp',
      keywords: 'huong dan cam nang vai tro tips help',
      Icon: TASK_VISUALS.help_guide.icon,
      toneClass: TASK_VISUALS.help_guide.toneClass,
      onSelect: () => setUserGuideOpen(true),
    },
    ...(isRealAdmin
      ? [
          {
            id: 'cmd_role_switch',
            label: 'Kiểm thử: Chuyển đổi vai trò',
            category: 'Công cụ Admin',
            keywords: 'admin doi vai tro kiem thu gia lap role switcher test',
            Icon: UserCheck,
            onSelect: () => setRoleSwitcherOpen(true),
          },
          ...(isRoleSimulationActive
            ? [
                {
                  id: 'cmd_role_reset',
                  label: 'Quay về quyền Admin gốc',
                  category: 'Công cụ Admin',
                  keywords: 'quay ve admin khoi phuc quyen reset role',
                  Icon: RotateCcw,
                  onSelect: resetRoleSimulation,
                },
              ]
            : []),
        ]
      : []),
  ];

  const normalizedCommandQuery = quickSearchQuery.trim().toLowerCase();
  const filteredCommandItems = normalizedCommandQuery
    ? commandSearchItems.filter(
        (c) =>
          c.label.toLowerCase().includes(normalizedCommandQuery) ||
          c.category.toLowerCase().includes(normalizedCommandQuery) ||
          c.keywords.includes(normalizedCommandQuery)
      )
    : commandSearchItems;

  const totalPendingSidebarBadge =
    attendancePendingCount +
    overtimePendingCount +
    salaryPendingCount +
    shiftSwapPendingCount +
    feedbackPendingCount +
    disputedPayslipSummary.count;
  const totalTasksDockBadge =
    totalPendingSidebarBadge +
    unconfirmedPayslipSummary.count +
    (canScheduleOpenings ? upcoming24hSummary.totalNotifications : 0) +
    (sessionCapabilities.canApproveGoogleLink ? joinRequests.length : 0);
  const joinBadge =
    sessionCapabilities.canApproveGoogleLink && joinRequests.length > 0
      ? joinRequests.length
      : undefined;

  return (
    <div className="min-h-[100dvh] bg-[#f6f4ef] dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col">
      {demoControls && (
        <div className="lg:sticky lg:top-0 z-40">
          <DemoSandboxBar
            demoSession={demoControls.demoSession}
            activeRole={demoControls.activeRole}
            onChangeRole={demoControls.onChangeRole}
            onResetSandbox={demoControls.onResetSandbox}
            onExitDemo={demoControls.onExitDemo}
          />
        </div>
      )}
      <div className="flex-1 min-h-0 flex">
      {/* Desktop Sidebar — Light Clean iPOS HRM Layout in HCN Warm Neutral + Orange Palette */}
      <aside
        className={`hidden lg:flex shrink-0 bg-[#fdfcfa] dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border-r border-[#e6dfd3] dark:border-zinc-800 flex-col justify-between sticky top-0 h-[100dvh] transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-60'
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Brand Lockup matching top dark bar */}
          <div
            className={`h-14 bg-zinc-950 text-white border-b border-zinc-800 flex items-center shrink-0 ${
              sidebarCollapsed ? 'justify-center px-2' : 'px-4 gap-2.5'
            }`}
          >
            <div className="w-8 h-8 rounded-full bg-transparent ring-1 ring-orange-500/40 overflow-hidden flex items-center justify-center shrink-0">
              {!bootLogoFailed ? (
                <img
                  src="/assets/aistudio/Logo_HCN_Coffee_94717708.png"
                  alt="Logo Hương Cao Nguyên Coffee"
                  referrerPolicy="no-referrer"
                  onError={() => setBootLogoFailed(true)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="w-full h-full bg-orange-600 text-white flex items-center justify-center">
                  <Store className="w-4 h-4" />
                </div>
              )}
            </div>
            {!sidebarCollapsed && (
              <span className="text-base font-bold tracking-tight text-white whitespace-nowrap truncate">
                HCN Staff
              </span>
            )}
          </div>

          {/* Scrollable Sidebar Navigation */}
          <nav
            aria-label="Điều hướng chính trên web"
            className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1"
          >
            {(
              [
                {
                  id: 'sb_top_home',
                  label: 'Trang chủ',
                  Icon: Home,
                  dataTour: 'hub-home-tab',
                  active: hubMode === 'home',
                  badge: undefined as number | undefined,
                  onClick: () => setHubMode('home'),
                },
                {
                  id: 'sb_top_tasks',
                  label: 'Danh mục tác vụ',
                  Icon: LayoutGrid,
                  dataTour: 'hub-tasks-tab',
                  active: hubMode === 'tasks',
                  badge: undefined as number | undefined,
                  onClick: () => setHubMode('tasks'),
                },
                ...(canApproveAdjustments ||
                canApproveSalaryAdvances ||
                sessionCapabilities.canManageAssignedKiosks ||
                canManagePayrollConfig
                  ? [
                      {
                        id: 'sb_top_pending',
                        label: 'Yêu cầu chờ duyệt',
                        Icon: ClipboardCheck,
                        dataTour: undefined,
                        active: false,
                        badge: totalPendingSidebarBadge,
                        onClick: () => {
                          const destination = resolveSidebarPendingRoute({
                            attendancePendingCount: attendancePendingCount + overtimePendingCount,
                            salaryPendingCount,
                            shiftSwapPendingCount,
                            feedbackPendingCount,
                            disputedPayslipCount: disputedPayslipSummary.count,
                            canAccessTakeaway,
                            canManagePayrollConfig,
                            canApproveAdjustments,
                            canApproveSalaryAdvances,
                          });
                          if (destination === 'attendance_adjustment_queue') {
                            openTakeawayAttendanceWithMode(
                              attendancePendingCount > 0 ? 'adjustment_queue' : 'overtime_queue'
                            );
                          } else if (destination === 'salary_pending_queue') {
                            openTakeawaySalaryWithMode('pending_queue');
                          } else if (destination === 'attendance_shift_swap') {
                            openTakeawayAttendanceWithMode('shift_swap');
                          } else if (destination === 'feedback_unresolved') {
                            openTakeawayFeedbackWithMode('unresolved');
                          } else if (destination === 'payroll_disputed') {
                            openPayrollEstimateWithTrigger({
                              monthYM: disputedPayslipSummary.latestMonthYM,
                              ackFilter:
                                disputedPayslipSummary.count > 0 ? 'disputed' : 'all',
                            });
                          } else {
                            setHubMode('tasks');
                          }
                        },
                      },
                    ]
                  : []),
                {
                  id: 'sb_top_notifications',
                  label: 'Tin nhắn',
                  Icon: MessagesSquare,
                  dataTour: 'nav-notifications',
                  active: activeDockItem === 'notifications',
                  badge: unreadCount,
                  badgeClassName: 'bg-red-600',
                  onClick: openUnifiedNotifications,
                },
              ] as Array<{
                id: string;
                label: string;
                Icon: LucideIcon;
                dataTour?: string;
                active: boolean;
                badge?: number;
                badgeClassName?: string;
                onClick: () => void;
              }>
            ).map((topItem) => {
              const Icon = topItem.Icon;
              return (
                <button
                  key={topItem.id}
                  type="button"
                  title={sidebarCollapsed ? topItem.label : undefined}
                  data-tour={topItem.dataTour}
                  onClick={topItem.onClick}
                  className={`w-full h-9 px-2.5 rounded-xl flex items-center text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    sidebarCollapsed ? 'justify-center' : 'justify-between'
                  } ${
                    topItem.active
                      ? 'bg-orange-50 dark:bg-orange-500/15 text-[#c2410c] dark:text-orange-300 font-semibold'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-[#f6f4ef] dark:hover:bg-zinc-800/70'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">{topItem.label}</span>}
                  </span>
                  {!sidebarCollapsed && topItem.badge !== undefined && topItem.badge > 0 && (
                    <span
                      className={`min-w-[20px] h-5 px-1.5 rounded-full ${
                        topItem.badgeClassName || 'bg-orange-600'
                      } text-white text-[11px] font-mono font-bold tabular-nums inline-flex items-center justify-center shrink-0`}
                    >
                      {topItem.badge}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="my-2 border-t border-[#eee6d9] dark:border-zinc-800" />

            {/* Expandable Module Groups (Khai Trương first!) */}
            {sidebarGroups.map((group) => {
              const GroupIcon = group.Icon;
              const isExpanded = expandedSidebarGroups[group.id] ?? true;
              const groupHasActive = group.items.some((i) => i.active);
              return (
                <div key={group.id} className="space-y-0.5">
                  <button
                    type="button"
                    data-tour={
                      group.id === 'takeaway'
                        ? 'workspace-takeaway-tab'
                        : group.id === 'opening'
                        ? 'workspace-opening-tab'
                        : undefined
                    }
                    title={sidebarCollapsed ? group.label : undefined}
                    onClick={() => {
                      if (sidebarCollapsed) {
                        setSidebarCollapsed(false);
                        setExpandedSidebarGroups((prev) => ({ ...prev, [group.id]: true }));
                      } else {
                        setExpandedSidebarGroups((prev) => ({
                          ...prev,
                          [group.id]: !(prev[group.id] ?? true),
                        }));
                      }
                    }}
                    className={`w-full h-9 px-2.5 rounded-xl flex items-center text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      sidebarCollapsed ? 'justify-center' : 'justify-between'
                    } ${
                      groupHasActive
                        ? 'text-[#c2410c] dark:text-orange-400 bg-orange-50/60 dark:bg-orange-950/20'
                        : 'text-zinc-800 dark:text-zinc-200 hover:bg-[#f6f4ef] dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <GroupIcon className="w-4 h-4 shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">{group.label}</span>}
                    </span>
                    {!sidebarCollapsed && (
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform ${
                          isExpanded ? 'rotate-0' : '-rotate-90'
                        }`}
                      />
                    )}
                  </button>

                  {!sidebarCollapsed && isExpanded && (
                    <div className="pl-3 space-y-0.5">
                      {group.items.map((item) => {
                        const ItemIcon = item.Icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            data-tour={item.dataTour}
                            onClick={item.onSelect}
                            className={`w-full h-8 px-2.5 rounded-lg flex items-center justify-between text-xs transition-colors cursor-pointer whitespace-nowrap ${
                              item.active
                                ? 'bg-orange-50 dark:bg-orange-500/15 text-[#c2410c] dark:text-orange-300 font-semibold'
                                : 'text-zinc-600 dark:text-zinc-400 hover:bg-[#f6f4ef] dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-zinc-100'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <ItemIcon
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  item.active ? '' : item.iconToneClass || ''
                                }`}
                              />
                              <span className="truncate">{item.label}</span>
                            </span>
                            {item.badge !== undefined && item.badge > 0 && (
                              <span className="text-[10px] font-mono font-bold tabular-nums px-1.5 py-0.5 rounded-full bg-orange-600 text-white shrink-0">
                                {item.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {canAccessConfigTab && (
              <>
                <div className="my-2 border-t border-[#eee6d9] dark:border-zinc-800" />
                <button
                type="button"
                title={sidebarCollapsed ? 'Cấu hình' : undefined}
                data-tour="workspace-config-tab"
                onClick={() => handleSelectWorkspace('config')}
                className={`w-full h-9 px-2.5 rounded-xl flex items-center text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  sidebarCollapsed ? 'justify-center' : 'justify-between'
                } ${
                  hubMode === 'workspace' && activeWorkspace === 'config'
                    ? 'bg-orange-50 dark:bg-orange-500/15 text-[#c2410c] dark:text-orange-300 font-semibold'
                    : 'text-zinc-700 dark:text-zinc-300 hover:bg-[#f6f4ef] dark:hover:bg-zinc-800/70'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Settings className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">Cấu hình</span>}
                </span>
                {!sidebarCollapsed && joinBadge !== undefined && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-orange-600 text-white text-[11px] font-mono font-bold tabular-nums inline-flex items-center justify-center shrink-0">
                    {joinBadge}
                  </span>
                )}
              </button>
              </>
            )}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-2.5 border-t border-[#e6dfd3] dark:border-zinc-800 space-y-2 shrink-0">
          {!sidebarCollapsed ? (
            <>
              <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 px-1">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-emerald-500' : 'bg-orange-500'}`}
                  />
                  <span>{wsConnected ? 'Thời gian thực' : 'Đang kết nối...'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => fetchSnapshot()}
                  title="Làm mới dữ liệu"
                  className="p-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>

              {isRealAdmin && (
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setRoleSwitcherOpen(true)}
                    className={`w-full px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      isRoleSimulationActive
                        ? 'bg-orange-50 dark:bg-orange-500/15 border-orange-300 dark:border-orange-500/40 text-[#c2410c] dark:text-orange-300'
                        : 'bg-[#f6f4ef] dark:bg-zinc-950/60 border-[#e6dfd3] dark:border-zinc-800 hover:border-orange-400 text-zinc-800 dark:text-zinc-200'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <UserCheck className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-[11px] font-bold truncate">
                          {isRoleSimulationActive
                            ? `Đóng vai: ${roleLabel(sessionCapabilities.role)}`
                            : 'Kiểm thử vai trò'}
                        </span>
                        <span className="block text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                          {isRoleSimulationActive
                            ? simulatedStoreSummary
                            : 'Chuyển nhanh 6 vai trò'}
                        </span>
                      </span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  </button>
                  {isRoleSimulationActive && (
                    <button
                      type="button"
                      onClick={resetRoleSimulation}
                      className="w-full h-7 px-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Quay về Admin</span>
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                data-tour="hub-profile-tab"
                onClick={() => setHubMode('profile')}
                className={`w-full px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                  hubMode === 'profile'
                    ? 'bg-orange-50 dark:bg-orange-500/15 border-orange-200 dark:border-orange-500/30'
                    : 'bg-[#f6f4ef] dark:bg-zinc-950/60 border-[#e6dfd3] dark:border-zinc-800 hover:border-orange-400'
                }`}
              >
                <UserAvatar
                  name={currentUser.internalName}
                  avatarDataUrl={currentUser.avatarDataUrl}
                  size="sm"
                  toneClassName="bg-gradient-to-br from-[#ea580c] to-[#9a3412] text-white"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {currentUser.internalName}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                    {roleLabel(sessionCapabilities.role)}
                    {currentUser.staffCode ? ` · ${currentUser.staffCode}` : ''}
                  </div>
                </div>
              </button>

              <div
                role="group"
                aria-label="Chọn giao diện hiển thị"
                className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#f6f4ef] dark:bg-zinc-950 border border-[#e6dfd3] dark:border-zinc-800"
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
                      className={`h-7 px-1 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-orange-600 text-white font-semibold'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      <Icon className="w-3 h-3 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={logout}
                className="w-full h-8 px-3 rounded-xl border border-[#e6dfd3] dark:border-zinc-700 hover:bg-[#f6f4ef] dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng xuất</span>
              </button>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 text-center pt-0.5">
                Ứng dụng đang trong quá trình thử nghiệm.{' '}
                <span aria-hidden="true">·</span>{' '}
                <span className="font-mono tabular-nums text-[10.5px] whitespace-nowrap">
                  {APP_VERSION_DISPLAY_TAG}
                </span>
              </p>
            </>
          ) : (
            <div className="flex flex-col items-center gap-1.5">
              {isRealAdmin && (
                <button
                  type="button"
                  title={
                    isRoleSimulationActive
                      ? `Đang kiểm thử: ${roleLabel(sessionCapabilities.role)} (bấm để đổi vai trò)`
                      : 'Chuyển đổi vai trò kiểm thử'
                  }
                  onClick={() => setRoleSwitcherOpen(true)}
                  className={`w-10 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
                    isRoleSimulationActive
                      ? 'bg-orange-600 text-white hover:bg-orange-700'
                      : 'text-orange-600 dark:text-orange-400 hover:bg-[#f6f4ef] dark:hover:bg-zinc-800'
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                title="Hồ sơ cá nhân"
                data-tour="hub-profile-tab"
                onClick={() => setHubMode('profile')}
                className="w-10 h-10 rounded-xl bg-[#f6f4ef] dark:bg-zinc-800 hover:bg-orange-50 dark:hover:bg-zinc-700 flex items-center justify-center cursor-pointer"
              >
                <UserAvatar
                  name={currentUser.internalName}
                  avatarDataUrl={currentUser.avatarDataUrl}
                  size="sm"
                  toneClassName="bg-gradient-to-br from-[#ea580c] to-[#9a3412] text-white"
                />
              </button>
              <button
                type="button"
                title="Đăng xuất"
                onClick={logout}
                className="w-10 h-9 rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-[#f6f4ef] dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Bar — Black Header matching Web HRM Screenshot */}
        <header className="bg-zinc-950 text-white border-b border-zinc-800 pt-safe sticky top-0 z-30">
          <div className="h-12 lg:h-14 px-2.5 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarCollapsed((v) => !v)}
                aria-label={sidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
                title={sidebarCollapsed ? 'Mở rộng menu trái' : 'Thu gọn menu trái'}
                className="hidden lg:inline-flex min-w-[36px] min-h-[36px] w-9 h-9 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 items-center justify-center cursor-pointer shrink-0"
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>

              {(hubMode === 'workspace' ||
                hubMode === 'payroll_config' ||
                hubMode === 'payroll_estimate' ||
                hubMode === 'my_salary' ||
                hubMode === 'unified_schedule' ||
                hubMode === 'checklist_audit' ||
                hubMode === 'catalog') && (
                <button
                  type="button"
                  onClick={() => setHubMode('tasks')}
                  aria-label="Quay lại Tác vụ"
                  className="lg:hidden min-w-[36px] min-h-[36px] w-9 h-9 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 inline-flex items-center justify-center cursor-pointer touch-manipulation shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <div className="lg:hidden w-7 h-7 rounded-full bg-transparent ring-1 ring-orange-500/40 overflow-hidden flex items-center justify-center shrink-0">
                {!bootLogoFailed ? (
                  <img
                    src="/assets/aistudio/Logo_HCN_Coffee_94717708.png"
                    alt="Logo Hương Cao Nguyên Coffee"
                    referrerPolicy="no-referrer"
                    onError={() => setBootLogoFailed(true)}
                    className="w-full h-full object-contain"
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
                <h1 className="text-[13px] sm:text-sm lg:text-base font-bold tracking-tight text-white dark:text-zinc-100 truncate">
                  <span className="lg:hidden inline-flex items-baseline gap-1.5 leading-tight">
                    <span className="whitespace-nowrap truncate">{brandTitle}</span>
                    {hubMode === 'home' && (
                      <span className="text-[9.5px] font-mono font-normal text-zinc-400/85 tabular-nums select-none whitespace-nowrap">
                        {APP_VERSION_DISPLAY_TAG}
                      </span>
                    )}
                  </span>
                  <span className="hidden lg:inline">{pageTitle}</span>
                </h1>
              </div>
            </div>

            {/* Centered Quick Feature Search Bar (Ctrl+K) */}
            <div className="hidden lg:flex flex-1 max-w-md mx-4">
              <button
                type="button"
                onClick={() => {
                  setQuickSearchQuery('');
                  setQuickSearchOpen(true);
                }}
                aria-label="Tìm kiếm nhanh chức năng (Ctrl+K)"
                className="w-full h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-zinc-200 text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Search className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Tìm kiếm chức năng</span>
                </span>
                <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 font-mono text-[10px] shrink-0">
                  Ctrl + K
                </kbd>
              </button>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <PWAInstallButton variant="mobile-header" />

              {hubMode === 'workspace' &&
                activeWorkspace === 'opening' &&
                (activeTab === 'schedule' || activeTab === 'map') &&
                canAccessOpening &&
                canScheduleOpenings && (
                  <button
                    type="button"
                    data-tour="create-opening-btn"
                    onClick={() => {
                      setEditingOpening(null);
                      setFormOpen(true);
                    }}
                    className="min-h-[38px] h-9 px-2.5 sm:px-3.5 bg-orange-600 hover:bg-orange-700 text-white text-[11px] sm:text-xs font-semibold rounded-xl inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap cursor-pointer transition-colors touch-manipulation"
                  >
                    <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    <span className="sm:hidden">Tạo lịch</span>
                    <span className="hidden sm:inline">Tạo lịch khai trương</span>
                  </button>
                )}

              {isRealAdmin && (
                <button
                  type="button"
                  onClick={() => setRoleSwitcherOpen(true)}
                  aria-label="Chuyển đổi vai trò kiểm thử"
                  title="Chuyển đổi vai trò kiểm thử (dành cho Admin)"
                  className={`min-h-[38px] h-9 px-2.5 lg:px-3 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer touch-manipulation shrink-0 whitespace-nowrap transition-colors ${
                    isRoleSimulationActive
                      ? 'border-orange-500 bg-orange-600/20 text-orange-300 hover:bg-orange-600/30'
                      : 'border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white'
                  }`}
                >
                  <UserCheck className="w-4 h-4 text-orange-400 shrink-0" />
                  <span className="hidden sm:inline">
                    {isRoleSimulationActive
                      ? roleLabel(sessionCapabilities.role)
                      : 'Đổi vai trò'}
                  </span>
                </button>
              )}

              <button
                type="button"
                data-tour="help-guide-btn"
                onClick={() => setUserGuideOpen(true)}
                aria-label="Mở Cẩm nang hướng dẫn sử dụng"
                title="Cẩm nang hướng dẫn sử dụng theo vai trò"
                className="min-h-[38px] h-9 px-2.5 lg:px-3 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center gap-1.5 text-zinc-200 hover:text-white text-xs font-semibold cursor-pointer touch-manipulation shrink-0 whitespace-nowrap"
              >
                <TASK_VISUALS.help_guide.icon className="w-4 h-4 text-orange-400 shrink-0" />
                <span className="hidden lg:inline">Hướng dẫn</span>
              </button>

              <button
                type="button"
                onClick={openUnifiedNotifications}
                aria-label="Mở tin nhắn"
                title="Tin nhắn"
                className="hidden lg:inline-flex relative w-9 h-9 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 items-center justify-center text-zinc-200 hover:text-white cursor-pointer shrink-0"
              >
                <MessagesSquare className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-mono font-bold tabular-nums flex items-center justify-center">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setHubMode('profile')}
                aria-label="Mở hồ sơ cá nhân"
                title={currentUser.internalName}
                className="hidden lg:inline-flex w-9 h-9 rounded-full items-center justify-center ring-1 ring-white/20 cursor-pointer shrink-0 overflow-hidden"
              >
                <UserAvatar
                  name={currentUser.internalName}
                  avatarDataUrl={currentUser.avatarDataUrl}
                  size="md"
                  toneClassName="bg-gradient-to-br from-[#ea580c] to-[#9a3412] text-white"
                  className="border-0"
                />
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
                    className="lg:hidden min-w-[38px] min-h-[38px] w-9 h-9 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-200 cursor-pointer touch-manipulation shrink-0"
                  >
                    <ThemeIcon className="w-4 h-4 text-orange-400" />
                  </button>
                );
              })()}
            </div>
          </div>
        </header>

        {isRealAdmin && isRoleSimulationActive && (
          <div
            role="status"
            aria-label="Thanh cảnh báo chế độ kiểm thử vai trò"
            className="bg-gradient-to-r from-[#ea580c] to-[#c2410c] text-white border-b border-orange-800/60 px-3 sm:px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 shadow-sm"
          >
            <div className="flex items-center gap-2 min-w-0 text-xs">
              <ShieldAlert className="w-4 h-4 shrink-0 text-orange-100" />
              <div className="min-w-0">
                <span className="font-semibold">Đang kiểm thử vai trò: </span>
                <span className="font-extrabold underline decoration-white/60 underline-offset-2">
                  {roleLabel(sessionCapabilities.role)}
                </span>
                {simulatedStoreSummary && (
                  <span className="text-orange-100"> · {simulatedStoreSummary}</span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              <button
                type="button"
                onClick={() => setRoleSwitcherOpen(true)}
                className="min-h-[32px] px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              >
                Đổi vai trò
              </button>
              <button
                type="button"
                onClick={resetRoleSimulation}
                className="min-h-[32px] px-3 rounded-lg bg-white hover:bg-orange-50 text-[#c2410c] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shadow-xs"
              >
                <RotateCcw className="w-3 h-3 shrink-0" />
                <span>Quay về Admin</span>
              </button>
            </div>
          </div>
        )}

        {/* Viewport Content */}
        <main className="flex-1 p-3.5 sm:p-4 lg:p-6 pb-24 lg:pb-8 max-w-[1600px] w-full mx-auto space-y-4">
          <ErrorBoundary
            key={`${hubMode}:${activeWorkspace}:${activeTab}:${takeawayTab}:${catalogTab}`}
            scope="section"
            onNavigateHome={() => setHubMode('home')}
          >
          {!isDemoMode &&
            !pushBannerDismissed &&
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
                        ? 'Nhấn Chia sẻ → Thêm vào Màn hình chính, sau đó bật thông báo trong mục Tin nhắn -> Tin nhắn vận hành.'
                        : 'Nhận thông báo lịch mới và nhắc lịch lúc 18:00 ngay cả khi đóng app.'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                  {pushState.isIOSNeedsInstall ? (
                    <button
                      type="button"
                      onClick={openUnifiedNotifications}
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

          {hubMode === 'home' && (
            <Suspense fallback={<TakeawayTabSkeleton />}>
              <StaffAttendanceHub
                currentUser={currentUser}
                sessionRole={sessionCapabilities.role}
                assignedStoreIds={sessionCapabilities.assignedStoreIds || []}
                assignedKioskIds={sessionCapabilities.assignedKioskIds}
                canAccessTakeaway={canAccessTakeaway}
                canAccessOpening={canAccessOpening}
                canApproveAdjustments={canApproveAdjustments}
                canApproveSalaryAdvances={canApproveSalaryAdvances}
                stores={stores}
                kiosks={unifiedWorkLocations}
                shifts={kioskShifts}
                attendances={kioskAttendances}
                kioskChecklistTemplates={kioskChecklistTemplates}
                kioskShiftSwaps={kioskShiftSwaps}
                adjustmentRequests={attendanceAdjustmentRequests}
                overtimeRequests={overtimeRequests}
                salaryAdvanceRequests={salaryAdvanceRequests}
                openings={snapshot.openings}
                assignments={snapshot.assignments}
                openingAttendances={openingAttendances}
                dayOffs={snapshot.dayOffs}
                users={snapshot.users}
                unreadNotificationsCount={unreadCount}
                feedbackPendingCount={feedbackPendingCount}
                unconfirmedPayslipCount={unconfirmedPayslipSummary.count}
                disputedPayslipCount={disputedPayslipSummary.count}
                onCheckIn={checkInKioskShift}
                onCheckOut={checkOutKioskShift}
                onCheckInOpeningAssignment={checkInOpeningAssignment}
                onCheckOutOpeningAssignment={checkOutOpeningAssignment}
                onReviewAdjustment={reviewAttendanceAdjustment}
                onReviewAdvance={reviewSalaryAdvance}
                onOpenTakeawayAttendance={(mode) => openTakeawayAttendanceWithMode(mode)}
                onOpenTakeawaySalary={(mode) => openTakeawaySalaryWithMode(mode)}
                onOpenTakeawayKiosks={() => {
                  setHubMode('workspace');
                  setActiveWorkspace('takeaway');
                  setTakeawayTab('tk_kiosks');
                }}
                onOpenShiftAvailability={() => {
                  setHubMode('workspace');
                  setActiveWorkspace('takeaway');
                  setTakeawayTab('tk_availability');
                }}
                onOpenTakeawayFeedback={(mode) => openTakeawayFeedbackWithMode(mode)}
                onOpenOpeningSchedule={() => {
                  setHubMode('workspace');
                  setActiveWorkspace('opening');
                  setActiveTab('schedule');
                }}
                onOpenOpeningMap={() => {
                  setHubMode('workspace');
                  setActiveWorkspace('opening');
                  setActiveTab('map');
                }}
                onOpenOpeningDayOff={() => handleOpenDayOff()}
                onOpenPayrollConfig={
                  canManagePayrollConfig ? () => setHubMode('payroll_config') : undefined
                }
                onOpenPayrollEstimate={
                  canManagePayrollConfig
                    ? (storeFilter, opts) =>
                        openPayrollEstimateWithTrigger({
                          storeFilter: storeFilter || 'all',
                          monthYM:
                            opts?.ackFilter === 'disputed'
                              ? disputedPayslipSummary.latestMonthYM
                              : undefined,
                          ackFilter: opts?.ackFilter || 'all',
                        })
                    : undefined
                }
                onOpenMySalary={(opts) =>
                  openMySalaryWithTrigger({
                    monthYM: opts?.focusOfficial
                      ? unconfirmedPayslipSummary.latestMonthYM
                      : undefined,
                    focusOfficial: opts?.focusOfficial,
                  })
                }
                onRefreshData={() => fetchSnapshot()}
                payrollStandardDays={payrollStandardDays}
                staffPayrollRates={staffPayrollRates}
                payrollEntries={payrollEntries}
                payrollPeriods={payrollPeriods}
                onOpenNotifications={openUnifiedNotifications}
                onOpenTasks={() => setHubMode('tasks')}
                onOpenUnifiedSchedule={
                  canAccessOpening || canAccessTakeaway
                    ? () => setHubMode('unified_schedule')
                    : undefined
                }
                onOpenChecklistAudit={
                  canAccessTakeaway ? () => setHubMode('checklist_audit') : undefined
                }
                checklistAlertCount={checklistAlertCount}
              />
            </Suspense>
          )}

          {hubMode === 'tasks' && (
            <Suspense fallback={<TakeawayTabSkeleton />}>
              <TasksDirectoryView
                canAccessOpening={canAccessOpening}
                canAccessTakeaway={canAccessTakeaway}
                canAccessConfigTab={canAccessConfigTab}
                canViewCatalogs={canViewCatalogs}
                canAccessSystemConfig={canAccessSystemConfig}
                canScheduleOpenings={canScheduleOpenings}
                canApproveAdjustments={canApproveAdjustments}
                canApproveSalaryAdvances={canApproveSalaryAdvances}
                canManagePayrollConfig={canManagePayrollConfig}
                attendancePendingCount={attendancePendingCount + overtimePendingCount}
                shiftSwapPendingCount={shiftSwapPendingCount}
                salaryPendingCount={salaryPendingCount}
                feedbackPendingCount={feedbackPendingCount}
                unconfirmedPayslipCount={unconfirmedPayslipSummary.count}
                disputedPayslipCount={disputedPayslipSummary.count}
                unreadNotificationsCount={unreadCount}
                joinRequestsCount={sessionCapabilities.canApproveGoogleLink ? joinRequests.length : 0}
                upcoming24hPendingCount={upcoming24hSummary.totalNotifications}
                checklistAlertCount={checklistAlertCount}
                onOpenUnifiedSchedule={
                  canAccessOpening || canAccessTakeaway
                    ? () => setHubMode('unified_schedule')
                    : undefined
                }
                onOpenChecklistAudit={
                  canAccessTakeaway ? () => setHubMode('checklist_audit') : undefined
                }
                onOpenTakeawayAttendance={(mode) => openTakeawayAttendanceWithMode(mode)}
                onOpenTakeawaySalary={(mode) => openTakeawaySalaryWithMode(mode)}
                onOpenTakeawayKiosks={() => {
                  setHubMode('workspace');
                  setActiveWorkspace('takeaway');
                  setTakeawayTab('tk_kiosks');
                }}
                onOpenShiftAvailability={() => {
                  setHubMode('workspace');
                  setActiveWorkspace('takeaway');
                  setTakeawayTab('tk_availability');
                }}
                onOpenTakeawayMap={() => {
                  setHubMode('workspace');
                  setActiveWorkspace('takeaway');
                  setTakeawayTab('tk_map');
                }}
                onOpenTakeawayFeedback={(mode) => openTakeawayFeedbackWithMode(mode)}
                onOpenOpeningSchedule={() => {
                  setHubMode('workspace');
                  setActiveWorkspace('opening');
                  setActiveTab('schedule');
                }}
                onOpenOpeningMap={() => {
                  setHubMode('workspace');
                  setActiveWorkspace('opening');
                  setActiveTab('map');
                }}
                onOpenCreateOpening={() => {
                  if (!canAccessOpening || !canScheduleOpenings) return;
                  handleOpenCreate();
                }}
                onOpenDayOff={() => handleOpenDayOff()}
                onOpenRemind24h={() => {
                  if (!canAccessOpening || !canScheduleOpenings) return;
                  setRemind24hOpen(true);
                }}
                onOpenNotifications={openUnifiedNotifications}
                onOpenCatalog={(tab) => openCatalogTab(tab)}
                onOpenConfig={(section) => openConfigSection(section)}
                onOpenPayrollConfig={() => {
                  if (!canManagePayrollConfig) return;
                  setHubMode('payroll_config');
                }}
                onOpenPayrollEstimate={(opts) => {
                  if (!canManagePayrollConfig) return;
                  openPayrollEstimateWithTrigger({
                    storeFilter: 'all',
                    monthYM:
                      opts?.ackFilter === 'disputed'
                        ? disputedPayslipSummary.latestMonthYM
                        : undefined,
                    ackFilter: opts?.ackFilter || 'all',
                  });
                }}
                onOpenMySalary={(opts) =>
                  openMySalaryWithTrigger({
                    monthYM: opts?.focusOfficial
                      ? unconfirmedPayslipSummary.latestMonthYM
                      : undefined,
                    focusOfficial: opts?.focusOfficial,
                  })
                }
                onOpenUserGuide={() => setUserGuideOpen(true)}
                onBackHome={() => setHubMode('home')}
              />
            </Suspense>
          )}

          {hubMode === 'payroll_config' && canManagePayrollConfig && (
            <Suspense fallback={<ConfigTabSkeleton />}>
              <PayrollConfigView
                currentUser={currentUser}
                sessionRole={sessionCapabilities.role}
                assignedStoreIds={sessionCapabilities.assignedStoreIds || []}
                assignedKioskIds={sessionCapabilities.assignedKioskIds}
                stores={stores}
                kiosks={unifiedWorkLocations}
                users={snapshot.users}
                shiftCatalogs={shiftCatalogs}
                standardDaysConfigs={payrollStandardDays}
                staffPayrollRates={staffPayrollRates}
                payrollEntries={payrollEntries}
                payrollPeriods={payrollPeriods}
                onSaveStandardDays={savePayrollStandardDays}
                onSaveStaffRate={saveStaffPayrollRate}
                onSavePayrollEntry={savePayrollEntry}
                onDeletePayrollEntry={deletePayrollEntry}
                onOpenPayrollEstimate={() =>
                  openPayrollEstimateWithTrigger({
                    storeFilter: 'all',
                    monthYM: disputedPayslipSummary.latestMonthYM,
                    ackFilter: disputedPayslipSummary.count > 0 ? 'disputed' : 'all',
                  })
                }
                onBack={() => setHubMode('tasks')}
              />
            </Suspense>
          )}

          {hubMode === 'payroll_estimate' && canManagePayrollConfig && (
            <Suspense fallback={<ConfigTabSkeleton />}>
              <EstimatedPayrollView
                currentUser={currentUser}
                sessionRole={sessionCapabilities.role}
                assignedStoreIds={sessionCapabilities.assignedStoreIds || []}
                assignedKioskIds={sessionCapabilities.assignedKioskIds}
                stores={stores}
                kiosks={unifiedWorkLocations}
                users={snapshot.users}
                shifts={kioskShifts}
                attendances={kioskAttendances}
                overtimeRequests={overtimeRequests}
                openings={snapshot.openings}
                assignments={snapshot.assignments}
                openingAttendances={openingAttendances}
                standardDaysConfigs={payrollStandardDays}
                staffPayrollRates={staffPayrollRates}
                payrollEntries={payrollEntries}
                salaryAdvanceRequests={salaryAdvanceRequests}
                payrollPeriods={payrollPeriods}
                officialPayslips={officialPayslips}
                initialStoreFilter={payrollEstimateStoreFilter}
                initialTrigger={payrollEstimateTrigger}
                isFullHistoryLoaded={isFullHistoryLoaded}
                historyCutoffYMD={historyCutoffYMD}
                onEnsureHistoryForDate={ensureHistoryForDate}
                onLoadFullHistory={loadFullHistory}
                onClosePayrollPeriod={closePayrollPeriod}
                onReopenPayrollPeriod={reopenPayrollPeriod}
                onResolveOfficialPayslipDispute={resolveOfficialPayslipDispute}
                onOpenPayrollConfig={() => setHubMode('payroll_config')}
                onBack={() => setHubMode('home')}
              />
            </Suspense>
          )}

          {hubMode === 'my_salary' && (
            <Suspense fallback={<ConfigTabSkeleton />}>
              <MySalaryView
                currentUser={currentUser}
                stores={stores}
                kiosks={unifiedWorkLocations}
                shifts={kioskShifts}
                attendances={kioskAttendances}
                overtimeRequests={overtimeRequests}
                openings={snapshot.openings}
                assignments={snapshot.assignments}
                openingAttendances={openingAttendances}
                standardDaysConfigs={payrollStandardDays}
                staffPayrollRates={staffPayrollRates}
                payrollEntries={payrollEntries}
                salaryAdvanceRequests={salaryAdvanceRequests}
                payrollPeriods={payrollPeriods}
                officialPayslips={officialPayslips}
                initialTrigger={mySalaryTrigger}
                onAcknowledgeOfficialPayslip={acknowledgeOfficialPayslip}
                onOpenSalaryAdvances={
                  canAccessTakeaway ? () => openTakeawaySalaryWithMode('default') : undefined
                }
                onBack={() => setHubMode('tasks')}
              />
            </Suspense>
          )}

          {hubMode === 'unified_schedule' && (canAccessOpening || canAccessTakeaway) && (
            <Suspense fallback={<TakeawayTabSkeleton />}>
              <UnifiedScheduleView
                currentUser={currentUser}
                sessionRole={sessionCapabilities.role}
                canAccessOpening={canAccessOpening}
                canAccessTakeaway={canAccessTakeaway}
                assignedStoreIds={sessionCapabilities.assignedStoreIds || []}
                assignedKioskIds={sessionCapabilities.assignedKioskIds}
                stores={stores}
                kiosks={unifiedWorkLocations}
                openings={snapshot.openings}
                assignments={snapshot.assignments}
                dayOffs={snapshot.dayOffs}
                shifts={kioskShifts}
                attendances={kioskAttendances}
                openingAttendances={openingAttendances}
                users={snapshot.users}
                onOpenOpeningSchedule={
                  canAccessOpening
                    ? () => {
                        setHubMode('workspace');
                        setActiveWorkspace('opening');
                        setActiveTab('schedule');
                      }
                    : undefined
                }
                onOpenTakeawayAttendance={
                  canAccessTakeaway ? () => openTakeawayAttendanceWithMode('default') : undefined
                }
                onOpenOpeningDayOff={canAccessOpening ? handleOpenDayOff : undefined}
                onBack={() => setHubMode('tasks')}
              />
            </Suspense>
          )}

          {hubMode === 'checklist_audit' && canAccessTakeaway && (
            <Suspense fallback={<TakeawayTabSkeleton />}>
              <ChecklistAuditView
                currentUser={currentUser}
                sessionRole={sessionCapabilities.role}
                canManageAssignedKiosks={sessionCapabilities.canManageAssignedKiosks}
                assignedStoreIds={sessionCapabilities.assignedStoreIds || []}
                assignedKioskIds={sessionCapabilities.assignedKioskIds}
                stores={stores}
                kiosks={unifiedWorkLocations}
                shifts={kioskShifts}
                attendances={kioskAttendances}
                submissions={kioskChecklistSubmissions}
                templates={kioskChecklistTemplates}
                feedbacks={kioskFeedbacks}
                users={snapshot.users}
                onSaveChecklistTemplate={
                  sessionCapabilities.canManageAssignedKiosks ? saveKioskChecklistTemplate : undefined
                }
                onOpenFeedbackUnresolved={(kioskId) =>
                  openTakeawayFeedbackWithMode('unresolved', kioskId ? { kioskId } : undefined)
                }
                onBack={() => setHubMode('tasks')}
              />
            </Suspense>
          )}

          {hubMode === 'catalog' && canViewCatalogs && (
            <Suspense fallback={<ConfigTabSkeleton />}>
              <CatalogWorkspaceView
                activeSubTab={catalogTab}
                onChangeSubTab={setCatalogTab}
                canManageCatalogs={canManageCatalogs}
                stores={stores}
                kiosks={takeawayKiosks}
                users={adminUsers.length > 0 ? adminUsers : snapshot.users}
                shiftCatalogs={shiftCatalogs}
                jobTitles={jobTitles}
                leaveTypes={leaveTypes}
                kioskChecklistTemplates={kioskChecklistTemplates}
                apiFetch={apiFetch}
                onCreateStore={createStore}
                onUpdateStore={updateStore}
                onToggleStoreActive={toggleStoreActive}
                onDeleteStore={deleteStore}
                onCreateKiosk={createKiosk}
                onUpdateKiosk={updateKiosk}
                onToggleKioskActive={toggleKioskActive}
                onSaveChecklistTemplate={saveKioskChecklistTemplate}
                onCreateShiftCatalog={createShiftCatalog}
                onUpdateShiftCatalog={updateShiftCatalog}
                onToggleShiftCatalogActive={toggleShiftCatalogActive}
                onDeleteShiftCatalog={deleteShiftCatalog}
                onCreateJobTitle={createJobTitle}
                onUpdateJobTitle={updateJobTitle}
                onToggleJobTitleActive={toggleJobTitleActive}
                onDeleteJobTitle={deleteJobTitle}
                onCreateLeaveType={createLeaveType}
                onUpdateLeaveType={updateLeaveType}
                onToggleLeaveTypeActive={toggleLeaveTypeActive}
                onDeleteLeaveType={deleteLeaveType}
              />
            </Suspense>
          )}

          {hubMode === 'profile' && (
            <Suspense fallback={<ConfigTabSkeleton />}>
              <AccountProfileView
                currentUser={currentUser}
                sessionRole={sessionCapabilities.role}
                stores={stores}
                allowedWorkspaces={allowedWorkspaces}
                defaultWorkspace={sessionCapabilities.defaultWorkspace}
                themePreference={themePreference}
                onChangeTheme={setThemePreference}
                onUpdateSelfDefaultWorkspace={updateSelfDefaultWorkspace}
                onUpdateSelfProfile={updateSelfProfile}
                onReplayOnboardingTips={handleReplayOnboardingTips}
                onRefreshData={() => void fetchSnapshot()}
                onLogout={logout}
              />
            </Suspense>
          )}

          {hubMode === 'workspace' &&
            activeWorkspace === 'opening' &&
            canAccessOpening &&
            activeTab === 'schedule' && (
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

          {hubMode === 'workspace' &&
            activeWorkspace === 'opening' &&
            canAccessOpening &&
            activeTab === 'map' && (
              <Suspense fallback={<MapTabSkeleton />}>
                <LocationMapView
                  openings={snapshot.openings}
                  assignments={snapshot.assignments}
                  onSelectOpening={handleSelectOpening}
                />
              </Suspense>
            )}

          {hubMode === 'workspace' &&
            activeWorkspace === 'takeaway' &&
            canAccessTakeaway &&
            takeawayTab === 'tk_attendance' && (
              <Suspense fallback={<TakeawayTabSkeleton />}>
                <TakeawayAttendanceView
                  currentUser={currentUser}
                  canManageAssignedKiosks={sessionCapabilities.canManageAssignedKiosks}
                  canApproveAdjustments={canApproveAdjustments}
                  sessionRole={sessionCapabilities.role}
                  assignedKioskIds={sessionCapabilities.assignedKioskIds}
                  assignedStoreIds={sessionCapabilities.assignedStoreIds || []}
                  stores={stores}
                  kiosks={unifiedWorkLocations}
                  shifts={kioskShifts}
                  attendances={kioskAttendances}
                  openings={snapshot.openings}
                  assignments={snapshot.assignments}
                  openingAttendances={openingAttendances}
                  adjustmentRequests={attendanceAdjustmentRequests}
                  overtimeRequests={overtimeRequests}
                  kioskShiftSwaps={kioskShiftSwaps}
                  kioskChecklistTemplates={kioskChecklistTemplates}
                  kioskChecklistSubmissions={kioskChecklistSubmissions}
                  payrollPeriods={payrollPeriods}
                  users={snapshot.users}
                  salaryPendingCount={salaryPendingCount}
                  isFullHistoryLoaded={isFullHistoryLoaded}
                  historyCutoffYMD={historyCutoffYMD}
                  onEnsureHistoryForDate={ensureHistoryForDate}
                  onLoadFullHistory={loadFullHistory}
                  onOpenSalaryAdvances={() => openTakeawaySalaryWithMode('default')}
                  onCheckIn={checkInKioskShift}
                  onCheckOut={checkOutKioskShift}
                  onCreateManualAttendance={createManualKioskAttendance}
                  onUpdateManualAttendance={updateManualKioskAttendance}
                  onDeleteManualAttendance={deleteManualKioskAttendance}
                  onSubmitAdjustment={submitAttendanceAdjustment}
                  onReviewAdjustment={reviewAttendanceAdjustment}
                  onCancelAdjustment={cancelAttendanceAdjustment}
                  onSubmitOvertimeRequest={submitOvertimeRequest}
                  onReviewOvertimeRequest={reviewOvertimeRequest}
                  onCancelOvertimeRequest={cancelOvertimeRequest}
                  onCreateShiftSwap={createKioskShiftSwap}
                  onRespondShiftSwap={respondKioskShiftSwap}
                  onCancelShiftSwap={cancelKioskShiftSwap}
                  onReviewShiftSwap={reviewKioskShiftSwap}
                  onOpenScheduleModal={() => setTakeawayTab('tk_kiosks')}
                  initialAdjustmentTrigger={attendanceTrigger}
                />
              </Suspense>
            )}

          {hubMode === 'workspace' &&
            activeWorkspace === 'takeaway' &&
            canAccessTakeaway &&
            takeawayTab === 'tk_salary' && (
              <Suspense fallback={<TakeawayTabSkeleton />}>
                <TakeawaySalaryAdvanceView
                  currentUser={currentUser}
                  sessionRole={sessionCapabilities.role}
                  assignedStoreIds={sessionCapabilities.assignedStoreIds || []}
                  assignedKioskIds={sessionCapabilities.assignedKioskIds}
                  stores={stores}
                  kiosks={unifiedWorkLocations}
                  requests={salaryAdvanceRequests}
                  payrollPeriods={payrollPeriods}
                  canApprove={canApproveSalaryAdvances}
                  attendancePendingCount={attendancePendingCount + overtimePendingCount}
                  initialTrigger={salaryTrigger}
                  onOpenAttendance={() =>
                    openTakeawayAttendanceWithMode(
                      attendancePendingCount > 0
                        ? 'adjustment_queue'
                        : overtimePendingCount > 0
                        ? 'overtime_queue'
                        : 'default'
                    )
                  }
                  onSubmitAdvance={submitSalaryAdvance}
                  onReviewAdvance={reviewSalaryAdvance}
                  onMarkDisbursed={markSalaryAdvanceDisbursed}
                  onCancelAdvance={cancelSalaryAdvance}
                />
              </Suspense>
            )}

          {hubMode === 'workspace' &&
            activeWorkspace === 'takeaway' &&
            canAccessTakeaway &&
            takeawayTab === 'tk_kiosks' && (
              <Suspense fallback={<TakeawayTabSkeleton />}>
                <TakeawayKiosksView
                  currentUser={currentUser}
                  sessionCapabilities={sessionCapabilities}
                  stores={stores}
                  kiosks={unifiedWorkLocations}
                  shifts={kioskShifts}
                  shiftCatalogs={shiftCatalogs}
                  shiftAvailabilities={shiftAvailabilities}
                  canViewCatalogs={canViewCatalogs}
                  onOpenUnitsCatalog={() => openCatalogTab('units')}
                  onOpenShiftAvailability={() => {
                    setHubMode('workspace');
                    setActiveWorkspace('takeaway');
                    setTakeawayTab('tk_availability');
                  }}
                  onRotateLocationQrConfig={rotateLocationQrConfig}
                  kioskChecklistTemplates={kioskChecklistTemplates}
                  payrollPeriods={payrollPeriods}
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
                  onSaveChecklistTemplate={saveKioskChecklistTemplate}
                  onOpenChecklistAudit={() => setHubMode('checklist_audit')}
                  onCreateShifts={createKioskShifts}
                  onCloneWeeklyShifts={cloneWeeklyKioskShifts}
                  onDeleteShift={deleteKioskShift}
                  onCreateStore={createStore}
                  onUpdateStore={updateStore}
                  onToggleStoreActive={toggleStoreActive}
                  onDeleteStore={deleteStore}
                />
              </Suspense>
            )}

          {hubMode === 'workspace' &&
            activeWorkspace === 'takeaway' &&
            canAccessTakeaway &&
            takeawayTab === 'tk_availability' && (
              <Suspense fallback={<TakeawayTabSkeleton />}>
                <ShiftAvailabilityView
                  currentUser={currentUser}
                  sessionCapabilities={sessionCapabilities}
                  locations={unifiedWorkLocations}
                  shiftAvailabilities={shiftAvailabilities}
                  shifts={kioskShifts}
                  dayOffs={snapshot.dayOffs}
                  users={snapshot.users}
                  onSaveShiftAvailability={saveShiftAvailability}
                  onOpenShiftSchedule={() => {
                    setHubMode('workspace');
                    setActiveWorkspace('takeaway');
                    setTakeawayTab('tk_kiosks');
                  }}
                />
              </Suspense>
            )}

          {hubMode === 'workspace' &&
            activeWorkspace === 'takeaway' &&
            canAccessTakeaway &&
            takeawayTab === 'tk_map' && (
              <Suspense fallback={<MapTabSkeleton />}>
                <TakeawayMapView
                  stores={stores}
                  kiosks={filterScopedKiosks(
                    takeawayKiosks,
                    sessionCapabilities.role,
                    sessionCapabilities.assignedKioskIds,
                    sessionCapabilities.assignedStoreIds
                  )}
                  shifts={kioskShifts}
                  users={snapshot.users}
                  canManageKiosks={sessionCapabilities.canManageAssignedKiosks}
                  canViewCatalogs={canViewCatalogs}
                  onOpenKiosksTab={() => setTakeawayTab('tk_kiosks')}
                  onOpenUnitsCatalog={() => openCatalogTab('units')}
                />
              </Suspense>
            )}

          {hubMode === 'workspace' &&
            activeWorkspace === 'takeaway' &&
            canAccessTakeaway &&
            takeawayTab === 'tk_feedback' && (
              <Suspense fallback={<TakeawayTabSkeleton />}>
                <TakeawayFeedbackView
                  sessionCapabilities={sessionCapabilities}
                  kiosks={filterScopedKiosks(
                    unifiedWorkLocations,
                    sessionCapabilities.role,
                    sessionCapabilities.assignedKioskIds,
                    sessionCapabilities.assignedStoreIds
                  )}
                  feedbacks={kioskFeedbacks}
                  users={snapshot.users}
                  initialTrigger={feedbackTrigger}
                  onCreateFeedback={createKioskFeedback}
                  onUpdateFeedbackStatus={updateKioskFeedbackStatus}
                />
              </Suspense>
            )}

          {hubMode === 'workspace' &&
            ((activeWorkspace === 'opening' && canAccessOpening && activeTab === 'notifications') ||
              (activeWorkspace === 'takeaway' &&
                canAccessTakeaway &&
                takeawayTab === 'notifications')) && (
              <Suspense fallback={<NotificationsTabSkeleton />}>
                <MessagesHubView
                  currentUser={currentUser}
                  currentUid={firebaseUser?.uid || currentUser.linkedUid || ''}
                  actorRole={sessionCapabilities.role}
                  actorAssignedStoreIds={sessionCapabilities.assignedStoreIds || []}
                  actorAssignedKioskIds={sessionCapabilities.assignedKioskIds || []}
                  notifications={snapshot.notifications}
                  notificationsHasMore={notificationsHasMore}
                  notificationsLoadingMore={notificationsLoadingMore}
                  onLoadMoreNotifications={loadMoreNotifications}
                  openings={snapshot.openings}
                  assignments={snapshot.assignments}
                  stores={stores}
                  kiosks={unifiedWorkLocations}
                  pushState={pushState}
                  chatUsers={chatUsers}
                  chatConversations={chatConversations}
                  chatMessages={chatMessages}
                  chatMessagesHasMore={chatMessagesHasMore}
                  chatMessagesLoadingMore={chatMessagesLoadingMore}
                  onLoadOlderChatMessages={loadOlderChatMessages}
                  chatBroadcasts={chatBroadcasts}
                  userChatStates={userChatStates}
                  activeChatConversationId={activeChatConversationId}
                  onSetActiveChatConversationId={setActiveChatConversationId}
                  externalSelectionRequest={externalMessageSelection}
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
                  onOpenTakeawayRoute={
                    canAccessTakeaway ? openNotificationTakeawayRoute : undefined
                  }
                  onOpenMySalary={(opts) => openMySalaryWithTrigger(opts)}
                  onOpenPayrollEstimate={
                    canManagePayrollConfig
                      ? (opts) =>
                          openPayrollEstimateWithTrigger({
                            storeFilter: 'all',
                            monthYM: opts?.monthYM,
                            ackFilter: opts?.ackFilter || 'all',
                          })
                      : undefined
                  }
                  onTestSoundAndPopup={handleTestSoundAndPopup}
                  onOpenOrCreateDirectConversation={openOrCreateDirectConversation}
                  onCreateGroupConversation={createGroupConversation}
                  onUpdateGroupConversation={updateGroupConversation}
                  onSendChatMessage={sendChatMessage}
                  onTogglePinChatMessage={togglePinChatMessage}
                  onRecallChatMessage={recallChatMessage}
                  onCreateChatBroadcast={createChatBroadcast}
                  onTogglePinChatBroadcast={togglePinChatBroadcast}
                  onMarkConversationRead={markConversationRead}
                  onToggleMuteConversation={toggleMuteConversation}
                  onMarkBroadcastsRead={markBroadcastsRead}
                  onAcknowledgeBroadcast={acknowledgeBroadcast}
                  onToggleMuteBroadcastInbox={toggleMuteBroadcastInbox}
                />
              </Suspense>
            )}

          {hubMode === 'workspace' && activeWorkspace === 'config' && canAccessConfigTab && (
            <Suspense fallback={<ConfigTabSkeleton />}>
              <ConfigWorkspaceView
                currentUser={currentUser}
                sessionCapabilities={sessionCapabilities}
                users={adminUsers}
                openings={snapshot.openings}
                assignments={snapshot.assignments}
                stores={stores}
                kiosks={takeawayKiosks}
                jobTitles={jobTitles}
                joinRequests={joinRequests}
                auditLogs={auditLogs}
                auditTimeframe={auditTimeframe}
                onChangeAuditTimeframe={setAuditTimeframe}
                auditHasMore={auditHasMore}
                auditLoadingMore={auditLoadingMore}
                onLoadMoreAuditLogs={loadMoreOlderAuditLogs}
                staffCodeConfig={staffCodeConfig}
                onUpdateStaffCodeConfig={updateStaffCodeConfig}
                onBackfillStaffCodes={backfillMissingStaffCodes}
                requestedSection={configSectionRequest?.section ?? null}
                requestedSectionToken={configSectionRequest?.token}
                apiFetch={apiFetch}
                isDemoMode={isDemoMode}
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
            Ứng dụng đang trong quá trình thử nghiệm.{' '}
            <span aria-hidden="true">·</span>{' '}
            <span className="font-mono tabular-nums text-[10.5px] whitespace-nowrap">
              {APP_VERSION_DISPLAY_TAG}
            </span>
          </footer>
          </ErrorBoundary>
        </main>
      </div>
      </div>

      {/* Floating Bottom Dock (4 items: Trang chủ · Tác vụ · Thông báo · Cá nhân) */}
      <FloatingBottomDock
        activeItem={activeDockItem}
        unreadCount={unreadCount}
        tasksBadgeCount={totalTasksDockBadge}
        onSelect={handleDockSelect}
      />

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
            leaveTypes={leaveTypes}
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
            openingAttendances={openingAttendances}
            dayOffs={snapshot.dayOffs}
            conflicts={conflicts}
            auditLogs={auditLogs}
            onLoadOpeningHistory={(openingId) =>
              fetchScopedAuditLogs({ openingId, limit: 100 })
            }
            onUpdatePic={updateOpeningPic}
            onCheckInOpeningAssignment={checkInOpeningAssignment}
            onCheckOutOpeningAssignment={checkOutOpeningAssignment}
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
            activeWorkspace={hubMode === 'workspace' ? activeWorkspace : undefined}
            onClose={() => setUserGuideOpen(false)}
            onStartInteractiveTour={handleReplayOnboardingTips}
          />
        </Suspense>
      )}

      {remind24hOpen && canAccessOpening && canScheduleOpenings && (
        <Suspense fallback={<DrawerSkeleton />}>
          <UpcomingRemindersModal
            summary={upcoming24hSummary}
            onClose={() => setRemind24hOpen(false)}
            onConfirmSend={sendUpcoming24hReminders}
          />
        </Suspense>
      )}

      {isRealAdmin && roleSwitcherOpen && (
        <Suspense fallback={<DrawerSkeleton />}>
          <AdminRoleSwitcherModal
            isOpen={roleSwitcherOpen}
            isSimulationActive={isRoleSimulationActive}
            currentSimulation={roleSimulation}
            realCapabilities={realSessionCapabilities}
            stores={stores}
            kiosks={takeawayKiosks}
            onApply={(nextConfig) => setRoleSimulation(nextConfig)}
            onResetToAdmin={resetRoleSimulation}
            onClose={() => setRoleSwitcherOpen(false)}
          />
        </Suspense>
      )}

      {quickSearchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tìm kiếm nhanh chức năng"
          onClick={() => setQuickSearchOpen(false)}
          className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-[2px] flex items-start justify-center pt-16 sm:pt-24 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#fdfcfa] dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[#eee6d9] dark:border-zinc-800 flex items-center gap-2.5">
              <Search className="w-4 h-4 text-orange-600 shrink-0" />
              <input
                ref={quickSearchInputRef}
                type="text"
                value={quickSearchQuery}
                onChange={(e) => setQuickSearchQuery(e.target.value)}
                placeholder="Tìm nhanh chức năng: Khai Trương, Bảng tính lương, Chấm công..."
                className="flex-1 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setQuickSearchOpen(false)}
                aria-label="Đóng tìm kiếm nhanh"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto divide-y divide-[#eee6d9] dark:divide-zinc-800">
              {filteredCommandItems.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  Không tìm thấy chức năng phù hợp với "{quickSearchQuery}".
                </div>
              ) : (
                filteredCommandItems.map((cmd) => {
                  const Icon = cmd.Icon;
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      onClick={() => {
                        setQuickSearchOpen(false);
                        cmd.onSelect();
                      }}
                      className="w-full px-4 py-3 text-left hover:bg-orange-50/70 dark:hover:bg-zinc-800/70 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            cmd.toneClass ||
                            'bg-[#f6f4ef] dark:bg-zinc-800 border border-[#e6dfd3] dark:border-zinc-700 text-[#c2410c] dark:text-orange-400'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {cmd.label}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {cmd.category}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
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
              canManagePayrollConfig,
              canApproveSalaryAdvances,
            })}
            roleGroup={onboardingRoleGroup}
            tourRoleTitle={exactRoleLabel}
            activeHubMode={hubMode}
            activeWorkspace={activeWorkspace}
            activeTab={activeTab}
            onRequestHubMode={(mode) => setHubMode(mode)}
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
