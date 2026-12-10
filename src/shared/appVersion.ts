declare const __APP_VERSION__: string | undefined;

export const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const CORE_SEMVER_REGEX = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/;

export type SemVerBumpLevel = 'none' | 'patch' | 'minor' | 'major';

export interface ReleaseImpactSignals {
  /** Thay đổi kiến trúc nền tảng, mô hình dữ liệu/bảo mật cốt lõi hoặc luồng xác thực tổng thể */
  breakingArchitectureChange?: boolean;
  /** Bổ sung tính năng mới, màn hình/luồng nghiệp vụ mới hoặc mở rộng báo cáo tương thích ngược */
  newFeature?: boolean;
  /** Sửa lỗi, tinh chỉnh logic hiện có, tối ưu hiệu năng, bảo mật cục bộ hoặc tài sản giao diện nhỏ */
  bugFixOrOptimization?: boolean;
}

export interface SemVerParts {
  major: number;
  minor: number;
  patch: number;
}

export const APP_RELEASE_STAGE = 'Beta';
export const FALLBACK_APP_VERSION = '3.12.2';

export function formatAppVersionTag(rawVersion?: string): string {
  const clean = String(rawVersion ?? '').trim().replace(/^v/i, '');
  if (SEMVER_REGEX.test(clean)) {
    return `v${clean}`;
  }
  return `v${FALLBACK_APP_VERSION}`;
}

export function formatAppVersionDisplayTag(
  rawVersion?: string,
  releaseStage = APP_RELEASE_STAGE
): string {
  const tag = formatAppVersionTag(rawVersion);
  const suffix = String(releaseStage ?? '').trim();
  return suffix ? `${tag} ${suffix}` : tag;
}

export function parseSemVerParts(rawVersion: string): SemVerParts | null {
  const clean = String(rawVersion ?? '').trim().replace(/^v/i, '');
  const match = CORE_SEMVER_REGEX.exec(clean);
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) {
    return null;
  }
  return { major, minor, patch };
}

export function isRemoteVersionNewer(currentVersion: string, remoteVersion: string): boolean {
  const current = parseSemVerParts(currentVersion);
  const remote = parseSemVerParts(remoteVersion);
  if (!current || !remote) return false;
  if (remote.major !== current.major) return remote.major > current.major;
  if (remote.minor !== current.minor) return remote.minor > current.minor;
  return remote.patch > current.patch;
}

export function serializeAutoReloadAttempt(targetVersion: string, nowMs: number): string {
  return JSON.stringify({
    version: formatAppVersionTag(targetVersion),
    timestamp: Math.max(0, Math.floor(nowMs)),
  });
}

export function shouldAutoReloadForVersion(
  targetVersion: string,
  nowMs: number,
  storedRaw: string | null,
  cooldownMs = 60_000
): boolean {
  if (!storedRaw) return true;
  try {
    const parsed = JSON.parse(storedRaw) as { version?: string; timestamp?: number };
    const normalizedTarget = formatAppVersionTag(targetVersion);
    if (
      parsed?.version === normalizedTarget &&
      typeof parsed.timestamp === 'number' &&
      Number.isFinite(parsed.timestamp) &&
      nowMs - parsed.timestamp >= 0 &&
      nowMs - parsed.timestamp < cooldownMs
    ) {
      return false;
    }
  } catch {
    return true;
  }
  return true;
}

export function classifyReleaseImpact(signals: ReleaseImpactSignals): SemVerBumpLevel {
  if (signals.breakingArchitectureChange) return 'major';
  if (signals.newFeature) return 'minor';
  if (signals.bugFixOrOptimization) return 'patch';
  return 'none';
}

export function bumpSemVer(currentVersion: string, level: SemVerBumpLevel): string {
  const parts = parseSemVerParts(currentVersion);
  if (!parts) {
    throw new Error(`Phiên bản SemVer không hợp lệ: "${currentVersion}"`);
  }
  if (level === 'none') {
    return `${parts.major}.${parts.minor}.${parts.patch}`;
  }
  if (level === 'major') {
    return `${parts.major + 1}.0.0`;
  }
  if (level === 'minor') {
    return `${parts.major}.${parts.minor + 1}.0`;
  }
  return `${parts.major}.${parts.minor}.${parts.patch + 1}`;
}

export function resolveNextAppVersion(
  currentVersion: string,
  signals: ReleaseImpactSignals
): { level: SemVerBumpLevel; nextVersion: string; tag: string } {
  const level = classifyReleaseImpact(signals);
  const nextVersion = bumpSemVer(currentVersion, level);
  return {
    level,
    nextVersion,
    tag: formatAppVersionTag(nextVersion),
  };
}

const RAW_BUILD_VERSION =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : FALLBACK_APP_VERSION;

export const APP_VERSION_TAG = formatAppVersionTag(RAW_BUILD_VERSION);

export const APP_VERSION_DISPLAY_TAG = formatAppVersionDisplayTag(RAW_BUILD_VERSION);
