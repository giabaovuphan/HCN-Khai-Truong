import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { SemVerBumpLevel } from '../src/shared/appVersion.ts';
import { formatAppVersionDisplayTag } from '../src/shared/appVersion.ts';
import {
  assessWorkspaceDeltaReleaseImpact,
  buildAutoReleaseSummary,
  diffWorkspaceSnapshots,
  normalizeRepoRelativePath,
  resolveNextAppVersion,
  syncChangelogMarkdown,
  syncFallbackVersionSource,
  type WorkspaceFileDelta,
  type WorkspaceVersionSnapshot,
} from '../src/shared/releaseAutomation.ts';

const ROOT_DIR = process.cwd();
const PACKAGE_JSON_PATH = path.resolve(ROOT_DIR, 'package.json');
const APP_VERSION_TS_PATH = path.resolve(ROOT_DIR, 'src/shared/appVersion.ts');
const VERSIONING_MD_PATH = path.resolve(ROOT_DIR, 'VERSIONING.md');
const SNAPSHOT_PATH = path.resolve(ROOT_DIR, '.version-state.json');

const SCAN_ROOT_FILES = [
  'server.ts',
  'index.html',
  'vite.config.ts',
  'firestore.rules',
  'firebase-blueprint.json',
  'metadata.json',
];

const SCAN_ROOT_DIRS = ['src', 'public'];

interface CliOptions {
  level: SemVerBumpLevel | 'auto';
  summary: string;
  dateIso: string;
  dryRun: boolean;
  build: boolean;
  initSnapshot: boolean;
  json: boolean;
}

function parseCliArgs(argv: string[]): CliOptions {
  let level: SemVerBumpLevel | 'auto' = 'auto';
  let summary = '';
  let dateIso = new Date().toISOString().slice(0, 10);
  let dryRun = false;
  let build = false;
  let initSnapshot = false;
  let json = false;

  for (const arg of argv) {
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--build') {
      build = true;
    } else if (arg === '--init-snapshot') {
      initSnapshot = true;
    } else if (arg === '--json') {
      json = true;
    } else if (arg === '--major') {
      level = 'major';
    } else if (arg === '--minor') {
      level = 'minor';
    } else if (arg === '--patch') {
      level = 'patch';
    } else if (arg === '--none') {
      level = 'none';
    } else if (arg.startsWith('--level=')) {
      const val = arg.slice('--level='.length).trim().toLowerCase();
      if (val === 'major' || val === 'minor' || val === 'patch' || val === 'none' || val === 'auto') {
        level = val;
      } else {
        throw new Error(`Giá trị --level không hợp lệ: "${val}"`);
      }
    } else if (arg.startsWith('--summary=')) {
      summary = arg.slice('--summary='.length);
    } else if (arg.startsWith('--date=')) {
      dateIso = arg.slice('--date='.length).trim();
    }
  }

  return { level, summary, dateIso, dryRun, build, initSnapshot, json };
}

function hashFileSha256(absPath: string): string {
  const buf = fs.readFileSync(absPath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function walkDirectoryFiles(dirAbs: string, acc: string[]): void {
  if (!fs.existsSync(dirAbs)) return;
  const entries = fs.readdirSync(dirAbs, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.')) {
      continue;
    }
    const full = path.join(dirAbs, entry.name);
    if (entry.isDirectory()) {
      walkDirectoryFiles(full, acc);
    } else if (entry.isFile()) {
      acc.push(full);
    }
  }
}

function collectCurrentWorkspaceHashes(): Record<string, string> {
  const files: string[] = [];
  for (const rel of SCAN_ROOT_FILES) {
    const abs = path.resolve(ROOT_DIR, rel);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      files.push(abs);
    }
  }
  for (const dirRel of SCAN_ROOT_DIRS) {
    walkDirectoryFiles(path.resolve(ROOT_DIR, dirRel), files);
  }

  const map: Record<string, string> = {};
  for (const abs of files) {
    const rel = normalizeRepoRelativePath(path.relative(ROOT_DIR, abs));
    map[rel] = hashFileSha256(abs);
  }
  return map;
}

function tryReadGitChangedDelta(): WorkspaceFileDelta | null {
  if (!fs.existsSync(path.resolve(ROOT_DIR, '.git'))) {
    return null;
  }
  try {
    const raw = execSync('git status --porcelain', {
      cwd: ROOT_DIR,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const added: string[] = [];
    const modified: string[] = [];
    const removed: string[] = [];
    for (const line of raw.split('\n')) {
      if (!line.trim()) continue;
      const status = line.slice(0, 2);
      const filePart = normalizeRepoRelativePath(line.slice(3));
      if (!filePart) continue;
      if (status.includes('?') || status.includes('A')) {
        added.push(filePart);
      } else if (status.includes('D')) {
        removed.push(filePart);
      } else {
        modified.push(filePart);
      }
    }
    return { added, modified, removed };
  } catch {
    return null;
  }
}

function readPreviousSnapshot(): WorkspaceVersionSnapshot | null {
  if (!fs.existsSync(SNAPSHOT_PATH)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8')) as WorkspaceVersionSnapshot;
    if (parsed && typeof parsed.files === 'object' && parsed.files !== null) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function main(): void {
  const opts = parseCliArgs(process.argv.slice(2));
  const pkgRaw = fs.readFileSync(PACKAGE_JSON_PATH, 'utf8');
  const pkg = JSON.parse(pkgRaw) as { version?: string; [k: string]: unknown };
  const currentVersion = String(pkg.version || '').trim();
  if (!currentVersion) {
    throw new Error('Không tìm thấy trường "version" trong package.json');
  }

  const currentHashes = collectCurrentWorkspaceHashes();

  if (opts.initSnapshot) {
    if (!opts.dryRun) {
      const snap: WorkspaceVersionSnapshot = {
        version: currentVersion,
        updatedAt: new Date().toISOString(),
        files: currentHashes,
      };
      fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify(snap, null, 2) + '\n', 'utf8');
    }
    const out = {
      action: 'init-snapshot',
      currentVersion,
      trackedFiles: Object.keys(currentHashes).length,
      dryRun: opts.dryRun,
    };
    console.log(opts.json ? JSON.stringify(out, null, 2) : `Đã khởi tạo snapshot phiên bản v${currentVersion} (${out.trackedFiles} tệp).`);
    return;
  }

  const previousSnapshot = readPreviousSnapshot();
  const gitDelta = tryReadGitChangedDelta();

  const delta: WorkspaceFileDelta = previousSnapshot
    ? diffWorkspaceSnapshots(previousSnapshot.files, currentHashes)
    : gitDelta || { added: [], modified: [], removed: [] };

  const assessment = assessWorkspaceDeltaReleaseImpact(delta, {
    explicitLevel: opts.level,
    summary: opts.summary,
  });

  const nextInfo = resolveNextAppVersion(currentVersion, assessment.signals);
  const nextVersion = nextInfo.nextVersion;
  const changedVersion = nextVersion !== currentVersion;
  const effectiveSummary =
    opts.summary.trim() || buildAutoReleaseSummary(delta, assessment.level);

  const syncedTargets: string[] = [];

  if (!opts.dryRun) {
    if (changedVersion) {
      pkg.version = nextVersion;
      fs.writeFileSync(PACKAGE_JSON_PATH, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
      syncedTargets.push('package.json');

      const appVersionSrc = fs.readFileSync(APP_VERSION_TS_PATH, 'utf8');
      const nextAppVersionSrc = syncFallbackVersionSource(appVersionSrc, nextVersion);
      if (nextAppVersionSrc !== appVersionSrc) {
        fs.writeFileSync(APP_VERSION_TS_PATH, nextAppVersionSrc, 'utf8');
        syncedTargets.push('src/shared/appVersion.ts');
      }

      const changelogSrc = fs.readFileSync(VERSIONING_MD_PATH, 'utf8');
      const nextChangelog = syncChangelogMarkdown(changelogSrc, {
        version: nextVersion,
        summary: effectiveSummary,
        dateIso: opts.dateIso,
      });
      if (nextChangelog !== changelogSrc) {
        fs.writeFileSync(VERSIONING_MD_PATH, nextChangelog, 'utf8');
        syncedTargets.push('VERSIONING.md');
      }
    }

    const updatedHashes = collectCurrentWorkspaceHashes();
    const nextSnap: WorkspaceVersionSnapshot = {
      version: nextVersion,
      updatedAt: new Date().toISOString(),
      files: updatedHashes,
    };
    fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify(nextSnap, null, 2) + '\n', 'utf8');
    syncedTargets.push('.version-state.json');

    if (opts.build && changedVersion) {
      execSync('npm run build', { cwd: ROOT_DIR, stdio: 'inherit' });
      syncedTargets.push('dist/version.json', 'dist/sw.js');
    }
  }

  const result = {
    previousVersion: currentVersion,
    nextVersion,
    displayTag: formatAppVersionDisplayTag(nextVersion),
    level: assessment.level,
    changedVersion,
    dryRun: opts.dryRun,
    reasons: assessment.reasons,
    runtimeChangedCount: assessment.runtimeChangedPaths.length,
    summary: effectiveSummary,
    syncedTargets,
  };

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
  } else if (opts.dryRun) {
    console.log(
      `[DRY-RUN] ${currentVersion} -> ${nextVersion} (${assessment.level}) | ${assessment.reasons.join(' ')}`
    );
  } else if (changedVersion) {
    console.log(
      `Đã tự động nâng phiên bản: v${currentVersion} -> ${result.displayTag} (${assessment.level}). Đồng bộ: ${syncedTargets.join(', ')}.`
    );
  } else {
    console.log(
      `Không có thay đổi cần tăng phiên bản — giữ nguyên ${result.displayTag} (snapshot đã cập nhật).`
    );
  }
}

main();
