import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageSquareMore,
  RefreshCw,
  Send,
  Share,
  Smartphone,
  Vibrate,
  Volume2,
  XCircle,
} from 'lucide-react';
import type {
  AppNotification,
  Assignment,
  ConfirmationStatus,
  OpeningEvent,
  RespondAssignmentOptions,
  TakeawayKiosk,
  UserProfile,
} from '../shared/types';
import {
  addDays,
  confirmationLabel,
  evaluateOpeningConfirmAction,
  formatDateTime24h,
  formatFullDisplayDate,
  formatYMD,
  isUserPendingOpeningNoteConfirmation,
} from '../utils/scheduleUtils';
import { unlockNotificationAudio, useDeviceNotificationPrefs } from '../utils/notificationSound';
import {
  extractYearMonthFromNotificationText,
  resolveNotificationTakeawayRoute,
} from '../utils/taskNavigation';
import { ClearableInput } from './ClearableFields';

export interface PushNotificationControls {
  isSupported: boolean;
  isIOS: boolean;
  isInAppBrowser: boolean;
  isStandalone: boolean;
  isIOSNeedsInstall: boolean;
  iosVersionUnsupported: boolean;
  permission: string;
  isSubscribed: boolean;
  reminderBeforeDay: boolean;
  loading: boolean;
  testing: boolean;
  testCountdown?: number | null;
  errorMsg: string | null;
  statusMsg: string | null;
  enablePushNotifications: () => Promise<void>;
  refreshPushSubscription: () => Promise<void>;
  disablePushNotifications: () => Promise<void>;
  toggleReminderBeforeDay: (nextValue: boolean) => Promise<void>;
  sendTestPush: () => Promise<void>;
  recheckPermission: () => void;
}

interface NotificationsViewProps {
  currentUser: UserProfile;
  notifications: AppNotification[];
  hasMoreNotifications?: boolean;
  loadingMoreNotifications?: boolean;
  onLoadMoreNotifications?: () => Promise<void>;
  openings: OpeningEvent[];
  assignments: Assignment[];
  kiosks?: TakeawayKiosk[];
  pushState: PushNotificationControls;
  onMarkAllRead: () => Promise<void>;
  onMarkRead: (id: string) => Promise<void>;
  onRespond: (
    openingId: string,
    status: ConfirmationStatus,
    busyNote?: string,
    options?: RespondAssignmentOptions
  ) => Promise<void>;
  onOpenOpening?: (opening: OpeningEvent) => void;
  onOpenTakeaway?: (tab?: 'tk_attendance' | 'tk_salary' | 'tk_kiosks' | 'tk_feedback') => void;
  onOpenTakeawayRoute?: (notif: AppNotification) => void;
  onOpenMySalary?: (options?: { monthYM?: string; focusOfficial?: boolean }) => void;
  onOpenPayrollEstimate?: (options?: {
    monthYM?: string;
    ackFilter?: 'all' | 'disputed';
  }) => void;
  onTestSoundAndPopup: () => Promise<void> | void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  currentUser,
  notifications,
  hasMoreNotifications = false,
  loadingMoreNotifications = false,
  onLoadMoreNotifications,
  openings,
  assignments,
  kiosks = [],
  pushState,
  onMarkAllRead,
  onMarkRead,
  onRespond,
  onOpenOpening,
  onOpenTakeaway,
  onOpenTakeawayRoute,
  onOpenMySalary,
  onOpenPayrollEstimate,
  onTestSoundAndPopup,
}) => {
  const [filter, setFilter] = useState<'all' | 'unread' | 'action'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyNote, setBusyNote] = useState('');
  const [pendingConfirmOpeningIds, setPendingConfirmOpeningIds] = useState<string[]>([]);
  const [pendingBusyOpeningIds, setPendingBusyOpeningIds] = useState<string[]>([]);
  const respondLockRef = useRef<Set<string>>(new Set());
  const [copiedSafariUrl, setCopiedSafariUrl] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const { prefs: devicePrefs, updatePrefs: updateDevicePrefs } = useDeviceNotificationPrefs();

  const handleConfirmResponse = useCallback(
    async (openingId: string, acknowledgeNoteOnly: boolean, canConfirm: boolean) => {
      if (!canConfirm || respondLockRef.current.has(openingId)) return;
      respondLockRef.current.add(openingId);
      setPendingConfirmOpeningIds((prev) => (prev.includes(openingId) ? prev : [...prev, openingId]));
      try {
        await onRespond(
          openingId,
          'confirmed',
          '',
          acknowledgeNoteOnly ? { acknowledgeNoteOnly: true } : undefined
        );
        setBusyId((prevBusy) => (prevBusy ? null : prevBusy));
      } finally {
        respondLockRef.current.delete(openingId);
        setPendingConfirmOpeningIds((prev) => prev.filter((id) => id !== openingId));
      }
    },
    [onRespond]
  );

  const handleBusyResponse = useCallback(
    async (openingId: string, note: string) => {
      if (respondLockRef.current.has(openingId)) return;
      respondLockRef.current.add(openingId);
      setPendingBusyOpeningIds((prev) => (prev.includes(openingId) ? prev : [...prev, openingId]));
      try {
        await onRespond(openingId, 'busy', note);
        setBusyId(null);
        setBusyNote('');
      } finally {
        respondLockRef.current.delete(openingId);
        setPendingBusyOpeningIds((prev) => prev.filter((id) => id !== openingId));
      }
    },
    [onRespond]
  );

  const openingMap = useMemo(() => new Map(openings.map((o) => [o.id, o])), [openings]);
  const kioskMap = useMemo(() => new Map(kiosks.map((k) => [k.id, k])), [kiosks]);
  const tomorrowYMD = useMemo(() => addDays(formatYMD(new Date()), 1), []);

  const tomorrowOpenings = useMemo(() => {
    const myTomorrowOpeningIds = new Set(
      assignments
        .filter((a) => a.userId === currentUser.id && a.workDate === tomorrowYMD)
        .map((a) => a.openingId)
    );
    return openings.filter(
      (op) =>
        op.status === 'active' &&
        (myTomorrowOpeningIds.has(op.id) ||
          (op.createdBy === currentUser.id && op.startDate === tomorrowYMD))
    );
  }, [assignments, currentUser.id, openings, tomorrowYMD]);

  const myAssignmentsByOpeningId = useMemo(() => {
    const map = new Map<string, Assignment[]>();
    for (const a of assignments) {
      if (a.userId !== currentUser.id) continue;
      const arr = map.get(a.openingId);
      if (arr) arr.push(a);
      else map.set(a.openingId, [a]);
    }
    return map;
  }, [assignments, currentUser.id]);

  const isPendingConfirmationNotif = useCallback(
    (n: AppNotification) => {
      if (!n.requiresConfirmation) return false;
      if (!n.openingId) return !n.isRead;
      const op = openingMap.get(n.openingId);
      if (!op || op.status !== 'active') return false;
      const myAsgs = myAssignmentsByOpeningId.get(op.id);
      if (!myAsgs || myAsgs.length === 0) return !n.isRead;
      if (myAsgs.some((a) => a.confirmationStatus === 'pending')) return true;
      return !n.isRead && isUserPendingOpeningNoteConfirmation(op, myAsgs);
    },
    [openingMap, myAssignmentsByOpeningId]
  );

  const pendingActionCount = useMemo(
    () => notifications.filter(isPendingConfirmationNotif).length,
    [notifications, isPendingConfirmationNotif]
  );

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (filter === 'unread') return !n.isRead;
      if (filter === 'action') return isPendingConfirmationNotif(n);
      return true;
    });
  }, [notifications, filter, isPendingConfirmationNotif]);

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Header */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">Thông báo & Nhắc lịch tự động</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Nhận thông báo đẩy ngay cả khi đóng ứng dụng và nhắc lịch khai trương trước 1 ngày lúc 18:00
          </p>
        </div>

        <button
          type="button"
          onClick={onMarkAllRead}
          className="min-h-[44px] px-3.5 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700/70 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
        >
          <CheckCheck className="w-3.5 h-3.5" />
          <span>Đánh dấu đã đọc</span>
        </button>
      </div>

      {/* Background Web Push & 18:00 Reminder Card */}
      <div
        data-tour="notifications-push-card"
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 space-y-3.5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {pushState.isSubscribed
                ? 'Thông báo nền trên thiết bị đang bật'
                : pushState.isIOSNeedsInstall
                ? 'Cần cài app ra Màn hình chính để bật thông báo iOS'
                : pushState.permission === 'denied'
                ? 'Quyền thông báo đang bị chặn trên thiết bị'
                : 'Thông báo nền khi đóng app chưa bật'}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Đẩy thông báo khi có lịch mới, cập nhật, hủy lịch, nhắc lịch 18:00 và phản hồi Xác nhận / Báo bận của nhân sự.
            </p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 pt-0.5">
              <span>
                Chế độ:{' '}
                <strong className="text-zinc-700 dark:text-zinc-200 font-medium">
                  {pushState.isStandalone
                    ? 'App Màn hình chính'
                    : pushState.isInAppBrowser
                    ? 'Trình duyệt trong app'
                    : pushState.isIOS
                    ? 'Safari iOS'
                    : 'Trình duyệt web'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Quyền:{' '}
                <strong className="text-zinc-700 dark:text-zinc-200 font-medium">
                  {pushState.permission === 'granted'
                    ? 'Đã cấp'
                    : pushState.permission === 'denied'
                    ? 'Đang chặn'
                    : pushState.permission === 'default'
                    ? 'Chưa hỏi'
                    : 'Chưa sẵn sàng'}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {pushState.isIOSNeedsInstall && !pushState.iosVersionUnsupported && (
              <button
                type="button"
                onClick={() => setShowIOSGuide((prev) => !prev)}
                className="min-h-[44px] px-4 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
              >
                <Smartphone className="w-4 h-4" />
                <span>{showIOSGuide ? 'Ẩn hướng dẫn iOS' : 'Hướng dẫn bật trên iPhone'}</span>
              </button>
            )}

            {!pushState.isIOSNeedsInstall && pushState.permission === 'denied' && (
              <button
                type="button"
                onClick={pushState.recheckPermission}
                className="min-h-[44px] px-4 bg-zinc-950 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 text-white dark:text-zinc-100 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Kiểm tra lại quyền</span>
              </button>
            )}

            {pushState.isSupported && !pushState.isIOSNeedsInstall && !pushState.isSubscribed && (
              <button
                type="button"
                disabled={pushState.loading}
                onClick={pushState.enablePushNotifications}
                className="min-h-[44px] px-4 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
              >
                <BellRing className="w-4 h-4" />
                <span>{pushState.loading ? 'Đang kích hoạt...' : 'Bật thông báo nền'}</span>
              </button>
            )}

            {pushState.isSupported && pushState.isSubscribed && (
              <>
                <button
                  type="button"
                  disabled={
                    pushState.testing ||
                    (pushState.testCountdown !== null &&
                      pushState.testCountdown !== undefined &&
                      pushState.testCountdown > 0)
                  }
                  onClick={pushState.sendTestPush}
                  className="min-h-[44px] px-3.5 bg-zinc-950 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 disabled:bg-zinc-500 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span className="tabular-nums">
                    {pushState.testing
                      ? 'Đang hẹn gửi...'
                      : pushState.testCountdown && pushState.testCountdown > 0
                      ? `Chờ gửi (${pushState.testCountdown}s)...`
                      : 'Gửi thông báo thử (15s)'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={pushState.loading}
                  onClick={pushState.refreshPushSubscription}
                  className="min-h-[44px] px-3.5 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700/70 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${pushState.loading ? 'animate-spin' : ''}`} />
                  <span>Làm mới kết nối</span>
                </button>
                <button
                  type="button"
                  disabled={pushState.loading}
                  onClick={pushState.disablePushNotifications}
                  className="min-h-[44px] px-3.5 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700/70 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  <BellOff className="w-3.5 h-3.5" />
                  <span>Tắt</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* 1-day-before 18:00 Reminder Switch */}
        <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <CalendarClock className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Nhắc lịch trình khai trương trước 1 ngày lúc 18:00
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Tự động gửi thông báo lúc <span className="font-mono font-semibold tabular-nums text-zinc-700 dark:text-zinc-200">18:00</span> chiều tối hôm trước cho các điểm khai trương ngày hôm sau.
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={pushState.reminderBeforeDay}
            onClick={() => pushState.toggleReminderBeforeDay(!pushState.reminderBeforeDay)}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              pushState.reminderBeforeDay ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                pushState.reminderBeforeDay ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Tomorrow Opening Reminder Preview */}
        {tomorrowOpenings.length > 0 && (
          <div className="bg-orange-50/70 dark:bg-orange-950/35 border border-orange-200 dark:border-orange-500/35 rounded-xl px-3.5 py-2.5 space-y-1.5">
            <div className="text-xs font-semibold text-orange-900 dark:text-orange-200 tabular-nums">
              Lịch ngày mai ({formatFullDisplayDate(tomorrowYMD)}) sẽ được nhắc lúc 18:00 hôm nay:
            </div>
            <div className="space-y-1">
              {tomorrowOpenings.map((op) =>
                onOpenOpening ? (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => onOpenOpening(op)}
                    className="w-full text-left text-xs text-orange-950 dark:text-orange-100 hover:underline flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate">
                      • <strong>{op.customerName}</strong> — {op.locationName}
                    </span>
                    <span className="text-[11px] text-orange-700 dark:text-orange-300 shrink-0">Xem chi tiết</span>
                  </button>
                ) : (
                  <div
                    key={op.id}
                    className="w-full text-left text-xs text-orange-950 dark:text-orange-100 flex items-center justify-between gap-2"
                  >
                    <span className="truncate">
                      • <strong>{op.customerName}</strong> — {op.locationName}
                    </span>
                  </div>
                )
              )}
            </div>
          </div>
        )}

        {/* iOS Standalone Requirement & Interactive Guide */}
        {pushState.iosVersionUnsupported && (
          <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/35 rounded-xl px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <Smartphone className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              Thiết bị đang chạy iOS thấp hơn <strong>16.4</strong> nên Apple chưa hỗ trợ Web Push nền. Hãy cập nhật iOS 16.4 trở lên để nhận thông báo khi đóng ứng dụng.
            </div>
          </div>
        )}

        {pushState.isIOSNeedsInstall && !pushState.iosVersionUnsupported && (
          <div className="bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3.5 py-3 space-y-2.5 text-xs text-zinc-700 dark:text-zinc-300">
            <div className="flex items-start gap-2.5">
              <Smartphone className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {pushState.isInAppBrowser
                    ? 'Bạn đang mở trong trình duyệt nhúng (Zalo / Chrome / Messenger)'
                    : 'Trên iPhone/iPad, cần mở từ biểu tượng Màn hình chính để bật thông báo'}
                </div>
                <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {pushState.isInAppBrowser
                    ? 'Apple chỉ cấp quyền thông báo cho ứng dụng cài qua Safari. Hãy sao chép liên kết bên dưới và dán vào trình duyệt Safari, sau đó chọn Chia sẻ → Thêm vào Màn hình chính.'
                    : 'Hãy bấm biểu tượng Chia sẻ trong Safari → Thêm vào Màn hình chính, rồi mở ứng dụng từ biểu tượng vừa cài để bấm Bật thông báo nền.'}
                </p>
              </div>
            </div>

            {(showIOSGuide || pushState.isInAppBrowser) && (
              <div className="pt-1 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-zinc-700 dark:text-zinc-300">
                  <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg p-2.5">
                    <span className="font-bold text-orange-600 dark:text-orange-400">1.</span> Mở liên kết này bằng <strong>Safari</strong>.
                  </div>
                  <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg p-2.5">
                    <span className="font-bold text-orange-600 dark:text-orange-400">2.</span> Bấm{' '}
                    <span className="inline-flex items-center gap-0.5 font-semibold">
                      Chia sẻ <Share className="w-3 h-3 text-orange-600 dark:text-orange-400" />
                    </span>{' '}
                    → <strong>Thêm vào Màn hình chính</strong>.
                  </div>
                  <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg p-2.5">
                    <span className="font-bold text-orange-600 dark:text-orange-400">3.</span> Mở icon <strong>HCN Staff</strong> trên màn hình chính và bật thông báo.
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(window.location.origin).then(() => {
                      setCopiedSafariUrl(true);
                      window.setTimeout(() => setCopiedSafariUrl(false), 2000);
                    });
                  }}
                  className="min-h-[44px] px-3.5 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  {copiedSafariUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSafariUrl ? 'Đã sao chép liên kết' : 'Sao chép liên kết mở bằng Safari'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {!pushState.isIOSNeedsInstall && pushState.permission === 'denied' && (
          <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200 leading-relaxed">
            Quyền thông báo đang bị tắt trong hệ điều hành. Hãy mở <strong>Cài đặt</strong> trên máy → tìm <strong>{pushState.isIOS ? 'HCN Staff / Safari' : 'Trình duyệt'}</strong> → <strong>Thông báo</strong> → bật <strong>Cho phép thông báo</strong>, sau đó quay lại bấm <strong>Kiểm tra lại quyền</strong>.
          </div>
        )}

        {pushState.errorMsg && (
          <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 rounded-xl px-3.5 py-2 text-xs text-red-700 dark:text-red-300">
            {pushState.errorMsg}
          </div>
        )}

        {pushState.testCountdown && pushState.testCountdown > 0 && !pushState.errorMsg ? (
          <div
            role="status"
            aria-live="polite"
            className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/40 rounded-xl px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 tabular-nums"
          >
            Đang hẹn gửi thông báo thử sau <strong>{pushState.testCountdown} giây</strong> — hãy đóng hoàn toàn tác vụ app ngay để kiểm thử thông báo nền.
          </div>
        ) : pushState.statusMsg && !pushState.errorMsg ? (
          <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/40 rounded-xl px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-200">
            {pushState.statusMsg}
          </div>
        ) : null}
      </div>

      {/* Per-device Pop-up, Sound & Vibration Controls */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Pop-up, Chuông báo & Rung trên thiết bị này
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Cấu hình riêng cho từng máy (ví dụ bật chuông & rung trên điện thoại, tắt âm trên máy tính).
            </p>
          </div>

          <button
            type="button"
            onClick={() => void onTestSoundAndPopup()}
            className="min-h-[44px] px-3.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            <span>Nghe thử chuông & Pop-up</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          {/* Pop-up toggle */}
          <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <MessageSquareMore className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">Pop-up trong app</div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">Hiện thẻ nổi xác nhận nhanh</div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Bật hoặc tắt pop-up thông báo trong app"
              aria-checked={devicePrefs.popupEnabled}
              onClick={() => {
                void unlockNotificationAudio();
                updateDevicePrefs({ popupEnabled: !devicePrefs.popupEnabled });
              }}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                devicePrefs.popupEnabled ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  devicePrefs.popupEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Sound toggle */}
          <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Volume2 className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">Âm thanh chuông</div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">Phát chuông khi có tin mới</div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Bật hoặc tắt âm thanh thông báo"
              aria-checked={devicePrefs.soundEnabled}
              onClick={() => {
                void unlockNotificationAudio();
                updateDevicePrefs({ soundEnabled: !devicePrefs.soundEnabled });
              }}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                devicePrefs.soundEnabled ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  devicePrefs.soundEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Vibration toggle */}
          <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Vibrate className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">Rung điện thoại</div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">Rung nhẹ khi có thông báo</div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Bật hoặc tắt rung khi có thông báo"
              aria-checked={devicePrefs.vibrateEnabled}
              onClick={() => {
                void unlockNotificationAudio();
                updateDevicePrefs({ vibrateEnabled: !devicePrefs.vibrateEnabled });
              }}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                devicePrefs.vibrateEnabled ? 'bg-orange-600' : 'bg-zinc-300 dark:bg-zinc-700'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  devicePrefs.vibrateEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="inline-flex items-center p-1 bg-zinc-200/80 dark:bg-zinc-800 rounded-xl">
        {(
          [
            { id: 'all', label: `Tất cả (${notifications.length})` },
            { id: 'unread', label: `Chưa đọc (${notifications.filter((n) => !n.isRead).length})` },
            {
              id: 'action',
              label: `Cần xác nhận (${pendingActionCount})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[44px] sm:min-h-0 sm:h-8 px-3 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
              filter === tab.id
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <Bell className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto mb-2.5" />
            <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Không có thông báo mới</div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Mọi thay đổi lịch trình sẽ xuất hiện ngay lập tức tại đây.
            </p>
          </div>
        ) : (
          filtered.map((notif) => {
            const linkedOpening = notif.openingId ? openingMap.get(notif.openingId) : undefined;
            const linkedKiosk = notif.kioskId ? kioskMap.get(notif.kioskId) : undefined;
            const myAsgsForOpening = linkedOpening
              ? assignments.filter((a) => a.openingId === linkedOpening.id && a.userId === currentUser.id)
              : [];
            const myHasBusy = myAsgsForOpening.some((a) => a.confirmationStatus === 'busy');
            const myAllConfirmed =
              myAsgsForOpening.length > 0 &&
              myAsgsForOpening.every((a) => a.confirmationStatus === 'confirmed');
            const myStatus: ConfirmationStatus = myHasBusy
              ? 'busy'
              : myAllConfirmed
              ? 'confirmed'
              : 'pending';
            const existingBusyNote = myAsgsForOpening.find((a) => a.busyNote)?.busyNote || '';
            const needsNoteAck = Boolean(
              linkedOpening &&
                isUserPendingOpeningNoteConfirmation(linkedOpening, myAsgsForOpening)
            );
            const isNoteAckOnlyAction = myStatus === 'confirmed' && needsNoteAck;
            const confirmState = evaluateOpeningConfirmAction({
              opening: linkedOpening,
              userAssignments: myAsgsForOpening,
              acknowledgeNoteOnly: isNoteAckOnlyAction,
            });
            const isSubmittingConfirm = Boolean(
              linkedOpening && pendingConfirmOpeningIds.includes(linkedOpening.id)
            );
            const isSubmittingBusy = Boolean(
              linkedOpening && pendingBusyOpeningIds.includes(linkedOpening.id)
            );
            const isSubmittingThis = isSubmittingConfirm || isSubmittingBusy;
            const isConfirmedLocked = Boolean(
              linkedOpening && (!confirmState.canConfirm || isSubmittingConfirm)
            );
            const displayMyStatus: ConfirmationStatus = isSubmittingConfirm
              ? 'confirmed'
              : myStatus;

            const showActionButtons = Boolean(
              linkedOpening &&
                linkedOpening.status === 'active' &&
                myAsgsForOpening.length > 0 &&
                (notif.requiresConfirmation ||
                  notif.type === 'assigned' ||
                  notif.type === 'updated' ||
                  notif.type === 'confirmation_requested')
            );
            const takeawayRoute = !linkedOpening ? resolveNotificationTakeawayRoute(notif) : null;
            const notifMonthYM = extractYearMonthFromNotificationText(notif.title, notif.message);

            return (
              <div
                key={notif.id}
                className={`p-4 transition-colors ${
                  notif.isRead ? 'bg-white dark:bg-zinc-900' : 'bg-orange-50/45 dark:bg-orange-950/20'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">{notif.title}</span>
                      {linkedKiosk && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-orange-700 dark:text-orange-400 font-medium">
                            Quầy {linkedKiosk.code}
                          </span>
                        </>
                      )}
                      {!notif.isRead && <span className="text-orange-700 dark:text-orange-400 font-semibold">· Mới</span>}
                    </div>
                    <p className="text-sm text-zinc-700 dark:text-zinc-300 mt-1">{notif.message}</p>
                    <div className="text-[11px] font-mono tabular-nums text-zinc-400 dark:text-zinc-500 mt-1.5">
                      {formatDateTime24h(notif.createdAt)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {!notif.isRead && (
                      <button
                        type="button"
                        onClick={() => void onMarkRead(notif.id)}
                        className="min-h-[44px] px-3 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-lg inline-flex items-center gap-1 cursor-pointer touch-manipulation"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Đánh dấu đã đọc</span>
                      </button>
                    )}
                    {linkedOpening && onOpenOpening && (
                      <button
                        type="button"
                        onClick={() => onOpenOpening(linkedOpening)}
                        className="min-h-[44px] px-3 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-lg inline-flex items-center gap-1 cursor-pointer touch-manipulation"
                      >
                        <span>Chi tiết</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                    {takeawayRoute && (onOpenTakeawayRoute || onOpenTakeaway) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (onOpenTakeawayRoute) {
                            onOpenTakeawayRoute(notif);
                          } else if (onOpenTakeaway) {
                            onOpenTakeaway(
                              takeawayRoute.target === 'feedback'
                                ? 'tk_feedback'
                                : takeawayRoute.target === 'salary'
                                ? 'tk_salary'
                                : 'tk_attendance'
                            );
                          }
                        }}
                        className="min-h-[44px] px-3 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-lg inline-flex items-center gap-1 cursor-pointer touch-manipulation whitespace-nowrap"
                      >
                        <span>{takeawayRoute.label}</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                    {!linkedOpening &&
                      onOpenMySalary &&
                      (notif.type === 'payroll_period_closed' ||
                        notif.type === 'official_payslip_resolved') && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenMySalary({ monthYM: notifMonthYM, focusOfficial: true })
                          }
                          className="min-h-[44px] px-3 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-lg inline-flex items-center gap-1 cursor-pointer touch-manipulation whitespace-nowrap"
                        >
                          <span>Mở Lương của tôi</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                    {!linkedOpening &&
                      onOpenPayrollEstimate &&
                      notif.type === 'official_payslip_disputed' && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPayrollEstimate({
                              monthYM: notifMonthYM,
                              ackFilter: 'disputed',
                            })
                          }
                          className="min-h-[44px] px-3 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-lg inline-flex items-center gap-1 cursor-pointer touch-manipulation whitespace-nowrap"
                        >
                          <span>Mở Bảng tính lương</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                  </div>
                </div>

                {showActionButtons && linkedOpening && (
                  <div className="mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
                    <div className="text-xs text-zinc-600 dark:text-zinc-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>
                        Trạng thái của bạn:{' '}
                        <strong
                          className={
                            displayMyStatus === 'confirmed'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : displayMyStatus === 'busy'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }
                        >
                          {confirmationLabel(displayMyStatus)}
                        </strong>
                      </span>
                      {needsNoteAck && !isSubmittingConfirm && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-amber-700 dark:text-amber-400">
                            Chờ xác nhận lưu ý mới
                          </span>
                        </>
                      )}
                      {displayMyStatus === 'busy' && existingBusyNote && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-red-700 dark:text-red-300">Lý do: {existingBusyNote}</span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isConfirmedLocked || isSubmittingBusy}
                        aria-disabled={isConfirmedLocked || isSubmittingBusy}
                        onClick={() =>
                          void handleConfirmResponse(
                            linkedOpening.id,
                            isNoteAckOnlyAction,
                            confirmState.canConfirm && !isSubmittingThis
                          )
                        }
                        className={`min-h-[44px] px-4 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 touch-manipulation transition-colors ${
                          isConfirmedLocked
                            ? 'bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 cursor-default'
                            : 'bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white cursor-pointer'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>
                          {isConfirmedLocked
                            ? isNoteAckOnlyAction && !isSubmittingConfirm
                              ? 'Đã xác nhận tham gia'
                              : isNoteAckOnlyAction
                              ? 'Đã xác nhận nắm lưu ý'
                              : 'Đã xác nhận tham gia'
                            : isNoteAckOnlyAction
                            ? 'Xác nhận đã nắm lưu ý'
                            : needsNoteAck
                            ? 'Xác nhận tham gia & lưu ý'
                            : 'Xác nhận tham gia'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={isSubmittingThis}
                        onClick={() => {
                          if (busyId === notif.id) {
                            setBusyId(null);
                          } else {
                            setBusyId(notif.id);
                            setBusyNote(existingBusyNote);
                          }
                        }}
                        className="min-h-[44px] px-4 bg-white dark:bg-zinc-800 border border-red-200 dark:border-red-500/40 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-60 text-red-700 dark:text-red-300 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>{displayMyStatus === 'busy' ? 'Cập nhật báo bận' : 'Báo bận'}</span>
                      </button>
                    </div>

                    {busyId === notif.id && (
                      <div className="flex gap-2">
                        <ClearableInput
                          type="text"
                          value={busyNote}
                          onChange={(e) => setBusyNote(e.target.value)}
                          onClear={() => setBusyNote('')}
                          clearButtonLabel="Xóa lý do báo bận"
                          containerClassName="flex-1"
                          placeholder="Lý do báo bận (tùy chọn)..."
                          className="w-full min-h-[44px] px-3 text-xs bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-600"
                        />
                        <button
                          type="button"
                          disabled={isSubmittingThis}
                          onClick={() => void handleBusyResponse(linkedOpening.id, busyNote)}
                          className="min-h-[44px] px-4 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white text-xs font-semibold rounded-lg cursor-pointer touch-manipulation shrink-0"
                        >
                          {isSubmittingBusy ? 'Đang gửi...' : 'Gửi'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}

        {hasMoreNotifications && onLoadMoreNotifications && (
          <div className="pt-2 flex justify-center">
            <button
              type="button"
              disabled={loadingMoreNotifications}
              onClick={() => void onLoadMoreNotifications()}
              className="min-h-[42px] px-5 py-2 text-xs font-semibold rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 disabled:opacity-60 cursor-pointer transition-colors"
            >
              {loadingMoreNotifications ? 'Đang tải thêm thông báo...' : 'Tải thêm thông báo cũ'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
