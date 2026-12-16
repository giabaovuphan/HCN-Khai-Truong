import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ImagePlus,
  Info,
  Megaphone,
  MessageSquarePlus,
  Pin,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  ChatBroadcastCategory,
  ChatBroadcastPriority,
  ChatBroadcastScope,
  ChatChannelMode,
  ChatConversation,
  ChatScopeType,
  CreateChatBroadcastInput,
  CreateGroupConversationInput,
  TakeawayKiosk,
  TakeawayStore,
  UserProfile,
  UserRole,
} from '../shared/types';
import {
  canActorCreateGroupChat,
  canActorSendChatBroadcast,
  canUserManageGroupAdmins,
  normalizeChatChannelMode,
  normalizeUserRole,
} from '../lib/firestoreValidation';
import { compressAvatarImageFile, compressChatImageFile } from '../utils/chatUtils';
import { roleLabel } from '../utils/scheduleUtils';
import { ClearableInput } from './ClearableFields';
import { UserAvatar } from './UserAvatar';

interface DirectMessagePickerModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  users: UserProfile[];
  stores: TakeawayStore[];
  onSelectUser: (targetUserId: string) => Promise<void>;
}

export const DirectMessagePickerModal: React.FC<DirectMessagePickerModalProps> = ({
  open,
  onClose,
  currentUser,
  users,
  stores,
  onSelectUser,
}) => {
  const [search, setSearch] = useState('');
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const storeNameMap = useMemo(
    () => new Map(stores.map((s) => [s.id, s.name])),
    [stores]
  );

  const candidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => u.isActive && u.id !== currentUser.id)
      .filter((u) => {
        if (!q) return true;
        return (
          u.internalName.toLowerCase().includes(q) ||
          (u.staffCode || '').toLowerCase().includes(q) ||
          (u.department || '').toLowerCase().includes(q) ||
          roleLabel(u.role).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const linkedDiff = Number(Boolean(b.linkedUid)) - Number(Boolean(a.linkedUid));
        if (linkedDiff !== 0) return linkedDiff;
        return a.internalName.localeCompare(b.internalName, 'vi');
      });
  }, [users, currentUser.id, search]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dm-picker-title"
    >
      <div className="w-full sm:max-w-md bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-4 py-3.5 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <MessageSquarePlus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="dm-picker-title" className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Tin nhắn mới
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                Chọn đồng nghiệp hoặc quản lý để bắt đầu trò chuyện
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chọn người nhận"
            className="min-h-[44px] min-w-[44px] rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-zinc-100 dark:border-zinc-800">
          <ClearableInput
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
            clearButtonLabel="Xóa tìm kiếm nhân sự"
            placeholder="Tìm theo tên, mã NV, vai trò hoặc bộ phận..."
            className="w-full min-h-[44px] pl-9 pr-3 text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-600"
            leftIcon={<Search className="w-4 h-4 text-zinc-400" />}
          />
          {errorMsg && (
            <div className="mt-2 text-xs text-red-600 dark:text-red-400">{errorMsg}</div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/80">
          {candidates.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Không tìm thấy nhân sự phù hợp.
            </div>
          ) : (
            candidates.map((u) => {
              const unitName = u.storeId ? storeNameMap.get(u.storeId) || '' : '';
              const metaParts = [
                roleLabel(u.role),
                u.staffCode || '',
                u.department || '',
                unitName,
                !u.linkedUid ? 'Chưa liên kết Google' : '',
              ].filter(Boolean);

              return (
                <button
                  key={u.id}
                  type="button"
                  disabled={submittingId !== null}
                  onClick={() => {
                    setErrorMsg(null);
                    setSubmittingId(u.id);
                    void onSelectUser(u.id)
                      .then(() => onClose())
                      .catch((err) => {
                        setErrorMsg(
                          err instanceof Error ? err.message : 'Không thể mở hội thoại.'
                        );
                      })
                      .finally(() => setSubmittingId(null));
                  }}
                  className="w-full px-4 py-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/60 flex items-center gap-3 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <UserAvatar
                    name={u.internalName}
                    avatarDataUrl={u.avatarDataUrl}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {u.internalName}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                      {metaParts.join(' · ')}
                    </div>
                  </div>
                  {submittingId === u.id && (
                    <span className="text-xs text-blue-600 dark:text-blue-400 shrink-0">
                      Đang mở...
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

interface GroupChatModalProps {
  open: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  initialChannelMode?: ChatChannelMode;
  initialConversation?: ChatConversation | null;
  currentUser: UserProfile;
  currentUid?: string;
  actorRole: UserRole;
  actorAssignedStoreIds: string[];
  actorAssignedKioskIds: string[];
  users: UserProfile[];
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  onCreateGroup: (input: CreateGroupConversationInput) => Promise<ChatConversation>;
  onUpdateGroup: (params: {
    conversationId: string;
    title: string;
    avatarDataUrl?: string;
    memberIds: string[];
    adminUserIds: string[];
  }) => Promise<void>;
}

export const GroupChatModal: React.FC<GroupChatModalProps> = ({
  open,
  onClose,
  mode,
  initialChannelMode = 'standard',
  initialConversation,
  currentUser,
  currentUid,
  actorRole,
  actorAssignedStoreIds,
  actorAssignedKioskIds,
  users,
  stores,
  kiosks,
  onCreateGroup,
  onUpdateGroup,
}) => {
  const isEdit = mode === 'edit' && Boolean(initialConversation);
  const channelMode: ChatChannelMode = isEdit
    ? normalizeChatChannelMode(initialConversation?.channelMode)
    : normalizeChatChannelMode(initialChannelMode);
  const isAnnouncement = channelMode === 'announcement';

  const authorizedStores = useMemo(
    () =>
      stores.filter((s) =>
        canActorCreateGroupChat({
          actorRole,
          actorAssignedStoreIds,
          actorAssignedKioskIds,
          scopeType: 'store',
          scopeStoreId: s.id,
          kiosks,
        })
      ),
    [stores, actorRole, actorAssignedStoreIds, actorAssignedKioskIds, kiosks]
  );

  const authorizedKiosks = useMemo(
    () =>
      kiosks.filter((k) =>
        canActorCreateGroupChat({
          actorRole,
          actorAssignedStoreIds,
          actorAssignedKioskIds,
          scopeType: 'kiosk',
          scopeStoreId: k.storeId,
          scopeKioskId: k.id,
          kiosks,
        })
      ),
    [kiosks, actorRole, actorAssignedStoreIds, actorAssignedKioskIds]
  );

  const canCreateGeneral = canActorCreateGroupChat({
    actorRole,
    actorAssignedStoreIds,
    actorAssignedKioskIds,
    scopeType: 'general',
    kiosks,
  });

  const [step, setStep] = useState<1 | 2>(() => (isEdit ? 2 : 1));
  const [title, setTitle] = useState(() =>
    isEdit ? initialConversation?.title || '' : ''
  );
  const [avatarDataUrl, setAvatarDataUrl] = useState(() =>
    isEdit ? initialConversation?.avatarDataUrl || '' : ''
  );
  const [compressingAvatar, setCompressingAvatar] = useState(false);
  const [scopeType, setScopeType] = useState<ChatScopeType>(() =>
    isEdit
      ? initialConversation?.scopeType || 'general'
      : canCreateGeneral
      ? 'general'
      : authorizedStores.length > 0
      ? 'store'
      : 'kiosk'
  );
  const [scopeStoreId, setScopeStoreId] = useState(() =>
    isEdit ? initialConversation?.scopeStoreId || '' : authorizedStores[0]?.id || ''
  );
  const [scopeKioskId, setScopeKioskId] = useState(() =>
    isEdit ? initialConversation?.scopeKioskId || '' : authorizedKiosks[0]?.id || ''
  );
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>(() =>
    isEdit
      ? Array.from(new Set(initialConversation?.memberIds || [currentUser.id]))
      : [currentUser.id]
  );
  const [adminUserIds, setAdminUserIds] = useState<string[]>(() =>
    isEdit
      ? Array.from(new Set(initialConversation?.adminUserIds || [currentUser.id]))
      : [currentUser.id]
  );
  const [memberSearch, setMemberSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const activeUsers = useMemo(
    () =>
      users
        .filter((u) => u.isActive)
        .sort((a, b) => a.internalName.localeCompare(b.internalName, 'vi')),
    [users]
  );

  const filteredUsers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return activeUsers.filter((u) => {
      if (!q) return true;
      return (
        u.internalName.toLowerCase().includes(q) ||
        (u.staffCode || '').toLowerCase().includes(q) ||
        (u.department || '').toLowerCase().includes(q) ||
        roleLabel(u.role).toLowerCase().includes(q)
      );
    });
  }, [activeUsers, memberSearch]);

  if (!open) return null;

  const creatorId = isEdit ? initialConversation?.createdByUserId || currentUser.id : currentUser.id;
  const canManageAdmins = isEdit
    ? canUserManageGroupAdmins({
        conversation: initialConversation!,
        actorUserId: currentUser.id,
        actorUid: currentUid || currentUser.linkedUid || '',
        actorRole,
      })
    : true;
  const selectedSet = new Set(selectedMemberIds);
  const adminSet = new Set(adminUserIds);

  const handleAvatarPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setCompressingAvatar(true);
    try {
      const compressed = await compressAvatarImageFile(file);
      setAvatarDataUrl(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xử lý ảnh đại diện.');
    } finally {
      setCompressingAvatar(false);
    }
  };

  const toggleMember = (userId: string) => {
    if (userId === creatorId) return;
    setSelectedMemberIds((prev) => {
      if (prev.includes(userId)) {
        const next = prev.filter((id) => id !== userId);
        if (canManageAdmins) {
          setAdminUserIds((admins) => admins.filter((id) => id !== userId));
        }
        return next;
      }
      return [...prev, userId];
    });
  };

  const toggleGroupAdmin = (userId: string) => {
    if (!canManageAdmins) return;
    if (userId === creatorId) return;
    if (!selectedSet.has(userId)) return;
    setAdminUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const quickSelectByScope = () => {
    if (scopeType === 'store' && scopeStoreId) {
      const ids = activeUsers
        .filter(
          (u) =>
            u.id === currentUser.id ||
            u.storeId === scopeStoreId ||
            (u.assignedStoreIds || []).includes(scopeStoreId)
        )
        .map((u) => u.id);
      setSelectedMemberIds(Array.from(new Set([...selectedMemberIds, ...ids])));
      return;
    }
    if (scopeType === 'kiosk' && scopeKioskId) {
      const kStore = kiosks.find((k) => k.id === scopeKioskId)?.storeId || '';
      const ids = activeUsers
        .filter(
          (u) =>
            u.id === currentUser.id ||
            (u.assignedKioskIds || []).includes(scopeKioskId) ||
            (kStore && (u.storeId === kStore || (u.assignedStoreIds || []).includes(kStore)))
        )
        .map((u) => u.id);
      setSelectedMemberIds(Array.from(new Set([...selectedMemberIds, ...ids])));
      return;
    }
    setSelectedMemberIds(activeUsers.map((u) => u.id));
  };

  const handleStep1Continue = () => {
    setErrorMsg(null);
    if (!title.trim()) {
      setErrorMsg(
        isAnnouncement ? 'Vui lòng nhập tên kênh thông báo.' : 'Vui lòng nhập tên nhóm.'
      );
      return;
    }
    setStep(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEdit && step === 1) {
      handleStep1Continue();
      return;
    }
    setErrorMsg(null);
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg(
        isAnnouncement ? 'Vui lòng nhập tên kênh thông báo.' : 'Vui lòng nhập tên nhóm.'
      );
      return;
    }
    if (selectedMemberIds.length < 1) {
      setErrorMsg('Phải có ít nhất 1 thành viên.');
      return;
    }

    setSubmitting(true);
    try {
      if (isEdit && initialConversation) {
        await onUpdateGroup({
          conversationId: initialConversation.id,
          title: cleanTitle,
          avatarDataUrl,
          memberIds: selectedMemberIds,
          adminUserIds,
        });
      } else {
        await onCreateGroup({
          title: cleanTitle,
          channelMode,
          avatarDataUrl,
          scopeType,
          scopeStoreId: scopeType === 'store' ? scopeStoreId : '',
          scopeKioskId: scopeType === 'kiosk' ? scopeKioskId : '',
          memberIds: selectedMemberIds,
          adminUserIds: isAnnouncement ? adminUserIds : [currentUser.id],
        });
      }
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isAnnouncement
          ? 'Không thể lưu kênh thông báo.'
          : 'Không thể lưu nhóm.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const modalTitle = isEdit
    ? isAnnouncement
      ? 'Thông tin & Thành viên kênh'
      : 'Thông tin & Thành viên nhóm'
    : step === 1
    ? isAnnouncement
      ? 'Tạo kênh thông báo'
      : 'Tạo nhóm mới'
    : isAnnouncement
    ? 'Chọn thành viên kênh'
    : 'Chọn thành viên nhóm';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="group-chat-modal-title"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full sm:max-w-lg bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handleAvatarPick(e)}
          className="hidden"
        />

        {/* Header */}
        <div className="px-4 py-3.5 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                if (!isEdit && step === 2) {
                  setStep(1);
                } else {
                  onClose();
                }
              }}
              aria-label={!isEdit && step === 2 ? 'Quay lại bước 1' : 'Đóng hộp thoại'}
              className="min-h-[44px] min-w-[44px] -ml-2 rounded-xl text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h3 id="group-chat-modal-title" className="text-base font-bold text-zinc-900 dark:text-zinc-100 truncate">
                {modalTitle}
              </h3>
              {(isEdit || step === 2) && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate tabular-nums">
                  {selectedMemberIds.length} thành viên đã chọn
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="min-h-[44px] min-w-[44px] rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {!isEdit && step === 1 ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {isAnnouncement && (
              <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/45 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-[13px] text-zinc-700 dark:text-zinc-200 leading-relaxed">
                <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <span>
                  Chỉ Chủ nhóm/ Quản trị viên được gửi tin nhắn còn các thành viên khác chỉ đọc, không có quyền nhắn hay phản hồi lại
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-col items-center justify-center gap-2 pt-2">
              <button
                type="button"
                disabled={compressingAvatar}
                onClick={() => avatarInputRef.current?.click()}
                aria-label={isAnnouncement ? 'Chọn ảnh đại diện kênh' : 'Chọn ảnh đại diện nhóm'}
                className="w-20 h-20 rounded-full border-2 border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 hover:border-blue-500 dark:hover:border-blue-500 flex items-center justify-center overflow-hidden transition-colors cursor-pointer"
              >
                {avatarDataUrl ? (
                  <img
                    src={avatarDataUrl}
                    alt={title || modalTitle}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ImagePlus className="w-6 h-6 text-zinc-500 dark:text-zinc-400" />
                )}
              </button>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  disabled={compressingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                  className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {compressingAvatar
                    ? 'Đang xử lý ảnh...'
                    : avatarDataUrl
                    ? 'Đổi ảnh đại diện'
                    : isAnnouncement
                    ? 'Thêm ảnh kênh (tùy chọn)'
                    : 'Thêm ảnh nhóm (tùy chọn)'}
                </button>
                {avatarDataUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarDataUrl('')}
                    className="font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    Gỡ ảnh
                  </button>
                )}
              </div>
            </div>

            <div>
              <ClearableInput
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onClear={() => setTitle('')}
                clearButtonLabel="Xóa tên"
                maxLength={120}
                autoFocus
                placeholder={isAnnouncement ? 'Nhập tên kênh' : 'Nhập tên nhóm'}
                className="w-full min-h-[48px] px-4 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {isAnnouncement && (
              <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/45 px-3.5 py-2.5 flex items-start gap-2 text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed">
                <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <span>
                  Chỉ Chủ nhóm và Quản trị viên kênh được gửi tin nhắn; các thành viên còn lại chỉ đọc.
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            {isEdit && (
              <div className="flex items-center gap-3.5">
                <button
                  type="button"
                  disabled={compressingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                  aria-label="Đổi ảnh đại diện"
                  className="w-16 h-16 rounded-full border-2 border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 hover:border-blue-500 flex items-center justify-center overflow-hidden shrink-0 cursor-pointer"
                >
                  {avatarDataUrl ? (
                    <img
                      src={avatarDataUrl}
                      alt={title}
                      className="w-full h-full object-cover"
                    />
                  ) : isAnnouncement ? (
                    <Megaphone className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  ) : (
                    <Users className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  )}
                </button>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <ClearableInput
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    onClear={() => setTitle('')}
                    clearButtonLabel="Xóa tên"
                    maxLength={120}
                    placeholder={isAnnouncement ? 'Nhập tên kênh' : 'Nhập tên nhóm'}
                    className="w-full min-h-[44px] px-3.5 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-600"
                  />
                  <div className="flex items-center gap-3 text-[11px]">
                    <button
                      type="button"
                      disabled={compressingAvatar}
                      onClick={() => avatarInputRef.current?.click()}
                      className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {compressingAvatar ? 'Đang xử lý ảnh...' : 'Đổi ảnh đại diện'}
                    </button>
                    {avatarDataUrl && (
                      <button
                        type="button"
                        onClick={() => setAvatarDataUrl('')}
                        className="font-medium text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Gỡ ảnh</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {!isEdit && (
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  {isAnnouncement ? 'Phạm vi kênh' : 'Phạm vi nhóm'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {canCreateGeneral && (
                    <button
                      type="button"
                      onClick={() => setScopeType('general')}
                      className={`min-h-[44px] px-2.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                        scopeType === 'general'
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      Chung
                    </button>
                  )}
                  {authorizedStores.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setScopeType('store');
                        if (!scopeStoreId) setScopeStoreId(authorizedStores[0].id);
                      }}
                      className={`min-h-[44px] px-2.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                        scopeType === 'store'
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      Chi nhánh
                    </button>
                  )}
                  {authorizedKiosks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setScopeType('kiosk');
                        if (!scopeKioskId) setScopeKioskId(authorizedKiosks[0].id);
                      }}
                      className={`min-h-[44px] px-2.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                        scopeType === 'kiosk'
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      Quán / Quầy
                    </button>
                  )}
                </div>

                {scopeType === 'store' && authorizedStores.length > 0 && (
                  <select
                    value={scopeStoreId}
                    onChange={(e) => setScopeStoreId(e.target.value)}
                    className="w-full min-h-[44px] px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100"
                  >
                    {authorizedStores.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                )}

                {scopeType === 'kiosk' && authorizedKiosks.length > 0 && (
                  <select
                    value={scopeKioskId}
                    onChange={(e) => setScopeKioskId(e.target.value)}
                    className="w-full min-h-[44px] px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100"
                  >
                    {authorizedKiosks.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.code} · {k.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Thành viên tham gia ({selectedMemberIds.length})
                </label>
                <button
                  type="button"
                  onClick={quickSelectByScope}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer py-1"
                >
                  + Chọn nhanh theo phạm vi
                </button>
              </div>

              <ClearableInput
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                onClear={() => setMemberSearch('')}
                clearButtonLabel="Xóa tìm kiếm thành viên"
                placeholder="Tìm thành viên để thêm..."
                className="w-full min-h-[44px] pl-9 pr-3 text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-600"
                leftIcon={<Search className="w-4 h-4 text-zinc-400" />}
              />

              <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-100 dark:divide-zinc-800 max-h-60 overflow-y-auto">
                {filteredUsers.map((u) => {
                  const checked = selectedSet.has(u.id);
                  const isCreator = u.id === creatorId;
                  const isGroupAdmin = adminSet.has(u.id);
                  return (
                    <div
                      key={u.id}
                      className="px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                    >
                      <button
                        type="button"
                        disabled={isCreator}
                        onClick={() => toggleMember(u.id)}
                        className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer disabled:cursor-default"
                      >
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-900'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </span>
                        <UserAvatar
                          name={u.internalName}
                          avatarDataUrl={u.avatarDataUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {u.internalName}
                            {isCreator ? (isAnnouncement ? ' (Chủ nhóm)' : ' (Trưởng nhóm)') : ''}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {[roleLabel(u.role), u.department || ''].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                      </button>

                      {checked && !isCreator && (isEdit || isAnnouncement) && (
                        canManageAdmins ? (
                          <button
                            type="button"
                            onClick={() => toggleGroupAdmin(u.id)}
                            title={
                              isAnnouncement
                                ? 'Bật hoặc tắt quyền gửi tin trong kênh thông báo'
                                : 'Cấp hoặc gỡ quyền Phó nhóm'
                            }
                            className={`min-h-[36px] px-2.5 text-[11px] font-semibold rounded-lg border inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap ${
                              isGroupAdmin
                                ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300'
                                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>
                              {isAnnouncement
                                ? isGroupAdmin
                                  ? 'Quản trị viên'
                                  : 'Chỉ đọc'
                                : isGroupAdmin
                                ? 'Phó nhóm'
                                : 'Thành viên'}
                            </span>
                          </button>
                        ) : (
                          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 shrink-0 whitespace-nowrap">
                            {isAnnouncement
                              ? isGroupAdmin
                                ? 'Quản trị viên'
                                : 'Chỉ đọc'
                              : isGroupAdmin
                              ? 'Phó nhóm'
                              : 'Thành viên'}
                          </span>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="px-4 py-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-end gap-2 bg-zinc-50/70 dark:bg-zinc-950/40">
          {!isEdit && step === 1 ? (
            <button
              type="button"
              disabled={compressingAvatar}
              onClick={handleStep1Continue}
              className="w-full min-h-[44px] px-5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-xl cursor-pointer"
            >
              Tiếp tục
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  if (!isEdit && step === 2) {
                    setStep(1);
                  } else {
                    onClose();
                  }
                }}
                className="min-h-[44px] px-4 text-xs font-semibold text-zinc-700 dark:text-zinc-300 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl cursor-pointer"
              >
                {!isEdit && step === 2 ? 'Quay lại' : 'Hủy'}
              </button>
              <button
                type="submit"
                disabled={submitting || compressingAvatar}
                className="min-h-[44px] px-5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-xl cursor-pointer whitespace-nowrap"
              >
                {submitting
                  ? 'Đang lưu...'
                  : isEdit
                  ? isAnnouncement
                    ? 'Cập nhật kênh'
                    : 'Cập nhật nhóm'
                  : isAnnouncement
                  ? 'Tạo kênh thông báo'
                  : 'Tạo nhóm mới'}
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  );
};

interface BroadcastComposeModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  actorRole: UserRole;
  actorAssignedStoreIds: string[];
  actorAssignedKioskIds: string[];
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  users: UserProfile[];
  onCreateBroadcast: (input: CreateChatBroadcastInput) => Promise<unknown>;
}

export const BroadcastComposeModal: React.FC<BroadcastComposeModalProps> = ({
  open,
  onClose,
  currentUser,
  actorRole,
  actorAssignedStoreIds,
  actorAssignedKioskIds,
  stores,
  kiosks,
  users,
  onCreateBroadcast,
}) => {
  const normalizedRole = normalizeUserRole(actorRole);
  const canSendSystem = canActorSendChatBroadcast({
    actorRole: normalizedRole,
    actorAssignedStoreIds,
    actorAssignedKioskIds,
    actorDepartment: currentUser.department,
    category: 'system',
    targetScope: 'all',
    kiosks,
  });
  const canSendChain = canActorSendChatBroadcast({
    actorRole: normalizedRole,
    actorAssignedStoreIds,
    actorAssignedKioskIds,
    actorDepartment: currentUser.department,
    category: 'unit',
    targetScope: 'chain',
    kiosks,
  });

  const authorizedStores = useMemo(
    () =>
      stores.filter((s) =>
        canActorSendChatBroadcast({
          actorRole: normalizedRole,
          actorAssignedStoreIds,
          actorAssignedKioskIds,
          actorDepartment: currentUser.department,
          category: 'unit',
          targetScope: 'store',
          targetStoreId: s.id,
          kiosks,
        })
      ),
    [stores, normalizedRole, actorAssignedStoreIds, actorAssignedKioskIds, currentUser.department, kiosks]
  );

  const authorizedKiosks = useMemo(
    () =>
      kiosks.filter((k) =>
        canActorSendChatBroadcast({
          actorRole: normalizedRole,
          actorAssignedStoreIds,
          actorAssignedKioskIds,
          actorDepartment: currentUser.department,
          category: 'unit',
          targetScope: 'kiosk',
          targetKioskId: k.id,
          targetStoreId: k.storeId,
          kiosks,
        })
      ),
    [kiosks, normalizedRole, actorAssignedStoreIds, actorAssignedKioskIds, currentUser.department]
  );

  const authorizedDepartments = useMemo(() => {
    const allDepts = Array.from(
      new Set(
        users
          .map((u) => (u.department || '').trim())
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b, 'vi'));
    return allDepts.filter((dept) =>
      canActorSendChatBroadcast({
        actorRole: normalizedRole,
        actorAssignedStoreIds,
        actorAssignedKioskIds,
        actorDepartment: currentUser.department,
        category: 'unit',
        targetScope: 'department',
        targetDepartment: dept,
        kiosks,
      })
    );
  }, [users, normalizedRole, actorAssignedStoreIds, actorAssignedKioskIds, currentUser.department, kiosks]);

  const scopeOptions = useMemo(() => {
    const opts: Array<{
      id: string;
      label: string;
      category: ChatBroadcastCategory;
      targetScope: ChatBroadcastScope;
    }> = [];
    if (canSendSystem) {
      opts.push({
        id: 'system_all',
        label: 'Toàn hệ thống',
        category: 'system',
        targetScope: 'all',
      });
    }
    if (canSendChain) {
      opts.push({
        id: 'unit_chain',
        label: 'Toàn chuỗi',
        category: 'unit',
        targetScope: 'chain',
      });
    }
    if (authorizedStores.length > 0) {
      opts.push({
        id: 'unit_store',
        label: 'Chi nhánh / Cửa hàng',
        category: 'unit',
        targetScope: 'store',
      });
    }
    if (authorizedKiosks.length > 0) {
      opts.push({
        id: 'unit_kiosk',
        label: 'Quán / Quầy Takeaway',
        category: 'unit',
        targetScope: 'kiosk',
      });
    }
    if (authorizedDepartments.length > 0) {
      opts.push({
        id: 'unit_department',
        label: 'Theo Bộ phận',
        category: 'unit',
        targetScope: 'department',
      });
    }
    return opts;
  }, [canSendSystem, canSendChain, authorizedStores.length, authorizedKiosks.length, authorizedDepartments.length]);

  const [selectedOptId, setSelectedOptId] = useState(() => scopeOptions[0]?.id || '');
  const [targetStoreId, setTargetStoreId] = useState(() => authorizedStores[0]?.id || '');
  const [targetKioskId, setTargetKioskId] = useState(() => authorizedKiosks[0]?.id || '');
  const [targetDepartment, setTargetDepartment] = useState(() => authorizedDepartments[0] || '');
  const [priority, setPriority] = useState<ChatBroadcastPriority>('normal');
  const [isPinned, setIsPinned] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [compressingImage, setCompressingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const activeOpt = scopeOptions.find((o) => o.id === selectedOptId) || scopeOptions[0];

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setCompressingImage(true);
    try {
      const compressed = await compressChatImageFile(file);
      setImageDataUrl(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xử lý hình ảnh.');
    } finally {
      setCompressingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOpt) {
      setErrorMsg('Tài khoản của bạn chưa có phạm vi phát thông báo.');
      return;
    }
    setErrorMsg(null);
    if (!title.trim()) {
      setErrorMsg('Vui lòng nhập tiêu đề thông báo.');
      return;
    }
    if (!body.trim()) {
      setErrorMsg('Vui lòng nhập nội dung thông báo.');
      return;
    }

    setSubmitting(true);
    try {
      await onCreateBroadcast({
        category: activeOpt.category,
        targetScope: activeOpt.targetScope,
        targetStoreId: activeOpt.targetScope === 'store' ? targetStoreId : '',
        targetKioskId: activeOpt.targetScope === 'kiosk' ? targetKioskId : '',
        targetDepartment: activeOpt.targetScope === 'department' ? targetDepartment : '',
        priority,
        title: title.trim(),
        body: body.trim(),
        imageDataUrl,
        isPinned,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể phát thông báo.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="broadcast-compose-title"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full sm:max-w-lg bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="px-4 py-3.5 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Megaphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="broadcast-compose-title" className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Phát thông báo Hệ thống / Chi nhánh
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                Gửi bản tin tới toàn bộ nhân sự trong phạm vi đã chọn
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại phát thông báo"
            className="min-h-[44px] min-w-[44px] rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {errorMsg && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              Phạm vi người nhận
            </label>
            <div className="flex flex-wrap gap-2">
              {scopeOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedOptId(opt.id)}
                  className={`min-h-[44px] px-3 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                    activeOpt?.id === opt.id
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {activeOpt?.targetScope === 'store' && (
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Chọn Chi nhánh / Cửa hàng
              </label>
              <select
                value={targetStoreId}
                onChange={(e) => setTargetStoreId(e.target.value)}
                className="w-full min-h-[44px] px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100"
              >
                {authorizedStores.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeOpt?.targetScope === 'kiosk' && (
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Chọn Quán / Quầy Takeaway
              </label>
              <select
                value={targetKioskId}
                onChange={(e) => setTargetKioskId(e.target.value)}
                className="w-full min-h-[44px] px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100"
              >
                {authorizedKiosks.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.code} · {k.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeOpt?.targetScope === 'department' && (
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Chọn Bộ phận
              </label>
              <select
                value={targetDepartment}
                onChange={(e) => setTargetDepartment(e.target.value)}
                className="w-full min-h-[44px] px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100"
              >
                {authorizedDepartments.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Mức độ ưu tiên
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPriority('normal')}
                  className={`min-h-[44px] px-3 text-xs font-semibold rounded-xl border cursor-pointer ${
                    priority === 'normal'
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                      : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  Thông thường
                </button>
                <button
                  type="button"
                  onClick={() => setPriority('important')}
                  className={`min-h-[44px] px-3 text-xs font-semibold rounded-xl border cursor-pointer ${
                    priority === 'important'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  Quan trọng
                </button>
              </div>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={() => setIsPinned((prev) => !prev)}
                className={`w-full min-h-[44px] px-3 text-xs font-semibold rounded-xl border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  isPinned
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-400 text-blue-700 dark:text-blue-300'
                    : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <Pin className="w-3.5 h-3.5" />
                <span>{isPinned ? 'Ghim đầu bảng tin' : 'Không ghim'}</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              Tiêu đề thông báo
            </label>
            <ClearableInput
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onClear={() => setTitle('')}
              clearButtonLabel="Xóa tiêu đề thông báo"
              maxLength={160}
              placeholder="Ví dụ: Cập nhật quy trình đóng ca cuối tuần..."
              className="w-full min-h-[44px] px-3.5 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              Nội dung chi tiết
            </label>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={4}
              maxLength={3000}
              placeholder="Nhập thông tin hướng dẫn hoặc thông báo cần nhân sự nắm rõ..."
              className="w-full p-3.5 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-600 resize-y"
            />
          </div>

          <div className="space-y-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleImagePick(e)}
              className="hidden"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={compressingImage}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-3.5 text-xs font-semibold bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
                <span>
                  {compressingImage
                    ? 'Đang nén ảnh...'
                    : imageDataUrl
                    ? 'Đổi ảnh đính kèm'
                    : 'Đính kèm ảnh minh họa'}
                </span>
              </button>
              {imageDataUrl && (
                <button
                  type="button"
                  onClick={() => setImageDataUrl('')}
                  className="min-h-[44px] px-3 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl cursor-pointer"
                >
                  Gỡ ảnh
                </button>
              )}
            </div>
            {imageDataUrl && (
              <img
                src={imageDataUrl}
                alt="Ảnh đính kèm thông báo"
                className="max-h-44 rounded-xl border border-zinc-200 dark:border-zinc-800 object-contain"
              />
            )}
          </div>
        </div>

        <div className="px-4 py-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-end gap-2 bg-zinc-50/70 dark:bg-zinc-950/40">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 text-xs font-semibold text-zinc-700 dark:text-zinc-300 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting || compressingImage || !activeOpt}
            className="min-h-[44px] px-5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-xl cursor-pointer"
          >
            {submitting ? 'Đang phát...' : 'Phát thông báo'}
          </button>
        </div>
      </form>
    </div>
  );
};
