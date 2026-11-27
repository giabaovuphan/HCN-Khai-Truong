const PUSH_DEVICE_ID_KEY = 'hcn_push_device_id_v1';

export interface IOSPushEnvironment {
  isIOS: boolean;
  isInAppBrowser: boolean;
  isStandalone: boolean;
  isIOSNeedsInstall: boolean;
  iosVersionUnsupported: boolean;
  isSupported: boolean;
}

export function detectIOSPushEnvironment(params: {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
  isStandalone: boolean;
  hasNotification: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
}): IOSPushEnvironment {
  const ua = params.userAgent.toLowerCase();
  const isIOS =
    /iphone|ipad|ipod/.test(ua) ||
    (params.platform === 'MacIntel' && (params.maxTouchPoints || 0) > 1);

  const isInAppBrowser =
    isIOS &&
    /(crios|fxios|edgios|opios|zalo|fban|fbav|instagram|line\/|tiktok|micromessenger|gsa\/)/i.test(
      params.userAgent
    );

  let iosVersionUnsupported = false;
  if (isIOS) {
    const versionMatch = params.userAgent.match(/OS (\d+)[_.](\d+)/i);
    if (versionMatch) {
      const major = Number(versionMatch[1]);
      const minor = Number(versionMatch[2]);
      if (Number.isFinite(major) && Number.isFinite(minor)) {
        if (major < 16 || (major === 16 && minor < 4)) {
          iosVersionUnsupported = true;
        }
      }
    }
  }

  const isSupported =
    params.hasNotification && params.hasServiceWorker && params.hasPushManager;
  const isIOSNeedsInstall = isIOS && !params.isStandalone;

  return {
    isIOS,
    isInAppBrowser,
    isStandalone: params.isStandalone,
    isIOSNeedsInstall,
    iosVersionUnsupported,
    isSupported,
  };
}

export function getBrowserIOSPushEnvironment(): IOSPushEnvironment {
  if (typeof window === 'undefined') {
    return {
      isIOS: false,
      isInAppBrowser: false,
      isStandalone: false,
      isIOSNeedsInstall: false,
      iosVersionUnsupported: false,
      isSupported: false,
    };
  }

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  return detectIOSPushEnvironment({
    userAgent: window.navigator.userAgent || '',
    platform: window.navigator.platform || '',
    maxTouchPoints: window.navigator.maxTouchPoints || 0,
    isStandalone,
    hasNotification: 'Notification' in window,
    hasServiceWorker: 'serviceWorker' in navigator,
    hasPushManager: 'PushManager' in window,
  });
}

let volatileDeviceId: string | null = null;

export function getOrCreatePushDeviceId(): string {
  if (typeof window === 'undefined') return 'server';
  try {
    const existing = window.localStorage.getItem(PUSH_DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const generated = `dev_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    window.localStorage.setItem(PUSH_DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    if (!volatileDeviceId) {
      volatileDeviceId = `dev_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    }
    return volatileDeviceId;
  }
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = globalThis.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isSubscriptionKeyMatching(
  applicationServerKey: ArrayBuffer | null | undefined,
  expectedPublicKeyBase64: string
): boolean {
  if (!applicationServerKey || !expectedPublicKeyBase64) return false;
  try {
    const actual = new Uint8Array(applicationServerKey);
    const expected = urlBase64ToUint8Array(expectedPublicKeyBase64);
    if (actual.byteLength !== expected.byteLength) return false;
    for (let i = 0; i < actual.byteLength; i += 1) {
      if (actual[i] !== expected[i]) return false;
    }
    return true;
  } catch {
    return false;
  }
}
