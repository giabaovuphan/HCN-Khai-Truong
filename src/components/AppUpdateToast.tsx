import React from 'react';
import { RefreshCw } from 'lucide-react';
import { useAppVersionSync } from '../hooks/useAppVersionSync';
import { formatAppVersionDisplayTag } from '../shared/appVersion';

export const AppUpdateToast: React.FC = () => {
  const { pendingUpdate, countdown, isApplying, applyUpdate } = useAppVersionSync();

  if (!pendingUpdate) {
    return null;
  }

  const versionLabel =
    pendingUpdate.source === 'server'
      ? formatAppVersionDisplayTag(pendingUpdate.targetVersion)
      : 'mới nhất';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-4 right-4 left-4 sm:left-auto sm:max-w-md z-50 pb-safe"
    >
      <div className="flex items-center justify-between gap-3 rounded-xl bg-zinc-950 dark:bg-zinc-900 border border-orange-500/70 px-3.5 py-2.5 text-xs text-white dark:text-zinc-100 shadow-lg">
        <div className="flex items-center gap-2.5 min-w-0">
          <RefreshCw
            className={`w-4 h-4 text-orange-400 shrink-0 ${isApplying ? 'animate-spin' : ''}`}
          />
          <div className="min-w-0 leading-snug">
            <div className="font-semibold text-white dark:text-zinc-100 truncate">
              Có phiên bản <span className="font-mono tabular-nums text-orange-400">{versionLabel}</span>
            </div>
            <div className="text-[11px] text-zinc-300 tabular-nums">
              {isApplying
                ? 'Đang làm mới bộ nhớ đệm...'
                : countdown !== null
                ? `Tự động tải lại sau ${countdown}s`
                : 'Nhấn để cập nhật ngay'}
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={isApplying}
          onClick={() => void applyUpdate()}
          className="min-h-[44px] px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors touch-manipulation"
        >
          {isApplying ? 'Đang tải...' : 'Cập nhật ngay'}
        </button>
      </div>
    </div>
  );
};
