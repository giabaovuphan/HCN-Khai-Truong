import React, { useState } from 'react';
import {
  Building2,
  ChevronRight,
  LogOut,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import type {
  AppModuleId,
  TakeawayStore,
  ThemePreference,
  UserProfile,
  UserRole,
} from '../shared/types';
import { APP_VERSION_DISPLAY_TAG } from '../shared/appVersion';
import { forceRefreshPwaApplication } from '../lib/pwaCacheReset';
import { roleLabel } from '../utils/scheduleUtils';

interface AccountProfileViewProps {
  currentUser: UserProfile;
  sessionRole: UserRole;
  stores: TakeawayStore[];
  allowedWorkspaces: AppModuleId[];
  defaultWorkspace?: AppModuleId;
  themePreference: ThemePreference;
  onChangeTheme: (pref: ThemePreference) => void;
  onUpdateSelfDefaultWorkspace: (workspace: AppModuleId) => Promise<void>;
  onReplayOnboardingTips: () => void;
  onRefreshData: () => void;
  onLogout: () => Promise<void>;
}

function getInitials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'NV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const AccountProfileView: React.FC<AccountProfileViewProps> = ({
  currentUser,
  sessionRole,
  stores,
  allowedWorkspaces,
  defaultWorkspace,
  themePreference,
  onChangeTheme,
  onUpdateSelfDefaultWorkspace,
  onReplayOnboardingTips,
  onRefreshData,
  onLogout,
}) => {
  const [savingWorkspace, setSavingWorkspace] = useState(false);
  const [refreshingCache, setRefreshingCache] = useState(false);

  const unitLabel =
    stores.find(
      (s) => s.id === currentUser.storeId || s.id === currentUser.assignedStoreIds?.[0]
    )?.name || 'HCN Coffee';

  async function handleWorkspaceChange(ws: AppModuleId) {
    if (savingWorkspace || ws === defaultWorkspace) return;
    setSavingWorkspace(true);
    try {
      await onUpdateSelfDefaultWorkspace(ws);
    } finally {
      setSavingWorkspace(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left Column: Account Identity & Default Workspace */}
      <div className="lg:col-span-5 space-y-4">
        <section className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 overflow-hidden divide-y divide-[#efe8dc] dark:divide-zinc-800">
          <div className="p-4 flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#ea580c] to-[#9a3412] text-white font-bold text-lg flex items-center justify-center shrink-0 shadow-sm">
              {getInitials(currentUser.internalName)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-base font-bold text-zinc-900 dark:text-zinc-100 truncate">
                {currentUser.internalName}
              </div>
              <div className="text-xs text-[#c2410c] dark:text-orange-400 font-semibold mt-0.5 flex flex-wrap items-center gap-x-1.5">
                <span>{roleLabel(sessionRole)}</span>
                {currentUser.staffCode && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{currentUser.staffCode}</span>
                  </>
                )}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5 font-mono">
                {currentUser.linkedEmail || currentUser.username}
              </div>
            </div>
          </div>

          <div className="px-4 py-3 flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2 text-zinc-600 dark:text-zinc-300 font-medium">
              <Building2 className="w-4 h-4 text-zinc-400 shrink-0" />
              <span>Đơn vị công tác</span>
            </span>
            <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {unitLabel}
            </span>
          </div>

          {allowedWorkspaces.length > 0 && (
            <div className="p-4 space-y-2">
              <div className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                Phân hệ mặc định khi mở app
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {allowedWorkspaces.map((ws) => {
                  const active = defaultWorkspace === ws;
                  const label = ws === 'takeaway' ? 'Quầy Takeaway' : 'Khai Trương';
                  return (
                    <button
                      key={ws}
                      type="button"
                      disabled={savingWorkspace}
                      onClick={() => void handleWorkspaceChange(ws)}
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        active
                          ? 'bg-orange-600 border-orange-600 text-white'
                          : 'bg-white dark:bg-zinc-900 border-[#e6dfd3] dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Theme, Tips, Sync, Cache Reset, Version & Logout */}
      <div className="lg:col-span-7 space-y-4">
        {/* Theme Appearance */}
        <section className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 overflow-hidden">
          <div className="p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <Palette className="w-4 h-4 text-[#c2410c] dark:text-orange-400" />
              <span>Giao diện hiển thị</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#f4efe5] dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-800">
              {(
                [
                  { id: 'light', label: 'Sáng', Icon: Sun },
                  { id: 'dark', label: 'Tối', Icon: Moon },
                  { id: 'system', label: 'Thiết bị', Icon: Monitor },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = themePreference === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeTheme(id)}
                    className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      active
                        ? 'bg-orange-600 text-white'
                        : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Tips Replay & Data Refresh */}
        <section className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 overflow-hidden divide-y divide-[#efe8dc] dark:divide-zinc-800">
          <button
            type="button"
            data-tour="profile-replay-tips"
            onClick={onReplayOnboardingTips}
            className="w-full px-4 py-3.5 hover:bg-[#f6f1e8] dark:hover:bg-zinc-800/50 flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5 text-sm font-medium text-zinc-900 dark:text-zinc-100">
              <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Xem lại hướng dẫn nhanh</span>
            </span>
            <ChevronRight className="w-4 h-4 text-zinc-400" />
          </button>

          <button
            type="button"
            onClick={onRefreshData}
            className="w-full px-4 py-3.5 hover:bg-[#f6f1e8] dark:hover:bg-zinc-800/50 flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5 text-sm font-medium text-zinc-900 dark:text-zinc-100">
              <RefreshCw className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Đồng bộ lại dữ liệu tức thì</span>
            </span>
            <ChevronRight className="w-4 h-4 text-zinc-400" />
          </button>
        </section>

        {/* Version, PWA Cache Reset + Logout */}
        <section className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 overflow-hidden divide-y divide-[#efe8dc] dark:divide-zinc-800">
          <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2 text-zinc-600 dark:text-zinc-300 font-medium">
              <ShieldCheck className="w-4 h-4 text-zinc-400" />
              <span>Phiên bản</span>
            </span>
            <span className="font-mono tabular-nums font-semibold text-zinc-700 dark:text-zinc-200">
              {APP_VERSION_DISPLAY_TAG}
            </span>
          </div>

          <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Nếu thiết bị vẫn giữ bản cũ, bấm làm mới để xóa bộ nhớ đệm PWA và tải lại từ máy chủ (vẫn giữ đăng nhập).
            </p>
            <button
              type="button"
              disabled={refreshingCache}
              onClick={() => {
                setRefreshingCache(true);
                void forceRefreshPwaApplication({ unregisterSw: true });
              }}
              className="min-h-[40px] px-3.5 py-2 bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-800 dark:hover:bg-zinc-700 disabled:opacity-60 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors touch-manipulation"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingCache ? 'animate-spin' : ''}`} />
              <span>{refreshingCache ? 'Đang làm mới...' : 'Ép làm mới & Xóa cache PWA'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void onLogout()}
            className="w-full min-h-[48px] px-4 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-2.5 text-sm font-semibold text-red-600 dark:text-red-400 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Đăng xuất</span>
          </button>
        </section>
      </div>
    </div>
  );
};
