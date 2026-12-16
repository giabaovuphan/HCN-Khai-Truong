import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import {
  clearStaticBrowserCaches,
  triggerServiceWorkerUpdates,
  unregisterAllServiceWorkers,
} from '../lib/pwaCacheReset';
import {
  APP_VERSION_TAG,
  formatAppVersionTag,
  isRemoteVersionNewer,
  serializeAutoReloadAttempt,
  shouldAutoReloadForVersion,
} from '../shared/appVersion';

const AUTO_RELOAD_GUARD_KEY = 'hcn_auto_reload_guard_v1';
const CHECK_THROTTLE_MS = 15_000;
const PERIODIC_CHECK_MS = 5 * 60_000;
const COUNTDOWN_SECONDS = 3;

export interface PendingAppUpdate {
  targetVersion: string;
  source: 'server' | 'sw';
}

export function useAppVersionSync() {
  const [pendingUpdate, setPendingUpdate] = useState<PendingAppUpdate | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isApplying, setIsApplying] = useState(false);

  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const updateSwFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const lastCheckMsRef = useRef<number>(0);
  const applyingRef = useRef<boolean>(false);
  const hadControllerRef = useRef<boolean>(
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator && Boolean(navigator.serviceWorker.controller)
  );

  const triggerUpdateAlert = useCallback((targetVersion: string, source: 'server' | 'sw') => {
    setPendingUpdate((prev) => {
      if (prev && prev.targetVersion === targetVersion) return prev;
      return { targetVersion, source };
    });

    let allowAuto = true;
    try {
      const stored = window.sessionStorage.getItem(AUTO_RELOAD_GUARD_KEY);
      allowAuto = shouldAutoReloadForVersion(targetVersion, Date.now(), stored);
    } catch {
      allowAuto = true;
    }

    setCountdown((prev) => {
      if (!allowAuto) return null;
      return prev !== null ? prev : COUNTDOWN_SECONDS;
    });
  }, []);

  const applyUpdate = useCallback(async () => {
    if (applyingRef.current) return;
    applyingRef.current = true;
    setIsApplying(true);

    const targetVersion = pendingUpdate?.targetVersion || APP_VERSION_TAG;
    try {
      window.sessionStorage.setItem(
        AUTO_RELOAD_GUARD_KEY,
        serializeAutoReloadAttempt(targetVersion, Date.now())
      );
    } catch {
      // Ignore sessionStorage errors
    }

    try {
      await clearStaticBrowserCaches();
      if (pendingUpdate?.source === 'server') {
        await Promise.race([
          unregisterAllServiceWorkers(),
          new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
        ]);
      } else if (updateSwFnRef.current) {
        await Promise.race([
          updateSwFnRef.current(true),
          new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
        ]);
      } else {
        await Promise.race([
          triggerServiceWorkerUpdates(),
          new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
        ]);
      }
    } catch {
      // Proceed to hard reload even if SW helper throws
    }

    window.location.reload();
  }, [pendingUpdate]);

  const checkForUpdates = useCallback(
    async (force = false) => {
      if (typeof window === 'undefined' || applyingRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      const now = Date.now();
      if (!force && now - lastCheckMsRef.current < CHECK_THROTTLE_MS) {
        return;
      }
      lastCheckMsRef.current = now;

      if (swRegistrationRef.current) {
        void swRegistrationRef.current.update().catch(() => {});
      }

      const probeVersionEndpoint = async (endpoint: string): Promise<string | null> => {
        try {
          const resp = await fetch(`${endpoint}?_t=${now}`, {
            cache: 'no-store',
            headers: { Accept: 'application/json' },
          });
          if (!resp.ok) return null;
          const contentType = (resp.headers.get('content-type') || '').toLowerCase();
          if (!contentType.includes('application/json')) return null;
          const data = (await resp.json()) as { version?: string };
          return typeof data?.version === 'string' ? data.version : null;
        } catch {
          return null;
        }
      };

      const remoteVersion =
        (await probeVersionEndpoint('/api/health')) ||
        (await probeVersionEndpoint('/version.json'));

      if (remoteVersion && isRemoteVersionNewer(APP_VERSION_TAG, remoteVersion)) {
        const formatted = formatAppVersionTag(remoteVersion);
        triggerUpdateAlert(formatted, 'server');
        return formatted;
      }
      return null;
    },
    [triggerUpdateAlert]
  );

  // Register Service Worker once and listen for controller changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;

    const notifySwUpdate = () => {
      void Promise.race([
        checkForUpdates(true),
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2000)),
      ])
        .then((detectedServerVersion) => {
          if (cancelled || detectedServerVersion) return;
          triggerUpdateAlert(APP_VERSION_TAG, 'sw');
        })
        .catch(() => {
          if (!cancelled) triggerUpdateAlert(APP_VERSION_TAG, 'sw');
        });
    };

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        notifySwUpdate();
      },
      onRegisteredSW(_swUrl, registration) {
        if (registration) {
          swRegistrationRef.current = registration;
          void registration.update().catch(() => {});
        }
      },
    });
    updateSwFnRef.current = updateSW;

    const handleControllerChange = () => {
      if (!hadControllerRef.current) {
        hadControllerRef.current = true;
        return;
      }
      notifySwUpdate();
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    }

    return () => {
      cancelled = true;
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      }
    };
  }, [checkForUpdates, triggerUpdateAlert]);

  // Check on boot, background resume, bfcache restore, reconnect, and periodic timer
  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      void checkForUpdates(true);
    }, 1200);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates(false);
      }
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        void checkForUpdates(true);
      }
    };

    const handleOnline = () => {
      void checkForUpdates(true);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('online', handleOnline);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates(false);
      }
    }, PERIODIC_CHECK_MS);

    return () => {
      window.clearTimeout(initialTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('online', handleOnline);
      window.clearInterval(intervalId);
    };
  }, [checkForUpdates]);

  // Auto-reload countdown when a new version is detected
  useEffect(() => {
    if (!pendingUpdate || countdown === null || isApplying) return;
    if (countdown <= 0) {
      void applyUpdate();
      return;
    }

    const timer = window.setTimeout(() => {
      setCountdown((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [pendingUpdate, countdown, isApplying, applyUpdate]);

  return {
    pendingUpdate,
    countdown,
    isApplying,
    applyUpdate,
  };
}
