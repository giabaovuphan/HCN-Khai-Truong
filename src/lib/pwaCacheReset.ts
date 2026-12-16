import { isRemoteVersionNewer } from '../shared/appVersion';

const BOOTED_VERSION_STORAGE_KEY = 'hcn_booted_app_version_v1';
const STALE_SW_CLEANUP_CUTOFF = '2.8.10';
export const PRESERVED_ASSET_CACHE_NAMES = new Set([
  'pdf-fonts-cache',
  'google-fonts-cache',
  'gstatic-fonts-cache',
  'osm-tiles-cache',
]);

export function shouldPreserveBrowserCache(cacheKey: string): boolean {
  return PRESERVED_ASSET_CACHE_NAMES.has(cacheKey);
}

export async function clearStaticBrowserCaches(options?: {
  includePersistentAssets?: boolean;
}): Promise<number> {
  if (typeof window === 'undefined' || !('caches' in window)) return 0;
  try {
    const keys = await window.caches.keys();
    const targets = options?.includePersistentAssets
      ? keys
      : keys.filter((key) => !shouldPreserveBrowserCache(key));
    await Promise.all(targets.map((key) => window.caches.delete(key)));
    return targets.length;
  } catch {
    return 0;
  }
}

export async function unregisterAllServiceWorkers(): Promise<number> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return 0;
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    const results = await Promise.allSettled(
      registrations.map((reg) => reg.unregister())
    );
    return results.filter((r) => r.status === 'fulfilled' && r.value).length;
  } catch {
    return 0;
  }
}

export async function triggerServiceWorkerUpdates(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.allSettled(
      registrations.map(async (reg) => {
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
        await reg.update();
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      })
    );
  } catch {
    // Ignore SW update errors
  }
}

export async function reconcileBootVersionAndCleanStaleCaches(
  currentVersionTag: string
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  let previousVersion: string | null = null;
  try {
    previousVersion = window.localStorage.getItem(BOOTED_VERSION_STORAGE_KEY);
  } catch {
    previousVersion = null;
  }

  // First-ever visit: record version tag without tearing down caches while SW is warming up
  if (previousVersion === null) {
    try {
      window.localStorage.setItem(BOOTED_VERSION_STORAGE_KEY, currentVersionTag);
    } catch {
      // Ignore localStorage quota/private-mode errors
    }
    return false;
  }

  const needsUpgradeCleanup =
    previousVersion !== currentVersionTag ||
    isRemoteVersionNewer(previousVersion, STALE_SW_CLEANUP_CUTOFF);

  if (!needsUpgradeCleanup) {
    return false;
  }

  await clearStaticBrowserCaches();
  await triggerServiceWorkerUpdates();

  try {
    window.localStorage.setItem(BOOTED_VERSION_STORAGE_KEY, currentVersionTag);
  } catch {
    // Ignore localStorage quota/private-mode errors
  }

  return true;
}

export async function forceRefreshPwaApplication(options?: {
  unregisterSw?: boolean;
}): Promise<void> {
  await clearStaticBrowserCaches();
  if (options?.unregisterSw) {
    await Promise.race([
      unregisterAllServiceWorkers(),
      new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
    ]);
  } else {
    await Promise.race([
      triggerServiceWorkerUpdates(),
      new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
    ]);
  }
  window.location.reload();
}
