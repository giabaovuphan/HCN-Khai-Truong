import React from 'react';
import { ArrowRight, History, RotateCcw } from 'lucide-react';
import type { AuditLogEntry } from '../shared/types';
import { normalizeUserRole } from '../lib/firestoreValidation';
import { auditActionLabel, auditModuleLabel } from '../utils/auditUtils';
import { formatDateTime24h, roleLabel } from '../utils/scheduleUtils';

interface AuditHistoryTimelineProps {
  logs: AuditLogEntry[];
  loading?: boolean;
  compact?: boolean;
  showModuleLabel?: boolean;
  maxHeightClass?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
}

export const AuditHistoryTimeline: React.FC<AuditHistoryTimelineProps> = ({
  logs,
  loading = false,
  compact = false,
  showModuleLabel = true,
  maxHeightClass = 'max-h-[540px]',
  emptyTitle = 'Chưa có lịch sử thao tác nào phù hợp',
  emptyDescription = 'Mọi thay đổi phát sinh sẽ được tự động ghi nhận bất biến từ phía server.',
  hasActiveFilters = false,
  onResetFilters,
}) => {
  if (loading && logs.length === 0) {
    return (
      <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
        {[0, 1, 2].map((idx) => (
          <div key={idx} className={compact ? 'px-3.5 py-3 space-y-2' : 'px-4 py-3.5 space-y-2'}>
            <div className="h-3.5 w-2/3 rounded bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
            <div className="h-3 w-1/2 rounded bg-zinc-100 dark:bg-zinc-800/70 animate-pulse" />
          </div>
        ))}
      </div>
    );
  }

  if (logs.length === 0) {
    return (
      <div className={compact ? 'px-4 py-6 text-center' : 'p-8 text-center'}>
        <History className="w-7 h-7 text-zinc-300 dark:text-zinc-600 mx-auto mb-2" />
        <div className="text-xs sm:text-sm font-medium text-zinc-800 dark:text-zinc-200">
          {emptyTitle}
        </div>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-md mx-auto">
          {emptyDescription}
        </p>
        {hasActiveFilters && onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-3 min-h-[38px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Đặt lại bộ lọc</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={`divide-y divide-zinc-100 dark:divide-zinc-800 ${maxHeightClass} overflow-y-auto`}>
      {logs.map((log) => (
        <div
          key={log.id}
          className={`${
            compact ? 'px-3.5 py-3' : 'px-4 py-3.5'
          } flex flex-col gap-2 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 transition-colors`}
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-3">
            <div className="min-w-0 space-y-1 flex-1">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {log.actorName || 'Hệ thống'}
                </span>
                <span aria-hidden="true" className="text-zinc-400">
                  ·
                </span>
                <span className="text-zinc-600 dark:text-zinc-300">
                  {roleLabel(normalizeUserRole(log.actorRole))}
                </span>
                {showModuleLabel && log.module && (
                  <>
                    <span aria-hidden="true" className="text-zinc-400">
                      ·
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 font-medium">
                      {auditModuleLabel(log.module)}
                    </span>
                  </>
                )}
                <span aria-hidden="true" className="text-zinc-400">
                  ·
                </span>
                <span className="font-semibold text-orange-700 dark:text-orange-400">
                  {auditActionLabel(log.actionType)}
                </span>
                {log.targetLabel && (
                  <>
                    <span aria-hidden="true" className="text-zinc-400">
                      ·
                    </span>
                    <span className="text-zinc-800 dark:text-zinc-200 font-medium break-words">
                      {log.targetLabel}
                    </span>
                  </>
                )}
              </div>

              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed break-words">
                {log.summary}
              </p>
            </div>

            <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0 whitespace-nowrap">
              {log.createdAt ? formatDateTime24h(log.createdAt) : '—'}
            </div>
          </div>

          {log.changes && log.changes.length > 0 && (
            <div className="border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 rounded-lg px-3 py-2 space-y-1 text-[11px]">
              {log.changes.map((chg, idx) => (
                <div
                  key={`${log.id}_chg_${idx}_${chg.field}`}
                  className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 leading-relaxed"
                >
                  <span className="font-semibold text-zinc-700 dark:text-zinc-300 shrink-0">
                    {chg.label}:
                  </span>
                  <span className="text-zinc-500 dark:text-zinc-400 break-words">
                    {chg.before}
                  </span>
                  <ArrowRight
                    className="w-3 h-3 text-zinc-400 dark:text-zinc-500 inline shrink-0 translate-y-[1px]"
                    aria-hidden="true"
                  />
                  <span className="font-medium text-zinc-900 dark:text-zinc-100 break-words">
                    {chg.after}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
