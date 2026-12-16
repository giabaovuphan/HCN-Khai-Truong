import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import {execFileSync} from 'node:child_process';
import type {IncomingMessage, ServerResponse} from 'node:http';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const ROOT_DIR = import.meta.dirname;
let didSyncVersionThisProcess = false;

function syncAppVersionBeforeBuild(command: 'build' | 'serve'): void {
  const lifecycle = process.env.npm_lifecycle_event || '';
  if (
    command !== 'build' ||
    didSyncVersionThisProcess ||
    process.env.SKIP_AUTO_VERSION === '1' ||
    lifecycle === 'build' ||
    lifecycle === 'prebuild'
  ) {
    return;
  }
  didSyncVersionThisProcess = true;
  const scriptPath = path.resolve(ROOT_DIR, 'scripts/version-sync.ts');
  const tsxBin = path.resolve(ROOT_DIR, 'node_modules/.bin/tsx');
  if (!fs.existsSync(scriptPath) || !fs.existsSync(tsxBin)) {
    return;
  }
  try {
    execFileSync(tsxBin, [scriptPath], {cwd: ROOT_DIR, stdio: 'inherit'});
  } catch (err) {
    console.warn('[version-sync] Bỏ qua tự động đồng bộ phiên bản khi build:', err);
  }
}

function readPackageVersion(): string {
  try {
    const pkgRaw = fs.readFileSync(path.resolve(ROOT_DIR, 'package.json'), 'utf8');
    const parsed = JSON.parse(pkgRaw) as {version?: string};
    return typeof parsed.version === 'string' && parsed.version.trim() ? parsed.version.trim() : '3.3.0';
  } catch {
    return '3.3.0';
  }
}

function shouldDisableHttpCache(req: IncomingMessage): boolean {
  const cleanPath = (req.url || '').split('?')[0] || '';
  if (
    cleanPath === '/' ||
    cleanPath === '/index.html' ||
    cleanPath === '/sw.js' ||
    cleanPath === '/dev-sw.js' ||
    cleanPath === '/version.json' ||
    cleanPath.endsWith('.webmanifest')
  ) {
    return true;
  }
  const acceptHeader = typeof req.headers.accept === 'string' ? req.headers.accept : '';
  const hasFileExtension = path.posix.basename(cleanPath).includes('.');
  return acceptHeader.includes('text/html') && !hasFileExtension && !cleanPath.startsWith('/api/');
}

function applyNoStoreHeaders(res: ServerResponse): void {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

function attachNoStoreMiddleware(
  middlewares: {use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void}
): void {
  middlewares.use((req, res, next) => {
    const cleanPath = (req.url || '').split('?')[0] || '';
    if (cleanPath === '/version.json') {
      applyNoStoreHeaders(res);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({version: readPackageVersion()}));
      return;
    }
    if (shouldDisableHttpCache(req)) {
      applyNoStoreHeaders(res);
      const originalWriteHead = res.writeHead.bind(res);
      res.writeHead = ((...args: Parameters<ServerResponse['writeHead']>) => {
        applyNoStoreHeaders(res);
        return originalWriteHead(...args);
      }) as ServerResponse['writeHead'];
    }
    next();
  });
}

function readFirebaseClientConfig(): Record<string, string> {
  try {
    const raw = fs.readFileSync(path.resolve(ROOT_DIR, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const allowedKeys = [
      'projectId',
      'appId',
      'apiKey',
      'authDomain',
      'firestoreDatabaseId',
      'storageBucket',
      'messagingSenderId',
      'oAuthClientId',
    ];
    const clean: Record<string, string> = {};
    for (const key of allowedKeys) {
      const value = parsed[key];
      if (typeof value === 'string' && value.trim()) {
        clean[key] = value.trim();
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export default defineConfig(({command}) => {
  syncAppVersionBeforeBuild(command);
  const appVersion = readPackageVersion();
  return {
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
    },
    plugins: [
      {
        name: 'firebase-client-config-virtual-module',
        resolveId(id: string) {
          if (id === 'virtual:firebase-client-config') {
            return '\0virtual:firebase-client-config';
          }
          return undefined;
        },
        load(id: string) {
          if (id === '\0virtual:firebase-client-config') {
            return `export default ${JSON.stringify(readFirebaseClientConfig())};\n`;
          }
          return undefined;
        },
      },
      {
        name: 'pwa-no-store-headers',
        configureServer(server) {
          attachNoStoreMiddleware(server.middlewares);
        },
        configurePreviewServer(server) {
          attachNoStoreMiddleware(server.middlewares);
        },
      },
      react(),
      tailwindcss(),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.ts',
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'pwa-badge-96x96.png',
          'theme-init.js',
        ],
        manifest: {
          id: '/',
          name: 'HCN Staff',
          short_name: 'HCN Staff',
          description:
            'Ứng dụng HCN Staff quản lý nhân sự, chấm công quầy Takeaway và điều phối lịch khai trương theo thời gian thực trên desktop và mobile.',
          theme_color: '#1e1f20',
          background_color: '#f6f4ef',
          display: 'standalone',
          orientation: 'any',
          start_url: '/',
          scope: '/',
          lang: 'vi',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        injectManifest: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: ['**/assets/aistudio/!(Logo_HCN_Coffee_94717708.png)'],
        },
        devOptions: {
          enabled: true,
          type: 'module',
          navigateFallback: 'index.html',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(ROOT_DIR, 'dist');
          const srcAssets = path.resolve(ROOT_DIR, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(
              path.join(distDir, 'version.json'),
              JSON.stringify({version: appVersion}) + '\n',
              'utf8'
            );
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(ROOT_DIR, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/node_modules/react/') || id.includes('/node_modules/react-dom/')) {
              return 'vendor-react';
            }
            if (id.includes('/node_modules/firebase/') || id.includes('/node_modules/@firebase/')) {
              return 'vendor-firebase';
            }
            if (id.includes('/node_modules/leaflet/')) {
              return 'vendor-leaflet';
            }
            if (id.includes('/node_modules/lucide-react/') || id.includes('/node_modules/motion/')) {
              return 'vendor-ui';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio.
      hmr: false as const,
      ws: false as const,
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      fs: {
        deny: [
          '**/data/**',
          '**/*.db',
          '**/*.db-*',
          '**/*.sqlite*',
          '**/server.ts',
          '**/server.js',
          '**/firestore.rules*',
          '**/firebase-applet-config.json',
          '**/src/server/**',
          '**/scripts/**',
          '**/tests/**',
          '**/.env*',
          '**/.git/**',
        ],
      },
    },
  };
});
