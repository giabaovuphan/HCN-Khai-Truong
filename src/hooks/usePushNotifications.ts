import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { boundTeamUids, sanitizeId } from '../lib/firestoreValidation';
import {
  getBrowserIOSPushEnvironment,
  getOrCreatePushDeviceId,
  isSubscriptionKeyMatching,
  urlBase64ToUint8Array,
} from '../lib/pushDevice';
import { unlockNotificationAudio } from '../utils/notificationSound';

interface UsePushNotificationsArgs {
  uid: string | null;
  staffId: string | null;
  teamUids?: string[];
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
}

interface PushTestResponse {
  ok: boolean;
  scheduled?: boolean;
  delaySeconds?: number;
  sentCount: number;
  totalTargets?: number;
  failures?: Array<{
    statusCode: number;
    host: string;
    reason: string;
    pruned: boolean;
  }>;
}

async function getReadyServiceWorkerRegistration(timeoutMs = 10000): Promise<ServiceWorkerRegistration> {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Trình duyệt hiện tại không hỗ trợ Service Worker.');
  }

  let timerId: number | undefined;
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    const readyPromise = navigator.serviceWorker.ready;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timerId = window.setTimeout(() => {
        reject(
          new Error(
            existing
              ? 'Service Worker chưa kích hoạt kịp trên iOS. Hãy đóng hẳn app rồi mở lại từ Màn hình chính.'
              : 'Chưa khởi tạo được Service Worker (không hỗ trợ ở chế độ Ẩn danh).'
          )
        );
      }, timeoutMs);
    });

    return await Promise.race([readyPromise, timeoutPromise]);
  } finally {
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
    }
  }
}

export function usePushNotifications({ uid, staffId, teamUids, apiFetch }: UsePushNotificationsArgs) {
  const env = getBrowserIOSPushEnvironment();
  const deviceIdRef = useRef<string>(getOrCreatePushDeviceId());
  const lastAutoHealAtRef = useRef<number>(0);

  const [permission, setPermission] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [reminderBeforeDay, setReminderBeforeDay] = useState(true);
  const [pushEnabledPref, setPushEnabledPref] = useState(true);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testCountdown, setTestCountdown] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const normalizedTeamUids = useMemo(
    () => boundTeamUids([...(teamUids || []), ...(uid ? [uid] : [])]),
    [teamUids, uid]
  );
  const teamUidsKey = useMemo(() => [...normalizedTeamUids].sort().join(','), [normalizedTeamUids]);

  const pushDocId = useMemo(
    () => (uid ? sanitizeId(`${uid}_${deviceIdRef.current}`, 'push') : null),
    [uid]
  );

  // Sync user's push & 1-day-before 18:00 reminder preferences from Firestore
  useEffect(() => {
    if (!uid) {
      setPrefsLoaded(false);
      setPushEnabledPref(true);
      setReminderBeforeDay(true);
      return;
    }
    setPrefsLoaded(false);
    const unsub = onSnapshot(
      doc(db, 'userNotificationPrefs', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setReminderBeforeDay(data.reminderBeforeDay !== false);
          setPushEnabledPref(data.pushEnabled !== false);
        } else {
          setReminderBeforeDay(true);
          setPushEnabledPref(true);
        }
        setPrefsLoaded(true);
      },
      () => {
        setPrefsLoaded(true);
      }
    );
    return () => unsub();
  }, [uid]);

  const persistPushDeviceToFirestore = useCallback(
    async (sub: PushSubscription, nextReminderBeforeDay: boolean) => {
      if (!uid || !staffId || !pushDocId) return;
      const subJson = sub.toJSON();
      const endpoint = typeof subJson.endpoint === 'string' ? subJson.endpoint : '';
      const p256dh = typeof subJson.keys?.p256dh === 'string' ? subJson.keys.p256dh : '';
      const authKey = typeof subJson.keys?.auth === 'string' ? subJson.keys.auth : '';
      if (!endpoint.startsWith('https://') || !p256dh || !authKey) return;

      await setDoc(doc(db, 'pushDevices', pushDocId), {
        id: pushDocId,
        uid,
        staffId,
        deviceId: deviceIdRef.current,
        endpoint,
        p256dh,
        auth: authKey,
        reminderBeforeDay: nextReminderBeforeDay,
        teamUids: normalizedTeamUids,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    },
    [uid, staffId, pushDocId, normalizedTeamUids]
  );

  const syncSubscriptionWithServer = useCallback(
    async (options?: { forceRenew?: boolean; subscribeIfMissing?: boolean }): Promise<boolean> => {
      if (!env.isSupported || !uid || !staffId) {
        setIsSubscribed(false);
        return false;
      }

      const perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
      setPermission(perm);

      if (perm !== 'granted' && !options?.subscribeIfMissing) {
        setIsSubscribed(false);
        return false;
      }

      const reg = await getReadyServiceWorkerRegistration();
      let sub = await reg.pushManager.getSubscription();

      if (!sub && !options?.subscribeIfMissing) {
        setIsSubscribed(false);
        return false;
      }

      const { publicKey } = await apiFetch<{ publicKey: string }>('/api/push/vapid-public-key');
      const keyBytes = urlBase64ToUint8Array(publicKey);

      let previousEndpoint: string | undefined;
      const keyMatches = sub
        ? isSubscriptionKeyMatching(sub.options?.applicationServerKey, publicKey)
        : false;

      if (sub && (options?.forceRenew || !keyMatches)) {
        previousEndpoint = sub.endpoint;
        await sub.unsubscribe().catch(() => {});
        sub = null;
      }

      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes,
        });
      }

      await apiFetch('/api/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({
          staffId,
          deviceId: deviceIdRef.current,
          previousEndpoint,
          subscription: sub.toJSON(),
          reminderBeforeDay,
          userAgent: navigator.userAgent,
        }),
      });

      await persistPushDeviceToFirestore(sub, reminderBeforeDay);
      lastAutoHealAtRef.current = Date.now();
      setIsSubscribed(true);
      return true;
    },
    [env.isSupported, uid, staffId, reminderBeforeDay, apiFetch, persistPushDeviceToFirestore]
  );

  // Check existing Service Worker subscription, auto-heal VAPID key mismatch or dropped subscription & sync with Firestore/server
  useEffect(() => {
    if (!env.isSupported || !uid || !staffId) {
      setIsSubscribed(false);
      return;
    }

    let cancelled = false;
    let coldBootRetryTimer: number | undefined;
    const perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    const shouldAutoRepair = prefsLoaded && perm === 'granted' && pushEnabledPref;

    (async () => {
      try {
        await syncSubscriptionWithServer({
          forceRenew: false,
          subscribeIfMissing: shouldAutoRepair,
        });
      } catch {
        if (!cancelled) {
          setIsSubscribed(false);
          if (shouldAutoRepair) {
            coldBootRetryTimer = window.setTimeout(() => {
              if (!cancelled) {
                void syncSubscriptionWithServer({
                  forceRenew: false,
                  subscribeIfMissing: true,
                }).catch(() => {});
              }
            }, 4000);
          }
        }
      }
    })();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      if (!prefsLoaded || !pushEnabledPref) return;
      const currentPerm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
      setPermission(currentPerm);
      if (currentPerm !== 'granted') return;
      const now = Date.now();
      if (now - lastAutoHealAtRef.current < 30_000) return;
      lastAutoHealAtRef.current = now;
      void syncSubscriptionWithServer({ forceRenew: false, subscribeIfMissing: true }).catch(() => {});
    };

    const handleOnline = () => {
      if (!prefsLoaded || !pushEnabledPref) return;
      const currentPerm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
      if (currentPerm !== 'granted') return;
      lastAutoHealAtRef.current = Date.now();
      void syncSubscriptionWithServer({ forceRenew: false, subscribeIfMissing: true }).catch(() => {});
    };

    const handleSwChange = (event: MessageEvent) => {
      const data = event.data as { type?: string } | undefined;
      if (data?.type === 'HCN_PUSH_SUBSCRIPTION_CHANGED') {
        void syncSubscriptionWithServer({ forceRenew: false, subscribeIfMissing: true }).catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleOnline);
    navigator.serviceWorker?.addEventListener('message', handleSwChange);

    return () => {
      cancelled = true;
      if (coldBootRetryTimer !== undefined) {
        window.clearTimeout(coldBootRetryTimer);
      }
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleOnline);
      navigator.serviceWorker?.removeEventListener('message', handleSwChange);
    };
  }, [env.isSupported, uid, staffId, prefsLoaded, pushEnabledPref, teamUidsKey, syncSubscriptionWithServer]);

  const saveFirestorePrefs = useCallback(
    async (nextPushEnabled: boolean, nextReminderBeforeDay: boolean) => {
      if (!uid || !staffId) return;
      setPushEnabledPref(nextPushEnabled);
      try {
        await setDoc(
          doc(db, 'userNotificationPrefs', uid),
          {
            uid,
            staffId,
            pushEnabled: nextPushEnabled,
            reminderBeforeDay: nextReminderBeforeDay,
            reminderHour: 18,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch {
        // Ignore transient write issues
      }
    },
    [uid, staffId]
  );

  const enablePushNotifications = useCallback(async () => {
    if (env.iosVersionUnsupported) {
      setErrorMsg(
        'Phiên bản iOS trên máy thấp hơn iOS 16.4 nên Apple chưa hỗ trợ thông báo đẩy web. Vui lòng cập nhật lên iOS 16.4 trở lên.'
      );
      return;
    }
    if (env.isIOSNeedsInstall) {
      setErrorMsg(
        env.isInAppBrowser
          ? 'Bạn đang mở trong trình duyệt nhúng (Zalo/Chrome/Messenger). Hãy sao chép liên kết, mở bằng Safari → Chia sẻ → Thêm vào Màn hình chính, rồi mở app từ biểu tượng vừa cài.'
          : 'Trên iPhone/iPad, hãy nhấn Chia sẻ → Thêm vào Màn hình chính, sau đó mở app từ Màn hình chính để bật thông báo nền.'
      );
      return;
    }
    if (!env.isSupported || !uid || !staffId) {
      setErrorMsg(
        'Trình duyệt hiện tại không hỗ trợ thông báo đẩy nền (hoặc đang ở chế độ duyệt web riêng tư / Ẩn danh).'
      );
      return;
    }

    setErrorMsg(null);
    setStatusMsg(null);
    setLoading(true);
    void unlockNotificationAudio();

    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== 'granted') {
        setErrorMsg(
          env.isIOS
            ? 'Quyền Thông báo trên iPhone đang bị từ chối. Hãy mở Cài đặt iPhone → HCN Staff (hoặc Safari) → Thông báo → bật Cho phép thông báo rồi thử lại.'
            : 'Bạn chưa cấp quyền Thông báo cho trình duyệt. Hãy bật quyền Thông báo trong cài đặt trình duyệt rồi thử lại.'
        );
        return;
      }

      await syncSubscriptionWithServer({ forceRenew: false, subscribeIfMissing: true });
      await saveFirestorePrefs(true, reminderBeforeDay);
      setStatusMsg(
        'Đã bật thông báo nền trên thiết bị này. Bạn sẽ nhận được thông báo ngay cả khi đóng ứng dụng.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể đăng ký thông báo nền cho thiết bị này.'
      );
    } finally {
      setLoading(false);
    }
  }, [
    env.iosVersionUnsupported,
    env.isIOSNeedsInstall,
    env.isInAppBrowser,
    env.isSupported,
    env.isIOS,
    uid,
    staffId,
    reminderBeforeDay,
    syncSubscriptionWithServer,
    saveFirestorePrefs,
  ]);

  const refreshPushSubscription = useCallback(async () => {
    if (!env.isSupported || !uid || !staffId) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setLoading(true);
    void unlockNotificationAudio();
    try {
      const perm = Notification.permission;
      setPermission(perm);
      if (perm !== 'granted') {
        await enablePushNotifications();
        return;
      }
      await syncSubscriptionWithServer({ forceRenew: true, subscribeIfMissing: true });
      await saveFirestorePrefs(true, reminderBeforeDay);
      setStatusMsg('Đã làm mới kết nối thông báo đẩy với máy chủ Apple / trình duyệt.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể làm mới kết nối thông báo.'
      );
    } finally {
      setLoading(false);
    }
  }, [
    env.isSupported,
    uid,
    staffId,
    reminderBeforeDay,
    enablePushNotifications,
    syncSubscriptionWithServer,
    saveFirestorePrefs,
  ]);

  const disablePushNotifications = useCallback(async () => {
    if (!env.isSupported || !uid) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setLoading(true);
    try {
      const reg = await getReadyServiceWorkerRegistration();
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await apiFetch('/api/push/unsubscribe', {
          method: 'POST',
          body: JSON.stringify({ endpoint: sub.endpoint }),
        }).catch(() => {});
        await sub.unsubscribe();
      }
      if (pushDocId) {
        await deleteDoc(doc(db, 'pushDevices', pushDocId)).catch(() => {});
      }
      await saveFirestorePrefs(false, reminderBeforeDay);
      setIsSubscribed(false);
      setStatusMsg('Đã tắt thông báo đẩy trên thiết bị này.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tắt thông báo đẩy.');
    } finally {
      setLoading(false);
    }
  }, [env.isSupported, uid, pushDocId, reminderBeforeDay, apiFetch, saveFirestorePrefs]);

  const toggleReminderBeforeDay = useCallback(
    async (nextValue: boolean) => {
      setReminderBeforeDay(nextValue);
      setErrorMsg(null);
      try {
        await apiFetch('/api/push/preferences', {
          method: 'PATCH',
          body: JSON.stringify({ reminderBeforeDay: nextValue }),
        }).catch(() => {});
        if (pushDocId) {
          await updateDoc(doc(db, 'pushDevices', pushDocId), {
            reminderBeforeDay: nextValue,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
        await saveFirestorePrefs(pushEnabledPref || isSubscribed, nextValue);
        setStatusMsg(
          nextValue
            ? 'Đã bật nhắc lịch khai trương trước 1 ngày lúc 18:00.'
            : 'Đã tạm tắt nhắc lịch trước 1 ngày.'
        );
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Không thể cập nhật cấu hình nhắc lịch.');
      }
    },
    [apiFetch, pushDocId, pushEnabledPref, isSubscribed, saveFirestorePrefs]
  );

  // Live 15-second countdown after scheduling a server-side delayed test push
  useEffect(() => {
    if (testCountdown === null) return;
    if (testCountdown <= 0) {
      setTestCountdown(null);
      setStatusMsg('Đã gửi thông báo thử nghiệm tới thiết bị của bạn.');
      return;
    }
    const timerId = window.setTimeout(() => {
      setTestCountdown((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);
    return () => window.clearTimeout(timerId);
  }, [testCountdown]);

  const sendTestPush = useCallback(async () => {
    if (testCountdown !== null && testCountdown > 0) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setTesting(true);
    void unlockNotificationAudio();
    try {
      if (env.isSupported && Notification.permission === 'granted') {
        await syncSubscriptionWithServer({ forceRenew: false, subscribeIfMissing: true }).catch(() => {});
      }

      const res = await apiFetch<PushTestResponse>('/api/push/test', {
        method: 'POST',
        body: JSON.stringify({ deviceId: deviceIdRef.current, delaySeconds: 15 }),
      });

      if (res.scheduled && (res.delaySeconds ?? 15) > 0) {
        const seconds = res.delaySeconds ?? 15;
        setTestCountdown(seconds);
        setStatusMsg(
          `Đã hẹn gửi thông báo thử sau ${seconds} giây — hãy đóng hoàn toàn tác vụ app ngay để kiểm thử thông báo nền.`
        );
      } else if (res.sentCount > 0) {
        setStatusMsg('Đã gửi thông báo thử nghiệm tới thiết bị của bạn.');
      } else if (res.failures && res.failures.length > 0) {
        const first = res.failures[0];
        if (first.pruned) {
          setIsSubscribed(false);
          setErrorMsg(
            `Mã nhận thông báo cũ trên thiết bị đã hết hạn (${first.host} HTTP ${first.statusCode}). Hãy bấm "Bật thông báo nền" để đăng ký lại.`
          );
        } else {
          setErrorMsg(
            `Máy chủ đẩy từ chối (${first.host} HTTP ${first.statusCode || '?'}): ${first.reason}. Hãy bấm "Làm mới kết nối".`
          );
        }
      } else {
        setErrorMsg('Không tìm thấy thiết bị đang đăng ký. Hãy bấm Bật thông báo nền trước.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gửi thông báo thử thất bại.');
    } finally {
      setTesting(false);
    }
  }, [apiFetch, env.isSupported, syncSubscriptionWithServer, testCountdown]);

  const recheckPermission = useCallback(() => {
    if (typeof Notification !== 'undefined') {
      setPermission(Notification.permission);
    }
    setErrorMsg(null);
    void syncSubscriptionWithServer({ forceRenew: false, subscribeIfMissing: false }).catch(() => {});
  }, [syncSubscriptionWithServer]);

  return {
    isSupported: env.isSupported,
    isIOS: env.isIOS,
    isInAppBrowser: env.isInAppBrowser,
    isStandalone: env.isStandalone,
    isIOSNeedsInstall: env.isIOSNeedsInstall,
    iosVersionUnsupported: env.iosVersionUnsupported,
    permission,
    isSubscribed,
    reminderBeforeDay,
    loading,
    testing,
    testCountdown,
    errorMsg,
    statusMsg,
    enablePushNotifications,
    refreshPushSubscription,
    disablePushNotifications,
    toggleReminderBeforeDay,
    sendTestPush,
    recheckPermission,
  };
}

export type UsePushNotificationsResult = ReturnType<typeof usePushNotifications>;

