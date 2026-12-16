import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst, NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

interface PrecacheManifestItem {
  url: string;
  revision: string | null;
}

declare global {
  interface Window {
    __WB_MANIFEST: Array<string | PrecacheManifestItem>;
  }
}

interface SwWindowClient {
  url: string;
  visibilityState?: 'visible' | 'hidden' | 'prerender';
  focus: () => Promise<SwWindowClient>;
  postMessage: (message: unknown) => void;
}

interface SwExtendableEvent extends Event {
  waitUntil(f: Promise<unknown>): void;
}

interface SwExtendableMessageEvent extends MessageEvent {
  waitUntil?: (f: Promise<unknown>) => void;
}

interface SwPushEvent extends SwExtendableEvent {
  data: {
    json: () => {
      title?: string;
      body?: string;
      url?: string;
      openingId?: string;
      convId?: string;
      channel?: string;
      broadcastId?: string;
      tag?: string;
      requiresConfirmation?: boolean;
    };
    text: () => string;
  } | null;
}

interface SwNotificationClickEvent extends SwExtendableEvent {
  notification: Notification & {
    data?: {
      url?: string;
      openingId?: string | null;
      convId?: string | null;
      channel?: string | null;
      broadcastId?: string | null;
    };
  };
  close?: () => void;
}

interface SwPushSubscriptionChangeEvent extends SwExtendableEvent {
  oldSubscription?: PushSubscription;
  newSubscription?: PushSubscription;
}

interface SwScope {
  __WB_MANIFEST: Array<string | PrecacheManifestItem>;
  location: Location;
  registration: ServiceWorkerRegistration;
  clients: {
    claim: () => Promise<void>;
    matchAll: (options?: { type?: 'window'; includeUncontrolled?: boolean }) => Promise<SwWindowClient[]>;
    openWindow: (url: string) => Promise<SwWindowClient | null>;
  };
  skipWaiting: () => Promise<void>;
  addEventListener: ((type: 'install' | 'activate', listener: (ev: SwExtendableEvent) => void) => void) &
    ((type: 'message', listener: (ev: SwExtendableMessageEvent) => void) => void) &
    ((type: 'push', listener: (ev: SwPushEvent) => void) => void) &
    ((type: 'notificationclick', listener: (ev: SwNotificationClickEvent) => void) => void) &
    ((type: 'pushsubscriptionchange', listener: (ev: SwPushSubscriptionChangeEvent) => void) => void);
}

const sw = self as unknown as SwScope;

function resolveSameOriginUrl(candidate: string | undefined, fallback: string): string {
  if (!candidate) return fallback;
  try {
    const parsed = new URL(candidate, sw.location.origin);
    if (parsed.origin === sw.location.origin) return parsed.href;
  } catch {
    // Reject malformed URLs and fall back safely
  }
  return fallback;
}

const navigationStrategy = new NetworkFirst({
  cacheName: 'app-shell-nav',
  networkTimeoutSeconds: 3,
  fetchOptions: {
    cache: 'no-store',
  },
  plugins: [
    new CacheableResponsePlugin({
      statuses: [0, 200],
    }),
  ],
});

// Always prefer fresh HTML shell from the server when online, falling back to precache offline
registerRoute(
  ({ request, url }) =>
    url.origin === sw.location.origin &&
    (request.mode === 'navigate' || url.pathname === '/index.html'),
  async (options) => {
    try {
      const response = await navigationStrategy.handle(options);
      if (response) return response;
    } catch {
      // Fall back to precached index.html offline
    }
    return (await matchPrecache('/index.html')) || Response.error();
  }
);

// Always prefer fresh Web App Manifest from the server when online
registerRoute(
  ({ url }) => url.origin === sw.location.origin && url.pathname.endsWith('.webmanifest'),
  new NetworkFirst({
    cacheName: 'app-manifest-cache',
    networkTimeoutSeconds: 3,
    fetchOptions: {
      cache: 'no-store',
    },
    plugins: [
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

const BRAND_ICON_PATHS = new Set([
  '/favicon.ico',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/pwa-badge-96x96.png',
]);

const brandIconStrategy = new NetworkFirst({
  cacheName: 'app-brand-icons',
  networkTimeoutSeconds: 3,
  fetchOptions: {
    cache: 'no-cache',
  },
  plugins: [
    new CacheableResponsePlugin({
      statuses: [0, 200],
    }),
  ],
});

// Always revalidate brand icons from the network when online so Android WebAPK / browsers refresh logos promptly, falling back to precache offline
registerRoute(
  ({ url }) => url.origin === sw.location.origin && BRAND_ICON_PATHS.has(url.pathname),
  async (options) => {
    try {
      const response = await brandIconStrategy.handle(options);
      if (response) return response;
    } catch {
      // Fall back to precached icon when offline
    }
    return (await matchPrecache(options.url.pathname)) || Response.error();
  }
);

// Never cache server API calls or version handshake endpoints
registerRoute(
  ({ url }) =>
    url.origin === sw.location.origin &&
    (url.pathname === '/version.json' || url.pathname.startsWith('/api/')),
  new NetworkOnly({
    fetchOptions: {
      cache: 'no-store',
    },
  })
);

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

sw.addEventListener('install', (event) => {
  event.waitUntil(sw.skipWaiting());
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(sw.clients.claim());
});

sw.addEventListener('message', (event) => {
  const payload = event.data as { type?: string } | undefined;
  if (payload?.type === 'SKIP_WAITING') {
    const activation = sw.skipWaiting();
    if (typeof event.waitUntil === 'function') {
      event.waitUntil(activation);
    } else {
      void activation;
    }
  }
});

// Cache local Vietnamese PDF font files on first export so offline PDF exports preserve diacritics
registerRoute(
  ({ url }) =>
    url.origin === sw.location.origin &&
    url.pathname.startsWith('/fonts/') &&
    /\.(ttf|otf|woff2?)$/i.test(url.pathname),
  new CacheFirst({
    cacheName: 'pdf-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 8,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

registerRoute(
  /^https:\/\/fonts\.googleapis\.com\/.*/i,
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

registerRoute(
  /^https:\/\/fonts\.gstatic\.com\/.*/i,
  new CacheFirst({
    cacheName: 'gstatic-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

registerRoute(
  /^https:\/\/[abc]\.tile\.openstreetmap\.org\/.*/i,
  new StaleWhileRevalidate({
    cacheName: 'osm-tiles-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 150,
        maxAgeSeconds: 60 * 60 * 24 * 7,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

// Background Web Push notification handler (runs even when app tab is closed or screen is locked)
sw.addEventListener('push', (event) => {
  const iconQuery =
    typeof __ICON_REVISION__ === 'string' && __ICON_REVISION__.trim()
      ? `?v=${encodeURIComponent(__ICON_REVISION__.trim())}`
      : '';
  const defaultIconUrl = new URL(`/pwa-192x192.png${iconQuery}`, sw.location.origin).href;
  const defaultBadgeUrl = new URL(`/pwa-badge-96x96.png${iconQuery}`, sw.location.origin).href;

  let payload: {
    title?: string;
    body?: string;
    url?: string;
    openingId?: string;
    convId?: string;
    channel?: string;
    broadcastId?: string;
    tag?: string;
    icon?: string;
    badge?: string;
    requiresConfirmation?: boolean;
  } = {};

  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      try {
        payload = {
          title: 'HCN Staff',
          body: event.data.text(),
        };
      } catch {
        payload = {};
      }
    }
  }

  const title = payload.title || 'HCN Staff';
  const body = payload.body || 'Bạn có cập nhật mới từ HCN Staff.';
  const iconUrl = resolveSameOriginUrl(payload.icon, defaultIconUrl);
  const badgeUrl = resolveSameOriginUrl(payload.badge, defaultBadgeUrl);
  const tag =
    payload.tag ||
    (payload.convId
      ? `hcn-chat-${payload.convId}-${Date.now().toString(36)}`
      : payload.broadcastId
      ? `hcn-bcast-${payload.broadcastId}`
      : payload.openingId
      ? `hcn-${payload.openingId}-${Date.now().toString(36)}`
      : `hcn-general-${Date.now().toString(36)}`);
  const requiresConfirmation = Boolean(payload.requiresConfirmation);

  const dataPayload = {
    url: payload.url || '/',
    openingId: payload.openingId || null,
    convId: payload.convId || null,
    channel: payload.channel || null,
    broadcastId: payload.broadcastId || null,
    requiresConfirmation,
  };

  const richOptions = {
    body,
    icon: iconUrl,
    badge: badgeUrl,
    tag,
    renotify: true,
    silent: false,
    requireInteraction: requiresConfirmation,
    timestamp: Date.now(),
    vibrate: requiresConfirmation ? [220, 90, 220, 90, 160] : [180, 80, 180],
    data: dataPayload,
  } as NotificationOptions & { vibrate?: number[]; renotify?: boolean; timestamp?: number };

  const showSafely = sw.registration
    .showNotification(title, richOptions)
    .catch(() =>
      sw.registration.showNotification(title, {
        body,
        icon: iconUrl,
        badge: badgeUrl,
        tag,
        renotify: true,
        data: dataPayload,
      } as NotificationOptions)
    )
    .catch(() =>
      sw.registration.showNotification(title, {
        body,
        data: dataPayload,
      })
    );

  const notifyClients = sw.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(sw.location.origin)) {
          client.postMessage({
            type: 'HCN_PUSH_RECEIVED',
            title,
            body,
            openingId: payload.openingId || null,
            convId: payload.convId || null,
            channel: payload.channel || null,
            broadcastId: payload.broadcastId || null,
            url: payload.url || '/',
            requiresConfirmation,
            tag,
          });
        }
      }
    })
    .catch(() => {});

  event.waitUntil(Promise.all([showSafely, notifyClients]));
});

// Notification click handler: focus open window or open the app to the linked opening/chat
sw.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const openingId = data.openingId || null;
  const convId = data.convId || null;
  const channel = data.channel || null;
  const broadcastId = data.broadcastId || null;
  const fallbackHomeUrl = new URL('/', sw.location.origin).href;
  const targetPath = convId
    ? `/?tab=messages&convId=${encodeURIComponent(convId)}`
    : channel === 'broadcast' || broadcastId
    ? `/?tab=messages&channel=broadcast${
        broadcastId ? `&broadcastId=${encodeURIComponent(broadcastId)}` : ''
      }`
    : openingId
    ? `/?openingId=${encodeURIComponent(openingId)}`
    : data.url || '/';
  const targetUrl = resolveSameOriginUrl(targetPath, fallbackHomeUrl);

  event.waitUntil(
    sw.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith(sw.location.origin)) {
            client.postMessage({
              type: 'HCN_OPEN_FROM_PUSH',
              openingId,
              convId,
              channel,
              broadcastId,
              url: targetPath,
            });
            return client.focus().catch(() => sw.clients.openWindow(targetUrl));
          }
        }
        return sw.clients.openWindow(targetUrl);
      })
      .catch(() => sw.clients.openWindow(targetUrl))
  );
});

// Automatically notify open tabs if Apple/browser rotates push subscription in the background
sw.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const key = event.oldSubscription?.options?.applicationServerKey;
        if (key && sw.registration.pushManager) {
          await sw.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: key,
          });
        }
      } catch {
        // Client will also refresh subscription on next open
      }
      const clientList = await sw.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .catch(() => []);
      for (const client of clientList) {
        if (client.url.startsWith(sw.location.origin)) {
          client.postMessage({ type: 'HCN_PUSH_SUBSCRIPTION_CHANGED' });
        }
      }
    })()
  );
});
