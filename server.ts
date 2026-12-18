import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import compression from 'compression';
import { createRequire } from 'node:module';
import Database from 'better-sqlite3';
import type { PushSubscription as WebPushSubscription } from 'web-push';
import type * as WebPushNS from 'web-push';
import { createServer as createViteServer } from 'vite';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof WebPushNS;
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  isAllowedGoogleMapsUrl,
  isPrivateOrReservedIp,
  sanitizeSafeHttpUrl,
} from './src/lib/securityUtils.ts';
import {
  clampTestPushDelaySeconds,
  deduplicatePushSubscriptions,
  isPrunablePushFailure,
  normalizeVapidSubject,
} from './src/server/pushConfig.ts';
import { verifyCronSecret } from './src/server/cronAuth.ts';
import {
  composeSuggestedAddress,
  extractSafeCoordsFromGoogleMapsHtml,
  needsReverseAddressEnrichment,
  parseGoogleMapsCoordsWithPrecision,
} from './src/server/googleMapsUrlParser.ts';
import {
  type FirebaseTokenClaims,
  verifyFirebaseIdTokenWithProject,
} from './src/server/firebaseAuth.ts';
import {
  AUDIT_LOG_DAILY_QUOTA_PER_USER,
  AUDIT_LOG_DEFAULT_DISPLAY_DAYS,
  type AuditViewerContext,
  buildContentSecurityPolicy,
  canActorRecordAuditAction,
  canActorWriteScopedAuditTarget,
  canCallerViewAuditEntry,
  canCallerViewAuditLogs,
  filterScopedPushRecipients,
  isAllowedPushEndpoint,
  isBootstrapAdminEmailMatch,
  isSensitiveServerPath,
  resolveAuditModuleSafe,
  shouldApplyHsts,
  type StaffDispatchProfile,
  validateAuditLogPayload,
} from './src/server/securityHardening.ts';
import { FALLBACK_APP_VERSION } from './src/shared/appVersion.ts';
import {
  canAccessConfigTabRole,
  canApproveGoogleLinkRole,
  canCreateStaffRole,
  canManageCatalogRole,
  canSelectMultipleStoresRole,
  hasGlobalTakeawayAccessRole,
  inferAuditModuleFromAction,
  isChainOperatorRole,
  normalizeUserRole,
  resolveAllowedWorkspaces,
  resolveCanScheduleOpenings,
  resolveCanViewCatalogs,
  resolveDefaultWorkspace,
  sanitizeKioskIds,
  sanitizeStoreIds,
  VALID_AUDIT_MODULES,
  VALID_AUDIT_TARGET_TYPES,
} from './src/lib/firestoreValidation.ts';
import type {
  AppModuleId,
  AuditLogActionType,
  AuditLogChangeItem,
  AuditLogModule,
  AuditLogTargetType,
  DemoAccountSummary,
  DemoSessionInfo,
  SessionCapabilities,
  UserRole,
} from './src/shared/types.ts';
import {
  hashDemoPassword,
  isDemoAccountExpired,
  isValidDemoUsername,
  normalizeDemoUsername,
  signDemoToken,
  validateDemoPassword,
  verifyDemoPassword,
  verifyDemoToken,
} from './src/server/demoAuth.ts';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'app.db');

function readServerAppVersion(): string {
  try {
    const pkgRaw = fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8');
    const parsed = JSON.parse(pkgRaw) as { version?: string };
    return typeof parsed.version === 'string' && parsed.version.trim()
      ? parsed.version.trim()
      : FALLBACK_APP_VERSION;
  } catch {
    return FALLBACK_APP_VERSION;
  }
}

const SERVER_APP_VERSION = readServerAppVersion();

const BOOTSTRAP_ADMIN_EMAIL = (process.env.BOOTSTRAP_ADMIN_EMAIL || '')
  .trim()
  .toLowerCase();

function isBootstrapAdminEmail(email?: string | null): boolean {
  return isBootstrapAdminEmailMatch(BOOTSTRAP_ADMIN_EMAIL, email);
}

interface MemberAccessContext {
  isActive: boolean;
  role: UserRole;
  canScheduleOpenings: boolean;
  canEditGoOpening: boolean;
  canCreateStaff: boolean;
  canApproveGoogleLink: boolean;
  canManageTakeawayChain: boolean;
  canManageAssignedKiosks: boolean;
  canViewCatalogs: boolean;
  canManageCatalogs: boolean;
  assignedStoreIds: string[];
  assignedKioskIds: string[];
  allowedWorkspaces: AppModuleId[];
  defaultWorkspace: AppModuleId;
  staffId: string | null;
}

interface AuthedRequest extends Request {
  firebaseClaims?: FirebaseTokenClaims;
  firebaseToken?: string;
  memberAccess?: MemberAccessContext;
}

async function verifyFirebaseIdToken(token: string): Promise<FirebaseTokenClaims | null> {
  return verifyFirebaseIdTokenWithProject(token, firebaseConfig.projectId);
}

const memberAccessCache = new Map<string, { access: MemberAccessContext; expiresAt: number }>();

async function resolveMemberAccess(
  claims: FirebaseTokenClaims,
  token: string,
  bypassCache = false
): Promise<MemberAccessContext | null> {
  const isBootstrap = isBootstrapAdminEmail(claims.email);
  if (bypassCache) {
    memberAccessCache.delete(claims.uid);
  }
  const cached = memberAccessCache.get(claims.uid);
  if (!bypassCache && cached && cached.expiresAt > Date.now()) {
    return cached.access;
  }

  let docStaffId: string | null = null;
  try {
    const projectId = firebaseConfig.projectId;
    const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(dbId)}/documents/members/${encodeURIComponent(claims.uid)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    });

    if (resp.ok) {
      const docJson = (await resp.json()) as {
        fields?: {
          isActive?: { booleanValue?: boolean };
          role?: { stringValue?: string };
          canScheduleOpenings?: { booleanValue?: boolean };
          canViewCatalogs?: { booleanValue?: boolean };
          assignedStoreIds?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
          assignedKioskIds?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
          allowedWorkspaces?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
          defaultWorkspace?: { stringValue?: string };
          staffId?: { stringValue?: string };
        };
      };
      const isActive = docJson.fields?.isActive?.booleanValue === true;
      const rawRole = docJson.fields?.role?.stringValue;
      let role: UserRole = normalizeUserRole(rawRole);
      const rawCanSchedule = docJson.fields?.canScheduleOpenings?.booleanValue;
      const assignedStoreIds = sanitizeStoreIds(
        docJson.fields?.assignedStoreIds?.arrayValue?.values?.map((v) => v.stringValue || '') || []
      );
      const assignedKioskIds = sanitizeKioskIds(
        docJson.fields?.assignedKioskIds?.arrayValue?.values?.map((v) => v.stringValue || '') || []
      );
      const hasAllowedWorkspacesField = docJson.fields?.allowedWorkspaces !== undefined;
      const rawAllowedWorkspaces = hasAllowedWorkspacesField
        ? docJson.fields?.allowedWorkspaces?.arrayValue?.values?.map((v) => v.stringValue || '') || []
        : undefined;
      const allowedWorkspaces = resolveAllowedWorkspaces(rawAllowedWorkspaces);
      const defaultWorkspace = resolveDefaultWorkspace(
        docJson.fields?.defaultWorkspace?.stringValue,
        allowedWorkspaces
      );
      docStaffId = docJson.fields?.staffId?.stringValue || null;

      if (!isBootstrap && isActive && role !== 'admin') {
        try {
          const adminUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
            projectId
          )}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(claims.uid)}`;
          const adminResp = await fetch(adminUrl, {
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(3000),
          });
          if (adminResp.ok) {
            role = 'admin';
          }
        } catch {
          // Non-fatal fallback to member role
        }
      }

      const canScheduleOpenings = isBootstrap
        ? true
        : resolveCanScheduleOpenings(role, rawCanSchedule);
      const canEditGoOpening = isBootstrap || role === 'admin' || role === 'chain_manager';
      const canCreateStaff = isBootstrap || (isActive && canCreateStaffRole(role));
      const canApproveGoogleLink = isBootstrap || (isActive && canApproveGoogleLinkRole(role));
      const canManageTakeawayChain =
        isBootstrap || (isActive && hasGlobalTakeawayAccessRole(role));
      const canManageAssignedKiosks =
        canManageTakeawayChain ||
        (isActive &&
          (role === 'chain_manager' || role === 'store_manager' || role === 'shop_manager') &&
          (assignedKioskIds.length > 0 || assignedStoreIds.length > 0));
      const canManageCatalogs = isBootstrap || (isActive && canManageCatalogRole(role));
      const canViewCatalogs =
        canManageCatalogs ||
        (isActive &&
          resolveCanViewCatalogs(role, docJson.fields?.canViewCatalogs?.booleanValue));

      const access: MemberAccessContext = isBootstrap
        ? {
            isActive: true,
            role: 'admin',
            canScheduleOpenings: true,
            canEditGoOpening: true,
            canCreateStaff: true,
            canApproveGoogleLink: true,
            canManageTakeawayChain: true,
            canManageAssignedKiosks: true,
            canViewCatalogs: true,
            canManageCatalogs: true,
            assignedStoreIds: [],
            assignedKioskIds: [],
            allowedWorkspaces,
            defaultWorkspace,
            staffId: docStaffId,
          }
        : {
            isActive,
            role,
            canScheduleOpenings,
            canEditGoOpening,
            canCreateStaff,
            canApproveGoogleLink,
            canManageTakeawayChain,
            canManageAssignedKiosks,
            canViewCatalogs,
            canManageCatalogs,
            assignedStoreIds: canSelectMultipleStoresRole(role) ? assignedStoreIds : [],
            assignedKioskIds:
              role === 'chain_manager' || role === 'store_manager' ? assignedKioskIds : [],
            allowedWorkspaces,
            defaultWorkspace,
            staffId: docStaffId,
          };
      memberAccessCache.set(claims.uid, { access, expiresAt: Date.now() + 15_000 });
      return access;
    }

    if (resp.status === 404) {
      const access: MemberAccessContext = isBootstrap
        ? {
            isActive: true,
            role: 'admin',
            canScheduleOpenings: true,
            canEditGoOpening: true,
            canCreateStaff: true,
            canApproveGoogleLink: true,
            canManageTakeawayChain: true,
            canManageAssignedKiosks: true,
            canViewCatalogs: true,
            canManageCatalogs: true,
            assignedStoreIds: [],
            assignedKioskIds: [],
            allowedWorkspaces: ['opening'],
            defaultWorkspace: 'opening',
            staffId: null,
          }
        : {
            isActive: false,
            role: 'staff',
            canScheduleOpenings: false,
            canEditGoOpening: false,
            canCreateStaff: false,
            canApproveGoogleLink: false,
            canManageTakeawayChain: false,
            canManageAssignedKiosks: false,
            canViewCatalogs: false,
            canManageCatalogs: false,
            assignedStoreIds: [],
            assignedKioskIds: [],
            allowedWorkspaces: ['opening'],
            defaultWorkspace: 'opening',
            staffId: null,
          };
      memberAccessCache.set(claims.uid, { access, expiresAt: Date.now() + 15_000 });
      return access;
    }
  } catch {
    if (!isBootstrap) return null;
  }

  if (isBootstrap) {
    const fallback: MemberAccessContext = {
      isActive: true,
      role: 'admin',
      canScheduleOpenings: true,
      canEditGoOpening: true,
      canCreateStaff: true,
      canApproveGoogleLink: true,
      canManageTakeawayChain: true,
      canManageAssignedKiosks: true,
      canViewCatalogs: true,
      canManageCatalogs: true,
      assignedStoreIds: [],
      assignedKioskIds: [],
      allowedWorkspaces: ['opening'],
      defaultWorkspace: 'opening',
      staffId: docStaffId,
    };
    memberAccessCache.set(claims.uid, { access: fallback, expiresAt: Date.now() + 15_000 });
    return fallback;
  }

  return null;
}

async function requireFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
    return;
  }

  const claims = await verifyFirebaseIdToken(token);
  if (!claims) {
    res.status(401).json({ error: 'Không thể xác thực phiên Firebase.' });
    return;
  }

  req.firebaseClaims = claims;
  req.firebaseToken = token;
  next();
}

async function requireActiveMember(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  if (!req.firebaseClaims || !req.firebaseToken) {
    res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
    return;
  }
  const access = await resolveMemberAccess(req.firebaseClaims, req.firebaseToken);
  if (!access || !access.isActive) {
    res.status(403).json({ error: 'Tài khoản chưa được kích hoạt trong hệ thống.' });
    return;
  }
  req.memberAccess = access;
  next();
}

async function requireAdminMember(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  if (!req.firebaseClaims || !req.firebaseToken) {
    res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
    return;
  }
  const access = await resolveMemberAccess(req.firebaseClaims, req.firebaseToken);
  const isBootstrap = isBootstrapAdminEmail(req.firebaseClaims.email);
  if (!isBootstrap && (!access || !access.isActive || access.role !== 'admin')) {
    res.status(403).json({ error: 'Chỉ Quản trị viên (Admin) mới được phép quản lý tài khoản Demo.' });
    return;
  }
  if (access) {
    req.memberAccess = access;
  }
  next();
}

async function requireOpeningScheduler(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  if (!req.firebaseClaims || !req.firebaseToken) {
    res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
    return;
  }
  const access = await resolveMemberAccess(req.firebaseClaims, req.firebaseToken);
  if (!access || !access.isActive) {
    res.status(403).json({ error: 'Tài khoản chưa được kích hoạt trong hệ thống.' });
    return;
  }
  if (!access.canScheduleOpenings) {
    res.status(403).json({ error: 'Tài khoản của bạn chưa được cấp quyền tạo hoặc xếp lịch khai trương.' });
    return;
  }
  req.memberAccess = access;
  next();
}

function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const key = req.firebaseClaims?.uid || req.ip || 'anon';
    const now = Date.now();
    const cutoff = now - windowMs;
    const timestamps = (hits.get(key) || []).filter((t) => t > cutoff);
    if (timestamps.length >= maxRequests) {
      res.status(429).json({ error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít giây.' });
      return;
    }
    timestamps.push(now);
    hits.set(key, timestamps);
    if (hits.size > 500) {
      for (const [k, v] of hits.entries()) {
        if (v.length === 0 || v[v.length - 1] <= cutoff) {
          hits.delete(k);
        }
      }
    }
    next();
  };
}



function isValidCoordPair(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001)
  );
}

function extractPlaceQueryFromGoogleMapsUrl(urlStr: string): string {
  try {
    const u = new URL(urlStr);
    const placeMatch = u.pathname.match(/\/maps\/place\/([^/]+)/);
    if (placeMatch && placeMatch[1]) {
      const decoded = decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')).trim();
      if (decoded && !/^-?\d+\.\d+,-?\d+\.\d+$/.test(decoded)) {
        return decoded;
      }
    }
    const qParam = u.searchParams.get('q') || u.searchParams.get('query') || '';
    if (qParam && !/^-?\d+\.\d+,-?\d+\.\d+$/.test(qParam.trim())) {
      return qParam.trim();
    }
  } catch {
    // Ignore malformed URL
  }
  return '';
}

function extractPlaceQueryFromHtml(html: string): string {
  const ogUrlMatch = html.match(/<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i);
  if (ogUrlMatch?.[1]) {
    const q = extractPlaceQueryFromGoogleMapsUrl(ogUrlMatch[1]);
    if (q) return q;
  }
  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  if (titleMatch?.[1]) {
    const clean = titleMatch[1]
      .replace(/\s*[-–|]\s*Google Maps.*$/i, '')
      .replace(/&amp;/g, '&')
      .trim();
    if (clean && clean.toLowerCase() !== 'google maps') {
      return clean;
    }
  }
  return '';
}

function buildVietnameseAddressQueries(rawQuery: string): string[] {
  const clean = rawQuery.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const candidates: string[] = [clean];

  const parts = clean.split(',').map((p) => p.trim()).filter(Boolean);
  // If first part looks like a shop/brand name (doesn't start with digit or "Số") and there are >= 2 parts, try address parts
  if (parts.length >= 2) {
    const withoutBrand = parts.slice(1).join(', ');
    candidates.push(withoutBrand);

    // Normalize house number ranges like "213-215 Vườn Lài" -> "213 Vườn Lài"
    const normalizedRange = withoutBrand.replace(/\b(\d+)\s*[-–]\s*\d+\b/g, '$1');
    if (normalizedRange !== withoutBrand) {
      candidates.push(normalizedRange);
    }

    // Strip leading house number as street+ward fallback
    const streetOnly = withoutBrand.replace(/^(?:số\s*)?\d+[a-zA-Z]?(?:\/\d+[a-zA-Z]?)*\s+/i, '');
    if (streetOnly && streetOnly !== withoutBrand) {
      candidates.push(streetOnly);
    }
  }

  const normalizedFull = clean.replace(/\b(\d+)\s*[-–]\s*\d+\b/g, '$1');
  if (normalizedFull !== clean) {
    candidates.push(normalizedFull);
  }

  return Array.from(new Set(candidates.filter((c) => c.length >= 3)));
}

interface GeocodeCandidate {
  displayName: string;
  lat: number;
  lng: number;
}

async function geocodeAddressCandidates(queryText: string): Promise<GeocodeCandidate[]> {
  const q = queryText.trim();
  if (!q || q.length < 2) return [];

  // Query OpenStreetMap Nominatim + Photon (Vietnam-focused, no API key required)
  const results: GeocodeCandidate[] = [];
  const seenKey = new Set<string>();

  const pushUnique = (item: GeocodeCandidate) => {
    if (!isValidCoordPair(item.lat, item.lng) || !item.displayName) return;
    const key = `${item.lat.toFixed(4)}_${item.lng.toFixed(4)}`;
    if (!seenKey.has(key)) {
      seenKey.add(key);
      results.push(item);
    }
  };

  try {
    const [nomResp, photonResp] = await Promise.allSettled([
      fetch(
        `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&countrycodes=vn&q=${encodeURIComponent(
          q
        )}`,
        {
          headers: {
            'User-Agent': 'HCNKhaiTruong/1.0 (internal-scheduler)',
            'Accept-Language': 'vi,en',
          },
        }
      ),
      fetch(
        `https://photon.komoot.io/api/?limit=5&lat=14.0583&lon=108.2772&q=${encodeURIComponent(
          q.toLowerCase().includes('việt nam') || q.toLowerCase().includes('vietnam')
            ? q
            : `${q}, Vietnam`
        )}`
      ),
    ]);

    if (photonResp.status === 'fulfilled' && photonResp.value.ok) {
      const pJson = (await photonResp.value.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: {
            name?: string;
            housenumber?: string;
            street?: string;
            district?: string;
            city?: string;
            state?: string;
            country?: string;
          };
        }>;
      };
      for (const f of pJson.features || []) {
        const coords = f.geometry?.coordinates;
        const props = f.properties || {};
        if (!coords || coords.length < 2) continue;
        const streetLine = [props.housenumber, props.street].filter(Boolean).join(' ').trim();
        const label = [props.name, streetLine, props.district, props.city || props.state]
          .filter((x, i, arr) => x && arr.indexOf(x) === i)
          .join(', ');
        pushUnique({
          displayName: label || q,
          lat: Number(coords[1]),
          lng: Number(coords[0]),
        });
      }
    }

    if (nomResp.status === 'fulfilled' && nomResp.value.ok) {
      const nJson = (await nomResp.value.json()) as Array<{
        display_name: string;
        lat: string;
        lon: string;
      }>;
      for (const item of nJson) {
        pushUnique({
          displayName: item.display_name,
          lat: Number(item.lat),
          lng: Number(item.lon),
        });
      }
    }
  } catch {
    // Ignore transient network errors
  }

  return results.slice(0, 6);
}

async function reverseGeocodeCoords(lat: number, lng: number): Promise<string> {
  try {
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
      {
        headers: {
          'User-Agent': 'HCNKhaiTruong/1.0 (internal-scheduler)',
          'Accept-Language': 'vi,en',
        },
        signal: AbortSignal.timeout(2500),
      }
    );
    if (resp.ok) {
      const data = (await resp.json()) as { display_name?: string };
      if (data.display_name) return data.display_name;
    }
  } catch {
    // Ignore reverse lookup errors or timeouts
  }
  return '';
}

async function assertPublicGoogleMapsHost(urlStr: string): Promise<URL> {
  if (!isAllowedGoogleMapsUrl(urlStr)) {
    throw new Error('UNSUPPORTED_MAPS_URL');
  }
  const parsed = new URL(urlStr);
  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrReservedIp(host) === false && /^[\d.]+$/.test(host)) {
    throw new Error('IP_LITERAL_NOT_ALLOWED');
  }
  const records = await dns.lookup(host, { all: true });
  if (!records || records.length === 0) {
    throw new Error('DNS_RESOLUTION_FAILED');
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('BLOCKED_PRIVATE_TARGET');
    }
  }
  return parsed;
}

async function readBoundedText(response: globalThis.Response, maxBytes = 512 * 1024): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) {
    return (await response.text()).slice(0, maxBytes);
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        chunks.push(value.subarray(0, Math.max(0, value.byteLength - (total - maxBytes))));
        break;
      }
      chunks.push(value);
    }
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

async function resolveGoogleMapsSafely(initialUrl: string): Promise<{ finalUrl: string; bodyText: string }> {
  let currentUrl = initialUrl;
  const maxHops = 5;

  for (let hop = 0; hop <= maxHops; hop++) {
    await assertPublicGoogleMapsHost(currentUrl);
    const resp = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
      },
    });

    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('location');
      await resp.body?.cancel().catch(() => {});
      if (!location) {
        return { finalUrl: currentUrl, bodyText: '' };
      }
      const nextUrl = new URL(location, currentUrl).toString();
      if (!isAllowedGoogleMapsUrl(nextUrl)) {
        throw new Error('UNSAFE_REDIRECT_TARGET');
      }
      currentUrl = nextUrl;
      continue;
    }

    const bodyText = await readBoundedText(resp, 512 * 1024);
    return { finalUrl: resp.url || currentUrl, bodyText };
  }

  throw new Error('TOO_MANY_REDIRECTS');
}

async function startServer(): Promise<void> {
  const isProduction = process.env.NODE_ENV === 'production';
  const cspHeaderValue = buildContentSecurityPolicy(isProduction);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Content-Security-Policy', cspHeaderValue);
    if (shouldApplyHsts(isProduction, req.secure, req.headers['x-forwarded-proto'])) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });
  // Block direct access to local DB, server sources, rules, scripts, tests, and config across ALL modes (dev & prod)
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (isSensitiveServerPath(req.originalUrl || req.path || '', { isProduction })) {
      res.status(404).type('text/plain').send('Not Found');
      return;
    }
    next();
  });
  app.use(compression({ threshold: 1024 }));
  app.use(express.json({ limit: '2mb' }));

  const geocodeLimiter = createRateLimiter(30, 60_000);
  const pushLimiter = createRateLimiter(30, 60_000);
  const auditLimiter = createRateLimiter(60, 60_000);

  const server = http.createServer(app);

  // --- PERSISTENT WEB PUSH, AUDIT LOGS & 18:00 REMINDER STORE ---
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const pushDb = new Database(DB_PATH);
  pushDb.pragma('busy_timeout = 5000');
  try {
    pushDb.pragma('journal_mode = WAL');
    pushDb.pragma('synchronous = NORMAL');
  } catch {
    pushDb.pragma('journal_mode = DELETE');
  }
  pushDb.exec(`
    CREATE TABLE IF NOT EXISTS push_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      endpoint TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      staff_id TEXT NOT NULL,
      device_id TEXT NOT NULL DEFAULT '',
      subscription_json TEXT NOT NULL,
      user_agent TEXT NOT NULL,
      reminder_before_day INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS reminder_schedules (
      opening_id TEXT PRIMARY KEY,
      customer_name TEXT NOT NULL,
      location_name TEXT NOT NULL,
      address TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT NOT NULL,
      recipient_staff_ids_json TEXT NOT NULL,
      per_date_staff_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sent_reminders (
      reminder_key TEXT PRIMARY KEY,
      sent_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_uid TEXT NOT NULL,
      actor_user_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      module TEXT NOT NULL DEFAULT 'config',
      action_type TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      target_label TEXT NOT NULL,
      store_id TEXT NOT NULL DEFAULT '',
      kiosk_id TEXT NOT NULL DEFAULT '',
      opening_id TEXT NOT NULL DEFAULT '',
      changes_json TEXT NOT NULL DEFAULT '[]',
      summary TEXT NOT NULL,
      source_ip TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS chat_mute_states (
      uid TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      is_muted INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (uid, target_type, target_id)
    );
    CREATE TABLE IF NOT EXISTS demo_accounts (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT NOT NULL DEFAULT '',
      login_count INTEGER NOT NULL DEFAULT 0,
      last_used_at TEXT NOT NULL DEFAULT '',
      created_by_uid TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_uid ON audit_logs (actor_uid, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_push_subscriptions_uid ON push_subscriptions (uid);
    CREATE INDEX IF NOT EXISTS idx_push_subscriptions_staff_id ON push_subscriptions (staff_id);
    CREATE INDEX IF NOT EXISTS idx_push_subscriptions_staff_reminder ON push_subscriptions (staff_id, reminder_before_day);
    CREATE INDEX IF NOT EXISTS idx_sent_reminders_sent_at ON sent_reminders (sent_at);
    CREATE INDEX IF NOT EXISTS idx_chat_mute_states_target ON chat_mute_states (target_type, target_id, is_muted);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_demo_accounts_username ON demo_accounts (username);
  `);

  const pushSubColumns = pushDb
    .prepare('PRAGMA table_info(push_subscriptions)')
    .all() as Array<{ name: string }>;
  if (!pushSubColumns.some((col) => col.name === 'device_id')) {
    pushDb.exec("ALTER TABLE push_subscriptions ADD COLUMN device_id TEXT NOT NULL DEFAULT ''");
  }
  // Clean up any stale duplicate endpoints for the same (uid, device_id), keeping only the newest row
  try {
    pushDb.exec(`
      DELETE FROM push_subscriptions
      WHERE device_id != ''
        AND EXISTS (
          SELECT 1
          FROM push_subscriptions AS newer
          WHERE newer.uid = push_subscriptions.uid
            AND newer.device_id = push_subscriptions.device_id
            AND (
              newer.updated_at > push_subscriptions.updated_at
              OR (newer.updated_at = push_subscriptions.updated_at AND newer.rowid > push_subscriptions.rowid)
            )
        );
    `);
  } catch {
    // Ignore cleanup errors on startup
  }

  const auditLogColumns = pushDb
    .prepare('PRAGMA table_info(audit_logs)')
    .all() as Array<{ name: string }>;
  const existingAuditCols = new Set(auditLogColumns.map((col) => col.name));
  if (!existingAuditCols.has('module')) {
    pushDb.exec("ALTER TABLE audit_logs ADD COLUMN module TEXT NOT NULL DEFAULT 'config'");
  }
  if (!existingAuditCols.has('store_id')) {
    pushDb.exec("ALTER TABLE audit_logs ADD COLUMN store_id TEXT NOT NULL DEFAULT ''");
  }
  if (!existingAuditCols.has('kiosk_id')) {
    pushDb.exec("ALTER TABLE audit_logs ADD COLUMN kiosk_id TEXT NOT NULL DEFAULT ''");
  }
  if (!existingAuditCols.has('opening_id')) {
    pushDb.exec("ALTER TABLE audit_logs ADD COLUMN opening_id TEXT NOT NULL DEFAULT ''");
  }
  if (!existingAuditCols.has('changes_json')) {
    pushDb.exec("ALTER TABLE audit_logs ADD COLUMN changes_json TEXT NOT NULL DEFAULT '[]'");
  }
  pushDb.exec(`
    CREATE INDEX IF NOT EXISTS idx_audit_logs_module ON audit_logs (module, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_opening_id ON audit_logs (opening_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_kiosk_id ON audit_logs (kiosk_id, created_at DESC);
  `);

  function pruneAuditLogsRetention(): void {
    // Permanent audit log retention policy: keep all audit_logs rows indefinitely
    // without time-based or row-count auto-pruning.
  }
  pruneAuditLogsRetention();

  function getOrCreateVapidKeys(): { publicKey: string; privateKey: string } {
    const envPub = (process.env.VAPID_PUBLIC_KEY || '').trim();
    const envPriv = (process.env.VAPID_PRIVATE_KEY || '').trim();
    if (envPub && envPriv) {
      return { publicKey: envPub, privateKey: envPriv };
    }

    const rowPub = pushDb.prepare("SELECT value FROM push_config WHERE key = 'vapid_public_key'").get() as
      | { value: string }
      | undefined;
    const rowPriv = pushDb.prepare("SELECT value FROM push_config WHERE key = 'vapid_private_key'").get() as
      | { value: string }
      | undefined;
    if (rowPub?.value && rowPriv?.value) {
      return { publicKey: rowPub.value, privateKey: rowPriv.value };
    }

    const generated = webpush.generateVAPIDKeys();
    const upsert = pushDb.prepare(
      'INSERT INTO push_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    );
    upsert.run('vapid_public_key', generated.publicKey);
    upsert.run('vapid_private_key', generated.privateKey);
    console.info(
      '[Push] Đã sinh cặp khóa VAPID mới vào data/app.db (gitignored). Chạy "npm run vapid:rotate" để lấy giá trị cấu hình vào Secrets.'
    );
    return generated;
  }

  const vapidKeys = getOrCreateVapidKeys();
  const vapidSubject = normalizeVapidSubject(process.env.VAPID_SUBJECT, process.env.APP_URL);
  webpush.setVapidDetails(vapidSubject, vapidKeys.publicKey, vapidKeys.privateKey);

  function getOrCreateDemoHmacSecret(): string {
    const envSecret = (process.env.DEMO_SESSION_SECRET || '').trim();
    if (envSecret.length >= 24) return envSecret;
    const row = pushDb
      .prepare("SELECT value FROM push_config WHERE key = 'demo_hmac_secret'")
      .get() as { value: string } | undefined;
    if (row?.value && row.value.length >= 32) {
      return row.value;
    }
    const secret = crypto.randomBytes(32).toString('hex');
    pushDb
      .prepare(
        'INSERT INTO push_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
      )
      .run('demo_hmac_secret', secret);
    return secret;
  }

  const demoHmacSecret = getOrCreateDemoHmacSecret();
  const demoLoginLimiter = createRateLimiter(12, 5 * 60 * 1000);

  interface StoredDemoAccountRow {
    id: string;
    username: string;
    display_name: string;
    password_hash: string;
    note: string;
    is_active: number;
    expires_at: string;
    login_count: number;
    last_used_at: string;
    created_by_uid: string;
    created_at: string;
    updated_at: string;
  }

  function mapDemoAccountRow(row: StoredDemoAccountRow): DemoAccountSummary {
    return {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      note: row.note || '',
      isActive: row.is_active === 1,
      expiresAt: row.expires_at || '',
      loginCount: Number(row.login_count || 0),
      lastUsedAt: row.last_used_at || '',
      createdByUid: row.created_by_uid || '',
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  interface StoredSubRow {
    endpoint: string;
    uid: string;
    staff_id: string;
    device_id?: string;
    subscription_json: string;
    reminder_before_day: number;
    firestore_doc_id?: string;
    updated_at?: string;
  }

  interface PushFailureDetail {
    statusCode: number;
    host: string;
    reason: string;
    pruned: boolean;
  }

  function cachePushRowInSqlite(row: StoredSubRow): void {
    try {
      const cleanDeviceId = (row.device_id || '').trim();
      if (row.uid && cleanDeviceId) {
        pushDb
          .prepare('DELETE FROM push_subscriptions WHERE uid = ? AND device_id = ? AND endpoint != ?')
          .run(row.uid, cleanDeviceId, row.endpoint);
      }
      pushDb
        .prepare(
          `INSERT INTO push_subscriptions (endpoint, uid, staff_id, device_id, subscription_json, user_agent, reminder_before_day, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(endpoint) DO UPDATE SET
             uid = excluded.uid,
             staff_id = excluded.staff_id,
             device_id = CASE WHEN excluded.device_id != '' THEN excluded.device_id ELSE push_subscriptions.device_id END,
             subscription_json = excluded.subscription_json,
             reminder_before_day = excluded.reminder_before_day,
             updated_at = excluded.updated_at`
        )
        .run(
          row.endpoint,
          row.uid,
          row.staff_id,
          cleanDeviceId,
          row.subscription_json,
          'firestore-sync',
          row.reminder_before_day ? 1 : 0,
          row.updated_at || new Date().toISOString()
        );
    } catch {
      // Best-effort local cache hydration
    }
  }

  async function queryFirestorePushDevices(
    bearerToken: string | undefined,
    options: {
      filterUid?: string;
      callerUid?: string;
      targetStaffIds?: string[];
      isBootstrap?: boolean;
      queryAll?: boolean;
    }
  ): Promise<StoredSubRow[]> {
    if (!bearerToken) return [];
    const projectId = firebaseConfig.projectId;
    const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
    const runQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(dbId)}/documents:runQuery`;

    const buildBody = (useStaffInFilter: boolean) => {
      if (options.filterUid) {
        return {
          structuredQuery: {
            from: [{ collectionId: 'pushDevices' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'uid' },
                op: 'EQUAL',
                value: { stringValue: options.filterUid },
              },
            },
          },
        };
      }
      if (options.queryAll) {
        return {
          structuredQuery: {
            from: [{ collectionId: 'pushDevices' }],
          },
        };
      }
      if (useStaffInFilter && options.targetStaffIds && options.targetStaffIds.length > 0) {
        return {
          structuredQuery: {
            from: [{ collectionId: 'pushDevices' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'staffId' },
                op: 'IN',
                value: {
                  arrayValue: {
                    values: options.targetStaffIds.slice(0, 30).map((id) => ({ stringValue: id })),
                  },
                },
              },
            },
          },
        };
      }
      return {
        structuredQuery: {
          from: [{ collectionId: 'pushDevices' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'teamUids' },
              op: 'ARRAY_CONTAINS',
              value: { stringValue: options.callerUid || '' },
            },
          },
        },
      };
    };

    const parseRows = (
      items: Array<{
        document?: {
          name?: string;
          fields?: {
            id?: { stringValue?: string };
            uid?: { stringValue?: string };
            staffId?: { stringValue?: string };
            deviceId?: { stringValue?: string };
            endpoint?: { stringValue?: string };
            p256dh?: { stringValue?: string };
            auth?: { stringValue?: string };
            reminderBeforeDay?: { booleanValue?: boolean };
            updatedAt?: { timestampValue?: string; stringValue?: string };
          };
        };
      }>
    ): StoredSubRow[] => {
      const parsed: StoredSubRow[] = [];
      for (const item of items) {
        const doc = item.document;
        const f = doc?.fields;
        if (!f) continue;
        const endpoint = sanitizeSafeHttpUrl(f.endpoint?.stringValue, 1000);
        const uid = String(f.uid?.stringValue || '').trim();
        const staffId = String(f.staffId?.stringValue || '').trim();
        const deviceId = String(f.deviceId?.stringValue || '').trim();
        const p256dh = String(f.p256dh?.stringValue || '').trim();
        const authKey = String(f.auth?.stringValue || '').trim();
        if (!endpoint || !isAllowedPushEndpoint(endpoint) || !uid || !staffId || !p256dh || !authKey) {
          continue;
        }
        if (options.targetStaffIds && options.targetStaffIds.length > 0 && !options.targetStaffIds.includes(staffId)) {
          continue;
        }
        const docId =
          String(f.id?.stringValue || '').trim() ||
          (doc?.name ? doc.name.split('/').pop() || '' : '');
        const updatedAt =
          String(f.updatedAt?.timestampValue || f.updatedAt?.stringValue || '').trim() ||
          new Date().toISOString();
        const row: StoredSubRow = {
          endpoint,
          uid,
          staff_id: staffId,
          device_id: deviceId,
          subscription_json: JSON.stringify({
            endpoint,
            keys: { p256dh, auth: authKey },
          }),
          reminder_before_day: f.reminderBeforeDay?.booleanValue === false ? 0 : 1,
          firestore_doc_id: docId || undefined,
          updated_at: updatedAt,
        };
        cachePushRowInSqlite(row);
        parsed.push(row);
      }
      return parsed;
    };

    try {
      const resp = await fetch(runQueryUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${bearerToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(buildBody(Boolean(options.isBootstrap && !options.filterUid))),
        signal: AbortSignal.timeout(5000),
      });
      if (!resp.ok) return [];
      const json = (await resp.json()) as Parameters<typeof parseRows>[0];
      return parseRows(Array.isArray(json) ? json : []);
    } catch {
      return [];
    }
  }

  function mergeUniquePushRows(primary: StoredSubRow[], secondary: StoredSubRow[]): StoredSubRow[] {
    return deduplicatePushSubscriptions(primary, secondary);
  }

  async function pruneFirestorePushDocs(
    bearerToken: string | undefined,
    docIds: string[]
  ): Promise<void> {
    if (!bearerToken || docIds.length === 0) return;
    const projectId = firebaseConfig.projectId;
    const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
    await Promise.allSettled(
      docIds.map((docId) =>
        fetch(
          `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
            projectId
          )}/databases/${encodeURIComponent(dbId)}/documents/pushDevices/${encodeURIComponent(docId)}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${bearerToken}` },
            signal: AbortSignal.timeout(4000),
          }
        )
      )
    );
  }

  async function sendPushToSubscriptions(
    rows: StoredSubRow[],
    payload: {
      title: string;
      body: string;
      openingId?: string;
      convId?: string;
      channel?: string;
      broadcastId?: string;
      url?: string;
      tag?: string;
      requiresConfirmation?: boolean;
    },
    pruneAuth?: { bearerToken?: string; callerUid?: string; isAdmin?: boolean }
  ): Promise<{ sentCount: number; totalTargets: number; failures: PushFailureDetail[] }> {
    if (rows.length === 0) {
      return { sentCount: 0, totalTargets: 0, failures: [] };
    }
    const uniqueSuffix = Date.now().toString(36);
    const message = JSON.stringify({
      title: payload.title,
      body: payload.body,
      openingId: payload.openingId || '',
      convId: payload.convId || '',
      channel: payload.channel || '',
      broadcastId: payload.broadcastId || '',
      url: payload.url || '/',
      icon: '/pwa-192x192.png',
      badge: '/pwa-badge-96x96.png',
      tag:
        payload.tag ||
        (payload.convId
          ? `hcn-chat-${payload.convId}-${uniqueSuffix}`
          : payload.broadcastId
          ? `hcn-bcast-${payload.broadcastId}`
          : payload.openingId
          ? `hcn-${payload.openingId}-${uniqueSuffix}`
          : `hcn-general-${uniqueSuffix}`),
      requiresConfirmation: Boolean(payload.requiresConfirmation),
    });

    let sentCount = 0;
    const failures: PushFailureDetail[] = [];
    const firestoreDocsToPrune: string[] = [];

    await Promise.allSettled(
      rows.map(async (row) => {
        if (!isAllowedPushEndpoint(row.endpoint)) {
          pushDb.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(row.endpoint);
          failures.push({
            statusCode: 400,
            host: 'disallowed-host',
            reason: 'Blocked disallowed push endpoint host',
            pruned: true,
          });
          return;
        }
        try {
          const sub = JSON.parse(row.subscription_json) as WebPushSubscription;
          if (!sub?.endpoint || !isAllowedPushEndpoint(sub.endpoint) || sub.endpoint !== row.endpoint) {
            pushDb.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(row.endpoint);
            failures.push({
              statusCode: 400,
              host: 'disallowed-host',
              reason: 'Blocked malformed push subscription endpoint',
              pruned: true,
            });
            return;
          }
          await webpush.sendNotification(sub, message, {
            TTL: 86400,
            urgency: 'high',
          });
          sentCount += 1;
        } catch (err) {
          const pushErr = err as { statusCode?: number; body?: string; message?: string };
          const statusCode = Number(pushErr.statusCode || 0);
          const rawBody = String(pushErr.body || pushErr.message || '').slice(0, 200);
          let host = 'push-service';
          try {
            host = new URL(row.endpoint).hostname;
          } catch {
            host = 'push-service';
          }

          const shouldPrune = isPrunablePushFailure(statusCode, rawBody);

          if (shouldPrune) {
            pushDb.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(row.endpoint);
            if (
              row.firestore_doc_id &&
              pruneAuth?.bearerToken &&
              (pruneAuth.isAdmin || row.uid === pruneAuth.callerUid)
            ) {
              firestoreDocsToPrune.push(row.firestore_doc_id);
            }
          }

          failures.push({
            statusCode,
            host,
            reason: rawBody || `HTTP ${statusCode || 'error'}`,
            pruned: shouldPrune,
          });
        }
      })
    );

    if (firestoreDocsToPrune.length > 0 && pruneAuth?.bearerToken) {
      await pruneFirestorePushDocs(pruneAuth.bearerToken, firestoreDocsToPrune);
    }

    if (failures.length > 0) {
      const summary = failures
        .slice(0, 3)
        .map((f) => `${f.host} HTTP ${f.statusCode || '?'} (${f.pruned ? 'pruned' : 'kept'}): ${f.reason}`)
        .join(' | ');
      console.warn(`[Push] Failed ${failures.length}/${rows.length} target(s): ${summary}`);
    }

    return { sentCount, totalTargets: rows.length, failures };
  }

  function getVietnamTimeState(): { todayVN: string; tomorrowVN: string; hourVN: number } {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
    const year = Number(get('year'));
    const month = Number(get('month'));
    const day = Number(get('day'));
    const hourVN = Number(get('hour')) % 24;

    const todayDate = new Date(Date.UTC(year, month - 1, day));
    const tomorrowDate = new Date(Date.UTC(year, month - 1, day + 1));
    const fmt = (d: Date) => d.toISOString().slice(0, 10);

    return {
      todayVN: fmt(todayDate),
      tomorrowVN: fmt(tomorrowDate),
      hourVN,
    };
  }

  interface ReminderRunResult {
    tomorrowVN: string;
    hourVN: number;
    checkedSchedules: number;
    sentCount: number;
    skippedAlreadySent: number;
  }

  async function runDaily18ReminderCheck(options?: {
    ignoreHourGate?: boolean;
  }): Promise<ReminderRunResult> {
    const { tomorrowVN, hourVN } = getVietnamTimeState();
    // Send 1-day-before reminders starting at 18:00 Vietnam time (Asia/Ho_Chi_Minh)
    if (!options?.ignoreHourGate && hourVN < 18) {
      return {
        tomorrowVN,
        hourVN,
        checkedSchedules: 0,
        sentCount: 0,
        skippedAlreadySent: 0,
      };
    }

    const activeRows = pushDb
      .prepare("SELECT * FROM reminder_schedules WHERE status = 'active'")
      .all() as Array<{
      opening_id: string;
      customer_name: string;
      location_name: string;
      address: string;
      start_date: string;
      end_date: string;
      recipient_staff_ids_json: string;
      per_date_staff_json: string;
    }>;

    let checkedSchedules = 0;
    let sentCount = 0;
    let skippedAlreadySent = 0;

    for (const op of activeRows) {
      let perDateStaff: Record<string, string[]> = {};
      let fallbackStaff: string[] = [];
      try {
        perDateStaff = JSON.parse(op.per_date_staff_json || '{}') as Record<string, string[]>;
        fallbackStaff = JSON.parse(op.recipient_staff_ids_json || '[]') as string[];
      } catch {
        continue;
      }

      const hasExplicitTomorrow = Object.prototype.hasOwnProperty.call(perDateStaff, tomorrowVN);
      const staffForTomorrow = hasExplicitTomorrow && Array.isArray(perDateStaff[tomorrowVN])
        ? perDateStaff[tomorrowVN]
        : [];
      const isOpeningStartTomorrow = op.start_date === tomorrowVN;
      if (!hasExplicitTomorrow && !isOpeningStartTomorrow) {
        continue;
      }

      const targetStaffIds = Array.from(
        new Set(
          hasExplicitTomorrow
            ? staffForTomorrow
            : isOpeningStartTomorrow
            ? fallbackStaff
            : []
        )
      );
      if (targetStaffIds.length === 0) continue;
      checkedSchedules += 1;

      const ddmm = `${tomorrowVN.slice(8, 10)}/${tomorrowVN.slice(5, 7)}`;
      const title = `Nhắc lịch khai trương ngày mai (${ddmm})`;
      const body = `${op.customer_name} — ${op.location_name}${
        op.address ? ` (${op.address})` : ''
      }. Vui lòng chuẩn bị cho lịch ngày mai.`;

      for (const staffId of targetStaffIds) {
        const reminderKey = `${op.opening_id}|${tomorrowVN}|${staffId}`;
        const alreadySent = pushDb
          .prepare('SELECT reminder_key FROM sent_reminders WHERE reminder_key = ?')
          .get(reminderKey);
        if (alreadySent) {
          skippedAlreadySent += 1;
          continue;
        }

        const subs = pushDb
          .prepare(
            'SELECT * FROM push_subscriptions WHERE staff_id = ? AND reminder_before_day = 1'
          )
          .all(staffId) as StoredSubRow[];

        if (subs.length > 0) {
          const delivery = await sendPushToSubscriptions(subs, {
            title,
            body,
            openingId: op.opening_id,
            tag: `hcn-reminder-${op.opening_id}-${tomorrowVN}`,
          });
          if (delivery.sentCount > 0) {
            sentCount += delivery.sentCount;
            pushDb
              .prepare('INSERT OR IGNORE INTO sent_reminders (reminder_key, sent_at) VALUES (?, ?)')
              .run(reminderKey, new Date().toISOString());
          }
        }
      }
    }

    return {
      tomorrowVN,
      hourVN,
      checkedSchedules,
      sentCount,
      skippedAlreadySent,
    };
  }

  function isManagerOrAdminPushRole(role: string): boolean {
    return (
      role === 'admin' ||
      role === 'owner' ||
      role === 'chain_manager' ||
      role === 'store_manager' ||
      role === 'shop_manager'
    );
  }

  async function hydrateRemindersFromCloud(
    bearerToken: string,
    callerUid: string,
    canManageAll: boolean,
    canHydrateAllDevices = canManageAll
  ): Promise<{ schedulesHydrated: number; sentHydrated: number; devicesHydrated: number }> {
    const projectId = firebaseConfig.projectId;
    const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
    const runQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(dbId)}/documents:runQuery`;

    const buildScopedQuery = (collectionId: string) => ({
      structuredQuery: {
        from: [{ collectionId }],
        ...(canManageAll
          ? {}
          : {
              where: {
                fieldFilter: {
                  field: { fieldPath: 'teamUids' },
                  op: 'ARRAY_CONTAINS',
                  value: { stringValue: callerUid },
                },
              },
            }),
      },
    });

    const devices = canHydrateAllDevices
      ? await queryFirestorePushDevices(bearerToken, {
          callerUid,
          isBootstrap: true,
          queryAll: true,
        })
      : await queryFirestorePushDevices(bearerToken, {
          filterUid: callerUid,
        });

    // Hydrate caller's own chat mute states so muted threads stay muted across server restarts
    try {
      const muteResp = await fetch(runQueryUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${bearerToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'userChatStates' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'uid' },
                op: 'EQUAL',
                value: { stringValue: callerUid },
              },
            },
          },
        }),
        signal: AbortSignal.timeout(4000),
      });
      if (muteResp.ok) {
        const muteItems = (await muteResp.json()) as Array<{
          document?: {
            fields?: {
              targetType?: { stringValue?: string };
              targetId?: { stringValue?: string };
              isMuted?: { booleanValue?: boolean };
            };
          };
        }>;
        const upsertMute = pushDb.prepare(
          `INSERT INTO chat_mute_states (uid, target_type, target_id, is_muted, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(uid, target_type, target_id) DO UPDATE SET
             is_muted = excluded.is_muted,
             updated_at = excluded.updated_at`
        );
        const nowIso = new Date().toISOString();
        const txMute = pushDb.transaction(() => {
          for (const item of Array.isArray(muteItems) ? muteItems : []) {
            const f = item.document?.fields;
            if (!f) continue;
            const rawType = String(f.targetType?.stringValue || '').trim();
            const targetType =
              rawType === 'broadcast_inbox'
                ? 'broadcast_inbox'
                : rawType === 'conversation'
                ? 'conversation'
                : '';
            const rawTargetId = String(f.targetId?.stringValue || '').trim().slice(0, 128);
            const targetId =
              targetType === 'broadcast_inbox'
                ? 'global'
                : /^[a-zA-Z0-9_-]+$/.test(rawTargetId)
                ? rawTargetId
                : '';
            if (!targetType || !targetId) continue;
            upsertMute.run(callerUid, targetType, targetId, f.isMuted?.booleanValue === true ? 1 : 0, nowIso);
          }
        });
        txMute();
      }
    } catch {
      // Best-effort mute state hydration
    }

    let schedulesHydrated = 0;
    let sentHydrated = 0;

    if (!canHydrateAllDevices) {
      return {
        schedulesHydrated: 0,
        sentHydrated: 0,
        devicesHydrated: devices.length,
      };
    }

    try {
      const schedResp = await fetch(runQueryUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${bearerToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(buildScopedQuery('reminderSchedules')),
        signal: AbortSignal.timeout(5000),
      });

      if (schedResp.ok) {
        const items = (await schedResp.json()) as Array<{
          document?: {
            name?: string;
            fields?: {
              openingId?: { stringValue?: string };
              customerName?: { stringValue?: string };
              locationName?: { stringValue?: string };
              address?: { stringValue?: string };
              startDate?: { stringValue?: string };
              endDate?: { stringValue?: string };
              status?: { stringValue?: string };
              recipientStaffIds?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
              perDateStaff?: {
                mapValue?: {
                  fields?: Record<
                    string,
                    { arrayValue?: { values?: Array<{ stringValue?: string }> } }
                  >;
                };
              };
            };
          };
        }>;

        const upsertSched = pushDb.prepare(
          `INSERT INTO reminder_schedules (
             opening_id, customer_name, location_name, address, start_date, end_date, status,
             recipient_staff_ids_json, per_date_staff_json, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(opening_id) DO UPDATE SET
             customer_name = excluded.customer_name,
             location_name = excluded.location_name,
             address = excluded.address,
             start_date = excluded.start_date,
             end_date = excluded.end_date,
             status = excluded.status,
             recipient_staff_ids_json = excluded.recipient_staff_ids_json,
             per_date_staff_json = excluded.per_date_staff_json,
             updated_at = excluded.updated_at`
        );

        const nowIso = new Date().toISOString();
        const hydratedIds: string[] = [];

        const tx = pushDb.transaction(() => {
          for (const item of Array.isArray(items) ? items : []) {
            const f = item.document?.fields;
            if (!f) continue;
            const openingId = String(
              f.openingId?.stringValue || item.document?.name?.split('/').pop() || ''
            ).trim();
            const startDate = String(f.startDate?.stringValue || '').trim();
            const endDate = String(f.endDate?.stringValue || '').trim();
            if (!openingId || !/^[a-zA-Z0-9_-]+$/.test(openingId)) continue;
            if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) continue;

            const recipientStaffIds = (f.recipientStaffIds?.arrayValue?.values || [])
              .map((v) => String(v.stringValue || '').trim())
              .filter(Boolean)
              .slice(0, 100);

            const perDateStaff: Record<string, string[]> = {};
            const perDateFields = f.perDateStaff?.mapValue?.fields || {};
            for (const [dateKey, arrField] of Object.entries(perDateFields)) {
              if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
              perDateStaff[dateKey] = (arrField?.arrayValue?.values || [])
                .map((v) => String(v.stringValue || '').trim())
                .filter(Boolean)
                .slice(0, 100);
            }

            hydratedIds.push(openingId);
            schedulesHydrated += 1;
            upsertSched.run(
              openingId,
              String(f.customerName?.stringValue || '').slice(0, 160),
              String(f.locationName?.stringValue || '').slice(0, 160),
              String(f.address?.stringValue || '').slice(0, 400),
              startDate,
              endDate,
              f.status?.stringValue === 'cancelled' ? 'cancelled' : 'active',
              JSON.stringify(recipientStaffIds),
              JSON.stringify(perDateStaff),
              nowIso
            );
          }

          if (canManageAll && hydratedIds.length > 0) {
            const placeholders = hydratedIds.map(() => '?').join(',');
            pushDb
              .prepare(`DELETE FROM reminder_schedules WHERE opening_id NOT IN (${placeholders})`)
              .run(...hydratedIds);
          }
        });
        tx();
      }
    } catch {
      // Best-effort Firestore schedule hydration
    }

    try {
      const sentResp = await fetch(runQueryUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${bearerToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(buildScopedQuery('sentReminders')),
        signal: AbortSignal.timeout(5000),
      });

      if (sentResp.ok) {
        const items = (await sentResp.json()) as Array<{
          document?: {
            fields?: {
              openingId?: { stringValue?: string };
              workDate?: { stringValue?: string };
              staffId?: { stringValue?: string };
              sentAt?: { timestampValue?: string; stringValue?: string };
            };
          };
        }>;
        const insertSent = pushDb.prepare(
          'INSERT OR IGNORE INTO sent_reminders (reminder_key, sent_at) VALUES (?, ?)'
        );
        const tx = pushDb.transaction(() => {
          for (const item of Array.isArray(items) ? items : []) {
            const f = item.document?.fields;
            if (!f) continue;
            const openingId = String(f.openingId?.stringValue || '').trim();
            const workDate = String(f.workDate?.stringValue || '').trim();
            const staffId = String(f.staffId?.stringValue || '').trim();
            if (!openingId || !workDate || !staffId) continue;
            const sentAt =
              String(f.sentAt?.timestampValue || f.sentAt?.stringValue || '') ||
              new Date().toISOString();
            insertSent.run(`${openingId}|${workDate}|${staffId}`, sentAt);
            sentHydrated += 1;
          }
        });
        tx();
      }
    } catch {
      // Best-effort sent ledger hydration
    }

    return {
      schedulesHydrated,
      sentHydrated,
      devicesHydrated: devices.length,
    };
  }

  const SENT_REMINDER_RETENTION_DAYS = 120;
  let lastReminderPruneMs = 0;
  const pruneOldSentReminders = (): void => {
    const nowMs = Date.now();
    if (nowMs - lastReminderPruneMs < 6 * 60 * 60 * 1000) return;
    lastReminderPruneMs = nowMs;
    try {
      const cutoffIso = new Date(nowMs - SENT_REMINDER_RETENTION_DAYS * 86_400_000).toISOString();
      pushDb.prepare('DELETE FROM sent_reminders WHERE sent_at < ?').run(cutoffIso);
    } catch {
      // Ignore cleanup failures; will retry on the next window
    }
  };

  // Run reminder check & retention prune 5 seconds after boot and every 60 seconds thereafter
  setTimeout(() => {
    pruneOldSentReminders();
    void runDaily18ReminderCheck().catch(() => {});
  }, 5000);
  setInterval(() => {
    pruneOldSentReminders();
    void runDaily18ReminderCheck().catch(() => {});
  }, 60 * 1000);

  // --- HEALTH & VERSION PROBES ---
  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json({ ok: true, status: 'ok', version: SERVER_APP_VERSION });
  });

  app.get('/version.json', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json({ version: SERVER_APP_VERSION });
  });

  // --- SERVER-AUTHORITATIVE SESSION CAPABILITIES (NO SECRETS OR EMAILS EXPOSED) ---
  app.get('/api/auth/session-context', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const claims = req.firebaseClaims!;
    const bypassCache = req.query.refresh === '1';
    const isBootstrapSession = isBootstrapAdminEmail(claims.email);
    const access = await resolveMemberAccess(claims, req.firebaseToken!, bypassCache);

    const accessRole: UserRole = isBootstrapSession
      ? 'admin'
      : access?.role || 'staff';
    const isActiveMemberSession = Boolean(access?.isActive);
    const canManageSchedule = Boolean(isActiveMemberSession && isChainOperatorRole(accessRole));
    const canManageTakeawayChain = Boolean(
      isActiveMemberSession && (isBootstrapSession || hasGlobalTakeawayAccessRole(accessRole))
    );
    const assignedStoreIds =
      isActiveMemberSession && canSelectMultipleStoresRole(accessRole)
        ? access?.assignedStoreIds || []
        : [];
    const assignedKioskIds =
      isActiveMemberSession && (accessRole === 'chain_manager' || accessRole === 'store_manager')
        ? access?.assignedKioskIds || []
        : [];
    const canManageAssignedKiosks = Boolean(
      canManageTakeawayChain ||
        (isActiveMemberSession &&
          (accessRole === 'chain_manager' || accessRole === 'store_manager' || accessRole === 'shop_manager') &&
          (assignedKioskIds.length > 0 || assignedStoreIds.length > 0))
    );

    const allowedWorkspaces = access?.allowedWorkspaces ?? ['opening'];
    const defaultWorkspace = resolveDefaultWorkspace(access?.defaultWorkspace, allowedWorkspaces);
    const canAccessConfigTab = Boolean(
      isActiveMemberSession && canAccessConfigTabRole(accessRole)
    );

    const canManageCatalogs = Boolean(
      isActiveMemberSession && (isBootstrapSession || canManageCatalogRole(accessRole))
    );
    const canViewCatalogs = Boolean(
      isActiveMemberSession && (canManageCatalogs || access?.canViewCatalogs)
    );

    const payload: SessionCapabilities = {
      isActive: isActiveMemberSession,
      role: accessRole,
      canManageSchedule,
      canScheduleOpenings: Boolean(isActiveMemberSession && access?.canScheduleOpenings),
      canEditGoOpening: Boolean(isActiveMemberSession && access?.canEditGoOpening),
      canCreateStaff: Boolean(isActiveMemberSession && (access?.canCreateStaff ?? canCreateStaffRole(accessRole))),
      canApproveGoogleLink: Boolean(
        isActiveMemberSession && (access?.canApproveGoogleLink ?? canApproveGoogleLinkRole(accessRole))
      ),
      canManageUsers: Boolean(isActiveMemberSession && accessRole === 'admin'),
      canAccessConfigTab,
      canViewCatalogs,
      canManageCatalogs,
      canManageTakeawayChain,
      canManageAssignedKiosks,
      assignedStoreIds,
      assignedKioskIds,
      allowedWorkspaces,
      defaultWorkspace,
      isBootstrapSession,
      staffId: access?.staffId || null,
    };
    res.json(payload);
  });

  // --- DEMO SANDBOX ACCOUNT AUTHENTICATION & ADMIN MANAGEMENT ---
  app.post('/api/demo/login', demoLoginLimiter, (req: Request, res: Response) => {
    const username = normalizeDemoUsername(req.body?.username);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!isValidDemoUsername(username) || !password) {
      res.status(400).json({ error: 'Vui lòng nhập tên đăng nhập và mật khẩu Demo hợp lệ.' });
      return;
    }

    const row = pushDb
      .prepare('SELECT * FROM demo_accounts WHERE username = ?')
      .get(username) as StoredDemoAccountRow | undefined;

    if (!row || !verifyDemoPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu Demo không đúng.' });
      return;
    }

    if (row.is_active !== 1) {
      res.status(403).json({ error: 'Tài khoản Demo này đang tạm khóa bởi Quản trị viên.' });
      return;
    }

    const { todayVN } = getVietnamTimeState();
    if (isDemoAccountExpired(row.expires_at, todayVN)) {
      res.status(403).json({ error: 'Tài khoản Demo này đã hết hạn trải nghiệm.' });
      return;
    }

    const nowIso = new Date().toISOString();
    pushDb
      .prepare('UPDATE demo_accounts SET login_count = login_count + 1, last_used_at = ?, updated_at = ? WHERE id = ?')
      .run(nowIso, nowIso, row.id);

    const { token, claims } = signDemoToken(
      {
        accountId: row.id,
        username: row.username,
        displayName: row.display_name,
      },
      demoHmacSecret
    );

    const session: DemoSessionInfo = {
      token,
      accountId: row.id,
      username: row.username,
      displayName: row.display_name,
      expiresAt: row.expires_at || '',
      issuedAt: claims.iat,
      tokenExpiresAt: claims.exp,
    };
    res.json({ ok: true, session });
  });

  app.get('/api/demo/session', (req: Request, res: Response) => {
    const authHeader = String(req.headers.authorization || '');
    const headerToken = String(req.headers['x-demo-token'] || '').trim();
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : headerToken;
    const claims = verifyDemoToken(token, demoHmacSecret);
    if (!claims) {
      res.status(401).json({ error: 'Phiên Demo đã hết hạn hoặc không hợp lệ.' });
      return;
    }

    const row = pushDb
      .prepare('SELECT * FROM demo_accounts WHERE id = ? AND username = ?')
      .get(claims.accountId, claims.username) as StoredDemoAccountRow | undefined;
    if (!row || row.is_active !== 1) {
      res.status(401).json({ error: 'Tài khoản Demo đã bị khóa hoặc xóa.' });
      return;
    }
    const { todayVN } = getVietnamTimeState();
    if (isDemoAccountExpired(row.expires_at, todayVN)) {
      res.status(401).json({ error: 'Tài khoản Demo đã hết hạn trải nghiệm.' });
      return;
    }

    const session: DemoSessionInfo = {
      token,
      accountId: row.id,
      username: row.username,
      displayName: row.display_name,
      expiresAt: row.expires_at || '',
      issuedAt: claims.iat,
      tokenExpiresAt: claims.exp,
    };
    res.json({ ok: true, session });
  });

  app.get('/api/demo/accounts', requireFirebaseAuth, requireAdminMember, (_req: AuthedRequest, res: Response) => {
    const rows = pushDb
      .prepare('SELECT * FROM demo_accounts ORDER BY created_at DESC')
      .all() as StoredDemoAccountRow[];
    res.json({ accounts: rows.map(mapDemoAccountRow) });
  });

  app.post('/api/demo/accounts', requireFirebaseAuth, requireAdminMember, (req: AuthedRequest, res: Response) => {
    const username = normalizeDemoUsername(req.body?.username);
    const password = validateDemoPassword(req.body?.password);
    const displayName = String(req.body?.displayName || '').trim().slice(0, 80);
    const note = String(req.body?.note || '').trim().slice(0, 240);
    const expiresAtRaw = String(req.body?.expiresAt || '').trim();
    const isActive = req.body?.isActive === false ? 0 : 1;

    if (!isValidDemoUsername(username)) {
      res.status(400).json({
        error: 'Tên đăng nhập Demo chỉ gồm 3–32 ký tự chữ thường, số hoặc dấu ".", "_", "-".',
      });
      return;
    }
    if (!password) {
      res.status(400).json({ error: 'Mật khẩu Demo phải từ 6 đến 128 ký tự.' });
      return;
    }
    if (expiresAtRaw && !/^\d{4}-\d{2}-\d{2}$/.test(expiresAtRaw)) {
      res.status(400).json({ error: 'Ngày hết hạn phải theo định dạng hợp lệ (YYYY-MM-DD).' });
      return;
    }

    const existing = pushDb.prepare('SELECT id FROM demo_accounts WHERE username = ?').get(username) as
      | { id: string }
      | undefined;
    if (existing) {
      res.status(409).json({ error: `Tên đăng nhập "${username}" đã tồn tại.` });
      return;
    }

    const id = `demo_${crypto.randomBytes(6).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const passwordHash = hashDemoPassword(password);
    const finalDisplayName = displayName || `Khách Demo · ${username}`;
    const createdByUid = req.firebaseClaims?.uid || '';

    pushDb
      .prepare(
        `INSERT INTO demo_accounts (
          id, username, display_name, password_hash, note, is_active, expires_at,
          login_count, last_used_at, created_by_uid, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, '', ?, ?, ?)`
      )
      .run(id, username, finalDisplayName, passwordHash, note, isActive, expiresAtRaw, createdByUid, nowIso, nowIso);

    const created = pushDb.prepare('SELECT * FROM demo_accounts WHERE id = ?').get(id) as StoredDemoAccountRow;
    res.status(201).json({ account: mapDemoAccountRow(created) });
  });

  app.patch('/api/demo/accounts/:id', requireFirebaseAuth, requireAdminMember, (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    if (!/^demo_[a-f0-9]+$/i.test(id)) {
      res.status(400).json({ error: 'Mã tài khoản Demo không hợp lệ.' });
      return;
    }

    const existing = pushDb.prepare('SELECT * FROM demo_accounts WHERE id = ?').get(id) as
      | StoredDemoAccountRow
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy tài khoản Demo.' });
      return;
    }

    const nextDisplayName =
      typeof req.body?.displayName === 'string' && req.body.displayName.trim()
        ? req.body.displayName.trim().slice(0, 80)
        : existing.display_name;
    const nextNote =
      typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 240) : existing.note;
    const nextActive =
      typeof req.body?.isActive === 'boolean' ? (req.body.isActive ? 1 : 0) : existing.is_active;
    const nextExpiresAt =
      typeof req.body?.expiresAt === 'string' ? req.body.expiresAt.trim() : existing.expires_at;
    if (nextExpiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(nextExpiresAt)) {
      res.status(400).json({ error: 'Ngày hết hạn không hợp lệ.' });
      return;
    }

    let nextPasswordHash = existing.password_hash;
    if (typeof req.body?.password === 'string' && req.body.password.length > 0) {
      const validPw = validateDemoPassword(req.body.password);
      if (!validPw) {
        res.status(400).json({ error: 'Mật khẩu mới phải từ 6 đến 128 ký tự.' });
        return;
      }
      nextPasswordHash = hashDemoPassword(validPw);
    }

    const nowIso = new Date().toISOString();
    pushDb
      .prepare(
        `UPDATE demo_accounts
         SET display_name = ?, password_hash = ?, note = ?, is_active = ?, expires_at = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(nextDisplayName, nextPasswordHash, nextNote, nextActive, nextExpiresAt, nowIso, id);

    const updated = pushDb.prepare('SELECT * FROM demo_accounts WHERE id = ?').get(id) as StoredDemoAccountRow;
    res.json({ account: mapDemoAccountRow(updated) });
  });

  app.delete('/api/demo/accounts/:id', requireFirebaseAuth, requireAdminMember, (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    if (!/^demo_[a-f0-9]+$/i.test(id)) {
      res.status(400).json({ error: 'Mã tài khoản Demo không hợp lệ.' });
      return;
    }
    const info = pushDb.prepare('DELETE FROM demo_accounts WHERE id = ?').run(id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Không tìm thấy tài khoản Demo.' });
      return;
    }
    res.json({ ok: true });
  });

  // --- WEB PUSH & REMINDER ROUTES ---
  app.get('/api/push/vapid-public-key', requireFirebaseAuth, requireActiveMember, (_req: AuthedRequest, res: Response) => {
    res.json({ publicKey: vapidKeys.publicKey });
  });

  app.get('/api/push/status', requireFirebaseAuth, requireActiveMember, async (req: AuthedRequest, res: Response) => {
    const uid = req.firebaseClaims!.uid;
    const deviceId = String(req.query.deviceId || '').trim().slice(0, 128);
    const localRows = pushDb
      .prepare('SELECT endpoint, uid, staff_id, device_id, subscription_json, reminder_before_day FROM push_subscriptions WHERE uid = ?')
      .all(uid) as StoredSubRow[];
    const cloudRows = await queryFirestorePushDevices(req.firebaseToken, { filterUid: uid });
    const rows = mergeUniquePushRows(cloudRows, localRows);
    res.json({
      subscribedDevices: rows.length,
      currentDeviceSubscribed: deviceId ? rows.some((r) => r.device_id === deviceId) : rows.length > 0,
      reminderBeforeDay: rows.length > 0 ? rows.some((r) => r.reminder_before_day === 1) : true,
      reminderHour: 18,
    });
  });

  app.post('/api/push/subscribe', requireFirebaseAuth, requireActiveMember, pushLimiter, (req: AuthedRequest, res: Response) => {
    const uid = req.firebaseClaims!.uid;
    const member = req.memberAccess!;
    const requestedStaffId = String(req.body?.staffId || '').trim().slice(0, 128);
    const rawDeviceId = String(req.body?.deviceId || '').trim().slice(0, 128);
    const deviceId = /^[a-zA-Z0-9_-]+$/.test(rawDeviceId) ? rawDeviceId : '';
    const previousEndpoint = sanitizeSafeHttpUrl(req.body?.previousEndpoint, 1000);
    const subscription = req.body?.subscription as { endpoint?: string } | undefined;
    const safeEndpoint = sanitizeSafeHttpUrl(subscription?.endpoint, 1000);
    const reminderBeforeDay = req.body?.reminderBeforeDay === false ? 0 : 1;
    const userAgent = String(req.body?.userAgent || req.headers['user-agent'] || '').slice(0, 300);

    if (!safeEndpoint || !isAllowedPushEndpoint(safeEndpoint)) {
      res.status(400).json({ error: 'Endpoint thông báo đẩy không thuộc dịch vụ hợp lệ (FCM/Mozilla/Apple/Windows).' });
      return;
    }

    if (member.role !== 'admin' && member.staffId && requestedStaffId && requestedStaffId !== member.staffId) {
      res.status(403).json({ error: 'Không thể đăng ký thông báo đẩy cho hồ sơ nhân sự khác.' });
      return;
    }

    const boundStaffId =
      member.role === 'admin' ? requestedStaffId || member.staffId || '' : member.staffId || requestedStaffId;

    if (!boundStaffId) {
      res.status(400).json({ error: 'Thiếu thông tin đăng ký thông báo đẩy.' });
      return;
    }

    if (previousEndpoint && previousEndpoint !== safeEndpoint) {
      pushDb.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND uid = ?').run(previousEndpoint, uid);
    }
    if (deviceId) {
      pushDb
        .prepare('DELETE FROM push_subscriptions WHERE uid = ? AND device_id = ? AND endpoint != ?')
        .run(uid, deviceId, safeEndpoint);
    }

    pushDb
      .prepare(
        `INSERT INTO push_subscriptions (endpoint, uid, staff_id, device_id, subscription_json, user_agent, reminder_before_day, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(endpoint) DO UPDATE SET
           uid = excluded.uid,
           staff_id = excluded.staff_id,
           device_id = CASE WHEN excluded.device_id != '' THEN excluded.device_id ELSE push_subscriptions.device_id END,
           subscription_json = excluded.subscription_json,
           user_agent = excluded.user_agent,
           reminder_before_day = excluded.reminder_before_day,
           updated_at = excluded.updated_at`
      )
      .run(
        safeEndpoint,
        uid,
        boundStaffId,
        deviceId,
        JSON.stringify({ ...subscription, endpoint: safeEndpoint }),
        userAgent,
        reminderBeforeDay,
        new Date().toISOString()
      );

    res.json({ ok: true });
  });

  app.post('/api/push/unsubscribe', requireFirebaseAuth, requireActiveMember, (req: AuthedRequest, res: Response) => {
    const uid = req.firebaseClaims!.uid;
    const endpoint = String(req.body?.endpoint || '').trim();
    if (endpoint) {
      pushDb.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND uid = ?').run(endpoint, uid);
    } else {
      pushDb.prepare('DELETE FROM push_subscriptions WHERE uid = ?').run(uid);
    }
    res.json({ ok: true });
  });

  app.patch('/api/push/preferences', requireFirebaseAuth, requireActiveMember, (req: AuthedRequest, res: Response) => {
    const uid = req.firebaseClaims!.uid;
    const reminderBeforeDay = req.body?.reminderBeforeDay === false ? 0 : 1;
    pushDb
      .prepare('UPDATE push_subscriptions SET reminder_before_day = ?, updated_at = ? WHERE uid = ?')
      .run(reminderBeforeDay, new Date().toISOString(), uid);
    res.json({ ok: true, reminderBeforeDay: reminderBeforeDay === 1 });
  });

  const pendingTestPushTimers = new Map<string, NodeJS.Timeout>();

  app.post('/api/push/test', requireFirebaseAuth, requireActiveMember, pushLimiter, async (req: AuthedRequest, res: Response) => {
    const uid = req.firebaseClaims!.uid;
    const isAdminUser = req.memberAccess?.role === 'admin';
    const rawDeviceId = String(req.body?.deviceId || '').trim().slice(0, 128);
    const deviceId = /^[a-zA-Z0-9_-]+$/.test(rawDeviceId) ? rawDeviceId : '';
    const delaySeconds = clampTestPushDelaySeconds(req.body?.delaySeconds);

    const localRows = pushDb
      .prepare('SELECT * FROM push_subscriptions WHERE uid = ?')
      .all(uid) as StoredSubRow[];
    const cloudRows = await queryFirestorePushDevices(req.firebaseToken, { filterUid: uid });
    const allRows = mergeUniquePushRows(cloudRows, localRows);

    let rows = deviceId ? allRows.filter((r) => r.device_id === deviceId) : [];
    if (rows.length === 0) {
      rows = allRows;
    }

    if (rows.length === 0) {
      res.status(400).json({ error: 'Thiết bị này chưa bật quyền nhận thông báo đẩy.' });
      return;
    }

    const timerKey = `${uid}:${deviceId || 'all'}`;
    const existingTimer = pendingTestPushTimers.get(timerKey);
    if (existingTimer) {
      clearTimeout(existingTimer);
      pendingTestPushTimers.delete(timerKey);
    }

    const buildTestPayload = () => ({
      title: 'HCN Staff — Thông báo thử',
      body: 'Thiết bị đã kết nối thông báo nền thành công (kể cả khi đã đóng ứng dụng).',
      tag: `hcn-test-push-${Date.now().toString(36)}`,
      requiresConfirmation: false,
    });

    if (delaySeconds <= 0) {
      const result = await sendPushToSubscriptions(
        rows,
        buildTestPayload(),
        { bearerToken: req.firebaseToken, callerUid: uid, isAdmin: isAdminUser }
      );
      res.json({
        ok: result.sentCount > 0,
        scheduled: false,
        delaySeconds: 0,
        sentCount: result.sentCount,
        totalTargets: result.totalTargets,
        failures: result.failures,
      });
      return;
    }

    const targetRows = [...rows];
    const bearerToken = req.firebaseToken;
    const timer = setTimeout(() => {
      pendingTestPushTimers.delete(timerKey);
      void sendPushToSubscriptions(targetRows, buildTestPayload(), {
        bearerToken,
        callerUid: uid,
        isAdmin: isAdminUser,
      }).catch(() => {});
    }, delaySeconds * 1000);
    pendingTestPushTimers.set(timerKey, timer);

    res.json({
      ok: true,
      scheduled: true,
      delaySeconds,
      sentCount: 0,
      totalTargets: targetRows.length,
      failures: [],
    });
  });

  async function fetchStaffDispatchProfiles(
    bearerToken: string | undefined,
    staffIds: string[]
  ): Promise<Map<string, StaffDispatchProfile>> {
    const profileMap = new Map<string, StaffDispatchProfile>();
    if (!bearerToken || staffIds.length === 0) return profileMap;
    const projectId = firebaseConfig.projectId;
    const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
    const checks = await Promise.allSettled(
      staffIds.map(async (staffId) => {
        const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          projectId
        )}/databases/${encodeURIComponent(dbId)}/documents/staffProfiles/${encodeURIComponent(staffId)}`;
        const resp = await fetch(url, {
          headers: { Authorization: `Bearer ${bearerToken}` },
          signal: AbortSignal.timeout(4000),
        });
        if (!resp.ok) return null;
        const json = (await resp.json()) as {
          fields?: {
            role?: { stringValue?: string };
            isActive?: { booleanValue?: boolean };
            storeId?: { stringValue?: string };
            assignedStoreIds?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
            assignedKioskIds?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
          };
        };
        const f = json.fields;
        if (!f) return null;
        return {
          staffId,
          role: normalizeUserRole(f.role?.stringValue),
          isActive: f.isActive?.booleanValue === true,
          storeId: String(f.storeId?.stringValue || '').trim(),
          assignedStoreIds: sanitizeStoreIds(
            f.assignedStoreIds?.arrayValue?.values?.map((v) => v.stringValue || '') || []
          ),
          assignedKioskIds: sanitizeKioskIds(
            f.assignedKioskIds?.arrayValue?.values?.map((v) => v.stringValue || '') || []
          ),
        } satisfies StaffDispatchProfile;
      })
    );
    for (const result of checks) {
      if (result.status === 'fulfilled' && result.value) {
        profileMap.set(result.value.staffId, result.value);
      }
    }
    return profileMap;
  }

  async function fetchOpeningDispatchScope(
    bearerToken: string | undefined,
    openingId: string
  ): Promise<{ exists: boolean; createdBy: string; assignedStaffIds: string[] }> {
    if (!bearerToken || !openingId) {
      return { exists: false, createdBy: '', assignedStaffIds: [] };
    }
    const projectId = firebaseConfig.projectId;
    const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
    try {
      const openingUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(dbId)}/documents/openings/${encodeURIComponent(openingId)}`;
      const openingResp = await fetch(openingUrl, {
        headers: { Authorization: `Bearer ${bearerToken}` },
        signal: AbortSignal.timeout(3500),
      });
      if (!openingResp.ok) {
        return { exists: false, createdBy: '', assignedStaffIds: [] };
      }
      const opJson = (await openingResp.json()) as {
        fields?: { createdBy?: { stringValue?: string } };
      };
      const createdBy = String(opJson.fields?.createdBy?.stringValue || '').trim();

      const runQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(dbId)}/documents:runQuery`;
      const asgResp = await fetch(runQueryUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${bearerToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'assignments' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'openingId' },
                op: 'EQUAL',
                value: { stringValue: openingId },
              },
            },
          },
        }),
        signal: AbortSignal.timeout(4000),
      });
      const assignedSet = new Set<string>();
      if (asgResp.ok) {
        const items = (await asgResp.json()) as Array<{
          document?: { fields?: { userId?: { stringValue?: string } } };
        }>;
        for (const item of Array.isArray(items) ? items : []) {
          const userId = String(item.document?.fields?.userId?.stringValue || '').trim();
          if (userId) assignedSet.add(userId);
        }
      }
      return {
        exists: true,
        createdBy,
        assignedStaffIds: Array.from(assignedSet),
      };
    } catch {
      return { exists: false, createdBy: '', assignedStaffIds: [] };
    }
  }

  app.post('/api/push/dispatch', requireFirebaseAuth, requireActiveMember, pushLimiter, async (req: AuthedRequest, res: Response) => {
    const callerUid = req.firebaseClaims!.uid;
    const callerEmail = req.firebaseClaims!.email.toLowerCase();
    const callerRole = req.memberAccess?.role || 'staff';
    const isAdminUser = callerRole === 'admin';
    const rawKioskId = String(req.body?.kioskId || '').trim().slice(0, 128);
    const kioskId = /^[a-zA-Z0-9_-]+$/.test(rawKioskId) ? rawKioskId : '';
    const isBootstrap = isBootstrapAdminEmail(callerEmail);
    let kioskStoreId = '';
    if (kioskId && req.firebaseToken) {
      try {
        const projectId = firebaseConfig.projectId;
        const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
        const kioskUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          projectId
        )}/databases/${encodeURIComponent(dbId)}/documents/takeawayKiosks/${encodeURIComponent(kioskId)}`;
        const kioskResp = await fetch(kioskUrl, {
          headers: { Authorization: `Bearer ${req.firebaseToken}` },
          signal: AbortSignal.timeout(3000),
        });
        if (kioskResp.ok) {
          const kioskJson = (await kioskResp.json()) as {
            fields?: { storeId?: { stringValue?: string } };
          };
          kioskStoreId = String(kioskJson.fields?.storeId?.stringValue || '').trim();
        }
      } catch {
        // Ignore kiosk lookup fallback failure
      }
    }

    const rawSenderDeviceId = String(req.body?.senderDeviceId || '').trim().slice(0, 128);
    const senderDeviceId = /^[a-zA-Z0-9_-]+$/.test(rawSenderDeviceId) ? rawSenderDeviceId : '';
    const requestedRecipientIds = Array.isArray(req.body?.recipientStaffIds)
      ? Array.from(
          new Set(
            (req.body.recipientStaffIds as unknown[])
              .map((x) => String(x || '').trim())
              .filter((x) => x.length > 0 && x.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(x))
          )
        ).slice(0, 50)
      : [];
    const title = String(req.body?.title || 'HCN Staff')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 200) || 'HCN Staff';
    const body = String(req.body?.body || 'Bạn có thông báo lịch trình mới.').trim().slice(0, 1000);
    const rawOpeningId = String(req.body?.openingId || '').trim().slice(0, 128);
    const openingId = /^[a-zA-Z0-9_-]+$/.test(rawOpeningId) ? rawOpeningId : '';

    if (requestedRecipientIds.length === 0) {
      res.json({ ok: true, sentCount: 0 });
      return;
    }

    const [targetProfiles, openingScope] = await Promise.all([
      fetchStaffDispatchProfiles(req.firebaseToken, requestedRecipientIds),
      openingId && !kioskId
        ? fetchOpeningDispatchScope(req.firebaseToken, openingId)
        : Promise.resolve({ exists: false, createdBy: '', assignedStaffIds: [] }),
    ]);

    const scopedResult = filterScopedPushRecipients({
      caller: {
        role: callerRole,
        isBootstrap,
        canScheduleOpenings: Boolean(req.memberAccess?.canScheduleOpenings),
        assignedStoreIds: req.memberAccess?.assignedStoreIds || [],
        assignedKioskIds: req.memberAccess?.assignedKioskIds || [],
      },
      context: {
        kioskId,
        kioskStoreId,
        openingId,
        openingExists: openingScope.exists,
        openingAssignedStaffIds: openingScope.assignedStaffIds,
        openingCreatedBy: openingScope.createdBy,
      },
      requestedIds: requestedRecipientIds,
      targetProfiles,
    });

    if (scopedResult.allowedIds.length === 0) {
      res.status(403).json({
        error: 'Không có nhân sự hợp lệ trong phạm vi cửa hàng, quầy hoặc lịch trình bạn quản lý.',
      });
      return;
    }

    const recipientStaffIds = scopedResult.allowedIds;
    const requiresConfirmation = scopedResult.allowConfirmationFlag
      ? Boolean(req.body?.requiresConfirmation)
      : false;

    const placeholders = recipientStaffIds.map(() => '?').join(',');
    const localRows = pushDb
      .prepare(`SELECT * FROM push_subscriptions WHERE staff_id IN (${placeholders})`)
      .all(...recipientStaffIds) as StoredSubRow[];
    const cloudRows = await queryFirestorePushDevices(req.firebaseToken, {
      callerUid,
      targetStaffIds: recipientStaffIds,
      isBootstrap: scopedResult.isGlobalDispatch,
    });

    const mergedRows = mergeUniquePushRows(cloudRows, localRows).filter(
      (row) => !senderDeviceId || !row.device_id || row.device_id !== senderDeviceId
    );

    const uniqueSuffix = Date.now().toString(36);
    const result = await sendPushToSubscriptions(
      mergedRows,
      {
        title,
        body,
        openingId,
        tag: openingId ? `hcn-${openingId}-${uniqueSuffix}` : `hcn-event-${uniqueSuffix}`,
        requiresConfirmation,
      },
      { bearerToken: req.firebaseToken, callerUid, isAdmin: isAdminUser }
    );
    res.json({
      ok: true,
      sentCount: result.sentCount,
      filteredOutCount: scopedResult.rejectedOutOfScopeCount,
    });
  });

  app.post('/api/push/chat-mute', requireFirebaseAuth, requireActiveMember, pushLimiter, (req: AuthedRequest, res: Response) => {
    const uid = req.firebaseClaims!.uid;
    const rawTargetType = String(req.body?.targetType || '').trim();
    const targetType = rawTargetType === 'broadcast_inbox' ? 'broadcast_inbox' : rawTargetType === 'conversation' ? 'conversation' : '';
    const rawTargetId = String(req.body?.targetId || '').trim().slice(0, 128);
    const targetId = targetType === 'broadcast_inbox'
      ? 'global'
      : /^[a-zA-Z0-9_-]+$/.test(rawTargetId)
      ? rawTargetId
      : '';
    if (!targetType || !targetId) {
      res.status(400).json({ error: 'Thông tin tắt tiếng hội thoại không hợp lệ.' });
      return;
    }
    const isMuted = req.body?.isMuted ? 1 : 0;
    pushDb
      .prepare(
        `INSERT INTO chat_mute_states (uid, target_type, target_id, is_muted, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(uid, target_type, target_id) DO UPDATE SET
           is_muted = excluded.is_muted,
           updated_at = excluded.updated_at`
      )
      .run(uid, targetType, targetId, isMuted, new Date().toISOString());
    res.json({ ok: true, isMuted: isMuted === 1 });
  });

  app.post('/api/push/chat-dispatch', requireFirebaseAuth, requireActiveMember, pushLimiter, async (req: AuthedRequest, res: Response) => {
    const callerUid = req.firebaseClaims!.uid;
    const callerEmail = req.firebaseClaims!.email.toLowerCase();
    const callerRole = req.memberAccess?.role || 'staff';
    const isAdminUser = callerRole === 'admin';
    const canQueryCloudPushDevices =
      isBootstrapAdminEmail(callerEmail) || isManagerOrAdminPushRole(callerRole);
    const rawConvId = String(req.body?.convId || '').trim().slice(0, 128);
    const convId = /^[a-zA-Z0-9_-]+$/.test(rawConvId) ? rawConvId : '';
    if (!convId || !req.firebaseToken) {
      res.status(400).json({ error: 'Thiếu mã hội thoại hợp lệ.' });
      return;
    }

    const rawMsgId = String(req.body?.msgId || '').trim().slice(0, 128);
    const msgId = /^[a-zA-Z0-9_-]+$/.test(rawMsgId) ? rawMsgId : '';
    const rawSenderDeviceId = String(req.body?.senderDeviceId || '').trim().slice(0, 128);
    const senderDeviceId = /^[a-zA-Z0-9_-]+$/.test(rawSenderDeviceId) ? rawSenderDeviceId : '';
    const fallbackSenderName = String(req.body?.senderName || '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 120);

    const projectId = firebaseConfig.projectId;
    const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
    let memberUids: string[] = [];
    let memberIds: string[] = [];
    let convKind: 'direct' | 'group' = 'direct';
    let convTitle = '';
    let convChannelMode = 'standard';
    let convLastSenderName = '';
    try {
      const convUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(dbId)}/documents/conversations/${encodeURIComponent(convId)}`;
      const convResp = await fetch(convUrl, {
        headers: { Authorization: `Bearer ${req.firebaseToken}` },
        signal: AbortSignal.timeout(4000),
      });
      if (!convResp.ok) {
        res.status(convResp.status === 404 ? 404 : 403).json({
          error: 'Không tìm thấy hoặc không có quyền gửi thông báo cho hội thoại này.',
        });
        return;
      }
      const convJson = (await convResp.json()) as {
        fields?: {
          kind?: { stringValue?: string };
          title?: { stringValue?: string };
          channelMode?: { stringValue?: string };
          lastSenderName?: { stringValue?: string };
          memberUids?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
          memberIds?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
        };
      };
      convKind = convJson.fields?.kind?.stringValue === 'group' ? 'group' : 'direct';
      convTitle = String(convJson.fields?.title?.stringValue || '')
        .replace(/[\r\n\t]+/g, ' ')
        .trim()
        .slice(0, 120);
      convChannelMode = String(convJson.fields?.channelMode?.stringValue || 'standard').trim();
      convLastSenderName = String(convJson.fields?.lastSenderName?.stringValue || '')
        .replace(/[\r\n\t]+/g, ' ')
        .trim()
        .slice(0, 120);
      memberUids = Array.from(
        new Set(
          (convJson.fields?.memberUids?.arrayValue?.values || [])
            .map((v) => String(v.stringValue || '').trim())
            .filter(Boolean)
        )
      );
      memberIds = Array.from(
        new Set(
          (convJson.fields?.memberIds?.arrayValue?.values || [])
            .map((v) => String(v.stringValue || '').trim())
            .filter((id) => Boolean(id) && /^[a-zA-Z0-9_-]+$/.test(id))
        )
      );
    } catch {
      res.status(502).json({ error: 'Không thể xác minh hội thoại trên đám mây.' });
      return;
    }

    const callerStaffId = req.memberAccess?.staffId || '';
    const isMember =
      isAdminUser ||
      memberUids.includes(callerUid) ||
      (callerStaffId ? memberIds.includes(callerStaffId) : false);
    if (!isMember) {
      res.status(403).json({ error: 'Bạn không phải thành viên của hội thoại này.' });
      return;
    }

    // Privacy-masked lock-screen content: show sender/group name only, never expose message preview
    const senderLabel = fallbackSenderName || convLastSenderName || 'Thành viên';
    const maskedTitle =
      convKind === 'group'
        ? (convTitle ? `${senderLabel} · ${convTitle}` : senderLabel).slice(0, 160)
        : senderLabel.slice(0, 160);
    const maskedBody =
      convKind === 'group'
        ? convChannelMode === 'announcement'
          ? 'Có thông báo mới trong kênh. Chạm để mở xem.'
          : 'Có tin nhắn mới trong nhóm. Chạm để mở xem.'
        : 'Bạn có tin nhắn mới. Chạm để mở xem.';

    const mutedRows = pushDb
      .prepare("SELECT uid FROM chat_mute_states WHERE target_type = 'conversation' AND target_id = ? AND is_muted = 1")
      .all(convId) as Array<{ uid: string }>;
    const mutedUidSet = new Set(mutedRows.map((r) => r.uid));

    const targetUids = memberUids.filter((u) => u !== callerUid && !mutedUidSet.has(u));
    const targetStaffIds = memberIds.filter((id) => id !== callerStaffId);

    const localRowsByUid =
      targetUids.length > 0
        ? (pushDb
            .prepare(`SELECT * FROM push_subscriptions WHERE uid IN (${targetUids.map(() => '?').join(',')})`)
            .all(...targetUids) as StoredSubRow[])
        : [];
    const localRowsByStaff =
      targetStaffIds.length > 0
        ? (pushDb
            .prepare(`SELECT * FROM push_subscriptions WHERE staff_id IN (${targetStaffIds.map(() => '?').join(',')})`)
            .all(...targetStaffIds) as StoredSubRow[])
        : [];

    const cloudRows: StoredSubRow[] = [];
    if (canQueryCloudPushDevices && targetStaffIds.length > 0) {
      for (let i = 0; i < targetStaffIds.length; i += 30) {
        const chunk = targetStaffIds.slice(i, i + 30);
        const rows = await queryFirestorePushDevices(req.firebaseToken, {
          callerUid,
          targetStaffIds: chunk,
          isBootstrap: true,
        });
        cloudRows.push(...rows);
      }
    }

    const filteredRows = mergeUniquePushRows(cloudRows, [...localRowsByUid, ...localRowsByStaff]).filter(
      (row) =>
        row.uid !== callerUid &&
        !mutedUidSet.has(row.uid) &&
        (!senderDeviceId || !row.device_id || row.device_id !== senderDeviceId)
    );

    const uniqueTag = msgId
      ? `hcn-chat-${convId}-${msgId}`
      : `hcn-chat-${convId}-${Date.now().toString(36)}`;

    const result = await sendPushToSubscriptions(
      filteredRows,
      {
        title: maskedTitle,
        body: maskedBody,
        convId,
        url: `/?tab=messages&convId=${encodeURIComponent(convId)}`,
        tag: uniqueTag,
        requiresConfirmation: false,
      },
      { bearerToken: req.firebaseToken, callerUid, isAdmin: isAdminUser }
    );

    res.json({
      ok: true,
      sentCount: result.sentCount,
      targetDevices: filteredRows.length,
      failedCount: result.failures.length,
    });
  });

  app.post('/api/push/broadcast-dispatch', requireFirebaseAuth, requireActiveMember, pushLimiter, async (req: AuthedRequest, res: Response) => {
    const callerUid = req.firebaseClaims!.uid;
    const callerRole = req.memberAccess?.role || 'staff';
    const isAdminUser = callerRole === 'admin';
    if (callerRole === 'staff' || !req.firebaseToken) {
      res.status(403).json({ error: 'Chỉ cấp Quản lý trở lên mới có thể phát thông báo đẩy.' });
      return;
    }

    const rawBroadcastId = String(req.body?.broadcastId || '').trim().slice(0, 128);
    const broadcastId = /^[a-zA-Z0-9_-]+$/.test(rawBroadcastId) ? rawBroadcastId : '';
    if (!broadcastId) {
      res.status(400).json({ error: 'Thiếu mã thông báo hợp lệ.' });
      return;
    }

    const rawSenderDeviceId = String(req.body?.senderDeviceId || '').trim().slice(0, 128);
    const senderDeviceId = /^[a-zA-Z0-9_-]+$/.test(rawSenderDeviceId) ? rawSenderDeviceId : '';

    const projectId = firebaseConfig.projectId;
    const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
    const bcastUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(dbId)}/documents/chatBroadcasts/${encodeURIComponent(broadcastId)}`;

    let targetScope = 'all';
    let targetStoreId = '';
    let targetKioskId = '';
    let targetDepartment = '';
    let priority = 'normal';
    let senderUid = '';
    let senderName = '';

    try {
      const resp = await fetch(bcastUrl, {
        headers: { Authorization: `Bearer ${req.firebaseToken}` },
        signal: AbortSignal.timeout(4000),
      });
      if (!resp.ok) {
        res.status(resp.status === 404 ? 404 : 403).json({ error: 'Không tìm thấy thông báo để gửi đẩy.' });
        return;
      }
      const json = (await resp.json()) as {
        fields?: Record<string, { stringValue?: string } | undefined>;
      };
      const f = json.fields || {};
      senderUid = String(f.senderUid?.stringValue || '').trim();
      senderName = String(f.senderName?.stringValue || '')
        .replace(/[\r\n\t]+/g, ' ')
        .trim()
        .slice(0, 120);
      if (!isAdminUser && callerRole !== 'owner' && senderUid && senderUid !== callerUid) {
        res.status(403).json({ error: 'Bạn chỉ có thể phát đẩy thông báo do mình tạo.' });
        return;
      }
      targetScope = String(f.targetScope?.stringValue || 'all').trim();
      targetStoreId = String(f.targetStoreId?.stringValue || '').trim();
      targetKioskId = String(f.targetKioskId?.stringValue || '').trim();
      targetDepartment = String(f.targetDepartment?.stringValue || '').trim().toLowerCase();
      priority = String(f.priority?.stringValue || 'normal').trim();
    } catch {
      res.status(502).json({ error: 'Không thể đọc dữ liệu thông báo từ đám mây.' });
      return;
    }

    const mutedRows = pushDb
      .prepare("SELECT uid FROM chat_mute_states WHERE target_type = 'broadcast_inbox' AND target_id = 'global' AND is_muted = 1")
      .all() as Array<{ uid: string }>;
    const mutedUidSet = new Set(mutedRows.map((r) => r.uid));

    const canListAllStaff =
      isAdminUser || callerRole === 'owner' || callerRole === 'chain_manager';
    const scopedStoreIds = Array.from(
      new Set([
        ...(targetStoreId ? [targetStoreId] : []),
        ...(req.memberAccess?.assignedStoreIds || []),
      ])
    )
      .filter((id) => Boolean(id) && /^[a-zA-Z0-9_-]+$/.test(id))
      .slice(0, 10);

    const matchedUids = new Set<string>();
    const matchedStaffIds = new Set<string>();
    try {
      const runQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(dbId)}/documents:runQuery`;
      const staffStructuredQuery = canListAllStaff
        ? { from: [{ collectionId: 'staffProfiles' }] }
        : scopedStoreIds.length > 0
        ? {
            from: [{ collectionId: 'staffProfiles' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'storeId' },
                op: 'IN',
                value: {
                  arrayValue: {
                    values: scopedStoreIds.map((id) => ({ stringValue: id })),
                  },
                },
              },
            },
          }
        : null;

      if (staffStructuredQuery) {
        const staffResp = await fetch(runQueryUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${req.firebaseToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ structuredQuery: staffStructuredQuery }),
          signal: AbortSignal.timeout(5000),
        });
        if (staffResp.ok) {
          const items = (await staffResp.json()) as Array<{
            document?: {
              name?: string;
              fields?: {
                id?: { stringValue?: string };
                role?: { stringValue?: string };
                isActive?: { booleanValue?: boolean };
                linkedUid?: { stringValue?: string };
                storeId?: { stringValue?: string };
                department?: { stringValue?: string };
                assignedStoreIds?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
                assignedKioskIds?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
              };
            };
          }>;
          for (const item of Array.isArray(items) ? items : []) {
            const f = item.document?.fields;
            if (!f || f.isActive?.booleanValue !== true) continue;
            const uid = String(f.linkedUid?.stringValue || '').trim();
            const staffId = String(f.id?.stringValue || item.document?.name?.split('/').pop() || '').trim();
            if (!uid || uid === callerUid || mutedUidSet.has(uid)) continue;
            const role = normalizeUserRole(f.role?.stringValue);
            const storeId = String(f.storeId?.stringValue || '').trim();
            const dept = String(f.department?.stringValue || '').trim().toLowerCase();
            const stores = (f.assignedStoreIds?.arrayValue?.values || []).map((v) => String(v.stringValue || '').trim()).filter(Boolean);
            if (storeId && !stores.includes(storeId)) stores.push(storeId);
            const kiosks = (f.assignedKioskIds?.arrayValue?.values || []).map((v) => String(v.stringValue || '').trim()).filter(Boolean);
            const isGlobalScopeViewer =
              role === 'admin' ||
              role === 'owner' ||
              (role === 'chain_manager' && stores.length === 0 && kiosks.length === 0);

            let matches = false;
            if (isGlobalScopeViewer || targetScope === 'all' || targetScope === 'chain') {
              matches = true;
            } else if (targetScope === 'store') {
              matches = Boolean(targetStoreId && stores.includes(targetStoreId));
            } else if (targetScope === 'kiosk') {
              matches = Boolean(
                (targetKioskId && kiosks.includes(targetKioskId)) ||
                (targetStoreId && stores.includes(targetStoreId))
              );
            } else if (targetScope === 'department') {
              matches = Boolean(targetDepartment && dept && dept === targetDepartment);
            }
            if (matches) {
              matchedUids.add(uid);
              if (staffId) matchedStaffIds.add(staffId);
            }
          }
        }
      }
    } catch {
      // Fallback handled below
    }

    const uidList = Array.from(matchedUids);
    const staffIdList = Array.from(matchedStaffIds);
    const localRowsByUid =
      uidList.length > 0
        ? (pushDb
            .prepare(`SELECT * FROM push_subscriptions WHERE uid IN (${uidList.map(() => '?').join(',')})`)
            .all(...uidList) as StoredSubRow[])
        : [];
    const localRowsByStaff =
      staffIdList.length > 0
        ? (pushDb
            .prepare(`SELECT * FROM push_subscriptions WHERE staff_id IN (${staffIdList.map(() => '?').join(',')})`)
            .all(...staffIdList) as StoredSubRow[])
        : [];

    const cloudRows: StoredSubRow[] = [];
    if ((targetScope === 'all' || targetScope === 'chain') && canListAllStaff) {
      const allCloud = await queryFirestorePushDevices(req.firebaseToken, {
        callerUid,
        isBootstrap: true,
        queryAll: true,
      });
      cloudRows.push(...allCloud);
    } else if (staffIdList.length > 0 && isManagerOrAdminPushRole(callerRole)) {
      for (let i = 0; i < staffIdList.length; i += 30) {
        const chunk = staffIdList.slice(i, i + 30);
        const rows = await queryFirestorePushDevices(req.firebaseToken, {
          callerUid,
          targetStaffIds: chunk,
          isBootstrap: true,
        });
        cloudRows.push(...rows);
      }
    }

    const filteredRows = mergeUniquePushRows(cloudRows, [...localRowsByUid, ...localRowsByStaff]).filter(
      (row) =>
        row.uid !== callerUid &&
        !mutedUidSet.has(row.uid) &&
        (matchedUids.size === 0 || matchedUids.has(row.uid)) &&
        (!senderDeviceId || !row.device_id || row.device_id !== senderDeviceId)
    );

    // Privacy-masked lock-screen content: show sender name only, hide broadcast body
    const prefix = priority === 'important' ? '[Quan trọng] ' : '';
    const senderLabel = senderName || 'Quản lý';
    const result = await sendPushToSubscriptions(
      filteredRows,
      {
        title: `${prefix}Thông báo từ ${senderLabel}`.slice(0, 180),
        body: 'Bạn có thông báo mới. Chạm để mở xem.',
        channel: 'broadcast',
        broadcastId,
        url: `/?tab=messages&channel=broadcast&broadcastId=${encodeURIComponent(broadcastId)}`,
        tag: `hcn-bcast-${broadcastId}`,
        requiresConfirmation: priority === 'important',
      },
      { bearerToken: req.firebaseToken, callerUid, isAdmin: isAdminUser }
    );

    res.json({
      ok: true,
      sentCount: result.sentCount,
      targetDevices: filteredRows.length,
      failedCount: result.failures.length,
    });
  });

  // --- SERVER-SIDE AUTHORITATIVE AUDIT LOGS ---
  const auditActorNameCache = new Map<string, { name: string; expiresAt: number }>();

  async function resolveAuthoritativeActorName(req: AuthedRequest): Promise<string> {
    const uid = req.firebaseClaims!.uid;
    const cached = auditActorNameCache.get(uid);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.name;
    }

    let resolvedName = '';
    const staffId = req.memberAccess?.staffId;
    if (staffId && req.firebaseToken) {
      try {
        const projectId = firebaseConfig.projectId;
        const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
        const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          projectId
        )}/databases/${encodeURIComponent(dbId)}/documents/staffProfiles/${encodeURIComponent(staffId)}`;
        const resp = await fetch(url, {
          headers: { Authorization: `Bearer ${req.firebaseToken}` },
          signal: AbortSignal.timeout(3000),
        });
        if (resp.ok) {
          const json = (await resp.json()) as {
            fields?: { internalName?: { stringValue?: string } };
          };
          resolvedName = String(json.fields?.internalName?.stringValue || '').trim().slice(0, 120);
        }
      } catch {
        // Fallback below
      }
    }

    if (!resolvedName) {
      const emailPrefix = req.firebaseClaims!.email.split('@')[0] || 'Quản trị';
      resolvedName = emailPrefix.slice(0, 120);
    }

    auditActorNameCache.set(uid, { name: resolvedName, expiresAt: Date.now() + 60_000 });
    return resolvedName;
  }

  const auditScopeCache = new Map<string, { ctx: AuditViewerContext; expiresAt: number }>();

  async function resolveScopedManagerAuditContext(req: AuthedRequest): Promise<AuditViewerContext> {
    const uid = req.firebaseClaims!.uid;
    const access = req.memberAccess!;
    const cached = auditScopeCache.get(uid);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.ctx;
    }

    const assignedStoreIds = sanitizeStoreIds(access.assignedStoreIds);
    const assignedKioskIds = sanitizeKioskIds(access.assignedKioskIds);
    const managedKioskSet = new Set<string>(assignedKioskIds);
    const managedOpeningSet = new Set<string>();
    const managedStaffSet = new Set<string>();

    if (req.firebaseToken) {
      const projectId = firebaseConfig.projectId;
      const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
      const runQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(dbId)}/documents:runQuery`;

      const queries: Array<Promise<void>> = [];

      if (assignedStoreIds.length > 0) {
        queries.push(
          fetch(runQueryUrl, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${req.firebaseToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              structuredQuery: {
                from: [{ collectionId: 'takeawayKiosks' }],
                where: {
                  fieldFilter: {
                    field: { fieldPath: 'storeId' },
                    op: 'IN',
                    value: {
                      arrayValue: {
                        values: assignedStoreIds.slice(0, 30).map((s) => ({ stringValue: s })),
                      },
                    },
                  },
                },
              },
            }),
            signal: AbortSignal.timeout(3500),
          })
            .then(async (resp) => {
              if (!resp.ok) return;
              const items = (await resp.json()) as Array<{ document?: { name?: string } }>;
              for (const item of Array.isArray(items) ? items : []) {
                const docName = item.document?.name || '';
                const docId = docName.split('/').pop() || '';
                if (docId) managedKioskSet.add(docId);
              }
            })
            .catch(() => {})
        );

        queries.push(
          fetch(runQueryUrl, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${req.firebaseToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              structuredQuery: {
                from: [{ collectionId: 'staffProfiles' }],
                where: {
                  fieldFilter: {
                    field: { fieldPath: 'assignedStoreIds' },
                    op: 'ARRAY_CONTAINS_ANY',
                    value: {
                      arrayValue: {
                        values: assignedStoreIds.slice(0, 30).map((s) => ({ stringValue: s })),
                      },
                    },
                  },
                },
              },
            }),
            signal: AbortSignal.timeout(3500),
          })
            .then(async (resp) => {
              if (!resp.ok) return;
              const items = (await resp.json()) as Array<{ document?: { name?: string } }>;
              for (const item of Array.isArray(items) ? items : []) {
                const docName = item.document?.name || '';
                const docId = docName.split('/').pop() || '';
                if (docId) managedStaffSet.add(docId);
              }
            })
            .catch(() => {})
        );
      }

      if (access.staffId) {
        queries.push(
          fetch(runQueryUrl, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${req.firebaseToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              structuredQuery: {
                from: [{ collectionId: 'openings' }],
                where: {
                  fieldFilter: {
                    field: { fieldPath: 'createdBy' },
                    op: 'EQUAL',
                    value: { stringValue: access.staffId },
                  },
                },
              },
            }),
            signal: AbortSignal.timeout(3500),
          })
            .then(async (resp) => {
              if (!resp.ok) return;
              const items = (await resp.json()) as Array<{ document?: { name?: string } }>;
              for (const item of Array.isArray(items) ? items : []) {
                const docName = item.document?.name || '';
                const docId = docName.split('/').pop() || '';
                if (docId) managedOpeningSet.add(docId);
              }
            })
            .catch(() => {})
        );
      }

      await Promise.allSettled(queries);
    }

    const ctx: AuditViewerContext = {
      uid,
      role: access.role,
      canApproveGoogleLink: access.canApproveGoogleLink,
      canCreateStaff: access.canCreateStaff,
      canScheduleOpenings: access.canScheduleOpenings,
      assignedStoreIds,
      assignedKioskIds,
      managedKioskIds: Array.from(managedKioskSet),
      managedOpeningIds: Array.from(managedOpeningSet),
      managedStaffIds: Array.from(managedStaffSet),
    };
    auditScopeCache.set(uid, { ctx, expiresAt: Date.now() + 30_000 });
    return ctx;
  }

  type FirestoreRestDocResult = {
    status: number;
    fields?: Record<string, { stringValue?: string } | undefined>;
  };

  async function fetchFirestoreDocForAudit(
    bearerToken: string,
    collectionId: string,
    docId: string
  ): Promise<FirestoreRestDocResult> {
    try {
      const projectId = firebaseConfig.projectId;
      const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(dbId)}/documents/${encodeURIComponent(
        collectionId
      )}/${encodeURIComponent(docId)}`;
      const resp = await fetch(url, {
        headers: { Authorization: `Bearer ${bearerToken}` },
        signal: AbortSignal.timeout(3000),
      });
      if (!resp.ok) {
        return { status: resp.status };
      }
      const json = (await resp.json()) as {
        fields?: Record<string, { stringValue?: string } | undefined>;
      };
      return { status: resp.status, fields: json.fields };
    } catch {
      return { status: 0 };
    }
  }

  function emitStructuredAuditLog(entry: Record<string, unknown>): void {
    console.log(
      JSON.stringify({
        severity: 'NOTICE',
        message: 'audit',
        audit: entry,
      })
    );
  }

  let auditInsertCounter = 0;

  app.post('/api/audit/log', requireFirebaseAuth, requireActiveMember, auditLimiter, async (req: AuthedRequest, res: Response) => {
    const access = req.memberAccess!;
    const validated = validateAuditLogPayload(req.body);
    if (!validated) {
      res.status(400).json({ error: 'Nội dung nhật ký kiểm toán không hợp lệ.' });
      return;
    }

    if (!canActorRecordAuditAction(access, validated.actionType)) {
      res.status(403).json({ error: 'Bạn không có quyền ghi loại thao tác này vào nhật ký.' });
      return;
    }

    const actorUid = req.firebaseClaims!.uid;
    const { todayVN } = getVietnamTimeState();
    const vnDayStartIso = new Date(`${todayVN}T00:00:00+07:00`).toISOString();
    const dailyCountRow = pushDb
      .prepare('SELECT COUNT(*) as cnt FROM audit_logs WHERE actor_uid = ? AND created_at >= ?')
      .get(actorUid, vnDayStartIso) as { cnt?: number } | undefined;
    if (Number(dailyCountRow?.cnt || 0) >= AUDIT_LOG_DAILY_QUOTA_PER_USER) {
      res.status(429).json({ error: 'Bạn đã đạt giới hạn số bản ghi nhật ký kiểm toán trong ngày.' });
      return;
    }

    const resolvedModule = resolveAuditModuleSafe(validated.module, validated.actionType);
    let storeId = validated.storeId || '';
    const kioskId =
      validated.kioskId || (validated.targetType === 'kiosk' ? validated.targetId : '');
    const openingId =
      validated.openingId || (validated.targetType === 'opening' ? validated.targetId : '');

    if (!canActorWriteScopedAuditTarget({
      caller: access,
      actionType: validated.actionType,
      storeId: storeId || undefined,
      kioskId: kioskId || undefined,
    })) {
      res.status(403).json({ error: 'Cửa hàng hoặc quầy takeaway nằm ngoài phạm vi quản lý của bạn.' });
      return;
    }

    // Server-side existence & scope verification against Firestore documents (F6)
    const token = req.firebaseToken!;
    if (kioskId) {
      const kioskDoc = await fetchFirestoreDocForAudit(token, 'takeawayKiosks', kioskId);
      if (kioskDoc.status === 404) {
        res.status(400).json({ error: 'Không tìm thấy quầy takeaway trong hệ thống.' });
        return;
      }
      if (kioskDoc.status === 200 && kioskDoc.fields) {
        const authoritativeStoreId = String(kioskDoc.fields.storeId?.stringValue || '').trim();
        if (storeId && authoritativeStoreId && storeId !== authoritativeStoreId) {
          res.status(403).json({ error: 'Mã cửa hàng không khớp với quầy takeaway thực tế.' });
          return;
        }
        if (authoritativeStoreId) {
          storeId = authoritativeStoreId;
        }
        if (!canActorWriteScopedAuditTarget({
          caller: access,
          actionType: validated.actionType,
          storeId: storeId || undefined,
          kioskId,
        })) {
          res.status(403).json({ error: 'Quầy takeaway không thuộc cửa hàng bạn quản lý.' });
          return;
        }
      }
    }

    if (storeId && !kioskId && validated.actionType !== 'unit_delete') {
      const storeDoc = await fetchFirestoreDocForAudit(token, 'stores', storeId);
      if (storeDoc.status === 404) {
        res.status(400).json({ error: 'Không tìm thấy cửa hàng hoặc đơn vị trong hệ thống.' });
        return;
      }
    }

    if (openingId && validated.actionType !== 'opening_delete') {
      const openingDoc = await fetchFirestoreDocForAudit(token, 'openings', openingId);
      if (openingDoc.status === 404) {
        res.status(400).json({ error: 'Không tìm thấy lịch khai trương mục tiêu.' });
        return;
      }
    }

    if (validated.targetId) {
      if (validated.targetType === 'attendance') {
        const attDoc = await fetchFirestoreDocForAudit(token, 'kioskAttendances', validated.targetId);
        if (attDoc.status === 404) {
          res.status(400).json({ error: 'Không tìm thấy bản ghi chấm công mục tiêu.' });
          return;
        }
        if (attDoc.status === 200 && attDoc.fields) {
          const attKioskId = String(attDoc.fields.kioskId?.stringValue || '').trim();
          const attUserUid = String(attDoc.fields.userUid?.stringValue || '').trim();
          if (kioskId && attKioskId && attKioskId !== kioskId) {
            res.status(403).json({ error: 'Bản ghi chấm công không khớp với quầy takeaway.' });
            return;
          }
          if (attUserUid && attUserUid !== actorUid && access.role === 'staff') {
            res.status(403).json({ error: 'Không thể ghi nhật ký chấm công cho nhân sự khác.' });
            return;
          }
        }
      } else if (validated.targetType === 'feedback') {
        const fbDoc = await fetchFirestoreDocForAudit(token, 'kioskFeedbacks', validated.targetId);
        if (fbDoc.status === 404) {
          res.status(400).json({ error: 'Không tìm thấy phản hồi mục tiêu.' });
          return;
        }
        if (fbDoc.status === 200 && fbDoc.fields) {
          const fbKioskId = String(fbDoc.fields.kioskId?.stringValue || '').trim();
          const fbAuthorUid = String(fbDoc.fields.authorUid?.stringValue || '').trim();
          if (kioskId && fbKioskId && fbKioskId !== kioskId) {
            res.status(403).json({ error: 'Phản hồi không khớp với quầy takeaway.' });
            return;
          }
          if (validated.actionType === 'feedback_create' && fbAuthorUid && fbAuthorUid !== actorUid && access.role === 'staff') {
            res.status(403).json({ error: 'Không thể ghi nhật ký phản hồi thay cho người khác.' });
            return;
          }
        }
      } else if (validated.targetType === 'assignment') {
        const asgDoc = await fetchFirestoreDocForAudit(token, 'assignments', validated.targetId);
        if (asgDoc.status === 404) {
          res.status(400).json({ error: 'Không tìm thấy phân công mục tiêu.' });
          return;
        }
        if (
          asgDoc.status === 200 &&
          asgDoc.fields &&
          !access.canScheduleOpenings &&
          access.role !== 'admin' &&
          access.role !== 'owner'
        ) {
          const asgUserId = String(asgDoc.fields.userId?.stringValue || '').trim();
          const asgUid = String(asgDoc.fields.assigneeUid?.stringValue || '').trim();
          if ((asgUserId && access.staffId && asgUserId !== access.staffId) && asgUid !== actorUid) {
            res.status(403).json({ error: 'Không thể ghi nhật ký xác nhận phân công của người khác.' });
            return;
          }
        }
      } else if (validated.targetType === 'attendance_adjustment') {
        const adjDoc = await fetchFirestoreDocForAudit(
          token,
          'attendanceAdjustmentRequests',
          validated.targetId
        );
        if (adjDoc.status === 404) {
          res.status(400).json({ error: 'Không tìm thấy đề xuất bổ sung chấm công mục tiêu.' });
          return;
        }
        if (adjDoc.status === 200 && adjDoc.fields) {
          const adjUserUid = String(adjDoc.fields.userUid?.stringValue || '').trim();
          const adjKioskId = String(adjDoc.fields.kioskId?.stringValue || '').trim();
          const adjStoreId = String(adjDoc.fields.storeId?.stringValue || '').trim();
          if (kioskId && adjKioskId && adjKioskId !== kioskId) {
            res.status(403).json({ error: 'Đề xuất bổ sung công không khớp với quầy takeaway.' });
            return;
          }
          if (storeId && adjStoreId && adjStoreId !== storeId) {
            res.status(403).json({ error: 'Đề xuất bổ sung công không khớp với cửa hàng.' });
            return;
          }
          if (
            (validated.actionType === 'attendance_adjust_request' ||
              validated.actionType === 'attendance_adjust_cancel') &&
            adjUserUid &&
            adjUserUid !== actorUid
          ) {
            res.status(403).json({ error: 'Không thể ghi nhật ký đề xuất bổ sung công cho nhân sự khác.' });
            return;
          }
        }
      } else if (validated.targetType === 'salary_advance') {
        const advDoc = await fetchFirestoreDocForAudit(
          token,
          'salaryAdvanceRequests',
          validated.targetId
        );
        if (advDoc.status === 404) {
          res.status(400).json({ error: 'Không tìm thấy đề xuất ứng lương mục tiêu.' });
          return;
        }
        if (advDoc.status === 200 && advDoc.fields) {
          const advUserUid = String(advDoc.fields.userUid?.stringValue || '').trim();
          const advStoreId = String(advDoc.fields.storeId?.stringValue || '').trim();
          if (storeId && advStoreId && advStoreId !== storeId) {
            res.status(403).json({ error: 'Đề xuất ứng lương không khớp với cửa hàng.' });
            return;
          }
          if (
            (validated.actionType === 'salary_advance_request' ||
              validated.actionType === 'salary_advance_cancel') &&
            advUserUid &&
            advUserUid !== actorUid
          ) {
            res.status(403).json({ error: 'Không thể ghi nhật ký đề xuất ứng lương cho nhân sự khác.' });
            return;
          }
        }
      } else if (validated.targetType === 'dayoff' && validated.actionType !== 'dayoff_delete') {
        const dayOffDoc = await fetchFirestoreDocForAudit(token, 'staffDayOffs', validated.targetId);
        if (dayOffDoc.status === 404) {
          res.status(400).json({ error: 'Không tìm thấy lịch off mục tiêu.' });
          return;
        }
        if (
          dayOffDoc.status === 200 &&
          dayOffDoc.fields &&
          !isChainOperatorRole(access.role) &&
          access.role !== 'admin' &&
          access.role !== 'owner'
        ) {
          const dayOffUserId = String(dayOffDoc.fields.userId?.stringValue || '').trim();
          if (dayOffUserId && access.staffId && dayOffUserId !== access.staffId) {
            res.status(403).json({ error: 'Không thể ghi nhật ký lịch off cho nhân sự khác.' });
            return;
          }
        }
      } else if (validated.targetType === 'chat_conversation') {
        const convDoc = await fetchFirestoreDocForAudit(token, 'conversations', validated.targetId);
        if (convDoc.status === 404) {
          res.status(400).json({ error: 'Không tìm thấy hội thoại mục tiêu.' });
          return;
        }
      } else if (validated.targetType === 'chat_broadcast') {
        const bcastDoc = await fetchFirestoreDocForAudit(token, 'chatBroadcasts', validated.targetId);
        if (bcastDoc.status === 404) {
          res.status(400).json({ error: 'Không tìm thấy thông báo mục tiêu.' });
          return;
        }
      }
    }

    const changes = validated.changes || [];
    const changesJson = JSON.stringify(changes);

    const actorUserId = access.staffId || actorUid;
    const actorRole = access.role;
    const actorName = await resolveAuthoritativeActorName(req);
    const id = validated.id || `log_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const createdAt = new Date().toISOString();
    const sourceIp = String(req.ip || '').slice(0, 64);

    const existingRow = pushDb
      .prepare('SELECT id FROM audit_logs WHERE id = ?')
      .get(id) as { id?: string } | undefined;
    if (existingRow?.id) {
      res.status(409).json({ error: 'Bản ghi nhật ký với mã này đã tồn tại.' });
      return;
    }

    pushDb
      .prepare(
        `INSERT INTO audit_logs (
          id, actor_uid, actor_user_id, actor_name, actor_role, module,
          action_type, target_type, target_id, target_label,
          store_id, kiosk_id, opening_id, changes_json, summary, source_ip, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        actorUid,
        actorUserId,
        actorName,
        actorRole,
        resolvedModule,
        validated.actionType,
        validated.targetType,
        validated.targetId,
        validated.targetLabel,
        storeId,
        kioskId,
        openingId,
        changesJson,
        validated.summary,
        sourceIp,
        createdAt
      );

    auditInsertCounter += 1;
    void auditInsertCounter;

    const publicEntry = {
      id,
      actorUid,
      actorUserId,
      actorName,
      actorRole,
      module: resolvedModule,
      actionType: validated.actionType,
      targetType: validated.targetType,
      targetId: validated.targetId,
      targetLabel: validated.targetLabel,
      storeId: storeId || undefined,
      kioskId: kioskId || undefined,
      openingId: openingId || undefined,
      changes: changes.length > 0 ? changes : undefined,
      summary: validated.summary,
      createdAt,
    };

    emitStructuredAuditLog(publicEntry);

    res.status(201).json({
      entry: publicEntry,
    });
  });

  app.get('/api/audit/logs', requireFirebaseAuth, requireActiveMember, auditLimiter, async (req: AuthedRequest, res: Response) => {
    const access = req.memberAccess!;
    if (!canCallerViewAuditLogs(access)) {
      res.status(403).json({ error: 'Bạn không có quyền tra cứu nhật ký kiểm toán.' });
      return;
    }

    const canViewAll = access.role === 'admin' || access.role === 'owner';

    const rawLimit = Number(req.query.limit || 400);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 1000) : 400;
    const rawModule = String(req.query.module || '').trim() as AuditLogModule;
    const moduleFilter = VALID_AUDIT_MODULES.includes(rawModule) ? rawModule : '';
    const rawTargetType = String(req.query.targetType || '').trim() as AuditLogTargetType;
    const targetTypeFilter = VALID_AUDIT_TARGET_TYPES.includes(rawTargetType) ? rawTargetType : '';
    const rawOpeningId = String(req.query.openingId || '').trim().slice(0, 128);
    const openingIdFilter = rawOpeningId && /^[a-zA-Z0-9_-]+$/.test(rawOpeningId) ? rawOpeningId : '';
    const rawKioskId = String(req.query.kioskId || '').trim().slice(0, 128);
    const kioskIdFilter = rawKioskId && /^[a-zA-Z0-9_-]+$/.test(rawKioskId) ? rawKioskId : '';

    const rawDaysParam = String(req.query.days ?? '').trim().toLowerCase();
    const rawSinceParam = String(req.query.since ?? '').trim();
    const rawBeforeParam = String(req.query.before ?? '').trim();

    let sinceIso = '';
    if (rawSinceParam && /^\d{4}-\d{2}-\d{2}(T.*)?$/.test(rawSinceParam)) {
      const parsedSince = new Date(rawSinceParam);
      if (!Number.isNaN(parsedSince.getTime())) {
        sinceIso = parsedSince.toISOString();
      }
    } else if (rawDaysParam === 'all') {
      sinceIso = '';
    } else if (rawDaysParam) {
      const parsedDays = Number(rawDaysParam);
      if (Number.isFinite(parsedDays) && parsedDays > 0) {
        const clampedDays = Math.min(Math.trunc(parsedDays), 36500);
        sinceIso = new Date(Date.now() - clampedDays * 86_400_000).toISOString();
      }
    } else if (!openingIdFilter && !kioskIdFilter) {
      sinceIso = new Date(Date.now() - AUDIT_LOG_DEFAULT_DISPLAY_DAYS * 86_400_000).toISOString();
    }

    let beforeIso = '';
    if (rawBeforeParam && /^\d{4}-\d{2}-\d{2}(T.*)?$/.test(rawBeforeParam)) {
      const parsedBefore = new Date(rawBeforeParam);
      if (!Number.isNaN(parsedBefore.getTime())) {
        beforeIso = parsedBefore.toISOString();
      }
    }

    const whereClauses: string[] = [];
    const params: Array<string | number> = [];
    if (moduleFilter) {
      whereClauses.push('module = ?');
      params.push(moduleFilter);
    }
    if (targetTypeFilter) {
      whereClauses.push('target_type = ?');
      params.push(targetTypeFilter);
    }
    if (openingIdFilter) {
      whereClauses.push('(opening_id = ? OR (target_type = ? AND target_id = ?))');
      params.push(openingIdFilter, 'opening', openingIdFilter);
    }
    if (kioskIdFilter) {
      whereClauses.push('(kiosk_id = ? OR (target_type = ? AND target_id = ?))');
      params.push(kioskIdFilter, 'kiosk', kioskIdFilter);
    }
    if (sinceIso) {
      whereClauses.push('created_at >= ?');
      params.push(sinceIso);
    }
    if (beforeIso) {
      whereClauses.push('created_at < ?');
      params.push(beforeIso);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const fetchCap = canViewAll ? limit + 1 : Math.min(2000, (limit + 1) * 3);

    interface AuditRow {
      id: string;
      actor_uid: string;
      actor_user_id: string;
      actor_name: string;
      actor_role: string;
      module: string;
      action_type: string;
      target_type: string;
      target_id: string;
      target_label: string;
      store_id: string;
      kiosk_id: string;
      opening_id: string;
      changes_json: string;
      summary: string;
      created_at: string;
    }

    const rawRows = pushDb
      .prepare(
        `SELECT id, actor_uid, actor_user_id, actor_name, actor_role, module,
                action_type, target_type, target_id, target_label,
                store_id, kiosk_id, opening_id, changes_json, summary, created_at
         FROM audit_logs
         ${whereSql}
         ORDER BY created_at DESC
         LIMIT ?`
      )
      .all(...params, fetchCap) as AuditRow[];

    let filteredRows = rawRows;
    if (!canViewAll) {
      const viewerCtx = await resolveScopedManagerAuditContext(req);
      filteredRows = rawRows.filter((r) => {
        const actionType = r.action_type as AuditLogActionType;
        const mod = (VALID_AUDIT_MODULES.includes(r.module as AuditLogModule)
          ? r.module
          : inferAuditModuleFromAction(actionType)) as AuditLogModule;
        return canCallerViewAuditEntry(viewerCtx, {
          actorUid: r.actor_uid,
          module: mod,
          actionType,
          targetType: r.target_type as AuditLogTargetType,
          targetId: r.target_id,
          storeId: r.store_id || undefined,
          kioskId: r.kiosk_id || undefined,
          openingId: r.opening_id || undefined,
        });
      });
    }

    const hasMore = filteredRows.length > limit || (!canViewAll && rawRows.length >= fetchCap);
    const finalRows = filteredRows.slice(0, limit);
    const nextBefore = finalRows.length > 0 ? finalRows[finalRows.length - 1].created_at : null;

    res.json({
      hasMore,
      nextBefore,
      retentionMode: 'permanent',
      logs: finalRows.map((r) => {
        const actionType = r.action_type as AuditLogActionType;
        const mod = (VALID_AUDIT_MODULES.includes(r.module as AuditLogModule)
          ? r.module
          : inferAuditModuleFromAction(actionType)) as AuditLogModule;
        let parsedChanges: AuditLogChangeItem[] | undefined;
        if (r.changes_json) {
          try {
            const arr = JSON.parse(r.changes_json);
            if (Array.isArray(arr) && arr.length > 0) {
              parsedChanges = arr as AuditLogChangeItem[];
            }
          } catch {
            // Ignore malformed legacy json
          }
        }
        return {
          id: r.id,
          actorUid: r.actor_uid,
          actorUserId: r.actor_user_id,
          actorName: r.actor_name,
          actorRole: normalizeUserRole(r.actor_role),
          module: mod,
          actionType,
          targetType: r.target_type as AuditLogTargetType,
          targetId: r.target_id,
          targetLabel: r.target_label,
          storeId: r.store_id || undefined,
          kioskId: r.kiosk_id || undefined,
          openingId: r.opening_id || undefined,
          changes: parsedChanges,
          summary: r.summary,
          createdAt: r.created_at,
        };
      }),
    });
  });

  app.post('/api/reminders/sync', requireFirebaseAuth, requireOpeningScheduler, pushLimiter, (req: AuthedRequest, res: Response) => {
    const rawItems = Array.isArray(req.body?.openings) ? (req.body.openings as unknown[]).slice(0, 200) : [];
    const nowIso = new Date().toISOString();

    const upsert = pushDb.prepare(
      `INSERT INTO reminder_schedules (
         opening_id, customer_name, location_name, address, start_date, end_date, status,
         recipient_staff_ids_json, per_date_staff_json, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(opening_id) DO UPDATE SET
         customer_name = excluded.customer_name,
         location_name = excluded.location_name,
         address = excluded.address,
         start_date = excluded.start_date,
         end_date = excluded.end_date,
         status = excluded.status,
         recipient_staff_ids_json = excluded.recipient_staff_ids_json,
         per_date_staff_json = excluded.per_date_staff_json,
         updated_at = excluded.updated_at`
    );

    const tx = pushDb.transaction(() => {
      const seenIds: string[] = [];
      for (const raw of rawItems) {
        const item = raw as {
          id?: string;
          customerName?: string;
          locationName?: string;
          address?: string;
          startDate?: string;
          endDate?: string;
          status?: string;
          recipientStaffIds?: string[];
          perDateStaff?: Record<string, string[]>;
        };
        const id = String(item?.id || '').trim().slice(0, 128);
        const startDate = String(item?.startDate || '').trim();
        const endDate = String(item?.endDate || '').trim();
        if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) continue;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) continue;
        const status = item?.status === 'cancelled' ? 'cancelled' : 'active';
        seenIds.push(id);
        upsert.run(
          id,
          String(item.customerName || '').slice(0, 160),
          String(item.locationName || '').slice(0, 160),
          String(item.address || '').slice(0, 400),
          startDate,
          endDate,
          status,
          JSON.stringify(Array.isArray(item.recipientStaffIds) ? item.recipientStaffIds.slice(0, 100) : []),
          JSON.stringify(item.perDateStaff && typeof item.perDateStaff === 'object' ? item.perDateStaff : {}),
          nowIso
        );
      }

      if (seenIds.length > 0) {
        const placeholders = seenIds.map(() => '?').join(',');
        pushDb
          .prepare(`DELETE FROM reminder_schedules WHERE opening_id NOT IN (${placeholders})`)
          .run(...seenIds);
      } else if (req.body?.replaceAll === true) {
        pushDb.prepare('DELETE FROM reminder_schedules').run();
      }
    });

    tx();
    void runDaily18ReminderCheck().catch(() => {});
    res.json({ ok: true, syncedCount: rawItems.length });
  });

  app.post('/api/reminders/hydrate', requireFirebaseAuth, requireActiveMember, pushLimiter, async (req: AuthedRequest, res: Response) => {
    const uid = req.firebaseClaims!.uid;
    const isBootstrap = isBootstrapAdminEmail(req.firebaseClaims!.email);
    const role = req.memberAccess?.role || 'staff';
    const canManageAll = isBootstrap || isChainOperatorRole(role);
    const canHydrateAllDevices = isBootstrap || isManagerOrAdminPushRole(role);

    const hydrated = await hydrateRemindersFromCloud(
      req.firebaseToken!,
      uid,
      canManageAll,
      canHydrateAllDevices
    );
    const checkSummary = canManageAll ? await runDaily18ReminderCheck().catch(() => null) : null;
    res.json({ ok: true, ...hydrated, checkSummary });
  });

  const handleCronReminders = async (req: Request, res: Response): Promise<void> => {
    const authResult = verifyCronSecret(req.headers, process.env.CRON_SECRET);
    if (!authResult.configured) {
      res.status(503).json({
        error: 'CRON_SECRET chưa được cấu hình trên máy chủ.',
      });
      return;
    }
    if (!authResult.authorized) {
      res.status(401).json({
        error: 'Xác thực CRON_SECRET không hợp lệ.',
      });
      return;
    }

    const forceRun = req.query?.force === '1';
    const summary = await runDaily18ReminderCheck({ ignoreHourGate: forceRun });
    res.json({ ok: true, ...summary });
  };

  app.get('/api/cron/reminders', pushLimiter, (req: Request, res: Response) => {
    void handleCronReminders(req, res).catch(() => {
      if (!res.headersSent) {
        res.status(500).json({ error: 'Không thể chạy kiểm tra nhắc lịch.' });
      }
    });
  });

  app.post('/api/cron/reminders', pushLimiter, (req: Request, res: Response) => {
    void handleCronReminders(req, res).catch(() => {
      if (!res.headersSent) {
        res.status(500).json({ error: 'Không thể chạy kiểm tra nhắc lịch.' });
      }
    });
  });


  // --- GEOCODING & GOOGLE MAPS LINK RESOLVER ---
  app.get('/api/geocode', requireFirebaseAuth, requireActiveMember, geocodeLimiter, async (req: AuthedRequest, res: Response) => {
    const latRaw = req.query.lat;
    const lngRaw = req.query.lng;
    if (latRaw !== undefined && lngRaw !== undefined) {
      const lat = Number(latRaw);
      const lng = Number(lngRaw);
      if (!isValidCoordPair(lat, lng)) {
        res.status(400).json({ error: 'Tọa độ không hợp lệ.' });
        return;
      }
      const displayName = await reverseGeocodeCoords(lat, lng);
      res.json({
        results: displayName ? [{ displayName, lat, lng }] : [],
      });
      return;
    }

    const q = String(req.query.q || '').trim().slice(0, 250);
    if (!q || q.length < 2) {
      res.json({ results: [] });
      return;
    }

    try {
      const results = await geocodeAddressCandidates(q);
      res.json({ results });
    } catch {
      res.status(502).json({ error: 'Lỗi kết nối dịch vụ bản đồ.' });
    }
  });

  app.post('/api/resolve-maps-link', requireFirebaseAuth, requireActiveMember, geocodeLimiter, async (req: AuthedRequest, res: Response) => {
    const rawUrl = String(req.body?.url || '').trim().slice(0, 2000);
    if (!rawUrl) {
      res.status(400).json({ error: 'Vui lòng nhập liên kết Google Maps.' });
      return;
    }

    if (!isAllowedGoogleMapsUrl(rawUrl)) {
      res.status(400).json({
        error: 'Chỉ hỗ trợ liên kết Google Maps chính thức (maps.app.goo.gl, google.com/maps, goo.gl/maps).',
      });
      return;
    }

    const enrichSuggestedAddress = async (
      rawPlaceQuery: string,
      lat: number,
      lng: number
    ): Promise<string | undefined> => {
      const cleanQuery = rawPlaceQuery.trim();
      if (!needsReverseAddressEnrichment(cleanQuery)) {
        return cleanQuery || undefined;
      }
      const reverseAddr = await reverseGeocodeCoords(lat, lng);
      const composed = composeSuggestedAddress(cleanQuery, reverseAddr);
      return composed || undefined;
    };

    const directCoords = parseGoogleMapsCoordsWithPrecision(rawUrl);
    const directQuery = extractPlaceQueryFromGoogleMapsUrl(rawUrl);
    if (directCoords?.precision === 'pin') {
      const suggestedAddress = await enrichSuggestedAddress(directQuery, directCoords.lat, directCoords.lng);
      res.json({
        lat: directCoords.lat,
        lng: directCoords.lng,
        precision: directCoords.precision,
        resolvedUrl: rawUrl,
        suggestedAddress,
      });
      return;
    }

    try {
      const parsed = new URL(rawUrl);

      // If link already wraps a deep link in ?link=..., unwrap ONLY if inner URL is also an allowed Google Maps URL
      const wrappedLink = parsed.searchParams.get('link');
      const targetUrl =
        wrappedLink && isAllowedGoogleMapsUrl(wrappedLink) ? wrappedLink : parsed.toString();

      const { finalUrl, bodyText } = await resolveGoogleMapsSafely(targetUrl);

      const urlCoords = parseGoogleMapsCoordsWithPrecision(finalUrl);
      const urlPlaceQuery = extractPlaceQueryFromGoogleMapsUrl(finalUrl);
      const htmlCoords = urlCoords?.precision === 'pin' ? null : extractSafeCoordsFromGoogleMapsHtml(bodyText);
      const bestPlaceQuery = urlPlaceQuery || extractPlaceQueryFromHtml(bodyText) || directQuery;

      const bestCoords =
        urlCoords?.precision === 'pin'
          ? urlCoords
          : htmlCoords?.precision === 'pin'
          ? htmlCoords
          : urlCoords || htmlCoords || directCoords;

      if (bestCoords) {
        const suggestedAddress = await enrichSuggestedAddress(bestPlaceQuery, bestCoords.lat, bestCoords.lng);
        res.json({
          lat: bestCoords.lat,
          lng: bestCoords.lng,
          precision: bestCoords.precision,
          resolvedUrl: sanitizeSafeHttpUrl(finalUrl, 1000) || rawUrl,
          suggestedAddress,
        });
        return;
      }

      // Fallback: geocode extracted place name & street address from the resolved Google Maps URL/HTML
      if (bestPlaceQuery) {
        const queries = buildVietnameseAddressQueries(bestPlaceQuery);
        for (const candidateQuery of queries) {
          const hits = await geocodeAddressCandidates(candidateQuery);
          if (hits.length > 0) {
            const suggestedAddress = await enrichSuggestedAddress(bestPlaceQuery, hits[0].lat, hits[0].lng);
            res.json({
              lat: hits[0].lat,
              lng: hits[0].lng,
              precision: 'pin',
              resolvedUrl: sanitizeSafeHttpUrl(finalUrl, 1000) || rawUrl,
              suggestedAddress: suggestedAddress || bestPlaceQuery,
            });
            return;
          }
        }
      }

      res.status(404).json({
        error:
          'Không trích xuất được tọa độ từ liên kết này. Bạn có thể bấm Định vị hiện tại hoặc chọn trực tiếp trên bản đồ.',
      });
    } catch {
      if (directCoords) {
        const suggestedAddress = await enrichSuggestedAddress(directQuery, directCoords.lat, directCoords.lng);
        res.json({
          lat: directCoords.lat,
          lng: directCoords.lng,
          precision: directCoords.precision,
          resolvedUrl: rawUrl,
          suggestedAddress,
        });
        return;
      }
      res.status(400).json({ error: 'Không thể phân giải liên kết Google Maps.' });
    }
  });

  // --- VITE / STATIC SERVING ---
  const isBrandIconAssetPath = (p: string): boolean =>
    p.endsWith('/favicon.ico') ||
    p.endsWith('/apple-touch-icon.png') ||
    p.endsWith('/pwa-192x192.png') ||
    p.endsWith('/pwa-512x512.png') ||
    p.endsWith('/pwa-maskable-512x512.png') ||
    p.endsWith('/pwa-badge-96x96.png');

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          const normalized = filePath.replace(/\\/g, '/');
          if (
            normalized.endsWith('/sw.js') ||
            normalized.endsWith('/manifest.webmanifest') ||
            normalized.endsWith('/version.json') ||
            normalized.endsWith('/index.html')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (isBrandIconAssetPath(normalized)) {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          } else if (normalized.includes('/assets/') || normalized.includes('/fonts/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use((req: Request, res: Response, next: NextFunction) => {
      const reqPath = req.path || '';
      if (
        reqPath === '/' ||
        reqPath === '/index.html' ||
        reqPath === '/sw.js' ||
        reqPath === '/dev-sw.js' ||
        reqPath === '/version.json' ||
        reqPath.endsWith('.webmanifest')
      ) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      } else if (isBrandIconAssetPath(reqPath)) {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      }
      next();
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patched = result.code
          .replaceAll('await wsTransport.connect(handlers);', 'return;')
          .replaceAll('await wsTransport.disconnect();', 'return;')
          .replaceAll('wsTransport.send(data);', 'return;');
        res.setHeader('Content-Type', 'application/javascript');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
