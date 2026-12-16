import React, { useEffect, useState } from 'react';
import { Megaphone, Users } from 'lucide-react';
import type { ChatChannelMode } from '../shared/types';
import { getUserInitials } from '../utils/chatUtils';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-[11px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-10 w-10 text-xs',
  xl: 'h-20 w-20 text-xl',
};

const ICON_SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'h-3 w-3',
  sm: 'h-3.5 w-3.5',
  md: 'h-4 w-4',
  lg: 'h-4.5 w-4.5',
  xl: 'h-7 w-7',
};

const TONE_CLASSES = [
  'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  'bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
];

function resolveToneClass(seed: string): string {
  const clean = seed.trim();
  if (!clean) return TONE_CLASSES[0];
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return TONE_CLASSES[hash % TONE_CLASSES.length];
}

interface UserAvatarProps {
  name: string;
  avatarDataUrl?: string | null;
  size?: AvatarSize;
  className?: string;
  toneClassName?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  name,
  avatarDataUrl,
  size = 'md',
  className = '',
  toneClassName,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src = typeof avatarDataUrl === 'string' ? avatarDataUrl.trim() : '';

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const sizeCls = SIZE_CLASSES[size];
  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeCls} shrink-0 rounded-full object-cover border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 ${className}`.trim()}
      />
    );
  }

  const fallbackTone = toneClassName || resolveToneClass(name);
  return (
    <span
      aria-label={name}
      className={`${sizeCls} shrink-0 rounded-full flex items-center justify-center font-bold select-none ${fallbackTone} ${className}`.trim()}
    >
      {getUserInitials(name)}
    </span>
  );
};

interface ConversationAvatarProps {
  title: string;
  kind: 'direct' | 'group';
  channelMode?: ChatChannelMode;
  avatarDataUrl?: string | null;
  size?: AvatarSize;
  className?: string;
}

export const ConversationAvatar: React.FC<ConversationAvatarProps> = ({
  title,
  kind,
  channelMode,
  avatarDataUrl,
  size = 'lg',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src = typeof avatarDataUrl === 'string' ? avatarDataUrl.trim() : '';

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  if (kind === 'direct') {
    return (
      <UserAvatar
        name={title}
        avatarDataUrl={src}
        size={size}
        className={className}
      />
    );
  }

  const sizeCls = SIZE_CLASSES[size];
  const iconCls = ICON_SIZE_CLASSES[size];

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={title}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeCls} shrink-0 rounded-full object-cover border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 ${className}`.trim()}
      />
    );
  }

  const isAnnouncement = channelMode === 'announcement';
  return (
    <span
      aria-label={title}
      className={`${sizeCls} shrink-0 rounded-full flex items-center justify-center ${
        isAnnouncement
          ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300'
          : 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300'
      } ${className}`.trim()}
    >
      {isAnnouncement ? <Megaphone className={iconCls} /> : <Users className={iconCls} />}
    </span>
  );
};
