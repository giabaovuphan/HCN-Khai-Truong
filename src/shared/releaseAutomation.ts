import {
  APP_RELEASE_STAGE,
  bumpSemVer,
  classifyReleaseImpact,
  formatAppVersionDisplayTag,
  formatAppVersionTag,
  parseSemVerParts,
  resolveNextAppVersion,
  SEMVER_REGEX,
  type ReleaseImpactSignals,
  type SemVerBumpLevel,
} from './appVersion.ts';

export interface WorkspaceVersionSnapshot {
  version: string;
  updatedAt: string;
  files: Record<string, string>;
}

export interface WorkspaceFileDelta {
  added: string[];
  modified: string[];
  removed: string[];
}

export interface AutoVersionAssessment {
  level: SemVerBumpLevel;
  signals: ReleaseImpactSignals;
  reasons: string[];
  runtimeChangedPaths: string[];
}

const NON_RUNTIME_PREFIXES = ['tests/', 'scripts/', '.aistudio/', 'data/', 'dist/'];
const NON_RUNTIME_FILES = new Set([
  'VERSIONING.md',
  '.version-state.json',
  'security_spec.md',
  'README.md',
  'tsconfig.json',
  'eslint.config.js',
  'firestore.rules.test.ts',
]);

const NEW_FEATURE_PREFIXES = [
  'src/components/',
  'src/utils/',
  'src/hooks/',
  'src/server/',
];

const CORE_ARCHITECTURE_PATHS = new Set([
  'firebase-blueprint.json',
]);

export function normalizeRepoRelativePath(inputPath: string): string {
  return String(inputPath || '')
    .replace(/\\/g, '/')
    .replace(/^\.?\//, '')
    .trim();
}

export function isRuntimeAffectingPath(relPath: string): boolean {
  const clean = normalizeRepoRelativePath(relPath);
  if (!clean) return false;
  if (NON_RUNTIME_FILES.has(clean)) return false;
  if (clean.endsWith('.md')) return false;
  for (const prefix of NON_RUNTIME_PREFIXES) {
    if (clean.startsWith(prefix)) return false;
  }
  return true;
}

export function diffWorkspaceSnapshots(
  previousFiles: Record<string, string>,
  currentFiles: Record<string, string>
): WorkspaceFileDelta {
  const prevKeys = new Set(Object.keys(previousFiles));
  const currKeys = new Set(Object.keys(currentFiles));

  const added: string[] = [];
  const modified: string[] = [];
  const removed: string[] = [];

  for (const key of Array.from(currKeys).sort()) {
    if (!prevKeys.has(key)) {
      added.push(key);
    } else if (previousFiles[key] !== currentFiles[key]) {
      modified.push(key);
    }
  }

  for (const key of Array.from(prevKeys).sort()) {
    if (!currKeys.has(key)) {
      removed.push(key);
    }
  }

  return { added, modified, removed };
}

export function assessWorkspaceDeltaReleaseImpact(
  delta: WorkspaceFileDelta,
  options?: {
    explicitLevel?: SemVerBumpLevel | 'auto';
    summary?: string;
  }
): AutoVersionAssessment {
  const runtimeAdded = delta.added.filter(isRuntimeAffectingPath);
  const runtimeModified = delta.modified.filter(isRuntimeAffectingPath);
  const runtimeRemoved = delta.removed.filter(isRuntimeAffectingPath);
  const runtimeChangedPaths = Array.from(
    new Set([...runtimeAdded, ...runtimeModified, ...runtimeRemoved])
  ).sort();

  const summary = String(options?.summary || '').trim();
  const explicit = options?.explicitLevel;

  if (explicit && explicit !== 'auto') {
    const signals: ReleaseImpactSignals = {
      breakingArchitectureChange: explicit === 'major',
      newFeature: explicit === 'minor',
      bugFixOrOptimization: explicit === 'patch',
    };
    return {
      level: explicit,
      signals,
      reasons: [`Áp dụng mức tăng chỉ định: ${explicit}`],
      runtimeChangedPaths,
    };
  }

  const reasons: string[] = [];
  const signals: ReleaseImpactSignals = {};

  if (/\[(major|breaking)\]/i.test(summary) || /\bbreaking\b/i.test(summary)) {
    signals.breakingArchitectureChange = true;
    reasons.push('Phát hiện tín hiệu thay đổi kiến trúc lớn / breaking trong mô tả đợt cập nhật.');
  }

  const hasNewModuleFile = runtimeAdded.some((file) =>
    NEW_FEATURE_PREFIXES.some((prefix) => file.startsWith(prefix))
  );
  const hasFeatureKeyword =
    /\[(minor|feat|feature)\]/i.test(summary) ||
    /tính năng mới|bổ sung|phân hệ mới|hướng dẫn sử dụng/i.test(summary);

  if (hasNewModuleFile) {
    signals.newFeature = true;
    reasons.push(`Có tệp tính năng/module mới (${runtimeAdded.join(', ')}).`);
  } else if (hasFeatureKeyword) {
    signals.newFeature = true;
    reasons.push('Mô tả cập nhật thể hiện bổ sung tính năng mới.');
  }

  const hasRuntimeFixOrRefactor =
    runtimeAdded.length > 0 ||
    runtimeModified.length > 0 ||
    runtimeRemoved.length > 0 ||
    runtimeChangedPaths.some((p) => CORE_ARCHITECTURE_PATHS.has(p));

  if (hasRuntimeFixOrRefactor) {
    signals.bugFixOrOptimization = true;
    if (!signals.newFeature && !signals.breakingArchitectureChange) {
      reasons.push(`Có thay đổi mã nguồn/cấu hình chạy ứng dụng (${runtimeChangedPaths.length} tệp).`);
    }
  }

  if (runtimeChangedPaths.length === 0 && !signals.newFeature && !signals.breakingArchitectureChange) {
    reasons.push('Không phát hiện thay đổi mã nguồn chạy ứng dụng kể từ lần đồng bộ phiên bản gần nhất.');
  }

  const level = classifyReleaseImpact(signals);
  return {
    level,
    signals,
    reasons,
    runtimeChangedPaths,
  };
}

export function syncFallbackVersionSource(sourceContent: string, nextVersion: string): string {
  if (!SEMVER_REGEX.test(nextVersion) || !parseSemVerParts(nextVersion)) {
    throw new Error(`Phiên bản SemVer không hợp lệ: "${nextVersion}"`);
  }
  const pattern = /(export\s+const\s+FALLBACK_APP_VERSION\s*=\s*')([^']+)(';)/;
  if (!pattern.test(sourceContent)) {
    throw new Error('Không tìm thấy FALLBACK_APP_VERSION trong appVersion.ts');
  }
  return sourceContent.replace(pattern, `$1${nextVersion}$3`);
}

export function syncChangelogMarkdown(
  markdown: string,
  params: {
    version: string;
    summary: string;
    stage?: string;
    dateIso?: string;
  }
): string {
  const cleanVersion = String(params.version || '').trim().replace(/^v/i, '');
  if (!SEMVER_REGEX.test(cleanVersion)) {
    throw new Error(`Phiên bản không hợp lệ khi cập nhật lịch sử: "${params.version}"`);
  }

  const stage = params.stage !== undefined ? params.stage : APP_RELEASE_STAGE;
  const displayTag = formatAppVersionDisplayTag(cleanVersion, stage);
  const tag = formatAppVersionTag(cleanVersion);
  const datePart = String(params.dateIso || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const summaryText = String(params.summary || '').trim() || `Cập nhật tự động phiên bản ${displayTag}.`;

  let updated = markdown;

  // 1. Update section 1 baseline reference
  const baselinePattern = /(mốc chuẩn hiện tại là \*\*`)([^`]+)(`\*\* \(`[^`]+`\))/;
  if (baselinePattern.test(updated)) {
    updated = updated.replace(
      baselinePattern,
      `mốc chuẩn hiện tại là **\`${cleanVersion}\`** (\`${displayTag}\`)`
    );
  }

  // 2. Insert or update milestone line under Section 4
  const entryLine = `- **\`${tag}\`** (${datePart}): ${summaryText}`;
  const existingEntryPattern = new RegExp(
    `^- \\*\\*\\\`${tag.replace(/\./g, '\\.')}\\\`\\*\\*(?: \\([^)]*\\))?:.*$`,
    'm'
  );

  if (existingEntryPattern.test(updated)) {
    updated = updated.replace(existingEntryPattern, entryLine);
  } else {
    const section4Header = '## 4. Lịch sử các mốc lớn';
    const headerIdx = updated.indexOf(section4Header);
    if (headerIdx !== -1) {
      const trimmedEnd = updated.trimEnd();
      updated = `${trimmedEnd}\n${entryLine}\n`;
    } else {
      updated = `${updated.trimEnd()}\n\n${section4Header}\n${entryLine}\n`;
    }
  }

  return updated;
}

export function buildAutoReleaseSummary(
  delta: WorkspaceFileDelta,
  level: SemVerBumpLevel
): string {
  const addedRuntime = delta.added.filter(isRuntimeAffectingPath);
  const modifiedRuntime = delta.modified.filter(isRuntimeAffectingPath);
  const parts: string[] = [];
  if (addedRuntime.length > 0) {
    parts.push(`bổ sung ${addedRuntime.slice(0, 3).join(', ')}${addedRuntime.length > 3 ? ` (+${addedRuntime.length - 3} tệp)` : ''}`);
  }
  if (modifiedRuntime.length > 0) {
    parts.push(`cập nhật ${modifiedRuntime.slice(0, 4).join(', ')}${modifiedRuntime.length > 4 ? ` (+${modifiedRuntime.length - 4} tệp)` : ''}`);
  }
  if (parts.length === 0) {
    return level === 'minor'
      ? 'Bổ sung tính năng mới và đồng bộ cấu hình PWA.'
      : 'Cập nhật tối ưu, sửa lỗi và đồng bộ cấu hình PWA.';
  }
  const prefix =
    level === 'major'
      ? 'Nâng cấp kiến trúc và '
      : level === 'minor'
      ? 'Phát hành tính năng mới: '
      : 'Bảo trì & tinh chỉnh: ';
  return `${prefix}${parts.join('; ')}.`;
}

export { bumpSemVer, resolveNextAppVersion };
