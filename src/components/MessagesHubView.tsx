import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ChevronRight,
  Eye,
  EyeOff,
  ImagePlus,
  Lock,
  Megaphone,
  MessageSquarePlus,
  MessagesSquare,
  Pin,
  PinOff,
  Plus,
  Reply,
  Search,
  Send,
  Settings2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  AppNotification,
  Assignment,
  ChatBroadcast,
  ChatChannelMode,
  ChatConversation,
  ChatMessage,
  ConfirmationStatus,
  CreateChatBroadcastInput,
  CreateGroupConversationInput,
  OpeningEvent,
  RespondAssignmentOptions,
  SendChatMessageInput,
  TakeawayKiosk,
  TakeawayStore,
  UserChatState,
  UserProfile,
  UserRole,
} from '../shared/types';
import {
  broadcastScopeLabel,
  canActorCreateGroupChat,
  canActorSendChatBroadcast,
  canUserSendInConversation,
  normalizeChatChannelMode,
  normalizeUserRole,
} from '../lib/firestoreValidation';
import {
  compressChatImageFile,
  formatChatListTimestamp,
  getConversationDisplayTitle,
  getConversationPeerUser,
  isBroadcastUnread,
  isConversationUnread,
  summarizeMessagesHubCounts,
} from '../utils/chatUtils';
import { roleLabel } from '../utils/scheduleUtils';
import { ClearableInput } from './ClearableFields';
import {
  NotificationsView,
  type PushNotificationControls,
} from './NotificationsView';
import {
  BroadcastComposeModal,
  DirectMessagePickerModal,
  GroupChatModal,
} from './ChatComposeModal';
import { ConversationAvatar, UserAvatar } from './UserAvatar';

export type MessagesHubChannelSelection =
  | { kind: 'list' }
  | { kind: 'operational' }
  | { kind: 'broadcast' }
  | { kind: 'conversation'; convId: string };

interface MessagesHubViewProps {
  currentUser: UserProfile;
  currentUid: string;
  actorRole: UserRole;
  actorAssignedStoreIds: string[];
  actorAssignedKioskIds: string[];
  notifications: AppNotification[];
  notificationsHasMore?: boolean;
  notificationsLoadingMore?: boolean;
  onLoadMoreNotifications?: () => Promise<void>;
  openings: OpeningEvent[];
  assignments: Assignment[];
  stores: TakeawayStore[];
  kiosks: TakeawayKiosk[];
  pushState: PushNotificationControls;
  chatUsers: UserProfile[];
  chatConversations: ChatConversation[];
  chatMessages: ChatMessage[];
  chatMessagesHasMore?: boolean;
  chatMessagesLoadingMore?: boolean;
  onLoadOlderChatMessages?: () => Promise<void>;
  chatBroadcasts: ChatBroadcast[];
  userChatStates: UserChatState[];
  activeChatConversationId: string | null;
  onSetActiveChatConversationId: (convId: string | null) => void;
  externalSelectionRequest?: {
    nonce: number;
    channel: 'operational' | 'broadcast' | 'conversation';
    convId?: string;
    broadcastId?: string;
  } | null;
  onMarkAllRead: () => Promise<void>;
  onMarkRead: (id: string) => Promise<void>;
  onRespond: (
    openingId: string,
    status: ConfirmationStatus,
    busyNote?: string,
    options?: RespondAssignmentOptions
  ) => Promise<void>;
  onOpenOpening?: (opening: OpeningEvent) => void;
  onOpenTakeaway?: (tab?: 'tk_attendance' | 'tk_salary' | 'tk_kiosks' | 'tk_feedback') => void;
  onOpenTakeawayRoute?: (notif: AppNotification) => void;
  onOpenMySalary?: (options?: { monthYM?: string; focusOfficial?: boolean }) => void;
  onOpenPayrollEstimate?: (options?: {
    monthYM?: string;
    ackFilter?: 'all' | 'disputed';
  }) => void;
  onTestSoundAndPopup: () => Promise<void> | void;
  onOpenOrCreateDirectConversation: (targetUserId: string) => Promise<ChatConversation>;
  onCreateGroupConversation: (input: CreateGroupConversationInput) => Promise<ChatConversation>;
  onUpdateGroupConversation: (params: {
    conversationId: string;
    title: string;
    avatarDataUrl?: string;
    memberIds: string[];
    adminUserIds: string[];
  }) => Promise<void>;
  onSendChatMessage: (input: SendChatMessageInput) => Promise<void>;
  onTogglePinChatMessage: (convId: string, message: ChatMessage) => Promise<void>;
  onRecallChatMessage: (convId: string, messageId: string) => Promise<void>;
  onCreateChatBroadcast: (input: CreateChatBroadcastInput) => Promise<ChatBroadcast>;
  onTogglePinChatBroadcast: (broadcastId: string, isPinned: boolean) => Promise<void>;
  onMarkConversationRead: (convId: string) => Promise<void>;
  onToggleMuteConversation: (convId: string) => Promise<boolean>;
  onMarkBroadcastsRead: () => Promise<void>;
  onAcknowledgeBroadcast: (broadcastId: string) => Promise<void>;
  onToggleMuteBroadcastInbox: () => Promise<boolean>;
}

function formatDayDivider(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  if (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  ) {
    return 'Hôm nay';
  }
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  if (
    d.getFullYear() === yest.getFullYear() &&
    d.getMonth() === yest.getMonth() &&
    d.getDate() === yest.getDate()
  ) {
    return 'Hôm qua';
  }
  return d.toLocaleDateString('vi-VN');
}

export const MessagesHubView: React.FC<MessagesHubViewProps> = ({
  currentUser,
  currentUid,
  actorRole,
  actorAssignedStoreIds,
  actorAssignedKioskIds,
  notifications,
  notificationsHasMore = false,
  notificationsLoadingMore = false,
  onLoadMoreNotifications,
  openings,
  assignments,
  stores,
  kiosks,
  pushState,
  chatUsers,
  chatConversations,
  chatMessages,
  chatMessagesHasMore = false,
  chatMessagesLoadingMore = false,
  onLoadOlderChatMessages,
  chatBroadcasts,
  userChatStates,
  activeChatConversationId,
  onSetActiveChatConversationId,
  externalSelectionRequest,
  onMarkAllRead,
  onMarkRead,
  onRespond,
  onOpenOpening,
  onOpenTakeaway,
  onOpenTakeawayRoute,
  onOpenMySalary,
  onOpenPayrollEstimate,
  onTestSoundAndPopup,
  onOpenOrCreateDirectConversation,
  onCreateGroupConversation,
  onUpdateGroupConversation,
  onSendChatMessage,
  onTogglePinChatMessage,
  onRecallChatMessage,
  onCreateChatBroadcast,
  onTogglePinChatBroadcast,
  onMarkConversationRead,
  onToggleMuteConversation,
  onMarkBroadcastsRead,
  onAcknowledgeBroadcast,
  onToggleMuteBroadcastInbox,
}) => {
  const [selectedPane, setSelectedPane] = useState<MessagesHubChannelSelection>({ kind: 'list' });
  const [listFilter, setListFilter] = useState<'all' | 'unread' | 'group' | 'direct'>('all');
  const [unreadOnlyToggle, setUnreadOnlyToggle] = useState(false);
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [composeMenuOpen, setComposeMenuOpen] = useState(false);

  useEffect(() => {
    if (!composeMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setComposeMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [composeMenuOpen]);

  const [showDmPicker, setShowDmPicker] = useState(false);
  const [groupCreateChannelMode, setGroupCreateChannelMode] = useState<ChatChannelMode>('standard');
  const [showGroupCreateModal, setShowGroupCreateModal] = useState(false);
  const [showGroupEditModal, setShowGroupEditModal] = useState(false);
  const [showBroadcastComposeModal, setShowBroadcastComposeModal] = useState(false);

  const [broadcastFilter, setBroadcastFilter] = useState<
    'all' | 'system' | 'unit' | 'important' | 'unread'
  >('all');
  const [highlightedBroadcastId, setHighlightedBroadcastId] = useState<string | null>(null);

  const [messageInput, setMessageInput] = useState('');
  const [pendingImageUrl, setPendingImageUrl] = useState('');
  const [compressingImage, setCompressingImage] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [chatActionError, setChatActionError] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; caption?: string } | null>(
    null
  );

  const imageInputRef = useRef<HTMLInputElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const lastExternalNonceRef = useRef<number>(0);

  const normalizedRole = normalizeUserRole(actorRole);
  const canCreateAnyGroup = useMemo(
    () =>
      canActorCreateGroupChat({
        actorRole: normalizedRole,
        actorAssignedStoreIds,
        actorAssignedKioskIds,
        scopeType: 'general',
        kiosks,
      }) ||
      stores.some((s) =>
        canActorCreateGroupChat({
          actorRole: normalizedRole,
          actorAssignedStoreIds,
          actorAssignedKioskIds,
          scopeType: 'store',
          scopeStoreId: s.id,
          kiosks,
        })
      ) ||
      kiosks.some((k) =>
        canActorCreateGroupChat({
          actorRole: normalizedRole,
          actorAssignedStoreIds,
          actorAssignedKioskIds,
          scopeType: 'kiosk',
          scopeStoreId: k.storeId,
          scopeKioskId: k.id,
          kiosks,
        })
      ),
    [normalizedRole, actorAssignedStoreIds, actorAssignedKioskIds, stores, kiosks]
  );

  const canSendAnyBroadcast = useMemo(() => {
    if (
      canActorSendChatBroadcast({
        actorRole: normalizedRole,
        actorAssignedStoreIds,
        actorAssignedKioskIds,
        actorDepartment: currentUser.department,
        category: 'system',
        targetScope: 'all',
        kiosks,
      }) ||
      canActorSendChatBroadcast({
        actorRole: normalizedRole,
        actorAssignedStoreIds,
        actorAssignedKioskIds,
        actorDepartment: currentUser.department,
        category: 'unit',
        targetScope: 'chain',
        kiosks,
      })
    ) {
      return true;
    }
    if (
      stores.some((s) =>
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
      )
    ) {
      return true;
    }
    if (
      kiosks.some((k) =>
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
      )
    ) {
      return true;
    }
    if (
      currentUser.department &&
      canActorSendChatBroadcast({
        actorRole: normalizedRole,
        actorAssignedStoreIds,
        actorAssignedKioskIds,
        actorDepartment: currentUser.department,
        category: 'unit',
        targetScope: 'department',
        targetDepartment: currentUser.department,
        kiosks,
      })
    ) {
      return true;
    }
    return false;
  }, [
    normalizedRole,
    actorAssignedStoreIds,
    actorAssignedKioskIds,
    currentUser.department,
    stores,
    kiosks,
  ]);

  const counts = useMemo(
    () =>
      summarizeMessagesHubCounts({
        notifications,
        broadcasts: chatBroadcasts,
        conversations: chatConversations,
        userChatStates,
        currentUserId: currentUser.id,
        currentUid,
      }),
    [notifications, chatBroadcasts, chatConversations, userChatStates, currentUser.id, currentUid]
  );

  const convStateMap = useMemo(() => {
    const map = new Map<string, UserChatState>();
    for (const s of userChatStates) {
      if (s.targetType === 'conversation') {
        map.set(s.targetId, s);
      }
    }
    return map;
  }, [userChatStates]);

  const broadcastState = useMemo(
    () =>
      userChatStates.find(
        (s) => s.targetType === 'broadcast_inbox' && s.targetId === 'global'
      ) || null,
    [userChatStates]
  );

  const storeNameMap = useMemo(() => new Map(stores.map((s) => [s.id, s.name])), [stores]);
  const kioskNameMap = useMemo(
    () => new Map(kiosks.map((k) => [k.id, `${k.code} · ${k.name}`])),
    [kiosks]
  );

  const activeConversation = useMemo(() => {
    if (selectedPane.kind !== 'conversation') return null;
    return chatConversations.find((c) => c.id === selectedPane.convId) || null;
  }, [selectedPane, chatConversations]);

  // Handle external deep-link / push click selection
  useEffect(() => {
    if (!externalSelectionRequest) return;
    if (externalSelectionRequest.nonce === lastExternalNonceRef.current) return;
    lastExternalNonceRef.current = externalSelectionRequest.nonce;

    if (externalSelectionRequest.channel === 'conversation' && externalSelectionRequest.convId) {
      setSelectedPane({ kind: 'conversation', convId: externalSelectionRequest.convId });
      onSetActiveChatConversationId(externalSelectionRequest.convId);
      void onMarkConversationRead(externalSelectionRequest.convId);
    } else if (externalSelectionRequest.channel === 'broadcast') {
      setSelectedPane({ kind: 'broadcast' });
      onSetActiveChatConversationId(null);
      if (externalSelectionRequest.broadcastId) {
        setHighlightedBroadcastId(externalSelectionRequest.broadcastId);
      }
      void onMarkBroadcastsRead();
    } else if (externalSelectionRequest.channel === 'operational') {
      setSelectedPane({ kind: 'operational' });
      onSetActiveChatConversationId(null);
    }
  }, [
    externalSelectionRequest,
    onSetActiveChatConversationId,
    onMarkConversationRead,
    onMarkBroadcastsRead,
  ]);

  // Keep activeChatConversationId synchronized with open conversation
  useEffect(() => {
    if (selectedPane.kind === 'conversation') {
      if (activeChatConversationId !== selectedPane.convId) {
        onSetActiveChatConversationId(selectedPane.convId);
      }
    } else if (activeChatConversationId !== null) {
      onSetActiveChatConversationId(null);
    }
  }, [selectedPane, activeChatConversationId, onSetActiveChatConversationId]);

  // Auto-mark read when new messages arrive inside the open conversation
  const activeConvLastMsgAt = activeConversation?.lastMessageAt || '';
  useEffect(() => {
    if (selectedPane.kind !== 'conversation' || !activeConversation) return;
    const st = convStateMap.get(activeConversation.id) || null;
    if (isConversationUnread(activeConversation, st, currentUser.id)) {
      void onMarkConversationRead(activeConversation.id);
    }
  }, [
    selectedPane.kind,
    activeConversation,
    activeConvLastMsgAt,
    convStateMap,
    currentUser.id,
    onMarkConversationRead,
  ]);

  // Scroll only the internal messages container to bottom (never scroll outer page/header off-screen)
  const latestChatMsgId = chatMessages.length > 0 ? chatMessages[chatMessages.length - 1].id : '';
  const activeConvIdForScroll = selectedPane.kind === 'conversation' ? selectedPane.convId : '';
  const prevScrolledConvRef = useRef<string>('');
  useEffect(() => {
    if (selectedPane.kind !== 'conversation' || !latestChatMsgId) return;
    const container = messagesContainerRef.current;
    if (!container) return;
    const isConvSwitch = prevScrolledConvRef.current !== activeConvIdForScroll;
    prevScrolledConvRef.current = activeConvIdForScroll;
    const frameId = window.requestAnimationFrame(() => {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: isConvSwitch ? 'auto' : 'smooth',
      });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [selectedPane.kind, activeConvIdForScroll, latestChatMsgId]);

  const effectiveUnreadOnly = unreadOnlyToggle || listFilter === 'unread';

  const latestOperationalNotif = notifications[0] || null;
  const latestBroadcast = chatBroadcasts[0] || null;

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return chatConversations.filter((conv) => {
      const st = convStateMap.get(conv.id) || null;
      const unread = isConversationUnread(conv, st, currentUser.id);
      if (effectiveUnreadOnly && !unread) return false;
      if (listFilter === 'group' && conv.kind !== 'group') return false;
      if (listFilter === 'direct' && conv.kind !== 'direct') return false;
      if (!q) return true;
      const title = getConversationDisplayTitle(conv, currentUser.id, chatUsers).toLowerCase();
      const preview = (conv.lastMessagePreview || '').toLowerCase();
      return title.includes(q) || preview.includes(q);
    });
  }, [
    chatConversations,
    convStateMap,
    currentUser.id,
    effectiveUnreadOnly,
    listFilter,
    searchQuery,
    chatUsers,
  ]);

  const showOperationalRow = useMemo(() => {
    if (listFilter === 'group' || listFilter === 'direct') return false;
    if (effectiveUnreadOnly && counts.operationalUnread === 0) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      'tin nhắn vận hành'.includes(q) ||
      (latestOperationalNotif?.title || '').toLowerCase().includes(q) ||
      (latestOperationalNotif?.message || '').toLowerCase().includes(q)
    );
  }, [
    listFilter,
    effectiveUnreadOnly,
    counts.operationalUnread,
    searchQuery,
    latestOperationalNotif,
  ]);

  const showBroadcastRow = useMemo(() => {
    if (listFilter === 'group' || listFilter === 'direct') return false;
    if (effectiveUnreadOnly && counts.broadcastUnread === 0) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      'tin nhắn hệ thống'.includes(q) ||
      'chi nhánh'.includes(q) ||
      (latestBroadcast?.title || '').toLowerCase().includes(q) ||
      (latestBroadcast?.body || '').toLowerCase().includes(q)
    );
  }, [
    listFilter,
    effectiveUnreadOnly,
    counts.broadcastUnread,
    searchQuery,
    latestBroadcast,
  ]);

  const filteredBroadcasts = useMemo(() => {
    return chatBroadcasts.filter((b) => {
      if (broadcastFilter === 'system' && b.category !== 'system') return false;
      if (broadcastFilter === 'unit' && b.category !== 'unit') return false;
      if (broadcastFilter === 'important' && b.priority !== 'important') return false;
      if (
        broadcastFilter === 'unread' &&
        !isBroadcastUnread(b, broadcastState, currentUid, currentUser.id)
      ) {
        return false;
      }
      return true;
    });
  }, [chatBroadcasts, broadcastFilter, broadcastState, currentUid, currentUser.id]);

  const openOperationalPane = () => {
    setSelectedPane({ kind: 'operational' });
    onSetActiveChatConversationId(null);
    setComposeMenuOpen(false);
  };

  const openBroadcastPane = () => {
    setSelectedPane({ kind: 'broadcast' });
    onSetActiveChatConversationId(null);
    setComposeMenuOpen(false);
    void onMarkBroadcastsRead();
  };

  const openConversationPane = (convId: string) => {
    setSelectedPane({ kind: 'conversation', convId });
    onSetActiveChatConversationId(convId);
    setComposeMenuOpen(false);
    setChatActionError(null);
    setReplyTo(null);
    void onMarkConversationRead(convId);
  };

  const handleComposerImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setChatActionError(null);
    setCompressingImage(true);
    try {
      const dataUrl = await compressChatImageFile(file);
      setPendingImageUrl(dataUrl);
    } catch (err) {
      setChatActionError(err instanceof Error ? err.message : 'Không thể xử lý ảnh.');
    } finally {
      setCompressingImage(false);
    }
  };

  const handleSendMessage = async () => {
    if (!activeConversation) return;
    const text = messageInput.trim();
    if (!text && !pendingImageUrl) return;
    setSendingMsg(true);
    setChatActionError(null);
    try {
      await onSendChatMessage({
        conversationId: activeConversation.id,
        body: text,
        imageDataUrl: pendingImageUrl,
        replyToMessageId: replyTo?.id,
        replyToSenderName: replyTo?.senderName,
        replyToPreview: replyTo
          ? replyTo.body || (replyTo.imageDataUrl ? '[Hình ảnh]' : '')
          : undefined,
      });
      setMessageInput('');
      setPendingImageUrl('');
      setReplyTo(null);
    } catch (err) {
      setChatActionError(err instanceof Error ? err.message : 'Gửi tin nhắn thất bại.');
    } finally {
      setSendingMsg(false);
    }
  };

  const activeConvChannelMode: ChatChannelMode =
    activeConversation && activeConversation.kind === 'group'
      ? normalizeChatChannelMode(activeConversation.channelMode)
      : 'standard';

  const isActiveAnnouncementChannel = Boolean(
    activeConversation &&
      activeConversation.kind === 'group' &&
      activeConvChannelMode === 'announcement'
  );

  const canSendInActiveConv = Boolean(
    activeConversation &&
      canUserSendInConversation({
        conversation: activeConversation,
        actorUserId: currentUser.id,
        actorUid: currentUid,
        actorRole: normalizedRole,
      })
  );

  const canPinInActiveConv = Boolean(
    activeConversation &&
      (isActiveAnnouncementChannel
        ? canSendInActiveConv
        : normalizedRole === 'admin' ||
          normalizedRole === 'owner' ||
          activeConversation.kind === 'direct' ||
          activeConversation.adminUids.includes(currentUid) ||
          activeConversation.adminUserIds.includes(currentUser.id))
  );

  const canEditActiveGroup = Boolean(
    activeConversation &&
      activeConversation.kind === 'group' &&
      (normalizedRole === 'admin' ||
        (!isActiveAnnouncementChannel && normalizedRole === 'owner') ||
        activeConversation.createdByUserId === currentUser.id ||
        activeConversation.createdByUid === currentUid ||
        activeConversation.adminUids.includes(currentUid) ||
        activeConversation.adminUserIds.includes(currentUser.id))
  );

  const activeConvMuted = activeConversation
    ? Boolean(convStateMap.get(activeConversation.id)?.isMuted)
    : false;

  const chatUsersById = useMemo(
    () => new Map(chatUsers.map((u) => [u.id, u])),
    [chatUsers]
  );

  const isDetailOpenMobile = selectedPane.kind !== 'list';

  return (
    <div className="max-w-6xl mx-auto">
      <div
        className={`bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-sm ${
          isDetailOpenMobile
            ? 'h-[calc(100dvh-10.25rem)]'
            : 'min-h-[calc(100dvh-11.5rem)]'
        } lg:h-[calc(100dvh-9.5rem)] flex flex-col lg:flex-row`}
      >
        {/* LEFT PANE: THREAD LIST */}
        <section
          aria-label="Danh sách hội thoại và kênh thông báo"
          className={`${
            isDetailOpenMobile ? 'hidden lg:flex' : 'flex'
          } flex-col w-full lg:w-[370px] lg:shrink-0 border-r border-zinc-200 dark:border-zinc-800 relative min-h-[68vh] lg:min-h-0`}
        >
          {/* Header */}
          <div className="px-4 pt-4 pb-3 border-b border-zinc-100 dark:border-zinc-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                  Tin nhắn
                </h2>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                  {counts.totalBadge > 0
                    ? `${counts.totalBadge} mục chưa đọc`
                    : 'Tất cả tin nhắn & thông báo đã xem'}
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setUnreadOnlyToggle((prev) => !prev)}
                  title={unreadOnlyToggle ? 'Hiện tất cả hội thoại' : 'Chỉ hiện hội thoại chưa đọc'}
                  aria-label="Lọc tin chưa đọc"
                  aria-pressed={unreadOnlyToggle}
                  className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                    unreadOnlyToggle
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                      : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {unreadOnlyToggle ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowSearchBar((prev) => !prev);
                    if (showSearchBar) setSearchQuery('');
                  }}
                  title="Tìm kiếm tin nhắn"
                  aria-label="Tìm kiếm hội thoại"
                  aria-expanded={showSearchBar}
                  className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                    showSearchBar
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                      : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Search className="w-4 h-4" />
                </button>
              </div>
            </div>

            {showSearchBar && (
              <ClearableInput
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onClear={() => setSearchQuery('')}
                clearButtonLabel="Xóa từ khóa tìm tin nhắn"
                placeholder="Tìm tên người, nhóm hoặc nội dung gần nhất..."
                className="w-full min-h-[44px] pl-9 pr-3 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-600"
                leftIcon={<Search className="w-4 h-4 text-zinc-400" />}
              />
            )}

            {/* Quick filter tabs */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'unread', label: 'Chưa đọc' },
                  { id: 'group', label: 'Nhóm' },
                  { id: 'direct', label: 'Cá nhân' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setListFilter(tab.id)}
                  className={`min-h-[36px] px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0 ${
                    listFilter === tab.id
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* List content */}
          <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/70 pb-20">
            {/* Pinned Row 1: Tin nhắn vận hành */}
            {showOperationalRow && (
              <button
                type="button"
                onClick={openOperationalPane}
                className={`w-full px-4 py-3.5 text-left flex items-center gap-3 transition-colors cursor-pointer ${
                  selectedPane.kind === 'operational'
                    ? 'bg-blue-50/75 dark:bg-blue-950/35'
                    : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                }`}
              >
                <div className="w-11 h-11 rounded-full bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      Tin nhắn vận hành
                    </span>
                    {latestOperationalNotif && (
                      <span className="text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums shrink-0">
                        {formatChatListTimestamp(latestOperationalNotif.createdAt)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                    {latestOperationalNotif
                      ? latestOperationalNotif.message || latestOperationalNotif.title
                      : 'Phân công ca, ứng lương, đổi ca và nhắc lịch 18:00'}
                  </p>
                </div>
                {counts.operationalUnread > 0 && (
                  <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-blue-600 text-white text-[11px] font-bold tabular-nums flex items-center justify-center shrink-0">
                    {counts.operationalUnread > 99 ? '99+' : counts.operationalUnread}
                  </span>
                )}
              </button>
            )}

            {/* Pinned Row 2: Tin nhắn hệ thống & Chi nhánh */}
            {showBroadcastRow && (
              <button
                type="button"
                onClick={openBroadcastPane}
                className={`w-full px-4 py-3.5 text-left flex items-center gap-3 transition-colors cursor-pointer ${
                  selectedPane.kind === 'broadcast'
                    ? 'bg-blue-50/75 dark:bg-blue-950/35'
                    : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                }`}
              >
                <div className="w-11 h-11 rounded-full bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Megaphone className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        Tin nhắn hệ thống & Chi nhánh
                      </span>
                      {counts.broadcastMuted && (
                        <BellOff className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      )}
                    </span>
                    {latestBroadcast && (
                      <span className="text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums shrink-0">
                        {formatChatListTimestamp(latestBroadcast.createdAt)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                    {latestBroadcast
                      ? `${latestBroadcast.title} · ${broadcastScopeLabel(latestBroadcast)}`
                      : 'Thông báo từ Quản trị viên, Chủ chuỗi & Chi nhánh'}
                  </p>
                </div>
                {counts.broadcastUnread > 0 && !counts.broadcastMuted && (
                  <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-blue-600 text-white text-[11px] font-bold tabular-nums flex items-center justify-center shrink-0">
                    {counts.broadcastUnread > 99 ? '99+' : counts.broadcastUnread}
                  </span>
                )}
              </button>
            )}

            {/* Group, Channel & Direct Conversations */}
            {filteredConversations.map((conv) => {
              const title = getConversationDisplayTitle(conv, currentUser.id, chatUsers);
              const peer = getConversationPeerUser(conv, currentUser.id, chatUsers);
              const convChannelMode =
                conv.kind === 'group' ? normalizeChatChannelMode(conv.channelMode) : 'standard';
              const isAnnouncement = conv.kind === 'group' && convChannelMode === 'announcement';
              const st = convStateMap.get(conv.id) || null;
              const unread = isConversationUnread(conv, st, currentUser.id);
              const muted = Boolean(st?.isMuted);
              const isSelected =
                selectedPane.kind === 'conversation' && selectedPane.convId === conv.id;

              const previewLine = conv.lastMessagePreview
                ? conv.lastSenderUserId === currentUser.id
                  ? `Bạn: ${conv.lastMessagePreview}`
                  : conv.kind === 'group' && conv.lastSenderName
                  ? `${conv.lastSenderName}: ${conv.lastMessagePreview}`
                  : conv.lastMessagePreview
                : isAnnouncement
                ? `Kênh thông báo · ${conv.memberIds.length} thành viên`
                : conv.kind === 'group'
                ? `Nhóm ${conv.memberIds.length} thành viên · Bắt đầu trò chuyện`
                : 'Bắt đầu cuộc trò chuyện';

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => openConversationPane(conv.id)}
                  className={`w-full px-4 py-3.5 text-left flex items-center gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50/75 dark:bg-blue-950/35'
                      : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                  }`}
                >
                  <ConversationAvatar
                    title={peer?.internalName || title}
                    kind={conv.kind}
                    channelMode={convChannelMode}
                    avatarDataUrl={conv.kind === 'direct' ? peer?.avatarDataUrl : conv.avatarDataUrl}
                    size="lg"
                    className="w-11 h-11"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <span
                          className={`text-sm truncate ${
                            unread
                              ? 'font-bold text-zinc-950 dark:text-white'
                              : 'font-semibold text-zinc-900 dark:text-zinc-100'
                          }`}
                        >
                          {title}
                        </span>
                        {muted && <BellOff className="w-3.5 h-3.5 text-zinc-400 shrink-0" />}
                      </span>
                      <span className="text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums shrink-0">
                        {formatChatListTimestamp(conv.lastMessageAt || conv.updatedAt)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p
                        className={`text-xs truncate ${
                          unread && !muted
                            ? 'font-medium text-zinc-800 dark:text-zinc-200'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {previewLine}
                      </p>
                      {unread && !muted && (
                        <span
                          className="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0"
                          aria-label="Có tin nhắn chưa đọc"
                        />
                      )}
                    </div>
                  </div>
                </button>
              );
            })}

            {!showOperationalRow && !showBroadcastRow && filteredConversations.length === 0 && (
              <div className="px-6 py-12 text-center">
                <MessagesSquare className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto mb-2.5" />
                <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Không có hội thoại phù hợp
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Nhấn nút + bên dưới để nhắn tin cho đồng nghiệp hoặc đổi bộ lọc.
                </p>
              </div>
            )}
          </div>

          {/* Floating Compose Action Menu */}
          {composeMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-50 lg:z-10 bg-black/35 lg:bg-transparent"
                aria-hidden="true"
                onClick={() => setComposeMenuOpen(false)}
              />
              <div
                role="menu"
                aria-label="Tác vụ tin nhắn"
                className="fixed lg:absolute bottom-0 lg:bottom-20 inset-x-0 lg:inset-x-auto lg:right-4 z-[60] lg:z-30 lg:w-80 max-h-[80vh] overflow-y-auto bg-white dark:bg-zinc-900 border-t lg:border border-zinc-200 dark:border-zinc-700 rounded-t-3xl lg:rounded-3xl shadow-2xl p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] lg:pb-4 space-y-2.5"
              >
                <div className="flex items-center justify-between px-1 pb-1">
                  <span className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                    Tác vụ
                  </span>
                  <button
                    type="button"
                    onClick={() => setComposeMenuOpen(false)}
                    aria-label="Đóng menu tác vụ"
                    className="min-h-[36px] min-w-[36px] rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setComposeMenuOpen(false);
                    setShowDmPicker(true);
                  }}
                  className="w-full min-h-[52px] px-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/75 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <MessageSquarePlus className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="truncate">Tin nhắn mới</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                </button>

                {canCreateAnyGroup && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setComposeMenuOpen(false);
                        setGroupCreateChannelMode('standard');
                        setShowGroupCreateModal(true);
                      }}
                      className="w-full min-h-[52px] px-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/75 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Users className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span className="truncate">Tạo nhóm mới</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setComposeMenuOpen(false);
                        setGroupCreateChannelMode('announcement');
                        setShowGroupCreateModal(true);
                      }}
                      className="w-full min-h-[52px] px-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/75 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Megaphone className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span className="truncate">Tạo kênh thông báo</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                    </button>
                  </>
                )}

                {canSendAnyBroadcast && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setComposeMenuOpen(false);
                      setShowBroadcastComposeModal(true);
                    }}
                    className="w-full min-h-[52px] px-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/75 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Bell className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span className="truncate">Thông báo Hệ thống / Chi nhánh</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                  </button>
                )}
              </div>
            </>
          )}

          {/* Floating + CTA */}
          <button
            type="button"
            onClick={() => setComposeMenuOpen((prev) => !prev)}
            aria-label="Tạo tin nhắn hoặc thông báo mới"
            aria-expanded={composeMenuOpen}
            className="absolute bottom-4 right-4 z-20 w-12 h-12 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white shadow-lg flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
          >
            {composeMenuOpen ? <X className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
          </button>
        </section>

        {/* RIGHT PANE: DETAIL VIEW */}
        <section
          aria-label="Nội dung chi tiết hội thoại"
          className={`${
            isDetailOpenMobile ? 'flex' : 'hidden lg:flex'
          } flex-1 flex-col min-w-0 min-h-0 overflow-hidden bg-zinc-50/40 dark:bg-zinc-950/40`}
        >
          {selectedPane.kind === 'list' && (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-3">
                <MessagesSquare className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Trung tâm Tin nhắn nội bộ
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mt-1.5 leading-relaxed">
                Chọn <strong>Tin nhắn vận hành</strong>, <strong>Tin nhắn hệ thống & Chi nhánh</strong> hoặc một cuộc trò chuyện bên trái để xem chi tiết.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                <button
                  type="button"
                  onClick={() => setShowDmPicker(true)}
                  className="min-h-[44px] px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <MessageSquarePlus className="w-4 h-4" />
                  <span>Tin nhắn mới</span>
                </button>
                {canCreateAnyGroup && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setGroupCreateChannelMode('standard');
                        setShowGroupCreateModal(true);
                      }}
                      className="min-h-[44px] px-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Users className="w-4 h-4" />
                      <span>Tạo nhóm mới</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGroupCreateChannelMode('announcement');
                        setShowGroupCreateModal(true);
                      }}
                      className="min-h-[44px] px-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Megaphone className="w-4 h-4" />
                      <span>Tạo kênh thông báo</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* MODE 1: TIN NHẮN VẬN HÀNH */}
          {selectedPane.kind === 'operational' && (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="px-4 py-3 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedPane({ kind: 'list' })}
                  aria-label="Quay lại danh sách tin nhắn"
                  className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 rounded-xl text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="w-9 h-9 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                    Tin nhắn vận hành
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    Cảnh báo phân công, ứng lương, đổi ca và cấu hình thông báo đẩy
                  </p>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-3 sm:p-4">
                <NotificationsView
                  currentUser={currentUser}
                  notifications={notifications}
                  hasMoreNotifications={notificationsHasMore}
                  loadingMoreNotifications={notificationsLoadingMore}
                  onLoadMoreNotifications={onLoadMoreNotifications}
                  openings={openings}
                  assignments={assignments}
                  kiosks={kiosks}
                  pushState={pushState}
                  onMarkAllRead={onMarkAllRead}
                  onMarkRead={onMarkRead}
                  onRespond={onRespond}
                  onOpenOpening={onOpenOpening}
                  onOpenTakeaway={onOpenTakeaway}
                  onOpenTakeawayRoute={onOpenTakeawayRoute}
                  onOpenMySalary={onOpenMySalary}
                  onOpenPayrollEstimate={onOpenPayrollEstimate}
                  onTestSoundAndPopup={onTestSoundAndPopup}
                />
              </div>
            </div>
          )}

          {/* MODE 2: TIN NHẮN HỆ THỐNG & CHI NHÁNH */}
          {selectedPane.kind === 'broadcast' && (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="px-4 py-3 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedPane({ kind: 'list' })}
                    aria-label="Quay lại danh sách tin nhắn"
                    className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 rounded-xl text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <div className="w-9 h-9 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <Megaphone className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                      Tin nhắn hệ thống & Chi nhánh
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      Thông báo toàn hệ thống, chuỗi, chi nhánh, quầy & bộ phận
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void onToggleMuteBroadcastInbox()}
                    title={counts.broadcastMuted ? 'Bật lại thông báo' : 'Tắt tiếng kênh thông báo'}
                    className="min-h-[44px] px-3 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {counts.broadcastMuted ? (
                      <>
                        <Bell className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span className="hidden sm:inline">Bật tiếng</span>
                      </>
                    ) : (
                      <>
                        <BellOff className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Tắt tiếng</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onMarkBroadcastsRead()}
                    className="min-h-[44px] px-3 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Đã đọc hết</span>
                  </button>
                  {canSendAnyBroadcast && (
                    <button
                      type="button"
                      onClick={() => setShowBroadcastComposeModal(true)}
                      className="min-h-[44px] px-3.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Phát thông báo</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="px-4 py-2.5 bg-white/80 dark:bg-zinc-900/70 border-b border-zinc-100 dark:border-zinc-800 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                {(
                  [
                    { id: 'all', label: `Tất cả (${chatBroadcasts.length})` },
                    { id: 'system', label: 'Hệ thống' },
                    { id: 'unit', label: 'Chi nhánh / Quán' },
                    { id: 'important', label: 'Quan trọng' },
                    { id: 'unread', label: `Chưa đọc (${counts.broadcastUnread})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setBroadcastFilter(tab.id)}
                    className={`min-h-[36px] px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0 tabular-nums ${
                      broadcastFilter === tab.id
                        ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
                {filteredBroadcasts.length === 0 ? (
                  <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-10 text-center">
                    <Megaphone className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto mb-2.5" />
                    <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Chưa có thông báo nào trong mục này
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                      Các thông báo từ Quản trị viên hoặc Quản lý đơn vị sẽ hiển thị tại đây.
                    </p>
                  </div>
                ) : (
                  filteredBroadcasts.map((b) => {
                    const isUnread = isBroadcastUnread(
                      b,
                      broadcastState,
                      currentUid,
                      currentUser.id
                    );
                    const isAcked = Boolean(broadcastState?.acknowledgedIds?.includes(b.id));
                    const canPinBroadcast =
                      normalizedRole === 'admin' ||
                      normalizedRole === 'owner' ||
                      b.senderUid === currentUid ||
                      canActorSendChatBroadcast({
                        actorRole: normalizedRole,
                        actorAssignedStoreIds,
                        actorAssignedKioskIds,
                        actorDepartment: currentUser.department,
                        category: b.category,
                        targetScope: b.targetScope,
                        targetStoreId: b.targetStoreId,
                        targetKioskId: b.targetKioskId,
                        targetDepartment: b.targetDepartment,
                        kiosks,
                      });
                    const isHighlighted = highlightedBroadcastId === b.id;

                    return (
                      <article
                        key={b.id}
                        className={`bg-white dark:bg-zinc-900 border rounded-2xl p-4 space-y-2.5 transition-colors ${
                          isHighlighted
                            ? 'border-blue-500 ring-2 ring-blue-500/20'
                            : b.priority === 'important'
                            ? 'border-amber-300 dark:border-amber-500/40'
                            : 'border-zinc-200 dark:border-zinc-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                              <span className="font-semibold text-blue-700 dark:text-blue-400">
                                {broadcastScopeLabel(b)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="text-zinc-700 dark:text-zinc-300 font-medium">
                                {b.senderName} ({roleLabel(b.senderRole)})
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {new Date(b.createdAt).toLocaleString('vi-VN')}
                              </span>
                              {b.priority === 'important' && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                                    <AlertTriangle className="w-3 h-3" />
                                    Quan trọng
                                  </span>
                                </>
                              )}
                              {b.isPinned && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-400">
                                    <Pin className="w-3 h-3" />
                                    Đã ghim
                                  </span>
                                </>
                              )}
                              {isUnread && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-orange-600 dark:text-orange-400">
                                    Mới
                                  </span>
                                </>
                              )}
                            </div>

                            <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                              {b.title}
                            </h4>
                          </div>

                          {canPinBroadcast && (
                            <button
                              type="button"
                              onClick={() => void onTogglePinChatBroadcast(b.id, !b.isPinned)}
                              title={b.isPinned ? 'Bỏ ghim thông báo' : 'Ghim thông báo'}
                              className="min-h-[44px] min-w-[44px] rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              {b.isPinned ? (
                                <PinOff className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                              ) : (
                                <Pin className="w-4 h-4" />
                              )}
                            </button>
                          )}
                        </div>

                        <p className="text-sm text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
                          {b.body}
                        </p>

                        {b.imageDataUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxImage({ src: b.imageDataUrl, caption: b.title })
                            }
                            className="block rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 cursor-pointer"
                          >
                            <img
                              src={b.imageDataUrl}
                              alt={b.title}
                              className="max-h-72 w-auto object-cover"
                            />
                          </button>
                        )}

                        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-end">
                          <button
                            type="button"
                            disabled={isAcked}
                            onClick={() => void onAcknowledgeBroadcast(b.id)}
                            className={`min-h-[44px] px-4 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors ${
                              isAcked
                                ? 'bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 cursor-default'
                                : 'bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-900 cursor-pointer'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isAcked ? 'Đã nắm thông tin' : 'Xác nhận đã đọc'}</span>
                          </button>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* MODE 3: DIRECT / GROUP CHAT THREAD */}
          {selectedPane.kind === 'conversation' && activeConversation && (
            <div className="flex-1 flex flex-col min-h-0">
              {/* Thread header */}
              <div className="px-4 py-3 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPane({ kind: 'list' });
                      onSetActiveChatConversationId(null);
                    }}
                    aria-label="Quay lại danh sách hội thoại"
                    className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 rounded-xl text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>

                  {(() => {
                    const title = getConversationDisplayTitle(
                      activeConversation,
                      currentUser.id,
                      chatUsers
                    );
                    const peer = getConversationPeerUser(
                      activeConversation,
                      currentUser.id,
                      chatUsers
                    );
                    const subtitle =
                      activeConversation.kind === 'group'
                        ? [
                            isActiveAnnouncementChannel
                              ? `Kênh thông báo (Chỉ đọc) · ${activeConversation.memberIds.length} thành viên`
                              : `Nhóm · ${activeConversation.memberIds.length} thành viên`,
                            activeConversation.scopeType === 'store'
                              ? storeNameMap.get(activeConversation.scopeStoreId) || 'Chi nhánh'
                              : activeConversation.scopeType === 'kiosk'
                              ? kioskNameMap.get(activeConversation.scopeKioskId) || 'Quầy Takeaway'
                              : 'Nội bộ',
                          ].join(' · ')
                        : [
                            peer ? roleLabel(peer.role) : 'Tin nhắn cá nhân',
                            peer?.department || '',
                            peer?.storeId ? storeNameMap.get(peer.storeId) || '' : '',
                          ]
                            .filter(Boolean)
                            .join(' · ');

                    return (
                      <>
                        <ConversationAvatar
                          title={peer?.internalName || title}
                          kind={activeConversation.kind}
                          channelMode={activeConvChannelMode}
                          avatarDataUrl={
                            activeConversation.kind === 'direct'
                              ? peer?.avatarDataUrl
                              : activeConversation.avatarDataUrl
                          }
                          size="md"
                        />
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                            {title}
                          </h3>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate tabular-nums">
                            {subtitle}
                          </p>
                        </div>
                      </>
                    );
                  })()}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void onToggleMuteConversation(activeConversation.id)}
                    title={
                      activeConvMuted
                        ? 'Bật lại chuông & thông báo đẩy'
                        : 'Tắt tiếng hội thoại này'
                    }
                    className="min-h-[44px] px-3 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {activeConvMuted ? (
                      <>
                        <Bell className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span className="hidden sm:inline">Bật tiếng</span>
                      </>
                    ) : (
                      <>
                        <BellOff className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Tắt tiếng</span>
                      </>
                    )}
                  </button>

                  {canEditActiveGroup && (
                    <button
                      type="button"
                      onClick={() => setShowGroupEditModal(true)}
                      title={
                        isActiveAnnouncementChannel
                          ? 'Cài đặt kênh thông báo'
                          : 'Quản lý thành viên nhóm'
                      }
                      className="min-h-[44px] min-w-[44px] rounded-xl text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                    >
                      <Settings2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Pinned message banner */}
              {activeConversation.pinnedMessageId && (
                <div className="px-4 py-2 bg-amber-50/80 dark:bg-amber-950/35 border-b border-amber-200/80 dark:border-amber-500/30 flex items-center justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.querySelector(
                        `[data-msg-id="${activeConversation.pinnedMessageId}"]`
                      );
                      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                    className="min-w-0 flex-1 text-left flex items-center gap-2 cursor-pointer"
                  >
                    <Pin className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-amber-900 dark:text-amber-200 truncate">
                        Tin ghim · {activeConversation.pinnedSenderName || 'Thành viên'}
                      </div>
                      <div className="text-xs text-amber-800 dark:text-amber-300 truncate">
                        {activeConversation.pinnedMessagePreview || '[Hình ảnh]'}
                      </div>
                    </div>
                  </button>
                  {canPinInActiveConv && (() => {
                    const pinnedMsgObj = chatMessages.find(
                      (m) => m.id === activeConversation.pinnedMessageId
                    );
                    if (!pinnedMsgObj) return null;
                    return (
                      <button
                        type="button"
                        onClick={() =>
                          void onTogglePinChatMessage(activeConversation.id, pinnedMsgObj)
                        }
                        title="Bỏ ghim tin nhắn"
                        className="min-h-[36px] px-2.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 rounded-lg cursor-pointer shrink-0"
                      >
                        Bỏ ghim
                      </button>
                    );
                  })()}
                </div>
              )}

              {/* Messages stream */}
              <div
                ref={messagesContainerRef}
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-5 py-4 space-y-2.5"
              >
                {chatMessagesHasMore && onLoadOlderChatMessages && (
                  <div className="flex justify-center pb-2">
                    <button
                      type="button"
                      disabled={chatMessagesLoadingMore}
                      onClick={() => void onLoadOlderChatMessages()}
                      className="min-h-[36px] px-4 py-1.5 text-xs font-semibold rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 disabled:opacity-60 cursor-pointer transition-colors"
                    >
                      {chatMessagesLoadingMore ? 'Đang tải tin nhắn cũ...' : 'Tải thêm tin nhắn cũ'}
                    </button>
                  </div>
                )}
                {chatMessages.length === 0 ? (
                  <div className="py-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    Chưa có tin nhắn nào. Hãy gửi lời chào để bắt đầu cuộc trò chuyện.
                  </div>
                ) : (
                  chatMessages.map((msg, idx) => {
                    const prev = idx > 0 ? chatMessages[idx - 1] : null;
                    const dayLabel = formatDayDivider(msg.createdAt);
                    const prevDayLabel = prev ? formatDayDivider(prev.createdAt) : '';
                    const showDayDivider = dayLabel && dayLabel !== prevDayLabel;
                    const isMine = msg.senderUid === currentUid || msg.senderUserId === currentUser.id;
                    const timeStr = msg.createdAt
                      ? new Date(msg.createdAt).toLocaleTimeString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '';

                    return (
                      <React.Fragment key={msg.id}>
                        {showDayDivider && (
                          <div className="flex items-center justify-center py-2">
                            <span className="text-[11px] font-semibold text-zinc-400 dark:text-zinc-500 tabular-nums">
                              {dayLabel}
                            </span>
                          </div>
                        )}

                        <div
                          data-msg-id={msg.id}
                          className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          {!isMine && activeConversation.kind === 'group' && (() => {
                            const senderProfile = msg.senderUserId
                              ? chatUsersById.get(msg.senderUserId)
                              : undefined;
                            return (
                              <div className="flex items-center gap-1.5 mb-1 px-0.5">
                                <UserAvatar
                                  name={msg.senderName}
                                  avatarDataUrl={senderProfile?.avatarDataUrl}
                                  size="xs"
                                />
                                <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                                  {msg.senderName}
                                </span>
                              </div>
                            );
                          })()}

                          <div
                            className={`max-w-[85%] sm:max-w-[72%] rounded-2xl px-3.5 py-2.5 space-y-1.5 ${
                              msg.isDeleted
                                ? 'bg-zinc-100 dark:bg-zinc-800/70 text-zinc-500 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700'
                                : isMine
                                ? 'bg-blue-600 text-white'
                                : 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800'
                            }`}
                          >
                            {msg.replyToMessageId && !msg.isDeleted && (
                              <div
                                className={`rounded-xl px-2.5 py-1.5 text-[11px] ${
                                  isMine
                                    ? 'bg-blue-700/70 text-blue-50'
                                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                                }`}
                              >
                                <div className="font-semibold truncate">
                                  {msg.replyToSenderName || 'Trả lời'}
                                </div>
                                <div className="truncate opacity-90">
                                  {msg.replyToPreview || '[Tin nhắn]'}
                                </div>
                              </div>
                            )}

                            {msg.isDeleted ? (
                              <p className="text-xs italic">Tin nhắn đã được thu hồi</p>
                            ) : (
                              <>
                                {msg.imageDataUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setLightboxImage({
                                        src: msg.imageDataUrl,
                                        caption: `${msg.senderName} · ${timeStr}`,
                                      })
                                    }
                                    className="block rounded-xl overflow-hidden cursor-pointer"
                                  >
                                    <img
                                      src={msg.imageDataUrl}
                                      alt="Ảnh trong tin nhắn"
                                      className="max-h-72 w-auto object-cover rounded-xl"
                                    />
                                  </button>
                                )}
                                {msg.body && (
                                  <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                                    {msg.body}
                                  </p>
                                )}
                              </>
                            )}

                            <div
                              className={`flex items-center justify-end gap-1.5 text-[10px] tabular-nums ${
                                msg.isDeleted
                                  ? 'text-zinc-400'
                                  : isMine
                                  ? 'text-blue-100'
                                  : 'text-zinc-400 dark:text-zinc-500'
                              }`}
                            >
                              {msg.isPinned && !msg.isDeleted && (
                                <Pin className="w-2.5 h-2.5 inline" />
                              )}
                              <span>{timeStr}</span>
                            </div>
                          </div>

                          {!msg.isDeleted && (
                            <div className="flex items-center gap-1 mt-0.5 px-1">
                              {canSendInActiveConv && (
                                <button
                                  type="button"
                                  onClick={() => setReplyTo(msg)}
                                  className="text-[11px] font-medium text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 px-1.5 py-0.5 rounded inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Reply className="w-3 h-3" />
                                  <span>Trả lời</span>
                                </button>
                              )}
                              {canPinInActiveConv && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onTogglePinChatMessage(activeConversation.id, msg)
                                  }
                                  className="text-[11px] font-medium text-zinc-400 hover:text-amber-600 dark:hover:text-amber-400 px-1.5 py-0.5 rounded inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Pin className="w-3 h-3" />
                                  <span>{msg.isPinned ? 'Bỏ ghim' : 'Ghim'}</span>
                                </button>
                              )}
                              {msg.senderUid === currentUid && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onRecallChatMessage(activeConversation.id, msg.id)
                                  }
                                  className="text-[11px] font-medium text-zinc-400 hover:text-red-600 dark:hover:text-red-400 px-1.5 py-0.5 rounded inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Thu hồi</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </React.Fragment>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Composer or Read-Only Announcement Notice */}
              {!canSendInActiveConv ? (
                <div className="p-3 bg-white dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800 shrink-0">
                  <div className="rounded-xl bg-blue-50/80 dark:bg-blue-950/35 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-blue-800 dark:text-blue-200">
                    <Lock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>
                      Chỉ Chủ nhóm/ Quản trị viên được gửi tin nhắn còn các thành viên khác chỉ đọc, không có quyền nhắn hay phản hồi lại
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-white dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800 space-y-2 shrink-0">
                  {chatActionError && (
                    <div className="text-xs text-red-600 dark:text-red-400 px-1">
                      {chatActionError}
                    </div>
                  )}

                  {replyTo && (
                    <div className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 truncate">
                          Đang trả lời {replyTo.senderName}
                        </div>
                        <div className="text-xs text-zinc-600 dark:text-zinc-300 truncate">
                          {replyTo.body || '[Hình ảnh]'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyTo(null)}
                        aria-label="Hủy trả lời"
                        className="min-h-[36px] min-w-[36px] rounded-lg text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-700 flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {pendingImageUrl && (
                    <div className="relative inline-block">
                      <img
                        src={pendingImageUrl}
                        alt="Ảnh sắp gửi"
                        className="h-24 rounded-xl border border-zinc-200 dark:border-zinc-700 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setPendingImageUrl('')}
                        aria-label="Xóa ảnh sắp gửi"
                        className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-zinc-900 text-white flex items-center justify-center shadow cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="flex items-end gap-2">
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleComposerImagePick(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={compressingImage || sendingMsg}
                      onClick={() => imageInputRef.current?.click()}
                      title="Gửi ảnh nhanh"
                      aria-label="Chọn ảnh gửi nhanh"
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <ImagePlus className="w-5 h-5" />
                    </button>

                    <textarea
                      value={messageInput}
                      onChange={(e) => setMessageInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSendMessage();
                        }
                      }}
                      rows={1}
                      maxLength={2000}
                      placeholder="Nhập tin nhắn..."
                      className="flex-1 min-h-[44px] max-h-32 py-2.5 px-3.5 text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-600 resize-none"
                    />

                    <button
                      type="button"
                      disabled={
                        sendingMsg ||
                        compressingImage ||
                        (!messageInput.trim() && !pendingImageUrl)
                      }
                      onClick={() => void handleSendMessage()}
                      aria-label="Gửi tin nhắn"
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-zinc-300 dark:disabled:bg-zinc-700 text-white flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {selectedPane.kind === 'conversation' && !activeConversation && (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                Không tìm thấy hội thoại hoặc bạn đã rời khỏi nhóm này.
              </p>
              <button
                type="button"
                onClick={() => setSelectedPane({ kind: 'list' })}
                className="mt-3 min-h-[44px] px-4 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Quay lại danh sách
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Compose Modals */}
      <DirectMessagePickerModal
        open={showDmPicker}
        onClose={() => setShowDmPicker(false)}
        currentUser={currentUser}
        users={chatUsers}
        stores={stores}
        onSelectUser={async (targetUserId) => {
          const conv = await onOpenOrCreateDirectConversation(targetUserId);
          openConversationPane(conv.id);
        }}
      />

      {showGroupCreateModal && (
        <GroupChatModal
          open={showGroupCreateModal}
          onClose={() => setShowGroupCreateModal(false)}
          mode="create"
          initialChannelMode={groupCreateChannelMode}
          currentUser={currentUser}
          currentUid={currentUid}
          actorRole={normalizedRole}
          actorAssignedStoreIds={actorAssignedStoreIds}
          actorAssignedKioskIds={actorAssignedKioskIds}
          users={chatUsers}
          stores={stores}
          kiosks={kiosks}
          onCreateGroup={async (input) => {
            const conv = await onCreateGroupConversation(input);
            openConversationPane(conv.id);
            return conv;
          }}
          onUpdateGroup={onUpdateGroupConversation}
        />
      )}

      {showGroupEditModal && activeConversation && activeConversation.kind === 'group' && (
        <GroupChatModal
          open={showGroupEditModal}
          onClose={() => setShowGroupEditModal(false)}
          mode="edit"
          initialConversation={activeConversation}
          currentUser={currentUser}
          currentUid={currentUid}
          actorRole={normalizedRole}
          actorAssignedStoreIds={actorAssignedStoreIds}
          actorAssignedKioskIds={actorAssignedKioskIds}
          users={chatUsers}
          stores={stores}
          kiosks={kiosks}
          onCreateGroup={onCreateGroupConversation}
          onUpdateGroup={onUpdateGroupConversation}
        />
      )}

      {showBroadcastComposeModal && (
        <BroadcastComposeModal
          open={showBroadcastComposeModal}
          onClose={() => setShowBroadcastComposeModal(false)}
          currentUser={currentUser}
          actorRole={normalizedRole}
          actorAssignedStoreIds={actorAssignedStoreIds}
          actorAssignedKioskIds={actorAssignedKioskIds}
          stores={stores}
          kiosks={kiosks}
          users={chatUsers}
          onCreateBroadcast={async (input) => {
            const created = await onCreateChatBroadcast(input);
            openBroadcastPane();
            setHighlightedBroadcastId(created.id);
            return created;
          }}
        />
      )}

      {/* Lightbox Image Modal */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex flex-col items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxImage(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label="Đóng ảnh xem lớn"
            className="self-end mb-2 min-h-[44px] min-w-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImage.src}
            alt={lightboxImage.caption || 'Xem ảnh'}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[80vh] max-w-full rounded-xl object-contain"
          />
          {lightboxImage.caption && (
            <div className="mt-2 text-xs text-zinc-300">{lightboxImage.caption}</div>
          )}
        </div>
      )}
    </div>
  );
};
