import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-4 left-4 right-4 sm:right-auto z-50 flex items-center gap-2 rounded-xl bg-zinc-950 dark:bg-zinc-900 border border-orange-500/70 px-3.5 py-2.5 text-xs font-medium text-white dark:text-zinc-100 shadow-lg"
    >
      <WifiOff className="w-4 h-4 text-orange-400 shrink-0" />
      <span>Đang ngoại tuyến — Hiển thị dữ liệu đã lưu gần nhất</span>
    </div>
  );
};
