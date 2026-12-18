import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronRight,
  FileText,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Phone,
  RefreshCw,
  Save,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import type {
  AppModuleId,
  TakeawayStore,
  ThemePreference,
  UserProfile,
  UserRole,
} from '../shared/types';
import {
  BIO_MAX_LEN,
  isValidBirthDateYMD,
  PHONE_MAX_LEN,
} from '../lib/firestoreValidation';
import { forceRefreshPwaApplication } from '../lib/pwaCacheReset';
import { compressAvatarImageFile } from '../utils/chatUtils';
import { roleLabel } from '../utils/scheduleUtils';
import { DateInputDMY } from './DateTimeInputs';
import { UserAvatar } from './UserAvatar';

interface AccountProfileViewProps {
  currentUser: UserProfile;
  sessionRole: UserRole;
  stores: TakeawayStore[];
  allowedWorkspaces: AppModuleId[];
  defaultWorkspace?: AppModuleId;
  themePreference: ThemePreference;
  onChangeTheme: (pref: ThemePreference) => void;
  onUpdateSelfDefaultWorkspace: (workspace: AppModuleId) => Promise<void>;
  onUpdateSelfProfile: (input: {
    avatarDataUrl: string;
    birthDate: string;
    phone: string;
    bio: string;
  }) => Promise<void>;
  onReplayOnboardingTips: () => void;
  onRefreshData: () => void;
  onLogout: () => Promise<void>;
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
  onUpdateSelfProfile,
  onReplayOnboardingTips,
  onRefreshData,
  onLogout,
}) => {
  const [savingWorkspace, setSavingWorkspace] = useState(false);
  const [refreshingCache, setRefreshingCache] = useState(false);

  const [draftAvatar, setDraftAvatar] = useState(currentUser.avatarDataUrl || '');
  const [draftBirthDate, setDraftBirthDate] = useState(currentUser.birthDate || '');
  const [draftPhone, setDraftPhone] = useState(currentUser.phone || '');
  const [draftBio, setDraftBio] = useState(currentUser.bio || '');
  const [compressingAvatar, setCompressingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);

  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftAvatar(currentUser.avatarDataUrl || '');
    setDraftBirthDate(currentUser.birthDate || '');
    setDraftPhone(currentUser.phone || '');
    setDraftBio(currentUser.bio || '');
  }, [
    currentUser.id,
    currentUser.avatarDataUrl,
    currentUser.birthDate,
    currentUser.phone,
    currentUser.bio,
  ]);

  const todayYMD = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, []);

  const hasProfileChanges =
    draftAvatar !== (currentUser.avatarDataUrl || '') ||
    draftBirthDate.trim() !== (currentUser.birthDate || '') ||
    draftPhone.trim() !== (currentUser.phone || '') ||
    draftBio.trim() !== (currentUser.bio || '');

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

  async function handleAvatarPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProfileError(null);
    setProfileSavedMsg(null);
    setCompressingAvatar(true);
    try {
      const compressed = await compressAvatarImageFile(file);
      setDraftAvatar(compressed);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Không thể xử lý ảnh đại diện.');
    } finally {
      setCompressingAvatar(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (savingProfile || compressingAvatar) return;
    const cleanBirthDate = draftBirthDate.trim();
    const cleanPhone = draftPhone.trim();
    const cleanBio = draftBio.trim();

    if (cleanBirthDate && !isValidBirthDateYMD(cleanBirthDate)) {
      setProfileError('Ngày tháng năm sinh không hợp lệ (không được vượt quá hôm nay).');
      return;
    }

    setProfileError(null);
    setProfileSavedMsg(null);
    setSavingProfile(true);
    try {
      await onUpdateSelfProfile({
        avatarDataUrl: draftAvatar,
        birthDate: cleanBirthDate,
        phone: cleanPhone,
        bio: cleanBio,
      });
      setProfileSavedMsg('Đã lưu thông tin cá nhân.');
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Không thể lưu thông tin cá nhân.'
      );
    } finally {
      setSavingProfile(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left Column: Account Identity, Avatar & Editable Personal Info */}
      <div className="lg:col-span-5 space-y-4">
        <section className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 overflow-hidden divide-y divide-[#efe8dc] dark:divide-zinc-800">
          <div className="p-4 flex items-center gap-3.5">
            <UserAvatar
              name={currentUser.internalName}
              avatarDataUrl={draftAvatar}
              size="xl"
              className="w-16 h-16 shadow-sm"
            />
            <div className="min-w-0 flex-1">
              <div className="text-base font-bold text-zinc-900 dark:text-zinc-100 truncate">
                {currentUser.internalName}
              </div>
              <div className="text-xs text-[#c2410c] dark:text-orange-400 font-semibold mt-0.5 flex flex-wrap items-center gap-x-1.5">
                <span>{roleLabel(sessionRole)}</span>
                {currentUser.jobTitleName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-zinc-700 dark:text-zinc-200 font-medium">
                      {currentUser.jobTitleName}
                    </span>
                  </>
                )}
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
              <div className="flex flex-wrap items-center gap-2 mt-2.5">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleAvatarPick(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={compressingAvatar || savingProfile}
                  onClick={() => avatarInputRef.current?.click()}
                  className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-700 hover:border-orange-400 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <Camera className="w-3.5 h-3.5 text-[#c2410c] dark:text-orange-400" />
                  <span>{compressingAvatar ? 'Đang xử lý...' : 'Đổi ảnh đại diện'}</span>
                </button>
                {draftAvatar && (
                  <button
                    type="button"
                    disabled={compressingAvatar || savingProfile}
                    onClick={() => {
                      setDraftAvatar('');
                      setProfileSavedMsg(null);
                      setProfileError(null);
                    }}
                    className="min-h-[36px] px-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-700 hover:border-red-300 text-xs font-medium text-red-600 dark:text-red-400 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa ảnh</span>
                  </button>
                )}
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

          {/* Self-Editable Personal Details */}
          <form onSubmit={(e) => void handleSaveProfile(e)} className="p-4 space-y-3">
            <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              Thông tin cá nhân
            </div>

            <div>
              <label
                htmlFor="profile-birth-date"
                className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1"
              >
                <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                <span>Ngày tháng năm sinh</span>
              </label>
              <DateInputDMY
                id="profile-birth-date"
                max={todayYMD}
                clearable
                value={draftBirthDate}
                onChange={(next) => {
                  setDraftBirthDate(next);
                  setProfileSavedMsg(null);
                  setProfileError(null);
                }}
                ariaLabel="Ngày tháng năm sinh (dd/mm/yyyy)"
                className="w-full"
                inputClassName="w-full min-h-[42px] pl-3 pr-14 text-sm tabular-nums bg-white dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="profile-phone"
                className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1"
              >
                <Phone className="w-3.5 h-3.5 text-zinc-400" />
                <span>Số điện thoại</span>
              </label>
              <input
                id="profile-phone"
                type="tel"
                maxLength={PHONE_MAX_LEN}
                value={draftPhone}
                onChange={(e) => {
                  setDraftPhone(e.target.value);
                  setProfileSavedMsg(null);
                  setProfileError(null);
                }}
                placeholder="VD: 0901234567"
                className="w-full min-h-[42px] px-3 text-sm tabular-nums bg-white dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="profile-bio"
                  className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300"
                >
                  <FileText className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Giới thiệu bản thân</span>
                </label>
                <span className="text-[11px] text-zinc-400 tabular-nums">
                  {draftBio.length}/{BIO_MAX_LEN}
                </span>
              </div>
              <textarea
                id="profile-bio"
                rows={3}
                maxLength={BIO_MAX_LEN}
                value={draftBio}
                onChange={(e) => {
                  setDraftBio(e.target.value);
                  setProfileSavedMsg(null);
                  setProfileError(null);
                }}
                placeholder="Vài dòng giới thiệu về bạn hoặc ghi chú liên hệ..."
                className="w-full py-2 px-3 text-sm bg-white dark:bg-zinc-900 border border-[#e6dfd3] dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-orange-500 resize-none"
              />
            </div>

            {profileError && (
              <div className="text-xs text-red-600 dark:text-red-400">{profileError}</div>
            )}
            {profileSavedMsg && (
              <div className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{profileSavedMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!hasProfileChanges || savingProfile || compressingAvatar}
              className="w-full min-h-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>{savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
            </button>
          </form>

          {allowedWorkspaces.length > 0 && (
            <div className="p-4 space-y-2">
              <div className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                Phân hệ mặc định khi mở app
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {allowedWorkspaces.map((ws) => {
                  const active = defaultWorkspace === ws;
                  const label = ws === 'takeaway' ? 'Công việc' : 'Khai Trương';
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

      {/* Right Column: Theme, Tips, Sync, Cache Reset & Logout */}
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

        {/* PWA Cache Reset + Logout */}
        <section className="rounded-2xl bg-[#fdfcfa] dark:bg-[#28292c] border border-[#e6dfd3] dark:border-zinc-800 overflow-hidden divide-y divide-[#efe8dc] dark:divide-zinc-800">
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
