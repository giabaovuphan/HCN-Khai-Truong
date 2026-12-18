import {
  AVATAR_DATA_URL_MAX_LEN,
  CHAT_IMAGE_DATA_URL_MAX_LEN,
  isValidAvatarDataUrl,
  isValidChatImageDataUrl,
} from '../lib/firestoreValidation';
import type {
  AppNotification,
  ChatBroadcast,
  ChatConversation,
  ChatMessage,
  UserChatState,
  UserProfile,
} from '../shared/types';

export function sortChatConversationsList(list: ChatConversation[]): ChatConversation[] {
  return [...list].sort((a, b) => {
    const timeA = a.lastMessageAt || a.updatedAt || a.createdAt;
    const timeB = b.lastMessageAt || b.updatedAt || b.createdAt;
    return timeB.localeCompare(timeA) || a.id.localeCompare(b.id);
  });
}

export function sortChatMessagesList(list: ChatMessage[]): ChatMessage[] {
  return [...list].sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)
  );
}

export function sortChatBroadcastsList(list: ChatBroadcast[]): ChatBroadcast[] {
  return [...list].sort(
    (a, b) =>
      Number(b.isPinned) - Number(a.isPinned) ||
      b.createdAt.localeCompare(a.createdAt) ||
      a.id.localeCompare(b.id)
  );
}

export function isConversationUnread(
  conv: Pick<ChatConversation, 'lastMessageAt' | 'lastSenderUserId'>,
  state?: Pick<UserChatState, 'lastReadAt'> | null,
  currentUserId?: string
): boolean {
  if (!conv.lastMessageAt) return false;
  if (currentUserId && conv.lastSenderUserId === currentUserId) return false;
  if (!state || !state.lastReadAt) return true;
  const msgMs = new Date(conv.lastMessageAt).getTime();
  const readMs = new Date(state.lastReadAt).getTime();
  if (!Number.isFinite(msgMs)) return false;
  if (!Number.isFinite(readMs)) return true;
  return msgMs > readMs;
}

export function isBroadcastUnread(
  broadcast: Pick<ChatBroadcast, 'id' | 'createdAt' | 'senderUid' | 'senderUserId'>,
  state?: Pick<UserChatState, 'lastReadAt' | 'acknowledgedIds'> | null,
  currentUid?: string,
  currentUserId?: string
): boolean {
  if (currentUid && broadcast.senderUid === currentUid) return false;
  if (currentUserId && broadcast.senderUserId === currentUserId) return false;
  if (state?.acknowledgedIds?.includes(broadcast.id)) return false;
  if (!state || !state.lastReadAt) return true;
  const createdMs = new Date(broadcast.createdAt).getTime();
  const readMs = new Date(state.lastReadAt).getTime();
  if (!Number.isFinite(createdMs)) return false;
  if (!Number.isFinite(readMs)) return true;
  return createdMs > readMs;
}

export interface MessagesHubCountsSummary {
  operationalUnread: number;
  broadcastUnread: number;
  broadcastActiveUnread: number;
  broadcastMuted: boolean;
  chatUnread: number;
  chatActiveUnread: number;
  totalBadge: number;
}

export function summarizeMessagesHubCounts(params: {
  notifications: AppNotification[];
  broadcasts: ChatBroadcast[];
  conversations: ChatConversation[];
  userChatStates: UserChatState[];
  currentUserId?: string;
  currentUid?: string;
}): MessagesHubCountsSummary {
  const operationalUnread = params.notifications.filter((n) => !n.isRead).length;

  const convStateMap = new Map<string, UserChatState>();
  let broadcastState: UserChatState | null = null;
  for (const s of params.userChatStates) {
    if (s.targetType === 'conversation') {
      convStateMap.set(s.targetId, s);
    } else if (s.targetType === 'broadcast_inbox' && s.targetId === 'global') {
      broadcastState = s;
    }
  }

  let broadcastUnread = 0;
  for (const b of params.broadcasts) {
    if (isBroadcastUnread(b, broadcastState, params.currentUid, params.currentUserId)) {
      broadcastUnread += 1;
    }
  }
  const broadcastMuted = Boolean(broadcastState?.isMuted);
  const broadcastActiveUnread = broadcastMuted ? 0 : broadcastUnread;

  let chatUnread = 0;
  let chatActiveUnread = 0;
  for (const conv of params.conversations) {
    const st = convStateMap.get(conv.id) || null;
    if (isConversationUnread(conv, st, params.currentUserId)) {
      chatUnread += 1;
      if (!st?.isMuted) {
        chatActiveUnread += 1;
      }
    }
  }

  return {
    operationalUnread,
    broadcastUnread,
    broadcastActiveUnread,
    broadcastMuted,
    chatUnread,
    chatActiveUnread,
    totalBadge: operationalUnread + broadcastActiveUnread + chatActiveUnread,
  };
}

export function getConversationPeerUser(
  conv: Pick<ChatConversation, 'kind' | 'memberIds'>,
  currentUserId: string,
  users: UserProfile[]
): UserProfile | null {
  if (conv.kind !== 'direct') return null;
  const peerId = conv.memberIds.find((id) => id !== currentUserId) || conv.memberIds[0] || '';
  if (!peerId) return null;
  return users.find((u) => u.id === peerId) || null;
}

export function getConversationDisplayTitle(
  conv: Pick<ChatConversation, 'kind' | 'channelMode' | 'title' | 'memberIds'>,
  currentUserId: string,
  users: UserProfile[]
): string {
  if (conv.kind === 'group') {
    return (
      conv.title.trim() ||
      (conv.channelMode === 'announcement' ? 'Kênh thông báo' : 'Nhóm nội bộ')
    );
  }
  const peer = getConversationPeerUser(conv, currentUserId, users);
  if (peer) return peer.internalName;
  return conv.title.trim() || 'Tin nhắn cá nhân';
}

export function getUserInitials(name?: string | null): string {
  const clean = String(name || '').trim();
  if (!clean) return '?';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export function formatChatListTimestamp(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';

  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate();
  if (isYesterday) {
    return 'Hôm qua';
  }

  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export async function compressChatImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Ảnh quá lớn (> 15 MB). Vui lòng chọn ảnh nhẹ hơn.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không đọc được tệp hình ảnh này.'));
      el.src = objectUrl;
    });

    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    let targetW = Math.max(1, Math.round((img.width || 1) * scale));
    let targetH = Math.max(1, Math.round((img.height || 1) * scale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
    }

    const attempts: Array<{ mime: string; quality: number; scaleFactor: number }> = [
      { mime: 'image/webp', quality: 0.78, scaleFactor: 1 },
      { mime: 'image/webp', quality: 0.62, scaleFactor: 1 },
      { mime: 'image/jpeg', quality: 0.72, scaleFactor: 1 },
      { mime: 'image/jpeg', quality: 0.56, scaleFactor: 0.85 },
      { mime: 'image/jpeg', quality: 0.44, scaleFactor: 0.7 },
    ];

    for (const attempt of attempts) {
      const w = Math.max(1, Math.round(targetW * attempt.scaleFactor));
      const h = Math.max(1, Math.round(targetH * attempt.scaleFactor));
      canvas.width = w;
      canvas.height = h;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL(attempt.mime, attempt.quality);
      if (dataUrl.length <= CHAT_IMAGE_DATA_URL_MAX_LEN && isValidChatImageDataUrl(dataUrl)) {
        return dataUrl;
      }
    }

    throw new Error('Ảnh sau khi nén vẫn vượt giới hạn dung lượng (<= 160 KB). Vui lòng chọn ảnh nhỏ hơn.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressAvatarImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Ảnh quá lớn (> 15 MB). Vui lòng chọn ảnh nhẹ hơn.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không đọc được tệp hình ảnh này.'));
      el.src = objectUrl;
    });

    const srcW = Math.max(1, img.width || 1);
    const srcH = Math.max(1, img.height || 1);
    const cropSize = Math.min(srcW, srcH);
    const sx = Math.max(0, Math.floor((srcW - cropSize) / 2));
    const sy = Math.max(0, Math.floor((srcH - cropSize) / 2));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
    }

    const attempts: Array<{ size: number; mime: string; quality: number }> = [
      { size: 192, mime: 'image/webp', quality: 0.8 },
      { size: 192, mime: 'image/webp', quality: 0.65 },
      { size: 192, mime: 'image/jpeg', quality: 0.78 },
      { size: 160, mime: 'image/jpeg', quality: 0.68 },
      { size: 128, mime: 'image/jpeg', quality: 0.56 },
    ];

    for (const attempt of attempts) {
      canvas.width = attempt.size;
      canvas.height = attempt.size;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, attempt.size, attempt.size);
      ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, attempt.size, attempt.size);
      const dataUrl = canvas.toDataURL(attempt.mime, attempt.quality);
      if (dataUrl.length <= AVATAR_DATA_URL_MAX_LEN && isValidAvatarDataUrl(dataUrl)) {
        return dataUrl;
      }
    }

    throw new Error('Ảnh đại diện sau khi nén vẫn vượt giới hạn dung lượng (<= 55 KB). Vui lòng chọn ảnh khác.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

